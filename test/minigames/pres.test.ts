import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { CLOSE, ROUNDS, TIMING, WINDOW } from '../../src/minigames/pres/rules.ts';
import { SAFE_Z, type PresState } from '../../src/minigames/pres/state.ts';
import { World } from '../../src/server/world.ts';
import { MODES } from '../../src/shared/modes.ts';
import { World as Vilag } from '../../src/server/world.ts';
import { KEDVEK, type PresState as Pr } from '../../src/minigames/pres/state.ts';

const DT = 1 / 60, LIMIT = MODES.find((m) => m.id === 'pres')!.seconds;
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'pres');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('pres');
  return { w, state: () => w.extra() as unknown as PresState, scores: () => w.seats.map((s) => s.score) };
}
type Game = ReturnType<typeof game>;
function until(g: Game, stop: () => boolean): number {
  for (let i = 0; i < 60 * 120; i++) { if (stop()) return i * DT; g.w.step(DT); }
  assert.fail('nem jött el');
}
/** A csapás ideje ismert, így a teszt nem a véletlenen múlik. */
const slamAt = (g: Game, at: number) => { (g.w.rules as unknown as { slamAt: number }).slamAt = at; };

describe('prés: szabályok', () => {
  test('aki később ugrik ki, többet kap; aki alatta marad, semmit', () => {
    const g = game(1, 4, 4);
    slamAt(g, 5);
    until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 1); g.w.press(2, 'tap', 1);
    until(g, () => g.state().t >= 2); g.w.press(0, 'tap', 1);
    until(g, () => g.state().t >= 4); g.w.press(1, 'tap', 1);
    until(g, () => g.state().phase === 'lent');
    assert.deepEqual(g.state().where.slice(0, 5), ['kint', 'kint', 'kint', 'lapos', 'ures']);
    until(g, () => g.state().phase === 'fel');
    assert.deepEqual(g.scores(), [2, 3, 1, 0, 0, 0]);
  });
  test('kiugrás előtt és után a gomb nem csinál semmit, visszaugrani nem lehet', () => {
    const g = game(1, 2, 2);
    g.w.press(0, 'tap', 1); g.w.step(DT); assert.equal(g.state().where[0], 'alatt');
    slamAt(g, 6);
    until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 1); g.w.press(0, 'tap', 1); g.w.press(0, 'tap', 1);
    until(g, () => g.state().t >= 2); g.w.press(0, 'tap', 1); g.w.step(DT);
    assert.equal(g.state().where[0], 'kint'); assert.ok(Math.abs(g.w.actors[0].z - SAFE_Z) < 0.01);
  });
  test('ha mindenki kiugrott, hamar lecsap', () => {
    const g = game(1, 3, 3); slamAt(g, 7);
    until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 1);
    for (const i of [0, 1, 2]) g.w.press(i, 'tap', 1);
    assert.ok(until(g, () => g.state().phase === 'lent') < 0.9);
    until(g, () => g.state().phase === 'fel'); assert.deepEqual(g.scores(), [0, 0, 0, 0, 0, 0]);
  });
  test('a csapás ideje nem kerül a kijelzőhöz', () => assert.deepEqual(Object.keys(game(1).state()).sort(), ['close', 'height', 'kedv', 'kind', 'phase', 't', 'where']));
  test('az utolsó menet dupla: előtte DUPLA!, 3, 2, 1, RAJT, és kétszeres pont jár', () => {
    const g = game(5, 4, 4), seen: (number | null)[] = [], menet = () => (g.w.rules as unknown as { round: number }).round;
    until(g, () => menet() === ROUNDS - 1); assert.deepEqual(g.scores(), [0, 0, 0, 0, 0, 0], 'aki sosem ugrik, nem kap semmit');
    until(g, () => { const c = g.w.rules!.count!; if (seen.at(-1) !== c) seen.push(c); return g.state().phase === 'ereszkedik'; });
    assert.deepEqual(seen.filter((c) => c !== null), [4, 3, 2, 1, 0]);
    slamAt(g, 4); until(g, () => g.state().t >= 1); g.w.press(3, 'tap', 1); until(g, () => g.state().t >= 2); g.w.press(1, 'tap', 1);
    until(g, () => g.w.done); assert.deepEqual(g.scores(), [0, 6, 0, 4, 0, 0]);
  });
  test('egyszerre ugrók ugyanannyit kapnak, 2 és 6 fővel is', () => {
    for (const [n, jo] of [[2, [0, 0]], [6, [4, 4, 0, 0, 0, 0]]] as const) {
      const g = game(2, n, n); slamAt(g, 5); until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 1);
      g.w.press(0, 'tap', 1); g.w.press(1, 'tap', 1); until(g, () => g.state().phase === 'fel'); assert.deepEqual(g.scores().slice(0, n), jo);
    }
  });
  test('hajszálon múlt: a csapás előtt közvetlenül ugró jelölést kap, a korábbi nem', () => {
    const g = game(1, 4, 4); slamAt(g, 4);
    until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 2); g.w.press(0, 'tap', 1);
    until(g, () => g.state().t >= 4 + TIMING.slam - CLOSE + 0.05); g.w.press(1, 'tap', 1); assert.equal(g.state().close[1], false, 'előre nem derül ki');
    until(g, () => g.state().phase === 'lent'); assert.deepEqual(g.state().close, [false, true, false, false, false, false]);
    until(g, () => g.state().phase === 'be'); assert.ok(!g.state().close.includes(true));
  });
  test('lassú wifi: aki a csapás előtt nyomott, megmenekül, és a sorrend is a valódi nyomásé', () => {
    const g = game(1, 4, 4); slamAt(g, 4);
    until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 2); g.w.press(1, 'tap', 1); g.w.step(DT); g.w.press(0, 'tap', 1, 0.1);
    until(g, () => g.state().phase === 'lent' && g.state().t >= 0.05); g.w.press(2, 'tap', 1, 0.12); g.w.press(3, 'tap', 1, 0.02);
    assert.deepEqual(g.state().where.slice(0, 4), ['kint', 'kint', 'kint', 'lapos']); assert.equal(g.state().close[2], true);
    until(g, () => g.state().phase === 'fel'); assert.deepEqual(g.scores(), [1, 2, 3, 0, 0, 0]);
  });
  test('menetről menetre korábban csaphat le', () => { for (let i = 1; i < ROUNDS; i++) for (const k of [0, 1]) assert.ok(WINDOW[i][k] < WINDOW[i - 1][k]); });
  test('aki menet közben ül be, a következő menetben játszik, addig nincs a képen', () => {
    const g = game(1, 3, 3); until(g, () => g.state().phase === 'ereszkedik' && g.state().t >= 1); g.w.resetSlot(4);
    g.w.step(DT); assert.equal(g.state().where[4], 'ures'); g.w.press(4, 'tap', 1); assert.equal(g.state().where[4], 'ures');
    until(g, () => g.state().phase === 'lent'); until(g, () => g.state().phase === 'be'); assert.equal(g.state().where[4], 'alatt');
  });
  test('a csapás utáni dermedt csendben nem szól zene', () => {
    const g = game(3, 4, 4); until(g, () => g.state().phase === 'lent'); assert.equal(g.w.rules!.tension, null);
  });
});

