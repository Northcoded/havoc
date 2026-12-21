export const apiVersion: '0.1.0-alpha.1';
export const tickHz: 60;
export const materials: Readonly<{
  air: 0; sand: 1; water: 2; ice: 3; fire: 4; timber: 5; steam: 6;
  stone: 7; oil: 8; lava: 9; ember: 10; ash: 11; smoke: 12; snow: 13;
  glass: 15; plant: 18;
}>;
export type Material = keyof typeof materials;
export type InputMaterial = 'sand'|'water'|'ice'|'fire'|'timber'|'stone'|'oil'|'snow';
export interface WorldOptions {
  width: number;
  height: number;
  seed?: number;
  orientation?: 'side-view';
}
export interface World extends Readonly<Required<WorldOptions>> {
  readonly tick: number;
  addMaterial(name: InputMaterial, x: number, y: number): void;
  clear(x: number, y: number): void;
  stepTicks(n?: number): number;
  step(seconds: number): number;
  getMaterial(x: number, y: number): Material;
  getTemperature(x: number, y: number): number;
  readMaterials(out?: Uint8Array): Uint8Array;
  inspect(): {
    tick: number; activeChunks: number; materials: Uint8Array;
    life: Uint8Array; heat: Float32Array; heatWidth: number;
  };
  dispose(): void;
}
export function createWorld(config: WorldOptions): World;
