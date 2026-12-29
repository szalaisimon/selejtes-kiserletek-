import { BufferAttribute, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Euler, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIEGESZITOK, type Kiegeszito, type Viselt } from '../shared/kiegeszitok.ts';
import { perem } from './elet.ts';

type V = readonly [number, number, number];
/** Csúcsszínes darabok, a végén egyetlen háló: darabonként egy rajzolási hívás. */
class Darabok {
  private readonly parts: BufferGeometry[] = [];
  add(source: BufferGeometry, color: string, at: V = [0, 0, 0], scale: number | V = 1, turn: V = [0, 0, 0]): this {
    const g = source.index ? source.toNonIndexed() : source.clone(), s = typeof scale === 'number' ? [scale, scale, scale] as const : scale, c = new Color(color), n = g.getAttribute('position').count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...s)));
    this.parts.push(g);
    return this;
  }
  done(): BufferGeometry { return mergeGeometries(this.parts)!; }
}

const INK = '#141a26', GOLD = '#ffc62e', PINK = '#ff4f98', CREAM = '#fff6e0', RED = '#e8364f', WINE = '#a81f38';
const BALL = new SphereGeometry(1, 14, 10);
/** Vastag vonal gömbölyű végekkel. */
function cord(d: Darabok, points: readonly V[], r: number, color: string, closed = false): void {
  const p = points.map((q) => new Vector3(...q));
  d.add(new TubeGeometry(new CatmullRomCurve3(p, closed, 'centripetal'), closed ? 24 : 6 * (p.length - 1), r, 8, closed), color);
  if (!closed) for (const e of [points[0], points[points.length - 1]]) d.add(BALL, color, e, r);
}

