import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ETELEK, type Etel } from '../../shared/etelek.ts';
import { blue, box, cap, enamel, oval, put, rim, white } from '../asztal.ts';
import { bubble } from '../premium.ts';
import { kontur } from './szorny.ts';

/** Összerakott alak: egyetlen test, így akárhány példány olcsó. A `vastag` a körvonalé. */
function alak(reszek: { g: BufferGeometry; x?: number; y?: number; z?: number; vastag?: number; ferde?: number }[]) {
  const kesz = (kint: boolean) => mergeGeometries(reszek.map(({ g, x = 0, y = 0, z = 0, ferde = 0 }) => {
    const c = (g.index ? g.toNonIndexed() : g.clone()).rotateZ(ferde).rotateY(ferde * 0.8), p = c.getAttribute('position'), n = c.getAttribute('normal');
    // A körvonal ugyanaz az alak, a felület mentén kihízlalva.
    if (kint) for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.075, p.getY(i) + n.getY(i) * 0.075, p.getZ(i) + n.getZ(i) * 0.075);
    c.deleteAttribute('uv');
    return c.translate(x, y, z);
  }))!;
  return { test: kesz(false), szel: kesz(true) };
}
const golyo = (r: number) => new SphereGeometry(r, 18, 13), kocka = (a: number) => new RoundedBoxGeometry(a, a, a, 2, a * 0.13);
const spiral = () => {
  const pont: Vector3[] = [];
  for (let i = 0; i <= 60; i++) { const u = i / 60, a = u * Math.PI * 5.1, r = 0.12 + 1.2 * u; pont.push(new Vector3(Math.cos(a) * r, Math.sin(a) * r, -0.35 * u)); }
  return new TubeGeometry(new CatmullRomCurve3(pont), 130, 0.23, 10);
};
/** Az öt felhő. Mindegyik nagyjából 3 egység széles, és a körvonaláról is felismerhető. */
const FELHO: Record<Etel, () => Parameters<typeof alak>[0]> = {
  pizza: () => [{ g: golyo(1.12) }, ...Array.from({ length: 11 }, (_, i) => { const a = i / 11 * Math.PI * 2; return { g: golyo(0.46), x: Math.cos(a) * 1.05, y: Math.sin(a) * 1.05, z: 0.1 }; })],
  hus: () => [{ g: kocka(1.75), ferde: 0.16 }, { g: kocka(0.95), x: -1.05, y: 0.8, z: 0.3, ferde: -0.25 }, { g: kocka(0.85), x: 1.08, y: 0.82, z: 0.1, ferde: 0.4 }, { g: kocka(0.8), x: 1.05, y: -0.78, z: 0.4, ferde: -0.12 }, { g: kocka(0.9), x: -1.0, y: -0.82, z: 0.2, ferde: 0.3 }],
  leves: () => [{ g: spiral() }, { g: golyo(0.23), x: 1.29, y: 0.2, z: -0.35 }, { g: golyo(0.23), x: 0.12, y: 0 }],
  krumpli: () => [[0, 0.05, 0.36], [-0.8, 0.2, 0.3], [0.78, 0.1, 0.33], [-0.4, 0.8, 0.31], [0.42, 0.78, 0.28], [-0.42, -0.66, 0.33], [0.4, -0.68, 0.3], [-1.42, -0.32, 0.24], [1.42, -0.38, 0.26], [-1.24, 0.86, 0.23], [1.2, 0.82, 0.25], [0.02, 1.42, 0.22], [0, -1.32, 0.24], [-1.1, -1.05, 0.2], [1.06, -1.08, 0.21]].map(([x, y, r]) => ({ g: golyo(r), x, y })),
  hal: () => [[-0.55, 0.35, 0.86], [0.85, 0.72, 0.55], [0.72, -0.62, 0.7], [-0.72, -1.0, 0.42], [-1.4, -0.5, 0.26], [0.05, 1.42, 0.3], [1.55, -0.02, 0.22]].map(([x, y, r]) => ({ g: golyo(r), x, y })),
};
const SZIN: Record<Etel, string> = { pizza: '#fff0c4', hus: '#ffd9c4', leves: '#d5e4ff', krumpli: '#dcf3d2', hal: '#bfe6ff' };

