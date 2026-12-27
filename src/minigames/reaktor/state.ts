/** `var`: még nem nyomta le, `tart`: rajta van, `elengedte`: időben kiszállt, `utolso`: ő szállt ki utoljára, `kimaradt`: elkésett, `robbant`: nem engedte el. */
export type Pedal = 'ures' | 'var' | 'tart' | 'elengedte' | 'utolso' | 'kimaradt' | 'robbant';

/** A reaktor állapota a kijelzőnek. A robbanás titkos időpontja szándékosan nincs benne. */
export interface ReaktorState {
  kind: 'reaktor';
  phase: 'keszul' | 'tolt' | 'vege';
  /** A szakaszból eltelt idő mp-ben. */
  t: number;
  /** Hely szerint indexelt. */
  pedals: Pedal[];
  /** Mennyire dühös a lombik, 0-1. Véletlenszerűen hullámzik és rohamokat kap, a robbanás idejéről semmit sem árul el. */
  duh: number;
}

/** A leghosszabb lehetséges töltődés (mp). */
export const LONGEST = 8;
/** Ennyi pontot ér, ha `t` mp után engedi el. */
export const worth = (t: number) => Math.max(1, Math.floor(t + 1e-6));
/** A pedálok sora a reaktor előtt. */
export const ROW = { gap: 3.1, z: 3.4 };
