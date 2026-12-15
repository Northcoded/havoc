import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
test('semantic evidence and negation',()=>{
 const c=vm.createContext({});vm.runInContext(source('havoc-context.js'),c);
 assert.equal(c.HavocContext.classify('The fire was extinguished.').some(x=>x.concept==='fire'),false);
 assert.equal(c.HavocContext.classify('Snow covers the mountain.').some(x=>x.concept==='snow'),true);
});
test('director emits a single water cell at stable lower edge and stops',async()=>{
 let tick,cleared=false;const calls=[];
 const element={closest(){return this},isConnected:true,getBoundingClientRect(){return {left:20,right:100,top:20,bottom:80,width:80}}};
 const c=vm.createContext({innerWidth:200,innerHeight:200,Math:Object.assign(Object.create(Math),{random:()=>0}),setInterval:f=>(tick=f,1),clearInterval:()=>{cleared=true},HavocContext:{scan:()=>[{source:'text',element,concepts:[{concept:'water',confidence:1}]}]}});
 vm.runInContext(source('havoc-director.js'),c);
 const world={active:true,M:{WATER:2},CELL:4,count:async()=>0,spawn:(...args)=>calls.push(args)};
 const d=c.HavocDirector.start(world,{mode:'living',intensity:1});
 await tick();assert.deepEqual(calls[0],[60,84,2,0,1,5,12]);
 d.setMode('off');await tick();assert.equal(calls.length,1);d.stop();assert.equal(cleared,true);
});
