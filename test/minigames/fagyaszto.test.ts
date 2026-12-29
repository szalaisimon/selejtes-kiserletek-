import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Fagyaszto, type Csapda } from '../../src/minigames/donto/fagyaszto/rules.ts';
import {
  FAGYOTT, FEL_X, FEL_Z, JELZES, LAPOK, lapN, lapX, lapZ, LEHEL, sugarUt, TART, TX, type Godor, type Golyo, type Sugar, type Szel, type Virag,
} from '../../src/minigames/donto/fagyaszto/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
/** A szabály belseje: a tesztek egyenként teszik fel a csapdákat, a gép ilyenkor nem ad újat. */
interface Belso {
  t: number; kovetkezo: number; kovGodor: number; kovSzel: number; hanyTasak: number; szakasz: number; lives: number[]; win: number[];
  szemely: { ved: number; immun: number; csont: number; bosszu: number; fagyott: number; tor: number; derm: number; all: number; golyoban: number }[];
  godrok: Godor[]; sugar: (Sugar & { kor: number })[]; golyok: (Golyo & { kor: number })[]; virag: Virag[]; szel: Szel | null;
  tasak: { x: number; y: number; z: number; vy: number; t: number } | null; lanc: { kik: Set<number> };
  dob: (c: Csapda) => void; megfagy: (i: number) => void; epit: () => void; elvitt: Record<string, number>;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'fagyaszto';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  // A bemelegítést külön teszt nézi, itt minden a rajt után kezdődik.
  (w.rules as Fagyaszto).bemutato.atugor();
  const r = w.rules as unknown as Belso;
  if (!bot) { r.kovetkezo = r.kovGodor = Infinity; r.hanyTasak = 99; r.t = 4; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  /** Mint a `fut`, de senkit sem lep be a zúzmara. */
  const meleg = (mp: number, kozben?: (t: number) => void) => fut(mp, (t) => { for (const p of r.szemely) p.all = 0; kozben?.(t); });
  const allj = (i: number, x: number, z: number, angle = 0) => w.actors[i].place(x, 0, z, angle);
  const godor = (tabla: number, k = 0, z = 30) => { r.godrok.push({ id: 800 + tabla, n: tabla, k, z }); r.epit(); };
  return { w, r, a: w.actors, fut, meleg, allj, godor, jeg: () => (w.extra() as DontoState).fagyaszto! };
}
const golyo = (z: number, k: number, x = -FEL_X + 0.4) => ({ id: 900, by: -1, k, kor: 0, x, y: 0, z, vx: 8.6, r: 0.75, bent: 0 });

test('Lehelet: elsőre lassít, másodikra megfagyaszt; aki oldalt vagy messze áll, azt nem éri', () => {
  const { r, w, a, meleg, allj } = game(4);
  allj(0, -4, 0, Math.PI / 2); allj(1, -1.5, 0); allj(2, -4, 3.5); allj(3, 3, 0);
  w.press(0, 'grab', 1);
  meleg(0.5);
  assert.ok(r.szemely[1].derm > 0.5 && r.szemely[1].fagyott < 0);
  assert.ok(r.szemely[2].derm === 0 && r.szemely[3].derm === 0);
  a[0].angle = Math.PI / 2;
  w.press(0, 'grab', 2);
  meleg(0.4);
  assert.ok(r.szemely[1].fagyott < 0, 'töltődik, nem fúj újra');
  meleg(LEHEL.tolt - 0.8);
  a[0].angle = Math.PI / 2;
  w.press(0, 'grab', 3);
  meleg(0.4);
  assert.ok(r.szemely[1].fagyott >= 0, 'jégkocka');
  assert.deepEqual(r.lives.slice(0, 4), [5, 5, 5, 5], 'a fagyás magában nem visz életet');
});

test('Jégkocka: két mp után magától, nyomkodva hamarabb tör ki, és utána egy ideig nem fagyasztható', () => {
  const ido = (nyomkod: boolean) => {
    const { r, w, meleg, allj } = game(2);
    allj(0, 0, 0); allj(1, 6, 3);
    r.megfagy(0);
    let t = 0;
    while (r.szemely[0].fagyott >= 0 && t < 5) { if (nyomkod && Math.round(t * 60) % 9 === 0) w.press(0, 'grab', 1); meleg(dt); t += dt; }
    r.megfagy(0);
    assert.ok(r.szemely[0].fagyott < 0 && r.szemely[0].immun > 1.4);
    return t;
  };
  const magatol = ido(false), kuzdve = ido(true);
  assert.ok(magatol <= FAGYOTT + 0.1, String(magatol));
  assert.ok(kuzdve >= 0.8 && kuzdve < magatol - 0.45, `${kuzdve} < ${magatol}`);
});

test('Biliárd: csak a jégkocka tolható; messzire csúszik, amerre a nekifutó tartott', () => {
  const lok = (fagyott: boolean) => {
    const { r, w, a, meleg, allj } = game(2);
    allj(0, -6, 0); allj(1, -2, 0);
    if (fagyott) r.megfagy(1);
    w.setMove(0, 1, 0);
    meleg(0.7, () => { if (!fagyott && a[0].x > a[1].x - 1.8) w.setMove(0, 0, 0); });
    w.setMove(0, 0, 0);
    meleg(0.5);
    return a[1].x + 2;
  };
  const jeg = lok(true), ember = lok(false);
  assert.ok(jeg > 7, 'a kocka messzire csúszik: ' + jeg);
  assert.ok(ember < 1.6, 'aki nincs megfagyva, alig mozdul: ' + ember);
  // Átlós nekifutás, átlós út.
  const { r, a, w, meleg, allj } = game(2);
  allj(0, -5, -3); allj(1, -2.5, -1);
  r.megfagy(1);
  w.setMove(0, 0.78, 0.62);
  meleg(0.55);
  const ir = Math.atan2(a[1].vz, a[1].vx);
  assert.ok(Math.abs(ir - Math.atan2(0.62, 0.78)) < 0.25, 'arra megy, amerre futott: ' + ir);
});

test('Biliárd: falról visszapattan, a másik kocka átveszi a lendületét, a szabadon állót felborítja', () => {
  const { r, a, meleg, allj, jeg } = game(4);
  allj(0, 5, -3.5); allj(1, -3, 0); allj(2, 0, 0); allj(3, 6, 0);
  r.megfagy(0); a[0].vx = 14;
  meleg(0.4);
  assert.ok(a[0].vx < -8, 'falról: ' + a[0].vx);
  a[0].vx = 0;
  r.megfagy(1); r.megfagy(2); a[1].vx = 14;
  meleg(0.18);
  assert.ok(a[1].speed < 2 && a[2].vx > 10, `${a[1].vx} -> ${a[2].vx}`);
  meleg(0.35);
  assert.equal(jeg().baj[3], 'sodor');
  assert.ok(a[3].vx > 3 || a[3].x > 6.8, 'viszi magával');
  assert.deepEqual(r.lives.slice(0, 4), [5, 5, 5, 5]);
});

test('Karambol: egy lökés három játékost mozdít meg, és a kijelző megkapja a számát', () => {
  const { r, w, a, meleg, allj, jeg } = game(4);
  allj(0, -7, 0); allj(1, -4, 0); allj(2, -1, 0); allj(3, 2.5, 0);
  r.megfagy(1); r.megfagy(2);
  w.setMove(0, 1, 0);
  const e = meleg(1.2, () => { if (a[1].vx > 1) w.setMove(0, 0, 0); });
  assert.equal(jeg().lanc.db, 3);
  assert.equal(jeg().lanc.by, 0);
  assert.equal(e.filter((v) => v.cue === 'puki').length, 1);
});

test('Savgödör: két mp előjel után nyílik, elsétálva megúszható, a belökött jégkocka egy életbe kerül', () => {
  const { r, w, a, meleg, allj, godor, jeg } = game(4);
  const n = 7, x = lapX(n);
  godor(n, JELZES.godor);
  allj(0, x, 0); allj(1, x + 0.3, 1); allj(2, -7, 3); allj(3, 7, -3);
  const elo = meleg(JELZES.godor - 0.05);
  assert.ok(!elo.some((e) => e.type === 'fell') && elo.some((e) => e.cue === 'csipp'));
  // Az utolsó 0,7 mp elég kisétálni a tábláról.
  r.godrok[0].k = 0.7; allj(0, x, 0); allj(1, x, 0.4); w.setMove(0, 1, 0);
  const e = meleg(1.3);
  assert.deepEqual(e.filter((v) => v.type === 'fell').map((v) => v.slot), [1]);
  assert.deepEqual(r.lives.slice(0, 2), [5, 4]);
  assert.equal(jeg().baj[1], 'csont');
  meleg(2.4);
  assert.ok(a[1].grounded && lapN(a[1].x, a[1].z) !== n && lapN(a[1].x, a[1].z) >= 0, 'ép jégre tér vissza');
  // Kocka a gödörbe.
  w.setMove(0, 0, 0); r.szemely[2].ved = r.szemely[2].immun = 0;
  allj(2, x - 3.4, 0); allj(0, x - 6.4, 0); allj(1, 7, 3); r.megfagy(2);
  w.setMove(0, 1, 0);
  meleg(1.5, () => { if (a[2].vx > 1) w.setMove(0, 0, 0); });
  assert.equal(r.lives[2], 4);
  assert.equal(r.elvitt.lokes, 1);
});

test('Gödrök: sosem vágják ketté a jeget, és az elsők visszafagynak', () => {
  for (let seed = 0; seed < 5; seed++) {
    const { r, fut } = game(4, { bot: true, elet: 12, seed });
    let volt: number[] = [], visszafagyott = false;
    for (let k = 0; k < 60 * 80; k++) {
      fut(dt); r.lives.fill(9, 0, 4);
      const nincs = new Set(r.godrok.map((g) => g.n));
      if (volt.some((id) => !r.godrok.some((g) => g.id === id))) visszafagyott = true;
      volt = r.godrok.map((g) => g.id);
      const kezd = Array.from({ length: LAPOK }, (_, i) => i).find((i) => !nincs.has(i))!, latott = new Set([kezd]), sor = [kezd];
      while (sor.length) { const n = sor.pop()!; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = lapN(lapX(n) + dx * 3.4, lapZ(n) + dz * 3.2); if (m >= 0 && !nincs.has(m) && !latott.has(m)) { latott.add(m); sor.push(m); } } }
      assert.equal(latott.size + nincs.size, LAPOK, 'összefügg');
      assert.ok(latott.size >= 2);
    }
    assert.ok(visszafagyott);
  }
});

