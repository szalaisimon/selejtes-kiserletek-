export interface KorongState { kind: 'korong'; phase: 'indul' | 'megy' | 'vege'; t: number; /** A korong sugara most. */ r: number;
  /** Buborékok: hol járnak, és ki fújta. */
  b: [x: number, z: number, by: number][];
  /** Mennyire van felfújva a kiesettek következő buboréka, 0-1. Aki még talpon van, annak -1. */
  l: number[];
  /** A középen dagadó gejzír, 0-1, a végén kipukkad. -1: most nincs. */
  g: number;
  /** Hol dagad. Az első menetben mindig középen, utána vándorol. */
  gx: number; gz: number; }
/** A kamera elfordulása fokban. A kar ehhez igazodik. */
export const YAW = 28;
/** Ennyi mp után kezd szűkülni a korong, és ennyi alatt fogy el. */
export const SHRINK = { after: 6, over: 18 };
/** Gejzír a tabletta közepén: `swell` mp-ig dagad, aztán a `blast` körön belül mindenkit kifelé lök, a `reach` körig. `least`: ennél kisebb tablettán már nem kezdődik. */
export const GEYSER = { first: [3.5, 5.5], every: [3, 4.5], swell: 1.7, radius: 2.6, reach: 5.6, lift: 7, stun: 0.35, least: 2.8 } satisfies Record<string, number | [number, number]>;
/** A kiesettek buboréka: áthalad a tálon, és arra löki az elsőt, akit talál, amerre tart. */
export const BUBBLE = { speed: 7.5, radius: 0.9, y: 0.9, load: 1.8, push: 16, lift: 6, stun: 0.4 };
/** Ekkora körben hat a gejzír egy `r` sugarú tablettán: mindig marad mellette hely, ahová ki lehet húzódni. */
export const blast = (r: number) => Math.min(GEYSER.radius, r * 0.58);
