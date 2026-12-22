# Troubleshooting

## The page doesn't load

- **Is it running?** `docker compose ps` should show `havoc` as `running (healthy)`. If not, `docker compose logs havoc` usually says why.
- **Wrong address from another device?** By default Havoc only listens on `127.0.0.1` of the host. Set `HAVOC_BIND=0.0.0.0` in `.env` and `docker compose up -d`. On a Synology, use the NAS compose example in [installation.md](installation.md#synology-nas).
- **Port already in use?** `Bind for 127.0.0.1:8797 failed: port is already allocated` means something else has 8797. Set `HAVOC_PORT=8798` (or any free port) in `.env`.
- **Firewall.** A host or NAS firewall may block 8797 from other devices. Allow TCP on that port from your local network.

## `docker compose pull` fails

- **`no matching manifest for linux/arm64`**: the image is only built for Intel/AMD (`linux/amd64`) for now. On a Raspberry Pi, an Apple Silicon Mac or an ARM Synology, build it yourself from source: `git clone https://github.com/Northcoded/havoc.git && cd havoc && docker build -t havoc .`, then set `image: havoc` in `compose.yaml`.
- **`denied` or `unauthorized`**: run `docker logout ghcr.io` and try again; a stale login can block public images.

## The playground is slow or choppy

Havoc simulates every cell of the page, so it leans on the CPU.

- Try a smaller browser window. Fewer pixels means less to simulate.
- Pause (Space, or **Controls → Pause** in the ring) when you're not using it.
- Close other heavy tabs.
- On a phone, Low Power Mode slows it noticeably.
- **Settings → Engine lab** shows simulation and render times if you want to report it. Please include those numbers.

## Tilt to pour doesn't appear or doesn't work

- It only shows on touch devices that report motion.
- iPhones only give motion to pages on **HTTPS**. Plain `http://<ip>:8797` won't work; put Havoc behind a reverse proxy with a certificate.
- If you said no to motion access, close the tab and open the page again to be asked again.

## Screen capture or webcam won't start (Otherworld)

Browsers only allow these on `https://` addresses or `localhost`. Open Havoc as `http://localhost:8797` on the same machine, or serve it over HTTPS. Importing a screenshot works anywhere.

## Something got stuck on the page

Press **Escape**, or right-click and choose **Controls → Exit**. If the page still looks wrong, reload it: Havoc never changes the page's files, only what's drawn on screen.

## I can't find the toolbar

On a computer it's hidden on purpose. Right-click anywhere on the page while the world is running to open the tool ring (or press the menu key, or Shift+F10). **Controls → Toolbar** brings the full bar back for Settings and the Engine lab.

## Running from source

- **`SyntaxError` or `fetch is not defined`**: use Node 22 (`node --version`).
- **Browser tests can't find Chromium**: run `npx playwright install chromium`, or set `CHROMIUM_PATH` to a browser you have.

## Still stuck?

[Open an issue](https://github.com/Northcoded/havoc/issues/new/choose) with your browser, device, how you're running Havoc and what you expected. A screen recording helps a lot with physics bugs.
