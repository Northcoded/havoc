import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Matter from '../public/vendor/matter.min.js';
import '../public/vendor/glyph-physics.js';

const source=readFileSync(new URL('../public/vendor/elements-core.js',import.meta.url),'utf8');
const WATER=2;
// pieces: {x,y,w,h,material,structure,anchor} in cells
function scene(W,H,pieces,seed=17) {
  const N=W*H,bytes=()=>new Uint8Array(N);
  const grid=bytes(),owner=bytes(),layer=bytes();
  pieces.forEach((p,k)=>{
    for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){const i=y*W+x;grid[i]=14;owner[i]=k+1;layer[i]=1;}
  });
  let receive,result;
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const engine=new Function('globalThis','Math',source+';return ENGINE')({Matter},math);
  engine({on:f=>receive=f,post:m=>{assert.notEqual(m.t,'error',JSON.stringify(m));result=m;}});
  receive({t:'opt',key:'lights',value:false});
  receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf:owner.slice(),colR:bytes(),colG:bytes(),colB:bytes(),
    els:pieces.map(p=>({children:[],isBox:true,material:p.material,structure:p.structure,anchor:p.anchor})),
    boxCol:Array(pieces.length+1).fill([0,0,0]),bodyBg:[0,0,0],materialAware:true,rigid:true});
  const frame=(...input)=>{
    const rgba=()=>new ArrayBuffer(N*4);
    receive({t:'frame',gen:1,view:{top:0,viewH:H},input,bufs:{buf:rgba(),lbuf:rgba(),ov:rgba(),heat:rgba(),solid:new ArrayBuffer(N)}});
    assert.equal(result.t,'frame');
    return result;
  };
  return {grid,frame,run(n){for(let i=0;i<n;i++)frame();},stats(){receive({t:'stats'});return result.data;}};
}

test('a pushed domino knocks down the whole row',()=>{
  const row=Array.from({length:7},(_,k)=>({x:90+45*k,y:124,w:15,h:76,material:'wood'}));
  const {frame,run,stats}=scene(500,200,row);
  frame(...row.slice(1).map(p=>['dropAt',p.x+7,160,0,0]));
  run(30);
  assert.ok(stats().bodies.every(b=>Math.abs(b.angle)<.02),'the row stands until it is pushed');
  frame(['dropAt',97,160,2,0,.04]);
  run(300);
  const angles=stats().bodies.map(b=>Math.abs(b.angle));
  assert.equal(angles.length,7);
  assert.ok(angles.every(a=>a>.8),angles.map(a=>a.toFixed(2)).join(' '));
});

test('a beam falls to the floor once its only post is removed',()=>{
  const {frame,run,stats}=scene(200,120,[
    {x:30,y:20,w:140,h:12,material:'wood',structure:'beam'},
    {x:90,y:32,w:20,h:70,material:'wood',structure:'beam',anchor:true}]);
  run(30);
  assert.equal(stats().bodies.length,0);
  frame(['removeSupport',100,60]);
  run(120);
  const {bodies}=stats();
  assert.ok(bodies.length>=1);
  assert.ok(bodies.every(b=>b.y>100),JSON.stringify(bodies.map(b=>b.y)));
});

test('uneven heat breaks glass, even warmth does not',()=>{
  const pane=[{x:20,y:20,w:100,h:60,material:'glass'}];
  const warm=scene(140,110,pane);
  for(let y=10;y<100;y+=8)for(let x=10;x<130;x+=8)warm.frame(['heat',x,y,90,2]);
  warm.run(120);
  assert.equal(warm.stats().bodies.length,0);
  const hot=scene(140,110,pane);
  hot.frame(['heat',70,50,1100,3]);
  hot.run(120);
  assert.ok(hot.stats().bodies.length>=4);
  assert.ok(hot.stats().bodies.every(b=>b.material==='glass'));
});

test('a heap of water wider than the old search settles flat without losing any',()=>{
  const W=400,H=120,{grid,run,stats}=scene(W,H,[{x:0,y:0,w:1,h:1,material:'wood'}]);
  // a dry, sealed pool with one side 40 cells higher than the other
  for(let x=2;x<W-2;x++)for(let y=x<W/2?40:80;y<H;y++)grid[y*W+x]=WATER;
  const before=stats().counts[WATER];
  run(400);
  const tops=[];
  for(let x=4;x<W-4;x++){let y=0;while(y<H&&grid[y*W+x]!==WATER)y++;tops.push(y);}
  assert.ok(Math.max(...tops)-Math.min(...tops)<=3,Math.min(...tops)+'…'+Math.max(...tops));
  assert.ok(stats().counts[WATER]>before*.98);   // an open pool may evaporate a little
});

