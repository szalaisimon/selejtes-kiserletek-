/** A Billenő tálca méretei és állapota. A szabály, a bot és a kijelző ugyanezekből számol. */

/** A tálca fele hossza (x) és fele mélysége (z). */
export const FEL_X = 8.4, FEL_Z = 4.7;
/** Ekkora rés nyílik középen, amikor kettétörik. */
export const RES = 1.5;
/** A fél tálca közepe és fele hossza. */
export const FEL_KOZEP = (FEL_X + RES / 2) / 2, FEL_HOSSZ = (FEL_X - RES / 2) / 2;
export const GOLYO_R = 0.95, BOMBA_R = 0.55;
/** Ezen belül egy életet visz a bomba, `SODOR`-ig csak odébb repít. */
export const ROBBAN = 2.8, SODOR = 4.2;
export const RUGO_R = 1.2, RAGACS_R = 1.55;
/** Előjelzés, mp: a golyó ennyit billeg a csőben, a bomba ennyit zuhan, a rugó ennyi alatt remeg hármat, a ragacs ennyit csöpög. */
export const JELZES = { golyo: 1.45, bomba: 1, rugo: 1.65, ragacs: 0.95 };
/** A földet ért bomba gyújtózsinórja. */
export const ZSINOR = 2;
/** Ennyi ideig integet a csontváz a savban. */
export const CSONT = 1.15;
/** A visszaeső rész ennyi ideig rázkódik, mielőtt leválik. */
export const RAZKODIK = 2.6;
/** A kiesettek erkélye. */
export const ERKELY = { y: 2.1, z: -9.4, koz: 2.05 };

/** Egy darab tálca. `s`: a lejtése (a magasság `-(x - kozep) * s`), pozitívnál a jobb vége van lent. */
export interface Lap { kozep: number; fel: number; s: number }
/** Mi történt vele utoljára: ettől függ, hogyan játssza el. */
export type Baj = '' | 'lapos' | 'korom' | 'csont' | 'csip' | 'rugo';
export interface Golyo { id: number; x: number; y: number; z: number; vx: number; /** Merről indult: -1 bal, 1 jobb. */ ol: number; /** Indulásig, mp. */ k: number; /** Melyik kieső gurította, -1: a gép. */ by: number }
export interface Bomba { id: number; x: number; y: number; z: number; /** Robbanásig, mp. */ k: number }
export interface Folt { id: number; x: number; z: number; /** Rugó: kilövésig, utána negatív. Ragacs: leérkezésig, utána az eltelt idő negatívban. */ k: number }

export interface TalcaState {
  /** 1: peremes tálca, 2: perem nélkül, 3: két fél, 4: egyetlen fél. */
  szakasz: 1 | 2 | 3 | 4;
  /** Ennyi mp múlva alakul át; 0, ha még messze van. */
  valt: number;
  lapok: Lap[];
  /** A 4. szakasz előtt rázkódó, majd lezuhanó fél sorszáma, különben -1. */
  vesz: number;
  /** A sav szintje. */
  sav: number;
  golyok: Golyo[]; bombak: Bomba[]; rugok: Folt[]; ragacs: Folt[];
  /** Életet adó tasak: mindig a mélyebb oldalra gurul. */
  infuzio: { x: number; y: number; z: number } | null;
  /** Helyenként az utolsó baj, és hogy hány mp-e történt. */
  baj: Baj[]; ota: number[];
}

const magas = (l: Lap, x: number) => -(x - l.kozep) * l.s;
/** A tálca felszíne egy ponton. A résnél a két széle között átmenet van, hogy az átugró ne zökkenjen. */
export function felszin(lapok: readonly Lap[], x: number): number {
  const a = lapok[0], b = lapok.at(-1)!;
  if (x <= a.kozep - a.fel) return magas(a, a.kozep - a.fel);
  if (x >= b.kozep + b.fel) return magas(b, b.kozep + b.fel);
  for (const l of lapok) if (Math.abs(x - l.kozep) <= l.fel) return magas(l, x);
  const bal = a.kozep + a.fel, jobb = b.kozep - b.fel, u = (x - bal) / (jobb - bal);
  return magas(a, bal) * (1 - u) + magas(b, jobb) * u;
}
/** Melyik darabon van; a résben és kívül -1. `tart`: ennyivel a szélén túl is. */
export const melyik = (lapok: readonly Lap[], x: number, z: number, tart = 0) =>
  Math.abs(z) > FEL_Z + tart ? -1 : lapok.findIndex((l) => Math.abs(x - l.kozep) <= l.fel + tart);
