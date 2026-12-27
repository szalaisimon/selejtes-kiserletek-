import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { aimAssist } from '../../src/game/aim.ts';
import { collideActors, type Contact } from '../../src/game/contact.ts';
import { ITEM, Item, reachable } from '../../src/game/item.ts';
import { DT, actor, floor, level, near } from './helpers.ts';
const flat = level();

type A = ReturnType<typeof actor>;
/** Léptet, és visszaadja az összes ütközést. */
function play(list: A[], seconds: number, each?: (n: number) => void): Contact[] {
  const out: Contact[] = [];
  for (let n = 0; n < Math.round(seconds * 60); n++) { each?.(n); for (const a of list) a.step(DT, flat); out.push(...collideActors(list)); }
  return out;
}
const EAST = Math.PI / 2;
const kinds = (c: Contact[]) => [...new Set(c.map((x) => x.type))].join();

describe('nekifutás: puha tolakodás', () => {
  test('állónak nekifutva tolja, nem repíti: senki sem hagyja el a földet, és nem kábul', () => {
    const a = actor(-3), b = actor(0); a.move(1, 0);
    const c = play([a, b], 1.5, () => { assert.ok(a.grounded && b.grounded); assert.equal(a.stun + b.stun, 0); });
    assert.equal(kinds(c), 'push'); assert.ok(b.x > 1.5 && b.x < 8, String(b.x));
  });
  test('nem pattan vissza: a támadó sebessége sosem fordul meg', () => {
    const a = actor(-3), b = actor(0); a.move(1, 0); play([a, b], 1.5, () => assert.ok(a.vx > -0.01, String(a.vx)));
  });
  test('szemből egymásnak futva megállnak, nem pattannak szét', () => {
    const a = actor(-3), b = actor(3); a.move(1, 0); b.move(-1, 0); play([a, b], 2);
    assert.ok(near(a.x, -b.x, 1e-6)); assert.ok(b.x - a.x > 1.5 && b.x - a.x < 1.65, String(b.x - a.x)); assert.ok(Math.abs(a.vx) < 1.1);
  });
  test('egymásnak feszülve nem remegnek', () => {
    const a = actor(-1), b = actor(1); a.move(1, 0); b.move(-1, 0); play([a, b], 1); let min = 9, max = -9;
    play([a, b], 1, () => { min = Math.min(min, a.x); max = Math.max(max, a.x); }); assert.ok(max - min < 0.04, String(max - min));
  });
  test('hatan egy kupacban sem robbannak szét, és nem csúsznak egymásba', () => {
    const list = Array.from({ length: 6 }, (_, i) => actor(Math.cos(i) * 4, Math.sin(i) * 4));
    play(list, 4, () => list.forEach((a) => { a.move(-a.x, -a.z); assert.ok(a.speed < 9.5, String(a.speed)); assert.ok(a.grounded); }));
    for (const a of list) for (const b of list) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.15);
  });
  test('nehezebb lassabban tolható, a nehéz jobban tol', () => {
    const pushed = (ma: number, mb: number) => { const a = actor(-2), b = actor(0); a.mods.mass = ma; b.mods.mass = mb; a.move(1, 0); play([a, b], 1); return b.x; };
    assert.ok(pushed(1, 3) < pushed(1, 1) && pushed(1, 1) < pushed(3, 1));
  });
  test('súrolva elmegy mellette, nem akad el', () => { const a = actor(-3, 0.9), b = actor(0, -0.5); a.move(1, 0); play([a, b], 1); assert.ok(a.x > 3, String(a.x)); });
  test('távolodók nem ragadnak össze', () => { const a = actor(0), b = actor(1.2); a.vx = -5; b.vx = 5; collideActors([a, b]); assert.equal(a.vx, -5); assert.equal(b.vx, 5); });
  test('pontosan egymáson is szétválnak', () => { const a = actor(), b = actor(); collideActors([a, b]); assert.ok(Math.abs(a.x - b.x) > 1.5); });
});

