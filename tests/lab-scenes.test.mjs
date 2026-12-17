import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Matter from '../public/vendor/matter.min.js';
import '../public/vendor/glyph-physics.js';

const source=readFileSync(new URL('../public/vendor/elements-core.js',import.meta.url),'utf8');
const WATER=2;
// pieces: {x,y,w,h,material,structure,anchor} in cells
function scene(W,H,pieces) {
  const N=W*H,bytes=()=>new Uint8Array(N);
  const grid=bytes(),owner=bytes(),layer=bytes();
  pieces.forEach((p,k)=>{
    for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){const i=y*W+x;grid[i]=14;owner[i]=k+1;layer[i]=1;}
  });
  let receive,result,seed=17;
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const engine=new Function('globalThis','Math',source+';return ENGINE')({Matter},math);
  engine({on:f=>receive=f,post:m=>{assert.notEqual(m.t,'error',JSON.stringify(m));result=m;}});
  receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf:owner.slice(),colR:bytes(),colG:bytes(),colB:bytes(),
    els:pieces.map(p=>({children:[],isBox:true,material:p.material,structure:p.structure,anchor:p.anchor})),
    boxCol:Array(pieces.length+1).fill([0,0,0]),bodyBg:[0,0,0],materialAware:true,rigid:true});
  const frame=(...input)=>{
    const rgba=()=>new ArrayBuffer(N*4);
    receive({t:'frame',gen:1,view:{top:0,viewH:H},input,bufs:{buf:rgba(),lbuf:rgba(),ov:rgba(),heat:rgba(),solid:new ArrayBuffer(N)}});
    assert.equal(result.t,'frame');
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
