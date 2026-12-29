import { hiba, lassu, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ESIK, FALX, FALZ, KOZX, KOZZ, MARAD, SAV, type Folt, type KapszulaState, type Point } from './state.ts';

export const HOSSZ = 45;
/** Ennyi mp-en belül kell jönnie a következő aranynak, hogy a sorozat nőjön, és legfeljebb ennyit ér. */
export const SOROZAT = 1.7, LEGTOBB = 3;
/** Ekkor bukkan elő először a két sodródó savfolt. Mindegyik ennyi ideig marad, felszárad, és rövid szünet után máshol nő újra. */
export const FOLTOK = [3, 14];
export const FOLT = { no: 1.2, el: 7, fogy: 0.6, szunet: 1.2 };
/** A lila minta: először ekkor jön, utána ilyen sűrűn, és ennyi ideig várja, hogy valaki elérje. */
export const LILA = { elso: 8, koz: 8.5, el: 5 };
/** Lila láz: jóval sűrűbben jönnek. */
export const LAZ: typeof LILA = { elso: 2.5, koz: 3.4, el: 3 };
/** Savban: ennyi ideig szédül, utána ennyi ideig védett. */
export const KABA = 0.8, VEDETT = 1.4;
const FOG = 0.84;
/** Ennyire kell megközelíteni egy folt közepét, hogy megmarjon. */
export const MAR = SAV + 0.32;
/**
 * Ekkora rés marad mindig a savak és a fal, illetve a két sodródó folt közt. Így a szabad hely sosem szakad ketté: a fal mentén körbe lehet menni,
 * és mivel a két folt nem ér össze, a fröccsenéssel együtt sem zárhatnak körbe semmit.
 */
