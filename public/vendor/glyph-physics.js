// Shared by the standalone Physics stage and the Elements worker.
// Dimensions and velocities use the caller's world units.
globalThis.HavocGlyph = {
  body(Bodies, x, y, w, h, angle, feel) {
    return Bodies.rectangle(x, y, Math.max(2, w), Math.max(2, h * .82),
      { friction: .4, slop: .02, label: 'L', angle, ...feel });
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
