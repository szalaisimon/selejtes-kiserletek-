import type { Rng } from '../../game/rng.ts';
import { hanyas, N, OSZLOP, SAV } from './state.ts';

/** Az irányok: jobbra (előre), le, balra, fel (oszlop, sáv). */
export const IRANY = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** `atlag`: megjegyez, kerül, néha pirulázik. A többi a tesztek vak taktikája: csak mások után megy | vakon fut | minden pirulát akar. */
export type Fajta = 'atlag' | 'koveto' | 'vak' | 'moho';
export interface Emlek {
  /** Csempénként: 1 jónak hiszi, 0 nem tudja, -1 tudja, hogy rossz. */ hisz: number[];
  /** Ennyit vár még a következő lépésig. */ var: number; tempo: number;
  /** Mennyire csábítja a pirula, 0-1, és melyikért megy éppen (-1: egyikért sem). */ moho: number; pirula: number;
}

/** Amit a felvillanásból megjegyzett. A távolabbi oszlopokra rosszabbul emlékszik, és néha a szomszédos csempét hiszi jónak. */
export function jegyez(rng: Rng, jo: readonly boolean[], mp: number, fajta: Fajta, hiba = 1): Emlek {
  const ugyes = rng.range(-0.1, 0.03) - 0.07 * Math.max(0, 3.4 - mp);
  return {
    hisz: jo.map((j, i) => {
      if (fajta === 'vak') return 0;
      const c = Math.floor(i / SAV), s = i % SAV;
      if (j) return rng.chance(1 - (0.03 - ugyes + 0.035 * c) * hiba) ? 1 : 0;
      const mellette = [s - 1, s + 1].some((k) => k >= 0 && k < SAV && jo[hanyas(c, k)]);
      return mellette && rng.chance((0.05 + 0.012 * c) * hiba) ? 1 : 0;
    }),
    var: rng.range(0.1, 0.45), tempo: rng.range(0.9, 1.15), moho: fajta === 'moho' ? 1 : fajta === 'atlag' ? rng.range(0.25, 0.85) : 0, pirula: -1,
  };
}

/**
 * A legolcsóbb út első lépése és ára. `ar`: egy csempére lépés ára, végtelen, ha nem lép rá. `cel`: melyik csempére, -1: a célvonalig.
 * Az irány 0-3, vagy -1, ha nincs hová.
 */
export function ut(c0: number, s0: number, ar: (i: number) => number, cel = -1): { d: number; ar: number } {
  const n = N + 2 * SAV, cost = Array<number>(n).fill(Infinity), first = Array<number>(n).fill(-1), done = Array<boolean>(n).fill(false);
  cost[(c0 + 1) * SAV + s0] = 0;
  for (;;) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) return { d: -1, ar: Infinity };
    done[best] = true;
    const c = Math.floor(best / SAV) - 1, s = best % SAV;
    if (cel < 0 ? c === OSZLOP : best - SAV === cel) return { d: first[best], ar: cost[best] };
    if (c === OSZLOP) continue;
    for (let d = 0; d < 4; d++) {
      const nc = c + IRANY[d][0], ns = s + IRANY[d][1];
      if (nc < -1 || ns < 0 || ns >= SAV) continue;
      const i = (nc + 1) * SAV + ns, k = cost[best] + (nc < 0 ? 1.01 : nc === OSZLOP ? 0.5 : ar(hanyas(nc, ns)));
      if (k < cost[i]) { cost[i] = k; first[i] = first[best] < 0 ? d : first[best]; }
    }
  }
}
