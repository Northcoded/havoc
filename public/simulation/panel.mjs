import {scenarios} from './scenarios.mjs';
import {sampleWorld,experiments,pour} from './experiments.mjs';
import {materials,restore,createWorkerWorld} from './index.mjs';

// The sample never owns the page. The host supplies live overlay metrics.
export function openPanel(root,stats,closed) {
  const host=document.createElement('section');
  host.dataset.enginePanel='';
  host.setAttribute('data-havoc-ignore','');
  host.style.cssText='position:fixed;right:10px;top:10px;max-height:calc(100dvh - 20px);width:min(342px,calc(100vw - 20px));overflow:auto;pointer-events:auto;z-index:2147483647';
  const ui=host.attachShadow({mode:'open'});
  ui.innerHTML=`<style>
    article{background:#181e1c;color:#e4eae6;font:14px/1.45 system-ui;padding:16px;border-radius:14px;border:1px solid #505c53}
    h2{margin:0;font-size:18px}h3{font-size:11px;letter-spacing:.12em;color:#c6e58b;margin:14px 0 5px}
    output,small{display:block;color:#bdc9c1;font-size:13px;margin:6px 0;font-variant-numeric:tabular-nums;white-space:pre-line}
    button,select{background:#2f3b34;color:inherit;border:1px solid #536455;border-radius:7px;padding:7px 9px;font:inherit;margin:3px 2px}
    button{cursor:pointer}button:hover,button:focus{color:#d9fbac;border-color:#b6d384}
    canvas{display:block;width:100%;image-rendering:pixelated;background:#101613;margin:8px 0;border-radius:6px}
    [data-close]{float:right}strong{color:#d4f5a0}
    </style><article aria-label="Engine lab">
    <button data-close>Close</button><h2>Engine lab</h2>
    <h3>LIVE PAGE</h3><output id="page">Reading overlay…</output>
    <h3>ISOLATED SAMPLE</h3><small>Test the centre cell. Saves affect this sample only.</small>
    <select aria-label="Sample material"></select><button id="fresh">Reset sample</button>
    <canvas width="32" height="9" aria-label="Side view of material sample"></canvas>
    <strong id="cell"></strong><output id="details"></output>
    <button id="pour">Wet</button><button id="ignite">Ignite</button><button id="load">Load 4.5</button>
    <button id="step">+1 tick</button><button id="second">+1 second</button>
    <button id="save">Save sample</button><button id="restore">Reload</button>
    <output id="log" role="status"></output>
    <h3>VERIFICATION</h3><button id="checks">Run checks</button><button id="worker">Worker replay</button>
    <div><select id="scenario" aria-label="Benchmark scenario"></select><button id="measure">Benchmark</button></div>
    <output id="results" aria-live="polite"></output></article>`;
  root.append(host);
  const $=selector=>ui.querySelector(selector);
  const select=$('select'),ctx=$('canvas').getContext('2d');
  for(const name of ['timber','grass','leaves','thatch','soil','mud','clay','charcoal','coal','stone','brick','iron','copper','bronze','steel','concrete','sand','water','ice','snow','oil'])
    select.add(new Option(name,name));
  let w,worker,bench,dead=false,reading=false;
  for(const label of scenarios) $('#scenario').add(new Option(label,label));
  $('#measure').onclick=()=>{
    const label=$('#scenario').value;
    $('#measure').disabled=true;
    $('#results').textContent='Measuring '+label+'…';
    const done=text=>{
      $('#results').textContent=text;
      bench?.terminate();
      $('#measure').disabled=false;
    };
    try {
      bench=new Worker(new URL('./benchmark-worker.mjs',import.meta.url),{type:'module'});
      bench.onmessage=({data})=>done(label+' · 240 ticks · ms per tick\nMedian '+data.median+' · p95 '+data.p95+' · p99 '+data.p99);
      bench.onerror=()=>done('Benchmark failed');
      bench.postMessage(label);
    } catch {done('Benchmark unavailable');}
  };
  const storageKey='havoc.engine.sample.v1';
  const fmt=n=>n.toFixed(2);
  function draw(){
    const ids=w.readMaterials();
    for(let y=11;y<20;y++) for(let x=0;x<32;x++){
      const id=ids[y*32+x];
      ctx.fillStyle=w.isBurning(x,y)?'#ff9441':(['#101613','#dbc989','#5fa9d2','#bfe5fc','#ff6d24','#cc915f','#85898b','#6b756f','#554967'][id]||'#a5c37d');
      ctx.fillRect(x,y-11,1,1);
    }
    ctx.fillStyle='#e3ffac';ctx.fillRect(16,5,1,1);
    $('#cell').textContent=w.getMaterial(16,18)+' · tick '+w.tick+(w.isBurning(16,18)?' · burning':'');
    $('#details').textContent='Moisture '+fmt(w.getMoisture(16,18)*100)+'% · strength '+fmt(w.getStrength(16,18))+
      '\nFuel '+fmt(w.getFuel(16,18))+' · heat '+fmt(w.getTemperature(16,18))+' · active cells '+w.stats().activeCells;
  }
  function install(next,message='Ready'){
    w?.dispose();w=next;
    for(const type of ['ignited','extinguished','structureCollapsed','materialChanged'])
      w.on(type,e=>{if(e.x===16&&e.y===18) $('#log').textContent=type+' · tick '+e.tick;});
    $('#log').textContent=message;draw();
  }
  const fresh=()=>install(sampleWorld(select.value));
  select.onchange=fresh;$('#fresh').onclick=fresh;fresh();
  for(const [id,n,apply] of [['pour',60,()=>pour(w)],['ignite',1,()=>w.ignite(16,18)],['load',1,()=>w.setLoad(16,18,4.5)],['step',1],['second',60]]){
    $('#'+id).onclick=()=>{apply?.();w.stepTicks(n);draw();};
  }
  $('#save').onclick=()=>{
    try {localStorage.setItem(storageKey,JSON.stringify({key:select.value,save:w.save()}));$('#log').textContent='Saved tick '+w.tick;}
    catch {$('#log').textContent='Storage unavailable';}
  };
  $('#restore').onclick=()=>{
    try {const {key,save}=JSON.parse(localStorage.getItem(storageKey));install(restore(save),'Restored tick '+save.core.simulationSteps);select.value=key;}
    catch {$('#log').textContent='No compatible sample saved';}
  };
  $('#checks').onclick=()=>{
    const t=performance.now();
    const rows=experiments().map(r=>(r.pass?'Pass':'Fail')+' · '+r.label);
    $('#results').textContent=rows.join('\n')+'\n'+fmt(performance.now()-t)+' ms total';
  };
  $('#worker').onclick=async()=>{
    $('#worker').disabled=true;
    let local;
    try {
      const checkpoint=w.save();
      local=restore(checkpoint);
      worker=await createWorkerWorld({},checkpoint);
      if(dead)return;
      const t=performance.now();
      await worker.advance(120);
      const elapsed=performance.now()-t;
      local.stepTicks(120);
      const same=JSON.stringify(await worker.save())===JSON.stringify(local.save());
      $('#results').textContent=(same?'Pass':'Fail')+' · 120 ticks · '+fmt(elapsed)+' ms including round trip';
    } catch { $('#results').textContent='Worker unavailable or replay failed'; }
    finally {local?.dispose();worker?.dispose();$('#worker').disabled=false;}
  };
  async function refresh(){
    if(reading)return;
    reading=true;
    try {
      const s=await stats();
      if(s&&!dead) $('#page').textContent=fmt(s.stepMs)+' ms simulation · '+fmt(s.renderMs)+' ms render\n'+s.awake+'/'+s.chunks+' chunks awake · '+s.damp+' damp cells · '+s.sprites+' bodies';
    } finally {reading=false;}
  }
  const interval=setInterval(refresh,750);
  refresh();
  function close(){
    if(dead)return;
    dead=true;clearInterval(interval);bench?.terminate();worker?.dispose();w.dispose();host.remove();closed();
  }
  $('[data-close]').onclick=close;
  $('[data-close]').focus();
  return close;
}
