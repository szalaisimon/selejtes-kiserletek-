import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Kez, type Csapda, type Tamadas } from '../../src/minigames/donto/kez/rules.ts';
import { BARD, bardHely, bardZ, FEL_X, FEL_Z, HASAD, HUPPAN_R, IDO, JELZES, szelek, TAPS_Z, TELIK, TENYER, ZSINOR, type KezMod } from '../../src/minigames/donto/kez/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
interface Kezb { m: KezMod; k: number; x: number; y: number; z: number; tx: number; tz: number; a: number; var: number; cukor: number }
interface Cuki { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; h: number; hever: number; volt: number; tilt: number; ut: number }
/** A szabály belseje: a tesztek egyenként teszik fel a csapdákat, a gép ilyenkor nem ad újat, és a kéz magától nem üt. */
interface Belso {
  t: number; kovetkezo: number; szakasz: number; ol: number; lives: number[]; win: number[];
  szemely: { ved: number; csik: number; gyava: number; kezben: number; parna: number; bosszu: number; fogva: { mi: string } | null; baj: string }[];
  kezek: Kezb[]; cukor: Cuki[]; bomba: { id: number; x: number; y: number; z: number; k: number; vx: number; vy: number; vz: number; volt: number }[]; tu: { id: number; x: number; z: number; k: number; cel: number }[];
  bard: number | null; renges: { x: number; z: number; r: number; by: number } | null; parna: unknown[];
  dob: (c: Csapda) => void; tamad: (h: Kezb, mi?: Tamadas) => void; epit: () => void;
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'kez';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  // A bemelegítést külön teszt nézi, itt minden a rajt után kezdődik.
  (w.rules as Kez).bemutato.atugor();
  const r = w.rules as unknown as Belso;
  const nyugton = () => { r.kovetkezo = Infinity; for (const h of r.kezek) h.var = 99; for (const c of r.cukor) c.hever = 0; };
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); if (!bot) nyugton(); return w.step(dt); }).flat();
  const allj = (i: number, x: number, z: number, angle = 0) => w.actors[i].place(x, 0, z, angle);
  const add = (i: number) => { const c = r.cukor[0]; Object.assign(c, { h: i, ut: -1 }); r.szemely[i].kezben = 0; };
  if (!bot) fut(3, () => { for (let i = 0; i < n; i++) allj(i, -6 + i * 2.4, -3.6); });
  if (!bot) Object.assign(r.kezek[0], { m: 'les', k: 0 });
  return { w, r, fut, allj, add, kez: () => (w.extra() as DontoState).kez! };
}
/** A 3. szakaszba ugrik: a jobb szárny lent, két kéz lesben. */
function harmadik(n: number, elet = 5) {
  const g = game(n, { elet });
  g.r.t = 28.99; g.r.szakasz = 2; g.r.ol = 1;
  g.fut(3.2, () => { for (let i = 0; i < n; i++) g.allj(i, -7 + i * 1.7, -3.5); });
  assert.equal(g.r.szakasz, 3);
  return g;
}
const bomba = (x: number, z: number, k: number) => ({ id: 901, x, y: 0, z, k, vx: 0, vy: 0, vz: 0, volt: -1 });
const talalat = (e: WorldEvent[]) => e.filter((v) => v.type === 'hit' && v.by === undefined).map((v) => v.slot);

test('Cukorka: akinél van, annak telik a csíkja, tele csíkért egy élet jár, és onnan újra kezdődik', () => {
  const { r, w, fut, add, kez } = game(3);
  add(0);
  fut(TELIK / 2);
  assert.ok(Math.abs(kez().csik[0] - 0.5) < 0.03);
  assert.equal(kez().csik[1], 0);
  assert.ok(w.snapshot()[0].carrying && !w.snapshot()[1].carrying);
  const e = fut(TELIK / 2 + 0.1);
  assert.deepEqual(r.lives.slice(0, 3), [6, 5, 5]);
  assert.equal(e.filter((v) => v.type === 'safe' && v.cue === 'ding').length, 1);
  assert.ok(kez().csik[0] < 0.1);
});

