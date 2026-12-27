import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Actor, NO_MODIFIERS, TUNING } from '../../src/game/actor.ts';
import { DT, actor, floor, level, near, run } from './helpers.ts';

const flat = level();
function jumpHeight(a: Actor, l = flat, releaseAfter = Infinity): number {
  let top = a.y;
  a.jump();
  run(a, l, 1.5, (i) => { if (i === releaseAfter) a.releaseJump(); top = Math.max(top, a.y); });
  return top;
}

describe('futás', () => {
  test('a húzás irányába indul és arra néz', () => {
    for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7]]) {
      const a = actor(); a.move(x, z); run(a, flat, 0.5);
      assert.ok(a.x * x + a.z * z > 1);
      assert.ok(near(a.angle, Math.atan2(x, z)));
    }
  });
  test('gyorsan reagál: 0,1 mp alatt eléri a végsebesség 45%-át', () => {
    const a = actor(); a.move(1, 0); run(a, flat, 0.1);
    const early = a.speed; run(a, flat, 2);
    assert.ok(early > a.speed * 0.45, `${early} / ${a.speed}`);
  });
  test('elengedés után 0,5 mp alatt gyakorlatilag megáll', () => {
    const a = actor(); a.move(1, 0); run(a, flat, 1); a.move(0, 0); run(a, flat, 0.5);
    assert.ok(a.speed < 0.3);
  });
  test('átlósan sem gyorsabb', () => {
    const a = actor(), b = actor(); a.move(1, 0); b.move(1, 1); run(a, flat, 1); run(b, flat, 1);
    assert.ok(near(a.speed, b.speed, 1e-6));
  });
  test('félig húzott joystick lassabb', () => {
    const a = actor(), b = actor(); a.move(1, 0); b.move(0.5, 0); run(a, flat, 1); run(b, flat, 1);
    assert.ok(near(b.speed / a.speed, 0.5, 0.05));
  });
  test('a túl nagy és a hibás bemenet ártalmatlan', () => {
    const a = actor(), b = actor(); a.move(1, 0); b.move(1e9, 0); run(a, flat, 1); run(b, flat, 1);
    assert.ok(near(a.x, b.x));
    for (const [x, z] of [[NaN, 0], [Infinity, 1], [0, -Infinity]]) {
      const c = actor(); c.move(x, z); run(c, flat, 0.5); assert.equal(c.x, 0); assert.equal(c.z, 0);
    }
  });
});

describe('ugrás', () => {
  test('felugrik, ugyanoda érkezik, és jelzi', () => {
    const a = actor(); const h = jumpHeight(a);
    assert.ok(h > 1.8 && h < 3, `magasság ${h}`);
    assert.equal(a.y, 0); assert.ok(a.grounded);
    assert.deepEqual(a.drainEvents(), ['jump', 'land']);
    assert.deepEqual(a.drainEvents(), []);
  });
  test('0,9 mp-nél rövidebb ideig van levegőben', () => {
    const a = actor(); a.jump(); a.step(DT, flat); let t = 0;
    while (!a.grounded && t < 5) { a.step(DT, flat); t += DT; }
    assert.ok(t < 0.9, String(t));
  });
  test('rövid nyomás kisebb ugrás', () => assert.ok(jumpHeight(actor(), flat, 3) < jumpHeight(actor()) * 0.7));
  test('levegőben nincs dupla ugrás', () => {
    const once = jumpHeight(actor()); const a = actor(); let top = 0; a.jump();
    run(a, flat, 0.6, (i) => { if (i === 12) a.jump(); top = Math.max(top, a.y); });
    assert.ok(near(top, once, 0.01));
  });
  test('földet érés előtt kicsivel megnyomva is ugrik', () => {
    const a = actor(0, 0, 2); a.grounded = false; let pressed = false;
    run(a, flat, 1, () => { if (!pressed && a.y < 0.8) { a.jump(); pressed = true; } });
    assert.equal(a.drainEvents().filter((e) => e === 'jump').length, 1);
  });
  test('túl korai nyomás nem ragad be', () => {
    const a = actor(0, 0, 8); a.grounded = false; a.jump(); run(a, flat, 2);
    assert.ok(!a.drainEvents().includes('jump'));
  });
  test('peremről lelépve rövid ideig még ugorhat, később már nem', () => {
    for (const [frames, expected] of [[3, true], [15, false]] as const) {
      const l = { blocks: [{ ...floor, w: 2, d: 2 }], killY: -14 };
      const a = actor(1.1, 0); a.step(DT, l); a.drainEvents();
      assert.equal(a.grounded, false);
      for (let i = 1; i < frames; i++) a.step(DT, l);
      a.jump(); a.step(DT, l);
      assert.equal(a.drainEvents().includes('jump'), expected, `${frames} képkocka`);
    }
  });
  test('levegőben irányítható, de kevésbé', () => {
    const a = actor(), b = actor(); a.jump(); a.step(DT, flat); b.step(DT, flat);
    a.move(1, 0); b.move(1, 0); run(a, flat, 0.15); run(b, flat, 0.15);
    assert.ok(a.x > 0.05 && a.x < b.x * 0.7);
  });
  test('kábultan nem ugrik', () => { const a = actor(); a.stun = 1; a.jump(); run(a, flat, 0.5); assert.equal(a.y, 0); });
});

