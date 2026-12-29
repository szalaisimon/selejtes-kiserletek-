import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Torony } from '../../src/minigames/donto/torony/rules.ts';
import {
  AGYU, CSAP, CSONT, elerheto, EMELET, FEL, G, PALYA, PLAFON, RUGO, SULY, TETO, UGRAS, type Loves, type Mod, type Polc, type PolcFajta, type Suly,
} from '../../src/minigames/donto/torony/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Belso {
  t: number; tasakDb: number; szakasz: number; sav: number; lives: number[]; win: number[]; kovLoves: number; lovesek: (Loves & { volt: Set<number> })[]; lo: (o: -1 | 1, szint: number) => void; keszul: () => void;
  polcok: (Polc & { v: number; jar?: number; hely?: number })[]; csucs: Polc | null; bemutato: Torony['bemutato'];
  szemely: { ved: number; mod: Mod; mt: number; baj: string; ota: number; bosszu: number; at: number; csapott: boolean; szunet: number }[];
  rugok: { id: number; p: number; u: number; k: number }[]; sulyok: (Suly & { volt: Set<number> })[];
  tasak: { p: number; u: number } | null;
  polc: (x: number, y: number, w: number, f: PolcFajta) => Belso['polcok'][number]; emelkedik: () => void; szakaszol: () => void; elvitt: Record<string, number>;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'torony';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  const r = w.rules as unknown as Belso;
  r.bemutato.atugor();
  if (!bot) { r.tasakDb = 99; r.kovLoves = Infinity; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  /** Üres küzdőtér, csak a megadott polcokkal: a sav áll. */
  const terep = (...p: [number, number, number, PolcFajta?][]) => { r.keszul(); r.t = 5; r.sav = -9; r.emelkedik = () => {}; r.polcok = []; r.rugok = []; return p.map(([x, y, b, f = 0]) => r.polc(x, y, b, f)); };
  /** A levegőben, álló helyzetből. */
  const lebeg = (i: number, x: number, y: number, vy = 0) => { w.actors[i].place(x, y, 0); w.actors[i].grounded = false; w.actors[i].vy = vy; Object.assign(r.szemely[i], { mod: 0, mt: 0, at: 0, szunet: 0, csapott: false, pat: 1, ved: 0 }); };
  return { w, r, fut, terep, lebeg, all: () => (w.extra() as DontoState).torony! };
}
/** Egyenletesen sűrű próba: a megadott karral hova jut. */
const csucs = (v: number) => v * v / (2 * G);

test('Savtorony: magától pattog, egy sima pattanás bőven fölér a következő szintre', () => {
  const g = game(2), { w } = g; g.terep([0, 0, 12]); g.lebeg(0, -3, 0.5); g.lebeg(1, 3, 0.5);
  let max = 0, land = 0;
  for (const e of g.fut(4, () => { max = Math.max(max, w.actors[0].y); })) if (e.type === 'land' && e.slot === 0) land++;
  assert.ok(land >= 3, 'gomb nélkül is pattog: ' + land);
  assert.ok(max / EMELET > 1.15 && max / EMELET < 1.4, 'emelet: ' + max / EMELET);
  assert.ok(Math.abs(w.actors[0].x + 3) < 0.01, 'kar nélkül egy helyben marad');
});

test('Följutni könnyű: alulról átmegy a polcon, és egyetlen pattanással, késve kormányozva is fölér a következő emeletre', () => {
  for (const o of [-1, 1]) for (const kes of [0, 0.15, 0.3]) {
    // Egymás fölött, eltolva, és a legnagyobb megengedett közzel is.
    for (const [ax, aw, bx, bw] of [[0, 8, 0, 8], [-2 * o, 4, 2.6 * o, 4], [-3.4 * o, 3, -3.4 * o + o * (3 + 2.3), 3]]) {
      const g = game(2), { w } = g;
      assert.ok(elerheto({ x: ax, y: 0, w: aw }, { x: bx, y: EMELET, w: bw }));
      g.terep([ax, 0, aw], [bx, EMELET, bw]); g.lebeg(0, ax, 0.1); g.lebeg(1, ax, 30);
      let fent = false;
      // Addig húzza arra a kart, amíg a polc közepe fölé nem ér.
      g.fut(2.6, (t) => { const d = bx - w.actors[0].x; w.setMove(0, t > kes && Math.abs(d) > 0.4 ? Math.sign(d) : 0, 0); w.actors[1].y = 30; if (Math.abs(w.actors[0].y - EMELET) < 0.05 && w.actors[0].grounded) fent = true; });
      assert.ok(fent, `${ax} -> ${bx}, ${kes} mp késéssel`);
    }
  }
});

