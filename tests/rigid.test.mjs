import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Matter from '../public/vendor/matter.min.js';
import '../public/vendor/glyph-physics.js';

const source=readFileSync(new URL('../public/vendor/elements-core.js',import.meta.url),'utf8');
function scene(material='ink',divider=false) {
  const W=100,H=72,N=W*H;
  const bytes=()=>new Uint8Array(N);
  const grid=bytes(),owner=bytes(),layer=bytes();
  for(let y=12;y<22;y++)for(let x=42;x<52;x++){
    const i=y*W+x;
    grid[i]=14;owner[i]=1;layer[i]=2;
  }
  let receive,result;
  let seed=17;
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const engine=new Function('globalThis','Math',source+';return ENGINE')({Matter},math);
  engine({on:f=>receive=f,post:m=>{assert.notEqual(m.t,'error',JSON.stringify(m.error));result=m;}});
  receive({t:'init',gen:1,W,H,grid,owner,layer,boxOf:bytes(),colR:bytes(),colG:bytes(),colB:bytes(),
    els:[{children:[],divider,glyph:material==='ink'?1:0,material}],boxCol:[[0,0,0]],bodyBg:[0,0,0],materialAware:true,rigid:true});
  function frame(...input){
    const rgba=()=>new ArrayBuffer(N*4);
    receive({t:'frame',gen:1,view:{top:0,viewH:H},input,
      bufs:{buf:rgba(),lbuf:rgba(),ov:rgba(),heat:rgba(),solid:new ArrayBuffer(N)}});
    assert.equal(result.t,'frame');
    assert.ok(!result.stale);
    return result;
  }
  function stats(){receive({t:'stats'});return result.data;}
  function run(n){for(let i=0;i<n;i++)frame();}
  return {frame,stats,run,grid};
}

test('a letter survives landing, receives an off-centre impact and can be consumed',()=>{
  const {frame,stats,run}=scene();
  frame(['dropAt',44,14,0,0]);
  run(100);
  const [letter]=stats().bodies;
  assert.ok(letter.y>64 && Math.abs(letter.vy)<.1);
  frame(['worldEffect','weight',60,25,20,1]);
  assert.ok(stats().bodies[1].mass>letter.mass*10);
  let speed=0;
  for(let i=0;i<40;i++){
    frame();
    const b=stats().bodies.find(s=>s.id===letter.id);
    speed=Math.max(speed,Math.hypot(b.vx,b.vy));
  }
  assert.ok(speed>.2);
  const target=stats().bodies[0];
  frame(['worldEffect','sink',Math.round(target.x),Math.round(target.y),40,1]);
  assert.ok(!stats().bodies.some(b=>b.id===letter.id));
});

test('shoot transfers a texture to Matter, water wets it and fire consumes it progressively',()=>{
  const {frame,stats,grid,run}=scene();
  const shot=frame(['worldEffect','shoot',46,16,10,1]);
  assert.equal(shot.textureFragments[0].glyph,1);
  assert.equal(stats().counts[14]||0,0);
  grid.fill(2);
  frame();
  assert.ok(stats().bodies[0].wet>.5);
  grid.fill(0);
  run(100);
  const b=stats().bodies[0];
  frame(['paint',Math.round(b.x),Math.round(b.y),Math.round(b.x),Math.round(b.y),4,10]);
  run(12);
  assert.ok(stats().bodies[0].damage>0 && stats().bodies[0].damage<255);
  run(68);
  assert.equal(stats().bodies.length,0);
  assert.ok(stats().counts[11] || stats().counts[10]);
});

test('snow rests on a detached glyph until the glyph is grabbed away',()=>{
  const {frame,stats,grid,run}=scene();
  frame(['dropAt',44,14,0,0]);
  run(100);
  const b=stats().bodies[0];
  for(let x=44;x<=49;x++)grid[48*100+x]=13;
  run(32);
  // a flake may drift off the edge; the rest lie on top
  const i=grid.findIndex((v,k)=>v===13 && Math.floor(k/100)<b.y-3 && Math.abs(k%100-b.x)<5);
  assert.ok(i>=0);
  frame(['worldEffect','grab',46,66,1,1]);
  frame(['worldEffect','drag',75,37,1,1]);
  run(15);
  frame(['worldEffect','letGo',0,0,1,1]);
  assert.ok(stats().bodies[0].x>65);
  assert.notEqual(grid[i],13);
});

