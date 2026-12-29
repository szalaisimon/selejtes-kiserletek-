import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { choose, dropAim, type Temper } from '../../src/minigames/csik/bot.ts';
import { BASE, INSET, KILL_POINTS, KING_POINTS, TIMING, type Csik } from '../../src/minigames/csik/rules.ts';
import { CROWN, dropKind, dropX, dropZ, FLIGHT, FREE, HALF_X, HALF_Z, MAX_LENGTH, pack, SECONDS } from '../../src/minigames/csik/state.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { ALAKOK, ARANY } from '../../src/minigames/csik/state.ts';

const DT = 1 / 60;
/** `humans` ember (0-tól), a többi hely bot, `players` fölött üres. */
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'csik'), r = w.rules as Csik;
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  const run = (seconds: number, each?: () => void) => { const events: WorldEvent[] = []; for (let i = 0; i < Math.round(seconds * 60) && !w.done; i++) { each?.(); events.push(...w.step(DT)); } return events; };
  run(TIMING.be + 0.05);
  return { w, r, run };
}
type Game = ReturnType<typeof game>;
const put = (g: Game, i: number, x: number, z: number, angle: number, length = BASE) => { Object.assign(g.r.s[i], { x, z, angle, side: 0, stuck: 0 }); g.r.trails[i].clear(x, z, length); g.w.setMove(i, 0, 0); };
const noDrops = (g: Game) => g.r.drops.fill(pack(0, -7.5, FREE));

test('a másik csíkja öl, a pont azé, akié a csík, és a halott csíkja cseppekre esik szét', () => {
  const g = game(1, 2, 2); noDrops(g);
  put(g, 0, -6, 0, Math.PI / 2, 12); put(g, 1, -2, 6, Math.PI);
  g.r.drops.fill(0);
  const events = g.run(1.6);
  assert.equal(g.r.marks[1], 'kint'); assert.equal(g.r.marks[0], 'megy');
  assert.equal(events.find((e) => e.type === 'score')?.points, KILL_POINTS);
  assert.equal(events.filter((e) => e.type === 'out').length, 1);
  assert.ok(g.r.drops.filter((n) => n && n < (FREE + 1) * 1e6).length >= 2, 'maradt belőle csepp');
  // Két mp múlva újra játszik, rövid csíkkal, eleinte védetten.
  g.run(TIMING.dead);
  assert.equal(g.r.marks[1], 'ved');
  g.run(FLIGHT + TIMING.guard + 1.6);
  assert.equal(g.r.marks[1], 'megy');
});

/** Ennyi pontja legyen: úgy kapja meg, mint játék közben. */
const give = (g: Game, i: number, n: number) => (g.r as unknown as { score(i: number, n: number): void }).score(i, n);
/** A 0-s csíkjának megy neki az 1-es. */
const crash = (g: Game) => { g.r.drops.fill(0); put(g, 0, -6, 0, Math.PI / 2, 12); put(g, 1, -2, 6, Math.PI, 12); };

test('halálkor a pontjaidból ömlik ki a csíkod: amennyi csepp, annyi pont, de nulla alá senki sem megy', () => {
  for (const had of [30, 2]) {
    const g = game(1, 2, 2); crash(g); give(g, 1, had);
    let spilt = 0;
    g.run(1.6, () => { if (!spilt && g.r.marks[1] === 'kint') spilt = g.r.drops.filter((n) => n && dropKind(n) === 1).length; });
    assert.ok(spilt >= 3, `csepp: ${spilt}`);
    assert.equal(g.w.seats[1].score, Math.max(0, had - spilt));
  }
});

test('a korona az egyedüli vezetőé, a rajt után kerül elő, gonggal vált gazdát, és kétszeres pontot ér', () => {
  const g = game(1, 3, 3); give(g, 1, 40);
  assert.equal(g.r.king, -1, 'az elején nincs korona');
  g.r.t = CROWN; g.r.drops.fill(0);
  assert.equal(g.r.king, 1);
  give(g, 2, 40); assert.equal(g.r.king, -1, 'holtversenynél nincs'); give(g, 2, -1);
  put(g, 2, 11, -6, 0); crash(g);
  const events = g.run(1.6);
  assert.equal(events.find((e) => e.type === 'score')?.points, KING_POINTS);
  assert.equal(g.w.seats[0].score, KING_POINTS);
  assert.deepEqual(events.filter((e) => e.cue === 'ding').map((e) => e.slot), [1, 2], 'a halála után a másodiké');
  // Új gazda nulláról kezd, a régi pontjai nem adnak neki koronát, és nem ömölhetnek ki belőle.
  g.w.resetSlot(2);
  assert.equal(g.r.king, 1); assert.equal(g.w.seats[2].score, 0);
  g.r.trails[2].length = 10; (g.r as unknown as { die(i: number, by: number, king: number): void }).die(2, -1, g.r.king);
  assert.equal(g.w.seats[2].score, 0);
});

