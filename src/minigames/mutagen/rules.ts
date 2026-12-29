import { award, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { CELLS, COLS, ROWS, TILE, type MutagenState } from './state.ts';

const DURATION = 27;
const limit = (x: number, bound: number) => Math.max(-bound, Math.min(bound, x));

export class Mutagen implements Rules<MutagenState> {
  private readonly board = new Uint8Array(CELLS);
  private readonly distance = new Float64Array(CELLS);
  private readonly nearest = new Uint8Array(CELLS);
  private readonly counts: number[];
  private readonly turn: number[];
  private readonly angles: number[];
  private time = 0;
  private encoded = '';
  private settled = false;

  constructor(private readonly arena: Arena) {
    this.counts = arena.actors.map(() => 0);
    this.turn = [...this.counts];
    const slots = arena.rng.shuffle(arena.actors.map((_, i) => i).filter(arena.playing));
    this.angles = arena.actors.map((_, i) => slots.indexOf(i) * 2 * Math.PI / Math.max(1, slots.length));
  }

  spawn(i: number) {
    return { x: 8 * Math.sin(this.angles[i]), z: 4 * Math.cos(this.angles[i]), angle: this.angles[i] + Math.PI };
  }

  bot(i: number, dt: number) {
    this.turn[i] -= dt;
    if (this.turn[i] > 0) return;
    this.turn[i] = this.arena.rng.range(0.45, 1.4);
    const p = this.arena.actors[i];
    // A nehéz több helyet is megnéz, és oda fut, ahol a legkevesebb a saját színe. A könnyű lassabban sétál.
    const looks = szint(this.arena, i, 1, 1, 5), pace = szint(this.arena, i, 0.72, 1, 1);
    let best = -1, tx = 0, tz = 0;
    for (let n = 0; n < looks; n++) {
      const x = this.arena.rng.range(-11, 11), z = this.arena.rng.range(-5, 5);
      let foreign = 0;
      for (let k = 1; k <= 6; k++) for (const side of [-1.5, 0, 1.5]) {
        const at = (v: number, size: number) => Math.max(0, Math.min(size - 1, Math.floor(v / TILE + size / 2)));
        if (this.board[at(p.z + (z - p.z) * k / 6 + side, ROWS) * COLS + at(p.x + (x - p.x) * k / 6, COLS)] !== i + 1) foreign++;
      }
      if (foreign > best) { best = foreign; tx = x; tz = z; }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.max(1, Math.hypot(dx, dz));
    this.arena.steer(i, dx / d * pace, dz / d * pace);
  }

  /** Egyidejű átfestésnél a közelebbi ecset nyer. Pontos egyezéskor marad a régi szín. */
  private brush(i: number, x: number, z: number) {
    const cx = x / TILE + COLS / 2 - 0.5, cz = z / TILE + ROWS / 2 - 0.5;
    for (let r = Math.max(0, Math.ceil(cz - 3)); r <= Math.min(ROWS - 1, cz + 3); r++) {
      for (let c = Math.max(0, Math.ceil(cx - 3)); c <= Math.min(COLS - 1, cx + 3); c++) {
        const d = (cx - c) ** 2 + (cz - r) ** 2, k = r * COLS + c;
        if (d > 9 || d > this.distance[k]) continue;
        this.nearest[k] = d === this.distance[k] ? 0 : i + 1;
        this.distance[k] = d;
      }
    }
  }

  step(dt: number) {
    this.time += dt;
    if (this.settled) return;
    this.distance.fill(Infinity);
    this.nearest.fill(0);
    const a = this.arena;
    a.actors.forEach((p, i) => {
      if (!a.playing(i)) return;
      const { x, z } = a.stick(i);
      p.vx = (limit(p.x + x * 7 * dt, 11.55) - p.x) / dt;
      p.vz = (limit(p.z + z * 7 * dt, 5.55) - p.z) / dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (x || z) p.angle = Math.atan2(x, z);
      this.brush(i, p.x, p.z);
      if (a.mutans) this.brush(i, -p.x, -p.z);
    });
    for (let k = 0; k < CELLS; k++) {
      const old = this.board[k], next = this.nearest[k];
      if (!next || next === old) continue;
      if (old) this.counts[old - 1]--;
      this.counts[next - 1]++;
      this.board[k] = next;
      this.encoded = '';
    }
    if (this.time >= DURATION) {
      this.settled = true;
      a.actors.forEach(p => { p.vx = p.vz = 0; });
      award(a, this.counts.map((n, i) => a.playing(i) ? n : 0));
    }
  }

  get done() { return this.time >= DURATION + 4; }

  state(): MutagenState {
    if (!this.encoded) {
      for (let k = 0; k < CELLS; k += 2) this.encoded += String.fromCharCode(48 + this.board[k] + this.board[k + 1] * 8);
    }
    return { kind: 'mutagen', paint: this.encoded, counts: [...this.counts],
      remaining: Math.max(0, Math.ceil(DURATION - this.time)), result: Math.max(0, this.time - DURATION) };
  }
}
