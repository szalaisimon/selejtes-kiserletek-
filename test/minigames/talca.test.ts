import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { Talca, type Csapda } from '../../src/minigames/donto/talca/rules.ts';
import { felszin, FEL_X, FEL_Z, JELZES, RAGACS_R, RAZKODIK, type Folt, type Lap } from '../../src/minigames/donto/talca/state.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const dt = 1 / 60;
/** A szabály belseje: a tesztek egyenként teszik fel a csapdákat, a gép ilyenkor nem ad újat. */
interface Belso {
  t: number; kovetkezo: number; tasak: number; szakasz: number; sav: number; lives: number[]; win: number[];
  lapok: (Lap & { v: number })[]; szemely: { ved: number; csont: number; bosszu: number }[];
  golyok: { id: number; x: number; y: number; z: number; vx: number; vz: number; k: number; kor: number; ol: number; by: number }[];
  bombak: { id: number; x: number; y: number; z: number; k: number; vx: number; vy: number; vz: number; volt: number }[];
  rugok: Folt[]; ragacs: Folt[]; infuzio: { x: number; y: number; z: number; vx: number; vy: number; t: number } | null;
  dob: (c: Csapda) => void; press: Talca['press']; controls: Talca['controls']; state: Talca['state'];
}
function game(n: number, { bot = false, elet = 5, seed = 4 } = {}) {
  const w = new World(seed);
  w.finalId = 'talca';
  w.lives.fill(elet);
  w.seats.forEach((s, i) => { s.out = i >= n; w.setBot(i, bot); });
  w.setMode('donto');
  // A bemelegítést külön teszt nézi, itt minden a rajt után kezdődik.
  (w.rules as Talca).bemutato.atugor();
  const r = w.rules as unknown as Belso;
  if (!bot) { r.kovetkezo = Infinity; r.tasak = 99; }
  const fut = (mp: number, kozben?: (t: number) => void): WorldEvent[] => Array.from({ length: Math.round(mp * 60) }, (_, k) => { kozben?.(k * dt); return w.step(dt); }).flat();
  const allj = (i: number, x: number, z: number) => w.actors[i].place(x, 0, z);
  /** A tálca vízszintes marad, hogy csak a vizsgált csapda számítson. */
  const egyenes = (mp: number, kozben?: (t: number) => void) => fut(mp, (t) => { for (const l of r.lapok) { l.s = 0; l.v = 0; } kozben?.(t); });
  return { w, r, fut, egyenes, allj, talca: () => (w.extra() as DontoState).talca! };
}
const golyo = (z: number, k = JELZES.golyo) => ({ id: 900, ol: -1, by: -1, k, kor: 0, x: -FEL_X - 1.7, y: 1.5, z, vx: 7, vz: 0 });
const bomba = (x: number, z: number, k: number) => ({ id: 901, x, y: 0, z, k, vx: 0, vy: 0, vz: 0, volt: 0 });

test('Tálca: arra dől, ahol többen állnak, a széle jobban számít, és aki ugrik, az nem nyom', () => {
  const { r, w, fut, allj } = game(3);
  const tart = (hely: [number, number][]) => { for (const l of r.lapok) { l.s = 0; l.v = 0; } fut(1.2, () => hely.forEach(([x, z], i) => allj(i, x, z))); return r.lapok[0].s; };
  const ketto = tart([[-6, 0], [-6, 2], [6, 0]]);
  assert.ok(ketto < -0.02, 'két ember lefelé nyomja a bal oldalt');
  assert.ok(felszin(r.lapok, -8) < felszin(r.lapok, 8));
  assert.ok(tart([[7.5, 0], [0, 2], [-2, 0]]) > 0.02, 'a szélén álló többet nyom, mint a középen lévők');
  for (const l of r.lapok) { l.s = 0; l.v = 0; }
  fut(1.2, () => { allj(0, -6, 0); allj(1, 6, 0); allj(2, 6, 2); for (const i of [1, 2]) { w.actors[i].y = 1; w.actors[i].grounded = false; } });
  assert.ok(r.lapok[0].s < -0.02, 'a levegőben lévő kettő nem nyom');
});

test('Tálca: a lejtőn le kell csúszni, de futva mindig fel lehet jutni', () => {
  for (const szakasz of [1, 2, 3, 4]) {
    const { r, w, fut, allj } = game(2), max = [0.13, 0.24, 0.3, 0.32][szakasz - 1];
    r.t = 5; r.szakasz = szakasz;
    const x = 1;
    allj(1, -3, 0); allj(0, x, 0);
    fut(0.5, () => { r.t = 5; for (const l of r.lapok) { l.s = max * 1.25; l.v = 0; } });
    assert.ok(w.actors[0].x > x + 0.4, szakasz + '. szakasz: állva lefelé csúszik');
    const innen = w.actors[0].x;
    w.setMove(0, -1, 0);
    fut(0.8, () => { r.t = 5; for (const l of r.lapok) { l.s = max * 1.25; l.v = 0; } });
    assert.ok(w.actors[0].x < innen - 0.6, szakasz + '. szakasz: felfelé is lehet futni');
  }
});

