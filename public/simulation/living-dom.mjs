const rules = [
  ['slider','input[type=range],[role=slider]'],
  ['scrollbar','[role=scrollbar]'],
  ['switch','input[type=checkbox],[role=switch],[role=checkbox]'],
  ['button','button,[role=button],input[type=button],input[type=submit]'],
  ['header','header,[role=banner],.masthead,.navbar'],
  ['footer','footer,[role=contentinfo],.footer'],
  ['nav','nav,[role=navigation]'],
  ['sidebar','aside,[role=complementary],.sidebar'],
  ['card','article,.card,[role=listitem]'],
  ['panel','fieldset,section,[role=group],.panel']
];
const ids = new WeakMap();
let serial = 0;
export function scan(root) {
  const found = new Map();
  for (const el of [root,...root.querySelectorAll('*')]) {
    if (el.closest('[data-havoc-ignore],[hidden]')) continue;
    const r = el.getBoundingClientRect(), css = getComputedStyle(el);
    if (!r.width || !r.height || css.visibility !== 'visible' || +css.opacity === 0) continue;
    let kind = rules.find(([,selector]) => el.matches(selector))?.[0];
    if (!kind && el.localName === 'div') {
      const wide = r.width > innerWidth*.75 && r.height < innerHeight*.22;
      if (wide && r.top >= 0 && r.top < 40) kind = 'header';
      else if (wide && Math.abs(innerHeight-r.bottom)<16) kind = 'footer';
      else if (r.height > innerHeight*.6 && r.width < innerWidth*.3 && r.left < 32) kind = 'sidebar';
      else if (el.parentElement?.children.length >= 3 && parseFloat(css.borderRadius) &&
               getComputedStyle(el.parentElement).display === 'grid') kind = 'card';
    }
    if (!kind) continue;
    if (!ids.has(el)) ids.set(el,++serial);
    let p = el.parentElement;
    while (p && !found.has(p)) p = p.parentElement;
    found.set(el,{el,kind,id:ids.get(el),parent:found.get(p)?.id,rect:r,
      pinned:['sticky','fixed'].includes(css.position)});
  }
  return [...found.values()];
}

const clamp = x => Math.max(0,Math.min(1,x));
export function rail(min,max,step,value) {
  const span = Math.max(0,max-min);
  return {min,span,step,x:span ? clamp((value-min)/span) : 0,v:0};
}
export function read(s) {
  const distance = s.x*s.span;
  const n = s.step > 0 ? Math.min(Math.floor(s.span/s.step+1e-9),Math.round(distance/s.step))*s.step : distance;
  return +(s.min+n).toFixed(8);
}
// Screen coordinates have positive Y down. Keep continuous position between detents.
export function advance(s,angle,friction,dt,length,ax=0,ay=0) {
  if (!s.span) return;
  const along = (980-ay)*Math.sin(angle)-ax*Math.cos(angle);
  const v = s.v+along*dt;
  s.v = Math.sign(v)*Math.max(0,Math.abs(v)-980*friction*dt)*Math.exp(-2*dt);
  s.x += dt*s.v/Math.max(1,length);
  if (s.x < 0 || s.x > 1) {
    s.x = clamp(s.x);
    s.v = Math.abs(s.v)>45 ? -s.v*.24 : 0;
  }
}