test('az asztal a peremtől távol szórja a cseppjeit, ezért körbecsúszni éhezés', () => {
  const g = game(6, 4);
  g.run(SECONDS, () => { for (const n of g.r.drops) if (n && dropKind(n) === FREE) assert.ok(Math.abs(dropX(n)) <= HALF_X - INSET + 0.11 && Math.abs(dropZ(n)) <= HALF_Z - INSET + 0.11); });
});

test('szemből mindketten meghalnak, egymás mellett senki, a saját csík és a perem nem bánt', () => {
  let g = game(2, 2, 2); g.r.drops.fill(0);
  put(g, 0, -4, 0, Math.PI / 2); put(g, 1, 4, 0, -Math.PI / 2);
  g.run(1.2);
  assert.deepEqual(g.r.marks.slice(0, 2), ['kint', 'kint']);
  assert.equal(g.w.seats[0].score + g.w.seats[1].score >= KILL_POINTS, false);
  g = game(2, 2, 2);
  put(g, 0, -8, 0, Math.PI / 2); put(g, 1, -8, 0.95, Math.PI / 2);
  g.run(1.5);
  assert.deepEqual(g.r.marks.slice(0, 2), ['megy', 'megy']);
  g = game(3, 1, 1);
  put(g, 0, 0, 0, 0, MAX_LENGTH);
  assert.equal(g.run(12, () => { const a = g.r.s[0].angle + 0.6; g.w.setMove(0, Math.sin(a), Math.cos(a)); }).filter((e) => e.type === 'out').length, 0);
  // Elengedett karral végigcsúszik a peremen, és közben nem áll meg.
  g.w.setMove(0, 0, 0);
  let slow = 0;
  g.run(20, () => { const { x, z } = g.r.s[0]; assert.ok(Math.abs(x) <= HALF_X + 1e-6 && Math.abs(z) <= HALF_Z + 1e-6); if (Math.hypot(g.w.actors[0].vx, g.w.actors[0].vz) < 2) slow++; });
  assert.ok(slow < 45, `állt: ${slow}`);
  assert.equal(g.r.marks[0], 'megy');
});

test('egy időben elért cseppnél a távolság dönt, egyenlő távolságnál egyik szín sem nyer mindig', () => {
  const veletlen = new Set<number>();
  for (let seed = 0; seed < 16; seed++) {
    const g = game(seed, 2, 2);
    for (const kozelebb of [0, 1, null]) {
      put(g, 0, kozelebb === 0 ? -0.5 : -1, 0, 0);
      put(g, 1, kozelebb === 1 ? 0.5 : 1, 0, 0);
      noDrops(g); g.r.drops[0] = pack(0, 0, FREE);
      const e = g.w.step(DT).filter((o) => o.cue === 'pukk');
      assert.equal(e.length, 1);
      if (kozelebb === null) veletlen.add(e[0].slot);
      else assert.equal(e[0].slot, kozelebb);
    }
  }
  assert.equal(veletlen.size, 2);
});

test('a csepptől nő a csík, anélkül rövid marad, és nem nő a végtelenségig', () => {
  const g = game(4, 1, 1), all = () => g.r.drops.fill(0);
  put(g, 0, 0, 0, Math.PI / 2);
  g.run(2, all);
  assert.ok(Math.abs(g.r.trails[0].length - BASE) < 0.2);
  g.run(30, () => { g.r.drops[0] = pack(g.r.s[0].x, g.r.s[0].z, FREE); });
  assert.ok(g.r.trails[0].length > MAX_LENGTH - 1 && g.r.trails[0].length <= MAX_LENGTH);
});

