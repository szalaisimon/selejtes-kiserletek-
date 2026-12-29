import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PHASE } from '../src/game/phases.ts';
import { SHORT_ROUNDS } from '../src/game/palya.ts';
import { placings } from '../src/game/scoring.ts';
import { CELEBRATE, Match, MAX_FAULTS, MIN_FIGURES } from '../src/server/match.ts';
import { melyikDonto } from '../src/minigames/donto/state.ts';
import { World } from '../src/server/world.ts';
import { DEFAULT_OPTIONS, type GameOptions } from '../src/shared/protocol.ts';
import { FINAL_IDS } from '../src/shared/dontok.ts';
import { FINALE, MODES } from '../src/shared/modes.ts';
import { PARTS, GOAL } from '../src/shared/palya.ts';

const DT = 1 / 60;
const run = (m: Match, s: number, online: number[], owners = online) => { for (let i = 0; i < Math.round(s * 60); i++) m.step(DT, online, owners); };
function joined(n: number, seed = 1) {
  const m = new Match(seed), who = Array.from({ length: n }, (_, i) => i);
  for (const i of who) { m.join(i); m.world.setBot(i, false); }
  return { m, who };
}
const playing = (m: Match) => m.world.seats.flatMap((s, i) => (s.out ? [] : [i]));
/** Addig léptet, amíg a képernyő a kért nem lesz. */
function until(m: Match, screen: string, who: number[], max = 90) {
  for (let i = 0; i < max * 60; i++) { if (m.screen === screen) return; m.step(DT, who); }
  assert.fail(`nem jött el: ${screen}, itt áll: ${m.screen}`);
}

/** A döntő bemelegítését átugorja, ha van. */
const rajt = (m: Match) => (m.world.rules as { bemutato?: { atugor(): void } } | null)?.bemutato?.atugor();
/** Rögtön véget vet a futó játéknak: a tesztnek nem kell végigülnie. */
const end = (m: Match) => { const w = m as unknown as { flow: { finish(): void }; finish(): void }; w.flow.finish(); w.finish(); };
/** Véget vet a játéknak, és játszma közben az ünneplést is átugorja. */
const finish = (m: Match) => { end(m); if (m.board && m.screen === 'results') m.next(); };
const family = (id: string) => MODES.find((x) => x.id === id)?.family;
/** Elindítja a meccset, és átlapozza a szabályt. */
const begin = (m: Match, who: number[] = []) => { m.next(); for (let i = 0; i < 40 && m.screen === 'board'; i++) { m.next(); m.step(DT, who); } assert.equal(m.screen, 'practice'); };
/** Végigviszi a pályát, amíg új játék (vagy a döntő) nem jön. */
const board = (m: Match, who: number[]) => { for (let i = 0; i < 60 * 190 && m.screen === 'board'; i++) {
  for (const slot of who) { const ask = m.board!.asked(slot); if (ask) m.decide(slot,ask,0); }
  m.step(DT, who);
} assert.notEqual(m.screen, 'board'); };

