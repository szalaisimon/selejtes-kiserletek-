import type { Controls } from '../../shared/modes.ts';
import type { Action, Effect } from '../../shared/protocol.ts';
import type { Arena, Rules } from '../rules.ts';
import { award, beaten, clamp01, lineup, smooth } from '../kozos.ts';
import { BACK_ROW, GOO, HOVER, POPS, SIDE, SWING, type KosarState, type Where } from './state.ts';

export const ROUNDS = 5;
/**
 * `settle`: ennyi idő van választani. Ha már mindenki döntött, legfeljebb `ready` mp marad: ennyi a 3-2-1.
 * `snap`: az ugrás kezdetétől a szakadásig. Mindig ugyanannyi, mert addigra minden eldőlt: ez csak az izgalom.
 */
export const TIMING = { enter: 1.1, /** Az utolsó menet előtt ennyivel tovább áll a kép, amíg a DUPLA! látszik. */ double: 0.6, settle: 6, ready: 3, snap: 1.95, gag: 2.3, flight: 0.62, /** Ennyi késéssel indulnak egymás után. */ stagger: 0.05, award: 1.35 } as const;
const GRAVITY = 42, SUNK = -8, PEEK = GOO - 1.15;

type Side = 0 | 1;
interface Load { side: Side; /** A választás alatt esett ki valaki, és ez a súly pótolja. */ late: boolean; /** Súly helyett lufi: eggyel könnyebb tőle a kosár. */ lufi?: boolean }
const nyom = (l: Load): number => (l.lufi ? -1 : 1);
interface Seat {
  /** Ebben a kosárban ül, vagy ebbe ugrik. */
  side: Side;
  /** A titkos választása. `null`: még nem nyomott, így marad, ahol van. */
  want: Side | null;
  /** Az ugrás 0-1, 1: bent ül. Kis mínuszról indul, hogy ne egyszerre rugaszkodjanak el. */
  air: number;
  /** Helyben szökkenés: ezzel jelzi, hogy választott. */
  hop: number;
  /** Itt érte a szakadás, innen zuhan. */
  fell: { x: number; y: number; z: number } | null;
}

/**
 * A botok jelleme. Egy játékon belül állandó, hogy ki lehessen ismerni: `makacs` szívesen marad, `kapkodo` találomra dönt,
 * `ovatos` a könnyebb oldalra megy, `ravasz` a súlyosabbra, mert szerinte a többiek úgyis a könnyebbre tolonganak.
 */
type Temper = 'makacs' | 'kapkodo' | 'ovatos' | 'ravasz';
const TEMPERS: Temper[] = ['makacs', 'kapkodo', 'ovatos', 'ravasz', 'ovatos', 'kapkodo'];

/** Két kosár egy mérlegen. Mindenki titokban választ, aztán egyszerre ugranak, és a nehezebbik leszakad. Holtpont nincs: a súlyok páratlanra egészítik ki a létszámot. */
export class Kosar implements Rules<KosarState> {
  private phase: KosarState['phase'] = 'be';
  private t = 0;
  private round = 0;
  /** Ennyi mp van még a választásra. */
  private left: number = TIMING.settle;
  private tilt = 0;
  private swing = 0;
  private y: [number, number] = [0, 0];
  private down: [boolean, boolean] = [false, false];
  /** Az ugrás pillanatában dől el, melyik oldal a nehezebb. Aki utána lép ki, már nem változtat rajta. */
  private heavy: Side = 0;
  private loads: Load[] = [];
  private paid = false;
  private seats: Seat[];
  /** Ennyi mp múlva dönt a bot. */
  private wait: number[];
  private readonly tempers: Temper[];

  constructor(private readonly arena: Arena) {
    // Felváltva ülnek be, így a mérleg nagyjából egyensúlyból indul.
    this.seats = arena.actors.map((_, i) => {
      const side: Side = arena.actors.filter((_, j) => j < i && arena.playing(j)).length % 2 ? 1 : 0;
      return { side, want: null, air: 1, hop: 1, fell: null };
    });
    this.wait = arena.actors.map(() => 0);
    this.tempers = arena.rng.shuffle(TEMPERS);
    this.begin();
  }

  get done(): boolean { return this.round >= ROUNDS; }
  /** Az utolsó menet duplán számít, így a lemaradó is fordíthat. */
  private get last(): boolean { return this.round === ROUNDS - 1; }
  get count(): number | null {
    if (this.phase === 'valt') return this.left <= 3 ? Math.max(1, Math.ceil(this.left)) : null;
    return this.last && this.phase === 'be' && this.t >= 0.2 ? 4 : null;
  }
  get tension(): number | null {
    if (this.phase === 'zuhan') return this.t < HOVER + 0.3 ? null : 0.1;
    return this.phase === 'recseg' ? 0.7 + 0.3 * clamp01(this.t / TIMING.snap) : this.phase === 'valt' ? 0.2 + 0.35 * (1 - this.left / TIMING.settle) : 0.1;
  }

