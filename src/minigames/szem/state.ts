/** `ures`: nem játszik, `all`: talpon, `ugrik`: a levegőben, `erkezik`: épp földet ért, nem ugorhat, `szedul`: a levegőt fejelte, kivár, `nyel`: lenyelte, `ki`: kidőlt. */
export type Pose = 'ures' | 'all' | 'ugrik' | 'erkezik' | 'szedul' | 'nyel' | 'ki';
/** `var`: nincs a színen, `cso`: kikukucskál a csőből, és már nézi, kihez megy, `repul`: úton van, `nyel`: valaki szájába gurul, `el`: a végén kirepül a képből. */
export type EyePhase = 'var' | 'cso' | 'repul' | 'nyel' | 'el';

/** Milyen szem: sima, álmos (lassabban száll), ideges (gyorsabban), vagy gyógyszem: aki ezt fejeli, kiköp egyet a hasából. */
export const SIMA = 0, ALMOS = 1, IDEGES = 2, GYOGY = 3;
export interface Eye {
  phase: EyePhase; fajta: number;
  /** A szakaszból eltelt mp. */
  t: number;
  /** Aki továbbította (-1: a cső, -2: a levegőben fordult meg) és akihez megy. */
  from: number; to: number;
  /** Csel: félúton meggondolja magát, és ehhez megy tovább. Már előtte őrá sandít. -1: nem cselez. */
  csel: number;
  /** Ennyi mp alatt ér az álló célpont fejéhez. */
  len: number;
  x0: number; y0: number; x1: number;
  /** Ennyivel emelkedik az ív a két végpontot összekötő egyenes fölé. */
  rise: number;
  /** Mennyire a csúcson fejelték: 0 magas, lassú ív, 1 lapos bomba. */
  q: number;
}
export interface SzemState {
  kind: 'szem';
  /** Mp a kihirdetés óta, -1, amíg megy a játék. */
  end: number;
  /** Akik nyertek. Üres, amíg megy a játék. */
  win: number[];
  eyes: Eye[];
  pose: Pose[];
  /** Lenyelt szemek. */
  eaten: number[];
}

export const RADIUS = 0.95;
/** Ennyi szemtől dől ki az ember. */
export const FULL = 3;
/** A figurák fejtetője. A feltekintő szemek, kezek és csontok fölött is épp hozzájuk ér a szem. */
export const TOPS = [2.15, 2.25, 2.5, 2.15, 2.35, 2.25];
/** Itt a szem közepe, amikor egy álló ember fejéhez ér. */
export const restY = (slot: number) => TOPS[slot] + RADIUS;
/** Innen kukucskál ki a csőből. */
export const PIPE_Y = 5.75;

/** Hol a szem `t`-kor? A szerver és a kijelző ugyanezt számolja. A fejen megáll. */
export function eyeAt(e: Pick<Eye, 'x0' | 'y0' | 'x1' | 'rise' | 'len' | 'to'>, t: number): { x: number; y: number } {
  const k = Math.max(0, Math.min(1, t / e.len));
  return { x: e.x0 + (e.x1 - e.x0) * k, y: e.y0 + (restY(e.to) - e.y0) * k + 4 * e.rise * k * (1 - k) };
}
