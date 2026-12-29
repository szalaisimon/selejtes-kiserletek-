import {
  CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, BackSide, Path, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, TorusGeometry, type Object3D, type Scene,
} from 'three';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, enamel, gauge, ink, oval, put, rim, white } from '../../asztal.ts';
import { buborekanyag, folyadek, Kedv, Zapor } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { lcd } from '../../premium.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { csontvaz, jel, lapul, oszlop, parosit, ragacs, reng, SZIN, tasak as tasakKellek } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { BORDA_H, DEREK, HALALOS, JELZES, kul, leeres, MAGNES_R, MERET, PALYA, R, RAGACS_R, szog, TALAL, VIZ, ZOKNI_R, ZOKNI_TALAL, type Zokni } from './state.ts';

/** A dob szájának és hátlapjának mélysége, és hogy hol állnak benne a játékosok: a képen mind egy síkban mozog, csak ne lógjanak egymásba. */
const ELOL = 0.9, HATUL = -4.4, sav = (i: number) => -0.35 - i * 0.24;
const FAL = '#e3d5de', CSEMPE = '#d6c5d1', GEP = '#f4faf7', MENTA = '#a9d9c8', MENTA2 = '#7fbfae', ZOKNI = '#33465c', CSIK = '#f3e7cf';
/** Szakaszonként a dob falának és hátlapjának a színe: menta, hideg kék, felhevült barack. */
const DOBSZIN = ['#d5ece4', '#c9e2f0', '#f3d9c9'].map((c) => new Color(c)), HATSZIN = ['#bfe0d5', '#b2d3e8', '#edc4ae'].map((c) => new Color(c));
/** A perem fogai: a 3. szakaszban fekete-fehér veszélyjelzés. */
const FOGSZIN = ['#9ccfc0', '#7fb2d6', SZIN.sotet].map((c) => new Color(c));
const VIZSZIN = '#8fd3dc';
const CIPO = { jo: new Color('#58e0b0'), fogy: new Color('#ffc34d'), veg: new Color('#ff5a4d'), ures: new Color('#5d7280') };
const KAMERA = { y: 6.68, height: 17.4 };
const ZSINOR = { y: 10.6, x: (i: number) => (i % 2 ? 1 : -1) * (9.7 + (i >> 1) * 1.75) };

/** Óriászokni: a talpa az origó körül, a szára fölfelé. Csíkos, két gombszeme van. */
function zokniModell(root: Object3D) {
  const node = put(root, new Group()), test = put(node, new Group());
  const alap = new MeshStandardMaterial({ color: ZOKNI, roughness: 0.8 }), csik = new MeshStandardMaterial({ color: CSIK, roughness: 0.8 });
  const rak = (m: MeshStandardMaterial, x: number, y: number, r: number, h: number, rz = 0) => { const o = put(test, new Mesh(new CapsuleGeometry(r, h, 6, 18), m), x, y, 0); o.rotation.z = rz; o.castShadow = true; return o; };
  rak(alap, 0, 0.35, 0.56, 1.05); rak(alap, 0.42, -0.38, 0.55, 0.75, Math.PI / 2 - 0.12);
  // Csíkok a száron, fehér sarok, orr és szegély.
  for (const y of [0.15, 0.6]) { const o = put(test, new Mesh(new CylinderGeometry(0.585, 0.585, 0.2, 22), csik), 0, y, 0); o.castShadow = true; }
  const szegely = put(test, new Mesh(new TorusGeometry(0.5, 0.17, 10, 26), csik), 0, 1.22, 0); szegely.rotation.x = Math.PI / 2;
  const orr = put(test, new Mesh(new CapsuleGeometry(0.5, 0.12, 6, 16), csik), 0.98, -0.32, 0); orr.rotation.z = Math.PI / 2;
  for (const o of [-1, 1]) { oval(test, white, 0.02 + o * 0.21, 0.92, 0.5, 0.2, 0.23, 0.12); oval(test, ink, 0.04 + o * 0.21, 0.88, 0.6, 0.09); }
  node.visible = false;
  return { id: -1, node, test, alap, csik, szog: 0 };
}

