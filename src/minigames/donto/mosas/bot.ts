import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { HALALOS, kul, leeres, MAGNES_R, PALYA, R, TAPAD, VIZ, ZOKNI_R, ZOKNI_TALAL, type MosasState } from './state.ts';

/** Amit egy játékosról a képen is látni. A hely a dereka, a dob közepétől. */
export interface Test {
  i: number; x: number; y: number; vx: number; vy: number;
  /** A szöge és a szögsebessége, amíg a falon van. */ th: number; om: number; fold: boolean;
  /** 0: szabad, 1: tapad, 2: ragacsos. */ fog: number; tap: number; ved: number; kabul: number;
}

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új veszélyt csak a reakcióideje után vesz észre. */
export class MosasBot {
  private latta = new Map<string, number>();
  private ido = 0;
  private dont = 0;
  /** Hová fut a falon (szög). */
  private cel = 0;
  /** Éppen fölviteti magát: ütni vagy a tasakért. */
  private terv: '' | 'ut' | 'tasak' = '';
  private kedv: number;
  /** Ennyivel mér mellé a következő zuhanásnál. */
  private elter = 0;
  private ugrott = 0;
  private figyel = 0;
  /** Hol akar lenni a leálláskor: a tetején, hogy ő essen, vagy lent, hogy legyen ideje elfutni. */
  private hely = Math.PI;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantas: boolean) { this.kedv = arena.rng.range(3, 9); }

  step(s: MosasState, p: Test, tarsak: readonly Test[], dt: number, ugrik: () => void): void {
    const { arena, slot, u } = this, { rng } = arena;
    this.ido += dt; this.kedv -= dt; this.ugrott -= dt; this.dont -= dt;
    for (const z of s.zoknik) this.eszrevesz('z' + z.id + z.f);
    if (s.magnes) this.eszrevesz('m'); else this.latta.delete('m');
    if (s.viz) this.eszrevesz('v'); else this.latta.delete('v');
    if (s.mod === 'csend') this.eszrevesz('c'); else if (s.mod !== 'potyog') this.latta.delete('c');
    if (this.latta.size > 60) this.latta.clear();
    if (p.kabul > 0) { arena.hold(slot, false); this.terv = ''; return; }
    if (p.fog === 2) { this.ugrott -= dt; if (this.ugrott <= 0 && this.veszely(s, p, tarsak, p.x) > 0) { this.ugrott = 0.16 * lassu(arena, slot); ugrik(); } return; }
    if ((s.mod === 'fel' && s.k < 0.9) || s.mod === 'porog') { this.porog(s, p); return; }
    if (!p.fold) { this.zuhan(s, p, tarsak); return; }
    if (p.fog) { this.kapaszkodik(s, p, tarsak, dt); return; }

    // -------- a dob alján
    if (this.dont <= 0) {
      this.dont = 0.09 + rng.range(0, 0.06);
      this.cel = this.valaszt(s, p, tarsak);
    }
    const veszely = this.veszely(s, p, tarsak, p.x), viz = !!s.viz && !this.vak('v') && s.viz.k > -VIZ.tart, ir = Math.sign(s.w || 1);
    if (!this.terv && p.tap > 0.85 && veszely < 0.4 && s.mod === 'megy' && !s.fordul) {
      if (s.tasak && rng.chance(dt * 1.4 / lassu(arena, slot))) this.terv = 'tasak';
      else if (this.kedv <= 0) { this.terv = 'ut'; this.kedv = rng.range(3.5, 8) * (0.7 + 0.12 * tarsak.length) * lassu(arena, slot); }
    }
    if (this.terv && (veszely > 0.6 || (this.terv === 'tasak' && !s.tasak) || s.fordul || p.tap < 0.6)) this.terv = '';
    let cel = this.terv ? ir * 1.25 : this.cel, tart = false;
    if (this.terv && p.th * ir > 0.78) { tart = true; this.ujElter(); }
    // A lúgból fölmenekül a falra, és ott megtapad.
    if (viz && !this.terv) {
      if (Math.abs(cel) < 0.72) cel = (Math.abs(p.th) > 0.3 ? Math.sign(p.th) : ir) * 1.1;
      if (Math.abs(p.th) > 0.86 && p.tap > 0.3 && veszely < 0.5 && (s.viz!.k < 0.2 || s.viz!.k > 0) && rng.chance(dt * 6)) tart = true;
    }
    // Az oldalfal menedék: a mágnes és a zokni oda nem ér ki.
    if (veszely > 0.4 && Math.abs(p.th) > 0.78 && p.th * ir > 0 && p.tap > 0.2) tart = true;
    arena.hold(slot, tart);
    const d = kul(cel, p.th), k = Math.abs(d) < 0.05 && !viz ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 0.12 + 0.35);
    this.fut(p, k);
    // Borda jön: átugorja, ha nem akar vele fölmenni.
    if (s.borda > 0.5 && this.ugrott <= 0 && !this.terv) for (let n = 0; n < 3; n++) {
      const rel = kul(p.th, s.fi + n * Math.PI * 2 / 3) * ir, kozel = (rel * PALYA - 0.8) / Math.max(1, Math.abs(s.w * PALYA - p.vx * Math.cos(p.th)));
      if (rel > 0 && kozel < 0.24 && Math.abs(p.th) < 1) { this.ugrott = 0.5; if (rng.chance(0.75 / hiba(arena, slot) + (u.daze ? 0 : 0.25))) ugrik(); }
    }
  }

  private eszrevesz(kulcs: string): void {
    if (this.latta.has(kulcs)) return;
    const { arena, slot, u } = this, { rng } = arena, kesik = rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.5, 1.3) : 0;
    this.latta.set(kulcs, this.ido + u.react * lassu(arena, slot) * rng.range(0.7, 1.4) + kesik);
  }
  private vak(kulcs: string): boolean { return this.ido < (this.latta.get(kulcs) ?? Infinity); }
  private ujElter(): void { const { arena, slot, u } = this; this.elter = (arena.rng.next() + arena.rng.next() - 1) * 2.4 * (u.slip * hiba(arena, slot)) / 0.3; }

  /** A falon futás: a kar arra húz, amerre a képen a fal vezet. */
  private fut(p: Test, k: number): void { this.arena.steer(this.slot, Math.cos(p.th) * k, -Math.sin(p.th) * k); }

  /** Mennyire veszélyes ott állni (vízszintes hely): 0 semmi, 1 biztos találat. */
  private veszely(s: MosasState, p: Test, tarsak: readonly Test[], x: number): number {
    let v = 0;
    const ad = (cx: number, sugar: number, mikor: number) => { v = Math.max(v, Math.min(1, Math.max(0, (sugar + 0.55 - Math.abs(x - cx)) / 0.55)) * (mikor < 1.1 ? 1 : 0.5)); };
    for (const z of s.zoknik) {
      if (this.vak('z' + z.id + z.f)) continue;
      if (z.k > 0) { ad(z.x, ZOKNI_TALAL, z.k + 0.7); continue; }
      const mag = Math.abs(Math.atan2(z.x, -z.y));
      if (z.f && !(mag > 1.6 && z.y > 0 && z.x * s.w > 0)) continue;
      const l = leeres(z.x, z.y, z.f ? z.vx * 0.6 : z.vx, z.f ? 0 : z.vy, R - ZOKNI_R);
      ad(l.x, ZOKNI_TALAL, l.t);
    }
    if (s.magnes && s.magnes.k > -0.3 && !this.vak('m')) ad(s.magnes.x, MAGNES_R, s.magnes.k);
    // Aki fölöttem lóg vagy zuhan: a célkeresztje látszik a padlón.
    for (const t of tarsak) {
      if (t.i === p.i || t.y < p.y + 2.5) continue;
      if (t.fold && !t.fog && s.mod !== 'csend') continue;
      if (this.ido < this.figyel) continue;
      const l = leeres(t.x, t.y, s.mod === 'csend' ? 0 : t.vx, s.mod === 'csend' ? 0 : t.vy);
      if (t.y - l.y < HALALOS) continue;
      ad(l.x + (t.fog ? 0 : t.vx * 0.05), 1.3, t.fog ? 1.2 : l.t);
    }
    return v;
  }

  private valaszt(s: MosasState, p: Test, tarsak: readonly Test[]): number {
    // Néha elkalandozik a figyelme a feje fölül.
    if (this.ido > this.figyel && this.arena.rng.chance(this.u.daze * 0.12 * hiba(this.arena, this.slot))) this.figyel = this.ido + this.arena.rng.range(0.4, 1);
    let legjobb = p.th, legkisebb = Infinity;
    const viz = !!s.viz && !this.vak('v') && s.viz.k > -VIZ.tart;
    for (let n = -7; n <= 7; n++) {
      const th = n * 0.15, x = Math.sin(th) * PALYA;
      let ar = this.veszely(s, p, tarsak, x) * 10 + Math.abs(kul(th, p.th)) * 1.3 + 0.25 * Math.abs(th);
      // Átfutni alatta is rossz, és ne gondolja meg magát minden lépésnél.
      ar += (this.veszely(s, p, tarsak, x * 0.33 + p.x * 0.67) + this.veszely(s, p, tarsak, x * 0.67 + p.x * 0.33)) * 1.6;
      if (Math.abs(th - this.cel) < 0.2) ar -= 1.2;
      if (viz && R - Math.cos(th) * R < VIZ.magas - 0.15) ar += 14;
      for (const r of s.ragacs) if (Math.abs(kul(th, r.a)) * PALYA < 1.5) ar += 1.6;
      for (const t of tarsak) if (t.i !== p.i && t.fold && !t.fog) ar += Math.max(0, 1.5 - Math.abs(t.x - x)) * 0.8;
      if (ar < legkisebb) { legkisebb = ar; legjobb = th; }
    }
    return legjobb;
  }

  /** Tapad a falon: a dob viszi. Akkor engedi el, ha alatta van valaki, vagy fogy a cipő. */
  private kapaszkodik(s: MosasState, p: Test, tarsak: readonly Test[], dt: number): void {
    const { arena, slot } = this, { rng } = arena, ir = Math.sign(s.w || 1), fent = Math.abs(p.th) > 1.9, ovatos = 0.07 + 0.05 * (this.u.daze ? 1 : 0);
    let enged = p.tap * TAPAD < ovatos * TAPAD;
    const viz = !!s.viz && s.viz.k > -VIZ.tart && s.viz.k < 1, vizhez = viz && Math.abs(p.th) < 1.9;
    // Kapaszkodás közben is elérheti a mágnes vagy egy zokni.
    const mag = s.magnes, bajban = mag && !this.vak('m') && mag.k > 0.45 && Math.abs(mag.x - p.x) < MAGNES_R + 0.3 && Math.abs(p.x) < 4;
    if (bajban) enged = true;
    if (fent && !enged) {
      const l = leeres(p.x, p.y, p.vx, p.vy), lx = l.x, lt = l.t;
      if (this.terv === 'tasak' && s.tasak) enged = p.th * ir < 0; // Túlvitte.
      else if (p.y - l.y > HALALOS + 0.6) for (const t of tarsak) {
        if (t.i === p.i || !t.fold || t.ved > lt || (t.fog && Math.abs(t.th) > 1.3)) continue;
        if (Math.abs(t.x + t.vx * lt * 0.35 + this.elter - lx) < 0.85 && rng.chance(dt * 7 / lassu(arena, slot))) enged = true;
      }
      if (p.th * ir < 0 && Math.abs(p.th) < 2.3) enged = true; // A túloldalon már csak lefelé vinné.
    }
    if (!this.terv && !viz && !fent && Math.abs(p.th) < 1.7 && this.kedv > 0) enged = true;
    if (vizhez && !bajban && p.tap > 0.06) enged = Math.abs(p.th) < 0.8;
    arena.hold(slot, !enged);
    if (enged) { this.terv = ''; this.kedv = Math.max(this.kedv, rng.range(2, 5)); if (fent && this.bantas && rng.chance(0.3)) this.ugrott = 0; }
  }

  /** Zuhan: rákormányozza magát valakire, különben a veszélytől el. */
  private zuhan(s: MosasState, p: Test, tarsak: readonly Test[]): void {
    const { arena, slot } = this, l = leeres(p.x, p.y, p.vx, p.vy), lx = l.x, magas = p.y - l.y;
    // Ugrásból visszatapad a falra, ha mászni akart vagy alatta lúg van.
    arena.hold(slot, (!!this.terv || (!!s.viz && s.viz.k < 0.3 && Math.abs(p.x) > 3)) && Math.abs(p.x) > 3 && s.mod === 'megy' && p.tap > 0.25);
    let ide = lx, tav = 2.6;
    if (magas > HALALOS || p.vy < -9) for (const t of tarsak) {
      if (t.i === p.i || t.y > p.y - 2 || t.ved > 0.7) continue;
      const d = Math.abs(t.x + t.vx * 0.2 - lx);
      if (d < tav) { tav = d; ide = t.x + t.vx * 0.2 + this.elter * 0.5; }
    }
    if (ide === lx && this.veszely(s, p, tarsak, lx) > 0.3) ide = lx + (lx > 0 ? -2 : 2);
    if (ide === lx && s.viz && s.viz.k < 0.5) ide = Math.sign(lx || 1) * 5;
    arena.steer(slot, Math.max(-1, Math.min(1, (ide - lx) * 1.6)), 0);
  }

  /** Centrifugában a tetejére igyekszik, hogy a leálláskor ő essen a többiekre. */
  private porog(s: MosasState, p: Test): void {
    const { arena, slot } = this;
    if (s.mod === 'fel') this.hely = arena.rng.chance(0.7) ? Math.PI + arena.rng.range(-0.55, 0.55) : arena.rng.range(-0.5, 0.5);
    const d = kul(this.hely, p.th), ir = Math.sign(s.w || 1);
    arena.hold(slot, d * ir > 0.9 && p.fold);
    this.fut(p, Math.abs(d) < 0.08 ? -ir * 0.6 : Math.sign(d) * Math.min(1, 0.55 + Math.abs(d)));
  }
}
