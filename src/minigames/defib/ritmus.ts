import { UTEM } from './state.ts';

/** Ennyi mp-en belül 3, 2, illetve 1 pont. */
export const PONTOS = [0.06, 0.12, 0.2] as const;
/** Ennél távolabbi nyomás a hallható részben nem árulja el, mennyit késik valaki. */
const JO = 0.24;
/** Ennyi jó nyomás kell a méréshez, és ennyi utolsó számít. */
export const KELL = 4, UTOLSO = 6;

export const pont = (elteres: number): number => { const d = Math.abs(elteres) - 1e-9; return d <= PONTOS[0] ? 3 : d <= PONTOS[1] ? 2 : d <= PONTOS[2] ? 1 : 0; };
export const median = (a: readonly number[]): number => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function legkozelebb(beats: readonly number[], t: number): number {
  let best = 0;
  for (let i = 1; i < beats.length; i++) if (Math.abs(beats[i] - t) < Math.abs(beats[best] - t)) best = i;
  return best;
}
/**
 * Mennyit késik állandóan (hang, kijelző, wifi, szokás): a hallható szakasz utolsó hat nyomásának mediánja.
 * `elozo`: amit eddig tudunk róla, ehhez képest keresi az ütemet. `null`, ha négynél kevesebb jó nyomása volt.
 */
export function elteres(beats: readonly number[], nyomas: readonly number[], elozo = 0): number | null {
  const jo: number[] = [];
  for (const t of nyomas) {
    const k = legkozelebb(beats, t - elozo);
    if (k < UTEM && Math.abs(t - elozo - beats[k]) <= JO) jo.push(t - beats[k]);
  }
  return jo.length < KELL ? null : median(jo.slice(-UTOLSO));
}
/** A csend ütemeinek pontja. Minden nyomás a legközelebbi ütemé: a legjobb számít, a többi egyenként -1, de egy ütem sosem ér 0-nál kevesebbet. */
export function ertekel(beats: readonly number[], nyomas: readonly number[], kesik: number): number[] {
  const best = Array<number>(beats.length).fill(0), db = Array<number>(beats.length).fill(0);
  for (const t of nyomas) { const k = legkozelebb(beats, t - kesik); db[k]++; best[k] = Math.max(best[k], pont(t - kesik - beats[k])); }
  return best.slice(UTEM).map((b, i) => Math.max(0, b - Math.max(0, db[UTEM + i] - 1)));
}
