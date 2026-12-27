import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Rng } from '../src/game/rng.ts';
import { rankAddresses } from '../src/server/addresses.ts';
import { World } from '../src/server/world.ts';
import { MAX_MECHANICS, MODES, OLD_MODES, mechanics } from '../src/shared/modes.ts';
import { ACTIONS, ARENA_RADIUS, MAX_PLAYERS } from '../src/shared/protocol.ts';

const DT = 1 / 60;
/** Botok és tárgyak nélkül, a játékosok egymástól távol. */
function empty(mode = 'sumo') {
  const w = new World(1, mode);
  w.actors.forEach((a, i) => { w.setBot(i, false); a.place(-7 + i * 2.4, 0, -4); });
  w.items.forEach((it, i) => it.place(-3 + i * 3, 0.45, 6));
  return w;
}
const steps = (w: World, seconds: number) => Array.from({ length: Math.round(seconds * 60) }, () => w.step(DT)).flat();

describe('próbapálya', () => {
  test('aki lelök valakit, pontot kap, a leesett visszatér', () => {
    const w = empty(); const [a, b] = w.actors;
    a.place(7, 0, 0, Math.PI / 2); b.place(9, 0, 0);
    w.press(0, 'dash', 1);
    const events = steps(w, 3);
    assert.ok(events.some((e) => e.type === 'fell' && e.slot === 1));
    assert.equal(w.seats[0].score, 1); assert.equal(w.seats[1].falling, false); assert.ok(Math.hypot(b.x, b.z) < ARENA_RADIUS);
  });
  test('aki magától esik le, azért senki sem kap pontot', () => {
    const w = empty(); w.setMove(5, 1, 0); const e = steps(w, 2);
    assert.ok(e.some((x) => x.type === 'fell' && x.slot === 5)); assert.equal(w.seats.reduce((s, f) => s + f.score, 0), 0);
  });
  test('felkap, cipel, eldob, eltalál, és a lelökésért pontot kap', () => {
    const w = empty('dobalo'); w.actors[0].place(4, 0, 0, Math.PI / 2); w.actors[1].place(8.7, 0, 0); w.items[0].place(5, 0.45, 0);
    w.press(0, 'grab', 1); steps(w, 0.2); assert.equal(w.snapshot()[0].carrying, true); assert.equal(w.items[0].holder, 0);
    w.press(0, 'grab', 2); const e = steps(w, 2.5);
    assert.ok(e.some((x) => x.type === 'throw')); assert.ok(e.some((x) => x.type === 'hit' && x.slot === 1)); assert.equal(w.seats[0].score, 1);
  });
  test('üresen fogni nem történik semmi, egy tárgyat csak egyvalaki foghat', () => {
    const w = empty('dobalo'); w.press(0, 'grab', 1); assert.deepEqual(steps(w, 0.1), []);
    w.actors[0].place(0, 0, 0); w.actors[1].place(2, 0, 0); w.items[0].place(1, 0.45, 0); w.press(0, 'grab', 2); w.press(1, 'grab', 1); assert.equal(w.items[0].holder, 0);
  });
  test('találatkor elejti, leeséskor elengedi a tárgyat', () => {
    const w = empty('dobalo'); w.actors[0].place(0, 0, 0); w.actors[1].place(-4, 0, 0, Math.PI / 2); w.items[0].holder = 0; w.items[1].holder = 1;
    w.step(DT); w.press(1, 'grab', 1); steps(w, 0.6); assert.equal(w.items[0].holder, -1);
    w.actors[0].place(9.5, 0, 0); w.items[0].holder = 0; w.setMove(0, 1, 0); steps(w, 1); assert.equal(w.items[0].holder, -1);
  });
  test('a leesett tárgy új helyen visszatér', () => {
    const w = empty('dobalo'); w.items[0].place(12, 1, 0); steps(w, 1.5); assert.equal(w.itemSnapshot()[0], null); steps(w, 4);
    const it = w.itemSnapshot()[0]!; assert.ok(it && it.y > 0 && Math.hypot(it.x, it.z) < ARENA_RADIUS);
  });
  test('új játékos tiszta lappal indul, és nem örököl tárgyat', () => {
    const w = empty('dobalo'); w.seats[0].score = 5; w.items[0].holder = 0; w.resetSlot(0); assert.equal(w.seats[0].score, 0); assert.equal(w.items[0].holder, -1);
  });
});

