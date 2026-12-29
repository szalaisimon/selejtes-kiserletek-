import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ASZ, ATLAG, type Ugyesseg } from '../../src/minigames/donto/bot.ts';
import { DARAB, Donto, furge, JELZES } from '../../src/minigames/donto/rules.ts';
import { alatta, CSAP, DARAB_Y, ERKELY, GEPEK, HALF_X, MAXELET, MEZO, mezoX, mezoZ, OSZLOP, SOR, type DontoState } from '../../src/minigames/donto/state.ts';
import { World } from '../../src/server/world.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
function game(seed: number, lives: number[], humans = 0) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= lives.length; if (i < humans) w.setBot(i, false); });
  w.lives = lives.concat(Array(6 - lives.length).fill(4));
  w.setMode('donto');
  // A bemelegítést külön teszt nézi, itt minden a rajt után kezdődik.
  (w.rules as unknown as Donto).bemutato.atugor();
  return { w, state: () => w.extra() as DontoState };
}
type Game = ReturnType<typeof game>;
/** Lejátssza, és minden lépés után megnézi. */
function play(g: Game, look?: (s: DontoState, e: WorldEvent[]) => void): { t: number; events: WorldEvent[]; scores: number[] } {
  const events: WorldEvent[] = [];
  let t = 0;
  while (!g.w.done) { const e = g.w.step(DT); t += DT; events.push(...e); look?.(g.state(), e); assert.ok(t < 150, 'nem ér véget'); }
  return { t, events, scores: g.w.seats.map((s) => s.score) };
}
/** Más ügyességű botokkal játszik. */
function skill(g: Game, u: Ugyesseg): Game {
  const old = g.w.rules as unknown as { arena: Arena };
  const uj = new Donto(old.arena, u);
  uj.bemutato.atugor();
  g.w.rules = uj as World['rules'];
  return g;
}
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

