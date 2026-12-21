import {createWorld,createRegistry,restore} from './index.mjs';

export function sampleWorld(key='timber') {
  const registry=createRegistry();
  registry.register('brick',{density:1.9,strength:8,hardness:5});
  registry.react('clay','water','mud');
  const w=createWorld({width:32,height:20,seed:12345,registry});
  for(let x=0;x<32;x++) w.addMaterial('stone',x,19);
  w.addMaterial(key,16,18);
  w.addMaterial('stone',14,18);
  w.addMaterial('stone',18,18);
  w.stepTicks();
  return w;
}
export function pour(w) {
  for(const x of [15,17]) w.addMaterial('water',x,18);
}
export function experiments() {
  const results=[];
  const run=(label,fn)=>{
    const w=sampleWorld();
    try { results.push({label,pass:!!fn(w)}); }
    finally { w.dispose(); }
  };
  run('Soak and dry',w=>{
    pour(w); w.stepTicks(20);
    const first=w.getMoisture(16,18);
    for(let i=0;i<20;i++){pour(w);w.stepTicks(10);}
    const wet=w.getMoisture(16,18);
    w.clear(15,18);w.clear(17,18);w.ignite(16,18);w.stepTicks(20);
    return first>0&&first<.1&&wet>.25&&!w.isBurning(16,18)&&w.getMoisture(16,18)<wet;
  });
  run('Fuel and quenching',w=>{
    const fuel=w.getFuel(16,18),events=[];
    for(const name of ['ignited','extinguished']) w.on(name,e=>events.push(e.type));
    w.ignite(16,18);w.stepTicks(24);
    const lit=w.isBurning(16,18)&&w.getFuel(16,18)<fuel;
    for(let i=0;i<90;i++){pour(w);w.stepTicks();}
    return lit&&!w.isBurning(16,18)&&events.join()==='ignited,extinguished';
  });
  run('Local failure under load',w=>{
    let failed=0;
    w.on('structureCollapsed',()=>failed++);
    w.setLoad(16,18,4.5);w.stepTicks(120);
    if(failed) return false;
    w.ignite(16,18);w.stepTicks(180);
    return failed===1&&w.getMaterial(14,18)==='stone'&&w.getMaterial(16,18)==='sand';
  });
  run('Checkpoint replay',w=>{
    w.ignite(16,18);w.addMaterial('water',5,1);w.stepTicks(20);
    const copy=restore(JSON.parse(JSON.stringify(w.save())));
    w.stepTicks(120);copy.stepTicks(120);
    const match=JSON.stringify(w.save())===JSON.stringify(copy.save());
    copy.dispose();return match;
  });
  return results;
}
