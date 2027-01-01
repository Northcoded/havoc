import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';

const vendor=new URL('../public/vendor/',import.meta.url), read=f=>readFileSync(new URL(f,vendor),'utf8');
const gun=read('havoc-gun.mjs'), engine=read('elements-engine.js');

test('the 3D pistol loads only local files, and every part of Three.js it asks for is in the build',async()=>{
  const froms=[...gun.matchAll(/(?:^|\n)\s*import[\s\S]*?from\s*['"]([^'"]+)['"]/g)].map(m=>m[1]);
  assert.deepEqual(froms,['./three.havoc.min.mjs']);assert.ok(existsSync(new URL(froms[0],vendor)));
  assert.doesNotMatch(gun.replace(/\/\*[\s\S]*?\*\//g,''),/\bfetch\(|https?:\/\//);
  const three=await import(new URL('three.havoc.min.mjs',vendor)), names=gun.match(/import \{([\s\S]*?)\} from/)[1].split(',').map(s=>s.trim()).filter(Boolean);
  assert.ok(names.length>20);
  for(const n of names)assert.ok(n in three,'missing from the Three.js build: '+n);
});

test('the wheel still finds everything it needs in the same Three.js build',async()=>{
  const three=await import(new URL('three.havoc.min.mjs',vendor));
  for(const f of ['havoc-well.mjs','well-tanks.mjs','well-ink.mjs'])for(const [,list] of read(f).matchAll(/import \{([^}]*)\} from '\.\/three\.havoc\.min\.mjs'/g))for(const n of list.split(','))if(n.trim())assert.ok(n.trim().split(/\s+as\s+/)[0] in three,f+' → '+n);
});

test('the flat pistol stands in without a graphics card, and the 3D one is put away on exit',()=>{
  assert.match(engine,/gunP=softwareGL\(\)\?Promise\.resolve\(null\):Promise\.all\(\[import\(/);
  assert.match(engine,/a sculpted pistol/);
  assert.match(engine,/if\(deep\(\)\)\{gun3\.fire\(\);gun3\.sounds\.shot\(\);\}else Sound\.event\(\['gun'\]\);/);
  assert.match(engine,/gun3\?\.stow\(\);/);
});

test('its sounds stay silent until sound is on',async()=>{
  const {makeGunSounds}=await import(new URL('havoc-gun.mjs',vendor)), s=makeGunSounds(()=>null);
  for(const k of ['shot','rack','brass'])assert.doesNotThrow(s[k]);
});
