// Exercise the standalone DOM font rasterizer as well as the worker tests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:8797/');
    await page.addScriptTag({url:'/vendor/glyph-physics.js'});
    const result=await page.evaluate(async()=>{
      const heading=document.createElement('h1');
      heading.style.cssText='font:bold 100px sans-serif';
      heading.textContent='O';
      document.body.replaceChildren(heading);
      let ring;
      const make=HavocGlyph.body;
      HavocGlyph.body=function(...args){
        ring=make.apply(this,args);
        return ring;
      };
      await Havoc.start('physics');
      const {x,y}=ring.position;
      const inside=Matter.Query.point([ring],{x,y}).length;
      const parts=ring.parts.length;
      Havoc.stop();
      return {inside,parts,restored:!document.querySelector('#havoc-host')};
    });
    assert.equal(result.inside,0);
    assert.ok(result.parts>1 && result.parts<=25);
    assert.ok(result.restored);
  }finally{await browser.close();}
})();
