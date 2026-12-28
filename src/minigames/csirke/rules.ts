import { beaten, lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
export interface CsirkeState extends Clock {
  kind: 'csirke';
  wind: number;
  angles: number[];
  distances: number[];
}

/** A szél vízszintes gyorsulás. A rajtvonal mögött nulla métert mérünk. */
export function flight(degrees: number, wind: number) {
  const a = (degrees * Math.PI) / 180,
    vx = 30 * Math.cos(a),
    vy = 30 * Math.sin(a),
    duration = (2 * vy) / 20;
  const x = (t: number) => vx * t + (wind * t * t) / 2;
  return { duration, x, y: (t: number) => vy * t - 10 * t * t, meters: Math.max(0, Math.round(x(duration) * 100) / 100) };
}
export class Csirke extends Rounds<CsirkeState> {
  protected seconds = 7;
  protected rounds = 3;
  protected showFor = 6;
  protected live = true;
  private wind = 0;
  private target = 45;
  private distances: number[] = [];
  constructor(arena: Arena) {
    super(arena);
    this.prepare();
  }
  spawn(i: number) {
    return {
      x: -11.3,
      z: lineup(this.arena, this.arena.actors.filter((_, j) => this.active(j)).length > 4 ? 2.4 : 3.52)[i],
      angle: 1.28,
    };
  }
  protected prepare() {
    let w: number;
    do w = this.arena.rng.int(-15, 15);
    while (w === this.wind);
    this.wind = w;
    this.target = 45 + (Math.atan(w / 20) * 90) / Math.PI;
    this.distances = [];
  }
  protected parameter() {
    return this.wind;
  }
  protected valid(v: number[]) {
    return v.length === 1 && Number.isInteger(v[0]) && v[0] >= 10 && v[0] <= 80;
  }
  protected think(i: number) {
    if (this.t < 4.2) return;
    const deviation = this.arena.rng.range(-1, 1) * szint(this.arena, i, 32, 18, 8);
    this.submit(i, this.of, [Math.max(10, Math.min(80, Math.round(this.target + deviation)))]);
  }
  protected settle() {
    this.cue('suhan');
    this.distances = this.answers.map((v) => (v ? flight(v[0], this.wind).meters : -1));
  }
  step(dt: number) {
    const before = this.t;
    super.step(dt);
    if (this.phase === 'reveal' && before < 0.34 && this.t >= 0.34) this.cue('puff');
    if (this.phase === 'reveal' && before < 5.4 && this.t >= 5.4 && new Set(this.distances.filter((d) => d >= 0)).size > 1)
      this.cue('pukk');
    if (this.phase === 'reveal' && before < 3.36 && this.t >= 3.36) {
      this.cue('puki');
      this.pay(beaten(this.distances.map((d, i) => (this.active(i) ? d : null))));
    }
  }
  state(): CsirkeState {
    return {
      ...this.clock(),
      kind: 'csirke',
      wind: this.wind,
      angles: this.answers.map((v, i) => v?.[0] ?? this.preview[i]?.[0] ?? 45),
      distances: this.distances,
    };
  }
}
