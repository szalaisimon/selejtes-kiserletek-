/** A 2.0 mutációi: minden játék elfajzott változata végigmegy, tényleg más, és a játszma jól adagolja őket. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Rng } from '../src/game/rng.ts';
import { CELEBRATE, Match } from '../src/server/match.ts';
import { startServer } from '../src/server/server.ts';
import { Kamera } from '../src/display/kamera.ts';
import { World } from '../src/server/world.ts';
import { HULLAM, musor } from '../src/minigames/kerek/state.ts';
import { csomag, kibont } from '../src/minigames/vagas/shape.ts';
import { feljegyez, KEPALAIRAS, LELETEK, lelet, ujKarton, ures, zarojelentes } from '../src/shared/lelet.ts';
import { CSATA, MODES } from '../src/shared/modes.ts';
import { MUTACIOK } from '../src/shared/mutaciok.ts';
import { DEFAULT_OPTIONS, type GameOptions, type WorldEvent } from '../src/shared/protocol.ts';
import { openDisplay, openPhone } from './kliens.ts';

const DT = 1 / 60;
/** Olyan ember, aki a táblán rögtön megnyomja, amit kérdeznek tőle. */
const valaszol = (m: Match) => { const of = m.screen === 'board' && m.board!.asked(0); if (of) m.decide(0, of, 0); };
const kepernyo = (m: Match): string => m.screen;
/** Botok végigjátsszák a játékot. A lenyomat mindent tartalmaz, amit a kijelző megkapna, ritkítva. */
function meccs(id: string, seed: number, fo: number, mutans: boolean) {
  const w = new World(seed), nyom: string[] = [];
  w.seats.forEach((s, i) => { s.out = i >= fo; });
  w.setMode(id, false, mutans);
  let t = 0, legnagyobb = 0;
  for (let n = 0; !w.done && t < w.mode.seconds; n++, t += DT) {
    w.step(DT); w.drainFx();
    if (n % 30) continue;
    const all = JSON.stringify(w.extra());
    legnagyobb = Math.max(legnagyobb, all.length);
    assert.doesNotMatch(all, /NaN|undefined/, id);
    for (const f of w.snapshot()) for (const v of [f.x, f.y, f.z, f.score]) assert.ok(Number.isFinite(v), `${id} ${t}`);
    nyom.push(all);
  }
  return { t, kesz: w.done, pont: w.seats.slice(0, fo).map((s) => s.score), nyom: nyom.join('\n'), legnagyobb };
}

describe('jegyzék', () => {
  test('mind a 29 játéknak van mutációja, és egyetlen lezárt mondat mondja el', () => {
    assert.deepEqual(Object.keys(MUTACIOK).sort(), MODES.map((m) => m.id).sort());
    for (const [id, { nev, mit }] of Object.entries(MUTACIOK)) {
      assert.match(mit, /^[A-ZÁÉÍÓÖŐÚÜŰ].*\.$/, id);
      assert.equal(mit.match(/[.!?]/g)!.length, 1, id);
      assert.ok(mit.length <= 100, `${id}: ${mit.length}`);
      assert.ok(nev === nev.toLocaleUpperCase('hu') && nev.length <= 20, id);
    }
    assert.equal(new Set(Object.values(MUTACIOK).map((m) => m.nev)).size, MODES.length);
  });
});

for (const { id, seconds, hideClock } of MODES) {
  test(`${id}: elfajzva is végigmegy, ismételhető, és tényleg más`, () => {
    let mas = false;
    for (const fo of [2, 3, 5, 6]) {
      const seed = 40 + fo, m = meccs(id, seed, fo, true);
      // Ahol óra látszik, ott az idő zárja a játékot, máshol magának kell véget érnie.
      if (hideClock) assert.ok(m.kesz, `${fo} fővel nem ért véget ${seconds} mp alatt`);
      assert.ok(m.pont.every(Number.isFinite) && m.t > 12, `${fo} fő: ${m.t.toFixed(1)} mp`);
      assert.ok(m.legnagyobb < 6000, `${m.legnagyobb} bájtos állapot`);
      if (fo === 3) assert.deepEqual(meccs(id, seed, fo, true), m, 'ugyanaz a mag mást adott');
      mas ||= meccs(id, seed, fo, false).nyom !== m.nyom || id === 'korong';
    }
    assert.ok(mas, 'a mutáció semmin sem változtatott');
  });
}

