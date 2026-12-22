# Privacy

Havoc is a toy that runs in your browser. This page describes what the code actually does, so you can check it.

## The short version

- The page you wreck is read, drawn and simulated **in your browser tab**. It isn't sent anywhere.
- The site makes **no network requests of its own** beyond loading its own files: no analytics, telemetry, ads, fonts or scripts from other servers.
- The server **stores nothing**: no accounts, no database, no uploads, no logs beyond the one startup line.
- Your browser keeps **a few display preferences** and, if you use them, your saved lab scenes.
- **Screen capture and webcam** are only in the Otherworld prototype, only after you click and your browser asks, and frames never leave the tab.

## What the server does

`scripts/serve.mjs` hands out files from `public/`. It answers GET and HEAD only, refuses paths outside `public/`, and writes nothing to disk. It doesn't log requests. If you run it behind a reverse proxy, your proxy may keep its own access logs.

## What your browser stores

All of this stays in your browser for Havoc's address. Clear site data to remove it.

| Key | Storage | Set by | What it holds |
| --- | --- | --- | --- |
| `havoc.materialStyle` | localStorage | Playground | Which pixel style you picked |
| `havoc.tilt` | localStorage | Playground (phones) | Whether Tilt to pour is on (`1`) |
| `havoc.engine.sample.v1` | localStorage | Engine lab | A simulation checkpoint you chose to save |
| `havoc-hsf-v1` | localStorage | Intelligence Lab prototype | The scene you're editing |
| `havoc-bar-tucked` | sessionStorage | Toolbar | Whether you tucked the toolbar away; gone when the tab closes |

There are no cookies.

## Images you open

The Reality Lab and Intelligence Lab prototypes let you pick an image from your device. It's read with the browser's file APIs and drawn into a canvas in the tab. It isn't uploaded. The Intelligence Lab saves the scene you build (shapes and positions) in localStorage, as listed above.

## Screen capture and webcam (Otherworld prototype)

- **Screen capture** uses the browser's screen-sharing prompt (`getDisplayMedia`), video only. You choose what to share and can stop at any time. Frames are drawn into the page; nothing is recorded or sent.
- **Webcam** is optional, asks you to confirm first, then uses the browser's camera prompt (`getUserMedia`), video only at 320×240, no microphone. Frames are sampled in the tab to react to movement and aren't stored or sent.

## Motion sensors

Tilt to pour reads device orientation while it's on. Nothing is stored except the on/off setting.

## Sample photos

The four photos on the playground ship with Havoc in `public/assets/photos`. They're CC0 or public domain and are served from your own server.

## If you open it to the internet

Havoc has no login. Anyone who can reach the port can use the playground. Since it stores nothing, the main risks are someone using your CPU-light server's bandwidth or a future bug in the server. If you expose it beyond your home network, put it behind your reverse proxy with authentication (for example Authelia, Authentik or your proxy's basic auth) and HTTPS.

## Developer tools in this repository

These don't run on the website, but for completeness: `npm run test:browser` and the capture scripts in `scripts/capture/` drive a local Chromium with Playwright against a local server. `public/plugins/` contains code for a separate app and isn't loaded by the playground.
