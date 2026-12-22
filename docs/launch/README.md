# Launch kit

Drafts for announcing Havoc. **Nothing here has been posted.** Read each one, change anything that doesn't sound like you, and post it yourself when you're ready.

| File | What it is |
| --- | --- |
| [posts.md](posts.md) | r/selfhosted, r/webdev, Show HN, a short social post, five headlines, a product description |
| [video-script.md](video-script.md) | A 30-second video script with shot list |
| [release-notes.md](release-notes.md) | Draft notes for a first release, if you decide to tag one |
| [github-pages.md](github-pages.md) | How a free hosted demo would work, with the workflow ready but not switched on |

Every claim in these drafts is checked against the code. Things deliberately **not** claimed: user numbers, feedback, benchmarks against other tools, "fully private", "secure", a live demo, a licence, or a version number.

## Repository settings (to do by hand)

**Description** (Settings → General, or the ⚙ next to About):

> Turn a webpage into a physical world. Shoot, burn, flood and shatter it, then press Escape. Self-hostable, no dependencies.

**Website:** leave empty until a demo exists.

**Topics:**

`physics` `physics-simulation` `falling-sand` `cellular-automata` `matter-js` `canvas` `web-toy` `playground` `javascript` `no-dependencies` `self-hosted` `docker` `homelab`

**Social preview** (Settings → General → Social preview): upload [`docs/assets/branding/social-preview.png`](../assets/branding/social-preview.png) (1280×640).

**Private vulnerability reporting** (Settings → Code security): turn on, so the link in SECURITY.md works.

**Container package visibility:** check that `ghcr.io/northcoded/havoc` is public (your profile → Packages → havoc → Package settings). If it's private, `docker compose pull` will fail for everyone else.

## Licence: a recommendation, not applied

Havoc has no licence, which means nobody else may legally use, copy or modify it, even though the code is public. Decide before you post: people on r/selfhosted and Hacker News will ask, and some won't run unlicensed code.

| Option | What it means for you |
| --- | --- |
| **MIT** (recommended) | Anyone can use, change and redistribute Havoc, including commercially, as long as they keep your copyright notice. Simplest and most common for a toy or library. You can't take it back for copies already shared. |
| **Apache 2.0** | Like MIT, plus an explicit patent grant and a requirement to note changes. A bit more formal. |
| **AGPL-3.0** | Anyone who runs a modified Havoc as a service must publish their changes. Protects against someone hosting a closed fork, but puts off some contributors and companies. |
| **No licence** | All rights reserved. Fine if you want to keep control, but it isn't open source, and the README should say so (it does now). |

Two things to check either way:

- **Matter.js** (in `public/vendor/`) is MIT. Keep its licence notice with the file.
- **Elements** grew out of your Ember & Frost engine. If any part of it came from someone else's code, check that licence too.

When you've decided, I can add the `LICENSE` file, the README badge and the licence section.
