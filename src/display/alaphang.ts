import { Rng } from '../game/rng.ts';
import type { MatchInfo } from '../shared/protocol.ts';
import { breath, bump, clip, loudness, RATE, tone, type Clip } from './synth.ts';

const TAU = Math.PI * 2;
/** Ennyi mp-ben úszik össze az ismétlés vége az elejével. */
const VARRAT = 0.6;
/** Hézagmentes kör: a túlnyúló vég az elejébe olvad, így az ismétlésnél nincs se kattanás, se lyuk. */
function kor(d: Clip): Clip {
  const x = Math.round(VARRAT * RATE), n = d.length - x, out = d.slice(0, n);
  for (let i = 0; i < x; i++) {
    const k = i / x * Math.PI / 2;
    out[i] = d[i] * Math.sin(k) + d[n + i] * Math.cos(k);
  }
  return out;
}

const swell = (u: number) => Math.sin(Math.PI * Math.min(1, u)) ** 2;

interface Recept {
  /** Hangerő dB-ben (lásd `loudness`). A leghalkabb jelzésnél is jóval lejjebb. */
  level: number;
  /** Efölött tompít. Egy `deliver` eseménynél `zug` a hangerő szorzója és a kinyíló szűrő határa. */
  tompa: number;
  zug: readonly [ero: number, hz: number];
  make: (rng: Rng) => Clip;
}
/** Csak két játéknak van: a többinél a csend és a zene többet ér. */
export const ALAPHANGOK = {
  // Esti tópart: két tücsök felelget, alattuk alig hallhatóan mozdul a víz.
  beka: { level: -41, tompa: 6000, zug: [1, 6000], make: (rng) => {
    const hossz = 9.6, d = clip(hossz + VARRAT);
    breath(d, rng, hossz + VARRAT, (t) => 380 + 90 * Math.sin(TAU * 0.23 * t), 0.8, (t) => 0.012 + 0.005 * Math.sin(TAU * 0.31 * t));
    for (const [hz, ero, elso, koz] of [[3150, 0.3, 0.5, 1.6], [2720, 0.17, 1.25, 2.4]])
      // A körbe pontosan belefér a sorozat, ezért a varratnál sem botlik meg.
      for (let at = elso; at < hossz - 0.6; at += koz) {
        const f = hz * rng.range(0.99, 1.01), e = ero * rng.range(0.75, 1), start = at + rng.range(0, 0.12);
        for (let j = 0; j < 4; j++) tone(d, 0.075, () => f, (t) => e * (0.6 + 0.13 * j) * bump(0.014, 0.013)(t), 0, start + j * 0.062);
      }
    return kor(d);
  } },
  // Lelátó: sok távoli torok, külön szótagritmusban, szavak nélkül. Alul tompa moraj, felzúgáskor kinyílik.
  kerek: { level: -38, tompa: 650, zug: [1.9, 2600], make: (rng) => {
    const hossz = 8, d = clip(hossz + VARRAT);
    breath(d, rng, hossz + VARRAT, () => 300, 0.7, (t) => 0.2 + 0.07 * Math.sin(TAU * 0.25 * t));
    for (let i = 0; i < 14; i++) {
      const hz = 330 * 2 ** (i / 6), ero = 0.55 / (1 + i / 9);
      // Kis csoportok fel-felhangzó, szótagokra tagolt mormogása.
      for (let at = rng.range(0, 0.8); at < hossz; at += rng.range(0.5, 1.3)) {
        const len = rng.range(0.5, 1.1), e = ero * rng.range(0.4, 1), tempo = rng.range(3, 5.5), v = rng.range(0.85, 1.18);
        breath(d, rng, len, (t) => hz * (1 + (v - 1) * t / len), 6, (t) => e * swell(t / len) * (0.4 + 0.6 * Math.sin(Math.PI * tempo * t) ** 2), at);
      }
    }
    return kor(d);
  } },
} satisfies Record<string, Recept>;
export type Hely = keyof typeof ALAPHANGOK;
export function alaphang(hely: Hely): Clip {
  const { make, level }: Recept = ALAPHANGOK[hely], d = make(new Rng(71)), gain = 10 ** ((level - loudness(d)) / 20);
  return d.map((x) => x * gain) as Clip;
}

