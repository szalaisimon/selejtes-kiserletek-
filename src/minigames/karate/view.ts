import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, gauge, ink, mint, oval, put, rim, white, pulse } from '../asztal.ts';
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
  const cracks = put(group, new Group(), 0, 0, 0.802);
  for (let i = 0; i < 5; i++) {
    box(cracks, '#3779a4', (i % 2) * 0.12, 0.34 - i * 0.17, 0, 0.055, 0.27, 0.03, 0.01).rotation.z = i % 2 ? 0.54 : -0.54;
  }
  return { group, prize, cracks };
}
export async function loadKarate(): Promise<View<KarateState>> {
  const lab = await bench('karate', 21, 1.8, 18),
    { root } = lab;
  box(root, white, 0, 0.73, -1.15, 18, 1.46, 3.8, 0.38);
  box(root, blue, 0, 1.38, -1.15, 17.92, 0.17, 3.78);
  const title = gauge(root, 0, 5.05, -3.6, 6.2, 1.15, 10);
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
    const sleeve = Array.from({ length: 7 }, (_, i) => oval(g, i % 2 ? white : blue, 0, 0, 0, 0.22));
    return { g, cubes, screen, hand, ice, chips, sleeve };
  });
  return {
    ...lab,
    update(s, { poses, time }) {
      const reveal = s.phase === 'reveal',
        t = reveal ? s.t : -1;
      const miss = poses.findIndex((p, i) => p.shown && !s.hits[i]);
      const targets = poses.map((p, i) =>
        !p.shown || !s.hits[i] ? -1 : poses.findIndex((q, j) => q.shown && !s.hits[j] && Math.abs(q.x - p.x) < 3.1)
      );
      title(
        s.round +
          1 +
          '/10    ' +
          (t >= 0.26
            ? s.hits.some(Boolean)
              ? 'RECCS!'
              : 'A JÉG NYERT'
            : s.phase === 'active'
              ? '−196 °C    ' + Math.max(0, 3 - Math.floor(s.t)) + ' mp'
              : '−196 °C')
      );
      poses.forEach((p, i) => {
        const { g, cubes, screen, hand, ice, chips, sleeve } = tables[i];
        g.visible = p.shown;
        if (!p.shown) return;
        g.position.set(p.x, 0, 2);
        const n = s.hits[i],
          cold = s.misses[i] === 3,
          old = cold && !s.frozenNow[i];
        const hat = targets.includes(i),
          bonk = hat ? pulse(t, 1.04, 0.23) : 0;
        const wind = old ? 0 : pulse(t, 0, 0.22),
          hit = old ? 0 : smooth((t - 0.14) / 0.12) * (1 - smooth((t - 0.41) / 0.44));
        const iceSize = old ? 1 : cold ? smooth((t - 0.4) / 0.27) + 0.14 * pulse(t, 0.57, 0.2) : 0;
        const depth = n ? smooth((t - 0.26) / 0.095) * 0.88 + (n === 2 ? smooth((t - 0.355) / 0.09) * 0.8 : 0) : 0;
        const recoil = !old && !n ? pulse(t, 0.26, 0.24) : 0;
        p.node.position.y += 1.46;
        p.node.scale.y *= 1 + 0.06 * wind - 0.16 * hit - 0.15 * bonk;
        p.node.rotation.z = 0.12 * wind - 0.18 * hit + 0.22 * recoil;
        p.node.rotation.y = n && miss >= 0 ? 0.55 * Math.sign(poses[miss].x - p.x) * smooth((t - 0.44) / 0.5) : 0;
        p.clip = bonk
          ? 'Hit'
          : hat && t > 1.16
            ? 'Dizzy'
            : old || iceSize
              ? 'Fear'
              : t < 0.26
                ? null
                : n === 2
                  ? 'Win'
                  : n
                    ? 'Laugh'
                    : t < 0.68
                      ? 'Hit'
                      : 'Sad';
        ice.visible = iceSize > 0;
        ice.scale.setScalar(iceSize);
        hand.position.set(
          1.02 - 0.94 * hit + 0.06 * wind,
          3.32 + 0.54 * wind - (0.7 + depth) * hit + 0.5 * recoil + 0.06 * Math.sin(time * 5 + i) - 0.54 * iceSize,
          -0.9 + 0.9 * hit - 0.4 * wind
        );
        hand.rotation.z = 0.1 - 0.29 * wind - 0.29 * hit + 0.5 * recoil - 0.55 * iceSize;
        hand.scale.setScalar(1 + 0.2 * hit);
        sleeve.forEach((v, j) => {
          const a = j / 7;
          v.position.set(
            0.66 + (hand.position.x - 0.66) * a + 0.38 * Math.sin(a * Math.PI),
            2.6 + (hand.position.y - 2.6) * a + 0.19 * Math.sin(Math.PI * a),
            -2.47 + (hand.position.z + 2.47) * a
          );
          v.scale.z = 0.22 + hit * 0.082;
        });
        cubes.forEach(({ group, prize, cracks }, j) => {
          const duck = j === 1,
            impact = duck ? 0.26 : 0.355;
          const freed = t >= impact && n >= 2 - j;
          group.visible = !freed;
          group.position.y = 0.9 + j * 0.88 - 0.09 * pulse(t, impact, 0.16);
          group.rotation.z = duck && !n ? 0.08 * pulse(t, 0.26, 0.24) : 0;
          group.scale.y = s.phase === 'count' ? smooth((s.t + 3 - j * 0.17) / 0.32) : 1;
          cracks.visible = !old && t > 0.25 && (duck || n > 0);
          if (prize.parent !== (freed ? g : group)) (freed ? g : group).add(prize);
          const a = freed ? clamp01((t - impact) / 0.8) : 0;
          const target = targets[i];
          const extra = target >= 0 && targets.indexOf(target) !== i;
          const dest = duck && target >= 0 ? poses[target].x - p.x : 0;
          const bounce = pulse(t, 1.06, 0.22);
          prize.position.set(
            dest * smooth(a),
            freed ? 0.9 + j * 0.88 + (duck ? (extra ? 2.54 : 1.98) : -0.15) * a + 7.6 * a * (1 - a) + 0.16 * bounce : 0,
            duck ? -2.65 * a : 0.65 * a
          );
          prize.rotation.z = duck ? Math.PI * 2 * smooth(a) + bounce * 0.26 : a * 5;
          prize.scale.setScalar(1 - 0.15 * bounce);
        });
        chips.forEach((c, j) => {
          const bottom = n === 2 && j % 2 === 0;
          const a = clamp01((t - (bottom ? 0.355 : 0.26)) / (0.52 + j * 0.028));
          c.visible = !!n && a > 0 && a < 1;
          c.position.set(
            (j % 2 ? 1 : -1) * (0.18 + j * 0.09 + a * 0.83),
            (bottom ? 0.94 : 1.81) + (5 + j * 0.29) * a * (1 - a) - 1.4 * a,
            0.16 * (j % 4) + a * 1.16
          );
          c.rotation.set(j, a * 8, j + a * 4);
          c.scale.setScalar(1 - a * a);
        });
        screen(
          hat && t >= 1.06
            ? 'HÁP!'
            : old || iceSize
              ? 'JÉG!'
              : t >= 0.27
                ? n
                  ? '+' + n
                  : 'AU!'
                : 'HIBA  ' + (s.misses[i] - (reveal && !old && !n ? 1 : 0)) + '/3',
          cold ? blue : reveal && n ? mint : white
        );
      });
    },
  };
}
