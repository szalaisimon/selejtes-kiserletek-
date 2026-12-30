import type { ElementEvent, ElementKind } from '../game/elements.ts';
import { Rng } from '../game/rng.ts';
import { EFFECTS, PUKIK, type Effect, type MatchInfo, type WorldEvent } from '../shared/protocol.ts';
import { DRAW,type BoardState } from '../shared/palya.ts';
import { breath, bump, clip, close, loudness, marimba, midi, modes, RATE, squeeze, tone, type Clip } from './synth.ts';
import { PUKI_SOUNDS } from './pukik.ts';
import { LOOT } from '../minigames/gumikar/state.ts';
import type { CsataState } from '../minigames/csata/state.ts';
import { Zene } from './zene.ts';
import { Alaphang } from './alaphang.ts';

const TAU = Math.PI * 2, C3 = 130.81, C4 = 2 * C3, C5 = 4 * C3;
const glide = (from: number, to: number, len: number) => (t: number) => from * (to / from) ** Math.min(1, t / len);
/** Lágyan jön és megy. */
const swell = (len: number) => (t: number) => Math.sin(Math.PI * Math.min(1, t / len)) ** 2;
/** Tompa érkezés: filc, alatta egy kis test. */
const thud = (d: Clip, rng: Rng, at: number, gain: number) =>
  breath(tone(d, 0.25, glide(190, 104, 0.05), (t) => gain * bump(0.006, 0.045)(t), 1.2, at), rng, 0.15, () => 330, 0.7, (t) => 0.45 * gain * bump(0.006, 0.028)(t), at);

