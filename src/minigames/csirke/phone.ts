import type { Factory } from '../../phone/gesture.ts';
import { flight, guess, kibont, MADARAK, windText } from './flight.ts';

/** A telefon is csak azt mutatja, amit a kijelző: merre fúj a szél, milyen szögben állsz, és nagyjából hova érhetsz. */
export const szog: Factory = ({ duration, param, saved }, submit, color) => {
  const { wind, madar } = kibont(param);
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
    paint(c, ms) {
      const white = '#edf2ee';
      c.lineCap = 'round';
      c.fillStyle = white;
      c.font = '900 6px Tabla';
      c.fillText(windText(wind), 4, 6);
      c.textAlign = 'right';
      c.fillText(MADARAK[madar].nev, 96, 6);
      c.fillStyle = color;
      c.textAlign = 'right';
      c.fillStyle = '#87ada9';
      c.fillRect(4, 30, 92, 0.5);
      // Kezdeti irány, aztán széttartó legyező: a vége széles sáv, nem egy pont.
      const g = guess(angle, wind, ms / 1000, madar), f = flight(angle, wind, madar), end = Math.max(1, f.meters);
      const edge = (to: number, back: boolean) => {
        for (let n = 0; n <= 24; n++) { const t = ((back ? 24 - n : n) * f.duration) / 24, k = t / f.duration; c.lineTo(6 + Math.max(0, f.x(t) + (to - end) * k * k) * 0.8, 30 - f.y(t) * 0.55); }
      };
      c.fillStyle = color;
      c.globalAlpha = 0.34;
      c.beginPath(); edge(g.to, false); edge(g.from, true); c.closePath(); c.fill();
      c.globalAlpha = 1;
      c.fillRect(6 + g.from * 0.8, 29, (g.to - g.from) * 0.8, 2.4);
      c.font = '900 4.2px Tabla';
      c.fillStyle = white;
      c.fillText('━━  KB. IDÁIG REPÜL', 96, 39);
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
