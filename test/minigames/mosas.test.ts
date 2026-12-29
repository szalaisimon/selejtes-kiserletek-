import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { MosasBot } from '../../src/minigames/donto/mosas/bot.ts';
import { Mosas } from '../../src/minigames/donto/mosas/rules.ts';
import { CSUSZ, DOBAS, FELUL, kul, LABDA, NEHEZ, PALYA, R, SZAPPAN, SZEL, tolt, UGRAS, VALT, ZOKNI, szog, type Baj, type Labda, type Mod, type MosasState, type Targy, type Zokni } from '../../src/minigames/donto/mosas/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Ember { i: number; x: number; y: number; th: number; om: number; h: number; v: number; ved: number; tolt: number; fazis: number; ota: number; baj: Baj; kie: number; bosszu: number; bot: MosasBot }
type Bent = Targy & { ut: number };
/** A szabály belseje: a tesztek maguk rakják a falra a tárgyakat, a gép ilyenkor nem ad újat. */
interface Belso {
  t: number; kov: { szappan: number; zokni: number; tasak: number; valt: number; labda: number }; szakasz: number; mod: Mod; w: number; ir: -1 | 1; lives: number[]; win: number[]; arena: Arena;
  szemely: Ember[]; szappan: Bent[]; zokni: (Bent & Zokni) | null; tasak: Bent | null; labda: (Labda & { v: number; mp: number; all: number; turel: number }) | null; labdaz: (mp: number) => void;
  modba: (m: Mod) => void; elcsuszik: (p: Ember, baj: Baj, kie: number) => void; bot: (i: number, dt: number) => void;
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
  if (!bot) { r.kov.szappan = r.kov.zokni = r.kov.tasak = r.kov.valt = r.kov.labda = Infinity; r.ir = 1; r.w = 0.68; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  const allj = (i: number, th: number) => Object.assign(r.szemely[i], { th, om: 0, h: 0, v: 0 });
  let id = 900;
  const rak = (th: number, by = -1) => { const s: Bent = { id: ++id, th, k: 0, el: 1, by, ut: 0 }; r.szappan.push(s); return s; };
  return { w, r, fut, allj, rak, p: r.szemely, mosas: () => (w.extra() as DontoState).mosas! };
}
/** Annyira húzza a kart, hogy helyben fusson. */
const helyben = (r: Belso, i: number, th = 0) => { const p = r.szemely[i], kell = -r.w * R + kul(th, p.th) * R * 3; r.arena.steer(i, Math.max(-1, Math.min(1, kell / 9.8)) / 1.5, 0); };

test('Futás: a dob viszi, aki áll; aki fut, helyben marad; teljes erőből a szemközti lejtőn áll meg', () => {
  const { r, fut, allj, p } = game(3);
  allj(0, 0); allj(1, -0.5); allj(2, 0.5);
  let fel = 0;
  fut(3, (t) => { r.arena.steer(1, -1, 0); helyben(r, 2, 0.5); if (!fel && p[0].th > FELUL) fel = t; });
  assert.ok(fel > 1.2, 'jól látszik, ahogy viszi: ' + fel);
  assert.ok(Math.abs(p[2].th - 0.5) < 0.25, 'helyben fut: ' + p[2].th);
  assert.ok(p[1].th < -0.4 && p[1].th > -1.3, 'a lejtő megfogja: ' + p[1].th);
  assert.equal(p[1].fazis, 0);
});

test('Aki nem fut, azt a dob fölviszi és leejti: egy élet; de onnan is vissza lehet futni', () => {
  const a = game(2);
  a.allj(0, 0); a.allj(1, 0);
  const e = a.fut(4.5, () => helyben(a.r, 1));
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => v.slot), [0]);
  assert.deepEqual(a.r.lives.slice(0, 2), [4, 5]);
  assert.equal(a.mosas().baj[0], 'vitte');
  const b = game(2);
  b.allj(0, 1.3); b.allj(1, 0);
  b.fut(1.2, () => { b.r.arena.steer(0, -1, 0.4); helyben(b.r, 1); });
  assert.ok(b.p[0].th < 0.6 && b.p[0].fazis === 0 && SZEL > 1.3, 'visszafutott: ' + b.p[0].th);
  assert.equal(b.r.lives[0], 5);
});

