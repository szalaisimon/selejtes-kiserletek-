import type { Action } from '../../shared/protocol.ts';
import { award, beaten, lineup, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ARANY, DOL, ESES, FENT, HOSSZ, KOZ, PONTOS, ROVAS, type CsontdaruState, type Torony } from './state.ts';

export const UNNEP = 2.6;
/** A daru kilengése, és egy teljes lengés ideje: a torony tetejével együtt gyorsul, de a csúcsnál megáll. */
export const KILENG = 1.85;
export const lenges = (magas: number): number => Math.max(1.5, 3 - 0.07 * magas);
/** Ennyi ideig nem jön új csont, ha mellément, ha ledőlt a torony teteje, illetve ha az egész összedőlt. */
export const BUNTI = { melle: 0.7, dol: 1.3, romba: 2.2 };
/** A pontos ejtés ennyiszeresére húzza egyenesebbre az egész tornyot. */
export const EGYENES = 0.72;
interface Sajat extends Torony { hozott: number; fazis: number; var: number; bot: number }

/** Mindenki a saját tornyát építi: a lengő daruról egyetlen gombbal ejti a csontokat. A legmagasabb nyer. */
export class Csontdaru implements Rules<CsontdaruState> {
  private readonly tornyok: Sajat[];
  private t = 0;
  private fizetve = false;
  /** Milyen darabok jönnek egymás után. Mindenkinek ugyanaz a sor, és minden hatban van egy arany. */
  private readonly sor: number[];

  constructor(private readonly arena: Arena) {
    const hely = lineup(arena, KOZ), { rng } = arena;
    this.sor = Array.from({ length: 6 }, () => rng.shuffle([rng.int(0, 3), rng.int(1, 3), rng.int(0, 3), 0, rng.int(0, 3), ARANY])).flat();
    // Mindenkinek máshol tart a daruja, így nem lehet a szomszédot utánozni.
    this.tornyok = arena.actors.map((_, i) => ({ x: hely[i], csont: [0], fajta: [0], jon: this.sor[0], hozott: 0, daru: 0, esik: null, billeg: 0, sor: 0, leghosszabb: 0, melle: 0, ledolt: 0, rovas: 0, romba: 0, fazis: arena.rng.range(0, Math.PI * 2), var: 0.4, bot: 0 }));
    this.tornyok.forEach((_, i) => this.ujTerv(i));
  }

  get done(): boolean { return this.t >= HOSSZ + UNNEP; }
  get tension(): number { return this.t > HOSSZ ? 0.1 : 0.2 + 0.7 * this.t / HOSSZ; }
  spawn(slot: number): { x: number; z: number; angle: number } { return { x: (this.tornyok?.[slot].x ?? 0) - 1.7, z: 1.9, angle: 0.35 }; }

  /** Hol van most a torony teteje az aljához képest. */
  private teto(w: Sajat): number { return w.csont[w.csont.length - 1] + w.billeg; }
  private billeg(w: Sajat, t: number): number {
    const n = w.csont.length, fent = Math.abs(w.csont[n - 1]);
    return Math.sin(t * 2.3 + w.x) * Math.min(1, n / 9) * (0.04 + 0.3 * fent);
  }

  press(slot: number, action: Action): void {
    const w = this.tornyok[slot];
    if (action !== 'tap' || w.esik || w.var > 0 || this.t >= HOSSZ) return;
    w.esik = { x: w.daru, k: 0 };
    this.arena.emit({ type: 'throw', slot, cue: 'hopp' });
  }
  /** Mennyit téved a következő ejtésnél: ennyivel tér el attól, ahová ejteni akar. */
  private ujTerv(i: number): void { this.tornyok[i].bot = (this.arena.rng.next() + this.arena.rng.next() - 1) * 0.75 * szint(this.arena, i, 1.5, 1, 0.55); }
  bot(slot: number, dt: number): void {
    const w = this.tornyok[slot], { rng } = this.arena;
    if (w.esik || w.var > 0) return;
    // Oda céloz, ahol a torony teteje lesz, mire a csont leér. A dőlő tornyot a jobb gép visszafelé építi.
    const hova = w.csont[w.csont.length - 1] * szint(this.arena, slot, 1, 0.85, 0.75) + this.billeg(w, this.t + ESES) + w.bot;
    if (Math.abs(w.daru - hova) < 0.14 && rng.chance(dt * szint(this.arena, slot, 7, 8, 10))) { this.press(slot, 'tap'); this.ujTerv(slot); }
  }

