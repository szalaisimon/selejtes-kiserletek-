import type { ExtraState } from './index.ts';

/** A két szervercsomag között is fut az animáció. Az új ütemet mindig a szerver indítja. */
export function displayTime(s: ExtraState, ahead: number): ExtraState {
  switch (s.kind) {
    case 'beka':
    case 'karate':
    case 'csirke':
    case 'mosoda':
    case 'kerek':
      return s.t > 0 ? { ...s, t: s.t + ahead } : s;
    case 'puki':
      return { ...s, t: s.t + ahead, mult: s.mult + ahead };
    case 'vagas':
      return s.result ? { ...s, t: s.t + ahead, progress: Math.min(1, s.progress + ahead / s.interval) } : s;
    case 'donto': {
      const w = s.wave;
      if (!w?.serial || s.phase !== 'megy') return s;
      const left = w.left > 0 ? Math.max(0.001, w.left - ahead) : w.left - ahead;
      return { ...s, wave: { ...w, left } };
    }
    default:
      return s;
  }
}
