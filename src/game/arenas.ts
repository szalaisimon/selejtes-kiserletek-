import { ITEM } from './item.ts';
import { IceField } from './elements.ts';
import type { Block } from './level.ts';
import type { Rng } from './rng.ts';

export type ArenaId = 'labor' | 'menza' | 'huto' | 'korong';
export interface Arena {
  id: ArenaId;
  /** Üres, ha a padlót a jégmező adja. */
  blocks: Block[];
  spawns: { x: number; z: number }[];
  /** Véletlen hely a pálya belsejében, például egy leeső tárgynak. */
  spot: (rng: Rng) => { x: number; z: number };
  /** Távolság a peremtől, kint negatív. */
  edge: (x: number, z: number) => number;
}

const ring = (r: number, n = 6) => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * Math.PI * 2;
  return { x: Math.cos(t) * r, z: Math.sin(t) * r };
});
const inDisc = (r: number) => (rng: Rng) => {
  const t = rng.range(0, Math.PI * 2), d = r * Math.sqrt(rng.next());
  return { x: Math.cos(t) * d, z: Math.sin(t) * d };
};

export const BELT_SPEED = 3.2;
export const ARENAS: Record<ArenaId, Arena> = {
  labor: { id: 'labor', blocks: [{ shape: 'disc', x: 0, z: 0, r: 10, top: 0, height: 1.4 }], spawns: ring(6), spot: inDisc(5), edge: (x, z) => 10 - Math.hypot(x, z) },
  menza: {
    id: 'menza',
    blocks: [
      { shape: 'box', x: 0, z: 0, w: 18, d: 13, top: 0, height: 1.2 },
      // Két, egymással szemben futó szalag. Alig emelkednek ki, így járás közben nem érezni a szélüket.
      { shape: 'box', x: 0, z: -4.4, w: 18, d: 2.4, top: 0.02, height: 0.5, flow: { x: BELT_SPEED, z: 0 } },
      { shape: 'box', x: 0, z: 4.4, w: 18, d: 2.4, top: 0.02, height: 0.5, flow: { x: -BELT_SPEED, z: 0 } },
    ],
    spawns: [-6, 0, 6].flatMap((x) => [{ x, z: -1.6 }, { x, z: 1.6 }]),
    spot: (rng) => ({ x: rng.range(-7, 7), z: rng.range(-2.5 + ITEM.radius, 2.5 - ITEM.radius) }),
    edge: (x, z) => Math.min(9 - Math.abs(x), 6.5 - Math.abs(z)),
  },
  // Kicsi, tiszta korong. A sugarát a játék szabja meg, és menet közben is szűkítheti.
  korong: { id: 'korong', blocks: [{ shape: 'disc', x: 0, z: 0, r: 6, top: 0, height: 1.2 }], spawns: ring(3.9), spot: inDisc(3), edge: (x, z) => 6 - Math.hypot(x, z) },
  huto: { id: 'huto', blocks: [], spawns: ring(IceField.R * Math.sqrt(3) * 2), spot: inDisc(5), edge: (x, z) => 8.3 - Math.hypot(x, z) },
};