describe('ahol a telefon is számol', () => {
  test('a hörcsögkerék műsora a számból derül ki, és a banánhullámban több a banán', () => {
    for (let mag = 1; mag < 50; mag++) for (let round = 0; round < 3; round++) {
      const sima = musor(mag, round), hullam = musor(mag + HULLAM, round), banan = (m: typeof sima) => m.filter((e) => e.mi === 'banan').length;
      assert.ok(banan(hullam) >= 3 && banan(hullam) > banan(sima));
      hullam.forEach((e, i) => assert.ok(!i || e.at > hullam[i - 1].at));
    }
  });
  test('a vágás szöge és a harmadolás egy számban utazik', () => {
    for (let a = -175; a <= 175; a += 7) for (const harmad of [true, false]) assert.deepEqual(kibont(csomag(a, harmad)), { angle: a, harmad });
  });
  test('a sárbirkózás telefonja és kijelzője ugyanazt a koszt látja', () => {
    const w = new World(3); w.setMode('mosoda', false, true);
    for (let i = 0; i < 600; i++) {
      w.step(DT);
      const s = w.extra() as { kosz: number; round: number };
      assert.equal(s.kosz, w.rules!.phoneTurn!(0).param);
      assert.ok(s.kosz > s.round);
    }
  });
});

