import assert from 'node:assert/strict';
import { test } from 'node:test';
import { World } from '../../src/server/world.ts';
import { futas } from '../../src/minigames/kerek/phone.ts';
import { ALLO, BAJ, BANAN, CSERES, TURELEM, UTON, csuszos, jelzes, kioszt, lep, musor, type Tortenik } from '../../src/minigames/kerek/state.ts';
import { sikalas } from '../../src/minigames/mosoda/phone.ts';
import { HOP, LEAP, pace } from '../../src/minigames/beka/rules.ts';
import { ORIAS, GUMI, EGYEDI, INGA, LEBEG, celja, CSEL, DOB, JEG, VALTOZATOK, CSAPAS, athalad, blocks, band, ertek, korOf, needle, param, sweep } from '../../src/minigames/karate/state.ts';
import { guess, kibont as kibontSzel, MADARAK, optimum } from '../../src/minigames/csirke/flight.ts';
import { flight } from '../../src/minigames/csirke/rules.ts';
import { csomag, foltok, initial, kibont as kocsi, LAPOK, percent, SAR, vehicles } from '../../src/minigames/mosoda/state.ts';
import { measure } from '../../src/minigames/vagas/area.ts';
import { HOSSZUAK, kibont as kibontVagas, shape, type Polygon } from '../../src/minigames/vagas/shape.ts';

const ids = ['beka', 'kerek', 'karate', 'csirke', 'mosoda', 'vagas'];
function game(id: string, n = 2) {
  const w = new World(14);
  w.seats.forEach((s, i) => {
    s.bot = false;
    s.out = i >= n;
  });
  w.setMode(id);
  return w;
}
function advance(w: World, seconds: number) {
  for (let j = 0; j < Math.round(seconds * 60); j++) w.step(1 / 60);
}
const turn = (w: World, i = 0) => w.rules!.phoneTurn!(i);
const send = (w: World, i: number, v: number[], partial = false) => w.rules!.submit!(i, turn(w, i).of, v, partial);

