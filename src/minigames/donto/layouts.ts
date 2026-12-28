import type { LayoutId } from '../../shared/dontok.ts';

export const TRAPS = { blade: 'BÁRD', steam: 'GŐZ', saw: 'FŰRÉSZ', ice: 'JÉG', spring: 'RUGÓ', acid: 'SAV' };
export type Trap = keyof typeof TRAPS;
export interface Tile {
  x: number;
  z: number;
  y: number;
}
interface Layout {
  tiles: Tile[];
  size: number;
  traps: Trap[];
  tint: string;
  rush: string;
}
const cell = (x: number, z: number, y = 0) => ({ x, z, y });
/** Kézzel kitűzött pályák, ugyanaz a geometria mozgatja a figurát és a színpadot. */
export const LAYOUTS: Record<LayoutId, Layout> = {
  centrifuga: {
    size: 3.58,
    tint: '#b7dce5',
    traps: ['saw', 'steam', 'spring'],
    rush: 'ELLENFORGÁS',
    tiles: [
      cell(-1.8, -5.4),
      cell(1.8, -5.4),
      cell(-5.4, -1.8),
      cell(-1.8, -1.8),
      cell(1.8, -1.8),
      cell(5.4, -1.8),
      cell(-5.4, 1.8),
      cell(-1.8, 1.8),
      cell(1.8, 1.8),
      cell(5.4, 1.8),
      cell(-1.8, 5.4),
      cell(1.8, 5.4),
    ],
  },
  polcok: {
    size: 3.68,
    tint: '#ead9b9',
    traps: ['blade', 'spring', 'steam'],
    rush: 'DUPLA BÁRD',
    tiles: [
      cell(-5.55, -3.7, 2.4),
      cell(-1.85, -3.7, 2.4),
      cell(1.85, -3.7, 2.4),
      cell(5.55, -3.7, 2.4),
      cell(-9.25, 0, 1.2),
      cell(-5.55, 0, 1.2),
      cell(-1.85, 0, 1.2),
      cell(1.85, 0, 1.2),
      cell(5.55, 0, 1.2),
      cell(9.25, 0, 1.2),
      cell(-9.25, 3.7),
      cell(-5.55, 3.7),
      cell(-1.85, 3.7),
      cell(1.85, 3.7),
      cell(5.55, 3.7),
      cell(9.25, 3.7),
    ],
  },
  melyhuto: {
    size: 3.45,
    tint: '#a4d8ee',
    traps: ['ice', 'saw', 'steam'],
    rush: 'OLVADÁS',
    tiles: [
      cell(-5.4, -3.6),
      cell(-1.8, -3.6),
      cell(1.8, -3.6),
      cell(5.4, -3.6),
      cell(-9, 0),
      cell(-5.4, 0),
      cell(-1.8, 0),
      cell(1.8, 0),
      cell(5.4, 0),
      cell(9, 0),
      cell(-5.4, 3.6),
      cell(-1.8, 3.6),
      cell(5.4, 3.6),
      cell(9, 3.6),
    ],
  },
  mutoasztal: {
    size: 3.2,
    tint: '#aadacf',
    traps: ['steam', 'blade', 'saw', 'spring'],
    rush: 'MŰSZAKVÁLTÁS',
    tiles: [
      cell(-1.6, -4.8),
      cell(1.6, -4.8),
      cell(-8, -1.6),
      cell(-4.8, -1.6),
      cell(-1.6, -1.6),
      cell(1.6, -1.6),
      cell(4.8, -1.6),
      cell(8, -1.6),
      cell(-8, 1.6),
      cell(-4.8, 1.6),
      cell(-1.6, 1.6),
      cell(1.6, 1.6),
      cell(4.8, 1.6),
      cell(8, 1.6),
      cell(-1.6, 4.8),
      cell(1.6, 4.8),
    ],
  },
  petri: {
    size: 3.92,
    tint: '#d6caeb',
    traps: ['acid', 'spring', 'saw'],
    rush: 'TÚLTENYÉSZTÉS',
    tiles: [
      cell(-4.5, -3.9),
      cell(0, -3.9),
      cell(4.5, -3.9),
      cell(-6.75, 0),
      cell(-2.25, 0),
      cell(2.25, 0),
      cell(6.75, 0),
      cell(-4.5, 3.9),
      cell(0, 3.9),
      cell(4.5, 3.9),
    ],
  },
};
export const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.z - b.z);
export function rotate(p: Tile, r: number): Tile {
  const c = Math.cos(r),
    s = Math.sin(r);
  return { x: p.x * c + p.z * s, y: p.y, z: p.z * c - p.x * s };
}
export interface Wave {
  id: LayoutId;
  angle: number;
  trap: Trap;
  danger: number[];
  warn: number;
  left: number;
  choices: Trap[];
  serial: number;
}
