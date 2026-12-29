import type { Controls } from '../../shared/modes.ts';
import { ETEL_NEV, FOGAS, SZTAROK, type Etel, type Fogas, type Sztar } from '../../shared/etelek.ts';
import type { Action } from '../../shared/protocol.ts';
import { award, lineup, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { etlap } from './etlap.ts';
import { eloado, felfedes, IDO, masik, MENETEK, UTEM, type PukiState } from './state.ts';

export const VALASZ: readonly Action[] = ['v1', 'v2', 'v3', 'v4', 'v5'];
/** A próbakörben ennyi csend után magától is bemutat egyet. */
const UNALOM = 4;
/** Itt állnak a játékosok, a tányérok előtt. */
const ELOL = 4.6;

/** Memóriajáték: Konor és Kolen egyre hosszabb pukisorát kell ételekre visszafejteni. A gyorsaság sosem számít. */
export class Puki implements Rules<PukiState> {
  private phase: PukiState['phase'] = 'etlap';
  /** A mai étlap, és hogy ma ki kezdi a műsort. */
  private readonly menu: Fogas[];
  private readonly etelek: Etel[];
  private readonly kezdo: Sztar;
  private round = 0;
  private t = 0;
  private ki: Sztar = 'konor';
  private etel: Etel | null = null;
  private n = 0;
  private mult = 0;
  private sor: Etel[] = [];
  /** Ezt kell beadni: a hallott sor, vagy a visszafelé mutációban a fordítottja. */
  private get kell(): Etel[] { return this.arena.mutans ? [...this.sor].reverse() : this.sor; }
  private readonly tipp: Etel[][];
  /** Eddig lehet tippelni. Ha mindenki kész, előbb zár, de egy visszavonás újra kinyitja. */
  private zar = IDO.tipp;
  private osztva = false;
  private indult = false;
  /** A próbakör kóstolói sorban várnak, hogy egyik se vágjon a másikba. */
  private readonly sorban: Etel[] = [];
  private readonly terv: { at: number }[];
  private hely: number[];

  constructor(private readonly arena: Arena) {
    this.tipp = arena.actors.map(() => []);
    this.menu = etlap(arena.rng, !!arena.practice);
    this.etelek = this.menu.map((f) => f.etel);
    this.kezdo = this.ki = arena.rng.pick(SZTAROK);
    this.terv = arena.actors.map(() => ({ at: 0 }));
    this.hely = lineup(arena, 2.7);
    if (arena.practice) this.phase = 'kostolo';
  }

  get done(): boolean { return this.phase === 'meghajlas' && this.t >= IDO.meghajlas; }
  /** Ahol pukit hallgatunk, ott néma a zene. */
  get tension(): number | null {
    return this.phase === 'tipp' ? 0.35 + 0.5 * Math.min(1, this.t / IDO.tipp) : this.phase === 'leleplezes' ? 0.3 : this.phase === 'meghajlas' ? 0.15 : null;
  }
  /** Az utolsó menet duplán számít, ezt a szokásos nagy felirat is kiírja. */
  get count(): number | null { return this.phase === 'talalas' && this.utolso ? 4 : null; }
  private get utolso(): boolean { return this.round === MENETEK - 1; }
  private get db(): number { return this.round + 1; }
  spawn(i: number) { return { x: this.hely?.[i] ?? 0, z: ELOL, angle: 0 }; }

  controls(i: number): Controls | null {
    const { phase } = this, tipp = this.tipp[i], nyitva = phase === 'tipp';
    const buttons: Controls['buttons'] = this.etelek.map((e, n) => ({ action: VALASZ[n], label: ETEL_NEV[e], etel: e }));
    // A gombokon végig a mai étlap van, sor viszont csak tippeléskor és felfedéskor.
    if (!nyitva && phase !== 'leleplezes') return { stick: false, buttons };
    if (nyitva && tipp.length) buttons.push({ action: 'undo', label: 'VISSZA' });
    const lent = this.nyitott;
    return { stick: false, buttons, talca: { sor: [...tipp], hely: this.db, nyitva, jo: tipp.slice(0, lent).map((e, n) => e === this.kell[n]) } };
  }

  /** Hány fedő került már le. */
  private get nyitott(): number {
    return this.phase === 'leleplezes' ? Math.max(0, Math.min(this.db, Math.floor((this.t - 0.35) / IDO.fedo) + 1)) : 0;
  }

  press(i: number, a: Action, late = 0): void {
    const n = VALASZ.indexOf(a), tipp = this.tipp[i];
    if (this.phase === 'kostolo') {
      if (n >= 0 && this.sorban.length < 4) this.sorban.push(this.etelek[n]);
      return;
    }
    // A valódi nyomás ideje dönt: a lassú wifi se ne ártson, se ne segítsen.
    const mikor = this.t - late;
    if (this.phase !== 'tipp' || mikor < 0 || mikor >= this.zar || !this.arena.playing(i)) return;
    if (a === 'undo') { if (!tipp.pop()) return; }
    else if (n >= 0 && tipp.length < this.db) tipp.push(this.etelek[n]);
    else return;
    this.zar = IDO.tipp;
  }

  bot(i: number, dt: number): void {
    const tipp = this.tipp[i], terv = this.terv[i];
    if (this.phase !== 'tipp' || this.t >= IDO.tipp || tipp.length >= this.db || (terv.at -= dt) > 0) return;
    const { rng } = this.arena, jo = this.kell[tipp.length];
    // A hosszú sor közepén mindenki bizonytalanabb.
    const fejben = szint(this.arena, i, 0.66, 0.84, 0.97) - 0.02 * this.round * szint(this.arena, i, 1.5, 1, 0.4);
    tipp.push(rng.chance(fejben) ? jo : rng.pick(this.etelek.filter((e) => e !== jo)));
    terv.at = rng.range(0.35, 0.95);
  }

  private szol(etel: Etel, ki: Sztar): void {
    this.etel = etel;
    this.ki = ki;
    this.mult = 0;
    this.arena.emit({ type: 'cue', slot: -1, cue: `${ki}-${this.menu[this.etelek.indexOf(etel)].hang}` });
  }
  private lep(phase: PukiState['phase']): void {
    this.phase = phase;
    this.t = this.n = this.mult = 0;
    this.etel = null;
  }
  /** Az étlapon és a kóstolón felváltva jönnek, hogy mindkettőjük hangját megszokd. */
  private get valtva(): Sztar { return this.n % 2 ? masik(this.kezdo) : this.kezdo; }
  private menet(): void {
    this.lep('talalas');
    this.ki = eloado(this.round, 0, this.kezdo);
    this.sor = [];
    // Ugyanaz kétszer egymás után összefolyna.
    for (let n = 0; n < this.db; n++) this.sor.push(this.arena.rng.pick(this.etelek.filter((e) => e !== this.sor[n - 1])));
    for (const t of this.tipp) t.length = 0;
    this.osztva = false;
    this.arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
  }

  step(dt: number): void {
    if (this.done) return;
    // Az első fogás a rajttal együtt jön, a visszaszámlálás alatt még csak az étlap látszik.
    if (!this.indult) { this.indult = true; this.szol(this.etelek[0], this.kezdo); }
    this.t += dt;
    this.mult += dt;
    const { arena } = this;
    this.hely = lineup(arena, 2.7);
    arena.actors.forEach((a, i) => { a.x = this.hely[i]; a.z = ELOL; a.y = a.vx = a.vy = a.vz = a.angle = 0; a.grounded = true; });
    switch (this.phase) {
      case 'etlap':
        if (this.n === FOGAS ? this.mult < IDO.osszes : this.mult < IDO.etlap) break;
        if (this.n === FOGAS) this.menet();
        else if (++this.n < FOGAS) this.szol(this.etelek[this.n], this.valtva);
        // Végül az egész étlap egyszerre: ez a mai puskátok.
        else { this.etel = null; this.mult = 0; arena.emit({ type: 'cue', slot: -1, cue: 'ding' }); }
        break;
      case 'kostolo': {
        const vege = this.mult >= (this.etel ? IDO.etlap : 0), magatol = this.n + 1 < FOGAS || this.mult >= IDO.etlap + UNALOM;
        if (!vege) break;
        const kert = this.sorban.shift() ?? (magatol ? this.etelek[(this.n + 1) % FOGAS] : null);
        if (kert) { this.n++; this.szol(kert, this.valtva); }
        break;
      }
      case 'talalas':
        if (this.t < IDO.talalas) break;
        this.lep('puki');
        this.szol(this.sor[0], eloado(this.round, 0, this.kezdo));
        break;
      case 'puki':
        if (this.mult < UTEM[this.ki]) break;
        if (++this.n < this.db) { this.szol(this.sor[this.n], eloado(this.round, this.n, this.kezdo)); break; }
        this.lep('tipp');
        this.zar = IDO.tipp;
        for (const p of this.terv) p.at = arena.rng.range(0.6, 1.8);
        arena.emit({ type: 'cue', slot: -1, cue: 'csipp' });
        break;
      case 'tipp': {
        const mind = arena.actors.every((_, i) => !arena.playing(i) || this.tipp[i].length === this.db);
        if (!mind) this.zar = IDO.tipp;
        else if (this.zar === IDO.tipp) this.zar = Math.min(IDO.tipp, this.t + IDO.hatha);
        if (this.t >= this.zar + IDO.turelem) this.lep('leleplezes');
        break;
      }
      case 'leleplezes': {
        const { db } = this, volt = Math.floor((this.t - dt - 0.35) / IDO.fedo), most = Math.floor((this.t - 0.35) / IDO.fedo);
        if (most !== volt && most >= 0 && most < db) arena.emit({ type: 'cue', slot: -1, cue: 'tikk' });
        if (!this.osztva && this.t >= felfedes(db)) {
          this.osztva = true;
          award(arena, this.tipp.map((_, i) => this.pont(i)));
          if (this.tipp.some((_, i) => arena.playing(i) && !this.hibatlan(i))) arena.emit({ type: 'cue', slot: -1, cue: 'puff' });
        }
        if (this.t < felfedes(db) + IDO.itelet) break;
        if (++this.round < MENETEK) this.menet();
        else {
          this.round = MENETEK - 1;
          this.lep('meghajlas');
          arena.emit({ type: 'cue', slot: -1, cue: 'ding' });
        }
        break;
      }
      case 'meghajlas':
        // A mély meghajlásba becsúszik még egy.
        if (this.t >= 0.95 && this.t - dt < 0.95) this.szol(arena.rng.pick(this.etelek), masik(this.kezdo));
    }
  }
  private hibatlan(i: number): boolean { return this.tipp[i].length === this.db && this.tipp[i].every((e, n) => e === this.kell[n]); }
  private pont(i: number): number {
    if (!this.arena.playing(i)) return 0;
    return (this.tipp[i].filter((e, n) => e === this.kell[n]).length + (this.hibatlan(i) ? 2 : 0)) * (this.utolso ? 2 : 1);
  }

  state(): PukiState {
    const { phase, round, n, ki, etel, nyitott } = this, r = (x: number) => Math.round(x * 1000) / 1000, felfed = phase === 'leleplezes';
    return {
      kind: 'puki', round, menu: this.menu, phase, t: r(this.t), ki, etel, n, mult: r(this.mult), db: phase === 'etlap' || phase === 'kostolo' ? 0 : this.db,
      sor: this.kell.slice(0, nyitott), bead: this.tipp.map((t, i) => (this.arena.playing(i) ? t.length : 0)), tipp: felfed ? this.tipp.map((t) => [...t]) : [],
    };
  }
}
