import { Board } from '../../src/game/palya.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/game/terv.ts';
import { Rng } from '../../src/game/rng.ts';
import { backward, forward, GOAL, type Route } from '../../src/shared/palya.ts';
import { Match } from '../../src/server/match.ts';
import { MODES } from '../../src/shared/modes.ts';

test('Három játék elég egyetlen témából is, a régi beállítás visszatölthető', () => {
  const m = new Match(11);
  assert.equal(m.options.length, 'kozepes');
  for (const short of [true, false]) {
    assert.ok(m.setOptions({ bots: 2, short, skill: 1 }));
    assert.equal(m.options.length, short ? 'rovid' : 'hosszu');
  }
  const only = MODES.filter((x) => x.family === 'ugyesseg').slice(0, 3);
  const excluded = MODES.filter((x) => !only.includes(x)).map((x) => x.id);
  assert.ok(!m.setOptions({ ...m.options, excluded: [...excluded, only[0].id] }));
  assert.ok(m.setOptions({ ...m.options, excluded }));
  m.pick(only[0].id);
  m.toLobby();
  Object.assign(m, { lastFamily: only[0].family, lastGame: only[0].id });
  m.start();
  for (let i = 0; i < 4; i++) m.step(17, []);
  const { offer } = m.info().board!;
  assert.ok(offer.length && offer.every((x) => only.slice(1).some((y) => y.id === x)));
});
test('Minden út átvezet a szobákon, visszafelé is pontos a távolság', () => {
  for (const [j, l] of (['rovid', 'kozepes', 'hosszu'] as const).entries())
    for (let seed = 0; seed < 25; seed++) {
      const p = course(new Rng(seed), l);
      assert.equal(p.rooms.length, j + 1);
      assert.equal(p.rooms.at(-1)?.organ, 'agy');
      for (const a of [true, false])
        for (const b of [true, false]) {
          const way: Route = [a, b],
            seen = new Set<number>();
          let v = p.start;
          while (v !== GOAL) {
            assert.ok(!seen.has(v));
            seen.add(v);
            const next = forward(p, v, way)!;
            assert.equal(backward(p, next, way), v);
            if (!a && !b) assert.equal(p.left[next] + 1, p.left[v]);
            v = next;
          }
          for (const room of p.rooms) assert.ok(room.steps.every((id) => seen.has(id)));
        }
    }
});

test('A rozoga fog közös. A ráadás nem töri ki, a sikerért jár testrész és továbblépés.', () => {
  const rng = new Rng(8),
    p = course(rng, 'kozepes'),
    b = new Board(rng, p.rounds, p.start, p);
  const active = [true, true, true, true, true, true];
  const next = () => b.step(12, () => false);
  b.at.fill(p.tooth);
  b.at[0] = p.tooth - 1;
  b.open([1, 2, 3, 4, 5, 6], active, () => false, ['beka']);
  next();
  const roll = (n: number) => {
    assert.equal(b.phase, 'dobas');
    rng.int = () => n;
    next();
    next();
  };
  roll(6);
  assert.equal(b.at[0], p.tooth);
  next();
  assert.match(b.phone(1, String).text, /Dobj legalább 5-öt/);
  for (const [die, need] of [
    [4, 4],
    [3, 3],
    [2, 3],
    [3, 0],
  ]) {
    roll(die);
    assert.equal(b.phase, 'fog');
    assert.equal(b.state().tooth, need);
    next();
  }
  assert.equal(b.parts[4].length, 1);
  assert.equal(b.phase, 'lepes');
  assert.equal(p.left[b.at[4]], p.left[p.tooth] - 3);
  next();
  if (b.state().phase === 'szedes') next();
  roll(1);
  assert.equal(b.phase, 'lepes');
  assert.notEqual(b.at[5], p.tooth);
});
test('A tüsszentés a szájból visszavisz a választott karra, a műtét a két szélső készlet között mozgat', () => {
  const rng = new Rng(44),
    p = course(rng, 'hosszu'),
    b = new Board(rng, p.rounds, p.start, p);
  const mouth = p.rooms.find((r) => r.organ === 'szaj')!;
  b.route[0] = [false, true];
  b.at[0] = mouth.entry;
  Object.assign(b, { tooth: 0 });
  p.sneeze = mouth.steps[0];
  function play() {
    b.open([2, 3, 4], [true, true, true, false, false, false], () => false, ['beka']);
    rng.int = () => 1;
    for (let i = 0; i < 4; i++) b.step(12, () => false);
  }
  b.at[0] = backward(p, backward(p, mouth.entry, b.route[0]), b.route[0]);
  play();
  assert.equal(b.phase, 'tusszentes');
  assert.equal(b.at[0], backward(p, backward(p, mouth.entry, b.route[0]), b.route[0]));
  p.surgery = 11;
  b.at[0] = 8;
  b.parts[1] = ['kar', 'lab'];
  play();
  assert.equal(b.state().phase, 'mutet');
  assert.equal(b.parts[1].length, 1);
  assert.equal(b.parts[0].length, 1);
  b.parts[0] = ['ful', 'sziv', 'lab'];
  b.at[0] = 8;
  play();
  assert.equal(b.parts[2].length, 1);
  assert.equal(b.parts[0].length, 2);
});
