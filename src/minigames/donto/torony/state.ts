/**
 * SAVTORONY: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * Oldalnézet: x a képen vízszintes, y fölfelé nő, a z nem számít. A küzdőtér egy helyben áll: három szint, köztük bőven van hely pattogni. Csak a sav emelkedik.
 */

/** A küzdőtér fele szélessége: itt van a két rugós oszlop. Ennyivel van egymás fölött két szint: egy pattanás 3,7 egység, egy figura 1,8 magas. */
export const FEL = 8, EMELET = 3;
/** Eddig látszik a kép teteje, és e fölé a talpa senkinek sem mehet: aki siet, az itt várja be a többit. */
export const TETO = 10, PLAFON = 8;
/** Az esés gyorsulása, és hogy mekkora sebességgel dobja föl a polc, egy másik feje, egy telibe talált ZUHANÁS, a rugó és a gejzír. */
export const G = 27, UGRAS = { polc: 14.1, fej: 17, talalat: 19, rugo: 21.5, gejzir: 20 };
/** A legnagyobb vízszintes sebesség, és hogy milyen gyorsan veszi föl (1/mp). */
export const TEMPO = 8.6, FORDUL = 11;
/** Pattanáskor ennyi ideig nyomódik össze a polcon. */
export const TALP = 0.07;
/** ZUHANÁS: ennyi ideig áll meg előtte a levegőben, ilyen gyorsan csap le, és ennyire oldalról talál még bele valakibe. */
export const CSAP = { elo: 0.14, v: 27, x: 1.35, /** A megállás alatt ekkora távolságból fordul rá magától az alatta lévőre. */ cel: 1.7 };
/** Fejre pattanás: ennyire oldalról számít, és ennyi ideig nem érheti ugyanaz újra azt, akire ráestek. */
export const FEJ = { x: 1.05, szunet: 1.3 };
/** Akit elér a sav: ennyi ideig integet a csontváz, aztán a gejzír azonnal kilövi. */
export const CSONT = 0.45;
/** A repedő polc az első pattanás után ennyivel törik le. */
export const REPED = 0.22;
/** A rugó ennyi ideig ugrik elő. A kész rugó `k` értéke `RUGO.kesz`, kilövés után 0-tól lefelé számol. */
export const RUGO = { r: 0.95, jelzes: 2.1, kesz: 1.8, vissza: 0.7 };
/** A súly ennyi ideig lóg fent, mielőtt leszakad, és ilyen gyorsan esik. */
export const SULY = { jelzes: 1.3, v: 15, r: 0.85 };
/** Savágyú a két szélső oszlopon: `jelzes` mp-ig töltődik egy magasságban, aztán vízszintesen átlövi a pályát. */
export const AGYU = { jelzes: 1.35, v: 9.5, r: 0.5, /** A lövedék ennyivel jár a szint fölött, amelyiket célozza. */ fel: 0.95 };
/** A küzdőtér polcai: szélesség, hely, fajta. Egymás fölé két széles polc sosem kerül. A 2. szakaszban `w2` marad belőlük, `jar`: ennyit jár ide-oda. */
export const PALYA: readonly { x: number; y: number; w: number; w2: number; f: 0 | 1; jar?: number }[] = [
  { x: -4.75, y: 0, w: 5.8, w2: 4.2, f: 0 }, { x: 4.75, y: 0, w: 5.8, w2: 4.2, f: 0 },
  { x: 0, y: EMELET, w: 4.6, w2: 3.8, f: 0, jar: 2 },
  { x: -6.8, y: EMELET, w: 2, w2: 2, f: 1 }, { x: 6.8, y: EMELET, w: 2, w2: 2, f: 1 },
  { x: -4.4, y: EMELET * 2, w: 3, w2: 2.6, f: 0 }, { x: 4.4, y: EMELET * 2, w: 3, w2: 2.6, f: 0 },
];
/** Ennyi idővel előbb látszik a szakaszváltás. */
export const VALT = 3;
/** A kiesettek felhője. */
export const FELHO = { x: 9, koz: 1.05, y: 7.7 };
/** Az alapméret: az 5-6 fős figurák ennél kisebbek. */
export const ALAPMERET = 0.84;

