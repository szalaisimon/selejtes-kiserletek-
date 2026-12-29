import {
  BackSide, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, enamel, ink, oval, put, rim, white } from '../../asztal.ts';
import { buborekanyag, Kedv } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { lcd } from '../../premium.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { jel, lapul, oszlop, parosit, reng, SZIN } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { alak, CSUSZ, DEREK, DOBAS, FELUL, kul, LABDA, MERET, PALYA, R, szog, TASAK_H, VALT, ZOKNI as ZM, type Targy } from './state.ts';

/** A dob szájának és hátlapjának mélysége, és hogy hol futnak benne a játékosok: mind ugyanazon az íven, csak kicsit egymás mögött. */
const ELOL = 0.9, HATUL = -3.6, sav = (sor: number) => 0.15 - sor * 0.75;
const FAL = '#e3d5de', CSEMPE = '#d6c5d1', GEP = '#f4faf7', MENTA = '#a9d9c8', MENTA2 = '#7fbfae', ZOKNI = '#33465c', CSIK = '#f3e7cf';
/** Szakaszonként a dob színe: menta, hideg kék, felhevült barack. A belseje sima, hogy csak a játékosok látszódjanak benne. */
const DOBSZIN = ['#d5ece4', '#c9e2f0', '#f3d9c9'].map((c) => new Color(c)), HATSZIN = ['#c9e6dc', '#bcd9ea', '#efcdba'].map((c) => new Color(c)), FOGSZIN = ['#74bfa8', '#6fa8d2', SZIN.sotet].map((c) => new Color(c));
const NYIL = { alap: new Color(MENTA2), vigyazz: new Color('#f0893a') };
/** Játék közben a dob tölti ki a képet. A bemelegítés alatt kicsit hátrébb lép, hogy a felirat ne takarja a tetejét. */
const KAMERA = { y: R - 0.2, height: 2 * R + 3.7 }, TANIT = { y: R + 2.15, height: 2 * R + 7.8 };
const ZSINOR = { y: 10.6, x: (i: number) => (i % 2 ? 1 : -1) * (10.15 + (i >> 1) * 1.7) };

/** Egy háló éppen használt anyagának színe: gyenge gépen a színpad egyszerűbb anyagra cseréli, ezért nem az eredetit kell átszínezni. */
const szine = (m: Mesh) => ({ get color(): Color { return (m.material as MeshStandardMaterial).color; } });
const FEHER = new Color('#ffffff');

/** Óriászokni: a talpa az origó körül, a szára fölfelé. Csíkos, két gombszeme van. */
function zokniModell(root: Object3D) {
  const node = put(root, new Group()), test = put(node, new Group());
  const alap = new MeshStandardMaterial({ color: ZOKNI, roughness: 0.8 }), csik = new MeshStandardMaterial({ color: CSIK, roughness: 0.8 });
  const rak = (m: MeshStandardMaterial, x: number, y: number, r: number, h: number, rz = 0) => { const o = put(test, new Mesh(new CapsuleGeometry(r, h, 6, 18), m), x, y, 0); o.rotation.z = rz; o.castShadow = true; return o; };
  const szar = rak(alap, 0, 0.35, 0.56, 1.05); rak(alap, 0.42, -0.38, 0.55, 0.75, Math.PI / 2 - 0.12);
  // Csíkok a száron, fehér sarok, orr és szegély.
  for (const y of [0.15, 0.6]) { const o = put(test, new Mesh(new CylinderGeometry(0.585, 0.585, 0.2, 22), csik), 0, y, 0); o.castShadow = true; }
  const szegely = put(test, new Mesh(new TorusGeometry(0.5, 0.17, 10, 26), csik), 0, 1.22, 0); szegely.rotation.x = Math.PI / 2;
  const orr = put(test, new Mesh(new CapsuleGeometry(0.5, 0.12, 6, 16), csik), 0.98, -0.32, 0); orr.rotation.z = Math.PI / 2;
  for (const o of [-1, 1]) { oval(test, white, 0.02 + o * 0.21, 0.92, 0.5, 0.2, 0.23, 0.12); oval(test, ink, 0.04 + o * 0.21, 0.88, 0.6, 0.09); }
  node.visible = false;
  return { node, test, alap: szine(szar) };
}

/** Mosólabda: gumigolyó kerek bütykökkel és két mérges szemmel. A bütykök mutatják, ahogy gurul, a szeme mindig felénk néz. */
function labdaModell(root: Object3D) {
  const node = put(root, new Group()), forog = put(node, new Group()), gumi = new MeshStandardMaterial({ color: '#f2b233', roughness: 0.45 }), butyok = new MeshStandardMaterial({ color: '#e8842c', roughness: 0.5 });
  put(forog, new Mesh(new SphereGeometry(0.5, 26, 18), gumi)).castShadow = true;
  const g = new SphereGeometry(0.135, 12, 9);
  for (let i = 0; i < 26; i++) { const y = 1 - (i + 0.5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.39996, m = put(forog, new Mesh(g, butyok), Math.cos(a) * r * 0.51, y * 0.51, Math.sin(a) * r * 0.51); m.castShadow = true; }
  for (const o of [-1, 1]) { oval(node, white, o * 0.19, 0.08, 0.53, 0.165, 0.19, 0.1); oval(node, ink, o * 0.17, 0.06, 0.62, 0.075); box(node, ink, o * 0.2, 0.29, 0.6, 0.3, 0.075, 0.08, 0.03).rotation.z = o * 0.42; }
  node.visible = false;
  return { node, forog };
}

const habG = new SphereGeometry(1, 14, 10), habM = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
/** Telt szappandarab: az alja a dob falán, a teteje a dob közepe felé. Habzik körülötte minden, és meg-megcsillan. */
function szappanModell(root: Object3D) {
  const node = put(root, new Group()), test = put(node, new Group()), anyag = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.16, metalness: 0.05 }), vilagos = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 });
  const t = put(test, new Mesh(new RoundedBoxGeometry(1.42, 0.62, 2.7, 5, 0.27), anyag), 0, 0.33, -0.75); t.castShadow = true;
  // Domború pecsét a tetején és az elején, ettől szappan, nem tégla.
  const p = put(test, new Mesh(new RoundedBoxGeometry(0.86, 0.26, 0.16, 3, 0.08), vilagos), 0, 0.34, 0.58); p.castShadow = false;
  put(test, new Mesh(new CapsuleGeometry(0.05, 0.42, 4, 10).rotateZ(Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), -0.22, 0.57, 0.55);
  const hab = Array.from({ length: 9 }, (_, i) => { const m = put(node, new Mesh(habG, habM), (i % 2 ? 1 : -1) * (0.42 + (i * 0.37 % 0.42)), 0.08, 0.62 - (i >> 1) * 0.62); m.userData.r = 0.16 + (i * 7 % 5) * 0.035; return m; });
  const csillan = put(node, new Group(), 0.42, 0.62, 0.72);
  for (let i = 0; i < 2; i++) put(csillan, new Mesh(new PlaneGeometry(0.62, 0.09), jel('#ffffff', 1))).rotation.z = i * Math.PI / 2;
  node.visible = false;
  return { id: -1, node, test, anyag: szine(t), vilagos: szine(p), hab, csillan, th: 0, honnan: 0, land: 9, by: -1 };
}

