import type { Level } from '../../game/level.ts';
import type { Effect } from '../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { Fej, type Fajta, type Helyzet } from './bot.ts';
import { LOMBIKOK, ORIAS, OSZLOP, PEZSGO, RUGOS, ROBBANAS, ROPUL, SUGAR, TEST, YAW, type LombikState } from './state.ts';

export const TIMING = {
  be: 1, bumm: 1.6, vege: 2.4,
  /** Az utolsó lombik előtt ennyivel hosszabb a szünet, a végén ennyi ideig látszik a DUPLA! */ dupla: 1,
  /** A kanóc hossza robbanásonként: véletlen, e két határ között. Egyre rövidebb. */ min: [9, 8, 7, 6], max: [17, 15, 13, 12],
  /** Aki most kapta meg, annak a kezében legalább ennyi ideig nem robban, de a kanóc legfeljebb `halaszt` mp-cel lehet így hosszabb. */ turelem: 0.6, halaszt: 1.5,
  /** Aki a robbanás előtt legfeljebb ennyivel adta tovább, az hajszálon múlt. */ hajszal: 0.75,
  /** Aki továbbadta, ennyi ideig nem kaphatja vissza. Akin robbant, a következő lombiknál ennyi ideig védett. */ visszaadas: 1.5, vedett: 4,
  /** Ennyi ideig még nem adhatja tovább, aki most kapta: egy érintés egy átadás. */ kezben: 0.3,
} as const;
/** Ennyivel gyorsabb a gazda az elején és a végén. A gyorsulás az eltelt idővel nő, nem a hátralévővel, így nem árulja el a robbanást. */
export const GYORS = { eleje: 0.15, vege: 0.35 };
/** Ekkora távolságból ér hozzá. */
export const ERINT = 1.75;
/** Az óriáslombik ennyiszer messzebbről is átadható, a rugós ekkora sebességgel dobja föl őket, a pezsgő kanóca átadásonként ennyivel rövidebb. */
export const FAJTA = { orias: 1.4, rugo: 11, pezseg: 0.45 };
const SEBESSEG = 0.8, PONT = 10, /** Az utolsó robbanás ennyi kormot és pontot ér. */ DUPLA = 2;
const PADLO: Level = { killY: -99, blocks: [{ shape: 'box', x: 0, z: 0, w: 60, d: 60, top: 0, height: 1 }] };

/** Akinél a lombik van, érintéssel adja tovább. Négy robbanás, kiesés nincs, az utolsó duplán számít, a legkevésbé kormos nyer. */
export class Lombik implements Rules<LombikState> {
  readonly yaw = YAW;
  private phase: LombikState['phase'] = 'be';
  private t = 0;
  private n = 0;
  lombik: { slot: number; ota: number; /** Kitől kapta, -1: az égőből. */ volt: number }[] = [];
  private kanoc = 0; private hallgat = 0; private kovSip = 0;
  readonly korom: number[]; readonly ved: number[]; readonly tartott: number[];
  /** Hányszorosan számít a mostani robbanás. */
  private get suly(): number { return this.n === ROBBANAS - 1 ? DUPLA : 1; }
  private readonly bekormolt = new Set<number>();
  private readonly fajtak: number[];
  private readonly fej: Fej[];
  private readonly rajt: { x: number; z: number; angle: number }[];
  /** Átadások robbanásonként, a méréshez. */
  readonly atadas: number[] = Array(ROBBANAS).fill(0);

  constructor(private readonly arena: Arena, fajta: (slot: number) => Fajta = () => 'atlag') {
    const { actors, playing, rng } = arena, sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.korom = actors.map((_, i) => (playing(i) ? 0 : -1));
    this.ved = actors.map(() => 0);
    this.tartott = actors.map(() => 0);
    this.fajtak = rng.shuffle(LOMBIKOK.map((_, i) => i));
    this.fej = actors.map((_, i) => new Fej(arena, i, fajta(i)));
    this.rajt = actors.map((_, i) => { const w = (sor.indexOf(i) + 0.5) / Math.max(1, sor.length) * Math.PI * 2, r = SUGAR * (sor.length >= 5 ? 0.73 : 0.62); return { x: Math.sin(w) * r, z: Math.cos(w) * r, angle: YAW * Math.PI / 180 }; });
  }

