/** A nagy csata közös adatai: a szabály ebből számol, a kijelző ugyanebből rajzol. */

/** A két legénység: 0 a fekete zászló (balról), 1 a fehér (jobbról). Szín helyett zászló, mert a szín mindenhol a játékosé. */
export type Csapat = 0 | 1;
export const CSAPATOK = [
  { nev: 'FEKETE ZÁSZLÓ', rovid: 'FEKETE', kinek: 'A fekete zászlóé' },
  { nev: 'FEHÉR ZÁSZLÓ', rovid: 'FEHÉR', kinek: 'A fehér zászlóé' },
] as const;
export const irany = (cs: number): 1 | -1 => (cs ? -1 : 1);

export type Felvonas = 1 | 2 | 3;
export const FELVONASOK: Record<Felvonas, { cim: string; teendo: string; magyar: string; pont: number }> = {
  1: { cim: 'SAVHAJÓ', teendo: 'TARTSD, ÉS ENGEDD EL A HAJÓN!', magyar: 'Az íved oda-vissza jár. A puskaporos hordó háromszor akkorát robban.', pont: 1 },
  2: { cim: 'SÁRKÁNYVADÁSZAT', teendo: 'HÚZD HÁTRA, ÉS ENGEDD EL!', magyar: 'A nyíl arra száll, amerre a vonalad mutat. A sárkány feje duplát ér.', pont: 1 },
  3: { cim: 'VÁROSTROM', teendo: 'ÜSD VISSZA, AMIKOR ÖSSZEZÁR A KÖR!', magyar: 'Ha hajszálpontos vagy, a golyó duplán üt a tornyon.', pont: 2 },
};
/** A közös végső sugárért járó pont. Az összes pont páratlan (1+1+2+1), ezért döntetlen felvonás nélkül mindig van győztes, és az utolsó percig bárki fordíthat. */
export const SUGAR_PONT = 1;

/** `vs`: a két legénység bemutatása, `cim`: felvonáscím, `megy`: játék, `vege`: a felvonás látványos lezárása, `sugar`: mindenki nyomja, `robban`: a vár elszáll, `dij`: a győztesek. */
export type Szakasz = 'vs' | 'cim' | 'megy' | 'vege' | 'sugar' | 'robban' | 'dij';
export const IDO = { vs: 5.2, cim: 3.6, vege: 4.6, sugar: 11, robban: 5.4, dij: 4.6 } as const;
export const MEGY: Record<Felvonas, number> = { 1: 34, 2: 34, 3: 32 };
/** A próbában rövidebb ízelítő megy mindháromból. */
export const PROBA = { cim: 2.6, megy: 9, sugar: 5 } as const;

/** Egy harcos: játékos vagy a zsoldos csontváz (`ki` = -1), aki páratlan létszámnál beáll a kisebb csapatba. */
export interface Harcos {
  ki: number; cs: Csapat;
  /** Hányadik a csapatában. */
  h: number;
  /** 1: az ágyú töltése 0-1, 2: az íj iránya radiánban, 3: az utolsó ütés óta eltelt mp. `null`: most nem céloz. */
  c: number | null;
  /** Ennyi mp-ig kába. */
  k: number;
  /** Hány hibátlan volt egymás után. */
  sor: number;
}
export interface Goly { id: number; h: number; x: number; y: number; /** Sugárirány a rajzhoz. */ vx: number; vy: number; }
/** `f`: 0 denevér, 1 páncélos, 2 arany. */
export interface Denever { id: number; f: 0 | 1 | 2; x: number; y: number; hp: number; b: 1 | -1 }
/** Savgolyó a várból: `t` 0-1 a harcosig, `v`: 0 jön, 1 visszaütve, 2 hibátlanul visszaütve; ekkor `t` a visszaút. */
export interface Labda { id: number; h: number; t: number; T: number; v: 0 | 1 | 2; csavar: boolean }

export interface CsataState {
  kind: 'csata';
  proba: boolean;
  fel: Felvonas; sz: Szakasz;
  /** Mp a szakasz kezdete óta, és ennyi van hátra belőle. */
  t: number; left: number;
  /** Folyamatos óra: ebből jár a hajó és a sárkány. */
  ora: number;
  harcosok: Harcos[];
  /** A felvonás állása csapatonként: hajónál a maradék élet 0-1, sárkánynál a pont, várnál a torony romlása 0-1. */
  allas: [number, number];
  /** Megnyert pontok. */
  pont: [number, number];
  /** A legutóbb lezárt felvonás nyertese; -1: döntetlen. */
  nyer: Csapat | -1 | null;
  /** 1. felvonás: hordók helye a két hajón (a hajó közepéhez képest), `null`: épp nincs. */
  hordo: [number | null, number | null];
  golyok: Goly[];
  denever: Denever[];
  /** A sárkány élete 0-1, `null`: nincs itt. `o`: mióta repül. */
  sarkany: { hp: number; o: number; /** Merről jön: tükrözve is repülhet. */ b: 1 | -1 } | null;
  labdak: Labda[];
  /** A végső sugár: 0 a harcosoknál, 1 a királynál. */
  sugar: number;
  /** Hányszor nyomta a két csapat a végső sugarat. */
  nyomas: [number, number];
  /** A csata hőse (hely), ha már eldőlt. */
  hos: number | null;
}