describe('a játszmában', () => {
  const indit = (seed: number, mutacio: GameOptions['mutacio']) => {
    const m = new Match(seed);
    m.join(0); m.step(DT, [0]);
    assert.ok(m.setOptions({ ...DEFAULT_OPTIONS, length: 'rovid', short: true, mutacio }));
    m.start();
    return m;
  };
  /** Körönként az elfajzottság, a döntőig. Az élő játékot rögtön lezárja. */
  const korok = (seed: number, mutacio: GameOptions['mutacio']) => {
    const m = indit(seed, mutacio), out: { id: string; mutans: boolean }[] = [];
    let elozo = '';
    for (let n = 0; n < 60 * 1500 && m.screen !== 'final' && !m.finale; n++) {
      if (m.screen !== elozo && m.screen === 'practice') out.push({ id: m.world.mode.id, mutans: m.info().mutans });
      elozo = m.screen;
      if (m.screen !== 'play') m.next();
      valaszol(m);
      if (kepernyo(m) === 'play') { assert.equal(m.info().mutans, out.at(-1)!.mutans, 'a próba és az éles kör ugyanaz'); (m as unknown as { end(): void }).end(); }
      m.step(DT, [0]);
    }
    // A félidei csata fix, sosem fajzik el: külön számít.
    assert.ok(out.every((k) => k.id !== CSATA.id || !k.mutans));
    return { m, out: out.filter((k) => k.id !== CSATA.id), csata: out.findIndex((k) => k.id === CSATA.id) };
  };
  test('NINCS: sosem, MINDIG: minden kör, NÉHA: az első kör sima, de minden estére jut', () => {
    let volt = 0, ossz = 0;
    for (let seed = 1; seed <= 25; seed++) {
      assert.ok(korok(seed, 'nincs').out.every((k) => !k.mutans));
      assert.ok(korok(seed, 'mindig').out.every((k) => k.mutans));
      const { out } = korok(seed, 'neha');
      assert.equal(out[0].mutans, false);
      if (out.length >= 5) assert.ok(out.some((k) => k.mutans), `mag ${seed}`);
      volt += out.filter((k) => k.mutans).length; ossz += out.length;
    }
    assert.ok(volt / ossz > 0.25 && volt / ossz < 0.5, `${(100 * volt / ossz).toFixed(0)}%`);
  });
  test('a mutációk nem változtatják meg, melyik játékok jönnek', () => {
    for (let seed = 1; seed <= 8; seed++) assert.equal(korok(seed, 'nincs').out[0].id, korok(seed, 'mindig').out[0].id);
  });
  test('a döntő sosem fajzik el', () => { const { m } = korok(4, 'mindig'); assert.ok(m.finale); assert.equal(m.info().mutans, false); });
  test('a beállítás ellenőrzött, és a régi mentés is jó', () => {
    const m = new Match(1), { mutacio: _, ...regi } = DEFAULT_OPTIONS;
    assert.ok(m.setOptions(regi)); assert.equal(m.options.mutacio, 'neha');
    assert.equal(m.setOptions({ ...regi, mutacio: 'sokszor' as never }), false);
    assert.ok(m.setOptions({ ...regi, mutacio: 'nincs' })); assert.equal(m.options.mutacio, 'nincs');
  });
  test('a PRÓBA menüből bármelyik elfajzva is indul, a döntő viszont nem', () => {
    const m = new Match(2);
    m.join(0); m.step(DT, [0]);
    assert.ok(m.pick('beka', undefined, true)); assert.equal(m.info().mutans, true); assert.equal(m.phone(0).mutacio!.nev, MUTACIOK.beka.nev);
    assert.ok(m.pick('beka')); assert.equal(m.info().mutans, false); assert.equal(m.phone(0).mutacio, undefined);
    assert.ok(m.pick('donto', undefined, true)); assert.equal(m.info().mutans, false);
  });

  test('trutyi: az ünneplésnél és kiesés után igen, játék közben és a szabálynál nem', () => {
    const m = indit(6, 'nincs');
    assert.equal(kepernyo(m), 'board'); assert.equal(m.trutyi(0), undefined, 'a szabály olvasható marad');
    m.toLobby(); assert.equal(m.trutyi(0), undefined);
    assert.ok(m.pick('korong'));
    m.next(); while (kepernyo(m) !== 'play') m.step(DT, [0]);
    assert.equal(m.trutyi(0), undefined);
    let bosszu = false;
    for (let n = 0; n < 60 * 100 && m.screen === 'play'; n++) { m.world.setMove(0, 1, 0); m.step(DT, [0]); const t = m.trutyi(0); if (m.screen === 'play' && t) { assert.equal(t, 'bosszu'); assert.ok(m.world.rules!.parked!(0)); bosszu = true; } }
    assert.ok(bosszu, 'aki lefutott a tablettáról, az dobálhat'); assert.equal(m.screen, 'results'); assert.equal(m.trutyi(0), 'kor');
  });
  test('minden kör után lelet, a végén zárójelentés jár', () => {
    const { m } = korok(9, 'neha');
    for (let n = 0; n < 60 * 1200 && m.screen !== 'final'; n++) { if (m.screen === 'practice') m.next(); valaszol(m); m.step(DT, [0]); }
    assert.equal(m.screen, 'final');
    const zaro = m.phone(0).zaro!;
    for (const s of [zaro.diagnozis, zaro.eros, zaro.tunet, zaro.kezeles]) assert.ok(s && !/undefined|NaN/.test(s), s);
    assert.equal(m.pick('pres'), false); m.toLobby(); assert.ok(m.pick('csik'));
    m.next(); while (kepernyo(m) !== 'results') m.step(DT, [0]);
    assert.ok(m.phone(0).lelet); assert.equal(m.info().result!.lelet.filter(Boolean).length, 4);
  });
});

