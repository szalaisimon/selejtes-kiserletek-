import type { Rng } from '../../game/rng.ts';
import { hanyas, N, OSZLOP, SAV } from './state.ts';

export interface Palya { jo: boolean[]; /** Hol fekszik pirula: mindig zsákutca végén, jó csempén. */ pirula: number[] }

/** Egy csempe élszomszédai a pályán. */
export function szomszed(i: number): number[] {
  const c = Math.floor(i / SAV), s = i % SAV;
  return [c > 0 ? i - SAV : -1, c < OSZLOP - 1 ? i + SAV : -1, s > 0 ? i - 1 : -1, s < SAV - 1 ? i + 1 : -1].filter((k) => k >= 0);
}
/** El lehet-e jutni a rajtról a célig, ha a `nelkul` csempe hiányzik. */
export function atjarhato(jo: readonly boolean[], nelkul = -1): boolean {
  const latta = jo.map((j, i) => !j || i === nelkul), sor: number[] = [];
  for (let s = 0; s < SAV; s++) if (!latta[s]) { latta[s] = true; sor.push(s); }
  while (sor.length) {
    const i = sor.pop()!;
    if (i >= N - SAV) return true;
    for (const k of szomszed(i)) if (!latta[k]) { latta[k] = true; sor.push(k); }
  }
  return false;
}

/**
 * Két külön út a rajttól a célig, két-három összekötő ággal és egy harmadik bejárattal, köztük zsákutcák, a végükön pirulával.
 * Egyenesen végigszaladni sosem lehet, és egyetlen lyuk sem zárja el a pályát.
 */
export function palya(rng: Rng, pirulak: number): Palya {
  for (;;) {
    const jo = Array<boolean>(N).fill(false), felso = rng.int(0, 2), also = Math.max(felso + 2, rng.int(3, 5));
    const a = kanyarog(rng, jo, felso), b = kanyarog(rng, jo, also);
    // Átkötések: ugyanabban az oszlopban egyik útról a másikra.
    for (const c of [rng.int(2, 4), rng.int(5, 8)]) for (let s = Math.min(a[c], b[c]); s <= Math.max(a[c], b[c]); s++) jo[hanyas(c, s)] = true;
    // Harmadik bejárat: pár oszlop után becsatlakozik a közelebbi útba.
    const harmadik = rng.pick([0, 1, 2, 3, 4, 5].filter((s) => Math.abs(s - felso) > 1 && Math.abs(s - also) > 1).concat(-1));
    if (harmadik >= 0) {
      const hossz = rng.int(1, 3), hova = Math.abs(a[hossz] - harmadik) < Math.abs(b[hossz] - harmadik) ? a[hossz] : b[hossz];
      for (let c = 0; c <= hossz; c++) jo[hanyas(c, harmadik)] = true;
      for (let s = Math.min(hova, harmadik); s <= Math.max(hova, harmadik); s++) jo[hanyas(hossz, s)] = true;
    }
    if (!elegJo(jo)) continue;
    for (let k = 0; k < 6; k++) {
      const kesz = [...jo], pirula = zsakutcak(rng, kesz, pirulak);
      if (pirula && !egyenes(kesz)) return { jo: kesz, pirula };
    }
  }
}
/** Egy kanyargó út. Oszloponként azt adja vissza, melyik sávban lép tovább. */
function kanyarog(rng: Rng, jo: boolean[], s: number): number[] {
  return Array.from({ length: OSZLOP }, (_, c) => {
    jo[hanyas(c, s)] = true;
    if (rng.chance(0.36)) {
      const d = s === 0 ? 1 : s === SAV - 1 ? -1 : rng.pick([-1, 1]);
      for (let k = rng.chance(0.25) ? 2 : 1; k > 0 && s + d >= 0 && s + d < SAV; k--) { s += d; jo[hanyas(c, s)] = true; }
    }
    return s;
  });
}
/** Van-e sáv, amelyen egy-két rossz csempe kivételével végig lehetne szaladni. */
const egyenes = (jo: boolean[]) => [0, 1, 2, 3, 4, 5].some((s) => jo.filter((j, i) => j && i % SAV === s).length > OSZLOP - 3);
function elegJo(jo: boolean[]): boolean {
  const db = jo.filter(Boolean).length;
  if (db < 22 || db > 32) return false;
  for (let c = 0; c < OSZLOP; c++) if (jo.slice(c * SAV, (c + 1) * SAV).filter(Boolean).length > 4) return false;
  let tomb = 0;
  for (let c = 0; c < OSZLOP - 1; c++) for (let s = 0; s < SAV - 1; s++) if (jo[hanyas(c, s)] && jo[hanyas(c, s + 1)] && jo[hanyas(c + 1, s)] && jo[hanyas(c + 1, s + 1)]) tomb++;
  return tomb <= 2 && jo.every((j, i) => !j || atjarhato(jo, i));
}

/** Zsákutcák a rossz csempék közé: egy- vagy kétcsempés csonkok, amelyek csak a tövükön át járhatók. Az utolsó végén nincs pirula, csak megtéveszt. */
function zsakutcak(rng: Rng, jo: boolean[], db: number): number[] | null {
  const pirula: number[] = [], egyedul = (i: number, to: number) => !jo[i] && szomszed(i).every((k) => k === to || !jo[k]);
  for (let n = 0; n <= db; n++) {
    const helyek: number[][] = [];
    for (let i = SAV; i < N - SAV; i++) {
      const to = szomszed(i).filter((k) => jo[k]);
      if (jo[i] || to.length !== 1 || pirula.some((p) => Math.abs(Math.floor(p / SAV) - Math.floor(i / SAV)) < 2)) continue;
      helyek.push([i]);
      for (const k of szomszed(i)) if (k >= SAV && k < N - SAV && egyedul(k, i)) helyek.push([i, k]);
    }
    if (!helyek.length) return n < db ? null : pirula;
    const csonk = rng.pick(helyek);
    for (const i of csonk) jo[i] = true;
    if (n < db) pirula.push(csonk[csonk.length - 1]);
  }
  return pirula;
}
