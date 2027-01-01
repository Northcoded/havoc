# Changelog

All notable changes to Havoc. Havoc has **no versioned releases or tags yet**; everything below is on `main` and in the `ghcr.io/northcoded/havoc:latest` image. This log is built from the git history, which in this repository starts on 15 December 2026. `package.json` says 0.1.0, but no release has been made under that number.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Under water (1 January 2027)

- **Fire goes out at the bottom of a pool.** Water now reaches its own level inside heaps, char, soaked card and loose pieces, so a burning edge sealed off behind rubble no longer glows under a lake. Fire with open air beside it burns on.
- **Burnt crust falls apart.** In water a loose piece's charred edge washes off in crumbs, and one that is mostly char crumbles and settles, instead of floating as a black outline. Unburnt pieces still float.
- **Nothing holds up a heap it shouldn't.** Rubble weighs down the piece it lies on, a card that has mostly broken away lets go (only what burnt was counted before), and the one-pixel edge of a card falls once its picture has gone.
- **Pond weed** grows only from a real floor, and comes down when its floor or its water goes. It sprouted in mid-water in deep pools and stood in the air when they drained.
- The patch behind burnt letters burns with its card, so a title no longer stays as a faint ghost.
- `tests/underwater.test.mjs` checks each of these. To see them: burn a few cards, then pour water until they're covered.

### A 3D pistol (31 December 2026)