describe('leletek', () => {
  const mind = [...Object.values(LELETEK).flatMap((l) => [...l.jo, ...l.rossz])];
  test('minden játéknak van győztes-, vesztes- és betegségszövege, ismétlés nélkül', () => {
    assert.deepEqual(Object.keys(LELETEK).sort(), ['csata', ...MODES.map((m) => m.id)].sort());
    assert.equal(new Set(mind).size, mind.length);
    assert.equal(new Set(Object.values(LELETEK).map((l) => l.kor)).size, MODES.length + 1);
    for (const s of mind) { assert.match(s, /^[A-ZÁÉÍÓÖŐÚÜŰ].*[.!]$/, s); assert.ok(s.length <= 62, `${s.length}: ${s}`); }
    for (const s of [...mind, ...Object.values(KEPALAIRAS).flat()]) assert.doesNotMatch(s, /\u2014/);
  });
  test('egy estén nem ismétlődik, amíg van új', () => {
    const rng = new Rng(5), volt = new Set<string>(), kapott: string[] = [];
    for (const { id } of MODES) for (const [hely, utolso] of [[1, false], [4, true]] as const) kapott.push(lelet(rng, id, ures(), hely, utolso, false, volt));
    assert.equal(new Set(kapott).size, kapott.length);
  });
  test('a zárójelentés a legrosszabb játékból diagnosztizál, és aki végig nyert, az egészséges', () => {
    const k = ujKarton(), rng = new Rng(1);
    assert.equal(zarojelentes(rng, k, new Set()), null);
    k.korok.push({ mode: 'pres', hely: 1, db: 4 }, { mode: 'lift', hely: 4, db: 4 }, { mode: 'beka', hely: 2, db: 2 });
    k.korok.pop(); k.baj = 3; k.trutyi = 2;
    const z = zarojelentes(rng, k, new Set())!;
    assert.equal(z.diagnozis, LELETEK.lift.kor); assert.equal(z.eros, 'Prés, 1. hely'); assert.equal(z.tunet, '1 győzelem, 3 baleset, 2 trutyi');
    assert.equal(zarojelentes(rng, { korok: [{ mode: 'pres', hely: 1, db: 4 }], baj: 0, trutyi: 0 }, new Set())!.diagnozis, 'Gyanúsan egészséges');
  });
});

test('a szerveren trutyit csak akkor és olyan sűrűn lehet dobni, ahogy szabad', async () => {
  const server = await startServer({ port: 0, publicDir: `${process.env.OUT || 'dist'}/public` });
  try {
    const phone = await openPhone(server.port, 'trutyi-teszt'), laptop = await openDisplay(server.port), kapott = () => laptop.inbox.filter((m) => m.t === 'trutyi');
    phone.send({ t: 'trutyi', x: 0.5, y: 0.5 });
    await sleep(60);
    assert.equal(kapott().length, 0, 'a váróban rakéta jár');
    server.match.pick('korong', undefined, true);
    (server.match as unknown as { flow: { finish(): void } }).flow.finish(); (server.match as unknown as { finish(): void }).finish();
    assert.equal(server.match.screen, 'results');
    for (const bad of [{ x: 'a', y: 1 }, { x: null, y: 0 }, {}]) phone.send({ t: 'trutyi', ...bad });
    for (let i = 0; i < 5; i++) phone.send({ t: 'trutyi', x: 7, y: -2 });
    await sleep(80);
    assert.deepEqual(kapott(), [{ t: 'trutyi', slot: 0, x: 1, y: 0 }]);
    await sleep(330);
    phone.send({ t: 'trutyi', x: 0.25, y: 0.5 });
    await sleep(60);
    assert.equal(kapott().length, 2);
    phone.leave(); laptop.ws.terminate();
  } finally { await server.close(); }
});

test('SZÉDÜLŐ HÁZ: hat fővel is minden menetben megfordul', () => {
  for (const fo of [2, 4, 6]) for (let seed = 1; seed <= 12; seed++) {
    const w = new World(seed); w.seats.forEach((s, i) => { s.out = i >= fo; }); w.setMode('haz', false, true);
    const fordult = new Map<number, boolean>();
    for (let t = 0; !w.done && t < w.mode.seconds; t += DT) { w.step(DT); const r = w.rules as unknown as { round: number; turn: number; open: boolean }; if (r.open && !w.done) fordult.set(r.round, !!fordult.get(r.round) || !!r.turn); }
    assert.ok(fordult.size >= 3 && [...fordult.values()].every(Boolean), `${fo} fő, mag ${seed}`);
  }
});

test('egy baleset egynek számít, a lökés nem az, és a hely új gazdája üres kórlapot kap', () => {
  const k = [ures(), ures()], e = (type: string, slot: number, by?: number) => ({ type, slot, by }) as unknown as WorldEvent;
  feljegyez(k, [e('hit', 0), e('out', 0), e('fell', 0), e('hit', 1, 0)]);
  assert.deepEqual([k[0].baj, k[0].esett, k[1].baj, k[1].utott, k[0].lokott], [1, 1, 0, 1, 1]);
  const m = new Match(3); m.join(0); m.step(DT, [0]); m.start();
  const { kartonok } = m as unknown as { kartonok: ReturnType<typeof ujKarton>[] };
  kartonok[1].baj = 13; m.join(1);
  assert.deepEqual(kartonok[1], ujKarton());
});

