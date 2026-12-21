import {cpus} from 'node:os';
import {scenario,scenarios,distribution} from '../public/simulation/scenarios.mjs';
import {createWorkerWorld} from '../public/simulation/index.mjs';

const warmup=30,ticks=240;
const rows=[];
for(const label of scenarios) {
  global.gc?.();
  const sample=scenario(label);
  for(let n=0;n<warmup;n++) sample.tick();
  let activeCells=0,activeChunks=0,peakRSS=0;
  const times=[];
  for(let n=0;n<ticks;n++) {
    const start=performance.now();
    sample.tick();
    times.push(performance.now()-start);
    if(n%10===0||n===ticks-1){
      const stats=sample.stats();
      activeCells=Math.max(activeCells,stats.activeCells);
      activeChunks=Math.max(activeChunks,stats.activeChunks);
      peakRSS=Math.max(peakRSS,process.memoryUsage.rss());
    }
  }
  sample.dispose();
  rows.push({label,...distribution(times),activeCells,activeChunks,rssMiB:+(peakRSS/1048576).toFixed(1)});
}
const worker=await createWorkerWorld({width:128,height:64,seed:12345});
const transport={};
try {
  for(const [label,request] of [['zeroTick',()=>worker.advance(0)],['readBuffers',()=>worker.inspect()]]) {
    const times=[];
    for(let n=-warmup;n<ticks;n++){
      const start=performance.now();
      await request();
      if(n>=0) times.push(performance.now()-start);
    }
    transport[label]=distribution(times);
  }
} finally {worker.dispose();}
console.log(JSON.stringify({cpu:cpus()[0]?.model,node:process.version,warmup,ticks,unit:'ms',rows,transport},null,2));
