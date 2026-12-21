import {scan,rail,advance,read} from './simulation/living-dom.mjs';
import {pageProfiles} from './simulation/materials.mjs';

const profiles = pageProfiles();
function component({el,kind,rect:r},box,cover) {
  const css = getComputedStyle(el);
  const vertical = el.getAttribute('aria-orientation') === 'vertical' ||
    css.writingMode.startsWith('vertical') || (kind==='scrollbar' && r.height>r.width);
  const reverse = (css.direction==='rtl') !== (vertical && el.getAttribute('role')==='slider');
  const native = el.matches('input[type=range]');
  const min = Number(native ? el.min||0 : el.getAttribute('aria-valuemin')??0);
  const max = Number(native ? el.max||100 : el.getAttribute('aria-valuemax')??100);
  const value = Number(native ? el.value : el.getAttribute('aria-valuenow')??(min+max)/2);
  const s = rail(min,max,native ? Number(el.step||1) : 0,value);
  const track = kind==='slider'||kind==='scrollbar';
  const face = document.createElement('span');
  face.dataset.part = kind;
  face.style.cssText = 'position:absolute;box-sizing:border-box;cursor:pointer;';
  Object.assign(face.style,{left:r.left-box.left+'px',top:r.top-box.top+'px',width:r.width+'px',height:r.height+'px'});
  cover.append(face);
  let on = el.checked || el.getAttribute('aria-checked')==='true', depth=0, speed=0;
  const size = Math.min(16,r.width,r.height), length = (vertical?r.height:r.width)-size;
  const axis = (vertical?Math.PI/2:0)+(reverse?Math.PI:0);
  let thumb;
  if (track || kind==='switch') {
    face.style.background='#252d29';
    face.style.borderRadius='12px';
    thumb = document.createElement('i');
    thumb.style.cssText='position:absolute;border-radius:50%;background:#e4fac1;box-shadow:0 1px 4px #0008;';
    thumb.style.width=thumb.style.height=size+'px';
    face.append(thumb);
  }
  function hit(direction) {
    if (track) s.v += direction*430*(reverse?-1:1);
    if (kind==='switch') on=!on;
    speed=110;
  }
  face.onpointerdown = e=>{
    e.stopPropagation();
    const bounds=face.getBoundingClientRect();
    hit((vertical?e.clientY-bounds.top-bounds.height/2:e.clientX-bounds.left-bounds.width/2)>0?1:-1);
  };
  const dx=r.left+r.width/2-box.left-box.width/2;
  const dy=r.top+r.height/2-box.top-box.height/2;
  function step(angle,drag,dt,ax,ay,omega,alpha) {
    if (track) {
      // Project panel acceleration at the rail centre into screen space.
      const x=dx*Math.cos(angle)-dy*Math.sin(angle);
      const y=dx*Math.sin(angle)+dy*Math.cos(angle);
      advance(s,angle+axis,drag,dt,length,ax-alpha*y-omega**2*x,ay+alpha*x-omega**2*y);
    }
    speed+=(-420*depth-18*speed)*dt;
    depth+=speed*dt;
  }
  function paint() {
    if (track) {
      const value=read(s);
      const ratio=s.span?(value-min)/s.span:0;
      if(face.dataset.value===String(value)) return;
      face.dataset.value=value;
      face.style.background='linear-gradient('+(vertical?(reverse?'to top':'to bottom'):(reverse?'to left':'to right'))+', #87ac64 '+(100*ratio)+'%, #46504b 0)';
      thumb.style[vertical?'top':'left']=(reverse?1-ratio:ratio)*length+'px';
      thumb.style[vertical?'left':'top']='calc(50% - '+size/2+'px)';
    } else if (kind==='switch') {
      face.dataset.on=on;
      face.style.background=on?'#709742':'#56605f';
      thumb.style.left=(on?r.width-size:0)+'px';
      thumb.style.top=(r.height-size)/2+'px';
      thumb.style.background=on?'#e4fac1':'#9aa29e';
    } else {
      face.style.background='rgba(180,245,108,'+Math.max(0,depth*.18)+')';
      el.style.translate='0 '+depth+'px';
    }
  }
  return {step,paint,hit};
}

