import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { HEIGHT, RUSH } from '../../src/minigames/kar/arm.ts';
import type { KarState } from '../../src/minigames/kar/state.ts';
import { World } from '../../src/server/world.ts';
import { MODES } from '../../src/shared/modes.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { World as Vilag } from '../../src/server/world.ts';
import { PROGRAMOK, type KarState as Ka } from '../../src/minigames/kar/state.ts';

// A közös kieséses menetek (pontozás, három menet, visszaszámlálás) és a kar hullámzása: kieses.test.ts.
const DT = 1 / 60, LIMIT = MODES.find((m) => m.id === 'kar')!.seconds;
function game(seed: number, players = 4, humans = players) {
  const w = new World(seed, 'kar');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('kar');
  return { w, state: () => w.extra() as KarState };
}
type Game = ReturnType<typeof game>;
/** Hibátlan játékos: pont időben ugrik. */
function perfect({ w, state }: Game, slot: number): void {
  const { angle, speed } = state(), a = w.actors[slot], d = Math.atan2(a.x, a.z) - angle, way = Math.atan2(Math.sin(d), Math.cos(d)) * Math.sign(speed);
  if (speed && a.grounded && a.y > -0.1 && way > 0 && way / Math.abs(speed) < 0.35) { w.press(slot, 'jump', 1); w.release(slot, 'jump'); }
}
function until(g: Game, stop: () => boolean, each: () => void = () => {}): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 130; i++) { if (stop()) return events; each(); events.push(...g.w.step(DT)); }
  assert.fail('nem jött el');
}
const drop = (g: Game, slot: number) => { const a = g.w.actors[slot]; a.x = 14 + slot; a.z = 0; a.y = -1; a.grounded = false; };
const scores = (g: Game) => g.w.seats.map((s) => s.score);

describe('söprögető', () => {
  test('hibátlan játékosokkal is lemegy mindhárom menet a játékidőn belül: a roham mindenkit elkap, és előtte jelez', () => {
    let longest = 0, longestRound = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const n = 2 + (seed % 5), g = game(seed, n); let t = 0, told = 0, was = 0;
      for (; !g.w.done; t += DT) {
        for (let i = 0; i < n; i++) perfect(g, i);
        g.w.step(DT); const s = g.state();
        if (s.phase === 'megy') { longestRound = Math.max(longestRound, s.t); if (Math.abs(s.want) === RUSH.top && Math.abs(was) !== RUSH.top) told = s.t; was = s.want; if (s.rush) assert.ok(s.t - told > 0.95, 'előre jelzi'); }
        assert.ok(t < LIMIT, `${seed}`);
      }
      longest = Math.max(longest, t);
      assert.equal(scores(g).reduce((a, b) => a + b, 0) > 0, true);
    }
    if (process.env.SZAM) console.log({ longest, longestRound });
    assert.ok(longest < LIMIT - 5 && longestRound < 32, `${longest} ${longestRound}`);
  });
  test('aki áll, azt az első kör elviszi; a kar alatt átugró marad, aki túl korán ugrik, ráesik', () => {
    const g = game(3, 2); until(g, () => g.state().phase === 'vege', () => perfect(g, 0));
    until(g, () => g.state().phase === 'indul'); assert.deepEqual(scores(g).slice(0, 2), [1, 0]);
    const h = game(3, 2); let jumped = false;
    until(h, () => h.state().phase === 'vege', () => { perfect(h, 0); const { angle, speed } = h.state(), a = h.w.actors[1], d = Math.atan2(a.x, a.z) - angle, way = Math.atan2(Math.sin(d), Math.cos(d)) * Math.sign(speed); if (!jumped && speed && way > 0 && way / Math.abs(speed) < 0.75) { jumped = true; h.w.press(1, 'jump', 1); } });
    assert.ok(jumped); until(h, () => h.state().phase === 'indul'); assert.deepEqual(scores(h).slice(0, 2), [1, 0]);
  });
  test('hajszál: aki épp a kar fölött húzza el a lábát, arról jelzés megy; aki magasan, arról nem', () => {
    for (const [y, n] of [[HEIGHT + 0.1, 1], [HEIGHT + 0.9, 0]] as const) {
      const g = game(6, 2); until(g, () => g.state().phase === 'megy' && Math.abs(g.state().speed) > 1);
      let safe = 0, last = 9;
      for (let i = 0; i < 60 * 20; i++) {
        for (const s of [0, 1]) { const a = g.w.actors[s]; a.y = s ? 4 : y; a.vy = 0; }
        for (const e of g.w.step(DT)) if (e.type === 'safe') { assert.equal(e.slot, 0); safe++; }
        const { angle } = g.state(), a = g.w.actors[0], d = Math.atan2(a.x, a.z) - angle, way = Math.atan2(Math.sin(d), Math.cos(d));
        if (way * last < 0 && Math.abs(way) < 1) break;
        last = way;
      }
      assert.equal(safe, n, String(y));
    }
  });
  test('a kiesett nem fordíthatja meg a kart', () => {
    const g = game(4, 4); until(g, () => g.state().phase === 'megy'); drop(g, 0); g.w.step(DT);
    g.w.press(0, 'tap', 1); assert.deepEqual(g.w.controls(0).buttons, []); assert.deepEqual(g.state().votes, []);
  });
  test('a kiesett nem gyorsíthat a karon', () => {
    const run = (tap: boolean) => {
      const g = game(6, 3), hover = () => { for (const i of [1, 2]) { const a = g.w.actors[i]; a.y = 3; a.vy = 0; } };
      until(g, () => g.state().phase === 'megy'); drop(g, 0); until(g, () => g.state().rush, hover);
      assert.deepEqual(g.w.controls(0).buttons, []);
      for (let i = 0; i < 125; i++) { hover(); if (tap) g.w.press(0, 'tap', i); g.w.step(DT); }
      return Math.abs(g.state().speed);
    };
    const extra = run(true) - run(false); assert.ok(Math.abs(extra) < 0.02, `${extra}`);
  });
  test('kilépő: nem ragad be a menet, a szavazata sem számít tovább', () => {
    const g = game(8, 3); until(g, () => g.state().phase === 'megy'); drop(g, 0); for (let i = 0; i < 30; i++) g.w.step(DT);
    g.w.press(0, 'tap', 1); g.w.seats[0].out = true; g.w.step(DT); assert.deepEqual(g.state().votes, []);
    g.w.seats[1].out = true; g.w.step(DT); g.w.step(DT); assert.equal(g.state().phase, 'vege');
    until(g, () => g.w.done);
  });
});

test('söprögető: az első menet az alapprogram, a többi más, és a CIKCAKK tényleg többször fordul meg', () => {
  const fordul = PROGRAMOK.map(() => 0), menet = PROGRAMOK.map(() => 0);
  for (let seed = 1; seed <= 30; seed++) {
    const w = new Vilag(seed); w.setMode('kar'); const sor: number[] = []; let elozo = 0;
    while (!w.done) { const s = w.extra() as Ka; if (sor.at(-1) !== s.program) { sor.push(s.program); menet[s.program]++; elozo = 0; } if (s.speed && Math.sign(s.speed) === -elozo) fordul[s.program]++; if (s.speed) elozo = Math.sign(s.speed); w.step(1 / 60); }
    assert.equal(sor[0], 0); assert.equal(new Set(sor).size, sor.length);
  }
  assert.ok(menet.every((n) => n > 5), `${menet}`); assert.ok(fordul[2] / menet[2] > 2 * fordul[0] / menet[0], `${fordul} ${menet}`);
});
