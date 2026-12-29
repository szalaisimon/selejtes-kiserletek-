export interface Point { x: number; z: number }
/** Minden tálcán ugyanott sodródó savfolt a tálca közepéhez képest. `r`: 0-1, csak 1-nél árt. `fogy`: épp felszárad. */
export interface Folt extends Point { r: number; fogy: boolean }
export interface KapszulaState {
  kind: 'kapszula';
  centers: Point[];
  /** Az arany minták. */
  targets: Point[];
  /** Helyenként a mostani utáni arany, a tálca közepéhez képest: halványan már látszik, így lehet tervezni. */
  kov: Point[];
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
/** Eddig gurulhat a gömb közepe a tálca közepétől, és ennyire vannak egymástól a tálcák. */
export const FALX = 4.4, FALZ = 3.65, KOZX = 10.9, KOZZ = 9.4;
/** A folt sugara, és ennyi mp alatt ér földet a fröccsenés, illetve ennyi mp-ig marad ott. */
export const SAV = 0.7, ESIK = 0.9, MARAD = 5.5;
