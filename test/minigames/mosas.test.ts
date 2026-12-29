import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Mosas, type Csapda } from '../../src/minigames/donto/mosas/rules.ts';
import { JELZES, leeres, MAGNES_R, PALYA, PORGES, R, TAPAD, VIZ, ZOKNI_R, type Mod, type MosasState, type Ragacs, type Zokni } from '../../src/minigames/donto/mosas/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Ember { x: number; y: number; vx: number; vy: number; th: number; om: number; fold: boolean; fog: number; tap: number; ved: number; kabul: number; csucs: number; ragad: number; magn: number; kosz: number; tilt: boolean }
/** A szabály belseje: a tesztek egyenként teszik föl a csapdákat, a gép ilyenkor nem ad újat. */
interface Belso {
  t: number; kovetkezo: number; tasakNo: number; kovPorges: number; kovFordul: number; szakasz: number; mod: Mod; w: number; ir: -1 | 1; borda: number; fi: number; lives: number[]; win: number[];
  szemely: Ember[]; zoknik: (Zokni & { cel: number; esik: number })[]; ragacs: Ragacs[]; viz: MosasState['viz']; magnes: { x: number; k: number; cel: number } | null; tasak: MosasState['tasak'];
  dob: (c: Csapda) => void;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'mosas';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  const r = w.rules as unknown as Belso;
  if (!bot) { r.kovetkezo = r.kovPorges = r.kovFordul = Infinity; r.tasakNo = 99; r.ir = 1; r.w = 0.52; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  /** A falra állítja, `th` szögnél (0 a dob alja, jobbra nő). */
  const allj = (i: number, th: number) => Object.assign(r.szemely[i], { th, x: Math.sin(th) * PALYA, y: -Math.cos(th) * PALYA, om: 0, vx: 0, vy: 0, fold: true, fog: 0, kabul: 0, ragad: 0, magn: 0 });
  /** Áll a dob, hogy csak a vizsgált dolog mozgasson. */
  const alloDob = () => { r.w = 0; r.kovFordul = Infinity; (r as unknown as { ir: number }).ir = 0; };
  return { w, r, fut, allj, alloDob, p: r.szemely, mosas: () => (w.extra() as DontoState).mosas! };
}

test('Tapadás: a dob fejjel lefelé is viszi, elengedve átzuhan a dobon, magától is elenged', () => {
  const { w, fut, allj, p } = game(2);
  allj(0, 1); allj(1, -0.6);
  w.press(0, 'hold', 1);
  fut(3.4);
  assert.ok(p[0].fold && p[0].fog === 1 && Math.abs(p[0].th) > 2.4, 'a tetején van: ' + p[0].th);
  assert.ok(p[0].tap < 0.35 && p[0].tap > 0);
  const x = p[0].x, y = p[0].y;
  w.release(0, 'hold');
  assert.ok(!p[0].fold, 'azonnal leválik');
  fut(0.35);
  assert.ok(p[0].y < y - 1 && Math.hypot(p[0].x, p[0].y) < PALYA - 0.8, 'a dob belsejében zuhan, nem a falon csúszik');
  assert.ok(Math.abs(p[0].x - x) < 2.5);
  fut(1);
  assert.ok(p[0].fold && p[0].y < -2);
  // Túl sokáig nem bírja, és a nyomva hagyott gomb nem tapad vissza magától.
  allj(0, 1); p[0].tap = 1;
  w.press(0, 'hold', 2);
  let le = 0;
  fut(TAPAD + 0.5, (t) => { if (!le && !p[0].fold) le = t; });
  assert.ok(le > TAPAD - 0.3 && le < TAPAD + 0.2, 'ennyi ideig bírta: ' + le);
  fut(1.2);
  assert.equal(p[0].fog, 0);
});

test('Futva föl lehet jutni az oldalfalra, állva a dob alja közelében marad, és a kar a kép szerint húz', () => {
  const { w, fut, allj, p } = game(3);
  allj(0, 0); allj(1, -0.5); allj(2, 0.4);
  w.setMove(0, 1, 0);
  fut(1.5);
  assert.ok(p[0].th > 0.75 && p[0].th < 1.4, 'jobbra fut: ' + p[0].th);
  w.setMove(1, -1, -1);
  fut(1.5);
  assert.ok(p[1].th < -0.75, 'balra föl: ' + p[1].th);
  assert.ok(Math.abs(p[2].th) < 0.75, 'aki áll, lent marad: ' + p[2].th);
});

test('Rázuhanás: aki magasról érkezik, kilapítja az alatta állót, visszapattan, és újratölt a cipője', () => {
  const { r, fut, allj, alloDob, p, mosas } = game(3);
  alloDob(); allj(0, 0); allj(1, 0.02); allj(2, 1);
  Object.assign(p[1], { x: 0.1, y: PALYA - 0.2, fold: false, csucs: PALYA - 0.2, tap: 0.1 });
  const e = fut(1);
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => [v.slot, v.by]), [[0, 1]]);
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.equal(mosas().baj[0], 'lapos');
  assert.ok(p[1].tap > 0.9);
  fut(1.2);
  assert.equal(p[0].kabul, 0, 'a palacsinta magától föláll');
});