test('Aki helyben fut, az helyben ugrik, és a szappan elmegy alatta', () => {
  const { r, w, fut, allj, rak, p } = game(2);
  allj(0, 0); allj(1, 1);
  fut(0.5, () => { helyben(r, 0); helyben(r, 1, 0.9); });
  const th = p[0].th, csucs = UGRAS / NEHEZ;
  rak(th - r.w * csucs);
  w.press(0, 'jump', 1);
  let magas = 0;
  const e = fut(0.8, () => { helyben(r, 0); helyben(r, 1, 0.9); magas = Math.max(magas, p[0].h); });
  assert.ok(magas > 2 && magas < 2.6, 'ilyen magas: ' + magas);
  assert.ok(Math.abs(p[0].th - th) < 0.15, 'nem sodródott el: ' + (p[0].th - th));
  assert.equal(e.filter((v) => v.type === 'hit' && v.slot === 0).length, 0);
});

test('Szappan: aki rálép, elcsúszik, a dob fölviszi, lepottyan, és két mp-en belül újra fut, védetten', () => {
  const { r, fut, allj, rak, p, mosas } = game(3);
  allj(0, 0); allj(1, 0.7); allj(2, -0.8);
  rak(-0.3, 2);
  let teto = 0, vissza = 0, volt = false;
  const e = fut(3, (t) => { helyben(r, 0); helyben(r, 1, 0.8); helyben(r, 2, -0.8); teto = Math.max(teto, p[0].y); if (p[0].fazis) volt = true; else if (volt && !vissza) vissza = t; r.szappan.length = volt ? 0 : r.szappan.length; });
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => [v.slot, v.by]), [[0, 2]], 'látszik, kié volt');
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5]);
  assert.ok(teto > PALYA * 0.4, 'fölvitte: ' + teto);
  assert.ok(vissza > 0 && vissza < 2.8, 'újra fut: ' + vissza);
  assert.ok(e.some((v) => v.type === 'drop' && v.slot === 0));
  assert.equal(mosas().kie[0], 2);
  assert.ok(CSUSZ.ido + CSUSZ.log + CSUSZ.lapos < 1.4);
});

test('Szappan: a dobójára csak akkor veszélyes, ha már körbeért', () => {
  const { r, w, fut, allj, p, mosas } = game(2);
  allj(0, 0); allj(1, 0.1); p[0].tolt = 1; p[1].ved = 99;
  w.press(0, 'tap', 1);
  assert.equal(r.szappan.length, 1);
  assert.equal(r.szappan[0].by, 0);
  assert.ok(r.szappan[0].k === DOBAS && kul(r.szappan[0].th, p[0].th) > 0.1, 'mögé esik, arra, amerre a dob forog');
  w.press(0, 'tap', 2);
  assert.equal(r.szappan.length, 1, 'még nincs új');
  assert.ok(mosas().tolt[0] < 0.1);
  let mikor = 0;
  fut(13, (t) => { helyben(r, 0); helyben(r, 1, 0.3); if (!mikor && p[0].fazis) mikor = t; });
  assert.ok(mikor > 6 && mikor < 12, 'egy kör múlva kapta el: ' + mikor);
  assert.equal(mosas().kie[0], 0);
  assert.ok(tolt(2) < 6 && tolt(6) < 10);
});

test('Mindig marad átugorható hézag, legfeljebb négy szappan van bent, és egyszerre egy zokni', () => {
  for (const [n, seed] of [[2, 1], [4, 2], [6, 3], [6, 77]]) {
    const { w, r, mosas } = game(n, { bot: true, elet: 6, seed });
    for (let k = 0; k < 60 * 75 && !r.win.length; k++) {
      w.step(dt);
      const s = mosas(), mind = [...s.szappan.map((o) => ({ th: o.th, f: SZAPPAN.fel })), ...(s.zokni ? [{ th: s.zokni.th, f: ZOKNI.fel * s.zokni.m }] : [])];
      assert.ok(s.szappan.length <= 4);
      for (let i = 0; i < mind.length; i++) for (let j = 0; j < i; j++) {
        const hezag = Math.abs(kul(mind[i].th, mind[j].th)) * R - mind[i].f - mind[j].f;
        assert.ok(hezag > 3.6, `hézag: ${hezag}`);
      }
    }
  }
});

