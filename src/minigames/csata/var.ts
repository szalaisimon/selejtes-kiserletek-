import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, ViewContext } from '../view.ts';
import { alak, doboz, egbolt, felhok, golyo, gyur, gyuru, hangulat, jel, kocka, kup, Robbanasok, rud, sik, test, TUS, type Darab, type Hangulat } from './rajz.ts';
import { labdahely, VAR, varhely, irany, type CsataState } from './state.ts';

const FEL = new Vector3(0, 1, 0), KIRALY = new Vector3(VAR.kiraly.x, VAR.kiraly.y, VAR.kiraly.z), GYUJT = new Vector3(0, 3.4, 0.5);

/** Óriásszike: a gazdája színű nyél, széles, csillogó penge. A markolat az origó, a penge fölfelé áll. */
function szike(parent: Object3D, h: Hangulat, color: string) {
  const node = new Group(); parent.add(node);
  test(node, h, [{ g: kocka(0.3, 1.0, 0.24, 0.1), c: color }, { g: golyo, c: '#ffe9b0', p: [0, -0.58, 0], s: 0.2 }, { g: kocka(0.78, 0.2, 0.34, 0.08), c: '#ffe9b0', p: [0, 0.56, 0] },
    { g: alak([[-0.3, 0.62], [-0.36, 2.2], [-0.1, 3.15], [0.42, 2.35], [0.34, 1.4], [0.24, 0.62]], 0.12, 0.05), c: '#dfeaf6' }, { g: alak([[0.05, 0.7], [0.12, 1.5], [0.2, 2.3], [-0.02, 2.75], [0.36, 2.3], [0.28, 1.4], [0.18, 0.7]], 0.2, 0.01), c: '#ffffff' }], { vonal: 1.3 });
  return node;
}
/** Suhintás nyoma: vastagodó félhold. */
const HOLD = sik([...Array.from({ length: 19 }, (_, i) => { const a = -0.5 + i / 18 * 3.1; return [Math.cos(a) * 2.6, Math.sin(a) * 2.6] as const; }), ...Array.from({ length: 19 }, (_, i) => { const a = 2.6 - i / 18 * 3.1; return [Math.cos(a) * 1.75 + 0.35, Math.sin(a) * 1.75 + 0.15] as const; })]);

