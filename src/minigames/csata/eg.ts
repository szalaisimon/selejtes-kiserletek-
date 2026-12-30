import { Group, InstancedMesh, Matrix4, Mesh, SphereGeometry, Color, Vector3, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, ViewContext } from '../view.ts';
import { alak, doboz, egbolt, felhok, golyo, gyur, gyuru, hangulat, jel, kocka, kup, Robbanasok, rud, sik, test, TUS, type Darab, type Hangulat, type Test } from './rajz.ts';
import { EG, gerinc, IZULET, ijhely, irany, type CsataState } from './state.ts';
import { lobogo } from './tenger.ts';

const Z = 0.9;
/** Számszeríjnyi nagy íj a gazdája színében. +x felé lő. */
function ij(parent: Object3D, h: Hangulat, color: string) {
  const node = new Group(); parent.add(node);
  const t = test(node, h, [{ g: gyuru(1.05, 0.1, 2.3), c: color, p: [-0.62, 0, 0], r: [0, 0, -1.15] }, { g: rud(0.13, 0.13, 0.5), c: '#3b2849', p: [0.43, 0, 0] }, ...[-1, 1].map((o): Darab => ({ g: golyo, c: '#ffe9b0', p: [-0.19, o * 0.96, 0], s: 0.13 }))], { vonal: 1.2 });
  const hur = [-1, 1].map((o) => { const m = new Mesh(rud(0.026, 0.026, 1, 6), jel('#fff8e6')); node.add(m); return { m, o }; });
  const nyil = nyilvesszo(node, h, color, 1);
  return { node, t, nyil, huz(k: number) { const nx = -0.19 - 0.75 * k; for (const { m, o } of hur) { const dx = -0.19 - nx, dy = o * 0.96, l = Math.hypot(dx, dy); m.scale.y = l; m.position.set(nx + dx / 2, dy / 2, 0); m.rotation.z = Math.atan2(dy, dx) - Math.PI / 2; } nyil.node.position.x = nx + 0.85; } };
}
function nyilvesszo(parent: Object3D, h: Hangulat, color: string, m: number): Test {
  const t = test(parent, h, [{ g: rud(0.055, 0.055, 1.6, 8), c: '#ffe9b0', r: [0, 0, Math.PI / 2] }, { g: kup(0.2, 0.5, 6), c: '#ffffff', p: [0.95, 0, 0], r: [0, 0, -Math.PI / 2] }, ...[-1, 1].map((o): Darab => ({ g: alak([[0, 0], [-0.45, 0.26 * o], [-0.62, 0.26 * o], [-0.3, 0]], 0.05, 0.01), c: color, p: [-0.35, 0, 0] }))], { vonal: 1.1, izzik: 0.35 });
  t.node.scale.setScalar(m);
  return t;
}
const SZARNY = [[0, 0.12], [0.55, 0.62], [1.5, 0.5], [1.22, 0.12], [1.02, -0.22], [0.72, 0.02], [0.45, -0.3], [0.22, -0.05], [0, -0.2]] as const;
function denever(parent: Object3D, h: Hangulat, f: 0 | 1 | 2) {
  const [test0, szarny] = ([['#6a3f96', '#a45fd0'], ['#5a6478', '#3c4358'], ['#ffc93c', '#fff0a8']] as const)[f], node = new Group(); parent.add(node);
  const d: Darab[] = [{ g: golyo, c: test0, s: [0.6, 0.55, 0.5] }];
  for (const o of [-1, 1]) d.push({ g: kup(0.2, 0.55, 6), c: test0, p: [o * 0.33, 0.55, 0], r: [0, 0, -o * 0.3] }, { g: golyo, c: '#f4ffb8', p: [o * 0.22, 0.1, 0.42], s: [0.18, 0.2, 0.1] }, { g: golyo, c: TUS, p: [o * 0.2, 0.07, 0.51], s: 0.075 }, { g: kup(0.06, 0.2, 5), c: '#ffffff', p: [o * 0.13, -0.3, 0.42], r: [Math.PI, 0, 0] });
  if (f === 1) d.push({ g: golyo, c: '#c8d3e6', p: [0, 0.3, 0.02], s: [0.66, 0.42, 0.56] }, { g: kup(0.12, 0.5, 6), c: '#e2574c', p: [0, 0.9, 0] }, { g: doboz(0.12, 0.5, 0.1), c: '#c8d3e6', p: [0, 0.02, 0.56] });
  if (f === 2) d.push({ g: rud(0.3, 0.26, 0.22, 8), c: '#fff6da', p: [0, 0.62, 0] }, ...[-1, 0, 1].map((o): Darab => ({ g: kup(0.09, 0.3, 5), c: '#fff6da', p: [o * 0.2, 0.84, 0.1] })));
  const t = test(node, h, d, { vonal: 1.2, izzik: f === 2 ? 0.5 : 0 });
  const sz = [-1, 1].map((o) => { const g = new Group(); g.position.x = o * 0.42; node.add(g); const w = test(g, h, [{ g: alak(SZARNY, 0.06, 0.02), c: szarny }], { vonal: 1.1, ketoldalas: true, izzik: f === 2 ? 0.4 : 0.1 }); w.node.scale.x = o; return { g, o }; });
  node.visible = false; node.scale.setScalar(1.22);
  return { node, t, sz, f, id: -1, hp: 0 };
}