interface Recipe {
  /** Hangerő dB-ben (lásd `loudness`). */
  level: number;
  /** Ennyi mp-en belül nem szólal meg újra. */
  gap: number;
  make: (rng: Rng) => Clip;
}
/** A közös játékjelzések keverési szintje, szünete és helyi tartalékhangja. */
export const SOUNDS: Record<Effect, Recipe> = {
  // Halkabb magas hang a gyakori pontszerzéshez.
  pont: { level: -27, gap: 0.74, make: (rng) => { const d = marimba(midi('C5'), rng, 0.6), high = marimba(midi('C6'), rng, 0.6); return d.map((x, i) => x + 0.32 * high[i]) as Clip; } },
  pukk: { level: -26, gap: 0.65, make: (rng) => breath(modes(tone(clip(0.3), 0.25, (t) => C5 * (1 - 0.55 * Math.exp(-t / 0.014)), bump(0.004, 0.035), 0.7), [[C4, 0.5, 0.04]], 0.004), rng, 0.05, () => 480, 0.9, (t) => 0.3 * bump(0.003, 0.008)(t)) },
  puff: { level: -27, gap: 0.48, make: (rng) => thud(clip(0.3), rng, 0, 1) },
  suhan: { level: -30, gap: 0.8, make: (rng) => breath(clip(0.32), rng, 0.3, (t) => 260 + 380 * Math.sin(Math.PI * Math.min(1, t / 0.3)), 1.7, swell(0.3)) },
  // Lecsúszik, és tompán megérkezik.
  ki: { level: -25, gap: 0.66, make: (rng) => {
    const d = tone(clip(0.85), 0.46, (t) => glide(C5 * 1.5, C4, 0.44)(t) * (1 + 0.05 * (t / 0.44) * Math.sin(TAU * 8 * t)), (t) => Math.min(1, t / 0.03) * Math.min(1, Math.max(0, 0.46 - t) / 0.06) * 0.42, 0.5);
    return modes(thud(d, rng, 0.52, 0.8), [[C4, 0.5, 0.07], [C3, 0.5, 0.08]], 0.005, 0.52);
  } },
  tikk: { level: -27, gap: 0.24, make: () => modes(clip(0.16), [[C5, 1, 0.022], [C4, 0.5, 0.025], [C5 * 2.76, 0.16, 0.008]], 0.003) },
  ding: { level: -25, gap: 0.82, make: () => modes(clip(2), [[C5, 0.8, 0.42], [C5 * 1.0025, 0.35, 0.5], [C4, 0.45, 0.35], [C5 * 4, 0.1, 0.16]], 0.007) },
  // Pfrrt, egy párna mögül.
  puki: { level: -27, gap: 1.1, make: (rng) => {
    const d = clip(0.55), f = (t: number) => C3 * (1.3 + 0.35 * Math.sin(Math.PI * Math.min(1, t / 0.4)) ** 2 - 0.25 * (t / 0.46));
    const env = (t: number) => Math.min(1, t / 0.02) * Math.min(1, Math.max(0, 0.46 - t) / 0.12) * (0.6 + 0.4 * Math.sin(TAU * (31 - 24 * t) * t));
    tone(d, 0.46, f, env, 3); tone(d, 0.46, (t) => 2 * f(t), (t) => 0.5 * env(t), 1);
    breath(d, rng, 0.46, () => 420, 1.2, (t) => 0.25 * swell(0.46)(t));
    for (let i = 0, a = 0, b = 0; i < d.length; i++) { a += (d[i] - a) * 0.24; d[i] = b += (a - b) * 0.24; }
    return d;
  } },
  ajto: { level: -28, gap: 1.1, make: (rng) => {
    const d = breath(clip(1.05), rng, 0.72, glide(210, 330, 0.7), 1.3, (t) => 0.5 * swell(0.72)(t));
    tone(d, 0.72, glide(92, 110, 0.7), (t) => 0.35 * swell(0.72)(t) * (0.75 + 0.25 * Math.sin(TAU * 11 * t)), 2.2);
    return thud(d, rng, 0.68, 0.8);
  } },
  hopp: { level: -29, gap: 0.63, make: () => tone(clip(0.2), 0.18, glide(C4 * 0.6, C4, 0.08), bump(0.012, 0.04), 0.8) },
  // Lüp-düp. Az első ütés eleje a pontos ütem, ezért nem dallamos és nem vár a zenére.
  dobb: { level: -24, gap: 0.12, make: (rng) => thud(thud(clip(0.5), rng, 0, 1), rng, 0.17, 0.6) },
  csipp: { level: -28, gap: 0.32, make: () => modes(clip(0.14), [[C5 * 1.5, 0.8, 0.03], [C5 * 3, 0.12, 0.012]], 0.003) },
  loccs: { level: -27, gap: 0.86, make: (rng) => breath(breath(clip(0.9), rng, 0.8, (t) => 300 + 500 * Math.exp(-t / 0.18), 0.8, (t) => Math.min(1, t / 0.04) * Math.exp(-t / 0.22)), rng, 0.8, (t) => 700 + 160 * Math.sin(TAU * 7 * t), 3, (t) => 0.35 * Math.min(1, t / 0.12) * Math.exp(-t / 0.25)) },
  ...PUKI_SOUNDS,
  // Bre-kekk: minden hangszalagcsapás megkongatja a torokzsákot, a második szótag magasabb és nyitottabb.
  brekeg: { level: -26, gap: 0.3, make: (rng) => {
    const d = clip(0.5);
    for (const [at, len, from, to, nyit] of [[0.005, 0.15, 42, 64, 0.85], [0.2, 0.17, 112, 78, 1.25]])
      for (let t = 0; t < len; t += rng.range(0.94, 1.06) / (from + (to - from) * t / len)) {
        const e = Math.min(1, 0.35 + t / 0.05) * Math.min(1, (len - t) / 0.05);
        modes(d, [[520 * nyit, e, 0.008], [1180 * nyit, 0.6 * e, 0.005], [2300, 0.16 * e, 0.003], [230, 0.5 * e, 0.01]], 0.0015, at + t);
      }
    return d;
  } },
  // Nagy bronztál puha verővel: mély és lebegő, a magasabb rezgések csak az ütés után nyílnak ki. Így nem téveszthető össze a csengővel.
  gong: { level: -25, gap: 0.82, make: (rng) => {
    const d = thud(clip(2), rng, 0, 0.35);
    modes(d, [[147, 0.8, 0.62], [148.6, 0.5, 0.62], [219, 0.7, 0.5]], 0.012);
    modes(d, [[291, 0.85, 0.5], [294.5, 0.55, 0.5], [398, 0.7, 0.42], [517, 0.5, 0.35], [684, 0.3, 0.27], [907, 0.1, 0.18]], 0.07);
    return close(d, 0.6);
  } },
  // Éles csattanás, aztán egyre mélyebb, egyenetlen gördülés.
  dorges: { level: -22, gap: 0.5, make: (rng) => {
    const d = clip(1.9);
    for (const [at, ero] of [[0, 1], [0.045, 0.55], [0.1, 0.75]]) breath(d, rng, 0.3, glide(2100, 700, 0.12), 0.6, (t) => ero * bump(0.004, 0.035)(t), at);
    for (const [at, ero, len] of [[0.03, 0.9, 0.16], [0.28, 0.55, 0.14], [0.52, 0.62, 0.2], [0.86, 0.42, 0.26], [1.2, 0.24, 0.24]]) breath(d, rng, 1.9 - at, glide(460, 210, 0.9), 0.8, (t) => ero * bump(0.05, len)(t), at);
    tone(d, 0.5, glide(120, 62, 0.3), bump(0.01, 0.11), 1.5, 0.01);
    return close(d, 0.3);
  } },
  // Papírtrombita: nádnyelv berreg egy kigördülő papírcsőben, a végén lekonyul.
  duda: { level: -25, gap: 1.2, make: (rng) => {
    const d = clip(0.95), f = (t: number) => (t < 0.62 ? glide(C4 * 1.05, C4 * 1.5, 0.12)(t) : glide(C4 * 1.5, C4 * 0.95, 0.22)(t - 0.62)) * (1 + 0.012 * Math.sin(TAU * 27 * t));
    const env = (t: number) => Math.min(1, t / 0.03) * Math.min(1, Math.max(0, 0.86 - t) / 0.1) * (0.8 + 0.2 * Math.sin(TAU * 27 * t));
    tone(d, 0.88, f, env, 3.5); tone(d, 0.88, (t) => 2.01 * f(t), (t) => 0.4 * env(t), 2);
    breath(d, rng, 0.88, () => 900, 1, (t) => 0.2 * env(t));
    for (let i = 0, a = 0; i < d.length; i++) d[i] = a += (d[i] - a) * 0.35;
    return d;
  } },
  // Valami elfajzik: két csúszkáló hang egymás ellen, alattuk egyre sűrűbb bugyogás.
  mutans: { level: -23, gap: 1.2, make: (rng) => {
    const d = clip(1.6), env = (t: number) => swell(1.5)(t) * (0.7 + 0.3 * Math.sin(TAU * (5 + 6 * t) * t));
    tone(d, 1.5, (t) => C3 * (0.8 + 0.7 * (t / 1.5) ** 2 + 0.06 * Math.sin(TAU * 6 * t)), (t) => 0.8 * env(t), 2.5);
    tone(d, 1.5, (t) => C3 * (1.7 - 0.45 * (t / 1.5) + 0.05 * Math.sin(TAU * 7.3 * t)), (t) => 0.45 * env(t), 1.5);
    for (let t = 0.1; t < 1.4; t += rng.range(0.05, 0.17) * (1.25 - 0.6 * t)) { const f = rng.range(220, 520); tone(d, 0.09, glide(f, f * 2.1, 0.07), (x) => 0.55 * bump(0.012, 0.022)(x), 0.4, t); }
    return close(d, 0.2);
  } },
  // Nedves csattanás, aztán elenged.
  cuppan: { level: -27, gap: 0.22, make: (rng) => {
    const d = breath(clip(0.42), rng, 0.2, glide(900, 260, 0.09), 1.1, (t) => 0.8 * bump(0.006, 0.04)(t));
    tone(d, 0.2, glide(150, 320, 0.12), (t) => 0.7 * bump(0.02, 0.045)(t), 1.4, 0.03);
    return tone(d, 0.08, glide(420, 900, 0.05), (t) => 0.3 * bump(0.008, 0.016)(t), 0.4, 0.17);
  } },
  // Kazettás visszatekerés: felpörgő vijjogás, a végén kattan.
  szalag: { level: -29, gap: 0.8, make: (rng) => {
    const d = tone(clip(0.62), 0.46, (t) => glide(420, 1500, 0.42)(t) * (1 + 0.05 * Math.sin(TAU * 31 * t)), (t) => 0.4 * swell(0.46)(t), 1);
    breath(d, rng, 0.46, glide(700, 2200, 0.4), 1.6, (t) => 0.5 * swell(0.46)(t));
    return modes(d, [[C4, 0.6, 0.02], [C5 * 1.5, 0.25, 0.01]], 0.003, 0.48);
  } },
  // Csatakürt: két hosszú, nyers fúvás kvintre emelkedve, sok felhanggal.
  kurt: { level: -22, gap: 1.5, make: (rng) => {
    const d = clip(1.98);
    for (const [at, len, f0] of [[0, 0.58, C3 * 0.75], [0.56, 1.3, C3 * 1.122]] as const) {
      const f = (t: number) => f0 * (1 - 0.09 * Math.exp(-t / 0.05)) * (1 + 0.006 * Math.sin(TAU * 5.5 * t)), env = (t: number) => Math.min(1, t / 0.06) * Math.min(1, Math.max(0, len - t) / 0.22) * (0.8 + 0.2 * Math.min(1, t / 0.3));
      for (const [n, ero] of [[1, 0.6], [2, 0.75], [3, 0.6], [4, 0.4], [5, 0.26], [6, 0.16]] as const) tone(d, len, (t) => n * f(t), (t) => ero * env(t) * Math.min(1, 0.35 + t / (0.05 * n)), 1.1, at);
      breath(d, rng, len, () => 640, 0.8, (t) => 0.16 * env(t), at);
    }
    return close(d, 0.2);
  } },
  // Ágyú: torkolati csattanás, mély lökés, elguruló visszhang.
  agyu: { level: -23, gap: 0.12, make: (rng) => {
    const d = tone(clip(0.95), 0.6, glide(150, 46, 0.16), bump(0.004, 0.11), 2.2);
    breath(d, rng, 0.25, glide(1900, 320, 0.09), 0.7, (t) => 0.95 * bump(0.003, 0.03)(t));
    breath(d, rng, 0.85, glide(420, 150, 0.6), 0.8, (t) => 0.4 * bump(0.03, 0.17)(t), 0.03);
    return close(d, 0.2);
  } },
  // Elpendülő húr és egy suhanás.
  ij: { level: -27, gap: 0.09, make: (rng) => {
    const d = modes(clip(0.42), [[196, 0.9, 0.06], [294, 0.4, 0.045], [588, 0.22, 0.02]], 0.005);
    tone(d, 0.16, glide(330, 180, 0.06), bump(0.006, 0.03), 1.4);
    return breath(d, rng, 0.3, glide(1500, 3200, 0.2), 1.5, (t) => 0.42 * swell(0.28)(t), 0.02);
  } },
  // Penge penge ellen: hideg, nem harmonikus csengés éles éllel.
  csatt: { level: -26, gap: 0.1, make: (rng) => {
    const d = modes(clip(0.8), [[1180, 0.8, 0.14], [1873, 0.55, 0.11], [2710, 0.42, 0.08], [3890, 0.24, 0.05], [640, 0.3, 0.05]], 0.0015);
    return close(breath(d, rng, 0.09, glide(5200, 2400, 0.05), 0.9, (t) => 0.7 * bump(0.002, 0.012)(t)), 0.25);
  } },
  // Töltődő sugár: egyre magasabb, egyre gyorsabban lüktető zengés.
  sugar: { level: -24, gap: 2, make: (rng) => {
    const len = 1.85, d = clip(1.98), env = (t: number) => Math.min(1, t / 0.35) * Math.min(1, Math.max(0, len - t) / 0.25) * (0.72 + 0.28 * Math.sin(TAU * (5 + 6 * t) * t));
    for (const [n, ero] of [[1, 0.7], [1.005, 0.6], [2, 0.42], [3.01, 0.25]] as const) tone(d, len, (t) => n * C3 * (0.75 + 1.25 * (t / len) ** 1.6), (t) => ero * env(t), 2);
    return breath(d, rng, len, glide(300, 2600, len), 1.2, (t) => 0.5 * (t / len) * env(t));
  } },
  // Nagy robbanás: csattanás, mellkasi dörej, lehulló törmelék.
  bumm: { level: -21, gap: 0.22, make: (rng) => {
    const d = tone(clip(1.7), 1, glide(118, 34, 0.35), bump(0.006, 0.2), 2.4);
    breath(d, rng, 0.35, glide(2600, 380, 0.14), 0.6, (t) => bump(0.003, 0.05)(t));
    breath(d, rng, 1.6, glide(520, 120, 1.1), 0.7, (t) => 0.65 * bump(0.03, 0.3)(t), 0.03);
    for (let i = 0; i < 9; i++) { const at = 0.35 + i * 0.11 + rng.range(0, 0.06); breath(d, rng, 0.06, () => rng.range(500, 1500), 1.5, (t) => rng.range(0.1, 0.2) * bump(0.002, 0.014)(t), at); }
    return close(d, 0.3);
  } },
  // Hadidob: nagy bőr, mély test, rövid ütőcsattanás.
  hadidob: { level: -28, gap: 0, make: (rng) => {
    const d = tone(clip(0.6), 0.5, glide(128, 62, 0.09), bump(0.005, 0.1), 1.7);
    modes(d, [[96, 0.4, 0.09], [153, 0.22, 0.06], [221, 0.12, 0.04]], 0.003);
    return close(breath(d, rng, 0.07, glide(1500, 500, 0.04), 0.8, (t) => 0.5 * bump(0.003, 0.012)(t)), 0.15);
  } },
  // Sárkány: két elhangolt torok hördülése, amely üvöltésbe nyílik, aztán leesik.
  sarkany: { level: -21, gap: 1.6, make: (rng) => {
    const len = 1.75, d = clip(2), f = (t: number) => 74 * (1 + 1.5 * Math.sin(Math.PI * Math.min(1, t / 1.5)) ** 2) * (1 + 0.05 * Math.sin(TAU * 23 * t)), env = (t: number) => Math.min(1, t / 0.12) * Math.min(1, Math.max(0, len - t) / 0.5) * (0.7 + 0.3 * Math.sin(TAU * (31 + 6 * Math.sin(TAU * 1.3 * t)) * t));
    for (const [n, ero] of [[1, 0.6], [1.03, 0.5], [2, 0.6], [3.05, 0.5], [4.1, 0.34], [6, 0.2]] as const) tone(d, len, (t) => n * f(t), (t) => ero * env(t), 1.6);
    return close(breath(d, rng, len, (t) => 480 + 900 * Math.sin(Math.PI * Math.min(1, t / 1.5)), 0.9, (t) => 0.75 * env(t)), 0.3);
  } },
};
/** Ugyanaz a mag mindig ugyanazt adja, így amit lemértünk, az szól a gépen is. */
export function sample(effect: Effect): Clip {
  const { make, level } = SOUNDS[effect], d = close(make(new Rng(11 + EFFECTS.indexOf(effect)))), gain = 10 ** ((level - loudness(d)) / 20);
  return d.map((x) => x * gain) as Clip;
}