- **Shoot holds a 3D pistol**, modelled in code and drawn with Three.js. It points at the exact spot under the pointer, its slide kicks back and throws brass, its barrel glows through slots as it heats up, and it smokes when you stop. Its shadow falls on the page.
- **The world lights it.** Fire, lava, embers, lightning and the black hole near it show on the metal, read from the engine's own light map.
- Brass flies out in front of the page and lands on the next thing below. With Sound on, the shot, the slide and the brass have their own sounds.
- To reach it: pick Shoot in the tool wheel or the toolbar (it's in hand at launch). Without a graphics card the flat pistol is drawn as before. `tests/gun.test.mjs` checks its files and the fallback; the browser checks fire the flat one.
- Phones: the bar names Shoot at launch (it said Fire), and the status line stays on one line, so the page no longer slips 18 pixels out from under the captured one.

### Worlds that last (31 December 2026)

- **Resizing keeps your world.** The captured page is fitted into the new window; Rebuild starts fresh with the new layout.
- **Pause stops everything**, the lab's timed actions too, and a manual Step advances one tick.
- Page saves reload mud, gravel and dirt.
- Shift+H and the launch controls work again after leaving a world. Escape closes an open wheel first.

### The Well (25 December 2026)

- **The tool wheel is a hole punched through the page**, drawn in 3D with Three.js. The page under it breaks along real cracks and the pieces that fly off carry the page's own pixels: its text, cards and pictures, and the holes and matter already there. Tools sit round the top ledge under glass, groups are carved into the ring below, and a shaft drops to a pool of whatever you point at.
- **A small scene in every tile**, drawn by walking rays through a tank: water with a surface and fish, crystals, flames, brick, an oil film, a digger's bucket, bullet holes that glow and cool. Matter from the tile you point at pours into the shaft or falls down the page.
- **Picking a tool smashes its tile**; the ring caves in and rubble drops onto the page, where it lands on what's there. Opening the wheel again within a few seconds plays a short version.
- **Sound for the wheel**, made on the spot, when Sound is on: cracking, stone landing, glass.
- The open group's tools share the whole ring.
- It needs a graphics card. Without one, or if it can't load, the flat wheel opens as before. It lowers its own sharpness when frames run long, and with reduced motion it stays still.

### Pages to wreck (22 December 2026)

- **Demo sites:** a newspaper, an online shop, a social feed, an encyclopedia article and a 90s homepage, all made up and served by Havoc, each with an Unleash button. Linked from the playground as **Pages to wreck**.
- **Havoc this page:** a bookmark that loads Havoc onto the site you're visiting. It needs Havoc on an https address to work on https sites.
- **Open any page** (off unless `HAVOC_PROXY=1`): the server fetches a page and serves a copy without its scripts, under a strict content security policy. Private and local addresses are refused on every connection and redirect; only pictures, stylesheets and fonts pass through. Tests cover the address checks and the clean-up.
- Gradient backgrounds are captured as panels (striped hazard tape too), and big inset banners count as panels, so holes no longer show white ghosts of what broke off.
- **Panel depth:** a panel that holds things (a card, a banner, a header) is now a back wall with a rim on its sides and bottom, not a solid block. Water pools in it, sand piles on its letters, snow caps what sits on it, and letters that fall stay inside. Fire chars the wall into a burnt patch, and a box that breaks away shows the wall behind it instead of a hole.
- The construction yard has pixel-art machines and signs drawn for Havoc: a tower crane, excavator, dump truck, wheelbarrow, generator, barrier, cones, road sign, hard hat, steel beam and a site toilet. They're real materials, so they fall, burn and break. They're drawn by `scripts/art/yard_sprites.py`, so they can be changed and redrawn.
- Rough spots: slopes of heaps and drifts are smooth instead of stair-stepped; falling snow is a few loose flakes, not a solid line; the digger tips its load out as a loose spill instead of a square block; the wrecking ball clicked onto something solid starts in the nearest open space instead of stuck inside it.
- Smooth shapes fixes: two piles stacked in one column stay apart (they used to merge into one slab with the gap filled), falling flakes, grains and streams are drawn as loose bits rather than solid towers, and tall pillars of snow now always slide when there's open space beside them.
- **Smooth water and earth:** water is drawn as smooth see-through pools with a bright surface line, and sand, dirt, gravel and mud as textured heaps with soft slopes, like the snow drifts. Glowing hot sand stays as cells.
- **Push the snow:** a quick swipe of the pointer (no button held) ploughs settled snow aside.
- **The wheel on phones:** a Tool wheel button on the phone's bottom bar opens a thumb-sized wheel.
- **Machine polish:** the digger shows a bucket by the pointer while it's full; the Cut tool through the wrecking ball's chain lets the ball drop; the roller honks when it starts (with sound on).
- **Smooth snow:** settled snow is drawn as soft drifts (a rounded crest, white fading to a cool blue-grey, a faint shadow and a bright line along the top) instead of square cells; the cells still do the physics. Snow no longer turns to specks of ice inside a pile.
- **Machines** (in the wheel's World group, with the dirt, mud and gravel): a **Wrecking ball** that hangs on a chain from the top of the screen, swings from where you click and knocks loose what it hits; a **Roller** that drives itself across the page, flattening loose ground and packing snow into ice; a **Digger**: click to scoop up loose ground, click again to tip it out somewhere else.
- Fallen letters no longer leave outlines: the browser hides that character of the real text, so the gap shows what's really behind it (gradients, photos). Gaps on a page whose own background is a gradient show that gradient instead of white.
- **Construction yard:** new Dirt, Mud and Gravel (in the wheel's World group). Water and rain turn dirt into mud that soaks down; mud dries back to dirt; packed dirt and gravel hold heavy things up, mud lets them sink in and leaves a rut. A made-up construction site demo, Hardhat Hill Building Co., with real heaps of dirt and gravel and a mud puddle. Pages can mark an element as real material with `data-havoc-fill`.
- Rain from Storm starts below a site header instead of being blocked by it.
- Standing water on light pages has a real blue, more body and a darker line where it meets what holds it, instead of looking like pale smoke.
- Tool wheel: passing over a group on the way to a tool no longer swaps the ring (it swaps after a short pause, or on a click); the new ring swings in and its effects fade up; labels shrink to fit crowded groups.
- Open any page: pictures beyond the first dozen wait their turn instead of being refused, so big pages get all their pictures.
- Panel depth fixes: a box that breaks or is shot shows its panel behind instead of a hole or an outline; a site header stays solid so snow doesn't pile up inside it; a burn that reaches a panel's edge opens it so its contents spill, and water seeps out through burnt patches.
- Gaps in what sits on a big page container (letters knocked out of a newspaper masthead) show that container's colour, not the body's.
- Snow: flakes fall past headers and panels and settle on real ledges (before, a full-width header caught them all and nothing built up); each flake lands as a small clump; packed snow holds steeper caps and drifts; a bright crust with cool shading so it shows on white pages.
- Right-click on a demo site starts the world instead of opening the browser's menu.
- The tool wheel: groups with few tools spread them round the whole ring, bigger text and icons, a tidier centre that names the tool's own group, and effects that fill big tiles.

### Tool wheel (22 December 2026)

- The right-click ring is now a wheel designed on the Havoc tool ring canvas: groups on the inner ring, the open group's tools wrapped round the outside with redrawn two-tone icons, and a centre showing the tool, a one-line description and the size as 16 ticks.
- Every tool tile runs a tiny falling-sand world of what it does (fire, pooling water, lava, sand, ice, lightning, fireworks, a black hole and more), faint at rest and full under the pointer. Reduced motion freezes them.
- Pointing anywhere in a wedge counts. Every tile is also a real button for keyboards and screen readers. Wind is in the wheel too: a tap steps it.

### Big fires (22 December 2026)

- **Water beats fire.** A stream soaks up heat as it falls instead of boiling away in hot air, flames that touch water go out while most of the water stays, and burning edges go out at corners too. Over dark backgrounds, like a burnt-out hole, water is drawn bluer and more solid so it reads as water rather than grey specks.
- **Char instead of black holes.** Where the page burns out it leaves mottled char with flecks of ash and embers that glow and fade over about 15 seconds.
- **Smoother big fires.** Rebuilding the collision walls was the biggest single cost of a large fire. It now uses a lookup table, numeric keys and a single pass to remove old walls, and during a big fire it runs every other step. Measured here, that cut the wall cost from 4–7 ms to about 1 ms per step.
- The tool ring stays readable over fire: solid buttons, a dark halo, bigger tools and full names.

### Launch preparation (21 December 2026)

- **Licensed under MIT**, with third-party notices for Matter.js and the sample photos.
- **Tool ring:** on a computer the playground hides its toolbar. Right-click (or the menu key, or Shift+F10) opens a ring of tool groups around the pointer, with the group's tools fanned out around it, and the scroll wheel sets the size. Escape closes the ring first. **Controls → Toolbar** brings the full bar back. Phones and the lab keep their bars, and the right mouse button no longer fires the tool in hand.

- New README with banner, demo recording, screenshots, Docker Compose quick start and a privacy section.
- `compose.yaml` and `.env.example` with secure defaults: localhost-only by default, read-only, no capabilities, no privilege escalation.
- Container health check.
- The static server sends correct types for images, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, and refuses methods other than GET and HEAD.
- Toolbar labels can no longer be selected as text while you drag across the page.
- Docs: installation (including Synology), configuration, troubleshooting, privacy, security policy, contributing guide, issue and PR templates.
- Scripts that regenerate the artwork, screenshots and demo (`scripts/branding/`, `scripts/capture/`).

### Headless core and new experiments (19 to 21 December 2026)

- **Havoc core v0.1 (experimental):** a fixed Elements tick extracted from the playground, seeded headless worlds for Node, browsers and module workers, checkpoints, shared materials and TypeScript declarations (`006330f`, `b6199c8`).
- **Engine lab** in *Settings*: live metrics, material checks, checkpoints and benchmarks (`b6199c8`, `063efae`).
- **Living DOM:** physics for the Signal control card and a new Internet Playground page (`a14d88d`, #2).
- **Prototypes:** Reality Lab, an image destruction experiment and a geometry editing lab (`44b5741`, `c53f19e`, `b13836f`, `aef7816`, `e2dc370`), and Otherworld, a desktop colony with optional screen capture and webcam (`6592c25`, `05e1c93`, `1556626`, `7da5d4a`).
- Falling letters collide along their ink and carry motion through fractures (`b9cbaff`).
- Water: slower uptake, damp marks stay local, pours stay connected, water drains through nearby gaps (`90ecdf1`, `415b38e`, `5b5f631`).
- Fire and light: varied firelight and water depth, ember heat transfer, material damage affects collapse, scorched photos break free sooner (`8376999`, `5b5f631`).
- Published under the Northcoded owner; the image moved to `ghcr.io/northcoded/havoc` (`735bd4a`).

### Playground polish (17 to 18 December 2026)

- Pictures and cards burn from a creeping, glowing edge (`ce65e73`).
- Ragged tearing and cracking; water soaks out buried fire (`bba1314`).
- Phone layout, a red reticle for Shoot, burnt shot holes sized by the slider, and pictures that fall apart into their own pixels (`c13bcab`).
- Toolbar on the left on desktop, and a tuck-away tab (`e680c4a`, `0eded6e`, `c1530c0`).
- Calmer, smoother water with ripples, reflections in still pools, see-through depth, glinting films, streaking streams and beading drops (`e680c4a`, `0eded6e`, `4b1c077`, `a1ec3f9`).
- Loose pixels keep their colour and pile on the ledge below (`883f572`).
- Local fracture, smooth laser heat, and a drag-to-cut knife (`60fa191`).
- Steam drawn as soft puffs (`f0c150e`).
- Decks and beams sag before they crack (`732c798`).
- Real-time stepping; paper wicks water and soaked edges go out (`82ed2f6`).
- Four public-domain photos on the playground to wreck; damp paper looks damp (`3b73122`).
- Image workflow moved to current Docker actions (`e8e8995`).

### The lab (15 to 17 December 2026)

- The lab runs on the shared solver, with level pools, a breaking point for bridges, heavy loads that settle, and browser checks measured from the stage (`9c82642`, `95d96a5`, `9e713cd`, `464c6f1`, `ebfde36`).
- Loaded timber collapse, contact fracture, deformation, water displacement and grouped tools (`ed4f870`).
- Snow experiment, containment walls and floor (`f206eeb`, `ed31893`, `d22ad97`).
- Playback controls, frame stepping, adjustable speed and downloadable diagnostics (`62347f1`, `ad7ab97`).
- Five momentum and collision fixtures; intact objects can be released (`34767c1`, `355edf5`, `8b8c1b3`, `d55d7e8`).
- Shared world effects (blast, gravity, heat) with a 60% intensity slider, shockwave rings and optical distortion (`1d3b234`, `06d6100`, `4a49644`, `4cf6352`, `ec6303f`, `e61e480`).
- Unified click tools on the toolbar, including a material-aware cut (`6bd53dd`, `0e7becc`, `2405324`, `f3f0a98`).
- Letters captured as individual glyph bodies that stay physical, burn and take tool hits (`74fb4a0`, `35e531d`).

### Material simulation (15 December 2026)

- Thermal conduction and glass stress, wood grain fracture, wetting and extinguishing, ice equilibrium and impact transfer (`9ef2be2`).
- Water column pressure, corrosion, thermal cracks and fluid drag (`f8c4fc0`; the nonlocal water transfer was reverted in `501eb99`).
- Settled fragments: diagonal connectivity, support chains, body lineage and momentum transfer to light debris (`e91d9b3`, `cfa97b8`, `808f387`, `2d0ad63`).
- Rendering fixes for stale fragment pixels, texture misregistration and flicker (`fbba242`, `7d09131`, `f59d2e4`, `5d6c67d`).
- Central material properties and simulation clock telemetry (`c25e1bc`).