/** A helyszín halk alaphangja az effektcsatornán. A játékjelzések ritkításába nem szól bele, helyet nem vesz el tőlük. */
export class Alaphang {
  private readonly buffers = new Map<Hely, AudioBuffer>();
  private hely: Hely | null = null;
  private szint = 1;
  /** Volt felzúgás a legutóbbi jelzés óta. */
  private zugott = false;
  private szol: { source: AudioBufferSourceNode; gain: GainNode; tompa: BiquadFilterNode; szint: number } | null = null;

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) {}

  /** Új képernyő. Ugyanabban a játékban a próbától a meccs végéig folyamatos, minden másnál azonnal elhallgat. */
  screen({ screen, mode }: MatchInfo): void {
    const jatek = screen === 'practice' || screen === 'countdown' || screen === 'play';
    const hely = jatek && mode in ALAPHANGOK ? mode as Hely : null;
    if (hely !== this.hely) this.stop();
    this.hely = hely;
    this.szint = screen === 'practice' ? 0.6 : 1;
  }
  /** Minden állapotnál hívjuk, amíg a játék él és szólhat. */
  tart(): void {
    const { ctx, hely, szint } = this;
    if (!hely) return;
    if (!this.szol) {
      const source = ctx.createBufferSource(), gain = ctx.createGain(), tompa = ctx.createBiquadFilter();
      gain.gain.value = 0;
      tompa.type = 'lowpass'; tompa.frequency.value = ALAPHANGOK[hely].tompa;
      source.buffer = this.buffer(hely); source.loop = true;
      source.connect(tompa).connect(gain).connect(this.out);
      source.start(ctx.currentTime);
      this.szol = { source, gain, tompa, szint: 0 };
    }
    if (this.szol.szint === szint) return;
    this.szol.szint = szint;
    this.szol.gain.gain.setTargetAtTime(szint, ctx.currentTime, 0.5);
  }
  /** Valaki célba ért: a lelátó felzúg, aztán visszaül. */
  felzug(): void {
    const { szol, hely, ctx } = this;
    if (!szol || !hely) return;
    this.zugott = true;
    const { tompa, zug: [ero, hz] } = ALAPHANGOK[hely];
    for (const [param, fent, lent] of [[szol.gain.gain, szol.szint * ero, szol.szint], [szol.tompa.frequency, hz, tompa]] as const) {
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(fent, ctx.currentTime, 0.12);
      param.setTargetAtTime(lent, ctx.currentTime + 1.1, 0.6);
    }
  }
  /** Jelzés szól: a zúgás azonnal helyet ad neki. */
  elul(): void {
    const { szol, hely, ctx } = this;
    if (!szol || !hely || !this.zugott) return;
    this.zugott = false;
    for (const [param, lent] of [[szol.gain.gain, szol.szint], [szol.tompa.frequency, ALAPHANGOK[hely].tompa]] as const) {
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(lent, ctx.currentTime, 0.02);
    }
  }
  /** Húsz ezredmásodpercnyi lecsengés: azonnalinak hallatszik, de nem kattan. */
  stop(): void {
    const { szol, ctx } = this;
    if (!szol) return;
    this.szol = null;
    this.zugott = false;
    szol.gain.gain.cancelScheduledValues(ctx.currentTime);
    szol.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
    szol.source.stop(ctx.currentTime + 0.06);
  }

  /** Betöltéskor előre elkészül, hogy a játék elején ne akadjon meg a kép. */
  load(): void { for (const hely of Object.keys(ALAPHANGOK) as Hely[]) this.buffer(hely); }
  private buffer(hely: Hely): AudioBuffer {
    let buffer = this.buffers.get(hely);
    if (!buffer) {
      const d = alaphang(hely);
      buffer = this.ctx.createBuffer(1, d.length, RATE);
      buffer.getChannelData(0).set(d);
      this.buffers.set(hely, buffer);
    }
    return buffer;
  }
}
