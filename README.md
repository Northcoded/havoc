# Havoc

A web page you can wreck. Havoc turns a real page into a physical world: letters tumble, cards bend and break, glass shatters, water pools, fire spreads. Press Escape and the page is back exactly as it was.

Two simulations share one world:

- **Elements** (Ember & Frost) runs the loose matter in cells: water, fire, snow, lava, sand, smoke and heat.
- **Matter.js** moves everything solid that has come off the page: letters, beams, panes and shards.

## Embed the simulation

Open **Settings → Engine lab** in the original toolbar for live page metrics, material checks, checkpoints and [benchmarks](docs/BENCHMARKS.md).

[Headless worlds](docs/STANDALONE-CORE.md) let Node, browser and module worker clients run seeded, fixed-step side-view simulations. The experimental API includes TypeScript declarations and shares the Elements tick with the playground.

## Run it

Needs Node 22. The site has no build step and no runtime dependencies.

```sh
npm start        # http://127.0.0.1:8797
```

Or run the published image, which listens on port 8797:

```sh
docker run -p 8797:8797 ghcr.io/northcoded/havoc:latest
```

- `/` is the playground. Press **Unleash world**, then pick a tool.
- `/lab.html` has 13 small experiments, such as dominoes, a loaded timber over glass and water, and heated glass.

## Test it

```sh
npm test                 # engine and page tests, no install needed

npm ci                   # once, for the browser checks
npx playwright install chromium
npm run test:browser     # plays the playground and every lab experiment in Chromium
```

To use a browser you already have, set `CHROMIUM_PATH`. A push to `main` publishes the image only after both sets of tests pass.

## Find your way around

| Path | What it is |
| --- | --- |
| `public/havoc.js` | Loads the engines and starts or stops a world |
| `public/vendor/elements-core.js` | The simulation: cells, heat, water and solid bodies |
| `public/vendor/elements-engine.js` | Reads the page into the simulation, draws it, and provides the toolbar |
| `public/vendor/havoc-engine.js` | Classic Physics, the original Matter.js-only mode |
| `public/vendor/havoc-fight.js` | Wizard vs the bosses |
| `public/havoc-context.js`, `public/havoc-director.js` | Read what the page is about and add matching snow, water or plants |
| `public/plugins/` | Desk's plugins, kept for reference; the playground doesn't load them |

A page opts in with attributes on `<html>`: `data-havoc-material-lab` gives its elements real materials, and `data-havoc-rigid` uses the shared solver. Mark an element with `data-havoc-material="wood"` to choose its material, or `data-havoc-ignore` to leave it alone.

## Status

The playground and lab work on their own. Havoc isn't a published library yet: there is no stable API, and Desk keeps its own pinned copy of the engine files. Plans and open work are in [BACKLOG.md](BACKLOG.md) and [docs/HAVOC-ROADMAP.md](docs/HAVOC-ROADMAP.md).
