import type { Factory } from '../../phone/gesture.ts';
import { band, needle } from './state.ts';

export const sav: Factory = ({ round: r, duration }, submit, color) => ({
  read: (ms) => r + 1 + '/10   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp',
  tap(_, ms) {
    submit([ms]);
  },
  paint(c, ms) {
    const h = band(r) * 90,
      y = 5 + needle(r, ms) * 90;
    c.fillStyle = '#edf2ee';
    c.fillRect(33, 3, 34, 94);
    c.fillStyle = '#23514b';
    c.fillRect(35, 5, 30, 90);
    c.fillStyle = '#78eda2';
    c.fillRect(35, 50 - h, 30, 2 * h);
    c.fillStyle = '#ebffce';
    c.fillRect(35, 50 - h / 3, 30, (h * 2) / 3);
    c.font = '900 8px Tabla';
    c.fillStyle = '#edf2ee';
    c.fillText('×2', 71, 53);
    c.font = '900 5px Tabla';
    c.fillStyle = '#78eda2';
    c.fillText('×1', 71, 49 - h * 0.61);
    c.fillText('×1', 71, 54 + h * 0.61);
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
