import type { Actor } from './actor.ts';
import { contains, type Block, type Level } from './level.ts';
import type { Rng } from './rng.ts';

export type ElementKind = 'bumper' | 'rugo' | 'hordo' | 'gozfuvoka' | 'magnes' | 'ventilator' | 'akna' | 'fureszlap';
export interface ElementEvent { kind: ElementKind; type: 'hit' | 'boom' | 'launch' | 'warn'; x: number; y: number; z: number }
export interface Ctx {
  dt: number;
  level: Level;
  actors: readonly Actor[];
  active: (i: number) => boolean;
  rng: Rng;
  emit: (e: ElementEvent) => void;
  /** Egy játékost elem talált el (elejti, amit cipel). `by`: aki az elemet működésbe hozta. */
  struck: (slot: number, by?: number) => void;
}
export interface ElementState { kind: ElementKind; x: number; y: number; z: number; angle: number; /** 0-1 animációs érték */ s: number; on: boolean }

const flatDist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** Egységvektor a-tól b felé; pontosan egymáson állva is érvényes. */
function dir(a: { x: number; z: number }, b: { x: number; z: number }) {
  const d = flatDist(a, b);
  return d > 1e-6 ? { x: (b.x - a.x) / d, z: (b.z - a.z) / d, d } : { x: 1, z: 0, d: 0 };
}

export abstract class Element {
  y = 0;
  angle = 0;
  constructor(readonly kind: ElementKind, public x: number, public z: number) {}
  abstract step(c: Ctx): void;
  protected abstract anim(): number;
  get on(): boolean { return true; }
  state(): ElementState { return { kind: this.kind, x: this.x, y: this.y, z: this.z, angle: this.angle, s: this.anim(), on: this.on }; }
  /** Mennyire veszélyes most itt állni, 0-1. A botok ebből látják, mit kerüljenek. */
  threat(_x: number, _z: number): number { return 0; }
  protected each(c: Ctx, fn: (a: Actor, slot: number) => void): void {
    c.actors.forEach((a, i) => { if (c.active(i)) fn(a, i); });
  }
  protected emit(c: Ctx, type: ElementEvent['type']): void { c.emit({ kind: this.kind, type, x: this.x, y: this.y, z: this.z }); }
}

/** Gumigomba: érkezési sebességtől függetlenül kidob, így mindig kiszámítható. */
export class Bumper extends Element {
  static readonly RADIUS = 0.9; static readonly HEIGHT = 1.3; static readonly KICK = 15;
  private squash = 0;
  constructor(x: number, z: number) { super('bumper', x, z); }
  override threat(x: number, z: number) { return Math.hypot(x - this.x, z - this.z) < 2 ? 0.4 : 0; }
  protected anim() { return this.squash; }
  step(c: Ctx) {
    this.squash = Math.max(0, this.squash - c.dt * 4);
    this.each(c, (a, i) => {
      if (a.y > Bumper.HEIGHT) return;
      const n = dir(this, a), reach = Bumper.RADIUS + a.radius;
      if (n.d >= reach) return;
      a.x = this.x + n.x * reach; a.z = this.z + n.z * reach;
      a.vx = n.x * Bumper.KICK; a.vz = n.z * Bumper.KICK;
      a.push(0, 3.5 * a.mass, 0, 0.12);
      this.squash = 1;
      c.struck(i);
      this.emit(c, 'hit');
    });
  }
}

/** Rugólap: magasra dob, a vízszintes lendület megmarad. */
export class Spring extends Element {
  static readonly RADIUS = 0.95; static readonly LAUNCH = 19;
  private pop = 0;
  constructor(x: number, z: number) { super('rugo', x, z); }
  override threat(x: number, z: number) { return Math.hypot(x - this.x, z - this.z) < 1.4 ? 0.3 : 0; }
  protected anim() { return this.pop; }
  step(c: Ctx) {
    this.pop = Math.max(0, this.pop - c.dt * 2.5);
    this.each(c, (a) => {
      if (!a.grounded || a.y > 0.4 || flatDist(this, a) > Spring.RADIUS) return;
      a.push(0, Spring.LAUNCH * a.mass, 0);
      this.pop = 1;
      this.emit(c, 'launch');
    });
  }
}

