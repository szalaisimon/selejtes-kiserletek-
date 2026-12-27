import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { World } from '../../src/server/world.ts';
import { ports } from '../../src/minigames/gumikar/rules.ts';
import { HALF, LOOT, ROUND, SECTOR, type Arm, type GumikarState, type Kind, type Target } from '../../src/minigames/gumikar/state.ts';

const dt = 1 / 60;

/** Két azonosan célzó játékos a középen lévő egyetlen tárgyra lőhet. */
function setup(kind: Kind) {
  const w = new World(123);
  w.seats.forEach((s, i) => { s.out = i >= 2; w.setBot(i, false); });
  w.setMode('gumikar');
  const r = w.rules as unknown as { time: number; hands: (Arm & { clock: number })[]; targets: Target[] };
  for (const h of r.hands) h.clock = 0;
  r.targets = [{ kind, x: 0, z: 0, owner: -1 }];
  const step = (n: number) => { for (let i = 0; i < n; i++) w.step(dt); };
  return { w, r, step };
}

describe('Gumikar', () => {
  test('két játékos szemben, hatan két szemközti oldalt feleznek', () => {
    for (let n = 2; n <= 6; n++) {
      const points = ports(n);
      assert.equal(new Set(points.map(p => JSON.stringify(p))).size, n);
      for (const { x, z } of points) assert.equal(Math.max(Math.abs(x), Math.abs(z)), HALF + 0.75);
      assert.equal(points[0].z, -points[1].z);
      if (n === 6) for (const side of [-1, 1]) {
        const pair = points.filter(p => p.x * side > HALF);
        assert.equal(pair.length, 2); assert.equal(pair[0].z, -pair[1].z);
      }
    }
  });

  test('az első találat foglal, csak behúzás után jár pont, nem lehet újralőni', () => {
    const {w, r, step} = setup('mid');
    w.press(1, 'tap', 1); step(1); w.press(0, 'tap', 1); step(20);
    assert.equal(r.targets[0].owner, 1);
    assert.equal(w.seats[1].score, 0);
    const length = r.hands[1].length;
    w.press(1, 'tap', 2); assert.equal(r.hands[1].length, length);
    step(80);
    assert.deepEqual(w.seats.slice(0, 2).map(s => s.score), [0, 3]);
  });

  test('azonos időben érkező két kéz közül pontosan egy foghatja meg', () => {
    const {w, step} = setup('small');
    w.press(0, 'tap', 1); w.press(1, 'tap', 1); step(100);
    assert.deepEqual(w.seats.slice(0, 2).map(s => s.score).sort(), [0, 5]);
  });

  test('a nagy minta lassabb és kevesebbet ér, a bomba mínuszba vihet', () => {
    const times = (['big', 'mid', 'small', 'bomb'] as const).map(kind => {
      const { w, step } = setup(kind);
      w.press(0, 'tap', 1);
      let ticks = 0;
      while (!w.seats[0].score && ticks++ < 180) step(1);
      assert.equal(w.seats[0].score, LOOT[kind].points);
      return ticks;
    });
    assert.ok(times[0] > times[1] && times[1] > times[2]);
    assert.ok(LOOT.big.points < LOOT.mid.points && LOOT.mid.points < LOOT.small.points);
    assert.ok(LOOT.bomb.points < 0);
  });

  test('a kör végét jelző hang után az utolsó lövés még visszaér', () => {
    const { w, step, r } = setup('big');
    r.time = ROUND - 0.01;
    w.press(0, 'tap', 1); step(1); w.press(1, 'tap', 1);
    assert.equal(r.hands[1].length, 0); assert.equal(w.done, false);
    step(120); assert.ok(w.done); assert.equal(w.seats[0].score, 1);
  });

  test('a skála leng, a ritka arany mozog, az álló tárgyak helyben maradnak', () => {
    const w = new World(9, 'gumikar');
    w.seats.forEach((_, i) => w.setBot(i, false));
    const state = () => w.extra() as GumikarState, start = state();
    for (let i = 0; i < 310; i++) w.step(dt);
    const s = state(), gold = s.targets.find(t => t.kind === 'gold')!;
    assert.ok(gold); assert.ok(!start.targets.some(t => t.kind === 'gold'));
    assert.notEqual(start.arms[0].angle, s.arms[0].angle);
    assert.ok(s.arms.every(h => Math.abs(h.angle - h.axis) <= SECTOR + 0.001));
    w.step(dt); assert.notDeepEqual(state().targets.find(t => t.kind === 'gold'), gold);
    assert.deepEqual(state().targets.filter(t => t.kind !== 'gold'), start.targets);
    assert.ok(LOOT.gold.points > LOOT.small.points);
  });
});