test('négy álarc, öt menet, két átugrás, a követhető hely az utolsó pillanatban is 12 pontot ér', () => {
  const w = game('beka', 3);
  let pos = 0,
    jumps = 0,
    prev = '',
    n = 0;
  let lastPair = '', nagy = 0;
  const fajtak = new Set<number>(), diszek = new Set<number>();
  const swaps = [0, 0, 0, 0, 0];
  while (!w.done && n++ < 5400) {
    const s = w.extra()!;
    assert.ok(s.kind === 'beka');
    if (s.phase === 'show') pos = s.frog;
    if (s.phase === 'swap' && s.t === 0) {
      const pair = [s.from,s.to].sort().join();
      assert.deepEqual([...s.hova].sort(), [0, 1, 2, 3]); assert.equal(s.hova[s.from], s.to);
      const mind = s.hova.every((h, i) => h !== i);
      if (mind) { nagy++; assert.ok(s.fajta); } else if (swaps[s.round]) assert.notEqual(pair,lastPair);
      lastPair=mind ? '' : pair;
      fajtak.add(s.fajta); diszek.add(s.disz);
      swaps[s.round]++;
      pos = s.hova[pos];
    }
    if (s.phase === 'jump' && prev !== 'jump') {
      assert.equal(s.from, pos);
      pos = s.to;
      jumps++;
    }
    if (s.phase === 'pick' && s.t > 4.92 && s.t < 4.96) {
      assert.equal(s.frog, -1);
      assert.deepEqual(s.picks, []);
      w.press(0, (['v1', 'v2', 'v3', 'v4'] as const)[pos], n);
    }
    if (s.phase === 'pick' && s.t > 5.22 && s.t < 5.26) {
      const action = (['v1', 'v2', 'v3', 'v4'] as const)[pos];
      w.press(1, action, n, 0.3);
      w.press(2, action, n);
    }
    prev = s.phase;
    w.step(1 / 60);
  }
  assert.equal(jumps, 2);
  assert.deepEqual([...fajtak].sort(), [0, 1, 2], 'mindhárom keverés előkerül'); assert.equal(diszek.size, 5); assert.ok(nagy >= 8, `${nagy}`);
  assert.deepEqual(swaps, [4, 6, 8, 10, 12]);
  assert.equal(w.seats[0].score, 12);
  assert.equal(w.seats[1].score, 12);
  assert.equal(w.seats[2].score, 0);
});
test('béka: 0,39 mp-es cserével indul, menetenként gyorsul, de 0,27 mp alá sosem megy, és a hang az ugrással egyszerre szól', () => {
  assert.equal(pace(0), 0.39);
  for (let r = 1; r < 5; r++) assert.ok(pace(r) < pace(r - 1) && pace(r) >= 0.27);
  assert.ok(HOP.from < HOP.to && HOP.to < HOP.end);
  const w = game('beka', 3);
  let hopp = 0, loccs = 0;
  for (let j = 0; j < 5340 && !w.done; j++) {
    const ev = w.step(1 / 60), s = w.extra()!;
    assert.ok(s.kind === 'beka');
    for (const e of ev) {
      if (e.cue === 'hopp') { hopp++; assert.ok(Math.abs(s.t - (s.phase === 'jump' ? HOP.from : LEAP.from)) < 0.02); }
      if (e.cue === 'loccs') { loccs++; assert.ok(s.phase === 'reveal' && Math.abs(s.t - LEAP.from - LEAP.fly) < 0.02); }
    }
  }
  assert.equal(hopp, 2 + 5);
  assert.equal(loccs, 5);
});
test('a rossz láb pontosan 600 ms, a nyolcvanadik lépés csak egyszer zár', () => {
  const w = game('kerek');
  let answer: number[] = [];
  const pad = futas(turn(w), (v) => (answer = v), 'red');
  pad.tap!('left', 150);
  pad.tap!('left', 300);
  pad.tap!('right', 899);
  assert.equal(pad.sample!(899)[0], 1);
  pad.tap!('right', 900);
  assert.equal(pad.sample!(900)[0], 2);
  // Innen hibátlanul: a cserét követi, a banánnál megáll.
  const m = musor(turn(w).param, 0);
  let ms = 920,
    bal = true;
  while (!answer.length && ms < 20000) {
    if (!csuszos(m, ms)) {
      pad.tap!((kioszt(m, ms) === 1) === bal ? 'left' : 'right', ms);
      bal = !bal;
    }
    ms += 160;
  }
  assert.deepEqual(answer.slice(0, 5), [80, answer[1], 1, 900, 1]);
  assert.ok(answer[1] >= 13240 && answer[1] < 14300);
  const vege = answer;
  pad.tap!('left', ms + 200);
  assert.equal(answer, vege);
});
test('a csere mindenkinél egyszerre jön, a türelmi idő után a régi kiosztás botlás, a csel nem cserél', () => {
  const w = game('kerek', 6);
  assert.equal(new Set([0, 1, 2, 3, 4, 5].map((i) => turn(w, i).param)).size, 1);
  const musorok = [0, 1, 2].map(() => new Set<string>());
  for (let mag = 1; mag < 400; mag++)
    for (const round of [0, 1, 2]) {
      const m = musor(mag * 7717, round);
      assert.ok(m.some((e) => e.mi === 'csere') && (round > 0 || m[0].mi === 'csere')); musorok[round].add(m.map((e) => e.mi).join());
      assert.ok(m[0].at >= 4700 && m.at(-1)!.at < 18600 && jelzes(m[0]) === (round ? 1000 : 2000) && (round > 0 || m.length === 1), `${m.at(-1)!.at}`);
      assert.ok(m.every((e, i) => !i || e.at - m[i - 1].at >= 1900), 'két jelzés sosem ér egymásba');
    }
  assert.equal(musorok[0].size, 1); assert.ok(musorok[1].size >= 6 && musorok[2].size >= 12, `${musorok.map((x) => x.size)}`);
  const m: Tortenik[] = [{ at: 5000, mi: 'csere' }, { at: 8000, mi: 'csel' }];
  const v = [9, 4900, -1, 0, 0, 0]; // Az utolsó lépés bal volt.
  for (const d of [0, 30, 60, 100, 119, 120, TURELEM - 1])
    for (const gomb of [-1, 1]) assert.deepEqual(lep(v, gomb, 5000 + d, m).slice(0, 5), [10, 5000 + d, 1, 0, 0], `csere + ${d} ms: a régi és az új felirat szerint is jó`);
  assert.deepEqual(lep(v, 1, 5000 + TURELEM, m).slice(0, 5), [6, 4900, -1, 5000 + TURELEM + BAJ[CSERES], CSERES]);
  assert.equal(lep(v, -1, 5000 + TURELEM, m)[0], 10, 'csere után ugyanaz a hüvelykujj jön');
  assert.equal(kioszt(m, 8500), -1);
});
test('aki a cserét 300 ms-mal követi, nem botlik, és jóval előbb ér célba, mint aki vakon váltogat', () => {
  const futam = (mag: number, round: number, figyel: boolean) => {
    const m = musor(mag * 7919, round);
    let v = ALLO, gomb = 1, baj = 0;
    for (let ms = 300; ms < 20000 && v[0] < 80; ms += 160) {
      if (ms < v[3]) ms = v[3] + 150;
      const b = m.find((e) => e.mi === 'banan' && ms >= e.at && ms < e.at + BANAN);
      if (b) ms = b.at + BANAN + 150;
      gomb = figyel ? (v[2] === -1 ? 1 : -1) * kioszt(m, ms - 300) : -gomb;
      const uj = lep(v, gomb, ms, m);
      if (uj[3] > v[3]) baj++;
      v = uj;
    }
    return { ido: v[0] === 80 ? v[1] : 20000 + (80 - v[0]) * 160, baj };
  };
  let figyelo = 0, vak = 0, bajF = 0, bajV = 0;
  for (let mag = 1; mag <= 300; mag++) for (const round of [0, 1, 2]) {
    const a = futam(mag, round, true), b = futam(mag, round, false);
    figyelo += a.ido / 900; vak += b.ido / 900; bajF += a.baj; bajV += b.baj;
  }
  console.log(`figyelő ${figyelo.toFixed(0)} ms, ${(bajF / 900).toFixed(2)} baj; vak ${vak.toFixed(0)} ms, ${(bajV / 900).toFixed(2)} baj`);
  assert.equal(bajF, 0);
  assert.ok(vak - figyelo > 1500, `${vak} - ${figyelo}`);
});
test('banánnál állni kell, a kapkodás kipörget és visszagurít, a szerver a lehetetlen tempót elutasítja', () => {
  const m: Tortenik[] = [{ at: 5000, mi: 'banan' }],
    v = [20, 4800, 1, 0, 0, 0];
  assert.equal(lep(v, -1, 5000 + UTON - 1, m)[0], 21);
  assert.deepEqual(lep(v, -1, 5300, m), [20, 4800, 1, 6300, 3, 0]);
  assert.equal(lep(v, -1, 5000 + BANAN, m)[0], 21, 'aki megvárta, megy tovább');
  let gyors = ALLO, okos = ALLO;
  for (let j = 0; j < 40 && gyors[4] !== 2; j++) gyors = lep(gyors, j % 2 ? 1 : -1, 100 + j * 90, []);
  assert.equal(gyors[4], 2);
  assert.ok(gyors[0] > 10);
  for (let j = 0; j < 80; j++) okos = lep(okos, j % 2 ? 1 : -1, 100 + j * 135, []);
  assert.equal(okos[0], 80, 'másodpercenként hét lépés hibátlanul kitart');
  const w = game('kerek');
  advance(w, 5);
  send(w, 0, [70, 4900, 1, 0, 0, 0], true);
  assert.equal(turn(w).saved.length, 0);
  send(w, 0, [30, 4900, 1, 0, 0, 0], true);
  assert.equal(turn(w).saved[0], 30);
});
test('újratöltés után a futás ugyanonnan megy tovább, és a gépek hibáznak is, célba is érnek', () => {
  const w = game('kerek'), a = futas(turn(w), () => {}, 'red');
  a.tap!('left', 100); a.tap!('right', 260); a.tap!('right', 420);
  const b = futas({ ...turn(w), saved: a.sample!(500) }, () => {}, 'red');
  b.tap!('left', 900);
  assert.equal(b.sample!(900)[0], 2, 'a büntetés is megmaradt');
  b.tap!('left', 1020);
  assert.equal(b.sample!(1020)[0], 3);
  const bajok = new Set<number>();
  let cel = 0;
  for (let mag = 1; mag <= 12; mag++) {
    const g = new World(mag * 97);
    g.setMode('kerek');
    while (!g.done) {
      g.step(1 / 60);
      const s = g.extra()!;
      assert.ok(s.kind === 'kerek');
      for (const r of s.runners) { bajok.add(r[4]); if (s.phase === 'reveal' && r[0] === 80) cel++; }
    }
  }
  assert.ok(bajok.has(1) && bajok.has(3) && cel > 0);
});
test('a holtverseny nem oszt ingyen pontot, a kilépő nem ellenfél, a részeredmény nem célba érés', () => {
  const w = game('kerek', 5);
  advance(w, 15);
  send(w, 0, [80, 14000, 1, 0, 0, 0]);
  send(w, 1, [80, 14000, 1, 0, 0, 0]);
  send(w, 2, [80, 14500, -1, 0, 0, 0]);
  send(w, 3, [80, 14900, 1, 0, 0, 0]);
  w.seats[3].out = true;
  send(w, 4, [79, 12700, 1, 0, 0, 0], true);
  assert.equal(turn(w, 4).saved[0], 79);
  advance(w, 6);
  assert.deepEqual(
    w.seats.map((s) => s.score),
    [2, 2, 1, 0, 0, 0]
  );
});
test('jég, három rontás után kiesés, a gumi nem fagyaszt, a találat a kör anyaga szerint ér pontot', () => {
  assert.equal(blocks(0, 470), 2);
  assert.equal(blocks(0, 620), 1);
  assert.equal(blocks(0, 0), 0);
  assert.ok(band(9) < band(0) && sweep(9) < sweep(0));
  const w = game('karate');
  let pont = 0, rontas = 0;
  const korok: number[] = [];
  for (let i = 0; i < 10; i++) {
    while (turn(w).status === 'wait') advance(w, 1 / 60);
    const p = turn(w).param, cel = Math.round(athalad(i, p)[0]);
    korok.push(korOf(p));
    advance(w, cel / 1000);
    assert.equal(blocks(i, cel, p), 2);
    send(w, 0, [cel]);
    send(w, 1, [0]);
    advance(w, CSAPAS.ut - 0.05);
    assert.equal(w.seats[0].score, pont, 'a pont csak a becsapódáskor látszik');
    if (rontas < 3 && korOf(p) !== GUMI) rontas++;
    advance(w, 0.1);
    assert.equal(w.seats[0].score, (pont += ertek(p)[2]));
    advance(w, 0.6);
    assert.equal(w.seats[1].score, 0);
    if (i < 9) {
      while ((w.extra() as { phase: string }).phase === 'reveal') advance(w, 1 / 60);
      while (turn(w).status === 'wait') advance(w, 1 / 60);
      assert.equal(turn(w, 1).status, rontas === 3 ? 'out' : 'go');
    }
  }
  advance(w, 2);
  assert.ok(w.done);
});
test('karate: minden meccsben négy különböző egyedi kör van, előre látszik, mindenkinek ugyanaz, a végén óriástömb', () => {
  const latott = new Set<number>();
  for (let seed = 1; seed <= 30; seed++) {
    const w = new World(seed * 77);
    w.setMode('karate');
    const korok: number[] = [];
    for (let i = 0; i < 5340 && !w.done; i++) {
      const s = w.extra();
      assert.ok(s?.kind === 'karate');
      for (let j = 0; j < 6; j++) assert.equal(korOf(turn(w, j).param), s.kor);
      if (s.phase === 'active') {
        if (korok[s.round] === undefined) korok[s.round] = s.kor;
        assert.equal(s.kor, korok[s.round]);
      }
      if (s.phase === 'count' && korok[s.round] === undefined) korok[s.round] = s.kor;
      w.step(1 / 60);
    }
    assert.equal(korok[0], JEG);
    const egyedi = korok.slice(0, 9).filter((k) => k !== JEG);
    assert.equal(new Set(egyedi).size, egyedi.length);
    if (korok.length === 10) { assert.equal(egyedi.length, 4); assert.equal(korok[9], ORIAS); }
    egyedi.forEach((k) => latott.add(k));
  }
  assert.equal(latott.size, EGYEDI.length);
});
test('karate: a jelző minden körben folytonos, követhető sebességű, és legalább háromszor átér a közepén', () => {
  for (let r = 0; r < 10; r++) for (const p of [param(JEG), param(GUMI), param(ORIAS), param(DOB), param(LEBEG), param(INGA), ...Array.from({ length: VALTOZATOK }, (_, v) => param(CSEL, v))]) {
    for (let ms = 1; ms <= 3000; ms++) assert.ok(Math.abs(needle(r, ms, p) - needle(r, ms - 1, p)) <= 1.7 / sweep(r), `${r} ${p} ${ms}`);
    const jo = athalad(r, p);
    assert.ok(jo.length >= 3, `${r} ${p} ${jo}`);
    for (const ms of jo) assert.equal(blocks(r, Math.round(ms), p), 2);
  }
  // A lebegő körben a cél is elmozdul, máshol egy helyben marad.
  const celok = (p: number) => new Set(Array.from({ length: 30 }, (_, j) => celja(j * 100, p).toFixed(2))).size;
  assert.ok(celok(param(LEBEG)) > 10); assert.equal(celok(param(INGA)), 1);
  // A cselnél a jelző tényleg megáll és visszafordul.
  for (let v = 0; v < VALTOZATOK; v++) {
    let all = 0, vissza = 0, elozo = 0;
    for (let ms = 10; ms <= 2600; ms += 10) {
      const d = needle(4, ms, param(CSEL, v)) - needle(4, ms - 10, param(CSEL, v)), x = needle(4, ms, param(CSEL, v));
      if (Math.abs(d) < 1e-9) all++;
      if (d * elozo < 0 && x > 0.06 && x < 0.94) vissza++;
      if (d) elozo = d;
    }
    assert.ok(all > 20 && vissza >= 1, `${v}: ${all} ${vissza}`);
  }
});
test('szélcsendben 45 fok és 45 méter, hát- és ellenszélben változik az optimum', () => {
  assert.equal(flight(45, 0).meters, 45);
  assert.ok(flight(63, 15).meters > flight(45, 15).meters);
  assert.ok(flight(27, -15).meters > flight(45, -15).meters);
});
test('a trutyihoz három külön áthúzás kell, és nyolc másodpercnél jön a galamb', () => {
  const w = game('mosoda'),
    pad = sikalas({ ...turn(w), param: 0 }, () => {}, 'red');
  const hit = (ms: number, x = 19, y = 56) => {
    pad.point!('down', x-7, y, ms);
    pad.point!('move', x+7, y, ms);
    pad.point!('up', x+7, y, ms);
  };
  pad.point!('down',19,56,0);
  pad.point!('up',19,56,0);
  assert.equal(pad.sample!(0)[3],3,'a kopogtatás nem súrolás');
  hit(1);
  assert.equal(pad.sample!(1)[3], 2);
  hit(2);
  assert.equal(pad.sample!(2)[3],2);
  hit(201);
  hit(401);
  assert.equal(pad.sample!(401)[3],0);
  hit(2000,13,43);
  assert.equal(pad.sample!(2000)[16], initial(0)[13]);
  hit(7999, 49, 48);
  assert.equal(pad.sample!(7999)[15], 1);
  hit(8000, 49, 48);
  assert.equal(pad.sample!(8000)[15], 0);
  advance(w, 12);
  send(w,0,[8600,20,40,...initial(0).fill(0)]);
  assert.equal(turn(w).status,'go','az utolsó hullám még hátravan');
  send(w, 0, [9800, 20, 40, ...initial(0).fill(0)]);
  send(w, 1, [10000, 20, 40, ...initial(0).fill(0)]);
  advance(w, 0.1);
  assert.equal(w.seats[0].score, 1);
});
test('a mágnes leválasztott két szára összeadódik, a harmadolás két párhuzamos vágással 13 pont', () => {
  const magnet: Polygon = [
    [0, 0],
    [20, 0],
    [20, 80],
    [80, 80],
    [80, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];
  assert.deepEqual(measure(magnet, [0, 65, 100, 65], false)?.sizes, [50, 50]);
  const square: Polygon = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ];
  assert.equal(measure(square, [47, 0, 47, 100], false)?.points, 7);
  assert.equal(measure(square, [49.5, 0, 49.5, 100], false)?.points, 12.5);
  const x = 100 / 3;
  assert.equal(measure(square, [x, 0, x, 100, 2 * x, 100, 2 * x, 0], true)?.points, 13);
  assert.equal(measure(square, [0, 0, 100, 100, 0, 100, 100, 0], true), null);
});
test('A következő vágás titkos, a bemutatottak a műszereken maradnak', () => {
  const w = game('vagas'),
    first = [50, 0, 50, 100],
    second = [34, 0, 34, 100];
  send(w, 0, first, true);
  assert.equal(turn(w).saved.length, 0);
  send(w, 0, first);
  assert.deepEqual(turn(w).saved, first);
  assert.ok(!('result' in w.extra()!));
  send(w, 1, second);
  advance(w, 0.1);
  const a = w.extra();
  assert.ok(a?.kind === 'vagas' && a.result?.i === 1);
  assert.deepEqual(a.result.v, second);
  assert.ok(!JSON.stringify(a).includes(JSON.stringify(first)));
  advance(w, 1.1);
  const b = w.extra();
  assert.ok(b?.kind === 'vagas' && b.result?.i === 0);
});
test('idegen, hibás, ismételt és 700 ms után beérkező üzenetet eldob', () => {
  const w = game('csirke');
  w.rules!.submit!(0, 'másik', [45], false);
  for (const v of [[NaN], [Infinity], [60, 60], [9], [81], []]) send(w, 0, v);
  assert.equal(turn(w).status, 'go');
  send(w, 0, [32]);
  send(w, 0, [51]);
  assert.deepEqual(turn(w).saved, [32]);
  advance(w, 7.8);
  send(w, 1, [40]);
  assert.deepEqual(turn(w, 1).saved, []);
});
const samples: Record<string, number[][]> = {
  kerek: [
    [80, 15111, 1, 0, 0, 0],
    [80, 15200, 1, 0, 0, 0],
  ],
  karate: [[470], [0]],
  csirke: [[45], [12]],
  mosoda: [
    [9800, 0, 0, ...initial(0).fill(0)],
    [10900, 0, 0, ...initial(0).fill(0)],
  ],
  vagas: [
    [50, 0, 50, 100],
    [34, 0, 34, 100],
  ],
};
/** A sorsolt tárgyhoz a legjobb és egy rossz függőleges vágás. */
function vagasok(w: World): number[][] {
  const { param, objectId } = turn(w), p = shape(objectId!, kibontVagas(param).angle), hiba = (x: number) => measure(p, [x, 0, x, 100], false)?.error ?? 99;
  const jo = Array.from({ length: 41 }, (_, j) => 30 + j).sort((a, b) => hiba(a) - hiba(b))[0];
  return [[jo, 0, jo, 100], [jo + 4, 0, jo + 4, 100]];
}
for (let [id, vs] of Object.entries(samples))
  test(id + ' – 300 ms késés sem cseréli meg a sorrendet', () => {
    function play(lag: number) {
      const w = game(id);
      if (id === 'vagas') vs = vagasok(w);
      advance(w, turn(w).duration / 1000);
      send(w, 1, vs[1]);
      advance(w, lag);
      send(w, 0, vs[0]);
      assert.equal(turn(w).status, 'sent');
      advance(w, 4);
      return w.seats.map((s) => s.score);
    }
    const clean = play(0);
    assert.ok(clean[0] > clean[1]);
    assert.deepEqual(play(0.3), clean);
  });
