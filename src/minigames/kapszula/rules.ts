import { hiba, lassu, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ESIK, MARAD, SAV, type Folt, type KapszulaState, type Point } from './state.ts';

export const HOSSZ = 45;
/** Ennyi mp-en belül kell jönnie a következő aranynak, hogy a sorozat nőjön, és legfeljebb ennyit ér. */
export const SOROZAT = 1.7, LEGTOBB = 3;
/** Ekkor bukkan elő az első, a második és a harmadik sodródó savfolt. */
export const FOLTOK = [3, 16, 30];
/** A lila minta: először ekkor jön, utána ilyen sűrűn, és ennyi ideig várja, hogy valaki elérje. */
export const LILA = { elso: 8, koz: 8.5, el: 5 };
/** Savban: ennyi ideig szédül, utána ennyi ideig védett. */
export const KABA = 0.8, VEDETT = 1.4;
const FALX = 3.7, FALZ = 3.05, FOG = 0.84, NO = 1.2;
const tav = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Mindenki a saját tálcáján gurul ugyanazon a pályán. Arany: pont, sorozatban több. Sav: mínusz. Lila: aki először éri el, savat fröccsent a többiekre. */
export class Kapszula implements Rules<KapszulaState> {
  private readonly centers: Point[];
  private readonly route: Point[] = [{ x: 0, z: 0 }];
  private readonly index: number[];
  private readonly react: number[];
  private readonly sav: (Folt & { vx: number; vz: number; kor: number })[] = [];
  private readonly froccs: (Point & { t: number } | null)[];
  private lila: (Point & { left: number }) | null = null;
  private kovLila = LILA.elso;
  private lilaNo = 0;
  /** Mikor vett fel aranyat utoljára, mennyit ér a sorozata, és hány pontja van. */
  private readonly utolso: number[];
  private readonly sor: number[];
  private readonly pont: number[];
  private readonly kaba: number[];
  private readonly ved: number[];
  /** Melyik lilánál tart a bot, és utánamegy-e. */
  private readonly akar: { no: number; igen: boolean }[];
  private time = 0;

  constructor(private readonly arena: Arena) {
    // A hat hely egyedi marad akkor is, ha a menet közben új telefon kapcsolódik be.
    const slots = arena.actors.map((_, i) => i).sort((a, b) => Number(arena.playing(b)) - Number(arena.playing(a)));
    this.centers = arena.actors.map((_, i) => {
      const n = slots.indexOf(i);
      return { x: (Math.floor(n / 2) - 1) * 9.5, z: n % 2 ? 4.1 : -4.1 };
    });
    this.index = arena.actors.map(() => 1);
    this.react = arena.actors.map(() => 0);
    this.froccs = arena.actors.map(() => null);
    this.utolso = arena.actors.map(() => -9);
    this.sor = arena.actors.map(() => 1);
    this.pont = arena.actors.map(() => 0);
    this.kaba = arena.actors.map(() => 0);
    this.ved = arena.actors.map(() => 0);
    this.akar = arena.actors.map(() => ({ no: 0, igen: false }));
    this.extend();
  }

  private hely(): Point { return { x: this.arena.rng.range(-3.3, 3.3), z: this.arena.rng.range(-2.7, 2.7) }; }
  /** Minden játékos ugyanazokat a koordinátákat kapja a saját tálcáján. */
  private extend() {
    const last = this.route[this.route.length - 1];
    let p: Point;
    do p = this.hely(); while (tav(last, p) < 2.8);
    this.route.push(p);
  }

  spawn(i: number) { if (this.pont) { this.pont[i] = 0; this.sor[i] = 1; } return { ...this.centers[i], angle: 0 }; }

  private target(i: number) {
    const d = this.route[this.index[i]], c = this.centers[i];
    return { x: c.x + d.x, z: c.z + d.z };
  }
  /** Ami most árt a helyen, a tálca közepéhez képest. */
  private veszely(i: number): Point[] {
    const f = this.froccs[i];
    return [...this.sav.filter((s) => s.r >= 1), ...(f && f.t >= ESIK ? [f] : [])];
  }