test('Fagyasztósugár: két mp előjel, átugorható, és a jégkocka visszaveri', () => {
  const { r, w, a, meleg, allj } = game(3);
  r.sugar.push({ id: 1, x: 0, z: -FEL_Z - 0.4, a: -1.25, ir: 1, k: JELZES.sugar, kor: 2.5 });
  allj(0, 0, 0); allj(1, 0, 3); allj(2, -7, -4.3);
  const e = meleg(JELZES.sugar - 0.05);
  assert.ok(!e.some((v) => v.type === 'hit'), 'az előjel alatt nem fagyaszt');
  let ugrott = false, fagyott = false;
  meleg(TART.sugar + 0.1, () => {
    const s = r.sugar[0];
    if (s && !ugrott && s.k <= 0 && s.a > -0.22) { ugrott = true; w.press(0, 'jump', 1); }
    fagyott ||= r.szemely[0].fagyott >= 0;
  });
  assert.ok(!fagyott, 'aki ugrik, megússza');
  assert.ok(r.szemely[1].immun > 0 || r.szemely[1].fagyott >= 0, 'aki áll, megfagy');
  assert.equal(r.sugar.length, 0);
  // Visszaverődés: a kocka mögött árnyék van, oldalt viszont kijut a sugár.
  const ut = sugarUt({ x: -8, z: 0, a: Math.PI / 2 }, [{ x: 0, z: 0.4, r: 0.8 }]);
  assert.ok(ut.length === 3 && ut[1].x < 0 && ut[2].z < -3, JSON.stringify(ut));
  void a;
});