for(const seed of [17,113,207])test('a steel block comes to rest on splintered timber without crumpling, seed '+seed,()=>{
  const timber=[0,1,2,3,4].map(k=>({x:170+35*k,y:176,w:25,h:11,material:'wood'}));
  const {frame,run,stats}=scene(500,190,[{x:190,y:19,w:120,h:34,material:'metal'},...timber],seed);
  frame(['labBounds',0,0,499,189],...timber.map(p=>['dropAt',p.x+10,p.y+5,0,0]));
  run(25);
  frame(['dropAt',250,30,0,0]);
  run(400);
  const steel=()=>stats().bodies.find(b=>b.material==='metal');
  // How long it teeters on the splinters depends on how they break; it has to come to rest within 20 seconds.
  let a,b=steel();
  for(let second=0;second<14;second++){
    a=b;run(60);b=steel();
    if(Math.hypot(a.x-b.x,a.y-b.y)<.5 && Math.abs(a.angle-b.angle)<.01)break;
  }
  assert.ok(a.y>140,'it landed');
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<2 && Math.abs(a.angle-b.angle)<.05,JSON.stringify([a,b]));
  assert.ok((b.strain||0)<.1);
});

test('a load breaks the glass under it once its post is gone',()=>{
  const {frame,run,stats}=scene(500,190,[{x:60,y:108,w:380,h:6,material:'glass'},{x:230,y:57,w:40,h:51,material:'wood'},
    {x:120,y:46,w:260,h:11,material:'wood'},{x:220,y:13,w:60,h:33,material:'metal'}]);
  frame(['dropAt',250,50,0,0],['dropAt',250,30,0,0],['dropAt',250,80,0,0]);
  run(120);
  assert.equal(stats().bodies.length,3,'the stack stands');
  frame(['removeSupport',250,80]);
  run(90);
  assert.ok(stats().bodies.filter(b=>b.material==='glass').length>=4);
});

const bridge=[{x:40,y:40,w:320,h:19,material:'wood',structure:'bridge'},
  ...[70,185,300].map(x=>({x,y:59,w:30,h:101,material:'wood',structure:'bridge',anchor:true}))];
test('a bridge holds on three posts, then cracks and falls without the middle one',()=>{
  const {frame,run,stats}=scene(400,160,bridge);
  run(200);
  const deck=()=>stats().structures[0];
  assert.equal(deck().lost,0,'three posts carry it');
  frame(['clearAt',200,110,18]);
  run(60);
  assert.ok(deck().lost>0 && stats().bodies.length===0,'it cracks first');
  run(400);
  assert.ok(stats().bodies.length>=2);
  assert.ok(stats().bodies.some(b=>b.y>90));
});

test('a heavy load breaks a bridge that could carry itself',()=>{
  const {frame,run,stats}=scene(400,160,[...bridge,{x:105,y:5,w:70,h:34,material:'metal'}]);
  frame(['dropAt',140,20,0,0]);
  run(500);
  assert.ok(stats().structures[0].lost>1000);
});

test('loose ice falls in one piece, ice on the page stays',()=>{
  const W=120,H=100,{grid,run,stats}=scene(W,H,[{x:80,y:20,w:30,h:6,material:'wood'}]);
  for(let y=20;y<30;y++)for(let x=20;x<30;x++)grid[y*W+x]=3;
  for(let y=26;y<32;y++)grid[y*W+90]=3;
  run(150);
  assert.equal(stats().counts[3],106);
  for(let y=90;y<100;y++)assert.equal(grid[y*W+25],3);
  assert.equal(grid[31*W+90],3);
});

test('water thrown onto floating timber runs back into the pool',()=>{
  const W=200,H=120,{grid,frame,run,stats}=scene(W,H,[{x:80,y:30,w:50,h:10,material:'wood'}]);
  frame(['labBounds',0,0,W-1,H-1],['fillBasin',2,60,W-3,H-3]);
  const water=stats().counts[WATER];
  frame(['dropAt',100,35,0,0]);
  run(500);
  const [b]=stats().bodies;
  assert.ok(b.y<75,'it floats');
  for(let x=Math.round(b.x)-20;x<=b.x+20;x++)assert.notEqual(grid[(Math.round(b.y)-7)*W+x],WATER);
  assert.equal(stats().counts[WATER],water);
});

