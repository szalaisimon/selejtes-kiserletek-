import { hiba, lassu } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { FULL, Kieses, PACE, type Stands } from '../kieses.ts';
import { aimAssist } from '../../game/aim.ts';
import type { Action } from '../../shared/protocol.ts';
import { blast, GEYSER, SHRINK, YAW, type KorongState } from './state.ts';

const POOL_R = 7.95, /** Eddig úszhat a tál elejétől jobbra és balra: hátul a csap és a hőmérő van. */ REACH = [-1.95, 2.3] as const, SWIM = 1.1, APART = 0.27;
/** A tálban úszók helyei. Hátul jobbra a csap, balra a hőmérő van, oda ne kerüljön senki. */
const POOL: Stands = { dive: 1.3, spots: [0.55, 0.95, 1.35, 1.75, 2.15, -0.55, -0.95, -1.35, -1.75].map((a) => ({ x: Math.sin(a) * POOL_R, z: Math.cos(a) * POOL_R })) };

/** Ennyi ideig él egy kicsit korán megnyomott gomb. */
const BUFFER = 0.15;

/** Lökdösődő: nincs visszatérés, az utolsó talpon maradó viszi. */
export class Korong implements Rules<KorongState> {
  readonly yaw = YAW;
  private readonly game: Kieses;
  /** 0 óvatos, 1 vakmerő. A botok jelleme a játék végéig megmarad. */
  private readonly nerve: number[];
  private readonly wait: number[];
  private readonly foe: number[];
  private readonly want: number[];
  /** A gejzír: ennyi mp múlva kezd dagadni, illetve ha már dagad, mióta. */
  private next = 0;
  private swell = -1;
  private hol = { x: 0, z: 0 };
  private menet = 0;

  constructor(private readonly arena: Arena) {
    this.game = new Kieses(arena, POOL, () => this.restart(), arena.actors.filter((_,i) => arena.playing(i)).length >= 5 ? 7.05 : FULL);
    this.nerve = arena.actors.map(() => arena.rng.next());
    this.wait = arena.actors.map(() => arena.rng.range(0.2, 0.6));
    this.foe = arena.actors.map(() => -1);
    this.want = arena.actors.map(() => 0);
    this.restart();
  }
  private restart(): void { this.menet++; this.swell = -1; this.next = this.arena.rng.range(...GEYSER.first); this.want.fill(0); }
  /** Talpon van a tablettán. Akinek a helyére menet közben ült be valaki, az még a vízben van. */
  private up(slot: number): boolean { return this.arena.inPlay(slot) && this.game.up(slot) && !this.game.parked(slot); }

