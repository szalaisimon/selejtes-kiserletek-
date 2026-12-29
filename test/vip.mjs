// A VIP több telefonnal, valódi böngészőben: ki indíthat, mit látnak a többiek, figuraváltás, kiesés, öröklés, végeredmény.
// Futtatás: npm run test:vip (előtte npm run build). Playwright kell hozzá. Képernyőképek: KEPEK=<mappa>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { GOAL } from '../src/shared/palya.ts';
const { chromium } = createRequire(import.meta.url)('playwright');

// A forrásból indított szerver ugyanazt a verziót mondja, mint a lefordított oldalak, különben frissítést kérne.
globalThis.__BUILD__ = /BUILD = .*"([a-z0-9]+)" : "dev"/.exec(readFileSync(`${process.env.OUT || 'dist'}/server.cjs`, 'utf8'))[1];
const { startServer } = await import('../src/server/server.ts');
const dir = process.env.KEPEK, errors = [];
const server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public`, botAfterMs: 1500, releaseAfterMs: 5000 }), { match } = server;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const open = async (path, viewport, phone) => {
  const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone }), page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => { if (!/Wake Lock/.test(e.message)) errors.push(`${path}: ${e.message}`); });
  await page.goto(`http://localhost:${server.port}${path}`);
  return page;
};
const shot = (page, name) => (dir ? page.screenshot({ path: `${dir}/${name}.png` }) : null);
const join = async (page, name) => { if (name) await page.fill('#name', name); await page.tap('#go'); await page.waitForSelector('#card', { state: 'visible' }); };
const hold = async (page, selector) => {
  const r = await page.locator(selector).boundingBox(), cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const button = (page) => page.locator('#start-big').isVisible();
const says = (page, what) => page.waitForFunction((t) => document.getElementById('line').textContent.includes(t), what);
const until = async (test, what, ms = 20000) => { for (const end = Date.now() + ms; !test(); await new Promise((r) => setTimeout(r, 40))) assert.ok(Date.now() < end, what); };
try {
  const laptop = await open('/kijelzo?gyors=1', { width: 1366, height: 768 }, false);
  await laptop.waitForSelector('#msg', { state: 'hidden', timeout: 90000 });
  const phones = [];
  for (const name of ['Anna', 'Béla', 'Cili', 'Dezső']) { const p = await open('/', { width: 390, height: 760 }, true); await join(p, name); phones.push(p); }
  const [anna, bela, cili, dezso] = phones;
  // Csak az első telefonon van indítógomb, a többi a VIP nevét látja, KÉSZ gomb nincs.
  await anna.waitForSelector('#start-big'); assert.match(await anna.locator('#start-big').innerText(), /INDÍTÁS/); assert.equal(await anna.locator('#vip').isVisible(), true);
  for (const p of [bela, cili, dezso]) { await says(p, 'Anna a VIP, ő indítja'); assert.equal(await button(p), false); assert.equal(await p.locator('#faces button').count(), 6); }
  await laptop.waitForFunction(() => /4 csatlakozott.*Anna indít/.test(document.getElementById('line').textContent));
  assert.equal(await laptop.locator('.tag.vip').innerText(), 'ANNA');
  await laptop.waitForTimeout(1500);
  await shot(laptop, 'vip-varo'); await shot(anna, 'vip-tel-vip'); await shot(bela, 'vip-tel-tobbiek');
  assert.equal(match.screen, 'lobby', 'magától nem indul');
  // Figuraváltás: a VIP vele megy.
  await anna.locator('#faces button').nth(5).tap(); await anna.waitForSelector('#faces button:nth-child(6).mine');
  await until(() => match.vip === 5, 'a VIP átült'); assert.equal(await button(anna), true);
  // Nyitott játékválasztó: a VIP gombja addig eltűnik.
  await laptop.click('#choose'); await says(anna, 'játékot választanak'); assert.equal(await button(anna), false);
  await laptop.click('#edit-games'); await anna.waitForSelector('#start-big');
  // Rövid kiesés: frissítés után is ő a VIP.
  await anna.goto('about:blank'); await says(bela, 'megszakadt'); await shot(laptop, 'vip-kiesett');
  await anna.goto(`http://localhost:${server.port}/`); await join(anna, ''); await anna.waitForSelector('#start-big');
  // Indítás a VIP telefonjáról.
  await hold(anna, '#start-big'); await until(() => match.screen === 'board', 'elindul'); await bela.waitForSelector('#kerdes button');
  // Végeredmény: itt is csak a VIP indít újat.
  match.board.at.fill(GOAL - 1);
  const finish = () => { match.flow.finish(); match.finish(); };
  await until(() => { match.next(); return match.screen === 'practice'; }, 'próba');
  finish(); match.next();
  await until(() => { if (match.screen === 'board') for (let i = 0; i < 6; i++) { const ask = match.board.asked(i); if (ask) match.decide(i, ask, 0); } match.next(); return match.finale; }, 'döntő', 60000);
  finish(); assert.equal(match.screen, 'final');
  await anna.waitForSelector('#start-big'); assert.match(await anna.locator('#start-big').innerText(), /MÉG EGYET/); await says(cili, 'Anna a VIP'); assert.equal(await button(cili), false);
  await laptop.waitForTimeout(1200); await shot(laptop, 'vip-veg'); await shot(anna, 'vip-tel-veg'); await shot(cili, 'vip-tel-veg-tobbiek');
  // Végleg elmegy: a második legrégebbi örökli, és ő tud indítani.
  await anna.context().close(); await until(() => match.vip === 1, 'Béla örökli'); await bela.waitForSelector('#start-big');
  assert.equal(match.screen, 'final'); await hold(bela, '#start-big'); await until(() => match.screen === 'board', 'új játszma');
  assert.deepEqual(errors, []);
  console.log('OK: csak a VIP indít, figuraváltás és kiesés után is ő marad, távozása után öröklik');
} finally {
  await browser.close();
  await server.close();
}
