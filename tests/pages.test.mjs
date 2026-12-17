import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import vm from 'node:vm';

const root=new URL('../public/',import.meta.url);
const pages=readdirSync(root).filter(f=>f.endsWith('.html')).map(f=>[f,readFileSync(new URL(f,root),'utf8')]);
const page=name=>pages.find(([f])=>f===name)[1];

test('pages load only local scripts that exist, and their inline scripts parse',()=>{
  for(const [name,html] of pages){
    for(const [,src] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)){
      assert.doesNotMatch(src,/^(https?:)?\/\//,name);
      assert.ok(existsSync(new URL(src,root)),name+' → '+src);
    }
    for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(code);
  }
});

test('both playgrounds opt into the shared solver',()=>{
  for(const name of ['index.html','lab.html']){
    assert.match(page(name),/<html[^>]*data-havoc-material-lab[^>]*data-havoc-rigid/,name);
    assert.match(page(name),/Havoc\.start\('elements'\)/,name);
  }
  assert.match(page('visual-lab.html'),/url=\//);
});