  get done(): boolean { return this.phase === 'vege' && this.t >= TIMING.vege; }
  /** Az utolsó lombik előtt: DUPLA! */
  get count(): number | null { return this.phase === 'bumm' && this.n === ROBBANAS - 2 && this.t >= TIMING.bumm ? 4 : null; }
  get tension(): number | null { return this.phase === 'megy' ? 0.35 + 0.65 * this.forro : this.phase === 'bumm' ? null : 0.2; }
  private get min(): number { return TIMING.min[Math.min(this.n, ROBBANAS - 1)]; }
  private get max(): number { return TIMING.max[Math.min(this.n, ROBBANAS - 1)]; }
  /** 0-1, az eltelt időből: a legrövidebb kanóc után már bármikor robbanhat, és onnan alig változik. */
  private get forro(): number { const k = clamp01(this.t / this.min); return this.phase === 'megy' ? 0.8 * k * k * (3 - 2 * k) + 0.2 * clamp01((this.t - this.min) / 6) : 0; }
  private get fajta(): number { return this.fajtak[Math.min(this.n + (this.phase === 'bumm' && this.n < ROBBANAS - 1 ? 1 : 0), ROBBANAS - 1)]; }
  private get jatszik(): number[] { return this.korom.flatMap((k, i) => (k >= 0 ? [i] : [])); }
  spawn(slot: number): { x: number; z: number; angle: number } { return this.rajt[slot]; }
  carrying(slot: number): boolean { return this.phase === 'megy' && this.lombik.some((l) => l.slot === slot); }

  readonly kaphat = (slot: number): boolean => this.korom[slot] >= 0 && !this.ved[slot] && !this.lombik.some((l) => l.slot === slot);
  private get helyzet(): Helyzet { return { gazda: this.phase === 'megy' || this.phase === 'jon' ? this.lombik.map((l) => l.slot) : [], kaphat: this.kaphat, allas: (i) => 1.4 * this.korom[i] + 0.22 * this.tartott[i] }; }
  bot(slot: number, dt: number): void {
    if (this.phase === 'be' || this.phase === 'vege') this.arena.steer(slot, 0, 0);
    else this.fej[slot].step(this.helyzet, dt);
  }

  step(dt: number): void {
    const { arena } = this;
    this.t += dt;
    arena.actors.forEach((_, i) => {
      this.ved[i] = Math.max(0, this.ved[i] - dt);
      if (this.korom[i] >= 0 && !arena.playing(i)) this.korom[i] = -1;
      // Aki közben csatlakozik, annyi korommal kezd, amennyi a többieken átlagosan van.
      else if (this.korom[i] < 0 && arena.playing(i)) { const j = this.jatszik; this.korom[i] = j.length ? Math.round(j.reduce((s, k) => s + this.korom[k], 0) / j.length) : 0; this.ved[i] = 1.5; }
    });
    this.mozog(dt);
    if (this.phase === 'be' && this.t >= TIMING.be) this.indit();
    else if (this.phase === 'jon' && this.t >= ROPUL) this.erkezik();
    else if (this.phase === 'megy') this.jatek(dt);
    else if (this.phase === 'bumm' && this.t >= TIMING.bumm + (this.n === ROBBANAS - 2 ? TIMING.dupla : 0)) { if (++this.n < ROBBANAS) this.indit(); else this.lezar(); }
  }
  private valt(phase: LombikState['phase']): void { this.phase = phase; this.t = 0; }
  private szol(cue: Effect, slot = -1): void { this.arena.emit({ type: 'cue', slot, cue }); }

