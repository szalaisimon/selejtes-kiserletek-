import type { Factory } from '../../phone/gesture.ts';
import { crosses, drawObject, kibont, laser, line, shape } from './shape.ts';
export const vagas: Factory = ({ param, round, duration, objectId = round, saved }, submit, color) => {
  const { angle, harmad } = kibont(param),
    p = shape(objectId, angle),
    need = harmad ? 8 : 4;
  let cuts: number[] = saved.slice(),
    current: number[] = [],
    retry = 0;
  return {
    read: (ms) =>
      (ms < retry ? 'ÚJRA!' : need === 4 ? 'FELEZD!' : cuts.length ? 'MÉG EGY!' : 'HARMADOLD!') +
      '   ·   ' +
      Math.ceil((duration - ms) / 1000) +
      ' mp',
    point(kind, x, y, ms) {
      if (kind === 'cancel') {
        current = [];
        return;
      }
      if (kind === 'down') {
        current = [x, y, x, y];
        return;
      }
      if (!current.length) return;
      current[2] = x;
      current[3] = y;
      if (kind === 'up') {
        const v = cuts.concat(current),
          { side } = line(current);
        if (
          Math.hypot(current[0] - x, current[1] - y) < 3 ||
          !p.some((q) => side(q) > 0) ||
          !p.some((q) => side(q) < 0) ||
          (v.length === 8 && crosses(v))
        )
          retry = ms + 700;
        else {
          cuts = v;
          if (v.length === need) submit(cuts);
        }
        current = [];
      }
    },
    paint(c) {
      drawObject(c, objectId, angle);
      laser(c, cuts, color);
      if (current.length && Math.hypot(current[0] - current[2], current[1] - current[3]) > 0) laser(c, current, color);
    },
  };
};
