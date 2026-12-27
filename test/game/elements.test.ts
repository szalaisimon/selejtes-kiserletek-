import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Actor } from '../../src/game/actor.ts';
import { Barrel, Bumper, Fan, IceField, Magnet, Mine, Saw, Spring, Vent, explode, type Ctx, type Element, type ElementEvent } from '../../src/game/elements.ts';
import { contains, groundAt } from '../../src/game/level.ts';
import { Rng } from '../../src/game/rng.ts';
import { DT, actor, floor, level } from './helpers.ts';

function setup(actors: Actor[], elements: Element[], l = level()) {
  const events: ElementEvent[] = [], struck: number[] = [];
  const c: Ctx = { dt: DT, level: l, actors, active: () => true, rng: new Rng(1), emit: (e) => events.push(e), struck: (i) => struck.push(i) };
  const run = (s: number, each?: (t: number) => void) => { for (let i = 0; i < Math.round(s * 60); i++) { each?.(i / 60); for (const a of actors) a.step(DT, l); for (const e of elements) e instanceof Barrel ? e.step(c, elements) : e.step(c); } };
  return { c, events, struck, run };
}
const types = (e: ElementEvent[]) => e.map((x) => x.type);

describe('ütköző', () => {
  test('lassú és gyors érkezést is ugyanakkorával dob vissza', () => {
    const speeds = [1, 16].map((v) => { const a = actor(-1.8); a.vx = v; const s = setup([a], [new Bumper(0, 0)]); a.move(1, 0); let out = 0; s.run(1, () => { out = Math.min(out, a.vx); }); assert.ok(s.events.length >= 1); return out; });
    assert.ok(Math.abs(speeds[0] - speeds[1]) < 1.5, speeds.join()); assert.ok(speeds[0] < -11);
  });
  test('sosem marad benne senki, közepére téve sem', () => {
    const a = actor(0, 0); setup([a], [new Bumper(0, 0)]).run(0.1); assert.ok(Math.hypot(a.x, a.z) >= Bumper.RADIUS + a.radius - 1e-6);
  });
  test('át lehet ugrani fölötte', () => { const a = actor(0, 0, 2); a.vy = 1; a.grounded = false; const s = setup([a], [new Bumper(0, 0)]); s.run(0.05); assert.equal(s.events.length, 0); });
});

describe('rugó', () => {
  test('a sima ugrásnál jóval magasabbra dob, a lendület megmarad', () => {
    const a = actor(-2); a.move(1, 0); const s = setup([a], [new Spring(0, 0)]); let top = 0; s.run(1.2, () => { top = Math.max(top, a.y); });
    assert.ok(top > 4.5, String(top)); assert.ok(a.x > 3); assert.deepEqual(types(s.events), ['launch']);
  });
  test('nehéz játékost is ugyanúgy feldob', () => { const a = actor(); a.mods.mass = 3; let top = 0; setup([a], [new Spring(0, 0)]).run(0.8, () => { top = Math.max(top, a.y); }); assert.ok(top > 4.5); });
});

