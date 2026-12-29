import assert from 'node:assert/strict';
import type { BoardState } from '../src/shared/palya.ts';
import { connect } from 'node:net';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { Rng } from '../src/game/rng.ts';
import { CELEBRATE, Match } from '../src/server/match.ts';
import { startServer } from '../src/server/server.ts';
import { BUILD } from '../src/shared/build.ts';
import { MODES } from '../src/shared/modes.ts';
import { ACTIONS, MAX_PLAYERS } from '../src/shared/protocol.ts';
import { openDisplay, openPhone } from './kliens.ts';

const DT = 1 / 60;
/** Ennyi teljes játszma fut le véletlen emberekkel. Alapos futás: STRAPA=200 npx tsx --test test/strapa.test.ts */
const MATCHES = Number(process.env.STRAPA) || 5;

/** Egy játszma a váróból a végeredményig: ki-be járó, össze-vissza nyomkodó emberek, türelmetlen házigazda. */
function chaos(seed: number) {
  const m = new Match(seed), rng = new Rng(seed ^ 0x5eed), { world } = m;
  /** Mióta (mp) nincs itt: 0 = itt van, null = a helynek nincs gazdája. */
  const away: (number | null)[] = Array(MAX_PLAYERS).fill(null);
  const often = (seconds: number) => rng.chance(DT / seconds);
  let screen = m.screen, round = 1, phase = '', since = 0, rounds = 0;
  const where = () => `mag ${seed}, ${m.screen}, ${world.mode.id}`;
  /** A pálya egy szakasza: a dobások és a szabályoldalak külön számítanak. */
  const part = (b: BoardState | null) => (b ? `${b.phase}${b.page}${b.turn}` : '');
  const join = (i: number) => { away[i] = 0; m.join(i); world.setBot(i, false); };
  if (seed % 4) join(rng.int(0, 5)); // Minden negyedik csupa bottal indul.

  for (let step = 0; ; step++) {
    assert.ok(step < 60 * 3600, `beragadt: ${where()}`);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      if (away[i] === null) { if (often(240)) join(i); continue; }
      if (away[i]! > 0) {
        away[i]! += DT;
        if (away[i]! > 3) world.setBot(i, true);
        if (often(40)) { away[i] = 0; world.setBot(i, false); m.comeBack(i); }
        continue;
      }
      if (often(90)) { away[i] = DT; world.setMove(i, 0, 0); if (world.seats[i].held) world.release(i, 'hold'); continue; }
      if (often(0.3)) world.setMove(i, rng.range(-1.2, 1.2), rng.range(-1.2, 1.2));
      if (often(0.4)) m.press(i, rng.pick(ACTIONS), step);
      if (often(0.4)) world.release(i, rng.pick(ACTIONS));
      if (since > 8 && m.phone(i).board?.ask) m.decide(i, m.phone(i).board!.ask!.id, 0);
      if (often(1.5)) m.decide(i, (m.phone(i).board?.ask?.id ?? 'nincs') + (rng.chance(0.1) ? 'x' : ''), rng.int(-1, 6), rng.range(0, 0.25));
      if (often(4)) m.setReady(i, rng.chance(0.9));
      if (often(4) && m.screen !== 'lobby' && m.screen !== 'final') assert.equal(m.startBy(i), false, 'játszma közben a VIP sem indíthat újat');
      const to = rng.int(0, 5);
      if (often(5) && m.move(i, to)) { assert.equal(m.screen, 'lobby', 'menet közben nem lehet átülni'); away[to] = 0; away[i] = null; }
    }
    if (often(25) || m.screen === 'lobby') m.next(0.7);

    // Ahogy a szerver: egy perc után már nem várunk vissza senkit.
    const owners = away.flatMap((a, i) => (a !== null && a < 60 ? [i] : [])), online = owners.filter((i) => !world.seats[i].bot);
    m.step(DT, online, owners);
    world.drainFx();

    since += DT;
    const { result, board } = m.info();
    if (m.screen !== screen || m.info().round !== round || part(board) !== phase) {
      if (m.screen === 'board' && screen === 'results') {
        rounds++;
        world.seats.forEach((s, i) => { assert.equal(result!.place[i] === null, !board!.playing[i], where()); if (s.out) assert.ok(!board!.playing[i], where()); /* Aki az ünneplés alatt lépett be, a következő körben száll be. */ });
      }
      if (m.screen === 'final') {
        const { winners } = result!;
        assert.ok(winners.length >= 1, where());
        assert.deepEqual(winners, [result!.place.indexOf(1)], where());
      }
      screen = m.screen; round = m.info().round; phase = part(board); since = 0;
    }
    const limit = { lobby: 2, countdown: 5.1, play: world.mode.seconds + 0.1, board: 82, results: CELEBRATE + 0.2, practice: 200, final: 1 }[screen];
    assert.ok(since <= limit, `túl sokáig tart (${since.toFixed(1)} mp): ${where()}`);
    assert.ok(m.left === null || (m.left >= 0 && Number.isFinite(m.left)), where());
    if (step % 10 === 0) {
      for (const f of world.snapshot()) for (const v of [f.x, f.y, f.z, f.vx, f.vy, f.vz, f.angle, f.score]) assert.ok(Number.isFinite(v), where());
      if (board) for (let i = 0; i < MAX_PLAYERS; i++) { assert.equal(new Set(board.parts[i]).size, board.parts[i].length, where()); assert.ok(board.at[i] >= 0 && board.at[i] <= 100 && board.lives[i] >= 1 && board.lives[i] <= 12, where()); assert.doesNotMatch(JSON.stringify(m.phone(i)), /undefined|NaN/, where()); }
      for (const it of world.itemSnapshot()) if (it) assert.ok(Number.isFinite(it.x + it.y + it.z + it.vx + it.vz) && it.holder < MAX_PLAYERS, where());
      assert.doesNotMatch(JSON.stringify([world.elementSnapshot(), world.extra()]), /null,"s"|NaN/);
    }
    if (m.screen === 'final') { assert.ok(m.finale && rounds >= 4, `a döntő zárja: ${where()}`); return step * DT; }
  }
}

