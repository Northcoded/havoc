/* What stands in the Well's glass tanks. Each tool has a small scene with real depth, drawn by walking a ray from the glass
   to the back wall: solids are hit and lit, liquids and smoke are gathered on the way, and thin things (arcs, sparks, beams)
   lie on a few planes one behind the other. Down is down the screen, as everywhere in Havoc.
   Lengths are in tank units (1 = 50 design pixels, about half a small tile); q.z runs from the glass (0) inwards. */

// tool name -> [scene, variant]
export const SCENE = {
  Fire: [1, 0], Ignite: [1, 0], Lava: [2, 0], Water: [3, 0], Acid: [4, 0], Oil: [5, 0], Mud: [5, 1], Sand: [6, 0], Digger: [6, 5], Dirt: [6, 6], Gravel: [6, 3], Snow: [6, 1], Snowfall: [6, 1], Gunpowder: [6, 2], Eraser: [6, 4],
  Stone: [7, 0], Wood: [8, 0], Ice: [9, 0], Holly: [10, 0], Steam: [11, 0], Storm: [12, 0], Wind: [13, 0], Lightning: [14, 0], Firework: [15, 0], Holo: [16, 0], 'Laser heat': [17, 0], 'Black hole': [18, 0], Gravity: [19, 0], Blast: [20, 0],
  Fracture: [21, 0], Shoot: [22, 0], Cut: [23, 0], Weight: [24, 0], 'Wrecking ball': [24, 1], Roller: [24, 2], Dent: [26, 0], Grab: [27, 0], Release: [27, 1], 'Heat view': [28, 0], Sound: [29, 0], 'Look: sharp or pixel': [30, 0], Pause: [31, 0], Play: [31, 0], 'Rebuild the page': [32, 0], 'Exit (Esc)': [33, 0], Toolbar: [34, 0],
};
// how much each scene lights the stone round it
export const BRIGHT = { 1: .34, 2: .42, 3: .13, 4: .30, 14: .30, 15: .20, 16: .26, 17: .24, 18: .20, 19: .10, 20: .30, 9: .12, 28: .16, 22: .10 };

