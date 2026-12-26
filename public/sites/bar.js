// The little bar on Havoc's demo sites: back to the playground, and a button that unleashes the world.
// These pages are made up for wrecking; everything on them is real HTML that Havoc turns into materials.
(() => {
  const here = document.currentScript.src;
  const root = new URL('../', here);
  const html = document.documentElement;
  html.setAttribute('data-havoc-material-lab', '');
  html.setAttribute('data-havoc-rigid', '');
  const bar = document.createElement('div');
  bar.setAttribute('data-havoc-ignore', '');
  bar.innerHTML = `<style>
    .hv-bar{position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;gap:8px;align-items:center;font:600 14px/1 Inter,system-ui,sans-serif}
    .hv-bar a,.hv-bar button{display:inline-flex;align-items:center;gap:6px;height:42px;padding:0 16px;border-radius:999px;border:1px solid #ffffff22;text-decoration:none;cursor:pointer;font:inherit;box-shadow:0 8px 24px #0006}
    .hv-bar a{background:#151716;color:#eae9df}
    .hv-bar button{background:#d9ee9d;color:#1c2416;font-weight:800;border-color:#d9ee9d}
    .hv-bar a:focus-visible,.hv-bar button:focus-visible{outline:3px solid #73f2bd;outline-offset:2px}
    .hv-bar.live button{display:none}
  </style><div class="hv-bar"><a href="${root}sites.html">← Pages to wreck</a><button type="button">Unleash world</button></div>`;
  const go = bar.querySelector('button');
  const load = () => new Promise((res, rej) => { if (window.Havoc) return res(); const s = document.createElement('script'); s.src = new URL('havoc.js', root); s.onload = res; s.onerror = () => rej(new Error('Havoc did not load')); document.head.append(s); });
  const restore = () => {
    bar.querySelector('.hv-bar').classList.remove('live');
    go.textContent = 'Unleash world';
  };
  addEventListener('elements:ready', e => {
    if (e.detail.world === window.__elements) bar.querySelector('.hv-bar').classList.add('live');
  });
  addEventListener('elements:stopped', e => {
    if (e.detail.world === window.__elements) restore();
  });
  go.onclick = async () => {
    go.textContent = 'Loading…';
    try {
      await load();
      await window.Havoc.start('elements');
      if (!window.__elements?.active) restore();
    }
    catch (e) { go.textContent = 'Unleash world'; console.error(e); }
  };
  // right-click before the world is running starts it, so the browser's own menu doesn't pop up on a page made for wrecking
  addEventListener('contextmenu', e => {
    if (window.__elements?.active || bar.contains(e.target)) return;
    e.preventDefault();
    if (!bar.querySelector('.hv-bar').classList.contains('live') && go.textContent !== 'Loading…') go.click();
  });
  document.body.append(bar);
})();
