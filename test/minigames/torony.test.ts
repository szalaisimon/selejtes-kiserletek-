import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Torony, type Csapda } from '../../src/minigames/donto/torony/rules.ts';
import {
  BARD, CSONT, elerheto, EMELET, FEL, GEJZIR, JELZES, LAB, LOG, MASZIK, RANT, REPED, TETO, type Bard, type Mod, type Polc, type PolcFajta,
} from '../../src/minigames/donto/torony/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Belso {
  t: number; kovetkezo: number; tasakDb: number; szakasz: number; sav: number; lives: number[]; win: number[]; ut: number; tempo: number;
  polcok: (Polc & { v: number; kor: number })[]; felso: Polc[]; csucs: Polc | null; csucsKor: number; bemutato: Torony['bemutato'];
  szemely: { ved: number; mod: Mod; mt: number; polc: number; kit: number; ero: number; raz: number; baj: string; ota: number; u: number; bosszu: number; csuszos: number }[];
  bardok: (Bard & { volt: number })[]; rugok: { id: number; x: number; y: number; k: number; p: number }[];
  tasak: { p: number; u: number } | null;
  polc: (x: number, y: number, w: number, f: PolcFajta) => Belso['polcok'][number]; epit: () => void; sullyed: (dt: number) => void; dob: (c: Csapda) => void; elvitt: Record<string, number>;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'torony';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  const r = w.rules as unknown as Belso;
  r.bemutato.atugor();
  if (!bot) { r.kovetkezo = Infinity; r.tasakDb = 99; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  /** Üres torony, csak a megadott polcokkal: se süllyedés, se új emelet. */
  const terep = (...p: [number, number, number, PolcFajta?][]) => { r.t = 5; r.sav = -9; r.sullyed = () => { r.polcok.forEach((q) => ((q as unknown as { block: { top: number } }).block.top = q.y)); }; r.polcok = []; return p.map(([x, y, b, f = 0]) => r.polc(x, y, b, f)); };
  const allj = (i: number, x: number, y: number) => { w.actors[i].place(x, y, 0); r.szemely[i].mod = 0; };
  return { w, r, fut, terep, allj, all: () => (w.extra() as DontoState).torony! };
}
const maszik = (g: ReturnType<typeof game>, i: number) => { g.w.press(i, 'jump', 1); g.fut(0.2); g.w.press(i, 'grab', 2); g.fut(0.2); };

test('Savtorony: egy emelet ugrással nem, ugrással és kapással viszont mindig megmászható', () => {
  const g = game(2), { w, r } = g, [, fel] = g.terep([0, 0, 8], [0, EMELET, 8]);
  g.allj(0, 0, 0); g.allj(1, 3.5, 0);
  let csucs = 0;
  w.press(0, 'jump', 1);
  g.fut(0.9, () => { csucs = Math.max(csucs, w.actors[0].y); });
  assert.ok(csucs > 2 && csucs < EMELET - 0.3, 'csak ugrással: ' + csucs);
  assert.equal(w.actors[0].y, 0);
  maszik(g, 0);
  assert.equal(r.szemely[0].mod, 1); assert.equal(r.szemely[0].polc, fel.id);
  assert.ok(Math.abs(w.actors[0].y - (EMELET - LOG)) < 0.1, 'a kezénél fogva lóg: ' + w.actors[0].y);
  g.fut(1);
  assert.equal(r.szemely[0].mod, 1, 'magától nem esik le');
  w.setMove(0, 0, -1); g.fut(MASZIK + 0.15); w.setMove(0, 0, 0);
  assert.ok(w.actors[0].grounded && Math.abs(w.actors[0].y - EMELET) < 0.01, 'fölhúzta magát');
});

test('Kapás: az ugrás bármelyik szakaszában fog, a polctól távol viszont a levegőbe kap', () => {
  for (const mikor of [0.05, 0.15, 0.3, 0.45]) {
    const g = game(2); g.terep([0, 0, 8], [0, EMELET, 4]); g.allj(0, 0.5, 0); g.allj(1, -3.5, 0);
    g.w.press(0, 'jump', 1); g.fut(mikor); g.w.press(0, 'grab', 2); g.fut(0.3);
    assert.equal(g.r.szemely[0].mod, 1, mikor + ' mp-nél is elkapja');
  }
  const g = game(2); g.terep([0, 0, 11], [-3, EMELET, 3]); g.allj(0, 1, 0); g.allj(1, 5, 0);
  maszik(g, 0);
  assert.equal(g.r.szemely[0].mod, 0);
});

