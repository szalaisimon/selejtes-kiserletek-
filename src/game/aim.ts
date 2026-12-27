export interface Shot { angle: number; power: number }

/** Csúzli: a húzással ellentétes irányba lő. Túl rövid húzásra null, így egy véletlen érintés nem lövés. */
export function slingshot(dx: number, dy: number, maxDrag = 1, dead = 0.15): Shot | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const d = Math.hypot(dx, dy);
  if (d < dead) return null;
  return { angle: Math.atan2(-dx, -dy), power: Math.min(1, (d - dead) / (maxDrag - dead)) };
}

/**
 * Kilőtt és visszatérő fej (Testrészek): kirepül, a csúcson vagy találatkor megfordul, és hazatér a gazdához.
 */
export class Boomerang {
  x = 0; z = 0;
  state: 'home' | 'out' | 'back' = 'home';
  private vx = 0; private vz = 0; private left = 0;

  constructor(public speed = 24, public range = 11) {}

  launch(x: number, z: number, shot: Shot): boolean {
    if (this.state !== 'home') return false;
    this.x = x; this.z = z;
    this.vx = Math.sin(shot.angle) * this.speed;
    this.vz = Math.cos(shot.angle) * this.speed;
    this.left = this.range * (0.25 + 0.75 * shot.power);
    this.state = 'out';
    return true;
  }
  /** Elkapott valamit vagy eltalálták: visszafordul. */
  turnBack(): void { if (this.state === 'out') this.state = 'back'; }

  /** Visszatér: most ért-e haza. */
  step(dt: number, homeX: number, homeZ: number): boolean {
    if (this.state === 'out') {
      const move = Math.min(this.left, this.speed * dt);
      this.x += (this.vx / this.speed) * move;
      this.z += (this.vz / this.speed) * move;
      this.left -= move;
      if (this.left <= 1e-9) this.state = 'back';
      return false;
    }
    if (this.state === 'back') {
      const dx = homeX - this.x, dz = homeZ - this.z, d = Math.hypot(dx, dz), move = this.speed * 0.8 * dt;
      if (d <= move) { this.x = homeX; this.z = homeZ; this.state = 'home'; return true; }
      this.x += (dx / d) * move;
      this.z += (dz / d) * move;
      return false;
    }
    this.x = homeX; this.z = homeZ;
    return false;
  }
}

/** A szándékolt irányhoz legközelebbi célpont iránya, ha elég közel és elég elöl van. Különben a szándékolt irány. */
export function aimAssist(from: { x: number; z: number }, angle: number, targets: readonly { x: number; z: number }[], range: number, cone: number): number {
  let best = angle, bestScore = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - from.x, t.z - from.z);
    if (d > range || d < 1e-6) continue;
    const to = Math.atan2(t.x - from.x, t.z - from.z), off = Math.abs(Math.atan2(Math.sin(to - angle), Math.cos(to - angle)));
    if (off > cone) continue;
    const score = off / cone + d / range;
    if (score < bestScore) { bestScore = score; best = to; }
  }
  return best;
}
