/** Ennyi lombik egy játék. */
export const LOMBIK = 3;
/** A nagy skála: 10 osztás ér pontot, fölötte ennyi megy mellé. */
export const OSZTAS = 10, MELLE = 2.5;
/** Ha elfordul a kamera, a képen ennyi fok. */
export const YAW = -9;
/** Egy lombik szája: magasság és sugár. A lombik közepe az origó, az asztal y = 0. (art/labor/csurig.py) */
export const SZAJ = { y: 8, r: 2.75 };
/** Ahol a figurák állnak, balról jobbra: x, y, z. Hátulról hajolnak a lombik fölé, így látszik az arcuk. (art/labor/csurig.py, `HELY`) */
export const HELY = [[-7.7, 8.7, 0.1], [-4.75, 9.2, -1.2], [-1.6, 9.65, -2.9], [1.6, 9.65, -2.9], [4.75, 9.2, -1.2], [7.7, 8.7, 0.1]] as const;
/** Négy főnél a két középső és a két szélső közti helyeken állnak, kettőnél középen. */
export const ULES: readonly (readonly number[])[] = [[], [2], [2, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]];

/** Meccsenként három különböző lé a négyből. `csal`: ennyivel mutat többet vagy kevesebbet a hab, `lassu`: ilyen gyorsan követi, ami bent van. Aki megjegyzi, melyik hogyan habzik, okosabban tölt. */
export const LEVEK = [
  { nev: 'KÉK SAV', szin: '#4cc6f4', csal: [-0.04, 0.03], koveti: 3.2 },
  { nev: 'KÓLA', szin: '#b0603c', csal: [0.05, 0.13], koveti: 4.6 },
  { nev: 'MÉZ', szin: '#ffb629', csal: [-0.14, -0.07], koveti: 1.7 },
  { nev: 'TRUTYI', szin: '#86d94a', csal: [-0.1, 0.1], koveti: 2.6 },
] as { nev: string; szin: string; csal: [number, number]; koveti: number }[];
export interface CsurigState {
  kind: 'csurig';
  /** `uj`: üres lombik jön, `megy`: jár a jelölő, `forr`: a hab megemelkedik, és eldől, `kifut`, `zar`: senki sem mert tölteni, `vege`. */
  phase: 'uj' | 'megy' | 'forr' | 'kifut' | 'zar' | 'vege';
  /** Mióta tart a szakasz, mp. */ t: number;
  /** Hányadik lombik, 0-tól. */ n: number;
  /** Melyik lé van benne: a `LEVEK` sorszáma. */ le: number;
  /** A jelölő helye a skálán, 0 - 12,5. */ jel: number;
  /** Nagyjából meddig áll a hab, 0-1. Szándékosan pontatlan. */ hab: number;
  /** Mennyire nyugtalan, 0-1. */ ideg: number;
  /** Helyenként a mostani lombikból gyűjtött pont. */ gyujt: number[];
  /** Ebben az átfutásban hol állította meg. `null`: még nem nyomott. 10 fölött mellé ment. */ most: (number | null)[];
  /** Helyenként: ebben a lombikban elbukta-e. */ bukott: boolean[];
  /** Egymás után hány átfutásban nem töltött senki. */ ures: number;
}
/** A nagy skála: a közepe, az alja és egy osztás magassága. (art/labor/csurig.py, `SK`) */
export const SKALA = { x: 6.5, z: 1.6, alja: 0.95, egy: 0.54 } as const;
/** A hat mérőcső: a sor közepe, a köz, a cső alja, magassága és sugara; `tele`: ennyi pontnál telik meg. (art/labor/csurig.py, `CS`) */
export const CSOVEK = { x: -6.6, z: 1.6, koz: 0.86, alja: 0.75, h: 5, r: 0.31, tele: 50 } as const;
/** Az üveg sugara y = 1-től negyedenként, 8-ig. (art/labor/csurig.py, `FAL`) */
const FAL = [2.26, 2.55, 2.75, 2.96, 3.12, 3.21, 3.24, 3.24, 3.23, 3.22, 3.22, 3.21, 3.21, 3.18, 3.1, 3, 2.88, 2.77, 2.65, 2.54, 2.43, 2.31, 2.23, 2.2, 2.2, 2.22, 2.36, 2.55, 2.75];
export function sugar(y: number): number {
  const k = Math.max(0, Math.min(FAL.length - 1.001, (y - 1) * 4)), i = Math.floor(k);
  return FAL[i] + (FAL[i + 1] - FAL[i]) * (k - i);
}
