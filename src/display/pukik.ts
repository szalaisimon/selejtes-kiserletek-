import type { Rng } from '../game/rng.ts';
import { ETELEK, type Etel, type Sztar } from '../shared/etelek.ts';
import type { PukiHang } from '../shared/protocol.ts';
import { breath, bump, clip, modes, RATE, tone, type Clip } from './synth.ts';

/**
 * A Pukivacsora hangjai. Az étel a mozgását és az anyagát adja a hangnak (nyúlik, recseg, bugyog, pukkan, cuppan), a szörny csak a magasságát és a tempóját.
 * Így Konor és Kolen ugyanazt az ételt ugyanúgy "mondja", csak más hangon.
 */
interface Hang {
  /** Az alaphang szorzója. */ mag: number;
  /** A tempó: kisebb szám gyorsabb. */ hossz: number;
  /** A has mérete: a rezonanciák szorzója. */ has: number;
}
const HANGOK: Record<Sztar, Hang> = { konor: { mag: 1, hossz: 1, has: 1 }, kolen: { mag: 2.05, hossz: 0.74, has: 1.62 } };
const TAU = Math.PI * 2;
const lep = (t: number, a: number, b: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Felfut, tart, lecseng. */
const ive = (len: number, rise = 0.02, fall = 0.08) => (t: number) => lep(t, 0, rise) * (1 - lep(t, len - fall, len));

/** Rezgő nyílás: periódusonként egy lökés. A `durva` az erejét, a `botlik` a hosszát teszi szeszélyessé. */
function berreg(d: Clip, rng: Rng, len: number, f: (t: number) => number, env: (t: number) => number, durva = 0.2, botlik = 0.05, nyit = 0.42, at = 0): Clip {
  const start = Math.round(at * RATE), n = Math.min(Math.round(len * RATE), d.length - start);
  let phase = 0, amp = 1, jit = 1;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    phase += (f(t) * jit) / RATE;
    if (phase >= 1) { phase -= 1; amp = 1 - durva * rng.range(0, 1); jit = 1 + botlik * rng.range(-1, 1); }
    d[start + i] += env(t) * amp * ((phase < nyit ? Math.sin((Math.PI * phase) / nyit) ** 2 : 0) - nyit / 2);
  }
  return d;
}
/** A has és a szék: sávszűrők párhuzamosan, `nyers` rész változatlan. */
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

/** A kiugró roppanásokat lekerekíti, hogy hangosan se bántsa a fület. */
function kerekit(d: Clip, k: number): Clip {
  let p = 0;
  for (const x of d) p = Math.max(p, Math.abs(x));
  return d.map((x) => Math.tanh((k * x) / p)) as Clip;
}

