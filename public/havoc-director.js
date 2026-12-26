/* Living World: each part of the page acts on its own words, in the shared Elements world.
   (2026-12-22, user: make it really come alive.) It used to add a pinch of material near a matching word now and then,
   which after a minute and a half was a few specks on the whole page. Now every card that mentions something does that
   thing where you can see it, and keeps it up to a cap so it never floods the page:
     water  — fills its card up to a little over a third, so a pond forms (and life turns up in it)
     snow   — snows gently onto its card
     plant  — grows vines up from its bottom corners
     fire   — smoulders: smoke wisps off the top, now and then a small flare
     stone  — sheds the odd pebble off its top edge
   "Snow only" (ambient) keeps just the snow. Content is data, never instructions. */
(function(root){
'use strict';
const names={snow:'SNOW',stone:'STONE',water:'WATER',plant:'PLANT',fire:'FIRE'};
const doing={water:'filling',snow:'snowing',plant:'growing',fire:'smouldering',stone:'crumbling'};
function start(world,{mode='ambient',intensity=.35}={}){
let entries=[],timer,last=0,cursor=0,budget=0,stopped=false,generation=0;const pop={},busy=new Set();
const labelOf=el=>{const h=el.querySelector?.('h1,h2,h3,h4,figcaption');return (h?.textContent||'').trim().slice(0,40);};
const bounds=el=>world.sceneRect?.(el)??el.getBoundingClientRect();
const refresh=()=>{const seen=new Map();entries=[];for(const e of root.HavocContext.scan()){if(!['alt','text'].includes(e.source))continue;const anchor=e.element.closest('article,figure,section')||e.element;let keys=seen.get(anchor);if(!keys)seen.set(anchor,keys=new Set());for(const c of e.concepts){if(!names[c.concept]||keys.has(c.concept))continue;keys.add(c.concept);entries.push({element:anchor,concept:c.concept,confidence:c.confidence||.5,label:labelOf(anchor),active:false});}}entries=entries.slice(0,40);for(const e of entries)bounds(e.element);};
const CELL=()=>world.CELL||4;
const area=r=>Math.max(1,(r.width*(r.bottom-r.top))/(CELL()**2*(r.sx??1)*(r.sy??1)));
const clampX=x=>Math.max(3,Math.min(innerWidth-3,x)),clampY=y=>Math.max(3,Math.min(innerHeight-3,y));
const spawn=(x,y,id,rad,chance,lo,hi)=>{world.spawn(clampX(x),clampY(y),id,rad,chance,lo,hi);budget++;};
async function act(e){
  const r=bounds(e.element),name=names[e.concept],id=world.M?.[name];
  if(id===undefined||!e.element.isConnected||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth){e.active=false;return;}
  if(mode==='ambient'&&name!=='SNOW')return;
  const g=generation,rect={left:r.left,top:Math.max(0,r.top-24),right:r.right,bottom:r.bottom};
  const n=await world.count(rect,id);if(stopped||world.options?.paused||g!==generation||!world.active||!Number.isFinite(n))return;
  pop[name]=n;const k=intensity*Math.min(1,.4+e.confidence),rnd=Math.random;
  const cap={WATER:.38,SNOW:.1,PLANT:.06,FIRE:.004,STONE:.012}[name]*area(r)*Math.max(.25,intensity/.6);
  if(n>=cap){e.active=n>0;return;}
  // water that got out over a rim isn't in the card's count: keep the whole screen in check too, so it never floods the page
  if(name==='WATER'){const all=await world.count({left:0,top:0,right:innerWidth,bottom:innerHeight},id);if(stopped||world.options?.paused||g!==generation||!Number.isFinite(all)||all>=cap*1.3){e.active=n>0;return;}}
  e.active=true;
  // poured in just above its own surface, from the bottom up: dropped from high in the card it pooled on the letters first
  if(name==='WATER'){const level=n/Math.max(1,r.width/(CELL()*(r.sx??1)))*CELL();spawn(r.left+r.width*(.2+rnd()*.6),r.bottom-(10+level)*(r.sy??1),id,4,1,5,12);}
  else if(name==='SNOW'){for(let q=0;q<3;q++)if(rnd()<.4+k)spawn(r.left+rnd()*r.width,r.top-14,id,0,1,5,12);}
  else if(name==='PLANT'){if(rnd()<.5*k+.15){const left=rnd()<.5;spawn((left?r.left+6:r.right-6)+(rnd()-.5)*10,r.bottom-6-rnd()*(r.bottom-r.top)*.5,id,1,.7,50,80);}}
  else if(name==='FIRE'){
    const smoke=world.M?.SMOKE;if(smoke!==undefined&&rnd()<.7)spawn(r.left+r.width*(.15+rnd()*.7),r.top-8,smoke,2,.5,50,90);
    // embers drift up off its top edge, and now and then it flares: sparks, not fire, so the card doesn't burn
    if(world.sparks){if(rnd()<.8)world.sparks(r.left+r.width*(.15+rnd()*.7),r.top-2,4+(rnd()*4|0),r.width*.35);if(rnd()<.08*k)world.sparks(r.left+r.width*(.3+rnd()*.4),r.top-2,30,r.width*.25);budget++;}   // a flare, held clear of the card so it doesn't catch
  }
  else if(name==='STONE'){if(rnd()<.15*k)spawn(r.left+r.width*(.1+rnd()*.8),r.top-10,id,0,1,5,12);}
}
async function tick(){if(stopped||!world.active){stop();return}if(mode==='off'||world.options?.paused||intensity<=0)return;
if(Date.now()-last>5000){refresh();last=Date.now();}
if(!entries.length)return;
// up to eight cards a tick, each at most one request at a time
const jobs=[];for(let q=0;q<Math.min(8,entries.length);q++){const e=entries[cursor++%entries.length];if(busy.has(e))continue;busy.add(e);jobs.push(act(e).catch(err=>console.warn('Havoc director count failed',err)).finally(()=>busy.delete(e)));}
await Promise.all(jobs);}
function stop(){stopped=true;generation++;clearInterval(timer);}
refresh();last=Date.now();timer=setInterval(tick,300);
return {stop,refresh,setMode(v){if(['off','ambient','living'].includes(v)){mode=v;generation++;for(const e of entries)e.active=false;}},setIntensity(v){intensity=Math.max(0,Math.min(1,Number(v)||0));generation++;},
  get state(){return {mode,intensity,emitters:entries.length,budget,population:{...pop},awake:entries.filter(e=>e.active).map(e=>({label:e.label,concept:e.concept,doing:doing[e.concept]}))};}};
}
root.HavocDirector=Object.freeze({start});
})(globalThis);