test('Dobás: akit eltalál, annál marad; aki eldobta, megtartja a csíkját; mellé dobva a takarón hever, és bárki fölveheti', () => {
  const { r, w, fut, allj, add, kez } = game(3);
  allj(0, -3, 0, Math.PI / 2); allj(1, 2, 0.6); allj(2, 0, -4);
  add(0); r.szemely[0].csik = 0.4;
  w.press(0, 'grab', 1);
  let ki = -9;
  fut(0.7, () => { if (ki === -9 && r.cukor[0].h >= 0) ki = r.cukor[0].h; });
  assert.equal(ki, 1, 'enyhén mellé célozva is odatalál');
  assert.ok(Math.abs(kez().csik[0] - 0.4) < 0.01);
  allj(1, 5, 3, 0); allj(0, 5, -3); r.szemely[1].kezben = 0;
  w.actors[1].angle = -Math.PI / 2;
  w.press(1, 'grab', 2);
  fut(1.5);
  assert.equal(r.cukor[0].h, -1);
  assert.ok(r.cukor[0].y < 0.2 && r.cukor[0].x < 1, 'elöl hever: ' + r.cukor[0].x);
  allj(2, r.cukor[0].x, r.cukor[0].z);
  fut(0.1);
  assert.equal(r.cukor[0].h, 2);
});

test('Az utolsó pillanatban hozzávágva a kéz a másikra csap: ő veszít, a dobó megússza', () => {
  const { r, w, fut, allj, add, kez } = game(2);
  allj(0, -3, 0, Math.PI / 2); allj(1, 2, 0);
  add(0); r.szemely[1].csik = 0.8;
  r.tamad(r.kezek[0], 'csap');
  fut(IDO.emel - 0.4);
  w.press(0, 'grab', 1);
  const e = fut(1);
  assert.deepEqual(talalat(e), [1]);
  assert.deepEqual(r.lives.slice(0, 2), [5, 4]);
  assert.equal(kez().csik[1], 0, 'a csíkja is odavan');
  assert.notEqual(r.cukor[0].h, 1, 'a cukorka kipattan');
  assert.ok(e.some((v) => v.type === 'safe' && v.slot === 0), 'a dobó külön jelzést kap');
});

test('Tenyér: egy másodpercnél tovább jelez, a végén már nem követ; aki elengedi a cukorkát és elszalad, vagy időben kiugrik alóla, megússza', () => {
  assert.ok(IDO.emel + IDO.zar >= 1.2);
  for (const fut2 of [false, true]) {
    const { r, w, fut, allj, add } = game(2);
    allj(0, 0, 0); allj(1, 6, 3); add(0);
    r.tamad(r.kezek[0], 'csap');
    const elso = fut(IDO.emel + IDO.zar - 0.05, (t) => { if (fut2 && t > 0.6) w.setMove(0, -1, 0); });
    assert.equal(talalat(elso).length, 0, 'előbb nem bánt');
    fut(0.2);
    assert.equal(r.lives[0], fut2 ? 5 : 4);
  }
  // A cukorkás nagyjából ennyivel lassabb: egyenes futással épp csak kiér, az irányváltót elkapja.
  assert.ok(TENYER.x < 2 && TENYER.z < 2.6);
});

test('Csel: ugyanúgy emel, mint ütés előtt, de nem csap le, és utána hamar jön az igazi', () => {
  const { r, fut, allj, add, kez } = game(2);
  allj(0, 0, 0); allj(1, 6, 3); add(0);
  r.tamad(r.kezek[0], 'csel');
  const y: number[] = [];
  const e = fut(IDO.csel + 0.05, () => y.push(kez().kezek[0].y));
  assert.equal(talalat(e).length, 0);
  assert.ok(Math.max(...y) > 5.5);
  assert.equal(r.kezek[0].m, 'les');
});

