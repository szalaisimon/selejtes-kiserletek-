import {
  BoxGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SkinnedMesh, type BufferGeometry, type Object3D,
} from 'three';
import { FINALS } from '../../../shared/dontok.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, cap, gauge, ink, oval, put, rim, white } from '../../asztal.ts';
import { hompolygo, Kedv, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import type { DontoState } from '../state.ts';
import {
  BOMBA_R, CSONT, ERKELY, FEL_HOSSZ, FEL_KOZEP, FEL_X, FEL_Z, felszin, GOLYO_R, JELZES, melyik, RAGACS_R, RES, ROBBAN, RUGO_R, ZSINOR, type Lap,
} from './state.ts';

const SAV = '#a8ee22', HAB = '#e9ff9c', RAGO = '#ff73b9', FEM = '#d4e0ea', FEM2 = '#8b9fb4', SOTET = '#33284d', FAL = '#5b4488', JEL = '#ff8a1f', CSONTSZIN = '#fbf6e6';
/** Ennyi ideig lapul palacsintává, illetve kormos. */
const LAPOS = 0.85, KORMOS = 1.5, KAMERA_Y = 0.25;

const lap = (color: string, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: DoubleSide });
/** Vízszintesen fekvő jel. */
function fekvo(geometry: BufferGeometry, material: MeshBasicMaterial): Mesh<BufferGeometry, MeshBasicMaterial> { const m = new Mesh(geometry.clone().rotateX(-Math.PI / 2), material); m.renderOrder = 2; return m; }
/** Lecsengő kilengés: 0-ról indul, túllendül, elhal. */
const reng = (t: number, gyors = 20, hal = 7) => (t < 0 ? 0 : Math.exp(-hal * t) * Math.sin(gyors * t));

/** Csontváz: koponya, bordák, két integető kar. A nyakában a gazdája színe. */
function csontvaz(root: Object3D, color: string) {
  const node = put(root, new Group()), kar: Group[] = [];
  const fej = put(node, new Group(), 0, 1.95, 0);
  oval(fej, CSONTSZIN, 0, 0, 0, 0.62, 0.6, 0.56);
  const all = box(fej, CSONTSZIN, 0, -0.52, 0.1, 0.62, 0.34, 0.5, 0.12);
  for (const o of [-1, 1]) { oval(fej, SOTET, o * 0.24, 0.02, 0.45, 0.19, 0.22, 0.14); oval(fej, SAV, o * 0.24, 0.02, 0.58, 0.07); }
  for (let i = -1; i <= 1; i++) box(all, SOTET, i * 0.15, 0.02, 0.24, 0.04, 0.24, 0.06, 0.01);
  rim(node, color, 0, 1.2, 0, 0.42, 0.13).rotation.x = Math.PI / 2;
  cap(node, CSONTSZIN, 0, 0.55, 0, 0.11, 1.5).rotation.x = 0;
  for (let i = 0; i < 3; i++) { const b = rim(node, CSONTSZIN, 0, 0.85 - i * 0.3, 0, 0.46 - i * 0.06, 0.075); b.rotation.x = Math.PI / 2; b.scale.y = 0.7; }
  for (const o of [-1, 1]) {
    const k = put(node, new Group(), o * 0.5, 0.98, 0);
    cap(k, CSONTSZIN, 0, 0.42, 0, 0.09, 0.85).rotation.x = 0;
    oval(k, CSONTSZIN, 0, 0.86, 0, 0.14);
    const also = put(k, new Group(), 0, 0.86, 0);
    cap(also, CSONTSZIN, 0, 0.36, 0, 0.08, 0.72).rotation.x = 0;
    for (let u = -1; u <= 1; u++) { const ujj = box(also, CSONTSZIN, u * 0.13, 0.86, 0, 0.09, 0.34, 0.09, 0.04); ujj.rotation.z = -u * 0.35; }
    k.userData.also = also;
    kar.push(k);
  }
  node.visible = false;
  return { node, fej, all, kar };
}

