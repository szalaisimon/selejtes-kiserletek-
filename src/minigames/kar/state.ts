/** A keverő programjai: menetenként más. `tart`: ennyiszer hosszabb ideig jár egy tempóban, `all`: megállás után ennyi mp-cel jöhet a következő, ekkora eséllyel, `vissza`: ilyen eséllyel fordul meg, `kulonbseg`: ennyivel tér el egymástól a gyors és a lassú. */
export const PROGRAMOK = [
  { nev: 'ALAPKEVERÉS', tart: 1, all: 9, esely: 0.6, vissza: 0.65, kulonbseg: 1 },
  { nev: 'HABVERÉS', tart: 0.45, all: 12, esely: 0.5, vissza: 0.65, kulonbseg: 1.2 },
  { nev: 'CIKCAKK', tart: 0.7, all: 4.5, esely: 0.95, vissza: 1, kulonbseg: 0.85 },
  { nev: 'LASSÚ TŰZ', tart: 1.5, all: 7, esely: 0.4, vissza: 0.4, kulonbseg: 0.55 },
] as const;
export interface KarState {
  /** A `PROGRAMOK` sorszáma, -1: elfajult. */ program: number;
  kind: 'kar'; phase: 'indul' | 'megy' | 'vege'; t: number;
  /** A kar állása, radián, és a sebessége, radián/mp. Negatív: visszafelé forog. */
  angle: number; speed: number;
  /** Ide tart a fordulatszám. A váltás előtt már ezt mutatja a gomb, hogy számítani lehessen rá. */
  want: number;
  /** Megállás nélkül gyorsul a menet végéig. */
  rush: boolean;
  /** Kiesettek, akik már kérték a fordulást, illetve épp most lódítottak a karon. */
  votes: number[];
}
/** A kirenderelt gép ennyiszeres nagyításban látszik: a tányér és a kar is ekkora, a figurák nem. */
export const SCALE = 1.32;
/** A tányér sugara, és az asztal szintje alatta. */
export const RADIUS = 6.2 * SCALE, TABLE_Y = -2.05 * SCALE;
/** A legnagyobb tempó, a kijelző sávja ennél van tele. */
export const TOP = 6.4;
