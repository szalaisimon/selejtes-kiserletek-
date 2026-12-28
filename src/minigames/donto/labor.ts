import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, CanvasTexture, SRGBColorSpace, CircleGeometry } from 'three';
import { box, cap, gauge, oval, put, rim, white, ink } from '../asztal.ts';
import { smooth } from '../kozos.ts';
import { lcd } from '../premium.ts';
import { COLORS } from '../../shared/protocol.ts';
import { FINALS, type LayoutId } from '../../shared/dontok.ts';
import { LAYOUTS, TRAPS, rotate } from './layouts.ts';
import type { DontoState } from './state.ts';
import type { View, Shot } from '../view.ts';

const metal = '#7396a9',
  edge = '#c7dce5',
  dark = '#355568';
/** A veszélyjelzés a padlóra van festve, színlátástól függetlenül olvasható. */
function warning() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ffcb99';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = dark;
  c.lineWidth = 15;
  for (let i = -240; i < 480; i += 42) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i - 256, 256);
    c.stroke();
  }
  c.fillStyle = '#ffdeaa';
  c.fillRect(19, 19, 218, 218);
  c.fillStyle = ink;

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  let key = '';
  return {
    material,
    draw(jump: boolean, progress: number) {
      // Minden veszélyes lap ugyanazt az órát használja, egyetlen textúrát frissítünk.
      const step = Math.floor(progress * 40);
      const next = String(jump) + step;
      if (next === key) return;
      key = next;
      c.fillStyle = '#ffdeaa';
      c.fillRect(19, 19, 218, 218);
      c.strokeStyle = dark;
      c.fillStyle = ink;
      c.lineWidth = 12;
      c.beginPath();
      c.arc(128, 128, 88, -Math.PI / 2, Math.PI * (step / 20 - 0.5));
      c.stroke();
      if (jump) {
        c.lineWidth = 19;
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(81, 128);
        c.lineTo(128, 82);
        c.lineTo(175, 128);
        c.moveTo(128, 84);
        c.lineTo(128, 180);
        c.stroke();
      } else {
        c.font = '900 154px Tabla, sans-serif';
        c.textAlign = 'center';
        c.fillText('!', 128, 181);
      }
      map.needsUpdate = true;
    },
  };
}
/** A tálca peremére épített műszerek és a nézőtér minden döntőben ugyanazt jelentik. */
export function lab(id: LayoutId): View<DontoState> {
  const root = new Group(),
    stage = put(root, new Group()),
    { tiles, size, traps, tint, rush } = LAYOUTS[id];
  const dish = id === 'petri',
    ice = id === 'melyhuto',
    spin = id === 'centrifuga',
    high = id === 'polcok';
  const shot: Shot = { x: 0, y: 0.6, z: -0.25, width: 31, height: 17.8, pitch: high ? 39 : 49, fov: 23 };
  const toys: Group[] = [];
  // A peremen minden gépnek saját, mozgó kelléke van, a járható felületen kívül.
  for (const side of [-1, 1]) {
    const g = put(root, new Group(), side * (high ? 9.25 : 9.78), -1.6, high ? -4.1 : 0);
    toys.push(g);
    if (dish) {
      for (let n = 0; n < 3; n++) {
        const bug = put(g, new Group(), Math.cos(n * 4) * 0.83, 0.16 + n * 0.11, (n - 1) * 4.08);
        oval(bug, '#88bd97', 0, 0, 0, 0.91, 0.64, 1.08);
        for (const a of [-1, 1]) {
          oval(bug, white, a * 0.36, 0.5, 0.5, 0.325);
          oval(bug, ink, a * 0.36, 0.66, 0.72, 0.125);
          for (let j = 0; j < 3; j++) oval(bug, '#649d84', a * 0.88, 0, 0.64 * (j - 1), 0.29, 0.13, 0.12);
        }
      }
    } else if (ice) {
      for (let n = 0; n < 6; n++) {
        const cube = box(
          g,
          n % 2 ? '#e1faff' : '#acd9f3',
          Math.sin(n * 2) * 0.79,
          (n % 2) * 0.25,
          n < 3 ? 4.8 + n * 0.8 : -4.8 - (n - 3) * 0.65,
          1.42,
          1.29,
          1.35,
          0.27
        );
        cube.rotation.set(n * 0.59, 0.37, n * 0.82);
      }
      for (const a of [-1, 1])
        for (let n = 0; n < 4; n++) {
          const x = side * (4.81 + 0.89 * n);
          oval(root, '#e1faff', x, -0.08, a * 8, 0.19, 0.28 + n * 0.1, 0.19);
        }
    } else if (high) {
      for (let n = 0; n < 2; n++) {
        const jar = put(g, new Group(), (n - 0.5) * 1.58, 1.37, 0);
        cap(jar, n ? '#d79e6c' : white, 0, 0, 0, 0.72, 2.38).rotation.x = 0;
        cap(jar, n ? white : metal, 0, 1.36, 0, 0.76, 0.46).rotation.x = 0;
        cap(jar, n ? '#ffebc5' : edge, 0, 0.05, 0, 0.73, 1.07).rotation.x = 0;
        for (const a of [0, Math.PI / 2]) box(jar, dark, 0, 0.06, 0.73, 0.61, 0.174, 0.075).rotation.z = a;
      }
    } else if (spin) {
      cap(g, metal, 0, 0, 0, 1.23, 1.76).rotation.x = 0;
      cap(g, white, 0, 1, 0, 1.39, 0.38).rotation.x = 0;
      rim(g, dark, 0, 1.24, 0, 0.93, 0.12).rotation.x = -Math.PI / 2;
      for (let n = 0; n < 4; n++) box(g, metal, 0, 1.2, 0, 1.69, 0.14, 0.12, 0.04).rotation.y = n * 0.78;
    } else {
      for (const a of [-1, 1]) {
        const tool = put(g, new Group(), -side * 2.35, 0.56, a * 5.45);
        tool.rotation.y = -a * side * 0.29;
        if (side === 1) {
          cap(tool, edge, 0, 0, 0, 0.55, 3.8).rotation.set(0, 0, Math.PI / 2);
          for (let n = 0; n < 7; n++) box(tool, dark, n * 0.43 - 1.28, 0.53, 0, 0.085, 0.07, n % 2 ? 0.34 : 0.53);
          box(tool, metal, -2.81, 0, 0, 1.84, 0.086, 0.084);
          for (const x of [1.9, 3.17]) cap(tool, white, x, 0, 0, 0.74, 0.19).rotation.set(0, 0, Math.PI / 2);
          box(tool, white, 2.54, 0, 0, 1.27, 0.56, 0.58);
        } else
          for (const s of [-1, 1]) {
            const half = put(tool, new Group());
            half.rotation.y = s * 0.23;
            box(half, metal, 0, 0, 0, 5, 0.18, 0.31, 0.09);
            rim(half, dark, -2.57, 0, 0, 0.67, 0.14).rotation.x = -Math.PI / 2;
            oval(half, white, 0, 0.14, 0, 0.28, 0.14, 0.28);
          }
      }
    }
  }
  const color = dish ? '#addfb2' : ice ? '#83bacc' : tint;
  box(root, tint, 0, -4, 0, 75, 1, 55);
  for (let i = -5; i <= 5; i++) box(root, white, i * 5.5, -3.45, 0, 0.065, 0.04, 44);
  box(root, white, 0, -3, 0, 25.9, 1.52, 20, 1.12);
  box(root, metal, 0, -2.36, 0, 24.3, 0.77, 18.7, 0.39);
  box(root, color, 0, -2, 0, 23.72, 0.47, 18, 0.3);
  for (const side of [-1, 1]) {
    const x = side * 12.44;
    box(root, white, x, -0.97, 0, 1.45, 2.52, 17.7, 0.58);
    box(root, edge, x, 0.14, 0, 0.86, 0.27, 13, 0.13);
    for (let j = 0; j < 12; j++) box(root, metal, x, 0.284, j * 0.88 - 5, 0.51, 0.048, 0.22, 0.02);
    for (const z of [-7.55, 7.55]) {
      cap(root, dark, x, 0.38, z, 0.43, 0.27).rotation.x = 0;
      box(root, edge, x, 0.53, z, 0.63, 0.03, 0.12, 0.02).rotation.y = 0.58;
    }
    for (let j = 0; j < 3; j++) {
      const gx = side * (14.3 + j * 0.9),
        gz = -4 + j * 2;
      cap(root, edge, gx, -1.47, gz, 0.96, 4.1).rotation.x = 0;
      for (const h of [-2.7, 0.66]) cap(root, white, gx, h, gz, 1.12, 0.51).rotation.x = 0;
      for (let k = 0; k < 4; k++) box(root, metal, gx, k * 0.42 - 1.6, gz + 0.96, k % 2 ? 0.3 : 0.54, 0.08, 0.08);
    }
  }
  box(root, white, 0, 0.53, -8.6, 12.9, 0.94, 2, 0.32);
  box(root, dark, 0, 0.35, -7.59, 12.8, 0.26, 0.1, 0.049);
  for (let j = 0; j < 6; j++) rim(root, edge, (j - 2.5) * 2.12, 1.03, -8.6, 0.72, 0.07).rotation.x = -Math.PI / 2;
  const label = gauge(root, 0, 0.19, 7.83, 7.6, 1.36, 52);
  const sign = gauge(root, -9.51, 1.08, -7.72, 5.2, 1.28, 45);
  const votes = gauge(root, 9.51, 1.08, -7.72, 5.2, 1.28, 45);
  const bubbles = Array.from({ length: 34 }, (_, n) =>
    oval(root, white, Math.sin(n * 12.2) * 10.7, -1.72, 7.2 * Math.cos(n * 4.5), 0.09)
  );
  if (spin) {
    cap(stage, metal, 0, -1.16, 0, 7.98, 1.2).rotation.x = 0;
    for (const r of [7.6, 8]) rim(stage, white, 0, -0.57, 0, r, 0.12).rotation.x = -Math.PI / 2;
    for (let i = 0; i < 32; i++)
      box(
        stage,
        dark,
        7.76 * Math.sin((i * Math.PI) / 16),
        -0.47,
        7.76 * Math.cos((i * Math.PI) / 16),
        0.14,
        0.12,
        0.46,
        0.05
      ).rotation.y = (i * Math.PI) / 16;
  }
  if (high)
    for (let i = 0; i < 3; i++) box(stage, white, 0, 1.2 * i - 1.13, 3.7 * (1 - i), i === 2 ? 15 : 22.42, 0.84, 3.89, 0.3);
  const warn = warning(),
    pads = tiles.map(({ x, y, z }, i) => {
      const tile = put(stage, new Group(), x, y, z);
      if (dish) {
        for (const [h, r, c] of [
          [-0.94, 1.7, metal],
          [-0.49, 1.93, white],
          [-0.23, 1.8, tint],
        ] as const)
          cap(tile, c, 0, h, 0, r, 0.46).rotation.x = 0;
        rim(tile, white, 0, 0, 0, 1.88, 0.119).rotation.x = -Math.PI / 2;
        for (let k = 0; k < 4; k++)
          oval(tile, metal, 1.42 * Math.sin(k * 1.6 + i), 0, 1.42 * Math.cos(k * 1.6 + i), 0.14, 0.032, 0.14);
      } else {
        box(tile, ice ? '#6cadd4' : metal, 0, -0.76, 0, size - 0.04, 0.94, size - 0.04, 0.24);
        box(tile, ice ? '#c5edfa' : white, 0, -0.28, 0, size - 0.04, 0.57, size - 0.04, 0.19);
        box(tile, tint, 0, 0, 0, size - 0.28, 0.045, size - 0.28, 0.07);
        for (const k of [-1, 1]) box(tile, dark, 0, 0.034, k * (size / 2 - 0.28), 0.75, 0.035, 0.086, 0.02);
        if (id === 'mutoasztal')
          for (const a of [0, Math.PI / 2]) box(tile, white, 0, 0.038, 0, 1.11, 0.04, 0.32, 0.02).rotation.y = a;
        if (ice)
          for (let j = 0; j < 3; j++)
            box(tile, white, -0.79 + j * 0.29, 0.04, -0.76, 0.089, 0.02, 0.52 + j * 0.27, 0.01).rotation.y = 0.54;
      }
      const mark = put(
        tile,
        new Mesh(dish ? new CircleGeometry(1.79, 40) : new PlaneGeometry(size - 0.21, size - 0.21), warn.material),
        0,
        0.072,
        0
      );
      mark.rotation.x = -Math.PI / 2;
      const crack = put(tile, new Group());
      if (ice)
        for (let j = 0; j < 5; j++)
          box(crack, ink, (j % 2) * 0.25, 0.08, j * 0.58 - 1.18, 0.096, 0.06, 0.75, 0.03).rotation.y = (j % 2 ? 1 : -1) * 0.52;
      const spring = put(tile, new Group());
      if (traps.includes('spring')) {
        for (let k = 0; k < 4; k++) rim(spring, metal, 0, k * 0.3, 0, 0.64, 0.075).rotation.x = -Math.PI / 2;
        cap(spring, white, 0, 1.13, 0, 1.07, 0.27).rotation.x = 0;
      }
      const jet = put(tile, new Group());
      for (let k = 0; k < 4; k++)
        oval(jet, dish ? '#86bc89' : white, Math.sin(k * 2) * 0.79, k * 0.21, Math.cos(k * 2) * 0.79, 0.32, 0.59, 0.32);
      const cutter = put(tile, new Group());
      cap(cutter, dark, 0, 0, 0, 0.79, 0.19);
      cap(cutter, white, 0, 0, 0.14, 0.56, 0.14);
      cap(cutter, metal, 0, 0, 0.26, 0.19, 0.12);
      for (let j = 0; j < 10; j++)
        box(cutter, metal, 0.78 * Math.sin(j * 0.628), 0.78 * Math.cos(j * 0.628), 0, 0.33, 0.32, 0.16, 0.056).rotation.z =
          -j * 0.628 + 0.45;
      const blade = put(tile, new Group());
      if (traps.includes('blade')) {
        box(blade, dark, 0, 0, 0, 0.18, 2.3, 0.21);
        box(blade, metal, 0, -1.04, 0, 1.27, 0.85, 0.25, 0.18);
        box(blade, white, 0, -1.42, 0, 1.37, 0.19, 0.27, 0.09);
      }
      return { tile, mark, crack, spring, jet, cutter, blade };
    });
  const tags = COLORS.map((color, i) => {
    const panel = lcd(root, 1.36, 1.36, 0, 0, 0, shot.pitch);
    const ring = rim(root, color, 0, 0, 0, 0.76, 0.074);
    ring.rotation.x = -Math.PI / 2;
    return { panel, ring, color, i };
  });
  let serial = -1;
  return {
    root,
    shot,
    shadows: true,
    reset() {
      serial = -1;
    },
    handle(e, { particles, poses }) {
      if (e.type === 'hit' || e.type === 'out' || e.type === 'fell') {
        const p = poses[e.slot];
        if (p) particles.burst(p.x, p.y + 0.73, p.z, 14, COLORS[e.slot], 5);
      }
    },
    update(s, { poses, figures, time, particles }) {
      const w = s.wave!;
      stage.rotation.y = w.angle;
      toys.forEach((g, i) => {
        if (spin) g.rotation.y = w.angle * 6;
        if (dish)
          g.children.forEach((v, n) => {
            v.position.y = 0.23 + 0.17 * Math.sin(time * 3 + n * 3 + i);
            v.rotation.y = Math.sin(time * 2 + n) * 0.37;
          });
        if (ice) g.position.y = -1.52 + 0.08 * Math.sin(time * 2 + i);
      });
      const k = w.left,
        crash = k <= 0 && k > -0.56,
        pulse = Math.max(0, Math.min(1, 1 - k / w.warn || 0));
      const leap = w.trap === 'saw' || w.trap === 'blade';
      warn.material.opacity = 0.83 + 0.11 * Math.cos(k * 11);
      if (k > 0) warn.draw(leap, pulse);
      sign(s.rush ? rush : FINALS[id]);
      label(
        s.win.length
          ? 'TÚLÉLTE!'
          : !w.serial
            ? 'VIGYÁZAT!'
            : TRAPS[w.trap] + (k > 0 ? (leap ? ' · UGORJ!  ' : ' · FUSS!  ') + k.toFixed(1).replace('.', ',') : '!'),
        k > 0 ? '#ffe0ab' : '#bdfced'
      );
      votes(
        s.voting && s.lives.includes(0)
          ? w.choices.map((t, i) => TRAPS[t] + ' ' + s.szavazat.filter((x) => x === i).length).join(' · ')
          : 'KÍSÉRLET 0' + (Object.keys(LAYOUTS).indexOf(id) + 2)
      );
      bubbles.forEach((v, i) => {
        v.scale.setScalar(0.16 * Math.abs(Math.sin(i + time * 2)));
        v.position.y = -1.73 + 0.16 * Math.sin(time * 2.7 + i);
      });
      pads.forEach(({ tile, mark, jet, crack, cutter, blade, spring }, i) => {
        const hot = w.danger.includes(i),
          hit = hot && crash,
          low = hot && k < 0.32 && k > -0.32;
        mark.visible = hot && k > 0;
        const broken = hit && w.trap === 'ice';
        const fall = broken ? smooth(-k / 0.21) * (1 - smooth((-k - 0.34) / 0.22)) : 0;
        tile.position.y = tiles[i].y - fall * 3;
        tile.rotation.z = fall * (i % 2 ? 0.54 : -0.54);
        crack.visible = hot && w.trap === 'ice' && k < 0.79 && k > -0.34;
        if (crack.visible) crack.children.forEach((v, j) => (v.visible = k < 0.79 - j * 0.14));
        jet.visible = hit && (w.trap === 'steam' || w.trap === 'acid');
        if (jet.visible)
          jet.children.forEach((v, j) => {
            const u = Math.min(1, -k / 0.56);
            const radius = 0.16 + 0.96 * u;
            v.position.set(Math.sin(j * 2) * radius, 0.14 + 4 * u * (1 - u) * (1 + j * 0.35), Math.cos(j * 2) * radius);
            v.scale.setScalar(Math.sin(Math.PI * u) * (0.29 + j * 0.046));
          });
        spring.visible = hit && w.trap === 'spring';
        spring.scale.y = smooth(-k / 0.105) * (1 - smooth((-k - 0.105) / 0.43)) * (1 + 0.14 * Math.sin(k * 26));
        cutter.visible = low && w.trap === 'saw';
        cutter.position.set(-k * 5, -0.84 + 1.12 * smooth((0.32 - Math.abs(k)) / 0.16), -0.42);
        cutter.rotation.z = time * 13;
        blade.visible = low && w.trap === 'blade';
        blade.position.set(0, 1.81, -0.55);
        blade.rotation.z = Math.sin(k * 4.91) * (i % 2 ? -1.35 : 1.35);
        blade.scale.setScalar(smooth((0.32 - Math.abs(k)) / 0.1));
        if (hit && serial !== w.serial) {
          const p = rotate(tiles[i], w.angle);
          particles.burst(p.x, p.y + 0.22, p.z, 9, dish ? '#caffc9' : '#f6fcff', 4);
        }
      });
      if (crash) serial = w.serial;
      // Az egy lapra lépők életszámai terüljenek szét úgy, hogy a bábuk láthatók maradjanak.
      const offsets = poses.map(() => 0);
      for (let pass = 0; pass < 4; pass++)
        for (let i = 0; i < poses.length; i++)
          for (let j = i + 1; j < poses.length; j++) {
            if (s.lives[i] <= 0 || s.lives[j] <= 0 || Math.abs(poses[i].z - poses[j].z) > 1.4) continue;
            const dx = poses[i].x + offsets[i] - poses[j].x - offsets[j];
            const apart = Math.max(0, 1.45 - Math.abs(dx)) * 0.5 * (dx < 0 ? -1 : 1);
            offsets[i] += apart;
            offsets[j] -= apart;
          }
      tags.forEach(({ panel, ring, color, i }) => {
        const p = poses[i],
          l = s.lives[i],
          out = l === 0,
          f = figures[i];
        panel.mesh.visible = ring.visible = l > 0;
        if (l < 0 || !p || !f) return;
        if (!out && offsets[i]) {
          p.node.position.x += Math.max(-0.62, Math.min(0.62, offsets[i] * 0.72));
          p.node.scale.multiplyScalar(1 - 0.17 * Math.min(1, Math.abs(offsets[i])));
        }
        p.node.rotation.z = 0;
        if (!out && s.ved[i] > 1.04) {
          const spin = Math.min(1, (1.57 - s.ved[i]) / 0.53);
          if (w.trap === 'spring') p.node.rotation.z = Math.PI * 2 * spin;
          else p.node.rotation.z = 0.42 * Math.sin(Math.PI * 2 * spin);
        }
        const v = rotate(p, -w.angle),
          floor = tiles.find((t) => Math.abs(t.x - v.x) <= size / 2 && Math.abs(t.z - v.z) <= size / 2);
        p.floor = out ? 1 : (floor?.y ?? null);
        const risk = k > 0 && floor && w.danger.includes(tiles.indexOf(floor));
        p.clip = s.win.includes(i)
          ? 'Win'
          : out
            ? s.ved.some((t) => t > 1)
              ? 'Laugh'
              : 'Sad'
            : s.ved[i] > 1.17
              ? 'Hit'
              : f.air
                ? 'Jump'
                : Math.hypot(f.vx, f.vz) > 1
                  ? 'Run'
                  : risk
                    ? 'Fear'
                    : s.phase === 'be'
                      ? 'Wave'
                      : 'Idle';
        ring.position.set(p.x, (p.floor ?? 0) + 0.105, p.z);
        ring.visible = ring.visible && p.floor !== null;
        ring.scale.setScalar(s.ved[i] ? 1 + 0.2 * Math.sin(time * 18) : 1);
        panel.mesh.position.set(p.x + offsets[i], 0.39 + Math.max(p.floor ?? 0, 0), p.z + 1.09);
        panel.draw(String(l), (c, width, height) => {
          for (const [r, col] of [
            [0.49, ink],
            [0.447, white],
            [0.395, color],
          ] as const) {
            c.fillStyle = col;
            c.beginPath();
            c.arc(width / 2, height / 2, width * r, 0, Math.PI * 2);
            c.fill();
          }
          c.fillStyle = ink;
          c.font = '900 ' + height * 0.77 + 'px Tabla, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(String(l), width * 0.5, height * 0.54);
        });
      });
    },
  };
}