test('Lerántás: aki a másik alá áll, és KAPÁST nyom, bő egy másodperc múlva a helyére kerül, a másik leesik', () => {
  for (const log of [false, true]) {
    const g = game(2), { w, r } = g, [, fel] = g.terep([0, 0, 8], [0, EMELET, 4], [0, EMELET * 2, 3]);
    g.allj(0, -3, 0); g.allj(1, 0.2, EMELET);
    if (log) { g.allj(1, 0.2, 0); maszik(g, 1); }
    g.allj(0, 0, 0); w.press(0, 'grab', 2); g.fut(0.1);
    assert.deepEqual([r.szemely[0].mod, r.szemely[0].kit], [2, 1], log ? 'lógó láb' : 'álló láb');
    const e = g.fut(RANT.ido + 0.05);
    assert.ok(e.some((v) => v.type === 'drop' && v.slot === 1 && v.by === 0));
    assert.equal(r.szemely[1].baj, 'rant');
    if (log) w.setMove(0, 0, -1);
    g.fut(1.2);
    assert.ok(Math.abs(w.actors[0].y - fel.y) < 0.05, 'a húzó van fent');
    assert.ok(w.actors[1].y < 0.05 || r.szemely[1].mod === 4, 'a másik lent');
    assert.deepEqual(r.lives[0], 5, 'maga a rántás nem visz életet');
  }
});

test('Véletlenül senki sem ránt: ugorva a KAPÁS mindig polcot fog, akkor is, ha láb van előtte', () => {
  const g = game(2), { r } = g; g.terep([0, 0, 8], [0, EMELET, 4]); g.allj(1, 0, EMELET); g.allj(0, 0, 0);
  maszik(g, 0);
  assert.equal(r.szemely[0].mod, 1); assert.equal(r.szemely[1].raz, 0);
});

test('Lerázás: öt gyors UGRÁS leveri a lábba kapaszkodót, és egy darabig nem is foghatja meg újra', () => {
  const g = game(2), { w, r } = g; g.terep([0, 0, 8], [0, EMELET, 4]);
  g.allj(1, 0, EMELET); g.allj(0, 0, 0); w.press(0, 'grab', 1); g.fut(0.05);
  assert.equal(r.szemely[0].mod, 2);
  for (let k = 0; k < RANT.raz - 1; k++) { w.press(1, 'jump', k); g.fut(0.1); }
  assert.equal(r.szemely[0].mod, 2, 'négy még kevés');
  w.press(1, 'jump', 9);
  assert.equal(r.szemely[0].mod, 0); assert.ok(r.szemely[1].csuszos > 0.5);
  g.fut(0.6);
  assert.ok(Math.abs(w.actors[1].y - EMELET) < 0.01, 'aki rázott, a helyén maradt');
});

test('Emberlánc: a legalsó mindenkit magával ránt', () => {
  const g = game(4), { w, r } = g, [p] = g.terep([0, 9, 3], [0, 0, 11]);
  Object.assign(r.szemely[0], { mod: 1, polc: p.id, u: 0 });
  for (const i of [1, 2]) Object.assign(r.szemely[i], { mod: 2, kit: i - 1, ero: 0 });
  g.allj(3, -5, 0); g.fut(0.05);
  assert.ok(Math.abs(w.actors[2].y - (9 - LOG - 2 * LAB)) < 0.05, 'egymás alatt lógnak');
  assert.equal(r.szemely[1].ero, 0, 'akinek a lábán lógnak, az nem ránt');
  const e = g.fut(RANT.lanc + 0.05);
  assert.deepEqual(e.filter((v) => v.type === 'drop').map((v) => v.slot).sort(), [0, 1, 2]);
  assert.deepEqual(r.szemely.slice(0, 3).map((q) => q.mod), [0, 0, 0]);
});

