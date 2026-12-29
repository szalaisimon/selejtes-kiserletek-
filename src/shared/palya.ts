/** A Páciens: a közös pálya adatai. A szerver írja, a kijelző és a telefon rajzolja. A mezők térbeli helye: `src/display/palyaadat.ts`. */
export const PARTS = ['agy', 'sziv', 'szem', 'ful', 'kar', 'lab'] as const;
export type Part = (typeof PARTS)[number];
/** Név, és ragozva: "egy szemet visz". */
export const PART_NAMES: Record<Part, string> = { agy: 'Agy', sziv: 'Szív', szem: 'Szem', ful: 'Fül', kar: 'Kar', lab: 'Láb' };
export const PART_ACC: Record<Part, string> = { agy: 'agyat', sziv: 'szívet', szem: 'szemet', ful: 'fület', kar: 'kart', lab: 'lábat' };

/** A régi telefonok még nem ismerik az `Object.fromEntries`-t. */
const parok = <T>(lista: readonly (readonly [string, T])[]): Record<string, T> => lista.reduce<Record<string, T>>((o, [k, v]) => { o[k] = v; return o; }, {});

export interface Field { part?: Part; palm?: true }

/** A gombok helye a modell eredeti rögzítési pontjain. A ritkább út a két kart is bejárja. */
const anchors = {
  has: [0,2,4,6,8,10,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,40],
  rovid1: [42,43], kar1: [44,46,48,50,52,54,56,58,60,62],
  mell: [64,66,68,69], rovid2: [70], kar2: [71,73,75,77,79,80,82,84,86,88,90],
  fej: [91,93,95,97,99],
};
export const TRACK = Object.values(anchors).flat();
export const SECTIONS = parok(Object.entries(anchors).map(([k,v]) => [k, v.length])) as Record<keyof typeof anchors, number>;
export type Section = keyof typeof SECTIONS;
export const FIRST = parok(Object.keys(SECTIONS).map((k, i, all) => [k, all.slice(0, i).reduce((n, s) => n + SECTIONS[s as Section], 0)])) as Record<Section, number>;
export const FIELD_COUNT = Object.values(SECTIONS).reduce((a, b) => a + b, 0);
/** Az agy: aki ide ér, felébreszti a Pácienst. */
export const GOAL = FIELD_COUNT;
/** Az első ennyi mező van a lábon. */
export const LEG = 6;
export const sectionOf = (id: number): Section | 'agy' => (Object.keys(SECTIONS) as Section[]).find((s) => id >= FIRST[s] && id < FIRST[s] + SECTIONS[s]) ?? 'agy';

const at = (s: Section, i: number) => FIRST[s] + i;
const PART_FIELDS: [Section, number, Part][] = [
  ['has', 2, 'lab'], ['has', 8, 'szem'], ['has', 13, 'ful'], ['has', 18, 'agy'],
  ['kar1', 2, 'kar'], ['kar1', 8, 'sziv'], ['kar2', 2, 'lab'], ['kar2', 8, 'kar'],
  ['mell', 2, 'sziv'], ['fej', 2, 'szem'],
];
export const PALMS: readonly number[] = [at('kar1', 5), at('kar2', 5)];
/** A három kapu: mindhárom közös útszakaszon áll, ezért senki sem kerülheti ki. Aki elsőként ér oda vagy halad át rajta, plusz életet kap. */
export const GATES: readonly number[] = [at('has', 5), at('has', 16), at('mell', 1)];
/** Ennyi plusz élet jár egy kapuért, az agyért elsőként, és az agyért később. */
export const GATE_LIVES = 1, BRAIN_LIVES = [2, 1] as const;
/** A döntőben ennyi a legtöbb induló élet, és legfeljebb ennyivel indulhat bárki kevesebbel, mint a legtöbb élettel érkező. */
export const FINAL_MAX = 6, FINAL_GAP = 2;
/** A döntő igazított induló életei. `own`: a táblán gyűjtött életek, `playing`: ki játszik. A sorrendet nem fordítja meg, csak a különbséget szűkíti. */
export function startLives(own: readonly number[], playing: readonly boolean[]): number[] {
  const top = Math.min(FINAL_MAX, Math.max(0, ...own.filter((_, i) => playing[i])));
  return own.map((n) => Math.min(FINAL_MAX, Math.max(n, top - FINAL_GAP)));
}
/** A rövid játszma innen, a has szélétől indul. */
export const SHORT_START = at('has', 6);
export const FIELDS: readonly Field[] = (() => {
  const f: Field[] = Array.from({ length: FIELD_COUNT }, () => ({}));
  for (const [s, i, part] of PART_FIELDS) f[at(s, i)] = { part };
  for (const id of PALMS) f[id] = { palm: true };
  return f;
})();

