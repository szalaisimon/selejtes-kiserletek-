import { playerScale } from '../shared/modes.ts';
import { Actor, NO_MODIFIERS } from '../game/actor.ts';
import { ARENAS, type Arena } from '../game/arenas.ts';
import { aimAssist } from '../game/aim.ts';
import { collideActors } from '../game/contact.ts';
import {
  Barrel, Bumper, Fan, IceField, Magnet, Mine, Saw, Spring, Vent, type Ctx, type Element, type ElementEvent, type ElementState,
} from '../game/elements.ts';
import { Item, reachable } from '../game/item.ts';
import { groundAt, type Level } from '../game/level.ts';
import { Rng } from '../game/rng.ts';
import { Sweeper } from '../game/sweeper.ts';
import { RULES, type ExtraState } from '../minigames/index.ts';
import type { Rules } from '../minigames/rules.ts';
import { findMode, MODES, type Controls, type ElementSpec, type Mode } from '../shared/modes.ts';
import { MAX_PLAYERS, type Action, type FigureState, type ItemState, type WorldEvent } from '../shared/protocol.ts';
import { newMind, think, type Mind } from './bots.ts';

const HIT_CREDIT_SECONDS = 3;
const ITEM_RESPAWN = 1.5;
const SURVIVAL_POINTS = 10;
const DROP_HEIGHT = 5;
const PROTECT_SECONDS = 1.3;
/** Amelyik mutáció a figurák testét rontja el, nem a szabályt. */
const MUTANS_TEST: Readonly<Record<string, Partial<Actor['mods']>>> = { korong: { grip: 0.32 } };

interface Seat {
  seq: number; bot: boolean;
  /** Üres hely: se ember, se bot nem játszik rajta. */
  out: boolean;
  score: number; falls: number;
  falling: boolean;
  lastHitBy: number; lastHitAge: number;
  /** Visszatérés után ennyi ideig nem lökhető. */
  protect: number;
  /** Nyomva tartja a `hold` gombot. */
  held: boolean;
  /** Ennyi mp múlva dönt újra a bot. */
  botTimer: number;
  mind: Mind;
}

/** Egy minijáték világa a közös mechanikákból (`src/game`). Nem tud sem a hálózatról, sem a megjelenítésről. */
export class World {
  level: Level = { blocks: [], killY: -14 };
  /** Saját színpadon nincs. */
  arena: Arena | null = ARENAS.labor;
  elements: Element[] = [];
  ice: IceField | null = null;
  /** A minijáték saját szabályai, ha vannak. */
  rules: Rules<ExtraState> | null = null;
  private fx: ElementEvent[] = [];
  readonly actors = Array.from({ length: MAX_PLAYERS }, () => new Actor());
  readonly seats: Seat[] = this.actors.map(() => (
    { seq: 0, bot: true, out: false, score: 0, falls: 0, falling: false, lastHitBy: -1, lastHitAge: 0, protect: 0, held: false, botTimer: 0, mind: newMind() }));
  mode: Mode = MODES[0];
  items: Item[] = [];
  readonly sweeper = new Sweeper();
  /** Helyenként az életek a döntőben. A játszma állítja be a `setMode` előtt. */
  finalId:import('../shared/dontok.ts').FinalId='szalag';
  lives: number[] = Array(MAX_PLAYERS).fill(4);
  /** A gépi játékosok ügyessége helyenként: 0 könnyű, 1 közepes, 2 nehéz. */
  readonly skill: (0 | 1 | 2)[] = Array(MAX_PLAYERS).fill(1);
  /** Ennyi mp múlva tér vissza egy leesett tárgy; 0, ha játékban van. */
  itemTimers: number[] = [];
  private events: WorldEvent[] = [];
  readonly rng: Rng;

  constructor(seed = Date.now(), mode: string = MODES[0].id) {
    this.rng = new Rng(seed);
    this.setMode(mode);
  }

