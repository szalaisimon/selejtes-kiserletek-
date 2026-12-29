import { playerScale } from '../../shared/modes.ts';
import type { Arena, Rules } from '../rules.ts';
import { clamp01, hiba, lassu, smooth } from '../kozos.ts';
import { choose, dropAim, FRONT, HIT, preyAim, SPEED, TEMPERS, TURN, wrap, type Course, type Temper } from './bot.ts';
import { Trail } from './nyom.ts';
import { ALAKOK, ARANY, ARANY_NO, ARANY_PONT, ESO, CROWN, dropKind, dropX, dropZ, FINALE, FLIGHT, FREE, HALF_X, HALF_Z, MAX_DROPS, pack, rim, SECONDS, type CsikState, type Mark } from './state.ts';

export const TIMING = { be: 0.5, dead: 2, guard: 1.4 };
/** Kezdő hossz, és ennyivel nő egy csepptől. */
export const BASE = 3, GROW = 0.8;
/** Turbótrutyi: ennyiszer gyorsabb, és ennyiszer akkorát nő. */
export const TURBO = { speed: 1.22, grow: 2 };
/** Pont egy cseppért és azért, aki a csíkodnak vagy neked jön. */
export const DROP_POINTS = 1, KILL_POINTS = 10, KING_POINTS = 20;
/** Ennyi ideig kell benne lennie a csíkban, hogy számítson: a hálózat késése ne öljön. */
const GRACE = 0.05;
/** Ilyen messziről magához húzza a cseppet, illetve ennyire közel ütköznek össze ketten. */
const EAT = 1.15, BUMP = 1.1;
/** Az asztal ennyire a peremtől szórja a cseppjeit: aki csak a szélén csúszik körbe, éhen marad. */
export const INSET = 1.5;

interface Slider extends Record<'x' | 'z' | 'angle', number> {
  /** Merre fordul éppen: teljes hátraarcnál ne remegjen a két irány között. */
  side: number;
  /** Mióta van benne valaki csíkjában, és kiében. */
  stuck: number; by: number;
  /** Mióta tart a mostani jele. */
  since: number;
  temper: Temper; next: number; plan: number; planAt: number;
}

/** Kígyós játék trutyival: mindenki csíkot húz maga után, a csepptől nő, és aki a másikéba csúszik, az meghal. */
export class Csik implements Rules<CsikState>, Course {
  private phase: CsikState['phase'] = 'be';
  t = 0;
  readonly marks: Mark[];
  readonly s: Slider[];
  readonly trails: Trail[];
  readonly drops: number[] = Array(MAX_DROPS).fill(0);
  private nextDrop = 0;
  /** Az alakok sorrendje, hányadiknál tart, és ami még hátravan a mostaniból. */
  private readonly alakok: number[];
  private eso = 0;
  private hull: { x: number; z: number; mi: number }[] = [];
  private esik = 0;
  /** A pontok, amiket ez a kör osztott: ebből látszik, kié a korona, és mennyi ömölhet ki valakiből. */
  private readonly points: number[];
  private lastKing = -1;
  private edge = { d: 0, x: 0, z: 0 };

  constructor(private readonly arena: Arena) {
    const { rng, actors } = arena, first = rng.int(0, 2);
    this.alakok = rng.shuffle(ALAKOK.map((_, i) => i));
    this.marks = actors.map(() => 'ures');
    this.points = actors.map(() => 0);
    this.trails = actors.map(() => new Trail());
    this.s = actors.map((_, i) => ({ x: 0, z: 30, angle: 0, side: 0, stuck: 0, by: -1, since: 0, temper: TEMPERS[(first + i) % 3], next: 0, plan: 0, planAt: Infinity }));
    this.s.forEach((s, i) => { const h = hiba(arena, i), l = lassu(arena, i), t = s.temper; s.temper = { ...t, look: t.look * l, delay: t.delay * l, slip: t.slip * h, daze: t.daze * h ** 2, reach: t.reach / Math.sqrt(l) }; });
    this.lineUp();
    for (let i = 0; i < 22; i++) this.sprinkle();
  }

