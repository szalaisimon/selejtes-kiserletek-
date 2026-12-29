export interface KabelState {
  kind: 'kabel';
  heat: number;
  side: number[];
  offset: number;
  tension: number;
  /** Épp túltöltés van: minden húzás kettőt ér. */
  tul: boolean;
  /** Milyen lé fortyog a medencében: 0 zöld sav, 1 lila szörp, 2 forró láva. */
  le: number;
  remaining: number;
  winner: number | null;
  /** Két menet között mindenki átáll az új csapatába: hol tart, 0-1. `null`: most nem. */
  swap: number | null;
}
