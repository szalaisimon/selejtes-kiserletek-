import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, Vector3, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { zsele } from '../formak.ts';
import { smooth } from '../kozos.ts';
import { glow } from '../premium.ts';
import type { ViewContext } from '../view.ts';
import { ESIK, MARAD, SAV, type Folt, type KapszulaState } from './state.ts';

/** A minták és a sav színe: arany a jó, lila a támadás, zöld a veszély. Mindkét grafikai nézet ugyanezt mutatja. */
export const ARANY = '#ffcf33', LILA = '#c763ff', ZOLD = '#8fe01f';
const N = COLORS.length, FOLT = N * 4, flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), none = new Quaternion();

/** Savfoltok, fröccsenések és a lila minta minden tálcán. */
export function elemek(root: Object3D) {
  const tocsa = new InstancedMesh(new SphereGeometry(1, 28, 12), zsele(ZOLD, { atlatszo: 0.93 }), FOLT), csepp = new InstancedMesh(new SphereGeometry(1, 14, 10), zsele(ZOLD, { atlatszo: 0.95 }), N);
  const bubi = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshStandardMaterial({ color: '#eaffb0', emissive: '#a8e020', emissiveIntensity: 0.5, roughness: 0.2 }), FOLT * 3);
  const jel = new InstancedMesh(new RingGeometry(0.86, 1, 36), new MeshBasicMaterial({ color: '#ff5a3c', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), FOLT);
  for (const m of [tocsa, csepp, bubi, jel]) { m.frustumCulled = false; root.add(m); }
  const lilak = COLORS.map(() => {
    const g = new Group(), mag = new Mesh(new SphereGeometry(0.36, 20, 14), new MeshStandardMaterial({ color: LILA, emissive: '#7a12d8', emissiveIntensity: 1, roughness: 0.15 }));
    const ring = new Mesh(new TorusGeometry(0.8, 0.07, 8, 36), new MeshBasicMaterial({ color: LILA, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.07;
    const fel = glow(g, LILA, 4.2);
    g.add(mag, ring); g.visible = false; root.add(g);
    return { g, mag, ring, fel };
  });
  // A következő arany halvány előképe: innen látszik, milyen alakzat jön.
  const elo = new InstancedMesh(new RingGeometry(0.2, 0.42, 24), new MeshBasicMaterial({ color: ARANY, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }), N);
  elo.frustumCulled = false; root.add(elo);
  const m = new Matrix4(), at = new Vector3(), big = new Vector3();
  const put = (mesh: InstancedMesh, n: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, q = none) => mesh.setMatrixAt(n, m.compose(at.set(x, y, z), q, big.set(sx, sy, sz)));
  return (s: KapszulaState, { poses, time, particles }: ViewContext) => {
    poses.forEach((p, i) => {
      const k0 = p.shown ? 1 + 0.12 * Math.sin(time * 4) : 0; put(elo, i, s.centers[i].x + s.kov[i].x, 0.06, s.centers[i].z + s.kov[i].z, k0, k0, 1, flat);
      const c = s.centers[i], f = s.froccs[i], { g, mag, ring, fel } = lilak[i];
      for (let k = 0; k < 4; k++) {
        const n = i * 4 + k, own = k === 3, d = own ? f : s.sav[k];
        let r = 0, warn = 0;
        if (p.shown && d) {
          if (own) { r = f!.t < ESIK ? 0 : SAV * 1.12 * Math.min(1, (f!.t - ESIK) / 0.12) * smooth((MARAD - f!.t) / 0.35); warn = f!.t < ESIK ? SAV * 1.12 : 0; }
          else { const { r: grow, fogy } = d as Folt; r = fogy ? SAV * 1.12 * smooth(grow) : grow < 1 ? SAV * 0.55 * grow : SAV * 1.12; warn = grow < 1 && !fogy ? SAV * 1.12 : 0; }
        }
        const x = c.x + (d?.x ?? 0), z = c.z + (d?.z ?? 0), w = 1 + 0.06 * Math.sin(time * 4 + n);
        put(tocsa, n, x, 0.03, z, r * w, r * 0.24, r * (2 - w));
        put(jel, n, x, 0.05, z, warn * (0.92 + 0.08 * Math.sin(time * 20)), warn * (0.92 + 0.08 * Math.sin(time * 20)), 1, flat);
        for (let b = 0; b < 3; b++) { const life = (time * 0.8 + b / 3 + n * 0.21) % 1, a = n * 2.1 + b * 2.4, size = r ? 0.15 * Math.sin(life * Math.PI) : 0; put(bubi, n * 3 + b, x + Math.cos(a) * r * 0.5, 0.18 * r, z + Math.sin(a) * r * 0.5, size, size, size); }
      }
      const fall = p.shown && f && f.t < ESIK ? f.t / ESIK : -1;
      put(csepp, i, c.x + (f?.x ?? 0), 7 * (1 - Math.max(0, fall) ** 2) + 0.3, c.z + (f?.z ?? 0), fall < 0 ? 0 : 0.5, fall < 0 ? 0 : 0.62, fall < 0 ? 0 : 0.5);
      if (p.shown && f && f.t >= ESIK && f.t < ESIK + 0.02) particles.burst(c.x + f.x, 0.3, c.z + f.z, 6, ZOLD, 5);
      g.visible = p.shown && !!s.lila;
      if (!s.lila) return;
      g.position.set(c.x + s.lila.x, 0, c.z + s.lila.z);
      mag.position.y = fel.position.y = 0.66 + 0.14 * Math.sin(time * 7);
      // Az utolsó másodpercben villog: mindjárt eltűnik.
      mag.visible = s.lila.left > 1.2 || Math.sin(time * 26) > -0.2;
      ring.scale.setScalar(1 + 0.16 * Math.sin(time * 9));
    });
    for (const x of [elo, tocsa, csepp, bubi, jel]) x.instanceMatrix.needsUpdate = true;
  };
}
