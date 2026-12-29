import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUNTETES, HALLHATO, TIMING } from '../../src/minigames/defib/rules.ts';
import { ertekel } from '../../src/minigames/defib/ritmus.ts';
import { MENETEK, RITMUSOK, SANTA, UTEM, type DefibState } from '../../src/minigames/defib/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
/** Mikor érkezik a szerverhez a nyomás (a menet óráján), és abból mennyi a wifi ismert késése. */
type Jatekos = (beats: readonly number[], menet: number) => { at: number; late?: number }[];
function play(seed: number, emberek: Jatekos[], look?: (s: DefibState, e: WorldEvent[], r: { beats: number[]; t: number }) => void) {
  const w = new World(seed, 'defib'), r = w.rules as unknown as { t: number; beats: number[] };
  w.seats.forEach((s, i) => { s.out = i >= Math.max(4, emberek.length); if (i < emberek.length) w.setBot(i, false); });
  let menet = -1, terv: { at: number; late?: number }[][] = [], t = 0;
  const kapott: number[][] = w.seats.map(() => []);
  while (!w.done) {
    const s = w.extra() as DefibState;
    if (s.n !== menet) { menet = s.n; terv = emberek.map((j) => [...j(r.beats, menet)].sort((a, b) => a.at - b.at)); }
    terv.forEach((l, i) => { while (l.length && r.t >= l[0].at - DT / 2) w.press(i, 'tap', 1, l.shift()!.late); });
    const e = w.step(DT);
    t += DT;
    for (const x of e) if (x.type === 'score') kapott[x.slot].push(x.points!);
    for (const a of w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.angle));
    look?.(w.extra() as DefibState, e, r);
    assert.ok(t < 80, 'nem ér véget');
  }
  return { t, kapott, scores: w.seats.map((s) => s.score) };
}
const keso = (ms: number): Jatekos => (beats) => beats.map((b) => ({ at: b + ms / 1000 }));