  bot(i: number, dt: number) {
    this.react[i] -= dt;
    if (this.react[i] > 0) return;
    const { rng } = this.arena, p = this.arena.actors[i], c = this.centers[i], me = { x: p.x - c.x, z: p.z - c.z };
    this.react[i] = rng.range(0.1, 0.28) * lassu(this.arena, i);
    if (this.akar[i].no !== this.lilaNo) this.akar[i] = { no: this.lilaNo, igen: rng.chance(szint(this.arena, i, 0.3, 0.6, 0.95)) };
    const cel = this.lila && this.akar[i].igen ? this.lila : this.route[this.index[i]];
    let x = cel.x - me.x - p.vx * 0.18, z = cel.z - me.z - p.vz * 0.18;
    const d = Math.hypot(x, z) || 1, near = Math.min(1, d);
    x = x / d * near; z = z / d * near;
    // Ha az útjába esik egy folt, a közelebbi oldalán kerüli meg. Ha már benne van a közelében, elhúzódik.
    const f = this.froccs[i], gond = szint(this.arena, i, 0.45, 0.85, 1), el = SAV + 0.75;
    for (const v of [...this.sav, ...(f ? [f] : [])]) {
      const dx = v.x - me.x, dz = v.z - me.z, t = Math.hypot(dx, dz) || 1, h = Math.hypot(x, z) || 1, elore = (dx * x + dz * z) / h;
      if (t < el) { x -= dx / t * 1.1 * gond; z -= dz / t * 1.1 * gond; }
      const mellett = (dx * z - dz * x) / h;
      if (elore <= 0 || elore > Math.min(d + 0.3, 2.6) || Math.abs(mellett) > el) continue;
      const side = mellett > 0 ? 1 : -1, k = gond * (1 - Math.abs(mellett) / el) * 1.5;
      const nx = z / h, nz = -x / h;
      x -= nx * side * k; z -= nz * side * k;
    }
    const e = 0.12 * hiba(this.arena, i);
    this.arena.steer(i, x + rng.range(-e, e), z + rng.range(-e, e));
  }

  step(dt: number) {
    if (this.done) return;
    this.time += dt;
    this.foltok(dt);
    const a = this.arena, elerte: number[] = [];
    a.actors.forEach((p, i) => {
      if (!a.playing(i)) return;
      const c = this.centers[i], target = this.target(i), v = this.kaba[i] > 0 ? { x: 0, z: 0 } : a.stick(i);
      this.kaba[i] = Math.max(0, this.kaba[i] - dt);
      this.ved[i] = Math.max(0, this.ved[i] - dt);
      for (const axis of ['x', 'z'] as const) {
        const speed = axis === 'x' ? 'vx' : 'vz', limit = axis === 'x' ? FALX : FALZ;
        p[speed] += (v[axis] * 7.8 - p[speed]) * (1 - Math.exp(-(this.kaba[i] ? 1.8 : 4.6) * dt));
        p[axis] += p[speed] * dt;
        const d = p[axis] - c[axis];
        if (Math.abs(d) > limit) {
          p[axis] = c[axis] + Math.sign(d) * limit;
          p[speed] *= -0.5;
        }
      }
      if (Math.hypot(p.vx, p.vz) > 0.1) p.angle = Math.atan2(p.vx, p.vz);
      if (this.time - this.utolso[i] > SOROZAT) this.sor[i] = 1;
      const me = { x: p.x - c.x, z: p.z - c.z };
      if (tav(target, p) <= FOG) {
        if (++this.index[i] >= this.route.length) this.extend();
        const points = this.sor[i];
        this.sor[i] = Math.min(LEGTOBB, points + 1);
        this.utolso[i] = this.time;
        this.ad(i, points);
      }
      if (this.lila && tav(this.lila, me) <= FOG) elerte.push(i);
      const bele = this.ved[i] ? undefined : this.veszely(i).find((s) => tav(s, me) < SAV + 0.32);
      if (bele) this.megmar(i, bele, me);
    });
    // Ha ketten ugyanakkor érik el a lilát, sorsolás dönt.
    if (elerte.length) this.froccsent(a.rng.pick(elerte));
  }

