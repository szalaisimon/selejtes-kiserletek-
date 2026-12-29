import type { Action } from '../../shared/protocol.ts';
import type { Arena, Rules } from '../rules.ts';
import { award, beaten, lineup, smooth, szint } from '../kozos.ts';
import { KEDVEK, LOWEST, SAFE_Z, TOP, type PresState, type Where } from './state.ts';

export const ROUNDS = 4;
/** `enter`: az első menet előtt már ment egy visszaszámlálás. `again`: a többi előtt visszaballagnak, aztán 3, 2, 1, az utolsó előtt még `double` ideig DUPLA!. */
export const TIMING = { enter: 1, again: 2.5, double: 0.9, beat: 0.6, slam: 0.13, down: 0.75, up: 2, leap: 0.34 };
/** Menetenként ennyi mp után csaphat le a leghamarabb és a legkésőbb: egyre idegesebb. */
export const WINDOW: readonly (readonly [number, number])[] = [[2.4, 7.5], [2, 7], [1.6, 6.5], [1.2, 6]];
/** Türelmetlen prés: szinte rögtön lecsaphat, és az első menetben is ijesztget. */
export const HAMAR: typeof WINDOW = [[1, 5], [0.9, 4.5], [0.8, 4], [0.7, 3.6]];
/** Aki ennyivel a csapás előtt ugrott ki, azt még odacsípte: félig laposan ér ki. */
export const CLOSE = 0.3;
const GAP = 2.75;

/** Ereszkedés egyik mozdulata: `to` magasságig `len` mp alatt. A `hirtelen` a beugratás, az elején esik le. */
interface Move { at: number; len: number; from: number; to: number; sudden: boolean }

/** Gyávanyúl: aki utoljára ugrik ki a prés alól, az kapja a legtöbbet. Aki alatta marad, semmit. */
export class Pres implements Rules<PresState> {
  private phase: PresState['phase'] = 'be';
  private t = 0;
  private round = 0;
  private height = TOP;
  private moves: Move[] = [];
  private slamAt = 0;
  private slamFrom = TOP;
  /** Mikor ért le a lap. */
  private slammed = 0;
  private where: Where[];
  /** Mikor ugrott ki. */
  private left: number[];
  /** Hajszálon múlt. */
  private close: boolean[];
  private leap: number[];
  private spots: number[];
  /** 0 gyáva, 1 vakmerő. A botok jelleme a játék végéig megmarad. */
  private nerve: number[];
  private plan: number[] = [];
  /** Menetenként a prés kedve: az első mindig álmos, abból tanulják meg a szabályt. */
  private readonly kedvek: number[];

  constructor(private readonly arena: Arena) {
    this.where = arena.actors.map(() => 'ures');
    this.left = arena.actors.map(() => 0);
    this.leap = arena.actors.map(() => 1);
    this.close = arena.actors.map(() => false);
    this.spots = lineup(arena, GAP);
    this.nerve = arena.actors.map(() => arena.rng.next());
    // A könnyű gép gyáván hamar kiugrik, a nehéz se nem gyáva, se nem vakmerő.
    this.nerve = this.nerve.map((n, i) => szint(arena, i, n * 0.35, n, 0.3 + 0.35 * n));
    this.kedvek = [0, ...arena.rng.shuffle([1, 2, 3, 4])];
    this.begin();
  }
  private get kedv(): number { return this.kedvek[Math.min(this.round, ROUNDS - 1)]; }

  get done(): boolean { return this.round >= ROUNDS; }
  /** Az utolsó menet duplán számít, így a lemaradó is fordíthat. */
  private get last(): boolean { return this.round === ROUNDS - 1; }
  private get start(): number { return this.round ? TIMING.again + (this.last ? TIMING.double : 0) : TIMING.enter; }
  /** Minél lejjebb a lap, annál feszültebb. A csapás után dermedt csend. */
  get tension(): number | null {
    if (this.phase === 'lent' || (this.phase === 'fel' && this.t < 0.5)) return null;
    return this.phase === 'ereszkedik' ? 0.25 + 0.75 * (TOP - this.height) / (TOP - LOWEST) : 0.1;
  }

