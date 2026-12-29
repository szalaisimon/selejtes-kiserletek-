import { award, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { CELLS, COLS, ROWS, TILE, type MutagenState } from './state.ts';

const DURATION = 27;
/** Ekkor pottyan le egy-egy ajándék, ennyi ideig várja, hogy valaki elérje, és ennyi ideig vastagabb tőle az ecset. */
export const BOMBA = { mikor: [5.5, 12, 18.5], el: 5.5, nagy: 4.5, fog: 1.35 };
/** Az ecset, az óriásecset és a festékbomba sugara cellában. */
export const ECSET = 3, NAGY = 5, FOLT = 9;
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
  private bomba: { x: number; z: number; fajta: number; t: number } | null = null;
  private readonly fajtak: number[];
  private readonly nagy: number[];
  /** A bot utánamegy-e a mostani ajándéknak. */
  private readonly akar: boolean[];

  constructor(private readonly arena: Arena) {
    this.counts = arena.actors.map(() => 0);
    this.turn = [...this.counts];
    this.nagy = [...this.counts];
    this.akar = this.counts.map(() => false);
    const elso = arena.rng.int(0, 1);
    this.fajtak = [elso, 1 - elso, arena.rng.int(0, 1)];
    const slots = arena.rng.shuffle(arena.actors.map((_, i) => i).filter(arena.playing));
    this.angles = arena.actors.map((_, i) => slots.indexOf(i) * 2 * Math.PI / Math.max(1, slots.length));
  }

  spawn(i: number) {
    return { x: 8 * Math.sin(this.angles[i]), z: 4 * Math.cos(this.angles[i]), angle: this.angles[i] + Math.PI };
  }

  bot(i: number, dt: number) {
    this.turn[i] -= dt;
    if (this.bomba && this.akar[i]) {
      const p = this.arena.actors[i], x = this.bomba.x - p.x, z = this.bomba.z - p.z, d = Math.max(0.5, Math.hypot(x, z)), k = szint(this.arena, i, 0.72, 0.9, 1);
      this.arena.steer(i, x / d * k, z / d * k); this.turn[i] = 0;
      return;
    }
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
  private brush(i: number, x: number, z: number, r0 = this.nagy[i] > 0 ? NAGY : ECSET) {
    const cx = x / TILE + COLS / 2 - 0.5, cz = z / TILE + ROWS / 2 - 0.5;
    for (let r = Math.max(0, Math.ceil(cz - r0)); r <= Math.min(ROWS - 1, cz + r0); r++) {
      for (let c = Math.max(0, Math.ceil(cx - r0)); c <= Math.min(COLS - 1, cx + r0); c++) {
        const d = (cx - c) ** 2 + (cz - r) ** 2, k = r * COLS + c;
        if (d > r0 * r0 || d > this.distance[k]) continue;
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
    this.ajandek(dt);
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

  /** Az ajándék oda pottyan, ahonnan a legközelebbi játékos is messze van. Aki először odaér, azé. */
  private ajandek(dt: number) {
    const a = this.arena, { rng } = a;
    this.nagy.forEach((n, i) => { this.nagy[i] = Math.max(0, n - dt); });
    const n = BOMBA.mikor.findIndex((t) => this.time >= t && this.time - dt < t);
    if (n >= 0) {
      let most = -1;
      for (let k = 0; k < 10; k++) {
        const x = rng.range(-10, 10), z = rng.range(-4.5, 4.5), d = Math.min(...a.actors.map((p, i) => (a.playing(i) ? Math.hypot(p.x - x, p.z - z) : 99)));
        if (d > most) { most = d; this.bomba = { x, z, fajta: this.fajtak[n], t: 0 }; }
      }
      a.actors.forEach((_, i) => { this.akar[i] = rng.chance(szint(a, i, 0.3, 0.6, 0.9)); });
      a.emit({ type: 'cue', slot: -1, cue: 'csipp' });
    }
    const b = this.bomba;
    if (!b) return;
    b.t += dt;
    const elert = a.actors.map((p, i) => ({ i, d: a.playing(i) ? Math.hypot(p.x - b.x, p.z - b.z) : 99 })).sort((p, q) => p.d - q.d)[0];
    if (elert.d < BOMBA.fog && b.t > 0.35) {
      if (b.fajta) this.brush(elert.i, b.x, b.z, FOLT); else this.nagy[elert.i] = BOMBA.nagy;
      a.emit({ type: 'safe', slot: elert.i, cue: b.fajta ? 'pukk' : 'ding' });
    } else if (b.t < BOMBA.el) return;
    this.bomba = null;
  }

  get done() { return this.time >= DURATION + 4; }

  state(): MutagenState {
    if (!this.encoded) {
      for (let k = 0; k < CELLS; k += 2) this.encoded += String.fromCharCode(48 + this.board[k] + this.board[k + 1] * 8);
    }
    return { kind: 'mutagen', paint: this.encoded, counts: [...this.counts],
      remaining: Math.max(0, Math.ceil(DURATION - this.time)), result: Math.max(0, this.time - DURATION), nagy: this.nagy.map((n) => n > 0),
      bomba: this.bomba && { ...this.bomba, x: Math.round(this.bomba.x * 100) / 100, z: Math.round(this.bomba.z * 100) / 100, t: Math.round(this.bomba.t * 100) / 100, left: Math.round((BOMBA.el - this.bomba.t) * 100) / 100 } };
  }
}
