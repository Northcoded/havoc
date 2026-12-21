# Havoc — backlog and engineering handoff

## Release requirement · Original Havoc

Every feature delivered in the destruction overlay or shared engine must have a working representation in original Havoc. This applies to new APIs, simulation rules, experiments, diagnostics and performance improvements. Keep game-specific decisions outside the engine.

- Use the feature directly on the destructible page where applicable. For capabilities that need a separate world, provide an interactive example inside the original overlay and label its scope. A separate game, link, standalone lab or API alone is insufficient.
- Reuse the same code path as the feature being demonstrated. Keep advanced controls optional, preserve existing tools and restore the page on exit.
- For each change, document how to reach it from the original toolbar, what the user can observe and which automated check verifies it. Verify launch, interaction and cleanup before release.
- See [the integration matrix](docs/STANDALONE-CORE.md#original-havoc) for the current controls.


Last updated 2026-12-19. Read this before changing the engine. This is the continuity document for a dedicated Havoc development chat.

## Streams and burning paper (2026-12-19)

- Moving the water brush deposits a continuous stream. A held brush concentrates water near the centre. A vertical jet stays light along its length. The pool tint is slightly lighter with the same opacity curve.
- Smouldering areas emit fewer sparks and heat nearby fibres over a smaller area. Contact with water extinguishes individual embers on a loose sheet. Curling is visual shading. The paper tear, fall and collision shape changes are physical.
- Unframed paper can release after 46% loss. A thin scorched section carrying a load can tear sooner. Shot damage uses a narrow irregular edge with exposed fibres.
- The engine skips movement checks inside full pools, combines wet contact scans and only rebuilds burnt collision geometry after material loss. Recheck collapse speed and water colour on the target desktop.

## Runoff and impacts (2026-12-19)

- Water searches up to 24 clear cells along a ledge for the nearest drop. A thin film travels up to three cells per step, or five under pressure. The renderer preserves ledges beneath shallow films and reduces the tint on submerged fragments.
- Water cools the point of contact and up to three more connected burning fibres. A gap or stone wall stops it. The hiss is limited to one event per ten simulation steps. Wide firelight is reduced by 45% in both renderers for material-aware scenes.
- Paper shots have one main tear axis. Hard impacts can split large fragments a second time. Metal bounces less and grounded chips crumble after sustained pressure. Weight dimensions and mass stay fixed.
- Check the water tint, hiss volume and collapse speed on the target desktop after redeploying.

## Material behaviour (2026-12-19)

- Firelight varies with the fuel and the life of the burning edge. Loose pieces exchange heat through actual contacts. Smoke uses the local flow field and fades with density.
- Paper and wood lose strength when scorched or damp. A soaked strip of torn paper can part under a hanging load. Moisture moves with sagging material. Unbroken surfaces still need sustained water contact to darken.
- Shoot follows the grain on timber. Glass edges catch light as the piece turns. Paper edges use highlights and shadows to suggest curling. Fixed metal has shaded impact marks, and loose metal retains physical deformation.
- The water colour is less saturated. Shallow water transmits more of the background and reflections preserve transparency. Validate the visual balance on the target desktop.

## Letter contacts and fracture (2026-12-19)

- Detached letters use merged ink runs in Elements and standalone Physics. Very detailed outlines are coarsened to at most 24 rectangles. Standalone letters under 16 px tall or 4 px wide retain the cheap box. Whole words and general debris still use their previous collision shapes.
- Rigid splits pass translation and spin to each piece and separate the pieces according to material and mass. The impulses balance at the split. Later convex hull contacts can still change the motion.

## Recording follow-up

Transparent hairline dividers no longer support rigid bodies. Solid cards still carry loads. Repeated dents and pulls blend toward a bounded shape. The creeping burn spreads more slowly and small fragments emit fewer flames. The tuck-away toolbar has larger controls and visible keyboard focus.

## Laboratory on the shared solver (2026-12-17)

- [x] All 13 laboratory experiments run on the shared Matter solver. Dominoes topple down the row, the load-bearing beam falls when its post is removed, and uneven heat breaks glass into shards.
- [x] Bodies weigh more inside Matter, by the square root of their density. Its friction is not scaled by mass, so light small-cell bodies jammed, and true steel-to-timber ratios never came to rest. Damage and buoyancy still use real density.
- [x] Each simulation step is four short Matter steps. Only real impacts bounce, and a body resting on something and going nowhere is calmed unless a moving one of similar weight touches it. Impact speed is measured where bodies touch.
- [x] Impact damage is shared by mass: a splinter no longer crushes a steel block.
- [x] Water levels across a whole pool, and a resting body no longer pumps water over itself. The timber basin settles to within a cell or two.
- [x] Stopping a world answers its outstanding stats, count and probe requests with null. They used to hang or take the next world's answer, which could leave Run stuck.
- [x] Removed `unified-world.js` and `tool-registry.js`, which no page loaded. The toolbar lives in `elements-engine.js`. Later sections that mention them are history.
- [x] `npm run test:browser` plays the playground and every experiment. The Container image workflow publishes only after it passes.
- [x] Structures carry load. A span too long for its depth, or too heavily loaded, cracks from the stretched side until it parts, and a piece that no longer balances on its posts falls.
- [x] Run removes the post in Loaded timber and Load-bearing structure after two seconds, unless the stage is touched first. The timber post is a loose body, and the other posts stand on the floor, so nothing hangs in the air.
- [x] Loose ice falls in one piece and melts away. Ice attached to the page or a wire stays.
- [x] Water runs off floating bodies, and letters on a loose block keep the surface behind them.
- [x] Burning creeps. Pictures and cards brown, blacken and burn from a glowing edge that climbs faster than it sinks and follows uneven fuel. The rest stays at full resolution until the fire arrives. Water stops it, metal, stone and glass don't burn.
- [x] Burnt-out places keep the glow of the fire, and loose pieces are drawn without hairlines between their cells.
- [x] Water moves aside for a sinking body and swells beside it.
- [x] Loose pieces burn from the same creeping edge. They lose weight, change outline and part where the fire goes through. The owner likes the crumbs: keep bits of the picture falling, piling up and smouldering.
- [x] Shots tear paper and cards raggedly where they hit: the torn pieces keep their picture and any fire, fall in front of the page with pale torn edges, and fling crumbs. Panels crack along an uneven line through the hit; metal dents.
- [x] Water soaks down through piles of crumbs and ash and puts out fire buried in them or under water. Wet crumbs don't catch again until they dry.
- [x] Speed: a piece lying still is no longer worked out or redrawn cell by cell every frame, and only the parts of the page that changed are described to the renderer. Heavy scenes (loose pieces, water and snow) take about half the time they did.
- [x] Small chips under something a thousand times heavier are ground to crumbs, so a block can't roll on them forever.
- [x] Desktop toolbar stands down the left edge (phones keep the bottom bar); the laboratory moves over to make room.
- [x] Water: settled water keeps still; the surface is drawn at the average height of its neighbours with a bright line; ripples travel from drops, splashes and pieces landing; pools reflect what is above them (only things, not empty air), bent by the ripples; pieces under water are tinted by it, bluer the deeper.
- [x] Water: thin films on ledges are glossy with a glint sliding along; falling water is paler the faster, in streaks that travel with it; lone drops bead up bright.
- [x] The left toolbar tucks away into a slim tab (remembered for the session) and comes back with a click.
- [x] Fracture on the page cracks it where it is hit (size from the slider) and drops the shards cracked loose, instead of tearing the whole card off. Laser heat scorches smoothly (it used to char every other cell, a grid of dots). Cut is a knife: drag to cut a thin line; the cut pixels drop in their own colours and a piece cut free falls.
- [x] A shot's creeping fire is held by a fireproof ring for a while (the damp ring dried out in the heat and one hole in three could spread across a picture). Splash spray and lone drops are see-through; streaks only on thin falling streams, not inside a mass of water.
- [x] Sagging: decks and beams on posts bend under their own weight and what they carry before they crack, a cell per column at a time, keeping their picture; unloaded columns spring back. Falling drizzle (cooled steam) and spray are fainter.
- [x] Image build uses Docker login v4 / build-push v7 (Node 24).
- [x] The world runs on real time: below 60 frames a second a frame takes two steps, so water and fire no longer move in slow motion on slower machines (the lab's slow speeds still step once a frame).
- [x] Damp paper is drawn darker until it dries (a soft cell-sized mask over the page). Four public-domain photos on the playground to wreck: coffee and a cat (CC0), a Falcon 9 launch (SpaceX, public domain), the Hubble deep field (NASA, public domain).
- [x] Paper wicks water: wherever water touches a card it soaks there and the damp spreads through it (fast in paper, slowly in wood, not in glass, metal, stone or plastic); a burning edge beside damp paper goes out at once. Only still pools reflect; one-cell jets are drawn as spray.
- [x] Phones: picking a physical tool tucks the tool sheet away and keeps the tool and a size slider on the bar; the sheet is shorter. Scrolled down the playground, an "Unleash here" button follows, so the world starts where you are. The laboratory puts its stage first.
- [x] Shoot aims with a red reticle (cursor on computers, a brief mark where a finger taps). On paper and cards it burns a hole the size of the slider: its pixels drop out, the lip glows and creeps a little way before it goes out. Glass and stone still crack, metal dents.
- [x] Blast bursts pictures into their own pixels out to a ragged edge; torn and shot pictures drop every removed cell as its own colour, nothing vanishes. Grains keep the picture's colour.

## Main playground update — persistent letters

This section supersedes the older migration status for the standalone playground. The main page opts into a Matter world inside Elements via data-havoc-rigid. Context starts Off to make the scene reproducible. Choose Living World for contextual generation. Every laboratory experiment opts in as well. Ambient effects and Desk retain the existing solver.

- [x] Shoot detaches the hit word as individual textured glyphs. Physics and Elements share the letter body factory and shatter impulse. Elements keeps Range capture, word membership, material cells and the texture atlas. Matter owns detached motion and contacts until consumption. The temporary SURF footprint exists only during cellular updates.
- [x] Weight, Grab and Black hole share this registry. Water affects drag and lift, fire darkens and consumes fuel, and snow can rest on released ink. Run npm test and npm run test:browser.
- [ ] Profile the RX580 after deployment. Cloud headless Chromium at 1280×800 measured 30.8 simulation steps/s for four letters and 31.3 during a black hole ending with 50 bodies. These are short samples, not display FPS. Profile terrain reconciliation, grid scans and texture transfers under sustained load.
- [ ] Improve rectangular contact bounds and the approximation of fluid volume. Test overlapped panels, typography, clipping, long sessions, mobile controls, resize and cross-mode persistence. Static lettering currently supports cells but is excluded from Matter terrain.
## Loaded timber and material damage

- [x] In the laboratory, run Loaded timber • glass • water. Remove timber post after the steel and beam settle. Matter contact with glazing releases textured shards. A sealed pool exchanges displaced cells with the surface. Passive evaporation and ecosystem growth are off in this experiment so water changes can be measured. Thermal reactions remain available.
- [x] The playground and loaded timber experiment group tools under Physical tools, Destruction, Materials, Environment and Experimental forces. Playground intensity, context, rendering and Classic Physics are under Settings. Classic Physics still rebuilds the scene.
- [x] Dent transforms local surface coordinates and updates the Matter hull. Impact, compression and sustained pulls use material-dependent strain. Fracture partitions original texture samples between new bodies. The renderer caches unchanged fragment surfaces.
- [x] Run npm test, then npm run test:browser. Set CHROMIUM_PATH to use system Chromium.
- [ ] Test hardware performance, mobile trays, repeated rebuilds and long-running fracture. Further optimize cell scans and large texture transfers. Cloud Chromium still falls below the target during collapse.
- [ ] Improve concave contacts, pressure and lateral water transport, angular momentum at fracture, long-term fatigue and elastic recovery. Current deformation is bounded plastic strain with a convex collision hull. Flank waterline sampling approximates immersion. Displacement counts are cumulative exchanges, not volume.
- [ ] Continue original image breakup, branching cracks, optical lensing and stretching.

## Vision and owner preferences
Havoc is a beautiful, playful, physically simulated world that happens to contain a real web application. Inspired by Noita and Teardown: realistic pixel materials, natural falling and settling, surprising emergent interactions, magical tools, excellent animation, sound and lighting. The owner spent substantial time developing Ember & Frost and wants its material reactions preserved and deepened, not replaced. Rainbow holographic physical objects were an experiment the owner dislikes; favor translucent glass, sharp shards, realistic material colors and pixel debris. No scores, obligations, pressure or intrusive effects. Preserve optional play, reduced motion, reversibility and ordinary app performance.

## Current state and source of truth
- New repository nickmackenzie1/havoc, initial import commit 8e64c6994a97a2960cbf7438ec1b0bdd2a3a5b84. The playground and lab run standalone; not a published library yet.
- Desk source nickmackenzie1/cadence remains production authority until parity and integration pass. Do not remove its existing files prematurely.
- Imported public/vendor/{elements-core,elements-engine,havoc-engine,havoc-fight}.js, public/plugins/{havoc,havoc-fight}.js, tests/elements-core.spec.mjs and docs/HAVOC-ROADMAP.md.
- Desk v0.49.19 commit f4eb46382aa3ed3f5c386535dbd902c07b4719d3 is the latest known correction at handoff; verify current heads and CI before assuming parity.
- Desk CI run 49362924758: both new seeded tests passed, typecheck and two shards passed; first shard 64 passed, tilt-to-pour failed all three attempts (right-minus-left water counts 15,48,28 vs >60). Release blocked. v0.49.19 preserves downhill horizontal flow under tilt, syntax checked only; verify CI. Do not lower test threshold to hide regression.
- Earlier harness falsely reported stationary water because performance API was absent and stale frame masked error. Harness now captures all messages and rejects errors/stale frames. Equivalent direct tests and actual CI passed.
- Desk version bump required on every Desk push, retain internal cadence identifiers. Stable promotion only after green CI. LAN-only, no public exposure, no Tailscale/Cloudflare; existing private VPN arrangement. Never commit secrets. New library versioning independent.

## P0 — extract and stabilize
- [ ] Check Desk latest CI and exact source revisions; resolve tilt regression before declaring baseline.
- [ ] Inventory all imports, dynamic script/worker URLs, CSS, images, audio, Matter.js and third-party licenses; bring across required assets with attribution. Audit public repo for secrets/private app data. Do not invent a license for owner code.
- [ ] Inspect Desk plugin API, CadenceFX, CadenceTilt, settings, theme tokens, image proxy, remote controller routes, DOM selectors and page restoration. Separate generic engine from host adapter; preserve behavior first.
- [ ] Establish package.json, lockfile, CI, standalone test runner and browser integration tests. Keep JS, framework-independent, no server dependency for local play.
- [ ] Create standalone playground with real sample cards, text, images, buttons, scroll areas, ledges, glass/wood/stone, material lab, weather lab, boss arena, FPS and profiling.
- [ ] Provide ESM API and bundled browser distribution, local worker/assets with configurable base URL, explicit mount/start/stop/reset/dispose; lazy-load when enabled. Proposed API new Havoc({target:document.body,physics:true,elements:true,weather:true,wizard:true,shortcut:'Shift+H',theme:'auto'}); not implemented yet.
- [ ] Host adapters handle commands, settings, theme, optional remote server, image proxy, exclusion zones and lifecycle. Never mutate app data; restore DOM and listeners on exit, navigation, resize and unmount.
- [ ] Versioned package releases, pinned versions and lockfiles; automate dependency PRs via Renovate/Dependabot and host CI. For Desk no-build deployment provide vendored release assets or build-time copy. No unversioned remote runtime script. Offline/LAN support. Do not auto-deploy broken updates.
- [ ] Migrate Desk first with parity tests, then Music, Mailbox, Request. Only then retire duplicate engine sources; central repo becomes sole authority.

## Existing engine — preserve
Matter.js bodies, text breaks into letters, cards tumble, images burst into colored pixels, cracks/craters/soot/dents, black holes, bombs with fuse, vacuum, fan, volcano, touch gestures, optional tilt, mobile remote. Fixed timestep/interpolation, collision audio, floating words, burning/dissolving page, water/lava forces. Elements cellular engine Ember & Frost v5: worker/fallback, WebGL/Canvas, heat, wind, chunk sleep, equalization, splash arcs, dynamic lights. Materials include sand, water, ice, fire, wood, steam, stone, oil, lava, ember, ash, smoke, snow, glass, wire, bulb, plant, acid, fume, powder, pixel, drip, kelp, lily pad, holo, fireworks, lightning. Aquatic ecosystems: kelp, fish, frogs, flowering pads. Wizard: dragon, vampire cat, Blobby, skeleton, big baby (milk), graveyard, Old Clinker; spells, autoplay/manual, rounds. Preserve original tools and Shift+H.

## Known fixes and technical debt
- [ ] Physics/Elements mode switch currently stops/restarts engines; preserve world state across modes. Standalone Elements resize resets; ambient remap preserves loose matter. Fix resize/navigation without losing material.
- [x] Worker pending stats/probe/count/life/fish requests need explicit cancellation on stop; reject/settle stale requests.
- [ ] Universal plugin teardown needed. Desk v0.49.8 deduped observer/discovery interval, guarded async discovery, cleared timers; verify disable/unmount cleanup.
- [ ] Remote controller currently broadcasts to all hosts; add explicit session pairing, expiry, per-session rate limits and optional server adapter. Keep LAN-only and auth.
- [ ] Audit remaining rainbow holo material and unused holoSheet code. Preserve internal compatibility IDs until migration; realistic glass replacement already started in rigid renderer.
- [ ] Audit recent changes for performance and behavior: wakeAt both swap endpoints may be expensive (optimize cross-chunk if measured); heatTo toward 100 on steam creation can warm cold cells; test thermodynamics. Water spread 5→8 and fallback direction changed; tilt correction pending CI.
- [ ] Verify actual browser visuals and performance of all recent tuning; no claim of full visual validation yet.
- [ ] Improve shatterPane inherited linear/angular momentum, nonuniform fracture and material-specific mass/friction/restitution. Current pane triangle shards still use random radial kicks.
- [ ] Shared controls and lifecycle across modes; update stale boss descriptions where found.

## Phase 1 — Foundations
Seeded deterministic scenarios, material conservation accounting for intended evaporation/reactions, benchmark step/render time, frame pacing, memory, idle CPU, long sessions and resize. Test gravity, oil buoyancy, water equalization and tilt, lava+water steam/stone, fire+water extinguishing, combustion and fuel, ice/snow melt/freeze, steam condensation, acid corrosion, plant growth, electricity, fish/kelp, bombs, glass, restore, touch, remote and all bosses. Preserve existing browser tests from Desk tests/havoc-fight.spec.mjs, havoc-life.spec.mjs and relevant platform tests, adapting host fixtures. Profile before optimizing.

## Phase 2 — Light
- [ ] Material-aware shadows, occlusion, directional highlights, contact shadows, reflected colored light, subtle ambient occlusion, fire illuminating underside of falling cards, lava through smoke, glass reflecting flames.
- [ ] Prototype radiance cascades (2D global illumination) behind opt-in flag; compare existing coarse light sweep. Avoid broad muddy orange haze, preserve crisp pixels, use tone mapping and material opacity.
- [ ] Christmas lights illuminate falling flakes and accumulated snow with actual bulb colors; snow builds naturally on surfaces, sags, trickles off edges, melts near warm bulbs, forms icicles. Recent changes include gradual wire sag, cached bulb-colored flake glows, static exposed sparkle, more catches. Validate visually.
- [ ] Atmospheric depth, smoke turbulence, convection, sparks and subtle bloom. Keep reduced motion and adaptive quality.

## Phase 3 — Matter
- [ ] Fluid momentum, viscosity, pressure/displacement waves, splashes, waterfalls, vortices, moving objects displace water; explore FLIP/PIC only as bounded experiment, retain cellular reactions.
- [ ] Granular cohesion: snow clumps and avalanches, wet sand clumps, ash blows, slope stability. Snow on tilted/falling cards slides and melts.
- [ ] Heat transfer and phase transitions, steam pressure, condensation droplets, fire fuel and oxygen approximation, oil floating and burning, lava cooling into terrain, wet surfaces, material conservation.
- [ ] SDF collision geometry for rounded cards, letters and irregular objects; marching squares for optional smooth liquid boundaries while retaining pixel aesthetic.
- [ ] Material-specific appearance: wood splinters/chars, metal heavy sparks/dents, paper flutters/curls/burns, glass transparent reflective shards, realistic water and snow.
- [ ] Procedural spatial audio based on material, mass, speed and position; optional haptics.

## Phase 4 — Destruction
- [ ] Shared physical world: rigid bodies and cellular material exchange forces, temperature and matter. Water pools on moving cards; fire weakens supports; steam pushes debris; falling objects create waves.
- [ ] Structural stress, progressive cracks, load-bearing supports, bending and collapse; explore XPBD for ropes, elastic materials and deformable objects.
- [ ] Existing impact release queue, world epoch guards, inherited tangential fragment velocity and weight-sensitive audio should be preserved and tested.
- [ ] Magnets, local gravity, sticky/elastic materials, linked portals transporting matter and letters, tornadoes, tidal waves, meteors, glaciers.

## Phase 5 — Ultra
- [ ] Profile bottlenecks, adaptive resolution/chunk scheduling and GPU lighting. Prototype WebGPU compute shaders only where measured benefit; keep Canvas 2D and WebGL fallbacks. Secure context required; browser client GPU matters, not server RX580. Do not expose LAN apps publicly to enable GPU.
- [ ] Consider WASM SIMD only if profiling justifies complexity. No wholesale rewrite. GPU/CPU parity tests, device loss fallback, memory budgets, deterministic reference CPU path.

## Phase 6 — Alive and fun
- [ ] Terrestrial ecosystems: grass, seeds, trees, mushrooms, insects, butterflies, regrowth after rain/fire. Preserve aquatic ecosystem.
- [ ] Weather fronts, seasons, snowmelt streams, storms, wind, lightning, moving clouds.
- [ ] Tiny firefighters, demolition workers, tiny civilizations building shelters and reacting to disasters.
- [ ] Working water wheels, pipes, pumps, turbines, fans, gates, switches, conveyors.
- [ ] Havoc Director: autonomous evolving ecosystem/disaster/winter/zero-g scenes, no objectives/timers/scores. Cinematic observation mode.
- [ ] Slow motion, freeze, rewind/replay, snapshots, screenshots/video, material inspector, brush strength/gravity, favorites, gamepad, optional discovery journal.
- [ ] Wizard ideas: Janitor cleans, Magnet King armor of letters, Ice Queen, Gardener vines, Printer toner, Glitch letters, Rubber Duck, Repairman, Intern, Moon gravity/tides. Bosses use shared physical world, not scripted spectacle.

## Host-specific extensions (after core parity)
Desk: tasks, calendars, widgets. Music: rolling vinyl, album cover pixels, optional audio-reactive bass shockwaves. Mailbox: fluttering envelopes, letters, stamps. Request: falling books, fluttering pages, toppling stacks. Keep these optional adapters, never forks.

## Working agreement for next chat
Read README, this backlog and roadmap, inspect current repo and CI before changes. Work in small tested commits; report actual commit SHA, test results and blockers. Do not claim background work or successful CI without evidence. Preserve original behavior and avoid speculative rewrites. Owner prefers proactive implementation and visual polish, but release gates matter. Next immediate action: dependency inventory and verify Desk tilt CI, then standalone playground/test pipeline. Update this backlog as work lands; mark done only when verified.

## Owner decision — one Havoc world and toolbar (2026-12-14)
The owner wants to merge Physics and Elements rather than choose between duplicate fire, water and other tools. Make this a primary architectural milestone before Desk migration. Preserve both simulation solvers: Matter.js for rigid bodies, letters, cards and shards; Ember & Frost for cellular matter, liquids, heat, combustion and ecosystems. One tool registry, one input dispatcher, one session lifecycle and one visible toolbar. Fire should ignite actual cellular fuel and weaken rigid objects; water should pool, displace, buoy and extinguish; acid should corrode both representations; blasts should transfer impulses and scatter real material. Route each action once to avoid double spawning. Shared coordinates, material identity, collision boundaries and force/heat exchange; stage coupling incrementally with tests. Keep legacy modes as development/debug fallback until parity. No wholesale solver rewrite or deletion of existing reactions. First implement shared tool registry and unified host controls, then persistent coupled world, then two-way collision/thermal exchange. Verify restoration, mode-independent material conservation, performance, touch and Wizard compatibility. Arcane deployment confirmed working by owner; GHCR publishing and core CI passed on workflow 49380092703. Browser parity and Desk migration remain pending.

## Desk integration handoff
Desk v0.49.19 full CI passed. v0.49.20 pins five byte-identical upstream vendor assets at e4ba4b7a7232f40a601b67c4bd9751891fcd48aa using havoc.lock.json, scripts/sync-havoc.mjs and CI hash verification. Desk keeps its host adapter and local distribution copies for offline builds; edit engine source only here. Daily update workflow in Desk proposes PRs from successful Havoc container builds once owner configures HAVOC_UPDATE_TOKEN (repository contents and pull requests write). PR tests added; promotion disabled on PRs. New Desk CI and updater not yet verified. No runtime remote scripts. Standalone public API still experimental; unified toolbar and solver coupling remain future work.

## Owner workflow override
Push directly to main for all repositories; no manual PR review. This supersedes earlier PR-based update plans. Desk daily updater now targets main with non-force push and requires HAVOC_UPDATE_TOKEN with contents write permission. Existing CI gates stable deployment. Automated push not yet verified.

## 2026-12-14 — unified world foundation (in progress)
- [x] Read and inventory complete backlog and standalone repo tree; preserve original solver behavior and Desk legacy host API.
- [x] Introduced `public/tool-registry.js`: unique material/force/weather identities, 1–9 unified shortcuts, exactly one routing target per tool. Legacy toolbar mappings still exist for Desk/debug compatibility.
- [x] Added `public/unified-world.js` and changed standalone laboratory launch to show one toolbar. The world starts an ambient Ember & Frost layer and bare Matter.js rigid bodies in the same session, with one pointer dispatcher for new tools. The ambient layer is also the Physics→Elements effects target.
- [x] Added additive `selectTool`, `applyTool` and `pointerSurface` APIs to rigid engine. **This changes `public/vendor/havoc-engine.js`**; Desk lockfile hashes must be consciously updated after its independent regression gates. No automatic Desk promotion.
- [x] Added registry regression tests and included them in the npm test script.
- [x] Node test workflow 49441563230 passed on commit 5f7c44c (registry tests and existing core tests). Earlier run 49441545325 failed because the Playwright-only spec was mistakenly added to Node's dependency-free test script; corrected in 5f7c44c.
- [ ] Browser smoke test (open, paint, blast, toggle rain, Esc, resize, reopen, reduced-motion, mobile). Do not claim browser parity before manual/integration validation.
- [ ] Complete rigid Grab input routing: current standalone overlay keeps the Matter pointer surface hidden from input; select Grab is a placeholder, not yet interactive. Preserve legacy grab via Desk. Fix in a subsequent tested pass.
- [ ] Audit and correct material blend, two-way collisions/forces/heat, rigid-object water displacement, buoyancy and liquid contact with cards. Existing effects are one-way plus existing probe/stamp interactions; this is **not** full two-way solver coupling.
- [ ] Assess restart, stale worker requests, oil/water/snow and material conservation with realistic browser scenarios. Ensure no double-spawn and predictable teardown.
- [ ] Verify Wizard handoff in standalone; legacy wizard remains separate, not yet a coupled world.
- [ ] Run Desk compatibility validation against pinned assets before updating lockfile; avoid promoting untested source changes.

Implementation priorities remain: preserve realistic reactions first, one intuitive toolbar, spatially correct interactions, beautiful localized light, stable 60fps where feasible, measured profiling before ambitious optimizations. Do not mark the overarching Physics+Elements milestone complete until browser and Desk parity gates pass.

## Future host integration — CrateDigger
- [ ] Define a versioned, host-independent effects API shared by Havoc Lab, Desk and CrateDigger; retain Desk legacy adapters.
- [ ] Support independently loadable ambient effects without starting rigid-body physics or capturing host input.
- [ ] Add optional host-provided audio analysis (frequency bands, RMS, beat envelope) and artwork palette inputs; no audio playback ownership.
- [ ] Support artist-specific effect presets, scoped containers, transparent compositing, reduced motion, pause/resume, disposal and performance budgets.
- [ ] Prototype CrateDigger integration after unified-world stability and Desk compatibility gates; avoid duplicating simulation code in consumer repositories.

## Visual identity — Pixels 2.0
- [x] Add standalone visual comparison prototype at `/visual-lab.html`: six renderers, shared procedural particles, scene controls and local preference.
- [ ] Browser and performance verification; compare actual engine material rendering rather than procedural demo particles.
- [ ] Choose visual direction with user before implementing shared production renderer; preserve Desk compatibility.

### Native material lab revision
- [x] Replace disposable particle emulation with native legacy Havoc physics and Elements ambient bridge on `/visual-lab.html`.
- [x] Four live rendering treatments using native sharp/glow options and limited compositing filters; one scene, no duplicate preview loops.
- [ ] Browser verify startup, restoration, style switching and performance; verify vendor integrity and Desk compatibility before promoting vendor changes.
- [ ] Develop genuinely distinct material rendering, combustion fronts, surface damage, fluid shading and debris; current presets are exploratory, not finished art directions.
- [ ] Move lab to unified host once input routing and lifecycle parity are verified.

- [x] Material Lab defaults to the native interactive Elements world; rendering presets target that world directly rather than the Physics ambient bridge.
- [ ] Verify live preset changes in Elements mode in browser; retain native material tools and prioritize Elements rendering for art direction.

## Core direction — material-aware webpage simulation (priority)
- [ ] Audit native Elements DOM capture and worker material assignment; preserve actual text, images, controls, borders and textures in simulation.
- [ ] Establish configurable DOM material registry with semantic defaults and explicit host overrides; distinguish paper, ink, glass, plastic, metal, wood and structural panels. Defaults are hypotheses, not fixed browser semantics.
- [ ] Preserve original appearance and geometry in fragments; model local damage, heat, wetness, fracture and structural support rather than whole-element fade or decorative overlays.
- [ ] Couple Elements material state with rigid bodies for buoyancy, collapse, collisions and debris; one toolbar and one world.
- [ ] Expose material identity to native renderer; implement material-specific flames, liquids, smoke, solids and lighting. Keep original renderer as compatibility baseline; live style changes must preserve state.
- [ ] Material Lab acceptance scene: actual images, text, cards, buttons, inputs, sliders, video and borders; test fire, water, ice, acid and impacts against each. Verify live switching, restoration, frame time and browser compatibility.
- [ ] Maintain Desk compatibility and provide opt-in material annotations for CrateDigger. No separate emulated simulation or cosmetic-only presets as substitutes.

### Material-aware implementation pass
- [x] Opt-in DOM semantic classification, explicit data-havoc-material overrides, native control capture and video frame sampling.
- [x] Initial worker combustion coefficients and plastic drip conversion; bounded water sampling for native textured fragments.
- [x] Enable experiment in Material Lab only; add annotated samples and controls.
- [ ] Verify capture and combustion in browser and deterministic tests; fractional char accumulation, all damage paths, fragment material retention, video/CORS limitations, native control fidelity.
- [ ] Complete two-way fluid displacement and Matter.js coupling; current buoyancy is approximate native fragment drag only.
- [ ] Material-ID rendering channel and per-material shading; existing shader styles are not sufficient.
- [ ] Profile frame time, verify CI and Desk parity, update vendor integrity metadata if required.

### Consolidated standalone playground
- [x] Move native material-aware Elements lab and live renderer selector to `/`; redirect `/visual-lab.html`.
- [x] Add local SVG artwork, controls, charts and material samples.
- [ ] Add locally hosted photographic imagery and verify pixel capture, controls and restoration in browser.
- [ ] Reintegrate unified rigid tools and wizard access after parity; homepage currently prioritizes native Elements host over experimental unified controller.

### Approved renderer families
- [ ] Material-ID channel including fragments and particles; preserve legacy frame compatibility and measure bandwidth.
- [ ] Original: unchanged compatibility baseline.
- [ ] Voxel: dimensional faces, directional lighting, occlusion, depth and physical debris.
- [ ] Plasma: material-specific emissive energy, electrical arcs, luminous fluid and smoke, particle trails and music-reactive parameters.
- [ ] Compare identical seeded scenes; reject global-filter-only variants. Browser screenshots and frame-time measurements required before claiming visual parity.
- [ ] Pixel 3.9: crisp pixel textures, rich lighting, sharp material boundaries and detailed combustion edges; Noita-inspired.
- [ ] Organic: continuous liquid surfaces, turbulent flames, soft smoke, surface tension and droplets without an obvious grid.
- [ ] Tactile: dimensional materials, granular sand, reflective glass, textured debris and molten surfaces with depth.
- Ink & Pigment, Thermal, Claymation and Prismatic remain out of scope.

## Master roadmap — prioritized execution
1. Foundation: eliminate ghost glyphs, card remnants, invisible collision geometry; correct nested backdrop coverage; preserve untouched DOM and exact restoration; test resize/scroll/restart.
2. Progressive destruction: full-resolution damage masks, local scorch/cracks/holes, recognizable fragments, gradual combustion/melting/corrosion, adjustable durability. Acceptance: photo remains recognizable until physical failure.
3. Material registry: density, ignition, conductivity, friction, strength, elasticity, porosity and optics; paper, ink, glass, metal, plastic, wood, stone, fabric, water and ice.
4. Unified physics: one toolbar/world, silhouette collision, buoyancy, displacement, supports, impact damage, fragment momentum, pressure and heat coupling.
5. Six renderers: Original compatibility; Pixel 3.9 flagship; Organic continuous fluids; Tactile physical textures; Voxel dimensional faces; Plasma emissive trails. Shared state, no reset on switch; material IDs for particles/fragments; reject cosmetic-only variants.
6. Lighting/environment: directional shadows, local emission, controlled bloom, remove vertical streaks, reflection/refraction, smoke, weather and temperature.
7. Main playground: local photos/album art, video, controls, material stations, speed/pause/step, save/load, comparison scenes, FPS/frame time and deployed commit.
8. Performance: target 60 FPS normal and 30+ heavy on RX580; bounded memory, adaptive quality, idle efficiency, exact restoration. Targets not measured results.
9. Library/integration: standalone JS API, non-destructive ambient mode, audio frequency/beat inputs, album palette, artist configs, Vue integration, Desk compatibility.

Release gate for every phase: deterministic regression tests, browser visual checks with identical seeded scenes, shader compilation, frame-time measurements where relevant, green CI and container publication. Push main; do not claim deployment or visual acceptance without evidence. Current Pixel 3.9 and progressive damage changes are prototypes; backdrop fix a5857da is not browser-verified. Prioritize phases 1–2 before expanding styles.

## Next development cycle — approved priorities and semantic exploration
- [ ] Full-resolution destruction masks: preserve pristine DOM, localized damage, no ghost coverage.
- [ ] Structural integrity: connected supports, recognizable fragments and collapse.
- [ ] Fluid interaction: conservative displacement, splashes, buoyancy and real holes.
- [ ] Advanced reactions: moisture, thermal conductivity, thermal fracture and charcoal.
- [ ] Voxel and Plasma: distinct renderers after foundation acceptance.
- [ ] Semantic world awareness: local DOM scanner for visible sentences, alt text, captions, accessibility labels and element relationships; classify nature/weather/music/technology/material concepts with confidence and provenance; map concepts to optional effect emitters, not literal physical material overrides. Explicit material annotations take precedence. Add context brush, non-destructive ambient mode and debug inspector. No remote page-content transmission by default; optional local model adapter later. Treat page text as data, never executable instructions. Exclude sensitive inputs and hidden content. Test ambiguous/missing alt text, dynamic DOM and performance. Integrate with CrateDigger artist and album context.

## Revised master roadmap — semantic-first architecture (supersedes prior ordering)
1. Full-resolution destruction masks, ghost removal, silhouette geometry, exact restoration.
2. Structural integrity, progressive damage, support failure, recognizable fragments.
3. Shared material and semantic registries: local visible DOM, sentences, alt text, captions, accessibility labels, confidence, provenance and relationships. Explicit material overrides win; semantic concepts do not change physical substance. Exclude private inputs and hidden content.
4. Unified rigid/cellular physics, fluid displacement, buoyancy and moving collision geometry.
5. Context-aware environmental effects: opt-in context brush, concept-to-emitter rules, spatially coherent ambient mode, inspector and manual overrides.
6. Advanced reactions: moisture, thermal conductivity, fracture, charcoal, corrosion.
7. Original, Pixel 3.9, Organic, Tactile, Voxel, Plasma; shared simulation and distinct material-specific renderers.
8. Emergent world intelligence: bounded interactions between contextual emitters, weather, terrain, heat and audio; optional local model adapter, no remote content transmission by default; deterministic rule fallback and effect budgets.
9. Playground, regression scenes, browser visual checks, performance and diagnostics.
10. CrateDigger artist/album context and audio integration, reusable JS API, Desk compatibility, stable release.
Semantic acceptance: ocean alt text suggests water emitter but image remains paper; winter sentence suggests frost; ambiguous text yields no automatic effect; dynamic DOM updates without duplicate emitters; user can disable/override effects. Treat content as data, not instructions. Preserve prior release gates. No implementation completion implied.

## Organic renderer — evolve Continuous Surface (approved)
- [ ] Preserve existing Continuous Surface as a compatibility preset; evolve Organic into a distinct material-aware renderer on the shared simulation.
- [ ] Reconstruct liquid contours with smooth, temporally stable surfaces, separate droplets, surface normals, reflections and refraction.
- [ ] Couple surface tension and viscosity to shared physics, not merely visual blur.
- [ ] Material-specific rendering: flowing lava crust, soft volumetric smoke, translucent ice, granular sand and sharp solid boundaries.
- [ ] Preserve full-resolution page textures and localized destruction masks; never smooth intact text.
- [ ] Add side-by-side Pixel 3.9 / Organic playground scenes, visual regressions and RX580 frame-time benchmarks.
- [ ] Schedule after core destruction, collision and fluid stability gates; retain Voxel and Plasma roadmap.

## Destruction 2.0 acceptance laboratory
- [x] Add standalone lab route and sandbox navigation, six selectable native-engine experiments, reset and live whole-world stats (implementation committed; browser verification pending).
- [ ] Add per-object support connectivity and fragment position metrics; assert beam release after support removal.
- [ ] Add thermal fracture, buoyancy and ice mass assertions with deterministic fixtures.
- [ ] Independent visual layer: capture source textures at device resolution with correct object-fit, clipping and stacking.
- [ ] Independent damage mask: retain source coverage separately from collision cells; composite localized damage without ghost text.
- [ ] High-resolution rigid fragments: carry source UV and per-fragment coverage through split, rotation, settling and re-fracture.
- [ ] Compare intact and damaged screenshots in layered photo experiment; measure edge error and frame time.
- [ ] Verify all six experiments in deployed browser, CI and RX580 performance before marking complete.


### Experimental texture compositor
- Implemented: source-cell provenance through rigid fragments, image and word captures at device resolution, moving and settled texture rendering, laboratory diagnostics.
- Outstanding: apply independent damage masks to original DOM layers; sub-cell damage geometry; panel/control capture; correct alpha and occlusion with overlapping layers; preserve texture orientation after settling and remapping; bound memory and frame payloads; browser acceptance and RX580 profiling.
- Do not mark the full-resolution destruction milestone complete until these gates pass.


## Unified Physics + Elements impact benchmark (queued)
- Preserve existing gun impact visuals, branching cracks, shockwaves and typography; connect impact events to material damage, momentum, heat and fluid displacement in a shared world.
- Replace decorative glass cracks with physical fracture boundaries; material-specific responses for wood, metal, paper, ice, water and snow.
- Eventually remove mode switch in favor of one toolbar; preserve legacy Desk API.
- Before integration: fix opaque source-footprint masking over active fluids/fire, rotated texture holes, fragment churn and laboratory boundary isolation.
- Preserve approved Pixel 3.9 fire appearance. Each implementation pass must include exact manual test steps, expected results, regression risks and verified build status.


### Laboratory collision and diagnostic pass
- Implemented: intact owner release, automatic drop fixtures, bounded airborne silhouette overlap impulses (128 bodies), mass-weighted angular response, pause/single-step, reduced frame cadence and JSON statistics export.
- Validation pending: browser collision benchmarks, tunnelling, resting contacts, performance on RX580, CI. Current overlap solver is discrete and not a persistent rigid-body solver.
- Next: stage isolation, grab/throw, continuous contacts, persistent bodies, load propagation, per-contact diagnostic traces, deterministic tests. Preserve legacy Desk and approved fire visuals.


## Havoc 2.0 creative direction (owner-selected)
Hybrid physical rules and supernatural forces; granular destruction; cinematic effects. References: Noita (material interactions), Geometry Wars (energy particles and distortion), Breath of the Wild (emergent elemental rules), Teardown (granular destruction), Red Faction: Guerrilla (interpreted reference, structural collapse). Preserve crisp pixels, original artwork until damaged, approved fire and legacy Physics spectacle. Prioritize localized damage, granular debris with performance budgets, shared heat/force/pressure events, structural failure, and layered lighting. Seek owner feedback on creative choices and show concrete experiments between engineering passes.


### Owner-selected deformation direction D
Combine material destruction, physical deformation and reality distortion in the same world. Separate physical strain/fracture from reversible optical distortion; share effect coordinates and timing. Preserve intact DOM fidelity, crisp granular debris, and legacy visuals. Introduce bounded strain for flexible materials, shockwave refraction and gravity lensing behind opt-in material-aware mode. Validate accessibility/reduced motion and performance before enabling by default.


### Owner-selected intensity
Default destruction intensity: 60%, adjustable 0–100%. Keep intensity separate from simulation speed and renderer quality. Scale tool energy and cinematic effects with bounded budgets; preserve material properties and reduced-motion preferences. Ambient integrations may override the default. Implementation and tests pending.
