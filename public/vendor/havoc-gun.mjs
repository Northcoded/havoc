/* The gun for Havoc's Shoot tool, modelled in code and drawn with the same Three.js as the wheel.
   One unit is one page pixel and the page is the plane z = 0. The gun floats in front of it at the bottom right and really
   points at the spot under the pointer, so a tracer from its muzzle lands where you aim.
     const gun = createGun();  host.append(gun.el)
     gun.aim(x, y)        where the pointer is            gun.show(true)   raise it, or put it away
     gun.fire()           one shot: kick, slide, flash     gun.frame(now)   draw it; false once it is put away
     gun.muzzle()         [x, y] on screen, for tracers    gun.port()       where casings come out
     gun.stow()           put it away at once and take its canvas off the page
     gun.lights = [{ x, y, z, color: [r, g, b], power }]   fire and embers near it light the metal */
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, BoxGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, ShadowMaterial, CanvasTexture,
  DirectionalLight, PointLight, HemisphereLight, Color, Vector3, Matrix4, SRGBColorSpace, CustomBlending, OneFactor, ZeroFactor, OneMinusSrcAlphaFactor, AddEquation, DoubleSide, DynamicDrawUsage,
  ExtrudeGeometry, Shape, Path, CylinderGeometry, LatheGeometry, PMREMGenerator, BackSide, ACESFilmicToneMapping, VSMShadowMap, Vector2 } from './three.havoc.min.mjs';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- shapes: side views, x towards the muzzle, y up; z is the thickness ---------- */
// [x, y] is a corner, [cx, cy, x, y] bends through (cx, cy)
function trace(p, pts) { pts.forEach((q, i) => i === 0 ? p.moveTo(q[q.length - 2], q[q.length - 1]) : q.length === 2 ? p.lineTo(q[0], q[1]) : p.quadraticCurveTo(...q)); p.closePath(); return p; }
function block(pts, thick, bevel, { holes = [], seg = 1, z = 0, crease: cr = 0 } = {}) {
  const s = trace(new Shape(), pts); for (const h of holes) s.holes.push(trace(new Path(), h));
  const g = new ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 12 });
  g.translate(0, 0, z - (thick - bevel * 2) / 2); return cr ? smooth(g, cr) : g;
}
// smooth curved faces, keep real corners sharp
function smooth(g, angle) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], at = new Map(), A = new Vector3(), B = new Vector3(), C = new Vector3(), lim = Math.cos(angle), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); F.push(new Vector3().crossVectors(B, C)); }
  const key = i => `${Math.round(p.getX(i) * 50)},${Math.round(p.getY(i) * 50)},${Math.round(p.getZ(i) * 50)}`; for (let i = 0; i < n; i++) { const k = key(i); at.has(k) ? at.get(k).push(i / 3 | 0) : at.set(k, [i / 3 | 0]); }
  const U = F.map(f => f.clone().normalize()); for (let i = 0; i < n; i++) { const u = U[i / 3 | 0]; A.set(0, 0, 0); for (const f of at.get(key(i))) if (U[f].dot(u) >= lim) A.add(F[f]); A.normalize(); out.set([A.x, A.y, A.z], i * 3); }
  g.setAttribute('normal', new BufferAttribute(out, 3)); return g;
}
const tube = (r0, r1, x0, x1, n = 28) => { const g = new CylinderGeometry(r1, r0, x1 - x0, n, 1); g.rotateZ(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, 0); return g; };
const spun = pts => { const g = new LatheGeometry(pts.map(([x, r]) => new Vector2(r, x)), 32); g.rotateZ(-Math.PI / 2); return g; };

