import type { Rng } from '../../game/rng.ts';
import { UTEM } from './state.ts';

/** Mennyire tartja a ritmust egy bot. */
export interface Kez {
  /** Egy nyomás szórása, mp. */ szoras: number;
  /** A csendben ennyivel hibázza el a tempót, arányosan (0,03 = 3%-kal lassul). */ csuszas: number;
  /** Ennyit késik mindig. */ keses: number;
  /** Ekkora eséllyel marad ki egy ütem. */ kihagy: number;
}
/** Menetenként új: a jó kezű is belecsúszhat, a rossznak is lehet jó köre. */
export const kez = (rng: Rng, ugyes: number, hiba = 1): Kez => ({
  szoras: hiba * (0.04 + 0.055 * (1 - ugyes) + rng.range(0, 0.02)), csuszas: hiba * gauss(rng) * (0.022 + 0.035 * (1 - ugyes)), keses: rng.range(-0.03, 0.07), kihagy: hiba * (0.03 + 0.07 * (1 - ugyes)),
});
export const gauss = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());

/** Előre kitalálja, mikor nyom a menetben. Az első ütemet csak hallás után kapja el, a csendben elcsúszik, a közepén hallott dobbanás nagyjából visszarántja. */
export function terv(rng: Rng, beats: readonly number[], k: Kez): number[] {
  const out: number[] = [], kozep = UTEM + UTEM / 2;
  beats.forEach((b, i) => {
    if (rng.chance(i ? k.kihagy : 0.3)) return;
    const from = i > kozep ? beats[kozep] : beats[UTEM - 1], el = i < UTEM ? 0 : (b - from) * k.csuszas;
    out.push(b + k.keses + el + gauss(rng) * k.szoras + (i ? 0 : 0.17));
    if (rng.chance(0.012)) out.push(b + k.keses + el + rng.range(0.12, 0.25)); // Ideges dupla.
  });
  return out.sort((a, b) => a - b);
}
