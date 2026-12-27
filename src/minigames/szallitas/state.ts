/** A szállítás állapota a kijelzőnek. */
export interface SzallitasState {
  kind: 'szallitas';
  /** A leadó lap helye a Z tengelyen: időnként átcsúszik a másik oldalra. */
  dropZ: number;
  /** Helyenként a fejen vitt minta dőlése (radián, X és Z felé), vagy null, ha nem visz semmit. */
  loads: ([number, number] | null)[];
}

/** A pálya berendezése. A szabály ezeknek ütköztet, a kijelző ide rajzol. */
export const BOX = 1.4;
/** A pult: ládák egymás mellett, rajtuk a minták. Aki odaér, kap egyet. A lenti szalag végét is lezárja, így az nem a mélybe visz, hanem ide. */
export const SHELF = { x: -8.2, z: [-1.65, 0, 1.65, 3.3, 4.95] };
/** Két láda középen: kerülni kell, ezért nem lehet végig egyenesen rohanni. */
export const CRATES = [{ x: -1.7, z: -1.6 }, { x: 1.7, z: 1.6 }];
export const DROP = { x: 6, half: 1.3, side: 1.8 };
/** Ekkora dőlésnél (radián) borul le. */
export const LIMIT = 0.9;
