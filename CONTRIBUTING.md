# Contributing to Havoc

Thanks for taking a look. Havoc is a small, personal project, so the best contributions are focused ones: a bug with a clear repro, a physics case that looks wrong, a small fix.

## Before you start

- **Bugs and odd physics:** [open an issue](https://github.com/Northcoded/havoc/issues/new/choose). A screen recording is the single most useful thing you can attach.
- **Bigger changes:** open an issue first so we can agree on the approach before you spend time on it.
- **Security problems:** please report privately, see [SECURITY.md](SECURITY.md).

## Running it

You need Node 22. There's no build step.

```sh
git clone https://github.com/Northcoded/havoc.git
cd havoc
npm start          # http://127.0.0.1:8797
```

## Testing

```sh
npm test                   # engine and page tests, no install needed

npm ci                     # once, for the browser checks
npx playwright install chromium
npm run test:browser       # plays the playground and every lab experiment in Chromium
```

Set `CHROMIUM_PATH` to use a browser you already have. CI runs both on every pull request, and the container image is only published from `main` after both pass.

For performance changes, `npm run benchmark` prints step times; include before and after numbers in your PR.

## Where things live

| Path | What it is |
| --- | --- |
| `public/vendor/elements-core.js` | The cell simulation (runs in a worker) |
| `public/vendor/elements-engine.js` | Reads the page, draws the world, provides the tool ring and toolbar |
| `public/simulation/` | Headless worlds, Living DOM, lab experiments |
| `public/lab.html` | The lab and its 13 experiments |
| `tests/` | Node tests (`node --test`) |
| `scripts/browser-checks.mjs` | The browser checks |
| `scripts/capture/`, `scripts/branding/` | Regenerate the README screenshots, demo and artwork |

## Pull requests

- Keep each PR to one change, and explain what you saw before and after.
- Add or update a test when you fix a bug in the simulation.
- Visual changes: attach a screenshot or a short recording.
- No new runtime dependencies, please. The site is meant to stay a handful of static files.
- Don't commit secrets, `.env` files or personal data.

## Code style

Match the file you're in. Plain modern JavaScript, no build step, no framework. Comments explain *why*, not *what*.

## AI-assisted development

Havoc is built with a lot of help from AI coding assistants, and contributions made with AI help are welcome too. The same bar applies either way: you understand the change, it's tested, and you've looked at it running in a browser.

## Licence

Havoc doesn't have a licence yet, so please hold off on substantial contributions until one is chosen, or say in your PR that you're happy for your change to be released under whatever licence the project adopts.