describe('játszma', () => {
  test('a váróból csak a VIP indíthat, magától és mások kérésére sosem indul', () => {
    const { m, who } = joined(3); run(m, 5, who); assert.equal(m.info().vip, 0, 'az elsőként csatlakozó a VIP');
    for (const i of who) m.setReady(i, true); run(m, 5, who); assert.equal(m.screen, 'lobby', 'a KÉSZ itt nem számít'); assert.deepEqual(m.info().ready, Array(6).fill(false));
    assert.equal(m.startBy(1), false); assert.equal(m.startBy(5), false); assert.equal(m.screen, 'lobby');
    assert.deepEqual(who.map((i) => m.phone(i).vip!.me), [true, false, false]); assert.equal(m.phone(2).vip!.name, m.names(0));
    assert.equal(m.startBy(0), true); assert.equal(m.screen, 'board'); assert.equal(m.info().board!.phase, 'szabaly', 'előbb a szabály'); assert.equal(m.startBy(0), false, 'futó játszmát nem indít újra');
    assert.equal(m.phone(0).vip, undefined);
  });
  test('a VIP rövid kiesés után is ő marad, ha végleg elmegy, a legrégebben csatlakozott jelenlévő örökli', () => {
    const { m } = joined(4); m.step(DT, [0, 1, 2, 3]);
    run(m, 5, [1, 2, 3], [0, 1, 2, 3]); assert.equal(m.info().vip, 0); assert.equal(m.phone(1).vip!.here, false); assert.equal(m.startBy(1), false);
    m.step(DT, [0, 1, 2, 3]); assert.equal(m.startBy(0), true); m.toLobby();
    run(m, 1, [2, 3], [1, 2, 3]); assert.equal(m.info().vip, 2, 'az 1-es épp nincs itt'); m.step(DT, [0, 1, 2, 3]); assert.equal(m.info().vip, 2, 'a visszatérő nem veszi el');
    m.step(DT, [], []); assert.equal(m.info().vip, null); assert.equal(m.phone(3).vip!.name, null); m.step(DT, [3]); assert.equal(m.info().vip, 3);
  });
  test('a VIP a játékoshoz tartozik: figuraváltáskor vele megy, a helyére ülő új ember nem kapja meg', () => {
    const { m } = joined(3); m.step(DT, [0, 1, 2]); assert.ok(m.move(0, 5)); m.step(DT, [5, 1, 2]); assert.equal(m.info().vip, 5); assert.equal(m.startBy(0), false);
    m.join(0); m.step(DT, [0, 1, 2, 5]); assert.equal(m.info().vip, 5);
    m.join(5); m.step(DT, [0, 1, 2, 5]); assert.equal(m.info().vip, 1, 'az új ember a legfiatalabb'); assert.ok(m.move(1, 3)); m.step(DT, [0, 2, 3, 5]); assert.equal(m.startBy(3), true);
  });
  test('nyitott játékválasztó alatt a VIP sem indíthat, a laptop igen', () => {
    const { m, who } = joined(2); m.step(DT, who, who, true); assert.equal(m.phone(0).vip!.busy, true); assert.equal(m.startBy(0), false); m.step(DT, who); assert.equal(m.startBy(0), true); m.toLobby(); m.next(); assert.equal(m.screen, 'board');
  });
  test('a szabályt mindenki a telefonján lapozza; aki ma már látta, annak nem jön újra, új embernek igen', () => {
    const { m, who } = joined(2); m.next(); for (let page = 0; page < 4; page++) { assert.equal(m.info().board!.page, page); for (const i of who) { const { ask, title } = m.phone(i).board!; assert.ok(ask && title); assert.equal(m.decide(i, ask!.id, 0), true); } run(m, 0.6, who); }
    assert.equal(m.info().board!.phase, 'sorsolas'); until(m,'practice',who); assert.equal(m.info().round, 1); m.toLobby(); m.step(DT, who); m.next(); assert.equal(m.info().board!.phase,'sorsolas', 'másodszor nem'); m.toLobby(); m.join(2); m.step(DT, [0, 1, 2]); m.next(); assert.equal(m.screen, 'board', 'az új játékos még nem látta');
  });
  test('üres váróban nem indul magától', () => { const m = new Match(1); run(m, 5, []); assert.equal(m.screen, 'lobby'); });
  test('teljes játszma: szabály, játék, pálya, játék, pálya, amíg valaki fel nem ébreszti a Pácienst, aztán döntő és végeredmény', () => {
    const { m, who } = joined(2); begin(m, who); let round = 0, before = '';
    while (!m.finale) {
      assert.equal(m.screen, 'practice'); assert.equal(m.info().round, ++round); assert.ok(round < 14);
      const { mode } = m.info(); assert.notEqual(family(mode), family(before) ?? null); before = mode;
      m.next(); until(m, 'play', who); if (round < 3) until(m, 'board', who); else finish(m);
      assert.equal(m.screen, 'board'); const { offer, chooser, place } = m.info().board!;
      assert.ok(offer.length && offer.every(id=>family(id)!==family(mode))); assert.equal(chooser,null); assert.equal(place.filter((x) => x !== null).length, MIN_FIGURES);
      board(m, who); const now = m.info(); if (!m.finale && now.mode !== 'csata') assert.ok(offer.includes(now.mode) || now.board?.chooser !== null);
    }
    const { start: lives, wakers } = m.info().board!; assert.ok(wakers.length || round === m.info().board!.rounds); assert.equal(m.screen, 'practice'); m.next(); assert.equal(m.info().mode, FINALE.id); assert.deepEqual(m.world.lives, lives);
    until(m, 'final', who, 200); const res = m.info().result!; assert.deepEqual(res.winners, [res.place.indexOf(1)]); assert.deepEqual(res.totals, m.info().board!.parts.map((x) => x.length));
    m.next(); m.next(); assert.equal(m.info().round <= 1, true); assert.ok(m.info().board!.parts.every((x) => !x.length) && m.info().board!.at.every((x) => x === m.info().board!.plan.start), 'az új játszma a választott pálya elején indul');
  });
  test('egy este alatt minden játék sorra kerül, és sosem jön egymás után két hasonló', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { m, who } = joined(3, seed), seen: string[] = []; begin(m, who);
      while (seen.length < MODES.length + 2) { seen.push(m.info().mode); finish(m); board(m, who); if (m.finale) { finish(m); assert.equal(m.screen, 'final'); begin(m, who); } }
      assert.equal(new Set(seen.slice(0, 7)).size, 7, `${seed}: egy meccsen belül ismétlődött`);
      assert.equal(new Set(seen).size, MODES.length, `${seed}`);
      seen.forEach((id, i) => { if (i) assert.notEqual(family(id), family(seen[i - 1]), `${seed}: ${seen[i - 1]} után ${id}`); });
    }
  });
  test('ismétléskor is mindenki készen áll a rajt előtt', () => {
    const { m, who } = joined(2); begin(m, who); const { mode } = m.info(); run(m, 20, who); assert.equal(m.screen, 'practice', 'az elsőre várunk');
    finish(m); Object.assign(m.board!, { offer: [mode], eligible: [mode] }); board(m, who); assert.equal(m.info().mode, mode); run(m, 90, who); assert.equal(m.screen,'practice'); m.setReady(0,true); m.setReady(1,true); m.step(DT,who); assert.equal(m.screen, 'countdown');
  });
  test('ember nélkül is végigmegy: csupa bot, a próbák maguktól lezárulnak, van győztes', () => {
    const m = new Match(3); m.next(); assert.equal(playing(m).length, MIN_FIGURES); until(m, 'final', [], 2400);
    const r = m.info().result!; assert.ok(r.winners.length >= 1); assert.ok(r.winners.every((w) => playing(m).includes(w) && r.place[w] === 1));
  });
  test('a szabály után kézi válaszokkal folytatódik a játszma', () => {
    const { m, who } = joined(2); m.next(); until(m, 'practice', who); m.next(); until(m, 'play', who); finish(m); board(m, who); assert.equal(m.screen, 'practice'); assert.equal(m.info().round, 2);
  });
  test('a pályán a telefon dönt: dobás, aztán a következő játék; minden mondat kész, a nevekkel együtt', () => {
    const { m, who } = joined(4); m.names = (i) => ['Anna', 'Béla', 'Cili', 'Dezső'][i] ?? 'Gép'; begin(m, who); assert.equal(m.decide(0, '1.1', 0), false); m.board!.at.splice(0,4,m.board!.plan.start,18,19,18); m.board!.route.forEach(r=>r.fill(false)); finish(m); for (let i = 0; i < 600 && m.info().board!.phase !== 'dobas'; i++) m.step(DT, who);
    for (const slot of m.info().board!.order) {
      for (let t=0;t<60*30 && !m.phone(slot).board?.ask;t++) m.step(DT,who);
      assert.equal(m.info().board!.turn, slot);
      const ask = m.phone(slot).board!.ask!;
      assert.equal(ask.buttons[0].label,'DOBJ!');
      for (const other of who.filter(i=>i!==slot)) assert.equal(m.phone(other).board!.ask,null);
      m.next(); m.step(DT,who); assert.equal(m.info().board!.phase,'dobas');
      assert.ok(m.decide(slot,ask.id,0)); assert.ok(m.info().board!.dice[slot]);
    }
    for (let t=0;t<60*30;t++) {
      if(m.info().board!.phase==='valasztas') break;
      m.step(DT,who);
    }
    const {chooser,offer} = m.info().board!;
    const ask=m.phone(chooser!).board!.ask!;
    assert.deepEqual(ask.buttons.map(x=>x.game),offer); m.decide(chooser!,ask.id,1);
    until(m, 'practice', who); assert.equal(m.phone(0).board, null); assert.equal(m.info().mode, offer[1]);
  });
  test('aki eléri az agyat, elindítja a döntőt; az életek a testrészekből jönnek, igazítva', () => {
    const { m, who } = joined(3); begin(m, who); m.board!.parts[1] = [...PARTS]; m.board!.parts[0] = ['agy']; m.board!.at[1] = GOAL-1; finish(m); board(m, who);
    assert.equal(m.finale, true); assert.equal(m.board!.lives(1), 9, 'a tábla számlálója marad'); assert.equal(m.world.lives[1], 6); assert.ok(m.world.lives[0] >= 4 && m.world.lives[0] <= 6); assert.equal(m.info().finale, true); assert.deepEqual(m.phone(0).controls, m.world.rules!.controls?.(0) ?? FINALE.controls); assert.deepEqual(m.world.lives, m.info().board!.start);
    m.join(3); assert.equal(m.world.lives[3], m.info().board!.start[3], 'aki a döntőbe száll be, ugyanígy igazított élettel indul'); assert.ok(m.world.lives[3] >= 4);
  });
  test('a döntő próbáján az utolsó élet is megmarad és a rajt újraosztja az életeket', () => {
    const {m,who}=joined(6); begin(m,who); m.board!.at[0]=GOAL-1; finish(m); board(m,who);
    assert.ok(m.finale); assert.equal(m.screen,'practice');
    const rule=m.world.rules as unknown as { lives:number[] };
    rule.lives[1]=1; run(m,3,who); m.world.actors[1].x=-8; run(m,1,who);
    assert.equal(rule.lives[1],1); assert.equal(m.screen,'practice');
    const lives=[...m.world.lives]; m.next(); until(m,'play',who);
    assert.deepEqual((m.world.rules as unknown as {lives:number[]}).lives,lives);
  });
  test('az utolsó ember mellett a gépek is versenyben maradnak, az utolsó túlélő nyer', () => {
    const { m, who } = joined(2); begin(m, who); m.board!.at[1] = GOAL-1; finish(m); board(m, who);
    m.world.finalId='szalag'; // Ez a próba kifejezetten a szalag darálójával ejti ki a játékosokat.
    m.next(); until(m, 'play', who); rajt(m);
    const rule = m.world.rules as unknown as { lives: number[]; pres: unknown; win: number[] };
    run(m, 2.65, who); rule.pres = null;
    rule.lives[0] = 1; m.world.actors[0].x = -8;
    run(m, 0.1, who); assert.equal(m.screen, 'play'); assert.equal(m.left, null);
    assert.deepEqual(rule.win, []); assert.equal(rule.lives.filter(n => n > 0).length, 3);
    for (const i of [1, 2]) { rule.lives[i] = 1; m.world.actors[i].x = -8; }
    until(m, 'final', who, 6);
    assert.deepEqual(rule.win, [3]); assert.deepEqual(m.info().result!.winners, [3]);
    assert.equal(m.info().result!.place[3], 1); assert.notEqual(m.phone(1).place, 1);
  });
  test('a próba pontjai nem számítanak, a játék tiszta lappal indul', () => {
    const { m, who } = joined(2); m.pick('korong'); run(m, 20, who); assert.ok(m.world.seats.some((s) => s.falls > 0));
    m.next(); m.step(DT, who); assert.equal(m.screen, 'countdown'); assert.ok(m.world.seats.every((s) => s.score === 0 && s.falls === 0 && !s.falling));
  });
  test('visszaszámlálás alatt senki sem mozdul, a gomb hatástalan', () => {
    const { m, who } = joined(2); m.pick('korong'); m.next(); m.step(DT, who); const at = JSON.stringify(m.world.snapshot());
    m.world.setMove(0, 1, 0); m.press(0, 'dash', 5); run(m, 1, who); assert.equal(JSON.stringify(m.world.snapshot()), at);
  });
  test('a hat külön döntő próba, rajt és ismétlés után is ugyanaz a pálya, fejenként három élettel', () => {
    for (const id of FINAL_IDS) for (let n = 2; n <= 6; n++) {
      const { m, who } = joined(n);
      m.setOptions({ ...DEFAULT_OPTIONS, bots: 0 });
      m.step(DT, who);
      assert.equal(m.pick('donto', id), true);
      const verify = () => {
        assert.equal(m.info().board, null);
        assert.equal(m.info().finalId, id);
        const state = m.world.extra();
        assert.ok(state?.kind === 'donto');
        assert.equal(melyikDonto(state), id);
        assert.deepEqual(state.lives.filter(x => x >= 0), who.map(() => 3));
      };
      verify();
      run(m, 4, who);
      m.next();
      until(m, 'play', who);
      verify();
      end(m);
      m.next();
      verify();
      m.toLobby();
      assert.equal(m.info().finalId, undefined);
    }
    const { m } = joined(2);
    assert.equal(m.pick('donto', 'nincs' as never), false);
    assert.equal(m.pick('beka', 'torony'), false);
    assert.equal(m.screen, 'lobby');
  });
  test('egy játék kipróbálása ismétlődik, és nem ér véget a játszma', () => {
    const { m, who } = joined(2); assert.equal(m.pick('nincs'), false); assert.equal(m.screen, 'lobby'); assert.equal(m.pick('pres'), true);
    m.next(); until(m, 'results', who); m.next(); assert.equal(m.screen, 'practice'); assert.equal(m.info().mode, 'pres'); assert.equal(m.info().rounds, 0); assert.equal(m.info().board, null);
  });
  test('bármikor vissza lehet lépni a váróba, és újra lehet indítani', () => {
    const { m, who } = joined(2);
    for (const s of ['practice', 'countdown', 'play', 'board']) { m.step(DT, who); begin(m, who); if (s !== 'practice') { m.next(); until(m, s === 'board' ? 'play' : s, who); if (s === 'board') finish(m); } assert.equal(m.screen, s); m.toLobby(); run(m, 0.5, who); assert.equal(m.screen, 'lobby'); assert.equal(m.info().result, null); assert.equal(m.info().board, null); }
  });
  test('elkésett KÉSZ (visszaszámláláskor, játékban, a pályán) nem indítja el előre a következő játszmát', () => {
    const { m, who } = joined(1); begin(m, who); m.board!.at[0] = GOAL-1; m.next();
    for (const s of ['countdown', 'play', 'board']) { if (s === 'board') finish(m); else until(m, s, who); m.setReady(0, true); assert.equal(m.phone(0).ready, false); }
    board(m, who); finish(m); assert.equal(m.screen, 'final'); run(m, 5, who); assert.equal(m.screen, 'final'); m.setReady(0, true); run(m, 0.1, who); assert.equal(m.screen, 'final'); assert.equal(m.startBy(1), false); assert.equal(m.startBy(0), true); assert.equal(m.info().board!.phase,'sorsolas');
  });
  test('dupla Szóköz nem ugrik át próbát, két szabályoldalt vagy végeredményt, de kis idő múlva tovább lehet lépni', () => {
    const { m, who } = joined(1), twice = () => { for (let i = 0; i < 2; i++) { m.next(0.7); m.step(DT, who); } };
    run(m, 1, who); twice(); assert.equal(m.info().board!.page, 0); run(m, 0.8, who); twice(); assert.equal(m.info().board!.page, 1, 'egyszerre csak egyet lapoz'); until(m, 'practice', who); twice(); assert.equal(m.screen, 'practice', 'most jelent meg');
    m.board!.at[0] = GOAL-1; finish(m); m.step(DT, who); twice(); assert.equal(m.info().board!.phase, 'helyezes', 'most jelent meg'); board(m, who); finish(m); twice(); assert.equal(m.screen, 'final'); run(m, 1, who); m.next(0.7); m.next(0.7); assert.equal(m.info().result === null || m.screen !== 'final', true);
  });
});

