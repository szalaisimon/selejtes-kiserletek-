import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Mesh, Object3D } from 'three';
import { oltoztet } from '../src/display/kiegeszitok.ts';
import { Match } from '../src/server/match.ts';
import { KIEG_NEVEK, KIEGESZITOK, kiegSvg, type Kiegeszito } from '../src/shared/kiegeszitok.ts';

const DT = 1 / 60;
/** A valódi modell csontjai, háló nélkül. */
function skeleton(slot: number): Object3D {
  const d = readFileSync(`public/models/alany-${slot}.glb`), { nodes } = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString()) as { nodes: { name: string; children?: number[]; translation?: number[] }[] };
  const all = nodes.map((n) => { const o = new Object3D(); o.name = n.name; if (n.translation) o.position.fromArray(n.translation); return o; });
  nodes.forEach((n, i) => n.children?.forEach((c) => all[i].add(all[c])));
  return all.find((o) => o.name === 'Rig')!;
}

test('minden figurának pontosan két különböző kiegészítője van a négyféléből, képpel és névvel', () => {
  assert.equal(KIEGESZITOK.length, 6);
  for (const pair of KIEGESZITOK) { assert.equal(pair.length, 2); assert.notEqual(pair[0], pair[1]); for (const k of pair) { assert.ok(KIEG_NEVEK[k]); assert.match(kiegSvg(k), /^<svg.*<\/svg>$/); assert.doesNotMatch(kiegSvg(k), /undefined| id=/); } }
  assert.deepEqual([...new Set(KIEGESZITOK.flat())].sort(), (Object.keys(KIEG_NEVEK) as Kiegeszito[]).sort());
});
test('a darabok a valódi csontokra kerülnek, egyszerre egy látszik, és a figura közelében maradnak', () => {
  for (let slot = 0; slot < 6; slot++) {
    const model = skeleton(slot), show = oltoztet(model, slot), found: Mesh[] = [];
    model.traverse((o) => { if (o instanceof Mesh) found.push(o); });
    assert.deepEqual(found.map((m) => m.name).sort(), KIEGESZITOK[slot].map((k) => `kieg-${k}`).sort());
    const seen = () => found.filter((m) => m.visible).map((m) => m.name);
    assert.deepEqual(seen(), []); show(0); assert.deepEqual(seen(), [`kieg-${KIEGESZITOK[slot][0]}`]); show(1); assert.deepEqual(seen(), [`kieg-${KIEGESZITOK[slot][1]}`]); show(null); assert.deepEqual(seen(), []);
    model.updateMatrixWorld(true);
    for (const m of found) {
      assert.ok(m.name === 'kieg-csokor' ? m.parent!.name === 'body' : ['head', 'mantle'].includes(m.parent!.name), m.name);
      const box = m.geometry.clone().applyMatrix4(m.matrixWorld); box.computeBoundingBox(); const { min, max } = box.boundingBox!;
      assert.ok(min.x > -1.1 && max.x < 1.1 && min.y > 0.3 && max.y < 3.1 && min.z > -0.8 && max.z < 1.1, `${slot} ${m.name}: ${JSON.stringify([min, max])}`);
      assert.ok(m.geometry.getAttribute('position').count < 45000, 'gyenge gépen is olcsó');
    }
  }
});
test('a játékos kiegészítője: az első az alap, figuraváltáskor az új figura első darabja jön, hibás kérés nem számít', () => {
  const m = new Match(3); m.join(0); m.join(1); m.step(DT, [0, 1]);
  assert.equal(m.phone(0).kieg, 0); m.wear(0, 1); assert.equal(m.phone(0).kieg, 1); assert.equal(m.info().kieg[0], 1); assert.equal(m.info().kieg[1], 0);
  for (const bad of [2, -1, '1', null, undefined, NaN]) { m.wear(0, bad); assert.equal(m.info().kieg[0], 1); }
  m.move(0, 4); m.step(DT, [4, 1]); assert.equal(m.phone(4).kieg, 0); m.wear(4, 1); m.next(); assert.equal(m.info().kieg[4], 1, 'a játszma nem veszi le'); assert.equal(m.phone(4).kieg, undefined, 'csak a váróban választható');
  m.join(0); assert.equal(m.info().kieg[0], 0, 'az új ember nem a gépét örökli');
});
test('a gépek véletlenül kapnak egyet a kettőből, és ez a játszmát nem befolyásolja', () => {
  const count = [0, 0];
  for (let seed = 1; seed <= 40; seed++) { const m = new Match(seed); m.next(); for (const k of m.info().kieg) count[k]++; }
  assert.ok(count[0] > 80 && count[1] > 80, `${count}`);
  const run = (worn: unknown) => { const m = new Match(9); m.join(0); m.wear(0, worn); m.pick('korong'); m.next(); for (let i = 0; i < 600; i++) m.step(DT, [0]); return JSON.stringify(m.world.snapshot()); };
  assert.equal(run(0), run(1));
});