export interface Blast { radius: number; push: number; lift: number; stun: number }
/** Lökéshullám: középen a legerősebb, a széléig egyenletesen gyengül. */
export function explode(c: Ctx, at: { x: number; y: number; z: number }, b: Blast, by?: number): number[] {
  const out: number[] = [];
  c.actors.forEach((a, i) => {
    if (!c.active(i) || Math.abs(a.y + a.height / 2 - at.y) > b.radius) return;
    const n = dir(at, a);
    if (n.d >= b.radius) return;
    const f = 0.35 + 0.65 * (1 - n.d / b.radius);
    a.push(n.x * b.push * f, b.lift * f, n.z * b.push * f, b.stun);
    c.struck(i, by);
    out.push(i);
  });
  return out;
}

/** Robbanó hordó: ütésre meggyullad, majd robban, és a közeli hordókat is begyújtja. */
export class Barrel extends Element {
  static readonly RADIUS = 0.5; static readonly FUSE = 1.1; static readonly RESPAWN = 6;
  /** Egy lökéstől 4-5 egységet gurul, így többnyire még a pályán robban fel. */
  static readonly DRAG = 3; static readonly ROLL = 0.8;
  static readonly BLAST: Blast = { radius: 4, push: 26, lift: 11, stun: 0.6 };
  private vx = 0; private vz = 0;
  private fuse = -1; private gone = 0;
  /** Aki begyújtotta: övé a pont, ha valakit leröpít. */
  private by = -1;
  constructor(private readonly homeX: number, private readonly homeZ: number) { super('hordo', homeX, homeZ); }
  override get on() { return this.gone <= 0; }
  get lit() { return this.fuse >= 0; }
  protected anim() { return this.lit ? 1 - this.fuse / Barrel.FUSE : 0; }
  override threat(x: number, z: number) { return this.lit && Math.hypot(x - this.x, z - this.z) < Barrel.BLAST.radius ? 1 : 0; }
  ignite(after = Barrel.FUSE, by = -1): void { if (this.on && !this.lit) { this.fuse = after; this.by = by; } }

  step(c: Ctx, others: readonly Element[] = []) {
    if (this.gone > 0) {
      this.gone -= c.dt;
      if (this.gone <= 0) { this.x = this.homeX; this.z = this.homeZ; this.y = 0; this.vx = this.vz = 0; this.fuse = -1; }
      return;
    }
    const keep = Math.exp(-Barrel.DRAG * c.dt);
    this.vx *= keep; this.vz *= keep;
    this.x += this.vx * c.dt; this.z += this.vz * c.dt;
    this.angle += Math.hypot(this.vx, this.vz) * c.dt * 2;
    this.each(c, (a, i) => {
      if (a.y > 1) return;
      const n = dir(a, this), reach = Barrel.RADIUS + a.radius;
      if (n.d >= reach) return;
      this.x = a.x + n.x * reach; this.z = a.z + n.z * reach;
      const into = Math.max(0, a.vx * n.x + a.vz * n.z);
      this.vx = n.x * into * Barrel.ROLL; this.vz = n.z * into * Barrel.ROLL;
      if (into > 9 && !this.lit) { this.ignite(Barrel.FUSE, i); this.emit(c, 'warn'); } // Séta közben nem gyullad be, lökésre igen.
    });
    if (!c.level.blocks.some((b) => contains(b, this.x, this.z))) { this.gone = Barrel.RESPAWN; return; }
    if (!this.lit) return;
    this.fuse -= c.dt;
    if (this.fuse > 0) return;
    this.fuse = -1;
    this.gone = Barrel.RESPAWN;
    explode(c, { x: this.x, y: 0.5, z: this.z }, Barrel.BLAST, this.by);
    for (const o of others) if (o instanceof Barrel && o !== this && flatDist(o, this) < Barrel.BLAST.radius) o.ignite(0.18, this.by);
    this.emit(c, 'boom');
  }
}

/** Gőzfúvóka: figyelmeztet, majd felfelé dob mindenkit, aki rajta áll. */
export class Vent extends Element {
  static readonly RADIUS = 0.9; static readonly IDLE = 3; static readonly WARN = 0.8; static readonly BLOW = 0.7;
  private t: number;
  private warned = false;
  constructor(x: number, z: number, offset = 0) { super('gozfuvoka', x, z); this.t = offset; }
  get phase(): 'idle' | 'warn' | 'blow' { return this.t < Vent.IDLE ? 'idle' : this.t < Vent.IDLE + Vent.WARN ? 'warn' : 'blow'; }
  override threat(x: number, z: number) { return this.phase !== 'idle' && Math.hypot(x - this.x, z - this.z) < Vent.RADIUS + 0.6 ? 1 : 0; }
  protected anim() { return this.phase === 'idle' ? 0 : this.phase === 'warn' ? 0.5 : 1; }
  step(c: Ctx) {
    this.t = (this.t + c.dt) % (Vent.IDLE + Vent.WARN + Vent.BLOW);
    if (this.phase === 'idle') this.warned = false;
    if (this.phase === 'warn' && !this.warned) { this.warned = true; this.emit(c, 'warn'); }
    if (this.phase !== 'blow') return;
    this.each(c, (a, i) => {
      if (a.y > 1 || flatDist(this, a) > Vent.RADIUS + 0.3) return;
      const out = dir({ x: 0, z: 0 }, this); // A pálya széle felé sodor, ettől veszélyes.
      a.push(out.x * 6 * a.mass, 15 * a.mass, out.z * 6 * a.mass, 0.2);
      c.struck(i);
      this.emit(c, 'launch');
    });
  }
}