test('100 mag, 2-6 bot: időben véget ér, mindenki sokat csúszik, van halál, de nem mészárlás', () => {
  let deaths = 0, seats = 0, few = 99, size = 0, step = 0;
  for (let seed = 0; seed < 100; seed++) {
    const n = [2, 3, 4, 2, 6][seed % 5], g = game(seed, n);
    const events = g.run(SECONDS + 1, () => { if (g.r.t > 5) few = Math.min(few, g.r.drops.filter(Boolean).length); if (step++ % 60 === 0) size = Math.max(size, JSON.stringify(g.r.state()).length); });
    assert.ok(g.w.done);
    for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.vx, f.vz, f.angle].every(Number.isFinite));
    if (n < 4) continue;
    deaths += events.filter((e) => e.type === 'out').length; seats += n;
  }
  const each = deaths / seats;
  assert.ok(each > 1 && each < 6, `halál fejenként: ${each}`);
  assert.ok(few >= 10, `a legkevesebb csepp: ${few}`);
  assert.ok(size < 800, `állapot: ${size}`);
});

test('egy figyelmes ember megnyerheti 3 bot ellen, aki hozzá sem ér, szinte soha', () => {
  const human: Temper = { look: 0.2, delay: 0.24, reach: 4.6, slip: 0.1, daze: 0.02, greed: 1.3, hunt: 0 };
  const wins = (active: boolean) => {
    let won = 0;
    for (let seed = 0; seed < 30; seed++) {
      const g = game(seed + 900, 4, 1), rng = new Rng(seed);
      let next = 0, at = Infinity, plan = 0;
      g.run(SECONDS + 1, () => {
        if (!active || !g.r.deadly(0)) return;
        if (g.r.t >= at) { g.w.setMove(0, Math.sin(plan), Math.cos(plan)); at = Infinity; }
        if (g.r.t < next || at < Infinity) return;
        plan = choose(g.r, 0, dropAim(g.r, 0), human) + rng.range(-1, 1) * human.slip;
        next = g.r.t + human.look; at = g.r.t + human.delay;
      });
      const mine = g.w.seats[0].score;
      if (g.w.seats.slice(1, 4).every((s) => s.score < mine)) won++;
    }
    return won / 30;
  };
  const good = wins(true), idle = wins(false);
  assert.ok(good > 0.2 && good < 0.7, `figyelmes: ${good}`);
  assert.ok(idle < 0.05, `tétlen: ${idle}`);
});

test('nem elég vakon enni: aki sosem kerül ki senkit, nem jár jobban a botoknál', () => {
  let won = 0;
  for (let seed = 0; seed < 40; seed++) {
    const g = game(seed + 300, 4, 1);
    let k = 0;
    g.run(SECONDS + 1, () => { if (k++ % 10) return; const a = dropAim(g.r, 0); g.w.setMove(0, Math.sin(a), Math.cos(a)); });
    const [mine, ...rest] = g.w.seats.slice(0, 4).map((s) => s.score);
    if (mine > Math.max(...rest)) won++;
  }
  assert.ok(won < 40 * 0.45, `${won} / 40`);
});

test('ki-be lépő játékosok, össze-vissza bemenet: nincs NaN, és mindig véget ér', () => {
  for (let seed = 0; seed < 15; seed++) {
    const g = game(seed, 6, 6), r = new Rng(seed * 31 + 7);
    g.run(SECONDS + 1, () => {
      const slot = r.int(0, 5);
      if (r.chance(0.08)) g.w.setMove(slot, r.range(-1, 1), r.range(-1, 1));
      if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
      if (r.chance(0.004)) g.w.resetSlot(slot);
      if (r.chance(0.003)) g.w.seats[slot].out = true;
      for (const f of g.w.snapshot()) assert.ok([f.x, f.y, f.z, f.vx, f.vz, f.angle].every(Number.isFinite) && Math.abs(f.x) < 40);
    });
    assert.ok(g.w.done);
  }
});

test('csík: a cseppeső alakot rajzol aranycseppel, és ez meccsenként más sorrendben jön', () => {
  for (const a of ALAKOK) assert.ok(a.pont.length >= 12 && a.pont.length <= 16 && a.pont.every(([x, z]) => Math.abs(x) < 2.4 && Math.abs(z) < 1.3), a.nev);
  const sorok = new Set<string>();
  for (let seed = 1; seed <= 8; seed++) {
    const w = new World(seed); w.setMode('csik'); let arany = 0, volt = false;
    while (!w.done) { const van = (w.extra() as { drops: number[] }).drops.some((n) => n && dropKind(n) === ARANY); if (van && !volt) arany++; volt = van; w.step(1 / 60); }
    assert.ok(arany >= 1, `${arany}`); sorok.add(String((w.rules as unknown as { alakok: number[] }).alakok));
  }
  assert.ok(sorok.size >= 6);
});
