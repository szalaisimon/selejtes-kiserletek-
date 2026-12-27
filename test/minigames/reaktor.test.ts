import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { ROUNDS, TIMING, type Reaktor } from '../../src/minigames/reaktor/rules.ts';
import { LONGEST, ROW, worth } from '../../src/minigames/reaktor/state.ts';
import { World } from '../../src/server/world.ts';
import { findMode } from '../../src/shared/modes.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60, LIMIT = findMode('reaktor')!.seconds;
/** `humans` ember (0-tól), a többi hely bot, `players` fölött üres. */
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'reaktor');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  return { w, r: w.rules as Reaktor, state: () => (w.rules as Reaktor).state(), hold: (slot: number, on = true) => (on ? w.press(slot, 'hold', 1) : w.release(slot, 'hold')) };
}
type Game = ReturnType<typeof game>;
const run = (g: Game, seconds: number) => Array.from({ length: Math.round(seconds * 60) }, () => g.w.step(DT)).flat();
/** Addig léptet, amíg a szakasz a kért nem lesz (és legalább ennyi idő el nem telt belőle). */
function until(g: Game, phase: string, t = 0): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 60; i++) { const s = g.state(); if (s.phase === phase && s.t >= t) return events; events.push(...g.w.step(DT)); }
  assert.fail(`nem jött el: ${phase} ${t}`);
}
/** Csupa ember, mind nyomja, a robbanás ideje ismert. */
function charged(players: number, boomAt: number) {
  const g = game(1, players, players);
  for (let i = 0; i < players; i++) g.hold(i);
  until(g, 'tolt');
  (g.r as unknown as { boomAt: number }).boomAt = boomAt;
  return g;
}
const scores = (g: Game) => g.w.seats.map((s) => s.score);
/** Végigjátssza, és visszaadja, hány mp volt. */
function finish(g: Game, each?: () => void): number {
  for (let i = 1; i <= 60 * 60; i++) { each?.(); g.w.step(DT); if (g.w.done) return i / 60; }
  assert.fail('nem ért véget');
}

