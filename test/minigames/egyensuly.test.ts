import assert from 'node:assert/strict';
import { test } from 'node:test';
import { World } from '../../src/server/world.ts';
for (const id of ['beka', 'kerek', 'karate', 'csirke', 'mosoda', 'vagas', 'puki']) {
  test(id + ' – 100 azonos és 100 váltakozó erősségű botjátszma', () => {
    const wins = [0, 0, 0, 0, 0, 0],
      skill = [0, 0, 0];
    let longest = 0;
    for (let seed = 1; seed <= 100; seed++)
      for (const mixed of [false, true]) {
        const w = new World(seed * 731);
        w.skill.forEach((_, i) => (w.skill[i] = mixed ? (((i + seed) % 3) as 0 | 1 | 2) : 1));
        w.setMode(id);
        let tick = 0;
        while (!w.done && tick++ < 5340) w.step(1 / 60);
        assert.ok(w.done);
        longest = Math.max(longest, tick / 60);
        const best = Math.max(...w.seats.map((s) => s.score)),
          top = w.seats.flatMap((s, i) => (s.score === best ? [i] : []));
        for (const i of top)
          if (mixed) skill[w.skill[i]] += 1 / top.length;
          else wins[i] += 1 / top.length;
      }
    const chi = wins.reduce((a, n) => a + (n - 100 / 6) ** 2 / (100 / 6), 0);
    console.log(id, JSON.stringify({ wins, skill, longest, chi }));
    assert.ok(chi < 15.09, 'hely szerinti eltérés, 5 szabadságfok, 1%');
    assert.ok(skill[2] > skill[1] && skill[1] > skill[0]);
  });
}
