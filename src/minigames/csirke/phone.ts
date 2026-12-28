import type { Factory } from '../../phone/gesture.ts';
import { flight, windText } from './flight.ts';

/** Szélcsendben és az aktuális széllel is ugyanazt a lövést vetítjük előre. */
export const szog: Factory = ({ duration, param: wind, saved }, submit, color) => {
  let angle = saved[0] ?? 45;
  return {
    read: (ms) => angle + '°   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp',
    point(kind, x, y) {
      if (kind === 'cancel' || y < 30) return;
      angle = Math.round(Math.max(10, Math.min(80, (Math.atan2(93 - y, x - 12) * 180) / Math.PI)));
    },
    sample: () => [angle],
    finish() {
      submit([angle]);
    },
    paint(c) {
      const white = '#edf2ee';
      c.lineCap = 'round';
      c.fillStyle = white;
      c.font = '900 6px Tabla';
      c.fillText(windText(wind), 4, 6);
      c.fillStyle = color;
      c.textAlign = 'right';
      c.fillText(wind < 0 ? 'CÉLOZZ LAPOSABBAN!' : wind > 0 ? 'CÉLOZZ MAGASABBRA!' : '45° AZ IDEÁLIS', 96, 6);
      c.fillStyle = '#87ada9';
      c.fillRect(4, 30, 92, 0.5);
      const arc = (w: number, ghost: boolean) => {
        const f = flight(angle, w);
        c.strokeStyle = ghost ? '#a2bab9' : color;
        c.setLineDash(ghost ? [1.6, 1.6] : []);
        c.lineWidth = ghost ? 0.57 : 1.04;
        c.beginPath();
        for (let i = 0; i <= 44; i++) {
          const t = (i * f.duration) / 44;
          c.lineTo(6 + Math.max(0, f.x(t)) * 0.93, 30 - f.y(t) * 0.93);
        }
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.arc(6 + f.meters * 0.93, 30, 1.4, 0, Math.PI * 2);
        c.fill();
      };
      if (wind) arc(0, true);
      arc(wind, false);
      c.font = '900 4.2px Tabla';
      c.fillStyle = white;
      c.fillText('– –  SZÉL NÉLKÜL', 96, 37);
      c.fillStyle = color;
      c.fillText('━━  A RÖPTÖD', 96, 42);
      c.translate(12, 93);
      c.textAlign = 'center';
      c.font = '900 5px Tabla';
      c.strokeStyle = white;
      c.lineWidth = 0.72;
      c.beginPath();
      c.arc(0, 0, 56, (-80 * Math.PI) / 180, (-10 * Math.PI) / 180);
      c.stroke();
      for (let deg = 10; deg <= 80; deg += 5) {
        const r = (deg * Math.PI) / 180,
          x = Math.cos(r),
          y = -Math.sin(r);
        const first = deg % 10 ? 54 : 51;
        c.beginPath();
        c.moveTo(first * x, first * y);
        c.lineTo(56 * x, 56 * y);
        c.stroke();
        if (!(deg % 10)) {
          c.fillStyle = white;
          c.fillText(deg + '°', 45 * x, 45 * y + 1.6);
        }
      }
      c.font = '900 6px Tabla';
      c.fillStyle = white;
      c.fillText('HÚZD!', 70, -7);
      c.rotate((-angle * Math.PI) / 180);
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(56, 0);
      c.stroke();
      for (const x of [0, 56]) {
        c.beginPath();
        c.arc(x, 0, 4.2, 0, 2 * Math.PI);
        c.fill();
        c.strokeStyle = white;
        c.lineWidth = 0.72;
        c.stroke();
      }
    },
  };
};