test('Kormányzás: a levegőben fél másodperc alatt átér a torony harmadán, a karral meg is tud állni, a széle visszadobja', () => {
  const g = game(2), { w } = g; g.terep([0, 0, 13]); g.lebeg(0, 0, 6); g.lebeg(1, -6, 30);
  w.setMove(0, 1, 0); g.fut(0.5); assert.ok(w.actors[0].x > 2.8, String(w.actors[0].x));
  w.setMove(0, 0, 0); g.fut(0.25); assert.ok(Math.abs(w.actors[0].vx) < 0.7);
  g.lebeg(0, 5.5, 6); w.setMove(0, 1, 0); let min = 0;
  g.fut(1, () => { min = Math.min(min, w.actors[0].vx); assert.ok(w.actors[0].x < FEL); });
  assert.ok(min < -4, 'visszapattan: ' + min);
});

test('Fejre pattanás: aki ráesik, magasabbra repül, a másik összelapul, és egy polccal lejjebb kerül, élet nem jár érte', () => {
  const g = game(2), { w, r } = g; g.terep([0, 0, 12], [0, EMELET, 12]);
  g.lebeg(1, 0, EMELET + 0.3, 5); g.lebeg(0, 0.3, EMELET + 3, -4);
  let max = 0;
  const e = g.fut(0.8, () => { max = Math.max(max, w.actors[0].y); });
  assert.ok(e.some((v) => v.type === 'hit' && v.slot === 1 && v.by === 0));
  assert.ok(e.some((v) => v.type === 'drop' && v.slot === 1));
  assert.equal(r.szemely[1].baj, 'fej');
  assert.ok(csucs(UGRAS.fej) > csucs(UGRAS.polc) * 1.3 && max > EMELET * 1.8, String(max));
  g.fut(0.35); assert.ok(w.actors[1].y < EMELET + 0.9);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
  assert.ok(r.szemely[1].szunet > 0, 'nem lehet rögtön újra ráesni');
});

test('ZUHANÁS: egy pillanatra megáll, ráfordul az alatta lévőre, két polcon nyomja át, és nagyot pattan', () => {
  const g = game(2), { w, r } = g; g.terep([0, 0, 12], [0, EMELET, 12], [0, EMELET * 2, 12]);
  g.lebeg(1, 1.4, EMELET * 2 + 0.2, 0); g.lebeg(0, 0, EMELET * 2 + 3.6);
  w.act(0, 'dash'); g.fut(dt * 2);
  assert.equal(r.szemely[0].mod, 2);
  g.fut(CSAP.elo - dt * 4); assert.equal(r.szemely[0].mod, 2, 'előbb megáll'); assert.ok(w.actors[0].y > EMELET * 2 + 3.5);
  let max = 0;
  const e = g.fut(0.9, () => { max = Math.max(max, w.actors[0].y); });
  assert.ok(e.some((v) => v.type === 'hit' && v.slot === 1 && v.cue === 'pukk'));
  assert.equal(e.filter((v) => v.type === 'drop' && v.slot === 1).length, 2, 'két polcon esett át');
  assert.ok(max > PLAFON - 0.4, 'fölül nagyot pattant: ' + max);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
});

test('ZUHANÁS: ha nem talál el senkit, a polc megreped, másodszorra letörik, és visszanő; pattanásonként egyszer lehet', () => {
  const g = game(2), { w, r } = g; r.keszul(); r.t = 5; const kozep = () => r.polcok.find((p) => p.hely === 2 && p.k >= 0);
  const csap = () => { w.actors[1].place(-4, 30, 0); g.lebeg(1, -4, 30); g.lebeg(0, 0, EMELET + 2); w.act(0, 'dash'); g.fut(0.4); };
  csap(); assert.equal(kozep()!.f, 3); assert.equal(kozep()!.k, 0);
  csap(); assert.equal(kozep(), undefined, 'letört'); assert.equal(r.polcok.filter((p) => p.k === 0 && p.f !== 1).length, 4);
  g.fut(4, () => { g.lebeg(0, 5, 20); g.lebeg(1, -4, 30); }); assert.equal(kozep(), undefined); g.fut(1.5, () => { g.lebeg(0, 5, 20); g.lebeg(1, -4, 30); }); assert.equal(kozep()!.f, 0, 'épen nőtt vissza');
  g.lebeg(0, 5.8, 20); w.act(0, 'dash'); g.fut(0.3); assert.ok(r.szemely[0].csapott);
  r.szemely[0].mod = 0; w.act(0, 'dash'); g.fut(0.05); assert.equal(r.szemely[0].mod, 0);
});

