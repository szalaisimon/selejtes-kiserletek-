import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../../src/game/rng.ts';
import { GRACE, TRIPS, type Lift } from '../../src/minigames/lift/rules.ts';
import { SCOLD, SCOLD_LENGTH } from '../../src/minigames/lift/state.ts';
import { World } from '../../src/server/world.ts';
import { MODES } from '../../src/shared/modes.ts';
import type { WorldEvent } from '../../src/shared/protocol.ts';
import { World as Vilag } from '../../src/server/world.ts';
import { JARATOK, type LiftState as Li } from '../../src/minigames/lift/state.ts';

const DT = 1 / 60;
/** `humans` ember (0-tól), a többi hely bot, `players` fölött üres. */
function game(seed: number, players = 4, humans = 0) {
  const w = new World(seed, 'lift');
  w.seats.forEach((s, i) => { s.out = i >= players; if (i < humans) w.setBot(i, false); });
  w.setMode('lift');
  return { w, r: () => w.rules as Lift, state: () => (w.rules as Lift).state(), hold: (slot: number, on = true) => (on ? w.press(slot, 'hold', 1) : w.release(slot, 'hold')) };
}
type Game = ReturnType<typeof game>;
/** Addig léptet, amíg a feltétel nem teljesül. */
function until(g: Game, ok: (s: ReturnType<Lift['state']>) => boolean): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < 60 * 60; i++) { if (ok(g.state())) return events; events.push(...g.w.step(DT)); }
  assert.fail('nem jött el');
}
function finish(g: Game, each?: (s: ReturnType<Lift['state']>) => void): number {
  for (let i = 1; i <= 60 * 70; i++) { each?.(g.state()); g.w.step(DT); if (g.w.done) return i / 60; }
  assert.fail('nem ért véget');
}
const scores = (g: Game) => g.w.seats.map((s) => s.score);

