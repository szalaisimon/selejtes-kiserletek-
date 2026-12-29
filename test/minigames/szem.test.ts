import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUFFER, FEINT, JUMP, RUSH, TIMING, type Szem } from '../../src/minigames/szem/rules.ts';
import { ALMOS, FULL, GYOGY, IDEGES, SIMA, type Eye, type SzemState } from '../../src/minigames/szem/state.ts';
import { Rng } from '../../src/game/rng.ts';
import { World } from '../../src/server/world.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';

const DT = 1 / 60;
/** Az első `humans` hely ember, a többi bot, `players` fölött üres. */
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'szem');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.step(DT);
  const r = w.rules as Szem;
  return { w, r, get s(): SzemState { return r.state(); } };
}
type Game = ReturnType<typeof game>;
function until(g: Game, ok: (s: SzemState) => boolean, each?: () => void): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 70 * 60; i++) { if (g.w.done || ok(g.s)) return events; each?.(); events.push(...g.w.step(DT)); }
  assert.fail('nem jött el');
}
const flying = (e: Eye) => e.phase === 'repul';
/** A célpont `lead` mp-cel a becsapódás előtt ugrik. `null`: nem ugrik. Visszaadja, ki volt, és mi lett a szemmel. */
function header(g: Game, lead: number | null): { slot: number; eye: Eye; before: Eye } {
  until(g, (s) => flying(s.eyes[0]));
  const before = g.s.eyes[0], slot = before.to;
  if (lead !== null) { until(g, (s) => s.eyes[0].t >= before.len - lead); g.w.press(slot, 'tap', 1); }
  until(g, (s) => s.eyes[0].phase !== 'repul' || s.eyes[0].from !== before.from || s.eyes[0].x0 !== before.x0);
  return { slot, eye: g.s.eyes[0], before };
}
/** Egy ember találati aránya: `press` dönti el lépésenként, nyom-e. */
function rate(press: (rng: Rng) => (own: Eye | undefined, t: number) => boolean, players: number): number {
  let hit = 0, all = 0;
  for (let seed = 0; seed < 60; seed++) {
    const g = game(seed + 900, players, 1), go = press(new Rng(seed)); let t = 0, last = g.s.eyes;
    until(g, () => g.w.done, () => {
      const now = g.s.eyes;
      last.forEach((e, i) => { if (flying(e) && e.to === 0 && (now[i].phase !== 'repul' || now[i].x0 !== e.x0 || now[i].from !== e.from)) { all++; if (flying(now[i]) && now[i].from === 0) hit++; if (now[i].from === -2) all--; } });
      last = now;
      if (go(now.find((e) => e.to === 0 && flying(e)), t += DT)) g.w.press(0, 'tap', 1);
    });
  }
  return hit / all;
}