test('Fejre ugrás: a felső kicsit pattan, az alsót félrelöki, élet nem jár érte', () => {
  const g = game(2), { w, r } = g; g.terep([0, 0, 11]);
  g.allj(1, 0, 0); g.allj(0, -0.1, 3); w.actors[0].grounded = false; w.actors[0].vy = -3;
  const e = g.fut(1.2);
  assert.ok(e.some((v) => v.type === 'hit' && v.slot === 1 && v.by === 0));
  assert.ok(w.actors[1].x > 0.6, 'arrébb csúszott: ' + w.actors[1].x);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
});

test('Generálás: minden polcról elérhető egy szilárd polc a következő emeleten, mindkét szakaszban és az átalakuláskor', () => {
  for (let seed = 0; seed < 60; seed++) {
    const { r } = game(2, { seed: seed * 7919 + 1 });
    const nez = (mikor: string) => {
      const ep = r.polcok.filter((p) => p.k === 0), felso = Math.max(...ep.map((p) => p.y));
      for (const p of ep) if (p.y < felso - 0.1) assert.ok(ep.some((q) => q.f === 0 && q.y > p.y + 1 && elerheto(p, q)), `${mikor}, ${seed}. mag, ${p.x} ${p.y}`);
      for (const p of ep) assert.ok(Math.abs(p.x) + p.w / 2 <= FEL + 0.05);
    };
    const maszas = (mp: number) => { for (let k = 0; k < mp * 60; k++) { r.t += dt; r.sav = -50; r.tempo = 3; for (const p of r.polcok) p.y -= 3 * dt; r.polcok = r.polcok.filter((p) => p.y > -4); r.epit(); } };
    maszas(8); nez('1. szakasz');
    r.t = 16.01; (r as unknown as { szakaszol: () => void }).szakaszol(); assert.equal(r.szakasz, 2);
    nez('átalakulás');
    maszas(16); nez('2. szakasz');
    r.t = 38.01; r.csucsKor = r.t; (r as unknown as { szakaszol: () => void }).szakaszol();
    assert.ok(r.csucs && r.polcok.some((p) => p.k === 0 && p.y < r.csucs!.y && elerheto(p, r.csucs!)), 'a csúcs elérhető');
  }
});

test('Generálás a gyakorlatban: a legrosszabb megengedett közt is át lehet mászni ugrással és kapással', () => {
  for (const o of [-1, 1]) {
    const g = game(2), { w, r } = g, a = { x: -o * 2, y: 0, w: 2.7 }, b = { x: -o * 2 + o * (2.7 + 1.74), y: EMELET, w: 2.7 };
    assert.ok(elerheto(a, b));
    g.terep([a.x, 0, a.w], [b.x, EMELET, b.w]);
    g.allj(1, a.x - o, 0); g.allj(0, a.x + o * 1, 0);
    w.setMove(0, o, 0); g.fut(0.05); w.press(0, 'jump', 1); g.fut(0.22); w.press(0, 'grab', 2); g.fut(0.25);
    assert.ok(r.szemely[0].mod === 1 || r.szemely[0].mod === 3, 'elkapta a túlsó polcot');
  }
});

test('Sav: akit elér, azt a gejzír a torony tetejére lövi, egy élettel kevesebbel, védetten', () => {
  const { w, r, fut, terep, allj, all } = game(2);
  const [a] = terep([0, 0, 6], [1, 6, 9]); r.sav = -0.3; allj(0, -2, 0); allj(1, 5, 6);
  r.polcok[0].y = a.y = -0.5; allj(0, -2, -0.5);
  const e = fut(0.4);
  assert.equal(e.filter((v) => v.type === 'fell' && v.slot === 0).length, 1);
  assert.equal(r.lives[0], 4); assert.equal(all().baj[0], 'csont'); assert.equal(r.szemely[0].mod, 4);
  fut(CSONT + GEJZIR - 0.3);
  assert.ok(w.actors[0].y > 6, 'fent van: ' + w.actors[0].y); assert.ok(r.szemely[0].ved > 0.5);
  // Ha épp valaki fejére érkezik, azon még pattan egyet.
  fut(2);
  assert.ok(w.actors[0].grounded && Math.abs(w.actors[0].y - 6) < 0.1, 'polcra érkezett');
  assert.deepEqual(r.lives.slice(0, 2), [4, 5]);
});

