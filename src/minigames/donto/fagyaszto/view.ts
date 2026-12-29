import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, ShadowMaterial, PlaneGeometry, SphereGeometry, type Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FINALS } from '../../../shared/dontok.ts';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, cap, gauge, oval, put, rim, white } from '../../asztal.ts';
import { Kedv, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { bevonat, bomba, csontvaz, fekvo, jel, nyil, oszlop, parosit, reng, savto, SZIN, tasak } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { hatter } from './hatter.ts';
import {
  BEFAGY, BOMBA_R, CSONT, ERKELY, FEL_X, FEL_Z, JELZES, LAPOK, lapN, lapX, lapZ, LEHEL, ROBBAN, SAV_Y, SUGAR_Y, sugarUt, TART, TX, TZ, VIRAG_R, ZSINOR, type FagyasztoState,
} from './state.ts';

const JEG = '#bfe0f0', ZSELE = '#8fc6e0', KARC = '#ffffff', MELY = '#2c4a63', FAGY = '#bdeafc', SUGAR = '#8fe0ff';
const KORMOS = 1.5, HAVAS = 1.9;
/** Vékony, fekvő csík két pont között. */
function vonal(o: Object3D, x: number, z: number, x2: number, z2: number, y: number, w: number) {
  const dx = x2 - x, dz = z2 - z, d = Math.hypot(dx, dz);
  o.position.set((x + x2) / 2, y, (z + z2) / 2); o.rotation.y = Math.atan2(dx, dz); o.scale.set(w, 1, Math.max(0.001, d));
}

/** A Fagyasztó színpada: egy kihúzott hűtőfiók jege, alatta sav, mögötte az ajtó. */
export function fagyaszto(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: 1.35, z: -1, width: 21.8, height: 12.26, pitch: 34, fov: 24 };
  const hat = hatter(root, shot.pitch);
  const sav = savto(root, FEL_X * 2 + 1.2, FEL_Z * 2 + 5.4);

  // ------------------------------------------------------------- a jég
  const testG = new RoundedBoxGeometry(TX, 0.86, TZ, 4, 0.16), tetoG = new RoundedBoxGeometry(TX - 0.1, 0.12, TZ - 0.1, 2, 0.05), zs = zsele(ZSELE, { atlatszo: 0.97, buborek: 1.6 });
  const arnyek = new ShadowMaterial({ color: '#1d4f70', opacity: 0.3 }), arnyG = new PlaneGeometry(TX - 0.1, TZ - 0.1).rotateX(-Math.PI / 2);
  const repM = jel(MELY, 0.85), vonalG = new BoxGeometry(1, 0.02, 1);
  const lapok = Array.from({ length: LAPOK }, (_, n) => {
    const node = put(root, new Group(), lapX(n), 0, lapZ(n)), f = (k: number) => { const q = Math.sin(n * 91.7 + k * 47.3) * 43758.5; return q - Math.floor(q); };
    const test = put(node, new Mesh(testG, zs), 0, -0.47, 0);
    const teto = box(node, JEG, 0, -0.06, 0, 1, 1, 1); teto.geometry = tetoG; teto.receiveShadow = false; teto.castShadow = false;
    const ar = put(node, new Mesh(arnyG, arnyek), 0, 0.012, 0); ar.receiveShadow = true;
    // Korcsolyakarcok és belefagyott buborékok.
    for (let k = 0; k < 4; k++) { const a = f(k) * 3, x = (f(k + 9) - 0.5) * TX * 0.62, z = (f(k + 5) - 0.5) * TZ * 0.62, m = put(node, new Mesh(vonalG, jel(KARC, 0.85))); vonal(m, x, z, x + Math.cos(a) * (0.5 + f(k + 2) * 0.7), z + Math.sin(a) * 0.5, 0.008, 0.05); m.renderOrder = 1; }
    for (let k = 0; k < 3; k++) { const m = put(node, fekvo(new CircleGeometry(0.06 + f(k + 20) * 0.09, 14), jel('#b7dcec', 0.8)), (f(k + 30) - 0.5) * TX * 0.7, 0.009, (f(k + 40) - 0.5) * TZ * 0.7); m.renderOrder = 1; }
    // Repedések a közepéből a széléig: a nyílásig végigfutnak.
    const rep: Mesh[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k + f(k + 60) * 0.7) / 6 * Math.PI * 2, r1 = 0.75, r2 = 1.55, b = a + (f(k + 70) - 0.5) * 0.9;
      for (const [x, z, x2, z2] of [[0, 0, Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(b) * r2, Math.sin(b) * r2]]) { const m = put(node, new Mesh(vonalG, repM)); vonal(m, x, z, x2, z2, 0.016, 0.085); m.renderOrder = 2; m.visible = false; rep.push(m); }
    }
    return { node, test, rep, esik: 9, volt: false, f: f(80) };
  });
  // A leendő gödör kerete: sötét, sarkos vonal, ami beleég a jégbe.
  const keretM = jel(MELY, 0.9), keretek = Array.from({ length: 5 }, () => {
    const node = put(root, new Group()), w = TX - 0.24, d = TZ - 0.24;
    for (const o of [-1, 1]) { const a = put(node, new Mesh(vonalG, keretM), 0, 0.02, o * d / 2), b = put(node, new Mesh(vonalG, keretM), o * w / 2, 0.02, 0); a.scale.set(w, 1, 0.13); b.scale.set(0.13, 1, d); a.renderOrder = b.renderOrder = 2; }
    return node;
  });

  // -------------------------------------------------------- fagyasztósugár
  // Három fúvóka, a két oldalfalban és hátul. Mindegyik előbújik, ha ő jön.
  const fuvokak = [-1, 0, 1].map((h) => {
    const node = put(root, new Group(), h ? h * (FEL_X + 0.4) : 0, SUGAR_Y, h ? 0 : -FEL_Z - 0.4), fej = put(node, new Group());
    oval(fej, white, 0, 0, 0, 0.62); rim(fej, SZIN.sotet, 0, 0, 0.3, 0.5, 0.1); cap(fej, SZIN.kek, 0, 0, 0.55, 0.36, 0.7); rim(fej, white, 0, 0, 0.92, 0.36, 0.1);
    const izzo = put(fej, new Mesh(new SphereGeometry(0.3, 16, 12), new MeshBasicMaterial({ color: SUGAR, toneMapped: false })), 0, 0, 0.92);
    return { h, node, fej, izzo, fel: 0 };
  });
  const csoG = new CylinderGeometry(1, 1, 1, 14).rotateX(Math.PI / 2), magM = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), burokM = jel(SUGAR, 0.55), savM = jel('#59b9e6', 0.35);
  const sugarak = Array.from({ length: 2 }, () => {
    const szakaszok = Array.from({ length: 3 }, () => ({ mag: put(root, new Mesh(csoG, magM)), burok: put(root, new Mesh(csoG, burokM)), padlo: put(root, new Mesh(vonalG, savM)), csill: put(root, new Mesh(new SphereGeometry(1, 14, 10), magM)) }));
    const m = jel('#3f9cc9', 0.9), nyilak = Array.from({ length: 4 }, () => { const o = nyil(m); root.add(o); return o; });
    return { id: -1, szakaszok, nyilak, m };
  });

  // -------------------------------------------------------- hógolyó
  const goly = Array.from({ length: 4 }, () => {
    const node = put(root, new Group()), forog = put(node, new Group());
    oval(forog, '#f7fcff', 0, 0, 0, 1);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 8, q = Math.sqrt(1 - y * y); oval(forog, i % 4 ? '#ffffff' : '#d5e8f2', Math.cos(a) * q * 0.86, y * 0.86, Math.sin(a) * q * 0.86, 0.24 + (i % 3) * 0.05); }
    // Morcos szénszemek és répaorr: a fehér jégen is látni, hogy gurul.
    for (const o of [-1, 1]) { oval(forog, SZIN.sotet, o * 0.34, 0.3, 0.94, 0.17, 0.2, 0.12); const m = box(forog, SZIN.sotet, o * 0.36, 0.62, 0.92, 0.46, 0.12, 0.14, 0.05); m.rotation.z = -o * 0.45; oval(forog, SZIN.sotet, o * 0.34, 0.3, -0.98, 0.17, 0.2, 0.12); }
    oval(forog, '#e9a873', 0, 0.02, 1.12, 0.13, 0.13, 0.36); for (let i = 0; i < 5; i++) oval(forog, SZIN.sotet, (i - 2) * 0.17, -0.42 + 0.05 * (2 - Math.abs(i - 2)) , 0.96, 0.07);
    const sal = COLORS.map((c) => { const s = rim(node, c, 0, 0, 0, 0.98, 0.13); s.rotation.x = Math.PI / 2; return s; });
    const m = jel('#5f8faf', 0), nyilak = Array.from({ length: 8 }, () => { const o = nyil(m); root.add(o); return o; });
    return { id: -1, node, forog, sal, m, nyilak, x: 0, y: 0, z: 0, volt: false };
  });

  // -------------------------------------------------------- jégvirág
  const tuskeG = new ConeGeometry(0.22, 1, 5).translate(0, 0.5, 0), tuskeM = zsele('#4d93bd', { atlatszo: 0.96 }), kristG = new OctahedronGeometry(0.34);
  const viragok = Array.from({ length: 4 }, () => {
    const node = put(root, new Group()), alap = put(node, fekvo(new CircleGeometry(VIRAG_R, 6), jel('#4d93bd', 0.55)), 0, 0.02, 0), kor = put(node, fekvo(new RingGeometry(VIRAG_R - 0.12, VIRAG_R, 36), jel(MELY, 0.75)), 0, 0.03, 0);
    const tuskek = Array.from({ length: 13 }, (_, i) => { const kint = i < 8, a = i / (kint ? 8 : 5) * Math.PI * 2 + (kint ? 0 : 0.3), q = kint ? 0.82 : 0.38, m = put(node, new Mesh(tuskeG, tuskeM), Math.sin(a) * q, 0, Math.cos(a) * q); m.rotation.set(Math.cos(a) * (kint ? 0.65 : 0.25), 0, -Math.sin(a) * (kint ? 0.65 : 0.25)); m.castShadow = true; m.userData.h = kint ? 0.62 : 0.95; return m; });
    put(node, new Mesh(kristG, tuskeM), 0, 0.45, 0);
    return { id: -1, node, alap, kor, tuskek, volt: false, x: 0, z: 0 };
  });

  const bombak = Array.from({ length: 6 }, () => ({ ...bomba(root, BOMBA_R, ROBBAN), volt: false, x: 0, y: 0, z: 0 })), taska = tasak(root);
  // Széllökés: nagy, gömbölyű fehér csíkok.
  const szelM = jel('#ffffff', 0), szelG = new SphereGeometry(1, 12, 8), szelek = Array.from({ length: 22 }, (_, i) => { const m = put(root, new Mesh(szelG, szelM)); m.renderOrder = 4; return { m, x: Math.sin(i * 12.9) * FEL_X * 1.1, z: Math.cos(i * 7.7) * FEL_Z, y: 0.5 + (i * 7 % 5) * 0.5, f: (i * 0.618) % 1 }; });

  // -------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch);
  for (const c of cimkek) { const m = c.mesh.material as MeshBasicMaterial; m.depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.72); }
  /** Láb körüli gyűrű: körbeér, ha tölt a lehelet. */
  const SZEL = 48, gyuruk = COLORS.map((color) => {
    const also = fekvo(new RingGeometry(0.7, 0.92, SZEL), jel('#ffffff', 0.75)), m = fekvo(new RingGeometry(0.7, 0.92, SZEL), jel(color, 1)); root.add(also, m); m.renderOrder = 3; return { m, also };
  });
  const csontok = COLORS.map((c) => csontvaz(root, c)), kedv = new Kedv(COLORS.length);
  const korom = bevonat(root, '#1d1a26', shot.pitch), ho = bevonat(root, '#f4fbff', shot.pitch), derM = bevonat(root, FAGY, shot.pitch, false);
  // Jégkocka: zselés, gömbölyű élű tömb, kívül fehér élekkel, a homlokán és a tetején futnak a repedések.
  const kockaG = new RoundedBoxGeometry(1.86, 2.55, 1.86, 5, 0.26), kockaM = zsele('#55b2e2', { atlatszo: 0.4, feny: 1 }), elG = new CylinderGeometry(0.085, 0.085, 1, 8), elM = jel('#f4fcff', 0.85), sapkaG = new RoundedBoxGeometry(1.96, 0.26, 1.96, 4, 0.12), torM = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), torM2 = new MeshBasicMaterial({ color: '#3c7ea3', toneMapped: false }), torG = new BoxGeometry(1, 1, 0.05);
  const dersM = zsele('#e2f4fc', { atlatszo: 0.93 }), tetoM = zsele('#d3effb', { atlatszo: 0.56 });
  const kockak = COLORS.map((color, s) => {
    const node = put(root, new Group()), test = put(node, new Group(), 0, 1.22, 0), h = put(test, new Mesh(kockaG, kockaM)); h.renderOrder = 6; h.castShadow = true;
    for (const x of [-0.84, 0.84]) for (const z of [-0.84, 0.84]) { const m = put(test, new Mesh(elG, elM), x, 0, z); m.scale.y = 2; m.renderOrder = 7; }
    for (const y of [-1.18, 1.18]) for (const z of [-0.84, 0.84]) { const m = put(test, new Mesh(elG, elM), 0, y, z); m.rotation.z = Math.PI / 2; m.scale.y = 1.35; m.renderOrder = 7; }
    // Dérsapka és dértalp: ettől messziről is tömör kocka.
    for (const y of [-1.2, 1.24]) { const m = put(test, new Mesh(sapkaG, y < 0 ? dersM : tetoM), 0, y, 0); m.renderOrder = 7; m.castShadow = true; }
    // Csillanás a bal felső sarokban.
    for (const [x, y, l] of [[-0.55, 0.75, 0.5], [-0.38, 0.62, 0.8]]) { const m = put(test, new Mesh(torG, jel('#ffffff', 0.8)), x, y, 0.95); m.scale.set(0.09, l, 1); m.rotation.z = -0.6; m.renderOrder = 8; }
    // Tíz törtvonal: minden nyomkodással több látszik, és egyre hosszabbak.
    const rep = Array.from({ length: 10 }, (_, i) => {
      const g = put(test, new Group()), a = i * 2.51 + s, teteje = i % 5 === 4;
      if (teteje) { g.position.set(0, 1.38, 0); g.rotation.x = -Math.PI / 2; } else g.position.set(0.15 * Math.cos(a), 0.05 + 0.2 * Math.sin(a), 0.945);
      let x = 0, y = 0;
      for (let k = 0; k < 3; k++) {
        const b = a + (k % 2 ? 0.55 : -0.45), l = 0.31 - k * 0.05, x2 = x + Math.cos(b) * l, y2 = y + Math.sin(b) * l * (teteje ? 0.9 : 1.15);
        for (const [m, w, z] of [[torM2, 0.19, 0], [torM, 0.09, 0.03]] as const) { const v = put(g, new Mesh(torG, m), (x + x2) / 2, (y + y2) / 2, z); v.rotation.z = b; v.scale.set(l * 1.12, w * (1 - k * 0.22), 1); v.renderOrder = 8; }
        x = x2; y = y2;
      }
      return g;
    });
    // Nyomkodj! Ugráló gomb a kocka fölött.
    const gomb = put(node, new Group(), 0, 3.4, 0); gomb.rotation.x = 0.55;
    oszlop(gomb, white, 0, 0, 0, 0.52, 0.22); const sapka = oszlop(gomb, color, 0, 0.24, 0, 0.38, 0.32);
    node.visible = false;
    return { node, test, rep, gomb, sapka, jeg: -1, uj: 9, lok: 9 };
  });
  // Lehelet: tömör, gömbölyű páracsomók és a kúp a jégen.
  const kupG = new CircleGeometry(LEHEL.tav, 24, Math.PI / 2 - LEHEL.szog, LEHEL.szog * 2), paraM = zsele('#e4f6ff', { atlatszo: 0.86, feny: 0.4 }), paraG = new SphereGeometry(1, 14, 10);
  const leh = COLORS.map((color) => {
    const node = put(root, new Group()), kup = put(node, fekvo(kupG, jel(FAGY, 0)), 0, 0.03, 0), el = put(node, fekvo(new RingGeometry(LEHEL.tav - 0.16, LEHEL.tav, 24, 1, Math.PI / 2 - LEHEL.szog, LEHEL.szog * 2), jel(color, 0)), 0, 0.035, 0);
    // A kör síkjában fölfelé mutat, fektetve -z felé: megfordítva előre néz.
    kup.rotation.y = el.rotation.y = Math.PI;
    const para = Array.from({ length: 9 }, (_, i) => { const m = put(node, new Mesh(paraG, paraM)); m.renderOrder = 5; return { m, a: ((i * 0.618) % 1 - 0.5) * 1.7 * LEHEL.szog, s: i / 9, r: 0.34 + (i * 5 % 4) * 0.09 }; });
    return { node, kup, el, para };
  });

  const felirat = gauge(root, 0, 1.12, -FEL_Z - 1.35, 8.4, 1.02, 20);
  const loccs = new Zapor(110, 'csepp', 0.5), szilank = new Zapor(90, 'szilank', 0.7), hoesik = new Zapor(60, 'csepp', 0.35);
  root.add(loccs.mesh, szilank.mesh, hoesik.mesh);

  let szakasz = 0, remeg = 0, valaki = 0;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches, most = { t: null as FagyasztoState | null };
  const porgas = COLORS.map(() => 0);
  const csobban = (x: number, z: number, db: number, ero: number) => { loccs.burst(x, SAV_Y + 0.2, z, db, SZIN.sav, ero * 0.6, 0.24, SAV_Y, 1.5); loccs.burst(x, SAV_Y + 0.2, z, db >> 1, SZIN.hab, ero * 0.45, 0.16, SAV_Y, 1.9); };
  const torik = (x: number, y: number, z: number, db: number, ero: number) => { szilank.burst(x, y, z, db, '#c5ebfb', ero, 0.34); szilank.burst(x, y, z, db >> 1, '#ffffff', ero * 0.8, 0.2); };

  /** A derekánál fordul át, nem a talpánál. */
  const szaltoz = (o: Object3D, szog: number, h: number) => { o.rotation.x += szog; o.position.y += h * (1 - Math.cos(szog)); o.position.z -= h * Math.sin(szog); };

  function reset() {
    szakasz = 0; remeg = 0; hat.reset(); kedv.reset(); porgas.fill(0); loccs.clear(); szilank.clear(); hoesik.clear();
    for (const l of lapok) { l.esik = 9; l.volt = false; }
    for (const l of [sugarak, goly, viragok, bombak]) for (const o of l) o.id = -1;
    for (const l of [goly, viragok, bombak]) for (const o of l) o.volt = false;
    for (const k of kockak) { k.jeg = -1; k.uj = 9; k.lok = 9; }
    for (const f of fuvokak) f.fel = 0;
  }

  return {
    root, shot, background: '#cfe2ec', shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot], t = most.t;
      if (!p || !t) return;
      if (e.type === 'fell') csobban(p.x, p.z, 26, 9);
      else if (e.type === 'hit' && t.jeg[e.slot] >= 0) {
        const k = kockak[e.slot], by = e.by === undefined ? undefined : poses[e.by];
        k.lok = 0;
        if (by) torik((p.x + by.x) / 2, 1, (p.z + by.z) / 2, 9, 6);
      } else if (e.type === 'hit') particles.burst(p.x, p.y + 0.8, p.z, 12, t.baj[e.slot] === 'ho' ? '#ffffff' : COLORS[e.slot], 6);
      else if (e.type === 'cue' && e.cue === 'puff' && t.jeg[e.slot] >= 0) { kockak[e.slot].lok = 0; torik(p.x + Math.sign(p.x) * 0.5, 0.8, p.z, 6, 5); }
      else if (e.type === 'cue' && e.cue === 'csipp') hoesik.burst(p.x, p.y + 1, p.z, 8, '#dff5ff', 4, 0.14);
      else if (e.type === 'safe' && (e.cue === 'pukk' || e.cue === 'tikk' || (e.cue === 'ding' && t.baj[e.slot] === 'huh' && t.ota[e.slot] < 0.1))) torik(p.x, 1.1, p.z, 22, 9);
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, 1.6, p.z, 16, SZIN.sziv, 6); particles.burst(p.x, 1.6, p.z, 10, '#ffffff', 7); }
    },
    update(s, ctx) {
      const t = s.fagyaszto, { poses, figures, time, dt, particles, blasts } = ctx;
      if (!t) return;
      most.t = t;
      loccs.update(dt); szilank.update(dt); hoesik.update(dt);
      const elso = szakasz === 0, k = t.szakasz, meret = playerScale('donto', figures.filter((f) => !f.out).length), vege = s.phase === 'vege';
      if (k !== szakasz) { if (!elso) { remeg = k === 2 ? 0.5 : 0.4; if (k === 2) for (let n = 0; n < LAPOK; n += 2) torik(lapX(n) + TX / 2, 0.1, lapZ(n), 4, 6); } szakasz = k; }
      sav.mutat(SAV_Y, time, 0, 1.9);
      if (hat.mutat(k, elso, t.szel, t.valt, valaki, time, dt)) { csobban(-5, FEL_Z + 1.4, 24, 9); csobban(0, FEL_Z + 1.4, 24, 10); csobban(5, FEL_Z + 1.4, 24, 9); remeg = 0.35; }

      // ------------------------------------------------------- táblák és gödrök
      const res = k >= 2 ? 0.955 : 0.999, elo = k === 1 && t.valt > 0 ? 1 - t.valt / 3 : 0;
      for (const o of keretek) o.visible = false;
      let kn = 0;
      lapok.forEach((l, n) => {
        const g = t.godrok.find((q) => q.n === n), nyitva = !!g && g.k <= 0;
        if (nyitva && !l.volt) { l.esik = elso ? 9 : 0; if (!elso) { torik(lapX(n), 0, lapZ(n), 14, 7); remeg = Math.max(remeg, 0.22); } }
        l.volt = nyitva; l.esik += dt;
        let y = 0, dol = 0, x = 0;
        if (nyitva) {
          const vissza = g.z >= 0 && g.z < BEFAGY ? 1 - g.z / BEFAGY : -1;
          if (vissza >= 0) y = -1.9 * (1 - smooth(vissza)) ** 1.4;
          else { y = -14 * l.esik * l.esik; dol = l.esik * 1.1; if (y < SAV_Y - 0.4 && y + 14 * dt > SAV_Y - 0.4 && l.esik < 0.6) csobban(lapX(n), lapZ(n), 10, 7); }
        } else if (g) { const u = 1 - g.k / JELZES.godor; x = 0.05 * u * Math.sin(time * 55 + n); y = 0.05 * u * (Math.sin(time * 47) - 1); dol = 0.012 * u * Math.sin(time * 39); } else if (k >= 2) y = 0.025 * (Math.sin(time * 1.6 + l.f * 9) - 1);
        l.node.visible = y > -2.6;
        l.node.position.set(lapX(n) + x, y, lapZ(n)); l.node.rotation.set(dol, 0, dol * 0.6); l.node.scale.set(res, 1, res);
        const u = g && !nyitva ? 1 - g.k / JELZES.godor : elo * 0.55;
        l.rep.forEach((m, i) => { m.visible = u * 1.25 > (i % 2 ? 0.55 : 0) + (i >> 1) * 0.075; });
        if (g && !nyitva && kn < keretek.length) { const o = keretek[kn++]; o.visible = true; o.position.set(lapX(n) + x, y, lapZ(n)); o.scale.setScalar(0.35 + 0.65 * smooth(u * 1.4)); }
      });

      // ------------------------------------------------------- sugár
      const kk = poses.flatMap((p, i) => (t.jeg[i] >= 0 ? [{ x: p.x, z: p.z, r: 0.84 * meret }] : []));
      for (const f of fuvokak) {
        const g = t.sugar.find((q) => Math.sign(Math.round(q.x)) === f.h), jon = g ? (g.k > 0 ? smooth((JELZES.sugar - g.k) / 0.35) : 1 - smooth((-g.k - TART.sugar + 0.2) / 0.2)) : 0;
        f.fel += (jon - f.fel) * (1 - Math.exp(-16 * dt));
        f.node.visible = f.fel > 0.02; f.node.scale.setScalar(Math.max(0.01, f.fel));
        if (g) f.fej.rotation.y = g.a;
        f.izzo.scale.setScalar(g && g.k > 0 ? 0.5 + 0.8 * (1 - g.k / JELZES.sugar) + 0.1 * Math.sin(time * 40) : 1.25);
        f.fej.position.set(0, 0.04 * Math.sin(time * 50) * (g && g.k <= 0 ? 1 : 0), 0);
      }
      parosit(sugarak, t.sugar).forEach((g, n) => {
        const o = sugarak[n], el = !!g && g.k <= 0, ut = g ? sugarUt(g, kk) : [];
        o.szakaszok.forEach((q, i) => {
          const van = !!g && i + 1 < ut.length, a = ut[i], b = ut[i + 1];
          q.mag.visible = q.padlo.visible = van; q.burok.visible = q.csill.visible = van && el;
          if (!van) return;
          const w = el ? 0.09 + 0.02 * Math.sin(time * 60) : 0.025, elo2 = g.k > 0 ? clamp01((JELZES.sugar - g.k) / 0.5) : 1;
          vonal(q.mag, a.x, a.z, a.x + (b.x - a.x) * elo2, a.z + (b.z - a.z) * elo2, SUGAR_Y, w); q.mag.scale.y = w;
          vonal(q.burok, a.x, a.z, b.x, b.z, SUGAR_Y, 0.23); q.burok.scale.y = 0.23 + 0.03 * Math.sin(time * 47);
          vonal(q.padlo, a.x, a.z, a.x + (b.x - a.x) * elo2, a.z + (b.z - a.z) * elo2, 0.03, el ? 0.5 : 0.12);
          q.csill.position.set(b.x, SUGAR_Y, b.z); q.csill.scale.setScalar(0.3 + 0.1 * Math.sin(time * 53 + i));
          if (el && Math.random() < dt * 24) hoesik.burst(b.x, SUGAR_Y, b.z, 1, '#ffffff', 3.4, 0.12);
        });
        // Merre fordul majd: nyilak az ív mentén.
        o.m.opacity = g && g.k > 0 ? 0.9 * smooth((JELZES.sugar - g.k) / 0.3) : 0;
        o.nyilak.forEach((v, i) => { v.visible = !!g && g.k > 0; if (!g) return; const a = g.a + g.ir * (0.2 + (i + (time * 2.4) % 1) * 0.16); v.position.set(g.x + Math.sin(a) * 5.4, 0.05, g.z + Math.cos(a) * 5.4); v.rotation.y = a + (g.ir > 0 ? 0 : Math.PI); v.scale.setScalar(0.75); });
      });

      // ------------------------------------------------------- hógolyó
      parosit(goly, t.golyok, (o) => o.forog.rotation.set(0, 0, 0)).forEach((g, n) => {
        const o = goly[n];
        if (!g && o.volt) { o.volt = false; if (o.y < -0.6) csobban(o.x, o.z, 22, 8); else { hoesik.burst(o.x, 1, o.z, 26, '#ffffff', 9, 0.34); hoesik.burst(o.x, 1, o.z, 12, '#dcecf5', 6, 0.24); remeg = Math.max(remeg, 0.25); } }
        o.node.visible = !!g; for (const v of o.nyilak) v.visible = !!g && o.m.opacity > 0.02;
        if (!g) return;
        const kint = g.k > 0, ol = -Math.sign(g.vx), u = 1 - g.k / JELZES.golyo, ugrik = clamp01((0.3 - g.k) / 0.3);
        // A fal tetején billeg, onnan pottyan be.
        const x = kint ? ol * (FEL_X + 0.65 - 1.05 * ugrik) + 0.12 * Math.sin(time * 14) * u : g.x, y = kint ? 0.55 * (1 - ugrik * ugrik) + 0.6 * Math.sin(Math.PI * ugrik) : g.y, r = g.r * (kint ? smooth(u * 3) : 1);
        o.volt = true; o.x = x; o.y = y; o.z = g.z;
        o.node.position.set(x, y + r * 0.96, g.z); o.node.scale.setScalar(Math.max(0.01, r));
        o.forog.rotation.z += kint ? 0.1 * Math.sin(time * 14) * dt * 6 : -g.vx * dt / g.r;
        o.sal.forEach((m, i) => (m.visible = i === g.by));
        o.m.color.set(g.by < 0 ? '#5f8faf' : COLORS[g.by]); o.m.opacity = kint ? 0.2 + 0.65 * smooth(u) : Math.max(0, o.m.opacity - dt * 3);
        o.nyilak.forEach((v, i) => { const q = ((i + (time * 2.2) % 1) / 8) * 2 - 1, nx = -ol * q * FEL_X; v.position.set(nx, 0.05, g.z); v.rotation.y = ol > 0 ? Math.PI : 0; v.scale.setScalar(0.95); v.visible &&= !t.godrok.some((w) => w.k <= 0 && w.n === lapN(nx, g.z)); });
        if (!kint && Math.random() < dt * 14) hoesik.burst(x, 0.3, g.z, 1, '#ffffff', 2.4, 0.13);
      });

      // ------------------------------------------------------- jégvirág, bomba, tasak
      parosit(viragok, t.virag).forEach((g, n) => {
        const o = viragok[n];
        if (!g && o.volt) { o.volt = false; torik(o.x, 0.4, o.z, 12, 6); }
        o.node.visible = !!g;
        if (!g) return;
        o.volt = true; o.x = g.x; o.z = g.z; o.node.position.set(g.x, 0, g.z);
        const u = clamp01(1 - g.k / JELZES.virag), kesz = g.k <= 0, el = 1 - smooth((-g.k - TART.virag + 0.35) / 0.35);
        if (el < 0.3) o.volt = false;
        o.alap.scale.setScalar(Math.max(0.01, (0.2 + 0.8 * smooth(u)) * el)); o.alap.rotation.y = 0.2; o.kor.scale.setScalar(Math.max(0.01, el));
        o.tuskek.forEach((m, i) => { const h = kesz ? 1 + 0.35 * reng(-g.k, 26, 7) + 0.05 * Math.sin(time * 5 + i) : 0.12 + 0.18 * u + 0.06 * Math.sin(time * 34 + i) * u; m.scale.set(1, Math.max(0.01, m.userData.h * h * el), 1); });
      });
      parosit(bombak, t.bombak, (o) => { o.volt = true; o.test.rotation.set(0, 0, 0); }).forEach((b, n) => {
        const o = bombak[n];
        if (!b && o.volt) {
          o.volt = false;
          if (o.y < -0.5) csobban(o.x, o.z, 18, 8);
          else { blasts.add(o.x, o.z, ROBBAN + 0.4); particles.burst(o.x, o.y + 0.5, o.z, 26, '#ffb964', 13); particles.burst(o.x, o.y + 0.5, o.z, 16, '#2f2b3a', 9); remeg = 0.35; }
        }
        if (!b) { o.mutat(false); return; }
        const hull = b.k > ZSINOR;
        if (!hull) { o.test.rotation.z -= (b.x - o.x) / BOMBA_R * 0.7; o.test.rotation.x += (b.z - o.z) / BOMBA_R * 0.7; }
        o.x = b.x; o.y = b.y; o.z = b.z;
        o.mutat(true, b.x, b.y, b.z, b.k / ZSINOR, time, 0, hull ? clamp01(1 - (b.k - ZSINOR) / JELZES.bomba) * 0.999 : 1);
        if (b.y < -0.2) o.gyuru.visible = o.telik.visible = false;
      });
      taska.mutat(!!t.tasak, t.tasak?.x, t.tasak?.y, t.tasak?.z, time, 0);

      // ------------------------------------------------------- szél
      const fuj = t.szel && t.szel.k <= 0 ? smooth(-t.szel.k / 0.15) * (1 - smooth((-t.szel.k - TART.szel + 0.3) / 0.3)) : 0, kesz = t.szel && t.szel.k > 0 ? smooth(1 - t.szel.k / JELZES.szel) : 0, ir = t.szel?.ir ?? 1;
      szelM.opacity = 0.8 * fuj + 0.35 * kesz;
      for (const w of szelek) {
        w.m.visible = szelM.opacity > 0.02;
        const q = (w.f + time * (fuj ? 1.5 : 0.35)) % 1;
        w.m.position.set(w.x + ir * (q - 0.5) * 9, w.y, w.z + (q - 0.5) * 10); w.m.rotation.y = Math.atan2(ir * 0.66, 0.75);
        w.m.scale.set(0.11, 0.08, (0.35 + 1.5 * fuj) * Math.sin(Math.PI * q) + 0.01);
      }

      // --------------------------------------------------- játékosok
      let elol = 0, db = 0;
      const nevet = t.baj.some((b, i) => (b === 'csont' || b === 'ho') && t.ota[i] < 1.4) || vege || (t.lanc.db >= 3 && t.lanc.t < 1.6);
      poses.forEach((p, i) => {
        const f = figures[i], cs = csontok[i], cimke = cimkek[i], gy = gyuruk[i], ko = kockak[i], le = leh[i], n = s.lives[i];
        cs.node.visible = cimke.mesh.visible = gy.m.visible = gy.also.visible = ko.node.visible = le.node.visible = false;
        korom.mutat(poses, i, 0); ho.mutat(poses, i, 0); derM.mutat(poses, i, 0);
        p.clip = null; p.floor = null; p.node.rotation.x = p.node.rotation.z = 0;
        if (!f || f.out || n < 0) return;
        const baj = t.baj[i], ota = t.ota[i];
        if (baj === 'csont' && ota < CSONT && !vege && f.y < -0.6) {
          // Kibukkan a savból, integet, aztán gluggy. Ha jégkockában esett be, abban.
          p.node.visible = false; cs.node.visible = true;
          const fel = smooth(ota / 0.22) * (1 - smooth((ota - 0.85) / 0.3)), y = SAV_Y - 1.9 + 1.95 * fel + 0.12 * Math.sin(ota * 18);
          cs.node.position.set(p.x, y, p.z); cs.node.scale.setScalar(0.88); cs.integet(ota);
          if (f.y < -1.5) { ko.node.visible = true; ko.gomb.visible = false; ko.node.position.set(p.x, y - 0.15, p.z); ko.node.rotation.set(0, 0.3, cs.node.rotation.z); ko.node.scale.setScalar(0.84); ko.test.scale.set(1.05, 1.12, 0.9); for (const r of ko.rep) r.visible = false; }
          return;
        }
        if (n === 0) { p.floor = ERKELY.y; p.clip = kedv.valt(i, nevet ? 'Laugh' : ota < 3 ? 'Sad' : 'Idle', dt, 6); return; }
        const sebes = Math.hypot(f.vx, f.vz), jeg = t.jeg[i], lent = f.y > -0.25 && lapN(p.x, p.z) >= 0;
        elol += p.x; db++;
        p.floor = lent ? 0 : null;
        cimke.mesh.visible = f.y > -0.5; cimke.mutat(n); cimke.mesh.position.set(p.x, 0.2, p.z + 1.12);

        // Hógolyóban: a feje és a karja kilóg, és forog vele.
        const golyo = t.golyok.find((g) => g.bent >> i & 1);
        if (golyo) {
          porgas[i] -= golyo.vx * dt / golyo.r;
          const a = porgas[i], c = Math.max(0, golyo.y + golyo.r);
          p.node.rotation.set(0, 0, a); p.node.position.set(golyo.x - Math.sin(a) * golyo.r * 0.25, c + Math.cos(a) * golyo.r * 0.25, golyo.z + 0.1);
          p.clip = 'Fall'; ho.mutat(poses, i, 0.35); return;
        }
        porgas[i] = 0;

        // Jégkocka.
        if (jeg >= 0 && ko.jeg < 0) { ko.uj = 0; hoesik.burst(p.x, 1, p.z, 14, '#dff5ff', 6, 0.18); }
        if (jeg > ko.jeg + 0.05 && ko.jeg >= 0) ko.lok = Math.min(ko.lok, 0.06);
        ko.jeg = jeg; ko.uj += dt; ko.lok += dt;
        if (jeg >= 0) {
          const be = 1 - Math.exp(-15 * ko.uj) + 0.28 * reng(ko.uj, 24, 8), raz = reng(ko.lok, 48, 10), bil = clamp01(sebes / 14);
          ko.node.visible = true; ko.gomb.visible = true;
          ko.node.position.set(p.x, f.y, p.z); ko.node.rotation.set(0, 0.06 * raz + (sebes > 3 ? 0.14 * Math.sin(time * 5 + i) * bil : 0), 0.09 * raz);
          ko.node.scale.setScalar(meret * Math.max(0.05, be)); ko.test.scale.set(1 - 0.08 * raz, 1 + 0.08 * raz, 1);
          ko.rep.forEach((r, m) => { const u = clamp01(jeg * 11 - m); r.visible = u > 0; r.scale.setScalar(0.4 + 0.6 * u); });
          const nyom = Math.max(0, Math.sin(time * 16)); ko.sapka.position.y = 0.26 - 0.15 * nyom; ko.gomb.position.y = 3.4 + 0.08 * Math.sin(time * 8); ko.gomb.scale.setScalar(1.05);
          p.node.rotation.z = ko.node.rotation.z; p.node.rotation.y = 0.15; // Kifelé néz a jégből, hogy lássák az arcát.
          p.node.position.x += 0.05 * Math.sin(time * 55) * (0.4 + jeg);
          p.node.position.y = f.y + 0.14 * meret; p.clip = 'Fear';
          // Karostul befér a kockába, akkor is, ha éppen széttárta.
          p.node.scale.x *= ko.uj < 0.45 || ko.lok < 0.45 ? 0.62 : 0.86; p.node.scale.z *= 0.8;
          derM.mutat(poses, i, 0.1);
          if (sebes > 5 && Math.random() < dt * 30) hoesik.burst(p.x - f.vx * 0.05, 0.1, p.z - f.vz * 0.05, 1, '#ffffff', 2, 0.12);
          return;
        }

        // Lehelet: a kúp pontosan ott van, ahol talál.
        const fu = t.fuj[i];
        if (fu < 0.55) {
          le.node.visible = true; le.node.position.set(p.x, 0, p.z); le.node.rotation.y = f.angle;
          const ki = clamp01(fu / LEHEL.ideje), hal = 1 - smooth((fu - LEHEL.ideje) / 0.25);
          le.kup.material.opacity = 0.75 * hal; le.el.material.opacity = 0.9 * hal; le.kup.scale.setScalar(0.25 + 0.75 * smooth(ki * 1.4)); le.el.scale.copy(le.kup.scale);
          for (const q of le.para) { const u = clamp01(fu / 0.42 * 1.25 - q.s * 0.35), d = 0.6 + (LEHEL.tav - 0.8) * (1 - (1 - u) ** 2), r = q.r * (0.5 + 1.1 * u) * Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.04)); q.m.visible = r > 0.03; q.m.scale.setScalar(Math.max(0.01, r)); q.m.position.set(Math.sin(q.a) * d, 0.95 * meret + 0.35 * u + 0.2 * Math.sin(q.s * 40), Math.cos(q.a) * d); }
          // Hátrahajol, aztán belefúj.
          p.node.rotation.order = 'YXZ'; p.node.rotation.x = 0.3 * reng(fu + 0.02, 11, 5);
        }
        if (baj === 'sodor' && f.air && ota < 1.2) szaltoz(p.node, -Math.PI * 2 * smooth(ota / 0.55), meret);
        if (baj === 'korom') { const e = 1 - smooth((ota - KORMOS + 0.5) / 0.5); korom.mutat(poses, i, e, ota, f.y - 0.25); if (f.air && ota < 0.7) szaltoz(p.node, Math.PI * 2 * smooth(ota / 0.6), meret); if (e > 0.5 && Math.random() < dt * 14) particles.burst(p.x, f.y + 2, p.z, 1, '#565060', 1.6); }
        else if (baj === 'ho' && ota < HAVAS) { const e = 1 - smooth((ota - HAVAS + 0.4) / 0.4); ho.mutat(poses, i, e, ota, f.y - 0.25); if (Math.random() < dt * 12) hoesik.burst(p.x, f.y + 1.2, p.z, 1, '#ffffff', 2, 0.13); }
        else if (t.derm[i] > 0.04) derM.mutat(poses, i, 0.12 + 0.62 * t.derm[i]);
        if (f.y < -0.25) { p.node.rotation.z = 0.4 * Math.sin(time * 15); }
        const fel = t.godrok.some((g) => g.k > 0 && g.n === lapN(p.x, p.z)) || t.bombak.some((b) => b.k < 1.3 && Math.hypot(b.x - p.x, b.z - p.z) < ROBBAN);
        let cel: Clip = s.win.includes(i) ? 'Win' : f.y < -0.25 ? 'Fall' : f.stunned ? 'Hit' : f.air ? 'Jump' : sebes > 1.4 ? 'Run' : fel || t.derm[i] > 0.35 ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
        if (cel === 'Hit' && ota > 0.5) cel = 'Dizzy';
        p.clip = kedv.valt(i, cel, dt, 0);
        // A gyűrű körbeér, ha újra tud fújni; védettként lüktet.
        const v = s.ved[i], tolt = t.fuj[i] / LEHEL.tolt;
        gy.m.visible = gy.also.visible = lent;
        gy.m.position.set(p.x, 0.045, p.z); gy.also.position.set(p.x, 0.04, p.z);
        gy.m.scale.setScalar(v ? 1.12 + 0.2 * Math.sin(time * 18) : 1); gy.also.scale.copy(gy.m.scale);
        gy.m.geometry.setDrawRange(0, Math.round(SZEL * clamp01(tolt)) * 6);
        gy.m.material.opacity = f.air ? 0.5 : 1; gy.also.material.opacity = tolt < 1 ? 0.75 : 0;
      });
      if (db) valaki += (elol / db - valaki) * (1 - Math.exp(-4 * dt));

      // ---------------------------------------------- felirat és rázkódás
      const mp = Math.ceil(t.valt), kar = t.lanc.db >= 3 && t.lanc.t < 1.6;
      felirat(vege ? 'FRISSEN TARTVA!' : t.valt ? (k === 1 ? `SZÉTTÖRIK A JÉG: ${mp}` : `NYÍLIK AZ AJTÓ: ${mp}`) : kar ? `KARAMBOL: ${t.lanc.db} EGY LÖKÉSSEL!` : t.szel && t.szel.k > 0 ? 'LEVEGŐT VESZ...' : t.szel ? 'KAPASZKODJ!' : t.tasak ? '+1 ÉLET A GÖDÖR SZÉLÉN!' : t.baj.some((b, i) => b === 'huh' && t.ota[i] < 1.3) ? 'HAJSZÁLON MÚLT!' : FINALS.fagyaszto,
        t.valt ? '#ffc894' : kar ? '#ffd98a' : t.szel ? '#ffc894' : t.tasak ? '#ffb3bf' : '#c9f1ff');
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 1.5;
      shot.x = r * Math.sin(time * 71); shot.y = 1.35 + r * Math.sin(time * 83 + 1);
    },
  };
}
