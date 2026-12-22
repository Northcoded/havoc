// Every laboratory experiment, the pool after a collapse, and the phone layout.
// Run through npm run test:browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// On a computer the tools live in the ring that right-click opens.
const pick=async(p,group,name)=>{await p.waitForFunction(()=>document.querySelector('#elements-host')?.shadowRoot?.querySelector('.hud'));await p.mouse.click(700,500,{button:'right'});await p.locator('.rad .g',{hasText:group}).hover();await p.locator(`.rad .t[aria-label="${name}"]`).click();assert.equal(await p.locator('.rad').count(),0,'the ring closes after a pick');};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const stats=()=>page.evaluate(()=>__elements.stats_());
    async function until(label,ok,ms=45000){
      const start=Date.now();
      for(;;){
        const s=await stats();
        if(s && await ok(s))return s;
        assert.ok(Date.now()-start<ms,label+' did not happen: '+JSON.stringify(s.bodies));
        await page.waitForTimeout(250);
      }
    }
    let floor;   // in cells: where the stage sits depends on the machine's fonts
    const run=async id=>{
      await page.selectOption('#experiment',id);
      const r=await page.locator('#stage').boundingBox();
      floor=(r.y+r.height)/2;
      await page.click('#run');
      await page.waitForFunction(()=>document.querySelector('#readout').textContent.startsWith('Elapsed'));
      assert.equal(await page.evaluate(()=>__elements.rigidEnabled),true,id);
    };
    const only=(s,material)=>s.bodies.filter(b=>b.material===material);
    // On the pile, not crumpled, and in the same place and at the same angle for 40 steps.
    let seen=null;
    const atRest=(s,b)=>{
      if(!b || b.y<floor-60 || b.strain>.3)return false;
      if(!seen || Math.hypot(b.x-seen.x,b.y-seen.y)>1.5 || Math.abs(b.angle-seen.angle)>.03)seen={...b,step:s.simulationSteps};
      return s.simulationSteps-seen.step>=40;
    };
    await page.goto('http://127.0.0.1:8797/lab.html');
    if(process.env.CHECK_FONT)await page.addStyleTag({content:`body,button,select{font-family:"${process.env.CHECK_FONT}"!important}`});
    const expected={
      domino:s=>s.bodies.length===7 && s.bodies.every(b=>Math.abs(b.angle)>.8),
      glass:s=>only(s,'glass').length>=4,
      impact:s=>only(s,'glass').length>=4,
      heavy:s=>atRest(s,only(s,'metal')[0]),
      displace:s=>only(s,'wood').length && only(s,'metal')[0]?.y>only(s,'wood')[0].y+20,
      float:s=>only(s,'wood').length && only(s,'metal')[0]?.y>only(s,'wood')[0].y+20,
      snow:s=>s.counts[13]>500,
      bridge:s=>s.bodies.length>=2 && s.bodies.some(b=>Math.abs(b.angle)>.8),
      ice:s=>s.counts[3]<300 && s.counts[2]>800
    };
    const ids=await page.$$eval('#experiment option',o=>o.map(x=>x.value));
    assert.equal(ids.length,13);
    for(const id of ids){
      await run(id);
      if(id==='support'){
        // Touching the stage keeps the post until its button is pressed.
        const r=await page.locator('#stage').boundingBox();
        await page.mouse.click(r.x+20,r.y+20);
        await page.waitForTimeout(2600);
        assert.equal((await stats()).bodies.length,0);
        await page.click('#remove-post');
        await until('beam fall',s=>s.bodies.length && s.bodies.every(b=>b.y>floor-40));
      }else if(expected[id])await until(id,expected[id]);
      else await until(id,s=>s.simulationSteps>20);
      console.log('ok',id);
    }

    await run('collapse');
    await until('glass break',s=>only(s,'glass').length>1);
    const surface=()=>page.evaluate(async()=>{
      const r=document.querySelector('#stage').getBoundingClientRect(),points=[],rows=Math.floor(r.height/2),tops=[];
      for(let x=r.left+12;x<r.right-12;x+=10)for(let k=0;k<rows;k++)points.push(x,r.top+k*2);
      const cells=await __elements.probe(points);
      for(let c=0;c<cells.length;c+=rows)tops.push(cells.slice(c,c+rows).indexOf(2));
      return Math.max(...tops)-Math.min(...tops);
    });
    await until('level pool',async()=>await surface()<=3);
    console.log('ok pool levels');
    assert.deepEqual(errors,[]);

    // Fire on a photo of the playground: it spreads by itself, and Restore brings the page back.
    await page.goto('http://127.0.0.1:8797/');
    await page.click('#launch');
    await pick(page,'Materials','Fire');
    const photo=await page.locator('.photo img').first().boundingBox();
    await page.mouse.move(photo.x+photo.width*.35,photo.y+90);
    await page.mouse.down();
    await until('photo catches fire',s=>s.counts[10]>40);
    await page.mouse.up();
    const lit=await stats();
    await until('photo burns on',s=>s.counts[14]<lit.counts[14]-600 && s.counts[10]>40);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#elements-host',{state:'detached'});
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('body *')].some(e=>e.style.visibility==='hidden')),false);
    assert.deepEqual(errors,[]);
    console.log('ok burning photo');

    // A shot tears the photo: pieces and crumbs come off, most of it stays up.
    // Restoring takes a moment; a click before it has finished is ignored.
    for(let tries=0;!(await page.locator('#elements-host').count());tries++){
      assert.ok(tries<20,'the playground opens again');
      await page.click('#launch');
      await page.waitForTimeout(500);
    }
    const whole=await until('page stands',s=>s.counts[14]>1000);
    await pick(page,'Physical','Shoot');
    await page.mouse.click(photo.x+photo.width*.4,photo.y+90);
    const torn=await until('photo tears',s=>s.counts[14]<whole.counts[14]-60);
    assert.ok(torn.counts[14]>whole.counts[14]*.7,'one shot leaves most of the page standing');
    await until('crumbs fall',s=>s.counts[24]>5);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#elements-host',{state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('ok torn photo');

    const phone=await browser.newPage({viewport:{width:390,height:844}});
    await phone.goto('http://127.0.0.1:8797/');
    const widths=await phone.$$eval('.gallery article',a=>a.map(x=>Math.round(x.getBoundingClientRect().width)));
    assert.equal(new Set(widths).size,1,'phone cards differ in width: '+widths);
    assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),390);
    // Scrolled down, a copy of the launch button follows; picking a physical tool tucks the sheet away and keeps it and its size on the bar.
    const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const thumb=await touch.newPage();
    const thumbErrors=[];thumb.on('pageerror',e=>thumbErrors.push(e.message));
    await thumb.goto('http://127.0.0.1:8797/');
    await thumb.evaluate(()=>scrollTo(0,document.querySelector('.photo').getBoundingClientRect().top+scrollY-120));
    await thumb.waitForSelector('.float-launch.show');
    await thumb.tap('.float-launch');
    await thumb.waitForSelector('#elements-host');
    await thumb.waitForFunction(()=>window.__elements && __elements.stats_);
    await thumb.getByText('More',{exact:true}).tap();
    await thumb.locator('[data-world=shoot]').first().tap();
    await thumb.waitForSelector('.mini .minisize input');
    assert.equal(await thumb.locator('.hud.open').count(),0,'the sheet tucks away after picking Shoot');
    const pic=await thumb.evaluate(()=>{const b=document.querySelector('.photo img').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2,b.top]});
    assert.ok(pic[2]>0 && pic[2]<300,'the world starts where the page was scrolled');
    const before=(await thumb.evaluate(()=>__elements.stats_())).counts[14];
    await thumb.touchscreen.tap(pic[0],pic[1]);
    await thumb.waitForFunction(n=>__elements.stats_().then(s=>s.counts[14]<n-20),before);
    assert.deepEqual(thumbErrors,[]);
    await touch.close();
    console.log('ok phone layout');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
