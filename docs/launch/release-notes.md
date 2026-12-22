# Draft release notes

**Not published.** Havoc has no releases or tags. If you decide to tag a first release, this is a starting point. Pick the version yourself; `package.json` currently says 0.1.0.

---

## Havoc 0.1.0 (draft)

The first tagged release of Havoc, a physics playground that turns a webpage into a physical world. Press Escape and the page comes back.

### Highlights

- **A clean screen:** right-click opens a ring of tools where you're aiming; no toolbar on a computer.
- **Wreck a real page:** text, cards and pictures become paper, wood, glass and metal that crack, bend, burn and fall.
- **Tools:** shoot, weight, grab, dent, blast, fracture, knife, laser heat, gravity and black hole.
- **Materials:** fire, water, lava, ice, snow, sand, oil, acid, steam, gunpowder, lightning and fireworks.
- **Photos fall apart** into their own coloured pixels; shot holes burn from a glowing rim.
- **Water** pools, ripples, soaks into paper, puts out fires and drains through gaps.
- **The lab:** 13 repeatable experiments with pause, frame stepping, slow motion and diagnostics.
- **Phone layout** with a compact bar.
- **Self-hosting:** one read-only container, nothing stored on the server, compose file with secure defaults.

### Experimental

- Headless Havoc core (seeded, fixed-step worlds for Node, browsers and workers, with TypeScript declarations). The API may change.
- Engine lab, Living DOM.

### Prototypes

- Otherworld, Reality Lab and Intelligence Lab are included but rough.

### Known limitations

- The container image is `linux/amd64` only.
- No authentication; don't expose it publicly without a proxy in front.
- CPU-heavy on large windows and older phones.

### Licence

MIT. Matter.js and the sample photos keep their own terms (see THIRD_PARTY_NOTICES.md).

### Install

```sh
curl -fsSLO https://raw.githubusercontent.com/Northcoded/havoc/main/compose.yaml
docker compose up -d
```

Full history: [CHANGELOG.md](../../CHANGELOG.md).