/** A két válaszút: az utolsó közös mező. A `kar` útvonal a kerülő. */
export const FORKS = [
  { from: at('mell', 0) - SECTIONS.kar1 - SECTIONS.rovid1 - 1, arm: FIRST.kar1, short: FIRST.rovid1, armEnd: at('kar1', SECTIONS.kar1 - 1), shortEnd: at('rovid1', SECTIONS.rovid1 - 1), join: FIRST.mell },
  { from: at('mell', SECTIONS.mell - 1), arm: FIRST.kar2, short: FIRST.rovid2, armEnd: at('kar2', SECTIONS.kar2 - 1), shortEnd: at('rovid2', SECTIONS.rovid2 - 1), join: FIRST.fej },
] as const;
/** Melyik kart választotta a két válaszútnál. `null`: még nem döntött. */
export type Route = [boolean | null, boolean | null];
/** A következő mező. `null`: előbb dönteni kell. */
export function after(id: number, route: Route): number | null {
  const f = FORKS.findIndex((x) => x.from === id);
  if (f >= 0) return route[f] === null ? null : route[f] ? FORKS[f].arm : FORKS[f].short;
  for (const x of FORKS) if (id === x.armEnd || id === x.shortEnd) return x.join;
  return Math.min(GOAL, id + 1);
}
export function before(id: number, route: Route): number {
  FORKS.forEach((x) => { if (id === x.arm || id === x.short) id = x.from + 1; });
  const f = FORKS.findIndex((x) => x.join === id);
  if (f >= 0) return route[f] ? FORKS[f].armEnd : FORKS[f].shortEnd;
  return Math.max(0, id - 1);
}
/** Ennyi lépés az agy, ha innen már a rövid úton megy. */
export const togo: readonly number[] = Array.from({ length: GOAL + 1 }, (_, id) => { let n = 0; for (let at = id; at !== GOAL; at = after(at, [false, false])!) n++; return n; });

export type Length = 'rovid' | 'kozepes' | 'hosszu';
/** A mezőazonosítók stabilak. Az út hossza a terv éleiből adódik, nem a sorszámokból. */
export type Organ = 'gyomor' | 'szaj' | 'agy';
export interface Room { organ: Organ; entry: number; steps: number[]; exit: number }
/**
 * A szobák saját eseménye: azzal történhet, aki ott állt meg. Kicsit arrébb teszi, de a szobából sosem viszi ki.
 * gyomor: `boff` (egy böffentés buborékban felviszi, és arrébb pottyantja). szaj: `ragaszt` (a nyelv valaki máshoz ragasztja), `izlik` (eggyel beljebb nyalja), `kopi` (eggyel hátrébb köpi).
 * agy: `csere` (egy rossz gondolat megcserél két bábut), `otlet` (eggyel előre), `felejt` (eggyel hátra).
 */
export type RoomEventKind = 'boff' | 'ragaszt' | 'izlik' | 'kopi' | 'csere' | 'otlet' | 'felejt';
export interface RoomEvent { organ: Organ; kind: RoomEventKind; slot: number; from: number; to: number; /** A másik érintett. Csak cserénél mozdul. */ other: number | null }
/** Ilyen eséllyel történik meg, körönként és szobánként legfeljebb egyszer. */
export const ROOM_CHANCE = 0.4;
/** Ennyi mp egy esemény, és ennyinél derül ki, mi lett a vége. */
export const EVENT_TIME = 4.6, EVENT_REVEAL = 1.4;
export interface Plan {
  sneeze:number; surgery:number;
  tooth: number;
  rooms: Room[];
  start: number;
  rounds: number;
  next: Record<number, number>;
  prev: Record<number, number>;
  left: number[];
}
export function basePlan(start: number, rounds: number): Plan {
  return { sneeze:-1,surgery:-1,tooth: -1, rooms: [], start, rounds, next: {}, prev: {}, left: [...togo] };
}
export const forward = (p: Plan, id: number, way: Route) => p.next[id] ?? after(id, way);
export const backward = (p: Plan, id: number, way: Route) => id === p.start ? id : p.prev[id] ?? before(id, way);

/** Egy ugrás ideje mp-ben a mezők között, és a szünet a lépés végén. */
export const HOP = 0.34, SETTLE = 1;
/** A tüsszentés utáni szünet: a mondatát el kell olvasni, ezért nem rövidült a lépkedéssel együtt. */
export const SNEEZE_SETTLE = 1.54;
/** A bábu ennyi mp-ig még áll a szakasz elején, amíg a kamera odaér. */
export const WALK_DELAY = 0.45;
/** Hol tart az úton `t` mp-cel a lépés kezdete után: 0 a kiindulás, `steps` a cél. A kép és a felirat is ebből számol. */
export const walkAt = (t: number, steps: number): number => Math.max(0, Math.min(steps, (t - WALK_DELAY) / HOP));
/** `phase`: melyik szakasz ideje, a tüsszentésé hosszabb. */
export const walkTime = (paths: readonly (readonly number[])[], phase: 'lepes' | 'tusszentes' = 'lepes') => { const n = Math.max(0, ...paths.map((p) => p.length - 1)); return n > 0 ? n * HOP + (phase === 'lepes' ? SETTLE : SNEEZE_SETTLE) : 0; };

