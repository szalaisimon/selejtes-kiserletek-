import type { Actor } from './actor.ts';
import { groundAt, wallPush, type Level } from './level.ts';

export const ITEM = {
  radius: 0.45, gravity: 30, bounce: 0.45, friction: 3.5, carryHeight: 3,
  grabReach: 1.1, throwSpeed: 16, throwLift: 3.5, throwHeight: 1.5, hitSpeed: 6, hitPush: 15, hitLift: 5, hitStun: 0.45,
};

/** Felkapható, dobható tárgy. A `y` a tárgy középpontja. */
export class Item {
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0; vz = 0;
  holder = -1;
  thrownBy = -1;
  /** A dobó ennyi ideig nem találja el saját magát. */
  private safe = 0;

  place(x: number, y: number, z: number): void {
    Object.assign(this, { x, y, z, vx: 0, vy: 0, vz: 0, holder: -1, thrownBy: -1 });
    this.safe = 0;
  }
  get flying(): boolean { return this.holder < 0 && this.thrownBy >= 0; }

  step(dt: number, level: Level, actors: readonly Actor[]): void {
    this.safe = Math.max(0, this.safe - dt);
    const h = actors[this.holder];
    if (h) {
      Object.assign(this, { x: h.x, y: h.y + ITEM.carryHeight * h.mods.size, z: h.z, vx: h.vx, vy: 0, vz: h.vz });
      return;
    }
    const bottom = this.y - ITEM.radius;
    const resting = groundAt(level, this.x, this.z, bottom + 0.05);
    const onGround = !!resting && bottom - resting.top < 0.02 && Math.abs(this.vy) < 0.8;
    const keep = Math.exp(-(onGround ? ITEM.friction : 0.1) * dt);
    this.vx *= keep;
    this.vz *= keep;
    this.x += (this.vx + (onGround ? resting!.flow?.x ?? 0 : 0)) * dt;
    this.z += (this.vz + (onGround ? resting!.flow?.z ?? 0 : 0)) * dt;
    for (const b of level.blocks) {
      if (b.top <= this.y || b.top - b.height >= this.y + ITEM.radius) continue;
      const p = wallPush(b, this.x, this.z, ITEM.radius);
      if (!p) continue;
      this.x += p.nx * p.depth;
      this.z += p.nz * p.depth;
      const into = this.vx * p.nx + this.vz * p.nz;
      if (into < 0) { this.vx -= p.nx * into * (1 + ITEM.bounce); this.vz -= p.nz * into * (1 + ITEM.bounce); }
    }
    this.vy = Math.max(-30, this.vy - ITEM.gravity * dt);
    this.y += this.vy * dt;
    const floor = groundAt(level, this.x, this.z, bottom + 0.05);
    if (floor && this.vy <= 0 && this.y - ITEM.radius <= floor.top) {
      this.y = floor.top + ITEM.radius;
      this.vy = this.vy < -2 ? -this.vy * ITEM.bounce : 0;
    }
    if (this.flying && Math.hypot(this.vx, this.vz) < 2 && this.vy === 0) this.thrownBy = -1;
  }

  throwFrom(actor: Actor, slot: number, power = 1): void {
    const p = Math.max(0.2, Math.min(1, Number.isFinite(power) ? power : 1));
    this.holder = -1;
    this.thrownBy = slot;
    this.safe = 0.35;
    // Mellmagasságból indul, különben közelről átrepülne az ellenfél feje fölött.
    this.y = actor.y + ITEM.throwHeight * actor.mods.size;
    this.vx = actor.vx * 0.5 + Math.sin(actor.angle) * ITEM.throwSpeed * p;
    this.vz = actor.vz * 0.5 + Math.cos(actor.angle) * ITEM.throwSpeed * p;
    this.vy = ITEM.throwLift * p;
  }

  drop(): void {
    this.holder = -1;
    this.thrownBy = -1;
    this.vy = 3;
  }

  /** Eltalált játékos indexe, vagy -1. A találat ellöki és egy pillanatra megszédíti. */
  hit(actors: readonly Actor[], active: (i: number) => boolean = () => true): number {
    if (!this.flying) return -1;
    const speed = Math.hypot(this.vx, this.vy, this.vz);
    if (speed < ITEM.hitSpeed) return -1;
    for (let i = 0; i < actors.length; i++) {
      if (!active(i) || (i === this.thrownBy && this.safe > 0)) continue;
      const a = actors[i];
      if (a.guard > 0) continue;
      const dx = a.x - this.x, dz = a.z - this.z, d = Math.hypot(dx, dz);
      if (d >= a.radius + ITEM.radius || this.y + ITEM.radius < a.y || this.y - ITEM.radius > a.y + a.height) continue;
      const v = Math.hypot(this.vx, this.vz) || 1;
      a.knock((this.vx / v) * ITEM.hitPush / a.mass, ITEM.hitLift / a.mass, (this.vz / v) * ITEM.hitPush / a.mass, ITEM.hitStun, 0.3, 0.05);
      this.vx *= -0.3; this.vz *= -0.3; this.vy = 4;
      return i;
    }
    return -1;
  }
}

/** A legközelebbi szabad tárgy, amit a játékos el tud érni, vagy null. */
export function reachable(actor: Actor, items: readonly Item[]): Item | null {
  let best: Item | null = null, bestD = Infinity;
  for (const it of items) {
    if (it.holder >= 0 || it.y > actor.y + actor.height || it.y < actor.y - 0.5) continue;
    const d = Math.hypot(it.x - actor.x, it.z - actor.z);
    if (d <= actor.radius + ITEM.radius + ITEM.grabReach && d < bestD) { best = it; bestD = d; }
  }
  return best;
}