test('Felkapás: fölemeli, akinél a cukorka van; ő kormányozza, hová hajítsa; akire ráesik, az veszít, különben ő', () => {
  for (const eltalal of [true, false]) {
    const { r, w, fut, allj, add, kez } = game(3);
    allj(0, 0, 0); allj(1, 5, 0); allj(2, -6, 3); add(0);
    r.tamad(r.kezek[0], 'marok');
    fut(IDO.nyul + IDO.fog + 0.05, () => { allj(0, 0, 0); });
    assert.equal(r.szemely[0].fogva?.mi, 'marok');
    assert.equal(r.cukor[0].h, -1);
    assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5], 'a fogás még nem fáj');
    let magas = 0;
    // A bot nélküli játékos a karjával viszi a célkeresztet.
    fut(IDO.tart + 0.2, () => {
      const h = kez().kezek[0], cel = eltalal ? { x: 5, z: 0 } : { x: 0, z: -3 };
      w.setMove(0, Math.max(-1, Math.min(1, (cel.x - h.tx) * 2)), Math.max(-1, Math.min(1, (cel.z - h.tz) * 2)));
      allj(1, 5, 0); allj(2, -6, 3); magas = Math.max(magas, w.actors[0].y);
    });
    w.setMove(0, 0, 0);
    fut(IDO.repul + 0.4, () => { if (!eltalal || r.lives[1] === 5) allj(1, 5, 0); });
    assert.ok(magas > 2);
    assert.deepEqual(r.lives.slice(0, 3), eltalal ? [5, 4, 5] : [4, 5, 5]);
    assert.equal(r.szemely[0].fogva, null);
  }
});

test('Felkapás: a célkereszt alól futva ki lehet érni a repülés alatt', () => {
  const { r, w, fut, allj } = game(3);
  allj(0, 0, 0); allj(1, 5, 0); allj(2, -6, 3);
  r.szemely[0].fogva = { mi: 'repul', t: 0, n: 0, x: 0, y: 3, z: -2, tx: 5, tz: 0, eles: true } as never;
  fut(IDO.repul + 0.1, (t) => { if (t > 0.35) w.setMove(1, -1, 0); });
  assert.ok(5 - w.actors[1].x > HUPPAN_R);
  assert.equal(r.lives[1], 5);
});

test('Földön hagyott cukorka: a kéz fölcsippenti, és ahhoz vágja, akinél a legrégebben volt', () => {
  const { r, w, allj } = game(3);
  allj(0, -5, 3); allj(1, 5, 3); allj(2, 0, -3.6);
  r.szemely[0].gyava = 1; r.szemely[1].gyava = 20; r.szemely[2].gyava = 2;
  Object.assign(r.cukor[0], { h: -1, x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, volt: -1 });
  const latott = new Set<string>();
  for (let k = 0; k < 60 * 6 && r.cukor[0].h < 0; k++) { r.kovetkezo = Infinity; r.kezek[0].var = 99; w.step(dt); latott.add(r.kezek[0].m); }
  assert.ok(latott.has('csip') && latott.has('pocok'));
  assert.equal(r.cukor[0].h, 1);
});

test('Párna: aki nem tart cukorkát, párnát dob, és az kiüti másnál a cukorkát, de életet nem visz', () => {
  const { r, w, fut, allj, add } = game(2);
  allj(0, 2, 0); allj(1, -2, 0, Math.PI / 2); add(0); r.szemely[1].parna = 0;
  w.press(1, 'grab', 1);
  assert.equal(r.parna.length, 1);
  w.press(1, 'grab', 2);
  assert.equal(r.parna.length, 1, 'előbb töltődik');
  const e = fut(0.5);
  assert.equal(r.cukor[0].h === 0, false);
  assert.ok(e.some((v) => v.type === 'hit' && v.slot === 0 && v.by === 1));
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
});

test('Fejre ugrás: kiesik a cukorka', () => {
  const { r, w, fut, allj, add } = game(2);
  allj(0, 0, 0); add(0);
  w.actors[1].place(0.3, 3, 0); w.actors[1].grounded = false;
  fut(0.5);
  assert.notEqual(r.cukor[0].h, 0);
  assert.deepEqual(r.lives.slice(0, 2), [5, 5]);
});

