import type { Action } from '../../shared/protocol.ts';
import { szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { contact, first, HX, BEHIND, LINE, LOOT, ROUND, SECTOR, wall, type Arm, type GumikarState, type Kind, type Target } from './state.ts';

const FLIGHT = 34, REST = 0.16, PERIOD = 3.8;
/** A lények sorai mélységben, az aranybogár folyosója és sebessége. */
const ROWS = [-3.75, -0.45, 4.45], LANE = 1.75, GOLD_SPEED = 4.6;
type Hand = Arm & { dx: number; dz: number; clock: number; pause: number; cargo: Target | null; think: number };
type Point = { x: number; z: number };
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Egy sorban állnak a tálca mögött, a helyük sorrendjében. A szélsők kissé befelé fordulnak. */
export function ports(count: number): { x: number; axis: number }[] {
  const gap = count >= 6 ? 3.7 : count === 5 ? 4.6 : count === 4 ? 6 : count === 3 ? 7.5 : 9;
  return Array.from({ length: count }, (_, i) => { const x = (i - (count - 1) / 2) * gap; return { x, axis: -0.055 * x }; });
}

/** A mutató az ív két végén finoman fordul vissza. */
const aim = (h: Hand, late = 0) => h.axis + SECTOR * Math.sin((h.clock - late) * 2 * Math.PI / PERIOD);

export class Gumikar implements Rules<GumikarState> {
  private time = 0;
  private readonly hands: Hand[];
  private readonly targets: Target[] = [];
  private readonly replenish: { kind: Kind; at: number }[] = [];
  private readonly cells: Point[] = [];
  private nextGold: number;
  private sorszam = 0;
  /** A repülő aranybogarak iránya: a két első sor közti szabad folyosón szállnak át. */
  private readonly flying = new Map<Target, number>();
  private members = '';

  constructor(private readonly arena: Arena) {
    this.hands = arena.actors.map(() => ({ x: 0, z: 0, axis: 0, angle: 0, length: 0, back: false,
      cargo: null, dx: 0, dz: 0, clock: arena.rng.range(0, PERIOD), pause: 0, think: 0 }));
    this.nextGold = arena.mutans ? 1.5 : 5;
    this.seat();
    // Három eltolt sor nagy lényeknek, a középső és az első között az aranybogár folyosója.
    ROWS.forEach((z, row) => {
      for (let k = row % 2 ? -3 : -2.5; k <= 3; k++) this.cells.push({ x: k * 3.55 + arena.rng.range(-0.2, 0.2), z: z + arena.rng.range(-0.12, 0.12) });
    });
    for (const [kind, n] of [['big', 4], ['mid', 4], ['small', 3], ['bomb', 3]] as const) for (let i = 0; i < n; i++) this.add(kind);
  }

  /** Be- és kilépéskor az aktív helyekhez igazítjuk az oldalak felosztását. */
  private seat(): void {
    const active = this.hands.map((_, i) => i).filter(this.arena.playing);
    const members = active.join();
    if (this.members === members) return;
    // A már elkapott mintát a gazdája akkor is behúzhatja, ha közben új játékos jön.
    this.members = members;
    const positions = ports(active.length);
    for (const [k, i] of active.entries()) {
      const h = this.hands[i], { x, axis } = positions[k], z = LINE;
      h.x = x; h.z = z; h.axis = axis;
      if (h.cargo) {
        h.dx = h.dz = 0;
        h.angle = Math.atan2(h.cargo.x - x, h.cargo.z - z);
        h.length = Math.hypot(h.cargo.x - x, h.cargo.z - z);
      } else {
        h.length = 0; h.back = false; h.angle = aim(h);
      }
      this.arena.actors[i].place(x, 0, z - BEHIND, h.axis);
    }
  }

  spawn(slot: number) {
    const h = this.hands[slot];
    return { x: h.x, z: h.z - BEHIND, angle: h.axis };
  }

  private add(kind: Kind): void {
    const free = this.cells.filter(p => !this.targets.some(t => t.owner < 0 && Math.hypot(p.x - t.x, p.z - t.z) < 2.6));
    if (!free.length) return;
    // Ne ürülhessen ki tartósan egyik oldal sem.
    const count = [0, 0, 0];
    const sector = (p: Point) => Math.min(2, Math.max(0, Math.floor((p.x + HX) / HX * 1.5)));
    for (const t of this.targets) if (t.owner < 0 && t.kind !== 'gold') count[sector(t)]++;
    const fewest = Math.min(...free.map(p => count[sector(p)]));
    const { x, z } = this.arena.rng.pick(free.filter(p => count[sector(p)] === fewest));
    this.targets.push({ id: this.sorszam++, x, z, kind, owner: -1 });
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
    const { target } = first(h, this.targets);
    if (!target) return;
    const chance = target.kind === 'bomb' ? szint(this.arena, slot, 0.22, 0.07, 0.01)
      : target.kind === 'big' ? 0.25 : szint(this.arena, slot, 0.5, 0.73, 0.94);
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
      if (t.kind === 'bomb') this.arena.emit({ slot, type: 'hit' });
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
      const way = this.arena.rng.chance(0.5) ? 1 : -1, gold: Target = { id: this.sorszam++, x: -way * (HX - 0.6), z: LANE, kind: 'gold', owner: -1 };
      this.targets.push(gold); this.flying.set(gold, way);
      this.nextGold = this.time + (this.arena.mutans ? this.arena.rng.range(4.7, 5.6) : this.arena.rng.range(8, 11));
    }
    for (const [gold, way] of this.flying) {
      if (gold.owner < 0) gold.x += dt * way * GOLD_SPEED;
      if (gold.owner < 0 && Math.abs(gold.x) <= HX - 0.5) continue;
      this.flying.delete(gold);
      if (gold.owner < 0) this.targets.splice(this.targets.indexOf(gold), 1);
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
