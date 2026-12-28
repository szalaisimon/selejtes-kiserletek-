import { lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
import { blocks, sweep } from './state.ts';
export interface KarateState extends Clock {
  kind: 'karate';
  misses: number[];
  hits: number[];
  frozenNow: boolean[];
}
export class Karate extends Rounds<KarateState> {
  protected readonly rounds = 10;
  protected readonly seconds = 3;
  protected readonly showFor = 1.65;
  protected double = false;
  private misses: number[];
  private hits: number[];
  private frozenNow: boolean[] = [];
  private targets: number[] = [];
  constructor(arena: Arena) {
    super(arena);
    this.misses = arena.actors.map(() => 0);
    this.hits = this.misses.slice();
    this.prepare();
  }
  spawn(i: number) {
    return { x: lineup(this.arena, 3)[i], z: -0.65, angle: 0 };
  }
  protected active(i: number) {
    return super.active(i) && this.misses[i] < 3;
  }
  protected finishEarly() {
    return !this.misses.some((_, i) => this.active(i));
  }
  protected prepare() {
    this.targets = this.arena.actors.map((_, i) =>
      Math.round(sweep(this.round) * 1.5 + this.arena.rng.range(-1, 1) * szint(this.arena, i, 217, 139, 100))
    );
    this.hits.fill(0);
    this.frozenNow = this.hits.map(() => false);
  }
  protected valid(v: number[]) {
    return v.length === 1 && Number.isInteger(v[0]) && v[0] >= 0 && v[0] <= 3000 && v[0] <= this.t * 1000 + 120;
  }
  protected think(i: number) {
    if (this.t * 1000 >= this.targets[i]) this.submit(i, this.of, [this.targets[i]]);
  }
  protected settle() {
    this.cue('suhan');
    this.hits = this.answers.map((v, i) => {
      if (!this.active(i)) return 0;
      const n = v ? blocks(this.round, v[0]) : 0;
      if (!n && ++this.misses[i] === 3) this.frozenNow[i] = true;
      return n;
    });
    this.pay(this.hits);
  }
  step(dt: number) {
    const before = this.t;
    super.step(dt);
    if (this.phase !== 'reveal') return;
    if (before < 0.26 && this.t >= 0.26) this.cue(this.hits.some(Boolean) ? 'puff' : 'pukk');
    if (before < 0.49 && this.t >= 0.49) {
      this.frozenNow.forEach((frozen, slot) => {
        if (frozen) this.arena.emit({ type: 'out', slot, cue: 'ki' });
      });
    }
  }
  state(): KarateState {
    return { ...this.clock(), kind: 'karate', hits: this.hits, frozenNow: this.frozenNow, misses: this.misses };
  }
}
