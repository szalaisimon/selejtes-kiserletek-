import { Group, Vector3 } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { block, ink, orb, panel, tray } from '../labor.ts';
import { clamp01 } from '../kozos.ts';
import type { View } from '../view.ts';
import type { KabelState } from './state.ts';

const blue = '#55e6ff', pink = '#ff70b6', acid = '#c9ff4f';

export async function loadKabel(): Promise<View<KabelState>> {
  const root = new Group(), pitch = 33;
  const sign = panel(root, 10, 2, pitch, -7, 2.6);
  for (const k of [-1, 1]) {
    const deck = new Group(), color = k < 0 ? blue : pink;
    deck.position.x = 7.7 * k;
    root.add(deck);
    tray(deck, 11, 8, color);
    block(root, k * 2.2, 1.2, -2.7, 0.28, 2.4, 0.35, color, true);
    block(root, k * 2.2, 0.1, 0, 0.2, 0.14, 7.8, color, true);
    for (const dz of [-1, 1]) {
      block(root, k * 8, 0.05, dz * 2.7, 7, 0.09, 0.14, color, true);
      for (const d of [-1, 1]) block(root, k * 11, 0.08, dz * 2.7 + 0.31 * d, 1.25, 0.12, 0.18, color, true).rotation.y = d * k * 0.56;
    }
  }
  block(root, 0, -1.45, 0, 4.1, 0.4, 10, acid, true);
  const bubbles = Array.from({ length: 14 }, () => orb(root, 0.15, '#f3ffb3', true));
  const core = block(root, 0, 0.8, 0, 20, 0.24, 0.24, '#183243');
  const wire = Array.from({ length: 60 }, (_, j) => orb(root, 0.2, j % 2 ? '#f5ffff' : '#6dd3ed', true));
  const mark = block(root, 0, 1, 0, 0.72, 0.72, 0.72, '#ffe450', true);
  mark.rotation.z = Math.PI / 4;
  const hands = COLORS.map((): [Vector3, Vector3] => [new Vector3(), new Vector3()]);
  let sparks = 0, offset = 0, shake = 0, pull = 0, fog = 1, esik = 0;
  return {
    root, background: ink, shadows: true,
    shot: { x: 0, y: 0, z: -1, pitch, width: 30.5, height: 14, fov: 23 },
    reset() { sparks = offset = esik = 0; fog = 1; },
    handle(e, { particles, poses }) {
      if (e.type === 'fell') particles.burst(Math.sign(poses[e.slot].x), -0.6, 0, 9, acid, 6);
    },
    update(s, { time, dt, poses, particles }) {
      const win = s.winner;
      const text = s.swap !== null ? s.side.filter(Boolean).length > 2 ? 'ÚJ CSAPATOK' : `${s.heat}. MENET` : win === null ? `${s.tul ? 'DUPLÁT ÉR!' : 'HÚZD!'}   ·   ${s.remaining} mp` : win === 0 ? 'DÖNTETLEN' : win < 0 ? 'BAL NYERT' : 'JOBB NYERT';
      sign.label(`${s.heat}/3   ·   ${text}`, !win ? '#efffff' : win < 0 ? blue : pink);
      bubbles.forEach((b, j) => { const life = (time + j / 3) % 1; b.position.set(Math.sin(37 * j) * 1.6, -1.3 + life * 0.57, (j - 7) * 0.64); b.scale.setScalar(0.02 + 0.13 * Math.sin(Math.PI * life)); });
      offset += (s.offset - offset) * (1 - Math.exp(-18 * dt));
      core.position.x = 1.9 * offset;
      // A menet végén leesik a kábel, a következő elején felkapják.
      const fogjak = win === null && s.swap === null;
      if (fogjak) { esik = 0; fog += (1 - fog) * (1 - Math.exp(-13 * dt)); } else { esik += dt; fog = Math.min(fog, 1 - clamp01(esik / 0.32) ** 2); }
      const magas = 0.2 + 0.6 * fog;
      core.position.y = magas;
      mark.position.set(2.2 * offset, magas + 0.45, 0.35);
      pull += (s.tension - pull) * (1 - Math.exp(-5 * dt)); shake += dt * (2 + 9 * pull);
      wire.forEach((b, j) => {
        const wave = j * 0.54 + shake;
        b.position.set((j - 29.5) * 0.34 + core.position.x,
          magas + fog * (0.06 + 0.08 * pull) * Math.sin(wave), 0.1 * Math.cos(wave));
      });
      sparks -= dt;
      if (sparks <= 0 && s.tension > 0.38 && fogjak) {
        particles.burst(mark.position.x, 1.4, 0, 3, '#ffe479', 3);
        sparks = 0.17;
      }
      poses.forEach((p, i) => {
        const lost = win && s.side[i] === -win;
        p.ring = !lost;
        p.floor = lost ? null : 0;
        p.clip = lost ? 'Fall' : win !== null ? 'Win' : 'Idle';
        if (s.swap !== null) {
          // Átállás: a sav fölött ugrik, a saját oldalán fut. Aki a helyén marad, arra a szabály nem fordítja oldalra.
          p.clip = p.y > 0.15 || p.y < -0.05 ? 'Jump' : Math.abs(p.angle) > 1 ? 'Run' : 'Idle';
          p.floor = Math.abs(p.x) < 1.9 ? null : 0;
        }
        if (p.y < -1.3) p.node.visible = false;
        if (fogjak && fog > 0.4 && s.side[i]) {
          const side = s.side[i], tug = Math.sin(time * 11 + i) * pull;
          p.node.position.x += side * tug * 0.07;
          hands[i].forEach((h, n) => h.set(p.x - side * 0.4 + (n ? -0.36 : 0.36), 1.03, 0.3));
          p.hold = { points: hands[i], lean: 0.1 + 0.2 * pull + 0.05 * tug, away: side };
        }
      });
    },
  };
}
