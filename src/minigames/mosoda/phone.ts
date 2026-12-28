import type { Factory } from '../../phone/gesture.ts';
import { initial, percent, stains, vehicles } from './state.ts';
/** Minden belépés egy mosás. A köztes minták miatt gyors húzással sem lehet átugrani a sarat. */
export const sikalas: Factory = ({ duration, saved, round }, submit, color) => {
  const start = initial(round),
    dirt = saved.length ? saved.slice(3) : start.slice();
  const inside = stains.map(() => false);
  const hitAt = stains.map(() => -1000);
  let spraying = false;
  let [last = 0, x = 50, y = 88] = saved;
  const sample = () => [last, Math.round(x), Math.round(y), ...dirt];
  return {
    sample,
    finish() {
      submit(sample());
    },
    read: (ms) => percent(dirt, ms) + '%   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp',
    point(kind, a, b, ms) {
      spraying = kind === 'down' || kind === 'move';
      if (kind === 'cancel') {
        inside.fill(false);
        return;
      }
      const n = kind === 'down' ? 1 : Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 3));
      for (let k = 1; k <= n; k++) {
        stains.forEach(([u, v], j) => {
          if (j === 12 && ms < 8000) return;
          const hit = Math.hypot(x + ((a - x) * k) / n - u, y + ((b - y) * k) / n - v) < 9;
          if (hit && !inside[j] && dirt[j]) {
            dirt[j]--;
            hitAt[j] = ms;
            last = ms;
          }
          inside[j] = hit;
        });
      }
      if (kind === 'up') inside.fill(false);
      x = a;
      y = b;
    },
    paint(c, ms) {
      function dot(a: number, b: number, r: number, fill: string) {
        c.beginPath();
        c.arc(a, b, r, 0, Math.PI * 2);
        c.fillStyle = fill;
        c.fill();
      }
      const white = '#edf2ee',
        ink = '#10201f';
      c.fillStyle = white;
      c.font = '900 7px Tabla';
      c.textAlign = 'center';
      c.fillText(ms >= 8000 && ms < 9100 ? 'POTYOG AZ ÉGBŐL!' : vehicles[round], 50, 15);
      const car = round === 1 ? '#ffc2ac' : round === 2 ? '#bbdaef' : white;
      c.fillStyle = car;
      c.beginPath();
      c.moveTo(6, 66);
      c.lineTo(6, round === 2 ? 49 : 29);
      c.lineTo(68, 29);
      c.lineTo(80, 48);
      c.lineTo(94, 51);
      c.lineTo(94, 66);
      c.fill();
      c.fillRect(25, 29, 44, 28);
      c.fillStyle = '#82bed2';
      c.fillRect(50, 33, 16, 14);
      if (round === 2) c.fillRect(29, 33, 17, 14);
      if (round === 0) {
        c.fillStyle = '#dc877b';
        c.fillRect(22, 34, 6, 16);
        c.fillRect(17, 39, 16, 6);
      }
      if (round === 1) {
        c.strokeStyle = ink;
        c.lineWidth = 1.5;
        c.strokeRect(10, 33, 33, 13);
        for (let i = 14; i < 43; i += 5) c.strokeRect(i, 33, 1, 13);
      }
      if (round < 2) {
        c.fillStyle = '#90ccf3';
        c.fillRect(53, 24, 9, 5);
      }
      c.fillStyle = color;
      c.fillRect(6, 55, 88, 5);
      for (const i of [23, 75]) {
        dot(i, 66, 10, ink);
        dot(i, 66, 6, white);
        dot(i, 66, 3, ink);
      }
      stains.forEach(([u, v], j) => {
        const age = (ms - hitAt[j]) / 370;
        if (age < 1)
          for (let k = 0; k < 6; k++) {
            const a = k * 2.4;
            dot(
              u + (5 + age * 7) * Math.sin(a),
              v + (4 + age * 6) * Math.cos(a) - age * 3,
              1.7 * (1 - age),
              k % 2 ? white : '#86dcef'
            );
          }
        if (!dirt[j] || (j === 12 && ms < 8000)) return;
        const glow = start[j] === 3,
          fill = j === 12 ? '#fffbd9' : glow ? '#b4ed85' : '#966b52';
        if (glow) {
          c.shadowColor = '#adff70';
          c.shadowBlur = 22;
        }
        for (let n = 0; n < 6; n++) dot(u + 5 * Math.sin(n * 2.7), v + 5 * Math.cos(n * 2.7), 2 + n * 0.26, fill);
        dot(u, v, 6, fill);
        c.shadowBlur = 0;
        if (glow) {
          c.fillStyle = ink;
          c.fillText(String(dirt[j]), u, v + 2.35);
        }
      });
      if (!spraying) {
        c.fillStyle = white;
        c.font = '900 5px Tabla';
        c.fillText(
          ms < 8000 && percent(dirt, ms) === 100
            ? 'VIGYÁZZ, GALAMB!'
            : percent(dirt, ms) === 100
              ? 'PATYOLAT!'
              : 'HÚZD ÁT A FOLTOKAT!',
          50,
          92
        );
        return;
      }
      c.lineWidth = 2;
      c.strokeStyle = '#a5eaff';
      c.beginPath();
      c.moveTo(50, 98);
      c.quadraticCurveTo(x, 96, x, y);
      c.stroke();
      for (let j = 0; j < 9; j++) {
        const a = (ms / 350 + j / 9) % 1;
        dot(50 * (1 - a) ** 2 + x * a * (2 - a), 98 * (1 - a) ** 2 + 192 * a * (1 - a) + y * a * a, 0.82, white);
      }
      dot(x, y, 3.8, color);
      dot(x, y, 2, white);
    },
  };
};