  private ad(i: number, points: number): void {
    this.pont[i] += points;
    this.arena.score(i, points);
    this.arena.emit({ type: 'score', slot: i, points, cue: points === LEGTOBB ? 'ding' : 'pont' });
  }
  /** Sav: kilöki magából, elszédül, megszakad a sorozata, és elvisz egy pontot, ha van. */
  private megmar(i: number, s: Point, me: Point): void {
    const p = this.arena.actors[i], d = tav(s, me) || 1;
    p.vx = (me.x - s.x) / d * 6.5; p.vz = (me.z - s.z) / d * 6.5;
    this.kaba[i] = KABA; this.ved[i] = KABA + VEDETT; this.sor[i] = 1; this.utolso[i] = -9;
    if (this.pont[i] > 0) { this.pont[i]--; this.arena.score(i, -1); }
    this.arena.emit({ type: 'hit', slot: i, cue: 'loccs' });
  }
  private foltok(dt: number): void {
    const { rng } = this.arena;
    if (this.sav.length < FOLTOK.length && this.time >= FOLTOK[this.sav.length]) {
      const a = rng.range(0, Math.PI * 2), v = 1 + 0.35 * this.sav.length;
      this.sav.push({ ...this.hely(), r: 0, kor: 0, vx: Math.cos(a) * v, vz: Math.sin(a) * v });
    }
    for (const s of this.sav) {
      s.kor += dt; s.r = Math.min(1, s.kor / NO);
      if (s.r < 1) continue; // Amíg nő, egy helyben figyelmeztet.
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (Math.abs(s.x) > FALX - 0.1) { s.x = Math.sign(s.x) * (FALX - 0.1); s.vx *= -1; }
      if (Math.abs(s.z) > FALZ - 0.1) { s.z = Math.sign(s.z) * (FALZ - 0.1); s.vz *= -1; }
    }
    this.froccs.forEach((f, i) => { if (f && (f.t += dt) > MARAD) this.froccs[i] = null; });
    if (this.lila) { if ((this.lila.left -= dt) <= 0) this.lila = null; }
    else if (this.time >= this.kovLila && this.time < HOSSZ - 3) {
      this.kovLila += LILA.koz;
      this.lila = { ...this.hely(), left: LILA.el };
      this.lilaNo++;
      this.arena.emit({ type: 'cue', slot: -1, cue: 'csipp' });
    }
  }
  /** Mindenki más tálcájára savat loccsant: oda, ahol nem áll, és nem is a következő aranyára. */
  private froccsent(by: number): void {
    this.lila = null;
    this.ad(by, 1);
    this.arena.emit({ type: 'throw', slot: by, cue: 'suhan' });
    this.arena.actors.forEach((p, i) => {
      if (i === by || !this.arena.playing(i)) return;
      const c = this.centers[i], me = { x: p.x - c.x, z: p.z - c.z }, cel = this.route[this.index[i]];
      let best = this.hely(), most = -1;
      for (let n = 0; n < 8; n++) { const h = this.hely(), room = Math.min(tav(h, me) - 1.6, tav(h, cel) - SAV - 0.9, 0.5); if (room > most) { most = room; best = h; } }
      this.froccs[i] = { ...best, t: 0 };
    });
  }

  get done() { return this.time >= HOSSZ; }
  state(): KapszulaState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      kind: 'kapszula', centers: this.centers, targets: this.centers.map((_, i) => this.target(i)),
      sav: this.sav.map((s) => ({ x: r(s.x), z: r(s.z), r: r(s.r) })), froccs: this.froccs.map((f) => f && { x: r(f.x), z: r(f.z), t: r(f.t) }),
      lila: this.lila && { x: r(this.lila.x), z: r(this.lila.z), left: r(this.lila.left) }, sor: this.sor, kaba: this.kaba.map((k) => k > 0),
    };
  }
}