/** 0: szilárd, 1: repedős, 2: a torony csúcsa, 3: szilárd, de egy ZUHANÁS már megrepesztette. */
export type PolcFajta = 0 | 1 | 2 | 3;
/** `k`: 0 ép; pozitív: ennyi mp múlva szakad le; negatív: ennyi ideje zuhan. */
export interface Polc { id: number; x: number; y: number; w: number; f: PolcFajta; k: number }
/** Így megy át a hálózaton: [id, x, y, w, f, k]. */
export type PolcSor = [number, number, number, number, PolcFajta, number];
export const kibont = ([id, x, y, w, f, k]: PolcSor): Polc => ({ id, x, y, w, f, k });
/** Ami utoljára történt vele. `fej`: ráestek; `nyom`: ZUHANÁSSAL átnyomták; `kilo`: ő pattant valakin. */
export type Baj = '' | 'csont' | 'gejzir' | 'fej' | 'nyom' | 'suly' | 'agyu' | 'rugo' | 'kilo';
/** 0: repül, 1: a polcon, összenyomódva, 2: a ZUHANÁS előtti megállás, 3: zuhan, 4: csontváz a savban. */
export type Mod = 0 | 1 | 2 | 3 | 4;
/** Egy lövés: `k` mp múlva sül el, utána repül. `o`: melyik oldalról (-1 bal), `y`: milyen magasan. */
export interface Loves { id: number; o: -1 | 1; y: number; k: number; x: number }
export interface Suly { id: number; x: number; y: number; /** Ennyi mp múlva szakad le, utána negatív. */ k: number }
export interface ToronyState {
  /** 1: széles polcok, 2: keskenyek, a középső jár, 3: csak a csúcs. */
  szakasz: 1 | 2 | 3;
  /** Ennyi mp múlva alakul át, a 3. szakaszban ennyi múlva törik le egy darab a csúcsból; 0, ha még messze van. */
  valt: number;
  /** A sav szintje. */
  sav: number;
  polcok: PolcSor[]; rugok: { id: number; x: number; y: number; k: number }[]; sulyok: Suly[]; lovesek: Loves[];
  /** Életet adó tasak, mindig a sav közelében. */
  tasak: { x: number; y: number } | null;
  /** Helyenként [mód, ennyi mp-e pattant utoljára polcon]. */
  moz: [Mod, number][];
  /** Helyenként az utolsó baj, és hogy hány mp-e történt. */
  baj: Baj[]; ota: number[];
}
/** Ugyanez a szabálynak és a botnak, kibontott polcokkal. */
export type Kep = Omit<ToronyState, 'polcok'> & { polcok: Polc[] };

/** Vízszintes távolság a polc szélétől, fölötte vagy alatta 0. */
export const tavol = (p: { x: number; w: number }, x: number) => Math.max(0, Math.abs(x - p.x) - p.w / 2);
/** Félig lelógó talppal is megpattan: ennyivel szélesebb a polc a képénél. */
export const SZEL = 0.35;
/** Egyetlen pattanással át lehet-e jutni `p`-ről `q`-ra. Bőven a fizikai határ alatt van, hogy könnyű legyen. */
export const elerheto = (p: { x: number; y: number; w: number }, q: { x: number; y: number; w: number }) =>
  q.y - p.y > 0.3 && q.y - p.y < EMELET + 0.3 && Math.abs(p.x - q.x) - (p.w + q.w) / 2 < 2.4;
/** Ennyi mp múlva ér le `y` magasságba az, aki most `m` egységgel fölötte van, és `vy` a sebessége. Ha oda sem ér föl: `null`. */
export function esik(m: number, vy: number): number | null {
  const d = vy * vy + 2 * G * m;
  return d < 0 || (m < 0 && vy <= 0) ? null : (vy + Math.sqrt(d)) / G;
}
