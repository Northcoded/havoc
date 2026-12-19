// Shared by the standalone Physics stage and the Elements worker.
// Dimensions and velocities use the caller's world units.
globalThis.HavocGlyph = {
  // Merge identical horizontal runs into non-overlapping rectangles. Coarsen
  // noisy outlines only when they would generate too many contact pairs.
  outline(mask, width, height, left, top, w, h) {
    for (let step = 1; ; step *= 2) {
      const boxes = [], active = new Map();
      const cols = Math.ceil(width / step), rows = Math.ceil(height / step);
      const pixels = new Uint8Array(cols * rows);
      for (let i = 0; i < mask.length; i++) if (mask[i])
        pixels[Math.floor(i / width / step) * cols + Math.floor(i % width / step)] = 1;
      for (let y = 0; y < rows && boxes.length <= 24; y++) {
        for (let x = 0; x < cols;) {
          if (!pixels[y * cols + x]) { x++; continue; }
          const start = x;
          while (x < cols && pixels[y * cols + x]) x++;
          const key = start * (cols + 1) + x, prev = active.get(key);
          if (prev && prev.end === y) prev.end++;
          else {
            const box = { start, x, y, end: y + 1 };
            boxes.push(box);
            active.set(key, box);
          }
        }
      }
      if (boxes.length > 24) continue;
      const sx = i => left + Math.min(width, i * step) * w / width;
      const sy = i => top + Math.min(height, i * step) * h / height;
      return boxes.map(b => ({
        x: (sx(b.start) + sx(b.x)) / 2, y: (sy(b.y) + sy(b.end)) / 2,
        w: sx(b.x) - sx(b.start), h: sy(b.end) - sy(b.y)
      }));
    }
  },
  body({Bodies, Body}, x, y, w, h, angle, feel, boxes) {
    const opts = { friction: .4, slop: .02, label: 'L', ...feel };
    if (!boxes?.length)
      return Bodies.rectangle(x, y, Math.max(2, w), Math.max(2, h * .82), { ...opts, angle });
    const parts = boxes.map(p => Bodies.rectangle(x + p.x, y + p.y, p.w, p.h, opts));
    const body = parts.length === 1 ? parts[0] : Body.create({ ...opts, parts });
    // The worker rotates about the ink centroid, the DOM about the text box.
    // Keep that pivot even when the raster is asymmetric or downsampled.
    const inertia = parts.reduce((sum, p) => sum + p.inertia +
      p.mass * ((p.position.x - x) ** 2 + (p.position.y - y) ** 2), 0);
    Body.setCentre(body, {x, y});
    Body.setInertia(body, inertia);
    Body.setAngle(body, angle);
    return body;
  },
  kick(Body, body, dx, dy, vx, vy, omega, spin, rand) {
    const outward = Math.sign(dx || rand(-1, 1));
    Body.setVelocity(body, {
      x: vx - omega * dy + outward * rand(.3, 1.5),
      y: vy + omega * dx + rand(-.8, .8)
    });
    Body.setAngularVelocity(body, omega + spin + rand(-.15, .15));
  }
};
