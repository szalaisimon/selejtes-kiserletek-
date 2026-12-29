export const PRACTICE_LIVES = 3;
export const FINALS = {
  szalag: 'SZALAG',
  kez: 'A PÁCIENS KEZE',
  fagyaszto: 'FAGYASZTÓ',
  torony: 'SAVTORONY',
  mosas: 'NAGYMOSÁS',
  talca: 'BILLENŐ TÁLCA',
};
export type FinalId = keyof typeof FINALS;
export const FINAL_IDS = Object.keys(FINALS) as FinalId[];
export const HINTS: Record<Exclude<FinalId, 'szalag'>, string> = {
  kez: 'Tartsd magadnál a cukorkát az életért, és dobd másra, mielőtt lecsap a kéz! Ha nincs nálad, a DOBÁS párnát hajít.',
  fagyaszto: 'Fagyaszd jégkockává a másikat a LEHELETTEL, fuss neki, és csúsztasd a gödörbe!',
  torony: 'Magadtól pattogsz, csak kormányozz a karral! Ess rá a többiek fejére, vagy csapj le rájuk a ZUHANÁSSAL, és kerüld az oldalról lövő savágyúkat!',
  mosas: 'Fuss a forgó dobban, és ugord át, ami jön! A SZAPPANOD körbeér, és téged is elkap. Vigyázz a pattogó mosólabdával!',
  talca: 'A tálca arra dől, ahol többen álltok, alatta sav van. Lökd be a többieket! A bombát és a golyót is ellökheted.',
};
