import type { Actor } from './actor.ts';

export const SWEEPER = {
  length: 9.4, height: 0.75, halfWidth: 0.3, start: 1.6, max: 4.6, rampSeconds: 35, push: 20, lift: 10,
  /** Meg-megtorpan és meglódul: ekkora arányban, és ilyen sűrűn (radián/mp). */
  surge: 0.4, beat: 3,
};

/** Körbeforgó, gyorsuló kar, amit át kell ugrani. */
export class Sweeper {
  angle = 0;
  time = 0;
  private phase = 0;
  constructor(private readonly tune: typeof SWEEPER = SWEEPER) {}

  get speed(): number {
    const { start, max, rampSeconds, surge, beat } = this.tune;
    return (start + (max - start) * Math.min(1, this.time / rampSeconds)) * (1 + surge * Math.sin(this.time * beat + this.phase));
  }
  /** A `phase` körönként más, így nem lehet betanulni, és egyik hely sem jár rosszabbul. */
  reset(angle = 0, phase = 0): void { this.angle = angle; this.time = 0; this.phase = phase; }

  /** A lépés alatt a kar által elért játékosok: aki elég magasan van, átugrotta. */
  step(dt: number, actors: readonly Actor[], active: (i: number) => boolean = () => true): { slot: number; cleared: boolean }[] {
    const from = this.angle, turn = this.speed * dt;
    this.time += dt;
    this.angle = (from + turn) % (Math.PI * 2);
    const out: { slot: number; cleared: boolean }[] = [];
    actors.forEach((a, slot) => {
      const d = Math.hypot(a.x, a.z);
      if (!active(slot) || d > this.tune.length || d < 0.5) return;
      const ahead = mod(Math.atan2(a.x, a.z) - from);
      if (ahead >= turn) return;
      const cleared = a.y > this.tune.height;
      if (!cleared) {
        // Kifelé és a forgás irányába repül.
        const ox = a.x / d, oz = a.z / d;
        const { push, lift } = this.tune;
        a.push((ox * 0.9 + oz * 0.45) * push * a.mass, lift * a.mass, (oz * 0.9 - ox * 0.45) * push * a.mass, 1);
      }
      out.push({ slot, cleared });
    });
    return out;
  }

  /** Ennyi idő múlva ér a kar a játékoshoz. A botok ebből időzítenek. */
  eta(a: Actor): number { return mod(Math.atan2(a.x, a.z) - this.angle) / this.speed; }
}
const mod = (v: number) => ((v % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