/** Egy szemlencse kerete: a szem közepe és a keret sugara a figura álló helyzetében. */
interface Lencse { at: V; r: number }
/** A számjegyek 1 magas, 0,62 széles rácson. */
const DIGITS: Record<string, { points: readonly (readonly [number, number])[]; closed?: boolean }> = {
  2: { points: [[0.03, 0.76], [0.12, 0.95], [0.34, 1], [0.55, 0.88], [0.55, 0.66], [0.36, 0.42], [0.05, 0.04], [0.05, 0.0], [0.1, 0], [0.6, 0]] },
  0: { points: [[0.31, 1], [0.55, 0.82], [0.58, 0.5], [0.55, 0.18], [0.31, 0], [0.07, 0.18], [0.04, 0.5], [0.07, 0.82]], closed: true },
  7: { points: [[0.02, 1], [0.54, 1], [0.58, 1], [0.57, 0.95], [0.24, 0]] },
};
/** `num`: a felirat közepe, magassága és dőlése. `temples`: hol ér a két szár a fejhez. */
interface Szemuveg { lenses: [Lencse, Lencse]; num: { at: V; h: number; tilt: number }; temples: [V, V] }
function glasses({ lenses, num, temples }: Szemuveg): BufferGeometry {
  const d = new Darabok(), [a, b] = lenses;
  for (const { at, r } of lenses) d.add(new TorusGeometry(r, 0.042, 10, 36), INK, at);
  const edge = ({ at, r }: Lencse, toward: V): V => { const x = toward[0] - at[0], y = toward[1] - at[1], k = r / Math.hypot(x, y); return [at[0] + x * k, at[1] + y * k, at[2]]; };
  const p = edge(a, b.at), q = edge(b, a.at);
  if (q[0] - p[0] > 0.04) cord(d, [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.03, (p[2] + q[2]) / 2 + 0.03], q], 0.04, INK);
  lenses.forEach((l, i) => { const t = temples[i], s = edge(l, [t[0] * 3, l.at[1] + 0.05, 0]); cord(d, [s, [t[0], (s[1] + t[1]) / 2 + 0.03, s[2] - 0.12], t], 0.034, INK); });
  // A 2027 a keret tetején áll: sötét kontúr, előtte arany szám, így világos és sötét háttér előtt is olvasható.
  const { h, tilt } = num, cos = Math.cos(tilt), sin = Math.sin(tilt), wide = 4 * 0.62 + 3 * 0.24;
  const put = (x: number, y: number, z: number): V => { const u = (x - wide / 2) * h, v = (y - 0.5) * h; return [num.at[0] + u * cos - v * sin, num.at[1] + u * sin + v * cos, num.at[2] + z]; };
  [...'2027'].forEach((c, n) => {
    const { points, closed } = DIGITS[c];
    cord(d, points.map(([x, y]) => put(x + n * 0.86, y, -0.02)), 0.15 * h, INK, closed);
    cord(d, points.map(([x, y]) => put(x + n * 0.86, y, 0.05 + 0.03 * h)), 0.092 * h, GOLD, closed);
  });
  // Alatta végigfutó pánt, és egy-egy pöcök a két keretig, hogy ne lebegjen.
  cord(d, [put(-0.1, -0.2, -0.02), put(wide + 0.1, -0.2, -0.02)], 0.05, INK);
  for (const l of lenses) {
    const x = ((l.at[0] - num.at[0]) / cos) / h + wide / 2, foot = put(x, -0.2, -0.02);
    cord(d, [edge(l, foot), foot], 0.045, INK);
  }
  return d.done();
}
/** Az origó a karima közepe, y fölfelé. */
function partyHat(): BufferGeometry {
  const d = new Darabok(), rings = 6;
  for (let i = 0; i < rings; i++) { const r = (k: number) => 0.34 * (1 - k / rings) + 0.012, g = new CylinderGeometry(r(i + 1), r(i), 0.82 / rings, 28, 1, true); d.add(g, i % 2 ? GOLD : PINK, [0, (i + 0.5) * 0.82 / rings, 0]); }
  d.add(new ConeGeometry(0.33, 0.02, 28), PINK, [0, 0.01, 0]);
  d.add(new TorusGeometry(0.35, 0.035, 8, 32), CREAM, [0, 0.01, 0], 1, [Math.PI / 2, 0, 0]);
  for (const [x, y, z] of [[0, 0, 0], [0.07, 0.03, 0.03], [-0.07, 0.02, 0.03], [0, 0.06, -0.05], [0.02, 0.01, 0.08], [-0.03, 0.08, 0.03]] as const) d.add(BALL, CREAM, [x, 0.83 + y, z], 0.075);
  return d.done();
}
function topHat(): BufferGeometry {
  const p = (...v: [number, number][]) => v.map(([x, y]) => new Vector2(x, y));
  return new Darabok()
    .add(new LatheGeometry(p([0.001, -0.02], [0.52, 0.0], [0.6, 0.05], [0.61, 0.08], [0.58, 0.085], [0.5, 0.05], [0.39, 0.05], [0.37, 0.3], [0.41, 0.66], [0.4, 0.7], [0.001, 0.7]), 40), INK)
    .add(new CylinderGeometry(0.385, 0.4, 0.15, 40, 1, true), GOLD, [0, 0.13, 0])
    .done();
}
/** Az origó a csomó közepe, z előre. */
function bowTie(color = RED, fold = WINE, knot = GOLD): BufferGeometry {
  const d = new Darabok();
  for (const k of [-1, 1]) {
    d.add(new CylinderGeometry(0.17, 0.06, 0.3, 4, 1).rotateY(Math.PI / 4), color, [k * 0.19, 0, 0], [1, 1, 0.5], [0, 0, -k * Math.PI / 2]);
    d.add(BALL, color, [k * 0.31, 0.055, 0], [0.055, 0.085, 0.07]).add(BALL, color, [k * 0.31, -0.055, 0], [0.055, 0.085, 0.07]);
    d.add(BALL, fold, [k * 0.15, 0, 0.055], [0.09, 0.022, 0.02]);
  }
  return d.add(BALL, knot, [0, 0, 0.02], [0.075, 0.095, 0.085]).done();
}

