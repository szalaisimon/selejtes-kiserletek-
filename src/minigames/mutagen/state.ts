export const COLS = 64, ROWS = 32, CELLS = COLS * ROWS, TILE = 0.375;
export interface MutagenState {
  kind: 'mutagen';
  /** Karakterenként két cella, 0 a szabad terület, 1–6 a tulajdonos. */
  paint: string;
  counts: number[];
  remaining: number;
  result: number;
  /** A padlón lévő ajándék. `fajta`: 0 óriásecset, 1 festékbomba. `t`: mióta, `left`: meddig van még ott. */
  bomba: { x: number; z: number; fajta: number; t: number; left: number } | null;
  /** Kinél van most az óriásecset. */
  nagy: boolean[];
}

export function owner(paint: string, index: number) {
  return ((paint.charCodeAt(index >> 1) - 48) >> ((index & 1) * 3)) & 7;
}

/** Két tizedesnél már egyetlen cellányi különbség is látszik. */
export function percent(count: number) {
  return (count * 100 / CELLS).toFixed(2).replace('.', ',') + '%';
}
