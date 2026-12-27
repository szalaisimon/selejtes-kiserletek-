import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, gauge, ink, mint, oval, put, rim, white } from '../asztal.ts';
import { zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import type { KarateState } from './rules.ts';

/** Minden második jégkockában fogsor helyett egy egyszemű fürdőkacsa telel. */
function cube(g: Group, j: number) {
  const group = put(g, new Group(), 0, 0.9 + j * 0.88, 0);
  const prize = put(group, new Group());
  if (j) {
    oval(prize, '#ffde87', 0, -0.06, 0, 0.49, 0.28, 0.31);
    oval(prize, '#ffde87', 0.24, 0.15, 0.1, 0.23);
    oval(prize, ink, 0.3, 0.2, 0.3, 0.052);
    oval(prize, '#f3a185', 0.52, 0.1, 0.12, 0.17, 0.08, 0.14);
  } else {
    rim(prize, '#ffc4c0', 0, 0, 0, 0.32, 0.13);
    for (const s of [-1, 1]) box(prize, white, s * 0.54, 0, 0, 0.32, 0.37, 0.31);
  }
  const shell = box(group, blue, 0, 0, 0, 2.38, 0.86, 1.58, 0.17);
  shell.material = zsele('#6bc9ff', { atlatszo: 0.66, feny: 0.9 });
  for (const s of [-1, 1]) box(group, '#d7f6ff', s * 0.98, 0.12, 0.8, 0.085, 0.31, 0.06).rotation.z = -0.42;
  return { group, prize };
}
export async function loadKarate(): Promise<View<KarateState>> {
  const lab = await bench('karate', 21, 1.8, 18),
    { root } = lab;
  box(root, white, 0, 0.73, -1.15, 18, 1.46, 3.8, 0.38);
  box(root, blue, 0, 1.38, -1.15, 17.92, 0.17, 3.78);
  const title = gauge(root, 0, 5.25, -3.6, 6.2, 1.15, 10);
  const tables = COLORS.map((color) => {
    const g = put(root, new Group());
    box(g, white, 0, 0.25, 0, 2.86, 0.52, 2.15);
    box(g, color, 0, 0.44, 0, 2.72, 0.1, 2.13);
    const screen = gauge(g, 0, 0.42, 1.17, 1.97, 0.75, 12);
    const cubes = [cube(g, 0), cube(g, 1)];
    const hand = put(g, new Group(), 0.55, 2.25, -0.6);
    box(hand, color, 0, 0, 0, 0.71, 0.83, 0.62, 0.27);
    for (let j = 0; j < 4; j++) oval(hand, color, -0.28 + j * 0.185, 0.15, 0.25, 0.125, 0.29, 0.16);
    oval(hand, color, -0.36, 0, 0.11, 0.21, 0.18, 0.27);
    rim(hand, white, 0, 0, -0.28, 0.37, 0.1);
    const ice = box(hand, blue, 0, 0, 0, 1.24, 1.24, 1.27, 0.14);
    ice.material = zsele('#8bd6ff', { atlatszo: 0.56 });
    const chips = Array.from({ length: 10 }, (_, i) => box(g, i % 2 ? white : blue, 0, 0, 0, 0.21, 0.35, 0.29, 0.04));
    return { g, cubes, screen, hand, ice, chips };
  });
  return {
    ...lab,
    update(s, { poses }) {
      const reveal = s.phase === 'reveal',
        u = reveal ? smooth(s.t / 0.19) * (1 - smooth((s.t - 0.34) / 0.5)) : 0;
      const miss = poses.findIndex((p, i) => p.shown && s.hits[i] === 0 && s.misses[i] < 3);
      title(s.round + 1 + '/10    ' + (reveal ? (s.hits.some(Boolean) ? 'RECCS!' : 'A JÉG NYERT') : '−196 °C'));
      poses.forEach((p, i) => {
        const { g, cubes, screen, hand, ice, chips } = tables[i],
          n = s.hits[i],
          cold = s.misses[i] === 3;
        g.visible = p.shown;
        g.position.set(p.x, 0, 2);
        p.node.position.y += 1.46;
        ice.visible = cold;
        hand.position.set(1.02 - u * 0.58, 3.25 - u * (n === 2 ? 2.36 : 1.28), -0.54 + u * 0.58);
        // A kiszabadult kacsa bukfenc után a legközelebbi ügyetlen fején landol.
        const target = poses.reduce((best, other, j) => (!other.shown || s.hits[j] || Math.abs(other.x - p.x) > 3.1 ? best : j), -1);
        cubes.forEach(({ group, prize }, j) => {
          const freed = reveal && s.t >= 0.15 && n >= 2 - j;
          group.visible = !freed;
          if (prize.parent !== (freed ? g : group)) (freed ? g : group).add(prize);
          const a = freed ? clamp01((s.t - 0.15) / 0.82) : 0;
          const duck = j === 1;
          const dest = duck && target >= 0 ? poses[target].x - p.x : 0;
          if (freed) {
            prize.position.set(dest * smooth(a), 0.9 + j * 0.88 + (duck ? 1.98 : -0.22) * a + 9 * a * (1 - a), duck ? -2.65 * a : 0.72 * a);
            prize.rotation.z = duck ? Math.PI * 2 * smooth(a) : a * 5;
          } else {
            prize.position.set(0, 0, 0);
            prize.rotation.z = 0;
          }
        });
        chips.forEach((c, j) => {
          const a = clamp01((s.t - 0.15) / 0.73);
          c.visible = !!n && a > 0 && a < 1;
          c.position.set((j % 2 ? 1 : -1) * a * (0.6 + j * 0.116), 1.6 + 6 * a * (1 - a) - 1.4 * a, 0.16 * j + a);
          c.rotation.set(j, a * 8, j + a * 4);
          c.scale.setScalar(1 - a * a);
        });
        const hat = reveal && !n && poses.some((q, j) => q.shown && s.hits[j] > 0 && Math.abs(q.x - p.x) < 3.1);
        p.node.rotation.y = reveal && n && miss >= 0 ? 0.48 * Math.sign(poses[miss].x - p.x) : 0;
        p.clip = hat && s.t > 0.89 ? 'Dizzy' : cold ? 'Fear' : reveal ? (n === 2 ? 'Win' : n ? 'Laugh' : 'Hit') : null;
        screen(
          hat && s.t > 0.89 ? 'HÁP!' : cold ? 'JÉG!' : reveal ? '+' + n : 'HIBA  ' + s.misses[i] + '/3',
          cold ? blue : reveal && n ? mint : white
        );
      });
    },
  };
}
