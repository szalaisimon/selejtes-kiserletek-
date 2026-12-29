import type { Action } from '../../shared/protocol.ts';
import { aimAssist } from '../../game/aim.ts';
import { award, beaten, clamp01, hiba, lassu, lineup, smooth } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { RITMUSOK, FAR, HINGE, LAPOK, moves, NEAR, PLACES, ROUNDS, SIDE, spots, TALL, W, within, YAW, type HazState, type Where } from './state.ts';

/** `first`: az első menet előtti rövid szünet, `wait`: a többi, benne a 3, 2, 1, RAJT, `double`: ennyivel hosszabb az utolsó előtt, amíg a DUPLA! látszik. `fall`: a zuhanás. */
export const TIMING = { first: 0.5, wait: 2.2, double: 1, digit: 0.6, fall: 0.85, down: 1.1, lift: 0.7, award: 0.8, slide: 1, shut: 1.5, up: 1.8, finale: 2.4 };
/** A kattanások köze mp-ben: a harmadik után az utolsó köz múlva zuhan. Kicsit mindig más, hogy ne lehessen fejben számolni. */
const CLICKS: readonly (readonly (readonly [min: number, max: number])[])[] = [
  [[1.5, 1.9], [0.9, 1.3], [0.7, 1.1], [0.5, 0.9]],
  // Kapkodós: sokáig semmi, aztán gyors egymásutánban.
  [[2.2, 2.7], [0.35, 0.5], [0.35, 0.5], [0.45, 0.7]],
  // Meggondolja magát: a harmadik kattanás után felemelkedik, mintha elmaradna.
  [[1.2, 1.6], [0.7, 1], [0.6, 0.9], [1.7, 2.3]],
  // Húzza az időt: egyre ritkábban kattan.
  [[0.8, 1.1], [1, 1.4], [1.2, 1.6], [1.1, 1.7]],
];
/** Meggondolja magát: a harmadik kattanás után ennyivel indul fölfelé, és ennyi idő alatt ér fel. */
const VISSZA = { utan: 0.4, ido: 0.6 };
/** Ennyi fokot dől kattanásonként. */
const NOTCH = 9;
/** Ennyi menetben fordul meg a ház: az első kattanás után készülődik, a másodikra átfordul, és minden ablak máshová kerül. Az első menetben sosem. */
export const TURNS = 2;
/** Fordulás után ennyi mp mindenképp marad a csapásig: a lap túlsó végéig is odaér, aki azonnal indul. */
const RUN = 2.2;
export const SPEED = 9.5;
const START = 14, STOP = 17, PUSH = 0.18;
export const RADIUS = 0.8;
/** Lökés: rövid, egyenes nekilendülés. Akit eltalál, az kirepül a helyéről, rövid ideig kába, utána kicsit védett. */
export const DASH = { speed: 19, time: 0.18, cooldown: 1.5, buffer: 0.15, knock: 15.5, drag: 4.2, stun: 0.5, guard: 0.7, clash: 9, clashStun: 0.25 };
/** Ennyivel kell beljebb lépni, hogy a tiéd legyen. Megtartani a keret széléig lehet. */
const CLAIM = 0.15;
/** Aki ennyi mp-cel előbb vagy később van bent egy gazdátlan ablakban, az is megúszta: ennyit késhet a telefon jele. */
const GRACE = 0.12;

interface Body { dash: number; cooldown: number; want: number; guard: number; dx: number; dz: number }
/** Egy bot jelleme és mostani terve. Csak azt használja, ami a képen is látszik. */
interface Mind { nerve: number; care: number; target: number; start: number; next: number; strike: number; ox: number; oz: number }

