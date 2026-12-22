const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// On a computer the playground hides its toolbar; bring it back the way a person would, through the tool ring.
const showBar=async p=>{await p.waitForFunction(()=>document.querySelector('#elements-host')?.shadowRoot?.querySelector('.hud'));await p.mouse.click(700,500,{button:'right'});await p.locator('.rad .g',{hasText:'Controls'}).hover();await p.locator('.rad .t[aria-label=Toolbar]').click();};

// This exact fixture executes in Node, a Chromium page and a module worker.
async function trace(url) {
  const {createWorld}=await import(url);
  const w=createWorld({width:8,height:8,seed:12345}),events=[],hashes=[];
  for(const type of ['materialChanged','ignited','extinguished','structureCollapsed'])
    w.on(type,e=>events.push(e));
  for(let i=0;i<10000;i++){
    if(i%500===0) {
      w.clear(4,7);w.addMaterial('timber',4,7);w.ignite(4,7);
      w.addMaterial('water',0,0);w.addMaterial('sand',6,2);
    }
    w.stepTicks();
    const data=JSON.stringify(w.save());
    let h=2166136261;
    for(let j=0;j<data.length;j++) h=Math.imul(h^data.charCodeAt(j),16777619);
    hashes.push(h>>>0);
  }
  w.dispose();
  return {hashes,events};
}
(async()=>{
  const expected=await trace('../public/simulation/index.mjs');
  assert.ok(expected.events.some(e=>e.type==='ignited'));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:8797/');
    const url=new URL('/simulation/index.mjs',page.url()).href;
    const main=await page.evaluate(trace,url);
    const worker=await page.evaluate(async({url,source})=>{
      const blob=URL.createObjectURL(new Blob(['('+source+')('+JSON.stringify(url)+').then(result=>postMessage(result))'],{type:'text/javascript'}));
      const thread=new Worker(blob,{type:'module'});
      let timer;
      try {
        return await new Promise((resolve,reject)=>{
          thread.onmessage=e=>resolve(e.data);
          thread.onerror=e=>reject(Error(e.message));
          timer=setTimeout(()=>reject(Error('Parity timeout')),30000);
        });
      } finally {clearTimeout(timer);thread.terminate();URL.revokeObjectURL(blob);}
    },{url,source:trace.toString()});
    for(const item of [main,worker]) {
      assert.equal(item.hashes.length,10000);
      for(let i=0;i<10000;i++) assert.equal(item.hashes[i],expected.hashes[i],'tick '+(i+1));
      assert.deepEqual(item.events,expected.events);
    }
    await page.click('#launch');
    await showBar(page);
    await page.locator('#elements-host summary').click();
    await page.getByRole('button',{name:'Engine lab',exact:true}).click();
    const lab=page.locator('[data-engine-panel]');
    await lab.getByText(/chunks awake/).waitFor();
    await lab.locator('#ignite').click();
    assert.match(await lab.locator('#cell').innerText(),/burning/);
    await lab.locator('#save').click();
    await lab.locator('#second').click();
    await lab.locator('#restore').click();
    assert.match(await lab.locator('#log').innerText(),/Restored tick 2/);
    await lab.locator('#checks').click();
    assert.equal((await lab.locator('#results').innerText()).match(/Pass/g)?.length,4);
    await lab.locator('#worker').click();
    await lab.getByText(/Pass · 120 ticks/).waitFor();
    await lab.locator('#measure').click();
    await lab.getByText(/240 ticks/).waitFor();
    await lab.locator('[data-close]').click();
    assert.equal(await lab.count(),0);
    await page.keyboard.press('Escape');
    await page.locator('#elements-host').waitFor({state:'detached'});
    await page.goto('http://127.0.0.1:8797/lab.html');
    await page.click('#verify-core');
    assert.equal((await page.locator('#core-results').innerText()).match(/Pass/g)?.length,4);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