  /** Új próbajáték, nulláról. Ismeretlen azonosítónál nem történik semmi. */
  /** `mutans`: a játék elfajzott változata indul (`MUTACIOK`). */
  setMode(id: string, practice = false, mutans = false): boolean {
    const mode = findMode(id);
    if (!mode) return false;
    const keepHold = this.mode.id === id && mode.controls.buttons.some((b) => b.action === 'hold');
    if (!keepHold) for (const seat of this.seats) seat.held = false;
    this.events = [];
    for (const a of this.actors) a.drainEvents();
    this.mode = mode;
    this.arena = mode.arena && ARENAS[mode.arena];
    this.ice = this.arena && !this.arena.blocks.length ? new IceField() : null;
    this.level = { blocks: this.ice?.blocks() ?? this.arena?.blocks.map((b) => ({ ...b })) ?? [], killY: -14 };
    this.elements = (mode.elements ?? []).map(build);
    this.fx = [];
    this.items = Array.from({ length: mode.items }, () => new Item());
    this.itemTimers = this.items.map(() => 0);
    this.items.forEach((_, i) => this.spawnItem(i));
    this.sweeper.reset(0, this.rng.range(0, Math.PI * 2));
    this.rules = mode.rules ? RULES[mode.rules]({
      finalId:this.finalId, practice, mutans, actors: this.actors, rng: this.rng, inPlay: this.inPlay,
      playing: (i) => !this.seats[i].out, isBot: (i) => this.seats[i].bot, holding: (i) => this.seats[i].held, hold: (i, on) => { this.seats[i].held = on; },
      stick: (i) => ({ x: this.actors[i].wishX, z: this.actors[i].wishZ }), steer: (i, x, z) => this.actors[i].move(x, z),
      ground: (r) => { const b = this.level.blocks[0]; if (b?.shape === 'disc') b.r = r; }, revive: (i) => this.spawn(i),
      skill: (i) => this.skill[i], lives: (i) => this.lives[i], score: (i, points) => { this.seats[i].score = mode.id === 'vagas' ? Math.round((this.seats[i].score + points) * 100) / 100 : this.seats[i].score + points; }, emit: (e) => { this.events.push(e); },
    }) : null;
    const size = playerScale(mode.id, this.seats.filter(s => !s.out).length);
    this.actors.forEach((a, i) => { a.move(0, 0); a.mods = { ...NO_MODIFIERS, size, grip: mode.grip ?? 1, ...mode.mods, ...(mutans ? MUTANS_TEST[mode.id] : null) }; this.seats[i].score = this.startScore; this.seats[i].falls = 0; this.seats[i].mind = newMind(); this.spawn(i); });
    return true;
  }

  private get startScore(): number { return this.mode.score === 'tuleles' ? SURVIVAL_POINTS : 0; }

  setMove(slot: number, x: number, y: number): void {
    if (!this.mode.controls.stick) return;
    const a = (this.rules?.yaw ?? 0) * Math.PI / 180, sin = Math.sin(a), cos = Math.cos(a);
    this.actors[slot].move(x * cos + y * sin, y * cos - x * sin);
  }

  press(slot: number, action: Action, seq: number, late = 0): void {
    this.seats[slot].seq = seq;
    if (action === 'hold' && this.inPlay(slot) && this.controls(slot).buttons.some((b) => b.action === action)) this.seats[slot].held = true;
    this.act(slot, action, late);
  }
  release(slot: number, action: Action, late = 0): void {
    if (action === 'jump') this.actors[slot].releaseJump();
    if (action === 'hold') this.seats[slot].held = false;
    this.rules?.release?.(slot, action, late);
  }
  /** Vége, mielőtt az idő letelt volna. */
  get done(): boolean { return this.rules?.done ?? false; }
  extra(): ExtraState | null { return this.rules?.state() ?? null; }

  setBot(slot: number, bot: boolean): void {
    if (this.seats[slot].bot === bot) return;
    this.seats[slot].bot = bot;
    this.seats[slot].held = false;
    this.actors[slot].move(0, 0);
  }

  /** Új ember kapja meg a helyet, ezért tiszta lappal indul. */
  resetSlot(slot: number): void {
    this.drop(slot);
    this.seats[slot].score = this.startScore;
    this.seats[slot].falls = 0;
    this.seats[slot].seq = 0;
    this.seats[slot].out = false;
    this.seats[slot].held = false;
    this.actors[slot].move(0, 0);
    this.actors[slot].drainEvents();
    this.spawn(slot);
    this.rules?.belep?.(slot);
  }

  step(dt: number): WorldEvent[] {
    if (this.arena) this.physics(dt);
    else this.seats.forEach((s, i) => { if (s.bot && !s.out) this.rules?.bot?.(i, dt); });
    this.rules?.step(dt);
    // Saját színpadon a szabályok írják a helyet: az áthelyezés nem mozgás, a kijelző ne becsülje előre.
    if (!this.arena) for (const a of this.actors) if (Math.hypot(a.vx, a.vz) > 30) a.vx = a.vz = 0;
    const events = this.events;
    this.events = [];
    return events;
  }

