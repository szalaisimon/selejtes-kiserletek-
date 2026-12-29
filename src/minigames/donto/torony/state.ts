/**
 * SAVTORONY: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * Oldalnézet: x a képen vízszintes, y fölfelé nő, a z nem számít. Az y mindig a képhez képest értendő: ahogy mászunk, a polcok süllyednek, a sav alul marad.
 */

/** A torony fele szélessége, és ennyivel van egymás fölött két emelet. */
export const FEL = 5.7, EMELET = 2.65;
/** Eddig látszik a kép teteje, és ennél magasabban lévő polcot még nem lehet elkapni: aki siet, az a kép tetején várja be a többit. */
export const TETO = 10.4, PLAFON = 7.2;
/** A lógó talpa ennyivel van a polc alatt, a lábba kapaszkodóé ennyivel a másik talpa alatt, 0,84-es figuránál. A kisebb figura (5-6 fő) arányosan kevesebbel. */
export const LOG = 2.1, LAB = 1.8, ALAPMERET = 0.84;
/** Kinyújtott kézzel ennyire ér föl (a talptól), és ennyire oldalra. */
export const NYUL = { le: 0.4, fel: 2.95, x: 1.15 };
/** A lábért csak álltában nyúlhat: ekkora a hatóköre függőlegesen és oldalra. Ugorva mindig polcot fog, így senki sem ránt le mást véletlenül. */
export const LABERT = { le: 0.4, fel: 2.85, x: 0.95 };
/** Lógva ennyi fölösleges UGRÁS után csúszik le a keze: aki csak nyomkod, az leesik. Üresbe kapás után ennyi ideig nem nyúlhat újra. */
export const CSUSZIK = { ugras: 4, ures: 0.4 };
/** A felhúzódzkodás ideje. */
export const MASZIK = 0.36;
/** Ennyi ideig rángatja a lábat, mire lerántja; három vagy több ember láncánál ennyi ideig. Ennyi UGRÁS rázza le, és láncban minden további ember ennyivel nehezebb. */
export const RANT = { ido: 1.2, lanc: 1.4, raz: 5, tobb: 1 };
/** Akit elér a sav: ennyi ideig integet a csontváz, aztán ennyi ideig repíti a gejzír. */
export const CSONT = 0.8, GEJZIR = 0.75;
/** Előjelzés, mp. */
export const JELZES = { rugo: 2.1, bard: 2 };
/** A bárd: a nyél hossza, a legnagyobb kitérése, egy teljes lengés ideje, hányat lendül, és az éle sugara. */
export const BARD = { hossz: 3.7, ki: 1.15, ido: 3.4, db: 1.5, r: 0.6 };
export const RUGO_R = 0.95;
/** A repedő polc ennyi ideig tart, ha valaki ránehezedik. */
export const REPED = 2;
/** Ennyi idővel előbb látszik a szakaszváltás. */
export const VALT = 3;
/** A kiesettek felhője. */
export const FELHO = { x: 6.9, koz: 1.05, y: 8 };

/** 0: szilárd, 1: repedős, 2: a torony csúcsa. */
export type PolcFajta = 0 | 1 | 2;
/** `k`: 0 ép; repedve ennyi mp múlva szakad le; negatív: ennyi ideje zuhan. */
export interface Polc { id: number; x: number; y: number; w: number; f: PolcFajta; k: number }
/** Így megy át a hálózaton: [id, x, y, w, f, k]. */
export type PolcSor = [number, number, number, number, PolcFajta, number];
export const kibont = ([id, x, y, w, f, k]: PolcSor): Polc => ({ id, x, y, w, f, k });
export type Baj = '' | 'csont' | 'papir' | 'rant' | 'rugo' | 'fej' | 'raz';
/** 0: szabad, 1: polcon lóg, 2: lábba kapaszkodik, 3: felhúzódzkodik, 4: a gejzír viszi. */
export type Mod = 0 | 1 | 2 | 3 | 4;
/** [mód, a polc vagy a megfogott játékos száma, a rángatás vagy az út állása 0-1, hányat rázott]. */
export type Fogas = [Mod, number, number, number];
/** `k`: lendülésig hátralévő mp, utána a lengés ideje negatívban. `ol`: melyik oldalról indul. */
export interface Bard { id: number; x: number; y: number; ol: number; k: number }
export interface ToronyState {
  /** 1: széles polcok, 2: letört polcok és gépek, 3: csak a csúcs. */
  szakasz: 1 | 2 | 3;
  /** Ennyi mp múlva alakul át, a 3. szakaszban ennyi múlva törik le egy darab a csúcsból; 0, ha még messze van. */
  valt: number;
  /** Eddig ennyit másztunk: a háttér és a torony fala ennyivel süllyedt. */
  ut: number;
  /** A sav szintje. */
  sav: number;
  polcok: PolcSor[]; bardok: Bard[]; rugok: { id: number; x: number; y: number; k: number }[];
  /** Életet adó tasak, mindig a sav közelében. */
  tasak: { x: number; y: number } | null;
  fog: Fogas[];
  /** Helyenként az utolsó baj, és hogy hány mp-e történt. */
  baj: Baj[]; ota: number[];
}

/** Ugyanez a szabálynak és a botnak, kibontott polcokkal. */
export type Kep = Omit<ToronyState, 'polcok'> & { polcok: Polc[]; /** A legmagasabb elkapható polc. */ plafon: number };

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
