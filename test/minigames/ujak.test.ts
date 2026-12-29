import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Csontdaru } from '../../src/minigames/csontdaru/rules.ts';
import { ARANY, DARABOK, DOL, ESES, ROVAS, type CsontdaruState } from '../../src/minigames/csontdaru/state.ts';
import { IDO as R, VALASZ } from '../../src/minigames/rontgen/rules.ts';
import { CSOPORTOK, ertek, HOSSZ, KOROK, TARGYAK, type RontgenState } from '../../src/minigames/rontgen/state.ts';
import { ELERHETO, FUT, IDO, MENETEK, res } from '../../src/minigames/zuhanas/rules.ts';
import { FAJTAK, SZEL, SZINTEK, VALL, VIHAR, type Sor, type ZuhanasState } from '../../src/minigames/zuhanas/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { stat } from 'node:fs/promises';

const DT = 1 / 60;
function game<S>(id: string, players: number, humans = players, seed = 3) {
  const w = new World(seed, id); w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); }); w.setMode(id);
  const run = (mp: number, each: () => void = () => {}) => { const e: WorldEvent[] = []; for (let i = 0; i < Math.round(mp * 60); i++) { each(); e.push(...w.step(DT)); } return e; };
  const until = (ok: () => boolean, each: () => void = () => {}, max = 150) => { const e: WorldEvent[] = []; for (let i = 0; i < max * 60; i++) { if (ok()) return e; each(); e.push(...w.step(DT)); } assert.fail('nem jött el'); };
  return { w, s: () => w.extra() as S, run, until };
}