/** Mágnes: ki-be kapcsol, bekapcsolva maga alá húz. A nagy tömeg jobban ellenáll. */
export class Magnet extends Element {
  static readonly RADIUS = 8.5; static readonly PULL = 38; static readonly ON = 2.2; static readonly OFF = 3;
  private t = 0;
  constructor(x: number, z: number) { super('magnes', x, z); this.y = 3.4; }
  get pulling() { return this.t >= Magnet.OFF; }
  protected anim() { return this.pulling ? 1 : 0; }
  step(c: Ctx) {
    this.t = (this.t + c.dt) % (Magnet.ON + Magnet.OFF);
    if (!this.pulling) return;
    this.each(c, (a) => {
      const n = dir(a, this);
      if (n.d > Magnet.RADIUS || n.d < 0.3) return;
      const f = Magnet.PULL * (1 - 0.6 * n.d / Magnet.RADIUS) * c.dt;
      a.push(n.x * f, 0, n.z * f);
    });
  }
}

/** Ventilátor: a szögtartományában folyamatosan fúj, közelről erősebben. */
export class Fan extends Element {
  static readonly RANGE = 12; static readonly HALF = 0.45; static readonly FORCE = 42;
  constructor(x: number, z: number, angle: number, private readonly sway = 0) { super('ventilator', x, z); this.angle = angle; this.base = angle; }
  private readonly base: number; private t = 0;
  protected anim() { return 1; }
  step(c: Ctx) {
    this.t += c.dt;
    this.angle = this.base + Math.sin(this.t * 0.9) * this.sway;
    this.each(c, (a) => {
      const n = dir(this, a);
      const off = Math.atan2(Math.sin(Math.atan2(n.x, n.z) - this.angle), Math.cos(Math.atan2(n.x, n.z) - this.angle));
      if (n.d > Fan.RANGE || Math.abs(off) > Fan.HALF) return;
      const f = Fan.FORCE * (1 - 0.7 * n.d / Fan.RANGE) * c.dt;
      a.push(Math.sin(this.angle) * f, 0, Math.cos(this.angle) * f);
    });
  }
}

/** Akna: rálépve kattan, fél másodperc múlva robban. Aki gyors, még elszaladhat. Utána máshol jelenik meg. */
export class Mine extends Element {
  static readonly RADIUS = 0.5; static readonly DELAY = 0.5; static readonly RESPAWN = 3;
  static readonly BLAST: Blast = { radius: 2.6, push: 20, lift: 12, stun: 0.5 };
  private timer = -1; private gone = 0;
  constructor(x: number, z: number) { super('akna', x, z); }
  override get on() { return this.gone <= 0; }
  override threat(x: number, z: number) { return this.on && Math.hypot(x - this.x, z - this.z) < (this.timer >= 0 ? Mine.BLAST.radius : 1.3) ? 1 : 0; }
  protected anim() { return this.timer >= 0 ? 1 : 0; }
  step(c: Ctx) {
    if (this.gone > 0) {
      this.gone -= c.dt;
      // Valakinek a lába alatt bukkan fel újra, kicsit beljebb: aki mozog, megússza, aki ácsorog, kifelé repül.
      const under = this.gone > 0 ? [] : c.actors.filter((a, i) => c.active(i) && a.grounded);
      if (under.length) { const a = c.rng.pick(under); this.x = a.x * 0.93; this.z = a.z * 0.93; this.timer = Mine.DELAY; this.emit(c, 'warn'); }
      return;
    }
    if (this.timer < 0) {
      this.each(c, (a) => {
        if (this.timer < 0 && a.grounded && a.y < 0.4 && flatDist(this, a) < Mine.RADIUS + a.radius * 0.6) { this.timer = Mine.DELAY; this.emit(c, 'warn'); }
      });
      return;
    }
    this.timer -= c.dt;
    if (this.timer > 0) return;
    this.timer = -1;
    this.gone = Mine.RESPAWN;
    explode(c, { x: this.x, y: 0.5, z: this.z }, Mine.BLAST);
    this.emit(c, 'boom');
  }
}

