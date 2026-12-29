import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { MosasBot } from '../../src/minigames/donto/mosas/bot.ts';
import { Mosas } from '../../src/minigames/donto/mosas/rules.ts';
import { HALALOS, JELZES, leeres, PALYA, PORGES, TAPAD, type Mod, type MosasState, type Zokni } from '../../src/minigames/donto/mosas/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Ember { x: number; y: number; vx: number; vy: number; th: number; om: number; fold: boolean; fog: number; tap: number; ved: number; kabul: number; csucs: number; lusta: number; sor: number; bot: MosasBot }
/** A szabály belseje: a tesztek maguk lógatják be a zoknit és állítják le a dobot, a gép ilyenkor nem ad újat. */
interface Belso {
  t: number; kovetkezo: number; kovPorges: number; szakasz: number; mod: Mod; w: number; ir: number; lives: number[]; win: number[]; arena: Arena;
  szemely: Ember[]; zokni: (Zokni & { cel: number }) | null; lelog: (by: number, ol: -1 | 1) => void; bot: (i: number, dt: number) => void; talal: (i: number, baj: 'zokni') => void;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'mosas';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  // A bemelegítést külön teszt nézi, itt minden a rajt után kezdődik.
  (w.rules as Mosas).bemutato.atugor();
  const r = w.rules as unknown as Belso;
  if (!bot) { r.kovetkezo = r.kovPorges = Infinity; r.ir = 1; r.w = 0.42; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  /** A falra állítja, `th` szögnél (0 a dob alja, jobbra nő). */
  const allj = (i: number, th: number) => Object.assign(r.szemely[i], { th, x: Math.sin(th) * PALYA, y: -Math.cos(th) * PALYA, om: 0, vx: 0, vy: 0, fold: true, fog: 0, kabul: 0 });
  /** A dob tetején, leváláskor. */
  const fent = (i: number, x = 0) => Object.assign(r.szemely[i], { x, y: PALYA - 0.2, vx: 0, vy: 0, fold: false, fog: 0, csucs: PALYA - 0.2 });
  const alloDob = () => { r.w = r.ir = 0; };
  return { w, r, fut, allj, fent, alloDob, p: r.szemely, mosas: () => (w.extra() as DontoState).mosas! };
}

test('Tapadás: a dob fejjel lefelé is viszi, elengedve átzuhan a dobon, magától is elenged', () => {
  const { w, fut, allj, p } = game(2);
  allj(0, 1); allj(1, -0.6);
  w.press(0, 'hold', 1);
  fut(4);
  assert.ok(p[0].fold && p[0].fog === 1 && Math.abs(p[0].th) > 2.4, 'a tetején van: ' + p[0].th);
  assert.ok(p[0].tap < 0.35 && p[0].tap > 0);
  const y = p[0].y;
  w.release(0, 'hold');
  assert.ok(!p[0].fold, 'azonnal leválik');
  fut(0.45);
  assert.ok(p[0].y < y - 1 && Math.hypot(p[0].x, p[0].y) < PALYA - 0.8, 'a dob belsejében zuhan, nem a falon csúszik');
  fut(2);
  assert.ok(p[0].fold && p[0].y < -2);
  // Túl sokáig nem bírja, és a nyomva hagyott gomb nem tapad vissza magától.
  allj(0, 1); p[0].tap = 1;
  w.press(0, 'hold', 2);
  let le = 0;
  fut(TAPAD + 0.5, (t) => { if (!le && !p[0].fold) le = t; });
  assert.ok(le > TAPAD - 0.3 && le < TAPAD + 0.2, 'ennyi ideig bírta: ' + le);
  fut(1.4);
  assert.equal(p[0].fog, 0);
});

test('Futva föl lehet jutni az oldalfalra, állva a dob alja közelében marad, és a kar a kép szerint húz', () => {
  const { w, fut, allj, p } = game(3);
  allj(0, 0.4); allj(1, -0.9); allj(2, 0);
  w.setMove(0, 1, 0);
  w.setMove(1, -1, -1);
  fut(1.5);
  assert.ok(p[0].th > 0.75 && p[0].th < 1.6, 'jobbra fut: ' + p[0].th);
  assert.ok(p[1].th < -0.7, 'balra föl: ' + p[1].th);
  assert.ok(Math.abs(p[2].th) < 0.7, 'aki áll, lent marad: ' + p[2].th);
});

test('Senki sem áll más helyén: a falon is széttolják egymást', () => {
  const { w, fut, allj, p } = game(6);
  for (let i = 0; i < 6; i++) { allj(i, 1 + i * 0.02); w.press(i, 'hold', 1); }
  fut(1);
  const th = p.map((q) => q.th).sort((a, b) => a - b);
  for (let i = 1; i < 6; i++) assert.ok((th[i] - th[i - 1]) * PALYA > 1.3, 'köztük: ' + (th[i] - th[i - 1]) * PALYA);
});

test('Rázuhanás: aki magasról érkezik, kilapítja az alatta állót; minden második találat egy életet ér', () => {
  const { r, fut, allj, fent, alloDob, p, mosas } = game(3);
  alloDob(); allj(0, 0); allj(1, 0.02); allj(2, 1);
  fent(1, 0.1); p[1].tap = 0.1;
  const e = fut(1.3);
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => [v.slot, v.by]), [[0, 1]]);
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.equal(mosas().baj[0], 'lapos');
  assert.deepEqual([p[1].tap, mosas().sor[1]], [1, 1]);
  fut(1.5);
  assert.equal(p[0].kabul, 0, 'a palacsinta magától föláll');
  p[0].ved = 0; allj(0, 0); allj(2, 1); fent(1, 0.1);
  const f = fut(1.3);
  assert.deepEqual(r.lives.slice(0, 3), [3, 6, 5]);
  assert.ok(f.some((v) => v.cue === 'ding' && v.slot === 1));
});

