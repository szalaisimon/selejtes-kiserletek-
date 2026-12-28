export const PRACTICE_LIVES = 3;
export const FINALS = {
  szalag: 'SZALAG',
  centrifuga: 'CENTRIFUGA',
  polcok: 'POLCOK',
  melyhuto: 'MÉLYHŰTŐ',
  mutoasztal: 'MŰTŐASZTAL',
  petri: 'PETRICSÉSZÉK',
};
export type FinalId = keyof typeof FINALS;
export type LayoutId = Exclude<FinalId, 'szalag'>;
export const FINAL_IDS = Object.keys(FINALS) as FinalId[];
export const HINTS: Record<LayoutId, string> = {
  centrifuga: 'A tárcsa magával visz. Fuss a világos lapokra, a fűrészt át is ugorhatod!',
  polcok: 'A felső polcra ugorj fel, a villogó lapról fuss le! A bárd a lábadat célozza.',
  melyhuto: 'Menekülj a repedésekről, mielőtt beszakadnak! A fűrészt át is ugorhatod.',
  mutoasztal: 'Fuss le a csíkos mezőkről! A bárdot át is ugorhatod, a gőzt kerüld el.',
  petri: 'Ugorj át a sav felett a szomszédos csészébe! A villogó csésze veszélyes.',
};
