import {
  BufferAttribute, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Etel, Felho } from '../../shared/etelek.ts';

/** A 2.0 új ételei és felhői. Betöltéskor számoljuk ki őket, darabonként egyetlen, csúcsonként színezett hálóvá, ugyanolyan méretben, mint a sütött modellek. */

const szinez = (g: BufferGeometry, szin: string): BufferGeometry => {
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count, c = new Color(szin), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new BufferAttribute(a, 3));
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
};
const egybe = (list: BufferGeometry[]) => mergeGeometries(list)!;
const golyo = (szin: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, fordul = 0) => szinez(new SphereGeometry(1, 22, 16).scale(rx, ry, rz).rotateY(fordul).translate(x, y, z), szin);
const rud = (szin: string, r: number, h: number) => szinez(new CapsuleGeometry(r, h, 8, 20).rotateZ(Math.PI / 2), szin);
const lap = (pontok: readonly (readonly [number, number])[], vastag: number, le: number, sima = false) => {
  const s = new Shape();
  if (sima) s.setFromPoints(new CatmullRomCurve3(pontok.map(([x, y]) => new Vector3(x, y, 0)), true).getPoints(60).map((p) => new Vector2(p.x, p.y)));
  else s.setFromPoints(pontok.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(s, { depth: vastag, bevelEnabled: true, bevelSize: le, bevelThickness: le, bevelSegments: 4, curveSegments: 24 });
};
/** A végéhez közeledve elvékonyodó, hajlított cső. */
const agyar = (szin: string, pontok: readonly (readonly [number, number, number])[], r: number) => {
  const ut = new CatmullRomCurve3(pontok.map((p) => new Vector3(...p))), N = 30, K = 14, g = new TubeGeometry(ut, N, 1, K), pos = g.getAttribute('position'), v = new Vector3();
  for (let i = 0; i <= N; i++) {
    const kozep = ut.getPointAt(i / N), u = i / N, m = r * Math.min(1, 0.55 + u * 5) * Math.sqrt(Math.max(0.0004, 1 - u ** 2.2));
    for (let k = 0; k <= K; k++) { const n = i * (K + 1) + k; v.fromBufferAttribute(pos, n).sub(kozep).multiplyScalar(m).add(kozep); pos.setXYZ(n, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return szinez(g, szin);
};

export type UjEtel = Exclude<Etel, 'pizza' | 'hus' | 'leves' | 'krumpli' | 'hal'>;
export const UJ_ETELEK: Record<UjEtel, () => BufferGeometry> = {
  bab: () => egybe([
    szinez(new LatheGeometry([[0.01, 0], [0.55, 0], [0.62, 0.06], [0.98, 0.42], [1.08, 0.66], [1.04, 0.7], [0.96, 0.64], [0.9, 0.5]].map(([x, y]) => new Vector2(x, y)), 40), '#7fb9dc'),
    golyo('#8f452b', 0, 0.52, 0, 0.94, 0.12),
    ...Array.from({ length: 15 }, (_, i) => { const a = i * 2.4, r = 0.2 * Math.sqrt(i) * 0.98; return golyo(['#d4744a', '#b8502f', '#e59a6a'][i % 3], Math.cos(a) * r, 0.66 + 0.03 * (i % 2), Math.sin(a) * r, 0.2, 0.11, 0.125, i * 1.9); }),
  ]),
  sajt: () => {
    // A hegye balra néz, a vágott oldala a kamera felé.
    const ek = lap([[-0.98, 0.18], [0.72, 0.62], [0.9, 0.2], [0.9, -0.36], [0.74, -0.66]], 0.62, 0.05).rotateX(-Math.PI / 2).scale(1, 1, -1);
    // A tükrözés megfordítja a lapokat, ezért a bejárást is megfordítjuk.
    const p = ek.getAttribute('position'), v = new Vector3(), w = new Vector3();
    for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i + 1); w.fromBufferAttribute(p, i + 2); p.setXYZ(i + 1, w.x, w.y, w.z); p.setXYZ(i + 2, v.x, v.y, v.z); }
    ek.computeVertexNormals();
    const lyuk = (u: number, y: number, r: number) => golyo('#c98a1e', -0.98 + 1.7 * u, y, 0.225 + 0.44 * u, r, r, 0.03, -0.25);
    return egybe([szinez(ek.translate(0, 0.05, 0), '#ffce45'), lyuk(0.34, 0.3, 0.1), lyuk(0.58, 0.44, 0.13), lyuk(0.66, 0.17, 0.08), lyuk(0.86, 0.28, 0.14), golyo('#c98a1e', 0.35, 0.72, 0.05, 0.17, 0.02, 0.12), golyo('#c98a1e', 0.62, 0.72, -0.28, 0.1, 0.02, 0.08), golyo('#7fb74c', -0.12, 0.72, 0.02, 0.09, 0.03, 0.06)]);
  },
  tojas: () => egybe([
    szinez(lap([[-0.95, 0.1], [-0.6, 0.62], [-0.05, 0.74], [0.42, 0.62], [0.98, 0.42], [0.86, -0.12], [0.94, -0.5], [0.4, -0.66], [0, -0.86], [-0.5, -0.62], [-0.9, -0.48]], 0.06, 0.07, true).rotateX(-Math.PI / 2).translate(0, 0.07, 0), '#fdfdf6'),
    golyo('#ffae1f', 0.02, 0.2, 0.02, 0.42, 0.3), golyo('#fff3c4', -0.13, 0.44, 0.16, 0.09, 0.03, 0.06, 0.6),
    golyo('#e8d6b4', 0.72, 0.17, 0.3, 0.12, 0.03, 0.09), golyo('#e8d6b4', -0.6, 0.17, -0.34, 0.1, 0.03, 0.12),
  ]),
  kaposzta: () => {
    // Feszes, világos fej, körülötte két sor kihajló, húsos levél, mindegyiken halvány ér.
    const level = (i: number, szin: string, r: number, dol: number, m: number) => {
      const g = egybe([golyo(szin, 0, 0, 0, 0.5, 0.56, 0.09), szinez(new CapsuleGeometry(0.035, 0.78, 4, 8).translate(0, -0.04, 0.085), '#eaf8cf'),
        ...[-1, 1].flatMap((o) => [0.16, -0.12].map((y) => szinez(new CapsuleGeometry(0.02, 0.3, 4, 8).rotateZ(-o * 0.95).translate(o * 0.15, y, 0.08), '#dff2bd')))]), p = g.getAttribute('position');
      // Kanál alak: a széle előre, a teteje kifelé hajlik.
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, p.getZ(k) - 0.55 * x * x + 0.5 * Math.max(0, y) ** 2); }
      g.computeVertexNormals();
      return g.translate(0, 0.5, 0).rotateX(dol).translate(0, 0.02, r).scale(m, m, m).rotateY(i);
    };
    return egybe([golyo('#cdeea6', 0, 0.68, 0, 0.66, 0.62), ...Array.from({ length: 5 }, (_, i) => level(i * 1.2566 + 0.63, '#a4d97f', 0.42, 0.05, 1.05)), ...Array.from({ length: 6 }, (_, i) => level(i * 1.0472, i % 2 ? '#63b04f' : '#7cc463', 0.46, 0.5, 0.98))]);
  },
  virsli: () => egybe([
    rud('#e0a052', 0.27, 1.36).translate(0, 0.28, 0.26), rud('#d6934a', 0.27, 1.36).translate(0, 0.28, -0.26), rud('#d14a35', 0.215, 1.72).translate(0, 0.46, 0),
    szinez(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => new Vector3(-0.84 + 0.14 * i, 0.67 - 0.02 * (i % 2), i % 2 ? 0.1 : -0.1))), 60, 0.042, 8), '#ffd93a'),
  ]),
  fank: () => egybe([
    szinez(new TorusGeometry(0.62, 0.36, 18, 40).rotateX(Math.PI / 2).scale(1, 0.86, 1).translate(0, 0.31, 0), '#d8944e'),
    szinez(csurgat(new TorusGeometry(0.62, 0.375, 18, 48).rotateX(Math.PI / 2)).translate(0, 0.33, 0), '#f77fb4'),
    ...Array.from({ length: 22 }, (_, i) => {
      const a = i * 2.4, b = ((i * 0.37) % 1 - 0.5) * 1.5, r = 0.62 + 0.38 * Math.sin(b);
      return szinez(new CapsuleGeometry(0.028, 0.09, 4, 8).rotateZ(Math.PI / 2).rotateY(i * 1.7).translate(Math.cos(a) * r, 0.35 + 0.33 * Math.cos(b), Math.sin(a) * r), ['#fff3a0', '#7fd4ff', '#ffffff', '#a5f0c0'][i % 4]);
    }),
  ]),
  chili: () => {
    const egy = (szin: string, x: number, z: number, s: number, fordul: number) => egybe([
      agyar(szin, [[-0.62, 0.3, 0], [-0.2, 0.36, 0.06], [0.34, 0.26, 0.02], [0.82, 0.3, -0.22], [1.08, 0.5, -0.42]], 0.27),
      szinez(new ConeGeometry(0.27, 0.2, 14).rotateZ(-Math.PI / 2 + 0.1).translate(-0.62, 0.3, 0), '#4f9e3c'), golyo('#4f9e3c', -0.66, 0.3, 0, 0.12, 0.24, 0.24),
      szinez(new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.68, 0.3, 0), new Vector3(-0.9, 0.36, 0.02), new Vector3(-1, 0.52, 0.06)]), 10, 0.055, 8), '#4f9e3c'),
    ]).scale(s, s, s).rotateY(fordul).translate(x, 0, z);
    return egybe([egy('#e02f28', 0, 0.36, 0.92, 0.12), egy('#f0502f', 0.02, -0.34, 0.86, -0.3), egy('#c9201f', -0.02, 0, 0.84, 2.7).translate(0, 0.36, 0)]);
  },
};
/** A máz a fánk alsó felén csipkésen véget ér. */
function csurgat(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), also = -0.02 - 0.09 * Math.sin(Math.atan2(z, x) * 7) - 0.04 * Math.sin(Math.atan2(z, x) * 4 + 1); if (p.getY(i) < also) p.setXYZ(i, x + (Math.cos(Math.atan2(z, x)) * 0.62 - x) * 0.12, also, z + (Math.sin(Math.atan2(z, x)) * 0.62 - z) * 0.12); }
  g.computeVertexNormals();
  return g;
}

