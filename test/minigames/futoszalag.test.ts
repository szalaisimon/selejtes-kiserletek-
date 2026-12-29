import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Futoszalag, KESZ, MENETEK, SOROZAT, SZORZO, TIMING } from '../../src/minigames/futoszalag/rules.ts';
import { allomas, EGER, ETELEK, ETLAP, HOSSZ, pont, RETEG, SZEM, targyS, type FutoszalagState } from '../../src/minigames/futoszalag/state.ts';
import { World } from '../../src/server/world.ts';
import { findMode } from '../../src/shared/modes.ts';

const DT = 1 / 60;
/** Az első `humans` helyen ember ül, aki csak azt nyomja, amit a teszt. */
function game(seed: number, players: number, humans = 0) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('futoszalag');
  return { w, state: () => structuredClone(w.extra()) as FutoszalagState };
}
type Game = ReturnType<typeof game>;
function play(g: Game, look?: (s: FutoszalagState) => void, dt = DT) {
  let t = 0;
  while (!g.w.done) { g.w.step(dt); t += dt; if (look) look(g.w.extra() as FutoszalagState); assert.ok(t < 90, 'nem ér véget'); }
  return { t, scores: g.w.seats.map((s) => s.score) };
}
const tav = (d: number) => { const m = ((d % HOSSZ) + HOSSZ) % HOSSZ; return Math.min(m, HOSSZ - m); };
/** Melyik tárgy van éppen pontosan a hely állomása előtt. */
const elotte = (s: FutoszalagState, slot: number) => s.targy.findIndex((_, k) => tav(targyS(k, s.n, s.ut) - allomas(s.all[slot], s.n)) < 0.1);