  spawn(slot: number): { x: number; z: number; angle: number } {
    const p = this.home(slot, this.seats?.[slot].side ?? 0);
    return { x: p.x, z: p.z, angle: 0 };
  }

  /** A saját telefonján világít, amit választott. */
  controls(slot: number): Controls | null {
    const { want } = this.seats[slot];
    if (want === null) return null;
    return { stick: false, buttons: [{ action: 'left', label: 'BAL', on: want === 0 }, { action: 'right', label: 'JOBB', on: want === 1 }] };
  }

  /** Bármikor meggondolhatja magát, amíg el nem ugranak. */
  press(slot: number, action: Action): void {
    if ((this.phase !== 'be' && this.phase !== 'valt') || (action !== 'left' && action !== 'right')) return;
    const s = this.seats[slot], want: Side = action === 'left' ? 0 : 1;
    // A feljövetel alatt is választhat. Később a meggondolását ne árulja el egy újabb szökkenés.
    if (s.want === null) { this.cue('tikk', slot); s.hop = 0; }
    s.want = want;
  }

  step(dt: number): void {
    this.t += dt;
    for (const s of this.seats) s.hop = Math.min(1, s.hop + dt / 0.3);
    if (this.phase === 'be') {
      if (this.t >= TIMING.enter + (this.last ? TIMING.double : 0)) { this.enter('valt'); this.down = [false, false]; for (const s of this.seats) s.fell = null; }
    } else if (this.phase === 'valt') {
      this.left -= dt;
      if (this.left > TIMING.ready && this.seats.every((s, i) => !this.arena.playing(i) || s.want !== null)) this.left = TIMING.ready;
      if (this.left <= 0) this.lock();
    } else if (this.phase === 'recseg') {
      this.fly(dt);
      const passed = (at: number) => this.t >= at && this.t - dt < at;
      if (passed(POPS[0])) this.cue('ajto');
      if (passed(POPS[1])) this.cue('tikk');
      if (this.t >= TIMING.snap) this.snap();
    } else {
      if (!this.paid && this.t >= TIMING.award) {
        this.paid = true;
        award(this.arena, beaten(this.seats.map((s, i) => (this.arena.playing(i) ? (this.down[s.side] ? 0 : 1) : null))).map((p) => (this.last ? p * 2 : p)));
      }
      if (this.t >= TIMING.gag) { this.round++; this.begin(); }
    }
    this.balance(dt);
    this.place(dt);
  }

  state(): KosarState {
    const r = (n: number) => Math.round(n * 100) / 100;
    const where = this.seats.map((s, i): Where => (!this.arena.playing(i) ? 'ures' : s.fell ? 'zuhan' : s.air < 1 ? 'ugrik' : s.side ? 'jobb' : 'bal'));
    return {
      kind: 'kosar', phase: this.phase, t: r(this.t), tilt: Math.round(this.tilt * 1000) / 1000, y: [r(this.y[0]), r(this.y[1])], down: this.down, suly: this.counts(),
      where, kesz: this.seats.map((s, i) => (this.phase === 'valt' && this.arena.playing(i) && s.want !== null ? '1' : '0')).join(''),
      weights: this.loads.map((l) => ({ side: l.side, h: r(this.height(l)), lufi: !!l.lufi })),
    };
  }

  bot(slot: number, dt: number): void {
    if (this.phase !== 'valt' || this.seats[slot].want !== null) return;
    this.wait[slot] -= dt;
    if (this.wait[slot] > 0) return;
    const { rng } = this.arena, load = [0, 1].map((side) => this.loads.filter((l) => l.side === side).reduce((s, l) => s + nyom(l), 0)), { side } = this.seats[slot];
    // Súly nélkül az az oldal számít könnyebbnek, ahol most kevesebben ülnek.
    const people = this.counts(), light: Side = load[0] !== load[1] ? (load[0] < load[1] ? 0 : 1) : people[0] < people[1] ? 0 : 1, other: Side = light ? 0 : 1, temper = this.tempers[slot];
    // A nehezebb oldal ritkán jön be, de akkor sokat ér. A botok inkább a könnyebbre húznak: ezt lehet kihasználni.
    // A könnyebb oldal esélye a súlyok arányával nő. Négy főnél egy súllyal kb. 62% ad azonos várható pontot a két választásnak.
    const alap = 0.5 + 0.46 * this.loads.length / Math.max(1, this.people());
    const elteres = temper === 'makacs' ? (side === light ? 0.1 : -0.1) : temper === 'ovatos' ? 0.09 : temper === 'ravasz' ? -0.12 : 0;
    const to = rng.chance(alap + elteres) ? light : other;
    this.press(slot, to ? 'right' : 'left');
  }

