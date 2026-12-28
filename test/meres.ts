/** Futtatás a gyökérből: node --import tsx test/meres.ts 10 */
import assert from 'node:assert/strict';
import { Rng } from '../src/game/rng.ts';
import { Board } from '../src/game/palya.ts';
import { course } from '../src/game/terv.ts';
import { World } from '../src/server/world.ts';
import { FINAL_IDS } from '../src/shared/dontok.ts';
import type { DontoState } from '../src/minigames/donto/state.ts';

const repeat = Number(process.argv[2] ?? 10);
for (const [index, length] of (['rovid', 'kozepes', 'hosszu'] as const).entries()) {
  let rounds = 0,
    arrived = 0;
  const wins = Array.from({ length: 5 }, (_, i) => Array(i + 2).fill(0));
  const times = FINAL_IDS.map(() => 0);
  for (let players = 2; players <= 6; players++)
    for (let n = 0; n < repeat; n++)
      for (const [j, id] of FINAL_IDS.entries()) {
        const seed = players * 1000000 + index * 100000 + j * 10000 + n;
        const rng = new Rng(seed),
          p = course(rng, length),
          b = new Board(rng, p.rounds, p.start, p);
        const seats = b.at.map((_, i) => i < players);
        while (!b.over) {
          // Azonos ügyességűek, a minijátékok sorrendje így független az ülésrendtől.
          b.open(rng.shuffle(Array.from({ length: players }, (_, i) => i + 1)), seats, () => false, ['beka']);
          for (let i = 0; !b.done && i < 200; i++) b.step(50, () => false);
          assert.ok(b.done && b.round <= p.rounds);
        }
        rounds += b.round;
        if (b.wakers.length) arrived++;
        const w = new World(seed);
        w.seats.forEach((s, i) => (s.out = !seats[i]));
        w.lives = b.state().lives;
        w.finalId = id;
        w.setMode('donto');
        let ticks = 0;
        while (!w.done && ticks < 60 * 240) {
          w.step(1 / 60);
          ticks++;
        }
        const end = w.extra() as DontoState;
        assert.ok(w.done && end.win.length === 1, id + ' ' + seed);
        times[j] += ticks / 60;
        wins[players - 2][end.win[0]]++;
      }
  const games = 5 * repeat * FINAL_IDS.length;
  console.log(
    length,
    games,
    'játszma',
    rounds / games,
    'kör',
    arrived,
    'célba érés',
    times.map((t) => +(t / 5 / repeat).toFixed(2)),
    wins,
  );
}