test('Hógolyó: előjel után jön, aki áll, azt felszedi, a falnál kiköpi; átugorható, lehelettel visszafújható', () => {
  const { r, w, a, meleg, allj, jeg } = game(4);
  r.golyok.push(golyo(0, JELZES.golyo));
  allj(0, 0, 0); allj(1, 3, 0); allj(2, 0, 3.6); allj(3, 0, -3.6);
  assert.ok(!meleg(JELZES.golyo - 0.05).some((e) => e.type === 'hit'));
  let ugrott = false, bent = false;
  meleg(2.6, () => { const g = r.golyok[0]; if (g && !ugrott && a[1].x - g.x < 3.1) { ugrott = true; w.press(1, 'jump', 1); } bent ||= !!g?.bent; });
  assert.ok(bent);
  assert.deepEqual(r.lives.slice(0, 4), [4, 5, 5, 5]);
  assert.equal(jeg().baj[0], 'ho');
  assert.ok(!r.golyok.length && r.szemely[0].golyoban === 0 && a[0].x > 0 && Math.abs(a[0].x) < FEL_X);
  r.golyok.push(golyo(0, 0, -2)); allj(1, 3, 0, -Math.PI / 2); allj(0, 7, 3);
  let fujt = false;
  meleg(0.7, () => { if (!fujt && a[1].x - r.golyok[0].x < 4) { fujt = true; w.press(1, 'grab', 2); } });
  assert.ok(r.golyok[0].vx < -8, 'visszafelé gurul');
  assert.equal(r.lives[1], 5);
});

