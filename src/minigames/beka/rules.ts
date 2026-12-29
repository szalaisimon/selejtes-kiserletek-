import type { Action } from '../../shared/protocol.ts';
import { award, lineup, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';

export const swaps = [4, 6, 8, 10, 12];
/** Egy csere hossza mp-ben. Az első menet a leglassabb, az utolsó még éppen követhető. */
export const pace = (r: number) => 0.39 - r * 0.028;
/** Ennyit pihennek a maszkok minden csere végén, a csere idején belül: ettől válik el szemmel az egyik csere a másiktól. */
export const REST = 0.05;
/** Az átszökés: a két maszk megemelkedik, a béka `from`-kor ugrik, `to`-kor ér földet, aztán a maszkok lecsapódnak. */
export const HOP = { from: 0.34, to: 0.62, end: 1.05 };
/** A leleplezés: a tévedők békái egymás után pattannak ki, `gap` mp-enként. */
export const LEAP = { from: 0.34, fly: 0.36, gap: 0.07 };
/** A brekegés: `show` és `reveal` a fázis elejétől, `head` a fejre érkezéstől. A kijelzőn ekkor fújódik fel a torokzsák. */
export const CROAK = { show: 0.42, reveal: 0.16, head: 0.3 };
export interface BekaState {
  kind: 'beka';
  round: number;
  phase: 'show' | 'swap' | 'jump' | 'pick' | 'reveal' | 'count';
  t: number;
  from: number;
  to: number;
  frog: number;
  picks: number[];
}

/** A sorszámok az asztalon maradnak. Csak az aktuális csere két helye mozog. */
export class Beka implements Rules<BekaState> {
  private phase: BekaState['phase'] = 'show';
  private t = 0;
  private round = 0;
  private n = 0;
  private lastPair = -1;
  private from = 0;
  private to = 0;
  private frog: number;
  private picks: number[];
  private wait: number[];
  constructor(private readonly arena: Arena) {
    this.frog = arena.rng.int(0, 3);
    this.picks = arena.actors.map(() => -1);
    this.wait = this.picks.slice();
  }
  spawn(i: number) {
    return { x: lineup(this.arena, 2.7)[i], z: 4.5, angle: 0 };
  }
  get done() {
    return this.round === 5;
  }
  get count() {
    return this.phase === 'count' ? Math.ceil(3 + (this.round === 4 ? 0.8 : 0) - this.t) : null;
  }
  get tension() {
    return this.phase === 'swap' ? 0.5 + this.round * 0.1 : this.phase === 'pick' ? 0.85 : 0.2;
  }
  controls(i: number) {
    if (this.picks[i] < 0) return null;
    return {
      stick: false,
      buttons: (['v1', 'v2', 'v3', 'v4'] as const).map((action, j) => ({
        action,
        label: String(j + 1),
        on: j === this.picks[i],
      })),
    };
  }
  press(i: number, a: Action, late = 0) {
    const j = ['v1', 'v2', 'v3', 'v4'].indexOf(a);
    if (this.phase === 'pick' && this.t - late < 5 && j >= 0 && this.arena.playing(i)) this.picks[i] = j;
  }
  bot(i: number, dt: number) {
    if (this.phase !== 'pick' || this.picks[i] >= 0 || (this.wait[i] -= dt) > 0) return;
    const rng = this.arena.rng;
    this.picks[i] = rng.chance(szint(this.arena, i, 0.48, 0.8, 0.99) - this.round * 0.055)
      ? this.frog
      : (this.frog + rng.int(1, 3)) % 4;
  }
  private enter(phase: BekaState['phase']) {
    this.t = 0;
    this.phase = phase;
    this.arena.emit({
      type: 'cue',
      slot: -1,
      cue: phase === 'swap' ? 'suhan' : phase === 'reveal' ? 'pukk' : 'csipp',
    });
  }
  /** Hang pontosan akkor, amikor a kijelzőn is történik. */
  private at(dt: number, when: number, cue: 'hopp' | 'puff' | 'loccs' | 'brekeg') {
    if (this.t >= when && this.t - dt < when) this.arena.emit({ type: 'cue', slot: -1, cue });
  }
  private shuffle() {
    const rng = this.arena.rng;
    // Ne forduljon vissza azonnal ugyanaz a két maszk. A béka mindkét íven utazhat.
    const pairs = [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ];
    const choices = pairs.filter(([a, b]) => a * 4 + b !== this.lastPair);
    const follow = rng.chance(0.46) ? choices.filter((pair) => pair.includes(this.frog)) : choices;
    const [a, b] = rng.pick(follow);
    this.lastPair = a * 4 + b;
    [this.from, this.to] = rng.chance(0.5) ? [a, b] : [b, a];
    this.enter('swap');
  }
  step(dt: number) {
    if (this.done) return;
    this.t += dt;
    switch (this.phase) {
      case 'show':
        this.at(dt, CROAK.show, 'brekeg');
        if (this.t >= 1.8) this.shuffle();
        break;
      case 'swap':
        if (this.t < pace(this.round)) break;
        if (this.frog === this.from) this.frog = this.to;
        else if (this.frog === this.to) this.frog = this.from;
        if (++this.n === swaps[this.round]) {
          this.wait = this.wait.map(() => this.arena.rng.range(0.4, 3.8));
          this.enter('pick');
        } else if ((this.round >= 3 || this.arena.mutans) && this.n === swaps[this.round] / 2) {
          this.from = this.frog;
          this.to = (this.from + this.arena.rng.int(1, 3)) % 4;
          this.enter('jump');
        } else this.shuffle();
        break;
      case 'jump':
        this.at(dt, HOP.from, 'hopp');
        this.at(dt, HOP.to, 'puff');
        if (this.t >= HOP.end) {
          this.frog = this.to;
          this.shuffle();
        }
        break;
      case 'pick':
        if (this.t >= 5.7) {
          this.enter('reveal');
          award(
            this.arena,
            this.picks.map((p, i) => (this.arena.playing(i) && p === this.frog ? (this.round === 4 ? 4 : 2) : 0))
          );
        }
        break;
      case 'reveal':
        this.at(dt, CROAK.reveal, 'brekeg');
        if (this.picks.some((v, i) => this.arena.playing(i) && v !== this.frog)) {
          this.at(dt, LEAP.from, 'hopp');
          this.at(dt, LEAP.from + LEAP.fly, 'loccs');
          this.at(dt, LEAP.from + LEAP.fly + CROAK.head, 'brekeg');
        }
        if (this.t >= 2.1 && ++this.round < 5) {
          this.picks.fill(-1);
          this.n = 0;
          this.lastPair = -1;
          this.enter('count');
        }
        break;
      case 'count':
        if (this.t >= 3 + (this.round === 4 ? 0.8 : 0)) {
          this.frog = this.arena.rng.int(0, 3);
          this.enter('show');
        }
    }
  }
  state(): BekaState {
    const { round, phase, t, from, to } = this;
    return {
      kind: 'beka',
      round,
      phase,
      t,
      from,
      to,
      frog: phase === 'show' || phase === 'reveal' ? this.frog : -1,
      picks: phase === 'reveal' ? this.picks.slice() : [],
    };
  }
}
