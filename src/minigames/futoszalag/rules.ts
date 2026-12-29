import type { Controls } from '../../shared/modes.ts';
import { MAX_INPUT_DELAY, type Action, type Effect } from '../../shared/protocol.ts';
import { award, clamp01, hiba } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ATLAG, Fej, type Ugyesseg } from './bot.ts';
import { allomas, EGER, ETELEK, ETLAP, HOSSZ, pont, RETEG, SZEK_Y, SZEM, targyS, ULES, type FutoszalagState } from './state.ts';

export const MENETEK = 2;
export const TIMING = { be: 1.15, ki: 0.5, bir: 4, vege: 2.6, indul: 0.35, rossz: 1, eger: 2, csap: 0.38, /** Ennyi ideig látszik a DUPLA! a második menet előtt. */ dupla: 1.4, /** Aki kész, ilyen sűrűn ehet le valamit a szalagról. */ falat: 2.5 };
/** Ennyi sorozat van egy menetben legfeljebb: így a játékidő hat fővel is kitart. */
export const SOROZAT = 3;
/** Sorozatonként gyorsul a szalag: ennyiszeresére rövidül egy tárgy ideje. */
export const GYORSUL = [1.04, 0.92, 0.8];
/** Az utolsó menet duplán számít. */
export const SZORZO = [1, 2];
const KESZEN: Controls = { stick: false, buttons: [] };
/** Ennyiért jár egy kész szendvics, a befejezés sorrendjében. */
export const KESZ = [3, 2, 1];
/** Egy tárgy közét ennyi részig lehet eltéveszteni a fogóval. */
const FOGAS = 0.46;

