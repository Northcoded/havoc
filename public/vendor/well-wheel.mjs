/* The tool wheel that lives in the Well: which tools, where they sit, pointing, pressing and keys. The Well draws it.
   Whoever uses it supplies the tools and says what happens when one is picked:
     host        where to put it                       groups     [{ name, icon }], clockwise from the top
     tools(i)    group i's tools: [{ full, name, icon, color, kind, desc, group, ... }]
     current()   the tool in hand, or nothing          pick(tool) it was chosen
     size        { get(), set(n) } for the brush       page(x, y, half)  a canvas of the page there, or nothing
     pageColor() [r, g, b]                             spill(bit), rubble(x, y, r0, r1, tool, tones), shake(x, y), sound */
import { createWell } from './havoc-well.mjs';
import { ready } from './well-ink.mjs';

const TAU = Math.PI * 2;
export async function makeWellWheel(o) {
  await ready;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let dead = false;
  const well = createWell({ tune: o.tune, lost: () => { dead = true; close(true); o.lost && o.lost(); } }); well.warm();
  let R = null, shut = -1e9, group = null;
  // the press that closes the wheel must not also reach the page behind it
  function swallow() { const eat = e => { if (!e.isTrusted) return; e.stopPropagation(); e.preventDefault(); removeEventListener('click', eat, true); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 600); }
  function close(quiet, hit) {
    if (!R) return; const r = R; R = null; shut = performance.now(); cancelAnimationFrame(r.raf); r.back.remove(); for (const b of r.el.querySelectorAll('button')) b.remove(); r.el.style.pointerEvents = 'none'; r.el.removeAttribute('role');
    if (dead) { r.el.remove(); return; }
    const x = parseFloat(r.el.style.left) + r.C, y = parseFloat(r.el.style.top) + r.C;
    well.end(() => r.el.remove(), { hit: quiet ? null : hit, pop: quiet || !o.rubble ? null : () => o.rubble(x, y, r.R0, r.OUT, hit, well.tones()) }); o.closed && o.closed();
  }
  function open(x, y) {
    if (dead) return; close(true);
    const small = Math.min(innerWidth, innerHeight) < 600, K = Math.min(.82, (Math.min(innerWidth, innerHeight) - (small ? 14 : 40)) / 700), SZ = Math.round(688 * K), C = SZ / 2, R0 = 122 * K, R1 = 214 * K, T0 = 226 * K, T1 = 334 * K, OUT = 344 * K, F = Math.max(small ? .74 : 1, K / .82);
    x = Math.min(Math.max(x, C + 8), innerWidth - C - 8); y = Math.min(Math.max(y, C + 8), innerHeight - C - 8);
    const back = document.createElement('div'); back.className = 'rad-back'; const el = document.createElement('div'); el.className = 'rad rad-well'; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Havoc tools');
    Object.assign(el.style, { left: x - C + 'px', top: y - C + 'px', width: SZ + 'px', height: SZ + 'px' });
    const pt = (r, a) => [C + Math.cos(a) * r, C + Math.sin(a) * r], n = o.groups.length, span = TAU / n, ang = i => -Math.PI / 2 + i * span, half = well.reach(OUT);
    const inHand = () => o.current(), cur0 = inHand(); if (group == null) group = cur0 ? cur0.group : 0; else if (cur0) group = cur0.group;
    const st = { hot: group, hover: null, want: null, tiles: [], gl: new Array(n).fill(0), switched: 0, ptr: null, wt: null };
    let page = null; try { page = o.page ? o.page(x, y, half) : null; } catch { page = null; }
    el.append(well.begin({ K, C, R0, R1, T0, T1, OUT, F, pageColor: o.pageColor(), page, now: performance.now(), still, shake: o.shake, sound: o.sound }));
    const same = (a, b) => a && b && a.full === b.full;
    function layout() {
      const list = st.list, m = list.length, step = TAU / m, s0 = ang(st.hot) - TAU / 2;   // the open group's tools share the whole ring, centred on their group
      if (!st.wt) { st.wt = new Array(m).fill(1); st.wv = new Array(m).fill(0); st.lift = new Array(m).fill(0); st.lv = new Array(m).fill(0); }
      const sum = st.wt.reduce((a, b) => a + b, 0); let acc = s0;
      st.tiles = list.map((t, k) => {
        const w = step * m * st.wt[k] / sum, a0 = acc, a1 = acc += w, c = (a0 + a1) / 2;
        // where the tile's floor and ceiling are at rest, so matter always lies on something
        const rc = s0 + step * (k + .5), hw = Math.min(.62, step / 2 * (m > 12 ? 1.5 : 1.15)), ys = []; for (const q of [-1, -.5, 0, .5, 1]) for (const r of [T0, T1]) ys.push(Math.sin(rc + q * hw) * r);
        return { ...t, k, a0, a1, c, r: (T0 + T1) / 2, top: Math.min(...ys), bottom: Math.max(...ys) };
      });
    }
    function draw() {   // names and icons belong to the blocks themselves: the Well cuts them into stone and glass
      if (!st.list) st.list = o.tools(st.hot); layout();
      if (st.btn === st.hot) return; st.btn = st.hot; for (const b of el.querySelectorAll('button')) b.remove();
      // a real button over every block, for keyboards, screen readers and tests
      const btn = (cls, r, a, label) => { const [bx, by] = pt(r, a), b = document.createElement('button'); b.className = cls; b.textContent = label; b.setAttribute('aria-label', label); Object.assign(b.style, { left: bx + 'px', top: by + 'px', width: 74 * K + 'px', height: 74 * K + 'px' }); el.append(b); return b; };
      o.groups.forEach((g, i) => { const b = btn('g', (R0 + R1) / 2, ang(i), g.name); b.setAttribute('aria-haspopup', 'menu'); b.onfocus = () => { if (b.matches(':focus-visible')) swap(i); }; b.onclick = e => { e.stopPropagation(); swap(i); }; });
      for (const t of st.tiles) { const b = btn('t', t.r, t.c, t.full); b.setAttribute('role', 'menuitem'); if (t.desc) b.title = t.full + ': ' + t.desc; b.onfocus = () => { if (b.matches(':focus-visible')) hover(t.k); }; b.onclick = e => { if (e.detail === 0) { e.stopPropagation(); pick(st.tiles[t.k]); } }; }
    }
    function swap(i) { clearTimeout(st.intent); st.want = null; if (st.hot === i) return; st.hot = group = i; st.hover = null; st.wt = null; st.list = null; st.switched = performance.now(); draw(); if (still) frame(); }
    // passing over a group on the way out to a tool shouldn't swap the ring: only a pause on it does
    function aim(i) { if (st.hot === i || st.want === i) { if (st.hot === i) { clearTimeout(st.intent); st.want = null; } return; } clearTimeout(st.intent); st.want = i; st.intent = setTimeout(() => { if (R && R.el === el && st.want === i) swap(i); }, 170); }
    function hover(k) { if (st.hover === k) return; st.hover = k; draw(); if (still) frame(); }
    function pick(t) { close(false, { ...t, i: t.k }); o.pick(t); }
    const where = e => { const dx = e.clientX - x, dy = e.clientY - y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); st.ptr = [dx, dy];
      if (d >= R0 && d <= R1) return ['g', ((Math.round((a + Math.PI / 2) / span) % n) + n) % n];
      if (d >= T0 && d <= T1 + 12 * K) { const t = st.tiles.find(t => { let q = a; while (q < t.a0) q += TAU; while (q > t.a0 + TAU) q -= TAU; return q <= t.a1; }); return ['t', t ? t.k : null]; } return ['', null]; };
    el.addEventListener('pointermove', e => { const [w, k] = where(e); if (w === 'g') { aim(k); if (st.hover != null) hover(null); } else { clearTimeout(st.intent); st.want = null; hover(w === 't' ? k : null); } });
    // a mouse picks on click; a finger looks first (press and slide) and picks where it lifts
    el.addEventListener('pointerdown', e => { const [w, k] = where(e); if (e.pointerType !== 'mouse') { el.setPointerCapture(e.pointerId); if (w === 't') hover(k); } if (w === 'g') swap(k); });
    el.addEventListener('pointerup', e => { const [w, k] = where(e); if (w === 't' && k != null && (e.button === 0 || e.button === 2)) { if (e.button === 0) swallow(); pick(st.tiles[k]); } });
    el.addEventListener('contextmenu', e => e.preventDefault()); back.addEventListener('contextmenu', e => { e.preventDefault(); open(e.clientX, e.clientY); });
    back.addEventListener('pointerdown', e => { if (e.button !== 2) { e.stopPropagation(); swallow(); close(); } });
    back.addEventListener('pointermove', e => { st.ptr = [e.clientX - x, e.clientY - y]; hover(null); });
    const wheel = e => { e.preventDefault(); o.size.set(Math.min(16, Math.max(1, o.size.get() + (e.deltaY < 0 ? 1 : -1)))); if (still) frame(); }; back.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('wheel', wheel, { passive: false });
    o.host.append(back, el); R = { el, back, C, R0, OUT, raf: 0, swap, hover, st }; draw(); requestAnimationFrame(() => el.classList.add('in'));
    let springT = 0, lastF = performance.now();
    function frame() {
      if (!R || R.el !== el) return; const now = performance.now(), dt = Math.min(.1, (now - lastF) / 1000), m = st.wt.length; lastF = now; let moving = false;
      springT = still ? 40 : Math.min(6, springT + dt * 60); const big = m > 12 ? 1.8 : m > 4 ? 1.26 : 1.10;
      for (; springT >= 1; springT--) for (let k = 0; k < m; k++) { const want = st.hover == null ? 1 : k === st.hover ? big : 1; st.wv[k] = st.wv[k] * .62 + (want - st.wt[k]) * .22; st.wt[k] += st.wv[k]; const l = k === st.hover ? 1 : 0; st.lv[k] = st.lv[k] * .66 + (l - st.lift[k]) * .16; st.lift[k] += st.lv[k]; if (Math.abs(st.wv[k]) > .002 || Math.abs(want - st.wt[k]) > .004) moving = true; }
      if (moving || still) layout();
      const sel = inHand(), h = st.hover != null ? st.tiles[st.hover] : sel || st.tiles[0];
      const tiles = st.tiles.map(t => ({ ...t, kind: t.kind || '', hover: st.hover === t.k, sel: !!same(sel, t), lift: Math.max(0, st.lift[t.k]) }));
      const groups = o.groups.map((g, i) => { st.gl[i] += ((st.want === i ? 1 : 0) - st.gl[i]) * .2; return { c: ang(i), half: span / 2, name: g.name, icon: g.icon, hot: i === st.hot, lift: st.gl[i] }; });
      well.frame({ now, tiles, groups, hub: { name: h.name, icon: h.icon, desc: h.desc || '', group: o.groups[h.group ?? st.hot].name, brush: o.size.get(), color: h.color, kind: h.kind || '', on: st.hover != null }, pointer: st.ptr, switched: st.switched, spill: o.spill && (b => o.spill({ ...b, x: b.x + x, y: b.y + y })) });
      if (!still) R.raf = requestAnimationFrame(frame);
    }
    frame();
  }
  return { open, close, well, get radial() { return R; }, isOpen: () => !!R || performance.now() - shut < 350,
    demo: (g, k) => { if (R) { if (g != null) R.swap(g); if (k !== undefined) { R.hover(k); const t = R.st.tiles[k]; if (t) R.st.ptr = [Math.cos(t.c) * t.r, Math.sin(t.c) * t.r]; } } } };
}
export const WELL_CSS = `.rad-back{position:fixed;inset:0;pointer-events:auto;z-index:20}
.rad.rad-well{position:fixed;z-index:21;opacity:0;transition:opacity .09s;cursor:pointer;touch-action:none;transform:none;pointer-events:auto;user-select:none;-webkit-user-select:none}.rad.rad-well.in{opacity:1}
.rad-well button{position:absolute;transform:translate(-50%,-50%);border:0;border-radius:50%;background:none;padding:0;cursor:pointer;color:transparent;font-size:1px;overflow:hidden}.rad-well button:focus-visible{outline:3px solid #d9ee9d;outline-offset:2px}`;