const GROW = { value: 1 };   // how big a unit is on the page, so bumps keep their slope
/* ---------- metal and rubber: wear on the edges, fine scratches, machined grooves, all worked out from the shape ---------- */
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.55+n3(p*2.1+7.)*.3+n3(p*4.3+3.)*.15;}`;
function skin({ color, metal = 1, rough = .38, wear = .8, bare = '#b9bdb6', cut = '', glow = null }) {
  const m = new MeshStandardMaterial({ color, metalness: metal, roughness: rough }); if (glow) m.emissive = new Color(glow);
  const cuts = { slide: 'if(abs(n.z)>.8){float s=p.x+p.y*.42,k=(step(-53.,p.x)*step(s,2.)+step(128.,s)*step(p.x,140.))*smoothstep(14.5,16.,p.y)*smoothstep(37.,35.5,p.y);k*=smoothstep(.16,.34,abs(fract(s/5.4)-.5));o+=vec2(-k*1.5,k);}',
    top: 'if(n.y>.8){float w=smoothstep(8.6,7.4,abs(p.z)),k=.5-.5*cos(p.z*1.57);o+=vec2(-k*.85*w,k*.55*w);}',
    crown: 'if(abs(n.z)>.8)o.x-=pow(p.y-26.,2.)*.0075+pow(p.x-50.,2.)*.00022;if(n.y>.8)o.x-=p.z*p.z*.012+pow(p.x-50.,2.)*.0002;',
    belly: 'if(abs(n.z)>.8)o.x-=pow(p.y-1.,2.)*.011+pow(p.x-40.,2.)*.0002;if(abs(n.x)>.8)o.x-=p.z*p.z*.01;',
    stipple: '{vec2 q=mat2(.866,.5,-.5,.866)*p.xy/3.3;vec2 c=fract(q+vec2(step(1.,mod(floor(q.y),2.))*.5,0.))-.5;float f=smoothstep(.5,.9,abs(n.z)),k=smoothstep(.44,.2,length(c))*f;o+=vec2(k*.9,(f-k)*.55);}',
    knurl: '{vec2 q=p.xy/2.4;float k=abs(fract(q.x+q.y)-.5)+abs(fract(q.x-q.y)-.5);o+=vec2(k*.8,(1.-k)*.5);}' };
  m.customProgramCacheKey = () => 'gun' + cut;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWear: { value: wear }, uBare: { value: new Color(bare) }, uGrow: GROW });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP,oN;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position;oN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 oP,oN;uniform float uWear,uGrow;uniform vec3 uBare;float cutD,gEdge,gScr;${NOISE}
      vec2 cutF(vec3 p,vec3 n){vec2 o=vec2(0.);${cut.split('+').map(c => cuts[c] || '').join('')}o.x+=(n3(vec3(p.x*.05,p.y*.16,p.z*.16))-.5)*.5;return o;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 oM=normalize(oN),aN=abs(oM);cutD=cutF(oP,oM).y;float fl=max(aN.x,max(aN.y,aN.z)),nz=fb(vec3(oP.x*.06,oP.y*.3,oP.z*.3));
        gEdge=smoothstep(.97,.8,fl)*smoothstep(.30,.62,nz)*uWear;                              // bevels rub down to bare metal
        gScr=smoothstep(.83,.93,n3(vec3(oP.x*.03+oP.y*.06,oP.y*1.1,oP.z*1.1)))*smoothstep(.48,.7,fb(oP*.06+5.))*uWear;   // a few long scratches
        diffuseColor.rgb*=mix(.82,1.12,fb(oP*.04+2.));diffuseColor.rgb*=1.-cutD*.7;
        diffuseColor.rgb=mix(diffuseColor.rgb,uBare,clamp(gEdge*.5+gScr*.22,0.,1.)*(1.-cutD*.7));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+(fb(vec3(oP.x*.03,oP.y*.2,oP.z*.2)+9.)-.5)*.22-gEdge*.06+cutD*.3,.12,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 dx=dFdx(oP),dy=dFdy(oP);float h=cutF(oP,oM).x,hx=clamp(cutF(oP+dx,oM).x-h,-1.5,1.5),hy=clamp(cutF(oP+dy,oM).x-h,-1.5,1.5);vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float d=dot(px,r1);vec3 gr=sign(d)*(hx*r1+hy*r2)*uGrow;normal=normalize(abs(d)*normal-gr);}`);
  };
  return m;
}
/* ---------- light that adds to the page instead of covering it ---------- */
const VQ = 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const adds = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
const shine = (body, uniforms = {}, extra = {}) => new ShaderMaterial({ ...adds, uniforms: { k: { value: 0 }, seed: { value: 0 }, tint: { value: new Color(1, .3, .2) }, ...uniforms }, vertexShader: VQ, fragmentShader: `varying vec2 u;uniform float k,seed;uniform vec3 tint;${NOISE}void main(){${body}}`, ...extra });
const GLOW = 'float d=length(u);gl_FragColor=vec4(tint*k*pow(max(0.,1.-d),2.6),0.);';