test('Injekció: másfél másodpercig céloz arra, aki kerüli a cukorkát, a végén megáll; aki arrébb lép, megússza, akit eltalál, az felfújódik', () => {
  for (const mozog of [false, true]) {
    const { r, w, fut, allj } = game(3);
    allj(0, 0, 0); allj(1, 5, 2); allj(2, -5, 2);
    r.szemely[0].gyava = 30; r.szemely[1].gyava = r.szemely[2].gyava = 0;
    r.dob('tu');
    assert.ok(r.tu[0].k >= 1.5 && r.tu[0].cel === 0);
    fut(JELZES.tu - JELZES.tuZar);
    if (mozog) w.setMove(0, 1, 0);
    const e = fut(JELZES.tuZar + 0.05);
    assert.equal(r.lives[0], mozog ? 5 : 4);
    if (mozog) continue;
    assert.ok(e.some((v) => v.cue === 'puki'));
    assert.equal(r.szemely[0].fogva?.mi, 'lufi');
    let y = 0;
    fut(2.6, () => { y = Math.max(y, w.actors[0].y); });
    assert.ok(y > 2 && r.szemely[0].fogva === null && w.actors[0].grounded, 'fölszáll, majd visszaér');
  }
});

test('Bomba: esés és zsinór együtt három másodperc; a DOBÁS a másikhoz vágja; a robbanás egy életet visz', () => {
  const { r, w, fut, allj } = game(3);
  r.dob('bomba');
  assert.ok(r.bomba[0].k >= 3);
  allj(0, -3, 0, Math.PI / 2); allj(1, 2, 0); allj(2, -3, -4); allj(2, -7, 3);
  r.bomba = [bomba(-2, 0, 1.3)];
  w.press(0, 'grab', 1);
  const e = fut(1.6);
  assert.equal(r.parna.length, 0, 'bomba mellett nem párnát dob');
  assert.deepEqual(talalat(e), [1]);
  assert.deepEqual(r.lives.slice(0, 3), [5, 4, 5]);
  assert.ok(ZSINOR > 2);
});

test('Bomba a tenyér alatt: a Páciens megégeti magát, és egy ideig nem bánt senkit', () => {
  const { r, fut, allj, add } = game(2);
  allj(0, 0, 0); allj(1, 7, 3); add(0);
  r.tamad(r.kezek[0], 'csap');
  const e = fut(IDO.emel + IDO.zar + 0.1, (t) => { r.bomba = t < IDO.emel + IDO.zar - 0.02 ? [bomba(0.6, 0, 2)] : r.bomba; });
  assert.equal(r.kezek[0].m, 'faj');
  assert.ok(e.some((v) => v.cue === 'pukk'));
  assert.equal(r.lives[0], 4, 'egy hiba, egy élet');
});

test('Bárdok: előbb leereszkednek, elölről pásztáznak; köztük át lehet jutni, hátul biztonság van, akit elér, azt magával viszi', () => {
  const { r, w, fut, allj } = game(3);
  allj(0, 0, -3.8); allj(1, 6, -3.8); allj(2, 3.9, 0.6);
  r.dob('bard');
  const elo = fut(JELZES.bard - 0.05);
  assert.equal(talalat(elo).length, 0);
  let kozel = 9;
  const e = fut(BARD.ido, () => { if (r.bard !== null) kozel = Math.min(kozel, bardZ(Math.max(0, r.bard))); if (r.lives[2] === 5) allj(2, 3.9, 0.6); });
  assert.ok(kozel < 0.5);
  assert.deepEqual(talalat(e), [2]);
  fut(1.5);
  const a = w.actors[2];
  assert.ok(Math.abs(a.x) < FEL_X && Math.abs(a.z) < FEL_Z && a.grounded, 'a takaróra teszi le');
  assert.equal(r.bard, null);
  // Mindkét él egyszerre nem zárja el az egész ágyat: mindig marad egy testnél szélesebb rés.
  for (let k = 0; k < BARD.ido; k += 0.05) { for (const arany of [1, 0.72]) { const x = [0, 1].map((n) => bardHely(n, k, 0, arany).x); assert.ok(x[1] - x[0] > 2 * BARD.fel + 1.7, String(k)); } }
});

