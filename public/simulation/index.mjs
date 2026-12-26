// The shared Elements source also serves classic workers and pages.
import * as elements from '../vendor/elements-core.js';

const factory = elements['default'] ?? globalThis[Symbol.for('havoc.elements.factory.v1')];
export const apiVersion = '0.1.0';
export const tickHz = 60;
import {createRegistry,firstFixed} from './materials.mjs';
import {solidsFor} from './solids.mjs';
export {createRegistry,materials} from './materials.mjs';
export {createWorkerWorld} from './client.mjs';
const events=['ignited','extinguished','structureCollapsed','materialChanged'];
const schema=1, rules=1;

function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError(`${label} must be an integer from ${min} to ${max}`);
  return value;
}

function randomStream(seed) {
  // Mulberry32. State belongs to this world, including for seed zero.
  const next = () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = Math.imul(seed ^ seed >>> 15, seed | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  next.state=()=>seed;
  return next;
}

export function createWorld(config = {}) { return build(config); }
export function restore(saved) {
  if(saved?.schema!==schema||saved.rules!==rules||saved.apiVersion!==apiVersion||
     !Array.isArray(saved.registry?.custom)||!Array.isArray(saved.registry.reactions)||
     !Array.isArray(saved.queue)) throw Error('Invalid checkpoint version or format');
  const {custom,reactions}=saved.registry;
  return build({...saved.config,registry:createRegistry(custom,reactions)},saved);
}
function build(config,saved) {
  const {width, height, seed = 0, orientation = 'side-view'} = config;
  for (const key of Object.keys(config)) {
    if (!['width','height','seed','orientation','registry'].includes(key)) throw new TypeError('Unknown world option: ' + key);
  }
  if (orientation !== 'side-view') throw new RangeError('Only side-view is supported');
  integer(width, 'width', 1, 65535);
  integer(height, 'height', 1, 65535);
  integer(width * height, 'cell count', 1, 4096 * 4096);
  integer(seed, 'seed', 0, 0xffffffff);
  const spec=(config.registry??createRegistry()).export();
  const registry=createRegistry(spec.custom,spec.reactions);
  const random=randomStream(saved?integer(saved.random,'random',0,0xffffffff):seed);
  let state=factory({headless:true,firstFixed,width,height,random});
  let solids=solidsFor(state,width,registry), busy=false;
  const listeners=new Map();
  const name=id=>registry.byId(id).name;
  const queue = [];
  function live() {
    if (!state) throw new Error('World disposed');
    return state;
  }
  function index(x,y) {
    live();
    return integer(y,'y',0,height-1)*width + integer(x,'x',0,width-1);
  }
  function enqueue(op,i,id=0,value=0) {
    live();
    integer(i,'position',0,width*height-1);
    integer(id,'id',0,255);
    if(!['place','ignite','load'].includes(op)|| (id && (op!=='place'||!registry.byId(id)?.writable))||
      !Number.isFinite(value)||value<0||value>1e6||(op!=='load'&&value!==0)) throw TypeError('Invalid command');
    queue.push({op,i,id,value});
  }
  if(saved) {
    state.load(saved.core);
    solids.load(saved.solids);
    for(const {op,i,id,value} of saved.queue) enqueue(op,i,id,value);
  }
  function stepTicks(n=1) {
    live();
    if(busy) throw Error('Recursive step');
    integer(n,'ticks',0,Number.MAX_SAFE_INTEGER-state.tick);
    busy=true;
    try {
      for(let k=0;k<n;k++) {
        const previous=listeners.get('materialChanged')?.size?state.grid.slice():null;
        const pending=[];
        const emit=(type,i,extra)=> {
          if(listeners.get(type)?.size) pending.push(Object.freeze({type,tick:state.tick+1,x:i%width,y:Math.floor(i/width),...extra}));
        };
        solids.advance(queue,emit);
        queue.length=0;
        state.advance();
        if(previous) for(let i=0;i<previous.length;i++) if(previous[i]!==state.grid[i])
          pending.push(Object.freeze({type:'materialChanged',tick:state.tick,x:i%width,y:Math.floor(i/width),
            from:name(previous[i]),to:name(state.grid[i])}));
        for(const event of pending) for(const fn of [...listeners.get(event.type)]) fn(event);
      }
      return state.tick;
    } finally { busy=false; }
  }
  return Object.freeze({
    width,height,seed,orientation,
    get tick(){return live().tick;},
    canPlace(key){live();return typeof key==="string"&&!!registry.get(key)?.writable;},
    addMaterial(key,x,y) {
      const m=registry.get(key);
      if(typeof key!=='string'||!m?.writable) throw TypeError('Unsupported material: '+key);
      enqueue('place',index(x,y),m.id);
    },
    clear(x,y){enqueue('place',index(x,y));},
    ignite(x,y){enqueue('ignite',index(x,y));},
    setLoad(x,y,value){enqueue('load',index(x,y),0,value);},
    on(type,fn) {
      live();
      if(!events.includes(type)||typeof fn!=='function') throw TypeError('Invalid listener');
      if(!listeners.has(type)) listeners.set(type,new Set());
      const set=listeners.get(type);
      set.add(fn);
      return ()=>set.delete(fn);
    },
    save() {
      const core=live().save();
      return {schema,rules,apiVersion,config:{width,height,seed,orientation},registry:registry.export(),
        random:random.state(),core,solids:solids.save(),queue:structuredClone(queue)};
    },
    getMoisture(x,y){const i=index(x,y);return solids.cells.get(i)?.wet??0;},
    getFuel(x,y){const i=index(x,y);return solids.cells.get(i)?.fuel??0;},
    getStrength(x,y){const i=index(x,y);return solids.strength(i);},
    isBurning(x,y){const i=index(x,y);return !!solids.cells.get(i)?.burning;},
    stats() {
      const s=live();
      let occupied=0,activeCells=0;
      for(let i=0;i<s.grid.length;i++) if(s.grid[i]) {
        occupied++;
        if(s.active(i)||solids.cells.get(i)?.burning) activeCells++;
      }
      return {tick:s.tick,activeChunks:s.activeChunks,activeCells,occupied};
    },
    stepTicks,
    step(seconds) {
      const ticks = seconds * tickHz;
      if (!Number.isFinite(seconds) || seconds < 0 || Math.abs(ticks - Math.round(ticks)) > 1e-9)
        throw new RangeError('Expected a whole number of 1/60 second ticks');
      return stepTicks(Math.round(ticks));
    },
    getMaterial(x,y) { return name(live().grid[index(x,y)]); },
    getTemperature(x,y) { index(x,y); return state.temperature(x,y); },
    readMaterials(out = new Uint8Array(width*height)) {
      live();
      if (!(out instanceof Uint8Array) || out.length !== width*height)
        throw new RangeError('Expected one byte per cell');
      out.set(state.grid);
      return out;
    },
    // Diagnostic copy only. This is not a resumable checkpoint.
    inspect() {
      const s = live();
      return {tick:s.tick, activeChunks:s.activeChunks, materials:s.grid.slice(),
        life:s.life.slice(), heat:s.heat.slice(), heatWidth:Math.ceil(width/4)};
    },
    dispose() { if(busy) throw Error('Cannot dispose during step');
      listeners.clear(); queue.length=0; solids=null; state=null; }
  });
}