function sugaranyag(a: string, b: string) {
  return new ShaderMaterial({
    uniforms: { a: { value: new Color(a) }, b: { value: new Color(b) }, ido: { value: 0 }, sur: { value: 1 } }, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide,
    vertexShader: 'varying vec2 u; varying vec3 n; varying vec3 p; void main() { u = uv; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.0); p = q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: /* glsl */`varying vec2 u; varying vec3 n; varying vec3 p; uniform vec3 a, b; uniform float ido, sur;
      void main() { float f = abs(dot(normalize(n), normalize(-p))), h = 0.12 * sin(u.y * 40.0 - ido * 46.0 + 4.0 * sin(u.x * 12.566)) + 0.07 * sin(u.y * 90.0 - ido * 80.0);
        float k = f + h; if (k < 0.18) discard; vec3 c = mix(b, a, step(0.42, k)); c = mix(c, vec3(1.0), step(0.70, k)); gl_FragColor = vec4(c, sur);
        #include <colorspace_fragment>
      }`,
  });
}
/** Henger két pont között. */
function huzal(parent: Object3D, m: ShaderMaterial | MeshBasicMaterial) {
  const o = new Mesh(new CylinderGeometry(1, 1, 1, 22, 1, true), m), d = new Vector3(), q = new Quaternion(); parent.add(o); o.renderOrder = 6;
  return { o, allit(a: Vector3, b: Vector3, r: number) { d.subVectors(b, a); const l = Math.max(0.01, d.length()); o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.copy(q.setFromUnitVectors(FEL, d.divideScalar(l))); o.scale.set(r, l, r); } };
}

export function var3() {
  const root = new Group(), h = hangulat('#fff0dc', '#7a4a92', '#ff9a6b', -0.4, 0.7, 0.6);
  const bolt = egbolt('#f0604a', '#7d2466', '#1f0f38', '#ffb35c', 0, 17, 9, 0.2);
  const felho = felhok(h, [[-36, 13, -40, 4.4], [-22, 20, -42, 3.4], [24, 19, -42, 3.8], [38, 12, -40, 4.4], [-2, 27, -44, 3.8], [-30, 4, -44, 3], [31, 4, -44, 3]], '#8a4a86');
  root.add(bolt.mesh, felho);
  // Udvar: kőlapok, középen szőnyeg a kapuig, elöl törmelék.
  const ud: Darab[] = [{ g: doboz(60, 1, 34), c: '#6d5a8c', p: [0, -0.55, -4] }];
  for (let x = -8; x <= 8; x++) for (let z = 0; z < 7; z++) if (Math.abs(x) > 1 || z > 9) ud.push({ g: kocka(2.5, 0.2, 2.5, 0.08), c: ['#7f6ca0', '#8a77ab', '#75639a'][(x * 5 + z * 3 + 80) % 3], p: [x * 2.65 + (z % 2) * 0.8, -0.06, 8 - z * 2.7] });
  ud.push({ g: doboz(4.4, 0.16, 22), c: '#b8325a', p: [0, 0.0, -2] }, { g: doboz(0.3, 0.18, 22), c: '#ffcf6b', p: [-2, 0.01, -2] }, { g: doboz(0.3, 0.18, 22), c: '#ffcf6b', p: [2, 0.01, -2] });
  test(root, h, ud, { vonal: 0.7 });
  const arok = new Mesh(new PlaneGeometry(60, 3.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#a6e23a', toneMapped: false })); arok.position.set(0, 0.1, -10.6); root.add(arok);

  // A vár közepe: fal, szörnyszáj-kapu, erkély.
  const ko = ['#6a5796', '#7563a3', '#5f4d8a'], vd: Darab[] = [{ g: kocka(15.5, 9.4, 3, 0.2), c: '#65528f', p: [0, 4.6, -16] }, { g: kocka(8.4, 1.1, 4.6, 0.2), c: '#8471b0', p: [0, 9.4, -14.6] }, { g: kocka(11, 13, 3, 0.3), c: '#54427c', p: [0, 6.4, -19.5] }];
  for (let i = -5; i <= 5; i++) if (Math.abs(i) > 2) vd.push({ g: kocka(0.95, 1.2, 1.2, 0.12), c: ko[(i + 6) % 3], p: [i * 1.45, 9.7, -15] });
  for (let i = 0; i < 26; i++) { const x = ((i * 47) % 29 - 14) * 0.52, y = 0.9 + (i * 31 % 17) * 0.48; if (Math.abs(x) > 3.1 || y > 7) vd.push({ g: kocka(1.35, 0.62, 0.24, 0.09), c: ko[i % 3], p: [x, y, -14.45] }); }
  // Kapu: tátott száj fogakkal, két izzó ablakszem.
  vd.push({ g: alak([[-2.9, 0], [-2.9, 3.4], [-1.9, 5.1], [0, 5.8], [1.9, 5.1], [2.9, 3.4], [2.9, 0]], 0.5, 0.12), c: '#3a2a5c', p: [0, 0, -14.4] }, { g: alak([[-2.3, 0], [-2.3, 3.2], [-1.5, 4.5], [0, 5.1], [1.5, 4.5], [2.3, 3.2], [2.3, 0]], 0.5, 0), c: '#170d28', p: [0, 0, -14.1] });
  for (let i = 0; i < 5; i++) { vd.push({ g: kup(0.36, 1.2, 5), c: '#fff1d0', p: [-1.6 + i * 0.8, 4.3 - 0.35 * Math.abs(i - 2), -13.8], r: [Math.PI, 0, 0] }); if (i < 4) vd.push({ g: kup(0.36, 0.9, 5), c: '#fff1d0', p: [-1.2 + i * 0.8, 0.5, -13.8] }); }
  const var0 = new Group(); root.add(var0); test(var0, h, vd, { vonal: 0.9 });
  test(var0, h, [-1, 1].map((o): Darab => ({ g: alak([[-0.9, -0.2], [0.75, 0.55], [0.9, -0.35], [0, -0.7]], 0.2, 0.03), c: '#ffd35c', p: [o * 2.1, 7.0, -14.3], r: [0, o > 0 ? 0 : Math.PI, 0] })), { izzik: 1, vonal: 0.9 });
  // Két torony, négy-négy darabból: ahogy romlik, felülről ledőlnek.
  const tornyok = [0, 1].map((cs) => Array.from({ length: 4 }, (_, i) => {
    const node = new Group(), y = i * 3.1, d: Darab[] = []; node.position.set(-irany(cs) * VAR.torony, y, -13.6); root.add(node);
    if (i < 3) { d.push({ g: rud(2.25, 2.4, 3.1, 14), c: ko[(i + cs) % 3], p: [0, 1.55, 0] }); for (let k = 0; k < 7; k++) { const a = k * 0.9 + i; d.push({ g: kocka(1, 0.55, 0.3, 0.08), c: ko[(k + i + 1) % 3], p: [Math.sin(a) * 2.25, 0.6 + (k * 7 % 5) * 0.5, Math.cos(a) * 2.25], r: [0, a, 0] }); } if (i) d.push({ g: kocka(0.75, 1.3, 0.3, 0.15), c: '#ffd35c', p: [0, 1.6, 2.25] }); }
    else { d.push({ g: rud(2.9, 2.35, 1.3, 14), c: '#8471b0', p: [0, 0.65, 0] }); for (let k = 0; k < 9; k++) { const a = k * 0.698; d.push({ g: kocka(0.85, 0.9, 0.5, 0.1), c: '#8471b0', p: [Math.sin(a) * 2.6, 1.65, Math.cos(a) * 2.6], r: [0, a, 0] }); } d.push({ g: kup(2.2, 3.6, 12), c: '#b8325a', p: [0, 3.2, 0] }, { g: rud(0.07, 0.07, 1.6), c: '#ffcf6b', p: [0, 5.4, 0] }, { g: alak([[0, 0], [1.4, 0.35], [0, 0.75]], 0.05, 0.02), c: '#a6e23a', p: [0, 5.4, 0] }); }
    return { node, t: test(node, h, d), y, le: 0, cs, i };
  }));
  const villan = [0, 0]; let kvill = 0;

  // A Savkirály: óriási savas zselé koronával és palásttal.
  const kir = new Group(), test1 = new Group(); kir.add(test1); root.add(kir);
  const ZOLD = '#a9e34b', kt = test(test1, h, [{ g: golyo, c: ZOLD, s: [3.0, 2.55, 2.3] }, { g: golyo, c: ZOLD, p: [0, -1.5, 0.1], s: [3.5, 1.25, 2.5] }, ...Array.from({ length: 7 }, (_, i): Darab => ({ g: golyo, c: ZOLD, p: [-2.7 + i * 0.9, -2.35 - (i * 5 % 3) * 0.28, 1.5], s: [0.4, 0.75, 0.4] })), { g: golyo, c: '#dfffa0', p: [-1.35, 1.25, 1.55], s: [0.55, 0.38, 0.3] }], { vonal: 1.7, izzik: 0.12 });
  test(test1, h, [{ g: golyo, c: '#7a1f48', p: [0, -0.6, -1.1], s: [4.0, 3.1, 1.6] }, ...Array.from({ length: 6 }, (_, i): Darab => ({ g: golyo, c: '#fff6e0', p: [-2.5 + i, 1.7 - Math.abs(i - 2.5) * 0.35, -0.4], s: 0.62 }))], { vonal: 1.5 });
  const korona = new Group(); korona.position.set(0, 2.35, 0.1); test1.add(korona);
  test(korona, h, [{ g: rud(1.65, 1.4, 0.8, 12), c: '#ffc93c', p: [0, 0.3, 0] }, ...Array.from({ length: 7 }, (_, i): Darab => { const a = i / 7 * 6.283; return { g: kup(0.42, 1.25, 4), c: '#ffc93c', p: [Math.sin(a) * 1.45, 1.2, Math.cos(a) * 1.45] }; }), ...Array.from({ length: 5 }, (_, i): Darab => ({ g: golyo, c: i % 2 ? '#e2574c' : '#ffffff', p: [Math.sin((i - 2) * 0.5) * 1.55, 0.32, Math.cos((i - 2) * 0.5) * 1.55], s: 0.2 }))], { vonal: 1.5 });
  test(test1, h, [-1, 1].flatMap((o): Darab[] => [{ g: golyo, c: '#fffbe0', p: [o * 1.0, 0.55, 2.0], s: [0.72, 0.78, 0.42] }, { g: golyo, c: '#c3222f', p: [o * 0.86, 0.45, 2.36], s: [0.3, 0.4, 0.16] }, { g: golyo, c: TUS, p: [o * 0.84, 0.43, 2.5], s: [0.13, 0.24, 0.07] }, { g: kocka(1.65, 0.42, 0.5, 0.15), c: '#3c5a14', p: [o * 1.0, 1.28, 2.1], r: [0, 0, o * 0.42] }]), { vonal: 1.2 });
  const szaj = new Group(); szaj.position.set(0, -0.75, 2.05); test1.add(szaj);
  test(szaj, h, [{ g: golyo, c: '#3a0f2a', s: [1.35, 0.7, 0.4] }, { g: golyo, c: '#e2577c', p: [0, -0.28, 0.2], s: [0.7, 0.3, 0.25] }, ...[-0.8, -0.3, 0.3, 0.8].map((x): Darab => ({ g: kup(0.17, 0.42, 4), c: '#ffffff', p: [x, 0.42 - Math.abs(x) * 0.2, 0.32], r: [Math.PI, 0, 0] }))], { vonal: 1.2 });
  const karok = [-1, 1].map((o) => { const g = new Group(); g.position.set(o * 2.7, 0.1, 0.7); test1.add(g); test(g, h, [{ g: golyo, c: ZOLD, p: [o * 0.7, 0, 0.3], s: [1.25, 0.55, 0.55] }, { g: golyo, c: ZOLD, p: [o * 1.8, 0.15, 0.5], s: 0.75 }, ...[-1, 0, 1].map((k): Darab => ({ g: golyo, c: ZOLD, p: [o * 2.35, 0.2 + k * 0.4, 0.7], s: [0.42, 0.24, 0.28] }))], { vonal: 1.5 }); return { g, o }; });

  const szikek = [...COLORS, '#fff6da'].map((c) => {
    const node = szike(root, h, c), hold = new Mesh(HOLD, jel(c, 0.9)), hold2 = new Mesh(HOLD, jel('#ffffff', 0.9)); hold2.scale.setScalar(0.9); hold2.position.z = 0.02; hold.add(hold2); hold.renderOrder = 7; hold2.renderOrder = 8; hold.userData.nyers = true; root.add(hold);
    const gy = new Mesh(new RingGeometry(0.9, 1, 48), jel(c, 1, { elol: true })), ga = new Mesh(new RingGeometry(0.86, 1.04, 48), jel(TUS, 1, { elol: true })), alap = new Mesh(new RingGeometry(1.5, 1.62, 48), jel('#ffffff', 0.95, { elol: true })), alap2 = new Mesh(new RingGeometry(1.44, 1.68, 48), jel(TUS, 1, { elol: true }));
    ga.renderOrder = alap2.renderOrder = 9; gy.renderOrder = alap.renderOrder = 10; root.add(alap2, alap, ga, gy);
    // A záródó kör az időzítés jele: ehhez a közös simítás nem nyúlhat.
    for (const o of [alap2, alap, ga, gy]) o.userData.nyers = true;
    const aura = new Mesh(new RingGeometry(1.0, 1.35, 30), jel(c, 0.8)); aura.rotation.x = -Math.PI / 2; root.add(aura);
    return { node, hold, hold2, gy, ga, alap, alap2, aura, c: 9, jo: 0, be: 0 };
  });
  const labdak = Array.from({ length: 14 }, () => {
    const node = new Group(), t = test(node, h, [{ g: golyo, c: '#c8f542', s: 0.72 }, { g: golyo, c: '#f4ffc0', p: [-0.25, 0.28, 0.5], s: [0.24, 0.18, 0.15] }], { izzik: 0.45, vonal: 1.5 }), farok = new Mesh(kup(0.62, 3.4, 12).translate(0, 1.7, 0), jel('#c8f542', 0.55)), arny = new Mesh(new RingGeometry(0, 0.8, 24).rotateX(-Math.PI / 2), jel('#1a0c28', 0.4));
    node.add(farok); root.add(node, arny); node.visible = arny.visible = false; node.userData.nyers = arny.userData.nyers = true;
    return { node, t, farok, arny, id: -1, v: 0, h: 0, e: new Vector3() };
  });

  // Végső sugár.
  const sug = new Group(); root.add(sug);
  const fo = huzal(sug, sugaranyag('#ffe37a', '#ff7ab0')), ellen = huzal(sug, sugaranyag('#d4ff5a', '#5fae1e'));
  const szalak = [...COLORS, '#fff6da'].map((c) => ({ be: huzal(sug, sugaranyag(c, c)), spir: huzal(sug, jel(c, 0.95)) }));
  const front = new Group(), mag = new Mesh(new SphereGeometry(1, 24, 16), jel('#ffffff')), burok = [1.35, 1.75, 2.3].map((r, i) => { const m = new Mesh(new SphereGeometry(r, 24, 16), new MeshBasicMaterial({ color: ['#fff2a0', '#ff9ac4', '#c8f542'][i], transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, blending: AdditiveBlending })); front.add(m); return m; });
  const tuskek = new Mesh(gyur(Array.from({ length: 14 }, (_, i): Darab => { const a = i / 14 * 6.283; return { g: sik([[-0.16, 0], [0, 1], [0.16, 0]]), c: '#ffffff', p: [Math.sin(a) * -1.2, Math.cos(a) * 1.2, 0], r: [0, 0, a], s: [1, 1.6 + (i * 7 % 5) * 0.5, 1] }; })), jel('#fff6c8', 0.9)); front.add(mag, tuskek); sug.add(front); front.renderOrder = 7;
  const robb = [1, 0.8, 0.55].map((s, i) => { const m = new Mesh(new SphereGeometry(s, 32, 20), jel(['#ff8a5c', '#ffe37a', '#ffffff'][i], 0.95)); m.renderOrder = 5 + i; m.visible = false; root.add(m); return m; }), gyr = new Mesh(new RingGeometry(0.86, 1, 60), jel('#ffffff')); gyr.visible = false; gyr.rotation.x = -1.2; root.add(gyr);
  const csillam = new Mesh(sik([[0, 1.6], [0.16, 0.16], [1.6, 0], [0.16, -0.16], [0, -1.6], [-0.16, -0.16], [-1.6, 0], [-0.16, 0.16]]), jel('#ffffff')); csillam.position.set(15, 21, -40); csillam.visible = false; root.add(csillam);
  const bumm = new Robbanasok(h, 12); root.add(bumm.root);

  for (const o of [sug, gyr, csillam, ...robb]) o.userData.nyers = true;
  const eredeti = { a: bolt.u.a.value.clone(), b: bolt.u.b.value.clone(), c: bolt.u.c.value.clone(), k: bolt.u.k.value.clone(), f: h.arny.value.clone() }, hajnal = { a: new Color('#ffd9a0'), b: new Color('#ff9fb0'), c: new Color('#6fb2f0'), k: new Color('#fff6d0'), f: new Color('#a88ac0') };
  const shot: Shot = { x: 0, y: 5.6, z: -4, width: 26, height: 21, pitch: 3, fov: 42 };
  let sugarIdo = 0, kov = 0, dob = 0, elozoLabda = 0;
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), F = new Vector3(), T = new Vector3(), K = new Vector3();

  return {
    root, shot, bumm, background: '#7d2466',
    reset() { bumm.clear(); for (const l of labdak) { l.id = -1; l.v = 0; l.node.visible = l.arny.visible = false; } bolt.u.dul.value = 0; for (const o of tornyok.flat()) o.le = 0; for (const s of szikek) { s.c = 9; s.jo = s.be = 0; } elozoLabda = 0; },
    update(s: CsataState, ctx: ViewContext, szine: (ki: number) => number) {
      const dt = ctx.dt, itt = s.fel === 3, robban = s.sz === 'robban', dij = s.sz === 'dij', vegso = s.sz === 'sugar', rt = robban ? s.t : dij ? 9 : 0, haj = dij ? 1 : robban ? smooth((s.t - 1.6) / 2.6) : 0;
      bolt.u.dul.value += ((vegso ? 1 : 0) - bolt.u.dul.value) * Math.min(1, dt * 3);
      // A fázist lépésenként gyűjtjük: így gyorsulás közben sem villódzik.
      bolt.u.ido.value += dt * (0.12 + 1.6 * bolt.u.dul.value);
      for (const k of ['a', 'b', 'c', 'k'] as const) bolt.u[k].value.copy(eredeti[k]).lerp(hajnal[k], haj); h.arny.value.copy(eredeti.f).lerp(hajnal.f, haj); felho.material.uniforms.szin.value.setRGB(1 + haj * 0.9, 1 + haj * 1.4, 1 + haj * 0.9);
      // Tornyok.
      const le = clamp01((rt - 0.5) / 2.4), dol = robban || dij ? 1 : 0;
      tornyok.forEach((t, cs) => { villan[cs] = Math.max(0, villan[cs] - dt * 5); t.forEach((o) => {
        const kesz = itt && (s.allas[cs] >= [1, 0.75, 0.5, 0.25][o.i] - 1e-6) || vegso && o.i > 1 || dol;
        o.le = kesz ? o.le + dt : 0; const u = o.le, ki = -irany(cs);
        if (kesz && o.le === dt) { bumm.add(o.node.position.x, o.y + 2, -10.8, 3.2); ctx.particles.burst(o.node.position.x, o.y + 1, -10.5, 14, '#a99ad0', 10); }
        o.node.position.set(ki * (VAR.torony + 3.4 * Math.min(u, 2)), Math.max(-6, o.y + 3 * u - 11 * u * u), -13.6 + 1.5 * Math.min(u, 2)); o.node.rotation.z = -ki * 1.5 * Math.min(u, 2); o.node.visible = o.node.position.y > -5.5; o.t.anyag.uniforms.villan.value = villan[cs] * 0.8;
      }); });
      var0.position.y = -13 * le * le; var0.rotation.z = 0.05 * Math.sin(rt * 14) * (rt > 0 && rt < 3 ? 1 : 0); arok.visible = rt < 1.4;
      // Király.
      kvill = Math.max(0, kvill - dt * 5); dob = Math.max(0, dob - dt * 3.4);
      const uj = Math.max(0, ...s.labdak.map((l) => l.id)); if (uj > elozoLabda) { dob = 1; elozoLabda = uj; }
      // A végső sugárnál lejjebb hajol, hogy a sugarak találkozása a felső sáv alatt látsszon.
      const hajol = vegso ? 2.6 * smooth(s.t / 1.3) : robban ? 2.6 : 0;
      const no = vegso || robban ? 1 + 0.25 * (robban ? 1 : smooth(s.t / 0.5)) + 0.05 * Math.sin(ctx.time * 20) : 1, kel = smooth((s.t - 0.2) / 1.4);
      kir.visible = !dij && rt < 2.7;
      if (robban && rt > 0.45) { const u = clamp01((rt - 0.45) / 2.1); kir.position.set(15 * u, KIRALY.y - hajol * (1 - u) + 14 * u - 5 * u * u, KIRALY.z - 27 * u); kir.rotation.z = -u * 16; kir.scale.setScalar(Math.max(0.02, 1.25 * (1 - u) ** 1.2)); }
      else { kir.position.copy(KIRALY); kir.position.y -= hajol; if (s.sz === 'cim') kir.position.y += -7 * (1 - kel); kir.position.x += vegso ? 0.12 * Math.sin(ctx.time * 37) * s.sugar : 0; kir.rotation.z = 0.04 * Math.sin(ctx.time * 2.1); kir.scale.setScalar(no); }
      const lel = Math.sin(ctx.time * 3.1); test1.scale.set(1 + 0.025 * lel + 0.1 * dob, 1 - 0.03 * lel - 0.09 * dob, 1); korona.position.y = 2.35 + 0.35 * dob + 0.05 * lel; korona.rotation.z = 0.05 * Math.sin(ctx.time * 2.7); szaj.scale.set(1, vegso ? 1.7 : 0.45 + 1.2 * dob + 0.1 * lel, 1); kt.anyag.uniforms.villan.value = Math.max(kvill, robban && rt < 0.5 ? 0.8 : 0);
      for (const { g, o } of karok) g.rotation.z = o * (vegso ? 0.2 : 0.35 + 0.15 * lel + 1.2 * dob);

      // Harcosok: szike, suhintás, záródó kör.
      for (const z of szikek) { z.node.visible = z.hold.visible = z.gy.visible = z.ga.visible = z.alap.visible = z.alap2.visible = z.aura.visible = false; }
      for (const k of s.harcosok) {
        const n = szine(k.ki), z = szikek[n], p = varhely(k), i = irany(k.cs), c = k.c ?? 9, u = clamp01(c / 0.17), ut = c < 0.42, vissza = smooth((c - 0.26) / 0.3);
        z.jo = Math.max(0, z.jo - dt * 3);
        z.node.visible = !vegso && !robban;
        const a = dij ? -0.35 * i : ((0.9 - 2.9 * (1 - (1 - u) ** 2)) * (1 - vissza) + (0.62 + 0.05 * Math.sin(ctx.time * 3 + n)) * vissza) * i; z.node.position.set(p.x + (0.2 + 0.55 * vissza) * (dij ? -i : i), 1.25, p.z + (dij ? 0.5 : -0.55)); z.node.rotation.set(dij ? 0 : -0.35, 0, -a);
        if (ut && !vegso && !robban && !dij) { z.hold.visible = true; z.hold.position.set(p.x, 1.4, p.z - 0.9); z.hold.rotation.z = i > 0 ? 0.2 : 0; z.hold.scale.set(i * (0.8 + 0.5 * u + 0.6 * z.jo), 0.8 + 0.5 * u + 0.6 * z.jo, 1); const m = z.hold.material as MeshBasicMaterial, m2 = z.hold2.material as MeshBasicMaterial; m.opacity = 0.95 * (1 - c / 0.42); m2.opacity = m.opacity; }
        const pose = ctx.poses[k.ki];
        if (pose && !robban && !dij) {
          if (!vegso) { T.set(z.node.position.x, z.node.position.y - 0.3, z.node.position.z + 0.12); C.set(z.node.position.x, z.node.position.y + 0.12, z.node.position.z + 0.02); pose.hold = { points: i > 0 ? [T.clone(), C.clone()] : [C.clone(), T.clone()], lean: 0, away: 0 }; }
          else pose.hold = { points: [new Vector3(p.x + 0.28, 1.55, p.z - 0.8), new Vector3(p.x - 0.28, 1.55, p.z - 0.8)], lean: 0.2, away: -1 };
        }
        if (s.sz !== 'megy') continue;
        const l = s.labdak.filter((x) => !x.v && s.harcosok[x.h].ki === k.ki && s.harcosok[x.h].h === k.h && s.harcosok[x.h].cs === k.cs).sort((x, y) => y.t - x.t)[0];
        z.be = l ? Math.min(1, z.be + dt * 8) : 0;
        if (!l) continue;
        const hatra = (1 - l.t) * l.T, kozel = Math.abs(hatra) < VAR.pontos, r = 1.6 * (1 + Math.max(-0.18, hatra) * 0.95); z.gy.visible = z.ga.visible = hatra < 1.0; z.alap.visible = z.alap2.visible = true;
        for (const o of [z.gy, z.ga, z.alap, z.alap2]) o.position.set(p.x, 1.3, p.z + 0.2); z.gy.scale.setScalar(r); z.ga.scale.setScalar(r); const v = (kozel ? 1.12 : 1) * (0.6 + 0.4 * z.be); (z.gy.material as MeshBasicMaterial).opacity = (z.ga.material as MeshBasicMaterial).opacity = clamp01((1 - hatra) * 7); z.alap.scale.setScalar(v); z.alap2.scale.setScalar(v); (z.alap.material as MeshBasicMaterial).color.set(Math.abs(hatra) < VAR.jo ? '#fff27a' : '#ffffff');
      }
      // Golyók.
      for (const o of labdak) if (o.id >= 0 && !(itt && s.labdak.some((l) => l.id === o.id))) {
        const k = s.harcosok[o.h];
        if (o.v && k && itt) { villan[k.cs] = 1; bumm.add(o.node.position.x, o.node.position.y, -10.6, o.v === 2 ? 3.4 : 1.9); ctx.particles.burst(o.node.position.x, o.node.position.y, -10, o.v === 2 ? 12 : 6, '#b7a8dc', 9); } else if (k && itt && s.sz === 'megy') bumm.add(o.node.position.x, 1.2, o.node.position.z + 0.8, 1.7, true);
        o.id = -1; o.v = 0; o.node.visible = o.arny.visible = false;
      }
      if (itt) for (const l of s.labdak) {
        let o = labdak.find((x) => x.id === l.id); const k = s.harcosok[l.h];
        if (!o) { o = labdak.find((x) => x.id < 0); if (!o) continue; o.id = l.id; o.h = l.h; o.v = 0; o.t.anyag.uniforms.szin.value.set('#ffffff'); (o.farok.material as MeshBasicMaterial).color.set('#c8f542'); }
        const p = labdahely(l, k);
        if (l.v && !o.v) { o.v = l.v; const n = szine(k.ki), c = COLORS[k.ki] ?? '#fff6da'; o.t.anyag.uniforms.szin.value.set(c); (o.farok.material as MeshBasicMaterial).color.set(l.v === 2 ? '#ffffff' : c); if (l.v === 2) { szikek[n].jo = 1; bumm.add(p.x, p.y, p.z + 0.4, 1.1); } ctx.particles.burst(p.x, p.y, p.z, l.v === 2 ? 12 : 6, c, 8); }
        A.copy(o.node.position); o.node.visible = o.arny.visible = true; o.node.position.set(p.x, p.y, p.z); o.node.scale.setScalar(l.v === 2 ? 1.35 : l.v ? 1.05 : 0.75 + 0.35 * l.t); o.arny.position.set(p.x, 0.12, p.z); o.arny.visible = p.z > -9;
        B.subVectors(A, o.node.position); if (B.lengthSq() > 1e-5 && B.lengthSq() < 9) o.farok.quaternion.setFromUnitVectors(FEL, B.normalize());
      }
      // A végső sugár: mindenki szála összefonódik, a végén a két erő találkozik.
      const er = robban ? 1 - smooth((rt - 0.32) / 0.18) : smooth((s.t - 0.4) / 0.8); sug.visible = vegso && s.t > 0.4 || robban && rt < 0.5;
      if (sug.visible) {
        const te = robban ? 1 : s.sugar; K.copy(KIRALY); K.y -= 0.6 + hajol; K.z += 2.2; F.lerpVectors(GYUJT, K, robban ? 0.6 + 0.4 * clamp01(rt / 0.3) : 0.12 + 0.8 * te);
        fo.allit(GYUJT, F, (0.95 + 0.1 * Math.sin(ctx.time * 31)) * er); ellen.o.visible = !robban; ellen.allit(K, F, (0.9 + 0.1 * Math.sin(ctx.time * 27)) * er);
        for (const m of [fo.o.material, ellen.o.material] as ShaderMaterial[]) m.uniforms.ido.value = ctx.time;
        front.position.copy(F); front.position.z += 0.6; front.scale.setScalar(er * (1 + 0.12 * Math.sin(ctx.time * 41) + (robban ? 0.8 : 0))); tuskek.rotation.z = ctx.time * 3; burok.forEach((b, i) => b.scale.setScalar(1 + 0.1 * Math.sin(ctx.time * (23 + i * 9))));
        for (const z of szalak) z.be.o.visible = z.spir.o.visible = false;
        s.harcosok.forEach((k, q) => {
          const n = szine(k.ki), z = szalak[n], p = varhely(k), nyom = Math.max(0, 1 - (k.c ?? 1) / 0.16), au = szikek[n].aura; z.be.o.visible = z.spir.o.visible = true; (z.be.o.material as ShaderMaterial).uniforms.ido.value = ctx.time + q;
          A.set(p.x, 1.55, p.z - 0.9); z.be.allit(A, GYUJT, (0.22 + 0.2 * nyom) * er);
          const sz = q / s.harcosok.length * 6.283 + ctx.time * 5, r = 1.05 * er; B.set(Math.cos(sz) * r, Math.sin(sz) * r, 0); C.set(Math.cos(sz + 1.6) * r, Math.sin(sz + 1.6) * r, 0); z.spir.allit(A.copy(GYUJT).add(B), T.copy(F).add(C), 0.13);
          au.visible = true; au.position.set(p.x, 0.12, p.z); au.scale.setScalar(1.2 + 0.7 * nyom + 0.1 * Math.sin(ctx.time * 12 + q)); if (nyom > 0.9) ctx.particles.burst(p.x, 0.3, p.z, 1, COLORS[k.ki] ?? '#fff6da', 7);
        });
        if (vegso && s.t > 0.8 && ctx.time > kov) { kov = ctx.time + 0.09; ctx.particles.burst(F.x, F.y, F.z + 1, 3, te > 0.5 ? '#ffe37a' : '#c8f542', 11); }
      }
      // Robbanás: táguló gömb, törmelék, a király csillaggá zsugorodik.
      const g = rt - 0.35; robb.forEach((m, i) => { m.visible = robban && g > 0 && g < 1.9; if (m.visible) { m.position.copy(KIRALY).setY(KIRALY.y - 1); m.scale.setScalar(26 * (1 - Math.exp(-g * (2.4 - i * 0.3)))); (m.material as MeshBasicMaterial).opacity = 0.95 * (1 - smooth((g - 0.7) / 1.1)); } });
      gyr.visible = robban && g > 0 && g < 1.3; if (gyr.visible) { gyr.position.copy(KIRALY); gyr.scale.setScalar(4 + 34 * g); (gyr.material as MeshBasicMaterial).opacity = 1 - g / 1.3; }
      if (robban && g > 0.5 && rt < 3.8 && ctx.time > kov) { kov = ctx.time + 0.16; const n = Math.floor(rt * 9); bumm.add(9 * Math.sin(n * 2.3), 1.5 + 6 * Math.abs(Math.sin(n * 1.7)) * (1 - le), -11, 2.2 + n % 3); }
      csillam.visible = robban && rt > 2.45 && rt < 3.3; if (csillam.visible) { const u = (rt - 2.45) / 0.85; csillam.scale.setScalar(1.6 * Math.sin(Math.PI * u)); csillam.rotation.z = u * 1.5; }
      bumm.update(dt);
      // Kamera.
      const be = s.sz === 'cim' ? smooth(s.t / (s.t + s.left) * 1.15 - 0.1) : 1, d = dij ? smooth(s.t / 1.1) : 0, sz = vegso ? smooth(s.t / 1.5) : robban ? 1 - smooth((s.t - 0.4) / 2.2) : 0; if (vegso) sugarIdo = s.t;
      shot.x = 0; shot.y = 5.6 + 5.6 * (1 - be) - 2.6 * d - 1.5 * sz; shot.z = -4 - 8 * (1 - be) + 8 * d; shot.width = 26 - 9 * (1 - be) - (s.harcosok.length > 4 ? 3 : 7.5) * d; shot.height = 21 - 11 * (1 - be) - 10.6 * d + 2.6 * sz; shot.pitch = 3 - 12 * (1 - be) + 2 * d; shot.yaw = -10 * (1 - be) + sz * 7 * Math.sin(sugarIdo * 0.35);
    },
  };
}