/** Amelyik esemény itt nem szerepel, az néma: hat játékosnál a kevesebb többet mond. A `hit` külön szabály szerint puffan (`world`). */
export const EVENT_SOUNDS: { [K in WorldEvent['type']]?: Effect } = { jump: 'hopp', fell: 'ki', out: 'ki', score: 'pont', boom: 'pukk', safe: 'hopp', drop: 'puff' };
export const FX_SOUNDS: { [K in `${ElementKind}-${ElementEvent['type']}`]?: Effect } = {
  'bumper-hit': 'pukk', 'rugo-launch': 'hopp', 'hordo-boom': 'pukk', 'akna-boom': 'pukk', 'fureszlap-hit': 'puff', 'gozfuvoka-launch': 'suhan',
};

const PRIORITY: readonly Effect[] = ['sarkany', 'kurt', 'sugar', 'bumm', 'agyu', 'csatt', 'ij', 'mutans', 'szalag', 'cuppan', 'dobb', 'dorges', 'ki', 'gong', 'ding', 'brekeg', 'puki', 'loccs', 'pont', 'ajto', 'pukk', 'puff', 'csipp', 'tikk', 'hopp', 'suhan'];
/** Két egyforma hosszúságú felvétel fájlonként. Lásd art/hang.py. */
export const PAIRS = ['pont', 'pukk', 'puff', 'suhan', 'ki', 'tikk', 'ding', 'ajto', 'hopp', 'csipp'] as const;
/** Ezek a feladvány részei, nem kísérőhangok: megkerülik a ritkítást. */
const FELADVANY: ReadonlySet<Effect> = new Set(PUKIK);
type Take = { buffer: AudioBuffer; offset: number; duration: number; gain: number };

