import { smooth } from '../kozos.ts';

/** `ready`: a második és a harmadik futam előtt mindenki a rajton várja a 3-2-1-et. */
export type Signal = 'ready' | 'green' | 'amber' | 'red' | 'finish';
/** A lámpa hangulatai: mennyi ideig zöld, sárga és piros. Az első futam mindig sima, utána kettő jön a többiből. A `valt` felváltva rövid és hosszú zöldet ad. */
export const PROGRAMOK = [
  { nev: 'SIMA', zold: [1.35, 2.3], sarga: 0.9, piros: [1, 1.85] },
  { nev: 'KAPKODÓS', zold: [0.7, 1.25], sarga: 0.75, piros: [0.7, 1.1] },
  { nev: 'ÁLMOS', zold: [2.5, 3.6], sarga: 1.15, piros: [1.6, 2.7] },
  { nev: 'DADOGÓS', zold: [0.55, 0.8], sarga: 0.8, piros: [0.8, 1.3], valt: [2.2, 3] },
] as { nev: string; zold: [number, number]; sarga: number; piros: [number, number]; valt?: [number, number] }[];
export interface SzkennerState {
  kind: 'szkenner';
  signal: Signal;
  heat: number;
  /** A mostani futam lámpája, `finish` közben már a következőé. */
  program: number;
  out: boolean[];
}

/** Két futam közt a kijelzőn visszafutnak a rajthoz, így nem ott teremnek. A `finish` 1,8 mp: ennyi ünneplés után indulnak, és ennyi ideig futnak. */
const UNNEP = 0.7, VISSZA = 1;
/** Itt áll a rajt. */
export const RAJT = -10;
export function rajthoz() {
  let ota = 0;
  return (s: SzkennerState, dt: number): number => { ota = s.signal === 'finish' && s.heat < 3 ? ota + dt : 0; return smooth((ota - UNNEP) / VISSZA); };
}
