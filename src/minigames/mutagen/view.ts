import { CanvasTexture, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace } from 'three';
import { CHARACTERS } from '../../shared/characters.ts';
import { COLORS } from '../../shared/protocol.ts';
import { smooth } from '../kozos.ts';
import { ink, panel, tray } from '../labor.ts';
import type { View } from '../view.ts';
import { bomba, festek } from './bomba.ts';
import { CELLS, COLS, ROWS, TILE, percent, type MutagenState } from './state.ts';

export async function loadMutagen(): Promise<View<MutagenState>> {
  const root = new Group(), pitch = 69;
  tray(root, COLS * TILE, ROWS * TILE, '#9de7ef');
  const canvas = document.createElement('canvas');
  canvas.width = COLS;
  canvas.height = ROWS;
  const c = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.generateMipmaps = false;
  const floor = new Mesh(new PlaneGeometry(24, 12), new MeshBasicMaterial({ map }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.02;
  root.add(floor);
  const timer = panel(root, 4, 1.35, pitch, -7, 0.3);
  const chart = panel(root, 15, 9.5, pitch, 0.6, 3.9);
  const splat = COLORS.map(() => 0), ajandek = bomba(root), festve = festek(), rajzolt = new Uint8Array(CELLS).fill(255);
  let last = -1;
  return {
    root, background: ink, shadows: false,
    shot: { x: 0, y: 0, z: -0.85, pitch, width: 26.5, height: 15, fov: 18 },
    reset() { last = -1; splat.fill(0); festve.reset(); },
    handle(e, { particles, poses }) {
      if (e.type !== 'safe') return;
      const p = poses[e.slot]; particles.burst(p.x, 0.8, p.z, 26, COLORS[e.slot], 9); particles.burst(p.x, 0.8, p.z, 10, '#ffffff', 7);
    },
    update(s, nez) {
      const { nameOf, poses, figures, time, dt, particles } = nez;
      ajandek(s, nez);
      if (festve.lep(s, dt)) {
        for (let k = 0; k < CELLS; k++) {
          const id = festve.kie[k];
          if (id === rajzolt[k]) continue;
          rajzolt[k] = id;
          const x = k % COLS, z = Math.floor(k / COLS);
          c.fillStyle = id ? COLORS[id - 1] : ((x >> 2) + (z >> 2)) % 2 ? '#496781' : '#425e76';
          c.fillRect(x, z, 1, 1);
        }
        map.needsUpdate = true;
      }
      timer.label(`${s.remaining} mp`);
      poses.forEach((p, i) => {
        if (!p.shown) return;
        p.node.scale.multiplyScalar(0.73);
        if (time > splat[i] && Math.hypot(figures[i].vx, figures[i].vz) > 1) {
          particles.burst(p.x, 0.3, p.z, 3, COLORS[i], 3.5);
          splat[i] = time + 0.12;
        }
      });
      chart.mesh.visible = s.result > 0;
      timer.mesh.visible = !chart.mesh.visible;
      const progress = smooth(s.result / 1.25);
      if (!chart.mesh.visible || last === progress) {
        if (!chart.mesh.visible) last = -1;
        return;
      }
      last = progress;
      const slots = s.counts.map((_, i) => i).filter(i => poses[i].shown).sort((a, b) => s.counts[b] - s.counts[a]);
      const best = s.counts[slots[0]];
      const ctx = chart.c;
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0, 900, 570);
      ctx.font = '900 62px Tabla,sans-serif';
      ctx.fillStyle = 'white';
      ctx.fillText(best === s.counts[slots[1]] ? 'HOLTVERSENY' : 'LEGTÖBB MUTAGÉN', 40, 77);
      ctx.font = '900 47px Tabla,sans-serif';
      slots.forEach((i, j) => {
        const y = 124 + j * 74, ratio = s.counts[i] / CELLS * progress;
        ctx.fillStyle = '#294663';
        ctx.fillRect(266, y, 412, 40);
        ctx.fillStyle = COLORS[i];
        ctx.fillRect(266, y, 412 * ratio, 40);
        ctx.fillText(nameOf?.(i) ?? CHARACTERS[i].name, 40, y + 36, 206);
        ctx.fillText(percent(s.counts[i] * progress), 705, y + 36, 165);
        if (s.counts[i] === best) ctx.fillRect(12, y - 6, 9, 52);
      });
      chart.map.needsUpdate = true;
    },
  };
}
