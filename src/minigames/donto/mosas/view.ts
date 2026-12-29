import {
  BackSide, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, TorusGeometry, type Object3D,
} from 'three';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, enamel, gauge, ink, oval, put, rim, white } from '../../asztal.ts';
import { Kedv } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { lcd } from '../../premium.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { jel, lapul, oszlop, reng, SZIN } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { DEREK, FENT, HALALOS, JELZES, kul, leeres, MERET, oldal, PALYA, R, szog, TALAL, ZOKNI_TALAL } from './state.ts';

/** A dob szájának és hátlapjának mélysége, és hogy hol állnak benne a játékosok: a képen mind egy síkban mozog, csak ne lógjanak egymásba. */
const ELOL = 0.9, HATUL = -3.6, sav = (i: number) => -0.3 - i * 0.2;
const FAL = '#e3d5de', CSEMPE = '#d6c5d1', GEP = '#f4faf7', MENTA = '#a9d9c8', MENTA2 = '#7fbfae', ZOKNI = '#33465c', CSIK = '#f3e7cf';
/** Szakaszonként a dob színe: menta, hideg kék, felhevült barack. A belseje sima, hogy csak a játékosok látszódjanak benne. */
const DOBSZIN = ['#d5ece4', '#c9e2f0', '#f3d9c9'].map((c) => new Color(c)), HATSZIN = ['#c9e6dc', '#bcd9ea', '#efcdba'].map((c) => new Color(c)), FOGSZIN = ['#74bfa8', '#6fa8d2', SZIN.sotet].map((c) => new Color(c));
const CIPO = { jo: new Color('#39d79f'), fogy: new Color('#ffb52e'), veg: new Color('#ff4b3e'), ures: new Color('#ffffff') };
/** Játék közben a dob tölti ki a képet. A bemelegítés alatt kicsit hátrébb lép, hogy a felirat ne takarja a tetejét. */
const KAMERA = { y: R - 0.05, height: 2 * R + 3.9 }, TANIT = { y: R + 2.15, height: 2 * R + 7.8 };
const ZSINOR = { y: 10.6, x: (i: number) => (i % 2 ? 1 : -1) * (10.15 + (i >> 1) * 1.7) };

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
  return { node, test, alap };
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
  put(dobG, new Mesh(new CircleGeometry(R + 0.05, 72), hatM), 0, 0, HATUL).receiveShadow = true;
  // A forgást csak a perem mutatja: fogak elöl, a talpak vonalán, és halvány bordázat a falon. Középen nincs mozgó minta.
  const fogM = [enamel('#f7fcfa'), enamel('#74bfa8').clone()], bordaM = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 24; i++) {
    put(forog, new Mesh(new RingGeometry(R + 0.02, R + 0.36, 8, 1, i / 24 * Math.PI * 2, Math.PI / 12), fogM[i % 2]), 0, 0, ELOL);
    if (i % 2) continue;
    const g = put(forog, new Group()); g.rotation.z = i / 24 * Math.PI * 2;
    const m = put(g, new Mesh(new PlaneGeometry(0.34, ELOL - HATUL - 0.5), bordaM), 0, -R + 0.02, (ELOL + HATUL) / 2); m.rotation.x = -Math.PI / 2;
  }
  // Suhanó csíkok, amíg pörög.
  const csikM = jel('#ffffff', 0), csikok = Array.from({ length: 4 }, (_, i) => put(dobG, new Mesh(new RingGeometry(R - 0.5 - i * 0.42, R - 0.38 - i * 0.42, 40, 1, i * 1.7, 1.3 + (i % 2) * 0.5), csikM), 0, 0, HATUL + 0.5));
  // Kijelző a dob közepén, a játékosok mögött: mindig a mostani teendőt mondja, a végén a pontsáv sem takarja.
  const tabla = put(dobG, new Group(), 0, 0, HATUL + 0.4), felirat = gauge(tabla, 0, 0, 0, 7.8, 1.15, 0);
  const szamlap = lcd(dobG, 3.4, 3.4, 0, 0, HATUL + 0.9, 0);
  const szamol = (n: number) => szamlap.draw(String(n), (c, w, h) => { c.fillStyle = '#102735'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.48, 0, 7); c.fill(); c.fillStyle = '#ffb347'; c.font = `900 ${h * 0.82}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), w / 2, h * 0.55); });
  // Nyilak a gép két alsó sarkában: merre visz a dob.
  const nyilG = new ShapeGeometry(new Shape([[-0.5, 0.62], [0.12, 0], [-0.5, -0.62], [-0.06, -0.62], [0.56, 0], [-0.06, 0.62]].map(([x, y]) => ({ x, y }) as never))), nyilM = jel(MENTA2, 1);
  const nyilak = Array.from({ length: 6 }, (_, i) => { const al = (i < 3 ? 0.72 : -0.72) + (i % 3 - 1) * 0.1, n = put(dobG, new Mesh(nyilG, nyilM), Math.sin(al) * (R + 2.2), -Math.cos(al) * (R + 2.2), 1.13); n.rotation.z = al; return n; });

  // ------------------------------------------------- a zokni és a becsapódás foltjai
  const zokni = zokniModell(dobG), ruha = COLORS.map((c) => { const z = zokniModell(dobG); z.alap.color.set(c); return z; }), koronga = new CircleGeometry(1, 40), gyuruG = new RingGeometry(0.88, 1, 48);
  /** Egyetlen folt a dob falán: ide érkezik, aki vagy ami zuhan. */
  const folt = (color: string) => {
    const m = jel(color, 0.6), k = jel('#ffffff', 0.9), g = put(dobG, new Group()); g.visible = false;
    const a = put(g, new Mesh(koronga, m)), b = put(g, new Mesh(gyuruG, k), 0, 0, 0.01); a.renderOrder = 7; b.renderOrder = 8;
    return { g, mutat(x: number, y: number, w: number, ero: number) { g.visible = true; const d = Math.hypot(x, y) || 1; g.position.set(x / d * (R - 0.2), y / d * (R - 0.2), 0.78); g.rotation.z = szog(x, y); g.scale.set(w, 0.34, 1); m.opacity = 0.25 + 0.6 * ero; k.opacity = 0.25 + 0.7 * ero; } };
  };
  const foltok = COLORS.map(folt), zfolt = folt(SZIN.sotet);
  const vonalak = COLORS.map((c) => { const m = put(dobG, new Mesh(new PlaneGeometry(0.09, 1), jel(c, 0.32)), 0, 0, -1.7); m.visible = false; return m; });

  // ------------------------------------------------------------- játékosok
  const cimkek = eletCimkek(dobG, 0); for (const c of cimkek) { (c.mesh.material as MeshBasicMaterial).depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.76); }
  const kedv = new Kedv(COLORS.length);
  // Csillag az életszám mellett: már van egy találata, a következő egy életet ér.
  const csillagG = (() => { const s = new Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.17 : 0.36; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } return new ShapeGeometry(s); })();
  const csillagok = COLORS.map(() => { const g = put(dobG, new Group()), h = put(g, new Mesh(csillagG, jel(ink, 1))), e = put(g, new Mesh(csillagG, jel('#ffd23d', 1)), 0, 0, 0.01); h.scale.setScalar(1.35); h.renderOrder = 31; e.renderOrder = 32; for (const m of [h, e]) m.material.depthTest = false; return g; });
  // Izzó talp: ahogy fogy a tapadás, rövidül, a végén villog.
  const talpak = COLORS.map(() => put(dobG, new Mesh(new CapsuleGeometry(0.15, 1.5, 6, 12).rotateZ(Math.PI / 2), new MeshBasicMaterial({ toneMapped: false }))));
  // Halvány korong a figura mögött a saját színében: elválasztja a többiektől. Védetten fehér gyűrű lüktet körülötte.
  const hatterek = COLORS.map((c) => put(dobG, new Mesh(koronga, jel(c, 0.3)))), vedok = COLORS.map(() => put(dobG, new Mesh(gyuruG, jel('#ffffff', 0.95))));

  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches, nulla = () => COLORS.map(() => 0);
  const px = nulla(), py = nulla(), fel = nulla(), volt = COLORS.map(() => false), cx = nulla(), cy = nulla(), csucs = nulla(), eltol = nulla();
  let elso = true, fi = 0, remeg = 0, zoom = 0, tanit = 0, tarcsaA = -0.95, zid = -1, zy = 0, zx = 0, zsz = 0;

  function reset() { elso = true; remeg = zoom = 0; zid = -1; volt.fill(false); for (const c of cimkek) c.mesh.userData.ott = false; kedv.reset(); }

  return {
    root, shot, background: FAL, shadows: true, reset,
    handle(e: WorldEvent, { particles }: ViewContext) {
      const i = e.slot;
      if (e.type === 'cue' && e.cue === 'dobb') remeg = Math.max(remeg, 0.5);
      if (i < 0 || !volt[i]) return;
      const x = px[i], y = py[i] + R;
      if (e.type === 'hit') { particles.burst(x, y, 0.6, 12, COLORS[i], 6); remeg = Math.max(remeg, 0.28); }
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(x, y, 0.6, 18, '#ffd23d', 7); particles.burst(x, y, 0.6, 10, SZIN.sziv, 6); }
      else if (e.type === 'safe' && e.cue === 'pukk') { particles.burst(x, y - 1, 0.6, 10, '#ffffff', 7); remeg = Math.max(remeg, 0.36); }
      else if (e.type === 'drop') particles.dust(x, Math.max(0, y - DEREK), 0.2, 9, 4);
    },
    update(s, { poses, figures, time, dt, particles }) {
      const t = s.mosas;
      if (!t) return;
      const puha = (k: number) => (elso ? 1 : 1 - Math.exp(-k * dt)), all = t.mod === 'csend', porog = t.mod === 'porog' && t.k < 3.6, vege = s.phase === 'vege', lecke = !!s.bemutato && s.bemutato.n < s.bemutato.db;

      // -------------------------------------------------------- a gép
      fi += t.w * dt; fi += kul(t.fi, fi) * puha(18); forog.rotation.z = fi;
      const k = t.szakasz - 1, lassan = elso ? 1 : 1 - Math.exp(-2.6 * dt);
      falM.color.lerp(DOBSZIN[k], lassan); hatM.color.lerp(HATSZIN[k], lassan); fogM[1].color.lerp(FOGSZIN[k], lassan);
      const gyors = clamp01((Math.abs(t.w) - 1) / 1.2);
      csikM.opacity += (0.55 * gyors - csikM.opacity) * puha(6);
      csikok.forEach((c, i) => { c.visible = csikM.opacity > 0.02; c.rotation.z += Math.sign(t.w) * (4 + i * 0.7) * dt * (all ? 0 : 1); });
      tarcsaA += ((k - 1) * 0.95 - tarcsaA) * puha(5); tarcsa.rotation.z = -tarcsaA;
      const ir = Math.sign(t.w || 1); for (const n of nyilak) n.scale.set(ir, 1, 1);
      for (const u of ugral) u.o.position.y = u.y + (porog ? 0.22 * Math.abs(Math.sin(time * 19 + u.f)) : 0);

      // --------------------------------------------------------------- a zokni
      const z = t.zokni;
      zokni.node.visible = !!z; zfolt.g.visible = false;
      if (z) {
        if (z.id !== zid) { zid = z.id; zx = z.x; zy = z.y; zsz = 0; }
        if (!all) zy += z.vy * dt;
        zx += (z.x - zx) * puha(26); zy += (z.y - zy) * puha(26);
        zokni.alap.color.set(z.by < 0 ? ZOKNI : COLORS[z.by]);
        const log = z.k > 0, be = log ? smooth((JELZES.zokni - z.k) / 0.4) : 1, zar = z.k < JELZES.zar, el = z.f ? 1 - smooth((z.f - 0.3) / 0.35) : 1;
        // Fent a szára lóg ki, a végén megmerevedik és remeg, zuhanva lobog, a földön összeesik.
        zsz += ((log ? (zar ? 0.05 * Math.sin(time * 46) : 0.22 * Math.sin(time * 7)) : z.f ? szog(zx, zy) : 0.2 * Math.sin(time * 11)) - zsz) * puha(log ? 24 : 12);
        zokni.node.rotation.z = zsz + (log ? Math.PI : 0); zokni.node.position.set(zx, zy + (log ? (1 - be) * 2.4 * z.m : 0), -1.2 - 0.3 * z.m); zokni.node.scale.setScalar(0.92 * z.m * Math.max(0.01, el));
        const lap = z.f ? 0.5 : log ? 1 : 1.12; zokni.test.scale.y += (lap - zokni.test.scale.y) * puha(18); zokni.test.scale.x = 1 / Math.sqrt(zokni.test.scale.y); zokni.test.position.y = z.f ? -0.2 : 0;
        if (!z.f) { const l = leeres(zx, 0, 0, 0, R); zfolt.mutat(l.x, l.y, ZOKNI_TALAL * z.m * (log ? 0.7 + 0.3 * be : 1), log && !zar ? 0.35 : 0.8 + 0.2 * Math.sin(time * 18)); }
      }

      // ------------------------------------------------------------ játékosok
      const n = figures.reduce((m, f) => m + (f.out ? 0 : 1), 0), nagy = MERET / playerScale('donto', n);
      poses.forEach((p, i) => {
        const f = figures[i], el = s.lives[i], ru = ruha[i], talp = talpak[i], hat = hatterek[i], ved = vedok[i];
        ru.node.visible = cimkek[i].mesh.visible = talp.visible = hat.visible = ved.visible = csillagok[i].visible = csipesz[i].visible = vonalak[i].visible = foltok[i].g.visible = false;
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
        const a = szog(px[i], py[i]), fogva = t.fog[i] > 0;
        csucs[i] = f.air ? Math.max(csucs[i], py[i]) : py[i];
        // A falon a talpa a falnak áll, zuhanás közben átfordul talpra. A csendben úgy marad, ahogy volt.
        if (!all) fel[i] += kul(f.air ? 0 : a, fel[i]) * puha(f.air ? 5 : 30);
        const sx = -Math.sin(fel[i]), sy = Math.cos(fel[i]), zz = sav(i);
        p.node.position.set(px[i] - sx * DEREK, py[i] + R - sy * DEREK, zz);
        p.node.rotation.z = fel[i]; p.node.scale.multiplyScalar(nagy);
        const sebes = Math.hypot(f.vx - (f.air ? 0 : Math.cos(a) * t.w * PALYA), f.vy - (f.air ? 0 : Math.sin(a) * t.w * PALYA)), esik = f.air && f.vy < -3;
        hat.visible = el > 0; hat.position.set(px[i], py[i], HATUL + 1.6 + i * 0.01); hat.scale.setScalar(1.3);
        if (baj === 'lapos' && ota < 1.45) { const l = lapul(ota, 0.9); p.node.scale.x *= 1 + (l.x - 1) * 0.85; p.node.scale.z *= l.x; p.node.scale.y *= Math.max(0.26, l.y); }
        if (baj === 'zokni' && ota < 1.2) {
          // Beleesett: a zokni szárából csak a lába látszik, tapogatózva botorkál.
          const le = smooth(ota / 0.12), ki = smooth((ota - 0.95) / 0.25), y = 1.55 + 2.2 * ki + 0.6 * (1 - le);
          ru.node.visible = true; ru.node.position.set(px[i] - sx * DEREK + sx * y, py[i] - sy * DEREK + sy * y, zz + 0.1);
          ru.node.rotation.z = fel[i] + 0.22 * Math.sin(ota * 17) + ki * 1.5; ru.node.scale.setScalar(1.5 * (1 - 0.6 * ki)); ru.test.scale.set(1.08, 1 + 0.1 * Math.sin(ota * 23), 1.15);
        }
        const alatta = z && !z.f && Math.abs(z.x - px[i]) < ZOKNI_TALAL * z.m && py[i] < 0;
        let cel: Clip = s.win.includes(i) ? 'Win' : all ? 'Fear' : baj === 'lapos' && ota < 0.9 ? 'Hit' : f.stunned ? 'Dizzy' : esik ? 'Fall' : f.air ? 'Jump' : fogva ? (t.tap[i] < 0.25 ? 'Fear' : 'Idle') : sebes > 1.6 ? 'Run' : alatta ? 'Fear' : 'Idle';
        if (cel === 'Idle' && s.phase === 'be' && !lecke) cel = 'Wave';
        p.clip = kedv.valt(i, cel, dt, 0);
        if (el === 0) return;
        if (s.ved[i] > 0) { ved.visible = true; ved.position.set(px[i], py[i], zz + 1); ved.scale.setScalar(1.38 + 0.12 * Math.sin(time * 13)); ved.material.opacity = 0.65 + 0.3 * Math.sin(time * 13); }

        // Izzó talp: a hossza mutatja, mennyi tapadása van még.
        const tap = t.tap[i], villog = tap < 0.25 && Math.sin(time * 30) < 0;
        talp.visible = (fogva || tap < 0.97) && !(baj === 'lapos' && ota < 0.9); talp.material.color.copy(villog ? CIPO.ures : tap < 0.25 ? CIPO.veg : tap < 0.5 ? CIPO.fogy : CIPO.jo);
        talp.position.set(px[i] - sx * (DEREK - 0.1), py[i] - sy * (DEREK - 0.1), zz + 0.6); talp.rotation.z = fel[i]; talp.scale.set(0.12 + 0.95 * tap, fogva ? 1.25 : 0.8, 1);

        // Hová érkezik: halvány vonal annak, aki fönt tapad, és egyetlen tiszta folt a zuhanóknak.
        const magasan = f.air ? csucs[i] : py[i], vx = all ? 0 : f.vx, vy = all ? 0 : f.vy, fent = fogva && Math.abs(a) > FENT;
        if (!porog && !vege && (f.air ? f.vy < 1 : fent || (all && py[i] > 0))) {
          const l = leeres(px[i], py[i], vx, vy);
          if (magasan - l.y > HALALOS && l.t > 0.05) {
            foltok[i].mutat(l.x, l.y, TALAL, fent ? 0.25 : 1);
            if (fent) { const v = vonalak[i], ex = l.x - px[i], ey = l.y - py[i], h = Math.hypot(ex, ey); v.visible = true; v.position.set(px[i] + ex / 2, py[i] + ey / 2, -1.7); v.rotation.z = Math.atan2(ey, ex) + Math.PI / 2; v.scale.y = h; }
          }
        }
        if (f.stunned && baj !== 'lapos' && Math.random() < dt * 7) particles.burst(px[i] + sx * 1.3, py[i] + R + sy * 1.3, 0.6, 1, '#ffd23d', 2);
      });

      // Életszámok: a falon állók talpa alatt, a gép peremén; a repülőké velük megy.
      eltol.fill(0);
      for (let pass = 0; pass < 5; pass++) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        if (!volt[i] || !volt[j] || figures[i].air !== figures[j].air || s.lives[i] <= 0 || s.lives[j] <= 0) continue;
        const air = figures[i].air;
        if (air && Math.abs(py[i] - py[j]) > 1.1) continue;
        const d = air ? px[i] + eltol[i] - px[j] - eltol[j] : kul(szog(px[i], py[i]) + eltol[i], szog(px[j], py[j]) + eltol[j]), e = Math.max(0, (air ? 1.1 : 0.155) - Math.abs(d)) * 0.5 * (d < 0 || (d === 0 && i < j) ? -1 : 1);
        eltol[i] += e; eltol[j] -= e;
      }
      for (let i = 0; i < 6; i++) {
        const c = cimkek[i];
        if (!volt[i] || s.lives[i] <= 0) { c.mesh.userData.ott = false; continue; }
        const a = szog(px[i], py[i]) + eltol[i], repul = figures[i].air, x = repul ? px[i] + eltol[i] + Math.sin(fel[i]) * 1.55 : Math.sin(a) * (R + 0.95), y = repul ? py[i] - Math.cos(fel[i]) * 1.55 : -Math.cos(a) * (R + 0.95);
        const q = c.mesh.userData.ott ? puha(24) : 1; c.mesh.userData.ott = true;
        cx[i] += (x - cx[i]) * q; cy[i] += (y - cy[i]) * q;
        c.mesh.visible = true; c.mutat(s.lives[i]); c.mesh.position.set(cx[i], cy[i], 1.45);
        const cs = csillagok[i]; cs.visible = t.sor[i] > 0 && t.szakasz < 3; cs.position.set(cx[i] + 0.42, cy[i] + 0.42, 1.5); cs.rotation.z = 0.2 * Math.sin(time * 4);
      }

      // ------------------------------------------------ felirat, kamera, csend
      const szam = t.mod === 'porog' && t.k <= 3 && !vege, nagyZokni = !!z && !z.f && oldal(z.m) < 1.6;
      szamlap.mesh.visible = szam; tabla.visible = !szam;
      if (szam) { const m = Math.max(1, Math.ceil(t.k)); szamol(m); szamlap.mesh.scale.setScalar(1 + 0.25 * Math.exp(-7 * (m - t.k))); }
      felirat(vege ? 'TISZTÁRA MOSTA ŐKET!' : all ? 'STOP!' : t.mod === 'potyog' ? 'POTYOGTOK!' : t.mod === 'porog' ? 'FUSS A TETEJÉRE!' : nagyZokni ? 'TAPADJ AZ OLDALÁRA!' : z && !z.f ? 'FUSS KI A ZOKNI ALÓL!' : k === 2 ? 'HAJRÁ! NŐ A ZOKNI!' : 'TARTSD, AZTÁN ESS RÁ!',
        all || t.mod !== 'megy' || (z && !z.f) || k === 2 ? '#ffb347' : '#bff3df');
      // A leálláskor a kamera kicsit közelebb hajol, és megáll a remegés is.
      zoom += ((all ? 1 : 0) - zoom) * puha(all ? 9 : 2.5); tanit += ((lecke ? 1 : 0) - tanit) * puha(lecke ? 9 : 2.2);
      remeg = Math.max(0, remeg - dt);
      const q = csend || all ? 0 : remeg * remeg + (porog ? 0.03 + 0.03 * gyors : 0);
      shot.height = (KAMERA.height + (TANIT.height - KAMERA.height) * tanit) * (1 - 0.02 * zoom); shot.width = shot.height * 16 / 9;
      shot.x = q * Math.sin(time * 71); shot.y = KAMERA.y + (TANIT.y - KAMERA.y) * tanit + q * Math.sin(time * 83 + 1);
      elso = false;
    },
  };
}
