import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, CapsuleGeometry, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cap, enamel, oval, put, rim, white } from '../../asztal.ts';
import { smooth } from '../../kozos.ts';
import { oszlop, SZIN } from '../kellek.ts';
import { ARNYAS, BOR, PIZSAMA, PIZSAMA2, resz, VARRAT } from './kez3d.ts';
import { FEL_X, FEL_Z, HASAD, NEZO, type KezState } from './state.ts';

/** Halvány korall és kék csíkok, krémszín alapon. */
const KREM = '#f6efe6', KORALL = '#efb9aa', KEK = '#abcbe2', FAL = '#efe3d3', PADLO = '#cbd8de', FA = '#e3c9a6', KERET = '#dfe9ee';
/** A takaró rácsa: elöl még három sor lelóg a matracról. */
const NX = 64, NZ = 26, LOG = 3;

/** A takaró csíkos, steppelt mintája. Vízszintesen egy ismétlés négy egység. */
function csikos(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 512; c.height = 256;
  g.fillStyle = KREM; g.fillRect(0, 0, 512, 256);
  for (const [x, w, s] of [[24, 104, KORALL], [152, 26, KORALL], [280, 104, KEK], [408, 26, KEK]] as const) { g.fillStyle = s; g.fillRect(x, 0, w, 256); }
  g.strokeStyle = 'rgba(120,120,140,0.28)'; g.lineWidth = 4; g.setLineDash([18, 14]);
  for (const x of [8, 264]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  g.beginPath(); g.moveTo(0, 6); g.lineTo(512, 6); g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4;
  return t;
}

export interface Utes { x: number; z: number; t: number; ero: number }

/** Az ágy: hullámzó takaró három darabban (a két szárny lecsuklik), matrac, zománcos keret, lábtámla. */
export function agy(root: Object3D) {
  const sorok = NZ + 1 + LOG, db = (NX + 1) * sorok, pos = new Float32Array(db * 3), uv = new Float32Array(db * 2), alap = new Float32Array(db * 2);
  for (let j = 0; j < sorok; j++) for (let i = 0; i <= NX; i++) {
    const n = j * (NX + 1) + i, x = -FEL_X - 0.05 + i / NX * (FEL_X * 2 + 0.1), z = j <= NZ ? -FEL_Z - 0.1 + j / NZ * (FEL_Z * 2 + 0.2) : FEL_Z + 0.1 + 0.05 * (j - NZ);
    alap[n * 2] = x; alap[n * 2 + 1] = z;
    pos[n * 3] = x; pos[n * 3 + 2] = z;
    uv[n * 2] = x / 4 + 0.5; uv[n * 2 + 1] = (z + (j > NZ ? (j - NZ) * 0.45 : 0)) / 3;
  }
  const g = new BufferGeometry(), pa = new BufferAttribute(pos, 3), index: number[] = [], reszek: number[][] = [[], [], []];
  for (let j = 0; j < sorok - 1; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, t = [a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2], x = alap[a * 2] + FEL_X / NX;
    index.push(...t); reszek[x < -HASAD ? 0 : x > HASAD ? 2 : 1].push(...t);
  }
  g.setAttribute('position', pa); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const anyag = new MeshStandardMaterial({ map: csikos(), roughness: 0.62, metalness: 0 });
  /** Három darab: a bal szárny, a közepe, a jobb szárny. A szárnyak a közép szélénél csuklanak. */
  const darab = [0, 1, 2].map((n) => {
    const csuklo = put(root, new Group(), (n - 1) * HASAD, -0.3, 0), belso = put(csuklo, new Group(), -(n - 1) * HASAD, 0.3, 0), r = new BufferGeometry();
    r.setAttribute('position', pa); r.setAttribute('normal', g.getAttribute('normal')); r.setAttribute('uv', g.getAttribute('uv')); r.setIndex(reszek[n]);
    const m = new Mesh(r, anyag); m.receiveShadow = m.castShadow = true; m.frustumCulled = false; belso.add(m);
    const [x0, x1] = n === 1 ? [-HASAD, HASAD] : n ? [HASAD, FEL_X] : [-FEL_X, -HASAD], x = (x0 + x1) / 2, w = x1 - x0;
    box(belso, '#f3f6f7', x, -1.2, 0, w - 0.04, 0.9, FEL_Z * 2 - 0.1, 0.22);
    box(belso, KERET, x, -1.62, 0, w - 0.02, 0.4, FEL_Z * 2 + 0.5, 0.12);
    // Visszahajtott lepedő a takaró felső szélén.
    const haj = put(belso, new Mesh(new RoundedBoxGeometry(w + 0.02, 0.62, 1.25, 5, 0.3), enamel('#f7f8fb')), x, 0.02, -FEL_Z - 0.42); haj.castShadow = haj.receiveShadow = true;
    if (n !== 1) {
      // Az oldalkorlát a szárnnyal együtt mozog.
      const o = n ? 1 : -1, kx = o * (FEL_X + 0.42);
      for (const y of [0.75, 0.05]) { const c = cap(belso, white, kx, y, 0, 0.16, FEL_Z * 2 - 0.6); c.rotation.x = Math.PI / 2; }
      for (let i = 0; i < 6; i++) oszlop(belso, i % 5 ? KERET : white, kx, -0.35, (i - 2.5) * 1.62, i % 5 ? 0.09 : 0.18, 2.3);
      for (const z of [-1, 1]) oval(belso, KORALL, kx, 0.95, z * 4.05, 0.26);
    }
    return { csuklo, belso, szog: 0, v: 0, le: 0 };
  });
  // Lábtámla elöl: rajta a kiírás. Fejtámla hátul.
  box(root, white, 0, -1.35, FEL_Z + 0.95, 14.6, 1.75, 0.5, 0.24);
  for (const o of [-1, 1]) { oszlop(root, KERET, o * 7.6, -1.6, FEL_Z + 0.95, 0.32, 3.2); oval(root, KORALL, o * 7.6, 0.1, FEL_Z + 0.95, 0.42); }
  // A Páciens felőli matrac: ez sosem mozdul.
  box(root, '#e9eff3', 0, -0.95, -7.3, FEL_X * 2, 1.5, 4.9, 0.3); box(root, KERET, 0, -1.72, -7.3, FEL_X * 2, 0.4, 4.9, 0.12);
  box(root, white, 0, 1.2, -9.6, 17, 4.6, 0.7, 0.34);
  box(root, KEK, 0, 1.4, -9.2, 15.6, 3.2, 0.2, 0.3);
  for (const o of [-1, 1]) { oszlop(root, KERET, o * 8.6, 0.6, -9.6, 0.36, 6.6); oval(root, KORALL, o * 8.6, 4.1, -9.6, 0.5); }

  let elso = true, csavart = -1;
  const f = { gyur: 0 };
  /** A takaró magassága egy pontban, ugyanez viszi a figurákat is. */
  const magas = (x: number, z: number, time: number, utes: readonly Utes[], s: KezState | null): number => {
    let y = 0.045 * Math.sin(time * 1.4) * Math.cos(x * 0.22) * Math.cos(z * 0.35);
    // Összegyűrődve ferde ráncok futnak rajta.
    if (f.gyur) y += f.gyur * (0.17 * Math.sin(x * 1.15 + 0.8 * Math.sin(z * 0.85) + 0.6) + 0.13 * Math.sin(z * 1.9 - x * 0.7 + 1.1 * Math.sin(x * 0.6)) + 0.02);
    for (const u of utes) {
      if (u.t > 1.6 || !u.ero) continue;
      const d = Math.hypot(x - u.x, z - u.z), el = u.t * 15 - d;
      if (el > 0) y += u.ero * 0.5 * Math.exp(-2.7 * u.t - 0.13 * d) * Math.sin(el * 1.25) * smooth(el / 1.5);
      y -= u.ero * 0.42 * Math.exp(-(d * d) / 5) * Math.exp(-5 * u.t);
    }
    if (s?.renges && s.renges.r > 0) { const d = Math.hypot(x - s.renges.x, z - s.renges.z) - s.renges.r; y += 1.05 * Math.exp(-(d * d) / 0.4); }
    return y;
  };
  return {
    magas,
    mutat(s: KezState, time: number, dt: number, utes: readonly Utes[]) {
      f.gyur += ((s.szakasz >= 2 ? 1 : 0) - f.gyur) * (elso ? 1 : 1 - Math.exp(-4 * dt));
      for (let j = 0; j < sorok; j++) for (let i = 0; i <= NX; i++) {
        const n = j * (NX + 1) + i, x = alap[n * 2], z = Math.min(FEL_Z, alap[n * 2 + 1]), log = Math.max(0, j - NZ);
        const sz = Math.min(FEL_X - Math.abs(x), FEL_Z - Math.abs(z)), be = 1 - Math.min(1, Math.max(0, sz) / 0.7);
        pos[n * 3 + 1] = magas(x, z, time, utes, s) * (1 - 0.5 * be) - 0.16 * be * be - (log ? 0.12 + log * 0.42 + 0.07 * Math.sin(x * 2.1 + time * 0.8) * log : 0);
        pos[n * 3 + 2] = alap[n * 2 + 1] + (log ? 0.1 * Math.sin(x * 2.4) * log * 0.4 : 0);
      }
      // A csíkok is elcsavarodnak, így messziről is látszik, hogy össze van gyűrve.
      if (Math.abs(f.gyur - csavart) > 0.004) {
        csavart = f.gyur;
        for (let n = 0; n < db; n++) { const x = alap[n * 2], z = alap[n * 2 + 1]; uv[n * 2] = x / 4 + 0.5 + csavart * (0.1 * Math.sin(z * 0.95 + x * 0.35) + 0.05 * Math.sin(z * 2.1 - x * 0.8)); }
        g.getAttribute('uv').needsUpdate = true;
      }
      pa.needsUpdate = true; g.computeVertexNormals();
      darab.forEach((d, n) => {
        const o = n - 1, kozepso = o === 0, le = kozepso ? s.szakasz === 4 : s.szakasz >= 3 && s.ol === o, raz = (kozepso ? s.szakasz === 3 : s.szakasz === 2 && s.ol === o) && s.valt ? 1 - s.valt / 3 : 0, ir = kozepso ? s.ol || 1 : o;
        if (elso) { d.szog = le ? 1.2 : 0; d.v = 0; }
        // Kioldódik a retesz: remeg, megbiccen, aztán lecsapódik, és kileng.
        const cel = le ? 1.2 : 0.06 * raz * raz;
        d.v += ((cel - d.szog) * (le ? 60 : 90) - d.v * (le ? 5.5 : 14)) * Math.min(dt, 0.033); d.szog += d.v * Math.min(dt, 0.033);
        if (d.szog > 1.32) { d.szog = 1.32; d.v *= -0.35; }
        // A közepe annál a szélénél csuklik, ahol a megmaradt szárny tartja; amelyik már lelógott, az vele együtt leszakad.
        if (kozepso) { d.csuklo.position.x = -ir * HASAD; d.belso.position.x = ir * HASAD; }
        const esik = !kozepso && s.szakasz === 4 && s.ol === o; d.le = esik ? d.le + dt : 0; d.csuklo.position.y = -0.3 - 14 * d.le * d.le; d.csuklo.visible = d.csuklo.position.y > -14 && !(elso && esik);
        d.csuklo.rotation.z = -ir * (d.szog + 0.012 * raz * Math.sin(time * 41 + n));
      });
      elso = false;
    },
    reset() { elso = true; },
  };
}

/** A Páciens feje a párnán: félálomban van, de a szeme a cukorkát követi. */
export function fej(root: Object3D) {
  const parna = put(root, new Group(), 0, 0.95, -8.0);
  parna.rotation.x = -0.42;
  const pg = new Mesh(new RoundedBoxGeometry(11.4, 4.7, 1.7, 6, 0.8), new MeshStandardMaterial({ color: '#f4f1f6', roughness: 0.6 })); pg.castShadow = pg.receiveShadow = true; parna.add(pg);
  for (const o of [-1, 1]) { const cs = box(parna, KEK, o * 5.0, 0, 0.78, 0.18, 3.6, 0.12, 0.05); cs.castShadow = false; }
  // Vállak a pizsamában.
  for (const o of [-1, 1]) { const m = oval(root, PIZSAMA, o * 3.5, 0.1, -6.7, 2.1, 1.25, 1.35); m.rotation.z = o * -0.25; rim(root, PIZSAMA2, o * 1.35, 0.35, -5.2, 0.62, 0.15).scale.set(1, 0.6, 1); }
  const node = put(root, new Group(), 0, 1.75, -6.55);
  resz()
    .rak(new RoundedBoxGeometry(4.1, 3.9, 3, 6, 1.15), BOR, 0, 0, 0)
    .rak(new RoundedBoxGeometry(3.5, 1.5, 2.6, 5, 0.7), BOR, 0, -1.35, 0.32)
    .rak(new RoundedBoxGeometry(3.7, 0.72, 0.9, 4, 0.33), ARNYAS, 0, 1.06, 1.22)
    .rak(new SphereGeometry(0.62, 18, 14).scale(1, 0.9, 1.1), ARNYAS, 0, -0.5, 1.85)
    .rak(new SphereGeometry(0.62, 16, 12).scale(0.45, 0.9, 0.8), BOR, -2.15, -0.15, 0).rak(new SphereGeometry(0.62, 16, 12).scale(0.45, 0.9, 0.8), BOR, 2.15, -0.15, 0)
    .rak(new CapsuleGeometry(0.05, 1.5, 3, 8), VARRAT, 0.95, 1.36, 1.38, 0, 0, 1.2)
    .kesz(node);
  const varr = resz(); for (let i = 0; i < 5; i++) varr.rak(new BoxGeometry(0.08, 0.42, 0.08), VARRAT, 0.4 + i * 0.28, 1.24 + i * 0.11 - 0.06, 1.42); varr.kesz(node);
  // Lapos, fekete frizura cikcakkos frufruval, kétoldalt csavarok.
  const haj = resz().rak(new RoundedBoxGeometry(4.3, 0.95, 3.1, 4, 0.36), '#3a4650', 0, 1.95, -0.1);
  for (let i = 0; i < 7; i++) haj.rak(new ConeGeometry(0.36, 0.8 + 0.2 * (i % 2), 5), '#3a4650', (i - 3) * 0.6, 1.4 - 0.08 * (i % 2), 1.18, Math.PI + 0.12);
  haj.kesz(node);
  resz().rak(new CylinderGeometry(0.24, 0.24, 0.9, 16), SZIN.fem2, -2.45, -1.2, 0, 0, 0, Math.PI / 2).rak(new CylinderGeometry(0.42, 0.42, 0.3, 6), SZIN.fem, -2.85, -1.2, 0, 0, 0, Math.PI / 2)
    .rak(new CylinderGeometry(0.24, 0.24, 0.9, 16), SZIN.fem2, 2.45, -1.2, 0, 0, 0, Math.PI / 2).rak(new CylinderGeometry(0.42, 0.42, 0.3, 6), SZIN.fem, 2.85, -1.2, 0, 0, 0, Math.PI / 2).kesz(node);
  const szemek = [-1, 1].map((o) => {
    const r = o < 0 ? 0.86 : 0.7, g = put(node, new Group(), o * 0.92, 0.2, 1.2), golyo = put(g, new Group());
    oval(golyo, '#fbfaf2', 0, 0, 0, r, r, r * 0.86);
    oval(golyo, o < 0 ? '#e2b768' : '#8fb0a0', 0, 0, r * 0.62, r * 0.5, r * 0.5, r * 0.3); oval(golyo, '#1d2a33', 0, 0, r * 0.8, r * 0.26, r * 0.26, r * 0.16); oval(golyo, white, -0.1, 0.12, r * 0.92, r * 0.09);
    const hej = (szin: string, fel: boolean) => { const m = put(g, new Mesh(new SphereGeometry(r * 1.09, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: szin, roughness: 0.4 }))); m.rotation.x = fel ? 0 : Math.PI; return m; };
    return { golyo, felso: hej(ARNYAS, true), also: hej(BOR, false) };
  });
  const szaj = put(node, new Group(), 0, -1.45, 1.55), ureg = oval(szaj, '#5b4048', 0, 0, 0, 0.95, 0.3, 0.3);
  for (const [x, y] of [[-0.45, 0.2], [0.5, 0.2], [0.1, -0.2]]) box(szaj, '#f3ecd6', x, y, 0.2, 0.3, 0.32, 0.2, 0.08);
  let nyit = 0.1, pis = 2, nx = 0, ny = 0, duh = 0;
  return {
    node,
    /** `figyel`: ahová néz; `mod`: a kéz mozdulatából kiolvasott hangulat. */
    mutat(time: number, dt: number, fx: number, fy: number, fz: number, ebren: number, faj: number, izgat: number) {
      const e = 1 - Math.exp(-7 * dt), dx = fx - node.position.x, dy = fy - node.position.y, dz = Math.max(1, fz - node.position.z);
      nx += (Math.atan2(dx, dz) - nx) * e; ny += (Math.atan2(-dy, Math.hypot(dx, dz)) - ny) * e;
      duh += (izgat - duh) * e;
      pis -= dt; if (pis < -0.13) pis = 1.6 + 2.4 * Math.abs(Math.sin(time * 7.7));
      nyit += ((pis < 0 ? 0.04 : ebren * (faj ? 0.02 : 0.62 + 0.38 * izgat)) - nyit) * (1 - Math.exp(-22 * dt));
      node.rotation.set(-0.42 + 0.22 * ny + 0.025 * Math.sin(time * 1.4), nx * 0.42, 0.03 * Math.sin(time * 0.9) + (faj ? 0.09 * Math.sin(time * 23) : 0));
      node.position.y = 1.75 + 0.06 * Math.sin(time * 1.4);
      for (const { golyo, felso, also } of szemek) { golyo.rotation.set(ny * 0.6 + 0.3, nx * 0.7, 0); felso.rotation.x = 1.25 - 2.35 * nyit; also.rotation.x = Math.PI + 0.1 + 0.55 * nyit; }
      const tat = faj ? 1.5 + 0.3 * Math.sin(time * 19) : 0.5 + 0.35 * Math.max(0, Math.sin(time * 1.4)) + 0.5 * duh;
      ureg.scale.set(0.95 - 0.12 * tat, 0.3 * tat, 0.3);
    },
  };
}

