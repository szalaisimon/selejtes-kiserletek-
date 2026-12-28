export const vehicles = ['MENTŐ', 'TŰZOLTÓ', 'FŐORVOS'];
export const stains = [
  [19, 56],
  [34, 56],
  [49, 56],
  [64, 56],
  [81, 56],
  [31, 39],
  [47, 39],
  [63, 39],
  [23, 68],
  [75, 68],
  [40, 67],
  [59, 67],
  [49, 48],
];
export const initial = (round: number): number[] => stains.map((_, j) => (j === 12 ? 1 : (j + round) % 3 ? 1 : 3));
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
export const percent = (v: number[], ms: number) =>
  Math.round(100 * (1 - (sum(v) - (ms < 8000 ? 1 : 0)) / (ms < 8000 ? 20 : 21)));