// --- 1. felvonás: a két hajó ---
export const HAJO = { x: 9.7, fel: 4.7, ido: 1.15, g: 24 } as const;
/** Lépcsős fedélzet: az orr alacsony, a tat magas, így mindenki látszik, és az ívek sem takarják egymást. `x`: az ellenfél felé pozitív. */
export const FEDELZET = [{ x: 2.7, y: 2.35 }, { x: -0.15, y: 3.15 }, { x: -3.0, y: 4.15 }] as const;
const HELYEK: Record<number, readonly number[]> = { 1: [1], 2: [0, 2], 3: [0, 1, 2] };
/** Hol ringatózik a hajó. A szabály és a kép ugyanezt használja. */
export function hajo(cs: number, ora: number): { x: number; y: number; dol: number } {
  const f = cs * 2.1;
  // Időnként nagy hullám gurul át balról jobbra: előbb az egyik, aztán a másik hajót emeli meg.
  const h = hullam(ora), tav = h === null ? 9 : (-irany(cs) * HAJO.x - h) / 5, emel = Math.exp(-tav * tav);
  return { x: -irany(cs) * HAJO.x + 0.7 * Math.sin(ora * 0.55 + f), y: 0.22 * Math.sin(ora * 1.25 + f) + 2.3 * emel, dol: 0.035 * Math.sin(ora * 1.05 + f) + 0.13 * tav * emel };
}
/** A nagy hullám gerince, vagy `null`. */
export function hullam(ora: number): number | null { const u = ora % 13; return u < 7 ? null : -26 + (u - 7) * 9.2; }
export const fedelzet = (h: Harcos, letszam: number) => FEDELZET[(HELYEK[letszam] ?? HELYEK[3])[h.h] ?? 2];
/** A fedélzeten álló világbeli helye. */
export function hajohely(h: Harcos, letszam: number, ora: number): { x: number; y: number; dol: number } {
  const s = hajo(h.cs, ora), d = fedelzet(h, letszam), i = irany(h.cs), lx = d.x * i, c = Math.cos(s.dol), n = Math.sin(s.dol);
  return { x: s.x + lx * c - d.y * n, y: s.y + lx * n + d.y * c, dol: s.dol };
}
/** Hová esik a golyó `c` töltéssel: 0-nál jóval a hajó elé, 1-nél mögé. */
export const celpont = (cs: number, c: number, ora: number): number => hajo(1 - cs, ora).x + irany(cs) * (-9.5 + 17 * c);
/** Az ív egy pontja, `u` 0-1. */
export function iv(x0: number, y0: number, x1: number, y1: number, u: number): { x: number; y: number } {
  const T = HAJO.ido;
  return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u + HAJO.g * T * T / 2 * u * (1 - u) };
}
/** A töltés oda-vissza jár. `t`: mióta tartja. */
export const toltes = (t: number): number => { const u = (t / 1.25) % 2; return u < 1 ? u : 2 - u; };

// --- 2. felvonás: az ég ---
export const EG = { x: 14, y: 14, nyil: 29, g: 7, vall: 1.95 } as const;
export const ijhely = (h: Harcos): number => -irany(h.cs) * (2.9 + 3.05 * h.h);
/** A sárkány gerince: `i`. ízület helye `o` mp-nél. 0 a fej. */
export const IZULET = 9;
export function gerinc(o: number, i: number, b = 1): { x: number; y: number } {
  const t = o - i * 0.17, be = Math.min(1, Math.max(0, t / 2.2));
  return { x: b * (9.6 * Math.sin(0.62 * t - 1.2) - 9 * (1 - be) ** 2), y: 8.7 + 2.1 * Math.sin(1.31 * t) + 9 * (1 - be) ** 2 };
}
/** Húzásból irány: hátrafelé húzva az ellenkezőjére, előre tolva arra megy, amerre mutat. Így mindkét ösztön jó. */
export function ijirany(x: number, z: number): number {
  const [dx, dy] = z >= 0 ? [-x, z] : [x, -z];
  return Math.max(0.2, Math.min(Math.PI - 0.2, Math.atan2(dy, dx)));
}

// --- 3. felvonás: a vár ---
export const VAR = { kiraly: { x: 0, y: 12.6, z: -13 }, torony: 8.2, z: 4.4, jo: 0.27, pontos: 0.1, vissza: 0.55 } as const;
export const varhely = (h: Harcos): { x: number; z: number } => ({ x: -irany(h.cs) * (2.4 + 3.1 * h.h), z: VAR.z - 0.5 * h.h });
/** A labda útja: `t` 0-1 a királytól a harcosig. A csavart labda útközben oldalra kitér. */
export function labdahely(l: { t: number; v: number; csavar: boolean }, h: Harcos): { x: number; y: number; z: number } {
  const p = varhely(h), k = VAR.kiraly, t = Math.min(1.25, l.t);
  if (!l.v) return { x: k.x + (p.x - k.x) * t + (l.csavar ? 3.2 * Math.sin(Math.PI * t) * irany(h.cs) : 0), y: k.y + (1.3 - k.y) * t + 9 * t * (1 - t), z: k.z + (p.z - 0.9 - k.z) * t };
  const cx = -irany(h.cs) * VAR.torony;
  return { x: p.x + (cx - p.x) * t, y: 1.3 + 7.2 * t + 5 * t * (1 - t), z: p.z - 0.9 + (k.z - p.z + 0.9) * t };
}