/** A Billenő tálca színpada: lila labor, zöld savmedence, rajta egyetlen himbálózó acéltálca. */
export function talca(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KAMERA_Y, z: -1.6, width: 25.2, height: 14.17, pitch: 37, fov: 24 };

  // ------------------------------------------------------------- a terem
  box(root, FAL, 0, -6, 0, 90, 1, 60, 0.1);
  box(root, '#6d53a0', 0, 3, -17, 90, 18, 1, 0.1);
  for (let i = -6; i <= 6; i++) box(root, '#5a4389', i * 5.2, 3, -16.4, 0.14, 18, 0.1, 0.02);
  for (const [z, d] of [[-8.2, 1.2], [8.4, 1.1]] as const) { box(root, white, 0, -3.2, z, 28.6, 5.4, d, 0.4); box(root, '#ffd23d', 0, -0.75, z, 28, 0.2, d * 0.7, 0.06); }
  for (const o of [-1, 1]) { box(root, white, o * 14.2, -3.2, 0, 1.4, 5.4, 17.6, 0.4); box(root, '#ffd23d', o * 14.2, -0.75, 0, 0.8, 0.2, 16.6, 0.06); }
  // Csíkos figyelmeztetés a medence elején, a felirat két oldalán.
  for (const o of [-1, 1]) for (let i = 0; i < 6; i++) box(root, SOTET, o * (5.6 + i * 1.3), -0.62, 8.42, 0.5, 0.1, 0.72, 0.02).rotation.y = o * 0.5;
  // Savas hordók a két hátsó sarokban.
  for (const o of [-1, 1]) for (let i = 0; i < 3; i++) {
    const g = put(root, new Group(), o * (10.4 + i * 2.1), 0.2 + (i % 2) * 0.12, -11.4 - (i % 2) * 1.3);
    cap(g, i % 2 ? '#ffd23d' : JEL, 0, 0, 0, 0.95, 2.9).rotation.x = 0;
    for (const h of [-0.9, 0.9]) rim(g, SOTET, 0, h, 0, 0.96, 0.08).rotation.x = Math.PI / 2;
    cap(g, white, 0, 0, 0.86, 0.5, 0.2);
    oval(g, SAV, 0, -0.08, 0.98, 0.24, 0.26, 0.08); oval(g, SAV, 0, 0.18, 0.98, 0.11, 0.2, 0.06);
  }
  // A kiesettek erkélye: innen gurítják be a golyót.
  box(root, white, 0, ERKELY.y - 0.55, ERKELY.z, 13.6, 1.1, 2.3, 0.35);
  for (const o of [-1, 1]) cap(root, FEM2, o * 5, ERKELY.y - 3, ERKELY.z, 0.5, 5).rotation.x = 0;

  // ---------------------------------------------------------------- a sav
  const savG = new PlaneGeometry(27.4, 16.4, 1, 1), c = new Color(SAV);
  savG.setAttribute('color', new Float32BufferAttribute(Array.from({ length: 4 }, () => [c.r, c.g, c.b]).flat(), 3));
  const savM = hompolygo(), sav = put(root, new Mesh(savG, savM), 0, -3.3, 0);
  sav.rotation.x = -Math.PI / 2;
  const buborek = Array.from({ length: 26 }, (_, i) => ({ o: oval(root, i % 3 ? SAV : HAB, 0, 0, 0, 0.1), x: Math.sin(i * 12.2) * 12.6, z: Math.cos(i * 4.5) * 7.4, f: i * 0.37 }));
  for (const b of buborek) b.o.castShadow = false;

  // ------------------------------------------------------------- a tálca
  // Mindig két fél van: az elején egyben mozognak, aztán a köztük lévő két csík letörik.
  const felek = [-1, 1].map((o) => {
    const node = put(root, new Group()), hossz = FEL_X - RES / 2, x = o * (RES / 2 + hossz / 2);
    const test = put(node, new Group());
    box(test, FEM2, x, -0.36, 0, hossz, 0.46, FEL_Z * 2, 0.16);
    box(test, FEM, x, -0.12, 0, hossz - 0.02, 0.24, FEL_Z * 2 - 0.04, 0.1);
    // Csúszásgátló bordák: a dőlést is ezek mutatják.
    for (let i = 0; i < 5; i++) for (const z of [-3.1, 0, 3.1]) box(test, '#bccbd8', o * (1.9 + i * 1.45), 0.004, z, 0.16, 0.03, 2, 0.01).castShadow = false;
    for (const z of [-1, 1]) for (let i = 0; i < 4; i++) cap(test, FEM2, o * (1.3 + i * 2.15), 0.02, z * (FEL_Z - 0.32), 0.13, 0.06).rotation.x = 0;
    // Ez a csík zölden izzik, amikor a vége a savhoz közelít.
    const veg = put(test, new Mesh(new BoxGeometry(1.15, 0.05, FEL_Z * 2 - 0.3), lap(SAV, 0)), o * (FEL_X - 0.6), 0.03, 0);
    const csik = Array.from({ length: 5 }, (_, i) => box(test, JEL, o * (FEL_X - 0.24), 0.012, (i - 2) * 1.86, 0.24, 0.04, 1.05, 0.02));
    for (const m of csik) m.castShadow = false;
    // Perem: az első szakasz végén letörik.
    const perem = put(node, new Group(), o * (FEL_X + 0.2), 0, 0);
    box(perem, JEL, 0, 0.36, 0, 0.42, 1.3, FEL_Z * 2, 0.16);
    for (let i = 0; i < 4; i++) box(perem, white, 0, 1.02, (i - 1.5) * 2.3, 0.44, 0.06, 1.1, 0.02);
    const torek = put(node, new Group(), o * RES / 4, 0, 0);
    box(torek, FEM2, 0, -0.36, 0, RES / 2, 0.46, FEL_Z * 2, 0.1); box(torek, FEM, 0, -0.12, 0, RES / 2, 0.24, FEL_Z * 2 - 0.04, 0.05);
    return { o, node, veg, perem, torek, s: 0, kozep: 0, esik: 0, ott: true };
  });
  // Törésvonal: a kettétörés előtt cikcakkban fut végig.
  const repedes = Array.from({ length: 12 }, (_, i) => { const m = box(root, SOTET, 0, 0, 0, 0.2, 0.05, 0.98, 0.02); m.rotation.y = i % 2 ? 0.62 : -0.62; m.castShadow = false; m.visible = false; return m; });
  // Tartók: középen a gömbcsukló, később a két dugattyú.
  const csuklo = put(root, new Group());
  cap(csuklo, FEM2, 0, -2.9, 0, 0.75, 4.4).rotation.x = 0; oval(csuklo, JEL, 0, -0.75, 0, 0.85, 0.62, 0.85); rim(csuklo, SOTET, 0, -1.35, 0, 0.8, 0.12).rotation.x = Math.PI / 2;
  const dugattyuk = [-1, 1].map((o) => { const g = put(root, new Group(), o * FEL_KOZEP, -6, 0); cap(g, FEM2, 0, -2.9, 0, 0.55, 4.4).rotation.x = 0; oval(g, JEL, 0, -0.72, 0, 0.62, 0.5, 0.62); return g; });

  // ---------------------------------------------------------- a csapdák
  const nyil = new Shape([[-0.55, 0.85], [0.15, 0], [-0.55, -0.85], [-0.1, -0.85], [0.6, 0], [-0.1, 0.85]].map(([x, y]) => ({ x, y }) as never)), nyilG = new ShapeGeometry(nyil);
  const golyok = Array.from({ length: 7 }, () => {
    const node = put(root, new Group()), forog = put(node, new Group()), m = lap(JEL, 0);
    oval(forog, '#55657a', 0, 0, 0, GOLYO_R);
    const pant = COLORS.map((c) => rim(forog, c, 0, 0, 0, GOLYO_R * 0.985, 0.13)), gep = rim(forog, JEL, 0, 0, 0, GOLYO_R * 0.985, 0.13);
    for (const o of [-1, 1]) cap(forog, FEM, 0, 0, o * GOLYO_R * 0.93, 0.3, 0.16);
    // A cső, amiben indulásig billeg.
    const cso = put(root, new Group());
    cap(cso, white, 0, 0, 0, 1.28, 3).rotation.set(0, 0, Math.PI / 2);
    for (const x of [-1.45, 1.45]) cap(cso, JEL, x, 0, 0, 1.42, 0.34).rotation.set(0, 0, Math.PI / 2);
    const belso = new Mesh(new CircleGeometry(1.16, 28), new MeshBasicMaterial({ color: SOTET, side: DoubleSide })); belso.rotation.y = Math.PI / 2; put(cso, belso, 1.64, 0, 0);
    const nyilak = Array.from({ length: 8 }, () => { const n = fekvo(nyilG, m); root.add(n); return n; });
    return { node, forog, pant, gep, cso, belso, nyilak, m, id: -1, nyilt: 0 };
  });
  const bombak = Array.from({ length: 5 }, () => {
    const node = put(root, new Group()), test = put(node, new Group()), fekete = oval(test, '#262033', 0, 0, 0, BOMBA_R);
    fekete.material = fekete.material.clone();
    cap(test, FEM2, 0, 0.55, 0, 0.2, 0.22).rotation.x = 0;
    for (const o of [-1, 1]) { oval(test, white, o * 0.2, 0.12, 0.44, 0.15, 0.17, 0.1); oval(test, SOTET, o * 0.2, 0.1, 0.53, 0.07); }
    const zsinor = cap(test, '#e9d8b0', 0, 0.86, 0, 0.055, 0.6); zsinor.rotation.set(0, 0, -0.25);
    const szikra = put(test, new Group(), 0.12, 1.15, 0);
    for (let i = 0; i < 4; i++) { const s = new Mesh(new BoxGeometry(0.1, 0.62, 0.1), new MeshBasicMaterial({ color: i % 2 ? '#ffe45c' : '#ff7a1a', toneMapped: false })); s.rotation.z = i * Math.PI / 4; szikra.add(s); }
    const gyuru = fekvo(new RingGeometry(ROBBAN - 0.16, ROBBAN, 48), lap('#e3262e', 0.9)), telik = fekvo(new CircleGeometry(ROBBAN - 0.16, 48), lap('#ff4d3d', 0.28));
    root.add(gyuru, telik);
    return { node, test, fekete, zsinor, szikra, gyuru, telik, id: -1, volt: false, x: 0, y: 0, z: 0, fx: 0, fz: 0 };
  });
  const rugok = Array.from({ length: 4 }, () => {
    const node = put(root, new Group()), fedel = put(node, new Group());
    cap(fedel, '#2f8fe8', 0, 0.06, 0, RUGO_R, 0.16).rotation.x = 0; cap(fedel, white, 0, 0.15, 0, RUGO_R * 0.8, 0.06).rotation.x = 0;
    const jel = lap('#2f8fe8', 1);
    for (const z of [-0.28, 0.28]) { const n = fekvo(nyilG, jel); n.scale.setScalar(0.62); n.rotation.y = Math.PI / 2; n.position.set(0, 0.2, z); fedel.add(n); }
    const spiral = put(node, new Group());
    for (let i = 0; i < 5; i++) rim(spiral, FEM2, 0, i * 0.2 + 0.1, 0, 0.62, 0.09).rotation.x = Math.PI / 2;
    return { node, fedel, spiral };
  });
  const ragoM = zsele(RAGO, { atlatszo: 0.96, buborek: 1.1 }), korG = new CylinderGeometry(1, 1, 1, 28);
  const ragacsok = Array.from({ length: 4 }, () => {
    const node = put(root, new Group()), tocsa = put(node, new Group()), folt = fekvo(new CircleGeometry(RAGACS_R, 32), lap('#d63d8d', 0.4));
    for (const [x, z, r] of [[0, 0, 1], [0.62, 0.42, 0.62], [-0.66, 0.3, 0.6], [0.2, -0.66, 0.66], [-0.42, -0.5, 0.55]]) { const m = put(tocsa, new Mesh(korG, ragoM), x * RAGACS_R * 0.75, 0.06, z * RAGACS_R * 0.75); m.scale.set(r * RAGACS_R * 0.72, 0.12, r * RAGACS_R * 0.72); m.receiveShadow = true; }
    for (let i = 0; i < 4; i++) { const m = new Mesh(korG, ragoM); oval(tocsa, RAGO, Math.sin(i * 1.9) * 0.8, 0.12, Math.cos(i * 1.9) * 0.8, 0.24, 0.16, 0.24); void m; }
    const csepp = oval(root, RAGO, 0, 0, 0, 0.55, 0.75, 0.55);
    root.add(folt);
    return { node, tocsa, folt, csepp, id: -1 };
  });
  // Életet adó tasak.
  const tasak = put(root, new Group()), tasakGyuru = fekvo(new RingGeometry(0.95, 1.2, 36), lap('#ff3355', 0.9));
  { const g = put(tasak, new Group(), 0, 0.75, 0); box(g, white, 0, 0, 0, 1.15, 1.35, 0.55, 0.22); box(g, '#ff3355', 0, 0, 0.27, 0.78, 0.26, 0.08, 0.03); box(g, '#ff3355', 0, 0, 0.27, 0.26, 0.78, 0.08, 0.03); rim(g, FEM2, 0, 0.78, 0, 0.17, 0.05); tasak.userData.g = g; root.add(tasakGyuru); }

  // ------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch), gyuruk = COLORS.map((color) => { const m = fekvo(new RingGeometry(0.72, 0.9, 32), lap(color, 1)); root.add(m); return m; });
  for (const c of cimkek) { const m = c.mesh.material as MeshBasicMaterial; m.depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.8); }
  const csontok = COLORS.map((color) => csontvaz(root, color)), kedv = new Kedv(COLORS.length);
  // Korom: a figura saját hálója még egyszer, feketén, ugyanazon a csontvázon.
  const korom = COLORS.map(() => ({ anyag: new MeshBasicMaterial({ color: '#17131f', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), halo: [] as Object3D[] }));
  // A kormos figurából csak a két pislogó szeme látszik.
  const szemek = COLORS.map(() => {
    const node = put(root, new Group());
    for (const o of [-1, 1]) { oval(node, white, o * 0.27, 0, 0, 0.25, 0.28, 0.12); oval(node, SOTET, o * 0.27, -0.02, 0.1, 0.1); }
    node.rotation.x = -shot.pitch * Math.PI / 180;
    node.visible = false;
    return node;
  });
  let kesz = false;

  const felirat = gauge(root, 0, ERKELY.y - 0.62, ERKELY.z + 1.5, 11.6, 1.25, 22);
  const loccs = new Zapor(120, 'csepp', 0.5), szilank = new Zapor(36, 'szilank', 0.8);
  root.add(loccs.mesh, szilank.mesh);

  let szakasz = 0, remeg = 0, pan = 0, lapok: Lap[] = [], savY = -3.3;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hossz = COLORS.map(() => 0);
  /** A tálcára fekteti: a felszín magasságára, a lejtésével együtt. */
  const fektet = (o: Object3D, x: number, z: number, fel = 0.03) => {
    const n = melyik(lapok, x, z, 0.3), l = lapok[n];
    o.position.set(x, felszin(lapok, x) + fel, z);
    o.rotation.z = l ? -Math.atan(l.s) : 0;
    return n >= 0;
  };

  function reset() {
    szakasz = 0; remeg = 0; lapok = [];
    for (const f of felek) { f.s = 0; f.kozep = 0; f.esik = 0; f.ott = true; }
    for (const l of [golyok, bombak, ragacsok]) for (const o of l) o.id = -1;
    for (const g of golyok) g.nyilt = 0;
    for (const b of bombak) b.volt = false;
    hossz.fill(0); kedv.reset(); loccs.clear(); szilank.clear();
  }
  const csobban = (x: number, z: number, db: number, ero: number) => { loccs.burst(x, savY + 0.2, z, db, SAV, ero * 0.6, 0.24, savY, 1.5); loccs.burst(x, savY + 0.2, z, db >> 1, HAB, ero * 0.45, 0.16, savY, 1.9); };

  return {
    root, shot, background: '#6d53a0', shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (e.type === 'cue' && e.cue === 'dobb') remeg = Math.max(remeg, 0.3);
      if (!p) return;
      const y = lapok.length ? felszin(lapok, p.x) + p.y : p.y;
      if (e.type === 'fell') csobban(p.x, p.z, 26, 9);
      else if (e.type === 'hit' && e.by === undefined) particles.burst(p.x, y + 0.8, p.z, 14, COLORS[e.slot], 6);
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, y + 1.6, p.z, 16, '#ff3355', 6); particles.burst(p.x, y + 1.6, p.z, 10, '#ffffff', 7); }
      else if (e.type === 'safe') particles.burst(p.x, y + 0.5, p.z, 8, '#ffffff', 6);
    },
    update(s, { poses, figures, time, dt, particles, blasts }) {
      const t = s.talca;
      if (!t) return;
      if (!kesz) {
        // Egyszer, az első képkockán: a figurák csak itt érhetők el.
        kesz = true;
        poses.forEach((p, i) => p.node.traverse((o) => {
          if (!(o instanceof SkinnedMesh)) return;
          const m = new SkinnedMesh(o.geometry, korom[i].anyag);
          m.bind(o.skeleton, o.bindMatrix);
          m.frustumCulled = false; m.renderOrder = 3; m.visible = false;
          korom[i].halo.push(m); root.add(m);
        }));
      }
      loccs.update(dt); szilank.update(dt);
      const puha = 1 - Math.exp(-32 * dt), k = t.szakasz, elso = szakasz === 0;

      // -------- szakaszváltás: ami leválik, az lezuhan
      if (k !== szakasz) {
        if (!elso) {
          remeg = 0.45;
          if (k === 3) { szilank.burst(0, 0.4, 0, 30, FEM, 9, 0.3); for (const z of [-3, 0, 3]) particles.burst(0, 0.3, z, 8, '#ffe45c', 7); }
        }
        szakasz = k;
      }
      savY = t.sav; sav.position.y = savY; savM.uniforms.ido.value = time;
      lapok = t.lapok;
      felek.forEach((f, n) => {
        const ket = k >= 3, mienk = t.lapok.find((l) => (ket ? Math.sign(l.kozep) === f.o : true));
        if (mienk) { f.s += (mienk.s - f.s) * (elso ? 1 : puha); f.kozep = mienk.kozep; f.esik = 0; f.ott = true; } else {
          if (f.ott) { f.ott = false; csobban(f.kozep, 0, 40, 13); csobban(f.kozep, 3, 20, 10); }
          f.esik += dt;
        }
        const raz = t.vesz === n ? 0.09 * Math.sin(time * 47 + n) : 0, le = f.esik * f.esik * 14;
        f.node.visible = le < 9;
        f.node.position.set(f.kozep, -le + raz, 0);
        f.node.rotation.set(f.esik * 0.7, 0, -Math.atan(f.s) + f.o * f.esik * 0.9 + raz * 0.12);
        // A dőlés a képen se rövidítse meg a tálcát: a szabály vízszintesen mér.
        f.node.scale.x = Math.sqrt(1 + f.s * f.s);
        for (const g of f.node.children) if (g !== f.torek && g !== f.perem) g.position.x = -f.kozep;
        const zuhan = (o: Object3D, x: number, van: boolean, ir: number) => {
          const u = (o.userData.t = van ? 0 : (o.userData.t ?? 0) + dt), volt = o.userData.y ?? 0, y = -13 * u * u;
          o.visible = y > -9; o.position.set(x - f.kozep + ir * u * 2.2, y, 0); o.rotation.z = -ir * u * 2.6;
          if (volt > savY && y <= savY) csobban(x + ir * u * 2.2, 0, 24, 9);
          o.userData.y = y;
        };
        zuhan(f.perem, f.o * (FEL_X + 0.2), k === 1, f.o);
        zuhan(f.torek, f.o * RES / 4, k < 3, 0);
        if (elso) for (const o of [f.perem, f.torek]) if (o.userData.t) { o.userData.t = 9; o.visible = false; }
        const vegen = mienk ? felszin([mienk], f.o * FEL_X) - savY : 9;
        f.veg.material.opacity = k > 1 ? 0.75 * clamp01(1 - (vegen - 0.05) / 0.75) * (0.75 + 0.25 * Math.sin(time * 16)) : 0;
        if (mienk && k > 1 && vegen < 0.25 && Math.random() < dt * 22) loccs.burst(f.o * (FEL_X - Math.random()), savY + 0.1, (Math.random() - 0.5) * 2 * FEL_Z, 2, HAB, 2.6, 0.13, savY, 1.6);
      });
      const oldal = k === 4 && t.lapok[0] ? Math.sign(t.lapok[0].kozep) : 0;
      csuklo.position.y += ((k < 3 ? 0 : -6) - csuklo.position.y) * (1 - Math.exp(-5 * dt));
      dugattyuk.forEach((d, n) => { const o = n ? 1 : -1; d.position.y += ((k < 3 || (oldal && oldal !== o) ? -6 : 0) - d.position.y) * (1 - Math.exp(-9 * dt)); });
      const reped = k === 2 && t.valt > 0 ? 1 - t.valt / 3 : 0;
      repedes.forEach((m, i) => { m.visible = reped * 12 > i; if (m.visible) { fektet(m, 0, (i - 5.5) * 0.78, 0.02); m.rotation.y = i % 2 ? 0.62 : -0.62; } });
      buborek.forEach(({ o, x, z, f }) => { const u = (time * 0.7 + f) % 1; o.position.set(x + Math.sin(f * 40 + Math.floor(time * 0.7 + f)) * 1.1, savY + 0.05 + 0.1 * u, z); o.scale.setScalar(0.26 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.001); });

      // ------------------------------------------------------- golyók
      const osszes = <T extends { id: number }, O extends { id: number }>(pool: O[], items: readonly T[], uj: (o: O, it: T) => void) => {
        // Egy tárgyat végig ugyanaz a modell mutat.
        for (const o of pool) if (!items.some((it) => it.id === o.id)) o.id = -1;
        return pool.map((o) => {
          let it = items.find((v) => v.id === o.id);
          if (!it) { it = items.find((v) => !pool.some((q) => q.id === v.id)); if (it) { o.id = it.id; uj(o, it); } }
          return it;
        });
      };
      osszes(golyok, t.golyok, (o) => { o.nyilt = 0; o.forog.rotation.set(0, 0, 0); }).forEach((g, n) => {
        const o = golyok[n], kint = g && g.k > 0;
        o.nyilt += ((kint ? 1 : 0) - o.nyilt) * (1 - Math.exp(-(kint ? 9 : 6) * dt));
        o.node.visible = !!g; o.cso.visible = o.nyilt > 0.02;
        if (!g) { for (const v of o.nyilak) v.visible = false; o.cso.position.x += Math.sign(o.cso.position.x) * dt * 6; return; }
        // Induláskor a cső rúg egyet hátra.
        o.cso.position.set(g.ol * (FEL_X + 3.3 + (1 - o.nyilt) * 5), 2.05 + (kint ? 0.07 * Math.sin(time * 34) * (1 - g.k / JELZES.golyo) : 0), g.z);
        o.cso.rotation.z = g.ol * 0.16; o.belso.position.x = -g.ol * 1.64;
        const meret = g.by < 0;
        o.gep.visible = meret; o.pant.forEach((p, i) => (p.visible = i === g.by));
        // Az első szakaszban átbukik a peremen.
        const perem = k === 1 ? 1.35 * smooth(1 - Math.abs(Math.abs(g.x) - FEL_X - 0.2) / 1.7) : 0;
        const y = g.k > 0 ? 0 : Math.max(perem - g.y, 0) + felszin(lapok, g.x), bil = kint ? 0.22 * Math.sin(time * 13) * smooth(1 - g.k / JELZES.golyo) : 0;
        o.node.position.set(kint ? g.ol * (FEL_X + 1.9 + 0.5 * clamp01(g.k)) + bil : g.x, g.y + y + GOLYO_R - (kint ? 0.3 : 0), g.z);
        o.forog.rotation.z += kint ? -bil * dt * 6 : -g.vx * dt / GOLYO_R;
        // Nyilak a sávjában: a rajtig egyre erősebben futnak végig.
        o.m.color.set(g.by < 0 ? JEL : COLORS[g.by]);
        o.m.opacity = kint ? 0.25 + 0.7 * smooth(1 - g.k / JELZES.golyo) : Math.max(0, o.m.opacity - dt * 3);
        o.nyilak.forEach((v, i) => {
          const x = -g.ol * (((i + (time * 2.2) % 1) / 8) * 2 - 1) * FEL_X;
          v.visible = fektet(v, x, g.z, 0.05) && o.m.opacity > 0.02;
          v.rotation.y = 0; v.scale.set(-g.ol, 1, 1.05);
        });
      });

      // ------------------------------------------------------- bombák
      osszes(bombak, t.bombak, (o) => { o.volt = true; o.test.rotation.set(0, 0, 0); }).forEach((b, n) => {
        const o = bombak[n];
        if (!b && o.volt) {
          // Eltűnt: vagy a savba esett, vagy most robbant.
          o.volt = false;
          if (o.y < savY + 0.6) csobban(o.x, o.z, 18, 8);
          else {
            blasts.add(o.x, o.z, ROBBAN + 0.4);
            particles.burst(o.x, o.y + 0.5, o.z, 26, '#ffb12e', 13); particles.burst(o.x, o.y + 0.5, o.z, 16, '#2a2433', 9);
            remeg = 0.35;
          }
        }
        o.node.visible = !!b;
        const fold = b && melyik(lapok, b.x, b.z) >= 0;
        o.gyuru.visible = o.telik.visible = !!fold;
        if (!b) return;
        const y = felszin(lapok, b.x), hull = b.k > ZSINOR, ido = clamp01(b.k / ZSINOR), veg = 1 - ido;
        o.test.rotation.z -= (b.x - o.x) / BOMBA_R * (hull ? 0 : 0.6); o.test.rotation.x += (b.z - o.z) / BOMBA_R * (hull ? 0 : 0.6);
        o.x = b.x; o.y = b.y + y; o.z = b.z;
        const duzzad = hull ? 0 : veg * veg * 0.32 + 0.1 * veg * Math.sin(time * (14 + 30 * veg));
        o.node.position.set(b.x, b.y + y + BOMBA_R, b.z); o.node.scale.setScalar(1.25 * (1 + duzzad));
        o.fekete.material.emissive.setRGB(hull ? 0 : 0.9 * clamp01(Math.sin(time * (9 + 26 * veg)) * veg * 1.6), 0, 0);
        o.zsinor.scale.y = 0.6 * (0.15 + 0.85 * ido); o.zsinor.position.y = 0.62 + 0.28 * (0.15 + 0.85 * ido);
        o.szikra.position.set(0.03 + 0.12 * ido, 0.68 + 0.56 * ido, 0); o.szikra.rotation.z = time * 9; o.szikra.scale.setScalar(0.7 + 0.45 * Math.abs(Math.sin(time * 31)));
        const jon = hull ? clamp01(1 - (b.k - ZSINOR) / JELZES.bomba) : 1;
        fektet(o.gyuru, b.x, b.z, 0.06); fektet(o.telik, b.x, b.z, 0.05);
        o.gyuru.scale.setScalar(1.5 - 0.5 * smooth(jon)); o.gyuru.material.opacity = 0.25 + 0.65 * jon;
        // A kitöltött kör a zsinórral együtt nő: mire a gyűrűig ér, robban.
        o.telik.scale.setScalar(hull ? 0.12 + 0.12 * jon : 0.24 + 0.76 * veg);
      });

      // -------------------------------------------------- rugók, rágó, tasak
      rugok.forEach((o, n) => {
        const f = t.rugok[n];
        o.node.visible = !!f && fektet(o.node, f?.x ?? 0, f?.z ?? 0, 0);
        if (!f) return;
        const jon = clamp01((JELZES.rugo - f.k) / 0.2), rug = [1.5, 1, 0.5].reduce((m, at) => m + reng(at - f.k, 44, 9), 0), ki = f.k <= 0 ? smooth(-f.k / 0.07) * (1 - smooth((-f.k - 0.2) / 0.45)) : 0;
        o.node.scale.setScalar(jon);
        o.node.rotation.y = 0; o.fedel.position.y = 0.16 * Math.abs(rug) + ki * 1.9 + (f.k <= 0 ? 0.25 * reng(-f.k - 0.07, 38, 8) : 0); o.fedel.rotation.z = rug * 0.16;
        o.spiral.visible = o.fedel.position.y > 0.05; o.spiral.scale.y = Math.max(0.05, o.fedel.position.y);
      });
      osszes(ragacsok, t.ragacs, () => {}).forEach((f, n) => {
        const o = ragacsok[n];
        o.node.visible = !!f && f.k <= 0; o.folt.visible = !!f; o.csepp.visible = !!f && f.k > 0;
        if (!f) return;
        const n2 = fektet(o.node, f.x, f.z, 0), kor = -f.k, u = clamp01(1 - f.k / JELZES.ragacs);
        fektet(o.folt, f.x, f.z, 0.04);
        o.folt.scale.setScalar(f.k > 0 ? 0.35 + 0.65 * u : 1.04); o.folt.material.opacity = f.k > 0 ? 0.2 + 0.4 * u : 0.35 * (n2 ? 1 : 0);
        // Fentről lassan megnyúlva csöppen le, és szétplaccsan.
        o.csepp.position.set(f.x, felszin(lapok, f.x) + 0.4 + 11 * (1 - u * u), f.z); o.csepp.scale.set(0.6 - 0.12 * u, 0.7 + 0.7 * u, 0.6 - 0.12 * u);
        const terul = 1 - Math.exp(-14 * kor) + 0.12 * reng(kor, 22, 6), el = 1 - smooth((kor - 7.2) / 0.8);
        o.tocsa.scale.set(terul * el, Math.max(0.02, el * (1 + 1.6 * Math.exp(-9 * kor))), terul * el);
      });
      tasak.visible = tasakGyuru.visible = !!t.infuzio;
      if (t.infuzio) {
        const f = t.infuzio, y = felszin(lapok, f.x), g = tasak.userData.g as Group;
        tasak.position.set(f.x, y + f.y, f.z); g.rotation.set(-0.35, 0.5 * Math.sin(time * 2.4), 0.12 * Math.sin(time * 5)); g.position.y = 0.95 + 0.18 * Math.abs(Math.sin(time * 5));
        tasakGyuru.visible = fektet(tasakGyuru, f.x, f.z, 0.07); tasakGyuru.scale.setScalar(1 + 0.16 * Math.sin(time * 9) + f.y * 0.08);
      }

      // --------------------------------------------------- játékosok
      const eltol = poses.map(() => 0);
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) {
        if (s.lives[i] <= 0 || s.lives[j] <= 0 || Math.abs(poses[i].z - poses[j].z) > 1) continue;
        const dx = poses[i].x + eltol[i] - poses[j].x - eltol[j], el = Math.max(0, 1.12 - Math.abs(dx)) * 0.5 * (dx < 0 ? -1 : 1);
        eltol[i] += el; eltol[j] -= el;
      }
      const esett = t.baj.some((b, i) => b === 'csont' && t.ota[i] < 1.4) || s.phase === 'vege';
      poses.forEach((p, i) => {
        const f = figures[i], cs = csontok[i], kr = korom[i], cimke = cimkek[i], gy = gyuruk[i], n = s.lives[i];
        cs.node.visible = cimke.mesh.visible = gy.visible = szemek[i].visible = false;
        for (const h of kr.halo) h.visible = false;
        p.clip = null; p.floor = null;
        if (!f || f.out || n < 0) return;
        const baj = t.baj[i], ota = t.ota[i], savban = baj === 'csont' && ota < CSONT && s.phase !== 'vege';
        if (savban) {
          // Kibukkan a savból, kétszer integet, aztán gluggy.
          p.node.visible = false; cs.node.visible = true;
          const fel = smooth(ota / 0.22) * (1 - smooth((ota - 0.85) / 0.3)), x = Math.max(-12.6, Math.min(12.6, p.x));
          cs.node.position.set(x, savY - 2.5 + 2.35 * fel + 0.12 * Math.sin(ota * 18), p.z); cs.node.scale.setScalar(1.25);
          cs.node.rotation.z = 0.16 * Math.sin(ota * 11); cs.all.position.y = -0.52 - 0.13 * Math.abs(Math.sin(ota * 19));
          cs.kar.forEach((k, m) => { const o = m ? 1 : -1; k.rotation.z = -o * (0.55 + 0.35 * Math.sin(ota * 17)); (k.userData.also as Group).rotation.z = o * (0.35 + 0.6 * Math.sin(ota * 17 + 1)); });
          return;
        }
        if (n === 0) { p.floor = ERKELY.y; p.clip = kedv.valt(i, esett ? 'Laugh' : ota < 3 ? 'Sad' : 'Idle', dt, 6); return; }
        const le = f.y < -0.5, y = felszin(lapok, p.x), l = lapok[melyik(lapok, p.x, p.z, 0.2)], sebes = Math.hypot(f.vx, f.vz);
        p.node.position.y += y;
        p.floor = l && !le ? y : null;
        // Belenéz a lejtőbe: a lába a tálcán, a teste félig egyenesen.
        p.node.rotation.z = l && !f.air ? -Math.atan(l.s) * 0.55 * Math.cos(f.angle) : 0;
        p.node.rotation.x = l && !f.air ? Math.atan(l.s) * 0.55 * Math.sin(f.angle) : 0;
        if (baj === 'lapos' && ota < LAPOS + 0.5) {
          const lapul = ota < 0.07 ? ota / 0.07 : ota < LAPOS ? 1 : Math.exp(-9 * (ota - LAPOS)) * Math.cos(24 * (ota - LAPOS));
          p.node.scale.y *= Math.max(0.09, 1 - 0.9 * lapul); p.node.scale.x *= 1 + 0.6 * lapul; p.node.scale.z *= 1 + 0.6 * lapul;
        }
        // Felrepítve szaltózik, amíg földet nem ér.
        hossz[i] = f.air && !le && (baj === 'rugo' || baj === 'korom' || baj === 'csip') && ota < 1.6 ? hossz[i] + dt : 0;
        if (hossz[i]) p.node.rotation.x += Math.PI * 2 * smooth(ota / (baj === 'rugo' ? 0.95 : 0.6));
        if (le) { p.node.rotation.z = 0.5 * Math.sin(time * 15); p.node.rotation.x = 0.35 * Math.cos(time * 12); }
        const sotet = baj === 'korom' ? 1 - smooth((ota - KORMOS + 0.5) / 0.5) : 0;
        kr.anyag.opacity = 0.93 * sotet;
        for (const h of kr.halo) h.visible = sotet > 0.02;
        szemek[i].visible = sotet > 0.6;
        szemek[i].position.set(p.x, y + f.y + 1.35, p.z + 0.75);
        szemek[i].scale.y = (ota * 2.3) % 1 > 0.84 ? 0.12 : 1;
        if (sotet > 0.5 && Math.random() < dt * 14) particles.burst(p.x, y + f.y + 2.2, p.z, 1, '#4a4356', 1.6);
        if (baj === 'csip' && ota < 0.9 && Math.random() < dt * 30) loccs.burst(p.x, y + f.y + 0.2, p.z, 1, SAV, 2, 0.14, y - 0.5, 1);
        const felo = t.bombak.some((b) => b.k < 1.3 && Math.hypot(b.x - p.x, b.z - p.z) < ROBBAN) || (y < savY + 0.5 && !f.air);
        let cel: Clip = s.win.includes(i) ? 'Win' : le ? 'Fall' : f.stunned && baj !== 'lapos' ? 'Hit' : f.air ? 'Jump' : sebes > 1.4 ? 'Run' : felo ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
        if (cel === 'Hit' && ota > 0.5) cel = 'Dizzy';
        p.clip = kedv.valt(i, cel, dt, 0);
        // Védett: a gyűrűje lüktet.
        const v = s.ved[i];
        gy.visible = !le && !!l; fektet(gy, p.x, p.z, 0.075); gy.scale.setScalar(v ? 1.12 + 0.22 * Math.sin(time * 18) : 1);
        gy.material.opacity = f.air ? 0.45 : 1;
        cimke.mesh.visible = !le; cimke.mutat(n);
        cimke.mesh.position.set(p.x + eltol[i], y + 0.25, p.z + 1.35);
      });

      // ---------------------------------------------- felirat és rázkódás
      const mp = Math.ceil(t.valt);
      felirat(s.phase === 'vege' ? 'EGYENSÚLYBAN MARADT!' : t.vesz >= 0 ? `${t.vesz ? 'A JOBB' : 'A BAL'} FÉL LESZAKAD!` : t.valt ? (k === 1 ? `LETÖRIK A PEREM: ${mp}` : `KETTÉTÖRIK: ${mp}`) : k === 4 ? 'EMELKEDIK A SAV!' : t.infuzio ? '+1 ÉLET A MÉLYEBB OLDALON!' : FINALS.talca,
        t.valt || t.vesz >= 0 ? '#ffb347' : t.infuzio ? '#ff8fa8' : '#d8ff8a');
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 1.6;
      // Az utolsó félre lassan rááll a kamera.
      pan += (0.62 * oldal * FEL_KOZEP - pan) * (elso ? 1 : 1 - Math.exp(-1.4 * dt));
      shot.x = pan + r * Math.sin(time * 71); shot.y = KAMERA_Y + r * Math.sin(time * 83 + 1);
    },
  };
}
