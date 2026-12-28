import type { Factory } from '../../phone/gesture.ts';
export const futas: Factory = ({ saved, duration }, submit) => {
  let [steps = 0, at = 0, last = 0, until = 0] = saved;
  const sample = () => [steps, at, last, until];
  return {
    sample,
    read: (ms) =>
      ms < until
        ? 'PÖRGÉS!  ·  ' + (last === 1 ? 'BAL' : 'JOBB')
        : steps +
          ' / 80   ·   ' +
          Math.ceil((duration - ms) / 1000) +
          ' mp' +
          (last === 1 ? '  ◀ BAL' : last === -1 ? '  JOBB ▶' : ''),
    tap(a, ms) {
      if (ms < until) return;
      const side = a === 'left' ? -1 : 1;
      if (side === last) {
        until = ms + 600;
        return;
      }
      last = side;
      at = ms;
      if (++steps === 80) submit(sample());
    },
    finish() {
      submit(sample());
    },
  };
};
