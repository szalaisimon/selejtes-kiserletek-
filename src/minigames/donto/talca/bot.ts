import type { Actor } from '../../../game/actor.ts';
import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { BOMBA_R, felszin, FEL_Z, GOLYO_R, melyik, RAGACS_R, ROBBAN, RUGO_R, type TalcaState } from './state.ts';

/** Ennyi irányba néz körül, mielőtt elindul. */
const IRANY = 12;

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új csapdát csak a reakcióideje után vesz észre. */
export class TalcaBot {
  private latta = new Map<number, number>();
  private ido = 0;
  private dont = 0;
  private cel = { x: 0, z: 0 };
  /** Ennyivel ugrik mellé a következő golyónál. */
  private elter = 0;
  /** Ennyi idő múlva kapja föl a lábát a savból. */
  private kapkod = 0;
  /** Hol szeret állni: botonként más, különben mind egy pontra gyűlnének. */
  private readonly kedvenc: { x: number; z: number };
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly lokos: boolean) {
    this.kedvenc = { x: arena.rng.range(-0.55, 0.55), z: arena.rng.range(-0.5, 0.5) };
  }

  step(s: TalcaState, tarsak: readonly Actor[], dt: number, nyom: (action: 'jump' | 'dash') => void): void {
    const { arena, slot, u } = this, { rng } = arena, a = arena.actors[slot];
    this.ido += dt;
    for (const c of [...s.golyok, ...s.bombak, ...s.rugok, ...s.ragacs]) if (!this.latta.has(c.id)) {
      const kesik = rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.7, 1.7) : 0;
      this.elter = (rng.next() + rng.next() - 1) * 2 * u.slip * hiba(arena, slot);
      this.latta.set(c.id, this.ido + u.react * lassu(arena, slot) * rng.range(0.7, 1.4) + kesik);
    }
    if (this.latta.size > 60) this.latta.clear();
    if ((this.dont -= dt) <= 0) {
      this.dont = 0.1 + rng.range(0, 0.08);
      this.cel = this.valaszt(s, a, tarsak);
    }
    const dx = this.cel.x - a.x, dz = this.cel.z - a.z, d = Math.hypot(dx, dz), k = d > 0.12 ? Math.min(1, d / 0.7) / d : 0;
    // Álló helyzetben is ellentart a lejtőnek.
    const lap = s.lapok[melyik(s.lapok, a.x, a.z, 0.3)];
    arena.steer(slot, dx * k - (lap && a.grounded ? lap.s * 1.7 : 0), dz * k);
    if (!a.grounded || a.stun > 0) return;

    // Beleért a lába a savba: aki felugrik, nem ázik, és a tálca is könnyebb lesz alatta.
    if (lap && felszin(s.lapok, a.x) < s.sav + 0.04) {
      if ((this.kapkod -= dt) <= 0) { this.kapkod = u.react * rng.range(0.4, 1.3) * lassu(arena, slot); nyom('jump'); return; }
    } else this.kapkod = Math.max(this.kapkod, u.react * 0.4);
    // Rés vagy perem előtt ugrik, ha a túloldalra tart.
    if (d > 1 && melyik(s.lapok, a.x + dx / d * 0.75, a.z + dz / d * 0.75) < 0 && melyik(s.lapok, this.cel.x, this.cel.z) >= 0) { nyom('jump'); return; }
    for (const g of s.golyok) {
      if (g.k > 0 || this.vak(g.id) || Math.abs(g.z - a.z) > GOLYO_R + a.radius * 0.9) continue;
      const kozel = (a.x - g.x) * Math.sign(g.vx) - GOLYO_R - a.radius, mp = kozel / Math.max(1, Math.abs(g.vx - a.vx));
      if (kozel > -0.4 && mp < 0.17 + this.elter) { nyom('jump'); return; }
    }
    if (!a.dashReady) return;
    // Bomba a lábánál: elrúgja, ha már látja.
    const bomba = s.bombak.find((b) => b.y < 0.6 && !this.vak(b.id) && b.k > 0.3 && Math.hypot(b.x - a.x, b.z - a.z) < 1.9);
    if (bomba && rng.chance(dt * 5)) { this.fordul(bomba.x - a.x, bomba.z - a.z); nyom('dash'); return; }
    if (!this.lokos) return;
    for (const t of tarsak) {
      if (t === a || !t.grounded || t.guard > 0) continue;
      const tx = t.x - a.x, tz = t.z - a.z, td = Math.hypot(tx, tz) || 1;
      if (td > 2.5) continue;
      // Oda löki, ahol nincs tálca, vagy ahol mindjárt baj lesz.
      const x = t.x + tx / td * 3.6, z = t.z + tz / td * 3.6, le = melyik(s.lapok, x, z) < 0;
      const baj = le || felszin(s.lapok, x) < s.sav || s.bombak.some((b) => Math.hypot(b.x - x, b.z - z) < ROBBAN);
      if (rng.chance(dt * (baj ? 0.95 : 0.3) / lassu(arena, slot))) { this.fordul(tx, tz); nyom('dash'); return; }
    }
  }

  private fordul(x: number, z: number): void { const d = Math.hypot(x, z) || 1; this.arena.steer(this.slot, x / d, z / d); }
  private vak(id: number): boolean { return this.ido < (this.latta.get(id) ?? Infinity); }

  private valaszt(s: TalcaState, a: Actor, tarsak: readonly Actor[]): { x: number; z: number } {
    let legjobb = { x: a.x, z: a.z }, legkisebb = this.ara(s, a.x, a.z, a, tarsak) - 0.25;
    const nez = (x: number, z: number, ut: number) => {
      const ar = this.ara(s, x, z, a, tarsak) + ut * 0.12 + 0.35 * this.ara(s, (x + a.x) / 2, (z + a.z) / 2, a, tarsak);
      if (ar < legkisebb) { legkisebb = ar; legjobb = { x, z }; }
    };
    const el = this.arena.rng.range(0, Math.PI * 2);
    for (let i = 0; i < IRANY; i++) for (const r of [1.3, 2.9]) nez(a.x + Math.cos(el + i / IRANY * 2 * Math.PI) * r, a.z + Math.sin(el + i / IRANY * 2 * Math.PI) * r, r);
    for (const l of s.lapok) nez(l.kozep + this.kedvenc.x * l.fel, this.kedvenc.z * FEL_Z, Math.min(4, Math.abs(l.kozep - a.x)));
    if (s.infuzio) nez(s.infuzio.x, s.infuzio.z, 1);
    return legjobb;
  }

  /** Mennyire rossz hely ez most: a nagyobb a rosszabb. */
  private ara(s: TalcaState, x: number, z: number, a: Actor, tarsak: readonly Actor[]): number {
    const n = melyik(s.lapok, x, z);
    if (n < 0) return 40;
    const l = s.lapok[n], szel = Math.min(l.fel - Math.abs(x - l.kozep), FEL_Z - Math.abs(z)), y = felszin(s.lapok, x);
    let ar = 0.1 * Math.abs(x - l.kozep) + 0.06 * Math.abs(z) + Math.max(0, 1.7 - szel) * 1.8 - y * 0.9;
    ar += y < s.sav + 0.08 ? 18 : 9 * Math.max(0, 1 - (y - s.sav) / 0.6);
    if (s.vesz === n) ar += 25;
    for (const g of s.golyok) {
      if (this.vak(g.id) || g.k > 1.1 || (x - g.x) * Math.sign(g.vx) < -1) continue;
      ar += Math.max(0, GOLYO_R + a.radius + 0.35 - Math.abs(z - g.z)) * 7;
    }
    for (const b of s.bombak) if (!this.vak(b.id)) ar += Math.max(0, ROBBAN + 0.4 - Math.hypot(x - b.x, z - b.z)) * (b.k < 1.5 ? 6 : 1);
    for (const r of s.rugok) if (r.k > -0.1 && r.k < 1.1 && !this.vak(r.id)) ar += Math.max(0, RUGO_R + a.radius + 0.2 - Math.hypot(x - r.x, z - r.z)) * 5;
    for (const r of s.ragacs) if (!this.vak(r.id)) ar += Math.max(0, RAGACS_R + 0.3 - Math.hypot(x - r.x, z - r.z)) * 1.6;
    for (const t of tarsak) if (t !== a) ar += Math.max(0, 2.1 - Math.hypot(x - t.x, z - t.z)) * 1.1;
    if (s.infuzio) ar -= 9 / (1 + Math.hypot(x - s.infuzio.x, z - s.infuzio.z) / (1 + BOMBA_R));
    return ar;
  }
}