describe('létszám', () => {
  for (const n of [1, 2, 3, 4, 5, 6]) test(`${n} emberhez ${Math.max(0, MIN_FIGURES - n)} bot jár`, () => { const { m, who } = joined(n); begin(m, who); assert.equal(playing(m).length, Math.max(MIN_FIGURES, n)); for (let i = 0; i < n; i++) assert.ok(!m.world.seats[i].out); });
  test('az üres helyek nem mozognak, nem kapnak pontot, és nem találhatók el', () => {
    const { m, who } = joined(2); m.pick('korong'); const at = JSON.stringify(m.world.snapshot().slice(4)); m.next(); until(m, 'results', who);
    const res = m.info().result!; for (const i of [4, 5]) { assert.equal(res.place[i], null); assert.equal(res.gained[i], 0); assert.equal(m.world.seats[i].falls, 0); }
    assert.equal(JSON.stringify(m.world.snapshot().slice(4)), at);
  });
  test('menet közben belépő azonnal játszik, és a leghátul állóval egy szintről indul', () => {
    const { m, who } = joined(3); begin(m, who); m.board!.parts = [['agy', 'sziv', 'lab'], ['kar'], ['szem', 'ful'], [], [], []]; run(m, 1, who); m.join(4); assert.equal(m.board!.parts[4].length, 1); assert.equal(m.world.seats[4].out, false);
  });
  test('aki megszakadt, annak a helye és a testrészei megmaradnak a következő körre is', () => {
    const { m } = joined(5); begin(m, [0, 1, 2, 3, 4]); m.board!.parts[4] = ['agy', 'lab']; finish(m);
    run(m,20,[0,1,2,3],[0,1,2,3,4]); assert.equal(m.screen,'board');
    board(m,[0,1,2,3,4]);
    assert.equal(m.info().round, 2); assert.equal(m.world.seats[4].out, false); assert.ok(m.board!.parts[4].length >= 1);
  });
  test('aki végleg elment, azt a gép viszi tovább, nem egy új, üres kezű bot', () => {
    const { m } = joined(4); begin(m, [0, 1, 2, 3]); m.board!.parts[3] = ['agy', 'lab']; finish(m); board(m,[0,1,2]);
    assert.deepEqual(playing(m), [0, 1, 2, 3]);
  });
  test('ha senkit sem várunk vissza, a próba bemutatóként megy tovább; a megkerült játékos folytathatja', () => {
    const { m } = joined(1); m.move(0, 5); begin(m, [5]); m.board!.parts[5] = ['agy', 'lab']; run(m, 30, [], [5]); assert.equal(m.screen, 'practice', 'akit visszavárunk, arra vár');
    m.world.setBot(5, true); until(m, 'play', []); finish(m); board(m, []); assert.equal(m.world.seats[5].out, false, 'a gép viszi tovább');
    const had = m.board!.parts[5].length; m.world.setBot(5, false); m.comeBack(5); assert.equal(m.board!.parts[5].length, had); assert.ok(had >= 1);
  });
});