test('ZUHANÁS kockázata: a polc mellett egyenesen a savba visz, és az egy élet', () => {
  const g = game(2), { w, r } = g; g.terep([-3, EMELET, 5]); r.sav = -1; g.lebeg(1, -3, EMELET + 1); g.lebeg(0, 4, 6);
  w.act(0, 'dash');
  const e = g.fut(0.6);
  assert.ok(e.some((v) => v.type === 'fell' && v.slot === 0)); assert.equal(r.lives[0], 4);
});

test('Repedő polc: egy pattanást kibír, aztán letörik', () => {
  const g = game(2), [p] = g.terep([-3, 3, 3, 1], [0, 0, 12]); g.lebeg(1, 5, 0.1); g.fut(1); assert.equal(p.k, 0, 'magától nem törik');
  g.lebeg(0, -3, 3.3); g.fut(0.35);
  assert.ok(g.w.actors[0].vy > 5 && g.w.actors[0].y > 3.2, 'még földob'); g.fut(0.15); assert.ok(p.k < 0);
});

test('Rugó: egészen a küzdőtér tetejéig dob, és utána újra használható', () => {
  const g = game(2), { w, r } = g, [p] = g.terep([0, 0, 12]); g.lebeg(1, -5, 0.1); g.lebeg(0, 3, 0.4);
  r.rugok = [{ id: 1, p: p.id, u: 3, k: RUGO.kesz }];
  let max = 0;
  const e = g.fut(0.8, () => { max = Math.max(max, w.actors[0].y); });
  assert.ok(e.some((v) => v.type === 'safe' && v.slot === 0)); assert.ok(max > PLAFON - 0.7, String(max));
  g.fut(0.2); assert.equal(r.rugok[0].k, RUGO.kesz);
});

test('Sav: a gejzír kilövi, egy másodpercen belül újra ő kormányoz, védetten, egy élettel kevesebbel', () => {
  const g = game(2), { w, r } = g; g.terep([3, 4, 5], [5, 7, 1]); r.sav = 0; g.lebeg(0, -2, 1, -5); g.lebeg(1, 5, 7.2);
  const e = g.fut(0.3);
  assert.equal(e.filter((v) => v.type === 'fell' && v.slot === 0).length, 1); assert.equal(r.lives[0], 4); assert.equal(g.all().baj[0], 'csont');
  let mikor = 0;
  g.fut(1.6, (t) => { w.setMove(0, w.actors[0].x < 2.5 ? 1 : 0, 0); if (!mikor && w.actors[0].x > -1.5) mikor = t + 0.3; });
  assert.ok(mikor < 1, 'újra játszik: ' + mikor); assert.ok(CSONT < 0.5);
  assert.ok(w.actors[0].y > 3.9 && Math.abs(w.actors[0].x - 2.5) < 1.5, 'átkormányozta magát a polcra');
  assert.deepEqual(r.lives.slice(0, 2), [4, 5]);
});

test('Védetten senki sem eshet a fejére, és a gejzír után sem ragad végtelen védettségbe', () => {
  const g = game(2, { elet: 5 }), { r } = g; g.terep([5, 0.5, 2]); r.sav = 0; g.lebeg(0, -3, 1, -5); g.lebeg(1, 5, 1);
  g.fut(9);
  assert.ok(r.lives[0] < 4, 'aki nem kormányoz, az újra elveszít egyet: ' + r.lives[0]); assert.equal(r.lives[1], 5);
});

test('Aki védetten lecsap, lemond a védettségéről, de a gejzír elején ezt még véletlenül sem teheti', () => {
  const g = game(2), { w, r } = g; g.terep([0, 0, 12]); g.lebeg(1, 6, 20);
  g.lebeg(0, 0, 5); r.szemely[0].ved = 2; w.act(0, 'dash'); g.fut(0.05); assert.equal(r.szemely[0].ved, 0); assert.ok(r.szemely[0].mod >= 2);
  g.lebeg(0, 0, 5); Object.assign(r.szemely[0], { ved: 2, baj: 'gejzir', ota: 0, mod: 0, csapott: false }); w.act(0, 'dash'); g.fut(0.1); assert.ok(r.szemely[0].ved > 1.8); assert.equal(r.szemely[0].mod, 0);
});