test(`${MATCHES} teljes játszma ki-be járó, össze-vissza nyomkodó emberekkel`, { timeout: 0 }, () => {
  let time = 0;
  for (let seed = 0; seed < MATCHES; seed++) time += chaos(seed);
  console.log(`# ${MATCHES} játszma, átlag ${Math.round(time / MATCHES)} mp játékidő`);
});

describe('szerver strapa alatt', () => {
  let server: Awaited<ReturnType<typeof startServer>>;
  beforeEach(async () => { server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public`, botAfterMs: 200, releaseAfterMs: 500 }); });
  afterEach(() => server.close());
  const phone = (token: string) => openPhone(server.port, token);
  const display = () => openDisplay(server.port);

  test('ha az egyetlen ember végleg elmegy, a játszma nélküle is végigmegy, és visszatérve folytathatja', async () => {
    const p = await phone('egyedul-1'), d = await display(), slot = p.first.slot;
    d.send({ t: 'pick', id: 'korong' });
    await sleep(300);
    p.leave();
    await sleep(400);
    assert.equal(server.world.seats[slot].bot, true, 'bot vette át');
    assert.equal(server.match.left, null, 'egy darabig visszavárjuk');
    await sleep(400);
    assert.notEqual(server.match.left, null, 'aztán magától megy tovább');
    assert.equal(server.playerList()[slot].human, false);
    const back = await phone('egyedul-1');
    await sleep(100);
    assert.equal(back.first.slot, slot);
    assert.equal(server.match.left, null, 'megint rá vár');
    assert.equal(server.playerList()[slot].human, true);
    back.leave(); d.ws.terminate();
  });

  test('új kapcsolaton nem ragad be, amit közben elengedett', async () => {
    const p = await phone('ragados-1'), slot = p.first.slot;
    assert.ok(server.match.pick('lift'));
    p.send({ t: 'press', action: 'hold', seq: 1 });
    await sleep(60);
    assert.equal(server.world.seats[slot].held, true);
    const again = await phone('ragados-1');
    assert.equal(server.world.seats[slot].held, false);
    p.leave(); again.leave();
  });

  test('ha a gép akad meg, nem a telefonok bűnhődnek', async () => {
    const p = await phone('akadas-1'), slot = p.first.slot;
    assert.ok(server.match.pick('lift'));
    p.send({ t: 'press', action: 'hold', seq: 1 });
    await sleep(60);
    const until = performance.now() + 500; // Hosszabb, mint amennyi csend után a bot átvenné.
    while (performance.now() < until);
    await sleep(60);
    assert.equal(server.world.seats[slot].bot, false);
    assert.equal(server.world.seats[slot].held, true, 'a nyomva tartott gomb megmaradt');
    p.leave();
  });

  test('dupla Szóköz a kijelzőről nem nyeli el a szabályt', async () => {
    const p = await phone('szokoz-1'), d = await display();
    await sleep(750);
    d.send({ t: 'next' }); d.send({ t: 'next' });
    await sleep(100);
    d.send({ t: 'next' });
    await sleep(100);
    assert.equal(d.match().screen, 'board'); assert.equal(d.match().board.page, 0);
    p.leave(); d.ws.terminate();
  });

  test('kijelző frissítése játék közben: az új oldal azonnal a mostani képernyőt kapja, kettő is lehet', async () => {
    const a = await display();
    a.send({ t: 'pick', id: 'pres' });
    await sleep(80);
    const b = await display();
    await sleep(80);
    for (const d of [a, b]) { assert.equal(d.match().mode, 'pres'); assert.equal(d.match().screen, 'practice'); assert.ok(d.states().length > 1); }
    a.ws.terminate();
    b.send({ t: 'lobby' });
    await sleep(80);
    assert.equal(b.match().screen, 'lobby');
    b.ws.terminate();
  });

  test('elárasztás, mérgezett üzenet, félbehagyott és furcsa kérés: a játék megy tovább', async () => {
    const p = await phone('jo-telefon-1'), d = await display(), slot = p.first.slot;
    server.match.pick('korong');
    // Az ilyen névből nem lehet szöveget csinálni.
    const bad = new WebSocket(`ws://127.0.0.1:${server.port}/telefon`);
    await new Promise((r) => bad.once('open', r));
    bad.send(JSON.stringify({ t: 'hello', token: 'mergezett', name: { toString: 1, valueOf: 1 }, build: BUILD }));
    const half = connect(server.port, '127.0.0.1');
    half.write('GET / HTTP/1.1\r\nHost: x\r\n');
    for (const line of ['GET http://valami/%00/../.. HTTP/1.1', 'GET //\\..\\..\\ HTTP/1.1', 'GET /__proto__ HTTP/1.1', 'ez nem http']) {
      const answer = await new Promise<string>((resolve) => { const c = connect(server.port, '127.0.0.1', () => c.end(`${line}\r\nHost: x\r\n\r\n`)); let all = ''; c.on('data', (b) => { all += b; }); c.on('close', () => resolve(all)); });
      assert.match(answer, /^HTTP\/1\.1 40[04]/, line);
    }
    const flood = await phone('elaraszto-1');
    for (let i = 0; i < 20000; i++) flood.ws.send('{"t":"move","x":1,"y":0}');
    const before = d.states().length;
    await sleep(500);
    assert.ok(d.states().length - before > 20, 'a szimuláció nem állt meg');
    assert.notEqual(flood.code(), 0, 'az elárasztót bontjuk');
    p.send({ t: 'press', action: 'dash', seq: 9 });
    await sleep(60);
    assert.equal(d.states().at(-1).figures[slot].seq, 9);
    half.destroy(); bad.terminate(); flood.leave(); p.leave(); d.ws.terminate();
  });

  test('találat, esés és elejtés jelez a telefonon, a gazdátlan esemény senkinek', async () => {
    const p = await phone('jelzes-1'), slot = p.first.slot, { match } = server, step = match.step.bind(match);
    match.step = (...a) => { match.step = step; return [...step(...a), { type: 'boom', slot: -1 }, { type: 'hit', slot: -1 }, { type: 'drop', slot }, { type: 'fell', slot }, { type: 'land', slot }]; };
    await sleep(100);
    assert.deepEqual(p.inbox.map((m) => m.t).filter((t) => t === 'hit' || t === 'fell'), ['hit', 'fell']);
    p.leave();
  });

  test('ha egy minijáték hibát dob, a szerver él, és visszatér a váróba', async () => {
    const p = await phone('hibas-jatek'), d = await display(), log = console.error;
    let logged = 0;
    console.error = () => { logged++; };
    server.match.pick('korong');
    await sleep(50);
    const { elements } = server.world;
    elements.push({ step() { throw new Error('elromlott'); }, state: () => ({}) } as any);
    await sleep(100);
    console.error = log;
    assert.equal(logged, 1, 'naplózza, de nem árasztja el a konzolt');
    assert.equal(d.match().screen, 'lobby');
    server.match.pick('korong');
    await sleep(80);
    assert.equal(p.screens().at(-1).screen, 'practice', 'utána is lehet játszani');
    server.match.toLobby();
    p.leave(); d.ws.terminate();
  });
});