export const RES = 0.45;
const SZELX = FALX - MAR - RES, SZELZ = FALZ - MAR - RES, TAVOL = 2 * MAR + RES;
const arto = (s: Folt) => s.r >= 1 && !s.fogy;
const tav = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Mindenki a saját tálcáján gurul ugyanazon a pályán. Arany: pont, sorozatban több. Sav: mínusz. Lila: aki először éri el, savat fröccsent a többiekre. */
export class Kapszula implements Rules<KapszulaState> {
  private readonly centers: Point[];
  private readonly route: Point[] = [{ x: 0, z: 0 }];
  /** Szórt szakasz jön-e, és a még hátralévő alakzatok. */
  private szort = false;
  private formak: number[] = [];
  private readonly index: number[];
  private readonly react: number[];
  private readonly sav: (Folt & { vx: number; vz: number; kor: number; n: number })[] = [];
  private readonly froccs: (Point & { t: number } | null)[];
  private lila: (Point & { left: number }) | null = null;
  private kovLila: number;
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
      return { x: (Math.floor(n / 2) - 1) * KOZX, z: (n % 2 ? 0.5 : -0.5) * KOZZ };
    });
    this.index = arena.actors.map(() => 1);
    this.react = arena.actors.map(() => 0);
    this.froccs = arena.actors.map(() => null);
    this.utolso = arena.actors.map(() => -9);
    this.sor = arena.actors.map(() => 1);
    this.pont = arena.actors.map(() => 0);
    this.kaba = arena.actors.map(() => 0);
    this.ved = arena.actors.map(() => 0);
    this.kovLila = this.lilak.elso;
    this.akar = arena.actors.map(() => ({ no: 0, igen: false }));
    this.extend();
  }

  private get lilak() { return this.arena.mutans ? LAZ : LILA; }
  private hely(): Point { return { x: this.arena.rng.range(-FALX + 0.4, FALX - 0.4), z: this.arena.rng.range(-FALZ + 0.35, FALZ - 0.35) }; }
  /** Hely egy új foltnak: a másiktól biztosan elég messze, és ha lehet, nem a játékosokon és nem a következő aranyukon. A sarkok közt mindig van szabad. */
  private foltHely(ne: readonly Point[]): Point {
    const { rng } = this.arena;
    let best: Point = { x: 0, z: 0 }, most = -Infinity;
    for (let n = 0; n < 40; n++) {
      const h = n < 4 ? { x: n % 2 ? SZELX : -SZELX, z: n < 2 ? SZELZ : -SZELZ } : { x: rng.range(-SZELX, SZELX), z: rng.range(-SZELZ, SZELZ) };
      const baj = Math.min(0, ...this.sav.map((f) => tav(h, f) - TAVOL)), room = baj * 100 + Math.min(1.2, ...ne.map((p) => tav(h, p) - MAR));
      if (room > most) { most = room; best = h; }
    }
    return best;
  }
  /** Minden játékos ugyanazokat a koordinátákat kapja a saját tálcáján. */
  private extend() {
    const { rng } = this.arena, last = this.route[this.route.length - 1];
    // Szórás és alakzat felváltva: kör, cikcakk, lánc vagy a négy sarok. Mindenhol legalább 1,6 a távolság, így egyszerre csak egyet lehet elérni.
    if (this.route.length < 4 || this.szort) {
      this.szort = false;
      for (let n = 0, p = last; n < 3; n++) { const elozo = p; do p = this.hely(); while (tav(elozo, p) < 2.8); this.route.push(p); }
      return;
    }
    this.szort = true;
    if (!this.formak.length) this.formak = rng.shuffle([0, 1, 2, 3]);
    const forma = this.formak.pop()!, sx = last.x > 0 ? 1 : -1, sz = last.z > 0 ? 1 : -1, dir = rng.chance(0.5) ? 1 : -1, uj: Point[] = [];
    if (forma === 0) { const a = Math.atan2(last.z, last.x); for (let n = 1; n <= 6; n++) uj.push({ x: 3.3 * Math.cos(a + dir * n * Math.PI / 3), z: 2.7 * Math.sin(a + dir * n * Math.PI / 3) }); }
    if (forma === 1) for (let n = 0; n < 6; n++) uj.push({ x: -sx * (3.4 - n * 1.36), z: (n % 2 ? sz : -sz) * 2.3 });
    if (forma === 2) for (let n = 0; n < 5; n++) uj.push({ x: -sx * (3.5 - n * 1.65), z: -sz * (1.4 + 1.1 * Math.sin(n * 1.3)) });
    if (forma === 3) for (const [x, z] of [[-1, 1], [-1, -1], [1, -1], [1, 1]]) uj.push({ x: x * sx * 3.6, z: z * sz * 2.9 });
    this.route.push(...uj.filter((p, n) => n || tav(p, last) >= 1.6));
  }

  spawn(i: number) { if (this.pont) { this.pont[i] = 0; this.sor[i] = 1; } return { ...this.centers[i], angle: 0 }; }

  private target(i: number) {
    const d = this.route[this.index[i]], c = this.centers[i];
    return { x: c.x + d.x, z: c.z + d.z };
  }
  /** Ami most árt a helyen, a tálca közepéhez képest. */
  private veszely(i: number): Point[] {
    const f = this.froccs[i];
    return [...this.sav.filter(arto), ...(f && f.t >= ESIK ? [f] : [])];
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
    for (const v of [...this.sav.filter((s) => !s.fogy), ...(f ? [f] : [])]) {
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
        if (++this.index[i] + 1 >= this.route.length) this.extend();
        const points = this.sor[i];
        this.sor[i] = Math.min(LEGTOBB, points + 1);
        this.utolso[i] = this.time;
        this.ad(i, points);
      }
      if (this.lila && tav(this.lila, me) <= FOG) elerte.push(i);
      const bele = this.ved[i] ? undefined : this.veszely(i).find((s) => tav(s, me) < MAR);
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
    const { rng, actors, playing } = this.arena;
    const uj = () => {
      const ne = actors.flatMap((p, i) => (playing(i) ? [{ x: p.x - this.centers[i].x, z: p.z - this.centers[i].z }, this.route[this.index[i]]] : []));
      const a = rng.range(0, Math.PI * 2), v = 1 + 0.35 * this.sav.length;
      return { ...this.foltHely(ne), r: 0, fogy: false, kor: 0, vx: Math.cos(a) * v, vz: Math.sin(a) * v };
    };
    FOLTOK.forEach((mikor, n) => { if (this.time >= mikor && this.time - dt < mikor) this.sav.push({ ...uj(), n }); });
    for (const s of [...this.sav]) {
      s.kor += dt;
      const veg = FOLT.no + FOLT.el;
      if (s.kor >= veg + FOLT.fogy + FOLT.szunet) { this.sav.splice(this.sav.indexOf(s), 1); this.sav.push({ ...uj(), n: s.n }); continue; }
      s.fogy = s.kor >= veg;
      s.r = s.fogy ? Math.max(0, 1 - (s.kor - veg) / FOLT.fogy) : Math.min(1, s.kor / FOLT.no);
      if (!arto(s)) continue; // Amíg nő, egy helyben figyelmeztet.
      const { x, z } = s, masik = this.sav.find((o) => o !== s);
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (Math.abs(s.x) > SZELX) { s.x = Math.sign(s.x) * SZELX; s.vx = -Math.sign(s.x) * Math.abs(s.vx); }
      if (Math.abs(s.z) > SZELZ) { s.z = Math.sign(s.z) * SZELZ; s.vz = -Math.sign(s.z) * Math.abs(s.vz); }
      const d = masik ? tav(s, masik) : Infinity;
      if (masik && d < TAVOL) { // Lepattan a másikról.
        const v = Math.hypot(s.vx, s.vz); s.x = x; s.z = z; s.vx = (x - masik.x) / d * v; s.vz = (z - masik.z) / d * v;
      }
    }
    this.froccs.forEach((f, i) => { if (f && (f.t += dt) > MARAD) this.froccs[i] = null; });
    if (this.lila) { if ((this.lila.left -= dt) <= 0) this.lila = null; }
    else if (this.time >= this.kovLila && this.time < HOSSZ - 3) {
      this.kovLila += this.lilak.koz;
      this.lila = { ...this.hely(), left: this.lilak.el };
      this.lilaNo++;
      this.arena.emit({ type: 'cue', slot: -1, cue: 'csipp' });
    }
  }
  /** Mindenki más tálcájára savat loccsant: oda, ahol nem áll, nem is a következő aranyára, és a fal mellett ott is marad út. */
  private froccsent(by: number): void {
    this.lila = null;
    this.ad(by, 1);
    this.arena.emit({ type: 'throw', slot: by, cue: 'suhan' });
    this.arena.actors.forEach((p, i) => {
      if (i === by || !this.arena.playing(i)) return;
      const c = this.centers[i], me = { x: p.x - c.x, z: p.z - c.z }, cel = this.route[this.index[i]];
      const hova = () => ({ x: this.arena.rng.range(-SZELX, SZELX), z: this.arena.rng.range(-SZELZ, SZELZ) });
      let best = hova(), most = -9;
      for (let n = 0; n < 12; n++) { const h = hova(), room = Math.min(tav(h, me) - 1.6, tav(h, cel) - SAV - 0.9, 0.5); if (room > most) { most = room; best = h; } }
      this.froccs[i] = { ...best, t: 0 };
    });
  }

  get done() { return this.time >= HOSSZ; }
  state(): KapszulaState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      kind: 'kapszula', centers: this.centers, targets: this.centers.map((_, i) => this.target(i)), kov: this.index.map((n) => ({ x: r(this.route[n + 1].x), z: r(this.route[n + 1].z) })),
      sav: this.sav.map((s) => ({ x: r(s.x), z: r(s.z), r: r(s.r), fogy: s.fogy })), froccs: this.froccs.map((f) => f && { x: r(f.x), z: r(f.z), t: r(f.t) }),
      lila: this.lila && { x: r(this.lila.x), z: r(this.lila.z), left: r(this.lila.left) }, sor: this.sor, kaba: this.kaba.map((k) => k > 0),
    };
  }
}