  get done(): boolean { return this.game.done; }
  get tension(): number | null {
    const { phase, t, radius, alive } = this.game;
    if (phase === 'vege') return t < PACE.silence ? null : 0.1;
    return phase === 'indul' ? 0.1 : Math.max(alive === 2 ? 0.75 : 0.25, 1.1 - radius / FULL);
  }
  get count(): number | null { return this.game.count; }
  /** Aki menet közben ül be, az is a tablettára érkezik, bármekkora még. */
  spawn(slot: number): { x: number; z: number; angle: number } { return onRing(this.arena, slot, this.game.radius * (this.game.full > FULL ? 0.72 : 0.62)); }
  /** Belülről közelít, és akkor lök, ha a másik onnan már kirepülne. A szélre magától nem megy ki. */
  bot(slot: number, dt: number): void {
    const { arena, game } = this, { rng } = arena, me = arena.actors[slot], nerve = this.nerve[slot];
    this.wait[slot] -= dt;
    if (game.phase !== 'megy' || !this.up(slot) || me.stun > 0) return;
    const own = Math.hypot(me.x, me.z), left = game.radius - own;
    // A peremhez közel hamarabb kapcsol, de nem azonnal.
    if (left < 1.1 && this.wait[slot] > 0.12) this.wait[slot] = 0.12;
    if (this.wait[slot] > 0) return;
    this.wait[slot] = rng.range(0.2, 0.42) * lassu(arena, slot);
    // Dagad a közép: a széle felé húzódik, a vakmerőbb később.
    const gx0 = me.x - this.hol.x, gz0 = me.z - this.hol.z, gd = Math.hypot(gx0, gz0);
    if (this.swell > GEYSER.swell * (0.2 + 0.35 * nerve) && gd < blast(game.radius) + 0.35) { const k = gd > 0.2 ? 1 / gd : 0; arena.steer(slot, k ? gx0 * k : Math.sin(slot), k ? gz0 * k : Math.cos(slot)); return; }
    if (left < 1.7 - 0.7 * nerve) { arena.steer(slot, -me.x / own, -me.z / own); return; }

    if (this.foe[slot] < 0 || !this.up(this.foe[slot]) || rng.chance(0.12)) this.foe[slot] = this.pick(slot);
    const foe = arena.actors[this.foe[slot]];
    if (!foe) { arena.steer(slot, -me.x * 0.2, -me.z * 0.2); return; }
    const dx = foe.x + foe.vx * 0.12 - me.x, dz = foe.z + foe.vz * 0.12 - me.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
    const lands = Math.hypot(foe.x + dx / d * 3.4, foe.z + dz / d * 3.4) > game.radius;
    if (d < 3 && me.dashReady && foe.guard <= 0 && rng.chance(lands ? 0.55 + 0.4 * nerve : 0.08 + 0.14 * nerve)) {
      const aim = a + rng.range(-0.3, 0.3) * hiba(arena, slot);
      arena.steer(slot, Math.sin(aim), Math.cos(aim));
      me.dash(aim);
      return;
    }
    // A másik és a közép közé kerül, onnan kifelé tud lökni.
    const r = Math.hypot(foe.x, foe.z) || 1, back = Math.max(0, r - 2.1) / r;
    const gx = foe.x * back - me.x, gz = foe.z * back - me.z, g = Math.hypot(gx, gz), pace = Math.min(1, g / 1.2) * (0.65 + 0.3 * nerve);
    arena.steer(slot, gx / (g || 1) * pace, gz / (g || 1) * pace);
  }
  private pick(slot: number): number {
    const { arena } = this, me = arena.actors[slot];
    let best = -1, least = Infinity;
    arena.actors.forEach((o, i) => {
      if (i === slot || !this.up(i)) return;
      const cost = Math.hypot(o.x - me.x, o.z - me.z) + arena.rng.range(0, 5);
      if (cost < least) { least = cost; best = i; }
    });
    return best;
  }
  parked(slot: number): boolean { return this.game.parked(slot); }
  controls(slot: number) { return this.parked(slot) ? { stick: false, buttons: [] } : null; }
  fell(slot: number): void { this.foe[slot] = -1; this.game.fell(slot); }
  press(slot: number, action: Action): void { if (action === 'dash' && !this.parked(slot)) this.want[slot] = BUFFER; }
  /** A kicsit korai gomb: a lökés akkor indul, amint lehet. */
  private late(dt: number): void {
    const { arena } = this;
    this.want.forEach((w, i) => {
      if (w <= 0) return;
      this.want[i] = w - dt;
      if (this.game.parked(i)) { this.want[i] = 0; return; }
      const a = arena.actors[i];
      if (a.dashing) this.want[i] = 0; // Már a nyomáskor elindult.
      else if (this.up(i) && a.dashReady && a.stun <= 0) { this.want[i] = 0; a.dash(arena.isBot(i) ? a.heading : aimAssist(a, a.heading, arena.actors.filter((_, j) => j !== i && this.up(j)), 4, 0.7)); }
    });
  }
  /** Középen feldagad egy buborék, aztán kipukkad, és mindenkit kifelé lök. Így a biztos közép sem örökké biztos. */
  private geyser(dt: number): void {
    const { arena, game } = this;
    if (this.swell < 0) {
      this.next -= dt;
      if (this.next > 0 || game.radius < GEYSER.least) return;
      this.swell = 0;
      // A második menettől bárhol feltörhet, de sosem olyan szélen, hogy ne maradjon mellette hely.
      const a = arena.rng.range(-Math.PI, Math.PI), tav = this.menet > 1 ? game.radius * arena.rng.range(0.12, 0.42) : 0;
      this.hol = { x: Math.sin(a) * tav, z: Math.cos(a) * tav };
      arena.emit({ type: 'cue', slot: -1, cue: 'loccs' });
      return;
    }
    this.swell += dt;
    if (this.swell < GEYSER.swell) return;
    this.swell = -1;
    this.next = arena.rng.range(...GEYSER.every);
    arena.emit({ type: 'cue', slot: -1, cue: 'pukk' });
    const zone = blast(game.radius);
    arena.actors.forEach((a, i) => {
      const x = a.x - this.hol.x, z = a.z - this.hol.z, d = Math.hypot(x, z), w = d > 0.05 ? Math.atan2(x, z) : arena.rng.range(-Math.PI, Math.PI);
      if (!this.up(i) || a.guard > 0 || a.y > 1.6 || d > zone) return;
      // Mindenki nagyjából a `reach` körig repül: a teljes tablettán épp a peremig, a kisebbről már le.
      const push = Math.max(1.4, GEYSER.reach - d - Math.max(0, this.hol.x * Math.sin(w) + this.hol.z * Math.cos(w))) * 2.6 / a.mass;
      a.angle = Math.atan2(-Math.sin(w), -Math.cos(w));
      a.knock(Math.sin(w) * push, GEYSER.lift, Math.cos(w) * push, GEYSER.stun, 0.4, 0.05);
      arena.emit({ type: 'hit', slot: i, cue: 'pukk' });
    });
  }
  step(dt: number): void {
    this.game.step(dt, (t) => 1 - Math.max(0, t - SHRINK.after) / SHRINK.over);
    if (this.game.phase !== 'megy') { this.swell = -1; return; }
    this.late(dt);
    this.geyser(dt);
  }
  state(): KorongState {
    const { phase, t, radius } = this.game;
    const cm = (v: number) => Math.round(v * 100) / 100;
    return {
      kind: 'korong', phase, t: cm(t), r: cm(radius), g: this.swell < 0 ? -1 : cm(this.swell / GEYSER.swell), gx: cm(this.hol.x), gz: cm(this.hol.z), b: [], l: this.arena.actors.map(() => -1),
    };
  }
}

/** A játszók egyenletesen elosztva egy körön, szemben egymással. */
export function onRing(arena: Arena, slot: number, r: number): { x: number; z: number; angle: number } {
  const slots = arena.actors.map((_, i) => i).filter(arena.playing), n = slots.length || 1, k = Math.max(0, slots.indexOf(slot));
  const a = ((k + 0.5) / n) * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r;
  return { x, z, angle: Math.atan2(-x, -z) };
}