/** A két felvétel hangereje külön igazodik a rövid jelekhez. */
export function pair(effect: Effect, buffer: AudioBuffer): Take[] {
  const size = Math.floor(buffer.length / 2), samples = buffer.getChannelData(0);
  const duration = size / buffer.sampleRate;
  return [0, 1].map((i) => {
    const data = samples.subarray(i * size, (i + 1) * size);
    let peak = 0;
    for (const x of data) peak = Math.max(peak, Math.abs(x));
    const gain = Math.min(.38 / Math.max(peak, .001), 10 ** ((SOUNDS[effect].level - loudness(data, buffer.sampleRate)) / 20));
    return { buffer, duration, offset: i * duration, gain };
  });
}

/** A közös ritmus- és veszélyjelzést nem nyomhatja el egy játékos mozdulata. */
export class Voices {
  private last = new Map<Effect, number>();
  private lastSignal = new Map<Effect, number>();
  private recent = -9;

  allow(effect: Effect, now: number, signal = false): number {
    const last = signal ? this.lastSignal : this.last;
    const since = now - (last.get(effect) ?? -9), { gap } = SOUNDS[effect];
    if (signal ? since < .10 : since < gap || now - this.recent < .32) return 0;
    this.recent = now;
    last.set(effect, now);
    return signal || since >= gap * 3 ? 1 : .68;
  }
}