test('Rázuhanás: egy másodperccel előbb látszik, és ki lehet futni alóla; aki mellé esik, elszédül', () => {
  const { r, w, fut, allj, fent, alloDob, p } = game(2);
  alloDob(); allj(0, 0); fent(1); p[1].sor = 1;
  const l = leeres(p[1].x, p[1].y, 0, 0), hova = l.x;
  assert.ok(l.t > 1, 'ennyi idő van: ' + l.t);
  fut(0.45);
  w.setMove(0, -1, 0);
  const e = fut(0.8);
  assert.equal(e.filter((v) => v.type === 'hit').length, 0);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
  assert.ok(Math.abs(p[1].x - hova) < 0.3, 'oda esett, ahová a folt mutatta');
  assert.ok(e.some((v) => v.type === 'drop' && v.slot === 1) && p[1].kabul > 0.8);
  assert.equal(p[1].sor, 0, 'odavan a sorozata');
  fut(1.7);
  assert.equal(p[1].kabul, 0);
});

test('Kis ugrás senkit sem lapít ki', () => {
  const { r, w, fut, allj, alloDob } = game(2);
  alloDob(); allj(0, 0); allj(1, 0.25);
  w.press(1, 'jump', 1); w.setMove(1, -0.3, 0);
  fut(1.4);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
  assert.ok(HALALOS > 3);
});

test('Zokni: fönt lóg, a végén már nem követ, aztán egy életet visz; ki lehet futni alóla, és az oldalfal menedék', () => {
  const { r, fut, allj, alloDob, p, mosas } = game(3);
  alloDob(); allj(0, 0); allj(1, -1); allj(2, 1);
  p[0].lusta = 99;
  r.lelog(-1, 1);
  assert.equal(r.zokni!.cel, 0, 'arra céloz, aki a legrégebben tétlen');
  const elso = fut(JELZES.zokni - 0.05, () => { allj(0, 0); allj(1, -1); allj(2, 1); });
  assert.ok(!elso.some((e) => e.type === 'hit') && Math.abs(r.zokni!.x) < 0.3);
  fut(1.2, () => { allj(1, -1); allj(2, 1); });
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.equal(mosas().baj[0], 'zokni');
  assert.equal(r.zokni, null);
  // Aki a megállásakor elindul, megússza.
  const k = game(2);
  k.alloDob(); k.allj(0, 0); k.allj(1, 1); k.p[0].lusta = 99;
  k.r.lelog(-1, 1);
  k.fut(JELZES.zokni - JELZES.zar + 0.2, () => { k.allj(0, 0); k.allj(1, 1); });
  k.w.setMove(0, -1, 0);
  k.fut(1.8);
  assert.equal(k.r.lives[0], 5);
  // A hajrában óriásira nő: lent már alig van hely, de aki az oldalfalon tapad, oda nem ér.
  const h = game(3, { elet: 9 });
  h.r.t = 200; h.fut(0.1); h.alloDob(); h.r.lelog(-1, 1);
  assert.ok(h.r.zokni!.m > 3);
  h.fut(3, () => { h.allj(0, 0); h.allj(1, 1.5); h.allj(2, -1.5); });
  assert.deepEqual(h.r.lives.slice(0, 3), [8, 9, 9]);

});

