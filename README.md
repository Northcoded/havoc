<p align="center">
  <img src="docs/assets/branding/banner.svg" alt="Havoc: a physical webpage laboratory. Make a mess. Letters fall, glass breaks, water pools. Press Escape and the page comes back." width="100%">
</p>

<p align="center">
  <a href="https://github.com/Northcoded/havoc/actions/workflows/image.yml"><img alt="Build" src="https://github.com/Northcoded/havoc/actions/workflows/image.yml/badge.svg"></a>
  <img alt="Container image: ghcr.io/northcoded/havoc" src="https://img.shields.io/badge/container-ghcr.io%2Fnorthcoded%2Fhavoc-2b3137?logo=docker&logoColor=white">
  <img alt="No runtime dependencies" src="https://img.shields.io/badge/runtime%20dependencies-0-73F2BD">
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-73F2BD"></a>
</p>

**Havoc turns a webpage into a physical world.** Shoot the headline and the letters fall. Set a photo alight and it burns from a glowing edge. Pour water and it pools on the cards below. When you're done, press Escape and the page comes back exactly as it was.

It's a toy and a lab. The playground is for wrecking a page. The lab has 13 small, repeatable experiments (a bridge that sags and cracks, blocks dropped into a pool, heated glass) for checking that the physics behaves. Everything runs in your browser. There's no account, no build step and no runtime dependencies, and you can host it yourself with one container.

<p align="center">
  <img src="docs/assets/demos/demo.gif" alt="Screen recording: the Havoc playground. Right-clicking opens a ring of tools. Bullets knock letters out of the headline and punch burnt holes in a photo of coffee, fire spreads across a mountain illustration, a blast scorches a photo of a cat and a rocket, then Escape restores the page." width="100%">
  <br><sub>35 seconds, real time, recorded from the playground with <a href="scripts/capture/demo.cjs">a script</a>. <a href="docs/assets/demos/demo.mp4">MP4 version</a>.</sub>
</p>

## What you can do

**Available now**

- **Wreck a real page.** Text, cards, pictures and panels become materials: paper, wood, glass, metal. They crack, bend, burn and fall.
- **A clean screen.** On a computer there's no toolbar. Right-click where you're aiming and a hole punches through the page, with the tools set round it under glass, each in a small live scene of what it does; scroll to change the size. That wheel is 3D and needs a graphics card; without one a flat wheel opens instead.
- **Physical tools.** Shoot, drop weights, grab, dent, blast, fracture, cut with a knife, heat with a laser, pull with gravity, or open a black hole.
- **Materials.** Paint fire, water, lava, ice, snow, sand, oil, acid, steam, gunpowder, lightning and fireworks. Water soaks into paper, puts fires out and drains through gaps.
- **Photos fall apart into their own pixels.** Shots leave burnt holes, and the pixels that come loose keep their colour and pile up on the ledge below.
- **Space pauses the world.** The lab also pauses timed actions. Use **Step** to advance one physics tick while paused.
- **Resize without starting over.** The playground fits the captured page into the window. Choose **Rebuild** to start fresh with the new page layout.
- **Escape restores everything.** Close the tool wheel first if it’s open. Use **Unleash world** or **Shift+H** to play again.
- **Pages to wreck.** Six made-up sites built for wrecking (a newspaper, a shop, a social feed, an encyclopedia article, a 90s homepage and a construction yard with real dirt, gravel and mud), a **Havoc this page** bookmark that brings Havoc to the site you're on, and, if you switch it on, a box that opens any web page inside Havoc.
- **The lab.** 13 repeatable experiments with pause, frame stepping, slow motion and exportable diagnostics.
- **Works on a phone.** A compact bottom bar keeps the tool you're holding and a size slider in reach.
- **Self-hosted in one container.** A tiny read-only Node server, port 8797, nothing stored on the server.

**Experimental**

- **Headless worlds.** A seeded, fixed-step version of the simulation that runs in Node, a browser or a worker, with TypeScript declarations. The API isn't stable yet. See [the core docs](docs/STANDALONE-CORE.md).
- **Engine lab** under *Settings* in the toolbar: live metrics, material checks, checkpoints and [benchmarks](docs/BENCHMARKS.md).
- **Living DOM.** Tilt and jolt a page's control panels on simulated rails.

**Prototypes** (in the repo, rough, may change or disappear)

- *Otherworld*, a tiny colony that lives on a screenshot of your desktop.
- *Reality Lab* and *Intelligence Lab*, experiments with breaking up your own images.

**Planned**

- A stable, documented embedding API, so you can drop Havoc into your own site.
- More materials and better collisions between loose pieces. Open work is tracked in [BACKLOG.md](BACKLOG.md) and the [roadmap](docs/HAVOC-ROADMAP.md).