test('Rugó: két másodperccel előbb jelez, másfél emeletnyit repít, élet nem jár érte', () => {
  const { w, r, fut, terep, allj } = game(3);
  const [p] = terep([2, 0, 7.4]); allj(0, 3, 0); allj(1, 0, 0); allj(2, -1.2, 0);
  r.rugok = [{ id: 1, x: 3, y: 0, p: p.id, k: JELZES.rugo }];
  const e = fut(JELZES.rugo - 0.03);
  assert.equal(e.filter((v) => v.cue === 'csipp').length, 3); assert.equal(w.actors[0].y, 0);
  let csucs = 0;
  fut(1.6, () => { csucs = Math.max(csucs, w.actors[0].y); w.setMove(0, w.actors[0].x > 4 ? -1 : 0, 0); });
  assert.ok(csucs > EMELET * 1.4, String(csucs));
  assert.ok(w.actors[0].grounded && w.actors[0].x < 5.9, 'visszakormányzott');
  assert.equal(w.actors[1].y, 0); assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
});

test('Bárd: két másodpercig a szélén vár, aki kívül áll vagy átugorja, megússza, akit eltalál, az lefelé hull a polcokon át', () => {
  const uj = () => { const g = game(3); g.terep([0, 3, 11], [0, 0, 11]); g.r.bardok = [{ id: 1, x: 0, y: 3 + BARD.hossz + 0.3, ol: -1, k: JELZES.bard, volt: 0 }]; g.allj(0, 0, 3); g.allj(1, 5, 3); g.allj(2, -5, 3); return g; };
  const a = uj();
  assert.ok(!a.fut(JELZES.bard - 0.05).some((e) => e.type === 'hit'));
  const e = a.fut(BARD.ido * BARD.db + 0.2);
  assert.deepEqual([...new Set(e.filter((v) => v.type === 'hit').map((v) => v.slot))], [0]);
  assert.ok(a.w.actors[0].y < 0.1 && a.w.actors[1].y > 2.9, 'egy emelettel lejjebb');
  assert.deepEqual(a.r.lives.slice(0, 3), [5, 5, 5], 'csak a sav visz életet'); assert.equal(a.r.bardok.length, 0);
  const b = uj(); b.fut(JELZES.bard + BARD.ido / 4 - 0.33); b.w.press(0, 'jump', 1);
  assert.ok(!b.fut(0.6).some((v) => v.type === 'hit'), 'átugrotta');
});

test('Repedős polc: csak akkor kezd szakadni, ha ránehezednek, és két másodperc van továbbmenni', () => {
  const { w, fut, terep, allj } = game(2);
  const [p] = terep([-3, 4, 3, 1], [3, 0, 4]); allj(0, 3, 0); allj(1, 2, 0);
  fut(1); assert.equal(p.k, 0);
  allj(0, -3, 4); fut(0.05); assert.ok(p.k > REPED - 0.1 && REPED >= 1.8);
  fut(REPED - 0.15); assert.ok(w.actors[0].grounded, 'még tart');
  fut(0.3); assert.ok(w.actors[0].y < 4, 'leszakadt');
});

test('Tasak: alacsonyan jelenik meg, és egyetlen életet ad', () => {
  const { r, fut, terep, allj } = game(2);
  const [p] = terep([-3, 2, 4], [3, 5, 4]); r.sav = -0.5; allj(0, 3, 5); allj(1, 2, 5);
  r.tasakDb = 0; r.t = 12; assert.ok(fut(0.1).some((v) => v.cue === 'ding'));
  assert.equal(r.tasak!.p, p.id);
  allj(0, p.x + r.tasak!.u, p.y); r.tasakDb = 99;
  const e = fut(0.1);
  assert.equal(r.lives[0], 6); assert.equal(r.tasak, null); assert.equal(e.filter((v) => v.cue === 'ding').length, 1);
});