describe('reaktor: szabályok', () => {
  test('minél tovább tartja, annál több pont, az utolsó duplát kap, aki nem engedi el, kirepül', () => {
    const g = charged(4, 6);
    until(g, 'tolt', 2.5); g.hold(0, false); const first = run(g, DT);
    assert.deepEqual(first.filter((e) => e.type === 'score'), [{ type: 'score', slot: 0, points: 2 }]); assert.equal(g.state().pedals[0], 'elengedte');
    until(g, 'tolt', 3.5); g.hold(1, false);
    until(g, 'tolt', 5.5); g.hold(2, false); run(g, DT); assert.deepEqual(scores(g), [2, 3, 5, 0, 0, 0]);
    const end = [...until(g, 'vege'), ...run(g, 1.4)];
    assert.deepEqual(end.filter((e) => e.type === 'boom'), [{ type: 'boom', slot: -1 }]);
    assert.deepEqual(end.filter((e) => e.type === 'score'), [{ type: 'score', slot: 2, points: 5 }]);
    assert.deepEqual(end.filter((e) => e.type === 'out').map((e) => e.slot), [3]); assert.ok(g.w.actors[3].y > 9, 'kirepült a képből');
    assert.deepEqual(scores(g), [2, 3, 10, 0, 0, 0]); assert.deepEqual(g.state().pedals.slice(0, 4), ['elengedte', 'elengedte', 'utolso', 'robbant']);
  });
  test('ha a legtovább tartók felrobbannak, az kap duplát, aki utánuk a leghosszabban bírta', () => {
    const g = charged(3, 5); until(g, 'tolt', 2.2); g.hold(0, false); until(g, 'tolt', 4.2); g.hold(1, false); until(g, 'vege'); assert.deepEqual(scores(g).slice(0, 3), [2, 8, 0]);
  });
  test('azonos lépésben elengedők holtversenyben vannak, mindketten duplát kapnak', () => {
    const g = charged(3, 7); until(g, 'tolt', 2.2); g.hold(0, false); until(g, 'tolt', 4.5); g.hold(1, false); g.hold(2, false); until(g, 'vege'); assert.deepEqual(scores(g).slice(0, 3), [2, 8, 8]);
  });
  test('a robbanás lépésében elengedni még éppen jó, egy lépéssel később már nem', () => {
    for (const late of [0, 1]) {
      const g = charged(2, 4);
      while ((g.r as unknown as { t: number }).t + DT < 4) g.w.step(DT);
      if (late) g.w.step(DT);
      g.hold(0, false); g.w.step(DT); assert.equal(g.state().phase, 'vege'); assert.equal(g.w.seats[0].score > 0, !late);
    }
  });
  test('pontok: egész számok 1 és 7 között', () => {
    assert.deepEqual([0, 0.9, 2, 2.99, 3, 7.99].map(worth), [1, 1, 2, 2, 3, 7]);
  });
  test('a második körtől visszaszámlálás van, és a töltődés elején még rá lehet lépni', () => {
    const g = charged(2, 3); until(g, 'vege'); g.hold(0, false); g.hold(1, false); until(g, 'keszul'); const seen = new Set<number | null>();
    while (g.state().phase === 'keszul') { seen.add(g.r.count); g.w.step(DT); }
    assert.deepEqual([...seen], [null, 3, 2, 1]); assert.equal(g.r.count, 0); g.hold(1); g.w.step(DT); assert.deepEqual(g.state().pedals.slice(0, 2), ['var', 'tart']);
  });
  test('a lombik dühe semmit sem árul el a robbanásról', () => {
    let early = 0, late = 0;
    for (let seed = 0; seed < 200; seed++) for (const at of [4, 8]) { const g = game(seed, 4, 4); for (let i = 0; i < 4; i++) g.hold(i); until(g, 'tolt'); (g.r as unknown as { boomAt: number }).boomAt = at; until(g, 'tolt', 3.9); if (at === 4) early += g.state().duh; else late += g.state().duh; }
    assert.equal(early, late);
  });
  test('aki a töltődés elején sem nyomja, kimarad, később sem szállhat be, a következő körbe igen', () => {
    const g = game(1, 2, 2); g.hold(0); until(g, 'tolt', TIMING.late + 0.05); assert.deepEqual(g.state().pedals.slice(0, 2), ['tart', 'kimaradt']);
    g.hold(1); run(g, 1); assert.equal(g.state().pedals[1], 'kimaradt'); g.hold(0, false); until(g, 'vege'); assert.equal(g.w.seats[1].score, 0); assert.equal(g.w.seats[1].falls, 0);
    until(g, 'keszul'); until(g, 'tolt', TIMING.late + 0.05); assert.deepEqual(g.state().pedals.slice(0, 2), ['kimaradt', 'tart']);
  });
  test('a visszaszámlálás alatt lenyomott gomb már látszik és számít, az elengedett nem', () => {
    const g = game(1, 2, 2); g.hold(0); g.hold(1); g.hold(1, false); assert.deepEqual(g.state().pedals.slice(0, 3), ['tart', 'var', 'ures']); until(g, 'tolt'); assert.equal(g.state().pedals[0], 'tart');
  });
  test('ha mindenki elengedte, vagy senki sem nyomta meg, hamar jön a robbanás', () => {
    const g = charged(3, 8); until(g, 'tolt', 1); for (const i of [0, 1, 2]) g.hold(i, false);
    until(g, 'vege'); assert.deepEqual(scores(g).slice(0, 3), [2, 2, 2]);
    const idle = game(4, 4, 4); assert.ok(finish(idle) < ROUNDS * (TIMING.again + TIMING.late + TIMING.allOut + TIMING.pause) + 0.3); assert.deepEqual(scores(idle), [0, 0, 0, 0, 0, 0]);
  });
  test('megszakadt kapcsolat = elengedte, és a helyére ülő bot abban a körben már nem nyom', () => {
    const g = charged(3, 6); until(g, 'tolt', 3.2);
    g.w.release(0, 'hold'); g.w.setBot(1, true); g.w.step(DT); // 0: lezárt kapcsolat, 1: hosszú hallgatás után bot veszi át.
    assert.deepEqual(g.state().pedals.slice(0, 3), ['elengedte', 'elengedte', 'tart']); assert.deepEqual(scores(g).slice(0, 3), [3, 3, 0]);
    until(g, 'vege'); assert.equal(g.state().pedals[1], 'utolso');
  });
  test('kör közben beülő játékos a következő körtől játszik', () => {
    const g = charged(2, 6); g.w.resetSlot(2); g.w.setBot(2, false); g.hold(2); g.w.step(DT); assert.equal(g.state().pedals[2], 'kimaradt'); until(g, 'vege'); until(g, 'tolt'); assert.equal(g.state().pedals[2], 'tart');
  });
  test('a robbanás ideje nem kerül a kijelzőhöz', () => { assert.deepEqual(Object.keys(game(1).state()).sort(), ['duh', 'kind', 'pedals', 'phase', 't']); });
});

