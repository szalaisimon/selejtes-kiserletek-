import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Board, BOARD, MAX_ROUNDS, SHORT_ROUNDS } from '../../src/game/palya.ts';
import { Rng } from '../../src/game/rng.ts';
import {
  after, before, TRACK, FIELD_COUNT, FIELDS, FIRST, FORKS, GATES, GOAL, HOP, SHORT_START, LEG, PAGES, PALMS, PART_ACC, PARTS, SECTIONS, togo, WALK_DELAY, walkAt, walkTime, startLives, DRAW_TIME, EVENT_TIME,
  type Part, type Route,
} from '../../src/shared/palya.ts';
import { awards, phoneText, RULES, screenText, stepText, szor, waitText } from '../../src/shared/palyaszoveg.ts';
import { MODES } from '../../src/shared/modes.ts';
import { BRAIN, SPOTS as ANCHORS } from '../../src/display/palyaadat.ts';

const SPOTS = TRACK.map(id => ANCHORS[id]);
const DT = 1 / 60, ALL = () => true, NONE = () => false, GAMES = ['pres', 'szem', 'csik'];
/** Ami kívülről nem látszik, de a tesztnek be kell állítania. */
interface Inner { dice: (number[] | null)[]; bonus: number[]; chooser: number | null; gates: (number | null)[] }
const inner = (b: Board) => b as unknown as Inner;
/** Kör a dobásnál: `at` a kezdőhelyek, a helyezésért járó jutalom nélkül. */
function table(at: number[], { seed = 1, parts = [] as Part[][], human = ALL as (i: number) => boolean, /** Szabadok-e a kapuk. */ gates = false } = {}) {
  const b = new Board(new Rng(seed)), playing = Array.from({ length: 6 }, (_, i) => i < at.length);
  if (!gates) inner(b).gates.fill(-1);
  at.forEach((x, i) => { b.at[i] = x; b.parts[i] = [...(parts[i] ?? [])]; b.route[i] = [false, false]; });
  b.open(at.map((_, i) => i + 1), playing, human, GAMES);
  b.parts = b.parts.map((_, i) => [...(parts[i] ?? [])]); inner(b).bonus.fill(0); inner(b).chooser = null;
  const step = (s: number) => { for (let i = 0; i < Math.round(s * 60); i++) b.step(DT, human); };
  const until = (ok: () => boolean, max = 60) => { for (let i = 0; i < max * 60; i++) { if (ok()) return; b.step(DT, human); } assert.fail(`nem jött el: ${b.phase}`); };
  until(() => b.phase === 'dobas');
  return { b, step, until, /** Mindenki ennyit dob. */ throws: (...dice: number[][]) => { dice.forEach((d, i) => { inner(b).dice[i] = d; }); until(() => b.phase !== 'dobas'); }, say: (slot: number, n = 0, late = 0) => b.decide(slot, b.asked(slot)!, n, late) };
}
describe('a pálya', () => {
  test('ritkább, egyértelmű út a testen', () => {
    assert.equal(FIELD_COUNT, 55); assert.equal(FIELDS.length, FIELD_COUNT); assert.equal(new Set(TRACK).size, FIELD_COUNT); assert.equal(BRAIN.length, 6);
    for (const s of SPOTS) { assert.equal(s.length, 6); assert.ok(Math.abs(Math.hypot(s[3], s[4], s[5]) - 1) < 0.01); assert.ok(s[4] > 0.3, 'felfelé néz'); }
    assert.deepEqual(new Set(FIELDS.flatMap((f) => f.part ?? [])), new Set(PARTS));
    for (const f of FIELDS) assert.ok(Number(!!f.part) + Number(!!f.palm) <= 1);
  });
  test('a szomszédos mezők egymás mellett vannak, két gomb sehol sem fedi egymást', () => {
    const d = (a: number, b: number) => Math.hypot(SPOTS[a][0] - SPOTS[b][0], SPOTS[a][1] - SPOTS[b][1], SPOTS[a][2] - SPOTS[b][2]);
    for (let a = 0; a < FIELD_COUNT; a++) for (let b = a + 1; b < FIELD_COUNT; b++) assert.ok(d(a, b) > 1.95, `${a} és ${b}: ${d(a, b).toFixed(2)}`);
    for (const [s, n] of Object.entries(SECTIONS)) for (let i = 1; i < n; i++) assert.ok(d(FIRST[s as keyof typeof FIRST] + i - 1, FIRST[s as keyof typeof FIRST] + i) < 9, `${s} ${i}`);
  });
  test('minden útvonalon el lehet jutni az agyig, és visszafelé ugyanazon az úton vissza', () => {
    for (const route of [[false, false], [true, false], [false, true], [true, true]] as Route[]) {
      const path = [0]; while (path[path.length - 1] !== GOAL) { path.push(after(path[path.length - 1], route)!); assert.ok(path.length <= 101); }
      for (let i = path.length - 2; i > 0; i--) assert.equal(before(path[i], route), path[i - 1], `${route} ${path[i]}`);
      assert.equal(route[0] && route[1] ? path.length : 0, route[0] && route[1] ? GOAL + 1 - SECTIONS.rovid1 - SECTIONS.rovid2 : 0);
    }
    assert.equal(before(0, [null, null]), 0); assert.equal(after(FORKS[0].from, [null, null]), null); assert.equal(togo[GOAL], 0); assert.equal(togo[0], 34); assert.equal(togo[SHORT_START], 28);
  });
});