describe('lökdösődés a pályán', () => {
  const pair = () => { const w = empty(); w.actors[0].place(-1.8, 0, 3, Math.PI / 2); w.actors[1].place(0, 0, 3); return w; };
  test('a lökés jelzi, ki kit talált el; a sima nekifutás nem találat', () => {
    const w = pair(); w.press(0, 'dash', 1); assert.deepEqual(steps(w, 0.4).filter((e) => e.type === 'hit'), [{ type: 'hit', slot: 1, by: 0 }]);
    const v = pair(); v.setMove(0, 1, 0); assert.ok(!steps(v, 0.8).some((e) => e.type === 'hit'));
  });
  test('aki letolja a másikat a pályáról, az is pontot kap', () => { const w = empty(); w.actors[0].place(7.2, 0, 0); w.actors[1].place(9, 0, 0); w.setMove(0, 0.6, 0); for (let n = 0; n < 200 && !w.seats[1].falls; n++) w.step(DT); assert.equal(w.seats[1].falls, 1); assert.equal(w.seats[0].score, 1); });
  test('visszatérés: fentről pottyan, egy ideig védett, utána már lökhető', () => {
    const w = pair(); w.actors[1].place(12, -13.9, 0); w.actors[1].grounded = false; w.seats[1].falling = true; steps(w, 0.1);
    assert.ok(w.actors[1].y > 2 && w.snapshot()[1].safe); steps(w, 0.7); const b = w.actors[1]; assert.equal(b.y, 0); const x = b.x;
    w.actors[0].place(b.x - 1.8, 0, b.z, Math.PI / 2); w.press(0, 'dash', 1); assert.ok(!steps(w, 0.2).some((e) => e.type === 'hit')); assert.ok(b.x - x < 1.5);
    steps(w, 1.2); assert.equal(w.snapshot()[1].safe, false); w.actors[0].place(b.x - 1.8, 0, b.z, Math.PI / 2); w.press(0, 'dash', 2); assert.ok(steps(w, 0.2).some((e) => e.type === 'hit' && e.slot === 1));
  });
  test('túlélős játékban tíz pontról indul, esésenként eggyel kevesebb, nulla alá nem megy', () => {
    const w = empty('csapda'); assert.equal(w.seats[5].score, 10);
    for (let n = 1; n <= 12; n++) { w.actors[5].place(12, -1, 0); w.actors[5].grounded = false; w.step(DT); assert.equal(w.seats[5].score, Math.max(0, 10 - n)); w.actors[5].y = -14.1; w.step(DT); assert.equal(w.seats[5].falling, false); }
  });
  test('embernek segít célozni, a botnak nem', () => {
    for (const bot of [false, true]) { const w = pair(); w.actors[1].place(0.4, 0, 4.2); w.actors[0].angle = Math.PI / 2; w.seats[0].bot = bot; w.seats[0].botTimer = 9; w.press(0, 'dash', 1); w.step(DT); assert.equal(Math.abs(w.actors[0].angle - Math.PI / 2) > 0.1, !bot); }
  });
});

