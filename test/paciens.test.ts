import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BoardScene } from '../src/display/palya.ts';
import { MODEL } from '../src/display/palyaadat.ts';
import { Board } from '../src/game/palya.ts';
import { Rng } from '../src/game/rng.ts';

/** A szállított modell és a valódi animációk, csak a böngészős textúrák nélkül. */
async function patient(): Promise<BoardScene> {
  const loader = new GLTFLoader().register((parser) => ({
    name: 'teszt',
    beforeRoot: async () => {
      for (const mat of parser.json.materials ?? []) delete mat.pbrMetallicRoughness;
    },
  }));
  return BoardScene.load(async (name) => {
    const file = await readFile(new URL(`../public/models/${name}.glb`, import.meta.url));
    return loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  });
}

test('a Páciens tekintete nem torzítja a szemét hosszú játék és újranyitás után sem', async () => {
  const scene = await patient(), board = new Board(new Rng(8));
  board.explain(Array(6).fill(true));
  const eye = scene.root.getObjectByName('szem_j')!, scale = new Vector3(), base = eye.quaternion.clone().normalize();
  let time = 0, turning = false;
  for (const dt of [1 / 60, 1 / 30, 0.1]) {
    scene.open();
    scene.set(board.state());
    for (let frame = 0; frame < 1500; frame++) {
      scene.update(dt, time += dt);
      if (frame % 25) continue;
      eye.getWorldScale(scale).divideScalar(MODEL.scale);
      assert.ok(Math.min(scale.x, scale.y, scale.z) > 0.85 && Math.max(scale.x, scale.y, scale.z) < 1.15, `Eltorzult szem ${time} mp után: ${scale.toArray()}`);
      const angle = base.angleTo(eye.quaternion);
      assert.ok(angle <= 0.501, `Túlfutott tekintet: ${angle}`);
      if (angle > 0.1) turning = true;
    }
  }
  assert.ok(turning, 'a szem továbbra is követi az éllovast');
});
