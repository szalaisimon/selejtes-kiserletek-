export interface KabelState {
  kind: 'kabel';
  heat: number;
  side: number[];
  offset: number;
  tension: number;
  remaining: number;
  winner: number | null;
  /** Két menet között mindenki átáll az új csapatába: hol tart, 0-1. `null`: most nem. */
  swap: number | null;
}
