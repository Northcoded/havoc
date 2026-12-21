import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,rail,read} from '../public/simulation/living-dom.mjs';

function run(s,angle,friction=0) {
  for(let i=0;i<300;i++) advance(s,angle,friction,1/60,240);
  return read(s);
}
test('reversing the track and turning it upright change the downhill stop',()=>{
  const s=rail(-10,10,2,0);
  assert.equal(run(s,.4),10);
  assert.equal(run(s,-.4),-10);
  assert.equal(run(s,Math.PI/2),10);
  assert.equal(run(s,-Math.PI/2),-10);
});
test('friction holds and an impulse moves a slider on a level track',()=>{
  const s=rail(0,100,1,50);
  assert.equal(run(s,.2,.3),50);
  advance(s,0,0,1/60,240,-6000,0);
  assert.ok(run(s,0)>50);
});
test('steps respect nonzero minimum, incomplete final step and locked ranges',()=>{
  assert.equal(run(rail(2,9,3,2),1),8);
  assert.equal(run(rail(5,5,1,5),1),5);
  assert.equal(read(rail(-1,1,.1,.29)),.3);
});
