import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Boomerang, slingshot } from '../../src/game/aim.ts';
import { Balance } from '../../src/game/balance.ts';
import { ClockSync } from '../../src/game/fairtime.ts';
import { PHASE, RoundFlow } from '../../src/game/phases.ts';
import { Rng } from '../../src/game/rng.ts';
import { adjustments, placePoints, placings, winners } from '../../src/game/scoring.ts';
import { DT, near } from './helpers.ts';

describe('véletlen', () => {
  test('azonos mag azonos, más mag más sorozat', () => {
    const seq = (s: number) => { const r = new Rng(s); return Array.from({ length: 20 }, () => r.next()); };
    assert.deepEqual(seq(7), seq(7)); assert.notDeepEqual(seq(7), seq(8));
  });
  test('egyenletes, és a határokat tartja', () => {
    const r = new Rng(1), n = [0, 0, 0, 0]; for (let i = 0; i < 40000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); n[v - 2]++; }
    for (const c of n) assert.ok(Math.abs(c - 10000) < 500);
  });
  test('a keverés semmit sem veszít el, és az eredetit nem bántja', () => {
    const src = [1, 2, 3, 4, 5, 6], out = new Rng(3).shuffle(src); assert.deepEqual(src, [1, 2, 3, 4, 5, 6]); assert.deepEqual([...out].sort(), src);
  });
  test('üres listából hibát dob', () => assert.throws(() => new Rng(1).pick([])));
});

describe('billegő teher', () => {
  const sim = (b: Balance, s: number, ax: (t: number) => number) => { for (let i = 0; i < s * 60; i++) if (b.step(DT, ax(i / 60), 0)) return i / 60; return null; };
  test('állva nem borul fel', () => { const b = new Balance(); assert.equal(sim(b, 30, () => 0), null); assert.equal(b.danger, 0); });
  test('óvatos indulást kibír, rángatást nem', () => {
    assert.equal(sim(new Balance(), 5, (t) => (t < 0.5 ? 8 : 0)), null);
    assert.notEqual(sim(new Balance(), 6, (t) => (Math.sin(t * 4) > 0 ? 45 : -45)), null);
  });
  test('gyorsulással ellentétesen dől, majd visszaáll', () => {
    const b = new Balance(); sim(b, 0.2, () => 15); assert.ok(b.leanX < 0); sim(b, 5, () => 0); assert.ok(b.danger < 0.05);
  });
  test('az ütközés ugyanúgy a mozgás ellen billenti, és a nagyobb jobban', () => {
    const lean = (v: number) => { const b = new Balance(); b.knock(v, 0); sim(b, 0.3, () => 0); return b.leanX; }; assert.ok(lean(4) < 0 && lean(8) < lean(4) && lean(-4) > 0);
  });
  test('billegősebb teher hamarabb leesik', () => {
    const f = () => 40; const a = sim(new Balance(1), 5, f), c = sim(new Balance(1.6), 5, f); assert.ok(c !== null && (a === null || c < a));
  });
  test('egyszer jelez leesést, alaphelyzet után újra használható', () => {
    const b = new Balance(); b.knock(80, 0); let falls = 0; for (let i = 0; i < 300; i++) if (b.step(DT, 60, 0)) falls++;
    assert.equal(falls, 1); b.reset(); assert.equal(b.danger, 0); assert.equal(b.fallen, false);
  });
  test('hibás bemenettől nem romlik el', () => { const b = new Balance(); b.step(DT, NaN, Infinity); b.knock(NaN, 0); assert.ok(Number.isFinite(b.danger)); });
});

describe('célzás és visszatérő fej', () => {
  test('a húzással szemben lő', () => { const s = slingshot(0, 1)!; assert.ok(near(Math.cos(s.angle), -1)); const r = slingshot(-1, 0)!; assert.ok(near(Math.sin(r.angle), 1)); });
  test('véletlen érintés nem lövés, az erő 0 és 1 közötti', () => {
    assert.equal(slingshot(0.05, 0.05), null); assert.equal(slingshot(NaN, 1), null); assert.equal(slingshot(9, 9)!.power, 1);
    assert.ok(slingshot(0.3, 0)!.power < slingshot(0.6, 0)!.power);
  });
  test('kimegy, visszajön, közben nem lőhető újra', () => {
    const b = new Boomerang(); assert.ok(b.launch(0, 0, { angle: 0, power: 1 })); assert.equal(b.launch(0, 0, { angle: 0, power: 1 }), false);
    let far = 0, home = 0; for (let i = 0; i < 200; i++) { if (b.step(DT, 0, 0)) home++; far = Math.max(far, b.z); }
    assert.ok(near(far, 11, 0.01)); assert.equal(home, 1); assert.equal(b.state, 'home');
  });
  test('mozgó gazdához is hazatalál, találatkor azonnal fordul', () => {
    const b = new Boomerang(); b.launch(0, 0, { angle: 0, power: 1 }); b.step(DT, 0, 0); b.turnBack(); assert.equal(b.state, 'back');
    let x = 0, home = false; for (let i = 0; i < 300 && !home; i++) { x += 8 * DT; home = b.step(DT, x, 0); } assert.ok(home);
  });
  test('gyenge lövés is elindul és hazaér', () => { const b = new Boomerang(); b.launch(0, 0, { angle: 1, power: 0 }); let n = 0; while (!b.step(DT, 0, 0) && n++ < 500); assert.ok(n < 60); });
});

