// Használat: node art/portre.mjs   (Playwright kell hozzá; a public/portre/*.webp képeket írja újra)
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const { outputFiles: [js] } = await build({ entryPoints: ['art/portre.ts'], bundle: true, write: false, format: 'iife' });
const browser = await chromium.launch(), page = await browser.newPage();
await page.route('http://portre/**', async (route) => {
  const path = new URL(route.request().url()).pathname;
  return path === '/' ? route.fulfill({ contentType: 'text/html', body: '<body></body>' }) : route.fulfill({ contentType: 'model/gltf-binary', body: await readFile(`public${path}`) });
});
await page.goto('http://portre/');
await page.addScriptTag({ content: js.text });
await mkdir('public/portre', { recursive: true });
for (let i = 0; i < 6; i++) await writeFile(`public/portre/${i}.webp`, Buffer.from((await page.evaluate((n) => window.portre(n), i)).split(',')[1], 'base64'));
await browser.close();
