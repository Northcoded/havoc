/* The Well — Havoc's tool wheel as a hole punched through the page (2026-12-25; second look the same day).
   You look down into it: the tools are glass-topped tanks set in stone round the top ledge, each with a small scene of
   what the tool does (well-tanks.mjs); the groups sit one step lower; the shaft in the middle drops to a pool of whatever you point at, seen from above.
   Matter from the tile under the pointer spills over the ledge and falls into that pool.

   Only the look is here. The wheel's layout, labels, buttons and little simulations stay with whoever opens it; this draws
   them in depth. World units are CSS pixels, z = 0 is the page, x and y run from the wheel's centre (y up). The camera slides
   sideways with a shifted lens, so everything at page level stays exactly where the flat layout says while the depth moves.
   The scene is drawn in high range into a buffer, then bright parts bleed into their surroundings (glow) and it is toned
   down to the screen. */
import * as T from './three.havoc.min.mjs';
import { SCENE, BRIGHT, TANK_GLSL } from './well-tanks.mjs';
import { tileInk, ringInk, hubInk } from './well-ink.mjs';

const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a);
const ease = k => 1 - Math.pow(1 - clamp(k), 3), back = k => { k = clamp(k); const c = 1.25; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const HOT = { fire: 1, lava: 1, bolt: 1, firework: 1, laser: 1, blast: 1, shoot: .8, acid: .75, holo: .8, heat: .7 };
const GAS = /^(fire|steam|bolt|holo|wind|laser|heat|firework|lights)$/;
// what the pool at the bottom looks like for each kind of matter
const POOL = { fire: 1, blast: 1, heat: 1, lava: 2, water: 3, acid: 3, oil: 3, sand: 4, snow: 4, powder: 4, stone: 4, wood: 4, eraser: 4, holly: 4, ice: 5, fracture: 5, hole: 6, gravity: 6, bolt: 7, firework: 7, laser: 7, steam: 8, storm: 8, wind: 8, holo: 9 };
const MATTER = { Fire: ['#ff8a2a', '#ffb040', '#ff5a1c', '#ffe08a'], Ignite: ['#ff8a2a', '#ffb040', '#ff5a1c'], Lava: ['#ff5a1a', '#ff9a30', '#ffd060', '#b02a10'], Water: ['#7cc8ff', '#4a9cf0', '#d8f1ff'], Snow: ['#ffffff', '#dfeaff'], Snowfall: ['#ffffff', '#dfeaff'], Sand: ['#e8c37a', '#d0a55c', '#f3d99a'], Stone: ['#8d9298', '#6e7276', '#aab0b6'], Wood: ['#a8713f', '#7d4f2a', '#d09a64'], Ice: ['#bfeaff', '#eaf8ff', '#7fd0f5'], Holly: ['#2f8f4a', '#5fd17a', '#d8303a'], Gunpowder: ['#4a4c52', '#6d7078', '#ffb050'], Oil: ['#2a2016', '#4a3820', '#8a6cc0'], Eraser: ['#eae9df', '#5b86d8', '#d8d4c4'] };
// what each kind of matter breaks into: 0 cells, 1 droplets, 2 splinters of rock
const FORM = { Grab: 0, Release: 0, Eraser: 0, Holo: 0, Stone: 2, Gravel: 2, Dirt: 2, Digger: 2, Ice: 2, Fracture: 2, Wood: 2, Weight: 2, 'Wrecking ball': 2, Roller: 2, Shoot: 2, Gunpowder: 2, Cut: 2 };
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const SPAN = 1.5;   // how far past the wheel's edge the canvas reaches (cracks, slabs, floating pieces, light)

const NOISE = `
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.3)); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }`;

// the room that polished things reflect: a tall window up and to the left, a strip light, cool air above, the hole's own light below
const ROOM = `
  float sbox(vec2 p,vec2 b,float s){ vec2 q=smoothstep(b+s,b-s,abs(p)); return q.x*q.y; }
  float room(vec3 r){ vec2 q=r.xy/max(.18,r.z); return sbox(q-vec2(-.62,.70),vec2(.30,.17),.03)*1.-sbox(q-vec2(-.62,.70),vec2(.012,.3),.006)*.8+sbox(q-vec2(.62,.58),vec2(.05,.34),.03)*.5+smoothstep(-.4,1.6,q.y)*.05; }
  vec3 around(vec3 r,vec3 warm,vec2 inward){ float up=smoothstep(-.25,.95,r.y-r.x*.35), dn=smoothstep(.15,.95,dot(r.xy,inward)); return vec3(.62,.78,1.)*up*up*.55+warm*dn*.75+vec3(.95,.98,1.)*room(r)*1.5; }`;

// the page's own pixels go through the glow and the tone curve like everything else; this lifts them first so they come out as they went in
const ASIS = 'vec3 asis(vec3 c){ float m=min(c.r,min(c.g,c.b)); return c+(m<.04?sqrt(m/6.25)-m:.04); }';

/* one stone block, cut as a slice of a ring: a flat top, a chamfer and sides */
const SEG = 44;
function blockGeometry() {
  const ring = (SEG + 1) * 2, g = new T.BufferGeometry(), n = ring * 5, ix = [];   // top, chamfer top and foot, side top and foot
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('aCap', new T.BufferAttribute(new Float32Array(n).fill(1, 0, ring), 1));
  for (let k = 0; k < SEG; k++) { const o0 = k, o1 = k + 1, i0 = ring - 1 - k, i1 = ring - 2 - k; ix.push(o0, i0, o1, o1, i0, i1); }
  for (let band = 0; band < 2; band++) { const a = ring + band * ring * 2, b = a + ring; for (let k = 0; k < ring; k++) { const m = (k + 1) % ring; ix.push(a + k, a + m, b + k, b + k, a + m, b + m); } }
  g.setIndex(ix); return g;
}
function shapeBlock(g, r0, r1, a0, a1, h, bev) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, ring = (SEG + 1) * 2, s = .7071;
  const put = (at, x, y, z, nx, ny, nz) => { P[at * 3] = x; P[at * 3 + 1] = y; P[at * 3 + 2] = z; N[at * 3] = nx; N[at * 3 + 1] = ny; N[at * 3 + 2] = nz; };
  const at = (k, inset) => {   // k runs along the outer arc, then back along the inner one; angles are the screen's (y down)
    const outer = k <= SEG, f = outer ? k / SEG : 1 - (k - SEG - 1) / SEG, r = outer ? r1 - inset : r0 + inset, a = a0 + inset / r + (a1 - a0 - 2 * inset / r) * f;
    return [Math.cos(a) * r, -Math.sin(a) * r];
  };
  for (let k = 0; k < ring; k++) {
    const [tx, ty] = at(k, bev), [ox, oy] = at(k, 0), [px, py] = at((k + ring - 1) % ring, 0), [qx, qy] = at((k + 1) % ring, 0);
    let nx = -(qy - py), ny = qx - px; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    put(k, tx, ty, 0, 0, 0, 1);
    put(ring + k, tx, ty, 0, nx * s, ny * s, s); put(ring * 2 + k, ox, oy, -bev, nx * s, ny * s, s);
    put(ring * 3 + k, ox, oy, -bev, nx, ny, 0); put(ring * 4 + k, ox, oy, -h, nx, ny, 0);
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
}

/* stone, with a tank under glass cut into the top, where the tool's little world stands as real blocks */
function blockMaterial(shared) {
  const u = {
    uLab: { value: new T.Vector2() }, uDepth: { value: 24 }, uTank: { value: 0 }, uScene: { value: 0 }, uVar: { value: 0 }, uFloor: { value: -1 }, uRoof: { value: 1 }, uSeed: { value: 0 }, uCol: { value: new T.Color() },
    uR: { value: new T.Vector2(1, 2) }, uA: { value: new T.Vector2(0, 1) }, uBorder: { value: 4 }, uShow: { value: .8 }, uTint: { value: new T.Color('#d9ee9d') },
    uRim: { value: 0 }, uTick: { value: 0 }, uH: { value: 40 }, uK: { value: 1 }, uDim: { value: 1 }, uLive: { value: 0 }, uSweep: { value: 9 }, uHit: { value: 0 }, uInk: { value: shared.none }, uInkC: { value: new T.Vector2() }, uInkB: { value: new T.Vector2(1, 1) }, uTime: shared.uTime, uFast: shared.uFast, uGlow: shared.uGlow,
  };
  const m = new T.MeshStandardMaterial({ color: '#0b0e10', roughness: .30, metalness: 0 });
  m.userData.u = u; m.customProgramCacheKey = () => 'well-block-4';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aCap; varying vec3 vP; varying vec3 vW; varying float vCap;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vP=position; vCap=aCap; vW=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vW; varying float vCap;
      uniform vec2 uLab,uR,uA; uniform float uDepth,uTank,uBorder,uShow,uRim,uTick,uH,uK,uDim,uLive,uSweep,uHit,uTime,uFast; uniform vec3 uTint,uGlow; uniform sampler2D uInk; uniform vec2 uInkC,uInkB; vec2 inkN=vec2(0.); float inkA=0.;
      vec3 emi=vec3(0.); float glassy=0.; ${NOISE}
      vec3 ink(vec2 p,float l){ vec2 u=(p-uInkC)/uInkB*.5+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec3(0.); return textureLod(uInk,u,l).rgb; }
      vec2 inkEdge(vec2 p,float e){ vec3 k=vec3(1.,1.,0.); return vec2(dot(ink(p+vec2(e,0.),.6)-ink(p-vec2(e,0.),.6),k),dot(ink(p+vec2(0.,e),.6)-ink(p-vec2(0.,e),.6),k)); }
      float edgeOf(vec2 p){ float r=length(p), a=atan(-p.y,p.x), d=abs(mod(a-uA.x+3.14159265,6.2831853)-3.14159265); return min(min(r-uR.x,uR.y-r),(uA.y-d)*r); }
      ${ROOM}
      float stoneAt(vec3 p){ vec2 q=p.xy*.17/uK+p.z*vec2(.13,.19)/uK; return fbm(q*.34)*.9+vn(q*.9)*.1; }
      ${TANK_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float grain=stoneAt(vP);
        diffuseColor.rgb*=.7+.6*grain;
        float down=smoothstep(0.,uH,-vP.z);
        diffuseColor.rgb*=mix(1.,.5,down); emi+=uGlow*pow(down,2.2)*.34*(.4+.9*grain);      // lit from below by the moat
        if(vCap>.99){
          vec2 p=vP.xy; float e=edgeOf(p); vec2 ge=vec2(dFdx(e),dFdy(e)); ge/=max(length(ge),1e-4);
          vec3 V=normalize(vW-cameraPosition); float r=length(p);
          float a=atan(-p.y,p.x),da=abs(mod(a-uA.x+3.14159265,6.2831853)-3.14159265);
          if(uTank>.5&&e>uBorder){
            glassy=1.;
            float in_=e-uBorder, dome=exp(-in_/(4.2*uK)); vec3 gn=normalize(vec3(-ge*dome*1.25,1.));
            vec3 rv=refract(V,gn,.74); vec2 sl=rv.xy/max(.2,-rv.z)*1.35;
            vec2 lp=(p-uLab)/vec2(42.*uK,30.*uK); float lab=mix(.70,1.,smoothstep(.35,1.3,length(lp)));   // a little calmer under the name
            diffuseColor.rgb=vec3(.004); emi=tank(p,sl,50.*uK)*uShow*lab; { float pk=max(emi.r,max(emi.g,emi.b)); emi/=1.+max(0.,pk-.95)*.62; }   // bright, but never so bright it drowns its name
            { vec2 fall=p+sl*11.*uK-vec2(2.6,-3.6)*uK; vec3 s1=ink(fall,2.2), s2=ink(p,4.2); emi*=1.-.84*sat((s1.r+s1.g)*1.6); emi*=1.-.60*sat((s2.r+s2.g)*2.6); float cap=mix(6.,.22,sat((s2.r+s2.g)*3.6+(s1.r+s1.g)*2.2+(ink(p,3.).r+ink(p,3.).g)*2.4)), pk=max(emi.r,max(emi.g,emi.b)); emi*=min(1.,cap/max(pk,.001)); }   // however bright the scene, it stays below its name
            { vec3 i0=ink(p,0.); vec2 ed=inkEdge(p,.75*uK); float lite=max(0.,ed.x*.62-ed.y*.78), dark=max(0.,-ed.x*.62+ed.y*.78); float up=(p.y-uLab.y)/(24.*uK); vec3 frost=mix(vec3(.90,.95,1.),uTint,.10)*(.86+.16*up+.16*uLive);
              emi*=1.-.90*sat(i0.r+i0.g); emi+=frost*i0.r*(1.-.45*dark); emi+=(mix(uTint*.86,vec3(.95),.34*uLive)+.10)*i0.g*(1.+.35*uLive)*(1.-.35*dark); emi+=vec3(.95,.98,1.)*lite*.42; emi+=uTint*(ink(p,2.6).g*.13+ink(p,3.4).r*.04)*(1.+uLive); }
            float sw=(p.x-uLab.x)*.8+(p.y-uLab.y)*.6, sx=(uSweep*2.-1.)*120.*uK; emi+=mix(vec3(1.),uTint,.35)*(exp(-pow((sw-sx)/(9.*uK),2.))*.55+exp(-pow((sw-sx+22.*uK)/(3.*uK),2.))*.35)*step(uSweep,1.);
            if(uHit>.001){ vec3 ck=cel((p-uLab)/(17.*uK)+uSeed*7.); float gone=smoothstep(.55,.0,uHit)*step(uHit,.999); emi=emi*(1.-.6*uHit)*(1.-.93*gone)+vec3(1.)*smoothstep(.07,.0,ck.y)*uHit*uHit*2.2+mix(uTint,vec3(1.),.5)*exp(-length(p-uLab)/(30.*uK))*uHit*uHit*2.5; }
            // the glass itself
            vec3 rf=reflect(V,gn); float fr=.045+.95*pow(1.-clamp(dot(-V,gn),0.,1.),4.5);
            emi+=vec3(.86,.95,1.)*room(rf)*(fr*2.6+.02); emi+=mix(vec3(.7,.85,.85),uTint,.6)*dome*dome*(.05+.55*uLive)*.45; emi+=vec3(.9,.97,1.)*(1.-smoothstep(.2*uK,1.1*uK,in_))*.16;
          } else {
            float inlay=uTank>.5?0.:1.-smoothstep(.5*uK,1.5*uK,abs(e-8.*uK)); // neon let into a groove, and threads of light deep in the stone
            vec2 dq=(p+V.xy/max(.2,-V.z)*16.*uK)/uK*.021; float th=abs(fbm(dq+fbm(dq*1.7)*.9+uSeed*9.)-.5); emi+=mix(uGlow,uTint,uRim*.7)*(smoothstep(.012,.0,th)*.30+smoothstep(.10,.0,th)*.035)*smoothstep(.45,.75,vn(dq*2.+3.));
            { vec3 i0=ink(p,0.); float on=sat(uRim), a0=sat(i0.r+i0.g); vec2 ed=inkEdge(p,.8*uK); inkN=ed; inkA=a0; float cut=max(0.,ed.x*.62-ed.y*.78);                                 // the wall nearest the light is in shade
              float sheen=.80+.24*sin((p.x*.8+p.y)*.045/uK-V.x*9.+V.y*7.); vec3 metal=mix(vec3(.74,.80,.85)*sheen+uGlow*.08,uTint*1.35+.10,on);
              emi*=1.-.92*a0; diffuseColor.rgb*=1.-.85*a0; emi+=metal*a0*(1.-.62*cut)*mix(.92,1.,i0.r); emi+=mix(uGlow*.10,uTint*.30,on)*(ink(p,2.8).r+ink(p,2.8).g)*(1.-a0); }
            emi+=mix(uGlow*.9,uTint*1.9,sat(uRim))*inlay*(.16+.75*uRim); emi+=uTint*uRim*(1.-uTank)*(.018+.17*exp(-(r-uR.x)/(16.*uK))+.07*exp(-(uR.y-r)/(12.*uK)));
            if(uTank>.5){                                                                                   // the metal the glass sits in
              float w=clamp(e/uBorder,0.,1.); vec3 mn=normalize(vec3(ge*(w-.45)*1.7,1.)); float br=vn(vec2(a*90.,r*.35/uK))*.5+vn(vec2(a*320.,r*.9/uK))*.5; vec3 mr=reflect(V,mn);
              float sky=.10+.55*smoothstep(-.3,.9,mr.y-mr.x*.55)+1.1*room(mr)+.35*smoothstep(.55,.95,mr.x-mr.y); vec3 metal=mix(vec3(.30,.31,.32),uTint*.6+.12,.10+.25*uRim);
              diffuseColor.rgb=metal*.22; emi+=metal*sky*(.42+.35*br)+uGlow*.10*smoothstep(.2,1.,-dot(mr.xy,normalize(p))); glassy=1.;
            }
          }
          float line=1.-smoothstep(.4*uK,1.5*uK,abs(e-uBorder*.5)); emi+=uTint*line*uRim*uTank*3.4;        // the lit line round the tank
          float bar=(1.-smoothstep(1.*uK,1.8*uK,abs(r-(uR.y-9.*uK))))*(1.-smoothstep(uA.y-20.*uK/r,uA.y-17.*uK/r,da)); emi+=uTint*bar*uTick;
        }
        diffuseColor.rgb*=uDim; emi*=uDim;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor*(.7+.6*vn(vP.xy*.2/uK)),.16,glassy);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if(glassy<.5){ float E=1.1*uK, n0=stoneAt(vP); vec3 bump=vec3(stoneAt(vP+vec3(E,0,0))-n0,stoneAt(vP+vec3(0,E,0))-n0,stoneAt(vP+vec3(0,0,E))-n0); normal=normalize(normal-bump*2.1*(1.-inkA)+vec3(inkN*.55,0.)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(glassy<.5){ vec3 v2=normalize(vW-cameraPosition), r2=reflect(v2,normal); float f2=.055+.945*pow(1.-clamp(dot(-v2,normal),0.,1.),4.); vec2 inw=-normalize(vP.xy); float dk=smoothstep(uH,0.,-vP.z);
        emi+=around(r2,uGlow*1.6,inw)*f2*(vCap>.99?1.35:2.6)*mix(.25,1.,dk)*uDim*(1.-.75*inkA); if(vCap<.99)emi+=uTint*uRim*uTank*.5*dk; }
      totalEmissiveRadiance+=emi;`)
      .replace('#include <opaque_fragment>', 'if(glassy>.5)outgoingLight=totalEmissiveRadiance;   // glass and metal carry their own reflections\n #include <opaque_fragment>');
  };
  return m;
}

/* the ground the hole goes through: the page itself on top, then dark rock with lit veins */
function rockMaterial(u) {
  const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .82, metalness: .08, side: T.DoubleSide });
  m.customProgramCacheKey = () => 'well-rock-3';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vP; varying float vFlat;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vP=position; vFlat=abs(normal.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying float vFlat; uniform sampler2D uPic; uniform float uPicH; uniform vec3 uPage,uGlow; uniform float uK,uDeep,uHeat,uTime,uPulse; float moat=0.; ${NOISE}
      float rockAt(vec3 p){ float a=atan(p.y,p.x)*9.; vec2 w=vec2(a*.95,p.z*.030/uK), f=p.xy*.07/uK; vec2 q=mix(w,f,smoothstep(.5,.9,vFlat)); return fbm(q*1.1)*.85+vn(q*3.7)*.15; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 rockEmi=vec3(0.);
      {
        float a=atan(vP.y,vP.x)*9., z=-vP.z/uK, n=fbm(vec2(a*2.2,z*.09)), w=z+n*13., r=length(vP.xy)/uK;
        float s=fract(w*.052), layer=h21(vec2(floor(w*.052),3.));
        vec3 rock=mix(vec3(.018,.022,.024),vec3(.075,.068,.060),layer)*(.4+1.1*rockAt(vP))*(.6+.4*smoothstep(0.,.16,s));
        float ledge=smoothstep(.55,.9,vFlat)*smoothstep(12.,30.,z); vec2 fp=vP.xy/uK;
        rock=mix(rock,vec3(.010,.013,.015)*(.5+rockAt(vP)),ledge); moat=ledge;
        float crust=1.-smoothstep(5.,8.5,z+n*3.);
        vec3 pg=uPicH>0.?texture2D(uPic,vP.xy/uPicH*.5+.5).rgb:uPage; vec3 col=mix(rock,pg*(.5+.6*vn(vec2(a*9.,z))),crust);
        col+=pg*.9*(1.-smoothstep(.0,2.4,z))*step(.02,z);                                  // the broken edge of the page catches the light
        col*=mix(1.,.3,smoothstep(40.,uDeep,z));
        diffuseColor.rgb=col;
        // veins of whatever is below run through the rock
        if(ledge>.01){ float sp=uTime*.11, cs=cos(sp), sn=sin(sp); vec2 m=mat2(cs,-sn,sn,cs)*fp*.0165; float w1=fbm(m*1.6+uTime*.05), w2=fbm(m*2.3+w1*2.4-uTime*.04); float n1=abs(fbm(m*2.1+w2*1.9)-.5)*2.; float gate=smoothstep(.38,.72,vn(m*1.7+uTime*.03+7.)); float core=pow(1.-clamp(n1,0.,1.),22.)*gate, body=pow(1.-clamp(n1,0.,1.),4.)*(.25+.75*gate);
          float wave=.75+.5*sin(r*.13-uTime*1.4+w1*6.); rockEmi+=(uGlow*(body*.16+core*1.35)+uGlow*pow(core,3.)*.9)*ledge*(1.-crust)*wave; }
        vec2 vq=mix(vec2(a*1.1,z*.022),fp*.0145,ledge); float warp=fbm(vq*1.7+4.); float v=abs(fbm(vq*1.4+warp*1.1)-.5);
        float run_=vn(vq*2.3+9.+uTime*.12); float vein=smoothstep(.017,.0,v)*(.16+1.1*smoothstep(.30,.80,run_)), halo=smoothstep(.12,.0,v)*(.2+smoothstep(.3,.8,run_));
        float fine=1.-smoothstep(.012,.045,fwidth(v)); vein*=fine; halo*=mix(.6,1.,fine); float pulse=exp(-pow((r-uPulse)/34.,2.));
        float amt=(1.-crust)*(.22+.9*smoothstep(60.,uDeep*.8,z)+.7*pulse);
        rockEmi+=uGlow*(vein*3.6+halo*.13)*amt*(1.-ledge); rockEmi+=uGlow*.20*pow(smoothstep(uDeep*.25,uDeep,z),1.6)*(.5+.8*rockAt(vP));
        rockEmi+=vec3(1.,.34,.07)*uHeat*(crust*.7+.5*(1.-smoothstep(0.,70.,z)))*(.25+1.6*pow(rockAt(vP),2.))*3.;       // still hot from being torn open
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.22,moat);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float E=1.8*uK, n0=rockAt(vP); vec3 b=vec3(rockAt(vP+vec3(E,0,0))-n0,rockAt(vP+vec3(0,E,0))-n0,rockAt(vP+vec3(0,0,E))-n0); normal=normalize(normal-b*2.6*(1.-smoothstep(.10,.45,fwidth(n0)*3.))); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=rockEmi;');
  };
  return m;
}
const lathe = (rows, n, jag) => {   // rows of [radius, z, roughness]; jag(angle, row) roughens them
  const g = new T.BufferGeometry(), P = [], ix = [];
  rows.forEach(([r, z, k], j) => { for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = r + (k ? jag(a, j) * k : 0); P.push(Math.cos(a) * q, Math.sin(a) * q, z); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
};
const ADD = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };

/* the pool, from above. Ten ways for matter to lie at the bottom of a hole; one melts into the next from the middle out */
const POOL_FRAG = `
  varying vec2 vQ; uniform float uTime,uNow,uA,uB,uMix,uOn; uniform vec3 uCa,uCb; uniform vec3 uRip[5]; ${NOISE}
  const float PI2=6.2831853; mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
  vec3 cells(vec2 p){ vec2 i=floor(p),f=fract(p); float d1=9.,d2=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(i+g); o=.5+.42*sin(uTime*.35+PI2*o); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; id=h21(i+g+3.1); } else if(d<d2)d2=d; } return vec3(d1,d2-d1,id); }
  float ripple(vec2 q){ float v=0.; for(int k=0;k<5;k++){ float t=uNow-uRip[k].z; if(t<0.||t>1.8)continue; float d=length(q-uRip[k].xy)-t*.62; v+=sin(d*38.)*exp(-d*d*90.)*(1.-t/1.8); } return v; }
  vec3 look(float m,vec3 c,vec2 q){
    float t=uTime, r=length(q), a=atan(q.y,q.x), rp=ripple(q); vec3 o=vec3(0.);
    if(m<.5){                                                    // nothing in particular: rings of light sinking into the dark
      float s=sin(r*30.+t*2.6+fbm(vec2(a*3.,r*4.-t*.4))*3.); float ring=pow(max(0.,s),8.); float rays=pow(vn(vec2(a*9.,t*.3)),3.);
      o=c*(ring*.75*smoothstep(1.05,.2,r)+rays*.55*exp(-r*2.2)+.10+.9*exp(-r*r*16.)); }
    else if(m<1.5){                                              // fire
      vec2 p=rot(r*1.6-t*.35)*q*3.2; float w=fbm(p+fbm(p*1.6-t*.7)*2.2+vec2(0.,t*.55)), f=pow(clamp(w*1.9-.52-r*.12+rp*.06,0.,1.5),2.1);
      o=mix(vec3(.12,.008,.002),mix(c,vec3(1.,.22,.03),.6),smoothstep(.02,.45,f))*f*2.+vec3(1.,.62,.18)*pow(f,2.4)*1.7+vec3(.05,.012,.002); }
    else if(m<2.5){                                              // lava: plates of crust drifting over the melt
      vec2 p=q*3.1+vec2(t*.05,-t*.08)+fbm(q*2.5+t*.1)*.7; vec3 k=cells(p); float seam=smoothstep(.10,.0,k.y), crust=smoothstep(.02,.17,k.y);
      o=mix(vec3(1.,.40,.05)*2.5,vec3(.070,.020,.012)*(.6+1.2*fbm(p*3.)),crust)+vec3(1.,.16,.02)*exp(-k.y*8.)*.62+vec3(1.,.75,.35)*seam*seam*(.3+.7*vn(p*2.+t))*1.2+vec3(1.,.4,.08)*max(0.,rp)*1.6; }
    else if(m<3.5){                                              // liquid: light through moving water
      vec2 p=q*4.2; float cA=0.; for(int i=0;i<3;i++){ float k=float(i); p+=vec2(sin(p.y*1.3+t*.8+k*2.1),cos(p.x*1.2-t*.7+k*1.7))*.42; cA+=pow(1.-abs(sin(p.x*.9+k)*cos(p.y*.9-k)),7.); }
      float deepn=smoothstep(1.05,.1,r); vec3 body=c*c*mix(.42,.10,deepn)+c*.05; o=body+mix(c,vec3(1.),.35)*cA*.26*(.5+.5*deepn)+mix(c,vec3(1.),.6)*max(0.,rp)*1.1;
      o+=vec3(1.)*pow(max(0.,1.-abs(length(q-vec2(-.35,.42))-.0-.05*sin(t+a*3.))*6.),4.)*.5; }
    else if(m<4.5){                                              // grains: a drift swept round the drain
      float sw=a+2.4*log(r+.12)-t*.12; float d=fbm(vec2(sw*3.,r*7.)), g=h21(floor(q*70.)); float ridge=.5+.5*sin(sw*7.+d*5.);
      o=c*(.10+.62*pow(ridge,1.6)*(.55+.6*d)+.25*g*g)*smoothstep(-.1,.55,r)+c*step(.992,h21(floor(q*46.)+floor(t*3.)))*2.4+c*max(0.,rp)*.7; }
    else if(m<5.5){                                              // ice
      vec3 k=cells(q*2.6+.5); vec3 k2=cells(q*6.+k.z*7.); float e=smoothstep(.07,.0,k.y), e2=smoothstep(.05,.0,k2.y);
      o=c*c*(.10+.45*k.z)+mix(c,vec3(1.),.6)*(e*1.7+e2*.35)+vec3(.8,.95,1.)*pow(max(0.,sin(k.z*40.+t*.8)),18.)*.6+vec3(1.)*max(0.,rp)*.5; }
    else if(m<6.5){                                              // a hole at the bottom of the hole
      vec2 p=q*vec2(1.,1.14); float R=length(p), A=atan(p.y,p.x); float sp=A+3.4/(R+.12)*.55-t*1.5; float disc=smoothstep(.50,.58,R)*smoothstep(1.12,.66,R);
      float st=fbm(vec2(sp*2.2,R*11.-t*.3))*.7+.5*pow(.5+.5*sin(sp*3.+R*24.),3.); float dop=.62+.62*sin(A+.6);
      o=mix(c,vec3(1.,.93,.98),smoothstep(.86,.52,R)*.6)*disc*st*dop*2.8+mix(c,vec3(1.),.6)*exp(-pow((R-.505)/.017,2.))*3.4+c*.05*smoothstep(.5,1.,R); o*=smoothstep(.465,.505,R)*.9; }
    else if(m<7.5){                                              // arcs
      float v=0.; for(int i=0;i<6;i++){ float k=float(i), T=floor(t*9.+k*3.3), b=h21(vec2(k,T))*PI2; vec2 p=rot(b)*q; float y=p.y+(fbm(vec2(p.x*5.+T,k*9.))-.5)*.42*smoothstep(0.,.3,abs(p.x)); v+=step(0.,p.x)*.011/(abs(y)+.006)*step(.35,h21(vec2(T,k+4.)))*smoothstep(1.05,.6,r); }
      o=c*(.05+.28*fbm(q*3.-t*.3)*exp(-r))+mix(c,vec3(1.),.55)*v*1.15+mix(c,vec3(1.),.7)*exp(-r*r*50.)*2.; }
    else if(m<8.5){                                              // cloud, turning
      float sw=a*1.+1.9*log(r+.1)+t*.5; float f=fbm(vec2(cos(sw),sin(sw))*2.2+r*3.)*.6+fbm(q*5.+t*.25)*.5; o=c*pow(f,2.)*1.35*smoothstep(-.05,.4,r)+c*.05; }
    else {                                                       // light, sliced
      float b=sin((q.x+q.y*.6)*9.-t*1.8), g=smoothstep(.93,1.,abs(sin(q.x*26.)))+smoothstep(.93,1.,abs(sin(q.y*26.+t))); vec3 hue=.5+.5*cos(PI2*(vec3(0.,.33,.67)+q.x*.6+q.y*.4+t*.12)); o=mix(c,hue,.55)*(.25+.75*smoothstep(-.2,.9,b))*.95+mix(c,vec3(1.),.4)*g*.45; }
    return o;
  }
  void main(){
    float r=length(vQ); if(r>1.02)discard; float edge=uMix*1.5-.25+(fbm(vQ*4.)-.5)*.3, k=smoothstep(edge+.12,edge-.12,r);
    vec3 o=k<.999?look(uA,uCa,vQ):vec3(0.); if(k>.001)o=mix(o,look(uB,uCb,vQ),k); o+=uCb*(1.-smoothstep(0.,.13,abs(r-edge)))*step(uMix,.995)*1.6;
    o*=(1.-.82*smoothstep(.66,1.02,r))*mix(.72,1.,smoothstep(.15,.80,length(vQ*vec2(.8,1.25)))); gl_FragColor=vec4(o*(.8+.3*uOn),1.);
  }`;

export function createWell({ dpr = Math.min(2, devicePixelRatio || 1), lost, tune = {} } = {}) {
  const look = Object.assign({ depth: 1.45, turn: 1.05, glow: 1.5, relief: 1.85, speed: .2, auto: true }, tune); const FULL = Math.max(1, 1.5 / dpr); let sharp = FULL, slow = 0, lastT = 0;   // how deep the shaft is, how far the view turns, how bright the light is, how tall the matter stands, how fast the matter moves
  const canvas = document.createElement('canvas'); canvas.className = 'well';
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setClearColor(0, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost && lost(); });
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(), pit = new T.Group(); scene.add(pit);
  scene.add(new T.HemisphereLight('#c4d6e6', '#101216', .62));
  const key = new T.DirectionalLight('#f4f7ff', 2.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 1.4; key.shadow.bias = -.0012; key.shadow.normalBias = 1.2; scene.add(key, key.target);
  const cool = new T.DirectionalLight('#6f8dff', 1.3); scene.add(cool, cool.target);
  const lamps = Array.from({ length: 5 }, () => { const l = new T.PointLight('#fff', 0, 1, 1.6); scene.add(l); return l; });
  const deep = new T.PointLight('#fff', 0, 1, 1.3), mouth = new T.PointLight('#fff', 0, 1, 1.2); scene.add(deep, mouth);

  const none0 = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none0.needsUpdate = true;
  const G0 = { none: none0, uTime: { value: 0 }, uNow: { value: 0 }, uFast: { value: 0 }, uGlow: { value: new T.Color(0) } };
  const rockU = { uPage: { value: new T.Color('#151816') }, uPic: { value: none0 }, uPicH: { value: 0 }, uGlow: G0.uGlow, uTime: G0.uTime, uK: { value: 1 }, uDeep: { value: 420 }, uHeat: { value: 0 }, uPulse: { value: -999 } };
  const ground = new T.Mesh(new T.BufferGeometry(), rockMaterial(rockU)); ground.receiveShadow = true; pit.add(ground);
  const blocks = [], newBlock = () => { const m = new T.Mesh(blockGeometry(), blockMaterial(G0)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; pit.add(m); blocks.push(m); return m; };

  // the pool, the lit haze over it, and motes rising out of the shaft
  const poolU = { uTime: G0.uTime, uNow: G0.uNow, uA: { value: 0 }, uB: { value: 0 }, uMix: { value: 1 }, uOn: { value: 0 }, uCa: { value: new T.Color() }, uCb: { value: new T.Color() }, uRip: { value: Array.from({ length: 5 }, () => new T.Vector3(0, 0, -99)) } };
  const pool = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: poolU, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: POOL_FRAG })); pit.add(pool);
  const hazeU = { uTime: G0.uTime, uGlow: G0.uGlow }, HAZE = 9, haze = Array.from({ length: HAZE }, (_, i) => {
    const m = new T.Mesh(pool.geometry, new T.ShaderMaterial({ ...ADD, uniforms: { ...hazeU, uL: { value: i / (HAZE - 1) } }, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vQ; uniform float uTime,uL; uniform vec3 uGlow; ${NOISE}
        void main(){ float r=length(vQ); if(r>1.)discard; float a=atan(vQ.y,vQ.x), n=fbm(vQ*2.4+vec2(uTime*.10+uL*5.,-uTime*.13+uL*3.)); float beam=.55+.75*pow(vn(vec2(a*2.6+uL*.4,uTime*.16)),2.);
        gl_FragColor=vec4(uGlow*pow(n,1.7)*beam*mix(.085,.028,uL)*smoothstep(1.,.5,r),0.); }` })); m.renderOrder = 3 + i; pit.add(m); return m; });
  const MOTES = 130, moteG = new T.BufferGeometry(); moteG.setAttribute('position', new T.BufferAttribute(new Float32Array(MOTES * 3), 3)); moteG.setAttribute('seed', new T.BufferAttribute(new Float32Array(MOTES * 4).map(Math.random), 4));
  const moteU = { uTime: G0.uTime, uGlow: G0.uGlow, uK: rockU.uK, uZ: { value: new T.Vector2() }, uPx: { value: 1 }, uHot: { value: 0 }, uIn: { value: 1 } };
  const motes = new T.Points(moteG, new T.ShaderMaterial({ ...ADD, uniforms: moteU, vertexShader: `attribute vec4 seed; uniform float uTime,uK,uPx,uHot,uIn; uniform vec2 uZ; varying float vA;
      void main(){ float sp=mix(.045,.13,seed.w)*(1.+uHot*.8), k=fract(seed.x+uTime*sp), z=mix(uZ.x,uZ.y,k), a=seed.z*6.2831+k*3.2*(seed.w-.3)+sin(uTime*.7+seed.y*30.)*.12, r=(z<0.?84.:84.+z/uK*1.15)*uK*sqrt(seed.y);
      vec4 mv=modelViewMatrix*vec4(cos(a)*r,sin(a)*r,z,1.); gl_Position=projectionMatrix*mv; vA=pow(sin(3.14159*k),.7)*(.45+.55*sin(uTime*(2.+6.*seed.w)+seed.x*50.))*uIn; gl_PointSize=uPx*uK*mix(2.2,6.5,seed.w*seed.w)*940.*uK/-mv.z; }`,
    fragmentShader: 'varying float vA; uniform vec3 uGlow; void main(){ float d=length(gl_PointCoord-.5)*2.; float s=exp(-d*d*5.); gl_FragColor=vec4((uGlow*2.6+dot(uGlow,vec3(.33))*.8)*s*max(0.,vA),0.); }' })); motes.frustumCulled = false; motes.renderOrder = 20; scene.add(motes);

  // a lens of dark glass over the shaft carries the name of what you point at, and the brush size round its rim
  const lensU = { uInk: { value: null }, uGlow: G0.uGlow, uTint: { value: new T.Color() }, uNow: G0.uNow, uIn: { value: 0 }, uSw: { value: 9 }, uT: { value: 1 } };
  const lensM = new T.Mesh(pool.geometry, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: lensU,
    vertexShader: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ=position.xy; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vQ; varying vec3 vW; uniform sampler2D uInk; uniform vec3 uGlow,uTint; uniform float uIn,uSw,uT; ${ROOM} vec3 ink(vec2 q,float l){ return textureLod(uInk,q*.5+.5,l).rgb; }
      void main(){ float r=length(vQ); if(r>1.)discard; vec3 v=normalize(vW-cameraPosition); float dome=smoothstep(.80,1.,r); vec3 n=normalize(vec3(vQ*(.10+dome*1.1),1.)); vec2 sl=v.xy/max(.2,-v.z);
        vec3 i0=ink(vQ,0.); vec3 s1=ink(vQ+sl*.10-vec2(.022,-.030),2.4), s2=ink(vQ,4.4); float sh=clamp((s1.r+s1.g+s1.b*.5)*1.3,0.,1.), halo=clamp((s2.r+s2.g)*1.9,0.,1.);
        vec2 e=vec2(.0065,0.); vec3 k=vec3(1.,1.,.5); float ex=dot(ink(vQ+e.xy,.6)-ink(vQ-e.xy,.6),k), ey=dot(ink(vQ+e.yx,.6)-ink(vQ-e.yx,.6),k); float lite=max(0.,ex*.62-ey*.78), dark=max(0.,-ex*.62+ey*.78);
        float ap=clamp(.30+.18*smoothstep(1.,.2,r)+.45*sh+.45*halo,0.,.90); float cover=clamp(i0.r+i0.g+i0.b*.6,0.,1.); ap=max(ap,cover*.94);
        vec3 c=vec3(.95,.98,1.)*i0.r*(1.-.4*dark)*(.98+.12*vQ.y)+(uTint*.95+.14)*i0.g*(1.-.3*dark)+vec3(.78,.83,.86)*i0.b*.92+vec3(1.)*lite*.35+uTint*ink(vQ,3.).g*.14+uGlow*ink(vQ,3.4).r*.05;
        vec3 rf=reflect(v,n); float fr=.05+.95*pow(1.-clamp(dot(-v,n),0.,1.),4.); c+=around(rf,uGlow*1.2,-vQ/max(r,.01))*(fr*1.6+.012); c+=uGlow*(smoothstep(.020,.0,abs(r-.975))*1.5+dome*dome*.10);
        float sw=dot(vQ,vec2(.8,.6)), sx=uSw*2.8-1.4; c+=vec3(1.)*exp(-pow((sw-sx)/.10,2.))*.22*step(uSw,1.);
        gl_FragColor=vec4(c*uIn,ap*uIn); }` })); lensM.renderOrder = 21; pit.add(lensM);

  // the page round the hole: slabs prised up, cracks with light in them, broken pieces hanging in the air, and the shadow they throw
  const slabMat = new T.MeshStandardMaterial({ roughness: .66, metalness: .05, vertexColors: true });
  slabMat.onBeforeCompile = s => { s.uniforms.uK = rockU.uK; s.uniforms.uGlow = G0.uGlow; s.uniforms.uPic = rockU.uPic; s.uniforms.uPicH = rockU.uPicH; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 aPage; varying vec3 vPg; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vP=position; vPg=aPage;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vP; varying vec3 vPg; uniform sampler2D uPic; uniform float uPicH; uniform float uK; uniform vec3 uGlow; ${NOISE} ${ASIS} float chip(vec3 p){ vec2 q=(p.xy+p.z*.6)/uK; return fbm(q*.055)*.85+vn(q*.21)*.15; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n if(uPicH>0.&&vPg.z>.5)diffuseColor.rgb=asis(texture2D(uPic,vPg.xy/uPicH*.5+.5).rgb)*1.05; diffuseColor.rgb*=.62+.75*chip(vP);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float E=1.6*uK,n0=chip(vP); vec3 b=vec3(chip(vP+vec3(E,0,0))-n0,chip(vP+vec3(0,E,0))-n0,chip(vP+vec3(0,0,E))-n0); normal=normalize(normal-b*1.0); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=uGlow*.045*pow(max(0.,dot(normal,-normalize(vec3(vP.xy,.001)))),1.5);'); };
  const slabs = new T.Mesh(new T.BufferGeometry(), slabMat); slabs.castShadow = true; pit.add(slabs);
  const cracks = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .7, depthWrite: false })); pit.add(cracks);
  const crackU = { uGlow: G0.uGlow, uTime: G0.uTime, uWave: { value: -9 }, uHeat: rockU.uHeat };
  const seams = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ ...ADD, uniforms: crackU, side: T.DoubleSide, vertexShader: 'attribute float aD; varying float vD; void main(){ vD=aD; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying float vD; uniform vec3 uGlow; uniform float uTime,uWave,uHeat; ${NOISE} void main(){ float f=pow(max(0.,1.-vD),1.6); float w=exp(-pow((vD-uWave)*3.2,2.)); gl_FragColor=vec4((uGlow*(1.5*f*(.65+.35*vn(vec2(vD*9.-uTime*1.6,1.)))+2.6*w*(1.-vD))+vec3(1.,.36,.08)*uHeat*3.*f),0.); }` })); seams.renderOrder = 2; pit.add(seams);
  // the disc of page that was here, broken along its cracks; each plate flies on its own path, worked out from its age
  const plateU = { uAge: { value: 9 }, uK: rockU.uK, uPic: rockU.uPic, uPicH: rockU.uPicH, uPage: rockU.uPage, uGlow: G0.uGlow, uD: { value: 900 } };
  const plates = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ uniforms: plateU, side: T.DoubleSide, vertexShader: `attribute vec3 aMid,aVel,aSpin; attribute float aFace; varying vec3 vN,vW; varying vec2 vPg; varying float vF,vT; uniform float uAge,uK;
      mat3 spin(vec3 a){ float t=length(a)+1e-5; vec3 k=a/t; float c=cos(t),s=sin(t); return mat3(c)+(1.-c)*mat3(k*k.x,k*k.y,k*k.z)+s*mat3(0.,k.z,-k.y,-k.z,0.,k.x,k.y,-k.x,0.); }
      void main(){ float t=max(0.,uAge); mat3 R=spin(aSpin*t); vec3 c=aMid+aVel*uK*t+vec3(0.,0.,-1500.*uK)*t*t*.5; float fade=1.-smoothstep(.46,.80,uAge); vec3 p=c+R*(position-aMid)*fade; vN=R*normal; vPg=position.xy; vF=aFace; vT=t; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vN,vW; varying vec2 vPg; varying float vF,vT; uniform sampler2D uPic; uniform float uPicH,uK; uniform vec3 uPage,uGlow; ${NOISE} ${ROOM} ${ASIS} void main(){ vec3 v=normalize(vW-cameraPosition),n=normalize(vN); if(dot(n,v)>0.)n=-n; vec3 pg=uPicH>0.?texture2D(uPic,vPg/uPicH*.5+.5).rgb:uPage; float g=fbm(vPg/uK*.16); vec3 rock=vec3(.05,.056,.062)*(.4+1.3*g);
      float front=step(.5,vF), side=step(vF,.1); vec3 alb=mix(rock*.55,pg*(.86+.24*g),front); float k=max(0.,dot(n,normalize(vec3(-.45,.55,.78)))); vec3 c=alb*(.30+1.05*k)+uGlow*max(0.,-n.z*.6+.25-dot(n.xy,normalize(vW.xy+.001))*.5)*.22; c+=side*vec3(1.,.36,.07)*exp(-vT*3.4)*(.25+1.8*g*g)*1.6; c+=(1.-front)*(1.-side)*uGlow*.05*g; c+=around(reflect(v,n),uGlow,-normalize(vW.xy+.001))*.05*mix(.35,1.,front); c=mix(asis(pg)*1.04,c,max(1.-front,smoothstep(.0,.16,vT))); gl_FragColor=vec4(c,1.); }` })); plates.frustumCulled = false; scene.add(plates);
  function breakPage(o, K) {   // cut the disc into three rings of uneven slices whose edges wander but meet
    const P = [], M = [], V = [], S = [], F = [], R = o.OUT + 10 * K, rs = [0, .30, .62, 1], ns = [4, 9, 15], ph = rnd(0, 6), wob = (a, j) => 1 + .055 * Math.sin(a * 5 + ph + j * 2) + .035 * Math.sin(a * 11 + ph * 3 + j), th = 9 * K;
    for (let j = 0; j < 3; j++) { const n = ns[j], off = rnd(0, 6), cuts = Array.from({ length: n }, (_, k) => off + (k + rnd(-.28, .28)) / n * TAU); for (let k = 0; k < n; k++) {
      const a0 = cuts[k], a1 = k === n - 1 ? cuts[0] + TAU : cuts[k + 1], side = (a, f) => { const r = (rs[j] + (rs[j + 1] - rs[j]) * f); return a + .05 * Math.sin(r * 23 + a * 7) / (r + .35); }, edge = [], put = (a, r) => edge.push([Math.cos(a) * r, Math.sin(a) * r]);
      const r0 = a => rs[j] * R * (j ? wob(a, j - 1) : 0), r1 = a => rs[j + 1] * R * (j < 2 ? wob(a, j) : 1);
      const N = Math.max(3, Math.ceil((a1 - a0) / .16)); for (let q = 0; q <= N; q++) { const a = a0 + (a1 - a0) * q / N; put(q === 0 || q === N ? side(a, 1) : a, r1(a)); } for (const f of [.66, .33]) { const a = side(a1, f); put(a, r0(a1) + (r1(a1) - r0(a1)) * f); } if (j) for (let q = N; q >= 0; q--) { const a = a0 + (a1 - a0) * q / N; put(q === 0 || q === N ? side(a, 0) : a, r0(a)); } else put(0, 0); for (const f of [.33, .66]) { const a = side(a0, f); put(a, r0(a0) + (r1(a0) - r0(a0)) * f); }
      const m = [0, 1].map(q => edge.reduce((s, p) => s + p[q], 0) / edge.length), am = Math.atan2(m[1], m[0]), out = rnd(150, 520) * (.5 + j * .4), vel = [Math.cos(am) * out, Math.sin(am) * out, rnd(720, 1280) * (1.12 - j * .16)], sp = [rnd(-5, 5), rnd(-5, 5), rnd(-2.5, 2.5)];
      const tri = (a, b, c, f) => { P.push(...a, ...b, ...c); for (let q = 0; q < 3; q++) { M.push(m[0], m[1], -th / 2); V.push(...vel); S.push(...sp); F.push(f); } };
      for (let q = 0; q < edge.length; q++) { const a = edge[q], b = edge[(q + 1) % edge.length]; tri([...m, 0], [...a, 0], [...b, 0], 1); tri([...m, -th], [...b, -th], [...a, -th], .25); tri([...a, 0], [...a, -th], [...b, 0], 0); tri([...b, 0], [...a, -th], [...b, -th], 0); } } }
    const g = new T.BufferGeometry(); for (const [n, v, k] of [['position', P, 3], ['aMid', M, 3], ['aVel', V, 3], ['aSpin', S, 3], ['aFace', F, 1]]) g.setAttribute(n, new T.BufferAttribute(new Float32Array(v), k)); g.computeVertexNormals(); plates.geometry.dispose(); plates.geometry = g;
  }
  let pic = null, picTones = null;
  function takePage(o) {   // o.page is a picture of the page under the wheel, 2 * half across, or nothing
    if (pic) { pic.dispose(); pic = null; } picTones = null; const c = o.page; if (!c) { rockU.uPic.value = none0; rockU.uPicH.value = 0; return; }
    pic = new T.CanvasTexture(c); pic.colorSpace = T.SRGBColorSpace; pic.minFilter = T.LinearFilter; pic.generateMipmaps = false; rockU.uPic.value = pic; rockU.uPicH.value = G.half;
    try { const t = document.createElement('canvas'); t.width = t.height = 24; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; picTones = []; for (let y = 5; y < 19; y++) for (let x = 5; x < 19; x++) { const i = (y * 24 + x) * 4; picTones.push([d[i], d[i + 1], d[i + 2]]); } } catch { picTones = null; }
  }
  const shade = new T.Mesh(new T.BufferGeometry(), new T.ShadowMaterial({ opacity: .62, side: T.DoubleSide })); shade.receiveShadow = true; pit.add(shade);
  const spillU = { uGlow: G0.uGlow, uR: { value: new T.Vector2(1, 2) } };   // light from the hole lying on the page
  const spillM = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ ...ADD, uniforms: spillU, side: T.DoubleSide, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vQ; uniform vec3 uGlow; uniform vec2 uR; void main(){ float k=clamp((length(vQ)-uR.x)/(uR.y-uR.x),0.,1.); gl_FragColor=vec4(uGlow*.10*pow(1.-k,3.2),0.); }` })); spillM.renderOrder = 1; pit.add(spillM);
  const SH = 54, rockG = new T.IcosahedronGeometry(1, 0); { const p = rockG.attributes.position, seen = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, .62 + Math.random() * .62); const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } rockG.computeVertexNormals(); }
  const shards = new T.InstancedMesh(rockG, new T.MeshStandardMaterial({ roughness: .62, metalness: .1, flatShading: true }), SH), SD = []; shards.castShadow = true; shards.frustumCulled = false; scene.add(shards);
  // loose matter: chunks when it opens, cells leaping and pouring out of the tank you point at
  const MAXB = 460, glowBit = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.7;'); }; return m; };
  const forms = [[new T.BoxGeometry(1, 1, 1), .5], [new T.IcosahedronGeometry(.56, 2), .18], [rockG.clone().scale(.62, .62, .62), .7]].map(([g, rough], i) => { const m = new T.InstancedMesh(g, glowBit(new T.MeshStandardMaterial({ roughness: rough, flatShading: i === 2 })), MAXB); m.frustumCulled = false; m.castShadow = true; m.count = 0; m.setColorAt(0, new T.Color()); scene.add(m); return m; });
  // splinters of glass from a tile that has been struck
  const SPL = 90, splG = new T.BufferGeometry(); splG.setAttribute('position', new T.BufferAttribute(new Float32Array([-.6, -.5, 0, .7, -.35, 0, -.05, .75, 0]), 3)); splG.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  const splU = { uTint: { value: new T.Color() } }, spl = new T.InstancedMesh(splG, new T.ShaderMaterial({ ...ADD, uniforms: splU, side: T.DoubleSide, vertexShader: 'varying vec3 vN,vW; varying vec2 vB; void main(){ vB=position.xy; mat4 m=modelMatrix*instanceMatrix; vN=normalize(mat3(m)*normal); vec4 w=m*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vN,vW; varying vec2 vB; uniform vec3 uTint; ${ROOM} void main(){ vec3 v=normalize(vW-cameraPosition),n=normalize(vN); if(dot(n,v)>0.)n=-n; vec3 r=reflect(v,n); float f=.10+.9*pow(1.-abs(dot(n,v)),3.); float e=min(min(vB.y+.5+.1*vB.x,(.75-vB.y)*.55-vB.x+.28),(.75-vB.y)*.5+vB.x-.0+.30); gl_FragColor=vec4(uTint*(.10+f*.7)+vec3(.9,.97,1.)*(room(r)*2.6+f*.25)+uTint*smoothstep(.10,.0,e)*1.1,0.); }` }), SPL); spl.frustumCulled = false; spl.count = 0; spl.renderOrder = 25; scene.add(spl); const splinters = [];
  // dust thrown up by a blow
  const DU = 46, dustG = new T.BufferGeometry(); dustG.setAttribute('position', new T.BufferAttribute(new Float32Array(DU * 3), 3)); dustG.setAttribute('seed', new T.BufferAttribute(new Float32Array(DU * 4).map(Math.random), 4));
  const dustU = { uAge: { value: 9 }, uR: { value: 1 }, uPx: moteU.uPx, uK: rockU.uK, uTone: { value: new T.Color() }, uGlow: G0.uGlow }, dust = new T.Points(dustG, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: dustU, vertexShader: `attribute vec4 seed; uniform float uAge,uR,uPx,uK; varying float vA,vS; varying vec2 vD; void main(){ float a=seed.x*6.2831, k=1.-exp(-uAge*(2.2+2.*seed.w)); float r=uR*(.55+k*(.42+.55*seed.y)); vD=vec2(cos(a),sin(a)); vS=seed.z; vec4 mv=modelViewMatrix*vec4(vD*r,(10.+60.*seed.z*k)*uK,1.); gl_Position=projectionMatrix*mv; vA=smoothstep(0.,.05,uAge)*pow(max(0.,1.-uAge/(.8+.7*seed.w)),1.6); gl_PointSize=min(400.,uPx*uK*(60.+150.*k)*(.6+.7*seed.z)); }`,
    fragmentShader: `varying float vA,vS; varying vec2 vD; uniform vec3 uTone,uGlow; ${NOISE} void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; float f=fbm(q*4.+vS*19.); float a=smoothstep(1.,.15,d+(.55-f)*.9)*vA*.5; if(a<.004)discard; vec3 lit=uTone*(.6+.8*f)+uGlow*.35*smoothstep(.1,-.5,dot(vec2(q.x,-q.y),vD)); gl_FragColor=vec4(lit,a); }` })); dust.frustumCulled = false; dust.renderOrder = 22; dust.visible = false; scene.add(dust);
  const live = [], dummy = new T.Object3D(), tint = new T.Color(), ink = new T.Color(), upv = new T.Vector3(0, 1, 0), dir = new T.Vector3(); shards.setColorAt(0, tint);   // so the shaders are built with colours from the start

  /* glow: the frame's bright parts are shrunk step by step and blurred back up, then laid over the frame */
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const flat = new T.Scene(), flatCam = new T.Camera(), quad = new T.Mesh(tri); quad.frustumCulled = false; flat.add(quad);
  const FV = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', post = (f, u) => new T.ShaderMaterial({ uniforms: u, vertexShader: FV, fragmentShader: 'varying vec2 vU;' + f, depthTest: false, depthWrite: false, blending: T.NoBlending });
  const pick = post('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i%2,i/2)*2.-1.; c+=min(texture2D(t,vU+o*px).rgb,vec3(9.)); } c*.25; c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.55,1.5,l),1.); }', { t: { value: null }, px: { value: new T.Vector2() } });
  const down = post('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vU).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i%2,i/2)*2.-1.; c+=texture2D(t,vU+o*px).rgb; } gl_FragColor=vec4(c/8.,1.); }', { t: { value: null }, px: { value: new T.Vector2() } });
  const up = post('uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(t,vU+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y))); gl_FragColor=vec4(texture2D(b,vU).rgb+c/16.*k,1.); }', { t: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } });
  // light streaming out from the middle through whatever stands in it
  const rays = post(`uniform sampler2D t; uniform float uNow; ${NOISE} void main(){ vec2 d=(vec2(.5)-vU); vec3 c=vec3(0.); float w=1.,s=0.; float jt=h21(gl_FragCoord.xy); for(int i=0;i<30;i++){ float k=(float(i)+jt)/30.; c+=texture2D(t,vU+d*k*.62).rgb*w; s+=w; w*=.955; } float a=atan(d.y,d.x); float st=.45+.9*vn(vec2(a*11.,uNow*.22))*vn(vec2(a*29.+4.,uNow*.31+3.))*2.; gl_FragColor=vec4(c/s*st,1.); }`, { t: { value: null }, uNow: G0.uNow });
  let raysTo = null;
  const fin = post(`uniform sampler2D t,b,y; uniform float uBloom,uTime,uNow,uShim,uFlash,uZoom; uniform vec3 uShock,uGlow; uniform vec2 uPt,uShockAt,uJolt; ${NOISE}
    vec3 tone(vec3 c){ c+=vec3(0.,.30,.05)*max(0.,c.r-.75)*clamp((c.r-max(c.b*1.6,c.g))/max(c.r,.01),0.,1.); float x=min(c.r,min(c.g,c.b)), o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<.74)return max(c,0.); float d=1.-.74, n=1.-d*d/(p+d-.74); c*=n/p; float g=1.-1./(.07*(p-n)+1.); return max(mix(c,vec3(n),g),0.); }
    vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); }
    void main(){
      vec2 q=(vU-.5)*uPt.x, uv=(vU-.5)*uZoom+.5+uJolt/uPt.x; float r=length(q); vec2 qs=q-uShockAt; float rs=length(qs);
      float w=(rs-uShock.x)/uShock.z, ring=exp(-w*w)*uShock.y; vec2 push=qs/max(rs,1.)*ring*w*11./uPt.x; uv-=push;                                 // the wave bends what it passes
      float h=uShim*smoothstep(uPt.y*1.6,0.,r); uv+=(vec2(vn(q*.07+vec2(0.,-uNow*1.6)),vn(q*.07+vec2(9.,-uNow*1.8)))-.5)*h/uPt.x*1.5;   // air over fire
      vec4 s=texture2D(t,uv); vec2 ca=push*.55+(uv-.5)*(uFlash*.010); if(dot(ca,ca)>1e-8){ s.r=texture2D(t,uv+ca).r; s.b=texture2D(t,uv-ca).b; } vec3 bl=texture2D(b,uv).rgb*uBloom+(texture2D(y,uv).rgb*2.+texture2D(y,uv+vec2(.004,.002)).rgb+texture2D(y,uv+vec2(-.002,.004)).rgb+texture2D(y,uv+vec2(-.004,-.002)).rgb+texture2D(y,uv+vec2(.002,-.004)).rgb)/6.*.42+uGlow*ring*.9; bl+=(uGlow+.30)*uFlash*exp(-rs*rs/(uPt.y*uPt.y*2.2))*1.35; float a=clamp(s.a,0.,1.);
      vec3 S=enc(tone(s.rgb/max(a,.02)*step(.004,a)+bl*1.)), B=enc(tone(bl+max(s.rgb-s.rgb*step(.004,a),0.))); float ba=max(B.r,max(B.g,B.b));
      S=mix(S,S*S*(3.-2.*S),.22);                                                                                                 // a little more contrast
      vec3 o=S*a+B*(1.-a); o+=(h21(q+fract(uTime))-.5)/255.*a; gl_FragColor=vec4(o,clamp(a+(1.-a)*ba*.8,0.,1.)); }`,
    { t: { value: null }, b: { value: null }, uBloom: { value: .52 }, uTime: G0.uTime, uShim: { value: 0 }, y: { value: null }, uNow: G0.uNow, uFlash: { value: 0 }, uZoom: { value: 1 }, uShockAt: { value: new T.Vector2() }, uJolt: { value: new T.Vector2() }, uShock: { value: new T.Vector3(0, 0, 1) }, uGlow: G0.uGlow, uPt: { value: new T.Vector2(1, 1) } });
  let main = null, mips = [], ups = [];
  function buffers(px) {
    if (main && main.width === px) return; for (const r of [main, raysTo, ...mips, ...ups]) r && r.dispose();
    main = new T.WebGLRenderTarget(px, px, { type: T.HalfFloatType, samples: sharp * dpr > 1.4 && dpr < 1.5 ? 2 : 4 }); mips = []; ups = []; let s = px >> 1; raysTo = new T.WebGLRenderTarget(px >> 2, px >> 2, { type: T.HalfFloatType, depthBuffer: false });
    for (let k = 0; k < 6 && s > 6; k++, s >>= 1) { const o = { type: T.HalfFloatType, depthBuffer: false }; mips.push(new T.WebGLRenderTarget(s, s, o)); ups.push(new T.WebGLRenderTarget(s, s, o)); }
  }
  const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(flat, flatCam); };
  function present() {
    renderer.setRenderTarget(main); renderer.render(scene, cam); const n = mips.length;
    pick.uniforms.t.value = main.texture; pick.uniforms.px.value.setScalar(.5 / main.width * 2); run(pick, mips[0]);
    for (let k = 1; k < n; k++) { down.uniforms.t.value = mips[k - 1].texture; down.uniforms.px.value.setScalar(1 / mips[k - 1].width); run(down, mips[k]); }
    let from = mips[n - 1]; for (let k = n - 2; k >= 0; k--) { up.uniforms.t.value = from.texture; up.uniforms.b.value = mips[k].texture; up.uniforms.px.value.setScalar(1 / from.width); up.uniforms.k.value = .78; run(up, ups[k]); from = ups[k]; }
    rays.uniforms.t.value = mips[2].texture; run(rays, raysTo); fin.uniforms.y.value = raysTo.texture;
    fin.uniforms.t.value = main.texture; fin.uniforms.b.value = from.texture; run(fin, null);
  }

  let G = null, openedAt = 0, shutAt = -1e9, closing = 0, camX = 0, camY = 0, tX = 0, tY = 0, last = 0, noise = () => 0, done = null, raf = 0, ripAt = 0, ripN = 0, clock = 100, mode = -1, waveAt = -1e9, onAmt = 0, quake = 0, flash = 0, landed = 0, landSw = 0, hovK = -1, hovAt = 0, dustAt = -1e9, shake = null, zoom = 0, dim = 0, lensAt = -1e9;
  const say = (n, ...a) => { const s = G && G.sound; if (s && !G.still) s[n](...a); };
  const blow = (q, f, z = 0) => { quake = Math.max(quake, q); flash = Math.max(flash, f); zoom = Math.max(zoom, z); };
  const D = () => G.D, seen = (r, z) => r * (D() - z) / D();                                                             // the radius that shows as r from straight above
  const page = (P, z) => { const k = D() / (D() - z); return [camX + (P[0] - camX) * k, camY + (P[1] - camY) * k]; };   // where a raised point is seen, on the page plane

  const inks = new Map(); let inkKey = '', hubKey = '', hubTex = null, inkQ = 2;
  const picture = c => { const t = new T.CanvasTexture(c); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; return t; };
  function inkOf(key, draw) { let t = inks.get(key); if (!t) inks.set(key, t = picture(draw())); return t; }
  function sized() { const px = Math.round(G.half * 2 * dpr * sharp); renderer.setSize(px, px, false); buffers(px); moteU.uPx.value = dpr * sharp; }
  function pace(now) { const d = now - lastT; lastT = now; if (!look.auto || d > 400 || now - openedAt < 900) return; slow = clamp(slow + (d > 21 ? 1 : -1.5), 0, 60); if (slow >= 24 && sharp > .5) { sharp = sharp > 1.05 ? Math.max(1, sharp * .75) : sharp > .8 ? .72 : .5; if (sharp < 1.12 && sharp > 1) sharp = 1; slow = 0; sized(); } }
  function begin(o) {   // {K, C, R0, R1, T0, T1, OUT, pageColor:[r,g,b], now, still}
    if (raf) { cancelAnimationFrame(raf); raf = 0; } if (done) { done(); done = null; }
    const K = o.K; const quick = !o.still && o.now - shutAt < 6500; G = { ...o, quick, rate: quick ? 1.75 : 1, D: 940 * K, half: Math.round(o.OUT * SPAN) };
    G.hT = 74 * K; G.zG = -62 * K; G.hG = 70 * K; G.bed = -88 * K; G.bed2 = -146 * K; G.deep = -146 * K - 330 * look.depth * K; G.shaft = seen(G.R0 - 7 * K, G.zG);
    pit.visible = true; openedAt = o.now; closing = 0; last = o.now; camX = camY = 0; tX = -30 * K; tY = -64 * K; live.length = 0; waveAt = -1e9; mode = -1; onAmt = 0; quake = flash = zoom = 0; landed = 0; landSw = 0; hovK = -1; splinters.length = 0; shake = o.shake || null; fin.uniforms.uShockAt.value.set(0, 0); if (!o.still) { blow(quick ? 6 : 15, quick ? .5 : 1, quick ? .03 : .09); if (!quick) dustAt = o.now; o.sound && o.sound.open(quick); }
    sized(); fin.uniforms.uPt.value.set(G.half * 2, G.R0); moteU.uZ.value.set(G.deep + 20 * K, 250 * K);
    Object.assign(canvas.style, { position: 'absolute', inset: 'auto', left: (o.C - G.half) + 'px', top: (o.C - G.half) + 'px', width: G.half * 2 + 'px', height: G.half * 2 + 'px', pointerEvents: 'none', maxWidth: 'none' });
    const pc = o.pageColor || [21, 24, 22]; rockU.uPage.value.setRGB(pc[0] / 255, pc[1] / 255, pc[2] / 255, T.SRGBColorSpace); rockU.uK.value = K; rockU.uDeep.value = -G.deep / K; dustU.uR.value = o.OUT; dustU.uTone.value.setRGB((pc[0] * .5 + 58) / 255, (pc[1] * .5 + 60) / 255, (pc[2] * .5 + 64) / 255, T.SRGBColorSpace);
    // every hole tears differently
    const ph = Array.from({ length: 9 }, () => Math.random() * TAU), am = [.5, .4, .34, .3, .3, .26, .22, .2, .2], fr = [2, 3, 5, 8, 13, 21, 34, 47, 71];
    noise = (a, j = 0) => { let v = 0; for (let k = 0; k < 9; k++) v += Math.sin(a * fr[k] + ph[k] + j * (k + 1) * .7) * am[k]; return v / 1.5; };
    const torn = a => G.OUT + (9 + 7 * noise(a)) * K, w = 5 * K, n = 260, y = [G.bed2, G.deep], at = f => y[0] + (y[1] - y[0]) * f;
    G.F = o.F || Math.max(1, K / .82); { const k = [K.toFixed(3), G.F.toFixed(3), dpr].join(); if (k !== inkKey) { for (const t of inks.values()) t.dispose(); inks.clear(); hubTex && hubTex.dispose(); hubTex = null; hubKey = ''; inkKey = k; inkQ = Math.min(4, Math.max(2.4, dpr * 1.7)); } }
    lensM.scale.set(112 * K, 112 * K, 1); lensM.position.z = -12 * K; lensU.uIn.value = 0; lensU.uInk.value = hubTex || G0.none;
    ground.geometry.dispose();
    ground.geometry = lathe([[G.OUT + 16 * K, 0, w * 1.4], [G.OUT + 9 * K, 0, w * 1.4], [G.OUT + 7 * K, -9 * K, w * 1.3], [G.OUT + 11 * K, -26 * K, w], [G.OUT + 9 * K, -50 * K, w], [G.OUT + 14 * K, G.bed, w * .4],
      [seen(G.T0 - 6 * K, G.bed), G.bed, w * .3], [seen(G.T0 - 8 * K, G.bed), G.bed - 14 * K, w * .6], [seen(G.T0 - 7 * K, G.bed2), G.bed2, w * .4],
      [G.shaft + 3 * K, G.bed2, w * .3], [G.shaft, at(.05), w * .8], [G.shaft + 6 * K, at(.18), w * 1.5], [G.shaft - 3 * K, at(.36), w * 1.5], [G.shaft + 5 * K, at(.55), w * 1.6], [G.shaft - 2 * K, at(.76), w * 1.5], [G.shaft + 3 * K, at(1.02), w * 1.2]], n, noise);
    takePage(o); buildPage(torn, pc, K); if (!o.still && !quick) breakPage(o, K);
    spillM.geometry.dispose(); spillM.geometry = lathe([[G.OUT * SPAN, .4 * K, 0], [G.OUT + 6 * K, .4 * K, 3 * K]], 120, noise); spillU.uR.value.set(G.OUT, G.OUT * SPAN);
    pool.scale.set(G.shaft + 9 * K, G.shaft + 9 * K, 1); pool.position.z = G.deep;
    haze.forEach((m, i) => { const f = i / (HAZE - 1), z = G.deep + (40 * K - G.deep) * Math.pow(f, .9) * .98 + 14 * K; m.position.z = z; const r = z > G.zG ? G.shaft * 1.18 : G.shaft * 1.0; m.scale.set(r, r, 1); });
    for (const m of blocks) m.visible = false;
    key.position.set(-560 * K, 620 * K, 760 * K); cool.position.set(700 * K, -520 * K, 260 * K); const s = G.OUT * 1.55, sc = key.shadow.camera; sc.left = sc.bottom = -s; sc.right = sc.top = s; sc.near = 200 * K; sc.far = 2100 * K; sc.updateProjectionMatrix();
    // pieces of the page that never came down
    SD.length = 0; for (let k = 0; k < SH; k++) { const big = k < 9, a = k / SH * TAU * 3.7 + Math.random() * .5; SD.push({ a, r: G.OUT + rnd(-2, big ? 40 : 72) * K, z: rnd(16, big ? 70 : 170) * K, s: (big ? rnd(9, 17) : 2 + Math.pow(Math.random(), 2) * 8) * K, f: [rnd(.7, 1.3), rnd(.55, 1), rnd(.35, .8)], v: rnd(.008, .03), rx: rnd(0, 6), ry: rnd(0, 6), wx: rnd(-.35, .35), wy: rnd(-.35, .35), b: rnd(0, 6) });
      const own = Math.random() < .7, m = rnd(1, 1.9); own ? tint.setRGB(Math.min(255, pc[0] * m + 26) / 255, Math.min(255, pc[1] * m + 28) / 255, Math.min(255, pc[2] * m + 30) / 255, T.SRGBColorSpace) : tint.set(['#38403f', '#4a4640', '#2a3133'][k % 3]); shards.setColorAt(k, tint); } shards.instanceColor.needsUpdate = true;
    if (!o.still) for (let k = 0; k < (quick ? 90 : 270); k++) {   // the page that was here, thrown up out of the hole
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * G.OUT * .8, v = 90 + Math.random() * 360, own = Math.random() < .55, sh = .8 + Math.random() * .9, hot = k % 6 === 0;
      live.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: -30 * K * Math.random(), vx: Math.cos(a) * v * K, vy: Math.sin(a) * v * K, vz: (280 + Math.random() * 560) * K, g: -1500 * K, s: (hot ? 1.6 + Math.random() * 3 : 2.5 + Math.random() * 10) * K, f: .35 + Math.random() * .5, rx: Math.random() * 6, ry: Math.random() * 6, wx: rnd(-8, 8), wy: rnd(-8, 8),
        c: hot ? [255, 150, 60] : own ? (picTones ? picTones[Math.random() * picTones.length | 0] : pc).map(c => Math.min(255, c * (picTones ? .9 : sh) + 14)) : [[52, 59, 58], [40, 46, 46], [74, 70, 62]][k % 3], e: hot ? 4 : 1, t: o.now, life: 700 + Math.random() * 600, form: hot ? 1 : 2 });
    }
    return canvas;
  }
  function buildPage(torn, pc, K) {
    const P = [], C = [], U = [], tri3 = (a, b, c, col, ua, ub, uc) => { P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) C.push(...col); if (ua) U.push(...ua, 1, ...ub, 1, ...uc, 1); else U.push(0, 0, 0, 0, 0, 0, 0, 0, 0); };
    const lin = (v, m) => { tint.setRGB(Math.min(1, v[0] / 255 * m), Math.min(1, v[1] / 255 * m), Math.min(1, v[2] / 255 * m), T.SRGBColorSpace); return [tint.r, tint.g, tint.b]; };
    const lift = pc.map(c => c + 20), sideC = lin(lift, 2.5), under = lin(lift, .7);
    let a = Math.random();
    while (a < TAU + .1) {
      const span = Math.random() < .25 ? rnd(.26, .46) : rnd(.07, .2); if (Math.random() < .36) { a += span * .8; continue; }
      const topC = lin(lift, .9 + Math.random() * .45), m = a + span / 2, tilt = rnd(.12, .62) + (span < .15 ? rnd(0, .5) : 0), len = (14 + Math.random() * 20 + span * 60) * K, th = 4.5 * K, q = 3 + Math.round(span * 12), pts = [];
      for (let i = 0; i <= q; i++) { const b = a + span * i / q; pts.push([b, torn(b) + 2 * K, 0]); }
      for (let i = q; i >= 0; i--) { const b = a + span * i / q + rnd(-.015, .015); pts.push([b, torn(b) + len * (.35 + .65 * Math.sin((i + .5) / (q + 1) * Math.PI)) * rnd(.7, 1.2), 1]); }
      const top = pts.map(([b, r, o]) => { const r0 = torn(b) + 2 * K, l = (r - r0) * o; return [Math.cos(b) * (r0 + l * Math.cos(tilt)), Math.sin(b) * (r0 + l * Math.cos(tilt)), 1.5 * K + l * Math.sin(tilt) + (o ? 0 : th * .3)]; });
      const low = top.map(p => [p[0] + Math.cos(m) * th * Math.sin(tilt) * .6, p[1] + Math.sin(m) * th * Math.sin(tilt) * .6, p[2] - th * Math.cos(tilt)]), N = top.length, mid = [0, 1, 2].map(j => top.reduce((s, p) => s + p[j], 0) / N); mid[2] += 1.2 * K; const lay = pts.map(([b, r]) => [Math.cos(b) * r, Math.sin(b) * r]), lm = [0, 1].map(j => lay.reduce((s, p) => s + p[j], 0) / N);
      for (let i = 0; i < N; i++) { const j = (i + 1) % N; tri3(mid, top[j], top[i], topC, lm, lay[j], lay[i]); tri3(mid, top[i], top[j], topC, lm, lay[i], lay[j]); tri3(top[i], low[i], top[j], sideC); tri3(top[j], low[i], low[j], under); tri3(top[i], top[j], low[i], sideC); tri3(top[j], low[j], low[i], under); }
      a += span + Math.random() * .05;
    }
    const geo = (P, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); for (const [k, v, n] of extra || []) g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), n)); return g; };
    slabs.geometry.dispose(); slabs.geometry = geo(P, [['color', C, 3], ['aPage', U, 3]]); slabs.geometry.computeVertexNormals();
    const Q = [], S = [], SDist = [], seg = (O, x0, y0, x1, y1, w0, w1, z, d0, d1) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, A = [x0 + nx * w0, y0 + ny * w0, z], B = [x0 - nx * w0, y0 - ny * w0, z], c = [x1 + nx * w1, y1 + ny * w1, z], d = [x1 - nx * w1, y1 - ny * w1, z]; O.push(...A, ...B, ...c, ...c, ...B, ...d); if (O === S) SDist.push(d0, d0, d1, d1, d0, d1); };
    const crack = (x, y, dir, len, w0, d0) => { let l = 0, w = w0; while (l < len) { const s = (6 + Math.random() * 13) * K, nd = dir + (Math.random() - .5) * 1.1, x1 = x + Math.cos(nd) * s, y1 = y + Math.sin(nd) * s, w1 = w0 * (1 - Math.min(1, (l + s) / len)), a0 = d0 + (1 - d0) * l / len, a1 = d0 + (1 - d0) * Math.min(1, (l + s) / len);
      seg(Q, x, y, x1, y1, w, w1, .3 * K); seg(S, x, y, x1, y1, w * .5, w1 * .5, .5 * K, a0, a1); if (Math.random() < .26 && w > .5 * K) crack(x1, y1, dir + (Math.random() < .5 ? .8 : -.8), len * .38, w * .65, a1); x = x1; y = y1; l += s; w = w1; } };
    for (let k = 0; k < 24; k++) { const b = (k + Math.random() * .8) / 24 * TAU, r = torn(b) - 2 * K; crack(Math.cos(b) * r, Math.sin(b) * r, b, (30 + Math.pow(Math.random(), 1.5) * 100) * K, (1.2 + Math.random() * 1.9) * K, 0); }
    cracks.geometry.dispose(); cracks.geometry = geo(Q); seams.geometry.dispose(); seams.geometry = geo(S, [['aD', SDist, 1]]);
    shade.geometry.dispose(); shade.geometry = lathe([[G.OUT * SPAN, 0, 0], [G.OUT + 14 * K, 0, 4 * K]], 160, noise); { const n = shade.geometry.attributes.normal.array; for (let i = 0; i < n.length; i += 3) { n[i] = n[i + 1] = 0; n[i + 2] = 1; } }
  }
  function dress(mesh, r0, r1, c, half, z, h, bev) {
    const u = mesh.material.userData.u, sig = `${r0.toFixed(1)},${r1.toFixed(1)},${c.toFixed(4)},${half.toFixed(4)},${h | 0}`;
    if (mesh.userData.sig !== sig) { mesh.userData.sig = sig; shapeBlock(mesh.geometry, r0, r1, c - half, c + half, h, bev); }
    mesh.position.z = z; mesh.visible = true; u.uR.value.set(r0, r1); u.uA.value.set(c, half); u.uH.value = h; u.uK.value = G.K; return u;
  }

  /* one frame. tiles: [{a0,a1,full,color,kind,hover,sel,lift,top,bottom}] (top and bottom: the tile at rest, in screen offsets), groups: [{c,half,hot,lift}], hub: {color,kind,on} */
  function frame({ now, tiles, groups, hub, pointer, switched, spill }) {
    if (!G || closing) return; const K = G.K, dt = clamp((now - last) / 1000, .001, .05); last = now; const still = G.still; if (!still) pace(now);
    const age = still ? 1e6 : (now - openedAt) * G.rate, sec = now * .001; G0.uNow.value = sec % 4000; clock = (clock + (still ? 0 : dt * .55 * look.speed)) % 4000; G0.uTime.value = clock; G0.uFast.value = (G0.uFast.value + (still ? 0 : dt * Math.min(1, look.speed * 6))) % 4000;   // the pool and the light below take their time
    // look: the head follows the pointer, leans in from the near side, and never sits perfectly still
    if (pointer) { const q = 125 * look.turn * K; tX = clamp(pointer[0] / G.OUT, -1.2, 1.2) * q; tY = clamp(-pointer[1] / G.OUT, -1.2, 1.2) * q - 34 * K * look.turn; }
    if (!still) { const f = 1 - Math.pow(.002, dt); camX += (tX + Math.sin(sec * .55) * 26 * K * look.turn - camX) * f; camY += (tY + Math.cos(sec * .43) * 20 * K * look.turn - camY) * f; }
    lens();
    const grown = Math.max(.02, back((age - 55) / 430)); pit.scale.set(grown, grown, 1);
    { const c = Math.max(1, .96 * back(age / 170) / grown); cracks.scale.set(c, c, 1); seams.scale.set(c, c, 1); slabs.scale.z = still ? 1 : 1 + 2.6 * Math.pow(clamp(1 - age / 520), 2); }   // the cracks get there first, then the page heaves
    if (!still) { quake *= Math.pow(.0022, dt); flash *= Math.pow(.0002, dt); zoom *= Math.pow(.0016, dt); jolt(); }
    dustU.uAge.value = (now - dustAt) / 1000; dust.visible = dustU.uAge.value < 1.7; plateU.uAge.value = G.quick || still ? 9 : (now - openedAt - 25) / 1000; plates.visible = plateU.uAge.value < .80; rockU.uHeat.value = still ? 0 : Math.pow(clamp(1 - age / 1700), 2.2);
    const hk = tiles.findIndex(t => t.hover); if (hk !== hovK) { hovK = hk; hovAt = now; if (hk >= 0 && !still && now - openedAt > 700) clunk(tiles[hk], now); }
    const focus = hk >= 0 ? 1 : 0; dim += (focus - dim) * (still ? 1 : 1 - Math.pow(.004, dt));
    const swAt = Math.max(switched || 0, openedAt + 150 / G.rate), first = swAt <= openedAt + 151, sw = still ? 1e6 : (now - swAt) * (first ? G.rate : 1); let b = 0; const glow = [];
    tiles.forEach((t, i) => {
      if (landSw !== swAt) { if (landSw && !first) say('group'); landSw = swAt; landed = 0; }
      const m = blocks[b++] || newBlock(), k = (sw - i * 17) / 330, upk = slam(k); if (!still && i === landed && k > .60 && k < 1.6) { landed++; if (!first || i % 3 === 0) thud(t, now, tiles.length > 9 ? .8 : 1.8); if (tiles.length < 10 || i % 2 === 0) say('land', Math.cos((t.a0 + t.a1) / 2) * .7, tiles.length > 9); }
      const r = (G.T0 + G.T1) / 2, c = (t.a0 + t.a1) / 2, z = -(1 - upk) * 230 * K + t.lift * 40 * K;
      const u = dress(m, G.T0 + 1.5 * K, G.T1 - 1.5 * K, c, (t.a1 - t.a0) / 2 - 3.4 * K / r, z, G.hT, 2.8 * K); m.rotation.z = (1 - ease(k)) * .22;
      u.uBorder.value = 5.6 * K; u.uTint.value.set(t.hover ? t.color : t.sel ? '#d9ee9d' : t.color); u.uRim.value = t.hover ? 1 : t.sel ? .6 : 0; u.uTick.value = t.sel ? 1.5 : t.hover ? 2.2 : .55; u.uLive.value = t.lift; u.uDim.value = clamp(.2 + upk * .8);
      m.material.color.set(t.sel ? '#141c14' : '#101416'); u.uTank.value = 1; u.uDepth.value = (30 + 14 * t.lift) * look.relief * K; u.uLab.value.set(Math.cos(c) * r, -Math.sin(c) * r);
      const heat = HOT[t.kind] || 0, sc = SCENE[t.full] || [0, 0]; u.uScene.value = sc[0]; u.uVar.value = sc[1]; u.uCol.value.set(t.color); u.uSeed.value = (i * .377) % 1; u.uFloor.value = (-t.bottom + Math.sin(c) * r) / (50 * K); u.uRoof.value = (-t.top + Math.sin(c) * r) / (50 * K);
      { const w = 138 * K, h = 92 * K, step = Math.min(TAU / tiles.length, TAU / 7.5), rest = step * r, c0 = tiles.reduce((q, t) => q + (t.a0 + t.a1) / 2, 0) / tiles.length + (i - (tiles.length - 1) / 2) * step; u.uInk.value = t.name ? inkOf('t' + t.full + '|' + tiles.length, () => { const [ox, max] = berth(c0, step, r, 17 * G.F, K); return tileInk(t, w, h, G.F, Math.min(w * .96 - 2 * Math.abs(ox), max), inkQ, ox); }) : G0.none; u.uInkC.value.copy(u.uLab.value); u.uInkB.value.set(w / 2, h / 2).multiplyScalar(1 + .20 * t.lift); }
      u.uShow.value = (.80 + (t.sel ? .14 : 0) + .50 * clamp(t.lift)) * (1 - .30 * dim * (1 - clamp(t.lift))); u.uSweep.value = t.hover ? (now - hovAt) / 620 : 9; u.uHit.value = 0; glow.push([(BRIGHT[sc[0]] || .05) * (1 + 1.5 * t.lift) * (heat ? .92 + .08 * Math.sin(clock * 9 + i * 2) : 1), Math.cos(c) * r, -Math.sin(c) * r, z, t.color]);
      if (t.hover && t.kind && !still) { if (Math.random() < .5) toss(t, c, z, now, false); if (!GAS.test(t.kind)) { const n = 1.6 * dt * 60; for (let q = Math.floor(n + Math.random()); q > 0; q--) toss(t, c, z, now, true); } else if (Math.random() < .5) toss(t, c, z, now, false); }
    });
    groups.forEach((g, i) => {
      const m = blocks[b++] || newBlock(), z = G.zG + (g.hot ? 14 * K : 0) + (g.lift || 0) * 11 * K - (1 - slam((age - 90 - i * 26) / 340)) * 240 * K, rr = (G.R0 + G.R1) / 2; m.rotation.z = 0;
      const u = dress(m, seen(G.R0 + 1.5 * K, G.zG), seen(G.R1 - 1.5 * K, G.zG), g.c, g.half - 3.6 * K / rr, z, G.hG, 3.4 * K);
      m.material.color.set(g.hot ? '#16200f' : '#0c1012'); u.uTank.value = 0; u.uTint.value.set('#d9ee9d'); u.uBorder.value = 5 * K; u.uRim.value = g.hot ? 1.25 : (g.lift || 0) * .5; u.uTick.value = 0; u.uDim.value = 1; u.uLive.value = 0; u.uSeed.value = i * .173; u.uHit.value = 0; { const hf = G.R1 + 6 * K; u.uInk.value = g.name ? inkOf('ring', () => ringInk(groups, hf, G.R0, G.R1, G.F, inkQ)) : G0.none; u.uInkC.value.set(0, 0); u.uInkB.value.setScalar(seen(hf, G.zG)); } u.uSweep.value = 9;
    });
    for (; b < blocks.length; b++) blocks[b].visible = false;
    if (hub && hub.name) { const k = [hub.name, hub.brush, hub.group].join('|'); if (k !== hubKey) { const c = hubInk(hub, 112 * K, G.F, inkQ); if (hubTex) hubTex.dispose(); hubTex = picture(c); lensU.uInk.value = hubTex; if (hubKey.split('|')[0] !== hub.name) lensAt = now; hubKey = k; } }
    lensU.uTint.value.set(hub ? hub.color : '#d9ee9d'); lensU.uIn.value = clamp((age - 260) / 260); lensU.uSw.value = (now - lensAt) / 700;
    // the pool turns into whatever you point at, and a wave of its light runs out through the rock
    const kind = hub && hub.kind || '', md = POOL[kind] || 0, id = kind + (hub ? hub.color : ''), hot = HOT[kind] || 0;
    if (mode !== id) { const first = mode === -1; mode = id; if (!first) { poolU.uA.value = poolU.uB.value; poolU.uCa.value.copy(poolU.uCb.value); } poolU.uB.value = md; poolU.uCb.value.set(hub ? hub.color : '#d9ee9d'); if (first) { poolU.uA.value = md; poolU.uCa.value.copy(poolU.uCb.value); } poolU.uMix.value = first || still ? 1 : 0; waveAt = now; }
    poolU.uMix.value = Math.min(1, poolU.uMix.value + dt * 2.3); onAmt += ((hub && hub.on ? 1 : 0) - onAmt) * .1; poolU.uOn.value = onAmt;
    tint.set(hub ? hub.color : '#d9ee9d'); const flick = hot ? .86 + .14 * Math.sin(sec * 11) * Math.sin(sec * 7.3) + (kind === 'bolt' && Math.sin(sec * 23) * Math.sin(sec * 9.1) > .72 ? .7 : 0) : 1, power = look.glow * (hot ? 1 : .62) * (.72 + .4 * onAmt) * flick;
    if (/^(fire|lava|blast)$/.test(kind)) { tint.g *= 1.12; tint.b *= .45; }
    G0.uGlow.value.lerp(ink.copy(tint).multiplyScalar(power), still ? 1 : .14);
    const wk = (now - waveAt) / 620; rockU.uPulse.value = wk < 1.3 ? 70 + 330 * wk : -999; crackU.uWave.value = wk > .7 && wk < 2.4 ? (wk - .85) * 1.1 : -9; moteU.uHot.value = hot; moteU.uIn.value = clamp((age - 200) / 600); fin.uniforms.uShim.value = still ? 0 : hot * .8;
    deep.color.copy(tint); deep.position.set(0, 0, G.deep + 110 * K); deep.distance = 760 * K; deep.intensity = power * 1.25 * Math.pow(150 * K, 1.3); mouth.color.copy(tint); mouth.position.set(0, 0, 14 * K); mouth.distance = 620 * K; mouth.intensity = power * .5 * Math.pow(170 * K, 1.2);
    const shock = fin.uniforms.uShock.value; if (!still && age < 620) shock.set(G.OUT * (.15 + 1.4 * ease(age / 620)), Math.pow(1 - age / 620, 1.6) * 2.1, 14 * K); else if (!still && sw < 520 && !first) shock.set(G.R0 + (G.OUT - G.R0) * 1.1 * ease(sw / 520), Math.pow(1 - sw / 520, 1.5) * .55, 20 * K); else shock.set(0, 0, 1);
    glow.sort((p, q) => q[0] - p[0]);
    lamps.forEach((l, i) => { const g = glow[i]; if (!g || g[0] < .01) { l.intensity *= .8; return; } l.color.set(g[4]); l.position.set(g[1] * .95, g[2] * .95, g[3] + 36 * K); l.distance = 270 * K; l.intensity = look.glow * Math.min(1.9, g[0] * 4.4) * Math.pow(60 * K, 1.6) * 2.5; });
    float(sec, dt, back(age / 700)); move(now, dt, spill); shiver(now, dt, 0); present();
  }
  const slam = k => { k = clamp(k); return k < .62 ? Math.pow(k / .62, 2.2) * 1.10 : 1 + .10 * Math.cos((k - .62) / .38 * Math.PI * .5) * Math.exp(-(k - .62) * 5); };   // driven up hard, over the top, and down on its seat
  function jolt() { const q = quake * G.K, x = (Math.random() - .5) * 2 * q, y = (Math.random() - .5) * 2 * q; fin.uniforms.uJolt.value.set(x, y); fin.uniforms.uFlash.value = flash; fin.uniforms.uZoom.value = 1 - zoom; if (shake) shake(quake > .25 ? x * .8 : 0, quake > .25 ? -y * .8 : 0); }
  // a tile leans, so the space for its name isn't centred on it: walk out both ways along the name's line until the frame
  function berth(c, step, r, y, K) { const sn = Math.sin(c), cs = Math.cos(c), pad = 10.5 * K, ok = x => { const v = x * cs + y * sn, u = -x * sn + y * cs, rr = r + v; return rr > G.T0 + pad && rr < G.T1 - pad && Math.abs(Math.atan2(u, rr)) * rr < step * rr / 2 - pad; }; let L = 0, R = 0; while (L < 70 * K && ok(-L)) L += K; while (R < 70 * K && ok(R)) R += K; const ox = clamp((R - L) / 2, -9 * K, 9 * K); return [ox, Math.max(30 * K, 2 * Math.min(L + ox, R - ox))]; }
  function sparks(x, y, z, n, col, now, v = 1) { const K = G.K; for (let k = 0; k < n && live.length < 900; k++) { const a = Math.random() * TAU, s = rnd(60, 300) * v * K; live.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rnd(60, 330) * v * K, g: -900 * K, s: rnd(1, 2.6) * K, f: 1, rx: 0, ry: 0, wx: 0, wy: 0, c: col, e: 3.4, t: now, life: rnd(220, 560), form: 1, streak: 1 }); } }
  function thud(t, now, q) { const c = (t.a0 + t.a1) / 2, col = hex(t.color), h = (t.a1 - t.a0) / 2; quake = Math.max(quake, q); for (const [a, r] of [[c - h, G.T0], [c + h, G.T1], [c - h, G.T1]]) sparks(Math.cos(a) * r, -Math.sin(a) * r, 4 * G.K, 3, col, now, .8); }
  function clunk(t, now) { const col = hex(t.color).map(v => Math.min(255, v * 1.1 + 20)), h = (t.a1 - t.a0) / 2; quake = Math.max(quake, 2.2); say('lift', Math.cos((t.a0 + t.a1) / 2) * .7); for (let k = 0; k < 9; k++) { const a = t.a0 + h * 2 * Math.random(), r = Math.random() < .5 ? G.T0 : G.T1; sparks(Math.cos(a) * r, -Math.sin(a) * r, 8 * G.K, 1, col, now, .7); } }
  function shatter(t, now) {   // the tile's glass goes, straight at you
    const K = G.K, c = (t.a0 + t.a1) / 2, h = (t.a1 - t.a0) / 2, rr = (G.T0 + G.T1) / 2, col = hex(t.color); splU.uTint.value.set(t.color);
    for (let k = 0; k < SPL; k++) { const a = c + rnd(-h, h) * .9, r = rnd(G.T0, G.T1), x = Math.cos(a) * r, y = -Math.sin(a) * r, dx = x - Math.cos(c) * rr, dy = y + Math.sin(c) * rr; splinters.push({ x, y, z: 30 * K, vx: dx * rnd(2, 6) + rnd(-60, 60) * K, vy: dy * rnd(2, 6) + rnd(-60, 60) * K, vz: rnd(260, 1050) * K, s: (4 + Math.pow(Math.random(), 2.2) * 30) * K, q: rnd(.5, 1.5), rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), wx: rnd(-11, 11), wy: rnd(-11, 11), t: now, life: rnd(420, 760) }); }
    sparks(Math.cos(c) * rr, -Math.sin(c) * rr, 30 * K, 46, col.map(v => Math.min(255, v + 40)), now, 2.3);
  }
  function shiver(now, dt, pull) { let n = 0; const K = G.K; for (let i = splinters.length - 1; i >= 0; i--) { const p = splinters[i], k = (now - p.t) / p.life; if (k >= 1) { splinters.splice(i, 1); continue; } if (pull) { const f = pull * dt * 9; p.vx -= p.x * f * 5; p.vy -= p.y * f * 5; p.vz -= 2600 * K * dt * pull; } else p.vz -= 700 * K * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.min(p.z + p.vz * dt, D() * .82); p.rx += p.wx * dt; p.ry += p.wy * dt; const e = p.s * (k > .75 ? (1 - k) * 4 : 1); dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.ry, p.rz); dummy.scale.set(e, e * p.q, e); dummy.updateMatrix(); spl.setMatrixAt(n++, dummy.matrix); } spl.count = n; spl.instanceMatrix.needsUpdate = true; }
  function float(sec, dt, k) {
    SD.forEach((s, i) => { s.a += s.v * dt; s.rx += s.wx * dt; s.ry += s.wy * dt; const r = (G.OUT * .3 + (s.r - G.OUT * .3) * k), z = s.z * k + Math.sin(sec * .8 + s.b) * 5 * G.K; dummy.position.set(Math.cos(s.a) * r, Math.sin(s.a) * r, z); dummy.rotation.set(s.rx, s.ry, s.b); const q = s.s * clamp(k * 1.2); dummy.scale.set(q * s.f[0], q * s.f[1], q * s.f[2]); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix); }); shards.instanceMatrix.needsUpdate = true;
  }
  function lens() {
    const d = D(), n = d * .3, f = d * 2.4, h = G.half, q = n / d;
    cam.position.set(camX, camY, d); cam.updateMatrixWorld(true);
    cam.projectionMatrix.makePerspective((-h - camX) * q, (h - camX) * q, (h - camY) * q, (-h - camY) * q, n, f, cam.coordinateSystem); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  // cells come out of the tank you point at in their own colour: some leap and fall down the page, the rest pour into the shaft
  function toss(t, c, z, now, pour) {
    if (live.length > 820) return; const K = G.K, half = (t.a1 - t.a0) / 2 * .8, cell = 3 * K;
    const r = G.T0 + (G.T1 - G.T0) * (pour ? .04 + Math.random() * .5 : .12 + Math.random() * .76), a = c + (Math.random() * 2 - 1) * half * (pour ? .7 : 1), x = Math.cos(a) * r, y = Math.sin(a) * r;
    const pal = MATTER[t.full], col = pal ? hex(pal[Math.random() * pal.length | 0]) : hex(t.color).map(v => Math.min(255, v * rnd(.7, 1.25)));
    const hot = HOT[t.kind] || 0, gas = GAS.test(t.kind), base = { x, y: -y, z: z + 3 * K, f: 1, rx: rnd(0, 3), ry: rnd(0, 3), c: col, e: hot ? 1.4 + 2 * hot : 1.25, t: now, hot, form: FORM[t.full] ?? 1, streak: (FORM[t.full] ?? 1) === 1 };
    if (pour) { const v = rnd(235, 330) * K, aim = a + rnd(-.16, .16); live.push({ ...base, vx: -Math.cos(aim) * v, vy: Math.sin(aim) * v, vz: rnd(120, 250) * K, g: -820 * K, pour: 1, s: cell * rnd(.9, 1.9), wx: rnd(-6, 6), wy: rnd(-6, 6), life: 2600 }); return; }
    live.push({ ...base, vx: rnd(-45, 45) * K, vy: (gas ? rnd(60, 190) : rnd(40, 190)) * K, vz: rnd(70, 260) * K, g: -260 * K, gy: (gas ? 60 : -420) * K, s: cell * rnd(.8, 1.6), wx: rnd(-5, 5), wy: rnd(-5, 5), life: 620 + Math.random() * 720 }); return;
  }
  function move(now, dt, spill) {
    const cnt = [0, 0, 0], K = G.K;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i], k = (now - p.t) / p.life; if (k >= 1) { live.splice(i, 1); continue; }
      p.vz += p.g * dt; if (p.gy) p.vy += p.gy * dt; let r = Math.hypot(p.x, p.y);
      if (p.pour) {   // over the lip and down the shaft, drawn round by the drop
        if (r < 92 * K || p.z < G.zG) { const f = Math.pow(.02, dt); p.vx *= f; p.vy *= f; const w = 26 * dt / Math.max(1, r) * K * 6; const vx = p.vx - p.y * w, vy = p.vy + p.x * w; p.vx = vx; p.vy = vy; if (r > 90 * K) { p.x *= 90 * K / r; p.y *= 90 * K / r; } }
        if (p.z < G.deep + 6 * K) { if (now - ripAt > 70) { ripAt = now; poolU.uRip.value[ripN++ % 5].set(p.x / pool.scale.x, p.y / pool.scale.x, G0.uNow.value); } live.splice(i, 1); continue; } }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; r = Math.hypot(p.x, p.y);
      if (!p.pour && p.z < 0 && r > G.OUT + 10 * K) {   // it came down on the page: hand it over, and the page's own physics has it now
        if (spill) spill({ x: p.x, y: -p.y, vx: p.vx / 60, vy: -p.vy / 60, s: p.s, col: `rgb(${p.c.map(v => v | 0).join(',')})` }); live.splice(i, 1); continue; }
      const m = p.form || 0; if (cnt[m] >= MAXB) continue; const e = p.s * (k > .7 ? (1 - k) / .3 : 1); dummy.position.set(p.x, p.y, p.z);
      if (p.streak) { const v = Math.hypot(p.vx, p.vy, p.vz), st = 1 + Math.min(3.2, v / (170 * K)); dir.set(p.vx / (v || 1), p.vy / (v || 1), p.vz / (v || 1)); dummy.quaternion.setFromUnitVectors(upv, dir); dummy.scale.set(e / Math.sqrt(st), e * st, e / Math.sqrt(st)); }
      else { dummy.rotation.set(p.rx, p.ry, 0); dummy.scale.set(e, e, e * p.f); }
      dummy.updateMatrix(); forms[m].setMatrixAt(cnt[m], dummy.matrix); ink.setRGB(p.c[0] / 255, p.c[1] / 255, p.c[2] / 255, T.SRGBColorSpace).multiplyScalar(p.e || 1); forms[m].setColorAt(cnt[m]++, ink);
    }
    forms.forEach((m, i) => { m.count = cnt[i]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
  }
  /* the hole closes. hit: the tile that was picked (as given to frame), which is struck first: its glass bursts, the ring caves
     in after it, and the light goes out with a snap. pop is called at that moment, for whoever throws the last bits */
  function end(then, { hit, pop } = {}) {
    const fini = () => { done = null; closing = 0; if (G && !G.still) shutAt = performance.now(); quake = flash = zoom = 0; if (G) jolt(); shake = null; splinters.length = 0; then && then(); };
    if (!G || G.still) { pop && pop(); fini(); return; }
    closing = 1; let popped = false; const burst = () => { if (!popped) { popped = true; pop && pop(); } }; done = () => { burst(); fini(); };
    const t0 = performance.now(), K = G.K, z0 = blocks.map(m => m.position.z), shock = fin.uniforms.uShock.value, brisk = G.quick, wait = hit ? (brisk ? 90 : 190) : 0, T1 = hit ? (brisk ? 210 : 300) : (brisk ? 200 : 290), live0 = blocks.map(() => rnd(.6, 1.5)), glow0 = G0.uGlow.value.clone(); let hb = -1;
    shutAt = performance.now(); if (hit) say('smash', Math.cos((hit.a0 + hit.a1) / 2) * .7, brisk); say('shut', !hit);
    if (hit) { const c = (hit.a0 + hit.a1) / 2, rr = (G.T0 + G.T1) / 2; hb = hit.i; shatter(hit, t0); blow(17, .75, .05); fin.uniforms.uShockAt.value.set(Math.cos(c) * rr, -Math.sin(c) * rr); waveAt = t0; dustAt = t0; dustU.uR.value = G.OUT * .9; } else blow(5, .15);
    const go = () => { const now = performance.now(), ms = now - t0, k = clamp((ms - wait) / T1), dt = clamp((now - last) / 1000, .001, .05); last = now; G0.uNow.value = now * .001 % 4000; if (ms >= wait + T1 + (hit ? 190 : 60)) { raf = 0; const f = done; f && f(); return; }
      const s = Math.max(.012, 1 - Math.pow(k, 2.6)), j = hit ? Math.exp(-ms / 90) : 0; pit.scale.set(s, s, 1); if (hit && ms < wait) quake = Math.max(quake, 4);
      blocks.forEach((m, i) => { const u = m.material.userData.u; if (i === hb) { m.position.z = z0[i] - Math.min(1, ms / 90) * 170 * K - k * k * 300 * K; u.uHit.value = ms < 45 ? .999 * ms / 45 + .001 : Math.max(.002, 1 - (ms - 45) / 150); } else m.position.z = z0[i] + Math.sin(ms * .09 * live0[i]) * j * 16 * K - Math.pow(k, 1.7) * 330 * K * live0[i]; });
      for (const l of lamps) l.intensity *= .86; G0.uGlow.value.copy(glow0).multiplyScalar((1 + (hit ? 1.5 * Math.exp(-ms / 130) : 0)) * (1 + 1.6 * k * k) * (k >= 1 ? Math.max(0, 1 - (ms - wait - T1) / 150) : 1)); moteU.uIn.value = 1 - k; lensU.uIn.value = Math.max(0, 1 - k * 2.2);
      if (hit && ms < wait + 40) shock.set(30 * K + ms * 1.9 * K, Math.pow(1 - ms / (wait + 40), 1.2) * 2.4, 13 * K); else { fin.uniforms.uShockAt.value.set(0, 0); if (k < 1) shock.set(G.OUT * s, k * 1.3, 18 * K); else shock.set(G.OUT * .9 * ease((ms - wait - T1) / 190), 1.2 * Math.pow(1 - (ms - wait - T1) / 190, 1.5), 10 * K); }
      if (k >= 1 && !popped) { say('snap', !hit || brisk); burst(); blow(hit ? 9 : 4, hit ? .8 : .35, .03); sparks(0, 0, 4 * K, hit ? 60 : 26, [glow0.r, glow0.g, glow0.b].map(v => 120 + 135 * clamp(v)), now, 2.2); }
      pit.visible = k < 1; quake *= Math.pow(.0022, dt); flash *= Math.pow(.0002, dt); zoom *= Math.pow(.0016, dt); jolt(); dustU.uAge.value = (now - dustAt) / 1000; dust.visible = dustU.uAge.value < 1.7; plates.visible = false;
      lens(); float(now * .001, dt, s); move(now, dt); shiver(now, dt, k); present(); raf = requestAnimationFrame(go); };
    raf = requestAnimationFrame(go);
  }
  return {
    canvas, begin, frame, end, look, reach: out => Math.round(out * SPAN),
    seen: (x, y, z) => { const [a, b] = page([x, -y], z); return [a, -b]; },   // screen offsets from the centre, for labels on raised blocks
    tones: () => picTones, get lift() { return 40 * G.K; },
    warm() { begin({ K: .3, C: 100, R0: 37, R1: 64, T0: 68, T1: 100, OUT: 103, now: 0, still: true }); frame({ now: 1, tiles: [{ a0: 0, a1: 1, full: 'Fire', color: '#ffffff', kind: 'fire', lift: 0, top: -20, bottom: 20 }], groups: [{ c: 0, half: .5 }], hub: { color: '#fff', kind: 'fire' } }); end(); },
    info: () => ({ blocks: blocks.length, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs.length, dust: dust.visible, px: main && main.width, sharp }),
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
  };
}
