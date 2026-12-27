import { SIDES, type Controls } from '../../shared/modes.ts';
import type { Action } from '../../shared/protocol.ts';
import { award, beaten, clamp01, hiba, lineup, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ALUL, DARALO, SZEL, SZINTEK, TEST, VALL, VASTAG, type Sor, type Szel, type Targy, type ZuhanasState } from './state.ts';

export const MENETEK = 3;
export const IDO = {
  /** Az első menet előtt már lement a 3-2-1, a többi előtt saját jön. */
  elso: 0.6, ujra: 3, dupla: 1, vege: 2.4, csend: 0.6,
  /** Ütközés után ennyi ideig sérthetetlen, és ennyi hibátlan mp visz egy szinttel lejjebb. */
  ved: 1.1, gyogyul: 6,
  /** Ekkor indul lefelé a daráló, és ilyen gyorsan jön. Így minden menetnek vége lesz. */
  daral: 24, ereszkedik: 0.85,
  /** A kiesett ennyi mp-enként dobhat csavart. */
  csavar: 2.2,
};
/** Vízszintes sebesség, és mekkorát lök a szél, illetve a csavar. */
export const FUT = 10.5, FUJ = 13, LOK = 9;
/** Két bábu összekoccan: a sebességkülönbségük ekkora részét adják át egymásnak, aztán legalább ennyi ideig átbújhatnak egymáson. */
export const KOCCAN = 0.55, ATBUJ = 0.8;
/** Két egymás utáni rés közt legfeljebb ennyit kell oldalra menni. */
export const ELERHETO = 6.2;
const KIESETT = 3, SULYT = 0.95;
const DOBD: Controls = { stick: false, arrows: true, buttons: [SIDES.buttons[0], { action: 'tap', label: 'DOBD!' }, SIDES.buttons[1]] };
const r = (n: number) => Math.round(n * 100) / 100;

/** Mindenki zuhan, és csak jobbra-balra mozoghat. Az ütközés egy szinttel a daráló felé lök, a harmadik kiejt. */
export class Zuhanas implements Rules<ZuhanasState> {
  private phase: ZuhanasState['phase'] = 'indul';
  private t = 0;
  private menet = 0;
  private fizetve = false;
  private v = 0;
  private sorok: Sor[] = [];
  private szelek: Szel[] = [];
  private sulyok: Targy[] = [];
  private csavarok: Targy[] = [];
  private kovSor = 0;
  private hanyadik = 0;
  private id = 0;
  /** Az előző sor réseinek közepe: a következő innen elérhető távolságban nyílik. */
  private resek: number[] = [0];
  private readonly arrows: number[];
  private readonly tap: number[];
  private readonly szint: number[];
  private readonly ved: number[];
  private readonly tiszta: number[];
  private readonly ki: number[];
  private readonly toltes: number[];
  /** Páronként ennyi ideig nem ütköznek még egymásnak. */
  private readonly atbuj: number[][];
  private alap: number[];
  /** A bot melyik sornál milyen x-et választott. */
  private readonly terv: { id: number; x: number }[];

  constructor(private readonly arena: Arena) {
    const none = () => arena.actors.map(() => 0);
    this.arrows = none(); this.tap = none();
    this.szint = none(); this.ved = none(); this.tiszta = none(); this.toltes = none(); this.atbuj = arena.actors.map(none);
    this.ki = arena.actors.map(() => Infinity);
    this.alap = lineup(arena, 2.6);
    this.terv = arena.actors.map(() => ({ id: -1, x: 0 }));
    this.kezd();
  }

