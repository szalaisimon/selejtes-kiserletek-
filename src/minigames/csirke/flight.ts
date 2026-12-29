/** Amit kilőnek: mekkorát lök rajta az ütő, mennyire kap bele a szél, és mekkora. A legjobb szög csak a széltől függ, a hossz a madártól is. */
export const MADARAK = [
  { nev: 'CSIRKE', v: 30, szel: 1, meret: 1 },
  { nev: 'PULYKA', v: 27, szel: 0.5, meret: 1.12 },
  { nev: 'KISCSIBE', v: 29, szel: 1.6, meret: 0.7 },
  { nev: 'PINGVIN', v: 31, szel: 0.75, meret: 1.04 },
] as const;
/** A telefonnak küldött egyetlen szám: a szél, és hogy melyik madár repül. */
export const csomag = (wind: number, madar: number) => wind + 100 * madar;
export const kibont = (param: number) => { const madar = Math.max(0, Math.round(param / 100)); return { madar, wind: param - 100 * madar }; };
/** A szél vízszintes gyorsulás. A rajtvonal mögött nulla métert mérünk. */
export function flight(degrees: number, wind: number, madar = 0) {
  const { v } = MADARAK[madar];
  const a = (degrees * Math.PI) / 180,
    vx = v * Math.cos(a),
    vy = v * Math.sin(a),
    duration = (2 * vy) / 20;
  const x = (t: number) => vx * t + (wind * t * t) / 2;
  return { duration, x, y: (t: number) => vy * t - 10 * t * t, meters: Math.max(0, Math.round(x(duration) * 100) / 100) };
}

/** Az elméleti csúcs körüli egész fokok közül a mérőszalagon is jobbik szög. */
export function optimum(wind: number) {
  const below = Math.floor(45 + (Math.atan(wind / 20) * 90) / Math.PI);
  return flight(below, wind).meters >= flight(below + 1, wind).meters ? below : below + 1;
}
/** Szándékosan nincs benne szám: a pontos szélből fejben ki lehetne számolni a legjobb szöget. */
export function windText(wind: number) {
  if (!wind) return 'SZÉLCSEND';
  const name = (Math.abs(wind) <= 5 ? 'GYENGE ' : Math.abs(wind) <= 10 ? 'ERŐS ' : 'VIHAROS ') + (wind < 0 ? 'ELLENSZÉL' : 'HÁTSZÉL');
  return wind < 0 ? '← ' + name : name + ' →';
}

/**
 * A célzás közben látható becslés, méterben: nagyjából hova érhet a csirke. A valódi hossz mindig benne van, de sosem kötött helyen:
 * a sáv a szöggel és az idővel is vándorol, ezért sem a közepéből, sem a legtávolabbi állásából nem olvasható ki a legjobb szög.
 */
export function guess(degrees: number, wind: number, seconds: number, madar = 0) {
  const meters = flight(degrees, wind, madar).meters, half = 11 + 2 * Math.sin(seconds * 1.7 + wind);
  const off = half * 0.86 * (0.62 * Math.sin(degrees * 0.47 + wind * 1.9 + seconds * 1.1) + 0.38 * Math.sin(degrees * 0.21 - wind * 0.8 - seconds * 1.9));
  return { from: Math.max(0, meters + off - half), to: Math.max(4, meters + off + half) };
}
