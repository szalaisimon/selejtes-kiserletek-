// Végigjátszás valódi böngészőben: laptop + telefonok. Futtatás: npm run test:ui (előtte npm run build).
// Playwright kell hozzá. Képernyőképek: KEPEK=<mappa> npm run test:ui
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { FINALS } from '../src/shared/dontok.ts';
import { MODES } from '../src/shared/modes.ts';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = Number(process.env.PORT) || 8190, dist = process.env.OUT || 'dist', dir = process.env.KEPEK, errors = [], slow = Number(process.env.LASSU) || 1; // LASSU: türelem videokártya nélküli gépen
const server = spawn(process.execPath, [`${dist}/server.cjs`], { env: { ...process.env, PORT: String(PORT), NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] } : {});
const open = async (path, viewport, phone) => {
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone })).newPage();
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}${path}`);
  return page;
};
const shot = (page, name) => (dir ? page.screenshot({ path: `${dir}/${name}.png` }) : null);
const hold = async (page, selector) => {
  const r = await page.locator(selector).boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up();
};
try {
  const fast = process.env.GYORS === '1';
  const [width,height] = (process.env.MERET || '1366x768').split('x').map(Number);
  const laptop = await open(fast ? '/kijelzo?gyors=1' : '/kijelzo', { width, height }, false);
  await laptop.waitForSelector('#msg', { state: 'hidden', timeout: 60000 });
  await laptop.click('#choose');
  await laptop.waitForSelector('#filters');
  assert.ok(await laptop.locator('#final-list').isHidden());
  await laptop.locator('#list img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
  await shot(laptop, 'jatekvalaszto');
  await laptop.getByText('EGYIK SEM',{exact:true}).click();
  assert.ok(await laptop.locator('#games-close').isDisabled());
  await laptop.getByText('JOYSTICK NÉLKÜL',{exact:true}).click();
  assert.equal(await laptop.locator('#list [aria-pressed=true]').count(),MODES.filter(m=>!m.controls.stick).length);
  await laptop.click('#games-close');
  assert.deepEqual(await laptop.evaluate(()=>JSON.parse(localStorage.getItem('selejtes.options')).excluded),MODES.filter(m=>m.controls.stick).map(m=>m.id));
  await laptop.waitForFunction(n => document.getElementById('choose').textContent.includes(n+'/'), MODES.filter(m=>!m.controls.stick).length);
  await laptop.click('#settings-open');
  await laptop.click('#options-games');
  assert.equal(await laptop.locator('#list [aria-pressed=false]').count(),MODES.filter(m=>m.controls.stick).length);
  await laptop.click('#edit-games');
  await laptop.keyboard.press('h');
  await laptop.locator('#effects').click();
  assert.equal(await laptop.evaluate(() => localStorage.getItem('effektek')), '0');
  assert.match(await laptop.locator('#music').innerText(), /50%/);
  for (let i = 0; i < 3; i++) await laptop.keyboard.press('h');
  assert.equal(await laptop.evaluate(() => localStorage.getItem('effektek')), '50');
  const graphics = laptop.locator('#graphics');
  // A prémium az alap, gyors indításnál a klasszikus, és akkor a képei le sem töltődnek.
  if (!fast) { await laptop.waitForSelector('#graphics[aria-pressed=true]'); await graphics.click(); }
  await laptop.waitForSelector('#graphics[aria-pressed=false]');
  if (fast) assert.equal(await laptop.evaluate(() => performance.getEntriesByName(location.origin + '/premium/szkenner.png').length), 0);
  await graphics.click();
  await laptop.waitForSelector('#graphics[aria-pressed=true]');
  assert.equal(await laptop.evaluate(() => localStorage.getItem('selejtes.graphics')), 'premium');
  await graphics.click();
  await laptop.waitForSelector('#graphics[aria-pressed=false]');
  await graphics.click();
  await laptop.waitForSelector('#graphics[aria-pressed=true]');
  if (fast) {
    await graphics.click();
    await laptop.waitForSelector('#graphics[aria-pressed=false]');
  }
  const phones = [];
  for (const [name, w, h] of [['Őrsi', 390, 760], ['', 760, 360]]) {
    const p = await open('/', { width: w, height: h }, true);
    await p.fill('#name', name);
    await p.click('#go');
    await p.waitForSelector('#card', { state: 'visible' });
    phones.push(p);
  }
  await laptop.click('#pick');
  const finals = laptop.locator('#final-list button');
  assert.deepEqual(await finals.allTextContents(), ['A NAGY CSATA', ...Object.values(FINALS)]);
  await laptop.locator('#final-list img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
  assert.ok(await finals.evaluateAll(bs => bs.every(b => b.getBoundingClientRect().bottom <= innerHeight)));
  await shot(laptop, 'proba');
  // Játékot betű nem indít, ezért a listán sincs betű. A választót nem kell görgetni.
  assert.equal(await laptop.locator('#list button').count(), MODES.length);
  assert.equal(await laptop.locator('#list kbd:visible').count(), 0);
  assert.ok(await laptop.locator('#list button').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
  })));
  await finals.last().click();
  await laptop.waitForFunction(() => document.querySelector('#note b').textContent === 'BILLENŐ TÁLCA');
  assert.match(await laptop.locator('#training').innerText(), /3 életet/);
  await phones[0].waitForSelector('#stick');
  await shot(laptop, 'talca-proba');
  await laptop.keyboard.press('Escape');
  await laptop.waitForSelector('#pick');
  await phones[0].waitForSelector('#card');
  // Karakterválasztás
  await phones[0].locator('#faces button').nth(5).click();
  await phones[0].waitForSelector('#faces button:nth-child(6).mine');
  assert.equal(await phones[1].locator('#faces button').nth(5).isDisabled(), true, 'a választott alany a másiknak foglalt');
  await laptop.waitForTimeout(1200);
  await shot(laptop, 'varo'); await shot(phones[0], 'tel-varo');

  /** Minden betű és szám, ami nem hang-, beállítás- vagy teljesítménygomb. Egyik sem indíthat játékot. */
  const letters = async (where) => {
    const seen = () => laptop.evaluate(() => [document.body.dataset.phase, document.body.dataset.mode, document.getElementById('verb').textContent].join());
    const before = await seen();
    for (const key of '1234567890qwertyuiopasdgjklxcvn') await laptop.keyboard.press(key);
    await laptop.waitForTimeout(300);
    assert.equal(await seen(), before, `betű: ${where}`);
  };
  await letters('váró');
  /** Játékot csak a Próba menü indít. */
  const start = async (i) => {
    if (await laptop.evaluate(() => document.body.dataset.phase !== 'lobby')) await laptop.keyboard.press('Escape');
    await laptop.waitForSelector('#pick', { state: 'visible' });
    await laptop.click('#pick');
    await laptop.locator('#list button').nth(i).click();
  };

  // Minden játéknál a megfelelő gombok jelennek meg, mindkét telefonon.
  const expected = MODES.map((m) => [m.controls.stick, m.controls.buttons.map((b) => b.label).join(''), m.verb]);
  for (const [i, [stick, label, verb]] of expected.entries()) {
    await start(i);
    // A Röntgen gombjainak felirata körönként más.
    if (MODES[i].id === 'rontgen') { for (const p of phones) await p.waitForFunction(() => [...document.querySelectorAll('#buttons.negy .pad')].filter((b) => b.textContent.length > 2).length === 4); await shot(laptop, 'rontgen-proba'); await shot(phones[0], 'tel-rontgen'); continue; }
    // A Pukivacsora étlapja vacsoránként más: öt étel kell, mindkét telefonon ugyanaz.
    if (MODES[i].id === 'puki') { const lap = []; for (const p of phones) { await p.waitForFunction(() => { const b = [...document.querySelectorAll('#buttons .pad')]; return b.length === 5 && b.every((x) => x.textContent.length > 2); }); lap.push(await p.locator('#buttons').textContent()); } assert.equal(lap[0], lap[1]); continue; }
    for (const p of phones) {
      await p.waitForFunction(([s, l]) => !document.getElementById('game').hidden && document.getElementById('stick').hidden === !s
        && document.getElementById('buttons').textContent === l && !!document.getElementById('buttons').hidden === !l, [stick, label], { timeout: 3000 * slow }).catch(async (e) => {
        const seen = await p.evaluate(() => ({ szakadt: !document.getElementById('lost').hidden, gombok: document.getElementById('buttons').textContent, sav: document.getElementById('strip').textContent, kartya: !document.getElementById('card').hidden }));
        const board = await laptop.evaluate(() => ({ uzenet: document.getElementById('msg').hidden ? null : document.getElementById('msg').textContent, jatek: document.getElementById('verb').textContent, proba: !document.getElementById('practice').hidden }));
        throw new Error(`${i + 1}. játék (${MODES[i].id}), ${phones.indexOf(p) + 1}. telefon: ${JSON.stringify({ seen, board })}`, { cause: e });
      });
    }
    if (MODES[i].controls.gesture) for (const p of phones) {
      await p.waitForSelector('#pads.'+MODES[i].controls.gesture+' #reading', { state: 'visible' });
    }
    await laptop.waitForFunction(v => document.getElementById('verb').textContent === v, verb);
    await laptop.waitForSelector('#practice', { state: 'visible' });
    assert.equal(await laptop.locator('#verb').textContent(), verb, `${i + 1}. játék táblája`);
    await shot(laptop, `jatek-${i + 1}-proba`); await shot(phones[0], `tel-${i + 1}`);
  }
  // KÉSZ mindkét telefonon -> 3-2-1 -> játék, óra és cédulák.
  await start(0);
  await laptop.waitForSelector('#practice', { state: 'visible' });
  await letters('próba');
  await hold(phones[0], '#strip');
  await phones[0].waitForFunction(() => document.getElementById('strip').classList.contains('on'));
  assert.ok(await laptop.locator('#practice').isVisible(), 'amíg a másik nem kész, nem indul');
  await hold(phones[1], '#strip');
  await laptop.waitForSelector('#count', { state: 'visible', timeout: 8000 * slow });
  await laptop.waitForSelector('#hud', { state: 'visible', timeout: 6000 * slow });
  await laptop.waitForTimeout(1500);
  assert.equal(await laptop.locator('.score:visible').count(), 4, 'két ember mellé két bot jár');
  assert.equal(await laptop.locator('#clock').isVisible(), !MODES[0].hideClock, 'óra csak ott, ahol számít');
  await shot(laptop, 'jatek');
  await letters('játék');
  await laptop.keyboard.press('Escape');
  await phones[0].waitForSelector('#card', { state: 'visible' });

  // Sorsolás próba után, szűkített listával. A dob csökkentett mozgásnál is folyamatosan csúszik, betű nem viszi el a játszmát.
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await laptop.emulateMedia({ reducedMotion });
    for (let i = 0; i < 12 && !(await laptop.locator('.sorsolo .szalag').isVisible()); i++) { await laptop.keyboard.press('Space'); await laptop.waitForTimeout(800); }
    await laptop.waitForSelector('.sorsolo .szalag', { state: 'visible' });
    const at = new Set(), names = await laptop.locator('.sorsolo .szalag b').allTextContents();
    assert.ok(new Set(names).size > 1, 'a dobon többféle játék pörög');
    for (const end = Date.now() + 20000 * slow; Date.now() < end && !(await laptop.locator('.sorsolo.megvan').count()); await laptop.waitForTimeout(60)) {
      at.add(await laptop.evaluate(() => { const e = document.querySelector('.sorsolo .szalag'); return Math.round(new DOMMatrix(getComputedStyle(e).transform).m41 / e.getBoundingClientRect().width * 100) / 100; }));
      if (at.size === 4) await letters('sorsolás');
    }
    assert.ok(at.size >= 5, `${reducedMotion}: a dob forog, helyzetek: ${[...at]}`);
    assert.ok([...at].filter((x) => !Number.isInteger(x)).length > at.size / 2, `${reducedMotion}: folyamatosan csúszik, nem lépked: ${[...at]}`);
    assert.deepEqual([...at], [...at].sort((a, b) => b - a), `${reducedMotion}: sosem ugrik vissza`);
    assert.ok(await laptop.evaluate(() => document.querySelector('.sorsolo .forras').getBoundingClientRect().top >= 0 && document.querySelector('.sorsolo .dob').getBoundingClientRect().bottom <= innerHeight), 'a sorsoló kifér a képre');
    const off = await laptop.evaluate(() => { const mid = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.x + r.width / 2; }; return Math.abs(mid('.sorsolo .nyertes') - mid('.sorsolo .dob')) / innerWidth; });
    assert.ok(off < 0.02, `${reducedMotion}: a nyertes a mutató alatt áll meg, eltérés: ${off}`);
    const winner = await laptop.locator('.sorsolo .nyertes b').textContent();
    assert.equal(await laptop.locator('.sorsolo h2').textContent(), winner);
    await shot(laptop, `sorsolas-${reducedMotion}`);
    await laptop.waitForSelector('#practice', { state: 'visible', timeout: 10000 * slow });
    assert.equal((await laptop.locator('#note b').textContent()).trim(), winner, 'a kisorsolt játék indul');
    // Futó játszmából egyetlen Esc nem lép ki, a 2 mp-en belüli második igen. A felirat magától eltűnik.
    await laptop.keyboard.press('Escape');
    assert.equal(await laptop.locator('#kilepes').innerText(), 'Még egy Esc: vége a játszmának');
    await shot(laptop, 'esc');
    await laptop.waitForSelector('#kilepes', { state: 'hidden', timeout: 4000 * slow });
    await laptop.waitForTimeout(300);
    assert.ok(await laptop.locator('#practice').isVisible(), 'egy Esc után tovább megy');
    await laptop.keyboard.press('Escape'); await laptop.waitForTimeout(2400);
    await laptop.keyboard.press('Escape'); await laptop.waitForTimeout(300);
    assert.ok(await laptop.locator('#practice').isVisible(), 'két távoli Esc sem lép ki');
    await laptop.keyboard.press('Escape');
    await phones[0].waitForSelector('#card', { state: 'visible' });
    await laptop.waitForTimeout(800);
  }
  assert.deepEqual(errors, []);
  console.log('OK: karakterválasztás, minden játék kiosztása, KÉSZ, visszaszámlálás, óra, pontok, sorsolás, betűre semmi sem indul');
} finally {
  await browser.close();
  server.kill();
}
