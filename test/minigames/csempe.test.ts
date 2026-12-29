import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { ut, type Fajta } from '../../src/minigames/csempe/bot.ts';
import { atjarhato, palya, szomszed } from '../../src/minigames/csempe/palya.ts';
import { BIR, CELPONT, Csempe, MENETEK, PIRULA, SZORZO, TIMING } from '../../src/minigames/csempe/rules.ts';
import { hanyas, N, OSZLOP, SAV, type CsempeState } from '../../src/minigames/csempe/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import { World } from '../../src/server/world.ts';
import { latszik, MUTATOK } from '../../src/minigames/csempe/state.ts';

const DT = 1 / 60;
function game(seed: number, n = 4, humans = 0, fajta?: (slot: number) => Fajta) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= n; if (i < humans) w.setBot(i, false); });
  w.setMode('csempe');
  if (fajta) { w.rules = new Csempe((w.rules as unknown as { arena: Arena }).arena, fajta) as World['rules']; w.actors.forEach((_, i) => w.rules!.spawn!(i)); }
  return { w, r: w.rules as unknown as Csempe, state: () => w.extra() as CsempeState };
}
type Game = ReturnType<typeof game>;
const run = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) g.w.step(DT); };
/** Az első menet rajtjáig, csupa jó csempével, pirula nélkül. A 0. és az 1. játékos a 2. sávban áll. */
function rajt(seed = 1): Game {
  const g = game(seed, 2, 2);
  while (g.state().phase !== 'megy') g.w.step(DT);
  g.r.jo.fill(true); g.r.pirula = [];
  g.r.bab[0].s = g.r.bab[1].s = 2;
  return g;
}
/** A kar egy képernyő szerinti irányban: 0 jobbra, 90 felfelé. */
const huz = (g: Game, fok: number, ero = 1, slot = 0) => g.w.setMove(slot, Math.cos(fok * Math.PI / 180) * ero, -Math.sin(fok * Math.PI / 180) * ero);
const pocc = (g: Game, fok: number, slot = 0, utana = 0.35) => { huz(g, fok, 1, slot); run(g, 0.05); huz(g, 0, 0, slot); run(g, utana); };
const jel = (g: Game, c: number, s: number) => g.state().tiles[hanyas(c, s)];

