import assert from 'node:assert/strict';
import { test } from 'node:test';
import { World } from '../../src/server/world.ts';
import { SWAP, TUL } from '../../src/minigames/kabel/rules.ts';
import { findMode } from '../../src/shared/modes.ts';
import { MAR, RES } from '../../src/minigames/kapszula/rules.ts';
import { ESIK, FALX, FALZ } from '../../src/minigames/kapszula/state.ts';
import { TURELEM } from '../../src/minigames/szkenner/rules.ts';
import { PROGRAMOK } from '../../src/minigames/szkenner/state.ts';
import { BOMBA } from '../../src/minigames/mutagen/rules.ts';
import { CELLS, owner, percent } from '../../src/minigames/mutagen/state.ts';
import type { ExtraState } from '../../src/minigames/index.ts';

const dt = 1 / 60;
function setup(mode: string, players = 6, seed = 938) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= players; w.setBot(i, false); });
  w.setMode(mode);
  return w;
}
function read<K extends ExtraState['kind']>(w: World, kind: K) {
  const s = w.extra();
  assert.equal(s?.kind, kind);
  return s as Extract<ExtraState, { kind: K }>;
}
function advance(w: World, frames: number) {
  return Array.from({ length: frames }, () => w.step(dt)).flat();
}

test('Szkenner: előjelzés, a megálló megússza, a futó és a gyors koppintó kiesik, következő menetben visszajön', () => {
  const w = setup('szkenner');
  w.press(0, 'hold', 1);
  w.press(1, 'hold', 2);
  w.press(3, 'hold', 3);
  const state = () => read(w, 'szkenner');
  let warned = false;
  for (let n = 0; n < 180 && state().signal === 'green'; n++) {
    if (w.step(dt).some(e => e.cue === 'csipp')) warned = true;
  }
  assert.equal(state().signal, 'amber');
  assert.ok(warned);
  w.release(0, 'hold');
  const start = w.actors[0].x;
  advance(w, 44);
  assert.equal(state().signal, 'amber');
  for (let n = 0; n < 60 && state().signal === 'amber'; n++) w.step(dt);
  assert.equal(state().signal, 'red');
  // A piros első pillanatában még nem baj, ha a gomb le van nyomva, de előbbre sem visz.
  const line = w.actors[3].x;
  assert.ok(!advance(w, 3).some(e => e.type === 'hit'));
  assert.equal(w.actors[3].x, line);
  w.release(3, 'hold');
  const events = advance(w, Math.ceil(TURELEM * 60));
  assert.equal(w.actors[0].x, start);
  assert.deepEqual(events.filter(e => e.type === 'hit').map(e => e.slot), [1]);
  w.press(2, 'hold', 4);
  w.release(2, 'hold');
  assert.deepEqual(state().out.slice(0, 4), [false, true, true, false]);
  advance(w, 65);
  assert.ok(w.actors[1].y < -1);
  for (let n = 0; n < 1080 && state().heat === 1; n++) w.step(dt);
  assert.equal(state().heat, 2);
  assert.ok(!state().out.some(Boolean));
  assert.equal(w.actors[1].y, 0);
});

test('Szkenner: két futam között mindenki a rajton várja végig a 3-2-1-et, aki közben nyomja, az sem indul el', () => {
  const w = setup('szkenner'), state = () => read(w, 'szkenner'), szam = () => w.rules!.count ?? null;
  for (let n = 0; n < 1500 && state().heat === 1; n++) w.step(dt);
  assert.equal(state().signal, 'ready');
  w.press(0, 'hold', 1);
  const latott: (number | null)[] = [], rajt = w.actors[0].x;
  let ido = 0;
  for (; ido < 600 && state().signal === 'ready'; ido++) { latott.push(szam()); w.step(dt); assert.ok(!state().out[0]); }
  assert.deepEqual([...new Set(latott)], [3, 2, 1]);
  assert.ok(ido / 60 >= 2.9, `${ido / 60} mp`);
  assert.ok(Math.abs(w.actors[0].x - rajt) < 0.1);
  assert.equal(state().signal, 'green'); assert.equal(szam(), 0);
  advance(w, 45); assert.equal(szam(), null); assert.ok(w.actors[0].x > rajt + 1);
});

