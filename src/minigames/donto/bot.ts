import type { Arena } from '../rules.ts';
import { HALF_X, HALF_Z, MEZO, mezoX, mezoZ, OSZLOP, RES, SOR, type DontoState } from './state.ts';

/** Ennyivel az érkezés előtt jó ugrani: akkor ér alá, amikor a legmagasabban van. */
const LEAD = 0.34;
export interface Ugyesseg {
  /** Ennyi mp után veszi észre az új veszélyt. */ react: number;
  /** Az ugrás időzítésének szórása, mp. */ slip: number;
  /** Ekkora eséllyel kapcsol későn. */ daze: number;
}
/** Minden bot egyformán ügyes. */
export const ATLAG: Ugyesseg = { react: 0.4, slip: 0.11, daze: 0.15 };
/** Hibátlan reakció: ezzel mérjük, hogy mindig van-e kiút. */
export const ASZ: Ugyesseg = { react: 0.1, slip: 0, daze: 0 };

export interface Palya extends Pick<DontoState, 'pres' | 'kar' | 'trutyi' | 'szalag' | 'darabok'> {
  /** Hányadik présnyomás, karmenet, trutyi ez: újnál újra elosztják a figyelmüket. */
  no: { pres: number; kar: number; trutyi: number };
  /** Mennyire gyors már a játék, 0-1. */ tempo: number;
}

/** Egy bot figyelme. Azt látja, amit a képernyőn egy ember is. */
export class Fej {
  private seen = { pres: 0, kar: 0, trutyi: 0 };
  private wait = { pres: 0, kar: 0, trutyi: 0 };
  private lead = { kar: LEAD, trutyi: LEAD };
  private home = { x: 3, z: 0, left: 0 };
  /** Hol szeret állni a szalagon: botonként más, és nem a helye dönti el. */
  private readonly kedvenc: number;
  /** Melyik darabot nézte meg utoljára, és utánamegy-e. */
  private darab = { id: -1, kell: false };
  /** Találat után egy darabig kapkod. */
  zavar = 0;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg) { this.kedvenc = arena.rng.range(-2, 6); }

  step(p: Palya, dt: number): boolean {
    const { arena, slot, u } = this, { rng } = arena, a = arena.actors[slot];
    this.zavar = Math.max(0, this.zavar - dt);
    const slow = u.daze ? 1 + (this.zavar > 0 ? 0.6 : 0) + 0.35 * p.tempo : 1;
    for (const g of ['pres', 'kar', 'trutyi'] as const) {
      if (p.no[g] !== this.seen[g]) {
        this.seen[g] = p.no[g];
        this.wait[g] = (u.react * rng.range(0.7, 1.4) + (rng.chance(u.daze * slow) ? rng.range(0.4, 1.1) : 0)) * slow;
        if (g !== 'pres') this.lead[g] = LEAD + (rng.next() + rng.next() + rng.next() - 1.5) * 2 * u.slip * slow * (g === 'kar' ? 1 : 1.7);
      }
      this.wait[g] -= dt;
    }
    this.home.left -= dt;
    if (this.home.left <= 0) this.home = { x: Math.max(-2.5, Math.min(6.5, this.kedvenc + rng.range(-1.5, 1.5))), z: rng.range(-1, 1) * (HALF_Z - 1), left: rng.range(1.2, 3) };
    let { x, z } = this.home, hurry = 0.6;

    // Letépett darab: ha odaér, mielőtt a daráló megenné, többnyire utánamegy.
    const kincs = p.darabok.filter((d) => d.x > -6.2 && Math.hypot(d.x - a.x, d.z - a.z) < 7).sort((q, r) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(r.x - a.x, r.z - a.z))[0];
    if (kincs && kincs.id !== this.darab.id) this.darab = { id: kincs.id, kell: rng.chance(0.6) };
    if (kincs && this.darab.kell && a.x > -6) { x = kincs.x - 0.4; z = kincs.z; hurry = 1; }

    // Trutyi: ha közel a rés, oda áll, különben majd átugorja.
    const goo = this.wait.trutyi <= 0 && p.trutyi ? p.trutyi.csik.find((c) => c.x + c.w / 2 > a.x - 0.8) : undefined;
    if (goo && Math.abs(goo.res - a.z) < 3) { z = goo.res + (slot % 3 - 1) * 0.9; hurry = 1; }
    if (this.wait.pres <= 0 && p.pres && p.pres.k > 0) {
      const s = biztos(p.pres.m, a.x, a.z);
      if (s >= 0) { x = Math.max(mezoX(s) - 1, Math.min(mezoX(s) + 1, a.x)); z = Math.max(mezoZ(s) - 1, Math.min(mezoZ(s) + 1, z)); hurry = 1; }
    }
    if (a.x < -4.5) hurry = 1;
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d / 0.8) * hurry;
    arena.steer(slot, dx / d * k + p.szalag / 8.27, dz / d * k);

    if (!a.grounded) return false;
    // Mennyi idő múlva ér ide, ami elől ugrani kell. Ha a másik szorosan követi, kivár, és egy ugrással viszi át mindkettőt.
    const v = a.vx, { kar, trutyi } = p, jon: [number, number][] = [];
    if (kar.v && this.wait.kar <= 0) { const irany = Math.sign(kar.v), way = (a.x - kar.x) * irany; if (way > 0) jon.push([way / Math.max(1, Math.abs(kar.v) - v * irany), this.lead.kar]); }
    if (trutyi && this.wait.trutyi <= 0) for (const c of trutyi.csik) if (c.x > a.x && Math.abs(a.z - c.res) > RES - 0.45) jon.push([(c.x - a.x) / Math.max(1, trutyi.v + v), this.lead.trutyi]);
    const [elso, utana] = jon.sort((p, q) => p[0] - q[0]);
    return !!elso && elso[0] <= (utana && utana[0] - elso[0] < 0.4 ? elso[1] - 0.19 : elso[1]);
  }
}

/** A legközelebbi mező, ahová nem csap a prés. */
export function biztos(m: number, x: number, z: number): number {
  let best = -1, least = Infinity;
  for (let n = 0; n < OSZLOP * SOR; n++) {
    if (m >> n & 1) continue;
    const dx = Math.max(0, Math.abs(mezoX(n) - x) - MEZO / 2), dz = Math.max(0, Math.abs(mezoZ(n) - z) - MEZO / 2);
    const cost = Math.hypot(dx, dz) + (mezoX(n) < -HALF_X + MEZO ? 1.2 : 0);
    if (cost < least) { least = cost; best = n; }
  }
  return best;
}