test('Kieső: rugót tesz a választott oldalra, csak várakozás után', () => {
  const { r, w, fut, terep, allj } = game(4);
  terep([0, 3, 11]); r.lives[3] = 0; allj(0, -3, 3); allj(1, 3, 3); allj(2, 0.6, 3);
  fut(3);
  assert.deepEqual(w.controls(3).buttons.map((b) => b.label), ['BALRA', 'JOBBRA']);
  w.act(3, 'left');
  assert.equal(r.rugok.length, 1); assert.ok(r.rugok[0].x < 0);
  w.act(3, 'right'); assert.equal(r.rugok.length, 1, 'még tölt');
  assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['UGRÁS', 'KAPÁS']);
});

test('Nyugalom: a rajt után öt másodpercig a torony áll, utána is legfeljebb 0,85 egységet süllyed másodpercenként, és a sav a kép alján marad', () => {
  const { r, fut } = game(6, { bot: true, elet: 9 });
  fut(5); assert.ok(r.ut < 0.05);
  let elozo = r.ut;
  for (let k = 0; k < 60; k++) { fut(1); assert.ok(r.ut - elozo < 0.86, String(r.ut - elozo)); elozo = r.ut; assert.ok(r.sav < 2.35); assert.ok(r.bardok.length <= 1); }
});

test('Aki csak nyomkod, nem nyer: kar nélkül és fölfelé tolt karral, több tempóval, 2, 4 és 6 fővel a várt arány alatt marad', () => {
  for (const n of [2, 4, 6]) for (const [koz, z] of [[8, 0], [12, 0], [24, 0], [12, -1]]) {
    let win = 0;
    const N = 16;
    for (let k = 0; k < N; k++) {
      const { w, r } = game(n, { bot: true, elet: 4, seed: k * 7919 + n * 13 + 5 }), rules = w.rules as Torony, ki = k % n, bot = rules.bot.bind(rules), { arena } = rules as unknown as { arena: Arena };
      let t = 0;
      rules.bot = (i, d) => {
        if (i !== ki || r.lives[i] <= 0 || r.win.length) return bot(i, d);
        arena.steer(i, 0, z); if (t % koz === 0) rules.press(i, 'jump'); if (t % koz === koz / 2) rules.press(i, 'grab');
      };
      for (; !w.done && t < 60 * 200; t++) w.step(dt);
      if (r.win[0] === ki) win++;
    }
    assert.ok(win / N < 1 / n, `${n} fő, ${koz} lépésenként, kar ${z}: ${win}/${N}`);
  }
});

test('Bemelegítés: egyszerre egy csapda, mindegyik sorra kerül, a sav és a torony áll, senki sem veszít életet', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'torony'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as unknown as Belso, latott = new Map<string, Set<string>>();
    let k = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      w.step(dt);
      const s = w.extra() as DontoState, t = s.torony!;
      if (!s.bemutato) break;
      const van = { polc: t.polcok.some((p) => p[4] === 1 && p[5] >= 0), bard: !!t.bardok.length, rugo: !!t.rugok.length };
      assert.ok(Object.values(van).filter(Boolean).length <= 1);
      for (const [id, v] of Object.entries(van)) if (v) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
      assert.equal(s.t, 0); assert.equal(t.ut, 0); assert.ok(t.sav < -2);
    }
    assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['polc', 'REPEDŐ POLC'], ['bard', 'BÁRD'], ['rugo', 'RUGÓ']]);
    assert.ok(k / 60 > 25 && k / 60 < 36, `${k / 60} mp`);
    assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
    assert.ok(r.polcok.filter((p) => p.k === 0 && p.f === 0).length > 3, 'a leszakadt polc helyén új van');
  }
});

test('Próba: senki sem veszít életet, a nyugodt első szakasz után újraindul', () => {
  const w = new World(3);
  w.finalId = 'torony'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); assert.equal((w.extra() as DontoState).torony!.szakasz, 1); }
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 60);
});

