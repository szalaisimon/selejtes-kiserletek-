/** A háromszögjel egyirányú futási ideje ms-ban. */
export const sweep = (r: number) => 940 - 54 * r;
export const band = (r: number) => 0.22 - 0.013 * r;
export const needle = (r: number, ms: number) => Math.abs(1 - ((ms / sweep(r)) % 2));
export function blocks(r: number, ms: number) {
  const d = Math.abs(needle(r, ms) - 0.5);
  return d <= band(r) / 3 ? 2 : d <= band(r) ? 1 : 0;
}
