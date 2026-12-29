import { Board } from '../../src/game/palya.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/game/terv.ts';
import { Rng } from '../../src/game/rng.ts';
import { backward, EVENT_TIME, forward, GOAL, type Route } from '../../src/shared/palya.ts';
import { eventText, screenText } from '../../src/shared/palyaszoveg.ts';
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

/** Minden szobaesemény sok gépi meccsből, a kezdő állapotával. */
function esemenyek(meccs: number, see: (b: Board, elotte: number[], elsoKocka: boolean) => void) {
  for (let seed = 0; seed < meccs; seed++) {
    const rng = new Rng(seed), p = course(rng, (['rovid', 'kozepes', 'hosszu'] as const)[seed % 3]), b = new Board(rng, p.rounds, p.start, p), n = 2 + seed % 5, seats = b.at.map((_, i) => i < n);
    while (!b.over) {
      b.open(rng.shuffle(Array.from({ length: n }, (_, i) => i + 1)), seats, () => false, ['beka']);
      for (let at = [...b.at], i = 0; !b.done && i < 9000; i++) { const volt = b.phase; b.step(0.1, () => false); if (b.phase === 'esemeny') see(b, at, volt !== 'esemeny'); at = [...b.at]; }
    }
  }
}
test('A szobák eseménye a szobán belül marad, legfeljebb három mezőt visz, és senki mást nem mozdít', () => {
  const latott = new Map<string, number>(), korok = new Set<string>();
  let elore = 0, hatra = 0, meccs: Board | null = null;
  esemenyek(240, (b, elotte, uj) => {
    const s = b.state(), e = s.event!, room = s.plan.rooms.find((r) => r.organ === e.organ)!;
    if (!uj) return;
    latott.set(e.kind, (latott.get(e.kind) ?? 0) + 1);
    assert.equal(elotte[e.slot], e.from); assert.equal(s.at[e.slot], e.to); assert.notEqual(e.from, e.to);
    for (const id of [e.from, e.to]) { assert.ok(room.steps.includes(id)); assert.notEqual(id, s.plan.sneeze); assert.notEqual(id, GOAL); }
    const d = s.plan.left[e.from] - s.plan.left[e.to];
    assert.ok(Math.abs(d) <= ({ gyomor: 2, szaj: 3, agy: 3 })[e.organ]);
    if (d > 0) elore++; else hatra++;
    s.at.forEach((id, i) => { if (i !== e.slot) assert.equal(id, i === e.other && e.kind === 'csere' ? e.from : elotte[i]); });
    assert.ok(Math.abs(b.left - EVENT_TIME) < 0.2);
    if (b !== meccs) { meccs = b; korok.clear(); }
    const kulcs = `${s.round}.${e.organ}`;
    assert.ok(!korok.has(kulcs), 'körönként és szobánként legfeljebb egyszer'); korok.add(kulcs);
    // A szöveg végig ép, a telefon is ezt mondja, és közben senkit sem kérdezünk.
    const name = (i: number) => ['Agyas', 'Zoé', 'Özil', 'Béla', 'Éva', 'Ubul'][i], { before, after } = eventText(s, name);
    for (const { title, text } of [before, after]) { assert.match(text, /^[A-ZÁÉÍÓÖŐÚÜŰ].*[.!?]$/u); assert.doesNotMatch(title + text, /undefined|null|\s\s|\u2014/); assert.ok(text.length < 80); }
    assert.deepEqual(screenText(s, name), after); assert.equal(b.phone(e.slot, name).title, after.title);
    assert.ok(s.playing.every((_, i) => b.asked(i) === null));
  });
  assert.equal(latott.size, 7, `mind a hét változat előfordul: ${[...latott.keys()]}`);
  assert.ok(Math.abs(elore / (elore + hatra) - 0.5) < 0.12, `előre ${elore}, hátra ${hatra}`);
});
test('A szobaesemények nem változtatják meg a pálya hosszát', () => {
  const kor = (esemeny: boolean, length: 'rovid' | 'kozepes' | 'hosszu') => {
    let sum = 0;
    for (let seed = 0; seed < 300; seed++) {
      const rng = new Rng(seed), p = course(rng, length), b = new Board(rng, p.rounds, p.start, p), n = 2 + seed % 5;
      if (!esemeny) Object.assign(b, { roomEvent: () => false });
      while (!b.over) { b.open(rng.shuffle(Array.from({ length: n }, (_, i) => i + 1)), b.at.map((_, i) => i < n), () => false, ['beka']); for (let i = 0; !b.done && i < 9000; i++) b.step(1, () => false); }
      sum += b.round;
    }
    return sum / 300;
  };
  for (const l of ['rovid', 'kozepes', 'hosszu'] as const) { const nelkul = kor(false, l), vele = kor(true, l); assert.ok(Math.abs(nelkul - vele) < 0.35, `${l}: ${nelkul} és ${vele}`); }
});
