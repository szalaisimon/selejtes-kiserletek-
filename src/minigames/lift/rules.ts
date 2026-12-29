import type { Controls } from '../../shared/modes.ts';
import type { Arena, Rules } from '../rules.ts';
import { award, beaten, clamp01, lassu, lineup } from '../kozos.ts';
import { JARATOK, AGAIN, DOOR, ENTER, gapOf, ROW_Z, SCOLD, SCOLD_LENGTH, type LiftState } from './state.ts';

/** A második menet ugyanaz, csak gyorsabb és több benne a csel. A `slow`: ennyi idő alatt hal el a zaj az első, illetve az utolsó megállásnál, minden megállás ravaszabb az előzőnél. */
export const TRIPS = [
  { stops: 3, run: [1.8, 2.8], slow: [0.85, 0.6], hush: [0.8, 1.1], tricks: 1, fill: 0.02 },
  { stops: 4, run: [1.2, 2.2], slow: [0.5, 0.36], hush: [0.6, 0.9], tricks: 2, fill: 0.03 },
] as const;
/** Ennyivel a zaj vége után még nem számít: a telefon késése miatt. */
export const GRACE = 0.2;
/** Teljes erővel ennyit ereszt mp-enként, és ennyi idő, amíg teljes erőre kapcsol. Ezért fáj idő előtt abbahagyni. */
const LEAK = 0.175, WARM_UP = 1.5;
/** Ha a sok lebukás miatt ennyi mp-nél is tovább tart a menet, a lift megállás nélkül megy a földszintre. */
const LONG = 11;
/** A szidás alatt a gomb nem ereszt: a lebukóé a bajt írja ki, a többiek nevethetnek rajta. */
const BUSTED: Controls = { stick: false, buttons: [{ action: 'hold', label: 'LEBUKTÁL!' }] }, TEASE: Controls = { stick: false, buttons: [{ action: 'hold', label: 'NEVESS!' }] };

/** Egy szakasz két megállás között. A `tricks`: ennyinél kezd lassulni, de `depth` zajnál mégis továbbmegy. */
interface Leg { run: number; slow: number; hush: number; tricks: { at: number; depth: number }[] }