  get done(): boolean { return this.menet >= MENETEK; }
  private get utolso(): boolean { return this.menet === MENETEK - 1; }
  private get indul(): number { return this.menet ? IDO.ujra + (this.utolso ? IDO.dupla : 0) : IDO.elso; }
  get count(): number | null {
    if (!this.menet || this.done) return null;
    if (this.phase === 'indul') return Math.max(1, Math.ceil(this.indul - this.t));
    return this.phase === 'megy' && this.t < 0.6 ? 0 : null;
  }
  get tension(): number | null {
    if (this.phase === 'vege') return this.t < IDO.csend ? null : 0.1;
    return this.phase === 'indul' ? 0.15 : 0.3 + 0.7 * clamp01(this.t / IDO.daral);
  }
  /** Esési sebesség: folyamatosan gyorsul. */
  private get tempo(): number { return 6.2 + 5.2 * clamp01(this.t / 26); }
  private get daralo(): number { return this.phase === 'megy' ? DARALO - Math.max(0, this.t - IDO.daral) * IDO.ereszkedik : DARALO; }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.alap?.[slot] ?? 0, z: 0, angle: 0 }; }
  controls(slot: number): Controls | null { return this.szint[slot] === KIESETT && this.phase === 'megy' ? DOBD : null; }
  private el(slot: number): boolean { return this.arena.playing(slot) && this.szint[slot] < KIESETT; }

  press(slot: number, action: Action): void {
    // Két hüvelykujjnál a legutóbb lenyomott irány nyer.
    if (action === 'left' || action === 'right') {
      this.arrows[slot] |= action === 'left' ? 1 : 2;
      const dir = action === 'left' ? -1 : 1;
      this.arena.steer(slot, dir, 0);
      if (this.phase === 'megy') this.tap[slot] = dir;
      return;
    }
    if (action !== 'tap' || this.phase !== 'megy' || this.szint[slot] !== KIESETT || this.toltes[slot] > 0) return;
    this.toltes[slot] = IDO.csavar;
    this.csavarok.push({ id: ++this.id, x: this.arena.actors[slot].x, y: this.daralo - 1.2 });
    this.arena.emit({ type: 'throw', slot, cue: 'suhan' });
  }

  release(slot: number, action: Action): void {
    if (action !== 'left' && action !== 'right') return;
    this.arrows[slot] &= action === 'left' ? 2 : 1;
    this.arena.steer(slot, this.arrows[slot] === 1 ? -1 : this.arrows[slot] === 2 ? 1 : 0, 0);
  }

  bot(slot: number, dt: number): void {
    this.arrows[slot] = this.tap[slot] = 0;
    const { arena } = this, { rng } = arena, a = arena.actors[slot];
    if (this.phase !== 'megy') { arena.steer(slot, 0, 0); return; }
    if (this.szint[slot] === KIESETT) {
      // Az élen állót célozza, és ha fölötte van, dob.
      const cel = arena.actors.map((_, i) => i).filter((i) => this.el(i)).sort((p, q) => this.szint[p] - this.szint[q] || p - q)[0];
      if (cel === undefined) return;
      const d = arena.actors[cel].x - a.x;
      arena.steer(slot, Math.max(-1, Math.min(1, d)), 0);
      if (Math.abs(d) < 1 && !this.toltes[slot] && rng.chance(dt * szint(arena, slot, 0.4, 0.8, 1.5))) this.press(slot, 'tap');
      return;
    }
    // A következő sor, amelyiken még nem jutott át.
    const y = SZINTEK[this.szint[slot]], sor = this.sorok.filter((s) => s.y < y + TEST + VASTAG).sort((p, q) => q.y - p.y)[0];
    let cel = 0;
    if (sor && y - sor.y < szint(arena, slot, 6.5, 8.5, 11)) {
      const plan = this.terv[slot];
      if (plan.id !== sor.id) {
        plan.id = sor.id;
        const best = this.resekben(sor).map(([x, w]) => {
          const hely = Math.max(0, w - VALL - 0.1) * 0.55, e = Math.max(-hely, Math.min(hely, a.x - x));
          return { x: x + e, d: Math.abs(x + e - a.x) + rng.range(0, 1.2) * hiba(arena, slot) - Math.min(1.5, hely) };
        }).sort((p, q) => p.d - q.d)[0];
        plan.x = best.x + (rng.next() + rng.next() - 1) * 0.95 * hiba(arena, slot);
      }
      cel = plan.x;
    } else {
      const s = this.sulyok.filter((o) => o.y < y && o.y > y - 7).sort((p, q) => q.y - p.y)[0];
      cel = s && this.szint[slot] ? s.x : a.x * 0.6;
    }
    const d = cel - a.x - a.vx * 0.08;
    arena.steer(slot, Math.abs(d) < 0.12 ? 0 : Math.max(-1, Math.min(1, d * 1.6)), 0);
  }
  /** A sor szabad részei: [közép, félszélesség]. */
  private resekben(s: Sor): [number, number][] {
    const out: [number, number][] = []; let from = -SZEL - VALL;
    for (const [x, w] of [...s.tomb].sort((p, q) => p[0] - q[0])) { if (x - w - from > 2 * VALL) out.push([(from + x - w) / 2, (x - w - from) / 2]); from = x + w; }
    if (SZEL + VALL - from > 2 * VALL) out.push([(from + SZEL + VALL) / 2, (SZEL + VALL - from) / 2]);
    return out.length ? out : [[0, 1]];
  }

  step(dt: number): void {
    if (this.done) return;
    this.t += dt;
    const { arena } = this;
    if (this.phase === 'indul') {
      this.v = this.tempo * 0.8 * clamp01(this.t / 0.8);
      arena.actors.forEach((a, i) => { a.x = this.alap[i]; a.vx = 0; this.helyez(i, dt); });
      if (this.t >= this.indul) { this.phase = 'megy'; this.t = 0; }
      return;
    }
    if (this.phase === 'megy') {
      this.v = this.tempo;
      this.palya(dt);
      this.mozog(dt);
      this.utkozik();
      const bent = arena.actors.filter((_, i) => this.el(i)).length;
      if (bent <= 1) { this.phase = 'vege'; this.t = 0; }
    } else {
      this.v *= Math.exp(-0.8 * dt);
      this.gorget(dt);
      arena.actors.forEach((a, i) => { if (this.el(i)) { a.x += (0 - a.x) * (1 - Math.exp(-3 * dt)); a.vx = 0; } this.helyez(i, dt); });
      if (!this.fizetve && this.t >= IDO.csend) {
        this.fizetve = true;
        award(arena, beaten(this.ki.map((k, i) => (arena.playing(i) ? k : null))).map((p) => (this.utolso ? 2 * p : p)));
      }
      if (this.t >= IDO.vege) { this.menet++; if (!this.done) this.kezd(); }
    }
  }

  private kezd(): void {
    this.alap = lineup(this.arena, 2.6);
    this.phase = 'indul'; this.t = 0; this.fizetve = false; this.kovSor = 1.1; this.hanyadik = 0; this.resek = [0];
    this.sorok = []; this.szelek = []; this.sulyok = []; this.csavarok = [];
    this.tap.fill(0); this.szint.fill(0); this.ved.fill(0); this.tiszta.fill(0); this.toltes.fill(0); this.ki.fill(Infinity); for (const sor of this.atbuj) sor.fill(0);
    this.arena.actors.forEach((a, i) => { a.x = this.alap[i]; a.z = a.vx = a.vz = a.vy = 0; a.y = SZINTEK[0] - 0.9; a.angle = 0; a.stun = 0; a.grounded = false; });
  }
  private gorget(dt: number): void {
    const d = this.v * dt;
    for (const list of [this.sorok, this.szelek, this.sulyok]) for (const o of list) o.y += d;
    for (const c of this.csavarok) c.y -= 8.5 * dt;
    const bent = (o: { y: number }) => o.y < DARALO + 3 && o.y > ALUL - 1;
    this.sorok = this.sorok.filter(bent); this.szelek = this.szelek.filter(bent); this.sulyok = this.sulyok.filter(bent); this.csavarok = this.csavarok.filter(bent);
  }
  private palya(dt: number): void {
    this.gorget(dt);
    if ((this.kovSor -= dt) > 0) return;
    const { rng } = this.arena, n = ++this.hanyadik, k = clamp01(this.t / 26);
    // A sorok távolsága egységben mért, így a gyorsulással sűrűbben jönnek.
    this.kovSor = (8.6 - 1.7 * k) / this.v;
    if (n % 5 === 0) { this.szelek.push({ id: ++this.id, y: ALUL + 3.8, dir: rng.chance(0.5) ? 1 : -1 }); }
    if (n % 4 === 3) this.sulyok.push({ id: ++this.id, x: rng.range(-SZEL + 1, SZEL - 1), y: ALUL + 4.2 });
    this.sorok.push(this.sor(k));
  }
  /** Két-három különálló rés, és az előző sor bármelyik réséből elérhető legalább az egyik. */
  private sor(k: number): Sor {
    const { rng, actors, playing } = this.arena, letszam = actors.filter((_, i) => playing(i) && this.el(i)).length;
    const db = letszam > 3 ? (k < 0.6 ? 3 : 2) : 2, fel = 1.75 - 0.75 * k, teljes = SZEL + VALL;
    // Két rés közepe legalább `koz` távol van: a szabad helyen sorsolunk, és utána húzzuk szét őket.
    const koz = 2 * fel + 1.6, szabad = 2 * (teljes - fel) - (db - 1) * koz;
    let kozep: number[] = [], legjobb = Infinity;
    for (let proba = 0; proba < 40 && legjobb > 0; proba++) {
      const uj = Array.from({ length: db }, () => rng.range(0, szabad)).sort((a, b) => a - b).map((x, i) => x - teljes + fel + i * koz);
      // Minden előző résből elérhető valamelyik új, de nem ugyanott van mind. Ha egyik sem jó, a legkevésbé messzi marad.
      const messze = Math.max(...this.resek.map((x) => Math.min(...uj.map((y) => Math.abs(x - y))))), mas = uj.some((y) => this.resek.every((x) => Math.abs(x - y) > 1.8));
      const baj = Math.max(0, messze - ELERHETO) + (mas ? 0 : 1);
      if (baj < legjobb) { legjobb = baj; kozep = uj; }
    }
    this.resek = kozep;
    const tomb: [number, number][] = []; let from = -teljes;
    const zar = (to: number) => { if (to - from > 0.3) tomb.push([r((from + to) / 2), r((to - from) / 2)]); };
    for (const x of kozep) { zar(x - fel); from = Math.max(from, x + fel); }
    zar(teljes);
    return { id: ++this.id, y: ALUL, fajta: rng.chance(0.55) ? 'cso' : 'polc', tomb };
  }

  private mozog(dt: number): void {
    const { arena } = this;
    arena.actors.forEach((a, i) => {
      if (!arena.playing(i)) return;
      // Ha a nyomás és az elengedés együtt érkezett, egy lépés akkor is jár.
      const kiesett = this.szint[i] === KIESETT, x = arena.stick(i).x || this.tap[i];
      this.tap[i] = 0;
      this.toltes[i] = Math.max(0, this.toltes[i] - dt);
      this.ved[i] = Math.max(0, this.ved[i] - dt);
      a.stun = Math.max(0, a.stun - dt);
      const want = a.stun > 0 ? 0 : x * FUT * (kiesett ? 0.8 : 1);
      const response = a.stun > 0 ? 2.5 : x === 0 ? 42 : 27;
      a.vx += (want - a.vx) * (1 - Math.exp(-response * dt));
      if (!kiesett) {
        const y = SZINTEK[this.szint[i]];
        for (const s of this.szelek) if (Math.abs(s.y - y) < 2.1) a.vx += s.dir * FUJ * dt * response / 5;
        this.tiszta[i] += dt;
        if (this.szint[i] > 0 && this.tiszta[i] >= IDO.gyogyul) this.lejjebb(i);
        // Aki túl sokáig ugyanott van, azt utoléri a leereszkedő daráló.
        if (this.daralo - 0.4 < y + TEST) this.kiesik(i);
      }
      a.x += a.vx * dt;
      if (Math.abs(a.x) > SZEL) { a.x = Math.sign(a.x) * SZEL; a.vx = 0; }
      this.helyez(i, dt);
    });
    // Mindenki egyetlen vonalon mozog, ezért a bábuk nem zárhatják el egymás útját: meglökik a másikat, aztán átbújnak rajta.
    // Különben két játékos közé szorulva semerre sem lehetne menni. A védett szabadon átmegy a többieken.
    for (let i = 0; i < arena.actors.length; i++) for (let j = i + 1; j < arena.actors.length; j++) {
      const szabad = this.atbuj[i][j] = Math.max(0, this.atbuj[i][j] - dt);
      if (!this.el(i) || !this.el(j) || this.szint[i] !== this.szint[j] || this.ved[i] > 0 || this.ved[j] > 0) continue;
      const a = arena.actors[i], b = arena.actors[j], d = b.x - a.x;
      if (Math.abs(d) >= 2 * VALL) continue;
      if (szabad) { this.atbuj[i][j] = Math.max(szabad, 0.1); continue; } // Amíg fedik egymást, nem koccannak újra.
      const s = Math.sign(d) || (i % 2 ? 1 : -1), v = (a.vx - b.vx) * s;
      if (v > 0) { a.vx -= s * v * KOCCAN; b.vx += s * v * KOCCAN; }
      this.atbuj[i][j] = ATBUJ;
    }
  }
  /** A magasság mindig rugalmasan követi a szintet. A kiesett a daráló előtt lebeg. */
  private helyez(i: number, dt: number): void {
    const a = this.arena.actors[i], n = this.szint[i], cel = n === KIESETT ? Math.min(6.1, this.daralo - 0.9) : SZINTEK[n];
    const elott = a.y;
    a.y += (cel - 0.9 - a.y) * (1 - Math.exp(-9 * dt));
    a.vy = dt > 0 ? (a.y - elott) / dt : 0;
    a.angle = Math.max(-0.7, Math.min(0.7, a.vx * 0.07));
    a.grounded = false;
  }

  private utkozik(): void {
    const { arena } = this;
    arena.actors.forEach((a, i) => {
      if (!this.el(i)) return;
      const y = SZINTEK[this.szint[i]];
      const suly = this.sulyok.findIndex((s) => Math.abs(s.y - y) < TEST + 0.45 && Math.abs(s.x - a.x) < SULYT);
      if (suly >= 0) {
        this.sulyok.splice(suly, 1);
        if (this.szint[i] > 0) this.lejjebb(i); else { this.ved[i] = Math.max(this.ved[i], 1.6); arena.emit({ type: 'safe', slot: i, cue: 'csipp' }); }
      }
      const csavar = this.csavarok.findIndex((c) => Math.abs(c.y - y) < TEST + 0.3 && Math.abs(c.x - a.x) < VALL + 0.45);
      if (csavar >= 0 && !this.ved[i]) {
        const [c] = this.csavarok.splice(csavar, 1);
        a.vx = (Math.sign(a.x - c.x) || 1) * LOK; a.stun = 0.28;
        arena.emit({ type: 'hit', slot: i, cue: 'puff' });
      }
      if (this.ved[i] > 0) return;
      for (const s of this.sorok) {
        if (Math.abs(s.y - y) > TEST + VASTAG || !s.tomb.some(([x, w]) => Math.abs(a.x - x) < w + VALL * 0.8)) continue;
        this.tiszta[i] = 0;
        if (this.szint[i] === 2) { this.kiesik(i); return; }
        this.szint[i]++; this.ved[i] = IDO.ved;
        arena.emit({ type: 'hit', slot: i, cue: 'pukk' });
        return;
      }
    });
  }
  private lejjebb(i: number): void {
    this.szint[i]--; this.tiszta[i] = 0;
    this.ved[i] = Math.max(this.ved[i], 0.4); // Lefelé jövet ne ütközhessen rögtön.
    this.arena.emit({ type: 'safe', slot: i, cue: 'ding' });
  }
  private kiesik(i: number): void {
    this.szint[i] = KIESETT; this.ki[i] = this.t; this.toltes[i] = 1.2;
    const a = this.arena.actors[i]; a.stun = 0; a.vx = 0;
    this.arena.emit({ type: 'out', slot: i, cue: 'ki' });
  }

  state(): ZuhanasState {
    const p = <T extends { x?: number; y: number }>(o: T): T => ({ ...o, y: r(o.y), ...(o.x === undefined ? {} : { x: r(o.x) }) });
    return {
      kind: 'zuhanas', phase: this.phase, menet: this.menet, t: r(this.t), v: r(this.v), daralo: r(this.daralo),
      sorok: this.sorok.map(p), szelek: this.szelek.map(p), sulyok: this.sulyok.map(p), csavarok: this.csavarok.map(p),
      szint: [...this.szint], vedett: this.ved.map((v) => v > 0), toltes: this.toltes.map(r),
    };
  }
}
