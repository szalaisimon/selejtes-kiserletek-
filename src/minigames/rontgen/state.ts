/** A lenyelhető tárgyak. Egy csoporton belül hasonlít a körvonaluk, a négy válasz mindig egy csoportból jön. `jel`: hol van a képen az árulkodó részlet (0-1, balról és alulról) és mekkora. A képek: art/labor/ujak.py. */
export const TARGYAK = {
  villa: { nev: 'VILLA', jel: [0.5, 0.75, 0.24] }, fesu: { nev: 'FÉSŰ', jel: [0.5, 0.62, 0.34] }, kulcs: { nev: 'KULCS', jel: [0.55, 0.24, 0.24] }, fogkefe: { nev: 'FOGKEFE', jel: [0.5, 0.8, 0.2] },
  ora: { nev: 'ÓRA', jel: [0.5, 0.5, 0.24] }, fank: { nev: 'FÁNK', jel: [0.5, 0.5, 0.2] }, gomb: { nev: 'GOMB', jel: [0.5, 0.5, 0.2] }, fogaskerek: { nev: 'FOGASKERÉK', jel: [0.5, 0.5, 0.2] },
  kacsa: { nev: 'KACSA', jel: [0.8, 0.68, 0.2] }, hal: { nev: 'HAL', jel: [0.2, 0.5, 0.2] }, csiga: { nev: 'CSIGA', jel: [0.42, 0.58, 0.24] }, malac: { nev: 'MALAC', jel: [0.84, 0.54, 0.18] },
  korte: { nev: 'KÖRTE', jel: [0.5, 0.84, 0.17] }, izzo: { nev: 'VILLANYKÖRTE', jel: [0.5, 0.2, 0.22] }, gomba: { nev: 'GOMBA', jel: [0.5, 0.3, 0.24] }, babu: { nev: 'TEKEBÁBU', jel: [0.5, 0.7, 0.2] },
  ollo: { nev: 'OLLÓ', jel: [0.5, 0.2, 0.26] }, kalapacs: { nev: 'KALAPÁCS', jel: [0.5, 0.78, 0.26] }, csavarhuzo: { nev: 'CSAVARHÚZÓ', jel: [0.5, 0.3, 0.2] }, kanal: { nev: 'KANÁL', jel: [0.5, 0.78, 0.2] },
} as const satisfies Record<string, { nev: string; jel: [number, number, number] }>;
export type TargyId = keyof typeof TARGYAK;
export const CSOPORTOK: readonly (readonly TargyId[])[] = [
  ['villa', 'fesu', 'kulcs', 'fogkefe'], ['ora', 'fank', 'gomb', 'fogaskerek'], ['kacsa', 'hal', 'csiga', 'malac'], ['korte', 'izzo', 'gomba', 'babu'], ['ollo', 'kalapacs', 'csavarhuzo', 'kanal'],
];
export const KOROK = 5;
/** Ennyi mp-ig lehet tippelni, és a kitisztulás lépéseinek vége: zaj, pásztázás, összeállás. Utána tiszta a kép. */
export const HOSSZ = 10, ZAJ = 2, PASZTA = 5, OSSZEALL = 8;
/** Ennyit ér a jó tipp ennyi mp után: 5, 4, 3, 2, 1. */
export const ertek = (t: number): number => Math.max(1, 5 - Math.floor(t / 2));

export interface RontgenState {
  kind: 'rontgen'; phase: 'keszul' | 'kerdes' | 'valasz'; kor: number;
  /** A szakaszból eltelt mp. */
  t: number;
  /** Mi van a hasában, az utolsó körben kettő, és mennyire van elforgatva (fok). */
  targyak: TargyId[]; fok: number[];
  valaszok: TargyId[];
  /** Hányadik választ jelölte meg. Hogy melyiket, azt a kijelző csak a végén mutatja meg. */
  tippek: number[][];
  /** Ennyi pontot kapott ebben a körben, a válasz megmutatásától. */
  kapott: number[];
}
