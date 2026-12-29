import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Board } from '../src/game/palya.ts';
import { Rng } from '../src/game/rng.ts';
import { startServer } from '../src/server/server.ts';
import { joslatEv, JOSLATOK, joslatok } from '../src/shared/joslat.ts';
import { awards } from '../src/shared/palyaszoveg.ts';
import { STATS } from '../src/shared/palya.ts';
import { openDisplay, openPhone } from './kliens.ts';

test('minden díjhoz tartozik jóslat, és csak az kap, aki játszott', () => {
  const seen = new Set<string>();
  for (const stat of [...STATS, null]) for (let slot = 0; slot < 6; slot++) {
    const b = new Board(new Rng(1)).state();
    b.playing = [true, true, true, true, true, true];
    if (stat) b.stats[slot][stat] = 5; else b.playing[slot] = false;
    for (const a of awards(b)) { seen.add(a.title); assert.ok(JOSLATOK[a.title]?.length, a.title); }
    joslatok(b, slot).forEach((j, i) => assert.equal(typeof j === 'string', b.playing[i]));
  }
  assert.ok(seen.size > 15);
  for (const j of Object.values(JOSLATOK).flat()) { assert.match(j, /[.!]$/); assert.ok(j.length <= 90, j); assert.doesNotMatch(j, /[\u2013\u2014]/); }
  assert.equal(joslatEv(new Date(2026, 11, 29)), 2027); assert.equal(joslatEv(new Date(2027, 0, 1)), 2027);
});

test('rakétát csak a váróban és a végeredménynél lehet lőni, ritkítva, és a találat a telefonon is jelez', async () => {
  const server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public` });
  try {
    const phone = await openPhone(server.port, 'raketa-teszt'), laptop = await openDisplay(server.port), shots = () => laptop.inbox.filter((m) => m.t === 'raketa');
    for (const bad of [{ x: 'a', y: 1 }, { x: null, y: 0 }, {}]) phone.send({ t: 'raketa', ...bad });
    for (let i = 0; i < 5; i++) phone.send({ t: 'raketa', x: 7, y: -2 });
    await sleep(80);
    assert.deepEqual(shots(), [{ t: 'raketa', slot: 0, x: 1, y: 0 }]);
    laptop.send({ t: 'talalat', slot: 0 }); laptop.send({ t: 'talalat', slot: 99 });
    await sleep(50);
    assert.equal(phone.inbox.filter((m) => m.t === 'hit').length, 1);
    server.match.pick('korong');
    await sleep(320);
    phone.send({ t: 'raketa', x: 0.5, y: 0.5 });
    await sleep(50);
    assert.equal(shots().length, 1);
    phone.leave(); laptop.ws.terminate();
  } finally { await server.close(); }
});