/* ---------- a dark studio with long softboxes, so the metal has something to reflect ---------- */
function studio(renderer) {
  const s = new Scene(), add = (c, k, w, h, x, y, z) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const room = new Mesh(new BoxGeometry(20, 20, 20), new MeshBasicMaterial({ color: '#1a2023', side: BackSide })); s.add(room);
  add('#eaf1ff', 11, 9, 1.5, -2, 7.5, 3); add('#dfe9ff', 3.2, 3, 9, -8, 1, 4); add('#d6dde6', 1.7, 13, 7, -1, 2.5, 9.5); add('#ffffff', 5, 6, .9, -2, 4.6, 8.5); add('#ffb37a', 5, 1.6, 8, 8.5, 1, 4); add('#ffcfa0', 1.6, 9, 1.2, 0, -4, 8); add('#dfe6d2', 1.1, 8, 1.2, -3, -7, 5); add('#ff4636', 2.4, 6, 1.2, 2, -3, -8); add('#8fb4ff', 3, 5, 2, 5, 6, -5);
  const p = new PMREMGenerator(renderer), t = p.fromScene(s, .025); p.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

export function createGun({ font = "'Chakra Petch',system-ui,sans-serif", lost } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }), el = renderer.domElement;
  Object.assign(el.style, { position: 'fixed', pointerEvents: 'none', display: 'none' }); el.setAttribute('aria-hidden', 'true');
  el.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; el.style.display = 'none'; lost && lost(); });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3; renderer.setClearColor(0, 0); renderer.shadowMap.enabled = true; renderer.shadowMap.type = VSMShadowMap;
  const scene = new Scene(), cam = new PerspectiveCamera(40, 1, 20, 4000), env = studio(renderer); scene.environment = env.texture; scene.environmentIntensity = .95;
  let dead = false, slow = 16, long = 0, prev = 0, trial = null, quiet = 0; const resharp = n => { renderer.setPixelRatio(sharp = n); renderer.setSize(box[2], box[3], false); };

  /* ---------- the parts ---------- */
  const gun = new Group(), slide = new Group(), trig = new Group(); gun.add(slide, trig); scene.add(gun);
  const steel = skin({ color: '#5a6265', rough: .36, wear: .75, cut: 'slide+top+crown' }), frameM = skin({ color: '#34393b', rough: .46, wear: .5, metal: .85, cut: 'belly' }), dark = skin({ color: '#272b2d', rough: .5, wear: .35, metal: .8 }), rubber = skin({ color: '#24282a', rough: .82, metal: 0, wear: 0, cut: 'stipple' }),
    bright = skin({ color: '#9aa09c', rough: .24, wear: .3 }), red = skin({ color: '#b3161c', rough: .3, wear: .55, metal: .85 }), pin = skin({ color: '#5b6263', rough: .3, wear: .6 }), black = new MeshStandardMaterial({ color: '#050606', roughness: .9, metalness: 0 });
  const put = (g, m, to = gun, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
  const A = 26;   // the height of the bore

  // slide: three milled blocks with the ejection port open between them, and slots that show the hot barrel
  const slot = x => [[x, 20], [x + 8, 20], [x + 14, 34], [x + 6, 34]];
  put(block([[-62, 15], [-62, 33], [-55, 43], [0, 43], [0, 11], [-58, 11]], 32, 3.6), steel, slide);
  put(block([[-1, 11], [-1, 41], [39, 41], [39, 11]], 15, 2.4, { z: -8.5 }), steel, slide);
  put(block([[38, 11], [38, 43], [140, 43], [147, 37], [147, 11]], 32, 3.6, { holes: [slot(50), slot(66.5), slot(83)] }), steel, slide);
  // the block the brass leaves from
  put(block([[3, 14], [3, 39], [36, 39], [36, 14]], 18, 1.6, { z: 2 }), bright);
  // barrel, with a core that heats up as you fire
  put(tube(8.6, 8.6, 30, 190), pin, gun, 0, A, 0);
  const core = new ShaderMaterial({ uniforms: { heat: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 p,n,v;void main(){p=position;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: `varying vec3 p,n,v;uniform float heat,t;${NOISE}void main(){float e=pow(max(0.,dot(normalize(n),normalize(v))),1.3),r=smoothstep(.1,.4,abs(fract(p.x/7.)-.5)),f=fb(vec3(p.x*.12-t*1.4,p.y*.2,p.z*.2));vec3 c=mix(vec3(.9,.045,.03),vec3(1.,.5,.12),heat*(.45+f*.7));c+=vec3(1.,.8,.5)*pow(heat,3.)*.8;gl_FragColor=vec4(c*(.34+.5*f+heat*1.5)*(.35+e*.9)*(.45+.55*r),1.);}` });
  put(tube(9.6, 9.6, 44, 116), core, gun, 0, A, 0).castShadow = false;
  // the muzzle brake: fixed to the barrel, open on top so the flash vents
  put(block([[150, 12], [150, 42], [181, 42], [188, 35], [188, 12]], 31, 3.4, { holes: [[[155, 20], [160, 20], [165, 33], [160, 33]], [[168, 20], [173, 20], [178, 33], [173, 33]]] }), frameM);
  put(spun([[186, 12.5], [191, 12.5], [194, 11], [194, 7.4], [170, 7]]), bright, gun, 0, A, 0);
  const bore = put(tube(7.2, 7.2, 168, 171), new MeshBasicMaterial({ color: 0 }), gun, 0, A, 0);

  // frame, rail, guard and grip
  put(block([[-58, 10.5], [143, 10.5], [147, 4], [142, -7], [62, -9], [20, -13], [-4, -15], [-44, -15], [-60, -6], [-76, 1], [-76, 6]], 27, 2.8), frameM);
  for (let i = 0; i < 4; i++) put(block([[86 + i * 13, -14], [86 + i * 13, -5], [94 + i * 13, -5], [94 + i * 13, -14]], 20, 1.4), dark);
  put(block([[69, -6], [69, -30, 69, -32], [66, -43, 54, -43], [18, -43], [4, -43, 1, -30], [-2, -6]], 13, 2, { seg: 2, crease: .5, holes: [[[62, -12], [62, -28], [60, -36.5, 52, -36.5], [22, -36.5], [10, -36, 8, -27], [6, -12]]] }), frameM);
  trig.position.set(38, -9, 0); put(block([[-5, 4], [5, 4], [5, -6], [1, -16, 4, -26], [-3, -27], [-8, -14, -5, -4]], 8, 1.6, { seg: 2, crease: .6 }), red, trig);
  const GRIP = [[9, -10], [6, -24, 1, -36], [-2, -44, -6, -52], [-10, -62, -12, -72], [-16, -92, -20, -116], [-70, -116], [-66, -84, -60, -58], [-55, -34, -62, -14], [-58, -6], [0, -6]];
  put(block(GRIP, 31, 8, { seg: 5, crease: .6 }), dark);
  const PANEL = [[-2, -22], [-8, -42, -15, -62], [-20, -82, -24, -106], [-62, -106], [-58, -80, -52, -56], [-48, -38, -50, -22]]; put(block(PANEL, 35, 2.6, { seg: 2, crease: .5 }), rubber);
  put(block([[-15, -115], [-18, -129], [-76, -129], [-73, -115]], 33, 3, { seg: 2 }), frameM); put(block([[-18, -120], [-19, -123], [-73, -123], [-72, -120]], 33.8, .4), red);

  // small parts: pins, screws, levers
  for (const s of [-1, 1]) {
    for (const [x, y, r] of [[-30, -6, 3.2], [74, 1, 3.4]]) { const g = new CylinderGeometry(r, r, 1.6, 18); g.rotateX(Math.PI / 2); put(g, pin, gun, x, y, s * 13.6); const h = new CylinderGeometry(r * .5, r * .5, .4, 6); h.rotateX(Math.PI / 2); put(h, black, gun, x, y, s * 14.5); }
    for (const [x, y] of [[-22, -32], [-45, -97]]) { const g = new CylinderGeometry(4, 4, 1.4, 20); g.rotateX(Math.PI / 2); put(g, bright, gun, x, y, s * 17.6); const h = new CylinderGeometry(2, 2, .4, 6); h.rotateX(Math.PI / 2); put(h, black, gun, x, y, s * 18.4); }
    put(block([[22, 4], [24, 9], [50, 9], [54, 6], [54, 3], [26, 1]], 3.4, .9, { z: s * 14.6 }), pin); put(block([[-50, 2], [-48, 9], [-30, 8], [-26, 4], [-30, 1]], 4, 1, { z: s * 14.6 }), pin);
  }
  put(block([[-4, -12], [-4, -20], [5, -20], [5, -12]], 34, 1.4, { z: 0 }), skin({ color: '#3a3f41', rough: .4, wear: .5, cut: 'knurl' }));

  // sights: a small reflex sight and a front post
  put(block([[-58, 41], [-58, 47], [-52, 50], [-20, 50], [-14, 46], [-14, 41]], 25, 1.8), dark, slide);
  { const o = [[-15, 0], [-15, 19], [-15, 27, -7, 27], [7, 27], [15, 27, 15, 19], [15, 0]], i = [[-11.5, 3.5], [-11.5, 18.5], [-11.5, 23.5, -6, 23.5], [6, 23.5], [11.5, 23.5, 11.5, 18.5], [11.5, 3.5]], g = block(o, 7, 1.2, { holes: [i], seg: 2, crease: .5 }); g.rotateY(Math.PI / 2); put(g, dark, slide, -27, 47, 0); }
  const lens = new Mesh(new PlaneGeometry(23, 20), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { k: { value: 0 } }, vertexShader: VQ,
    fragmentShader: 'varying vec2 u;uniform float k;void main(){float d=length(u*vec2(1.15,1.)),s=smoothstep(.1,0.,abs(u.x*.8+u.y*.6-.45)-.07);vec3 c=vec3(.10,.24,.22)*.5+vec3(.5,.7,.7)*s*.2;float a=.22+s*.1,r=smoothstep(.035,.0,abs(d-.34)-.018)*step(.25,fract(atan(u.y,u.x)/1.5708+.125))+smoothstep(.1,.04,d);c+=vec3(1.,.16,.14)*(r*(1.5+k)+exp(-d*5.)*.35);gl_FragColor=vec4(c,a+r*.6);}' })); lens.rotation.y = -Math.PI / 2; lens.position.set(-27, 60.5, 0); slide.add(lens);
  put(block([[128, 42], [131, 50], [136, 50], [138, 42]], 5, .8), dark, slide); const post = new MeshBasicMaterial({ color: new Color('#d9ee9d').multiplyScalar(1.5) }); { const g = new CylinderGeometry(1.5, 1.5, 1, 12); g.rotateZ(Math.PI / 2); put(g, post, slide, 130.2, 47.4, 0).castShadow = false; }

  // the light strip, the heat gauge on the back, and the glow they give off
  const strip = new MeshBasicMaterial({ color: new Color(1, .1, .08), toneMapped: false }); for (const s of [-1, 1]) put(block([[62, 2.4], [64, 4.6], [136, 4.6], [134, 2.4]], 1.2, .3, { z: s * 13.7 }), strip).castShadow = false;
  put(block([[-63.6, 16], [-63.6, 32], [-61, 32], [-61, 16]], 21, .5), black, slide);
  const gauge = new ShaderMaterial({ uniforms: { heat: { value: 0 } }, side: DoubleSide, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float heat;void main(){float n=u.x*6.,i=floor(n),b=step(.16,fract(n))*step(fract(n),.84)*step(.2,u.y)*step(u.y,.3+(i+1.)/6.*.55),on=step(i/6.,heat+.02);vec3 c=mix(vec3(.75,1.,.45),vec3(1.,.14,.1),smoothstep(.35,.9,i/5.));gl_FragColor=vec4(c*b*mix(.1,1.05,on),1.);}' });
  { const o = new Mesh(new PlaneGeometry(17, 12), gauge); o.rotation.y = -Math.PI / 2; o.position.set(-64, 24, 0); slide.add(o); }
  const halo = (w, h, x, y, z, to = gun) => { const o = new Mesh(new PlaneGeometry(w, h), shine(GLOW)); o.position.set(x, y, z); o.userData.face = true; to.add(o); return o; };
  const ventGlow = halo(150, 78, 82, A, 0), stripL = halo(110, 30, 99, 3.5, -16), stripR = halo(110, 30, 99, 3.5, 16); ventGlow.material.depthTest = false;

  // its name, engraved
  const mark = (text, w, h, px, weight, track) => { const c = document.createElement('canvas'), q = 8; c.width = w * q; c.height = h * q; const g = c.getContext('2d'); g.font = `${weight} ${px * q}px ${font}`; g.letterSpacing = track * q + 'px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, c.width / 2, c.height / 2); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return new MeshStandardMaterial({ map: t, alphaMap: t, transparent: true, color: '#c9cec6', roughness: .35, metalness: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); };
  const name = mark('HAVOC', 38, 12, 9.6, 700, .9), small = mark('TOOL 01  ·  PHYSICAL', 62, 5, 3.6, 600, .5);
  for (const s of [-1, 1]) { const o = new Mesh(new PlaneGeometry(38, 12), name), r = new Mesh(new PlaneGeometry(62, 5), small); if (s < 0) o.rotation.y = r.rotation.y = Math.PI; o.position.set(s < 0 ? 19 : 0, s < 0 ? 26.5 : -400, s * 16.15); r.position.set(24, -5.4, s * 13.7); (s < 0 ? slide : gun).add(o); gun.add(r); }

  // parts that share a surface become one piece: a handful of draws instead of ninety
  for (const group of [gun, slide, trig]) { const by = new Map(); for (const o of group.children) { if (!o.isMesh || o.userData.face || o.material.isShaderMaterial || o.material.map) continue; const k = o.material.uuid + o.castShadow; by.has(k) ? by.get(k).push(o) : by.set(k, [o]); }
    for (const list of by.values()) { if (list.length < 2) continue; const gs = list.map(o => { o.updateMatrix(); const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; q.applyMatrix4(o.matrix); return q; }), n = gs.reduce((a, q) => a + q.attributes.position.count, 0), out = new BufferGeometry();
      for (const a of ['position', 'normal']) { const d = new Float32Array(n * 3); let at = 0; for (const q of gs) { d.set(q.attributes[a].array, at); at += q.attributes[a].array.length; } out.setAttribute(a, new BufferAttribute(d, 3)); }
      const one = new Mesh(out, list[0].material); one.castShadow = list[0].castShadow; group.remove(...list); gs.forEach(q => q.dispose()); group.add(one); } }

  /* ---------- light and shadow ---------- */
  const key = new DirectionalLight('#fff4e6', 2.6); key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.radius = 5; key.shadow.blurSamples = 10; key.shadow.bias = -.0006; key.shadow.normalBias = .6; scene.add(key, key.target, new HemisphereLight('#aebfd0', '#2a211b', .5));
  const fires = [0, 1].map(() => { const l = new PointLight('#ff8a3c', 0, 0, 1.15); scene.add(l); return l; }), flashL = new PointLight('#ffc27a', 0, 0, 1.1); scene.add(flashL);
  const ground = new Mesh(new PlaneGeometry(2, 2), new ShadowMaterial({ opacity: .5, color: 0 })); ground.receiveShadow = true; scene.add(ground);

  /* ---------- flash and smoke ---------- */
  const STAR = `float a=atan(u.y,u.x),d=length(u),sp=.42+.58*pow(n3(vec3(cos(a)*2.6,sin(a)*2.6,seed)),1.4)*1.5;float b=smoothstep(sp,0.,d);vec3 c=mix(vec3(1.,.26,.04),vec3(1.,.84,.5),smoothstep(.2,.9,b));gl_FragColor=vec4(c*b*b*k*1.25,0.);`;
  const JET = `float x=u.x*.5+.5,w=(1.-x)*(.25+.75*smoothstep(0.,.16,x))*(.7+.5*n3(vec3(x*7.,seed,1.))),b=smoothstep(w,w*.1,abs(u.y))*smoothstep(1.,.5,x+.35*n3(vec3(u*4.,seed)));vec3 c=mix(vec3(1.,.27,.04),vec3(1.,.86,.55),smoothstep(.25,.95,b));gl_FragColor=vec4(c*b*k*1.15,0.);`;
  const star = new Mesh(new PlaneGeometry(190, 190), shine(STAR)); scene.add(star); star.material.depthTest = false;
  const jets = [[0, 210, 74], [Math.PI / 2, 210, 74]].map(([r, l, w]) => { const g = new PlaneGeometry(l, w); g.translate(l / 2, 0, 0); g.rotateX(r); const o = new Mesh(g, shine(JET)); o.position.set(192, A, 0); gun.add(o); return o; });
  const vents = [[165, .35], [165, -.35]].map(([x, t]) => { const g = new PlaneGeometry(74, 36); g.translate(37, 0, 0); g.rotateZ(Math.PI / 2); const o = new Mesh(g, shine(JET)); o.position.set(x, 40, 0); o.rotation.x = t; gun.add(o); return o; });
  const wash = new Mesh(new PlaneGeometry(900, 900), shine(GLOW, { tint: { value: new Color(1, .62, .3) } })); wash.position.z = 2; scene.add(wash);
  const SM = 26, sp = new Float32Array(SM * 12), su = new Float32Array(SM * 8), sa = new Float32Array(SM * 8), si = []; for (let i = 0; i < SM; i++) { su.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); const k = i * 4; si.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const sg = new BufferGeometry(); for (const [n, a, s] of [['position', sp, 3], ['uv2', su, 2], ['life', sa, 2]]) { const b = new BufferAttribute(a, s); b.setUsage(DynamicDrawUsage); sg.setAttribute(n, b); } sg.setIndex(si);
  const smoke = new Mesh(sg, new ShaderMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { lit: { value: 0 } }, vertexShader: 'attribute vec2 uv2,life;varying vec2 u,l;void main(){u=uv2;l=life;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u,l;uniform float lit;${NOISE}void main(){float d=length(u),n=fb(vec3(u*1.7,l.y*9.+l.x*1.6)),a=smoothstep(1.,.15,d+(n-.5)*.9)*n*l.x*(1.-l.x)*(1.-l.x)*2.1;vec3 c=mix(vec3(.62,.64,.63),vec3(1.,.72,.42),lit*.8);gl_FragColor=vec4(c*a,a);}` })); smoke.frustumCulled = false; smoke.visible = false; scene.add(smoke);
  const puffs = []; const puff = (p, v, s, life) => { if (puffs.length >= SM) puffs.shift(); puffs.push({ p: p.clone(), v, s, life, t: 0, seed: Math.random() }); };

  /* ---------- where it is, how it moves ---------- */
  const H = { on: false, up: 0, upv: 0, heat: 0, shots: 0, kick: 0, kv: 0, rise: 0, rv: 0, yaw: 0, yv: 0, slide: 1e9, trig: 0, flash: 0, rack: 1e9, last: 0, lastShot: -1e9, lean: 0, smokeT: 0 };
  let W = 0, Hh = 0, box = [0, 0, 1, 1], S = 1, home = new Vector3(), Z = 400, D = 1150, ax = 0, ay = 0, aimed = false, sharp = 1, W2 = 0;
  const tip = new Vector3(0, 0, -1), tv = new Vector3(), fwd = new Vector3(), up = new Vector3(), side = new Vector3(), m4 = new Matrix4(), tmp = new Vector3(), tmp2 = new Vector3();
  function measure() {
    if (W === innerWidth && Hh === innerHeight && W2 === devicePixelRatio) return; W = innerWidth; Hh = innerHeight; W2 = devicePixelRatio; const small = Math.min(W, Hh) < 600, phone = W < 700;
    S = phone ? .62 : clamp(W / 1380, .72, 1.12); const gx = W - (phone ? 74 : 196 * S), gy = Hh - (phone ? 92 : 74 * S);
    const bx = Math.max(0, Math.floor(gx - 900 * Math.max(S, .8))), by = Math.max(0, Math.floor(gy - 760 * Math.max(S, .8))); box = [bx, by, W - bx, Hh - by]; sharp = Math.min(2, Math.max(1.25, devicePixelRatio || 1));
    renderer.setPixelRatio(sharp); renderer.setSize(box[2], box[3], false); Object.assign(el.style, { left: bx + 'px', top: by + 'px', width: box[2] + 'px', height: box[3] + 'px' });
    cam.fov = 2 * Math.atan(Hh / 2 / D) * 180 / Math.PI; cam.aspect = W / Hh; cam.position.set(0, 0, D); cam.setViewOffset(W, Hh, bx, by, box[2], box[3]); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const q = (D - Z) / D; home.set((gx - W / 2) * q, (Hh / 2 - gy) * q, Z); if (!aimed) { ax = W * .42; ay = Hh * .42; } void small;
  }
  const px = v => { tmp2.copy(v).applyMatrix4(cam.matrixWorldInverse); const k = D / -tmp2.z; return [W / 2 + tmp2.x * k, Hh / 2 - tmp2.y * k]; };
  const at = (x, y, z) => gun.localToWorld(new Vector3(x, y, z));

  function fire() {
    if (dead) return; measure(); H.kv += 820; H.rv += 5.4; H.yv += (Math.random() - .5) * 3.2; H.slide = 0; H.trig = 1; H.flash = 1; H.heat = Math.min(1, H.heat + .085); H.shots++; H.lastShot = performance.now();
    for (const o of [star, ...jets, ...vents]) o.material.uniforms.seed.value = Math.random() * 90; star.rotation.z = Math.random() * TAU; star.scale.setScalar(.75 + Math.random() * .5);
    const m = at(196, A, 0); fwd.set(1, 0, 0).transformDirection(gun.matrixWorld); for (let i = 0; i < 2; i++) puff(m, fwd.clone().multiplyScalar(120 + Math.random() * 130).add(new Vector3((Math.random() - .5) * 50, 20 + Math.random() * 40, 0)), 16 + Math.random() * 10, .7 + Math.random() * .5);
  }
  function show(on) { if (H.on === on) return; H.on = on; if (on) { H.rack = -.34; if (still) H.up = 1; } }
  function frame(now = performance.now()) {
    if (dead) return false; const dt = clamp((now - (H.last || now - 16)) / 1000, 0, .05); H.last = now; if (!H.on && H.up < .004) { el.style.display = 'none'; H.up = 0; H.last = 0; return false; }
    el.style.display = ''; measure(); if (api.auto && now - prev < 120) { slow = slow * .95 + (now - prev) * .05;
      // long frames: try a little less sharp, and take it back if something else was holding things up
      if (trial) { if (++long > 60) { if (slow > trial.was * .88) { resharp(trial.sharp); quiet = now + 60000; } trial = null; long = 0; } } else if (slow > 27 && sharp > 1 && now > quiet && ++long > 40) { trial = { was: slow, sharp }; resharp(Math.max(1, sharp - .4)); long = 0; } } prev = now;
    // springs: the rise from below, the kick, the lift of the muzzle
    for (let n = 0, s = dt / 4; n < 4; n++) { H.upv += ((H.on ? 1 : 0) - H.up) * 170 * s - H.upv * (H.on ? 19 : 24) * s; H.up += H.upv * s; H.kv += -H.kick * 520 * s - H.kv * 30 * s; H.kick += H.kv * s; H.rv += -H.rise * 260 * s - H.rv * 20 * s; H.rise += H.rv * s; H.yv += -H.yaw * 260 * s - H.yv * 20 * s; H.yaw += H.yv * s; }
    if (still) H.up = H.on ? 1 : 0; if (!H.on && H.up < .004) { H.up = H.upv = H.last = 0; el.style.display = 'none'; return false; } H.slide += dt; H.rack += dt; H.trig *= Math.pow(.001, dt * 3.2); H.flash *= Math.pow(.0000012, dt); if (H.flash < .02) H.flash = 0; H.heat = Math.max(0, H.heat - dt * (H.heat > .5 ? .2 : .13));
    const t = now / 1000, idle = still ? 0 : 1, away = 1 - H.up;
    // it points at the spot itself, a little behind the pointer
    tv.set(ax - W / 2, Hh / 2 - ay, 0).sub(home).normalize(); tmp.copy(tip); const lag = still ? 1 : 1 - Math.pow(.000004, dt); tip.lerp(tv, lag).normalize(); H.lean += (clamp((tip.x - tmp.x) * 14, -1, 1) * -.34 - H.lean) * Math.min(1, dt * 9);
    fwd.copy(tip); up.set(0, 1, .32).addScaledVector(fwd, -up.dot(fwd)).normalize(); side.crossVectors(fwd, up).normalize();
    const lift = H.rise * .1 + Math.sin(t * 1.3) * .006 * idle - away * 1.15, turn = H.yaw * .05 + Math.sin(t * .83 + 1) * .006 * idle; fwd.addScaledVector(up, lift).addScaledVector(side, turn).normalize(); up.addScaledVector(fwd, -up.dot(fwd)).normalize(); side.crossVectors(fwd, up).normalize();
    const rl = H.lean + Math.sin(t * .9) * .008 * idle + away * .5; tmp.copy(up); up.multiplyScalar(Math.cos(rl)).addScaledVector(side, Math.sin(rl)); side.crossVectors(fwd, up).normalize();
    const scale = S * 1.02; GROW.value = scale; m4.makeBasis(fwd, up, side); gun.quaternion.setFromRotationMatrix(m4); gun.scale.setScalar(scale);
    gun.position.copy(home).addScaledVector(fwd, -H.kick * 1.5 * scale).add(tmp.set(Math.sin(t * .9) * 2 * idle, Math.sin(t * 1.7) * 2.4 * idle - away * 420 * S, 0));
    // the slide: back in a blink, home a little slower; racked once as it comes up
    const cyc = (s, a, b, hold = 0) => s < 0 ? 0 : s < a ? s / a : s < a + hold ? 1 : s < a + hold + b ? 1 - (s - a - hold) / b : 0; slide.position.x = -30 * Math.max(cyc(H.slide, .022, .062), cyc(H.rack, .09, .06, .05)); trig.rotation.z = -.34 * H.trig;
    gun.updateMatrixWorld(true);
    // lights: the two strongest fires nearby, the flash, and the glow of its own barrel
    const L = [...(api.lights || [])].map(l => ({ l, w: l.power / (120 + Math.hypot(l.x - (home.x / ((D - Z) / D) + W / 2), l.y - (Hh / 2 - home.y / ((D - Z) / D)))) })).sort((a, b) => b.w - a.w);
    fires.forEach((f, i) => { const l = L[i]?.l, want = l ? l.power : 0; f.intensity += (want * 3600 - f.intensity) * Math.min(1, dt * 14); if (l) { f.color.setRGB(...l.color); f.position.set(l.x - W / 2, Hh / 2 - l.y, l.z ?? 120); } });
    const mz = at(200, A, 0), F = H.flash; flashL.position.copy(at(205, A + 26, -14)); flashL.intensity = F * 1500; core.uniforms.heat.value = H.heat; core.uniforms.t.value = t; gauge.uniforms.heat.value = H.heat; lens.material.uniforms.k.value = F;
    const beat = .86 + .14 * Math.sin(t * 2.2) * idle; strip.color.setRGB(beat, .075 + H.heat * .16 + F * .1, .055 + F * .05); for (const o of [stripL, stripR]) { o.material.uniforms.k.value = .5 * beat; o.material.uniforms.tint.value.setRGB(1, .16, .12); }
    ventGlow.material.uniforms.k.value = (.2 + H.heat * 1.1) * clamp(Math.abs(side.z) * 1.7 - .55, .06, 1); ventGlow.material.uniforms.tint.value.setRGB(1, .2 + H.heat * .3, .1 + H.heat * .06); bore.material.color.setRGB(H.heat * 1.6 + F, H.heat * .35 + F * .7, H.heat * .05 + F * .4);
    star.visible = wash.visible = F > 0; star.position.copy(mz); star.material.uniforms.k.value = F; for (const o of [...jets, ...vents]) { o.visible = F > 0; o.material.uniforms.k.value = F; }
    wash.material.uniforms.k.value = F * .34; { const [a, b] = px(mz); wash.position.set(a - W / 2, Hh / 2 - b, 2); }
    // smoke curls off the hot barrel after a burst
    if (!still && H.heat > .22 && now - H.lastShot > 90 && (H.smokeT -= dt) < 0) { H.smokeT = .09; puff(mz, new Vector3((Math.random() - .5) * 14, 46 + Math.random() * 30, 0), 7 + H.heat * 8, 1.3 + Math.random() * .6); }
    for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt / p.life; if (p.t >= 1) { puffs.splice(i, 1); continue; } p.v.multiplyScalar(Math.pow(.12, dt)); p.v.y += 34 * dt; p.v.x += Math.sin(t * 2.3 + p.seed * 9) * 26 * dt; p.p.addScaledVector(p.v, dt); }
    smoke.visible = puffs.length > 0; if (smoke.visible) { sp.fill(0); puffs.forEach((p, i) => { const r = p.s * (1 + p.t * 3.4) * Math.max(.8, S), { x, y, z } = p.p; sp.set([x - r, y - r, z, x + r, y - r, z, x + r, y + r, z, x - r, y + r, z], i * 12); for (let k = 0; k < 4; k++) sa.set([p.t, p.seed], i * 8 + k * 2); }); sg.attributes.position.needsUpdate = sg.attributes.life.needsUpdate = true; smoke.material.uniforms.lit.value = F; }
    for (const o of [ventGlow, stripL, stripR]) { o.quaternion.copy(gun.quaternion).invert(); if (o !== ventGlow) { const a = Math.atan2(fwd.y, fwd.x); o.quaternion.multiply(cam.quaternion); o.rotateZ(a); o.scale.x = Math.max(.25, Math.hypot(fwd.x, fwd.y)); } else { o.rotateZ(Math.atan2(fwd.y, fwd.x)); o.scale.x = Math.max(.45, Math.hypot(fwd.x, fwd.y)); } }
    key.target.position.copy(gun.position); key.position.copy(gun.position).add(tmp.set(.34, .2, 1).multiplyScalar(900)); ground.position.set(gun.position.x - .34 * gun.position.z, gun.position.y - .2 * gun.position.z, 0); ground.scale.setScalar(400 * S); const sc = key.shadow.camera, r = 330 * S; if (sc.right !== r) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 200; sc.far = 2200; sc.updateProjectionMatrix(); }
    renderer.render(scene, cam); return true;
  }
  const api = { el, lights: [], auto: true, frame, fire, show, aim(x, y) { ax = x; ay = y; aimed = true; }, get on() { return H.on; }, get heat() { return H.heat; },
    get showing() { return !dead && (H.on || H.up > .004); }, stow() { H.on = false; Object.assign(H, { up: 0, upv: 0, kick: 0, kv: 0, rise: 0, rv: 0, yaw: 0, yv: 0, heat: 0, flash: 0, slide: 1e9, rack: 1e9, last: 0 }); puffs.length = 0; api.lights = []; el.style.display = 'none'; el.remove(); },
    muzzle: () => px(at(196, A, 0)), port: () => px(at(18, 44, 6)), info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, box, sharp }), H,
    warm() { measure(); renderer.compile(scene, cam); }, dispose() { dead = true; env.dispose(); scene.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); renderer.dispose(); el.remove(); } };
  return api;
}