/** Egy-egy fajtából ennyi látszhat egyszerre: hat játékos, a tányérok fölött öt, és egy szabadon szálló. */
const PELDANY = 12;
export function felhok(root: Object3D) {
  const pool = {} as Record<Etel, Group[]>;
  for (const e of ETELEK) {
    const { test, szel } = alak(FELHO[e]()), buborek = e === 'hal';
    const anyag: Material = buborek ? bubble('#4d9cc8') : new MeshStandardMaterial({ color: SZIN[e], roughness: 1, emissive: SZIN[e], emissiveIntensity: 0.12 });
    // A buborék átlátszó, ezért ott a körvonal gyűrű, nem teli árnykép.
    const gyuru = buborek ? mergeGeometries(FELHO.hal().map(({ g, x = 0, y = 0 }) => { const r = (g as SphereGeometry).parameters.radius; return new TorusGeometry(r, 0.055, 6, 32).translate(x, y, 0); }))! : null;
    pool[e] = Array.from({ length: PELDANY }, () => {
      const g = put(root, new Group()), m = new Mesh(test, anyag);
      m.castShadow = !buborek;
      g.add(m, new Mesh(gyuru ?? szel, gyuru ? enamel('#5d7f99') : kontur));
      g.visible = false;
      return g;
    });
  }
  const kint = {} as Record<Etel, number>;
  return {
    /** Képkockánként egyszer: utána a `kell` osztja ki őket. */
    kezd() { for (const e of ETELEK) { kint[e] = 0; for (const g of pool[e]) g.visible = false; } },
    kell(e: Etel, x: number, y: number, z: number, meret: number, time: number): Group | null {
      const g = pool[e][kint[e]++];
      if (!g || meret <= 0.001) return null;
      g.visible = true;
      g.position.set(x, y, z);
      g.scale.setScalar(meret);
      // A spirál pörög, a kockák zötyögnek, a többi ringatózik: a mozgás is segít.
      g.rotation.set(0, e === 'leves' ? 0 : 0.22 * Math.sin(time * 1.6), e === 'leves' ? -time * 2.6 : e === 'hus' ? 0.12 * Math.sign(Math.sin(time * 7)) : 0.1 * Math.sin(time * 2.2));
      return g;
    },
  };
}

