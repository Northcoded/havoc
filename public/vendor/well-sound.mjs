/* What the Well sounds like: stone cracking, tiles landing, glass going. Everything is made on the spot from noise and tones,
   nothing is recorded. where() gives { ctx, out } while sound is on, or nothing. */
export function makeSounds(where) {
  let noise = null, bus = null, busCtx = null, lastTick = 0; const R = Math.random, rnd = (a, b) => a + R() * (b - a);
  function go(fn) {
    const w = where(); if (!w || !w.ctx || w.ctx.state === 'closed') return; const c = w.ctx;
    if (busCtx !== c) { busCtx = c; const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; noise = n;
      bus = c.createDynamicsCompressor(); bus.threshold.value = -16; bus.ratio.value = 5; bus.attack.value = .002; bus.release.value = .16; const g = c.createGain(); g.gain.value = 1.5; bus.connect(g); g.connect(w.out); }
    fn(c, c.currentTime + .004);
  }
  const place = (c, g, pan) => { if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(bus); } else g.connect(bus); };
  function hiss(c, t, dur, f0, f1, q, vol, type, pan, attack = .002) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); place(c, g, pan); s.start(t, R() * 1.4); s.stop(t + dur + .03); }
  function tone(c, t, dur, f0, f1, vol, type = 'sine', pan, attack = .003) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); place(c, g, pan); o.start(t); o.stop(t + dur + .03); }
  const rubble = (c, t, n, over, vol, pan = 0) => { for (let k = 0; k < n; k++) { const at = t + Math.pow(R(), 1.6) * over; hiss(c, at, rnd(.02, .07), rnd(300, 1500), rnd(180, 700), rnd(1.5, 5), vol * rnd(.3, 1), 'bandpass', pan + rnd(-.6, .6)); } };
  return {
    open: quick => go((c, t) => { const v = quick ? .55 : 1; for (let k = 0; k < (quick ? 5 : 11); k++) hiss(c, t + Math.pow(R(), 2) * .11, rnd(.012, .04), rnd(2200, 6500), rnd(1200, 3000), 1.2, .5 * v, 'bandpass', rnd(-.5, .5), .001); hiss(c, t + .05, quick ? .28 : .6, 900, 90, .7, .95 * v, 'lowpass', 0); tone(c, t + .05, quick ? .34 : .8, 120, 27, .85 * v); if (!quick) { tone(c, t + .05, .16, 210, 60, .4, 'triangle'); rubble(c, t + .18, 24, 1.1, .16); } else rubble(c, t + .1, 7, .4, .1); }),
    land: (pan, many) => go((c, t) => { const v = many ? .15 : .30; tone(c, t, .11, rnd(150, 185), 58, v, 'sine', pan); hiss(c, t, .05, rnd(1100, 1700), 300, .9, v * .8, 'bandpass', pan, .001); }),
    lift: pan => { const now = performance.now(); if (now - lastTick < 45) return; lastTick = now; go((c, t) => { tone(c, t, .07, 250, 120, .13, 'sine', pan); hiss(c, t, .025, 2600, 1400, 2.5, .10, 'bandpass', pan, .001); tone(c, t + .012, .16, rnd(2350, 2550), 2300, .012, 'sine', pan); }); },
    group: () => go((c, t) => { hiss(c, t, .24, 240, 520, .8, .22, 'bandpass', 0, .05); tone(c, t, .2, 70, 105, .22, 'sine', 0, .05); }),
    smash: (pan, quick) => go((c, t) => { tone(c, t, .3, 170, 38, .8, 'sine', pan * .4); hiss(c, t, .16, 7000, 2600, .6, .7, 'highpass', pan, .001); hiss(c, t + .01, .3, 5200, 3400, 1.4, .3, 'bandpass', pan); for (let k = 0; k < (quick ? 9 : 24); k++) { const at = t + .015 + Math.pow(R(), 1.7) * (quick ? .3 : .75), f = rnd(2100, 7600); tone(c, at, rnd(.05, .24), f, f * .985, rnd(.015, .06), R() < .5 ? 'sine' : 'triangle', pan + rnd(-.6, .6), .001); } }),
    shut: soft => go((c, t) => { const v = soft ? .45 : 1; hiss(c, t, .17, 220, 1500, 1.1, .24 * v, 'bandpass', 0, .15); }),
    snap: soft => go((c, t) => { const v = soft ? .5 : 1; tone(c, t, .42, 105, 27, .85 * v); hiss(c, t, .2, 700, 120, .7, .6 * v, 'lowpass', 0); rubble(c, t + .05, soft ? 8 : 22, soft ? .4 : .95, .15 * v); }),
  };
}
