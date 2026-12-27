import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, cap, gauge, ink, oval, put, rim, white } from '../asztal.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { flight, type CsirkeState } from './rules.ts';

function chicken(parent: Group, color: string) {
  const bird = put(parent, new Group());
  oval(bird, white, 0, 0.79, 0, 0.92, 0.72, 0.68);
  oval(bird, white, 0.49, 1.42, 0, 0.56);
  oval(bird, '#ffe0a2', 0.98, 1.31, 0, 0.38, 0.16, 0.27);
  const wings = [];
  for (const d of [-1, 1]) {
    oval(bird, ink, 0.68, 1.54, d * 0.49, 0.105);

    wings.push(oval(bird, color, 0.04, 0.86, 0.61 * d, 0.52, 0.36, 0.15));
    box(bird, ink, 0.69, 1.73, d * 0.42, 0.36, 0.078, 0.12, 0.03).rotation.z = -0.42;
  }
  for (let j = 0; j < 3; j++) {
    oval(bird, '#ffb39e', 0.16 + 0.23 * j, 1.92, 0, 0.16, 0.18 + j * 0.03, 0.14);
    oval(bird, white, -0.8, 1.06, 0.15 * (j - 1), 0.23, 0.57, 0.17).rotation.z = 0.42 + j * 0.34;
  }
  const feet = [-1, 1].map((s) => oval(bird, '#ffce94', s * 0.22, 0.12, s * 0.16, 0.28, 0.13, 0.17));
  return { bird, feet, wings };
}
export async function loadCsirke(): Promise<View<CsirkeState>> {
  const lab = await bench('csirke', 32, 1.7, 32),
    { root } = lab;
  const fan = put(root, new Group(), -7, 4.1, -7);
  box(root, white, -7, 1.62, -7, 0.6, 3.2, 0.72);
  rim(root, blue, -7, 4.1, -7, 2.14, 0.28);
  cap(fan, white, 0, 0, 0, 0.56, 0.52);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    oval(fan, '#a8d7e5', 1.18 * Math.cos(a), 1.18 * Math.sin(a), 0, 0.87, 0.39, 0.17).rotation.z = a + 0.32;
  }
  const ribbon = Array.from({ length: 11 }, () => box(root, '#f1ae98', 0, 0, 0, 0.45, 0.47, 0.12));
  const status = gauge(root, 5.65, 4.45, -7, 7.3, 1.48, 22);
  box(root, '#fff0c8', 1, 0.065, 7.4, 22, 0.12, 1.4);
  for (let j = 0; j <= 100; j++) {
    const x = -9.5 + 0.21 * j;
    box(root, ink, x, 0.15, 6.99, 0.052, 0.045, j % 5 ? 0.4 : 0.86);
    if (j % 10 === 0) gauge(root, x, 0.39, 7.54, 1.47, 0.84, 36)(String(j));
  }
  const lanes = COLORS.map((color) => {
    const g = put(root, new Group());
    box(g, white, -12.89, 1.19, 0, 1.45, 2.38, 2.28, 0.32);
    box(g, blue, -11.72, 1.57, 0, 0.24, 1.72, 1.73);
    box(g, ink, -11.56, 1.57, 0, 0.15, 1.34, 1.42);
    box(g, color, -12.89, 2.42, 0, 0.85, 0.16, 1.38);
    box(g, '#eefaff', 1, 0.055, 1.14, 21, 0.06, 0.09);
    const hammer = put(g, new Group(), -10.83, 1.14, 0.37);
    box(hammer, blue, 0, 0.99, 0, 0.22, 2.15, 0.22);
    box(hammer, color, 0, 2, 0, 1.28, 0.84, 0.83, 0.26);
    box(hammer, white, 0, 2, 0, 0.31, 0.89, 0.87);
    const flag = put(g, new Group());
    const distance = gauge(flag, 0, 0.42, 0, 3.8, 1.13, 32);
    const mark = box(g, color, 0, 0.1, 0, 0.18, 0.1, 1.92);
    return { g, hammer, flag, distance, mark, ...chicken(g, color) };
  });
  return {
    ...lab,
    update(s, { poses, time, dt }) {
      const small = poses.filter((p) => p.shown).length >= 5;
      const reveal = s.phase === 'reveal';
      const landed = s.distances.filter((d, i) => d >= 0 && poses[i].shown);
      const short = Math.min(...landed),
        longest = Math.max(...landed);
      const revenge = reveal && s.t > 4.5 && short < longest;
      fan.rotation.z -= dt * s.wind;
      ribbon.forEach((v, j) => {
        v.position.set(
          -7 + Math.sign(s.wind) * (0.4 + j * 0.38),
          4.1 + Math.sin(j * 0.72 - time * 9) * 0.26 - j * (15 - Math.abs(s.wind)) * 0.012,
          -6.43
        );
        v.rotation.z = Math.sign(s.wind) * Math.cos(j * 0.72 - time * 9) * 0.42;
      });
      status(
        revenge
          ? 'REKLAMÁCIÓ'
          : s.round +
              1 +
              '/3    SZÉL  ' +
              (s.wind > 0 ? '+' : '') +
              s.wind +
              (s.phase === 'active' ? '    ' + Math.max(0, 7 - Math.floor(s.t)) + ' mp' : '')
      );
      poses.forEach((p, i) => {
        const { g, hammer, flag, distance, bird, feet, wings, mark } = lanes[i];
        g.visible = p.shown;
        g.position.z = p.z;
        p.node.scale.multiplyScalar(small ? 0.79 : 0.94);
        bird.scale.setScalar(small ? 0.78 : 1);
        p.node.position.x += 0.35;
        p.node.rotation.y = 0.78;
        const a = s.angles[i],
          d = s.distances[i],
          f = flight(a, s.wind);
        const t = reveal && d >= 0 ? s.t - 0.34 : -0.34,
          u = Math.max(0, Math.min(f.duration, t)),
          walk = smooth((t - 3.13) / 1.77);
        // A legkisebbet repülő reklamál, a kalapács gazdája hátrahőköl.
        const flying = t > 0 && t < f.duration;
        const offended = revenge && d === short;
        const peck = offended ? Math.sin(Math.PI * smooth((t - 4.9) / 0.42)) : 0;
        wings.forEach((v, j) => {
          v.rotation.x = (j ? 1 : -1) * Math.sin(26 * t) * (flying ? 1.2 : walk ? 0.52 : 0.1);
          v.rotation.z = -0.29 + peck;
        });
        const eject = s.phase === 'active' ? smooth(s.t / 0.58) : reveal ? 1 : 0;
        const x = -9.5 + Math.max(0, f.x(u)) * 0.21 * (1 - walk);
        bird.position.set(
          x - (1 - eject) * 2.1 - peck * 0.68,
          0.08 + peck * 0.61 + f.y(u) * 0.21 + 3.8 * eject * (1 - eject) + (walk ? Math.abs(Math.sin(t * 21)) * 0.21 : 0),
          0
        );
        bird.rotation.set(0, walk ? Math.PI : 0, flying ? Math.sin(u * 6) * 0.52 : walk ? -0.18 : 0.07 * Math.sin(time * 5));
        feet.forEach((foot, j) => (foot.position.x = (j ? 1 : -1) * (0.22 + (walk ? Math.sin(t * 23) * 0.26 : 0))));
        hammer.rotation.z = 0.42 - a * 0.009 - 1.42 * smooth((t + 0.32) / 0.32) * (1 - smooth(t / 0.48));
        flag.visible = mark.visible = reveal && t >= f.duration && d >= 0;
        if (flag.visible) {
          mark.position.x = -9.5 + d * 0.21;
          flag.position.x = mark.position.x + (d < 21 ? 3.14 : -3.14);
          distance(d.toFixed(2) + ' m', COLORS[i]);
        }
        p.node.rotation.z = peck * 0.46;
        p.node.position.x -= peck * 0.41;
        p.clip = offended ? (peck > 0.42 ? 'Hit' : t > 5.14 ? 'Dizzy' : 'Fear') : walk ? 'Laugh' : flying ? 'Win' : null;
      });
    },
  };
}