test('Jégvirág: kinő, és csak azután fagyaszt; a csúszó kocka letapossa', () => {
  const { r, a, meleg, allj } = game(3);
  allj(0, 0, 0); allj(1, -5, 0); allj(2, 7, 4);
  r.virag.push({ id: 1, x: 0, z: 0, k: JELZES.virag });
  meleg(JELZES.virag - 0.05);
  assert.ok(r.szemely[0].fagyott < 0);
  meleg(0.15);
  assert.ok(r.szemely[0].fagyott >= 0 && !r.virag.length);
  allj(0, 7, -3);
  r.virag.push({ id: 2, x: 0, z: 0, k: 0 }); r.megfagy(1); a[1].vx = 14;
  meleg(0.5);
  assert.equal(r.virag.length, 0);
});

test('Szél: előre látszik, elsodor, de futva állja az ember, a jégkocka nem', () => {
  const { r, w, a, meleg, allj, jeg } = game(3);
  r.szakasz = 3; r.kovSzel = r.t; r.t = 40;
  allj(0, 0, -3); allj(1, 0, -3.5); allj(2, 4, 0);
  meleg(dt * 2);
  assert.ok(jeg().szel!.k > 1.2);
  meleg(JELZES.szel - 0.1, () => { allj(0, -3, 0); allj(1, 3, -3); });
  r.megfagy(1);
  const ir = r.szel!.ir;
  w.setMove(0, -ir * 0.66, -0.75);
  meleg(TART.szel);
  assert.ok(a[0].z < 0, 'ellene fut: ' + a[0].z);
  assert.ok(r.lives[1] === 4 || a[1].z > 1, 'a kockát viszi: ' + a[1].z);
});

test('Zúzmara: aki csak áll, az pár másodperc alatt magától megfagy, de előbb látszik rajta', () => {
  const { r, w, fut, allj } = game(2);
  allj(0, 0, 0); allj(1, 4, 0);
  fut(3, (t) => w.setMove(1, Math.cos(t * 3), Math.sin(t * 3)));
  assert.equal(r.szemely[0].derm, 0, 'az első szakaszban öt másodpercig nyugodtan állhat');
  fut(3, (t) => w.setMove(1, Math.cos(t * 3), Math.sin(t * 3)));
  assert.ok(r.szemely[0].derm > 0.2 && r.szemely[0].fagyott < 0);
  assert.equal(r.szemely[1].derm, 0);
  fut(2, (t) => w.setMove(1, Math.cos(t * 3), Math.sin(t * 3)));
  assert.ok(r.szemely[0].fagyott >= 0);
});

