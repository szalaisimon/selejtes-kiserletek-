import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { AGYU, CSAP, esik, FEL, PLAFON, SZEL, tavol, TEMPO, type Kep, type Polc } from './state.ts';

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is: kinézi, hová érkezzen, és néha lecsap arra, aki alatta van. */
export class ToronyBot {
  private dont = 0;
  /** Ide akar érkezni. */
  private x = 0;
  /** Ennyivel méri félre a mostani célt. */
  private teved = 0;
  private izgul = 0;
  /** Ennyi idő múlva veszi észre, hogy le lehetne csapni valakire. */
  private lat = 0;
  /** Milyen magasan szeret lenni a sav fölött, és mennyire kötekszik. */
  private readonly merev: number;
  private readonly izga: number;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantos: boolean) {
    this.merev = arena.rng.range(3.2, 5.5);
    this.izga = arena.rng.range(0.7, 1.3);
  }

  /** `csaphat`: használhatja a ZUHANÁST. `vad`: a bemelegítés leckéi, amikor mindenki a másikra vadászik. */
  step(s: Kep, lives: readonly number[], dt: number, csap: () => void, csaphat: boolean, vad: boolean, csapott: boolean): void {
    const { arena, slot, u } = this, { rng } = arena, a = arena.actors[slot], laza = lassu(arena, slot), h = hiba(arena, slot);
    this.izgul = Math.max(0, this.izgul - dt);
    if (s.ota[slot] < 0.05 && s.baj[slot]) this.izgul = Math.max(this.izgul, u.react * laza);
    if ((this.dont -= dt) <= 0 && this.izgul <= 0) {
      this.dont = (0.12 + u.react * rng.range(0.2, 0.6)) * laza;
      if (rng.chance(u.daze * 0.25 * h)) this.dont += rng.range(0.3, 0.8);
      this.teved = (rng.next() + rng.next() - 1) * u.slip * 2.4 * h;
      this.x = this.valaszt(s, lives, vad);
    }
    const d = this.x + this.teved - a.x;
    arena.steer(slot, Math.abs(d) > 0.12 ? Math.max(-1, Math.min(1, d * 0.9)) : 0, 0);
    // Együtt pattognak ugyanazon a szűk helyen: aki előbb ér le, az lesz legközelebb fölül.
    if (csaphat && this.bantos && !csapott && s.szakasz === 3 && s.moz[slot][0] === 0 && a.vy < 1 && a.vy > -5 && arena.actors.some((b, j) => j !== slot && lives[j] > 0 && Math.abs(b.y - a.y) < 1.2 && Math.abs(b.x - a.x) < 2.2) && s.polcok.some((p) => p.k >= 0 && p.y < a.y && p.y > s.sav && tavol(p, a.x) < 0.1) && rng.chance(dt * 2.2 * this.izga / h)) { csap(); return; }
    // Lecsapás: van valaki alatta, tiszta az út, és nem túl közel a sav.
    if (!csaphat || !this.bantos || csapott || s.moz[slot][0] !== 0 || s.moz[slot][1] < 0.25) { this.lat = u.react * laza * rng.range(0.3, 0.8); return; }
    const c = arena.actors.some((b, j) => j !== slot && lives[j] > 0 && s.moz[j][0] < 4 && a.y - b.y > 1.6 && a.y - b.y < 6 && Math.abs(a.x - b.x) < CSAP.cel * 0.85 && !s.polcok.some((p) => p.k >= 0 && p.y > b.y + 0.4 && p.y < a.y && tavol(p, b.x) < SZEL));
    if (!c) return;
    this.lat -= dt;
    if (this.lat <= 0 && rng.chance(dt * (vad ? 6 : 2.6) * this.izga)) csap();
  }

  /** Végignézi, hová érkezhet, és a legjobb hely közepe felé kormányoz. */
  private valaszt(s: Kep, lives: readonly number[], vad: boolean): number {
    const { arena, slot } = this, { rng } = arena, a = arena.actors[slot], vy = s.moz[slot][0] === 1 ? 13 : a.vy;
    let legjobb = Infinity, x = a.x;
    for (const p of s.polcok) {
      if (p.k !== 0 || p.y > PLAFON - 0.3) continue;
      const t = esik(a.y - p.y, vy);
      if (t === null) continue;
      const szel = Math.max(0, p.w / 2 - 0.35), hely = [-0.7, 0, 0.7].map((n) => p.x + n * szel);
      hely.push(Math.max(p.x - szel, Math.min(p.x + szel, a.x)));
      if (s.tasak && Math.abs(s.tasak.y - p.y) < 0.2) hely.push(s.tasak.x);
      for (const r of s.rugok) if (Math.abs(r.y - p.y) < 0.1 && Math.abs(r.x - p.x) < p.w / 2) hely.push(r.x);
      for (const h of hely) { const ar = this.ara(s, p, h, t, lives, vad) + rng.range(0, 0.4); if (ar < legjobb) { legjobb = ar; x = h; } }
    }
    return x;
  }

  /** Mennyire rossz oda érkezni `t` mp múlva: a nagyobb a rosszabb. */
  private ara(s: Kep, p: Polc, x: number, t: number, lives: readonly number[], vad: boolean): number {
    const { arena, slot } = this, a = arena.actors[slot], ut = Math.abs(x - a.x), bir = TEMPO * Math.max(0, t - 0.12) * 0.9;
    const folott = p.y - s.sav;
    let ar = folott < 0.3 ? 14 : folott < this.merev ? (this.merev - folott) * 1.3 : (folott - this.merev) * 0.2;
    // Oda nem ér: a semmibe esne.
    if (ut > bir + 0.3) ar += 12 + (ut - bir) * 2;
    ar += ut * 0.12 + Math.max(0, Math.abs(x) - FEL + 1) * 0.6;
    if (p.f === 1) ar += 0.6;
    if (p.f === 2) ar -= 3;
    if (s.tasak && Math.abs(s.tasak.y - p.y) < 0.2 && folott > 0.9) ar -= 6 * Math.max(0, 1 - Math.abs(x - s.tasak.x));
    for (const r of s.rugok) if (Math.abs(r.y - p.y) < 0.1 && Math.abs(r.x - x) < 1) ar -= folott < 3.5 ? 1.6 : 0.3;
    // Savágyú: nem arra a szintre érkezik, amelyiken épp átmenne a lövés.
    for (const g of s.lovesek) { const mikor = Math.max(0, g.k) + (Math.max(0, (g.x - x) * g.o)) / AGYU.v; if (g.y > p.y && g.y < p.y + 1.6 && mikor > t - 0.45 && mikor < t + 0.6) ar += 4; }
    for (const w of s.sulyok) if (Math.abs(w.x - x) < 1.5 && w.y > p.y) ar += 3;
    arena.actors.forEach((b, j) => {
      if (j === slot || !(lives[j] > 0) || s.moz[j][0] > 3) return;
      const dx = Math.abs(b.x + b.vx * Math.min(0.3, t) * 0.5 - x), dy = b.y - a.y;
      if (vad) ar += 0.5 * Math.min(6, dx);
      if (dx > 1.6) return;
      // Aki fölötte jár, az elől kitér; aki alatta, arra szívesen ráesik.
      if (dy > 0.6) ar += 2.2 * (1.6 - dx);
      else if (this.bantos && dy < -0.5 && b.y > p.y - 0.4) ar -= (vad ? 5 : 1.5) * this.izga * (1.6 - dx);
      else if (!this.bantos) ar += 2 * (1.6 - dx);
    });
    return ar;
  }
}
