// Real host controls and worker traffic, including the paths outside the toolbar.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1100,height:800}});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      const post=Worker.prototype.postMessage;
      window.framesSent=0;
      Worker.prototype.postMessage=function(message,...args){
        if(message?.t==='frame')framesSent++;
        return post.call(this,message,...args);
      };
    });
    const go=path=>page.goto('http://127.0.0.1:8797/'+path);
    const ready=()=>page.locator('#elements-host .hud').waitFor({state:'attached'});
    const gone=()=>page.locator('#elements-host').waitFor({state:'detached'});
    const stats=()=>page.evaluate(()=>__elements.stats_());
    // Wait for the worker to commit the edit and use that very snapshot.
    async function untilStats(label,check){
      const end=Date.now()+15000;
      do{
        const sample=await stats();
        if(sample && check(sample))return sample;
        await page.waitForTimeout(40);
      }while(Date.now()<end);
      assert.fail('Timed out waiting for '+label);
    }
    const frames=()=>page.evaluate(()=>framesSent);
    const paused=()=>page.evaluate(()=>__elements.options.paused);
    const press=key=>page.keyboard.press(key);
    for(const site of ['news','shop','feed','wiki','rad','yard']){
      await go('sites/'+site+'.html');
      const button=page.locator('.hv-bar button');
      await button.click();
      await ready();
      if(site==='yard'){
        const s=await stats();
        assert.ok(s.counts[32]||s.counts[33]||s.counts[34],'loose page terrain is still present');
      }
      await press('Escape');
      await gone();
      assert.equal(await button.isVisible(),true,site);
      assert.equal(await button.innerText(),'Unleash world');
      await page.mouse.click(365,235,{button:'right'});
      await ready();
      await press('Shift+H');
      await gone();
      assert.equal(await button.isVisible(),true,site);
    }
    console.log('ok all demo launchers');
    await go('');
    await press('Shift+H');
    await ready();
    await press('Shift+H');
    await gone();
    await page.click('#launch');
    await ready();
    await press('Shift+F10');
    await page.waitForSelector('.rad');
    await press('Escape');
    assert.equal(await page.locator('#elements-host').count(),1);
    await press('Shift+H');
    await gone();
    assert.equal(await page.locator('#status').textContent(),'Restored');
    await press('Shift+H');
    await ready();
    assert.match(await page.locator('#status').textContent(),/active/);
    assert.equal(await page.locator('[data-restore]').count(),1);
    await page.mouse.click(600,420,{button:'right'});
    await page.locator('.rad .g',{hasText:'Controls'}).hover();
    await page.locator('.rad .t[aria-label=Toolbar]').click();
    await page.locator('#elements-host summary').click();
    await page.getByRole('button',{name:'Engine lab',exact:true}).click();
    const lab=page.locator('[data-engine-panel]');
    await lab.getByLabel('Sample material').selectOption('grass');
    assert.match(await lab.locator('#cell').innerText(),/^grass · tick 1/);
    await lab.locator('#save').click();
    await lab.locator('#second').click();
    await lab.locator('#restore').click();
    assert.match(await lab.locator('#log').innerText(),/^Restored tick 1$/);
    await lab.locator('#worker').click();
    await lab.getByText(/Pass · 120 ticks/).waitFor();
    await lab.locator('[data-close]').click();
    await press('Escape');
    await gone();
    console.log('ok home shortcut, grass reload and worker replay');

    await page.click('#launch');
    await ready();
    await press('Space');
    await page.evaluate(()=>__elements.spawn(440,300,__elements.M.WATER,14,1));
    assert.ok(await paused());
    const wet=await untilStats('the complete water disk',s=>s.counts[2]===613);
    const point=[441,301];
    assert.equal(await page.evaluate(async xy=>(await __elements.probe(xy))[0],point),2);
    const card=()=>page.evaluate(()=>__elements.sceneRect(
      [...document.querySelectorAll('article')].find(el=>el.querySelector('h2')?.textContent==='Ocean basin')
    ));
    const original=await card();
    for(const size of [{width:1080,height:800},{width:550,height:650},{width:1210,height:880}]){
      await page.setViewportSize(size);
      await page.waitForTimeout(500);
      const current=await stats();
      assert.deepEqual(current.counts,wet.counts);
      assert.equal(current.simulationSteps,wet.simulationSteps);
      const scale=Math.min(size.width/1100,size.height/800);
      const moved=await card();
      assert.ok(Math.abs(moved.left-((size.width-1100*scale)/2+original.left*scale))<.01);
      assert.ok(Math.abs(moved.top-((size.height-800*scale)/2+original.top*scale))<.01);
      const screen=[(size.width-1100*scale)/2+point[0]*scale,(size.height-800*scale)/2+point[1]*scale];
      assert.equal(await page.evaluate(async xy=>(await __elements.probe(xy))[0],screen),2);
    }
    // In the enlarged view the brush must land at the screen point. Hovering
    // alone should neither plough the world nor request rendering buffers.
    const beforeHover=await frames();
    await page.mouse.move(715,330,{steps:6});
    await page.waitForTimeout(150);
    assert.equal(await frames(),beforeHover);
    await press('5');
    await page.mouse.click(715,330);
    await untilStats('the resized brush stroke',s=>s.counts[2]>wet.counts[2]);
    assert.equal(await page.evaluate(async()=>(await __elements.probe([715,330]))[0]),2);
    assert.equal((await stats()).simulationSteps,wet.simulationSteps);
    await press('Space');
    await untilStats('physics to advance',s=>s.simulationSteps>wet.simulationSteps+2);
    await press('Escape');
    await gone();
    console.log('ok resize retained',wet.counts[2],'water cells and aligned probes');
    await page.setViewportSize({width:1100,height:800});
    await go('lab.html');
    await page.selectOption('#experiment','collapse');
    await page.click('#run');
    await page.waitForSelector('#remove-post:enabled');
    await untilStats('the three test bodies',s=>s.bodies.length===3);
    await page.click('#pause');
    assert.ok(await paused());
    await page.waitForTimeout(300);
    const a=await stats(),count=await frames();
    assert.ok(count>0 && a.counts[2]>10000);
    await page.waitForTimeout(2250);
    assert.equal(await frames(),count,'no worker frame requests while paused');
    assert.equal((await stats()).simulationSteps,a.simulationSteps);
    assert.equal(await page.locator('#remove-post').isEnabled(),true,'automatic removal suspended');
    await page.setViewportSize({width:950,height:750});
    await page.waitForTimeout(500);
    const resized=await stats();
    assert.deepEqual(resized.bodies,a.bodies);
    assert.deepEqual(resized.counts,a.counts);
    assert.equal(await frames(),count);
    const stage=await page.locator('#stage').boundingBox();
    const water=await page.evaluate(async r=>(await __elements.probe([r.x+r.width*.5,r.y+r.height*.9]))[0],stage);
    assert.equal(water,2,'resized stage is aligned to the existing pool');
    await page.click('#step');
    await untilStats('physics to advance',s=>s.simulationSteps>a.simulationSteps);
    await page.waitForTimeout(200);
    assert.equal((await stats()).simulationSteps,a.simulationSteps+1);
    assert.equal(await frames(),count+1);
    await page.click('#pause');
    assert.equal(await paused(),false);
    await untilStats('physics to advance',s=>s.simulationSteps>a.simulationSteps+2);
    await press('Space');
    assert.ok(await paused());
    await press('Space');
    assert.equal(await paused(),false);
    await page.waitForSelector('#remove-post:disabled');
    await press('Escape');
    await gone();
    assert.deepEqual(errors,[]);
    console.log('ok pause, single step, resume, automatic actions and idle frames');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