test('Söprés: a korláttól a leszakadt oldal felé visz; aki átugorja, megússza', () => {
  const { r, w, fut, allj } = harmadik(3, 3);
  allj(0, -2, 1); allj(1, -2, 3); allj(2, -7.2, -4);
  r.tamad(r.kezek[0], 'sopor');
  const elo = fut(IDO.soprok - 0.03, () => { allj(2, -7.2, -4); w.actors[2].y = 6; });
  assert.equal(talalat(elo).length, 0);
  let ugrott = false;
  const e = fut(1.2, () => { const h = r.kezek[0]; w.actors[2].place(-7, 6, -4); if (!ugrott && h.m === 'sopor' && w.actors[1].x - h.x < 3.9) { ugrott = true; w.press(1, 'jump', 1); } });
  assert.deepEqual(talalat(e), [0]);
  assert.deepEqual(r.lives.slice(0, 2), [2, 3]);
});

test('Taps: a sáv előre látszik; aki kilép belőle, megússza, aki benne marad, papírrá lapul', () => {
  const { r, w, fut, allj } = harmadik(3, 3);
  allj(0, -3, 0); allj(1, -5, 0); allj(2, -7, 4);
  const c = r.cukor[0]; Object.assign(c, { h: 0 }); r.szemely[0].kezben = 9;
  r.tamad(r.kezek[0], 'taps');
  assert.deepEqual(r.kezek.map((h) => h.m), ['tapsk', 'tapsk']);
  const e = fut(IDO.tapsk + IDO.taps + 0.1, (t) => { r.szemely[0].csik = 0; allj(0, -3, 0); if (t > IDO.tapsk - 0.7) w.setMove(1, 0, 1); });
  assert.deepEqual(talalat(e), [0]);
  assert.ok(w.actors[1].z > TAPS_Z && r.lives[1] === 3);
});

test('Leesés a lecsúszott oldalon: egy élet, aztán az ágytálból védetten repül vissza', () => {
  const { r, w, fut, allj } = harmadik(2, 3);
  allj(0, -4, 0); allj(1, HASAD + 0.9, 0); w.actors[1].grounded = false;
  const e = fut(0.6);
  assert.equal(e.filter((v) => v.type === 'fell').length, 1);
  assert.equal(r.lives[1], 2);
  fut(3);
  const a = w.actors[1];
  assert.ok(a.grounded && a.x < HASAD && a.x > -FEL_X && r.lives[1] === 2);
});

test('Hajrá: gyógyulás nincs, a tele csík rengést küld; aki ugrik, megússza', () => {
  const { r, w, fut, allj, add } = harmadik(3, 3);
  r.szakasz = 4; r.t = 60;
  allj(0, -3, 0); allj(1, -7, 0); allj(2, 1, 0);
  add(0); r.szemely[0].csik = 0.99; r.cukor.length = 1; for (const h of r.kezek) h.m = 'faj';
  let ugrott = false, elso = 0;
  const e = fut(2, (t) => { for (const h of r.kezek) h.k = 0; const g = r.renges; if (g && g.r > 0 && !elso) elso = t; if (!ugrott && g && g.r > 2.4) { ugrott = true; w.press(1, 'jump', 1); } });
  assert.ok(elso > 0.6, 'van idő felkészülni: ' + elso);
  assert.deepEqual(talalat(e), [2]);
  assert.deepEqual(r.lives.slice(0, 3), [3, 3, 2]);
  assert.equal((w.extra() as DontoState).rush, true);
});