describe('vetődés', () => {
  test('nézési irányba lő, és van várakozási ideje', () => {
    const a = actor(); a.angle = Math.PI / 2;
    assert.equal(a.dash(), true); assert.equal(a.dash(), false);
    run(a, flat, 0.3); assert.ok(a.x > 1.5 && near(a.z, 0, 1e-6));
    run(a, flat, TUNING.dashCooldown); assert.equal(a.dash(), true);
  });
  test('azonnal a joystick irányába fordul', () => { const a = actor(); a.move(-1, 0); a.dash(); assert.ok(a.vx < -10); });
  test('kábultan nem vetődik', () => { const a = actor(); a.stun = 0.2; assert.equal(a.dash(), false); });
  test('gyorsabb a futásnál, de a futás nem tartja fenn', () => {
    const a = actor(); a.move(1, 0); run(a, flat, 1); const running = a.speed;
    a.dash(); assert.ok(a.speed > running * 1.7); run(a, flat, 1); assert.ok(near(a.speed, running, 0.1));
  });
});

describe('talaj és fal', () => {
  test('falon nem megy át, vetődve sem', () => {
    const l = level({ shape: 'box', x: 5, z: 0, w: 0.6, d: 20, top: 5, height: 5 });
    const a = actor(); a.mods.dash = 1.7; a.move(1, 0);
    run(a, l, 3, () => { a.dash(); assert.ok(a.x <= 4.7 - a.radius + 1e-6); });
  });
  test('ferdén nekifutva végigcsúszik a falon', () => {
    const l = level({ shape: 'box', x: 5, z: 0, w: 1, d: 100, top: 5, height: 5 });
    const a = actor(3); a.move(0.7, 0.7); run(a, l, 1); assert.ok(a.z > 3);
  });
  test('kerek oszlopba sem szorul bele', () => {
    const l = level({ shape: 'disc', x: 4, z: 0.1, r: 1.5, top: 5, height: 5 });
    const a = actor(); a.move(1, 0);
    run(a, l, 3, () => assert.ok(Math.hypot(a.x - 4, a.z - 0.1) >= 1.5 + a.radius - 0.02));
  });
  test('dobozra felugrik, alacsony küszöbre magától fellép', () => {
    const box = level({ shape: 'box', x: 4, z: 0, w: 4, d: 4, top: 1.5, height: 1.5 });
    const a = actor(); a.move(1, 0); run(a, box, 1); assert.equal(a.y, 0);
    a.jump(); run(a, box, 0.45); a.move(0, 0); run(a, box, 1); assert.equal(a.y, 1.5);
    const step = level({ shape: 'box', x: 4, z: 0, w: 4, d: 4, top: 0.25, height: 0.25 });
    const b = actor(); b.move(1, 0); run(b, step, 0.55); assert.equal(b.y, 0.25);
  });
  test('gyors eséskor sem esik át vékony padlón', () => {
    const thin = { blocks: [{ ...floor, height: 0.05 }], killY: -14 };
    for (let h = 20; h < 21; h += 0.07) { const a = actor(0, 0, h); a.grounded = false; run(a, thin, 3); assert.equal(a.y, 0); }
  });
  test('futószalag sodorja, felugorva elhagyja', () => {
    const belt = { blocks: [{ ...floor, flow: { x: 3, z: 0 } }], killY: -14 };
    const a = actor(); run(a, belt, 1); assert.ok(near(a.x, 3, 0.01));
  });
  test('padló nélkül leesik, a végsebesség korlátos', () => {
    const a = actor(); run(a, { blocks: [], killY: -14 }, 3); assert.ok(a.y < -14); assert.ok(a.vy >= -TUNING.maxFall);
  });
});

describe('lökés és módosítók', () => {
  test('kétszeres tömeg fele akkora lökést kap', () => {
    const a = actor(), b = actor(); b.mods.mass = 2; a.push(10, 0, 0); b.push(10, 0, 0);
    assert.ok(near(b.vx, a.vx / 2));
  });
  test('kábulás alatt nem irányítható, utána igen', () => {
    const a = actor(); a.push(0, 0, 0, 0.3); a.move(1, 0); run(a, flat, 0.25); assert.equal(a.x, 0); run(a, flat, 0.5); assert.ok(a.x > 0.5);
  });
  test('minden módosító a várt irányba hat', () => {
    const base = actor(); base.move(1, 0); run(base, flat, 1);
    const fast = actor(); fast.mods.speed = 1.3; fast.move(1, 0); run(fast, flat, 1); assert.ok(fast.x > base.x);
    const high = actor(); high.mods.jump = 1.3; assert.ok(jumpHeight(high) > jumpHeight(actor()) * 1.5);
    const icy = actor(), normal = actor();
    icy.mods.grip = 0.3;
    for (const a of [icy, normal]) { a.vx = 8; run(a, flat, 0.5); }
    assert.ok(icy.x > normal.x * 1.5, 'csúszkál');
    const big = actor(); big.mods.size = 1.5; assert.ok(big.radius > TUNING.radius && big.height > TUNING.height);
  });
  test('a módosítók nem szivárognak át más játékosra', () => {
    const a = new Actor(); a.mods.speed = 9; assert.equal(new Actor().mods.speed, 1); assert.equal(NO_MODIFIERS.speed, 1);
  });
  test('visszahelyezés mindent alaphelyzetbe állít', () => {
    const a = actor(); a.dash(); a.push(5, 5, 5, 2); a.jump(); a.place(1, 0, 2);
    assert.deepEqual([a.x, a.y, a.z, a.speed, a.vy, a.stun], [1, 0, 2, 0, 0, 0]);
    a.drainEvents(); run(a, flat, 0.2); assert.deepEqual(a.drainEvents(), []); assert.ok(a.dashReady);
  });
});