describe('a döntő bemelegítése', () => {
  type Warm = { bemutato: { fut: boolean; count: number | null } };
  const rules = (m: Match) => m.world.rules as unknown as Warm;
  /** A próbában kivárja a bemelegítés végét. */
  const watch = (m: Match, who: number[]) => { for (let i = 0; i < 60 * 60 && rules(m).bemutato.fut; i++) m.step(DT, who); assert.equal(m.screen, 'practice'); assert.equal(rules(m).bemutato.fut, false); };
  for (const id of FINAL_IDS) test(`${id}: döntőnként legfeljebb egyszer megy le, élesben soha`, () => {
    const { m, who } = joined(3); m.step(DT, who); m.pick('donto', id); assert.equal(rules(m).bemutato.fut, true);
    const live = (all: number[]) => { until(m, 'countdown', all); assert.equal(rules(m).bemutato.fut, false); until(m, 'play', all); assert.equal(rules(m).bemutato.fut, false); assert.equal(rules(m).bemutato.count, 0, 'RAJT!'); assert.equal((m.world.extra() as { bemutato?: unknown }).bemutato, undefined); };
    // Félbehagyott próba: KÉSZ a bemelegítés közepén, élesben akkor sem kezdődik elölről.
    run(m, 5, who); assert.equal(rules(m).bemutato.fut, true); for (const i of who) m.setReady(i, true); live(who); run(m, 1, who); assert.equal(rules(m).bemutato.count, null);
    for (let i = 0; i < 60 * 200 && !m.world.done; i++) m.step(DT, who); assert.equal(m.screen, 'results', 'bemelegítés nélkül is végigmegy'); assert.equal(m.info().result!.winners.length, 1);
    // Végignézve: a magától újrainduló próba már a játékkal kezdődik, és élesben sincs.
    m.toLobby(); m.pick('donto', id); assert.equal(rules(m).bemutato.fut, true, 'új próba, új bemelegítés'); watch(m, who);
    const old = m.world.rules!; Object.defineProperty(old, 'done', { value: true }); m.step(DT, who); assert.notEqual(m.world.rules, old); assert.equal(m.screen, 'practice'); assert.equal(rules(m).bemutato.fut, false);
    m.join(4); const all = [...who, 4]; run(m, 1, all); m.next(); live(all);
    // Ugyanaz a döntő még egyszer, a próba menüből: nem ismétli.
    end(m); m.next(); assert.equal(m.screen, 'practice'); assert.equal(rules(m).bemutato.fut, false);
  });
  test('a visszatérő játékos nem új ember, és a hiba miatt újrainduló döntő is emlékszik', () => {
    const { m, who } = joined(3); begin(m, who); m.board!.at[0] = GOAL - 1; finish(m); board(m, who); assert.ok(m.finale); assert.equal(rules(m).bemutato.fut, true); watch(m, who); m.world.setBot(1, true); m.world.setBot(1, false); m.comeBack(1);
    m.next(); until(m, 'play', who); assert.equal(rules(m).bemutato.fut, false); m.rescue(); assert.equal(m.screen, 'countdown'); assert.equal(rules(m).bemutato.fut, false);
  });
});

