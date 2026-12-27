import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { FULL, MENETEK } from '../../src/minigames/kieses.ts';
import { World } from '../../src/server/world.ts';
import { MODES } from '../../src/shared/modes.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
type State = { phase: string; t: number; r?: number; angle?: number; speed?: number; want?: number };
function game(id: string, seed: number, players = 4, humans = 0) {
  const w = new World(seed, id);
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode(id);
  return { w, state: () => w.extra() as unknown as State };
}
type Game = ReturnType<typeof game>;
function until(g: Game, stop: () => boolean): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 120; i++) { if (stop()) return events; events.push(...g.w.step(DT)); }
  assert.fail('nem jött el');
}
const scores = (g: Game) => g.w.seats.map((s) => s.score);
/** Leteszi a játékost a korong mellé, a tinta fölé. */
const drop = (g: Game, slot: number) => { const a = g.w.actors[slot]; a.x = 14 + slot; a.z = 0; a.y = -1; a.grounded = false; };

for (const id of ['korong', 'kar']) {
  const limit = MODES.find((m) => m.id === id)!.seconds;
  describe(`${id}: kieséses menetek`, () => {
    test('aki leesett, a menetben nem tér vissza; aki később esik ki, többet kap', () => {
      const g = game(id, 1, 4, 4);
      until(g, () => g.state().phase === 'megy');
      const out: number[] = [];
      for (const slot of [2, 0, 3]) {
        drop(g, slot);
        for (let i = 0; i < 50 && g.state().phase === 'megy'; i++) out.push(...g.w.step(DT).filter((e) => e.type === 'out').map((e) => e.slot));
      }
      assert.deepEqual(out, [2, 0, 3]);
      assert.equal(g.state().phase, 'vege');
      assert.ok(g.w.actors[2].y < -1, 'a tintában marad');
      until(g, () => g.state().phase === 'indul');
      assert.deepEqual(scores(g), [1, 3, 0, 2, 0, 0]);
      for (const a of g.w.actors.slice(0, 4)) assert.ok(a.y > -0.1 && Math.hypot(a.x, a.z) < FULL, 'az új menetre mindenki visszakerül');
    });
    test('a menet elején senki sem mozdul és nem lökhető le', () => {
      const g = game(id, 2, 4, 4), before = g.w.actors.slice(0, 4).map((a) => [a.x, a.z]);
      for (let i = 0; i < 4; i++) { g.w.setMove(i, 1, 0); g.w.press(i, id === 'korong' ? 'dash' : 'jump', 1); }
      until(g, () => g.state().phase === 'megy');
      g.w.actors.slice(0, 4).forEach((a, i) => assert.ok(Math.hypot(a.x - before[i][0], a.z - before[i][1]) < 0.3, `${i}`));
    });
    test('100 mag, 2-6 fő: mindig véget ér, három menet, minden menetben van győztes pont', () => {
      let longest = 0;
      for (let seed = 1; seed <= 100; seed++) {
        const players = 2 + (seed % 5), g = game(id, seed, players);
        let rounds = 0, last = '', t = 0;
        while (!g.w.done) {
          g.w.step(DT); t += DT;
          const { phase } = g.state();
          if (phase === 'vege' && last !== 'vege') rounds++;
          last = phase;
          assert.ok(t < 200, `${seed}: nem ért véget`);
        }
        longest = Math.max(longest, t);
        assert.equal(rounds, MENETEK, `${seed}`);
        const total = scores(g).reduce((a, b) => a + b, 0), most = (MENETEK + 1) * players * (players - 1) / 2;
        assert.ok(total > 0 && total <= most, `${seed}: ${total}/${most}`);
        assert.ok(scores(g).slice(players).every((s) => s === 0));
      }
      assert.ok(longest < limit, `${longest.toFixed(1)} mp, a keret ${limit}`);
    });
    test('véletlen bemenet, ki-be lépő játékosok: nincs NaN', () => {
      for (let seed = 1; seed <= 25; seed++) {
        const g = game(id, seed, 6, 6), r = new Rng(seed * 17);
        for (let i = 0; i < 60 * 40 && !g.w.done; i++) {
          const slot = r.int(0, 5);
          if (r.chance(0.2)) g.w.setMove(slot, r.range(-1, 1), r.range(-1, 1));
          if (r.chance(0.1)) g.w.press(slot, id === 'korong' ? 'dash' : 'jump', 1);
          if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
          if (r.chance(0.005)) g.w.resetSlot(slot);
          g.w.step(DT);
          for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.vx, f.vy, f.vz, f.angle].every(Number.isFinite), `${seed}`);
        }
      }
    });
    test('azonos mag pontosan azonos játékot ad', () => {
      const play = () => { const g = game(id, 7); until(g, () => g.w.done); return JSON.stringify(g.w.snapshot()); };
      assert.equal(play(), play());
    });
  });
}

