import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { felfedes, IDO, MENETEK, type PukiState } from '../../src/minigames/puki/state.ts';
import { World } from '../../src/server/world.ts';
import { sorsol } from '../../src/minigames/puki/etlap.ts';
import { Rng } from '../../src/game/rng.ts';
import { ETELEK, FELHOK, FOGAS, HANGOK, type Etel, type Fogas } from '../../src/shared/etelek.ts';
import { PUKIK, type Action, type WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
/** Emberek ülnek minden helyen, így csak az történik, amit a teszt megnyom. */
function game(players: number, { seed = 3, proba = false } = {}) {
  const w = new World(seed, 'puki');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < players) w.setBot(i, false); });
  w.setMode('puki', proba);
  let seq = 0;
  const s = () => w.extra() as PukiState;
  const run = (mp: number) => { const e: WorldEvent[] = []; for (let i = 0; i < Math.round(mp / DT); i++) e.push(...w.step(DT)); return e; };
  const until = (ok: (x: PukiState) => boolean, max = 95) => { const e: WorldEvent[] = []; for (let i = 0; i < max * 60; i++) { if (ok(s())) return e; e.push(...w.step(DT)); } return assert.fail('nem jött el'); };
  const press = (i: number, a: Action, late = 0) => w.press(i, a, ++seq, late);
  const etelek = () => s().menu.map((f) => f.etel);
  const mas = (e: Etel): Etel => etelek()[(etelek().indexOf(e) + 1) % FOGAS];
  /** A hangból az étel, ahogy az étlapról megtanulható. */
  const szolt = (e: WorldEvent[]) => e.flatMap((x) => (x.type === 'cue' && (PUKIK as readonly string[]).includes(x.cue!) ? [x.cue!.split('-') as [string, string]] : [])).map(([ki, hang]) => ({ ki, etel: s().menu.find((f) => f.hang === hang)!.etel }));
  const add = (i: number, sor: readonly Etel[], late = 0) => { for (const e of sor) press(i, `v${etelek().indexOf(e) + 1}` as Action, late); };
  /** A menet tippelésének kezdete. A megoldást a hangokból írjuk össze, ahogy a játékosok. */
  const menet = (round: number) => {
    until((x) => x.round === round && x.phase === 'talalas');
    const sor = szolt(until((x) => x.phase === 'tipp'));
    return { sor: sor.map((x) => x.etel), kik: sor.map((x) => x.ki) };
  };
  const pontok = () => w.seats.slice(0, players).map((x) => x.score);
  return { w, s, run, until, press, add, menet, pontok, mas, etelek, szolt };
}

