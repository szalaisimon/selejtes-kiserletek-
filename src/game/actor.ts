import { groundAt, wallPush, type Level } from './level.ts';

/** Az alapértékek. A mutációk ezeket szorozzák (lásd `Modifiers`). */
export const TUNING = {
  accel: 62, airControl: 0.45, friction: 7.5, airFriction: 1.2,
  gravity: 34, fallGravity: 46, maxFall: 30,
  jumpSpeed: 12.5, jumpCut: 0.45, coyote: 0.1, jumpBuffer: 0.12,
  dashSpeed: 18, dashTime: 0.16, dashCooldown: 0.7,
  radius: 0.8, height: 2.3, stepUp: 0.3, maxSpeed: 30,
};

export interface Modifiers {
  speed: number; jump: number; dash: number;
  /** Nagyobb tömeg: nehezebb ellökni, és nagyobbat lök. */
  mass: number;
  size: number;
  /** Futás közbeni tapadás. 1 alatt csúszkál. */
  grip: number;
}
export const NO_MODIFIERS: Readonly<Modifiers> = { speed: 1, jump: 1, dash: 1, mass: 1, size: 1, grip: 1 };

export type ActorEvent = 'jump' | 'land' | 'dash';

export class Actor {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  /** Nézési irány: 0 = +Z, a szög +X felé nő. */
  angle = 0;
  grounded = true;
  mods: Modifiers = { ...NO_MODIFIERS };
  /** Eddig (mp) nem irányítható. */
  stun = 0;
  /** Eddig (mp) nem lökhető el újra. */
  guard = 0;
  /** Eddig (mp) áll az idő számára: a becsapódás pillanata. */
  freeze = 0;
  events: ActorEvent[] = [];

  /** Merre húzza a játékos a kart. */
  wishX = 0; wishZ = 0;
  private coyote = 0; private buffer = 0;
  private cooldown = 0;
  private dashLeft = 0;
  private rising = false; private cutWanted = false;

  get radius(): number { return TUNING.radius * this.mods.size; }
  get height(): number { return TUNING.height * this.mods.size; }
  get mass(): number { return this.mods.mass; }
  get speed(): number { return Math.hypot(this.vx, this.vz); }
  get dashing(): boolean { return this.dashLeft > 0; }
  /** Amerre a játékos most menni akar, vagy ha áll, amerre néz. */
  get heading(): number { return Math.hypot(this.wishX, this.wishZ) > 0.1 ? Math.atan2(this.wishX, this.wishZ) : this.angle; }
  get dashReady(): boolean { return this.cooldown <= 0; }

  place(x: number, y: number, z: number, angle = 0): void {
    Object.assign(this, { x, y, z, angle, vx: 0, vy: 0, vz: 0, stun: 0, guard: 0, freeze: 0, grounded: true });
    this.coyote = this.buffer = this.cooldown = this.dashLeft = 0;
    this.rising = this.cutWanted = false;
  }

