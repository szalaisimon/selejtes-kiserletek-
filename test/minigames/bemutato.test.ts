import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bemutato, VISSZA } from '../../src/minigames/donto/bemutato.ts';

const dt = 1 / 60;
test('bemelegítés: a leckék sorban, egyenként jönnek, aztán 3-2-1, RAJT', () => {
  const b = new Bemutato([{ id: 'a', cim: 'A', mit: 'a', mp: 2 }, { id: 'b', cim: 'B', mit: 'b', mp: 3 }]);
  const uj: string[] = [], szam: (number | null)[] = [];
  let t = 0, vege = 0;
  while (t < 12) {
    const l = b.lep(dt);
    t += dt;
    if (l.uj) uj.push(`${l.uj.id}@${Math.round(t)}`);
    if (l.vege) { vege++; assert.ok(Math.abs(t - 5 - VISSZA) < 0.1, `${t}`); assert.equal(b.fut, false); }
    if (szam.at(-1) !== b.count) szam.push(b.count);
    if (!vege) assert.ok(b.allapot()!.db === 2 && b.fut);
  }
  assert.deepEqual(uj, ['a@0', 'b@2']);
  assert.equal(vege, 1);
  assert.deepEqual(szam, [null, 3, 2, 1, 0, null]);
  assert.equal(b.allapot(), undefined);
});
test('bemelegítés: átugorva azonnal éles, és nem jelez kezdést', () => {
  const b = new Bemutato([{ id: 'a', cim: 'A', mit: 'a', mp: 2 }]);
  b.atugor();
  assert.deepEqual([b.fut, b.count, b.allapot(), b.lep(dt).vege], [false, null, undefined, false]);
});
