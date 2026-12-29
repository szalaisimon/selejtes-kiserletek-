import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ASZ, type Ugyesseg } from '../../src/minigames/kiomlott/bot.ts';
import { DOBAS, Kiomlott, LEGVEG, RAADAS, RES, VEDETT } from '../../src/minigames/kiomlott/rules.ts';
import { ESIK, LEPES, lepesZ, TELE, type KiomlottState, type Sor } from '../../src/minigames/kiomlott/state.ts';
import { Rng } from '../../src/game/rng.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import { World } from '../../src/server/world.ts';
import { findMode } from '../../src/shared/modes.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { minta, SZAKASZ, SZAKASZOK } from '../../src/minigames/kiomlott/state.ts';

const DT = 1 / 60;
/** Az első `humans` helyen ember ül, aki csak azt nyomja, amit a teszt. */
function game(seed: number, players: number, humans = 0, ugyes?: Ugyesseg) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('kiomlott');
  if (ugyes) w.rules = new Kiomlott((w.rules as unknown as { arena: Arena }).arena, ugyes) as World['rules'];
  return { w, state: () => w.extra() as KiomlottState };
}
type Game = ReturnType<typeof game>;
function play(g: Game, look?: (s: KiomlottState, e: WorldEvent[], t: number) => void) {
  let t = 0;
  while (!g.w.done) { const e = g.w.step(DT); t += DT; look?.(g.state(), e, t); assert.ok(t < 80, 'nem ér véget'); }
  return { t, scores: g.w.seats.map((s) => s.score) };
}

