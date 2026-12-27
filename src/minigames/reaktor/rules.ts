import type { Arena, Rules } from '../rules.ts';
import { lineup } from '../kozos.ts';
import { LONGEST, ROW, worth, type Pedal, type ReaktorState } from './state.ts';

export const ROUNDS = 3;
/** Mp-ben. A `pause` alatt a kirepült is visszaér a pedáljára. */
export const TIMING = {
  ready: 1.5, shortest: 2, longest: LONGEST, allOut: 0.5, pause: 2.4,
  /** A további körök előtt 3-2-1, hogy mindenki időben rátegye az ujját. */
  again: 3.2,
  /** Eddig a feltöltődés közben is rá lehet még lépni: a legkorábbi robbanás is később van. */
  late: 1.4,
};
/** A lombik dührohamai: ennyi mp-enként jön egy, és ennyi ideig tart. Külön véletlenből, a robbanás idejétől függetlenül. */
const ROHAM = { gap: [0.7, 2.2], long: [0.45, 1.1] } as const;

/** Nagyjából a szünet végéig repül. */
const BLAST = { speed: 27, gravity: 22 };

/** Egy bot terve a körre, mp-ben. */
interface Plan { press: number; release: number; react: number }

export class Reaktor implements Rules<ReaktorState> {
  private phase: ReaktorState['phase'] = 'keszul';
  private t = 0;
  private round = 0;
  private boomAt = 0;
  private pedals: Pedal[];
  /** Mikor engedte el, a jelenlegi körben. */
  private times: number[];
  /** 0: gyáva, 1: vakmerő. A játék végéig megmarad. */
  private nerve: number[];
  private plans: Plan[] = [];
  private scored = false;
  private spots: number[] = [];
  private roham = { from: 0, long: 1, power: 0 };

  constructor(private readonly arena: Arena) {
    this.pedals = arena.actors.map(() => 'ures');
    this.times = arena.actors.map(() => 0);
    this.nerve = arena.actors.map(() => arena.rng.next());
    arena.actors.forEach((_, i) => { if (arena.isBot(i)) arena.hold(i, false); }); // A próbából maradt nyomás a botnál nem számít.
    this.begin();
  }

  get done(): boolean { return this.round >= ROUNDS; }