describe('egy kör', () => {
  test('a szabály négy oldal, és akkor lapoz, ha mindenki elolvasta; magától is továbbmegy', () => {
    const b = new Board(new Rng(1)); b.explain([true, true]); assert.equal(b.phase, 'szabaly'); const step = (s: number) => { for (let i = 0; i < s * 60; i++) b.step(DT, ALL); };
    assert.equal(b.decide(0, b.asked(0)!, 0), true); assert.equal(b.asked(0), null); step(1); assert.equal(b.state().page, 0); b.decide(1, b.asked(1)!, 0); step(0.6); assert.equal(b.state().page, 1);
    step(BOARD.szabaly + 0.1); assert.equal(b.state().page, 2); step(BOARD.szabaly + 0.1); assert.equal(b.state().page, 3); assert.equal(PAGES, RULES.length); assert.equal(b.done, false); b.hurry(); b.step(DT, ALL); assert.equal(b.done, true);
  });
  test('az első helyezett testrészt kap, a második két, a harmadik egy lépést', () => {
    const b = new Board(new Rng(4)); b.open([3, 1, 2, 4, null, null], [true, true, true, true, false, false], ALL, GAMES); const s = b.state();
    assert.deepEqual(b.parts.map((p) => p.length), [0, 1, 0, 0, 0, 0]); assert.deepEqual(s.bonus, [1, 0, 2, 0, 0, 0]); assert.equal(s.gains.length, 1); assert.equal(s.stats[1].wins, 1); assert.equal(s.chooser, null);
  });
  test('egyszerre egy játékos dob és lép, a helyezés sorrendjében', () => {
    const b = new Board(new Rng(8));
    b.open([3,1,2], [true,true,true], ALL, GAMES);
    b.step(BOARD.helyezes, ALL);
    const order = [1,2,0];
    assert.deepEqual(b.state().order, order);
    for (const i of order) {
      assert.equal(b.state().turn, i);
      const key = b.asked(i)!;
      for (const j of order.filter(j => j !== i)) {
        assert.equal(b.asked(j), null);
        assert.equal(b.decide(j,key,0), false);
      }
      b.hurry(); b.step(90, ALL); assert.ok(b.waiting); assert.equal(b.asked(i),key);
      assert.equal(b.decide(i,key,1), false);
      assert.equal(b.decide(i,key,0), true);
      assert.equal(b.decide(i,key,0), false);
      b.step(BOARD.rolled,ALL);
      const s = b.state();
      assert.equal(s.phase,'lepes');
      assert.equal(s.paths.filter(p => p.length).length,1);
      assert.equal(s.paths[i].length-1,s.dice[i]!.reduce((a,b) => a+b,0)+s.bonus[i]);
      for(let n=0; n<30 && b.state().turn===i; n++) b.step(1,ALL);
    }
    assert.equal(b.phase,'sorsolas');
    assert.equal(b.state().turn,null);
    assert.equal(b.asked(1),null);
    assert.ok(GAMES.includes(b.chosen!)); assert.equal(b.state().chooser, null);
  });
  test('a hat mező határérték, nem a legelsőhöz mérjük, és az érintett maga dönt', () => {
    for (const behind of [5,6]) {
      const {b,throws,until} = table([0,2,4,behind,8,11]);
      throws([1],[1],[1],[1],[1],[1]);
      until(() => b.phase === 'sorsolas' || b.phase === 'valasztas');
      if (behind === 5) { assert.equal(b.phase,'sorsolas'); assert.equal(b.asked(0),null); continue; }
      assert.equal(b.phase,'valasztas'); assert.equal(b.state().chooser,0);
      b.step(90, ALL); assert.equal(b.chosen,null);
      assert.ok(b.decide(0,b.asked(0)!,1)); assert.equal(b.chosen,GAMES[1]);
      assert.deepEqual(b.state().offer,[GAMES[1]]);
      assert.equal(b.state().phase,'sorsolas');
    }
  });
  test('a nyitó sorsolás csak a megadott játékok közül választ', () => {
    const seen = new Set<string>();
    for (let n=1;n<80;n++) {
      const b=new Board(new Rng(n)); b.first([true,true],GAMES);
      assert.ok(GAMES.includes(b.chosen!)); seen.add(b.chosen!);
      assert.equal(b.phone(0,name).ask,null); assert.ok(!b.done);
      b.step(9,ALL); assert.ok(b.done);
    }
    assert.equal(seen.size,GAMES.length);
  });
  test('kék gombon testrész vár; ha az a darab már megvan, másikat kap; teljes készletnél semmit', () => {
    const lab = FIELDS.findIndex((f) => f.part === 'lab');
    const { b, throws, until } = table([lab - 2, lab - 2, lab - 2], { parts: [[], ['lab'], [...PARTS]] }); throws([1, 1], [1, 1], [1, 1]); until(() => b.phase === 'sorsolas');
    assert.deepEqual(b.parts[0], ['lab']); assert.equal(b.parts[1].length, 2); assert.equal(new Set(b.parts[1]).size, 2); assert.equal(b.parts[2].length, 6);
  });
  test('a tenyéren elég áthaladni: biztos testrész', () => {
    for (const palm of PALMS) { const { b, throws, until } = table([palm - 2, 0]); b.route[0] = [true, true]; throws([3, 1], [1, 1]); until(() => b.phase === 'szedes'); assert.ok(b.state().palmed.includes(0)); assert.ok(b.parts[0].length >= 1); }
  });
  test('a válaszútnál megállítja a kérdés, és arra megy, amerre dönt; kivárja a választ', () => {
    for (const [n, arm] of [[0, true], [1, false]] as const) {
      const { from, arm: a, short } = FORKS[0], { b, throws, until, say } = table([from - 1, 0]); b.route[0] = [null, null]; throws([2, 1], [1, 1]); assert.equal(b.phase, 'ut'); assert.equal(b.asked(1), null);
      b.step(90,ALL); assert.equal(say(0, n), true); until(() => b.phase === 'lepes'); assert.equal(b.route[0][0], arm); assert.deepEqual(b.state().paths[0], [from - 1, from, arm ? a : short, (arm ? a : short) + 1]);
    }
  });
  test('a leszakadt játékos helyett egy idő után a gép dönt, akit várunk, arra viszont bármeddig vár', () => {
    const run = (b: Board, s: number, away: (i: number) => boolean) => { for (let i = 0; i < Math.round(s * 60); i++) b.step(DT, ALL, away); };
    const { b } = table([0, 0]), first = b.state().turn!, off = (i: number) => i === first;
    run(b, 40, NONE); assert.equal(b.phase, 'dobas'); assert.equal(b.state().dice[first], null, 'aki itt van, azt kivárja');
    run(b, BOARD.tavol - 0.5, off); assert.equal(b.state().dice[first], null); run(b, 0.2, NONE); run(b, BOARD.tavol - 0.5, off); assert.equal(b.state().dice[first], null, 'a visszatérés újrakezdi az órát');
    run(b, 1, off); assert.ok(b.state().dice[first], 'nem akadhat el a játszma');
    // A házigazda a leszakadtat átugorhatja, a jelenlévőt nem.
    const c = table([0, 0]).b, one = c.state().turn!; c.hurry((i) => i !== one); c.step(DT, ALL, (i) => i !== one); assert.equal(c.state().dice[one], null); c.hurry((i) => i === one); run(c, 2.5, (i) => i === one); assert.ok(c.state().dice[one], 'a gép a szokásos gondolkodás után dob');
  });
  test('a szabályt nem tartja fel, akinek megszakadt a kapcsolata', () => {
    const b = new Board(new Rng(1)); b.explain([true, true]); const away = (i: number) => i === 1; b.decide(0, b.asked(0)!, 0); for (let i = 0; i < 60; i++) b.step(DT, ALL, away); assert.equal(b.state().page, 1);
  });
  test('az élet csak megérkezéskor jár: a lépés elején még senki sem ébresztő', () => {
    const { b, throws, until } = table([GOAL - 2, 0]); b.route[0] = [false, false]; throws([4], [1]); until(() => b.phase === 'lepes');
    assert.equal(b.at[0], GOAL); assert.deepEqual(b.state().wakers, []); until(() => b.phase !== 'lepes'); assert.deepEqual(b.state().wakers, [0]);
  });
  test('a kép és a felirat ugyanabból az órából számol: indulás előtt nulla, a végén pont a cél, közben sosem megy vissza', () => {
    for (const steps of [1, 4, 8]) {
      const path = Array.from({ length: steps + 1 }, (_, i) => i), all = walkTime([path]); let last = 0;
      assert.equal(walkAt(0, steps), 0); assert.equal(walkAt(WALK_DELAY, steps), 0); assert.equal(walkAt(all, steps), steps); assert.ok(walkAt(WALK_DELAY + steps * HOP + 0.01, steps) === steps && WALK_DELAY + steps * HOP < all);
      for (let t = 0; t < all; t += 0.05) { const k = walkAt(t, steps); assert.ok(k >= last && k <= steps); last = k; }
    }
  });
  test('teljes készlettel automatikusan a rövid úton megy', () => {
    for (const f of FORKS) {
      const {b,throws} = table([f.from,0],{parts:[[...PARTS]]});
      b.route[0]=[null,null]; throws([1]); assert.equal(b.phase,'lepes'); assert.equal(b.at[0],f.short);
    }
  });
  test('egy dobással mindkét válaszúthoz odaérhet, akkor kétszer kérdez', () => {
    const { b, throws, until, say } = table([FORKS[0].from, 0]); b.route[0] = [null, null]; throws([6, 6], [1, 1]);
    const first = b.asked(0)!;
    assert.equal(b.state().fork[0], 0); assert.match(b.phone(0, name).ask!.buttons[0].sub!, /8/);
    say(0, 1); until(() => b.state().fork[0] === 1);
    assert.notEqual(b.asked(0), first); assert.equal(b.decide(0, first, 1), false);
    assert.match(b.phone(0, name).ask!.buttons[0].sub!, /10/);
    say(0, 0); until(() => b.phase !== 'ut'); assert.equal(b.at[0], FORKS[1].arm + 5);
  });
  test('aki eléri az agyat, felébreszti a Pácienst: plusz élet, és jön a döntő', () => {
    const { b, throws, until } = table([GOAL - 3, 0], { parts: [['agy'], ['kar', 'szem']] }); throws([6, 6], [1, 1]); until(() => b.phase === 'agy');
    assert.deepEqual(b.wakers, [0]); assert.equal(b.over, true); assert.equal(b.lives(0), 1 + 1 + 2); assert.equal(b.lives(1), 4, 'az utána kékre lépő is kap életet'); assert.equal(b.tension, 1); until(() => b.done);
  });
  test('a kaput csak az első viszi el, az áthaladás is elég; az agynál az első kettő, a többi egy életet kap', () => {
    const g = GATES[0], { b, throws, until } = table([g - 1, g - 2, GOAL - 1, GOAL - 1], { gates: true }), lives = () => [0, 1, 2, 3].map((i) => b.lives(i) - b.parts[i].length);
    throws([3], [2], [1], [1]);
    until(() => b.phase === 'szedes'); assert.deepEqual(b.state().opened, [0]); assert.match(screenText(b.state(), name).title, /KAPU/); assert.deepEqual(lives(), [2, 1, 1, 1]);
    until(() => b.phase === 'agy'); assert.deepEqual(b.state().gates, [0, null, null]); assert.deepEqual(b.wakers, [2, 3]); assert.deepEqual(lives(), [2, 1, 3, 2]);
  });
  test('a döntő igazított életei: legfeljebb hat, és senki sincs kettőnél jobban lemaradva', () => {
    const all = (n: number) => Array.from({ length: n }, () => true);
    assert.deepEqual(startLives([9, 5, 1], all(3)), [6, 5, 4]); assert.deepEqual(startLives([4, 1, 3], all(3)), [4, 2, 3]);
    assert.deepEqual(startLives([1, 1], all(2)), [1, 1]); assert.deepEqual(startLives([2, 1], all(2)), [2, 1]);
    assert.deepEqual(startLives([3, 1, 12], [true, true, false]).slice(0, 2), [3, 1], 'aki nem játszik, nem számít bele');
    for (let seed = 1; seed <= 200; seed++) {
      const rng = new Rng(seed), own = Array.from({ length: 6 }, () => rng.int(1, 12)), got = startLives(own, all(6));
      assert.ok(Math.max(...got) <= 6 && Math.max(...got) - Math.min(...got) <= 2, `${own}`);
      own.forEach((a, i) => own.forEach((b, k) => { if (a >= b) assert.ok(got[i] >= got[k], 'a sorrend nem fordul meg'); }));
    }
  });
  test('a telefon és a döntő előtti kártya az igazított életet mutatja, a tábla számlálója a gyűjtöttet', () => {
    const { b, throws, until } = table([GOAL - 1, 0], { parts: [[...PARTS], []] }); throws([1], [1]); until(() => b.phase === 'agy');
    const s = b.state(); assert.deepEqual(s.lives.slice(0, 2), [9, 1 + b.parts[1].length]); assert.deepEqual(s.start.slice(0, 2), [6, 4]);
    assert.match(b.phone(0, name).text, /^6 élettel/); assert.match(b.phone(1, name).text, /^4 élettel.*felzárkóz/); assert.equal(b.phone(1, name).lives, 4);
    assert.match(screenText(s, name).text, /hatnál több/); assert.match(RULES.at(-1)!.text, /hatnál több/);
  });
  test('gyorsabb léptetés: csak a lépés rövidült, a tüsszentés mondata és a kártyák ideje nem', () => {
    const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
    near(walkTime([[1, 2, 3, 4, 5, 6, 7]]), 6 * 0.34 + 1); near(walkTime([[1, 2, 3, 4]], 'tusszentes'), 3 * 0.42 + 1.3);
    near(DRAW_TIME, 8.5); near(EVENT_TIME, 4.6); near(BOARD.szedes, 3); near(BOARD.rolled, 2.8); near(BOARD.helyezes, 5.2);
  });
  test('egy dobás több kaput is elvihet; aki elmegy, annak a kapuját az utódja nem örökli', () => {
    const { b, throws, until } = table([GATES[0] - 1, 0], { gates: true }); throws([6, 6], [1]); until(() => b.phase === 'szedes');
    assert.deepEqual(b.state().gates, [0, 0, null]); until(() => b.phase === 'valasztas'); b.decide(1, b.asked(1)!, 0); b.step(9, ALL); b.seat(0, [1]); assert.deepEqual(b.state().gates, [-1, -1, null]);
  });
  test('a kapuk minden úton útba esnek; a rövid játszma a has szélétől indul, az első kapu mögül', () => {
    for (const route of [[false, false], [true, true]] as Route[]) { const seen: number[] = []; for (let at = 0; at !== GOAL; at = after(at, route)!) seen.push(at); for (const g of GATES) assert.ok(seen.includes(g)); }
    for (const g of GATES) assert.ok(!FIELDS[g].part && !FIELDS[g].palm && !FORKS.some((f) => f.from === g));
    const s = new Board(new Rng(1), SHORT_ROUNDS, SHORT_START).state(); assert.ok(s.at.every((a) => a === SHORT_START)); assert.deepEqual(s.gates, [-1, null, null]);
  });
  test('a kör végéig mindenki sorra kerül, több ébresztő is lehet', () => {
    const {b,throws,until} = table([GOAL-1,0,GOAL-2]);
    throws([1,1],[1,1],[1,2]);
    until(() => b.phase==='agy');
    assert.deepEqual(b.wakers,[0,2]); assert.deepEqual(b.parts[1],['lab']);
    assert.equal(b.state().chooser,null); assert.equal(b.chosen,null);
  });
  test('ha senki sem ér oda, a Páciens a 13. körben magától felébred', () => {
    const { b, until, throws } = table([0, 0]); b.round = MAX_ROUNDS; throws([1],[1]); until(() => b.phase === 'agy'); assert.deepEqual(b.wakers, []); assert.equal(b.over, true); assert.equal(b.lives(0), 1 + b.parts[0].length);
  });
  test('későn csatlakozó nem szakítja meg a sorrendet, a leghátul állótól indul', () => {
    const {b} = table([36,12,54],{parts:[['agy','kar'],['agy','kar','szem'],['agy','kar','szem']]});
    b.seat(4,[0,1,2]); assert.equal(b.at[4],12); assert.equal(b.parts[4].length,2);
    assert.equal(b.asked(4),null); assert.equal(b.state().playing[4],false);
  });

  test('csak bot dob magától, egy kockával', () => {
    const {b,step} = table([0,0],{human:NONE});
    step(2); assert.equal(b.state().dice[0]!.length,1);
  });
});