test('Rázuhanás: a célkereszt egy fél másodperccel előbb mutatja, és ki lehet futni alóla; aki mellé esik, elszédül', () => {
  const { r, w, fut, allj, alloDob, p } = game(2);
  alloDob(); allj(0, 0); allj(1, 0);
  Object.assign(p[1], { x: 0, y: PALYA - 0.2, fold: false, csucs: PALYA - 0.2 });
  const l = leeres(p[1].x, p[1].y, 0, 0), hova = l.x, ido = l.t;
  assert.ok(ido > 0.75, 'ennyi idő van: ' + ido);
  fut(0.3);
  w.setMove(0, -1, 0);
  const e = fut(0.7);
  assert.equal(e.filter((v) => v.type === 'hit').length, 0);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
  assert.ok(Math.abs(p[1].x - hova) < 0.3, 'oda esett, ahová a célkereszt mutatta');
  assert.ok(e.some((v) => v.type === 'drop' && v.slot === 1) && p[1].kabul > 0.3);
  fut(1);
  assert.equal(p[1].kabul, 0);
});

test('Kis ugrás senkit sem lapít ki', () => {
  const { r, w, fut, allj, alloDob } = game(2);
  alloDob(); allj(0, 0); allj(1, 0.25);
  w.press(1, 'jump', 1); w.setMove(1, -0.3, 0);
  fut(1.2);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
});

test('Zokni: előbb lóg, a végén már nem követ, aztán egy életet visz; a dob fölviszi, és újra leesik', () => {
  const { r, fut, allj, alloDob, p, mosas } = game(3);
  alloDob(); allj(0, 0); allj(1, -1); allj(2, 0.5);
  p[0].kosz = 0.9; p[1].kosz = p[2].kosz = 0;
  r.dob('zokni');
  assert.equal(r.zoknik[0].cel, 0, 'a legkoszosabbra céloz');
  const elso = fut(JELZES.zokni - 0.05, () => { allj(0, 0); p[0].kosz = 0.9; allj(2, 1); });
  assert.ok(!elso.some((e) => e.type === 'hit'));
  assert.equal(elso.filter((e) => e.cue === 'csipp').length, 2, 'megjelenik, aztán a megállása is hallatszik');
  fut(1, () => allj(2, 1));
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.equal(mosas().baj[0], 'zokni');
  // Ha félreállnak, a falra esik, a dob fölviszi, és onnan újra lepottyan.
  const g = game(2);
  g.allj(0, -1); g.allj(1, -0.8);
  g.r.zoknik = [{ id: 9, x: 2, y: 3, vx: 0, vy: 0, k: 0.01, f: 0, by: -1, cel: 0, esik: 0 }];
  g.fut(1, () => { g.allj(0, -1); g.allj(1, -0.8); });
  assert.equal(g.r.zoknik[0].f, 1);
  let magas = -9;
  g.fut(6, () => { g.allj(0, -1); g.allj(1, -0.8); if (g.r.zoknik[0]) magas = Math.max(magas, g.r.zoknik[0].y); });
  assert.ok(magas > (R - ZOKNI_R) * 0.6 && !g.r.zoknik.length, 'fölvitte, leesett, elnyelte a gép');
  // Időben elindulva ki lehet futni alóla.
  const k = game(2);
  k.alloDob(); k.allj(0, 0); k.allj(1, 1);
  k.p[0].kosz = 0.9; k.r.dob('zokni');
  k.fut(JELZES.zokni - JELZES.zar + 0.25, () => { k.allj(0, 0); k.p[0].kosz = 0.9; });
  k.w.setMove(0, -1, 0);
  k.fut(1.2);
  assert.equal(k.r.lives[0], 5);
});