/** A játékos dob, esetleg utat választ, majd a szerver léptet és elszámolja a mezőt. */
export type BoardPhase = 'szabaly' | 'helyezes' | 'dobas' | 'ut' | 'mutet' | 'tusszentes' | 'esemeny' | 'fog' | 'lepes' | 'szedes' | 'valasztas' | 'sorsolas' | 'csata' | 'kijarat' | 'agy';
export const PAGES = 4;
/** Szerver és kijelző ugyanazt az idővonalat használja. */
export const DRAW = { preview: 1.8, spin: 4.2, result: 2.5 };
/** Ennyi ideig jelenti be a kijelző a félidei nagy csatát. */
export const CSATA_IDO = 5.6;
/** Hányadik kör után jön a nagy csata: nagyjából a játszma felénél. */
export const CSATA_KOR: Record<Length, number> = { rovid: 3, kozepes: 5, hosszu: 6 };
export const DRAW_TIME = DRAW.preview + DRAW.spin + DRAW.result;
/** Egy testrész gazdát cserél. `from` null: a pályáról jött, `to` null: elveszett. */
export interface Gain { part: Part; to: number | null; from: number | null }

/** Minden tömb hely (0-5) szerint indexelt, kivéve ahol más van írva. Csak eseménykor változik, nem képkockánként. */
export interface BoardState {
  finalDraw:boolean;
  plan: Plan;
  tooth:number;
  phase: BoardPhase; round: number; /** Legfeljebb ennyi kör. */ rounds: number;
  /** Dobási sorrend és az éppen soron lévő hely. */
  order: number[]; turn: number | null;
  /** Hányadik szabályoldal, és ki olvasta már el. */
  page: number;
  playing: boolean[];
  /** Hol áll a mostani szakasz VÉGÉN, és milyen mezőkön át jut oda (a kiinduló mezővel kezdve; üres, ha nem mozdul). */
  at: number[]; paths: number[][];
  parts: Part[][]; route: Route[];
  place: (number | null)[];
  /** Ráadás lépés a helyezésért. */
  bonus: number[];
  /** A dobás: egy kocka. `null`: még nem dobott. */
  dice: (number[] | null)[];
  /** Kész van-e a mostani kérdéssel (dobott, választott, elolvasta). */
  ready: boolean[];
  /** Ki áll válaszútnál, és melyiknél. */
  fork: (number | null)[];
  /** Kik kaptak vagy vesztettek testrészt a mostani szakaszban. */
  gains: Gain[];
  /** Az éppen zajló szobaesemény. A bábuk helye (`at`) ilyenkor már a végállapot. */
  event: RoomEvent | null;
  palmed: number[];
  /** Ki ért oda elsőként az egyes kapukhoz. `null`: még szabad, -1: már senkié. `opened`: amelyiket épp most vitték el. */
  gates: (number | null)[]; opened: number[];
  /** Aki a következő játékot választja, a kínálat, és a döntése. */
  chooser: number | null; offer: string[]; chosen: string | null;
  /** Akik felébresztették a Pácienst; üres, ha magától ébredt. `lives`: a táblán gyűjtött életek, `start`: ennyivel indulnak a döntőben (`startLives`). */
  wakers: number[]; lives: number[]; start: number[];
  /** A meccs számai a végi díjakhoz. */
  stats: BoardStats[];
}
/** `wins`, `seconds`, `lasts`: helyezések a minijátékokban, `sixes`: hatos dobások, a többi a játékokból gyűlik (`src/server/statisztika.ts`). */
export const STATS = ['wins', 'seconds', 'lasts', 'sixes', 'flat', 'close', 'shoves', 'eyes', 'farts', 'booms', 'acid', 'foam', 'trails', 'drops'] as const;
export type Stat = (typeof STATS)[number];
export type BoardStats = Record<Stat, number>;
export const noStats = (): BoardStats => parok(STATS.map((s) => [s, 0])) as BoardStats;

/** Egy gomb a telefonon. */
export interface PhoneButton { label: string; sub?: string; /** Játékost jelöl. */ slot?: number; part?: Part; /** Minijátékot jelöl. */ game?: string }
/** Amit a telefon a pálya alatt mutat. A szövegek készen jönnek, a telefon csak kirajzolja. */
export interface PhoneBoard {
  parts: Part[];
  /** Ennyi mező van még az agyig. */
  left: number;
  /** Ennyi élettel indulna most a döntőben, az igazítás után. */
  lives: number;
  title: string; text: string;
  /** Amit most eldönthet. `id`: erre a kérdésre válaszol, így egy elkésett koppintás nem szól bele a következőbe. */
  ask: { id: string; buttons: PhoneButton[]; /** Azonnal, minden érintésre küld: reflexhez, nyomkodáshoz. */ fast: boolean } | null;
}