for (const id of ids)
  test(id + ' – 2–6 passzív játékossal is 90 mp alatt véget ér', () => {
    for (let n = 2; n <= 6; n++) {
      const w = game(id, n);
      advance(w, 89);
      assert.ok(w.done);
      assert.ok(w.seats.every((s) => s.score === 0));
    }
  });

test('A csirke visszajelzése minden szélben a leghosszabb egész fokos lövést mutatja',()=>{
  for(let wind=-15;wind<=15;wind++){
    const best=flight(optimum(wind),wind).meters;
    for(let i=10;i<=80;i++)assert.ok(best>=flight(i,wind).meters);
  }
});

test('A csirke becslése tartalmazza a valódi hosszt, de a sávból nem olvasható ki a legjobb szög', () => {
  let messze = 0, all = 0;
  for (let wind = -15; wind <= 15; wind++) {
    if (!wind) continue;
    for (let s = 0; s < 7; s += 0.5) {
      const kozep: number[] = [], vege: number[] = [];
      for (let a = 10; a <= 80; a++) {
        const g = guess(a, wind, s), m = flight(a, wind).meters;
        assert.ok(g.from <= m && g.to >= m && (m < 25 || g.to - g.from >= 17), `${wind} ${a} ${s}`);
        kozep[a] = (g.from + g.to) / 2; vege[a] = g.to;
      }
      for (const l of [kozep, vege]) { all++; if (Math.abs(l.indexOf(Math.max(...l.slice(10))) - optimum(wind)) >= 4) messze++; }
    }
  }
  assert.ok(messze / all > 0.6, `${messze} / ${all}`);
});
test('A szike tárgyai közösek, változnak és ugyanazon a műtéten belül nem ismétlődnek',()=>{
  const deck=new Set<number>();
  for(let seed=1;seed<=10;seed++){
    const w=new World(seed);
    w.setMode('vagas');
    const order=new Map<number,number>();
    for(let i=0;i<5340&&!w.done;i++){
      const s=w.extra();
      assert.ok(s?.kind==='vagas');
      if(!order.has(s.round)){
        order.set(s.round,s.objectId);
        for(let slot=0;slot<6;slot++) assert.equal(turn(w,slot).objectId,s.objectId);
        deck.add(s.objectId);
      }
      w.step(1/60);
    }
    assert.equal(new Set(order.values()).size,5);
    assert.ok(HOSSZUAK.includes(order.get(4)!));
  }
  assert.ok(deck.size>=14);
});
test('Hat vágásnál az utolsó arány is majdnem három másodpercig olvasható',()=>{
  const w=game('vagas',6);
  for(let i=0;i<6;i++)send(w,i,[46+i,1,46+i,99]);
  advance(w,3.3);
  const a=w.extra();
  assert.ok(a?.kind==='vagas'&&a.revealed.length===6);
  advance(w,2.7);
  const b=w.extra();
  assert.ok(b?.kind==='vagas'&&b.phase==='reveal');
  assert.deepEqual(b.revealed,a.revealed);
});