describe('zuhanórepülés', () => {
  /** Belső állapot, hogy egy ütközés pontosan előállítható legyen. */
  interface Inner { sorok: Sor[]; sulyok: { id: number; x: number; y: number }[]; szint: number[]; kovSor: number; t: number }
  const start = (n: number) => { const g = game<ZuhanasState>('zuhanas', n); g.until(() => g.s().phase === 'megy'); const r = g.w.rules as unknown as Inner; r.kovSor = 1e9; r.sorok = []; return { ...g, r }; };
  const fal = (r: Inner, slot: number, x = 0) => r.sorok.push({ id: 900 + r.sorok.length, y: SZINTEK[Math.min(2, r.szint[slot])] - 1.3, fajta: 'cso', tomb: [[x, 1.2]] });
  test('csak vízszintesen mozog, és nem mehet ki az aknából', () => {
    const { w, run } = start(2); w.actors[1].x = -8; run(0.5); const y = w.actors[0].y; assert.equal(w.controls(0).stick, false); w.press(0, 'right', 1); run(3); assert.ok(Math.abs(w.actors[0].x - SZEL) < 0.01); assert.ok(Math.abs(w.actors[0].y - y) < 0.05); assert.equal(w.actors[0].z, 0);
  });
  test('irányváltás két ujjal, felengedéskor gyors fékezés', () => {
    const { w, run } = start(2), a = w.actors[0];
    a.x = 0; w.actors[1].x = -8;
    w.press(0, 'right', 0); w.release(0, 'right'); run(0.08); assert.ok(a.x > 0);
    w.press(0, 'right', 1); run(0.12); assert.ok(a.vx > 9);
    w.press(0, 'left', 2); run(0.1); assert.ok(a.vx < -8);
    w.release(0, 'left'); run(0.1); assert.ok(a.vx > 8);
    w.release(0, 'right'); run(0.1); assert.ok(Math.abs(a.vx) < 0.2);
  });
  test('az ütközés egy szinttel feljebb visz és rövid védelmet ad, a harmadik után rövid jelzéssel lecsap a villám, és a másik nyeri a menetet', () => {
    const { w, r, s, run, until } = start(3); w.actors.forEach((a, i) => { a.x = i * 5 - 5; }); w.actors[0].x = 0; w.actors[1].x = 8; w.actors[2].x = -8;
    fal(r, 0); let e = run(0.4); assert.equal(s().szint[0], 1); assert.equal(e.filter((x) => x.type === 'hit').length, 1); assert.equal(s().vedett[0], true);
    r.sorok = []; fal(r, 0); run(0.3); assert.equal(s().szint[0], 1, 'védett'); r.sorok = []; run(IDO.ved);
    fal(r, 0); run(0.4); assert.equal(s().szint[0], 2); r.sorok = []; run(IDO.ved); fal(r, 0); e = run(0.4);
    assert.deepEqual(s().fogva, [0], 'a felhőben ragadt'); assert.equal(s().villam?.slot, 0, 'a villám előbb jelez'); assert.ok(!e.some((x) => x.type === 'out')); r.sorok = []; e = run(IDO.villam);
    assert.equal(s().szint[0], 3); assert.ok(e.some((x) => x.type === 'out' && x.slot === 0)); r.sorok = [];
    assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['BAL', 'DOBD!', 'JOBB']); assert.deepEqual(w.controls(1).buttons.map(b => b.label), ['BAL', 'JOBB']);
    r.szint[1] = 3; until(() => s().phase === 'vege'); run(1); assert.ok(w.seats[2].score > w.seats[0].score);
  });
  test('hibátlan idő és a nehezék is lejjebb visz egy szinttel', () => {
    const { w, r, s, run } = start(2); w.actors[0].x = 0; w.actors[1].x = 7; r.szint[0] = 2; run(IDO.gyogyul + 0.1); assert.equal(s().szint[0], 1);
    r.sulyok.push({ id: 1, x: 0, y: SZINTEK[1] - 1 }); run(0.3); assert.equal(s().szint[0], 0);
  });
  test('a kiesett csavarja odébb lök, de szintet nem vesz el, és csak néha dobhat', () => {
    const { w, r, s, run } = start(3); w.actors[1].x = 0.3; w.actors[2].x = 8; r.szint[0] = 3; w.actors[0].x = 0; run(0.1);
    w.press(0, 'tap', 1); w.press(0, 'tap', 2); assert.equal(s().csavarok.length, 1); const e = run(1.2); assert.ok(e.some((x) => x.type === 'hit' && x.slot === 1)); assert.equal(s().szint[1], 0); assert.ok(w.actors[1].x > 0.8);
  });
  test('a vihar végül mindenkit elér, egyenként csap le, előtte mindig jelez, és egy győztes marad', () => {
    const { r, s, until } = start(4); let lent = VIHAR, celzott = -1, ota = 0; const kiestek: number[] = [];
    until(() => s().phase === 'vege', () => {
      r.sorok = []; r.kovSor = 1e9; const m = s(); lent = Math.min(lent, m.vihar);
      m.szint.forEach((n, i) => { if (n === 3 && i < 4 && !kiestek.includes(i)) { kiestek.push(i); assert.equal(celzott, i); assert.ok(ota >= IDO.villam - 0.05, `csak ${ota} mp jelzés`); } });
      if (m.villam) { ota = m.villam.slot === celzott ? ota + DT : DT; celzott = m.villam.slot; } else if (!kiestek.includes(celzott)) ota = 0;
    }, 45);
    assert.ok(lent < SZINTEK[1]); assert.equal(s().szint.slice(0, 4).filter((n) => n < 3).length, 1, 'pontosan egy győztes');
  });
  test('minden sorban van elég széles rés, és az előző résekből odaérhetsz', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { s, until, w } = game<ZuhanasState>('zuhanas', 6, 0, seed), seen = new Map<number, Sor>(); until(() => w.done, () => { for (const x of s().sorok) seen.set(x.id, x); });
      assert.ok(seen.size > 20);
      for (const { tomb } of seen.values()) {
        let from = -SZEL - VALL, most = 0; for (const [x, f] of [...tomb].sort((a, b) => a[0] - b[0])) { most = Math.max(most, x - f - from); from = Math.max(from, x + f); } most = Math.max(most, SZEL + VALL - from);
        assert.ok(most >= 1.9, `${most}`);
      }
      assert.equal(s().menet, MENETEK);
    }
  });
  test('a rések nem olvadnak össze, és minden résből odaérhetsz a következő sor valamelyik réséhez', () => {
    interface Sorsolo { t: number; resek: number[]; sor(k: number): Sor }
    for (let seed = 1; seed <= 40; seed++) {
      const { w } = game<ZuhanasState>('zuhanas', 2 + (seed % 5), 0, seed), r = w.rules as unknown as Sorsolo;
      for (let n = 0; n < 60; n++) {
        const elozo = r.resek, k = (n % 21) / 20; r.sor(k); const uj = r.resek, fel = res(k);
        for (const x of elozo) assert.ok(uj.some((y) => Math.abs(x - y) <= ELERHETO), `${x} -> ${uj}`);
        assert.ok(uj.some((y) => elozo.every((x) => Math.abs(x - y) > 1.8)), 'nem lehet végig egy helyben maradni');
        uj.forEach((x, i) => { assert.ok(Math.abs(x) + fel <= SZEL + VALL + 1e-9); if (i) assert.ok(x - uj[i - 1] >= 2 * fel + 1.6 - 1e-9, `összeért: ${uj}`); });
      }
    }
  });
  test('két játékos közé és a falhoz szorulva is ki lehet jutni, de a koccanás a másikat is meglöki', () => {
    // Középen egy ember, két oldalról teljes erővel ránehezedik a másik kettő.
    for (const ki of [1, -1]) {
      const { w, run } = start(3); w.actors.forEach((a, i) => { a.x = [0, -0.9, 0.9][i]; a.vx = 0; }); w.press(1, 'right', 1); w.press(2, 'left', 1); run(0.3);
      const innen = w.actors[0].x; w.press(0, ki > 0 ? 'right' : 'left', 1); run(0.75); assert.ok((w.actors[0].x - innen) * ki > 0.6 * FUT * 0.75, `beragadt: ${innen} -> ${w.actors[0].x}`);
    }
    const f = start(2); f.w.actors[0].x = SZEL; f.w.actors[1].x = SZEL - 0.9; f.w.press(1, 'right', 1); f.run(0.3); f.w.press(0, 'left', 1); f.run(0.75); assert.ok(f.w.actors[0].x < SZEL - 4, `a falnál ragadt: ${f.w.actors[0].x}`);
    const l = start(2); l.w.actors[0].x = -2; l.w.actors[1].x = 2; l.w.press(0, 'right', 1); let lokes = 0; l.run(0.8, () => { lokes = Math.max(lokes, l.w.actors[1].vx); }); assert.ok(lokes > 3, `nem érződik a koccanás: ${lokes}`);
  });
});