export function eg() {
  const root = new Group(), h = hangulat('#eaf2ff', '#5a5aa8', '#9fd0ff', 0.25, 0.8, 0.5);
  const bolt = egbolt('#b65aa8', '#4a3aa0', '#131445', '#fff3c4', 3, 10.5, 9, 0.05, 0.16);
  root.add(bolt.mesh, felhok(h, [[-30, 3, -44, 3.6], [-14, 0, -40, 3], [16, 1, -42, 3.4], [33, 4, -45, 3.6], [-36, 15, -50, 2.2], [27, 17, -50, 2.4]], '#6a68b8'));
  const csillagok = new Mesh(gyur(Array.from({ length: 60 }, (_, i): Darab => ({ g: sik([[0, 1], [0.22, 0.22], [1, 0], [0.22, -0.22], [0, -1], [-0.22, -0.22], [-1, 0], [-0.22, 0.22]]), c: '#ffffff', p: [((i * 37) % 97 - 48) * 1.15, 8 + (i * 53) % 29, 0], s: 0.1 + 0.05 * (i % 5) }))), jel('#dfe8ff', 0.85)); csillagok.position.z = -56; csillagok.renderOrder = -55; root.add(csillagok);
  // A túlparton a hegyek és a vár, kivilágított ablakokkal: oda tartanak.
  const tavol: Darab[] = [];
  for (const [x, w, y] of [[-34, 13, 9], [-22, 10, 6], [22, 12, 8], [36, 14, 10], [-10, 9, 4.5], [11, 8, 4]] as const) tavol.push({ g: alak([[-w, 0], [-w * 0.3, y * 0.75], [0, y], [w * 0.35, y * 0.6], [w, 0]], 0.2, 0), c: '#38277a', p: [x, -4, -1] });
  for (const [x, y, w] of [[0, 9.5, 3.4], [-4.2, 7, 1.7], [4.2, 7.8, 1.7], [-7.2, 5, 1.5], [7.4, 5.4, 1.5]] as const) { tavol.push({ g: doboz(w, y, 0.4), c: '#291a5e', p: [x, y / 2 - 4, 0] }, { g: kup(w * 0.72, w * 1.5, 4), c: '#291a5e', p: [x, y - 4 + w * 0.7, 0] }); for (let i = 1; i < y / 2 - 0.5; i++) tavol.push({ g: doboz(0.4, 0.7, 0.1), c: '#ffd35c', p: [x + (i % 2 ? 0.35 : -0.35), i * 1.9 - 3.6, 0.3] }); }
  tavol.push({ g: doboz(17, 4, 0.3), c: '#291a5e', p: [0, -3.2, -0.1] });
  const tavolkep = new Mesh(gyur(tavol), jel('#ffffff')); (tavolkep.material as { vertexColors?: boolean }).vertexColors = true; tavolkep.position.set(-9, 3.4, -39); tavolkep.renderOrder = -45; root.add(tavolkep);
  // A várfok, ahonnan lőnek: pártázat, zászlók, fáklyák.
  const ko = ['#8d86b8', '#7a74a6', '#a19ac8'], d: Darab[] = [{ g: kocka(46, 1.1, 5, 0.1), c: '#6f6a9c', p: [0, -0.56, -0.6] }, { g: kocka(46, 5, 1.2, 0.1), c: '#5d588a', p: [0, -3.4, 1.6] }];
  for (let i = -11; i <= 11; i++) { d.push({ g: kocka(1.25, 0.85, 0.8, 0.12), c: ko[(i + 12) % 3], p: [i * 2.05, -0.55, 2.0] }); for (let y = 0; y < 2; y++) d.push({ g: kocka(1.9, 0.75, 0.3, 0.1), c: ko[(i * 5 + y + 60) % 3], p: [i * 2.05 + (y % 2) * 1, -1.55 - y * 0.9, 2.1] }); }
  test(root, h, d);
  const zaszlok = [0, 1].map((cs) => { const g = new Group(); g.position.set(-irany(cs) * 12.2, 0, -1.8); root.add(g); test(g, h, [{ g: rud(0.12, 0.14, 7), c: '#c9b48f', p: [0, 3.4, 0] }, { g: golyo, c: '#ffcf6b', p: [0, 7, 0], s: 0.26 }]); const z = lobogo(g, 3.4, 2.4, cs, 0.4); z.mesh.position.set(irany(cs) * 1.75, 5.6, 0); return z; });

  const ijak = [...COLORS, '#fff6da'].map((c) => ({ ...ij(root, h, c), a: 0, huzva: 0, iv: 0 }));
  const PETTY = 13, m4 = new Matrix4(), szin = new Color(), petty = new InstancedMesh(new SphereGeometry(0.13, 8, 6), jel('#ffffff', 1, { elol: true }), 7 * PETTY), pk = new InstancedMesh(new SphereGeometry(0.2, 8, 6), jel(TUS, 1, { elol: true }), 7 * PETTY);
  petty.frustumCulled = pk.frustumCulled = false; petty.renderOrder = 9; pk.renderOrder = 8; for (let i = 0; i < 7 * PETTY; i++) petty.setColorAt(i, szin); root.add(pk, petty);
  const nyilak = Array.from({ length: 26 }, () => { const node = new Group(), t = nyilvesszo(node, h, '#ffffff', 1.15), cs = new Mesh(kup(0.13, 2.8, 8).rotateZ(Math.PI / 2).translate(-1.9, 0, 0), jel('#ffffff', 0.6)); node.add(cs); node.visible = false; node.userData.nyers = true; root.add(node); return { node, t, cs, id: -1 }; });
  const rajok = [...Array.from({ length: 10 }, () => denever(root, h, 0)), ...Array.from({ length: 6 }, () => denever(root, h, 1)), ...Array.from({ length: 4 }, () => denever(root, h, 2))];

  // A Savsárkány: fej, nyakfodor, hét gerincízület tüskékkel, a végén farokbuzogány.
  const TESTE = '#3d2a78', HAS = '#d8f56a', TUSKE = '#ff6fae';
  const sark = new Group(); root.add(sark); sark.visible = false;
  const fej = new Group(); sark.add(fej);
  const fd: Darab[] = [{ g: golyo, c: TESTE, s: [1.35, 1.05, 1.05] }, { g: kocka(1.7, 0.72, 1.25, 0.3), c: TESTE, p: [1.45, 0.02, 0] }, { g: golyo, c: TESTE, p: [2.25, 0.28, 0.3], s: 0.3 }, { g: golyo, c: TUS, p: [2.45, 0.34, 0.42], s: 0.11 }];
  for (const o of [-1, 1]) fd.push({ g: kup(0.27, 1.9, 7), c: '#fff1c9', p: [-0.75, 1.25, o * 0.55], r: [0, 0, 0.85] }, { g: golyo, c: '#fdffd8', p: [0.55, 0.62, o * 0.72], s: [0.42, 0.4, 0.3] }, { g: golyo, c: '#e2574c', p: [0.72, 0.62, o * 0.93], s: [0.17, 0.27, 0.13] }, { g: kocka(0.95, 0.2, 0.24, 0.08), c: '#241748', p: [0.5, 1.0, o * 0.78], r: [0, 0, -0.35] });
  for (let i = 0; i < 6; i++) fd.push({ g: alak([[0, 0.42], [1.45, 0.1], [0, -0.42]], 0.12, 0.03), c: TUSKE, p: [-0.75, 0, 0], r: [0, 0, Math.PI - 1.25 + i * 0.5] });
  for (let i = 0; i < 5; i++) fd.push({ g: kup(0.12, 0.4, 5), c: '#ffffff', p: [0.85 + i * 0.34, -0.42, 0.5], r: [Math.PI, 0, 0] }, { g: kup(0.12, 0.4, 5), c: '#ffffff', p: [0.85 + i * 0.34, -0.42, -0.5], r: [Math.PI, 0, 0] });
  const fejt = test(fej, h, fd, { vonal: 1.7 }), all = new Group(); all.position.set(0.35, -0.55, 0); fej.add(all);
  test(all, h, [{ g: kocka(1.85, 0.42, 1.05, 0.2), c: HAS, p: [0.85, -0.18, 0] }, ...Array.from({ length: 8 }, (_, i): Darab => ({ g: kup(0.11, 0.36, 5), c: '#ffffff', p: [0.65 + (i % 4) * 0.36, 0.14, i < 4 ? 0.42 : -0.42] }))], { vonal: 1.5 });
  const tuz = test(all, h, [{ g: golyo, c: '#caff4a', p: [1.1, 0.25, 0], s: [0.55, 0.32, 0.35] }], { izzik: 1, vonal: 0 });
  const izek = Array.from({ length: IZULET - 1 }, (_, i) => { const r = 1.02 - i * 0.075, g = new Group(), utolso = i === IZULET - 2; sark.add(g);
    const t = test(g, h, [{ g: golyo, c: TESTE, s: [1.15 * r, r, r] }, { g: golyo, c: HAS, p: [0, -0.28 * r, 0.12 * r], s: [1.02 * r, 0.8 * r, 0.94 * r] }, { g: alak([[-0.5, 0], [-0.75, 1.0], [0.45, 0]], 0.14, 0.03), c: TUSKE, p: [0, 0.82 * r, 0], s: r }, ...(utolso ? [{ g: alak([[0.2, 0.3], [-1.3, 1.0], [-0.9, 0], [-1.3, -1.0], [0.2, -0.3]], 0.2, 0.05), c: TUSKE, p: [-0.4, 0, 0] } as Darab] : [])], { vonal: 1.5 });
    // Az elülső ízületen szárny is van.
    const sz = i === 1 ? [-1, 1].map((o) => { const w = new Group(); w.position.set(0, 0.5, o * 0.7); g.add(w); test(w, h, [{ g: alak([[0.5, 0], [0.9, 2.4], [-0.3, 4.6], [-1.0, 3.2], [-2.1, 3.3], [-2.0, 2.0], [-3.0, 1.6], [-1.6, 0.6], [-0.6, 0]], 0.08, 0.03), c: o > 0 ? '#7b58c8' : '#5a3fa0' }], { vonal: 1.5, ketoldalas: true }); return { w, o }; }) : [];
    return { g, t, sz }; });
  const orias = nyilvesszo(root, h, '#ffffff', 3.4), farok = new Mesh(kup(0.9, 11, 12).rotateZ(Math.PI / 2).translate(-6, 0, 0), jel('#fff2a0', 0.75)); orias.node.parent!.add(farok);
  // Forduláskor a hossztengelye körül gördül át, mint egy madár, fejtől a farokig hullámban.
  for (const g of [fej, ...izek.map((i) => i.g)]) { g.rotation.order = 'ZYX'; g.userData.nyers = true; }
  const gordul = new Float32Array(IZULET), hempereg = (i: number, a: number, dt: number) => { const cel = Math.cos(a) < 0 ? Math.PI : 0, m = Math.PI * dt / 0.28; return gordul[i] = gordul[i] < 0 ? cel : gordul[i] + Math.max(-m, Math.min(m, cel - gordul[i])); };
  orias.node.userData.nyers = farok.userData.nyers = true;
  const bumm = new Robbanasok(h, 12); root.add(bumm.root);
  const shot: Shot = { x: 0, y: 6.2, z: 0, width: 27.6, height: 16.4, pitch: 2, fov: 26 };
  let elet = 1, fv = 0, robbant = 0, kov = 0, tatva = 0;
  const kezek = [new Vector3(), new Vector3()] as [Vector3, Vector3];

  return {
    root, shot, bumm, background: '#2c2a70',
    reset() { bumm.clear(); for (const o of [...nyilak, ...rajok]) { o.id = -1; o.node.visible = false; } elet = 1; robbant = 0; gordul.fill(-1); for (const o of ijak) o.a = o.huzva = o.iv = 0; },
    update(s: CsataState, ctx: ViewContext, szine: (ki: number) => number) {
      const dt = ctx.dt; bolt.u.ido.value = s.ora * 0.12; for (const z of zaszlok) z.ido.value = s.ora;
      for (const i of ijak) i.node.visible = false;
      let db = 0;
      for (const k of s.harcosok) {
        const n = szine(k.ki), o = ijak[n], x = ijhely(k), nyug = irany(k.cs) > 0 ? 0.35 : Math.PI - 0.35, cel = k.c !== null;
        // Célzáskor az íj azonnal követi az ujjat, elengedés után utánaleng, és úgy ereszkedik vissza.
        o.a = o.a === 0 ? nyug : o.a + ((k.c ?? nyug) - o.a) * (1 - Math.exp(-dt * (cel ? 40 : 7)));
        o.huzva += ((cel ? 1 : 0) - o.huzva) * (1 - Math.exp(-dt * (cel ? 22 : 60))); o.iv = clamp01(o.iv + dt * (cel && s.sz === 'megy' ? 9 : -9));
        const a = o.a, huz = o.huzva;
        o.node.visible = true; o.node.position.set(x + Math.cos(a) * 0.95, EG.vall + Math.sin(a) * 0.75 - 0.55 * (1 - huz), Z); o.node.scale.setScalar(1.15); o.node.rotation.z = a; o.huz(huz * (0.94 + 0.06 * Math.sin(ctx.time * 22))); o.nyil.node.visible = cel;
        const p = ctx.poses[k.ki];
        if (p) { const c = Math.cos(a), z = Math.sin(a), hx = -0.19 - 0.75 * huz; kezek[0].set(o.node.position.x + c * hx, o.node.position.y + z * hx, Z); kezek[1].set(o.node.position.x + c * 0.42, o.node.position.y + z * 0.42, Z); p.hold = { points: c > 0 ? [new Vector3().copy(kezek[1]), new Vector3().copy(kezek[0])] : [new Vector3().copy(kezek[0]), new Vector3().copy(kezek[1])], lean: 0.12 * huz, away: 0 }; }
        if (!o.iv) continue;
        // A pettyek a nyíl valódi útját mutatják.
        for (let q = 0; q < PETTY; q++) { const t = 0.06 + q * 0.03, px = x + Math.cos(a) * (0.9 + EG.nyil * t), py = EG.vall + Math.sin(a) * (0.9 + EG.nyil * t) - EG.g / 2 * t * t, r = (1.25 - 0.045 * q) * clamp01(o.iv * 2 - q / PETTY); petty.setMatrixAt(db, m4.makeScale(r, r, r).setPosition(px, py, 1.2)); pk.setMatrixAt(db, m4); petty.setColorAt(db++, szin.set(COLORS[k.ki] ?? '#fff6da')); }
      }
      petty.count = pk.count = db; petty.instanceMatrix.needsUpdate = pk.instanceMatrix.needsUpdate = true; if (petty.instanceColor) petty.instanceColor.needsUpdate = true;
      for (const n of nyilak) if (n.id >= 0 && !s.golyok.some((g) => g.id === n.id)) { n.id = -1; n.node.visible = false; }
      if (s.fel === 2) for (const g of s.golyok) {
        let n = nyilak.find((x) => x.id === g.id);
        if (!n) { n = nyilak.find((x) => x.id < 0); if (!n) continue; n.id = g.id; const c = COLORS[s.harcosok[g.h].ki] ?? '#fff6da'; (n.cs.material as { color: Color }).color.set(c); n.t.anyag.uniforms.szin.value.set(c).lerp(szin.set('#ffffff'), 0.4); }
        n.node.visible = true; n.node.position.set(g.x, g.y, Z); n.node.rotation.z = Math.atan2(g.vy, g.vx);
      }
      for (const r of rajok) if (r.id >= 0) {
        const d = s.denever.find((x) => x.id === r.id);
        if (!d || s.fel !== 2) { if (s.fel === 2 && Math.abs(r.node.position.x) < EG.x + 0.6) { bumm.add(r.node.position.x, r.node.position.y, 0.6, r.f === 2 ? 1.5 : 1.05); ctx.particles.burst(r.node.position.x, r.node.position.y, 1, 7, r.f === 2 ? '#ffe27a' : '#b98be0', 7); } r.id = -1; r.node.visible = false; }
      }
      if (s.fel === 2) for (const d of s.denever) {
        let r = rajok.find((x) => x.id === d.id);
        if (!r) { r = rajok.find((x) => x.id < 0 && x.f === d.f); if (!r) continue; r.id = d.id; r.hp = d.hp; }
        if (d.hp < r.hp) { r.hp = d.hp; r.t.anyag.uniforms.villan.value = 1; ctx.particles.burst(d.x, d.y, 1, 5, '#e8f0ff', 6); }
        r.t.anyag.uniforms.villan.value = Math.max(0, r.t.anyag.uniforms.villan.value - dt * 5);
        r.node.visible = true; r.node.position.set(d.x, d.y, 0.4); r.node.rotation.set(0, d.b * 0.5, -d.b * 0.12); const cs = 0.7 * Math.sin(ctx.time * (d.f === 2 ? 26 : 15) + d.id); for (const w of r.sz) w.g.rotation.z = w.o * cs;
      }
      // Sárkány.
      const vege = s.sz === 'vege', sd = s.fel === 2 ? s.sarkany : null; sark.visible = !!sd;
      if (sd) {
        if (sd.hp < elet) { fv = 1; } elet = sd.hp; fv = Math.max(0, fv - dt * 6);
        const halott = vege && s.t > 1.5, u = halott ? s.t - 1.5 : 0, zuh = u * u * 3.2; tatva += ((Math.sin(s.ora * 1.7) > 0.3 || fv > 0 || halott ? 1 : 0.15) - tatva) * Math.min(1, dt * 8);
        if (!vege || s.t < 0.1) robbant = 0;
        const hol = (i: number) => { const p = gerinc(sd.o, i, sd.b), q = gerinc(sd.o + 0.05, i, sd.b); return { ...p, a: Math.atan2(q.y - p.y, q.x - p.x) }; };
        const f = hol(0); fej.position.set(f.x, f.y - zuh, 0.3); fej.rotation.z = f.a + (halott ? u * 1.5 : 0); fej.rotation.x = hempereg(0, f.a, dt); fej.scale.setScalar(1.12); all.rotation.z = -0.62 * tatva; tuz.node.visible = tatva > 0.6; fejt.anyag.uniforms.villan.value = fv;
        izek.forEach(({ g, t, sz }, i) => { const p = hol(i + 1); g.position.set(p.x, p.y - zuh * (1 - i * 0.05), -0.05 * i); g.rotation.z = p.a; g.rotation.x = hempereg(i + 1, p.a, dt); t.anyag.uniforms.villan.value = fv * 0.8; for (const { w, o } of sz) w.rotation.x = o * (0.55 + 0.6 * Math.sin(ctx.time * 6.5)); g.visible = robbant < i + 1; });
        fej.visible = robbant < IZULET;
        // Vesztekor a farkától a fejéig végigrobban.
        if (halott) while (robbant < IZULET && u > (robbant + 0.5) * 0.14) { const i = IZULET - 1 - robbant, o = i ? izek[i - 1].g : fej; bumm.add(o.position.x, o.position.y, 1.2, i ? 2.3 : 5.2); ctx.particles.burst(o.position.x, o.position.y, 1, 8, i % 2 ? '#d8f56a' : '#ff9ac4', 9); robbant++; izek.forEach(({ g }, n) => { if (n + 1 >= i) g.visible = false; }); if (!i) fej.visible = false; }
        if (halott) { izek.forEach(({ g }, n) => { g.visible = n + 1 < IZULET - robbant; }); fej.visible = robbant < IZULET; }
      }
      // A győztes csapat óriásnyila adja a kegyelemdöfést.
      const lo = vege && !!sd && s.t < 1.5; orias.node.visible = farok.visible = lo;
      if (lo) { const c = gerinc(sd!.o, 0, sd!.b), i = s.nyer === 1 ? 1 : -1, x0 = i * 7, u = clamp01(s.t / 1.5) ** 1.6, x = x0 + (c.x - x0) * u, y = 1 + (c.y - 1) * u; orias.node.position.set(x, y, 2); orias.node.rotation.z = farok.rotation.z = Math.atan2(c.y - 1, c.x - x0); farok.position.copy(orias.node.position); farok.scale.set(0.6 + 0.4 * u, 1 + 0.2 * Math.sin(ctx.time * 40), 1); if (ctx.time > kov) { kov = ctx.time + 0.05; ctx.particles.burst(x, y, 2, 2, '#fff2a0', 4); } }
      bumm.update(dt);
      const be = s.sz === 'cim' ? smooth(s.t / (s.t + s.left)) : 1, ra = vege && sd ? smooth((s.t - 0.2) / 1.1) * (1 - smooth((s.t - 3.4) / 0.9)) * 0.6 : 0, f = sd ? gerinc(sd.o, 0, sd.b) : { x: 0, y: 8 };
      shot.x = 3 * (1 - be) + f.x * ra; shot.y = 6.2 + 5.05 * (1 - be) + (f.y - 6.2) * ra; shot.width = 27.6 - 6 * (1 - be) - 9 * ra; shot.height = 16.4 - 4.3 * (1 - be) - 5.9 * ra; shot.pitch = 2 - 6 * (1 - be); shot.yaw = 9 * (1 - be);
    },
  };
}
