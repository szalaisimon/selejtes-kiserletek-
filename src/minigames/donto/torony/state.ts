/**
 * SAVTORONY: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * Oldalnézet: x a képen vízszintes, y fölfelé nő, a z nem számít. Az y mindig a képhez képest értendő: ahogy mászunk, a polcok süllyednek, a sav alul marad.
 */

/** A torony fele szélessége, és ennyivel van egymás fölött két emelet. */
export const FEL = 5.7, EMELET = 2.75;
/** Eddig látszik a kép teteje. */
export const TETO = 13;
/** A lógó talpa ennyivel van a polc alatt, a lábba kapaszkodóé ennyivel a másik talpa alatt, 0,84-es figuránál. A kisebb figura (5-6 fő) arányosan kevesebbel. */
export const LOG = 2.1, LAB = 1.8, ALAPMERET = 0.84;
/** Kinyújtott kézzel ennyire ér föl (a talptól), és ennyire oldalra. */
export const NYUL = { le: 0.4, fel: 2.95, x: 0.95 };
/** Akkora a lábért nyúlás hatóköre: függőlegesen és oldalra. */
export const LABERT = { le: 0.4, fel: 2.7, x: 1.1 };
/** A felhúzódzkodás ideje. */
export const MASZIK = 0.3;
/** Ennyi ideig rángatja a lábat, mire lerántja; három vagy több ember láncánál ennyi ideig. Ennyi UGRÁS rázza le, és láncban minden további ember ennyivel nehezebb. */
export const RANT = { ido: 1.25, lanc: 1.05, raz: 5, tobb: 2 };
/** Akit elér a sav: ennyi ideig integet a csontváz, aztán ennyi ideig repíti a gejzír. */
export const CSONT = 0.8, GEJZIR = 0.75;
/** Előjelzés, mp. */
export const JELZES = { hullam: 1.6, rugo: 1.65, bard: 1.4, cso: 1.2, ullo: 1.25 };
/** A savhullám: ennyi idő alatt nő meg, ennyi ideig áll, ennyi alatt húzódik vissza. */
export const HULLAM = { fel: 0.4, all: 0.45, le: 0.7 };
/** Az özönvíz: a sav ennyi előjelzés után elönti a csúcsot, és ennyi ideig ott marad. Közben ilyen magasan lóg a csúcs fölött a mentőhorog, amin egy embernek van hely. */
export const HOROG = { jelez: 2.8, all: 1.9, y: 4.65, szint: 0.18 };
/** A bárd: a nyél hossza, a legnagyobb kitérése, egy teljes lengés ideje, hányat lendül, és az éle sugara. */
export const BARD = { hossz: 3.7, ki: 1.15, ido: 2.3, db: 1.5, r: 0.6 };
/** A csőposta: a szája ennyire kapja be, ennyi ideig utazik benne, ennyi ideig van nyitva. */
export const CSO = { r: 0.75, ut: 0.65, nyitva: 7 };
export const RUGO_R = 0.95, ULLO_R = 0.8;
/** A repedő polc ennyi ideig tart, ha valaki ránehezedik. */
export const REPED = 1.35;
/** Ennyi idővel előbb látszik a szakaszváltás. */
export const VALT = 3;
/** A kiesettek felhője. */
export const FELHO = { x: 8.2, koz: 1.55, y: 10.4 };

/** 0: szilárd, 1: repedős, 2: a torony csúcsa, 3: léggömbös palló, 4: a mentőhorog, erre nem lehet ráállni. */
export type PolcFajta = 0 | 1 | 2 | 3 | 4;
/** `k`: 0 ép; repedve ennyi mp múlva szakad le; negatív: ennyi ideje zuhan. */
export interface Polc { id: number; x: number; y: number; w: number; f: PolcFajta; k: number }
/** Így megy át a hálózaton: [id, x, y, w, f, k]. */
export type PolcSor = [number, number, number, number, PolcFajta, number];
export const kibont = ([id, x, y, w, f, k]: PolcSor): Polc => ({ id, x, y, w, f, k });
export type Baj = '' | 'csont' | 'papir' | 'lapos' | 'rant' | 'rugo' | 'cso' | 'fej' | 'raz';
/** 0: szabad, 1: polcon lóg, 2: lábba kapaszkodik, 3: felhúzódzkodik, 4: a gejzír viszi, 5: a csőpostában utazik. */
export type Mod = 0 | 1 | 2 | 3 | 4 | 5;
/** [mód, a polc vagy a megfogott játékos száma, a rángatás vagy az út állása 0-1, hányat rázott]. */
export type Fogas = [Mod, number, number, number];
/** `k`: lendülésig hátralévő mp, utána a lengés ideje negatívban. `ol`: melyik oldalról indul. */
export interface Bard { id: number; x: number; y: number; ol: number; k: number }
/** `k`: nyitásig, utána negatív. `ir`: 1 föl visz, -1 le. `v`: ennyi mp múlva fordul a nyíl. */
export interface Cso { id: number; x: number; y: number; k: number; ir: number; v: number }
export interface Ullo { id: number; x: number; y: number; k: number; by: number }

