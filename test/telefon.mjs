// A telefon oldala igazi böngészőben, valódi érintésekkel: beragadó gombok, szakadás, képernyőváltás nyomás közben.
// Futtatás: node test/telefon.mjs (előtte npm run build). Playwright kell hozzá. Képernyőképek: KEPEK=<mappa>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { WebSocket } from 'ws';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = Number(process.env.PORT) || 8192, dist = process.env.OUT || 'dist', dir = process.env.KEPEK, errors = [];
let server;
const launch = () => {
  server = spawn(process.execPath, [`${dist}/server.cjs`], { env: { ...process.env, PORT: String(PORT), NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((r) => server.stdout.once('data', r));
};
await launch();
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await (await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })).newPage();
page.setDefaultTimeout(5000);
page.on('pageerror', (e) => errors.push(e.message));
/** Amit a telefon elküldött, a pingek nélkül. `cut` elvágja a kapcsolatot. */
let sent = [], cut = () => {}, push = () => {}, rev = 0, current;
await page.routeWebSocket(/telefon/, (ws) => {
  const up = ws.connectToServer();
  ws.onMessage((m) => { const v = JSON.parse(m); if (v.t !== 'ping') sent.push(v); up.send(m); });
  up.onMessage((m) => { const v = JSON.parse(m); if (v.t === 'screen') { rev = v.rev; current = v; } ws.send(m); });
  push = (m) => ws.send(JSON.stringify(m));
  cut = () => { up.close(); ws.close(); };
});
let laptop, match = null, figures = [];
const watch = () => {
  laptop = new WebSocket(`ws://localhost:${PORT}/kijelzo`);
  laptop.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'match') match = m; if (m.t === 'state') figures = m.figures; });
  return new Promise((r) => laptop.once('open', r));
};
await watch();
const host = (m) => laptop.send(JSON.stringify(m));

