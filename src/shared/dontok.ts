export const PRACTICE_LIVES = 3;
export const FINALS = {
  szalag: 'SZALAG',
  centrifuga: 'CENTRIFUGA',
  polcok: 'POLCOK',
  melyhuto: 'MÉLYHŰTŐ',
  mutoasztal: 'MŰTŐASZTAL',
  talca: 'BILLENŐ TÁLCA',
};
export type FinalId = keyof typeof FINALS;
/** A közös, lapokból álló pályák. A Szalagnak és a Billenő tálcának saját szabálya van. */
export type LayoutId = Exclude<FinalId, 'szalag' | 'talca'>;
export const FINAL_IDS = Object.keys(FINALS) as FinalId[];
export const HINTS: Record<Exclude<FinalId, 'szalag'>, string> = {
  centrifuga: 'A tárcsa magával visz. Fuss a világos lapokra, a fűrészt át is ugorhatod!',
  polcok: 'A felső polcra ugorj fel, a villogó lapról fuss le! A bárd a lábadat célozza.',
  melyhuto: 'Menekülj a repedésekről, mielőtt beszakadnak! A fűrészt át is ugorhatod.',
  mutoasztal: 'Fuss le a csíkos mezőkről! A bárdot át is ugorhatod, a gőzt kerüld el.',
  talca: 'A tálca arra dől, ahol többen álltok, alatta sav van. Lökd be a többieket! A bombát és a golyót is ellökheted.',
};