test('Mágnes: követ, megáll, fölránt; aki az oldalfalon tapad, vagy időben kifut, megússza; a másikra rá lehet vezetni', () => {
  const { r, w, fut, allj, alloDob, p, mosas } = game(4);
  alloDob(); allj(0, 0); allj(1, 0.15); allj(2, 0); allj(3, 1.45);
  p[0].kosz = 0.9; for (const i of [1, 2, 3]) p[i].kosz = 0;
  r.dob('magnes');
  assert.equal(r.magnes!.cel, 0);
  const elo = fut(JELZES.magnes - JELZES.zar + 0.1, () => { allj(0, 0); allj(1, 0.15); allj(2, 0); allj(3, 1.45); });
  assert.ok(elo.filter((e) => e.cue === 'csipp').length >= 3 && !elo.some((e) => e.type === 'hit'));
  w.setMove(2, -1, 0);
  fut(JELZES.zar - 0.12, () => { allj(0, 0); allj(1, 0.15); allj(3, 1.45); });
  fut(0.2, () => allj(3, 1.45));
  assert.deepEqual(r.lives.slice(0, 4), [4, 4, 5, 5], 'a célpont mellett állót is elviszi');
  assert.equal(mosas().baj[1], 'mag');
  assert.ok(p[0].y > 0, 'fent lóg');
  fut(2.2);
  assert.ok(p[0].fold && p[0].magn === 0 && p[0].y < 0);
  assert.ok(MAGNES_R > 1);
});

test('Forró lúg: két másodperccel előbb habzik; aki lent marad, összemegy, aki fölfut a falra, megússza', () => {
  const { r, w, fut, allj, mosas } = game(3);
  allj(0, 0); allj(1, 0); allj(2, 0);
  r.dob('viz');
  assert.ok(r.viz!.k >= 1.9);
  w.setMove(1, 1, 0);
  w.setMove(2, -1, 0);
  fut(1, () => allj(0, 0));
  assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
  const e = fut(JELZES.viz - 1 + VIZ.azik + 1.3, () => { allj(0, 0); });
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.equal(mosas().baj[0], 'ment');
  assert.ok(e.some((v) => v.cue === 'loccs'));
  fut(6);
  assert.equal(r.viz, null, 'lefolyik');
});

test('Ragacs: elragad és fölvisz, de gyors ugrálással kitörhet, magától is elereszt; a lúg lemossa', () => {
  const { r, w, fut, allj, p } = game(3);
  allj(0, 0.5); allj(1, -1); allj(2, -1.1);
  r.ragacs = [{ id: 1, a: 0.5, k: 0 }];
  fut(0.1);
  assert.ok(p[0].ragad > 0 && p[0].fog === 2 && !r.ragacs.length);
  let ki = 0;
  fut(4, (t) => { if (!ki && p[0].ragad <= 0) ki = t; });
  assert.ok(ki > 2 && ki < 3.5, 'magától: ' + ki);
  allj(0, 0.5); r.ragacs = [{ id: 2, a: 0.5, k: 0 }];
  fut(0.1);
  for (let k = 0; k < 6; k++) { w.press(0, 'jump', k); fut(0.12); }
  assert.ok(p[0].ragad <= 0, 'ugrálva egy másodpercen belül szabad');
  r.ragacs = [{ id: 3, a: 0.1, k: 0 }]; r.viz = { k: -1, h: VIZ.magas };
  allj(0, 1.2); fut(0.05);
  assert.equal(r.ragacs.length, 0);
});

test('Centrifuga: mindenki végigfuthat a falon, a leálláskor csend, aztán egyszerre potyog mindenki', () => {
  const { r, w, fut, allj, p, mosas } = game(4);
  [1, 1.6, -1.2, 0].forEach((th, i) => allj(i, th));
  r.kovPorges = r.t;
  const elo = fut(PORGES.fel + PORGES.tart - 0.05);
  assert.equal(mosas().mod, 'porog');
  assert.ok(elo.filter((e) => e.cue === 'tikk').length >= 3, 'három lámpa jelzi');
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
  fut(1.2);
  assert.ok(p.slice(0, 4).every((q) => q.y < 0));
  assert.equal(mosas().szakasz, 2, 'itt vált szakaszt');
});

test('Bordák: a 2. szakasztól fölviszik, aki nem ugrik; irányváltás előtt jelez', () => {
  const { r, fut, allj, p, mosas } = game(2);
  r.szakasz = 2; fut(1.5);
  assert.ok(mosas().borda > 0.9);
  allj(0, 0.35); allj(1, -1.2); r.fi = 0;
  let fent = 0;
  fut(2.6, () => { fent = Math.max(fent, p[0].th); allj(1, -1.2); });
  assert.ok(fent > 1.4, 'fölvitte: ' + fent);
  r.kovFordul = r.t; r.kovPorges = Infinity;
  const ir = r.ir;
  const e = fut(0.1);
  assert.ok(mosas().fordul > 1.3 && e.some((v) => v.cue === 'ajto'));
  assert.equal(r.ir, ir);
  fut(JELZES.fordul);
  assert.equal(r.ir, -ir);
});

