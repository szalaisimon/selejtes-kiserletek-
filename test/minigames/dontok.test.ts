import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINAL_IDS } from '../../src/shared/dontok.ts';
import { Board } from '../../src/game/palya.ts';
import { course } from '../../src/game/terv.ts';
import { Rng } from '../../src/game/rng.ts';
import { GOAL } from '../../src/shared/palya.ts';

test('Ébredés előtt kijön a kamera, utána pörög a dob, az előző aréna kimarad', () => {
  for (const id of FINAL_IDS) {
    const rng = new Rng(8),
      p = course(rng, 'hosszu'),
      b = new Board(rng, p.rounds, p.start, p);
    b.previousFinal = id;
    b.at.fill(GOAL - 1);
    b.open([1, 2], [true, true], () => false, ['beka']);
    const stages = [];
    for (let n = 0; n < 40 && !b.done; n++) {
      stages.push(b.phase);
      b.step(40, () => false);
    }
    assert.deepEqual(stages.slice(-3), ['kijarat', 'agy', 'sorsolas']);
    assert.ok(b.done && b.over && b.state().finalDraw);
    assert.equal(b.state().offer.length, 5);
    assert.ok(!b.state().offer.includes(id) && b.state().offer.includes(b.chosen!));
  }
});
