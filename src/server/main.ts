import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { onFreePort } from './port.ts';
import { startServer } from './server.ts';

async function main() {
  const server = await onFreePort(Number(process.env.PORT) || 8080, (port) => startServer({ port, publicDir: join(__dirname, 'public') }));
  // Ha már fut a játék, egy váratlan hiba miatt ne álljon le.
  process.on('uncaughtException', (e) => console.error('  Varatlan hiba, a jatek megy tovabb:', e));
  const fast = process.env.GYORS === '1' || process.argv.includes('--gyors');
  const display = `http://localhost:${server.port}/kijelzo${fast ? '?gyors=1' : ''}`;
  const phones = server.links();
  console.log('\n  SELEJTES KISERLETEK\n');
  console.log(`  Laptop:   ${display}`);
  console.log(`  Telefon:  ${phones.map((l) => `${l.url} (${l.name})`).join('\n            ') || 'NINCS HALOZAT, lepj wifire a laptoppal!'}`);
  console.log('\n  Kilepes: zard be ezt az ablakot, vagy Ctrl+C\n');
  if (!process.env.NO_OPEN) openBrowser(display);
}

function openBrowser(url: string) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] as const
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]] as const;
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log('  Nyisd meg a bongeszoben a Laptop melletti cimet.'));
  child.unref();
}

main().catch((e) => { console.error('\n  Hiba:', e.message); process.exitCode = 1; });
