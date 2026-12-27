import type { Actor } from '../../game/actor.ts';
import { ARENAS } from '../../game/arenas.ts';
import { Balance } from '../../game/balance.ts';
import { groundAt, wallPush, type Block, type Level } from '../../game/level.ts';
import type { Arena, Rules } from '../rules.ts';
import { BOX, CRATES, DROP, LIMIT, SHELF, type SzallitasState } from './state.ts';

export const TUNE = {
  wobble: 1.45,
  /** Szalagra lépve ekkora része érződik a sodrásnak. */
  belt: 0.4,
  /** Teherrel lassabb: aki üres kézzel jön, utoléri. */
  drag: 2.5,
  /** Ennyivel a pult előtt már megkapja a mintát. */
  reach: 0.45,
  /** Felvétel után ennyi ideig gyengébben billen, hogy meg lehessen fordulni vele. */
  settle: 0.5, settleKick: 0.35,
  /** Ennél nagyobb sebességugrás egy lépésben már ütközés, ennyit futással nem lehet elérni. */
  bump: 2.2,
  /** Az ütközés billentése. A koccanás alig számít, a teljes sebességű nekimenés borít. A láda enyhébben bünteti a figyelmetlent. */
  ram: 4.2, soft: 2, crate: 0.5,
  /** Ekkorától jelzi a képernyő és a telefon is. */
  loud: 3.4,
  /** Ennyi ideig marad a leadó egy helyen, majd ennyi idő alatt csúszik át. */
  stay: 7, slide: 1.6,
  /** A botok ilyen messziről és ennyire széles ívben kerülnek ki mást, és ennyi eséllyel mennek neki valakinek. */
  see: 6, wide: 2, hunt: 0.2,
};

const box = (x: number, z: number, d = BOX): Block => ({ shape: 'box', x, z, w: BOX, d, top: BOX, height: BOX });
const TOP = SHELF.z[0], BOTTOM = SHELF.z[SHELF.z.length - 1];
const COUNTER = box(SHELF.x, (TOP + BOTTOM) / 2, BOTTOM - TOP + BOX);
const OBSTACLES = [COUNTER, ...CRATES.map((c) => box(c.x, c.z))];
const TABLE: Level = { blocks: ARENAS.menza.blocks, killY: -14 };

const SPAWNS = [4, 6].flatMap((x) => [-2.1, 0, 2.1].map((z) => ({ x, z })));

interface Carrier {
  load: Balance | null;
  settle: number;
  /** Az előző lépés sebessége és a szalag sodrása, ebből lesz a gyorsulás. */
  vx: number; vz: number; flow: number;
  /** Az utolsó ütközés óta eltelt idő. */
  bumped: number;
}
interface Bot {
  wait: number;
  /** Ahová tart, és amilyen tempóban. */
  x: number; z: number; pace: number;
  /** A joystick most, lágyan követi a szándékot. */
  sx: number; sz: number;
  /** Erre az útra szóló döntések. */
  trip: number; rush: boolean; belt: boolean; side: number;
  prey: number; hunt: number;
  stuck: number; dodge: number;
}

