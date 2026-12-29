import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, SphereGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { put } from '../asztal.ts';

/** A mosoda anyagai: zselés víz, telt hab, tapadó kosz. Mind tömör, fényes tárgy, nem szimuláció. */
const zsele = (color: string, opacity: number) => new MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.05, transparent: opacity < 1, opacity, emissive: new Color(color), emissiveIntensity: 0.22 });
export const VIZ = zsele('#8ddcf5', 0.86), MAG = zsele('#e9fbff', 1), HAB = new MeshStandardMaterial({ color: '#eef9fe', roughness: 0.32, emissive: new Color('#dff4fb'), emissiveIntensity: 0.25 });
export const SAR = new MeshStandardMaterial({ color: '#8d6750', roughness: 0.5 }), TRUTYI = new MeshStandardMaterial({ color: '#8fdc5f', roughness: 0.14, emissive: new Color('#6fc93f'), emissiveIntensity: 0.3 }), PISZOK = new MeshStandardMaterial({ color: '#fffbd9', roughness: 0.4 });

/** Egybeolvadt gömbökből egyetlen háló: olcsó, mégis telt. Soronként: x, y, z, rx, ry, rz. */
function gombok(lista: number[][], w = 16): BufferGeometry {
  return mergeGeometries(lista.map(([x, y, z, rx, ry = rx, rz = rx]) => new SphereGeometry(1, w, 10).scale(rx, ry, rz).translate(x, y, z)))!;
}
export const cseppG = new SphereGeometry(1, 12, 8);
/** Sárpacni, lecsurgó nyúlványokkal. */
export const sarG = gombok([[0, 0.02, 0, 0.4, 0.3, 0.16], [-0.22, 0.02, 0, 0.24, 0.21, 0.13], [0.25, 0.06, 0, 0.23, 0.2, 0.13], [0.04, 0.17, 0, 0.25, 0.17, 0.12], [-0.08, -0.2, 0, 0.15, 0.24, 0.1]]);
/** Trutyi: fényes dudor, három hólyaggal. */
export const trutyiG = gombok([[0, 0, 0, 0.38, 0.36, 0.2], [-0.24, 0.16, 0.05, 0.17], [0.24, 0.2, 0.04, 0.14], [0.17, -0.22, 0.05, 0.17, 0.2, 0.15], [-0.2, -0.24, 0.02, 0.13, 0.22, 0.12]]);
export const habG = gombok([[0, 0, 0, 0.3], [-0.27, -0.04, 0.04, 0.21], [0.27, -0.02, 0.05, 0.23], [0.09, 0.22, 0.02, 0.2], [-0.13, 0.17, 0.09, 0.16], [0.03, -0.2, 0.1, 0.19]], 12);

export function darab(parent: Object3D, g: BufferGeometry, m: MeshStandardMaterial, x = 0, y = 0, z = 0): Mesh {
  const o = put(parent, new Mesh(g, m), x, y, z);
  o.castShadow = m.opacity === 1;
  return o;
}

const GYURU = 18, OLDAL = 9;
/** Tömör vízsugár a csőtől a célig: egy görbe mentén futó, hullámzó vastagságú tömlő, belül világos maggal. */
export function sugar(parent: Object3D) {
  const make = (m: MeshStandardMaterial, r: number) => {
    const g = new BufferGeometry(), at = new BufferAttribute(new Float32Array(GYURU * OLDAL * 3), 3), n = new BufferAttribute(new Float32Array(GYURU * OLDAL * 3), 3), index: number[] = [];
    for (let i = 0; i < GYURU - 1; i++) for (let j = 0; j < OLDAL; j++) { const a = i * OLDAL + j, b = i * OLDAL + ((j + 1) % OLDAL); index.push(a, b, a + OLDAL, b, b + OLDAL, a + OLDAL); }
    g.setAttribute('position', at); g.setAttribute('normal', n); g.setIndex(index);
    const o = put(parent, new Mesh(g, m));
    o.frustumCulled = false;
    return { o, at, n, r };
  };
  const g = [make(MAG, 0.07), make(VIZ, 0.17)];
  /** `ero`: 0 elzárva, 1 teljes. A sugár a csőtől nő ki, elzáráskor a cső felől szakad el. */
  return (tol: readonly number[], ig: readonly number[], ero: number, time: number, zar: boolean) => {
    for (const { o, at, n, r } of g) {
      o.visible = ero > 0.03;
      if (!o.visible) continue;
      const u0 = zar ? 1 - ero : 0, u1 = zar ? 1 : ero;
      for (let i = 0; i < GYURU; i++) {
        const s = i / (GYURU - 1), u = u0 + (u1 - u0) * s, iv = 4 * u * (1 - u);
        const x = tol[0] + (ig[0] - tol[0]) * u, y = tol[1] + (ig[1] - tol[1]) * u + 0.85 * iv, z = tol[2] + (ig[2] - tol[2]) * u + 0.35 * iv;
        const dx = ig[0] - tol[0], dy = ig[1] - tol[1] + 3.4 * (1 - 2 * u), l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        const v = r * (0.72 + 0.5 * u + 0.17 * Math.sin(u * 17 - time * 26)) * Math.min(1, s * 9 + 0.7) * Math.min(1, (1 - s) * 9 + (zar ? 0.5 : 0.75));
        for (let j = 0; j < OLDAL; j++) {
          const a = (j / OLDAL) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = i * OLDAL + j;
          at.setXYZ(k, x + nx * c * v, y + ny * c * v, z + q * v);
          n.setXYZ(k, nx * c, ny * c, q);
        }
      }
      at.needsUpdate = n.needsUpdate = true;
    }
  };
}
export type Rugo = { x: number; v: number };
export const rugo = (): Rugo => ({ x: 0, v: 0 });
/** Csillapodó rugó: a lökés a `v` mezőn át jön, a vége mindig túllendül egy kicsit. */
export function lep(r: Rugo, cel: number, k: number, c: number, dt: number): number {
  const n = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.1) / n;
  for (let i = 0; i < n; i++) { r.v += (k * (cel - r.x) - c * r.v) * h; r.x += r.v * h; }
  return r.x;
}