/** Hol ül a figurán, álló helyzetben, a modell saját méretében. */
interface Hely { at: V; turn?: V; size?: number | V; /** Ha nem a fej, illetve a test csontja viszi. */ bone?: string }
const SZEMUVEG: Record<number, Szemuveg> = {
  0: { lenses: [{ at: [-0.27, 1.45, 0.76], r: 0.22 }, { at: [0.27, 1.54, 0.84], r: 0.3 }], num: { at: [0.01, 2.09, 0.8], h: 0.36, tilt: 0.06 }, temples: [[-0.62, 1.5, 0.1], [0.62, 1.5, 0.1]] },
  3: { lenses: [{ at: [-0.28, 1.42, 0.66], r: 0.21 }, { at: [0.24, 1.7, 0.7], r: 0.31 }], num: { at: [-0.1, 2.12, 0.66], h: 0.34, tilt: 0.24 }, temples: [[-0.46, 1.45, 0.16], [0.4, 1.68, 0.16]] },
  4: { lenses: [{ at: [-0.34, 1.31, 0.62], r: 0.17 }, { at: [0.12, 1.58, 0.74], r: 0.33 }], num: { at: [-0.1, 2.06, 0.66], h: 0.32, tilt: 0.24 }, temples: [[-0.46, 1.33, 0.14], [0.44, 1.55, 0.14]] },
  5: { lenses: [{ at: [-0.33, 1.61, 0.7], r: 0.24 }, { at: [0.28, 1.61, 0.72], r: 0.3 }], num: { at: [0, 2.12, 0.64], h: 0.35, tilt: 0 }, temples: [[-0.6, 1.6, 0.1], [0.6, 1.6, 0.1]] },
};
const HELYEK: Partial<Record<Kiegeszito, Record<number, Hely>>> = {
  sapka: { 2: { at: [-0.36, 1.36, 0.06], turn: [0, 0, 0.12], size: 0.62 }, 3: { at: [0.0, 2.0, 0.05], turn: [0.05, 0, 0.1], size: 1 }, 5: { at: [0.2, 1.77, 0.1], turn: [0.05, 0, -0.06], size: 0.82 } },
  cilinder: { 1: { at: [0, 2.2, -0.12], turn: [0.2, 0, -0.08], size: 0.86, bone: 'mantle' }, 4: { at: [-0.2, 1.72, 0.02], turn: [0.05, 0, 0.42], size: 0.56 } },
  csokor: { 0: { at: [0, 0.86, 0.5] }, 1: { at: [0, 0.85, 0.48] }, 2: { at: [0, 0.57, 0.68], size: 1.1 } },
};

/** Ráadja a figurára mindkét darabját, rejtve. Betöltéskor készül minden, játék közben csak a láthatóság vált. Visszatér: melyik látsszon. */
export function oltoztet(model: Object3D, slot: number): (which: Viselt | null) => void {
  model.updateMatrixWorld(true);
  const inverse = new Matrix4(), root = model.matrixWorld.clone();
  const meshes = KIEGESZITOK[slot].map((id) => {
    const place = HELYEK[id]?.[slot], name = place?.bone ?? (id === 'csokor' ? 'body' : 'head'), bone = model.getObjectByName(name);
    if (!bone) throw new Error(`alany-${slot}.glb: hiányzik a(z) ${name} csont`);
    const geometry = id === 'szemuveg' ? glasses(SZEMUVEG[slot]) : id === 'sapka' ? partyHat() : id === 'cilinder' ? topHat() : slot === 0 ? bowTie(GOLD, '#c98a12', INK) : bowTie(); // Agyason a piros beleolvadna a testébe.
    if (place) { const { at, turn = [0, 0, 0], size = 1 } = place, s = typeof size === 'number' ? [size, size, size] as const : size; geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...s))); }
    // A helyek a modell terében vannak, a háló a csontéban.
    geometry.applyMatrix4(inverse.copy(bone.matrixWorld).invert().multiply(root));
    const material = new MeshStandardMaterial({ name: 'kiegeszito', vertexColors: true, roughness: 0.42, metalness: 0 }), mesh = new Mesh(geometry, material);
    perem(material);
    mesh.name = `kieg-${id}`;
    mesh.visible = false;
    bone.add(mesh);
    return mesh;
  });
  return (which) => meshes.forEach((m, i) => { m.visible = i === which; });
}