/** Minden hang a laptopból szól. A böngésző csak az első kattintás vagy billentyű után engedi. */
export class Sound {
  muted = false;
  /** Változott, hogy szólhat-e a hang. */
  onchange: () => void = () => {};
  private ctx: AudioContext | null = null;
  private zene: Zene | null = null;
  private alap: Alaphang | null = null;
  private clips = new Map<Effect, Take[]>();
  private next = new Map<Effect, number>();
  private mode = '';
  private utem = -1;
  private lastBomb = -9;
  private practicing = false;
  private effects: GainNode | null = null;
  private fxLevel = 50;
  private voices = new Voices();
  private asked = false;
  /** Hány mp óta nem jött állapot. Számoljuk és nem órát nézünk, mert ha csak a kép akadt meg, attól még szóljon. */
  private idle = 0;

  /** A zene és az effektek külön csatornán jutnak a közös kimenetre. */
  async load(): Promise<void> {
    try { this.muted = localStorage.getItem('nema') === '1'; } catch { /* nem baj */ }
    try {
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const out = master(ctx);
      this.zene = new Zene(ctx, out);
      this.effects = ctx.createGain();
      this.effects.connect(out);
      this.alap = new Alaphang(ctx, this.effects);
      ctx.onstatechange = () => this.onchange();
      if (this.muted) void ctx.suspend();
    } catch { this.zene = null; return; } // Hangkártya nélkül is játszható.
    this.onchange();
    try {
      const fx = localStorage.getItem('effektek');
      if (fx && ['0', '25', '50', '75', '100'].includes(fx)) this.fxLevel = Number(fx);
      const saved = localStorage.getItem('zene');
      if (saved && ['0', '25', '50', '75', '100'].includes(saved)) this.zene.setVolume(Number(saved));
    } catch { /* privát ablak */ }
    this.effects.gain.value = this.fxLevel / 100;
    this.onchange();
    await Promise.all([this.zene.load(), this.loadPairs(this.ctx)]);
    this.alap?.load();
    // Ha a szerver leállt, vagy másik lapra váltottak, a zene és az alaphang se szóljon a semminek.
    const watch = setInterval(() => { if (++this.idle > 2) { this.zene?.tension(null); this.alap?.stop(); } }, 1000);
    (watch as { unref?: () => void }).unref?.();
  }
  /** Hibás vagy hiányzó WAV esetén csak az érintett jelzéshez kell tartalék. */
  private async loadPairs(ctx: AudioContext): Promise<void> {
    await Promise.all(EFFECTS.map(async (e) => {
      if (PAIRS.some(id => id === e)) {
        try {
          const res = await fetch('/hang/' + e + '.wav');
          if (res.ok) {
            const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
            this.clips.set(e, pair(e, buffer));
            return;
          }
        } catch { /* a szintetizált változat helyben is elkészül */ }
      }
      const d = sample(e), buffer = ctx.createBuffer(1, d.length, RATE);
      buffer.getChannelData(0).set(d);
      this.clips.set(e, [{ buffer, offset: 0, duration: buffer.duration, gain: 1 }]);
    }));
  }

