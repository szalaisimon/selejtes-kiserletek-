import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ROUNDS, TIMING } from '../../src/minigames/kosar/rules.ts';
import { GOO, type KosarState } from '../../src/minigames/kosar/state.ts';
import { Rng } from '../../src/game/rng.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { World as Vilag } from '../../src/server/world.ts';
import type { KosarState as Kos } from '../../src/minigames/kosar/state.ts';

const DT = 1 / 60;
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'kosar');
  w.seats.forEach((s, i) => { s.out = i >= players; w.setBot(i, i >= humans); });
  w.setMode('kosar');
  return { w, state: () => w.extra() as KosarState, pick: (slot: number, to: 'left' | 'right') => w.press(slot, to, 1), menet: () => (w.rules as unknown as { round: number }).round };
}
type Game = ReturnType<typeof game>;
function until(g: Game, phase: KosarState['phase'], t = 0): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 25; i++) { const s = g.state(); if (s.phase === phase && s.t >= t - 1e-6) return events; events.push(...g.w.step(DT)); }
  assert.fail(`nem jött el: ${phase} ${t}`);
}
const scores = (g: Game) => g.w.seats.map((s) => s.score);
const light = (g: Game) => (g.state().weights[0].side ? 'left' : 'right');
const heavy = (g: Game) => (g.state().weights[0].side ? 'right' : 'left');