export function mount(root) {
  const {Engine,Bodies,Body,Composite,Constraint}=window.Matter;
  const engine=Engine.create(), saved=[], units=[];
  const demo=root.hasAttribute('data-demo');
  const nodes=scan(demo ? document.body : root);
  // Only the fixture opts its landmarks into motion. Keep navigation usable.
  if(demo) for(const {el,kind,rect,pinned} of nodes) {
    if(pinned || !['header','footer'].includes(kind) || el.parentElement!==document.body) continue;
    const style=el.getAttribute('style');
    saved.push(()=>style===null?el.removeAttribute('style'):el.setAttribute('style',style));
    const body=Bodies.rectangle(rect.left+rect.width/2,rect.top+rect.height/2,rect.width,rect.height,
      {frictionAir:.04,collisionFilter:{mask:0}});
    const pin=Constraint.create({pointA:{...body.position},bodyB:body,length:0,stiffness:1});
    Composite.add(engine.world,[body,pin]);
    units.push({panel:el,body,controls:[],target:0,ax:0,ay:0,kind});
  }
  for (const panel of root.querySelectorAll('[data-machine]')) {
    const box=panel.getBoundingClientRect();
    const parts=nodes.filter(n=>panel.contains(n.el) && ['button','switch','slider','scrollbar'].includes(n.kind));
    if (!parts.length) continue;
    const cover=document.createElement('div');
    cover.dataset.havocIgnore='';
    cover.style.cssText='position:absolute;inset:0;cursor:grab;touch-action:none;z-index:2';
    cover.style.left=-panel.clientLeft+'px';
    cover.style.top=-panel.clientTop+'px';
    const children=[...panel.children].map(el=>[el,el.inert]);
    const styles=[panel,...parts.map(n=>n.el)].map(el=>[el,el.getAttribute('style')]);
    saved.push(()=>{
      cover.remove();
      for(const [el,inert] of children) el.inert=inert;
      for(const [el,style] of styles) style===null?el.removeAttribute('style'):el.setAttribute('style',style);
    });
    panel.style.position='relative';
    panel.style.overflow='visible';
    panel.style.transformOrigin='center';
    for(const [el] of children) el.inert=true;
    const controls=parts.map(n=>component(n,box,cover));
    panel.append(cover);
    const x=box.left+box.width/2,y=box.top+box.height/2;
    const material=profiles[panel.dataset.havocMaterial]||profiles.metal;
    const body=Bodies.rectangle(x,y,box.width,box.height,{density:material.density*.001,frictionAir:.045,collisionFilter:{mask:0}});
    const pin=Constraint.create({pointA:{x,y},bodyB:body,length:0,stiffness:1});
    Composite.add(engine.world,[body,pin]);
    const unit={panel,body,controls,target:0,ax:0,ay:0};
    units.push(unit);
    cover.onpointerdown=e=>{
      cover.setPointerCapture(e.pointerId);
      const start=e.clientY, initial=unit.target, sign=e.clientX<panel.getBoundingClientRect().left+box.width/2?-1:1;
      cover.onpointermove=ev=>unit.target=Math.max(-1,Math.min(1,initial+sign*(ev.clientY-start)/120));
    };
    cover.onlostpointercapture=()=>cover.onpointermove=null;
  }
  const abort=new AbortController(), opts={signal:abort.signal};
  const tilt=root.querySelector('[data-tilt]'), friction=root.querySelector('[data-friction]');
  function aim() {
    for(const u of units) if(!u.kind) u.target=Number(tilt.value)*Math.PI/180;
    root.querySelector('[data-angle]').textContent=tilt.value+'°';
  }
  tilt.addEventListener('input',aim,opts);
  aim();
  for (const u of units.filter(u=>u.kind)) {
    root.querySelector('[data-rock='+u.kind+']')?.addEventListener('click',()=>{
      Body.setAngularVelocity(u.body,u.kind==='header' ? .075 : -.075);
    },opts);
  }
  root.querySelector('[data-jolt]').addEventListener('click',()=>{
    for (const u of units) {
      Body.setAngularVelocity(u.body,u.kind ? .05 : (u.target>0?-.16:.16));
      u.ax=u.target>0?9000:-9000;
      u.ay=-3000;
      u.controls.forEach(c=>c.hit(0));
    }
  },opts);
  let last=performance.now(),carry=0,frame;
  function tick(now) {
    carry+=Math.min(80,now-last);
    last=now;
    while(carry>=1000/60) {
      for(const {body,target} of units)
        body.torque=body.inertia*((target-body.angle)*.055-body.angularVelocity*.29)/(1000/60)**2;
      Engine.update(engine,1000/60);
      for(const u of units) {
        const omega=u.body.angularVelocity*60;
        const alpha=(omega-(u.omega||0))*60;
        for(const c of u.controls) c.step(u.body.angle,+friction.value/100,1/60,u.ax,u.ay,omega,alpha);
        u.omega=omega;
        u.ax=u.ay=0;
      }
      carry-=1000/60;
    }
    for(const u of units) {
      u.panel.style.transform='rotate('+u.body.angle+'rad)';
      u.controls.forEach(c=>c.paint());
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>{cancelAnimationFrame(frame);abort.abort();saved.forEach(fn=>fn());Composite.clear(engine.world,false);Engine.clear(engine)};
}

const root=document.querySelector('[data-living]');
if(root) {
  const bar=root.querySelector('[data-rig]');
  const toggle=document.querySelector('[data-living-toggle]');
  const lab=root.hasAttribute('data-demo');
  let dispose, timer;
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
    dispose?.();
    dispose=null;
    bar.hidden=true;
    toggle.textContent='Living DOM';
  }
  function start() {
    stop();
    bar.hidden=false;
    toggle.textContent='Restore page';
    dispose=mount(root);
    observer.observe(root,{subtree:true,childList:true});
  }
  toggle.onclick=()=>{
    if(dispose) return stop();
    if(document.querySelector('#elements-host')) return;
    start();
    bar.scrollIntoView({block:'start'});
  };
  bar.querySelector('[data-reset]').onclick=()=>{
    for(const el of bar.querySelectorAll('input')) el.value=el.defaultValue;
    start();
  };
  window.addEventListener('keydown',e=>{if(e.key==='Escape') stop()});
  document.querySelector('#launch')?.addEventListener('click',stop,true);
  window.addEventListener('resize',()=>{
    if(dispose) {clearTimeout(timer);timer=setTimeout(start,120)}
  });
  const observer=new MutationObserver(records=>{
    if(dispose && records.some(r=>r.target.closest?.('[data-machine]') &&
      [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1 && !n.hasAttribute('data-havoc-ignore')))) {
      clearTimeout(timer);
      timer=setTimeout(start,50);
    }
  });
  if(lab) start();
}