/** A Nagymosás színpada: óriási elöltöltős mosógép egy mosókonyhában, a kerek ajtón át látjuk a dobot. */
export function mosas(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KAMERA.y, z: 0, width: KAMERA.height * 16 / 9, height: KAMERA.height, pitch: 2, fov: 32 };
  /** Minden, ami a dobban van: az origója a dob közepe. */
  const dobG = put(root, new Group(), 0, R, 0);

  // ------------------------------------------------------------ a mosókonyha
  const hatter = put(root, new Group());
  box(hatter, FAL, 0, 8, -9, 60, 30, 1, 0.1);
  for (let i = -9; i <= 9; i++) box(hatter, CSEMPE, i * 3.1, 8, -8.48, 0.12, 30, 0.1, 0.02);
  for (let i = -2; i <= 7; i++) box(hatter, CSEMPE, 0, i * 3.1 - 1, -8.48, 60, 0.12, 0.1, 0.02);
  box(hatter, '#c9d9dc', 0, -2.6, -2, 60, 1.2, 14, 0.1);
  for (let i = -8; i <= 8; i++) box(hatter, '#b7cbd0', i * 3.6, -1.99, -2, 0.1, 0.04, 14, 0.01);
  // Bal oldal: polc mosószerekkel, alatta szennyeskosár. Jobb oldal: ablak helyett szekrény törülközőkkel, vasalóval.
  const polc = (x: number, y: number, w: number) => { box(hatter, white, x, y, -5, w, 0.32, 2.2, 0.12); for (const o of [-1, 1]) box(hatter, SZIN.fem2, x + o * w * 0.36, y - 0.45, -5.6, 0.22, 0.7, 0.9, 0.06); };
  const ugral: { o: Object3D; y: number; f: number }[] = [], ug = <T extends Object3D>(o: T) => { ugral.push({ o, y: o.position.y, f: ugral.length * 1.3 }); return o; };
  polc(-11.9, 5, 6); polc(11.9, 5, 6);
  { const d = ug(put(hatter, new Group(), -13.1, 6.3, -4.8)); box(d, '#a9c9e4', 0, 0, 0, 1.7, 2.3, 1, 0.18); box(d, white, 0, 0.1, 0.45, 1.3, 1.1, 0.16, 0.08); oval(d, MENTA2, 0, 0.15, 0.55, 0.36, 0.36, 0.06); box(d, '#dfeaf2', 0, 1.2, 0, 1.72, 0.2, 1.02, 0.08); }
  { const d = ug(put(hatter, new Group(), -10.9, 6.1, -4.8)); oszlop(d, '#e9b9a8', 0, 0, 0, 0.72, 1.9); oszlop(d, white, 0, 1.15, 0, 0.42, 0.5); const f = rim(d, '#e9b9a8', 0.82, 0.1, 0, 0.42, 0.13); f.scale.set(0.8, 1.2, 1); box(d, white, 0, 0, 0.62, 0.86, 0.8, 0.26, 0.1); }
  { const d = ug(put(hatter, new Group(), 12.1, 5.2, -4.8)); [['#e8b9b4', 0], ['#f0e3bd', 1], ['#b4d3e2', 2]].forEach(([c, n]) => box(d, c as string, (n as number) % 2 * 0.12, 0.35 + (n as number) * 0.62, 0, 2.6, 0.58, 1.5, 0.27)); }
  { const d = ug(put(hatter, new Group(), 14.1, 5.9, -4.8)); oszlop(d, MENTA, 0, 0, 0, 0.55, 1.5); oval(d, white, 0, 0.85, 0, 0.5, 0.3, 0.5); }
  { // Szennyeskosár, kilógó zoknival.
    const d = put(hatter, new Group(), -11.7, 0, -1.6); oszlop(d, '#ecd9b4', 0, 0, 0, 1.9, 3.4); for (const y of [-0.9, 0, 0.9]) rim(d, '#d9c295', 0, y, 0, 1.92, 0.1).rotation.x = Math.PI / 2; rim(d, white, 0, 1.7, 0, 1.9, 0.18).rotation.x = Math.PI / 2;
    oval(d, '#b9cfe6', -0.6, 1.8, 0.2, 1, 0.7, 0.9); oval(d, '#e8bfc0', 0.75, 1.75, 0.1, 0.9, 0.65, 0.8); oval(d, '#f2ead2', 0.1, 2.05, 0.3, 0.8, 0.5, 0.8);
  }
  { // Vasalódeszka vasalóval.
    const d = put(hatter, new Group(), 11.9, 0, -1.6); box(d, '#b4d3e2', 0, 1.5, 0, 5.2, 0.36, 1.5, 0.17); for (const o of [-1, 1]) { const l = oszlop(d, SZIN.fem2, 0, -0.2, 0, 0.12, 4); l.rotation.z = o * 0.62; }
    const v = ug(put(d, new Group(), -0.4, 1.7, 0.1)); box(v, SZIN.fem2, 0, 0.12, 0, 1.9, 0.2, 1, 0.08); box(v, white, -0.1, 0.5, 0, 1.55, 0.6, 0.86, 0.24); const f = rim(v, MENTA2, -0.1, 0.95, 0, 0.42, 0.13); f.scale.y = 0.75;
  }
  // Szárítókötél: a kiesettek ezen lógnak, csipesszel.
  for (const o of [-1, 1]) { const k = oszlop(root, white, o * 11.6, ZSINOR.y, 0.4, 0.05, 6.2); k.rotation.z = Math.PI / 2; box(root, SZIN.fem2, o * 14.6, ZSINOR.y, 0.4, 0.3, 0.7, 0.5, 0.1); }
  const csipesz = COLORS.map((c, i) => { const g = put(root, new Group(), ZSINOR.x(i), ZSINOR.y - 0.12, 0.72); for (const o of [-1, 1]) box(g, '#ecd2a2', o * 0.13, -0.08, 0, 0.18, 0.72, 0.24, 0.07).rotation.z = o * 0.1; box(g, c, 0, 0.02, 0.14, 0.42, 0.12, 0.08, 0.03); g.visible = false; return g; });

  // ------------------------------------------------------------- a mosógép
  const gepG = put(root, new Group());
  {
    const s = new Shape(), w = 8.35, a = -2.4, f = 15.9, q = 1.5;
    s.moveTo(-w + q, a); s.lineTo(w - q, a); s.quadraticCurveTo(w, a, w, a + q); s.lineTo(w, f - q); s.quadraticCurveTo(w, f, w - q, f); s.lineTo(-w + q, f); s.quadraticCurveTo(-w, f, -w, f - q); s.lineTo(-w, a + q); s.quadraticCurveTo(-w, a, -w + q, a);
    const l = new Path(); l.absarc(0, R, R + 0.42, 0, Math.PI * 2, true); s.holes.push(l);
    const elo = put(gepG, new Mesh(new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.22, bevelSegments: 4, curveSegments: 48 }), enamel(GEP)), 0, 0, 0.35);
    elo.receiveShadow = true;
    box(gepG, '#dcebe5', 0, 6.7, -5.4, 16.3, 17.8, 1, 0.3).castShadow = false;
  }
  rim(gepG, MENTA, 0, R, 1.12, R + 1.62, 0.16); rim(gepG, white, 0, R, 1.02, R + 0.5, 0.17);
  const ajto = put(gepG, new Mesh(new RingGeometry(R + 0.5, R + 1.6, 96), enamel('#e4f1ec')), 0, R, 1.11); ajto.receiveShadow = true;
  // Zsanér és fogantyú.
  for (const y of [-1.3, 1.3]) box(gepG, SZIN.fem2, -R - 1.75, R + y, 1.2, 0.5, 1, 0.5, 0.15);
  box(gepG, MENTA2, R + 1.75, R, 1.3, 0.55, 2.2, 0.6, 0.24);
  // Kezelőpult: programtárcsa, kijelző, három lámpa, mosószeres fiók.
  box(gepG, '#dcefe8', 0, 14.15, 0.95, 15.7, 1.9, 0.5, 0.4);
  const tarcsa = put(gepG, new Group(), 6.65, 14.15, 1.3); oval(tarcsa, white, 0, 0, 0, 0.72, 0.72, 0.3); box(tarcsa, ink, 0, 0.34, 0.27, 0.13, 0.55, 0.12, 0.05);
  for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.95; oval(gepG, [MENTA2, '#8bbcdc', '#e79a78'][i], 6.65 + Math.sin(a) * 0.98, 14.15 + Math.cos(a) * 0.78, 1.22, 0.13, 0.13, 0.08); }
  box(gepG, white, -6.45, 14.15, 1.2, 2.3, 1.3, 0.3, 0.2); box(gepG, MENTA2, -6.45, 13.85, 1.38, 1.1, 0.2, 0.14, 0.07);
  const lampak = [0, 1, 2].map((i) => put(gepG, new Mesh(new CircleGeometry(0.3, 28), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), 3.72 + i * 0.78, 14.15, 1.26));
  for (const l of lampak) rim(gepG, white, l.position.x, l.position.y, 1.24, 0.33, 0.07);
  const felirat = gauge(gepG, -1.1, 14.15, 1.3, 7.9, 1.15, 0);
  // Körbefutó nyilak a gép négy sarkában: merre forog a dob.
  const nyilG = new ShapeGeometry(new Shape([[-0.5, 0.62], [0.12, 0], [-0.5, -0.62], [-0.06, -0.62], [0.56, 0], [-0.06, 0.62]].map(([x, y]) => ({ x, y }) as never)));
  const nyilM = jel(MENTA2, 1), nyilak = Array.from({ length: 12 }, (_, i) => {
    const m = i % 3 - 1;
    const n = put(dobG, new Mesh(nyilG, nyilM)), al = (i < 3 ? 0.785 : i < 6 ? 2.356 : i < 9 ? -0.785 : -2.356) + m * 0.1;
    n.position.set(Math.sin(al) * (R + 2.35), -Math.cos(al) * (R + 2.35), 1.13); n.rotation.z = al;
    return n;
  });

  // ---------------------------------------------------------------- a dob
  const forog = put(dobG, new Group());
  const falM = new MeshStandardMaterial({ color: DOBSZIN[0].clone(), roughness: 0.42, metalness: 0.12, side: BackSide }), hatM = new MeshStandardMaterial({ color: HATSZIN[0].clone(), roughness: 0.5 });
  const fal = put(forog, new Mesh(new CylinderGeometry(R + 0.03, R + 0.03, ELOL - HATUL, 96, 1, true), falM), 0, 0, (ELOL + HATUL) / 2); fal.rotation.x = Math.PI / 2; fal.receiveShadow = true;
  const hat = put(forog, new Mesh(new CircleGeometry(R + 0.05, 72), hatM), 0, 0, HATUL); hat.receiveShadow = true;
  // Háromágú csillag a hátlapon: ettől látszik a forgás és a megállás.
  const agM = new MeshStandardMaterial({ color: '#e9f5f1', roughness: 0.35 });
  for (let i = 0; i < 3; i++) { const g = put(forog, new Group(), 0, 0, HATUL + 0.1); g.rotation.z = i * Math.PI * 2 / 3; const m = put(g, new Mesh(new CapsuleGeometry(0.75, R - 1.9, 6, 20), agM), 0, (R - 1.1) / 2, 0); m.scale.z = 0.35; m.receiveShadow = true; }
  const agy = put(forog, new Mesh(new CylinderGeometry(1.75, 1.9, 0.5, 48), agM), 0, 0, HATUL + 0.35); agy.rotation.x = Math.PI / 2;
  rim(forog, MENTA2, 0, 0, HATUL + 0.62, 1.5, 0.09);
  { // Az elrejtett pecsét a dob közepén.
    const p = lcd(forog, 2.3, 0.8, 0, 0, HATUL + 0.66, 0); p.mesh.rotation.z = 0.2;
    p.draw('selejt', (c, w, h) => { c.strokeStyle = c.fillStyle = '#c8705f'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); c.font = `900 ${h * 0.72}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SELEJT', w / 2, h * 0.56); });
  }
  { // Lyukak a falon és a hátlapon.
    const lyukM = new MeshBasicMaterial({ color: '#8fb8b4', side: DoubleSide, transparent: true, opacity: 0.75 }), n = 30 * 3, m4 = new Matrix4(), r1 = new Matrix4();
    const falon = put(forog, new InstancedMesh(new CircleGeometry(0.16, 14).rotateX(-Math.PI / 2), lyukM, n)), hatul = put(forog, new InstancedMesh(new CircleGeometry(0.15, 14), lyukM, 48));
    for (let i = 0; i < n; i++) { const a = (i % 30) / 30 * Math.PI * 2 + (i >= 30 && i < 60 ? 0.105 : 0); falon.setMatrixAt(i, m4.makeRotationZ(a).multiply(r1.makeTranslation(0, -R + 0.01, -0.6 - Math.floor(i / 30) * 1.3))); }
    for (let i = 0; i < 48; i++) { const a = (i + 0.5) / 48 * Math.PI * 2; hatul.setMatrixAt(i, m4.makeTranslation(Math.sin(a) * (i % 2 ? 5.2 : 4.4), Math.cos(a) * (i % 2 ? 5.2 : 4.4), HATUL + 0.02)); }
  }
  // Fogazott perem elöl, közvetlenül a talpak vonalán: a legközelebbi mozgó jel.
  const fogM = [enamel('#f7fcfa'), enamel('#9ccfc0').clone()];
  for (let i = 0; i < 36; i++) { const m = put(forog, new Mesh(new RingGeometry(R + 0.02, R + 0.42, 6, 1, i / 36 * Math.PI * 2, Math.PI / 18), fogM[i % 2]), 0, 0, ELOL); m.receiveShadow = true; }
  // Bordák: a 2. szakasztól emelkednek ki a falból.
  const bordak = [0, 1, 2].map((i) => {
    const g = put(forog, new Group()); g.rotation.z = i * Math.PI * 2 / 3;
    const m = put(g, new Mesh(new CapsuleGeometry(0.5, ELOL - HATUL - 1.2, 8, 20), enamel('#7fa9c9')), 0, -R, (ELOL + HATUL) / 2 + 0.1); m.rotation.x = Math.PI / 2; m.scale.set(1.05, 1, 1.75); m.castShadow = true; m.receiveShadow = true;
    return m;
  });
  // Suhanó csíkok, amíg pörög.
  const csikM = jel('#ffffff', 0), csikok = Array.from({ length: 7 }, (_, i) => put(dobG, new Mesh(new RingGeometry(2.2 + i * 0.52, 2.28 + i * 0.52, 40, 1, i * 2.2, 1.1 + (i % 3) * 0.35), csikM), 0, 0, HATUL + 1 + i * 0.3));

  // --------------------------------------------------------------- a víz
  const vizG = new CylinderGeometry(R - 0.02, R - 0.02, ELOL - HATUL - 0.25, 72).rotateX(Math.PI / 2), viz = folyadek(vizG, VIZSZIN, { atlatszo: 0.62, hullam: 0.012, buborek: 9, meniszkusz: 0.018 });
  put(dobG, viz.mesh, 0, 0, (ELOL + HATUL) / 2 + 0.05); viz.mesh.renderOrder = 6; viz.mesh.visible = false; (viz.mesh.material as { depthWrite: boolean }).depthWrite = false;
  const hab = Array.from({ length: 22 }, (_, i) => { const o = oval(dobG, i % 4 ? '#ffffff' : '#e3f5f7', 0, 0, 0, 0.3); o.castShadow = false; return { o, u: (i + 0.5) / 22 * 2 - 1, z: [0.72, 0.35, 0.6][i % 3], r: 0.26 + 0.2 * ((i * 7) % 5) / 4 }; });
  const ido = { value: 0 }, bubM = buborekanyag('#cfeff2', ido), bub = Array.from({ length: 16 }, (_, i) => { const m = put(dobG, new Mesh(gombG, bubM)); m.renderOrder = 4; return { m, x: Math.sin(i * 7.7) * 4.6, f: i * 0.173, r: 0.12 + 0.16 * ((i * 5) % 7) / 6 }; });

  // --------------------------------------------------------------- csapdák
  const zoknik = Array.from({ length: 6 }, () => zokniModell(dobG)), ruha = COLORS.map(() => zokniModell(dobG));
  const magnes = put(dobG, new Group());
  {
    const m = enamel(SZIN.sotet), iv = put(magnes, new Mesh(new TorusGeometry(0.85, 0.34, 14, 30, Math.PI), m), 0, 0, 0); iv.castShadow = true;
    for (const o of [-1, 1]) { box(magnes, SZIN.sotet, o * 0.85, -0.3, 0, 0.68, 0.75, 0.62, 0.12); box(magnes, white, o * 0.85, -0.85, 0, 0.72, 0.42, 0.66, 0.1); }
    oval(magnes, SZIN.fem2, 0, 1.15, 0, 0.35, 0.3, 0.35);
  }
  const sugarM = jel('#7fc4f0', 0.2), sugar = put(dobG, new Mesh(new PlaneGeometry(MAGNES_R * 2, 1), sugarM), 0, 0, -1.9), szelM = jel(SZIN.sotet, 0.6), szelek = [-1, 1].map(() => put(dobG, new Mesh(new PlaneGeometry(0.09, 1), szelM), 0, 0, -1.85));
  const huzM = jel('#ffffff', 0.7), huz = Array.from({ length: 5 }, () => { const n = put(dobG, new Mesh(nyilG, huzM)); n.rotation.z = Math.PI / 2; return n; });
  const ragok = Array.from({ length: 4 }, () => { const g = put(dobG, new Group()), t = put(g, new Group(), 0, -R, -0.4), k = ragacs(t, RAGACS_R); t.scale.set(1, 2.6, 1); return { id: -1, g, k, csepp: oval(dobG, SZIN.rago, 0, 0, -0.4, 0.42, 0.62, 0.42) }; });
  const tasak = tasakKellek(dobG), tasakUdvar = put(dobG, new Mesh(new RingGeometry(1.15, 1.36, 40), jel(SZIN.sziv, 0.9)));

  // --------------------------------------------- célkeresztek: hová érkezik, aki zuhan
  const ivG = new RingGeometry(R - 0.06, R + 0.44, 20, 1, -Math.PI / 2 - (TALAL + 0.15) / R, 2 * (TALAL + 0.15) / R), ziv = new RingGeometry(R - 0.06, R + 0.44, 20, 1, -Math.PI / 2 - ZOKNI_TALAL / R, 2 * ZOKNI_TALAL / R), pottyG = new CircleGeometry(0.13, 14);
  const celkereszt = (color: string, g: RingGeometry) => {
    const m = jel(color, 1), sz = jel('#ffffff', 1), iv = put(dobG, new Mesh(g, m), 0, 0, ELOL + 0.05), nyil = put(dobG, new Mesh(nyilG, m)), pont = Array.from({ length: 9 }, () => put(dobG, new Mesh(pottyG, m)));
    const alap = put(dobG, new Mesh(nyilG, sz)); alap.scale.setScalar(1.05);
    for (const o of [iv, nyil, ...pont]) o.renderOrder = 8; alap.renderOrder = 7;
    const el = () => { iv.visible = nyil.visible = alap.visible = false; for (const p of pont) p.visible = false; };
    el();
    return {
      el,
      /** Innen ide esik. `ero`: 0-1, mennyire biztos. */
      mutat(x: number, y: number, vx: number, vy: number, lx: number, ly: number, t: number, ero: number, time: number) {
        const a = szog(lx, ly);
        m.opacity = 0.45 + 0.55 * ero; sz.opacity = m.opacity;
        iv.visible = nyil.visible = alap.visible = true; iv.rotation.z = a; iv.scale.setScalar(1 + 0.012 * Math.sin(time * 16) * ero);
        const fel = 0.75 + 0.22 * Math.abs(Math.sin(time * 8)), d = 1 - (fel + 0.3) / R;
        for (const n of [nyil, alap]) { n.position.set(lx * R / Math.hypot(lx, ly) * d, ly * R / Math.hypot(lx, ly) * d, 0.7); n.rotation.z = a - Math.PI / 2; }
        nyil.position.z = 0.72; nyil.scale.setScalar(0.8);
        pont.forEach((p, i) => { const u = (i + 1 + (time * 1.5) % 1) / 10 * t; p.visible = u < t * 0.93; p.position.set(x + vx * u, y + vy * u - 13 * u * u, 0.6); p.scale.setScalar(0.7 + 0.5 * (i / 9)); });
      },
    };
  };
  const celok = COLORS.map((c) => celkereszt(c, ivG)), zcelok = zoknik.map(() => celkereszt(SZIN.sotet, ziv));

  // ------------------------------------------------------------- játékosok
  const cimkek = eletCimkek(dobG, shot.pitch); for (const c of cimkek) { (c.mesh.material as MeshBasicMaterial).depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.8); }
  const csontok = COLORS.map((c) => csontvaz(dobG, c)), kedv = new Kedv(COLORS.length);
  // Vascipő: izzó talp, és mellette hat pötty a gép peremén. Fogyva villog.
  const talpak = COLORS.map(() => { const m = new Mesh(new CapsuleGeometry(0.13, 0.95, 6, 12).rotateZ(Math.PI / 2), new MeshBasicMaterial({ toneMapped: false })); dobG.add(m); return m; });
  const potty = COLORS.map(() => Array.from({ length: 6 }, () => { const m = put(dobG, new Mesh(new CircleGeometry(0.115, 14), new MeshBasicMaterial({ toneMapped: false })), 0, 0, 1.2); m.renderOrder = 29; return m; }));
  // Koszos: legyek körözik, őt keresi a gép.
  const legyek = COLORS.map(() => Array.from({ length: 3 }, () => { const g = put(dobG, new Group()); oval(g, SZIN.sotet, 0, 0, 0, 0.1); for (const o of [-1, 1]) oval(g, white, o * 0.09, 0.09, 0, 0.09, 0.05, 0.03); return g; }));

  const loccs = new Zapor(110, 'csepp', 0.45); dobG.add(loccs.mesh);
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const px = COLORS.map(() => 0), py = COLORS.map(() => 0), fel = COLORS.map(() => 0), volt = COLORS.map(() => false), bent = COLORS.map(() => false), cx = COLORS.map(() => 0), cy = COLORS.map(() => 0), csucs = COLORS.map(() => 0), eltol = COLORS.map(() => 0);
  const zx = new Map<number, { x: number; y: number }>();
  let lampa: HemisphereLight | null = null;
  let elso = true, fi = 0, remeg = 0, zoom = 0, tarcsaA = -0.95, magX = 0, magY = 9, allt = 0;

  function reset() { elso = true; remeg = zoom = 0; volt.fill(false); for (const z of zoknik) z.id = -1; for (const r of ragok) r.id = -1; zx.clear(); kedv.reset(); loccs.clear(); }
  const csobban = (x: number, db: number, ero: number) => { const y = -R + 0.3; loccs.burst(x, y + 1, 0.3, db, VIZSZIN, ero * 0.5, 0.2, y, 1.6); loccs.burst(x, y + 1, 0.3, db >> 1, '#ffffff', ero * 0.4, 0.16, y, 1.8); };

  return {
    root, shot, background: FAL, shadows: true, reset,
    handle(e: WorldEvent, { particles }: ViewContext) {
      const i = e.slot;
      if (e.type === 'cue' && e.cue === 'dobb') remeg = Math.max(remeg, 0.5);
      if (i < 0 || !volt[i]) return;
      const x = px[i], y = py[i] + R;
      if (e.type === 'hit') { particles.burst(x, y, 0.6, 14, COLORS[i], 6); remeg = Math.max(remeg, 0.28); }
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(x, y, 0.6, 16, SZIN.sziv, 6); particles.burst(x, y, 0.6, 10, '#ffffff', 7); }
      else if (e.type === 'safe' && e.cue === 'pukk') { particles.burst(x, y - 1, 0.6, 14, '#ffffff', 8); remeg = Math.max(remeg, 0.36); }
      else if (e.type === 'drop') particles.dust(x, Math.max(0, y - DEREK), 0.2, 9, 4);
      else if (e.type === 'grab') particles.burst(x + Math.sin(fel[i]) * DEREK, y - Math.cos(fel[i]) * DEREK, 0.5, 5, e.cue ? SZIN.rago : '#d9fff0', 3);
    },
    update(s, { poses, figures, time, dt, particles }) {
      const t = s.mosas;
      if (!t) return;
      if (elso && !lampa) {
        // Gyors módban nincs tükröződő szoba, ami derítene: egy plusz derítőfény pótolja, hogy ne legyen sötétebb a kép.
        let sc: Object3D = root; while (sc.parent) sc = sc.parent;
        lampa = new HemisphereLight('#ffffff', '#efe6e4', (sc as Scene).environment ? 0 : 1.5); if (lampa.intensity) root.add(lampa);
      }
      const puha = (k: number) => (elso ? 1 : 1 - Math.exp(-k * dt)), all = t.mod === 'csend', porog = t.mod === 'porog' || (t.mod === 'fel' && t.k < 0.6), vege = s.phase === 'vege';
      loccs.update(all ? 0 : dt); ido.value = time;

      // -------------------------------------------------------- a gép
      fi += t.w * dt; fi += kul(t.fi, fi) * puha(18);
      forog.rotation.z = fi;
      const k = t.szakasz - 1, lassan = elso ? 1 : 1 - Math.exp(-2.6 * dt);
      falM.color.lerp(DOBSZIN[k], lassan); hatM.color.lerp(HATSZIN[k], lassan); fogM[1].color.lerp(FOGSZIN[k], lassan);
      for (const b of bordak) b.position.y = -R - 0.95 + 0.95 * t.borda + (BORDA_H - 0.95);
      const gyors = clamp01((Math.abs(t.w) - 1) / 1.6);
      csikM.opacity += (0.5 * gyors - csikM.opacity) * puha(6);
      csikok.forEach((c, i) => { c.visible = csikM.opacity > 0.02; c.rotation.z += Math.sign(t.w) * (4 + i * 0.7) * dt * (all ? 0 : 1); });
      tarcsaA += ((k - 1) * 0.95 - tarcsaA) * puha(5); tarcsa.rotation.z = -tarcsaA;
      const ut = t.mod === 'porog' ? Math.ceil(t.k / 0.7) : t.mod === 'fel' ? 3 : 0;
      lampak.forEach((l, i) => l.material.color.set(t.mod === 'fel' ? (Math.sin(time * 18) > 0 ? '#ffb347' : '#6b5a48') : all ? '#ff4d42' : ut > i ? '#ffb347' : '#42555f'));
      // A nyilak a forgás irányába futnak, irányváltás előtt villogva átfordulnak.
      const ford = t.fordul > 0, ir = Math.sign(t.w || 1) * (ford && Math.sin(time * 14) > 0 ? -1 : 1);
      nyilM.color.set(ford ? '#f0823c' : porog ? '#f0a565' : MENTA2);
      nyilak.forEach((n) => { n.scale.set(ir * (ford ? 1.15 : 0.85), ford ? 1.15 : 0.85, 1); });
      const raz = porog && !csend ? 0.05 + 0.05 * gyors : 0;
      for (const u of ugral) u.o.position.y = u.y + (porog ? 0.22 * Math.abs(Math.sin(time * 19 + u.f)) : 0);

      // --------------------------------------------------------- víz, hab, buborék
      const h = t.viz?.h ?? 0, jon = t.viz && t.viz.k > 0 ? 1 - t.viz.k / JELZES.viz : 0, szint = -R + h;
      viz.mesh.visible = h > 0.05;
      if (viz.mesh.visible) viz.allit(0, R + szint, 0, 0.03 * Math.sin(time * 2.2) - t.w * 0.05, 0, R, time);
      const felsz = Math.max(h, 0.75 * smooth(jon)), fsz = Math.sqrt(Math.max(0, R * R - (R - felsz) ** 2)) - 0.25;
      for (const b of hab) {
        b.o.visible = felsz > 0.08;
        if (!b.o.visible) continue;
        const x = b.u * fsz + 0.12 * Math.sin(time * 2 + b.u * 9), alja = -Math.sqrt(Math.max(0, (R - 0.2) ** 2 - x * x)), y = h > 0.1 ? Math.max(alja, szint) : alja;
        b.o.position.set(x, y + 0.06 * Math.sin(time * 3 + b.u * 14), b.z); b.o.scale.setScalar(b.r * (h > 0.1 ? 1 : 0.4 + smooth(jon) * 0.6 + 0.12 * Math.sin(time * 11 + b.u * 20)));
      }
      for (const b of bub) { const u = (time * 0.11 + b.f) % 1; b.m.visible = t.szakasz < 3 || !!t.viz; b.m.position.set(b.x * (0.8 + 0.2 * Math.sin(u * 7 + b.f * 9)), -R * 0.86 + u * R * 1.7, -3.2 + 2 * Math.sin(b.f * 30)); b.m.scale.setScalar(b.r * Math.min(1, u * 8, (1 - u) * 14)); if (Math.hypot(b.m.position.x, b.m.position.y) > R - 0.4) b.m.visible = false; }

      // --------------------------------------------------------------- zoknik
      const zuj = parosit(zoknik, t.zoknik, (o, z) => { o.szog = z.f ? szog(z.x, z.y) : 0; zx.set(z.id, { x: z.x, y: z.y }); });
      if (zx.size > 12) zx.clear();
      zuj.forEach((z: Zokni | undefined, n) => {
        const o = zoknik[n], c = zcelok[n];
        o.node.visible = !!z; c.el();
        if (!z) return;
        let q = zx.get(z.id); if (!q) zx.set(z.id, q = { x: z.x, y: z.y });
        if (!all) { q.x += z.vx * dt; q.y += z.vy * dt; }
        q.x += (z.x - q.x) * puha(26); q.y += (z.y - q.y) * puha(26);
        o.alap.color.set(z.by < 0 ? ZOKNI : COLORS[z.by]);
        const a = szog(q.x, q.y), log = z.k > 0, be = log ? smooth((JELZES.zokni - z.k) / 0.35) : 1;
        // Fent a szára lóg ki a lyukból, zuhanva lobog, a falon laposan fekszik.
        const cel = log ? 0.25 * Math.sin(time * 9) + (z.k < JELZES.zar ? 0.12 * Math.sin(time * 46) : 0) : z.f ? a : Math.sin(time * 13) * 0.35;
        o.szog += kul(cel, o.szog) * puha(log ? 30 : 14);
        o.node.rotation.z = o.szog + (log ? Math.PI : 0);
        o.node.position.set(q.x, q.y + (log ? (1 - be) * 1.6 : 0), -0.55); o.node.scale.setScalar(0.94);
        const lap = z.f ? 0.62 : log ? 1 + 0.12 * Math.sin(time * 9) : 1.15;
        o.test.scale.y += (lap - o.test.scale.y) * puha(16); o.test.scale.x = 1 / Math.sqrt(o.test.scale.y); o.test.position.y = z.f ? -0.28 : 0;
        const emelkedik = z.f && Math.abs(a) > 1.6 && a * t.w > 0 && !porog;
        if (log || !z.f || emelkedik || (all && q.y > 0)) {
          const l = leeres(q.x, q.y, log || all ? 0 : z.vx, log || all || z.f ? 0 : z.vy, R - ZOKNI_R);
          c.mutat(q.x, q.y, log || all ? 0 : z.vx, log || z.f || all ? 0 : z.vy, l.x, l.y, l.t, emelkedik ? 0.35 : log && z.k > JELZES.zar ? 0.55 : 1, time);
        }
      });

      // -------------------------------------------------------------- mágnes
      const m = t.magnes, be = m && m.k <= 0;
      if (m) { if (magY > 8) magX = m.x; magX += (m.x - magX) * puha(20); }
      magY += ((m && m.k > -0.95 ? Math.sqrt(R * R - magX * magX) - 1.15 : 9.5) - magY) * puha(m ? 12 : 6);
      magnes.visible = magY < 9; magnes.position.set(magX, magY, -0.5);
      const zart = !!m && m.k <= JELZES.zar && m.k > 0;
      magnes.rotation.z = m && m.k > 0 ? 0.1 * Math.sin(time * (zart ? 44 : 12)) : 0; magnes.scale.setScalar(be ? 1.18 : 1);
      const lat = !!m && m.k > -0.75, hh = 2 * Math.sqrt(Math.max(1, R * R - magX * magX));
      sugar.visible = lat; for (const [i, o] of szelek.entries()) { o.visible = lat; o.position.x = magX + (i ? 1 : -1) * MAGNES_R; o.scale.y = hh; }
      sugar.position.x = magX; sugar.scale.y = hh; sugarM.opacity = be ? 0.62 : zart ? 0.3 + 0.12 * Math.sin(time * 40) : 0.16; sugarM.color.set(be ? '#e4f6ff' : '#5e9fd0'); szelM.opacity = zart || be ? 0.85 : 0.35;
      huz.forEach((n, i) => { const u = (i / 5 + time * (be ? 3 : 0.8)) % 1; n.visible = lat; n.position.set(magX, -hh / 2 + 0.6 + u * (hh - 2.6), -1.8); n.scale.setScalar(be ? 1.1 : 0.75); }); huzM.opacity = zart || be ? 0.95 : 0.55;

      // -------------------------------------------------------- rágó és tasak
      parosit(ragok, t.ragacs).forEach((q, n) => {
        const o = ragok[n];
        o.g.visible = !!q; o.csepp.visible = !!q && q.k > 0;
        o.k.mutat(!!q && q.k <= 0, 0, 0, 0, q ? -q.k : 0, q ? 1 - smooth((-q.k - 10.2) / 0.8) : 1);
        if (!q) return;
        o.g.rotation.z = q.a;
        // Fentről lassan megnyúlva csöppen le.
        const u = clamp01(1 - q.k / JELZES.ragacs), x = Math.sin(q.a) * (R - 0.3), also = -Math.cos(q.a) * R + 0.4, felso = Math.sqrt(R * R - x * x) - 0.6;
        o.csepp.position.set(x, felso + (also - felso) * u * u, -0.4); o.csepp.scale.set(0.5 - 0.1 * u, 0.55 + 0.6 * u, 0.5 - 0.1 * u);
      });
      const f = t.tasak, ty = f ? Math.sqrt((R - 0.9) ** 2 - f.x * f.x) : 0, tb = f ? 1 - Math.exp(-7 * f.t) * Math.cos(14 * f.t) : 0;
      tasak.mutat(!!f, f?.x ?? 0, ty - 0.95, 0.1, time); tasak.gyuru.visible = false; tasak.node.scale.setScalar(Math.max(0.01, tb));
      tasakUdvar.visible = !!f; if (f) { tasakUdvar.position.set(f.x, ty, 0); tasakUdvar.scale.setScalar((1 + 0.08 * Math.sin(time * 9)) * Math.max(0.01, tb)); }

      // ------------------------------------------------------------ játékosok
      const n = figures.reduce((m, f) => m + (f.out ? 0 : 1), 0), nagy = MERET / playerScale('donto', n);
      poses.forEach((p, i) => {
        const f = figures[i], el = s.lives[i], cs = csontok[i], ru = ruha[i], cimke = cimkek[i], talp = talpak[i];
        cs.node.visible = ru.node.visible = cimke.mesh.visible = talp.visible = csipesz[i].visible = false;
        for (const o of potty[i]) o.visible = false;
        for (const o of legyek[i]) o.visible = false;
        celok[i].el();
        p.clip = null; p.floor = null;
        if (!f || f.out || el < 0) { volt[i] = false; return; }
        p.node.rotation.order = 'ZYX'; p.node.rotation.x = 0;
        const baj = t.baj[i], ota = t.ota[i];
        if (el === 0 && !(ota < 1 && baj)) {
          // Kiterítve: a szárítókötélen lóg, csipesszel a fején.
          const x = ZSINOR.x(i), be = smooth((ota - 1) / 0.5), y = ZSINOR.y - 2.25 * MERET + 5 * (1 - be), leng = 0.07 * Math.sin(time * 1.7 + i * 2) + 0.35 * reng(ota - 1.4, 7, 1.2);
          p.node.position.set(x + Math.sin(leng) * 2.2, y, 0.4); p.node.rotation.set(0, 0.15 * Math.sin(time * 0.8 + i), leng, 'ZYX'); p.node.scale.multiplyScalar(nagy);
          csipesz[i].visible = be > 0.9; volt[i] = false;
          const nevet = t.baj.some((b, j) => b && s.lives[j] > 0 && t.ota[j] < 1.3) || vege;
          p.clip = kedv.valt(i, nevet ? 'Laugh' : ota < 4 ? 'Sad' : 'Idle', dt, 6);
          return;
        }
        // Saját simítás: a figura síkban repül, a falon viszont a körívre illeszkedik. Sehol nincs körbeforduló ívhossz.
        const tx = f.x, tyy = f.y - R + DEREK;
        if (!volt[i] || Math.hypot(tx - px[i], tyy - py[i]) > 2.4) { px[i] = tx; py[i] = tyy; if (!volt[i]) fel[i] = f.air ? 0 : szog(tx, tyy); volt[i] = true; }
        else { px[i] += f.vx * dt; py[i] += f.vy * dt; const q = puha(28); px[i] += (tx - px[i]) * q; py[i] += (tyy - py[i]) * q; }
        if (!f.air && el > 0) { const d = Math.hypot(px[i], py[i]) || 1; px[i] *= PALYA / d; py[i] *= PALYA / d; }
        const a = szog(px[i], py[i]), magnesen = baj === 'mag' && ota < 0.75, fogva = t.fog[i] > 0;
        csucs[i] = f.air ? Math.max(csucs[i], py[i]) : py[i];
        // Fordulás: a falon a talpa a falnak áll, zuhanás közben átfordul talpra. A csendben úgy marad, ahogy volt.
        if (!all) fel[i] += kul(f.air ? 0 : a, fel[i]) * puha(f.air ? (magnesen ? 16 : 6.5) : 30);
        const sx = -Math.sin(fel[i]), sy = Math.cos(fel[i]), z = sav(i);
        p.node.position.set(px[i] - sx * DEREK, py[i] + R - sy * DEREK, z);
        p.node.rotation.z = fel[i]; p.node.scale.multiplyScalar(nagy);
        const sebes = Math.hypot(f.vx - (f.air ? 0 : Math.cos(a) * t.w * PALYA), f.vy - (f.air ? 0 : Math.sin(a) * t.w * PALYA)), esik = f.air && f.vy < -3;

        // Mindenki másképp jár.
        let latszik = true;
        if (baj === 'lapos' && ota < 1.4) { const l = lapul(ota); p.node.scale.x *= 1 + (l.x - 1) * 0.85; p.node.scale.z *= l.x; p.node.scale.y *= Math.max(0.24, l.y); }
        if (baj === 'ment' && ota < 2) { const kicsi = ota < 0.15 ? ota / 0.15 : ota < 1.35 ? 1 : 1 - (1 - Math.exp(-8 * (ota - 1.35)) * Math.cos(20 * (ota - 1.35))); p.node.scale.multiplyScalar(1 - 0.58 * kicsi); if (ota < 0.8 && Math.random() < dt * 26) particles.burst(px[i], py[i] + R, 0.5, 1, '#ffffff', 2); }
        if (magnesen) {
          // Átvilágítja az áram: hol ő látszik, hol a csontváza.
          latszik = Math.floor(ota * 13) % 2 === 1; cs.node.visible = !latszik; cs.node.position.set(px[i] - sx * DEREK, py[i] - sy * DEREK, z + 0.2); cs.node.scale.setScalar(MERET * 0.95); cs.integet(ota);
          if (Math.random() < dt * 40) particles.burst(px[i], py[i] + R + 0.6, 0.6, 1, '#ffe45c', 7);
        }
        if (baj === 'zokni' && ota < 1.15) {
          // Beleesett: a zokni szárából csak a lába látszik, tapogatózva botorkál.
          const le = smooth(ota / 0.12), ki = smooth((ota - 0.9) / 0.25), y = 1.45 + 2.2 * ki + 0.6 * (1 - le);
          ru.node.visible = true; ru.node.position.set(px[i] - sx * DEREK + sx * y, py[i] - sy * DEREK + sy * y, z + 0.1);
          ru.node.rotation.z = fel[i] + 0.22 * Math.sin(ota * 17) + ki * 1.5; ru.node.scale.setScalar(1.45 * (1 - 0.6 * ki)); ru.test.scale.set(1.08, 1 + 0.1 * Math.sin(ota * 23), 1.15);
        }
        p.node.visible = latszik;

        const felo = t.magnes && t.magnes.k > 0 && Math.abs(t.magnes.x - px[i]) < MAGNES_R;
        let cel: Clip = s.win.includes(i) ? 'Win' : all ? 'Fear' : f.stunned && baj !== 'lapos' ? 'Dizzy' : esik ? 'Fall' : f.air ? 'Jump' : fogva ? (t.tap[i] < 0.25 ? 'Fear' : 'Idle') : sebes > 1.6 ? 'Run' : felo || t.azik[i] > 0.3 ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
        if (baj === 'lapos' && ota < 0.85) cel = 'Hit';
        p.clip = kedv.valt(i, cel, dt, 0);
        // Védett: halványan villog.
        if (s.ved[i] > 0 && ota > 1.1 && Math.sin(time * 34) > 0.55) p.node.visible = false;
        if (el === 0) return;

        // Izzó vastalp: mutatja, mennyi tapadása van még.
        const tap = t.tap[i], kell = fogva || tap < 0.995, villog = tap < 0.3 && Math.sin(time * (tap < 0.15 ? 42 : 26)) < 0;
        const szin = t.fog[i] === 2 ? RAGO : villog ? CIPO.ures : tap < 0.3 ? CIPO.veg : tap < 0.55 ? CIPO.fogy : CIPO.jo;
        talp.visible = kell && latszik && !(baj === 'lapos' && ota < 0.85); talp.material.color.copy(szin); talp.position.set(px[i] - sx * (DEREK - 0.05), py[i] - sy * (DEREK - 0.05), z + 0.5); talp.rotation.z = fel[i]; talp.scale.setScalar(fogva ? 1.12 : 0.85);

        // Célkereszt: aki fölötted lóg vagy zuhan, annak a színe mutatja, hová érkezik.
        const magasan = f.air ? csucs[i] : py[i], vx = all ? 0 : f.vx, vy = all ? 0 : f.vy;
        if (!porog && !vege && !magnesen && (f.air ? f.vy < 2 : (fogva && Math.abs(a) > 1.75) || (all && py[i] > 0))) {
          const l = leeres(px[i], py[i], vx, vy);
          if (magasan - l.y > HALALOS && l.t > 0.06) celok[i].mutat(px[i], py[i], vx, vy, l.x, l.y, l.t, f.air || all ? 1 : 0.4, time);
        }
        // Koszos: legyek keringenek körülötte, őt keresi a zokni és a mágnes.
        const kosz = clamp01((t.kosz[i] - 0.45) / 0.3);
        legyek[i].forEach((o, j) => { o.visible = kosz > j * 0.33 + 0.05; const w = time * (3.4 + j) + j * 2.1 + i; o.position.set(px[i] + sx * 1.1 + Math.cos(w) * 1.05, py[i] + sy * 1.1 + Math.sin(w * 1.3) * 0.45, z + 0.7 + 0.3 * Math.sin(w)); });
        if (t.azik[i] > 0.05 && Math.random() < dt * 30 * t.azik[i]) particles.burst(px[i], py[i] + R + 0.6, 0.6, 1, '#ffffff', 2.5);
        const merul = !!t.viz && h > 0.5 && py[i] - DEREK * 0.8 < szint;
        if (merul && !bent[i] && f.air && f.vy < -6) csobban(px[i], 22, 10);
        bent[i] = merul;
      });

      // Életszámok: a falon állók talpa alatt, a gép peremén; a repülőké velük megy.
      for (let i = 0; i < 6; i++) eltol[i] = 0;
      for (let pass = 0; pass < 4; pass++) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        if (!volt[i] || !volt[j] || figures[i].air !== figures[j].air || s.lives[i] <= 0 || s.lives[j] <= 0) continue;
        if (figures[i].air) {
          const d = px[i] + eltol[i] - px[j] - eltol[j]; if (Math.abs(py[i] - py[j]) > 1.1) continue;
          const k = Math.max(0, 1.12 - Math.abs(d)) * 0.5 * (d < 0 || (d === 0 && i < j) ? -1 : 1); eltol[i] += k; eltol[j] -= k; continue;
        }
        const d = kul(szog(px[i], py[i]) + eltol[i], szog(px[j], py[j]) + eltol[j]), k = Math.max(0, 0.17 - Math.abs(d)) * 0.5 * (d < 0 || (d === 0 && i < j) ? -1 : 1);
        eltol[i] += k; eltol[j] -= k;
      }
      for (let i = 0; i < 6; i++) {
        if (!volt[i] || s.lives[i] <= 0) continue;
        const a = szog(px[i], py[i]) + eltol[i], repul = figures[i].air, x = repul ? px[i] + eltol[i] + Math.sin(fel[i]) * 1.75 : Math.sin(a) * (R + 1.05), y = repul ? py[i] - Math.cos(fel[i]) * 1.75 : -Math.cos(a) * (R + 1.05);
        const q = cimkek[i].mesh.userData.ott ? puha(24) : 1; cimkek[i].mesh.userData.ott = true;
        cx[i] += (x - cx[i]) * q; cy[i] += (y - cy[i]) * q;
        cimkek[i].mesh.visible = true; cimkek[i].mutat(s.lives[i]); cimkek[i].mesh.position.set(cx[i], cy[i], 1.45);
        const tap = t.tap[i];
        if (!repul && (tap < 0.995 || t.fog[i])) potty[i].forEach((o, j) => {
          const b = szog(cx[i], cy[i]) + (j - 2.5) * 0.043, van = tap * 6 > j, villog = tap < 0.3 && Math.sin(time * 26) < 0;
          o.visible = true; o.position.set(Math.sin(b) * (R + 1.79), -Math.cos(b) * (R + 1.79), 1.32);
          o.material.color.copy(!van || villog ? CIPO.ures : tap < 0.3 ? CIPO.veg : tap < 0.55 ? CIPO.fogy : CIPO.jo);
        });
      }

      // ------------------------------------------------ felirat, kamera, csend
      felirat(vege ? 'TISZTÁRA MOSTA ŐKET!' : all ? '. . .' : t.mod === 'fel' ? 'CENTRIFUGA! FUSS FÖL!' : t.mod === 'porog' ? `LEÁLL: ${Math.max(1, Math.ceil(t.k / 0.7))}` : ford ? 'IRÁNYVÁLTÁS!' : t.tasak ? '+1 ÉLET A DOB TETEJÉN!' : t.viz && t.viz.k > -VIZ.tart ? 'FORRÓ LÚG! FÖL A FALRA!' : ['MOSÁS', 'ÖBLÍTÉS', 'CENTRIFUGA'][k],
        all || ford || t.mod !== 'megy' ? '#ffb347' : t.tasak ? '#ff9fb0' : t.viz ? '#8fe6f0' : '#bff3df');
      allt = all ? allt + dt : 0;
      // A leálláskor a kamera kicsit közelebb hajol, és megáll a remegés is.
      zoom += ((all ? 1 : t.mod === 'potyog' ? 0.5 : 0) - zoom) * puha(all ? 9 : 2.5);
      remeg = Math.max(0, remeg - dt);
      const q = csend || (all && allt > 0.12) ? 0 : remeg * remeg * 1.2 + raz;
      shot.height = KAMERA.height * (1 - 0.035 * zoom); shot.width = shot.height * 16 / 9;
      shot.x = q * Math.sin(time * 71); shot.y = KAMERA.y + 0.24 * zoom + q * Math.sin(time * 83 + 1);
      elso = false;
    },
  };
}
const RAGO = new Color(SZIN.rago);
const gombG = new CapsuleGeometry(1, 0.001, 8, 18);
