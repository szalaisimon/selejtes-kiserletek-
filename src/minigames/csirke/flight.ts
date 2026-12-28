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
export function windText(wind: number) {
  return wind === 0 ? 'SZÉLCSEND' : wind < 0 ? '← ELLENSZÉL ' + -wind : 'HÁTSZÉL ' + wind + ' →';
}
