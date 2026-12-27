import { IceField } from '../game/elements.ts';
import type { Actor } from '../game/actor.ts';
import { groundAt } from '../game/level.ts';
import type { Action } from '../shared/protocol.ts';
import type { World } from './world.ts';

/** Vérmérséklet. Alanyonként állandó, így pár kör után ki lehet ismerni őket. */
interface Temper {
  /** Átlagosan ennyi mp-enként néz körül: ez a reakcióideje is. */
  look: number;
  /** Célzási hiba (radián). */
  aim: number;
  /** Mekkora eséllyel támad, amikor alkalma van rá. */
  nerve: number;
  /** Ennyire (egység) tisztel minden peremet. */
  margin: number;
  /** Az idő mekkora részében nem figyel a csapdákra. */
  slip: number;
  pace: number;
}
const BOLD: Temper = { look: 0.26, aim: 0.25, nerve: 0.8, margin: 1.6, slip: 0.45, pace: 0.95 };
const WARY: Temper = { look: 0.3, aim: 0.18, nerve: 0.45, margin: 3.4, slip: 0.25, pace: 0.8 };
const SCATTY: Temper = { look: 0.38, aim: 0.4, nerve: 0.65, margin: 1.4, slip: 0.6, pace: 0.9 };
const TEMPERS = [BOLD, WARY, SCATTY, BOLD, WARY, SCATTY];

interface Spot { x: number; z: number }
/** Amit a bot két döntés között megjegyez. */
export interface Mind {
  /** Kinézett ellenfél (-1, ha nincs) és hely, és ennyi mp-ig tart ki mellettük. */
  foe: number; foeFor: number;
  spot: Spot; spotFor: number;
  /** Éppen elbambult: a csapdákat nem veszi észre. */
  dazed: boolean; dazedFor: number;
  /** Ennyivel a kar érkezése előtt fog ugrani. */
  jumpAt: number;
}
export const newMind = (): Mind => ({ foe: -1, foeFor: 0, spot: { x: 0, z: 0 }, spotFor: 0, dazed: false, dazedFor: 0, jumpAt: 0.3 });

/** Ekkorát repül, akit ellöknek vagy eltalálnak: ebből látja, hogy leesne-e. */
const FLIGHT = 5;
/** Ennyire vonzza a támadókat, ha valaki pontokkal vezet. */
const LEADER_BAIT = 2;
/** Lökéssel, illetve dobással ilyen messziről próbálkozik. */
const DASH_RANGE = 4.2, THROW_RANGE = 7.5;
/** Ennyire kerüli azt a helyet, ahonnan egyetlen lökéssel a mélybe küldhetik. */
const EXPOSED = 0.7;
const TURNS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI];