describe('hibás játék', () => {
  /** Mint a szerver: ha a lépés kivételt dob, a játszma megmenti magát. */
  const step = (m: Match, who: number[]) => { try { m.step(DT, who); m.world.extra(); who.forEach((i) => m.phone(i)); return false; } catch { m.rescue(); return true; } };
  const safe = (m: Match, who: number[], test: () => boolean, max = 60) => { for (let i = 0; i < max * 60; i++) { if (test()) return; step(m, who); } assert.fail(`nem jött el, itt áll: ${m.screen}`); };
  const bad = () => { throw new Error('szándékos hiba'); };
  const state = (m: Match) => ({ parts: m.board!.parts.map((p) => p.length), at: [...m.board!.at], round: m.info().round });
  test('minijátékban: lezárul az addigi pontokkal, jön a tábla, és megy tovább a játszma', () => {
    for (const method of ['step', 'state'] as const) {
      const { m, who } = joined(3); begin(m, who); m.next(); until(m, 'play', who); m.world.seats.forEach((s, i) => { s.score = [2, 9, 5, 0][i] ?? 0; });
      const { board: table } = m, { round } = state(m); m.world.rules = { step() {}, state: () => ({}) as never, done: false, [method]: bad };
      assert.equal(step(m, who), true); assert.equal(m.screen, 'results'); assert.equal(m.board, table, 'a tábla megmaradt');
      assert.deepEqual(m.info().result!.place.slice(0, 4), [3, 1, 2, 4]); assert.deepEqual(m.info().result!.winners, [1]); assert.equal(m.world.extra(), null);
      safe(m, who, () => m.screen === 'board'); assert.equal(m.board!.parts[1].length, 1); board(m, who); assert.equal(m.screen, 'practice'); assert.equal(m.info().round, round + 1); assert.ok(m.world.rules);
    }
  });
  test('próbában és rajtnál is: a próba pontjai nem számítanak, mindenki egyforma', () => {
    for (const phase of ['practice', 'countdown']) {
      const { m, who } = joined(2); begin(m, who); if (phase === 'countdown') { m.next(); m.step(DT, who); } assert.equal(m.screen, phase);
      m.world.seats[0].score = 50; m.world.rules!.state = bad; assert.equal(step(m, who), true);
      assert.equal(m.screen, 'results'); assert.deepEqual(m.info().result!.place.filter((x) => x !== null), [1, 1, 1, 1]);
    }
  });
  test('döntőben: a döntő újraindul ugyanazzal a pályával és életekkel, a tábla állása megmarad', () => {
    for (const phase of ['practice', 'countdown', 'play'] as const) {
      const { m, who } = joined(3); begin(m, who); m.board!.parts[1] = [...PARTS]; m.board!.at[1] = GOAL - 1; finish(m); board(m, who); assert.ok(m.finale);
      if (phase !== 'practice') { m.next(); until(m, phase, who); }
      const before = { ...state(m), finalId: m.world.finalId, lives: [...m.world.lives] }; m.world.rules!.step = m.world.rules!.state = bad as never;
      if (step(m, who) === false) assert.fail('nem dobott');
      assert.equal(m.screen, phase === 'practice' ? 'practice' : 'countdown', 'élesben rögtön a visszaszámlálás jön'); assert.equal(m.finale, true);
      assert.deepEqual({ ...state(m), finalId: m.world.finalId, lives: [...m.world.lives] }, before);
      if (phase === 'practice') m.next();
      until(m, 'play', who); assert.deepEqual((m.world.rules as unknown as { lives: number[] }).lives, before.lives.map((l, i) => (m.world.seats[i].out ? -1 : l)));
      rajt(m); finish(m); assert.equal(m.screen, 'final');
    }
  });
  test('ismétlődő hiba a váróba visz, végtelen kör nélkül; egy rendben lezárt játék után újra van türelem', () => {
    const broken = (m: Match, times: number) => { const set = m.world.setMode; let left = times; m.world.setMode = function (this: World, ...a: Parameters<World['setMode']>) { if (left-- > 0) { m.world.rules = null; bad(); } return set.apply(this, a); }; };
    const { m, who } = joined(2); begin(m, who); m.board!.at[0] = GOAL - 1; finish(m); while (!m.board!.done) { for (const i of who) { const ask = m.board!.asked(i); if (ask) m.decide(i, ask, 0); } m.board!.step(DT, (i) => who.includes(i)); }
    broken(m, Infinity); assert.equal(step(m, who), true); assert.equal(m.screen, 'lobby', 'a döntő fel sem épül'); assert.equal(m.board, null);
    // Minden minijáték elromlik: az első három után tovább, a negyediknél váró.
    const n = joined(2, 5); begin(n.m, n.who); let faults = 0;
    while (n.m.screen !== 'lobby') { if (n.m.live) { n.m.world.rules = { step: bad, state: () => ({}) as never, done: false }; } if (step(n.m, n.who)) faults++; for (const i of n.who) { const ask = n.m.board?.asked(i); if (ask) n.m.decide(i, ask, 0); } assert.ok(faults <= MAX_FAULTS + 1); }
    assert.equal(faults, MAX_FAULTS + 1);
    const o = joined(2, 6); begin(o.m, o.who);
    for (let k = 0; k < MAX_FAULTS * 2; k++) { o.m.world.rules = { step: bad, state: () => ({}) as never, done: false }; assert.equal(step(o.m, o.who), true); assert.equal(o.m.screen, 'results', `${k}`); o.m.next(); board(o.m, o.who); if (o.m.finale) break; o.m.next(); until(o.m, 'play', o.who); (o.m.world as unknown as { rules: object }).rules = { step() {}, state: () => ({}), done: true }; o.m.step(DT, o.who); assert.equal(o.m.screen, 'results'); o.m.next(); board(o.m, o.who); if (o.m.finale) break; }
    assert.notEqual(o.m.screen, 'lobby');
  });
  test('egyetlen játék próbáján a hiba a váróba visz, és a végeredményt nem viszi el', () => {
    const { m, who } = joined(1); m.pick('lift'); m.world.rules!.step = bad; assert.equal(step(m, who), true); assert.equal(m.screen, 'lobby');
    begin(m, who); m.board!.at[0] = GOAL - 1; finish(m); board(m, who); finish(m); assert.equal(m.screen, 'final'); m.world.rules!.state = bad; assert.equal(step(m, who), true); assert.equal(m.screen, 'final'); assert.equal(step(m, who), false);
  });
});