/** Billegő minták a pultról a leadóra: aki kapkod, vagy akinek nekimennek, az elejti. */
export class Szallitas implements Rules<SzallitasState> {
  readonly done = false;
  private time = 0;
  private readonly first: number;
  private readonly carriers: Carrier[];
  private readonly bots: Bot[];

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena;
    this.first = rng.chance(0.5) ? 1 : -1;
    this.carriers = actors.map(() => ({ load: null, settle: 0, vx: 0, vz: 0, flow: 0, bumped: 9 }));
    this.bots = actors.map(() => ({ wait: rng.range(0, 0.4), x: 0, z: 0, pace: 0, sx: 0, sz: 0, trip: -1, rush: false, belt: false, side: 0, prey: -1, hunt: 0, stuck: 0, dodge: 0 }));
  }

  /** Egy helyben áll, majd lassan átcsúszik: aki már majdnem odaért, az sem marad le róla. */
  private get dropZ(): number {
    const period = TUNE.stay + TUNE.slide, turn = Math.floor(this.time / period), k = Math.max(0, (this.time % period) - TUNE.stay) / TUNE.slide;
    const from = (turn % 2 ? -1 : 1) * this.first * DROP.side;
    return from * (1 - 2 * k * k * (3 - 2 * k));
  }

  step(dt: number): void {
    this.time += dt;
    const { actors, inPlay } = this.arena, dropZ = this.dropZ;
    actors.forEach((a, i) => {
      const c = this.carriers[i];
      c.bumped += dt;
      if (!inPlay(i)) { this.remember(c, a, 0); return; }
      if (c.load) { const keep = Math.exp(-TUNE.drag * dt); a.vx *= keep; a.vz *= keep; }
      let wall = false;
      for (const b of OBSTACLES) wall = push(a, b) || wall;
      if (c.load) this.wobble(i, dt, wall);
      else if (a.grounded && wallPush(COUNTER, a.x, a.z, a.radius + TUNE.reach)) {
        c.load = new Balance(TUNE.wobble, LIMIT);
        c.settle = TUNE.settle;
        this.arena.emit({ type: 'grab', slot: i });
      }
      if (c.load && a.y < 1 && Math.abs(a.x - DROP.x) < DROP.half + 0.1 && Math.abs(a.z - dropZ) < DROP.half + 0.1) {
        c.load = null;
        this.arena.score(i, 1);
        this.arena.emit({ type: 'deliver', slot: i });
        this.arena.emit({ type: 'score', slot: i, points: 1 });
      }
      this.remember(c, a, flowAt(a));
    });
  }

  private remember(c: Carrier, a: Actor, flow: number): void { c.vx = a.vx; c.vz = a.vz; c.flow = flow; }

  private wobble(slot: number, dt: number, wall: boolean): void {
    const a = this.arena.actors[slot], c = this.carriers[slot], load = c.load!;
    c.settle -= dt;
    const flow = (flowAt(a) - c.flow) * TUNE.belt, dx = a.vx - c.vx + flow, dz = a.vz - c.vz, jolt = Math.hypot(a.vx - c.vx, dz);
    if (c.settle > 0) load.step(dt, (dx / dt) * TUNE.settleKick, (dz / dt) * TUNE.settleKick);
    else if (jolt > TUNE.bump * Math.max(1, a.mods.speed)) {
      const k = TUNE.ram * (wall ? TUNE.crate : 1) * (1 - TUNE.soft / jolt);
      load.knock(dx * k, dz * k);
      load.step(dt, 0, 0);
      if (jolt > TUNE.loud && c.bumped > 0.5) { c.bumped = 0; this.arena.emit({ type: 'hit', slot, by: wall ? undefined : this.nearest(slot, 2.4) }); }
    } else load.step(dt, dx / dt, dz / dt);
    if (load.fallen) this.lose(slot);
  }

  private lose(slot: number): void {
    const c = this.carriers[slot];
    if (!c.load) return;
    c.load = null;
    this.arena.emit({ type: 'drop', slot });
  }
  struck(slot: number): void { this.lose(slot); }
  fell(slot: number): void { this.lose(slot); }
  carrying(slot: number): boolean { return this.carriers[slot].load !== null; }

  /** A leadó felől indulnak, így az első futam rögtön megmutatja, hol a pult. Visszatéréskor olyan helyre pottyan, ahol épp nem áll senki. */
  spawn(slot: number): { x: number; z: number; angle: number } {
    const { actors, inPlay } = this.arena;
    this.carriers[slot].load = null; // Aki most ül le, ne örököljön mintát a leadó mellett.
    const free = (p: { x: number; z: number }) => actors.every((o, i) => i === slot || !inPlay(i) || Math.hypot(o.x - p.x, o.z - p.z) > 2);
    const at = this.time > 0 && !free(SPAWNS[slot]) ? SPAWNS.find(free) ?? SPAWNS[slot] : SPAWNS[slot];
    return { ...at, angle: -Math.PI / 2 };
  }

  state(): SzallitasState {
    return { kind: 'szallitas', dropZ: round(this.dropZ), loads: this.carriers.map(({ load }) => (load ? [round(load.leanX), round(load.leanZ)] : null)) };
  }

  private nearest(slot: number, range: number): number | undefined {
    const { actors, inPlay } = this.arena, me = actors[slot];
    let best: number | undefined, d = range;
    actors.forEach((o, i) => { const n = Math.hypot(o.x - me.x, o.z - me.z); if (i !== slot && inPlay(i) && n < d) { d = n; best = i; } });
    return best;
  }

  // --- Botok ---

  bot(slot: number, dt: number): void {
    const me = this.arena.actors[slot], b = this.bots[slot], load = this.carriers[slot].load, rng = this.arena.rng;
    if (!this.arena.inPlay(slot)) { me.move(0, 0); b.sx = b.sz = 0; return; }
    b.wait -= dt; b.hunt -= dt; b.dodge -= dt;
    if (b.wait <= 0) { b.wait = rng.range(0.1, 0.24); this.decide(slot); }
    let wx = b.x, wz = b.z;
    // Belelép a dőlésbe, és közben lassít: így menthető meg a minta.
    if (load && load.danger > 0.4 && !b.rush) { wx = wx * 0.6 + load.leanX * 0.7; wz = wz * 0.6 + load.leanZ * 0.7; }
    const k = 1 - Math.exp(-(load ? 6 : 13) * dt);
    b.sx += (wx - b.sx) * k; b.sz += (wz - b.sz) * k;
    me.move(b.sx, b.sz);
  }

  private decide(slot: number): void {
    const { actors, inPlay, rng } = this.arena, me = actors[slot], b = this.bots[slot], load = this.carriers[slot].load;
    const trip = load ? 1 : 0;
    if (trip !== b.trip) { // Új út: most dönti el, siet-e, és merre megy.
      b.trip = trip;
      b.rush = rng.chance(0.2);
      b.pace = b.rush ? 1 : rng.range(0.62, 0.85);
      b.belt = rng.chance(load ? 0.15 : 0.6); // Üresen a szalag hazáig visz.
      b.side = rng.range(-2, 2);
      b.prey = !load && rng.chance(TUNE.hunt) ? -2 : -1;
    }
    let gx: number, gz: number, pace = load ? b.pace : 0.95;
    if (load) {
      gx = DROP.x - 0.6; gz = this.dropZ + b.side * 0.3;
      if (b.belt && me.x < 1.5) { gx = 2.8; gz = -4.2; }
    } else {
      gx = SHELF.x; gz = b.side;
      if (b.belt && me.x > -4) { gx = -5; gz = 4.3; }
      // Aki épp szembejön egy mintával, annak néha direkt nekimegy.
      if (b.prey === -2) {
        const i = actors.findIndex((o, j) => j !== slot && inPlay(j) && this.carriers[j].load && Math.hypot(o.x - me.x, o.z - me.z) < 5.5 && Math.abs(o.x) < 5);
        if (i >= 0) { b.prey = i; b.hunt = 1.4; }
      }
      const prey = actors[b.prey];
      if (prey) {
        if (b.hunt <= 0 || !inPlay(b.prey) || !this.carriers[b.prey].load) b.prey = -1;
        else { const lead = Math.min(0.6, Math.hypot(prey.x - me.x, prey.z - me.z) / 9); gx = prey.x + prey.vx * lead; gz = prey.z + prey.vz * lead; pace = 1; }
      }
    }
    b.stuck = me.speed < 1 ? b.stuck + b.wait : 0;
    if (b.stuck > 0.6) { b.stuck = 0; b.dodge = 0.45; b.x = rng.range(-1, 1); b.z = rng.range(-1, 1); }
    if (b.dodge > 0) return;
    const t = this.route(slot, gx, gz, b.prey >= 0) + rng.range(-0.12, 0.12);
    // Kanyarban lassít.
    if (load && !b.rush && me.speed > 1) pace *= 1 - 0.4 * Math.min(1, Math.abs(wrap(t - Math.atan2(me.vx, me.vz))));
    b.x = Math.sin(t) * pace; b.z = Math.cos(t) * pace;
  }

  /** Irány a cél felé. Ha láda vagy valaki más áll az útban, a közelebbi oldalán, érintőlegesen kerüli ki. */
  private route(slot: number, gx: number, gz: number, hunting = false): number {
    const { actors, inPlay } = this.arena, me = actors[slot];
    const dx = gx - me.x, dz = gz - me.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far;
    let near = far, turn = 0;
    const avoid = (x: number, z: number, r: number) => {
      const ox = x - me.x, oz = z - me.z, along = ox * ux + oz * uz, side = ox * uz - oz * ux;
      if (along <= 0 || along > near || Math.abs(side) >= r) return;
      const d = Math.hypot(ox, oz), miss = Math.asin(Math.min(1, r / Math.max(d, 0.01)));
      let way = side > 0 ? -1 : 1; // Pozitív szög a +X felé eső oldal.
      const t = Math.atan2(ox, oz), out = (w: number) => Math.abs(me.z + Math.cos(t + w * miss) * (d + 0.5)) > 5.7;
      if (out(way)) way = -way;
      near = along; turn = wrap(t + way * miss - Math.atan2(dx, dz));
    };
    for (const c of CRATES) avoid(c.x, c.z, 1.75);
    // A többieket az addig megtett útjukkal együtt nézi, de csak a közelieket.
    if (!hunting) actors.forEach((o, i) => {
      if (i === slot || !inPlay(i)) return;
      const eta = Math.min(0.5, Math.hypot(o.x - me.x, o.z - me.z) / 12);
      if (Math.hypot(o.x - me.x, o.z - me.z) < TUNE.see) avoid(o.x + o.vx * eta, o.z + o.vz * eta, TUNE.wide);
    });
    return Math.atan2(dx, dz) + turn;
  }
}

const flowAt = (a: Actor): number => (a.grounded ? groundAt(TABLE, a.x, a.z, a.y + 0.3)?.flow?.x ?? 0 : 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Kitolás a ládából, a falra merőleges sebesség elvész. Visszatér: hozzáért-e. */
function push(a: Actor, b: Block): boolean {
  const p = a.y > b.top ? null : wallPush(b, a.x, a.z, a.radius);
  if (!p) return false;
  a.x += p.nx * p.depth; a.z += p.nz * p.depth;
  const into = a.vx * p.nx + a.vz * p.nz;
  if (into < 0) { a.vx -= p.nx * into; a.vz -= p.nz * into; }
  return true;
}