describe('lift: szabályok', () => {
  test('zajban lapul a has, csendben lebukik, és félig visszafúvódik', () => {
    const g = game(1, 4, 4);
    g.hold(0); until(g, (s) => s.phase === 'csend');
    const flat = g.state().belly[0];
    assert.ok(flat < 0.85 && g.state().belly[1] === 1, String(flat));
    const events = until(g, (s) => s.phase === 'szidas');
    assert.deepEqual(events.filter((e) => e.type === 'out'), [{ type: 'out', slot: 0, cue: 'puki' }]);
    assert.deepEqual(g.state().caught, [0]);
    // A büntetés nem egyszerre jön, hanem a szidás alatt, látható löketekben.
    const steps = new Set<number>(), low = g.state().belly[0];
    until(g, (s) => { if (s.phase === 'szidas') steps.add(s.belly[0]); return s.phase !== 'szidas'; });
    assert.equal(steps.size, 1 + SCOLD.pumps.length); assert.ok(low <= flat && Math.abs(g.state().belly[0] - (1 + low) / 2) < 0.03);
  });
  test('a zaj vége után kicsivel elengedni még jó, később lenyomni már nem', () => {
    for (const [late, caught] of [[GRACE - 0.04, 0], [GRACE + 0.04, 1]]) {
      const g = game(2, 4, 4);
      g.hold(0); until(g, (s) => (s.phase === 'csend' && s.t >= late) || s.phase === 'szidas'); g.hold(0, false);
      until(g, (s) => s.phase !== 'csend'); assert.equal(g.state().caught.length, caught);
    }
    const g = game(2, 4, 4);
    until(g, (s) => s.phase === 'csend' && s.t > 0.3); g.hold(2); g.w.step(DT); assert.deepEqual(g.state().caught, [2]);
  });
  test('amíg valakit leszidnak, senki sem ereszthet és mást sem kapnak el: a többi nevethet, aztán új csend nélkül indul a lift', () => {
    const g = game(3, 4, 4), label = (slot: number) => g.w.controls(slot).buttons.map((b) => b.label).join();
    assert.equal(label(0), 'ERESZD!'); g.hold(0); until(g, (s) => s.phase === 'szidas');
    const { belly, floor } = g.state(); assert.equal(label(0), 'LEBUKTÁL!'); assert.equal(label(1), 'NEVESS!');
    g.w.step(DT); g.hold(1); g.w.step(DT); assert.deepEqual(g.state().laugh, [1]);
    const events = until(g, (s) => { if (s.phase === 'szidas') { assert.deepEqual(s.caught, [0]); assert.ok(s.gas.every((x) => x === 0)); assert.deepEqual(s.belly.slice(1), belly.slice(1)); assert.equal(s.loud, 0); assert.equal(g.r().tension, null); } return s.phase !== 'szidas'; });
    assert.ok(!events.some((e) => e.type === 'out')); assert.equal(g.state().phase, 'megy'); assert.equal(g.state().floor, floor); assert.equal(label(0), 'ERESZD!'); assert.deepEqual(g.state().laugh, []);
    // Aki nyomva hagyta a gombot, az a zajban azonnal ereszt tovább, a volt lebukó is.
    g.w.step(DT); assert.ok(g.state().gas[0] > 0 && g.state().gas[1] > 0 && g.state().gas[2] === 0);
  });
  test('ha többen buknak le egyszerre, mindegyik ugyanabban a jelenetben kapja meg, és egy megállásnál csak egyszer lehet lebukni', () => {
    const g = game(5, 5, 5); for (const i of [0, 2, 4]) g.hold(i);
    let scenes = 0, stops = 0, was = ''; finish(g, (s) => { if (s.phase === 'szidas' && was !== 'szidas') { scenes++; assert.deepEqual(s.caught, [0, 2, 4]); } if (s.phase === 'csend' && was !== 'csend') { stops++; assert.notEqual(was, 'szidas'); } was = s.phase; });
    assert.ok(scenes >= 5 && scenes === stops, `${scenes} jelenet, ${stops} megállás`);
  });
  test('a menet végén annyi pont jár, ahány társadnál laposabb vagy, a legnagyobb has repül', () => {
    const g = game(4, 4, 4);
    until(g, (s) => s.phase === 'csend' && s.floor === 0 && s.t > 0.2);
    (g.r() as unknown as { belly: number[] }).belly = [0.5, 0.1, 0.9, 0.5, -1, -1];
    until(g, (s) => s.phase === 'repul'); assert.deepEqual(g.state().caught, [2]);
    until(g, (s) => s.round === 1); assert.deepEqual(scores(g), [1, 3, 0, 1, 0, 0]);
    assert.deepEqual(g.state().belly, [1, 1, 1, 1, -1, -1]);
  });
  test('a második menet előtt DUPLA!, 3, 2, 1, RAJT, és addig a nyomás nem számít', () => {
    const g = game(6, 4, 4), seen: (number | null)[] = [];
    until(g, (s) => { const c = g.r().count; if (s.round === 0) assert.equal(c, null); return s.round === 1; });
    g.hold(0);
    until(g, (s) => { const c = g.r().count; if (seen.at(-1) !== c) seen.push(c); if (s.phase === 'be') assert.equal(s.belly[0], 1); return s.phase === 'megy' && c === null; });
    assert.deepEqual(seen.filter((c) => c !== null), [4, 3, 2, 1, 0]);
    assert.ok(g.state().belly[0] < 1);
  });
  test('hajszálon múlt: aki a csendben, de még a türelmi időn belül engedte el, afelé kapja a fejét az ellenőr', () => {
    for (const [at, near] of [[GRACE * 0.75, 3], [0, -1]] as const) {
      const g = game(2, 4, 4); g.hold(3); until(g, (s) => (at ? s.phase === 'csend' && s.t >= at : s.loud < 0.05 && s.phase === 'megy' && s.t > 1)); g.hold(3, false);
      until(g, (s) => s.phase === 'csend' && s.t > GRACE + 0.05); assert.equal(g.state().near, near); assert.deepEqual(g.state().caught, []);
      until(g, (s) => s.phase !== 'csend'); assert.equal(g.state().near, -1);
    }
  });
  test('minden megállásnál gyorsabban hal el a zaj, de az elengedésre mindig marad legalább 0,4 mp', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = game(seed, 4, 4), len: number[][] = [[], []]; let from = 0, clock = 0, was = 1;
      finish(g, (s) => { clock += DT; if (s.phase === 'megy' && s.loud >= 0.6) from = clock; if (s.phase === 'csend' && was > 0) len[s.round].push(clock - from + GRACE); was = s.phase === 'csend' ? 0 : 1; });
      for (const l of len) { assert.ok(l.length >= 3 && l.at(-1)! < l[0], l.join()); assert.ok(l.every((t) => t > 0.4), l.join()); }
    }
  });
  test('ha senki sem ereszt, mindenki kirepül, és senki sem kap pontot, 2 és 6 fővel is', () => {
    for (const n of [2, 6]) { const g = game(9, n, n); until(g, (s) => s.phase === 'repul'); assert.equal(g.state().caught.length, n); finish(g); assert.ok(scores(g).every((p) => p === 0)); }
  });
  test('a zaj magától is mindig látható előjellel áll le', () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = game(seed); let before = 1;
      finish(g, (s) => { if (s.phase === 'csend' && s.t < DT * 1.5) assert.ok(before < 0.1, `${seed}: ${before}`); before = s.loud; });
    }
  });
});

