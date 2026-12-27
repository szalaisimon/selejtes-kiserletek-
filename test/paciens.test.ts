import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BoardScene } from '../src/display/palya.ts';
import { MODEL } from '../src/display/palyaadat.ts';
import { Board } from '../src/game/palya.ts';
import { Rng } from '../src/game/rng.ts';
import { HOP, WALK_DELAY, walkTime, type BoardState } from '../src/shared/palya.ts';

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

/** Csupa gép játszik néhány kört, a kijelző `fps` képkockával követi. A `see` minden kocka után fut. */
async function follow(fps: number, rounds: number, see: (scene: BoardScene, b: BoardState, fresh: boolean) => void): Promise<void> {
  const scene = await patient(), rng = new Rng(5), board = new Board(rng), none = () => false, dt = 1 / fps;
  let time = 0;
  for (let r = 0; r < rounds && !board.over; r++) {
    const order = rng.shuffle([0, 1, 2, 3, 4, 5]);
    board.open(order.map((_, i) => order.indexOf(i) + 1), Array(6).fill(true), none, ['pres', 'szem', 'csik']); scene.open();
    for (let fresh = true; ; fresh = false) {
      board.step(dt, none); if (board.done) break;
      const b = structuredClone(board.state()); scene.set(b); scene.sync(board.left); scene.update(dt, time += dt); see(scene, b, fresh);
    }
  }
}

test('a tábla bábui nem ugranak és nem villannak: 60 és 15 képkockánál is végig követhető, ki hol jár', async () => {
  for (const fps of [60, 15]) {
    const last = Array.from({ length: 6 }, () => ({ shown: false, x: 0, z: 0, scale: 0 })); let walks = 0;
    await follow(fps, 3, (scene, b, fresh) => scene.seats.forEach((s, i) => {
      const p = last[i], walking = b.turn === i && b.phase === 'lepes', where = `${fps} fps, ${i}. bábu, ${b.phase}`;
      if (!fresh && p.shown && s.shown) assert.ok(Math.hypot(s.x - p.x, s.z - p.z) <= (walking ? 26 : 12) / fps + 0.3, `${where}: ugrott`);
      if (!fresh && fps === 60 && p.shown !== s.shown) assert.ok(Math.max(p.scale, s.scale) < 0.3, `${where}: egy kocka alatt tűnt fel vagy el`);
      if (walking) { walks++; assert.ok(s.shown, `${where}: a lépő nem látszik`); assert.ok(Math.abs(s.x - scene.shot.x) < scene.shot.width / 2, `${where}: kiment a képből`); }
      Object.assign(p, { shown: s.shown, x: s.x, z: s.z, scale: s.scale });
    }));
    assert.ok(walks > 100);
  }
});

test('lépés közben megnyitott kijelző rögtön ott mutatja a bábut, ahol a szerver szerint tart', async () => {
  let checked = 0;
  const late = await patient();
  await follow(30, 1, (scene, b) => {
    const path = b.turn === null ? [] : b.paths[b.turn];
    if (b.phase !== 'lepes' || path.length < 4) return;
    const at = (scene as unknown as { hops: number[] }).hops[b.turn!];
    if (at !== 2 || checked === b.turn! + 1) return;
    checked = b.turn! + 1;
    late.open(); late.set(b); late.sync(walkTime([path]) - WALK_DELAY - 2.2 * HOP); late.update(1 / 30, 1);
    const s = late.seats[b.turn!], from = late.spot(path[2]).clone(), to = late.spot(path[3]);
    assert.ok(Math.hypot(s.x - from.x, s.z - from.z) < 0.5 * from.distanceTo(to), 'a harmadik mező közelében van');
  });
  assert.ok(checked, 'volt elég hosszú lépés');
});
