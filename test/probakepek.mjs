/** Célzott képkockák valódi játékállapotokból, teljes játszma nélkül. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServer } from '../src/server/server.ts';
import { World } from '../src/server/world.ts';
import { DEFAULT_OPTIONS } from '../src/shared/protocol.ts';

const dir = process.env.KEPEK || 'probakepek';
const filter = process.argv.slice(2);
await mkdir(dir, { recursive: true });
const server = await startServer({ port: 0, publicDir: (process.env.OUT || 'dist') + '/public' });
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text());
    console.error(m.text().slice(0, 200));
  }
});
let send;
await page.routeWebSocket(/kijelzo/, (socket) => {
  send = (m) => socket.send(JSON.stringify(m));
});
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
async function snap(key) {
  await frame();
  await page.screenshot({ path: dir + '/' + key + '.jpg', quality: 90 });
  console.log(key);
}
try {
  await page.goto('http://127.0.0.1:' + server.port + '/kijelzo');
  await page.waitForSelector('#msg', { state: 'hidden', timeout: 60000 }).catch(async (e) => {
    console.error(await page.locator('#msg').textContent());
    throw e;
  });
  assert.ok(send, 'Hiányzik a kijelző kapcsolata');
  const match = {
    t: 'match',
    round: 1,
    rounds: -1,
    ready: [],
    vip: null,
    kieg: [0, 0, 0, 0, 0, 0],
    result: null,
    finale: false,
    board: null,
    options: DEFAULT_OPTIONS,
  };
  send({ ...match, screen: 'lobby', mode: 'beka' });
  await page.waitForSelector('#choose');
  await snap('varo');
  await page.click('#choose');
  await page.waitForTimeout(550);
  await snap('valaszto');
  await page.click('#edit-games');
  await page.click('#pick');
  await page.locator('#final-list img').evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
  await snap('proba');
  await page.click('#games-close');
  const shots = {
    beka: [
      ['swap', 0.23],
      ['reveal', 0.8],
      ['reveal', 1.55],
    ],
    kerek: [
      ['active', 10.7],
      ['reveal', 1.1],
    ],
    karate: [
      ['active', 0.7],
      ['reveal', 0.49],
      ['reveal', 1.27],
    ],
    csirke: [
      ['active', 3],
      ['reveal', 1.72],
      ['reveal', 3.75],
    ],
    mosoda: [
      ['active', 0.55],
      ['active', 7.94],
      ['reveal', 1.1],
    ],
    vagas: [
      ['active', 0.4],
      ['reveal', 0.18],
      ['reveal', 4.7],
      ['active', 1, 1],
      ['reveal', 4.45, 4],
    ],
    puki: [
      ['etlap', 0.6],
      ['etlap', 3.3],
      ['puki', 2.0, 4],
      ['tipp', 3.1, 4],
      ['leleplezes', 1.7, 4],
      ['leleplezes', 1.8, 1],
      ['meghajlas', 1.2, 4],
    ],
  };
  for (const [id, list] of Object.entries(shots)) {
    if (filter.length && !filter.includes(id)) continue;
    const w = new World(131);
    w.setMode(id);
    send({ ...match, screen: 'play', mode: id });
    for (const [phase, t, round = 0] of list) {
      let s;
      for (let j = 0; j < 5340; j++) {
        s = w.extra();
        if (s.phase === phase && s.round === round && s.t >= t) break;
        w.step(1 / 60);
      }
      assert.equal(s.phase, phase);
      assert.equal(s.round, round);
      assert.ok(s.t >= t);
      send({
        t: 'state',
        figures: w.snapshot(),
        events: [],
        fx: [],
        extra: s,
        items: [],
        count: null,
        tension: null,
        sweeper: null,
        elements: [],
        ice: '',
        left: 41,
      });
      await page.waitForTimeout(330);
      await snap([id, round, phase, t].join('-'));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
