// Valós időben jár-e a kiadott csomag szervere ezen a gépen, böngésző nélkül és a kijelzővel együtt? OUT=<csomag>, CHROME=<böngésző>
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = 8193, url = `http://localhost:${PORT}/kijelzo`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [`${process.env.OUT || 'dist'}/server.cjs`], { env: { ...process.env, PORT: String(PORT), NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const ws = new WebSocket(url.replace('http', 'ws'));
await new Promise((r) => { ws.onopen = r; });
let screen = '', last = null, game = 0, real = 0;
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data), now = performance.now();
  if (m.t === 'match') { if (m.screen !== screen) last = null; screen = m.screen; }
  if (m.t !== 'state') return;
  // Csak az egy szakaszon belüli, folyamatos visszaszámlálás számít.
  if (last && m.left !== null && last.left !== null && m.left <= last.left && last.left - m.left < 1) { game += last.left - m.left; real += (now - last.now) / 1000; }
  last = { left: m.left, now };
};
/** Hány játékbeli mp telik el egy valódi alatt. */
const tempo = async (mp) => { last = null; game = real = 0; await wait(mp * 1000); return real > mp / 4 ? game / real : NaN; };
let browser;
try {
  // Közvetlenül az indulás után a szerver még nem fogad továbblépést.
  for (let i = 0; i < 10 && (screen === 'lobby' || !screen); i++) { await wait(1000); ws.send(JSON.stringify({ t: 'next' })); await wait(300); }
  assert.notEqual(screen, 'lobby', 'elindul a játszma');
  const alone = await tempo(25);
  console.log(`böngésző nélkül: ${(alone * 100).toFixed(0)}% tempó (${screen})`);
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  for (const [name, query] of [['könnyebb grafika', '?gyors=1'], ['teljes grafika', '']]) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(url + query);
    await page.waitForSelector('#msg', { state: 'hidden', timeout: 120000 });
    const frames = page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(), f = () => { n++; if (performance.now() - t0 > 20000) done(n / 20); else requestAnimationFrame(f); }; f(); }));
    const speed = await tempo(20);
    const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), i = g?.getExtension('WEBGL_debug_renderer_info'); return i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'nincs WebGL'; });
    console.log(`${name}: ${(speed * 100).toFixed(0)}% tempó, ${(await frames).toFixed(1)} kép/mp (${gpu})`);
    await page.close();
  }
  assert.ok(alone > 0.97, 'a szerver nem tartja a valós időt');
  console.log('OK: a szerver valós időben jár');
} finally { await browser?.close(); ws.close(); server.kill(); }
