import { BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, type Material, type Object3D } from 'three';
import { box, cap, enamel, ink, oval, put, rim, white } from '../asztal.ts';
import { plain } from '../diszlet.ts';
import { felirat, ossze } from '../donto/torony/diszlet.ts';
import { egybe } from '../kiomlott/sok.ts';
import { FAL } from './state.ts';

/** Halvány, világos délelőtt. Sötét csak a vihar és az akadály, telített csak a játékos és a rések piros fénye. */
export const EG = {
  fent: '#b9d8e8', kozep: '#d6e9f1', lent: '#f8ecdc', felho: '#fbfaf6', felho2: '#e4eef3', messze: '#e3eff4', krem: '#f4ead9', barack: '#efcdb2', levendula: '#cfc6dc', kek: '#a9c4d3',
  gat: '#4d6076', gat2: '#6b8096', vihar: '#46506c', vihar2: '#5a6582', vihar3: '#363f59', villam: '#ffd84a', piros: '#ff3b2e',
};
/** A három napszak: az ég színe fentről lefelé, a nap két korongja, és a három felhőszín. Mind világos, hogy a sötét akadály mindig elüssön tőle. */
const EGEK = [
  { eg: [EG.fent, EG.kozep, '#ecece2', EG.lent], nap: ['#f7eede', '#fff8e8'], felho: [EG.felho, EG.felho2, EG.messze] },
  { eg: ['#c9b4d8', '#f2b9b0', '#ffc890', '#ffe0a0'], nap: ['#ffd98a', '#fff3c4'], felho: ['#fff0e2', '#f7cdbb', '#f5c4bb'] },
  { eg: ['#9fd6d2', '#c6e8dc', '#e6f3dc', '#fbe6ee'], nap: ['#fbd9e4', '#fff1f5'], felho: ['#f8fcfa', '#d3ebe6', '#dcf0ea'] },
];
/** A fehér felhők anyaga kicsit magától is világít, így egyszerűsített fénynél sem szürkül be. */
const puhak = new Map([EG.felho, EG.felho2, EG.messze].map((c) => [enamel(c) as Material, new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.5 })]));
const arnyektalan = <O extends Object3D>(g: O): O => { g.traverse((o) => { o.castShadow = o.receiveShadow = false; if (o instanceof Mesh) o.material = puhak.get(o.material as Material) ?? o.material; }); return g; };

/** Telt, gömbölyű felhő. */
function felho(root: Object3D, s: number, color: string) {
  const g = put(root, new Group());
  for (const [a, b, r] of [[0, 0, 1], [1.05, -0.12, 0.74], [-1.1, -0.08, 0.8], [1.9, -0.34, 0.46], [-1.95, -0.3, 0.5], [0.45, 0.45, 0.66]]) oval(g, color, a * s, b * s, 0, r * s, r * s * 0.86, r * s * 0.7);
  box(g, color, 0, -0.52 * s, 0, 3.9 * s, 0.5 * s, 0.9 * s, 0.24 * s);
  return arnyektalan(ossze(g));
}

