import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, cap, gauge, ink, mint, put, white } from '../asztal.ts';
import { lcd } from '../premium.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { divide } from './area.ts';
import { drawObject, labels, laser, shape, trace } from './shape.ts';
import type { VagasState } from './rules.ts';

/** Egész százalékok úgy, hogy együtt mindig százat adjanak. */
function ratio(sizes: number[]) {
  let total = 0;
  return sizes
    .map((n) => {
      const before = Math.round(total);
      total += n;
      return Math.round(total) - before;
    })
    .join(' : ');
}
export async function loadVagas(): Promise<View<VagasState>> {
  const lab = await bench('vagas', 21, 3, 11),
    { root } = lab;
  const machine = put(root, new Group(), 0, 4.22, -1.92);
  box(machine, white, 0, 0, -0.55, 9.3, 7.58, 1.3, 0.57);
  box(machine, blue, 0, 0, 0.08, 8.7, 7.09, 0.38, 0.15);
  box(machine, ink, 0, 0, 0.24, 8.41, 6.83, 0.23);
  const plate = lcd(machine, 7.2, 7.2, 0, 0, 0.4, 0);
  // A mérleg rossz vágásnál megdobja a könnyebbik súlyt.
  const blade = put(machine, new Group(), 0, 0, 0.74);
  cap(blade, white, 0, 0, 0, 0.43, 0.45);
  cap(blade, blue, 0, 0, 0.26, 0.27, 0.15);
  const sign = gauge(root, -6.84, 4.91, -2, 4.8, 1.23, 9);
  const reading = gauge(root, 6.84, 4.91, -2, 4.8, 1.23, 9);
  const scale = put(root, new Group(), 6.92, 2.62, -1.7);
  box(root, white, 6.92, 1.32, -1.7, 0.32, 2.44, 0.42);
  box(root, blue, 6.92, 0.17, -1.7, 2.22, 0.31, 1.25);
  box(scale, ink, 0, 0, 0, 4.02, 0.16, 0.13);
  const weights = [-1, 1].map((d) => {
    box(scale, white, d * 1.72, -0.16, 0, 1.61, 0.3, 1.17);
    return box(scale, blue, d * 1.72, 0.1, 0, 1.21, 0.29, 0.88);
  });
  cap(scale, white, 0, 0, 0.17, 0.33, 0.32);
  const light = gauge(root, -6.84, 3.37, -2, 3.9, 0.95, 9);
  return {
    ...lab,
    update(s, { poses }) {
      const r = s.result,
        k = smooth((s.progress - 0.17) / 0.31),
        color = r ? COLORS[r.i] : mint;
      const blunder = !!r && r.error >= 10 && k > 0.12;
      sign(r?.perfect ? 'SEBÉSZ!' : blunder ? (r.error > 25 ? 'MORZSA' : 'SZEMRE JÓ') : labels[s.round], color);
      light(r ? '+' + r.points : s.round === 4 ? '3 RÉSZ' : '2 RÉSZ', color);
      reading(r ? ratio(r.sizes) : s.phase === 'active' ? Math.max(0, 8 - Math.floor(s.t)) + ' mp' : 'MÉRÉS', color);
      const diff = r ? r.sizes[0] - r.sizes[r.sizes.length - 1] : 0;
      scale.rotation.z = diff * 0.006 * k * (1 + 0.44 * Math.sin(k * Math.PI));
      weights.forEach((v, j) => {
        const h = r ? r.sizes[j ? r.sizes.length - 1 : 0] / 36 : 0;
        v.scale.y = h;
        const toss = blunder && (j ? diff : -diff) > 0 ? Math.sin(Math.PI * smooth((s.progress - 0.32) / 0.56)) : 0;
        v.position.y = 0.145 * h + 0.95 * toss;
        v.rotation.z = toss * (j ? -1 : 1);
      });
      blade.visible = !!r && s.progress < 0.35;
      if (r) {
        const u = (Math.min(0.999, s.progress / 0.35) * r.v.length) / 4,
          j = Math.floor(u) * 4;
        blade.position.set(
          (r.v[j] + (r.v[j + 2] - r.v[j]) * (u % 1) - 50) * 0.072,
          (50 - r.v[j + 1] - (r.v[j + 3] - r.v[j + 1]) * (u % 1)) * 0.072,
          0.74
        );
      }
      plate.draw([s.round, s.angle, r?.i, r?.v, r ? Math.floor(k * 14) : 0].join('/'), (c, w, h) => {
        c.scale(w / 100, h / 100);
        c.strokeStyle = '#426678';
        c.lineWidth = 0.21;
        for (let j = 10; j < 100; j += 5) {
          c.beginPath();
          c.moveTo(j, 7);
          c.lineTo(j, 93);
          c.moveTo(6, j);
          c.lineTo(94, j);
          c.stroke();
        }
        if (!r) {
          drawObject(c, s.round, s.angle);
          return;
        }
        for (const p of divide(shape(s.round, s.angle), r.v)) {
          c.save();
          const center = (axis: number) => p.reduce((a, b) => a + b[axis], 0) / p.length - 50;
          const length = Math.max(1, Math.hypot(center(0), center(1)));
          c.translate((5 * k * center(0)) / length, (5 * k * center(1)) / length);
          trace(c, p);
          c.clip();
          drawObject(c, s.round, s.angle);
          c.restore();
        }
        if (k < 0.96) laser(c, r.v, color);
      });
      poses.forEach((p, i) => {
        p.ring = i === r?.i;
        const owner = r && i === r.i;
        p.node.rotation.y = r && !owner ? Math.sign(poses[r.i].x - p.x) * 0.72 * k : 0;
        p.node.position.y += owner && r.perfect ? Math.sin(Math.PI * smooth((s.progress - 0.21) / 0.65)) * 0.77 : 0;
        p.clip = owner ? (r.perfect ? 'Win' : blunder ? 'Sad' : 'Wave') : blunder ? 'Laugh' : r?.perfect ? 'Fear' : null;
      });
    },
  };
}