/** A kórterem: ablak, függöny, infúziós állvány, szívmonitor, éjjeliszekrények cukorkásüveggel. A mozgó dolgok a kép szélén. */
export function korterem(root: Object3D) {
  box(root, FAL, 0, 4, -15, 70, 26, 1, 0.1);
  box(root, '#e6d6c3', 0, -4.6, -14.3, 70, 5, 0.5, 0.1);
  box(root, PADLO, 0, -7.6, 0, 70, 1, 50, 0.1);
  for (let i = -5; i <= 5; i++) { box(root, '#bccbd3', i * 5.2, -7.08, 0, 0.12, 0.05, 40, 0.02).castShadow = false; box(root, '#bccbd3', 0, -7.08, i * 5.2, 60, 0.05, 0.12, 0.02).castShadow = false; }
  // Két éjjeliszekrény, a kiesettek padja.
  for (const o of [-1, 1]) {
    const g = put(root, new Group(), o * NEZO.x, 0, 0);
    box(g, FA, 0, -2.7, 0, 2.5, 6, 8.4, 0.3); box(g, white, 0, NEZO.y - 0.16, 0, 2.7, 0.32, 8.7, 0.15);
    for (let i = -1; i <= 1; i++) { box(g, '#efdcc0', 0, -1.5, i * 2.6, 2.6, 1.7, 2.3, 0.2); oval(g, KORALL, 0, -1.1, i * 2.6 + 0, 0.01); }
    for (let i = 0; i < 2; i++) { box(g, '#efdcc0', 0, -1.05 - i * 1.75, 4.22, 2.05, 1.45, 0.14, 0.12); oval(g, KORALL, 0, -1.05 - i * 1.75, 4.34, 0.2); }
  }
  // Cukorkásüveg: innen tűnt el a cukorka.
  const uveg = put(root, new Group(), -10.4, 1.3, -6.2);
  box(uveg, FA, 0, -4, 0, 3, 7, 2.6, 0.3); oszlop(uveg, '#dcecf2', 0, 0.3, 0, 1.02, 1.7); oszlop(uveg, KORALL, 0, 1.3, 0, 1.12, 0.36); oval(uveg, KORALL, 0, 1.62, 0, 0.26);
  box(uveg, white, 0, 0.3, 1.0, 1.25, 0.72, 0.1, 0.08); for (let i = 0; i < 3; i++) oval(uveg, [KORALL, '#f3dc9c', KEK][i], (i - 1) * 0.36, 0.3, 1.07, 0.15);
  // Szívmonitor a jobb oldalon: a jele gyorsul, ha közeleg az ütés.
  const mon = put(root, new Group(), 10.6, 2.6, -6.6); mon.rotation.y = -0.22;
  oszlop(mon, KERET, 0, -4.6, 0, 0.2, 7); box(mon, white, 0, 0, 0, 3.6, 2.7, 1.2, 0.36); box(mon, '#34505c', 0, 0.12, 0.6, 2.9, 1.85, 0.12, 0.16);
  const pontok = Array.from({ length: 22 }, (_, i) => { const m = box(mon, '#a9e0bf', (i - 10.5) * 0.125, 0.12, 0.69, 0.1, 0.1, 0.05, 0.03); m.castShadow = false; return m; });
  for (let i = 0; i < 3; i++) oval(mon, [KORALL, '#f3dc9c', '#b9d8b4'][i], -0.9 + i * 0.5, -1.08, 0.6, 0.13);
  // Ablak dombokkal, két oldalán függöny.
  for (const o of [-1, 1]) {
    const w = put(root, new Group(), o * 14.8, 5.6, -14.2);
    box(w, white, 0, 0, 0, 8.6, 6.6, 0.5, 0.2); box(w, '#cfe6f3', 0, 0, 0.2, 7.8, 5.8, 0.3, 0.1); oval(w, '#c2dcc0', -1.4, -2.7, 0.3, 3, 1.4, 0.2); oval(w, '#d2e6c9', 2, -2.9, 0.34, 2.6, 1.3, 0.2);
    box(w, white, 0, 0, 0.45, 0.22, 6, 0.16, 0.05); box(w, white, 0, 0, 0.45, 8, 0.22, 0.16, 0.05);
  }
  // Infúziós állvány a bal hátsó sarokban.
  const all = put(root, new Group(), -7.6, 0, -11.6); oszlop(all, SZIN.fem2, 0, 0, 0, 0.13, 15); const zs = put(all, new Group(), 0, 6.8, 0); box(zs, '#f7fafb', 0.8, -0.5, 0, 1.3, 1.9, 0.5, 0.3); box(zs, KORALL, 0.8, -0.9, 0.1, 1.1, 0.95, 0.42, 0.2);
  // Az ágytál, amibe a leesők pottyannak. Csak a 3. szakaszban kell.
  const tal = put(root, new Group(), 6.4, -4.6, 0);
  const tm = new MeshStandardMaterial({ color: '#f2f6f8', roughness: 0.25, metalness: 0.05 }), hej = put(tal, new Mesh(new CylinderGeometry(2.7, 2.1, 2, 36, 1, true), tm)); tm.side = 2; hej.castShadow = true;
  const perem = put(tal, new Mesh(new TorusGeometry(2.7, 0.26, 12, 44), tm), 0, 1, 0); perem.rotation.x = Math.PI / 2; perem.castShadow = true;
  const viz = oszlop(tal, '#e9dc9a', 0, 0.55, 0, 2.5, 0.12); box(tal, '#f2f6f8', 3.3, 0.7, 0, 1.6, 0.4, 0.9, 0.18);
  return {
    tal, viz,
    mutat(time: number, feszul: number) {
      const v = time * (0.7 + 0.9 * feszul);
      pontok.forEach((m, i) => { const u = ((i / 22 - v) % 1 + 1) % 1; m.position.y = 0.12 + (u > 0.4 && u < 0.46 ? 0.62 : u >= 0.46 && u < 0.52 ? -0.38 : u > 0.6 && u < 0.7 ? 0.14 : 0); });
      zs.rotation.z = 0.05 * Math.sin(time * 1.7);
      viz.position.y = 0.55 + 0.03 * Math.sin(time * 3);
    },
  };
}