  get effectVolume(): number { return this.fxLevel; }
  cycleEffects(): void {
    this.fxLevel = (this.fxLevel + 100) % 125;
    if (this.ctx) this.effects?.gain.setTargetAtTime(this.fxLevel / 100, this.ctx.currentTime, .02);
    try { localStorage.setItem('effektek', String(this.fxLevel)); } catch { /* privát ablak */ }
    this.onchange();
  }

  get volume(): number { return this.zene?.volume ?? 0; }
  cycleMusic(): void {
    this.zene?.setVolume((this.volume + 100) % 125);
    try { localStorage.setItem('zene', String(this.volume)); } catch { /* privát ablak */ }
    this.onchange();
  }

  /** Kell-e még egy kattintás, hogy szólhasson. */
  get locked(): boolean { return !!this.ctx && !this.muted && !this.asked && this.ctx.state !== 'running'; }
  /** Mennyire feszült a játék (lásd a protokollt). Minden állapotnál hívjuk. */
  tension(value: number | null): void {
    this.idle = 0;
    if (this.ctx?.state !== 'running') return;
    this.zene?.tension(value);
    // Ahol a csend is jel, ott a háttér is hallgat.
    if (value === null) this.alap?.stop(); else this.alap?.tart();
  }
  /** Bármelyik felhasználói mozdulatkor hívjuk: az elsőre indul, és ha a gép közben elhallgattatta, újra. */
  unlock(): void {
    if (!this.ctx || this.muted || this.ctx.state === 'running') return;
    this.ctx.resume().catch(() => { /* majd a következő mozdulatra */ });
    this.asked = navigator.userActivation?.hasBeenActive ?? true;
    this.onchange();
  }
  toggle(): void {
    this.muted = !this.muted;
    try { localStorage.setItem('nema', this.muted ? '1' : '0'); } catch { /* nem baj */ }
    if (this.muted) void this.ctx?.suspend(); else this.unlock();
    this.onchange();
  }