  get done(): boolean { return this.t >= SECONDS; }
  get tension(): number { return this.t < SECONDS - FINALE ? 0.25 + 0.35 * this.t / (SECONDS - FINALE) : 0.85; }
  /** Az utolsó húsz másodpercben fokozatosan felgyorsul. */
  speed(): number { return SPEED * (this.arena.mutans ? TURBO.speed : 1) * (1 + 0.24 * smooth((this.t - SECONDS + FINALE) / 6)); }
  /** Holtversenynél nincs korona. */
  get king(): number {
    if (this.t < CROWN) return -1;
    let best = -1, most = 0;
    this.points.forEach((p, i) => { if (this.marks[i] === 'ures') return; if (p > most) { most = p; best = i; } else if (p === most) best = -1; });
    return best;
  }
  private score(i: number, n: number): void { this.points[i] += n; this.arena.score(i, n); }
  deadly(i: number): boolean { return this.marks[i] === 'megy' || (this.marks[i] === 'ved' && this.s[i].since > FLIGHT); }
  /** Új gazdája is lehet a helynek: az nulla pontról indul. */
  spawn(slot: number): { x: number; z: number; angle: number } { this.points[slot] = 0; return this.s[slot]; }

  bot(slot: number): void {
    const s = this.s[slot], { rng } = this.arena;
    if (this.phase !== 'megy' || !this.deadly(slot)) return;
    if (this.t >= s.planAt) { this.arena.steer(slot, Math.sin(s.plan), Math.cos(s.plan)); s.planAt = Infinity; }
    if (this.t < s.next || s.planAt < Infinity) return;
    s.next = this.t + s.temper.look * rng.range(0.7, 1.4);
    if (rng.chance(s.temper.daze)) { s.next += rng.range(0.3, 0.8); return; }
    const goal = (rng.chance(s.temper.hunt) ? preyAim(this, slot) : null) ?? (rng.chance(0.25) ? s.angle : dropAim(this, slot)); // Néha csak sodródik.
    s.plan = choose(this, slot, goal, s.temper) + rng.range(-1, 1) * s.temper.slip;
    s.planAt = this.t + s.temper.delay;
  }

  step(dt: number): void {
    this.t += dt;
    this.marks.forEach((m, i) => {
      if (m !== 'ures' && !this.arena.playing(i)) { this.marks[i] = 'ures'; this.points[i] = 0; this.trails[i].clear(0, 30, 0); }
      else if (m === 'ures' && this.arena.playing(i)) { if (this.phase === 'be') this.lineUp(); else this.back(i); }
    });
    if (this.phase === 'be') { if (this.t >= TIMING.be) { this.phase = 'megy'; this.arena.emit({ type: 'cue', slot: -1, cue: 'hopp' }); } }
    else {
      const speed = this.speed();
      this.s.forEach((s, i) => {
        s.since += dt;
        if (this.marks[i] === 'kint') { if (s.since >= TIMING.dead) this.back(i); return; }
        if (this.marks[i] === 'ures') return;
        this.turn(i, dt);
        if (!this.deadly(i)) return; // Még a levegőben van, de az irányát már választhatja.
        this.move(i, speed, dt);
      });
      this.eat();
      // Minden csík már az új helyén van, amikor a védettség lejár.
      this.s.forEach((s, i) => {
        if (this.marks[i] === 'ved' && s.since > FLIGHT + TIMING.guard && (this.inTrail(i) < 0 || s.since > FLIGHT + TIMING.guard + 1.5)) this.marks[i] = 'megy';
      });
      this.collide(dt);
      // Gong, amikor a korona új fejre kerül.
      const { king } = this;
      if (king >= 0 && king !== this.lastKing) { this.lastKing = king; this.arena.emit({ type: 'cue', slot: king, cue: 'ding' }); }
      this.rajzol(dt);
      this.nextDrop -= dt;
      if (this.nextDrop <= 0) {
        let free = 0;
        for (const n of this.drops) if (n >= (FREE + 1) * 1e6) free++;
        if (free < (this.t > SECONDS - FINALE ? 32 : 22)) this.sprinkle();
        this.nextDrop = 0.12;
      }
    }
    this.arena.actors.forEach((a, i) => {
      const s = this.s[i], x = a.x, z = a.z;
      a.x = s.x; a.z = s.z; a.angle = s.angle;
      a.y = this.marks[i] === 'ved' ? 9 * (1 - clamp01(s.since / FLIGHT) ** 2) : 0;
      a.grounded = a.y === 0;
      a.vx = dt ? (a.x - x) / dt : 0; a.vz = dt ? (a.z - z) / dt : 0;
    });
  }

