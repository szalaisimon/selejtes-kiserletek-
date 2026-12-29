/**
 * NAGYMOSÁS: a méretek és az állapot. A szabály, a bot és a kijelző ugyanezekből számol.
 * Az egész egy mondat: tapadj a dobhoz, vitesd fel magad, és ess rá valakire. Mellette egyetlen csapda van, az óriászokni, és egy nagy pillanat, a leállás.
 * A dob keresztmetszetében, valódi síkban fut minden: x jobbra, y fölfelé, az origó a dob közepe. Szög: 0 a dob alja, jobbra nő.
 */

/** A dob belső sugara, és a figura derekának magassága a talpa fölött: ez a pont mozog. */
export const R = 6.6, DEREK = 1.08, PALYA = R - DEREK;
/** A figurák mérete a kijelzőn, játékosszámtól függetlenül. */
export const MERET = 1;
/** Lassú zuhanás: a dob tetejéről több mint egy másodperc, hogy látni és kikerülni is lehessen. */
export const NEHEZ = 17, FUT = 7.6;
/** Ekkora eséstől üt a zuhanó, és ettől szédül el, ha mellé esik. */
export const HALALOS = 3.8;
/** Vízszintesen ennyin belül talál a zuhanó játékos, illetve az 1-es méretű zokni. */
export const TALAL = 1.1, ZOKNI_TALAL = 1.3, ZOKNI_R = 0.85;
/** A zokni ennyi ideig lóg előre, és ebből az utolsó `zar` mp-ben már nem követi, akit kinézett. */
export const JELZES = { zokni: 2.3, zar: 0.9 };
/** A leállás menete, mp: pörög, csend, potyogás. Az utolsó három másodpercet kiírja. */
export const PORGES = { tart: 4.2, csend: 0.7, potyog: 1.4 };
/** A cipő ennyi ideig tapad teli állapotból, és ennyi idő alatt telik meg újra. */
export const TAPAD = 5.2, TOLT = 2.2;
/** Innen már a dob felső felén van: ahonnan ráeshet valakire. */
export const FENT = 1.85;
/** Minden ennyiedik telitalálat egy életet ér, amíg van gyógyulás. */
export const SOROZAT = 2;
/** Szakaszonként a zokni mérete. A 3. szakaszban eddig nő tovább. */
export const ZOKNI_M = [1.1, 1.6, 2.1], ZOKNI_MAX = 3.5;

export type Baj = '' | 'lapos' | 'zokni';
/** `megy`: rendes forgás, utána a leállás három üteme. */
export type Mod = 'megy' | 'porog' | 'csend' | 'potyog';
export interface Zokni { id: number; x: number; y: number; vy: number; /** Pottyanásig, mp; utána 0. */ k: number; /** Mióta fekszik a földön, mp; 0: még nem. */ f: number; /** Melyik kieső dobta, -1: a gép. */ by: number; /** Mérete. */ m: number }

export interface MosasState {
  szakasz: 1 | 2 | 3;
  mod: Mod;
  /** Ennyi van hátra az ütemből, `megy` alatt 0. */
  k: number;
  /** A dob elfordulása és szögsebessége. */
  fi: number; w: number;
  zokni: Zokni | null;
  /** Helyenként: utolsó baj, mióta (mp), mennyi tapadása van (0-1), tapad-e, hány találata van a következő életig. */
  baj: Baj[]; ota: number[]; tap: number[]; fog: number[]; sor: number[];
}

/** A dob melyik szögénél van egy pont. */
export const szog = (x: number, y: number) => Math.atan2(x, -y);
/** Szögkülönbség -PI és PI között. */
export const kul = (a: number, b: number) => { const d = (a - b) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
/** Ennyire lóghat ki oldalra a zokni: a dob két oldalfala mindig menedék marad annak, aki tapad. */
export const oldal = (m: number) => Math.max(0.7, 4.4 - ZOKNI_TALAL * m);

const hely = { x: 0, y: 0, t: 0 };
/** Hová és mikor esik le innen, ha nem kormányoz. Mindig ugyanaz az objektum, a következő hívásig érvényes. */
export function leeres(x: number, y: number, vx: number, vy: number, sugar = PALYA) {
  const dt = 1 / 60;
  let t = 0;
  for (; t < 3; t += dt) {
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