export interface Hullam { k: number; m: number; a: number }

export interface ToronyState {
  /** 1: széles polcok, 2: letört polcok és gépek, 3: csak a csúcs. */
  szakasz: 1 | 2 | 3;
  /** Ennyi mp múlva alakul át; 0, ha még messze van. */
  valt: number;
  /** Eddig ennyit másztunk: a háttér és a torony fala ennyivel süllyedt. */
  ut: number;
  /** A sav nyugodt szintje. */
  sav: number;
  /** A hullám: érkezésig (mp), utána negatív; `m`: ennyivel emeli meg a savat, `a`: ennyi ideig áll ott. */
  hullam: Hullam | null;
  polcok: PolcSor[]; bardok: Bard[]; rugok: { id: number; x: number; y: number; k: number }[]; cso: Cso | null; ullok: Ullo[];
  /** Életet adó tasak, mindig a sav közelében. */
  tasak: { x: number; y: number } | null;
  fog: Fogas[];
  /** Helyenként az utolsó baj, és hogy hány mp-e történt. */
  baj: Baj[]; ota: number[];
}

/** Ugyanez a szabálynak és a botnak, kibontott polcokkal. */
export type Kep = Omit<ToronyState, 'polcok'> & { polcok: Polc[] };

/** A hullám magassága most, a nyugodt szint fölött. */
export function hullamzas(h: Hullam | null): number {
  if (!h || h.k > 0) return 0;
  const t = -h.k, { fel, le } = HULLAM, all = h.a, u = t < fel ? t / fel : t < fel + all ? 1 : Math.max(0, 1 - (t - fel - all) / le);
  return h.m * u * u * (3 - 2 * u);
}
/** A bárd szöge a függőlegeshez képest. Az előjelzés alatt a szélén vár, előbb kicsit még hátrahúzódik. */
export function bardSzog(b: { ol: number; k: number }): number {
  if (b.k > 0) return b.ol * BARD.ki * (1 + 0.14 * Math.min(1, (JELZES.bard - b.k) / JELZES.bard));
  return b.ol * BARD.ki * Math.cos(-b.k / BARD.ido * 2 * Math.PI);
}
/** Az élének a közepe. */
export function bardHegy(b: { x: number; y: number; ol: number; k: number }): { x: number; y: number } {
  const a = bardSzog(b), l = BARD.hossz - 0.35;
  return { x: b.x + Math.sin(a) * l, y: b.y - Math.cos(a) * l };
}
/** Vízszintes távolság a polc szélétől, fölötte vagy alatta 0. */
export const tavol = (p: { x: number; w: number }, x: number) => Math.max(0, Math.abs(x - p.x) - p.w / 2);
/** Egy ugrással és egy kapással át lehet-e jutni `p`-ről `q`-ra. */
export const elerheto = (p: { x: number; y: number; w: number }, q: { x: number; y: number; w: number }) =>
  q.y - p.y > 0.3 && q.y - p.y < 3.2 && Math.abs(p.x - q.x) - (p.w + q.w) / 2 < 1.75;
/** A csőposta két vége: fent a torony fölött, lent közvetlenül a savnál. */
export const csoVeg = (ir: number, x: number, sav: number) => ({ x: Math.sign(x || 1) * (FEL + 1.1), y: ir > 0 ? TETO - 1.6 : sav + 0.9 });