  state(): CsikState {
    return { kind: 'csik', phase: this.phase, t: Math.round(this.t * 100) / 100, marks: this.marks, len: this.trails.map((t) => Math.round(t.length * 10) / 10), king: this.king, drops: this.drops };
  }

  /** Körben állnak, mindenki kifelé, körhintaként indul: senki előtt nincs senki. */
  private lineUp(): void {
    const { rng, actors, playing } = this.arena, turn = rng.chance(0.5) ? 1 : -1;
    actors.forEach((_, i) => { if (!playing(i)) { this.marks[i] = 'ures'; this.trails[i].clear(0, 30, 0); } });
    const order = rng.shuffle(actors.map((_, i) => i).filter(playing)), n = order.length;
    order.forEach((slot, k) => {
      const s = this.s[slot], a = (n % 2 || n === 2 ? Math.PI / 2 : Math.PI / n) + k / n * Math.PI * 2;
      s.x = Math.cos(a) * 9; s.z = Math.sin(a) * 4.6;
      s.angle = Math.atan2(-Math.sin(a) * 9 * turn, Math.cos(a) * 4.6 * turn);
      s.since = s.stuck = s.side = 0;
      s.next = rng.range(0.6, 1); s.planAt = Infinity;
      this.marks[slot] = 'megy';
      this.trails[slot].clear(s.x, s.z, BASE);
    });
  }

  /** Visszapottyan oda, ahol a legnagyobb a hely körülötte. */
  private back(i: number): void {
    const { rng } = this.arena, s = this.s[i];
    let most = -Infinity;
    for (let n = 0; n < 16; n++) {
      const x = rng.range(-1, 1) * (HALF_X - 2), z = rng.range(-1, 1) * (HALF_Z - 1.5);
      let room = 9;
      for (let j = 0; j < this.s.length; j++) {
        if (j === i || !this.deadly(j)) continue;
        const o = this.s[j], t = this.trails[j];
        // Ahol most van, és ahová a visszaérkezésig jut.
        for (const on of [0, 3, 6]) room = Math.min(room, Math.hypot(o.x + Math.sin(o.angle) * on - x, o.z + Math.cos(o.angle) * on - z));
        for (let k = 0; k < t.wet(); k += 3) room = Math.min(room, Math.hypot(t.px(k) - x, t.pz(k) - z));
      }
      if (room > most) { most = room; s.x = x; s.z = z; }
    }
    s.angle = Math.atan2(-s.x, -s.z);
    s.since = s.stuck = s.side = 0;
    s.next = this.t + FLIGHT; s.planAt = Infinity;
    if (this.arena.isBot(i)) this.arena.steer(i, 0, 0);
    this.marks[i] = 'ved';
    this.trails[i].clear(s.x, s.z, BASE);
  }

  private turn(i: number, dt: number): void {
    const s = this.s[i], stick = this.arena.stick(i), held = Math.hypot(stick.x, stick.z) > 0.25, e = this.edge;
    let want = held ? Math.atan2(stick.x, stick.z) : s.angle, rate = TURN * dt;
    rim(s.x, s.z, e);
    if (e.d > -0.05) {
      // A peremen nem áll meg, végigcsúszik rajta: abba az irányba, amerre a kar húzza, vagy amerre eddig ment.
      const wx = Math.sin(want), wz = Math.cos(want), out = wx * e.x + wz * e.z;
      if (out > 0) {
        const along = wx * -e.z + wz * e.x, now = Math.sin(s.angle) * -e.z + Math.cos(s.angle) * e.x, way = Math.sign((Math.abs(along) > 0.2 ? along : now) || 1);
        want = Math.atan2(-e.z * way, e.x * way);
        rate *= 1.6;
      }
    }
    const d = wrap(want - s.angle);
    if (Math.abs(d) <= rate) { s.angle = wrap(want); s.side = 0; return; }
    if (Math.abs(d) < 2.4 || !s.side) s.side = Math.sign(d);
    s.angle = wrap(s.angle + s.side * rate);
  }