## Screenshots

<table>
  <tr>
    <td width="66%"><img src="docs/assets/screenshots/playground.webp" alt="The Havoc playground mid-mess: letters missing from the headline Make a mess, a fire burning on a mountain illustration, shot holes in a coffee photo and a scorched cat photo. No toolbar is on screen."></td>
    <td width="34%"><img src="docs/assets/screenshots/phone.webp" alt="Havoc on a phone: an illustration with two burnt shot holes and the compact bottom bar showing the Shoot tool and a size slider."></td>
  </tr>
  <tr>
    <td><sub>The playground after a minute of tools.</sub></td>
    <td><sub>On a phone, the bar tucks away while you aim.</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/assets/screenshots/ring.webp" alt="The Havoc tool wheel: a glowing hole torn through the page, with pieces of the page floating round its edge. Seventeen glass-topped tiles round the outside each hold a small scene (flames, water, lava, ice crystals, brick, holly, an oil film). Six groups are carved into black stone inside them, and the middle shows the tool in hand over a pool of its own material." width="460"><br><sub>Right-click opens the tool wheel where you're aiming. Each tile runs a tiny live version of what the tool does.</sub></p>

<img src="docs/assets/screenshots/photos.webp" alt="Two photos after real tool use: a cat photo with a burning hole and a rocket launch photo with two burnt shot holes, loose pixels scattered below.">
<sub>Real photographs burn from a glowing edge. Photos: Stefan van der Walt (CC0) and SpaceX (public domain).</sub>

<table>
  <tr>
    <td><img src="docs/assets/screenshots/lab-bridge.webp" alt="Lab experiment Bridge collapse: the middle post has been cut and the timber deck has cracked and fallen between two end posts."></td>
    <td><img src="docs/assets/screenshots/lab-water.webp" alt="Lab experiment Water displacement: a wooden block floats on a pool while a metal block has sunk to the bottom, with a dip in the water surface."></td>
  </tr>
  <tr>
    <td><sub>Lab: the middle post is cut and the deck can't carry itself.</sub></td>
    <td><sub>Lab: wood floats, metal sinks, the water moves.</sub></td>
  </tr>
</table>

## Quick start

### With Docker Compose (recommended)

You need Docker with the Compose plugin. The server uses about 50 MB of memory and no disk beyond the image.

```sh
mkdir havoc && cd havoc
curl -fsSLO https://raw.githubusercontent.com/Northcoded/havoc/main/compose.yaml
curl -fsSL https://raw.githubusercontent.com/Northcoded/havoc/main/.env.example -o .env   # optional
docker compose up -d
```

Open **http://127.0.0.1:8797**, press **Unleash world**, then right-click anywhere for tools.

The [compose file](compose.yaml):

```yaml
services:
  havoc:
    image: ghcr.io/northcoded/havoc:${HAVOC_TAG:-latest}
    container_name: havoc
    restart: unless-stopped
    ports:
      - "${HAVOC_BIND:-127.0.0.1}:${HAVOC_PORT:-8797}:8797"
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    tmpfs: [/tmp:size=8m]
    mem_limit: 256m
    pids_limit: 64
```

By default only the computer running Docker can open it. To use it from other devices on your network (a NAS, a home server), set `HAVOC_BIND=0.0.0.0` in `.env` and open `http://<server-ip>:8797`. Every setting is in [.env.example](.env.example) and [docs/configuration.md](docs/configuration.md).

| | |
| --- | --- |
| **Port** | 8797 (change with `HAVOC_PORT`) |
| **Open any page** | Off. Set `HAVOC_PROXY=1` to let the server fetch pages for the **Pages to wreck** box. |
| **Storage** | None. Havoc keeps nothing on the server, so there's nothing to mount or back up. |
| **Update** | `docker compose pull && docker compose up -d` |
| **Backup** | Nothing to back up. A few display preferences live in each visitor's browser. |
| **Stop** | `docker compose down` |
| **Image** | `ghcr.io/northcoded/havoc:latest`, built from `main` after the tests pass. `linux/amd64` only for now. |

Trouble? See [docs/troubleshooting.md](docs/troubleshooting.md).

### On a Synology NAS

Container Manager needs an Intel or AMD Synology (most "+" models); the image isn't built for ARM yet. In **Container Manager → Project → Create**, paste the compose file above, change the ports line to `"8797:8797"` so the rest of your network can reach it, and build. Step-by-step instructions are in [docs/installation.md](docs/installation.md#synology-nas).

### From source

Needs Node 22.

