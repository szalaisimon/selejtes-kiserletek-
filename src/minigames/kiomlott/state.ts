/** A pálya fele szélessége. A futók -z felé futnak, a kamera mögöttük jön. */
export const FEL = 6.5;
/** Hány lépésre lehet valaki a hullámtól. A 0 már a hullámban van. */
export const LEPES = 3;
/** Hol fut, akinek ennyi lépése van még (z), és hol úszik, akit elnyelt. */
export const lepesZ = (n: number) => 2.6 - (n - 1) * 2.7;
export const HULLAM_Z = 6.1;
/** Egy ugrás és egy csúszás hossza, mp, és az ugrás magassága. */
export const UGRAS = 0.6, CSUSZAS = 0.6, MAGAS = 2.1;
/** Ennyi mp alatt esik le egy bedobott akadály: ennyi a figyelmeztetés. */
export const ESIK = 1;

/** Hol fut a `k`-adik az `n` futó közül. A sávok együtt kiadják a pálya szélességét. */
export const savX = (k: number, n: number) => (k - (n - 1) / 2) * (2 * FEL / Math.max(4, n));

/** Egy akadálysor. `m`: a magas (csúszós) sávok bitjei, a többi alacsony. A teljes szélességűnél csupa 0 vagy `TELE`. */
export interface Sor {
  id: number; /** Az út mentén itt van. */ s: number; m: number;
  /** Aki bedobta, vagy -1. */ by: number; /** Ennyi mp múlva ér földet; 0, ha már ott van. */ esik: number;
}
export const TELE = 63;

export interface KiomlottState {
  kind: 'kiomlott';
  /** `be`: felborul a lombik, `fut`, `vege`: megvan a győztes. */
  phase: 'be' | 'fut' | 'vege'; t: number;
  /** A megtett út és a sebesség. Egy sor helye a képen: z = ut - s. */
  ut: number; v: number;
  /** Hány sáv van, és ki melyikben fut (-1: nem játszik). */
  n: number; sav: number[];
  /** Helyenként a lépések: 0 elnyelte, -1 üres hely. */
  lepes: number[];
  /** Éppen csúszik. */ csuszik: boolean[];
  /** Most mászott vissza a hullámból: ennyi mp-ig még semmi sem árt neki. */ ved: number[];
  sorok: Sor[];
}
