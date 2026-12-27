import type { Action } from '../../shared/protocol.ts';
import { award, clamp01, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import type { KabelState } from './state.ts';

const LENGTH = 11;
export class Kabel implements Rules<KabelState> {
  private readonly side: number[];
  private readonly cooldown: number[];
  private readonly taps: number[];
  private lead = 0;
  private readonly next: number[];
  private remaining = LENGTH;
  tension = 0;
  private offset = 0;
  private heat = 1;
  private winner: number | null = null;
  done = false;

  constructor(private readonly arena: Arena) {
    const slots = arena.rng.shuffle(arena.actors.map((_, i) => i).filter(arena.playing));
    this.side = arena.actors.map((_, i) => !arena.playing(i) ? 0 : slots.indexOf(i) % 2 ? 1 : -1);
    this.taps = this.side.map(() => 0);
    this.cooldown = [...this.taps];
    this.next = [...this.taps];
  }

  /** Mindenki a kábel mögött áll, félig a kamera felé fordulva, hogy lássák az arcát és a kezét. */
  spawn(i: number) {
    // Menet közben csatlakozó a kisebb csapat végére kerül.
    if (!this.side[i] && this.arena.playing(i)) {
      this.side[i] = this.side.reduce((sum, s) => sum + s, 0) > 0 ? -1 : 1;
    }
    const team = this.side[i];
    let row = 0;
    for (let j = 0; j < i; j++) if (this.side[j] === team) row++;
    return { x: team * (4 + 2.65 * row), z: -0.78, angle: -team * 0.75 };
  }

  bot(i: number, dt: number) {
    this.next[i] -= dt;
    if (this.next[i] <= 0) {
      this.press(i, 'tap');
      this.next[i] = this.arena.rng.range(0.14, 0.33) * szint(this.arena, i, 1.4, 1, 0.72);
    }
  }

  press(i: number, action: Action) {
    if (action !== 'tap' || this.winner !== null || this.cooldown[i] > 0) return;
    this.cooldown[i] = 0.095;
    this.taps[i]++;
  }

  step(dt: number) {
    if (this.done) return;
    const a = this.arena;
    this.remaining -= dt;
    const outcome = this.winner;
    if (outcome !== null) {
      a.actors.forEach((p, i) => {
        if (this.side[i] === -outcome && a.playing(i) && p.y > -8) p.step(dt, { blocks: [], killY: -10 });
      });
      if (this.remaining > -2) return;
      if (this.heat === 3) { this.done = true; return; }
      this.heat++;
      this.tension = this.offset = this.lead = 0;
      this.taps.fill(0);
      this.cooldown.fill(0);
      this.remaining = LENGTH;
      this.winner = null;
      a.actors.forEach((_, i) => a.revive(i));
      a.emit({ type: 'cue', slot: -1, cue: 'ding' });
      return;
    }
    // Közös nevezővel azonos ütem mellett pontosan nulla a különbség, 2:3 esetén is.
    let left = 0, right = 0, nl = 0, nr = 0;
    this.side.forEach((s, i) => {
      this.cooldown[i] -= dt;
      if (!a.playing(i)) return;
      if (s < 0) { left += this.taps[i]; nl++; }
      if (s > 0) { right += this.taps[i]; nr++; }
    });
    // Csak az új húzásokat súlyozzuk át, a megszerzett előny csatlakozáskor megmarad.
    this.lead += (right * nl - left * nr) / Math.max(1, nl * nr);
    this.taps.fill(0);
    const lead = Math.abs(this.lead) < 1e-8 ? 0 : this.lead;
    this.offset = Math.max(-1, Math.min(1, lead / 10));
    this.tension = clamp01(this.tension - dt * 1.6 + (left + right) * 0.16);
    a.actors.forEach((p, i) => {
      if (!a.playing(i)) return;
      const at = this.spawn(i);
      p.x = at.x + this.offset * 1.9;
      p.z = at.z;
    });
    if (Math.abs(this.offset) < 1 && this.remaining > 0) return;
    const winningSide = Math.sign(lead);
    this.winner = winningSide;
    this.remaining = 0;
    award(a, this.side.map((s, i) => a.playing(i) && s ? winningSide === 0 ? 1 : winningSide === s ? 2 : 0 : 0));
    a.actors.forEach((p, i) => {
      if (!a.playing(i) || this.side[i] !== -winningSide) return;
      p.knock(-p.x * 2.7, 8, 0, 1.6, 0, 0);
      a.emit({ type: 'out', slot: i });
      a.emit({ type: 'fell', slot: i, cue: 'loccs' });
    });
  }

  state(): KabelState {
    return { kind: 'kabel', heat: this.heat, side: this.side, offset: this.offset, tension: this.tension,
      remaining: Math.max(0, Math.ceil(this.remaining)), winner: this.winner };
  }
}
