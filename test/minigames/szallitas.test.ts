import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import type { SzallitasState } from '../../src/minigames/szallitas/state.ts';
import { World } from '../../src/server/world.ts';
import { OLD_MODES } from '../../src/shared/modes.ts';
import { DT } from '../game/helpers.ts';

/** `people` kézzel irányított játékos, a többi hely üres. */
function table(people = 1, seed = 1): World {
  const w = new World(seed, 'szallitas');
  w.seats.forEach((s, i) => { s.out = i >= people; if (i < people) w.setBot(i, false); });
  return w;
}
const extra = (w: World) => w.extra() as SzallitasState;
const has = (w: World, slot = 0) => extra(w).loads[slot] !== null;
/** A hüvelykujj nem ugrik: a joystick kb. 0,1 mp alatt ér át az új helyre. */
function thumb(w: World, slot = 0) {
  let x = 0, z = 0;
  return (wx: number, wz: number) => { x += (wx - x) * 0.2; z += (wz - z) * 0.2; w.setMove(slot, x, z); };
}
type Point = [number, number] | (() => [number, number]);
/** Sorban végigmegy a pontokon adott erővel. Visszatér: a közben történt saját események. */
function walk(w: World, points: Point[], power: number, tremble = 0, rng = new Rng(3)): string[] {
  const me = w.actors[0], seen: string[] = [], move = thumb(w); let shake = 0;
  for (const p of points) {
    const [x, z] = typeof p === 'function' ? p() : p;
    for (let t = 0; t < 600 && Math.hypot(x - me.x, z - me.z) > 0.7; t++) {
      if (tremble && t % 5 === 0) shake = rng.range(-tremble, tremble);
      const a = Math.atan2(x - me.x, z - me.z) + shake; move(Math.sin(a) * power, Math.cos(a) * power);
      for (const e of w.step(DT)) if (e.slot === 0) seen.push(e.type);
    }
  }
  return seen;
}
/** Felvesz egy mintát, és megáll vele, amíg meg nem nyugszik. */
function loaded(z = 0, people = 1): World {
  const w = table(people); w.actors[0].place(-6, 0, z);
  for (let t = 0; t < 60 && !has(w); t++) { w.setMove(0, -0.5, 0); w.step(DT); }
  w.setMove(0, 0, 0); for (let t = 0; t < 180; t++) w.step(DT);
  assert.ok(has(w)); return w;
}
/** A két láda között át a leadóhoz, amelyik oldalon éppen van. */
const toPad = (w: World): Point[] => [[-3.5, 0.3], [0, 0], [3.3, -0.2], () => [5.6, extra(w).dropZ]];

