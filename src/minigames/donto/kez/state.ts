import { clamp01, smooth } from '../../kozos.ts';

/**
 * A Páciens keze: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * A Páciens ágyában vagyunk, a hasán, a takaróján. Elcsentük a cukorkáját, és a hatalmas keze félálomban csapkod utána.
 */

/** Az ágy fele hossza (x) és fele mélysége (z). A Páciens feje hátul van (-z), a keze onnan nyúl előre. */
export const FEL_X = 8, FEL_Z = 4.4;
/** Itt válik le az ágy egyik szárnya: ennyi marad a túloldalon a közepétől. */
export const HASAD = 2;
/** A lecsapó tenyér ellipszise: fele szélesség, fele hossz. A kirajzolt kéz és az árnyéka ugyanekkora. */
export const TENYER = { x: 1.95, z: 2.5 };
/** A markoló kéz, a bedobott játékos, a tű és a bomba hatósugara. */
export const MAROK_R = 1.7, HUPPAN_R = 1.9, TU_R = 1.35, BOMBA_R = 0.5, ROBBAN = 2.6, SODOR = 3.9;
/** Taps: ennyire széles sávot fog be. Söprés: ennyire széles és ilyen magas a laposan csúszó tenyér. */
export const TAPS_Z = 1.9, SOPOR_X = 1.6, SOPOR_Y = 0.8;
/** Nekilendül: így a korlátnál állónak is van ideje ugrani. */
export const soporV = (k: number) => 5 + 7.5 * clamp01(k / 0.5);
/** Ennyi mp alatt telik meg a csík, ha végig nála a cukorka. */
export const TELIK = 4.4;
/** A kéz mozdulatainak hossza, mp. A `zar` alatt már nem követi a cukorkát: ennyi idő van hozzávágni valakihez. */
export const IDO = {
  emel: 1.15, zar: 0.5, lent: 0.5, vissza: 0.55, csel: 1.65, nyul: 1.4, fog: 0.5, ures: 0.45, tart: 1.9, hajit: 0.35, repul: 1,
  csip: 0.6, pocok: 0.75, soprok: 1.8, tapsk: 1.7, taps: 0.2, faj: 2.8,
};
/** Előjelzés, mp: a tű ennyit céloz (az utolsó `tuZar` alatt már áll), a bomba ennyit zuhan, a bárdok ennyivel előbb ereszkednek be. */
export const JELZES = { tu: 2.1, tuZar: 0.5, bomba: 1.2, bard: 1.7 };
export const ZSINOR = 2.6;
/** A bárdok: a rúd magassága, a nyél hossza, kilengés, periódus, a menetük hossza, és mennyire ér egy él. */
export const BARD = { y: 7.6, hossz: 7.3, ki: 0.78, per: 2.5, ido: 5.4, fel: 0.95, z: 0.42, elol: 5, hatul: 0.3 };
/** Hajrá: a rengés gyűrűje ilyen gyorsan fut szét. */
export const RENGES_V = 8.5;
/** A leesettek ennyi ideig ülnek az ágytálban. */
export const TALBAN = 1.35;
/** Az ágytál helye: mindig a szakadék szélénél vár. */
export const talX = (szakasz: number, ol: number) => ol * (szakasz > 3 ? 1.9 : 6.4);
/** A kiesettek helye az éjjeliszekrényeken. Ha az ágy egyik fele lecsúszott, mind a megmaradt oldalra ülnek át. */
export const NEZO = { x: 10.35, y: 0.55, z: [-2.6, 0, 2.6] };
export const nezoHely = (i: number, ol = 0) => (ol ? { x: -ol * NEZO.x + (i % 2 ? 0.45 : -0.45), z: (i - 2.5) * 1.3 } : { x: i % 2 ? NEZO.x : -NEZO.x, z: NEZO.z[i >> 1] });

/**
 * `alszik` a takaró alatt, `les` mutat rá, `emel` ütésre emel, `csel` csak úgy tesz, `csap` lecsap (közben `zar`), `lent` ott fekszik, `vissza`,
 * `nyul` markolásra készül, `fog` lenyúl, `ures` semmit sem fogott, `tart` magasra emelt valakit, `hajit` eldobja, `csip` fölveszi az elhagyott cukorkát, `pocok` valakihez pöcköli,
 * `soprok` és `sopor` a söprés, `tapsk` és `taps` a taps, `faj` megégette a bomba, `oke` a végén a győztesnek mutatja.
 */
