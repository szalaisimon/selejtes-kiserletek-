import {
  CanvasTexture, CapsuleGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, ConeGeometry, type Object3D,
} from 'three';
import { FINALS } from '../../../shared/dontok.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, enamel, gauge, ink, oval, put, rim, white } from '../../asztal.ts';
import { derenges, Kedv, Rugo, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { bard as bardKellek, bevonat, bomba as bombaKellek, fekvo, jel, lapul, nyil, oszlop, parosit, reng, SZIN } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { agy, fej as fejKellek, korterem, type Utes } from './agy.ts';
import { orias, resz } from './kez3d.ts';
import { BARD, bardHely, bardZ, BOMBA_R, FEL_X, FEL_Z, HUPPAN_R, IDO, JELZES, kozepe, MAROK_R, NEZO, ROBBAN, szelek, TAPS_Z, TENYER, TU_R, ZSINOR, type KezState } from './state.ts';

const CUKOR = '#ea7d92', TINTA = '#2a3440';
/** A takaróra fektetett jelek ennyivel kerülnek a felülete elé, hogy ne villogjanak. */
const ELORE = -900;
const KAMERA = { y: 0.42, z: -0.45 };

/** A tenyér sziluettje: ugyanaz a forma, mint a kézé, az ellipszise tölti ki a lapot. `teli`: tömör, különben csak a körvonala. */
function tenyerkep(teli: boolean): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 320; c.height = 400;
  const K = 72, px = (x: number) => 160 + x * K, pz = (z: number) => 200 + z * K;
  const rajz = (n: number) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.roundRect(px(-1.37) - n, pz(-2.35) - n, 2.74 * K + 2 * n, 2.75 * K + 2 * n, 40); g.fill();
    for (const [x0, x1, l, r] of [[1, 1.24, 2.35, 0.4], [0.33, 0.38, 2.45, 0.42], [-0.34, -0.42, 2.32, 0.4], [-1.01, -1.27, 1.85, 0.35], [1.2, 2.0, 0.05, 0.42]] as const) {
      g.lineWidth = r * 2 * K + 2 * n; g.beginPath(); g.moveTo(px(x0), pz(l < 0.1 ? -1.2 : 0.2)); g.lineTo(px(x1), pz(l - r)); g.stroke();
    }
  };
  g.fillStyle = g.strokeStyle = '#ffffff';
  rajz(0);
  if (!teli) { g.globalCompositeOperation = 'destination-out'; rajz(-9); }
  return new CanvasTexture(c);
}
/** Lekerekített téglalap, a bal széle az origóban. */
function sav(w: number, h: number): ShapeGeometry {
  const s = new Shape(), r = h / 2;
  s.moveTo(r, -r); s.lineTo(w - r, -r); s.absarc(w - r, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(r, r); s.absarc(r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  return new ShapeGeometry(s, 10);
}
function sziv(m: number): ShapeGeometry {
  const s = new Shape();
  s.moveTo(0, -0.95 * m); s.bezierCurveTo(-1.5 * m, 0.05 * m, -0.95 * m, 1.05 * m, 0, 0.38 * m); s.bezierCurveTo(0.95 * m, 1.05 * m, 1.5 * m, 0.05 * m, 0, -0.95 * m);
  return new ShapeGeometry(s, 10);
}
const elol = (color: string, rend: number, opacity = 1) => { const m = jel(color, opacity); m.depthTest = false; return { m, rend }; };

/** A Páciens keze: kórterem, benne egy hatalmas ágy, a Páciens a takarója alatt, és a keze, ami a cukorkáját keresi. */
export function kez(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KAMERA.y, z: KAMERA.z, width: 24.2, height: 13.6, pitch: 38, fov: 24 };
  const terem = korterem(root), agyam = agy(root), arc = fejKellek(root), kezek = [orias(root, -1), orias(root, 1)];

  // ------------------------------------------------- a kéz jelei a takarón
  const teli = tenyerkep(true), korvonal = tenyerkep(false), lapG = () => new PlaneGeometry(320 / 72, 400 / 72, 12, 14).rotateX(-Math.PI / 2);
  const arny = (map: CanvasTexture | null, color: string) => { const m = jel(color, 0); m.map = map; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = ELORE; return m; };
  const jelek = kezek.map((_, n) => {
    const node = put(root, new Group()), belul = new Mesh(lapG(), arny(teli, TINTA)), kor = new Mesh(lapG(), arny(korvonal, TINTA)), gy = fekvo(new RingGeometry(MAROK_R - 0.2, MAROK_R, 48), arny(null, TINTA)), gyt = fekvo(new RingGeometry(0.01, MAROK_R - 0.2, 40, 4), arny(null, TINTA));
    belul.renderOrder = 2; kor.renderOrder = 3;
    // A canvas teteje a kéz tövét mutatja.
    node.add(belul, kor, gy, gyt);
    node.scale.x = n ? -1 : 1;
    return { node, belul, kor, gy, gyt };
  });
  // Célkereszt: ide hajítja azt, akit fölkapott.
  const celGy = fekvo(new RingGeometry(HUPPAN_R - 0.28, HUPPAN_R, 48), arny(null, '#ffffff')), celT = fekvo(new RingGeometry(0.01, HUPPAN_R - 0.28, 40, 4), arny(null, '#ffffff')), celK = fekvo(new RingGeometry(HUPPAN_R, HUPPAN_R + 0.1, 48), arny(null, TINTA));
  root.add(celGy, celT, celK);
  const nyilM = arny(null, TINTA), nyilak = Array.from({ length: 8 }, () => { const o = nyil(nyilM); root.add(o); return o; });
  const savM = arny(null, TINTA), savJ = fekvo(new PlaneGeometry(1, TAPS_Z * 2, 26, 8), savM); root.add(savJ);
  const csillag = new Zapor(90, 'szilank', 0.5), toll = new Zapor(70, 'szilank', 1.1), csepp = new Zapor(70, 'csepp', 0.5);
  root.add(csillag.mesh, toll.mesh, csepp.mesh);

  // ------------------------------------------------------------ a cukorka
  const cukrok = [0, 1].map(() => {
    const node = put(root, new Group()), test = put(node, new Group());
    const g = resz().rak(new SphereGeometry(0.56, 24, 18).scale(1.12, 1, 1), CUKOR, 0, 0, 0);
    for (let i = 0; i < 3; i++) g.rak(new TorusGeometry(0.555 - 0.05 * Math.abs(i - 1), 0.075, 8, 30).rotateY(Math.PI / 2), '#fff4ee', (i - 1) * 0.36, 0, 0);
    for (const o of [-1, 1]) g.rak(new ConeGeometry(0.5, 0.62, 8, 1, true).rotateZ(o * Math.PI / 2).scale(1, 1, 0.55), '#f7b9c4', o * 0.86, 0, 0).rak(new SphereGeometry(0.16, 10, 8), CUKOR, o * 0.62, 0, 0);
    const m = g.kesz(test), a = (m.material as MeshStandardMaterial).clone(); a.side = DoubleSide; m.material = a;
    const feny = derenges('#ffd98a', 3.4); feny.renderOrder = 4; feny.rotation.x = -shot.pitch * Math.PI / 180; root.add(feny);
    const gyuru = fekvo(new RingGeometry(0.85, 1.08, 40), arny(null, '#ffffff')); root.add(gyuru);
    return { node, test, feny, gyuru, id: -1, x: 0, y: 0, z: 0, volt: -9, ugr: new Rugo(1, 4, 0.3), nyom: Array.from({ length: 6 }, () => { const o = oval(root, '#f7b9c4', 0, -20, 0, 0.2); o.castShadow = false; return o; }) };
  });
  // A csík: vastag keret a cukorkás fölött, a végén szív. Messziről ez mondja meg, kinél van, és mennyi kell még.
  const HOSSZ = 2.9, VAST = 0.58, csikok = COLORS.map((color) => {
    const node = put(root, new Group()); node.rotation.x = -shot.pitch * Math.PI / 180;
    const lap = (g: ShapeGeometry | PlaneGeometry, c: string, rend: number, x = 0, z = 0) => { const { m } = elol(c, rend), o = put(node, new Mesh(g, m), x, 0, z); o.renderOrder = rend; return o; };
    lap(sav(HOSSZ + 0.36, VAST + 0.36), ink, 40, -HOSSZ / 2 - 0.18); lap(sav(HOSSZ + 0.2, VAST + 0.2), white, 41, -HOSSZ / 2 - 0.1); lap(sav(HOSSZ, VAST), '#c9d6dc', 42, -HOSSZ / 2);
    const tolt = lap(new PlaneGeometry(1, VAST * 0.98).translate(0.5, 0, 0), color, 43, -HOSSZ / 2 + VAST / 2 * 0.9), eleje = lap(new CircleGeometry(VAST * 0.49, 20) as unknown as ShapeGeometry, color, 43, -HOSSZ / 2 + VAST / 2), vege = lap(new CircleGeometry(VAST * 0.49, 20) as unknown as ShapeGeometry, color, 43);
    const jv = put(node, new Group(), HOSSZ / 2 + 0.12, 0, 0);
    const korong = (r: number, c: string, rend: number) => { const { m } = elol(c, rend), o = put(jv, new Mesh(new CircleGeometry(r, 28), m)); o.renderOrder = rend; return o; };
    korong(0.62, ink, 44); korong(0.55, white, 45);
    const szv = put(jv, new Mesh(sziv(0.34), elol(SZIN.sziv, 46).m), 0, 0.02, 0); szv.renderOrder = 46;
    // Hajrában szív helyett rengés: egymásba érő gyűrűk.
    const hul = put(jv, new Group()); for (const r of [0.14, 0.28, 0.42]) { const o = put(hul, new Mesh(new RingGeometry(r - 0.07, r, 26), elol(TINTA, 46).m)); o.renderOrder = 46; }
    node.visible = false;
    return { node, tolt, eleje, vege, jv, szv, hul };
  });

  // ---------------------------------------------------------- a csapdák
  const bombak = Array.from({ length: 5 }, () => ({ ...bombaKellek(root, BOMBA_R, ROBBAN), volt: false, x: 0, y: 0, z: 0 }));
  for (const b of bombak) for (const m of [b.gyuru.material, b.telik.material]) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = ELORE; }
  const bardok = [0, 1].map(() => bardKellek(root, BARD.hossz, 1.9));
  const rud = put(root, new Group()); { const c = oszlop(rud, SZIN.fem2, 0, 0, 0, 0.17, 30); c.rotation.z = Math.PI / 2; for (const o of [-1, 1]) oval(rud, '#efb9aa', o * 8.3, 0, 0, 0.36); }
  const bardJel = fekvo(new PlaneGeometry(1, 0.34, 40, 1), arny(null, TINTA)); root.add(bardJel);
  const bardArny = [0, 1].map(() => { const o = fekvo(new CircleGeometry(1, 28), arny(null, TINTA)); root.add(o); return o; });
  // Óriás injekciós tű: üveghenger, benne rózsaszín löttyel, alul a hegye.
  const lotty = zsele('#e79ab4', { atlatszo: 0.95 }), uvegM = new MeshBasicMaterial({ color: '#dff0f7', transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const tuk = Array.from({ length: 5 }, () => {
    const node = put(root, new Group());
    const tu = oszlop(node, SZIN.sotet, 0, 0.75, 0, 0.075, 1.5); tu.castShadow = true; put(node, new Mesh(new ConeGeometry(0.075, 0.3, 10), enamel(SZIN.sotet)), 0, -0.02, 0).rotation.x = Math.PI;
    oszlop(node, white, 0, 1.6, 0, 0.42, 0.34); oszlop(node, '#abcbe2', 0, 1.86, 0, 0.78, 0.26);
    const le = put(node, new Mesh(new CylinderGeometry(0.62, 0.62, 1, 24), lotty), 0, 2.5, 0), hj = put(node, new Mesh(new CylinderGeometry(0.76, 0.76, 2.4, 28, 1, true), uvegM), 0, 3.2, 0); hj.renderOrder = 6;
    for (let i = 0; i < 4; i++) box(node, TINTA, 0, 2.4 + i * 0.5, 0.76, i % 2 ? 0.3 : 0.5, 0.07, 0.04, 0.01).castShadow = false;
    oszlop(node, white, 0, 4.44, 0, 0.98, 0.2);
    const dug = put(node, new Group()); oszlop(dug, SZIN.sotet, 0, 0, 0, 0.66, 0.22); oszlop(dug, white, 0, 1.1, 0, 0.16, 2.1); oszlop(dug, white, 0, 2.2, 0, 0.7, 0.22);
    const g1 = fekvo(new RingGeometry(TU_R - 0.14, TU_R, 40), arny(null, SZIN.veszely)), g2 = fekvo(new RingGeometry(0.01, TU_R - 0.14, 36, 3), arny(null, SZIN.veszely)), kereszt = put(root, new Group());
    for (let i = 0; i < 4; i++) { const v = fekvo(new PlaneGeometry(0.16, 0.7), g1.material); v.rotation.y = i * Math.PI / 2; v.position.set(Math.sin(i * Math.PI / 2) * TU_R, 0, Math.cos(i * Math.PI / 2) * TU_R); kereszt.add(v); }
    root.add(g1, g2);
    return { id: -1, node, le, dug, g1, g2, kereszt };
  });
  // Bilincs: két karika és tizenkét láncszem.
  const lanc = put(root, new Group()), karika = [0, 1].map(() => { const g = put(lanc, new Group()); const a = rim(g, SZIN.fem2, 0, 0, 0, 0.74, 0.14); a.castShadow = true; box(g, TINTA, 0, 0.74, 0, 0.4, 0.34, 0.34, 0.08); return g; });
  const szemG = new TorusGeometry(0.2, 0.065, 8, 16), szemek = Array.from({ length: 13 }, () => { const m = put(lanc, new Mesh(szemG, enamel('#8197a6'))); m.castShadow = true; return m; });
  const lancJel = fekvo(new PlaneGeometry(1, 0.2, 24, 1), arny(null, TINTA)); root.add(lancJel);
  const parnaG = new CapsuleGeometry(0.34, 0.5, 6, 14).rotateZ(Math.PI / 2).scale(1, 0.72, 1.15), parnak = Array.from({ length: 7 }, () => { const node = put(root, new Group()), m = put(node, new Mesh(parnaG, enamel('#fbf8fb'))); m.castShadow = true; const s = COLORS.map((c) => { const r = rim(node, c, 0, 0, 0, 0.29, 0.07); r.rotation.y = Math.PI / 2; r.scale.set(1.2, 0.85, 1); return r; }); return { id: -1, node, s }; });
  const rengM = arny(null, '#ffffff'), rengGy = fekvo(new RingGeometry(0.72, 1, 72), rengM), rengB = arny(null, '#ffffff'), rengK = fekvo(new RingGeometry(0.9, 1, 72), rengB); root.add(rengGy, rengK);

  // ------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch), gyuruk = COLORS.map((color) => { const m = fekvo(new RingGeometry(0.72, 0.92, 36), arny(null, color)); m.material.opacity = 1; root.add(m); return m; });
  for (const c of cimkek) { const m = c.mesh.material as MeshBasicMaterial; m.depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.78); }
  const korom = bevonat(root, '#17131f', shot.pitch), kedv = new Kedv(COLORS.length);
  // A lábtámlán lévő kiírás és alatta a kórlap.
  const felirat = gauge(root, 0, -1.2, FEL_Z + 1.34, 12.4, 1.2, 16);

  let szakasz = 0, remeg = 0, celX = 0, celZ = 0, pan = 0, tavol = 0, elozo: KezState | null = null, kezMod = ['', ''], konf = 0;
  const utes: Utes[] = Array.from({ length: 4 }, () => ({ x: 0, z: 0, t: 9, ero: 0 })); let kovU = 0;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches, holVolt = COLORS.map(() => 0), forgas = COLORS.map(() => 0);
  const ut = (x: number, z: number, ero: number) => { const u = utes[kovU = (kovU + 1) % utes.length]; u.x = x; u.z = z; u.t = 0; u.ero = ero; };
  const talaj = (x: number, z: number, time: number) => agyam.magas(x, z, time, utes, elozo);
  const fektet = (o: Object3D, x: number, z: number, time: number, fel = 0.06) => o.position.set(x, talaj(x, z, time) + fel, z);
  // Ami a takaróra van festve, az a ráncait is követi, a leszakadt oldalon pedig lehajlik.
  const foltok = [...jelek.flatMap((j) => [j.belul, j.kor, j.gy, j.gyt]), celGy, celT, celK, ...nyilak, savJ, bardJel, ...bardArny, ...tuk.flatMap((o) => [o.g1, o.g2]), lancJel, ...gyuruk, ...cukrok.map((c) => c.gyuru), ...bombak.flatMap((b) => [b.gyuru, b.telik])]
    .map((m, n) => { const g = m.geometry.getAttribute('position'); m.frustumCulled = false; return { m, g, alap: Float32Array.from(g.array), fel: 0.05 + (n % 5) * 0.006 }; });
  const simit = (bal: number, jobb: number, ol: number, time: number) => {
    for (const { m, g, alap, fel } of foltok) {
      const p = m.parent!;
      if (!m.visible || !p.visible) continue;
      const px = p === root ? 0 : p.position.x, pz = p === root ? 0 : p.position.z, tukor = p.scale.x < 0 ? -1 : 1, c = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y);
      if (p !== root) p.position.y = 0;
      m.position.y = 0;
      for (let i = 0; i < g.count; i++) {
        const lx = alap[i * 3] * m.scale.x, lz = alap[i * 3 + 2] * m.scale.z, x = px + tukor * (m.position.x + lx * c + lz * sn), z = pz + m.position.z - lx * sn + lz * c;
        const kint = ol > 0 ? x - jobb : ol < 0 ? bal - x : 0;
        g.setY(i, (kint > 0.1 ? -0.3 - kint : talaj(x, Math.max(-FEL_Z, Math.min(FEL_Z, z)), time) + fel) / (m.scale.y || 1));
      }
      g.needsUpdate = true;
    }
  };

  function reset() {
    szakasz = 0; remeg = 0; elozo = null; kezMod = ['', '']; pan = 0;
    for (const u of utes) u.ero = 0;
    for (const o of [...bombak, ...tuk, ...parnak, ...cukrok]) o.id = -1;
    for (const b of bombak) b.volt = false;
    for (const h of kezek) h.reset();
    agyam.reset(); kedv.reset(); csillag.clear(); toll.clear(); csepp.clear();
  }

  return {
    root, shot, background: '#efe3d3', shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (!p) return;
      if (e.type === 'fell') { csepp.burst(p.x, -3.6, 0, 26, '#e9dc9a', 7, 0.24, -4.2, 1.6); csepp.burst(p.x, -3.6, 0, 12, '#ffffff', 5, 0.17, -4.2, 1.9); } else if (e.type === 'hit' && e.by !== undefined) toll.burst(p.x, p.y + 1.2, p.z, 9, '#ffffff', 4.4, 0.24, 0, 1.1);
      else if (e.type === 'hit') particles.burst(p.x, p.y + 0.8, p.z, 14, COLORS[e.slot], 6);
      else if (e.type === 'grab' && e.by !== undefined) { csillag.burst(p.x, p.y + 1.6, p.z, 9, '#ffd98a', 6, 0.2, 0, 1); particles.burst(p.x, p.y + 1.6, p.z, 8, '#ffffff', 6); } else if (e.type === 'grab') particles.burst(p.x, p.y + 1.5, p.z, 6, '#f7b9c4', 4);
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, p.y + 1.8, p.z, 18, SZIN.sziv, 7); particles.burst(p.x, p.y + 1.8, p.z, 10, '#ffffff', 7); }
    },
    update(s, { poses, figures, time, dt, particles, blasts }) {
      const t = s.kez;
      if (!t) return;
      const elso = szakasz === 0, k = t.szakasz, kozep = kozepe(k, t.ol), [bal, jobb] = szelek(k, t.ol), vege = s.phase === 'vege';
      elozo = t;
      csillag.update(dt); toll.update(dt); csepp.update(dt);
      for (const u of utes) u.t += dt;
      if (k !== szakasz) {
        if (!elso) {
          remeg = 0.5;
          if (k === 2) ut(0, -3.5, 1.5);
          if (k === 3) { ut(t.ol * 5, 0, 1.1); for (const z of [-3, 0, 3]) { toll.burst(t.ol * 2.2, 0.4, z, 7, '#ffffff', 6, 0.26, 0, 1.2); particles.burst(t.ol * 2.2, 0.2, z, 6, '#ffffff', 6); } }
        }
        szakasz = k;
      }
      agyam.mutat(t, time, dt, utes);

      // ---------------------------------------------------------- a kezek
      let gond = 0, faj = 0, izgat = 0;
      kezek.forEach((o, n) => {
        const h = t.kezek[n], j = jelek[n], volt = kezMod[n], m = h?.m ?? '';
        o.mutat(h, time, dt);
        if (h && m !== volt) {
          if (m === 'lent') { ut(h.x, h.z, 1.35); remeg = Math.max(remeg, 0.42); for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2; particles.burst(h.x + Math.sin(w) * TENYER.x * 1.1, 0.2, h.z + Math.cos(w) * TENYER.z * 1.05, 3, '#ffffff', 5); } }
          if (m === 'taps') remeg = Math.max(remeg, 0.12);
          if (volt === 'fog') { ut(h.x, h.z, 0.5); remeg = Math.max(remeg, 0.16); }
          if (volt === 'taps' && !n) { remeg = Math.max(remeg, 0.3); }
          kezMod[n] = m;
        }
        if (m === 'taps' && !n && h.k >= IDO.taps && h.k - dt < IDO.taps) { remeg = 0.35; csillag.burst(h.tx, 2.2, h.tz, 16, '#ffd98a', 9, 0.24, 0, 0.8); particles.burst(h.tx, 2.2, h.tz, 14, '#ffffff', 9); }
        if (m === 'sopor' && Math.random() < dt * 40) toll.burst(h.x + h.a * 1.6, 0.3, h.z - 3 + Math.random() * 5, 1, '#ffffff', 4, 0.16, 0, 0.8);
        if (m === 'faj') { faj = 1; if (Math.random() < dt * 24) particles.burst(o.node.position.x, o.node.position.y + 0.6, o.node.position.z + 1.6, 1, '#6b6470', 1.6); }

        // Az árnyéka a takarón: lesben halvány, ütésnél tenyér alakú és kitelik, markolásnál kör.
        const fog = m === 'nyul' || m === 'fog', ut2 = m === 'emel' || m === 'csap' || m === 'csel', les = m === 'les';
        j.node.visible = !!h && (fog || ut2 || les || m === 'csip');
        if (!h || !j.node.visible) return;
        fektet(j.node, h.tx, h.tz, time, 0.1);
        const kesz = m === 'emel' ? clamp01(h.k / IDO.emel) * 0.72 : m === 'csap' ? 0.72 + 0.28 * clamp01(h.k / IDO.zar) : m === 'csel' ? clamp01(h.k / IDO.emel) * 0.72 * (1 - smooth((h.k - IDO.emel * 0.9) / 0.2)) : 0;
        const villog = m === 'csap' ? 0.12 * Math.sin(time * 46) : 0;
        j.kor.visible = ut2 || les; j.belul.visible = ut2 || les; j.gy.visible = j.gyt.visible = fog || m === 'csip';
        j.kor.material.opacity = les ? 0.3 : ut2 ? 0.95 * (m === 'csel' ? 1 - smooth((h.k - IDO.emel * 0.9) / 0.3) : 1) : 0;
        j.belul.material.opacity = les ? 0.1 : 0.18 + 0.42 * kesz + villog;
        const ny = ut2 ? 0.35 + 0.65 * kesz : 1; j.belul.scale.setScalar(ny);
        j.kor.scale.setScalar(m === 'emel' || m === 'csel' ? 1 + 0.35 * (1 - smooth(h.k / 0.4)) : 1);
        const fk = m === 'nyul' ? clamp01(h.k / IDO.nyul) * 0.7 : m === 'fog' ? 0.7 + 0.3 * clamp01(h.k / IDO.fog) : 0.2;
        j.gy.material.opacity = 0.9; j.gyt.material.opacity = 0.14 + 0.4 * fk + (m === 'fog' ? villog : 0); j.gyt.scale.setScalar(0.2 + 0.8 * fk); j.gy.scale.setScalar(m === 'nyul' ? 1.5 - 0.5 * smooth(h.k / 0.7) + 0.05 * Math.sin(time * 12) : 1);
        gond = Math.max(gond, kesz, fog ? fk : 0); if (ut2 || fog) izgat = 1;
      });
      const tart = t.kezek.find((h) => h.m === 'tart' || h.m === 'hajit'), repul = t.baj.findIndex((b, i) => b === 'marok' && figures[i]?.air && t.ota[i] < IDO.tart + IDO.hajit + IDO.repul + 0.2), aldozat = tart && tart.a >= 0 ? tart.a : repul;
      celGy.visible = celT.visible = celK.visible = !vege && aldozat >= 0;
      // Elengedés után is ott marad, amíg földet nem ér: ez elől kell elfutni.
      if (tart && tart.a >= 0) { celX = tart.tx; celZ = tart.tz; }
      if (celGy.visible) {
        const lukt = 1 + 0.06 * Math.sin(time * 15), szin = COLORS[aldozat];
        for (const o of [celGy, celT, celK]) { fektet(o, celX, celZ, time, 0.12); o.scale.setScalar(lukt); }
        celGy.material.color.set(szin); celT.material.color.set(szin); celGy.material.opacity = 1; celT.material.opacity = 0.38 + 0.14 * Math.sin(time * 15); celK.material.opacity = 0.9;
        izgat = 1;
      }
      // Söprés: nyilak futnak végig. Taps: a sáv, amit befog.
      const sopor = t.kezek.find((h) => h.m === 'soprok' || h.m === 'sopor'), taps = t.kezek[0]?.m === 'tapsk' || t.kezek[0]?.m === 'taps' ? t.kezek[0] : null;
      nyilM.opacity = sopor ? 0.75 * (sopor.m === 'soprok' ? smooth(sopor.k / 0.4) : 1 - smooth(sopor.k / 0.6)) : taps ? 0.75 * smooth(taps.k / 0.3) * (taps.m === 'taps' ? 0 : 1) : 0;
      nyilak.forEach((o, i) => {
        o.visible = nyilM.opacity > 0.02;
        if (!o.visible) return;
        if (sopor) { const u = (Math.floor(i / 2) + (time * 2.1) % 1) / 4, x = sopor.a > 0 ? bal + u * (jobb - bal) : jobb - u * (jobb - bal); fektet(o, x, i % 2 ? 2.2 : -2.2, time, 0.1); o.scale.set(sopor.a * 1.25, 1, 1.25); } else if (taps) { const b = i < 4 ? -1 : 1, u = (i % 4 + (time * 2.4) % 1) / 4, x = taps.tx + b * (5.2 - 4 * u); fektet(o, x, taps.tz, time, 0.1); o.visible = x > bal && x < jobb; o.scale.set(-b * 0.95, 1, 0.95); }
      });
      savJ.visible = !!taps && taps.m === 'tapsk';
      if (taps && savJ.visible) { const u = clamp01(taps.k / IDO.tapsk); fektet(savJ, kozep, taps.tz, time, 0.08); savJ.scale.set(jobb - bal, 1, 1); savM.opacity = 0.1 + 0.3 * u + (u > 0.66 ? 0.1 * Math.sin(time * 40) : 0); izgat = 1; }

      // -------------------------------------------------- a Páciens feje
      const nez = t.cukor[0], cx = nez?.x ?? 0, cz = nez?.z ?? 2;
      const gyoz = vege && s.win.length ? poses[s.win[0]] : null;
      arc.mutat(time, dt, gyoz?.x ?? cx, gyoz?.y ?? (nez?.y ?? 1), gyoz?.z ?? cz, t.kezek[0]?.m === 'alszik' ? 0.25 : 1, faj, izgat);
      terem.tal.visible = !!t.ol; if (t.ol) terem.tal.position.x = t.ol * 6.4;
      terem.mutat(time, vege ? 0 : gond);

      // ------------------------------------------------------ a cukorkák
      for (const c of csikok) c.node.visible = false;
      const talajok = poses.map((p, i) => (s.lives[i] > 0 || t.baj[i] !== '' ? talaj(p.x, p.z, time) : 0));
      parosit(cukrok, t.cukor, (o, c) => { o.x = c.x; o.y = c.y; o.z = c.z; o.volt = -9; }).forEach((c, n) => {
        const o = cukrok[n];
        o.node.visible = o.feny.visible = !!c; o.gyuru.visible = !!c && c.h === -1;
        if (!c) { for (const q of o.nyom) q.position.y = -20; return; }
        const gazda = c.h >= 0 ? poses[c.h] : null;
        if (o.volt !== c.h) { o.ugr.ide(1.55); o.volt = c.h; }
        const m = o.ugr.fele(1, dt);
        const ty = gazda ? gazda.node.position.y + talajok[c.h] + 2.05 : c.y + (c.h === -1 && c.y < 3 ? talaj(c.x, c.z, time) : 0) + 0.55 + (c.y < 0.05 && c.h === -1 ? 0.22 + 0.16 * Math.sin(time * 5) : 0);
        const f = gazda ? 1 - Math.exp(-40 * dt) : 1;
        o.x += ((gazda?.x ?? c.x) - o.x) * f; o.y += (ty - o.y) * f; o.z += ((gazda?.z ?? c.z) + (gazda ? 0.1 : 0) - o.z) * f;
        const r = gazda ? gond * 0.09 : 0;
        o.node.position.set(o.x + r * Math.sin(time * 61), o.y + r * Math.sin(time * 53), o.z); o.node.scale.setScalar(m * (gazda ? 1.12 : 1.2));
        const repulo = c.h === -1 && c.y > 0.4;
        if (repulo) o.test.rotation.z -= dt * 17; else o.test.rotation.z += (0.25 * Math.sin(time * 2.6) - o.test.rotation.z % (Math.PI * 2)) * Math.min(1, dt * 12);
        o.test.rotation.y = repulo ? 0 : 0.5 * Math.sin(time * 1.7);
        o.feny.position.set(o.x, o.y, o.z - 0.7); o.feny.scale.setScalar(1 + 0.1 * Math.sin(time * 4)); o.feny.material.opacity = 0.85;
        if (o.gyuru.visible) { fektet(o.gyuru, c.x, c.z, time, 0.07); o.gyuru.material.color.set('#ffffff'); o.gyuru.material.opacity = 0.95; o.gyuru.scale.setScalar(1 + 0.18 * Math.sin(time * 7) + 0.12 * Math.min(6, c.y)); }
        // Repülés közben cukorhab-csík húzódik utána.
        for (let i = o.nyom.length - 1; i > 0; i--) { const q = o.nyom[i], e = o.nyom[i - 1]; q.position.lerp(e.position, 1 - Math.exp(-26 * dt)); q.scale.setScalar(repulo ? 0.27 - i * 0.035 : Math.max(0.001, q.scale.x - dt * 1.2)); }
        o.nyom[0].position.set(o.x, o.y, o.z); o.nyom[0].scale.setScalar(repulo ? 0.3 : 0.001);

        if (!gazda || vege) return;
        const b = csikok[c.h], u = clamp01(t.csik[c.h]), hajra = k === 4, lukt = u > 0.75 ? 0.5 + 0.5 * Math.sin(time * 18) : 0;
        b.node.visible = true;
        b.node.position.set(Math.max(bal - 1, Math.min(jobb + 1, o.x)), o.y + 1.2, o.z); b.node.scale.setScalar(0.92 * (0.8 + 0.2 * m) + 0.06 * lukt);
        const w = (HOSSZ - VAST) * u; b.tolt.scale.x = Math.max(0.001, w); b.tolt.position.x = b.eleje.position.x; b.vege.position.x = b.eleje.position.x + w; b.eleje.visible = u > 0.02; b.vege.visible = u > 0.02;
        b.szv.visible = !hajra; b.hul.visible = hajra; b.jv.scale.setScalar(1 + 0.22 * lukt + 0.1 * u);
      });

      // -------------------------------------------------------- csapdák
      parosit(bombak, t.bomba, (o) => { o.volt = true; o.test.rotation.set(0, 0, 0); }).forEach((b, n) => {
        const o = bombak[n];
        if (!b && o.volt) {
          o.volt = false;
          if (o.y > -2) { blasts.add(o.x, o.z, ROBBAN + 0.4); ut(o.x, o.z, 0.8); particles.burst(o.x, o.y + 0.5, o.z, 26, '#ffc46b', 13); particles.burst(o.x, o.y + 0.5, o.z, 16, '#3a3440', 9); toll.burst(o.x, o.y + 0.5, o.z, 10, '#ffffff', 8, 0.24, 0, 1); remeg = Math.max(remeg, 0.36); }
        }
        if (!b) { o.mutat(false); return; }
        const hull = b.k > ZSINOR, ty = b.x > bal && b.x < jobb ? talaj(b.x, b.z, time) : -9;
        o.test.rotation.z -= (b.x - o.x) / BOMBA_R * (hull ? 0 : 0.7); o.test.rotation.x += (b.z - o.z) / BOMBA_R * (hull ? 0 : 0.7);
        o.x = b.x; o.y = b.y; o.z = b.z;
        o.mutat(true, b.x, b.y + Math.max(0, ty), b.z, clamp01(b.k / ZSINOR), time, ty + 0.05, hull ? clamp01(1 - (b.k - ZSINOR) / JELZES.bomba) : 1);
      });
      parosit(tuk, t.tu).forEach((q, n) => {
        const o = tuk[n];
        o.node.visible = o.g1.visible = o.g2.visible = o.kereszt.visible = !!q;
        if (!q) return;
        const y = talaj(q.x, q.z, time), le = q.k > 0 ? 1 - smooth(1 - q.k / 0.14) : 0, zar = q.k < JELZES.tuZar, ki = q.k < -0.55 ? smooth((-q.k - 0.55) / 0.35) : 0, jon = smooth((JELZES.tu - q.k) / 0.35);
        // Zárás után megremeg, visszahúzódik egy kicsit, aztán lecsap.
        const hatra = zar && q.k > 0.14 ? 0.8 * smooth((JELZES.tuZar - q.k) / 0.24) : 0;
        o.node.position.set(q.x + (zar && q.k > 0 ? 0.05 * Math.sin(time * 70) : 0), y - 0.35 + (4.1 + hatra) * (q.k > 0.14 ? 1 : le) + 9 * (1 - jon) + 13 * ki, q.z);
        o.node.rotation.z = q.k > JELZES.tuZar ? 0.12 * Math.sin(time * 6) : q.k < 0 ? 0.14 * reng(-q.k, 34, 7) : 0;
        const nyom = q.k > 0 ? 0 : smooth(-q.k / 0.3); o.le.scale.y = Math.max(0.05, 1.7 * (1 - nyom)); o.le.position.y = 2 + o.le.scale.y / 2; o.dug.position.y = 2.1 + o.le.scale.y;
        const latszik = q.k > -0.05 ? 1 : 0; o.g1.material.opacity = 0.95 * latszik; o.g2.material.opacity = latszik * (0.16 + 0.42 * clamp01(1 - q.k / JELZES.tu) + (zar ? 0.12 * Math.sin(time * 44) : 0));
        fektet(o.g1, q.x, q.z, time, 0.08); fektet(o.g2, q.x, q.z, time, 0.07); fektet(o.kereszt, q.x, q.z, time, 0.09); o.kereszt.rotation.y = zar ? 0 : time * 2.2; o.g2.scale.setScalar(0.25 + 0.75 * clamp01(1 - q.k / JELZES.tu));
      });
      const b = t.bard, van = b !== null && !vege, bz = van ? bardZ(b) : 0, ereszt = van ? smooth((b + JELZES.bard) / 0.7) * (1 - smooth((b - BARD.ido + 0.5) / 0.5)) : 0, arany = k < 3 ? 1 : 0.72;
      rud.visible = bardJel.visible = van; if (van) { rud.position.set(kozep, BARD.y + 7 * (1 - ereszt), bz); fektet(bardJel, kozep, Math.min(FEL_Z - 0.2, bz), time, 0.07); bardJel.scale.set(jobb - bal, 1, 1); bardJel.material.opacity = (bz < FEL_Z + 0.4 ? 0.5 : 0.28 + 0.2 * Math.sin(time * 14)) * ereszt; }
      bardok.forEach((o, n) => {
        const h = van ? bardHely(n, b, kozep, arany) : null;
        o.mutat(!!h, h?.fx ?? 0, BARD.y + 7 * (1 - ereszt), bz, h?.szog ?? 0);
        const a = bardArny[n]; a.visible = !!h && h.x > bal && h.x < jobb && bz < FEL_Z;
        if (h && a.visible) { fektet(a, h.x, bz, time, 0.08); a.scale.set(BARD.fel, 1, BARD.z); a.material.opacity = 0.42 * (1 - smooth(h.y / 3)); }
      });
      const l = t.bilincs; lanc.visible = !!l; lancJel.visible = !!l && l.k > 0;
      if (l) {
        const p = poses[l.a], q = poses[l.b], zart = l.k <= 0, jon = zart ? 1 : smooth(1 - l.k / JELZES.bilincs), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, lebeg = zart ? 0 : 3.1 * (1 - smooth((JELZES.bilincs - l.k - 0.9) / 0.5)), pat = zart ? reng(-l.k, 30, 6) : 0;
        [p, q].forEach((v, i) => { const g = karika[i], y = v.y + talaj(v.x, v.z, time) + 0.62 + lebeg; g.position.set(v.x, y, v.z); g.rotation.set(Math.PI / 2 - (zart ? 0.12 : 0.5 * Math.sin(time * 7 + i)), 0, zart ? 0 : time * 2); g.scale.setScalar((zart ? 0.95 : 1.15) * (1 + 0.25 * pat)); });
        const ya = karika[0].position.y, yb = karika[1].position.y, log = zart ? Math.max(0, 1 - d / 3.1) * 0.55 : 0.5;
        szemek.forEach((m, i) => { const u = (i + 0.5) / szemek.length; m.visible = zart || i / szemek.length < jon; m.position.set(p.x + dx * u, ya + (yb - ya) * u - 4 * log * u * (1 - u) + 0.1 * pat * Math.sin(i), p.z + dz * u); m.rotation.set(i % 2 ? Math.PI / 2 : 0, -Math.atan2(dz, dx), 0); m.scale.set(Math.max(0.8, d / 13 / 0.3), 1, 1); });
        if (lancJel.visible) { fektet(lancJel, (p.x + q.x) / 2, (p.z + q.z) / 2, time, 0.06); lancJel.scale.set(d, 1, 1); lancJel.rotation.y = -Math.atan2(dz, dx); lancJel.material.opacity = 0.25 + 0.3 * jon; }
      }
      parosit(parnak, t.parna).forEach((q, n) => { const o = parnak[n]; o.node.visible = !!q; if (!q) return; o.node.position.set(q.x, q.y, q.z); o.node.rotation.set(time * 9, 0, time * 15); o.node.scale.setScalar(1.15); o.s.forEach((r, i) => (r.visible = i === q.by)); if (Math.random() < dt * 16) toll.burst(q.x, q.y, q.z, 1, '#ffffff', 1.4, 0.15, 0, 0.8); });
      rengGy.visible = rengK.visible = !!t.renges && t.renges.r > 0;
      if (t.renges && rengGy.visible) { const g = t.renges; rengGy.position.set(g.x, 0.3, g.z); rengK.position.set(g.x, 0.95, g.z);
        // A gyűrű szélessége a sugarától függetlenül nagyjából állandó: kívül ott jár, ahol a szabály méri.
        rengGy.scale.setScalar(g.r + 0.3); rengK.scale.setScalar(g.r + 0.3); rengM.color.set(COLORS[g.by]); rengM.opacity = 0.55 * (1 - smooth((g.r - 9) / 6)); rengB.opacity = 1.6 * rengM.opacity; }

      // ------------------------------------------------------ játékosok
      const eltol = poses.map(() => 0);
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) {
        if (s.lives[i] <= 0 || s.lives[j] <= 0 || Math.abs(poses[i].z - poses[j].z) > 1) continue;
        const dx = poses[i].x + eltol[i] - poses[j].x - eltol[j], el = Math.max(0, 1.1 - Math.abs(dx)) * 0.5 * (dx < 0 ? -1 : 1);
        eltol[i] += el; eltol[j] -= el;
      }
      const bajvan = t.baj.some((b, i) => b && b !== 'huh' && b !== 'tele' && b !== 'parna' && t.ota[i] < 1.4) || vege;
      poses.forEach((p, i) => {
        const f = figures[i], cimke = cimkek[i], gy = gyuruk[i], n = s.lives[i], node = p.node;
        cimke.mesh.visible = gy.visible = false; p.clip = null; p.floor = null;
        if (!f || f.out || n < 0) { korom.mutat(poses, i, 0); return; }
        const baj = t.baj[i], ota = t.ota[i], nezo = Math.abs(p.x) > FEL_X + 1 && n === 0;
        if (nezo) { korom.mutat(poses, i, 0); p.floor = NEZO.y; p.clip = kedv.valt(i, bajvan ? 'Laugh' : ota < 3 ? 'Sad' : 'Idle', dt, 6); return; }
        const agyon = p.x > bal - 0.3 && p.x < jobb + 0.3, le = f.y < -0.6, y = agyon && !le ? talajok[i] : 0, sebes = Math.hypot(f.vx, f.vz), nalam = f.carrying && !vege;
        node.position.y += y;
        p.floor = agyon && !le ? y : null;
        const foldon = !f.air && !le;
        let sotet = 0, cl: Clip | null = null;
        const lapos = baj === 'lapos' ? IDO.lent + 0.8 : baj === 'huppan' || baj === 'marok' && !f.air ? 0.85 : 0;
        if (baj === 'lapos' || baj === 'huppan') { const v = lapul(ota, lapos); node.scale.y *= v.y; node.scale.x *= v.x; node.scale.z *= v.x; cl = ota < lapos ? 'Hit' : null; }
        if (baj === 'taps' && ota < 1.5) {
          // Összetapsolva: papírvékony, és levélként ringatózva áll meg.
          const v = ota < 1.05 ? 1 : Math.exp(-9 * (ota - 1.05)) * Math.cos(24 * (ota - 1.05));
          node.rotation.set(0.12 * Math.sin(ota * 9), Math.PI / 2 * v + node.rotation.y * (1 - Math.min(1, v)), 0.22 * Math.sin(ota * 7) * Math.exp(-1.5 * ota));
          node.scale.x *= 1 + 0.35 * v; node.scale.y *= 1 + 0.22 * v; node.scale.z *= Math.max(0.1, 1 - 0.9 * v);
          node.position.y += 1.1 * Math.max(0, 1 - ota / 0.9) ** 2; cl = 'Hit';
        }
        if (baj === 'marok' && f.air) {
          const kezben = t.kezek.find((h) => h.a === i && (h.m === 'tart' || h.m === 'hajit' || h.m === 'fog'));
          if (kezben) { node.scale.multiplyScalar(1 + 0.3 * smooth(ota / 0.5)); node.rotation.set(0.25 * Math.sin(time * 11), 0.5 * Math.sin(time * 5), 0.3 * Math.sin(time * 13)); cl = 'Fall'; forgas[i] = 0; } else { forgas[i] += dt; node.rotation.x += forgas[i] * 13; cl = 'Fall'; }
        } else if (baj === 'marok' && foldon && forgas[i]) { holVolt[i] = ota; forgas[i] = 0; }
        if (baj === 'marok' && foldon && holVolt[i] && ota - holVolt[i] < 0.8) { const v = lapul(ota - holVolt[i], 0.45); node.scale.y *= v.y; node.scale.x *= v.x; node.scale.z *= v.x; } else if (baj !== 'marok') holVolt[i] = 0;
        if (baj === 'lufi' && ota < 1.95) {
          // Felfújja az injekció, fölszáll, aztán sípolva leereszt.
          const u = ota / 1.7, fuj = u < 0.45 ? smooth(u / 0.4) + 0.12 * reng(ota - 0.1, 30, 5) : 1 - smooth((u - 0.45) / 0.55);
          node.scale.x *= 1 + 1.15 * fuj; node.scale.z *= 1 + 1.15 * fuj; node.scale.y *= 1 + 0.35 * fuj; cl = 'Fear';
          if (u > 0.45 && u < 1) { node.rotation.z += (ota * 15) % (Math.PI * 2); if (Math.random() < dt * 40) particles.burst(p.x, f.y + 0.9, p.z, 1, '#ffffff', 2.4); } else node.rotation.z += 0.12 * Math.sin(time * 9);
        }
        if (baj === 'bard' && f.air && ota < 1.3 && b !== null) {
          // Rákenődött a bárd lapjára.
          const h0 = bardHely(0, b, kozep, arany), h1 = bardHely(1, b, kozep, arany), h = Math.abs(h0.x - p.x) < Math.abs(h1.x - p.x) ? h0 : h1;
          node.rotation.set(0, 0, h.szog); node.scale.z *= 0.2; node.scale.x *= 1.25; cl = 'Hit';
        }
        if (baj === 'sodor' && f.air && ota < 1.4) { node.rotation.z -= ota * 14 * Math.sign(f.vx || 1); cl = 'Fall'; }
        if ((baj === 'renges' || baj === 'korom') && f.air && ota < 1.2) node.rotation.x += Math.PI * 2 * smooth(ota / 0.6);
        if (baj === 'korom') { sotet = 1 - smooth((ota - 1.1) / 0.5); if (sotet > 0.5 && Math.random() < dt * 14) particles.burst(p.x, y + f.y + 2.2, p.z, 1, '#6b6470', 1.6); }
        if (baj === 'tal' && le) { node.position.y += 0.12 * Math.sin(ota * 12); cl = ota < 0.5 ? 'Fall' : 'Sad'; if (f.vx) { node.rotation.x += ota * 9; cl = 'Fall'; } }
        if (baj === 'tele' && ota < 0.7 && foldon) { node.position.y += (k === 4 ? 2 : 0.9) * Math.sin(Math.PI * ota / 0.7); node.rotation.y += Math.PI * 2 * smooth(ota / 0.7); }
        if (baj === 'huh' && ota < 0.8 && Math.random() < dt * 26) csepp.burst(p.x, y + f.y + 2, p.z, 1, '#a9d6ee', 3, 0.12, y, 1.1);
        korom.mutat(poses, i, sotet, ota, y + f.y);

        const enyem = nalam ? t.cukor.find((c) => c.h === i) : undefined, felem = t.kezek.some((h) => (h.m === 'emel' || h.m === 'csap' || h.m === 'csel' || h.m === 'nyul' || h.m === 'fog') && Math.hypot(h.tx - p.x, h.tz - p.z) < 2.6);
        cl ??= s.win.includes(i) ? 'Win' : enyem ? 'Carry' : f.stunned ? (ota > 0.5 ? 'Dizzy' : 'Hit') : f.air ? 'Jump' : sebes > 1.4 ? 'Run' : felem || baj === 'huh' && ota < 0.7 ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
        p.clip = kedv.valt(i, cl, dt, 0);
        const v = s.ved[i];
        const fonn = f.y > 2.4 && baj !== 'tele';
        gy.visible = agyon && !le && !fonn; fektet(gy, p.x, p.z, time, 0.09); gy.scale.setScalar((enyem ? 1.35 : 1) * (v ? 1.12 + 0.2 * Math.sin(time * 18) : 1)); gy.material.opacity = f.air ? 0.45 : 1;
        cimke.mesh.visible = n > 0 && !le; cimke.mutat(n);
        cimke.mesh.position.set(p.x + eltol[i], y + 0.25 + (fonn ? f.y - 0.4 : 0), p.z + (fonn ? 0.7 : 1.25));
      });

      if (vege && (konf -= dt) <= 0) { konf = 0.3; const g = poses[s.win[0]]; if (g) particles.burst(g.x + (Math.random() - 0.5) * 4, 3 + Math.random() * 2, g.z - 0.4, 7, COLORS[s.win[0]], 7); }
      simit(bal, jobb, k >= 3 ? t.ol : 0, time);
      // -------------------------------------------- felirat és rázkódás
      const mp = Math.ceil(t.valt), utes2 = t.kezek.some((h) => h.m === 'emel' || h.m === 'csap' || h.m === 'csel'), csippent = t.kezek.some((h) => h.m === 'csip' || h.m === 'pocok');
      const [szo, szin] = vege ? ['JÓ ÉJT, SELEJT!', '#ffe3a8'] : celGy.visible ? ['KORMÁNYOZD! ESS RÁ VALAKIRE!', '#ffb9a8'] : t.valt ? [k === 1 ? `MEGRÁNTJA A TAKARÓT: ${mp}` : k === 2 ? `LECSÚSZIK ${t.ol ? (t.ol > 0 ? 'A JOBB' : 'A BAL') : 'AZ ÁGY'} FELE: ${mp}` : `HAJRÁ: ${mp}`, '#ffc27a'] : utes2 ? ['DOBD MÁSRA!', '#ffb9a8'] : sopor ? ['SÖPÖR! UGORJ!', '#ffb9a8'] : taps ? ['TAPS! KI A SÁVBÓL!', '#ffb9a8'] : t.renges ? ['RENGÉS! UGORJ!', '#ffb9a8'] : csippent ? ['SENKINEK SE KELL? AKKOR A GYÁVÁÉ!', '#ffe3a8'] : k === 4 ? ['TELE CSÍK = RENGÉS A TÖBBIEKRE', '#ffe3a8'] : s.t > 4 && s.t < 9 ? ['TARTSD MEG: TELE CSÍK = +1 ÉLET', '#ffe3a8'] : [FINALS.kez, '#d9efe0'];
      felirat(szo, szin);
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 1.5;
      // Ha lecsuklott az egyik szárny, lassan a megmaradt fél felé fordul.
      const kf = elso ? 1 : 1 - Math.exp(-1.4 * dt);
      pan += ((k >= 3 ? 0.66 * kozep : 0) - pan) * kf; tavol += ((k >= 3 ? 1 : 0) - tavol) * kf;
      shot.width = 24.2 - 1.9 * tavol; shot.height = shot.width * 9 / 16; shot.z = KAMERA.z + 0.55 * tavol;
      shot.x = pan + r * Math.sin(time * 71); shot.y = KAMERA.y + r * Math.sin(time * 83 + 1);
    },
  };
}
