import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { FACES, FRAMES, HALF, throwDie, type Throw } from '../src/display/kocka.ts';
import { Rng } from '../src/game/rng.ts';

const TRAY = { x: 5, y: -2, z: 9, hw: 11, hd: 5 };
const last = ({ frames }: Throw) => frames.slice((FRAMES - 1) * 7);
/** Melyik szám néz felfelé, és mennyire pontosan. */
const top = (f: Float32Array) => FACES.map((x) => ({ value: x.value, up: x.axis.clone().applyQuaternion(new Quaternion(f[3], f[4], f[5], f[6])).y })).sort((a, b) => b.up - a.up)[0];

describe('kockadobás szimulációja', () => {
  test('mindig az a szám esik felülre, amit a szerver dobott, és a kocka a lapján áll', () => {
    const rng = new Rng(3), random = () => rng.range(0, 1);
    for (let i = 0; i < 180; i++) {
      const want = 1 + i % 6, f = last(throwDie(want, TRAY, [], random)), got = top(f);
      assert.equal(got.value, want); assert.ok(got.up > 0.999); assert.ok(Math.abs(f[1] - TRAY.y - HALF) < 0.01, `magasság ${f[1]}`);
      assert.ok(Math.abs(f[0] - TRAY.x) <= TRAY.hw && Math.abs(f[2] - TRAY.z) <= TRAY.hd, 'a tálcán marad');
    }
  });
  test('tizenkét kocka egymás után sem lóg egymásba', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new Rng(seed), out: Throw[] = [];
      for (let i = 0; i < 12; i++) out.push(throwDie(rng.int(1, 6), TRAY, out, () => rng.range(0, 1)));
      for (const [i, a] of out.entries()) for (const b of out.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > HALF * 2.05, `${seed}`);
    }
  });
  test('tényleg gurul: koppan, pörög, nem süllyed az asztalba, és nem ugrik két képkocka között', () => {
    const rng = new Rng(9), corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z).multiplyScalar(HALF))));
    for (let n = 0; n < 40; n++) {
      const { frames, hits } = throwDie(rng.int(1, 6), TRAY, [], () => rng.range(0, 1)); assert.ok(hits.length >= 2);
      for (let f = 1; f < FRAMES; f++) {
        const a = frames.subarray((f - 1) * 7, f * 7), b = frames.subarray(f * 7, f * 7 + 7); assert.ok(b.every(Number.isFinite));
        assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 1.2, `ugrás a ${f}. kockánál`);
        const q = new Quaternion(b[3], b[4], b[5], b[6]), low = Math.min(...corners.map((c) => c.clone().applyQuaternion(q).y)) + b[1] - TRAY.y; assert.ok(low > -0.5, `besüllyed: ${low}`);
      }
    }
  });
});
