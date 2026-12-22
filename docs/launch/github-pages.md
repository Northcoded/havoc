# A hosted demo on GitHub Pages (not switched on)

**Feasibility: yes, with no code changes.** Havoc is static files in `public/` with relative paths, and everything runs in the browser, so GitHub Pages can serve it as is. Pages also gives HTTPS, which turns on Tilt to pour on iPhone and screen capture in Otherworld.

Things to know before switching it on:

- It makes the playground public at `https://northcoded.github.io/havoc/`. That's a publishing decision, so it's yours to make.
- Pages serves from a sub-path (`/havoc/`). The playground's own links (`/lab.html` and similar) are root-relative in a few places, so test every page after the first deploy and switch those to relative links if needed.
- Pages doesn't send the `nosniff` or `no-referrer` headers our server adds. That's acceptable for a static demo.
- Once it's live, add the URL to the README's "Try it" section and to the repository's Website field. Until then, don't advertise a demo.

## To switch it on

1. Copy the workflow below to `.github/workflows/pages.yml` and push it.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Wait for the workflow, then open the URL it prints and click through every page.

```yaml
name: Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 22
      - run: npm test
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v4
        with:
          path: public
      - id: deployment
        uses: actions/deploy-pages@v4
```
