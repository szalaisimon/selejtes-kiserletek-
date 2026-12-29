import { beaten, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
import { csomag, DARAB, foltok, initial, LAPOK, SAR, sum, vehicles } from './state.ts';
export interface MosodaState extends Clock {
  kind: 'mosoda';
  wash: number[][];
  /** Milyen kocsi, milyen koszosan: a `kibont` bontja szét. */
  kosz: number;
}
export class Mosoda extends Rounds<MosodaState> {
  protected seconds = 12;
  protected rounds = 3;
  protected showFor = 2.7;
  protected live = true;
  private rubbed: number[][] = [];
  private next: number[] = [];
  private plan: number[][] = [];
  private dirt: number[] = [];
  private hol: number[][] = [];
  private readonly kocsik: number[];
  private lap = 0;
  constructor(arena: Arena) {
    super(arena);
    this.kocsik = arena.rng.shuffle(vehicles.map((_, i) => i));
    this.prepare();
  }
  protected prepare() {
    this.lap = this.arena.rng.int(0, LAPOK - 1);
    this.hol = foltok(this.parameter());
    this.dirt = initial(this.parameter());
    this.next = this.arena.actors.map(() => 0);
    this.rubbed = this.next.map(() => this.dirt.map(() => -1));
    this.plan = this.next.map(() => [0, 50, 80, ...this.dirt]);
  }
  protected parameter() {
    return csomag(this.round + (this.arena.mutans ? SAR : 0), this.kocsik[this.round], this.lap);
  }
  spawn(i: number) {
    const slots = this.arena.actors.map((_, j) => j).filter(this.arena.playing),
      idx = slots.indexOf(i);
    const cols = Math.ceil(slots.length / (slots.length > 3 ? 2 : 1));
    const row = idx >= cols,
      width = row ? slots.length - cols : cols;
    return { x: ((idx % cols) - (width - 1) / 2) * 6.45, z: (slots.length <= 3 ? 0 : row ? 3.5 : -3.5) - 2.15, angle: 0 };
  }
  protected valid(v: number[], i: number, partial: boolean) {
    const [ms, x, y, ...dirt] = v;
    return (
      v.length === DARAB + 3 &&
      v.every(Number.isInteger) &&
      x >= 0 &&
      x <= 100 &&
      y >= 0 &&
      y <= 100 &&
      ms >= 0 &&
      ms <= Math.min(12000, this.t * 1000 + 120) &&
      dirt.every((q, j) => {
        const removed = this.dirt[j] - q;
        return q >= 0 && removed >= 0 && (!removed || ms >= this.hol[j][2] + (removed - 1) * 180);
      }) &&
      (partial || this.t >= 11.87)
    );
  }
  protected think(i: number) {
    if (this.t < this.next[i] && this.t < 11.98) return;
    const a = this.plan[i],
      rng = this.arena.rng;
    const left = a.flatMap((n, j) =>
      j >= 3 && n > 0 && this.t * 1000 >= this.hol[j - 3][2] && this.t - this.rubbed[i][j - 3] >= 0.18 ? [j] : []
    );
    if (left.length) {
      const j = rng.pick(left);
      this.rubbed[i][j - 3] = this.t;
      a[j]--;
      a[0] = Math.round(this.t * 1000);
      a[1] = this.hol[j - 3][0] + rng.int(-3, 3);
      a[2] = this.hol[j - 3][1] + rng.int(-3, 3);
    }
    this.next[i] = this.t + rng.range(0.55, 1.45) * szint(this.arena, i, 0.245, 0.229, 0.218);
    this.submit(i, this.of, a, this.t < 11.98);
  }
  protected settle() {
    this.cue('loccs');
    this.pay(
      beaten(this.answers.map((v, i) => (!this.active(i) ? null : !v ? -1 : sum(this.dirt) - sum(v.slice(3)) - v[0] / 13000)))
    );
  }
  step(dt: number) {
    const before = this.t;
    super.step(dt);
    if (this.phase === 'active' && [2.6, 5.2, 9.2].some((at) => before < at && this.t >= at)) this.cue('loccs');
    if (this.phase === 'active' && before < 8 && this.t >= 8) this.cue('puki');
  }
  state(): MosodaState {
    return {
      ...this.clock(),
      kind: 'mosoda',
      kosz: this.parameter(),
      wash: this.answers.map((v, i) => v ?? (this.phase === 'active' ? this.preview[i] : null) ?? [0, 50, 80, ...this.dirt]),
    };
  }
}
