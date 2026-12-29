import type { Controls } from '../../shared/modes.ts';
import type { Action } from '../../shared/protocol.ts';
import { Kieses, PACE, type Stands } from '../kieses.ts';
import { onRing } from '../korong/rules.ts';
import { hiba } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { Arm, HEIGHT, RING, TOUCH, wrap } from './arm.ts';
import { PROGRAMOK, RADIUS, SCALE, TABLE_Y, TOP, type KarState } from './state.ts';

/** Az asztalon, a gép két oldalán. Elöl kilógnának a képből, hátul a kezelőpult van. */
const TABLE: Stands = { dive: 0, floor: TABLE_Y, spots: [-3.4, -0.4, 2.6].flatMap((z) => [{ x: 7.8 * SCALE, z: z * SCALE }, { x: -7.8 * SCALE, z: z * SCALE }]) };
/** Ennyivel az érkezés előtt ideális ugrani: a kar akkor ér alá, amikor a legmagasabban van. */
const LEAD = 0.35;
/** Ennyivel a kar fölött elhúzó láb: hajszálon múlt. */
const CLOSE = 0.4;

/** Egyetlen forgó kar, amit át kell ugrani. Akit elkap, az kiesett, az utolsó talpon maradó viszi. */
export class Kar implements Rules<KarState> {
  private readonly game: Kieses;
  private readonly arm: Arm;
  /** 0 figyelmes, 1 szétszórt. A botok jelleme a játék végéig megmarad. */
  private readonly slip: number[];
  private readonly jumpAt: number[];
  private readonly pressed: number[];
  /** Menetenként a keverő programja: az első mindig az alap. */
  private readonly programok: number[];
  private menet = -1;

  constructor(private readonly arena: Arena) {
    this.arm = new Arm(arena.rng, () => arena.actors.flatMap((a, i) => (arena.playing(i) && this.game.up(i) ? [Math.atan2(a.x, a.z)] : [])), arena.mutans);
    this.jumpAt = arena.actors.map(() => LEAD);
    this.game = new Kieses(arena, TABLE, () => this.restart(), RADIUS);
    this.slip = arena.actors.map(() => arena.rng.next());
    this.pressed = arena.actors.map(() => 9);
    this.programok = [0, ...arena.rng.shuffle([1, 2, 3])];
    this.restart();
  }

  get done(): boolean { return this.game.done; }
  get count(): number | null { return this.game.count; }
  get tension(): number | null {
    const { phase, t } = this.game;
    if (phase === 'vege') return t < PACE.silence ? null : 0.1;
    return phase === 'indul' ? 0.1 : 0.15 + 0.85 * Math.min(1, Math.abs(this.arm.speed) / TOP);
  }
  spawn(slot: number): { x: number; z: number; angle: number } { return { ...onRing(this.arena, slot, RING), angle: 0 }; }
  parked(slot: number): boolean { return this.game.parked(slot); }
  fell(slot: number): void { this.game.fell(slot); }

  controls(slot: number): Controls | null { return this.parked(slot) ? { stick: false, buttons: [] } : null; }
  press(slot: number, action: Action): void {
    if (action === 'jump' && !this.parked(slot)) this.pressed[slot] = 0;
  }
  /** Itt minden koppintás teljes ugrás: a gomb gyors elengedése nem vág bele, különben a lassú karnál nem lenne elég a levegőben töltött idő. */
  release(slot: number, action: Action): void {
    const a = this.arena.actors[slot];
    if (action === 'jump' && (a.vy > 0 || this.pressed[slot] < 0.12)) a.jump();
  }

  bot(slot: number): void {
    const a = this.arena.actors[slot], { arm, arena } = this;
    if (this.game.phase !== 'megy' || !a.grounded || !this.game.up(slot) || !arm.speed) return;
    const way = arm.ahead(Math.atan2(a.x, a.z));
    if (way < 0 || arm.eta(way) > this.jumpAt[slot]) return;
    a.jump();
    // Minél gyorsabb a kar, annál nagyobbat téved.
    this.jumpAt[slot] = LEAD + hiba(arena, slot) * (arena.rng.next() + arena.rng.next() - 1) * (0.08 + this.slip[slot] * 0.1 + Math.abs(arm.speed) * 0.1);
  }

  step(dt: number): void {
    for (let i = 0; i < this.pressed.length; i++) { this.pressed[i] += dt;  }
    this.game.step(dt, () => 1);
    const { arena, game, arm } = this;
    if (game.phase !== 'megy') return;
    const was = arm.angle, rushing = arm.rush;
    if (arm.step(dt)) arena.emit({ type: 'cue', slot: -1, cue: 'tikk' });
    if (arm.rush && !rushing) arena.emit({ type: 'cue', slot: -1, cue: 'ajto' });
    if (Math.abs(arm.speed) < 0.05) return;
    arena.actors.forEach((a, slot) => {
      if (!arena.inPlay(slot) || !game.up(slot)) return;
      const at = Math.atan2(a.x, a.z), way = wrap(at - arm.angle), before = wrap(at - was);
      // Épp most ment át alatta, és alig fért el.
      if (a.y > HEIGHT) { if (a.y < HEIGHT + CLOSE && way * before <= 0 && Math.abs(way) < 1) arena.emit({ type: 'safe', slot, cue: 'suhan' }); return; }
      if (Math.abs(way) > TOUCH) return;
      // Kifelé és a forgás irányába repül.
      const d = Math.hypot(a.x, a.z) || 1, x = a.x / d, z = a.z / d, side = Math.sign(arm.speed) * 0.5;
      game.launch(slot, x + z * side, z - x * side, 13);
      arena.emit({ type: 'hit', slot, cue: 'pukk' });
    });
  }
  state(): KarState {
    const { phase, t } = this.game, { angle, speed, want } = this.arm, r = (n: number) => Math.round(n * 1000) / 1000;
    return { kind: 'kar', program: this.arena.mutans ? -1 : this.program, phase, t: r(t), angle: r(angle), speed: phase === 'megy' ? r(speed) : 0, want: r(want), rush: this.arm.rush, votes: [] };
  }
  private get program(): number { return this.programok[Math.max(0, this.menet) % PROGRAMOK.length]; }
  /** Mindig más mögül indul, így nem ugyanaz ugrik elsőnek. */
  private restart(): void {
    const { arena } = this, slots = arena.actors.map((_, i) => i).filter(arena.playing), p = this.spawn(slots.length ? arena.rng.pick(slots) : 0);
    this.menet++;
    this.arm.reset(Math.atan2(p.x, p.z), arena.mutans ? 0 : this.program);
    this.jumpAt.fill(LEAD);
  }
}
