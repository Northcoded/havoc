/* Population-limited contextual emitters in the shared Elements world. */
(function(root){
'use strict';
const names={snow:'SNOW',stone:'STONE',water:'WATER',plant:'PLANT',fire:'FIRE'};
function start(world,{mode='ambient',intensity=.35}={}){
let entries=[],timer,last=0,cursor=0,budget=0,stopped=false,pending=false,pop={},generation=0;
const refresh=()=>{const seen=new Map();entries=[];for(const e of root.HavocContext.scan()){if(!['alt','text'].includes(e.source))continue;const anchor=e.element.closest('article,figure,section')||e.element;let keys=seen.get(anchor);if(!keys)seen.set(anchor,keys=new Set());for(const c of e.concepts){if(!names[c.concept]||keys.has(c.concept))continue;keys.add(c.concept);entries.push({element:anchor,concept:c.concept,confidence:c.confidence||.5});}}entries=entries.slice(0,40);};
async function tick(){if(stopped||!world.active){stop();return}if(mode==='off'||world.options?.paused||pending||intensity<=0)return;
if(Date.now()-last>5000){refresh();last=Date.now();}
if(!entries.length)return;
const e=entries[cursor++%entries.length],r=e.element.getBoundingClientRect(),name=names[e.concept];
if(!e.element.isConnected||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth||mode==='ambient'&&name!=='SNOW')return;
if(Math.random()>intensity*e.confidence*(name==='FIRE'?.06:name==='SNOW'?.45:1))return;
const id=world.M[name],g=generation;pending=true;
try{const n=await world.count({left:0,top:0,right:innerWidth,bottom:innerHeight},id);if(stopped||g!==generation||!world.active||!Number.isFinite(n))return;pop[name]=n;const cap=Math.max(1,Math.floor(innerWidth*innerHeight/(world.CELL||4)**2*(({FIRE:.00015,SNOW:.003,WATER:.005,STONE:.002,PLANT:.003})[name]||.003)*intensity));if(n>=cap)return;
const x=Math.max(3,Math.min(innerWidth-3,r.left+r.width*(name==='WATER'?.5:.2+Math.random()*.6))),y=Math.max(3,Math.min(innerHeight-3,name==='FIRE'||name==='WATER'?r.bottom+4:r.top-8));world.spawn(x,y,id,name==='WATER'?0:1,name==='WATER'?1:.25,5,12);budget++;
}catch(e){console.warn('Havoc director count failed',e)}finally{pending=false;}}
function stop(){stopped=true;generation++;clearInterval(timer);}
refresh();last=Date.now();timer=setInterval(tick,650);
return {stop,refresh,setMode(v){if(['off','ambient','living'].includes(v)){mode=v;generation++;}},setIntensity(v){intensity=Math.max(0,Math.min(1,Number(v)||0));generation++;},get state(){return {mode,intensity,emitters:entries.length,budget,population:{...pop}};}};
}
root.HavocDirector=Object.freeze({start});
})(globalThis);
