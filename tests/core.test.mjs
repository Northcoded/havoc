import { test } from 'node:test';
import assert from 'node:assert/strict';
const expect=x=>({toEqual:y=>assert.deepEqual(x,y),toBeGreaterThan:y=>assert.ok(x>y),toBe:y=>assert.equal(x,y)});
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';

const source = readFileSync(new URL('../public/vendor/elements-core.js', import.meta.url), 'utf8');
function world(seed=12345,saved) {
  const W=64,H=64,N=W*H;
  const math=Object.create(Math);
  math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const ctx={Math:math,performance,window:{}};
  vm.runInNewContext(source,ctx);
  let receive, messages=[];
  ctx.window.ElementsENGINE({on:fn=>receive=fn,post:m=>messages.push(m)});
  const send=m=>{messages=[];receive(m);const error=messages.find(x=>x.t==='error'||x.stale);if(error)throw Error(error.message||'Stale simulation frame');return messages.at(-1);};
  send({t:'opt',key:'lights',value:false});
  const grid=new Uint8Array(N);
  grid.fill(7,(H-1)*W);
  send({t:'init',gen:1,W,H,grid,saved,colR:new Uint8Array(N),colG:new Uint8Array(N),colB:new Uint8Array(N),owner:new Uint16Array(N),layer:new Uint8Array(N),boxOf:new Uint16Array(N),boxCol:[],bodyBg:[12,17,28],els:[]});
  const bufs={buf:new ArrayBuffer(N*4),lbuf:new ArrayBuffer(N*4),ov:new ArrayBuffer(N*4),heat:new ArrayBuffer(N*4),solid:new ArrayBuffer(N)};
  return {grid,save(){return send({t:'save'}).data;},frame(input=[]){return send({t:'frame',gen:1,bufs,view:{top:0,viewH:H},input});},count(m){return send({t:'count',id:1,m,rect:[0,0,W,H]}).n;}};
}
test('seeded Elements simulation is repeatable',()=>{
  const a=world(),b=world();
  const input=[['spawn',30,10,2,5,1,0,1],['spawn',30,25,8,5,1,0,1]];
  a.frame(input);b.frame(input);
  for(let i=0;i<60;i++){a.frame();b.frame();}
  expect(Array.from(a.grid)).toEqual(Array.from(b.grid));
  expect(a.count(2)).toBeGreaterThan(0);
  expect(a.count(8)).toBeGreaterThan(0);
});
test('water falls and remains in a closed basin',()=>{
  const w=world();
  w.frame([['spawn',30,12,2,4,1,0,1]]);
  for(let i=0;i<70;i++)w.frame();
  expect(w.count(2)).toBeGreaterThan(0);
  expect(w.grid.slice(32*64).includes(2)).toBe(true);
});

test('page saves round-trip loose yard terrain independently of fixed supports',()=>{
  const w=world();
  const yard=[32,33,34];
  w.grid.set(yard,100);
  const restored=world(12345,w.save());
  assert.deepEqual(Array.from(restored.grid.slice(100,103)),yard);
  restored.frame();
  assert.ok(restored.count(33)>0);
});
