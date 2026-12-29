import { BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, BoxGeometry, Vector3, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { put } from '../../asztal.ts';
import { Rugo } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { lcd } from '../../premium.ts';
import { IDO, type Keze } from './state.ts';

/** Zsályazöld bőr, sötétebb hajlatok, tompa körmök: halvány, mint minden, ami nem játékos. */
export const BOR = '#a9c09b', ARNYAS = '#8fa884', KOROM = '#5d6a5c', VARRAT = '#2b3a3c', PIZSAMA = '#c3d4e6', PIZSAMA2 = '#f1f5f8', TAPASZ = '#ecd0b0';
const anyag = new MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.04 });

/** Egy testrész egyetlen hálóból, a színek a csúcsaiban. */
class Resz {
  private lista: BufferGeometry[] = [];
  rak(g: BufferGeometry, szin: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this {
    const c = new Color(szin), kesz = g.index ? g.toNonIndexed() : g, m = kesz.getAttribute('position').count;
    kesz.deleteAttribute('uv');
    kesz.setAttribute('color', new Float32BufferAttribute(Float32Array.from({ length: m * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    this.lista.push(kesz.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
    return this;
  }
  kesz(parent: Object3D): Mesh { const m = new Mesh(mergeGeometries(this.lista), anyag); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
}
export const resz = () => new Resz();
/** Hosszában (+z) fekvő kapszula: az eleje az origó. */
const ujjperc = (r: number, l: number) => new CapsuleGeometry(r, l, 6, 16).rotateX(Math.PI / 2).translate(0, 0, l / 2);

/** Ujjanként [tő, közép] behajlás: mutató, középső, gyűrűs, kis ujj, majd a hüvelyk [befordul, hajlik], a szétterpesztés és az ujjak lengése. */
interface Tartas { u: readonly (readonly [number, number])[]; h: readonly [number, number]; szet: number }
const T: Record<string, Tartas> = {
  nyitott: { u: [[-0.28, 0.12], [-0.34, 0.1], [-0.32, 0.12], [-0.26, 0.16]], h: [-0.25, -0.1], szet: 0.2 },
  lapos: { u: [[0, 0.03], [0, 0.03], [0, 0.03], [0, 0.03]], h: [0, 0.05], szet: 0.13 },
  mutat: { u: [[0.05, 0.08], [1.15, 1.5], [1.25, 1.55], [1.3, 1.5]], h: [0.75, 0.75], szet: 0.03 },
  karom: { u: [[0.15, 0.55], [-0.1, 0.5], [-0.3, 0.45], [-0.45, 0.4]], h: [0.15, 0.25], szet: 0.2 },
  csipet: { u: [[0.72, 0.62], [0.3, 0.55], [0.05, 0.45], [-0.2, 0.4]], h: [0.8, 0.5], szet: 0.12 },
  domboru: { u: [[0.12, 0.28], [0.1, 0.3], [0.1, 0.3], [0.12, 0.3]], h: [0.2, 0.2], szet: 0.03 },
  oke: { u: [[1.35, 1.5], [1.4, 1.5], [1.4, 1.5], [1.35, 1.5]], h: [-0.55, -0.15], szet: 0.02 },
  faj: { u: [[-0.35, 0.05], [-0.4, 0.05], [-0.4, 0.05], [-0.35, 0.05]], h: [-0.4, -0.2], szet: 0.32 },
  petyhudt: { u: [[0.35, 0.4], [0.4, 0.45], [0.42, 0.45], [0.4, 0.4]], h: [0.3, 0.3], szet: 0.06 },
};
/** Itt ér össze a hüvelyk- és a mutatóujja, a tenyérhez képest: ezen lóg az áldozat vagy a cukorka. */
const CSIPET = new Vector3(0.95, -1.05, 1.55), NULLA = new Vector3();

const f = new Vector3(), fel = new Vector3(), x = new Vector3(), v = new Vector3(), w = new Vector3(), konyok = new Vector3(), csuklo = new Vector3(), vall = new Vector3(), m4 = new Matrix4(), q = new Quaternion(), Z = new Vector3(0, 0, 1);
/** Két pont közé feszíti a +z irányú, egységnyi hosszú testet. */
function feszit(o: Object3D, a: Vector3, b: Vector3, vastag: number): void {
  v.copy(b).sub(a); const l = v.length() || 1;
  o.position.copy(a); o.quaternion.setFromUnitVectors(Z, v.divideScalar(l)); o.scale.set(vastag, vastag, l);
}

/**
 * A Páciens nyitott, ízelt keze. A tenyere közepe az origó, az ujjai +z felé állnak, a tenyere lefelé néz; kinyújtva akkora, mint a `TENYER` ellipszis.
 * `o`: -1 a kép bal oldalán lévő, 1 a tükörképe. A `mutat` a szabály állapotából számolja a tartást, a testhelyzetet és az egész kart.
 */
export function orias(root: Object3D, o: -1 | 1) {
  const node = put(root, new Group()), kez = put(node, new Group());
  kez.scale.x = -o;
  // Tenyér: vaskos párna, a kézfején bütykök és egy nagy varrat.
  const tenyer = resz()
    .rak(new RoundedBoxGeometry(2.75, 0.98, 2.75, 5, 0.46), BOR, 0, 0.02, -0.98)
    .rak(new SphereGeometry(1, 22, 14).scale(0.62, 0.5, 1.02), ARNYAS, 0.82, -0.2, -1.2, 0, 0.35)
    .rak(new SphereGeometry(1, 22, 14).scale(0.5, 0.42, 1), ARNYAS, -0.85, -0.18, -1.2)
    .rak(new SphereGeometry(1, 22, 14).scale(1.02, 0.56, 0.8), BOR, 0, 0.02, -2.15);
  for (let i = 0; i < 4; i++) tenyer.rak(new SphereGeometry(0.47, 18, 12).scale(1, 0.82, 0.95), BOR, 1.0 - i * 0.67, 0.1, 0.22 - [0, 0, 0.05, 0.16][i]);
  tenyer.rak(new CapsuleGeometry(0.035, 1.5, 3, 6), VARRAT, -0.25, 0.51, -1.05, 0, 0, 1.25);
  for (let i = 0; i < 5; i++) tenyer.rak(new BoxGeometry(0.07, 0.06, 0.42), VARRAT, -0.82 + i * 0.29, 0.5, -1.05 + (i - 2) * 0.0, 0, 0.15 * (i % 2 ? 1 : -1));
  tenyer.kesz(kez);

  const ujjak = [0, 1, 2, 3].map((i) => {
    const r = [0.4, 0.42, 0.4, 0.35][i], l = [0.9, 1, 0.92, 0.72][i], alap = put(kez, new Group(), 1.0 - i * 0.67, 0, 0.24 - [0, 0, 0.05, 0.16][i]), kozep = put(alap, new Group(), 0, 0, l), veg = put(kozep, new Group(), 0, 0, l * 0.7);
    alap.rotation.order = 'YXZ';
    resz().rak(ujjperc(r, l), BOR, 0, 0, 0).kesz(alap);
    const k = resz().rak(ujjperc(r * 0.95, l * 0.7), BOR, 0, 0, 0).rak(new SphereGeometry(r * 1.03, 16, 12), ARNYAS, 0, 0, 0);
    if (i === 2) k.rak(new CylinderGeometry(r * 1.05, r * 1.05, 0.34, 18, 1, true), TAPASZ, 0, 0, l * 0.36, Math.PI / 2).rak(new BoxGeometry(0.26, 0.04, 0.2), '#fbf3e6', 0, r * 1.04, l * 0.36);
    k.kesz(kozep);
    resz().rak(ujjperc(r * 0.88, l * 0.42), BOR, 0, 0, 0).rak(new SphereGeometry(r * 0.95, 14, 10), ARNYAS, 0, 0, 0)
      .rak(new SphereGeometry(1, 14, 10).scale(r * 0.62, r * 0.3, r * 0.72), KOROM, 0, r * 0.66, l * 0.46).kesz(veg);
    return { alap, kozep, veg, a: new Rugo(0.2, 3 + i * 0.35, 0.5), b: new Rugo(0.2, 3.4 + i * 0.3, 0.5) };
  });
  const huvelyk = put(kez, new Group(), 1.12, -0.12, -1.45), hk = put(huvelyk, new Group(), 0, 0, 1.0), hv = put(hk, new Group(), 0, 0, 0.72);
  huvelyk.rotation.order = 'YXZ';
  resz().rak(ujjperc(0.5, 1), BOR, 0, 0, 0).kesz(huvelyk);
  resz().rak(ujjperc(0.43, 0.72), BOR, 0, 0, 0).rak(new SphereGeometry(0.47, 16, 12), ARNYAS, 0, 0, 0).kesz(hk);
  resz().rak(ujjperc(0.39, 0.3), BOR, 0, 0, 0).rak(new SphereGeometry(1, 14, 10).scale(0.27, 0.14, 0.33), KOROM, 0, 0.27, 0.36).kesz(hv);
  const ha = new Rugo(0, 3.1, 0.5), hb = new Rugo(0, 3.3, 0.5), szet = new Rugo(0.1, 3, 0.5);

  // Csukló: varrat körben, kórházi karszalag, fölötte a pizsama ujja.
  const karok = put(root, new Group()), alkar = put(karok, new Group()), felkar = put(karok, new Group()), csuk = put(karok, new Group());
  const bor = resz().rak(new CylinderGeometry(0.98, 0.86, 1, 26).rotateX(Math.PI / 2).translate(0, 0, 0.5), BOR, 0, 0, 0); bor.kesz(alkar);
  const cs = resz().rak(new SphereGeometry(0.95, 22, 16), BOR, 0, 0, 0).rak(new TorusGeometry(0.9, 0.045, 6, 36), VARRAT, 0, 0, 0.35);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; cs.rak(new BoxGeometry(0.07, 0.07, 0.42), VARRAT, Math.sin(a) * 0.93, Math.cos(a) * 0.93, 0.35 + (i % 2 ? 0.04 : -0.04)); }
  cs.rak(new CylinderGeometry(1.0, 0.98, 0.55, 30, 1, true).rotateX(Math.PI / 2), '#f7fafc', 0, 0, 1.05);
  cs.kesz(csuk);
  const cimke = lcd(csuk, 1.25, 0.46, 0, 1.02, 1.05, 90); cimke.draw('SELEJT', (c, a, b) => { c.fillStyle = '#f7fafc'; c.fillRect(0, 0, a, b); c.fillStyle = '#2b3a3c'; c.font = `900 ${b * 0.86}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SELEJT', a / 2, b * 0.55, a * 0.94); });
  const ujja = (parent: Object3D, h0: number) => { const s = resz(), db = 7; for (let i = 0; i < db; i++) s.rak(new CylinderGeometry(1.22 + 0.03 * (i % 2), 1.22, (1 - h0) / db + 0.002, 26, 1, true).rotateX(Math.PI / 2), i % 2 ? PIZSAMA2 : PIZSAMA, 0, 0, h0 + (i + 0.5) * (1 - h0) / db); s.rak(new TorusGeometry(1.2, 0.13, 8, 30).scale(1, 1, 0.3), PIZSAMA2, 0, 0, h0); s.kesz(parent); };
  ujja(alkar, 0.42); ujja(felkar, 0);
  const konyokG = resz().rak(new SphereGeometry(1.24, 22, 16), PIZSAMA, 0, 0, 0); const konyokM = konyokG.kesz(karok);

  const hely = new Vector3(o * 4.6, 0.3, -5.6), elt = new Vector3();
  let uj = true, okeIgy = 0;
  const irany = (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => { f.set(fx, fy, fz).normalize(); fel.set(ux, uy, uz); fel.addScaledVector(f, -fel.dot(f)).normalize(); };
  return {
    node, karok, kez,
    reset() { uj = true; },
    /** `time`: folyamatos óra a lengésekhez, `gond`: a cukorka baja, 0-1: ettől remeg a mutatóujja. */
    mutat(h: Keze | undefined, time: number, dt: number) {
      node.visible = karok.visible = !!h && h.m !== 'alszik';
      if (!h || h.m === 'alszik') { uj = true; return; }
      let t = T.nyitott, csip = 0, gyors = 14, raz = 0;
      const k = h.k;
      irany(0, 0.1, 1, 0, 1, 0);
      switch (h.m) {
        case 'les': t = T.mutat; irany(h.tx - h.x, 0.8 - h.y, h.tz - h.z, 0, 1, 0.2); gyors = 10; break;
        case 'emel': case 'csel': {
          const u = smooth(k / 0.5);
          t = T.nyitott; irany(0, 0.12 + 0.75 * u, 1, 0, 1, 0);
          if (h.m === 'csel' && k > IDO.emel * 0.9) { t = T.mutat; irany(0.35 * Math.sin(k * 24), 0.8, 0.75, 0, 0.6, -1); gyors = 18; }
          break;
        }
        case 'csap': { const u = clamp01(k / IDO.zar); t = u < 0.5 ? T.nyitott : T.lapos; irany(0, 0.87 * (1 - smooth(u * 1.15)), 1, 0, 1, 0); gyors = 40; break; }
        case 'lent': t = T.lapos; irany(0, 0, 1, 0, 1, 0); gyors = 60; break;
        case 'vissza': t = T.petyhudt; irany(0, -0.25, 1, 0, 1, 0); gyors = 9; break;
        case 'nyul': t = T.karom; csip = 1; irany(-o * -0.15, -0.55, 0.8, 0, 1, 0.5); break;
        case 'fog': t = T.karom; csip = 1; irany(0, -0.55, 0.8, 0, 1, 0.5); gyors = 24; break;
        case 'ures': t = T.csipet; csip = 1; irany(0, -0.5, 0.8, 0, 1, 0.5); break;
        case 'tart': t = T.csipet; csip = 1; irany(0.12 * Math.sin(k * 15), -0.45, 0.85, 0, 1, 0.5); break;
        case 'hajit': { const u = k / IDO.hajit; t = u < 0.8 ? T.csipet : T.nyitott; csip = 1; irany(0, u < 0.55 ? 0.35 : -0.75, 0.8, 0, 1, 0.3); gyors = 26; break; }
        case 'csip': t = k > IDO.csip * 0.8 ? T.csipet : T.karom; csip = 1; irany(0, -0.6, 0.8, 0, 1, 0.5); break;
        case 'pocok': t = k > IDO.pocok ? T.nyitott : T.csipet; csip = 1; irany(h.tx - h.x, -0.8, h.tz - h.z, 0, 1, 0.4); gyors = 16; break;
        case 'soprok': case 'sopor': t = h.m === 'sopor' ? T.domboru : T.lapos; irany(h.m === 'sopor' ? h.a * 0.12 : -h.a * 0.25 * smooth((k - 0.95) / 0.3), 0, 1, -h.a * (h.m === 'sopor' ? 0.14 : 0), 1, 0); gyors = 20; break;
        case 'tapsk': case 'taps': t = T.lapos; irany(0, 0.35, 1, o, 0, 0); gyors = 16; break;
        case 'faj': t = T.faj; irany(o * 0.3 + 0.35 * Math.sin(k * 23), 0.9, 0.6, 0, 0.6, -1); gyors = 26; raz = 0.4; break;
        // Fölfelé tartott hüvelykujj: a tenyere befelé néz.
        case 'oke': t = T.oke; irany(-o, 0.12 * Math.sin(k * 7), 0.25, 0, 0.35, 1); gyors = 9; break;
      }
      // Testhelyzet: az ujjak iránya és a kézfej fölfelé mutató oldala.
      x.crossVectors(fel, f); m4.makeBasis(x, fel, f); q.setFromRotationMatrix(m4);
      const e = uj ? 1 : 1 - Math.exp(-gyors * dt);
      node.quaternion.slerp(q, e);
      const puha = uj ? 1 : 1 - Math.exp(-(h.m === 'csap' || h.m === 'taps' || h.m === 'sopor' ? 60 : 26) * dt);
      hely.x += (h.x - hely.x) * puha; hely.y += (h.y - hely.y) * puha; hely.z += (h.z - hely.z) * puha;
      if (h.m === 'lent') hely.y = h.y;
      v.copy(csip ? CSIPET : NULLA); v.x *= -o; elt.lerp(v, uj ? 1 : 1 - Math.exp(-12 * dt));
      w.copy(elt).applyQuaternion(node.quaternion);
      node.position.copy(hely).sub(w);
      if (csip) { node.position.y += 0.1; node.position.z += 0.3 * Math.min(1, elt.length()); }
      // Csapódáskor szétlapul, aztán visszaáll.
      const lap = h.m === 'lent' ? Math.exp(-8 * k) * Math.cos(k * 26) : 0;
      kez.scale.set(-o * (1 + 0.1 * lap), 1 - 0.28 * lap, 1 + 0.07 * lap);

      ujjak.forEach((u, i) => {
        let [a, b] = t.u[i];
        // Külön életük van: lesben dobolnak, készülődés közben megfeszülnek.
        if (h.m === 'les') { if (i) { a += 0.14 * Math.sin(time * 5.2 - i * 0.9); b += 0.1 * Math.sin(time * 5.2 - i * 0.9 + 0.6); } else { a += 0.07 * Math.sin(time * 3.1); b += 0.12 * Math.max(0, Math.sin(time * 1.3)) ** 6; } }
        if (h.m === 'emel' || (h.m === 'csel' && k < 0.7)) a -= 0.1 * Math.sin(time * 31 + i * 1.4) * smooth(k / 0.6);
        if (h.m === 'nyul') { a += 0.28 * Math.sin(time * 10 - i * 0.9); b += 0.22 * Math.sin(time * 10 - i * 0.9 + 0.8); }
        if (h.m === 'soprok') { const d = k - 0.5 - (3 - i) * 0.045, du = d > 0 && d < 0.72 ? Math.max(0, Math.sin(d / 0.24 * Math.PI)) : 0; a -= 0.75 * du; b += 0.25 * du; }
        if (h.m === 'vissza') a += 0.18 * Math.sin(k * 15 - i);
        if (h.m === 'faj') { a += 0.25 * Math.sin(time * 27 + i * 2.1); }
        if (h.m === 'tart' && i > 1) a += 0.12 * Math.sin(time * 9 - i);
        if (uj) { u.a.ide(a); u.b.ide(b); }
        const aa = h.m === 'lent' ? Math.max(-0.06, u.a.fele(a, dt)) : u.a.fele(a, dt), bb = Math.max(-0.1, u.b.fele(b, dt));
        u.alap.rotation.set(aa, 0, 0); u.kozep.rotation.x = bb; u.veg.rotation.x = bb * 0.72;
        u.alap.rotation.y = (1.35 - i) * szet.x + (i ? 0 : 0.02);
      });
      if (uj) { ha.ide(t.h[0]); hb.ide(t.h[1]); szet.ide(t.szet); }
      szet.fele(t.szet, dt);
      const be = ha.fele(t.h[0], dt), hj = hb.fele(t.h[1], dt), okes = okeIgy += ((h.m === 'oke' ? 1 : 0) - okeIgy) * (1 - Math.exp(-8 * dt));
      huvelyk.rotation.set(0.55 * Math.max(0, be), 0.72 - 0.75 * be + okes * 0.45, 0); hk.rotation.set(0.3 * hj, -0.75 * hj - 0.12, 0); hv.rotation.set(0.15 * hj, -0.55 * hj - 0.08, 0);

      // Kar: a csuklótól a hátul lebegő könyökig, onnan a vállig.
      csuklo.set(0, 0.02, -2.35).applyQuaternion(node.quaternion).add(node.position);
      vall.set(o * 4.4, 0.9, -7.6);
      const magas = clamp01((node.position.y - 1) / 5);
      konyok.set(csuklo.x * 0.8 + vall.x * 0.2 + o * 0.7, 3.1 + 2.4 * magas, Math.min(-6.1, csuklo.z - 2.6));
      if (raz) konyok.x += raz * Math.sin(k * 15);
      feszit(alkar, csuklo, konyok, 1); feszit(felkar, konyok, vall, 1);
      konyokM.position.copy(konyok);
      csuk.position.copy(csuklo); csuk.quaternion.copy(alkar.quaternion);
      // A karszalag felirata mindig fölül legyen.
      csuk.rotateZ(0);
      uj = false;
    },
  };
}
