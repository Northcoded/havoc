// Phase 1A. The shared Elements source also serves classic workers and pages.
import * as elements from '../vendor/elements-core.js';

const factory = elements['default'] ?? globalThis[Symbol.for('havoc.elements.factory.v1')];
export const apiVersion = '0.1.0-alpha.1';
export const tickHz = 60;
export const materials = Object.freeze({
  air: 0, sand: 1, water: 2, ice: 3, fire: 4, timber: 5, steam: 6,
  stone: 7, oil: 8, lava: 9, ember: 10, ash: 11, smoke: 12, snow: 13,
  glass: 15, plant: 18
});
const names = Object.fromEntries(Object.entries(materials).map(([name,id]) => [id,name]));
const writable = new Set(['sand','water','ice','fire','timber','stone','oil','snow']);

function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError(`${label} must be an integer from ${min} to ${max}`);
  return value;
}

function randomStream(seed) {
  // Mulberry32. State belongs to this world, including for seed zero.
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = Math.imul(seed ^ seed >>> 15, seed | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function createWorld(config = {}) {
  const {width, height, seed = 0, orientation = 'side-view'} = config;
  for (const key of Object.keys(config)) {
    if (!['width','height','seed','orientation'].includes(key)) throw new TypeError('Unknown world option: ' + key);
  }
  if (orientation !== 'side-view') throw new RangeError('Only side-view is supported');
  integer(width, 'width', 1, 65535);
  integer(height, 'height', 1, 65535);
  integer(width * height, 'cell count', 1, 4096 * 4096);
  integer(seed, 'seed', 0, 0xffffffff);
  let state = factory({headless:true, width, height, random:randomStream(seed)});
  const queue = [];
  function live() {
    if (!state) throw new Error('World disposed');
    return state;
  }
  function index(x,y) {
    live();
    return integer(y,'y',0,height-1)*width + integer(x,'x',0,width-1);
  }
  function stepTicks(n = 1) {
    live();
    integer(n, 'ticks', 0, Number.MAX_SAFE_INTEGER - state.tick);
    for (let i=0; i<n; i++) {
      state.advance(queue);
      queue.length = 0;
    }
    return state.tick;
  }
  return Object.freeze({
    width, height, seed, orientation,
    get tick() { return live().tick; },
    addMaterial(name,x,y) {
      index(x,y);
      if (!writable.has(name)) throw new TypeError('Unsupported material: ' + name);
      queue.push({x,y,id:materials[name]});
    },
    clear(x,y) { index(x,y); queue.push({x,y,id:materials.air}); },
    stepTicks,
    step(seconds) {
      const ticks = seconds * tickHz;
      if (!Number.isFinite(seconds) || seconds < 0 || Math.abs(ticks - Math.round(ticks)) > 1e-9)
        throw new RangeError('Expected a whole number of 1/60 second ticks');
      return stepTicks(Math.round(ticks));
    },
    getMaterial(x,y) { return names[live().grid[index(x,y)]]; },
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
    dispose() { queue.length = 0; state = null; }
  });
}
