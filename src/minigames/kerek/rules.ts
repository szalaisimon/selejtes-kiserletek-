import { beaten, lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
import { ALLO, BAJ, BANAN, BANANOS, BIRJA, CEL, JELZES, PORGES, TEMPO, TURELEM, kioszt, lep, musor, utolso, type Futo, type Tortenik } from './state.ts';

export interface KerekState extends Clock {
  kind: 'kerek';
  runners: Futo[];
  /** Csak ami már megszólalt, hogy a kijelzőből ne lehessen előre kiolvasni. */
  musor: Tortenik[];
}
/** A reveal elejétől: ekkor kapja el az oroszlán az utolsót. */
export const HARAP = 1.15;
export class Kerek extends Rounds<KerekState> {
  protected readonly seconds = 20;
  protected readonly showFor = 3.5;
  protected readonly rounds = 3;
  protected live = true;
  private speeds: number[] = [];
  private kovetkezo: number[] = [];
  private tud: number[][] = [];
  /** Mettől meddig hajrázik a gép. Ha túl sokáig, kipörög. */
  private hajra: [number, number][] = [];
  private mag = 0;
  private m: Tortenik[] = [];
  private baj: number[] = [];
  constructor(arena: Arena) {
    super(arena);
    this.prepare();
  }
  spawn(i: number) {
    return { x: -10, z: lineup(this.arena, this.arena.actors.filter((_, j) => this.active(j)).length > 4 ? 2.54 : 3.64)[i], angle: 1.35 };
  }
  protected parameter() {
    return this.mag;
  }
  protected prepare() {
    const rng = this.arena.rng;
    this.mag = rng.int(1, 0x7ffffff);
    this.m = musor(this.mag, this.round);
    this.speeds = this.arena.actors.map((_, i) => rng.range(0.84, 1.16) * szint(this.arena, i, 5.05, 5.7, 6.28));
    this.kovetkezo = this.speeds.map((v) => rng.range(0.12, 0.3) + 1 / v);
    this.tud = this.speeds.map(() => []);
    this.baj = this.speeds.map(() => 0);
    this.hajra = this.speeds.map((_, i) => {
      const at = rng.range(5, 13),
        meddig = at + rng.range(2.4, 4.4);
      return rng.next() < szint(this.arena, i, 0.32, 0.24, 0.16) ? [at, meddig] : [0, 0];
    });
  }
  protected valid(v: number[], i: number, partial: boolean) {
    const [n, at, side, until, mi, ho] = v,
      most = this.t * 1000;
    return (
      v.length === ALLO.length &&
      v.every(Number.isInteger) &&
      n >= 0 &&
      n <= CEL &&
      at >= 0 &&
      at <= 20000 &&
      at <= most + 120 &&
      // Ennél gyorsabban senki sem juthat ide: a kerék hamarabb kipörögne.
      n <= BIRJA + 1 + (at * TEMPO) / 1000 &&
      (n === 0 ? side === 0 && at === 0 : Math.abs(side) === 1) &&
      mi >= 0 &&
      mi < BAJ.length &&
      ho >= 0 &&
      ho <= BIRJA * 100 &&
      until >= 0 &&
      until <= 20000 + BAJ[mi] &&
      until <= most + 120 + BAJ[mi] &&
      (partial ? n < CEL : n === CEL || this.t >= 19.87)
    );
  }
  /** A gép ugyanazt a két gombot nyomja. A cserét elnézheti, a banánnál későn állhat meg. */
  protected think(i: number) {
    const rng = this.arena.rng,
      elozo = this.preview[i];
    let v = elozo ?? ALLO,
      valt = false;
    // Ha emberről vette át a gép, nem pótolja be egyszerre, ami eddig kimaradt.
    if (this.kovetkezo[i] < this.t - 0.1) this.kovetkezo[i] = this.t;
    while (this.kovetkezo[i] <= this.t && this.t < 19.98 && v[0] < CEL) {
      const ms = Math.round(this.kovetkezo[i] * 1000),
        [tol, ig] = this.hajra[i],
        koz = rng.range(0.88, 1.12) / (this.kovetkezo[i] >= tol && this.kovetkezo[i] < ig ? 10.4 : this.speeds[i]);
      this.kovetkezo[i] += koz;
      if (ms < v[3]) {
        this.kovetkezo[i] = v[3] / 1000 + rng.range(0.06, 0.22);
        continue;
      }
      let gomb = (v[2] === 1 ? -1 : 1) * kioszt(this.m, ms - TURELEM);
      if (v[2] === 0) gomb = kioszt(this.m, ms - TURELEM) * -1;
      const e = this.m.find((x) => ms >= x.at + TURELEM && ms < x.at + 1600 && !this.tud[i].includes(x.at));
      if (e) {
        this.tud[i].push(e.at);
        const elnez = rng.next() < szint(this.arena, i, 0.65, 0.45, 0.28);
        if (e.mi !== 'banan' && elnez) gomb = -gomb;
        if (e.mi === 'banan' && !elnez) {
          this.kovetkezo[i] = (e.at + BANAN) / 1000 + rng.range(0.03, 0.2);
          continue;
        }
      }
      v = lep(v, gomb, ms, this.m);
      if (v[4] === PORGES) this.hajra[i][1] = 0;
      valt = true;
    }
    const vege = v[0] === CEL || this.t >= 19.98;
    if (valt || vege) this.submit(i, this.of, v, !vege);
  }
  protected settle() {
    this.cue('ding');
    this.pay(beaten(this.answers.map((v, i) => (!this.active(i) ? null : !v ? -1 : v[0] === CEL ? CEL + 1 - v[1] / 21000 : v[0]))));
  }
  private get futok() {
    return this.answers.map((v, i) => v ?? (this.phase === 'active' ? this.preview[i] : null) ?? ALLO);
  }
  state(): KerekState {
    const ms = this.t * 1000;
    return {
      ...this.clock(),
      kind: 'kerek',
      runners: this.futok,
      // A csel csak akkor derül ki, amikor eljön.
      musor: this.phase !== 'active' ? [] : this.m.filter((e) => ms >= e.at - JELZES).map((e) => (e.mi === 'csel' && ms < e.at ? { at: e.at, mi: 'csere' } : e)),
    };
  }
  step(dt: number) {
    const elott = this.t,
      fazis = this.phase;
    super.step(dt);
    const atlep = (ms: number) => fazis === this.phase && elott * 1000 < ms && this.t * 1000 >= ms;
    if (this.phase === 'active')
      for (const { at, mi } of this.m) {
        if (atlep(at - JELZES)) this.cue(mi === 'banan' ? 'suhan' : 'csipp');
        if (mi !== 'banan' && (atlep(at - 667) || atlep(at - 333))) this.cue('csipp');
        if (atlep(at)) this.cue(mi === 'csere' ? 'ajto' : mi === 'csel' ? 'puki' : 'puff');
      }
    if (this.phase === 'reveal' && atlep(HARAP * 1000) && utolso(this.futok, (i) => this.active(i)) >= 0) this.cue('pukk');
    this.arena.actors.forEach((a, i) => {
      const v = this.answers[i] ?? this.preview[i];
      a.x = -10 + (v?.[0] ?? 0) * 0.25;
      a.y = 0.24;
      if (this.phase !== 'active' || !v || v[3] <= this.baj[i]) return;
      this.baj[i] = v[3];
      this.cue(v[4] === PORGES ? 'suhan' : v[4] === BANANOS ? 'loccs' : 'hopp', i);
    });
  }
}