  /** A közös pályák mechanikája: mozgás, ütközés, pályaelemek, tárgyak. */
  private physics(dt: number): void {
    this.actors.forEach((a, i) => {
      const seat = this.seats[i];
      if (seat.out) return;
      if (seat.bot) { if (this.rules?.bot) this.rules.bot(i, dt); else think(this, i, dt); }
      seat.lastHitAge += dt;
      if (seat.protect > 0) { seat.protect -= dt; a.guard = Math.max(a.guard, seat.protect); }
      if (this.rules?.parked?.(i)) return;
      a.step(dt, this.level);
      for (const e of a.drainEvents()) if (!seat.falling || e !== 'land') this.events.push({ type: e, slot: i });
      if (!seat.falling && a.y < -0.6) this.fell(i);
      if (a.y < this.level.killY && !this.rules?.parked) this.respawn(i);
    });
    const inPlay = this.inPlay;
    for (const c of collideActors(this.actors, inPlay)) {
      this.blame(c.on, c.by);
      if (c.type === 'push') continue;
      this.struck(c.on, c.by);
      if (c.type === 'clash') { this.blame(c.by, c.on); this.struck(c.by, c.on); }
    }
    const ctx: Ctx = {
      dt, level: this.level, actors: this.actors, active: inPlay, rng: this.rng,
      emit: (e) => this.fx.push(e),
      struck: (slot, by) => { if (by !== undefined && by !== slot) this.blame(slot, by); this.struck(slot); },
    };
    for (const e of this.elements) {
      if (e instanceof Barrel) e.step(ctx, this.elements);
      else e.step(ctx);
    }
    if (this.ice) {
      this.ice.step(dt, this.actors, inPlay);
      this.level.blocks = this.ice.blocks();
    }
    if (this.mode.sweeper) {
      for (const { slot, cleared } of this.sweeper.step(dt, this.actors, (i) => inPlay(i) && this.actors[i].stun <= 0)) {
        if (cleared) this.seats[slot].score++;
        this.events.push({ type: cleared ? 'score' : 'hit', slot });
      }
    }
    this.items.forEach((item, i) => {
      if (this.itemTimers[i] > 0) {
        this.itemTimers[i] -= dt;
        if (this.itemTimers[i] <= 0) this.spawnItem(i);
        return;
      }
      item.step(dt, this.level, this.actors);
      const by = item.thrownBy, on = item.hit(this.actors, inPlay);
      if (on >= 0) { this.blame(on, by); this.struck(on, by); }
      if (item.y < this.level.killY) this.itemTimers[i] = ITEM_RESPAWN;
    });
  }

  snapshot(): FigureState[] {
    return this.actors.map((a, i) => ({
      // Becsapódáskor állnak, ezért a kijelző se becsülje előre a mozgásukat.
      x: r(a.x), y: r(a.y), z: r(a.z), vx: a.freeze > 0 ? 0 : r(a.vx), vy: r(a.vy), vz: a.freeze > 0 ? 0 : r(a.vz), angle: r(a.angle),
      seq: this.seats[i].seq, bot: this.seats[i].bot, out: this.seats[i].out, score: this.seats[i].score,
      air: !a.grounded, stunned: a.stun > 0, carrying: this.held(i) !== undefined || !!this.rules?.carrying?.(i), safe: this.seats[i].protect > 0,
    }));
  }
  itemSnapshot(): (ItemState | null)[] {
    return this.items.map((it, i) => (this.itemTimers[i] > 0 ? null
      : { x: r(it.x), y: r(it.y), z: r(it.z), vx: r(it.vx), vz: r(it.vz), holder: it.holder }));
  }

  elementSnapshot(): ElementState[] {
    return this.elements.map((e) => { const s = e.state(); return { ...s, x: r(s.x), z: r(s.z), angle: r(s.angle), s: r(s.s) }; });
  }
  iceSnapshot(): string {
    const code = { ep: 0, repedt: 1, torott: 2, nincs: 3 };
    return this.ice ? this.ice.tiles.map((_, i) => code[this.ice!.stateOf(i)]).join('') : '';
  }
  drainFx(): ElementEvent[] {
    const fx = this.fx;
    this.fx = [];
    return fx;
  }

  /** Távolság a peremtől, kint negatív. */
  edge(x: number, z: number): number {
    const b = this.level.blocks[0];
    return this.arena?.id === 'korong' && b?.shape === 'disc' ? b.r - Math.hypot(x, z) : this.arena?.edge(x, z) ?? 0;
  }
  readonly inPlay = (i: number): boolean => !this.seats[i].falling && !this.seats[i].out;
  held(slot: number): Item | undefined { return this.items.find((it) => it.holder === slot); }
  private drop(slot: number): void { this.held(slot)?.drop(); }

  /** Amit ez a játékos most nyomhat. */
  controls(slot: number): Controls { return this.rules?.controls?.(slot) ?? this.mode.controls; }