```sh
git clone https://github.com/Northcoded/havoc.git
cd havoc
npm start        # http://127.0.0.1:8797
```

## Privacy and security

- **Your page stays in your browser.** Havoc reads the page you're looking at, draws it into a canvas and simulates it locally. The site makes no network requests of its own: no analytics, no telemetry, no fonts or scripts from other servers.
- **Nothing is stored on the server.** The server only hands out the static files. It has no accounts, no database and no uploads, and it rejects anything but GET and HEAD.
- **Opening other sites is off by default.** If you set `HAVOC_PROXY=1`, the server fetches the pages visitors ask for and serves a copy without the site's scripts. It refuses every private and local network address (checked again on each connection and redirect), only passes pictures, stylesheets and fonts, and stores nothing. The site sees your server's address. Details in [docs/privacy.md](docs/privacy.md#opening-other-sites).
- **A little is stored in your browser**, all of it display settings or your own saved lab scenes. The exact keys are listed in [docs/privacy.md](docs/privacy.md).
- **Screen and camera are opt-in and only in the Otherworld prototype.** Your browser asks first, frames are processed in the tab, and nothing is recorded or uploaded.
- **Secure defaults.** The container runs as a non-root user with a read-only filesystem, no Linux capabilities and no privilege escalation, and binds to localhost unless you change it. Responses send `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.
- **There is no login.** Anyone who can reach the port can use it, which is fine for a toy that stores nothing, but put it behind your reverse proxy's authentication if you open it to the internet.

Found a security problem? Please report it privately: see [SECURITY.md](SECURITY.md).

## Try it without installing

There's no hosted demo yet. Havoc is a static site, so it could run on GitHub Pages with no changes; a ready-to-use workflow is in [docs/launch/github-pages.md](docs/launch/github-pages.md) but isn't switched on.

## Embedding it in your own page

A page opts in with attributes on `<html>`: `data-havoc-material-lab` gives its elements real materials and `data-havoc-rigid` uses the shared solver. Mark an element with `data-havoc-material="wood"` to choose its material, or `data-havoc-ignore` to leave it alone. This isn't a stable API yet; see [docs/configuration.md](docs/configuration.md#page-attributes).

## How it works

Two simulations share one world:

- **Elements** runs loose matter in cells: water, fire, snow, lava, sand, smoke and heat. It runs in a worker.
- **[Matter.js](https://brm.io/matter-js/)** moves everything solid that has come off the page: letters, beams, panes and shards.
- **[Three.js](https://threejs.org)** draws the tool wheel and the pistol, and is only loaded for them.

| Path | What it is |
| --- | --- |
| `public/havoc.js` | Loads the engines and starts or stops a world |
| `public/vendor/elements-core.js` | The simulation: cells, heat, water and solid bodies |
| `public/vendor/elements-engine.js` | Reads the page into the simulation, draws it, and provides the tool ring and toolbar |
| `public/simulation/` | Headless worlds, the Living DOM scanner and the lab experiments |
| `public/vendor/well-wheel.mjs`, `havoc-well.mjs`, `well-*.mjs` | The 3D tool wheel: pointing and picking, the hole itself, the scenes in its tiles, its lettering and its sounds |
| `public/vendor/havoc-gun.mjs` | The 3D pistol for Shoot: the model, its surfaces and light, how it moves, and its sounds |
| `public/vendor/havoc-engine.js` | Classic Physics, the original Matter.js-only mode |
| `public/havoc-context.js`, `public/havoc-director.js` | Read what the page is about and add matching snow, water or plants |
| `scripts/serve.mjs` | The static server used by `npm start` and the container |

## Contributing

Bug reports, odd physics and small fixes are welcome. Run `npm test` (no install needed) and, for anything visual, `npm run test:browser`. See [CONTRIBUTING.md](CONTRIBUTING.md).

Havoc is developed with a lot of help from AI coding assistants. Every change is tested in a real browser and checked by a person before it lands, but you should know how it's made.

## Licence

Havoc is released under the [MIT licence](LICENSE): use it, change it and share it, commercially or not, as long as the copyright notice comes along. Matter.js and Three.js (MIT), the Chakra Petch typeface (SIL Open Font License) and the sample photos (CC0 and public domain) keep their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

<p align="center">
  <a href="https://github.com/Northcoded">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/branding/northcoded.svg">
      <img src="docs/assets/branding/northcoded-dark.svg" alt="Northcoded" height="36">
    </picture>
  </a>
  <br>
  <sub><b>Making your homelab feel like home.</b><br>Self-hosted. AI-assisted. Wife-approved.<br>Made in Canada by <a href="https://github.com/Northcoded">Northcoded</a>.</sub>
</p>
