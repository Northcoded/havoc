# Configuring Havoc

Havoc has very little to configure: it's a static site with no accounts and no storage.

## Container settings (`.env`)

Copy [.env.example](../.env.example) to `.env` next to `compose.yaml`. Every value is optional.

| Variable | Default | What it does |
| --- | --- | --- |
| `HAVOC_PORT` | `8797` | Port on the host. |
| `HAVOC_BIND` | `127.0.0.1` | Host address to bind. `127.0.0.1` means only this machine; `0.0.0.0` means every device that can reach it. |
| `HAVOC_TAG` | `latest` | Image tag. `latest` follows `main`; `sha-<commit>` pins one build. |
| `HAVOC_PROXY` | `0` | `1` lets visitors open any web page inside Havoc: the server fetches it and serves a copy without its scripts. See [privacy.md](privacy.md#opening-other-sites). |

After changing `.env`, run `docker compose up -d`.

## Server settings

The server in `scripts/serve.mjs` reads two environment variables. The image sets them for you; you only need them when running from source.

| Variable | Default (source) | Default (image) | What it does |
| --- | --- | --- | --- |
| `HOST` | `127.0.0.1` | `0.0.0.0` | Address to listen on inside the process or container. |
| `PORT` | `8797` | `8797` | Port to listen on. |
| `HAVOC_PROXY` | off | off | `1` switches on **Open any page** (`/open`). |

The server serves `public/` only, answers GET and HEAD, refuses paths outside `public/`, and sends `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.

## Hardening in `compose.yaml`

The compose file ships with these on. You shouldn't need to change them.

| Setting | Why |
| --- | --- |
| `read_only: true` | The container can't write to its own filesystem. Havoc never needs to. |
| `cap_drop: [ALL]` | No Linux capabilities. It listens on a high port, so it needs none. |
| `security_opt: no-new-privileges` | Nothing in the container can gain privileges. |
| `tmpfs: /tmp` | A small scratch area in memory, in case Node wants one. |
| `mem_limit`, `pids_limit` | Caps in case something goes wrong. Real use is around 50 MB. |
| The image runs as `node` | Not root. |

## In the playground

On a computer the playground has no toolbar: right-click opens the tool ring, and the menu key or Shift+F10 opens it from the keyboard. **Controls → Toolbar** in the ring brings back the full bar, which holds these settings. On a phone the compact bar is always there. In the lab the full bar stays on screen.

Remembered per browser:

- **Settings → material style**: how loose pixels are drawn (sharp pixels, voxels, a smooth surface and so on).
- **Tilt to pour** (phones): tip the phone to tip the world. Needs HTTPS on iPhone.
- **Tuck the toolbar**: the tab on the toolbar's edge hides it for the rest of the session.
- **Settings → Engine lab**: live metrics, material checks and checkpoints (experimental).

## Page attributes

If you're hosting your own pages next to the playground, these attributes control how Havoc reads them. They aren't a stable API yet.

| Attribute | Where | Effect |
| --- | --- | --- |
| `data-havoc-material-lab` | `<html>` | Give elements real materials instead of treating everything as the same stuff. |
| `data-havoc-rigid` | `<html>` | Use the shared rigid-body solver, so letters and panels collide. |
| `data-havoc-material="wood"` | any element | Choose the material: `wood`, `metal`, `glass`, `paper` and others. |
| `data-havoc-ignore` | any element | Leave this element out of the world entirely. |
| `data-havoc-fill="dirt"` | any element | The element is that loose material from the start (`dirt`, `mud`, `gravel`, `sand`, `snow` or `water`); add `data-havoc-shape="mound"` for a heap. |

See [STANDALONE-CORE.md](STANDALONE-CORE.md) for the experimental headless API.

## Your own art for the construction yard

The construction yard demo (`sites/yard.html`) can show extra pixel-art machines and signs, but none ship with Havoc. If you have
a pack you're licensed to use on your own server, put its PNGs in a `local/yard` folder and mount it into the container:

```yaml
    volumes:
      - ./local:/app/public/local:ro,Z
```

The page looks for files such as `local/yard/machines/excavator.png`, `machines/crane.png`, `machines/dump_truck.png`,
`machines/wheelbarrow.png`, `machines/generator.png`, `safety/traffic_cone.png`, `safety/barrier.png`,
`safety/road_work_sign.png`, `safety/hard_hat.png` and `materials/steel_beam.png`. Any that are missing are simply left out.
They become real materials in the world, so they fall, burn and break like the rest of the page.

`public/local/` is ignored by git: art you put there stays on your server and out of the repository.
