// A nagy csata a játszma közepén: mindig jön, egyszer jön, és nem zavarja a sorsolást.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Match } from '../src/server/match.ts';
import { CSATA } from '../src/shared/modes.ts';
import { CSATA_KOR, type Length } from '../src/shared/palya.ts';
import { DEFAULT_OPTIONS } from '../src/shared/protocol.ts';

const DT = 1 / 60;
function jatszma(seed: number, length: Length) {
  const m = new Match(seed), sor: string[] = [], fazis = new Set<string>();
  m.join(0); m.step(DT, [0]);
  assert.ok(m.setOptions({ ...DEFAULT_OPTIONS, length, short: length === 'rovid', bots: 3 }));
  m.start();
  let elozo = '';
  for (let n = 0; n < 60 * 3000 && (m.screen as string) !== 'final' && !m.finale; n++) {
    if (m.screen !== elozo && m.screen === 'practice') sor.push(m.world.mode.id);
    elozo = m.screen;
    if (m.screen === 'board') { fazis.add(m.board!.phase); const a = m.board!.asked(0); if (a) m.decide(0, a, 0); }
    if (m.screen === 'play') (m as unknown as { end(): void }).end(); else m.next();
    m.step(DT, [0]);
  }
  return { m, sor, fazis };
}

describe('félidő', () => {
  for (const length of ['rovid', 'kozepes', 'hosszu'] as const) test(`${length} játszmában mindig a megszokott helyen, pontosan egyszer jön`, () => {
    let volt = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { m, sor, fazis } = jatszma(seed, length);
      assert.ok(m.finale, `mag ${seed}: a döntőig eljut`);
      // Ha valaki különösen gyorsan ér az agyhoz, a csata kimaradhat: az élő döntőt nem tartja fel.
      if (sor.length <= CSATA_KOR[length]) { assert.ok(!sor.includes(CSATA.id)); continue; }
      volt++;
      assert.equal(sor.indexOf(CSATA.id), CSATA_KOR[length], `mag ${seed}: ${sor}`);
      assert.equal(sor.filter((x) => x === CSATA.id).length, 1);
      assert.ok(fazis.has('csata'));
    }
    assert.ok(volt >= 11, `${volt}/12 játszmában volt csata`);
  });
  test('nem kerül a sorsolásba, nem zárható ki, de a PRÓBA menüből indítható', () => {
    const m = new Match(3);
    m.join(0); m.step(DT, [0]);
    assert.equal(m.setOptions({ ...DEFAULT_OPTIONS, excluded: [CSATA.id] }) && !!m.options.excluded?.includes(CSATA.id), false);
    assert.ok(m.pick(CSATA.id, undefined, true)); assert.equal(m.world.mode.id, CSATA.id); assert.equal(m.info().mutans, false);
  });
});