test('Tasak: alacsonyan jelenik meg, és egyetlen életet ad', () => {
  const g = game(2), { r } = g, [p] = g.terep([-3, 2, 4], [3, 5, 4]); g.lebeg(0, 3, 5.2); g.lebeg(1, 2, 5.2);
  r.sav = -0.5; r.tasakDb = 0; r.t = 9; assert.ok(g.fut(0.1).some((v) => v.cue === 'ding'));
  assert.equal(r.tasak!.p, p.id);
  r.tasakDb = 99; g.lebeg(0, p.x + r.tasak!.u, p.y + 0.5);
  const e = g.fut(0.1);
  assert.equal(r.lives[0], 6); assert.equal(r.tasak, null); assert.equal(e.filter((v) => v.cue === 'ding').length, 1);
});

test('Kieső: rugót vagy súlyt dob be, csak várakozás után; a súly előre jelez, és akit eltalál, egy polccal lejjebb nyomja', () => {
  const g = game(4), { r, w } = g; g.terep([0, 0, 12.6], [0, 4, 12.6]); r.lives[3] = 0; [-3, 0, 3].forEach((x, i) => g.lebeg(i, x, 4.1));
  assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['ZUHANÁS']);
  assert.deepEqual(w.controls(3).buttons.map((b) => b.label), ['RUGÓ', 'SÚLY']);
  w.act(3, 'right'); assert.equal(r.sulyok.length, 0, 'még tölt');
  g.fut(2.6); w.act(3, 'right'); assert.equal(r.sulyok.length, 1);
  w.act(3, 'left'); assert.equal(r.rugok.length, 0, 'újra tölt');
  assert.ok(!g.fut(SULY.jelzes - 0.05).some((v) => v.type === 'hit'));
  r.sulyok[0].x = w.actors[0].x; r.sulyok[0].volt.clear();
  const e = g.fut(1.2);
  assert.ok(e.some((v) => v.type === 'hit' && v.slot === 0)); assert.equal(r.szemely[0].baj, 'suly');
  assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
  r.szemely[3].bosszu = 0; w.act(3, 'left'); assert.equal(r.rugok.length, 1);
});

test('Küzdőtér: egy helyben áll, minden szint elérhető, és bőven van hely pattogni', () => {
  const alak = 1.8;
  for (const [n, p] of PALYA.entries()) {
    assert.ok(Math.abs(p.x) + p.w / 2 <= FEL);
    if (p.y) assert.ok(PALYA.some((q) => !q.f && q.y < p.y && elerheto(q, p)), `${n}: valamelyik lejjebbiről föl lehet jutni`);
    // Két széles polc sosem áll közvetlenül egymás fölött, ami pedig fedi egymást, ott is elfér közte másfél figura.
    for (const q of PALYA) if (q !== p && q.y > p.y && Math.abs(q.x - p.x) < (p.w + q.w) / 2) { assert.ok(q.y - p.y >= alak * 1.5, `${p.y} fölött ${q.y}`); if (q.y - p.y < EMELET * 1.5) assert.ok(Math.min(p.w, q.w) <= 2 || Math.min(p.x + p.w / 2, q.x + q.w / 2) - Math.max(p.x - p.w / 2, q.x - q.w / 2) < 1); }
  }
  const { r, fut } = game(6, { bot: true, elet: 9 }); fut(dt);
  const hol = () => r.polcok.filter((p) => p.hely !== undefined && p.k >= 0 && p.hely !== 2).map((p) => `${p.hely} ${p.x} ${p.y}`), kell = new Set(PALYA.map((p, n) => `${n} ${p.x} ${p.y}`));
  let volt = 0;
  for (let k = 0; k < 45; k++) { fut(1); for (const h of hol()) assert.ok(kell.has(h), `elmozdult: ${h}`); volt += hol().length; assert.ok(r.polcok.filter((p) => p.k >= 0 && p.f !== 1).length >= 3); assert.ok(r.sav < 0, 'a sav az alsó polcok alatt marad'); }
  assert.ok(volt / 45 > 4.5, 'ami letörik, visszanő: ' + volt / 45);
});

