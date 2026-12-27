import type { Arena } from './rules.ts';

/** Annyi pont jár, ahány társadat megelőzted. Nagyobb érték jobb, `null`: nem játszik. Minden villámkör így pontoz. */
export const beaten = (values: readonly (number | null)[]): number[] =>
  values.map((v) => (v === null ? 0 : values.filter((o) => o !== null && o < v).length));

/** Kiosztja egy villámkör pontjait, és a kijelző fejenként egyszer kiírja. */
export function award(arena: Arena, points: readonly number[]): void {
  points.forEach((p, slot) => { if (p) { arena.score(slot, p); arena.emit({ type: 'score', slot, points: p, cue: 'pont' }); } });
}

/** Egyenletes sor középre igazítva: a játékosok x helye, a többieké 0. */
export function lineup(arena: Arena, gap: number): number[] {
  const slots = arena.actors.map((_, i) => i).filter(arena.playing);
  return arena.actors.map((_, i) => (slots.includes(i) ? (slots.indexOf(i) - (slots.length - 1) / 2) * gap : 0));
}

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
/** Lágyan indul és lágyan érkezik, 0-1. */
export const smooth = (n: number) => { const t = clamp01(n); return t * t * (3 - 2 * t); };

/** Egy érték a gépi játékos ügyessége szerint. A közepes mindenhol a kimért, eredeti viselkedés. */
export const szint = <T>(arena: Arena, slot: number, konnyu: T, kozepes: T, nehez: T): T => [konnyu, kozepes, nehez][arena.skill?.(slot) ?? 1];
/** Ennyiszer akkorát hibázik, illetve ennyiszer lassabb. */
export const hiba = (arena: Arena, slot: number): number => szint(arena, slot, 1.9, 1, 0.45);
export const lassu = (arena: Arena, slot: number): number => szint(arena, slot, 1.5, 1, 0.65);
