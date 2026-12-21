# Havoc 2.0 — physics-first roadmap

## Release requirement · Original Havoc

Every feature delivered in the destruction overlay or shared engine must have a working representation in original Havoc. This applies to new APIs, simulation rules, experiments, diagnostics and performance improvements. Keep game-specific decisions outside the engine.

- Use the feature directly on the destructible page where applicable. For capabilities that need a separate world, provide an interactive example inside the original overlay and label its scope. A separate game, link, standalone lab or API alone is insufficient.
- Reuse the same code path as the feature being demonstrated. Keep advanced controls optional, preserve existing tools and restore the page on exit.
- For each change, document how to reach it from the original toolbar, what the user can observe and which automated check verifies it. Verify launch, interaction and cleanup before release.
- See [the integration matrix](STANDALONE-CORE.md#original-havoc) for the current controls.


Approved direction, 2026-12-14. Preserve Nick's Ember & Frost Elements engine, existing reactions, Matter.js integration, reversible page destruction, all bosses and optional play. Realistic pixel materials, not rainbow holographic spectacle. Noita and Teardown are inspirations, not targets to clone.

## 1. Foundations
- Inventory existing reactions and establish seeded regression scenarios, conservation checks, worker lifecycle and long-session benchmarks.
- Validate existing CI and browser behavior before tuning. Test water, oil, lava, steam, snow, heat, plants, electricity, destruction and restoration.
## 2. Light
- Improve existing lighting and material shading; prototype occlusion, soft shadows and radiance cascades behind an opt-in flag. Measure frame cost.
## 3. Matter
- Refine momentum, viscosity, cohesion, thermal transfer and phase transitions without replacing the cellular engine. Explore SDF collision geometry and marching squares as optional rendering/collision techniques.
## 4. Destruction
- Couple moving rigid bodies and material cells, structural stress, progressive fractures and displacement. Explore XPBD for deformable structures.
## 5. Ultra
- Prototype WebGPU compute only after profiling; retain WebGL and Canvas 2D fallbacks. Secure context and client GPU capability required. No public exposure of Desk. Consider WASM SIMD only if measurements justify it.
## 6. Alive
- Weather, living ecosystems, machinery, tiny inhabitants, portals, cinematic observation and snapshots. Prefer emergent rules to scripted spectacles.

## Release gates
Each phase must preserve existing reactions, page restoration, accessibility/reduced motion, idle performance and LAN-only deployment. Record measured results and visual checks; do not claim experimental technology is shipped until implemented and tested. Keep existing internal identifiers and version bump convention. No scores or obligations.
