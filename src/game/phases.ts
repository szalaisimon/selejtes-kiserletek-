export type Phase = 'practice' | 'countdown' | 'play' | 'results';
export const PHASE = { countdown: 3, results: 8, demo: 6 };

/** Próba -> ready -> 3-2-1 -> játék -> eredmény. Hálózatról és szabályokról semmit sem tud. */
export class RoundFlow {
  phase: Phase = 'practice';
  /** A szakaszból hátralévő idő, vagy null, ha nincs időkorlát. */
  left: number | null = null;
  private ready = new Set<number>();
  private skipped = false;

  constructor(private readonly playSeconds: number | null) {}

  isReady(slot: number): boolean { return this.ready.has(slot); }
  setReady(slot: number, value = true): void {
    if (this.phase !== 'practice') return;
    if (value) this.ready.add(slot); else this.ready.delete(slot);
  }

  /** `humans`: a jelenleg csatlakozott emberek. A botok mindig készen állnak. `demo`: csupa bot játszik, a próba magától véget ér. Visszatér: az új szakasz, ha váltott. */
  step(dt: number, humans: readonly number[], demo = false): Phase | null {
    if (this.phase === 'practice') {
      if (this.skipped || (humans.length && humans.every(i => this.ready.has(i)))) return this.enter('countdown', PHASE.countdown);
      this.left = demo ? (this.left ?? PHASE.demo) - dt : null;
      return this.left !== null && this.left <= 0 ? this.enter('countdown', PHASE.countdown) : null;
    }
    if (this.phase === 'play' && this.left === null) return null;
    this.left = Math.max(0, (this.left ?? 0) - dt);
    if (this.left > 0) return null;
    if (this.phase === 'countdown') return this.enter('play', this.playSeconds);
    if (this.phase === 'play') return this.enter('results', PHASE.results);
    return null;
  }

  /** A házigazda nem vár tovább a készekre. */
  skipPractice(): void { if (this.phase === 'practice') this.skipped = true; }

  /** A minijáték előbb is véget érhet, például ha valaki összegyűjtött mindent. */
  finish(): void { if (this.phase === 'play') this.enter('results', PHASE.results); }

  private enter(phase: Phase, seconds: number | null): Phase {
    this.phase = phase;
    this.left = seconds;
    return phase;
  }
}