test('Szakaszok: jelzés után törik szét a jég, majd nyílik az ajtó, és elöl eltűnik a perem', () => {
  const { r, w, a, fut, allj, jeg } = game(2, { elet: 9 });
  const jelzes = new Map<number, number>();
  for (let k = 0; k < 60 * 40; k++) { fut(dt); const s = jeg(); if (s.valt && !jelzes.has(s.szakasz)) jelzes.set(s.szakasz, s.valt); r.lives.fill(9, 0, 2); for (const p of r.szemely) p.all = 0; if (s.szakasz === 2 && jelzes.size === 1) { allj(0, 0, 4); w.setMove(0, 0, 1); assert.ok(a[0].z < FEL_Z, 'a perem megfogja'); } }
  assert.deepEqual([...jelzes.keys()], [1, 2]);
  assert.ok([...jelzes.values()].every((v) => v > 2.9));
  assert.equal(jeg().szakasz, 3);
  r.szel = null; r.kovSzel = r.kovGodor = Infinity; r.godrok = []; r.epit(); r.szemely[0].ved = r.szemely[0].csont = 0; r.szemely[0].fagyott = -1;
  allj(0, 0, 3.5); w.setMove(0, 0, 1);
  const e = fut(0.8);
  assert.ok(e.some((v) => v.type === 'fell' && v.slot === 0), 'elöl le lehet esni');
});

test('Tasak: a gödör szélére pottyan, egyetlen életet ad; a hajráig jelez, hogy van gyógyulás', () => {
  const { r, a, meleg, allj } = game(3);
  r.hanyTasak = 0; r.kovGodor = r.t = 10;
  allj(0, 0, 0); allj(1, 6, 3); allj(2, -6, -3);
  meleg(dt);
  const f = r.tasak!, g = r.godrok[0];
  assert.ok(f && lapN(f.x, f.z) !== g.n && Math.hypot(f.x - lapX(g.n), f.z - lapZ(g.n)) < TX / 2 + 1);
  r.kovGodor = Infinity;
  meleg(1.4);
  allj(1, f.x, f.z);
  const e = meleg(0.2);
  assert.equal(r.tasak, null);
  assert.deepEqual(r.lives.slice(0, 3), [5, 6, 5]);
  assert.equal(e.filter((v) => v.cue === 'ding').length, 1);
  void a;
});

test('Kieső: hógolyót vagy jégvirágot dobhat be, de csak várakozás után, és ha nincs már elég csapda', () => {
  const { r, w, meleg } = game(3);
  r.lives[2] = 0;
  meleg(3);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['HÓGOLYÓ', 'JÉGVIRÁG']);
  w.act(2, 'left');
  assert.equal(r.golyok[0].by, 2);
  w.act(2, 'right');
  assert.equal(r.virag.length, 0, 'még tölt');
  meleg(6.1);
  r.dob('sugar');
  w.act(2, 'right');
  assert.equal(r.virag.length, 0, 'az első szakaszban egyszerre csak egy csapda lehet');
  r.sugar = [];
  w.act(2, 'right');
  assert.equal(r.virag.length, 1);
  assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['UGRÁS', 'LEHELET']);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, meleg, allj } = game(2, { elet: 1 });
  allj(0, 0, 0); allj(1, 0.4, 0);
  r.golyok.push(golyo(0, 0, -2));
  // Mindkettőt ugyanabban a lépésben éri el.
  meleg(0.6, () => { allj(0, 0, -0.9); allj(1, 0, 0.9); });
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  meleg(4);
  r.szemely[0].ved = r.szemely[1].ved = 0; r.golyok = [golyo(0, 0, -2)];
  meleg(0.6, () => { allj(0, 0, 0); allj(1, 6, 3); });
  assert.deepEqual(r.win, [1]);
});

