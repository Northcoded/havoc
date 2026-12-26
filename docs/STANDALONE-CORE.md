# Headless Havoc worlds

Version 0.1.0 exposes the Elements side-view simulation through an experimental ES module. Each world owns its cells, random stream, command queue and tick counter. The playground and Otherworld can keep their existing adapters. They share the tick implementation with this module.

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

Use the same import inside a module worker. Direct imports leave scheduling and messages to the application. The optional worker adapter manages requests and transfers. Keep the relative path to `../vendor/elements-core.js` intact when copying the module. Native browser modules share the factory via a versioned global symbol. World state stays private. Type declarations are in `public/simulation/index.d.mts`.

## API 0.1.0

- Read `apiVersion`, `tickHz` (60) and `materials` from the module. Pin the engine revision for reproducible saves. Numeric IDs may change.
- Supply integer width and height from 1 through 65,535, up to 16,777,216 total cells. Allocation is dense. Seed is an unsigned 32-bit integer, default 0. Only `orientation: 'side-view'` is supported. These options are readable on the world. Coordinates are zero-based integers from the upper left with y increasing downward.
- `addMaterial(name,x,y)` fills air. Use `canPlace(name)` to check registered inputs. `clear(x,y)` removes the occupant. To replace a cell, queue clear then add. Commands execute in insertion order immediately before the next tick. Movement and reactions can occur during that tick.
- `stepTicks(n = 1)` and `step(seconds)` return the cumulative tick count, also available as `world.tick`. Pass whole ticks or an equivalent duration such as 1/60. Zero leaves commands pending. Accumulate fractional time in the host and bound catch-up work there.
- `getMaterial(x,y)` returns a name. `getTemperature(x,y)` interpolates the heat field in legacy simulation units, initially −3. Celsius calibration is pending.
- `readMaterials(out?)` copies row-major IDs into a supplied or new Uint8Array of exactly width × height bytes. Reuse the destination for rendering.
- `inspect()` copies materials, life and heat for diagnostics and returns tick, heatWidth and activeChunks. Heat samples span 4 × 4 cells and activity counts awake 32 × 32 chunks. This allocates full arrays and omits internal state needed for restoration.
- `dispose()` releases the world's references and pending inputs. Create a new world to start again.

## Verification and scope

Run `npm test` for headless and legacy regressions. The replay fixture compares repeated, paired and batched ticks with interleaved independent worlds. Reproduce a run with the same revision, runtime, options and ordered inputs at the same tick boundaries. Legacy rendered frames retain their existing randomness. Cross-version replay is outside this guarantee.

Run `npm run test:browser` with Playwright Chromium installed to compare the page module and a module worker and exercise the existing playground. No renderer, DOM, physics bodies or actors are needed to step a headless world.

## Original Havoc

Launch the original Elements overlay on the home page. Open **Settings → Engine lab** in the toolbar. Close the panel to return to the tools. Escape from a focused panel closes it first.

| Feature | What to try | Automated check |
| --- | --- | --- |
| Live page physics | Pour water on a paper strip or scorch timber. Inspect awake chunks, damp cells, bodies and step/render time under Live page. | lab-scenes, rigid and core-parity browser |
| Seeded instances, registry and events | Select timber and press Ignite. Advance one second. Watch fuel, strength and the event log. Choose clay and apply water to make mud. Brick is a custom solid. | integration and core-parity browser |
| Checkpoints | Save a burning sample, advance, then reload the saved tick. One local browser slot holds the isolated sample. The page, actors and DOM are excluded. | integration and core-parity browser |
| Worker | Worker replay compares a clone of the current sample with 120 ticks on the page. | core-parity browser |
| Lab | Run checks in the panel or Run core checks on the Material laboratory page. Both run identical public-API experiments. | integration and core-parity browser |
| Performance | Pick a scenario and press Benchmark. A separate worker runs the same workload as the [Node benchmark](BENCHMARKS.md). | core-parity browser |

The sample is a separate side-view world. The marker points to the centre test cell. Mobile materials may leave it. Wet places two adjacent water cells and advances 60 ticks. Load applies a local force in simulation units. These actions do not change the host page.

Headless checkpoints use IDs 32, 33 and 34 for fixed grass, soil and mud. The construction yard uses the same numbers for loose mud, gravel and dirt in its own page save format. Keep the two formats separate. Use material names when moving data between them.

## Register materials, replay and receive events

```js
import {createRegistry, createWorld, restore, createWorkerWorld} from './public/simulation/index.mjs';

const registry = createRegistry();
registry.register('adobe', {strength: 3, absorption: .003, retention: .8});
registry.react('adobe', 'water', 'mud');
const w = createWorld({width: 32, height: 20, registry, seed: 7});
const off = w.on('ignited', e => console.log(e.tick, e.x, e.y));
w.addMaterial('timber', 16, 18);
w.setLoad(16, 18, 4.5);
w.ignite(16, 18);
w.stepTicks(30);
console.log(w.getMoisture(16, 18), w.getFuel(16, 18), w.getStrength(16, 18));
const saved = JSON.parse(JSON.stringify(w.save()));
const copy = restore(saved);
const worker = await createWorkerWorld({}, saved);
try {
  const result = await worker.advance(180, [], ['structureCollapsed']);
  copy.stepTicks(180);
  console.log(result.events, copy.getMaterial(16, 18));
} finally {
  worker.dispose();
  off();
  copy.dispose();
  w.dispose();
}
```

World creation copies the registry. Register fixed solids before creating a world. Custom IDs begin at 45. Contact rules replace a source solid with a product solid once per tick when a cardinal neighbour matches. First registered match wins. Fixed material profiles control absorption, retention, wet strength loss, heat gain, ignition, fuel use and burn products. Fractional properties range from 0 to 1. Use positive ignitionTemperature, flammability, fuelCapacity and burnRate for combustibles. Product can be ash, sand or air. Density and strength also feed page wood, stone and metal profiles. Hardness, melting temperature and permeability are descriptive fields for future rules. Existing loose cells retain Elements movement and reactions.

Moisture measures retained wetness from 0 to 1. This contact approximation does not debit water volume. Heat is in Elements units. Ignition is a heat input, so wet fuel can resist. Load is per support cell. Overload adds irreversible damage until that cell becomes sand. There is no global redistribution or building graph yet.

Subscribe to ignited, extinguished and structureCollapsed for fixed-cell transitions. MaterialChanged (spelled `materialChanged`) reports net changes including loose motion in row-major order after those events. This optional subscription scans the grid. Callbacks see the committed tick, may enqueue for the next tick and cannot recursively step or dispose. Reattach listeners after restore.

Checkpoint schema 1, rules 1 and worker protocol 1 are separate from the public version. Saves include clock, wind, heat, droplets, water timing, wake masks, random stream, registered rules, supports and pending commands. Restore accepts matching versions only. Arrays are copied and JSON is verbose. Treat checkpoints as trusted local data. Legacy page EFS1 saves remain separate.

Worker requests are FIFO per dedicated worker. Pass a list of command tuples such as `[['addMaterial','timber',4,6],['ignite',4,6]]` to advance. Request only needed event types. Acknowledgements include the committed tick and ordered events. Inspect transfers independent typed buffers. Disposal terminates the worker and rejects outstanding calls. Run the Chromium parity test to compare 10,000 per-tick hashes and ordered events against Node and a module worker.
