// Elfogadási próba: egy telefon és három bot valós időben, igazi böngészőben játszik két kört a pályával együtt (kb. 3 perc).
// `--vegig`: a teljes játszma a döntőig (15-25 perc). `--botok`: telefon nélkül.
// `LASSU=3`: háromszoros türelem videokártya nélküli gépen, ahol a rajzolás a szervertől is elveszi az időt.
// `MERET=960x540`: kisebb kijelző, hogy szoftveres rajzolással is közel valós időben menjen.
// Futtatás: npm run test:jatszma (előtte npm run build). Képek: KEPEK=<mappa>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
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
  page.on('console', (m) => { if (m.type() === 'error' && !/Wake Lock/.test(m.text())) errors.push(`${path}: ${m.text()}`); });
  await page.goto(`http://localhost:${PORT}${path}`);
  return page;
};
let n = 0;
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
  const watcher = await (await browser.newContext()).newPage();
  // A megfigyelőnek elég egy azonos eredetű lap. Ne töltsön be még egy teljes 3D-s játékot.
  await watcher.goto(`http://localhost:${PORT}/ui.css`);
  await watcher.evaluate((port) => {
    window.phases = {}; window.info = null; window.figures = null; window.events = 0;
    const s = new WebSocket(`ws://localhost:${port}/kijelzo`);
    s.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'match') {
      window.info = m;
      // A rövid jutalomképernyőt akkor is rögzíti, ha közben a telefon még nyomva tart egy gombot.
      if (m.screen === 'board') (window.phases[m.round] ??= new Set()).add(m.board.phase);
    } else if (m.t === 'state') { window.figures = m.figures; window.events += m.events.length; } };
  }, PORT);
  const info = () => watcher.evaluate(() => window.info);
  const until = async (screen, ms) => { await watcher.waitForFunction((s) => window.info?.screen === s, screen, { timeout: ms * slow }); return info(); };

  let phone = null;
  if (!bots) {
    phone = await open('/', { width: 390, height: 760 }, true);
    await phone.fill('#name', 'Próba');
    await phone.click('#go');
    await phone.waitForSelector('#card', { state: 'visible' });
    await phone.locator('#faces button').nth(3).click();
    await phone.waitForSelector('#faces button:nth-child(4).mine');
    await laptop.waitForTimeout(1500);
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
  const ready = async () => {
    for (let i = 1; i <= 6 && (await info()).screen === 'practice'; i++) {
      if (await phone.locator('#strip').evaluate((e) => e.classList.contains('on'))) return;
      if (i > 1) note(`a KÉSZ ${i}. próbálkozása, megszakadt: ${await phone.locator('#lost').isVisible()}`);
      await phone.waitForSelector('#lost', { state: 'hidden', timeout: 20000 * slow });
      await hold(phone, '#strip', 750 * i);
      await phone.waitForTimeout(700 * slow);
    }
  };

  const full = process.argv.includes('--vegig'), ROUNDS = full ? 13 : 2;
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
  for (let page = 0; page < 4 && m.screen === 'board' && m.board.phase === 'szabaly'; page = m.board.page) {
    assert.equal(m.board.phase, 'szabaly'); await laptop.waitForTimeout(1500); await shot(laptop, `szabaly-${page}`); if (phone) { await shot(phone, `tel-szabaly-${page}`); await answer(phone, 0); }
    await watcher.waitForFunction((p) => window.info.screen !== 'board' || window.info.board.phase !== 'szabaly' || window.info.board.page > p, page, { timeout: 20000 * slow }); m = await info();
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
      await ready();
      await until('play', 12000);
      const had = await watcher.evaluate(() => window.events);
      await play(controls, 120, async () => (await info()).screen !== 'play');
      assert.ok(await watcher.evaluate(() => window.events) > had + 3, `${m.mode}: történik valami`);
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
        assert.fail(`beragadt a pálya: ${JSON.stringify({ kor: m.round, szakasz: m.board.phase, soron: m.board.turn, eddig: [...seen], mezok: m.board.at, kerdes: phone && await phone.locator('#kerdes').innerText({ timeout: 2000 }).catch(() => null) })}`);
      }
      const part = m.board.phase;
      if (!seen.has(part)) {
        seen.add(part);
        if (round < 3) { await laptop.waitForTimeout(700); await shot(laptop, `palya${round}-${part}`); if (phone) await shot(phone, `tel-palya${round}-${part}`); }
      }
      if (phone) await answer(phone, round);
    }
    const phases = await watcher.evaluate((r) => [...(window.phases[r] ?? [])], round);
    for (const p of ['helyezes', 'dobas', 'lepes']) assert.ok(phases.includes(p), `kimaradt: ${p}`);
    note(`${round}. ${before}: testrészek ${JSON.stringify(parts(m))}, mezők ${JSON.stringify(m.board.at)}, jön: ${m.mode}`);
    if (m.finale) break;
  }
  if (full) {
    assert.ok(m.finale, 'eljut a döntőig');
    await laptop.waitForTimeout(1500); // Képernyőváltás után 0,7 mp-ig a szerver szándékosan nem lép tovább.
    await laptop.keyboard.press('Space'); await until('play', 10000); note(`döntő, életek ${JSON.stringify(m.board.lives)}`);
    for (let i = 0; i < 4; i++) { await laptop.waitForTimeout(6000); await shot(laptop, `donto-${i}`); }
    const last = await until('final', 160000);
    await laptop.waitForTimeout(1200);
    await shot(laptop, 'veg'); if (phone) await shot(phone, 'tel-veg');
    assert.deepEqual(last.result.winners, [last.result.place.indexOf(1)], 'az utolsó túlélő nyer');
    note(`győztes ${JSON.stringify(last.result.winners)}`);
    if (phone) await hold(phone, '#ready-big'); else { await laptop.waitForTimeout(1500); await laptop.keyboard.press('Space'); }
    m = await until(phone ? 'practice' : 'board', 15000); assert.ok(m.round <= 1);
    note('új játszma indult');
  }
  assert.deepEqual(errors, []);
  console.log('OK: a játszma menete rendben');
} finally {
  if (errors.length) console.log('Hibák az oldalakon:', errors);
  await browser.close();
  server.kill();
}