  /** Az új lombik a legtisztábbé, egyenlőségnél azé, aki eddig a legkevesebbet tartotta. Öt főtől a végén kettő jön. */
  private indit(): void {
    const { rng } = this.arena, sor = rng.shuffle([...this.jatszik]).sort((a, b) => this.korom[a] - this.korom[b] || this.tartott[a] - this.tartott[b]);
    // Ikerlombik: hárman már az elejétől kettő jár.
    const db = (sor.length >= 5 && this.n >= ROBBANAS - 2) || (this.arena.mutans && sor.length >= 3) ? 2 : 1;
    this.lombik = sor.slice(0, db).map((slot) => ({ slot, ota: 0, volt: -1 }));
    this.valt('jon');
    this.szol('suhan');
  }
  private erkezik(): void {
    this.kanoc = this.arena.rng.range(this.min, this.arena.rng.range(this.min + 1, this.max)) * (this.arena.mutans && this.jatszik.length < 3 ? 0.5 : 1);
    for (const i of this.bekormolt) if (!this.lombik.some((l) => l.slot === i)) this.ved[i] = TIMING.vedett;
    this.bekormolt.clear();
    this.orokol();
    for (const l of this.lombik) this.arena.emit({ type: 'hit', slot: l.slot, cue: 'puff' });
    this.kovSip = 0.6; this.hallgat = 0;
    this.valt('megy');
  }

  /** Ha a gazda kilépett, a hozzá legközelebbi kapja meg a lombikot, már röptében is. */
  private orokol(): void {
    const { actors } = this.arena;
    for (const l of this.lombik) if (this.korom[l.slot] < 0) {
      const a = actors[l.slot], messze = (i: number) => Math.hypot(actors[i].x - a.x, actors[i].z - a.z);
      const uj = this.jatszik.filter((i) => !this.lombik.some((o) => o.slot === i)).sort((p, q) => messze(p) - messze(q))[0];
      if (uj !== undefined) Object.assign(l, { slot: uj, ota: 0, volt: -1 });
    }
    this.lombik = this.lombik.filter((l) => this.korom[l.slot] >= 0);
  }

  private jatek(dt: number): void {
    const { actors, rng, emit } = this.arena;
    this.orokol();
    if (!this.lombik.length) { this.valt('bumm'); return; }
    for (const l of this.lombik) {
      l.ota += dt;
      this.tartott[l.slot] += dt;
      if (l.ota < TIMING.kezben) continue;
      const a = actors[l.slot];
      let best = -1, d = ERINT * (this.jatszik.length >= 5 ? 0.88 : 1) * (this.fajta === ORIAS ? FAJTA.orias : 1);
      for (const i of this.jatszik) { if (!this.kaphat(i)) continue; const k = Math.hypot(actors[i].x - a.x, actors[i].z - a.z); if (k < d) { d = k; best = i; } }
      if (best < 0) continue;
      const volt = l.slot;
      this.ved[volt] = TIMING.visszaadas;
      l.slot = best; l.ota = 0; l.volt = volt;
      this.atadas[this.n]++;
      if (this.fajta === RUGOS) for (const i of [volt, best]) if (actors[i].grounded) { actors[i].vy = FAJTA.rugo; actors[i].grounded = false; }
      if (this.fajta === PEZSGO) this.kanoc = Math.max(this.t + 0.8, this.min * 0.7, this.kanoc - FAJTA.pezseg);
      emit({ type: 'hit', slot: best, by: volt, cue: 'puff' });
    }
    // Egyre sűrűbb sípolás, néha hirtelen elhallgat: abból sem lehet számolni.
    this.kovSip -= dt; this.hallgat -= dt;
    if (this.kovSip <= 0 && this.hallgat <= 0) {
      this.szol('csipp', this.lombik[0].slot);
      this.kovSip = (0.85 - 0.66 * this.forro) * rng.range(0.8, 1.2);
      if (this.t > 5 && rng.chance(0.06)) this.hallgat = rng.range(0.6, 1.1);
    }
    // Akinek még ideje sem volt továbbadni, annak a kezében nem robban.
    if (this.t >= this.kanoc && (this.t >= this.kanoc + TIMING.halaszt || this.lombik.every((l) => l.ota >= TIMING.turelem))) this.robban();
  }

