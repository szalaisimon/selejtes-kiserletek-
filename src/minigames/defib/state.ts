/** Ennyi dobbanás hallatszik, és ugyanennyi van a csendben. */
export const UTEM = 8;
/** Helyenként merre fekszik az ágy a szívtől, fokban: 0 jobbra, 90 a kép teteje felé. A négy átlós az első négyé. (art/labor/defib.py, `IRANY`, `AGY`) */
export const IRANY = [120, 60, -120, -60, 180, 0] as const;
/** Az ágy lapjának magassága, a hanyatt fekvő figura közepének távolsága a szívtől, ettől a talpáé, és a háta vastagsága. */
export const AGY = { y: 1, kozep: 4.2, talp: 1.15, hat: 0.62 };
/** A monitorok közepe (x, z), a lapjuk magassága és mérete. (art/labor/defib.py, `MON`) */
export const MONITOR = { at: [[-5.95, -3.8], [5.95, -3.8], [-5.95, 3.8], [5.95, 3.8], [-8.15, 0], [8.15, 0]], y: 1.15, w: 3.3, h: 1.9 } as const;

/** Egy menet kiértékelve, mp-ben a csend első üteméhez képest. */
export interface Ekg {
  /** A csend nyolc üteme. */ u: number[];
  /** Helyenként a nyomások, a saját eltérésükkel már kiigazítva. */ ny: number[][];
  /** Helyenként és ütemenként a pont, 0-3. Üres, ha nem játszik. */ p: number[][];
}
export interface DefibState {
  kind: 'defib';
  /** `be`: indul a szív, `hall`: hallható dobbanások, `csend`: fejben, `ertek`: kirajzolódik az EKG, `vege`: kész. */
  phase: 'be' | 'hall' | 'csend' | 'ertek' | 'vege';
  /** Mióta tart a szakasz, mp. */ t: number;
  /** Hányadik menet, 0-tól. */ n: number;
  /** Eddig ennyi dobbanás hallatszott ebben a menetben. */ db: number;
  ekg: Ekg | null;
}