describe('pukivacsora', () => {
  test('az étlapon mind az öt étel egyszer szól, aztán 1, 2, 3, 4 és 5 puki jön, a megfelelő szörnytől', () => {
    const g = game(2), etlap = g.szolt(g.until((x) => x.phase === 'talalas')), A = etlap[0].ki, B = A === 'konor' ? 'kolen' : 'konor';
    assert.deepEqual(etlap.map((x) => x.etel), g.etelek());
    assert.deepEqual(etlap.map((x) => x.ki), [A, B, A, B, A]);
    const kik = [A, `${A} ${A}`, `${B} ${B} ${B}`, `${B} ${B} ${B} ${B}`, `${A} ${B} ${A} ${B} ${A}`];
    for (let r = 0; r < MENETEK; r++) {
      const { sor, kik: most } = g.menet(r);
      assert.equal(sor.length, r + 1);
      assert.equal(most.join(' '), kik[r]);
      sor.forEach((e, i) => assert.notEqual(e, sor[i - 1], 'ugyanaz nem jön kétszer egymás után'));
    }
  });

  test('minden jó étel egy pont, a hibátlan sor még kettő, az utolsó menet dupla', () => {
    const g = game(3);
    let vart = [0, 0, 0];
    for (let r = 0; r < MENETEK; r++) {
      const { sor } = g.menet(r), x = r === MENETEK - 1 ? 2 : 1;
      g.add(0, sor);
      g.add(1, sor.map((e, i) => (i ? e : g.mas(e))));
      g.add(2, sor.slice(0, r));
      g.until((s) => s.phase === 'leleplezes');
      g.run(felfedes(r + 1) + 0.1);
      vart = [vart[0] + (r + 3) * x, vart[1] + r * x, vart[2] + r * x];
      assert.deepEqual(g.pontok(), vart);
    }
    assert.deepEqual(vart, [32, 14, 14]);
  });

  test('a helyén kell lennie: az elcsúszott sor nem ér pontot', () => {
    const g = game(2), { sor } = (g.menet(0), g.menet(1));
    g.add(0, [sor[1], sor[0]]);
    g.until((s) => s.phase === 'talalas' && s.round === 2);
    assert.equal(g.w.seats[0].score, 0);
  });

  test('az utolsó tipp visszavonható, a sornál több nem adható be, és üres tálcáról nincs mit visszavenni', () => {
    const g = game(2);
    g.menet(0);
    const { sor } = g.menet(1), talca = () => g.w.controls(0).talca!, gombok = () => g.w.controls(0).buttons.map((b) => b.action);
    assert.deepEqual(gombok(), ['v1', 'v2', 'v3', 'v4', 'v5']);
    g.press(0, 'undo');
    assert.deepEqual(talca(), { sor: [], hely: 2, nyitva: true, jo: [] });
    g.add(0, [sor[0], g.mas(sor[1]), sor[1]]);
    assert.deepEqual(talca().sor, [sor[0], g.mas(sor[1])]);
    assert.equal(gombok().at(-1), 'undo');
    g.press(0, 'undo');
    assert.deepEqual(talca().sor, [sor[0]]);
    g.add(0, [sor[1]]);
    g.until((s) => s.phase === 'leleplezes');
    // Lezárás után már nincs visszaút.
    g.press(0, 'undo');
    assert.deepEqual(talca().sor, sor);
    assert.deepEqual(gombok(), ['v1', 'v2', 'v3', 'v4', 'v5']);
    g.run(felfedes(2) + 0.1);
    assert.deepEqual(talca().jo, [true, true]);
    assert.equal(g.w.seats[0].score, 4);
  });

  test('ha mindenki kész, hamarabb zár, de egy visszavonás újra kinyitja', () => {
    const gyors = game(2), a = gyors.menet(0);
    gyors.run(1);
    for (const i of [0, 1]) gyors.add(i, a.sor);
    gyors.until((s) => s.phase === 'leleplezes', IDO.hatha + IDO.turelem + 0.1);
    const g = game(2), { sor } = g.menet(0);
    g.run(1);
    g.add(0, sor); g.add(1, [g.mas(sor[0])]);
    g.run(IDO.hatha - 0.2);
    g.press(1, 'undo');
    g.run(3);
    assert.equal(g.s().phase, 'tipp');
    g.add(1, sor);
    g.until((s) => s.phase === 'talalas');
    assert.deepEqual(g.pontok(), [3, 3]);
  });

  test('holtverseny: azonos sorért azonos pont jár, akármikor adták be', () => {
    const g = game(4);
    for (let r = 0; r < MENETEK; r++) {
      const { sor } = g.menet(r);
      g.add(0, sor); g.run(2); g.add(1, sor); g.run(3); g.add(2, sor); g.add(3, sor);
    }
    g.until(() => g.w.done);
    assert.deepEqual(g.pontok(), [32, 32, 32, 32]);
  });

  test('a kilépőre nem várunk, pontot nem kap, és a többiek pontján nem változtat', () => {
    const g = game(3);
    g.menet(0);
    const { sor } = g.menet(1);
    g.add(0, sor); g.add(1, sor); g.add(2, sor);
    g.w.seats[2].out = true;
    g.until((s) => s.phase === 'leleplezes', IDO.hatha + IDO.turelem + 0.1);
    g.until((s) => s.phase === 'talalas' && s.round === 2);
    assert.deepEqual(g.pontok(), [4, 4, 0]);
    const kov = g.menet(2).sor;
    assert.equal(g.s().bead[2], 0);
    g.add(0, kov); g.add(1, kov);
    g.until((s) => s.phase === 'leleplezes', 2);
    g.until(() => g.w.done);
    assert.equal(g.w.seats[2].score, 0);
  });

  test('300 ms késés nem változtat az eredményen, a határidőnél sem', () => {
    /** Ugyanazok a valódi nyomások, egyszer azonnal, egyszer 300 ms késéssel érkeznek meg. */
    const jatek = (late: number) => {
      const g = game(3), sorok: (readonly Etel[])[] = [];
      for (let r = 0; r < MENETEK; r++) {
        const { sor } = g.menet(r);
        // Az 1. az utolsó pillanatban, a 2. épp elkésve nyomja meg az utolsót, a 0. menet közben javít.
        const terv: [number, () => void][] = [
          [0.02, () => g.add(0, [g.mas(sor[0])], late)],
          [0.9, () => g.press(0, 'undo', late)],
          [1.1, () => g.add(0, sor, late)],
          [2, () => { g.add(1, sor.slice(0, -1), late); g.add(2, sor.slice(0, -1), late); }],
          [IDO.tipp - 0.05, () => g.add(1, sor.slice(-1), late)],
          [IDO.tipp + 0.05, () => g.add(2, sor.slice(-1), late)],
        ];
        let t = 0;
        for (const [at, mit] of terv) { g.run(at + late - t); t = at + late; mit(); }
        g.until((s) => s.phase === 'leleplezes');
        g.run(felfedes(r + 1) + 0.1);
        for (const i of [0, 1, 2]) sorok.push(g.s().tipp[i]);
      }
      g.until(() => g.w.done);
      return { pont: g.pontok(), sorok };
    };
    const azonnal = jatek(0);
    assert.deepEqual(azonnal.pont, [32, 32, 14]);
    assert.deepEqual(jatek(0.3), azonnal);
  });

  test('a korai zárásnál sem veszít a lassú wifi: aki időben nyomott, annak számít', () => {
    for (const late of [0, 0.3]) {
      const g = game(2), { sor } = g.menet(0);
      g.run(1);
      g.add(0, sor); g.add(1, [g.mas(sor[0])]);
      // Kevéssel a zárás előtt még meggondolja magát.
      g.run(IDO.hatha - 0.1 + late);
      g.press(1, 'undo', late); g.add(1, sor, late);
      g.until((s) => s.phase === 'talalas');
      assert.deepEqual(g.pontok(), [3, 3], `${late}`);
    }
  });

  test('hallgatózás közben nem lehet előre tippelni, és a tippek a fedők levételéig titkosak', () => {
    const g = game(2);
    for (const phase of ['etlap', 'talalas', 'puki'] as const) {
      g.until((s) => s.phase === phase);
      g.add(0, g.etelek());
      assert.deepEqual(g.s().bead.slice(0, 2), [0, 0]);
    }
    const { sor } = (g.menet(1));
    assert.deepEqual(g.s().sor, [], 'a megoldás sem szivárog ki');
    assert.equal(g.s().etel, null);
    g.add(0, sor);
    g.run(0.1);
    assert.equal(g.s().bead[0], 2);
    assert.deepEqual(g.s().tipp, []);
    assert.deepEqual(g.w.controls(1).talca!.sor, []);
    g.until((s) => s.phase === 'leleplezes');
    assert.deepEqual(g.s().sor, []);
    g.run(0.4);
    assert.deepEqual(g.s().sor, [sor[0]], 'egyenként kerülnek le a fedők');
    assert.deepEqual(g.s().tipp[0], sor);
  });

  test('a próbakör magától bemutatkozik, a gombok pedig sorban megszólaltatják a hangokat', () => {
    const g = game(2, { proba: true }), szol = (e: WorldEvent[]) => g.szolt(e).map((x) => x.etel), ma = g.etelek();
    assert.equal(g.s().phase, 'kostolo');
    assert.deepEqual(szol(g.run(5 * IDO.etlap - 0.1)), ma, 'az első sem veszik el');
    g.run(0.3);
    g.press(0, 'v5'); g.press(1, 'v2');
    assert.deepEqual(szol(g.run(2 * IDO.etlap)), [ma[4], ma[1]], 'egyik sem vág a másikba, és egyik sem vész el');
    assert.equal(szol(g.run(8)).length >= 1, true, 'csendben magától is mutat egyet');
    assert.deepEqual(g.pontok(), [0, 0]);
    assert.equal(g.w.done, false);
  });

  test('2-6 játékossal válasz nélkül is továbblép, 94 mp alatt, nulla ponttal', () => {
    for (let n = 2; n <= 6; n++) {
      const g = game(n);
      g.until(() => g.w.done, 94);
      assert.deepEqual(g.pontok(), Array(n).fill(0));
    }
  });

  test('ember és gép vegyesen is végigjátssza', () => {
    for (let n = 2; n <= 6; n++) {
      const g = game(n, { seed: 40 + n });
      for (let i = 1; i < n; i++) g.w.setBot(i, true);
      g.until(() => g.w.done, 94);
      assert.equal(g.w.seats[0].score, 0);
      assert.ok(g.w.seats.slice(1, n).every((x) => x.score > 0 && x.score <= 32));
      assert.ok(g.w.seats.slice(n).every((x) => x.score === 0));
    }
  });

  test('két vacsora sosem egyforma: ami az előzőn összetartozott, az a következőn biztosan nem', () => {
    const rng = new Rng(5), latott = { etel: new Set<string>(), hang: new Set<string>(), felho: new Set<string>(), par: new Set<string>() };
    let elozo: Fogas[] = [];
    for (let k = 0; k < 300; k++) {
      const menu = sorsol(rng, elozo);
      for (const mit of ['etel', 'hang', 'felho'] as const) {
        assert.equal(new Set(menu.map((f) => f[mit])).size, FOGAS, 'egy étlapon semmi sem ismétlődik');
        if (k) assert.ok(menu.filter((f) => elozo.some((r) => r[mit] === f[mit])).length <= 2, 'legalább három újdonság');
        for (const f of menu) latott[mit].add(f[mit]);
      }
      for (const f of menu) {
        latott.par.add(`${f.etel}-${f.hang}`);
        for (const r of elozo) assert.ok(Number(r.etel === f.etel) + Number(r.hang === f.hang) + Number(r.felho === f.felho) < 2);
      }
      elozo = menu;
    }
    assert.deepEqual([latott.etel.size, latott.hang.size, latott.felho.size], [ETELEK.length, HANGOK.length, FELHOK.length], 'mind sorra kerül');
    assert.equal(latott.par.size, ETELEK.length * HANGOK.length, 'bármelyik ételtől bármelyik hang jöhet');
  });

  test('más mag más étlap, ugyanaz a mag ugyanaz, a próba után pedig ugyanaz jön élesben, utána viszont új', () => {
    const lap = (seed: number) => JSON.stringify(game(2, { seed }).s().menu);
    assert.equal(lap(7), lap(7));
    assert.equal(new Set(Array.from({ length: 20 }, (_, i) => lap(i + 1))).size, 20);
    const g = game(2, { proba: true }), proba = g.s().menu;
    g.w.setMode('puki'); assert.deepEqual(g.s().menu, proba, 'amit a próbán megkóstoltak, az számít');
    g.w.setMode('puki', true); assert.notDeepEqual(g.s().menu, proba);
  });

  test('a telefon gombjain minden szakaszban a mai öt étel áll, az étlap sorrendjében', () => {
    for (const proba of [true, false]) {
      const g = game(2, { proba }), gombok = () => g.w.controls(1).buttons.filter((b) => b.action !== 'undo');
      const vart = g.etelek().map((etel, n) => [`v${n + 1}`, etel]);
      for (let i = 0; i < (proba ? 20 : 80) * 4; i++) { assert.deepEqual(gombok().map((b) => [b.action, b.etel]), vart, g.s().phase); g.run(0.25); }
    }
  });
});