export type KezMod = 'alszik' | 'les' | 'emel' | 'csel' | 'csap' | 'lent' | 'vissza' | 'nyul' | 'fog' | 'ures' | 'tart' | 'hajit' | 'csip' | 'pocok' | 'soprok' | 'sopor' | 'tapsk' | 'taps' | 'faj' | 'oke';
/** Egy kéz. `x y z`: a tenyere közepe, `tx tz`: ahová céloz, `k`: a mozdulat kezdete óta eltelt idő, `a`: akit fog (-1: senkit), söprésnél az irány. */
export interface Keze { m: KezMod; k: number; x: number; y: number; z: number; tx: number; tz: number; a: number }
/** Mi történt vele utoljára: ettől függ, hogyan játssza el. */
export type Baj = '' | 'lapos' | 'taps' | 'marok' | 'huppan' | 'sodor' | 'lufi' | 'korom' | 'bard' | 'tal' | 'parna' | 'huh' | 'renges' | 'tele';
/** `h`: kinél van, -1: a földön vagy a levegőben, -2: a kéz ujjai közt. */
export interface Cukor { id: number; x: number; y: number; z: number; h: number }
export interface Bomba { id: number; x: number; y: number; z: number; /** Robbanásig, mp. */ k: number }
export interface Tu { id: number; x: number; z: number; /** Szúrásig, utána negatív. */ k: number }
export interface Parna { id: number; x: number; y: number; z: number; by: number }

export interface KezState {
  /** 1: egy kéz, 2: gyűrött takaró és bárdok, 3: két kéz, az ágy egyik fele lecsúszik, 4: hajrá, a közepe is lecsúszik, és a tele csík gyógyulás helyett rengést küld. */
  szakasz: 1 | 2 | 3 | 4;
  /** Ennyi mp múlva alakul át; 0, ha még messze van. */
  valt: number;
  /** Melyik szárny esik vagy esett le: -1 bal, 1 jobb, 0: még nem tudni. */
  ol: -1 | 0 | 1;
  kezek: Keze[]; cukor: Cukor[];
  /** Helyenként a csík, 0-1. */
  csik: number[];
  bomba: Bomba[]; tu: Tu[]; parna: Parna[];
  /** A bárdos rúd menetideje, az előjelzés alatt negatív. */
  bard: number | null;
  renges: { x: number; z: number; r: number; by: number } | null;
  /** Helyenként az utolsó baj, és hogy hány mp-e történt. */
  baj: Baj[]; ota: number[];
}

/** Az ágy megmaradt része: [bal széle, jobb széle]. A 3. szakaszig az egész. */
export const szelek = (szakasz: number, ol: number): [number, number] => (szakasz < 3 || !ol ? [-FEL_X, FEL_X] : szakasz > 3 ? (ol > 0 ? [-FEL_X, -HASAD] : [HASAD, FEL_X]) : ol > 0 ? [-FEL_X, HASAD] : [-HASAD, FEL_X]);
export const kozepe = (szakasz: number, ol: number) => { const [a, b] = szelek(szakasz, ol); return (a + b) / 2; };

/** Hol jár a rúd: elölről a közepéig pásztáz, és vissza. */
export const bardZ = (k: number) => BARD.elol - (BARD.elol - BARD.hatul) * Math.sin(Math.PI * clamp01(k / BARD.ido)) ** 1.2;
/** Az n. bárd (0, 1): a felfüggesztése, a szöge és az éle. Egymáshoz képest késve lengenek. */
export function bardHely(n: number, k: number, kozep: number, arany = 1): { fx: number; szog: number; x: number; y: number } {
  const lenduletben = smooth((k + JELZES.bard * 0.55) / 0.8), a = BARD.ki * Math.sin(2 * Math.PI * (k / BARD.per) + Math.PI / 2 + n * (arany < 1 ? 0.26 : 0.75)) * (0.35 + 0.65 * lenduletben);
  const fx = kozep + (n ? 1 : -1) * 3.9 * arany;
  return { fx, szog: a, x: fx + BARD.hossz * Math.sin(a), y: BARD.y - BARD.hossz * Math.cos(a) };
}
export const inEllipszis = (dx: number, dz: number, tobb = 0) => (dx / (TENYER.x + tobb)) ** 2 + (dz / (TENYER.z + tobb)) ** 2 <= 1;
