import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';

// Másik kimeneti mappa: OUT=/valahol node build.mjs
const out = process.env.OUT || 'dist';
const define = { __BUILD__: JSON.stringify(Date.now().toString(36)) };
await rm(out, { recursive: true, force: true });
await build({ entryPoints: ['src/server/main.ts'], outfile: `${out}/server.cjs`, bundle: true, define, platform: 'node', target: 'node20', format: 'cjs', logLevel: 'warning' });
const page = (name, target) => build({
  entryPoints: { [name]: `src/${name}/main.ts` }, outdir: `${out}/public`, bundle: true, define, minify: true, format: 'iife', target, supported: { destructuring: true }, logLevel: 'warning',
});
await page('phone', ['es2017', 'safari12', 'chrome70']); // A vendégek telefonja régi is lehet.
await page('display', ['chrome100', 'firefox100', 'safari15']);
// A kivett játékok pályái és kellékei nem kerülnek a csomagba.
const OLD = /models[\\/](?:(?:arena|menza|huto|jegtabla|targy|labor[\\/]reaktor)\.(?:glb|webp)$|(?:kellek|minijatek)(?:[\\/]|$))/;
await cp('public', `${out}/public`, { recursive: true, filter: (from) => !OLD.test(from) });
for (const set of ['latin', 'latin-ext']) {
  for (const [font, weight] of [['sofia-sans-extra-condensed', 900], ['sofia-sans', 700]]) {
    await cp(`node_modules/@fontsource/${font}/files/${font}-${set}-${weight}-normal.woff2`, `${out}/public/fonts/${font}-${set}.woff2`);
  }
}

// A képes sorsoló a minijátékok eredeti, helyi előnézeteit használja.
await cp('kepek', `${out}/public/palyak`, { recursive: true, filter: from => from === 'kepek' || /(?:jatek|donto)-[a-z]+\.jpg$/.test(from) });
