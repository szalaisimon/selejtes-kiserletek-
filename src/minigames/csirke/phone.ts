import type { Factory } from '../../phone/gesture.ts';
export const szog: Factory = ({ duration, param, saved }, submit, color) => {
  let angle = saved[0] ?? 45;
  return {
    read: (ms) => angle + '°   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp',
    point(kind, x, y) {
      if (kind !== 'cancel') angle = Math.round(Math.max(10, Math.min(80, (Math.atan2(88 - y, x - 12) * 180) / Math.PI)));
    },
    sample: () => [angle],
    finish() {
      submit([angle]);
    },
    paint(c) {
      c.translate(12, 88);
      c.lineCap = 'round';
      c.strokeStyle = '#edf2ee';
      c.lineWidth = 0.85;
      c.beginPath();
      c.arc(0, 0, 76, (-80 * Math.PI) / 180, (-10 * Math.PI) / 180);
      c.stroke();
      for (let j = 10; j <= 80; j += 5) {
        c.save();
        c.rotate((-j * Math.PI) / 180);
        c.beginPath();
        c.moveTo(j % 10 ? 72 : 68, 0);
        c.lineTo(76, 0);
        c.stroke();
        c.restore();
      }
      c.fillStyle = '#edf2ee';
      c.font = '900 7px Tabla';
      c.fillText('SZÉL  ' + (param > 0 ? '+' : '') + param, 46, -78);
      c.fillText('HÚZD!', 0, 9);
      c.font = '900 5.5px Tabla';
      c.textAlign = 'center';
      for (let deg = 10; deg <= 80; deg += 10) {
        const rad = (deg * Math.PI) / 180;
        c.fillText(deg + '°', Math.cos(rad) * 61, 1.8 - Math.sin(rad) * 61);
      }
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 55, 0, (-angle * Math.PI) / 180, true);
      c.fillStyle = color;
      c.globalAlpha = 0.16;
      c.fill();
      c.globalAlpha = 1;
      c.rotate((-angle * Math.PI) / 180);
      c.fillStyle = color;
      c.strokeStyle = color;
      c.lineWidth = 3.6;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(73, 0);
      c.stroke();
      for (const x of [0, 76]) {
        c.beginPath();
        c.arc(x, 0, 5, 0, 2 * Math.PI);
        c.fill();
      }
    },
  };
};