test('Leállás: mindenki végigfuthat a falon, csend, aztán egyszerre potyog mindenki', () => {
  const { r, w, fut, allj, p, mosas } = game(4);
  [1, 1.6, -1.2, 0].forEach((th, i) => allj(i, th));
  r.kovPorges = r.t;
  const elo = fut(PORGES.tart - 0.05);
  assert.equal(mosas().mod, 'porog');
  assert.equal(elo.filter((e) => e.cue === 'tikk').length, 3, 'három, kettő, egy');
  assert.ok(p.slice(0, 4).every((q) => q.fold));
  for (const [i, th] of [[0, 2.9], [1, -2.6], [2, 2.2], [3, 0]] as const) allj(i, th);
  while (mosas().mod !== 'csend') fut(dt);
  const hely = p.slice(0, 4).map((q) => q.y);
  assert.equal(w.rules!.tension, null, 'elhallgat a zene');
  fut(PORGES.csend - 0.1);
  assert.deepEqual(p.slice(0, 4).map((q) => q.y), hely, 'a csendben senki sem mozdul');
  while (mosas().mod !== 'potyog') fut(dt);
  for (const i of [0, 1, 2]) w.press(i, 'hold', 1);
  fut(0.1);
  assert.ok([0, 1, 2].every((i) => !p[i].fold), 'egyszerre indulnak, és a gomb most nem ment meg');
  fut(1.4);
  assert.ok(p.slice(0, 4).every((q) => q.y < 0));
});

test('Egyszerre legfeljebb egy zokni van, leállás közben egy sem, és a dob csak a leállásnál vált irányt', () => {
  const { w, mosas, r } = game(6, { bot: true, elet: 6 });
  let elozo = 0, valt = 0;
  for (let k = 0; k < 60 * 60; k++) {
    w.step(dt);
    const s = mosas();
    if (s.mod !== 'megy') { assert.equal(s.zokni, null); elozo = 0; } else if (Math.abs(s.w) > 0.3) { if (elozo && Math.sign(s.w) !== elozo) valt++; elozo = Math.sign(s.w); }
  }
  assert.equal(valt, 0);
  assert.ok(r.lives.length);
});

test('Kieső: zoknit dobhat be a választott oldalról, de csak várakozás után, és ha nincs másik a dobban', () => {
  const { r, w, fut } = game(3);
  r.lives[2] = 0;
  fut(3);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['BALRÓL', 'JOBBRÓL']);
  w.act(2, 'right');
  assert.ok(r.zokni && r.zokni.x > 0 && r.zokni.by === 2);
  const zok = (): Zokni | null => r.zokni, id = zok()!.id;
  fut(5);
  w.act(2, 'left');
  assert.equal(zok(), null, 'még ázik');
  fut(2.5);
  w.act(2, 'left');
  assert.ok(zok()!.id > id);
  assert.deepEqual(w.controls(0).buttons, [{ action: 'jump', label: 'UGRÁS' }, { action: 'hold', label: 'TAPADÁS' }]);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, fut, p } = game(2, { elet: 1 });
  r.talal(0, 'zokni'); r.talal(1, 'zokni');
  fut(0.1);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  for (const q of p) q.ved = 0;
  r.talal(0, 'zokni');
  fut(0.1);
  assert.deepEqual(r.win, [1]);
});

test('Bemelegítés: előbb csak a dob, aztán egy zokni, végül egy leállás, senki sem veszít életet', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'mosas'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as Mosas, latott = new Map<string, Set<string>>(), lat = (mi: string, cim: string) => latott.set(mi, (latott.get(mi) ?? new Set()).add(cim));
    let k = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      w.step(dt);
      const s = w.extra() as DontoState, m: MosasState = s.mosas!;
      if (!s.bemutato) break;
      assert.ok(s.bemutato.mit.length <= 60);
      if (m.zokni) lat('zokni', s.bemutato.cim);
      if (m.mod !== 'megy') lat('leallas', s.bemutato.cim);
      assert.equal(m.szakasz, 1);
      assert.equal(s.t, 0);
    }
    assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['zokni', 'ÓRIÁSZOKNI'], ['leallas', 'LEÁLLÁS']]);
    assert.ok(k / 60 > 25 && k / 60 < 35, `${k / 60} mp`);
    assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
  }
});

