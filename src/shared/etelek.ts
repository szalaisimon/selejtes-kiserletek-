/** A Pukivacsora teljes éttára. Egy vacsorára ebből öt kerül az étlapra, mindig más összeállításban. */
export const ETELEK = ['pizza', 'hus', 'leves', 'krumpli', 'hal', 'bab', 'sajt', 'tojas', 'kaposzta', 'virsli', 'fank', 'chili'] as const;
export type Etel = (typeof ETELEK)[number];
export const ETEL_NEV: Record<Etel, string> = {
  pizza: 'PIZZA', hus: 'RÁNTOTT HÚS', leves: 'HÚSLEVES', krumpli: 'KRUMPLI', hal: 'HALRUDACSKA', bab: 'BABFŐZELÉK', sajt: 'BÜDÖS SAJT', tojas: 'TÜKÖRTOJÁS', kaposzta: 'KÁPOSZTA', virsli: 'HOTDOG', fank: 'FÁNK', chili: 'CSILI',
};

/**
 * A pukik fajtái, a hangjuk szerint. Nem az ételhez tartoznak: vacsoránként kisorsoljuk, melyik ételtől melyik szól.
 * Az első öt sorrendje kötött, mert a hang véletlenje a sorszámából jön (`EFFECTS`).
 */
export const HANGOK = ['nyulos', 'recsego', 'bugyogo', 'pattogo', 'nyikk', 'morajlo', 'kurtos', 'lufi', 'beragado', 'szirena', 'suttogo', 'lepcsos'] as const;
export type Hang = (typeof HANGOK)[number];
/** A felhők alakja. Ez is minden vacsorán más ételhez kerül. */
export const FELHOK = ['gomoly', 'kocka', 'csiga', 'pamacs', 'buborek', 'sziv', 'csillag', 'karika', 'gomba', 'vihar', 'kigyo', 'tolcser'] as const;
export type Felho = (typeof FELHOK)[number];
/** Az étlap egy sora: ettől az ételtől ma ez a hang jön ki, és így néz ki. */
export interface Fogas { etel: Etel; hang: Hang; felho: Felho }
/** Ennyi fogás van egy étlapon. Ennyi gomb jut a telefonra is. */
export const FOGAS = 5;

/** A két sztár. A sorszámuk a hangoké is: 0 Konor, 1 Kolen. */
export const SZTAROK = ['konor', 'kolen'] as const;
export type Sztar = (typeof SZTAROK)[number];

