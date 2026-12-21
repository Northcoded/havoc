import {scenario,distribution} from './scenarios.mjs';
self.onmessage=({data})=>{
  const sample=scenario(data),times=[];
  try {
    for(let i=-30;i<240;i++) {
      const start=performance.now();
      sample.tick();
      if(i>=0) times.push(performance.now()-start);
    }
    postMessage(distribution(times));
  } finally {sample.dispose();}
};