  private move(i: number, speed: number, dt: number): void {
    const s = this.s[i], t = this.trails[i], e = this.edge;
    s.x += Math.sin(s.angle) * speed * dt;
    s.z += Math.cos(s.angle) * speed * dt;
    rim(s.x, s.z, e);
    if (e.d > 0) { s.x -= e.x * e.d; s.z -= e.z * e.d; }
    // Aki nem eszik, annak lassan visszaszárad.
    t.want = Math.max(BASE, t.want - (t.want - BASE) * 0.015 * dt);
    t.move(s.x, s.z);
  }

  /** Az egyszerre elért csepp a közelebbié. Pontos egyezésnél a magból sorsolunk. */
  private eat(): void {
    for (let k = 0; k < this.drops.length; k++) {
      const n = this.drops[k];
      if (!n) continue;
      const x = dropX(n), z = dropZ(n);
      let i = -1, tav = EAT * EAT, azonos = 0;
      for (let j = 0; j < this.s.length; j++) {
        if (!this.deadly(j)) continue;
        const s = this.s[j], d = (x - s.x) ** 2 + (z - s.z) ** 2;
        if (d > EAT * EAT) continue;
        if (i < 0 || d < tav - 1e-9) { i = j; tav = d; azonos = 1; }
        else if (Math.abs(d - tav) < 1e-9 && this.arena.rng.chance(1 / ++azonos)) i = j;
      }
      if (i < 0) continue;
      this.drops[k] = 0;
      const arany = dropKind(n) === ARANY;
      this.trails[i].want += GROW * (this.arena.mutans ? TURBO.grow : 1) * (arany ? ARANY_NO : 1);
      this.score(i, arany ? ARANY_PONT : DROP_POINTS);
      this.arena.emit(arany ? { type: 'score', slot: i, points: ARANY_PONT, cue: 'ding' } : { type: 'cue', slot: i, cue: 'pukk' });
    }
  }

  /** Kinek a csíkjában van az orra? -1, ha senkiében. */
  private inTrail(i: number): number {
    const s = this.s[i], x = s.x + Math.sin(s.angle) * FRONT, z = s.z + Math.cos(s.angle) * FRONT;
    for (let j = 0; j < this.s.length; j++) if (j !== i && this.deadly(j) && this.trails[j].touches(x, z, HIT)) return j;
    return -1;
  }

