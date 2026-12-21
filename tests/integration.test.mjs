import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,restore,createRegistry,createWorkerWorld,materials} from '../public/simulation/index.mjs';
import {experiments,sampleWorld} from '../public/simulation/experiments.mjs';

test('material laboratory checks',()=>{
  for(const {label,pass} of experiments()) assert.ok(pass,label);
});
test('custom profiles and contact reactions stay world-local and survive reload',()=>{
  const registry=createRegistry();
  const id=registry.register('adobe',{strength:4,absorption:.02,retention:.4});
  registry.react('adobe','water','mud');
  assert.throws(()=>registry.register('adobe'));
  assert.throws(()=>registry.register('bad',{absorption:2}));
  const w=createWorld({width:4,height:4,registry});
  registry.register('other');
  assert.equal(w.canPlace('other'),false);
  w.addMaterial('adobe',0,3);
  w.stepTicks();assert.equal(w.readMaterials()[12],id);
  w.addMaterial('water',1,3);
  const copy=restore(w.save());
  copy.stepTicks();assert.equal(copy.getMaterial(0,3),'mud');
  assert.equal(w.getMaterial(0,3),'adobe');
  assert.equal(w.getStrength(0,3),4);
});
test('resume a burning support, airborne drops and flood at tick 317 with pending inputs',()=>{
  const w=sampleWorld();
  w.ignite(16,18);
  for(let n=1;n<317;n++){
    if(n>280) for(let x=0;x<9;x++) w.addMaterial('water',x,0);
    w.stepTicks();
  }
  assert.ok(w.isBurning(16,18));assert.ok(w.readMaterials().includes(materials.water));
  w.setLoad(16,18,4);
  const snap=w.save(),copy=restore(JSON.parse(JSON.stringify(snap)));
  assert.equal(copy.tick,317);
  const a=[],b=[];
  for(const type of ['materialChanged','ignited','extinguished','structureCollapsed']){
    w.on(type,e=>a.push(e));copy.on(type,e=>b.push(e));
  }
  for(let n=0;n<1000;n++){
    w.stepTicks();copy.stepTicks();
    assert.deepEqual(w.inspect(),copy.inspect());
    assert.deepEqual(a,b);a.length=b.length=0;
  }
  assert.deepEqual(w.save(),copy.save());
});
test('reject invalid versions, fields, commands and solids',()=>{
  const w=sampleWorld();
  for(const mutate of [s=>s.schema++,s=>s.core.grid.pop(),s=>s.core.grid[1]=255,
    s=>s.core.heat[0]=NaN,s=>s.random=-1,s=>s.core.tick=0,s=>s.solids[0][1].wet=10,
    s=>s.queue.push({op:'bad',i:0}),s=>s.core.drops.push({kind:6})]) {
    const s=w.save();mutate(s);assert.throws(()=>restore(s));
  }
});
test('callbacks read committed state and can enqueue the following tick',()=>{
  const w=sampleWorld();
  const off=w.on('ignited',e=>{
    assert.equal(e.tick,w.tick);assert.throws(()=>w.stepTicks());
    w.clear(16,18);off();
  });
  w.ignite(16,18);w.stepTicks();assert.ok(w.isBurning(16,18));
  w.stepTicks();assert.equal(w.getMaterial(16,18),'air');
});
test('worker orders requests, rejects invalid batches and transfers independent buffers',async()=>{
  const w=sampleWorld(),worker=await createWorkerWorld({},w.save());
  try {
    await assert.rejects(worker.advance(1,[['clear',16,18],['bad']]));
    const first=worker.advance(1,[['ignite',16,18]],['ignited']);
    const second=worker.advance(12);
    assert.equal((await first).events[0].type,'ignited');
    assert.equal((await second).tick,14);
    w.ignite(16,18);w.stepTicks(13);
    const copy=await worker.inspect();copy.materials.fill(0);
    assert.deepEqual(await worker.inspect(),w.inspect());
    assert.deepEqual(await worker.save(),w.save());
  } finally {worker.dispose();}
  await assert.rejects(worker.save());
});
