import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { bench, blue, box, cap, gauge, ink, mint, oval, put, white, splash, pulse, rim } from '../asztal.ts';
import { smooth } from '../kozos.ts';
import { glow } from '../premium.ts';
import type { View } from '../view.ts';
import type { MosodaState } from './rules.ts';
import { initial, percent, stains, vehicles, wave } from './state.ts';

function basin(root: Group, color: string) {
  const g = put(root, new Group());
  box(g, white, 0, 0.24, 0, 6.17, 0.54, 4.35, 0.27);
  box(g, '#7fcbdc', 0, 0.47, 0, 5.72, 0.24, 3.8, 0.12);
  box(g, color, 0, 0.23, 1.97, 5.64, 0.18, 0.55);
  const screen = gauge(g, 0.9, 0.54, 2.1, 2.04, 0.91, 26);
  const car = put(g, new Group(), 0, 1.41, -0.18);
  car.scale.setScalar(0.87);
  car.position.x = 0.42;
  car.rotation.x = -0.48;
  box(g, white, -2.44, 0.38, -2.05, 1.12, 0.76, 1.12);
  box(g, color, -2.44, 0.74, -2.05, 1, 0.09, 1);
  const bodies = [white, '#ffb7a4', '#bbdaef'].map((paint, r) => {
    const model = put(car, new Group());
    box(model, paint, 0, -0.17, 0, 4.83, 1.07, 1.22, 0.29);
    box(model, paint, r === 2 ? 0 : -0.5, 0.57, 0, r === 2 ? 2.54 : 3.72, 1.38, 1.21, 0.21);
    box(model, ink, 0.55, 0.72, 0.6, 1.14, 0.72, 0.09, 0.04);
    if (r < 2) box(model, blue, 0.58, 1.36, 0, 0.67, 0.29, 0.62, 0.12);
    if (r === 0) {
      box(model, '#ea9884', -1.09, 0.61, 0.63, 0.24, 0.89, 0.06);
      box(model, '#ea9884', -1.09, 0.61, 0.63, 0.89, 0.24, 0.06);
    } else if (r === 1) {
      for (const y of [0.39, 0.99]) box(model, white, -1.2, y, 0.66, 1.86, 0.1, 0.09);
      for (let j = 0; j < 5; j++) box(model, white, -1.97 + j * 0.38, 0.7, 0.66, 0.08, 0.61, 0.09);
    } else box(model, ink, -0.63, 0.69, 0.61, 0.87, 0.7, 0.08);
    box(model, '#fff5b4', 2.18, -0.02, 0.617, 0.38, 0.28, 0.1);
    box(model, blue, 0, -0.69, 0, 4.59, 0.13, 1.29, 0.06);
    return model;
  });
  box(car, color, 0, -0.22, 0.6, 4.69, 0.2, 0.11);
  for (const d of [-1, 1]) {
    cap(car, ink, d * 1.41, -0.66, 0.44, 0.51, 0.5);
    cap(car, white, d * 1.41, -0.66, 0.71, 0.26, 0.04);
  }
  const spots = stains.map(([x, y], j) => {
    const stain = put(car, new Group(), (x - 50) * 0.052, (53 - y) * 0.051, 0.91);
    const mud = oval(stain, j === 12 ? '#fffbd9' : '#90674b', 0, 0, 0, 0.43, 0.33, 0.15);
    const goo = oval(stain, '#98df69', 0, 0, 0, 0.42, 0.4, 0.21);
    const halo = glow(stain, '#bfff73', 1.33);
    halo.position.z = 0.19;
    oval(stain, white, -0.13, 0.14, 0.19, 0.09, 0.045, 0.03).rotation.z = 0.46;
    return { stain, mud, goo, halo, left: -1, changed: -5 };
  });
  const spray = Array.from({ length: 11 }, () => oval(g, '#d7faff', 0, 0, 0, 0.075, 0.12, 0.08));
  const foam = put(g, new Group());
  for (let j = 0; j < 7; j++) {
    const a = 2.4 * j;
    oval(foam, j % 2 ? white : '#cbf3f8', Math.cos(a) * 0.46, j * 0.096, Math.sin(a) * 0.39, 0.43 - j * 0.027);
  }
  const splat = oval(g, '#fffbd9', 0, 0, 0, 0.21, 0.34, 0.21);
  const hose = put(g, new Group(), -2.03, 1.74, -1.54);
  cap(hose, ink, 0, 0, 0, 0.2, 0.56);
  cap(hose, color, 0, 0, 0.29, 0.26, 0.23);
  rim(hose, white, 0, 0, 0.4, 0.21, 0.045);
  for (const d of [-1, 1]) {
    box(g, white, d * 2.88, 0.59, 0, 0.33, 0.36, 3.98);
    box(g, white, 0, 0.57, d * 1.89, 5.63, 0.32, 0.27);
  }
  const glints = [-1, 1].map((d) => {
    const v = put(car, new Group(), d * 1.84, 0.17, 0.81);
    for (const a of [0, Math.PI / 2]) oval(v, white, 0, 0, 0, 0.071, 0.48, 0.06).rotation.z = a;
    return v;
  });
  return {
    g,
    bodies,
    spots,
    spray,
    screen,
    car,
    foam,
    splat,
    hose,
    glints,
    burst: splash(g, '#b4eafc'),
    targetX: 50,
    targetY: 80,
    last: -1,
    until: -1,
    round: -1,
  };
}
export async function loadMosoda(): Promise<View<MosodaState>> {
  const lab = await bench('mosoda', 23, 1, 33),
    { root } = lab;
  const title = gauge(root, 0, 2.84, -6.8, 6.52, 1, 28);
  const sinks = COLORS.map((c) => basin(root, c));
  const pigeon = put(root, new Group());
  oval(pigeon, '#97aebb', 0, 0, 0, 0.95, 0.66, 0.61);
  oval(pigeon, '#6b8998', 0.59, 0.66, 0, 0.55);
  oval(pigeon, white, 0.81, 0.76, 0.44, 0.17);
  oval(pigeon, ink, 0.86, 0.75, 0.55, 0.1);
  oval(pigeon, '#fbd699', 1.14, 0.59, 0, 0.36, 0.15, 0.23);
  for (let j = 0; j < 3; j++) oval(pigeon, '#708995', -1, 0.22, 0.21 * (j - 1), 0.6, 0.12, 0.17).rotation.z = -0.42;
  for (const d of [-1, 1]) oval(pigeon, '#ffa384', -0.34, -0.53, 0.26 * d, 0.31, 0.112, 0.104);
  const wings = [-1, 1].map((s) => oval(pigeon, '#c9dae5', -0.14, 0.13, s * 0.63, 0.59, 0.19, 0.92));
  return {
    ...lab,
    reset() {
      for (const sink of sinks) sink.round = -1;
    },
    update(s, { poses, time, dt }) {
      const ms = s.phase === 'reveal' ? 12000 : Math.min(12000, Math.max(0, 1000 * s.t)),
        start = initial(s.round);
      const reveal = s.phase === 'reveal';
      const results = s.wash.map((v, i) => (poses[i].shown ? percent(v.slice(3), s.round) : 101));
      const worst = Math.min(...results);
      const allClean = worst === 100;
      title(
        reveal
          ? allClean
            ? 'PATYOLAT!'
            : 'ÖBLÍTÉS'
          : wave(ms) || vehicles[s.round] + '   ·   ' + Math.ceil((12000 - ms) / 1000) + ' mp'
      );
      pigeon.visible = ms > 7100 && ms < 9100;
      pigeon.position.set((ms - 8000) * 0.014, 5 + 0.16 * Math.sin(time * 16), 1.35);
      pigeon.rotation.z = 0.15 - 0.32 * pulse(ms, 7500, 430);
      wings.forEach((v, j) => (v.rotation.x = (j ? 1 : -1) * Math.sin(time * 16)));
      poses.forEach((p, i) => {
        const sink = sinks[i],
          { g, bodies, spots, spray, screen, car, foam, splat, hose, glints, burst } = sink,
          v = s.wash[i],
          dirt = v.slice(3);
        g.visible = p.shown;
        if (!p.shown) return;
        if (sink.round !== s.round) {
          Object.assign(sink, { round: s.round, targetX: 50, targetY: 80, last: -1, until: -1 });
          for (const spot of spots) {
            spot.left = -1;
            spot.changed = -5;
          }
        }
        if (sink.last !== v[0] && v[0] > 0) sink.until = time + 0.57;
        sink.last = v[0];
        sink.targetX += (v[1] - sink.targetX) * (1 - Math.exp(-dt * 15));
        sink.targetY += (v[2] - sink.targetY) * (1 - Math.exp(-dt * 15));
        hose.rotation.y = 0.72 + (sink.targetX - 50) * 0.011;
        g.position.set(p.x, 0, p.z + 2.15);
        p.node.scale.multiplyScalar(0.81);
        p.node.position.set(p.x - 2.44, 0.75, p.z + 0.1);
        bodies.forEach((v, j) => (v.visible = j === s.round));
        const clean = percent(dirt, s.round);
        const rinse = reveal && !allClean && clean === worst;
        const a = smooth((ms - 7630) / 370);
        splat.visible = a > 0 && a < 1;
        splat.position.set(-5.4 * (1 - a) + 0.4 * a - p.x * (1 - a), 5 - 3.23 * a * a, (1 - a) * (-p.z - 0.8) + 0.61 * a);
        const jolt = Math.sin(smooth((ms - 8000) / 360) * Math.PI);
        car.rotation.z = -0.13 * jolt;
        car.position.y = 1.41 + 0.21 * jolt;
        const wash = smooth((s.t - 0.29) / 0.43);
        const recoil = rinse ? pulse(s.t, 0.31, 0.38) : 0;
        p.node.rotation.set(0, rinse ? 0 : 0.63 + 0.2 * Math.sin(time * 2 + i), 0.29 * recoil);
        p.node.scale.y *= 1 - 0.19 * recoil;
        glints.forEach((v, j) => {
          v.visible = clean === 100;
          v.rotation.z = time * 3;
          v.scale.setScalar(0.1 + 0.9 * pulse((time + j * 0.31) % 1, 0, 0.61));
        });
        burst(rinse ? s.t - 0.33 : (ms - 8000) / 1000, rinse ? -2.44 : 0.42, rinse ? 2.36 : 1.75, rinse ? -2.05 : 0.75, 0.93);
        foam.visible = rinse;
        foam.scale.setScalar(wash);
        foam.position.set(-2.44, 2.46 - 0.42 * recoil + 0.09 * Math.sin(time * 7), -2.05);
        screen(reveal && clean === 100 ? (v[0] / 1000).toFixed(3) + ' mp' : clean + '%', clean === 100 ? mint : white);
        spots.forEach((spot, j) => {
          const { stain, mud, goo, halo } = spot;
          if (spot.left > dirt[j]) spot.changed = time;
          spot.left = dirt[j];
          const age = time - spot.changed;
          stain.visible = (dirt[j] > 0 || age < 0.23) && ms >= stains[j][2];
          stain.position.y = (53 - stains[j][1]) * 0.051 + (dirt[j] ? 0 : 1.65 * age);
          stain.rotation.z = dirt[j] ? 0 : age * 6;
          mud.visible = start[j] === 1;
          goo.visible = halo.visible = !mud.visible;
          stain.scale.setScalar(
            (0.8 + 0.24 * pulse(ms, stains[j][2], 230)) *
              (0.54 + (0.46 * dirt[j]) / start[j]) *
              (1 + 0.07 * Math.sin(6 * time + j) + pulse(age, 0, 0.18) * 0.37) *
              (dirt[j] ? 1 : 1 - smooth(age / 0.23))
          );
        });
        spray.forEach((drop, j) => {
          const a = (time * 2.9 + j / 11) % 1;
          drop.scale.setScalar(0.09 + 0.048 * Math.sin(Math.PI * a));
          drop.visible = (s.phase === 'active' && time < sink.until) || (rinse && a < s.t * 3);
          if (rinse) {
            drop.position.set(0.42 - 2.86 * a, 1.6 + 5 * a * (1 - a) + 0.88 * a, 0.79 - 2.84 * a);
            return;
          }
          drop.position.set(
            -2.03 * (1 - a) + a * (0.42 + (sink.targetX - 50) * 0.045),
            1.75 + 3 * a * (1 - a) + a * (53 - sink.targetY) * 0.039,
            -1.53 + 2.12 * a
          );
        });
        p.clip = rinse
          ? s.t < 0.31
            ? 'Fear'
            : s.t < 0.67
              ? 'Hit'
              : 'Dizzy'
          : reveal && !allClean
            ? 'Laugh'
            : ms >= 8000 && ms < 8800
              ? 'Fear'
              : clean === 100
                ? 'Win'
                : s.phase === 'reveal'
                  ? 'Sad'
                  : null;
      });
    },
  };
}
