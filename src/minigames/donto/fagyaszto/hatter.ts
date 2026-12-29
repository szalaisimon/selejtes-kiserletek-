import { ConeGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, type Object3D } from 'three';
import { box, cap, ink, oval, put, rim, white } from '../../asztal.ts';
import { lettering } from '../../diszlet.ts';
import { zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { oszlop, SZIN } from '../kellek.ts';
import { ERKELY, FEL_X, FEL_Z, JELZES, SAV_Y, TART } from './state.ts';

/** A hűtő belseje: hűvös halványkék és dér. Az ajtón túl meleg, barackszínű konyha, benne a kíváncsi Páciens. */
const FAL = '#bfd9e7', DER = '#f3fafd', KEKES = '#a9cde0', KONYHA = '#f4d3bd', BOR = '#a9c4a6', BOR2 = '#93b092', BORSO = '#b5d3a0';

/** Gömbölyű dérkupac. */
function der(root: Object3D, x: number, y: number, z: number, r: number) {
  oval(root, DER, x, y, z, r, r * 0.55, r * 0.8); oval(root, DER, x + r * 0.75, y - r * 0.1, z + 0.1, r * 0.62, r * 0.38, r * 0.55); oval(root, DER, x - r * 0.7, y - r * 0.08, z + 0.15, r * 0.55, r * 0.36, r * 0.5);
}

export function hatter(root: Object3D, pitch: number) {
  // ------------------------------------------------------- a fiók, amiben a jég van
  box(root, FAL, 0, -4.2, 0, 60, 1, 50, 0.1);
  for (const o of [-1, 1]) {
    box(root, white, o * (FEL_X + 0.62), -1.35, -0.1, 0.9, 3.7, FEL_Z * 2 + 1.9, 0.3);
    box(root, KEKES, o * (FEL_X + 0.62), 0.5, -0.1, 0.42, 0.12, FEL_Z * 2 + 1.2, 0.05);
    // Oldalt dérrel belepett polc.
    box(root, '#dcebf3', o * (FEL_X + 5), -1.1, -1, 7.6, 2, 16, 0.4);
  }
  box(root, white, 0, -1.4, -FEL_Z - 0.62, FEL_X * 2 + 2.1, 3.8, 0.9, 0.3);
  // Az elülső perem: az utolsó szakaszban leszakad, mögötte a savas árok.
  const perem = put(root, new Group(), 0, 0, FEL_Z + 0.42);
  box(perem, white, 0, -0.32, 0, FEL_X * 2 + 0.3, 1.5, 0.62, 0.26); box(perem, KEKES, 0, 0.43, 0, FEL_X * 2 - 0.4, 0.1, 0.3, 0.04);
  for (const x of [-6.6, -2.2, 2.2, 6.6]) cap(perem, KEKES, x, -0.35, 0.34, 0.24, 0.12);
  box(root, white, 0, -2.1, FEL_Z + 2.5, FEL_X * 2 + 2.1, 2.7, 0.7, 0.28); box(root, SZIN.sotet, 0, -0.76, FEL_Z + 2.5, FEL_X * 2 + 0.6, 0.08, 0.24, 0.03);

  // ------------------------------------------------------- fagyasztott áru
  // Óriás borsózsák a bal oldalon, kigurult szemekkel.
  const zsak = put(root, new Group(), -11.6, 0.4, -4.4); zsak.rotation.y = 0.25;
  oval(zsak, '#cfe3c6', 0, 0.9, 0, 1.75, 1.6, 1.15); box(zsak, '#cfe3c6', 0, 2.35, 0, 2.5, 0.5, 0.35, 0.15); box(zsak, white, 0.12, 0.85, 1.02, 1.8, 1.15, 0.3, 0.14);
  for (const [x, y, r] of [[-0.35, 0.95, 0.34], [0.32, 0.72, 0.32], [0.42, 1.2, 0.25]]) oval(zsak, BORSO, x, y, 1.2, r);
  const borso = zsele(BORSO, { atlatszo: 1 }), gomb = new SphereGeometry(1, 18, 12);
  for (const [x, z, r] of [[-10.6, -1.6, 0.62], [-11.7, -0.9, 0.78], [-10.4, 0.4, 0.5], [-11.4, 1.3, 0.66], [-10.5, 2.6, 0.58], [11.9, 3.4, 0.6], [10.6, 4.1, 0.5]]) { const m = put(root, new Mesh(gomb, borso), x, -0.1 + r * 0.9, z); m.scale.setScalar(r); m.castShadow = true; }
  // Halrudak jobbra, a dobozukon az elrejtett pecsét.
  const doboz = put(root, new Group(), 11.05, 0.9, -4.5); doboz.rotation.y = -0.3;
  box(doboz, '#c3dbe9', 0, 0.45, 0, 2.7, 2.9, 1.1, 0.12); box(doboz, white, 0, 0.35, 0.53, 2.2, 1.15, 0.12, 0.05);
  oval(doboz, '#e9c79f', 0, 1.35, 0.55, 0.62, 0.26, 0.12); box(doboz, '#e9c79f', 0.68, 1.35, 0.55, 0.3, 0.42, 0.14, 0.06); oval(doboz, ink, -0.36, 1.42, 0.67, 0.06);
  void lettering('SELEJT', 0.56, '#d98a83').then((m) => { put(doboz, m, 0, 0.36, 0.61); m.rotation.z = -0.12; });
  for (const [x, y, z, a] of [[10.7, 0.15, -1.6, 0.3], [11.6, 0.15, -0.9, -0.2], [11.1, 0.75, -1.25, 1.2], [10.9, 0.15, 0.9, 1.35], [11.8, 0.15, 1.9, 0.1]]) box(root, '#ecc99c', x, y, z, 0.72, 0.62, 2.1, 0.16).rotation.y = a;
  for (const [x, z, r] of [[-12.6, 3.9, 1.3], [12.8, 0.4, 1], [-12.4, -2.4, 1], [9.9, 5.6, 0.8], [-10.1, 5.4, 0.9]]) der(root, x, -0.1, z, r);

  // ------------------------------------------------------- polc a kiesőknek
  for (const o of [-1, 1]) {
    box(root, white, o * 7.6, ERKELY.y - 0.35, ERKELY.z, 6.4, 0.7, 2.1, 0.28);
    for (let i = 0; i < 6; i++) { const j = oszlop(root, DER, o * (5 + i * 1.02), ERKELY.y - 0.95 - (i * 5 % 3) * 0.12, ERKELY.z + 0.8, 0.13, 0.6 + (i * 5 % 3) * 0.22); j.scale.x = j.scale.z = 0.12; }
  }
  // ------------------------------------------------------- konyha az ajtón túl
  const konyha = put(root, new Group(), 0, 0, -9.2);
  const hat = put(konyha, new Mesh(new PlaneGeometry(60, 30), new MeshBasicMaterial({ color: KONYHA, toneMapped: false })), 0, 0, -8);
  hat.receiveShadow = false;
  for (const o of [-1, 1]) { box(konyha, '#ead9cc', o * 8, -0.5, -4.5, 6, 6, 3, 0.3); for (const x of [6.6, 9.4]) { box(konyha, '#f7ebe2', o * x, 0, -2.9, 2.4, 4.6, 0.2, 0.1); oval(konyha, KEKES, o * (x + (x < 8 ? 0.8 : -0.8)), 0.8, -2.7, 0.14); } }
  // A Páciens: egyetlen nagy szem, gömbölyű orca, csücsörítő száj. Ő fújja be a szelet.
  const fej = put(konyha, new Group(), 0, 0.9, -1.2);
  oval(fej, BOR, 0, 0, 0, 3.7, 3.1, 1.9);
  for (const o of [-1, 1]) { oval(fej, BOR2, o * 3.7, 0.5, -0.5, 0.75, 1.05, 0.4); cap(fej, SZIN.fem2, o * 3.15, -1.2, 0.3, 0.3, 1.6).rotation.set(0, 0, Math.PI / 2); }
  const szem = put(fej, new Group(), 0, 1.35, 1.5);
  oval(szem, white, 0, 0, 0, 1.12, 0.98, 0.5);
  const iris = put(szem, new Group(), 0, 0, 0.36); oval(iris, '#6fa5c9', 0, 0, 0, 0.5, 0.5, 0.2); oval(iris, ink, 0, 0, 0.12, 0.25, 0.25, 0.12); oval(iris, white, -0.14, 0.17, 0.22, 0.09);
  const hej = oval(szem, BOR2, 0, 0.55, 0.05, 1.24, 0.75, 0.62);
  const orca = [-1, 1].map((o) => oval(fej, '#b9d0b2', o * 1.55, -0.2, 1.45, 0.75));
  const szaj = put(fej, new Group(), 0, -0.1, 1.98); rim(szaj, '#d9a59b', 0, 0, 0, 0.42, 0.17); oval(szaj, '#5b4450', 0, 0, -0.05, 0.38, 0.38, 0.1);

  // Két ajtószárny, belül ajtópolc üvegekkel és tojásokkal.
  const ajto = [-1, 1].map((o) => {
    const g = put(root, new Group(), o * 13, 0, -8.6), t = put(g, new Group(), -o * 6.5, 0, 0);
    box(t, white, 0, 0.6, 0, 12.9, 9, 0.7, 0.35); box(t, FAL, 0, 0.6, 0.3, 11.9, 8, 0.24, 0.3);
    box(t, white, 0, 2.2, 0.75, 11, 0.28, 0.9, 0.12);
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 1.75; if ((i + (o > 0 ? 1 : 0)) % 3 === 0) { cap(t, ['#d8cfe6', '#f1d9c6'][i % 2], x, 3, 0.75, 0.42, 1.3).rotation.x = 0; oval(t, white, x, 3.75, 0.75, 0.3); } else oval(t, i % 2 ? '#f7efe4' : '#f3e3d2', x, 2.75, 0.8, 0.42, 0.54, 0.42); }
    for (let i = 0; i < 4; i++) der(t, (i - 1.5) * 3.1, 0.1 + (i % 2) * 0.5, 0.45, 0.62);
    return { g, o };
  });
  // Jégcsapok a kép felső sarkaiban.
  const csap = zsele('#dff1fa', { atlatszo: 0.9 }), csapG = new ConeGeometry(1, 1, 12).rotateX(Math.PI);
  for (let i = 0; i < 12; i++) { const o = i % 2 ? 1 : -1, k = i >> 1, h = 1.5 + (k * 7 % 4) * 0.45; put(root, new Mesh(csapG, csap), o * (11.6 - k * 0.68), 6.1 - h / 2, -5.6).scale.set(0.34, h, 0.34); }

  let nyit = 0, v = 0, esik = 0, pislog = 0;
  return {
    perem,
    reset() { nyit = v = esik = 0; perem.visible = true; perem.position.set(0, 0, FEL_Z + 0.42); perem.rotation.set(0, 0, 0); },
    /** `szel`: a széllökés ideje, ha készül vagy fúj. Visszaadja, ha a perem most csobbant. */
    mutat(szakasz: number, elso: boolean, szel: { k: number; ir: number } | null, valt: number, nez: number, time: number, dt: number): boolean {
      const cel = szakasz === 3 ? 1 : 0;
      if (elso) { nyit = cel; v = 0; esik = cel * 9; }
      // Rugósan csapódik ki, és kicsit visszaleng. Előtte megzörren.
      v += (26 * (cel - nyit) - 5.5 * v) * Math.min(dt, 0.05); nyit += v * Math.min(dt, 0.05);
      const raz = szakasz === 2 && valt > 0 ? 0.012 * Math.sin(time * 40) * (1 - valt / 3) : 0;
      for (const { g, o } of ajto) { g.rotation.y = -o * (nyit * 1.75 + raz + (szakasz === 2 && valt > 0 ? 0.03 * (1 - valt / 3) : 0)); g.visible = nyit < 0.97 || v > 0; }
      konyha.visible = nyit > 0.005 || valt > 0;
      const be = szel && szel.k > 0 ? smooth(1 - szel.k / JELZES.szel) : 0, fuj = szel && szel.k <= 0 ? smooth(-szel.k / 0.12) * (1 - smooth((-szel.k - TART.szel + 0.25) / 0.25)) : 0, ir = szel?.ir ?? 0;
      const jon = smooth(nyit);
      fej.position.set(ir * 0.5 * be, 1.4 - 4 * (1 - jon) + 0.35 * be + 0.08 * Math.sin(time * 1.7), -1.2 + 0.5 * fuj);
      fej.rotation.set(-0.12 * be + 0.1 * fuj, ir * 0.28 * Math.max(be, fuj), 0);
      for (const m of orca) m.scale.setScalar(0.75 * (1 + 0.55 * be - 0.25 * fuj) + 0.02 * Math.sin(time * 45) * be);
      szaj.scale.setScalar(0.55 + 0.75 * fuj + (fuj ? 0.06 * Math.sin(time * 50) : 0) - 0.2 * be);
      iris.position.x = 0.5 * clamp01((nez + 9) / 18) - 0.25; iris.position.y = -0.18;
      pislog = (time * 0.31) % 1 > 0.95 ? 1 : 0;
      hej.position.y = 0.78 - 0.25 * be - 0.85 * pislog; hej.scale.y = 0.6 + 0.35 * pislog;
      if (szakasz < 3) { perem.position.x = szakasz === 2 && valt > 0 ? 0.05 * Math.sin(time * 47) * (1 - valt / 3) : 0; return false; }
      const elott = perem.position.y;
      esik += dt;
      perem.position.set(0, -11 * esik * esik, FEL_Z + 0.42 + esik * 1.6); perem.rotation.x = esik * 2.4;
      perem.visible = perem.position.y > -4;
      return elott > SAV_Y && perem.position.y <= SAV_Y && !elso;
    },
  };
}
