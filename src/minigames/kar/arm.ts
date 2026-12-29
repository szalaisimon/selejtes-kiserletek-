import type { Rng } from '../../game/rng.ts';
import { smooth } from '../kozos.ts';
import { PROGRAMOK, TOP } from './state.ts';

const TURN = Math.PI * 2;
/**
 * A legnagyobb ugrás kb. 0,56 mp-ig van a kar fölött (`HEIGHT`). Ebbe bele kell férnie annak, amíg a kar elhalad a figura alatt,
 * és maradnia kell legalább 0,3 mp-nek az időzítésre. Ebből jön ki a legkisebb tempó, amivel valaki alatt átmehet (`SLOW`).
 */
export const RING = 6.1, HEIGHT = 0.75;
/** A kar és a láb félszélessége együtt: ekkora szögben éri el azt, aki a `RING` körön áll. */
export const TOUCH = 0.6 / RING;
export const SLOW = 1.2;

export const TEMPO = {
  /** A menet elején ennyi mp alatt lódul meg, álló helyzetből. */
  windup: 2.8,
  /** Ennyivel a váltás előtt fordul el a gomb. */
  warn: 1,
  /** Ennyi mp alatt vált. Gyorsulni lassabban gyorsul, mint ahogy lassul. */
  up: 1.5, down: 1.1,
  /** Megállás és újraindulás, radián/mp². */
  brake: 2,
  /** Ennyit áll, mielőtt újra elindul. */
  rest: 1.3,
};

/**
 * Roham: `after` mp után nincs több lassítás, a kar megállás nélkül gyorsul. A `top` tempónál a kar gyorsabban ér körbe, mint amennyi ideig
 * bárki a levegőben tud maradni, ezért minden menetnek biztosan vége lesz, és senki sem marad le az utolsó, dupla menetről.
 */
export const RUSH = { after: 19, up: 1.25, top: 13, /** Ennyit lódít rajta egy kiesett, és ennyi mp után lódíthat újra. */ kick: 0.3, every: 1 };

/** Bolond keverő: ennyi mp után vadul meg, és ennyi mp-enként gondolhatja meg magát. */
export const BOLOND = { after: 14, every: 3 };

/** A kiesettek ennyi mp-enként fordíthatják meg a kart, és a menet elején ennyi mp után először. */
export const REVERSE = { every: 6, first: 5 };

/**
 * A keverő karja. Gyors és lassú szakaszok váltják egymást, az átlag lassan nő. Minden váltást előre jelez (`want`), és egyik sem hirtelen.
 * Megállni és irányt váltani csak két játékos között szokott, így lassan senkibe sem ér bele.
 */
export class Arm {
  angle = 0;
  speed = 0;
  /** Az előre jelzett sebesség. */
  want = 0;
  time = 0;
  private stage: 'indul' | 'tart' | 'jelez' | 'valt' | 'fekezni' | 'fekez' | 'all' | 'ujra' | 'roham' = 'indul';
  private left = 0;
  private from = 0;
  private dir = 1;
  private fast = false;
  private stopAt = 0;
  private sinceStop = 0;
  private long = 1;
  private gain = 0;
  /** A kiesettek kérték a fordulást: a következő megállás után biztosan visszafelé indul. */
  private forced = false;
  private program: (typeof PROGRAMOK)[number] = PROGRAMOK[0];

  constructor(private readonly rng: Rng, /** Hol állnak a még talpon lévők, radián. */ private readonly standing: () => number[], private readonly bolond = false) {}

  /** `behind`: aki mögött indul, ahhoz ér oda utoljára. */
  reset(behind: number, program = 0): void {
    this.program = PROGRAMOK[program];
    this.dir = this.rng.chance(0.5) ? 1 : -1;
    this.angle = behind + this.dir * (TOUCH + 0.06);
    this.speed = this.time = this.sinceStop = 0;
    this.stage = 'indul';
    this.fast = this.forced = false;
    this.want = this.dir * SLOW;
  }
  private get after(): number { return this.bolond ? BOLOND.after : RUSH.after; }
  /** Innen már csak gyorsul. */
  get rush(): boolean { return this.stage === 'roham'; }
  /** A roham alatt egy kiesett lódít rajta egyet. */
  kick(): void { if (this.rush) this.speed = this.dir * Math.min(RUSH.top, Math.abs(this.speed) + RUSH.kick); }
  /** Ennyi mp múlva kérhető fordulás. A roham alatt már nem. */
  get rest(): number { return this.time > this.after || this.rush ? Infinity : Math.max(0, Math.max(REVERSE.first - this.time, REVERSE.every - this.sinceStop)); }
  /** A kiesettek közös kérése: a szokott módon előre jelez, két játékos között megáll, aztán visszafelé indul. Hamis, ha most nem lehet. */
  reverse(): boolean {
    if (this.rest || this.stage !== 'tart') return false;
    this.forced = true;
    this.brake();
    return true;
  }
  private brake(): void {
    this.stage = 'fekezni';
    this.want = 0;
    this.stopAt = this.gap(Math.abs(this.speed) * TEMPO.warn + this.speed ** 2 / (2 * TEMPO.brake));
  }