describe('igazságos időzítés', () => {
  test('eltérő telefonórával is a valódi időt adja', () => {
    const c = new ClockSync(); for (const rtt of [90, 20, 60]) c.add(1000, 501000 + rtt / 2, 1000 + rtt);
    assert.ok(near(c.offset, 500000)); assert.ok(near(c.happenedAt(505000, 5040), 5000));
  });
  test('a javítás legfeljebb 100 ms, és sosem a jövőbe mutat', () => {
    const c = new ClockSync(); c.add(0, 0, 0); assert.equal(c.happenedAt(0, 5000), 4900); assert.equal(c.happenedAt(9999, 5000), 5000);
  });
  test('mérés vagy érvényes idő nélkül az érkezés számít', () => {
    const c = new ClockSync(); assert.equal(c.happenedAt(1, 5000), 5000); c.add(0, NaN, 10); c.add(10, 5, 0); assert.equal(c.ready, false);
    c.add(0, 5, 10); assert.equal(c.happenedAt(NaN, 5000), 5000);
  });
  test('ingadozó hálózaton a legrosszabb hiba a legjobb mérés késésének fele alatt marad', () => {
    const r = new Rng(5), c = new ClockSync(); let best = Infinity;
    for (let i = 0; i < 20; i++) { const up = r.range(3, 80), down = r.range(3, 80); best = Math.min(best, up + down); c.add(i * 500, i * 500 + down + 777, i * 500 + up + down); }
    assert.ok(Math.abs(c.offset - 777) <= best / 2);
  });
});

describe('próba, ready, játék', () => {
  const go = (f: RoundFlow, s: number, humans: number[]) => { const seen: string[] = []; for (let i = 0; i < s * 60; i++) { const p = f.step(DT, humans); if (p) seen.push(p); } return seen; };
  test('teljes menet', () => {
    const f = new RoundFlow(10); go(f, 5, [0, 1]); assert.equal(f.phase, 'practice'); f.setReady(0); f.setReady(1);
    assert.deepEqual(go(f, PHASE.countdown + 10.2, [0, 1]), ['countdown', 'play', 'results']);
  });
  test('az utolsó játékosra is vár', () => {
    const f = new RoundFlow(10); f.setReady(0); go(f, 60, [0, 1, 2]); assert.equal(f.phase, 'practice');
    f.setReady(1); go(f, 14.5, [0, 1, 2]); assert.equal(f.phase, 'practice'); go(f, 90, [0, 1, 2]); assert.equal(f.phase, 'practice'); f.setReady(2); go(f, 1, [0, 1, 2]); assert.equal(f.phase, 'countdown');
  });
  test('visszavont ready újraindítja a várakozást', () => {
    const f = new RoundFlow(10); f.setReady(0); f.setReady(1); go(f, 10, [0, 1, 2]); f.setReady(1, false); go(f, 1, [0, 1, 2]); assert.equal(f.left, null);
    f.setReady(1); go(f, 10, [0, 1, 2]); assert.equal(f.phase, 'practice');
  });
  test('egyedül nincs visszaszámlálás, amíg nem kész', () => { const f = new RoundFlow(10); go(f, 60, [4]); assert.equal(f.phase, 'practice'); f.setReady(4); go(f, 0.1, [4]); assert.equal(f.phase, 'countdown'); });
  test('aki lelép, nem tartja fel a többit; ember nélkül nem indul', () => {
    const f = new RoundFlow(10); f.setReady(0); go(f, 1, [0, 1, 2]); go(f, 0.1, [0]); assert.equal(f.phase, 'countdown'); const g = new RoundFlow(10); go(g, 30, []); assert.equal(g.phase, 'practice');
  });
  test('játék közben a ready hatástalan, a kör előbb is befejezhető', () => {
    const f = new RoundFlow(30); f.finish(); assert.equal(f.phase, 'practice'); f.setReady(0); go(f, 4, [0]); assert.equal(f.phase, 'play'); f.setReady(3); assert.equal(f.isReady(3), false); f.finish(); assert.equal(f.phase, 'results');
  });
});

describe('pontozás', () => {
  test('helyezés, holtverseny, finálé', () => {
    assert.deepEqual(placings([5, 9, 1]), [2, 1, 3]); assert.deepEqual(placings([5, 5, 1]), [1, 1, 3]);
    assert.deepEqual(placePoints([6, 5, 4, 3, 2, 1]), [10, 7, 5, 3, 2, 1]); assert.deepEqual(placePoints([1, 2], true), [14, 20]);
  });
  test('segítség és hátrány csak a második játék után, a küszöbtől', () => {
    assert.deepEqual(adjustments([30, 0], 1), [null, null]);
    assert.deepEqual(adjustments([30, 20, 15, 16], 2), ['handicap', null, 'help', null]);
    assert.deepEqual(adjustments([30, 21, 15], 2), [null, null, 'help']);
    assert.deepEqual(adjustments([30, 30, 0], 3), [null, null, 'help']);
  });
  test('csak a kijelölt helyek között rangsorol, holtverseny lehetséges', () => { assert.deepEqual(winners([50, 20, 20], [false, true, true]), [1, 2]); assert.deepEqual(winners([5], [false]), []); });
});