  private cue(cue: Effect, slot = -1): void { this.arena.emit({ type: 'cue', slot, cue }); }
  private enter(phase: KosarState['phase']): void { this.phase = phase; this.t = 0; }

  private begin(): void {
    this.enter('be');
    this.paid = false;
    this.left = TIMING.settle;
    for (const s of this.seats) { s.want = null; s.air = s.hop = 1; }
    this.wait = this.wait.map(() => this.arena.rng.range(0.6, 3.4));
    this.plan();
  }

  /**
   * A menet súlyai: mind egy oldalon, mindenki látja, még mielőtt választ. Annyi, hogy a létszámmal együtt páratlan legyen, így sosincs holtpont,
   * és már egy emberrel is nyerhessen a súlyos oldal: súly + 1 < létszám - 1. Két figuránál csak az egy súly kerüli el a döntetlent.
   * Az öt- és hatfős játék harmadik és utolsó menetében több súly van.
   */
  private plan(): void {
    const { rng } = this.arena, people = this.people(), most = people === 2 ? 1 : Math.max(0, Math.min(3, people - 3)), fits = [0, 1, 2, 3].filter((n) => n <= most && (n + people) % 2 === 1);
    const n = this.round % 2 === 0 && this.round ? fits[fits.length - 1] ?? 0 : fits[0] ?? 0, side: Side = rng.chance(0.5) ? 1 : 0;
    // Az első menet után, ha csak egy dolog jön, néha lufi az: ugyanaz a fejtörő a másik oldalról. A súly + lufi páros sosem keveredik.
    const lufis = this.round > 0 && n === 1 && people > 2 && rng.chance(0.5);
    // Titkos súly: a választás alatt semmi sem látszik, csak az ugrás után zuhan le (`lock`).
    this.loads = this.arena.mutans ? [] : Array.from({ length: n }, () => ({ side, late: false, lufi: lufis }));
  }
  private people(): number { return this.seats.filter((_, i) => this.arena.playing(i)).length; }

  /** Vége a választásnak: mindenki egyszerre ugrik. Innentől semmi sem változtat az eredményen. */
  private lock(): void {
    // Ha közben jött vagy ment valaki, egy súly pótolja, hogy ne lehessen holtpont.
    if (this.arena.mutans) { const side: Side = this.arena.rng.chance(0.5) ? 1 : 0; for (let n = this.people() % 2 ? 2 : 1; n > 0; n--) this.loads.push({ side, late: true }); }
    else if ((this.people() + this.loads.length) % 2 === 0) this.loads.push({ side: this.arena.rng.chance(0.5) ? 1 : 0, late: true });
    this.enter('recseg');
    let n = 0;
    this.seats.forEach((s, i) => {
      if (!this.arena.playing(i) || s.want === null || s.want === s.side) return;
      s.side = s.want;
      s.air = -(TIMING.stagger * n++) / TIMING.flight;
      s.hop = 1;
      this.cue('hopp', i);
    });
    const total = [0, 1].map((side) => this.loads.filter((l) => l.side === side).reduce((s, l) => s + nyom(l), 0) + this.seats.filter((s, i) => this.arena.playing(i) && s.side === side).length);
    this.heavy = total[1] > total[0] ? 1 : 0;
  }

  /** Mennyivel van egy súly a helye fölött. */
  private height(l: Load): number {
    const { t, phase } = this, leave = this.done ? 0 : Math.max(0, t - (TIMING.gag - 0.45)) / 0.45;
    if (phase === 'zuhan') return 9 * leave * leave;
    if (phase === 'be') return 8 * (1 - smooth((t - 0.45) / 0.45));
    return phase === 'recseg' && l.late ? 8 * (1 - clamp01(t / 0.6) ** 2) : 0;
  }

  /** Mennyit nyom most a két kosár: aki a levegőben van, az akkor, amikor leér. */
  private counts(): [number, number] {
    const n: [number, number] = [0, 0];
    for (const l of this.loads) if (this.height(l) < 0.1 || this.phase === 'zuhan') n[l.side] += nyom(l);
    this.seats.forEach((s, i) => { if (this.arena.playing(i) && s.air >= 1) n[s.side]++; });
    return n;
  }