describe('donto: Selejtező', () => {
  test('bemelegítés: előbb a szalag, aztán a három gép egyenként, életvesztés nélkül, a 3-2-1 alatt nyugalom', () => {
    for (const proba of [false, true]) {
      const w = new World(5);
      w.lives.fill(3); w.setMode('donto', proba);
      const r = w.rules as unknown as Donto, latott = new Map<string, Set<string>>();
      let k = 0;
      for (; r.bemutato.fut && k < 60 * 60; k++) {
        w.step(DT);
        const s = w.extra() as DontoState, van = { pres: !!s.pres, kar: !!s.kar.v || s.kar.k !== null, trutyi: !!s.trutyi };
        if (!s.bemutato) break;
        const megy = Object.entries(van).filter(([, v]) => v).map(([id]) => id);
        assert.ok(megy.length <= 1);
        if (s.bemutato.n === s.bemutato.db) assert.deepEqual(megy, []);
        for (const id of megy) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
        assert.ok(s.bemutato.mit.length <= 56);
        assert.equal(s.t, 0); assert.deepEqual(s.lives, Array(6).fill(3));
      }
      assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['pres', 'PRÉS'], ['kar', 'KAR'], ['trutyi', 'TRUTYI']]);
      assert.ok(k / 60 > 25 && k / 60 < 36, `${k / 60} mp`);
      let utana = 0;
      while (proba && !w.done) { w.step(DT); utana += DT; assert.ok(utana < 25); }
      if (proba) assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
    }
  });
  test('1-9 élettel, 2-6 fővel 100 magon: 60-110 mp a közepe, mindig véget ér, NaN nincs', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      const lives = [[9, 5, 4, 3, 3, 2], [9, 4, 3, 2], [9, 7, 5, 4, 2], [9, 1], [1, 1, 1], [9, 9, 9, 9, 9, 9]][seed % 6];
      const g = game(seed, lives), { t } = play(g);
      assert.equal(g.state().win.length, 1);
      assert.deepEqual(g.state().win, g.state().lives.flatMap((n, i) => n > 0 ? [i] : []));
      for (const a of g.w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vz + a.angle));
      if (seed % 6 < 3) times.push(t);
    }
    assert.ok(median(times) > 62 && median(times) < 100, `medián ${median(times)}`);
    assert.ok(times.filter((t) => t > 115).length < times.length * 0.07);
  });
  test('kilenc élettel többnyire nyersz, de a meccs nem lefutott', () => {
    let won = 0, last = 0;
    for (let seed = 1; seed <= 80; seed++) { const { scores } = play(game(seed, seed % 2 ? [9, 5, 4, 2] : [9, 3, 3, 3])); if (scores[0] === 3) won++; if (scores[3] === 3) last++; }
    assert.ok(won > 80 * 0.5 && won < 80 * 0.8, `éllovas ${won} / 80`);
    assert.ok(last > 0, 'a leghátsónak is van esélye');
  });
  test('kilenc élet marad kilenc, a rossz szám is érvényes lesz, és a nehéz csak kicsit lassabb', () => {
    assert.deepEqual(game(1, [12, 15, 0, NaN, 1, -3]).state().lives, [12, MAXELET, 1, 1, 1, 1]);
    assert.equal(MAXELET, 12);
    assert.equal(furge(4), 1);
    for (let n = 1; n < 9; n++) assert.ok(furge(n) > furge(n + 1));
    assert.ok(furge(9) > 0.88 && furge(1) < 1.2);
  });
  test('mindig van kiút: aki időben mozdul, egy percig szinte sosem sérül', () => {
    let hits = 0, veszely = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const g = skill(game(seed, [9, 9, 9, 9]), ASZ);
      for (let i = 0; i < 60 * 60; i++) { hits += g.w.step(DT).filter((e) => e.type === 'hit').length; }
      const { no } = g.w.rules as unknown as Donto;
      veszely += 4 * (no.pres + no.kar + no.trutyi);
    }
    assert.ok(hits / veszely < 0.02, `${hits} / ${veszely}`);
  });
  test('minden veszély jó előre látszik, először egyesével, és a présnél mindig van szomszédos biztos mező', () => {
    for (let seed = 1; seed <= 14; seed++) {
      let was: DontoState | null = null, fajta = new Set<string>(), ketto = false;
      play(game(seed, [7, 5, 4, 4]), (now) => {
        const s = structuredClone(now);
        if (s.phase === 'vege') return;
        if (s.pres && (!was?.pres || s.pres.k > was.pres.k)) {
          assert.ok(s.pres.k >= JELZES - 0.03);
          for (let c = 0; c < OSZLOP; c++) assert.ok([c - 1, c, c + 1].some((d) => d >= 0 && d < OSZLOP && [0, 1].some((r) => !(s.pres!.m >> (d + r * OSZLOP) & 1))));
        }
        if (s.kar.k !== null && was?.kar.k == null) assert.ok(s.kar.k >= JELZES - 0.03);
        if (s.trutyi && !was?.trutyi) assert.ok(s.trutyi.k >= JELZES - 0.03);
        const megy = [s.pres && 'pres', (s.kar.v || s.kar.k !== null) && 'kar', s.trutyi && 'trutyi'].filter(Boolean) as string[];
        for (const m of megy) fajta.add(m);
        assert.ok(megy.length <= 2);
        if (megy.length === 2) { ketto = true; assert.equal(fajta.size, 3, 'átfedés csak azután, hogy mind bemutatkozott'); }
        was = s;
      });
      assert.ok(ketto);
    }
  });
  test('egy találat egy élet, utána 1,5 mp védettség; a pont a kiesés sorrendje', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = game(seed, [4, 4, 4, 4, 4]), last = Array(6).fill(-9), out: number[] = [];
      let t = 0, was = [...g.state().lives];
      const { scores } = play(g, (s, events) => {
        t += DT;
        for (const e of events) {
          if (e.type === 'out') out.push(e.slot);
          if (e.type !== 'hit') continue;
          assert.ok(t - last[e.slot] > 1.45, 'védett volt');
          last[e.slot] = t;
          const plusz = events.filter((o) => o.type === 'score' && o.slot === e.slot).length;
          assert.ok(s.lives[e.slot] === was[e.slot] - 1 + plusz || (s.lives[e.slot] === 1 && was[e.slot] === 1));
        }
        was = [...s.lives];
      });
      for (let i = 1; i < out.length; i++) assert.ok(scores[out[i]] >= scores[out[i - 1]]);
    }
  });
  test('ha az utolsók egyszerre veszítenék el az utolsó életüket, mind bent maradnak', () => {
    const g = game(3, [1, 1], 2);
    let egyszerre = false;
    for (let i = 0; i < 60 * 20 && !egyszerre && !g.w.done; i++) {
      // Egymás mellett állnak egy lecsapó mezőben.
      const { pres } = g.state(), n = pres ? Array.from({ length: OSZLOP * SOR }, (_, k) => k).find((k) => pres.m >> k & 1)! : 2;
      for (const s of [0, 1]) { const a = g.w.actors[s]; a.x = (n % OSZLOP - 2) * 3.4; a.z = (Math.floor(n / OSZLOP) - 0.5) * 3.4 + s * 0.5; }
      egyszerre = g.w.step(DT).filter((e) => e.type === 'hit').length === 2;
    }
    assert.ok(egyszerre);
    assert.deepEqual(g.state().lives.slice(0, 2), [1, 1]);
    assert.equal(g.state().phase, 'megy');
  });

  /** Csendes pálya: gépek nélkül, a megadott helyeken álló emberekkel. */
  const csendes = (lives: number[], hol: [number, number][]) => {
    const g = game(9, lives, lives.length), r = g.w.rules as unknown as Pick<Donto, 'pres' | 'darabok'> & { kovetkezo: number };
    while (g.state().phase === 'be') g.w.step(DT);
    r.pres = null;
    const allj = () => hol.forEach(([x, z], i) => { const a = g.w.actors[i]; if (g.state().lives[i] > 0 && a.stun <= 0) { a.x = x; a.z = z; a.vx = a.vz = 0; } });
    const step = (n: number, each?: (e: WorldEvent[]) => void) => { for (let k = 0; k < n; k++) { r.kovetkezo = 99; allj(); const e = g.w.step(DT); each?.(e); } };
    /** Ráejti a prést az adott helyen álló emberre. */
    const uss = (slot: number) => { const n = Array.from({ length: OSZLOP * SOR }, (_, k) => k).find((k) => Math.abs(mezoX(k) - hol[slot][0]) < MEZO / 2 && Math.abs(mezoZ(k) - hol[slot][1]) < MEZO / 2)!; r.pres = { m: 1 << n, k: DT / 2, warn: 1 }; step(1); };
    return { g, r, step, uss, hol };
  };
  test('a szomszédos présfejek közötti vonal veszélyes, csak a szabad szél elnéző', () => {
    const fej = 1 << 2, par = fej | (1 << 7);
    assert.equal(alatta(fej, 0, -0.1), false);
    assert.equal(alatta(par, 0, 0), true);
    assert.equal(alatta(par, 0, 0.1), true);
    assert.equal(alatta(fej | (1 << 3), MEZO / 2, -1), true);
    assert.equal(alatta(par, MEZO / 2, 0), false);
    const { r, step, g } = csendes([3, 3], [[0, 0], [5, 0]]);
    r.pres = { m: par, k: DT / 2, warn: 1 };
    step(1);
    assert.deepEqual(g.state().lives.slice(0, 2), [2, 3]);
  });
  test('egyszerre kieshet mindkét ember, ha maradtak gépek', () => {
    const g = game(3, [1, 1, 9, 9], 2);
    while (g.state().phase === 'be') g.w.step(DT);
    g.w.actors[0].place(-1, 0, -1.7); g.w.actors[1].place(1, 0, -1.7);
    (g.w.rules as Donto).pres = { m: 1 << 2, k: DT / 2, warn: 1 };
    g.w.step(DT);
    assert.deepEqual(g.state().lives.slice(0, 2), [0, 0]);
    assert.equal(g.state().phase, 'megy'); play(g);
    assert.equal(g.state().lives.filter(n => n > 0).length, 1);
    assert.ok(g.state().win[0] >= 2);
  });
  test('a kiesett válthat szavazatot, a kiválasztott gép indul és a szavazás újra nyílik', () => {
    const {g, uss, r} = csendes([1, 9, 9], [[0, -1.7], [5, 1.7], [-5, 1.7]]);
    uss(0);
    const rules = g.w.rules as Donto;
    Object.assign(r, { pres: null, hanyadik: 3, kovetkezo: 0 });
    g.w.press(0, 'left', 1); g.w.press(0, 'right', 2); g.w.press(1, 'left', 1);
    assert.equal(g.w.controls(0).buttons[1].on, true);
    assert.deepEqual(g.state().szavazat.slice(0, 2), [1, -1]);
    g.w.step(DT); assert.ok(rules.kar.k !== null); assert.equal(g.state().szavazat[0], -1);
  });
  test('a régi időhatáron túl sincs győztes, amíg ketten élnek', () => {
    const {g, r, step} = csendes([1, 1], [[0, -1.7], [5, 1.7]]);
    Object.assign(r, { t: 151 }); step(1);
    assert.equal(g.state().phase, 'megy'); assert.deepEqual(g.state().win, []);
  });
  test('a letépett darabot el lehet kapni: +1 élet annak, aki odaér, de a felső határ fölé senki sem megy', () => {
    for (const elet of [2, MAXELET]) {
      const { g, r, step, uss, hol } = csendes([5, elet, 5], [[0, 1.7], [-3.4, -1.7], [6, -1.7]]);
      uss(0);
      assert.deepEqual(g.state().lives.slice(0, 3), [4, elet, 5]);
      assert.equal(r.darabok.length, 1);
      assert.equal(g.state().darabok[0].slot, 0);
      const plusz: WorldEvent[] = [];
      // A második mindig a darab alatt áll.
      for (let i = 0; i < 90 && r.darabok.length; i++) { const d = r.darabok[0]; hol[1] = [Math.max(-7, d.x), d.z]; if (d.t < DARAB.eres - DT) assert.equal(plusz.length, 0); step(1, (e) => plusz.push(...e.filter((o) => o.type === 'score'))); }
      assert.deepEqual(plusz.map((e) => [e.slot, e.points]), elet < MAXELET ? [[1, 1]] : []);
      assert.equal(g.state().lives[1], Math.min(MAXELET, elet + 1));
    }
  });
  test('amit senki sem kap el, azt a szalag a darálóba viszi, és nem marad ott örökre', () => {
    const { g, r, step, uss } = csendes([5, 5], [[3.4, 1.7], [6, -1.7]]);
    uss(0);
    let volt = r.darabok[0].x, lent = 0;
    step(60 * 8, () => { const d = r.darabok[0]; if (!d) return; assert.ok(d.x <= volt + 1e-9 && d.x > -HALF_X - 0.4); volt = d.x; if (d.y === DARAB_Y) lent++; });
    assert.ok(lent > 30, 'van idő utánamenni');
    assert.equal(r.darabok.length, 0);
    assert.deepEqual(g.state().lives.slice(0, 2), [4, 5]);
  });
  test('hajszál: aki a lecsapó fej mellett áll, jelzést kap, aki messze, az nem', () => {
    const { r, step } = csendes([5, 5], [[mezoX(6) + MEZO / 2 + 0.2, 1.7], [6.8, -1.7]]), ev: WorldEvent[] = [];
    r.pres = { m: 1 << 6, k: DT / 2, warn: 1 };
    step(1, (e) => ev.push(...e));
    assert.deepEqual(ev.filter((e) => e.type === 'safe' || e.type === 'hit').map((e) => [e.type, e.slot]), [['safe', 0]]);
  });
  test('aki menet közben ül be egy helyre, egy pillanatig védett; a távozó helye az erkélyen felszabadul', () => {
    const { g, step, uss, hol } = csendes([5, 1, 5], [[0, 1.7], [-3.4, 1.7], [6, -1.7]]), ules = (g.w.rules as unknown as { ules: ({ x: number } | null)[] }).ules;
    g.w.resetSlot(0);
    assert.ok(g.state().ved[0] >= 1.4);
    uss(0);
    assert.equal(g.state().lives[0], 5);
    uss(1);
    assert.equal(g.state().lives[1], 0);
    assert.ok(ERKELY.x.includes(ules[1]!.x));
    hol[1] = [0, 0];
    g.w.seats[1].out = true;
    step(1);
    assert.equal(ules[1], null);
    assert.equal(g.state().lives[1], -1);
  });
  test('nincs vak taktika: a tétlen, a sarokban álló és a folyton ugráló sem nyer négy élettel', () => {
    const taktika: ((g: Game, k: number) => void)[] = [() => {}, (g) => g.w.setMove(0, 1, 1), (g, k) => { const a = g.w.actors[0]; g.w.setMove(0, (1 - a.x) * 2, -a.z); if (k % 8 === 0) g.w.press(0, 'jump', k); }];
    for (const t of taktika) {
      let won = 0;
      for (let seed = 1; seed <= 12; seed++) { const g = game(seed, [4, 4, 4, 4], 1); let k = 0; if (play(g, () => t(g, k++)).scores[0] === 3) won++; }
      assert.ok(won <= 2, `${won} / 12`);
    }
  });
});
