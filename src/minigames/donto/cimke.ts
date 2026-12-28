import { COLORS } from '../../shared/protocol.ts';
import { ink, white } from '../asztal.ts';
import { lcd } from '../premium.ts';
import type { Object3D } from 'three';

/** Életszámok helyenként: színes korong nagy számjeggyel, a kamera felé döntve. A túloldalról is leolvasható. */
export const eletCimkek = (root: Object3D, pitch: number) => COLORS.map((color) => {
  const panel = lcd(root, 1.36, 1.36, 0, 0, 0, pitch);
  return {
    mesh: panel.mesh, color,
    mutat(n: number) {
      panel.draw(String(n), (c, width, height) => {
        for (const [r, col] of [[0.49, ink], [0.447, white], [0.395, color]] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.arc(width / 2, height / 2, width * r, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = ink;
        c.font = '900 ' + height * 0.77 + 'px Tabla, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(n), width * 0.5, height * 0.54);
      });
    },
  };
});
