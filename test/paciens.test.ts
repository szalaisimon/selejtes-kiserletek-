import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Mesh, MeshBasicMaterial, ShaderMaterial, Vector3, type InstancedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BoardScene } from '../src/display/palya.ts';
import { CSOVEK, LANCOK, LANGOK, MODEL } from '../src/display/palyaadat.ts';
import { Board } from '../src/game/palya.ts';
import { Rng } from '../src/game/rng.ts';
import { course } from '../src/game/terv.ts';
import { FIRST, HOP, LEG, WALK_DELAY, walkTime, type BoardState } from '../src/shared/palya.ts';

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

interface Belso { playing: string; bones: Record<string, unknown>; bilincs: { pos: Vector3 }[]; csoveg: { pos: Vector3 }[]; diszlet: { csovek: { veg: Vector3 }[]; lancok: InstancedMesh; szemek: { n: number }[] } }
const belso = (scene: BoardScene) => scene as unknown as Belso;

test('a Páciens csak olyankor rúg vagy tüsszent, amikor senki sem áll azon a testrészén', async () => {
  const latott = new Set<string>();
  let elozo = 'alvas';
  await follow(20, 9, (scene, b) => {
    const { playing } = belso(scene);
    if (playing !== elozo && playing !== 'alvas' && playing !== 'ebredes') {
      latott.add(playing);
      assert.equal(b.phase, 'helyezes', 'csak az áttekintő képen mozdul nagyot');
      const zavar = b.at.filter((id, i) => b.playing[i] && (playing === 'terdreflex' ? id < LEG : id >= FIRST.fej));
      assert.deepEqual(zavar, [], `${playing} közben áll rajta valaki`);
    }
    elozo = playing;
  });
  assert.ok(latott.size, 'kilenc kör alatt legalább egyszer mozdul egy nagyot');
});

test('a csövek és a láncok ébredés közben is a testhez érnek', async () => {
  const scene = await patient(), board = new Board(new Rng(8));
  board.explain(Array(6).fill(true)); scene.open();
  const b = { ...structuredClone(board.state()), phase: 'agy' as const, turn: 0 };
  scene.set(b);
  let mozdult = 0;
  const eleje = belso(scene).bilincs.map((p) => p.pos.clone());
  for (let f = 0; f < 200; f++) {
    scene.update(1 / 30, f / 30);
    const { diszlet, bilincs, csoveg } = belso(scene);
    (['kar', 'nyak'] as const).forEach((k, i) => { const veg = CSOVEK[k][CSOVEK[k].length - 1]; assert.ok(new Vector3(veg[0], veg[1], veg[2]).add(diszlet.csovek[i].veg).distanceTo(csoveg[i].pos) < 1e-3, `a ${k} cső elvált a testtől`); });
    let n = 0;
    const m = diszlet.lancok.matrixWorld.clone(), hely = new Vector3();
    diszlet.szemek.forEach((l, i) => {
      diszlet.lancok.getMatrixAt(n, m); hely.setFromMatrixPosition(m); n += l.n;
      assert.ok(hely.distanceTo(bilincs[i].pos) < 2, `a(z) ${i}. lánc elvált a bilincstől`);
      mozdult = Math.max(mozdult, bilincs[i].pos.distanceTo(eleje[i]));
    });
    assert.ok([...diszlet.lancok.instanceMatrix.array].every(Number.isFinite), 'minden láncszemnek van helye');
  }
  assert.equal(LANCOK.length, belso(scene).diszlet.szemek.length);
  assert.ok(mozdult > 0.3, 'ébredéskor tényleg rángatja a láncait');
});

test('a tábla minden élő díszlete a helyén van, és a gyenge gép csak a drága részleteket veszti el', async () => {
  const scene = await patient(), anyag = new Set<string>(), sutott: MeshBasicMaterial[] = [];
  scene.root.traverse((o) => { if (!(o instanceof Mesh)) return; for (const m of [o.material].flat()) { if (m instanceof ShaderMaterial) anyag.add(m.name); if (m instanceof MeshBasicMaterial && m.defines?.FENYEK) sutott.push(m); } });
  // A modellből jövő darabok (tartály, kád, ablak) nevét a sütőszkript adja: ha átnevezi, itt derül ki.
  for (const name of ['le', 'kad', 'vihar', 'cso', 'lang', 'kod', 'jelgyuru', 'arnyek', 'parazs']) assert.ok(anyag.has(name), `hiányzik: ${name}`);
  assert.ok(LANGOK.length >= 4);
  assert.ok(sutott.length >= 3, 'a test, a ruha és a részletek élő fényt kapnak');
  const elo = () => sutott.filter((m) => m.defines!.RESZLETES).length, kod = () => { let n = 0; scene.root.traverse((o) => { if (o instanceof Mesh && (o.material as ShaderMaterial).name === 'kod' && o.visible) n++; }); return n; };
  assert.equal(elo(), sutott.length); assert.ok(kod() > 0);
  scene.reszletes(false); assert.equal(elo(), 0); assert.equal(kod(), 0);
  scene.reszletes(true); assert.equal(elo(), sutott.length); assert.ok(kod() > 0);
});

