/** A telefon sávja, a szerver számítása és a botok is ezt a mozgást használják. Az idő ms, a menet indulásától. */

/** Mi áll a bakon. A menet elején mindenkinél ugyanaz, és a visszaszámlálás alatt már látszik. */
export const JEG = 0, GUMI = 1, ORIAS = 2, CSEL = 3, DOB = 4, LEBEG = 5, INGA = 6;
export type Kor = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const EGYEDI: readonly Kor[] = [GUMI, CSEL, DOB, ORIAS, LEBEG, INGA];
export const KOROK: readonly { nev: string; mit: string }[] = [
  { nev: '', mit: '' },
  { nev: 'GUMI', mit: 'GUMITÖMB! CSAK A KÖZEPE JÓ' },
  { nev: 'ÓRIÁS', mit: 'ÓRIÁSTÖMB! DUPLA PONT' },
  { nev: 'CSEL', mit: 'CSEL! MEGÁLL ÉS VISSZAFORDUL' },
  { nev: 'DOB', mit: 'DOBSZÓ! LASSÚ, LASSÚ, GYORS' },
  { nev: 'LEBEG', mit: 'LEBEG! A ZÖLD SÁV IS MOZOG' },
  { nev: 'INGA', mit: 'INGA! KÖZÉPEN A LEGGYORSABB' },
];
/** A telefonnak küldött egyetlen szám: a kör fajtája és a csel változata. */
export const param = (kor: Kor, valtozat = 0) => kor + 10 * valtozat;
export const korOf = (p: number) => (p % 10) as Kor;

/** A leleplezés órája mp-ben: felemelkedés, csapás, megállított képkocka, visszarúgás, fagyás. */
export const CSAPAS = { suhan: 0.44, ut: 0.52, all: 0.075, fagy: 1.12 };

/** A háromszögjel egyirányú futási ideje ms-ban. */
export const sweep = (r: number) => 900 - 50 * r;
/** A zöld sáv félszélessége, a teljes magasság arányában. A gumitömbnek nincs széle, csak közepe. */
export const band = (r: number, p = 0) => (0.2 - 0.011 * r) * (korOf(p) === GUMI ? 0.56 : 1);
export const kozep = (r: number, p = 0) => (korOf(p) === GUMI ? band(r, p) : band(r) / 3);
/** Ennyi pontot ér az egyes és a kettes találat. */
export const ertek = (p: number): readonly [number, number, number] => [[0, 1, 2], [0, 0, 3], [0, 2, 4], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]][korOf(p)] as [number, number, number];

/**
 * A csel: [meddig tart, mennyit megy], futási időben mérve. A jelző a sáv előtt megtorpan, aztán visszafordul vagy átvágódik.
 * Soha nem fut másfélszeres sebességnél gyorsabban, és három mp alatt mindig legalább háromszor átér a közepén.
 */
const CSELEK: readonly (readonly (readonly [number, number])[])[] = [
  [[0.26, 0.26], [0.34, 0], [0.18, -0.18], [0.75, 0.92], [0.18, 0.26], [0.34, 0], [0.42, 0.5]],
  [[0.75, 0.75], [0.3, 0], [0.36, -0.5], [0.3, 0], [0.7, 0.95], [0.24, 0], [0.16, -0.16]],
  [[1.22, 1.22], [0.36, 0], [0.2, -0.24], [0.2, 0.24], [0.3, 0], [0.4, 0.56]],
];
export const VALTOZATOK = CSELEK.length;
/** A dob üteme: két lassú futás, aztán egy gyors. */
const UTEM: readonly (readonly [number, number])[] = [[1.3, 1], [1.3, 1], [0.62, 1]];
function ut(u: number, lista: readonly (readonly [number, number])[], korbe: boolean) {
  let hol = 0;
  for (let j = 0; korbe || j < lista.length; j++) {
    const [ido, menny] = lista[j % lista.length];
    if (u < ido) return hol + (menny * u) / ido;
    u -= ido;
    hol += menny;
  }
  return hol + u;
}
/** Hol áll a jelző: 1 a sáv alja, 0 a teteje, a cél a közepe. */
export function needle(r: number, ms: number, p = 0) {
  const u = ms / sweep(r), kor = korOf(p);
  const hol = kor === CSEL ? ut(u, CSELEK[Math.floor(p / 10) % VALTOZATOK], false) : kor === DOB ? ut(u, UTEM, true) : u;
  const x = Math.abs(1 - (hol % 2));
  return kor === INGA ? 0.5 - 0.5 * Math.cos(Math.PI * x) : x;
}
/** Hol van a zöld sáv közepe. A lebegő jégnél ez is úszik, lassabban, mint a jelző. */
export const celja = (ms: number, p = 0) => (korOf(p) === LEBEG ? 0.5 + 0.22 * Math.sin(ms / 620) : 0.5);
/** 2: a közepe, 1: a sáv széle, 0: mellé. */
export function blocks(r: number, ms: number, p = 0) {
  const d = Math.abs(needle(r, ms, p) - celja(ms, p));
  return d <= kozep(r, p) ? 2 : d <= band(r, p) ? 1 : 0;
}
/** Mikor ér a jelző pontosan a közepére: ezekre céloz a bot. */
export function athalad(r: number, p: number, meddig = 3000) {
  const l: number[] = [];
  for (let ms = 4, e = needle(r, 0, p) - celja(0, p); ms <= meddig; ms += 4) {
    const d = needle(r, ms, p) - celja(ms, p);
    if (d === 0 || d * e < 0) l.push(ms - 2);
    e = d || e;
  }
  return l;
}
