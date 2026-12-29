/** FAGYASZTÓ: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol. */

/** A jég fele hossza (x) és fele mélysége (z). 5 x 3 tábla. */
export const FEL_X = 8.5, FEL_Z = 4.8, OSZLOP = 5, SOR = 3;
export const TX = FEL_X * 2 / OSZLOP, TZ = FEL_Z * 2 / SOR, LAPOK = OSZLOP * SOR;
export const lapX = (n: number) => (n % OSZLOP - (OSZLOP - 1) / 2) * TX;
export const lapZ = (n: number) => (Math.floor(n / OSZLOP) - (SOR - 1) / 2) * TZ;
/** Melyik táblán van, kívül -1. */
export const lapN = (x: number, z: number) => (Math.abs(x) > FEL_X || Math.abs(z) > FEL_Z ? -1 : Math.min(OSZLOP - 1, Math.floor((x + FEL_X) / TX)) + OSZLOP * Math.min(SOR - 1, Math.floor((z + FEL_Z) / TZ)));

/** A sav szintje a jég alatt. */
export const SAV_Y = -1.35;
/** Lehelet: ilyen messzire és ekkora fél szögben ér el, ennyi ideig fúj, és ennyi idő alatt töltődik újra. */
export const LEHEL = { tav: 4.4, szog: 0.5, ideje: 0.3, tolt: 1.4 };
/** Ennyit lassan dermed egy lehelettől; 1-nél jégkocka. */
export const DERM = 0.7;
/** A jégkocka legkésőbb ennyi mp után magától kiolvad. */
export const FAGYOTT = 2.6;
export const BOMBA_R = 0.55, ROBBAN = 2.9, SODOR = 4.2, ZSINOR = 1.8;
export const VIRAG_R = 1.2;
/** Előjelzés, mp. */
export const JELZES = { godor: 1.7, sugar: 1.5, golyo: 1.5, bomba: 1, virag: 1, szel: 1.4 };
/** Ennyi ideig pásztáz a sugár, él a jégvirág, fúj a szél. */
export const TART = { sugar: 3.6, virag: 7, szel: 1.9 };
/** A sugár magassága: ennél magasabbra ugorva alatta marad. */
export const SUGAR_Y = 0.6, SUGAR_UGRAS = 0.75;
/** Ennyi ideig integet a csontváz, és ennyi ideig tart, amíg a gödör visszafagy. */
export const CSONT = 1.15, BEFAGY = 0.7;
/** A kiesettek a két hátsó sarokban, a polcon ülnek; középen marad a hely az ajtónak. */
export const ERKELY = { y: 1.1, z: -6.7, x: [-9.1, -7.2, -5.3, 5.3, 7.2, 9.1] };

export type Baj = '' | 'csont' | 'korom' | 'ho' | 'sodor' | 'huh' | 'tort';
/** Egy eltűnő tábla. `k`: nyílásig, utána negatív. `z`: ennyi mp múlva fagy vissza, -1: soha. */
export interface Godor { id: number; n: number; k: number; z: number }
/** `a`: merre süt most (0: +z), `ir`: merre fordul. `k`: indulásig, utána negatív. */
export interface Sugar { id: number; x: number; z: number; a: number; ir: number; k: number }
/** `bent`: kiket visz magában (bitek), `by`: melyik kieső gurította. */
export interface Golyo { id: number; x: number; y: number; z: number; vx: number; r: number; ol: number; k: number; by: number; bent: number }
export interface Bomba { id: number; x: number; y: number; z: number; k: number }
export interface Virag { id: number; x: number; z: number; k: number }
export interface Szel { id: number; k: number; /** Vízszintes irány: -1 balra, 1 jobbra; közben mindig a peremhez is tol. */ ir: number }

export interface FagyasztoState {
  /** 1: egyben a jég, 2: táblákra törve, 3: nyitott ajtó, nincs elülső perem. */
  szakasz: 1 | 2 | 3;
  /** Ennyi mp múlva alakul át; 0, ha még messze van. */
  valt: number;
  godrok: Godor[]; sugar: Sugar[]; golyok: Golyo[]; bombak: Bomba[]; virag: Virag[]; szel: Szel | null;
  tasak: { x: number; y: number; z: number } | null;
  /** Helyenként: -1, ha nincs jégkockában, különben hol tart a kitörés (0-1). */
  jeg: number[];
  /** Mennyire dermedt (0-1), hány mp-e fúj, mennyi idő múlva fújhat újra. */
  derm: number[]; fuj: number[]; tolt: number[];
  baj: Baj[]; ota: number[];
  /** A mostani jégbiliárd: ki lökte, hányat mozdított meg, mióta. */
  lanc: { by: number; db: number; t: number };
}

export interface Pont { x: number; z: number }
/** A sugár útja: a jégkockákról visszaverődik, legfeljebb kétszer. Töréspontok a fallal együtt. */
export function sugarUt(s: Pont & { a: number }, kockak: readonly (Pont & { r: number })[]): Pont[] {
  let x = s.x, z = s.z, dx = Math.sin(s.a), dz = Math.cos(s.a), tilt = -1;
  const ut: Pont[] = [{ x, z }];
  for (let pass = 0; pass < 3; pass++) {
    // Meddig ér a falig.
    let t = 40, ki = -1;
    if (dx) t = Math.min(t, (Math.sign(dx) * (FEL_X + 0.7) - x) / dx);
    if (dz) t = Math.min(t, (Math.sign(dz) * (FEL_Z + 0.7) - z) / dz);
    t = Math.max(0, t);
    kockak.forEach((k, i) => {
      if (i === tilt) return;
      const ox = k.x - x, oz = k.z - z, m = ox * dx + oz * dz, d2 = ox * ox + oz * oz - m * m;
      if (m <= 0 || d2 >= k.r * k.r) return;
      const be = m - Math.sqrt(k.r * k.r - d2);
      if (be > 0 && be < t) { t = be; ki = i; }
    });
    x += dx * t; z += dz * t;
    ut.push({ x, z });
    if (ki < 0) break;
    const nx = (x - kockak[ki].x) / kockak[ki].r, nz = (z - kockak[ki].z) / kockak[ki].r, be = dx * nx + dz * nz;
    dx -= 2 * be * nx; dz -= 2 * be * nz; tilt = ki;
  }
  return ut;
}
/** Milyen messze van egy pont a töréspontokkal adott úttól. */
export function utTav(ut: readonly Pont[], x: number, z: number): number {
  let d = Infinity;
  for (let i = 1; i < ut.length; i++) {
    const a = ut[i - 1], bx = ut[i].x - a.x, bz = ut[i].z - a.z, h = bx * bx + bz * bz, u = h ? Math.max(0, Math.min(1, ((x - a.x) * bx + (z - a.z) * bz) / h)) : 0;
    d = Math.min(d, Math.hypot(x - a.x - bx * u, z - a.z - bz * u));
  }
  return d;
}
/** Bent van-e a lehelet kúpjában egy `r` sugarú test. */
export function kupban(a: Pont, szog: number, x: number, z: number, r: number): boolean {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
  if (d > LEHEL.tav + r) return false;
  const el = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - szog), Math.cos(Math.atan2(dx, dz) - szog)));
  return el <= LEHEL.szog + Math.asin(Math.min(1, r * 0.8 / Math.max(d, 0.01)));
}