test('Libikóka: a tálca végére érkező nagy ugrás a túlsó végén állót feldobja, élet nem jár érte', () => {
  const { r, w, egyenes, allj } = game(3);
  allj(0, -6.5, 0); allj(1, 6.5, 0); allj(2, 0, 2);
  egyenes(0.1);
  w.press(0, 'jump', 1);
  let csucs = [0, 0, 0];
  egyenes(1.2, () => { csucs = csucs.map((y, i) => Math.max(y, w.actors[i].y)); });
  assert.ok(csucs[1] > 1.2, 'a szemközti felrepül: ' + csucs[1]);
  assert.equal(csucs[2], 0, 'aki középen áll, a földön marad');
  assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
});

test('Golyó: másfél másodperc előjel után jön; aki áll, egy életet veszít, aki ugrik vagy félreáll, megússza', () => {
  const { r, w, egyenes, allj } = game(4);
  allj(0, 0, 0); allj(1, 3, 0); allj(2, 0, 3.4); allj(3, 0, -3.8);
  r.golyok.push(golyo(0));
  const elso = egyenes(JELZES.golyo - 0.05);
  assert.ok(!elso.some((e) => e.type === 'hit') && r.golyok[0].k > 0, 'az előjel alatt senkit sem bánt');
  let ugrott = false;
  const e = egyenes(2.6, () => { const g = r.golyok[0]; if (g && !ugrott && w.actors[1].x - g.x < 2.9) { ugrott = true; w.press(1, 'jump', 1); } });
  assert.deepEqual(e.filter((v) => v.type === 'hit').map((v) => v.slot), [0]);
  assert.deepEqual(r.lives.slice(0, 4), [4, 5, 5, 5]);
  assert.equal(w.extra() && (w.extra() as DontoState).talca!.baj[0], 'lapos');
  assert.ok(w.actors[0].stun <= 0, 'a palacsinta magától feláll');
});

test('Golyó: lökéssel visszafordítható, a ragacsban lelassul', () => {
  const { r, w, egyenes, allj } = game(2);
  allj(0, 2, 0); allj(1, 0, 4);
  r.golyok.push({ ...golyo(0, 0), x: -2, y: 0 });
  let nyomott = false;
  w.setMove(0, -1, 0);
  egyenes(0.6, () => { if (!nyomott && w.actors[0].x - r.golyok[0].x < 3.2) { nyomott = true; w.press(0, 'dash', 1); } });
  assert.ok(r.golyok[0].vx < -5, 'visszafelé gurul');
  assert.equal(r.lives[0], 5);
  r.golyok = [{ ...golyo(-3, 0), x: -1, y: 0 }];
  r.ragacs = [{ id: 902, x: 1, z: -3, k: 0 }];
  let lassu = 9;
  egyenes(0.9, () => { if (Math.abs(r.golyok[0].x - 1) < 1) lassu = Math.min(lassu, r.golyok[0].vx); });
  assert.ok(lassu < 4, 'a ragacs fogja: ' + lassu);
});

test('Bomba: legalább két másodperc van elfutni; aki bent marad, egy életet veszít, és utána a sav sem visz többet', () => {
  const { r, w, egyenes, allj } = game(3);
  r.dob('bomba');
  assert.ok(r.bombak[0].k >= 2.9, 'esés és zsinór együtt');
  r.szakasz = 2; r.t = 20; r.bombak = [bomba(5.6, 0, 2)];
  (r as unknown as { epit: () => void }).epit();
  allj(0, 7, 0); allj(1, 5.6 - 0.8, 0.4); allj(2, -3, 0);
  // Az 1-es akkor indul, amikor a bomba földet ér, és kiér a körből.
  w.setMove(1, -1, 0);
  const e = egyenes(3.2, () => { r.t = 20; if (w.actors[1].x < 1.5) w.setMove(1, 0, 0); });
  assert.ok(e.some((v) => v.cue === 'pukk'));
  assert.ok(e.some((v) => v.type === 'fell' && v.slot === 0), 'a robbanás a savba repíti');
  assert.deepEqual(r.lives.slice(0, 3), [4, 5, 5], 'egy hiba, egy élet');
});

