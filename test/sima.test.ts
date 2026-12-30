import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { Sima } from '../src/display/sima.ts';

const DT = 1 / 60;
/** Egy kocka a kép közepén. A `kep` egy képkocka: a játék beállítja, a réteg elsimítja, a visszatérő érték az, ami látszik. */
function szinpad() {
  const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 200), root = new Group(), o = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()), sima = new Sima();
  cam.position.set(0, 0, 20); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); root.add(o);
  const kep = (jatek: () => void = () => {}) => { sima.vissza(); jatek(); root.updateMatrixWorld(true); sima.simit([root], cam, DT); return { x: o.position.x, s: o.scale.toArray(), lat: o.visible }; };
  for (let i = 0; i < 5; i++) kep();
  return { o, kep };
}

describe('közös simítás', () => {
  test('a lapulás nem fújja fel az elemet: egyik tengely sem lép ki a régi és az új méret közül', () => {
    for (const cel of [[1.5, 0.3, 1.5], [1, 0.1, 1], [0.7, 1.9, 0.7]]) {
      const { o, kep } = szinpad();
      for (let i = 0; i < 20; i++) kep(() => o.scale.set(cel[0], cel[1], cel[2])).s.forEach((s, t) => assert.ok(s > Math.min(1, cel[t]) - 0.01 && s < Math.max(1, cel[t]) + 0.01, `${cel}: ${t}. tengely ${s}`));
    }
  });
  test('az egyenletes méretugrás folytonos, a lapos elem harmadik tengelye nem változik', () => {
    for (const z of [2, 1]) {
      const { o, kep } = szinpad(), sor = Array.from({ length: 20 }, () => kep(() => o.scale.set(2, 2, z)).s);
      assert.ok(sor[0][0] < 1.2 && Math.abs(sor[19][0] - 2) < 1e-6);
      if (z === 1) assert.ok(sor.every((s) => Math.abs(s[2] - 1) < 1e-9));
    }
  });
  test('egy rég lecsengett áthelyezés nem rúg vissza, amikor később más ugrik', () => {
    for (const mas of [(o: Mesh) => { o.scale.setScalar(2); }, (o: Mesh) => { o.rotation.z = 1.5; }]) {
      const { o, kep } = szinpad();
      kep(() => { o.position.x = 2; }); for (let i = 0; i < 40; i++) kep();
      for (let i = 0; i < 20; i++) assert.ok(Math.abs(kep(() => mas(o)).x - 2) < 1e-6);
    }
  });
  test('a körbejáró részecske nem villan fel óriásként, és nem csúszik vissza a kezdőpontjára', () => {
    const { o, kep } = szinpad();
    let nagy = 0, tav = 0;
    for (let i = 0; i < 180; i++) {
      const u = (i / 40) % 1, m = 0.001 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.03)), l = kep(() => { o.scale.setScalar(Math.max(0.001, m)); o.position.x = 3 * u; });
      nagy = Math.max(nagy, l.s[0]); tav = Math.max(tav, Math.abs(l.x - 3 * u));
    }
    assert.ok(nagy < 0.32, `méret: ${nagy}`); assert.ok(tav < 0.01, `hely: ${tav}`);
  });
  test('ami átkerül, odacsúszik; ami eltűnik, elfogy; ami előjön, kinő; a játék a saját értékeit kapja vissza', () => {
    const { o, kep } = szinpad();
    assert.ok(kep(() => { o.position.x = 2; }).x < 0.5);
    kep(() => assert.equal(o.position.x, 2));
    for (let i = 0; i < 20; i++) kep();
    assert.equal(kep().x, 2);
    const el = kep(() => { o.visible = false; });
    assert.ok(el.lat && el.s[0] < 1); kep(() => assert.equal(o.visible, false));
    for (let i = 0; i < 12; i++) kep();
    assert.equal(kep().lat, false);
    assert.ok(kep(() => { o.visible = true; }).s[0] < 0.5);
    for (let i = 0; i < 20; i++) kep();
    assert.deepEqual(kep().s, [1, 1, 1]);
  });
});
