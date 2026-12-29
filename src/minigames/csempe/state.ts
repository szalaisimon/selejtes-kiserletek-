/** A pálya balról jobbra fut: ennyi oszlop (lépés a célig), ennyi sáv (hátulról előre), és egy csempe oldala. */
export const OSZLOP = 10, SAV = 6, LAP = 2.5, N = OSZLOP * SAV;
/** Oszlop: -1 a rajtlap, 0 az első, `OSZLOP` a cél. Sáv: 0 a hátsó. */
export const lapX = (c: number) => (c - (OSZLOP - 1) / 2) * LAP;
export const lapZ = (s: number) => (s - (SAV - 1) / 2) * LAP;
/** Hányadik jel a `tiles`-ban. */
export const hanyas = (c: number, s: number) => c * SAV + s;
/** A rajtlap a bal széle körül csapódik le. */
export const RAJT_ZSANER = -OSZLOP / 2 * LAP - 2.7;
/** A folyadék színe a pálya alatt, és a szennyesláda hátul, ahonnan ki lehet mászni. */
export const LE_Y = -2.1;
export const LADA = { x: -11.4, z: -11.4, y: -1.15, w: 5.6, d: 3.4 };
export const ladaHely = (slot: number) => ({ x: LADA.x + (slot % 3 - 1) * 1.55 + (slot < 3 ? -0.38 : 0.38), z: LADA.z + (slot < 3 ? 0.65 : -0.65) });
/** Szemből nézzük, elfordulás nélkül: a karon a jobbra a képen is jobbra van. */
export const KAMERA = { pitch: 47, fov: 18 };

/**
 * Csempénként egy jel. `#`: most mutatjuk, hogy jó; `_`: most mutatjuk, hogy rossz; `.`: nem tudni; `0`-`5`: ép, ennek a játékosnak a színe; `a`-`f`: ugyanez, de már repedt, a következőt nem bírja el;
 * `!`: remeg, mindjárt leszakad; `x`: hiányzik.
 */
/** Hogyan mutatja meg a pálya, melyik csempe jó: menetenként más. Mindegyik ugyanannyi csempét mutat meg, csak másképp kell megjegyezni. `szor`: ennyiszer hosszabb a bemutató. */
export const MUTATOK = [{ nev: 'EGYSZERRE', szor: 1 }, { nev: 'HULLÁMBAN', szor: 1.45 }, { nev: 'KÉT FÉLBEN', szor: 1.45 }, { nev: 'VILLOGVA', szor: 1.3 }] as const;
/** Látszik-e most a csempe: `k` a bemutató 0-1 közötti ideje. */
export function latszik(mod: number, k: number, c: number, s: number): boolean {
  if (mod === 1) { const eleje = k * (OSZLOP + 5) - 0.5; return c <= eleje && c > eleje - 5; } // Öt oszlop széles fénykéve söpör a cél felé.
  if (mod === 2) return (s < SAV / 2) === (Math.floor(k * 4) % 2 === 0); // Hol a hátsó, hol az első három sáv.
  if (mod === 3) return k * 4 % 1 < 0.68;
  return true;
}
export interface CsempeState {
  kind: 'csempe';
  /** A `MUTATOK` sorszáma ebben a menetben. */ mod: number;
  /** `be`: felállnak, `mutat`: látszanak a jók, `megy`, `vege`: a menet vége. */
  phase: 'be' | 'mutat' | 'megy' | 'vege'; t: number;
  /** Hányadik menet, 0-tól. */ round: number;
  tiles: string;
  /** Hol fekszik még pirula. */ pirula: number[];
  /** Mennyire csapódott le a rajtlap, 0-1. A menet végén visszahajlik, mielőtt a többiek ráállnak. */ rajt: number;
  /** Helyenként: `r` rajton vagy a pályán, `z` zuhan, `l` a ládában, `c` célba ért, `-` nem játszik. */
  hol: string;
}