describe('próbajátékok', () => {
  test(`egyik játék sem kér ${MAX_MECHANICS}-nál több mechanikát, a mostaniak legfeljebb kettőt`, () => {
    for (const m of MODES) {
      const n = mechanics(m.controls);
      assert.ok(n >= 1 && n <= MAX_MECHANICS, m.id); assert.ok(n <= 2, m.id);
    }
    assert.equal(new Set(MODES.map((m) => m.id)).size, MODES.length);
  });
  test('csak a játékhoz tartozó gombok és mozgás működik', () => {
    // A saját színpadú játékok gombjait a saját tesztjeik nézik.
    for (const m of [...OLD_MODES, ...MODES].filter((x) => x.arena)) {
      const w = empty(m.id); if (m.arena === 'korong') { w.setMode(m.id); steps(w, 1.2); } w.setMove(0, 0, 1);
      for (const a of ACTIONS) w.press(0, a, 1);
      if (w.items[0]) { w.items[0].place(-7, 0.45, -4); w.press(0, 'grab', 2); }
      const used = new Set(steps(w, 0.1).map((e) => e.type)); const has = (a: string) => m.controls.buttons.some((b) => b.action === a);
      assert.equal(used.has('jump'), has('jump'), m.id); assert.equal(used.has('dash'), has('dash'), m.id); assert.equal(used.has('grab'), has('grab'), m.id);
      assert.equal(w.actors[0].speed > 0.5, m.controls.stick || has('dash'), m.id);
    }
  });
  test('váltáskor minden nulláról indul, ismeretlen játékra nem vált', () => {
    const w = new World(1, 'dobalo'); steps(w, 20); w.seats[0].score = 9; assert.equal(w.setMode('nincs'), false); assert.equal(w.seats[0].score, 9);
    assert.equal(w.setMode('soprogeto'), true); assert.deepEqual(w.seats.map((s) => s.score), [0, 0, 0, 0, 0, 0]); assert.equal(w.items.length, 0); assert.ok(w.seats.every((s) => !s.falling));
  });
  test('a próbából nem marad bent egy lökés vagy szökkenés, a liftgomb csak ugyanabban a játékban marad lenyomva', () => {
    const w = empty('kosar');
    w.press(0, 'left', 1);
    w.setMode('korong'); w.press(1, 'dash', 1);
    w.setMode('lift');
    assert.deepEqual(w.step(DT), []);
    w.press(0, 'hold', 2); w.setMode('lift'); assert.equal(w.seats[0].held, true);
    w.setMode('pres'); assert.equal(w.seats[0].held, false);
    w.press(0, 'hold', 3); w.setMode('lift'); assert.equal(w.seats[0].held, false);
  });
  test('söprögető: aki áll, azt lesöpri, aki jókor ugrik, pontot kap', () => {
    const w = new World(1, 'soprogeto'); w.actors.forEach((_, i) => w.setBot(i, false)); let fell = 0;
    for (let t = 0; t < 60 * 7; t++) {
      if (w.actors[0].grounded && w.sweeper.eta(w.actors[0]) < 0.2) w.press(0, 'jump', t);
      fell += w.step(DT).filter((e) => e.type === 'fell' && e.slot !== 0).length;
    }
    assert.ok(w.seats[0].score >= 1); assert.equal(w.seats[1].score, 0); assert.ok(fell >= 5, String(fell));
  });
  test('söprögető: a legnagyobb sebességnél is átugorható', () => {
    const w = new World(1, 'soprogeto'); w.actors.forEach((_, i) => w.setBot(i, false)); w.sweeper.time = 1000; let hits = 0;
    for (let t = 0; t < 60 * 20; t++) { if (w.actors[0].grounded && w.sweeper.eta(w.actors[0]) < 0.2) w.press(0, 'jump', t); hits += w.step(DT).filter((e) => e.type === 'hit' && e.slot === 0).length; }
    assert.equal(hits, 0); assert.ok(w.seats[0].score >= 9);
  });
});

