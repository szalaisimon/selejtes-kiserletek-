import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, Stage } from '../src/display/stage.ts';

/** Egy gép: szintenként ennyi ms egy kép, `page` a böngésző saját munkája, `extra` más okból jövő késés az adott másodpercben. */
interface Machine { hz: number; costs: number[]; page?: number; extra?: (at: number) => number }
const STRONG = [5, 4, 3, 3, 2, 2], MIDDLE = [11, 9, 8, 7, 5, 4];
const LOBBY = 5;

/** Öt másodperc váró (ott harmadannyi a munka), utána játék, a valódi minőségállító logikával. Visszaadja, mikor melyik szintre váltott. */
function play({ hz, costs, page = 0, extra = () => 0 }: Machine, seconds: number) {
  const changes: { at: number; level: number }[] = [], step = 1000 / hz;
  let ms = 0;
  const at = () => ms / 1000, cost = () => costs[stage.level] * (at() < LOBBY ? 0.3 : 1);
  const stage = Object.assign(Object.create(Stage.prototype), {
    view: { kind: 'shelf' }, level: 0, pace: new Pace(), cost,
    setLevel: (level: number) => { stage.level = Math.min(level, costs.length - 1); changes.push({ at: at(), level: stage.level }); },
  });
  while (at() < LOBBY + seconds) {
    stage.keepUp(5000 + ms);
    // A kép azzal a frissítéssel jelenik meg, amelyikre elkészült.
    ms += Math.max(1, Math.ceil((cost() + page) / step - 1e-6)) * step + extra(at());
  }
  return { level: stage.level as number, changes, fps: stage.pace.fps as number };
}

test('ami elfér, az semmilyen kijelzőn nem romlik', () => {
  for (const costs of [STRONG, MIDDLE]) for (const hz of [30, 50, 60, 72]) assert.deepEqual(play({ hz, costs }, 90).changes, [], `${hz} Hz, ${costs[0]} ms`);
});

test('egyszeri akadás és háttérbe tett ablak után is marad a szép kép', () => {
  for (const pause of [400, 900, 3000, 600000]) {
    let once = true;
    const extra = (at: number) => (at > 8 && once ? (once = false, pause) : 0);
    assert.deepEqual(play({ hz: 60, costs: MIDDLE, extra }, 700).changes, [], `${pause} ms`);
  }
  // Erős gépen, amit tíz másodpercre lefoglal egy másik program: nem a rajzolás lassú.
  assert.deepEqual(play({ hz: 60, costs: [4, 3, 3, 2, 2, 2], extra: (at) => (at > 8 && at < 18 ? 34 : 0) }, 60).changes, []);
});

test('gyenge gépen pár másodperc alatt megvan a játszható szint, és ott is marad', () => {
  const weak: [number[], number][] = [[[20, 15, 13, 11, 9, 7], 0], [[45, 34, 25, 19, 14, 10], 0], [[120, 90, 70, 52, 37, 25], 0], [MIDDLE, 8]];
  for (const [costs, page] of weak) {
    const { level, changes, fps } = play({ hz: 60, costs, page }, 120), last = changes.at(-1)!.at - LOBBY;
    assert.ok(fps >= 58 || level === costs.length - 1, `${costs}: ${level}. szint, ${fps} FPS`);
    assert.ok(last < 5, `${costs}: ${last.toFixed(1)} mp-kor még váltott`);
    assert.ok(changes.every((c, i) => i === 0 || c.level > changes[i - 1].level), 'nem ugrál oda-vissza');
  }
});
