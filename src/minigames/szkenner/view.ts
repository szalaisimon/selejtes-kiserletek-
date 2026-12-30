import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { block, ink, panel, tray } from '../labor.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { PROGRAMOK, RAJT, rajthoz, type SzkennerState } from './state.ts';

const signals = {
  green: ['FUSS!', '#51ffad'], amber: ['ENGEDD EL!', '#ffbd39'],
  red: ['ÁLLJ!', '#ff4051'], finish: ['FUTAM VÉGE', '#d2f3ff'], ready: ['', '#d2f3ff'],
};

export async function loadSzkenner(): Promise<View<SzkennerState>> {
  const root = new Group(), pitch = 57;
  tray(root, 24, 13, '#83b9cc');
  const sign = panel(root, 10, 2.15, pitch, -8.1);
  const lamps = [-1, 1].map(k => block(root, k * 8.5, 1, -8, 6, 0.6, 1.25, 'white', true));
  for (let n = 0; n < 24; n++) {
    block(root, 10 + (n % 2) * 0.54, 0.02, (n - 11.5) * 0.54, 0.54, 0.04, 0.54, 'white', true);
    block(root, 10 + (1 - n % 2) * 0.54, 0.02, (n - 11.5) * 0.54, 0.54, 0.04, 0.54, ink, true);
  }
  const lanes = COLORS.map(color => ({
    start: block(root, -11.2, 0.02, 0, 0.9, 0.05, 1.48, color, true),
    line: block(root, 0, 0.01, 0, 19.5, 0.02, 0.046, '#83aabd', true),
    eye: block(root, 11.55, 0.65, 0, 0.5, 1.3, 0.86, 'white', true),
    ray: block(root, 0, 1, 0, 1, 0.22, 0.2, '#ff2441', true),
    until: 0,
  })), vissza = rajthoz();
  return {
    root, background: ink, shadows: true,
    shot: { x: 0, y: 0, z: -1.1, pitch, width: 28.5, height: 16.4, fov: 19 },
    reset() { lanes.forEach(l => l.until = 0); },
    handle(e, { time, poses, particles }) {
      if (e.type !== 'hit') return;
      const p = poses[e.slot];
      lanes[e.slot].until = time + 0.38;
      particles.burst(p.x, 1, p.z, 14, '#ff4455', 6);
    },
    update(s, { poses, time, dt }) {
      const haza = vissza(s, dt);
      const [word, color] = signals[s.signal];
      sign.label(s.signal === 'ready' || (s.signal === 'finish' && s.heat < 3) ? `JÖN: ${PROGRAMOK[s.program].nev} LÁMPA` : `${s.heat}/3   ·   ${word}`, color);
      for (const light of lamps) {
        light.material.color.set(color);
        light.scale.y = s.signal === 'amber' ? 0.9 + 0.38 * Math.sin(time * 16) : 0.6;
      }
      poses.forEach((p, i) => {
        const { eye, ray, line, start, until } = lanes[i];
        eye.visible = line.visible = start.visible = p.shown;
        ray.visible = p.shown && time < until;
        if (!p.shown) return;
        eye.position.z = line.position.z = start.position.z = ray.position.z = p.z;
        eye.material.color.set(color);
        ray.scale.x = 11.55 - p.x;
        ray.position.x = (p.x + 11.55) / 2;
        p.node.scale.multiplyScalar(0.74);
        p.floor = s.out[i] ? null : 0;
        p.clip = s.out[i] ? 'Hit' : s.signal === 'red' ? 'Fear' : s.signal === 'finish' ? haza > 0.01 ? 'Run' : 'Win' : null;
        if (haza > 0 && !s.out[i]) { p.node.position.x += (RAJT - p.x) * haza; p.node.rotation.y -= Math.PI * smooth(haza * 8) * smooth((1 - haza) * 8); }
        if (p.y < -1) p.node.visible = false;
      });
    },
  };
}
