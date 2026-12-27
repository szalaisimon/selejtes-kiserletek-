export interface KarState {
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
/** A legnagyobb tempó, a kijelző sávja ennél van tele. */
export const TOP = 6.4;
