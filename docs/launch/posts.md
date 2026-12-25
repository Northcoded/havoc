# Posts

Drafts, in first person. Replace anything that doesn't sound like you. The demo GIF is `docs/assets/demos/demo.gif` and the MP4 is `docs/assets/demos/demo.mp4`; most sites take the MP4 better.

Repo link: https://github.com/Northcoded/havoc

---

## r/selfhosted

**Title:** Havoc: a self-hosted toy that turns a webpage into a physical world you can wreck (one container, stores nothing)

**Body:**

I've been building Havoc, a physics playground for webpages. You press "Unleash world" and the page becomes materials: shoot the headline and the letters fall, set a photo on fire and it burns in from a glowing edge, pour water and it pools on the cards below and soaks into paper. Press Escape and the page comes back exactly as it was. There's no toolbar on screen: right-click and the tools open in a ring where you're aiming.

[demo video]

Why it's here and not just on a website:

- **One small container.** `ghcr.io/northcoded/havoc`, a static site behind a tiny Node server, about 50 MB of RAM.
- **Stores nothing on the server.** No accounts, no database, no volumes to back up.
- **No calls home.** No analytics, telemetry or third-party scripts; everything runs in your browser.
- **Locked-down compose file.** Read-only, no capabilities, no-new-privileges, non-root, bound to localhost unless you change it.
- Works on a phone, and there's a Synology Container Manager walkthrough.

```yaml
services:
  havoc:
    image: ghcr.io/northcoded/havoc:latest
    restart: unless-stopped
    ports: ["127.0.0.1:8797:8797"]
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
```

There's also a lab page with 13 repeatable experiments (a bridge that sags then cracks, wood vs metal in a pool, heated glass) that I use to check the physics hasn't regressed.

MIT licensed. Honest caveats: it's a toy, it leans on your CPU, the image is amd64 only for now, and there's no login, so don't put it on the open internet without your proxy's auth. I build it with a lot of help from AI coding assistants, and test every change in a real browser.

Repo, compose file and docs: https://github.com/Northcoded/havoc

Happy to hear what breaks, and which materials you'd add.

---

## r/webdev (second audience)

**Title:** I made the DOM physical: letters fall, photos burn pixel by pixel, Escape puts it all back

**Body:**

Havoc reads a live page (text, images, cards, panels) and turns it into a two-layer simulation:

- a cellular simulation in a worker for loose stuff: water, fire, sand, snow, lava, steam, heat
- Matter.js for everything solid that comes off the page: individual glyphs, beams, glass panes, shards

Each element gets a material (paper, wood, glass, metal) and behaves like it. Paper wicks water and soaked edges stop burning. Decks sag before they crack. Shot holes in a photo leave burnt rims, and the pixels that fall out keep their colour and pile on the next ledge.

There's no toolbar: right-click opens a ring of tools around the pointer, so the page stays clean.

The page itself is never rewritten; Havoc draws over it and hands every element back when you press Escape.

[demo video]

Stack: plain JavaScript, no build step, zero runtime dependencies besides vendored copies of Matter.js and, for the tool wheel, Three.js. Tests run in Node (`node --test`) plus Playwright checks that actually play the playground and every lab experiment.

There's an experimental headless core too: seeded, fixed-step worlds that run in Node or a worker, with TypeScript declarations.

https://github.com/Northcoded/havoc

Built with heavy AI assistance; I'm happy to talk about how that's gone, good and bad.

---

## Show HN

**Title:** Show HN: Havoc – turn a webpage into a physical world, then press Escape

**Body:**

Havoc turns the page you're looking at into materials you can wreck. Text and images become paper, wood, glass or metal; a cellular simulation in a worker handles water, fire, sand, steam and heat; Matter.js moves the solid pieces, down to individual letters. Escape restores the page.

Some details I enjoyed working out: paper wicks water and damp edges stop burning; pictures break into their own pixels, which keep their colour as they fall; beams sag before they crack; water only shows reflections once a pool is still.

It's MIT-licensed plain JS with no build step and no runtime dependencies beyond Matter.js. There's a lab with 13 repeatable experiments and browser tests that play them. You can self-host it as a single read-only container that stores nothing.

No hosted demo yet, sorry. `docker run -p 127.0.0.1:8797:8797 ghcr.io/northcoded/havoc` or `npm start` from a clone.

Disclosure: it's developed with a lot of help from AI coding assistants.

https://github.com/Northcoded/havoc

---

## Short social post

> Made a webpage you can wreck. Shoot the headline, burn the photos, flood the cards, then press Escape and it's all back. Runs in your browser, self-hosts in one container.
> https://github.com/Northcoded/havoc

(Under 280 characters with the link. Attach the MP4.)

---

## Five headlines

1. Make a mess of any webpage, then press Escape
2. Havoc: the DOM, but physical
3. Shoot, burn, flood and shatter a webpage, and put it all back
4. A physics playground where the page is the level
5. Letters fall, glass breaks, water pools: meet Havoc

---

## Product description

**Short (one line):** Havoc turns a webpage into a physical world you can wreck and restore.

**Long:**

Havoc is a physics playground for the web. Press a button and the page in front of you becomes real materials: headlines are made of letters that fall when you shoot them, photos burn in from a glowing edge and crumble into their own pixels, water pools on cards and soaks into paper, glass cracks and beams sag. Press Escape and everything is exactly where it was.

Under the hood a cellular simulation handles loose matter like water, fire and sand while Matter.js moves the solid pieces. A lab of 13 repeatable experiments keeps the physics honest. Havoc runs entirely in your browser, has no runtime dependencies, and self-hosts as one small read-only container that stores nothing.
