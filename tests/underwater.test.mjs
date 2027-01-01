import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Matter from '../public/vendor/matter.min.js';
import '../public/vendor/glyph-physics.js';

// What happens under water: fire, burnt pieces, rubble and weed. The engine is given one extra message, 'peek', to look inside.
const hook="case 'stats':", raw=readFileSync(new URL('../public/vendor/elements-core.js',import.meta.url),'utf8');
const source=raw.replace(hook,"case 'peek': env.post({t:'peek',f:eval(msg.code)}); break;\n        "+hook);
const PAGE=14,WATER=2,PIXEL=24;
function world(W,H,slabs){
  const N=W*H,b=(v=0)=>new Uint8Array(N).fill(v),grid=b(),owner=b(),layer=b();
  for(const [x0,y0,x1,y1] of slabs)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*W+x;grid[i]=PAGE;owner[i]=1;layer[i]=2;}
  let receive,result,seed=17;const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  new Function('globalThis','Math',source+';return ENGINE')({Matter},math)({on:f=>receive=f,post:m=>{assert.notEqual(m.t,'error',JSON.stringify(m.error));result=m;}});
  receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf:b(),colR:b(90),colG:b(80),colB:b(70),els:[{children:[],divider:false,glyph:0,material:'panel',structure:1,anchor:true}],boxCol:[[0,0,0]],bodyBg:[0,0,0],materialAware:true,rigid:true});
  const frame=(...input)=>{const r=()=>new ArrayBuffer(N*4);receive({t:'frame',gen:1,view:{top:0,viewH:H},input,bufs:{buf:r(),lbuf:r(),ov:r(),heat:r(),solid:new ArrayBuffer(N)}});return result;};
  const peek=code=>{receive({t:'peek',code});return result.f;};
  const fill=(x0,y0,x1,y1,m)=>{const ev=[];for(let y=y0+3;y<=y1-3;y+=3)for(let x=x0+3;x<=x1-3;x+=3)ev.push(['spawn',x,y,m,3,1,200,255]);for(let i=0;i<ev.length;i+=60)frame(...ev.slice(i,i+60));};
  return {W,H,frame,peek,fill,run:n=>{for(let i=0;i<n;i++)frame();},light:(x0,x1,y)=>peek(`(()=>{for(let x=${x0};x<=${x1};x++){const i=${y}*W+x;setI(i,EMBER,24);edge[i]=1;wakeAt(i);}})()`),
    burning:()=>peek('(()=>{let n=0;for(let i=0;i<N;i++)if(grid[i]===EMBER||grid[i]===FIRE)n++;for(const s of sprites)n+=s.embers?.size||0;return n})()')};
}

test('a fire sealed inside a sunken card goes out, and the same fire burns on when the card is dry',()=>{
  const scene=wet=>{
    const w=world(200,130,[[0,118,200,130],[40,70,160,118]]);
    if(wet){w.fill(0,20,200,69,WATER);w.fill(0,66,40,118,WATER);w.fill(160,66,200,118,WATER);}
    w.run(40);
    w.peek(`(()=>{for(let y=80;y<100;y++)for(let x=88;x<112;x++){const i=y*W+x,d=Math.hypot(x-100,y-90);if(d<6)setI(i,E);else if(d<7.5){setI(i,EMBER,24);edge[i]=1;wakeAt(i);}}})()`);
    assert.ok(w.burning()>20);w.run(120);return w.burning();
  };
  assert.equal(scene(true),0);
  assert.ok(scene(false)>20);
});

test('fire in the open air beside a pool is left alone',()=>{
  const w=world(200,130,[[0,118,200,130],[0,60,90,118]]);
  w.fill(92,70,200,116,WATER);w.light(10,40,60);w.run(120);
  assert.ok(w.burning()>20);
});

test('in water a burnt outline crumbles and settles, while an unburnt piece floats',()=>{
  const w=world(260,160,[[0,154,260,160]]);w.fill(0,50,260,152,WATER);w.run(30);
  w.peek(`(()=>{const ring=[],card=[];for(let y=80;y<120;y++)for(let x=40;x<110;x++)if(y<83||y>116||x<43||x>106){const i=y*W+x;setI(i,PAGE);life[i]=255;ring.push(i);}
    for(let y=90;y<110;y++)for(let x=170;x<210;x++){const i=y*W+x;setI(i,PAGE);card.push(i);}makeSprite(ring,0,'panel');makeSprite(card,0,'paper');})()`);
  w.frame();const [ring,card]=w.peek('sprites.slice(-2).map(s=>s.bodyIdentity)');
  const left=id=>w.peek(`(()=>{const live=sprites.filter(s=>s.bodyIdentity===${id}||s.parentIdentity===${id});return [live.reduce((n,s)=>n+(s.alive??s.n),0),Math.max(0,...live.map(s=>s.y))]})()`);
  const start=left(ring)[0];w.run(900);
  assert.ok(left(ring)[0]<start*.1,'the crust is still there: '+left(ring)[0]+' of '+start);
  const [n,y]=left(card),top=w.peek('(()=>{for(let y=0;y<H;y++)if(grid[y*W+20]===WATER)return y})()');assert.equal(n,800);assert.ok(y<top+20,`the card is at ${y}, the surface at ${top}`);
});

test('rubble weighs down the floating piece it lies on',()=>{
  const w=world(260,160,[[0,154,260,160]]);w.fill(0,50,260,152,WATER);w.run(30);
  w.peek(`(()=>{const s=[];for(let y=90;y<93;y++)for(let x=90;x<150;x++){const i=y*W+x;setI(i,PAGE);s.push(i);}makeSprite(s,0,'panel');for(let d=0;d<28;d++)for(let x=92+d;x<148-d;x++)setI((89-d)*W+x,PIXEL,120);})()`);
  w.run(240);
  assert.ok(w.peek('sprites.at(-1).y')>130);
});

test('pond weed stands on a floor, and comes down when the water goes',()=>{
  const w=world(300,200,[[0,190,300,200]]);w.fill(0,20,300,188,WATER);w.run(2400);
  const weeds=()=>w.peek('kelp.map(k=>[k.x,k.y,firm(grid[(k.y+1)*W+k.x])])');
  assert.ok(weeds().length>2);
  for(const [x,y,floor] of weeds())assert.ok(floor,`a weed rooted in mid-water at ${x},${y}`);
  w.peek('(()=>{for(let i=0;i<N;i++)if(grid[i]===WATER)setI(i,E);})()');w.run(1500);
  assert.equal(weeds().length,0);
});
