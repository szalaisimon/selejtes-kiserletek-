/** `alatt`: a prés alatt áll, `kint`: kiugrott, `lapos`: rajtamaradt. */
export type Where = 'ures' | 'alatt' | 'kint' | 'lapos';

/** A prés kedve: menetenként más, és a szeméről is látszik. A csapás ideje nem függ tőle, csak az, hogyan ijesztget addig. */
export const KEDVEK = [
  /** `le`: ennyit ereszkedik egyszerre, `len`: ennyi mp alatt, `var`: ennyit vár utána, `zuhan` és `vissza`: ilyen eséllyel ejti meg, illetve húzódik vissza. */
  { nev: 'ÁLMOS PRÉS', le: [0.4, 0.95], len: [0.8, 1.4], var: [0.35, 0.9], zuhan: 0, vissza: 0.08 },
  { nev: 'IDEGES PRÉS', le: [0.3, 0.8], len: [0.2, 0.4], var: [0.08, 0.35], zuhan: 0.3, vissza: 0.3 },
  { nev: 'ALATTOMOS PRÉS', le: [0.8, 1.6], len: [0.5, 1], var: [0.2, 0.6], zuhan: 0.3, vissza: 0.5 },
  { nev: 'MOHÓ PRÉS', le: [2.4, 3.6], len: [0.35, 0.6], var: [0.3, 0.7], zuhan: 0.35, vissza: 0.25 },
  { nev: 'LIFTEZŐ PRÉS', le: [1.2, 2.2], len: [0.6, 0.9], var: [0.02, 0.1], zuhan: 0.12, vissza: 0.9 },
] as { nev: string; le: [number, number]; len: [number, number]; var: [number, number]; zuhan: number; vissza: number }[];
export interface PresState {
  kind: 'pres';
  /** A `KEDVEK` sorszáma. */
  /** -1: elfajult, a mutáció sávja mondja a nevét. */
  kedv: number;
  /** `be`: beállnak, `ereszkedik`: bármikor lecsaphat, `lent`: lecsapott, `fel`: felemelkedik, látszik, ki lapult ki. */
  phase: 'be' | 'ereszkedik' | 'lent' | 'fel';
  /** A szakaszból eltelt mp. */
  t: number;
  /** A préslap alja és a padló távolsága. */
  height: number;
  where: Where[];
  /** Hajszálon múlt: kiugrott, de a lap még odacsípte. A csapás után derül ki. */
  close: boolean[];
}

export const TOP = 7.2;
/** Ennél lejjebb nem fenyeget: a fejek fölött megáll. */
export const LOWEST = 3.3;
/** Ide ugranak ki, a kamera felé. */
export const SAFE_Z = 5.2;
