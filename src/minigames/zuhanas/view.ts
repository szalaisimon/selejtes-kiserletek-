import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector3, type Object3D, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../../shared/protocol.ts';
import { bubble, glow } from '../premium.ts';
import type { Clip, Shot, View } from '../view.ts';
import { ALUL, DARALO, FAL, VASTAG, type ZuhanasState } from './state.ts';

/** A háttércsempék mérete egységben: art/labor/ujak.py. */
const HATSO = -4.2, MAG = 16, MELY = 20, DB = 26;
const m4 = new Matrix4(), q = new Quaternion(), v = new Vector3(), s3 = new Vector3();

async function tile(name: string): Promise<Texture> {
  const t = await new TextureLoader().loadAsync(`/premium/${name}.webp`);
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
  return t;
}
/** Átmenetes sötétítés: `stops` alulról felfelé, áttetszőség szerint. */
function shade(w: number, h: number, stops: [number, number][], color = '12,34,44'): Mesh {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 4; c.height = 256;
  const r = g.createLinearGradient(0, 256, 0, 0);
  for (const [at, a] of stops) r.addColorStop(at, `rgba(${color},${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 4, 256);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
}
/** Sárga-fekete csíkozás. */
function hazard(): Texture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 64;
  g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#17252b';
  for (const d of [-64, 0, 64]) { g.beginPath(); g.moveTo(d, 64); g.lineTo(d + 32, 64); g.lineTo(d + 96, 0); g.lineTo(d + 64, 0); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; return t;
}

/** Zuhanás a szellőzőaknában. A fal, az akadályok és a csíkok együtt futnak felfelé, a figurák helyben kapálóznak. */
export async function loadZuhanas(): Promise<View<ZuhanasState>> {
  const root = new Group(), [back, wall] = await Promise.all([tile('akna'), tile('aknaoldal')]);
  const shot: Shot = { x: 0, y: -0.75, z: 0, width: 21.6, height: 18.4, pitch: 0, fov: 30 };
  // Az akna: hátfal és a két, a kameráig futó oldalfal.
  back.repeat.set(1, 3); wall.repeat.set(1, 4);
  const hat = new Mesh(new PlaneGeometry(26, MAG * 3), new MeshBasicMaterial({ map: back, toneMapped: false, color: '#8299a6' }));
  hat.position.set(0, 0, HATSO);
  root.add(hat);
  for (const k of [-1, 1]) {
    const m = new Mesh(new PlaneGeometry(MELY, MAG * 4), new MeshBasicMaterial({ map: wall, toneMapped: false, color: k < 0 ? '#c2d2d9' : '#9fb4be' }));
    m.position.set(k * (FAL + 0.25), 0, HATSO + MELY / 2);
    m.rotation.y = -k * Math.PI / 2;
    root.add(m);
    // Sarokárnyék a hátfalon.
    const a = shade(MAG * 3, 3.4, [[0, 0.5], [1, 0]]); a.rotation.z = k * Math.PI / 2; a.position.set(k * (FAL - 1.4), 0, HATSO + 0.03); root.add(a);
  }
  // Lent sötétből jönnek az akadályok, fent a daráló árnyéka van.
  const mely = shade(60, 14, [[0, 0.88], [0.3, 0.55], [1, 0]]); mely.position.set(0, -9.4, HATSO + 0.1); mely.renderOrder = 1; root.add(mely);
  const elol = shade(60, 6, [[0, 0.75], [1, 0]]); elol.position.set(0, -9.4, 2.4); elol.renderOrder = 20; root.add(elol);

  // Akadályok: a hosszuk soronként más, ezért a közepük nyúlik, a végük nem.
  const ink = new MeshStandardMaterial({ color: '#23424f', roughness: 0.32, metalness: 0.25 }), csik = hazard(), veg = new MeshStandardMaterial({ map: csik, roughness: 0.4 }), steel = new MeshStandardMaterial({ color: '#dfe8ec', roughness: 0.3, metalness: 0.55 });
  csik.repeat.set(4, 1);
  const inst = (g: ConstructorParameters<typeof InstancedMesh>[0], m: ConstructorParameters<typeof InstancedMesh>[1], n: number) => { const o = new InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = true; root.add(o); return o; };
  const cso = inst(new CylinderGeometry(VASTAG, VASTAG, 1, 28).rotateZ(Math.PI / 2), ink, DB), gallér = inst(new CylinderGeometry(VASTAG + 0.17, VASTAG + 0.17, 0.62, 28).rotateZ(Math.PI / 2), veg, DB * 2), perem = inst(new TorusGeometry(VASTAG + 0.1, 0.08, 8, 28).rotateY(Math.PI / 2), steel, DB * 2);
  const polc = inst(new RoundedBoxGeometry(1, VASTAG * 1.5, 2, 2, 0.08), ink, DB), el = inst(new BoxGeometry(1, 0.34, 0.06), veg, DB), sarok = inst(new RoundedBoxGeometry(0.34, VASTAG * 1.9, 2.15, 2, 0.1), steel, DB * 2);

  // Csíkok: ettől érződik a sebesség.
  const vonal = new InstancedMesh(new PlaneGeometry(0.05, 1), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }), 60);
  vonal.frustumCulled = false; root.add(vonal);
  const csikok = Array.from({ length: 60 }, (_, i) => ({ x: (Math.random() * 2 - 1) * FAL, y: Math.random() * 22 - 11, z: i % 3 ? -2.5 - Math.random() : 1.5 + Math.random() * 2, h: 0.8 + Math.random() * 1.8 }));

  // Ventilátorok a falon, és a levegő, amit fújnak.
  const lapat = new RoundedBoxGeometry(0.16, 1.7, 0.62, 2, 0.07).translate(0, 0.95, 0), rotor = mergeGeometries([0, 1, 2, 3].map((k) => lapat.clone().rotateY(0.6).rotateX(k * Math.PI / 2)))!;
  const fans = Array.from({ length: 3 }, () => {
    const g = new Group(), haz = new Mesh(new CylinderGeometry(2.1, 2.1, 0.7, 40, 1, true).rotateZ(Math.PI / 2), new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, side: 2 })), kar = new Mesh(new TorusGeometry(2.1, 0.16, 10, 44).rotateY(Math.PI / 2), veg), r = new Mesh(rotor, new MeshStandardMaterial({ color: '#46c0ee', roughness: 0.3 })), agy = new Mesh(new SphereGeometry(0.42, 20, 14), steel);
    g.add(haz, kar, r, agy); g.visible = false; root.add(g);
    return { g, r, kar };
  });
  const szel = new InstancedMesh(new PlaneGeometry(1.6, 0.07), new MeshBasicMaterial({ color: '#e9fbff', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), 54);
  szel.frustumCulled = false; root.add(szel);

  // Nehezék: fül és test. Zölden dereng, mert ez jó.
  const sulyG = mergeGeometries([new CylinderGeometry(0.42, 0.62, 0.86, 28).toNonIndexed(), new TorusGeometry(0.24, 0.085, 8, 24).translate(0, 0.62, 0).toNonIndexed()])!;
  const sulyok = Array.from({ length: 4 }, () => { const g = new Group(), m = new Mesh(sulyG, new MeshStandardMaterial({ color: '#36c777', roughness: 0.28, metalness: 0.35, emissive: '#0f7a3f', emissiveIntensity: 0.5 })); glow(g, '#5dffa0', 3); m.castShadow = true; g.add(m); g.visible = false; root.add(g); return { g, m }; });
  // Csavar: hatlapú fej és menet.
  const csavarG = mergeGeometries([new CylinderGeometry(0.4, 0.4, 0.26, 6).translate(0, 0.42, 0), new CylinderGeometry(0.17, 0.17, 0.85, 14), ...[0, 1, 2, 3].map((k) => new TorusGeometry(0.18, 0.045, 6, 16).rotateX(Math.PI / 2).translate(0, 0.12 - k * 0.15, 0))].map((g) => g.toNonIndexed()))!;
  const csavarok = Array.from({ length: 10 }, () => { const m = new Mesh(csavarG, steel); m.castShadow = true; m.visible = false; root.add(m); return m; });

  // A daráló: két egymás felé forgó, tüskés henger egy csíkos gerendán.
  const daralo = new Group(), tuske = new ConeGeometry(0.24, 0.62, 8), dark = new MeshStandardMaterial({ color: '#33505c', roughness: 0.35, metalness: 0.45 });
  const hengerek = [-0.75, 1.35].map((z, k) => {
    const g = new Group(), test = new Mesh(new CylinderGeometry(0.62, 0.62, 2 * FAL + 0.4, 28).rotateZ(Math.PI / 2), dark), fog = new InstancedMesh(tuske, steel, 26 * 5);
    let n = 0;
    for (let i = 0; i < 26; i++) for (let j = 0; j < 5; j++) { const a = j / 5 * Math.PI * 2 + i * 0.7; q.setFromAxisAngle(v.set(1, 0, 0), a); fog.setMatrixAt(n++, m4.compose(v.set(-FAL + 0.4 + i * 0.77, Math.cos(a) * 0.85, Math.sin(a) * 0.85), q, s3.set(1, 1, 1))); }
    fog.castShadow = test.castShadow = true; fog.frustumCulled = false;
    g.add(test, fog); g.position.set(0, 0.75, z); daralo.add(g);
    return { g, dir: k ? 1 : -1 };
  });
  const gerenda = new Mesh(new RoundedBoxGeometry(2 * FAL + 0.6, 1.3, 4.6, 3, 0.2), new MeshStandardMaterial({ color: '#f3f7f8', roughness: 0.35 })), szalagM = csik.clone(); szalagM.repeat.set(26, 1);
  gerenda.position.set(0, 2.15, 0.2);
  const szalag = new Mesh(new PlaneGeometry(2 * FAL + 0.2, 0.62), new MeshStandardMaterial({ map: szalagM, roughness: 0.4 })); szalag.position.set(0, 2.15, 2.52);
  daralo.add(gerenda, szalag);
  const lampak = [-1, 1].map((k) => { const m = new Mesh(new SphereGeometry(0.4, 20, 14), new MeshStandardMaterial({ color: '#ff5a48', emissive: '#ff2a1a', emissiveIntensity: 1, roughness: 0.2 })); m.position.set(k * (FAL - 1.2), 1.5, 2.6); const h = glow(m, '#ff4a35', 4); daralo.add(m); return { m, h }; });
  root.add(daralo);

  // A kiesettek buborékban lebegnek a daráló előtt.
  const buborek = COLORS.map((c) => { const m = new Mesh(new SphereGeometry(1.12, 32, 22), bubble(c)); m.renderOrder = 6; m.visible = false; root.add(m); return m; });
  const veszely = COLORS.map(() => { const h = glow(root, '#ff3b2a', 4.4); h.renderOrder = -1; h.visible = false; return h; });
  const hold = COLORS.map(() => ({ x: 0, z: 0, szedul: 0, orul: 0 }));
  let fut = 0, dY = DARALO, regi = -1;
  const hide = (o: Object3D[], from: number) => { for (let i = from; i < o.length; i++) o[i].visible = false; };

  return {
    root, shot, premium: true, shadows: true, background: '#12222c',
    reset() { fut = 0; dY = DARALO; regi = -1; for (const h of hold) h.szedul = h.orul = h.z = 0; },
    handle(e, { poses, particles }) {
      const p = poses[e.slot];
      if (!p) return;
      if (e.type === 'hit') { hold[e.slot].szedul = 0.55; particles.burst(p.x, p.y + 0.9, 0.6, 10, '#ffffff', 6); particles.burst(p.x, p.y + 0.9, 0.6, 6, COLORS[e.slot], 5); }
      if (e.type === 'safe') { hold[e.slot].orul = 0.9; particles.burst(p.x, p.y + 0.9, 0.6, 12, '#69f0a0', 5); }
      if (e.type === 'out') for (const c of [COLORS[e.slot], '#ffd21f', '#ffffff', COLORS[(e.slot + 2) % 6]]) particles.burst(p.x, dY - 0.2, 1.2, 12, c, 8);
    },
    update(s, { poses, figures, time, dt, particles }) {
      if (s.menet !== regi) { regi = s.menet; dY = DARALO; }
      const ahead = s.v * dt;
      fut += ahead;
      back.offset.y = -(fut / MAG) % 1; wall.offset.y = -(fut / MAG) % 1;
      // Az akadályok: a sáv vége csíkos gallér, így messziről látszik, hol a rés.
      let nc = 0, nc2 = 0, np = 0, np2 = 0;
      const put = (o: InstancedMesh, n: number, x: number, y: number, z: number, w = 1) => o.setMatrixAt(n, m4.makeScale(w, 1, 1).setPosition(x, y, z));
      for (const sor of s.sorok) for (const [x, w] of sor.tomb) {
        if (nc >= DB || np >= DB) break;
        const ends = [-1, 1].filter((k) => Math.abs(x + k * w) < FAL - 0.6);
        if (sor.fajta === 'cso') { put(cso, nc++, x, sor.y, 0, 2 * w); for (const k of ends) { put(gallér, nc2, x + k * (w - 0.31), sor.y, 0); put(perem, nc2++, x + k * (w - 0.66), sor.y, 0); } }
        else { put(polc, np, x, sor.y, 0, 2 * w); put(el, np++, x, sor.y, 1.04, 2 * w - 0.3); for (const k of ends) put(sarok, np2++, x + k * (w - 0.17), sor.y, 0); }
      }
      cso.count = nc; gallér.count = perem.count = nc2; polc.count = el.count = np; sarok.count = np2;
      for (const o of [cso, gallér, perem, polc, el, sarok]) o.instanceMatrix.needsUpdate = true;

      const nyul = 0.4 + s.v * 0.11;
      csikok.forEach((c, i) => { c.y += s.v * (c.z > 0 ? 1.7 : 1.25) * dt; if (c.y > 11) { c.y = ALUL - 1; c.x = (Math.random() * 2 - 1) * FAL; } vonal.setMatrixAt(i, m4.makeScale(1, c.h * nyul, 1).setPosition(c.x, c.y, c.z)); });
      vonal.instanceMatrix.needsUpdate = true;

      let nf = 0; szel.count = 0;
      for (const f of s.szelek.slice(0, 3)) {
        const o = fans[nf]; o.g.visible = true; o.g.position.set(-f.dir * (FAL - 0.15), f.y, 0); o.r.rotation.x += dt * 26 * f.dir;
        for (let i = 0; i < 18; i++) { const t = (time * 1.5 + i * 0.137 + nf) % 1, x = -f.dir * FAL + f.dir * t * 2 * FAL; szel.setMatrixAt(szel.count++, m4.makeScale(0.5 + 1.4 * Math.sin(t * Math.PI), 1, 1).setPosition(x, f.y + ((i * 0.618) % 1 - 0.5) * 3.6, 0.7)); }
        nf++;
      }
      hide(fans.map((f) => f.g), nf); szel.instanceMatrix.needsUpdate = true;
      s.sulyok.slice(0, 4).forEach((o, i) => { const { g, m } = sulyok[i]; g.visible = true; g.position.set(o.x, o.y, 0); m.rotation.set(0.15, time * 2, 0.2 * Math.sin(time * 4)); g.scale.setScalar(1.05 + 0.08 * Math.sin(time * 7)); });
      hide(sulyok.map((o) => o.g), s.sulyok.length);
      s.csavarok.slice(0, 10).forEach((o, i) => { const m = csavarok[i]; m.visible = true; m.position.set(o.x, o.y, 0.3); m.rotation.set(time * 6, 0, time * 9 + o.id); });
      hide(csavarok, s.csavarok.length);

      dY += (s.daralo - dY) * (1 - Math.exp(-8 * dt));
      daralo.position.y = dY;
      const baj = s.phase === 'megy' && s.szint.some((n, i) => n === 2 && poses[i].shown), jon = s.daralo < DARALO - 0.05;
      for (const h of hengerek) h.g.rotation.x += dt * h.dir * (baj || jon ? 9 : 4.5);
      const villog = baj || jon ? 0.5 + 0.5 * Math.sin(time * 14) : 0.15;
      for (const l of lampak) { (l.m.material as MeshStandardMaterial).emissiveIntensity = 0.3 + 2.4 * villog; l.h.material.opacity = 0.15 + 0.8 * villog; }
      if (jon && Math.random() < dt * 20) particles.burst((Math.random() * 2 - 1) * FAL, dY + 0.3, 1, 2, '#ffe479', 4);

      poses.forEach((p, i) => {
        const h = hold[i], f = figures[i], ki = s.szint[i] === 3, ny = s.phase === 'vege' && !ki;
        h.szedul -= dt; h.orul -= dt;
        buborek[i].visible = p.shown && ki; veszely[i].visible = p.shown && s.szint[i] === 2 && s.phase === 'megy';
        p.ring = false; p.floor = null;
        if (!p.shown) return;
        // A magasság a kijelzőn is simán követi a szintet.
        // Akik épp átbújnak egymáson, azok közül az egyik elöl, a másik hátul megy el.
        const masik = ki ? -1 : poses.findIndex((o, j) => j !== i && o.shown && s.szint[j] === s.szint[i] && Math.abs(o.x - p.x) < 1.3);
        h.z += ((s.vedett[i] ? 1.1 : masik < 0 ? 0 : i < masik ? 0.6 : -0.6) - h.z) * (1 - Math.exp(-14 * dt));
        p.node.position.z = ki ? 2.6 : h.z;
        h.x += (Math.max(-0.5, Math.min(0.5, -f.vx * 0.045)) - h.x) * (1 - Math.exp(-12 * dt));
        p.node.rotation.z = ki || ny ? 0 : h.x + 0.05 * Math.sin(time * 9 + i * 2);
        const cel: Clip = ny ? 'Win' : ki ? (s.toltes[i] > 1.6 ? 'Laugh' : 'Idle') : s.phase === 'indul' ? 'Wave' : h.szedul > 0 ? 'Hit' : h.orul > 0 ? 'Win' : s.szint[i] === 2 ? 'Fear' : 'Fall';
        p.clip = cel;
        // Sérülés után villog.
        if (s.vedett[i] && !ki && s.phase === 'megy' && h.orul <= 0) p.node.visible = Math.sin(time * 34) > -0.35;
        p.node.scale.multiplyScalar(ki ? 0.62 : 0.86);
        if (ki) { p.node.position.y += 0.25; buborek[i].position.set(p.x, p.node.position.y + 0.62, 2.6); buborek[i].scale.setScalar(1 + 0.03 * Math.sin(time * 5 + i)); }
        veszely[i].position.set(p.x, p.y + 0.9, -0.8); veszely[i].material.opacity = 0.35 + 0.35 * Math.sin(time * 12);
      });
    },
  };
}