describe('szemdekázás', () => {
  test('felfelé menet továbbfejeli, állva vagy lefelé esve lenyeli', () => {
    for (const lead of [0.03, 0.1, 0.18]) { const { slot, eye } = header(game(1, 4, 4), lead); assert.equal(eye.phase, 'repul'); assert.equal(eye.from, slot); assert.notEqual(eye.to, slot); }
    for (const lead of [null, 0.6, 0.9]) { const { slot, eye } = header(game(1, 4, 4), lead); assert.equal(eye.phase, 'nyel', `${lead}`); assert.equal(eye.to, slot); }
    assert.equal(header(game(1, 4, 4), -0.04).eye.phase, 'repul', 'a késést kicsit elengedi');
  });
  test('a csúcson adott fejes gyors és lapos, a késői magas és lassú', () => {
    const bomb = header(game(1, 4, 4), 0.42).eye, lob = header(game(1, 4, 4), 0.02).eye;
    assert.ok(bomb.q > 0.65 && lob.q < 0.2, `${bomb.q} ${lob.q}`); assert.ok(bomb.len < lob.len * 0.75 && bomb.rise < lob.rise * 0.6);
  });
  test('az elején legalább 0,8 mp van minden szemre, és egy embert egyszerre csak egy szem kap', () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = game(seed, 3 + (seed % 4)); let t = 0, two = false;
      until(g, () => false, () => {
        t += DT;
        const live = g.s.eyes.filter((e) => flying(e) || e.phase === 'cso');
        if (live.length > 1) { two = true; assert.notEqual(live[0].to, live[1].to); }
        for (const e of live) { assert.ok(!['ures', 'ki'].includes(g.s.pose[e.to]) || flying(e)); if (flying(e) && t < 3) assert.ok(e.len >= 0.8, `${e.len}`); }
      });
      assert.ok(two);
    }
  });
  test('aki vakon nyomkod, legfeljebb 40%-ot talál, aki időzít, 92%-ot', () => {
    for (const players of [2, 4, 6]) {
      const mash = rate((rng) => { let next = 0; return (_, t) => { if (t < next) return false; next = t + rng.range(0.07, 0.18); return true; }; }, players);
      const slow = rate((rng) => { let next = 0; return (_, t) => { if (t < next) return false; next = t + rng.range(0.3, 0.8); return true; }; }, players);
      const good = rate((rng) => { let key = 0, at = 0; return (e) => { if (!e) return false; if (key !== e.x0 + e.len) { key = e.x0 + e.len; at = e.len - 0.13 + 0.055 * (rng.range(-1, 1) + rng.range(-1, 1)); } if (e.t < at) return false; at = 99; return true; }; }, players);
      assert.ok(mash <= 0.4 && slow <= 0.45, `${players}: ${mash} ${slow}`); assert.ok(good >= 0.92, `${players}: ${good}`);
    }
  });
  test('200 mag, 2-6 fő: véget ér, egy marad talpon, a kiesett keveset vár, a pont a sorrend', () => {
    let total = 0, wait = 0, tie = 0, alone = 0;
    for (let seed = 0; seed < 200; seed++) {
      const g = game(seed, 2 + (seed % 5)); let t = 0, first = Infinity;
      const events = until(g, () => false, () => { t += DT; if (first === Infinity && g.s.pose.includes('ki')) first = t; if (seed < 10) assert.ok(JSON.stringify(g.s).length < 560); });
      assert.ok(g.w.done && t < TIMING.limit + TIMING.end + 0.2 && t < 60 && t - Math.min(first, t) < 31, `${seed}: ${t} ${first}`);
      wait += t - Math.min(first, t); if (g.s.win.length > 1) tie++; if (g.s.pose.filter((p) => p !== 'ures' && p !== 'ki').length === 1) alone++; assert.ok(g.s.win.every((i) => g.s.pose[i] !== 'ki'), 'a győztes a kihirdetés alatt kidőlt');
      const outs = events.filter((e) => e.type === 'out').map((e) => e.slot), scores = g.w.seats.map((s) => s.score);
      outs.forEach((slot, n) => { assert.ok(scores[slot] === n || scores[slot] === n - 1, 'aki egyszerre dől ki, holtversenyes'); assert.equal(g.s.eaten[slot], FULL); });
      assert.ok(g.s.win.length && g.s.win.every((i) => scores[i] === Math.max(...scores))); assert.ok(g.w.actors.every((a) => Number.isFinite(a.x + a.y + a.angle)));
      total += t;
    }
    assert.ok(total / 200 > 36 && total / 200 < 52, `${total / 200}`); assert.ok(wait / 200 < 16, `${wait / 200}`);
    assert.ok(alone >= 196 && tie <= 2, `${alone} ${tie}`); // A javítás előtt a meccsek kétharmadát egy láthatatlan óra vágta el.
  });
  test('kilépő célpont helyett másnak megy, a beülő nem kap előnyt', () => {
    const g = game(8, 5);
    until(g, (s) => Math.max(...s.eaten) > 0 && flying(s.eyes[0]));
    const gone = g.s.eyes[0].to; g.w.seats[gone].out = true; g.w.step(DT);
    assert.notEqual(g.s.eyes[0].to, gone); assert.equal(g.s.pose[gone], 'ures');
    const worst = Math.min(FULL - 1, Math.max(...g.s.eaten.filter((_, i) => i !== gone)));
    g.w.resetSlot(gone); g.w.step(DT); assert.equal(g.s.eaten[gone], worst); assert.equal(g.s.pose[gone], 'all');
    until(g, () => false); assert.ok(g.w.done);
  });
  test('mellé ugrás után hosszabban áll, mint fejelés után', () => { assert.ok(JUMP.miss > JUMP.land * 3); });
  test('az érkezés végén kicsit korai nyomás nem vész el, a nagyon korai igen', () => {
    for (const [early, jumps] of [[BUFFER - 0.03, true], [BUFFER + 0.1, false]] as const) {
      const g = game(3, 4, 4); g.w.press(0, 'tap', 1);
      for (let t = 0; t < JUMP.air + JUMP.miss - early; t += DT) g.w.step(DT);
      assert.equal(g.s.pose[0], 'szedul'); g.w.press(0, 'tap', 2);
      for (let t = 0; t < early + 0.05; t += DT) g.w.step(DT);
      assert.equal(g.s.pose[0], jumps ? 'ugrik' : 'all', `${early}`);
    }
  });
  test('aki tökéletesen időzít, a hajráig sosem nyel, 2-6 fővel sem', () => {
    for (let seed = 0; seed < 40; seed++) {
      const n = 2 + (seed % 5), g = game(seed + 50, n, 1);
      until(g, () => g.r.tension === 1, () => { const e = g.s.eyes.find((q) => flying(q) && q.to === 0 && q.csel < 0); if (e && e.t >= e.len - 0.12) g.w.press(0, 'tap', 1); });
      assert.equal(g.s.eaten[0], 0, `${seed}`); assert.notEqual(g.s.pose[0], 'nyel', `${seed}`);
    }
  });
  test('a csel: előbb az új célra sandít, aztán a levegőből hozzá megy, és marad ideje ugrani', () => {
    let turns = 0;
    for (let seed = 0; seed < 30; seed++) {
      const g = game(seed, 4); let t = 0, last = g.s.eyes;
      until(g, () => g.r.tension === 1, () => {
        t += DT; const now = g.s.eyes;
        now.forEach((e, i) => { const b = last[i]; if (e.csel >= 0) assert.ok(t > FEINT.from && e.csel !== e.to); if (flying(e) && e.from === -2 && (b.from !== -2 || b.x0 !== e.x0)) { turns++; assert.equal(e.to, b.csel); assert.ok(b.t >= 0.25 && e.len > 0.55 && Math.abs(e.y0 - b.y0) < 6, `${b.t} ${e.len}`); } });
        last = now;
      });
    }
    assert.ok(turns > 15, `${turns}`);
  });
  test('öt-hat főnél három szem repül, háromnál legfeljebb kettő, párbajnál új már nem jön', () => {
    for (const [n, most] of [[2, 1], [3, 2], [4, 2], [5, 3], [6, 3]]) {
      let top = 0;
      for (let seed = 0; seed < 12; seed++) { const g = game(seed, n); until(g, () => false, () => { top = Math.max(top, g.s.eyes.filter((e) => flying(e) || e.phase === 'cso').length); }); }
      assert.equal(top, most, `${n} fő`);
    }
  });
  test('a hajrában egyre gyorsabb, és egyszer megszólal a gong', () => {
    const g = game(5, 4, 0); let start = 0, t = 0, late = 9;
    const events = until(g, () => false, () => { t += DT; if (!start && g.r.tension === 1) start = t; if (start && t > start + 6) for (const e of g.s.eyes) if (flying(e)) late = Math.min(late, e.len); });
    assert.ok(start > 0 && start <= RUSH.latest + 0.1); assert.equal(events.filter((e) => e.slot === -1 && e.cue === 'ding').length, 1);
    assert.ok(late === 9 || late < 0.8);
  });
});

test('szemdekázás: az első szem sima, utána álmos, ideges és gyógyszem is jön, és aki a gyógyszemet eltalálja, kiköp egyet', () => {
  const volt = new Set<number>(); let gyogyult = 0;
  for (let seed = 0; seed < 40; seed++) {
    const g = game(seed, 4); let elso = -1, elott = g.s;
    until(g, () => false, () => {
      const s = g.s; for (const e of s.eyes) if (e.phase === 'cso') { if (elso < 0) elso = e.fajta; volt.add(e.fajta); }
      s.eaten.forEach((n, i) => { if (n < elott.eaten[i]) { gyogyult++; assert.equal(n, elott.eaten[i] - 1); assert.ok(elott.eyes.some((e) => e.fajta === GYOGY && e.to === i)); } });
      elott = s;
    });
    assert.equal(elso, SIMA);
  }
  assert.deepEqual([...volt].sort(), [SIMA, ALMOS, IDEGES, GYOGY]); assert.ok(gyogyult > 5, `${gyogyult}`);
});
