/** A Pukivacsora öt étele. A sorrend a telefon gombjaié (v1-v5), a hangoké és a felhőké is. */
export const ETELEK = ['pizza', 'hus', 'leves', 'krumpli', 'hal'] as const;
export type Etel = (typeof ETELEK)[number];
export const ETEL_NEV: Record<Etel, string> = { pizza: 'PIZZA', hus: 'RÁNTOTT HÚS', leves: 'HÚSLEVES', krumpli: 'KRUMPLI', hal: 'HALRUDACSKA' };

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
};
/** Önálló kép is lehet belőle (`data:`), ezért van rajta névtér. */
export const etelSvg = (e: Etel): string => `<svg class="etel" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">${RAJZ[e]}</svg>`;
