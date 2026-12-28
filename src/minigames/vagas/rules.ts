import { award, lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
import { area, clip, measure } from './area.ts';
import { labels, shape, type Polygon } from './shape.ts';
export type Result = { i: number; v: number[]; sizes: number[]; perfect: boolean; points: number; error: number };
export interface VagasState extends Clock {
  kind: 'vagas';
  angle: number;
  objectId: number;
  revealed: Result[];
  result?: Result;
  progress: number;
  interval: number;
}
export class Vagas extends Rounds<VagasState> {
  protected seconds = 8;
  protected rounds = 5;
  protected get showFor() {
    return this.order.length ? (this.order.length - 1) * this.interval + 3.32 : 1.6;
  }
  private readonly deck: number[];
  private angle = 0;
  private object: Polygon = [];
  private order: Result[] = [];
  private targets: number[] = [];
  private paid = 0;
  constructor(arena: Arena) {
    super(arena);
    const pool = labels.map((_, i) => i).filter((i) => i !== 4);
    this.deck = [...arena.rng.shuffle(pool).slice(0, 4), 4];
    this.prepare();
  }
  spawn(i: number) {
    return { x: lineup(this.arena, 2.65)[i], z: 3.64, angle: 0 };
  }
  protected prepare() {
    this.angle = this.arena.rng.int(-175, 175);
    this.object = shape(this.deck[this.round], this.angle);
    this.order = [];
    this.paid = 0;
    // A botok ugyanazt a függőleges célt becsülik meg eltérő hibával.
    this.targets = (this.last ? [1 / 3, 2 / 3] : [0.5]).map((f) => {
      let lo = 0,
        hi = 100;
      for (let j = 0; j < 16; j++) {
        const x = (lo + hi) / 2;
        if (area(clip(this.object, [x, 0, x, 100], -1)) < area(this.object) * f) lo = x;
        else hi = x;
      }
      return lo;
    });
  }
  phoneTurn(i: number) {
    return { ...super.phoneTurn(i), objectId: this.deck[this.round] };
  }
  protected parameter() {
    return this.angle;
  }
  protected valid(v: number[]) {
    return !!measure(this.object, v, this.last);
  }
  protected think(i: number) {
    if (this.t < 3.6) return;
    const deviation = szint(this.arena, i, 7, 4, 2.45);
    this.submit(
      i,
      this.of,
      this.targets.flatMap((x) => {
        const u = x + this.arena.rng.range(-deviation, deviation);
        return [u, 1, u, 99];
      })
    );
  }
  protected settle() {
    this.order = this.answers
      .flatMap((v, i) => {
        if (!v || !this.active(i)) return [];
        const result = measure(this.object, v, this.last)!;
        return [{ i, v, ...result, points: Math.round(result.points * this.factor * 100) / 100 }];
      })
      .sort((a, b) => b.error - a.error);
    this.cue('suhan');
  }
  private get interval() {
    return Math.min(1.09, 2.76 / Math.max(1, this.order.length - 1));
  }
  step(dt: number) {
    super.step(dt);
    if (this.phase !== 'reveal' || this.paid >= this.order.length || this.t < this.paid * this.interval + 0.43) return;
    const r = this.order[this.paid++];
    this.cue(r.perfect ? 'ding' : 'csipp');
    if (this.active(r.i)) {
      award(
        this.arena,
        this.answers.map((_, j) => (j === r.i ? r.points : 0))
      );
    }
  }
  state(): VagasState {
    const index = Math.min(this.order.length - 1, Math.floor(this.t / this.interval));
    const revealed = this.phase === 'reveal' ? this.order.slice(0, index + 1) : [];
    return {
      ...this.clock(),
      kind: 'vagas',
      angle: this.angle,
      objectId: this.deck[this.round],
      revealed,
      interval: this.interval,
      progress: Math.min(1, this.t / this.interval - index),
      ...(revealed.length ? { result: revealed.at(-1) } : {}),
    };
  }
}
