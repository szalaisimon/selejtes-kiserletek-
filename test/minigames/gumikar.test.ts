import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { World } from '../../src/server/world.ts';
import { ports } from '../../src/minigames/gumikar/rules.ts';
import { contact, first, HX, HZ, LINE, LOOT, ROUND, SECTOR, wall, type Arm, type GumikarState, type Kind, type Target } from '../../src/minigames/gumikar/state.ts';

const dt = 1 / 60;

/** Két játékos pontosan a középen lévő egyetlen tárgyra céloz. */
function setup(kind: Kind) {
  const w = new World(123);
  w.seats.forEach((s, i) => { s.out = i >= 2; w.setBot(i, false); });
  w.setMode('gumikar');
  const r = w.rules as unknown as { time: number; hands: (Arm & { clock: number })[]; targets: Target[] };
  for (const h of r.hands) { h.clock = 0; h.axis = Math.atan2(-h.x, -h.z); }
  r.targets = [{ id: 0, kind, x: 0, z: 0, owner: -1 }];
  const step = (n: number) => { for (let i = 0; i < n; i++) w.step(dt); };
  return { w, r, step };
}

describe('Gumikar', () => {
  test('egy sorban, a helyük sorrendjében állnak, a kép közepére igazítva, és senki sem lő ki a tálcából', () => {
    for (let n = 2; n <= 6; n++) {
      const row = ports(n);
      assert.equal(row.length, n);
      row.forEach(({ x, axis }, i) => {
        assert.ok(Math.abs(x) < HX - 1.5); assert.ok(Math.abs(x + row[n - 1 - i].x) < 1e-9);
        if (i) assert.ok(x - row[i - 1].x >= 3.6);
        assert.ok(axis * x <= 0, 'a szélső befelé fordul'); assert.ok(Math.abs(axis) + SECTOR < Math.PI / 2);
        for (const side of [-1, 0, 1]) {
          const h = { x, z: LINE, axis, angle: axis + side * SECTOR, length: 0, back: false }, far = wall(h);
          assert.ok(far > 5); assert.ok(Math.abs(h.x + Math.sin(h.angle) * far) <= HX + 1e-6 && h.z + Math.cos(h.angle) * far <= HZ + 1e-6);
        }
      });
    }
  });

  test('a lények nagyok, nem lógnak egymásba, és az aranybogár folyosója üres', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { targets } = new World(seed, 'gumikar').extra() as GumikarState;
      assert.equal(targets.length, 14); assert.equal(targets.filter((t) => t.kind === 'bomb').length, 3);
      targets.forEach((t, i) => {
        const r = LOOT[t.kind].radius;
        assert.ok(Math.abs(t.x) + r < HX && Math.abs(t.z) + r < HZ);
        for (const o of targets.slice(0, i)) assert.ok(Math.hypot(t.x - o.x, t.z - o.z) > r + LOOT[o.kind].radius);
        assert.ok(Math.abs(t.z - 1.75) > r + LOOT.gold.radius - 0.3);
      });
    }
  });

  test('a célzófény mindig arra mutat, amit a lövés tényleg elkap', () => {
    let caught = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = new World(seed, 'gumikar');
      w.seats.forEach((_, i) => w.setBot(i, false));
      for (let i = 0; i < 20 + seed * 5; i++) w.step(dt);
      const s = w.extra() as GumikarState, slot = seed % 6, { target, at } = first(s.arms[slot], s.targets);
      if (target?.kind === 'gold' || s.targets.some((t) => t.kind === 'gold')) continue;
      w.press(slot, 'tap', 1);
      let mine: Target | undefined;
      for (let i = 0; i < 120 && !mine; i++) { w.step(dt); mine = (w.extra() as GumikarState).targets.find((t) => t.owner === slot); }
      assert.equal(mine?.kind, target?.kind);
      if (target) { caught++; assert.ok(at === contact(s.arms[slot], target) && at < wall(s.arms[slot])); }
    }
    assert.ok(caught > 10);
  });

  test('aranylázban egyszerre több aranybogár is átrepül, és mindegyik el is tűnik', () => {
    const w = new World(5);
    w.seats.forEach((_, i) => w.setBot(i, false));
    w.setMode('gumikar', false, true);
    let most = 0;
    for (let i = 0; i < 60 * (ROUND - 1); i++) { w.step(dt); const g = (w.extra() as GumikarState).targets.filter((t) => t.kind === 'gold'); most = Math.max(most, g.length); assert.ok(g.every((t) => Math.abs(t.x) < HX)); }
    assert.ok(most >= 1 && most <= 2);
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
      const { w } = setup(kind), events: string[] = [];
      w.press(0, 'tap', 1);
      let ticks = 0;
      while (!w.seats[0].score && ticks++ < 180) for (const e of w.step(dt)) if (e.slot === 0) events.push(e.type);
      assert.equal(events.includes('hit'), kind === 'bomb', 'csak a bomba üt vissza');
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
  test('a szélső hely sem rosszabb a középsőnél', () => {
    for (const n of [4, 5, 6]) {
      const pont = Array(n).fill(0) as number[], db = 160;
      for (let seed = 1; seed <= db; seed++) {
        const w = new World(seed * 7919); w.seats.forEach((s, i) => { s.out = i >= n; }); w.setMode('gumikar');
        for (let i = 0; i < ROUND * 60 + 600 && !w.done; i++) w.step(dt);
        pont.forEach((_, i) => { pont[i] += w.seats[i].score / db; });
      }
      const atlag = pont.reduce((a, b) => a + b) / n;
      for (const p of pont) assert.ok(Math.abs(p / atlag - 1) < 0.09, `${n} fő: ${pont.map((x) => x.toFixed(1))}`);
    }
  });
});
