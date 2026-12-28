// Elfogadási próba: egy telefon és három bot valós időben, igazi böngészőben játszik két kört a pályával együtt (kb. 3 perc).
// `--vegig`: a teljes játszma a döntőig (15-25 perc). `--botok`: telefon nélkül.
// `LASSU=3`: háromszoros türelem videokártya nélküli gépen, ahol a rajzolás a szervertől is elveszi az időt.
// `MERET=960x540`: kisebb kijelző, hogy szoftveres rajzolással is közel valós időben menjen.
// Futtatás: npm run test:jatszma (előtte npm run build). Képek: KEPEK=<mappa>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import { WebSocket } from 'ws';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = Number(process.env.PORT) || 8191, dist = process.env.OUT || 'dist', dir = process.env.KEPEK, bots = process.argv.includes('--botok');
const slow = Number(process.env.LASSU) || 1, [width, height] = (process.env.MERET || '1366x768').split('x').map(Number);
const errors = [], log = [], started = Date.now();
const note = (s) => { log.push(s); console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)} mp  ${s}`); };
const server = spawn(process.execPath, [`${dist}/server.cjs`], { env: { ...process.env, PORT: String(PORT), NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] } : {});
const open = async (path, viewport, phone) => {
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone })).newPage();
  // Képernyő nélküli böngészőben nincs mit ébren tartani, ez nem a játék hibája.
  page.on('pageerror', (e) => { if (!/Wake Lock/.test(e.message)) errors.push(`${path}: ${e.message}`); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Wake Lock/.test(m.text())) errors.push(`${path}: ${m.text()} ${m.location().url}`); });
  // A régi mentés beolvasása és az új, rövid pálya végigjátszása.
  if (!phone && process.env.ROVID === '1') await page.addInitScript(() => localStorage.setItem('selejtes.options',JSON.stringify({short:true,bots:null,skill:1})));
  await page.goto(`http://localhost:${PORT}${path}`);
  return page;
};
// Az igazi játékos nem a laptop processzorán osztozik a rajzolással: a teszt se szoruljon ki.
if (process.platform === 'win32') os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL);
let n = 0, stop = () => {};
const shot = (page, name) => (dir ? page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name}.png`, timeout: 30000 * slow }) : null);
const hold = async (page, selector, ms = 750) => {
  const r = await page.locator(selector).boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
};
try {
  const fast = process.env.GYORS === '1';
  const laptop = await open(fast ? '/kijelzo?gyors=1' : '/kijelzo', { width, height }, false);
  // Amit a szerver a kijelzőnek mond, azt vetjük össze azzal, ami látszik.
  await laptop.waitForSelector('#msg', { state: 'hidden', timeout: 90000 });
  // A megfigyelő a böngészőn kívül fut, hogy a rajzolás ne tarthassa fel. Mint az igazi kijelző, megszakadás után újracsatlakozik.
  const phases = {};
  let seenInfo = null, events = 0, done = false;
  const watch = () => {
    const s = new WebSocket(`ws://localhost:${PORT}/kijelzo`);
    s.on('message', (raw) => {
      const m = JSON.parse(raw);
      // A rövid jutalomképernyőt akkor is rögzíti, ha közben a telefon még nyomva tart egy gombot.
      if (m.t === 'match') { seenInfo = m; if (m.screen === 'board') (phases[m.round] ??= new Set()).add(m.board.phase); }
      else if (m.t === 'state') events += m.events.length;
    });
    s.on('error', () => {});
    s.on('close', () => { if (!done) { note('a megfigyelő kapcsolata megszakadt, újracsatlakozik'); setTimeout(watch, 500); } });
  };
  stop = () => { done = true; };
  watch();
  const info = async () => seenInfo;
  const waitFor = async (what, test, ms) => {
    for (const end = Date.now() + ms * slow; !(seenInfo && test(seenInfo)); await laptop.waitForTimeout(50)) assert.ok(Date.now() < end, `${what}: ${ms * slow} ms alatt sem, most: ${seenInfo?.screen} ${seenInfo?.mode} ${seenInfo?.board?.phase ?? ''}`);
    return seenInfo;
  };
  const until = (screen, ms) => waitFor(`eljut ide: ${screen}`, (m) => m.screen === screen, ms);
  /** Friss kapcsolaton kérdezi meg a szervert: tényleg áll-e, vagy csak a megfigyelő maradt le. */
  const truth = () => new Promise((r) => { const s = new WebSocket(`ws://localhost:${PORT}/kijelzo`); s.on('error', () => r('nem felel')); s.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'match') { r(`${m.screen} ${m.round}. kör ${m.board?.phase} ${m.board?.turn}`); s.close(); } }); setTimeout(() => r('10 mp alatt nem felel'), 10000); });

  let phone = null;
  if (!bots) {
    phone = await open('/', { width: 390, height: 760 }, true);
    await phone.fill('#name', 'Próba');
    await phone.click('#go');
    await phone.waitForSelector('#card', { state: 'visible' });
    await phone.locator('#faces button').nth(3).click();
    await phone.waitForSelector('#faces button:nth-child(4).mine');
    await laptop.waitForTimeout(1500 * slow);
    await shot(laptop, 'varo'); await shot(phone, 'tel-varo');
    await hold(phone, '#ready-big');
  } else await laptop.keyboard.press('Space');
  note('elindult');

  /** Úgy játszik, mint egy gyakorlatlan ember: körbe-körbe húzza az ujját, és időnként gombot nyom. */
  const cdp = phone && await phone.context().newCDPSession(phone);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const play = async (controls, seconds, stop) => {
    const box = async (s) => { const r = await phone.locator(s).first().boundingBox(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const stick = controls.stick ? await box('#stick') : null, button = controls.buttons.length ? await box('.pad') : null;
    const end = Date.now() + seconds * 1000;
    let t = Math.random() * 6, live = [];
    if (stick) { live = [{ ...stick, id: 1 }]; await touch('touchStart', live); }
    while (Date.now() < end && !(await stop())) {
      t += 0.35;
      if (stick) { live = [{ x: stick.x + Math.cos(t) * 55, y: stick.y + Math.sin(t * 0.7) * 55, id: 1 }]; await touch('touchMove', live); }
      if (button && Math.random() < 0.4) {
        const held = controls.buttons[0].action === 'hold' ? 1500 + Math.random() * 1500 : 60;
        await touch('touchStart', [...live, { ...button, id: 2 }]);
        await phone.waitForTimeout(held);
        await touch('touchEnd', live);
      }
      await phone.waitForTimeout(120);
    }
    if (live.length) await touch('touchEnd', []);
  };

  /** Mint egy ember: ha a KÉSZ elsőre nem sikerült (túl rövid tartás, megszakadt kapcsolat), újra megnyomja. A naplóból látszik, ha ez kellett. */
  const ready = async (selector, from) => {
    for (let i = 1; i <= 6 && (await info()).screen === from; i++) {
      if (await phone.locator(selector).evaluate((e) => e.classList.contains('on') || /MÉGSEM/.test(e.textContent))) return;
      if (i > 1) note(`a KÉSZ ${i}. próbálkozása (${from}), megszakadt: ${await phone.locator('#lost').isVisible()}`);
      await phone.waitForSelector('#lost', { state: 'hidden', timeout: 20000 * slow });
      await hold(phone, selector, 750 * i);
      await phone.waitForTimeout(700 * slow);
    }
  };

  const full = process.argv.includes('--vegig'), ROUNDS = full ? 16 : 2;
  /** Ha a telefon a pályán kérdez, megnyom egy gombot. */
  const answer = async (page, nth) => {
    const buttons = page.locator('#kerdes button:enabled'), n = await page.evaluate(() => (document.getElementById('tabla').hidden ? 0 : document.querySelectorAll('#kerdes button:enabled').length));
    if (!n) return;
    await page.waitForTimeout(400);
    await buttons.nth(nth % n).tap({ timeout: 800 }).catch(() => {}); // Közben lejárhatott a kérdés.
  };
  const parts = (m) => m.board.parts.slice(0, 6).map((p) => p.length);
  let m, before = '';
  m = await until('board', 8000);
  if(process.env.ROVID==='1') assert.equal(m.options.length,'rovid');
  for (let page = 0; page < 4 && m.screen === 'board' && m.board.phase === 'szabaly'; page = m.board.page) {
    assert.equal(m.board.phase, 'szabaly'); await laptop.waitForTimeout(1500); await shot(laptop, `szabaly-${page}`); if (phone) { await shot(phone, `tel-szabaly-${page}`); await answer(phone, 0); }
    m = await waitFor('továbblép a szabály', (x) => x.screen !== 'board' || x.board.phase !== 'szabaly' || x.board.page > page, 20000);
  }
  for (let round = 1; round <= ROUNDS; round++) {
    m = await until('practice', 15000);
    assert.equal(m.round, round); assert.notEqual(m.mode, before);
    before = m.mode;
    await laptop.waitForSelector('#practice', { state: 'visible' });
    await laptop.waitForTimeout(1200);
    if (round < 3) await shot(laptop, `${m.mode}-proba`);
    if (phone) {
      const controls = JSON.parse(await phone.evaluate(() => JSON.stringify({ stick: !document.getElementById('stick').hidden, buttons: [...document.querySelectorAll('.pad')].map((p) => ({ action: p.dataset.action })) })));
      await play(controls, 2, async () => (await info()).screen !== 'practice');
      await ready('#strip', 'practice');
      await until('play', 12000);
      const had = events;
      await play(controls, 120, async () => (await info()).screen !== 'play');
      assert.ok(events > had + 3, `${m.mode}: történik valami`);
    } else await until('play', 15000);
    m = await until('board', 125000);
    // A pálya: a telefon minden kérdésre felel, és közben szakaszonként egy kép készül.
    const seen = new Set();
    // Akkor ragadt be, ha egy szakasz nem halad. A teljes kör hossza a játékosok számától és a gép sebességétől is függ.
    for (let step = '', since = Date.now(); (m = await info()).screen === 'board'; await laptop.waitForTimeout(120)) {
      const now = `${m.board.phase} ${m.board.turn}`;
      if (now !== step) { step = now; since = Date.now(); }
      if (Date.now() - since > 25000 * slow) {
        await shot(laptop, 'beragadt'); if (phone) await shot(phone, 'tel-beragadt');
        assert.fail(`beragadt a pálya: ${JSON.stringify({ kor: m.round, szakasz: m.board.phase, soron: m.board.turn, eddig: [...seen], mezok: m.board.at, szerver: await truth(), kerdes: phone && await phone.locator('#kerdes').innerText({ timeout: 2000 }).catch(() => null) })}`);
      }
      const part = m.board.phase;
      if (!seen.has(part)) {
        seen.add(part);
        if (round < 3) { await laptop.waitForTimeout(700); await shot(laptop, `palya${round}-${part}`); if (phone) await shot(phone, `tel-palya${round}-${part}`); }
      }
      if (phone) await answer(phone, round);
    }
    for (const p of ['helyezes', 'dobas', 'lepes']) assert.ok(phases[round]?.has(p), `kimaradt: ${p}`);
    note(`${round}. ${before}: testrészek ${JSON.stringify(parts(m))}, mezők ${JSON.stringify(m.board.at)}, jön: ${m.mode}`);
    if (m.finale) break;
  }
  if (full) {
    assert.ok(m.finale, 'eljut a döntőig');
    assert.ok(m.board.finalDraw&&m.board.offer.includes(m.board.chosen));
    note('Döntőpálya · '+m.board.chosen);
    await laptop.waitForTimeout(1500); // Képernyőváltás után 0,7 mp-ig a szerver szándékosan nem lép tovább.
    await laptop.keyboard.press('Space'); await until('play', 10000); note(`döntő, életek ${JSON.stringify(m.board.lives)}`);
    for (let i = 0; i < 4; i++) { await laptop.waitForTimeout(6000); await shot(laptop, `donto-${i}`); }
    const last = await until('final', 160000);
    await laptop.waitForTimeout(1200);
    await shot(laptop, 'veg'); if (phone) await shot(phone, 'tel-veg');
    assert.deepEqual(last.result.winners, [last.result.place.indexOf(1)], 'az utolsó túlélő nyer');
    note(`győztes ${JSON.stringify(last.result.winners)}`);
    if (phone) await ready('#ready-big', 'final'); else { await laptop.waitForTimeout(1500); await laptop.keyboard.press('Space'); }
    m = await until(phone ? 'practice' : 'board', 15000); assert.ok(m.round <= 1);
    note('új játszma indult');
  }
  assert.deepEqual(errors, []);
  console.log('OK: a játszma menete rendben');
} finally {
  if (errors.length) console.log('Hibák az oldalakon:', errors);
  stop();
  await browser.close();
  server.kill();
}