test('prés: 200 mag, 2-6 fő: mindig véget ér időben, a csapás a megadott határok között jön', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = game(seed, 2 + (seed % 5)); let last = '', at = 0, rounds = 0; const [soon, late] = [0, 1].map((k) => WINDOW.map((w) => w[k]));
    const seconds = until(g, () => {
      const s = g.state();
      if (s.phase === 'lent' && last !== 'lent') { assert.ok(at <= late[rounds] + TIMING.slam + 0.05 && at >= Math.min(soon[rounds], 0.5) , `${seed}: ${at}`); rounds++; }
      last = s.phase; at = s.t;
      return g.w.done;
    });
    assert.ok(seconds < LIMIT, `${seed}: ${seconds}`); assert.equal(rounds, ROUNDS);
  }
});
test('prés: véletlen bemenet, ki-be lépő játékosok: nincs NaN, és véget ér', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = game(seed, 6, 6), r = new Rng(seed);
    until(g, () => {
      const slot = r.int(0, 5);
      if (r.chance(0.02)) g.w.press(slot, 'tap', 1);
      if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
      if (r.chance(0.005)) g.w.resetSlot(slot);
      for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.angle].every(Number.isFinite));
      return g.w.done;
    });
  }
});
test('prés: nincs biztos recept: se az azonnal ugró, se a mindig kiváró, se az utolsónak maradó nem nyer sokat', () => {
  const N = 120, alatt = (s: PresState) => s.where.filter((w) => w === 'alatt').length;
  let egyedul = 0;
  for (const [nev, menjen] of [['azonnal', () => true], ['5 mp', (s: PresState) => s.t >= 5], ['soha', () => false], ['utolsónak marad', (s: PresState) => { if (alatt(s) > 1) egyedul = s.t; return alatt(s) === 1 && s.t - egyedul > 0.25; }]] as const) {
    let won = 0;
    for (let seed = 1; seed <= N; seed++) {
      const g = game(seed, 4, 1); until(g, () => { const s = g.state(); if (s.phase === 'ereszkedik' && s.where[0] === 'alatt' && menjen(s)) g.w.press(0, 'tap', 1); return g.w.done; });
      const all = g.scores(), max = Math.max(...all); if (all[0] === max) won += 1 / all.filter((p) => p === max).length;
    }
    assert.ok(won / N < 0.5, `${nev}: ${won / N}`);
  }
});

test('prés: az első menet álmos, utána három különböző kedve jön a négyből', () => {
  const volt = new Set<number>();
  for (let seed = 1; seed <= 12; seed++) {
    const w = new Vilag(seed); w.setMode('pres'); const sor: number[] = [];
    while (!w.done) { const { kedv } = w.extra() as Pr; if (sor.at(-1) !== kedv) sor.push(kedv); w.step(1 / 60); }
    assert.equal(sor.length, 4); assert.equal(sor[0], 0); assert.equal(new Set(sor).size, 4); sor.forEach((k) => volt.add(k));
  }
  assert.equal(volt.size, KEDVEK.length);
});
