import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { onFreePort } from '../src/server/port.ts';

/** `codes`: melyik port milyen hibát ad. A többi szabad. */
const run = async (codes: (port: number) => string | null, first = 8080) => {
  const tried: number[] = [];
  const got = await onFreePort(first, async (port) => { tried.push(port); const code = codes(port); if (code) throw Object.assign(new Error(code), { code }); return port; }).catch((e: Error) => e);
  return { got, tried };
};

describe('szabad port keresése', () => {
  it('foglalt portnál a következőn indul', async () => assert.equal((await run((p) => (p < 8082 ? 'EADDRINUSE' : null))).got, 8082));
  it('ha a Windows egy portot foglalt le, a következőn indul', async () => assert.equal((await run((p) => (p === 8080 ? 'EACCES' : null))).got, 8081));
  it('ha a Windows az egész tartományt lefoglalta, a tartalékon indul', async () => assert.equal((await run((p) => (p >= 8057 && p <= 8156 ? 'EACCES' : null))).got, 18080));
  it('ha csak más programok foglalják a portokat, nem megy a tartalékra', async () => {
    const { got, tried } = await run(() => 'EADDRINUSE');
    assert.match(String(got), /Nincs szabad port/); assert.deepEqual([tried[0], tried.at(-1), tried.length], [8080, 8089, 10]);
  });
  it('minden foglalt: véges sok próba után érthető hibával áll le', async () => {
    const { got, tried } = await run(() => 'EACCES', 60000);
    assert.match(String(got), /Nincs szabad port/); assert.ok(tried.length <= 20 && tried.every((p) => p < 65536));
  });
  it('más hibát azonnal továbbad', async () => { const { got, tried } = await run(() => 'EINVAL'); assert.match(String(got), /EINVAL/); assert.equal(tried.length, 1); });
});
