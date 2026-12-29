import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FULL } from '../../src/minigames/kieses.ts';
import { blast, GEYSER, type KorongState } from '../../src/minigames/korong/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { World as Vilag } from '../../src/server/world.ts';
import { blast as kor, type KorongState as Ko } from '../../src/minigames/korong/state.ts';

// A közös kieséses menetek (pontozás, három menet, visszaszámlálás) és a buborék: kieses.test.ts.
const DT = 1 / 60;
function game(seed: number, players = 4, humans = players) {
  const w = new World(seed, 'korong');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('korong');
  return { w, state: () => w.extra() as KorongState };
}
type Game = ReturnType<typeof game>;
function until(g: Game, stop: () => boolean, each: () => void = () => {}): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 100; i++) { if (stop()) return events; each(); events.push(...g.w.step(DT)); }
  assert.fail('nem jött el');
}
const hold = (g: Game, slot: number, x: number, z: number) => Object.assign(g.w.actors[slot], { x, z, vx: 0, vz: 0 });
const drop = (g: Game, slot: number) => { const a = g.w.actors[slot]; a.x = 14 + slot; a.z = 0; a.y = -1; a.grounded = false; };
const far = (g: Game, slot: number) => Math.hypot(g.w.actors[slot].x, g.w.actors[slot].z);

describe('korong: gejzír a tabletta közepén', () => {
  test('előre látszik, a körön belül kilök, a körön kívül nem; a teljes tablettán még épp fenn marad, a kicsiről leesik', () => {
    const g = game(3, 3); until(g, () => g.state().phase === 'megy');
    let seen = 0, first = Infinity;
    const stay = () => { if (g.w.actors[0].stun <= 0 && g.w.actors[0].grounded) hold(g, 0, 0.6, 0); hold(g, 1, 0, blast(g.state().r) + 0.25); hold(g, 2, 0, -blast(g.state().r) - 0.4); const s = g.state(); if (s.g >= 0) { seen += DT; first = Math.min(first, s.t); } };
    const hits: number[] = [];
    for (let i = 0; i < 600 && !hits.length; i++) { stay(); hits.push(...g.w.step(DT).filter((e) => e.type === 'hit').map((e) => e.slot)); }
    assert.deepEqual(hits, [0]); assert.ok(seen > GEYSER.swell - 0.1 && first > 3, `${seen} ${first}`);
    let most = 0; for (let i = 0; i < 50; i++) { hold(g, 1, 0, 3); hold(g, 2, 0, -3); g.w.step(DT); most = Math.max(most, far(g, 0)); }
    assert.ok(most > 5.2 && most < FULL, `${most}`); assert.ok(g.w.controls(0).stick, 'elsőre még fenn maradt');
    until(g, () => !g.w.controls(0).stick, stay); assert.ok(g.state().t < 14 && !g.w.controls(0).stick, 'másodszorra már lerepül');
  });
  test('mindig marad mellette hely, kis tablettán már nem kezd dagadni, és új menetben elölről indul', () => {
    for (let r = 1.5; r <= FULL; r += 0.1) assert.ok(r - blast(r) > 0.6, `${r}`);
    let pops = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = game(seed, 4, 0); let was = -1;
      while (!g.w.done) { g.w.step(DT); const s = g.state(); if (s.g >= 0 && was < 0) { assert.ok(s.r >= GEYSER.least - 0.1 && s.t >= GEYSER.first[0] - 0.05, `${s.r} ${s.t}`); pops++; } if (s.phase !== 'megy') assert.equal(s.g, -1); was = s.g; }
    }
    assert.ok(pops / 40 > 2, `${pops / 40}`);
  });
  test('a középen ácsorgó nem jár jobban, mint a többiek', () => {
    let won = 0; const N = 160;
    for (let seed = 1; seed <= N; seed++) {
      const me = seed % 4, g = game(seed, 4, 0); g.w.setBot(me, false);
      while (!g.w.done) { const a = g.w.actors[me], d = Math.hypot(a.x, a.z); a.move(d < 0.2 ? 0 : -a.x / d, d < 0.2 ? 0 : -a.z / d); g.w.step(DT); }
      const p = g.w.seats.slice(0, 4).map((s) => s.score), top = Math.max(...p); if (p[me] === top) won += 1 / p.filter((v) => v === top).length;
    }
    assert.ok(won / N < 0.36, `${won / N}`);
  });
});

