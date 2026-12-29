import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { RADIUS, SPEED, TURNS, type Haz } from '../../src/minigames/haz/rules.ts';
import { FAR, HINGE, LAPOK, moves, NEAR, PLACES, ROUNDS, SIDE, spots, TALL, W, WALL, within, type HazState } from '../../src/minigames/haz/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { RITMUSOK } from '../../src/minigames/haz/state.ts';

const DT = 1 / 60;
/** `humans` ember (0-tól), a többi hely bot, `players` fölött üres. */
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'haz');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('haz');
  return { w, state: () => (w.rules as Haz).state(), spots: () => { const s = (w.rules as Haz).state(); return spots(s.lap, s.flip); } };
}
type Game = ReturnType<typeof game>;
function until(g: Game, phase: HazState['phase'], ok: (s: HazState) => boolean = () => true): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 3600; i++) { const s = g.state(); if (s.phase === phase && ok(s)) return events; events.push(...g.w.step(DT)); }
  assert.fail(`nem jött el: ${phase}`);
}
const put = (g: Game, slot: number, x: number, far: number) => Object.assign(g.w.actors[slot], { x, z: HINGE + far, vx: 0, vz: 0 });
const run = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.w.step(DT); };
const scores = (g: Game) => g.w.seats.map((s) => s.score);