describe('röntgen', () => {
  const start = (n = 2) => { const g = game<RontgenState>('rontgen', n); g.until(() => g.s().phase === 'kerdes'); return g; };
  const jo = (s: RontgenState) => s.targyak.map((t) => s.valaszok.indexOf(t));
  test('minden tárgynak van neve és képe, és egy csoportban négy különböző van', async () => {
    assert.ok(CSOPORTOK.length >= 2 * KOROK); for (const c of CSOPORTOK) assert.equal(new Set(c).size, 4); assert.equal(CSOPORTOK.flat().length, Object.keys(TARGYAK).length); assert.deepEqual(new Set(CSOPORTOK.flat()), new Set(Object.keys(TARGYAK)));
    for (const id of [...Object.keys(TARGYAK), 'test', 'bordak']) assert.ok((await stat(`public/premium/rtg-${id}.webp`)).size > 1000, id);
  });
  test('a korai jó tipp többet ér, a rossz semmit, és nem lehet meggondolni', () => {
    assert.deepEqual([0, 1.9, 2, 5, 7, 9.9].map(ertek), [5, 5, 4, 3, 2, 1]);
    const { w, s, run, until } = start(3), [n] = jo(s());
    w.press(0, VALASZ[n], 1); w.press(0, VALASZ[(n + 1) % 4], 2); run(5); w.press(1, VALASZ[n], 1); w.press(2, VALASZ[(n + 1) % 4], 1);
    assert.deepEqual(s().tippek.slice(0, 3), [[-1], [-1], [-1]], 'a kijelző nem árulja el, mit tippelt');
    until(() => s().phase === 'valasz'); assert.deepEqual(w.seats.slice(0, 3).map((x) => x.score), [5, 3, 0]); assert.deepEqual(s().tippek[0], [n]);
  });
  test('a telefon mind a négy nevet kiírja, és megjelöli a választottat', () => {
    const { w, s } = start(); w.press(0, 'v3', 1); const { buttons, stick } = w.controls(0);
    assert.equal(stick, false); assert.deepEqual(buttons.map((b) => b.label), s().valaszok.map((v) => TARGYAK[v].nev)); assert.deepEqual(buttons.map((b) => !!b.on), [false, false, true, false]); assert.ok(w.controls(1).buttons.every((b) => !b.on));
  });
  test('az utolsó körben két tárgy van, mindkettő kell, és duplán számít', () => {
    const { w, s, until } = start(3); until(() => s().kor === KOROK - 1 && s().phase === 'kerdes'); const n = jo(s()), rossz = [0, 1, 2, 3].filter((x) => !n.includes(x)); assert.equal(new Set(n).size, 2);
    const elott = w.seats.map((x) => x.score); for (const x of n) w.press(0, VALASZ[x], 1); w.press(1, VALASZ[n[0]], 1); w.press(1, VALASZ[rossz[0]], 2); w.press(2, VALASZ[n[0]], 1);
    until(() => s().phase === 'valasz'); assert.deepEqual(w.seats.slice(0, 3).map((x, i) => x.score - elott[i]), [10, 0, 0]); until(() => w.done);
  });
  test('ha senki sem tippel, akkor is végigmegy', () => { const { w, until } = start(); let t = 0; until(() => w.done, () => { t += DT; }); assert.ok(t < KOROK * (HOSSZ + R.valasz + R.keszul) + 1); });
});

