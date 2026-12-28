/** Teljes botjátszmák a szerver saját órájával, a várótól a következő rajtig. */
import assert from 'node:assert/strict';
import { Match } from '../src/server/match.ts';
import { FINAL_IDS } from '../src/shared/dontok.ts';
import type { DontoState } from '../src/minigames/donto/state.ts';

const lengths = ['rovid', 'kozepes', 'hosszu'] as const;
const times = new Map(FINAL_IDS.map((id) => [id, [] as number[]]));
let seed = 7521;
for (const length of lengths)
  for (let players = 2; players <= 6; players++) {
    const m = new Match(seed++);
    // A hatodik helyet egy lecsatlakozott telefon helyére beülő gép tölti ki.
    const away = players === 6 ? [5] : [];
    m.step(1 / 60, [], away);
    let last = '';
    const seen = new Set<string>();
    for (let n = 0; n < 100 && seen.size < FINAL_IDS.length; n++) {
      m.toLobby();
      assert.ok(m.setOptions({ length, short: length === 'rovid', bots: players === 6 ? 5 : players, skill: 1 }));
      m.start();
      assert.equal(m.world.seats.filter((s) => !s.out).length, players);
      for (let ticks = 0; m.screen !== 'final' && ticks < 60 * 2000; ticks++) {
        if (m.screen === 'practice' || m.screen === 'board') m.next();
        m.step(1 / 60, [], away);
      }
      const { board, result } = m.info(),
        id = m.world.finalId;
      assert.equal(m.screen, 'final');
      assert.ok(board?.finalDraw && id === board.chosen && !board.offer.includes(last));
      assert.equal(result?.winners.length, 1);
      seen.add(id);
      last = id;
      times.get(id)!.push((m.world.extra() as DontoState).t);
    }
    assert.equal(seen.size, 6);
    console.log(length, players, 'fő, mind a hat döntő kész');
  }
for (const [id, t] of times) console.log(id, t.length, 'meccs', t.reduce((s, n) => s + n, 0) / t.length, 'mp');