/** Szándékosan esendő gépi játékos: ritkán néz körül, pontatlanul céloz, néha nem figyel oda. */
export function think(w: World, slot: number, dt: number): void {
  const seat = w.seats[slot], me = w.actors[slot], mind = seat.mind, t = TEMPERS[slot], rng = w.rng;
  if (w.mode.sweeper) return hop(w, slot, t);
  mind.foeFor -= dt;
  mind.spotFor -= dt;
  if ((mind.dazedFor -= dt) <= 0) { mind.dazedFor = rng.range(0.7, 1.8); mind.dazed = rng.chance(t.slip + 0.5 * mood(w, slot)); }
  seat.botTimer -= dt;
  // Ha mindjárt a semmibe lép, hamarabb kapcsol.
  if (seat.botTimer > 0.1 && me.grounded && !mind.dazed) { const p = ahead(w, me, 0.3); if (!solid(w, p.x, p.z)) seat.botTimer = 0.1; }
  if (seat.botTimer > 0 || seat.falling || me.stun > 0) return;
  const temper = mood(w, slot), smug = Math.max(0, temper), keen = Math.max(0, -temper), nerve = t.nerve * (1 + keen);
  // Törő jégen sűrűbben kell dönteni, különben továbbszalad, mint ameddig előrenéz.
  seat.botTimer = t.look * (1 + temper * 0.2) * rng.range(0.5, 1.5) * (w.ice ? 0.7 : 1);
  if (!me.grounded) { // Repülés közben csak akkor kormányoz, ha a semmibe érkezne.
    if (!solid(w, me.x + me.vx * 0.4, me.z + me.vz * 0.4)) me.move(-me.x, -me.z);
    return;
  }

  const uses = (a: Action) => w.mode.controls.buttons.some((b) => b.action === a);
  const holding = w.held(slot) !== undefined, armed = uses('dash') || holding;
  let goal: Spot;
  if (uses('grab') && !holding) {
    const loot = nearest(me, w.items.filter((it, i) => w.itemTimers[i] <= 0 && it.holder < 0 && it.y < 3 && solid(w, it.x, it.z)));
    if (loot && dist(loot, me) < 2) { w.act(slot, 'grab'); return; }
    goal = loot ?? wander(w, slot, t);
  } else {
    // Fegyver nélkül csak a vakmerő megy neki a másiknak.
    const foe = armed || t === BOLD ? pickFoe(w, slot) : null;
    goal = foe ?? wander(w, slot, t);
    if (foe) {
      const d = dist(me, foe), lead = holding ? d / 18 : 0.12, a = angleTo(me, { x: foe.x + foe.vx * lead, z: foe.z + foe.vz * lead });
      // Megéri, ha a mélybe vagy valami fájdalmasba repülne.
      const deadly = [2, 3.5, FLIGHT].some((f) => hurts(w, foe.x + Math.sin(a) * f, foe.z + Math.cos(a) * f));
      // Aki elbízta magát, sokat hadonászik, de ritkán van benne köszönet.
      if (armed && d < (holding ? THROW_RANGE : DASH_RANGE) && rng.chance(nerve * (deadly ? 1 - 0.9 * smug : 0.35 + 0.25 * smug))) {
        const aim = a + rng.range(-t.aim, t.aim) * (1 + 2 * smug - 0.8 * keen) * (holding ? 0.6 : 1);
        me.move(Math.sin(aim), Math.cos(aim));
        me.angle = aim;
        w.act(slot, holding ? 'grab' : 'dash');
        return;
      }
      // Fegyvertelenül még mindig rá lehet ugrani a fejére.
      if (!armed && uses('jump') && d > 2 && d < 5 && rng.chance(nerve) && solid(w, foe.x + foe.vx * 0.5, foe.z + foe.vz * 0.5)) {
        const at = { x: foe.x + foe.vx * 0.5, z: foe.z + foe.vz * 0.5 }, pace = Math.min(1, dist(me, at) / 5);
        me.move(Math.sin(angleTo(me, at)) * pace, Math.cos(angleTo(me, at)) * pace);
        w.act(slot, 'jump');
        return;
      }
      // Ha rossz oldalról jön, előbb belülre kerül.
      if (armed && !deadly) goal = { x: foe.x * 0.6, z: foe.z * 0.6 };
    }
  }
  steer(w, slot, t, angleTo(me, goal) + rng.range(-t.aim, t.aim) * 0.6);
}

/** Fájna-e, ha valaki ide repülne? */
function hurts(w: World, x: number, z: number): boolean {
  return !solid(w, x, z) || w.elements.some((e) => e.threat(x, z) > 0.5 || (e.kind === 'hordo' && e.on && dist(e, { x, z }) < 1.5));
}

/** Hogyan áll a legjobb emberhez képest: 1 = vezet és elbízza magát, -1 = lemaradt és megemberli magát. Így kezdő és ügyes ellen is szoros. */
function mood(w: World, slot: number): number {
  let best = -Infinity;
  for (const s of w.seats) if (!s.bot && !s.out) best = Math.max(best, s.score);
  if (best === -Infinity) return 0;
  const ahead = w.seats[slot].score - best + 1;
  return Math.max(-1, Math.min(1, ahead > 0 ? ahead * 0.75 : ahead));
}

/** Söprögető: egyetlen dolga, hogy jókor ugorjon. Minél gyorsabb a kar, annál nagyobbat téved. */
function hop(w: World, slot: number, t: Temper): void {
  const me = w.actors[slot], mind = w.seats[slot].mind;
  if (!me.grounded || w.sweeper.eta(me) > mind.jumpAt) return;
  w.act(slot, 'jump');
  mind.jumpAt = 0.3 + (w.rng.next() + w.rng.next() - 1) * (0.1 + t.slip * 0.3 + w.sweeper.speed * 0.04) * (1 + 0.4 * mood(w, slot));
}

function pickFoe(w: World, slot: number): Actor | null {
  const mind = w.seats[slot].mind, me = w.actors[slot];
  if (mind.foe >= 0 && mind.foeFor > 0 && w.inPlay(mind.foe)) return w.actors[mind.foe];
  mind.foe = -1;
  mind.foeFor = w.rng.range(1.5, 3.5);
  let best = Infinity;
  w.actors.forEach((a, i) => {
    if (i === slot || !w.inPlay(i)) return;
    // Aki közel van és a szélen áll, az könnyű préda. Akit már más is kerget, azt inkább ráhagyja.
    const chased = w.seats.filter((s, j) => j !== slot && j !== i && s.bot && !s.out && s.mind.foe === i).length;
    const cost = dist(a, me) + w.edge(a.x, a.z) * 0.4 + chased * 3 + (w.seats[i].protect > 0 ? 6 : 0) - w.seats[i].score * LEADER_BAIT + w.rng.range(0, 4);
    if (cost < best) { best = cost; mind.foe = i; }
  });
  return mind.foe < 0 ? null : w.actors[mind.foe];
}

