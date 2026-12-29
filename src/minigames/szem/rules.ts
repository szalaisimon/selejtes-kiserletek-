import type { Controls } from '../../shared/modes.ts';
import type { Arena, Rules } from '../rules.ts';
import { award, beaten, clamp01, hiba, lineup } from '../kozos.ts';
import { ALMOS, eyeAt, FULL, GYOGY, IDEGES, SIMA, PIPE_Y, RADIUS, restY, TOPS, type Eye, type Pose, type SzemState } from './state.ts';

/** Az ugrás: ennyi ideig van a levegőben, eddig tart felfelé, ilyen magas. Utána ennyi ideig nem ugorhat, ha talált, illetve ha a levegőt fejelte. */
export const JUMP = { air: 0.5, up: 0.26, high: 1, land: 0.12, miss: 0.46 };
/** Ennyi késést engedünk el annak, aki állva várta be: a kijelző és a telefon együtt nagyjából ekkorát tesz hozzá. */
export const GRACE = 0.07;
/** Egy röpte ideje a játék elején: magas ív, lapos bomba, pottyanás a csőből. `fastest`: a végén ennyiszeresére rövidül. */
export const FLIGHT = { lob: 1.5, bomb: 0.85, drop: 1.15, fastest: 0.55 };
/** Hajrá: ennyivel az első kidőlés után, illetve legkésőbb ekkor kezdődik. Onnantól mp-enként ennyivel rövidül tovább a röpte, legfeljebb eddig. Így a végén majdnem mindig egy marad talpon. */
export const RUSH = { after: 3, latest: 30, per: 0.04, least: 0.42 };
/** Ennyiszeresére változik az álmos és az ideges szem röpte. Gyógyszem csak ekkortól jön, legfeljebb ennyi egy játékban, és csak ha van, akinek segít. A hajrában már egyik különleges sem jön. */
export const FAJTA = { almos: 1.15, ideges: 0.84, gyogyTol: 7, gyogyDb: 2 };
/** Csel: ekkortól, ilyen gyakran gondolja meg magát a szem félúton (`at`), és megy máshoz. Előtte az új célra sandít. */
/** Szemzápor: ekkor jön a második és a harmadik szem, és ilyen gyakori a csel. */
export const ZAPOR = { jon: [0, 1.5, 5], from: 2, chance: 0.42 };
export const FEINT = { from: 10, chance: 0.14, at: 0.42 };
/** Az érkezés, illetve a szédülés végén ennyivel korábbi nyomás nem vész el: földet éréskor ugrik. */
export const BUFFER = 0.13;
export const TIMING = {
  /** A lenyelt szem ekkor tűnik el a szájban, ekkor bukkan ki a hason, és eddig nem mozdulhat, aki nyelt. */
  gulp: 0.26, pop: 0.62, gag: 1,
  /** A következő szem ennyivel a nyelés után jelenik meg, és ennyi ideig kukucskál. */
  next: 0.7, peek: 0.45,
  /** Ekkor jön a második és a harmadik szem: annyi lehet, hogy mindig maradjon két szabad fej. A `limit` a végső határ. */
  second: 9, third: 20, limit: 56, end: 2.8,
};
/** Állandó jellem: mennyire biztos a keze, milyen gyakran próbál bombát fejelni, és milyen gyakran ugrik, amikor nem is neki jön. */
const CHARACTERS = [{ hand: 0.85, cheek: 0.25, daze: 0.01 }, { hand: 0.95, cheek: 0.55, daze: 0.03 }, { hand: 1.15, cheek: 0.3, daze: 0.09 }];

interface Player {
  pose: Pose;
  /** Mióta tart a mozdulat, és mióta ugrott el (a nyelés közben is esik lefelé). */
  t: number; air: number;
  /** Mikor nyomott utoljára úgy, hogy még nem ugorhatott. */
  early: number;
  hit: boolean; eaten: number;
  /** Mikor nyelt utoljára, és mikor dőlt ki. */
  last: number; out: number;
  /** Hányszor került sorra. */
  visits: number;
}
interface Bot { hand: number; cheek: number; daze: number; /** Eszerint a röpte szerint döntött, és ekkor nyom. */ key: number; at: number }

