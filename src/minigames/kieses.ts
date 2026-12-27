import type { Arena } from './rules.ts';
import { award, beaten, clamp01, smooth } from './kozos.ts';

export const MENETEK = 3;
/** A korong sugara. Létszámtól független: a kirenderelt gép és tál pont ekkorához készült. */
export const FULL = 6.2;
/** `first`: az első menet előtt már lement a játék eleji 3-2-1, ezért csak egy pillanat. `again`: a többi előtt kifér a saját 3-2-1. */
export const PACE = { first: 0.3, again: 3, end: 2.2, silence: 0.6, /** Ennyi ideig látszik a DUPLA! felirat az utolsó menet 3-2-1-e előtt. */ double: 1 };
/** Itt állnak, ha kiestek: lábuk ilyen mélyen van a korong teteje alatt. A tálban ez nyakig ér, a gép mellett ez az asztal. */
export const FLOOR = -2.05;
const GRAVITY = 46;

export interface Spot { x: number; z: number }
export interface Stands {
  /** Szabad helyek a korong mellett, ahonnan a kiesettek nézik a többit. Legalább eggyel kevesebb kell, mint ahányan játszanak. */
  spots: readonly Spot[];
  /** Ilyen mélyre merül, mielőtt feljön. Asztalnál 0: puffan és kész. */
  dive: number;
  /** Milyen mélyen van a korong teteje alatt, ahol a kiesettek állnak. Alapból `FLOOR`. */
  floor?: number;
}
interface Parked { from: Spot & { y: number; vx: number; vy: number; vz: number }; to: Spot; t: number; /** Ennyi idő alatt ér le, illetve ér oda. */ down: number; over: number; landed: boolean }

/**
 * Három menet a korongon, visszatérés nélkül. Aki leesett, a menet végéig a korong mellől nézi a többit.
 * Aki később esik ki, többet kap (`beaten`).
 */
export class Kieses {
  phase: 'indul' | 'megy' | 'vege' = 'indul';
  /** A szakaszból eltelt mp. */
  t = 0;
  menet = 0;
  radius = FULL;
  /** Mikor esett ki, `Infinity`, amíg talpon van. */
  private out: number[];
  private readonly seats: (Parked | null)[];
  /** Akinek a helye már a lökéskor eldőlt. */
  private readonly aims: (Spot | null)[];
  private paid = false;

  private readonly floor: number;

  constructor(private readonly arena: Arena, private readonly stands: Stands, private readonly onstart: () => void, readonly full = FULL) {
    this.floor = stands.floor ?? FLOOR;
    this.radius = full;
    this.out = arena.actors.map(() => Infinity);
    this.seats = arena.actors.map(() => null);
    this.aims = arena.actors.map(() => null);
    arena.ground(this.full);
  }

  get done(): boolean { return this.menet >= MENETEK; }
  get alive(): number { return this.arena.actors.filter((_, i) => this.arena.playing(i) && this.out[i] === Infinity).length; }
  get start(): number { return this.menet ? PACE.again + (this.last ? PACE.double : 0) : PACE.first; }
  /** Az utolsó menet duplán számít, így az is fordíthat, aki lemaradt. */
  get last(): boolean { return this.menet === MENETEK - 1; }
  get count(): number | null {
    if (!this.menet || this.done) return null;
    if (this.phase === 'indul') return Math.max(1, Math.ceil(this.start - this.t));
    return this.phase === 'megy' && this.t < 0.6 ? 0 : null;
  }
  /** A vízben ül és szabadon úszhat: a helye. `null`, ha talpon van vagy még repül. */
  swimmer(slot: number): Spot | null { const p = this.seats[slot]; return p && p.t >= Math.max(p.over, p.down + 0.6) ? p.to : null; }
  /** Az úszó új helye. */
  swim(slot: number, to: Spot): void { const p = this.seats[slot]; if (p) p.to = to; }
  up(slot: number): boolean { return this.out[slot] === Infinity; }
  parked(slot: number): boolean { return this.seats[slot] !== null; }

  /** Kiesett: ívben egy szabad helyre repül a korong mellett. */
  launch(slot: number, dirX: number, dirZ: number, lift: number): void {
    const a = this.arena.actors[slot], to = this.free({ x: a.x + dirX * 4, z: a.z + dirZ * 4 });
    const air = lift / 34 + Math.sqrt(2 * (a.y + lift * lift / 68 - this.floor) / GRAVITY), reach = (1 - Math.exp(-1.2 * air)) / 1.2;
    this.aims[slot] = to;
    this.lose(slot);
    a.vx = a.vz = 0;
    a.push((to.x - a.x) / reach * a.mass, lift * a.mass, (to.z - a.z) / reach * a.mass, 3);
  }

