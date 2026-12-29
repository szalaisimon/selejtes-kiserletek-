/** A szél vízszintes gyorsulás. A rajtvonal mögött nulla métert mérünk. */
export function flight(degrees: number, wind: number) {
  const a = (degrees * Math.PI) / 180,
    vx = 30 * Math.cos(a),
    vy = 30 * Math.sin(a),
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
export function guess(degrees: number, wind: number, seconds: number) {
  const meters = flight(degrees, wind).meters, half = 11 + 2 * Math.sin(seconds * 1.7 + wind);
  const off = half * 0.86 * (0.62 * Math.sin(degrees * 0.47 + wind * 1.9 + seconds * 1.1) + 0.38 * Math.sin(degrees * 0.21 - wind * 0.8 - seconds * 1.9));
  return { from: Math.max(0, meters + off - half), to: Math.max(4, meters + off + half) };
}
