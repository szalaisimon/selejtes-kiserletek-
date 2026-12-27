import type { Rng } from '../../game/rng.ts';
import { OSZTAS } from './state.ts';

export interface Alkat {
  /** 1 fölött óvatosabb: ennyiszer drágábbnak érzi, amit elveszíthet. */ ovatos: number;
  /** Ekkora habnál érzi fele-fele esélynek, hogy most kifut. */ hatar: number;
  /** Mennyire pontatlanul olvassa a jeleket. */ vak: number;
  /** A megállítás szórása, mp. */ kez: number;
}
export const alkat = (rng: Rng): Alkat => ({ ovatos: rng.range(0.4, 1.7), hatar: rng.range(0.84, 0.99), vak: rng.range(0.04, 0.1), kez: rng.range(0.04, 0.085) });
export const gauss = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());

/** Tölt-e ebben az átfutásban, és hol állítaná meg. Csak azt látja, amit a kijelzőn egy ember: a habot, és hogy mennyi pontja van. */
export function dont(rng: Rng, a: Alkat, hab: number, gyujt: number): number | null {
  const lat = hab + gauss(rng) * a.vak, baj = 1 / (1 + Math.exp(-(lat - a.hatar) / 0.08)), cel = OSZTAS * rng.range(0.7, 0.96);
  return (1 - baj) * cel > baj * gyujt * a.ovatos + 0.6 ? cel : null;
}