describe('karakterválasztás', () => {
  test('alanycsere után a játékos emlékszik a szabályra, a régi helyét elfoglaló újonc nem', () => {
    const { m, who } = joined(1); begin(m, who); m.toLobby();
    assert.ok(m.move(0, 5)); m.step(DT, [5]); m.next(); assert.equal(m.info().board!.phase, 'sorsolas');
    m.toLobby(); m.join(0); m.step(DT, [5, 0]); m.next(); assert.equal(m.screen, 'board');
  });
  test('szabad alanyra átülhet, foglaltra és érvénytelenre nem', () => {
    const { m } = joined(2); assert.deepEqual(m.phone(0).taken, [1]); assert.equal(m.move(0, 1), false);
    for (const bad of [-1, 6, 1.5, NaN, '3', null, undefined]) assert.equal(m.move(0, bad as number), false, String(bad));
    assert.equal(m.move(0, 4), true); assert.deepEqual(m.phone(1).taken, [4]); assert.deepEqual(m.phone(4).taken, [1]); assert.equal(m.move(1, 0), true);
  });
  test('ha fut a játék, nem cserélhet', () => {
    const { m } = joined(2); assert.equal(m.move(0, 4), true); m.next(); assert.equal(m.move(4, 5), false); assert.deepEqual(m.phone(4).taken, []);
  });
  test('a választott alany játszik, a régi helyére bot kerülhet', () => { const { m } = joined(1); m.move(0, 5); m.next(); assert.deepEqual(playing(m), [0, 1, 2, 5]); });
  test('a régi helyére kerülő bot tényleg játszik, nem áll szoborként', () => {
    const { m, who } = joined(1); m.move(0, 5); assert.equal(m.world.seats[0].bot, true); assert.equal(m.world.seats[5].bot, false);
    m.pick('korong'); const { x, z } = m.world.actors[0]; run(m, 3, who.map(() => 5)); assert.ok(Math.hypot(m.world.actors[0].x - x, m.world.actors[0].z - z) > 0.5);
  });
});

