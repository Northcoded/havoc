// IDs below 32 belong to the existing Elements solver. New IDs are fixed solids.
export const materials=Object.freeze({
  air:0,sand:1,water:2,ice:3,fire:4,timber:5,steam:6,stone:7,oil:8,lava:9,
  ember:10,ash:11,smoke:12,snow:13,glass:15,plant:18,
  grass:32,soil:33,mud:34,leaves:35,thatch:36,clay:37,charcoal:38,coal:39,
  copper:40,bronze:41,iron:42,steel:43,concrete:44
});
const internal=new Set(['air','steam','lava','ember','ash','smoke','glass','plant']);
const defaults={density:1,hardness:1,strength:1,flammability:0,ignitionTemperature:0,
  conductivity:0.2,heatCapacity:1,retention:0,absorption:0,permeability:0,
  meltingTemperature:0,fuelCapacity:0,burnRate:0,wetLoss:0,product:'ash'};
const solid=(density,hardness,strength,conductivity,meltingTemperature=0)=>
  ({density,hardness,strength,conductivity,meltingTemperature});
const organic=(density,strength,absorption,retention,flammability,ignitionTemperature,fuelCapacity,wetLoss)=>
  ({density,strength,absorption,retention,flammability,ignitionTemperature,fuelCapacity,
    wetLoss,permeability:0.3,burnRate:1});
const presets={
  grass:organic(.2,.2,.009,.85,.95,140,55,.45),
  leaves:organic(.15,.1,.008,.8,.9,160,72,.5),
  thatch:organic(.3,1,.006,.85,.85,190,130,.55),
  timber:organic(.65,5,.0025,.82,.55,300,420,.22),
  charcoal:organic(.4,1,.003,.6,.36,360,620,.14),
  coal:organic(1.3,2,.0004,.2,.25,400,850,.05),
  soil:{density:1.35,absorption:.005,retention:1,permeability:.7,wetLoss:.45},
  mud:{density:1.6,absorption:.003,retention:1,permeability:.2,wetLoss:.55},
  clay:{density:1.8,absorption:.002,retention:.9,permeability:.1,wetLoss:.35},
  copper:solid(8.96,3,12,4,1085), bronze:solid(8.8,4,16,1,950),
  iron:solid(7.87,4,18,.8,1538), steel:solid(7.8,6,24,.5,1450),
  concrete:solid(2.4,6,15,.02), stone:solid(2.7,7,20,.03),
  water:{heatCapacity:4.18},ice:solid(.92,1,2,.02),snow:{density:.15},
  sand:{density:1.6,permeability:.85},oil:{density:.8,flammability:1}
};
export const firstFixed=materials.grass;
const fixed=id=>id===5||id===7||id>=firstFixed;
export function createRegistry(custom=[],reactions=[]) {
  const ids={...materials}, entries=[], rules=[];
  function add(name,props) {
    for(const [key,value] of Object.entries(props)) {
      if(!Object.hasOwn(defaults,key) || (key==='product'
        ? !['ash','air','sand'].includes(value)
        : !Number.isFinite(value)||value<0||value>1e6||
          (['absorption','retention','permeability','wetLoss','flammability'].includes(key)&&value>1)))
        throw TypeError('Invalid material property '+key);
    }
    const id=ids[name];
    entries[id]=Object.freeze({...defaults,...props,name,id,fixed:fixed(id),writable:!internal.has(name)});
  }
  for(const name of Object.keys(ids)) add(name,presets[name]??{});
  const definitions=[];
  function register(name,props={}) {
    const id=entries.length;
    if(typeof name!=='string'||!/^[a-z][a-z0-9_-]{0,47}$/.test(name)||name in ids||id>255)
      throw TypeError('Invalid or duplicate material');
    ids[name]=id;
    try { add(name,props); } catch(e) { delete ids[name]; throw e; }
    definitions.push([name,{...props}]);
    return id;
  }
  function react(source,contact,product) {
    if(![source,contact,product].every(n=>typeof n==='string'&&Object.hasOwn(ids,n))||
       !entries[ids[source]].fixed||source===product||!entries[ids[product]].fixed||
       rules.some(r=>r[0]===source&&r[1]===contact)) throw TypeError('Invalid contact reaction');
    rules.push([source,contact,product]);
  }
  for(const args of custom) register(...args);
  for(const args of reactions) react(...args);
  return Object.freeze({register,react,get:name=>entries[ids[name]],byId:id=>entries[id],
    export:()=>structuredClone({custom:definitions,reactions:rules})});
}

// Only share compatible physical properties. The page adapter retains its
// texture-specific fracture, scorch and restitution coefficients.
export function pageProfiles() {
  const registry=createRegistry(),result={};
  for(const [key,name] of [['wood','timber'],['stone','stone'],['metal','steel']]){
    const {density,strength,flammability,wetLoss}=registry.get(name);
    result[key]={density,strength,wetLoss};
    if(key==='wood') result[key].burn=flammability;
  }
  return result;
}
