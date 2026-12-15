/* Standalone Havoc unified world. Desk's pinned vendor files are intentionally untouched. */
(() => {
  'use strict';
  if (window.HavocUnifiedWorld) return;
  const registry = window.HavocTools;
  if (!registry) throw new Error('Havoc tool registry is missing');
  const { tools, byId, byKey } = registry;
  const script = document.currentScript;
  const base = new URL('.', script?.src || location.href);
  const load = name => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('vendor/' + name, base);
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('Missing ' + name)); };
    document.head.append(s);
  });
  let pending = Promise.resolve();
  let running = false, disposed = false, generation = 0;
  let selected = byId.water, brush = 8, pointer = null, hud = null, status = null, enabledRain = false, enabledSnow = false;
  let mode = 'world', world = null, physics = null;
  let priorFxHandler = null;
  const originalFX = window.CadenceFX;

  const listeners = new Set();
  const update = () => {
    if (!hud) return;
    hud.querySelectorAll('[data-tool]').forEach(b => {
      const active = b.dataset.tool === selected.id || (b.dataset.tool === 'rain' && enabledRain) || (b.dataset.tool === 'snowfall' && enabledSnow);
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    const out = hud.querySelector('[data-selection]');
    if (out) out.textContent = selected.name + ' · ' + selected.description;
  };
  function notify() {
    const snapshot = { active: running, mode, tool: selected.id, brush, rain: enabledRain, snow: enabledSnow };
    listeners.forEach(fn => { try { fn(snapshot); } catch (err) { console.warn('Havoc listener', err); } });
  }
  function paint(t, x, y, ox = x, oy = y) {
    if (!world?.active) return;
    if (t.action === 'strike') world.strike(x, y);
    else if (t.action === 'firework') world.firework(x, y);
    else if (t.action === 'erase') world.clearAt(x, y, Math.max(3, brush * (world.cellSize || 3)));
    else if (t.material && world.M[t.material] != null) world.paint(ox, oy, x, y, world.M[t.material], brush);
  }
  function action(t, x, y, ox = x, oy = y, move = false) {
    if (t.route === 'cells') { if (move && (t.action === 'strike' || t.action === 'firework')) return; paint(t, x, y, ox, oy); }
    else if (t.route === 'rigid' && !move) {
      if (t.rigid === 'blast') physics?.blast(x, y);
      else if (t.rigid === 'zerog' || t.rigid === 'quake') physics?.selectTool?.(t.rigid);
      else if (physics?.selectTool) physics.selectTool(t.rigid);
    }
  }
  function select(id) {
    const t = byId[id];
    if (!t) return false;
    if (t.route === 'ambient') {
      if (t.ambient === 'rain') enabledRain = !enabledRain;
      if (t.ambient === 'snow') enabledSnow = !enabledSnow;
      applyWeather();
    } else {
      selected = t;
      if (t.route === 'rigid') physics?.selectTool?.(t.rigid);
    }
    update(); notify(); return true;
  }
  function applyWeather() {
    if (!world?.active) return;
    world.set({ rain: enabledRain ? 7 : 0, snow: enabledSnow, everywhere: true });
  }
  function onDown(e) {
    if (!running || e.button !== 0 || e.target.closest?.('[data-havoc-controls]')) return;
    e.preventDefault(); pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    action(selected, pointer.x, pointer.y);
  }
  function onMove(e) {
    if (!pointer || pointer.id !== e.pointerId) return;
    e.preventDefault();
    action(selected, e.clientX, e.clientY, pointer.x, pointer.y, true);
    pointer.x = e.clientX; pointer.y = e.clientY;
  }
  function onUp(e) { if (pointer?.id === e.pointerId) pointer = null; }
  function onKey(e) {
    if (!running || e.altKey || e.metaKey || e.ctrlKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return;
    if (e.key === 'Escape' || (e.shiftKey && e.key.toLowerCase() === 'h')) {
      e.preventDefault(); e.stopImmediatePropagation(); stop(); return;
    }
    const t = byKey[e.key];
    if (t) { e.preventDefault(); e.stopImmediatePropagation(); select(t.id); }
  }
  function buildHud() {
    hud = document.createElement('div');
    hud.setAttribute('data-havoc-controls', '');
    hud.setAttribute('role', 'toolbar');
    hud.setAttribute('aria-label', 'Havoc unified tools');
    hud.innerHTML = `<style>
      [data-havoc-controls]{position:fixed;z-index:2147483647;bottom:16px;left:50%;transform:translateX(-50%);max-width:min(1120px,calc(100vw - 20px));color:#f2f1f4;font:500 12px/1.35 system-ui,sans-serif;background:rgba(17,19,27,.9);backdrop-filter:blur(20px);border:1px solid #ffffff29;border-radius:18px;padding:12px;box-shadow:0 16px 60px #0009;display:grid;gap:8px}
      [data-havoc-controls] .head{display:flex;align-items:center;gap:12px}
      [data-havoc-controls] strong{letter-spacing:.12em;color:#ff9c65}
      [data-havoc-controls] .readout{flex:1;color:#aeb7c1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      [data-havoc-controls] .tools{display:flex;gap:5px;overflow:auto;scrollbar-width:thin;padding-bottom:3px}
      [data-havoc-controls] button{background:#ffffff0e;color:#e6eaf0;border:1px solid #ffffff1c;border-radius:10px;padding:7px 10px;font:inherit;white-space:nowrap;cursor:pointer;min-height:36px}
      [data-havoc-controls] button.active{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 20%,#11131b);color:#fff}
      [data-havoc-controls] button:focus-visible{outline:2px solid #fff}
      [data-havoc-controls] label{display:flex;align-items:center;gap:6px;white-space:nowrap}
      [data-havoc-controls] input{width:74px;accent-color:#ff8855}
      @media(max-width:650px){[data-havoc-controls]{bottom:calc(8px + env(safe-area-inset-bottom));padding:8px;max-width:calc(100vw - 12px)}[data-havoc-controls] .readout{display:none}}
    </style><div class="head"><strong>HAVOC</strong><span class="readout" data-selection></span><label>Brush <input type="range" min="1" max="16" value="8" aria-label="Brush size"></label><button data-close aria-label="Restore page">Restore</button></div><div class="tools" aria-label="Simulation tools"></div>`;
    const row = hud.querySelector('.tools');
    for (const t of tools) {
      const b = document.createElement('button'); b.dataset.tool = t.id;
      b.style.setProperty('--accent', t.color); b.title = t.description;
      b.textContent = (t.key ? t.key + ' · ' : '') + t.name;
      b.onclick = () => select(t.id);
      row.append(b);
    }
    hud.querySelector('input').addEventListener('input', e => { brush = +e.target.value; notify(); });
    hud.querySelector('[data-close]').onclick = stop;
    document.documentElement.append(hud);
    update();
  }
  const fxHandler = event => {
    const d = event.detail || {}, w = world;
    if (!w?.active) return;
    if (d.type === 'blast') { w.explode(d.x, d.y, 7); w.spawn(d.x, d.y, w.M.FIRE, 5, 0.5, 15, 40); w.spawn(d.x, d.y + 10, w.M.SAND, 6, 0.4); }
    else if (d.type === 'melt') { w.spawn(d.x, d.y, w.M.LAVA, 4, 0.75); w.heatAt(d.x, d.y, 800, 2); }
    else if (d.type === 'fire') { w.spawn(d.x, d.y + 4, w.M.OIL, 4, 0.5); w.spawn(d.x, d.y, w.M.FIRE, 6, 0.65, 30, 80); }
    else if (d.type === 'acid') w.spawn(d.x, d.y, w.M.ACID, 4, 0.7);
    else if (d.type === 'hole') w.sink(d.x, d.y, 280, 7);
    else if (d.type === 'stop') { w.clear(w.M.PIXEL); w.clear(w.M.DRIP); w.unstamp(); }
    else if (d.type === 'pixels' && d.canvas) {
      const size = w.cellSize || 3, cw = Math.max(1, Math.round(d.w / size)), ch = Math.max(1, Math.round(d.h / size));
      try { const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(d.canvas, 0, 0, cw, ch);
        w.pixels(d.left, d.top, cw, ch, ctx.getImageData(0, 0, cw, ch).data, d.x, d.y, d.power || 2.4);
      } catch { /* Browser denies reading cross-origin pixels: no guessed colors. */ }
    }
  };
  const fxAdapter = {
    ...(originalFX || {}),
    world: () => Promise.resolve(world),
    want(key, options) {
      if (key === 'havoc') { world?.set({ rain: options?.rain || 0 }); return Promise.resolve(world); }
      return originalFX?.want ? originalFX.want(key, options) : Promise.resolve(world);
    }
  };
  function stop() {
    ++generation; running = false; pointer = null;
    removeEventListener('keydown', onKey, true);
    if (physics?.active) physics.stop();
    if (world?.active) world.stop();
    if (window.CadenceFX === fxAdapter) window.CadenceFX = originalFX;
    removeEventListener('havoc:fx', fxHandler);
    document.getElementById('havoc-unified-input')?.remove();
    hud?.remove(); hud = null;
    document.documentElement.classList.remove('havoc-open');
    notify();
  }
  async function start(request = 'world') {
    if (disposed) throw new Error('Havoc disposed');
    if (request === 'wizard') return legacyWizard();
    if (running) return;
    running = true; mode = 'world'; const token = ++generation;
    try {
      if (!window.ElementsWorld) await load('elements-engine.js');
      if (token !== generation) return;
      world = window.__havocUnifiedMatter || (window.__havocUnifiedMatter = window.ElementsWorld.create({ kind: 'ambient', cell: 3, floor: false, z: 2147483645 }));
      await world.start();
      if (token !== generation) return;
      window.CadenceFX = fxAdapter;
      addEventListener('havoc:fx', fxHandler);
      if (!window.Matter) await load('matter.min.js');
      if (!window.__havoc) { window.__havocOpts = { bare: true }; await load('havoc-engine.js'); }
      else window.__havoc.start({ bare: true });
      if (token !== generation) return;
      physics = window.__havoc;
      // Existing physics stencil/stamps and material forces feed this same world.
      applyWeather();
      const hit = document.createElement('div'); hit.id = 'havoc-unified-input';
      hit.style.cssText = 'position:fixed;inset:0;z-index:2147483646;touch-action:none;cursor:crosshair;background:transparent';
      hit.addEventListener('pointerdown', onDown); hit.addEventListener('pointermove', onMove);
      hit.addEventListener('pointerup', onUp); hit.addEventListener('pointercancel', onUp);
      document.documentElement.append(hit);
      addEventListener('keydown', onKey, true); buildHud(); update(); notify();
    } catch (err) { stop(); throw err; }
  }
  async function legacyWizard() {
    stop(); mode = 'wizard';
    if (!window.Matter) await load('matter.min.js');
    if (!window.HavocFight) await load('havoc-fight.js');
    await window.HavocFight.start();
  }
  const api = Object.freeze({
    start: request => (pending = pending.catch(() => {}).then(() => start(request))),
    stop, select, toolList: () => tools.map(t => ({ ...t })),
    get active() { return running; }, get world() { return world; },
    get physics() { return physics; }, get mode() { return mode; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    dispose() { if (disposed) return; stop(); disposed = true; listeners.clear(); }
  });
  window.HavocUnifiedWorld = api;
})();
