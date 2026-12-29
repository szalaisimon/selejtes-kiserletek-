/**
 * NAGYMOSÁS: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * A dob keresztmetszetében, valódi síkban fut minden: x jobbra, y fölfelé, az origó a dob közepe. Szög: 0 a dob alja, jobbra nő.
 * Aki a falon van, annak a szöge és a szögsebessége mozog; aki elengedi, az tényleg átzuhan a dobon. Így nincs hol körbefordulnia az ívhossznak.
 */

/** A dob belső sugara, és a figura derekának magassága a talpa fölött: ez a pont mozog. */
export const R = 6, DEREK = 1.05, PALYA = R - DEREK;
/** A figurák mérete a kijelzőn, játékosszámtól függetlenül. */
export const MERET = 0.95;
export const NEHEZ = 26, FUT = 8.6;
/** Ekkora eséstől üt a zuhanó, és ettől szédül el, ha mellé esik. A dob oldalából (kb. 105 fok) már megvan. */
export const HALALOS = 3.8;
/** Vízszintesen ennyin belül talál a zuhanó játékos, illetve a zokni és a mágnes. */
export const TALAL = 1, ZOKNI_R = 0.85, ZOKNI_TALAL = 1.35, MAGNES_R = 1.45;
/** Eddig (szög) viszi föl a dob a rátapadt zoknit. */
export const LEFORDUL = 2.35;
/** A mágnes és a lógó zokni eddig jut ki oldalra: a dob két oldalfala menedék, de csak annak, aki tapad. */
export const OLDAL = 2.7;
export const RAGACS_R = 1.05;
/** Előjelzés, mp. A `zar` alatt már nem követi a célpontját. */
export const JELZES = { zokni: 1.6, magnes: 1.9, ragacs: 0.95, viz: 2, fordul: 1.5, zar: 0.7 };
/** A lúgos víz ennyi ideig áll a dob alján, ilyen magasan, és ennyi idő alatt megy össze benne valaki. */
export const VIZ = { tart: 4.4, magas: 1.6, azik: 1.1 };
/** A centrifuga menete, mp: felpörög, pörög, csend, potyogás. */
export const PORGES = { fel: 1.7, tart: 3.2, csend: 0.6, potyog: 1 };
/** A cipő ennyi ideig tapad teli állapotból, és ennyi idő alatt telik meg újra. */
export const TAPAD = 4.2, TOLT = 2;
/** Bordák: három van a dob falán, a 2. szakasztól állnak ki. */
export const BORDA_H = 0.95;

export type Baj = '' | 'lapos' | 'zokni' | 'ment' | 'mag';
/** `megy`: rendes forgás, utána a centrifuga négy üteme. */
export type Mod = 'megy' | 'fel' | 'porog' | 'csend' | 'potyog';
export interface Zokni { id: number; x: number; y: number; vx: number; vy: number; /** Pottyanásig, mp; utána 0. */ k: number; /** 1: a falon fekszik, és a dob viszi. */ f: number; /** Melyik kieső dobta, -1: a gép. */ by: number }
export interface Ragacs { id: number; /** Hol van a falon, szög. */ a: number; /** Leérkezésig, utána az eltelt idő negatívban. */ k: number }

export interface MosasState {
  /** 1: mosás, 2: öblítés, 3: centrifuga. */
  szakasz: 1 | 2 | 3;
  /** Ennyi mp múlva alakul át; 0, ha még messze van. */
  valt: number;
  mod: Mod;
  /** Ennyi van hátra az ütemből, `megy` alatt 0. */
  k: number;
  /** A dob elfordulása és szögsebessége. */
  fi: number; w: number;
  /** Irányváltásig, mp; 0: nem készül. */
  fordul: number;
  /** Mennyire állnak ki a bordák, 0-1. */
  borda: number;
  /** A lúgos víz: `k` az érkezésig, utána negatív. `h`: a mélysége. */
  viz: { k: number; h: number } | null;
  /** `k`: a bekapcsolásig, utána negatív. */
  magnes: { x: number; k: number } | null;
  zoknik: Zokni[]; ragacs: Ragacs[];
  /** Életet adó tasak a dob tetején. */
  tasak: { x: number; t: number } | null;
  /** Helyenként: utolsó baj, mióta (mp), mennyi tapadása van (0-1), hogyan áll (0: szabad, 1: tapad, 2: ragacsos), mennyire koszos (0-1), mennyit ázott (0-1). */
  baj: Baj[]; ota: number[]; tap: number[]; fog: number[]; kosz: number[]; azik: number[];
}

/** A dob melyik szögénél van egy pont. */
export const szog = (x: number, y: number) => Math.atan2(x, -y);
/** Szögkülönbség -PI és PI között. */
export const kul = (a: number, b: number) => { const d = (a - b) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

const hely = { x: 0, y: 0, t: 0 };
/** Hová és mikor esik le innen, ha nem kormányoz. Mindig ugyanaz az objektum, a következő hívásig érvényes. */
export function leeres(x: number, y: number, vx: number, vy: number, sugar = PALYA) {
  const dt = 1 / 60;
  let t = 0;
  for (; t < 2.5; t += dt) {
    vy -= NEHEZ * dt; x += vx * dt; y += vy * dt;
    const d = Math.hypot(x, y);
    if (d >= sugar) {
      x *= sugar / d; y *= sugar / d;
      if (y < sugar * 0.2) break;
      // A felső falat csak súrolja.
      const ki = (vx * x + vy * y) / sugar;
      if (ki > 0) { vx -= ki * x / sugar; vy -= ki * y / sugar; }
    }
  }
  hely.x = x; hely.y = y; hely.t = t;
  return hely;
}