test('Kötélhúzás: két játékosnál sem indul figyelmeztetés nélkül a következő menet', () => {
  const w = new World(5); w.seats.forEach((s, i) => { s.out = i > 1; }); w.setMode('kabel');
  const state = () => read(w, 'kabel');
  for (let n = 0; n < 1500 && state().heat === 1; n++) w.step(dt);
  assert.equal(state().heat, 2); assert.notEqual(state().swap, null);
  let ido = 0; for (; ido < 300 && state().swap !== null; ido++) w.step(dt);
  assert.ok(ido / 60 > 1.5); assert.equal(w.rules!.count, 0);
});

test('Mutagén: minden átfestés után a teljes képből visszaszámolt lefedettség egyezik, a végeredmény rögzül', () => {
  const w = setup('mutagen');
  for (let t = 0; t < 1630; t++) {
    if (t % 20 === 0) w.actors.forEach((_, i) => w.setMove(i, Math.cos(i + t / 120), Math.sin(i - t / 80)));
    w.step(dt);
    if (t % 13) continue;
    const s = read(w, 'mutagen');
    const counts = s.counts.map(() => 0);
    for (let k = 0; k < CELLS; k++) {
      const slot = owner(s.paint, k) - 1;
      if (slot >= 0) counts[slot]++;
    }
    assert.deepEqual(s.counts, counts);
  }
  const end = read(w, 'mutagen');
  assert.deepEqual(end.counts, w.seats.map(s => s.score));
  assert.ok(end.result > 0);
  assert.equal(percent(CELLS / 2), '50,00%');
  advance(w, 240);
  assert.equal(read(w, 'mutagen').paint, end.paint);
  assert.ok(w.done);
});

test('Mutagén: egyforma távolságban a szín megmarad, átfestve pontosan egyszer cserél gazdát', () => {
  const w = setup('mutagen', 2);
  w.actors[0].place(0, 0, 0);
  w.step(dt);
  const start = read(w, 'mutagen').counts[0];
  const before = read(w, 'mutagen').counts[1];
  assert.ok(start > 0);
  w.actors[1].place(0, 0, 0);
  w.step(dt);
  assert.equal(read(w, 'mutagen').counts[0], start);
  w.actors[0].place(4, 0, 0);
  w.step(dt);
  assert.equal(read(w, 'mutagen').counts[1], start + before);
});

for (const n of [2, 3, 4, 5, 6]) {
  test(`Kötélhúzás ${n} fővel: azonos ütemre pontos egyensúly, dupla koppintás nem ad pluszt`, () => {
    const w = setup('kabel', n);
    const state = () => read(w, 'kabel');
    const side = state().side;
    assert.equal(side.filter(s => s === 1).length, Math.floor(n / 2));
    for (let t = 0; t < 25; t++) {
      for (let i = 0; i < n; i++) w.press(i, 'tap', t * 2);
      w.press(0, 'tap', t * 2 + 1);
      advance(w, 8);
      assert.equal(state().offset, 0);
    }
    const fallen: number[] = [];
    for (let t = 0; t < 10; t++) {
      side.forEach((s, i) => { if (s === 1) w.press(i, 'tap', 100 + t); });
      fallen.push(...advance(w, 8).filter(e => e.type === 'fell').map(e => e.slot));
    }
    assert.equal(state().winner, 1);
    assert.deepEqual(fallen, side.flatMap((s, i) => s === -1 ? [i] : []));
    advance(w, 60);
    assert.ok(fallen.every(i => w.actors[i].y < -1 && w.seats[i].score === 0));
    assert.deepEqual(w.seats.map(s => s.score), side.map(s => s === 1 ? 2 : 0));
  });
}