describe('lökés', () => {
  const shoved = (from: number, set?: (a: A, b: A) => void) => { const a = actor(-from), b = actor(0); set?.(a, b); a.dash(a.angle || EAST); const c = play([a, b], 1.5); return { a, b, c }; };
  test('minden távolságból ugyanakkorát üt: 4,5-7 egységet repül', () => {
    const flown = [1.65, 2, 3, 4].map((d) => shoved(d).b.x);
    for (const x of flown) assert.ok(x > 4.5 && x < 7, String(x)); assert.ok(Math.max(...flown) - Math.min(...flown) < 0.3, flown.join());
  });
  test('a futás lendülete nem változtat rajta', () => { const run = shoved(3, (a) => { a.vx = 8; }).b.x; assert.ok(Math.abs(run - shoved(3).b.x) < 0.3); });
  test('egy lökés egy találat, a támadó ott marad, ahol talált', () => { const { a, c } = shoved(3); assert.deepEqual(c, [{ type: 'shove', by: 0, on: 1 }]); assert.ok(a.x > -2 && a.x < 0, String(a.x)); });
  test('becsapódáskor mindketten megállnak egy pillanatra, aztán repül', () => {
    const a = actor(-1.7), b = actor(0); a.dash(EAST); let still = 0;
    for (let n = 0; n < 12; n++) { const x = b.x; a.step(DT, flat); b.step(DT, flat); collideActors([a, b]); if (b.stun > 0 && b.x === x) still++; }
    assert.ok(still >= 3 && still <= 6, String(still)); assert.ok(b.x > 0.5);
  });
  test('az áldozat hátrafelé repül, a támadóval szemben', () => assert.ok(near(Math.cos(shoved(2).b.angle - -EAST), 1, 0.01)));
  test('a célzás irányába repül akkor is, ha kicsit mellé talált', () => { const { b } = shoved(2, (_, b) => { b.z = 0.7; }); assert.ok(b.x > 4 && Math.abs(b.z - 0.7) < b.x * 0.35, `${b.x} ${b.z}`); });
  test('hátrafelé és oldalra nem talál', () => { for (const t of [-EAST, 0, Math.PI]) { const a = actor(-1.7), b = actor(0); a.dash(t); assert.ok(!kinds(play([a, b], 0.3)).includes('shove')); } });
  test('egymásnak lökve mindketten hátrálnak, egyik sem jár jobban', () => {
    const a = actor(-2), b = actor(2); a.dash(EAST); b.dash(-EAST); const c = play([a, b], 1.5);
    assert.equal(c.filter((x) => x.type === 'clash').length, 1); assert.ok(!kinds(c).includes('shove')); assert.ok(near(a.x, -b.x, 1e-6)); assert.ok(b.x > 2.5, String(b.x));
  });
  test('akit épp eltaláltak, nem ütögethető folyamatosan', () => {
    const a = actor(-1.7), b = actor(0), c = actor(1.7, 0.2); a.dash(EAST); c.dash(-EAST); const first = play([a, b, c], 0.05).filter((x) => x.type === 'shove'); assert.equal(first.length, 1);
  });
  test('védett játékost nem lehet ellökni', () => { const { b, c } = shoved(2, (_, b) => { b.guard = 1; }); assert.ok(!kinds(c).includes('shove')); assert.ok(b.x < 3.5); });
  test('a nagy tömeg kevésbé repül, a nehéz támadó nagyobbat üt', () => {
    const base = shoved(2).b.x; assert.ok(shoved(2, (_, b) => { b.mods.mass = 2; }).b.x < base * 0.65); assert.ok(shoved(2, (a) => { a.mods.mass = 2; }).b.x > base * 1.2);
  });
  test('sorrendtől függetlenül ugyanaz történik', () => {
    const go = (flip: boolean) => { const a = actor(-2), b = actor(0, 0.4); a.dash(EAST); play(flip ? [b, a] : [a, b], 1.2); return [a.x, a.z, b.x, b.z]; };
    go(false).forEach((v, i) => assert.ok(near(v, go(true)[i], 1e-9)));
  });
  test('mellément lökés nem csúszik túl: legfeljebb 5 egység', () => { const a = actor(); a.dash(EAST); play([a], 1.5); assert.ok(a.x > 3 && a.x < 5, String(a.x)); });
});