export const TANK_GLSL = `
  uniform int uScene; uniform float uVar,uFloor,uRoof,uSeed; uniform vec3 uCol; int gm; float gT;
  float sat(float x){ return clamp(x,0.,1.); }
  mat2 turn(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
  float n3(vec3 p){ float i=floor(p.z), f=fract(p.z); f=f*f*(3.-2.*f); return mix(vn(p.xy+i*17.13),vn(p.xy+(i+1.)*17.13),f); }
  float fb3(vec3 p){ return n3(p)*.58+n3(p*2.03+5.)*.28+n3(p*4.1+9.)*.14; }
  float bx(vec3 p,vec3 b,float r){ vec3 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-r; }
  vec3 cel(vec2 p){ vec2 i=floor(p),f=fract(p); float d1=9.,d2=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(i+g)*.84+.08; float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; id=h21(i+g+3.1); } else if(d<d2)d2=d; } return vec3(d1,d2-d1,id); }
  float dots(vec3 p,float r,float some){ vec3 i=floor(p),f=fract(p)-.5; float a=h21(i.xy+i.z*7.7),b=h21(i.yx+i.z*3.1+4.); f-=vec3(a-.5,b-.5,fract(a*7.3)-.5)*.5; return smoothstep(r,r*.25,length(f))*step(1.-some,fract(a*13.7+b*5.1)); }
  float level(vec2 a){ float h=uRoof-uFloor; return uFloor+h*(uScene==5&&uVar>.5?.40:.47)+.035*sin(a.x*3.1+gT*1.9)+.028*sin(a.x*5.3-a.y*4.2-gT*2.5)+.02*sin(a.y*7.+gT*1.7); }
  float heap(vec2 a){ float h=uRoof-uFloor, c=uVar>.5&&uVar<1.5?.33:.30; float d=.17*vn(a*vec2(1.5,2.1)+uSeed)+.05*vn(a*5.+uSeed); if(uVar<.5)d+=.30*exp(-pow((a.x+.52)*1.5,2.))+.014*sin(a.x*19.+a.y*7.+vn(a*3.)*4.); if(uVar>2.5&&uVar<3.5)d+=.16*(1.-cel(a*4.2).x); if(uVar>1.5&&uVar<2.5)d+=.18*exp(-pow((a.x-.4)*1.7,2.)); if(uVar>4.5&&uVar<5.5)d+=.34*exp(-pow((a.x+.95)*1.3,2.))-.16*exp(-pow((a.x-.55)*1.7,2.)); if(uVar>5.5)d=.10*vn(a*vec2(1.1,1.7)+uSeed)+h*.20; return uFloor+h*c+d; }

  /* solids: more than zero inside */
  float solid(vec3 q){
    gm=0; float t=gT, h=uRoof-uFloor;
    if(uScene==1){ return uFloor+h*.16+.16*vn(vec2(q.x*3.,q.z*3.)+uSeed)+.08*vn(q.xz*8.)-q.y; }
    if(uScene==5&&uVar>.5){ float s=level(q.xz)-q.y; for(int k=0;k<5;k++){ float K=float(k), T=t*.32+K*.21, ph=fract(T); vec2 c=vec2(h21(vec2(K,floor(T)))*3.-1.5,.15+.7*h21(vec2(K+3.,floor(T)))); float r=.23*sin(min(1.,ph*1.15)*1.9)*step(ph,.86); float b=r-length(vec3(q.x-c.x,(q.y-level(c)+.05),q.z-c.y)); float d=length(q.xz-c); s+=ph>.86?-.05*sin((d*24.-(ph-.86)*60.))*exp(-d*5.)*(1.-(ph-.86)*7.):0.; if(b>s){ s=b; gm=1; } } return s; }
    if(uScene==2||uScene==5)return level(q.xz)-q.y;
    if(uScene==3){ float best=-9.; for(int k=0;k<2;k++){ float K=float(k), dirn=K<.5?1.:-1., x=mod(t*(.20+.06*K)*dirn+K*1.9+uSeed,4.4)-2.2; vec3 p=q-vec3(x,uFloor+h*(.24-.09*K)+.05*sin(t*1.3+K*2.),.42+.3*K); p.x*=dirn; p.z+=.05*sin(p.x*9.-t*7.);
        float body=.155-.03*K-length(vec3(p.x*.62,p.y*1.25,p.z*2.)), tail=min(.018+max(0.,-p.x-.20)*.55-abs(p.y),min(p.x+.42,min(-p.x-.17,.03-abs(p.z)))); float f=max(body,tail); if(f>best)best=f; }
      float weed=-9.; for(int k=0;k<4;k++){ float K=float(k), x0=(K-1.5)*.62+.2*sin(K*7.+uSeed), top=uFloor+h*(.18+.13*fract(K*.61+uSeed)); float yy=q.y-uFloor; float w=.045*(1.-.6*yy/h)-length(vec2(q.x-x0-.10*sin(yy*4.+t*1.1+K)*yy,q.z-.55-.12*K)); weed=max(weed,min(w,top-q.y)); }
      float bed=uFloor+h*.07+.05*vn(q.xz*4.)-q.y; if(weed>best){ best=weed; gm=1; } if(bed>best){ best=bed; gm=2; } return best; }
    if(uScene==6){ float s=heap(q.xz)-q.y; if(uVar<.5){ float r=.035+.03*vn(vec2(q.y*7.+t*11.,1.)), st=r-length(vec2(q.x+.52+.02*sin(q.y*9.+t*8.),q.z-.45)); if(st>s){ s=st; gm=1; } }
      if(uVar>4.5&&uVar<5.5){ float cy=t*.9, dip=sin(cy); vec2 bc=vec2(.15+.80*cos(cy),uFloor+h*.62+.42*dip); vec3 p=q-vec3(bc,.45); vec2 pin=vec2(1.9,uRoof+.15), ax=normalize(pin-bc); p.xy=turn(-.55+.75*cos(cy))*p.xy; float shell=min(.36-length(p.xy),min(.30-abs(p.z),.10-p.y)); float hol=.29-length(p.xy); float b=min(shell,max(-hol,abs(p.z)-.25)); float th=min(min(.045-abs(p.y+.02+.5*(p.x+.36)),.09-abs(p.x+.40)),.045-abs(mod(p.z+.1,.2)-.1)); b=max(b,min(th,.30-abs(p.z)));
        vec2 e=q.xy-bc; float al=clamp(dot(e,ax),.18,3.4); float arm=.085-length(vec2(length(e-ax*al),q.z-.45)); if(b>s){ s=b; gm=3; } if(arm>s){ s=arm; gm=4; } return s; }
      if(uVar>5.5){ vec2 c=floor(q.xz*vec2(13.,8.)); float r=h21(c+uSeed); vec2 f=(fract(q.xz*vec2(13.,8.))-.5)/vec2(13.,8.); float hh=.07+.15*r, y=q.y-heap(q.xz); float bl=min(.013*(1.-y/hh)-length(f-vec2((r-.5)*y*.9+.02*sin(t+r*9.)*y*6.,0.)),hh-y); if(y>-.02&&bl>s){ s=bl; gm=5; } return s; }
      if(uVar>3.5&&uVar<4.5){ vec3 p=q-vec3(1.15*sin(t*.8),uFloor+h*.30+.36,.42); p.xy=turn(.16*cos(t*.8))*p.xy; float b=-bx(p,vec3(.36,.20,.26),.05); if(b>s){ s=b; gm=p.x>.1?2:1; } } return s; }
    if(uScene==7||uScene==8){ bool w=uScene==8; vec2 sz=w?vec2(2.7,.37):vec2(.78,.40); float row=floor((q.y-uFloor)/sz.y); float ox=w?h21(vec2(row,2.+uSeed))*2.7:mod(row,2.)*.39+uSeed; float col=floor((q.x+ox)/sz.x); float a=h21(vec2(col,row)+uSeed);
      vec2 l=(fract(vec2((q.x+ox)/sz.x,(q.y-uFloor)/sz.y))-.5)*sz; float m=min(sz.x*.5-abs(l.x),sz.y*.5-abs(l.y)); float zs=.14+.17*a+.30*smoothstep(w?.022:.055,.0,m)+.05*smoothstep(.12,.03,m)+(w?.018*vn(vec2(q.x*2.+a*9.,q.y*26.)):.05*fbm(q.xy*5.+a*9.)); gm=int(a*8.);
      if(row>=(w?6.:6.)+floor(h21(vec2(col,9.)+uSeed)*2.4)-(uRoof-uFloor<2.5?1.:0.))return -1.; return q.z-zs; }
    if(uScene==9){ float s=-9.; for(int k=0;k<8;k++){ float K=float(k), a=h21(vec2(K,uSeed)), b=h21(vec2(K+7.,uSeed)); vec3 p=q-vec3((K-3.5)*.36+(a-.5)*.25,uFloor-.10,.22+.60*b); p.xy=turn((a-.5)*1.1+(K-3.5)*-.10)*p.xy; p.xz=turn(a*3.)*p.xz; float r=.17+.17*b, hx=max(abs(p.x)*.866+abs(p.z)*.5,abs(p.z)), H=h*(.40+.46*a); float c=min(r-hx,(H-p.y-hx*1.5)*.6); if(c>s){ s=c; gm=k; } } return s; }
    if(uScene==10){ float s=-9.; for(int k=0;k<9;k++){ float K=float(k), sd=mod(K,2.)*2.-1.; float y0=uFloor+.18+K*h*.098, x0=.62*sin(y0*1.7+uSeed+t*.12); vec3 p=q-vec3(x0+sd*.24,y0,.40+.18*sin(K*2.3)); p.xy=turn(sd*(.55+.12*sin(t*.9+K))+(sd<0.?3.1416:0.))*p.xy; float u=p.x/.33, w=.155*(1.-u*u)*(1.+.30*cos(u*13.)); float lf=min(w-abs(p.y),.035-abs(p.z-.35*p.y*p.y*3.+.06*u*u)); if(abs(u)<1.&&lf>s){ s=lf; gm=abs(p.y)<.012?1:0; } }
      for(int k=0;k<5;k++){ float K=float(k), y0=uFloor+.32+K*h*.17, x0=.62*sin(y0*1.7+uSeed+t*.12)+.09*sin(K*9.); float b=.10-length(q-vec3(x0,y0,.24+.05*sin(K*4.))); if(b>s){ s=b; gm=2; } }
      float vx=.62*sin(q.y*1.7+uSeed+t*.12), v=.028-length(vec2(q.x-vx,q.z-.42)); if(v>s){ s=v; gm=3; } return s; }
    if(uScene==12)return uFloor+h*.13+.02*sin(q.x*9.+t*3.)+.02*sin(q.z*11.-t*4.)-q.y;
    if(uScene==21){ vec3 c=cel(q.xy*1.55+uSeed); float open=.5+.5*sin(t*.55+c.z*2.); gm=int(c.z*32.); return min(q.z-(.12+.34*c.z*open),c.y-.035-.05*open); }
    if(uScene==22){ float z=.24+.02*fbm(q.xy*4.); for(int k=0;k<6;k++){ float K=float(k), ph=fract(t*.11+K*.1667); float id=1.+floor(t*.11+K*.1667); vec2 c=vec2(h21(vec2(K,id))*2.2-1.1,mix(uFloor+.25,uRoof-.25,fract(K*.3819+h21(vec2(2.,id))))); float d=length(q.xy-c); z+=.9*smoothstep(.15,.115,d)-.06*smoothstep(.28,.15,d)*step(.15,d); } return q.z-z; }
    if(uScene==23){ float s=(q.y-q.x*.62)*.85, o=(.10+.10*sin(t*.7)); float side=s>0.?1.:-1.; float z=.20+.03*side*sin(t*.7)+.02*fbm(q.xy*4.); if(abs(s)<o)return -1.; return min(q.z-z,abs(s)-o); }
    if(uScene==17)return q.z-(.42+.015*fbm(q.xy*5.));
    if(uScene==24){ float gr=uFloor+h*.17+.03*vn(q.xz*6.)-q.y; float s=gr; gm=0; if(uVar<.5){ float ph=fract(t*.16), y=ph<.16?1.-pow(ph/.16,2.):ph<.24?.10*sin((ph-.16)/.08*3.14159):ph<.78?0.:pow((ph-.78)/.22,2.); vec3 p=q-vec3(0.,uFloor+h*.17+.40+y*h*.85,.5); float b=-bx(vec3(p.x*(1.+.28*p.y),p.y,p.z),vec3(.56,.40,.34),.05), ring=.05-abs(length(p.xy-vec2(0.,.48))-.17); ring=min(ring,.05-abs(p.z)); if(b>s){ s=b; gm=1; } if(ring>s){ s=ring; gm=2; } }
      else if(uVar<1.5){ float a=.85*sin(t*1.05); vec2 pv=vec2(0.,uRoof+.35); vec3 p=q-vec3(pv,.5); p.xy=turn(a)*p.xy; float L=h*.72; float b=.40-length(p+vec3(0.,L,0.)); float ch=min(.055-abs(length(vec2(p.x,mod(p.y,.15)-.075))-.035),.04-abs(p.z)); ch=min(ch,p.y+L-.34); if(b>s){ s=b; gm=1; } if(ch>s&&p.y<0.){ s=ch; gm=2; } }
      else { float x=1.15*sin(t*.45); vec3 p=q-vec3(x,uFloor+h*.17+.43,.5); float r=length(p.xy), b=min(.43-r,.36-abs(p.z)); float a=atan(p.y,p.x)+x/.43; float sp=min(.36-r,p.z+.30); bool rc=sp>0.&&abs(sin(a*2.5))>.35&&r>.12; if(rc)b=min(b,p.z+.18); if(b>s){ s=b; gm=rc&&r<.34?3:1; } } return s; }
    if(uScene==26){ float r2=dot(q.xy-vec2(0.,.0),q.xy); float z=.18+.62*(.62+.38*sin(t*.9))*exp(-r2*1.7)+.05*sin(sqrt(r2)*9.-t*2.4)*exp(-r2*.7); return q.z-z; }
    if(uScene==27){ float s=-9.; for(int k=0;k<6;k++){ float K=float(k), a=h21(vec2(K,uSeed)), y; if(uVar<.5)y=.55*sin(t*.55+K*1.9)+(a-.5)*.9; else y=uRoof+.4-mod(t*(.35+.2*a)+a*5.+K,h+.8); vec3 p=q-vec3((K-2.5)*.55+(a-.5)*.2,y,.35+.45*fract(a*5.)); p.xy=turn(t*(a-.5)*.9+K)*p.xy; p.xz=turn(t*(a-.4)*.7+K*2.)*p.xz; float b=-bx(p,vec3(.17+.08*a),.02); if(b>s){ s=b; gm=k; } } return s; }
    if(uScene==30){ vec3 p=q-vec3(0.,.12+.05*sin(t*.8),.52); if(p.x<0.)p=(floor(p/.155)+.5)*.155; gm=p.x<0.?1:0; return .74-length(p); }
    if(uScene==31){ float s=-9.; for(int k=0;k<2;k++){ vec3 p=q-vec3(float(k)*.86-.43,.10,.45); p.xz=turn(.35*sin(t*.5))*p.xz; s=max(s,-bx(p,vec3(.21,.78,.20),.05)); } for(int k=0;k<7;k++){ float K=float(k), a=h21(vec2(K,3.)); s=max(s,.055+.05*a-length(q-vec3((K-3.)*.44,(h21(vec2(K,8.))-.35)*1.7,.25+.6*a))); } return s; }
    if(uScene==32){ float s=-9.; for(int k=0;k<9;k++){ float K=float(k), gx=mod(K,3.)-1., gy=floor(K/3.)-1.; float w=smoothstep(-.35,.35,sin(t*.75-K*.24)), o=1.-w, a=h21(vec2(K,uSeed)); vec3 p=q-vec3(gx*.50,gy*.40+.10,.5)-o*vec3((a-.5)*1.9+gx*.7,gy*.5+(fract(a*7.)-.3)*1.2,(fract(a*5.)-.5)*.5); p.xy=turn(o*(a-.5)*5.)*p.xy; p.xz=turn(o*(fract(a*3.)-.5)*5.)*p.xz; float b=-bx(p,vec3(.235,.185,.12),.03); if(b>s){ s=b; gm=k; } } return s; }
    if(uScene==33){ vec2 d=vec2(abs(q.x)-.46,q.y-(uFloor+h*.86)); float open=max(d.x,d.y), wl=min(q.z-.42,open); float fr=min(.07-abs(open-.05),q.z-.33); float fl=uFloor+h*.05-q.y; float a=.75+.25*sin(t*.35); vec3 p=q-vec3(-.46,0.,.42); p.xz=turn(a*1.35)*p.xz; float dr=min(min(min(p.x,.90-p.x),.03-abs(p.z)),uFloor+h*.85-q.y); gm=0; float s=wl; if(fr>s){ s=fr; gm=1; } if(dr>s){ s=dr; gm=2; } if(fl>s){ s=fl; gm=3; } return s; }
    if(uScene==34){ float s=q.z-.72; gm=0; for(int k=0;k<3;k++){ float K=float(k), y=(1.-K)*.52+.10, x=.85*sin(t*(.45+.13*K)+K*2.1); float rl=min(.045-abs(q.y-y),.05-abs(q.z-.55)); rl=min(rl,1.25-abs(q.x)); vec3 p=q-vec3(x,y,.42); float kn=min(.17-length(p.xy),.13-abs(p.z)); if(rl>s){ s=rl; gm=q.x<x?2:1; } if(kn>s){ s=kn; gm=3; } } return s; }
    if(uScene==29){ float bw=.27, i=floor(q.x/bw), e=.12+.80*pow(.5+.5*sin(i*1.7+t*2.2)*sin(i*.9-t*1.5),1.3); float x=(fract(q.x/bw)-.5)*bw; gm=int(mod(i,2.)); return min(min(.105-abs(x),uFloor+h*.12+e*h*.62-q.y),.16-abs(q.z-.45)); }
    return -1.;
  }
  vec3 lit(vec3 alb,vec3 n,float wrap){ float k=sat((dot(n,normalize(vec3(-.55,.66,-.62)))+wrap)/(1.+wrap)); return alb*(k*1.55*vec3(1.05,1.,.92)+.20*(n.y*.5+.5)*vec3(.7,.85,1.)+uGlow*.10*sat(-n.y*.5+.5)); }
  float gloss(vec3 n,vec3 v,float p){ return pow(sat(dot(n,normalize(normalize(vec3(-.55,.66,-.62))-v))),p); }
  /* a lit point on a solid. v is the ray's direction */
  vec3 skin(vec3 q,vec3 n,vec3 v,float front){
    float t=gT, h=uRoof-uFloor; vec3 c=uCol;
    if(uScene==1){ float e=vn(q.xz*7.+vec2(0.,t*.3))*vn(q.xy*5.); return vec3(.03,.018,.014)+vec3(1.,.24,.03)*pow(e*1.7,3.)*3.; }
    if(uScene==2){ vec2 p=front>.5?q.xy*vec2(1.6,1.45)+vec2(.25*sin(q.y*2.+t*.4),-t*.22):q.xz*2.+vec2(t*.1,0.); p+=fbm(p*1.3+t*.08)*.8; vec3 k=cel(p); float dp=sat((level(q.xz)-q.y)/h*1.6); float crust=smoothstep(.02,.26,k.y)*(.90-.45*dp)*(.65+.35*fbm(p*4.));
      return mix(vec3(1.,.36,.04)*1.7,vec3(.11,.018,.009),crust)+vec3(1.,.17,.015)*.34*dp+vec3(1.,.72,.3)*smoothstep(.05,.0,level(q.xz)-q.y)*1.1; }
    if(uScene==3){ if(gm==1)return lit(mix(vec3(.02,.16,.08),vec3(.12,.42,.16),sat((q.y-uFloor)/h*3.)),n,.5); if(gm==2)return lit(vec3(.30,.26,.18)*(.6+.8*vn(q.xz*14.)),n,.3); return lit(mix(vec3(1.,.34,.05),vec3(1.,.86,.72),smoothstep(-.02,-.08,n.y*.1)+step(.45,sin(q.x*30.))*.25),n,.4)*1.5; }
    if(uScene==5){ if(uVar>.5){ float b=fbm(q.xy*vec2(1.6,4.)+vec2(t*.06,0.)+fbm(q.xy*2.+uSeed)*1.6); vec3 m=lit(mix(vec3(.055,.028,.013),vec3(.19,.105,.05),b),front>.5?normalize(vec3(-.2,.35,-1.)):n,.2); vec3 r=reflect(v,n); return m+vec3(1.,.86,.68)*(gloss(n,v,34.)*1.1+pow(sat(r.y),5.)*.22*step(front,.5)+smoothstep(.035,.0,level(q.xz)-q.y)*.35*front)+uGlow*.03; }
      float f=fbm(q.xy*vec2(1.1,2.)+vec2(t*.14,-t*.06))+q.y*.35; vec3 film=.5+.5*cos(6.2831*(f*1.8+vec3(0.,.33,.62))); float k=pow(vn(q.xy*1.6+vec2(-t*.12,t*.05)),2.); return vec3(.012,.009,.006)+film*k*.42+c*.5*smoothstep(.05,.0,level(q.xz)-q.y)+vec3(1.)*gloss(n,v,40.)*.5; }
    if(uScene==6){ float g=h21(floor(q.xy*46.)+floor(q.z*30.)), g2=vn(q.xz*22.+q.y*17.);
      if(uVar<.5)return lit(mix(c*c,c*.42,.45)*(.55+.5*g2)*(gm==1?1.3:1.),n,.12)*1.02+c*step(.985,g)*.7;
      if(uVar<1.5){ vec3 s=lit(vec3(.60,.68,.82)*(.90+.14*g2),n,.35)*.80+vec3(.06,.13,.30)*sat(.75-n.y*.7); return s+vec3(1.)*step(.988,g)*1.6*(.5+.5*sin(t*3.+g*400.)); }
      if(uVar<2.5)return lit(vec3(.085,.088,.10)*(.6+.9*g2),n,.2)+vec3(.6,.65,.75)*step(.975,g)*.5+vec3(1.,.42,.08)*pow(vn(q.xz*3.+t*.5),6.)*4.;
      if(uVar>4.5){ if(gm==3)return lit(vec3(.75,.42,.05)*(.75+.4*fbm(q.xy*7.)),n,.1)+vec3(1.,.95,.8)*gloss(n,v,22.)*.7; if(gm==4)return lit(vec3(.10,.105,.11),n,.1)+vec3(1.)*gloss(n,v,26.)*.4; if(gm==5)return lit(mix(vec3(.05,.16,.03),vec3(.20,.42,.08),sat((q.y-heap(q.xz))*7.)),n,.4)*1.2;
        float dp=heap(q.xz)-q.y; vec3 k=cel(q.xy*vec2(3.1,3.7)+q.z*2.+uSeed); vec3 e=uVar>5.5?mix(mix(vec3(.085,.050,.026),vec3(.17,.095,.042),smoothstep(.12,.34,dp+.08*fbm(q.xy*4.))),vec3(.24,.14,.07),smoothstep(.55,.85,dp+.1*fbm(q.xy*3.))):vec3(.21,.125,.062); e*=.55+.8*fbm(q.xy*9.+q.z*5.);
        if(front>.5||uVar>5.5){ float st=smoothstep(.36,.26,k.x)*step(.78,k.z); vec2 g=q.xy*vec2(3.1,3.7); e=mix(e,mix(vec3(.050,.048,.046),vec3(.105,.095,.082),k.z)*(.45+1.1*sat(.6-k.x*1.8)),st); } return lit(e,front>.5?normalize(vec3(-.25,.45,-1.)):n,.12)*1.15; }
      if(uVar<3.5){ vec3 k=cel(q.xz*4.2+vec2(0.,q.y*1.3)); return lit(c*c*(.35+.9*k.z),n,.15)*smoothstep(.0,.12,k.y+.03); }
      if(gm==1)return lit(vec3(.62,.60,.54),n,.25); if(gm==2)return lit(vec3(.10,.23,.60),n,.25); vec3 k=.5+.5*cos(6.28*(h21(floor(q.xy*9.)+floor(q.z*9.))+vec3(0.,.33,.67))); return lit(mix(vec3(.42),k,.30)*.24,n,.2); }
    if(uScene==7){ float a=float(gm)/8.; float f=fbm(q.xy*7.+a*11.); return lit(mix(vec3(.13,.145,.165),vec3(.215,.20,.185),a)*(.35+1.15*f),n,.05)*smoothstep(.60,.20,q.z)*1.25+uGlow*.02; }
    if(uScene==8){ float a=float(gm)/8.; float w=fbm(vec2(q.x*.9+a*17.,q.y*3.+a*5.)), g=.5+.5*sin((q.y*17.+w*13.+a*20.)); vec3 b=mix(vec3(.20,.085,.030),vec3(.52,.27,.105),pow(g,.7)*.75+.25*w)*(.75+.5*a); return lit(b,n,.25)*smoothstep(.60,.16,q.z)*.95+vec3(1.,.8,.5)*gloss(n,v,18.)*.12; }
    if(uScene==9){ float fr=pow(1.-sat(-dot(n,v)),2.2), a=fract(float(gm)*.37); vec3 r=reflect(v,n); float in_=fbm(q.xy*3.+n.xy*2.+a*7.), cr=smoothstep(.035,.0,abs(fbm(q.xy*2.6+a*5.+n.xy)-.5)); return c*c*(.10+.30*in_)+c*fr*.95+vec3(.85,.96,1.)*(pow(sat(dot(r,normalize(vec3(-.5,.75,-.45)))),14.)*1.8+cr*.35)+c*.35*sat((q.y-uFloor)/h)*(.6+.4*sin(t*.8+a*20.)); }
    if(uScene==10){ if(gm==2)return lit(vec3(.72,.035,.045),n,.35)*1.3+vec3(1.)*gloss(n,v,38.)*1.1; if(gm==3)return lit(vec3(.12,.09,.04),n,.3); return lit(gm==1?vec3(.32,.55,.22):mix(vec3(.025,.17,.07),vec3(.06,.34,.12),vn(q.xy*9.)),n,.35)*1.25+vec3(.8,1.,.85)*gloss(n,v,20.)*.35; }
    if(uScene==12){ float r=0.; for(int k=0;k<3;k++){ float K=float(k), ph=fract(t*1.3+K*.33); vec2 o=vec2(h21(vec2(K,floor(t*1.3+K*.33)))*2.4-1.2,.5); r+=smoothstep(.03,.0,abs(length((q.xz-o)*vec2(1.,1.))-ph*.5))*(1.-ph); } return c*c*.16+c*.25*sat(n.y)+vec3(.7,.85,1.)*r*.5; }
    if(uScene==21){ float a=float(gm)/32.; vec3 m=normalize(n+vec3(a-.5,fract(a*7.)-.5,0.)*.7), r=reflect(v,m); return c*c*(.03+.13*a)+c*(.03+.35*pow(1.-sat(-dot(m,v)),2.))+vec3(.9,.98,1.)*pow(sat(dot(r,normalize(vec3(-.45,.7,-.55)))),16.)*1.0+c*(1.-sat(-n.z))*.55; }
    if(uScene==22||uScene==17){ vec3 b=lit(vec3(.045,.052,.050)*(.5+.8*fbm(q.xy*6.)),n,.1); if(uScene==17){ float x=mod(t*.42,3.4)-1.7, y=.34*sin(t*.42*2.1)-.25, gy=.34*sin((t*.42-(x-q.x))*2.1)-.25; float d=abs(q.y-gy), age=(x-q.x); if(age>0.)b=mix(b,vec3(.01),smoothstep(.06,.03,d))+c*exp(-d*d*420.)*exp(-age*1.2)*2.2+vec3(1.,.6,.3)*exp(-d*d*1300.)*exp(-age*2.6)*2.6; b+=c*exp(-length(q.xy-vec2(x,y))*6.)*.55; return b; }
      for(int k=0;k<6;k++){ float K=float(k), f=t*.11+K*.1667, ph=fract(f); float id=1.+floor(f); vec2 o=vec2(h21(vec2(K,id))*2.2-1.1,mix(uFloor+.25,uRoof-.25,fract(K*.3819+h21(vec2(2.,id))))); vec2 p=q.xy-o; float d=length(p), a=atan(p.y,p.x); b*=mix(.0,1.,smoothstep(.13,.32,d)); if(d<.135)b=vec3(.002); b+=lit(vec3(.22),n,.0)*smoothstep(.040,.0,abs(d-.19)); b+=vec3(1.,.32,.07)*exp(-pow((d-.150)*34.,2.))*(exp(-ph*3.)*4.5+.25); b=mix(b,vec3(.004),smoothstep(.02,.0,abs(sin(a*3.5+K*3.))*d-.004)*smoothstep(.58,.16,d)*.85); b+=vec3(1.,.8,.5)*exp(-d*4.)*exp(-ph*60.)*5.; } return b; }
    if(uScene==23){ float s=abs((q.y-q.x*.62)*.85), o=.10+.10*sin(t*.7); vec3 b=lit(vec3(.055,.064,.062)*(.5+.8*fbm(q.xy*6.)),n,.1); float gl=mod(t*.6,3.2)-1.6; return b+vec3(.9,1.,.95)*smoothstep(.05,.0,s-o)*(.22+1.9*exp(-pow((q.x-gl)*3.,2.))); }
    if(uScene==24){ if(gm==0)return lit(vec3(.17,.16,.14)*(.6+.8*vn(q.xz*9.)),n,.2); vec3 r=reflect(v,n); vec3 b=(uVar>1.5?(gm==3?vec3(.035,.032,.03):c*c*.55):vec3(.060,.066,.074)*(1.-.55*smoothstep(.03,.0,abs(max(abs(q.x)*1.05,.0)-.40)))); return lit(b*(.75+.4*fbm(q.xy*5.)),n,.1)+vec3(.9,.96,1.)*(pow(sat(dot(r,normalize(vec3(-.5,.72,-.5)))),16.)*1.1+pow(1.-sat(-dot(n,v)),4.)*.35)+uGlow*.12*sat(-n.y); }
    if(uScene==26){ vec2 g=abs(fract(q.xy*3.+.5)-.5); float l=smoothstep(.055,.015,min(g.x,g.y)); return lit(c*c*.20,n,.25)+c*l*(.35+1.1*sat(q.z*1.1))+vec3(1.)*gloss(n,v,24.)*.35; }
    if(uScene==27){ float a=fract(float(gm)*.37); vec3 r=reflect(v,n); return lit(mix(vec3(.24,.26,.25),c*c,.55)*(.6+.6*a),n,.2)*1.3+vec3(1.)*pow(sat(dot(r,normalize(vec3(-.5,.72,-.5)))),12.)*.5+c*pow(1.-sat(-dot(n,v)),3.)*.55; }
    if(uScene==29){ float y=(q.y-uFloor)/h; vec3 k=mix(vec3(.25,.85,.35),mix(vec3(1.,.8,.2),vec3(1.,.25,.15),smoothstep(.5,.75,y)),smoothstep(.28,.5,y)); float seg=smoothstep(.10,.22,abs(fract(q.y*7.)-.5)*2.); return k*(.18+.95*(1.-seg*.7))*(.5+.6*sat(-n.z)); }
    vec3 rr=reflect(v,n); float win=pow(sat(dot(rr,normalize(vec3(-.5,.72,-.5)))),18.), rimL=pow(1.-sat(-dot(n,v)),3.);
    if(uScene==30){ vec3 sky=mix(vec3(.03,.14,.42),vec3(.80,.26,.07),sat(.5-q.y*.75)); return gm==1?lit(floor(mix(sky,c,.25)*6.+.5)/6.,n,.15)*1.1:lit(mix(sky,c,.25),n,.25)*1.05+vec3(1.)*win*1.3+c*rimL*.6; }
    if(uScene==31)return c*c*.10+c*rimL*.8+vec3(1.)*win*1.2+lit(c*.22,n,.3);
    if(uScene==32){ float a=fract(float(gm)*.37); return lit(mix(c*c,vec3(.75,.80,.76),.25+.4*a)*.75,n,.2)*1.15+vec3(1.)*win*.35+c*rimL*.35; }
    if(uScene==33){ if(gm==0)return lit(vec3(.075,.045,.042)*(.6+.7*fbm(q.xy*5.)),n,.1)+vec3(1.,.72,.45)*exp(-max(0.,abs(q.x)-.46)*4.5)*.20; if(gm==1)return lit(vec3(.30,.11,.08),n,.2)+vec3(1.,.8,.55)*.25; if(gm==2)return lit(vec3(.34,.10,.075)*(.8+.3*fbm(q.yy*9.)),n,.2)+vec3(1.,.8,.55)*sat(n.x)*.7; return lit(vec3(.09,.07,.065),n,.2)+vec3(1.,.78,.5)*exp(-abs(q.x)*2.2)*(.25+.5*q.z); }
    if(uScene==34){ if(gm==0)return lit(vec3(.045,.055,.04)*(.6+.7*fbm(q.xy*4.)),n,.1); if(gm==1)return lit(vec3(.12,.135,.12),n,.2); if(gm==2)return c*1.5; return lit(vec3(.42,.46,.42),n,.1)+vec3(1.)*win*1.2+c*rimL*.5; }
    return lit(c*.4,n,.3);
  }
  /* what the ray passes through: light added, and how much it hides */
  vec4 haze(vec3 q){
    float t=gT, h=uRoof-uFloor; vec3 c=uCol;
    if(uScene==1){ float y=(q.y-uFloor)/h; float w=(fb3(vec3(q.x*1.5,q.y*1.2-t*1.5,q.z*1.5+t*.2))-.5); vec2 p=vec2(q.x+w*1.0*sat(y*1.4),q.y); float f=fb3(vec3(p.x*2.1+3.,p.y*1.25-t*2.1,q.z*2.3)); float d=sat(f*2.15-y*.92-.62); d*=smoothstep(0.,.12,q.z); float hot=d*d;
      return vec4((vec3(1.,.13,.010)*d*2.1+vec3(1.,.40,.045)*hot*3.4+vec3(1.,.78,.32)*hot*hot*hot*7.),d*2.9)+vec4(vec3(1.,.5,.12)*dots(vec3(q.x*3.+w*3.,q.y*3.-t*2.6,q.z*3.),.10,.10)*26.,0.); }
    if(uScene==2){ float y=q.y-level(q.xz); return vec4(vec3(1.,.26,.04)*exp(-max(y,0.)*2.4)*.34+vec3(1.,.55,.15)*dots(vec3(q.x*2.4,q.y*2.4-t*.9+2.*sin(t*.3),q.z*2.4),.11,.14)*exp(-max(y,0.)*1.1)*22.,.05); }
    if(uScene==3||uScene==4){ float l=level(q.xz), y=l-q.y; bool ac=uScene==4;
      if(y<0.){ if(!ac)return vec4(0.); float f=fb3(vec3(q.x*1.5,q.y*1.4-t*.45,q.z*2.)); return vec4(c*sat(f*1.6-.62)*exp(y*1.1)*1.1,sat(f*1.6-.7)*.5); }
      float sh=pow(vn(vec2(q.x*2.6+q.y*.7+sin(t*.4)*.5,t*.25+q.z)),2.)*exp(-y*.8); float bub=dots(vec3(q.x*3.4+.12*sin(q.y*6.+t*2.),q.y*3.4-t*(ac?1.5:1.),q.z*3.4),ac?.17:.10,ac?.30:.10);
      if(ac){ float f=fb3(vec3(q.x*1.6+t*.12,q.y*1.6-t*.25,q.z*1.6)); return vec4(c*c*c*(.10+3.4*pow(f,3.))+vec3(.75,1.,.40)*bub*9.+c*exp(-y*10.)*1.6,1.7); }
      return vec4(c*c*(.07+.40*exp(-y*1.5))+mix(c,vec3(1.),.45)*sh*.75+vec3(.85,.97,1.)*bub*6.,.50); }
    if(uScene==6&&uVar>.5&&uVar<1.5){ vec3 p=vec3(q.x*2.7+.35*sin(q.y*1.6+t*.7),q.y*2.7+t*.85,q.z*2.7); return vec4(vec3(.85,.92,1.)*(dots(p,.17,.34)*9.+dots(p*1.7+4.,.16,.25)*5.),dots(p,.17,.34)*3.); }
    if(uScene==6&&uVar>1.5&&uVar<2.5)return vec4(vec3(1.,.50,.12)*dots(vec3(q.x*3.2+.4*sin(q.y*3.+t),q.y*3.2-t*1.1,q.z*3.2),.10,.09)*24.,0.);
    if(uScene==6&&uVar>3.5)return vec4(vec3(.8)*dots(vec3(q.x*4.-t*.6,q.y*4.-t*.5,q.z*4.),.13,.16)*exp(-(q.y-uFloor)*1.0)*7.,0.);
    if(uScene==11){ float y=(q.y-uFloor)/h; vec3 p=vec3(q.x*1.15+.3*sin(q.y*1.2+t*.3),q.y*.95-t*.55,q.z*1.3+t*.08); float w=fb3(p*1.1+4.)-.5, f=fb3(p+w*1.3), g=fb3(p+w*1.3+vec3(-.16,.22,-.12)); float d=sat((f-.34-.12*y)*2.8); float li=sat(.55+(f-g)*4.2); return vec4(mix(vec3(.07,.085,.105),vec3(.80,.86,.90),li*li)*d*1.75,d*3.0); }
    if(uScene==12){ float y=(uRoof-q.y)/h; float f=fb3(vec3(q.x*1.2-t*.12,q.y*1.7,q.z*1.4+t*.05)), g=fb3(vec3(q.x*1.2-t*.12-.18,q.y*1.7+.24,q.z*1.4+t*.05)); float d=sat((f-.20-y*1.05)*3.2+.30); float fl=pow(max(0.,sin(t*.9)*sin(t*2.3+1.)),14.)*1.6; vec3 k=mix(vec3(.045,.055,.09),vec3(.42,.48,.62),sat(.5+(f-g)*4.))+vec3(.75,.85,1.)*fl*(.4+f);
      float rn=smoothstep(.86,1.,vn(vec2(q.x*24.+q.y*2.4+floor(q.z*7.)*9.,q.y*1.3+t*5.5+floor(q.z*7.)*3.)))*step(.22,y); return vec4(k*d*3.6+vec3(.55,.72,1.)*rn*1.5,d*4.2+rn*.2); }
    if(uScene==22)return vec4(0.);
    if(uScene==24&&uVar<.5){ float ph=fract(t*.16), k=sat((ph-.16)*4.); if(ph<.16)return vec4(0.); float r=.5+k*1.4; float d=exp(-pow((abs(q.x)-r)*2.6,2.))*exp(-(q.y-uFloor-h*.17)*3.2)*(1.-k)*fb3(vec3(q.xy*3.,q.z*3.+t)); return vec4(vec3(.42,.40,.36)*d*5.,d*4.); }
    if(uScene==27)return vec4(c*(exp(-pow((abs(q.x)-.0)*1.1,2.))*.10+dots(vec3(q.x*3.,q.y*3.+(uVar<.5?-t*.6:t*.9),q.z*3.),.09,.12)*14.),0.);
    if(uScene==33){ float in_=smoothstep(.55,.0,abs(q.x)-.1*q.z)*smoothstep(uFloor+h*.95,uFloor+h*.6,q.y); return vec4(vec3(1.,.80,.52)*(in_*(.35+smoothstep(.40,.60,q.z)*5.)+dots(vec3(q.x*3.,q.y*3.-t*.4,q.z*3.),.08,.10)*7.*in_),.02+smoothstep(.45,.70,q.z)*2.); }
    if(uScene==32||uScene==30||uScene==31)return vec4(c*(.03+dots(vec3(q.x*2.8,q.y*2.8-t*.2,q.z*2.8),.07,.10)*8.),0.);
    if(uScene==0)return vec4(c*(.05+dots(vec3(q.x*2.6+.2*sin(t*.3+q.y),q.y*2.6-t*.25,q.z*2.6),.08,.12)*9.),0.);
    return vec4(0.);
  }
  float seg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*sat(dot(p-a,d)/dot(d,d))); }
  /* thin things, on planes one behind the other; w is how far back the plane is, 0 to 1 */
  vec3 film(vec2 p,float w,float n){
    float t=gT, h=uRoof-uFloor; vec3 c=uCol, o=vec3(0.);
    if(uScene==13){ for(int k=0;k<3;k++){ float K=float(k)+n*3.; float y=p.y+.30*sin(p.x*1.1+t*.5+K*2.1)+.10*sin(p.x*2.7-t*.8+K), id=floor(y*3.1+K*.37), l=abs(fract(y*3.1+K*.37)-.5)/3.1; float g=smoothstep(.45,.95,vn(vec2(p.x*.75-t*(1.1+.5*h21(vec2(id,K))),id*3.7+K*5.))); o+=c*(.0045/(l+.006))*g*(.75-.4*w); } return o*.9; }
    if(uScene==14){ float T=t*.42+n*.31, ph=fract(T), id=floor(T)+n*7.; float on=exp(-ph*4.5)*(.7+.3*sin(t*60.)); float x0=(h21(vec2(id,2.))-.5)*1.7; float y=(uRoof-p.y)/h; float x=x0; float am=1.; for(int k=0;k<4;k++){ x+=(vn(vec2(y*(2.6*am)+id*3.1,id+am))-.5)*1.3/am*sat(y*3.); am*=2.1; } float d=abs(p.x-x); float br=9.; { float yb=.35+.2*h21(vec2(id,5.)), s=h21(vec2(id,6.))>.5?1.:-1.; if(y>yb){ float xb=x0+(vn(vec2(yb*2.6+id*3.1,id+1.))-.5)*1.3+s*(y-yb)*1.5+(vn(vec2(y*9.+id,3.))-.5)*.35; br=abs(p.x-xb)*(1.+(y-yb)*3.); } }
      o+=(mix(c,vec3(1.),.6)*(.011/(d+.005))*smoothstep(.9,.0,d)+c*.045*exp(-d*3.5)+mix(c,vec3(1.),.4)*.005/(br+.005)*smoothstep(.6,.0,br))*on*1.8; o+=c*exp(-length(p-vec2(x0,uFloor+.2))*3.2)*on*.5; float id2=n*5.+2.; float cr=p.x-.55*sin(p.y*1.5+t*.35+id2)-(vn(vec2(p.y*4.+t*.8,id2))-.5)*.5; o+=c*.0030/(abs(cr)+.006)*smoothstep(.5,.0,abs(cr))*(.25+.75*vn(vec2(p.y*2.-t*1.5,id2))); return o; }
    if(uScene==15){ for(int k=0;k<2;k++){ float K=float(k)+n*2., T=t*.24+K*.37, ph=fract(T), id=floor(T)+K*11.; vec2 q=p-vec2((h21(vec2(id,1.))-.5)*2.2,(h21(vec2(id,2.))-.25)*1.3); vec3 k2=.55+.45*cos(6.28*(h21(vec2(id,3.))+vec3(0.,.33,.67))); k2=mix(k2,c,.35); if(ph<.18){ float y=mix(uFloor-p.y+q.y,0.,1.-pow(1.-ph/.18,2.)); vec2 e=q-vec2(0.,y); o+=k2*(.007/(length(e)+.01)*smoothstep(.4,.0,length(e))+.004/(abs(q.x)+.01)*step(q.y,y)*exp((q.y-y)*4.)); continue; } float s=(ph-.18)/.82, R=1.15*(1.-exp(-s*4.)); q.y+=s*s*.45; float r=length(q), a=atan(q.y,q.x), N=15., sp=(floor(a/6.2831*N)+.5)*6.2831/N, jr=R*(.72+.4*h21(vec2(sp*9.,id))); float da=abs(sin((a-sp)))*r; float tr=step(r,jr)*exp((r-jr)*4.5); float hd=length(vec2(r-jr,da)); o+=k2*(tr*.006/(da+.007)*smoothstep(.16,.0,da)+.010/(hd+.010)*smoothstep(.30,.0,hd))*pow(1.-s,1.5)*1.7+vec3(1.)*exp(-r*9.)*exp(-s*16.)*1.2; } return o*(1.-.4*w); }
    if(uScene==16){ float b=.5+.5*sin((p.x+p.y*.6)*3.2-t*1.1+w*2.); vec3 hue=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+p.x*.18+p.y*.12+t*.06+w*.3)); vec2 g=abs(fract(p*2.4+w*.5)-.5); float l=smoothstep(.045,.01,min(g.x,g.y)); o=mix(c,hue,.5)*(l*.55+.10*b)*(1.-.5*w); if(n<.5){ float a=t*.35; mat2 A=turn(a),B=turn(.62); float d=9.; for(int i=0;i<12;i++){ int m=i/4, j=i-m*4; vec3 u=vec3(j%2,j/2,0)*2.-1.; vec3 e0=m==0?vec3(-1.,u.xy):m==1?vec3(u.x,-1.,u.y):vec3(u.xy,-1.), e1=m==0?vec3(1.,u.xy):m==1?vec3(u.x,1.,u.y):vec3(u.xy,1.); e0.xz=A*e0.xz; e1.xz=A*e1.xz; e0.yz=B*e0.yz; e1.yz=B*e1.yz; d=min(d,seg(p,e0.xy*.52/(1.+e0.z*.12),e1.xy*.52/(1.+e1.z*.12))); } o+=mix(hue,vec3(1.),.35)*(.012/(d+.008))*1.1; } o*=.86+.14*sin(p.y*70.+t*4.); return o*.95; }
    if(uScene==17){ if(n>.5)return o; float x=mod(t*.42,3.4)-1.7, y=.34*sin(t*.42*2.1)-.25; float d=seg(p,vec2(-2.6,1.7),vec2(x,y)); o+=c*(.008/(d+.004)*smoothstep(.35,.0,d)+.03*exp(-d*7.))+vec3(1.)*.0020/(d+.0025)*smoothstep(.2,.0,d); vec2 q=p-vec2(x,y); for(int k=0;k<9;k++){ float K=float(k), ph=fract(t*1.4+K*.111), a=1.57+(h21(vec2(K,floor(t*1.4+K*.111)))-.5)*2.6; vec2 e=vec2(cos(a),sin(a))*ph*.9-vec2(0.,ph*ph*.9); o+=vec3(1.,.62,.3)*.006/(length(q-e)+.006)*(1.-ph); } return o; }
    if(uScene==18){ if(n>.5)return vec3(0.); vec2 q=p*vec2(.86,1.12); float R=length(q), A=atan(q.y,q.x), s=A+1.5/(R+.12)-t*.9; float dk=smoothstep(.66,.78,R)*smoothstep(1.9,.85,R); float f=fbm(vec2(s*2.,R*7.-t*.25))*.75+.45*pow(.5+.5*sin(s*3.+R*17.),3.); float dp=.6+.6*sin(A+.6); o=mix(c,vec3(1.,.94,.98),smoothstep(1.1,.7,R)*.6)*dk*f*dp*2.2+mix(c,vec3(1.),.6)*exp(-pow((R-.665)/.022,2.))*2.4+c*.010; o*=smoothstep(.61,.665,R); vec2 sq=p*7.+normalize(p)*(-3.2/(R*R+.3)); vec2 si=floor(sq); float sr=h21(si+uSeed); vec2 so=fract(sq)-.5-(h22(si+5.)-.5)*.6; o+=mix(c,vec3(1.),.7)*step(.72,sr)*smoothstep(.10,.0,length(so))*(.35+.65*sin(t*1.5+sr*60.)*sin(t+sr*20.))*smoothstep(.8,1.5,R)*1.1; float str=pow(fbm(vec2(s*1.2,log(R)*3.-t*.12)),2.)*smoothstep(4.6,1.1,R)*smoothstep(.75,1.2,R); return o+c*str*.55; }
    if(uScene==19){ float r=length(p), a=atan(p.y,p.x); float s=a*3.+n*2.+4.5*log(r+.25)+t*.55; float l=pow(.5+.5*sin(s),14.); o=c*l*(.25+.5*vn(vec2(a*4.,r*5.+t*1.5)))*smoothstep(.15,.7,r); float rg=fract(r*1.3+t*.28); o+=c*pow(rg,7.)*.35*smoothstep(4.2,.3,r)+mix(c,vec3(1.),.5)*exp(-r*r*18.)*.9; for(int k=0;k<5;k++){ float K=float(k)+n*5., ph=fract(t*.16+K*.21), R=1.8*(1.-ph*ph), A=K*2.4+ph*5.; o+=mix(c,vec3(1.),.5)*.011/(length(p-R*vec2(cos(A),sin(A)))+.012)*sat(ph*5.); } return o*(.62-.2*w); }
    if(uScene==20){ if(n>.5)return vec3(0.); float ph=fract(t*.20), R=1.7*(1.-exp(-ph*5.)); vec2 q=p-vec2(.0,-.1); float r=length(q), a=atan(q.y,q.x); float f=fbm(vec2(a*2.2+3.,r*2.6-ph*4.))+.4*vn(vec2(a*6.,ph*5.)); float ball=sat((R*.95-r+f*.55-.15)*2.2), heat=exp(-ph*3.6); vec3 fire=mix(vec3(.05,.035,.03),mix(vec3(1.,.20,.02),vec3(1.,.72,.26)*1.1,sat(f*1.7-.55+heat*.5)),sat(heat*1.7*f+heat*.3)); o=fire*ball*(.25+1.25*heat)*(.35+f)*(1.-ph*.8)*(.22+heat); o+=vec3(1.,.75,.4)*exp(-pow((r-R*1.25)*9.,2.))*heat*1.2; for(int k=0;k<10;k++){ float K=float(k), A=K*.63+h21(vec2(K,floor(t*.2)))*.5, d=R*(1.1+.6*h21(vec2(K,3.))); vec2 e=vec2(cos(A),sin(A))*d-vec2(0.,ph*ph*1.4); o+=vec3(1.,.6,.22)*.010/(length(q-e)+.010)*sat(1.2-ph*1.6); } return o; }
    if(uScene==28){ if(n>.5)return o; float f=fbm(p*1.3+vec2(t*.12,-t*.18)+fbm(p*1.9-t*.1)*1.2); f=sat((f-.22)*1.7); vec3 k=mix(vec3(.03,.0,.18),vec3(.55,.02,.42),smoothstep(0.,.35,f)); k=mix(k,vec3(1.,.36,.06),smoothstep(.35,.62,f)); k=mix(k,vec3(1.,.95,.55),smoothstep(.62,.95,f)); float iso=smoothstep(.06,.0,abs(fract(f*7.)-.5)*.5); return k*.75+iso*.05; }
    return o;
  }
  /* walk the ray. e0 is how thick the frame is, U the size of a tank unit in pixels */
  vec3 tank(vec2 p,vec2 sl,float U){
    gT=((uScene==14||uScene==15||uScene==20||uScene==22||uScene==24||uScene==29||uScene==17)?uFast*.70:uTime*1.25)+uSeed*13.;   // sudden things happen at full speed, however slowly the rest drifts
    vec3 o=vec3((p-uLab)/U,0.), dir=vec3(sl,1.), v=normalize(dir); float Z=uDepth/U, jit=(uScene>=7&&uScene<=10||uScene>=21)?.5:h21(gl_FragCoord.xy); vec3 C=vec3(0.); float Tr=1.;
    bool thin=uScene>=13&&uScene<=20&&uScene!=17||uScene==28; int N=thin?6:26; float ds=Z/float(N), zw=Z; bool wall=false; float was=0.;
    for(int i=0;i<26;i++){ if(i>=N)break; float z=(float(i)+jit*.95)*ds; vec3 q=o+dir*z;
      if(edgeOf(p+sl*z*U)<uBorder){ wall=true; zw=z; break; }
      if(thin)continue;
      float s=solid(q);
      if(s>0.){ float a=max(0.,z-ds),b=z; if(i>0)for(int k=0;k<4;k++){ float m=(a+b)*.5; if(solid(o+dir*m)>0.)b=m; else a=m; } else b=0.; q=o+dir*b; float s0=solid(q); int g=gm; const float E=.022; vec3 n=-vec3(solid(q+vec3(E,0.,0.))-s0,solid(q+vec3(0.,E,0.))-s0,solid(q+vec3(0.,0.,E))-s0); gm=g; float front=step(b,.0001); n=front>.5?vec3(0.,0.,-1.):normalize(n+vec3(0.,0.,-1e-4)); C+=Tr*skin(q,n,v,front)*mix(1.,.62,sat(b/Z)); Tr=0.; break; }
      vec4 h=haze(q); C+=Tr*h.rgb*ds; Tr*=exp(-h.a*ds); if(Tr<.02)break;
    }
    if(uScene==3||uScene==4){ float l0=level(vec2(o.x,0.)), d=abs(o.y-l0); C+=mix(uCol,vec3(1.),.65)*smoothstep(.030,.006,d)*.9;                       // the waterline on the glass
      float zz=(level(vec2(o.x,.4))-o.y)/(sl.y+1e-4*sign(sl.y)); if(zz>0.&&zz<zw&&abs(sl.y)>.002){ vec2 a=o.xz+dir.xz*zz; float r=pow(.5+.5*sin(a.x*7.+a.y*9.+gT*2.)*sin(a.x*4.-a.y*11.-gT*1.6),3.); C+=mix(uCol,vec3(1.),.4)*(.10+.55*r)*(o.y>l0?1.:.55); } }   // its surface, running back
    if(Tr>.02){ vec3 q=o+dir*zw; float hgt=sat((q.y-uFloor)/(uRoof-uFloor)); vec3 w=vec3(.012,.015,.016)*(.5+.9*fbm(q.xy*2.6+q.z*2.))*(wall?1.7:1.)+uCol*(wall?.030:.014)*(1.+uLive);
      if(uScene==1||uScene==2)w+=vec3(1.,.24,.03)*exp(-hgt*2.6)*(wall?.34:.14); if(uScene==3||uScene==4){ float y=level(q.xz)-q.y; if(y>0.){ vec2 c=q.xy*3.1+vec2(sin(q.y*3.+gT*.8),cos(q.x*3.-gT*.7))*.5; w+=uCol*pow(1.-abs(sin(c.x)*cos(c.y)),7.)*.34*exp(-y*.5); } }
      C+=Tr*w; }
    if(uScene>=13&&uScene<=20||uScene==28)for(int k=0;k<3;k++){ float w=(float(k)*.36+.12); if(w*Z>zw)break; C+=film(o.xy+sl*w*Z,w,float(k)); }
    return max(C,0.)*.92;
  }`;