/** Futószalag: mindenki a saját receptjét rakja össze abból, ami elé ér. */
export class Futoszalag implements Rules<FutoszalagState> {
  private phase: FutoszalagState['phase'] = 'be';
  private t = 0;
  private menet = 1;
  private sorozat = 0;
  private ir: 1 | -1;
  private ut = 0;
  private targy: number[] = [];
  private all: number[] = [];
  private n = 1;
  private kell: number[][];
  private reteg: number[][];
  private hiba: number[];
  private readonly var: number[];
  private readonly csap: number[];
  private kesz: number[];
  private falat: number[];
  private readonly etelek: number[];
  private etlap: number[] = [];
  private readonly fej: Fej[];
  private jo = -1;
  private rossz = -1;
  private fizetve = false;

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = ATLAG) {
    const { actors, rng } = arena;
    this.ir = rng.chance(0.5) ? 1 : -1;
    this.kell = []; this.reteg = []; this.hiba = []; this.kesz = []; this.falat = [];
    this.var = actors.map(() => 0);
    this.csap = actors.map(() => 9);
    this.fej = actors.map((_, i) => { const h = hiba(arena, i); return new Fej(rng, { slip: ugyes.slip * h, kihagy: ugyes.kihagy * h, teved: ugyes.teved * h }); });
    this.etelek = rng.shuffle([...ETELEK]);
    this.ujMenet();
  }

  get done(): boolean { return this.phase === 'vege' && this.t >= TIMING.vege; }
  get tension(): number | null {
    if (this.phase === 'bir') return this.t < 1.6 ? null : 0.2;
    if (this.phase === 'vege') return 0.1;
    return 0.3 + 0.25 * (this.menet - 1) + 0.35 * (this.sorozat - 1) / (SOROZAT - 1);
  }
  private get helyek(): number[] { return this.all.flatMap((a, i) => (a < 0 ? [] : [i])); }
  /** Ennyi mp alatt ér egy tárgy a következő helyére. Kevesebben több idejük van, hogy a kör hossza hasonló maradjon. */
  private get utem(): number { return (1.07 - 0.065 * this.n) * (this.menet > 1 ? 0.88 : 1) * GYORSUL[this.sorozat - 1] * (this.arena.mutans ? 0.84 : 1); }
  private get koz(): number { return HOSSZ / (2 * this.n); }
  private get teljes(): number { return this.koz / this.utem; }

  /** A második menet előtt: DUPLA! */
  get count(): number | null { return this.elo && this.t < this.elo ? 4 : null; }
  /** Ennyivel tart tovább a pottyanás a DUPLA! felirat miatt. */
  private get elo(): number { return this.phase === 'be' && this.sorozat === 1 && SZORZO[this.menet - 1] > 1 ? TIMING.dupla : 0; }
  controls(slot: number): Controls | null { return this.kesz[slot] > 0 ? KESZEN : null; }

  spawn(slot: number): { x: number; z: number; angle: number } {
    const p = pont(allomas(Math.max(0, this.all[slot]), this.n));
    return { x: p.x + p.nx * ULES, z: p.z + p.nz * ULES, angle: Math.atan2(-p.nx, -p.nz) };
  }

  private ujMenet(): void {
    const { rng, actors, playing } = this.arena;
    // A pakli elejéről, aztán a végéről: így minden étel sorra kerül egy meccsen.
    const etelek = this.etlap = this.menet % 2 ? this.etelek.slice(0, ETLAP) : this.etelek.slice(-ETLAP);
    // Menetenként újra leülnek: aki közben jött, most kap helyet, aki elment, annak a helye nem marad üresen.
    const order = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.n = Math.max(1, order.length);
    this.all = actors.map((_, i) => order.indexOf(i));
    this.kell = actors.map((_, i) => (this.all[i] < 0 ? [] : rng.shuffle([...etelek]).slice(0, RETEG)));
    this.reteg = actors.map(() => []);
    this.hiba = actors.map(() => 0);
    this.kesz = actors.map(() => 0);
    this.falat = actors.map(() => -1);
    this.jo = this.rossz = -1;
    this.sorozat = 0;
    this.var.fill(0);
    this.ujSorozat();
  }
  /** Minden állomás elé ugyanúgy két új tárgy kerül, és a szalag egy teljes kört megy: így mindenki pontosan ugyanannyi tárgynál első. */
  private ujSorozat(): void {
    const { rng } = this.arena, db = 2 * this.n, nyitva = this.helyek.filter((i) => !this.kesz[i]);
    this.sorozat++;
    this.ir = this.ir === 1 ? -1 : 1;
    this.ut = 0;
    // Akinek még nincs kész, annak egy hiányzója biztosan jön; a többi vegyes, és mindig van köztük csapda.
    const jon = nyitva.map((i) => rng.pick(this.kell[i]));
    if (this.n > 3) jon.push(EGER, SZEM); else jon.push(rng.chance(0.5) ? EGER : SZEM); // Keveseknél ennyi étel mellett a kettő már sok volna.
    // Egérinvázió: kettővel több egér, de mindenkinek így is jön egy hiányzója.
    if (this.arena.mutans) for (let n = 0; n < 2 && jon.length < db; n++) jon.push(EGER);
    while (jon.length < db) jon.push(nyitva.length && rng.chance(0.9) ? rng.pick(this.kell[rng.pick(nyitva)]) : rng.pick(this.etlap));
    this.targy = rng.shuffle(jon.slice(0, db));
    this.lep('be');
    this.szol('ajto');
  }
  private lep(phase: FutoszalagState['phase']): void { this.phase = phase; this.t = 0; }
  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  press(slot: number, action: Action, late: number): void {
    if (action !== 'tap' || this.all[slot] < 0 || this.phase !== 'fut' || this.kesz[slot] !== 0 || this.var[slot] > 0 || this.csap[slot] < TIMING.csap) return;
    this.csap[slot] = 0;
    // Oda csap, ahol a tárgy a gomb megnyomásakor volt.
    const k = this.elotte(slot, this.ut - this.ir * this.v * Math.min(MAX_INPUT_DELAY, this.t, Math.max(0, late)));
    if (k < 0) { this.arena.emit({ type: 'cue', slot, cue: 'puff' }); return; }
    const mi = this.targy[k], n = this.kell[slot].indexOf(mi);
    this.targy[k] = -1;
    this.falat[slot] = -1;
    this.reteg[slot].push(mi);
    if (n < 0) {
      this.hiba[slot]++;
      this.var[slot] = mi === EGER ? TIMING.eger : TIMING.rossz;
      this.arena.emit({ type: 'hit', slot, cue: mi === EGER ? 'pukk' : 'puki' });
      return;
    }
    this.kell[slot].splice(n, 1);
    this.arena.emit({ type: 'grab', slot, cue: 'pont' });
    if (this.kell[slot].length) return;
    // Aki ugyanabban a lépésben lesz kész, azonos helyen végez; ezt a lépés végén osztjuk ki.
    this.kesz[slot] = -1;
  }
  /** Melyik tárgy van most az állomása előtt? -1, ha rés vagy üres hely. */
  private elotte(slot: number, ut: number): number {
    const s = allomas(this.all[slot], this.n), db = this.targy.length;
    let best = -1, least = FOGAS * this.koz;
    for (let k = 0; k < db; k++) { const d = Math.abs(kozel(targyS(k, this.n, ut) - s)); if (this.targy[k] >= 0 && d < least) { least = d; best = k; } }
    return best;
  }

  bot(slot: number, _dt: number): void {
    if (this.phase !== 'fut' || this.all[slot] < 0) return;
    // A legközelebbi hely, amelyik még nem ment el előtte; ha közben elvitték róla a tárgyat, azt is látja.
    const s = allomas(this.all[slot], this.n), db = this.targy.length;
    for (let k = 0; k < db; k++) {
      const d = -kozel(targyS(k, this.n, this.ut) - s) * this.ir;
      if (d > this.koz * 0.55 || d < -this.koz * 0.45) continue;
      const mi = this.targy[k];
      if (this.fej[slot].step(this.menet * 1000 + this.sorozat * 100 + k, d / Math.max(0.5, this.v), this.kell[slot].includes(mi), mi < 0)) this.press(slot, 'tap', 0);
      return;
    }
  }


  private get v(): number {
    if (this.phase !== 'fut') return 0;
    const ido = HOSSZ / this.teljes + TIMING.indul;
    return this.teljes * Math.min(clamp01(this.t / TIMING.indul), clamp01((ido - this.t) / TIMING.indul + 0.04));
  }

  step(dt: number): void {
    const { arena } = this;
    this.t += dt;
    arena.actors.forEach((a, i) => {
      this.var[i] = Math.max(0, this.var[i] - dt);
      this.csap[i] = Math.min(9, this.csap[i] + dt);
      if (this.all[i] < 0) { a.y = -30; a.vx = a.vy = a.vz = 0; return; }
      const p = this.spawn(i);
      Object.assign(a, { x: p.x, z: p.z, y: SZEK_Y, angle: this.phase === 'vege' ? a.angle : p.angle, vx: 0, vy: 0, vz: 0, stun: this.var[i], grounded: true });
    });
    if (this.phase === 'be' && this.t >= TIMING.be + this.elo) this.lep('fut');
    else if (this.phase === 'fut') {
      this.kiosztKesz();
      this.ut += this.ir * this.v * dt;
      if (Math.abs(this.ut) >= HOSSZ) { this.ut = this.ir * HOSSZ; this.lep('ki'); this.szol('suhan'); }
    } else if (this.phase === 'ki' && this.t >= TIMING.ki) {
      // Csak teljes sorozat végén lehet vége a menetnek: különben nem lett volna mindenki ugyanannyiszor első.
      if (this.sorozat >= SOROZAT || this.helyek.filter((i) => !this.kesz[i]).length <= (this.n > 3 ? 1 : 0)) this.biral(); else this.ujSorozat();
    } else if (this.phase === 'bir') {
      if (!this.fizetve && this.t >= 1.5) { this.fizetve = true; award(arena, arena.actors.map((_, i) => (this.all[i] < 0 ? 0 : this.szorzo * this.pont(i)))); }
      if (this.t >= TIMING.bir) { if (this.menet < MENETEK) { this.menet++; this.ujMenet(); } else this.lep('vege'); }
    }
  }
  private kiosztKesz(): void {
    const most = this.helyek.filter((i) => this.kesz[i] < 0), elott = this.helyek.filter((i) => this.kesz[i] > 0).length;
    for (const i of most) { this.kesz[i] = elott + 1; this.arena.emit({ type: 'deliver', slot: i, cue: 'ding' }); }
  }
  /** A menet pontja: jó réteg +1, rossz -1, de sosem 0 alatt, és a gyorsaságért ráadás. */
  private pont(i: number): number { return Math.max(0, RETEG - this.kell[i].length - this.hiba[i]) + (KESZ[this.kesz[i] - 1] ?? 0); }
  private get szorzo(): number { return SZORZO[this.menet - 1]; }
  private biral(): void {
    this.kiosztKesz();
    // Azonos pontnál az az utolsó, aki többet rontott.
    const sor = this.arena.rng.shuffle(this.helyek).sort((a, b) => this.pont(b) - this.pont(a) || this.hiba[a] - this.hiba[b]);
    this.jo = sor[0] ?? -1;
    this.rossz = sor.length > 1 ? sor.at(-1)! : -1;
    this.fizetve = false;
    this.lep('bir');
    this.szol('ding');
  }

  state(): FutoszalagState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      kind: 'futoszalag', phase: this.phase, t: r(Math.max(0, this.t - this.elo)), menet: this.menet, ut: r(this.ut), v: r(this.v * this.ir), ir: this.ir, targy: this.targy, n: this.n, all: this.all,
      kell: this.kell, reteg: this.reteg, var: this.var.map(r), kesz: this.kesz, falat: this.falat, csap: this.csap.map(r), jo: this.jo, rossz: this.rossz,
    };
  }
}
/** Előjeles távolság a hurkon, a rövidebb irányban. */
const kozel = (d: number) => { const m = ((d % HOSSZ) + HOSSZ) % HOSSZ; return m > HOSSZ / 2 ? m - HOSSZ : m; };