const RECEPT: Record<Etel, (rng: Rng, h: Hang) => Clip> = {
  // Mint a sajt: megkapaszkodik, egyre följebb nyúlik, a végén elpattan.
  pizza: (rng, { mag, hossz, has }) => {
    const len = 1.06 * hossz, f = (t: number) => { const u = t / len; return 104 * mag * (0.86 + 0.14 * lep(u, 0, 0.1)) * 2 ** (1.05 * lep(u, 0.22, 0.86) - 0.5 * lep(u, 0.9, 1)) * (1 + 0.022 * lep(u, 0.4, 0.7) * Math.sin((TAU * 6.5 * t) / hossz)); };
    const env = (t: number) => ive(len, 0.03, 0.09 * hossz)(t) * (0.75 + 0.25 * lep(t / len, 0.2, 0.8)) * (1 - 0.3 * (1 - lep(t / len, 0.15, 0.5)) * (1 + Math.sin((TAU * 27 * t) / hossz)));
    const d = berreg(clip(len + 0.05), rng, len, f, env, 0.1, 0.012, 0.36);
    tone(d, len, f, (t) => 0.2 * env(t), 2.4);
    return test(d, [[430 * has, 2.2, 1.5], [980 * has, 3, 1.1], [1700 * has ** 0.6, 3, 0.4]], 0.25);
  },
  // Mint a panír: szabálytalan, száraz roppanások, alattuk megakadó morgás.
  hus: (rng, { mag, hossz, has }) => {
    const len = 0.72 * hossz, d = berreg(clip(len + 0.06), rng, len, (t) => 58 * mag * (1 + 0.15 * Math.sin(TAU * 3 * t / hossz)), (t) => 0.55 * ive(len, 0.012, 0.05)(t), 0.95, 0.75, 0.16);
    const mely = test(d, [[620 * has, 1.6, 1.5]], 0.12);
    for (let t = 0.012; t < len - 0.03; t += hossz * rng.range(0.012, 0.052)) {
      const ero = rng.range(0.35, 1), hz = 1500 * has ** 0.55 * rng.range(0.7, 1.55);
      breath(mely, rng, 0.018, () => hz, 1.5, (x) => 1.15 * ero * bump(0.0016, 0.0034)(x), t);
      if (ero > 0.7) modes(mely, [[hz * 0.52, 0.5 * ero, 0.006]], 0.0012, t);
    }
    return kerekit(mely, 2.6);
  },
  // Mint a leves: fölfelé gömbölyödő buborékok, a végén hosszan beszippantja a tésztát.
  leves: (rng, { mag, hossz, has }) => {
    const d = clip(1.08 * hossz + 0.05), m = mag ** 0.85;
    [0, 0.085, 0.16, 0.255, 0.33, 0.43, 0.505].forEach((at, i) => {
      const f0 = 185 * m * [1, 1.34, 0.9, 1.5, 1.12, 1.62, 1.25][i], len = 0.082 * hossz;
      tone(d, len, (t) => f0 * 2 ** (1.35 * (t / len) ** 1.6), (t) => 0.95 * Math.sin(Math.PI * Math.min(1, t / len)) ** 1.3, 0.55, at * hossz);
    });
    berreg(d, rng, 0.56 * hossz, () => 74 * mag, (t) => 0.32 * ive(0.56 * hossz, 0.02, 0.1)(t), 0.5, 0.2, 0.5);
    const len = 0.4 * hossz, at = 0.63 * hossz;
    breath(d, rng, len, (t) => 620 * has ** 0.6 * 2 ** (1.95 * lep(t / len, 0.05, 0.95)), 3.2, (t) => 1.05 * ive(len, 0.05 * hossz, 0.035)(t) * (0.6 + 0.4 * Math.sin((TAU * 24 * t) / hossz)), at);
    tone(d, len, (t) => 300 * m * 2 ** (1.5 * lep(t / len, 0, 1)), (t) => 0.2 * ive(len, 0.05, 0.04)(t) * (0.6 + 0.4 * Math.sin((TAU * 24 * t) / hossz)), 0.8, at);
    return d;
  },
  // Mint a serpenyőben a krumpli: egyforma, gyors pukkanások katonás sorban, a legutolsó a legnagyobb.
  krumpli: (rng, { mag, hossz, has }) => {
    const db = 9, koz = 0.079 * hossz, d = clip(db * koz + 0.13);
    for (let i = 0; i < db; i++) {
      const veg = i === db - 1, len = veg ? 0.085 : 0.042 * hossz ** 0.5, f0 = 190 * mag ** 0.85 * (veg ? 1.4 : 1 + 0.018 * i), at = i * koz;
      tone(d, len, (t) => f0 * (0.62 + 0.75 * Math.exp(-t / 0.012)), (t) => (veg ? 1.15 : 0.85) * bump(0.0045, len * 0.33)(t), 1.9, at);
      breath(d, rng, 0.012, () => 850 * has ** 0.5, 1.1, (t) => 0.4 * bump(0.003, 0.003)(t), at);
    }
    return kerekit(test(d, [[520 * has ** 0.6, 1.8, 0.9]], 0.6), 1.5);
  },
  // Mint a hal: kicsusszan egy sípoló nyikk, és cuppan egyet.
  hal: (rng, { mag, hossz, has }) => {
    const len = 0.21 * hossz ** 0.6, m = mag ** 0.72, d = clip(len + 0.17), f = (t: number) => 520 * m * 2 ** (1.25 * lep(t / len, 0, 0.92) + 0.03 * Math.sin(TAU * 38 * t));
    tone(d, len, f, (t) => 0.8 * ive(len, 0.022, 0.03)(t), 0.5);
    berreg(d, rng, len, (t) => f(t) / 2, (t) => 0.3 * ive(len, 0.02, 0.03)(t), 0.3, 0.02, 0.4);
    breath(d, rng, len, (t) => 2 * f(t), 4, (t) => 0.16 * ive(len, 0.03, 0.03)(t));
    const at = len + 0.028;
    tone(d, 0.09, (t) => 330 * m * 2 ** (1.7 * Math.min(1, t / 0.034)), (t) => 1.7 * bump(0.004, 0.017)(t), 0.9, at);
    breath(d, rng, 0.03, () => 1250 * has ** 0.5, 1.4, (t) => 1.3 * bump(0.0015, 0.005)(t), at);
    return d;
  },
};
/** Ennyire hangosak, dB-ben: ez a játék főszereplője, a többi jelzésnél kicsit erősebb. */
const SZINT = -23.5;
export const PUKI_SOUNDS = Object.fromEntries((Object.keys(HANGOK) as Sztar[]).flatMap((s) => ETELEK.map((e) => [`${s}-${e}`, { level: SZINT, gap: 0, make: (rng: Rng) => RECEPT[e](rng, HANGOK[s]) }]))) as Record<PukiHang, { level: number; gap: number; make: (rng: Rng) => Clip }>;
