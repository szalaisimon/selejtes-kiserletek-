import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { World } from '../../src/server/world.ts';
import type { Csata } from '../../src/minigames/csata/rules.ts';
import { CSATA } from '../../src/shared/modes.ts';
import { celpont, hajo, HAJO, ijirany, VAR, type CsataState, type Szakasz } from '../../src/minigames/csata/state.ts';

const DT = 1 / 60;
function vilag(seed: number, n: number, opts: { bot?: boolean; proba?: boolean; skill?: 0 | 1 | 2 } = {}) {
  const w = new World(seed);
  w.seats.forEach((s, i) => { s.out = i >= n; s.bot = opts.bot ?? true; });
  w.skill.fill(opts.skill ?? 1);
  w.setMode('csata', opts.proba ?? false);
  return { w, all: () => w.extra() as CsataState, szabaly: w.rules as unknown as Csata };
}
function addig(v: ReturnType<typeof vilag>, ok: (s: CsataState) => boolean, max = 200) {
  for (let i = 0; i < max * 60; i++) { if (ok(v.all())) return; v.w.step(DT); }
  assert.fail(`nem jött el: ${JSON.stringify(v.all()).slice(0, 200)}`);
}

describe('nagy csata', () => {
  for (const n of [2, 3, 4, 5, 6]) test(`${n} géppel végigmegy mindhárom felvonás, időben`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const v = vilag(seed, n), latott = new Set<string>();
      let t = 0, max = 0;
      while (!v.w.done && t < CSATA.seconds) { v.w.step(DT); t += DT; const s = v.all(); latott.add(`${s.fel}${s.sz}`); if (Math.floor(t * 60) % 30 === 0) max = Math.max(max, JSON.stringify(s).length); }
      assert.ok(v.w.done, `${n} fő, ${seed}`); assert.ok(t < CSATA.seconds - 8, `${t}`);
      for (const k of ['1vs', '1cim', '1megy', '1vege', '2cim', '2megy', '2vege', '3cim', '3megy', '3vege', '3sugar', '3robban', '3dij']) assert.ok(latott.has(k), k);
      assert.ok(max < 3200, `${max} bájt`);
      const s = v.all();
      assert.ok(s.hos !== null && s.hos < n);
      // Egy csapat minden tagja ugyanannyit kap.
      for (const h of s.harcosok) if (h.ki >= 0) assert.equal(v.w.seats[h.ki].score, s.pont[h.cs]);
      assert.equal(s.pont[0] + s.pont[1], 5, 'a döntetlen pontja továbbszáll, így mindig öt pont van');
      const gyoz = s.pont[1] > s.pont[0] ? 1 : 0;
      assert.ok(s.harcosok.find((h) => h.ki === s.hos)!.cs === gyoz || !s.harcosok.some((h) => h.ki >= 0 && h.cs === gyoz), 'a hős a győztesek közül való');
    }
  });
  test('a csapatok mindig egyenlők, páratlannál zsoldos áll be', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const { harcosok } = vilag(3, n).all();
      assert.equal(harcosok.filter((h) => !h.cs).length, harcosok.filter((h) => h.cs).length);
      assert.equal(harcosok.filter((h) => h.ki < 0).length, n % 2);
      assert.deepEqual(harcosok.filter((h) => h.ki >= 0).map((h) => h.ki).sort(), Array.from({ length: n }, (_, i) => i));
    }
  });
  test('egyik oldal sincs előnyben, és ritka a döntetlen', () => {
    const nyer = [0, 0, 0]; let dontetlen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const v = vilag(seed, 4);
      while (!v.w.done) v.w.step(DT);
      const [a, b] = v.all().pont;
      nyer[a > b ? 0 : b > a ? 1 : 2]++; if (a === b) dontetlen++;
    }
    assert.ok(nyer[0] > 15 && nyer[1] > 15, nyer.join()); assert.equal(dontetlen, 0, nyer.join());
  });
  test('ugyanaz a mag ugyanazt a csatát adja', () => {
    const fut = () => { const v = vilag(77, 5); for (let i = 0; i < 60 * 70; i++) v.w.step(DT); return JSON.stringify(v.all()); };
    assert.equal(fut(), fut());
  });
  test('felvonásonként egyetlen mozdulat kell, és a gombok követik', () => {
    const v = vilag(1, 2, { bot: false });
    const varj: [CsataState['fel'], Szakasz, boolean, string][] = [[1, 'megy', false, 'hold'], [2, 'megy', true, ''], [3, 'megy', false, 'tap'], [3, 'sugar', false, 'tap']];
    for (const [f, sz, kar, gomb] of varj) { addig(v, (s) => s.fel === f && s.sz === sz); const c = v.w.controls(0); assert.equal(c.stick, kar); assert.equal(c.buttons.map((b) => b.action).join(), gomb); }
  });
  test('ágyú: a jól időzített lövés talál, a hordó háromszoros', () => {
    const v = vilag(4, 2, { bot: false }); addig(v, (s) => s.sz === 'megy');
    const s = v.all(), h = s.harcosok.find((x) => x.ki === 0)!, ellen = 1 - h.cs, elott = s.allas[ellen];
    v.w.press(0, 'hold', 1); addig(v, (x) => (x.harcosok.find((y) => y.ki === 0)!.c ?? 0) > 0.54, 3); v.w.release(0, 'hold');
    for (let i = 0; i < 80; i++) v.w.step(DT);
    const kul = elott - v.all().allas[ellen];
    assert.ok(Math.abs(kul - 3 / 20) < 0.01 || Math.abs(kul - 1 / 20) < 0.01, `${kul}`);
    assert.ok(Math.abs(celpont(h.cs, 0, 5) - hajo(ellen, 5).x) > HAJO.fel, 'a túl gyenge lövés vízbe esik');
  });
  test('íj: hátrahúzva és előretolva is felfelé céloz', () => {
    assert.ok(Math.abs(ijirany(0, 1) - Math.PI / 2) < 1e-9); assert.ok(Math.abs(ijirany(0, -1) - Math.PI / 2) < 1e-9);
    assert.ok(ijirany(-0.7, 0.7) < Math.PI / 2, 'balra-le húzva jobbra-fel'); assert.ok(ijirany(0.7, -0.7) < Math.PI / 2, 'jobbra-fel tolva is jobbra-fel');
    const v = vilag(4, 2, { bot: false }); addig(v, (s) => s.fel === 2 && s.sz === 'megy');
    v.w.setMove(0, 0, 1); v.w.step(DT); assert.ok(v.all().harcosok.find((h) => h.ki === 0)!.c !== null); assert.equal(v.all().golyok.length, 0);
    v.w.setMove(0, 0, 0); v.w.step(DT); assert.equal(v.all().golyok.length, 1);
  });
  test('vár: pontos ütés duplát ér, a korai semmit, a késés nem büntet', () => {
    const v = vilag(4, 2, { bot: false }); addig(v, (s) => s.fel === 3 && s.sz === 'megy' && s.labdak.some((l) => !l.v));
    const en = () => { const s = v.all(); return s.labdak.find((l) => s.harcosok[l.h].ki === 0 && !l.v); };
    v.w.press(0, 'tap', 1); assert.equal(en()!.v, 0, 'korai ütés');
    const T = en()!.T; while ((en()!.t - 1) * T < -0.03) v.w.step(DT);
    v.w.press(0, 'tap', 2);
    assert.ok(v.all().labdak.some((l) => l.v === 1), 'korai csapkodás után már csak sima találat lehet');
    addig(v, (s) => s.labdak.some((l) => !l.v && s.harcosok[l.h].ki === 0) && !s.labdak.some((l) => l.v), 6);
    const T2 = en()!.T; while ((en()!.t - 1) * T2 < 0.13) v.w.step(DT);
    v.w.press(0, 'tap', 3, 0.12);
    assert.ok(v.all().labdak.some((l) => l.v === 2), 'a 0.12 mp wifi-késés visszaszámítva');
    assert.ok(VAR.pontos < VAR.jo);
  });
  test('a zsoldos ugyanolyan ügyes, mint a többi gép', () => {
    for (const skill of [0, 1, 2] as const) {
      let nyer = 0; const db = 60;
      for (let seed = 1; seed <= db; seed++) { const v = vilag(seed, 3, { skill }); while (!v.w.done) v.w.step(DT); const s = v.all(), cs = s.harcosok.find((h) => h.ki < 0)!.cs; if (s.pont[cs] > s.pont[1 - cs]) nyer++; }
      assert.ok(nyer > db * 0.25 && nyer < db * 0.75, `${skill}: ${nyer}/${db}`);
    }
  });
  test('aki menet közben géptől veszi át a helyet, megkapja a csapata pontjait', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const v = vilag(seed, 4); addig(v, (s) => s.fel === 3 && s.sz === 'megy');
      v.w.resetSlot(1); addig(v, (s) => s.sz === 'dij');
      const s = v.all(); for (const h of s.harcosok) assert.equal(v.w.seats[h.ki].score, s.pont[h.cs]);
    }
  });
  test('ágyú: a wifi késése nem viszi tovább a célt', () => {
    const lo = (kesik: number) => { const v = vilag(4, 2, { bot: false }); addig(v, (s) => s.sz === 'megy'); v.w.press(0, 'hold', 1); for (let i = 0; i < 36 + kesik; i++) v.w.step(DT); v.w.release(0, 'hold', kesik * DT); v.w.step(DT); return v.szabaly['golyok'][0].x1; };
    assert.ok(Math.abs(lo(0) - lo(9)) < 0.35, `${lo(0)} ${lo(9)}`);
  });
  test('átvezető jelenetben nincs gomb, és a telefon tudja a csapatot', () => {
    const v = vilag(1, 2, { bot: false }), c = () => v.w.controls(0), cs = v.all().harcosok.find((h) => h.ki === 0)!.cs;
    assert.equal(v.all().sz, 'vs'); assert.equal(c().buttons.length, 0); assert.equal(c().zaszlo, cs);
    addig(v, (s) => s.sz === 'megy'); assert.equal(c().buttons.length, 1); assert.equal(c().zaszlo, cs);
  });
  test('ha senki sem csinál semmit, akkor is végigér', () => {
    const v = vilag(9, 3, { bot: false }); let t = 0;
    while (!v.w.done && t < CSATA.seconds) { v.w.step(DT); t += DT; }
    assert.ok(v.w.done);
  });
  test('a próba mindhárom fegyvert megmutatja, pont nélkül, és újraindul', () => {
    const v = vilag(2, 4, { proba: true }), latott = new Set<number>(); let t = 0;
    while (!v.w.done && t < 60) { v.w.step(DT); t += DT; latott.add(v.all().fel); }
    assert.deepEqual([...latott], [1, 2, 3]); assert.ok(t < 48, `${t}`); assert.deepEqual(v.w.seats.map((s) => s.score), [0, 0, 0, 0, 0, 0]);
  });
  test('menet közben érkező a zsoldos helyére áll', () => {
    const v = vilag(5, 3); addig(v, (s) => s.sz === 'megy');
    v.w.resetSlot(4); v.w.step(DT);
    assert.equal(v.all().harcosok.filter((h) => h.ki < 0).length, 0); assert.ok(v.all().harcosok.some((h) => h.ki === 4));
    v.w.resetSlot(5); v.w.step(DT);
    assert.equal(v.all().harcosok.length, 6);
  });
  test('az ügyesebb gép jobb eredményt ér el', () => {
    const atlag = (skill: 0 | 1 | 2) => { let sum = 0; for (let seed = 1; seed <= 12; seed++) { const v = vilag(seed, 4, { skill }); addig(v, (s) => s.fel === 2 && s.sz === 'vege'); sum += v.all().allas[0] + v.all().allas[1]; } return sum / 12; };
    assert.ok(atlag(2) > atlag(0) * 1.15, `${atlag(0)} ${atlag(1)} ${atlag(2)}`);
  });
});
