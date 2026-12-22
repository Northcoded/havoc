#!/usr/bin/env node
// Captures the README screenshots from the real pages. Nothing is mocked: each shot is the page after
// real tool use. Writes WebP files to docs/assets/screenshots/.
//   node scripts/capture/screenshots.cjs   (needs Playwright; Pillow converts PNG to WebP)
const {chromium, devices} = require('playwright');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const {server, box, pickTool} = require('./common.cjs');
const out = 'docs/assets/screenshots';
const tmp = fs.mkdtempSync(require('node:os').tmpdir() + '/havoc-shots-');

const webp = (png, name, width) => execFileSync('python3', ['-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
w = int(sys.argv[3])
if im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
im.save(sys.argv[2], 'WEBP', quality=82, method=6)`, png, `${out}/${name}.webp`, String(width)]);

async function launched(page, url) {
  await page.goto(url);
  await page.waitForTimeout(700);
  await page.click('#launch');
  await page.waitForFunction(() => window.__elements && window.__elements.active);
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('#elements-host').shadowRoot.querySelector('.rad-hint')?.remove());
}
const RING = {'[data-world=shoot]': ['Physical', 'Shoot'], '.tooltray [data-id=t4]': ['Materials', 'Fire'], '.tooltray [data-id=t2]': ['Materials', 'Water'],
  '[data-world=blast]': ['Destruction', 'Blast'], '[data-world=fracture]': ['Destruction', 'Fracture']};
const pick = (page, _group, selector) => pickTool(page, ...RING[selector]);

(async () => {
  fs.mkdirSync(out, {recursive: true});
  const srv = await server();
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  const shot = async (page, name, width, clip) => { const f = `${tmp}/${name}.png`; await page.screenshot({path: f, clip}); webp(f, name, width); console.log(name); };

  // 1. the playground, mid-mess
  {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
    await launched(page, srv.url + '/');
    const h1 = await box(page, 'h1'), photo = await box(page, '.photo img');
    const snaps = await Promise.all([0, 1, 2, 3].map(n => box(page, '.snap img', n)));
    await pick(page, 'Physical tools', '[data-world=shoot]');
    for (const fx of [.62, .86]) { await page.mouse.click(h1.x + h1.w * fx, h1.cy); await page.waitForTimeout(250); }
    await page.mouse.click(snaps[0].cx - 30, snaps[0].cy - 10); await page.waitForTimeout(200);
    await pick(page, 'Materials', '.tooltray [data-id=t4]');
    await page.mouse.move(photo.x + photo.w * .55, photo.cy + 30); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
    await pick(page, 'Destruction', '[data-world=blast]');
    await page.mouse.click(snaps[1].cx, snaps[1].cy); await page.waitForTimeout(400);
    await pick(page, 'Destruction', '[data-world=fracture]');
    await page.mouse.click(snaps[3].cx, snaps[3].cy);
    await page.waitForTimeout(2600);
    await page.mouse.move(1300, 60);
    await shot(page, 'playground', 1440);
    await page.close();
  }

  // 1b. the tool ring, open over the page
  {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
    await launched(page, srv.url + '/');
    await page.mouse.click(720, 500, {button: 'right'});
    await page.locator('.rad .g', {hasText: 'Materials'}).hover();
    await page.locator('.rad .t[aria-label="Fire"]').hover();
    await page.waitForTimeout(1500);
    const r = await page.locator('.rad').boundingBox();   // the wheel lives in Havoc's shadow root: a locator reaches it
    await shot(page, 'ring', 1100, {x: r.x - 10, y: r.y - 10, width: r.width + 20, height: r.height + 20});
    await page.close();
  }

  // 2. photos: shot holes, fire and water on a real photograph
  {
    const page = await browser.newPage({viewport: {width: 1440, height: 1000}, deviceScaleFactor: 2});
    await launched(page, srv.url + '/');
    const cat = await box(page, '.snap img', 1), c = await box(page, '.snap img', 2);
    await pick(page, 'Physical tools', '[data-world=shoot]');
    await page.mouse.click(c.x + c.w * .3, c.y + c.h * .45); await page.waitForTimeout(150);
    await page.mouse.click(c.x + c.w * .7, c.y + c.h * .6);
    await pick(page, 'Materials', '.tooltray [data-id=t4]');
    await page.mouse.move(cat.x + cat.w * .5, cat.y + cat.h * .4); await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up();
    await page.waitForTimeout(1400);
    await pick(page, 'Materials', '.tooltray [data-id=t2]');
    await page.mouse.move(cat.x + cat.w * .2, cat.y + 8); await page.mouse.down();
    for (let k = 0; k <= 20; k++) { await page.mouse.move(cat.x + cat.w * (.2 + k * .015), cat.y + 8); await page.waitForTimeout(40); }
    await page.mouse.up(); await page.waitForTimeout(1500);
    await page.mouse.move(1300, 60);
    await shot(page, 'photos', 1400, {x: cat.x - 12, y: cat.y - 12, width: c.x + c.w - cat.x + 24, height: c.h + 70});
    await page.close();
  }

  // 3-4. the lab: bridge collapse and water displacement
  for (const [ex, name, wait] of [['bridge', 'lab-bridge', 9000], ['displace', 'lab-water', 4500]]) {
    const page = await browser.newPage({viewport: {width: 1280, height: 860}});
    await page.goto(srv.url + '/lab.html');
    await page.selectOption('#experiment', ex); await page.waitForTimeout(300);
    await page.click('#run'); await page.waitForTimeout(wait);
    const st = await box(page, '#stage'), ins = await box(page, '#instructions');
    await shot(page, name, 1280, {x: st.x - 16, y: ins.y - 14, width: st.w + 32, height: st.y + st.h - ins.y + 30});
    await page.close();
  }

  // 5. phone layout with a tool held
  {
    const context = await browser.newContext({...devices['iPhone 13']});
    const page = await context.newPage();
    await page.goto(srv.url + '/');
    await page.evaluate(() => scrollTo(0, document.querySelector('.photo').getBoundingClientRect().top + scrollY - 120));
    await page.waitForTimeout(500);
    await page.tap('.float-launch'); await page.waitForTimeout(1300);
    const im = await box(page, '.photo img');
    await page.getByText('More', {exact: true}).tap(); await page.waitForTimeout(300);
    await page.locator('[data-world=shoot]').first().tap(); await page.waitForTimeout(400);
    await page.touchscreen.tap(im.x + im.w * .3, im.cy); await page.waitForTimeout(300);
    await page.touchscreen.tap(im.x + im.w * .66, im.cy + 20); await page.waitForTimeout(1800);
    await shot(page, 'phone', 390);
    await context.close();
  }

  await browser.close(); srv.stop();
})();
