const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(10000);
    await page.goto('http://127.0.0.1:8797/internet.html');
    const at=value=>page.waitForFunction(v=>document.querySelector('[data-part=slider]')?.dataset.value===v,value);
    await at('100');
    await page.locator('[data-tilt]').fill('-30');
    await at('0');
    await page.waitForSelector('[data-part=scrollbar][data-value="100"]');
    const kinds=await page.evaluate(async()=>{
      const {scan}=await import('/simulation/living-dom.mjs');
      const found=scan(document.body);
      return found.filter(n=>n.kind!=='slider'||n.parent).map(n=>n.kind);
    });
    for(const k of ['slider','header','footer','nav','card','scrollbar']) assert.ok(kinds.includes(k),k);
    await page.click('[data-rock=header]');
    await page.waitForFunction(()=>Math.abs(parseFloat(document.querySelector('header').style.transform.slice(7)))>.01);
    await page.click('[data-jolt]');
    await page.waitForSelector('[data-part=switch][data-on=true]');
    await page.click('[data-reset]');
    await page.evaluate(()=>{
      const el=document.createElement('input');
      el.type='range';
      document.querySelector('[data-machine]').append(el);
    });
    await page.waitForFunction(()=>document.querySelectorAll('[data-part=slider]').length===4);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-part],[inert]').count(),0);
    assert.equal(await page.locator('[data-machine] input').first().inputValue(),'65');
    await page.setViewportSize({width:390,height:844});
    await page.click('[data-living-toggle]');
    await at('100');
    await page.keyboard.press('Escape');
    await page.goto('http://127.0.0.1:8797/');
    await page.click('[data-living-toggle]');
    await at('100');
    await page.click('[data-part=button]');
    assert.equal(await page.textContent('#play'),'Play');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-part]').count(),0);
    await page.click('#play');
    assert.equal(await page.textContent('#play'),'Pause');
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