/* Sounds made on the spot: a shot, the slide, brass on stone. where() gives { ctx, out } or nothing. */
export function makeGunSounds(where) {
  let buf = null; const noise = c => { if (!buf || buf.sampleRate !== c.sampleRate) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
  const env = (c, out, t, peak, len, at = .001) => { const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(out); return g; };
  const hiss = (c, out, t, type, f0, f1, q, peak, len) => { const s = noise(c), f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); s.connect(f).connect(env(c, out, t, peak, len)); s.start(t, Math.random()); s.stop(t + len + .02); };
  const tone = (c, out, t, type, f0, f1, peak, len) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); o.connect(env(c, out, t, peak, len)); o.start(t); o.stop(t + len + .02); };
  const play = f => () => { const w = where(); if (w) f(w.ctx, w.out, w.ctx.currentTime + .002); };
  return { shot: play((c, o, t) => { const v = .9 + Math.random() * .2; hiss(c, o, t, 'highpass', 1800, 900, .5, .30, .035); hiss(c, o, t, 'lowpass', 5200 * v, 260, .8, .55, .17); tone(c, o, t, 'sine', 170 * v, 42, .6, .16); hiss(c, o, t + .03, 'bandpass', 900, 300, .7, .09, .5); tone(c, o, t + .045, 'square', 2300 * v, 1500, .018, .02); }),
    rack: play((c, o, t) => { for (const [d, f] of [[0, 1700], [.15, 1150]]) { hiss(c, o, t + d, 'bandpass', f * 1.6, f, 2.5, .22, .05); tone(c, o, t + d, 'square', f, f * .7, .03, .025); } }),
    brass: play((c, o, t) => { const f = 3600 + Math.random() * 1600; tone(c, o, t, 'sine', f, f * .97, .035, .16); tone(c, o, t, 'sine', f * 1.52, f * 1.5, .018, .1); }) };
}
