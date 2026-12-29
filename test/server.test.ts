import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { startServer } from '../src/server/server.ts';
import { MODES } from '../src/shared/modes.ts';
import { BUILD } from '../src/shared/build.ts';
import { CLOSE_REPLACED } from '../src/shared/protocol.ts';
import { openDisplay, openPhone } from './kliens.ts';

let server: Awaited<ReturnType<typeof startServer>>;
before(async () => { server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public`, botAfterMs: 300, releaseAfterMs: 600 }); });
after(() => server.close());

/** Megvárja, amíg az előző teszt helyei felszabadulnak. */
async function emptied() {
  server.match.toLobby();
  for (let i = 0; i < 100 && server.playerList().some((p) => p.human); i++) await sleep(30);
  assert.ok(server.playerList().every((p) => !p.human), 'a váróban felszabadulnak az elhagyott helyek');
}

const phone = (token: string, name?: string, build?: string) => openPhone(server.port, token, name, build);
const display = () => openDisplay(server.port);

test('6 telefon, szakadás, bot, visszatérés, telt ház', async () => {
  const all = [];
  for (let i = 0; i < 6; i++) all.push(await phone(`telefon-${i}`));
  assert.deepEqual(all.map((p) => p.first.slot), [0, 1, 2, 3, 4, 5]);
  const extra = await phone('telefon-extra');
  assert.equal(extra.first.t, 'full');
  extra.leave();

  server.world.seats[2].score = 7;
  all[2].leave();
  await sleep(100);
  assert.equal(server.world.seats[2].bot, false, 'rövid akadásnál még nincs bot');
  await sleep(400);
  assert.equal(server.world.seats[2].bot, true);

  const back = await phone('telefon-2');
  assert.equal(back.first.slot, 2);
  assert.equal(server.world.seats[2].bot, false);
  assert.equal(server.world.seats[2].score, 7, 'a pont megmarad');

  // Hibás üzenetek nem dönthetik le a szervert.
  for (const bad of ['', '{', 'null', '[]', '5', '{"t":"move","x":"a"}', '{"t":"move","x":null,"y":1}', '{"t":"press"}', '{"t":"press","action":"torles","seq":1}', '{"t":"press","action":"__proto__","seq":1}', '{"t":"nincs"}']) back.send(bad);
  await sleep(50);
  assert.ok(server.world.snapshot().every((f) => Number.isFinite(f.x)));

  const twin = await phone('telefon-0');
  await sleep(50);
  assert.equal(all[0].code(), CLOSE_REPLACED);
  assert.equal(twin.first.slot, 0);

  all[5].leave();
  await sleep(800);
  const fresh = await phone('telefon-uj');
  assert.equal(fresh.first.slot, 5, 'a régen elhagyott hely újra kiadható');

  fresh.send('x'.repeat(5000));
  await sleep(50);
  assert.equal(fresh.code(), 1009, 'a túl nagy üzenet bontja a kapcsolatot');
  for (const p of [...all, back, twin, fresh]) p.leave();
});

test('frissítés után a telefon új órájával méri a gombnyomást', async () => {
  await emptied();
  const first = await phone('ora-proba');
  first.send({ t: 'ping', c: 50000, rev: 0 });
  await sleep(60);
  first.leave();
  const back = await phone('ora-proba'), { match } = server;
  const original = match.press;
  try {
    match.pick('defib');
    let late = -1;
    match.press = (_slot, _action, _seq, delay = 0) => { late = delay; };
    back.send({ t: 'ping', c: 0, rev: 0 });
    back.send({ t: 'press', action: 'tap', seq: 1, at: 0 });
    await sleep(80);
    assert.ok(late >= 0 && late < 0.25, `téves késés: ${late} mp`);
  } finally { match.press = original; back.leave(); }
});

test('az előző próba késő gombja és KÉSZ üzenete nem indítja el az új játékot', async () => {
  await emptied();
  const p = await phone('kesoi-gomb'), { match, world } = server, { slot } = p.first;
  try {
    match.pick('pres');
    await sleep(80);
    const phase = p.screens().at(-1).phase;
    match.pick('defib');
    p.send({ t: 'press', action: 'tap', seq: 777, phase });
    p.send({ t: 'ready', on: true, phase });
    await sleep(80);
    assert.notEqual(world.seats[slot].seq, 777);
    assert.equal(match.screen, 'practice');
    p.send({ t: 'ready', on: true, phase: p.screens().at(-1).phase });
    await sleep(80);
    assert.equal(match.screen, 'countdown');
  } finally { p.leave(); }
});

/** Terhelt gépen is a tényleges visszajelzést várjuk meg. */
async function waitFor(done: () => boolean, id: string) {
  const end = performance.now() + 2000;
  while (!done() && performance.now() < end) await sleep(10);
  assert.ok(done(), id);
}

test('játékváltáskor a telefon mindig az új kiosztást kapja, a gombok eljutnak a játékig, a kijelző visszaigazol', async (t) => {
  await emptied();
  const p = await phone('gombok-1'), d = await display();
  t.after(() => { d.ws.terminate(); p.leave(); });
  assert.equal(p.first.t, 'welcome');
  const slot = p.first.slot;
  await sleep(50);
  assert.equal(p.screens().at(-1).screen, 'lobby');
  let seq = 0;
  for (const { id, controls } of MODES) {
    const rev = p.screens().at(-1).rev;
    d.send({ t: 'pick', id });
    await waitFor(() => p.screens().at(-1).rev > rev && d.match()?.mode === id, id);
    // A Röntgen gombjainak felirata körönként, a Pukivacsoráé vacsoránként más.
    if (id === 'rontgen' || id === 'puki') assert.deepEqual(p.screens().at(-1).controls.buttons.map((b: { action: string }) => b.action), controls.buttons.map((b) => b.action));
    else assert.deepEqual(p.screens().at(-1).controls, controls, id);
    assert.equal(d.match().mode, id);
    for (const { action } of controls.buttons) { p.send({ t: 'press', action, seq: ++seq }); await waitFor(() => d.states().at(-1)?.figures[slot].seq === seq, id); }
  }
  d.send({ t: 'pick', id: 'nincs-ilyen' });
  await sleep(50);
  assert.equal(d.match().mode, MODES.at(-1)!.id);
  d.send({ t: 'shown', slot, seq });
  p.send({ t: 'ready', on: true });
  await sleep(80);
  assert.ok(p.inbox.some((m) => m.t === 'shown' && m.seq === seq));
  assert.equal(p.screens().at(-1).screen, 'countdown', 'egyedüli játékosként a KÉSZ azonnal indít');
  d.send({ t: 'lobby' });
  await sleep(50);
  assert.equal(p.screens().at(-1).screen, 'lobby');

});

test('karakterválasztás: a gombok az új alanyt irányítják, foglaltra nem lehet ülni', async () => {
  await emptied();
  const a = await phone('valaszt-a', 'Anna'), b = await phone('valaszt-b', ''), d = await display();
  const from = a.first.slot, other = b.first.slot;
  a.send({ t: 'choose', slot: other });
  await sleep(50);
  assert.equal(a.screens().at(-1).slot, from);
  a.send({ t: 'choose', slot: 5 }); b.send({ t: 'choose', slot: 4 });
  await sleep(80);
  assert.equal(a.screens().at(-1).slot, 5);
  assert.deepEqual(a.screens().at(-1).taken, [4]);
  const list = d.inbox.filter((m) => m.t === 'players').at(-1).players;
  assert.equal(list[5].name, 'Anna'); assert.equal(list[4].name, 'Leárazott', 'név nélkül az új alany nevét kapja'); assert.equal(list[from].human, false);
  d.send({ t: 'pick', id: 'korong' });
  await sleep(60);
  a.send({ t: 'press', action: 'dash', seq: 77 });
  await sleep(60);
  assert.equal(d.states().at(-1).figures[5].seq, 77);
  a.leave();
  const back = await phone('valaszt-a', 'Anna');
  assert.equal(back.first.slot, 5, 'visszatérve is a választott alany marad');
  d.send({ t: 'lobby' });
  await sleep(50);
  back.leave(); b.leave(); d.ws.terminate();
});

test('ha a telefon lemaradt egy képernyőről, magától megkapja újra', async () => {
  await emptied();
  const p = await phone('lemaradt-1');
  await sleep(100);
  const before = p.screens().length;
  await sleep(200);
  assert.equal(p.screens().length, before, 'naprakész telefonnak nem küldi újra');
  p.send({ t: 'ping', c: 0, rev: -1 });
  await sleep(50);
  assert.equal(p.screens().length, before + 1);
  assert.equal(p.screens().at(-1).rev, p.screens().at(-2).rev);
  p.leave();
});

test('nyitva maradt régi oldalt frissíttet, és nem ültet le', async () => {
  await emptied();
  const old = await phone('regi-oldal-1', 'x', 'regi-build');
  assert.deepEqual(old.first, { t: 'reload', build: BUILD });
  const first = await phone('regi-oldal-2', 'x', '');
  assert.equal(first.first.t, 'reload');
  const d = await display();
  await sleep(50);
  assert.equal(d.inbox.find((m) => m.t === 'players').players.some((q: any) => q.name === 'x'), false);
  assert.equal(d.inbox.find((m) => m.t === 'net').build, BUILD);
  old.leave(); first.leave(); d.ws.terminate();
});

test('csak a VIP telefonja indít: szakadás után visszakapja, figuraváltáskor viszi, távozása után öröklik', async () => {
  await emptied();
  const a = await phone('vip-aaaa', 'Anna'), b = await phone('vip-bbbb', 'Béla'), c = await phone('vip-cccc', 'Cili'), d = await display(), vip = (p: typeof a) => p.screens().at(-1).vip;
  await sleep(80);
  assert.equal(d.match().vip, a.first.slot); assert.deepEqual([a, b, c].map((p) => vip(p).me), [true, false, false]); assert.equal(vip(b).name, 'Anna');
  for (const p of [a, b, c]) p.send({ t: 'ready', on: true });
  b.send({ t: 'start' }); c.send({ t: 'start' });
  await sleep(150);
  assert.equal(d.match().screen, 'lobby', 'magától és mástól nem indul');
  a.send({ t: 'choose', slot: 5 });
  await sleep(80);
  assert.equal(d.match().vip, 5);
  a.leave();
  await sleep(400);
  assert.equal(d.match().vip, 5, 'rövid kiesésnél még várjuk'); assert.equal(vip(b).here, false);
  const back = await phone('vip-aaaa', 'Anna');
  await sleep(80);
  assert.equal(back.first.slot, 5); assert.equal(vip(back).me, true);
  back.leave();
  await sleep(900);
  assert.equal(d.match().vip, b.first.slot, 'a legrégebben csatlakozott örökli'); assert.equal(vip(c).name, 'Béla');
  b.send({ t: 'start', phase: -1 });
  await sleep(60);
  assert.equal(d.match().screen, 'lobby', 'egy korábbi képernyőről úton lévő nyomás nem számít');
  b.send({ t: 'start', phase: b.screens().at(-1).phase });
  await sleep(80);
  assert.equal(d.match().screen, 'board', 'először a pálya szabálya jön');
  d.send({ t: 'lobby' });
  await sleep(50);
  b.leave(); c.leave(); d.ws.terminate();
});

test('hibás szabály a szerveren: a játszma a táblával folytatódik, a hiba a naplóba kerül', async () => {
  await emptied();
  const p = await phone('hibas-szabaly'), d = await display(), { match, world } = server, log: string[] = [], original = console.error;
  console.error = (...a: unknown[]) => { log.push(a.join(' ')); };
  try {
    await sleep(60);
    match.next();
    for (let i = 0; i < 60 && match.screen === 'board'; i++) { match.next(); await sleep(20); }
    assert.equal(match.screen as string, 'practice');
    const { id } = world.mode;
    match.next();
    for (let i = 0; i < 100 && (match.screen as string) !== 'play'; i++) await sleep(50);
    world.rules = { step() { throw new Error('szándékos hiba'); }, state: () => ({}) as never, done: false };
    await waitFor(() => match.screen === 'results' && d.match()?.screen === 'results', 'ünneplés');
    assert.ok(match.board);
    match.next();
    await waitFor(() => p.screens().at(-1).screen === 'board', 'tábla');
    assert.ok(log.some((l) => /szándékos hiba/.test(l)) && log.some((l) => l.includes(`Hibas jatek: ${id}, play. Folytatas: results`)), log.join('|'));
    assert.ok(d.states().at(-1).figures.length, 'a kijelző tovább kap képet');
  } finally { console.error = original; d.send({ t: 'lobby' }); await sleep(50); p.leave(); d.ws.terminate(); }
});

test('csak az engedélyezett fájlokat adja ki', async () => {
  const get = (p: string) => fetch(`http://127.0.0.1:${server.port}${p}`).then((r) => r.status);
  assert.equal(await get('/'), 200);
  assert.equal(await get('/kijelzo'), 200);
  assert.equal(await get('/../server.cjs'), 404);
  assert.equal(await get('/%2e%2e/package.json'), 404);
});

test('A nyitott játékválasztó megvárja a mentést, a bezárt kijelző nem fogja a rajtot', async () => {
  await emptied();
  const a = await display(), b = await display();
  const p = await phone('valaszto');
  try {
    for (const screen of [a,b]) screen.send({ t: 'choosing', on: true });
    await sleep(100);
    p.send({ t: 'start' });
    await sleep(120);
    assert.equal(server.match.screen, 'lobby');
    assert.equal(p.screens().at(-1).vip.busy, true);
    a.send({ t: 'choosing', on: false });
    await sleep(100);
    assert.equal(server.match.screen, 'lobby');
    b.ws.terminate();
    await sleep(200);
    assert.equal(server.match.screen, 'lobby', 'a korábbi nyomás nem indít utólag');
    p.send({ t: 'start' });
    await sleep(80);
    assert.equal(server.match.screen, 'board');
  } finally {
    a.ws.terminate();
    b.ws.terminate();
    p.leave();
    server.match.toLobby();
  }
});
