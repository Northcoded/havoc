import {createWorld,restore,createRegistry} from './index.mjs';
const port=typeof self==='undefined'?(await import('node:worker_threads')).parentPort:self;
let world;
function handle(type,data) {
  if(type==='init'&&!world) {
    const {spec,options,checkpoint}=data;
    if(spec) options.registry=createRegistry(spec.custom,spec.reactions);
    world=checkpoint?restore(checkpoint):createWorld(options);
    return world.tick;
  }
  if(type==='save') return world.save();
  if(type==='inspect') return world.inspect();
  if(type!=='advance') throw Error('Unknown request');
  const trace=[],off=[];
  const {commands,ticks,events}=data;
  // Validate the whole batch before queuing any part of it.
  if(!Number.isSafeInteger(ticks)||ticks<0||ticks>Number.MAX_SAFE_INTEGER-world.tick)
    throw Error('Invalid tick count');
  const valid={addMaterial:3,clear:2,ignite:2,setLoad:3};
  for(const cmd of commands) {
    const [op,...args]=cmd;
    if(typeof op!=='string'||!Object.hasOwn(valid,op)||valid[op]!==args.length)
      throw Error('Invalid command');
    const [x,y]=op==='addMaterial'?args.slice(1):args;
    world.getMaterial(x,y);
    if(op==='addMaterial'&&!world.canPlace(args[0])) throw Error('Invalid material');
    if(op==='setLoad'&&(!Number.isFinite(args[2])||args[2]<0||args[2]>1e6)) throw Error('Invalid load');
  }
  try {
    for(const type of new Set(events)) off.push(world.on(type,e=>trace.push(e)));
    for(const [op,...args] of commands) world[op](...args);
    return {tick:world.stepTicks(ticks),events:trace};
  } finally { for(const unsubscribe of off) unsubscribe(); }
}
function dispatch({id,protocol,type,data}) {
  try {
    if(protocol!==1) throw Error('Unsupported worker protocol');
    const result=handle(type,data);
    port.postMessage({id,result},type==='inspect'?[result.materials.buffer,result.life.buffer,result.heat.buffer]:[]);
  } catch(e) {port.postMessage({id,error:e.message});}
}
if(typeof self==='undefined') port.on('message',dispatch);
else port.onmessage=e=>dispatch(e.data);