/** Körfűrész: két pont között jár, átugorható. */
export class Saw extends Element {
  static readonly RADIUS = 1; static readonly HEIGHT = 0.8; static readonly PUSH = 24;
  private t = 0;
  private readonly length: number;
  constructor(private readonly from: { x: number; z: number }, private readonly to: { x: number; z: number }, private readonly speed = 6) {
    super('fureszlap', from.x, from.z);
    this.length = flatDist(from, to);
    if (!(this.length > 0)) throw new Error('A fűrész két végpontja nem lehet azonos');
    this.angle = Math.atan2(to.x - from.x, to.z - from.z);
  }
  /** Ahol most van, és amerre tart. */
  override threat(x: number, z: number) {
    const s = this.t < 1 ? 1 : -1, dx = x - this.x, dz = z - this.z, sin = Math.sin(this.angle), cos = Math.cos(this.angle);
    const along = (dx * sin + dz * cos) * s, side = Math.abs(dx * cos - dz * sin);
    return side < 1.8 && along > -1.5 && along < 3 ? 1 : 0;
  }
  protected anim() { return 1; }
  step(c: Ctx) {
    this.t = (this.t + (this.speed * c.dt) / this.length) % 2;
    const k = this.t < 1 ? this.t : 2 - this.t;
    this.x = this.from.x + (this.to.x - this.from.x) * k;
    this.z = this.from.z + (this.to.z - this.from.z) * k;
    this.each(c, (a, i) => {
      if (a.stun > 0 || a.y > Saw.HEIGHT) return;
      const n = dir(this, a);
      if (n.d >= Saw.RADIUS + a.radius * 0.5) return;
      a.push(n.x * Saw.PUSH * a.mass, 8 * a.mass, n.z * Saw.PUSH * a.mass, 0.5);
      c.struck(i);
      this.emit(c, 'hit');
    });
  }
}

export type TileState = 'ep' | 'repedt' | 'torott' | 'nincs';
/** Töredező jégtáblák: állás közben repednek, végül leszakadnak, később visszafagynak. */
export class IceField {
  static readonly R = 1.6;
  static readonly CRACK = 0.8; static readonly BREAK = 1.6; static readonly FALL = 2.2;
  readonly tiles: { x: number; z: number; wear: number; gone: number }[] = [];

  constructor(rings = 3, private readonly refreeze = 3.5) {
    for (let q = -rings; q <= rings; q++) {
      for (let r = -rings; r <= rings; r++) {
        if (Math.abs(q + r) > rings) continue;
        this.tiles.push({ x: IceField.R * Math.sqrt(3) * (q + r / 2), z: IceField.R * 1.5 * r, wear: 0, gone: 0 });
      }
    }
  }
  stateOf(i: number): TileState {
    const t = this.tiles[i];
    return t.gone > 0 ? 'nincs' : t.wear >= IceField.BREAK ? 'torott' : t.wear >= IceField.CRACK ? 'repedt' : 'ep';
  }
  blocks(): Block[] {
    return this.tiles.filter((t) => t.gone <= 0).map((t) => ({ shape: 'hex', x: t.x, z: t.z, r: IceField.R, top: 0, height: 0.7 }));
  }
  /** Visszatér: a most leszakadt táblák indexe. */
  step(dt: number, actors: readonly Actor[], active: (i: number) => boolean): number[] {
    const fell: number[] = [];
    this.tiles.forEach((t, i) => {
      if (t.gone > 0) {
        t.gone -= dt;
        if (t.gone <= 0) t.wear = 0;
        return;
      }
      const hex: Block = { shape: 'hex', x: t.x, z: t.z, r: IceField.R, top: 0, height: 0.7 };
      const stood = actors.some((a, s) => active(s) && a.grounded && Math.abs(a.y) < 0.1 && contains(hex, a.x, a.z));
      // A már törött tábla akkor is leszakad, ha közben leugrottak róla.
      if (stood || t.wear >= IceField.BREAK) t.wear += dt;
      if (t.wear >= IceField.FALL) { t.gone = this.refreeze; fell.push(i); }
    });
    return fell;
  }
}