describe('robbanás és hordó', () => {
  test('közel erősebb, távolabb gyengébb, hatósugáron kívül semmi', () => {
    const near = actor(1), far = actor(3.5), out = actor(4.5), s = setup([near, far, out], []);
    assert.deepEqual(explode(s.c, { x: 0, y: 0.5, z: 0 }, Barrel.BLAST), [0, 1]); assert.ok(near.vx > far.vx && far.vx > 5); assert.equal(out.vx, 0); assert.deepEqual(s.struck, [0, 1]);
  });
  test('séta nem gyújtja be, lökés igen, és a figyelmeztetés után robban', () => {
    const a = actor(-3); a.move(1, 0); const b = new Barrel(0, 0), s = setup([a], [b]); s.run(0.8); assert.equal(b.lit, false); assert.ok(b.x > 0, 'gurítható');
    const r = actor(-1.4), b2 = new Barrel(0, 0), s2 = setup([r], [b2]); r.angle = Math.PI / 2; r.dash(); s2.run(0.2); assert.ok(b2.lit); s2.run(1.2); assert.deepEqual(types(s2.events), ['warn', 'boom']); assert.equal(b2.on, false);
  });
  test('láncreakció, majd mind visszatér a helyére', () => {
    const list = [new Barrel(0, 0), new Barrel(3, 0), new Barrel(6, 0), new Barrel(20, 0)], s = setup([], list); list[0].ignite(); s.run(2);
    assert.equal(types(s.events).filter((t) => t === 'boom').length, 3); assert.equal(list[3].on, true); s.run(Barrel.RESPAWN); assert.ok(list.every((b) => b.on && !b.lit)); assert.equal(list[1].x, 3);
  });
  test('a pályáról leguruló hordó később visszatér', () => {
    const l = { blocks: [{ ...floor, w: 4, d: 4 }], killY: -14 }, a = actor(-0.8), b = new Barrel(0.6, 0), s = setup([a], [b], l); a.angle = Math.PI / 2; a.dash(); s.run(1); assert.equal(b.on, false); a.place(1.9, 0, 1.9); s.run(7); assert.ok(b.on && b.x === 0.6);
  });
});

describe('gőz, mágnes, ventilátor', () => {
  test('a fúvóka előbb figyelmeztet, csak utána dob, és van ideje elszaladni', () => {
    const a = actor(3, 0), v = new Vent(3, 0), s = setup([a], [v]); s.run(Vent.IDLE + 0.1); assert.deepEqual(types(s.events), ['warn']); assert.equal(a.y, 0);
    s.run(Vent.WARN + 0.1); assert.ok(a.y > 0.5 || a.vy > 0); assert.ok(a.vx > 0, 'kifelé sodor');
    const b = actor(3, 0), s2 = setup([b], [new Vent(3, 0)]); s2.run(6, (t) => { if (t > Vent.IDLE + 0.3) b.move(-1, 0); }); assert.equal(s2.struck.length, 0);
  });
  test('a mágnes csak bekapcsolva húz, futva még el lehet szakadni a szélén', () => {
    const a = actor(5), m = new Magnet(0, 0), s = setup([a], [m]); s.run(Magnet.OFF - 0.1); assert.equal(a.x, 5); s.run(1); assert.ok(a.x < 4.2, String(a.x));
    const b = actor(5), s2 = setup([b], [new Magnet(0, 0)]); b.move(1, 0); s2.run(5); assert.ok(b.x > 6);
  });
  test('a ventilátor csak a sávjában fúj, közelről erősebben, és szembe is lehet haladni', () => {
    const near = actor(0, 3), far = actor(0, 10), beside = actor(5, 1), behind = actor(0, -3), s = setup([near, far, beside, behind], [new Fan(0, 0, 0)]); s.run(0.3);
    assert.ok(near.z - 3 > far.z - 10 && far.z > 10); assert.equal(beside.x, 5); assert.equal(behind.z, -3);
    const b = actor(0, 6), s2 = setup([b], [new Fan(0, 0, 0)]); b.move(0, -1); s2.run(1); assert.ok(b.z < 5);
  });
});

