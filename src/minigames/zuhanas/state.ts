/** A világ itt álló: x jobbra, y felfelé. A figurák helyben zuhannak, az ég jön felfelé mellettük. */
/** A felhőfolyosó félszélessége, és eddig mehet egy figura közepe. */
export const FAL = 10, SZEL = FAL - 0.75;
/** A figura közepének magassága szintenként: 0 a legbiztonságosabb, a 2 után a viharfelhő jön. */
export const SZINTEK = [0.2, 2.7, 5.2] as const;
/** Itt van a viharfelhő alja, amíg meg nem indul lefelé, és itt tűnnek el az akadályok. */
export const VIHAR = 7.3, ALUL = -11;
/** A figura félmagassága és félszélessége, meg egy akadály félmagassága. */
export const TEST = 0.72, VALL = 0.48, VASTAG = 0.42;

/** Egy sor akadály. `tomb`: a zárt darabok [x közepe, félszélesség]. `fajta`: hogyan nézzen ki, a `FAJTAK` egyike: mind ugyanakkora. */
export const FAJTAK = ['cso', 'gerenda', 'gomoly', 'varju', 'ruha', 'zongora'] as const;
/** Minden menetben más napszak van: délelőtt, naplemente, hajnal. */
export const NAPSZAKOK = 3;
export interface Sor { id: number; y: number; fajta: (typeof FAJTAK)[number]; tomb: [number, number][] }
/** Fújó felhő az egyik szélen, vízszintesen fúj. `dir`: merre, 1 jobbra. */
export interface Szel { id: number; y: number; dir: 1 | -1 }
export interface Targy { id: number; x: number; y: number }
export interface ZuhanasState {
  kind: 'zuhanas'; phase: 'indul' | 'megy' | 'vege'; menet: number; t: number; napszak: number;
  /** Esési sebesség: ennyivel jönnek felfelé a dolgok, egység/mp. */
  v: number;
  /** A viharfelhő aljának magassága. */
  vihar: number;
  /** Akit most céloz a villám, és mennyi mp múlva csap le. */
  villam: { slot: number; left: number } | null;
  /** Akik a harmadik ütközés után a felhőben ragadtak, és a villámra várnak. */
  fogva: number[];
  sorok: Sor[]; szelek: Szel[];
  /** Felszedhető nehezékek, és a kiesettek ledobott csavarjai. */
  sulyok: Targy[]; csavarok: Targy[];
  /** Helyenként: hányadik szinten van (3: kiesett), védett-e épp, és mennyi mp múlva dobhat újra (csak a kiesettnél). */
  szint: number[]; vedett: boolean[]; toltes: number[];
}
