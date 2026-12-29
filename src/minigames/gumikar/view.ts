import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { box, cap, ink, put, white } from '../asztal.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, View } from '../view.ts';
import { creatures } from './creatures.ts';
import { petting, STAGE } from './hatter.ts';
import { beam, glove, rubber } from './kar.ts';
import { BEHIND, first, LOOT, type GumikarState, type Target } from './state.ts';

/** A kesztyű pihenő távolsága a kar tövétől, és hogy milyen magasan száll. */
const REST = 1.15, FLY = 1.15, GUN = 1.75;

/** Vastag karika a célpont körül a célzó színében. Ha ketten céloznak ugyanarra, a karikák egymásba férnek. */
function mark(root: Object3D, color: string) {
  const g = put(root, new Group(), 0, 0.045, 0), flat = (geometry: CircleGeometry | RingGeometry, c: string, opacity: number, order: number) => {
    const m = put(g, new Mesh(geometry.rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false, toneMapped: false })));
    m.renderOrder = order;
  };
  flat(new CircleGeometry(0.98, 48), color, 0.34, 2); flat(new RingGeometry(0.8, 1.05, 56), ink, 0.85, 4); flat(new RingGeometry(0.83, 1.02, 56), color, 1, 5);
  return g;
}

/** Kesztyűágyú: a szörny két kézzel fogja, a csövéből nyúlik ki a gumikar. A csöve +z felé mutat. */
function gun(root: Object3D, color: string) {
  const g = put(root, new Group());
  cap(g, white, 0, 0, -0.5, 0.62, 1.15); cap(g, color, 0, 0, -0.35, 0.66, 0.3); cap(g, white, 0, 0, 0.12, 0.74, 0.22); cap(g, ink, 0, 0, 0.24, 0.52, 0.03);
  for (const s of [-1, 1]) box(g, color, s * 0.7, 0, -0.55, 0.2, 0.34, 0.5, 0.09);
  return g;
}