describe('strapateszt', () => {
  const healthy = (w: World) => {
    for (const f of w.snapshot()) {
      for (const v of [f.x, f.y, f.z, f.vx, f.vy, f.vz, f.angle]) assert.ok(Number.isFinite(v));
      assert.ok(Math.hypot(f.vx, f.vz) < 45 && f.y > -16 && f.y < 18 && Math.hypot(f.x, f.z) < 60, JSON.stringify(f));
    }
    const holders = w.items.map((i) => i.holder).filter((h) => h >= 0);
    assert.equal(new Set(holders).size, holders.length, 'egy játékosnál csak egy tárgy lehet');
    for (const i of w.items) assert.ok(Number.isFinite(i.x + i.y + i.z));
  };
  for (let seed = 1; seed <= 12; seed++) {
    test(`véletlen gombnyomkodás, ${seed}. mag, 2 perc`, () => {
      const all = [...MODES, ...OLD_MODES], w = new World(seed, all[seed % all.length].id), r = new Rng(seed * 99);
      const mutate = () => ({ speed: r.range(0.6, 1.6), jump: r.range(0.7, 1.4), dash: r.range(0.6, 1.5), mass: r.range(0.5, 3), size: r.range(0.7, 1.5), grip: r.range(0.2, 1.5) });
      w.actors.forEach((a, i) => { w.setBot(i, false); a.mods = mutate(); });
      for (let t = 0; t < 7200; t++) {
        const slot = r.int(0, MAX_PLAYERS - 1);
        if (r.chance(0.3)) w.setMove(slot, r.range(-2, 2), r.range(-2, 2));
        if (r.chance(0.3)) w.press(slot, r.pick(ACTIONS), t);
        if (r.chance(0.1)) w.release(slot, 'jump');
        if (r.chance(0.002)) w.setBot(slot, r.chance(0.5));
        if (r.chance(0.001)) w.resetSlot(slot);
        if (r.chance(0.0005)) w.setMode(r.pick(all).id);
        w.step(DT);
        healthy(w);
      }
    });
  }
  test('azonos mag és bemenet pontosan azonos játszmát ad', () => {
    const play = () => { const w = new World(42, 'dobalo'); for (let t = 0; t < 3600; t++) { if (t % 50 === 0) w.press(0, 'grab', t); w.step(DT); } return JSON.stringify([w.snapshot(), w.itemSnapshot()]); };
    assert.equal(play(), play());
  });
  for (const m of MODES) {
    test(`botokkal véget ér, és nem mindig ugyanaz nyer: ${m.name}`, () => {
      const winners = new Set<number>();
      for (let seed = 1; seed <= 12; seed++) {
        const w = new World(seed, m.id); let t = 0, scored = false;
        for (; !w.done; t += DT) { assert.ok(t < m.seconds * 1.6, `${seed}. mag: ${t.toFixed(0)} mp után sincs vége`); if (w.step(DT).some((e) => e.type === 'score')) scored = true; healthy(w); }
        assert.ok(scored, `${seed}. mag: senki sem kapott pontot`);
        // A kötélhúzásban a teljes csapat nyer. A holtversenyt ne a legkisebb sorszám döntse el.
        const top = Math.max(...w.seats.map(s => s.score));
        if (w.seats.some(s => s.score < top)) w.seats.forEach((s, i) => { if (s.score === top) winners.add(i); });
      }
      assert.ok(winners.size >= 3, `csak ${[...winners]} nyert`);
    });
  }
  for (const m of OLD_MODES) {
    test(`a botok 10 percig életszerűen játszanak: ${m.name}`, () => {
      const w = new World(7, m.id); const used = new Set(steps(w, 600).map((e) => e.type));
      const survival = m.score === 'tuleles';
      assert.ok(w.seats.every((s) => (survival ? s.falls : s.score) > 0), JSON.stringify(w.seats));
      for (const t of [...(m.rules === 'reaktor' ? [] : ['hit', 'fell']), ...(survival ? [] : ['score'])]) assert.ok((used as Set<string>).has(t), t);
    });
  }
  test('elforgatott kameránál a kar a képhez igazodik', () => {
    const w = new World(1, 'korong'), a = 28 * Math.PI / 180;
    w.setMove(0, 0, -1); // Felfelé a képen: a kamerától el.
    const { wishX, wishZ } = w.actors[0];
    assert.ok(Math.abs(wishX + Math.sin(a)) < 1e-6 && Math.abs(wishZ + Math.cos(a)) < 1e-6, `${wishX} ${wishZ}`);
  });
  test('egy lépés bőven belefér a képkockába (átlag 1 ms alatt)', () => {
    const w = new World(3, 'dobalo'), t0 = performance.now(); for (let i = 0; i < 6000; i++) { w.step(DT); w.snapshot(); }
    assert.ok((performance.now() - t0) / 6000 < 1);
  });
});

test('a Wi-Fi cím az első, a virtuálisak az utolsók', () => {
  const ip = (address: string, internal = false) => [{ address, internal, family: 'IPv4', netmask: '', mac: '', cidr: null }] as never;
  assert.deepEqual(rankAddresses({
    lo: ip('127.0.0.1', true), docker0: ip('172.17.0.1'), tailscale0: ip('100.64.0.3'), vboxnet0: ip('192.168.56.1'), enp3s0: ip('10.0.0.5'), wlp2s0: ip('192.168.1.7'),
  }).slice(0, 2).map((a) => a.address), ['192.168.1.7', '10.0.0.5']);
});
