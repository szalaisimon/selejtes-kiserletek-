// Mennyire szorítja ki a szoftveres rajzolás a szervert, és segít-e, ha a szerver nagyobb elsőbbséget kap? OUT=<csomag>, CHROME=<böngésző>
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
const { chromium } = createRequire(import.meta.url)('playwright');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), P = os.constants.priority;
// A mérő maga ne szoruljon ki, különben a saját akadását mérné.
try { os.setPriority(P.PRIORITY_HIGH); } catch { console.log('(a mérő elsőbbsége nem állítható)'); }
let port = 8300;
for (const [name, prio] of [['alap', null], ['emelt (above normal)', P.PRIORITY_ABOVE_NORMAL], ['magas (high)', P.PRIORITY_HIGH], ['alap, újra', null]]) {
  port++;
  const server = spawn(process.execPath, [`${process.env.OUT || 'dist'}/server.cjs`], { env: { ...process.env, PORT: String(port), NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  try { os.setPriority(server.pid, prio ?? P.PRIORITY_NORMAL); } catch (e) { console.log(`(${name}: ${e.message})`); }
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {});
  try {
    const ws = new WebSocket(`ws://localhost:${port}/kijelzo`); let last = 0, gaps = [], on = false;
    ws.onmessage = ({ data }) => { if (!on || !data.startsWith('{"t":"state"')) return; const t = performance.now(); if (last) gaps.push(t - last); last = t; };
    await new Promise((r) => { ws.onopen = r; });
    const pages = await Promise.all([0, 1].map(async () => { const p = await browser.newPage({ viewport: { width: 1366, height: 768 } }); await p.goto(`http://localhost:${port}/kijelzo`); return p; }));
    for (const p of pages) await p.waitForSelector('#msg', { state: 'hidden', timeout: 120000 });
    ws.send(JSON.stringify({ t: 'next' })); await wait(4000);
    on = true; await wait(18000); on = false;
    gaps.sort((a, b) => a - b);
    // A szerver legfeljebb 100 ms-ot pótol be, az e fölötti kiesés a játékidőből vész el.
    const lost = gaps.reduce((s, g) => s + Math.max(0, g - 100), 0);
    console.log(`${name.padEnd(22)} ${gaps.length} üzenet, medián ${gaps[gaps.length >> 1]?.toFixed(0)} ms, 99% ${gaps[Math.floor(gaps.length * 0.99)]?.toFixed(0)} ms, leghosszabb ${gaps.at(-1)?.toFixed(0)} ms, elveszett játékidő ${(lost / 180).toFixed(1)}%`);
    ws.close();
  } finally { await browser.close(); server.kill(); }
}
process.exit(0);