  private robban(): void {
    const { actors, emit } = this.arena, kit = this.lombik.map((l) => l.slot);
    for (const l of this.lombik) if (l.volt >= 0 && l.ota < TIMING.hajszal && !kit.includes(l.volt) && this.korom[l.volt] >= 0) emit({ type: 'safe', slot: l.volt });
    for (const i of kit) {
      this.korom[i] += this.suly;
      this.bekormolt.add(i);
      emit({ type: 'boom', slot: i });
      emit({ type: 'hit', slot: i, cue: 'puff' });
      const a = actors[i], r = Math.hypot(a.x, a.z) || 1;
      // Fölrepül, és a pálya közepe felé esik vissza.
      a.knock(-a.x / r * 2.5, 15 + 4 * (this.suly - 1), -a.z / r * 2.5, 1.1, 0, 0);
      a.grounded = false;
    }
    // A többieket csak meglegyinti a szele.
    for (const j of this.jatszik) if (!kit.includes(j)) for (const i of kit) {
      const a = actors[j], dx = a.x - actors[i].x, dz = a.z - actors[i].z, d = Math.hypot(dx, dz) || 1;
      if (d < 5) { a.vx += dx / d * (5 - d) * 2.4; a.vz += dz / d * (5 - d) * 2.4; }
    }
    award(this.arena, this.korom.map((k, i) => (k >= 0 && !kit.includes(i) ? PONT * this.suly : 0)));
    this.lombik = [];
    this.valt('bumm');
  }
  /** Azonos koromnál az előz, aki kevesebb ideig tartotta a kezében. */
  private lezar(): void {
    award(this.arena, beaten(this.korom.map((k, i) => (k >= 0 ? -this.tartott[i] : null))));
    this.valt('vege');
  }

  private mozog(dt: number): void {
    const { actors, emit } = this.arena, j = this.jatszik, radius = TEST * (actors[j[0]]?.mods.size ?? 1), hatar = SUGAR - radius;
    for (const i of j) {
      const a = actors[i], gazda = this.phase === 'megy' && this.lombik.some((l) => l.slot === i);
      a.mods.speed = SEBESSEG * (gazda ? 1 + GYORS.eleje + (GYORS.vege - GYORS.eleje) * clamp01(this.t / this.max) : 1);
      if (this.phase === 'be' || this.phase === 'vege') a.move(0, 0);
      a.step(dt, PADLO);
      for (const e of a.drainEvents()) emit({ type: e, slot: i });
      if (!a.wishX && !a.wishZ && a.grounded && a.speed < 1) a.angle += (YAW * Math.PI / 180 - a.angle) * (1 - Math.exp(-5 * dt));
    }
    // Aki összeér, lassan elcsúszik egymás mellett, sosem akad el.
    for (let p = 0; p < j.length; p++) for (let q = p + 1; q < j.length; q++) {
      const a = actors[j[p]], b = actors[j[q]], dx = b.x - a.x || 0.01, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 2 * radius) continue;
      const k = 3 * (2 * radius - d) / (2 * radius) * dt / d;
      a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
    }
    for (const i of j) {
      const a = actors[i];
      // Perem és középső égő: a sebességnek csak a felületre merőleges része vész el.
      for (const [r0, ki] of [[hatar, false], [OSZLOP + radius, true]] as const) {
        const r = Math.hypot(a.x, a.z) || 0.01, nx = a.x / r, nz = a.z / r;
        if (ki ? r >= r0 : r <= r0) continue;
        a.x = nx * r0; a.z = nz * r0;
        const v = a.vx * nx + a.vz * nz;
        if (ki ? v < 0 : v > 0) { a.vx -= v * nx; a.vz -= v * nz; }
      }
    }
  }

  state(): LombikState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return { kind: 'lombik', phase: this.phase, t: r(this.t), n: this.n, fajta: this.fajta, lombik: this.lombik.map((l) => ({ slot: l.slot, ota: r(l.ota) })), forro: r(this.forro), korom: this.korom, ved: this.ved.map(r) };
  }
}