test('a villámlás és a lámpa sosem villog olyan sűrűn, hogy fényérzékenyeknek veszélyes legyen', async () => {
  const scene = await patient(), board = new Board(new Rng(8));
  board.explain(Array(6).fill(true)); scene.open();
  const nyugalom = structuredClone(board.state());
  for (const b of [nyugalom, { ...nyugalom, phase: 'agy' as const, turn: 0 }]) {
    scene.open(); scene.set(b);
    // Villanás: a teljes kép fénye legalább a tartománya tizedével nő, majd ugyanennyivel csökken.
    const csucsok: number[] = [];
    let lo = Infinity, hi = -Infinity, no = false;
    for (let f = 0; f < 60 * 40; f++) {
      scene.update(1 / 60, f / 60);
      const { lampa, villam } = scene.hangulat, x = lampa.value + villam.value;
      if (no) { hi = Math.max(hi, x); if (x < hi - 0.1) { no = false; lo = x; } } else { lo = Math.min(lo, x); if (x > lo + 0.1) { no = true; hi = x; csucsok.push(f / 60); } }
    }
    assert.ok(csucsok.length, 'villámlik');
    for (const t of csucsok) assert.ok(csucsok.filter((u) => u >= t && u < t + 1).length <= 3, `${b.phase}: ${t.toFixed(1)} mp-nél háromnál többször villan egy másodperc alatt`);
  }
});

test('a szobákban senki sem ugrik egyik képkockáról a másikra, és a soron lévő végig a képen van', async () => {
  const scene = await patient(), dt = 1 / 30, none = () => false, latott = new Set<string>();
  for (let seed = 1; seed <= 6; seed++) {
    const rng = new Rng(seed), plan = course(rng, 'hosszu'), board = new Board(rng, plan.rounds, plan.start, plan);
    Object.assign(board, { tooth: 0 });
    // Rögtön a szobák előtt állnak, hogy ne a testen teljen az idő.
    const room = plan.rooms[seed % 3]; board.at.fill(room.entry);
    let time = 0; const last = Array.from({ length: 6 }, () => ({ shown: false, x: 0, y: 0, z: 0 }));
    scene.open();
    for (let r = 0; r < 2 && !board.over; r++) {
      board.open([1, 2, 3, 4, 5, 6], Array(6).fill(true), none, ['pres', 'szem', 'csik']);
      for (let bent = '', kor = 0; !board.done; ) {
        board.step(dt, none); if (board.done) break;
        const b = structuredClone(board.state()); scene.set(b); scene.sync(board.left); scene.update(dt, time += dt);
        const { shot, seats } = scene.chambers, most = shot ? plan.rooms.find((x) => x.steps.includes(b.at[b.turn!]) || b.paths[b.turn!].some((id) => x.steps.includes(id)))?.organ ?? 'agy' : '';
        kor = most && most === bent ? kor + 1 : 0; bent = most;
        seats.forEach((s, i) => {
          const p = last[i];
          assert.ok(!shot || [s.x, s.y, s.z, s.scale, s.tilt, s.angle].every(Number.isFinite));
          if (kor && s.shown && p.shown) assert.ok(Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) < 1.5, `${most}, ${b.phase}, ${i}. bábu ugrott: ${Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z).toFixed(2)}`);
          Object.assign(p, { shown: s.shown, x: s.x, y: s.y, z: s.z });
        });
        if (kor > 20) assert.ok(Math.abs(seats[b.turn!].x - shot!.x) < shot!.width / 2, `${most}: a soron lévő kiment a képből`);
        if (b.event) latott.add(b.event.organ);
      }
    }
  }
  assert.deepEqual([...latott].sort(), ['agy', 'gyomor', 'szaj'], 'mindhárom szoba eseménye lefutott');
});