/** Az ég: nap, lassan emelkedő távoli felhők, elszabadult labordolgok a széleken, és a zuhanás két oldalán a felhőfolyosó, amely a gátakkal együtt fut. */
export function taj(root: Object3D) {
  const g = new PlaneGeometry(110, 62, 1, 3), szin = [EG.fent, EG.fent, EG.kozep, EG.kozep, '#ecece2', '#ecece2', EG.lent, EG.lent].map((c) => new Color(c));
  g.setAttribute('color', new Float32BufferAttribute(szin.flatMap((c) => [c.r, c.g, c.b]), 3));
  put(root, new Mesh(g, new MeshBasicMaterial({ vertexColors: true, toneMapped: false })), 0, 0, -52);
  const nap = [[8, -51], [5.4, -50.8]].map(([r, z]) => put(root, new Mesh(new CircleGeometry(r, 48), new MeshBasicMaterial({ toneMapped: false })), -9, -5, z));
  const paletta = EGEK.map((e, n) => ({ eg: e.eg.flatMap((c) => { const { r, g, b } = new Color(c); return [r, g, b, r, g, b]; }), nap: e.nap.map((c) => new Color(c)), felho: e.felho.map((c) => new Color(c)), y: [-5, -7.5, 5][n] }));
  const szinek = g.getAttribute('color') as Float32BufferAttribute, puha = [EG.felho, EG.felho2, EG.messze].map((c) => puhak.get(enamel(c)) as MeshStandardMaterial);
  let most = -1, marad = 0;
  /** Átfesti az eget: `k` résszel közelebb a napszakhoz, így a menetváltáskor átúszik. A felhők közös anyagát színezi, ezért nem kerül semmibe. */
  const fest = (n: number, k: number) => {
    const e = paletta[n], a = szinek.array as Float32Array;
    for (let i = 0; i < a.length; i++) a[i] += (e.eg[i] - a[i]) * k;
    szinek.needsUpdate = true;
    for (let i = 0; i < nap.length; i++) { nap[i].material.color.lerp(e.nap[i], k); nap[i].position.y += (e.y - nap[i].position.y) * k; }
    for (let i = 0; i < puha.length; i++) { puha[i].color.lerp(e.felho[i], k); puha[i].emissive.lerp(e.felho[i], k); }
  };

  // Messze: nagyon halvány, nagyon lassú. `v`: a zuhanás ekkora részével emelkedik.
  const lebeg: { node: Object3D; x: number; y: number; z: number; v: number; kor: number }[] = [];
  const add = (node: Object3D, x: number, y: number, z: number, v: number, kor: number) => lebeg.push({ node, x, y, z, v, kor });
  for (let i = 0; i < 7; i++) add(felho(root, 1.7 + (i * 5 % 4) * 0.5, EG.messze), [-9, 12, -19, 4, 20, -13, 8][i], i * 6.4, -34 - (i % 3) * 5, 0.045 + (i % 3) * 0.01, 45);

  // Léghajó felirattal, kép széli, halvány.
  const hajo = put(root, new Group());
  oval(hajo, EG.krem, 0, 0, 0, 2.5, 1, 1); rim(hajo, EG.barack, 0.2, 0, 0, 1, 0.07).rotation.y = Math.PI / 2;
  for (const o of [-1, 1]) box(hajo, EG.barack, -2.25, o * 0.55, 0, 0.9, 0.75, 0.12, 0.05).rotation.z = o * -0.4;
  box(hajo, EG.levendula, 0.2, -1.15, 0, 1.3, 0.45, 0.6, 0.15);
  ossze(arnyektalan(hajo)); arnyektalan(hajo);
  box(hajo, white, 0.1, -2.05, 0, 3.4, 0.95, 0.12, 0.05).castShadow = false;
  felirat(hajo, 'SELEJT', 3, 0.8, 0.1, -2.05, 0.08, '#5f7188');
  hajo.scale.setScalar(0.85);
  add(hajo, -20.9, 25, -14, 0.07, 44);
  // Ejtőernyős lombik: ez is megszökött.
  const erny = put(root, new Group()), kupola = put(erny, new Mesh(new SphereGeometry(1.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), enamel(EG.barack)), 0, 1.3, 0);
  kupola.scale.y = 0.75;
  for (const o of [-1, 1]) { const m = cap(erny, EG.kek, o * 0.72, 0.62, 0, 0.03, 1.95); m.rotation.set(0, 0, o * -0.72 + 0); }
  put(erny, new Mesh(new ConeGeometry(0.8, 1.2, 24), enamel(EG.levendula)), 0, -0.75, 0); put(erny, new Mesh(new CylinderGeometry(0.24, 0.24, 0.6, 16), enamel(white)), 0, 0, 0); rim(erny, white, 0, 0.3, 0, 0.26, 0.08).rotation.x = Math.PI / 2;
  arnyektalan(ossze(erny));
  add(erny, 17.5, 26, -10, 0.08, 40);
  const golyo = put(root, new Group());
  oval(golyo, EG.levendula, 0, 1.2, 0, 1.5, 1.7, 1.5); oval(golyo, EG.krem, 0, 1.2, 0, 0.7, 1.72, 1.53); box(golyo, EG.barack, 0, -1.3, 0, 0.8, 0.6, 0.8, 0.15);
  for (const o of [-1, 1]) cap(golyo, EG.barack, o * 0.35, -0.7, 0, 0.03, 0.8).rotation.x = 0;
  arnyektalan(ossze(golyo));
  add(golyo, 21, 8, -18, 0.06, 46);

  // A folyosó: egyforma, egymásba érő felhőoszlop-darabok két oldalon.
  const H = 9.6, darabok: { node: Object3D; n: number }[] = [];
  for (const o of [-1, 1]) for (let n = 0; n < 4; n++) {
    const c = put(root, new Group());
    for (let i = 0; i < 9; i++) {
      const y = i * H / 9, r = [1.5, 1.15, 1.75, 1.3, 1.6, 1.2, 1.8, 1.35, 1.1][i];
      oval(c, EG.felho, o * (FAL + r - 0.35 + [0, 0.7, 0.1, 0.9, 0.25, 0.8, 0, 0.6, 0.35][i]), y, -1.7 + (i * 4 % 9) * 0.05, r, r * 0.9, 1.1);
      if (i % 3 === 2) continue;
      oval(c, EG.felho2, o * (FAL + 2.4 + (i * 2 % 3) * 0.3), y + 0.8, -2.5, 1.4, 1.3, 1);
    }
    c.position.x = 0; arnyektalan(ossze(c)); darabok.push({ node: c, n });
  }
  const kor = (n: number, k: number) => ((n % k) + k) % k;
  return (fut: number, time: number, napszak: number, dt: number) => {
    if (most < 0) { most = napszak; fest(napszak, 1); }
    if (napszak !== most) { most = napszak; marad = 1.6; }
    if (marad > 0) { marad -= dt; fest(most, marad <= 0 ? 1 : 1 - Math.exp(-4.5 * dt)); }
    for (const l of lebeg) l.node.position.set(l.x + 0.5 * Math.sin(time * 0.15 + l.y), kor(l.y + fut * l.v, l.kor) - l.kor / 2, l.z);
    hajo.rotation.z = 0.03 * Math.sin(time * 0.5); erny.rotation.z = 0.1 * Math.sin(time * 0.8);
    for (const d of darabok) d.node.position.y = kor(d.n * H + fut, 4 * H) - 2 * H;
  };
}

