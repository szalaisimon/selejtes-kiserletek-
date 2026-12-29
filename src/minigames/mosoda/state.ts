/** Hat kocsiból három áll be egy meccsen, sorsolt sorrendben. */
export const vehicles = ['MENTŐ', 'TŰZOLTÓ', 'FŐORVOS', 'FAGYIS', 'ISKOLABUSZ', 'SZÖRNYFURGON'];
/** A fényezés színe tisztán, a telefonon és a kijelzőn ugyanaz. */
export const FENYEZES = ['#f8fcff', '#ffb7a4', '#bbdaef', '#ffd3e2', '#ffd76a', '#c3a6ee'];
export const MENETEK = 3, LAPOK = 12;
/** A harmadik koordináta a becsapódás ideje. A még le nem esett foltok sehol sem törölhetők. */
const helyek = [
  [19, 56, 0],
  [34, 56, 0],
  [49, 59, 0],
  [64, 56, 0],
  [81, 56, 0],
  [30, 39, 0],
  [45, 35, 0],
  [63, 36, 0],
  [23, 68, 0],
  [75, 68, 0],
  [40, 69, 0],
  [59, 68, 0],
  [49, 48, 8000],
  [13, 43, 2600],
  [36, 47, 2600],
  [69, 46, 2600],
  [88, 65, 2600],
  [53, 37, 5200],
  [10, 63, 5200],
  [57, 49, 5200],
  [31, 68, 5200],
  [25, 48, 8000],
  [83, 46, 8000],
  [50, 70, 9200],
  [70, 60, 9200],
];
/** Sárbirkózás: ennyivel koszosabb menetnek számít. */
export const SAR = 3;
/** A telefonnak küldött egyetlen szám: a kosz foka, melyik kocsi, és melyik foltrend. */
export const csomag = (fok: number, kocsi: number, lap: number) => fok + 10 * kocsi + 100 * lap;
export const kibont = (param: number) => ({ fok: param % 10, kocsi: Math.floor(param / 10) % 10, lap: Math.floor(param / 100) });
/** Hová és mikor csapódik a kosz ebben a menetben. A helyek nagyjából állandók, de hogy melyik mikor kerül sorra, azt a foltrend keveri. A galambé fix. */
export function foltok(param: number): number[][] {
  const { lap } = kibont(param), szoroz = [1, 5, 7, 11][lap % 4], idok = helyek.filter((_, j) => j !== 12).map((h) => h[2]);
  return helyek.map(([x, y, at], j) => {
    if (j === 12 || !lap) return [x, y, at];
    const k = j > 12 ? j - 1 : j;
    return [x + ((j * 7 + lap * 3) % 5) - 2, y + ((j * 3 + lap) % 3) - 1, idok[(k * szoroz + lap * 5) % 24]];
  });
}
export const DARAB = helyek.length;
export const initial = (param: number): number[] => {
  const { fok, lap } = kibont(param);
  return helyek.map((_, j) => (j === 12 ? 1 : ((j + lap) * 7 + fok * 5) % 12 < 6 + fok ? 3 : 1));
};
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
export const percent = (v: number[], param: number) => Math.round(100 * (1 - sum(v) / sum(initial(param))));
export const wave = (ms: number) =>
  ms >= 8000 && ms < 8750
    ? 'LÉGIPOSTA!'
    : ms >= 9200 && ms < 10000
      ? 'MÉG KETTŐ!'
      : [2600, 5200].some((at) => ms >= at && ms < at + 660)
        ? 'SÁRESŐ!'
        : '';
