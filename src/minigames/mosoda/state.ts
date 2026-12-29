export const vehicles = ['MENTŐ', 'TŰZOLTÓ', 'FŐORVOS'];
/** A harmadik koordináta a becsapódás ideje. A még le nem esett foltok sehol sem törölhetők. */
export const stains = [
  [19, 56, 0],
  [34, 56, 0],
  [49, 59, 0],
  [64, 56, 0],
  [81, 56, 0],
  [30, 39, 0],
  [45, 35, 0],
  [63, 36, 0],
  [23, 68, 0],
  [75, 68, 0],
  [40, 69, 0],
  [59, 68, 0],
  [49, 48, 8000],
  [13, 43, 2600],
  [36, 47, 2600],
  [69, 46, 2600],
  [88, 65, 2600],
  [53, 37, 5200],
  [10, 63, 5200],
  [57, 49, 5200],
  [31, 68, 5200],
  [25, 48, 8000],
  [83, 46, 8000],
  [50, 70, 9200],
  [70, 60, 9200],
];
/** Sárbirkózás: ennyivel koszosabb menetnek számít. */
export const SAR = 3;
export const initial = (round: number): number[] =>
  stains.map((_, j) => (j === 12 ? 1 : (j * 7 + round * 5) % 12 < 6 + round ? 3 : 1));
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const totals = Array.from({ length: vehicles.length + SAR }, (_, r) => sum(initial(r)));
export const percent = (v: number[], round: number) => Math.round(100 * (1 - sum(v) / totals[round]));
export const wave = (ms: number) =>
  ms >= 8000 && ms < 8750
    ? 'LÉGIPOSTA!'
    : ms >= 9200 && ms < 10000
      ? 'MÉG KETTŐ!'
      : [2600, 5200].some((at) => ms >= at && ms < at + 660)
        ? 'SÁRESŐ!'
        : '';
