const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 768 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:8797/otherworld.html');
    await page.waitForFunction(() => document.querySelector('#hud').textContent.includes('People 5'));
    await page.click('[data-tool="Water"]');
    await page.mouse.click(690, 350);
    await page.click('[data-tool="Fire"]');
    await page.mouse.click(510, 495);
    await page.click('#reset');
    await page.mouse.move(0,0);
    await page.waitForFunction(() => document.querySelector('#entries').textContent.includes('salvaged'), undefined, { timeout: 60000 });
    await page.click('#summon');
    for (let i=0; i<3; i++) await page.click('#pulse');
    await page.waitForFunction(() => document.querySelector('#omen').textContent === 'THE REBELLION');
    await page.click('#dismiss');
    assert.deepEqual(errors, []);
    console.log('Otherworld colony and Giant passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
