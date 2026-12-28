import { basePlan, FIELDS, GATES, FIRST, forward, GOAL, type Length, type Organ, type Plan } from '../shared/palya.ts';
import { SHORT_ROUNDS } from './palya.ts';
import type { Rng } from './rng.ts';

/** A szobák a törzs közös élei közé illeszkednek, a két kar útválasztása megmarad. */
export function course(rng: Rng, length: Length): Plan {
  const short = length === 'rovid',
    long = length === 'hosszu';
  const p = basePlan(short ? 15 : long ? 0 : 1, short ? SHORT_ROUNDS : long ? 16 : 12);
  p.tooth = FIRST.fej;
  let id = GOAL + 1;
  function insert(organ: Organ, entry: number, n: number) {
    const steps = Array.from({ length: n }, () => id++);
    const exit = organ === 'agy' ? GOAL : entry + 1;
    if (organ === 'agy') steps.push(GOAL - 1);
    p.rooms.push({ organ, entry, steps, exit });
    let last = entry;
    for (const step of [...steps, exit]) {
      p.next[last] = step;
      p.prev[step] = last;
      last = step;
    }
  }
  const belly = long || (!short && rng.chance(0.5));
  if (belly) insert('gyomor', 12, long ? 7 : 3);
  if (long || (!short && !belly)) insert('szaj', FIRST.fej, long ? 7 : 3);
  insert('agy', GOAL - 2, short ? 2 : long ? 5 : 3);
  for (let i = 0; i < id; i++) {
    let n = 0;
    for (let at = i; at !== GOAL; at = forward(p, at, [false, false])!) n++;
    p.left[i] = n;
  }
  const mouth = p.rooms.find((r) => r.organ === 'szaj');
  const sites = [...Array.from({ length: 10 }, (_, i) => i + 10), FIRST.mell, FIRST.mell + 3, FIRST.fej + 1].filter(
    (id) => id >= p.start + 3 && id !== 12 && !FIELDS[id]?.part && !GATES.includes(id),
  );
  p.sneeze = rng.pick(mouth ? [...mouth.steps.slice(0, 2), ...sites.slice(-2)] : sites);
  p.surgery = rng.pick(sites.filter((id) => id !== p.sneeze));
  return p;
}
