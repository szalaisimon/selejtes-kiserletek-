export const PLACE_POINTS = [10, 7, 5, 3, 2, 1];
export const HELP_GAP = 15;
export const LEAD_GAP = 10;

/** Helyezések 1-től. Holtversenyben azonos a hely, és a következő kimarad (1, 1, 3). */
export function placings(results: readonly number[]): number[] {
  return results.map((r) => 1 + results.filter((o) => o > r).length);
}
export function placePoints(results: readonly number[], finale = false): number[] {
  return placings(results).map((p) => (PLACE_POINTS[p - 1] ?? 0) * (finale ? 2 : 1));
}

export type Adjustment = 'help' | 'handicap' | null;
/**
 * Segítség a nagyon lemaradónak, kis nehezítés az elszakadónak. A pontokhoz nem nyúl.
 * `played`: a lejátszott minijátékok száma, a második előtt nincs beavatkozás.
 */
export function adjustments(totals: readonly number[], played: number): Adjustment[] {
  if (played < 2 || totals.length < 2) return totals.map(() => null);
  const [first, second] = [...totals].sort((a, b) => b - a);
  return totals.map((t) => (t === first && first - second >= LEAD_GAP ? 'handicap' : first - t >= HELP_GAP ? 'help' : null));
}

/** A megadott mezőny legjobb pontszámú játékosai. */
export function winners(totals: readonly number[], eligible: readonly boolean[]): number[] {
  const best = Math.max(...totals.filter((_, i) => eligible[i]));
  return totals.flatMap((t, i) => (eligible[i] && t === best ? [i] : []));
}
