/** A kerek főzőlap sugara és a középső égőé. A lombikok az égő tetejéről repülnek ki. */
export const SUGAR = 8.6, OSZLOP = 1.45, OSZLOP_MAGAS = 1;
/** A figura ennyire fér a peremhez, illetve az égőhöz. */
export const TEST = 0.75;
/** A kamera elfordulása fokban, a kar is ehhez igazodik. */
export const YAW = -25;
/** Ennyi ideig repül a lombik az első gazdájához, mp. */
export const ROPUL = 0.9;

export interface LombikState {
  kind: 'lombik';
  /** `be`: felállnak, `jon`: repül a lombik, `megy`, `bumm`: robbanás után, `vege`. */
  phase: 'be' | 'jon' | 'megy' | 'bumm' | 'vege'; t: number;
  /** Hányadik robbanás jön, 0-tól. Az utolsó duplán kormoz. */ n: number;
  /** Kinél vannak a lombikok (`jon` alatt: kihez repülnek), és mennyi ideje. */
  lombik: { slot: number; ota: number }[];
  /** Milyen lombik jön: a `LOMBIKOK` sorszáma. */ fajta: number;
  /** Mennyire forró, 0-1: ennyire remeg és fütyül. Nem árulja el a robbanás pillanatát. */ forro: number;
  /** Helyenként mennyi korom ült rá, 0-5, -1: üres hely. */ korom: number[];
  /** Helyenként még ennyi mp-ig nem kaphatja meg. */ ved: number[];
}
/** Ennyi robbanásból áll a játék. */
export const ROBBANAS = 4;
/** A négy robbanás négyféle lombik, meccsenként más sorrendben. Rugós: aki kapja és aki adja, az is felpattan. Pezsgő: minden átadás rövidíti a kanócát. Óriás: messzebbről is át lehet adni. */
export const LOMBIKOK = [{ nev: 'SIMA LOMBIK' }, { nev: 'RUGÓS LOMBIK' }, { nev: 'PEZSGŐ LOMBIK' }, { nev: 'ÓRIÁSLOMBIK' }] as const;
export const RUGOS = 1, PEZSGO = 2, ORIAS = 3;
