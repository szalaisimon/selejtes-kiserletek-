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
  kez: 'Tartsd magadnál a cukorkát az életért, és dobd másra, mielőtt lecsap a kéz!',
  fagyaszto: 'Fagyaszd jégkockává a másikat a LEHELETTEL, fuss neki, és csúsztasd a gödörbe!',
  torony: 'Alulról jön a sav: mássz feljebb! A KAPÁSSAL a fölötted lévő lábát is lerántod.',
  mosas: 'Tartsd a TAPADÁST, vitesd fel magad a dobbal, és engedd el: ess rá a többiekre!',
  talca: 'A tálca arra dől, ahol többen álltok, alatta sav van. Lökd be a többieket! A bombát és a golyót is ellökheted.',
};
