import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Fajta } from '../../src/minigames/lombik/bot.ts';
import { ERINT, FAJTA, Lombik, TIMING } from '../../src/minigames/lombik/rules.ts';
import { LOMBIKOK, OSZLOP, RUGOS, ROBBANAS, SUGAR, TEST, type LombikState } from '../../src/minigames/lombik/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import { Rng } from '../../src/game/rng.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
function game(seed: number, n = 4, humans = 0, fajta?: (slot: number) => Fajta) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= n; if (i < humans) w.setBot(i, false); });
  w.setMode('lombik');
  if (fajta) w.rules = new Lombik((w.rules as unknown as { arena: Arena }).arena, fajta) as World['rules'];
  return { w, r: w.rules as unknown as Lombik, state: () => w.extra() as LombikState };
}
type Game = ReturnType<typeof game>;
function play(g: Game, look?: (s: LombikState, e: WorldEvent[]) => void): number {
  let t = 0;
  for (; !g.w.done; t += DT) { const e = g.w.step(DT); look?.(g.state(), e); assert.ok(t < 90, 'nem ér véget'); }
  return t;
}

describe('lombik: Forró lombik', () => {
  test('2-6 fővel véget ér, mediánban 45-62 mp; az üldöző tényleg utolér valakit; senki sem hagyja el a pályát', () => {
    const times: number[] = [];
    for (let n = 2; n <= 6; n++) {
      const adott: number[] = [];
      for (let seed = 1; seed <= 20; seed++) {
        const g = game(seed * 7 + n, n);
        times.push(play(g, () => {
          for (const a of g.w.actors.slice(0, n)) {
            assert.ok(Number.isFinite(a.x + a.y + a.z + a.vx + a.vy + a.vz + a.angle));
            const r = Math.hypot(a.x, a.z);
            assert.ok(r < SUGAR - TEST * a.mods.size + 0.05 && r > OSZLOP + TEST * a.mods.size - 0.05);
          }
        }));
        adott.push(...g.r.atadas);
      }
      adott.sort((a, b) => a - b);
      assert.ok(adott[adott.length >> 1] >= (n > 2 ? 4 : 2), `${n} fő: medián ${adott[adott.length >> 1]} átadás`);
      assert.ok(adott[Math.floor(adott.length * 0.1)] >= (n > 2 ? 3 : 1), `${n} fő: 10%: ${adott[Math.floor(adott.length * 0.1)]}`);
    }
    const m = times.sort((a, b) => a - b)[times.length >> 1];
    assert.ok(m > 45 && m < 62, `medián ${m}`);
  });
  test('aki mindig a lehető legmesszebb fut, nem nyer túl gyakran', () => {
    let nyert = 0;
    const N = 100;
    for (let seed = 1; seed <= N; seed++) {
      const g = game(seed, 4, 0, (s) => (s === seed % 4 ? 'tavoli' : 'atlag'));
      play(g);
      const p = g.w.seats.slice(0, 4).map((s) => s.score);
      if (p[seed % 4] === Math.max(...p)) nyert++;
    }
    assert.ok(nyert / N < 0.45, `${(nyert / N * 100).toFixed(0)}%`);
  });
  test('négy robbanás; mindig a legtisztább kapja az újat; öt főtől a végén kettő van; a legkevésbé kormos nyer', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const n = 2 + seed % 5, g = game(seed, n), db: number[] = [];
      let was = '';
      play(g, (s) => {
        if (s.phase === 'jon' && was !== 'jon') { db.push(s.lombik.length); const min = Math.min(...s.korom.filter((k) => k >= 0)); assert.equal(s.korom[s.lombik[0].slot], min); }
        was = s.phase;
      });
      assert.equal(db.length, ROBBANAS);
      assert.deepEqual(db, n >= 5 ? [1, 1, 2, 2] : [1, 1, 1, 1]);
      const p = g.w.seats.slice(0, n).map((s) => s.score), nyertes = p.indexOf(Math.max(...p)), kor = g.r.korom.slice(0, n), legjobb = Math.min(...kor);
      assert.equal(kor[nyertes], legjobb);
      assert.equal(g.r.tartott[nyertes], Math.min(...g.r.tartott.slice(0, n).filter((_, i) => kor[i] === legjobb)));
    }
  });
  test('egy érintés egy átadás; 1,5 mp-ig nem kapja vissza; akin robbant, 4 mp-ig védett', () => {
    const g = game(3, 3, 3), { actors } = g.w;
    while (g.state().phase !== 'megy') g.w.step(DT);
    const ki = g.state().lombik[0].slot, [masik, harmadik] = [0, 1, 2].filter((i) => i !== ki), all = () => { actors[ki].x = 5; actors[ki].z = 0; actors[masik].x = 5; actors[masik].z = 1.2; actors[harmadik].x = -6; actors[harmadik].z = 0; };
    let t = 0;
    for (; g.state().lombik[0].slot === ki; t += DT) { all(); g.w.step(DT); assert.ok(t < 1); }
    assert.equal(g.state().lombik[0].slot, masik);
    for (t = 0; g.state().lombik[0].slot === masik && g.state().phase === 'megy'; t += DT) { all(); g.w.step(DT); }
    assert.ok(t >= TIMING.visszaadas - 0.05 && t < TIMING.visszaadas + 0.1, `${t}`);
    // Mindenki távol egymástól: akinél van, azon robban.
    let robbant = -1;
    while (robbant < 0) { [0, 1, 2].forEach((i) => { actors[i].x = Math.sin(i * 2.1) * 6; actors[i].z = Math.cos(i * 2.1) * 6; }); robbant = g.w.step(DT).find((e) => e.type === 'boom')?.slot ?? -1; }
    assert.equal(g.state().korom[robbant], 1);
    while (g.state().phase !== 'megy') g.w.step(DT);
    const uj = g.state().lombik[0].slot;
    assert.notEqual(uj, robbant);
    const veg = Math.floor((TIMING.vedett - 0.1) / DT);
    for (let i = 0; i < veg; i++) { [0, 1, 2].forEach((s) => { actors[s].x = s === uj ? 5 : s === robbant ? 5 + ERINT * 0.4 : -6; actors[s].z = 0; }); g.w.step(DT); assert.equal(g.state().lombik[0].slot, uj); }
    for (let i = 0; i < 20; i++) { [0, 1, 2].forEach((s) => { actors[s].x = s === uj ? 5 : s === robbant ? 5 + ERINT * 0.4 : -6; actors[s].z = 0; }); g.w.step(DT); }
    assert.equal(g.state().lombik[0].slot, robbant);
  });
  test('az utolsó lombik duplán kormoz és duplán fizet, előtte kiírja: DUPLA!, így az utolsó robbanás is fordíthat', () => {
    let fordult = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const n = 2 + seed % 5, g = game(seed, n), counts: (number | null)[] = []; let k = 0, elso = -1;
      play(g, (s, e) => {
        const c = g.r.count, bumm = e.filter((x) => x.type === 'boom').map((x) => x.slot), p = g.w.seats.slice(0, n).map((q) => q.score);
        if (c !== counts.at(-1)) counts.push(c);
        if (!bumm.length) return;
        k++; const suly = k === ROBBANAS ? 2 : 1;
        for (const x of e) if (x.type === 'score') assert.equal(x.points, 10 * suly);
        assert.equal(e.filter((x) => x.type === 'score').length, n - bumm.length);
        if (k === ROBBANAS - 1) elso = p.indexOf(Math.max(...p));
      });
      assert.deepEqual(counts, [null, 4, null]); assert.equal(k, ROBBANAS);
      const p = g.w.seats.slice(0, n).map((q) => q.score); if (p.indexOf(Math.max(...p)) !== elso) fordult++;
    }
    assert.ok(fordult > 6, `${fordult}/25`);
  });
  test('nem robban annak a kezében, aki csak most kapta, de a kanóc így sem húzható a végtelenségig', () => {
    let kesett = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const n = 3 + seed % 4, g = game(seed, n); let ota = 0;
      play(g, (s, e) => { if (e.some((x) => x.type === 'boom')) { if (ota < TIMING.turelem - 0.05) kesett++; } if (s.phase === 'megy') { ota = Math.min(...s.lombik.map((l) => l.ota)); assert.ok(s.t < TIMING.max[s.n] + TIMING.halaszt + 0.05); } });
    }
    assert.ok(kesett < 6, `${kesett}`);
  });
  test('aki az utolsó pillanatban adta tovább, arról jelzés megy', () => {
    let hajszal = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = game(seed, 4); let volt = -1, kitol = -1;
      play(g, (s, e) => { for (const x of e) { if (x.type === 'hit' && x.by !== undefined) kitol = x.by; if (x.type === 'safe') { hajszal++; assert.equal(x.slot, kitol); assert.ok(e.some((y) => y.type === 'boom' && y.slot !== x.slot)); } } volt = s.n; });
      assert.equal(volt, ROBBANAS);
    }
    assert.ok(hajszal > 5, `${hajszal}`);
  });
  test('ha a gazda kilép, a legközelebbi kapja meg, röptében is, és a robbanás nem marad el', () => {
    for (const phase of ['jon', 'megy'] as const) {
      const g = game(11, 4, 4); while (g.state().phase !== phase) g.w.step(DT);
      const ki = g.state().lombik[0].slot, rest = [0, 1, 2, 3].filter((i) => i !== ki), kozel = rest[2];
      const all = () => { [ki, ...rest].forEach((s, k) => Object.assign(g.w.actors[s], { x: [6, -6, 0, 5][k], z: [0, 0, -6, 4][k], vx: 0, vz: 0 })); };
      all(); g.w.seats[ki].out = true; let boom = -1;
      for (let i = 0; i < 60 * 25 && boom < 0; i++) { all(); const e = g.w.step(DT); if (g.state().phase === 'megy' && i > 60) assert.equal(g.state().lombik[0]?.slot, kozel); boom = e.find((x) => x.type === 'boom')?.slot ?? -1; }
      assert.equal(boom, kozel, phase); assert.equal(g.state().korom[ki], -1);
    }
  });
  test('véletlen kar, ki-be lépő játékosok, 2-6 fő: nincs NaN, nem ragad be, és egyedül maradva is véget ér', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = game(seed, 6, 6), r = new Rng(seed * 13);
      play(g, (s) => {
        const slot = r.int(0, 5);
        if (r.chance(0.2)) g.w.setMove(slot, r.range(-1, 1), r.range(-1, 1));
        if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
        if (r.chance(0.006)) g.w.seats[slot].out = !g.w.seats[slot].out;
        if (r.chance(0.004)) g.w.resetSlot(slot);
        for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.vx, f.vz, f.angle].every(Number.isFinite));
        for (const l of s.lombik) assert.ok(l.slot >= 0 && l.slot < 6);
      });
    }
    const g = game(3, 2, 2); for (let i = 0; i < 200; i++) g.w.step(DT); g.w.seats[1].out = true; assert.ok(play(g) < 90);
  });
});

test('lombik: a négy robbanás négyféle lombik, meccsenként más sorrendben, és a rugós felpattintja, aki átadja', () => {
  const sorok = new Set<string>(); let pattant = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = game(seed), sor: number[] = [];
    play(g, (s, e) => { if (s.phase === 'megy') { sor[s.n] = s.fajta; if (s.fajta === RUGOS && e.some((x) => x.type === 'hit' && x.by !== undefined)) pattant += Number(g.w.actors.some((a) => a.vy > FAJTA.rugo - 2)); } });
    assert.equal(new Set(sor).size, LOMBIKOK.length); sorok.add(sor.join());
  }
  assert.ok(sorok.size >= 6 && pattant > 5, `${sorok.size} ${pattant}`);
});