/** Lecsapódó fedél, kevesebb ablakkal, mint ahányan vagytok. Akié egy ablak, megússza, a többi kilapul. */
export class Haz implements Rules<HazState> {
  readonly yaw = YAW;
  private phase: HazState['phase'] = 'var';
  private t = 0;
  private round = 0;
  private lap = -1;
  /** Menetenként a ritmus: az első mindig a nyikorgós. */
  private readonly ritmusok: number[];
  private flip = false;
  private open = false;
  /** Melyik menetekben fordul meg a ház. */
  private readonly turning: number[];
  /** 0: nem fordul, 1: fog, de ezt még senki sem látja, 2: készülődik. */
  private turn: 0 | 1 | 2 = 0;
  private owner: number[] = [];
  /** Mikor kattan, a negyedik a zuhanás kezdete. */
  private clicks: number[] = [];
  private where: Where[];
  /** Milyen messze állt a tengelytől, akit a fedél felkent. */
  private stuck: number[];
  private bodies: Body[];
  private minds: Mind[];

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena;
    this.where = actors.map((_, i) => (arena.playing(i) ? 'talpon' : 'ures'));
    this.stuck = actors.map(() => NEAR);
    this.bodies = actors.map(() => ({ dash: 0, cooldown: 0, want: 0, guard: 0, dx: 0, dz: 1 }));
    this.minds = actors.map(() => ({ nerve: rng.next(), care: rng.next(), target: 0, start: 0, next: 0, strike: 0, ox: 0, oz: 0 }));
    // Szédülő ház: minden menetben fordul, már az elsőben is.
    this.turning = arena.mutans ? Array.from({ length: ROUNDS }, (_, i) => i) : rng.shuffle(Array.from({ length: ROUNDS - 1 }, (_, i) => i + 1)).slice(0, TURNS);
    this.ritmusok = arena.mutans ? Array(ROUNDS).fill(0) as number[] : [0, ...rng.shuffle([0, 1, 2, 3])];
    this.begin();
  }
  private get ritmus(): number { return this.ritmusok[Math.min(this.round, ROUNDS - 1)] % RITMUSOK.length; }

  /** Az utolsó menet duplán számít, így az is fordíthat, aki lemaradt. */
  private get last(): boolean { return this.round === ROUNDS - 1; }
  get done(): boolean { return this.round >= ROUNDS; }
  /** Kattanásonként ugrik, a zuhanásnál a csúcson, a csapás után dermedt csend. */
  get tension(): number | null {
    if (this.phase === 'lent') return null;
    return this.phase === 'fut' ? [0.35, 0.5, 0.65, 0.8, 1][this.step_] : 0.12;
  }
  get count(): number | null {
    if (this.phase !== 'var' || this.round === 0) return null;
    const t = this.t - (this.last ? TIMING.double : 0);
    return t < 0 ? 4 : Math.max(0, 3 - Math.floor(t / TIMING.digit));
  }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: lineup(this.arena, 2.65)[slot], z: HINGE + 3.8, angle: 0 }; }

  step(dt: number): void {
    const before = this.t, { arena } = this;
    this.t += dt;
    const passed = (at: number) => before < at && this.t >= at;
    arena.actors.forEach((a, i) => {
      const b = this.bodies[i];
      if (!arena.playing(i)) this.where[i] = 'ures';
      a.stun = Math.max(0, a.stun - dt);
      b.guard -= dt; b.want -= dt;
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.want > 0 && b.cooldown <= 0) this.lunge(i);
    });
    if (this.phase === 'var') {
      if (this.t >= (this.round ? TIMING.wait + (this.last ? TIMING.double : 0) : TIMING.first)) this.reveal();
    } else if (this.phase === 'fut') {
      for (const c of this.clicks.slice(0, 3)) if (passed(c)) arena.emit({ type: 'cue', slot: -1, cue: 'tikk' });
      if (this.turn && this.t >= this.clicks[0]) { if (this.t >= this.clicks[1]) this.spin(); else if (passed(this.clicks[0])) this.turn = 2; }
      if (passed(this.clicks[3])) arena.emit({ type: 'cue', slot: -1, cue: 'suhan' });
    } else if (this.phase === 'lent') {
      if (this.t >= TIMING.down) this.enter('fel');
    } else {
      if (passed(TIMING.award)) award(arena, beaten(this.where.map((w) => (w === 'ures' ? null : w === 'talpon' ? 1 : 0))).map((p) => (this.last ? p * 2 : p)));
      if (passed(TIMING.slide) && this.where.includes('lapos')) arena.emit({ type: 'cue', slot: -1, cue: 'puki' });
      if (this.t >= TIMING.shut && !this.last) { this.open = false; this.owner = []; }
      if (this.t >= (this.last ? TIMING.finale : TIMING.up)) { this.round++; if (!this.done) this.begin(); }
    }
    this.walk(dt);
    this.squeeze();
    this.settle(dt);
    if (this.phase === 'fut') { this.claim(); if (this.t >= this.clicks[3] + TIMING.fall) this.crash(); }
  }

  state(): HazState {
    return {
      kind: 'haz', ritmus: this.ritmus, round: Math.min(this.round, ROUNDS - 1), phase: this.phase, t: r(this.t), lap: this.lap, flip: this.flip, open: this.open, turn: this.turn === 2, fall: r(this.fall), step: this.step_, owner: this.owner, where: this.where,
      dash: this.bodies.map((b) => Math.round((1 - b.cooldown / DASH.cooldown) * 100) / 100),
    };
  }

  press(slot: number, action: Action): void {
    if (action !== 'dash') return;
    // Ha most épp nem mehet (töltődik, kába), a nyomás megvárja: egy hajszállal korai gomb sem vész el.
    this.bodies[slot].want = DASH.buffer;
    if (this.bodies[slot].cooldown <= 0) this.lunge(slot);
  }

  private lunge(slot: number): void {
    const { arena } = this, a = arena.actors[slot], b = this.bodies[slot];
    if (this.where[slot] !== 'talpon' || a.stun > 0 || !this.free) return;
    b.want = 0;
    let angle = a.heading;
    if (!arena.isBot(slot)) angle = aimAssist(a, angle, arena.actors.filter((_, i) => i !== slot && this.where[i] === 'talpon'), 4, 0.7);
    a.angle = angle;
    b.dx = Math.sin(angle); b.dz = Math.cos(angle);
    b.dash = DASH.time; b.cooldown = DASH.cooldown;
    arena.emit({ type: 'dash', slot, cue: 'suhan' });
  }

  bot(slot: number, dt: number): void {
    const { arena } = this, { rng } = arena, me = arena.actors[slot], mind = this.minds[slot];
    if (this.where[slot] !== 'talpon' || !this.free || me.stun > 0) { arena.steer(slot, 0, 0); return; }
    const go = (x: number, z: number, near: number) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), k = d < near ? 0 : Math.min(1, d / 1.1) / (d || 1); arena.steer(slot, dx * k, dz * k); };
    if (this.phase !== 'fut') { // Várakozás közben tétován lődörög.
      mind.next -= dt;
      if (mind.next <= 0) { mind.next = rng.range(0.5, 1.4); mind.ox = rng.range(-4.5, 4.5); mind.oz = HINGE + rng.range(2.4, 5.4); }
      if (this.phase === 'var') go(mind.ox, mind.oz, 0.5); else arena.steer(slot, 0, 0);
      return;
    }
    if (this.t < mind.start) { arena.steer(slot, 0, 0); return; }
    const all = spots(this.lap, this.flip), mine = this.owner.indexOf(slot);
    if (mine >= 0) { mind.target = mine; mind.strike = this.t + rng.range(0.15, 0.5); go(all[mine].x, HINGE + all[mine].h, 0.25); return; }
    mind.next -= dt;
    if (mind.next <= 0) {
      mind.next = rng.range(0.35, 0.8) * lassu(arena, slot);
      const cost = all.map((o, k) => Math.hypot(o.x - me.x, HINGE + o.h - me.z) + (this.owner[k] < 0 ? 0 : 9 - 5 * mind.nerve) + rng.range(0, 3 - 2 * mind.care));
      mind.target = cost.indexOf(Math.min(...cost));
    }
    const o = all[mind.target], z = HINGE + o.h, by = this.owner[mind.target];
    if (by < 0) { go(o.x, z, 0.1); return; }
    // Foglalt: oldalról odamegy, és ha kész a lökése, nekifut. A gyávább kivár, és néha mellé céloz.
    const foe = arena.actors[by], dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1;
    if (this.bodies[slot].cooldown > 0 || this.t < mind.strike) { if (d > 2.6) go(foe.x, foe.z, 0); else arena.steer(slot, d < 2 ? -dx / d * 0.6 : 0, d < 2 ? -dz / d * 0.6 : 0); return; }
    if (d > 3) { go(foe.x, foe.z, 0); return; }
    const miss = rng.range(-0.5, 0.5) * (1.3 - mind.care) * hiba(arena, slot), c = Math.cos(miss), s = Math.sin(miss);
    arena.steer(slot, (dx * c - dz * s) / d, (dx * s + dz * c) / d);
    mind.strike = this.t + rng.range(0.1, 1.1) * (1.4 - mind.nerve) * lassu(arena, slot);
    if (rng.chance(0.8)) this.press(slot, 'dash');
  }

  private get step_(): number { return this.phase !== 'fut' ? 0 : this.clicks.filter((c) => this.t >= c).length; }
  /** Kattanásonként egy fokkal lejjebb rándul, aztán egyre gyorsabban zuhan. */
  private get fall(): number {
    if (this.phase === 'lent') return 1;
    if (this.phase === 'fel') return 1 - smooth(this.t / TIMING.lift);
    if (this.phase === 'var') return 0;
    let f = 0;
    for (const c of this.clicks.slice(0, 3)) f += NOTCH / 90 * smooth((this.t - c) / 0.14);
    if (this.ritmus === 2) f *= 1 - 0.85 * smooth((this.t - this.clicks[2] - VISSZA.utan) / VISSZA.ido);
    return f + (1 - f) * clamp01((this.t - this.clicks[3]) / TIMING.fall) ** 2.3;
  }
  private get free(): boolean { return this.phase !== 'lent' && !(this.phase === 'fel' && this.t < TIMING.lift); }

  private enter(phase: HazState['phase']): void { this.phase = phase; this.t = 0; }

  /** Új menet: mindenki újra játszik, az ablakok még zárva. */
  private begin(): void {
    this.enter('var');
    this.open = false;
    this.owner = [];
    this.where.forEach((w, i) => { if (w !== 'talpon' && this.arena.playing(i)) this.revive(i); });
  }

  /** Egyszerre nyílik ki minden ablak. */
  private reveal(): void {
    const { arena } = this, { rng } = arena;
    this.where.forEach((w, i) => { if (w !== 'talpon' && arena.playing(i)) this.revive(i); }); // A közben beülő most száll be.
    const n = this.where.filter((w) => w === 'talpon').length, places = PLACES[Math.max(0, Math.min(PLACES.length - 1, n - 2))][this.round];
    const all = LAPOK.map((_, i) => i).filter((i) => LAPOK[i].length === places), turns = this.turning.includes(this.round) ? all.filter(moves) : [];
    const uj = (l: number[]) => l.filter((i) => i !== this.lap);
    // Elfajzva a forgás fontosabb, mint hogy ne ugyanaz a fal jöjjön.
    const fit = [uj(turns), arena.mutans ? turns : [], uj(all)].find((l) => l.length) ?? all;
    this.lap = rng.pick(fit);
    this.turn = turns.includes(this.lap) ? 1 : 0;
    this.flip = rng.chance(0.5);
    this.open = true;
    this.owner = LAPOK[this.lap].map(() => -1);
    let at = 0;
    this.clicks = CLICKS[this.ritmus].map(([a, b]) => (at += rng.range(a, b)));
    // Fordulás előtt a kapkodós ház is kivárja, hogy észre lehessen venni a készülődést.
    if (this.turn) { const kell = Math.max(0, 0.9 + this.clicks[0] - this.clicks[1]); for (const k of [1, 2, 3]) this.clicks[k] += kell; }
    if (this.turn) { const late = Math.max(0, this.clicks[1] + RUN - TIMING.fall - this.clicks[3]); this.clicks[2] += late / 2; this.clicks[3] += late; }
    this.enter('fut');
    arena.emit({ type: 'cue', slot: -1, cue: 'ajto' });
    for (const b of this.bodies) b.cooldown = 0;
    for (const [i, m] of this.minds.entries()) { m.start = (rng.range(0.22, 0.5) + 0.25 * (1 - m.care)) * lassu(arena, i); m.next = 0; m.strike = rng.range(0.6, 2.6) * (1.3 - m.nerve); }
  }

  /** Megfordul a ház: minden ablak a túloldalra kerül, és újra gazdátlan. */
  private spin(): void {
    const { arena } = this;
    this.turn = 0;
    this.flip = !this.flip;
    this.owner.fill(-1);
    arena.emit({ type: 'cue', slot: -1, cue: 'ajto' });
    for (const [i, m] of this.minds.entries()) { m.start = this.t + arena.rng.range(0.2, 0.45) + 0.2 * (1 - m.care); m.strike = Math.min(m.strike, this.t + 0.6); }
  }

  private revive(slot: number): void {
    const a = this.arena.actors[slot];
    if (this.where[slot] === 'ures') a.x = this.spawn(slot).x;
    Object.assign(a, { y: 0, z: HINGE + 1.1, vx: 0, vz: 0, angle: 0, stun: 0 });
    Object.assign(this.bodies[slot], { dash: 0, cooldown: 0, want: 0, guard: 0 });
    this.where[slot] = 'talpon';
  }

  /** Kié melyik ablak. Az tartja meg, aki előbb ért oda, amíg ki nem lép vagy ki nem lökik. */
  private claim(): void {
    const { actors } = this.arena, all = spots(this.lap, this.flip), can = (i: number) => this.where[i] === 'talpon' && actors[i].stun <= 0;
    all.forEach((o, k) => {
      const now = this.owner[k];
      if (now >= 0 && (!can(now) || !within(o, actors[now].x, actors[now].z - HINGE, 0))) this.owner[k] = -1;
    });
    all.forEach((o, k) => {
      if (this.owner[k] >= 0) return;
      let best = Infinity;
      actors.forEach((a, i) => {
        const d = Math.hypot(a.x - o.x, a.z - HINGE - o.h);
        if (d < best && can(i) && !this.owner.includes(i, 0) && within(o, a.x, a.z - HINGE, CLAIM)) { best = d; this.owner[k] = i; }
      });
      if (this.owner[k] >= 0) this.arena.emit({ type: 'safe', slot: this.owner[k] });
    });
  }

  private crash(): void {
    const { arena } = this, { actors } = arena, all = spots(this.lap, this.flip);
    // Gazdátlan ablakban az is megússza, aki egy hajszállal késett, vagy kábán ott hever.
    all.forEach((o, k) => {
      if (this.owner[k] >= 0) return;
      // Ha többen is, azé, aki a közepéhez legközelebb van.
      let best = Infinity;
      actors.forEach((a, i) => {
        const d = Math.hypot(a.x - o.x, a.z - HINGE - o.h);
        if (d < best && this.where[i] === 'talpon' && !this.owner.includes(i, 0) && [0, GRACE, -GRACE].some((late) => within(o, a.x + a.vx * late, a.z + a.vz * late - HINGE, 0))) { best = d; this.owner[k] = i; }
      });
    });
    this.enter('lent');
    arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
    actors.forEach((a, i) => {
      a.vx = a.vz = a.stun = 0;
      this.bodies[i].dash = this.bodies[i].want = 0;
      if (this.where[i] !== 'talpon' || this.owner.includes(i)) return;
      // Aki csak belógott valaki más ablakába, azt a keret oldalra tolja: az ablakban mindig csak a gazdája látszik.
      for (const o of all) if (within(o, a.x, a.z - HINGE, -0.5)) a.x = o.x + (Math.abs(o.x) > 5 ? -Math.sign(o.x) : a.x >= o.x ? 1 : -1) * (W / 2 + 0.9);
      a.x = clamp(a.x, -SIDE, SIDE);
      this.where[i] = 'lapos';
      this.stuck[i] = a.z - HINGE;
      arena.emit({ type: 'out', slot: i, cue: 'puff' });
    });
  }

  /** Saját mozgás: a kar iránya szinte azonnal sebesség, elengedve hamar megáll. */
  private walk(dt: number): void {
    const { arena } = this;
    arena.actors.forEach((a, i) => {
      if (this.where[i] !== 'talpon') return;
      const b = this.bodies[i];
      a.y = 0; a.grounded = true;
      if (!this.free) { a.vx = a.vz = 0; return; }
      if (a.stun > 0) { const keep = Math.exp(-DASH.drag * dt); a.vx *= keep; a.vz *= keep; } // Repül, amerre lökték.
      else if (b.dash > 0) { b.dash -= dt; a.vx = b.dx * DASH.speed; a.vz = b.dz * DASH.speed; }
      else {
        const wish = arena.stick(i), moving = Math.hypot(wish.x, wish.z) > 0.08;
        let x = moving ? wish.x * SPEED : 0, z = moving ? wish.z * SPEED : 0;
        // Aki csak nekifeszül egy másiknak, alig tolja: kilökni a lökéssel lehet.
        arena.actors.forEach((o, j) => {
          if (j === i || this.where[j] !== 'talpon') return;
          const nx = o.x - a.x, nz = o.z - a.z, d = Math.hypot(nx, nz) || 1, into = (x * nx + z * nz) / d;
          if (d < RADIUS * 2 * a.mods.size + 0.05 && into > 0) { x -= nx / d * into * (1 - PUSH); z -= nz / d * into * (1 - PUSH); }
        });
        const k = 1 - Math.exp(-(moving ? START : STOP) * dt);
        a.vx += (x - a.vx) * k;
        a.vz += (z - a.vz) * k;
        if (moving) a.angle = Math.atan2(wish.x, wish.z);
        else a.angle *= Math.exp(-6 * dt); // Állva visszafordul a kamera felé, hogy látszódjon az arca.
      }
      a.x += a.vx * dt;
      a.z += a.vz * dt;
    });
  }

  /** Szilárd testek. A nekilendülő testet a másik állítja meg, az pedig repül. */
  private squeeze(): void {
    const { actors } = this.arena;
    if (!this.free) return;
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      if (this.where[i] !== 'talpon' || this.where[j] !== 'talpon') continue;
      const a = actors[i], b = actors[j];
      let nx = b.x - a.x, nz = b.z - a.z;
      const d = Math.hypot(nx, nz), deep = RADIUS * 2 * a.mods.size - d;
      if (deep <= -0.12) continue;
      if (d < 0.01) { nx = i % 2 ? 1 : -1; nz = 0; } else { nx /= d; nz /= d; }
      const p = this.bodies[i], q = this.bodies[j], hitsB = p.dash > 0 && p.dx * nx + p.dz * nz > 0.35, hitsA = q.dash > 0 && q.dx * nx + q.dz * nz < -0.35;
      if (hitsA && hitsB) { this.knock(i, j, -nx, -nz, DASH.clash, DASH.clashStun); this.knock(j, i, nx, nz, DASH.clash, DASH.clashStun); }
      else if (hitsB) this.hit(j, i, p, nx, nz);
      else if (hitsA) this.hit(i, j, q, -nx, -nz);
      if (deep <= 0) continue;
      a.x -= nx * deep / 2; a.z -= nz * deep / 2;
      b.x += nx * deep / 2; b.z += nz * deep / 2;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      a.vx -= nx * closing / 2; a.vz -= nz * closing / 2;
      b.vx += nx * closing / 2; b.vz += nz * closing / 2;
    }
  }
  /** Az áldozat inkább a lökés irányába repül, mint oldalra, a támadó pedig a helyére csúszik. */
  private hit(on: number, by: number, b: Body, nx: number, nz: number): void {
    const a = this.arena.actors[by], x = b.dx * 1.5 + nx, z = b.dz * 1.5 + nz, n = Math.hypot(x, z) || 1;
    b.dash = 0;
    if (this.bodies[on].guard > 0) { a.vx = -b.dx * 4; a.vz = -b.dz * 4; return; }
    a.vx = b.dx * 7; a.vz = b.dz * 7;
    this.knock(on, by, x / n, z / n, DASH.knock, DASH.stun);
  }
  private knock(on: number, by: number, x: number, z: number, speed: number, stun: number): void {
    const a = this.arena.actors[on], b = this.bodies[on];
    if (b.guard > 0) return;
    b.dash = 0; b.guard = stun + DASH.guard;
    a.stun = stun; a.vx = x * speed; a.vz = z * speed;
    a.angle = Math.atan2(-x, -z);
    this.arena.emit({ type: 'hit', slot: on, by });
  }

  private settle(dt: number): void {
    const { actors } = this.arena, angle = this.fall * Math.PI / 2;
    actors.forEach((a, i) => {
      if (this.where[i] === 'talpon') {
        const x = clamp(a.x, -SIDE, SIDE), z = clamp(a.z, HINGE + NEAR, HINGE + FAR);
        // A lap szélén visszapattan, akit kilöktek, így senki sem szorul a sarokba.
        if (x !== a.x) { a.x = x; a.vx *= a.stun > 0 ? -0.6 : 0; }
        if (z !== a.z) { a.z = z; a.vz *= a.stun > 0 ? -0.6 : 0; }
        if (this.phase !== 'lent') return;
        const k = this.owner.indexOf(i), o = spots(this.lap, this.flip)[k], ease = 1 - Math.exp(-14 * dt);
        if (!o) return;
        a.x += (clamp(a.x, o.x - 0.35, o.x + 0.35) - a.x) * ease; // A keret beljebb tolja azt, aki a szélén állt.
        a.z += (HINGE + clamp(a.z - HINGE, o.h - TALL / 2 + 0.9, o.h + TALL / 2 - 0.9) - a.z) * ease;
      } else if (this.where[i] === 'lapos') {
        // A fedéllel együtt emelkedik, aztán lecsúszik róla.
        const slid = this.phase === 'fel' ? clamp01((this.t - TIMING.slide) / 0.5) ** 2 : 0, h = this.stuck[i] * (1 - slid) + 1.1 * slid;
        Object.assign(a, { y: h * Math.cos(angle), z: HINGE + h * Math.sin(angle), vx: 0, vz: 0, angle: 0, grounded: true });
      }
    });
  }
}
const r = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
