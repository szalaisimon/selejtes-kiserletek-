import type { Etel, Fogas, Sztar } from '../../shared/etelek.ts';

export const MENETEK = 5;
/** Másodpercek. Az `osszes` alatt az egész étlap egyszerre látszik. Ha mindenki beadta a teljes sort, a `hatha` ideje alatt még visszavonhat. Zárás után a `turelem` alatt még befut, ami a lassú wifin késik. */
export const IDO = { etlap: 1.35, osszes: 2.6, talalas: 0.8, tipp: 7, turelem: 0.7, hatha: 0.9, fedo: 0.5, itelet: 1.65, meghajlas: 2.2 };
/** Konor ráérősen, Kolen kapkodva jön a következővel. A pukik mind rövidebbek ennél. */
export const UTEM: Record<Sztar, number> = { konor: 1.28, kolen: 1.1 };

export interface PukiState {
  kind: 'puki';
  round: number;
  /** A mai étlap: melyik ételtől milyen hang jön, és milyen a felhője. A sorrend a gomboké (v1-v5). */
  menu: Fogas[];
  /** Étlap: bemutatkoznak az ételek, a végén (`n` = 5) mind együtt | próbakör: a gombok szólnak | jön a fedeles tál | puki, puki | tippelés | lekerülnek a fedők | meghajlás. */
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
export const masik = (k: Sztar): Sztar => (k === 'konor' ? 'kolen' : 'konor');
/** Ki adja elő ezt a pukit. A `kezdo` viszi az első két menetet, a párja a következő kettőt, az utolsóban felváltva jönnek. */
export const eloado = (round: number, n: number, kezdo: Sztar): Sztar => (round < 2 || (round >= 4 && n % 2 === 0) ? kezdo : masik(kezdo));
