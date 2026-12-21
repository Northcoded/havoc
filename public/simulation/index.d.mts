export const apiVersion: '0.1.0';
export const tickHz: 60;
export const materials: Readonly<{
  air: 0; sand: 1; water: 2; ice: 3; fire: 4; timber: 5; steam: 6;
  stone: 7; oil: 8; lava: 9; ember: 10; ash: 11; smoke: 12; snow: 13;
  glass: 15; plant: 18; grass:32; soil:33; mud:34; leaves:35; thatch:36;
  clay:37; charcoal:38; coal:39; copper:40; bronze:41; iron:42; steel:43; concrete:44;
}>;
export type Material = keyof typeof materials | (string & {});
export type InputMaterial = Material;
export interface Properties {
  density:number; hardness:number; strength:number; flammability:number;
  ignitionTemperature:number; conductivity:number; heatCapacity:number;
  retention:number; absorption:number; permeability:number; meltingTemperature:number;
  fuelCapacity:number; burnRate:number; wetLoss:number; product:'ash'|'air'|'sand';
}
export type Profile = Readonly<Properties & {id:number;name:string;fixed:boolean;writable:boolean}>;
type Custom=[string,Partial<Properties>];
type Reaction=[string,string,string];
export interface Registry {
  register(name:string,props?:Partial<Properties>):number;
  react(source:string,contact:string,product:string):void;
  get(name:string):Profile|undefined;
  byId(id:number):Profile|undefined;
  export():{custom:Custom[];reactions:Reaction[]};
}
export function createRegistry(custom?:Custom[],reactions?:Reaction[]):Registry;
export interface WorldOptions {
  width:number; height:number; seed?:number; orientation?:'side-view'; registry?:Registry;
}
export interface Checkpoint {
  schema:1; rules:1; apiVersion:typeof apiVersion; config:WorldOptions;
  random:number; registry:ReturnType<Registry['export']>; core:Record<string,unknown>;
  solids:unknown[]; queue:unknown[];
}
export type EventName='ignited'|'extinguished'|'materialChanged'|'structureCollapsed';
export type WorldEvent=Readonly<{type:EventName;tick:number;x:number;y:number;from?:Material;to?:Material}>;
export interface Inspection {
  tick:number; activeChunks:number; materials:Uint8Array;
  life:Uint8Array; heat:Float32Array; heatWidth:number;
}
export interface World extends Readonly<Required<Omit<WorldOptions,'registry'>>> {
  readonly tick:number;
  canPlace(name:string):boolean;
  addMaterial(name:InputMaterial,x:number,y:number):void;
  clear(x:number,y:number):void;
  ignite(x:number,y:number):void;
  setLoad(x:number,y:number,value:number):void;
  on(type:EventName,listener:(event:WorldEvent)=>void):()=>void;
  stepTicks(n?:number):number;
  step(seconds:number):number;
  getMaterial(x:number,y:number):Material;
  getTemperature(x:number,y:number):number;
  getFuel(x:number,y:number):number;
  getMoisture(x:number,y:number):number;
  getStrength(x:number,y:number):number;
  isBurning(x:number,y:number):boolean;
  stats():{tick:number;activeChunks:number;activeCells:number;occupied:number};
  readMaterials(out?:Uint8Array):Uint8Array;
  inspect():Inspection;
  save():Checkpoint;
  dispose():void;
}
export function createWorld(config:WorldOptions):World;
export function restore(saved:Checkpoint):World;
export type Command=['addMaterial',InputMaterial,number,number]|['ignite'|'clear',number,number]|['setLoad',number,number,number];
export interface WorkerWorld {
  advance(ticks?:number,commands?:Command[],events?:EventName[]):Promise<{tick:number;events:WorldEvent[]}>;
  inspect():Promise<Inspection>;
  save():Promise<Checkpoint>;
  dispose():void;
}
export function createWorkerWorld(config:WorldOptions):Promise<WorkerWorld>;
export function createWorkerWorld(config:Partial<WorldOptions>,saved:Checkpoint):Promise<WorkerWorld>;