/** Egy menetet lejátszik: csak az egyik oldal húz. Visszaadja a felosztást, bármelyik oldalon áll is a két csapat. */
const heat = (w: World, n: number) => {
  const state = () => read(w, 'kabel'), side = [...state().side], team = (s: number) => side.flatMap((x, i) => (x === s ? [i] : [])).join('');
  for (let t = 0; t < 40 && state().winner === null; t++) { side.forEach((s, i) => { if (s === 1) w.press(i, 'tap', t); }); advance(w, 8); }
  assert.equal(state().winner, 1);
  for (let k = 0; k < 60 * 3 && state().winner !== null && !w.done; k++) w.step(dt);
  assert.equal(side.filter((s) => s).length, n);
  return [team(-1), team(1)].sort().join('|');
};
for (const n of [2, 3, 4, 5, 6]) test(`Kötélhúzás ${n} fővel: menetenként új csapatok, mindenki láthatóan átáll`, () => {
  for (let seed = 1; seed <= 25; seed++) {
    const w = setup('kabel', n, seed), seen: string[] = [];
    for (let k = 0; k < 3; k++) {
      seen.push(heat(w, n));
      if (k === 2) break;
      const s = read(w, 'kabel');
      assert.equal(s.heat, k + 2);
      assert.ok(s.swap !== null && s.swap < 0.1);
      const at = () => w.actors.slice(0, n).map((a) => a.x);
      let before = at(), high = 0;
      for (let i = 0; i < 60 * 3 && read(w, 'kabel').swap !== null; i++) {
        w.press(0, 'tap', i); w.step(dt);
        const now = at(); now.forEach((x, j) => assert.ok(Math.abs(x - before[j]) < 0.5, 'nem ugrik a képen')); before = now;
        high = Math.max(high, ...w.actors.slice(0, n).map((a) => a.y));
        assert.equal(read(w, 'kabel').offset, 0, 'átállás közben a nyomás nem számít');
      }
      assert.ok(high > 1.5, 'valaki átugrott a sav fölött');
      const { side } = read(w, 'kabel');
      assert.equal(Math.abs(side.reduce((a, b) => a + b, 0)), n % 2); side.slice(0, n).forEach((x, i) => { assert.equal(Math.sign(w.actors[i].x), x); assert.equal(w.actors[i].y, 0); });
    }
    if (n === 2) assert.equal(new Set(seen).size, 1); else assert.equal(new Set(seen).size, 3, `${seen}`);
    if (n === 3) assert.deepEqual(seen.map((s) => s.split('|').find((t) => t.length === 1)).sort(), ['0', '1', '2'], 'mindig más van egyedül');
    assert.ok(w.done);
  }
});
test('Kötélhúzás: átállás közben és után is be lehet szállni, és belefér az időbe', () => {
  const w = setup('kabel', 4); heat(w, 4); advance(w, 20); assert.ok(read(w, 'kabel').swap !== null);
  w.resetSlot(4); advance(w, 150); assert.equal(read(w, 'kabel').swap, null);
  const { side } = read(w, 'kabel'); assert.ok(side[4]); assert.equal(Math.abs(side.reduce((a, b) => a + b, 0)), 1); assert.equal(new Set(w.actors.slice(0, 5).map((a) => a.x.toFixed(2))).size, 5);
  heat(w, 5); advance(w, 150); assert.equal(read(w, 'kabel').side.filter((s) => s).length, 5); heat(w, 5); assert.ok(w.done);
  assert.ok(3 * (11 + 2) + 2 * SWAP < findMode('kabel')!.seconds - 0.5, 'a három menet a leghosszabb esetben is belefér');
});

test('Kötélhúzás: késői csatlakozás után is egyenlő erő, a korábbi előny megmarad', () => {
  const w = setup('kabel', 4);
  w.press(0, 'tap', 1);
  advance(w, 10);
  const x = read(w, 'kabel').offset;
  assert.equal(Math.abs(x), 0.05);
  w.resetSlot(4);
  for (let i = 0; i < 5; i++) w.press(i, 'tap', 2);
  advance(w, 10);
  assert.equal(read(w, 'kabel').offset, x);
});

test('Instabil lombik: mindenkinek saját tálca és azonos útvonal, gyors sorozatban 1, 2, majd 3 pont az arany', () => {
  const w = setup('kapszula', 4);
  w.resetSlot(4);
  w.resetSlot(5);
  let sum = 0;
  for (let n = 0; n < 10; n++) {
    const { targets, centers } = read(w, 'kapszula');
    assert.equal(new Set(centers.map(p => JSON.stringify(p))).size, 6);
    targets.forEach((p, i) => {
      for (const axis of ['x', 'z'] as const) {
        assert.ok(Math.abs(p[axis] - centers[i][axis] - targets[0][axis] + centers[0][axis]) < 1e-8);
      }
      w.actors[i].place(p.x, 0, p.z);
    });
    advance(w, 2);
    sum += Math.min(3, n + 1);
    assert.ok(w.seats.every(s => s.score === sum));
  }
  w.setMove(0, 1, 1);
  advance(w, 150);
  const p = w.actors[0], c = read(w, 'kapszula').centers[0];
  assert.ok(Math.abs(p.x - c.x) <= FALX + 0.001 && Math.abs(p.z - c.z) <= FALZ + 0.001);
  // Ha elszalad az idő, a sorozat elölről kezdődik.
  assert.equal(read(w, 'kapszula').sor[0], 1);
});

