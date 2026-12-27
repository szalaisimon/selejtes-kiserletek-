import { beaten, lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';

export interface KerekState extends Clock {
  kind: 'kerek';
  runners: number[][];
}
export class Kerek extends Rounds<KerekState> {
  protected readonly seconds = 20;
  protected readonly showFor = 3;
  protected readonly rounds = 3;
  protected live = true;
  private speeds: number[] = [];
  constructor(arena: Arena) {
    super(arena);
    this.prepare();
  }
  spawn(i: number) {
    return { x: -10, z: lineup(this.arena, this.arena.actors.filter((_, j) => this.active(j)).length > 4 ? 2.54 : 3.64)[i], angle: 1.35 };
  }
  protected prepare() {
    this.speeds = this.arena.actors.map((_, i) => this.arena.rng.range(0.79, 1.24) * szint(this.arena, i, 4.15, 5.25, 6.1));
  }
  protected valid(v: number[], i: number, partial: boolean) {
    const [n, at, side, until] = v;
    return (
      v.length === 4 &&
      v.every(Number.isInteger) &&
      n >= 0 &&
      n <= 80 &&
      at >= (n - 1) * 32 &&
      at >= 0 &&
      at <= 20000 &&
      at <= this.t * 1000 + 120 &&
      (n === 0 ? side === 0 && at === 0 : Math.abs(side) === 1) &&
      until >= 0 &&
      until <= 20600 &&
      until <= this.t * 1000 + 720 &&
      (partial ? n < 80 : n === 80 || this.t >= 19.87)
    );
  }
  protected think(i: number) {
    const speed = this.speeds[i],
      n = Math.min(80, Math.floor(speed * (this.t + 1 / 60)));
    if (n === this.preview[i]?.[0] && this.t < 19.98) return;
    const v = [n, Math.min(20000, Math.round((n * 1000) / speed)), n === 0 ? 0 : n % 2 ? 1 : -1, 0];
    this.submit(i, this.of, v, n < 80 && this.t < 19.98);
  }
  protected settle() {
    this.cue('ding');
    this.pay(beaten(this.answers.map((v, i) => (!this.active(i) ? null : !v ? -1 : v[0] === 80 ? 81 - v[1] / 21000 : v[0]))));
  }
  state(): KerekState {
    const runners = this.answers.map((v, i) => v ?? (this.phase === 'active' ? this.preview[i] : null) ?? [0, 0, 0, 0]);
    return { ...this.clock(), kind: 'kerek', runners };
  }
  step(dt: number) {
    super.step(dt);
    this.arena.actors.forEach((a, i) => {
      const v = this.answers[i] ?? this.preview[i];
      a.x = -10 + (v?.[0] ?? 0) * 0.25;
      a.y = 0.24;
    });
  }
}
