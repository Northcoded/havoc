// Fixed cells exchange heat and moisture before loose matter moves.
// Read neighbors first, then apply conversions so a fire cannot cascade
// across several supports in one tick.
export function solidsFor(s,width,registry) {
  const cells=new Map(), rules=registry.export().reactions;
  const profile=i=>registry.byId(s.grid[i]);
  function place(i,id) {
    const m=registry.byId(id);
    s.put(i,id,id===4?45:0);
    if(m.fixed) cells.set(i,{wet:0,fuel:m.fuelCapacity,burning:false,heat:0,load:0,damage:0});
    else cells.delete(i);
  }
  function strength(i,c=cells.get(i)) {
    if(!c) return 0;
    const m=profile(i);
    const remaining=m.fuelCapacity?c.fuel/m.fuelCapacity:1;
    return m.strength*remaining*(1-m.wetLoss*c.wet)*(1-c.damage);
  }
  function advance(queue,emit) {
    const tick=s.tick+1, changes=[], flames=[];
    for(const {op,i,id,value} of queue) {
      const c=cells.get(i);
      if(op==='place' && (!id||!s.grid[i])) {
        if(c?.burning) emit('extinguished',i);
        place(i,id);
      } else if(c && op==='load') c.load=value;
      else if(c && op==='ignite') c.heat=Math.max(c.heat,Math.min(1e6,profile(i).ignitionTemperature*1.06));
    }
    const burning=new Set();
    for(const [i,c] of cells) if(c.burning) burning.add(i);
    for(const [i,c] of cells) {
      const m=profile(i);
      if(!c.load&&!m.absorption&&!m.fuelCapacity&&!rules.length) continue;
      const x=i%width,y=Math.floor(i/width);
      const near=[i-width,i+width,x?i-1:-1,x+1<width?i+1:-1];
      const water=near.some(j=>s.grid[j]===2);
      const hot=near.some(j=>s.grid[j]===4||s.grid[j]===10||burning.has(j));
      const ambient=s.temperature(x,y);
      if(water) c.wet+=m.absorption*(m.retention-c.wet);
      else c.wet=Math.max(0,c.wet-.00035-(hot||(c.burning) ? .003 : 0)-Math.max(0,ambient)*.000002);
      const rule=rules.find(([a,b])=>a===m.name&&near.some(j=>s.grid[j]===registry.get(b).id));
      if(rule) { changes.push([i,registry.get(rule[2]).id]); continue; }
      if(!c.burning && m.fuelCapacity && m.flammability && m.burnRate) {
        const gain=hot?12*m.flammability/Math.max(.1,m.heatCapacity):0;
        c.heat=Math.max(0,Math.min(1e6,c.heat+gain+(ambient-c.heat)*m.conductivity*.01-1));
        if(!water && c.wet<.25 && c.heat>=m.ignitionTemperature*(1+c.wet)) {
          c.burning=true;
          emit('ignited',i);
        }
      }
      if(c.burning) {
        if(water && c.wet>=.1) {
          c.burning=false; c.heat=0;
          emit('extinguished',i);
        } else {
          c.fuel=Math.max(0,c.fuel-m.burnRate*(1-.8*c.wet));
          flames.push(i);
          if(!c.fuel) { changes.push([i,registry.get(m.product).id]); continue; }
        }
      }
      if(c.load>strength(i,c)) {
        c.damage=Math.min(1,c.damage+.01);
        if(c.damage>=1) {
          emit('structureCollapsed',i);
          changes.push([i,1]);
        }
      }
    }
    for(const i of flames) {
      s.warm(i%width,Math.floor(i/width),510,.025);
      if(i>=width && !s.grid[i-width] && (tick+i)%14===0) s.put(i-width,4,22);
    }
    for(const [i,id] of changes) {
      if(cells.get(i).burning) emit('extinguished',i);
      place(i,id);
    }
  }
  function load(rows) {
    if(!Array.isArray(rows)) throw Error('Invalid supports');
    for(const [i,c] of rows) {
      const m=profile(i);
      if(!Number.isInteger(i)||!m?.fixed||cells.has(i)||typeof c.burning!=='boolean'||
        (c.burning&&!(c.fuel>0))||Object.entries({wet:m.retention,fuel:m.fuelCapacity,
          heat:1e6,damage:1,load:1e6}).some(([k,max])=>!Number.isFinite(c[k])||c[k]<0||c[k]>max))
        throw Error('Invalid support');
      cells.set(i,{...c});
    }
    for(let i=0;i<s.grid.length;i++) if(!profile(i)||profile(i).fixed!==cells.has(i))
      throw Error('Invalid material grid');
  }
  return {advance,load,strength,cells,save:()=>structuredClone([...cells])};
}