describe('kiomlott: Kiömlött!', () => {
  test('botokkal 200 magon: a játékidőn belül vége, mediánban 40-60 mp, NaN nincs, holtverseny ritka', () => {
    const times: number[] = [];
    let ties = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const n = 2 + seed % 5, g = game(seed, n), { t, scores } = play(g);
      for (const a of g.w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vy + a.vz + a.angle));
      if (n > 3) times.push(t);
      if (new Set(scores.slice(0, n)).size < n) ties++;
    }
    times.sort((a, b) => a - b);
    assert.ok(times[times.length >> 1] > 40 && times[times.length >> 1] < 60, `medián ${times[times.length >> 1]}`);
    assert.ok(times.at(-1)! < findMode('kiomlott')!.seconds);
    assert.ok(ties < 6, `${ties} holtverseny`);
  });

  test('a kiesettek folyamatos dobálása mellett is minden akadály teljesíthető, és hibátlan játékosokkal is időben vége', () => {
    let sor = 0, dobas = 0;
    for (let seed = 1; seed <= 60; seed++) {
      // Két hibátlan játékos (bot, szórás és tévedés nélkül), és 1-4 ember, aki nem mozdul, majd kiesve folyton dobál.
      const ki = 1 + seed % 4, g = game(seed, ki + 2, ki, ASZ);
      const { t } = play(g, (s, events) => {
        for (const e of events) { if (e.type === 'hit') assert.ok(e.slot < ki, `${seed}. mag: a hibátlan játékos is elbukott`); if (e.type === 'throw') dobas++; }
        for (let i = 0; i < ki; i++) if (s.lepes[i] === 0) g.w.press(i, (seed + i + Math.floor(s.t)) % 2 ? 'left' : 'right', 1);
      });
      assert.ok(t < findMode('kiomlott')!.seconds && t > LEGVEG);
      sor += g.state().sorok.at(-1)!.id;
    }
    assert.ok(dobas > 60 * 11 && sor > 60 * 40, `${dobas} dobás, ${sor} sor`);
  });

  test('a bedobott akadály a teljes szélességet elfoglalja, legalább 4 mp-enként jön, 1 mp-ig jelez, és van hely a szomszédai között', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = game(seed, 6, 4, ASZ);
      let utolso = -9;
      play(g, (s, events, t) => {
        for (let i = 0; i < 4; i++) if (s.lepes[i] === 0) g.w.press(i, t % 2 < 1 ? 'left' : 'right', 1);
        if (!events.some((e) => e.type === 'throw')) return;
        assert.ok(t - utolso >= DOBAS - 0.05); utolso = t;
        const n = s.sorok.findIndex((r) => r.esik > ESIK - 0.05), uj = s.sorok[n];
        assert.ok(uj && uj.by >= 0 && (uj.m === 0 || uj.m === TELE));
        assert.ok((uj.s + lepesZ(LEPES) - s.ut) / s.v >= ESIK + RAADAS - 0.05, 'a legelsőnek is marad ideje');
        for (const m of [s.sorok[n - 1], s.sorok[n + 1]]) if (m) assert.ok(Math.abs(m.s - uj.s) / s.v >= RES - 0.02, 'közel a szomszédja');
      });
    }
  });

  test('három hiba nyel el, öt hibátlan sor egy lépést ad vissza, a pont a kiesés sorrendje', () => {
    let vissza = 0, csere = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = game(seed, 5), out: number[] = [];
      let was = [...g.state().lepes];
      const { scores } = play(g, (s, events) => {
        const hit = events.filter((e) => e.type === 'hit').map((e) => e.slot);
        s.lepes.forEach((n, i) => { if (n < was[i]) { assert.ok(hit.includes(i)); assert.equal(n, was[i] - 1); } else if (n > was[i]) { assert.equal(n, was[i] + 1); if (was[i]) vissza++; else { csere++; assert.ok(events.some((e) => e.type === 'out'), 'csak valaki helyére lehet visszamászni'); } } });
        for (const e of events) if (e.type === 'out') out.push(e.slot);
        was = [...s.lepes];
      });
      // Aki visszamászott, annál az utolsó kiesése számít; aki végig bent maradt, az a legjobb.
      const vegso = out.filter((o, i) => out.lastIndexOf(o) === i && was[o] === 0);
      for (let i = 1; i < vegso.length; i++) assert.ok(scores[vegso[i]] >= scores[vegso[i - 1]] || events2(scores, vegso[i], vegso[i - 1]));
      assert.equal(Math.max(...scores), 4);
    }
    assert.ok(vissza > 20 && csere > 10, `${vissza} visszalépés, ${csere} csere`);
  });

  test('a kiesett két gombbal dobál, a futó ugrik és csúszik, a korán nyomott gomb sem vész el', () => {
    const g = game(4, 4, 4);
    for (let i = 0; i < 60 * 3; i++) g.w.step(DT);
    assert.deepEqual(g.w.controls(0).buttons.map((b) => b.action), ['jump', 'dash']);
    g.w.press(0, 'jump', 1);
    for (let i = 0; i < 30; i++) g.w.step(DT);
    assert.ok(g.w.actors[0].y > 0.5);
    g.w.press(0, 'dash', 2);
    g.w.step(DT);
    assert.ok(g.state().csuszik[0] && g.w.actors[0].y < 0.1, 'a csúszás a levegőből is lehúzza');
    // Senki sem nyom semmit: az utolsók együtt maradnak a hullám szélén, senki sem esik ki, és így is vége lesz.
    const { t } = play(g, (s) => assert.ok(s.lepes.filter((n) => n > 0).length > 0));
    assert.ok(t < 75);
  });

  /** Üres pálya, mindenki ember. A megadott lépésekkel állnak; a `sor` rögtön a slot elé kerül. */
  const jelenet = (lepes: number[]) => {
    const g = game(5, lepes.length, lepes.length), r = g.w.rules as unknown as { lepes: number[]; kiesett: number[]; sorok: Sor[]; ut: number; id: number; kovetkezo: number; palya(): void; futo: { volt: number; z: number }[] };
    while (g.state().phase === 'be') g.w.step(DT);
    r.palya = () => {}; r.sorok = [];
    lepes.forEach((n, i) => { r.lepes[i] = n; if (n) r.futo[i].z = lepesZ(n); else r.kiesett[i] = 1; });
    g.w.step(DT);
    /** Csak azokat éri, akik egy lépésre vannak a hullámtól: a többiek már túl vannak rajta. */
    const uss = (by: number) => { r.futo.forEach((f, i) => { if (r.lepes[i] !== 1 && f.z !== lepesZ(1)) f.volt = r.id; }); r.sorok = [{ id: r.id++, s: r.ut - lepesZ(1) + 0.5, m: 0, by, esik: 0 }]; };
    return { g, uss, run: (mp: number) => { const e: WorldEvent[] = []; for (let i = 0; i < mp * 60 && !g.w.done; i++) e.push(...g.w.step(DT)); return e; } };
  };
  test('akit a bedobott akadály ejt ki, annak a helyére a dobó mászik vissza, védetten, a rendes gombokkal', () => {
    const { g, uss, run } = jelenet([1, 3, 3, 0]);
    assert.equal(g.w.controls(3).buttons[0].action, 'left');
    uss(3);
    const e = run(0.3);
    assert.deepEqual(g.state().lepes.slice(0, 4), [0, 3, 3, 1]);
    assert.deepEqual(e.filter((o) => ['hit', 'out', 'safe'].includes(o.type)).map((o) => [o.type, o.slot, o.by]), [['hit', 0, 3], ['out', 0, undefined], ['safe', 3, undefined]]);
    assert.equal(g.w.controls(3).buttons[0].action, 'jump');
    assert.equal(g.w.controls(0).buttons[0].action, 'left');
    assert.ok(g.state().ved[3] > VEDETT - 0.4);
    // Védetten a következő sor nem bántja, utána már igen.
    uss(-1); run(0.4);
    assert.equal(g.state().lepes[3], 1);
    run(VEDETT); uss(-1); run(0.4);
    assert.equal(g.state().lepes[3], 0);
  });
  test('a sima találat nem hoz vissza, a pálya saját akadálya senkit, és a párbajt is meg lehet fordítani', () => {
    let j = jelenet([2, 3, 3, 0]);
    (j.g.w.rules as unknown as { futo: { z: number }[] }).futo[0].z = lepesZ(1);
    j.uss(3); j.run(0.2);
    assert.deepEqual(j.g.state().lepes.slice(0, 4), [1, 3, 3, 0]);
    j = jelenet([1, 3, 3, 0]); j.uss(-1); j.run(0.2);
    assert.deepEqual(j.g.state().lepes.slice(0, 4), [0, 3, 3, 0]);
    j = jelenet([1, 3, 0, 0]); j.uss(2); j.run(0.2);
    assert.equal(j.g.state().phase, 'fut', 'a párbaj a dobóval megy tovább');
    assert.deepEqual(j.g.state().lepes.slice(0, 4), [0, 3, 1, 0]);
    // Ha a visszatérő marad utoljára, övé az első hely.
    const r = j.g.w.rules as unknown as { lepes: number[] };
    r.lepes[1] = 0; (j.g.w.rules as unknown as { kiesett: number[] }).kiesett[1] = j.g.state().t;
    j.run(5);
    assert.ok(j.g.w.done);
    const pont = j.g.w.seats.map((s) => s.score);
    assert.equal(pont[2], Math.max(...pont)); assert.ok(pont[2] > pont[0]);
  });
  test('nincs vak taktika: a tétlen, a folyton ugráló, a folyton csúszó és a kettőt váltogató sem nyer', () => {
    const nyom: ((g: Game, k: number) => void)[] = [() => {}, (g, k) => { if (k % 6 === 0) g.w.press(0, 'jump', k); }, (g, k) => { if (k % 6 === 0) g.w.press(0, 'dash', k); }, (g, k) => { if (k % 36 === 0) g.w.press(0, 'jump', k); else if (k % 36 === 19) g.w.press(0, 'dash', k); }];
    for (const n of nyom) {
      let won = 0;
      for (let seed = 1; seed <= 15; seed++) { const g = game(seed, 4, 1); let k = 0; if (play(g, () => n(g, k++)).scores[0] === 3) won++; }
      assert.ok(won <= 1, `${won} / 15`);
    }
  });
  test('össze-vissza bemenet, ki-be lépő játékosok: nincs NaN, és mindig véget ér', () => {
    for (let seed = 0; seed < 25; seed++) {
      const g = game(seed, 6, 6), rnd = new Rng(seed * 17 + 3);
      play(g, () => {
        const i = rnd.int(0, 5);
        if (rnd.chance(0.15)) g.w.press(i, rnd.chance(0.5) ? 'jump' : 'dash', 1);
        if (rnd.chance(0.1)) g.w.press(i, rnd.chance(0.5) ? 'left' : 'right', 1);
        if (rnd.chance(0.01)) g.w.setBot(i, rnd.chance(0.5));
        if (rnd.chance(0.003)) g.w.resetSlot(i);
        if (rnd.chance(0.002) && g.w.seats.filter((s) => !s.out).length > 1) g.w.seats[i].out = true;
        for (const a of g.w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vz + a.angle));
      });
    }
  });
});
/** Ugyanabban a lépésben estek ki: ilyenkor az eddigi előnyük dönt, nem az események sorrendje. */
const events2 = (scores: number[], a: number, b: number) => Math.abs(scores[a] - scores[b]) === 1;

test('kiömlött: a szakaszok kapuval kezdődnek, mind az öt minta előkerül, és a minták a várt sorokat adják', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((k) => minta(4, k, 4, false)), [TELE, TELE, TELE, 0, 0, 0]);
  assert.deepEqual([0, 1, 2].map((k) => minta(1, k, 4, false)), [1, 3, 7]); assert.deepEqual([0, 1].map((k) => minta(3, k, 4, false)), [5, 10]);
  for (let n = 1; n <= 6; n++) for (let mi = 1; mi < SZAKASZOK.length; mi++) for (let k = 0; k < SZAKASZ; k++) { const m = minta(mi, k, n, k > 2); assert.ok(m === 0 || m === TELE || (m > 0 && m < 2 ** n - 1), `${n} ${mi} ${m}`); }
  const volt = new Set<number>();
  for (let seed = 1; seed <= 8; seed++) { const w = new World(seed); w.setMode('kiomlott'); while (!w.done) { const s = w.extra() as KiomlottState; if (s.kapu) volt.add(s.kapu.mi); w.step(1 / 60); } }
  assert.equal(volt.size, SZAKASZOK.length);
});