const tus = (szin: string, vastag: number) => `stroke="${szin}" stroke-width="${vastag}" stroke-linecap="round" stroke-linejoin="round"`;
const K = tus('#163649', 3.4);
/** Olvasás nélkül is felismerhető rajzok, vastag körvonallal. Ugyanez látszik a telefonon és a kijelző tálcáin. */
const RAJZ: Record<Etel, string> = {
  pizza: `<path ${K} fill="#f6c667" d="M9 17Q32 5 55 17L34 58q-2 3-4 0z"/><path ${K} fill="#e9a35f" d="M6 18Q32 2 58 18q2 6-3 7Q32 13 9 25q-5-1-3-7z"/><circle ${K} fill="#ec7f6d" cx="25" cy="29" r="5"/><circle ${K} fill="#ec7f6d" cx="39" cy="31" r="5"/><circle ${K} fill="#ec7f6d" cx="31" cy="44" r="4"/><path ${K} fill="none" d="M44 40v7"/>`,
  hus: `<path ${K} fill="#e8a955" d="M6 33C3 21 11 15 20 15c5-8 18-10 25-5 9 1 15 9 13 18 3 9-3 16-11 17-5 8-16 10-23 5C15 51 8 43 6 33z"/><path fill="none" stroke="#b9772f" stroke-width="3" stroke-linecap="round" d="M15 25l4 2M28 17l4 1M40 17l3 2M14 36l3-1M26 28l4-2M24 42l4 1M49 27l1 4M36 29l2 2"/><circle ${K} fill="#ffe98a" cx="44" cy="45" r="13"/><path fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" d="M44 36v18M36 40l16 10M52 40L36 50"/>`,
  leves: `<path ${K} fill="none" d="M21 14c-4-4 4-6 0-11M33 14c-4-4 4-6 0-11M45 14c-4-4 4-6 0-11"/><path ${K} fill="#f6fcff" d="M5 28h54c0 15-8 27-19 29H24C13 55 5 43 5 28z"/><ellipse ${K} fill="#f5cf6b" cx="32" cy="28" rx="27" ry="8"/><path fill="none" stroke="#fffbe0" stroke-width="3.200" stroke-linecap="round" d="M14 28q4-5 8 0t8 0 8 0 8 0M22 32q4-3 8 0t8 0"/><path ${tus('#e98a4d', 3.4)} fill="none" d="M45 25l4 1"/>`,
  krumpli: `<g ${K} fill="#f8d873"><path d="M17 34L11 10l7-2 7 25zM27 33V5h8v28zM39 34l7-26 7 2-7 25z"/><path d="M22 34l-1-22 6-1 2 23zM35 34l3-24 6 1-2 23z"/></g><path ${K} fill="#f6fcff" d="M10 30q22 9 44 0l-5 29H15z"/><path ${tus('#163649', 2.6)} fill="#ec7f6d" d="M22 34l2 24h-6l-4-26zM42 34l-2 24h6l4-26z"/>`,
  hal: `<g ${K} fill="#e8a955"><rect x="6" y="38" width="42" height="13" rx="4" transform="rotate(-8 27 44)"/><rect x="14" y="24" width="42" height="13" rx="4" transform="rotate(-8 35 30)"/></g><path fill="none" stroke="#b9772f" stroke-width="3" stroke-linecap="round" d="M17 46l3-1M29 44l3 1M39 41l2 1M25 33l3-1M37 31l3 1M47 28l2 1"/><path ${K} fill="#92c9e6" d="M22 12c6-8 17-8 23 0l8-6v13l-8-6c-6 8-17 8-23 0z"/><circle cx="28" cy="11" r="1.900" fill="#163649"/>`,
  bab: `<path ${K} fill="#92c9e6" d="M5 31h54c0 14-8 26-19 28H24C13 57 5 45 5 31z"/><ellipse ${K} fill="#a8573a" cx="32" cy="30" rx="27" ry="10"/><g ${tus('#163649', 2.8)} fill="#d9825a"><path d="M13 29c-2-6 5-9 9-6 3 2 5 1 6 4s-3 6-6 5c-4-1-7 1-9-3zM32 33c0-6 7-7 10-4 3 2 6 2 6 5s-5 5-8 3c-3-1-7 0-8-4zM33 21c2-5 8-4 10-1 2 2 5 3 3 6s-6 1-8 0-7-1-5-5z"/></g><path fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" d="M14 42c2 5 5 8 9 10"/>`,
  sajt: `<path ${K} fill="#ffd75e" d="M5 34L41 11q15 3 18 19v23H5z"/><path ${K} fill="#ffe89a" d="M5 34L41 11q15 3 18 19z"/><g ${tus('#163649', 2.8)} fill="#dba02f"><circle cx="19" cy="44" r="5"/><circle cx="40" cy="41" r="3.600"/><circle cx="50" cy="48" r="4"/><ellipse cx="40" cy="22" rx="5" ry="3"/></g><path ${tus('#6bb04a', 3)} fill="none" d="M10 9c4-4-4-5 0-8M20 12c4-4-4-5 0-8"/>`,
  tojas: `<path ${K} fill="#fbffff" d="M9 26c-2-9 8-9 13-13 6-5 14-5 19 1 4 5 13 3 16 12 3 8-4 11-5 18-1 8-9 7-15 10-7 4-13-1-17-4C12 46 4 44 5 36c0-4 5-5 4-10z"/><circle ${K} fill="#ffb930" cx="32" cy="32" r="12"/><path fill="none" stroke="#fff6cf" stroke-width="3.600" stroke-linecap="round" d="M25 31c1-4 3-6 7-6"/>`,
  kaposzta: `<path ${K} fill="#7cc36a" d="M4 36c-1-12 7-15 12-16 2-9 10-13 17-12 9-1 14 5 15 12 8 2 13 8 12 17-1 12-12 21-28 21S5 48 4 36z"/><path ${K} fill="#bfe79b" d="M14 37c-2-12 7-21 18-21s20 9 18 21c-1 9-9 15-18 15s-17-6-18-15z"/><path ${tus('#5a9d4c', 3)} fill="none" d="M32 51V24M32 42c-7-1-11-5-12-11M32 42c7-1 11-5 12-11M32 32l-5-6M32 32l5-6"/>`,
  virsli: `<g transform="rotate(-24 32 32)"><rect ${K} fill="#e8a955" x="7" y="17" width="50" height="30" rx="15"/><rect ${K} fill="#d8553f" x="1" y="25" width="62" height="14" rx="7"/><path fill="none" stroke="#ffe15a" stroke-width="4.400" stroke-linecap="round" stroke-linejoin="round" d="M9 34l7-5 8 6 8-6 8 6 8-6 7 5"/></g>`,
  fank: `<circle ${K} fill="#e0a05a" cx="32" cy="33" r="26"/><path ${K} fill="#f58fbf" d="M8 31C9 17 20 8 32 8s23 9 24 23c1 7-5 8-8 5-3 7-9 6-11 2-4 6-10 5-12 0-3 4-8 3-9-2-4 3-8 0-8-5z"/><circle ${K} fill="#f6fcff" cx="32" cy="31" r="8"/><path fill="none" stroke-width="3.600" stroke-linecap="round" stroke="#fff6a8" d="M18 22l3-3M45 18l3 3M31 14h3"/><path fill="none" stroke-width="3.600" stroke-linecap="round" stroke="#7fd4ff" d="M24 15l2 2M38 13l3 2M15 30l2-2M48 29l1 3"/>`,
  chili: `<path ${K} fill="#e23d33" d="M37 16c10-1 16 6 14 16C48 47 31 58 8 59c-3 0-4-3-1-4 12-5 17-12 19-23 1-9 4-15 11-16z"/><path ${K} fill="#5fae49" d="M29 20c2-7 9-9 14-7 6 1 10 6 9 12-4-3-7-3-10-1-4-4-8-5-13-4z"/><path ${tus('#163649', 7)} fill="none" d="M43 13c0-5 3-8 7-9"/><path ${tus('#5fae49', 3.4)} fill="none" d="M43 13c0-5 3-8 7-9"/><path fill="none" stroke="#ff9d8c" stroke-width="3.400" stroke-linecap="round" d="M34 28c-1 9-4 15-9 20"/>`,
};
/** Önálló kép is lehet belőle (`data:`), ezért van rajta névtér. */
export const etelSvg = (e: Etel): string => `<svg class="etel" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">${RAJZ[e]}</svg>`;