describe('reaktor: teljes játék botokkal', () => {
  test('300 mag, 2-6 fő: mindig véget ér időben, minden kör elején mindenki a pedálján áll', () => {
    for (let seed = 0; seed < 300; seed++) {
      const g = game(seed, 2 + (seed % 5)); let before = 'tolt', rounds = 0;
      const seconds = finish(g, () => {
        const s = g.state();
        if (s.phase === 'keszul' && before !== 'keszul') { rounds++; g.w.actors.forEach((a, i) => { if (s.pedals[i] !== 'ures') assert.ok(Math.abs(a.x) < 8 && a.z === ROW.z && a.y >= 0, `${seed}/${i}`); }); }
        if (s.phase === 'tolt') { assert.ok(s.t <= LONGEST); g.w.actors.forEach((a, i) => assert.ok(a.grounded && a.y === 0, `${seed}/${i}`)); }
        before = s.phase;
      });
      assert.ok(seconds < LIMIT - 5, `${seed}: ${seconds}`); assert.equal(rounds, ROUNDS);
      assert.ok(g.w.seats.every((s, i) => Number.isInteger(s.score) && s.score >= 0 && s.score <= ROUNDS * 14 && (!s.out || (s.score === 0 && g.state().pedals[i] === 'ures'))));
      assert.ok(g.w.seats.some((s) => s.score > 0), `${seed}: senki sem szerzett pontot`);
    }
  });
  test('aki sosem nyomja, vagy sosem engedi el, nem nyer; mindig 2 mp-nél elengedni gyengébb, mint a botok', () => {
    const N = 250;
    const play = (hold: (g: Game) => boolean) => {
      let own = 0, others = 0, wins = 0;
      for (let seed = 0; seed < N; seed++) {
        const g = game(seed + 1000, 4, 1);
        finish(g, () => { if (hold(g) !== g.w.seats[0].held) g.hold(0, hold(g)); });
        const [me, ...rest] = g.w.seats.slice(0, 4).map((s) => s.score);
        own += me / N; others += rest.reduce((a, b) => a + b, 0) / 3 / N; if (me >= Math.max(...rest)) wins++;
      }
      return { own: own / ROUNDS, others: others / ROUNDS, wins: wins / N };
    };
    const never = play(() => false), always = play(() => true), two = play((g) => g.state().phase === 'keszul' || (g.state().phase === 'tolt' && g.state().t < 2));
    assert.equal(never.wins, 0); assert.equal(always.wins, 0); assert.equal(never.own + always.own, 0);
    assert.ok(two.own < two.others - 0.3 && two.wins < 0.25, JSON.stringify(two));
    assert.ok(never.others > 2.5 && never.others < 3.5, JSON.stringify(never));
  });
  test('azonos mag pontosan azonos játékot ad', () => { const play = () => { const g = game(42); finish(g); return JSON.stringify(g.w.snapshot()); }; assert.equal(play(), play()); });
});

test('reaktor: véletlen bemenet, ki-be lépő játékosok: nincs NaN, és mindig véget ér', () => {
  for (let seed = 0; seed < 60; seed++) {
    const g = game(seed, 6, 6), r = new Rng(seed * 31 + 7);
    const seconds = finish(g, () => {
      const slot = r.int(0, 5);
      if (r.chance(0.1)) g.hold(slot, r.chance(0.6));
      if (r.chance(0.05)) g.w.setMove(slot, r.range(-1, 1), r.range(-1, 1));
      if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
      if (r.chance(0.005)) g.w.resetSlot(slot);
      for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.vx, f.vy, f.vz, f.angle, f.score].every(Number.isFinite) && Math.hypot(f.x, f.z) < 40);
      assert.ok(Number.isFinite(g.state().t));
    });
    assert.ok(seconds < LIMIT);
  }
});
