import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { World } from '../src/server/world.ts';
import { OLD_MODES, type Mode } from '../src/shared/modes.ts';

const DT = 1 / 60;
/** Egy magára hagyott ember (0. hely) és három bot. */
function round(mode: Mode, seed: number, each: (w: World, events: string[], n: number) => void = () => {}): World {
  const w = new World(seed, mode.id);
  w.seats.forEach((s, i) => { s.out = i > 3; w.setBot(i, i !== 0); });
  w.setMode(mode.id);
  for (let n = 0; n < mode.seconds * 60; n++) { const e = w.step(DT).map((x) => x.type); each(w, [...e, ...w.drainFx().map((x) => x.type)], n); }
  return w;
}

describe('botok az általános játékokban', () => {
  for (const mode of OLD_MODES.filter((m) => !m.rules)) {
    test(`${mode.id}: aki csak áll, nem nyer; a botok nem ragadnak be; mindig történik valami`, () => {
      let firsts = 0;
      for (let seed = 1; seed <= 6; seed++) {
        let last = 0, silence = 0; const at = Array.from({ length: 4 }, () => ({ x: 99, z: 99, since: 0 }));
        const w = round(mode, seed * 7919, (w, events, n) => {
          if (events.some((e) => ['hit', 'fell', 'score', 'boom', 'launch'].includes(e))) last = n;
          silence = Math.max(silence, n - last);
          if (!mode.controls.stick) return;
          for (let i = 1; i < 4; i++) {
            const a = w.actors[i], p = at[i];
            if (!w.inPlay(i) || !a.grounded || Math.hypot(a.x - p.x, a.z - p.z) > 0.7) Object.assign(p, { x: a.x, z: a.z, since: n });
            assert.ok(n - p.since < 4 * 60, `${seed}. mag: a(z) ${i}. bot 4 mp-e egy helyben van`);
          }
        });
        const rank = w.seats.slice(0, 4).map((s) => s.score - s.falls / 1000);
        if (rank[0] >= Math.max(...rank)) firsts++;
        assert.ok(silence < 10 * 60, `${seed}. mag: ${(silence / 60).toFixed(1)} mp csend`);
      }
      assert.ok(firsts <= 1, `${firsts} győzelem állva`);
    });
  }
});
