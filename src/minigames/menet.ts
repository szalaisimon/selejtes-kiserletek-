import type { Effect, Turn } from '../shared/protocol.ts';
import { award, clamp01 } from './kozos.ts';
import type { Arena, Rules } from './rules.ts';

/** Menetóra másodpercben. Telefonról kizárólag helyi időtartam jöhet, ezredmásodpercben. */
export interface Clock {
  round: number;
  phase: 'active' | 'reveal' | 'count';
  t: number;
}
export abstract class Rounds<S extends Clock> implements Rules<S> {
  protected round = 0;
  protected phase: Clock['phase'] = 'active';
  protected t = 0;
  protected ended = false;
  private readonly serial: number;
  protected readonly answers: (number[] | null)[];
  protected readonly preview: (number[] | null)[];
  private readonly humans: boolean[];
  protected abstract readonly rounds: number;
  protected abstract readonly seconds: number;
  protected abstract readonly showFor: number;
  protected double = true;
  protected live = false;
  protected constructor(protected readonly arena: Arena) {
    this.serial = arena.rng.int(0, 0x7fffffff);
    this.answers = arena.actors.map(() => null);
    this.preview = this.answers.slice();
    this.humans = arena.actors.map((_, i) => !arena.isBot(i));
  }
  get done() {
    return this.ended;
  }
  protected get last() {
    return this.round === this.rounds - 1;
  }
  protected get factor() {
    return this.last && this.double ? 2 : 1;
  }
  protected get of() {
    return this.serial + '.' + this.round;
  }
  get count() {
    return this.phase === 'count' ? Math.ceil(-this.t) : null;
  }
  get tension() {
    return this.phase === 'active' ? 0.22 + 0.78 * clamp01(this.t / this.seconds) : 0.15;
  }
  protected clock(): Clock {
    return { round: this.round, phase: this.phase, t: this.t };
  }
  protected active(i: number) {
    return this.arena.playing(i);
  }
  protected parameter() {
    return 0;
  }
  protected prepare() {}
  protected finishEarly() {
    return false;
  }
  protected cue(cue: Effect, slot = -1) {
    this.arena.emit({ type: 'cue', slot, cue });
  }
  protected abstract valid(v: number[], i: number, partial: boolean): boolean;
  protected abstract settle(): void;
  protected abstract think(i: number, dt: number): void;
  abstract state(): S;

  /** Csak a hely saját telefonjának, a nyilvános állapotba ez nem kerül. */
  phoneTurn(i: number): Turn {
    const status = this.phase !== 'active' ? 'wait' : !this.active(i) ? 'out' : this.answers[i] ? 'sent' : 'go';
    return {
      of: this.of,
      status,
      round: this.round,
      param: this.parameter(),
      duration: this.seconds * 1000,
      elapsed: Math.max(0, Math.round(this.t * 1000)),
      saved: this.answers[i] ?? this.preview[i] ?? [],
    };
  }
  submit(i: number, of: string, v: number[], partial = false) {
    if (this.done || this.phase !== 'active' || this.t >= this.seconds + 0.7 || of !== this.of || !this.active(i) || this.answers[i]) return;
    if ((partial && !this.live) || !Array.isArray(v) || v.length > 64 || !v.every(Number.isFinite) || !this.valid(v, i, partial)) return;
    if (!this.arena.isBot(i)) this.humans[i] = true;
    if (partial) this.preview[i] = v.slice();
    else this.answers[i] = v.slice();
  }
  bot(i: number, dt: number) {
    if (this.phase === 'active' && this.t < this.seconds && this.active(i) && !this.humans[i] && !this.answers[i]) this.think(i, dt);
  }
  protected pay(points: number[]) {
    award(
      this.arena,
      points.map((p, i) => (this.active(i) ? p * this.factor : 0))
    );
  }
  step(dt: number) {
    if (this.done) return;
    this.t += dt;
    if (this.phase === 'active') {
      if (this.t < this.seconds + 0.7 && !this.answers.every((v, i) => !this.active(i) || v !== null)) return;
      this.phase = 'reveal';
      this.t = 0;
      this.settle();
    } else if (this.phase === 'reveal' && this.t >= this.showFor) {
      if (this.last || this.finishEarly()) {
        this.ended = true;
        return;
      }
      this.round++;
      this.t = this.factor === 2 ? -3.8 : -3;
      this.phase = 'count';
      this.answers.fill(null);
      this.preview.fill(null);
      this.prepare();
    } else if (this.phase === 'count' && this.t >= -1e-8) {
      this.phase = 'active';
      this.t = 0;
    }
  }
}
