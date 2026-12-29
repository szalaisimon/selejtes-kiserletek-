/** A három gép, ebben a sorrendben mutatkoznak be. */
export const GEPEK = ['pres', 'kar', 'trutyi'] as const;
export type Gep = (typeof GEPEK)[number];
export const FELIRAT: Record<Gep, string> = { pres: 'PRÉS', kar: 'KAR', trutyi: 'TRUTYI' };

/** A szalag fele hossza és szélessége. A daráló a bal végén van, a szalag -x felé visz. */
export const HALF_X = 9, HALF_Z = 3.6;
/** A prés mezői: 5 oszlop, 2 sor, egy mező oldala. */
export const OSZLOP = 5, SOR = 2, MEZO = 3.6;
export const mezoX = (n: number) => (n % OSZLOP - (OSZLOP - 1) / 2) * MEZO;
export const mezoZ = (n: number) => (Math.floor(n / OSZLOP) - 0.5) * MEZO;
/**
 * A szomszédos présfejek egyetlen veszélyzónát alkotnak, csak a külső szélük elnéző.
 * A kis négyzet mindegyik sarka alá kell hogy essen. Negatív ráhagyás a hajszálon múló meneküléshez.
 */
export function alatta(m: number, x: number, z: number, elnez = 0.15): boolean {
  const aktiv = (x: number, z: number) => {
    const c = Math.floor((x + HALF_X) / MEZO), s = Math.floor((z + HALF_Z) / MEZO);
    return c >= 0 && c < OSZLOP && s >= 0 && s < SOR && !!(m >> (s * OSZLOP + c) & 1);
  };
  if (!elnez) return aktiv(x, z);
  const a = aktiv(x - elnez, z - elnez), b = aktiv(x + elnez, z - elnez);
  const c = aktiv(x - elnez, z + elnez), d = aktiv(x + elnez, z + elnez);
  return elnez > 0 ? a && b && c && d : a || b || c || d;
}
/** Itt áll a kar, amíg nem söpör: a jobb, illetve a bal oldalon. */
export const KAR_ALL = 10.3;
/** A présfej útja a csapás körül, mp: ennyi alatt ér le, ennyit marad lent, ennyi alatt megy vissza. */
export const CSAP = { le: 0.12, lent: 0.32, fel: 0.45 };
/** A trutyi résének fele. A kirajzolt rés ekkora, a találat csak ennél kijjebb számít. */
export const RES = 1.75;
/** A kiesettek erkélye a szalag mögött. */
export const ERKELY = { y: 1.5, z: -5.9, x: [-5.2, -2.6, 0, 2.6, 5.2] };

/** Ennyi élettel lehet legfeljebb indulni: egy alap, hat testrész, és kettő annak, aki felébresztette a Pácienst. */
export const MAXELET = 12;
/** A letépett darab: hatféle van, a szalagon ilyen magasan fekszik a közepe. */
export const DARABFAJTA = 6, DARAB_Y = 0.42;

/** Egy letépett darab. Aki elkapja, mielőtt a daráló megeszi, annak egy élettel több. `mi`: melyik testrész, `slot`: kié volt. */
export interface Darab { id: number; slot: number; mi: number; x: number; y: number; z: number }
export interface Csik { x: number; w: number; /** A rés közepe, z. */ res: number }
export interface DontoState {
  /** Amíg a bemelegítés tart: melyik csapda mutatkozik be éppen. Közben senki sem veszít életet. */
  bemutato?: import('./bemutato.ts').BemutatoAllapot;
  /** A Billenő tálca saját állapota. */
  talca?: import('./talca/state.ts').TalcaState;
  /** A többi saját szabályú döntőé. Mindig legfeljebb egy van kitöltve, a kijelző ebből tudja, melyik pályát rajzolja. */
  kez?: import('./kez/state.ts').KezState;
  fagyaszto?: import('./fagyaszto/state.ts').FagyasztoState;
  torony?: import('./torony/state.ts').ToronyState;
  mosas?: import('./mosas/state.ts').MosasState;
  kind: 'donto';
  /** `be`: a szalag elindul, `megy`, `vege`: eldőlt a győzelem. */
  phase: 'be' | 'megy' | 'vege'; t: number;
  /** Helyenként az életek: 0 kiesett, -1 üres hely. */
  lives: number[];
  /** Az utolsó túlélő helye, játék közben üres. */
  win: number[];
  /** Még ennyi mp-ig védett. */
  ved: number[];
  /** Milyen gyorsan visz a szalag a daráló felé. */
  szalag: number;
  /** `m`: a lecsapó mezők bitjei, `k`: mennyi van még a csapásig (mp), utána negatív. `warn`: mennyi volt eredetileg. */
  pres: { m: number; k: number; warn: number } | null;
  /** `v`: sebesség, álltában 0. `k`: mennyi van még az indulásig (mp), `null`: nem készül. `ir`: merre indul. */
  kar: { x: number; v: number; ir: number; k: number | null };
  /** `k`: mennyi van még az érkezésig. */
  trutyi: { k: number; v: number; csik: Csik[] } | null;
  /** A szalagon heverő és a még repülő darabok. */
  darabok: Darab[];
  /** Miből választanak a kiesettek, és ki mire szavazott (0, 1, -1: még semmire). */
  lap: [Gep, Gep]; szavazat: number[]; voting: boolean; rush: boolean;
}

/** Melyik döntő állapota ez. A saját mező hiánya a Szalag. */
export const SAJAT = ['kez', 'fagyaszto', 'torony', 'mosas', 'talca'] as const;
export const melyikDonto = (s: DontoState) => SAJAT.find((id) => s[id]) ?? 'szalag';