describe('fejre ugrás és átugrás', () => {
  test('átugorva nincs ütközés', () => { const a = actor(0), b = actor(0.5, 0, 2.4); b.vy = 1; assert.equal(collideActors([a, b]).length, 0); assert.equal(a.x, 0); });
  test('a támadó felpattan, az áldozat elkábul', () => {
    for (const flip of [false, true]) {
      const low = actor(0), top = actor(0.3, 0, 1.9); top.vy = -8; top.grounded = false;
      const [hit] = collideActors(flip ? [top, low] : [low, top]);
      assert.equal(hit.type, 'stomp'); assert.equal(hit.on, flip ? 1 : 0);
      assert.ok(top.vy > 0 && low.stun > 0);
    }
  });
  test('irányítás nélkül sem ragad senki a másik fején: egy-két pattanás, aztán szétválnak', () => {
    for (const x of [0, 0.01, 0.7, 1.4]) for (const flip of [false, true]) {
      const low = actor(0), top = actor(x, 0, 5); top.grounded = false;
      const stomps = play(flip ? [top, low] : [low, top], 2.5).filter((c) => c.type === 'stomp');
      assert.ok(stomps.length >= 1 && stomps.length <= 2, `${x}: ${stomps.length}`); assert.ok(low.grounded && top.grounded); assert.ok(Math.hypot(top.x - low.x, top.z - low.z) > 1.5);
      const from = low.x; low.move(-1, 0); play([low, top], 0.5); assert.ok(from - low.x > 2, 'az alsó újra irányítható');
    }
  });
  test('láncban nem lehet kábítani: két fejre ugrás között az alsó mindig el tud menni', () => {
    const low = actor(0), top = actor(0, 0, 5); top.grounded = false; let free = 0, longest = 0, stunned = 0;
    play([low, top], 8, () => { top.move((low.x - top.x) * 3, (low.z - top.z) * 3); if (top.grounded) top.jump(); if (low.stun > 0) { stunned++; free = 0; } else { free++; } longest = Math.max(longest, free); });
    assert.ok(stunned > 20 && stunned < 8 * 60 * 0.7, String(stunned)); assert.ok(longest > 15);
  });
  test('nekifutásból a fejére ugró továbblendül, nem fordul vissza', () => {
    const low = actor(0), top = actor(-1, 0, 2.2); top.vx = 8; top.vy = -6; top.grounded = false; collideActors([low, top]);
    assert.equal(top.vx, 8); assert.ok(top.vy > 0 && low.stun > 0);
  });
  test('inaktív játékossal nem ütközik', () => { const a = actor(0), b = actor(1); assert.equal(collideActors([a, b], (i) => i !== 1).length, 0); assert.equal(b.x, 1); });
});

describe('célzássegítés', () => {
  const at = (deg: number, d: number) => ({ x: Math.sin(deg * Math.PI / 180) * d, z: Math.cos(deg * Math.PI / 180) * d });
  const aim = (...t: { x: number; z: number }[]) => Math.round(aimAssist({ x: 0, z: 0 }, 0, t, 4, 0.7) * 180 / Math.PI);
  test('közeli célra ráigazít, távolira és oldalra nem', () => { assert.equal(aim(at(25, 3)), 25); assert.equal(aim(at(-25, 3)), -25); assert.equal(aim(at(25, 6)), 0); assert.equal(aim(at(80, 2)), 0); assert.equal(aim(), 0); });
  test('több cél közül azt választja, amelyikre a játékos célzott', () => assert.equal(aim(at(35, 2), at(5, 2.5)), 5));
  test('az irány körbefordulásánál is jó', () => { const t = at(175, 3); assert.ok(near(aimAssist({ x: 0, z: 0 }, -Math.PI + 0.05, [t], 4, 0.7), Math.atan2(t.x, t.z))); });
});

