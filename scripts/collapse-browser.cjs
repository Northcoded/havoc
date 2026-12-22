// With npm start running, set CHROMIUM_PATH if using system Chromium.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// On a computer the playground hides its toolbar; bring it back the way a person would, through the tool ring.
const showBar=async p=>{await p.waitForFunction(()=>document.querySelector('#elements-host')?.shadowRoot?.querySelector('.hud'));await p.mouse.click(700,500,{button:'right'});await p.locator('.rad .g',{hasText:'Controls'}).hover();await p.locator('.rad .t[aria-label=Toolbar]').click();};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await browser.newPage({viewport:{width:1280,height:900}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(15000);
    const stats=()=>p.evaluate(()=>__elements.stats_());
    async function advance(steps){
      const first=await stats(), start=Date.now();
      let s=first;
      while(s.simulationSteps-first.simulationSteps<steps){
        assert.ok(Date.now()-start<30000,'simulation stalled');
        await p.waitForTimeout(200);
        s=await stats();
      }
      console.log(s.simulationSteps,s.bodies.length,'bodies',s.counts[2],'water',s.displaced,'displacements',
        ((s.simulationSteps-first.simulationSteps)*1000/(Date.now()-start)).toFixed(1),'steps/s');
      return s;
    }
    await p.goto('http://127.0.0.1:8797/lab.html');
    await p.selectOption('#experiment','collapse');
    await p.click('#run');
    await p.waitForSelector('#remove-post:enabled');
    // Capture the loaded scene as soon as the worker applies the drops.
    // The post timer follows wall time even when rendering is slow.
    // (polled from here: a result handed back through waitForFunction sometimes arrived empty)
    let initial=null;
    for(const end=Date.now()+20000;Date.now()<end;await p.waitForTimeout(16)){
      const s=await p.evaluate(()=>__elements.stats_());
      if(s?.bodies?.length===3){initial=s;break;}
    }
    assert.ok(initial,'the loaded scene appears');
    assert.deepEqual(initial.bodies.map(b=>b.material),['wood','metal','wood']);
    assert.ok(initial.counts[2]>10000 && initial.displaced===0);
    // Run takes the post away after two seconds, however many steps that is on this machine.
    for(const start=Date.now();;){
      if((await stats()).bodies.filter(b=>b.material==='glass').length>=2)break;
      assert.ok(Date.now()-start<45000,'the load did not break the glass');
      await p.waitForTimeout(200);
    }
    const end=await advance(80);
    assert.ok(end.bodies.filter(b=>b.material==='glass').length>=2);
    assert.ok(end.bodies.find(b=>b.material==='metal').y>initial.bodies[1].y+50);
    assert.ok(end.displaced>0);
    assert.equal(end.counts[2],initial.counts[2]);
    const r=await p.locator('#stage').boundingBox();
    for(const b of end.bodies){
      assert.ok(b.x*2>=r.x && b.x*2<=r.x+r.width && b.y*2>=r.y && b.y*2<=r.y+r.height);
    }
    await p.click('#reset');
    assert.equal(await p.locator('#stage>*:visible').count(),4);
    await p.goto('http://127.0.0.1:8797/');
    await p.click('#launch');
    await showBar(p);
    await p.click('[data-world="dent"]');
    const card=await p.locator('.gallery article').nth(2).boundingBox();
    await p.mouse.click(card.x+card.width*.6,card.y+14);
    const bent=await advance(3);
    assert.ok(bent.bodies.some(b=>b.strain>0));
    await p.getByText('Destruction',{exact:true}).click();
    await p.click('[data-world="fracture"]');
    const b=bent.bodies.find(b=>b.strain);
    await p.mouse.click(b.x*2,b.y*2);
    const broken=await advance(4);
    assert.ok(broken.bodies.filter(f=>f.parent).length>=2);
    assert.ok(await p.evaluate(()=>__elements.textureStats.fragmentCells>0));
    await p.getByText('Materials',{exact:true}).click();
    await p.click('.tooltray [data-id=t2]');
    assert.equal(await p.locator('[data-world][aria-pressed=true]').count(),0);
    await p.click('summary');
    await p.click('[data-restore]');
    await p.waitForSelector('#elements-host',{state:'detached'});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})();
