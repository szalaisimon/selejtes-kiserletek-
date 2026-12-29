import { course } from '../game/terv.ts';
import { Board } from '../game/palya.ts';
import { Rng } from '../game/rng.ts';
import { MODES } from '../shared/modes.ts';
import type { Viselt } from '../shared/kiegeszitok.ts';
import { DEFAULT_OPTIONS, type MatchInfo } from '../shared/protocol.ts';

/**
 * Fejlesztéshez, szerver nélkül: `/kijelzo?palya=ut&fo=6` megáll az első ilyen szakasznál, `palya=mind` folyamatosan játszik csupa géppel.
 * `palya=gyomor`, `szaj` vagy `agy`: valaki épp ott lép. `palya=esemeny&szoba=agy`: a szoba saját eseménye.
 * `mag`: másik meccs, `kor`: legalább ennyi kör után, `mp`: ennyivel az eleje után álljon meg, `ebredes`: a döntő felvezetése, `final` és `donto`: a végeredmény és a döntő előtti képernyő.
 */
export function rehearse(query: URLSearchParams, show: (m: MatchInfo, left: number) => void): void {
  const want = query.get('palya')!, n = Number(query.get('fo') ?? 6), from = Number(query.get('kor') ?? 0), more = Number(query.get('mp') ?? 0.6);
  let seed = Number(query.get('mag') ?? 3);
  const playing = Array.from({ length: 6 }, (_, i) => i < n), nobody = () => false, base = { mode: MODES[0].id, rounds: -1, ready: Array(6).fill(false), vip: null, kieg: [0, 1, 0, 1, 0, 1] as Viselt[], result: null, mutans: false, finale: false, options: DEFAULT_OPTIONS };
  const create=(rng:Rng)=>{
    const plan=course(rng,'hosszu');
    return new Board(rng,plan.rounds,plan.start,plan);
  };
  let rng = new Rng(seed), board = create(rng);
  const open = () => {
    if (board.over) { rng = new Rng(++seed); board = create(rng); }
    const order = rng.shuffle(playing.flatMap((p, i) => (p ? [i] : [])));
    board.open(playing.map((p, i) => (p ? order.indexOf(i) + 1 : null)), playing, nobody, rng.shuffle(MODES.map((m) => m.id)).slice(0, 3));
  };
  const snap = (): MatchInfo => structuredClone({ ...base, screen: 'board' as const, round: board.round, board: board.state() });
  const step = (dt: number) => { board.step(dt, nobody); if (board.done) open(); };
  if (want === 'szabaly') board.explain(playing); else open();
  if (want === 'mind') {
    let before = performance.now();
    setInterval(() => {
      const now = performance.now();
      step(Math.min(0.1, (now - before) / 1000)); before = now;
      show(snap(), board.left);
    }, 33);
    return;
  }
  const goal = want === 'final' || want === 'donto' || want === 'ebredes' ? 'agy' : want;
  const there = () => { const s = board.state(); return s.round>=from&&((s.phase===goal&&(!query.has('szoba')||s.event?.organ===query.get('szoba')))||s.turn!==null&&s.phase==='lepes'&&s.plan.rooms.some(r=>r.organ===want&&r.steps.includes(s.at[s.turn!]))); };
  for (let i = 0; i < 400000 && !there(); i++) step(1 / 30);
  // Hogy a mozgás is látszódjon, a szakasz az elejétől megy, és a kért pillanatban áll meg.
  let t = 0;
  const send = () => {
    const m = snap(), lives = m.board!.start, places = lives.map((l, i) => (playing[i] ? 1 + lives.filter((o, k) => playing[k] && (o > l || (o === l && k < i))).length : null));
    if (want === 'donto') show({ ...m, screen: 'countdown', finale: true, mode: 'donto' }, 3);
    else if (want === 'final') show({ ...m, screen: 'final', finale: true, mode: 'donto', result: { place: places, score: lives, gained: Array(6).fill(0), totals: lives, winners: [places.indexOf(1)], lelet: Array(6).fill('') } }, 0);
    else show(m, board.left);
  };
  send();
  const timer = setInterval(() => { if ((t += 0.033) >= more || want === 'final' || want === 'donto') { clearInterval(timer); document.title = 'kész'; return; } board.step(0.033, nobody); send(); }, 33);
}
