/** A kamera elfordulása fokban. A kar ehhez igazodik. */
export const YAW = 32;
/** `talpon`: él, `lapos`: rácsapódott a fedél, a menet végéig rákenve marad. */
export type Where = 'ures' | 'talpon' | 'lapos';

/** Hogyan dől a ház: menetenként más ritmus. A csapás előtt mindig ugyanannyi ideig zuhan. */
export const RITMUSOK = ['NYIKORGÓS HÁZ', 'KAPKODÓS HÁZ', 'MEGGONDOLJA MAGÁT', 'HÚZZA AZ IDŐT'] as const;
export interface HazState {
  kind: 'haz';
  /** A `RITMUSOK` sorszáma. */ ritmus: number; /** Hányadik menet, 0-tól: a ház színe. */ round: number;
  /** `var`: zárt ablakok, visszaszámlálás. `fut`: kinyíltak az ablakok, kattan, aztán zuhan a fedél. `lent`: lecsapott. `fel`: felnyílik, rajta a laposak. */
  phase: 'var' | 'fut' | 'lent' | 'fel';
  /** A szakaszból eltelt mp. */
  t: number;
  /** Melyik lap (`LAPOK`), tükrözve van-e, és nyitva vannak-e az ablakok. */
  lap: number; flip: boolean; open: boolean;
  /** Fordulni készül: mindjárt vált a `flip`, és minden ablak átkerül. */
  turn: boolean;
  /** Mennyire dőlt el: 0 áll, 1 a lapon fekszik. */
  fall: number;
  /** Hányat kattant eddig a fedél, 0-3. 4: zuhan. */
  step: number;
  /** Ablakonként a gazdája, -1: szabad. Csapáskor pontosan ők maradnak talpon. */
  owner: number[];
  where: Where[];
  /** A lökés töltöttsége helyenként, 1: kész. */
  dash: number[];
}

/** A fedél a z = HINGE vonal körül fordul, ezért egy `h` magasan lévő pont a lapon HINGE + h-nál ér le. */
export const HINGE = -4.4;
export const WIDTH = 17, WALL = 7.3, THICK = 0.5;
/** Eddig mehetnek a figurák: oldalra, illetve a tengelytől mérve. A fedél ennél mindenhol nagyobb. */
export const SIDE = 7.6, NEAR = 0.95, FAR = 6.8;
/** Minden ablak egyforma. Két test nem fér el benne: egy ablak, egy hely. */
export const W = 2.6, TALL = 2.5;

/** Egy ablak közepe: `x`, és a távolsága a tengelytől (`h`). */
export interface Spot { x: number; h: number }
const lap = (...at: [x: number, h: number][]): Spot[] => at.map(([x, h]) => ({ x, h }));

/** Ugyanez a sorrend és ugyanezek a számok vannak az art/labor/haz.py-ban (`HAZAK`): a glb `haz_NN` részei. */
export const LAPOK: readonly (readonly Spot[])[] = [
  lap([-6.1, 2.3], [-2.1, 5.2], [2.1, 2.2], [6.1, 5.1]), lap([-6.1, 3.7], [-2.1, 2], [2.1, 5.4], [6.1, 3.7]), lap([-4.6, 1.9], [-4.6, 5.5], [4.6, 1.9], [4.6, 5.5]),
  lap([-5.6, 5.3], [0.2, 2.3], [5.8, 4.8]), lap([-6.1, 2.4], [-0.4, 5.4], [6, 2.2]), lap([-4.2, 2.2], [1.2, 4.8], [6.1, 3]), lap([-3.4, 2.1], [0, 5.4], [3.4, 2.1]),
  lap([-5.6, 3.2], [4.2, 5]), lap([-1.8, 5.3], [5.8, 2.4]), lap([-6.1, 5.2], [1.8, 2.2]), lap([-2.6, 3.7], [2.6, 3.7]),
  lap([0, 3.9]), lap([-4.6, 4.6]), lap([3.6, 2.4]), lap([-1.9, 5.4]),
];
const MIRRORED = LAPOK.map((all) => all.map((o) => ({ ...o, x: -o.x })));
export const spots = (lap: number, flip: boolean): readonly Spot[] => (flip ? MIRRORED : LAPOK)[lap];

/** Átfordulva minden ablaka máshová kerül-e: aki a régi helyén marad, az biztosan kint van. */
export const moves = (lap: number) => LAPOK[lap].every((o) => MIRRORED[lap].every((p) => Math.abs(p.x - o.x) > W / 2 || Math.abs(p.h - o.h) > TALL / 2));

/** Ennyi ablak nyílik menetenként, 2, 3, ... 6 játékosnál. Mindig kevesebb, mint a játékos. */
export const PLACES: readonly (readonly number[])[] = [[1, 1, 1, 1, 1], [2, 2, 1, 1, 1], [3, 2, 2, 1, 1], [4, 3, 2, 2, 1], [4, 3, 3, 2, 1]];
export const ROUNDS = 5;

/** Benne van-e az ablakban egy pont, a keretétől legalább `edge` távolságra? `far`: távolság a tengelytől. */
export const within = (o: Spot, x: number, far: number, edge: number) => Math.abs(x - o.x) <= W / 2 - edge && Math.abs(far - o.h) <= TALL / 2 - edge;
