/** A hörcsögfutam közös szabálya. A telefon, a gép és a szerver is ezt számolja, ezért mindenkinél ugyanaz történik. */
export const CEL = 80;
/** Ennyivel előbb szól a jelzés. A csere után `TURELEM` ideig a régi és az új kiosztás is jó: ennyi kell ahhoz, hogy valaki meglássa és átálljon. */
export const JELZES = 1000,
  TURELEM = 350,
  /** Ami már úton volt, amikor a banán leesett. */
  UTON = 120;
/** Ahogy a pálya a kijelzőn áll: a rajt helye és egy lépés hossza. */
export const RAJT = -10.2,
  LEPES = 0.23;
/** Két sáv távolsága: kevesebb futónál tágabb. */
export const savkoz = (fo: number) => (fo <= 2 ? 5.8 : fo === 3 ? 4.4 : fo === 4 ? 3.85 : 2.87);
/** A banán ennyi ideig van a kerék alatt. Ekkor kell állni. */
export const BANAN = 700;
/** Másodpercenként ennyi lépést bír hosszan a kerék, a fölösleg gyűlik. Ha betelik, kipörög. */
export const TEMPO = 7.5,
  BIRJA = 9,
  VISSZA = 7,
  ELNEZTE = 3;
export const BOTLAS = 1,
  PORGES = 2,
  BANANOS = 3,
  /** Aki a csere után is vakon váltogat: nagyot bukfencezik, és hátragurul. */
  CSERES = 4;
/** Ezredmásodperc, ameddig a baj után nem lehet lépni. */
export const BAJ = [0, 600, 1300, 1000, 900];

export interface Tortenik {
  at: number;
  /** `csel`: ugyanúgy szól, mint a csere, de a végén semmi sem cserélődik. */
  mi: 'csere' | 'csel' | 'banan';
  /** Ennyivel előbb szól, ha nem a szokásos idővel. */
  jel?: number;
}
/** Futamonként több műsor is van, a `mag` választ közülük. Vakon váltogatni egyikben sem lehet: csere mindig jön. */
const MUSOR: Tortenik['mi'][][][] = [
  // Az első futam ismerkedés: egyetlen csere, dupla olyan hosszú jelzéssel.
  [['csere']],
  [['csere', 'banan', 'csere'], ['banan', 'csere', 'csere'], ['csere', 'csel', 'csere'], ['banan', 'csere', 'csel']],
  [['csere', 'csel', 'banan', 'csere'], ['csel', 'csere', 'banan', 'csere'], ['csere', 'banan', 'csere', 'banan'], ['banan', 'csere', 'csel', 'csere'], ['csere', 'csere', 'csel', 'csere']],
];
/** Banánhullám: ezt a jelzőbitet a `mag` hordozza, így a telefon is ugyanazt a műsort számolja ki. */
export const HULLAM = 0x8000000;
export const jelzes = (e: Tortenik) => e.jel ?? JELZES;
/** A menet eseményei: mindenkinek ugyanaz, ugyanakkor. A `mag` a szerver véletlenje. */
export function musor(mag: number, round: number): Tortenik[] {
  let s = (mag ^ (round * 7919)) >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 0x1000000;
  rnd();
  const valasztek = MUSOR[round % 3], valasztott = valasztek[Math.floor(rnd() * valasztek.length)];
  const hullam = mag >= HULLAM, [elso, ...tobbi]: Tortenik['mi'][] = hullam ? ['banan', 'banan', 'csere', 'banan', 'banan'] : [...valasztott];
  for (let i = tobbi.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [tobbi[i], tobbi[j]] = [tobbi[j], tobbi[i]];
  }
  const koz = hullam ? 2550 : [4000, 3600, 2900][round % 3];
  if (round % 3 === 0 && !hullam) return [{ mi: elso, at: Math.round(7000 + rnd() * 1500), jel: 2 * JELZES }];
  return [elso, ...tobbi].map((mi, i) => ({ mi, at: Math.round(4700 + i * koz + rnd() * (koz - 1950)) }));
}
/** Az első gomb a BAL (1), vagy éppen felcserélődött (-1). */
export const kioszt = (m: readonly Tortenik[], ms: number) => (m.filter((e) => e.mi === 'csere' && ms >= e.at).length % 2 ? -1 : 1);
/** Ami most jön, vagy éppen most volt. */
export const most = (m: readonly Tortenik[], ms: number, utana = 800) => m.find((e) => ms >= e.at - jelzes(e) && ms < e.at + utana);
export const csuszos = (m: readonly Tortenik[], ms: number) => m.some((e) => e.mi === 'banan' && ms >= e.at + UTON && ms < e.at + BANAN);

/** [lépés, az utolsó ideje, melyik láb: -1 bal, 1 jobb, eddig áll, mi a baja, a pörgés században] */
export type Futo = number[];
export const ALLO: Futo = [0, 0, 0, 0, 0, 0];
export const porges = (v: Futo, ms: number) => Math.max(0, v[5] / 100 - (Math.max(0, ms - v[1]) * TEMPO) / 1000);
/** Egy nyomás. `gomb`: -1 a bal oldali, 1 a jobb oldali, függetlenül attól, mi van ráírva. */
export function lep(v: Futo, gomb: number, ms: number, m: readonly Tortenik[]): Futo {
  const [n, at, last, until] = v;
  if (ms < until || n >= CEL) return v;
  if (csuszos(m, ms)) return [n, at, last, ms + BAJ[BANANOS], BANANOS, 0];
  const csere = m.find((e) => e.mi === 'csere' && ms >= e.at && ms < e.at + 1500);
  // A türelmi időben mindkét gomb jó, és a másik láb lépésének számít. Utána csak az, ami rá van írva.
  const lab = csere && ms < csere.at + TURELEM && last ? -last : gomb * kioszt(m, ms);
  if (lab === last) return csere ? [Math.max(1, n - ELNEZTE), at, last, ms + BAJ[CSERES], CSERES, 0] : [n, at, last, ms + BAJ[BOTLAS], BOTLAS, 0];
  const hev = porges(v, ms) + 1;
  if (hev > BIRJA && n + 1 < CEL) return [Math.max(1, n - VISSZA), ms, lab, ms + BAJ[PORGES], PORGES, 0];
  return [n + 1, ms, lab, until, v[4], Math.round(Math.min(BIRJA, hev) * 100)];
}
/** Aki egyedül a leghátul van: őt hajtja az oroszlán. -1, ha nincs ilyen. */
export function utolso(runners: readonly Futo[], jatszik: (i: number) => boolean) {
  const ert = runners.map((v, i) => (!jatszik(i) ? Infinity : v[0] === CEL ? CEL + 1 - v[1] / 21000 : v[0]));
  const min = Math.min(...ert),
    kik = ert.flatMap((e, i) => (e === min && min < Infinity ? [i] : []));
  return kik.length === 1 && ert.filter((e) => e < Infinity).length > 1 ? kik[0] : -1;
}
