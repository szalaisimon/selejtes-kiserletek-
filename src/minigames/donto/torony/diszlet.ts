import { BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cap, oval, put, rim, white } from '../../asztal.ts';
import { lcd } from '../../premium.ts';
import { oszlop, SZIN } from '../kellek.ts';
import { EMELET, FEL } from './state.ts';

/** A Savtorony színei: barackszínű este, krémszínű torony, halványkék gépek. */
export const T = { sav: '#a6c57c', eg1: '#e3c4c9', eg2: '#f8dfcb', eg3: '#fff1dc', felho: '#fff3ea', krem: '#f7efe4', krem2: '#e9dccd', kek: '#b9d4e0', kek2: '#8fb0c2', gep: '#a99fae', gep2: '#8d8597', barack: '#efc3a4', rozsa: '#e6b9b4', levendula: '#cfc0d4', homok: '#e2c39d', fa: '#cfa27a', fa2: '#8b6a52' };

/** Egy álló kellék hálóit anyagonként egybeolvasztja: sok apró darab is csak pár rajzolási hívás. */
export function ossze<O extends Object3D>(node: O): O {
  node.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert(), lista = new Map<Material, BufferGeometry[]>(), mind: Mesh[] = [];
  node.traverse((o) => { if (o instanceof Mesh) mind.push(o); });
  for (const m of mind) {
    let g = (m.geometry as BufferGeometry).clone();
    if (g.index) g = g.toNonIndexed();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    lista.set(m.material as Material, [...(lista.get(m.material as Material) ?? []), g]);
  }
  node.clear();
  for (const [anyag, g] of lista) { const m = new Mesh(mergeGeometries(g), anyag); m.castShadow = m.receiveShadow = true; node.add(m); }
  return node;
}

