/** A szalag középvonala egy stadion: két egyenes (fél hosszuk `FEL_X`, a játék x tengelye mentén), két félkör (`SUGAR`). */
export const FEL_X = 2.7, SUGAR = 2.9, SZALAG_Y = 0.6, SZALAG_SZEL = 1.9;
export const HOSSZ = 2 * Math.PI * SUGAR + 4 * FEL_X;
/** A kamera elfordulása fokban (`Shot.yaw`). */
export const YAW = 30;

/** A szalag egy pontja `s` egységre a kezdőponttól, és kifelé mutató iránya. A kezdőpont a hátsó egyenes közepe, a kör az óramutató járása szerint megy (felülről). */
export function pont(s: number): { x: number; z: number; nx: number; nz: number } {
  let d = ((s % HOSSZ) + HOSSZ) % HOSSZ;
  const iv = Math.PI * SUGAR;
  if (d < FEL_X) return { x: d, z: -SUGAR, nx: 0, nz: -1 };
  d -= FEL_X;
  if (d < iv) { const a = d / SUGAR; return { x: FEL_X + SUGAR * Math.sin(a), z: -SUGAR * Math.cos(a), nx: Math.sin(a), nz: -Math.cos(a) }; }
  d -= iv;
  if (d < 2 * FEL_X) return { x: FEL_X - d, z: SUGAR, nx: 0, nz: 1 };
  d -= 2 * FEL_X;
  if (d < iv) { const a = d / SUGAR; return { x: -FEL_X - SUGAR * Math.sin(a), z: SUGAR * Math.cos(a), nx: -Math.sin(a), nz: Math.cos(a) }; }
  d -= iv;
  return { x: -FEL_X + d, z: -SUGAR, nx: 0, nz: -1 };
}
/** A `k`-adik állomás helye a szalag mentén, ha `n` állomás van. Egyenlő távra vannak egymástól. */
export const allomas = (k: number, n: number) => (k + (n % 2 ? 0 : 0.5)) * HOSSZ / n;
/** Ilyen messze ül a figura a szalag közepétől. */
export const ULES = 3.35, SZEK_Y = 0.5;

/** Ami a szalagon jöhet. A szem és az egér sosem kell senkinek, a többi étel. */
export const TARGYAK = ['sajt', 'paradicsom', 'salata', 'tojas', 'szalonna', 'hal', 'gomba', 'szem', 'eger', 'fank', 'avokado', 'polipkar', 'zokni', 'kolbasz'] as const;
export const SZEM = 7, EGER = 8;
export const ETELEK = TARGYAK.map((_, i) => i).filter((i) => i !== SZEM && i !== EGER);
/** Menetenként ennyi étel van az étlapon, a két menet étlapja legalább félig más. */
export const ETLAP = 7;
/** Ennyi rétegből áll egy recept. */
export const RETEG = 5;

export interface FutoszalagState {
  kind: 'futoszalag';
  /** `be`: középről a szalagra pottyannak a tárgyak, `fut`: körbeér a szalag, `ki`: a maradék visszaugrik, `bir`: a professzor bírál, `vege`. */
  phase: 'be' | 'fut' | 'ki' | 'bir' | 'vege';
  /** A szakasz óta eltelt idő. */ t: number;
  menet: number;
  /** Ennyit haladt a szalag ebben a sorozatban, előjellel, és milyen gyorsan megy. */
  ut: number; v: number; /** Merre megy ebben a sorozatban: 1 vagy -1. */ ir: number;
  /** A tárgyak a szalagon, egyenlő távra egymástól: a `TARGYAK` sorszáma, -1: üres. A `k`-adik helye: (k + 0.5) / darab * HOSSZ + eltolás + ut. */
  targy: number[];
  n: number;
  /** Helyenként: melyik állomáson ül (-1: nem játszik). */ all: number[];
  /** Mi hiányzik még a szendvicséből. */ kell: number[][];
  /** A szendvicse alulról felfelé. */ reteg: number[][];
  /** Ennyi mp-ig nem nyúlhat. */ var: number[];
  /** Hányadikként lett kész ebben a menetben, 0: még nem. */ kesz: number[];
  /** Aki kész, ezt ette le utoljára a szalagról, -1: semmit. */ falat: number[];
  /** Az utolsó lecsapás óta eltelt idő. */ csap: number[];
  /** A bírálatkor: kié a legjobb és a legrosszabb szendvics, vagy -1. */ jo: number; rossz: number;
}
/** A `k`-adik tárgy helye a szalag mentén. A sorozat elején minden állomás pontosan két tárgy között van. */
export const targyS = (k: number, n: number, ut: number) => allomas(0, n) + (k + 0.5) * HOSSZ / (2 * n) + ut;
