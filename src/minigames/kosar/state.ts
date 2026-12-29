/** `ugrik`: a levegőben van a másik kosár felé. `zuhan`: a leszakadt kosárral a vízbe esett. */
export type Where = 'ures' | 'bal' | 'jobb' | 'ugrik' | 'zuhan';

/** Egy súly egy főnek számít. `h`: ennyivel van a helye fölött, 0: leért. Egy oldalon a később jövő a korábbi tetejére kerül. */
/** `lufi`: nem súly, hanem hőlégballon: ennyivel könnyebb lesz tőle a kosár. */
export interface Weight { side: 0 | 1; h: number; lufi: boolean }

export interface KosarState {
  kind: 'kosar';
  /** `be`: a kosarak a helyükre emelkednek, `valt`: titkos választás, `recseg`: mindenki egyszerre ugrik, aztán recseg a nehezebbik, `zuhan`: leszakadt. */
  phase: 'be' | 'valt' | 'recseg' | 'zuhan';
  /** A szakaszból eltelt mp. */
  t: number;
  /** A mérleg állása: -1 a bal, 1 a jobb kosár van lent. */
  tilt: number;
  /** A bal és a jobb kosár aljának magassága. */
  y: [number, number];
  /** Melyik kosár szakadt le. A visszaemelés alatt is igaz marad. */
  down: [boolean, boolean];
  /** Hány főt nyom most a két kosár: ez áll a kijelzőjükön. */
  suly: [number, number];
  where: Where[];
  /** Helyenként `1`: már választott. Hogy mit, azt csak a saját telefonja mutatja. */
  kesz: string;
  /** A mérlegre tett súlyok. */
  weights: Weight[];
}

/** A két kosár közepe x = -SIDE és SIDE. Kiegyensúlyozva az aljuk 0 magasan van. */
export const SIDE = 4.75;
/** Teljes kilengésnél ennyivel van lejjebb, illetve feljebb egy kosár. */
export const SWING = 1.2;
/** A víz felszíne. */
export const GOO = -2.85;
/** A `recseg` ennyi mp-énél pattan el a nehezebb kosár első és második szála. A harmadik a szakadás. */
export const POPS = [1.05, 1.5];
/** Ennyi mp-ig lebegnek a semmiben, mielőtt zuhanni kezdenek. */
export const HOVER = 0.6;
/** Ennyi súly lehet egyszerre a mérlegen. */
export const MAX_WEIGHTS = 4;
/** Öt főtől a kosárban a hátsó sor ilyen magas lépcsőn áll, hogy a fejek kilátszódjanak. */
export const BACK_ROW = 0.98;