  private collide(dt: number): void {
    const { s, marks } = this, dead: [number, number][] = [];
    for (let i = 0; i < s.length; i++) {
      if (marks[i] !== 'megy') continue;
      const by = this.inTrail(i);
      s[i].stuck = by < 0 ? 0 : s[i].stuck + dt;
      if (by >= 0) s[i].by = by;
      if (s[i].stuck >= GRACE) dead.push([i, s[i].by]);
    }
    const bump = BUMP * playerScale('csik', s.filter((_,i) => this.arena.playing(i)).length);
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      const a = s[i], b = s[j], x = b.x - a.x, z = b.z - a.z, d = Math.hypot(x, z);
      if (marks[i] !== 'megy' || marks[j] !== 'megy' || d > bump) continue;
      // Az hal meg, aki nekimegy a másiknak. Szemből mindkettő.
      const hitsB = Math.sin(a.angle) * x + Math.cos(a.angle) * z > 0.5 * d, hitsA = Math.sin(b.angle) * x + Math.cos(b.angle) * z < -0.5 * d;
      if (hitsB) dead.push([i, hitsA ? -1 : j]);
      if (hitsA) dead.push([j, hitsB ? -1 : i]);
      // Egymás mellett csúsznak: csak eltolják egymást.
      if (!hitsA && !hitsB && d > 0) { const push = (bump - d) * Math.min(1, 8 * dt) / d; a.x -= x * push; a.z -= z * push; b.x += x * push; b.z += z * push; }
    }
    // Ugyanabban a pillanatban legfeljebb egy korona lehetett a képen.
    if (!dead.length) return;
    const king = this.king;
    for (const [i, by] of dead) if (marks[i] === 'megy') this.die(i, by, king);
  }

  private die(i: number, by: number, king: number): void {
    const s = this.s[i], t = this.trails[i], { rng } = this.arena, worth = i === king ? KING_POINTS : KILL_POINTS;
    let spilt = 0;
    this.marks[i] = 'kint';
    s.since = 0;
    // A csíkja cseppekre esik szét, és minden csepp egy pontja volt: aki felszedi, azé. Hosszú csíkkal ezért nagy a tét.
    const n = Math.min(14, Math.max(3, Math.round(t.length / 1.2)));
    for (let k = 0; k < n; k++) {
      const p = Math.min(t.count - 1, Math.round((k + 0.5) / n * t.length / 0.25)), at = this.drops.indexOf(0);
      if (at >= 0 && p >= 0) { spilt++; this.drop(at, t.px(p) + rng.range(-0.3, 0.3), t.pz(p) + rng.range(-0.3, 0.3), i); }
    }
    this.score(i, -Math.min(this.points[i], spilt * DROP_POINTS));
    this.arena.emit(by >= 0 ? { type: 'hit', slot: i, by } : { type: 'hit', slot: i });
    this.arena.emit({ type: 'out', slot: i });
    if (by >= 0) { this.score(by, worth); this.arena.emit({ type: 'score', slot: by, points: worth, cue: 'pont' }); }
  }

  /** Új csepp oda, ahol a legritkábban vannak, de nem senki orra elé. */
  private sprinkle(): void {
    const at = this.drops.indexOf(0), { rng } = this.arena;
    if (at < 0) return;
    let most = -Infinity, bx = 0, bz = 0;
    for (let n = 0; n < 7; n++) {
      const x = rng.range(-1, 1) * (HALF_X - INSET), z = rng.range(-1, 1) * (HALF_Z - INSET);
      let room = 99;
      for (const o of this.drops) if (o) room = Math.min(room, Math.hypot(dropX(o) - x, dropZ(o) - z));
      for (const o of this.s) room = Math.min(room, Math.hypot(o.x - x, o.z - z));
      if (room > most) { most = room; bx = x; bz = z; }
    }
    this.drop(at, bx, bz, FREE);
  }
  /** Cseppeső: cseppenként kirajzol egy alakot, a közepére aranycsepp kerül. Ha betelt a tálca, ami nem fér, kimarad. */
  private rajzol(dt: number): void {
    const { rng } = this.arena;
    const kes = this.t - ESO.elso - this.eso * ESO.minden;
    if (kes > 1) this.eso++;
    else if (kes >= 0 && this.t < SECONDS - 4) {
      const { pont } = ALAKOK[this.alakok[this.eso++ % ALAKOK.length]], x = rng.range(-1, 1) * (HALF_X - 6.2), z = rng.range(-1, 1) * (HALF_Z - 5.3);
      this.hull = [...pont.map(([a, b]) => ({ x: x + a * ESO.mag, z: z + b * ESO.mag, mi: FREE })), { x, z, mi: ARANY }];
      this.arena.emit({ type: 'cue', slot: -1, cue: 'hopp' });
    }
    this.esik -= dt;
    if (!this.hull.length || this.esik > 0) return;
    this.esik = ESO.koz;
    const p = this.hull.shift()!, at = this.drops.indexOf(0);
    if (at >= 0) this.drop(at, Math.max(INSET - HALF_X, Math.min(HALF_X - INSET, p.x)), Math.max(INSET - HALF_Z, Math.min(HALF_Z - INSET, p.z)), p.mi);
  }
  private drop(at: number, x: number, z: number, kind: number): void {
    rim(x, z, this.edge);
    if (this.edge.d > 0) { x -= this.edge.x * this.edge.d; z -= this.edge.z * this.edge.d; }
    this.drops[at] = pack(x, z, kind);
  }
}
