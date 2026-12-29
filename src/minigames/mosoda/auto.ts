import { Color, Group, MeshStandardMaterial, type Object3D } from 'three';
import { box, cap, ink, oval, put, rim, white } from '../asztal.ts';
import { FENYEZES } from './state.ts';

const POR = new Color('#b79f8d'), SZINEK = FENYEZES.map((c) => new Color(c));
/** Az autó arca: a két fényszóró a szeme, a lökhárító a szája. Minden kocsi ugyanakkora, csak a karosszéria más. */
export function auto(parent: Object3D, color: string) {
  const car = put(parent, new Group()), kasztni = put(car, new Group());
  // Saját, menet közben tisztuló fényezés: porosan matt és barnás, tisztán tükörfényes.
  const fenyezes = new MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 });
  const f = (g: Group, x: number, y: number, z: number, w: number, h: number, d: number, r: number) => { const b = box(g, white, x, y, z, w, h, d, r); b.material = fenyezes; return b; };
  const testek = FENYEZES.map((_, r) => r).map((r) => {
    const m = put(kasztni, new Group());
    f(m, 0, -0.16, 0, 4.86, 1.02, 1.56, 0.4);
    if (r === 2) { f(m, -0.35, 0.62, 0, 2.7, 1.2, 1.36, 0.5); f(m, 1.75, 0.26, 0, 1.2, 0.42, 1.36, 0.2); }
    else { f(m, -0.56, 0.62, 0, 3.72, 1.46, 1.5, 0.34); f(m, 1.85, 0.26, 0, 1.05, 0.42, 1.36, 0.2); }
    const ablak = '#5d8296';
    box(m, ablak, 0.62, 0.74, 0.7, 1.12, 0.74, 0.16, 0.12);
    box(m, '#a9d6e8', 0.42, 0.84, 0.77, 0.16, 0.5, 0.04, 0.02).rotation.z = -0.4;
    if (r === 0) for (const [w, h] of [[0.26, 0.94], [0.94, 0.26]]) box(m, '#ea9884', -1.2, 0.66, 0.77, w, h, 0.08, 0.03);
    if (r === 1) {
      for (const y of [0.38, 1.0]) box(m, white, -1.25, y, 0.82, 1.94, 0.12, 0.1, 0.04);
      for (let j = 0; j < 5; j++) box(m, white, -2 + j * 0.38, 0.69, 0.82, 0.1, 0.62, 0.08, 0.03);
    }
    if (r === 2) box(m, ablak, -0.85, 0.74, 0.64, 1.02, 0.7, 0.16, 0.12);
    if (r === 3) {
      // Fagyis: csíkos ponyva az oldalán, óriástölcsér a tetején.
      for (let j = 0; j < 6; j++) box(m, j % 2 ? white : '#ff8fb0', -2.12 + j * 0.34, 1.06, 0.92, 0.34, 0.3, 0.36, 0.08).rotation.x = 0.5;
      box(m, ablak, -1.27, 0.64, 0.7, 1.8, 0.6, 0.14, 0.1);
      const t = put(m, new Group(), -0.9, 1.72, 0);
      t.rotation.z = 0.12;
      for (let j = 0; j < 4; j++) cap(t, j % 2 ? '#d8964c' : '#eab36c', 0, -0.3 + j * 0.2, 0, 0.14 + j * 0.1, 0.22).rotation.x = 0;
      oval(t, '#ffa9c6', 0, 0.56, 0, 0.56, 0.44, 0.56); oval(t, '#fff3d6', 0.04, 0.98, 0, 0.42, 0.36, 0.42); oval(t, '#e8505e', 0.06, 1.36, 0, 0.15);
    }
    if (r === 4) {
      // Iskolabusz: ablaksor, bennük fejek, fekete csík, elöl stoptábla.
      for (const x of [-1.96, -1.18, -0.4]) { box(m, ablak, x, 0.8, 0.7, 0.62, 0.6, 0.16, 0.1); oval(m, ['#f2b48c', '#9fd08a', '#c99be0'][Math.round((x + 1.96) / 0.78)], x, 0.68, 0.76, 0.2, 0.22, 0.08); for (const d of [-0.07, 0.07]) oval(m, ink, x + d, 0.72, 0.85, 0.035); }
      box(m, ink, -0.56, 0.28, 0.77, 3.5, 0.1, 0.08, 0.03);
      const t = cap(m, '#e8505e', -2.15, 1.62, 0.3, 0.34, 0.1); t.scale.y = 1; cap(m, white, -2.15, 1.62, 0.37, 0.2, 0.04);
    }
    if (r === 5) {
      // Szörnyfurgon: szarvak, fogsor, foltos hát.
      for (const [x, d] of [[-2, -1], [0.7, 1]]) for (let j = 0; j < 4; j++) oval(m, j > 1 ? '#fff6d4' : '#ffe3a0', x + d * 0.1 * j * j * 0.5, 1.4 + j * 0.2, 0.1, 0.26 - j * 0.055, 0.2, 0.26 - j * 0.055);
      box(m, '#4b2f63', -1.2, 0.72, 0.7, 1.9, 0.66, 0.16, 0.2);
      for (let j = 0; j < 5; j++) for (const d of [-1, 1]) { const f = box(m, white, -1.94 + j * 0.37 + (d > 0 ? 0 : 0.16), 0.72 + d * 0.24, 0.8, 0.2, 0.2, 0.08, 0.03); f.rotation.z = Math.PI / 4; }
      for (const [x, y] of [[1.5, -0.35], [-0.1, 0.18], [2.1, -0.2]]) oval(m, '#8fd19a', x, y, 0.76, 0.16, 0.13, 0.05);
    }
    return m;
  });
  box(kasztni, color, 0, -0.2, 0.79, 4.72, 0.22, 0.08, 0.03);
  box(kasztni, '#cfdbe2', 0, -0.62, 0, 4.98, 0.24, 1.66, 0.1);
  // Villogó a két szolgálati kocsin: a végén büszkén villog.
  const villogo = put(kasztni, new Group(), 0.5, 1.46, 0);
  box(villogo, '#dfe9ee', 0, -0.06, 0, 0.98, 0.14, 0.7, 0.05);
  const lampak = [-1, 1].map((o) => { const m = box(villogo, o < 0 ? '#8fc4e8' : '#f4a594', o * 0.22, 0.1, 0, 0.4, 0.28, 0.56, 0.12), a = (m.material as MeshStandardMaterial).clone(); a.emissive = new Color(o < 0 ? '#7fc8ff' : '#ff9a83'); a.emissiveIntensity = 0; m.material = a; return a; });
  // Szemek: a motorháztetőn ülnek, a foltok fölött, és mindkettő a néző felé fordul, így messziről is olvashatók.
  const szemek = [1.5, 2.16].map((x) => {
    const g = put(kasztni, new Group(), x, 0.82, 0.52);
    oval(g, white, 0, 0, 0, 0.35, 0.39, 0.3);
    const pupilla = put(g, new Group());
    oval(pupilla, ink, 0.07, 0, 0.25, 0.16, 0.2, 0.09);
    oval(pupilla, white, 0.12, 0.09, 0.33, 0.055);
    const fedo = put(g, new Group()), h = oval(fedo, white, 0, 0.21, 0.02, 0.385, 0.25, 0.345);
    h.material = fenyezes;
    const boldog = put(g, new Group(), 0.02, 0, 0.37);
    for (const d of [-1, 1]) box(boldog, ink, d * 0.1, 0.02, 0, 0.29, 0.09, 0.07, 0.03).rotation.z = d * -0.75;
    return { g, pupilla, fedo, boldog };
  });
  const szaj = put(kasztni, new Group(), 2.3, 0.16, 0.64);
  oval(szaj, ink, 0, 0, 0, 0.24, 0.12, 0.13);
  oval(szaj, '#f0a599', 0, -0.05, 0.07, 0.15, 0.06, 0.08);
  // A kerekek a földön maradnak, amikor a kasztni rugózik.
  const kerekek = [-1, 1].map((d) => {
    const k = put(car, new Group(), d * 1.43, -0.66, 0);
    for (const z of [-0.6, 0.6]) cap(k, '#4d6472', 0, 0, z, 0.52, 0.42);
    cap(k, white, 0, 0, 0.82, 0.29, 0.05);
    rim(k, color, 0, 0, 0.84, 0.2, 0.045);
    return k;
  });
  let voltTiszta = -1, voltKor = -1;
  return {
    car, kasztni, szemek, szaj, kerekek, lampak, villogo,
    /** `tiszta` 0-1. */
    fest(kor: number, tiszta: number) {
      testek.forEach((t, j) => (t.visible = j === kor));
      villogo.visible = kor < 2;
      if (kor === voltKor && Math.abs(tiszta - voltTiszta) < 0.004) return;
      voltKor = kor;
      voltTiszta = tiszta;
      fenyezes.color.copy(SZINEK[kor]).lerp(POR, 0.42 * (1 - tiszta) ** 1.2);
      fenyezes.roughness = 0.82 - 0.7 * tiszta;
    },
  };
}
