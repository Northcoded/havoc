/* Automatic bounded contextual emitters for the shared Elements world. */
(function(root){
'use strict';
function start(world,{mode='ambient',intensity=.35}={}){
let entries=[],timer=null,last=0,cursor=0,budget=0,stopped=false;
const refresh=()=>{entries=root.HavocContext.scan().filter(e=>e.source==='alt'||e.source==='text').flatMap(e=>e.concepts.map(c=>({element:e.element,concept:c.concept}))).slice(0,40);cursor=0;};
function tick(){if(stopped||!world.active){stop();return}if(mode==='off'||world.options?.paused)return;
if(Date.now()-last>5000){refresh();last=Date.now();}
if(!entries.length||budget>=180)return;
const e=entries[cursor++%entries.length],r=e.element.getBoundingClientRect();
if(!e.element.isConnected||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)return;
const name={snow:'SNOW',stone:'STONE',water:'WATER',plant:'PLANT',fire:'FIRE'}[e.concept];
if(!name||mode==='ambient'&&name!=='SNOW')return;
const x=Math.max(3,Math.min(innerWidth-3,r.left+r.width*(.15+Math.random()*.7))),y=Math.max(3,Math.min(innerHeight-3,r.top-8));
if(Math.random()>intensity)return;
world.spawn(x,y,world.M[name],1,.35,10,25);budget++;
}
function stop(){stopped=true;clearInterval(timer);}
refresh();last=Date.now();timer=setInterval(tick,350);
return {stop,refresh,setMode(v){if(['off','ambient','living'].includes(v))mode=v;},setIntensity(v){intensity=Math.max(0,Math.min(1,Number(v)||0));},get state(){return {mode,intensity,emitters:entries.length,budget};}};
}
root.HavocDirector=Object.freeze({start});
})(globalThis);