const PAGE=14,EMBER=10;
function photo(material='paper'){
  const s=scene(200,140,[{x:30,y:20,w:140,h:100,material}]);
  for(let k=0;k<40;k++)s.frame(['paint',100,70,100,70,4,5]);
  return s;
}
test('fire eats a picture from a glowing edge and leaves the rest untouched',()=>{
  const {grid,frame,run,stats}=photo();
  const left=()=>stats().counts[PAGE];
  const start=left();
  run(150);
  const early=left();
  assert.ok(early<start-60,'it spreads');
  assert.ok(early>start*.8,'it creeps');
  assert.ok(stats().counts[EMBER]>20,'the edge glows');
  const {textureDamage,textureScorch}=frame();
  // charred next to the hole, browned further out, clean at the corners
  const life=new Map();for(let k=0;k<textureScorch.length;k+=2)life.set(textureScorch[k],textureScorch[k+1]);
  assert.ok([...life.values()].some(v=>v>150) && [...life.values()].some(v=>v<70));
  for(const [x,y] of [[32,22],[167,22],[32,117],[167,117]])assert.equal(textureDamage[y*200+x],0);
  run(400);
  assert.ok(left()<early-400,'it keeps going by itself');
  assert.equal(grid[70*200+100]===PAGE,false);
});

test('water puts the fire out',()=>{
  const {grid,run,stats}=photo();
  run(60);
  // keep pouring: water runs down out of the hole while the top edge climbs
  for(let k=0;k<60;k++){for(let i=0;i<grid.length;i++)if(grid[i]===0)grid[i]=WATER;run(2);}
  const before=stats().counts[PAGE];
  run(200);
  assert.ok((stats().counts[EMBER]||0)<5);
  assert.ok(before-stats().counts[PAGE]<30);
});

test('metal does not burn',()=>{
  const {run,stats}=photo('metal');
  const before=stats().counts[PAGE];
  run(200);
  assert.equal(stats().counts[PAGE],before);
});

test('a sinking block swells the pool instead of holding water over itself',()=>{
  const W=300,H=140,{grid,frame,run,stats}=scene(W,H,[{x:105,y:20,w:90,h:27,material:'metal'}]);
  frame(['labBounds',0,0,W-1,H-1],['fillBasin',2,80,W-3,H-3]);
  const water=stats().counts[WATER];
  frame(['dropAt',150,30,0,0]);
  for(let k=0;k<90;k++){
    run(1);
    for(let x=2;x<W-2;x++)assert.ok(grid[30*W+x]!==WATER,'no spike reaches far above the pool');
  }
  assert.equal(stats().counts[WATER],water);
});

test('a loose burning piece keeps burning from its edge and drops crumbs of itself',()=>{
  const {frame,run,stats}=scene(200,140,[{x:30,y:20,w:120,h:50,material:'paper'}]);
  frame(['dropAt',60,40,0,0]);
  run(90);
  const before=stats().bodies[0];
  frame(['paint',Math.round(before.x)-40,Math.round(before.y),Math.round(before.x)-40,Math.round(before.y),4,6]);
  for(let k=0;k<30;k++)frame(['spawn',Math.round(before.x)-40,Math.round(before.y)-27,4,3,1,20,40]);
  let grains=0,lightest=before.mass,mixed=false;
  for(let k=0;k<700;k++){
    const f=frame();
    const s=stats();
    grains=Math.max(grains,s.counts[24]||0);
    if(s.bodies.length)lightest=Math.min(lightest,Math.max(...s.bodies.map(b=>b.mass)));
    const part=f.textureFragments.find(p=>p.life);
    if(part && part.life.some(v=>v>200) && part.life.some(v=>v===0))mixed=true;
  }
  assert.ok(mixed,'one side is charred while the other is clean');
  assert.ok(lightest<before.mass*.8,'it loses weight as it burns');
  assert.ok(grains>10,'crumbs '+grains);
});