const cdp = await page.context().newCDPSession(page);
const touches = new Map();
const touch = async (type, id, x, y) => {
  if (type === 'touchEnd') touches.delete(id); else touches.set(id, { id, x, y });
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchCancel' ? [] : [...touches.values()] });
  if (type === 'touchCancel') touches.clear();
};
const wait = (ms) => page.waitForTimeout(ms);
const center = async (selector) => { const r = await page.locator(selector).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const count = (t) => sent.filter((m) => m.t === t).length;
const down = () => page.locator('.pad').evaluate((e) => e.classList.contains('down'));
const shot = (name) => (dir ? page.screenshot({ path: `${dir}/${name}.png` }) : null);
// Futó játék helyett a szerver nem indít próbát, ezért előbb vissza a váróba.
const pick = async (id) => { host({ t: 'lobby' }); host({ t: 'pick', id }); await page.waitForSelector('#game', { state: 'visible' }); await wait(200); sent = []; };
const failed = [];
const check = async (name, run) => {
  try { await run(); console.log(`ok  ${name}`); } catch (e) { failed.push(name); console.log(`HIBA ${name}: ${e.message.replace(/\s+/g, ' ').slice(0, 160)}`); }
  if (touches.size) await touch('touchCancel');
  await wait(700); sent = [];
};

try {
  await page.goto(`http://localhost:${PORT}/`);
  await shot('se-belepes');
  await page.fill('#name', 'Őrsi');
  await page.tap('#go');
  await page.waitForSelector('#card', { state: 'visible' });
  await wait(300);
  await shot('se-varo');

  await check('a váróban elkezdett INDÍTÁS nem viszi el a szabályt, ha közben a laptop indít', async () => {
    await touch('touchStart', 1, ...await center('#start-big'));
    await wait(200);
    host({ t: 'next' });
    await wait(900);
    assert.equal(match.screen, 'board'); assert.equal(match.board.page, 0);
    assert.equal(count('start') + count('decide'), 0);
    await touch('touchCancel'); await page.tap('#kerdes button'); await wait(700);
    assert.equal(count('decide'), 1); assert.equal(match.board.page, 1, 'a telefon lapoz');
  });

  /** A pálya egy kérdése, ahogy a szerver küldené. */
  const board = (buttons, fast = false, title = 'KIVEL CSERÉLSZ HELYET?', text = 'Oda ugrasz, ahol most áll, ő pedig a te helyedre.') => push({ t: 'screen', rev, screen: 'board', slot: 4, taken: [], controls: null, ready: false, place: null, gained: 0, board: { parts: ['agy', 'kar'], left: 41, lives: 2, dizzy: true, title, text, ask: { id: `${Math.random()}`, buttons, fast } } });
  const BOARDS = {
    dobas: [[{ label: 'DOBJ!' }], false, 'TE JÖSSZ!', 'A helyezésedért még két lépést kapsz hozzá.'],
    gyors: [[{ label: 'LE VELE!' }], true, 'NE ENGEDD KI!', 'Nyomkodd gyorsan, hogy Wolfeschlegel bent maradjon!'],
    ut: [[{ label: 'A KARRA', sub: 'Négy testrész van rajta, de 17 mezővel hosszabb.' }, { label: 'RÖVID ÚT', sub: 'Hamarabb érsz az agyhoz, de alig van rajta valami.' }], false, 'MERRE MENSZ?', 'Az egyik út gazdagabb, a másik gyorsabb.'],
    jatek: [[
      { label: 'UTOLSÓ TALPON', sub: 'Aki leesik, a vízből buborékkal lőhet vissza. Vigyázz, a közép is kilőhet!' },
      { label: 'KIÖMLÖTT!', sub: 'Az alacsonyat ugord át, a magas alatt csússz át. Három hiba, és elnyel.' },
      { label: 'CSEMPEJÁRAT', sub: 'Csak a felvillanó csempék tartanak meg, a repedt pedig leszakad, ha megállsz rajta.' },
    ], false, 'MI LEGYEN A KÖVETKEZŐ?', 'Most te végeztél leghátul, ezért te választasz játékot.'],
    egyetlen: [[{ label: 'WWWWWWWWWWWW', slot: 1, sub: 'Tizenhat mezővel előtted áll.' }]],
    kit: [[0, 1, 2, 3, 5].map((slot) => ({ label: ['ANNA', 'WWWWWWWWWWWW', 'ÖDÖN', 'BÉLA', '', 'ZOÉ'][slot], slot, sub: 'Tizenhat mezővel előtted áll.' }))],
    fogak: [['1', '', '3', '4', '5', 'ELÉG!'].map((label) => ({ label })), false, 'HÚZOL MÉG?', 'Kaptál egy testrészt. Újabb fog, újabb testrész, de a rossz még bent van.'],
  };
  await check('pálya: a gyors gomb minden érintésre azonnal küld, a nyomás idejével', async () => {
    board(...BOARDS.gyors); await wait(100); const at = await center('#kerdes button');
    for (let i = 0; i < 6; i++) { await touch('touchStart', 1, ...at); await wait(40); if (!i) assert.equal(count('decide'), 1, 'már a leérintéskor'); await touch('touchEnd', 1); await wait(30); }
    assert.equal(count('decide'), 6); assert.ok(sent.every((m) => m.t !== 'decide' || Number.isFinite(m.at)));
  });
  await check('pálya: ami az új kérdés megjelenésekor már úton volt, nem választ helyetted', async () => {
    board(...BOARDS.ut); await wait(100); await page.locator('#kerdes button').first().tap(); await wait(50); assert.equal(count('decide'), 0);
    await wait(400); await page.locator('#kerdes button').nth(1).tap(); await wait(50); assert.equal(count('decide'), 1); assert.equal(sent.at(-1).n, 1);
  });

  await check('zuhanáskor két ujj két irányt kezel, mindkettőt el lehet engedni', async () => {
    await pick('zuhanas');
    assert.equal(await page.locator('#stick').isVisible(), false);
    await touch('touchStart', 1, ...await center('[data-action="left"]'));
    await touch('touchStart', 2, ...await center('[data-action="right"]'));
    await wait(60);
    assert.equal(await page.locator('.pad.down').count(), 2);
    await touch('touchEnd', 2); await touch('touchEnd', 1); await wait(100);
    assert.deepEqual(sent.filter(m => m.t === 'press').map(m => m.action), ['left', 'right']);
    assert.deepEqual(sent.filter(m => m.t === 'release').map(m => m.action).sort(), ['left', 'right']);
    assert.equal(await page.locator('.pad.down').count(), 0);
  });

  await pick('lift');
  const pad = await center('.pad');
  await shot('se-hold');
  await check('tartás: lecsúszó ujj nem engedi el, a felengedés igen', async () => {
    await touch('touchStart', 1, ...pad); await wait(700);
    await touch('touchMove', 1, 5, 5); await wait(100);
    assert.equal(count('release'), 0); assert.equal(await down(), true);
    await touch('touchEnd', 1); await wait(100);
    assert.equal(count('press'), 1); assert.equal(count('release'), 1); assert.equal(await down(), false);
  });
  await check('tartás közben csak a felirat változik: az ujj nyomva marad, másik képernyőn viszont elenged', async () => {
    const label = (text, more = {}) => push({ ...current, ...more, controls: { stick: false, buttons: [{ action: 'hold', label: text }] } }), text = () => page.locator('.pad').textContent();
    await touch('touchStart', 1, ...pad); await wait(80); label('LEBUKTÁL!'); await wait(80);
    assert.equal(await text(), 'LEBUKTÁL!'); assert.equal(await down(), true); assert.equal(count('release'), 0);
    assert.ok(await page.locator('.pad span').evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'a hosszú felirat is kifér');
    label('ERESZD!'); await wait(80); assert.equal(await text(), 'ERESZD!'); assert.equal(await down(), true); assert.equal(count('press'), 1); assert.equal(count('release'), 0);
    label('FUSS!', { phase: (current.phase ?? 0) + 1 }); await wait(80); assert.equal(count('release'), 1); assert.equal(await down(), false);
    await touch('touchEnd', 1); push(current); await wait(80);
  });
  await check('tartás két ujjal: csak az utolsó felengedése számít', async () => {
    await touch('touchStart', 1, ...pad); await touch('touchStart', 2, pad[0], pad[1] + 80); await wait(100);
    await touch('touchEnd', 1); await wait(100);
    assert.equal(count('press'), 1); assert.equal(count('release'), 0); assert.equal(await down(), true);
    await touch('touchEnd', 2); await wait(100);
    assert.equal(count('release'), 1);
  });
  await check('tartás közben megszakadt az érintés vagy elvesztettük az ablakot: elengedi', async () => {
    await touch('touchStart', 1, ...pad); await wait(50); await touch('touchCancel'); await wait(100);
    assert.equal(count('release'), 1);
    await touch('touchStart', 1, ...pad); await wait(50); await page.evaluate(() => dispatchEvent(new Event('blur'))); await wait(100);
    assert.equal(count('release'), 2); assert.equal(await down(), false);
  });
  await check('elforgatáskor az elveszett felengedés sem hagyja lenyomva a gombot', async () => {
    await touch('touchStart', 1, ...pad);
    await page.evaluate(() => dispatchEvent(new Event('orientationchange')));
    await wait(100);
    assert.equal(count('release'), 1); assert.equal(await down(), false);
    await touch('touchEnd', 1);
  });
  await check('háttérben futó időzítő mellett is átveszi a bot, visszatéréskor átadja', async () => {
    const hide = (hidden) => page.evaluate((on) => {
      if (on) Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const slot = current.slot;
    await hide(true);
    try { await wait(3500); assert.equal(figures[slot].bot, true); } finally { await hide(false); }
    await wait(700);
    assert.equal(figures[slot].bot, false);
  });
  await check('szakadás tartás közben: a gomb az ujj alatt marad, és az új kapcsolat is tud róla', async () => {
    await touch('touchStart', 1, ...pad); await wait(100);
    cut(); await wait(1000);
    assert.equal(await down(), true); assert.equal(count('press'), 2);
    await touch('touchEnd', 1); await wait(100);
    assert.equal(count('release'), 1); assert.equal(await down(), false);
  });
  await check('tartás közben másik játék jön: elengedi, és az új gomb működik', async () => {
    await touch('touchStart', 1, ...pad); await wait(100);
    host({ t: 'pick', id: 'kar' }); await wait(300);
    assert.deepEqual(sent.filter((m) => m.t === 'release').map(({ at, ...m }) => ({ ...m, at: typeof at })), [{ t: 'release', action: 'hold', at: 'number' }]);
    await touch('touchEnd', 1);
    await touch('touchStart', 1, ...pad); await wait(50); await touch('touchEnd', 1); await wait(50);
    assert.equal(sent.filter((m) => m.t === 'release').at(-1).action, 'jump');
  });

  // A Korongban kieséskor eltűnik a kar. Itt állandó kar kell a szakadás tesztjéhez.
  await pick('kapszula');
  await shot('se-kar');
  const stick = await center('#stick');
  await check('a mozdulatlanul tartott kar nem felejtődik el, se próbakezdéskor, se szakadáskor', async () => {
    await touch('touchStart', 1, ...stick); await touch('touchMove', 1, stick[0] + 40, stick[1]); await wait(100);
    sent = []; await wait(700);
    assert.ok(sent.some((m) => m.t === 'move' && m.x > 0.5), 'újra elmondja');
    cut(); await wait(1500);
    assert.ok(sent.filter((m) => m.t === 'move').at(-1)?.x > 0.5);
    await touch('touchEnd', 1); await wait(100);
    assert.equal(sent.filter((m) => m.t === 'move').at(-1).x, 0);
  });
  await check('ha egy felengedés elveszett, a kar a következő érintésre él', async () => {
    await page.locator('#stick').dispatchEvent('pointerdown', { pointerId: 77, clientX: 50, clientY: 300 });
    await touch('touchStart', 1, ...stick); await touch('touchMove', 1, stick[0], stick[1] - 50); await wait(100);
    assert.ok(sent.some((m) => m.t === 'move' && m.y < -0.5));
  });

  await check('oldalfrissítés játék közben: belépés után ugyanaz az alany, ugyanaz a játék', async () => {
    const color = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--c')), before = await color();
    await page.reload(); await page.tap('#go'); await page.waitForSelector('#stick', { state: 'visible', timeout: 3000 });
    assert.equal(await color(), before);
  });
  await check('második lap: az első félreáll, és nem veszi vissza', async () => {
    const twin = await page.context().newPage();
    await twin.goto(`http://localhost:${PORT}/`); await twin.tap('#go'); await twin.waitForSelector('#stick', { state: 'visible', timeout: 3000 });
    await wait(1500);
    assert.match(await page.locator('#lost').textContent(), /másik lapon/); assert.equal(await twin.locator('#lost').isVisible(), false);
    await twin.close(); await page.reload(); await page.tap('#go'); await page.waitForSelector('#stick', { state: 'visible', timeout: 3000 });
  });
  await check('újraindított szerver: a telefon magától visszatalál', async () => {
    server.kill(); await page.waitForSelector('#lost', { state: 'visible', timeout: 4000 });
    await launch(); await watch();
    await page.waitForSelector('#lost', { state: 'hidden', timeout: 4000 }); await page.waitForSelector('#card', { state: 'visible', timeout: 1000 });
    await pick('korong'); assert.equal(await page.locator('#stick').isVisible(), true);
  });
  await check('a foglalt alanyok frissítése nem szakítja félbe az INDÍTÁS nyomását', async () => {
    host({ t: 'lobby' }); await page.waitForSelector('#card', { state: 'visible' });
    await touch('touchStart', 1, ...await center('#start-big'));
    await wait(100); push({ ...current, taken: [2] });
    await wait(700); await touch('touchEnd', 1);
    assert.equal(count('start'), 1);
    assert.equal(match.screen, 'board');
  });

  await check('a futás ellenőrzőpontját újratöltés után is megkapjuk', async () => {
    await pick('kerek');
    const of = current.turn.of;
    await page.tap('[data-action="left"]');
    await page.tap('[data-action="right"]');
    await wait(550);
    assert.ok(sent.some(m => m.t === 'progress' && m.of === of && m.v[0] === 2));
    await shot('se-kerek');
    assert.equal(count('press'),0);
    await page.reload(); await page.tap('#go');
    await page.waitForSelector('#pads.futas #reading');
    assert.equal(current.turn.of, of);
    assert.equal(current.turn.saved[0],2);
    assert.match(await page.locator('#reading').innerText(),/^2 \/ 80/);
  });
  await check('az ütés helyi időpont, két érintésből csak egy beküldés', async () => {
    await pick('karate');
    await shot('se-karate');
    await page.tap('.pad'); await page.tap('.pad'); await wait(120);
    const hits = sent.filter(m => m.t === 'submit');
    assert.equal(hits.length,1); assert.ok(hits[0].v[0]>0 && hits[0].v[0]<=3000);
  });
  await check('a szög és a mosás követhető, a vágás titkos',async()=>{
    for (const id of ['csirke','mosoda','vagas']) {
      await pick(id);
      await shot('se-' + id);
      const canvas = await page.locator('#surface').boundingBox();
      assert.ok(canvas.width > 190 && canvas.height === canvas.width);
      const [x,y] = await center('#surface');
      await touch('touchStart',1,x-canvas.width*.43,y);
      await touch('touchMove',1,x+canvas.width*.43,y);
      await wait(360);
      if (id==='vagas') assert.equal(count('progress'),0);
      else assert.ok(count('progress')>0);
      await touch('touchEnd',1);
      await wait(130);
      if(id==='vagas'){
        assert.equal(count('submit'),1);
        assert.equal(sent.find(m=>m.t==='submit').v.length,4);
      }
    }
  });

  const FOODS = ['pizza', 'hus', 'leves', 'krumpli', 'hal'];
  /** A tippelés képernyője, ahogy a szerver küldené: `sor` van beadva az ötből. */
  const dinner = (sor, more = {}) => push({ ...current, screen: 'play', controls: { stick: false,
    buttons: [...current.controls.buttons.filter((b) => b.action !== 'undo'), ...(sor.length ? [{ action: 'undo', label: 'VISSZA' }] : [])],
    talca: { sor, hely: 5, nyitva: true, jo: [], ...more } } });
  await check('Pukivacsora: öt rajzos gomb, látszik a beadott sor, és az utolsó visszavonható', async () => {
    await pick('puki');
    assert.deepEqual(await page.locator('.pad').evaluateAll((l) => l.map((e) => [e.dataset.action, e.textContent, !!e.querySelector('svg')])),
      current.controls.buttons.map((b) => [b.action, b.label, true]));
    assert.equal(new Set(current.controls.buttons.map((b) => b.etel)).size, 5);
    assert.match(await page.locator('#sor').innerText(), /KÓSTOLJ/);
    await page.tap('[data-action="v5"]'); await wait(60);
    assert.deepEqual(sent.filter((m) => m.t === 'press').map((m) => m.action), ['v5']);
    dinner([]); await wait(80);
    assert.equal(await page.locator('#sor i').count(), 5); assert.equal(await page.locator('#sor .van').count(), 0);
    assert.equal(await page.locator('#vissza.ki').count(), 1, 'üres sorból nincs mit visszavonni');
    // Az ujj közben nyomva marad: a sor frissülése nem cserélheti ki alatta a gombot.
    const [x, y] = await center('[data-action="v2"]');
    await page.evaluate(() => { document.querySelector('[data-action="v2"]').regi = true; });
    await touch('touchStart', 1, x, y); await wait(40); dinner(['hus']); await wait(80);
    assert.equal(await page.evaluate(() => document.querySelector('[data-action="v2"]').regi), true);
    assert.equal(await page.locator('[data-action="v2"].down').count(), 1);
    await touch('touchEnd', 1); await wait(50);
    assert.equal(await page.locator('#sor .van').count(), 1);
    sent = []; await page.tap('#vissza'); await wait(60);
    assert.deepEqual(sent.filter((m) => m.t === 'press').map((m) => m.action), ['undo']);
    dinner(['hus', 'hal'], { nyitva: false, jo: [true, false] }); await wait(80);
    assert.equal(await page.locator('#sor .jo').count(), 1); assert.equal(await page.locator('#sor .rossz').count(), 1);
    assert.equal(await page.locator('#buttons.var').count(), 1, 'felfedéskor a kijelző a főszereplő');
  });

  // Nagy telefon és fekvő elrendezés: minden gomb a képernyőn van, és eltalálható.
  await page.evaluate(() => document.exitFullscreen?.().catch(() => {}));
  for (const [name, width, height] of [['se', 320, 568], ['nagy', 430, 932], ['fekvo', 844, 390], ['se-fekvo', 568, 320]]) {
    await page.setViewportSize({ width, height });
    const fits = async (selector) => {
      for (const r of await page.locator(selector).evaluateAll((list) => list.filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, getComputedStyle(e).textOverflow === 'ellipsis' ? 0 : e.scrollWidth - e.clientWidth]; }))) {
        assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= width + 0.5 && r[3] <= height + 0.5 && r[3] - r[1] > 14 && r[4] <= 1, `${selector} kilóg: ${r}`);
      }
    };
    await check(`elfér: ${name}`, async () => {
      await pick('lift');
      host({ t: 'lobby' }); await page.waitForSelector('#card', { state: 'visible' }); await wait(200);
      await shot(`${name}-varo`); for (const s of ['#faces button', '#extras button', '#extras svg', '#start-big', '#vip', '#name-big', '#line']) await fits(s);
      const clash = await page.evaluate(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, list = ['#face', '#name-big', '#line', '#faces', '#extras', '#start-big']; return list.flatMap((a, i) => list.slice(i + 1).filter((b) => hit(box(a), box(b))).map((b) => a + b)); });
      assert.deepEqual(clash, [], 'semmi sem takar mást');
      // Akinél nincs a VIP, annál nincs indítógomb, és a leghosszabb név is elfér.
      for (const vip of [{ me: false, name: 'WWWWWWWWWWWW', here: false, busy: false }, { me: true, name: 'Őrsi', here: true, busy: true }]) {
        push({ ...current, vip }); await wait(120); await shot(`${name}-varo-${vip.me ? 'valaszto' : 'tobbiek'}`);
        assert.equal(await page.locator('#start-big').isVisible(), false); for (const s of ['#faces button', '#name-big', '#line']) await fits(s);
      }
      push(current); await wait(80);
      for (const id of ['lift', 'korong', 'csik', 'kiomlott', 'szkenner', 'kabel', 'kapszula', 'mutagen']) { await pick(id); await shot(`${name}-${id}`); await fits('.pad'); await fits('.pad span'); await fits('#strip'); }
      await pick('puki'); await shot(`${name}-puki-proba`); await fits('#sor b');
      dinner(FOODS); await wait(120); await shot(`${name}-puki`);
      for (const s of ['.pad', '.pad span', '.pad svg', '#sor i', '#vissza', '#strip']) await fits(s);
      const tidy = await page.locator('.pad').evaluateAll((list) => list.every((el) => { const b = el.getBoundingClientRect(), p = el.querySelector('svg').getBoundingClientRect(), t = el.querySelector('span').getBoundingClientRect(); return p.width >= 44 && p.top >= b.top && p.bottom <= t.top + 1 && t.bottom <= b.bottom + 1; }));
      assert.ok(tidy, 'a rajz és a név egymás alatt, a gombon belül');
      host({ t: 'lobby' }); await page.waitForSelector('#card', { state: 'visible' }); await wait(200);
      for (const [id, ask] of Object.entries(BOARDS)) {
        board(...ask); await wait(120); await shot(`${name}-palya-${id}`);
        for (const s of ['#kerdes button', '#kerdes button:enabled b', '#kerdes small', '#cim', '#keszlet i']) await fits(s);
        const readable = await page.locator('#kerdes button:enabled').evaluateAll((list) => list.every((el) => {
          const button = el.getBoundingClientRect(), symbol = el.querySelector('.sym')?.getBoundingClientRect();
          const title = el.querySelector('b').getBoundingClientRect(), bottom = el.lastElementChild.getBoundingClientRect().bottom;
          return (!symbol || symbol.right <= title.left) && title.top >= button.top && bottom <= button.bottom;
        }));
        assert.ok(readable, `${id}: a jel vagy a keret ráér a szövegre`);
      }
      await pick('lift');
    });
  }
  await check('kiegészítő: két gomb, a választás figuránként megmarad, frissítés után is', async () => {
    await page.setViewportSize({ width: 390, height: 760 });
    host({ t: 'lobby' }); await page.waitForSelector('#extras button'); await wait(200);
    const slot = current.slot, on = () => page.locator('#extras button').evaluateAll((l) => l.map((b) => b.classList.contains('mine')));
    assert.deepEqual(await on(), [true, false]);
    await page.locator('#extras button').nth(1).tap(); await wait(150); assert.deepEqual(await on(), [false, true]); assert.equal(match.kieg[slot], 1); await shot('kiegeszito');
    const names = () => page.locator('#extras button').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')).join()), first = await names();
    await page.locator('#faces button').nth(slot === 1 ? 2 : 1).tap(); await wait(250); assert.notEqual(await names(), first); assert.deepEqual(await on(), [true, false]);
    await page.locator('#faces button').nth(slot).tap(); await wait(250); assert.equal(await names(), first); assert.deepEqual(await on(), [false, true], 'visszaváltva is emlékszik');
    await page.reload(); await page.tap('#go'); await page.waitForSelector('#extras button'); await wait(300); assert.deepEqual(await on(), [false, true]);
  });
  await check('régi mobilböngésző: érintés PointerEvent és replaceChildren nélkül', async () => {
    await page.addInitScript(() => { delete window.PointerEvent; delete Element.prototype.replaceChildren; });
    await page.reload(); await page.tap('#go');
    await pick('lift');
    const p = await center('.pad');
    await touch('touchStart', 1, ...p); await touch('touchEnd', 1); await wait(100);
    assert.equal(count('press'), 1); assert.equal(count('release'), 1);
    board(...BOARDS.gyors); await wait(150);
    await touch('touchStart', 1, ...await center('#kerdes button')); await touch('touchEnd', 1); await wait(100);
    assert.equal(count('decide'), 1);
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  console.log('OK: a telefon gombjai nem ragadnak be');
} finally {
  await browser.close();
  laptop?.terminate();
  server.kill();
}