/** Egy villám alakja, a közepe az origó, 1 magas. */
export function cikk(): BufferGeometry {
  const s = new Shape();
  [[0.12, 0.5], [-0.24, -0.06], [-0.03, -0.03], [-0.14, -0.5], [0.24, 0.1], [0.04, 0.08], [0.3, 0.5]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
}
/** Sárga villám tintakék kontúrral. */
export function villam(root: Object3D) {
  const g = put(root, new Group()), geo = cikk();
  const kont = put(g, new Mesh(geo, plain(ink)), 0, 0, -0.12); kont.scale.set(1.35, 1.12, 0.5);
  put(g, new Mesh(geo, plain(EG.villam)));
  const fel = put(g, new Mesh(geo, plain('#fffbe0')), 0.01, 0.01, 0.07); fel.scale.set(0.5, 0.82, 1);
  g.visible = false;
  return g;
}

/** A viharfelhő: sötét, telt gomolyok mérges arccal. Az alja az origó magassága. */
export function viharfelho(root: Object3D) {
  const node = put(root, new Group()), test = put(node, new Group());
  for (let i = 0; i < 17; i++) { const x = -13.6 + i * 1.7, r = 1.15 + (i * 7 % 4) * 0.13; oval(test, i % 2 ? EG.vihar : EG.vihar2, x, r * 0.86, (i % 3) * 0.35, r, r * 0.86, 1.1); }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 10; i++) { const r = 2.1 + (i * 3 + j) % 3 * 0.25; oval(test, [EG.vihar2, EG.vihar, EG.vihar3][(i + j) % 3], -15.4 + i * 3.4 + (j % 2) * 1.6, 2.7 + j * 2.1, -0.9, r, r * 0.8, 1.3); }
  box(test, EG.vihar3, 0, 7.2, -1.2, 32, 11.4, 1.6, 0.5);
  ossze(test); arnyektalan(test);
  const arc = put(node, new Group(), 0, 1.25, 1.75);
  const szemek = [-1, 1].map((o) => {
    const e = put(arc, new Group(), o * 0.85, 0, 0); oval(e, white, 0, 0, 0, 0.5, 0.46, 0.25);
    const b = oval(e, ink, 0, -0.05, 0.22, 0.17, 0.19, 0.1), s = box(e, EG.vihar3, 0, 0.42, 0.2, 1.2, 0.3, 0.3, 0.14); s.rotation.z = o * 0.36;
    return { b, s, o };
  });
  const szaj = box(arc, ink, 0, -0.72, 0, 0.8, 0.16, 0.2, 0.08);
  arnyektalan(arc);
  let harag = 0;
  return {
    node,
    /** `y`: az alja. `x`: ide néz. `duh`: 0 morog, 1 mindjárt lecsap. `ota`: a csapás óta. */
    mutat(y: number, x: number, cel: number, ota: number, time: number, dt: number) {
      harag += (cel - harag) * (1 - Math.exp(-12 * dt));
      const duh = harag, les = Math.exp(-7 * ota) * Math.cos(20 * ota);
      node.position.set(0.09 * duh * Math.sin(time * 47), y + 0.05 * Math.sin(time * 1.6), 1.3);
      test.scale.y = 1 + 0.02 * Math.sin(time * 2.1) + 0.1 * les;
      arc.position.x += (Math.max(-7.5, Math.min(7.5, x * 0.75)) - arc.position.x) * (1 - Math.exp(-4 * dt));
      arc.position.y = 1.25 - 0.12 * duh - 0.2 * les;
      const dx = Math.max(-0.2, Math.min(0.2, (x - arc.position.x) * 0.06));
      for (const { b, s, o } of szemek) { b.position.set(dx, -0.05 - 0.1 * duh, 0.22); s.position.y = 0.42 - 0.17 * duh; s.rotation.z = o * (0.3 + 0.2 * duh); }
      szaj.scale.set(0.8 + 0.5 * duh, 0.16 + 0.34 * Math.max(0, les), 0.2);
    },
  };
}
/** Kis fehér felhő, amelyen a kiesett ül a vihar tetején. A gallérja a játékos színe. */
export function ulofelho(root: Object3D, color: string) {
  const g = put(root, new Group());
  for (const [x, y, r] of [[0, 0, 0.6], [-0.65, 0.05, 0.45], [0.65, 0.05, 0.45], [0, 0.95, 0.85], [-0.55, 0.6, 0.6], [0.55, 0.6, 0.6]]) oval(g, EG.felho, x, y, y > 0.3 ? -0.55 : 0, r, r * 0.85, 0.45);
  oval(g, color, 0, -0.36, 0.12, 0.62, 0.2, 0.42);
  g.visible = false;
  return arnyektalan(ossze(g));
}
/** Fújó felhő: pufók arc, csücsörítő szájjal. `dir` felé fúj. */
export function fujo(root: Object3D) {
  const node = put(root, new Group()), fej = put(node, new Group());
  for (const [x, y, r] of [[-0.6, 0, 1.6], [-1.6, 1, 1.1], [-1.6, -1, 1.2], [-0.5, 1.15, 0.9], [-0.6, -1.15, 0.9]]) oval(fej, EG.felho2, x, y, 0, r, r * 0.9, r * 0.75);
  ossze(fej); arnyektalan(fej);
  const pofa = [-1, 1].map((o) => oval(node, '#f3d3cb', 0.35, -0.35, o * 0.5 + 0.75, 0.5, 0.48, 0.4));
  for (const o of [0, 1]) { const m = cap(node, ink, 0.25 + o * 0.62, 0.5, 1.12 - o * 0.32, 0.11, 0.12); m.scale.set(0.13, 0.12, 0.2); }
  const szaj = rim(node, EG.gat2, 1.05, -0.3, 0.35, 0.3, 0.12); szaj.rotation.y = Math.PI / 2;
  node.visible = false; arnyektalan(node);
  return { node, mutat(time: number) { const k = 1 + 0.07 * Math.sin(time * 9); fej.scale.set(1 / k, k, 1); for (const p of pofa) p.scale.set(0.5 * k, 0.48 * k, 0.4); szaj.scale.setScalar(1 + 0.12 * Math.sin(time * 9 + 1)); } };
}

