import type { Etel, Sztar } from '../../shared/etelek.ts';

export const MENETEK = 5;
/** Másodpercek. Ha mindenki beadta a teljes sort, a `hatha` ideje alatt még visszavonhat. Zárás után a `turelem` alatt még befut, ami a lassú wifin késik. */
export const IDO = { etlap: 1.35, talalas: 0.8, tipp: 7, turelem: 0.7, hatha: 0.9, fedo: 0.5, itelet: 1.65, meghajlas: 2.2 };
/** Konor ráérősen, Kolen kapkodva jön a következővel. A pukik mind rövidebbek ennél. */
export const UTEM: Record<Sztar, number> = { konor: 1.28, kolen: 1.1 };

export interface PukiState {
  kind: 'puki';
  round: number;
  /** Étlap: bemutatkoznak az ételek | próbakör: a gombok szólnak | jön a fedeles tál | puki, puki | tippelés | lekerülnek a fedők | meghajlás. */
  phase: 'etlap' | 'kostolo' | 'talalas' | 'puki' | 'tipp' | 'leleplezes' | 'meghajlas';
  t: number;
  /** Ki szerepel, és ha épp pukizik, melyik ételtől. Két puki között `etel` null. */
  ki: Sztar;
  etel: Etel | null;
  /** Hányadik puki a menetben (0-tól), és mióta tart. A kóstolóban folyamatosan nő. */
  n: number;
  mult: number;
  /** Hány fedeles tányér van az asztalon. */
  db: number;
  /** A már felfedett ételek sorban. */
  sor: Etel[];
  /** Hány ételt adott be eddig. A tippje a felfedésig titok. */
  bead: number[];
  /** Csak felfedéskor: mit adott be. */
  tipp: Etel[][];
}
/** Ennyi idő alatt kerül le minden fedő, utána jön az ítélet: lovaglás vagy szédülés. */
export const felfedes = (db: number): number => 0.35 + db * IDO.fedo;
/** Hány puki jön ebben a menetben, és ki adja elő őket. */
export const eloado = (round: number, n: number): Sztar => (round < 2 ? 'konor' : round < 4 ? 'kolen' : n % 2 ? 'kolen' : 'konor');
