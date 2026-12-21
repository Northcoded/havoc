import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createWorld, materials} from '../public/simulation/index.mjs';

const config = {width:64, height:64, seed:12345};
function fixture(seed = config.seed) {
  const w = createWorld({...config,seed});
  for (let x=0;x<64;x++) w.addMaterial('stone',x,63);
  for (const [name,x,y,r] of [['water',30,10,5],['oil',30,25,5],['fire',35,35,4]]) {
    for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++)
      if(dx*dx+dy*dy<=r*r) w.addMaterial(name,x+dx,y+dy);
  }
  return w;
}

test('headless import and tick require no DOM, clock, canvas, ambient random or worker',()=>{
  const url = new URL('../public/simulation/index.mjs',import.meta.url);
  const probe=spawnSync(process.execPath,['--input-type=module','-e',`
    delete globalThis.performance;
    Math.random=()=>{ throw Error('unexpected random draw') };
    const {createWorld}=await import(${JSON.stringify(url.href)});
    const w=createWorld({width:33,height:19,seed:0});
    w.addMaterial('fire',20,12);
    w.stepTicks(120);
    if (w.tick!==120 || globalThis.onmessage || globalThis.ElementsENGINE) process.exit(1);
  `],{encoding:'utf8'});
  assert.equal(probe.status,0,probe.stderr);
});

test('frame grouping, external drawing and other worlds leave 600 ticks identical',()=>{
  const single=fixture(), paired=fixture(), batch=fixture(), noise=fixture(12);
  batch.stepTicks(600);
  const pixels=new Uint8Array(64*64);
  for(let t=1;t<=600;t++) {
    single.step(1/60);
    if(t<=100) noise.stepTicks(2);
    if(t===100) noise.dispose();
    if(t%2===0) {
      paired.stepTicks(2);
      // Simulate a consumer reusing and editing its copy every second tick.
      assert.equal(paired.readMaterials(pixels),pixels);
      pixels.fill(255);
      paired.inspect().heat.fill(-999);
      assert.deepEqual(paired.inspect(),single.inspect());
    }
  }
  assert.deepEqual(single.inspect(),batch.inspect());
  // Continue from the same tick with fresh inputs to detect hidden RNG drift.
  for (const w of [single,paired,batch]) {
    w.clear(11,9);
    w.addMaterial('fire',11,9);
    w.stepTicks(15);
  }
  assert.deepEqual(single.inspect(),batch.inspect());
  assert.deepEqual(single.inspect(),paired.inspect());
});

test('seeds influence behavior and zero is a reproducible seed',()=>{
  const a=fixture(0),b=fixture(0),c=fixture(1);
  for(const w of [a,b,c]) w.stepTicks(10);
  assert.deepEqual(a.inspect(),b.inspect());
  assert.notDeepEqual(a.readMaterials(),c.readMaterials());
});

test('queued writes respect occupied cells, gravity and the bottom boundary',()=>{
  const w=createWorld({width:35,height:47});
  w.addMaterial('sand',32,1);
  w.addMaterial('stone',32,1);
  w.stepTicks(0);
  assert.equal(w.getMaterial(32,1),'air');
  w.stepTicks();
  assert.equal(w.getMaterial(32,2),'sand');
  w.stepTicks(80);
  assert.equal(w.getMaterial(32,46),'sand');
  w.clear(32,46);
  w.addMaterial('stone',32,46);
  w.stepTicks();
  assert.equal(w.getMaterial(32,46),'stone');
  assert.equal(w.readMaterials()[46*35+32],materials.stone);
  assert.equal(w.inspect().heat.length,9*12);
});

test('fire heats the grid and the world can be read after a chunk sleeps',()=>{
  const w=createWorld(config);
  w.stepTicks(8);
  assert.equal(w.inspect().activeChunks,0);
  const before=w.getTemperature(20,39);
  for(let y=32;y<=45;y++) w.addMaterial('fire',20,y);
  w.stepTicks(4);
  assert.ok(w.getTemperature(20,39)>before);
  assert.ok(w.inspect().activeChunks>0);
  assert.ok(w.readMaterials().includes(materials.fire));
});

test('invalid inputs are rejected before mutation and disposal is final',()=>{
  for (const bad of [{height:0},{width:1.5},{seed:-1},{orientation:'top-down'},{tickHz:30}])
    assert.throws(()=>createWorld({...config,...bad}));
  const w=createWorld(config);
  for(const n of [-1,NaN,Infinity,.1]) assert.throws(()=>w.stepTicks(n));
  assert.throws(()=>w.step(1/120));
  assert.throws(()=>w.addMaterial('water',64,3));
  assert.throws(()=>w.addMaterial('unknown',0,0));
  assert.throws(()=>w.getTemperature(-1,3));
  assert.throws(()=>w.readMaterials(new Uint8Array(1)));
  assert.equal(w.tick,0);
  w.dispose();
  w.dispose();
  for(const f of [()=>w.tick,()=>w.stepTicks(),()=>w.getMaterial(0,0),()=>w.clear(0,0),()=>w.inspect()])
    assert.throws(f,/disposed/);
});
