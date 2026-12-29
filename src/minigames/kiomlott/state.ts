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
/** A pálya szakaszai: mindegyik egy kapuval kezdődik, amire ki van írva, milyen minta jön. */
export const SZAKASZOK = ['ZŰRZAVAR', 'LÉPCSŐ', 'CIKCAKK', 'SAKKTÁBLA', 'TRIPLÁK'] as const;
/** Ennyi sorból áll egy szakasz. */
export const SZAKASZ = 6;
/** A `mi` szakasz `k`-adik sora `n` sávon: a magas sávok bitjei. A ZŰRZAVAR véletlen, azt a szabály sorsolja. `t`: fordítva indul. */
export function minta(mi: number, k: number, n: number, t: boolean): number {
  const sok = n > 1, telik = (x: boolean) => (x !== t ? TELE : 0);
  if (mi === 1 && n === 2) return (k % 4 < 2) === t ? 2 : 1; // Két sávon oldalt vált.
  if (mi === 1 && sok) { const b = (1 << (k % (n - 1) + 1)) - 1; return t ? (2 ** n - 1) & ~b : b; } // Sávonként tolódik a határ.
  if (mi === 3 && sok) return (2 ** n - 1) & (k % 2 === (t ? 1 : 0) ? 0b010101 : 0b101010);
  return mi === 4 ? telik(k % 6 < 3) : telik(k % 2 === 0);
}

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
  /** A legutóbb kirakott kapu: hol áll, és melyik szakasz (`SZAKASZOK`) kezdődik ott. */
  kapu: { s: number; mi: number } | null;
}
