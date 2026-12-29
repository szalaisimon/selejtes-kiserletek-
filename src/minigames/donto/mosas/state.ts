/**
 * NAGYMOSÁS: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * Az egész egy mondat: fuss a forgó dobban, és ugord át, ami a falán érkezik. Amit ledobsz, az körbeér, és téged is elkap.
 * Minden a dob falán él: a helyét egy szög adja (0 a dob alja, jobbra nő), és hogy mennyire van a faltól.
 */

/** A dob belső sugara, a figurák mérete a kijelzőn, és a derekuk magassága a talpuk fölött. */
export const R = 6.6, MERET = 1.22, DEREK = 1.08 * MERET, PALYA = R - DEREK;
/** Ugrás: ettől 0,74 mp-ig van a levegőben, a csúcsán bő két egység magasan. */
export const NEHEZ = 34, UGRAS = 12.6;
/** Ilyen gyorsan fut a falhoz képest, vízszintes talajon. */
export const FUT = 9.8;
/** A szappan és az 1-es zokni fél hossza a dob falán, és hogy milyen magasan kell átvinni fölöttük a talpat. */
export const SZAPPAN = { fel: 0.68, magas: 0.46 }, ZOKNI = { fel: 0.9, magas: 0.6 };
/** Ennyi fordulat után olvad el a szappan, és ennyi mp-ig száll, mielőtt a falra tapad: addig van idő észrevenni. */
export const KOR = 2.1, DOBAS = 0.7;
/** Ennyi szappan lehet bent egyszerre, és ennyi mp, míg terem egy új. Ha többen vannak, ritkábban, különben egy szappan sem érne körbe. */
export const tar = (elok: number, szakasz: number) => (elok > 4 || szakasz === 3 ? 4 : 3), tolt = (elok: number) => 2.6 + 1.1 * elok;
/** Ezen a szögön túl nem tartja meg a fal a futót, és innen már kapálózik. */
export const SZEL = 1.55, FELUL = 0.95;
/** Megcsúszás: ennyi idő alatt viszi föl a dob a hátán, idáig; ennyit lóg ott, mielőtt lezuhan; ennyi ideig lapos. */
export const CSUSZ = { ido: 0.72, teto: 2.2, log: 0.16, lapos: 0.4 };
/** Irányváltás: ennyi ideig kattog előre, fékez és áll. */
export const VALT = { jelez: 1.7, fek: 0.6, all: 0.4 };
/** A gyógyító tasak ilyen magasan lebeg a fal fölött: el kell ugrani érte. */
export const TASAK_H = 2.75;

/**
 * Mosólabda: nem utazik a dobbal, hanem ide-oda jár benne. Hol gurul, akkor át kell ugrani, hol nagyot pattan, akkor át lehet futni alatta.
 * `r`: a sugara a szabályban, `test`: a figura vastagsága, `lab` és `fej`: a figura alja és teteje a talpától. `lebeg`: ennyi ideig lóg fent, mielőtt leesik. `szel`: ezen a szögön túl visszafordul. `lapul`: földet érve ennyi ideig lapul, mielőtt elindul. `ures`: csak akkor pattan föl, ha ennyire senki sincs hozzá közel. `puk`: ennyire közel szétpukkasztja a szappant, és ennyire a zokni előtt fordul vissza. `ut`: ennyi helyet vár maga mellett, mielőtt elindul.
 */
export const LABDA = { r: 0.5, test: 0.2, lab: 0.35, fej: 1.95, g: 16, ugrik: 11.8, v: [4.4, 4.9, 5.4], lebeg: 0.9, szel: 1.15, lapul: 0.55, ures: 2.3, puk: 2.4, ut: 1.6, fogy: 0.4 };
/** `szappan`: rálépett. `zokni`: beleszaladt. `vitte`: nem futott, és a dob fölvitte. `labda`: eltalálta a mosólabda. */
export type Baj = '' | 'szappan' | 'zokni' | 'vitte' | 'labda';
/** `megy`: rendes forgás, `jelez`: kattog a gomb, `fek`: lassul, `all`: áll, és utána visszafelé indul. */
export type Mod = 'megy' | 'jelez' | 'fek' | 'all';
/** Ami a dob falán utazik. `k`: ennyi mp múlva ér földet, utána 0. `el`: mennyi van még belőle, 1-0. `by`: ki dobta, -1 a gép. */
export interface Targy { id: number; th: number; k: number; el: number; by: number }
export interface Zokni extends Targy { /** Mérete. */ m: number }
/** A mosólabda közepe a dob közepétől, és a sebessége. `k`: ennyi mp múlva esik le, `g`: ennyi ideig gurul még, 0: a levegőben van. `el`: 1-0, a végén szétpukkan. `n`: hányadszor váltott mozgást. */
export interface Labda { x: number; y: number; vx: number; vy: number; k: number; g: number; el: number; n: number }

export interface MosasState {
  szakasz: 1 | 2 | 3;
  mod: Mod;
  /** Ennyi van hátra az ütemből, `megy` alatt 0. */
  k: number;
  /** A dob elfordulása és szögsebessége, és hogy merre forog (álltában: merre fog). */
  fi: number; w: number; ir: -1 | 1;
  szappan: Targy[];
  zokni: Zokni | null;
  tasak: Targy | null;
  labda: Labda | null;
  /** Helyenként: utolsó baj, mióta (mp), hol tart benne (0: túl van rajta, 1: csúszik, 2: zuhan, 3: lapos), kinek a szappana volt (-1 a gépé), mennyire van kész az új szappana (0-1). */
  baj: Baj[]; ota: number[]; fazis: number[]; kie: number[]; tolt: number[];
}

/** A dob melyik szögénél van egy pont. */
export const szog = (x: number, y: number) => Math.atan2(x, -y);
/** Szögkülönbség -PI és PI között. */
export const kul = (a: number, b: number) => { const d = (a - b) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
/** Mennyire gyorsan fut ezen a szögön abba az irányba: a lejtőn fölfelé lassabban, lefelé kicsit gyorsabban. A dob oldalán már nem jut följebb. */
export const lejto = (th: number, irany: number) => { const s = Math.sin(th) * irany; return s > 0 ? (1 - 0.6 * s) * Math.min(1, Math.max(0, (1 - s) / 0.13)) : 1 - 0.3 * s; };
/** Ennyi hely jut egy futónak a dob ívén, és ekkora a figurája: ha sokan vannak, kisebb, hogy ne takarják egymást. */
export const koz = (elok: number) => (elok > 4 ? 1.65 : 1.9), alak = (elok: number) => (elok > 5 ? 0.84 : elok > 4 ? 0.9 : 1);
