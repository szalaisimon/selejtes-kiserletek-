/** Újévi kiegészítők. Csak látvány: szabályt, méretet és ütközést nem érintenek. A 3D-s alakjuk: `src/display/kiegeszitok.ts`. */
export type Kiegeszito = 'szemuveg' | 'sapka' | 'cilinder' | 'csokor';
export const KIEG_NEVEK: Record<Kiegeszito, string> = { szemuveg: '2027-es szemüveg', sapka: 'Parti sapka', cilinder: 'Cilinder', csokor: 'Csokornyakkendő' };
/** Figuránként pontosan kettő, az első az alapértelmezett. A sorrend a `CHARACTERS` sorrendje. */
export const KIEGESZITOK: readonly (readonly [Kiegeszito, Kiegeszito])[] = [
  ['szemuveg', 'csokor'], ['cilinder', 'csokor'], ['sapka', 'csokor'], ['szemuveg', 'sapka'], ['szemuveg', 'cilinder'], ['szemuveg', 'sapka'],
];
/** A figura két darabja közül melyik van rajta. */
export type Viselt = 0 | 1;

const RAJZ: Record<Kiegeszito, string> = {
  szemuveg: '<g fill="none" stroke="#10201f" stroke-width="6"><circle cx="29" cy="45" r="13"/><circle cx="67" cy="45" r="13"/><path d="M42 43q6-5 12 0M16 42 6 38M80 42l10-4"/></g><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#10201f" stroke-width="10"><path d="M20 11q1-5 6-5 6 0 6 5 0 4-12 13h13M42 6q6 0 6 9t-6 9-6-9 6-9M53 11q1-5 6-5 6 0 6 5 0 4-12 13h13M69 6h13L74 24"/></g><path stroke="#ffc93a" stroke-width="5" d="M20 11q1-5 6-5 6 0 6 5 0 4-12 13h13M42 6q6 0 6 9t-6 9-6-9 6-9M53 11q1-5 6-5 6 0 6 5 0 4-12 13h13M69 6h13L74 24"/></g>',
  sapka: '<path fill="#ff5fa2" d="M48 12 74 60H22z"/><path fill="#ffd84d" d="m39.300 28 17.400 0 5.400 10H33.900zM28.500 48h39L74 60H22z"/><circle cx="48" cy="11" r="8" fill="#fff"/>',
  cilinder: '<path fill="#1b2230" d="M27 8h42l-4 40H31z"/><path fill="#ffc93a" d="M30.200 40h35.600L65 49H31z"/><ellipse cx="48" cy="53" rx="37" ry="9" fill="#1b2230"/>',
  csokor: '<path fill="#e8364f" stroke="#10201f" stroke-width="3" stroke-linejoin="round" d="M44 32 14 13q-6-3-6 4v30q0 7 6 4zM52 32l30-19q6-3 6 4v30q0 7-6 4z"/><path fill="#a81f38" d="M42 31 18 25l22 9-22 7zM54 31l24-6-22 9 22 7z"/><rect x="39" y="22" width="18" height="21" rx="6" fill="#ffc93a"/>',
};
/** Agyas csokra arany, mert a piros beleolvadna a testébe. */
const arany = (svg: string) => svg.replace('#e8364f', '#ffc62e').replace('#a81f38', '#c98a12').replace('fill="#ffc93a"', 'fill="#10201f"');
export const kiegSvg = (k: Kiegeszito, slot = -1) => `<svg viewBox="0 0 96 64" aria-hidden="true">${slot === 0 && k === 'csokor' ? arany(RAJZ[k]) : RAJZ[k]}</svg>`;
