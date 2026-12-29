/** Ennyi ideig lehet építeni, mp. */
export const HOSSZ = 45;
/** Egy lerakott csont vastagsága és félhossza. */
export const VASTAG = 0.52, FEL = 1.15;
/** Ennyi mp-ig esik, és ennyivel a torony teteje fölött lóg a daru. */
export const ESES = 0.36, LOG = 2.7;
/** Ekkora hibáig pontos, és ekkora hibáig marad fent. */
export const PONTOS = 0.24, FENT = 1.05;
/** Ennyire térhet ki a torony teteje, mielőtt ledől a felső három csont. */
export const DOL = 1.35;
/** Ennyi rovás után az egész torony összedől. Minden mellé ejtés egy rovás; egy lerakott csont egyet levesz, a pontos mindet. */
export const ROVAS = 3;
/** Két torony közepe közti távolság. */
export const KOZ = 5.3;
/** Mit hoz a daru: combcsont, gerinc, műfogsor, halszálka, és az aranycsont, amelyik pontosan ejtve kettőt ér. */
export const DARABOK = ['combcsont', 'gerinc', 'műfogsor', 'halszálka', 'aranycsont'] as const;
export const ARANY = 4;
/** Ötcsontonként egy vonal a falon, és hogy mi ilyen magas. */
export const MERCE = ['TACSKÓ', 'PORSZÍVÓ', 'NAGYI', 'ZSIRÁF', 'DINÓ', 'TORONYHÁZ', 'FELHŐ', 'HOLD'];

export interface Torony {
  /** A torony alja, és a csontok eltérése ettől, alulról felfelé. */
  x: number; csont: number[];
  /** Melyik emelet miből van (`DARABOK`), és mi lóg most a darun. */
  fajta: number[]; jon: number;
  /** A daru helye a torony aljához képest. */
  daru: number;
  /** Ami épp esik: hol, és mennyit tett meg az útból, 0-1. */
  esik: { x: number; k: number } | null;
  /** A billegés mostani kitérése a torony tetején. */
  billeg: number;
  /** Pontos ejtések sora most, és a leghosszabb. */
  sor: number; leghosszabb: number;
  /** Hányszor vétette el, illetve dőlt le: ebből tudja a kijelző, hogy most történt. */
  melle: number; ledolt: number;
  /** Rovások száma most, és hányszor dőlt össze miattuk az egész torony. */
  rovas: number; romba: number;
}
export interface CsontdaruState { kind: 'csontdaru'; t: number; vege: boolean; tornyok: (Torony | null)[] }