describe('futoszalag: Futószalag', () => {
  test('botokkal 120 magon, 2-6 fővel: a játékidőn belül vége, 4 főnél kb. 60 mp, NaN nincs', () => {
    const negy: number[] = [];
    let leg = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const n = 2 + seed % 5, g = game(seed, n), { t, scores } = play(g);
      for (const a of g.w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vy + a.vz + a.angle));
      assert.ok(scores.every((s) => Number.isInteger(s) && s >= 0 && s <= (SZORZO[0] + SZORZO[1]) * (RETEG + KESZ[0])));
      if (n === 4) negy.push(t);
      leg = Math.max(leg, t);
    }
    negy.sort((a, b) => a - b);
    assert.ok(negy[12] > 50 && negy[12] < 68, `medián ${negy[12]}`);
    assert.ok(leg < findMode('futoszalag')!.seconds, `leghosszabb ${leg}`);
  });

  test('minden sorozatban minden tárgy minden állomás előtt elmegy, mindenki pontosan két tárgynál az első, és az irány sorozatonként fordul', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const g = game(n, n, n), iranyok: number[] = [];
      let elozo = '', elso = new Map<number, number>(), latta = new Set<string>();
      play(g, (s) => {
        if (s.phase === 'fut') {
          if (elozo !== 'fut') { iranyok.push(s.ir); elso = new Map(); latta = new Set(); }
          for (let slot = 0; slot < n; slot++) { const k = elotte(s, slot); if (k >= 0) { latta.add(`${slot}:${k}`); if (!elso.has(k)) elso.set(k, slot); } }
        } else if (elozo === 'fut') {
          assert.equal(latta.size, 2 * n * n, `${n} fő: valaki elől kimaradt egy tárgy`);
          for (let slot = 0; slot < n; slot++) assert.equal([...elso.values()].filter((x) => x === slot).length, 2);
        }
        elozo = s.phase;
      });
      assert.equal(iranyok.length, MENETEK * SOROZAT);
      iranyok.forEach((d, i) => { if (i) assert.equal(d, -iranyok[i - 1]); });
    }
  });

  test('a menet csak teljes sorozat végén ér véget, akkor is, ha valaki már kész', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let elozo: FutoszalagState | null = null;
      play(game(seed, 4 + seed % 3), (s) => {
        if (elozo && elozo.phase !== s.phase) {
          if (s.phase === 'bir') assert.equal(elozo.phase, 'ki');
          if (elozo.phase === 'fut') assert.ok(Math.abs(Math.abs(s.ut) - HOSSZ) < 0.02, `csak ${s.ut} a teljes körből`);
        }
        elozo = structuredClone(s);
      });
    }
  });

  test('egyforma botokkal a szalag melletti hely nem ad előnyt, 4 és 6 fővel sem', () => {
    const N = 250;
    for (const n of [4, 6]) {
      const nyert = Array(n).fill(0);
      for (let seed = 1; seed <= N; seed++) {
        const g = game(seed, n), { all } = g.state(), { scores } = play(g, undefined, 1 / 30), m = Math.max(...scores.slice(0, n)), elsok = scores.flatMap((v, i) => (i < n && v === m ? [i] : []));
        for (const i of elsok) nyert[all[i]] += 1 / elsok.length;
      }
      // Négy szórásnyi eltérés: ennyi a véletlenből sem jön ki.
      const p = 1 / n, hatar = 4 * Math.sqrt(p * (1 - p) / N);
      for (const x of nyert) assert.ok(Math.abs(x / N - p) < hatar, `${n} fő: ${nyert.map((y) => (y / N).toFixed(3)).join(' ')}`);
    }
  });

  test('a jó tárgy réteg lesz, a rossz is rákerül, de 1 mp-ig (egérfogónál 2) nem nyúlhat utána; a szomszédhoz ér, amit elenged', () => {
    let jo = 0, rossz = 0, eger = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = game(seed, 4, 4);
      let sorozat = '';
      play(g, (s) => {
        s = structuredClone(s);
        const k = s.phase === 'fut' ? elotte(s, 0) : -1;
        if (k >= 0 && s.targy[k] >= 0 && s.var[0] === 0 && s.csap[0] > TIMING.csap + 0.05 && !s.kesz[0] && sorozat !== `${s.ir}${s.menet}${k}`) {
          sorozat = `${s.ir}${s.menet}${k}`;
          const mi = s.targy[k], kell = s.kell[0].includes(mi);
          g.w.act(0, 'tap', 0);
          const u = g.state();
          assert.equal(u.targy[k], -1);
          assert.equal(u.reteg[0].at(-1), mi);
          assert.equal(u.kell[0].length, s.kell[0].length - (kell ? 1 : 0));
          if (kell) { jo++; assert.equal(u.var[0], 0); } else { rossz++; if (mi === EGER) eger++; assert.equal(u.var[0], mi === EGER ? TIMING.eger : TIMING.rossz); g.w.act(0, 'tap', 0); assert.equal(g.state().reteg[0].length, u.reteg[0].length); }
        }
      });
    }
    assert.ok(jo > 20 && rossz > 20 && eger > 3, `${jo} ${rossz} ${eger}`);
  });

  test('pont: jó réteg +1, rossz -1, sosem 0 alatt, a kész szendvics 3, 2, 1, az utolsó menet dupla; a professzor a legjobbat viszi, a legrosszabbat dobja ki', () => {
    for (let seed = 1; seed <= 21; seed++) {
      const n = 4 + seed % 3, g = game(seed, n), ossz = Array(n).fill(0);
      let volt = '';
      const { scores } = play(g, (s) => {
        if (s.phase === 'bir' && volt !== 'bir') {
          const p = ossz.map((_, i) => Math.max(0, s.reteg[i].length - 2 * (s.reteg[i].length - (RETEG - s.kell[i].length))) + (KESZ[s.kesz[i] - 1] ?? 0));
          assert.equal(p[s.jo], Math.max(...p));
          assert.equal(p[s.rossz], Math.min(...p));
          p.forEach((x, i) => { ossz[i] += x * SZORZO[s.menet - 1]; });
        }
        volt = s.phase;
      });
      assert.deepEqual(scores.slice(0, n), ossz);
    }
  });

  test('a késve érkező nyomás oda számít, ahol a tárgy a gomb megnyomásakor volt; a rés semmit nem ér', () => {
    const g = game(3, 4, 4), r = g.w.rules as unknown as Futoszalag;
    let kesz = false, ures = false;
    play(g, (s) => {
      if (s.phase !== 'fut' || s.t < 1) return;
      s = structuredClone(s);
      const k = elotte(s, 0), kozep = s.targy.every((_, j) => tav(targyS(j, 4, s.ut) - allomas(s.all[0], 4)) > 0.485 * HOSSZ / 8);
      if (!ures && kozep) { ures = true; r.press(0, 'tap', 0); assert.equal(g.state().reteg[0].length, s.reteg[0].length); return; }
      if (ures && !kesz && s.csap[0] > 0.5 && k < 0 && s.var[0] === 0) {
        // 0,2 mp-cel ezelőtt pont előtte volt valami.
        const regen = s.ut - s.v * 0.2, j = s.targy.findIndex((mi, q) => mi >= 0 && tav(targyS(q, 4, regen) - allomas(s.all[0], 4)) < 0.05);
        if (j >= 0) { kesz = true; r.press(0, 'tap', 0.2); assert.equal(g.state().reteg[0].at(-1), s.targy[j]); }
      }
    });
    assert.ok(kesz && ures);
  });

  test('a második menet előtt, és csak ott, DUPLA! látszik; a szalag sorozatonként gyorsul', () => {
    for (const n of [2, 4, 6]) {
      const g = game(n, n), duplak = new Set<number>(), v: number[] = [], eleje: number[] = [];
      let elozo = '';
      play(g, (s) => {
        if (g.w.rules!.count === 4) { duplak.add(s.menet); assert.equal(s.phase, 'be'); assert.equal(s.t, 0, 'a tárgyak csak a felirat után pottyannak'); } else assert.ok(!g.w.rules!.count);
        if (s.phase === 'fut') { if (elozo !== 'fut') v.push(0); v[v.length - 1] = Math.max(v[v.length - 1], Math.abs(s.v)); }
        if (elozo !== s.phase && s.phase === 'be') eleje.push(s.menet);
        elozo = s.phase;
      });
      assert.deepEqual([...duplak], [2]);
      v.forEach((x, i) => { if (i % SOROZAT) assert.ok(x > v[i - 1] * 1.1, `${v}`); });
      assert.ok(v[5] > v[2] && eleje.length === MENETEK * SOROZAT);
    }
  });

  test('aki kész, több hozzávalót nem vehet el', () => {
    let falatok = 0, eger = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const g = game(seed, 5, 1), r = g.w.rules as unknown as { elotte(slot: number, ut: number): number };
      let legutobb = -99, t = 0;
      play(g, (s) => {
        t += DT;
        if (s.phase !== 'fut') return;
        s = structuredClone(s);
        const k = r.elotte(0, s.ut), kesz = s.kesz[0] > 0;
        assert.equal(!g.w.controls(0).buttons.length, kesz);
        if (k < 0 || s.var[0] > 0 || (!kesz && !s.kell[0].includes(s.targy[k]))) return;
        g.w.act(0, 'tap', 0);
        const u = g.state();
        if (!kesz) return;
        falatok++; assert.deepEqual(u.targy,s.targy); assert.deepEqual(u.reteg[0],s.reteg[0]);
      });
    }
    assert.ok(falatok > 12, `${falatok} ${eger}`);
  });

  test('két fővel is össze lehet rakni a szendvicset', () => {
    let kesz = 0;
    for (let seed = 1; seed <= 30; seed++) play(game(seed, 2), (s) => { if (s.phase === 'bir' && s.t < DT * 1.5) kesz += s.kesz.filter((k) => k > 0).length; });
    assert.ok(kesz > 12, `${kesz} a 120-ból`); // A javítás előtt 100 menetből 2.
  });

  test('aki menet közben jön, a következő menetben ül le, addig nem látszik; aki elmegy, annak a széke eltűnik', () => {
    const g = game(4, 4);
    for (let i = 0; i < 300; i++) g.w.step(DT);
    g.w.resetSlot(4); g.w.seats[1].out = true; g.w.step(DT);
    assert.equal(g.state().all[4], -1); assert.ok(g.w.actors[4].y < -10); g.w.act(4, 'tap', 0);
    let volt = false;
    play(g, (s) => { if (s.menet < 2 || volt || s.phase !== 'fut') return; volt = true; assert.equal(s.n, 4); assert.equal(s.all[1], -1); assert.deepEqual([...s.all].filter((a) => a >= 0).sort(), [0, 1, 2, 3]); assert.ok(g.w.actors[4].y > 0); });
    assert.ok(volt && g.w.seats[4].score > 0);
  });

  test('aki semmit sem csinál vagy folyton nyomkod, szinte sosem nyer', () => {
    for (const nyom of [false, true]) {
      let gyoz = 0;
      for (let seed = 1; seed <= 40; seed++) { const g = game(seed, 4, 1), { scores } = play(g, () => { if (nyom) g.w.act(0, 'tap', 0); }, 1 / 30); if (scores[0] === Math.max(...scores)) gyoz++; }
      assert.ok(gyoz <= 5, `${nyom}: ${gyoz}`);
    }
  });

  test('a hurok zárt, a kifelé mutató irány egységnyi, és az állomások egyenlő távra vannak', () => {
    for (let s = 0; s < HOSSZ; s += 0.1) { const a = pont(s), b = pont(s + 0.1); assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.1) < 0.002); assert.ok(Math.abs(Math.hypot(a.nx, a.nz) - 1) < 1e-9); }
    for (const n of [2, 3, 4, 5, 6]) for (let k = 0; k < n; k++) assert.ok(Math.abs(allomas(k + 1, n) - allomas(k, n) - HOSSZ / n) < 1e-9);
  });
  test('tizenkét étel van, menetenként hét az étlapon, és egy meccsen mind sorra kerülhet', () => {
    assert.equal(ETELEK.length, 12); const osszes = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const menetek = [new Set<number>(), new Set<number>()];
      play(game(seed, 5), (s) => { for (const k of [...s.kell.flat(), ...s.targy]) if (k >= 0 && k !== EGER && k !== SZEM) menetek[s.menet - 1].add(k); });
      for (const m of menetek) { assert.ok(m.size <= ETLAP && m.size >= RETEG, `${m.size}`); m.forEach((k) => osszes.add(k)); }
      assert.ok([...menetek[1]].filter((k) => !menetek[0].has(k)).length >= 3, 'a második menet étlapja más');
    }
    assert.deepEqual([...osszes].sort((a, b) => a - b), ETELEK);
  });
});