/** Teljes meccs csupa géppel, véletlen helyezésekkel. */
function match(seed: number, n: number, watch: (b: Board) => void = () => {}) {
  const rng = new Rng(seed), b = new Board(rng), playing = Array.from({ length: 6 }, (_, i) => i < n); let time = 0, gap = 0;
  while (!b.over || !b.done) {
    const order = rng.shuffle(playing.flatMap((p, i) => (p ? [i] : []))); b.open(playing.map((p, i) => (p ? order.indexOf(i) + 1 : null)), playing, NONE, GAMES);
    while (!b.done) { b.step(1 / 30, NONE); time += 1 / 30; watch(b); }
    const at = playing.flatMap((p, i) => (p ? [togo[b.at[i]]] : [])); gap = Math.max(...at) - Math.min(...at);
  }
  return { b, time, gap };
}
const name = (i: number) => ['Agyas', 'Zoé', 'Özil', 'Béla', 'Éva', 'Ubul'][i];

describe('szimuláció: teljes meccsek csupa géppel', () => {
  test('120 meccs: mindig véget ér, 4-13 kör, és egy kör a pályán átlag egy percnél rövidebb', () => {
    let rounds = 0, time = 0;
    for (let seed = 1; seed <= 120; seed++) { const m = match(seed, 2 + seed % 5); assert.ok(m.b.round >= 4 && m.b.round <= MAX_ROUNDS, `${seed}: ${m.b.round} kör`); rounds += m.b.round; time += m.time; }
    assert.ok(rounds / 120 > 5 && rounds / 120 < 10.5, `${rounds / 120} kör`); assert.ok(time / rounds < 60, `${(time / rounds).toFixed(1)} mp körönként`);
  });
  test('végig ép az állás: nincs két egyforma testrész, mindenki létező mezőn áll, és az út folytonos', () => {
    for (let seed = 1; seed <= 25; seed++) match(seed, 2 + seed % 5, (b) => {
      const s = b.state(); assert.ok(b.left >= 0 && Number.isFinite(b.left)); assert.ok(b.tension >= 0 && b.tension <= 1);
      for (let i = 0; i < 6; i++) { assert.equal(new Set(s.parts[i]).size, s.parts[i].length); assert.ok(s.at[i] >= 0 && s.at[i] <= GOAL); if (s.paths[i].length) assert.equal(s.paths[i][s.paths[i].length - 1], s.at[i]); assert.ok(s.lives[i] >= 1 && s.lives[i] <= 12); }
    });
  });
  test('a szerencse nem egy helynek kedvez: mind a négy hely hasonló eséllyel ébreszti fel', () => {
    // Egy meccsen többen is beérhetnek. Az összes ébresztésből mérjük az egyes helyek részarányát.
    const n = [0, 0, 0, 0];
    for (let seed = 1; seed <= 720; seed++) for (const w of match(seed, 4).b.wakers) n[w]++;
    const total = n.reduce((a, b) => a + b, 0);
    for (const x of n) assert.ok(Math.abs(x / total - 0.25) < 0.05, `${n}`);
  });
});