/** Kinéz magának egy nyugodtnak látszó helyet, és egy ideig oda tart. */
function wander(w: World, slot: number, t: Temper): Spot {
  const mind = w.seats[slot].mind, me = w.actors[slot];
  if (mind.spotFor > 0 && dist(mind.spot, me) > 1) return mind.spot;
  mind.spotFor = w.rng.range(1.5, 3);
  let best = Infinity;
  for (let n = 0; n < 5; n++) {
    const p = w.arena!.spot(w.rng), cost = risk(w, slot, p.x, p.z, t) + w.rng.next() + dist(p, me) * 0.05;
    if (cost < best) { best = cost; mind.spot = p; }
  }
  return mind.spot;
}

/** A kívánt irányhoz közeli, de nem végzetes irányba indul. */
function steer(w: World, slot: number, t: Temper, want: number): void {
  const me = w.actors[slot], { x, z } = ahead(w, me, w.ice ? 0.2 : 0.1);
  let best = want, least = w.rng.chance(t.slip * 0.1) ? -1 : Infinity;
  for (const turn of TURNS) {
    const a = want + turn, sin = Math.sin(a), cos = Math.cos(a);
    let cost = Math.abs(turn) * 0.5;
    for (const d of [0.8, 1.8, 3]) cost += risk(w, slot, x + sin * d, z + cos * d, t) * (d < 2 ? 1.5 : 0.7);
    if (cost < least) { least = cost; best = a; }
  }
  const pace = t.pace * (w.ice ? 0.75 : 1);
  me.move(Math.sin(best) * pace, Math.cos(best) * pace);
  if (least < 5 || !w.mode.controls.buttons.some((b) => b.action === 'jump')) return;
  // Gyalog nincs merre: oda ugrik, ahol van hova érkezni.
  const over = TURNS.map((turn) => best + turn).find((a) => solid(w, me.x + Math.sin(a) * 4, me.z + Math.cos(a) * 4)) ?? Math.atan2(-me.x, -me.z);
  me.move(Math.sin(over), Math.cos(over));
  w.act(slot, 'jump');
}

/** Ahová most sodródik, ha nem tesz semmit. */
function ahead(w: World, me: Actor, seconds: number): Spot {
  const flow = w.mode.arena === 'menza' ? groundAt(w.level, me.x, me.z, 0.1)?.flow : undefined;
  return { x: me.x + (me.vx + (flow?.x ?? 0)) * seconds, z: me.z + (me.vz + (flow?.z ?? 0)) * seconds };
}
/** Mennyire rossz ötlet ide lépni: 0 = semennyire, 1 = fájni fog, 4 = nincs is ott semmi. */
function risk(w: World, slot: number, x: number, z: number, t: Temper): number {
  if (w.ice && w.seats[slot].mind.dazed) return (tileAt(w.ice, x, z)?.gone ?? 1) > 0 ? 4 : 0; // A repedést nem veszi észre, a lyukat igen.
  if (!solid(w, x, z)) return 4;
  if (w.ice) return (tileAt(w.ice, x, z)?.wear ?? 0) * 0.3;
  if (w.seats[slot].mind.dazed) return 0;
  let sum = Math.max(0, t.margin - w.edge(x, z)) * 0.3;
  for (const e of w.elements) sum += e.threat(x, z);
  if (mood(w, slot) <= 0.3) w.actors.forEach((o, i) => {
    if (i === slot || !w.inPlay(i)) return;
    const d = Math.hypot(x - o.x, z - o.z) || 1;
    if (d < 4.5 && w.edge(x + (x - o.x) / d * FLIGHT, z + (z - o.z) / d * FLIGHT) < 0) sum += EXPOSED;
  });
  return sum;
}
/** Van-e itt használható padló? A már szétesőben lévő jég nem az. */
function solid(w: World, x: number, z: number): boolean {
  if (!w.ice) return w.edge(x, z) > 0;
  const t = tileAt(w.ice, x, z);
  return !!t && t.gone <= 0 && t.wear < IceField.BREAK;
}
function tileAt(ice: IceField, x: number, z: number) {
  return ice.tiles.find((t) => Math.hypot(t.x - x, t.z - z) < IceField.R * 0.92);
}
function nearest<T extends Spot>(me: Spot, list: readonly T[]): T | null {
  return list.reduce<T | null>((best, o) => (!best || dist(o, me) < dist(best, me) ? o : best), null);
}
const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const angleTo = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);