test('Szappan: két kör után elolvad', () => {
  const { r, fut, rak, p } = game(2);
  for (const q of p) q.ved = 999;
  rak(2);
  let meddig = 0;
  fut(30, (t) => { helyben(r, 0); helyben(r, 1, 0.3); if (r.szappan.length) meddig = t; });
  assert.ok(meddig > 2 * Math.PI * 1.9 / 0.68 && meddig < 21, 'ennyi ideig volt bent: ' + meddig);
});

test('Irányváltás: négy kattanás előre jelzi, megáll, aztán minden visszafelé jön', () => {
  const { r, fut, rak, p, mosas, w } = game(2);
  for (const q of p) q.ved = 999;
  const s = rak(1.5);
  r.modba('jelez');
  const kor = () => { helyben(r, 0); helyben(r, 1, 0.4); };
  const e = [...w.step(dt), ...fut(VALT.jelez + VALT.fek - 0.1, kor)];
  assert.ok(e.filter((v) => v.cue === 'tikk').length >= 3);
  assert.ok(r.w > 0 && s.th > 1.5);
  fut(0.2, kor);
  assert.equal(mosas().mod, 'all');
  assert.equal(r.w, 0);
  assert.equal(w.rules!.tension, null, 'elhallgat a zene');
  assert.equal(mosas().ir, -1);
  const itt = s.th;
  fut(1.5, kor);
  assert.ok(r.w < -0.5 && kul(s.th, itt) < -0.3, 'visszafelé jön');
});

test('Óriászokni: szélesebb, nekifutva átugorható, és aki beleszalad, magára húzza', () => {
  for (const ugrik of [false, true]) {
    const { r, w, fut, allj, p, mosas } = game(3);
    allj(0, 0); allj(1, 1); allj(2, 0.8);
    r.zokni = { id: 5, th: -0.8, k: 0, el: 1, by: -1, ut: 0, m: 1 };
    fut(1.4, () => { helyben(r, 1, 0.9); helyben(r, 2, 0.7); if (r.zokni && Math.abs(kul(r.zokni.th, p[0].th)) < 0.75) r.arena.steer(0, -1, 0); else helyben(r, 0); if (ugrik && r.zokni && kul(p[0].th, r.zokni.th) * R < 2.2 && !p[0].h && p[0].th > r.zokni.th) w.press(0, 'jump', 1); });
    assert.equal(r.lives[0], ugrik ? 5 : 4);
    assert.equal(r.zokni === null, !ugrik);
    if (!ugrik) assert.equal(mosas().baj[0], 'zokni');
  }
});

test('Mosólabda: fent lebeg, aztán lepottyan, gurul, és nagyot pattan; végig a dobban marad, a végén szétpukkan', () => {
  for (let seed = 1; seed < 9; seed++) {
    const { r, fut, p, mosas } = game(2, { seed }); for (const q of p) q.ved = 999;
    r.labdaz(9);
    let gurul = 0, magas = 0, bal = 0, jobb = 0;
    fut(LABDA.lebeg - 0.1); assert.ok(r.labda!.y > R - 1.5, 'előbb látszik, aztán esik');
    fut(8.9, () => { const l = mosas().labda; if (!l) return; assert.ok(Math.hypot(l.x, l.y) < R - LABDA.r + 0.3); if (l.g) { gurul++; assert.ok(Math.abs(szog(l.x, l.y)) < 1.6); } else magas = Math.max(magas, l.n > 1 ? l.y : -9); if (l.vx > 0) jobb++; else if (l.vx < 0) bal++; });
    assert.ok(gurul > 120, String(gurul)); assert.ok(magas > -3 && magas < R, 'elfér alatta: ' + magas); assert.ok(bal > 30 && jobb > 30, `ide-oda jár: ${bal} ${jobb}`);
    fut(0.3); assert.equal(r.labda, null);
  }
});