test('korong: a szélén átlökött kiesik, a pálya szűkül, a robotok nem sétálnak le maguktól', () => {
  const g = game('korong', 3, 4, 4);
  until(g, () => g.state().phase === 'megy' && g.state().t > 12);
  assert.ok(g.state().r! < FULL * 0.85, 'szűkül');
  let alone = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const b = game('korong', seed, 4), touched = new Set<number>();
    until(b, () => b.state().phase === 'megy');
    for (let i = 0; i < 60 * 6 && b.state().phase === 'megy'; i++) {
      for (const e of b.w.step(DT)) { if (e.type === 'hit' || e.type === 'dash') touched.add(e.slot); else if (e.type === 'out' && !touched.has(e.slot)) alone++; }
    }
  }
  assert.ok(alone <= 3, `${alone} robot esett le lökés nélkül`);
});
/** Egy menet a söprögetőben, ahol az ember pontosan időzítve ugrik, és minden koppintást azonnal elenged. */
function perfect(seed: number, players: number, seconds: number) {
  const g = game('kar', seed, players, players), log: { t: number; speed: number; want: number }[] = [];
  let first = Infinity, out = 0;
  until(g, () => g.state().phase === 'megy');
  while (g.state().phase === 'megy' && g.state().t < seconds) {
    const { angle, speed, want, t } = g.state() as Required<State>;
    log.push({ t, speed, want });
    for (let i = 0; i < players; i++) {
      const a = g.w.actors[i], d = Math.atan2(a.x, a.z) - angle, way = Math.atan2(Math.sin(d), Math.cos(d)) * Math.sign(speed);
      if (speed && Math.abs(way) * 4.6 < 0.6) first = Math.min(first, t);
      if (a.grounded && way > 0 && way / Math.abs(speed) < 0.35) { g.w.press(i, 'jump', 1); g.w.release(i, 'jump'); }
    }
    out += g.w.step(DT).filter((e) => e.type === 'out').length;
  }
  return { log, first, out };
}
test('söprögető: az első ugrásig mindenkinek van legalább 2,5 mp-e', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { first } = perfect(seed, 2 + (seed % 5), 8);
    assert.ok(first >= 2.5 && first < 8, `${seed}: ${first.toFixed(2)}`);
  }
});
test('söprögető: hullámzik, sosem vált hirtelen, minden váltást előre jelez, és a rohamig végig átugorható', () => {
  let stops = 0, turns = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { log, out } = perfect(seed, 2 + (seed % 5), 19);
    assert.equal(out, 0, `${seed}: jól időzítve is elkapta`);
    let slower = 0, told = 0;
    for (let i = 1; i < log.length; i++) {
      const a = log[i - 1], b = log[i];
      assert.ok(Math.abs(b.speed - a.speed) / DT < 4.5 || Math.abs(a.speed) < 0.2, `${seed}: hirtelen vált ${a.speed} -> ${b.speed}`);
      if (Math.abs(b.want - a.want) > 0.1) { told = b.t; if (Math.abs(b.want) < Math.abs(b.speed) - 0.1) slower++; }
      if (told && told > b.t - 0.9 && b.t > 4) assert.ok(Math.abs(b.speed - log[Math.max(0, i - Math.round((b.t - told) / DT))].speed) < 0.05, `${seed}: túl korán vált`);
      if (!b.speed && a.speed) stops++;
      if (b.speed * a.speed < 0) turns++;
    }
    for (let i = 1; i < log.length; i++) if (!log[i - 1].speed && log[i].speed && i > 60) { const k = log.slice(0, i - 1).reverse().find((x) => x.speed); if (k && k.speed * log[i].speed < 0) turns++; }
    assert.ok(slower >= 2, `${seed}: ${slower} lassulás`);
  }
  assert.ok(stops > 8 && turns > 3, `${stops} megállás, ${turns} irányváltás`);
});
test('két menet között 3-2-1-RAJT, az első előtt nincs dupla várakozás', () => {
  for (const id of ['korong', 'kar']) {
    const g = game(id, 5), seen: (number | null)[] = [];
    let first = 0, last: number | null | undefined;
    until(g, () => { if (g.state().phase === 'megy') return true; first += DT; return false; });
    assert.ok(first < 0.5);
    until(g, () => { const c = g.w.rules!.count ?? null; if (c !== last) { last = c; seen.push(c); } return g.w.done; });
    assert.deepEqual(seen, [null, 3, 2, 1, 0, null, 4, 3, 2, 1, 0, null]);
  }
});

for (const mode of ['kar','korong'] as const) test(mode + ': a kiesettnek nincs zavaró akciója, új körben visszakapja a gombját', () => {
  const g = game(mode, 5, 3, 3);
  until(g, () => g.state().phase === 'megy'); drop(g,0);
  until(g, () => !g.w.controls(0).buttons.length);
  g.w.press(0, mode === 'kar' ? 'tap' : 'dash', 1);
  assert.deepEqual(g.w.controls(0),{stick:false,buttons:[]});
  until(g, () => g.state().phase === 'indul'); until(g, () => g.state().phase === 'megy');
  assert.equal(g.w.controls(0).buttons.length,1);
});