/** Zajban szabad, csendben tilos. Ha valaki lebukik, minden megáll: senki sem ereszthet, és mást sem lehet rajtakapni, amíg le nem szidták. Egy megállásnál egyszer lehet lebukni. */
export class Lift implements Rules<LiftState> {
  private phase: LiftState['phase'] = 'be';
  private t = 0;
  private round = 0;
  private spent = 0;
  private legs: Leg[] = [];
  private floor = 0;
  private hush = 0;
  private belly: number[];
  /** Mióta ereszt megszakítás nélkül, 0-1. */
  private power: number[];
  private gas: number[];
  /** Ennyit fúj vissza a szidás egy-egy lökete. */
  private pump: number[];
  private caught: number[] = [];
  /** Hajszálon múlt: a csendben hallatszott még egy utolsó szusszanása. Az ellenőr felé kapja a fejét, de nem talál semmit. */
  private near = -1;
  private spots: number[] = [];
  private readonly jaratok: number[];
  /** 0 gyáva, 1 vakmerő. Mindig van mindkettőből, hogy a játékosnak legyen kit kihasználnia. */
  private nerve: number[];
  /** Ennél kisebb zajnál engedi el a bot a gombot, és ennyi mp múlva mozdul az ujja. */
  private limit: number[];
  private delay: number[];
  /** Aki lebukott, az a menet végéig óvatosabb. */
  private fear: number[];

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena;
    this.belly = actors.map(() => -1);
    this.power = actors.map(() => 0);
    this.gas = actors.map(() => 0);
    this.pump = actors.map(() => 0);
    this.nerve = [...rng.shuffle([0, 0.4, 0.7, 1]), ...rng.shuffle([0.2, 0.85])];
    this.limit = actors.map(() => 0.5);
    this.delay = actors.map(() => 0.3);
    this.fear = actors.map(() => 0);
    this.jaratok = rng.shuffle([0, 1, 2, 3]);
    // Az expressz csak a második út lehet: az elsőn kell a több megállás, hogy mindenki belejöjjön.
    if (this.jaratok[0] === 2) this.jaratok.push(this.jaratok.shift()!);
    if (this.jaratok[1] !== 2 && rng.chance(0.2)) this.jaratok[1] = 2;
    this.seats();
    this.begin();
  }

  get done(): boolean { return this.round >= TRIPS.length; }
  /** A zene maga a zörgés. Csendben és a szidás alatt hallgat. */
  get tension(): number | null {
    if (this.phase === 'be') return 0.15;
    if (this.phase === 'repul') return this.t < DOOR.out ? 0.9 : 0.15;
    const loud = this.loud;
    return loud > 0 ? loud * (0.45 + 0.45 * (1 - this.floor / this.trip.stops)) : null;
  }
  private get ready(): number { return this.round ? AGAIN : ENTER; }
  /** A második menet duplán számít. Előtte DUPLA!, 3, 2, 1, és a zörgés első pillanatában RAJT: onnantól számít a gomb. */
  get count(): number | null {
    if (!this.round) return null;
    if (this.phase === 'megy' && this.floor === this.trip.stops) return this.t < 0.5 ? 0 : null;
    return this.phase === 'be' && this.t >= this.ready - 4 ? Math.max(1, Math.ceil(this.ready - this.t)) : null;
  }
  private get trip() { const t = TRIPS[Math.min(this.round, TRIPS.length - 1)], j = JARATOK[this.jarat]; return { ...t, stops: t.stops + (this.arena.mutans ? 0 : j.meg), tricks: t.tricks + j.csel }; }
  private get jarat(): number { return this.jaratok[Math.min(this.round, TRIPS.length - 1)]; }
  private get leg(): Leg { return this.legs[this.legs.length - this.floor]; }

  private get loud(): number {
    const { t } = this;
    if (this.phase !== 'megy') return 0;
    const { run, slow } = this.leg;
    if (t >= run) return clamp01(1 - (t - run) / slow);
    let loud = clamp01(t / 0.15);
    // A csel pontosan úgy indul, mint az igazi megállás.
    for (const { at, depth } of this.leg.tricks) {
      const turn = at + slow * (1 - depth);
      if (t >= at) loud = t < turn ? 1 - (t - at) / slow : clamp01(depth + (t - turn) / 0.25);
    }
    return loud;
  }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.spots?.[slot] ?? 0, z: ROW_Z, angle: 0 }; }

  controls(slot: number): Controls | null { return this.phase !== 'szidas' ? null : this.caught.includes(slot) ? BUSTED : TEASE; }

  bot(slot: number, dt: number): void {
    const { arena } = this, now = arena.holding(slot), want = this.wants(slot);
    if (want === now) this.delay[slot] = lassu(arena, slot) * (now ? arena.rng.range(0.27, 0.48) : arena.rng.range(0.28, 0.62) + (arena.rng.chance(0.2) ? 0.7 : 0));
    else if ((this.delay[slot] -= dt) <= 0) arena.hold(slot, want);
  }
  /** Csak a látható zajból dönt. */
  private wants(slot: number): boolean { return this.phase === 'megy' && this.loud > this.limit[slot]; }

  step(dt: number): void {
    this.seats();
    this.t += dt;
    const { phase, t } = this;
    if (phase === 'be') {
      if (t >= this.ready) this.enter('megy');
    } else if (phase === 'ajto') {
      if (t >= DOOR.wait) { this.enter('repul'); this.caught.forEach((slot) => this.arena.emit({ type: 'out', slot, cue: 'puki' })); }
    } else if (phase === 'repul') {
      if (t >= DOOR.bump && t - dt < DOOR.bump) this.arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
      if (t >= DOOR.out && t - dt < DOOR.out) award(this.arena, beaten(this.belly.map((b) => (b < 0 ? null : -b))).map((p) => p * (this.round + 1)));
      if (t >= DOOR.pause) { this.round++; this.begin(); }
    } else {
      this.spent += dt;
      if (phase === 'szidas') { this.scold(dt); return; }
      this.breathe(dt);
      if (phase === 'megy') { if (t >= this.leg.run + this.leg.slow) { this.hush = this.leg.hush; this.floor--; this.enter('csend'); } }
      else this.listen();
    }
  }

  state(): LiftState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return { kind: 'lift', phase: this.phase, t: r(this.t), round: this.round, loud: r(this.loud), floor: this.floor, jarat: this.arena.mutans ? -1 : this.jarat, stops: this.trip.stops,
      belly: this.belly.map(r), gas: this.gas.map(r), caught: this.phase === 'szidas' || this.phase === 'repul' || this.phase === 'ajto' ? this.caught : [], near: this.near,
      laugh: this.phase === 'szidas' ? this.belly.flatMap((b, i) => (b >= 0 && !this.caught.includes(i) && this.arena.holding(i) ? [i] : [])) : [] };
  }

  private enter(phase: LiftState['phase']): void {
    this.phase = phase;
    this.t = 0;
    this.near = -1;
    if (phase === 'megy') this.limit = this.nerve.map((n, i) => 0.77 - 0.47 * n + this.fear[i] + this.arena.rng.range(-0.15, 0.15));
  }

  private begin(): void {
    const { rng } = this.arena, { stops, run, slow, hush, tricks } = this.trip;
    this.enter('be');
    this.spent = 0;
    this.floor = stops;
    this.caught = [];
    this.fear.fill(0);
    this.belly = this.belly.map((b) => (b < 0 ? -1 : 1));
    const j = this.arena.mutans ? { megy: 1, halk: 1, csend: 1 } : JARATOK[this.jarat];
    this.legs = Array.from({ length: stops }, (_, i) => ({ slow: (slow[0] + (slow[1] - slow[0]) * i / (stops - 1)) * j.halk, run: Math.max(1.1, rng.range(run[0], run[1]) * j.megy), hush: rng.range(hush[0], hush[1]) * j.csend, tricks: [] }));
    // Az első megállás mindig igazi, abból tanulják meg a szabályt.
    for (const leg of rng.shuffle(this.legs.slice(this.round ? 0 : 1)).slice(0, this.arena.mutans ? stops : tricks)) {
      const at = rng.range(0.9, leg.run - 0.3), depth = rng.range(0.2, 0.45);
      leg.tricks.push({ at, depth });
      leg.run = at + leg.slow * (1 - depth) + rng.range(0.7, 1.5);
    }
  }

  /** Aki közben beül, tele hassal kezd. */
  private seats(): void {
    const { arena, belly } = this;
    let changed = !this.spots.length;
    arena.actors.forEach((_, i) => { if (arena.playing(i) !== belly[i] >= 0) { belly[i] = arena.playing(i) ? 1 : -1; this.gas[i] = this.power[i] = 0; changed = true; } });
    if (!changed) return;
    this.spots = lineup(arena, gapOf(belly.filter((b) => b >= 0).length));
    arena.actors.forEach((a, i) => a.place(this.spots[i], 0, ROW_Z));
  }

  private breathe(dt: number): void {
    const { arena, belly, power, gas } = this;
    for (let i = 0; i < belly.length; i++) {
      if (belly[i] < 0) continue;
      const out = arena.holding(i);
      if (this.phase === 'csend' && !out && gas[i] > 0 && this.t > GRACE * 0.6) { this.near = i; this.arena.emit({ type: 'cue', slot: -1, cue: 'tikk' }); }
      power[i] = out ? Math.min(1, power[i] + dt / WARM_UP) : 0;
      gas[i] = out ? 0.4 + 0.6 * power[i] : 0;
      // A teli has gyorsabban ereszt, így az utolsó cseppekért kell a legtöbbet kockáztatni.
      belly[i] = clamp01(belly[i] + dt * (out ? -LEAK * gas[i] * (0.35 + 0.65 * belly[i]) : this.trip.fill));
    }
  }

  private listen(): void {
    const loud = this.gas.flatMap((g, i) => (g > 0 && this.belly[i] >= 0 ? [i] : []));
    if (this.t > GRACE && loud.length) {
      this.caught = loud;
      for (const slot of loud) {
        this.pump[slot] = (1 - this.belly[slot]) / 2 / SCOLD.pumps.length;
        this.fear[slot] += 0.12;
        this.arena.emit({ type: 'out', slot, cue: 'puki' });
      }
      this.gas.fill(0); this.power.fill(0);
      this.enter('szidas');
    } else if (this.t >= this.hush) this.go();
  }

  /** Áll a jelenet, csak a lebukó hasa fújódik vissza, jól látható löketekben. Utána új csend nélkül indul tovább a lift. */
  private scold(dt: number): void {
    const { t } = this, now = (at: number) => t >= at && t - dt < at;
    if (now(SCOLD.hush)) this.arena.emit({ type: 'cue', slot: -1, cue: 'dobb' });
    if (SCOLD.pumps.some(now)) {
      for (const slot of this.caught) if (this.belly[slot] >= 0) this.belly[slot] = clamp01(this.belly[slot] + this.pump[slot]);
      this.arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
    }
    if (t >= SCOLD_LENGTH) this.go();
  }

  /** Megállás után: tovább a következő szintre, a földszinten pedig nyílik az ajtó. */
  private go(): void {
    if (this.floor) { if (this.spent > LONG) this.floor = 1; this.enter('megy'); }
    else {
      const most = Math.max(...this.belly);
      this.caught = this.belly.flatMap((b, i) => (b === most ? [i] : []));
      this.gas.fill(0);
      this.enter('ajto');
      this.arena.emit({ type: 'cue', slot: -1, cue: 'ding' });
    }
  }
}
