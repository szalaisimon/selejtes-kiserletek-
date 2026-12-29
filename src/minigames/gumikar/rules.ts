import type { Action } from '../../shared/protocol.ts';
import { szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { HALF, LOOT, REACH, ROUND, SECTOR, type Arm, type GumikarState, type Kind, type Target } from './state.ts';

const FLIGHT = 32, REST = 0.16, PERIOD = 3.8;
type Hand = Arm & { dx: number; dz: number; clock: number; pause: number; cargo: Target | null; think: number };
type Point = { x: number; z: number };
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Két fő egymással szemben. Az ötödik és hatodik egy-egy oldalt felez meg. */
export function ports(count: number): Point[] {
  const edge = HALF + 0.75, a = HALF * 0.46;
  const ports = [{ x: 0, z: edge }, { x: 0, z: -edge }, { x: -edge, z: 0 }, { x: edge, z: 0 }];
  if (count >= 5) { ports[2].z = -a; ports.push({ x: -edge, z: a }); }
  if (count >= 6) { ports[3].z = a; ports.push({ x: edge, z: -a }); }
  return ports.slice(0, count);
}

/** A mutató az ív két végén finoman fordul vissza. */
const aim = (h: Hand, late = 0) => h.axis + SECTOR * Math.sin((h.clock - late) * 2 * Math.PI / PERIOD);

/** A kilőtt kéz első érintése a körrel, a kar tövétől mérve. */
function contact(h: Hand, t: Target): number {
  const dx = Math.sin(h.angle), dz = Math.cos(h.angle), x = t.x - h.x, z = t.z - h.z;
  const along = x * dx + z * dz, side = x * dz - z * dx;
  const d = (LOOT[t.kind].radius + REACH) ** 2 - side ** 2;
  if (d < 0 || along + Math.sqrt(d) < h.length) return Infinity;
  return Math.max(h.length, along - Math.sqrt(d));
}

/** Az irányban levő távolabbi fal, az indulási oldal kívül esik a játéktéren. */
function wall(h: Hand): number {
  const edge = (v: number, d: number) => Math.abs(d) < 1e-8 ? Infinity : (Math.sign(d) * HALF - v) / d;
  return Math.min(edge(h.x, Math.sin(h.angle)), edge(h.z, Math.cos(h.angle)));
}

export class Gumikar implements Rules<GumikarState> {
  private time = 0;
  private readonly hands: Hand[];
  private readonly targets: Target[] = [];
  private readonly replenish: { kind: Kind; at: number }[] = [];
  private readonly cells: Point[] = [];
  private nextGold: number;
  private direction = 1;
  private vertical = false;
  private members = '';

  constructor(private readonly arena: Arena) {
    this.hands = arena.actors.map(() => ({ x: 0, z: 0, axis: 0, angle: 0, length: 0, back: false,
      cargo: null, dx: 0, dz: 0, clock: arena.rng.range(0, PERIOD), pause: 0, think: 0 }));
    this.nextGold = arena.mutans ? 1.5 : 5;
    this.seat();
    // A ritka aranymintának középen szabad folyosó marad.
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      if (x && z) this.cells.push({
        x: x * 2.43 + arena.rng.range(-0.15, 0.15),
        z: z * 2.43 + arena.rng.range(-0.15, 0.15),
      });
    }
    for (const kind of ['big', 'mid', 'small', 'bomb'] as const) {
      for (let i = 0; i < (kind === 'bomb' ? 5 : 6); i++) this.add(kind);
    }
  }

  /** Be- és kilépéskor az aktív helyekhez igazítjuk az oldalak felosztását. */
  private seat(): void {
    const active = this.hands.map((_, i) => i).filter(this.arena.playing);
    const members = active.join();
    if (this.members === members) return;
    // A már elkapott mintát a gazdája akkor is behúzhatja, ha közben új játékos jön.
    this.members = members;
    const positions = this.arena.rng.shuffle(ports(active.length));
    for (const [k, i] of active.entries()) {
      const h = this.hands[i], { x, z } = positions[k];
      h.x = x; h.z = z; h.axis = Math.atan2(-x, -z);
      if (h.cargo) {
        h.dx = h.dz = 0;
        h.angle = Math.atan2(h.cargo.x - x, h.cargo.z - z);
        h.length = Math.hypot(h.cargo.x - x, h.cargo.z - z);
      } else {
        h.length = 0; h.back = false; h.angle = aim(h);
      }
      this.arena.actors[i].place(x, 0, z, h.axis);
    }
  }

  spawn(slot: number) {
    const h = this.hands[slot];
    return { x: h.x, z: h.z, angle: h.axis };
  }

  private add(kind: Kind): void {
    const free = this.cells.filter(p => !this.targets.some(t => t.owner < 0 && Math.hypot(p.x - t.x, p.z - t.z) < 2.1));
    if (!free.length) return;
    // Ne ürülhessen ki tartósan egyik oldal sem.
    const count = [0, 0, 0, 0];
    const sector = (p: Point) => (p.x > 0 ? 1 : 0) + (p.z > 0 ? 2 : 0);
    for (const t of this.targets) if (t.owner < 0 && t.kind !== 'gold') count[sector(t)]++;
    const fewest = Math.min(...free.map(p => count[sector(p)]));
    const { x, z } = this.arena.rng.pick(free.filter(p => count[sector(p)] === fewest));
    this.targets.push({ x, z, kind, owner: -1 });
  }

  get done(): boolean { return this.time >= ROUND && this.hands.every(h => !h.length); }
  get tension(): number { return Math.min(1, 0.25 + 0.75 * this.time / ROUND); }

  press(slot: number, action: Action, late = 0): void {
    const h = this.hands[slot];
    if (action !== 'tap' || this.time >= ROUND || h.length || h.pause > 0 || !this.arena.playing(slot)) return;
    h.angle = aim(h, Math.min(h.clock, late));
    h.length = 0.01;
    this.arena.emit({ slot, type: 'throw' });
  }

  bot(slot: number, dt: number): void {
    const h = this.hands[slot];
    if (h.length || h.pause > 0 || (h.think -= dt) > 0) return;
    h.think = szint(this.arena, slot, 0.33, 0.19, 0.1);
    let first: Target | undefined, nearest = wall(h);
    for (const t of this.targets) {
      if (t.owner >= 0) continue;
      const d = contact(h, t);
      if (d < nearest) { first = t; nearest = d; }
    }
    if (!first) return;
    const chance = first.kind === 'bomb' ? szint(this.arena, slot, 0.22, 0.07, 0.01)
      : first.kind === 'big' ? 0.25 : szint(this.arena, slot, 0.5, 0.73, 0.94);
    if (this.arena.rng.chance(chance)) this.press(slot, 'tap');
  }

  /** Csak a teljesen behúzott tárgyért jár pont. */
  private pull(slot: number, h: Hand, dt: number): void {
    const t = h.cargo;
    h.length = Math.max(0, h.length - dt * (t ? LOOT[t.kind].speed : FLIGHT));
    if (t) {
      const ease = Math.exp(-13 * dt);
      h.dx *= ease; h.dz *= ease;
      t.x = h.x + Math.sin(h.angle) * h.length + h.dx;
      t.z = h.z + Math.cos(h.angle) * h.length + h.dz;
    }
    if (h.length > 0) return;
    if (t) {
      const points = LOOT[t.kind].points;
      this.arena.score(slot, points);
      this.arena.emit({ slot, type: 'score', points });
      this.targets.splice(this.targets.indexOf(t), 1);
      if (t.kind !== 'gold') this.replenish.push({ kind: t.kind, at: this.time + 1.1 });
    }
    h.cargo = null; h.back = false; h.pause = REST;
  }

  step(dt: number): void {
    if (this.done) return;
    this.time += dt;
    this.seat();
    while (this.replenish.length && this.replenish[0].at <= this.time && this.time < ROUND) this.add(this.replenish.shift()!.kind);
    if (this.time >= this.nextGold && this.time < ROUND) {
      this.direction = this.arena.rng.chance(0.5) ? 1 : -1;
      this.vertical = !this.vertical;
      const start = -8.7 * this.direction;
      this.targets.push({ x: this.vertical ? 0 : start, z: this.vertical ? start : 0, kind: 'gold', owner: -1 });
      this.nextGold = this.time + (this.arena.mutans ? this.arena.rng.range(4.7, 5.6) : this.arena.rng.range(8, 11));
    }
    const gold = this.targets.find(t => t.kind === 'gold' && t.owner < 0);
    if (gold) {
      const axis = this.vertical ? 'z' : 'x';
      gold[axis] += dt * this.direction * 3.9;
      if (Math.abs(gold[axis]) > 8.8) this.targets.splice(this.targets.indexOf(gold), 1);
    }

    // Egy tick összes metszését időrendben oldjuk fel. Pontos egyezésnél sorsolunk.
    const hits: { slot: number; t: Target; d: number; at: number; tie: number }[] = [];
    this.hands.forEach((h, slot) => {
      if (!this.arena.playing(slot)) {
        if (h.cargo) { this.targets.splice(this.targets.indexOf(h.cargo), 1); if (h.cargo.kind !== 'gold') this.add(h.cargo.kind); }
        h.cargo = null; h.back = false; h.length = 0; return;
      }
      if (!h.length) {
        h.clock += dt; h.angle = aim(h); h.pause = Math.max(0, h.pause - dt);
        return;
      }
      if (h.back) { this.pull(slot, h, dt); return; }
      const limit = wall(h), end = Math.min(limit, h.length + FLIGHT * dt);
      for (const t of this.targets) {
        if (t.owner >= 0) continue;
        const d = contact(h, t);
        if (d <= end) hits.push({ slot, t, d, at: d - h.length, tie: this.arena.rng.next() });
      }
      h.length = end; h.back = end >= limit;
    });
    for (const { slot, t, d } of hits.sort((a, b) => a.at - b.at || a.tie - b.tie)) {
      const h = this.hands[slot];
      if (t.owner >= 0 || h.cargo) continue;
      t.owner = slot; h.cargo = t; h.length = d; h.back = true;
      // Behúzáskor a minta középpontja is folyamatosan közelít a kézhez.
      h.dx = t.x - h.x - Math.sin(h.angle) * d;
      h.dz = t.z - h.z - Math.cos(h.angle) * d;
      this.arena.emit({ slot, type: 'grab' });
    }
  }

  state(): GumikarState {
    return { kind: 'gumikar', remaining: Math.max(0, Math.ceil(ROUND - this.time)),
      arms: this.hands.map(h => ({ x: h.x, z: h.z, axis: round(h.axis), angle: round(h.angle), length: round(h.length), back: h.back })),
      targets: this.targets.map(t => ({ ...t, x: round(t.x), z: round(t.z) })) };
  }
}