/** Álló felirat, egyszer megrajzolva. */
export function felirat(root: Object3D, text: string, w: number, h: number, x: number, y: number, z: number, color = '#5d7482') {
  const p = lcd(root, w, h, x, y, z, 0);
  const rajz = () => p.draw(text, (c, a, b) => { c.font = `900 ${b * 0.86}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(text, a / 2, b * 0.55, a * 0.94); });
  rajz();
  // A betűtípus később is megérkezhet: akkor még egyszer.
  void document.fonts.load('900 100px Tabla', text).then(() => { p.clear(); rajz(); });
  return p.mesh;
}

function felho(root: Object3D, x: number, y: number, z: number, s: number, color = T.felho) {
  const g = put(root, new Group(), x, y, z);
  for (const [a, b, r] of [[0, 0, 1], [1.05, -0.12, 0.74], [-1.1, -0.08, 0.8], [1.9, -0.34, 0.46], [-1.95, -0.3, 0.5], [0.45, 0.45, 0.66]]) oval(g, color, a * s, b * s, 0, r * s, r * s * 0.86, r * s * 0.7);
  box(g, color, 0, -0.52 * s, 0, 3.9 * s, 0.5 * s, 0.9 * s, 0.24 * s);
  ossze(g);
  for (const m of g.children) m.castShadow = m.receiveShadow = false;
  return g;
}

/** Barackszínű ég, alacsony nap, elárasztott város és felhők. A `mutat` a megmászott úttal süllyeszti mind, a messzebbit lassabban. */
export function taj(root: Object3D) {
  const g = new PlaneGeometry(130, 64, 1, 3), szin = [T.eg1, T.eg1, T.eg2, T.eg2, T.eg3, T.eg3, '#f6d6c4', '#f6d6c4'].map((c) => new Color(c));
  g.setAttribute('color', new Float32BufferAttribute(szin.flatMap((c) => [c.r, c.g, c.b]), 3));
  put(root, new Mesh(g, new MeshBasicMaterial({ vertexColors: true, toneMapped: false })), 0, 10, -62);
  for (const [r, c, z] of [[10, '#ffeccf', -61], [7.2, '#fff6e2', -60.8]] as const) put(root, new Mesh(new CircleGeometry(r, 48), new MeshBasicMaterial({ color: c, toneMapped: false })), 17, 9, z);

  // Három sor ház: elöl telt, hátul az ég színébe olvad.
  const varos: { node: Group; y: number; fele: number }[] = [];
  const haz = (x: number, z: number, w: number, y: number, color: string, ablak: string, fele: number, teto: number) => {
    const n = put(root, new Group(), x, y, z), h = 26;
    box(n, color, 0, -h / 2, 0, w, h, w * 0.8, 0.35);
    if (teto === 1) { box(n, ablak, 0, 0.35, 0, w * 0.7, 0.8, w * 0.5, 0.2); oszlop(n, ablak, w * 0.2, 1.6, 0, 0.12, 2.4); oval(n, SZIN.jel, w * 0.2, 2.8, 0, 0.24); }
    if (teto === 2) { for (const o of [-1, 1]) oszlop(n, ablak, o * w * 0.22, 0.7, 0, 0.13, 1.6); oszlop(n, '#e9cbb8', 0, 2.2, 0, w * 0.34, 1.9); oval(n, '#e9cbb8', 0, 3.1, 0, w * 0.34, 0.5, w * 0.34); }
    if (teto === 3) oval(n, ablak, 0, 0, 0, w * 0.46, w * 0.34, w * 0.36);
    for (let j = 0; j < 6; j++) for (let i = -1; i <= 1; i++) if ((i + j * 2 + Math.round(x)) % 4) box(n, ablak, i * w * 0.27, -1.3 - j * 1.9, w * 0.4, w * 0.16, 1, 0.12, 0.05);
    ossze(n);
    for (const m of n.children) m.castShadow = m.receiveShadow = false;
    varos.push({ node: n, y, fele });
  };
  const hatso = ['#f1d8cb', '#f0d4cc', '#ebd2d1', '#f2dacb'];
  for (let i = 0; i < 15; i++) haz(-37 + i * 5.3, -48 - (i % 3) * 2, 4.2 + (i * 7 % 4) * 0.5, 7 + (i * 5 % 7) * 1.5, hatso[i % 4], '#f8e6d9', 0.13, i % 4);
  for (let i = 0; i < 10; i++) { const x = -25 + i * 5.6; haz(x, -26 - (i % 2) * 3, 3.7 + (i % 3) * 0.6, 4.5 + (i * 3 % 5) * 2.2 + Math.abs(x) * 0.06, ['#ebcdc6', '#efd2bd', '#ddd0db'][i % 3], '#f7e8da', 0.3, (i * 3 + 1) % 4); }

  const felhok = Array.from({ length: 9 }, (_, i) => ({ node: felho(root, 0, 0, -18 - (i % 3) * 9, 1.1 + (i * 5 % 4) * 0.35), x: [-15, 16, -21, 12, -11, 24, -27, 19, -17][i], y: i * 4.2, v: 0.12 + (i % 3) * 0.06 }));
  // Alacsony köd a tó túlsó partján: elrejti, hol ér véget a sav.
  const kod = put(root, new Group());
  for (let i = 0; i < 17; i++) oval(kod, i % 2 ? '#f4f3dc' : '#fbf0e2', -24 + i * 3, Math.sin(i * 2.3) * 0.25, Math.cos(i * 1.7) * 0.6, 2.4 + (i * 3 % 4) * 0.3, 0.95 + (i * 7 % 5) * 0.12, 1.3);
  ossze(kod);
  for (const m of kod.children) m.castShadow = m.receiveShadow = false;
  return {
    mutat(ut: number, sav: number, time: number) {
      for (const h of varos) { h.node.position.y = h.y - ut * h.fele; h.node.visible = h.node.position.y > -5; }
      for (const f of felhok) f.node.position.set(f.x + 1.2 * Math.sin(time * 0.07 + f.y), ((f.y - ut * (0.35 + f.v)) % 38 + 38) % 38 - 8, f.node.position.z);
      kod.position.set(0.8 * Math.sin(time * 0.3), sav + 0.15 + 0.1 * Math.sin(time * 0.9), -7);
    },
  };
}

/** A torony törzse: egyforma emeletek, amelyek körbejárnak. Az elején burkolat van rajtuk, ami az 1. szakasz végén lehullik, és kilátszik a gépezet. */
export function torzs(root: Object3D) {
  const DB = 8, KET = 5.4;
  const emeletek = Array.from({ length: DB }, (_, n) => {
    const node = put(root, new Group(), 0, 0, -3.6), test = put(node, new Group()), burok = put(node, new Group()), h = EMELET;
    box(test, T.krem2, 0, h / 2, -0.6, KET, h - 0.06, 2, 0.12);
    box(test, T.gep, 0, h / 2, 0.42, KET - 0.7, h - 0.5, 0.12, 0.05);
    for (const o of [-1, 1]) { oszlop(test, T.krem, o * (KET / 2 - 0.14), h / 2, 0.45, 0.24, h); rim(test, T.kek2, o * (KET / 2 - 0.14), h * 0.5, 0.45, 0.25, 0.07).rotation.x = Math.PI / 2; }
    for (let i = 0; i < 3; i++) oszlop(test, i % 2 ? T.kek2 : T.gep2, -1.75 + i * 0.36, h / 2, 0.6, 0.1, h);
    // Állványzat a két szélen: ezen lógnak a polcok.
    for (const o of [-1, 1]) {
      oszlop(test, T.krem, o * (FEL + 0.25), h / 2, 1.9, 0.13, h); oval(test, T.kek2, o * (FEL + 0.25), 0, 1.9, 0.2);
      const r = box(test, T.krem2, o * (FEL + KET / 2) / 2, h * 0.5, 0.4, 3.6, 0.13, 0.13, 0.05); r.rotation.z = (n % 2 ? 1 : -1) * o * 0.62;
    }
    ossze(test);
    const kerek = [0, 1].map((i) => {
      const k = put(node, new Group(), 0.35 + i * 1.15, h * (i ? 0.66 : 0.42), 0.62), r = i ? 0.52 : 0.78;
      cap(k, i ? T.barack : T.kek, 0, 0, 0, r, 0.2); cap(k, T.krem, 0, 0, 0.08, r * 0.42, 0.2);
      for (let f = 0; f < 8; f++) { const a = f / 8 * Math.PI * 2; box(k, i ? T.barack : T.kek, Math.cos(a) * r, Math.sin(a) * r, 0, 0.24, 0.24, 0.2, 0.05).rotation.z = a; }
      return ossze(k);
    });
    // Burkolat: ablak, szellőző, kerek ablak vagy pecsét.
    const v = n % 4;
    box(burok, v % 2 ? T.krem : '#f3e6da', 0, h / 2, 0.75, KET - 0.5, h - 0.14, 0.3, 0.14);
    if (v === 0) for (const o of [-1, 1]) { box(burok, T.kek2, o * 1.15, h * 0.52, 0.9, 1.5, 1.5, 0.12, 0.3); box(burok, T.kek, o * 1.15, h * 0.52, 0.95, 1.24, 1.24, 0.12, 0.22); box(burok, white, o * 1.15, h * 0.52, 1, 0.09, 1.24, 0.1, 0.02); }
    if (v === 1) { rim(burok, T.barack, 0, h * 0.5, 0.92, 0.86, 0.14); cap(burok, T.kek, 0, h * 0.5, 0.88, 0.8, 0.12); oval(burok, white, 0, h * 0.5, 0.94, 0.42, 0.42, 0.1); oval(burok, SZIN.sotet, 0.06, h * 0.52, 1.02, 0.19, 0.19, 0.06); }
    if (v === 2) for (let i = 0; i < 4; i++) box(burok, T.krem2, 0, 0.72 + i * 0.44, 0.92, 2.9, 0.2, 0.12, 0.08);
    if (v === 3) { box(burok, white, 0, h * 0.5, 0.92, 2.7, 1.05, 0.1, 0.08); }
    ossze(burok);
    if (v === 3) { const m = felirat(burok, n === 3 ? 'SELEJT' : '13. EMELET', 2.4, 0.8, 0, h * 0.5, 1.0); m.rotation.z = n === 3 ? -0.07 : 0; }
    return { node, burok, kerek, k: n, esik: -1, volt: 0 };
  });
  return {
    reset() { for (const e of emeletek) { e.esik = -1; } },
    /** `csucs`: a csúcs magassága vagy null. `lehull`: a burkolatnak már nem szabad fent lennie. */
    mutat(ut: number, csucs: number | null, lehull: boolean, time: number, dt: number, elso: boolean, csobban: (x: number) => void, remeg = 0) {
      const also = Math.floor((ut - 5) / EMELET);
      emeletek.forEach((e, n) => {
        const k = also + ((n - also) % DB + DB) % DB, y = k * EMELET - ut;
        // Új emelet jött alulról fölülre: már burkolat nélkül érkezik.
        if (k !== e.k) { e.k = k; e.esik = lehull ? 99 : -1; }
        if (lehull && e.esik < 0) e.esik = elso ? 99 : -0.001 - 0;
        if (lehull && e.esik !== 99) e.esik = Math.max(0, e.esik) + dt;
        e.node.visible = csucs === null || y + EMELET < csucs + 0.4;
        e.node.position.set(remeg * 0.05 * Math.sin(time * 41 + n), y, -3.6);
        const t = Math.max(0, e.esik - Math.max(0, y) * 0.045), le = t * t * 13, o = n % 2 ? 1 : -1;
        e.burok.visible = le < y + 9 && e.esik !== 99;
        if (e.burok.visible) { e.burok.position.set(o * t * 1.6, -le, Math.min(1.9, t * 5)); e.burok.rotation.set(t * 1.1, 0, -o * t * 0.9); }
        if (e.volt > 0 && y + 1 - le <= 0) csobban(o * t * 1.6);
        e.volt = e.burok.visible ? y + 1 - le : 0;
        e.kerek[0].rotation.z = time * 0.8 * o; e.kerek[1].rotation.z = -time * 1.2 * o;
      });
    },
  };
}
/** A torony letört teteje: a 3. szakasz kezdetén oldalra dől, és a savba zuhan. */
export function letort(root: Object3D) {
  const node = put(root, new Group()), g = put(node, new Group());
  for (let i = 0; i < 3; i++) { box(g, i % 2 ? T.krem2 : T.krem, 0, 1.4 + i * 2.75, 0, 5.2, 2.7, 2.2, 0.16); box(g, T.gep, 0, 1.4 + i * 2.75, 1.05, 4.2, 1.9, 0.2, 0.08); cap(g, T.kek, 0.6, 1.4 + i * 2.75, 1.2, 0.7, 0.2); oszlop(g, T.kek2, -1.5, 1.4 + i * 2.75, 1.25, 0.12, 2.7); }
  for (const o of [-1, 1]) for (let i = 0; i < 4; i++) box(g, T.krem2, o * (2.2 - i * 0.35), -0.1 - (i % 2) * 0.35, 0, 0.7, 0.9, 1.8, 0.1).rotation.z = i;
  ossze(g);
  node.visible = false;
  return node;
}
