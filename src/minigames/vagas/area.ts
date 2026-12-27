import { crosses, line, type Polygon } from './shape.ts';
/** Irányított kontúr. Az elkülönülő darabok közti oda-vissza élek kioltják egymást. */
export function area(p: Polygon) {
  return (
    Math.abs(
      p.reduce((a, [x, y], j) => {
        const [u, v] = p[(j + 1) % p.length];
        return a + x * v - y * u;
      }, 0)
    ) / 2
  );
}
export function clip(p: Polygon, v: number[], sign: number) {
  const result: Polygon = [],
    { side } = line(v);
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      u = sign * side(a),
      w = sign * side(b);
    if (u >= 0) result.push(a);
    if ((u >= 0) !== (w >= 0)) {
      const k = u / (u - w);
      result.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
  });
  return result;
}
export function divide(p: Polygon, v: number[]) {
  let parts = [p];
  for (let i = 0; i < v.length; i += 4) {
    parts = parts.flatMap((q) => [clip(q, v.slice(i), 1), clip(q, v.slice(i), -1)]).filter((q) => area(q) > 1e-7);
  }
  return parts;
}
export function measure(p: Polygon, v: number[], thirds: boolean) {
  if (v.length !== (thirds ? 8 : 4) || v.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return null;
  for (let j = 0; j < v.length; j += 4) if (Math.hypot(v[j] - v[j + 2], v[j + 1] - v[j + 3]) < 3) return null;
  if (thirds && crosses(v)) return null;
  const parts = divide(p, v);
  if (parts.length !== (thirds ? 3 : 2)) return null;
  const sizes = parts.map((q) => (100 * area(q)) / area(p));
  const error = Math.max(...sizes.map((s) => Math.abs(s - 100 / sizes.length)));
  const perfect = error <= 0.5 + 1e-9;
  const points = Math.round(100 * (Math.max(0, 10 - error) + (perfect ? 3 : 0))) / 100;
  return { sizes, error, perfect, points };
}
