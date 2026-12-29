/** A lenyelhető tárgyak. Egy csoporton belül hasonlít a körvonaluk, a négy válasz mindig egy csoportból jön. `jel`: hol van a képen az árulkodó részlet (0-1, balról és alulról) és mekkora. A képek: art/labor/ujak.py és rontgen_uj.py. */
export const TARGYAK = {
  villa: { nev: 'VILLA', jel: [0.5, 0.75, 0.24] }, fesu: { nev: 'FÉSŰ', jel: [0.5, 0.62, 0.34] }, kulcs: { nev: 'KULCS', jel: [0.55, 0.24, 0.24] }, fogkefe: { nev: 'FOGKEFE', jel: [0.5, 0.8, 0.2] },
  ora: { nev: 'ÓRA', jel: [0.5, 0.5, 0.24] }, fank: { nev: 'FÁNK', jel: [0.5, 0.5, 0.2] }, gomb: { nev: 'GOMB', jel: [0.5, 0.5, 0.2] }, fogaskerek: { nev: 'FOGASKERÉK', jel: [0.5, 0.5, 0.2] },
  kacsa: { nev: 'KACSA', jel: [0.8, 0.68, 0.2] }, hal: { nev: 'HAL', jel: [0.2, 0.5, 0.2] }, csiga: { nev: 'CSIGA', jel: [0.42, 0.58, 0.24] }, malac: { nev: 'MALAC', jel: [0.84, 0.54, 0.18] },
  korte: { nev: 'KÖRTE', jel: [0.5, 0.84, 0.17] }, izzo: { nev: 'VILLANYKÖRTE', jel: [0.5, 0.2, 0.22] }, gomba: { nev: 'GOMBA', jel: [0.5, 0.3, 0.24] }, babu: { nev: 'TEKEBÁBU', jel: [0.5, 0.7, 0.2] },
  ollo: { nev: 'OLLÓ', jel: [0.5, 0.2, 0.26] }, kalapacs: { nev: 'KALAPÁCS', jel: [0.5, 0.78, 0.26] }, csavarhuzo: { nev: 'CSAVARHÚZÓ', jel: [0.5, 0.3, 0.2] }, kanal: { nev: 'KANÁL', jel: [0.5, 0.78, 0.2] },
  ceruza: { nev: 'CERUZA', jel: [0.5, 0.84, 0.2] }, gyertya: { nev: 'GYERTYA', jel: [0.5, 0.8, 0.22] }, repa: { nev: 'RÉPA', jel: [0.5, 0.86, 0.2] }, raketa: { nev: 'RAKÉTA', jel: [0.5, 0.26, 0.26] },
  bogre: { nev: 'BÖGRE', jel: [0.76, 0.46, 0.2] }, kanna: { nev: 'TEÁSKANNA', jel: [0.78, 0.52, 0.22] }, lakat: { nev: 'LAKAT', jel: [0.5, 0.74, 0.24] }, taska: { nev: 'TÁSKA', jel: [0.5, 0.66, 0.24] },
  pok: { nev: 'PÓK', jel: [0.5, 0.62, 0.2] }, rak: { nev: 'RÁK', jel: [0.5, 0.74, 0.34] }, polip: { nev: 'POLIP', jel: [0.5, 0.62, 0.24] }, teknos: { nev: 'TEKNŐS', jel: [0.5, 0.52, 0.26] },
  gitar: { nev: 'GITÁR', jel: [0.5, 0.36, 0.22] }, teniszuto: { nev: 'TENISZÜTŐ', jel: [0.5, 0.66, 0.26] }, serpenyo: { nev: 'SERPENYŐ', jel: [0.5, 0.68, 0.22] }, nagyito: { nev: 'NAGYÍTÓ', jel: [0.5, 0.68, 0.24] },
  csizma: { nev: 'CSIZMA', jel: [0.6, 0.18, 0.22] }, zokni: { nev: 'ZOKNI', jel: [0.6, 0.26, 0.24] }, pipa: { nev: 'PIPA', jel: [0.7, 0.44, 0.24] }, hokiuto: { nev: 'HOKIÜTŐ', jel: [0.62, 0.2, 0.24] },
  taviranyito: { nev: 'TÁVIRÁNYÍTÓ', jel: [0.5, 0.56, 0.24] }, mobil: { nev: 'TELEFON', jel: [0.5, 0.42, 0.24] }, csoki: { nev: 'CSOKI', jel: [0.5, 0.5, 0.24] }, domino: { nev: 'DOMINÓ', jel: [0.5, 0.5, 0.24] },
} as const satisfies Record<string, { nev: string; jel: [number, number, number] }>;
export type TargyId = keyof typeof TARGYAK;
export const CSOPORTOK: readonly (readonly TargyId[])[] = [
  // Tizenegy csoportból öt kerül elő egy meccsen, a duplához egy hatodik.
  ['villa', 'fesu', 'kulcs', 'fogkefe'], ['ora', 'fank', 'gomb', 'fogaskerek'], ['kacsa', 'hal', 'csiga', 'malac'], ['korte', 'izzo', 'gomba', 'babu'], ['ollo', 'kalapacs', 'csavarhuzo', 'kanal'],
  ['ceruza', 'gyertya', 'repa', 'raketa'], ['bogre', 'kanna', 'lakat', 'taska'], ['pok', 'rak', 'polip', 'teknos'], ['gitar', 'teniszuto', 'serpenyo', 'nagyito'], ['csizma', 'zokni', 'pipa', 'hokiuto'], ['taviranyito', 'mobil', 'csoki', 'domino'],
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
