import { Group, Mesh, MeshBasicMaterial, TorusGeometry } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { block, orb, tray } from '../labor.ts';
import type { View } from '../view.ts';
import { ARANY, elemek } from './elemek.ts';
import { FALX, FALZ, KOZX, type KapszulaState } from './state.ts';

export async function loadKapszula(): Promise<View<KapszulaState>> {
  const root = new Group();
  const dishes = COLORS.map(color => {
    const deck = new Group();
    tray(deck, 2 * FALX + 1.25, 2 * FALZ + 1.2, color);
    block(deck, 0, 0.005, 0, 2 * FALX + 1.25, 0.02, 2 * FALZ + 1.2, '#7d9cb6', true);
    root.add(deck);
    for (let k = -3; k <= 3; k++) {
      block(deck, k, 0.025, 0, 0.033, 0.02, 2 * FALZ + 1.2, '#9bb5c9', true);
      block(deck, 0, 0.025, k, 2 * FALX + 1.25, 0.02, 0.033, '#9bb5c9', true);
    }
    const bead = orb(root, 0.6, color);
    const seam = new Mesh(new TorusGeometry(0.589, 0.042, 6, 24), new MeshBasicMaterial({ color: 'white' }));
    root.add(seam);
    const goal = new Mesh(new TorusGeometry(0.63, 0.082, 6, 24), new MeshBasicMaterial({ color: ARANY }));
    goal.rotation.x = Math.PI / 2;
    root.add(goal);
    const sample = block(root, 0, 0.48, 0, 0.48, 0.48, 0.48, '#ffe27a', true);
    sample.rotation.z = Math.PI / 4;
    return { deck, bead, seam, goal, sample };
  });
  const shot = { x: 0, y: 0, z: -0.76, pitch: 62, width: 34, height: 21, fov: 20 };
  const extra = elemek(root);
  return {
    root, background: '#d3cbe6', shadows: true, shot,
    handle(e, { particles, poses }) {
      if (e.type !== 'score') return;
      const p = poses[e.slot];
      particles.burst(p.x, 0.8, p.z, 9, ARANY, 4);
    },
    update(s, ctx) {
      const { poses, figures, time, dt } = ctx;
      extra(s, ctx);
      const n = poses.filter(p => p.shown).length;
      shot.width = n <= 4 ? 26 : 34;
      shot.x = n <= 2 ? -KOZX : n <= 4 ? -KOZX / 2 : 0;
      poses.forEach((p, i) => {
        const { deck, bead, seam, goal, sample } = dishes[i];
        deck.visible = bead.visible = seam.visible = goal.visible = sample.visible = p.shown;
        if (!p.shown) return;
        const t = s.targets[i], c = s.centers[i];
        deck.position.set(c.x, 0, c.z);
        bead.position.set(p.x, 0.61, p.z);
        seam.position.copy(bead.position);
        seam.rotation.x += figures[i].vz * dt / 0.6;
        seam.rotation.y -= figures[i].vx * dt / 0.6;
        goal.position.set(t.x, 0.08, t.z);
        goal.scale.setScalar((0.86 + 0.16 * s.sor[i]) * (1 + Math.sin(time * 6) * 0.1));
        sample.position.set(t.x, 0.52 + Math.sin(time * 6) * 0.1, t.z);
        sample.rotation.y = time * 2;
        p.clip = s.kaba[i] ? 'Dizzy' : 'Idle';
        p.node.position.y = 1.12;
        p.node.scale.multiplyScalar(0.55);
      });
    },
  };
}