test('a visszajátszás idejével hosszabb az ünneplés, de körönként csak egyszer és legfeljebb nyolc másodperccel', () => {
  for (const [kert, varhato] of [[5, 5], [500, 8], [-3, 0], [NaN, 0]]) {
    const m = new Match(3); m.join(0); m.step(DT, [0]); m.start();
    for (let n = 0; n < 60 * 300 && m.screen !== 'results'; n++) { if (m.screen === 'practice') m.next(); valaszol(m); m.step(DT, [0]); }
    assert.equal(m.screen, 'results');
    m.film(kert); m.film(kert);
    assert.ok(Math.abs(m.left! - CELEBRATE - varhato) < 0.1, `${kert}: ${m.left}`);
  }
});

test('a visszajátszásnak akkor is van előzménye, ha kisebb esemény jött a nagy előtt', () => {
  const vaszon = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) as unknown as HTMLCanvasElement;
  const g = globalThis as { document?: unknown }, regi = g.document;
  g.document = { createElement: vaszon };
  try {
    for (const elony of [0, 300, 740]) {
      const kamera = new Kamera(vaszon() as unknown as HTMLElement, vaszon()), belso = kamera as unknown as { kesz: { at: number; kep: unknown }[]; kor: { kep: unknown }[]; tar: unknown[] };
      kamera.indul(false);
      const e = (type: string) => ({ type, slot: 2 }) as unknown as WorldEvent, out = 5000;
      for (let t = 10; t < 5700; t += 10) { if (t === out - elony) kamera.esemeny(e('hit'), t); if (t === out) kamera.esemeny(e('out'), t); kamera.felvesz(vaszon(), t, () => []); }
      assert.ok(kamera.zar(5700, 'próba', false, 0, false));
      assert.ok(out - belso.kesz[0].at > 900, `${elony} ms: ${out - belso.kesz[0].at} ms előzmény`);
      const szabad = new Set(belso.tar); assert.ok([...belso.kesz, ...belso.kor].every((f) => !szabad.has(f.kep)), 'használt vászon nem írható felül');
      assert.ok(new Set([...belso.kesz, ...belso.kor].map((f) => f.kep)).size + szabad.size < 160);
    }
  } finally { g.document = regi; }
});

test('csak azt játssza vissza, amin látszik valami, és elég lassan', () => {
  const vaszon = () => ({ width: 0, height: 0, hidden: false, style: { setProperty() {} }, classList: { add() {}, remove() {} }, querySelectorAll: () => [{}, {}, {}], getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) as unknown as HTMLCanvasElement;
  const g = globalThis as { document?: unknown }, regi = g.document;
  g.document = { createElement: vaszon };
  try {
    const jatek = (tipus: string | null, utes: boolean) => {
      const k = new Kamera(vaszon() as unknown as HTMLElement, vaszon()); k.indul(utes);
      for (let t = 10; t < 5000; t += 10) { if (tipus && t === 3500) k.esemeny({ type: tipus, slot: 1 } as unknown as WorldEvent, t); k.felvesz(vaszon(), t, () => []); }
      return { k, van: k.zar(5000, 'próba', false, 0, true) };
    };
    for (const [tipus, utes, var_] of [[null, false, false], ['hit', false, false], ['hit', true, true], ['out', false, true]] as const) {
      const { k, van } = jatek(tipus, utes);
      assert.equal(van, var_, `${tipus} ${utes}`); assert.equal(k.album.length, 1, 'fotó mindig készül');
    }
    const { k } = jatek('out', false); let vege = false, ido = 0;
    const becsult = k.lejatszik('X', false, () => { vege = true; });
    while (!vege && ido < 20) { k.step(1 / 60); ido += 1 / 60; }
    assert.ok(ido > 4.5 && ido < 7, `${ido} mp`); assert.ok(Math.abs(ido - becsult) < 0.2, `${becsult} helyett ${ido}`);
  } finally { g.document = regi; }
});
