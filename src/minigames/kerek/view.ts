import { Group } from 'three';
import { smooth } from '../kozos.ts';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, gauge, ink, put, rim, white, splash, pulse } from '../asztal.ts';
import type { View } from '../view.ts';
import type { KerekState } from './rules.ts';
export async function loadKerek(): Promise<View<KerekState>> {
  const lab = await bench('kerek', 29, 0.8, 41),
    { root } = lab;
  box(root, white, 0, -0.39, 0, 25.22, 0.71, 15.78, 0.42);
  box(root, '#416877', 0, -0.12, 0, 24.7, 0.32, 15.25, 0.25);
  for (let j = 0; j < 24; j++)
    for (const d of [0, 1]) box(root, (j + d) % 2 ? ink : white, 10.05 + 0.6 * d, 0.07, (j - 11.5) * 0.62, 0.6, 0.03, 0.62, 0);
  for (let i = -3; i <= 3; i++) {
    for (const z of [-7.34, 7.34]) box(root, white, i * 2.5, 0.075, z, 0.11, 0.025, 0.42);
  }
  const title = gauge(root, 0, 2.26, -8.25, 7.6, 1.18, 30);
  const wheels = COLORS.map((color) => {
    const wheel = put(root, new Group()),
      cage = put(wheel, new Group());
    for (const s of [-1, 1]) {
      rim(cage, s === 1 ? color : white, 0, 0, s * 0.69, 1.54, 0.12);
      rim(cage, s === 1 ? white : blue, 0, 0, s * 0.69, 1.68, 0.04);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      box(cage, j % 3 ? white : color, 1.54 * Math.cos(a), 1.54 * Math.sin(a), 0, 0.14, 0.22, 1.42, 0.06).rotation.z = a;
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
    const clock = gauge(timer, 0, 0.39, 0, 4.12, 1.15, 41);
    const stripe = box(lane, color, 0, 0.065, 0, 1, 0.022, 0.28);
    const streaks = [-1, 0, 1].map((j) => box(wheel, j ? white : color, 0, 0.47 * j, 0, 1, 0.068, 0.07));
    const confetti = splash(lane, color, 12);
    return {
      wheel,
      cage,
      lane,
      timer,
      clock,
      stars,
      stripe,
      streaks,
      confetti,
      steps: 0,
      round: -1,
      flip: 0,
      until: 0,
      finish: -1,
      speed: 0,
    };
  });
  return {
    ...lab,
    reset() {
      for (const w of wheels) w.round = -1;
    },
    update(s, { poses, dt, time }) {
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
      const count = poses.filter((p) => p.shown).length;
      const size = count > 4 ? 0.76 : count > 2 ? 0.98 : 1.16;
      const best = Math.max(...s.runners.map(([n], i) => (poses[i].shown ? n : 0)));
      poses.forEach((p, i) => {
        const w = wheels[i],
          { wheel, cage, lane, timer, clock, stars, stripe, streaks, confetti } = w;
        wheel.visible = lane.visible = p.shown;
        if (!p.shown) return;
        const [n, at, , until] = s.runners[i];
        if (w.round !== s.round) {
          Object.assign(w, { round: s.round, steps: n, until: 0, flip: -1, finish: -1, speed: 0 });
        }
        // A 250 ms-onként kapott lépésekből folyamatos gördülés lesz, előre nem találunk ki lépést.
        const old = w.steps;
        w.steps += (n - old) * (1 - Math.exp(-dt * (photo ? 21 : 8.8)));
        w.speed += (Math.min(1, (w.steps - old) / Math.max(0.001, dt * 5)) - w.speed) * (1 - Math.exp(-dt * 12));
        if (until > w.until && until > s.t * 1000 && !photo) {
          w.flip = time;
          w.until = until;
        }
        if (n === 80 && w.finish < 0) w.finish = time;
        const spin = w.flip >= 0 && time - w.flip < 0.6;
        const running = !photo && n < 80 && n > 0 && s.t * 1000 - at < 620;
        const win = n === 80 ? at === lead : !times.length && n === best && n > 0;
        const delta = n === 80 ? at - lead : 0;
        const x = -10 + w.steps * 0.25;
        const z = p.z * (count <= 2 ? 1.52 : count === 3 ? 1.17 : 1);
        lane.position.z = z;
        stripe.scale.x = Math.max(0.001, x + 10);
        stripe.position.x = (x - 10) / 2;
        const hop = w.finish >= 0 ? pulse(time - w.finish, 0, 0.33) : 0;
        const land = s.phase === 'count' ? 1 - smooth((-s.t - 2.25) / 0.66) : 1;
        wheel.scale.setScalar(size);
        p.node.scale.multiplyScalar(size);
        const y = 0.06 + 1.72 * size + 0.38 * hop + (1 - land) * 5;
        wheel.position.set(x, y, z);
        p.node.position.set(x, y - 1.42 * size, z);
        confetti(w.finish < 0 ? -1 : time - w.finish, 10, 1.35, 0, 1.32);
        streaks.forEach((v, j) => {
          const u = (time * 3 + j * 0.34) % 1;
          v.visible = running && w.steps > 4;
          v.position.x = -1.52 - u * 0.84;
          v.scale.x = Math.max(0.01, w.speed) * (0.66 + Math.sin(Math.PI * u) * 0.55);
        });
        stars.forEach((star, j) => {
          star.visible = spin;
          const a = s.t * 16 + (j * 2 * Math.PI) / 3;
          star.position.set(Math.sin(a) * 1.62, 1.66 + 0.32 * Math.cos(a), 0.94);
          star.rotation.z = a;
        });
        const a = spin ? -Math.PI * 2 * smooth((time - w.flip) / 0.6) : 0;
        cage.rotation.z = -(x + 10) / (1.65 * size) + a;
        const turn = photo ? smooth(s.t / 0.36) : w.finish >= 0 ? smooth((time - w.finish) / 0.34) : 0;
        const lean = running ? -0.16 - 0.068 * Math.sin(w.steps * Math.PI) : 0;
        p.node.rotation.set(0, 1.14 * (1 - turn) + (win ? -0.5 : 0.16) * turn, a + lean, 'ZXY');
        if (spin) p.node.position.set(x + size * 1.42 * Math.sin(a), y - size * 1.42 * Math.cos(a), z);
        p.clip = spin
          ? 'Dizzy'
          : photo && n === 80 && !win
            ? delta <= 300
              ? 'Hit'
              : 'Sad'
            : n === 80 || (photo && win)
              ? 'Win'
              : photo
                ? 'Sad'
                : running
                  ? 'Run'
                  : null;
        clock(photo ? (n === 80 ? (delta ? '+' + delta + ' ms' : (at / 1000).toFixed(3) + ' mp') : n + ' / 80') : '', COLORS[i]);
        timer.position.x = x < -4 ? -1 : -7.2;
        timer.scale.setScalar(0.02 + 0.98 * smooth((s.t - 0.06) / 0.22));
        timer.visible = photo;
      });
    },
  };
}
