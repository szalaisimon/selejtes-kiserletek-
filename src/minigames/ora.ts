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
    case 'csata':
      return { ...s, t: s.t + ahead, ora: s.ora + ahead };
    case 'puki':
      return { ...s, t: s.t + ahead, mult: s.mult + ahead };
    case 'vagas':
      return s.result ? { ...s, t: s.t + ahead, progress: Math.min(1, s.progress + ahead / s.interval) } : s;
    default:
      return s;
  }
}