describe('Instabil szállítás', () => {
  test('óvatosan, remegő ujjal is biztosan célba ér', () => {
    for (let seed = 1; seed <= 12; seed++) for (const power of [0.6, 0.7]) {
      const w = table(1, seed), seen = walk(w, [[-7.2, 0.3], ...toPad(w)], power, 0.25, new Rng(seed));
      assert.ok(seen.includes('grab') && seen.includes('deliver') && !seen.includes('drop'), `${seed}. mag, ${power}: ${seen}`);
      assert.equal(w.seats[0].score, 1);
    }
  });
  test('teljes sebességgel egyenesen még épp megy, de nagyot billen', () => {
    const w = loaded(0), move = thumb(w); let worst = 0;
    for (let t = 0; t < 600 && w.actors[0].x < 4; t++) { move(1, 0); assert.ok(!w.step(DT).some((e) => e.type === 'drop')); worst = Math.max(worst, Math.hypot(...extra(w).loads[0]!)); }
    assert.ok(worst > 0.55, String(worst)); // 0,9-nél esik le.
  });
  test('kapkodva leborul, és leejtés után nincs mit leadni', () => {
    for (const every of [45, 60]) {
      const w = loaded(0), move = thumb(w); let drops = 0;
      for (let t = 0; t < 240 && !drops; t++) { move(0.5, Math.floor(t / every) % 2 ? 1 : -1); drops += w.step(DT).filter((e) => e.type === 'drop').length; }
      assert.equal(drops, 1, `${every}`); assert.equal(has(w), false);
      const seen = walk(w, [[5.6, extra(w).dropZ]], 1); assert.ok(!seen.includes('deliver')); assert.equal(w.seats[0].score, 0);
    }
  });
  /** A hordozó a nyílt részen megy, a másik szemből vagy oldalról, lendületből jön. Tíz kicsit eltérő időzítésből hányszor borul le? */
  const ram = (side: boolean, pace: number, power: number) => Array.from({ length: 10 }, (_, k) => {
    const w = loaded(0, 2), [a, b] = w.actors, move = thumb(w), v = 8.2 * power; b.place(8, 0, 0);
    for (let t = 0; t < 300 && (a.x < -4.7 || a.z > -2); t++) { move(a.x < -4.7 ? 0.3 : 0, a.z > -2 ? -0.3 : 0); w.step(DT); }
    for (let t = 0; t < 120; t++) { move(0, 0); w.step(DT); }
    for (let t = 0; t < 10 + k * 2; t++) { move(0, pace); w.step(DT); }
    if (side) b.place(a.x + v * 0.3 + 1.4, 0, a.z + a.vz * 0.3); else b.place(a.x, 0, a.z + a.vz * 0.3 + v * 0.3 + 1.4);
    b.vx = side ? -v : 0; b.vz = side ? 0 : -v; let dropped = false;
    for (let t = 0; t < 60; t++) { w.setMove(1, side && t < 30 ? -power : 0, !side && t < 30 ? -power : 0); move(0, pace); dropped = w.step(DT).some((e) => e.type === 'drop' && e.slot === 0) || dropped; }
    return dropped;
  }).filter(Boolean).length;
  test('aki teljes erővel nekimegy, leborítja, a siető még az oldalról jövőtől is felborul; a koccanás nem baj', () => {
    assert.ok(ram(false, 0.65, 1) >= 8); assert.ok(ram(false, 1, 1) >= 8); assert.ok(ram(true, 1, 1) >= 6);
    assert.equal(ram(true, 0.65, 0.5), 0); assert.equal(ram(false, 0.65, 0.4), 0);
  });
  test('igazi találattól azonnal elejti', () => { const w = loaded(); w.rules!.struck!(0); assert.equal(has(w), false); assert.ok(w.step(DT).some((e) => e.type === 'drop' && e.slot === 0)); });
  test('leadás után új minta kell a következő ponthoz', () => {
    const w = table(1); walk(w, [[-7.2, 0.3], ...toPad(w)], 0.65); assert.equal(w.seats[0].score, 1); assert.equal(has(w), false);
    w.setMove(0, 0, 0); for (let t = 0; t < 900; t++) w.step(DT); assert.equal(w.seats[0].score, 1);
    walk(w, [[3.3, -0.2], [0, 0], [-7.2, 0.3], ...toPad(w)], 0.65); assert.equal(w.seats[0].score, 2);
  });
  test('leeséskor a minta elveszik, és visszatérve üres kézzel folytatja', () => {
    const w = loaded(0), seen: string[] = []; w.actors[0].place(8.7, 0, 0); w.setMove(0, 1, 0);
    for (let t = 0; t < 150; t++) { if (w.seats[0].falling) w.setMove(0, 0, 0); for (const e of w.step(DT)) seen.push(e.type); }
    assert.ok(seen.includes('fell') && seen.filter((e) => e === 'drop').length === 1); assert.equal(has(w), false); assert.equal(w.seats[0].falling, false); assert.equal(w.seats[0].score, 0);
  });
  test('a ládákon és a pulton nem lehet átmenni', () => {
    const w = table(1), me = w.actors[0]; me.place(-6, 0, 0); w.setMove(0, -1, 0); for (let t = 0; t < 60; t++) w.step(DT); assert.ok(me.x > -6.8);
    me.place(1.7, 0, -1); w.setMove(0, 0, 1); for (let t = 0; t < 60; t++) w.step(DT); assert.ok(me.z < 0.2);
  });
  test('aki a helyén áll, 0 pontot kap, és nem nyer', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = new World(seed, 'szallitas'); w.seats.forEach((s, i) => { s.out = i > 3; }); w.setBot(0, false);
      for (let t = 0; t < 2400; t++) w.step(DT);
      assert.equal(w.seats[0].score, 0); assert.ok(Math.max(...w.seats.map((s) => s.score)) >= 2);
    }
  });
  test('a leadó lassan csúszik át, senki elől nem ugrik el', () => {
    const w = table(0), seen = new Set<number>(); let last = extra(w).dropZ;
    for (let t = 0; t < 2400; t++) { w.step(DT); const z = extra(w).dropZ; assert.ok(Math.abs(z - last) < 0.07); if (z === last) seen.add(z); last = z; }
    assert.deepEqual([...seen].sort((a, b) => a - b), [-1.8, 1.8]);
  });
  test('aki menet közben ül le valakinek a helyére, nem örökli a mintáját', () => { const w = loaded(); w.resetSlot(0); w.step(DT); assert.equal(has(w), false); assert.equal(w.seats[0].score, 0); });
  test('visszatéréskor nem pottyan más fejére', () => {
    const w = table(2), [a, b] = w.actors, p = w.rules!.spawn!(0); w.step(DT); b.place(p.x, 0, p.z); a.place(0, -13.99, 9); a.grounded = false; w.seats[0].falling = true;
    w.step(DT); assert.equal(w.seats[0].falling, false); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.8);
  });
});

