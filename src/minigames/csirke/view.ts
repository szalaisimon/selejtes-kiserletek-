import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, cap, gauge, ink, oval, put, rim, white, splash, pulse } from '../asztal.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import type { CsirkeState } from './rules.ts';
import { flight, windText, optimum } from './flight.ts';

function chicken(parent: Group, color: string) {
  const bird = put(parent, new Group());
  oval(bird, white, 0, 0.79, 0, 0.92, 0.72, 0.68);
  const head = put(bird, new Group(), 0.49, 1.42, 0);
  oval(head, white, 0, 0, 0, 0.57);
  oval(head, '#e49c88', 0.36, -0.37, 0, 0.16, 0.24, 0.135);
  oval(head, '#ffe0a2', 0.49, -0.11, 0, 0.38, 0.16, 0.27);
  const wings = [];
  for (const d of [-1, 1]) {
    oval(head, ink, 0.19, 0.12, d * 0.51, 0.133);
    oval(head, white, 0.23, 0.155, d * 0.63, 0.045);
    const wing = put(bird, new Group(), 0.1, 1, d * 0.52);
    oval(wing, color, -0.14, -0.12, d * 0.14, 0.55, 0.37, 0.16);
    for (let i = 0; i < 3; i++) oval(wing, color, -0.45 + i * 0.22, -0.34, d * 0.15, 0.18, 0.23, 0.12).rotation.z = -0.42;
    wings.push(wing);
    box(head, ink, 0.2, 0.31, d * 0.42, 0.36, 0.078, 0.12, 0.03).rotation.z = -0.42;
  }
  for (let j = 0; j < 3; j++) {
    oval(head, '#ffb39e', -0.33 + 0.23 * j, 0.5, 0, 0.16, 0.18 + j * 0.03, 0.14);
    oval(bird, white, -0.8, 1.06, 0.15 * (j - 1), 0.23, 0.57, 0.17).rotation.z = 0.42 + j * 0.34;
  }
  const feet = [-1, 1].map((s) => oval(bird, '#ffce94', s * 0.22, 0.12, s * 0.16, 0.28, 0.13, 0.17));
  return { bird, head, feet, wings };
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
  const status = gauge(root, 4.68, 4.28, -7, 8.15, 1.4, 22);
  for (const r of [0.88, 1.47]) rim(root, blue, -7, 4.1, -6.59, r, 0.05);
  for (let i = 0; i < 4; i++) box(root, white, -7, 4.1, -6.59, 0.095, 4.14, 0.085).rotation.z = (i * Math.PI) / 4;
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
    const line = box(g, color, 0, 0.084, 0, 1, 0.04, 0.14);
    const dots = Array.from({ length: 15 }, () => oval(g, color, 0, 0, 0, 0.085));
    const trail = Array.from({ length: 7 }, () => oval(g, color, 0, 0, 0, 0.14));
    return { g, hammer, flag, distance, mark, line, dots, trail, angle: 45, puff: splash(g, '#ffe5ac'), ...chicken(g, color) };
  });
  return {
    ...lab,
    reset() {
      for (const lane of lanes) lane.angle = 45;
    },
    update(s, { poses, time, dt }) {
      const small = poses.filter((p) => p.shown).length >= 5;
      const reveal = s.phase === 'reveal';
      const landed = s.distances.filter((d, i) => d >= 0 && poses[i].shown);
      const short = Math.min(...landed),
        longest = Math.max(...landed);
      const revenge = reveal && s.t > 4.5 && short < longest;
      fan.rotation.z -= dt * s.wind;
      ribbon.forEach((v, j) => {
        const direction = Math.atan2(-4, s.wind) + 0.4 * Math.cos(j * 0.72 - time * 9) * Math.min(1, Math.abs(s.wind) / 5);
        const prev = ribbon[j - 1]?.position;
        v.position.set((prev?.x ?? -7) + Math.cos(direction) * 0.36, (prev?.y ?? 4.1) + Math.sin(direction) * 0.36, -6.43);
        v.rotation.z = direction;
      });
      status(
        reveal && s.t >= 3.37
          ? 'IDEÁLIS SZÖG   ' + optimum(s.wind) + '°'
          : windText(s.wind) + (s.phase === 'active' ? '   ·   ' + Math.max(0, 7 - Math.floor(s.t)) + ' mp' : '')
      );

      poses.forEach((p, i) => {
        const lane = lanes[i],
          { g, hammer, flag, distance, bird, head, feet, wings, mark, dots, line, trail, puff } = lane;
        g.visible = p.shown;
        if (!p.shown) return;
        g.position.z = p.z;
        const d = s.distances[i],
          a = s.angles[i];
        lane.angle += (a - lane.angle) * (1 - Math.exp(-dt * 13));
        const f = flight(a, s.wind);
        const t = reveal && d >= 0 ? s.t - 0.34 : -1,
          u = Math.max(0, Math.min(f.duration, t));
        const landedAt = t - f.duration,
          flying = t > 0 && landedAt < 0;
        const offended = d === short && short < longest,
          winner = d === longest && d > short;
        const walk = offended ? smooth((t - 3.24) / 1.63) : 0;
        const turn = offended ? smooth((t - 3) / 0.33) : smooth((landedAt - 0.36) / 0.5) * 0.51;
        const peck = offended ? pulse(t, 4.87, 0.36) : 0;
        const kick = offended ? pulse(t, 5, 0.42) : 0;
        const march = Math.sin(Math.PI * walk);
        const leap = winner ? pulse(t, 3.54, 0.59) + pulse(t, 4.22, 0.54) : 0;
        const bounce = pulse(landedAt, 0.082, 0.32) + 0.37 * pulse(landedAt, 0.4, 0.19);
        const squash = pulse(landedAt, 0, 0.14) + 0.46 * pulse(landedAt, 0.35, 0.114);
        const eject = s.phase === 'active' ? smooth((s.t - 0.048 * i) / 0.54) : reveal ? 1 : 0;
        const launch = reveal && d >= 0 ? pulse(s.t, 0.02, 0.22) : 0;
        const x = -9.5 + Math.max(0, f.x(u)) * 0.21 * (1 - walk);
        const base = (small ? 0.76 : 0.98) * eject;
        bird.scale.set(base * (1 + 0.25 * squash), base * (1 - 0.39 * squash + 0.13 * bounce - 0.21 * launch), base);
        bird.position.set(
          x - (1 - eject) * 2.1 - peck * 0.49,
          0.1 +
            0.64 * peck +
            f.y(u) * 0.21 +
            3.8 * eject * (1 - eject) +
            Math.abs(Math.sin(t * 24)) * 0.21 * march +
            0.51 * bounce +
            leap * 0.58,
          0
        );
        const pitch = flying
          ? Math.atan2(30 * Math.sin((a * Math.PI) / 180) - 20 * u, Math.abs(30 * Math.cos((a * Math.PI) / 180) + s.wind * u)) *
            0.52
          : 0;
        bird.rotation.set(0, -turn * Math.PI, pitch - 0.22 * march - 0.31 * peck + 0.055 * Math.sin(time * 5 + i), 'YXZ');
        head.rotation.z = peck * -0.73 + 0.12 * Math.sin(time * 7 + i) + 0.19 * leap;
        head.position.x = 0.49 + 0.13 * Math.sin(time * 20) * march + 0.24 * peck;
        wings.forEach((v, j) => {
          v.rotation.x = (j ? 1 : -1) * (0.24 + Math.sin(time * 25 + i) * (flying || leap ? 1.15 : 0.15 + march * 0.46));
        });
        feet.forEach((foot, j) => {
          const step = (j ? 1 : -1) * march;
          foot.position.x = (j ? 1 : -1) * 0.22 + step * Math.sin(t * 24) * 0.35;
          foot.position.y = 0.12 + Math.max(0, step * Math.cos(t * 24)) * 0.22;
        });
        // Az ütő, a tollak és a csirke ugyanabban a pillanatban találkoznak.
        const swing = smooth((t + 0.15) / 0.15) * (1 - smooth((t - 0.05) / 0.4));
        hammer.rotation.z = 0.53 - 0.006 * lane.angle + 0.51 * launch - 1.66 * swing;
        hammer.scale.setScalar(1 - 0.39 * smooth((t - 0.09) / 0.51));
        puff(t, -9.6, 0.92, 0.4, 1.1);
        p.node.scale.multiplyScalar(small ? 0.79 : 0.94);
        p.node.position.x += 0.26 - 0.51 * kick;
        p.node.rotation.set(0, 0.84 - 0.55 * smooth((t - 3.1) / 0.4), 0.15 * launch - 0.26 * swing + 0.46 * kick);
        p.clip =
          offended && revenge
            ? kick > 0.22
              ? 'Hit'
              : t > 5.23
                ? 'Dizzy'
                : 'Fear'
            : winner && t > 3
              ? 'Win'
              : t > 4
                ? 'Laugh'
                : flying
                  ? 'Wave'
                  : null;
        // A színes célpont a telefonon látható, széllel számolt ív végéig ér.
        const preview = flight(lane.angle, s.wind);
        dots.forEach((v, j) => {
          const at = ((j + 1) / dots.length) * preview.duration;
          const target = j === dots.length - 1;
          v.visible = eject === 1 && !reveal && (target || preview.x(at) > 1.6);
          v.position.set(-9.5 + Math.max(0, preview.x(at)) * 0.21, 0.15 + preview.y(at) * 0.21, 0);
          v.scale.setScalar(target ? 0.22 + 0.04 * Math.sin(time * 8) : 0.079);
        });
        trail.forEach((v, j) => {
          const at = t - 0.045 * (j + 1);
          v.visible = at > 0 && at < f.duration;
          if (v.visible) {
            v.position.set(-9.5 + Math.max(0, f.x(at)) * 0.21, 0.92 + f.y(at) * 0.21, 0);
            v.scale.setScalar(0.132 - j * 0.014);
          }
        });
        line.visible = reveal && t > 0;
        line.position.x = -9.5 + Math.max(0, f.x(u)) * 0.105;
        line.scale.x = Math.max(0.001, f.x(u) * 0.21);
        flag.visible = mark.visible = landedAt >= 0;
        if (flag.visible) {
          mark.position.x = -9.5 + d * 0.21;
          flag.position.x = mark.position.x + (d < 21 ? 3.14 : -3.14);
          flag.scale.setScalar(smooth(landedAt / 0.17) + 0.08 * pulse(landedAt, 0.11, 0.21));
          distance(a + '°  ·  ' + d.toFixed(1) + ' m', COLORS[i]);
        }
      });
    },
  };
}
