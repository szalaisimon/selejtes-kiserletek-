import type { Rng } from '../game/rng.ts';
import { ETELEK, type Etel, type Sztar } from '../shared/etelek.ts';
import type { PukiHang } from '../shared/protocol.ts';
import { breath, bump, clip, RATE, tone, type Clip } from './synth.ts';

/**
 * A Pukivacsora hangjai. Mindegyik ugyanúgy születik, mint az igazi: a levegő apró csomagokban préselődik ki, és minden csomag csattanva zárul.
 * Az étel a csomagok ütemét és a dallamukat adja (nyúlik, recseg, bugyog, pattog, kicsusszan), a szörny a magasságot és a tempót.
 * Így Konor és Kolen ugyanazt az ételt ugyanúgy "mondja", csak más hangon.
 */
interface Hang {
  /** Az alaphang szorzója. */ mag: number;
  /** A tempó: kisebb szám gyorsabb. */ hossz: number;
  /** A has mérete: a rezonanciák szorzója. */ has: number;
}
const HANGOK: Record<Sztar, Hang> = { konor: { mag: 1, hossz: 1, has: 1 }, kolen: { mag: 1.95, hossz: 0.74, has: 1.5 } };
const TAU = Math.PI * 2;
const lep = (t: number, a: number, b: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Felfut, tart, lecseng. */
const ive = (len: number, rise = 0.02, fall = 0.08) => (t: number) => lep(t, 0, rise) * (1 - lep(t, len - fall, len));

interface Szel {
  /** Ennyi mp-ig tart. */ len: number;
  /** Hány csomag jön másodpercenként. 60 alatt már egyenként hallani őket. */ f: (t: number) => number;
  /** Hangerő. */ ero: (t: number) => number;
  /** Egy csomag legfeljebb ennyi mp-ig tart nyitva. A rövid száraz és éles, a hosszú puha és telt. */ nyit: number;
  /** A zárás hossza a nyitáshoz képest: a kicsi csattan. */ zar?: number;
  /** Sistergés a nyitott résen. */ levego?: number;
  /** Mennyire botladozik az ütem, és mennyire egyenetlen a csomagok ereje. */ botlik?: number; durva?: number;
  /** Minden második csomag ennyivel gyengébb: ettől rekedtes. */ paros?: number;
  /** 0-1: mennyire laza a rés. Feszesen dallamos, lazán rotyog. */ laza?: (t: number) => number;
}
/** A puki forrása: a kipréselt levegő nyomása, csomagonként lassan nyílva, hirtelen zárva. */
function pfr(d: Clip, rng: Rng, { len, f, ero, nyit, zar = 0.3, levego = 0.2, botlik = 0.06, durva = 0.25, paros = 0, laza = () => 1 }: Szel, at = 0): Clip {
  const veg = Math.min(len, d.length / RATE - at);
  let elozo = 0;
  for (let t = 0, n = 0, sodor = 0; t < veg; n++) {
    // Az ütem lassan sodródik, és csomagonként is meg-megbotlik.
    const l = laza(t);
    sodor = 0.7 * sodor + rng.range(-1, 1) * botlik * l;
    const T = Math.max(0.2, 1 + sodor + 0.5 * botlik * l * rng.range(-1, 1)) / f(t), o = Math.min(0.78 * T, nyit * rng.range(0.85, 1.15));
    const z = Math.max(5 / RATE, o * zar), a = o - z, e = ero(t) * (1 - durva * l * rng.range(0, 1)) * (n % 2 ? 1 - paros * l : 1);
    for (let i = Math.ceil((at + t) * RATE); i < (at + t + o) * RATE && i < d.length; i++) {
      const x = i / RATE - at - t, res = x < a ? Math.sin((Math.PI / 2) * (x / a)) ** 2 : Math.cos((Math.PI / 2) * ((x - a) / z)) ** 2;
      const lokes = x < a ? (0.5 * Math.sin((Math.PI * x) / a) * z) / a : -Math.sin((Math.PI * (x - a)) / z), zaj = rng.range(-1, 1);
      d[i] += e * (lokes + levego * res * (zaj - 0.6 * elozo));
      elozo = zaj;
    }
    t += T;
  }
  return d;
}
/** A has és a pofák: sávszűrők párhuzamosan, a `nyers` rész változatlan. */
function test(d: Clip, savok: readonly (readonly [hz: number, q: number, ero: number])[], nyers: number): Clip {
  const out = d.map((x) => x * nyers) as Clip;
  for (const [hz, q, ero] of savok) {
    const g = Math.tan((Math.PI * hz) / RATE), a1 = 1 / (1 + g * (g + 1 / q));
    for (let i = 0, s1 = 0, s2 = 0; i < d.length; i++) {
      const band = a1 * (s1 + g * (d[i] - s2)), low = s2 + g * band;
      s1 = 2 * band - s1; s2 = 2 * low - s2;
      out[i] += (band / q) * ero;
    }
  }
  return out;
}
/** A szörny hasa: mély tömeg, orrhangú közép, csattanás. Az étel dönti el, melyik mennyire szól: ettől van mindegyiknek saját színe. */
const hasa = (d: Clip, has: number, mely: number, orr: number, feny: number) => test(d, [[235 * has, 1.4, 1.6 * mely], [600 * has, 2.2, 1.7 * orr], [1250 * has ** 0.7, 2.4, 1.3 * feny], [2500 * has ** 0.4, 2, 0.9 * feny]], 0.3 * feny);

/** A kiugró csattanásokat lekerekíti, hogy hangosan se bántsa a fület. */
function kerekit(d: Clip, k: number): Clip {
  let p = 0;
  for (const x of d) p = Math.max(p, Math.abs(x));
  return d.map((x) => Math.tanh((k * x) / p)) as Clip;
}

/** A krumpli prütyeinek kezdete mp-ben, Konor tempójában. A szörny is erre ugrál (src/minigames/puki/szorny.ts). */
export const PRUTY = [0, 0.125, 0.235, 0.33, 0.412, 0.484, 0.548, 0.606, 0.66] as const;

const RECEPT: Record<Etel, (rng: Rng, h: Hang) => Clip> = {
  // Mint a sajt: dörmögve megkapaszkodik, egyre följebb nyúlik, mint egy trombita, a végén ellazul, és rotyogva elfogy.
  pizza: (rng, { mag, hossz, has }) => {
    const len = 1.12 * hossz, d = clip(len + 0.06);
    const f = (t: number) => { const u = t / len; return mag * (66 + 14 * lep(u, 0, 0.12)) * 2 ** (1.35 * lep(u, 0.16, 0.72) - 2.1 * lep(u, 0.8, 0.97)) * (1 + 0.035 * lep(u, 0.35, 0.6) * Math.sin((TAU * 7 * t) / hossz)); };
    pfr(d, rng, { len, f, ero: (t) => ive(len, 0.02, 0.05)(t) * (0.8 + 0.2 * lep(t / len, 0.2, 0.7)), nyit: 0.003 / mag ** 0.6, zar: 0.16, levego: 0.3, botlik: 0.06, durva: 0.45, paros: 0.25, laza: (t) => 1 - 0.85 * lep(t / len, 0.2, 0.45) * (1 - lep(t / len, 0.78, 0.86)) });
    return kerekit(hasa(d, has, 0.4, 1.3, 0.9), 1.8);
  },
  // Mint a panír: száraz, szakadozott recsegés, rövid nekifutásokkal.
  hus: (rng, { mag, hossz, has }) => {
    const len = 0.74 * hossz, d = clip(len + 0.05);
    for (let t = 0; t < len - 0.03;) {
      const l = hossz * rng.range(0.05, 0.13), f0 = 60 * mag ** 0.5 * rng.range(0.75, 1.4);
      pfr(d, rng, { len: Math.min(l, len - t), f: (x) => f0 * (1 + 0.5 * (x / l)), ero: ive(Math.min(l, len - t), 0.004, 0.012), nyit: 0.0013 / mag ** 0.4, levego: 0.55, botlik: 0.3, durva: 0.6 }, t);
      t += l + hossz * rng.range(0.012, 0.04);
    }
    return kerekit(hasa(d, has, 0.1, 0.5, 2), 2.2);
  },
  // Mint a leves: nedves, gömbölyödő bugyborékok, a végén hosszan beszippantja a tésztát.
  leves: (rng, { mag, hossz, has }) => {
    const d = clip(1.08 * hossz + 0.05), m = mag ** 0.85, buborek = clip(1.08 * hossz + 0.05);
    // Egyetlen nedves puki, amelyben öt nagy bugyborék emelkedik föl egymás után.
    const kezd = [0, 0.118, 0.226, 0.348, 0.462, 0.58], dallam = [1, 1.3, 0.9, 1.4, 1.1], hol = (t: number) => { const u = t / hossz, i = Math.max(0, kezd.filter((k, j) => u >= k && j < 5).length - 1); return [dallam[i], (u - kezd[i]) / (kezd[i + 1] - kezd[i])]; };
    pfr(d, rng, { len: 0.58 * hossz, f: (t) => { const [k, x] = hol(t); return 58 * m * k * 2 ** x; }, ero: (t) => 0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, hol(t)[1])) ** 0.8, nyit: 0.003 / m, zar: 0.18, levego: 0.3, botlik: 0.1, durva: 0.45 });
    dallam.forEach((k, i) => tone(buborek, 0.1 * hossz, (t) => 230 * m * k * 2 ** (1.3 * (t / 0.1 / hossz) ** 1.6), (t) => 0.12 * Math.sin(Math.PI * Math.min(1, t / 0.1 / hossz)) ** 1.6, 0.6, kezd[i] * hossz));
    const len = 0.33 * hossz, at = 0.69 * hossz, out = hasa(d, has, 1.4, 0.9, 0.6), szurcs = clip(1.08 * hossz + 0.05);
    pfr(szurcs, rng, { len, f: (t) => 34 * m * 2 ** (0.9 * (t / len)), ero: ive(len, 0.05 * hossz, 0.04), nyit: 0.03 / m, zar: 0.4, levego: 1.1, botlik: 0.22, durva: 0.5 }, at);
    breath(buborek, rng, len, (t) => 700 * has ** 0.6 * 2 ** (1.7 * lep(t / len, 0.05, 0.95)), 2.6, (t) => 0.35 * ive(len, 0.05 * hossz, 0.035)(t) * lep(t / len, 0, 0.9) ** 2, at);
    const nedv = test(szurcs, [[1500 * has ** 0.5, 1.6, 1.2], [3000 * has ** 0.4, 2, 0.7]], 0.1);
    out.forEach((x, i) => { out[i] = x + 0.8 * buborek[i] + 0.8 * nedv[i]; });
    return kerekit(out, 1.6);
  },
  // Mint a serpenyőben a krumpli: apró prütyök, egyre sűrűbben, a legutolsó a legnagyobb.
  krumpli: (rng, { mag, hossz, has }) => {
    const vege = PRUTY.length - 1, d = clip((PRUTY[vege] + 0.31) * hossz);
    // Mindig ugyanaz a kis dallam, hogy Konortól és Kolentől is föl lehessen ismerni.
    const dallam = [1, 0.78, 1.2, 0.86, 1.3, 0.8, 1.1, 1.4, 0.95];
    PRUTY.forEach((at, i) => {
      const veg = i === vege, len = (veg ? 0.26 : 0.54 * (PRUTY[i + 1] - at)) * hossz, f0 = 84 * mag * dallam[i];
      pfr(d, rng, { len, f: (t) => f0 * (1.15 - 0.6 * (t / len)), ero: (t) => (veg ? 1.1 : 0.9) * ive(len, 0.003, 0.5 * len)(t), nyit: 0.0016 / mag ** 0.6, zar: 0.18, levego: 0.6, botlik: 0.25, durva: 0.5 }, at * hossz);
    });
    return kerekit(hasa(d, has, 1.4, 0.9, 1), 2.6);
  },
  // Mint a hal: egy szűk résen kicsusszan egy magas nyikk, és cuppan egyet.
  hal: (rng, { mag, hossz, has }) => {
    const len = 0.24 * hossz ** 0.6, m = mag ** 0.72, d = clip(len + 0.17), f = (t: number) => 95 * m * 2 ** (1.75 * lep(t / len, 0.12, 0.8) + 0.05 * Math.sin(TAU * 34 * t));
    pfr(d, rng, { len, f, ero: ive(len, 0.012, 0.02), nyit: 0.0018 / m, zar: 0.18, levego: 0.45, botlik: 0.08, durva: 0.4, paros: 0.3, laza: (t) => 1 - 0.7 * lep(t / len, 0.2, 0.6) });
    const at = len + 0.022;
    pfr(d, rng, { len: 0.06, f: (t) => 120 * m * (1 - 8 * t), ero: (t) => 1.3 * bump(0.004, 0.03)(t), nyit: 0.0022 / m, zar: 0.16, levego: 0.4 }, at);
    const out = hasa(d, has ** 1.2, 0.3, 1.1, 1.1);
    tone(out, 0.09, (t) => 330 * m * 2 ** (1.5 * Math.min(1, t / 0.034)), (t) => 0.1 * bump(0.004, 0.014)(t), 0.9, at);
    return kerekit(out, 1.6);
  },
};
/** Ennyire hangosak, dB-ben: ez a játék főszereplője, a többi jelzésnél kicsit erősebb. */
const SZINT = -23.5;
export const PUKI_SOUNDS = Object.fromEntries((Object.keys(HANGOK) as Sztar[]).flatMap((s) => ETELEK.map((e) => [`${s}-${e}`, { level: SZINT, gap: 0, make: (rng: Rng) => RECEPT[e](rng, HANGOK[s]) }]))) as Record<PukiHang, { level: number; gap: number; make: (rng: Rng) => Clip }>;
