import type { Factory } from '../../phone/gesture.ts';
import { FENYEZES, foltok, initial, kibont, percent, vehicles, wave } from './state.ts';
/** Csak az áthúzás mos. Álló ujjal, kopogtatással vagy a folt szélét súrolva nem fogy a kosz. */
export const sikalas: Factory = ({ duration, saved, param: kosz }, submit, color) => {
  const stains = foltok(kosz), { kocsi } = kibont(kosz);
  const start = initial(kosz),
    dirt = saved.length ? saved.slice(3) : start.slice();
  const travel = stains.map(() => 0);
  const hitAt = stains.map(() => -1000);
  let spraying = false;
  let [last = 0, x = 50, y = 88] = saved;
  const sample = () => [last, Math.round(x), Math.round(y), ...dirt];
  return {
    sample,
    finish() {
      submit(sample());
    },
    read: (ms) => percent(dirt, kosz) + '%   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp',
    point(kind, a, b, ms) {
      spraying = kind === 'down' || kind === 'move';
      if (kind === 'cancel') {
        travel.fill(0);
        return;
      }
      const dist = kind === 'down' ? 0 : Math.hypot(a - x, b - y);
      const n = Math.max(1, Math.ceil(dist / 1.5));
      for (let k = 1; k <= n; k++) {
        stains.forEach(([u, v, at], j) => {
          if (!dirt[j] || ms < at) return;
          const hit = Math.hypot(x + ((a - x) * k) / n - u, y + ((b - y) * k) / n - v) < 5.7;
          if (!hit) {
            travel[j] = 0;
            return;
          }
          if (travel[j] < 0) return;
          travel[j] += dist / n;
          if (travel[j] >= 4.6 && ms - hitAt[j] >= 180) {
            travel[j] = -1;
            dirt[j]--;
            hitAt[j] = ms;
            last = ms;
          }
        });
      }
      if (kind === 'up') travel.fill(0);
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
      c.fillText(wave(ms) || vehicles[kocsi], 50, 15);
      const tiszta = percent(dirt, kosz),
        car = FENYEZES[kocsi];
      const lap = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        if (c.roundRect) c.roundRect(x, y, w, h, r);
        else c.rect(x, y, w, h);
        c.fill();
      };
      // Tisztaság: ugyanaz a sáv, mint a kijelzőn.
      lap(10, 18.5, 80, 4, 2, '#2b4442');
      if (tiszta) lap(10, 18.5, Math.max(4, 0.8 * tiszta), 4, 2, tiszta === 100 ? '#a4f3cd' : color);
      if (kocsi === 2) lap(12, 31, 60, 30, 13, car);
      else lap(6, 29, 70, 34, 7, car);
      lap(5, 46, 90, 20, 8, car);
      c.save();
      c.globalAlpha = 0.34 * (1 - tiszta / 100);
      lap(5, 46, 90, 20, 8, '#a98e7a');
      c.restore();
      lap(50, 33, 17, 13, 3, '#5d8296');
      if (kocsi === 2 || kocsi === 4) lap(27, 33, 18, 13, 3, '#5d8296');
      if (kocsi === 0) {
        lap(22, 34, 6, 16, 1, '#dc877b');
        lap(17, 39, 16, 6, 1, '#dc877b');
      }
      if (kocsi === 1) {
        c.strokeStyle = white;
        c.lineWidth = 1.8;
        c.strokeRect(10, 33, 33, 11);
        for (let i = 16; i < 43; i += 6) c.strokeRect(i, 33, 0.4, 11);
      }
      if (kocsi < 2) {
        lap(50, 25, 7, 5, 2, '#90ccf3');
        lap(58, 25, 7, 5, 2, '#f4a594');
      }
      if (kocsi === 3) {
        for (let i = 0; i < 6; i++) lap(9 + i * 6, 31, 6, 7, 2.4, i % 2 ? white : '#ff8fb0');
        c.fillStyle = '#e0a45c';
        c.beginPath();
        c.moveTo(19, 27);
        c.lineTo(33, 27);
        c.lineTo(26, 38);
        c.fill();
        dot(26, 25, 6, '#ffb3cd');
      }
      if (kocsi === 4) lap(9, 33, 15, 13, 3, '#5d8296');
      if (kocsi === 5) {
        for (const [i, d] of [[20, -1], [58, 1]]) {
          c.fillStyle = '#ffe9a8';
          c.beginPath();
          c.moveTo(i - 5, 30);
          c.lineTo(i + 5 * d, 21);
          c.lineTo(i + 5, 30);
          c.fill();
        }
        c.fillStyle = white;
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          c.moveTo(13 + i * 5, 37);
          c.lineTo(15.5 + i * 5, 44);
          c.lineTo(18 + i * 5, 37);
        }
        c.fill();
      }
      lap(6, 55, 88, 4, 1, color);
      // A szeme a sugarat nézi, tisztán boldogan összecsukja.
      for (const e of [77, 88]) {
        dot(e, 40, 6, white);
        if (tiszta === 100 || (spraying && Math.hypot(x - 82, y - 40) < 16)) {
          c.strokeStyle = ink;
          c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(e - 3, 41.5);
          c.lineTo(e, 38);
          c.lineTo(e + 3, 41.5);
          c.stroke();
        } else {
          const d = Math.max(1, Math.hypot(x - e, y - 40)) / 2.6;
          dot(e + (x - e) / d, 40 + (y - 40) / d, 2.7, ink);
        }
      }
      for (const i of [23, 75]) {
        dot(i, 66, 10, '#4d6472');
        dot(i, 66, 5.6, white);
        dot(i, 66, 3, color);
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
        const esik = (ms - hitAt[j]) / 520;
        if (esik < 1) {
          const g = start[j] === 3 ? '#b4ed85' : j === 12 ? '#fffbd9' : '#966b52';
          dot(u + 5 * esik * (j % 2 ? 1 : -1), v - 5 * esik + 34 * esik * esik, (dirt[j] ? 2 : 5) * (1 - esik * esik), g);
          for (const [a, b, q] of [[-3, 0, 3.2], [3, 1, 3], [0, -3, 2.8]]) dot(u + a, v + b + 5 * esik * esik, q * (1 - esik ** 3), '#eef9fe');
        }
        if (!dirt[j]) return;
        const wait = stains[j][2] - ms;
        if (wait > 0) {
          if (wait < 510) {
            c.strokeStyle = '#ffdf7a';
            c.lineWidth = 1.2;
            c.beginPath();
            c.arc(u, v, 4 + wait * 0.005, 0, Math.PI * 2);
            c.stroke();
          }
          return;
        }
        c.save();
        c.translate(u, v);
        const scale = 0.75 + 0.2 * Math.max(0, 1 + wait / 200);
        c.scale(scale, scale);
        c.translate(-u, -v);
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
        c.restore();
      });
      if (!spraying) {
        c.fillStyle = white;
        c.font = '900 5px Tabla';
        c.fillText(
          percent(dirt, kosz) === 100
            ? 'PATYOLAT!'
            : dirt.some((q, i) => q && stains[i][2] <= ms)
              ? 'SÚROLD ÁT A FOLTOKAT!'
              : 'JÖN A KÖVETKEZŐ ADAG!',
          50,
          92
        );
        return;
      }
      // Tömör, zselés sugár: széles kék test, benne világos mag és futó cseppek.
      c.lineCap = 'round';
      for (const [w, szin] of [[5.6, '#5cc4e6'], [3.8, '#a5eaff'], [1.3, white]] as const) {
        c.lineWidth = w;
        c.strokeStyle = szin;
        c.beginPath();
        c.moveTo(50, 98);
        c.quadraticCurveTo(x, 96, x, y);
        c.stroke();
      }
      for (let j = 0; j < 7; j++) {
        const u = (ms / 300 + j / 7) % 1, a = j * 2.4;
        dot(x + Math.cos(a) * 9 * u, y + Math.sin(a) * 6 * u + 5 * u * u, 1.7 * (1 - u), '#a5eaff');
      }
      dot(x, y, 4.4, '#eef9fe');
      dot(x, y, 3, color);
      dot(x, y, 1.5, white);
    },
  };
};
