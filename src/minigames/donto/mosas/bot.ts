import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { FENT, FUT, HALALOS, JELZES, kul, leeres, PALYA, R, TALAL, ZOKNI_R, ZOKNI_TALAL, type MosasState } from './state.ts';

/** Amit egy játékosról a képen is látni. A hely a dereka, a dob közepétől. */
export interface Test {
  i: number; x: number; y: number; vx: number; vy: number;
  /** A szöge és a szögsebessége, amíg a falon van. */ th: number; om: number; fold: boolean;
  fog: number; tap: number; ved: number; kabul: number;
}
/** Valami, ami `t` mp múlva az `x` hely `r` sugarú környezetére esik. */
interface Veszely { x: number; r: number; t: number; suly: number }

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új veszélyt csak a reakcióideje után vesz észre. */
export class MosasBot {
  private latta = new Map<string, number>();
  private ido = 0;
  private dont = 0;
  /** Hová fut a falon (szög). */
  private cel = 0;
  /** Éppen fölviteti magát, hogy ráessen valakire. */
  private megy = false;
  private kedv: number;
  /** Ennyivel mér mellé a következő zuhanásnál. */
  private elter = 0;
  /** Eddig nem néz a feje fölé. */
  private figyel = 0;
  /** Hol akar lenni a leálláskor. */
  private hely = Math.PI;
  private lattam = -1;
  private okos = true;
  private lista: Veszely[] = [];
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantas: boolean) { this.kedv = arena.rng.range(1, 6); }

  step(s: MosasState, p: Test, tarsak: readonly Test[], dt: number, _ugrik: () => void): void {
    const { arena, slot, u } = this, { rng } = arena;
    this.ido += dt; this.kedv -= dt; this.dont -= dt;
    if (s.zokni) this.eszrevesz('z' + s.zokni.id);
    for (const t of tarsak) { const k = 'f' + t.i; if (t.i !== p.i && !t.fold && t.vy < 0) this.eszrevesz(k); else this.latta.delete(k); }
    if (this.latta.size > 60) this.latta.clear();
    if (p.kabul > 0) { arena.hold(slot, false); this.megy = false; return; }
    if (s.mod === 'porog') { this.porog(s, p); return; }
    this.veszelyek(s, p, tarsak);
    if (!p.fold) { this.zuhan(p, tarsak); return; }
    if (p.fog) { this.kapaszkodik(s, p, tarsak, dt); return; }

    // -------- a dob alján
    const ir = Math.sign(s.w || 1);
    if (this.dont <= 0) {
      this.dont = 0.09 + rng.range(0, 0.06);
      if (this.ido > this.figyel && rng.chance(u.daze * 0.14 * hiba(arena, slot))) this.figyel = this.ido + rng.range(0.5, 1.2);
      this.cel = this.valaszt(p, tarsak);
    }
    if (!this.megy && this.kedv <= 0 && p.tap > 0.9 && s.mod === 'megy') { this.megy = true; this.kedv = rng.range(2.5, 6.5) * lassu(arena, slot) * (u.daze ? 1 : 0.4); }
    if (this.megy && this.ara(p, ir * 1.2) > 0.4) this.megy = false;
    // Óriásira nőtt zokni elől lent nincs hova futni: aki okos, időben az emelkedő oldalfalra megy.
    const z = s.zokni, nagy = !!z && !z.f && z.m > 2.2 && !this.vak('z' + z.id);
    if (nagy && z.id !== this.lattam) { this.lattam = z.id; this.okos = rng.chance(u.daze ? 0.5 : 1); }
    const falra = nagy && this.okos;
    const cel = this.megy || falra ? ir * 1.25 : this.cel;
    // Az oldalfal menedék: a zokni oda nem ér ki.
    const tart = (this.megy || falra || this.ara(p, p.th) > 0.5) && p.th * ir > (falra && z.k > 0.6 ? 1.05 : 0.8);
    if (tart && this.megy) this.elter = (rng.next() + rng.next() - 1) * 3.2 * u.slip * hiba(arena, slot);
    arena.hold(slot, tart);
    const d = kul(cel, p.th);
    this.fut(p, Math.abs(d) < 0.05 ? 0 : Math.sign(d) * Math.min(1, Math.abs(d) / 0.12 + 0.35));
  }

  private eszrevesz(kulcs: string): void {
    if (this.latta.has(kulcs)) return;
    const { arena, slot, u } = this, { rng } = arena, kesik = rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.5, 1.3) : 0;
    this.latta.set(kulcs, this.ido + u.react * lassu(arena, slot) * rng.range(0.7, 1.4) + kesik);
  }
  private vak(kulcs: string): boolean { return this.ido < (this.latta.get(kulcs) ?? Infinity); }

  /** A falon futás: a kar arra húz, amerre a képen a fal vezet. */
  private fut(p: Test, k: number): void { this.arena.steer(this.slot, Math.cos(p.th) * k, -Math.sin(p.th) * k); }

  private veszelyek(s: MosasState, p: Test, tarsak: readonly Test[]): void {
    this.lista = [];
    const z = s.zokni;
    if (z && !z.f && !this.vak('z' + z.id)) {
      const l = leeres(z.x, z.y, 0, z.vy, R - ZOKNI_R * z.m);
      this.lista.push({ x: z.x, r: ZOKNI_TALAL * z.m + 0.15, t: z.k + l.t, suly: z.k > JELZES.zar ? 0.35 : 1 });
    }
    if (this.ido < this.figyel) return;
    // Aki fölöttem lóg vagy zuhan.
    for (const t of tarsak) {
      if (t.i === p.i || t.y < p.y + 2.5 || (t.fold && !t.fog && s.mod !== 'csend') || (!t.fold && this.vak('f' + t.i))) continue;
      const all = s.mod === 'csend', l = leeres(t.x, t.y, all ? 0 : t.vx, all ? 0 : t.vy);
      if (t.y - l.y > HALALOS) this.lista.push({ x: l.x, r: TALAL + 0.35, t: l.t + (t.fold ? 0.2 : 0), suly: t.fog ? 0.55 : 1 });
    }
  }

  /** Mennyire valószínű, hogy eltalálja valami, ha most `cel` felé indul. Azt nézi, hol tart majd, amikor odaér a veszély. */
  private ara(p: Test, cel: number): number {
    let ar = 0;
    const d = kul(cel, p.th), v = FUT * 0.85 / PALYA;
    for (const e of this.lista) {
      const ut = Math.max(0, e.t - 0.12) * v, x = Math.sin(p.th + Math.max(-ut, Math.min(ut, d))) * PALYA;
      ar += e.suly * Math.min(1, Math.max(0, (e.r + 0.5 - Math.abs(x - e.x)) / 0.5));
    }
    return ar;
  }

  private valaszt(p: Test, tarsak: readonly Test[]): number {
    let legjobb = p.th, legkisebb = Infinity;
    for (let n = -8; n <= 8; n++) {
      const th = n * 0.14;
      let ar = this.ara(p, th) * 10 + Math.abs(kul(th, p.th)) * 0.9 + 0.3 * Math.abs(th) - (Math.abs(th - this.cel) < 0.2 ? 0.8 : 0);
      for (const t of tarsak) if (t.i !== p.i && t.fold && !t.fog) ar += Math.max(0, 1.7 - Math.abs(kul(t.th, th)) * PALYA) * 0.5;
      if (ar < legkisebb) { legkisebb = ar; legjobb = th; }
    }
    return legjobb;
  }

  /** Tapad a falon: a dob viszi. Akkor engedi el, ha alatta van valaki, vagy fogy a cipő. */
  private kapaszkodik(s: MosasState, p: Test, tarsak: readonly Test[], dt: number): void {
    const { arena, slot, u } = this, { rng } = arena, ir = Math.sign(s.w || 1), fent = Math.abs(p.th) > FENT;
    const z = s.zokni, lenne = z && !z.f && z.k < 1.4 && !this.vak('z' + z.id);
    let enged = p.tap < 0.06;
    if (fent) {
      const l = leeres(p.x, p.y, p.vx, p.vy), lx = l.x, lt = l.t;
      if (this.bantas && p.y - l.y > HALALOS + 0.5 && !(lenne && Math.abs(lx - z.x) < ZOKNI_TALAL * z.m + 0.3)) for (const t of tarsak) {
        if (t.i === p.i || !t.fold || t.fog || t.ved > lt - 0.1) continue;
        // Aki szédül vagy a dob szélén áll, nem tud elugrani: rá érdemes célozni.
        const konnyu = t.kabul > 0.3 || u.daze === 0, hol = t.x + (t.kabul > lt * 0.5 ? 0 : t.vx * lt * 0.3);
        if (Math.abs(hol + this.elter - lx) < 0.7 && rng.chance(dt * (konnyu ? 14 : 6) / lassu(arena, slot))) enged = true;
      }
      if (p.th * ir < 0 && Math.abs(p.th) < 2.2) enged = true; // A túloldalon már csak lefelé vinné.
    } else if (!this.megy && this.ara(p, p.th) < 0.2 && !s.zokni) enged = true;
    arena.hold(slot, !enged);
    if (enged) { this.megy = false; this.kedv = Math.max(this.kedv, rng.range(1.5, 4) * (u.daze ? 1 : 0.5)); }
  }

  /** Zuhan: rákormányozza magát valakire, különben a veszélytől el. */
  private zuhan(p: Test, tarsak: readonly Test[]): void {
    const { arena, slot } = this, l = leeres(p.x, p.y, p.vx, p.vy), lx = l.x, magas = p.y - l.y;
    arena.hold(slot, false);
    let ide = lx, tav = 2.6;
    if (this.bantas && (magas > HALALOS || p.vy < -8)) for (const t of tarsak) {
      if (t.i === p.i || t.y > p.y - 2 || t.ved > l.t) continue;
      const hol = t.x + (t.kabul > 0 ? 0 : t.vx * l.t * 0.35), d = Math.abs(hol - lx);
      if (d < tav) { tav = d; ide = hol + this.elter * 0.6; }
    }
    // Zokni alá nem kormányozza magát: az közelebbi oldalon kitér.
    for (const e of this.lista) if (e.r > 1.5 && Math.abs(ide - e.x) < e.r + 0.2) ide = e.x + (lx >= e.x ? 1 : -1) * (e.r + 0.7);
    arena.steer(slot, Math.max(-1, Math.min(1, (ide - lx) * 1.8)), 0);
  }

  /** Pörgéskor a tetejére igyekszik, hogy a leálláskor ő essen a többiekre. */
  private porog(s: MosasState, p: Test): void {
    const { arena, slot } = this;
    if (s.k > 4) this.hely = arena.rng.chance(this.u.daze ? 0.65 : 0.9) ? Math.PI + arena.rng.range(-0.6, 0.6) : arena.rng.range(-0.5, 0.5);
    const d = kul(this.hely, p.th), ir = Math.sign(s.w || 1);
    arena.hold(slot, d * ir > 0.9 && p.fold);
    this.fut(p, Math.abs(d) < 0.08 ? -ir * 0.6 : Math.sign(d) * Math.min(1, 0.55 + Math.abs(d)));
  }
}