test('Szakaszok: széles polcok, letört polcok, csak a csúcs; mind három másodperccel előbb látszik', () => {
  const { r, fut, all } = game(2, { bot: true, elet: 9 });
  const latott: number[] = [], jelzes = new Map<number, number>();
  let atlag = 0;
  for (let k = 0; k < 60 * 45; k++) {
    fut(dt); r.lives.fill(9, 0, 2);
    const s = all();
    if (s.valt && !jelzes.has(s.szakasz)) jelzes.set(s.szakasz, s.valt);
    if (s.szakasz === 1) atlag = r.polcok.reduce((m, p) => m + p.w, 0) / r.polcok.length;
    if (latott.at(-1) !== s.szakasz) latott.push(s.szakasz);
  }
  assert.deepEqual(latott, [1, 2, 3]);
  for (const k of [1, 2]) assert.ok(jelzes.get(k)! > 2.9);
  assert.ok(atlag > 4, 'az elején szélesek');
  assert.ok(r.polcok.filter((p) => p.k >= 0 && p.y > r.csucs!.y + 0.5).length === 0, 'a csúcs fölött nem maradt semmi');
});

test('Egyszerre ért utolsó találat: mindenki kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, fut, terep, allj } = game(2, { elet: 1 });
  terep([-3, 0, 3], [3, 0, 3], [0, 8, 3]); allj(0, -3, 0); allj(1, 3, 0); r.sav = 1;
  fut(0.05);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]); assert.deepEqual(r.win, []);
  fut(2.5); r.sav = -5; allj(0, 0, 8); allj(1, 3, 0); r.szemely[1].ved = 0; r.sav = 1; fut(0.1);
  assert.deepEqual(r.win, [0]);
});

test('Hibátlan reakcióval, egymás bántása nélkül a csapdák nagy része kikerülhető', () => {
  const elvitt = [0, 0];
  let fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 }), { arena } = w.rules as unknown as { arena: Arena }, rules = new Torony(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let i = 0; i < n; i++) w.resetSlot(i);
    const ossz = () => Object.values(rules.elvitt).reduce((a, b) => a + b, 0);
    for (let k = 0; k < 60 * 36; k++) w.step(dt);
    const felido = ossz();
    for (let k = 0; k < 60 * 25; k++) w.step(dt);
    elvitt[0] += felido; elvitt[1] += ossz() - felido; fej += n;
  }
  assert.ok(elvitt[0] / fej < 1, 'az első 36 mp-ben fejenként ' + (elvitt[0] / fej).toFixed(2) + ' élet');
  assert.ok(elvitt[1] / fej < 3.2, 'a fogyó csúcson 25 mp alatt fejenként ' + (elvitt[1] / fej).toFixed(2) + ' élet');
});

test('2-6 játékos: mindig egyetlen győztes marad, a tétlen és a folyton ugráló pedig csak ritkán az', () => {
  let ossz = 0, db = 0;
  for (let n = 2; n <= 6; n++) for (const ugral of [false, true]) {
    let win = 0;
    const N = 12;
    for (let seed = 0; seed < N; seed++) {
      const { w } = game(n, { bot: true, elet: 5, seed: seed * 7919 + n }), ki = seed % n;
      w.setBot(ki, false);
      let k = 0;
      for (; !w.done && k < 60 * 200; k++) { if (ugral && k % 10 === 0) w.press(ki, 'jump', k); w.step(dt); }
      const s = w.extra() as DontoState;
      assert.ok(w.done && s.win.length === 1, `${n} fő, ${seed}`);
      assert.equal(s.lives.filter((v) => v > 0).length, 1);
      if (s.win[0] === ki) win++;
      ossz += k * dt; db++;
    }
    assert.ok(win / N < 0.5 / n + 0.01, `${n} fő: ${win}/${N}`);
  }
  assert.ok(ossz / db > 45 && ossz / db < 110, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, a kirajzolt számok végesek, és mindenki a képen van', () => {
  const { w } = game(6, { bot: true, elet: 9 });
  for (let k = 0; k < 60 * 80; k++) {
    w.step(dt);
    if (k % 10) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 1200 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) {
      assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
      assert.ok(Math.abs(a.x) < 9.7 && a.y > -4 && a.y < TETO + 0.6, `${a.x} ${a.y}`);
    }
  }
});
