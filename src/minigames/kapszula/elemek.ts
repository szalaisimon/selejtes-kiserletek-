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

/** Egy új arany mérete `kor` mp-cel a megjelenése után: túllendül, aztán beáll. */
export const elono = (kor: number) => { const u = Math.min(1, kor / 0.32) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };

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
  /** Ami épp látszik: ezek követik az állapotot, így semmi sem egy képkocka alatt nő meg vagy tűnik el. */
  const folt = Array.from({ length: FOLT }, () => ({ x: 0, z: 0, r: 0, jel: 0 })), kovo = COLORS.map(() => ({ x: 0, z: 0, kor: 9 }));
  let dobo = -1;
  const put = (mesh: InstancedMesh, n: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, q = none) => mesh.setMatrixAt(n, m.compose(at.set(x, y, z), q, big.set(sx, sy, sz)));
  /** `slot` fröccsentett: a cseppek az ő gömbjéből röpülnek szét a többi tálcára. */
  const dobas = (slot: number) => { dobo = slot; };
  return Object.assign((s: KapszulaState, { poses, time, dt, particles }: ViewContext) => {
    const lassan = 1 - Math.exp(-20 * dt), gyorsan = 1 - Math.exp(-42 * dt);
    poses.forEach((p, i) => {
      const e = kovo[i];
      if (e.x !== s.kov[i].x || e.z !== s.kov[i].z) { e.x = s.kov[i].x; e.z = s.kov[i].z; e.kor = 0; }
      e.kor += dt;
      const k0 = p.shown ? smooth(e.kor / 0.2) * (1 + 0.12 * Math.sin(time * 4)) : 0; put(elo, i, s.centers[i].x + s.kov[i].x, 0.06, s.centers[i].z + s.kov[i].z, k0, k0, 1, flat);
      const c = s.centers[i], f = s.froccs[i], { g, mag, ring, fel } = lilak[i];
      for (let k = 0; k < 4; k++) {
        const n = i * 4 + k, own = k === 3, d = own ? f : s.sav[k];
        let r = 0, warn = 0;
        if (p.shown && d) {
          if (own) { r = f!.t < ESIK ? 0 : SAV * 1.12 * Math.min(1, (f!.t - ESIK) / 0.12) * smooth((MARAD - f!.t) / 0.35); warn = f!.t < ESIK ? SAV * 1.12 : 0; }
          else { const { r: grow, fogy } = d as Folt; r = fogy ? SAV * 1.12 * smooth(grow) : grow < 1 ? SAV * 0.55 * grow : SAV * 1.12; warn = grow < 1 && !fogy ? SAV * 1.12 : 0; }
        }
        // Előbb elfogy a régi helyén, és csak utána kezdődik az új.
        const o = folt[n], arrebb = !!d && Math.hypot(d.x - o.x, d.z - o.z) > 0.5;
        if (d && (!arrebb || (o.r < 0.03 && o.jel < 0.03))) { o.x = d.x; o.z = d.z; } else r = warn = 0;
        o.r += (r - o.r) * gyorsan; o.jel += (warn - o.jel) * lassan; r = o.r; warn = o.jel;
        const x = c.x + o.x, z = c.z + o.z, w = 1 + 0.06 * Math.sin(time * 4 + n);
        put(tocsa, n, x, 0.03, z, r * w, r * 0.24, r * (2 - w));
        put(jel, n, x, 0.05, z, warn * (0.92 + 0.08 * Math.sin(time * 20)), warn * (0.92 + 0.08 * Math.sin(time * 20)), 1, flat);
        for (let b = 0; b < 3; b++) { const life = (time * 0.8 + b / 3 + n * 0.21) % 1, a = n * 2.1 + b * 2.4, size = 0.15 * Math.sin(life * Math.PI) * Math.min(1, r * 5); put(bubi, n * 3 + b, x + Math.cos(a) * r * 0.5, 0.18 * r, z + Math.sin(a) * r * 0.5, size, size, size); }
      }
      const fall = p.shown && f && f.t < ESIK ? f.t / ESIK : -1;
      if (fall < 0) put(csepp, i, 0, 0, 0, 0, 0, 0);
      else {
        const honnan = poses[dobo]?.shown ? poses[dobo] : null, tx = c.x + f!.x, tz = c.z + f!.z, x0 = honnan?.x ?? tx, z0 = honnan?.z ?? tz, no = 0.5 * smooth(fall * 5), nyul = 1 + 0.35 * Math.abs(1 - 2 * fall);
        put(csepp, i, x0 + (tx - x0) * fall, 0.4 + 22 * fall * (1 - fall), z0 + (tz - z0) * fall, no, no * nyul, no);
      }
      if (p.shown && f && f.t >= ESIK && f.t < ESIK + 0.02) particles.burst(c.x + f.x, 0.3, c.z + f.z, 6, ZOLD, 5);
      g.visible = p.shown && !!s.lila;
      if (!s.lila) return;
      g.position.set(c.x + s.lila.x, 0, c.z + s.lila.z);
      mag.position.y = fel.position.y = 0.66 + 0.14 * Math.sin(time * 7);
      // Az utolsó másodpercben szaporán lüktet: mindjárt eltűnik.
      mag.scale.setScalar(1 - 0.35 * smooth((1.2 - s.lila.left) / 0.2) * (0.5 + 0.5 * Math.sin(time * 24)));
      ring.scale.setScalar(1 + 0.16 * Math.sin(time * 9));
    });
    for (const x of [elo, tocsa, csepp, bubi, jel]) x.instanceMatrix.needsUpdate = true;
  }, { dobas });
}
