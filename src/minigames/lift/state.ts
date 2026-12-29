/** Milyen járat: menetenként más. `meg`: ennyivel több megállás, `megy`, `halk`, `csend`: ennyiszeres idő, `csel`: ennyivel több ál-megállás. */
export const JARATOK = [
  { nev: 'NYUGDÍJASJÁRAT', meg: 0, megy: 1.1, halk: 1.1, csend: 1, csel: 0 },
  { nev: 'DÖCÖGŐS JÁRAT', meg: 1, megy: 0.72, halk: 1, csend: 0.8, csel: 0 },
  { nev: 'EXPRESSZ', meg: -1, megy: 1.55, halk: 1, csend: 1.1, csel: 0 },
  { nev: 'SZESZÉLYES JÁRAT', meg: 0, megy: 0.95, halk: 1, csend: 0.9, csel: 1 },
] as const;
export interface LiftState {
  kind: 'lift';
  /** A `JARATOK` sorszáma. */
  jarat: number;
  /** `be`: beszállnak és felfúvódnak, `megy`: zörög, `csend`: megállt, `szidas`: valakit bámulnak, `ajto`: ding, nyílik az ajtó, `repul`: a legnagyobb has kirepül. */
  phase: 'be' | 'megy' | 'csend' | 'szidas' | 'ajto' | 'repul';
  /** A szakaszból eltelt mp. */
  t: number;
  round: number;
  /** Mekkora a zaj, 0-1. Ezt mutatja a lámpa, a kabin és az ellenőr füle, a botok is csak ezt ismerik. */
  loud: number;
  /** Ennyi megállás van még hátra, illetve ennyi volt összesen. */
  floor: number; stops: number;
  /** 0 lapos, 1 tele, -1 üres hely. */
  belly: number[];
  /** Milyen erősen ereszt, 0-1. */
  gas: number[];
  /** Akiket most szidnak le, illetve a végén akik kirepülnek. */
  caught: number[];
  /** Akik a szidás alatt a gombot nyomva nevetnek a lebukotton. Ilyenkor senki sem ereszt. */
  laugh: number[];
  /** Hajszálon múlt: ő szusszant bele utoljára a csendbe. -1, ha senki. */
  near: number;
}

/** Dermedt pillanat a lebukás után, aztán az ellenőr üvölt, végül visszafordul, és rögtön zörög tovább a lift. `pumps`: ekkor fújódik vissza egy-egy löketre a lebukó hasa. */
export const SCOLD = { hush: 0.55, shout: 1.4, back: 0.45, pumps: [0.95, 1.3, 1.65] };
export const SCOLD_LENGTH = SCOLD.hush + SCOLD.shout + SCOLD.back;
/** Az ajtó előtt mindenki vár, aztán elindul a lufi, `bump` mp-nél elsodorja az ellenőrt, `out` mp-nél kint van. */
export const DOOR = { open: 0.3, wait: 1.5, bump: 0.85, out: 1.4, pause: 2.5 };
export const ENTER = 1.3;
/** A második menet előtt hosszabb: visszaérnek, felfúvódnak, és közben 3, 2, 1. */
export const AGAIN = 4.2;
/** A sor távolsága a hátfaltól. */
export const ROW_Z = 0.7;
/** A fülke mindig hat főre méretezett, kevesebben ritkábban állnak. */
export const gapOf = (players: number) => (players > 5 ? 2.45 : players > 4 ? 2.9 : 3.4);