test('Mosólabda: gurulva átugorható, pattanás közben átfut alatta, akit eltalál, az elcsúszik; a védettet nem bántja', () => {
  const labda = (o: Partial<Labda>) => ({ x: 0, y: 0, vx: 0, vy: 0, k: 0, g: 9, el: 1, n: 1, v: 1, mp: 9, all: 0, turel: 0, ...o }), r0 = R - LABDA.r, itt = (th: number) => ({ x: Math.sin(th) * r0, y: -Math.cos(th) * r0 });
  for (const eset of ['all', 'ugrik', 'vedett'] as const) {
    const { r, w, fut, allj, p, mosas } = game(2); allj(0, 0); allj(1, 0.85); p[1].ved = 99; if (eset === 'vedett') p[0].ved = 9;
    r.labda = labda(itt(-0.6));
    const e = fut(1.3, () => { helyben(r, 0); helyben(r, 1, 0.85); const l = r.labda!; if (eset === 'ugrik' && l.v > 0 && kul(p[0].th, szog(l.x, l.y)) * R < 2 && kul(p[0].th, szog(l.x, l.y)) > 0 && !p[0].h) w.press(0, 'jump', 1); });
    assert.equal(e.filter((v) => v.type === 'hit' && v.slot === 0).length, eset === 'all' ? 1 : 0, eset); assert.equal(r.lives[0], eset === 'all' ? 4 : 5);
    if (eset === 'all') assert.equal(mosas().baj[0], 'labda');
  }
  const { r, fut, allj, p } = game(2); allj(0, 0); allj(1, 0.85); p[1].ved = 99;
  r.labda = labda({ ...itt(-0.45), g: 0.01 });
  const e = fut(1.2, () => { helyben(r, 0); helyben(r, 1, 0.85); }); assert.equal(e.filter((v) => v.type === 'hit').length, 0, 'fölötte repül el');
});

test('Tasak: el kell ugrani érte, és egy életet ér', () => {
  const { r, w, fut, allj, p } = game(2, { elet: 3 });
  allj(0, 0); allj(1, 0.9);
  const jon = () => { r.tasak = { id: 9, th: -0.35, k: 0, el: 1, by: -1, ut: 0 }; };
  jon();
  fut(0.9, () => { helyben(r, 0); helyben(r, 1, 0.9); });
  assert.equal(r.lives[0], 3, 'a földről nem éri el');
  p[0].th = 0; jon();
  w.press(0, 'jump', 1);
  const e = fut(0.8, () => { helyben(r, 0); helyben(r, 1, 0.9); });
  assert.equal(r.lives[0], 4);
  assert.ok(e.some((v) => v.cue === 'pont' && v.slot === 0));
});

test('Kieső: szappant vagy zoknit dobhat be, várakozással, a gazdája színében', () => {
  const { r, w, fut, p } = game(3);
  for (const q of p) q.ved = 999;
  r.lives[2] = 0;
  const kor = () => { helyben(r, 0); helyben(r, 1, 0.4); };
  fut(3, kor);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['SZAPPANT', 'ZOKNIT']);
  w.act(2, 'left');
  assert.ok(r.szappan.length === 1 && r.szappan[0].by === 2 && Math.abs(r.szappan[0].th) > 2.8, 'a dob tetején kezd');
  w.act(2, 'right');
  assert.equal(r.zokni, null, 'még keresgél');
  fut(7.2, kor);
  w.act(2, 'right');
  assert.equal(r.zokni!.by, 2);
  assert.deepEqual(w.controls(0).buttons, [{ action: 'jump', label: 'UGRÁS' }, { action: 'tap', label: 'SZAPPAN' }]);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, w, p } = game(2, { elet: 1 });
  r.elcsuszik(p[0], 'szappan', -1); r.elcsuszik(p[1], 'szappan', -1);
  w.step(dt);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  Object.assign(p[0], { ved: 0, fazis: 0 });
  r.elcsuszik(p[0], 'szappan', -1);
  w.step(dt);
  assert.deepEqual(r.win, [1]);
});