/** Szemgolyó pattog fejről fejre. Fejelni felfelé ugorva lehet: aki áll vagy már esik, lenyeli. Három szem a hasban, és kidől. */
export class Szem implements Rules<SzemState> {
  done = false;
  private clock = 0;
  private end = -1;
  private win: number[] = [];
  private points: number[] = [];
  private paid = false;
  private hurry = false;
  private firstOut = Infinity;
  private players: Player[];
  private eyes: (Eye & { key: number })[];
  private flights = 0;
  private gyogy = 0;
  private regi = SIMA;
  private spots: number[] = [];
  private bots: Bot[];

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena, cast = rng.shuffle(actors.map((_, i) => CHARACTERS[i % CHARACTERS.length]));
    this.players = actors.map(() => ({ pose: 'ures', t: 0, air: 9, early: -9, hit: false, eaten: 0, last: 0, out: Infinity, visits: 0 }));
    this.bots = cast.map((c) => ({ ...c, key: -1, at: Infinity }));
    this.eyes = [0, 1, 2].map(() => ({ phase: 'var', fajta: SIMA, t: 0, from: -1, to: -1, csel: -1, len: 1, x0: 0, y0: PIPE_Y, x1: 0, rise: 0, q: 0, key: 0 }));
    this.line();
  }

  /** A menet elejétől a végéig egyenletesen nő. */
  private get heat(): number { return clamp01(Math.max(this.clock / 40, this.firstOut < this.clock ? 0.7 + (this.clock - this.firstOut) / 30 : 0)); }
  /** Hány mp-e tart a hajrá. */
  private get rush(): number { return Math.max(0, this.clock - Math.min(RUSH.latest, this.firstOut + RUSH.after)); }
  private get pace(): number { return (1 - (1 - FLIGHT.fastest) * this.heat) * Math.max(RUSH.least, 1 - RUSH.per * this.rush); }
  get tension(): number | null { return this.end >= 0 ? 0.1 : this.rush > 0 ? 1 : 0.2 + 0.7 * this.heat; }
  private up(slot: number): boolean { const { pose } = this.players[slot]; return pose !== 'ures' && pose !== 'ki'; }
  private get alive(): number[] { return this.players.flatMap((_, i) => (this.up(i) ? [i] : [])); }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.spots?.[slot] ?? 0, z: 0, angle: 0 }; }

  /** Aki kiesett, annak már nincs gombja: helyette trutyit dobálhat (`Match.trutyi`). */
  controls(slot: number): Controls | null { return this.players[slot].pose === 'ki' ? { stick: false, buttons: [] } : null; }

  press(slot: number): void {
    const p = this.players[slot];
    if (this.end >= 0) return;
    if (p.pose !== 'all') { p.early = this.clock; return; }
    this.set(p, 'ugrik');
    p.air = 0; p.hit = false;
    this.arena.emit({ type: 'jump', slot, cue: 'suhan' });
  }

  bot(slot: number): void {
    const me = this.bots[slot], p = this.players[slot], { rng } = this.arena;
    if (this.end >= 0 || !this.up(slot)) return;
    const mine = this.eyes.find((e) => e.phase === 'repul' && e.to === slot);
    if (mine && me.key !== mine.key) {
      me.key = mine.key;
      // Aki korán ugrik, a csúcson éri el, és bombát fejel. Ha elszámolja, már lefelé esik.
      const lead = rng.chance(me.cheek) ? 0.3 : 0.16, slip = hiba(this.arena, slot) * me.hand * (0.095 + 0.05 * this.heat + 0.009 * Math.min(14, this.rush)) * (rng.range(-1, 1) + rng.range(-1, 1) + rng.range(-1, 1));
      me.at = Math.max(rng.range(0.28, 0.4), mine.len - lead + slip);
    } else if (!mine) {
      // Akinek máshol jár az esze, a szomszédnak szánt szemre is rámozdul.
      const other = this.eyes.find((e) => e.phase === 'repul' && e.t < 0.02 && Math.abs(e.x1 - this.spots[slot]) < 4);
      if (other && other.key !== me.key) { me.key = other.key; if (rng.chance(me.daze * hiba(this.arena, slot))) this.press(slot); }
      return;
    }
    if (mine && mine.t >= me.at && p.pose === 'all') { me.at = Infinity; this.press(slot); }
  }

  step(dt: number): void {
    const { arena, players } = this;
    this.clock += dt;
    if (players.some((p, i) => (p.pose !== 'ures') !== arena.playing(i))) this.line();
    players.forEach((p, i) => this.move(p, i, dt));
    if (this.end < 0) {
      if (this.rush > 0 && !this.hurry) { this.hurry = true; arena.emit({ type: 'cue', slot: -1, cue: 'ding' }); }
      this.eyes.forEach((e, n) => this.fly(e, n, dt));
      if (this.alive.length <= 1 || this.clock >= TIMING.limit) this.finish();
    } else {
      this.end += dt;
      for (const e of this.eyes) e.t += dt;
      if (!this.paid && this.end >= 0.6) { this.paid = true; award(arena, this.points); }
      if (this.end >= TIMING.end) this.done = true;
    }
    this.place();
  }

  state(): SzemState {
    return {
      kind: 'szem', end: r(this.end), win: this.win, pose: this.players.map((p) => p.pose), eaten: this.players.map((p) => p.eaten),
      eyes: this.eyes.map((e) => ({ phase: e.phase, fajta: e.fajta, t: r(e.t), from: e.from, to: e.to, csel: e.csel, len: r(e.len), x0: r(e.x0), y0: r(e.y0), x1: r(e.x1), rise: r(e.rise), q: r(e.q) })),
    };
  }

  private set(p: Player, pose: Pose): void { p.pose = pose; p.t = 0; }
  private high(p: Player): number { const k = p.air / JUMP.air; return k < 1 ? 4 * JUMP.high * k * (1 - k) : 0; }

  private move(p: Player, slot: number, dt: number): void {
    const before = p.t;
    p.t += dt;
    p.air += dt;
    if (p.pose === 'ugrik' && p.air >= JUMP.air) { this.set(p, p.hit ? 'erkezik' : 'szedul'); if (!p.hit) this.arena.emit({ type: 'land', slot, cue: 'tikk' }); }
    else if (p.pose === 'erkezik' && p.t >= JUMP.land || p.pose === 'szedul' && p.t >= JUMP.miss) {
      this.set(p, 'all');
      if (this.clock - p.early <= BUFFER) this.press(slot);
    }
    else if (p.pose === 'nyel') {
      if (before < TIMING.gulp && p.t >= TIMING.gulp) this.arena.emit({ type: 'hit', slot, cue: 'puff' });
      if (before < TIMING.pop && p.t >= TIMING.pop) { p.eaten++; this.arena.emit({ type: 'cue', slot, cue: 'pukk' }); }
      if (p.t < TIMING.gag) return;
      if (p.eaten < FULL || this.end >= 0 || this.alive.length < 2) { this.set(p, 'all'); return; } // A kihirdetés alatt a győztes már nem dőlhet ki.
      this.set(p, 'ki');
      p.out = this.clock;
      this.firstOut = Math.min(this.firstOut, this.clock);
      this.arena.emit({ type: 'out', slot, cue: 'ki' });
    }
  }

  private fly(e: Eye & { key: number }, n: number, dt: number): void {
    e.t += dt;
    if (e.phase === 'var') {
      // Mindig marad, aki épp nem kap szemet, különben nem volna hová fejelni.
      if (e.t < TIMING.next && this.flights || n && (this.clock < (this.arena.mutans ? ZAPOR.jon : [0, TIMING.second, TIMING.third])[n] || this.alive.length < 2 * n + 1)) return;
      const to = this.choose(e);
      if (to >= 0) { Object.assign(e, { phase: 'cso', fajta: this.fajta(), t: 0, from: -1, to, csel: -1, x0: 0, y0: PIPE_Y, x1: this.spots[to], q: 0 }); this.players[to].visits++; }
    } else if (e.phase === 'cso') {
      if (!this.up(e.to)) this.enter(e, 'var');
      else if (e.t >= TIMING.peek) { this.launch(e, -1, e.to, 0, PIPE_Y, 0); this.arena.emit({ type: 'cue', slot: -1, cue: 'hopp' }); }
    } else if (e.phase === 'repul') {
      if (!this.up(e.to)) { const at = eyeAt(e, e.t), to = this.choose(e); if (to >= 0) this.launch(e, -2, to, at.x, at.y, 0); else this.enter(e, 'var'); return; }
      if (e.csel >= 0 && e.t >= e.len * FEINT.at) {
        const at = eyeAt(e, e.t), to = e.csel;
        e.csel = -1;
        if (this.free(e).includes(to)) { this.players[e.to].visits--; this.players[to].visits++; this.launch(e, -2, to, at.x, at.y, 0); this.arena.emit({ type: 'cue', slot: to, cue: 'csipp' }); return; }
      }
      const p = this.players[e.to], at = eyeAt(e, e.t), dx = Math.abs(at.x - e.x1);
      const touch = dx < RADIUS && at.y - Math.sqrt(RADIUS ** 2 - dx ** 2) <= TOPS[e.to] + this.high(p) + 0.001;
      if (touch && p.pose === 'ugrik' && p.air <= JUMP.up) this.head(e, p, at.x, at.y);
      else if (touch && p.pose === 'ugrik' || e.t >= e.len + (p.pose === 'all' ? GRACE : 0)) this.swallow(e, p, at.x, at.y);
    } else if (e.phase === 'nyel' && e.t >= TIMING.gulp) this.enter(e, 'var');
  }
  /** Az első szem mindig sima, utána kétszer ugyanaz sosem jön egymás után. */
  private fajta(): number {
    const { rng } = this.arena;
    if (!this.flights || this.rush > 0) return SIMA;
    if (this.clock > FAJTA.gyogyTol && this.gyogy < FAJTA.gyogyDb && this.alive.some((i) => this.players[i].eaten) && rng.chance(0.4)) { this.gyogy++; return this.regi = GYOGY; }
    return this.regi = rng.pick([SIMA, ALMOS, IDEGES].filter((f) => f !== this.regi));
  }
  private enter(e: Eye, phase: Eye['phase']): void { e.phase = phase; e.t = 0; }

  private head(e: Eye & { key: number }, p: Player, x: number, y: number): void {
    const slot = e.to, q = clamp01(p.air / (JUMP.up - 0.03)) ** 1.6;
    p.hit = true;
    // A gyógyszem egyszer hat: aki eltalálta, és volt mit, kiköp egyet.
    if (e.fajta === GYOGY && p.eaten) { p.eaten--; e.fajta = SIMA; this.arena.emit({ type: 'safe', slot, cue: 'cuppan' }); }
    const to = this.choose(e);
    this.arena.emit({ type: 'cue', slot, cue: q > 0.6 ? 'ding' : 'hopp' });
    this.players[to < 0 ? slot : to].visits++;
    this.launch(e, slot, to < 0 ? slot : to, x, y, q);
    if (to >= 0 && e.fajta !== IDEGES && this.clock > (this.arena.mutans ? ZAPOR.from : FEINT.from) && this.arena.rng.chance(this.arena.mutans ? ZAPOR.chance : FEINT.chance)) e.csel = this.choose(e);
  }
  private swallow(e: Eye, p: Player, x: number, y: number): void {
    this.set(p, 'nyel');
    p.last = this.clock;
    Object.assign(e, { phase: 'nyel', t: 0, x0: x, y0: y });
  }

  /** `q`: 0 magas ív, 1 lapos bomba. A csőből (`from` -1) pottyan, ha a levegőben fordult meg (-2), kicsit felkapja magát. */
  private launch(e: Eye & { key: number }, from: number, to: number, x0: number, y0: number, q: number): void {
    const drop = from < 0, len = (drop ? FLIGHT.drop : FLIGHT.lob + (FLIGHT.bomb - FLIGHT.lob) * q) * this.pace * (e.fajta === ALMOS ? FAJTA.almos : e.fajta === IDEGES ? FAJTA.ideges : 1);
    Object.assign(e, { phase: 'repul', t: 0, from, to, csel: -1, x0, y0, x1: this.spots[to], len, q, rise: from === -2 ? 1.1 : drop ? Math.max(0.3, (y0 - restY(to)) / 4) : 3.1 - 2.1 * q, key: ++this.flights });
  }

  /** Akihez most mehet: talpon van, nem nyel, és más szem sem tart felé. */
  private free(e: Eye): number[] {
    return this.alive.filter((i) => i !== e.to && this.players[i].pose !== 'nyel' && !this.eyes.some((o) => o !== e && o.to === i && (o.phase === 'repul' || o.phase === 'cso')));
  }
  /** Véletlen, de rövid távon is mindenkire egyformán jut. Egy emberhez egyszerre egy szem megy, és ha van más, nem oda vissza, ahonnan jött. -1: most senki sem szabad. */
  private choose(e: Eye): number {
    const { players, arena: { rng } } = this, free = this.free(e);
    const fresh = free.length > 1 ? free.filter((i) => i !== e.from) : free, least = Math.min(...fresh.map((i) => players[i].visits));
    const weights = fresh.map((i) => 0.35 ** (players[i].visits - least));
    let left = rng.next() * weights.reduce((a, b) => a + b, 0);
    return fresh.find((_, k) => (left -= weights[k]) < 0) ?? fresh[0] ?? -1;
  }

  /** Aki tovább bírta, jobb. A talpon maradtak közül, akiben kevesebb szem van, egyenlőnél, aki régebben nyelt, végül, akihez többször ment szem. */
  private rank(): (number | null)[] {
    const swallowed = (p: Player) => p.eaten + (p.pose === 'nyel' && p.t < TIMING.pop ? 1 : 0);
    return this.players.map((p) => (p.pose === 'ures' ? null : p.out < Infinity ? p.out - 1000 : -swallowed(p) - p.last / 1000 + p.visits / 1e6));
  }
  private finish(): void {
    const rank = this.rank(), best = Math.max(...rank.map((v) => v ?? -Infinity));
    this.end = 0;
    this.points = beaten(rank);
    this.win = rank.flatMap((v, i) => (v === best ? [i] : []));
    for (const e of this.eyes) if (e.phase === 'repul') { const at = eyeAt(e, e.t); Object.assign(e, { phase: 'el', t: 0, x0: at.x, y0: at.y }); } else if (e.phase !== 'nyel') this.enter(e, 'var');
  }

  /** Ki hol áll. Aki menet közben ül be, a legrosszabbul állóval egy szintről indul, de nem egy hajszálra a kieséstől. */
  private line(): void {
    const { arena, players } = this, count = arena.actors.filter((_, i) => arena.playing(i)).length;
    const worst = Math.min(FULL - 1, Math.max(0, ...players.map((p) => (p.pose === 'ures' ? 0 : p.eaten)))), visits = Math.min(...players.filter((p) => p.pose !== 'ures').map((p) => p.visits), Infinity);
    this.spots = lineup(arena, count > 5 ? 2.6 : count > 4 ? 3.1 : 3.7);
    players.forEach((p, i) => {
      if (!arena.playing(i)) p.pose = 'ures';
      else if (p.pose === 'ures') Object.assign(p, { pose: 'all', t: 0, air: 9, eaten: worst, last: this.clock, out: Infinity, visits: Number.isFinite(visits) ? visits : 0 });
    });
    for (const e of this.eyes) if (e.to >= 0 && e.phase !== 'nyel') e.x1 = this.spots[e.to];
  }

  /** Mindenki azt a szemet nézi, amelyik hozzá jön, vagy ami a legközelebb van. */
  private place(): void {
    const flying = this.eyes.filter((e) => e.phase === 'repul' || e.phase === 'cso').map((e) => ({ to: e.to, x: e.phase === 'cso' ? 0 : eyeAt(e, e.t).x }));
    this.arena.actors.forEach((a, i) => {
      const p = this.players[i];
      if (p.pose === 'ures') return;
      const own = flying.find((e) => e.to === i), near = own ?? flying.sort((x, y) => Math.abs(x.x - this.spots[i]) - Math.abs(y.x - this.spots[i]))[0];
      a.x = this.spots[i]; a.y = this.high(p); a.z = 0;
      a.vx = a.vy = a.vz = 0;
      a.grounded = a.y <= 0;
      a.angle = !near || this.end >= 0 || p.pose === 'nyel' || p.pose === 'ki' ? 0 : Math.max(-0.7, Math.min(0.7, (near.x - a.x) * 0.13));
    });
  }
}
const r = (n: number) => Math.round(n * 1000) / 1000;