/** Az ételek a tányéron, három dimenzióban. Halvány, étvágygerjesztő színek: a telített szín a játékosoké. */
export function etel(parent: Object3D, e: Etel): Group {
  const g = put(parent, new Group());
  if (e === 'pizza') {
    const s = new Shape();
    s.moveTo(0, 0.86); s.quadraticCurveTo(0, 0.95, 0.06, 0.86); s.lineTo(0.8, -0.5); s.quadraticCurveTo(0, -0.86, -0.8, -0.5); s.lineTo(-0.06, 0.86);
    const lap = put(g, new Mesh(new ExtrudeGeometry(s, { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), enamel('#f7d58d')), 0, 0.02, 0);
    lap.rotation.set(Math.PI / 2, 0, 0); lap.position.y = 0.2; lap.castShadow = true;
    const szel = put(g, new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.84, 0.2, -0.5), new Vector3(0, 0.24, -0.76), new Vector3(0.84, 0.2, -0.5)]), 16, 0.15, 8), enamel('#e8b27a')));
    szel.castShadow = true;
    for (const [x, z] of [[-0.3, -0.28], [0.32, -0.22], [0.02, 0.22]]) oval(g, '#ee9c8c', x, 0.21, z, 0.19, 0.05, 0.19);
    for (const [x, z] of [[0.04, -0.4], [-0.14, 0], [0.2, 0.1]]) oval(g, '#b9d99a', x, 0.23, z, 0.08, 0.03, 0.05);
  } else if (e === 'hus') {
    for (const [x, z, r] of [[-0.35, 0, 0.55], [0.25, -0.08, 0.62], [0, 0.2, 0.52], [0.62, 0.12, 0.38]]) oval(g, '#ecb878', x, 0.14, z, r, 0.15, r * 0.76);
    for (let i = 0; i < 22; i++) { const a = i * 2.4, d = 0.16 * Math.sqrt(i); oval(g, i % 2 ? '#dda05c' : '#f6d3a0', Math.cos(a) * d * 1.15 + 0.06, 0.26, Math.sin(a) * d * 0.62 + 0.03, 0.075, 0.05, 0.075); }
    const c = put(g, new Group(), 0.42, 0.42, 0.34); c.rotation.x = -0.6;
    cap(c, '#fff3b8', 0, 0, 0, 0.3, 0.09); rim(c, '#ffe189', 0, 0, 0.02, 0.29, 0.05);
  } else if (e === 'leves') {
    const tal = put(g, new Mesh(new SphereGeometry(0.86, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2.35), new MeshStandardMaterial({ color: white, roughness: 0.3, side: DoubleSide })), 0, 0.72, 0);
    tal.scale.y = 0.8; tal.castShadow = true;
    rim(g, blue, 0, 0.72, 0, 0.86, 0.055).rotation.x = Math.PI / 2;
    put(g, new Mesh(new CylinderGeometry(0.8, 0.8, 0.04, 32), enamel('#f8d98c')), 0, 0.63, 0);
    for (let i = 0; i < 5; i++) { const t = rim(g, '#fffbe4', -0.4 + 0.2 * i, 0.66, 0.16 * Math.sin(i * 2.3), 0.16, 0.035); t.rotation.set(Math.PI / 2, 0, i); }
    for (const [x, z] of [[0.36, 0.34], [-0.36, -0.36], [0.2, -0.4]]) oval(g, '#f4b183', x, 0.67, z, 0.12, 0.05, 0.12);
    for (const [x, z] of [[-0.2, 0.42], [0.5, -0.1]]) oval(g, '#b9d99a', x, 0.67, z, 0.08, 0.03, 0.05);
  } else if (e === 'krumpli') {
    const doboz = put(g, new Mesh(new CylinderGeometry(0.56, 0.4, 0.86, 4, 1, true), new MeshStandardMaterial({ color: '#fbfdfe', roughness: 0.6, side: DoubleSide })), 0, 0.46, 0);
    doboz.rotation.y = Math.PI / 4; doboz.castShadow = true;
    for (const x of [-0.24, 0, 0.24]) { const c = box(g, '#f7c0b4', x, 0.46, 0.345, 0.1, 0.8, 0.02, 0.01); c.rotation.x = 0.13; }
    for (let i = 0; i < 13; i++) { const b = box(g, i % 2 ? '#fbe09a' : '#f6d27c', -0.3 + 0.1 * (i % 7), 0.92 + 0.13 * Math.sin(i * 2.7), i < 7 ? 0.12 : -0.14, 0.12, 0.86, 0.12, 0.03); b.rotation.set(0.1 * Math.sin(i * 1.9), 0, -0.5 * (-0.3 + 0.1 * (i % 7))); }
  } else {
    [[0, 0.14, 0.26, 0.12], [0.04, 0.14, -0.3, -0.1], [0, 0.42, 0, 0.32]].forEach(([x, y, z, a]) => {
      const b = box(g, '#ecb878', x, y, z, 1.5, 0.27, 0.44, 0.1); b.rotation.y = a;
      for (let i = 0; i < 7; i++) oval(b, i % 2 ? '#dda05c' : '#f6d3a0', -0.6 + 0.2 * i, 0.13, 0.1 * Math.sin(i * 2.2), 0.05, 0.03, 0.05);
    });
    const h = put(g, new Group(), 0.1, 0.82, 0.1); oval(h, blue, 0, 0, 0, 0.32, 0.2, 0.12); const f = oval(h, blue, 0.37, 0, 0, 0.1, 0.19, 0.05); f.castShadow = false; oval(h, '#163649', -0.18, 0.05, 0.1, 0.035); // Zászlócska: ebben tényleg hal van.
  }
  return g;
}

/** Ennyivel áll az asztal fölött a tányér. */
export const TALP = 1.05;
/** Tányér fedővel. A fedő külön mozog, alatta mind az öt étel készen vár. */
export function tanyer(root: Object3D) {
  const g = put(root, new Group());
  // Talpas tál, hogy a játékosok feje fölött is látsszon.
  put(g, new Mesh(new CylinderGeometry(0.2, 0.5, TALP, 24), enamel('#e4eff5')), 0, 0.08 - TALP / 2, 0).castShadow = true;
  const lap = put(g, new Mesh(new CylinderGeometry(0.98, 0.72, 0.12, 40), enamel(white)), 0, 0.08, 0);
  lap.castShadow = lap.receiveShadow = true;
  rim(g, blue, 0, 0.14, 0, 0.9, 0.035).rotation.x = Math.PI / 2;
  const fedo = put(g, new Group(), 0, 0.14, 0);
  const bura = put(fedo, new Mesh(new SphereGeometry(0.86, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: '#dbe8ef', roughness: 0.2, metalness: 0.42, side: DoubleSide })));
  bura.castShadow = true;
  rim(fedo, '#c3d6e0', 0, 0.02, 0, 0.88, 0.06).rotation.x = Math.PI / 2;
  oval(fedo, white, 0, 0.96, 0, 0.16);
  const etelek = Object.fromEntries(ETELEK.map((e) => { const f = etel(g, e); f.position.y = 0.12; f.scale.setScalar(0.82); return [e, f]; })) as Record<Etel, Group>;
  return { g, fedo, mutat(e: Etel | null) { for (const x of ETELEK) etelek[x].visible = x === e; } };
}