describe('a mondatok', () => {
  const check = (s: string, where: string) => { assert.doesNotMatch(s, /undefined|null|NaN|\u2014|\s\s|\[object/, where); assert.ok(s.length <= 230, `${where}: ${s.length} betű`); };
  test('minden állásban van cím, és a kijelző meg a telefon szövege is ép, egész mondat', () => {
    const titles = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) { let last = ''; match(seed, 2 + seed % 5, (b) => {
      const s = b.state(), key = `${s.phase}${s.turn}`; if (key === last) return; last = key; const { title, text } = screenText(s, name); titles.add(title); check(title, key); check(text, key); if (text) assert.match(text, /^[A-ZÁÉÍÓÖŐÚÜŰ].*[.!?:]$/u, text); assert.ok(title.length);
      for (let i = 0; i < 6; i++) { const p = b.phone(i, name); check(p.title, key); check(p.text, key); for (const x of p.ask?.buttons ?? []) { check(x.label, key); check(x.sub ?? '', key); } if (b.asked(i)) assert.ok(p.ask && p.ask.buttons.length, `nincs gomb: ${key}`); }
    }); }
    assert.ok(titles.has("VÁLASZÚT"));
  });
  test('amíg vár a pálya, kiírja, kire: a gép magától lép, a leszakadt játékost visszahívja, a jelenlévőnél marad a rendes szöveg', () => {
    const s = table([0, 0]).b.state(), i = s.turn!, all = [{ human: false, online: false }, { human: true, online: false }] as const;
    assert.equal(waitText(s, { human: true, online: true }), null); assert.deepEqual(all.map((w) => waitText(s, w)!.title), ['GÉP DOB', 'TELEFONRA VÁRUNK']);
    assert.equal(waitText({ ...s, dice: s.dice.map((d, n) => (n === i ? [3] : d)) }, all[0]), null, 'dobás után már nem vár'); assert.equal(waitText({ ...s, turn: null }, all[0]), null);
    for (const phase of ['dobas', 'ut'] as const) for (const who of all) { const { title, text } = waitText({ ...s, phase }, who)!; check(title, phase); check(text, phase); assert.match(text, /^[A-ZÁÉÍÓÖŐÚÜŰ].*[.!?]$/u); }
    assert.deepEqual([0, 1, 3, 4].map((k) => stepText(4, k)), ['4 LÉPÉS', 'MÉG 3 LÉPÉS', 'MÉG 1 LÉPÉS', 'MEGÉRKEZETT!']);
  });
  test('a teljes meccs során legfeljebb egy aktív telefon van és egy bábu mozog', () => {
    for(let seed=1;seed<6;seed++) match(seed,6,b=>{
      const s=b.state();
      assert.ok(s.paths.filter(p=>p.length>1).length<=1);
      const active=s.order.filter(i=>b.asked(i));
      assert.ok(active.length<=1);
      if (active.length) assert.equal(active[0],s.phase==='valasztas'?s.chooser:s.turn);
    });
  });
  test('mindenki pontosan egy díjat kap, és nincs két egyforma', () => {
    for (let seed = 1; seed <= 30; seed++) { const s = match(seed, 6).b.state(), all = awards(s); assert.deepEqual(all.map((a) => a.slot), [0, 1, 2, 3, 4, 5]); const titles = all.map((a) => a.title); assert.equal(new Set(titles).size, titles.length); for (const a of all) { assert.ok(s.playing[a.slot]); check(a.title + a.text, a.title); } }
    assert.deepEqual(awards(new Board(new Rng(1)).state()), []); assert.deepEqual([1, 2, 3, 5, 6, 8, 10, 13, 20].map(szor), ['1-szer', '2-szer', '3-szor', '5-ször', '6-szor', '8-szor', '10-szer', '13-szor', '20-szor']);
  });
  test('minden testrésznek van tárgyesete', () => { for (const p of PARTS) assert.match(PART_ACC[p], /t$/); assert.ok(HOP >= 0.3 && BOARD.szedes >= 3 && MODES.length > 10); });
});