  private fly(dt: number): void {
    for (const s of this.seats) {
      if (s.air >= 1) continue;
      s.air = Math.min(1, s.air + dt / TIMING.flight);
      if (s.air >= 1) this.swing += (s.side ? 1 : -1) * 0.9;
    }
  }

  private snap(): void {
    this.down = [this.heavy === 0, this.heavy === 1];
    this.enter('zuhan');
    this.cue('pukk');
    this.seats.forEach((s, i) => { if (this.arena.playing(i) && this.down[s.side]) s.fell = { ...this.home(i, s.side), y: this.y[s.side] }; });
  }

  /** A mérleg puhán követi a létszámot, alig leng túl. */
  private balance(dt: number): void {
    const [left, right] = this.counts(), diff = right - left, free = this.phase === 'zuhan';
    const want = free ? (this.down[0] ? -1.35 : 1.35) : this.phase === 'be' && this.t < 0.9 ? 0 : Math.sign(diff) * (1 - 0.5 ** Math.abs(diff));
    this.swing += (46 * (want - this.tilt) - 9.5 * this.swing) * dt;
    this.tilt += this.swing * dt;
    // Pattanásonként lejjebb zökken az, amelyik le fog szakadni.
    const pops = this.phase === 'recseg' ? POPS.reduce((n, at) => n + smooth((this.t - at) / 0.12), 0) : 0;
    this.y = this.y.map((y, s) => {
      const level = (s ? -1 : 1) * this.tilt * SWING - (s === this.heavy ? pops * 0.2 : 0);
      if (!this.down[s]) return free ? Math.max(y, level) : level;
      if (free) return Math.max(SUNK, y - GRAVITY * 0.8 * this.t * dt);
      return SUNK + (level - SUNK) * smooth(this.t / 0.9);
    }) as [number, number];
  }

  /** Mindenkinek állandó helye van mindkét kosárban, így nem kell senkit arrébb tolni. Öt fölött két sorban állnak. */
  private home(slot: number, side: Side): { x: number; y: number; z: number } {
    const { arena } = this, n = arena.actors.filter((_, i) => arena.playing(i)).length, order = lineup(arena, 1)[slot];
    const odd = Math.round(order + (n - 1) / 2) % 2, rows = n > 4;
    return { x: (side ? SIDE : -SIDE) + order * (rows ? 1.2 : n > 3 ? 1.8 : 2.1), y: rows && odd ? BACK_ROW : 0.2, z: odd ? (rows ? -1.1 : -0.35) : 0.2 };
  }

  private place(dt: number): void {
    const deep = GOO - 3.4;
    this.arena.actors.forEach((a, i) => {
      if (!this.arena.playing(i)) return;
      const s = this.seats[i], to = this.home(i, s.side), was = { x: a.x, z: a.z };
      let { x, z } = to, y = this.y[s.side] + to.y, angle = 0;
      if (s.fell) {
        if (this.phase === 'zuhan') {
          const f = s.fell, k = Math.max(0, this.t - HOVER), before = a.y;
          x = f.x; z = f.z;
          y = Math.max(deep, f.y - GRAVITY / 2 * k * k);
          if (y < GOO - 0.5 && before >= GOO - 0.5 && k < 0.7) this.arena.emit({ type: 'out', slot: i, cue: 'puff' });
          // Kikukucskál a vízből.
          if (k > 0.65) y = deep + (PEEK - deep) * smooth((k - 0.65) / 0.3);
        } else y = Math.max(PEEK, y); // A kosár magával emeli.
      } else if (s.air < 1) {
        // A jobbra ugró elöl és magasan, a balra ugró mögötte és alacsonyabban száll: nem mennek át egymáson.
        const k = clamp01(s.air), from = this.home(i, s.side ? 0 : 1), low = this.y[1 - s.side] + from.y;
        x = from.x + (x - from.x) * k;
        z = from.z + (z - from.z) * k + Math.sin(Math.PI * k) * (s.side ? 2.9 : 1.7);
        y = low + (y - low) * k + 4 * k * (1 - k) * (s.side ? 2.5 : 1.6);
        angle = s.side ? 1 : -1;
      } else y += 4 * s.hop * (1 - s.hop) * 0.6;
      Object.assign(a, { x, y, z, angle, grounded: s.air >= 1 && !s.fell, vx: dt ? (x - was.x) / dt : 0, vz: dt ? (z - was.z) / dt : 0 });
    });
  }
}