describe('tárgyak', () => {
  const item = (x: number, z = 0, y: number = ITEM.radius) => { const i = new Item(); i.place(x, y, z); return i; };
  test('a legközelebbi elérhető szabad tárgyat adja', () => {
    const a = actor(); const far = item(1.9), close = item(1.2), taken = item(0.5), away = item(6); taken.holder = 3;
    assert.equal(reachable(a, [far, close, taken, away]), close); assert.equal(reachable(a, [away]), null);
  });
  test('a fej fölött követi a gazdáját', () => {
    const a = actor(3, 4); const i = item(0); i.holder = 0; i.step(DT, flat, [a]);
    assert.deepEqual([i.x, i.y, i.z], [3, ITEM.carryHeight, 4]);
  });
  test('eldobva a nézési irányba repül, eltalál, ellök, kábít', () => {
    const a = actor(), b = actor(0, 6); const i = item(0); i.holder = 0; i.step(DT, flat, [a, b]); i.throwFrom(a, 0);
    let hit = -1; for (let n = 0; n < 90 && hit < 0; n++) { i.step(DT, flat, [a, b]); hit = i.hit([a, b]); }
    assert.equal(hit, 1); assert.ok(b.vz > 5 && b.stun > 0 && !b.grounded);
  });
  test('minden távolságból eltalálja, aki szemben áll', () => {
    for (let far = 1.7; far <= 7; far += 0.3) {
      const a = actor(), b = actor(0, far), i = item(0); i.holder = 0; i.step(DT, flat, [a, b]); i.throwFrom(a, 0);
      let hit = -1; for (let n = 0; n < 60 && hit < 0; n++) { i.step(DT, flat, [a, b]); hit = i.hit([a, b]); }
      assert.equal(hit, 1, `${far.toFixed(1)} egység`);
    }
  });
  test('védett játékoson átrepül', () => { const a = actor(), b = actor(0, 4); b.guard = 9; const i = item(0); i.holder = 0; i.step(DT, flat, [a, b]); i.throwFrom(a, 0); for (let n = 0; n < 60; n++) { i.step(DT, flat, [a, b]); assert.equal(i.hit([a, b]), -1); } });
  test('kidobáskor nem találja el a dobót', () => {
    const a = actor(); const i = item(0); i.holder = 0; i.step(DT, flat, [a]); i.throwFrom(a, 0);
    for (let n = 0; n < 15; n++) { i.step(DT, flat, [a]); assert.equal(i.hit([a]), -1); }
  });
  test('gyengébb dobás közelebb esik, hibás erő sem okoz bajt', () => {
    const dist = (p: number) => { const a = actor(); const i = item(0); i.holder = 0; i.step(DT, flat, [a]); i.throwFrom(a, 0, p); for (let n = 0; n < 240; n++) i.step(DT, flat, [a]); return i.z; };
    assert.ok(dist(0.3) < dist(1) * 0.6); assert.ok(Number.isFinite(dist(NaN))); assert.ok(near(dist(50), dist(1)));
  });
  test('pattog, majd megáll a padlón, és többé nem talál', () => {
    const i = item(0, 0, 6); i.vx = 4; i.thrownBy = 0; let bounced = false;
    for (let n = 0; n < 600; n++) { i.step(DT, flat, []); if (i.vy > 1) bounced = true; }
    assert.ok(bounced); assert.ok(near(i.y, ITEM.radius, 1e-6)); assert.ok(Math.abs(i.vx) < 0.05); assert.equal(i.flying, false);
  });
  test('falról visszapattan', () => {
    const l = level({ shape: 'box', x: 5, z: 0, w: 1, d: 20, top: 6, height: 6 }); const i = item(0, 0, 2); i.vx = 15; let min = 99;
    for (let n = 0; n < 60; n++) { i.step(DT, l, []); min = Math.min(min, i.vx); assert.ok(i.x < 4.5); } assert.ok(min < -3);
  });
  test('futószalagon halad', () => {
    const belt = { blocks: [{ ...floor, flow: { x: 2, z: 0 } }], killY: -14 }; const i = item(0);
    for (let n = 0; n < 60; n++) i.step(DT, belt, []); assert.ok(near(i.x, 2, 0.1));
  });
});
