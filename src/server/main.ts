import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { startServer } from './server.ts';

async function main() {
  const first = Number(process.env.PORT) || 8080;
  for (let port = first; port < first + 10; port++) {
    try {
      const server = await startServer({ port, publicDir: join(__dirname, 'public') });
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
      return;
    } catch (e) {
      // EACCES: a portot maga a Windows foglalta le, például Hyper-V, WSL vagy Docker mellett.
      if (!['EADDRINUSE', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    }
  }
  throw new Error(`Nincs szabad port ${first} es ${first + 9} kozott.`);
}

function openBrowser(url: string) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] as const
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]] as const;
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log('  Nyisd meg a bongeszoben a Laptop melletti cimet.'));
  child.unref();
}

main().catch((e) => { console.error('\n  Hiba:', e.message); process.exitCode = 1; });