  /** Az idő múlásával egyre feszültebb, a robbanás után néma. */
  get tension(): number | null {
    if (this.phase === 'vege') return this.t < 0.8 ? null : 0.1;
    return this.phase === 'tolt' ? 0.3 + 0.7 * this.duh : 0.15;
  }
  private get ready(): number { return this.round ? TIMING.again : TIMING.ready; }
  get count(): number | null {
    if (this.phase === 'tolt') return this.round && this.t < 0.5 ? 0 : null;
    return this.phase === 'keszul' && this.round && this.t >= this.ready - 3 ? Math.ceil(this.ready - this.t) : null;
  }
  /** Gyorsan ideges lesz, utána rohamok és nyugodtabb pillanatok váltják egymást. */
  private get duh(): number {
    if (this.phase !== 'tolt') return 0;
    const k = (this.t - this.roham.from) / this.roham.long, wave = k > 0 && k < 1 ? Math.sin(Math.PI * Math.sqrt(k)) : 0;
    return Math.min(1, 0.5 * Math.min(1, this.t / 1.6) + this.roham.power * wave);
  }
  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.spots[slot] ?? 0, z: ROW.z, angle: 0 }; }

  step(dt: number): void {
    const { arena, pedals } = this;
    this.t += dt;
    this.look();
    if (this.phase === 'keszul') {
      if (this.t < this.ready) return;
      this.phase = 'tolt';
      this.t = 0;
      this.roham.from = -9;
      this.rage(0.9);
    } else if (this.phase === 'tolt') {
      if (this.t >= this.roham.from && this.t - dt < this.roham.from) arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
      if (this.t > this.roham.from + this.roham.long) this.rage(arena.rng.range(...ROHAM.gap));
      pedals.forEach((p, i) => {
        if (p === 'var') pedals[i] = arena.holding(i) ? 'tart' : this.t >= TIMING.late ? 'kimaradt' : 'var';
        if (p !== 'tart' || arena.holding(i)) return;
        pedals[i] = 'elengedte';
        this.times[i] = this.t;
        this.give(i);
      });
      // Ha már senki sem tartja, nincs mire várni.
      if (!pedals.includes('tart') && !pedals.includes('var')) this.boomAt = Math.min(this.boomAt, this.t + TIMING.allOut);
      if (this.t >= this.boomAt) this.boom();
    } else if (this.t >= TIMING.pause) {
      this.round++;
      this.begin();
    }
    // Aki nem engedte el, kirepül a képből, és a következő kör elejére esik vissza.
    arena.actors.forEach((a, i) => {
      a.x = this.spots[i];
      a.z = ROW.z;
      if (a.y > 0 || a.vy > 0) {
        a.vy -= BLAST.gravity * dt;
        a.y += a.vy * dt;
        if (a.y <= 0) { a.y = a.vy = 0; arena.emit({ type: 'land', slot: i, cue: 'puff' }); }
      }
      a.grounded = a.y === 0;
    });
  }

  bot(slot: number): void {
    const { arena, pedals, t } = this, plan = this.plans[slot];
    if (this.phase === 'keszul') arena.hold(slot, t >= plan.press);
    else if (this.phase === 'vege') { if (t > plan.react) arena.hold(slot, false); }
    else if (pedals[slot] === 'tart') {
      // Ha már csak ő tartja, a dupla megvan: kivár még egy picit, aztán nem kísérti tovább a sorsot.
      if (pedals.every((p, i) => i === slot || p !== 'tart')) plan.release = Math.min(plan.release, t + plan.react);
      if (t >= plan.release) arena.hold(slot, false);
    }
  }

  /** A 3-2-1 alatt a világ áll, de aki már lenyomta, annak a pedálja akkor is besüllyed. */
  state(): ReaktorState {
    this.look();
    return { kind: 'reaktor', phase: this.phase, t: Math.round(this.t * 100) / 100, pedals: this.pedals, duh: Math.round(this.duh * 100) / 100 };
  }

  private look(): void {
    const { arena, pedals } = this;
    pedals.forEach((p, i) => {
      if (!arena.playing(i)) pedals[i] = 'ures';
      else if (this.phase === 'keszul') pedals[i] = arena.holding(i) ? 'tart' : 'var';
      else if (p === 'ures') pedals[i] = 'kimaradt'; // Kör közben ült be.
    });
  }

  private begin(): void {
    const { rng } = this.arena;
    this.phase = 'keszul';
    this.t = 0;
    this.spots = lineup(this.arena, ROW.gap);
    // Ha az utolsó körig senki sem szerzett pontot, a reaktor kivételesen türelmes: különben az nyerne, aki hozzá sem ért.
    const mercy = this.round === ROUNDS - 1 && !this.scored;
    this.boomAt = rng.range(mercy ? TIMING.longest - 1 : TIMING.shortest, TIMING.longest);
    this.plans = this.nerve.map((nerve) => ({
      // Néha elbambul és lekési a kört, néha pedig elszámolja magát.
      press: rng.chance(0.03) ? 9 : rng.range(0.25, 1.1),
      release: 2.5 + nerve * 2.7 + rng.range(-1, 1) + (rng.chance(0.08) ? 2 : 0),
      react: rng.range(0.3, 1.3),
    }));
  }

  /** A következő roham `wait` mp múlva kezdődik. */
  private rage(wait: number): void {
    const { rng } = this.arena;
    this.roham = { from: this.t + wait, long: rng.range(...ROHAM.long), power: rng.range(0.25, 0.5) };
  }

  private boom(): void {
    const { arena, pedals } = this;
    this.phase = 'vege';
    this.t = 0;
    arena.emit({ type: 'boom', slot: -1 });
    const last = Math.max(...pedals.map((p, i) => (p === 'elengedte' ? this.times[i] : 0)));
    pedals.forEach((p, i) => {
      if (p === 'elengedte' && this.times[i] === last) { pedals[i] = 'utolso'; this.give(i); } // Másodszor is megkapja: dupla.
      if (p !== 'tart') return;
      pedals[i] = 'robbant';
      arena.actors[i].vy = BLAST.speed;
      arena.emit({ type: 'out', slot: i, cue: 'pukk' });
    });
  }

  private give(slot: number): void {
    const points = worth(this.times[slot]);
    this.scored = true;
    this.arena.score(slot, points);
    this.arena.emit({ type: 'score', slot, points });
  }
}