test('Bomba: elrúgható, a savban elalszik, a robbanás lefújja a ragacsot', () => {
  const { r, w, egyenes, allj } = game(2);
  allj(0, -3, 0); allj(1, 0, 4);
  r.bombak = [bomba(-1.6, 0, 1.8)];
  w.setMove(0, 1, 0);
  w.press(0, 'dash', 1);
  egyenes(0.15); w.setMove(0, 0, 0); egyenes(0.7);
  assert.ok(r.bombak[0].x > 1.5, 'elrepült: ' + r.bombak[0].x);
  r.bombak = [{ ...bomba(0, FEL_Z + 0.4, 5), vz: 2 }];
  const e = egyenes(1.6);
  assert.ok(!r.bombak.length && !e.some((v) => v.cue === 'pukk') && e.some((v) => v.cue === 'loccs'));
  r.ragacs = [{ id: 1, x: 4, z: 0, k: 0 }, { id: 2, x: -6, z: 0, k: 0 }]; r.bombak = [bomba(5, 0, 0.1)];
  allj(0, -3, 3);
  egyenes(0.3);
  assert.deepEqual(r.ragacs.map((f) => f.id), [2]);
});

test('Rugó: háromszor jelez, felrepít, a levegőben vissza lehet kormányozni, a bombát is feldobja', () => {
  const { r, w, egyenes, allj } = game(3);
  allj(0, 3, 0); allj(1, 3, 3.6); allj(2, -5, 0);
  r.rugok = [{ id: 1, x: 3, z: 0, k: JELZES.rugo }]; r.bombak = [bomba(3.6, 0.3, 1.95)];
  const elo = egyenes(JELZES.rugo - 0.03, () => { r.bombak[0].x = 3.6; r.bombak[0].z = 0.3; w.actors[0].x = 3; w.actors[0].z = 0; });
  assert.equal(elo.filter((e) => e.cue === 'csipp').length, 3);
  assert.equal(w.actors[0].y, 0);
  let csucs = 0, bombaCsucs = 0;
  egyenes(1.1, () => {
    csucs = Math.max(csucs, w.actors[0].y); bombaCsucs = Math.max(bombaCsucs, r.bombak[0]?.y ?? 0);
    w.setMove(0, Math.max(-1, Math.min(1, 3 - w.actors[0].x)), 0);
  });
  assert.ok(csucs > 3.5 && bombaCsucs > 1.5, csucs + ' ' + bombaCsucs);
  assert.ok(Math.abs(w.actors[0].x - 3) < 2.5 && w.actors[0].grounded, 'visszakormányzott');
  assert.equal(w.actors[1].y, 0);
  assert.deepEqual(r.lives.slice(0, 3), [5, 5, 5]);
});

test('Ragacs: lassít, de két másodperc alatt gyalog is ki lehet jönni; cserébe nem csúszik, és nehezebb ellökni', () => {
  const { r, w, fut, egyenes, allj } = game(2);
  allj(0, 0, 0); allj(1, 0, 4);
  r.ragacs = [{ id: 1, x: 0, z: 0, k: 0 }];
  w.setMove(0, 1, 0);
  let ki = 0;
  egyenes(2, (t) => { if (!ki && w.actors[0].x > RAGACS_R) ki = t; });
  assert.ok(ki > 0.35 && ki < 1.6, 'kijutott: ' + ki);
  w.setMove(0, 0, 0); allj(0, 0, 0);
  fut(1, () => { r.lapok[0].s = 0.13; r.lapok[0].v = 0; allj(1, -3, 4); });
  assert.ok(Math.abs(w.actors[0].x) < 0.05, 'a ragacsban nem csúszik');
  const lok = (ragacs: boolean) => {
    r.ragacs = ragacs ? [{ id: 1, x: 0, z: 0, k: 0 }] : []; allj(0, 0, 0); allj(1, -2.2, 0); w.setMove(1, 1, 0); egyenes(0.05);
    w.press(1, 'dash', 1); w.setMove(1, 0, 0); egyenes(0.8); return w.actors[0].x;
  };
  const benne = lok(true), kint = lok(false);
  assert.ok(kint > benne * 2, `${kint} > ${benne}`);
  assert.ok(kint < FEL_X - 2, 'középről egyetlen lökés nem visz le a tálca végén');
});