type Gomb = readonly [x: number, y: number, z: number, r: number, lapos?: number];
/** Pamacsokból összetorlódott felhő: felül világos, alul mélyebb, és ahol két pamacs összeér, ott árnyékos. */
function pamacsok(gombok: readonly Gomb[], vil: string, sot: string): BufferGeometry {
  const a = new Color(vil), b = new Color(sot), c = new Color(), v = new Vector3();
  return egybe(gombok.map(([x, y, z, r, lapos = 1], n) => {
    const g = szinez(new SphereGeometry(r, 18, 13).scale(1, lapos, 1).translate(x, y, z), vil), p = g.getAttribute('position'), sz = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let zart = 0;
      gombok.forEach(([gx, gy, gz, gr, gl = 1], m) => { if (m !== n) zart = Math.max(zart, 1 - Math.max(0, Math.hypot(v.x - gx, (v.y - gy) / gl, v.z - gz) / gr - 1) / 0.32); });
      const u = Math.min(1, Math.max(0, 0.5 - 0.36 * v.y - 0.12 * v.z) + 0.45 * Math.min(1, zart) ** 2);
      c.copy(a).lerp(b, u).toArray(sz.array, i * 3);
    }
    return g;
  }));
}
const vil = '#ffe04a';
export type UjFelho = Exclude<Felho, 'gomoly' | 'kocka' | 'csiga' | 'pamacs' | 'buborek'>;
export const UJ_FELHOK: Record<UjFelho, () => BufferGeometry> = {
  sziv: () => pamacsok([
    ...Array.from({ length: 16 }, (_, i): Gomb => { const t = (i / 16) * Math.PI * 2; return [1.2 * Math.sin(t) ** 3, 0.12 + 0.08 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), 0.06 * Math.sin(i * 2.1), 0.29 + 0.03 * (i % 2)]; }),
    [-0.62, 0.46, 0.16, 0.55], [0.62, 0.46, 0.16, 0.55], [0, -0.02, 0.2, 0.58], [-0.34, 0.1, 0.18, 0.5], [0.34, 0.1, 0.18, 0.5], [0, -0.55, 0.12, 0.42],
  ], '#ffd9e2', '#f07f9f'),
  csillag: () => pamacsok([
    [0, 0, 0.1, 0.68], ...Array.from({ length: 5 }, (_, k) => k).flatMap((k) => [[0.66, 0.42], [0.98, 0.3], [1.22, 0.21], [1.4, 0.13]].map(([d, r]): Gomb => [Math.sin(k * 1.2566) * d, Math.cos(k * 1.2566) * d, 0.02 * k, r])),
  ], '#fff6b8', '#e8ad2e'),
  karika: () => pamacsok(Array.from({ length: 13 }, (_, i): Gomb => { const t = (i / 13) * Math.PI * 2; return [Math.cos(t) * 1.02, Math.sin(t) * 1.02, 0.07 * Math.sin(i * 2.3), 0.36 + 0.05 * Math.sin(i * 1.7)]; }), '#d6fbe6', '#5fc295'),
  gomba: () => pamacsok([
    [0, 0.62, 0, 0.78, 0.72], ...Array.from({ length: 9 }, (_, i): Gomb => { const t = (i / 9) * Math.PI * 2; return [Math.cos(t) * 0.92, 0.42, Math.sin(t) * 0.6, 0.42, 0.85]; }), [-0.42, 1, 0.1, 0.42], [0.45, 0.98, 0.1, 0.4], [0, 1.16, 0.05, 0.36],
    [0, -0.08, 0, 0.34], [0.03, -0.46, 0, 0.29], [-0.02, -0.82, 0, 0.32],
    ...Array.from({ length: 7 }, (_, i): Gomb => { const t = (i / 7) * Math.PI * 2; return [Math.cos(t) * 0.62, -1.14, Math.sin(t) * 0.4, 0.28, 0.8]; }),
  ], '#ffdcb8', '#d9692f'),
  vihar: () => egybe([
    pamacsok([[-0.98, 0.42, 0, 0.44], [-0.5, 0.72, 0.05, 0.56], [0.12, 0.86, 0, 0.6], [0.66, 0.6, 0.06, 0.52], [1.1, 0.36, 0, 0.38], [-0.4, 0.3, 0.22, 0.5], [0.3, 0.26, 0.24, 0.52], [-0.05, 0.4, 0.2, 0.55]], '#b3bdd6', '#4d5878'),
    ...([[-0.62, 0.8], [0.42, 1]] as const).map(([x, s]) => szinez(lap([[0.16, 0], [-0.3, -0.62], [-0.02, -0.62], [-0.22, -1.22], [0.36, -0.44], [0.08, -0.44], [0.42, 0]], 0.12, 0.03).scale(s, s, 1).translate(x, -0.08, 0), vil)),
  ]),
  kigyo: () => pamacsok(Array.from({ length: 19 }, (_, i): Gomb => { const u = i / 18; return [-1.42 + 2.84 * u, 0.78 * Math.sin(u * Math.PI * 3), 0.05 * Math.sin(i), 0.2 + 0.19 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12))]; }), '#eef9b4', '#8ab337'),
  tolcser: () => pamacsok([[1.25, 1.22], [1.02, 0.84], [0.78, 0.46], [0.56, 0.1], [0.38, -0.26], [0.26, -0.6], [0.17, -0.92], [0.1, -1.2]].flatMap(([r, y], i): Gomb[] => (i > 4 ? [[0.1 * Math.sin(i * 1.4), y, 0, r + 0.04]]
    : Array.from({ length: 9 }, (_, k): Gomb => { const t = (k / 9) * Math.PI * 2 + i; return [0.1 * Math.sin(i * 1.4) + Math.cos(t) * r * 0.76, y, Math.sin(t) * r * 0.5, 0.17 + r * 0.17, 0.72]; }))), '#eaf3fa', '#6f93b3'),
};