/** Három további akadály, mind sötét és a `VASTAG` hitboxba fér: varjúcsapat, ruhaszárító kötél és zuhanó zongorák. Egy-egy darab közepe az origó. */
export function akadalyok() {
  const V = '#46566e', V2 = '#33415a', K = '#6b8096';
  const uj = (rajz: (g: Group) => void) => { const g = new Group(); rajz(g); return egybe(g).tomor!; };
  return {
    varju: uj((g) => { oval(g, V, 0, 0, 0, 0.44, 0.3, 0.3); oval(g, V2, 0.36, 0.14, 0.12, 0.22, 0.21, 0.21); const cs = put(g, new Mesh(new ConeGeometry(0.08, 0.3, 10), enamel('#ffb45e')), 0.62, 0.1, 0.14); cs.rotation.z = -Math.PI / 2; oval(g, white, 0.42, 0.19, 0.3, 0.08, 0.08, 0.05); oval(g, ink, 0.45, 0.19, 0.34, 0.035, 0.035, 0.03); box(g, V2, -0.46, 0.03, 0, 0.3, 0.1, 0.26, 0.04); }),
    szarny: uj((g) => oval(g, V2, 0, 0.17, 0, 0.2, 0.26, 0.07)),
    ing: uj((g) => { box(g, V, 0, -0.06, 0, 0.5, 0.6, 0.14, 0.06); for (const o of [-1, 1]) { const u = box(g, V, o * 0.31, 0.12, 0, 0.26, 0.22, 0.13, 0.05); u.rotation.z = o * -0.5; oval(g, '#ffd98a', o * 0.17, 0.3, 0.08, 0.05, 0.1, 0.05); } for (const y of [0.08, -0.08, -0.24]) oval(g, white, 0, y, 0.08, 0.035, 0.035, 0.02); }),
    gatya: uj((g) => { box(g, K, 0, 0.16, 0, 0.56, 0.2, 0.14, 0.05); for (const o of [-1, 1]) { box(g, K, o * 0.15, -0.14, 0, 0.24, 0.52, 0.13, 0.05); oval(g, '#ffd98a', o * 0.2, 0.3, 0.08, 0.05, 0.1, 0.05); } oval(g, '#ff9db1', 0.14, 0.02, 0.08, 0.07, 0.07, 0.02); }),
    zongora: uj((g) => { box(g, V2, 0, 0.1, 0, 0.98, 0.64, 0.5, 0.07); box(g, V, 0, -0.14, 0.34, 0.98, 0.14, 0.32, 0.04); box(g, white, 0, -0.05, 0.4, 0.88, 0.06, 0.2, 0.02); for (let i = 0; i < 7; i++) if (i % 4 !== 3) box(g, ink, -0.36 + i * 0.12, 0, 0.36, 0.05, 0.05, 0.12, 0.01); for (const o of [-1, 1]) cap(g, V, o * 0.4, -0.3, 0.36, 0.05, 0.12); box(g, '#ffd98a', 0, 0.2, 0.26, 0.4, 0.05, 0.02, 0.01); }),
  };
}