  step(dt: number): void {
    if (this.done) return;
    this.t += dt;
    // Ha menet közben beszáll valaki, a többiek helyet csinálnak neki.
    const { arena } = this, megy = this.t < HOSSZ, hely = lineup(arena, KOZ);
    this.tornyok.forEach((w, i) => {
      if (!arena.playing(i)) return;
      w.x += (hely[i] - w.x) * Math.min(1, dt * 6);
      const p = this.spawn(i), a = arena.actors[i];
      a.x = p.x; a.z = p.z; a.y = a.vx = a.vz = 0; a.angle = p.angle; a.grounded = true;
      w.var = Math.max(0, w.var - dt);
      // Részeg daru: a lengés üteme maga is hullámzik, tornyonként máshogy.
      if (megy) w.fazis += dt * Math.PI * 2 / lenges(w.csont.length) * (arena.mutans ? 1.15 + 0.6 * Math.sin(this.t * 1.9 + i * 2.1) : 1);
      w.daru = KILENG * Math.sin(w.fazis);
      w.billeg = this.billeg(w, this.t);
      // Ami a lejáratkor már esik, az még leér.
      if (w.esik && (w.esik.k += dt / ESES) >= 1) this.leer(i, w);
    });
    if (!megy && !this.fizetve && this.t > HOSSZ + 0.7) {
      this.fizetve = true;
      const ures = (n: (w: Sajat) => number) => this.tornyok.map((w, i) => (arena.playing(i) ? n(w) : null));
      const magas = beaten(ures((w) => w.csont.length)), sor = ures((w) => w.leghosszabb), top = Math.max(...sor.map((s) => s ?? 0));
      award(arena, magas.map((p, i) => p + (top > 1 && sor[i] === top ? 1 : 0)));
    }
  }

  private leer(i: number, w: Sajat): void {
    const x = w.esik!.x, d = x - this.teto(w), { arena } = this;
    w.esik = null;
    const mi = w.jon;
    w.jon = this.sor[++w.hozott % this.sor.length];
    if (Math.abs(d) > FENT) {
      w.melle++; w.sor = 0; w.var = BUNTI.melle;
      if (++w.rovas < ROVAS) { arena.emit({ type: 'drop', slot: i, cue: 'puff' }); return; }
      // Aki célzás nélkül nyomkod, az mindent elveszít: csak az alap marad.
      w.csont = [0]; w.fajta = [0]; w.rovas = 0; w.romba++; w.var = BUNTI.romba;
      arena.emit({ type: 'boom', slot: i, cue: 'pukk' });
      return;
    }
    if (Math.abs(d) <= PONTOS) {
      // Pontos: rápattan az előzőre, és az egész torony kiegyenesedik egy kicsit.
      // Az arany ilyenkor kettőt ér: rögtön nő rajta még egy.
      for (let n = mi === ARANY ? 2 : 1; n > 0; n--) { w.csont.push(w.csont[w.csont.length - 1]); w.fajta.push(mi); }
      w.csont = w.csont.map((c) => Math.round(c * EGYENES * 1000) / 1000);
      w.sor++; w.leghosszabb = Math.max(w.leghosszabb, w.sor); w.var = 0.3; w.rovas = 0;
      arena.emit({ type: 'deliver', slot: i, cue: w.sor > 2 || mi === ARANY ? 'ding' : 'pont' });
      return;
    }
    w.csont.push(Math.round((w.csont[w.csont.length - 1] + d) * 1000) / 1000); w.fajta.push(mi);
    w.sor = 0; w.var = 0.4;
    if (Math.abs(w.csont[w.csont.length - 1]) <= DOL) { w.rovas = Math.max(0, w.rovas - 1); arena.emit({ type: 'land', slot: i, cue: 'puff' }); return; }
    // Túl ferde: a felső három lecsúszik, de az alap mindig megmarad.
    w.csont = w.csont.slice(0, Math.max(1, w.csont.length - 3)).map((c) => Math.round(c * 0.85 * 1000) / 1000); w.fajta.length = w.csont.length;
    w.ledolt++; w.var = BUNTI.dol;
    arena.emit({ type: 'boom', slot: i, cue: 'pukk' });
  }

  state(): CsontdaruState {
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return {
      kind: 'csontdaru', t: r(this.t), vege: this.t >= HOSSZ,
      tornyok: this.tornyok.map((w, i) => (this.arena.playing(i) ? { x: w.x, csont: w.csont, fajta: w.fajta, jon: w.jon, daru: r(w.daru), esik: w.esik && { x: r(w.esik.x), k: r(w.esik.k) }, billeg: r(w.billeg), sor: w.sor, leghosszabb: w.leghosszabb, melle: w.melle, ledolt: w.ledolt, rovas: w.rovas, romba: w.romba } : null)),
    };
  }
}
