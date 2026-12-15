import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/vendor/elements-core.js',import.meta.url),'utf8');
test('severing a shared support releases a textured beam and gravity moves it',()=>{
 const engine=new Function(source+';return ENGINE')();
 let receive, messages=[];
 engine({on:f=>receive=f,post:m=>messages.push(m)});
 const W=80,H=60,N=W*H,grid=new Uint8Array(N),owner=new Uint16Array(N),layer=new Uint8Array(N),boxOf=new Uint16Array(N);
 for(let y=10;y<45;y++)for(let x=10;x<70;x++)if(y<15||x>=37&&x<43){const i=y*W+x;grid[i]=14;owner[i]=boxOf[i]=y<15?1:2;layer[i]=1;}
 receive({t:'opt',key:'lights',value:false});
 receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf,colR:new Uint8Array(N),colG:new Uint8Array(N),colB:new Uint8Array(N),els:[{children:[],isBox:true,structure:'beam',material:'wood'},{children:[],isBox:true,structure:'beam',anchor:true,material:'wood'}],boxCol:[[0,0,0],[100,50,20],[100,50,20]],bodyBg:[0,0,0],materialAware:true});
 const frame=input=>{messages=[];receive({t:'frame',gen:1,view:{top:0,viewH:H},input,bufs:{buf:new ArrayBuffer(N*4),lbuf:new ArrayBuffer(N*4),ov:new ArrayBuffer(N*4),heat:new ArrayBuffer(N*4),solid:new ArrayBuffer(N)}});assert.equal(messages.some(m=>m.t==='error'),false,JSON.stringify(messages.filter(m=>m.t==='error')));return messages.find(m=>m.t==='frame');};
 assert.equal(frame([]).textureFragments.length,0);
 const first=frame([['clearAt',40,28,5]]).textureFragments[0];
 assert.ok(first);assert.ok(first.uv.length>300);
 const next=frame([]).textureFragments[0];assert.ok(next.y>first.y);
});

test('wide labelled laboratory beam falls after support is cut',()=>{
 const engine=new Function(source+';return ENGINE')();
 let receive, messages=[];
 engine({on:f=>receive=f,post:m=>messages.push(m)});
 const W=400,H=240,N=W*H,grid=new Uint8Array(N),owner=new Uint16Array(N),layer=new Uint8Array(N),boxOf=new Uint16Array(N);
 for(let y=40;y<150;y++)for(let x=50;x<350;x++)if(y<62||x>=180&&x<220){const i=y*W+x;grid[i]=14;owner[i]=boxOf[i]=y<62?1:2;layer[i]=1;}
 for(let y=42;y<49;y++)for(let x=53;x<100;x++)if(x%3!==0){const i=y*W+x;owner[i]=3;layer[i]=2;}
 receive({t:'opt',key:'lights',value:false});
 receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf,colR:new Uint8Array(N),colG:new Uint8Array(N),colB:new Uint8Array(N),els:[{children:[3],isBox:true,structure:'beam',material:'wood'},{children:[],isBox:true,structure:'beam',anchor:true,material:'wood'},{children:[],isBox:false,material:'ink'}],boxCol:[[0,0,0],[100,50,20],[100,50,20]],bodyBg:[0,0,0],materialAware:true});
 const frame=input=>{messages=[];receive({t:'frame',gen:1,view:{top:0,viewH:H},input,bufs:{buf:new ArrayBuffer(N*4),lbuf:new ArrayBuffer(N*4),ov:new ArrayBuffer(N*4),heat:new ArrayBuffer(N*4),solid:new ArrayBuffer(N)}});assert.equal(messages.some(m=>m.t==='error'),false,JSON.stringify(messages.filter(m=>m.t==='error')));return messages.find(m=>m.t==='frame');};
 assert.equal(frame([]).textureFragments.length,0);
 const first=frame([['clearAt',200,95,25]]).textureFragments[0];
 assert.ok(first);assert.ok(first.uv.length>6000);
 let maxY=first.y;for(let i=0;i<12;i++){const fragments=frame([]).textureFragments;for(const s of fragments)if(s.uv.length>6000)maxY=Math.max(maxY,s.y);}assert.ok(maxY>first.y+5,'wide beam must travel visibly downward');
});
