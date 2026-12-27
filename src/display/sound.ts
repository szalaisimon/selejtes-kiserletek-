import type { ElementEvent, ElementKind } from '../game/elements.ts';
import { Rng } from '../game/rng.ts';
import { EFFECTS, type Effect, type MatchInfo, type WorldEvent } from '../shared/protocol.ts';
import type { BoardState } from '../shared/palya.ts';
import { breath, bump, clip, close, loudness, marimba, midi, modes, RATE, squeeze, tone, type Clip } from './synth.ts';
import { Zene } from './zene.ts';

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
  /** A rövid jelzés kezdőhangja egy hármashangzaton belül. */
  chord?: number;
  make: (rng: Rng) => Clip;
}
/** A közös játékjelzések. */
export const SOUNDS: Record<Effect, Recipe> = {
  // Halkabb magas hang a gyakori pontszerzéshez.
  pont: { level: -25, gap: 0.30, chord: 0, make: (rng) => { const d = marimba(midi('C5'), rng, 0.6), high = marimba(midi('C6'), rng, 0.6); return d.map((x, i) => x + 0.32 * high[i]) as Clip; } },
  pukk: { level: -23, gap: 0.3, chord: 1, make: (rng) => breath(modes(tone(clip(0.3), 0.25, (t) => C5 * (1 - 0.55 * Math.exp(-t / 0.014)), bump(0.004, 0.035), 0.7), [[C4, 0.5, 0.04]], 0.004), rng, 0.05, () => 480, 0.9, (t) => 0.3 * bump(0.003, 0.008)(t)) },
  puff: { level: -24, gap: 0.35, make: (rng) => thud(clip(0.3), rng, 0, 1) },
  suhan: { level: -29, gap: 0.4, make: (rng) => breath(clip(0.32), rng, 0.3, (t) => 260 + 380 * Math.sin(Math.PI * Math.min(1, t / 0.3)), 1.7, swell(0.3)) },
  // Lecsúszik, és tompán megérkezik.
  ki: { level: -22.5, gap: 0.5, chord: 0, make: (rng) => {
    const d = tone(clip(0.85), 0.46, (t) => glide(C5 * 1.5, C4, 0.44)(t) * (1 + 0.05 * (t / 0.44) * Math.sin(TAU * 8 * t)), (t) => Math.min(1, t / 0.03) * Math.min(1, Math.max(0, 0.46 - t) / 0.06) * 0.42, 0.5);
    return modes(thud(d, rng, 0.52, 0.8), [[C4, 0.5, 0.07], [C3, 0.5, 0.08]], 0.005, 0.52);
  } },
  tikk: { level: -23.5, gap: 0.2, chord: 1, make: () => modes(clip(0.16), [[C5, 1, 0.022], [C4, 0.5, 0.025], [C5 * 2.76, 0.16, 0.008]], 0.003) },
  ding: { level: -22, gap: 0.6, chord: 0, make: () => modes(clip(2), [[C5, 0.8, 0.42], [C5 * 1.0025, 0.35, 0.5], [C4, 0.45, 0.35], [C5 * 4, 0.1, 0.16]], 0.007) },
  // Pfrrt, egy párna mögül.
  puki: { level: -24, gap: 0.8, chord: 0, make: (rng) => {
    const d = clip(0.55), f = (t: number) => C3 * (1.3 + 0.35 * Math.sin(Math.PI * Math.min(1, t / 0.4)) ** 2 - 0.25 * (t / 0.46));
    const env = (t: number) => Math.min(1, t / 0.02) * Math.min(1, Math.max(0, 0.46 - t) / 0.12) * (0.6 + 0.4 * Math.sin(TAU * (31 - 24 * t) * t));
    tone(d, 0.46, f, env, 3); tone(d, 0.46, (t) => 2 * f(t), (t) => 0.5 * env(t), 1);
    breath(d, rng, 0.46, () => 420, 1.2, (t) => 0.25 * swell(0.46)(t));
    for (let i = 0, a = 0, b = 0; i < d.length; i++) { a += (d[i] - a) * 0.24; d[i] = b += (a - b) * 0.24; }
    return d;
  } },
  ajto: { level: -26, gap: 0.8, make: (rng) => {
    const d = breath(clip(1.05), rng, 0.72, glide(210, 330, 0.7), 1.3, (t) => 0.5 * swell(0.72)(t));
    tone(d, 0.72, glide(92, 110, 0.7), (t) => 0.35 * swell(0.72)(t) * (0.75 + 0.25 * Math.sin(TAU * 11 * t)), 2.2);
    return thud(d, rng, 0.68, 0.8);
  } },
  hopp: { level: -27, gap: 0.25, chord: 0, make: () => tone(clip(0.2), 0.18, glide(C4 * 0.6, C4, 0.08), bump(0.012, 0.04), 0.8) },
  // Lüp-düp. Az első ütés eleje a pontos ütem, ezért nem dallamos és nem vár a zenére.
  dobb: { level: -24, gap: 0.12, make: (rng) => thud(thud(clip(0.5), rng, 0, 1), rng, 0.17, 0.6) },
  csipp: { level: -26, gap: 0.05, make: () => modes(clip(0.14), [[C5 * 1.5, 0.8, 0.03], [C5 * 3, 0.12, 0.012]], 0.003) },
  loccs: { level: -23, gap: 0.6, make: (rng) => breath(breath(clip(0.9), rng, 0.8, (t) => 300 + 500 * Math.exp(-t / 0.18), 0.8, (t) => Math.min(1, t / 0.04) * Math.exp(-t / 0.22)), rng, 0.8, (t) => 700 + 160 * Math.sin(TAU * 7 * t), 3, (t) => 0.35 * Math.min(1, t / 0.12) * Math.exp(-t / 0.25)) },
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

/** Ritkítás: ugyanaz a hang nem szól sűrűn, és negyed mp alatt legfeljebb három különböző fér el. */
export class Voices {
  private last = new Map<Effect, number>();
  private recent = [-9, -9, -9];
  /** Mennyire hangosan szólhat: 0, ha most nem. A gyorsan ismétlődő hang halkabb. */
  allow(effect: Effect, now: number): number {
    const since = now - (this.last.get(effect) ?? -9), { gap } = SOUNDS[effect];
    if (since < gap || now - this.recent[0] < 0.25) return 0;
    this.recent.shift(); this.recent.push(now);
    this.last.set(effect, now);
    return since < gap * 3 ? 0.7 : 1;
  }
}

/** Minden hang a laptopból szól. A böngésző csak az első kattintás vagy billentyű után engedi. */
export class Sound {
  muted = false;
  /** Változott, hogy szólhat-e a hang. */
  onchange: () => void = () => {};
  private ctx: AudioContext | null = null;
  private zene: Zene | null = null;
  private out: AudioNode | null = null;
  private clips = new Map<Effect, AudioBuffer>();
  private voices = new Voices();
  private asked = false;
  /** Hány mp óta nem jött állapot. Számoljuk és nem órát nézünk, mert ha csak a kép akadt meg, attól még szóljon. */
  private idle = 0;

  /** Betöltéskor, darabonként számolja ki a hangokat, hogy közben a kép se akadjon meg. */
  async load(): Promise<void> {
    try { this.muted = localStorage.getItem('nema') === '1'; } catch { /* nem baj */ }
    try {
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.zene = new Zene(ctx, this.out = master(ctx));
      ctx.onstatechange = () => this.onchange();
      if (this.muted) void ctx.suspend();
    } catch { this.zene = null; return; } // Hangkártya nélkül is játszható.
    this.onchange();
    try {
      const saved = localStorage.getItem('zene');
      if (saved && ['0', '25', '50', '75', '100'].includes(saved)) this.zene.setVolume(Number(saved));
    } catch { /* privát ablak */ }
    this.onchange();
    const music = this.zene.load(), work = this.build(this.ctx);
    for (let from = performance.now(); !work.next().done;) {
      if (performance.now() - from < (globalThis.document?.hidden ? 100 : 6)) continue;
      await new Promise((r) => setTimeout(r));
      from = performance.now();
    }
    await music;
    // Ha a szerver leállt, vagy másik lapra váltottak, a zene se szóljon a semminek.
    const watch = setInterval(() => { if (++this.idle > 2) this.zene?.tension(null); }, 1000);
    (watch as { unref?: () => void }).unref?.();
  }
  private *build(ctx: AudioContext): Generator<void> {
    for (const e of EFFECTS) {
      const d = sample(e), buffer = ctx.createBuffer(1, d.length, RATE);
      buffer.getChannelData(0).set(d);
      this.clips.set(e, buffer);
      yield;
    }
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
    if (this.ctx?.state === 'running') this.zene?.tension(value);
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

  /** A rövid játékjelzések közvetlenül az eseményt követik. */
  private play(effect: Effect, { delay = 0, step = 0, notes = 1, every = 0.085 } = {}): void {
    const { ctx, zene } = this, buffer = this.clips.get(effect);
    if (!ctx || !zene || !buffer || ctx.state !== 'running') return;
    const loud = this.voices.allow(effect, ctx.currentTime);
    if (!loud) return;
    // A zenével együtt erősödik, de kevésbé: csendben sem ugrik ki, a csúcson is hallatszik.
    const volume = loud * 10 ** ((8 * zene.level - 6) / 20);
    const at = ctx.currentTime + delay, { chord } = SOUNDS[effect];
    for (let i = 0; i < notes; i++) {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = chord === undefined ? 1 + (Math.random() - 0.5) * 0.08 : 2 ** ([0, 3, 7][(chord + step + i) % 3] / 12);
      gain.gain.value = volume * (1 - 0.15 * Math.random());
      source.connect(gain).connect(this.out!);
      source.start(at + i * every);
    }
  }

  /** Új képernyő vagy új kör. */
  screen(match: MatchInfo): void {
    this.zene?.screen(match);
    if (match.screen === 'final' || match.screen === 'results') this.play('puff', { delay: 0.47 });
  }
  /** Új alany pottyan a polcra. A `delay` az esés ideje. */
  join(slot: number, delay: number): void { this.play('pukk', { delay, step: slot }); }
  /** A pálya változásai. Ami már az első képen így volt, az néma. */
  board(before: BoardState | null, b: BoardState): void {
    if (!before) return;
    const fresh = b.phase !== before.phase;
    if (b.gains.length && JSON.stringify(b.gains) !== JSON.stringify(before.gains)) this.play(b.gains.some((g) => g.from !== null) ? 'ki' : 'pont', { delay: 0.7, notes: 2 });
    if (fresh && b.phase === 'agy') { this.play('ajto'); this.play('ding', { notes: 4, every: 0.55, delay: 0.5 }); }
    if (fresh && b.phase === 'lepes') this.play('suhan');
  }
  /** Koppan a kocka a tálcán. */
  knock(force: number): void { if (force > 0.25) this.play('tikk'); }
  /** Visszaszámlálás: '3', '2', '1', 'RAJT!'. A látható számmal egyszerre szól. */
  count(shown: string): void { if (shown) this.play(shown === 'RAJT!' ? 'ding' : 'tikk'); }
  /** Az utolsó öt másodperc: a hajrát a zene adja. */
  lastSeconds(_left: number): void {}
  /** Jégtáblák állapota előtte és utána: folyton repednek, ezért némák. */
  ice(_before: string, _now: string): void {}
  world(events: readonly WorldEvent[], fx: readonly ElementEvent[]): void {
    const wanted = new Set<Effect>();
    let points = 1, hit = false;
    for (const e of fx) { const s = FX_SOUNDS[`${e.kind}-${e.type}`]; if (s) wanted.add(s); }
    for (const e of events) {
      // A sima ütés csak akkor szól, ha nem lett nagyobb következménye.
      if (e.type === 'hit' && !e.cue) { hit = true; continue; }
      const s = e.cue ?? EVENT_SOUNDS[e.type];
      if (s) wanted.add(s);
      if (s === 'pont') points = Math.max(points, e.points ?? 1);
    }
    if (hit && !wanted.size) wanted.add('puff');
    for (const s of wanted) this.play(s, s === 'pont' ? { notes: points > 2 ? 2 : 1 } : undefined);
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