test('Bemelegítés: futás, szappan, egy irányváltás, egy zokni, egy mosólabda, mind a maga leckéjében, és senki sem veszít életet', () => {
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
      assert.ok(s.bemutato.mit.length <= 55);
      if (m.szappan.length) lat('szappan', s.bemutato.cim);
      if (m.mod !== 'megy') lat('valt', s.bemutato.cim);
      if (m.zokni) lat('zokni', s.bemutato.cim);
      if (m.labda) lat('labda', s.bemutato.cim);
      assert.equal(m.szakasz, 1);
      assert.equal(s.t, 0);
    }
    assert.ok(!latott.get('szappan')!.has('FUTÁS') && latott.get('szappan')!.has('SZAPPAN') && !latott.get('szappan')!.has('KEZDŐDIK!'));
    assert.deepEqual([...latott.get('valt')!], ['IRÁNYVÁLTÁS']);
    assert.deepEqual([...latott.get('zokni')!], ['ÓRIÁSZOKNI']);
    assert.deepEqual([...latott.get('labda')!], ['MOSÓLABDA']);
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

test('Hibátlan reakcióval, egymás bántása nélkül az első két szakaszban kevés élet vész el', () => {
  let ossz = 0, fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 3, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Mosas(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let k = 0; k < 60 * 34; k++) w.step(dt);
    ossz += Object.values(rules.elvitt).reduce((a, b) => a + b, 0); fej += n;
  }
  // A bot egyszerre egy veszélyre tervez, ezért a mosólabda elől futva néha belelép valamibe: egy ember itt jobban jár.
  assert.ok(ossz / fej < 1.1, '34 mp alatt fejenként ' + (ossz / fej).toFixed(2) + ' élet');
});

type Taktika = (r: Belso, i: number, k: number) => void;
/** Hányszor nyer, aki így játszik átlagos botok ellen. */
function nyer(taktika: Taktika | 'hibatlan', n: number, meccs: number): number {
  let db = 0;
  for (let m = 0; m < meccs; m++) {
    const { w, r } = game(n, { bot: true, elet: 4, seed: m * 7919 + m * m + 11 }), ki = m % n, eredeti = r.bot.bind(r);
    let k = 0;
    if (taktika === 'hibatlan') r.szemely[ki].bot = new MosasBot(r.arena, ki, ASZ, true);
    else r.bot = (i, d) => { if (i === ki && r.lives[i] > 0 && !r.win.length) taktika(r, i, k); else eredeti(i, d); };
    for (; !w.done && k < 60 * 200; k++) w.step(dt);
    if (r.win[0] === ki) db++;
  }
  return db / meccs;
}
test('Az ügyesség számít: a hibátlan sokkal gyakrabban nyer, a tétlen, a folyton ugráló és a vakon dobáló nem', () => {
  const nyom = (r: Belso, i: number, a: string) => (r as unknown as { press: (i: number, a: string) => void }).press(i, a);
  // 60 meccsen a mérés szórása nagyobb volt, mint a ráhagyás: a valódi arány 0,46 körül van.
  const jo = nyer('hibatlan', 4, 240), semmi = nyer((r, i) => r.arena.steer(i, 0, 0), 4, 30);
  const ugral = nyer((r, i) => { helyben(r, i); nyom(r, i, 'jump'); }, 4, 60), dobal = nyer((r, i) => { helyben(r, i); nyom(r, i, 'tap'); }, 4, 40);
  assert.ok(jo > 0.35, 'hibátlan: ' + jo);
  assert.ok(semmi < 0.05, 'tétlen: ' + semmi);
  assert.ok(ugral < 0.2, 'folyton ugrál: ' + ugral);
  assert.ok(dobal < 0.15, 'csak dobál: ' + dobal);
});

test('2-6 játékos: mindig egyetlen győztes marad, és a meccs hossza rendben van', () => {
  let ossz = 0, db = 0;
  for (let n = 2; n <= 6; n++) for (const elet of [3, 6, 9]) for (const seed of [77, 78]) {
    const { w, r } = game(n, { bot: true, elet, seed: seed + n });
    let k = 0;
    for (; !w.done && k < 60 * 200; k++) w.step(dt);
    assert.ok(w.done && r.win.length === 1, `${n} fő, ${elet} élet, ${seed}`);
    assert.equal(r.lives.filter((v) => v > 0).length, 1);
    ossz += k * dt; db++;
  }
  assert.ok(ossz / db > 50 && ossz / db < 105, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, a kirajzolt számok végesek, és a figurák a dobban maradnak', () => {
  const { w, r } = game(6, { bot: true, elet: 9 });
  for (let k = 0; k < 60 * 90; k++) {
    w.step(dt);
    if (k % 10) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 1100 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
    for (const p of r.szemely) assert.ok(Math.hypot(p.x, p.y) < PALYA + 0.4);
  }
});