describe('dől a ház: szabályok', () => {
  test('az ablakok a fedélen vannak, távol egymástól, mindig kevesebb, mint a játékos, és két test nem fér egybe', () => {
    for (const all of LAPOK) for (const o of all) {
      assert.ok(Math.abs(o.x) + W / 2 <= SIDE && o.h - TALL / 2 >= 0.55 && o.h + TALL / 2 <= WALL - 0.3, JSON.stringify(o));
      for (const p of all) assert.ok(p === o || Math.abs(p.x - o.x) > W + 0.7 || Math.abs(p.h - o.h) > TALL + 0.7);
    }
    PLACES.forEach((row, i) => { assert.equal(row.length, ROUNDS); row.forEach((n, k) => assert.ok(n < i + 2 && (k === 0 || n <= row[k - 1]) && LAPOK.some((l) => l.length === n))); });
  });
  test('akié az ablak, megússza, a többi kilapul; annyi pont, ahány társad kilapult', () => {
    const g = game(3, 4, 4); until(g, 'fut');
    const all = g.spots(); assert.equal(all.length, 3);
    put(g, 0, all[0].x, all[0].h); put(g, 1, all[1].x + W / 2 - 0.2, all[1].h); put(g, 2, all[0].x + 1.7 * (all[0].x > 0 ? -1 : 1), all[0].h); put(g, 3, 0, 6.8);
    run(g, 2); assert.deepEqual(g.state().owner, [0, 1, -1]);
    const outs = until(g, 'fel').filter((e) => e.type === 'out').map((e) => e.slot);
    assert.deepEqual(outs, [2, 3]); assert.deepEqual(scores(g).slice(0, 4), [0, 0, 0, 0]);
    until(g, 'var'); assert.deepEqual(scores(g).slice(0, 4), [2, 2, 0, 0]);
    assert.deepEqual(g.state().where.slice(0, 4), Array(4).fill('talpon'), 'a következő menetben mindenki játszik');
  });
  test('a lökés kiveszi a helyéről a gazdát, és aki kilökte, az foglalja el', () => {
    const g = game(9, 2, 2); until(g, 'fut');
    const [o] = g.spots(), side = o.x > 0 ? -1 : 1;
    put(g, 0, o.x, o.h); put(g, 1, o.x + side * 3.4, o.h); run(g, 5); assert.deepEqual(g.state().owner, [0]);
    g.w.setMove(1, -side, 0); g.w.press(1, 'dash', 1);
    let hits = 0, owned = -1, t = 0;
    for (; t < 60 && owned !== 1; t++) { hits += g.w.step(DT).filter((e) => e.type === 'hit' && e.slot === 0).length; owned = g.state().owner[0]; }
    assert.equal(hits, 1); assert.equal(owned, 1); assert.ok(t < 40);
    assert.ok(g.state().dash[1] < 1, 'újratölt'); g.w.press(1, 'dash', 2); assert.equal(g.w.step(DT).filter((e) => e.type === 'dash').length, 0);
    g.w.setMove(1, 0, 0); run(g, 20); const a = g.w.actors[0]; assert.ok(!within(o, a.x, a.z - HINGE, 0));
  });
  test('puszta nekifeszüléssel alig lehet kitolni, és nincs láncolt lefogás', () => {
    const g = game(9, 3, 3); until(g, 'fut'); put(g, 0, 0, 4); put(g, 1, 2 * RADIUS, 4); put(g, 2, -7, 1); g.w.setMove(0, 1, 0); run(g, 30);
    assert.ok(g.w.actors[1].x - 2 * RADIUS < 1.1, `${g.w.actors[1].x}`);
    // Két támadó felváltva üti: a védettség miatt a kábulat soha nem ér össze.
    const h = game(9, 3, 3); until(h, 'fut'); let stunned = 0, n = 0;
    for (; h.state().phase === 'fut'; n++) {
      for (const i of [1, 2]) { const a = h.w.actors[i], v = h.w.actors[0]; h.w.setMove(i, v.x - a.x, v.z - a.z); h.w.press(i, 'dash', n); }
      h.w.step(DT); if (h.w.actors[0].stun > 0) stunned++;
    }
    assert.ok(stunned > 0 && stunned / n < 0.5, `${stunned / n}`);
  });
  test('türelmi idő: gazdátlan ablakba egy hajszállal később beérő is megússza, a távolabbi nem', () => {
    for (const [gap, ok] of [[0.09, true], [0.3, false]] as const) {
      const g = game(9, 2, 2); until(g, 'fut'); const o = g.spots()[0], side = o.x > 0 ? -1 : 1;
      put(g, 0, 7 * side, 1); put(g, 1, 7 * side, 6.8);
      for (let i = 0; g.state().fall < 0.97; i++) assert.ok(i < 900 && g.w.step(DT));
      put(g, 0, o.x + side * (W / 2 + gap * SPEED + 0.16), o.h); g.w.actors[0].vx = -side * SPEED; g.w.setMove(0, -side, 0);
      until(g, 'lent'); assert.equal(g.state().where[0] === 'talpon', ok, String(gap));
    }
  });
  test('gazdátlan ablakban, ha ketten is hevernek benne, a középhez közelebbi ússza meg, nem a kisebb sorszámú', () => {
    const g = game(9, 2, 2); until(g, 'fut'); const o = g.spots()[0];
    until(g, 'fut', (s) => s.fall > 0.97);
    put(g, 0, o.x - 1.1, o.h); put(g, 1, o.x + 0.5, o.h); for (const a of g.w.actors.slice(0, 2)) a.stun = 0.5;
    until(g, 'lent'); assert.deepEqual(g.state().where.slice(0, 2), ['lapos', 'talpon']);
  });
  test('a kábulat vagy a töltődés végén kicsit korán nyomott lökés nem vész el, a nagyon korai igen', () => {
    for (const [early, ok] of [[0.1, true], [0.4, false]] as const) {
      const g = game(9, 3, 3); until(g, 'fut'); put(g, 0, 0, 4); put(g, 1, 6, 1); put(g, 2, -6, 1);
      g.w.actors[0].stun = early; g.w.press(0, 'dash', 1);
      let n = 0; for (let i = 0; i < 40; i++) n += g.w.step(DT).filter((e) => e.type === 'dash').length;
      assert.equal(n, ok ? 1 : 0, String(early));
    }
  });
  test('a ház megfordul: sosem az első menetben, előre jelzi, minden ablak elköltözik, és marad idő átérni', () => {
    let turns = 0;
    for (let seed = 0; seed < 40; seed++) {
      const g = game(seed, 2 + (seed % 5)); let round = 0, was = '', flip = false, warned = 0, at = -1;
      for (let n = 0; !g.w.done; n++) {
        const before = g.spots?.() ?? []; g.w.step(DT); const s = g.state();
        if (s.phase === 'fut' && was !== 'fut') { round++; flip = s.flip; warned = 0; at = -1; }
        if (s.phase === 'fut') {
          if (s.turn) { warned += DT; assert.ok(round > 1); }
          if (s.flip !== flip) { flip = s.flip; at = s.t; turns++; assert.ok(warned > 0.85, `${warned}`); assert.ok(moves(s.lap)); for (const o of g.spots()) for (const p of before) assert.ok(!within(p, o.x, o.h, 0)); }
        }
        if (s.phase === 'lent' && was === 'fut' && at >= 0) at = -1;
        if (s.phase === 'fut' && at >= 0 && s.fall > 0.9) assert.ok(s.t - at > 1.9, `${s.t - at}`);
        was = s.phase;
      }
    }
    assert.ok(turns / 40 > TURNS - 0.35 && turns / 40 <= TURNS, `${turns / 40}`);
  });
  test('az utolsó menet dupla pontot ér, és előtte DUPLA, 3, 2, 1, RAJT megy', () => {
    const g = game(4, 4), seen: (number | null)[] = []; let last: number | null = -1, was = scores(g);
    for (let round = 0; !g.w.done; ) {
      const e = g.w.step(DT), c = g.w.rules!.count ?? null;
      if (c !== last) { last = c; seen.push(c); }
      const pts = e.filter((x) => x.type === 'score');
      if (!pts.length) continue;
      round++; const flat = g.state().where.filter((w) => w === 'lapos').length;
      for (const x of pts) { assert.equal(x.points, flat * (round === ROUNDS ? 2 : 1)); assert.equal(scores(g)[x.slot] - was[x.slot], x.points); }
      was = scores(g);
    }
    assert.deepEqual(seen, [null, 3, 2, 1, 0, null, 3, 2, 1, 0, null, 3, 2, 1, 0, null, 4, 3, 2, 1, 0, null]);
  });
  test('holtverseny: ha senki sincs ablakban, senki sem kap pontot, és mindenki lapul; egyedül maradva is végigmegy', () => {
    const g = game(9, 2, 2); until(g, 'fut'); const o = g.spots()[0], far = o.x > 0 ? -7 : 7;
    for (let i = 0; g.state().phase === 'fut'; i++) { put(g, 0, far, 1); put(g, 1, far, 6.5); g.w.step(DT); }
    assert.deepEqual(g.state().where.slice(0, 2), ['lapos', 'lapos']); until(g, 'var'); assert.deepEqual(scores(g), Array(6).fill(0));
    g.w.seats[1].out = true; until(g, 'fut'); assert.equal(g.state().owner.length, 1);
    for (let i = 0; !g.w.done; i++) { g.w.step(DT); assert.ok(i < 60 * 65); } assert.deepEqual(scores(g), Array(6).fill(0));
  });
});

