import type { Rng } from '../../game/rng.ts';
import { CSUSZAS, UGRAS, type Sor } from './state.ts';

export interface Ugyesseg {
  /** Az időzítés szórása az elején, mp. */ slip: number;
  /** Ekkora eséllyel téved vagy bambul el egy sornál az elején. */ hiba: number;
}
/** Minden bot egyformán ügyes. */
export const ATLAG: Ugyesseg = { slip: 0.075, hiba: 0.045 };
/** Pontosan reagáló játékos: ezzel mérjük, hogy minden akadály teljesíthető. */
export const ASZ: Ugyesseg = { slip: 0, hiba: 0 };

/** Egy bot figyelme. Soronként egyszer eldönti, mit és mikor nyom majd. */
export class Fej {
  private kesz = -1;
  private terv: { id: number; mi: 'jump' | 'dash' | null; mikor: number } | null = null;
  constructor(private readonly rng: Rng, private readonly u: Ugyesseg) {}

  /** `sor`: a következő akadály, amelyik még előtte van. `mulva`: ennyi mp múlva ér ide. `nehez`: 0-1. */
  step(sor: Sor | undefined, mulva: number, magas: boolean, nehez: number, szabad: boolean): 'jump' | 'dash' | null {
    if (!sor || sor.id <= this.kesz) return null;
    if (this.terv?.id !== sor.id) {
      const { rng, u } = this, jo = magas ? 'dash' as const : 'jump' as const;
      // A bedobott akadály meglepi őket, és ahogy gyorsul, egyre többször kapkodnak.
      const baj = u.hiba * (1 + 6 * nehez) * (sor.by >= 0 ? 2.2 : 1), szor = u.slip * (1 + 1.2 * nehez);
      const mi = !rng.chance(baj) ? jo : rng.chance(0.55) ? (magas ? 'jump' : 'dash') : null;
      this.terv = { id: sor.id, mi, mikor: (magas ? CSUSZAS : UGRAS) / 2 + (rng.next() + rng.next() + rng.next() - 1.5) * 2 * szor };
    }
    if (mulva > this.terv.mikor || !szabad) return null;
    this.kesz = sor.id;
    return this.terv.mi;
  }
}
