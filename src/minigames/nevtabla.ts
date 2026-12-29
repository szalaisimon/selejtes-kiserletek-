import { BackSide, BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, type Object3D } from 'three';
import { INK, lettering } from './diszlet.ts';
import { smooth } from './kozos.ts';
import type { Shot } from './view.ts';

/** Fehér tábla tintakerettel, amely bemondja, melyik változat jön. Betöltéskor minden felirat elkészül, játék közben csak láthatóságot vált. */
export async function nevtabla(root: Object3D, nevek: readonly string[], magas: number, shot: Pick<Shot, 'pitch' | 'yaw'>) {
  const node = new Group(), lap = new Mesh(new BoxGeometry(1, 1, 0.08), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), keret = new Mesh(lap.geometry, new MeshBasicMaterial({ color: INK, toneMapped: false }));
  const betuk = await Promise.all(nevek.map((n) => lettering(n, magas, INK)));
  keret.position.z = -0.05; betuk.forEach((m) => { m.position.z = 0.07; m.visible = false; });
  node.add(keret, lap, ...betuk); node.rotation.set(-shot.pitch * Math.PI / 180, (shot.yaw ?? 0) * Math.PI / 180, 0, 'YXZ'); node.visible = false; root.add(node);
  let k = 0;
  /** `n` -1: ennek a változatnak nincs neve, nincs tábla. */
  return { node, mutat(n: number, kint: boolean, dt: number, time: number): void {
    if (n < 0) { k = 0; node.visible = false; return; }
    k = Math.max(0, Math.min(1, k + (kint ? dt : -dt) / 0.18)); node.visible = k > 0;
    if (!node.visible) return;
    betuk.forEach((m, i) => { m.visible = i === n; });
    const w = betuk[n].geometry.parameters.width + magas * 0.7;
    lap.scale.set(w, magas * 1.25, 1); keret.scale.set(w + magas * 0.14, magas * 1.39, 1);
    node.scale.setScalar(smooth(k) * (1 + 0.025 * Math.sin(time * 5)) + 0.001);
  } };
}

/** `nyit`: mennyire nyitott a szem, `szemold`: a szemöldök dőlése (pozitív: mérges), `gyors`: ilyen gyorsan kapkodja a tekintetét. */
export interface Arckifejezes { nyit: number; szemold: number; gyors: number }
/** Két nagy szem szemöldökkel, amit egy gépre lehet ragasztani: a kedvéből látszik, mire készül. */
export function gepszem(root: Object3D, r: number) {
  const node = new Group(), feher = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.18 }), sotet = new MeshStandardMaterial({ color: INK, roughness: 0.25 }), korvonal = new MeshBasicMaterial({ color: INK, side: BackSide, toneMapped: false }), heja = new MeshStandardMaterial({ color: '#8fc4e8', roughness: 0.4 });
  const golyo = new SphereGeometry(1, 28, 20), fedel = new SphereGeometry(1.06, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const szemek = [-1, 1].map((o) => {
    const g = new Group(), b = new Mesh(golyo, feher), p = new Mesh(golyo, sotet), f = new Mesh(golyo, feher), h = new Mesh(fedel, heja), sz = new Mesh(new BoxGeometry(1.9, 0.34, 0.4), sotet), k = new Mesh(golyo, korvonal);
    k.scale.setScalar(1.13);
    p.scale.set(0.5, 0.5, 0.24); f.scale.setScalar(0.14); b.castShadow = true;
    g.add(k, b, p, f, h, sz); g.position.x = o * r * 1.12; g.scale.setScalar(r); node.add(g);
    return { o, p, f, h, sz };
  });
  root.add(node);
  let nyit = 1, dol = 0;
  return { node, mutat(a: Arckifejezes, x: number, y: number, dt: number, time: number): void {
    nyit += (a.nyit - nyit) * Math.min(1, dt * 9); dol += (a.szemold - dol) * Math.min(1, dt * 9);
    const pislog = time % 3.1 < 0.12 ? 0 : 1, nx = Math.max(-1, Math.min(1, x + (a.gyors ? 0.6 * Math.sign(Math.sin(time * a.gyors)) : 0)));
    for (const s of szemek) {
      s.p.position.set(nx * 0.42, y * 0.4, 0.86); s.f.position.set(nx * 0.42 + 0.17, y * 0.4 + 0.18, 1.06);
      s.h.rotation.x = -1.35 + 1.5 * (1 - Math.min(1, nyit * pislog)); // Csukva a szem elé fordul.
      s.sz.position.set(0, 1.1 + 0.3 * Math.min(1.2, nyit), 0.62); s.sz.rotation.z = s.o * dol;
    }
  } };
}
