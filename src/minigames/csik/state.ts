/** `ved`: most tért vissza, még nem halhat meg, `megy`: csúszik, `kint`: meghalt, mindjárt visszajön. */
export type Mark = 'ures' | 'ved' | 'megy' | 'kint';

/** A csíkokat nem küldjük: a kijelző a figurák útjából maga építi, a szerver csak a hosszukat mondja meg. */
export interface CsikState {
  kind: 'csik';
  /** `be`: a helyükön várnak, `megy`: megy a játék. */
  phase: 'be' | 'megy';
  /** A kezdés óta eltelt mp. */
  t: number;
  marks: Mark[];
  /** Milyen hosszú most a csíkja. */
  len: number[];
  /** Az egyedüli vezető, akin a korona van: kétszeres pontot ér. -1, ha nincs ilyen. */
  king: number;
  /** Cseppek, helyenként egy szám: 0 nincs, különben `pack`. Egy csepp végig ugyanazon a helyen marad a tömbben. */
  drops: number[];
}

export const SECONDS = 60;
/** Az utolsó ennyi mp-ben több a csepp és gyorsabb a tempó. */
export const FINALE = 20;
/** Ennyi mp után kerül elő a korona. */
export const CROWN = 12;
/** Ennyi idő alatt pottyan vissza az asztalra. */
export const FLIGHT = 0.55;
/** Ezen belül járhat a figura közepe, `ROUND` sugarú sarkokkal. A tálca belső fala ennél 0,75-tel van kijjebb. */
export const HALF_X = 13.85, HALF_Z = 7.55, ROUND = 1.55;
/** A csík vége ennyin belül elvékonyodik, az már szárad, abba nem lehet belehalni. */
export const DRY = 1.4;
export const MAX_LENGTH = 18, MAX_DROPS = 60;

/** Az asztal saját cseppje. Kisebb szám: annak a játékosnak a színe, akiből lett. */
export const FREE = 6;
/** Aranycsepp: ennyi pontot ér, és ennyi cseppnyit nő tőle, aki megeszi. */
export const ARANY = 7, ARANY_PONT = 5, ARANY_NO = 2;
/** Cseppeső: ennyi mp-enként rajzol egy alakot a tálcára, a közepén aranycseppel. Az alakok egy kb. 4 egység sugarú körben férnek el. */
export const ESO = { elso: 8, minden: 10, koz: 0.06, mag: 3.6 };
const kor = (n: number, f: (a: number) => [number, number]) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
export const ALAKOK: { nev: string; pont: [number, number][] }[] = [
  { nev: 'kör', pont: kor(14, (a) => [Math.sin(a), Math.cos(a)]) },
  { nev: 'szív', pont: kor(16, (a) => [Math.sin(a) ** 3 * 1.05, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]) },
  { nev: 'csillag', pont: kor(15, (a) => { const k = Math.round(a / (Math.PI * 2) * 15), r = k % 3 ? 0.62 : 1.12; return [Math.sin(a) * r, -Math.cos(a) * r]; }) },
  { nev: 'kígyó', pont: Array.from({ length: 15 }, (_, i) => [(i / 14 - 0.5) * 4.4, 0.75 * Math.sin(i / 14 * Math.PI * 4)]) },
  { nev: 'mosoly', pont: [...Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8 - 0.5) * 2.5; return [Math.sin(a), Math.cos(a)]; }), [-0.5, -0.75], [-0.5, -0.45], [0.5, -0.75], [0.5, -0.45]] },
  { nev: 'nyíl', pont: [...Array.from({ length: 7 }, (_, i): [number, number] => [-1.5 + i * 0.4, 0]), [1.35, 0], [0.95, -0.4], [0.95, 0.4], [0.55, -0.8], [0.55, 0.8]] },
];
export const pack = (x: number, z: number, kind: number) => (kind + 1) * 1e6 + Math.round((x + 16) * 10) * 1e3 + Math.round((z + 10) * 10);
export const dropX = (n: number) => Math.floor(n % 1e6 / 1e3) / 10 - 16;
export const dropZ = (n: number) => n % 1e3 / 10 - 10;
export const dropKind = (n: number) => Math.floor(n / 1e6) - 1;

/** Az asztal pereméhez képest: ennyivel van kint (belül negatív), és merre van kifelé. */
export function rim(x: number, z: number, out: { d: number; x: number; z: number }): void {
  const qx = Math.abs(x) - HALF_X + ROUND, qz = Math.abs(z) - HALF_Z + ROUND;
  if (qx > 0 && qz > 0) { const l = Math.hypot(qx, qz); out.d = l - ROUND; out.x = Math.sign(x) * qx / l; out.z = Math.sign(z) * qz / l; }
  else if (qx > qz) { out.d = qx - ROUND; out.x = Math.sign(x) || 1; out.z = 0; }
  else { out.d = qz - ROUND; out.x = 0; out.z = Math.sign(z) || 1; }
}