test('Instabil lombik: a növő savfolt még ártalmatlan, a kész elszédít és egy pontot visz, de sosem mínuszba', () => {
  const w = setup('kapszula', 2), s = () => read(w, 'kapszula');
  while (!s().sav.length) w.step(dt);
  const at = () => { const f = s().sav[0], c = s().centers[0]; w.actors[0].place(c.x + f.x, 0, c.z + f.z); };
  for (let n = 0; n < 50; n++) { at(); assert.ok(!w.step(dt).some(e => e.type === 'hit')); }
  const before = w.seats[0].score;
  let hits = 0;
  for (let n = 0; n < 40 && !hits; n++) { at(); hits += w.step(dt).filter(e => e.type === 'hit' && e.slot === 0).length; }
  assert.equal(hits, 1); assert.ok(s().kaba[0]);
  assert.ok(w.seats[0].score >= Math.max(0, before - 1));
  for (let n = 0; n < 60; n++) { at(); assert.ok(!w.step(dt).some(e => e.type === 'hit'), 'utána védett'); }
});

test('Instabil lombik: aki először éri el a lilát, mindenki másnak savat fröccsent, neki nem', () => {
  const w = setup('kapszula', 4), s = () => read(w, 'kapszula');
  while (!s().lila) w.step(dt);
  const { x, z } = s().lila!, c = s().centers[2];
  w.actors[2].place(c.x + x, 0, c.z + z);
  w.step(dt);
  assert.equal(s().lila, null);
  assert.deepEqual(s().froccs.map(Boolean), [true, true, false, true, false, false]);
  const f = s().froccs[0]!, a = s().centers[0];
  w.actors[0].place(a.x + f.x, 0, a.z + f.z);
  assert.ok(!w.step(dt).some(e => e.type === 'hit'), 'esés közben még el lehet gurulni');
});

test('Instabil lombik: a sav felszárad és máshol nő újra, a szabad hely 2 és 6 játékosnál sem szakad ketté', () => {
  const G = 0.15, NX = Math.floor(2 * FALX / G) + 1, NZ = Math.floor(2 * FALZ / G) + 1;
  for (const n of [2, 6]) for (let seed = 1; seed <= 6; seed++) {
    // Gépi játékosok: sok a lila, így a fröccsenés is.
    const w = new World(seed * 97); w.seats.forEach((s, i) => { s.out = i >= n; }); w.setMode('kapszula');
    let tick = 0, szaradt = 0, legtobb = 0, froccs = 0;
    while (!w.done && tick++ < 3600) {
      w.step(dt);
      if (w.done) break;
      const s = read(w, 'kapszula');
      szaradt += Number(s.sav.some((f) => f.fogy));
      if (tick % 15) continue;
      if (s.sav.length === 2) assert.ok(Math.hypot(s.sav[0].x - s.sav[1].x, s.sav[0].z - s.sav[1].z) >= 2 * MAR + RES - 0.02, 'összeért a két folt');
      for (let i = 0; i < n; i++) {
        const f = s.froccs[i], sav = [...s.sav.filter((x) => x.r >= 1 && !x.fogy), ...(f && f.t >= ESIK ? [f] : [])];
        legtobb = Math.max(legtobb, sav.length); froccs += Number(!!f);
        const jo = Array.from({ length: NX * NZ }, (_, k) => sav.every((o) => Math.hypot(o.x + FALX - Math.floor(k / NZ) * G, o.z + FALZ - (k % NZ) * G) >= MAR));
        const osszes = jo.filter(Boolean).length, sor = [jo.indexOf(true)], volt = new Set(sor);
        while (sor.length) {
          const k = sor.pop()!, a = Math.floor(k / NZ), b = k % NZ;
          for (const [x, z] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) { const m = x * NZ + z; if (x >= 0 && z >= 0 && x < NX && z < NZ && jo[m] && !volt.has(m)) { volt.add(m); sor.push(m); } }
        }
        // Két egymásba érő folt hajlatában 1-2 rácspont szomszéd nélkül marad, ennél nagyobb elzárt rész nem lehet.
        assert.ok(osszes - volt.size <= 3, `elzárt rész: ${osszes - volt.size} pont, ${n} fő, ${tick / 60} mp`);
        // Ebből következik: a fal mentén mindig körbe lehet menni, és a két sodródó folt sosem ér össze.
        for (const o of sav) assert.ok(FALX - Math.abs(o.x) >= MAR + RES - 0.01 && FALZ - Math.abs(o.z) >= MAR + RES - 0.01, 'a falhoz ért');
        assert.ok(osszes / (NX * NZ) > 0.8, `kevés a hely: ${osszes / (NX * NZ)}`);
      }
    }
    assert.ok(szaradt > 0 && froccs > 0 && legtobb === 3, `${szaradt} ${froccs} ${legtobb}`);
  }
});