describe('amit a telefon mutat', () => {
  test('irányítás csak próbán, visszaszámláláskor és játékban van, és mindig a játéké', () => {
    const { m, who } = joined(1); assert.equal(m.phone(0).controls, null);
    // A Röntgen gombjai körönként, a Pukivacsoráé vacsoránként mást írnak, azt a saját tesztjük nézi.
    for (const mode of MODES.filter((x) => x.id !== 'rontgen' && x.id !== 'puki')) {
      m.pick(mode.id); assert.deepEqual(m.phone(0), { screen: 'practice', slot: 0, taken: [], controls: mode.controls, ready: false, place: null, gained: 0, board: null }, mode.id);
      m.setReady(0, true); assert.equal(m.phone(0).ready, true); m.step(DT, who); assert.equal(m.phone(0).screen, 'countdown'); assert.deepEqual(m.phone(0).controls, mode.controls);
      until(m, 'play', who); assert.deepEqual(m.phone(0).controls, mode.controls); until(m, 'results', who); assert.equal(m.phone(0).controls, null); assert.ok(m.phone(0).place! >= 1);
    }
  });
  test('azonos pontnál a kevesebb leesés dönt', () => {
    const { m, who } = joined(2); m.pick('korong'); m.next(); until(m, 'play', who); (m.world.rules as unknown as { game: { menet: number } }).game.menet = 3;
    m.world.seats.forEach((s, i) => { s.score = i < 2 ? 100 : 0; s.falls = i; }); until(m, 'results', who); assert.equal(m.phone(0).place, 1); assert.equal(m.phone(1).place, 2);
  });
});