describe('korong: gombok és helycsere', () => {
  test('a kicsit korán megnyomott lökés nem vész el', () => {
    const g = game(5, 3); until(g, () => g.state().phase === 'megy');
    const dashes = (n: number) => { let k = 0; for (let i = 0; i < n; i++) k += g.w.step(DT).filter((e) => e.type === 'dash' && e.slot === 0).length; return k; };
    hold(g, 0, 0, 0); hold(g, 1, 0, 4); hold(g, 2, 0, -4); g.w.actors[0].stun = 0.1; g.w.press(0, 'dash', 1); assert.equal(dashes(20), 1);
    hold(g, 0, 0, 0); g.w.actors[0].stun = 0.6; g.w.press(0, 'dash', 2); assert.equal(dashes(50), 0, 'a régi nyomás elévül');
    drop(g, 0); until(g, () => !g.w.controls(0).stick); g.w.press(0, 'dash', 3); assert.equal(g.state().b.length, 0);
    for(let i=0;i<60;i++) g.w.step(DT); assert.equal(g.state().b.length, 0);
  });
  test('egy nyomásból egy lökés lesz, akkor is, ha közben eltalált valakit', () => {
    const g = game(5, 2); until(g, () => g.state().phase === 'megy'); hold(g, 0, 0, 0); hold(g, 1, 0, 2.2); g.w.setMove(0, 0, 0); g.w.actors[0].angle = 0;
    g.w.press(0, 'dash', 1); let n = 0; for (let i = 0; i < 90; i++) n += g.w.step(DT).filter((e) => e.type === 'dash').length;
    assert.equal(n, 1);
  });
  test('aki egy vízben ülő helyét veszi át, azt nem találja el a saját buboréka, és nem célpont', () => {
    const g = game(7, 3); until(g, () => g.state().phase === 'megy'); drop(g, 0); for (let i = 0; i < 90; i++) g.w.step(DT);
    g.w.resetSlot(0); assert.equal(g.w.controls(0).stick,false); g.w.press(0, 'dash', 1);
    const e: WorldEvent[] = []; for (let i = 0; i < 20; i++) e.push(...g.w.step(DT));
    assert.ok(!e.some((x) => x.type === 'hit' && x.slot === 0)); assert.equal(g.state().b.length, 0);
  });
  test('aki szűk tablettán ül be, a tablettára érkezik, nem a vízbe', () => {
    const g = game(9, 3); until(g, () => g.state().r < 3, () => { hold(g, 0, 0, 0); hold(g, 1, 1.7, 0); hold(g, 2, -1.7, 0); for (const i of [0, 1, 2]) g.w.actors[i].guard = 1; });
    g.w.resetSlot(4); g.w.step(DT); assert.ok(far(g, 4) < g.state().r - 0.5, `${far(g, 4)} ${g.state().r}`);
  });
});

test('korong: a gejzír az első menetben középen tör fel, később vándorol, és mindig marad mellette hely', () => {
  let vandor = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = new Vilag(seed); w.setMode('korong'); let menet = 1, elozo = 'indul';
    while (!w.done) {
      const s = w.extra() as Ko; if (s.phase === 'indul' && elozo === 'vege') menet++; elozo = s.phase;
      if (s.phase === 'megy' && s.g >= 0) { const d = Math.hypot(s.gx, s.gz); if (menet === 1) assert.equal(d, 0); else if (d > 0.8) vandor++; assert.ok(kor(s.r) - d < s.r - 1, `${s.r} ${d}`); }
      w.step(1 / 60);
    }
  }
  assert.ok(vandor > 100, `${vandor}`);
});