test('dent changes the surface and fracture partitions its original texture',()=>{
  const {frame,stats}=scene('panel');
  const bent=frame(['worldEffect','dent',45,13,8,1]).textureFragments[0];
  assert.ok(stats().bodies[0].strain>0);
  assert.ok(bent.dy.some((v,i)=>Math.abs(v-(Math.floor(i/10)-4.5))>.05));
  const pieces=frame(['worldEffect','fracture',46,17,8,1]).textureFragments;
  assert.ok(pieces.length>1);
  const source=pieces.flatMap(p=>Array.from(p.uv));
  assert.deepEqual(source.sort(),Array.from(bent.uv).sort());
});

test('sealed basin conserves water as a metal load enters the pool',()=>{
  const {frame,stats,run}=scene('metal');
  frame(['labBounds',1,1,98,70],['fillBasin',4,41,95,67],['dropAt',46,16,0,0]);
  const initial=stats().counts[2];
  run(140);
  assert.ok(stats().displaced>0);
  assert.equal(stats().counts[2],initial);
});

test('weights fall through decorative dividers but land on solid panels',()=>{
  for(const divider of [true,false]){
    const {frame,stats,run}=scene('panel',divider);
    frame(['worldEffect','weight',46,4,10,1]);
    run(55);
    const weight=stats().bodies.find(b=>b.material==='metal');
    assert.ok(divider ? weight.y>40 : weight.y<12);
  }
});

function letter(rows,x,y,size,angle=0){
  const mask=Uint8Array.from(rows.join(''),v=>v==='#');
  const boxes=HavocGlyph.outline(mask,rows[0].length,rows.length,-size/2,-size/2,size,size);
  return HavocGlyph.body(Matter,x,y,size,size,angle,{},boxes);
}

function settle(base,falling){
  const engine=Matter.Engine.create();
  Matter.Body.setStatic(base,true);
  Matter.Composite.add(engine.world,[base,falling]);
  for(let i=0;i<240;i++)Matter.Engine.update(engine,1000/120);
  assert.ok(falling.speed<.1);
}

test('a chip falls through the opening of a rotated O and rests on the inner rim',()=>{
  const ring=letter(['#####','#...#','#...#','#...#','#####'],50,50,50,Math.PI/2);
  const chip=Matter.Bodies.rectangle(50,44,6,6);
  assert.equal(Matter.Query.point([ring],chip.position).length,0);
  settle(ring,chip);
  assert.ok(Math.abs(chip.position.y-62)<.2);
});

test('a smaller L nests on the foot of a larger L',()=>{
  const L=['#....','#....','#....','#....','#####'];
  const base=letter(L,50,50,50),inner=letter(L,54,10,20);
  settle(base,inner);
  assert.ok(Math.abs(inner.position.y-55)<.3);
});

test('detailed letter masks have a bounded part count',()=>{
  const mask=Uint8Array.from({length:64*64},(_,i)=>(i+Math.floor(i/64))%2);
  const parts=HavocGlyph.outline(mask,64,64,0,0,64,64);
  assert.ok(parts.length>0 && parts.length<=24);
});

test('fracturing a moving panel preserves its centre of mass velocity',()=>{
  const whole=scene('panel'),broken=scene('panel');
  for(const sim of [whole,broken])sim.frame(['dropAt',44,14,3,1,.06]);
  whole.frame();
  broken.frame(['worldEffect','fracture',49,17,8,1]);
  const [parent]=whole.stats().bodies,parts=broken.stats().bodies;
  assert.ok(parts.length>1);
  for(const axis of ['vx','vy']){
    const mean=parts.reduce((sum,p)=>sum+p[axis]*p.mass,0)/parent.mass;
    assert.ok(Math.abs(mean-parent[axis])<.01,axis+' '+mean+' vs '+parent[axis]);
  }
});