test('Szkenner: az első futam sima, utána két különböző lámpa jön, és a kijelző előre megmondja, melyik', () => {
  const volt = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const w = new World(seed); w.setMode('szkenner'); const sor: number[] = [], bemondott: number[] = [];
    while (!w.done) { const s = read(w, 'szkenner'); if (s.signal === 'finish') bemondott[s.heat] = s.program; else sor[s.heat - 1] = s.program; w.step(dt); }
    assert.equal(sor[0], 0); assert.equal(new Set(sor).size, 3); assert.deepEqual(bemondott.slice(1, 3), sor.slice(1)); volt.add(sor.join());
  }
  assert.ok(volt.size >= 4); for (const p of PROGRAMOK) assert.ok(p.sarga >= 0.7, 'emberi reakcióidő');
});
test('Mutagén: meccsenként három ajándék jön, az óriásecset vastagabban fest, a festékbomba egyszerre nagyot', () => {
  const fajtak = new Set<number>();
  for (let seed = 1; seed <= 6; seed++) {
    const w = setup('mutagen', 2, seed); let db = 0;
    for (let t = 0; t < 60 * 27; t++) {
      const b = read(w, 'mutagen').bomba;
      if (b && b.t > 0.4) {
        db++; fajtak.add(b.fajta);
        const elott = read(w, 'mutagen').counts[0]; w.actors[0].place(b.x, 0, b.z); w.step(dt);
        const s = read(w, 'mutagen'); assert.equal(s.bomba, null);
        if (b.fajta) assert.ok(s.counts[0] - elott > 20, `${s.counts[0] - elott}`); else assert.ok(s.nagy[0] && !s.nagy[1]);
      } else w.step(dt);
    }
    assert.equal(db, BOMBA.mikor.length);
  }
  assert.equal(fajtak.size, 2);
});
test('Kötélhúzás: túltöltéskor duplát ér a húzás, minden menetben más lé fortyog', () => {
  const w = setup('kabel', 2); let sima = 0, dupla = 0;
  const { side } = read(w, 'kabel'), jobb = side.indexOf(1), bal = side.indexOf(-1);
  for (let t = 0; t < 60 * 10; t++) {
    const s = read(w, 'kabel'), elott = s.offset;
    if (t % 10 === 0) { w.press(Math.floor(t / 10) % 2 ? jobb : bal, 'tap', t); w.step(dt); const d = Math.abs(read(w, 'kabel').offset - elott); if (read(w, 'kabel').tul) dupla = Math.max(dupla, d); else sima = Math.max(sima, d); } else w.step(dt);
  }
  assert.ok(Math.abs(sima - 0.1) < 1e-9 && Math.abs(dupla - 0.2) < 1e-9, `${sima} ${dupla}`); assert.ok(TUL.ig + TUL.hossz < 11);
  const v = new World(3); v.setMode('kabel'); const lek = new Set<number>(); while (!v.done) { lek.add(read(v, 'kabel').le); v.step(dt); } assert.equal(lek.size, 3);
});
test('Instabil lombik: az útvonal alakzatai közt mindig van távolság, a következő arany előre látszik, és a tálcán belül van', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const w = setup('kapszula', 2, seed); let elozo = { x: 99, z: 99 };
    for (let n = 0; n < 60; n++) {
      const s = read(w, 'kapszula'), c = s.centers[0], t = { x: s.targets[0].x - c.x, z: s.targets[0].z - c.z }, k = s.kov[0];
      assert.ok(Math.abs(t.x) <= FALX && Math.abs(t.z) <= FALZ, `${t.x} ${t.z}`); assert.ok(Math.hypot(t.x - k.x, t.z - k.z) > 1.55, `${Math.hypot(t.x - k.x, t.z - k.z)}`);
      if (n) assert.ok(Math.hypot(t.x - elozo.x, t.z - elozo.z) < 0.02, 'az lett a cél, amit előre mutatott');
      elozo = k; w.actors[0].place(c.x + t.x, 0, c.z + t.z); w.actors[1].place(s.targets[1].x, 0, s.targets[1].z); w.step(dt); w.step(dt);
      if (w.done) break;
    }
  }
});
