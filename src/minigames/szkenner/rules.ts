import type { Action } from '../../shared/protocol.ts';
import { award, beaten, lassu, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import type { Signal, SzkennerState } from './state.ts';

/** Három rövid futam. Sárgán még lehet futni, pirosban a tartás azonnal kiesés. */
export class Szkenner implements Rules<SzkennerState> {
  private signal: Signal = 'green';
  private left = 0;
  private elapsed = 0;
  private heat = 1;
  private readonly lanes: number[];
  private readonly out: boolean[];
  private readonly delay: number[];
  private readonly stop: number[];
  done = false;

  constructor(private readonly arena: Arena) {
    const order = arena.actors.map((_, i) => i).sort((a, b) => Number(arena.playing(b)) - Number(arena.playing(a)));
    const positions = [1, 2, 3, 4, 0, 5];
    this.lanes = arena.actors.map((_, i) => (positions[order.indexOf(i)] - 2.5) * 2.15);
    this.out = arena.actors.map(() => false);
    this.delay = arena.actors.map(() => 0);
    this.stop = [...this.delay];
    this.green();
  }

  spawn(i: number) { return { x: -10, z: this.lanes[i], angle: Math.PI / 2 }; }

  private green() {
    this.signal = 'green';
    this.left = this.arena.rng.range(1.35, 2.3);
    this.delay.forEach((_, i) => {
      this.delay[i] = this.arena.rng.range(0.1, 0.45) * lassu(this.arena, i);
      const [korai, keso] = szint(this.arena, i, [0.05, 1.12], [0.22, 1], [0.5, 0.91]);
      this.stop[i] = this.arena.rng.range(korai, keso);
    });
  }

  bot(i: number, dt: number) {
    this.delay[i] -= dt;
    if (this.signal === 'amber') this.stop[i] -= dt;
    this.arena.hold(i, !this.out[i] && (this.signal === 'green' ? this.delay[i] <= 0 : this.signal === 'amber' && this.stop[i] > 0));
  }

  /** A két világfrissítés között érkező gyors koppintás is mozgásnak számít. */
  press(i: number, action: Action) {
    if (action !== 'hold' || this.signal !== 'red' || this.out[i]) return;
    this.out[i] = true;
    this.arena.actors[i].knock(-4, 6, 0, 1.5, 0, 0.09);
    this.arena.emit({ type: 'hit', slot: i, cue: 'pukk' });
    this.arena.emit({ type: 'out', slot: i });
  }

  step(dt: number) {
    if (this.done) return;
    const a = this.arena;
    this.elapsed += dt;
    this.left -= dt;
    if (this.left <= 0) {
      switch (this.signal) {
        case 'finish':
          if (++this.heat > 3) { this.done = true; return; }
          this.elapsed = 0;
          this.out.fill(false);
          a.actors.forEach((_, i) => a.revive(i));
          this.green();
          break;
        case 'green':
          this.signal = 'amber';
          this.left = 0.9;
          break;
        case 'amber':
          this.signal = 'red';
          this.left = a.rng.range(1, 1.85);
          break;
        case 'red': this.green(); break;
      }
      a.emit({ type: 'cue', slot: -1, cue: this.signal === 'amber' ? 'csipp' : this.signal === 'red' ? 'dobb' : 'ding' });
    }
    let racing = 0, finished = false;
    a.actors.forEach((p, i) => {
      if (!a.playing(i)) return;
      if (this.out[i]) {
        if (p.y > -8) p.step(dt, { blocks: [], killY: -10 });
        return;
      }
      if (this.signal === 'finish') return;
      if (this.signal === 'red' && a.holding(i)) {
        this.press(i, 'hold');
        return;
      }
      racing++;
      p.vx = a.holding(i) ? 3.65 : 0;
      p.x = Math.min(10, p.x + dt * p.vx);
      if (p.x >= 10) finished = true;
    });
    if (this.signal !== 'finish' && (!racing || finished || this.elapsed >= 15)) {
      this.signal = 'finish';
      this.left = 1.8;
      const ranks = beaten(a.actors.map((p, i) => a.playing(i) ? this.out[i] ? -20 : p.x : null));
      a.actors.forEach((p, i) => { if (!this.out[i]) p.vx = 0; });
      award(a, ranks.map((n, i) => this.out[i] ? 0 : n));
    }
  }

  state(): SzkennerState {
    return { kind: 'szkenner', signal: this.signal, heat: Math.min(this.heat, 3), out: [...this.out] };
  }
}