describe('lift: teljes játék', () => {
  test('botokkal, 2-6 fővel mindig véget ér, és van, aki lebukik', () => {
    let busts = 0, longest = 0, sum = 0;
    for (let seed = 0; seed < 100; seed++) {
      const g = game(seed, 2 + (seed % 5)); let rounds = 0, before = '';
      const seconds = finish(g, (s) => { if (s.phase === 'be' && before !== 'be') rounds++; if (s.phase === 'szidas' && before !== 'szidas') busts++; before = s.phase; });
      assert.equal(rounds, TRIPS.length); longest = Math.max(longest, seconds); sum += seconds;
      assert.ok(g.w.seats.every((s) => !s.out || s.score === 0));
    }
    assert.ok(longest < 57 && sum / 100 < 49, `${longest} ${sum / 100}`);
    assert.ok(busts > 150 && busts < 700, String(busts));
  });
  test('a tétlen ember veszít, a mindig nyomó is; aki a zajra figyel, az az esetek harmadában megnyer egy menetet', () => {
    const N = 120;
    const play = (want: (s: ReturnType<Lift['state']>) => boolean) => {
      let wins = 0;
      for (let seed = 0; seed < N; seed++) {
        const g = game(seed + 500, 4, 1), r = new Rng(seed); let held = false, delay = 0.35, first = 0;
        finish(g, (s) => {
          if (want(s) === held) delay = r.range(0.33, 0.53); else if ((delay -= DT) <= 0) { held = !held; g.hold(0, held); }
          if (s.round === 0) first = g.w.seats[0].score;
        });
        for (const own of [first, (g.w.seats[0].score - first) / 2]) if (own === 3) wins++;
      }
      return wins / (N * 2);
    };
    const idle = play(() => false), always = play(() => true);
    const normal = play((s) => s.phase === 'megy' && s.loud > 0.7);
    assert.equal(idle + always, 0); assert.ok(normal > 0.18 && normal < 0.5, String(normal));
  });
  test('ha mindenki folyton nyomja, akkor is befejeződik, mielőtt az időkorlát elvágná', () => {
    const limit = MODES.find((m) => m.id === 'lift')!.seconds;
    for (let seed = 0; seed < 60; seed++) { const g = game(seed, 2 + seed % 5, 6); for (let i = 0; i < 6; i++) g.hold(i); let up = 0; assert.ok(finish(g, () => { if (++up % 97 === 0) for (let i = 0; i < 6; i++) { g.hold(i, false); g.hold(i); } }) < limit - 3); }
  });
  test('véletlen bemenet, ki-be lépő játékosok: nincs NaN, és mindig véget ér', () => {
    for (let seed = 0; seed < 25; seed++) {
      const g = game(seed, 6, 6), r = new Rng(seed * 31 + 7);
      finish(g, (s) => {
        const slot = r.int(0, 5);
        if (r.chance(0.1)) g.hold(slot, r.chance(0.6));
        if (r.chance(0.01)) g.w.setBot(slot, r.chance(0.5));
        if (r.chance(0.005)) g.w.resetSlot(slot);
        if (r.chance(0.003)) g.w.seats[slot].out = true;
        assert.ok([...s.belly, ...s.gas, s.loud, s.t].every(Number.isFinite) && s.belly.every((b) => b === -1 || (b >= 0 && b <= 1)));
        assert.ok(s.t < SCOLD_LENGTH + 5);
      });
    }
  });
  test('azonos mag pontosan azonos játékot ad', () => { const play = () => { const g = game(42); finish(g); return scores(g).join(); }; assert.equal(play(), play()); });
});

test('lift: a két út két különböző járat, meccsenként más, és az expressz sosem az első', () => {
  const par = new Set<string>();
  for (let seed = 1; seed <= 30; seed++) {
    const w = new Vilag(seed); w.setMode('lift'); const sor: number[] = [];
    while (!w.done) { const s = w.extra() as Li; sor[s.round] = s.jarat; w.step(1 / 60); }
    assert.notEqual(sor[0], sor[1]); assert.ok(JARATOK[sor[0]].meg >= 0); par.add(sor.join());
  }
  assert.ok(par.size >= 5, `${par.size}`);
});
