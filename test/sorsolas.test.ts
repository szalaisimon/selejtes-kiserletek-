import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Rng } from '../src/game/rng.ts';
import { Match } from '../src/server/match.ts';
import { startServer } from '../src/server/server.ts';
import { FINAL_IDS } from '../src/shared/dontok.ts';
import { FINALE, MODES } from '../src/shared/modes.ts';
import { GOAL } from '../src/shared/palya.ts';
import { DEFAULT_OPTIONS } from '../src/shared/protocol.ts';
import { openDisplay } from './kliens.ts';

const DT = 1 / 60, ids = MODES.map((m) => m.id);
/** A futó játéknak rögtön vége, és jön a tábla. */
const finish = (m: Match) => { const w = m as unknown as { flow: { finish(): void }; finish(): void }; w.flow.finish(); w.finish(); m.next(); };
/** Botokkal pörgeti a táblát a sorsolásig. */
function toDraw(m: Match) {
  for (let i = 0; i < 4000 && m.board?.phase !== 'sorsolas'; i++) m.step(0.5, []);
  assert.equal(m.board!.phase, 'sorsolas');
  return structuredClone(m.info().board!);
}
/** A kisorsolt játék indul el, nem más. */
function toGame(m: Match) {
  for (let i = 0; i < 40 && m.screen === 'board'; i++) m.step(0.5, []);
  assert.equal(m.screen, 'practice');
  return m.info();
}
const narrowed = (seed: number, on: string[]) => {
  const m = new Match(seed);
  assert.ok(m.setOptions({ ...DEFAULT_OPTIONS, excluded: ids.filter((id) => !on.includes(id)) }));
  return m;
};

describe('sorsolás', () => {
  test('szűkített listán is legalább két játék esélyes, és mindegyik sorra kerül', () => {
    const rng = new Rng(9);
    for (let seed = 1; seed <= 24; seed++) {
      const on = rng.shuffle([...ids]).slice(0, 3 + (seed % 5)), m = narrowed(seed, on), seen: string[] = [];
      m.start();
      while (seen.length < 40) {
        const draw = toDraw(m);
        if (draw.finalDraw) { toGame(m); finish(m); m.start(); continue; }
        assert.ok(draw.offer.length >= 2, `${seed}: egyetlen kép pörögne (${on})`);
        assert.equal(new Set(draw.offer).size, draw.offer.length);
        assert.ok(draw.offer.every((id) => on.includes(id) && id !== seen.at(-1)), `${seed}: ${draw.offer}`);
        assert.ok(draw.offer.includes(draw.chosen!));
        assert.equal(toGame(m).mode, draw.chosen);
        seen.push(draw.chosen!);
        finish(m);
      }
      for (const id of on) assert.ok(seen.includes(id), `${seed}: ${id} negyven játékból egyszer sem`);
    }
  });

  test('próba után is sorsolás jön, bárhonnan léptek ki belőle', () => {
    for (const [id, finalId] of [['korong', undefined], ['beka', undefined], [FINALE.id, 'talca'], [FINALE.id, undefined]] as const) for (const from of ['practice', 'countdown', 'play', 'results']) {
      const m = new Match(5);
      assert.ok(m.pick(id, finalId));
      for (let i = 0; i < 60 * 400 && m.screen !== from; i++) m.step(DT, []);
      assert.equal(m.screen, from);
      m.toLobby();
      m.start();
      const draw = toDraw(m);
      assert.equal(draw.finalDraw, false);
      assert.ok(draw.offer.length > 1 && draw.offer.includes(draw.chosen!));
      const info = toGame(m);
      assert.equal(info.mode, draw.chosen);
      assert.equal(info.finale, false);
    }
  });

  test('a döntőt is sorsoljuk, szűkített lista és döntőpróba után is, az előző nélkül', () => {
    const m = narrowed(3, ids.slice(0, 3));
    let last: string | undefined;
    for (let night = 0; night < 12; night++) {
      if (night % 2) { assert.ok(m.pick(FINALE.id, 'talca')); m.toLobby(); }
      m.start();
      toDraw(m); toGame(m);
      m.board!.at[m.world.seats.findIndex((s) => !s.out)] = GOAL - 1;
      finish(m);
      const draw = toDraw(m);
      assert.equal(draw.finalDraw, true);
      assert.deepEqual([...draw.offer].sort(), FINAL_IDS.filter((id) => id !== last).sort());
      const info = toGame(m);
      assert.equal(info.mode, FINALE.id);
      assert.equal(info.finalId, draw.chosen);
      last = draw.chosen!;
      m.toLobby();
    }
  });
});

describe('próba indítása', () => {
  test('futó játékot, visszaszámlálást és játszmát nem szakít félbe', () => {
    const m = new Match(2), frozen = (where: string) => {
      const before = JSON.stringify(m.info());
      assert.equal(m.pick('korong'), false, where);
      assert.equal(m.pick(FINALE.id, 'talca'), false, where);
      assert.equal(JSON.stringify(m.info()), before, where);
    };
    const until = (screen: string) => { for (let i = 0; i < 60 * 400 && m.screen !== screen; i++) m.step(DT, []); assert.equal(m.screen, screen); frozen(screen); };
    assert.ok(m.pick('pres'), 'a váróból indul');
    assert.ok(m.pick('pres'), 'ugyanaz a próba újraindítható');
    until('countdown'); until('play');
    while (m.screen === 'play') m.step(DT, []);
    assert.equal(m.screen, 'results');
    m.next(); assert.equal(m.screen, 'practice', 'az eredmény után ismétlődik'); assert.equal(m.info().mode, 'pres');
    m.toLobby(); m.start(); frozen('szabály');
    toDraw(m); frozen('sorsolás');
    toGame(m); frozen('a játszma próbája');
    until('countdown'); until('play'); until('results'); until('board');
    m.board!.at[m.world.seats.findIndex((s) => !s.out)] = GOAL - 1;
    toDraw(m); toGame(m); frozen('a döntő próbája');
    until('final');
  });

  test('a szerver a kijelzőtől sem fogadja el játék közben', async (t) => {
    const server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public` });
    t.after(() => server.close());
    const d = await openDisplay(server.port);
    d.send({ t: 'pick', id: 'pres' });
    await sleep(80);
    assert.equal(d.match().mode, 'pres');
    await sleep(700); // Ennél frissebb képernyőt a Szóköz nem ugrik át.
    d.send({ t: 'next' });
    await sleep(80);
    assert.equal(d.match().screen, 'countdown');
    d.send({ t: 'pick', id: 'korong' });
    await sleep(80);
    assert.equal(d.match().mode, 'pres');
    assert.equal(d.match().screen, 'countdown');
    d.ws.terminate();
  });

  test('a kijelző billentyűkezelője nem küld `pick` üzenetet', async () => {
    const source = await readFile('src/display/main.ts', 'utf8'), at = source.indexOf("addEventListener('keydown', (e)");
    assert.ok(at > 0);
    assert.ok(!source.slice(at, source.indexOf('\n});', at)).includes('pick'));
  });
});
