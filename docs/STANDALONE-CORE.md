# Headless Havoc worlds

Phase 1A exposes the Elements side-view simulation through an experimental ES module. Each world owns its cells, random stream, command queue and tick counter. The playground and Otherworld can keep their existing adapters. They share the tick implementation with this module.

From a Node ES module at the repository root, or from a browser module with the import changed to `/simulation/index.mjs`, run this example.

```js
import {createWorld, materials} from './public/simulation/index.mjs';

const world = createWorld({width: 64, height: 64, seed: 12345});
for (let x = 0; x < world.width; x++) world.addMaterial('stone', x, 63);
world.addMaterial('sand', 10, 2);
world.stepTicks(120);
const cells = new Uint8Array(world.width * world.height);
world.readMaterials(cells);
console.assert(cells[62 * world.width + 10] === materials.sand);
console.log(world.tick, world.getMaterial(10, 62), world.getTemperature(10, 62));
world.dispose();
```

Use the same import inside a module worker. The application owns message handling, scheduling and transfers. Keep the relative path to `../vendor/elements-core.js` intact when copying the module. Native browser modules share the factory via a versioned global symbol. World state stays private. Type declarations are in `public/simulation/index.d.mts`.

## API 0.1.0-alpha.1

- Read `apiVersion`, `tickHz` (60) and `materials` from the module. Pin the engine revision during the alpha. Numeric IDs may change.
- Supply integer width and height from 1 through 65,535, up to 16,777,216 total cells. Allocation is dense. Seed is an unsigned 32-bit integer, default 0. Only `orientation: 'side-view'` is supported. These options are readable on the world. Coordinates are zero-based integers from the upper left with y increasing downward.
- `addMaterial(name,x,y)` fills air. Choose sand, water, ice, fire, timber, stone, oil or snow. `clear(x,y)` removes the occupant. To replace a cell, queue clear then add. Commands execute in insertion order immediately before the next tick. Movement and reactions can occur during that tick.
- `stepTicks(n = 1)` and `step(seconds)` return the cumulative tick count, also available as `world.tick`. Pass whole ticks or an equivalent duration such as 1/60. Zero leaves commands pending. Accumulate fractional time in the host and bound catch-up work there.
- `getMaterial(x,y)` returns a name. `getTemperature(x,y)` interpolates the heat field in legacy simulation units, initially −3. Celsius calibration is pending.
- `readMaterials(out?)` copies row-major IDs into a supplied or new Uint8Array of exactly width × height bytes. Reuse the destination for rendering.
- `inspect()` copies materials, life and heat for diagnostics and returns tick, heatWidth and activeChunks. Heat samples span 4 × 4 cells and activity counts awake 32 × 32 chunks. This allocates full arrays and omits internal state needed for restoration.
- `dispose()` releases the world's references and pending inputs. Create a new world to start again.

## Verification and scope

Run `npm test` for headless and legacy regressions. The replay fixture compares repeated, paired and batched ticks with interleaved independent worlds. Reproduce a run with the same revision, runtime, options and ordered inputs at the same tick boundaries. Legacy rendered frames retain their existing randomness. Cross-version replay is outside this guarantee.

Run `npm run test:browser` with Playwright Chromium installed to compare the page module and a module worker and exercise the existing playground. No renderer, DOM, physics bodies or actors are needed to step a headless world.

Next, add versioned checkpoints including random state and pending commands, events and worker transport. Then introduce terrain elevation and top-down flow before First Flame. Keep the map, controls, art and game decisions in that client.