const shot=(x,y)=>['worldEffect','shoot',x,y,35,1];
test('a shot rips a hole in paper, throws out a ragged piece and leaves the rest hanging',()=>{
  const {grid,frame,run,stats}=scene(260,160,[{x:20,y:20,w:220,h:100,material:'paper'}]);
  frame(shot(130,70));
  assert.notEqual(grid[70*260+130],PAGE);
  let loose=0,crumbs=0;
  for(let k=0;k<60;k++){run(1);const s=stats();loose=Math.max(loose,s.bodies.length);crumbs=Math.max(crumbs,s.counts[24]||0);}
  assert.ok(loose>=1,'a piece comes loose');
  assert.ok(crumbs>40,'crumbs '+crumbs);
  assert.ok(stats().counts[PAGE]>22000*.8,'most of it stays');
  for(const [x,y] of [[21,21],[238,21],[21,118],[238,118]])assert.equal(grid[y*260+x],PAGE);
});

test('a panel cracks outward from the shot and metal does not',()=>{
  const far=material=>{
    const {grid,frame,run}=scene(260,160,[{x:20,y:20,w:220,h:100,material}]);
    frame(shot(130,70));run(20);
    let reach=0;
    for(let y=20;y<120;y++)for(let x=20;x<240;x++)if(grid[y*260+x]!==PAGE)reach=Math.max(reach,Math.hypot(x-130,y-70));
    return reach;
  };
  assert.ok(far('panel')>20);
  assert.equal(far('metal'),0);
});

test('a torn piece has a ragged edge and keeps its fire',()=>{
  const {frame,run,stats}=scene(260,200,[{x:40,y:20,w:160,h:60,material:'paper'}]);
  frame(['dropAt',120,50,0,0]);
  run(130);
  const b=stats().bodies[0];
  frame(['spawn',Math.round(b.x)-70,Math.round(b.y)-33,4,4,1,30,50]);
  for(let k=0;k<40;k++)frame(['spawn',Math.round(b.x)-70,Math.round(b.y)-33,4,3,1,30,50]);
  run(60);
  for(let k=0;k<6 && stats().bodies.length<2;k++){const t=stats().bodies[0];frame(shot(Math.round(t.x),Math.round(t.y)));run(3);}
  assert.ok(stats().bodies.length>=2,'it tears');
  const before=stats().bodies.reduce((a,p)=>a+p.mass,0);
  run(200);
  assert.ok(stats().bodies.reduce((a,p)=>a+p.mass,0)<before-30,'it still burns');
});

test('water reaches fire buried under crumbs',()=>{
  const W=120,H=120,{grid,run,stats}=scene(W,H,[{x:10,y:80,w:100,h:38,material:'paper'}]);
  for(let y=62;y<80;y++)for(let x=30;x<90;x++)grid[y*W+x]=y>75?EMBER:24;
  for(let y=40;y<62;y++)for(let x=30;x<90;x++)grid[y*W+x]=WATER;
  for(let y=20;y<80;y++)for(const x of [28,29,90,91])grid[y*W+x]=17;
  run(150);
  assert.ok((stats().counts[EMBER]||0)<12,'embers '+stats().counts[EMBER]);
});

test('a splash stays local, a pool soaks in gradually and exposed paper dries',()=>{
  const W=64,H=48;
  const {frame,grid,stats,run}=scene(W,H,[{x:2,y:16,w:60,h:30,material:'paper'}]);
  function pour(steps){
    let wet;
    for(let step=0;step<steps;step++){
      grid.fill(0,0,16*W);
      grid.fill(WATER,15*W+20,15*W+44);
      wet=frame().wet;
    }
    return wet||[];
  }
  pour(8);
  grid.fill(0,0,16*W);
  run(24);
  assert.equal(stats().damp,0);
  const first=pour(40),later=pour(144);
  const depth=list=>Math.max(...list.map(v=>Math.floor((v>>4)/W)-15));
  assert.ok(first.length>0 && depth(first)===1);
  assert.ok(depth(later)>1 && depth(later)<=4);
  grid.fill(0,0,16*W);
  run(800);
  assert.equal(stats().damp,0);
});

test('water darkens paper sooner than timber and leaves glass dry',()=>{
  const W=80,H=40;
  const {frame,grid}=scene(W,H,['paper','wood','glass'].map((material,i)=>({x:4+24*i,y:12,w:24,h:26,material})));
  let wet;
  for(let i=0;i<56;i++){
    grid.fill(WATER,11*W+4,11*W+76);
    wet=frame().wet;
  }
  assert.ok(wet?.length);
  assert.ok(wet.every(v=>(v>>4)%W<28));
  for(let i=0;i<112;i++){
    grid.fill(WATER,11*W+4,11*W+76);
    wet=frame().wet;
  }
  assert.ok(wet.some(v=>(v>>4)%W>=28));
  assert.ok(wet.every(v=>(v>>4)%W<52));
});
