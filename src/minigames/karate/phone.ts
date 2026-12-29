import type { Factory } from '../../phone/gesture.ts';
import { band, celja, ertek, GUMI, korOf, KOROK, kozep, needle } from './state.ts';

export const sav: Factory = ({ round: r, duration, param: p }, submit, color) => ({
  read: (ms) => r + 1 + '/10   ·   ' + (korOf(p) ? KOROK[korOf(p)].nev + '   ·   ' : '') + Math.ceil((duration - ms) / 1000) + ' mp',
  tap(_, ms) {
    submit([ms]);
  },
  paint(c, ms) {
    // Ugyanaz a mozgás, amivel a szerver számol: a kép és a találat sosem térhet el.
    const h = band(r, p) * 90,
      k = kozep(r, p) * 90,
      [, szel, telibe] = ertek(p),
      gumi = korOf(p) === GUMI,
      y = 5 + needle(r, ms, p) * 90,
      m = 5 + celja(ms, p) * 90;
    c.fillStyle = '#edf2ee';
    c.fillRect(33, 3, 34, 94);
    c.fillStyle = '#23514b';
    c.fillRect(35, 5, 30, 90);
    c.fillStyle = '#78eda2';
    if (!gumi) c.fillRect(35, m - h, 30, 2 * h);
    c.fillStyle = gumi ? '#ffc2cf' : '#ebffce';
    c.fillRect(35, m - k, 30, 2 * k);
    c.font = '900 8px Tabla';
    c.fillStyle = '#edf2ee';
    c.fillText('×' + telibe, 71, m + 3);
    c.font = '900 5px Tabla';
    c.fillStyle = '#78eda2';
    if (!gumi) {
      c.fillText('×' + szel, 71, m - 2 - h * 0.7);
      c.fillText('×' + szel, 71, m + 5 + h * 0.7);
    }
    c.fillStyle = '#edf2ee';
    for (let j = 0; j <= 18; j++) c.fillRect(26, 5 + j * 5, j % 3 ? 3 : 6, 0.5);
    c.strokeStyle = '#10201f';
    c.lineWidth = 1;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(20, y - 5);
    c.lineTo(34, y - 1.6);
    c.lineTo(67, y - 1.6);
    c.lineTo(67, y + 1.6);
    c.lineTo(34, y + 1.6);
    c.lineTo(20, y + 5);
    c.closePath();
    c.fill();
    c.stroke();
  },
});