describe('két kosár', () => {
  test('a nehezebb kosár leszakad, a fent maradó annyi pontot kap, ahányan lezuhantak', () => {
    const g = game(1, 4, 4);
    assert.deepEqual(g.state().where, ['bal', 'jobb', 'bal', 'jobb', 'ures', 'ures']);
    until(g, 'valt', 0.5); const jo = heavy(g), rossz = light(g); // Egy a súlyos oldalra, három a könnyűre: 2 a 3 ellen.
    g.pick(0, jo); for (const i of [1, 2, 3]) g.pick(i, rossz);
    until(g, 'zuhan'); assert.deepEqual(g.state().down, rossz === 'left' ? [true, false] : [false, true]);
    assert.equal(g.w.rules!.tension, null);
    const events = until(g, 'zuhan', 1.5);
    assert.deepEqual(events.filter((e) => e.type === 'out').map((e) => e.slot), [1, 2, 3]);
    assert.ok(g.w.actors[1].y < GOO && g.w.actors[0].y > 0.5);
    assert.deepEqual(scores(g), [3, 0, 0, 0, 0, 0]);
    until(g, 'valt'); assert.ok(g.state().where.slice(1, 4).every((w) => w === (rossz === 'left' ? 'bal' : 'jobb')), 'mindenki abban a kosárban jön vissza');
  });
  test('a választás titkos: senki sem mozdul és a kijelző sem változik, amíg egyszerre el nem ugranak', () => {
    const at = (to: 'left' | 'right') => { const g = game(3, 4, 4); until(g, 'valt', 0.5); g.pick(0, to); until(g, 'valt', 1.2); return g; };
    const a = at('left'), b = at('right');
    assert.deepEqual(a.state(), b.state()); assert.deepEqual(a.w.actors.map((p) => [p.x, p.y, p.z, p.angle]), b.w.actors.map((p) => [p.x, p.y, p.z, p.angle]));
    assert.equal(a.state().kesz, '100000');
    // A saját telefonján viszont látja.
    assert.deepEqual(a.w.controls(0).buttons.map((x) => !!x.on), [true, false]); assert.deepEqual(b.w.controls(0).buttons.map((x) => !!x.on), [false, true]);
    assert.ok(a.w.controls(1).buttons.every((x) => !x.on));
  });
  test('a korai választás megmarad, és az átváltást nem árulja el a figura mozgása', () => {
    const a = game(5, 4, 4), b = game(5, 4, 4);
    for (const g of [a, b]) { g.pick(0, 'right'); until(g, 'valt', 0.1); assert.equal(g.state().kesz[0], '1'); }
    b.pick(0, 'left');
    for (let i = 0; i < 30; i++) {
      assert.deepEqual(a.w.step(DT), b.w.step(DT));
      assert.deepEqual(a.w.snapshot(), b.w.snapshot());
    }
    assert.equal(b.w.controls(0).buttons[0].on, true);
  });
  test('meggondolhatja magát, amíg el nem ugranak; utána a gomb hatástalan; aki nem nyom, marad', () => {
    const g = game(1, 4, 4); until(g, 'valt', 0.3); g.pick(0, 'right'); until(g, 'valt', 0.6); g.pick(0, 'left'); g.pick(2, 'right');
    until(g, 'recseg'); g.pick(0, 'right'); g.pick(1, 'left');
    until(g, 'recseg', 1); assert.deepEqual(g.state().where.slice(0, 4), ['bal', 'jobb', 'jobb', 'jobb']);
  });
  test('mindenki egyszerre ér át jóval a szakadás előtt, és ami a kijelzőn áll, az dönt', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = game(seed, 2 + (seed % 5));
      while (!g.w.done) {
        until(g, 'recseg', 1.02); const { suly, where } = g.state(); assert.ok(!where.includes('ugrik')); assert.notEqual(suly[0], suly[1], 'nincs holtpont');
        until(g, 'zuhan'); assert.deepEqual(g.state().down, [suly[0] > suly[1], suly[1] > suly[0]]);
        const round = g.menet(); while (g.menet() === round) g.w.step(DT);
      }
    }
  });
  test('a súlyok már a választás előtt a helyükön vannak, egy oldalon, és egymagukban sosem nehezebbek mindenkinél', () => {
    const sok = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) for (const players of [2, 3, 4, 5, 6]) {
      const g = game(seed, players);
      while (!g.w.done) {
        until(g, 'valt'); const { weights } = g.state();
        assert.ok(weights.every((w) => w.h === 0 && w.side === weights[0].side)); assert.ok(weights.length < players && weights.length <= 3); assert.equal((weights.length + players) % 2, 1);
        if (players >= 3) assert.ok(weights.length + 1 < players - 1, `${players} főnél ${weights.length} súllyal a magányos blöff sem nyerhet`);
        sok.add(weights.length); until(g, 'recseg'); assert.equal(g.state().weights.length, weights.length);
        until(g, 'zuhan'); const round = g.menet(); while (g.menet() === round) g.w.step(DT);
      }
    }
    assert.deepEqual([...sok].sort(), [0, 1, 2, 3]);
  });
  test('ha mindenki választott, 3-2-1 és ugrás, különben kivárja az időt', () => {
    const g = game(2, 3, 3); until(g, 'valt', 0.5); assert.equal(g.w.rules!.count, null); for (const i of [0, 1, 2]) g.pick(i, 'left');
    const seen: (number | null)[] = []; while (g.state().phase === 'valt') { g.w.step(DT); const c = g.w.rules!.count ?? null; if (seen.at(-1) !== c) seen.push(c); }
    assert.deepEqual(seen, [3, 2, 1, null]);
    const h = game(2, 3, 3); until(h, 'valt', TIMING.settle - 0.1); assert.equal(h.state().phase, 'valt');
  });
  test('az utolsó menet dupla: előtte DUPLA! látszik, máskor nem, és kétszeres pont jár', () => {
    const g = game(1, 3, 3), count = new Set<string>();
    while (g.menet() < ROUNDS - 1) { assert.notEqual(g.w.rules!.count, 4); g.w.step(DT); }
    const elotte = scores(g);
    while (g.state().phase !== 'valt') { count.add(String(g.w.rules!.count)); g.w.step(DT); } assert.ok(count.has('4')); assert.equal(g.w.rules!.count, null);
    until(g, 'zuhan'); const { where } = g.state(), le = where.filter((w) => w === 'zuhan').length;
    while (!g.w.done) g.w.step(DT);
    assert.deepEqual(scores(g).map((p, i) => p - elotte[i]), where.map((w) => (w === 'bal' || w === 'jobb' ? 2 * le : 0)));
  });
  test('nincs biztos recept: egyik vak taktika sem nyer sokat, és az alanyok esélye is közeli', () => {
    const N = Number(process.env.MERES) || 100, first = (all: number[], i: number) => { const max = Math.max(...all); return all[i] === max ? 1 / all.filter((p) => p === max).length : 0; };
    const wins = [0, 0, 0, 0], tactics: Record<string, (g: Game) => 'left' | 'right' | null> = { marad: () => null, konnyebb: light, nehezebb: heavy, bal: () => 'left' };
    const got: Record<string, number> = {}; let zuhant = 0, menetek = 0;
    for (let seed = 1; seed <= N; seed++) {
      const b = game(seed); let phase = '';
      while (!b.w.done) { b.w.step(DT); const s = b.state(); if (s.phase === 'zuhan' && phase !== 'zuhan') { menetek++; zuhant += s.where.filter((w) => w === 'zuhan').length; } phase = s.phase; }
      wins.forEach((_, i) => { wins[i] += first(scores(b), i) / N; });
      for (const [name, choose] of Object.entries(tactics)) {
        const g = game(seed, 4, 1);
        while (!g.w.done) { const s = g.state(); if (s.phase === 'valt' && s.kesz[0] === '0' && s.t > 0.5) { const to = choose(g); if (to) g.pick(0, to); } g.w.step(DT); }
        got[name] = (got[name] ?? 0) + first(scores(g), 0) / N;
      }
    }
    if (process.env.MERES) console.log(wins.map((w) => w.toFixed(2)).join(' '), JSON.stringify(got), (zuhant / menetek).toFixed(2));
    for (const [name, share] of Object.entries(got)) assert.ok(share > 0.1 && share < 0.45, `${name} ${share}`);
    assert.ok(Math.min(...wins) > 0.14 && Math.max(...wins) < 0.4, wins.join()); assert.ok(zuhant / menetek > 1.3 && zuhant / menetek < 3, String(zuhant / menetek));
  });
  test('véletlen nyomkodás, ki-be lépő játékosok: nincs NaN, nincs holtpont, és véget ér', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const g = game(seed, 6, 6), r = new Rng(seed * 13); let t = 0;
      for (; !g.w.done; t += DT) {
        const slot = r.int(0, 5); assert.ok(t < 60);
        if (r.chance(0.1)) g.pick(slot, r.chance(0.5) ? 'left' : 'right'); if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5)); if (r.chance(0.004)) g.w.resetSlot(slot); if (r.chance(0.002)) g.w.seats[slot].out = true;
        g.w.step(DT); const s = g.state(); assert.ok([s.tilt, ...s.y, ...g.w.actors.flatMap((a) => [a.x, a.y, a.z, a.angle]), ...scores(g)].every(Number.isFinite)); assert.ok(s.weights.length <= 4);
        if (s.phase === 'zuhan') assert.notEqual(s.down[0], s.down[1]);
      }
    }
  });
  test('2-6 fővel, menet közben kilépővel is végigmegy, 40-60 mp alatt', () => {
    for (let players = 2; players <= 6; players++) {
      const g = game(players * 7, players, 2); let frames = 0, rounds = 0, phase = '';
      while (!g.w.done && frames < 60 * 70) {
        if (++frames === 600) g.w.setBot(0, true); // Kilépett, bot jön helyette.
        if (frames === 900 && players > 2) g.w.seats[1].out = true; // Ez a hely kiürül.
        g.w.step(DT); const s = g.state(); if (s.phase === 'zuhan' && phase !== s.phase) rounds++; phase = s.phase;
      }
      assert.equal(rounds, ROUNDS); assert.ok(frames / 60 > 40 && frames / 60 <= 60, `${players} fő: ${frames / 60} mp`);
    }
  });
});

test('kosár: a lufi eggyel könnyíti a kosarát, súllyal sosem keveredik, és holtpont vele sincs', () => {
  let lufi = 0, suly = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const w = new Vilag(seed); w.setMode('kosar'); let elso = true;
    while (!w.done) {
      const s = w.extra() as Kos;
      assert.ok(s.suly.every((n) => n >= -1 && n <= 9), 'a kijelző -1 és 9 között tud számot írni');
      if (s.phase === 'valt' && s.weights.length) {
        const l = s.weights[0].lufi; assert.ok(s.weights.every((x) => x.lufi === l)); if (elso) assert.ok(!l, 'az első menet mindig súly'); if (l) lufi++; else suly++;
        const { side } = s.weights[0], ul = s.where.filter((x) => x === (side ? 'jobb' : 'bal')).length; if (s.where.every((x) => x !== 'ugrik')) assert.equal(s.suly[side], ul + (l ? -1 : 1) * s.weights.length);
      }
      if (s.phase === 'zuhan') { elso = false; assert.notEqual(s.down[0], s.down[1]); }
      w.step(1 / 60);
    }
  }
  assert.ok(lufi > 500 && suly > 500, `${lufi} ${suly}`);
});
