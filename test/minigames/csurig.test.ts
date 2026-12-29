import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { Csurig, ennyi, LEGTOBB, TIMING, UTOLSO } from '../../src/minigames/csurig/rules.ts';
import { LEVEK, OSZTAS, type CsurigState } from '../../src/minigames/csurig/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
/** `true`: most nyomjon. */
type Jatekos = (s: CsurigState) => boolean;
function play(seed: number, fo: number, emberek: Jatekos[] = [], look?: (s: CsurigState, was: CsurigState, e: WorldEvent[], r: Csurig) => void) {
  const w = new World(seed, 'csurig');
  w.seats.forEach((s, i) => { s.out = i >= fo; if (i < emberek.length) w.setBot(i, false); });
  w.setMode('csurig');
  const r = w.rules as unknown as Csurig;
  let t = 0, was = (look ? structuredClone(w.extra()) : w.extra()) as CsurigState;
  while (!w.done) {
    emberek.forEach((j, i) => { if (was.phase === 'megy' && was.most[i] === null && j(was)) w.press(i, 'tap', 1); });
    const e = w.step(DT), s = (look ? structuredClone(w.extra()) : w.extra()) as CsurigState;
    t += DT;
    for (const a of w.actors) assert.ok(Number.isFinite(a.x + a.y + a.z + a.angle));
    look?.(s, was, e, r);
    was = s;
    assert.ok(t < 90, 'nem ér véget');
  }
  return { t, scores: w.seats.slice(0, fo).map((s) => s.score) };
}
const elso = (scores: number[], i = 0) => { const max = Math.max(...scores); return scores[i] === max ? 1 / scores.filter((s) => s === max).length : 0; };

