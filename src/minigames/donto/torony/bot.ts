import type { Actor } from '../../../game/actor.ts';
import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { BARD, bardHegy, CSO, elerheto, FEL, hullamzas, LABERT, LOG, NYUL, RUGO_R, tavol, ULLO_R, type Bard, type Kep, type Polc } from './state.ts';

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új csapdát csak a reakcióideje után vesz észre. */
export class ToronyBot {
  private latta = new Map<number, number>();
  private ido = 0;
  private dont = 0;
  /** Ide tart: egy polc, azon belül egy hely. */
  private cel = -1;
  private hely = 0;
  /** Ennyi idő múlva nyom legközelebb (rázás, felhúzódzkodás, kapás). */
  private var = 0;
  private bosszant = false;
  /** Mennyire szeret magasan lenni, és mennyire kötekszik. */
  private readonly merev: number;
  private readonly izga: number;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantos: boolean) {
    this.merev = arena.rng.range(3.4, 6.4);
    this.izga = arena.rng.range(0.6, 1.4);
  }

  step(s: Kep, lives: readonly number[], dt: number, nyom: (action: 'jump' | 'grab') => void): void {
    const { arena, slot, u } = this, { rng } = arena, a = arena.actors[slot], [mod] = s.fog[slot], laza = lassu(arena, slot);
    this.ido += dt;
    this.var -= dt;
    for (const c of [...s.bardok, ...s.rugok, ...s.ullok, ...(s.cso ? [s.cso] : [])]) if (!this.latta.has(c.id)) this.latta.set(c.id, this.ido + this.figyel());
    if (s.hullam && s.hullam.k > 0) { if (!this.latta.has(-1)) this.latta.set(-1, this.ido + this.figyel()); } else if (!s.hullam) this.latta.delete(-1);
    if (this.latta.size > 60) this.latta.clear();
    const fogja = s.fog.some(([m, k], j) => m === 2 && k === slot && lives[j] > 0);
    if (fogja) {
      // Rángatják a lábát: egy pillanatig meghökken, aztán ráz, ahogy bír.
      if (!this.bosszant) { this.bosszant = true; this.var = u.react * rng.range(0.7, 1.5) * laza; }
      if (this.var <= 0) { this.var = rng.range(0.13, 0.24) * laza; nyom('jump'); }
      return;
    }
    this.bosszant = false;
    if (mod === 2) return;
    if (mod === 1) {
      const p = s.polcok.find((q) => q.id === s.fog[slot][1]);
      if (this.var > 0 || !p || p.f === 4) return;
      this.var = 0.06;
      // Fent épp seper a bárd: inkább kivárja, hacsak nem ér a lábához a sav.
      const sietos = a.y < this.szint(s) + 0.5;
      if (!sietos && (this.bardVeszely(s, a.x, p.y, a, 0.75) || s.rugok.some((r) => this.latja(r.id) && r.k > 0 && r.k < 0.5 && Math.abs(r.y - p.y) < 0.2 && Math.abs(r.x - a.x) < RUGO_R + 0.4))) return;
      // Ha odafönt nincs hely, inkább lógva marad.
      const foglalt = p.f > 1 && arena.actors.some((b, j) => j !== slot && lives[j] > 0 && b.grounded && Math.abs(b.y - p.y) < 0.2 && tavol(p, b.x) < 0.3);
      if (!sietos && foglalt && a.y > this.jovo(s) + 0.1 && !rng.chance(0.06)) return;
      nyom('jump');
      this.var = 0.3;
      return;
    }
    if (a.stun > 0) return;
    if ((this.dont -= dt) <= 0) { this.dont = 0.1 + rng.range(0, 0.08); this.valaszt(s, a, lives); }
    const cel = s.polcok.find((p) => p.id === this.cel), itt = this.alatta(s, a);
    if (a.grounded && itt) this.foldon(s, a, itt, cel, dt, nyom); else this.levegoben(s, a, cel, nyom);
  }

  private figyel(): number {
    const { arena, slot, u } = this, { rng } = arena;
    return u.react * lassu(arena, slot) * rng.range(0.7, 1.4) + (rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.6, 1.5) : 0);
  }
  private latja(id: number): boolean { return this.ido >= (this.latta.get(id) ?? Infinity); }
  private szint(s: Kep): number { return s.sav + hullamzas(s.hullam); }
  /** Eddig fog érni a sav a következő másodpercben. */
  private jovo(s: Kep): number { return s.sav + (s.hullam && (s.hullam.k < 0 ? s.hullam.k > -0.8 : this.latja(-1)) ? s.hullam.m : hullamzas(s.hullam)); }
  private alatta(s: Kep, a: Actor): Polc | undefined { return s.polcok.find((p) => p.k >= 0 && p.f !== 4 && Math.abs(p.y - a.y) < 0.12 && tavol(p, a.x) <= 0.21); }

  private foldon(s: Kep, a: Actor, itt: Polc, cel: Polc | undefined, dt: number, nyom: (action: 'jump' | 'grab') => void): void {
    const { arena, slot, u } = this, { rng } = arena, viz = this.szint(s);
    // A csúcson átcsapó hullám fölé fel kell ugrani, amikor odaér.
    const h = s.hullam;
    if (h && s.sav + h.m > a.y - 0.05 && this.latja(-1) && h.k < 0.12 + rng.range(-0.5, 0.5) * u.slip && h.k > -1 && viz > a.y - 0.75) { nyom('jump'); return; }
    if (h && h.a > 1 && itt.f === 2 && this.latja(-1) && h.k < 1.6) {
      const t = arena.actors.find((b, j) => j !== slot && s.fog[j][0] > 0 && s.fog[j][0] < 3 && b.y > a.y + 0.4);
      if (t && !this.cel4(s, cel)) { const d = t.x - a.x; arena.steer(slot, Math.abs(d) > 0.3 ? Math.sign(d) : 0, 0); if (this.var <= 0) { this.var = 0.45; nyom('grab'); } return; }
    }
    if (this.bardVeszely(s, a.x, a.y, a, 0.32 + rng.range(-0.5, 0.5) * u.slip)) {
      const b = this.bard(s, a.x, a.y, a, 0.4)!, h2 = bardHegy(b);
      // Elhajol: a polc távolabbi széle felé fut, és átugorja.
      arena.steer(slot, Math.sign(a.x - h2.x) || 1, 0);
      nyom('jump');
      return;
    }
    const cx = cel ? Math.max(cel.x - cel.w / 2 + 0.25, Math.min(cel.x + cel.w / 2 - 0.25, cel.id === itt.id ? itt.x + this.hely * itt.w : a.x)) : a.x;
    if (!cel || cel.id === itt.id) {
      const x = cel ? cx : itt.x, d = x - a.x;
      arena.steer(slot, Math.abs(d) > 0.18 ? Math.max(-1, Math.min(1, d * 1.6)) : 0, 0);
      // Unalmában megrántja a fölötte állót.
      if (this.bantos && this.var <= 0 && this.lab(s, a) && rng.chance(dt * (this.lab(s, a, true) ? 12 : 3) * this.izga)) { nyom('grab'); this.var = 0.6; }
      return;
    }
    if (cel.y < itt.y - 0.5) { arena.steer(slot, Math.abs(cel.x - a.x) > cel.w / 2 ? Math.sign(cel.x - a.x) : 0, Math.abs(cel.x - a.x) > cel.w / 2 ? 0 : 1); return; }
    const d = cx - a.x, t = tavol(cel, a.x), szel = itt.w / 2 - Math.abs(a.x - itt.x);
    arena.steer(slot, Math.abs(d) > 0.1 ? Math.sign(d) : 0, 0);
    // A polc alól vagy a saját polca széléről rugaszkodik el.
    if (t < 0.6 || (szel < 0.45 && Math.sign(a.x - itt.x) === Math.sign(d))) { nyom('jump'); this.var = Math.max(0.1, rng.range(0.1, 0.2) + rng.next() * u.slip * hiba(arena, slot)); }
  }

  private cel4(s: Kep, cel: Polc | undefined): boolean { return cel?.f === 4 && !s.fog.some(([m, k]) => m === 1 && k === cel.id); }

  private levegoben(s: Kep, a: Actor, cel: Polc | undefined, nyom: (action: 'jump' | 'grab') => void): void {
    const { arena, slot } = this, { rng } = arena;
    let hova = cel;
    // Zuhan vagy kilőtték: a legközelebbi polcot nézi, ahová még odaér.
    const kozel = (p: Polc) => tavol(p, a.x) + (p.y > a.y + NYUL.fel ? 9 : Math.abs(a.y - p.y) * 0.25) + (p.y < this.szint(s) + 0.4 ? 6 : 0) + (p.f === 1 || p.k > 0 ? 0.7 : 0);
    if (!hova || hova.y > a.y + NYUL.fel + 0.6 || hova.y < a.y - 3 || a.vy < -9) for (const p of s.polcok) if (p.k >= 0 && (!hova || kozel(p) < kozel(hova))) hova = p;
    if (!hova) return;
    const szel = Math.max(0, hova.w / 2 - 0.3), d = Math.max(hova.x - szel, Math.min(hova.x + szel, a.x)) - a.x;
    arena.steer(slot, Math.abs(d) > 0.08 ? Math.max(-1, Math.min(1, d * 2)) : 0, 0);
    if (this.var > 0 || s.fog[slot][0] !== 0 || (cel && cel.y <= a.y + 0.1 && a.vy < 0 && a.y - cel.y < 0.8)) return;
    const eleri = s.polcok.some((p) => p.k >= 0 && p.y - a.y > NYUL.le + 0.1 && p.y - a.y < NYUL.fel - 0.05 && tavol(p, a.x) < NYUL.x - 0.1), lab = this.lab(s, a);
    if (lab && !this.bantos) { if (!eleri || a.y > this.szint(s) + 1.2) return; }
    if (eleri || (lab && rng.chance((s.szakasz === 3 ? 0.8 : 0.4) * this.izga))) { nyom('grab'); this.var = 0.45; }
  }
  /** Van-e elérhető láb fölötte. */
  private lab(s: Kep, a: Actor, lancban = false): boolean {
    return this.arena.actors.some((b, j) => j !== this.slot && s.fog[j][0] < 3 && this.arena.playing(j) && (!lancban || s.fog[j][0] === 2) && !this.arena.actors[j].guard && b.y - a.y > (b.grounded ? 1.1 : LABERT.le) && b.y - a.y < LABERT.fel && Math.abs(b.x - a.x) < LABERT.x && (b.grounded || s.fog[j][0] > 0));
  }

  /** Amelyik bárd `mp`-n belül ott seper, ahol ő áll. */
  private bard(s: Kep, x: number, y: number, a: Actor, mp: number): Bard | undefined {
    return s.bardok.find((b) => {
      if (!this.latja(b.id)) return false;
      for (let t = 0; t <= mp; t += 0.05) { if (b.k - t > 0) continue; const h = bardHegy({ ...b, k: b.k - t }); if (Math.hypot(h.x - x, h.y - Math.max(y + 0.2, Math.min(y + a.height * 0.9, h.y))) < BARD.r + a.radius * 0.6 + 0.15) return true; }
      return false;
    });
  }
  private bardVeszely(s: Kep, x: number, y: number, a: Actor, mp: number): boolean { return !!this.bard(s, x, y, a, mp); }

  private valaszt(s: Kep, a: Actor, lives: readonly number[]): void {
    const { arena, slot } = this, { rng } = arena, itt = this.alatta(s, a);
    if (!itt) return;
    let legjobb = Infinity;
    const nez = (p: Polc, hely: number, ut: number) => { const ar = this.ara(s, p, p.x + hely * p.w, a, lives) + ut; if (ar < legjobb) { legjobb = ar; this.cel = p.id; this.hely = hely; } };
    for (const h of [-0.36, -0.18, 0, 0.18, 0.36]) nez(itt, h, Math.abs(itt.x + h * itt.w - a.x) * 0.22 - 0.4);
    for (const p of s.polcok) {
      if (p === itt || p.k < 0 || (p.k > 0 && p.k < 0.8)) continue;
      const fel = p.y - itt.y, kozott = Math.abs(p.x - itt.x) - (p.w + itt.w) / 2;
      const jo = p.f === 4 ? itt.f === 2 && p.y - itt.y < 5 : fel > 0.3 ? elerheto(itt, p) : fel > -1.5 ? kozott < 2.6 : fel > -3.4 && kozott < 1 && !!s.tasak;
      if (jo) nez(p, Math.max(-0.35, Math.min(0.35, (a.x - p.x) / p.w)), 0.5 + 0.3 * tavol(p, a.x) + rng.range(0, 0.5));
    }
  }

  /** Mennyire rossz hely ez most: a nagyobb a rosszabb. */
  private ara(s: Kep, p: Polc, x: number, a: Actor, lives: readonly number[]): number {
    const viz = this.jovo(s), folott = p.y - viz;
    let ar = folott < 0.15 ? 30 - folott * 4 : folott < this.merev ? (this.merev - folott) * 1.5 : (folott - this.merev) * 0.25;
    if (p.y > 11.4) ar += 6;
    if (p.f === 4) return this.arena.actors.some((b, j) => j !== this.slot && lives[j] > 0 && s.fog[j][0] === 1 && Math.abs(b.y + LOG - p.y) < 0.3) ? 60 : this.latja(-1) ? -20 : 60;
    if (p.f === 2) ar -= 5;
    if (p.f === 3) ar += 1.5;
    if (p.f === 1) ar += 1.2;
    if (p.k > 0) ar += 7 * (2 - p.k);
    for (const b of s.bardok) if (this.latja(b.id) && Math.abs(b.y - BARD.hossz - 0.3 - p.y) < 1.8) ar += 7 * Math.max(0, 1 - Math.max(0, Math.abs(x - b.x) - 2.3) / 1.2);
    // A rugó veszélyes, de a merész föl is vitetheti magát vele, ha már nyaldossa a sav.
    for (const r of s.rugok) if (this.latja(r.id) && r.k > -0.1 && Math.abs(r.y - p.y) < 0.2) ar += folott < 2.5 && this.bantos ? -2 * Math.max(0, 1 - Math.abs(x - r.x)) : 5 * Math.max(0, RUGO_R + 0.7 - Math.abs(x - r.x));
    for (const u of s.ullok) if (this.latja(u.id) && u.y > p.y) ar += 9 * Math.max(0, ULLO_R + a.radius * 0.5 + 0.5 - Math.abs(x - u.x));
    const c = s.cso;
    if (c && this.latja(c.id) && Math.abs(c.y - p.y) < 0.2) ar += Math.max(0, CSO.r + 0.4 - Math.abs(x - c.x)) * (c.ir > 0 && c.v > 0.5 && folott < 5 ? -5 : 7);
    this.arena.actors.forEach((b, j) => {
      if (j === this.slot || !(lives[j] > 0) || s.fog[j][0] > 3) return;
      const dx = Math.abs(b.x - x), dy = b.y - p.y;
      if (Math.abs(dy) < 1) ar += 1.4 * Math.max(0, 1.5 - dx);
      // Aki közvetlenül alatta lóg vagy áll, az a lábára pályázik; akit viszont ő érhet el, az csábító.
      if (dy < -0.8 && dy > -3) ar += 0.7 * Math.max(0, 1.3 - dx);
      if (this.bantos && dy > 1 && dy < LOG + 1.2) ar -= this.izga * (s.fog[j][0] === 2 ? 2.5 : 1) * (2 * Math.max(0, 1.4 - dx) + 0.6 * Math.max(0, 3.5 - dx));
    });
    if (s.tasak && Math.abs(s.tasak.y - p.y) < 0.2 && s.tasak.y > viz + 0.6) ar -= 7.5 * Math.max(0.35, 1 - Math.abs(x - s.tasak.x) / 3);
    return ar + Math.max(0, Math.abs(x) - FEL) * 3;
  }
}