test('mosoda: hat kocsi, tizenkét foltrend, és a telefon ugyanazt látja, mint a kijelző', () => {
  const kocsik = new Set<number>(), rendek = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    const w = new World(seed); w.setMode('mosoda'); const sor: number[] = [];
    while (!w.done) {
      const s = w.extra(); assert.ok(s?.kind === 'mosoda'); assert.equal(turn(w).param, s.kosz);
      if (sor.length === s.round) sor.push(kocsi(s.kosz).kocsi);
      w.step(1 / 60);
    }
    assert.equal(new Set(sor).size, 3, 'egy meccsen nincs két egyforma'); sor.forEach((k) => kocsik.add(k));
  }
  assert.equal(kocsik.size, vehicles.length);
  for (let lap = 0; lap < LAPOK; lap++) for (let fok = 0; fok < 3 + SAR; fok++) {
    const p = csomag(fok, 4, lap), f = foltok(p); assert.deepEqual(kocsi(p), { fok, kocsi: 4, lap });
    // Minden rendben ugyanannyi kosz jön ugyanakkor, a galamb helye és ideje fix, és semmi sem lóg ki a mosható területről.
    assert.deepEqual(f.map((x) => x[2]).sort(), foltok(0).map((x) => x[2]).sort()); assert.deepEqual(f[12], [49, 48, 8000]);
    assert.ok(f.every(([x, y]) => x >= 6 && x <= 94 && y >= 30 && y <= 75)); assert.equal(percent(initial(p), p), 0); assert.equal(percent(initial(p).fill(0), p), 100);
    if (!fok) rendek.add(f.map((x) => x[2]).join());
  }
  assert.ok(rendek.size >= 10, `${rendek.size}`);
});

test('csirke: négy madárból három repül meccsenként, a legjobb szög a madártól nem függ, a hossz igen, és a telefon ugyanazt számolja', () => {
  const volt = new Set<number>();
  for (let seed = 1; seed <= 10; seed++) {
    const w = new World(seed); w.setMode('csirke'); const sor: number[] = [];
    while (!w.done) { const s = w.extra(); assert.ok(s?.kind === 'csirke'); assert.deepEqual(kibontSzel(turn(w).param), { madar: s.madar, wind: s.wind }); assert.ok(s.wind && Math.abs(s.wind) <= 15); if (sor.length === s.round) sor.push(s.madar); w.step(1 / 60); }
    assert.equal(new Set(sor).size, 3); sor.forEach((m) => volt.add(m));
  }
  assert.equal(volt.size, MADARAK.length);
  for (const wind of [-15, -6, 1, 9, 15]) MADARAK.forEach((_, m) => {
    const legjobb = flight(optimum(wind), wind, m).meters; assert.ok(legjobb <= 101, `${legjobb} m kilóg a mérőszalagról`);
    for (let a = 10; a <= 80; a++) assert.ok(legjobb >= flight(a, wind, m).meters - 0.02);
  });
});
