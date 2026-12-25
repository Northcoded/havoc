import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';

const vendor=new URL('../public/vendor/',import.meta.url), read=f=>readFileSync(new URL(f,vendor),'utf8');
const files=['well-wheel.mjs','havoc-well.mjs','well-tanks.mjs','well-ink.mjs','well-font.mjs','well-sound.mjs','three.havoc.min.mjs'];

test('the 3D wheel loads only its own local files',()=>{
  for(const f of files){
    const src=read(f);
    for(const [,from] of src.matchAll(/(?:^|\n)\s*(?:import|export)[^'"\n]*from\s*['"]([^'"]+)['"]/g)){assert.match(from,/^\.\//,f+' → '+from);assert.ok(existsSync(new URL(from,vendor)),f+' → '+from);}
    if(f!=='three.havoc.min.mjs')assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g,''),/\bfetch\(|https?:\/\/(?!openfontlicense|github)/,f);
  }
});

test('every tool on the wheel has a scene of its own',async()=>{
  const engine=read('elements-engine.js'), at=engine.indexOf('const RING_META = {'), meta=engine.slice(at,engine.indexOf('\n    };',at));
  const names=[...meta.matchAll(/'([^']+)':\[/g)].map(m=>m[1]);
  const {SCENE}=await import(new URL('well-tanks.mjs',vendor));
  assert.ok(names.length>30);
  for(const n of names)assert.ok(SCENE[n],'no scene for '+n);
});

test('the engine keeps a flat wheel for browsers without a graphics card, and lets go of the 3D one on exit',()=>{
  const engine=read('elements-engine.js');
  assert.match(engine,/softwareGL\(\)\?Promise\.resolve\(null\):import\(/);
  assert.match(engine,/if\(!well\)return open\(x,y\);/);
  assert.match(engine,/well\?\.close\(true\); radial = null; api\.openRadial = null;/);
});

test('third-party parts of the wheel keep their notices',()=>{
  const notices=readFileSync(new URL('../THIRD_PARTY_NOTICES.md',import.meta.url),'utf8');
  assert.match(read('three.havoc.min.mjs').slice(0,200),/MIT License\. Copyright \(c\) 2010-2026 three\.js authors/);
  assert.match(notices,/Three\.js/);assert.match(notices,/Chakra Petch/);
  assert.match(read('well-font.LICENSE.txt'),/SIL OPEN FONT LICENSE Version 1\.1/i);
  assert.ok(readdirSync(vendor).includes('matter.min.js'));
});