export async function loadGumikar(): Promise<View<GumikarState>> {
  const root = new Group(), shot: Shot = { x: 0, y: 0, z: -2, pitch: 50, width: 29.4, height: 18.8, fov: 24 };
  await document.fonts.load('900 100px Tabla', '+−13459');
  await petting(root);
  const draw = creatures(root), a = new Vector3(), b = new Vector3();
  const players = COLORS.map((color) => ({
    gun: gun(root, color), arm: rubber(root, color), hand: glove(root, color), beam: beam(root, color), mark: mark(root, color), hold: [new Vector3(), new Vector3()] as [Vector3, Vector3],
    /** Mikor lőtt, fogott, ért haza utoljára, és rossz volt-e, amit hozott. */
    shot: -9, grab: -9, home: -9, bad: false, aim: null as Target | null,
  }));
  const scared = new Set<Target>();
  return {
    root, shot, premium: true, shadows: true, background: '#ded3ee',
    reset() { for (const p of players) { p.shot = p.grab = p.home = -9; p.bad = false; } },
    handle(e, { particles, blasts, poses, time }) {
      const p = players[e.slot];
      if (!p) return;
      if (e.type === 'throw') p.shot = time;
      else if (e.type === 'grab') { p.grab = time; particles.burst(p.hand.g.position.x, 1.2, p.hand.g.position.z, 9, '#ffffff', 5); }
      else if (e.type === 'score') {
        const { x, z } = poses[e.slot], value = e.points ?? 0;
        p.home = time; p.bad = value < 0;
        if (p.bad) { blasts.add(x, z + 2.6, 2.6); particles.burst(x, 2, z + 2.6, 22, '#2b3238', 7); } else particles.burst(x, 2.6, z + 2.6, value === LOOT.gold.points ? 30 : 10, value === LOOT.gold.points ? '#ffd84a' : COLORS[e.slot], value === LOOT.gold.points ? 9 : 5);
      }
    },
    update(s, { poses, figures, time }) {
      const count = figures.filter((f) => !f.out).length, size = count >= 6 ? 1.16 : count === 5 ? 1.32 : 1.5, over = s.remaining <= 0;
      scared.clear();
      s.arms.forEach((h, i) => {
        const p = players[i], pose = poses[i], on = !figures[i].out, dx = Math.sin(h.angle), dz = Math.cos(h.angle), free = h.length <= 0;
        p.gun.visible = p.arm.mesh.visible = p.hand.g.visible = on;
        const aiming = on && free && !over, look = aiming ? first(h, s.targets) : null;
        p.aim = look?.target ?? null;
        p.beam.turn.visible = aiming; p.mark.visible = !!p.aim;
        if (p.aim) scared.add(p.aim);
        if (!on) return;
        const kick = Math.exp(-9 * (time - p.shot)), snap = time - p.home, gulp = snap < 0.5 ? Math.exp(-7 * snap) * Math.sin(20 * snap) : 0, caught = time - p.grab;
        const prey = h.back ? s.targets.find((t) => t.owner === i) : undefined, held = !!prey, reach = Math.max(REST, h.length), far = clamp01((reach - REST) / 5);
        // Az ágyú a szörny hasánál, a csöve a célzás irányába néz, lövéskor hátrarúg.
        const back = -0.55 * kick + 0.3 * gulp, gx = h.x + dx * back, gz = h.z - 0.35 + dz * back;
        p.gun.position.set(gx, GUN, gz); p.gun.rotation.set(0.12 * (1 - far), h.angle, 0, 'YXZ'); p.gun.scale.setScalar(size / 1.5);
        const y = GUN + (FLY - GUN) * far + (prey ? (LOOT[prey.kind].radius * 2 - 0.75) * smooth(caught / 0.12) * far : 0);
        a.set(gx + dx * 0.1, GUN, gz + dz * 0.1); b.set(h.x + dx * (reach - 0.55), y, h.z + dz * (reach - 0.55));
        const taut = held ? 0.13 + 0.12 * Math.exp(-6 * caught) : h.back ? 0.55 * clamp01(h.length / 6) : 0;
        p.arm.draw(a, b, 0.42 - 0.17 * clamp01(reach / 16), taut, time * (held ? 26 : 30));
        const hand = p.hand.g, squash = 0.3 * Math.exp(-16 * caught) * Math.cos(26 * caught);
        hand.position.set(h.x + dx * reach, y, h.z + dz * reach); hand.rotation.set(held ? 0.5 : 0.1 * (1 - far), h.angle, 0, 'YXZ');
        hand.scale.set(1 + squash, 1 + squash, 1 - squash).multiplyScalar(count >= 6 ? 1.05 : 1.2);
        p.hand.pose(held ? 1 : h.back ? 0.75 : free ? 0.12 + 0.12 * Math.sin(time * 5 + i) : 0, free ? 0 : 1);
        if (look) p.beam.draw(h.x, h.z, h.angle, REST + 0.7, look.at + (look.target ? 0.1 : 0.4), !!look.target, time);
        if (p.aim) {
          const twin = players.slice(0, i).filter((q) => q.aim === p.aim).length, r = LOOT[p.aim.kind].radius * 1.42 + 0.36 * twin;
          p.mark.position.set(p.aim.x, 0.045 + 0.004 * i, p.aim.z + 0.1); p.mark.scale.setScalar(r * (1 + 0.045 * Math.sin(time * 9)));
        }
        // A szörny a dobogón áll, két kézzel fogja az ágyút, húzás közben hátradől.
        const w = 0.72 * size / 1.5, cos = Math.cos(h.angle), sin = Math.sin(h.angle);
        p.hold[0].set(gx + cos * w - dx * 0.55, GUN, gz - sin * w - dz * 0.55); p.hold[1].set(gx - cos * w - dx * 0.55, GUN, gz + sin * w - dz * 0.55);
        pose.node.position.set(h.x, STAGE, h.z - BEHIND - 0.25 * kick); pose.node.rotation.set(held ? -0.16 : 0.05 * kick, h.angle * 0.55, 0);
        pose.node.scale.multiplyScalar(size * (1 + 0.12 * smooth(1 - snap / 0.25) * (snap >= 0 && !p.bad ? 1 : 0)));
        const sick = p.bad && snap < 1.1;
        pose.hold = sick || over ? null : { points: p.hold, lean: 0, away: 1 };
        pose.floor = STAGE; pose.clip = sick ? 'Dizzy' : over ? null : 'Idle';
      });
      draw(s.targets, time, scared, (owner) => clamp01(s.arms[owner].length / 3));
    },
  };
}