test('Bemelegítés: egyszerre egy csapda, mindegyik sorra kerül, senki sem veszít életet, aztán indul az óra', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'fagyaszto'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as Fagyaszto, latott = new Map<string, Set<string>>();
    let k = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      w.step(dt);
      const s = w.extra() as DontoState, t = s.fagyaszto!;
      if (!s.bemutato) break;
      const fajtak = Object.entries({ godor: t.godrok, sugar: t.sugar, golyo: t.golyok, virag: t.virag }).filter(([, l]) => l.length);
      assert.ok(fajtak.length <= 1, 'egyszerre csak egyféle csapda van a jégen');
      if (s.bemutato.n >= s.bemutato.db) assert.equal(fajtak.length, 0, 'a 3-2-1 alatt nincs csapda');
      for (const [id] of fajtak) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
      assert.ok(s.bemutato.mit.length <= 55, s.bemutato.mit);
      assert.equal(t.szakasz, 1);
      assert.equal(s.t, 0);
    }
    assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['godor', 'SAVGÖDÖR'], ['sugar', 'FAGYASZTÓSUGÁR'], ['golyo', 'HÓGOLYÓ'], ['virag', 'JÉGVIRÁG']]);
    assert.ok(k / 60 > 28 && k / 60 < 36, `${k / 60} mp`);
    assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
    assert.deepEqual(r.elvitt, {});
  }
});

test('Egyszerre legfeljebb két veszély van a jégen, az első szakaszban csak egy; a szél ezen felül jöhet', () => {
  for (const n of [2, 6]) for (let seed = 0; seed < 4; seed++) {
    const { w } = game(n, { bot: true, elet: 9, seed });
    while (!w.done) {
      w.step(dt);
      const t = (w.extra() as DontoState).fagyaszto!, db = t.sugar.length + t.golyok.length + t.virag.length + t.godrok.filter((g) => g.k > 0).length;
      assert.ok(db <= (t.szakasz === 1 ? 1 : 2), `${t.szakasz}. szakasz: ${db}`);
    }
  }
});

test('Próba: senki sem veszít életet, a jég nem törik szét, és a végén újraindul', () => {
  const w = new World(3);
  w.finalId = 'fagyaszto'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); assert.equal((w.extra() as DontoState).fagyaszto!.szakasz, 1); }
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 60);
});

test('Hibátlan reakcióval, egymás bántása nélkül a csapdák nagy része kikerülhető, a hajrá is', () => {
  const elvitt = [0, 0];
  let fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Fagyaszto(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let i = 0; i < n; i++) w.resetSlot(i);
    const ossz = () => Object.values(rules.elvitt).reduce((p, q) => p + q, 0);
    for (let k = 0; k < 60 * 25; k++) w.step(dt);
    const felido = ossz();
    for (let k = 0; k < 60 * 30; k++) w.step(dt);
    elvitt[0] += felido; elvitt[1] += ossz() - felido;
    fej += n;
  }
  assert.ok(elvitt[0] / fej < 0.9, 'az első 25 mp-ben fejenként ' + (elvitt[0] / fej).toFixed(2) + ' élet');
  assert.ok(elvitt[1] / fej < 2.4, 'a hajrá 30 mp-ében fejenként ' + (elvitt[1] / fej).toFixed(2) + ' élet');
});

test('2-6 játékos: a tétlen és a folyton ugráló sem nyer, egyetlen győztes marad', () => {
  let ossz = 0, db = 0;
  for (let n = 2; n <= 6; n++) for (const seed of [77, 78]) {
    const { w } = game(n, { bot: true, elet: 6, seed: seed + n });
    w.setBot(0, false);
    if (n > 2) w.setBot(1, false);
    let k = 0;
    for (; !w.done && k < 60 * 200; k++) { if (n > 2 && k % 10 === 0) w.press(1, 'jump', k); w.step(dt); }
    const s = w.extra() as DontoState;
    assert.ok(w.done && s.win.length === 1, `${n} fő, ${seed}`);
    assert.ok(s.win[0] >= (n === 2 ? 1 : 2), `${n} fő, ${seed}: ${s.win[0]} nyert`);
    assert.equal(s.lives.filter((v) => v > 0).length, 1);
    ossz += k * dt; db++;
  }
  assert.ok(ossz / db > 40 && ossz / db < 110, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, és a kirajzolt számok végesek', () => {
  const { w } = game(6, { bot: true, elet: 9 });
  let max = 0, sum = 0, db = 0;
  for (let k = 0; k < 60 * 80; k++) {
    w.step(dt);
    if (k % 20) continue;
    const s = JSON.stringify(w.extra());
    max = Math.max(max, s.length); sum += s.length; db++;
    assert.ok(!s.includes('null,null'));
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
  }
  assert.ok(max < 1300 && sum / db < 1100, `${max}, átlag ${sum / db}`);
});
