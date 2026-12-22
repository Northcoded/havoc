#!/usr/bin/env node
// Renders scripts/branding/social-preview.html to docs/assets/branding/social-preview.png (1280×640).
const {chromium} = require('playwright');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  const page = await browser.newPage({viewport: {width: 1280, height: 640}});
  await page.goto('file://' + path.resolve(__dirname, 'social-preview.html'));
  await page.waitForTimeout(300);
  await page.screenshot({path: path.resolve(__dirname, '../../docs/assets/branding/social-preview.png')});
  await browser.close();
})();