describe('csurig: Csurig', () => {
  test('hossz és arányok botokkal: 2-6 fővel is vége, kifut is, zárul is, nem mindig ugyanaz nyer', () => {
    const times: number[] = [], wins = [0, 0, 0, 0]; let kifut = 0, zar = 0, holt = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const fo = [4, 6, 4, 2, 5][seed % 5];
      const { t, scores } = play(seed, fo, [], (s, was) => { if (s.phase !== was.phase) { if (s.phase === 'kifut') kifut++; if (s.phase === 'zar') zar++; } });
      times.push(t);
      if (fo === 4) { for (let i = 0; i < 4; i++) wins[i] += elso(scores, i); const max = Math.max(...scores); if (scores.filter((x) => x === max).length > 1) holt++; }
    }
    times.sort((a, b) => a - b);
    assert.ok(times[60] > 45 && times[60] < 60 && times[119] < 72, `${times[60]} ${times[119]}`);
    assert.ok(kifut > 160 && zar > 90);
    assert.ok(Math.min(...wins) > 48 * 0.1, `${wins}`);
    assert.ok(holt < 8, `${holt}`);
  });
  test('aki mindig tölt, az nem nyer az egyenlő esélynél többször', () => {
    // Minden átfutásban nyom: a tetején, középtájt vagy alig valamit.
    for (const [nev, h] of [['teli', 9.2], ['fél', 5], ['csepp', 1.5]] as const) for (const fo of [4, 6]) {
      let won = 0; const N = 50;
      for (let seed = 1; seed <= N; seed++) won += elso(play(seed, fo, [(s) => s.jel >= h && s.jel <= OSZTAS]).scores);
      if (process.env.MERES) console.log(`mindig tölt (${nev}, ${fo} fő): ${(100 * won / N).toFixed(1)}%, egyenlő esély ${(100 / fo).toFixed(1)}%`);
      assert.ok(won / N <= 1 / fo + 0.04, `${nev}, ${fo} fő: ${won / N}`);
    }
  });
  test('kifutáskor pontosan az abban az átfutásban töltők bukják el, a többiek megtartják', () => {
    let latott = 0;
    for (let seed = 1; seed <= 60; seed++) play(seed, 5, [], (s, was, e, r) => {
      if (s.phase !== 'kifut' || was.phase !== 'forr') return;
      latott++;
      assert.ok(r.benne > r.fer);
      for (let i = 0; i < 5; i++) {
        const jo = (m: number | null) => m !== null && m <= OSZTAS, most = (r as unknown as CsurigState).most.slice(0, 5), menekul = most.every(jo) && Math.min(...most.map((m) => ennyi(m!))) === ennyi(most[i]!), tolt = jo(most[i]) && !menekul;
        assert.equal(s.bukott[i], tolt); assert.equal(s.gyujt[i], tolt ? 0 : was.gyujt[i]);
        assert.equal(e.some((x) => x.type === 'out' && x.slot === i), tolt);
      }
    });
    assert.ok(latott > 60);
  });
  test('ha mindenki töltött, amikor kifutott, a legkevesebbet töltő megússza: nem lehet, hogy senki se kapjon semmit', () => {
    for (const fo of [2, 6]) for (let seed = 1; seed <= 8; seed++) {
      let kifut = 0;
      const { scores } = play(seed, fo, Array.from({ length: fo }, (_, i) => (s: CsurigState) => s.jel >= 9.1 - i), (s, was) => { if (s.phase === 'kifut' && was.phase !== 'kifut') { kifut++; assert.deepEqual(s.bukott.slice(0, fo), Array.from({ length: fo }, (_, i) => i < fo - 1)); } });
      assert.equal(kifut, 3); assert.ok(scores[fo - 1] > 0 && scores.slice(0, -1).every((p) => p === 0), scores.join());
    }
  });
  test('átfutásonként egy nyomás számít, a tartomány fölött nulla, két üres átfutás után zárul', () => {
    const zart: number[] = []; let menet = 0;
    const { scores } = play(3, 2, [(s) => s.n === 0 && menet === 0 && s.jel >= 7, (s) => s.n === 0 && s.jel > OSZTAS], (s, was) => {
      if (s.phase === 'forr' && was.phase === 'megy') menet++;
      if (s.phase === 'uj' && was.phase !== 'uj') menet = 0;
      if (s.phase === 'zar' && was.phase !== 'zar') zart.push(menet);
    });
    assert.deepEqual(zart, [3, 2, 2]);
    assert.ok(scores[0] === ennyi(6.99) || scores[0] === ennyi(7.01)); assert.equal(scores[1], 0);
    assert.ok(LEGTOBB > 5);
  });
  test('az utolsó lombik duplán számít, előtte DUPLA! áll a képen, máskor nem', () => {
    const count = new Set<string>();
    const egy = (n: number) => { let kesz = false; return play(3, 2, [(s) => { const jo = !kesz && s.n === n && s.jel >= 7; if (jo) kesz = true; return jo; }, () => false], (s, _was, _e, r) => { if (r.count !== null) count.add(`${s.n} ${s.phase} ${r.count}`); }).scores[0]; };
    const elso = egy(0), utolso = egy(2);
    assert.ok(elso >= 7 && utolso >= 14 && utolso % 2 === 0, `${elso} ${utolso}`); assert.deepEqual([...count], ['2 uj 4']);
  });
  test('ha már mindenki megállította, nem kell kivárni a mutatót; az üres hely ezt nem gátolja', () => {
    for (const fo of [2, 6]) {
      const hossz: number[] = [];
      play(7, fo, Array.from({ length: fo }, () => (s: CsurigState) => s.n === 0 && s.ures === 0 && s.jel >= 3 && s.hab < 0.4), (s, was, _e, r) => { if (s.n === 0 && was.phase === 'megy' && s.phase === 'forr' && was.most.some((m) => m !== null)) hossz.push(was.t / r.hossz); });
      assert.ok(hossz.length && hossz.every((h) => h < 0.4), `${fo}: ${hossz}`);
    }
  });
  test('üres átfutás után az utolsó esély rövidebb', () => {
    const hossz: number[] = [];
    play(5, 2, [() => false, () => false], (s, was, _e, r) => { if (was.phase !== 'megy' && s.phase === 'megy') hossz.push(r.hossz); });
    assert.equal(hossz.length, 6); for (const n of [0, 2, 4]) assert.ok(hossz[n + 1] < hossz[n] * UTOLSO + 0.01);
  });
  test('minél telibb a lombik, annál tovább húzza a hab, és a hossza nem árulja el, hogy kifut-e', () => {
    const tele: number[] = [], bent: number[] = [];
    for (let seed = 1; seed <= 50; seed++) { let volt = 0; play(seed, 4, [], (s, was, _e, r) => {
      if (s.phase === 'forr') volt = r.benne / r.fer;
      if (was.phase !== 'forr' || s.phase === 'forr' || !was.most.some((m) => m !== null && m <= OSZTAS)) return;
      assert.ok(was.t >= TIMING.forr[0] - 0.05 && was.t <= TIMING.forr[1] + 0.05, `${was.t}`);
      if (s.phase === 'kifut') tele.push(was.t); else if (volt > 0.95) bent.push(was.t);
    }); }
    assert.ok(bent.length > 5 && tele.length > 20); for (const t of [...tele, ...bent]) assert.ok(Math.abs(t - TIMING.forr[1]) < 0.05, `${t}`);
  });
  test('rossz pillanatban nyomva semmi, és egy átfutásban csak az első nyomás él', () => {
    const w = new World(1, 'csurig'); w.seats.forEach((s, i) => { s.out = i >= 2; w.setBot(i, false); }); w.setMode('csurig');
    const s = () => w.extra() as CsurigState, meg = (phase: string, t = 0) => { for (let i = 0; i < 6000 && !(s().phase === phase && s().t >= t); i++) w.step(DT); };
    w.press(0, 'tap', 1); w.press(3, 'tap', 1); assert.equal(s().most[0], null);
    meg('megy', 0.3); w.press(0, 'tap', 1); const most = s().most[0]; assert.ok(most! > 0); meg('megy', 0.6); w.press(0, 'tap', 1); w.press(3, 'tap', 1); assert.equal(s().most[0], most); assert.equal(s().most[3], null);
    meg('forr'); w.press(1, 'tap', 1); assert.equal(s().most[1], null);
  });
  test('egyenlő legkisebb adaggal mindketten megússzák a kifutást', () => {
    const w = new World(1, 'csurig');
    w.seats.forEach((s, i) => { s.out = i >= 3; w.setBot(i, false); });
    w.setMode('csurig');
    const r = w.rules as Csurig;
    r.fer = 1;
    while (r.state().phase !== 'megy') w.step(DT);
    for (const [i, mennyi] of [1.1, 1.6, 3].entries()) {
      while (r.jel() < mennyi) w.step(DT);
      w.press(i, 'tap', i);
    }
    while (r.state().phase === 'megy' || r.state().phase === 'forr') w.step(DT);
    assert.deepEqual(r.gyujt.slice(0, 3), [2, 2, 0]);
  });
  test('az átfutás végi megnyomás késve is beér, az utána érkező már nem tölt', () => {
    const w = new World(1, 'csurig');
    w.seats.forEach((s, i) => { s.out = i >= 3; w.setBot(i, false); });
    w.setMode('csurig');
    const r = w.rules as Csurig;
    while (r.state().phase !== 'forr' || r.state().t < 0.1) w.step(DT);
    w.press(0, 'tap', 1, 0.2); w.press(1, 'tap', 1, 0.05);
    while (r.state().phase === 'forr') w.step(DT);
    assert.deepEqual(r.gyujt.slice(0, 3), [1, 0, 0]);
    w.press(2, 'tap', 1, 0.1);
    assert.equal(r.state().most[2], null);
  });
  test('véletlen bemenet, ki-be lépő játékosok: nincs NaN, és véget ér', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const w = new World(seed, 'csurig'), r = new Rng(seed * 7); let t = 0;
      while (!w.done) {
        const slot = r.int(0, 5);
        if (r.chance(0.05)) w.press(slot, 'tap', 1, r.range(0, 0.25)); if (r.chance(0.01)) w.setBot(slot, r.chance(0.5)); if (r.chance(0.004)) w.resetSlot(slot); if (r.chance(0.002)) w.seats[slot].out = true;
        w.step(DT); t += DT; assert.ok(t < 90);
        const s = w.extra() as CsurigState; assert.ok([s.t, s.jel, s.hab, s.ideg, ...s.gyujt, ...w.actors.flatMap((a) => [a.x, a.y, a.z, a.angle]), ...w.seats.map((x) => x.score)].every(Number.isFinite));
      }
    }
  });
});

test('csurig: meccsenként három különböző lé a négyből, és mindegyik habja a maga módján csal', () => {
  const volt = new Set<number>();
  for (let seed = 1; seed <= 12; seed++) { const lek: number[] = []; play(seed, 4, [], (s) => { lek[s.n] = s.le; }); assert.equal(new Set(lek).size, 3); lek.forEach((l) => volt.add(l)); }
  assert.equal(volt.size, LEVEK.length); for (const l of LEVEK) assert.ok(l.csal[0] < l.csal[1] && Math.abs(l.csal[0]) < 0.15 && Math.abs(l.csal[1]) < 0.15);
});
