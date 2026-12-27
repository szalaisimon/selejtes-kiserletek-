import { Actor } from '../../src/game/actor.ts';
import type { Block, Level } from '../../src/game/level.ts';
export const DT = 1 / 60;
export const floor: Block = { shape: 'box', x: 0, z: 0, w: 200, d: 200, top: 0, height: 1 };
export const level = (...blocks: Block[]): Level => ({ blocks: [floor, ...blocks], killY: -14 });
export function actor(x = 0, z = 0, y = 0): Actor { const a = new Actor(); a.place(x, y, z); return a; }
export function run(a: Actor, l: Level, seconds: number, each?: (t: number) => void): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(i); a.step(DT, l); }
}
export const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