describe('akna és fűrész', () => {
  test('az akna késleltetve robban: a futó megússza, az álló nem', () => {
    const still = actor(), s = setup([still], [new Mine(0, 0)]); s.run(1); assert.deepEqual(types(s.events), ['warn', 'boom']); assert.equal(s.struck.length, 1);
    const runner = actor(-3), s2 = setup([runner], [new Mine(0, 0)]); runner.move(1, 0); s2.run(1.5); assert.deepEqual(types(s2.events), ['warn', 'boom']); assert.equal(s2.struck.length, 0);
  });
  test('az akna robbanás után valaki lába alatt tér vissza: az ácsorgót eltalálja, a futót nem', () => {
    const still = actor(), s = setup([still], [new Mine(0, 0)]); s.run(1); still.place(7, 0, 0); s.run(Mine.RESPAWN + 0.6); assert.equal(s.struck.length, 2);
    const runner = actor(), s2 = setup([runner], [new Mine(0, 0)]); s2.run(1); runner.place(7, 0, 0); runner.move(-1, 0); s2.run(Mine.RESPAWN + 0.6); assert.deepEqual(types(s2.events), ['warn', 'boom', 'warn', 'boom']); assert.equal(s2.struck.length, 1);
  });
  test('a fűrész oda-vissza jár, ellök, de átugorható, és egy kábulás alatt egyszer talál', () => {
    const saw = new Saw({ x: -5, z: 0 }, { x: 5, z: 0 }), s = setup([], [saw]); let min = 9, max = -9; s.run(4.2, () => { min = Math.min(min, saw.x); max = Math.max(max, saw.x); }); assert.ok(min < -4.8 && max > 4.8);
    const a = actor(0, 0.3), s2 = setup([a], [new Saw({ x: -5, z: 0 }, { x: 5, z: 0 })]); s2.run(1.2); assert.equal(s2.struck.length, 1); assert.ok(Math.hypot(a.x, a.z) > 2);
    const j = actor(0, 0), s3 = setup([j], [new Saw({ x: -5, z: 0 }, { x: 5, z: 0 })]); s3.run(1.5, (t) => { if (Math.abs(t - 0.5) < 0.005) j.jump(); }); assert.equal(s3.struck.length, 0);
    assert.throws(() => new Saw({ x: 1, z: 1 }, { x: 1, z: 1 }));
  });
});

describe('jégmező', () => {
  test('37 tábla, rés nélkül lefedi a pálya közepét, átfedés nincs', () => {
    const f = new IceField(), l = { blocks: f.blocks(), killY: -14 }, r = new Rng(4); assert.equal(f.tiles.length, 37);
    for (let i = 0; i < 5000; i++) { const t = r.range(0, 6.283), d = r.range(0, 7.9); const x = Math.cos(t) * d, z = Math.sin(t) * d; assert.ok(groundAt(l, x, z, 0.1), `${x},${z}`); assert.equal(l.blocks.filter((b) => contains(b, x * 0.9999, z * 0.9999)).length, 1); }
  });
  test('ép, repedt, törött, leszakad, visszafagy', () => {
    const f = new IceField(3, 2), a = actor(0, 0), i = f.tiles.findIndex((t) => t.x === 0 && t.z === 0), seen = new Set<string>(); let fell = 0;
    for (let n = 0; n < 60 * (IceField.FALL + 0.2); n++) { seen.add(f.stateOf(i)); fell += f.step(DT, [a], () => true).length; }
    assert.deepEqual([...seen], ['ep', 'repedt', 'torott', 'nincs']); assert.equal(fell, 1); assert.equal(f.blocks().length, 36);
    for (let n = 0; n < 130; n++) f.step(DT, [], () => true); assert.equal(f.stateOf(i), 'ep');
  });
  test('amin nem állnak, nem kopik; átszaladva csak kicsit; ugrás közben nem', () => {
    const f = new IceField(), a = actor(0, 0, 3); a.grounded = false; for (let n = 0; n < 300; n++) f.step(DT, [a], () => true); assert.ok(f.tiles.every((t) => t.wear === 0));
    const b = actor(-7, 0); b.move(1, 0); const l = { blocks: f.blocks(), killY: -14 }; for (let n = 0; n < 90; n++) { b.step(DT, l); f.step(DT, [b], () => true); } assert.equal(f.blocks().length, 37);
  });
  test('a leszakadt tábla helyén le lehet esni', () => {
    const f = new IceField(), a = actor(0, 0); const l = { blocks: f.blocks(), killY: -14 }; for (let n = 0; n < 200; n++) { a.step(DT, l); f.step(DT, [a], () => true); l.blocks = f.blocks(); } assert.ok(a.y < -1);
  });
});