  /** Egy gombnyomás hatása, embertől és bottól egyformán. */
  act(slot: number, action: Action, late = 0): void {
    if (!this.controls(slot).buttons.some((b) => b.action === action)) return;
    const a = this.actors[slot];
    // A kiesett gombját is megkapják a szabályok, de a figura nem mozdul tőle.
    if (this.rules?.parked?.(slot) && !this.seats[slot].out) { this.rules.press?.(slot, action, late); return; }
    if (!this.inPlay(slot)) return;
    this.rules?.press?.(slot, action, late);
    if (!this.arena) return;
    if (action === 'jump') a.jump();
    else if (action === 'dash') a.dash(this.assist(slot, 4, 0.7));
    else if (action === 'grab' && a.stun <= 0) {
      const held = this.held(slot);
      if (held) { a.angle = this.assist(slot, 9, 0.4); held.throwFrom(a, slot); this.events.push({ type: 'throw', slot }); return; }
      const free = this.items.filter((_, i) => this.itemTimers[i] <= 0);
      const item = reachable(a, free);
      if (item) { item.holder = slot; item.thrownBy = -1; this.events.push({ type: 'grab', slot }); }
    }
  }

  /** Célzássegítés embereknek: ujjal nem lehet pontosan célozni, ezért a közeli ellenfélre igazít. */
  private assist(slot: number, range: number, cone: number): number {
    const a = this.actors[slot];
    if (this.seats[slot].bot) return a.heading;
    return aimAssist(a, a.heading, this.actors.filter((_, i) => i !== slot && this.inPlay(i)), range, cone);
  }

  /** Ha most leesne, ő kapná érte a pontot. */
  private blame(on: number, by: number): void {
    this.seats[on].lastHitBy = by;
    this.seats[on].lastHitAge = 0;
  }
  /** Rendes találat: elejti, amit cipel, és a kijelző meg a telefon is jelzi. */
  private struck(slot: number, by?: number): void {
    this.drop(slot);
    this.rules?.struck?.(slot);
    this.events.push(by === undefined ? { type: 'hit', slot } : { type: 'hit', slot, by });
  }

  private fell(slot: number): void {
    const seat = this.seats[slot];
    seat.falling = true;
    seat.falls++;
    this.drop(slot);
    if (!this.rules?.parked) this.events.push({ type: 'fell', slot }); // A kieséses játék maga jelzi.
    this.rules?.fell?.(slot);
    if (this.mode.score === 'tuleles') seat.score = Math.max(0, seat.score - 1);
    if (this.mode.score === 'lelokes' && seat.lastHitBy >= 0 && seat.lastHitBy !== slot && seat.lastHitAge < HIT_CREDIT_SECONDS) {
      this.seats[seat.lastHitBy].score++;
      this.events.push({ type: 'score', slot: seat.lastHitBy });
    }
  }

  private spawn(slot: number): void {
    // Jégen a hely már beszakadhatott, ilyenkor a legközelebbi ép tábla jön.
    const own = this.rules?.spawn?.(slot), want = own ?? this.arena?.spawns[slot] ?? { x: 0, z: 0 };
    const ok = (p: { x: number; z: number }) => groundAt(this.level, p.x, p.z, 0.1) !== null;
    const { x, z } = ok(want) || !this.ice ? want
      : this.ice.tiles.filter((t) => t.gone <= 0 && t.wear < 0.3).sort((a, b) => dist(a, want) - dist(b, want))[0] ?? want;
    const facing = own ? own.angle : this.mode.sweeper || !this.arena ? 0 : Math.atan2(-x, -z); // Söprögetőben a kamera felé néznek.
    this.actors[slot].place(x, 0, z, facing);
    this.seats[slot].falling = false;
    this.seats[slot].lastHitBy = -1;
    this.seats[slot].protect = 0;
  }

  /** Fentről pottyan vissza, és egy pillanatig védett, hogy ne lehessen rögtön újra lelökni. */
  private respawn(slot: number): void {
    this.spawn(slot);
    this.actors[slot].y = DROP_HEIGHT;
    this.actors[slot].grounded = false;
    this.seats[slot].protect = PROTECT_SECONDS;
  }

  private spawnItem(i: number): void {
    const { x, z } = this.arena!.spot(this.rng);
    this.items[i].place(x, 9, z);
    this.itemTimers[i] = 0;
  }
}
const r = (n: number) => Math.round(n * 1000) / 1000;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

function build(e: ElementSpec): Element {
  switch (e.kind) {
    case 'bumper': return new Bumper(e.x, e.z);
    case 'rugo': return new Spring(e.x, e.z);
    case 'hordo': return new Barrel(e.x, e.z);
    case 'gozfuvoka': return new Vent(e.x, e.z, e.delay);
    case 'magnes': return new Magnet(e.x, e.z);
    case 'ventilator': return new Fan(e.x, e.z, e.angle ?? 0, 0.5);
    case 'akna': return new Mine(e.x, e.z);
    case 'fureszlap': return new Saw(e, e.to ?? { x: -e.x, z: -e.z });
  }
}
