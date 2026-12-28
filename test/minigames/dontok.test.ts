import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../src/server/world.ts';
import { FINAL_IDS, type LayoutId } from '../../src/shared/dontok.ts';
import { ASZ } from '../../src/minigames/donto/bot.ts';
import { neighbours, Variant } from '../../src/minigames/donto/variant.ts';
import { LAYOUTS, TRAPS } from '../../src/minigames/donto/layouts.ts';
import type { DontoState } from '../../src/minigames/donto/state.ts';
import type { Arena } from '../../src/minigames/rules.ts';
import { Board } from '../../src/game/palya.ts';
import { course } from '../../src/game/terv.ts';
import { Rng } from '../../src/game/rng.ts';
import { GOAL } from '../../src/shared/palya.ts';

const dt = 1 / 60;
function game(id: LayoutId, n: number, seed: number) {
  const w = new World(seed);
  w.finalId = id;
  w.lives.fill(6);
  w.seats.forEach((s, i) => (s.out = i >= n));
  w.setMode('donto');
  return w;
}
test('Ébredés előtt kijön a kamera, utána pörög a dob, az előző aréna kimarad', () => {
  for (const id of FINAL_IDS) {
    const rng = new Rng(8),
      p = course(rng, 'hosszu'),
      b = new Board(rng, p.rounds, p.start, p);
    b.previousFinal = id;
    b.at.fill(GOAL - 1);
    b.open([1, 2], [true, true], () => false, ['beka']);
    const stages = [];
    for (let n = 0; n < 40 && !b.done; n++) {
      stages.push(b.phase);
      b.step(40, () => false);
    }
    assert.deepEqual(stages.slice(-3), ['kijarat', 'agy', 'sorsolas']);
    assert.ok(b.done && b.over && b.state().finalDraw);
    assert.equal(b.state().offer.length, 5);
    assert.ok(!b.state().offer.includes(id) && b.state().offer.includes(b.chosen!));
  }
});
for (const id of Object.keys(LAYOUTS) as LayoutId[]) {
  test(id + ' · minden veszélynek van időben elérhető szomszédja, a hibátlan gép megússza a hajrát is', () => {
    let hit = 0,
      all = 0;
    for (let seed = 0; seed < 5; seed++) {
      const w = game(id, 6, seed);
      const { arena } = w.rules as unknown as { arena: Arena };
      const rules = new Variant(arena, id, ASZ);
      w.rules = rules;
      for (let i = 0; i < 6; i++) w.resetSlot(i);
      let last = 0;
      for (let k = 0; k < 60 * 95; k++) {
        hit += w.step(dt).filter((e) => e.type === 'hit' || e.type === 'fell').length;
        const wave = rules.state().wave!;
        if (wave.serial === last) continue;
        last = wave.serial;
        all++;
        assert.ok(wave.left >= 0.95);
        for (const j of wave.danger) assert.ok(neighbours(id, j).some((o) => !wave.danger.includes(o)));
      }
    }
    assert.ok(all > 150 && hit / all < 0.02, hit + ' találat / ' + all + ' hullám');
  });
  test(id + ' · 2–6 játékos, a tétlen és a folyton ugráló sem nyer, egyetlen győztes marad', () => {
    let duration = 0;
    for (let n = 2; n <= 6; n++) {
      const w = game(id, n, 77 + n);
      w.setBot(0, false);
      if (n > 2) w.setBot(1, false);
      let ticks = 0;
      while (!w.done && ticks < 60 * 190) {
        if (n > 2 && ticks % 10 === 0) w.rules!.press?.(1, 'jump', 0);
        w.step(dt);
        ticks++;
      }
      const s = w.extra() as DontoState;
      assert.ok(w.done && s.win.length === 1);
      assert.ok(s.win[0] >= (n === 2 ? 1 : 2));
      duration += ticks * dt;
    }
    assert.ok(duration / 5 > 45 && duration / 5 < 120);
  });
  test(id + ' · a hajrá sem írja felül a szavazategyenlőséget', () => {
    const w = game(id, 6, 891),
      r = w.rules as Variant;
    r.state().lives.splice(0, 6, 12, 12, 12, 12, 0, 0);
    let wave = r.state().wave!,
      ties = 0;
    for (let i = 0; i < 60 * 82 && !w.done; i++) {
      const { choices, serial } = wave;
      if (serial >= 2) {
        r.press(4, 'left');
        r.press(5, 'right');
      }
      w.step(dt);
      wave = r.state().wave!;
      if (serial >= 2 && wave.serial !== serial) {
        assert.ok(choices.includes(wave.trap));
        if (r.state().rush) ties++;
      }
    }
    assert.ok(ties >= 5);
  });
  test(id + ' · a kieső szavazata a következő veszélyt választja ki, kilépéskor törlődik', () => {
    const w = game(id, 4, 91),
      r = w.rules as Variant;
    r.state().lives[2] = 0;
    for (let i = 0; i < 60 * 9 && r.state().wave!.serial < 2; i++) w.step(dt);
    const { serial, choices } = r.state().wave!;
    assert.equal(r.controls(2)?.buttons[1].label, TRAPS[choices[1]]);
    r.press(2, 'right');
    assert.equal(r.controls(2)?.buttons[1].on, true);
    for (let i = 0; i < 60 * 6 && r.state().wave!.serial === serial; i++) w.step(dt);
    assert.equal(r.state().wave!.trap, choices[1]);
    assert.equal(r.state().szavazat[2], -1);
    r.press(2, 'left');
    w.seats[2].out = true;
    w.step(dt);
    assert.equal(r.state().lives[2], -1);
    assert.equal(r.state().szavazat[2], -1);
  });
}