  /** Egy eseményhez egy hang. A két változat felváltva szól, a tempójel mindig pontos. */
  private play(effect: Effect, delay = 0, signal = false, ero = 1): void {
    const { ctx, effects } = this, takes = this.clips.get(effect);
    if (!ctx || !effects || this.muted || !this.fxLevel || !takes || ctx.state !== 'running') return;
    const loud = FELADVANY.has(effect) || effect === 'hadidob' ? ero : this.voices.allow(effect, ctx.currentTime, signal);
    if (!loud) return;
    // Az előjelzés elől a felzúgás is kitér. A futam záró csengője alatt viszont szólhat.
    if (signal && effect !== 'ding') this.alap?.elul();
    const index = this.next.get(effect) ?? 0, take = takes[index];
    this.next.set(effect, (index + 1) % takes.length);
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = take.buffer;
    source.playbackRate.value = signal ? 1 : .98 + .04 * Math.random();
    gain.gain.value = take.gain * loud * (this.practicing && !signal ? .6 : 1);
    source.connect(gain).connect(effects);
    source.start(ctx.currentTime + delay, take.offset, take.duration);
  }

  /** Új képernyő vagy új kör. */
  screen(match: MatchInfo): void {
    this.mode = match.mode;
    this.lastBomb = -9;
    this.practicing = match.screen === 'practice';
    this.voices = new Voices();
    this.zene?.screen(match);
    this.alap?.screen(match);
    if (match.screen === 'final' || match.screen === 'results') this.play('puff', .47);
  }
  /** Új alany pottyan a polcra. A `delay` az esés ideje. */
  join(_slot: number, delay: number): void { this.play('puff', delay); }
  /** Bejelentés: ez a játék elfajzott. */
  mutant(): void { this.play('mutans', 0, true); }
  /** Trutyi csapódott a képernyőre. */
  splat(): void { this.play('cuppan', 0, true); }
  /** Visszateker a biztonsági kamera. */
  tape(): void { this.play('szalag', 0, true); }
  /** Papírtrombita: a játszma győztesének és a lelőtt szerencsemalacnak. */
  horn(): void { this.play('duda', 0, true); }
  /** Tűzijáték: indul, kinyílik, vagy eltalál valakit. */
  rocket(what: 'indul' | 'nyilik' | 'talalt'): void { this.play(what === 'indul' ? 'suhan' : what === 'nyilik' ? 'pukk' : 'puff'); }
  /** A pálya változásai. Ami már az első képen így volt, az néma. */
  private reel=-1;
  /** A dob óráját követi. Átugráskor és késői csatlakozáskor sem marad ütemezett hang. */
  lottery(left:number|null){
    if(left===null){this.reel=-1;return}
    const u=1-Math.max(0,Math.min(1,(left-DRAW.result)/DRAW.spin));
    const at=Math.floor(16*(1-(1-u)**2));
    if(at!==this.reel&&at>0)this.play(at===16?'ding':'tikk');
    this.reel=at;
  }
  /** A nagy csata zenéje. Ha nem szólhat (hiányzik vagy le van véve), a hadidobok adják az ütemet. */
  csata(c: CsataState | null): void {
    const zenel = !!this.zene?.csata(this.ctx?.state === 'running' ? c : null);
    this.hadidob(c && !zenel && c.sz !== 'robban' && c.sz !== 'dij' ? c.ora : null, c?.sz === 'sugar');
  }
  /** A játék órájára járnak, a végső sugárnál gyorsabban. `null`: csend. */
  private hadidob(ora: number | null, gyors = false): void {
    if (ora === null) { this.utem = -1; return; }
    const n = Math.floor(ora * (gyors ? 6 : 4.4)), e = gyors ? [1, 0.45, 0.7, 0.45][n % 4] : [1, 0, 0, 0.45, 0.8, 0, 0.55, 0.45, 1, 0, 0.45, 0, 0.8, 0.45, 0.55, 0.7][n % 16];
    if (n === this.utem) return;
    this.utem = n;
    if (e) this.play('hadidob', 0, false, e);
  }
  board(before: BoardState | null, b: BoardState): void {
    if (!before) return;
    const fresh = b.phase !== before.phase;
    if (b.gains.length && JSON.stringify(b.gains) !== JSON.stringify(before.gains)) this.play(b.gains.some((g) => g.from !== null) ? 'ki' : 'pont', .7);
    if(fresh&&b.phase==='tusszentes'){this.play('suhan');this.play('loccs',.47)}
    if(fresh&&b.phase==='mutet')this.play('csipp');
    if (fresh && b.phase==='fog'){
      this.play('puff');this.play(b.tooth?'suhan':'ajto',.12);
      if(!b.tooth)this.play('pukk',.25);
    }
    if (fresh && b.phase === 'agy') this.play('ajto');
    if (fresh && b.phase === 'lepes') this.play('suhan');
    if (fresh && b.phase === 'esemeny' && b.event) {
      const organ = b.event.organ;
      if (organ === 'gyomor') { this.play('puff', 1.3); this.play('pukk', 3); this.play('loccs', 3.3); }
      else if (organ === 'szaj') { this.play('loccs', 1.4); this.play('puff', 2.5); }
      else { this.play('csipp', 1.4); this.play('puff', 2.7); }
    }
  }
  /** Koppan a kocka a tálcán. */
  knock(force: number): void { if (force > 0.42) this.play('tikk'); }
  /** Visszaszámlálás: '3', '2', '1', 'RAJT!'. A látható számmal egyszerre szól. */
  count(shown: string): void { if (shown) this.play(shown === 'RAJT!' ? 'ding' : 'tikk', 0, true); }
  /** Az utolsó öt másodperc: a hajrát a zene adja. */
  lastSeconds(_left: number): void {}
  /** Jégtáblák állapota előtte és utána: folyton repednek, ezért némák. */
  ice(_before: string, _now: string): void {}
  world(events: readonly WorldEvent[], fx: readonly ElementEvent[]): void {
    if (this.mode === 'gumikar') {
      // A kar, a találat és a hétköznapi fogás vizuális jelzés. Csak a két kivétel hallatszik.
      if (this.practicing) return;
      if (events.some(e => e.type === 'score' && e.points === LOOT.gold.points)) this.play('ding', 0, true);
      else if (this.ctx && this.ctx.currentTime - this.lastBomb >= 2 &&
          events.some(e => e.type === 'score' && e.points === LOOT.bomb.points)) {
        this.lastBomb = this.ctx.currentTime;
        this.play('pukk');
      }
      return;
    }
    if (events.some((e) => e.type === 'deliver')) this.alap?.felzug();
    // Egy elakadt képkocka után több is jöhet egyszerre, ezért mind szól, mielőtt a többi esemény közül választanánk.
    for (const e of events) if (e.cue && FELADVANY.has(e.cue)) this.play(e.cue, 0, true);
    const wanted = new Set<Effect>();
    for (const e of events) {
      if (e.cue && FELADVANY.has(e.cue)) continue;
      if (e.slot < 0 && e.type === 'cue' && e.cue) {
        this.play(e.cue, 0, true);
        return;
      }
      const sound = e.cue ?? EVENT_SOUNDS[e.type] ?? (e.type === 'hit' ? 'puff' : undefined);
      if (sound) wanted.add(sound);
    }
    for (const e of fx) {
      const sound = FX_SOUNDS[`${e.kind}-${e.type}`];
      if (sound) wanted.add(sound);
    }
    // Kiesés, pont vagy ütközés fontosabb a vele egy időben indított ugrásnál.
    const best = PRIORITY.find(e => wanted.has(e));
    if (best) this.play(best);
  }
}

/** Közös kimenet, puha plafonnal: így sosem torzít. */
export function master(ctx: BaseAudioContext): AudioNode {
  const shaper = ctx.createWaveShaper(), curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) curve[i] = squeeze(i / 512 - 1);
  shaper.curve = curve;
  shaper.connect(ctx.destination);
  return shaper;
}