test('Tasak: csak a dob tetején érhető el, és egy életet ad', () => {
  const { r, fut, allj, w } = game(3);
  allj(0, 0); allj(1, 2.8); allj(2, -1);
  r.tasak = { x: 0, t: 0 };
  w.press(1, 'hold', 1);
  const e = fut(1.2);
  assert.equal(r.tasak, null);
  assert.deepEqual(r.lives.slice(0, 3), [5, 6, 5]);
  assert.equal(e.filter((v) => v.cue === 'ding').length, 1);
});

test('Koszos: aki sokáig nem kapaszkodik föl, arra külön zokni jön; aki fölmegy, tiszta lesz', () => {
  const { r, w, fut, allj, p } = game(2);
  p[0].kosz = 0.98; p[1].kosz = 0.5;
  allj(0, 0); allj(1, 1.3);
  w.press(1, 'hold', 1);
  fut(1);
  assert.equal(p[1].kosz < 0.1, true);
  assert.deepEqual(r.zoknik.map((z) => z.cel), [0]);
});

test('Kieső: zoknit dobhat be a választott oldalról, de csak várakozás után', () => {
  const { r, w, fut } = game(3);
  r.lives[2] = 0;
  fut(3);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['BALRÓL', 'JOBBRÓL']);
  w.act(2, 'right');
  assert.equal(r.zoknik.length, 1);
  assert.ok(r.zoknik[0].x > 0 && r.zoknik[0].by === 2);
  w.act(2, 'left');
  assert.equal(r.zoknik.length, 1, 'még ázik');
  fut(5.2);
  const id = Math.max(0, ...r.zoknik.map((z) => z.id));
  w.act(2, 'left');
  assert.ok(r.zoknik.some((z) => z.id > id));
  assert.deepEqual(w.controls(0).buttons, [{ action: 'jump', label: 'UGRÁS' }, { action: 'hold', label: 'TAPADÁS' }]);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, fut, allj, alloDob, p } = game(2, { elet: 1 });
  alloDob(); allj(0, -0.1); allj(1, 0.1);
  r.magnes = { x: 0, k: 0.05, cel: 0 };
  fut(0.2);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  r.magnes = null; for (const q of p) q.ved = 0;
  allj(0, 0); allj(1, 1);
  r.magnes = { x: 0, k: 0.05, cel: 0 };
  fut(0.2);
  assert.deepEqual(r.win, [1]);
});

test('Próba: senki sem veszít életet, minden szakasz látszik, és véget ér', () => {
  const w = new World(3);
  w.finalId = 'mosas'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  const latott = new Set<number>();
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); latott.add((w.extra() as DontoState).mosas!.szakasz); }
  assert.deepEqual([...latott], [1, 2, 3]);
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 65);
});

test('Hibátlan reakcióval, egymás bántása nélkül a csapdák nagy része kikerülhető', () => {
  let ossz = 0, fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Mosas(arena, ASZ, false);
    w.rules = rules;
    for (let k = 0; k < 60 * 75; k++) w.step(dt);
    ossz += Object.values(rules.elvitt).reduce((a, b) => a + b, 0); fej += n;
  }
  assert.ok(ossz / fej < 3.6, '75 mp alatt fejenként ' + (ossz / fej).toFixed(2) + ' élet');
});

test('2-6 játékos: a tétlen, a folyton ugráló és a gombot nyomva hagyó sem nyer, egyetlen győztes marad', () => {
  let ossz = 0, db = 0;
  for (let n = 2; n <= 6; n++) for (const seed of [77, 78]) for (const tart of [false, true]) {
    const { w } = game(n, { bot: true, elet: 6, seed: seed + n });
    w.setBot(0, false);
    if (tart) w.press(0, 'hold', 1);
    if (n > 2) w.setBot(1, false);
    let k = 0;
    for (; !w.done && k < 60 * 200; k++) { if (n > 2 && k % 10 === 0) w.press(1, 'jump', k); w.step(dt); }
    const s = w.extra() as DontoState;
    assert.ok(w.done && s.win.length === 1, `${n} fő, ${seed}`);
    assert.ok(s.win[0] >= (n === 2 ? 1 : 2), `${n} fő, ${seed}, ${tart}: ${s.win[0]} nyert`);
    assert.equal(s.lives.filter((v) => v > 0).length, 1);
    ossz += k * dt; db++;
  }
  assert.ok(ossz / db > 40 && ossz / db < 120, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, a kirajzolt számok végesek, és a figurák a dobban maradnak', () => {
  const { w, r } = game(6, { bot: true, elet: 12 });
  for (let k = 0; k < 60 * 90; k++) {
    w.step(dt);
    if (k % 10) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 1400 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
    for (const p of r.szemely) assert.ok(Math.hypot(p.x, p.y) < PALYA + 0.05);
  }
});
