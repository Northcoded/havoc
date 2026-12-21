import {createWorld} from './index.mjs';
export const scenarios=['Idle','Forest fire','River','Heavy rain','Flood','Burning buildings','Collapse','Inactive map','Four regions'];
export function scenario(label) {
  if(!scenarios.includes(label)) throw Error('Unknown scenario');
  const [width,height]=label==='Inactive map'?[1024,512]:[128,64];
  const worlds=Array.from({length:label==='Four regions'?4:1},(_,i)=>createWorld({width,height,seed:12345+i}));
  for(const w of worlds) {
    const put=(m,x,y)=>w.addMaterial(m,x,y);
    if(label==='Forest fire'||label==='Four regions'){
      for(let x=0;x<128;x+=3) {
        for(let y=48;y<64;y++) put('timber',x,y);
        for(let y=43;y<48;y++) for(let dx=0;dx<3&&x+dx<128;dx++) put('leaves',x+dx,y);
        if(x%9===0) w.ignite(x,61);
      }
    }
    if(label==='Collapse'||label==='Burning buildings'){
      for(let x=3;x<120;x+=24){
        for(let y=40;y<64;y++) for(const dx of [0,16]){
          put('timber',x+dx,y);
          if(label==='Collapse') w.setLoad(x+dx,y,6);
          else if(y%4===0) w.ignite(x+dx,y);
        }
        for(let dx=0;dx<=16;dx++) put('thatch',x+dx,39);
      }
    }
    if(label==='River') for(let x=0;x<128;x++) put('stone',x,28+(x>>2));
    if(label==='Flood') for(let y=12;y<64;y++) for(let x=0;x<48;x++) put('water',x,y);
    w.stepTicks();
  }
  return {
    tick() {
      for(const w of worlds) {
        if(label==='Heavy rain') for(let i=0;i<18;i++) w.addMaterial('water',(i*7+w.tick*13)%128,0);
        if(label==='River') {
          for(let x=0;x<3;x++) w.addMaterial('water',x,23);
          for(let y=48;y<59;y++) w.clear(127,y);
        }
        w.stepTicks();
      }
    },
    stats:()=>worlds.reduce((sum,w)=>{
      const s=w.stats();
      sum.activeCells+=s.activeCells;sum.activeChunks+=s.activeChunks;
      return sum;
    },{activeCells:0,activeChunks:0}),
    dispose:()=>worlds.forEach(w=>w.dispose())
  };
}
export function distribution(times) {
  const sorted=[...times].sort((a,b)=>a-b);
  const p=f=>+sorted[Math.ceil(sorted.length*f)-1].toFixed(4);
  return {median:p(.5),p95:p(.95),p99:p(.99),max:p(1),overFrame:times.filter(t=>t>1000/60).length};
}
