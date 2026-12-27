import type { Part } from './palya.ts';

/** A testrészek rajza: tömör folt, a részletek kivágva (`mask`), így kicsiben is felismerhető. A térbeli párjuk ebből készül: art/labor/tabla.py. `K`: kivágás. */
const K = 'fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"';
/** `full`: a tömör forma, `cut`: ami kimarad belőle. */
let serial = 0;
const cut = (full: string, cut: string) => { const id = `cargo${serial++}`; return `<mask id="${id}"><rect width="64" height="64" fill="#fff"/>${cut}</mask><g mask="url(#${id})">${full}</g>`; };

const DRAW: Record<Part, () => string> = {
  // Felülnézetből: két félteke, tekervényekkel.
  agy: () => cut(
    '<path d="M32 9c-4-5-13-5-16 1-7 0-11 7-8 13-6 4-6 13 0 17-1 8 6 13 12 12 3 6 9 6 12 2 3 4 9 4 12-2 6 1 13-4 12-12 6-4 6-13 0-17 3-6-1-13-8-13-3-6-12-6-16-1z"/>',
    `<path ${K} stroke-width="3.6" d="M32 8v47M24 17c-1 5-6 6-9 5M12 34c5-3 10-1 12 3M23 46c0-4 3-5 5-5M40 17c1 5 6 6 9 5M52 34c-5-3-10-1-12 3M41 46c0-4-3-5-5-5"/>`),
  // Kártyaszív, fénnyel.
  sziv: () => cut('<path d="M32 57C15 44 6 34 6 22 6 13 13 7 20 7c5 0 9 3 12 8 3-5 7-8 12-8 7 0 14 6 14 15 0 12-9 22-26 35z"/>', `<path ${K} stroke-width="4.4" d="M14 23c0-4 3-7 6.500-7"/>`),
  szem: () => cut('<path d="M2 32C10 18 20 11 32 11s22 7 30 21c-8 14-18 21-30 21S10 46 2 32z"/>', '<circle cx="32" cy="32" r="15"/>') + cut('<circle cx="32" cy="32" r="10.500"/>', '<circle cx="36" cy="28" r="3.200"/>'),
  ful: () => cut(
    '<path d="M31 4C18 4 10 13 10 25c0 9 5 13 6 20 1 9 6 15 14 15 9 0 13-6 15-12 2-7 10-10 10-22C55 13 44 4 31 4z"/>',
    `<path ${K} stroke-width="5" d="M20 26c0-8 5-13 12-13 8 0 13 5 13 12 0 8-7 9-9 15"/><path ${K} stroke-width="5" d="M29 25c4-2 7 1 6 5-1 5-8 5-8 11 0 4 2 6 4 6"/>`),
  // Behajlított, izmos kar, ököllel.
  kar: () => cut(
    '<path d="M24 6c-6-2-13 1-13 7 0 3 1 5 2 7L7 43c-2 8 3 14 11 14h28c8 0 13-6 13-13 0-8-6-14-14-14-6 0-10 2-13 5l-6 1 2-14c5-1 8-4 8-9 0-5-6-8-12-7z"/>',
    `<path ${K} stroke-width="3.600" d="M12 21l15 2M26 36c0 5 3 8 7 9M23 13h7"/>`),
  // Lábszár és talp, oldalról, öt ujj nélkül: csizmaként is olvasható.
  lab: () => cut(
    '<path d="M17 4h20c1 0 2 1 2 2l-2 26c4 5 11 7 17 10 5 2 7 6 7 11 0 4-2 7-6 7H17c-5 0-8-4-7-9l5-17-1-28c0-1 1-2 3-2z"/>',
    `<path ${K} stroke-width="3.600" d="M13 15h27M50 60v-7M42 60v-6"/>`),
};

/** Egy testrész ikonja. A színe a szövegé. */
export const cargoSvg = (c: Part): string => `<svg class="cargo" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">${DRAW[c]()}</svg>`;
