const TRIES = 10, SPARE = 10000;
const block = (from: number) => Array.from({ length: TRIES }, (_, i) => from + i).filter((p) => p < 65536);

/** Az első szabad porton indít. EACCES: a portot maga a Windows foglalta le (Hyper-V, WSL, Docker, IIS). Ilyenkor akár száz
 *  egymást követő port is foglalt lehet, ezért egy távolabbi tartalék tartomány is sorra kerül. A tűzfalszabály mindkettőt nyitja. */
export async function onFreePort<T>(first: number, start: (port: number) => Promise<T>): Promise<T> {
  const ports = block(first);
  let spare = false;
  for (const port of ports) {
    try {
      return await start(port);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== 'EADDRINUSE' && code !== 'EACCES') throw e;
      if (code === 'EACCES' && !spare) { spare = true; ports.push(...block(first + SPARE)); }
    }
  }
  throw new Error(`Nincs szabad port. Ezeket probaltam: ${ports.join(', ')}`);
}
