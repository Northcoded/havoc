// Run against npm start with Playwright available and CHROMIUM_PATH set if needed.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// On a computer the playground hides its toolbar; bring it back the way a person would, through the tool ring.
const showBar=async p=>{await p.waitForFunction(()=>document.querySelector('#elements-host')?.shadowRoot?.querySelector('.hud'));await p.mouse.click(700,500,{button:'right'});await p.locator('.rad .g',{hasText:'Controls'}).hover();await p.locator('.rad .t[aria-label=Toolbar]').click();};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:8797/');
    const h=await page.locator('h1').boundingBox();
    await page.click('#launch');
    // the playground starts with a clean screen: no toolbar, a ring on right-click
    await page.waitForFunction(()=>document.querySelector('#elements-host')?.shadowRoot?.querySelector('.hud.gone'));
    await page.mouse.click(700,500,{button:'right'});
    assert.equal(await page.locator('.rad .g').count(),6,'six groups on the ring');
    await page.locator('.rad .g',{hasText:'Destruction'}).hover();
    // the ring swaps after a short pause on a group, so passing over one on the way to a tool doesn't change it
    await page.locator('.rad .t[aria-label=Blast]').waitFor({timeout:2000});
    assert.ok(await page.locator('.rad .t[aria-label=Blast]').isVisible(),'the group fans out its tools');
    await page.mouse.wheel(0,-100);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rad').count(),0,'Escape closes the ring');
    assert.equal(await page.evaluate(()=>__elements.active),true,'and leaves the world running');
    await page.keyboard.press('Shift+F10');
    assert.equal(await page.locator('.rad').count(),1,'Shift+F10 opens it from the keyboard');
    await page.keyboard.press('Escape');
    await showBar(page);
    assert.equal(await page.locator('.hud.gone').count(),0,'Controls, Toolbar brings the bar back');
    const tool=async name=>{
      await page.click('[data-world="'+name+'"]');
      assert.equal(await page.locator('[data-world][aria-pressed=true]').count(),1);
    };
    const stats=()=>page.evaluate(()=>__elements.stats_());
    const benchmark=async label=>{
      const a=await stats(),start=Date.now();
      await page.waitForTimeout(3000);
      const b=await stats();
      console.log(label, ((b.simulationSteps-a.simulationSteps)*1000/(Date.now()-start)).toFixed(1),
        'steps/s',b.bodies.length,'bodies');
      return b;
    };
    // the left toolbar tucks away to a tab and comes back
    await page.click('.tuck');
    await page.waitForFunction(()=>{const h=document.querySelector('#elements-host');const b=(h.shadowRoot||h).querySelector('.hud');return b.getBoundingClientRect().right<40;});
    await page.click('.tuck');
    await page.waitForFunction(()=>{const h=document.querySelector('#elements-host');const b=(h.shadowRoot||h).querySelector('.hud');return b.getBoundingClientRect().left>0;});
    await tool('shoot');
    await page.mouse.click(h.x+90,h.y+h.height/2);
    const shot=await benchmark('Make');
    if(shot.bodies.filter(b=>b.glyph).length!==4)console.log('shot missed: h1',JSON.stringify(h),'now',JSON.stringify(await page.locator('h1').boundingBox()),'hud',JSON.stringify(await page.evaluate(()=>{const e=document.querySelector('#elements-host');const b=(e.shadowRoot||e).querySelector('.hud').getBoundingClientRect();return [b.left,b.top,b.right,b.bottom];})),'bodies',JSON.stringify(shot.bodies.slice(0,6)));
    assert.equal(shot.bodies.filter(b=>b.glyph).length,4);
    assert.ok(shot.bodies.some(b=>Math.abs(b.angle)>.1));
    await tool('weight');
    // A weight dropped above the masthead must pass the decorative rule.
    await page.mouse.click(190,12);
    await page.waitForFunction(()=>__elements.stats_().then(s=>s.bodies.some(b=>b.material==='metal' && b.y>30)));
    await page.waitForTimeout(500);
    assert.ok((await stats()).bodies.some(b=>b.material==='metal'));
    await page.getByText('Experimental forces',{exact:true}).click();
    await tool('sink');
    // Expose the landing area even when all four letters are behind the tools.
    await page.click('.tuck');
    await page.waitForFunction(()=>{const h=document.querySelector('#elements-host');return (h.shadowRoot||h).querySelector('.hud').getBoundingClientRect().right<40;});
    const bar=await page.locator('.hud').first().boundingBox();
    const clear=b=>!bar || b.x*2<bar.x-8 || b.x*2>bar.x+bar.width+8 || b.y*2<bar.y-8 || b.y*2>bar.y+bar.height+8;
    const target=(await stats()).bodies.find(b=>b.glyph && b.y>50 && b.y<300 && clear(b));
    assert.ok(target);
    await page.mouse.click(target.x*2,target.y*2);
    const end=await benchmark('Black hole');
    assert.ok(!end.bodies.some(b=>b.id===target.id));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#elements-host',{state:'detached'});
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})();