describe('csempe: Csempejárat', () => {
  test('2-6 fővel is véget ér, mediánban 55-75 mp alatt, és az első beérkező sosem vár 8 mp-nél többet', () => {
    const times: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const g = game(seed, 2 + seed % 5);
      let t = 0, elso = -1, volt = 0;
      for (; !g.w.done; t += DT) {
        g.w.step(DT);
        const s = g.state();
        if (s.phase === 'megy') { if (elso < 0 && s.hol.includes('c')) elso = s.t; volt = s.t; } else { if (elso >= 0) assert.ok(volt - elso <= 8, `${volt - elso} mp várakozás`); elso = -1; }
        assert.ok(t < 85);
      }
      for (const a of g.w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vy + a.vz + a.angle));
      times.push(t);
    }
    const m = times.sort((a, b) => a - b)[30];
    assert.ok(m > 55 && m < 75, `medián ${m}`);
  });
  test('pálya: bármelyik jó csempe nélkül is van út, egyenes végig sosem jó, a pirula zsákutca végén, elérhető helyen van', () => {
    const rng = new Rng(5);
    for (let k = 0; k < 150; k++) {
      const { pirula: db } = MENETEK[k % 3], p = palya(rng, db), jok = p.jo.flatMap((j, i) => (j ? [i] : []));
      for (const i of jok) assert.ok(atjarhato(p.jo, i));
      assert.ok(jok.length > N * 0.4 && jok.length < N * 0.65, `${jok.length} jó csempe`);
      for (let s = 0; s < SAV; s++) assert.ok(Array.from({ length: OSZLOP }, (_, c) => p.jo[hanyas(c, s)]).filter((j) => !j).length >= 3);
      assert.equal(new Set(p.pirula).size, db);
      for (const i of p.pirula) {
        assert.ok(p.jo[i] && ut(-1, 0, (q) => (p.jo[q] ? 1 : Infinity), i).d >= 0);
        assert.ok(szomszed(i).filter((q) => p.jo[q]).length <= 2, 'kitérő, nem főút');
      }
    }
  });
  test('a kar iránya a képen látszó irány, pontatlanul húzva is', () => {
    for (const [fok, dc, ds] of [[0, 1, 0], [90, 0, -1], [180, -1, 0], [270, 0, 1]]) for (const ferde of [-35, -15, 0, 15, 35]) {
      const g = rajt(), b = g.r.bab[0];
      b.c = 3;
      pocc(g, fok + ferde);
      assert.deepEqual([b.c - 3, b.s - 2], [dc, ds], `${fok}+${ferde} fok`);
    }
  });
  test('egy húzás pontosan egy csempe, tartva egyenletesen ismétel, és a billegő vagy a karon körbeérő ujj nem lép mellé', () => {
    const g = rajt(), b = g.r.bab[0];
    pocc(g, 0, 0, 1);
    assert.equal(b.c, 0);
    for (let i = 0; i < 90; i++) { huz(g, 48 * Math.sin(i)); g.w.step(DT); }
    huz(g, 0, 0); run(g, 0.3);
    assert.deepEqual([b.c, b.s], [2 + Math.floor((1.5 - TIMING.elso) / TIMING.ismet), 2]);
    // Az átlóról induló, aztán jobbra beálló húzás jobbra lép, felfelé nem.
    const h = rajt(), a = h.r.bab[0];
    huz(h, 47); run(h, 0.04); huz(h, 20); run(h, 0.2); huz(h, 0, 0); run(h, 0.3);
    assert.deepEqual([a.c, a.s], [0, 2]);
    // Az átlós, villámgyors pöccintés sem vész el.
    huz(h, 44); run(h, 0.03); huz(h, 0, 0); run(h, 0.3);
    assert.deepEqual([a.c, a.s], [1, 2]);
  });
  test('a lépés közben kért irány nem vész el', () => {
    const g = rajt(), b = g.r.bab[0];
    huz(g, 0); run(g, 0.05); huz(g, 0, 0); run(g, 0.03); huz(g, 90); run(g, 0.05); huz(g, 0, 0); run(g, 0.5);
    assert.deepEqual([b.c, b.s], [0, 1]);
  });
  test('rossz csempe: remeg, foglyul ejt, beszakad; az áldozat a ládából mászik vissza a rajtra, a csempe visszanő', () => {
    const g = rajt(), b = g.r.bab[0];
    g.r.jo[hanyas(1, 2)] = false;
    pocc(g, 0);
    assert.equal(jel(g, 0, 2), '0');
    pocc(g, 0, 0, 0.25);
    assert.equal(jel(g, 1, 2), '!');
    huz(g, 180); run(g, 0.4); huz(g, 0, 0);
    assert.equal(b.hol, 'z', 'remegés közben már nem lehet továbbszaladni');
    assert.equal(jel(g, 1, 2), 'x');
    run(g, TIMING.merul + TIMING.maszik + 0.1);
    assert.deepEqual([b.hol, b.c], ['r', -1]);
    run(g, 1.2);
    assert.equal(jel(g, 1, 2), '.');
  });
  test('a jó csempe két lépést bír: színes, megreped, a harmadiktól leszakad; aki azonnal továbblép, megússza, aki áll rajta, zuhan', () => {
    for (const megall of [false, true]) {
      const g = rajt(), i = hanyas(0, 2);
      pocc(g, 0);
      assert.equal(jel(g, 0, 2), '0');
      pocc(g, 0, 1);
      assert.equal(jel(g, 0, 2), 'a'); assert.deepEqual([g.r.bab[0].szinez, g.r.bab[1].szinez], [1, 0], 'csak az első kap érte pontot');
      pocc(g, 0, 1);
      // A harmadik lépés: a 0. játékos kimegy és visszalép rá.
      g.r.bab[0].c = 0; pocc(g, 90); pocc(g, 270, 0, 0.2);
      assert.equal(g.r.lepes[i], BIR + 1); assert.equal(jel(g, 0, 2), '!');
      if (!megall) pocc(g, 90);
      run(g, TIMING.recseg);
      assert.equal(g.r.bab[0].hol, megall ? 'z' : 'r'); assert.equal(jel(g, 0, 2), 'x');
      run(g, TIMING.vissza + 0.1);
      assert.deepEqual([jel(g, 0, 2), g.r.lepes[i]], ['.', 0], 'tiszta lappal nő vissza');
    }
  });
  test('a pirula azonnal 3 pont annak, aki először odaér, és csak egyszer', () => {
    const g = rajt();
    g.r.pirula = [hanyas(0, 2)];
    pocc(g, 0); pocc(g, 0, 1);
    assert.deepEqual(g.w.seats.slice(0, 2).map((s) => s.score), [PIRULA, 0]);
    assert.deepEqual(g.state().pirula, []);
  });
  test('pont: elsőként lépett csempe, beérés és pirula, az utolsó menetben minden dupla; előtte, és csak ott, DUPLA! látszik', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const n = 2 + seed % 5, g = game(seed, n), duplak = new Set<number>(), ossz = g.w.seats.map(() => 0); let volt = '';
      while (!g.w.done) {
        g.w.step(DT); const s = g.state();
        if (g.w.rules!.count === 4) { duplak.add(s.round); assert.equal(s.phase, 'be'); }
        if (volt !== 'vege' && s.phase === 'vege') {
          g.r.bab.forEach((b, i) => { ossz[i] += SZORZO[s.round] * (b.szinez + PIRULA * b.falt + (b.hely >= 0 ? CELPONT[b.hely] ?? 0 : 0)); });
          assert.deepEqual(g.w.seats.map((x) => x.score), ossz);
        }
        volt = s.phase;
      }
      assert.deepEqual([...duplak], [MENETEK.length - 1]);
    }
  });
  test('az omlás előtt még egyszer felvillannak a jó csempék, máskor menet közben soha; az első beérkező előrehozza az omlást', () => {
    for (const hamar of [false, true]) {
      const g = game(2, 4, 4); let volt = 0, elso = -1;
      while (g.state().phase !== 'megy') g.w.step(DT);
      if (hamar) { g.r.bab[0].c = OSZLOP - 1; g.r.lep(0, 0); }
      for (let t = 0; t < TIMING.omlik + 3; t += DT) {
        const s = g.state();
        if (s.phase !== 'megy') break;
        if (s.tiles.includes('#')) { volt++; if (elso < 0) elso = s.t; [...s.tiles].forEach((j, i) => { if (j === '#') assert.ok(g.r.jo[i]); else if (j === '.') assert.ok(!g.r.jo[i]); }); }
        g.w.step(DT);
      }
      assert.ok(Math.abs(volt * DT - TIMING.mento) < 0.05, `${volt}`);
      if (hamar) assert.ok(elso > 0 && elso < 2); else assert.ok(Math.abs(elso - TIMING.omlik + TIMING.mentoElott) < 0.05, `${elso}`);
    }
  });
  test('az omlás után hátralépve a lyukba esik, a láthatatlan csempéért nem kap pontot', () => {
    const g = rajt(), b = g.r.bab[0];
    b.c = 1;
    run(g, TIMING.omlik + TIMING.sor + 0.02);
    assert.equal(jel(g, 0, 2), 'x');
    pocc(g, 180, 0, 0.22);
    assert.equal(b.hol, 'z'); assert.equal(b.szinez, 0);
  });
  test('hat fővel az ötödik és a hatodik beérkező is kap pontot a célért', () => {
    const g = game(6, 6, 6);
    while (g.state().phase !== 'megy') g.w.step(DT);
    g.r.bab.forEach((b, i) => { b.c = OSZLOP - 1; g.r.lep(i, 0); });
    run(g, TIMING.lep + 0.1);
    assert.equal(g.state().phase, 'vege');
    assert.deepEqual(g.w.seats.map((s) => s.score).sort(), [1, 1, 1, 2, 3, 4]);
  });
  test('a rajt előtti nyomás nem lép; aki a rajton marad, az omlásnál kiesik, és nem kap pontot', () => {
    const g = game(3, 2, 2);
    for (let i = 0; i < 90; i++) { huz(g, 0); g.w.step(DT); }
    assert.equal(g.r.bab[0].c, -1); huz(g, 0, 0);
    while (g.state().phase !== 'vege') g.w.step(DT);
    assert.equal(g.state().hol.slice(0, 2), 'll');
    while (!g.w.done) g.w.step(DT);
    assert.ok(g.w.seats.every((s) => s.score === 0));
  });
  test('kilépő és menet közben érkező játékossal is lemegy, az érkező a ládából mászik ki', () => {
    const g = rajt(5);
    g.w.resetSlot(4); g.w.seats[1].out = true; g.w.step(DT);
    assert.equal(g.state().hol[4], 'l'); assert.equal(g.state().hol[1], '-');
    run(g, TIMING.maszik + 0.1); assert.equal(g.state().hol[4], 'r');
    let t = 0; while (!g.w.done) { g.w.step(DT); t += DT; assert.ok(t < 85); }
    assert.ok(g.w.seats[4].score > 0 && g.w.seats[1].score === 0);
  });
  test('egyik vak taktika sem jár jól: sem a másokat követő, sem a vakon futó, és a csak pirulázó sem nyer mindig; holtverseny ritka', () => {
    const K = 60, eredmeny = (f: Fajta) => {
      let nyert = 0, ove = 0, tobbi = 0, holt = 0;
      for (let seed = 1; seed <= K; seed++) {
        const ki = seed % 4, g = game(seed, 4, 0, (s) => (s === ki ? f : 'atlag'));
        while (!g.w.done) g.w.step(DT);
        const p = g.w.seats.slice(0, 4).map((s) => s.score), max = Math.max(...p);
        ove += p[ki]; tobbi += (p.reduce((a, b) => a + b, 0) - p[ki]) / 3;
        if (p[ki] === max) nyert++;
        if (p.filter((x) => x === max).length > 1) holt++;
      }
      return { nyert: nyert / K, arany: ove / tobbi, holt: holt / K };
    };
    const koveto = eredmeny('koveto'), vak = eredmeny('vak'), moho = eredmeny('moho');
    if (process.env.MERES) console.log({ koveto, vak, moho });
    assert.ok(koveto.nyert < 0.06 && koveto.arany < 0.4, JSON.stringify(koveto));
    assert.ok(vak.nyert < 0.1 && vak.arany < 0.6, JSON.stringify(vak));
    assert.ok(moho.nyert < 0.5, JSON.stringify(moho));
    for (const e of [koveto, vak, moho]) assert.ok(e.holt < 0.12, `${e.holt}`);
  });
});

test('csempe: a bemutató menetenként más, és mindegyik minden csempét megmutat legalább 0,6 mp-ig', () => {
  MUTATOK.forEach((m, mod) => MENETEK.forEach(({ mutat }) => {
    for (let c = 0; c < OSZLOP; c++) for (let s = 0; s < SAV; s++) {
      let ideig = 0; for (let k = 0; k < 1; k += 0.005) if (latszik(mod, k, c, s)) ideig += 0.005 * mutat * m.szor;
      assert.ok(ideig > 0.6, `${m.nev} ${c} ${s} ${ideig}`);
    }
  }));
  for (let seed = 1; seed <= 6; seed++) {
    const w = new World(seed); w.setMode('csempe'); const sor: number[] = [];
    while (!w.done) { const s = w.extra() as CsempeState; sor[s.round] = s.mod; if (s.phase === 'megy' && s.t < 1) assert.ok(!s.tiles.includes('_')); w.step(1 / 60); }
    assert.equal(sor[0], 0); assert.equal(new Set(sor).size, 3);
  }
});