test('Próba: a bemelegítés után csak a nyugodt első szakasz megy, senki sem veszít életet', () => {
  const w = new World(3);
  w.finalId = 'mosas'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); assert.equal((w.extra() as DontoState).mosas!.szakasz, 1); }
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 60);
});

test('Hibátlan reakcióval, egymás bántása nélkül a zokni a nyugodt szakaszokban szinte mindig kikerülhető', () => {
  let ossz = 0, fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 3, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Mosas(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let k = 0; k < 60 * 40; k++) w.step(dt);
    ossz += Object.values(rules.elvitt).reduce((a, b) => a + b, 0); fej += n;
  }
  assert.ok(ossz / fej < 0.35, '40 mp alatt fejenként ' + (ossz / fej).toFixed(2) + ' élet');
});

type Taktika = (r: Belso, i: number, k: number) => void;
/** Hányszor nyer az első helyen ülő, ha így játszik három átlagos bot ellen. */
function nyer(taktika: Taktika | 'hibatlan', n: number, meccs: number): number {
  let db = 0;
  for (let m = 0; m < meccs; m++) {
    const { w, r } = game(n, { bot: true, elet: 5, seed: m * 7919 + m * m + 11 }), ki = m % n, eredeti = r.bot.bind(r);
    let k = 0;
    if (taktika === 'hibatlan') r.szemely[ki].bot = new MosasBot(r.arena, ki, ASZ, true);
    else r.bot = (i, d) => { if (i === ki && r.lives[i] > 0 && !r.win.length) taktika(r, i, k); else eredeti(i, d); };
    for (; !w.done && k < 60 * 200; k++) w.step(dt);
    if (r.win[0] === ki) db++;
  }
  return db / meccs;
}
test('Az ügyesség számít: a hibátlan sokkal gyakrabban nyer, a vakon tartó és elengedő szinte soha', () => {
  const vak: Taktika = (r, i, k) => { r.arena.steer(i, 0, 0); r.arena.hold(i, k % 360 < 240); };
  const futvaTart: Taktika = (r, i) => { const { th } = r.szemely[i], ir = Math.sign(r.w); r.arena.steer(i, ir * Math.cos(th), -ir * Math.sin(th)); r.arena.hold(i, Math.abs(th) > 0.9); };
  const jo = nyer('hibatlan', 4, 60), rossz = nyer(vak, 4, 40), futos = nyer(futvaTart, 6, 40);
  assert.ok(jo > 0.35, 'hibátlan: ' + jo);
  assert.ok(rossz < 0.15, 'vakon tart és elenged: ' + rossz);
  assert.ok(futos < 0.2, 'csak fut és tapad: ' + futos);
});

test('2-6 játékos: a tétlen, a folyton ugráló és a gombot nyomva hagyó szinte sosem nyer, egyetlen győztes marad', () => {
  let ossz = 0, db = 0, mazli = 0;
  for (let n = 2; n <= 6; n++) for (const seed of [77, 78]) for (const tart of [false, true]) {
    const { w } = game(n, { bot: true, elet: 6, seed: seed + n });
    w.setBot(0, false);
    if (tart) w.press(0, 'hold', 1);
    if (n > 2) w.setBot(1, false);
    let k = 0;
    for (; !w.done && k < 60 * 200; k++) { if (n > 2 && k % 10 === 0) w.press(1, 'jump', k); w.step(dt); }
    const s = w.extra() as DontoState;
    assert.ok(w.done && s.win.length === 1, `${n} fő, ${seed}`);
    if (s.win[0] < (n === 2 ? 1 : 2)) mazli++;
    assert.equal(s.lives.filter((v) => v > 0).length, 1);
    ossz += k * dt; db++;
  }
  // Vaktában is ráeshet valakire, de húszból legfeljebb egyszer nyerhet.
  assert.ok(mazli <= 1, 'húszból ennyiszer nyert, aki nem játszik: ' + mazli);
  assert.ok(ossz / db > 40 && ossz / db < 110, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, a kirajzolt számok végesek, és a figurák a dobban maradnak', () => {
  const { w, r } = game(6, { bot: true, elet: 9 });
  for (let k = 0; k < 60 * 90; k++) {
    w.step(dt);
    if (k % 10) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 900 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
    for (const p of r.szemely) assert.ok(Math.hypot(p.x, p.y) < PALYA + 0.05);
  }
});