/** A Nagymosás színpada: óriási elöltöltős mosógép egy mosókonyhában, a kerek ajtón át látjuk a dobot. */
export function mosas(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KAMERA.y, z: 0, width: KAMERA.height * 16 / 9, height: KAMERA.height, pitch: 1.5, fov: 28 };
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
  polc(-12.2, 5, 5.6); polc(12.2, 5, 5.6);
  { const d = ug(put(hatter, new Group(), -13.3, 6.3, -4.8)); box(d, '#a9c9e4', 0, 0, 0, 1.7, 2.3, 1, 0.18); box(d, white, 0, 0.1, 0.45, 1.3, 1.1, 0.16, 0.08); oval(d, MENTA2, 0, 0.15, 0.55, 0.36, 0.36, 0.06); box(d, '#dfeaf2', 0, 1.2, 0, 1.72, 0.2, 1.02, 0.08); }
  { const d = ug(put(hatter, new Group(), -11.1, 6.1, -4.8)); oszlop(d, '#e9b9a8', 0, 0, 0, 0.72, 1.9); oszlop(d, white, 0, 1.15, 0, 0.42, 0.5); const f = rim(d, '#e9b9a8', 0.82, 0.1, 0, 0.42, 0.13); f.scale.set(0.8, 1.2, 1); box(d, white, 0, 0, 0.62, 0.86, 0.8, 0.26, 0.1); }
  { const d = ug(put(hatter, new Group(), 12.1, 5.2, -4.8)); [['#e8b9b4', 0], ['#f0e3bd', 1], ['#b4d3e2', 2]].forEach(([c, n]) => box(d, c as string, (n as number) % 2 * 0.12, 0.35 + (n as number) * 0.62, 0, 2.6, 0.58, 1.5, 0.27)); }
  { const d = ug(put(hatter, new Group(), 14.1, 5.9, -4.8)); oszlop(d, MENTA, 0, 0, 0, 0.55, 1.5); oval(d, white, 0, 0.85, 0, 0.5, 0.3, 0.5); }
  { // Szennyeskosár, kilógó zoknival.
    const d = put(hatter, new Group(), -12.1, 0, -1.6); oszlop(d, '#ecd9b4', 0, 0, 0, 1.9, 3.4); for (const y of [-0.9, 0, 0.9]) rim(d, '#d9c295', 0, y, 0, 1.92, 0.1).rotation.x = Math.PI / 2; rim(d, white, 0, 1.7, 0, 1.9, 0.18).rotation.x = Math.PI / 2;
    oval(d, '#b9cfe6', -0.6, 1.8, 0.2, 1, 0.7, 0.9); oval(d, '#e8bfc0', 0.75, 1.75, 0.1, 0.9, 0.65, 0.8); oval(d, '#f2ead2', 0.1, 2.05, 0.3, 0.8, 0.5, 0.8);
  }
  { // Vasalódeszka vasalóval.
    const d = put(hatter, new Group(), 12.2, 0, -1.6); box(d, '#b4d3e2', 0, 1.5, 0, 5.2, 0.36, 1.5, 0.17); for (const o of [-1, 1]) { const l = oszlop(d, SZIN.fem2, 0, -0.2, 0, 0.12, 4); l.rotation.z = o * 0.62; }
    const v = ug(put(d, new Group(), -0.4, 1.7, 0.1)); box(v, SZIN.fem2, 0, 0.12, 0, 1.9, 0.2, 1, 0.08); box(v, white, -0.1, 0.5, 0, 1.55, 0.6, 0.86, 0.24); const f = rim(v, MENTA2, -0.1, 0.95, 0, 0.42, 0.13); f.scale.y = 0.75;
  }
  // Szárítókötél: a kiesettek ezen lógnak, csipesszel.
  for (const o of [-1, 1]) { const k = oszlop(root, white, o * 12, ZSINOR.y, 0.4, 0.05, 6.4); k.rotation.z = Math.PI / 2; box(root, SZIN.fem2, o * 15, ZSINOR.y, 0.4, 0.3, 0.7, 0.5, 0.1); }
  const csipesz = COLORS.map((c, i) => { const g = put(root, new Group(), ZSINOR.x(i), ZSINOR.y - 0.12, 0.72); for (const o of [-1, 1]) box(g, '#ecd2a2', o * 0.13, -0.08, 0, 0.18, 0.72, 0.24, 0.07).rotation.z = o * 0.1; box(g, c, 0, 0.02, 0.14, 0.42, 0.12, 0.08, 0.03); g.visible = false; return g; });

  // ------------------------------------------------------------- a mosógép
  const gepG = put(root, new Group());
  {
    const s = new Shape(), w = 8.9, a = -3.4, f = 17.6, q = 1.5;
    s.moveTo(-w + q, a); s.lineTo(w - q, a); s.quadraticCurveTo(w, a, w, a + q); s.lineTo(w, f - q); s.quadraticCurveTo(w, f, w - q, f); s.lineTo(-w + q, f); s.quadraticCurveTo(-w, f, -w, f - q); s.lineTo(-w, a + q); s.quadraticCurveTo(-w, a, -w + q, a);
    const l = new Path(); l.absarc(0, R, R + 0.36, 0, Math.PI * 2, true); s.holes.push(l);
    put(gepG, new Mesh(new ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.22, bevelSegments: 4, curveSegments: 48 }), enamel(GEP)), 0, 0, 0.35).receiveShadow = true;
    box(gepG, '#dcebe5', 0, 7, -5, 17.4, 20, 1, 0.3).castShadow = false;
  }
  rim(gepG, MENTA, 0, R, 1.12, R + 1.5, 0.13); rim(gepG, white, 0, R, 1.02, R + 0.42, 0.14);
  put(gepG, new Mesh(new RingGeometry(R + 0.42, R + 1.48, 96), enamel('#e4f1ec')), 0, R, 1.11).receiveShadow = true;
  for (const y of [-1.3, 1.3]) box(gepG, SZIN.fem2, -R - 1.75, R + y, 1.2, 0.45, 1, 0.5, 0.15);
  box(gepG, MENTA2, R + 1.8, R, 1.3, 0.5, 2.2, 0.6, 0.22);
  // Fölül a mosószeres fiók és a programtárcsa, a sarkokban.
  box(gepG, white, -7.2, 13.7, 1.2, 2.3, 1.2, 0.3, 0.2); box(gepG, MENTA2, -7.2, 13.45, 1.38, 1.1, 0.2, 0.14, 0.07);
  const tarcsa = put(gepG, new Group(), 7.3, 13.6, 1.3); oval(tarcsa, white, 0, 0, 0, 0.72, 0.72, 0.3); box(tarcsa, ink, 0, 0.34, 0.27, 0.13, 0.55, 0.12, 0.05);
  for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.95; oval(gepG, [MENTA2, '#8bbcdc', '#e79a78'][i], 7.3 + Math.sin(a) * 0.98, 13.6 + Math.cos(a) * 0.9, 1.22, 0.13, 0.13, 0.08); }
  { // Az elrejtett pecsét a gép sarkában.
    const p = lcd(gepG, 2, 0.7, 7.5, 12.1, 1.1, 0); p.mesh.rotation.z = 0.12;
    p.draw('selejt', (c, w, h) => { c.strokeStyle = c.fillStyle = '#c8705f'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); c.font = `900 ${h * 0.72}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SELEJT', w / 2, h * 0.56); });
  }

  // ---------------------------------------------------------------- a dob
  const forog = put(dobG, new Group());
  const falM = new MeshStandardMaterial({ color: DOBSZIN[0].clone(), roughness: 0.42, metalness: 0.1, side: BackSide }), hatM = new MeshStandardMaterial({ color: HATSZIN[0].clone(), roughness: 0.6 });
  const fal = put(dobG, new Mesh(new CylinderGeometry(R + 0.03, R + 0.03, ELOL - HATUL, 96, 1, true), falM), 0, 0, (ELOL + HATUL) / 2); fal.rotation.x = Math.PI / 2; fal.receiveShadow = true;
  const hatlap = put(dobG, new Mesh(new CircleGeometry(R + 0.05, 72), hatM), 0, 0, HATUL); hatlap.receiveShadow = true;
  // A forgást csak a perem mutatja: fogak elöl, a talpak vonalán, és halvány bordázat a falon. Középen nincs mozgó minta.
  const fogM = [enamel('#f7fcfa'), enamel('#74bfa8').clone()], bordaM = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, transparent: true, opacity: 0.85 });
  const fogak: Mesh[] = [];
  for (let i = 0; i < 24; i++) {
    fogak[i] = put(forog, new Mesh(new RingGeometry(R + 0.02, R + 0.36, 8, 1, i / 24 * Math.PI * 2, Math.PI / 12), fogM[i % 2]), 0, 0, ELOL);
    if (i % 2) continue;
    const g = put(forog, new Group()); g.rotation.z = i / 24 * Math.PI * 2;
    const m = put(g, new Mesh(new PlaneGeometry(0.34, ELOL - HATUL - 0.5), bordaM), 0, -R + 0.02, (ELOL + HATUL) / 2); m.rotation.x = -Math.PI / 2;
  }
  const falSzin = szine(fal), hatSzin = szine(hatlap), fogSzin = szine(fogak[1]);
  // Suhanó csíkok, amíg pörög.
  const csikM = jel('#ffffff', 0), csikok = Array.from({ length: 4 }, (_, i) => put(dobG, new Mesh(new RingGeometry(R - 0.5 - i * 0.42, R - 0.38 - i * 0.42, 40, 1, i * 1.7, 1.3 + (i % 2) * 0.5), csikM), 0, 0, HATUL + 0.5));
  // Nyilak a gép két alsó sarkában és egy nagy, halvány köríves nyíl a dob hátlapján: merre forog. Irányváltás előtt ezek villognak.
  const nyilG = new ShapeGeometry(new Shape([[-0.5, 0.62], [0.12, 0], [-0.5, -0.62], [-0.06, -0.62], [0.56, 0], [-0.06, 0.62]].map(([x, y]) => ({ x, y }) as never))), nyilM = jel(MENTA2, 1);
  const nyilak = Array.from({ length: 6 }, (_, i) => { const al = (i < 3 ? 0.72 : -0.72) + (i % 3 - 1) * 0.1, n = put(dobG, new Mesh(nyilG, nyilM), Math.sin(al) * (R + 2.2), -Math.cos(al) * (R + 2.2), 1.13); n.rotation.z = al; return n; });
  const korM = jel('#ffffff', 0.35), korNyil = put(dobG, new Group(), 0, 0, HATUL + 0.12);
  for (const o of [0, Math.PI]) {
    put(korNyil, new Mesh(new RingGeometry(2.35, 2.85, 40, 1, o + 0.25, 2.1), korM));
    const h = put(korNyil, new Mesh(new CircleGeometry(0.72, 3), korM), Math.cos(o + 2.5) * 2.6, Math.sin(o + 2.5) * 2.6, 0); h.rotation.z = o + 2.5 + Math.PI / 2;
  }

  // ------------------------------------------------- ami a falon utazik
  const zokni = zokniModell(dobG), ruha = COLORS.map((c) => { const z = zokniModell(dobG); z.alap.color.set(c); return z; });
  const szappanok = Array.from({ length: 6 }, () => szappanModell(dobG));
  // A labda árnyéka a falon: repülés közben oda kerül, ahová le fog esni.
  const labda = labdaModell(dobG), celM = jel(ink, 0.3), celpont = put(dobG, new Mesh(new CircleGeometry(1, 28), celM)); celpont.visible = false;
  const ido = { value: 0 }, tasak = put(dobG, new Group()), gomb = new SphereGeometry(1, 28, 20);
  box(tasak, white, 0, 0, 0, 0.86, 1, 0.42, 0.17); box(tasak, SZIN.sziv, 0, 0, 0.2, 0.58, 0.2, 0.08, 0.03); box(tasak, SZIN.sziv, 0, 0, 0.2, 0.2, 0.58, 0.08, 0.03);
  const tasakBub = put(tasak, new Mesh(gomb, buborekanyag('#ff9fb2', ido))); tasakBub.scale.setScalar(0.98); tasakBub.renderOrder = 6; tasak.visible = false;
  // Pár lassan szálló szappanbuborék a játékosok mögött.
  const buborekok = Array.from({ length: 7 }, (_, i) => { const m = put(dobG, new Mesh(gomb, buborekanyag(['#bfe6ff', '#ffd9ec', '#d6f5e4'][i % 3], ido))); m.renderOrder = 3; return m; });

  // ------------------------------------------------------------- játékosok
  const gyuruG = new RingGeometry(0.88, 1, 48);
  const cimkek = eletCimkek(dobG, 0); for (const c of cimkek) { (c.mesh.material as MeshBasicMaterial).depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.8); }
  const kedv = new Kedv(COLORS.length);
  // Kis szappan az életszám mellett: így nő az új, és ha kész, dobható.
  const kisG = (() => { const g = new Shape(), a = 0.27, b = 0.17, q = 0.09; g.moveTo(-a + q, -b); g.lineTo(a - q, -b); g.quadraticCurveTo(a, -b, a, -b + q); g.lineTo(a, b - q); g.quadraticCurveTo(a, b, a - q, b); g.lineTo(-a + q, b); g.quadraticCurveTo(-a, b, -a, b - q); g.lineTo(-a, -b + q); g.quadraticCurveTo(-a, -b, -a + q, -b); return new ShapeGeometry(g, 5); })();
  const keszlet = COLORS.map((c) => { const g = put(dobG, new Group()), h = put(g, new Mesh(kisG, jel(ink, 1))), e = put(g, new Mesh(kisG, jel(c, 1)), 0, 0, 0.01), f = put(g, new Mesh(kisG, jel('#ffffff', 0.9)), -0.06, 0.05, 0.02); h.scale.set(1.3, 1.45, 0.1); e.scale.set(1, 1, 0.1); f.scale.set(0.35, 0.28, 0.1); [h, e, f].forEach((m, n) => { m.material.depthTest = false; m.renderOrder = 31 + n; }); return { g, e }; });
  // Védetten fehér gyűrű lüktet körülötte; hajszálon múlt ugrásnál kipattan a talpa alól; csúszás közben habszánkó van alatta a szappan színében.
  const vedok = COLORS.map(() => put(dobG, new Mesh(gyuruG, jel('#ffffff', 0.95)))), hajszal = COLORS.map(() => put(dobG, new Mesh(gyuruG, jel('#fff3b0', 1))));
  const szankok = COLORS.map(() => { const g = put(dobG, new Group()), m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 }), t = put(g, new Mesh(new RoundedBoxGeometry(2, 0.34, 1.3, 4, 0.16), m)); t.castShadow = true; for (let i = 0; i < 7; i++) put(g, new Mesh(habG, habM), -1 + i * 0.33, 0.02 + (i % 2) * 0.12, 0.62).scale.setScalar(0.2 + (i % 3) * 0.06); g.visible = false; return { g, m: szine(t) }; });

  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches, nulla = () => COLORS.map(() => 0);
  const px = nulla(), py = nulla(), fel = nulla(), volt = COLORS.map(() => false), cx = nulla(), cy = nulla(), eltol = nulla(), ir = nulla(), fel0 = nulla(), csatt = nulla(), kint = nulla(), pukkan = nulla(), epp = nulla(), bok = nulla(), kesz = nulla(), melyseg = nulla();
  let elso = true, fi = 0, remeg = 0, tanit = 0, tarcsaA = -0.95, zid = -1, zth = 0, tth = 0, tid = -1, termet = 1, fordul = 1, kattan = 0, lx = 0, ly = 0, lott = false, lcsatt = 9, ln = 0;

  function reset() { elso = true; remeg = 0; zid = tid = -1; lott = false; volt.fill(false); csatt.fill(9); kint.fill(9); pukkan.fill(9); epp.fill(9); for (const c of cimkek) c.mesh.userData.ott = false; for (const z of szappanok) { z.id = -1; z.node.visible = false; } kedv.reset(); }
  reset();
  /** Egy pontot a dob falához állít: `th` szögnél, `h` magasan a fal fölött. */
  const allit = (o: Object3D, th: number, h: number, z: number, dol = 0) => { o.position.set(Math.sin(th) * (R - h), -Math.cos(th) * (R - h), z); o.rotation.z = th + dol; };

  return {
    root, shot, background: FAL, shadows: true, reset,
    handle(e: WorldEvent, { particles }: ViewContext) {
      const i = e.slot;
      if (e.type === 'cue' && e.cue === 'ajto') remeg = Math.max(remeg, 0.55);
      if (e.type === 'cue' && e.cue === 'tikk') kattan = 1;
      if (i < 0 || !volt[i]) return;
      const x = px[i], y = py[i] + R;
      if (e.type === 'hit') {
        // A szappan gazdájának színében fröccsen, és az ő életszáma is ugrik egyet: látszik, kié volt.
        particles.burst(x, y - 0.6, 0.8, 14, e.by === undefined ? '#ffffff' : COLORS[e.by], 7); particles.burst(x, y - 0.6, 0.8, 10, '#ffffff', 5);
        remeg = Math.max(remeg, 0.22);
        if (e.by !== undefined && e.by !== i) pukkan[e.by] = 0;
      } else if (e.type === 'safe' && e.cue === 'pont') { particles.burst(x, y, 0.8, 16, SZIN.sziv, 7); particles.burst(x, y, 0.8, 8, '#ffffff', 6); pukkan[i] = 0; }
      else if (e.type === 'safe') { epp[i] = 0; particles.burst(x - Math.sin(-fel[i]) * -DEREK, y - Math.cos(fel[i]) * DEREK, 0.8, 5, '#fff3b0', 5); }
      else if (e.type === 'drop') { particles.burst(x, y - 0.6, 0.8, 14, '#ffffff', 7); remeg = Math.max(remeg, 0.3); }
      else if (e.type === 'land') bok[i] = 1;
    },
    update(s, { poses, figures, time, dt, particles }) {
      const t = s.mosas;
      if (!t) return;
      const puha = (k: number) => (elso ? 1 : 1 - Math.exp(-k * dt)), vege = s.phase === 'vege', lecke = !!s.bemutato && s.bemutato.n < s.bemutato.db, vigyazz = t.mod === 'jelez' || t.mod === 'fek';
      ido.value = time;

      // -------------------------------------------------------- a gép
      fi += t.w * dt; fi += kul(t.fi, fi) * puha(18); forog.rotation.z = fi;
      const k = t.szakasz - 1, lassan = elso ? 1 : 1 - Math.exp(-2.6 * dt);
      falSzin.color.lerp(DOBSZIN[k], lassan); hatSzin.color.lerp(HATSZIN[k], lassan); fogSzin.color.lerp(FOGSZIN[k], lassan);
      csikM.opacity += (0.4 * clamp01((Math.abs(t.w) - 0.95) / 0.5) - csikM.opacity) * puha(5);
      csikok.forEach((c, i) => { c.visible = csikM.opacity > 0.02; c.rotation.z += t.w * (2.4 + i * 0.4) * dt; });
      // Irányváltás: a gomb kattanásonként ugrik, a nyilak villognak, aztán átfordulnak.
      kattan = Math.max(0, kattan - dt * 3.2);
      tarcsaA += ((k - 1) * 0.95 + (vigyazz ? (1.6 - (t.mod === 'jelez' ? Math.ceil(t.k / 0.45) * 0.4 : 0)) * -t.ir : 0) - tarcsaA) * puha(26); tarcsa.rotation.z = -tarcsaA; tarcsa.scale.setScalar(1 + 0.35 * kattan);
      fordul += (t.ir - fordul) * puha(13);
      const villog = vigyazz ? 0.5 + 0.5 * Math.cos((VALT.jelez - (t.mod === 'jelez' ? t.k : 0)) / 0.45 * Math.PI * 2) : 0;
      nyilM.color.copy(NYIL.alap).lerp(NYIL.vigyazz, vigyazz || t.mod === 'all' ? 0.45 + 0.55 * villog : 0); korM.color.set('#ffffff').lerp(NYIL.vigyazz, vigyazz || t.mod === 'all' ? 1 : 0);
      korM.opacity += ((vigyazz ? 0.3 + 0.6 * villog : t.mod === 'all' ? 0.95 : 0.34) - korM.opacity) * puha(20);
      for (const n of nyilak) n.scale.set(fordul * (1 + 0.3 * villog), 1 + 0.3 * villog, 1);
      korNyil.scale.set(fordul * (1 + 0.12 * kattan), 1 + 0.12 * kattan, 1);
      for (const u of ugral) u.o.position.y = u.y + (t.mod === 'fek' || t.mod === 'all' ? 0.2 * Math.abs(Math.sin(time * 19 + u.f)) : 0.025 * clamp01(Math.abs(t.w) - 0.7) * Math.abs(Math.sin(time * 23 + u.f)));

      // ------------------------------------------------------- szappanok
      for (const o of szappanok) if (o.id >= 0 && !t.szappan.some((v) => v.id === o.id)) { particles.burst(Math.sin(o.th) * (R - 0.4), R - Math.cos(o.th) * (R - 0.4), 0.6, 12, '#ffffff', 5); }
      const vannak = parosit(szappanok, t.szappan, (o, it: Targy) => {
        o.th = it.th; o.land = it.k > 0 ? -it.k : 9; o.by = it.by;
        o.honnan = it.by >= 0 && volt[it.by] && s.lives[it.by] > 0 ? kul(szog(px[it.by], py[it.by]), it.th) : 0;
      });
      szappanok.forEach((o, n) => {
        const it = vannak[n];
        o.node.visible = !!it;
        if (!it) return;
        o.anyag.color.set(it.by < 0 ? SZIN.sotet : COLORS[it.by]); o.vilagos.color.copy(o.anyag.color).lerp(FEHER, 0.42);
        o.th += t.w * dt; o.th += kul(it.th, o.th) * puha(22); o.land += dt;
        const u = 1 - clamp01(it.k / DOBAS), kez = it.by >= 0 && o.honnan !== 0;
        // Magas ívben száll, közben pörög, és nagyot cuppan a falon.
        const h = it.k > 0 ? (kez ? 1.7 * (1 - u) + 7.2 * u * (1 - u) : 1.6 * (1 - u) ** 2) : 0, be = it.k > 0 ? smooth(u * 5) : 1, m = (0.6 + 0.4 * it.el) * be * MERET / 1.22, cup = o.land > 0 && o.land < 0.7 ? reng(o.land, 26, 7) : 0;
        allit(o.node, o.th + o.honnan * (1 - u), h, 0, it.k > 0 && kez ? -Math.sign(o.honnan || 1) * 6.28 * (1 - u) : 0);
        o.node.scale.setScalar(m); o.test.scale.set(1 + 0.32 * cup, 1 - 0.55 * cup, 1);
        o.hab.forEach((b, j) => b.scale.setScalar(it.k > 0 ? 0.001 : b.userData.r * clamp01(o.land * 6) * (1 + 0.28 * Math.sin(time * 5 + j * 1.9) + 0.7 * Math.max(0, cup))));
        const cs = (time * 0.62 + n * 0.37) % 1; o.csillan.scale.setScalar(0.001 + (cs < 0.24 ? Math.sin(cs / 0.24 * Math.PI) : 0)); o.csillan.rotation.z = cs * 6;
        if (it.k <= 0 && Math.random() < dt * 1.6) particles.burst(Math.sin(o.th) * (R - 0.7), R - Math.cos(o.th) * (R - 0.7), 0.7, 1, '#ffffff', 2.2);
      });

      // --------------------------------------------- az óriászokni és a tasak
      const z = t.zokni;
      zokni.node.visible = !!z;
      if (z) {
        if (z.id !== zid) { zid = z.id; zth = z.th; }
        zth += t.w * dt; zth += kul(z.th, zth) * puha(22);
        zokni.alap.color.set(z.by < 0 ? ZOKNI : COLORS[z.by]);
        // Végigfekszik a dob falán, a lábfeje az égnek áll, és minden döccenőnél megrándul.
        const u = 1 - z.k / DOBAS, m = z.m * ZM.fel / 1.26, ran = 0.05 * Math.sin(time * 9);
        allit(zokni.node, zth, 0.5 * m + 1.4 * (1 - u) ** 2, -0.35, Math.PI / 2);
        zokni.node.scale.set(m * 0.92, m * (1 + ran), m * 1.3); zokni.node.scale.multiplyScalar(smooth(u * 4) * smooth(z.el * 3) + 0.001);
        zokni.test.position.set(0, -0.12, 0); zokni.test.rotation.y = Math.PI; zokni.test.rotation.y = 0;
      }
      tasak.visible = !!t.tasak;
      if (t.tasak) {
        if (t.tasak.id !== tid) { tid = t.tasak.id; tth = t.tasak.th; }
        tth += t.w * dt; tth += kul(t.tasak.th, tth) * puha(22);
        allit(tasak, tth, TASAK_H + 0.12 * Math.sin(time * 3), -0.3); tasak.rotation.z = 0.16 * Math.sin(time * 2.6);
        const p = 1 + 0.05 * Math.sin(time * 6); tasak.scale.set(p, 2 - p, 1).multiplyScalar(1.12 * smooth(t.tasak.el * 2));
      }
      // ------------------------------------------------------- a mosólabda
      const l = t.labda;
      if (lott && !l) { for (const c of ['#f2b233', '#ffffff', '#e8842c']) particles.burst(lx, ly + R, 0.8, 9, c, 6); }
      labda.node.visible = celpont.visible = !!l;
      if (l) {
        if (!lott || Math.hypot(l.x - lx, l.y - ly) > 2.5) { lx = l.x; ly = l.y; if (!lott) { ln = l.n; lcsatt = 9; } }
        lx += l.vx * dt; ly += l.vy * dt; lx += (l.x - lx) * puha(26); ly += (l.y - ly) * puha(26);
        if (l.n !== ln) { ln = l.n; lcsatt = 0; if (l.g > 0) { remeg = Math.max(remeg, 0.3); particles.burst(lx, ly + R - 0.3, 0.8, 10, '#ffffff', 5); } }
        lcsatt += dt;
        const a = szog(lx, ly), all = l.g > 0 && !l.vx && !l.vy, be = l.k > 0 ? smooth((LABDA.lebeg - l.k) * 4) : 1;
        // Földet érve ellapul, és amíg vár, remeg: utána indul.
        const lap = l.g > 0 ? 0.42 * Math.exp(-5 * lcsatt) + (all ? 0.12 + 0.05 * Math.sin(time * 34) : 0) : -0.12 * clamp01(Math.abs(l.vy) / 12), m = 1.3 * be * (0.4 + 0.6 * l.el);
        labda.node.position.set(lx + Math.sin(a) * lap * 0.5, ly - Math.cos(a) * lap * 0.5 + (l.k > 0 ? 0.12 * Math.sin(time * 14) : 0), 0.55);
        labda.node.rotation.z = l.g > 0 ? a : 0; labda.node.scale.set(m * (1 + lap * 0.6), m * (1 - lap), m);
        labda.forog.rotation.z -= (l.g > 0 ? l.vx * Math.cos(a) + l.vy * Math.sin(a) : l.vx * 1.6) / 0.6 * dt;
        let ex = l.x, ey = l.y, vy = l.vy;
        if (!l.g) for (let n = 0; n < 60 && Math.hypot(ex, ey) < R - LABDA.r + 0.02; n++) { vy -= LABDA.g / 30; ex += l.vx / 30; ey += vy / 30; }
        const magas = l.g > 0 ? 0 : clamp01((R - LABDA.r - Math.hypot(lx, ly)) / 4);
        allit(celpont, szog(ex, ey), 0.12, 0.75); celpont.scale.set(0.85 - 0.25 * magas, 0.13, 1); celM.opacity = (l.g > 0 ? 0.22 : 0.3 + 0.2 * Math.sin(time * 16)) * be;
      }
      lott = !!l;
      buborekok.forEach((b, i) => { const u = (time * (0.07 + i * 0.008) + i * 0.29) % 1, x = Math.sin(i * 2.3) * 3.6 + 0.5 * Math.sin(time * 0.9 + i * 2), r = (0.2 + (i % 3) * 0.12) * Math.min(1, u * 8, (1 - u) * 14); b.position.set(x, -4.6 + 8.6 * u, HATUL + 0.7 + (i % 2) * 0.3); b.scale.setScalar(r + 0.001); });

      // ------------------------------------------------------------ játékosok
      const n = figures.reduce((m, f) => m + (f.out ? 0 : 1), 0), elok = s.lives.reduce((m, v) => m + (v > 0 ? 1 : 0), 0), nagy = MERET / playerScale('donto', n);
      // Ha fogynak, a maradók visszanőnek.
      termet += (alak(elok) - termet) * puha(3);
      poses.forEach((p, i) => {
        const f = figures[i], el = s.lives[i], ru = ruha[i], ved = vedok[i], sz = szankok[i], hj = hajszal[i];
        ru.node.visible = cimkek[i].mesh.visible = ved.visible = keszlet[i].g.visible = csipesz[i].visible = sz.g.visible = hj.visible = false;
        p.clip = null; p.floor = null;
        csatt[i] += dt; pukkan[i] += dt; epp[i] += dt; bok[i] = Math.max(0, bok[i] - dt * 5.5);
        if (!f || f.out || el < 0) { volt[i] = false; return; }
        p.node.rotation.order = 'ZYX'; p.node.rotation.x = 0;
        const baj = t.baj[i], ota = t.ota[i], fz = t.fazis[i];
        if (el === 0 && !fz) {
          // Kiterítve: a szárítókötélen lóg, csipesszel a fején.
          kint[i] = volt[i] ? 0 : kint[i] + dt;
          const x = ZSINOR.x(i), be = smooth((kint[i] - 0.3) / 0.5), y = ZSINOR.y - 2.25 * MERET + 5 * (1 - be), leng = 0.07 * Math.sin(time * 1.7 + i * 2) + 0.35 * reng(kint[i] - 0.7, 7, 1.2);
          p.node.position.set(x + Math.sin(leng) * 2.2, y, 0.4); p.node.rotation.set(0, 0.15 * Math.sin(time * 0.8 + i), leng, 'ZYX'); p.node.scale.multiplyScalar(nagy * 0.9);
          csipesz[i].visible = be > 0.9; volt[i] = false;
          const nevet = t.fazis.some((q, j) => q > 0 && s.lives[j] > 0) || vege;
          p.clip = kedv.valt(i, nevet ? 'Laugh' : kint[i] < 4 ? 'Sad' : 'Idle', dt, 6);
          return;
        }
        // Saját simítás: a figura síkban repül, a falon viszont a körívre illeszkedik.
        const tx = f.x, tyy = f.y - R + DEREK;
        // A szomszédok más-más sorban futnak a dob mélyében, így a hátsó feje is kilátszik.
        let sor = 0; const itt = szog(tx, tyy);
        for (let j = 0; j < 6; j++) if (j !== i && s.lives[j] > 0 && !t.fazis[j]) { const m = szog(figures[j].x, figures[j].y - R + DEREK); if (m < itt || (m === itt && j < i)) sor++; }
        melyseg[i] += (sav(fz ? 0 : sor % (elok > 4 ? 3 : 2)) + 0.02 * i - melyseg[i]) * (volt[i] ? puha(5) : 1);
        const zz = melyseg[i];
        if (!volt[i] || Math.hypot(tx - px[i], tyy - py[i]) > 3) { px[i] = tx; py[i] = tyy; if (!volt[i]) fel[i] = szog(tx, tyy); volt[i] = true; }
        else { px[i] += f.vx * dt; py[i] += f.vy * dt; const q = puha(28); px[i] += (tx - px[i]) * q; py[i] += (tyy - py[i]) * q; }
        if (!f.air) { const d = Math.hypot(px[i], py[i]) || 1; px[i] *= PALYA / d; py[i] *= PALYA / d; }
        const a = szog(px[i], py[i]), c = Math.cos(a), si = Math.sin(a), vt = f.vx * c + f.vy * si, vr = -(f.vx * si - f.vy * c), rel = vt / PALYA - t.w;
        let x = px[i], y = py[i], sx = 1, sy = 1, clip: Clip;
        if (fz === 1) {
          // Hanyatt: a lába előre, a feje hátra, a hátán szánkázik föl a falon.
          if (ota < 0.08 || !ir[i]) ir[i] = Math.sign(vt) || 1;
          const le = smooth(ota / 0.13), kap = baj === 'vitte' ? 0.25 : 1;
          fel[i] = a + ir[i] * (Math.PI / 2 + 0.28 * reng(ota - 0.08, 18, 5) + 0.2 + 0.4 * Math.exp(-4 * ota)) * le * kap + (baj === 'vitte' ? 0.25 * Math.sin(ota * 30) : 0);
          const h = DEREK + (0.8 - DEREK) * le * kap; x = si * (R - h); y = -c * (R - h);
          p.node.rotation.y = ir[i] * 1.15; fel0[i] = fel[i]; csatt[i] = 9; sx = 1 - 0.12 * le; sy = 1 + 0.14 * le;
          if (baj === 'szappan') { sz.g.visible = true; sz.m.color.set(t.kie[i] < 0 ? SZIN.sotet : COLORS[t.kie[i]]); allit(sz.g, a, 0.16, zz + 0.1); if (Math.random() < dt * 40) particles.burst(si * (R - 0.3), R - c * (R - 0.3), 0.8, 1, Math.random() < 0.5 ? '#ffffff' : t.kie[i] < 0 ? '#c9d6df' : COLORS[t.kie[i]], 3); }
          clip = 'Fall';
        } else if (fz === 2) {
          const q = ota - CSUSZ.ido, u = clamp01((q - CSUSZ.log) / 0.68);
          // Egy pillanatig a semmin lóg, aztán bukfencezve zuhan.
          fel[i] = q < CSUSZ.log ? fel0[i] : fel0[i] * (1 - u) - ir[i] * Math.PI * 2 * u;
          p.node.rotation.y = ir[i] * 1.15 * (1 - u); sy = 1 + 0.16 * u; sx = 1 - 0.1 * u; clip = q < CSUSZ.log + 0.05 ? 'Fear' : 'Fall';
        } else {
          if (fz === 3 && csatt[i] > 5) { csatt[i] = 0; fel[i] = a; }
          fel[i] += kul(a, fel[i]) * puha(30); ir[i] = 0;
          if (csatt[i] < CSUSZ.lapos + 0.6) { const l = lapul(csatt[i], CSUSZ.lapos); sx = l.x; sy = l.y; } else if (f.air) { sy = 1 + Math.min(0.2, Math.abs(vr) * 0.018); sx = 1 / Math.sqrt(sy); } else { sy = 1 - 0.3 * bok[i] * Math.sin(bok[i] * Math.PI); sx = 1 / Math.sqrt(sy); }
          const fut = Math.abs(rel) * R > 1.4, viszi = Math.abs(a) > FELUL && !f.air && vt * a > 0;
          // Futás közben előredől, és ha a dob túl magasra viszi, kapálózik.
          if (!f.air && fut) fel[i] -= Math.sign(rel) * 0.035;
          clip = s.win.includes(i) ? 'Win' : fz === 3 ? 'Hit' : viszi ? 'Fear' : f.air ? 'Jump' : fut ? 'Run' : 'Idle';
          if (clip === 'Idle' && s.phase === 'be' && !lecke) clip = 'Wave';
        }
        const ux = -Math.sin(fel[i]), uy = Math.cos(fel[i]);
        p.node.position.set(x - ux * DEREK * sy, y + R - uy * DEREK * sy, zz);
        if (fz === 3 || (fz === 0 && !f.air)) p.node.position.set(si * R, R - c * R, zz); // A talpa mindig a falon.
        p.node.rotation.z = fel[i]; p.node.scale.multiplyScalar(nagy * termet); p.node.scale.x *= sx; p.node.scale.y *= sy; p.node.scale.z *= sx;
        if (baj === 'zokni' && fz > 0 && fz < 3) {
          // Beleesett: a zokni szárából csak a lába látszik.
          ru.node.visible = true; ru.alap.color.set(t.kie[i] < 0 ? ZOKNI : COLORS[t.kie[i]]); ru.node.position.set(x + ux * 0.45, y + uy * 0.45, zz + 0.1); ru.node.rotation.z = fel[i] + 0.12 * Math.sin(ota * 21); ru.node.scale.setScalar(1.6 * smooth(ota / 0.1));
        }
        p.clip = fz === 1 || fz === 2 ? clip : kedv.valt(i, clip, dt, 0);
        if (el === 0) return;
        if (s.ved[i] > 0 && !fz) { ved.visible = true; ved.position.set(px[i], py[i], zz + 1); ved.scale.setScalar(termet * (1.65 + 0.12 * Math.sin(time * 13))); ved.material.opacity = 0.65 + 0.3 * Math.sin(time * 13); }
        if (epp[i] < 0.45) { const u = epp[i] / 0.45; hj.visible = true; allit(hj, a, 0.25, zz + 0.9); hj.scale.set(0.5 + 1.9 * smooth(u), (0.5 + 1.9 * smooth(u)) * 0.4, 1); hj.material.opacity = 1 - u * u; }
      });

      // Életszámok: a futók talpa alatt, a gép peremén; a repülőké velük megy. Mellette a szappana.
      eltol.fill(0);
      const kulon = (i: number) => t.fazis[i] === 1 || t.fazis[i] === 2;
      for (let pass = 0; pass < 6; pass++) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        if (!volt[i] || !volt[j] || kulon(i) || kulon(j) || s.lives[i] <= 0 || s.lives[j] <= 0) continue;
        const d = kul(szog(px[i], py[i]) + eltol[i], szog(px[j], py[j]) + eltol[j]), e = Math.max(0, 0.19 - Math.abs(d)) * 0.5 * (d < 0 || (d === 0 && i < j) ? -1 : 1);
        eltol[i] += e; eltol[j] -= e;
      }
      for (let i = 0; i < 6; i++) {
        const c = cimkek[i];
        if (!volt[i] || s.lives[i] <= 0) { c.mesh.userData.ott = false; continue; }
        const a = szog(px[i], py[i]) + eltol[i], repul = kulon(i), x = repul ? px[i] * 0.72 : Math.sin(a) * (R + 0.9), y = repul ? py[i] * 0.72 : -Math.cos(a) * (R + 0.9);
        const q = c.mesh.userData.ott ? puha(20) : 1; c.mesh.userData.ott = true;
        cx[i] += (x - cx[i]) * q; cy[i] += (y - cy[i]) * q;
        c.mesh.visible = true; c.mutat(s.lives[i]); c.mesh.position.set(cx[i], cy[i], 1.45); c.mesh.scale.setScalar(0.8 * (1 + 0.7 * Math.max(0, reng(pukkan[i], 12, 5)) + (t.fazis[i] ? 0.25 : 0)));
        const ks = keszlet[i], tl = t.tolt[i];
        if (tl >= 1 && kesz[i] < 1) kesz[i] = 1; else if (tl < 1) kesz[i] = 0; else kesz[i] = Math.min(9, kesz[i] + dt);
        ks.g.visible = !repul; ks.g.position.set(cx[i] + 0.55, cy[i] + 0.5, 1.5); ks.g.rotation.z = 0.35; ks.g.scale.setScalar(tl >= 1 ? 1.05 * (1 + 0.6 * Math.max(0, reng(kesz[i] - 1, 14, 5))) : 0.3 + 0.55 * tl); ks.e.material.opacity = tl >= 1 ? 1 : 0.45;
      }

      // ---------------------------------------------------------------- kamera
      tanit += ((lecke ? 1 : 0) - tanit) * puha(lecke ? 9 : 2.2);
      remeg = Math.max(0, remeg - dt);
      const q = csend ? 0 : remeg * remeg * 0.9;
      shot.height = KAMERA.height + (TANIT.height - KAMERA.height) * tanit; shot.width = shot.height * 16 / 9;
      shot.x = q * Math.sin(time * 71); shot.y = KAMERA.y + (TANIT.y - KAMERA.y) * tanit + q * Math.sin(time * 83 + 1);
      elso = false;
    },
  };
}