  /** Igaz, ha most jelzett be egy váltást. */
  step(dt: number): boolean {
    this.time += dt;
    this.sinceStop += dt;
    this.left -= dt;
    let told = false;
    const { rng, dir } = this, before = Math.abs(this.speed);
    if (this.stage === 'indul') {
      this.speed = dir * SLOW * Math.min(1, this.time / TEMPO.windup) ** 3;
      if (this.time >= TEMPO.windup) this.hold(rng.range(0.6, 1.2));
    } else if (this.stage === 'tart' && this.left <= 0) {
      told = true;
      if (this.time > this.after) {
        this.stage = 'jelez';
        this.left = TEMPO.warn;
        this.want = dir * RUSH.top;
      } else if (!this.fast && (this.bolond ? this.sinceStop > BOLOND.every && rng.chance(0.85) : this.sinceStop > this.program.all && this.time > this.program.all && this.time < this.after - 2.5 && rng.chance(this.program.esely))) {
        this.brake();
      } else {
        this.fast = !this.fast;
        this.stage = 'jelez';
        this.left = TEMPO.warn;
        this.want = dir * this.pace();
      }
    } else if (this.stage === 'jelez' && this.left <= 0 && Math.abs(this.want) === RUSH.top) {
      this.stage = 'roham';
    } else if (this.stage === 'roham') {
      this.speed = dir * Math.min(RUSH.top, before + RUSH.up * dt);
    } else if (this.stage === 'jelez' && this.left <= 0) {
      this.stage = 'valt';
      this.from = this.speed;
      this.left = this.long = Math.abs(this.want) > Math.abs(this.speed) ? TEMPO.up : TEMPO.down;
    } else if (this.stage === 'valt') {
      this.speed = this.from + (this.want - this.from) * smooth(1 - this.left / this.long);
      if (this.left <= 0) this.hold((this.fast ? rng.range(1.6, 2.8) : rng.range(1.2, 2.2)) * this.program.tart);
    } else if (this.stage === 'fekezni' || this.stage === 'fekez') {
      const rest = this.stopAt;
      if (this.stage === 'fekezni' && rest <= this.speed ** 2 / (2 * TEMPO.brake)) this.stage = 'fekez';
      // Pontosan a rés közepén áll meg.
      if (this.stage === 'fekez') this.speed = dir * Math.sqrt(Math.max(0, 2 * TEMPO.brake * rest));
      if (this.stage === 'fekez' && rest < 0.004) { this.speed = 0; this.stage = 'all'; this.left = TEMPO.rest; }
    } else if (this.stage === 'all') {
      // Félidőben már látszik, merre indul tovább.
      if (!this.want && this.left < TEMPO.warn) { told = true; if (this.forced || rng.chance(this.program.vissza)) this.dir = -dir; this.forced = false; this.fast = false; this.want = this.dir * this.pace(); }
      if (this.left <= 0) { this.stage = 'ujra'; this.sinceStop = 0; }
    } else if (this.stage === 'ujra') {
      this.speed += this.dir * TEMPO.brake * dt;
      if (Math.abs(this.speed) >= Math.abs(this.want)) { this.speed = this.want; this.hold(rng.range(1.2, 2)); }
    }
    this.gain = (Math.abs(this.speed) - before) / dt;
    const turn = this.speed * dt;
    if (this.stage === 'fekezni' || this.stage === 'fekez') this.stopAt -= Math.abs(turn);
    this.angle = (this.angle + turn) % TURN;
    return told;
  }

  /** Merre van a játékos a kar előtt, -π és π között: negatív, ha már elhaladt fölötte. */
  ahead(at: number): number { return wrap(at - this.angle) * this.dir; }

  /** Mennyi idő múlva teszi meg ezt az utat, ha a mostani ütemben gyorsul tovább. */
  eta(way: number): number { return way / Math.max(0.05, Math.abs(this.speed) + this.gain * way / Math.max(0.5, Math.abs(this.speed)) / 2); }

  private hold(seconds: number): void { this.stage = 'tart'; this.left = this.time < this.after ? Math.min(seconds, Math.max(0.3, this.after - this.time)) : seconds; this.want = this.speed; }
  /** A következő tempó. Mindkét szélsőérték lassan nő. */
  private pace(): number {
    const grown = this.time * 0.15, x = this.rng.range(0.92, 1.08);
    return Math.max(SLOW, Math.min(TOP, (this.fast ? 1.95 + 0.55 * this.program.kulonbseg + grown * 1.25 : 1.9 - 0.55 * this.program.kulonbseg + grown * 0.75) * x));
  }
  /** Mekkora út van az első olyan résig, amelyik legalább `least` radiánra van: két játékos között középen. */
  private gap(least: number): number {
    const at = this.standing().map((a) => mod((a - this.angle) * this.dir)).sort((a, b) => a - b);
    if (!at.length) return least;
    const mids = at.map((a, i) => (a + (at[i + 1] ?? at[0] + TURN)) / 2);
    return Math.min(...mids.flatMap((m) => [m - TURN, m, m + TURN, m + 2 * TURN]).filter((m) => m >= least));
  }
}
export const mod = (v: number) => ((v % TURN) + TURN) % TURN;
export const wrap = (v: number) => mod(v + Math.PI) - Math.PI;
