import type { Actor } from '../../../game/actor.ts';
import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { bardZ, BILINCS, FEL_Z, HUPPAN_R, IDO, inEllipszis, JELZES, MAROK_R, RENGES_V, ROBBAN, SOPOR_X, szelek, TAPS_Z, TENYER, TU_R, type Keze, type KezState } from './state.ts';

/** Ennyi irányba néz körül, mielőtt elindul. */
const IRANY = 12;
/** Ezek a mozdulatok a cukorka helyét követik, és ütés vagy markolás lesz belőlük. */
const KESZUL = new Set(['emel', 'csel', 'nyul']);
const CSAP = new Set(['csap', 'fog', 'lent']);

export interface Latvany { s: KezState; elok: readonly number[]; kezben: number; parna: number; gyogyul: boolean; fogva: boolean; lives: readonly number[] }

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden újat csak a reakcióideje után vesz észre. */
export class KezBot {
  private latta = new Map<string, number>();
  private ido = 0;
  private dont = 0;
  private cel = { x: 0, z: 0 };
  /** Az emelés ekkora részénél dobja el a cukorkát: ki gyávább, ki merészebb. */
  private merszeg = 0.7;
  private elter = 0;
  /** Kipécézte magának a cukorkát: most megy érte. */
  private kell = true;
  private readonly kedvenc: { x: number; z: number };
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly artos: boolean) {
    this.kedvenc = { x: arena.rng.range(-0.7, 0.7), z: arena.rng.range(-0.6, 0.6) };
  }

  /** Mikortól látja: az első felbukkanás után a reakcióidejével. */
  private tudja(kulcs: string): boolean {
    let mikor = this.latta.get(kulcs);
    if (mikor === undefined) {
      const { arena, slot, u } = this, { rng } = arena;
      if (this.latta.size > 80) this.latta.clear();
      mikor = this.ido + u.react * lassu(arena, slot) * rng.range(0.7, 1.4) + (rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.4, 1) : 0);
      this.latta.set(kulcs, mikor);
      this.merszeg = u.daze ? rng.range(0.55, 1.12) : 0.5;
      this.elter = (rng.next() + rng.next() - 1) * 2 * u.slip * hiba(arena, slot);
      this.kell = rng.chance(0.75);
    }
    return this.ido >= mikor;
  }
  private kulcs(h: Keze, n: number): string { return `k${n}${h.m === 'csel' ? 'emel' : h.m}${Math.round((this.ido - h.k) * 5)}`; }

  step(l: Latvany, dt: number, nyom: (action: 'jump' | 'grab') => void): void {
    const { arena, slot } = this, { rng, actors } = arena, a = actors[slot], { s } = l;
    this.ido += dt;
    if (l.fogva) {
      // A kézben: a legközelebbi kupac fölé kormányozza magát.
      const h = s.kezek.find((q) => q.a === slot && q.m === 'tart'), c = l.elok.map((i) => actors[i]).sort((p, q) => Math.hypot(p.x - (h?.tx ?? 0), p.z - (h?.tz ?? 0)) - Math.hypot(q.x - (h?.tx ?? 0), q.z - (h?.tz ?? 0)))[0];
      if (h && c && this.artos) { const dx = c.x + c.vx * 0.6 - h.tx, dz = c.z + c.vz * 0.6 - h.tz, d = Math.max(1, Math.hypot(dx, dz)); arena.steer(slot, dx / d, dz / d); } else arena.steer(slot, 0, 0);
      return;
    }
    const enyem = s.cukor.find((c) => c.h === slot);
    if ((this.dont -= dt) <= 0) { this.dont = 0.09 + rng.range(0, 0.07); this.cel = this.valaszt(l, a, !!enyem); }
    const dx = this.cel.x - a.x, dz = this.cel.z - a.z, d = Math.hypot(dx, dz), k = d > 0.15 ? Math.min(1, d / 0.7) / d : 0;
    arena.steer(slot, dx * k, dz * k);
    if (a.stun > 0) return;

    // Ugrani kell: söprés és rengés.
    if (a.grounded) {
      for (const [n, h] of s.kezek.entries()) if (h.m === 'sopor' && this.tudja('s' + n + Math.round((this.ido - h.k) * 2))) {
        const kozel = (a.x - h.x) * h.a - SOPOR_X - a.radius * 0.5, v = 7 + 7 * Math.min(1, h.k / 0.35);
        if (kozel > -0.3 && kozel / Math.max(2, v - a.vx * h.a) < 0.15 + this.elter * 0.6) { nyom('jump'); return; }
      }
      if (s.renges && s.renges.by !== slot && this.tudja('r' + s.renges.by)) {
        const kozel = Math.hypot(a.x - s.renges.x, a.z - s.renges.z) - s.renges.r;
        if (kozel > 0 && kozel / RENGES_V < 0.2 + this.elter * 0.6) { nyom('jump'); return; }
      } else if (!s.renges) for (const i of [0, 1, 2, 3, 4, 5]) this.latta.delete('r' + i);
    }

    const tarsak = l.elok.filter((i) => i !== slot).map((i) => actors[i]);
    if (enyem) {
      if (l.kezben > 0) return;
      for (const [n, h] of s.kezek.entries()) {
        if (!KESZUL.has(h.m) || Math.hypot(h.tx - a.x, h.tz - a.z) > 3 || !this.tudja(this.kulcs(h, n))) continue;
        if (h.k < this.merszeg * (h.m === 'nyul' ? IDO.nyul : IDO.emel)) continue;
        this.eldob(a, tarsak, s); nyom('grab'); return;
      }
      return;
    }
    // Bomba a lábánál: valakihez vágja.
    const bomba = s.bomba.find((b) => b.y < 0.8 && b.k > 0.35 && b.k < 1.7 && Math.hypot(b.x - a.x, b.z - a.z) < 1.8);
    if (bomba && this.artos && this.tudja('b' + bomba.id) && rng.chance(dt * 6)) { this.eldob(a, tarsak, s); nyom('grab'); return; }
    if (!this.artos || l.parna > 0) return;
    // Párna: annak, akinél a cukorka van.
    const gazda = s.cukor.filter((c) => c.h >= 0 && c.h !== slot).map((c) => ({ c, i: c.h, b: actors[c.h] })).filter(({ b }) => Math.hypot(b.x - a.x, b.z - a.z) < 6.5)[0];
    if (gazda && !s.kezek.some((h) => KESZUL.has(h.m) && Math.hypot(h.tx - gazda.b.x, h.tz - gazda.b.z) < 3)) {
      const teli = s.csik[gazda.i];
      if (rng.chance(dt * (0.12 + 1.3 * teli * teli) / lassu(arena, slot))) { const b = gazda.b, t = Math.hypot(b.x - a.x, b.z - a.z) / 16; this.fordul(b.x + b.vx * t - a.x, b.z + b.vz * t - a.z); nyom('grab'); return; }
      if (a.grounded && Math.hypot(gazda.b.x - a.x, gazda.b.z - a.z) < 2.3 && rng.chance(dt * 0.7)) { this.fordul(gazda.b.x - a.x, gazda.b.z - a.z); nyom('jump'); }
    }
  }

  private eldob(a: Actor, tarsak: readonly Actor[], s: KezState): void {
    const { rng } = this.arena, [bal, jobb] = szelek(s.szakasz, s.ol);
    if (!this.artos || !tarsak.length) {
      // Üres helyre teszi le.
      let jo = 0, legjobb = -1;
      for (let i = 0; i < 12; i++) {
        const w = i / 12 * Math.PI * 2, x = a.x + Math.sin(w) * 5, z = a.z + Math.cos(w) * 5;
        const ter = (x > bal && x < jobb ? 3 : 0) + (Math.abs(z) < FEL_Z ? 2 : 0) + Math.min(4, ...tarsak.map((t) => Math.abs((t.x - a.x) * Math.cos(w) - (t.z - a.z) * Math.sin(w)) + ((t.x - a.x) * Math.sin(w) + (t.z - a.z) * Math.cos(w) < 0 ? 4 : 0)));
        if (ter > legjobb) { legjobb = ter; jo = w; }
      }
      this.fordul(Math.sin(jo), Math.cos(jo));
      return;
    }
    const b = [...tarsak].sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) + (p.guard > 0 ? 6 : 0) - Math.hypot(q.x - a.x, q.z - a.z) - (q.guard > 0 ? 6 : 0))[0], t = Math.hypot(b.x - a.x, b.z - a.z) / 15.5;
    const w = Math.atan2(b.x + b.vx * t * 0.9 - a.x, b.z + b.vz * t * 0.9 - a.z) + (rng.next() + rng.next() - 1) * 0.5 * this.u.slip * hiba(this.arena, this.slot);
    this.fordul(Math.sin(w), Math.cos(w));
  }
  private fordul(x: number, z: number): void { const d = Math.hypot(x, z) || 1; this.arena.steer(this.slot, x / d, z / d); }

  private valaszt(l: Latvany, a: Actor, enyem: boolean): { x: number; z: number } {
    const { rng } = this.arena, [bal, jobb] = szelek(l.s.szakasz, l.s.ol);
    let legjobb = { x: a.x, z: a.z }, legkisebb = this.ara(l, a.x, a.z, a, enyem) - 0.2;
    const nez = (x: number, z: number, ut: number) => {
      const ar = this.ara(l, x, z, a, enyem) + ut * 0.1 + 0.35 * this.ara(l, (x + a.x) / 2, (z + a.z) / 2, a, enyem);
      if (ar < legkisebb) { legkisebb = ar; legjobb = { x, z }; }
    };
    const el = rng.range(0, Math.PI * 2);
    for (let i = 0; i < IRANY; i++) for (const r of [1.4, 3.2]) nez(a.x + Math.cos(el + i / IRANY * 2 * Math.PI) * r, a.z + Math.sin(el + i / IRANY * 2 * Math.PI) * r, r);
    nez((bal + jobb) / 2 + this.kedvenc.x * (jobb - bal) / 2, this.kedvenc.z * FEL_Z, 2);
    for (const c of l.s.cukor) if (c.h === -1 && c.x > bal && c.x < jobb) nez(c.x, c.z, 1);
    return legjobb;
  }

  /** Mennyire rossz hely ez most: a nagyobb a rosszabb. */
  private ara(l: Latvany, x: number, z: number, a: Actor, enyem: boolean): number {
    const { s, elok } = l, { slot } = this, { actors } = this.arena, [bal, jobb] = szelek(s.szakasz, s.ol);
    if (x < bal + 0.3 || x > jobb - 0.3 || Math.abs(z) > FEL_Z - 0.4) return 40;
    const kozep = (bal + jobb) / 2, szel = Math.min(x - bal, jobb - x), lebeg = s.szakasz >= 3 ? 1.9 : 1;
    let ar = 0.05 * Math.abs(x - kozep) + Math.max(0, 1.6 * lebeg - szel) * 1.6 + Math.max(0, 1.2 - (FEL_Z - Math.abs(z))) * 0.5;
    // A lecsúszó szárnyról előre elindul.
    if (s.szakasz === 2 && s.ol && s.valt > 0 && x * s.ol > 1) ar += 14 + x * s.ol;
    s.kezek.forEach((h, n) => {
      const dx = x - h.tx, dz = z - h.tz;
      if (CSAP.has(h.m) && this.tudja(this.kulcs(h, n))) { if (h.m !== 'lent') ar += h.m === 'csap' ? (inEllipszis(dx, dz, 0.6) ? 16 - 3 * Math.hypot(dx / TENYER.x, dz / TENYER.z) : 0) : Math.max(0, MAROK_R + 0.5 - Math.hypot(dx, dz)) * 8; }
      // Más feje fölött készül: onnan elhúzódik.
      else if (KESZUL.has(h.m) && !enyem && this.tudja(this.kulcs(h, n))) ar += Math.max(0, 4.4 - Math.hypot(dx, dz)) * 2.6;
      else if (h.m === 'tart' || h.m === 'hajit') ar += Math.max(0, HUPPAN_R + 1.4 - Math.hypot(dx, dz)) * 6;
      else if ((h.m === 'tapsk' || h.m === 'taps') && !n && this.tudja(this.kulcs(h, n))) ar += Math.max(0, TAPS_Z + 0.7 - Math.abs(dz)) * 8;
    });
    for (const q of s.tu) if (q.k > 0 && this.tudja('t' + q.id)) {
      const d = Math.hypot(x - q.x, z - q.z);
      ar += Math.max(0, TU_R + 0.6 - d) * (q.k < JELZES.tuZar + 0.25 ? 9 : 1);
    }
    for (const b of s.bomba) if (this.tudja('b' + b.id)) ar += Math.max(0, ROBBAN + 0.4 - Math.hypot(x - b.x, z - b.z)) * (b.k < 1.4 ? 6 : 1);
    if (s.bard !== null && this.tudja('bard')) { const bz = bardZ(s.bard + 0.35); ar += Math.max(0, 1.5 - Math.abs(z - bz)) * 7 + (z > bz ? 2.5 : 0); } else if (s.bard === null) this.latta.delete('bard');
    const b = s.bilincs;
    if (b && b.k > 0 && (b.a === slot || b.b === slot)) { const o = actors[b.a === slot ? b.b : b.a]; ar += Math.max(0, BILINCS.szakad + 0.5 - Math.hypot(x - o.x, z - o.z)) * 0.8; }
    for (const i of elok) if (i !== slot) {
      const t = actors[i], d = Math.hypot(x - t.x, z - t.z), gazda = s.cukor.some((c) => c.h === i);
      ar += Math.max(0, 2.8 - d) * 1.3;
      // A cukorkáshoz dobótávolságba húzódik, a saját cukorkájával viszont elkerüli a többieket.
      if (gazda && !enyem && this.artos) ar += Math.max(0, d - 6) * 0.5;
      if (enyem) ar += Math.max(0, 3.4 - d) * 0.5;
    }
    if (!enyem) for (const c of s.cukor) if (c.h === -1 && c.y < 4 && (this.kell || !this.artos)) ar -= 7 / (1 + Math.hypot(x - c.x, z - c.z));
    return ar;
  }
}
