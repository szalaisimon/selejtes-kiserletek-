import { Group } from 'three';
import { smooth } from '../kozos.ts';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, gauge, ink, put, rim, white } from '../asztal.ts';
import type { View } from '../view.ts';
import type { KerekState } from './rules.ts';
export async function loadKerek(): Promise<View<KerekState>> {
  const lab = await bench('kerek', 29, 0.8, 41),
    { root } = lab;
  box(root, '#517687', 0, -0.12, 0, 24.7, 0.32, 15.25, 0.25);
  for (let j = 0; j < 24; j++)
    for (const d of [0, 1]) box(root, (j + d) % 2 ? ink : white, 10.05 + 0.6 * d, 0.07, (j - 11.5) * 0.62, 0.6, 0.03, 0.62, 0);
  const title = gauge(root, 0, 2.52, -8.25, 7.6, 1.18, 30);
  const wheels = COLORS.map((color) => {
    const wheel = put(root, new Group()),
      cage = put(wheel, new Group());
    for (const s of [-1, 1]) {
      rim(cage, s === 1 ? color : white, 0, 0, s * 0.69, 1.54, 0.12);
      rim(cage, s === 1 ? white : blue, 0, 0, s * 0.69, 1.68, 0.04);
    }
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8;
      box(cage, j % 4 ? white : color, 1.54 * Math.cos(a), 1.54 * Math.sin(a), 0, 0.14, 0.22, 1.42, 0.06).rotation.z = a;
    }
    const lane = put(root, new Group());
    box(lane, white, 0, 0.052, 1.23, 24, 0.02, 0.048);
    box(lane, color, -11.62, 0.07, 0, 0.56, 0.05, 1.48);
    const stars = Array.from({ length: 3 }, () => {
      const spark = put(wheel, new Group());
      for (let k = 0; k < 3; k++) box(spark, '#ffe294', 0, 0, 0, 0.59, 0.14, 0.13, 0.06).rotation.z = (k * Math.PI) / 3;
      return spark;
    });
    const timer = put(lane, new Group());
    const clock = gauge(timer, -7.2, 0.33, 0, 3.6, 1.15, 41);
    return { wheel, cage, lane, timer, clock, stars };
  });
  return {
    ...lab,
    update(s, { poses }) {
      const photo = s.phase === 'reveal';
      const times = s.runners.flatMap(([n, at], i) => (poses[i].shown && n === 80 ? [at] : [])).sort((a, b) => a - b);
      const lead = times[0],
        gap = times[1] - lead;
      title(
        photo
          ? gap === 0
            ? 'HOLTVERSENY'
            : gap <= 300
              ? 'EGY HAJSZÁL  ·  ' + gap + ' ms'
              : 'CÉLFOTÓ'
          : s.round + 1 + '/3    ·    ' + Math.max(0, 20 - Math.floor(Math.max(0, s.t))) + ' mp'
      );
      const size = poses.filter((p) => p.shown).length > 4 ? 0.71 : 0.83;
      poses.forEach((p, i) => {
        const { wheel, cage, lane, timer, clock, stars } = wheels[i];
        wheel.visible = lane.visible = p.shown;
        if (!p.shown) return;
        const [n, at, , until] = s.runners[i],
          spin = !photo && s.t >= 0 && until > s.t * 1000;
        lane.position.z = p.z;

        wheel.scale.setScalar(size);
        p.node.scale.multiplyScalar(size);
        p.node.position.y = 0.24 * size;
        // Nagyított időkülönbség a célfotón, a leggyorsabb kerék a vonalon.
        const delta = n === 80 ? at - lead : 0;
        const x = p.x - (photo ? Math.min(6, delta * 0.004) * smooth(s.t / 0.48) : 0);
        wheel.position.set(x, 1.72 * size, p.z);
        p.node.position.x = x;
        stars.forEach((star, j) => {
          star.visible = spin;
          const a = s.t * 16 + (j * 2 * Math.PI) / 3;
          star.position.set(Math.sin(a) * 1.62, 1.66 + 0.32 * Math.cos(a), 0.94);
          star.rotation.z = a;
        });
        cage.rotation.z = -p.x / 1.63 - (spin ? Math.PI * 2 * (1 - (until - s.t * 1000) / 600) : 0);
        p.node.rotation.set(0, photo ? (n === 80 && at === lead ? -0.84 : 0.34) : 1.35, 0, 'XYZ');
        if (spin) {
          const a = (2 * Math.PI * (until - s.t * 1000)) / 600;
          p.node.rotation.set(0, 1.25, a, 'ZXY');
          p.node.position.set(p.x + size * 1.4 * Math.sin(a), size * (1.72 - 1.4 * Math.cos(a)), p.z);
        }
        p.clip = spin
          ? 'Dizzy'
          : photo && n === 80 && delta > 0
            ? delta <= 300
              ? 'Hit'
              : 'Sad'
            : n === 80
              ? 'Win'
              : photo
                ? 'Sad'
                : n && s.t * 1000 - at < 650
                  ? 'Run'
                  : null;
        clock(photo ? (n === 80 ? (delta ? '+' + delta + ' ms' : (at / 1000).toFixed(3) + ' mp') : n + ' / 80') : '', COLORS[i]);
        timer.visible = photo;
      });
    },
  };
}