test('Szakaszok: gyűrődik a takaró, jön a második kéz, lecsúszik az ágy egyik fele, majd a közepe is, és mind előre látszik', () => {
  const { r, w, kez } = game(4, { bot: true, elet: 9 });
  const latott: number[] = [], jelzes = new Map<number, number>();
  let ol = 0, cukor = 0;
  for (let k = 0; k < 60 * 55; k++) {
    w.step(dt); r.lives.fill(9, 0, 4);
    const s = kez();
    if (!latott.includes(s.szakasz)) latott.push(s.szakasz);
    if (s.valt && !jelzes.has(s.szakasz)) jelzes.set(s.szakasz, s.valt);
    if (s.szakasz === 2 && s.ol) ol += dt;
    cukor = Math.max(cukor, s.cukor.length);
    assert.equal(s.kezek.length, s.szakasz < 3 ? 1 : 2);
  }
  assert.deepEqual(latott, [1, 2, 3, 4]);
  for (const k of [1, 2, 3]) assert.ok(jelzes.get(k)! > 2.9);
  assert.ok(ol > 2.7, 'látszik, melyik fele megy');
  assert.equal(cukor, 1);
  const [bal, jobb] = szelek(4, kez().ol);
  assert.equal(jobb - bal, FEL_X - HASAD);
});

test('Kieső: injekciót vagy bombát küldhet be, de csak várakozás után', () => {
  const { r, w, fut } = game(3);
  r.lives[2] = 0;
  fut(3);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['INJEKCIÓT', 'BOMBÁT']);
  w.act(2, 'right');
  assert.equal(r.bomba.length, 1);
  w.act(2, 'left');
  assert.equal(r.tu.length, 0, 'még tölt');
  fut(6.5);
  w.act(2, 'left');
  assert.equal(r.tu.length, 1);
  assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['UGRÁS', 'DOBÁS']);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, fut, allj } = game(2, { elet: 1 });
  allj(0, -0.8, 0); allj(1, 0.8, 0);
  r.bomba = [bomba(0, 0, 0.05)];
  fut(0.2);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  r.bomba = []; r.szemely[0].ved = r.szemely[1].ved = 0;
  allj(0, 0, 0); allj(1, 6, 3); r.bomba = [bomba(0, 0, 0.05)];
  fut(0.2);
  assert.deepEqual(r.win, [1]);
});

test('Bemelegítés: előbb a cukorka, aztán a kéz, majd egyenként a három csapda, életvesztés nélkül, utána indul az óra', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'kez'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as Kez, latott = new Map<string, Set<string>>();
    let k = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      w.step(dt);
      const s = w.extra() as DontoState, q = s.kez!, van = { kez: q.kezek.some((h) => ['emel', 'csap', 'lent'].includes(h.m)), bard: q.bard !== null, tu: q.tu.length > 0, bomba: q.bomba.length > 0 };
      if (!s.bemutato) break;
      assert.ok(Object.values(van).filter(Boolean).length <= 1, 'egyszerre csak egyféle veszély van');
      if (s.bemutato.n === s.bemutato.db) assert.ok(!Object.values(van).some(Boolean), 'a 3-2-1 alatt nyugalom van');
      for (const [id, v] of Object.entries(van)) if (v) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
      assert.ok(s.bemutato.mit.length <= 56, s.bemutato.mit);
      assert.equal(q.szakasz, 1); assert.equal(s.t, 0); assert.deepEqual(s.lives, Array(6).fill(3));
    }
    assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['kez', 'LECSAP A KÉZ'], ['bard', 'BÁRDOK'], ['tu', 'INJEKCIÓ'], ['bomba', 'BOMBA']]);
    assert.ok(k / 60 > 28 && k / 60 < 36, `${k / 60} mp`);
  }
});

test('Próba: a bemelegítés után csak a nyugodt első szakasz jön, senki sem veszít életet', () => {
  const w = new World(3);
  w.finalId = 'kez'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); assert.equal((w.extra() as DontoState).kez!.szakasz, 1); }
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 60);
});

test('Egyszerre legfeljebb két veszély van a takarón, az első szakaszban csak egy', () => {
  for (const seed of [1, 2, 3]) {
    const { w, kez } = game(6, { bot: true, elet: 6, seed });
    for (let k = 0; k < 60 * 150 && !w.done; k++) {
      w.step(dt);
      const q = kez(), kezek = q.kezek.filter((h) => ['emel', 'csel', 'csap', 'nyul', 'fog', 'tart', 'hajit', 'soprok', 'sopor', 'tapsk', 'taps'].includes(h.m)), taps = kezek.some((h) => h.m === 'tapsk' || h.m === 'taps');
      const db = (taps ? 1 : kezek.length) + q.bomba.length + q.tu.filter((t) => t.k > 0).length + (q.bard === null ? 0 : 1) + (q.renges && q.renges.r > 0 ? 1 : 0);
      assert.ok(db <= (q.szakasz === 1 ? 1 : 2), `${q.szakasz}. szakasz: ${db}`);
    }
  }
});

