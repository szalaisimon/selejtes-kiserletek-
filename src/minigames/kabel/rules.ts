import type { Action } from '../../shared/protocol.ts';
import { award, clamp01, smooth, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import type { KabelState } from './state.ts';

const LENGTH = 11;
/** Ennyi mp alatt állnak át az új csapatokba. Két játékosnál nincs új felosztás, de a vesztes akkor is ennyi idő alatt mászik ki. */
export const SWAP = 1.8;

/** Túltöltés: menetenként ennyiszer, legkorábban ekkor, és ennyi ideig ér duplát minden húzás. */
export const TUL = { db: [1, 1, 2], tol: 1.8, ig: 7, hossz: 1.7 };

/** Minden egyenlő (páratlannál egy fő különbségű) kettéosztás. Az egyik fél a tagok listája, a másik a többi. */
export function halves(slots: readonly number[]): number[][] {
  const size = Math.floor(slots.length / 2), out: number[][] = [];
  const pick = (from: number, team: number[]) => {
    // Páros létszámnál a két fél felcserélhető, ezért csak azt számoljuk, amelyikben az első játékos van.
    if (team.length === size) { if (slots.length % 2 || team[0] === slots[0]) out.push(team); return; }
    for (let i = from; i < slots.length; i++) pick(i + 1, [...team, slots[i]]);
  };
  pick(0, []);
  return out;
}
export class Kabel implements Rules<KabelState> {
  private readonly side: number[];
  private readonly cooldown: number[];
  private readonly taps: number[];
  private lead = 0;
  private readonly next: number[];
  private remaining = LENGTH;
  tension = 0;
  private offset = 0;
  private heat = 1;
  private winner: number | null = null;
  private readonly lek: number[];
  /** A mostani menet túltöltései: a kezdetük a menet elejétől mérve. */
  private tulok: number[] = [];
  /** Az átállásból hátralévő mp. */
  private swap = 0;
  /** Honnan indul az átálló. `null`: menet közben jött, már a helyén van. */
  private from: ({ x: number; y: number; z: number } | null)[] = [];
  /** A már látott felosztások ebben a játékban. */
  private readonly seen: string[] = [];
  done = false;

  constructor(private readonly arena: Arena) {
    const slots = arena.rng.shuffle(arena.actors.map((_, i) => i).filter(arena.playing));
    this.side = arena.actors.map((_, i) => !arena.playing(i) ? 0 : slots.indexOf(i) % 2 ? 1 : -1);
    this.taps = this.side.map(() => 0);
    this.cooldown = [...this.taps];
    this.next = [...this.taps];
    this.lek = arena.rng.shuffle([0, 1, 2]);
    this.tolt();
  }
  private tolt() {
    const { rng } = this.arena, db = TUL.db[this.heat - 1], koz = (TUL.ig - TUL.tol) / db;
    this.tulok = Array.from({ length: db }, (_, i) => TUL.tol + i * koz + rng.range(0, koz - (i < db - 1 ? TUL.hossz : 0)));
  }
  private get tul() { const t = LENGTH - this.remaining; return this.winner === null && !this.swap && this.tulok.some((k) => t >= k && t < k + TUL.hossz); }

  /** Mindenki a kábel mögött áll, félig a kamera felé fordulva, hogy lássák az arcát és a kezét. */
  spawn(i: number) {
    // Menet közben csatlakozó a kisebb csapat végére kerül.
    if (!this.side[i] && this.arena.playing(i)) {
      this.side[i] = this.side.reduce((sum, s) => sum + s, 0) > 0 ? -1 : 1;
    }
    const team = this.side[i];
    let row = 0;
    for (let j = 0; j < i; j++) if (this.side[j] === team) row++;
    return { x: team * (4 + 2.65 * row), z: -0.78, angle: -team * 0.75 };
  }

  bot(i: number, dt: number) {
    this.next[i] -= dt;
    if (this.next[i] <= 0) {
      this.press(i, 'tap');
      this.next[i] = this.arena.rng.range(0.14, 0.33) * szint(this.arena, i, 1.4, 1, 0.72);
    }
  }

  press(i: number, action: Action) {
    if (action !== 'tap' || this.winner !== null || this.swap > 0 || this.cooldown[i] > 0) return;
    this.cooldown[i] = 0.095;
    this.taps[i]++;
  }

  /** A felosztás neve, bármelyik oldalon áll is a két csapat. */
  private key(side: readonly number[]): string {
    const team = (s: number) => side.flatMap((x, i) => (x === s ? [i] : [])).join('');
    return [team(-1), team(1)].sort().join('|');
  }
  /** Új csapatok: előbb ami még nem volt, így négyen mindhárom párosítás, hárman mindenki egyedülléte sorra kerül. Ketten nincs mit cserélni. */
  private regroup(): void {
    const { rng, actors, playing } = this.arena, slots = actors.map((_, i) => i).filter(playing), last = this.key(this.side);
    this.seen.push(last);
    const split = (team: readonly number[], s: number) => actors.map((_, i) => (!playing(i) ? 0 : team.includes(i) ? s : -s));
    const all = halves(slots).map((team) => split(team, rng.chance(0.5) ? 1 : -1)).filter((side) => this.key(side) !== last);
    const fresh = all.filter((side) => !this.seen.includes(this.key(side)));
    if (!all.length) return;
    rng.pick(fresh.length ? fresh : all).forEach((s, i) => { this.side[i] = s; });
  }
  /** Átállás közben: aki a saját oldalán marad, odébb fut, a többi átugrik a sav fölött. A vesztesek onnan másznak ki. */
  private cross(dt: number): void {
    const a = this.arena;
    this.swap = Math.max(0, this.swap - dt);
    const k = smooth(1 - this.swap / SWAP);
    a.actors.forEach((p, i) => {
      const from = this.from[i];
      if (!a.playing(i) || !from) return;
      const to = this.spawn(i), over = from.y < 0 || from.x * to.x < 0;
      p.x = from.x + (to.x - from.x) * k; p.z = from.z + (to.z - from.z) * k;
      p.y = from.y * (1 - k) ** 2 + (over ? 9.6 * k * (1 - k) : 0);
      if (Math.abs(to.x - from.x) > 0.1) p.angle = Math.sign(to.x - from.x) * 1.1;
    });
    if (!this.swap) this.start();
  }
  get count(): number | null { return this.heat > 1 && !this.swap && this.winner === null && this.remaining > LENGTH - 0.6 ? 0 : null; }
  /** Mindenki a helyén, indul a menet. */
  private start(): void {
    const a = this.arena;
    a.actors.forEach((_, i) => a.revive(i));
    a.emit({ type: 'cue', slot: -1, cue: 'ding' });
  }

  step(dt: number) {
    if (this.done) return;
    const a = this.arena;
    if (this.swap > 0) { this.cross(dt); return; }
    const volt = this.tul;
    this.remaining -= dt;
    if (this.tul && !volt) a.emit({ type: 'cue', slot: -1, cue: 'csipp' });
    const outcome = this.winner;
    if (outcome !== null) {
      a.actors.forEach((p, i) => {
        if (this.side[i] === -outcome && a.playing(i) && p.y > -8) p.step(dt, { blocks: [], killY: -10 });
      });
      if (this.remaining > -2) return;
      if (this.heat === 3) { this.done = true; return; }
      this.heat++;
      this.tolt();
      this.tension = this.offset = this.lead = 0;
      this.taps.fill(0);
      this.cooldown.fill(0);
      this.remaining = LENGTH;
      this.winner = null;
      const from = a.actors.map((p, i) => (!a.playing(i) ? null : this.side[i] === -outcome ? { x: Math.max(-1.2, Math.min(1.2, p.x)), y: -1.2, z: p.z } : { x: p.x, y: 0, z: p.z }));
      this.regroup();
      a.actors.forEach((_, i) => a.revive(i)); // A vesztes esése itt véget ér, a helyét innen az átállás írja.
      this.from = from;
      this.swap = SWAP;
      a.emit({ type: 'cue', slot: -1, cue: 'suhan' });
      this.cross(0);
      return;
    }
    // Közös nevezővel azonos ütem mellett pontosan nulla a különbség, 2:3 esetén is.
    let left = 0, right = 0, nl = 0, nr = 0;
    this.side.forEach((s, i) => {
      this.cooldown[i] -= dt;
      if (!a.playing(i)) return;
      if (s < 0) { left += this.taps[i]; nl++; }
      if (s > 0) { right += this.taps[i]; nr++; }
    });
    // Csak az új húzásokat súlyozzuk át, a megszerzett előny csatlakozáskor megmarad.
    this.lead += (this.tul ? 2 : 1) * (right * nl - left * nr) / Math.max(1, nl * nr);
    this.taps.fill(0);
    const lead = Math.abs(this.lead) < 1e-8 ? 0 : this.lead;
    this.offset = Math.max(-1, Math.min(1, lead / (a.mutans ? 5 : 10)));
    this.tension = clamp01(this.tension - dt * 1.6 + (left + right) * 0.16);
    a.actors.forEach((p, i) => {
      if (!a.playing(i)) return;
      const at = this.spawn(i);
      p.x = at.x + this.offset * 1.9;
      p.z = at.z;
    });
    if (Math.abs(this.offset) < 1 && this.remaining > 0) return;
    const winningSide = Math.sign(lead);
    this.winner = winningSide;
    this.remaining = 0;
    award(a, this.side.map((s, i) => a.playing(i) && s ? winningSide === 0 ? 1 : winningSide === s ? 2 : 0 : 0));
    a.actors.forEach((p, i) => {
      if (!a.playing(i) || this.side[i] !== -winningSide) return;
      p.knock(-p.x * 2.7, 8, 0, 1.6, 0, 0);
      a.emit({ type: 'out', slot: i });
      a.emit({ type: 'fell', slot: i, cue: 'loccs' });
    });
  }

  state(): KabelState {
    return { kind: 'kabel', heat: this.heat, side: this.side, offset: this.offset, tension: this.tension, tul: this.tul, le: this.lek[this.heat - 1],
      remaining: Math.max(0, Math.ceil(this.remaining)), winner: this.winner, swap: this.swap > 0 ? Math.round((1 - this.swap / SWAP) * 1000) / 1000 : null };
  }
}
