import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { bubble, glow } from '../premium.ts';
import type { Shot, View } from '../view.ts';
import { ARANY, elemek, elono } from './elemek.ts';
import { FALX, FALZ, type KapszulaState } from './state.ts';

const R = 0.8;
const box = <T extends Path>(p: T, w: number, d: number, r: number): T => {
  p.moveTo(-w + r, -d); p.lineTo(w - r, -d); p.quadraticCurveTo(w, -d, w, -d + r); p.lineTo(w, d - r); p.quadraticCurveTo(w, d, w - r, d);
  p.lineTo(-w + r, d); p.quadraticCurveTo(-w, d, -w, d - r); p.lineTo(-w, -d + r); p.quadraticCurveTo(-w, -d, -w + r, -d);
  return p;
};
/** Négy fő alatt a négytálcás, fölötte a hattálcás rázógép képe látszik, mindkettő a saját kamerájával. */
const FOUR: Shot = { x: -5.45, y: 0, z: -0.35, width: 39.1, height: 22, pitch: 62, fov: 20, tavol: 20.2 / 22 };
const SIX: Shot = { x: 0, y: 0, z: -0.35, width: 41.9, height: 23.57, pitch: 62, fov: 20, tavol: 22.05 / 23.57 };

export async function loadPremium(): Promise<View<KapszulaState>> {
  const root = new Group(), shot: Shot = { ...FOUR };
  const [four, six] = await Promise.all([backdrop('kapszula4', FOUR, 'premium'), backdrop('kapszula6', SIX, 'premium')]);
  root.add(four, six, shadowCatcher(34, 20, 0, 0, 0, 0.36));
  const frame = box(new Shape(), FALX + 0.99, FALZ + 0.99, 1.1);
  frame.holes.push(box(new Path(), FALX + 0.8, FALZ + 0.8, 0.95));
  const rim = new ShapeGeometry(frame, 10), ball = new SphereGeometry(R, 36, 24), seam = new TorusGeometry(R * 0.985, 0.035, 8, 44), ring = new TorusGeometry(0.72, 0.06, 8, 36), core = new SphereGeometry(0.34, 20, 14);
  const dishes = COLORS.map((color) => {
    const g = new Group();
    const edge = new Mesh(rim, new MeshBasicMaterial({ color, toneMapped: false }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.64;
    g.add(edge);
    // A gömb héja és két pántja együtt gurul, a figura bent talpon marad.
    const shell = new Mesh(ball, bubble(color)), roll = new Group(), band = new MeshStandardMaterial({ color, roughness: 0.3 });
    shell.renderOrder = 5;
    for (const a of [0, Math.PI / 2]) { const t = new Mesh(seam, band); t.rotation.y = a; t.castShadow = true; roll.add(t); }
    const goal = new Group(), halo = glow(goal, ARANY, 3.1), sample = new Mesh(core, new MeshStandardMaterial({ color: ARANY, emissive: '#d99a00', emissiveIntensity: 0.55, roughness: 0.15 }));
    halo.material.depthTest = false; halo.material.opacity = 0.6; // A tálca lapja ne vágja ketté.
    const mark = new Mesh(ring, new MeshBasicMaterial({ color: ARANY, toneMapped: false }));
    mark.rotation.x = Math.PI / 2;
    mark.position.y = 0.07;
    sample.castShadow = true;
    goal.add(sample, mark); goal.userData.nyers = true; // Az új a helyén nő elő, nem odacsúszik.
    root.add(g, shell, roll, goal);
    return { g, shell, roll, goal, halo, sample, mark, all: [g, shell, roll, goal], x: 0, z: 0, since: 9, sor: 1 };
  });
  const extra = elemek(root);
  return {
    root, shot, premium: true, shadows: true, background: '#d6d0e6',
    reset() { for (const d of dishes) d.since = 9; },
    handle(e, { particles, poses }) {
      if (e.type === 'throw') extra.dobas(e.slot);
      if (e.type !== 'score') return;
      const p = poses[e.slot];
      particles.burst(p.x, 0.9, p.z, 12, ARANY, 5);
      particles.burst(p.x, 0.9, p.z, 5, COLORS[e.slot], 4);
    },
    update(s, ctx) {
      const { poses, figures, time, dt } = ctx;
      extra(s, ctx);
      const many = poses.filter((p) => p.shown).length > 4;
      Object.assign(shot, many ? SIX : FOUR);
      six.visible = many;
      four.visible = !many;
      poses.forEach((p, i) => {
        const d = dishes[i];
        for (const o of d.all) o.visible = p.shown;
        if (!p.shown) return;
        const t = s.targets[i], c = s.centers[i];
        if (t.x !== d.x || t.z !== d.z) { d.x = t.x; d.z = t.z; d.since = 0; }
        d.since += dt;
        d.g.position.set(c.x, 0, c.z);
        d.shell.position.set(p.x, R, p.z);
        d.roll.position.copy(d.shell.position);
        d.roll.rotateOnWorldAxis(X, figures[i].vz * dt / R);
        d.roll.rotateOnWorldAxis(Z, -figures[i].vx * dt / R);
        // Az új minta rugózva bukkan elő.
        d.goal.position.set(t.x, 0, t.z);
        d.goal.scale.setScalar(Math.max(0.01, elono(d.since)));
        d.halo.position.y = d.sample.position.y = 0.62 + Math.sin(time * 5) * 0.12;
        d.sor += (s.sor[i] - d.sor) * (1 - Math.exp(-10 * dt));
        // Minél többet ér most a sorozat, annál jobban izzik a következő arany.
        d.mark.scale.setScalar((0.86 + 0.16 * d.sor) * (1 + Math.sin(time * 6) * 0.08));
        d.halo.scale.setScalar(1.5 + 0.8 * d.sor);
        p.clip = s.kaba[i] ? 'Dizzy' : Math.hypot(figures[i].vx, figures[i].vz) > 1.2 ? 'Run' : 'Idle';
        p.floor = null;
        p.node.position.y = 0.16;
        p.node.scale.multiplyScalar(0.6);
      });
    },
  };
}
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);