describe('csontdaru', () => {
  const start = (n = 2) => { const g = game<CsontdaruState>('csontdaru', n), b = g.w.rules as unknown as { sor: number[]; tornyok: { jon: number }[] }; b.sor.fill(0); b.tornyok.forEach((t) => { t.jon = 0; }); g.run(0.5); return { ...g, r: g.w.rules as unknown as Csontdaru }; };
  type G = ReturnType<typeof start>;
  /** Addig vár, amíg a daru ennyire van a torony tetejétől, aztán ejt. */
  const ejt = ({ w, s, until, run }: G, slot: number, d: number) => { const t = () => s().tornyok[slot]!, cel = () => t().csont.at(-1)! + t().billeg + d; until(() => !t().esik && Math.abs(t().daru - cel()) < 0.06); const e = [...(w.press(slot, 'tap', 1), []), ...run(ESES + 0.03)]; run(0.8); return e; };
  test('a pontos ejtés magasít, sorozatot számol és kiegyenesít; a ferde csak magasít', () => {
    const g = start(); ejt(g, 0, 0.7); const a = g.s().tornyok[0]!; assert.equal(a.csont.length, 2); assert.equal(a.sor, 0); assert.ok(a.csont[1] > 0.45);
    ejt(g, 0, 0); ejt(g, 0, 0); const b = g.s().tornyok[0]!; assert.equal(b.csont.length, 4); assert.equal(b.sor, 2); assert.ok(b.csont.at(-1)! < a.csont[1]);
  });
  test('ötféle darab jön, mindenkinek ugyanabban a sorrendben, és a pontosan ejtett aranycsont kettőt ér', () => {
    const g = start(), b = g.w.rules as unknown as { tornyok: { jon: number }[] }; b.tornyok[0].jon = b.tornyok[1].jon = ARANY; ejt(g, 0, 0); assert.deepEqual(g.s().tornyok[0]!.fajta, [0, ARANY, ARANY]); assert.equal(g.s().tornyok[0]!.sor, 1);
    ejt(g, 1, 0.7); assert.deepEqual(g.s().tornyok[1]!.fajta, [0, ARANY], 'ferdén csak egyet');
    for (let seed = 1; seed <= 10; seed++) { const w = new World(seed); w.setMode('csontdaru'); const { sor } = w.rules as unknown as { sor: number[] }; assert.ok(new Set(sor).size === DARABOK.length); for (let i = 0; i < sor.length; i += 6) assert.ok(sor.slice(i, i + 6).filter((x) => x === ARANY).length === 1); for (let i = 0; i < 1500; i++) { w.step(DT); for (const t of (w.extra() as CsontdaruState).tornyok) assert.ok(!t || t.fajta.length === t.csont.length); } }
  });
  test('a mellé ejtett csont elvész, és nem lehet esés közben újat dobni', () => {
    const g = start(); g.until(() => Math.abs(g.s().tornyok[0]!.daru) > 1.6); g.w.press(0, 'tap', 1); g.w.press(0, 'tap', 2); g.run(1); const t = g.s().tornyok[0]!; assert.equal(t.csont.length, 1); assert.equal(t.melle, 1);
  });
  test('a túl ferde torony felső három csontja ledől, az alap megmarad', () => {
    const g = start(); for (let i = 0; i < 6 && !g.s().tornyok[0]!.ledolt; i++) ejt(g, 0, 0.8); const t = g.s().tornyok[0]!; assert.equal(t.ledolt, 1); assert.ok(t.csont.length >= 1 && Math.abs(t.csont.at(-1)!) < DOL);
  });
  test('három mellé ejtés összedönti az egész tornyot; a pontos ejtés minden rovást töröl, a ferde egyet', () => {
    const melle = (g: G) => { const t = () => g.s().tornyok[0]!; g.until(() => !t().esik && Math.abs(t().daru - t().csont.at(-1)!) > 1.6); g.w.press(0, 'tap', 1); const e = g.run(ESES + 0.03); g.run(0.8); return e; };
    const g = start(), t = () => g.s().tornyok[0]!; for (let i = 0; i < 4; i++) ejt(g, 0, 0); assert.equal(t().csont.length, 5);
    melle(g); melle(g); assert.equal(t().rovas, ROVAS - 1); assert.equal(t().csont.length, 5, 'két hiba még csak idő');
    ejt(g, 0, 0.7); assert.equal(t().rovas, 1); melle(g); assert.equal(t().rovas, 2); ejt(g, 0, 0); assert.equal(t().rovas, 0); assert.equal(t().csont.length, 7);
    melle(g); melle(g); const e = melle(g); assert.deepEqual(t().csont, [0]); assert.equal(t().romba, 1); assert.equal(t().rovas, 0); assert.ok(e.some((x) => x.type === 'boom' && x.slot === 0));
    const var_ = t().daru; g.w.press(0, 'tap', 9); g.run(0.1); assert.equal(t().esik, null, 'az omlás után egy ideig nincs új csont'); assert.notEqual(t().daru, var_);
  });
  test('a gomb nyomkodása nem fizetődik ki: célzás nélkül a könnyű gép is messze magasabbra épít', () => {
    for (const gyakran of [5, 12, 40]) {
      let spam = 0, gep = 0, omlas = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const g = game<CsontdaruState>('csontdaru', 3, 1, seed); g.w.skill.fill(0); let n = 0; g.until(() => g.w.done, () => { if (n++ % gyakran === 0) g.w.press(0, 'tap', n); });
        const t = g.s().tornyok; spam += t[0]!.csont.length - 1; assert.ok(t[0]!.csont.length < Math.max(t[1]!.csont.length, t[2]!.csont.length), `${gyakran}/${seed}: nyomkodással nyert`); gep += (t[1]!.csont.length + t[2]!.csont.length) / 2 - 1; omlas += t[0]!.romba;
      }
      assert.ok(omlas >= 12, `${gyakran}: ${omlas} omlás`); assert.ok(spam < gep / 2, `${gyakran}: ${spam} és ${gep}`);
    }
  });
  test('a legmagasabb torony nyer, a leghosszabb pontos sorozat egy ráadás pont', () => {
    const g = start(3); ejt(g, 0, 0); ejt(g, 0, 0); ejt(g, 1, 0.5); ejt(g, 1, 0.4); ejt(g, 1, -0.6); g.until(() => g.w.done); assert.deepEqual(g.w.seats.slice(0, 3).map((x) => x.score), [2, 2, 0]);
  });
});

test('zuhanas: minden menetben más napszak és más két akadály jön, három menet alatt mind a hat sorra kerülhet', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = new World(seed); w.setMode('zuhanas'); const nap = new Set<number>(), fajta: Set<string>[] = [];
    while (!w.done) { const s = w.extra() as ZuhanasState; nap.add(s.napszak); (fajta[s.menet] ??= new Set()); s.sorok.forEach((o) => fajta[s.menet].add(o.fajta)); w.step(1 / 60); }
    assert.equal(nap.size, 3); fajta.forEach((f) => assert.ok(f.size <= 2)); const mind = fajta.flatMap((f) => [...f]); assert.equal(new Set(mind).size, mind.length); mind.forEach((f) => assert.ok((FAJTAK as readonly string[]).includes(f)));
  }
});
