import type { BoardStats, Stat } from '../shared/palya.ts';
import type { WorldEvent } from '../shared/protocol.ts';

/** Melyik játék melyik eseménye miben számít. A végeredmény díjai ebből születnek. */
const COUNTS: Record<string, Partial<Record<WorldEvent['type'], Stat>>> = {
  pres: { out: 'flat' }, haz: { out: 'flat' },
  kar: { safe: 'close', out: 'drops' }, lombik: { safe: 'close', boom: 'booms' }, donto: { safe: 'close' },
  korong: { out: 'drops' }, zuhanas: { out: 'drops' }, csontdaru: { boom: 'booms' }, szem: { hit: 'eyes' }, lift: { hit: 'farts', out: 'farts' },
  kabel: { fell: 'acid' }, kapszula: { hit: 'acid' }, csurig: { out: 'foam' },
};
/** Aki okozta: lökés a Dől a házban és az Utolsó talponban, csapda a Trutyicsíkban. */
const CAUSED: Record<string, Stat> = { haz: 'shoves', korong: 'shoves', csik: 'trails' };

export function count(stats: readonly BoardStats[], mode: string, events: readonly WorldEvent[]): void {
  for (const e of events) {
    const stat = COUNTS[mode]?.[e.type], caused = CAUSED[mode];
    if (stat && stats[e.slot]) stats[e.slot][stat]++;
    if (caused && e.type === 'hit' && e.by !== undefined && e.by !== e.slot && stats[e.by]) stats[e.by][caused]++;
  }
}