test('Rajt: a visszaszámlálás alatt már a kész küzdőtér látszik, és mindenki alatt van polc', () => {
  for (let n = 2; n <= 6; n++) {
    const { w, r } = game(n, { bot: true }); w.extra();
    assert.equal(r.polcok.length, PALYA.length); assert.equal(r.rugok.length, 2);
    for (let i = 0; i < n; i++) assert.ok(r.polcok.some((p) => !p.y && Math.abs(w.actors[i].x - p.x) < p.w / 2), `${n} fő, ${i}`);
    assert.equal(new Set(w.actors.slice(0, n).map((a) => a.x.toFixed(2))).size, n);
  }
});

test('Savágyú: előre jelez, a célzott szinten vízszintesen átlő, akit eltalál, azt arrébb löki, életet nem visz', () => {
  const g = game(3), { r, w } = g; g.terep([0, 0, 15.5], [0, EMELET, 15.5]); g.lebeg(0, 0, 0.2); g.lebeg(1, 2.4, 0.2); g.lebeg(2, 6, EMELET + 0.2);
  r.szemely[1].ved = 99; r.lo(-1, 0);
  assert.ok(!g.fut(AGYU.jelzes - 0.05).some((v) => v.type === 'hit'), 'amíg töltődik, nem árt'); assert.equal(g.all().lovesek.length, 1); assert.ok(g.all().lovesek[0].k > 0);
  w.actors[0].y = 0; const e = g.fut(1.2, () => { if (r.szemely[0].baj !== 'agyu') { w.actors[0].y = 0.2; w.actors[0].vy = 0; r.szemely[0].mod = 0; } });
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => v.slot), [0], 'a védett és a fölötte lévő megússza');
  assert.equal(r.szemely[0].baj, 'agyu'); assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
  g.fut(1.5); assert.equal(r.lovesek.length, 0, 'a túloldalon elfröccsen');
});

test('Savágyú: felváltva lőnek, sosem egyszerre ugyanarra a szintre, és nem túl sűrűn', () => {
  for (let seed = 0; seed < 6; seed++) {
    const { r, fut } = game(5, { bot: true, elet: 9, seed: seed * 77 + 1 }), latott = new Map<number, Loves>();
    for (let k = 0; k < 60 * 48; k++) {
      fut(dt); r.lives.fill(9, 0, 5);
      for (const l of r.lovesek) latott.set(l.id, l);
      assert.ok(r.lovesek.length <= 3);
      const tolt = r.lovesek.filter((l) => l.k > 0); assert.equal(new Set(tolt.map((l) => l.y)).size, tolt.length); assert.equal(new Set(tolt.map((l) => l.o)).size, tolt.length);
    }
    const mind = [...latott.values()]; assert.ok(mind.length >= 9 && mind.length <= 20, String(mind.length)); assert.ok(new Set(mind.map((l) => l.y)).size >= 2); assert.ok(new Set(mind.map((l) => l.o)).size === 2);
  }
});

test('Aki csak nyomkod, vagy tétlen, nem nyer: kar nélkül, több tempóval, 2, 4 és 6 fővel is a várt arány alatt marad', () => {
  for (const n of [2, 4, 6]) for (const koz of [0, 8, 30]) {
    let win = 0;
    const N = 20;
    for (let k = 0; k < N; k++) {
      const { w } = game(n, { bot: true, elet: 4, seed: k * 7919 + n * 13 + 5 }), ki = k % n;
      w.setBot(ki, false);
      let t = 0;
      for (; !w.done && t < 60 * 200; t++) { if (koz && t % koz === 0) w.act(ki, 'dash'); w.step(dt); }
      const s = w.extra() as DontoState;
      assert.ok(s.win.length === 1, `${n} fő, ${k}`);
      if (s.win[0] === ki) win++;
    }
    assert.ok(win / N < 0.6 / n + 0.01, `${n} fő, ${koz}: ${win}/${N}`);
  }
});

test('Bemelegítés: egyszerre egy új dolog, a sav áll, senki sem veszít életet', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'torony'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as unknown as Belso, latott = new Map<string, Set<string>>();
    let k = 0, csapas = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      const e = w.step(dt), s = w.extra() as DontoState, t = s.torony!;
      if (!s.bemutato) break;
      if (e.some((v) => v.type === 'hit' && v.cue === 'pukk')) csapas++;
      const van = { polc: t.polcok.some((p) => p[4] === 1 && p[5] >= 0), rugo: !!t.rugok.length, zuhanas: t.moz.some(([m]) => m === 3), agyu: !!t.lovesek.length };
      for (const [id, v] of Object.entries(van)) if (v) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
      assert.equal(s.t, 0); assert.ok(t.sav < -2); assert.equal(t.sulyok.length, 0);
    }
    for (const [id, cim] of [['polc', 'REPEDŐ POLC'], ['rugo', 'RUGÓ'], ['zuhanas', 'ZUHANÁS'], ['agyu', 'SAVÁGYÚ']]) assert.equal([...latott.get(id)!][0], cim);
    assert.equal(latott.get('polc')!.size, 1); assert.equal(latott.get('rugo')!.size, 1); assert.equal(latott.get('agyu')!.size, 1);
    assert.ok(csapas > 0, 'látni lehetett telibe talált ZUHANÁST');
    assert.ok(k / 60 > 25 && k / 60 < 35, `${k / 60} mp`);
    assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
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

