import type { Action } from '../../shared/protocol.ts';
import type { Controls } from '../../shared/modes.ts';
import type { LayoutId } from '../../shared/dontok.ts';
import type { Arena, Rules } from '../rules.ts';
import { award, beaten, hiba, lassu } from '../kozos.ts';
import { MAXELET, type DontoState } from './state.ts';
import { ATLAG, type Ugyesseg } from './bot.ts';
import { distance, LAYOUTS, rotate, TRAPS, type Tile, type Wave } from './layouts.ts';

const jumpable = (w: Wave) => w.trap === 'saw' || w.trap === 'blade';
/** A veszélyes szigetről egyetlen ugrással, a polcról egy szintváltással kijutunk. */
export function neighbours(id: LayoutId, i: number) {
  const { tiles } = LAYOUTS[id];
  return tiles.flatMap((p, j) => (j !== i && distance(p, tiles[i]) <= 4.55 ? [j] : []));
}
export class Variant implements Rules<DontoState> {
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private lives: number[];
  private ved: number[];
  private votes: number[];
  private eliminated: (number | null)[];
  private wave: Wave;
  private start: number[];
  private minds = Array.from({ length: 6 }, () => ({ serial: 0, target: -1, delay: 0, leap: false, timing: 0 }));
  private readonly layout;
  private readonly near;
  constructor(
    private arena: Arena,
    private id: LayoutId,
    private skill: Ugyesseg = ATLAG,
  ) {
    this.layout = LAYOUTS[id];
    this.near = this.layout.tiles.map((_, i) => neighbours(id, i));
    const { rng, actors, playing } = arena;
    this.start = rng.shuffle(this.layout.tiles.map((_, i) => i));
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    this.ved = actors.map(() => 0);
    this.votes = actors.map(() => -1);
    this.eliminated = this.lives.map((n) => (n < 0 ? null : Infinity));
    this.wave = {
      id,
      angle: 0,
      serial: 0,
      trap: this.layout.traps[0],
      choices: this.layout.traps.slice(1, 3),
      danger: [],
      warn: 0,
      left: 0,
    };
  }
  get done() {
    return this.t >= this.end + 3;
  }
  get tension() {
    return this.win.length ? 0.08 : Math.min(1, 0.34 + this.t / 107);
  }
  private get rush() {
    return this.t >= 61;
  }
  private get voting() {
    return this.wave.serial >= 2 && !this.win.length;
  }
  spawn(i: number) {
    return { ...this.layout.tiles[this.start[i]], angle: 0 };
  }
  parked(i: number) {
    return this.lives[i] === 0;
  }
  controls(i: number): Controls | null {
    return this.parked(i)
      ? {
          stick: false,
          vote: this.voting,
          buttons: this.voting
            ? this.wave.choices.map((trap, n) => ({ action: n ? 'right' : 'left', label: TRAPS[trap], on: this.votes[i] === n }))
            : [],
        }
      : null;
  }
  press(i: number, action: Action) {
    if (this.parked(i) && this.voting && (action === 'left' || action === 'right')) this.votes[i] = Number(action === 'right');
    const a = this.arena.actors[i];
    if (this.lives[i] > 0 && action === 'jump' && a.grounded) {
      a.grounded = false;
      a.vy = 9.6;
      this.arena.emit({ type: 'jump', slot: i });
    }
  }
  private tile(p: Tile) {
    const { tiles, size } = this.layout;
    const q = rotate(p, -this.wave.angle);
    return tiles.findIndex((v) =>
      this.id === 'petri' ? distance(q, v) <= size / 2 : Math.max(Math.abs(q.x - v.x), Math.abs(q.z - v.z)) <= size / 2 + 0.085,
    );
  }
  private point(i: number) {
    return rotate(this.layout.tiles[i], this.wave.angle);
  }
  private issue() {
    const w = this.wave,
      { traps, tiles } = this.layout,
      { rng } = this.arena;
    const ballots = this.votes.filter((choice, i) => this.parked(i) && choice >= 0);
    if (ballots.length) {
      // Szavazategyenlőségnél a sorsolás is csak a felkínált két gép közül választhat.
      const diff = ballots.reduce((sum, choice) => sum + choice * 2 - 1, 0);
      w.trap = diff ? w.choices[Number(diff > 0)] : rng.pick(w.choices);
    } else {
      w.trap = w.serial < traps.length ? traps[w.serial] : rng.pick(w.choices);
      if (this.rush && w.serial % 2 === 0) w.trap = traps[0];
    }
    w.choices = rng.shuffle(traps.filter((t) => t !== w.trap)).slice(0, 2);
    this.votes.fill(-1);
    w.serial++;
    w.left = w.warn = Math.max(1.24, 2.1 - this.t * 0.012);
    const target = this.tile(this.arena.actors[rng.pick(this.active())]);
    const order = rng.shuffle(tiles.map((_, i) => i));
    // Külön hajrák. A bárdok soronként, a jég és a sav szomszédos táblákon terjed.
    const origin = tiles[target] ?? rng.pick(tiles);
    if (w.trap === 'blade') order.sort((a, b) => Math.abs(tiles[a].z - origin.z) - Math.abs(tiles[b].z - origin.z));
    if (w.trap === 'ice' || w.trap === 'acid') order.sort((a, b) => distance(tiles[a], origin) - distance(tiles[b], origin));
    if (this.rush && this.id === 'mutoasztal')
      order.sort((a, b) => Math.abs(tiles[a].x - origin.x) - Math.abs(tiles[b].x - origin.x));
    const marked = new Set<number>();
    if (target >= 0) marked.add(target);
    for (const k of order) {
      if (marked.size >= tiles.length * (this.rush ? 0.67 : 0.47)) break;
      marked.add(k);
      if ([...marked].some((j) => !this.near[j].some((o) => !marked.has(o)))) marked.delete(k);
    }
    w.danger = [...marked];
    this.arena.emit({ type: 'cue', slot: -1, cue: 'tikk' });
  }
  private active() {
    return this.lives.flatMap((n, i) => (n > 0 ? [i] : []));
  }
  /** Az alacsony akadályt átugorja, a többi elől szabad szomszédra menekül. */
  bot(i: number, dt: number) {
    const { arena, wave: w } = this,
      a = arena.actors[i],
      m = this.minds[i];
    arena.steer(i, 0, 0);
    if (this.parked(i) || !w.serial || this.win.length) return;
    if (m.serial !== w.serial) {
      m.serial = w.serial;
      m.target = this.tile(a);
      m.leap = false;
      const panic = 1.08 + Math.max(0, this.t - 43) / 32;
      const slow = arena.rng.chance(this.skill.daze * hiba(arena, i) * panic);
      m.delay = slow ? w.warn + 0.1 : this.skill.react * lassu(arena, i);
      if (w.danger.includes(m.target)) {
        if (jumpable(w) && arena.rng.chance(0.62)) {
          m.leap = true;
          m.timing = 0.33 + arena.rng.range(-1, 1) * this.skill.slip * hiba(arena, i);
        } else {
          const safe = this.near[m.target].filter((j) => !w.danger.includes(j));
          m.target = arena.rng.pick(safe);
        }
      }
    }
    if ((m.delay -= dt) > 0 || m.target < 0) return;
    const dest = this.point(m.target);
    // Az azonos lapot kinéző botok a lap más-más pontjára érkezzenek.
    const peers = this.minds.filter((b, j) => this.lives[j] > 0 && b.target === m.target);
    if (peers.length > 1) {
      const u = (peers.indexOf(m) * 2 * Math.PI) / peers.length;
      dest.x += 0.87 * Math.cos(u);
      dest.z += 0.87 * Math.sin(u);
    }
    const d = distance(a, dest);
    if (m.leap && w.left > 0 && w.left < m.timing) {
      this.press(i, 'jump');
      m.leap = false;
    }
    if (d > 0.07) {
      if (a.grounded && ((this.id === 'petri' && this.tile(a) !== m.target) || dest.y > a.y + 0.6)) this.press(i, 'jump');
      const scale = Math.min(1, 5 * d) / d;
      arena.steer(i, (dest.x - a.x) * scale, (dest.z - a.z) * scale);
    }
  }
  step(dt: number) {
    this.t += dt;
    const w = this.wave,
      { arena } = this;
    if (this.end < Infinity) return;
    for (const [i, n] of this.lives.entries()) {
      if (!arena.playing(i)) {
        this.votes[i] = -1;
        this.lives[i] = -1;
        this.eliminated[i] = null;
      } else if (n < 0) {
        this.lives[i] = 0;
        this.eliminated[i] = 0;
      }
    }
    if (!this.active().length) {
      this.end = this.t;
      return;
    }
    const spin = this.id === 'centrifuga' ? dt * (this.rush ? -0.49 : 0.24) : 0;
    w.angle += spin;
    w.left -= dt;
    if (this.t > 2.3 && (!w.serial || w.left < -(this.rush ? 0.8 : 1.04))) this.issue();
    const impact = w.left <= 0 && w.left + dt > 0 && w.serial > 0;
    if (impact) arena.emit({ type: 'cue', slot: -1, cue: jumpable(w) ? 'suhan' : w.trap === 'acid' ? 'loccs' : 'puff' });
    const hits: number[] = [];
    for (const [i, a] of arena.actors.entries()) {
      if (this.lives[i] < 0) continue;
      if (this.parked(i)) {
        a.place((i - 2.5) * 2.12, 1, -8.6);
        continue;
      }
      this.ved[i] = Math.max(0, this.ved[i] - dt);
      const prev = rotate(a, spin);
      a.vx = a.wishX * 7.9;
      a.vz = a.wishZ * 7.9;
      a.x = prev.x + a.vx * dt;
      a.z = prev.z + a.vz * dt;
      if (a.vx || a.vz) a.angle = Math.atan2(a.vx, a.vz);
      const tile = this.tile(a),
        ground = this.layout.tiles[tile]?.y ?? -10;
      if (ground > a.y + 0.42 && a.y >= -0.2) {
        a.x = prev.x;
        a.z = prev.z;
      }
      const here = this.tile(a),
        y = this.layout.tiles[here]?.y ?? -10;
      const broken = w.trap === 'ice' && w.danger.includes(here) && w.left <= 0 && w.left > -0.56;
      a.vy -= 28 * dt;
      a.y += a.vy * dt;
      a.grounded = a.y <= y && a.vy <= 0 && !broken;
      if (a.grounded) {
        a.y = y;
        a.vy = 0;
      }
      const fell = a.y < -2.35;
      const struck = impact && w.danger.includes(here) && (!jumpable(w) || a.y - y < 0.72);
      if ((fell || struck) && this.ved[i] <= 0) {
        hits.push(i);
        this.ved[i] = 1.57;
        arena.emit({ type: fell ? 'fell' : 'hit', slot: i });
        if (!fell && !broken) {
          a.vy = w.trap === 'spring' ? 12 : 6.4;
          a.grounded = false;
        }
      }
      if (fell) {
        const safe = this.layout.tiles.flatMap((_, j) => (!w.danger.includes(j) ? [j] : []));
        const dest = this.point(arena.rng.pick(safe));
        a.place(dest.x, dest.y, dest.z);
      }
    }
    if (arena.practice) return;
    for (const i of hits) this.lives[i]--;
    if (!this.active().length) for (const i of hits) this.lives[i] = 1;
    for (const i of hits)
      if (!this.lives[i]) {
        this.eliminated[i] = this.t;
        arena.emit({ type: 'out', slot: i, cue: 'ki' });
      }
    if (this.active().length === 1) {
      this.win = this.active();
      this.end = this.t;
      w.danger = [];
      award(arena, beaten(this.eliminated));
    }
  }
  state(): DontoState {
    return {
      kind: 'donto',
      phase: this.win.length ? 'vege' : this.t < 2.3 ? 'be' : 'megy',
      t: this.t,
      win: this.win,
      lives: this.lives,
      ved: this.ved,
      szalag: 0,
      pres: null,
      kar: { x: 0, v: 0, ir: 1, k: null },
      trutyi: null,
      darabok: [],
      lap: ['pres', 'kar'],
      szavazat: this.votes,
      voting: this.voting,
      rush: this.rush,
      wave: this.wave,
    };
  }
}
