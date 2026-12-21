const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:8797/');
    const {main, worker, intact}=await page.evaluate(async()=>{
      async function run(url) {
        const {createWorld}=await import(url);
        const w=createWorld({width:40,height:32,seed:12345});
        for(let x=0;x<40;x++) w.addMaterial('stone',x,31);
        w.addMaterial('fire',18,20);
        w.addMaterial('sand',10,2);
        w.addMaterial('water',30,6);
        w.stepTicks(12);
        const {tick,materials,life,heat}=w.inspect();
        w.dispose();
        return {tick,materials:[...materials],life:[...life],heat:[...heat]};
      }
      const url=new URL('/simulation/index.mjs',location.href).href;
      const before=window.ElementsENGINE;
      const main=await run(url);
      if(window.ElementsENGINE!==before) throw Error('Page engine replaced');
      const src='const run='+run.toString()+'; self.onmessage=async e=>{'+
        'const listener=self.onmessage; try {const worker=await run(e.data);'+
        'postMessage({worker,intact:self.onmessage===listener})}catch(err){postMessage({error:String(err)})}}';
      const blob=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
      const thread=new Worker(blob,{type:'module'});
      let timer;
      try {
        const reply=await new Promise((resolve,reject)=>{
          timer=setTimeout(()=>reject(Error('Module worker timed out')),10000);
          thread.onerror=e=>reject(Error(e.message));
          thread.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
          thread.postMessage(url);
        });
        return {main,...reply};
      } finally {
        clearTimeout(timer);
        thread.terminate();
        URL.revokeObjectURL(blob);
      }
    });
    assert.equal(intact,true);
    assert.equal(main.tick,12);
    assert.ok(main.materials.includes(1) && main.materials.includes(2));
    assert.deepEqual(worker,main);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
