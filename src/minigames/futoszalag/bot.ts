import type { Rng } from '../../game/rng.ts';

export interface Ugyesseg { /** Az időzítés szórása, mp. */ slip: number; /** Ekkora eséllyel lemarad arról, ami kellene. */ kihagy: number; /** Ekkora eséllyel nyúl rosszért. */ teved: number }
/** Minden bot egyformán ügyes. */
export const ATLAG: Ugyesseg = { slip: 0.11, kihagy: 0.13, teved: 0.05 };

/** Egy bot figyelme. Minden közeledő tárgynál egyszer dönt. */
export class Fej {
  private lattam = -1;
  private mikor: number | null = null;
  constructor(private readonly rng: Rng, private readonly u: Ugyesseg) {}
  /** `id`: a közeledő tárgy, `mulva`: ennyi mp múlva ér elé (utána negatív). Igaz, ha most nyom. */
  step(id: number, mulva: number, kell: boolean, ures: boolean): boolean {
    if (id !== this.lattam) {
      const { rng, u } = this;
      this.lattam = id;
      this.mikor = !ures && rng.chance(kell ? 1 - u.kihagy : u.teved) ? (rng.next() + rng.next() + rng.next() - 1.5) * 2 * u.slip : null;
    }
    if (this.mikor === null || mulva > this.mikor) return false;
    this.mikor = null;
    return true;
  }
}
