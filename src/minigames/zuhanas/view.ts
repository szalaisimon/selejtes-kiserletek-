import {
  CanvasTexture, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../../shared/protocol.ts';
import { enamel, put, white } from '../asztal.ts';
import { bevonat, csontvaz } from '../donto/kellek.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Shot, View } from '../view.ts';
import { akadalyok, EG, fujo, taj, ulofelho, viharfelho, villam } from './eg.ts';
import { ALUL, FAL, SZEL, VALL, VASTAG, VIHAR, type ZuhanasState } from './state.ts';

const DB = 26, GOMOLY = 160, m4 = new Matrix4(), q = new Quaternion(), v3 = new Vector3(), s3 = new Vector3();
/** Ennyi ideig rázza az áram: addig váltakozik a csontváz és a kormos figura. */
const RAZ = 0.75;

/** Puha korong, világos ég előtt is látszó fényudvarnak. */
function udvar(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 128;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.95], [0.35, 0.6], [0.65, 0.2], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
/** Kék-krém ferde csíkozás a gátakra. */
function csikos(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64;
  g.fillStyle = EG.gat; g.fillRect(0, 0, 64, 64); g.fillStyle = '#dfe5e6';
  for (const d of [-64, 0, 64]) { g.beginPath(); g.moveTo(d, 64); g.lineTo(d + 22, 64); g.lineTo(d + 86, 0); g.lineTo(d + 64, 0); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1, 1); return t;
}

/** Zuhanás a felhők közt. A folyosó és az akadályok együtt futnak felfelé, a figurák helyben kapálóznak, fölöttük jön a vihar. */
export async function loadZuhanas(): Promise<View<ZuhanasState>> {
  const root = new Group(), shot: Shot = { x: 0, y: -0.35, z: 0, width: 21.6, height: 19.4, pitch: 0, fov: 30 };
  const eg = taj(root), vihar = viharfelho(root);
  const inst = (g: BufferGeometry, m: Material, n: number, arnyek = true) => { const o = new InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = arnyek; root.add(o); return o; };
  const feny = udvar(), halo = (color: string, size: number, parent: Object3D = root) => { const m = put(parent, new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map: feny, color, transparent: true, depthWrite: false, toneMapped: false }))); m.position.z = -0.7; return m; };

  // Akadályok: a hosszuk soronként más, ezért a közepük nyúlik, a rajtuk lévő díszek nem. Semmi sem lóg túl a hitboxon.
  const sotet = enamel(EG.gat), vil = enamel('#e8e6dc');
  const hajo = inst(new CylinderGeometry(VASTAG, VASTAG, 1, 28).rotateZ(Math.PI / 2), sotet, DB), abroncs = inst(new TorusGeometry(VASTAG, 0.055, 8, 28).rotateY(Math.PI / 2), vil, DB * 5), ablak = inst(new CylinderGeometry(0.15, 0.15, 0.1, 20).rotateX(Math.PI / 2), vil, DB * 5, false);
  const csik = csikos(), gerenda = inst(new RoundedBoxGeometry(1, VASTAG * 1.9, 0.76, 2, 0.1), new MeshStandardMaterial({ map: csik, roughness: 0.3 }), GOMOLY), gomoly = inst(new SphereGeometry(1, 20, 14), enamel(EG.gat2), GOMOLY);
  const tomor = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }), ak = akadalyok(), varju = inst(ak.varju, tomor, GOMOLY), szarny = inst(ak.szarny, tomor, GOMOLY), ing = inst(ak.ing, tomor, GOMOLY), gatya = inst(ak.gatya, tomor, GOMOLY), zongora = inst(ak.zongora, tomor, GOMOLY);
  const kotel = inst(new CylinderGeometry(0.045, 0.045, 1, 8).rotateZ(Math.PI / 2), enamel('#8b6f55'), DB);
  // A rés két széle: pulzáló piros gömb fehér gallérral, a résben lefelé mutató nyilak.
  const gomb = inst(new SphereGeometry(0.5, 24, 16), new MeshStandardMaterial({ color: EG.piros, emissive: '#ff2414', emissiveIntensity: 0.9, roughness: 0.2 }), DB * 2), galler = inst(new TorusGeometry(0.44, 0.13, 10, 28).rotateY(Math.PI / 2), enamel(white), DB * 2);
  const izzas = inst(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: feny, color: '#ff4436', transparent: true, depthWrite: false, toneMapped: false, opacity: 0.8 }), DB * 2, false);
  const nyilS = new Shape(); [[-0.55, 0.3], [0, -0.12], [0.55, 0.3], [0.55, 0.02], [0, -0.4], [-0.55, 0.02]].forEach(([x, y], i) => (i ? nyilS.lineTo(x, y) : nyilS.moveTo(x, y)));
  const nyil = inst(new ShapeGeometry(nyilS), new MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), DB * 2, false);

  // Kevés, halvány csík: ettől érződik a sebesség.
  const vonal = inst(new PlaneGeometry(0.06, 1), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), 26, false);
  const csikok = Array.from({ length: 26 }, (_, i) => ({ x: (Math.random() * 2 - 1) * FAL, y: Math.random() * 24 - 12, z: -2.5 - Math.random() * 2, h: 0.8 + (i % 5) * 0.35 }));

  const fujok = Array.from({ length: 3 }, () => fujo(root));
  const szel = inst(new RoundedBoxGeometry(1.7, 0.09, 0.05, 1, 0.02), new MeshBasicMaterial({ color: '#8fb4cb', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), 54, false);

  // Nehezék: fül és test, rajta lefelé nyíl. Zölden dereng, mert ez jó.
  const sulyG = mergeGeometries([new CylinderGeometry(0.42, 0.66, 0.9, 28).toNonIndexed(), new TorusGeometry(0.25, 0.09, 8, 24).translate(0, 0.64, 0).toNonIndexed()])!;
  const sulyok = Array.from({ length: 4 }, () => { const g = put(root, new Group()), m = new Mesh(sulyG, new MeshStandardMaterial({ color: '#35b277', roughness: 0.28, metalness: 0.1 })), n = put(g, new Mesh(new ShapeGeometry(nyilS), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), 0, -0.02, 0.72); n.scale.setScalar(0.6); halo('#53d99a', 3, g); m.castShadow = true; g.add(m); g.visible = false; return g; });
  const csavarG = mergeGeometries([new CylinderGeometry(0.4, 0.4, 0.26, 6).translate(0, 0.42, 0), new CylinderGeometry(0.17, 0.17, 0.85, 14), ...[0, 1, 2, 3].map((k) => new TorusGeometry(0.18, 0.045, 6, 16).rotateX(Math.PI / 2).translate(0, 0.12 - k * 0.15, 0))].map((g) => g.toNonIndexed()))!;
  const csavarok = Array.from({ length: 10 }, () => { const m = put(root, new Mesh(csavarG, enamel('#3c4a5c'))); m.castShadow = true; m.visible = false; return m; });

  // Villám: jel a legfelső szinten lévők feje fölött, a célzott fölött megnő, aztán a nagy lecsap.
  const jelek = COLORS.map(() => villam(root)), nagyok = COLORS.map(() => villam(root)), csontok = COLORS.map((c) => csontvaz(root, c)), ulok = COLORS.map((c) => ulofelho(root, c)), korom = bevonat(root, '#1d1a26', shot.pitch);
  const villan = halo('#fffbe0', 60); villan.position.set(0, 2, 3); villan.visible = false; villan.renderOrder = 8; villan.material.depthTest = false;
  const hold = COLORS.map(() => ({ x: 0, z: 0, szedul: 0, orul: 0, ki: 99, kx: 0, ky: 0 }));
  let fut = 0, dY = VIHAR, regi = -1, csapas = 9, nez = 0;
  const hide = (o: Object3D[], from: number) => { for (let i = from; i < o.length; i++) o[i].visible = false; };
  const ujra = () => { dY = VIHAR; csapas = 9; for (const h of hold) { h.szedul = h.orul = h.z = 0; h.ki = 99; } };

  return {
    root, shot, premium: true, shadows: true, background: EG.kozep,
    reset() { fut = 0; regi = -1; ujra(); },
    handle(e, { poses, particles }) {
      const p = poses[e.slot];
      if (!p) return;
      if (e.type === 'hit') { hold[e.slot].szedul = 0.55; particles.burst(p.x, p.y + 0.9, 0.6, 10, '#ffffff', 6); particles.burst(p.x, p.y + 0.9, 0.6, 6, COLORS[e.slot], 5); }
      if (e.type === 'safe') { hold[e.slot].orul = 0.9; particles.burst(p.x, p.y + 0.9, 0.6, 12, '#69d3a0', 5); }
      if (e.type === 'out') { Object.assign(hold[e.slot], { ki: 0, kx: p.x, ky: p.y }); csapas = 0; for (const c of [COLORS[e.slot], EG.villam, '#ffffff']) particles.burst(p.x, p.y + 0.9, 1.2, 9, c, 8); }
    },
    update(s, { poses, figures, time, dt }) {
      if (s.menet !== regi) { regi = s.menet; ujra(); }
      fut += s.v * dt; csapas += dt;
      eg(fut, time, s.napszak);

      const n = { hajo: 0, abroncs: 0, ablak: 0, gerenda: 0, gomoly: 0, varju: 0, ing: 0, gatya: 0, zongora: 0, kotel: 0, gomb: 0, nyil: 0 };
      const rak = (o: InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { if (i < o.instanceMatrix.count) o.setMatrixAt(i, m4.compose(v3.set(x, y, z), q.identity(), s3.set(sx, sy, sz))); };
      const luktet = 0.5 + 0.5 * Math.sin(time * 5);
      for (const sor of s.sorok) {
        if (sor.y > dY + 1.4) continue; // A vihar már elnyelte.
        const tomb = [...sor.tomb].sort((a, b) => a[0] - b[0]), y = sor.y;
        for (const [x, w] of tomb) {
          // Belül a felhőfolyosóba ér, nem lóg a levegőben.
          if (sor.fajta === 'cso') {
            rak(hajo, n.hajo++, x, y, 0, 2 * w);
            const db = Math.floor((w - 0.55) / 0.8);
            for (let k = -db; k <= db; k++) if (k % 2) rak(abroncs, n.abroncs++, x + k * 0.8, y, 0); else rak(ablak, n.ablak++, x + k * 0.8, y, VASTAG);
          } else if (sor.fajta === 'varju') {
            const db = Math.max(1, Math.round(2 * w / 0.95)), l = 2 * w / db, k0 = Math.min(1, l / 1.1), dir = sor.id % 2 ? 1 : -1;
            for (let k = 0; k < db; k++) { const px = x - w + (k + 0.5) * l, py = y + 0.05 * Math.sin(time * 9 + k * 1.7), i = n.varju++; rak(varju, i, px, py, 0, dir * k0 * 1.1, k0 * 1.35, k0); rak(szarny, i, px - dir * 0.08, py, 0.3, k0 * 1.2, 1.25 * Math.cos(time * 17 + k * 1.3), k0); }
          } else if (sor.fajta === 'ruha') {
            rak(kotel, n.kotel++, x, y + 0.3, 0, 2 * w);
            const db = Math.max(1, Math.round(2 * w / 0.86)), l = 2 * w / db, k0 = Math.min(1.1, l / 0.84);
            for (let k = 0; k < db; k++) { const px = x - w + (k + 0.5) * l, sz = 0.92 + 0.08 * Math.sin(time * 8 + k * 2 + sor.id); if ((k + sor.id) % 2) rak(ing, n.ing++, px, y - 0.02, 0, k0 * sz, 1.3, 1); else rak(gatya, n.gatya++, px, y - 0.02, 0, k0 * sz, 1.3, 1); }
          } else if (sor.fajta === 'zongora') { const db = Math.max(1, Math.round(2 * w / 1.05)), l = 2 * w / db; for (let k = 0; k < db; k++) rak(zongora, n.zongora++, x - w + (k + 0.5) * l, y + 0.03 * Math.sin(time * 6 + k), 0, l, 1, 1); }
          else if (sor.fajta === 'gerenda') { const db = Math.max(1, Math.round(2 * w / 1.1)), l = 2 * w / db; for (let k = 0; k < db; k++) rak(gerenda, n.gerenda++, x - w + (k + 0.5) * l, y, 0, l * 1.04); }
          else { const db = Math.max(1, Math.round(2 * w / 0.62)), l = 2 * w / db; for (let k = 0; k < db; k++) { const r = 0.45 + 0.05 * Math.sin(k * 2.4 + sor.id); rak(gomoly, n.gomoly++, x - w + (k + 0.5) * l, y + 0.05 * Math.sin(k * 1.9), (k % 2) * 0.16, r, r, r); } }
        }
        // A rések: a tömbök közti hely, a falnál is.
        let from = -SZEL - VALL;
        for (const [a, b] of [...tomb.map(([x, w]) => [x - w, x + w]), [SZEL + VALL, 0]]) {
          if (a - from > 1.4) {
            for (const [x, o] of [[from, -1], [a, 1]]) { const i = n.gomb++, k = 1 + 0.1 * luktet; rak(gomb, i, x + o * 0.38, y, 0.1, k, k, k); rak(galler, i, x + o * 0.72, y, 0.1); rak(izzas, i, x + o * 0.38, y, 0.75, 2.1 + 0.6 * luktet, 2.1 + 0.6 * luktet); }
            for (let k = 0; k < 2; k++) rak(nyil, n.nyil++, (from + a) / 2, y + 0.75 - k * 0.62 - 0.3 * ((time * 1.6) % 1), -0.9, 1 + 0.2 * (1 - k), 1.1);
          }
          from = Math.max(from, b);
        }
      }
      for (const [o, i] of [[hajo, n.hajo], [abroncs, n.abroncs], [ablak, n.ablak], [gerenda, n.gerenda], [gomoly, n.gomoly], [varju, n.varju], [szarny, n.varju], [ing, n.ing], [gatya, n.gatya], [zongora, n.zongora], [kotel, n.kotel], [gomb, n.gomb], [galler, n.gomb], [izzas, n.gomb], [nyil, n.nyil]] as const) { o.count = Math.min(i, o.instanceMatrix.count); o.instanceMatrix.needsUpdate = true; }

      const nyul = 0.4 + s.v * 0.12;
      csikok.forEach((c, i) => { c.y += s.v * 1.15 * dt; if (c.y > 11) { c.y = ALUL - 1; c.x = (Math.random() * 2 - 1) * FAL; } rak(vonal, i, c.x, c.y, c.z, 1, c.h * nyul); });
      vonal.instanceMatrix.needsUpdate = true;

      let nf = 0; szel.count = 0;
      for (const f of s.szelek.slice(0, 3)) {
        const o = fujok[nf]; o.node.visible = true; o.node.position.set(-f.dir * (FAL - 0.1), f.y, -0.2); o.node.scale.x = f.dir; o.mutat(time);
        for (let i = 0; i < 18; i++) { const t = (time * 1.1 + i * 0.137 + nf) % 1, x = f.dir * (-FAL + 1.4 + t * (2 * FAL - 1.4)); rak(szel, szel.count++, x, f.y + ((i * 0.618) % 1 - 0.5) * 3.6, -0.8, 0.3 + 1.2 * Math.sin(t * Math.PI)); }
        nf++;
      }
      hide(fujok.map((f) => f.node), nf); szel.instanceMatrix.needsUpdate = true;
      s.sulyok.slice(0, 4).forEach((o, i) => { const g = sulyok[i]; g.visible = true; g.position.set(o.x, o.y, 0); g.rotation.z = 0.14 * Math.sin(time * 4 + i); g.scale.setScalar(1.05 + 0.08 * Math.sin(time * 7)); });
      hide(sulyok, s.sulyok.length);
      s.csavarok.slice(0, 10).forEach((o, i) => { const m = csavarok[i]; m.visible = true; m.position.set(o.x, o.y, 0.3); m.rotation.set(time * 6, 0, time * 9 + o.id); });
      hide(csavarok, s.csavarok.length);

      // A vihar arra néz, akit céloz, különben a legfelső játékosra.
      dY += (s.vihar - dY) * (1 - Math.exp(-8 * dt));
      const legf = poses.reduce((b, p, i) => (p.shown && s.szint[i] < 3 && (b < 0 || s.szint[i] > s.szint[b]) ? i : b), -1), cel = s.villam?.slot ?? legf;
      if (cel >= 0 && csapas > 0.5) nez = poses[cel].x;
      const kesz = s.villam ? 1 - clamp01(s.villam.left / 0.75) : 0;
      vihar.mutat(dY, nez, s.villam ? 0.4 + 0.6 * kesz : cel >= 0 && s.szint[cel] === 2 ? 0.25 : 0, csapas, time);
      villan.visible = csapas < 0.22; villan.material.opacity = 0.6 * (1 - csapas / 0.22);

      poses.forEach((p, i) => {
        const h = hold[i], f = figures[i], ki = s.szint[i] === 3, ny = s.phase === 'vege' && !ki, fogva = s.fogva.includes(i), celzott = s.villam?.slot === i;
        h.szedul -= dt; h.orul -= dt; h.ki = ki ? h.ki + dt : 99;
        const raz = p.shown && ki && h.ki < RAZ, jel = jelek[i], nagy = nagyok[i], cs = csontok[i], ulo = ulok[i];
        p.ring = false; p.floor = null;
        jel.visible = p.shown && !ki && s.phase === 'megy' && (celzott || (s.szint[i] === 2 && !fogva) || fogva);
        nagy.visible = p.shown && ki && h.ki < 0.42; cs.node.visible = false;
        ulo.visible = p.shown && ki && !raz;
        if (!p.shown) { korom.mutat(poses, i, 0); return; }
        // Akik épp átbújnak egymáson, azok közül az egyik elöl, a másik hátul megy el.
        const masik = ki ? -1 : poses.findIndex((o, j) => j !== i && o.shown && s.szint[j] === s.szint[i] && Math.abs(o.x - p.x) < 1.3);
        h.z += ((fogva || celzott ? 2.6 : s.vedett[i] ? 1.1 : masik < 0 ? 0 : i < masik ? 0.6 : -0.6) - h.z) * (1 - Math.exp(-14 * dt));
        p.node.position.z = ki ? 4.5 : h.z;
        h.x += (Math.max(-0.5, Math.min(0.5, -f.vx * 0.045)) - h.x) * (1 - Math.exp(-12 * dt));
        p.node.rotation.z = ki || ny ? 0 : fogva || celzott ? 0.12 * Math.sin(time * 38) : h.x + 0.05 * Math.sin(time * 9 + i * 2);
        p.clip = (ny ? 'Win' : raz ? 'Hit' : ki ? (h.ki < 2.2 ? 'Dizzy' : s.toltes[i] > 1.6 ? 'Laugh' : 'Idle') : s.phase === 'indul' ? 'Wave' : fogva || celzott ? 'Fear' : h.szedul > 0 ? 'Hit' : h.orul > 0 ? 'Win' : s.szint[i] === 2 ? 'Fear' : 'Fall') satisfies Clip;
        if (s.vedett[i] && !ki && !fogva && s.phase === 'megy' && h.orul <= 0) p.node.visible = Math.sin(time * 34) > -0.35; // Sérülés után villog.
        p.node.scale.multiplyScalar(ki && !raz ? 0.74 : 0.86);

        if (jel.visible) {
          // A célzott jele megnő, gyorsuló ütemben lüktet, és a feje fölé ereszkedik.
          const k = celzott ? 1.15 + 0.75 * smooth(kesz) + 0.2 * Math.sin(time * (18 + 22 * kesz)) : fogva ? 0.8 : 0.72 + 0.08 * Math.sin(time * 6);
          jel.scale.set(k * 1.25, k * 1.25, 1); jel.position.set(p.x + (celzott ? 0 : 0.62), p.y + (celzott ? 2.15 : 1.75), h.z + 1.6); jel.rotation.z = 0.15 * Math.sin(time * (celzott ? 31 : 4));
        }
        if (nagy.visible) {
          const le = clamp01(h.ki / 0.06), tol = Math.max(dY + 2.2, h.ky + 5), ig = h.ky + 1.95, mag = (tol - ig) * le;
          nagy.position.set(h.kx + (h.ki < 0.24 ? 0.18 * Math.sin(time * 70) : 0), tol - mag / 2, 5.3); nagy.scale.set(4.2 * (1 - smooth((h.ki - 0.24) / 0.18)) + 0.01, mag * 1.05 + 0.01, 1.4);
        }
        if (raz) {
          // Átvilágít az áram: csontváz és kormos figura váltakozik.
          const csont = Math.floor(h.ki * 11) % 2 === 0;
          cs.node.visible = csont; p.node.visible = !csont;
          cs.node.position.set(p.x + 0.07 * Math.sin(time * 90), p.y + 0.05, 4.5); cs.node.scale.setScalar(0.78); cs.integet(h.ki);
        }
        const ero = !ki ? 0 : h.ki < 2.4 ? 1 : 1 - 0.62 * smooth((h.ki - 2.4) / 0.8);
        if (ulo.visible) { const k = smooth((h.ki - RAZ) / 0.25); ulo.position.set(p.x, p.y + 0.05 + 0.06 * Math.sin(time * 2 + i), 3.9); ulo.scale.setScalar(Math.max(0.01, k)); }
        // A pislogó szem a figura elé kerül, ezért a bevonat a kirajzolt mélységet kapja.
        const { z } = p; p.z = p.node.position.z;
        korom.mutat(poses, i, p.node.visible ? ero : 0, h.ki, p.y - (raz ? 0.15 : 0.32));
        p.z = z;
      });
    },
  };
}
