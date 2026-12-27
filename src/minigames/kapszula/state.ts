export interface Point { x: number; z: number }
/** Sávonként ugyanott sodródó savfolt a tálca közepéhez képest. `r`: 0-1, amíg nő, még ártalmatlan. */
export interface Folt extends Point { r: number }
export interface KapszulaState {
  kind: 'kapszula';
  centers: Point[];
  /** Az arany minták. */
  targets: Point[];
  /** Mindenki tálcáján ugyanott, a tálca közepéhez képest. */
  sav: Folt[];
  /** Helyenként a mások által fröccsentett folt, a tálca közepéhez képest. `t`: mióta, mp. `null`: nincs. */
  froccs: (Point & { t: number } | null)[];
  /** A közös lila minta a tálca közepéhez képest, és mennyi ideje van még. */
  lila: (Point & { left: number }) | null;
  /** Ennyit ér a sorozata, 1-3, és hogy most szédül-e. */
  sor: number[];
  kaba: boolean[];
}
/** A folt sugara, és ennyi mp alatt ér földet a fröccsenés, illetve ennyi mp-ig marad ott. */
export const SAV = 0.8, ESIK = 0.9, MARAD = 5.5;
