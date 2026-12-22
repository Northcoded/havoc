// Shared helpers for the README captures: a local server, a visible cursor, and smooth pointer movement.
const {spawn} = require('node:child_process');
const path = require('node:path');

async function server() {
  if (process.env.HAVOC_URL) return {url: process.env.HAVOC_URL, stop() {}};
  const port = 8811;
  const child = spawn(process.execPath, ['scripts/serve.mjs'], {cwd: path.resolve(__dirname, '../..'), env: {...process.env, PORT: String(port)}, stdio: 'ignore'});
  await new Promise(r => setTimeout(r, 600));
  return {url: `http://127.0.0.1:${port}`, stop: () => child.kill()};
}

// A drawn cursor, so recordings show where the pointer is. Added after the world starts and marked
// data-havoc-ignore, so Havoc never turns it into part of the page.
async function cursor(page) {
  await page.evaluate(() => {
    if (document.querySelector('#demo-cursor')) return;
    const c = document.createElement('div');
    c.id = 'demo-cursor'; c.setAttribute('data-havoc-ignore', '');
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2l18 9-8 2-3 8z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, {position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(-100px,-100px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.45))'});
    document.documentElement.append(c);
    addEventListener('pointermove', e => { c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`; }, {capture: true});
  });
}

// Eased pointer travel, like a person moving a mouse.
function pointer(page) {
  let at = {x: 720, y: 500};
  return {
    async move(x, y, ms = 600) {
      const n = Math.max(5, Math.round(ms / 45)), from = {...at};
      for (let k = 1; k <= n; k++) {
        const t = k / n, e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
        await page.waitForTimeout(ms / n);
      }
      at = {x, y};
    },
    async click(x, y, ms) { await this.move(x, y, ms); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); },
    async hold(x, y, hold, ms) { await this.move(x, y, ms); await page.mouse.down(); await page.waitForTimeout(hold); await page.mouse.up(); },
    async drag(x1, y1, x2, y2, ms = 1200) { await this.move(x1, y1); await page.mouse.down(); await this.move(x2, y2, ms); await page.mouse.up(); },
    async press(locator, ms) { const b = await locator.boundingBox(); await this.click(b.x + b.width / 2, b.y + b.height / 2, ms); },
  };
}

const box = async (page, sel, n = 0) => page.evaluate(([sel, n]) => { const b = document.querySelectorAll(sel)[n].getBoundingClientRect(); return {x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2}; }, [sel, n]);

// Pick a tool the way a person does: right-click where you're aiming, slide to the group, click the tool.
// group is the ring label (Physical, Destruction, Materials, Environment, Forces, Controls); name is the tool's label.
async function tool(page, ptr, group, name, at) {
  const p = at || {x: 720, y: 500};
  await ptr.move(p.x, p.y, 450);
  await page.mouse.click(p.x, p.y, {button: 'right'});
  await page.waitForTimeout(220);
  const g = page.locator('.rad .g', {hasText: group});
  const gb = await g.boundingBox();
  await ptr.move(gb.x + gb.width / 2, gb.y + gb.height / 2, 300);
  await page.waitForTimeout(220);
  await ptr.press(page.locator(`.rad .t[aria-label="${name}"]`), 320);
  await page.waitForTimeout(150);
}

// Screenshots use the same ring, without the pointer animation.
async function pickTool(page, group, name) {
  await page.mouse.click(720, 500, {button: 'right'});
  await page.locator('.rad .g', {hasText: group}).hover();
  await page.locator(`.rad .t[aria-label="${name}"]`).click();
}

module.exports = {server, cursor, pointer, box, tool, pickTool};