  fell(slot: number): void {
    const a = this.arena.actors[slot], to = this.aims[slot] ?? this.free({ x: a.x + a.vx * 0.15, z: a.z + a.vz * 0.15 });
    const deep = Math.max(0, a.y - (this.floor - this.stands.dive)), vy = Math.min(0, a.vy), down = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * deep)) / GRAVITY;
    this.seats[slot] = { from: { x: a.x, y: a.y, z: a.z, vx: a.vx, vy, vz: a.vz }, to, t: 0, down, over: Math.max(down, Math.hypot(to.x - a.x, to.z - a.z) / 9), landed: false };
    a.stun = 0;
    this.lose(slot);
  }
  private lose(slot: number): void {
    if (this.phase !== 'megy' || !this.up(slot)) return;
    this.out[slot] = this.t;
    this.arena.emit({ type: 'out', slot, cue: 'ki' });
  }

  /** `shrink`: mekkora legyen most a korong, 0-1. */
  step(dt: number, shrink: (t: number) => number): void {
    const { arena } = this;
    this.t += dt;
    if (this.phase === 'indul') {
      if (this.t >= this.start) this.enter('megy');
    } else if (this.phase === 'megy') {
      this.radius = this.full * shrink(this.t);
      if (this.alive <= 1) this.enter('vege');
    } else {
      // A győztes megáll, különben a lendülete még lesodorná.
      arena.actors.forEach((a, i) => { if (this.up(i)) { arena.steer(i, 0, 0); a.vx *= 0.8; a.vz *= 0.8; a.guard = 0.2; } });
      if (!this.paid && this.t >= PACE.silence) { this.paid = true; award(arena, beaten(this.out.map((o, i) => (arena.playing(i) ? o : null))).map((p) => (this.last ? p * 2 : p))); }
      if (this.t >= PACE.end) this.next();
    }
    // A visszaszámlálás alatt senki sem mozdul.
    if (this.phase === 'indul') for (const a of arena.actors.filter((_, i) => arena.playing(i))) { a.stun = Math.max(a.stun, 0.05); a.guard = 0.1; a.vx = a.vz = 0; }
    arena.ground(this.radius);
    this.seats.forEach((p, i) => { if (p) this.settle(i, p, dt); });
  }

  /** A leesett a lendületével esik tovább, és közben a szabad helyére sodródik. */
  private settle(slot: number, p: Parked, dt: number): void {
    const a = this.arena.actors[slot], { from, to, down, over } = p, { dive } = this.stands;
    p.t += dt;
    const k = clamp01(p.t / over), s = smooth(k), swing = k * (1 - k) * (1 - k) * over;
    a.x = from.x + (to.x - from.x) * s + from.vx * swing;
    a.z = from.z + (to.z - from.z) * s + from.vz * swing;
    a.y = p.t < down ? from.y + from.vy * p.t - GRAVITY * p.t * p.t / 2 : this.floor - dive * (1 - smooth((p.t - down) / 0.6));
    a.vx = a.vy = a.vz = 0;
    a.angle = Math.atan2(-to.x, 9 - to.z); // Félig a pálya, félig a kamera felé néz.
    if (!p.landed && p.t >= down) { p.landed = true; a.grounded = true; this.arena.emit({ type: 'land', slot, cue: 'puff' }); }
  }
  private free(near: Spot): Spot {
    const near2 = (s: Spot, o?: Spot | null) => !!o && Math.hypot(o.x - s.x, o.z - s.z) < 1.5;
    const taken = [...this.seats.map((p) => p?.to), ...this.aims], far = (s: Spot) => Math.hypot(s.x - near.x, s.z - near.z);
    return this.stands.spots.filter((s) => !taken.some((o) => near2(s, o))).sort((a, b) => far(a) - far(b))[0] ?? this.stands.spots[0];
  }

  private enter(phase: Kieses['phase']): void { this.phase = phase; this.t = 0; this.paid = false; }

  private next(): void {
    this.menet++;
    this.enter('indul');
    this.radius = this.full;
    this.arena.ground(this.full);
    this.arena.actors.forEach((_, i) => { this.out[i] = Infinity; this.seats[i] = this.aims[i] = null; if (this.arena.playing(i)) this.arena.revive(i); });
    this.onstart();
  }
}