  /** Kívánt mozgás, legfeljebb 1 hosszú. Érvénytelen bemenetnél megáll. */
  move(x: number, z: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(z)) { this.wishX = this.wishZ = 0; return; }
    const n = Math.max(1, Math.hypot(x, z));
    this.wishX = x / n;
    this.wishZ = z / n;
  }

  /** Kicsit korai gombnyomás sem vész el: földet éréskor teljesül. */
  jump(): void { this.buffer = TUNING.jumpBuffer; this.cutWanted = false; }

  /** A gomb korai elengedése kisebb ugrást ad. */
  releaseJump(): void { this.cutWanted = true; }

  /** Rövid, egyenes nekilendülés. Közben nem kormányozható, a végén nem csúszik túl. */
  dash(angle = this.heading): boolean {
    if (this.cooldown > 0 || this.stun > 0) return false;
    this.angle = angle;
    const v = TUNING.dashSpeed * this.mods.dash;
    this.vx = Math.sin(this.angle) * v;
    this.vz = Math.cos(this.angle) * v;
    this.dashLeft = TUNING.dashTime;
    this.cooldown = TUNING.dashCooldown;
    this.events.push('dash');
    return true;
  }
  /** Talált: a támadó megáll, nem szalad utána. */
  stopDash(freeze: number): void {
    this.dashLeft = 0;
    this.vx *= 0.1;
    this.vz *= 0.1;
    this.freeze = Math.max(this.freeze, freeze);
  }

  /** Lökés kívülről. A nagyobb tömeg kevésbé mozdul. */
  push(vx: number, vy: number, vz: number, stun = 0): void {
    this.vx += vx / this.mass;
    this.vz += vz / this.mass;
    this.limit();
    if (vy > 0) { this.vy = Math.max(this.vy, vy / this.mass); this.grounded = false; this.rising = false; this.coyote = 0; }
    this.stun = Math.max(this.stun, stun);
    if (stun > 0) this.dashLeft = 0;
  }

  /** Ütés: a sebességet beállítja, nem hozzáadja, így mindig ugyanúgy repül. */
  knock(vx: number, vy: number, vz: number, stun: number, guard: number, freeze: number): void {
    this.vx = this.vz = 0;
    this.push(vx * this.mass, vy * this.mass, vz * this.mass, stun);
    this.guard = Math.max(this.guard, stun + guard);
    this.freeze = Math.max(this.freeze, freeze);
  }

  step(dt: number, level: Level): void {
    if (this.freeze > 0) { this.freeze -= dt; return; }
    this.guard = Math.max(0, this.guard - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.coyote = this.grounded ? TUNING.coyote : Math.max(0, this.coyote - dt);

    const free = this.stun <= 0;
    if (free && this.buffer > 0 && this.coyote > 0) {
      this.vy = TUNING.jumpSpeed * this.mods.jump;
      this.grounded = false;
      this.rising = true;
      this.buffer = this.coyote = 0;
      this.events.push('jump');
    }
    this.buffer = Math.max(0, this.buffer - dt);
    if (this.rising && this.cutWanted && this.vy > 0) { this.vy *= TUNING.jumpCut; this.rising = false; }
    if (this.vy <= 0) this.rising = false;

    // Futás. A súrlódás és a gyorsulás aránya adja a végsebességet, a levegőben ugyanannyi marad.
    const grip = this.grounded ? this.mods.grip : 1;
    const drag = (this.grounded ? TUNING.friction : TUNING.airFriction) * grip;
    const accel = (this.grounded ? TUNING.accel : TUNING.accel * TUNING.airControl) * this.mods.speed * grip;
    const cap = (TUNING.accel / TUNING.friction) * this.mods.speed;
    const keep = this.dashing ? 1 : Math.exp(-drag * dt);
    this.vx *= keep;
    this.vz *= keep;
    const wish = Math.hypot(this.wishX, this.wishZ);
    if (free && wish > 0 && !this.dashing) {
      const before = this.speed;
      this.vx += this.wishX * accel * dt;
      this.vz += this.wishZ * accel * dt;
      // A saját futás nem gyorsít a végsebesség fölé, de a lökésből kapott lendületet sem veszi el.
      const limit = Math.max(before, cap), now = this.speed;
      if (now > limit) { this.vx *= limit / now; this.vz *= limit / now; }
      if (wish > 0.1) this.angle = Math.atan2(this.wishX, this.wishZ);
    }
    if (this.dashing) {
      this.dashLeft -= dt;
      const now = this.speed;
      if (this.dashLeft <= 0 && now > cap) { this.vx *= cap / now; this.vz *= cap / now; }
    }
    this.limit();

    const under = this.grounded ? groundAt(level, this.x, this.z, this.y + TUNING.stepUp) : null;
    this.x += (this.vx + (under?.flow?.x ?? 0)) * dt;
    this.z += (this.vz + (under?.flow?.z ?? 0)) * dt;
    this.walls(level);

    const feet = this.y;
    if (!this.grounded || this.vy > 0) {
      this.vy = Math.max(-TUNING.maxFall, this.vy - (this.vy > 0 ? TUNING.gravity : TUNING.fallGravity) * dt);
      this.y += this.vy * dt;
    }
    // Az előző lábmagasságtól nézzük, így gyors eséskor sem ugrik át egy vékony padlót.
    const ground = this.vy <= 0 ? groundAt(level, this.x, this.z, feet + TUNING.stepUp) : null;
    if (ground && (this.y <= ground.top || (this.grounded && this.y - ground.top <= TUNING.stepUp))) {
      if (!this.grounded) this.events.push('land');
      this.y = ground.top;
      this.vy = 0;
      this.grounded = true;
    } else this.grounded = false;
  }

  private limit(): void {
    const s = this.speed;
    if (s > TUNING.maxSpeed) { this.vx *= TUNING.maxSpeed / s; this.vz *= TUNING.maxSpeed / s; }
  }

  /** Falakból kitolás, a sebesség falra merőleges részét elveszti (végigcsúszik rajta). */
  private walls(level: Level): void {
    for (let pass = 0; pass < 2; pass++) {
      for (const b of level.blocks) {
        if (b.top <= this.y + TUNING.stepUp || b.top - b.height >= this.y + this.height) continue;
        const p = wallPush(b, this.x, this.z, this.radius);
        if (!p) continue;
        this.x += p.nx * p.depth;
        this.z += p.nz * p.depth;
        const into = this.vx * p.nx + this.vz * p.nz;
        if (into < 0) { this.vx -= p.nx * into; this.vz -= p.nz * into; }
      }
    }
  }

  drainEvents(): ActorEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