test('Szakaszok: széles polcok, letört végű és járó polcok, csak a csúcs; mind három másodperccel előbb látszik', () => {
  const { r, fut, all } = game(2, { bot: true, elet: 9 });
  const latott: number[] = [], jelzes = new Map<number, number>();
  for (let k = 0; k < 60 * 53; k++) {
    fut(dt); r.lives.fill(9, 0, 2);
    const s = all();
    if (s.valt && !jelzes.has(s.szakasz)) jelzes.set(s.szakasz, s.valt);
    if (latott.at(-1) !== s.szakasz) latott.push(s.szakasz);
  }
  assert.deepEqual(latott, [1, 2, 3]);
  for (const k of [1, 2]) assert.ok(jelzes.get(k)! > 2.9);
  assert.ok(r.polcok.filter((p) => p.k >= 0 && p.y > r.csucs!.y + 0.5).length === 0, 'a csúcs fölött nem maradt semmi');
  assert.equal(r.polcok.filter((p) => p.k >= 0).length, 2, 'a csúcs és a járó polc');
});

test('Egyszerre ért utolsó találat: mindenki kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const g = game(2, { elet: 1 }), { r } = g; g.terep([0, 8, 3]); r.sav = 1; g.lebeg(0, -3, 1, -5); g.lebeg(1, 3, 1, -5);
  g.fut(0.12);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]); assert.deepEqual(r.win, []);
  g.fut(1); g.lebeg(0, 0, 8.3); g.lebeg(1, 3, 1, -5); g.fut(0.2);
  assert.deepEqual(r.win, [0]);
});

test('Hibátlan reakcióval, egymás bántása nélkül az első két szakaszban alig vész el élet', () => {
  let elvitt = 0, fej = 0;
  for (let seed = 0; seed < 6; seed++) for (const n of [2, 4]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 }), { arena } = w.rules as unknown as { arena: Arena }, rules = new Torony(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let i = 0; i < n; i++) w.resetSlot(i);
    for (let k = 0; k < 60 * 48; k++) w.step(dt);
    elvitt += Object.values(rules.elvitt).reduce((a, b) => a + b, 0); fej += n;
  }
  assert.ok(elvitt / fej < 1, 'fejenként ' + (elvitt / fej).toFixed(2) + ' élet 48 mp alatt');
});

test('2-6 játékos: mindig egyetlen győztes marad, sok élettel sem húzódik el', () => {
  for (const [elet, max] of [[3, 85], [6, 100], [9, 115]]) for (let n = 2; n <= 6; n++) {
    let ossz = 0;
    const N = 40; // Öt meccs átlaga minden negyedik magkészletnél 40 mp alá esett, pedig a hosszú távú átlag 44 mp fölött van.
    for (let seed = 0; seed < N; seed++) {
      const { w } = game(n, { bot: true, elet, seed: seed * 7919 + n + elet });
      let k = 0;
      for (; !w.done && k < 60 * 200; k++) w.step(dt);
      const s = w.extra() as DontoState;
      assert.ok(w.done && s.win.length === 1, `${n} fő, ${seed}`);
      assert.equal(s.lives.filter((v) => v > 0).length, 1);
      ossz += s.t;
    }
    assert.ok(ossz / N < max && ossz / N > 40, `${elet} élet, ${n} fő: ${ossz / N}`);
  }
});

test('Az állapot kicsi marad, a kirajzolt számok végesek, és mindenki a képen van', () => {
  const { w } = game(6, { bot: true, elet: 9 });
  for (let k = 0; k < 60 * 90; k++) {
    w.step(dt);
    if (k % 10) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 1500 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) {
      assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
      assert.ok(Math.abs(a.x) < 10.2 && a.y > -4 && a.y < TETO, `${a.x} ${a.y}`);
    }
  }
});