test('Savba lógó vég: aki ott marad, egy életet veszít, aki rögtön elindul fölfelé, megússza', () => {
  for (const mozog of [false, true]) {
    const { r, w, fut, allj } = game(2);
    r.szakasz = 2; r.t = 25; r.sav = -1.72;
    (r as unknown as { epit: () => void }).epit();
    allj(0, 7.35, 0); allj(1, 0, 2);
    // A vége egyenletesen süllyed: a merülés előtt legalább fél másodpercig látszik, hogy baj lesz.
    let jelez = 0, bent = 0;
    fut(1.3, (t) => {
      r.t = 25; r.lapok[0].s = Math.min(0.26, 0.12 + t * 0.14); r.lapok[0].v = 0;
      const y = felszin(r.lapok, 7.35);
      if (!jelez && y < r.sav + 0.6) { jelez = t; if (mozog) w.setMove(0, -1, 0); }
      if (!bent && y < r.sav) bent = t;
      if (!mozog && !bent) allj(0, 7.35, 0);
    });
    assert.ok(bent - jelez > 0.4);
    assert.equal(r.lives[0], mozog ? 5 : 4);
  }
});

test('Leesés: egy élet, csontváz, majd felülről, védetten tér vissza a tálcára', () => {
  const { r, w, egyenes, allj, talca } = game(2);
  allj(0, 0, FEL_Z + 0.9); w.actors[0].grounded = false; allj(1, -2, 0);
  const e = egyenes(0.9);
  assert.equal(e.filter((v) => v.type === 'fell').length, 1);
  assert.equal(r.lives[0], 4);
  assert.equal(talca().baj[0], 'csont');
  egyenes(2.2);
  const a = w.actors[0];
  assert.ok(a.grounded && Math.abs(a.x) < FEL_X && Math.abs(a.z) < FEL_Z);
  assert.ok(r.szemely[0].ved > 0 || r.lives[0] === 4);
});

test('Szakaszok: letörik a perem, kettétörik a tálca, végül leszakad az egyik fél, és mind előre látszik', () => {
  const { r, fut, talca } = game(2, { elet: 9 });
  r.lives.fill(9, 0, 2);
  const latott = new Map<number, number>(), jelzes = new Map<number, number>();
  let vesz = 0, leesett = -1;
  for (let k = 0; k < 60 * 70; k++) {
    fut(dt);
    const s = talca();
    if (s.valt && !jelzes.has(s.szakasz)) jelzes.set(s.szakasz, s.valt);
    if (s.vesz >= 0) { vesz += dt; leesett = s.vesz; }
    if (!latott.has(s.szakasz)) latott.set(s.szakasz, s.lapok.length);
    r.lives.fill(9, 0, 2);
  }
  assert.deepEqual([...latott], [[1, 1], [2, 1], [3, 2], [4, 1]]);
  for (const k of [1, 2, 3]) assert.ok(jelzes.get(k)! > 2.9, k + '. szakasz vége');
  assert.ok(vesz > RAZKODIK - 0.1);
  assert.equal(Math.sign(talca().lapok[0].kozep), leesett ? -1 : 1, 'a rázkódó fél esik le');
});

test('Tasak: a mélyebb oldalra gurul, és egyetlen életet ad annak, aki felveszi', () => {
  const { r, w, fut, allj } = game(3);
  allj(0, 5, 0); allj(1, -6, 3); allj(2, -6, -3);
  r.infuzio = { x: 0, y: 0, z: 0, vx: 0, vy: 0, t: 0 };
  const e = fut(2.5, () => { r.lapok[0].s = 0.12; r.lapok[0].v = 0; allj(0, 5, 0); allj(1, -6, 3); allj(2, -6, -3); });
  assert.equal(r.infuzio, null);
  assert.deepEqual(r.lives.slice(0, 3), [6, 5, 5]);
  assert.equal(e.filter((v) => v.cue === 'ding').length, 1);
  assert.equal(w.actors[0].grounded, true);
});

test('Kieső: golyót guríthat be a választott oldalról, de csak várakozás után', () => {
  const { r, w, fut } = game(3);
  r.lives[2] = 0;
  fut(3);
  assert.deepEqual(w.controls(2).buttons.map((b) => b.label), ['BALRÓL', 'JOBBRÓL']);
  w.act(2, 'right');
  assert.equal(r.golyok.length, 1);
  assert.deepEqual([r.golyok[0].ol, r.golyok[0].by], [1, 2]);
  w.act(2, 'left');
  assert.equal(r.golyok.length, 1, 'még tölt');
  fut(6);
  w.act(2, 'left');
  assert.ok(r.golyok.some((g) => g.ol === -1));
  assert.deepEqual(w.controls(0).buttons.map((b) => b.label), ['UGRÁS', 'LÖKÉS']);
});

