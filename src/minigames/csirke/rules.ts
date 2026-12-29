import { csomag, flight, MADARAK, optimum } from './flight.ts';
export { flight } from './flight.ts';
import { beaten, lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
export interface CsirkeState extends Clock {
  kind: 'csirke';
  wind: number;
  /** Melyik madár repül: a `MADARAK` sorszáma. */
  madar: number;
  angles: number[];
  distances: number[];
  /** Ennyi mp van célozni. */
  ido: number;
}

export class Csirke extends Rounds<CsirkeState> {
  protected seconds = 7;
  protected rounds = 3;
  protected showFor = 6;
  protected live = true;
  private wind = 0;
  private target = 45;
  private readonly madarak: number[];
  private distances: number[] = [];
  constructor(arena: Arena) {
    super(arena);
    // Gyorstüzelés: több dobás, kevesebb idő.
    if (arena.mutans) { this.seconds = 4; this.rounds = 5; }
    this.madarak = arena.rng.shuffle(MADARAK.map((_, i) => i));
    this.prepare();
  }
  private get madar() {
    return this.madarak[this.round % MADARAK.length];
  }
  spawn(i: number) {
    return {
      x: -11.3,
      z: lineup(this.arena, this.arena.actors.filter((_, j) => this.active(j)).length > 4 ? 2.75 : 3.7)[i],
      angle: 1.28,
    };
  }
  protected prepare() {
    let w: number;
    do w = Math.max(-15, Math.min(15, Math.round(this.arena.rng.int(-15, 15) * MADARAK[this.madar].szel)));
    while (w === 0 || w === this.wind); // Szélcsendben a 45° mindig jó lenne.
    this.wind = w;
    this.target = optimum(w);
    this.distances = [];
  }
  protected parameter() {
    return csomag(this.wind, this.madar);
  }
  protected valid(v: number[]) {
    return v.length === 1 && Number.isInteger(v[0]) && v[0] >= 10 && v[0] <= 80;
  }
  protected think(i: number) {
    if (this.t < 0.6 * this.seconds) return;
    const deviation = this.arena.rng.range(-1, 1) * szint(this.arena, i, 32, 18, 8);
    this.submit(i, this.of, [Math.max(10, Math.min(80, Math.round(this.target + deviation)))]);
  }
  protected settle() {
    this.cue('suhan');
    this.distances = this.answers.map((v) => (v ? flight(v[0], this.wind, this.madar).meters : -1));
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
      madar: this.madar,
      angles: this.answers.map((v, i) => v?.[0] ?? this.preview[i]?.[0] ?? 45),
      distances: this.distances,
      ido: this.seconds,
    };
  }
}
