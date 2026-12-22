#!/usr/bin/env node
// Records the README demo: the playground, wrecked with real tools, then restored with Escape.
// Output: a WebM in docs/assets/demos/raw/, which scripts/capture/encode-demo.sh turns into the GIF and MP4.
//   node scripts/capture/demo.cjs        (needs Playwright; set CHROMIUM_PATH to use your own Chromium)
const {chromium} = require('playwright');
const fs = require('node:fs');
const {server, cursor, pointer, box, tool} = require('./common.cjs');

(async () => {
  const srv = await server();
  const out = 'docs/assets/demos/raw';
  fs.mkdirSync(out, {recursive: true});
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  const size = {width: 1440, height: 1000};
  const context = await browser.newContext({viewport: size, recordVideo: {dir: out, size}});
  const page = await context.newPage();
  await page.goto(srv.url + '/');
  await page.waitForTimeout(900);
  await cursor(page);
  const ptr = pointer(page);
  await page.mouse.move(720, 500);

  const launch = await box(page, '#launch');
  await ptr.click(launch.cx, launch.cy, 900);
  await page.waitForFunction(() => window.__elements && window.__elements.stats_);
  await page.waitForTimeout(700);
  await cursor(page);

  const h1 = await box(page, 'h1');
  const photo = await box(page, '.photo img');
  const snaps = await Promise.all([0, 1, 2, 3].map(n => box(page, '.snap img', n)));
  if (process.env.DEBUG) console.log(JSON.stringify({h1, photo, snaps}));

  // shoot the headline, then the coffee
  await tool(page, ptr, 'Physical', 'Shoot', {x: h1.x + h1.w * .7, y: h1.cy + 220});
  await ptr.click(h1.x + h1.w * .62, h1.cy, 700); await page.waitForTimeout(350);
  await ptr.click(h1.x + h1.w * .86, h1.cy, 400); await page.waitForTimeout(500);
  await ptr.click(snaps[0].cx, snaps[0].cy - 20, 700); await page.waitForTimeout(250);
  await ptr.click(snaps[0].cx + 60, snaps[0].cy + 30, 300); await page.waitForTimeout(800);

  // set the mountains alight
  await tool(page, ptr, 'Materials', 'Fire', {x: photo.x + photo.w * .55, y: photo.cy});
  await ptr.hold(photo.x + photo.w * .55, photo.cy + 30, 700, 700);
  await page.waitForTimeout(1500);

  // blast the cat and the rocket
  await tool(page, ptr, 'Destruction', 'Blast', {x: snaps[1].cx + 120, y: snaps[1].cy - 160});
  await ptr.click(snaps[1].cx, snaps[1].cy, 800); await page.waitForTimeout(1200);
  await ptr.click(snaps[2].cx, snaps[2].cy - 30, 700); await page.waitForTimeout(1800);

  // and back
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__elements?.active, null, {timeout: 8000}).catch(() => {});
  await page.waitForTimeout(1600);

  const video = page.video();
  await context.close();
  const file = await video.path();
  fs.renameSync(file, `${out}/demo.webm`);
  await browser.close(); srv.stop();
  console.log(`${out}/demo.webm`);
})();