describe('győztes pillanat', () => {
  test('a minijáték után pár másodpercig a győztes látszik a pontokkal, aztán magától jön a tábla', () => {
    const { m, who } = joined(3); begin(m, who); m.next(); until(m, 'play', who); m.world.seats.forEach((s, i) => { s.score = i === 1 ? 9 : 0; }); end(m);
    assert.equal(m.screen, 'results'); assert.equal(m.info().rounds, -1); assert.deepEqual(m.info().result!.winners, [1]); assert.equal(m.phone(1).place, 1); assert.equal(m.phone(1).gained, 9);
    run(m, CELEBRATE - 0.2, who); assert.equal(m.screen, 'results'); run(m, 0.4, who); assert.equal(m.screen, 'board'); assert.equal(m.info().board!.phase, 'helyezes'); assert.equal(m.board!.stats[1].wins, 1);
  });
  test('Szóközzel átugorható, a váróba lépve eltűnik, a döntő után nincs', () => {
    const { m, who } = joined(2); begin(m, who); end(m); m.next(0.7); assert.equal(m.screen, 'results'); run(m, 0.8, who); m.next(0.7); assert.equal(m.screen, 'board');
    m.toLobby(); begin(m, who); end(m); m.toLobby(); run(m, 5, who); assert.equal(m.screen, 'lobby');
    begin(m, who); m.board!.at[0] = GOAL - 1; finish(m); board(m, who); finish(m); assert.equal(m.screen, 'final');
  });
  test('ünneplés közben belépő sem akasztja meg', () => { const { m, who } = joined(2); begin(m, who); end(m); m.join(5); run(m, CELEBRATE + 0.8, [...who, 5]); assert.equal(m.screen, 'board'); });
});

describe('beállítások', () => {
  const set = (m: Match, o: object) => m.setOptions({ ...m.options, ...o } as GameOptions);
  test('a rövid játszma legkésőbb a beállított körkorlát után döntővel zárul', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { m, who } = joined(2, seed); assert.ok(set(m, { short: true })); begin(m, who); let rounds = 0;
      while (!m.finale) { rounds++; finish(m); board(m, who); }
      assert.ok(rounds <= SHORT_ROUNDS, `${rounds}`); assert.equal(m.info().board!.rounds, SHORT_ROUNDS);
    }
  });
  test('annyi gép indul, amennyit kértek, de legalább ketten és legfeljebb hatan játszanak', () => {
    for (const people of [1, 2, 3, 6]) for (const bots of [null, 0, 1, 3, 5]) {
      const { m, who } = joined(people); assert.ok(set(m, { bots })); begin(m, who);
      const want = bots === null ? Math.max(4, people) : Math.min(6, Math.max(2, people + bots));
      assert.equal(playing(m).length, want, `${people} ember, ${bots} gép`); finish(m); board(m, who); assert.equal(playing(m).length, want);
    }
  });
  test('menet közben és hibás értékkel nem változtatható', () => {
    const { m, who } = joined(2);
    for (const bad of [null, {}, { short: 1, bots: 1, skill: 1 }, { short: true, bots: 6, skill: 1 }, { short: true, bots: 1.5, skill: 1 }, { short: true, bots: 0, skill: 3 }]) assert.equal(m.setOptions(bad as GameOptions), false);
    assert.deepEqual(m.options, DEFAULT_OPTIONS); begin(m, who); assert.equal(set(m, { short: true }), false);
  });
  for (const n of [2, 3]) test(`minden játék végigjátszható ${n} gépi játékossal is`, () => {
    for (const mode of [...MODES, FINALE]) for (const skill of [0, 1, 2] as const) {
      const m = new Match(7); set(m, { bots: n, skill }); m.pick(mode.id); assert.equal(playing(m).length, n); m.next(); until(m, 'play', []); rajt(m); until(m, 'results', [], mode.seconds + 2);
      assert.ok(m.info().result!.winners.length >= 1, mode.id); assert.ok(m.world.seats.every((s) => Number.isFinite(s.score)), mode.id);
    }
  });
});

/** Három nehéz és három könnyű gép egy asztalnál: melyik csapat átlagos helyezése jobb? */
test('a nehéz gépek összességében jobbak a könnyűeknél', () => {
  const report: string[] = []; let better = 0;
  for (const mode of MODES) {
    let hard = 0, easy = 0; const games = 24;
    for (let seed = 1; seed <= games; seed++) {
      const w = new World(seed * 77, mode.id); w.seats.forEach((s) => { s.out = false; }); w.skill.forEach((_, i) => { w.skill[i] = (i + seed) % 2 ? 2 : 0; }); w.setMode(mode.id);
      for (let i = 0; i < mode.seconds * 60 && !w.done; i++) w.step(DT);
      const place = placings(w.seats.map((s) => s.score)); place.forEach((p, i) => { if (w.skill[i]) hard += p; else easy += p; });
    }
    hard /= games * 3; easy /= games * 3; if (hard < easy) better++; report.push(`${mode.id} ${hard.toFixed(2)}/${easy.toFixed(2)}`);
  }
  console.log(`# helyezés, nehéz/könnyű: ${report.join(', ')}`);
  assert.ok(better >= MODES.length - 3, report.join(', '));
});