  /** Az első menetet a játék közös visszaszámlálása indítja, a többit ez. Amíg tart, a gomb nem él. */
  get count(): number | null {
    if (!this.round || this.done) return null;
    if (this.phase === 'ereszkedik') return this.t < 0.5 ? 0 : null;
    const left = this.start - this.t, three = 3 * TIMING.beat;
    if (this.phase !== 'be' || left > three + (this.last ? TIMING.double : 0)) return null;
    return left > three ? 4 : Math.max(1, Math.ceil(left / TIMING.beat));
  }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.spots?.[slot] ?? 0, z: 0, angle: 0 }; }

  /** A nyomás valódi ideje számít, nem az, mikor ért ide: aki a csapás előtt nyomott, azt a lassú wifi sem lapíthatja ki. */
  press(slot: number, action: Action, late = 0): void {
    const saved = this.phase === 'lent' && this.where[slot] === 'lapos' && this.t < late;
    if (action !== 'tap' || !saved && (this.phase !== 'ereszkedik' || this.where[slot] !== 'alatt')) return;
    this.where[slot] = 'kint';
    this.left[slot] = Math.max(0, saved ? this.slammed - (late - this.t) : this.t - late);
    this.close[slot] = saved;
    this.leap[slot] = 0;
    this.arena.emit({ type: 'cue', slot, cue: 'hopp' });
  }

  bot(slot: number, dt: number): void {
    if (this.phase !== 'ereszkedik' || this.where[slot] !== 'alatt') return;
    const { rng } = this.arena, move = this.moves.find((m) => m.sudden && this.t >= m.at && this.t < m.at + 0.6);
    // A hirtelen zuhanás megijeszti a gyávábbat, de csak emberi reakcióidő után.
    if (move && this.t > move.at + 0.28 && rng.chance((1.1 - this.nerve[slot]) * 1.6 * dt)) this.press(slot, 'tap');
    // Ha már csak ő van alatta, még kivár egy pillanatot, aztán nem kísérti a sorsot.
    if (this.where.filter((w) => w === 'alatt').length === 1) this.plan[slot] = Math.min(this.plan[slot], this.t + 0.35 + rng.next() * 0.5);
    if (this.t >= this.plan[slot]) this.press(slot, 'tap');
  }

  step(dt: number): void {
    const { arena } = this;
    this.t += dt;
    if (this.phase === 'be') {
      this.height = TOP;
      if (this.t >= this.start) this.enter('ereszkedik');
    } else if (this.phase === 'ereszkedik') {
      this.height = this.at(this.t);
      if (this.moves.some((m) => m.sudden && this.t >= m.at + m.len && this.t - dt < m.at + m.len) && this.t < this.slamAt) this.arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
      if (!this.where.includes('alatt')) this.slamAt = Math.min(this.slamAt, this.t + 0.5);
      if (this.t >= this.slamAt) {
        this.slamFrom = this.height;
        const k = (this.t - this.slamAt) / TIMING.slam;
        this.height = Math.max(0, this.slamFrom * (1 - k * k));
        if (k >= 1) this.slam();
      }
    } else if (this.phase === 'lent') {
      this.height = 0;
      if (this.t >= TIMING.down) { this.enter('fel'); award(arena, beaten(this.where.map((w, i) => (w === 'ures' ? null : w === 'lapos' ? -1 : this.left[i]))).map((p) => (this.last ? p * 2 : p))); }
    } else {
      this.height = TOP * smooth(this.t / 0.9);
      if (this.t >= TIMING.up) { this.round++; this.begin(); }
    }
    this.place(dt);
  }

  state(): PresState {
    return { kind: 'pres', kedv: this.arena.mutans ? -1 : this.kedv, phase: this.phase, t: Math.round(this.t * 100) / 100, height: Math.round(this.height * 100) / 100, where: this.where, close: this.close };
  }

  private enter(phase: PresState['phase']): void { this.phase = phase; this.t = 0; }

  private begin(): void {
    const { arena } = this, { rng } = arena;
    this.enter('be');
    this.spots = lineup(arena, GAP);
    arena.actors.forEach((_, i) => { this.where[i] = arena.playing(i) ? 'alatt' : 'ures'; });
    this.close.fill(false);
    const [soon, late] = (arena.mutans ? HAMAR : WINDOW)[Math.min(this.round, ROUNDS - 1)];
    this.slamAt = rng.range(soon, late);
    // Ereszkedik, megáll, az első kör után néha hirtelen a fejükre zuhan (ijesztgetés), vagy visszahúzódik egy kicsit.
    this.moves = [];
    const k = arena.mutans ? { ...KEDVEK[0], le: [0.5, 1.4] as [number, number], len: [0.5, 1.1] as [number, number], var: [0.15, 0.7] as [number, number] } : KEDVEK[this.kedv];
    let at = 0.2, from = TOP, emelt = false;
    while (at < late) {
      const room = from - LOWEST, sudden = (this.round > 0 || !!arena.mutans) && rng.chance(arena.mutans ? 0.55 : k.zuhan * (0.8 + 0.2 * this.round)), back: boolean = !sudden && from < 5.6 && !emelt && rng.chance(arena.mutans ? 0.25 : k.vissza);
      const to = back ? from + rng.range(0.4, arena.mutans ? 1.1 : 0.5 + 0.7 * k.le[1]) : from - Math.min(room, sudden ? rng.range(1.2, 2.6) : rng.range(...k.le)), len = sudden ? 0.12 : rng.range(...k.len);
      emelt = back;
      this.moves.push({ at, len, from, to, sudden });
      from = to;
      at += len + rng.range(...k.var);
    }
    // A bot a saját idegei szerint dönt, a csapás idejét nem ismeri.
    this.plan = this.nerve.map((n) => soon * 0.7 + (late - soon) * (n * 0.62 + rng.range(0, 0.38)));
  }

  private at(t: number): number {
    let height = TOP;
    for (const m of this.moves) { if (t < m.at) break; const k = Math.min(1, (t - m.at) / m.len); height = m.from + (m.to - m.from) * (m.sudden ? k * k : smooth(k)); }
    return height;
  }

  private slam(): void {
    this.slammed = this.t;
    this.enter('lent');
    this.arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
    this.where.forEach((w, i) => { if (w === 'alatt') { this.where[i] = 'lapos'; this.arena.emit({ type: 'out', slot: i, cue: 'pukk' }); } else if (w === 'kint') this.close[i] = this.slammed - this.left[i] < CLOSE; });
  }

  /** A figurák helye: a prés alatt, kiugrás közben vagy a kamera előtti biztos sávban. */
  private place(dt: number): void {
    this.arena.actors.forEach((a, i) => {
      const w = this.where[i], before = { x: a.x, z: a.z };
      if (w === 'ures') return;
      a.x = this.spots[i];
      a.angle = 0;
      a.grounded = true;
      if (w === 'kint') {
        this.leap[i] = Math.min(1, this.leap[i] + dt / TIMING.leap);
        const k = this.leap[i];
        a.z = SAFE_Z * k;
        a.y = 4 * k * (1 - k) * 1.5;
        a.grounded = k >= 1;
      } else {
        // Az új kör elején mindenki visszaballag.
        a.z = this.phase === 'be' && this.round > 0 ? SAFE_Z * (1 - smooth(this.t / 0.8)) * (this.leap[i] >= 1 ? 1 : 0) : 0;
        a.y = 0;
        if (this.phase === 'be' && this.t > 0.95) this.leap[i] = 0;
      }
      a.vx = dt ? (a.x - before.x) / dt : 0;
      a.vz = dt ? (a.z - before.z) / dt : 0;
    });
  }
}