test('Egy találat egy életet visz; a hajrában három élet fölött többet, de háromról mindig csak egy megy el', () => {
  for (const [hajra, elet, marad] of [[false, 8, 7], [true, 8, 5], [true, 5, 3], [true, 4, 2], [true, 3, 2], [true, 1, 0]] as const) {
    const { r, fut, allj } = game(3, { elet });
    r.szakasz = hajra ? 4 : 3; r.ol = 1; r.t = hajra ? 45 : 32; (r as unknown as { hajraTol: number }).hajraTol = hajra ? 0 : 99; (r as unknown as { csuklas: number }).csuklas = 99; r.lives[1] = r.lives[2] = 5; r.epit();
    allj(0, -4, 0); allj(1, -7, 4); allj(2, -7, -4);
    r.bomba = [bomba(-3.6, 0, 0.05)];
    fut(0.1);
    assert.equal(r.lives[0], marad);
  }
});

test('A hajrában a Páciens magától is csuklik, előre jelezve, és aki időben ugrik, megússza', () => {
  const { w, r, fut, allj } = game(3, { elet: 5 });
  r.szakasz = 4; r.ol = 1; r.t = 45; r.epit();
  allj(0, -4, 0); allj(1, -7, 4); allj(2, -7, -4);
  let jelzes = 0, vart = 0, ugrott = false;
  for (let k = 0; k < 60 * 14 && vart < 60; k++) {
    allj(0, -4, 0);
    const g = (w.extra() as DontoState).kez!.renges;
    if (g && g.r < 0) jelzes++;
    if (g && !ugrott && Math.hypot(w.actors[1].x - g.x, w.actors[1].z - g.z) - g.r < 1.2) { w.press(1, 'jump', k); ugrott = true; }
    fut(dt);
    if (r.lives[0] < 5) vart++;
  }
  assert.ok(jelzes * dt > 0.8, `${jelzes * dt} mp előjelzés`);
  assert.ok(ugrott && r.lives[1] === 5, 'aki ugrott, megúszta');
  assert.ok(r.lives[0] < 5);
});

test('Hibátlan reakcióval, egymás bántása nélkül a veszélyek nagy része kikerülhető, a hajrá is', () => {
  const elvitt = [0, 0];
  let fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Kez(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let i = 0; i < n; i++) w.resetSlot(i);
    const ossz = () => Object.values(rules.elvitt).reduce((a, b) => a + b, 0);
    for (let k = 0; k < 60 * 47; k++) w.step(dt);
    const elso = ossz();
    for (let k = 0; k < 60 * 25; k++) w.step(dt);
    elvitt[0] += elso; elvitt[1] += ossz() - elso;
    fej += n;
  }
  console.log('hibátlan bot, fejenként:', (elvitt[0] / fej).toFixed(2), 'és', (elvitt[1] / fej).toFixed(2));
  assert.ok(elvitt[0] / fej < 1.6, 'az első 47 mp-ben fejenként ' + (elvitt[0] / fej).toFixed(2) + ' élet');
  assert.ok(elvitt[1] / fej < 2.2, 'a hajrá 25 mp-ében fejenként ' + (elvitt[1] / fej).toFixed(2) + ' élet');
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
  assert.ok(ossz / db > 40 && ossz / db < 120, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, és a kirajzolt számok végesek', () => {
  const { w } = game(6, { bot: true, elet: 12 });
  let max = 0;
  for (let k = 0; k < 60 * 90; k++) {
    w.step(dt);
    if (k % 20) continue;
    const s = JSON.stringify(w.extra());
    max = Math.max(max, s.length);
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
  }
  assert.ok(max < 1400, String(max));
});
