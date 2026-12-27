import { hiba, lassu } from '../kozos.ts';
import type { Arena } from '../rules.ts';
import { OSZLOP, SUGAR, TEST } from './state.ts';

export type Fajta = 'atlag' | 'tavoli';
export interface Helyzet { /** Kinél van lombik. */ gazda: readonly number[]; kaphat: (slot: number) => boolean; /** Mennyire áll jól valaki: minél kisebb, annál jobban. */ allas: (slot: number) => number }

/** Egy bot figyelme: késve veszi észre a változást, nem fut tökéletes irányba, és ha messze van a veszély, elkényelmesedik. */
export class Fej {
  private cel = -1; private ujra = 0; private szog = 0; private gond = 0; private elter = 0; private fut = 1;
  private forog = 1;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly fajta: Fajta) {}

  step(h: Helyzet, dt: number): void {
    const { arena, slot } = this, { actors, rng } = arena, a = actors[slot];
    this.ujra -= dt; this.gond -= dt;
    if (this.gond <= 0) { this.gond = rng.range(0.3, 0.7); this.elter = rng.range(-0.3, 0.3) * hiba(arena, slot); this.forog = rng.chance(0.5) ? 1 : -1; this.fut = Math.min(1, rng.range(0.86, 1) / Math.sqrt(lassu(arena, slot))); }
    if (h.gazda.includes(slot)) {
      if (this.ujra <= 0 || this.cel < 0 || !h.kaphat(this.cel)) {
        this.ujra = rng.range(0.6, 1.3);
        // A legközelebbit nézi ki, de szívesebben azt, aki jobban áll.
        let best = Infinity;
        this.cel = -1;
        actors.forEach((o, i) => { if (!h.kaphat(i)) return; const d = Math.hypot(o.x - a.x, o.z - a.z) + h.allas(i) + rng.range(0, 1.5); if (d < best) { best = d; this.cel = i; } });
      }
      const o = actors[this.cel];
      if (!o) { arena.steer(slot, 0, 0); return; }
      const e = Math.min(0.35, Math.hypot(o.x - a.x, o.z - a.z) / 14);
      this.menj(o.x + o.vx * e, o.z + o.vz * e, 1, this.elter * 0.6);
      return;
    }
    this.cel = -1;
    if (this.ujra > 0) { this.menjSzog(this.szog, this.fut); return; }
    this.ujra = rng.range(0.12, 0.3) * lassu(arena, slot) ** 2;
    // Tizenhat irány közül abba indul, ahol leginkább eltávolodik a gazdától, és nem szorul a peremhez.
    let best = -Infinity, near = Infinity;
    for (const g of h.gazda) near = Math.min(near, Math.hypot(actors[g].x - a.x, actors[g].z - a.z));
    for (let k = 0; k < 16; k++) {
      const w = k / 16 * Math.PI * 2, x = a.x + Math.sin(w) * 2.6, z = a.z + Math.cos(w) * 2.6, r = Math.hypot(x, z);
      let v = -3 * Math.max(0, r - (SUGAR - 1.3)) - 4 * Math.max(0, OSZLOP + 1.2 - r) + rng.range(0, 0.5);
      for (const g of h.gazda) { const q = actors[g]; v += (this.fajta === 'tavoli' ? 1.4 : 1) * Math.min(this.fajta === 'tavoli' ? 99 : 9, Math.hypot(q.x + q.vx * 0.3 - x, q.z + q.vz * 0.3 - z)); }
      v += 0.4 * Math.cos(w - this.szog);
      if (v > best) { best = v; this.szog = w; }
    }
    const lazul = this.fajta === 'tavoli' ? 1 : near > 9 ? 0.5 : near > 7 ? 0.8 : 1;
    this.szog += this.elter * 0.7;
    this.fut = this.fajta === 'tavoli' ? 1 : Math.min(1, this.fut) * lazul + (near < 4 ? 0.15 : 0);
  }

  private menjSzog(w: number, k: number): void { this.arena.steer(this.slot, Math.sin(w) * Math.min(1, k), Math.cos(w) * Math.min(1, k)); }
  /** Egy pont felé, a középső égőt oldalról kerülve. */
  private menj(x: number, z: number, k: number, elter: number): void {
    const a = this.arena.actors[this.slot], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / (d * d)));
    const px = a.x + dx * t, pz = a.z + dz * t, keres = OSZLOP + TEST + 0.15;
    let w = Math.atan2(dx, dz) + elter;
    if (t > 0 && t < 1 && Math.hypot(px, pz) < keres) {
      // Amelyik oldalon az egyenes elhalad, arra kerül.
      const s = Math.sign(a.x * dz - a.z * dx) || this.forog, r = Math.hypot(a.x, a.z), ki = Math.asin(Math.min(1, keres / Math.max(keres, r)));
      w = Math.atan2(-a.x, -a.z) + s * ki;
    }
    this.menjSzog(w, k);
  }
}