describe('defib: Defibrillátor', () => {
  test('a dobbanás pontosan az ütem lépésében szól: 8 hallható, aztán egyetlen egy a csend közepén', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const at: number[][] = [[], [], []]; let beats: number[][] = [];
      play(seed, [], (s, e, r) => { beats[s.n] ??= [...r.beats]; if (e.some((x) => x.cue === 'dobb')) at[s.n].push(r.t); });
      for (const n of [0, 1, 2]) {
        const want = beats[n].filter((_, i) => i < UTEM || i === HALLHATO);
        assert.equal(at[n].length, want.length);
        want.forEach((b, i) => assert.ok(Math.abs(at[n][i] - b) < 1e-5, `${n}. menet ${i}. ütem: ${at[n][i]} != ${b}`));
      }
    }
  });
  test('az állandó késés nem számít: 0, 80 és 150 ms késéssel, amúgy pontosan nyomva minden menet teljes pont', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { kapott } = play(seed, [keso(0), keso(80), keso(150), keso(-40)]);
      for (const k of kapott.slice(0, 4)) assert.deepEqual(k, [24, 24, 48], `${seed}. mag`);
    }
  });
  test('a wifi ingadozását a `late` előbb levonja', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { scores } = play(seed, [(beats) => beats.map((b, i) => { const late = 0.02 + 0.11 * ((i * 7) % 5) / 4; return { at: b + 0.1 + late, late }; })]);
      assert.ok(scores[0] >= 92, `${scores[0]}`);
    }
  });
  test('a wifin később beérő, pontot érő ütésért nem jelez tévesen hibát', () => {
    let hiba = 0;
    const { kapott } = play(1, [(beats) => beats.map((b, i) => i < UTEM ? { at: b } : { at: b + 0.35, late: 0.25 })], (s, e) => {
      if (s.phase === 'csend') hiba += e.filter((x) => x.type === 'hit' && x.slot === 0).length;
    });
    assert.deepEqual(kapott[0], [16, 16, 32]);
    assert.equal(hiba, 0);
  });
  test('aki az elejét kihagyja, az az előző menete, annak híján az asztal késését kapja', () => {
    const { kapott } = play(4, [keso(150), keso(150), keso(150), (b) => keso(150)(b, 0).slice(UTEM)]);
    assert.deepEqual(kapott[3], [24, 24, 48]);
  });
  test('a folyamatos nyomkodó közel nullát kap', () => {
    for (const mp of [5, 6, 8, 11]) {
      let sum = 0;
      for (let seed = 1; seed <= 20; seed++) sum += play(seed, [(beats) => Array.from({ length: Math.ceil((beats[15] + 1) * mp) }, (_, i) => ({ at: 0.037 * (seed % 5) + i / mp }))]).scores[0];
      assert.ok(sum / 20 / 96 < (mp < 7 ? 0.17 : 0.02), `másodpercenként ${mp}: ${(sum / 20).toFixed(1)} pont`);
    }
  });
  test('a fölösleges nyomás -1, de egy ütem sosem ér 0-nál kevesebbet', () => {
    const beats = Array.from({ length: 16 }, (_, i) => i);
    assert.deepEqual(ertekel(beats, [8, 9.1, 10.15, 11.3, 12, 12.3, 13, 13.2, 12.8, 13.3, 13.4], 0), [3, 2, 1, 0, 2, 0, 0, 0]);
  });
  test('csak az utolsó menet előtt van DUPLA!, és addig nem indul a szív', () => {
    const w = new World(2, 'defib'), duplak = new Set<number>(); let indul = 0, volt = '';
    w.seats.forEach((s, i) => { s.out = i > 3; });
    while (!w.done) {
      w.step(DT); const s = w.extra() as DefibState;
      if (w.rules!.count === 4) { duplak.add(s.n); assert.equal(s.phase, 'be'); assert.equal(s.db, 0); indul++; } else assert.ok(!w.rules!.count);
      if (volt !== s.phase && s.phase === 'hall' && s.n === 2) assert.ok(indul * DT > 1.2);
      volt = s.phase;
    }
    assert.deepEqual([...duplak], [2]);
  });
  test('a menet legrosszabbját a végén háromszor megrázzák, egyforma eredménynél senkit', () => {
    const razas = (emberek: Jatekos[]) => { const db = [0, 0, 0, 0]; play(6, emberek, (s, e) => { if (s.phase === 'ertek') for (const x of e) if (x.type === 'hit') db[x.slot]++; }); return db; };
    assert.deepEqual(razas([keso(0), keso(50), () => [], keso(100)]), [0, 0, 3 * BUNTETES.length, 0]);
    assert.deepEqual(razas([keso(0), keso(50), keso(20), keso(100)]), [0, 0, 0, 0]);
    assert.ok(TIMING.rajz + BUNTETES[2] + 0.55 < TIMING.ertek);
  });
  test('rossz pillanatban nyomva, két és hat fővel, menet közben érkezővel sem romlik el', () => {
    for (const n of [2, 6]) {
      const w = new World(n, 'defib'); let t = 0;
      w.seats.forEach((s, i) => { s.out = i >= n; }); w.setBot(0, false);
      while (!w.done) {
        const s = w.extra() as DefibState;
        if (s.phase !== 'csend') w.press(0, 'tap', 1);
        w.step(DT); t += DT; assert.ok(t < 70);
        if (n === 2 && s.n === 1 && s.phase === 'csend' && w.seats[3].out) w.resetSlot(3);
      }
      assert.ok(w.seats.every((s) => Number.isInteger(s.score) && s.score >= 0)); assert.equal(w.seats[0].score, 0, 'a hallható részben nyomkodva nem jár pont');
      if (n === 2) assert.ok(w.seats[3].score > 0, 'a harmadik menetben már ő is játszik');
    }
  });
  test('botokkal: 45-65 mp, esendők, de nem buták, és nem mindig ugyanaz nyer', () => {
    const wins = [0, 0, 0, 0], all: number[] = []; let holt = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { t, scores } = play(seed, []), max = Math.max(...scores);
      assert.ok(t > 45 && t < 65, `${t}`);
      if (scores.filter((s) => s === max).length > 1) holt++;
      wins[scores.indexOf(max)]++; all.push(...scores.slice(0, 4));
    }
    const avg = all.reduce((a, b) => a + b, 0) / all.length;
    assert.ok(avg > 45 && avg < 66, `átlag ${avg}`);
    assert.ok(Math.min(...wins) > 25, `${wins}`);
    assert.ok(holt < 26, `holtverseny ${holt}`);
  });
  test('nyolc ritmus van, menetenként nehezebb készletből, a név és a dobogás egyezik, a minta a csendben is folytatódik', () => {
    const volt = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) play(seed, [], (s, _, r) => {
      volt.add(s.ritmus); assert.ok(MENETEK[s.n].includes(s.ritmus));
      const { koz } = RITMUSOK[s.ritmus]; assert.equal(r.beats.length, 2 * UTEM);
      for (let i = 1; i < r.beats.length; i++) { const d = r.beats[i] - r.beats[i - 1], [a, b] = koz[(i - 1) % koz.length]; assert.ok(d > a - 0.02 && d < b + 0.02 && d > 0.3, `${RITMUSOK[s.ritmus].nev} ${d}`); }
    });
    assert.equal(volt.size, RITMUSOK.length); assert.equal(new Set(RITMUSOK.map((r) => r.nev)).size, RITMUSOK.length);
    assert.equal(RITMUSOK[SANTA].nev, 'SÁNTA SZÍV');
  });
});
