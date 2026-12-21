# Havoc for games · EPOCH and First Flame

## Release requirement · Original Havoc

Every feature delivered in the destruction overlay or shared engine must have a working representation in original Havoc. This applies to new APIs, simulation rules, experiments, diagnostics and performance improvements. Keep game-specific decisions outside the engine.

- Use the feature directly on the destructible page where applicable. For capabilities that need a separate world, provide an interactive example inside the original overlay and label its scope. A separate game, link, standalone lab or API alone is insufficient.
- Reuse the same code path as the feature being demonstrated. Keep advanced controls optional, preserve existing tools and restore the page on exit.
- For each change, document how to reach it from the original toolbar, what the user can observe and which automated check verifies it. Verify launch, interaction and cleanup before release.
- See [the integration matrix](STANDALONE-CORE.md#original-havoc) for the current controls.


**Design record from 20 December 2026. See [the implemented v0.1 API](STANDALONE-CORE.md) for current behaviour.**

Audited [Northcoded/havoc at 7da5d4a](https://github.com/Northcoded/havoc/tree/7da5d4a86beaaaba8ef0824ad73cd28a54b3a7a2). The game in this brief is EPOCH. No civilization rules belong in Havoc. The API, targets and tests below are proposals.

**Recommendation.** Start by extracting a synchronous, deterministic tick from Elements. Prove it in Node and a browser worker with no display. Then build First Flame as an independent consumer of that interface on a small, dense terrain grid. Start large-world work only after the small world produces trustworthy results. Keep the current playground operational throughout.

The first useful game decision is whether a person should fetch water, move a fire or avoid a damaged shelter. A game must be able to answer it from fuel, heat, wetness, smoke and traversability at a committed tick, even with no image on screen.

## 1. What the repository already does

Paths and symbols below refer to the audited revision. The [existing roadmap](HAVOC-ROADMAP.md) and [Reality Lab plan](REALITY-LAB.md) remain relevant to the page tools and image import.

| Evidence | Reuse | Change required |
|---|---|---|
| [Elements core](../public/vendor/elements-core.js), `ENGINE(env)`, `init`, `env.on` | Closure-local state, typed arrays, messages, worker and in-process entry points. No DOM walk in the solver. | Export a factory with explicit dependencies. Initializing an empty map currently requires page-shaped owner, layer, box, colour and element data. Move those to a side-view adapter. |
| Same file, `frame`, `render`, `mirror`, `waterSurface`, `checkReleases` | Useful step ordering and activity masks. | A frame requires output buffers, advances one or two steps, increments a frame counter and renders. Drawing consumes the same random stream, wakes physics chunks and affects later scheduling. Split simulation, diagnostics and presentation before adding a headless switch. |
| Same file, `step`, `liquid`, `levelPool`, `heatStep`, `windStep`, `soak`, `burnEdge` | Preserve falling materials, wetting, cooling, fire, smoke and phase transitions for side view. Reuse tested rates and thresholds as calibration inputs. | Down is positive Y. Heat diffuses asymmetrically at one sample per 4×4 cells. Ambient is −3 or −8 depending on snow. Wind is scalar and rain enters at the viewport top. Replace those assumptions in the terrain model. |
| Same file, 32-entry material tables, `MATERIALS`, `UPTAKE`, `PAGE_PROPERTIES` | Existing material identifiers, fracture and uptake behavior. | Loose cell kinds, page properties and special-case reactions are separate. A single grid byte cannot describe soil, water, burning grass and smoke together. Introduce layered fields and a compiled registry. |
| Same file, `CSZ`, `wakeAt`, `heatEffects`, `splitOff`, `stats` | 32×32 wake masks, component searches and per-frame counters. | Allocation is dense. Global heat, pool, texture and count work remains. Redraw flags and simulation work must have separate lifetimes. |
| Same file, `createRigidWorld`, `checkLoads`, `bodyParts`, `reshape`, [glyph physics](../public/vendor/glyph-physics.js) | Support loss, heated fracture, moving fragments, contact impulses, localized collision rebuilds. Matter takes four 1/240 s substeps. | Matter and glyph helpers rely on globals or worker imports. Keep an optional side-view backend. Model top-down loads with explicit support edges and elevations. A map's lower edge cannot anchor a roof. |
| Same file, `encodeSave`, `applySave`, `probe`, `count` | Legacy page persistence, batched queries and command transport. | EFS1 stores changed cell index, type, life and RGB against the starting page. It omits active gases, heat fields, moisture, random state and moving bodies. Probe returns cell IDs only. Add a complete snapshot and semantic queries. |
| [Host](../public/vendor/elements-engine.js), [loader](../public/havoc.js), [director](../public/havoc-director.js) | Page capture, reversible DOM edits, toolbar, sound, input, WebGL/Canvas, transferable buffers and fallback. | Keep these outside the core. The host currently caps time debt and determines simulation pacing. Director emissions depend on page rectangles and random selection. Turn them into explicit commands where applicable. |
| [Otherworld](../public/otherworld.html), [browser test](../scripts/otherworld-browser.cjs) | Already simulates without page capture. The colony supplies arrays, uses a 30 Hz accumulator, calls `ElementsENGINE`, reads the same grid and draws its own palette. | It still allocates frame buffers and assumes synchronous shared array access. Preserve that bridge until batched queries, commands and read views can replace it. Keep its actor logic and clock in the consumer. |
| [Reality Physics](../public/reality-physics.html), [Reality Lab](../public/reality-lab.html), [Intelligence Lab](../public/intelligence-lab.html) | Keep the page bridge and image authoring experiments as distinct consumers. | Convert authored bounds and masks to world inputs at import time. Keep image analysis, CSS pixels, actors and confidence metadata out of the solver. |

The project is a private, no-build JavaScript package. Preserve the browser entry scripts, Classic Physics, Wizard, existing global API and Shift+H/Escape. The new API can ship initially as browser-native ESM with checked declarations. Package publication is a separate decision.

## 2. Evidence from the audit

I ran the two [core tests](../tests/core.test.mjs) and an additional VM probe. The local core and browser adapter matched the audited GitHub blobs. The two other consumers most relevant to migration, Otherworld and Reality Physics, were inspected at the GitHub revision. This audit did not run their browser workflows. The probe used Node 24.24.0 on a Xeon Platinum 8573C, a 64×64 legacy non-rigid world, lights off, seed 12345 and no worker. It measured the synchronous frame call, including core rendering and VM overhead. No GPU or target desktop measurements were taken.

| Observation | Result | Consequence |
|---|---:|---|
| Same seed, inputs and 60 single steps in two isolated VMs | 0 differing material cells | A useful, limited repeatability baseline |
| Same inputs and seed, 60 single-step frames vs 30 double-step frames | 110 differing cells at step 60 | Grouping steps changes gameplay. Investigate shared randomness, frame counters and rendering writes separately. |
| Save immediately after the first mixed frame and restore on the same initial grid | 49 fire cells became 0. 49 material cells differed. | The page save cannot resume a live game fire. |
| Idle frame, 30 warm-up then 120 timed calls, one run | 0.36 ms median, 0.79 ms p95 | Small legacy fixture only |
| Water, oil and fire initial burst, same timing protocol | 1.13 ms median, 3.52 ms p95 | Includes the burst decaying. No inference about a sustained forest fire. |

A second run reproduced both cell differences exactly. Idle median/p95 was 0.61/1.42 ms and mixed median/p95 was 0.92/1.64 ms. The variation is a reason to avoid setting release budgets from this probe.

The reproducible probe is in the appendix. Compare state as well as time. The current seeded test supplies a replacement Math object per VM. Production uses Math.random. Two closures alone do not establish deterministic isolation. Neither benchmark measures the proposed standalone solver or a 60 FPS game.

## 3. Extraction contract

Keep one source of truth for each rule. A suggested dependency direction is shown below.

```mermaid
flowchart TD
  A[Playground and Reality Physics] --> P[Legacy page and frame adapter]
  O[Otherworld] --> P
  P --> C[World state and fixed ticks]
  F[First Flame and game clients] --> G[Versioned world API]
  G --> W[Optional worker transport]
  G --> C
  W --> C
  C --> S[Side-view rules and optional Matter]
  C --> T[Terrain rules]
  S --> M[Material tables]
  T --> M
  C --> D[Committed events and read buffers]
  D --> R[Client renderer and inspector]
```

Implement the shared factory in an import-safe module. A transitional classic-script bridge may expose the factory for existing workers and pages. Keep worker startup code in its own entry so importing the core never installs a message handler. Preserve same-origin asset loading and the no-build launch path. Add an import test in Node with no DOM, canvas, worker globals, clock or injected Math. Keep JS and TypeScript definitions together and type-check a consumer example in CI.

**Tick contract.** A world owns storage, clock, random streams, command queue, IDs, weather, registry and scratch space. An integer tick is authoritative. Use 60 ticks per simulated second initially. Hosts accumulate wall time and request integer steps. A missed display frame can delay presentation. Never silently drop ticks, advance offscreen regions less often, or change physical rates to chase FPS.

1. Validate and order commands by tick, producer ID and sequence. Reject duplicates and late commands with a typed error. Apply weather changes and boundary inputs.
2. Read previous state. Compute water and heat transfers, then moisture, phase change, combustion and smoke in documented order. Use bounded substeps where required for stability.
3. Commit transfers, resolve reactions in stable order, update damage, supports, obstacles and pending work. Publish a monotonically increasing tick and revision.
4. Drain ordered events and serve reads. Rendering, stats, callbacks and repeated reads cannot mutate simulation state. Commands from callbacks target a future tick.

Use per-world seeded integer randomness. Separate weather, reactions and cosmetic streams. For spatial stochastic rules derive samples from seed, tick, coordinates and rule ID so iteration order does not select outcomes. Use integer water and fuel ledgers with carried remainders, fixed traversal and explicit rounding. Test exact replay first on the pinned runtime and ruleset, then across supported engines. Keep optional Matter outside the first deterministic contract until contact order, sleeping, IDs and restore parity are proven. If a requested mode cannot be restored exactly, reject the snapshot explicitly.

**Snapshots.** Version the save schema, API, worker protocol and rules independently. At a tick boundary write dimensions, resolution, seed and stream state, tick, world configuration, registry and rules hashes, active/sleeping regions, fields, weather ramps, structures, damage, scheduled commands, pending transfers, counters and event cursor. Include all future-affecting caches or rebuild deterministically. Exclude canvas, DOM, textures, listeners, timing and presentation state. Validate lengths, bounds, versions and checksums before constructing a new world. Test truncated data and mismatched registries. Keep EFS1 loads on the page path. Never synthesize missing replay history.

## 4. Proposed API v0.1

Illustrative JavaScript for the terrain milestone. The module name is provisional. Reserve the v0.1 contract now and introduce terrain capabilities in phase 2. Use the exported namespace to avoid colliding with window.Havoc. Unsupported models and capabilities fail explicitly until their milestone lands.

```js
import * as Havoc from './havoc/index.js'

const registry = Havoc.defaultRegistry()
registry.registerMaterial({ id: 'demo:pine', extends: 'timber', burnRate: 0.012 })
registry.registerReaction({
  id: 'demo:char', input: 'demo:pine', when: 'fuelExhausted',
  product: 'charcoal', yieldFraction: 0.15, priority: 10
})

const world = Havoc.createWorld({
  orientation: 'top-down', width: 192, height: 128,
  cellSizeM: 1, chunkSize: 64, tickHz: 60, seed: 12345, registry
})
const unsubscribe = world.on('ignited', event => console.log(event.tick, event.x))
world.setWeather({ temperature: 18, wind: { x: 2, y: 0.5 }, humidity: 0.4, rainMmH: 0 })
world.addMaterial('timber', 90, 62)
world.ignite(90, 62)
world.step(1 / 60)
world.addWater(91, 62, 2)
world.stepTicks(60)
const site = world.sample(90, 62)
const checkpoint = world.save()
const resumed = Havoc.restore(checkpoint, { registry })
unsubscribe()
world.dispose()
resumed.dispose()
```

| Contract | Semantics |
|---|---|
| Construction | Integer cell coordinates from (0,0). X east, Y south on terrain. Elevation in metres, positive up. Size independent of canvas pixels. Top-down accepts a constant plane or height field. A change of physical resolution requires an explicit resample. |
| Writes | Commands above enqueue for the next tick. Also support `enqueue({ tick, producer, sequence, commands })`, bulk `setTerrain(rect, fields)`, `placeStructure(definition)` and `damagePart(id, amount)`. Define layer, replacement policy and bounds. Water amounts are litres per cell. Ignition supplies bounded energy and can fail on wet fuel. |
| Time and reads | `step(seconds)` accepts a whole number of ticks within a specified conversion tolerance. Prefer `stepTicks(n)` for replay. Reads return the last committed state. Provide `getTemperature` in °C, `getMoisture` in [0,1], `getMaterial` for the exposed solid, `getWaterDepth` in metres and `sample` for all layers, fuel, smoke, damage and activity. Reject out-of-bounds reads. |
| Events | `on` returns unsubscribe. Emit ignited, extinguished, materialChanged, partDamaged, structureCollapsed and obstructionChanged on transitions only. Include tick, sequence, cell or region, stable part/structure ID where applicable, cause and previous/current values. A partial collapse lists affected parts. Support a cursor for polling and replay deduplication. |
| Data access | `readRegion(rect, fields, destination)`, `sampleMany(points)`, `changesSince(revision)`, `stats()`. Provide material IDs, elevation, water, temperature, moisture, fuel, smoke, damage, occupancy, optional light emission and activity. Include origin, dimensions, stride, scale, type and revision. If history expired require a fresh snapshot. |
| Worker | `createWorkerWorld(config)` returns an async proxy. Send commands and steps as batches. Acknowledgments identify world, generation, request and committed tick. Queries are promises or local reads from explicitly dated snapshots. Worker owns mutable memory. Transfer pooled copies, never live state. Backpressure coalesces visual updates only. Dispose cancels pending requests and rejects stale replies. |

Canvas may map IDs to colours. WebGL can upload dirty rectangles. Three.js can consume elevation tiles and part transforms. An isometric adapter projects the same cells and inverse-picks the ground. Pixel art and custom engines own sprites and palettes. Gameplay radiation uses thermal fields, never rendered light. Expose emission independently for clients that compute lighting themselves.

## 5. Environmental models and materials

| Model | Gravity and water | Heat, smoke and solids |
|---|---|---|
| Side view | Preserve vertical acceleration, falling cells, tilt, buoyancy and displacement. | Retain rising gases, vertical heat bias, legacy wetting and optional Matter. Characterize changes before migrating. |
| Top-down | Gravity points into the ground. Accumulate depth, infiltrate, flow down differences in surface height. Flat terrain still levels unequal depths. | Conduct symmetrically in the map plane. Wind advects smoke and biases heat transfer. Vertical rise becomes a separate plume loss. Parts load lower supports. |
| Heightmap 2.5D | Add elevation, slopes, channels and spill heights to top-down. | Use height differences and barriers for exposure, stability and movement. A single height cannot represent stacked interiors. Use explicit deck links later. |
| Isometric | Presentation of top-down or heightmap coordinates. | Projection, zoom, draw order and camera rotation have no effect on wind, support or tick order. |

**Water balance.** Store substrate, vegetation, structures, surface water, pore water, ice/snow and atmospheric smoke separately. Compute each shared face once using elevation plus depth. Bound outflow by available volume and conductance. Apply paired deltas simultaneously. One millimetre of rain on one square metre contributes one litre. Log external inflow, outflow, evaporation and precipitation. Cap uptake by water available, remaining pore volume and material uptake per second. Drain by permeability. Use persistent thresholds for mud and a lower threshold to dry back to soil. Wetness influences ignition continuously. Distinguish cosmetic surface dampness from bulk saturation.

**Weather and fire.** Use vector wind in m/s, air temperature, relative humidity, precipitation rate and explicit transition duration in ticks. Weather may ramp from a deterministic seasonal schedule supplied by the host. Cool toward ambient, limit evaporation by heat and humidity, remove latent heat and preserve mass across freezing and thawing. Add hysteresis near zero. Limit conduction and short-range radiation by energy available. Account for moisture loss before ignition. Sustained heat, fuel and exposure drive smouldering, flaming, charcoal and ash. Cap fuel consumption per tick. Advect smoke downwind with dispersion and decay. Include heat and smoke from unloaded neighbors in boundary exchanges. Accelerated demo time must advance the same rules.

**Registry.** Use namespaced string IDs at the API and a frozen, canonically sorted ID table with Uint16 indices internally. Keep a translation table for legacy numeric codes, including wood → timber. Validate units, bounds, inheritance cycles, duplicate IDs, unknown products and competing reaction priority. Compile immutable per-property arrays once per registry. Sort matching rules by priority then stable ID, reserve inputs and cap reaction chains per tick. Defer secondary reactions to the next tick. Support declarative custom rules without arbitrary callbacks in worker saves. Resolve custom registries by content hash on restore.

| Property group | Proposed fields and units |
|---|---|
| Mechanical | density kg/m³, hardness and structural strength in Pa, fracture profile, support capacity N |
| Thermal | conductivity W/(m·K), heat capacity J/(kg·K), ignition and melting temperatures °C, phase products |
| Moisture | retention capacity L/m² for a defined layer thickness, absorption and effective permeability mm/h, drainage and saturation thresholds |
| Combustion | flammability [0,1], fuel capacity kg/m², burn rate kg/(m²·s), energy yield J/kg, smoke and solid reaction products with yield fractions |

Start with grass, soil, sand, stone, timber, leaves, thatch, water and charcoal, plus internal air, smoke and ash. Trees combine timber and leaves. Add mud, clay, ice and snow with the water cycle. Add coal, copper, bronze, iron, steel and concrete with tested thermal and mechanical profiles. Record which defaults are gameplay tuning. Alloy recipes and technology prerequisites stay in the game.

**Buildings.** Represent foundations, posts, beams, walls and roof sections as stable parts with support links. Recompute the affected connected component when burning, flooding, fracture or removal changes strength. Propagate loads to anchors, accumulate overload over multiple ticks, then detach unsupported sections. Retain standing neighbors and create persistent rubble with a material and footprint. Update collision bounds and obstruction deltas in the same commit. The game determines agent clearance and path cost. First Flame needs a small acyclic shelter graph. Test redundant supports, cycles, compound fracture and large settlements separately before generalizing.

## 6. Large worlds and performance risks

Use a dense reference solver for the first terrain map. Expose chunk boundaries from the start. Compare 32, 64 and 128 cell tiles with the same inputs before choosing a default. A single 4096² Float32 field costs 64 MiB. Twelve such fields cost 768 MiB before scratch buffers, colliders and render copies. That arithmetic rules out blindly cloning page arrays for every settlement.

| Risk | Approach and release gate |
|---|---|
| Boundary artifacts or double flow | Use sparse chunk lookup with dense arrays within each chunk. Read a halo wide enough for the rule or subdivide long moves. Give each shared face one owner. Exchange flux, heat, smoke, fire and support updates before commit. Compare a river, fire and shelter straddling seams against the dense reference. Reverse traversal and vary chunk size. |
| A sleeping settlement stops evolving | Sleep only at equilibrium with no pending transfers. Wake on inputs, neighboring change, weather or scheduled thresholds. Store next due tick, summary and pending work. Integrate predictable background drying analytically or replay deferred ticks before observable interactions. Eviction persists authoritative state. Missing active neighbors must load or stall the commit. |
| Camera-dependent gameplay | Base activity on simulation state and scheduled events. Use distance to camera only for rendering. Test identical logs with the camera fixed, moving, absent and at different quality settings. Require equal committed state and gameplay events. |
| Pressure to skip expensive ticks | Budget work units deterministically and resume unfinished phases. Publish only complete ticks. Wall-clock budgets may yield tasks. Expose backlog and lag. Degrade visual detail first. Keep worker ordering stable and test one worker against partitioned execution. |
| Multiresolution drift | First vary visual resolution only. Later test coarse background water and fuel ledgers with conserved totals, stable promotion rules and exact boundary reconciliation. If gameplay events diverge from reference, restrict approximation to cosmetic fields or version it as a distinct ruleset. |
| CPU, transfer and GC spikes | Avoid per-cell objects, repeated full-grid stats, sorting whole pools and reconstructing unchanged geometry. Use active lists, pooled deltas and revisioned buffers. Measure worker overhead before adding shared memory, WebAssembly, GPU simulation or multiple workers. |

EPOCH owns its thousands of agents, settlement inventories, AI and pathfinding. Batch occupancy changes and queries. Benchmark 1,000 and 10,000 agent queries separately. Keep authoritative environmental updates independent of entity visibility.

## 7. Delivery sequence

Each row is a review boundary. Preserve existing behavior behind the legacy entry point. A failed parity gate keeps callers on their current adapter.

| Order | Deliverable | Exit condition |
|---|---|---|
| 0 · Characterize | Freeze the audited revision, capture command traces, baseline water balance, heat, fire, pause, reset, restore and worker transfer costs. Turn the probe into tests of the new contract. | Reproduce both divergences on legacy code. Record expected differences when random streams are separated. No gameplay changes. |
| 1A · Standalone tick | Extract per-world state, command handling and a step-only side-view path for water, sand, heat, fire and smoke. Inject optional dependencies. Move frame-based decisions to ticks and decouple visual activity and RNG. | Run two interleaved worlds in Node without browser globals, page arrays or image buffers supplied by callers. Compare 600 ticks alone vs interleaved, grouped vs individual ticks, rendering on/off, and repeated reads. Destroy one world without affecting the other. |
| 1B · Core v0.1 | Ship ESM entry, declarations, worker adapter, events, complete snapshots for supported rules, import examples and compatibility tests. | At 10,000 ticks compare per-tick state hashes and ordered event traces between Node, browser and worker on supported runtimes. Restore at tick 317 during fire and flooding. Check the next 1,000 ticks against uninterrupted execution. Reject invalid saves. Verify legacy playground, labs and Otherworld. |
| 2 · Terrain slice | Add a dense top-down model with elevation, the initial registry, depth flow, absorption, vector wind, rain, fuel, smoke and localized shelter damage. | Headless First Flame fixtures pass. A custom material and reaction work in both transports. No map-wide streaming, city AI or general 3D requirement. |
| 3 · First Flame | Add a standalone page, Canvas renderer, inspector, save slot and browser automation. Use only public exports. | All gates in section 8 pass. Demonstrate live, headless and restored runs with the same command log. This is the first EPOCH integration checkpoint. |
| 4 · Scale | Add sparse residency, sleeping, dirty updates, bounded scheduling, background processing and seam tests. Measure each against the dense implementation. | Camera and quality parity, stable memory on churn, water conservation and benchmark report. Gate multiresolution separately. |
| 5 · Broaden and stabilize | Seasonal cycles, phase changes, full material catalog, complex structural graphs, isometric sample and additional renderer adapters. | Versioned migrations, documented support matrix, TypeScript consumer tests and measured hardware budgets before proposing v1. |

**First implementation change.** Land a test-only replay fixture and isolate a single tick behind the existing frame wrapper. Keep all current page outputs. Add a headless import smoke test with the first exported factory. Avoid moving the whole 3,800-line file while changing its behavior. Review the first diff before expanding the API.

**Migration.** Keep window.Havoc, ElementsWorld.create, ElementsENGINE and the legacy worker envelope. Map legacy paint/probe coordinates through the adapter. Use a feature flag for side-by-side traces, with an immediate fallback. Move Otherworld from shared grid access to a synchronous read view first. Move it to worker snapshots only after actor timing tests pass. Keep Reality Physics on its current global bridge until parity. Every change runs npm test and npm run test:browser, including collapse, lab, letters, rigid and Otherworld. Add explicit image import, resize, restore, teardown, worker failure, Classic Physics and Wizard smoke coverage. The existing test glob excludes tests/elements-core.spec.mjs. Count only executed checks.

## 8. First Flame acceptance contract

Proposed tuning gates, subject to playtesting. Use a 192×128 map, one metre per cell, seed 12345, 60 ticks/s and a checked-in terrain fixture. Put a descending river across x=64 and x=128, with a shallow basin, a dry grass strip, trees, rocks, a stone-ringed campfire with one opening and a timber shelter with independently supported roof bays. Provide isolated variants for comparisons. Use wind, temperature, humidity, rain, pause, single-step, reset, save and reload controls. Include a scripted replay and an inspector for selected cell data, active cells/chunks, tick cost and worker lag.

| ID | Action | Pass condition |
|---|---|---|
| F01 · Public client | Run the same fixture in Node and the standalone page. Pan, zoom and disable drawing for half a run. | No private vendor imports, raw grid access or pixel reads. Equal state and events at tick 3,600. Inspecting the same cell reports matching values. |
| F02 · Fuel | Light a dry isolated timber pile with 10 seconds of configured fuel. | Fuel falls over multiple ticks, remains positive at 1 second and reaches zero by 15 seconds. Exactly one ignition and extinction. Persist charcoal or ash. No negative fuel. |
| F03 · Spread | Place a dry grass strip through the opening and a control behind a stone gap wider than the heat radius. Run 60 seconds. | Adjacent grass ignites after a delay of at least 1 second and before 60 seconds. Stone never burns. No ignition across the control gap. |
| F04 · Wind | Run symmetric grass and smoke fixtures with east and west winds of 3 m/s, then calm. | At 5 seconds the smoke centroid shifts with wind. Across 10 fixed seeds, median ignition time is shorter downwind than upwind, reversing with wind. |
| F05 · Rain | At stable burn, ramp rain from 0 to 60 mm/h over 10 seconds on exposed small kindling. Compare a dry control with at least 90 seconds of fuel. | No extinction on the first tick. Wet case cools and goes out within 60 seconds of rain onset with fuel remaining. Dry case continues. No repeated extinction events. |
| F06 · Wet wood | Apply an identical finite ignition pulse to timber at moisture 0.1 and 0.85. Then dry the second sample and retry. | Dry timber catches within 5 seconds. Wet timber stays unlit for 10 seconds and can ignite after drying. |
| F07 · Soil | Add 5 L to a sealed 1 m² soil cell with 10 L free capacity and a 0.1 L/s uptake cap. Disable evaporation and drainage. | First tick absorbs at most 0.1/60 L plus one storage quantum. At 10 seconds pore water is 1 L within one quantum. Surface plus pore water stays 5 L. Adjacent isolated cells stay dry. |
| F08 · River | Introduce a metered upstream inflow. Fill a basin with a raised outlet. Close inflow and observe settling. | Water crosses both seams, remains below the outlet until overtopping, and never flows uphill against hydraulic head. Stored water plus sinks and outflow equals initial volume plus input within one ledger quantum. |
| F09 · Shelter | Burn one post to failure while protecting the second bay. | Local damage precedes failure. Only the affected roof section falls. Rubble remains. Collision and navigation deltas share the collapse tick and the unaffected bay stays usable. |
| F10 · Persistence | Save with fire, moving water, a weather ramp and a damaged post. Reload in a fresh browser session and run 1,000 more ticks. | Equal state hashes and subsequent ordered events to an uninterrupted run. No duplicate events. Corrupt data leaves the live world intact. |
| F11 · Lifecycle | Pause, single-step, reset and dispose repeatedly. Repeat with worker disabled. | Pause advances zero ticks, single-step advances one, reset reproduces initial state. No orphan workers, duplicate listeners or stale responses. Inspector shows tick, fuel, material, temperature, moisture, water depth, activity and performance. |

## 9. Benchmark plan and proposed budgets

Build a CLI for headless ticks and a browser runner for worker and presentation costs. Store fixture version, commit, rules digest, seed, runtime, CPU/GPU, OS, resolution and raw samples in JSON. Use seeds 12345, 12346 and 12347, warm up 300 ticks and sample 1,800 ticks per seed, five runs each. Use repeatable command schedules during measurement. Report active and quiet periods separately. Fail a comparison if the intended workload silently vanishes.

| Workload | Proposed fixture and correctness check |
|---|---|
| Idle | 192×128 equilibrium, no commands. Verify sleeping and no state drift. |
| Forest fire | 512², 70% dry vegetation, central ignition and wind reversal. Record burnt area and spread times. |
| River | 512×256, metered inlet and outlet across eight 64-cell chunks. Check balance and downstream flow. |
| Heavy rain | 512², 60 mm/h over mixed permeability. Track uptake and runoff. |
| Flood | 512², breach a levee after warm-up. Track peak depth and flooded area. |
| Burning buildings | 32 shelters on a 512² map. Ignite eight at fixed ticks. Record ignition and failure order. |
| Collapse | 64 linked sections. Remove alternating supports. Measure worst tick, collider revisions and blocked cells. |
| Large inactive world | 4096² logical cells, four active 64² tiles. Stream across 1,000 tile loads and evictions. Measure resident memory and wake latency. |
| Concurrent regions | 1, 4 and 16 active 128² regions. Compare single and partitioned scheduling, background catch-up and event hashes. |

Report p50/p95/p99 and max tick milliseconds, sustained ticks/s, active cells and chunks, resident vs logical chunks, typed-array bytes, peak heap/RSS and post-disposal growth. Record worker payload bytes, send-to-ack latency, worker compute time, queue depth and main-thread time separately. Compare no renderer, Canvas and WebGL at matched inputs. Report display frame intervals, missed frames and a trace with a representative AI/pathfinding load.

**Planning targets, unmeasured.** On a Ryzen 7 7700X and RX580 8 GB at 1080p, start with 16.67 ms per displayed frame, worker simulation p95 ≤4 ms/tick and p99 ≤8 ms on First Flame, main-thread Havoc work p95 ≤1 ms/frame and no growing simulation queue. Reserve the remaining frame budget for the host and measure total display pacing with the game running. Worker time can overlap rendering. Revisit targets after profiling. A desktop GPU cannot solve a CPU-bound simulation or a saturated message queue.

## Appendix · Reproduce the legacy probe

Run from the audited repository root. This diagnostic uses the same VM technique as the current tests. It deliberately exercises the legacy frame path. Timing will vary.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';

const source = readFileSync(new URL('./public/vendor/elements-core.js', import.meta.url), 'utf8');
function world(saved,seed=12345) {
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
  send({t:'init',saved,gen:1,W,H,grid,colR:new Uint8Array(N),colG:new Uint8Array(N),colB:new Uint8Array(N),owner:new Uint16Array(N),layer:new Uint8Array(N),boxOf:new Uint16Array(N),boxCol:[],bodyBg:[12,17,28],els:[]});
  const bufs={buf:new ArrayBuffer(N*4),lbuf:new ArrayBuffer(N*4),ov:new ArrayBuffer(N*4),heat:new ArrayBuffer(N*4),solid:new ArrayBuffer(N)};
  return {grid,send,frame(input=[],steps=1){return send({t:'frame',steps,gen:1,bufs,view:{top:0,viewH:H},input});},count(m){return send({t:'count',id:1,m,rect:[0,0,W,H]}).n;}};
}
const start=[['spawn',30,10,2,5,1,0,1],['spawn',30,25,8,5,1,0,1],['spawn',35,35,4,4,1,30,50]];
const diff=(a,b)=>a.grid.reduce((n,v,i)=>n+(v!==b.grid[i]),0);
let a=world(),b=world(),c=world();
for(let i=0;i<60;i++){a.frame(i?[]:start);c.frame(i?[]:start);if(i%2===0)b.frame(i?[]:start,2)}
console.log('different cells',diff(a,c),diff(a,b),a.send({t:'stats'}).data.simulationSteps,b.send({t:'stats'}).data.simulationSteps);
const d=world();d.frame(start);const e=world(d.send({t:'save'}).data);console.log('fire',d.count(4),e.count(4),'different cells after restore',diff(d,e));
for(const input of [[],start]){let x=world(),ms=[];for(let i=0;i<150;i++){let t=performance.now();x.frame(i?[]:input);if(i>=30)ms.push(performance.now()-t)}ms.sort((a,b)=>a-b);console.log('p50 p95',ms[59],ms[113])}
JS
```