describe('dől a ház: teljes játék', () => {
  test('2-6 bot, 200 mag: 45-65 mp, menetenként mindenki játszik, az ablakok többsége gazdára talál, és gazdát is cserél', () => {
    let filled = 0, places = 0, hits = 0, longest = 0, shortest = 99;
    for (let seed = 0; seed < 200; seed++) {
      const players = 2 + (seed % 5), g = game(seed, players); let n = 0, rounds = 0, was = '';
      for (; !g.w.done; n++) {
        assert.ok(n < 65 * 60);
        for (const e of g.w.step(DT)) if (e.type === 'hit') hits++;
        const s = g.state(), alive = s.where.filter((w) => w === 'talpon').length;
        if (s.phase === 'fut' && was !== 'fut') { rounds++; assert.equal(alive, players); assert.ok(s.owner.length < players); }
        if (s.phase === 'lent' && was !== 'lent') { places += s.owner.length; filled += alive; assert.equal(alive, s.owner.filter((o) => o >= 0).length); }
        was = s.phase;
      }
      longest = Math.max(longest, n * DT); shortest = Math.min(shortest, n * DT); assert.equal(rounds, ROUNDS);
    }
    assert.ok(shortest > 40 && longest < 65, `${shortest} ${longest}`);
    assert.ok(filled / places > 0.75, `${filled / places}`); assert.ok(hits / 200 > 5, `${hits / 200}`);
    if (process.env.SZAM) console.log({ longest, shortest, filled: filled / places, hits: hits / 200 });
  });
  test('véletlen bemenet, ki-be lépő játékosok: nincs NaN, senki sem hagyja el a lapot, és véget ér', () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = game(seed, 6, 6), r = new Rng(seed * 31 + 7); let n = 0;
      for (; !g.w.done; n++) {
        const slot = r.int(0, 5);
        if (r.chance(0.1)) g.w.setMove(slot, r.range(-1, 1), r.range(-1, 1));
        if (r.chance(0.1)) g.w.press(slot, 'dash', n);
        if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
        if (r.chance(0.005)) g.w.seats[slot].out = !g.w.seats[slot].out;
        if (r.chance(0.01)) g.w.resetSlot(slot);
        g.w.step(DT); assert.ok(n < 65 * 60);
        g.w.snapshot().forEach((f, i) => { if (g.state().where[i] === 'talpon') assert.ok([f.x, f.z, f.vx, f.vz, f.angle].every(Number.isFinite) && Math.abs(f.x) <= SIDE + 0.01 && f.z >= HINGE + NEAR - 0.01 && f.z <= HINGE + FAR + 0.01); });
      }
    }
  });
});

test('dől a ház: öt menet alatt mind a négy ritmus előkerül, és aki meggondolja magát, tényleg visszaemelkedik', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const w = new World(seed); w.setMode('haz'); const sor: number[] = []; let csucs = 0, vissza = false;
    while (!w.done) { const s = w.extra() as HazState; sor[s.round] = s.ritmus; if (s.phase === 'fut' && s.ritmus === 2) { csucs = Math.max(csucs, s.fall); if (s.step === 3 && s.fall < csucs - 0.2) vissza = true; } w.step(1 / 60); }
    assert.equal(sor.length, ROUNDS); assert.equal(sor[0], 0); assert.equal(new Set(sor).size, RITMUSOK.length); assert.ok(vissza);
  }
});
