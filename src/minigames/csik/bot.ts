import type { Trail } from './nyom.ts';
import { dropX, dropZ, rim } from './state.ts';

/** Egység/mp és radián/mp: a legszűkebb kanyar sugara kb. 0,85 egység. */
export const SPEED = 4.5, TURN = 5.4;
/** Ennyivel a közepe előtt van az a pont, amely nekimegy a csíknak. A csík kirajzolt félszélessége 0,42, így már jócskán bele kell érnie. */
export const FRONT = 0.35, HIT = 0.5;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Spot { x: number; z: number; angle: number }
/** Amit egy játékos a képernyőn lát. */
export interface Course {
  readonly s: readonly Spot[];
  readonly trails: readonly Trail[];
  readonly drops: readonly number[];
  readonly king: number;
  speed(): number;
  /** Bele lehet-e halni? */
  deadly(slot: number): boolean;
}

/** A botok jelleme a játék végéig megmarad. */
export interface Temper {
  /** Ennyi mp-enként néz körül, és ennyivel később mozdul a keze. */
  look: number; delay: number;
  /** Ilyen messzire lát előre, ennyire téved irányban, és mekkora eséllyel bambul el egy-egy pillantásnál. */
  reach: number; slip: number; daze: number;
  /** Mennyire húzza a trutyi, és milyen gyakran vág inkább valaki elé. */
  greed: number; hunt: number;
}
export const TEMPERS: readonly Temper[] = [
  { look: 0.3, delay: 0.16, reach: 4.2, slip: 0.16, daze: 0.025, greed: 1.6, hunt: 0.05 },
  { look: 0.26, delay: 0.16, reach: 4.6, slip: 0.14, daze: 0.025, greed: 0.9, hunt: 0.45 },
  { look: 0.36, delay: 0.2, reach: 3.4, slip: 0.28, daze: 0.05, greed: 1.3, hunt: 0.2 },
];
const TURNS = [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, 2.1, -2.1, 2.9, -2.9];

/** A legközelebbi olyan csepp iránya, amelyért nem kell nagyot fordulni. */
export function dropAim(c: Course, slot: number): number {
  const s = c.s[slot];
  let best = s.angle, least = Infinity;
  for (const n of c.drops) {
    if (!n) continue;
    const x = dropX(n) - s.x, z = dropZ(n) - s.z, a = Math.atan2(x, z), cost = Math.hypot(x, z) + 1.6 * Math.abs(wrap(a - s.angle));
    if (cost < least) { least = cost; best = a; }
  }
  return best;
}
/** Ha van a közelben valaki, akkor annak az útja elé. */
export function preyAim(c: Course, slot: number): number | null {
  const s = c.s[slot], { king } = c;
  let best: number | null = null, near = 8;
  c.s.forEach((o, i) => {
    // A koronásért messzebbre is elmennek.
    const d = Math.hypot(o.x - s.x, o.z - s.z), far = d * (i === king ? 0.6 : 1);
    if (i === slot || !c.deadly(i) || far > near) return;
    near = far;
    const lead = 1.5 + d * 0.8;
    best = Math.atan2(o.x + Math.sin(o.angle) * lead - s.x, o.z + Math.cos(o.angle) * lead - s.z);
  });
  return best;
}
/** Fejben végigpróbál néhány irányt, és arra megy, ahol szabad az út, lehetőleg a célja felé. */
export function choose(c: Course, slot: number, goal: number, temper: Temper): number {
  const s = c.s[slot];
  let best = goal, most = -Infinity;
  for (let k = -1; k < TURNS.length; k++) {
    const want = k < 0 ? goal : s.angle + TURNS[k], free = look(c, slot, want, temper.reach);
    const value = free * 2 - temper.greed * Math.abs(wrap(want - goal)) - 0.15 * Math.abs(wrap(want - s.angle));
    if (value > most) { most = value; best = want; }
  }
  return best;
}
const edge = { d: 0, x: 0, z: 0 };
/** Meddig jutna el, ha arra húzná a kart? */
export function look(c: Course, slot: number, want: number, reach: number): number {
  const ds = 0.4, speed = c.speed(), most = TURN * ds / speed;
  let { x, z, angle } = c.s[slot], free = 0;
  for (; free < reach; free += ds) {
    angle += Math.max(-most, Math.min(most, wrap(want - angle)));
    x += Math.sin(angle) * ds; z += Math.cos(angle) * ds;
    rim(x, z, edge);
    if (edge.d > 0) { x -= edge.x * edge.d; z -= edge.z * edge.d; }
    for (let i = 0; i < c.s.length; i++) {
      if (i === slot || !c.deadly(i)) continue;
      if (c.trails[i].touches(x + Math.sin(angle) * FRONT, z + Math.cos(angle) * FRONT, HIT + 0.3, free)) return free;
      // Ahol a másik addigra jár, ha egyenesen megy tovább.
      const o = c.s[i], on = Math.min(free, 5);
      if (Math.hypot(o.x + Math.sin(o.angle) * on - x, o.z + Math.cos(o.angle) * on - z) < 1.35) return free;
    }
  }
  return free;
}