test('Egyszerre ért utolsó találat: mindkettő kap még egy esélyt, a győztes mindig egyedül marad', () => {
  const { r, egyenes, allj } = game(2, { elet: 1 });
  allj(0, -0.8, 0); allj(1, 0.8, 0);
  r.bombak = [bomba(0, 0, 0.05)];
  egyenes(0.2);
  assert.deepEqual(r.lives.slice(0, 2), [1, 1]);
  assert.deepEqual(r.win, []);
  r.bombak = []; r.lives[0] = 1; r.szemely[0].ved = r.szemely[1].ved = 0;
  allj(0, 0, 0); allj(1, 5, 3); r.bombak = [bomba(0, 0, 0.05)];
  egyenes(0.2);
  assert.deepEqual(r.win, [1]);
});

test('Bemelegítés: egyszerre egy csapda, mindegyik sorra kerül, senki sem veszít életet, aztán indul az óra', () => {
  for (const proba of [false, true]) {
    const w = new World(3);
    w.finalId = 'talca'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 6; });
    w.setMode('donto', proba);
    const r = w.rules as Talca, latott = new Map<string, Set<string>>();
    let k = 0;
    for (; r.bemutato.fut && k < 60 * 60; k++) {
      w.step(dt);
      const s = w.extra() as DontoState, t = s.talca!;
      if (!s.bemutato) break;
      assert.ok(Number(!!t.golyok.length) + Number(!!t.bombak.length) + Number(!!t.rugok.length) + Number(!!t.ragacs.length) <= 1, 'egyszerre csak egyféle csapda van a tálcán');
      for (const [id, l] of Object.entries({ golyo: t.golyok, bomba: t.bombak, rugo: t.rugok, ragacs: t.ragacs })) if (l.length) latott.set(id, (latott.get(id) ?? new Set()).add(s.bemutato.cim));
      assert.equal(t.szakasz, 1);
      assert.equal(s.t, 0);
    }
    assert.deepEqual([...latott].map(([id, c]) => [id, ...c]), [['golyo', 'GURULÓ GOLYÓ'], ['bomba', 'BOMBA'], ['rugo', 'RUGÓ'], ['ragacs', 'RAGACS']]);
    assert.ok(k / 60 > 28 && k / 60 < 36, `${k / 60} mp`);
    assert.deepEqual((w.extra() as DontoState).lives, Array(6).fill(3));
  }
});

test('Próba: senki sem veszít életet, a tálca ép marad, és a végén újraindul', () => {
  const w = new World(3);
  w.finalId = 'talca'; w.lives.fill(3); w.seats.forEach((s, i) => { s.out = i >= 4; });
  w.setMode('donto', true);
  let k = 0;
  for (; !w.done && k < 60 * 90; k++) { w.step(dt); assert.equal((w.extra() as DontoState).talca!.szakasz, 1); }
  assert.deepEqual((w.extra() as DontoState).lives.slice(0, 4), [3, 3, 3, 3]);
  assert.ok(k / 60 < 60);
});

test('Hibátlan reakcióval, lökdösődés nélkül a csapdák nagy része kikerülhető, a hajrá is', () => {
  const elvitt = [0, 0];
  let fej = 0;
  for (let seed = 0; seed < 4; seed++) for (const n of [2, 4, 6]) {
    const { w } = game(n, { bot: true, elet: 12, seed: seed * 7919 + 3 });
    const { arena } = w.rules as unknown as { arena: Arena }, rules = new Talca(arena, ASZ, false);
    rules.bemutato.atugor();
    w.rules = rules;
    for (let i = 0; i < n; i++) w.resetSlot(i);
    const ossz = () => Object.values(rules.elvitt).reduce((a, b) => a + b, 0);
    for (let k = 0; k < 60 * 50; k++) w.step(dt);
    const felido = ossz();
    for (let k = 0; k < 60 * 25; k++) w.step(dt);
    elvitt[0] += felido; elvitt[1] += ossz() - felido;
    fej += n;
  }
  assert.ok(elvitt[0] / fej < 1.3, 'az első 50 mp-ben fejenként ' + (elvitt[0] / fej).toFixed(2) + ' élet');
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
  assert.ok(ossz / db > 45 && ossz / db < 120, 'átlag ' + ossz / db);
});

test('Az állapot kicsi marad, és a kirajzolt számok végesek', () => {
  const { w } = game(6, { bot: true, elet: 9 });
  for (let k = 0; k < 60 * 80; k++) {
    w.step(dt);
    if (k % 20) continue;
    const s = JSON.stringify(w.extra());
    assert.ok(s.length < 1600 && !s.includes('null,null'), String(s.length));
    for (const a of w.actors) assert.ok([a.x, a.y, a.z, a.vx, a.vy, a.vz].every(Number.isFinite));
  }
});