describe('Instabil szállítás botokkal', () => {
  const seconds = OLD_MODES.find((m) => m.id === 'szallitas')!.seconds;
  for (const count of [2, 4, 6]) {
    test(`${count} bot egy teljes kört értelmesen játszik végig, sok maggal`, () => {
      let delivered = 0, dropped = 0; const N = 40;
      for (let seed = 1; seed <= N; seed++) {
        const w = new World(seed, 'szallitas'); w.seats.forEach((s, i) => { s.out = i >= count; }); let quiet = 0, longest = 0;
        for (let t = 0; t < seconds * 60; t++) {
          const now = w.step(DT).filter((e) => e.type === 'deliver' || e.type === 'drop'); quiet = now.length ? 0 : quiet + DT; longest = Math.max(longest, quiet);
          delivered += now.filter((e) => e.type === 'deliver').length; dropped += now.filter((e) => e.type === 'drop').length;
        }
        const scores = w.seats.slice(0, count).map((s) => s.score); assert.ok(Math.max(...scores) >= 3 && Math.max(...scores) <= 9, `${seed}. mag: ${scores}`);
        assert.ok(longest < 11, `${seed}. mag: ${longest.toFixed(1)} mp nem történt semmi`); // Beragadás őre.
      }
      const each = delivered / N / count, drops = dropped / N / count;
      assert.ok(each > 2.5 && each < 6, `leadás fejenként: ${each}`); assert.ok(drops > 0.5 && drops < 3, `elejtés fejenként: ${drops}`);
    });
  }
  test('véletlen bemenettől sem romlik el, az állapot kicsi marad', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World(seed, 'szallitas'), r = new Rng(seed * 31); w.seats.forEach((_, i) => w.setBot(i, i % 3 === 2));
      for (let t = 0; t < 3600; t++) {
        const slot = r.int(0, 5); if (r.chance(0.3)) w.setMove(slot, r.chance(0.02) ? NaN : r.range(-2, 2), r.range(-2, 2));
        if (r.chance(0.002)) w.resetSlot(slot); if (r.chance(0.002)) w.setBot(slot, r.chance(0.5));
        w.step(DT); const s = extra(w), json = JSON.stringify(s); assert.ok(json.length < 220, json);
        assert.ok(Number.isFinite(s.dropZ) && s.loads.every((l) => !l || (Number.isFinite(l[0]) && Math.hypot(...l) < 1)), json);
        for (const a of w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vz));
      }
    }
  });
  test('azonos mag pontosan azonos kört ad', () => { const play = () => { const w = new World(5, 'szallitas'); for (let t = 0; t < 1800; t++) w.step(DT); return JSON.stringify([w.snapshot(), w.extra()]); }; assert.equal(play(), play()); });
});
