/** A tálca fél szélessége és fél mélysége, középpontja az origó. A szög nullája a pozitív z iránya: a szörnyek a tálca mögül a néző felé lőnek. */
export const HX = 12.6, HZ = 6.2, SECTOR = 0.86, REACH = 0.4, ROUND = 40;
/** A kesztyűágyúk sora a tálca pereme mögött. */
export const LINE = -HZ - 0.5;
/** A szörny ennyivel áll az ágyúja mögött. */
export const BEHIND = 1.55;
/** Kevés, nagy lény: minél kisebb, annál többet ér. A színük fakó, telített csak a játékos lehet. */
export const LOOT = {
  big:   { radius: 1.42, points: 1, speed: 10, color: '#8fd8b4' },
  mid:   { radius: 1.14, points: 3, speed: 15, color: '#b9a8ea' },
  small: { radius: 0.88, points: 5, speed: 21, color: '#f3b3cf' },
  gold:  { radius: 0.95, points: 9, speed: 24, color: '#ffd25a' },
  bomb:  { radius: 1.06, points: -4, speed: 15, color: '#1f2f3d' },
};
export type Kind = keyof typeof LOOT;
/** `id`: végig ugyanaz a lény, a kijelző ebből tudja, ki jött, ki ment el, és kié a jelvény. */
export interface Target { id: number; kind: Kind; x: number; z: number; owner: number; }
export interface Arm { x: number; z: number; axis: number; angle: number; length: number; back: boolean; }
export interface GumikarState {
  kind: 'gumikar'; arms: Arm[]; targets: Target[]; remaining: number;
}

/** A kilőtt kéz első érintése a körrel, a kar tövétől mérve. */
export function contact(h: Arm, t: Target): number {
  const dx = Math.sin(h.angle), dz = Math.cos(h.angle), x = t.x - h.x, z = t.z - h.z;
  const along = x * dx + z * dz, side = x * dz - z * dx;
  const d = (LOOT[t.kind].radius + REACH) ** 2 - side ** 2;
  if (d < 0 || along + Math.sqrt(d) < h.length) return Infinity;
  return Math.max(h.length, along - Math.sqrt(d));
}

/** Az irányban levő fal távolsága. A kar a hátsó perem mögül indul. */
export function wall(h: Arm): number {
  const edge = (v: number, d: number, half: number) => Math.abs(d) < 1e-8 ? Infinity : (Math.sign(d) * half - v) / d;
  return Math.min(edge(h.x, Math.sin(h.angle), HX), edge(h.z, Math.cos(h.angle), HZ));
}

/** Akit most eltalálna. A szabály, a gép és a kijelző célzófénye is ebből dolgozik, ezért a fény sosem hazudik. */
export function first(h: Arm, targets: readonly Target[]): { target: Target | null; at: number } {
  let target: Target | null = null, at = wall(h);
  for (const t of targets) if (t.owner < 0) { const d = contact(h, t); if (d < at) { target = t; at = d; } }
  return { target, at };
}
