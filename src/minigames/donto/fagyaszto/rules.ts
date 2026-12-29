import { aimAssist } from '../../../game/aim.ts';
import type { Level } from '../../../game/level.ts';
import { collideActors } from '../../../game/contact.ts';
import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { FagyasztoBot } from './bot.ts';
import {
  BEFAGY, CSONT, DERM, ERKELY, FAGYOTT, FEL_X, FEL_Z, JELZES, kupban, LAPOK, lapN, lapX, lapZ, LEHEL, OSZLOP, SOR, SUGAR_UGRAS, sugarUt, TART, TX, TZ, utTav, VIRAG_R,
  type Baj, type FagyasztoState, type Godor, type Golyo, type Sugar, type Szel, type Virag,
} from './state.ts';

export type Csapda = 'sugar' | 'golyo' | 'virag';
const CSAPDAK: readonly Csapda[] = ['sugar', 'golyo', 'virag'];
/** Párok a 2. szakaszban: az egyik megfagyaszt vagy odébb lök, a másik kihasználja. */
const PAROK: readonly (readonly [Csapda, Csapda])[] = [['sugar', 'golyo'], ['virag', 'golyo'], ['sugar', 'virag']];

/** Bemelegítés: előbb a fagyasztás és a lökés ép jégen, aztán egyenként a négy csapda. Más csapda később sem jön, csak a szél, a saját feliratával. */
const LECKEK: readonly Lecke[] = [
  { id: 'lehelet', cim: 'LEHELET', mit: 'Fújj rá kétszer valakire, aztán fuss neki a kockának!', mp: 8 },
  { id: 'godor', cim: 'SAVGÖDÖR', mit: 'Menj le a repedező jégről, vagy lökj bele egy kockát!', mp: 6 },
  { id: 'sugar', cim: 'FAGYASZTÓSUGÁR', mit: 'Ugord át! Akit eltalál, az jégkockává fagy.', mp: 7 },
  { id: 'golyo', cim: 'HÓGOLYÓ', mit: 'Állj ki a nyilak útjából, vagy fújd vissza!', mp: 5.5 },
  { id: 'virag', cim: 'JÉGVIRÁG', mit: 'Ne lépj a tüskékre, mert megfagysz!', mp: 5 },
];
/** Az első csapda, a szakaszok kezdete és a tasakok érkezése, mp, a bemelegítés után. A próba csak a nyugodt első szakaszig megy. */
const ELES = { elso: 1.5, szakasz: [0, 16, 31], tasak: [8, 16, 25] };
const PROBA = { elso: 1.5, szakasz: [0, 99, 99], tasak: [99], vege: 16 };
/** Szakaszonként ennyi gödör van egyszerre, és ennyi ideig maradnak nyitva. */
const GODOR = { db: [1, 2, 2], nyitva: [9, 9, 7] };
/** Az utolsó szakaszban ennyi mp után a gödrök már nem fagynak vissza, de legalább ennyi tábla mindig marad. */
const OROK = 2, MARAD = [8, 6, 4, 3, 2];
/** Sok élettel (3 fölött, 9-nél teljesen) ennyivel sűrűbbek a csapdák, hogy ne nyúljon el a döntő. */
const SIETOS = 0.34;

/** A csúszós jég: ennyire tapad a talp. */
const TAPAD = 0.5;
/** Ennyi ideig védett, akit baj ért, és ennyi ideig nem fagyasztható újra, aki kitört. */
const VEDETT = 1.8, IMMUN = 6;
/** Ennyi állás után kezd rátelepedni a zúzmara, és ennyivel nő mp-enként. */
const ZUZMARA = { /** Az első szakaszban türelmesebb: akkor még ismerkednek. */ eleje: 5, utan: 3, no: 0.36, fogy: 0.17 };
/** Egy gombnyomás ennyit tör a jégen; ennél előbb senki sem tör ki. */
const NYOMAS = 0.14, LEGALABB = 0.6;
/** Jégkocka: a meglökött kocka alapsebessége és a nekifutásból hozzáadott rész, a súrlódása, a visszapattanása. */
const KOCKA = { alap: 9, futas: 0.8, surl: 0.42, pattan: 0.84 };
/** Szél ereje. */
const SZEL = 13;
/** A kieső ennyi mp-enként dobhat be valamit, és minden további kieső ennyivel lassítja. */
const BOSSZU = { alap: 6, tobb: 1.5 };

interface Szemely {
  ved: number; immun: number; csont: number; baj: Baj; ota: number; all: number; bosszu: number; esett: number | null; bot: FagyasztoBot;
  /** Jégben: `fagyott` mióta (mp), -1: nincs; `tor` hol tart a kitörés; `lokte`: ki lökte meg utoljára, amíg `lokve` tart. */
  fagyott: number; tor: number; derm: number; fuj: number; szog: number; tolt: number; erte: number; lokte: number; lokve: number; sodort: number;
  /** Melyik hógolyó viszi, 0: egyik sem. */
  golyoban: number;
  /** Ezt a kockát most lökte: nem löki meg minden lépésben újra. */
  lokott: number;
}

/** Átlagos bot: a jégen későn fékez, ezért kicsit figyelmetlenebb. */
const BOTOK: Ugyesseg = { react: 0.4, slip: 0.12, daze: 0.22 };

/** Fagyasztó: leheletből jégkocka, nekifutásból biliárd, a gödör a lyuk. */
export class Fagyaszto implements Rules<DontoState> {
  /** Amíg fut, a meccs órája áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private readonly helyek: number[];
  private szakasz: 1 | 2 | 3 = 1;
  private level: Level = { blocks: [], killY: -30 };
  private godrok: Godor[] = [];
  private sugar: (Sugar & { kor: number })[] = [];
  private golyok: (Golyo & { kor: number })[] = [];
  private virag: Virag[] = [];
  private szel: Szel | null = null;
  private tasak: { x: number; y: number; z: number; vy: number; t: number } | null = null;
  private lanc = { by: -1, kik: new Set<number>(), t: 9 };
  private id = 0;
  private kovetkezo: number;
  private kovGodor = 1;
  private kovSzel = Infinity;
  private hanyTasak = 0;
  private sorban: Csapda[];
  private par: number;
  private talalt = new Set<number>();
  /** Mennyire kell sietni, 0-1,3: a sok élet és a kevés játékos is elnyújtaná a döntőt. */
  private readonly iram: number;
  private kep: FagyasztoState | null = null;
  /** Mi hány életet vitt el: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};
  /** Hányszor fagyott meg valaki, és hány biliárd mozdított meg hármat: csak a méréshez. */
  readonly szamol = { fagyas: 0, lokes: 0, karambol: 0 };

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, bantos = true) {
    const { actors, rng, playing } = arena;
    this.sorban = rng.shuffle([...CSAPDAK]);
    this.par = rng.int(0, PAROK.length - 1);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    const van = this.lives.filter((n) => n > 0);
    this.iram = arena.practice || !van.length ? 0 : Math.max(0, Math.min(1.3, (van.reduce((p, q) => p + q, 0) / van.length - 3) / 6 + Math.max(0, 4 - van.length) * 0.17));
    const elobb = Math.max(0.58, 1 - 0.5 * this.iram);
    this.terv = arena.practice ? PROBA : { ...ELES, szakasz: ELES.szakasz.map((t) => t * elobb), tasak: ELES.tasak.slice(0, this.iram > 0.6 ? 1 : this.iram > 0.3 ? 2 : 3).map((t) => t * elobb) };
    this.kovetkezo = this.terv.elso;
    this.szemely = actors.map((_, i) => ({
      ved: 0, immun: 0, csont: 0, baj: '', ota: 9, all: 0, bosszu: 2.5, esett: this.lives[i] < 0 ? null : Infinity, bot: new FagyasztoBot(arena, i, ugyes, bantos),
      fagyott: -1, tor: 0, derm: 0, fuj: 9, szog: 0, tolt: 0, erte: 0, lokte: -1, lokve: 0, sodort: 0, golyoban: 0, lokott: 0,
    }));
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    this.epit();
  }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  get tension(): number { return this.win.length ? 0.08 : Math.min(1, 0.3 + this.t / 105); }

  /** Körben, középre néznek. */
  spawn(i: number): { x: number; z: number; angle: number } {
    const n = Math.max(0, this.helyek[i]), db = Math.max(1, this.helyek.filter((h) => h >= 0).length), a = (n + 0.5) / db * Math.PI * 2, x = Math.cos(a) * 5.2, z = Math.sin(a) * 2.7;
    return { x, z, angle: Math.atan2(-x, -z) };
  }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'grab', label: 'LEHELET' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJ MEGLEPETÉS KÉSZÜL...' : this.telve() ? 'VÁRJ, MÉG SOK A CSAPDA...' : 'DOBJ BE NEKIK VALAMIT!',
      buttons: [{ action: 'left', label: 'HÓGOLYÓ' }, { action: 'right', label: 'JÉGVIRÁG' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || this.telve()) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      if (action === 'left') this.golyo(i); else this.dob('virag');
      return;
    }
    if (p.csont > 0 || p.golyoban) return;
    // A jégkockában bármelyik gomb a kitörést nyomja.
    if (p.fagyott >= 0) { if (p.fagyott > 0.2) p.tor = Math.min(1, p.tor + NYOMAS); return; }
    if (action === 'jump') a.jump();
    if (action === 'grab' && p.tolt <= 0 && a.stun <= 0) {
      const cel = this.arena.isBot(i) ? a.heading : aimAssist(a, a.heading, [...this.szabadok().filter((j) => j !== i).map((j) => this.arena.actors[j]), ...this.golyok.filter((g) => g.k <= 0)], LEHEL.tav + 0.6, 0.75);
      p.fuj = 0; p.erte = 0; p.szog = a.angle = cel; p.tolt = LEHEL.tolt;
      // A jégen a saját lehelete kicsit hátratolja.
      a.vx -= Math.sin(cel) * 2; a.vz -= Math.cos(cel) * 2;
      this.arena.emit({ type: 'cue', slot: i, cue: 'suhan' });
    }
  }

  bot(i: number, dt: number): void {
    const { arena } = this, p = this.szemely[i];
    arena.steer(i, 0, 0);
    if ((!this.bemutato.fut && this.t < 0.4) || (this.bemutato.fut && this.bemutato.lecke?.id === 'lehelet' && this.bemutato.ota < 1.2) || this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (p.bosszu <= 0 && arena.rng.chance(dt * 0.8)) this.press(i, arena.rng.chance(0.55) ? 'left' : 'right'); return; }
    if (p.csont > 0 || p.golyoban) return;
    p.bot.step(this.allapot(), this.elok(), this.szemely.map((q) => q.ved > 0 || q.immun > 0), dt, (action) => this.press(i, action), !this.bemutato.fut || this.bemutato.lecke?.id === 'lehelet');
  }

  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }
  /** Aki a jégen van: nem integet a savban, és nem gurul hógolyóban. */
  private elok(): number[] { return this.maradt().filter((i) => this.szemely[i].csont <= 0 && !this.szemely[i].golyoban); }
  private szabadok(): number[] { return this.elok().filter((i) => this.szemely[i].fagyott < 0); }
  private kockak(): number[] { return this.elok().filter((i) => this.szemely[i].fagyott >= 0); }

  /** A bemelegítés egy lépése: leckénként egyetlen csapda, tiszta pályán. A 3-2-1 alatt üres és ép a jég. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), l = this.bemutato.lecke;
    if (uj || !l) {
      this.sugar = []; this.golyok = []; this.virag = []; this.kesz = false;
      if (this.godrok.length) { this.godrok = []; this.epit(); }
      this.szemely.forEach((p, i) => { if (p.golyoban) this.vissza(i); if (p.fagyott >= 0) this.kitor(i, false); p.derm = p.immun = 0; });
      if (uj) this.szol('ding');
    }
    if (vege) for (const i of this.maradt()) if (this.szemely[i].csont <= 0) this.szemely[i].ved = VEDETT;
    if (!l || l.id === 'lehelet' || this.kesz || this.bemutato.ota < 0.6) return;
    this.kesz = true;
    if (l.id === 'godor') this.nyit(false); else this.dob(l.id as Csapda);
  }
  /** Megjött már a mostani lecke csapdája. */
  private kesz = false;

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol();
    if (!this.bemutato.fut && this.t >= this.kovetkezo) this.kiad();
    this.nyilik(dt);
    this.fujSzel(dt);
    this.lehel(dt);
    this.mozog(dt);
    this.csuszik(dt);
    this.pasztaz(dt);
    this.gurul(dt);
    this.viragzik(dt);
    this.tasakol(dt);
    this.levon();
    if (this.arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé ül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // --------------------------------------------------------------- a jég

  private nyitva(n: number): boolean { return this.godrok.some((g) => g.n === n && g.k <= 0); }
  /** Ennek a helynek van-e alatta jég? */
  private jeges(x: number, z: number): boolean { const n = lapN(x, z); return n >= 0 && !this.nyitva(n); }
  private epit(): void {
    this.level = { killY: -30, blocks: Array.from({ length: LAPOK }, (_, n) => n).filter((n) => !this.nyitva(n)).map((n) => ({ shape: 'box', x: lapX(n), z: lapZ(n), w: TX, d: TZ, top: 0, height: 0.8 })) };
  }

  private szakaszol(): void {
    const kov = this.terv.szakasz[this.szakasz];
    if (kov === undefined || this.t < kov) return;
    this.szakasz++;
    if (this.szakasz === 3) this.kovSzel = this.t + 2.2;
    this.kovGodor = Math.min(this.kovGodor, this.t + 0.8);
    this.szol(this.szakasz === 3 ? 'ajto' : 'pukk');
  }

  /** A hajrá vége: 0-ról 1-re nő, nagyon hosszú meccsen másfélre, közben sűrűbben fúj a szél, és gyorsabban vándorol a jég. */
  private veg(): number { return clamp01((this.t - this.terv.szakasz[2] - 16 + 8 * this.iram) / 18) + 0.5 * clamp01((this.t - 88) / 20); }
  /** Összefügg-e a jég, ha ezek a táblák hiányoznak? Így mindig van merre menni. */
  private egyben(nincs: ReadonlySet<number>): boolean {
    const van = Array.from({ length: LAPOK }, (_, n) => n).filter((n) => !nincs.has(n)), latott = new Set([van[0]]), sor = [van[0]];
    while (sor.length) for (const m of szomszed(sor.pop()!)) if (!nincs.has(m) && !latott.has(m)) { latott.add(m); sor.push(m); }
    return latott.size === van.length;
  }

  private nyilik(dt: number): void {
    let valtozott = false;
    for (const g of this.godrok) {
      const elott = g.k;
      g.k -= dt;
      if (elott > 0.85 && g.k <= 0.85) this.szol('csipp');
      if (elott > 0 && g.k <= 0) { valtozott = true; this.szol('loccs'); }
      if (g.z >= 0 && g.k <= 0) g.z = Math.max(0, g.z - dt);
    }
    const db = this.godrok.length;
    this.godrok = this.godrok.filter((g) => g.z !== 0 || g.k > 0);
    if (valtozott || this.godrok.length !== db) this.epit();
    if (this.bemutato.fut || this.t < this.kovGodor) return;
    // Egyszerre egy tábla repedezik, és csak ha nincs már két csapda a jégen.
    if (this.godrok.some((g) => g.k > 0) || this.csapdak() >= (this.szakasz === 1 ? 1 : 2)) { this.kovGodor = this.t + 0.3; return; }
    const orok = this.orok();
    // A hajrában egyre kevesebb tábla marad, a legvégén már csak kettő.
    const marad = MARAD[Math.min(4, Math.max(0, Math.floor((this.t - this.terv.szakasz[2] - OROK) / (9 - 5 * this.iram))))];
    const van = this.godrok.filter((g) => g.z >= 0).length, allando = this.godrok.length - van;
    if (van < GODOR.db[this.szakasz - 1] + (this.szakasz < 3 && this.iram > 0.4 ? 1 : 0) && allando + van < LAPOK - marad) this.nyit(orok);
    else if (orok && !van) {
      // Már csak a sziget maradt: az egyik széle visszafagy, a másik mindjárt elolvad, tehát mindig vándorolni kell.
      const nincs = new Set(this.godrok.map((g) => g.n)), regi = this.godrok.find((g) => g.k <= 0 && szomszed(g.n).some((m) => !nincs.has(m)));
      if (regi) { regi.z = BEFAGY + 0.3; this.kovGodor = this.t + BEFAGY + 0.4; return; }
    }
    this.kovGodor = this.t + [3, 2.6, orok ? 2.6 - 1 * this.veg() - 0.6 * this.iram : 2.2][this.szakasz - 1];
  }

  /** Új gödör valaki alatt vagy mellett, de sosem vágja ketté a jeget. */
  private nyit(orok: boolean): void {
    const { rng } = this.arena, c = this.celpont(), volt = this.godrok.map((g) => g.n);
    const jo = Array.from({ length: LAPOK }, (_, n) => n).filter((n) => !volt.includes(n) && this.egyben(new Set([...volt, n])))
      .map((n) => ({ n, d: Math.hypot(lapX(n) - c.x, lapZ(n) - c.z) + rng.range(0, 2.6) })).sort((a, b) => a.d - b.d)[0];
    if (!jo) return;
    this.godrok.push({ id: ++this.id, n: jo.n, k: JELZES.godor - 0.7 * (orok ? this.veg() : 0), z: orok ? -1 : GODOR.nyitva[this.szakasz - 1] });
    this.szol('dobb');
    // Az életet adó tasak mindig az új gödör szélére pottyan.
    if (this.hanyTasak >= this.terv.tasak.length || this.t < this.terv.tasak[this.hanyTasak] || this.szakasz === 3) return;
    const mell = szomszed(jo.n).filter((m) => !volt.includes(m));
    if (!mell.length) return;
    this.hanyTasak++;
    const m = rng.pick(mell), dx = Math.sign(Math.round(lapX(m) - lapX(jo.n))), dz = Math.sign(Math.round(lapZ(m) - lapZ(jo.n)));
    this.tasak = { x: lapX(jo.n) + dx * (TX / 2 + 0.65), z: lapZ(jo.n) + dz * (TZ / 2 + 0.65), y: 10, vy: 0, t: 0 };
    this.szol('ding');
  }

  /** A hajrában a gödrök már nem fagynak vissza. */
  private orok(): boolean { return this.szakasz === 3 && this.t > this.terv.szakasz[2] + OROK; }
  private csapdak(): number { return this.sugar.length + this.golyok.length + this.virag.length; }
  /** Egyszerre legfeljebb két veszély van a jégen, az elején egy, a repedező táblával együtt. A szél ezen felül jöhet. */
  private telve(): boolean { return this.csapdak() + this.godrok.filter((g) => g.k > 0).length >= (this.szakasz === 1 ? 1 : 2); }

  // --------------------------------------------------------------- lehelet

  private lehel(dt: number): void {
    const { actors } = this.arena;
    for (const i of this.maradt()) {
      const p = this.szemely[i], a = actors[i];
      p.tolt = Math.max(0, p.tolt - dt);
      p.fuj = Math.min(9, p.fuj + dt);
      if (p.fuj > LEHEL.ideje || p.fagyott >= 0 || p.csont > 0 || p.golyoban) continue;
      a.angle = p.szog;
      for (const j of this.szabadok()) {
        const b = actors[j];
        if (j === i || p.erte >> j & 1 || Math.abs(b.y - a.y) > 1.7 || !kupban(a, p.szog, b.x, b.z, b.radius)) continue;
        p.erte |= 1 << j;
        this.dermeszt(j, DERM);
      }
      // A tárgyakat elfújja: a hógolyót vissza lehet küldeni.
      const x = Math.sin(p.szog), z = Math.cos(p.szog);
      for (const g of this.golyok) if (g.k <= 0 && !(p.erte >> (8 + g.id % 16) & 1) && kupban(a, p.szog, g.x, g.z, g.r) && Math.abs(x) > 0.3 && Math.sign(x) !== Math.sign(g.vx)) {
        p.erte |= 1 << (8 + g.id % 16);
        g.vx = Math.sign(x) * (Math.abs(g.vx) + 1.5); g.by = i;
        this.arena.emit({ type: 'safe', slot: i, cue: 'hopp' });
      }
    }
  }

  /** Egyre dermedtebb, 1-nél jégkocka. Fagyni csak az tud, aki nem védett. */
  private dermeszt(i: number, mennyi: number): void {
    const p = this.szemely[i];
    if (p.immun > 0 || p.ved > 0 || p.fagyott >= 0) return;
    p.derm = Math.min(1, p.derm + mennyi);
    if (p.derm >= 0.999) this.megfagy(i); else this.arena.emit({ type: 'cue', slot: i, cue: 'csipp' });
  }
  private megfagy(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (p.immun > 0 || p.ved > 0 || p.fagyott >= 0 || p.csont > 0 || p.golyoban) return;
    p.fagyott = 0; p.tor = 0; p.derm = 1; p.all = 0; p.lokott = 0; p.fuj = 9; p.tolt = 0;
    a.stopDash(0); a.freeze = 0; a.stun = 0;
    this.szamol.fagyas++;
    this.arena.emit({ type: 'hit', slot: i, cue: 'pukk' });
  }
  private kitor(i: number, sajat: boolean): void {
    const p = this.szemely[i], a = this.arena.actors[i], v = a.speed;
    p.fagyott = -1; p.tor = 0; p.derm = 0; p.immun = IMMUN; p.all = 0;
    // Csúszás közben, a gödör szélén tört ki: hajszálon múlt.
    const huh = v > 4 && this.godrok.some((g) => g.k <= 0 && Math.abs(a.x + a.vx * 0.3 - lapX(g.n)) < TX / 2 && Math.abs(a.z + a.vz * 0.3 - lapZ(g.n)) < TZ / 2);
    a.vx *= huh ? 0.05 : 0.3; a.vz *= huh ? 0.05 : 0.3;
    a.grounded = a.y <= 0.01; a.vy = 0;
    this.ujBaj(i, huh ? 'huh' : 'tort');
    this.arena.emit({ type: 'safe', slot: i, cue: huh ? 'ding' : sajat ? 'pukk' : 'tikk' });
  }

  // --------------------------------------------------------------- a játékosok

  private mozog(dt: number): void {
    const { actors, emit } = this.arena, zart = this.szakasz < 3;
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      for (const k of ['ved', 'immun', 'bosszu', 'lokve', 'sodort', 'lokott'] as const) p[k] = Math.max(0, p[k] - dt);
      p.ota += dt;
      if (n < 0) return;
      if (p.csont > 0) {
        a.vx = a.vz = 0;
        if ((p.csont -= dt) <= 0 && n > 0) this.vissza(i);
        return;
      }
      if (n === 0) { a.place(ERKELY.x[i], ERKELY.y, ERKELY.z); return; }
      if (p.golyoban || p.fagyott >= 0) return;
      // Aki áll, azt belepi a zúzmara. Aki mozog, arról lassan lekopik.
      p.all = a.speed > 2 || !a.grounded ? 0 : p.all + dt;
      if (this.t < this.terv.elso) p.all = 0;
      if (p.all > (this.szakasz === 1 ? ZUZMARA.eleje : ZUZMARA.utan) && p.immun <= 0 && p.ved <= 0) { if ((p.derm += ZUZMARA.no * dt) >= 1) { this.megfagy(i); return; } } else p.derm = Math.max(0, p.derm - ZUZMARA.fogy * dt);
      Object.assign(a.mods, { speed: 0.9 * (1 - 0.42 * clamp01(p.derm * 1.3)), jump: 1, mass: 1, grip: TAPAD });
      a.step(dt, this.level);
      for (const e of a.drainEvents()) emit({ type: e, slot: i });
      this.fal(a, a.radius * 0.7, 0, zart);
      if (a.y < -0.6) this.savba(i);
    });
    const szabad = this.szabadok();
    for (const c of collideActors(actors, (i) => szabad.includes(i) && this.szemely[i].csont <= 0)) if (c.type !== 'push') emit({ type: 'hit', slot: c.on, by: c.by });
  }
  /** A hűtő fala. `pattan`: ennyi marad a sebességből; igaz, ha most ütközött. */
  private fal(o: { x: number; y: number; z: number; vx: number; vz: number }, r: number, pattan: number, elol: boolean): number {
    let ero = 0;
    if (Math.abs(o.x) > FEL_X - r) { const s = Math.sign(o.x); o.x = s * (FEL_X - r); if (o.vx * s > 0) { ero = Math.abs(o.vx); o.vx *= -pattan; } }
    if (o.z < -FEL_Z + r) { o.z = -FEL_Z + r; if (o.vz < 0) { ero = Math.max(ero, -o.vz); o.vz *= -pattan; } }
    if (elol && o.z > FEL_Z - r) { o.z = FEL_Z - r; if (o.vz > 0) { ero = Math.max(ero, o.vz); o.vz *= -pattan; } }
    return ero;
  }

  /** Jégbiliárd: csak a jégkocka tolható. A nekifutás adja az irányt, a kocka sokáig csúszik, falról és kockáról pattan, a többieket felborítja. */
  private csuszik(dt: number): void {
    const { actors, emit } = this.arena;
    this.lanc.t += dt;
    for (const i of this.kockak()) {
      const p = this.szemely[i], a = actors[i], n = lapN(a.x, a.z);
      p.fagyott += dt;
      if ((p.tor >= 1 && p.fagyott >= LEGALABB) || p.fagyott >= FAGYOTT) { this.kitor(i, p.tor >= 1); continue; }
      const lyuk = n < 0 ? a.z > FEL_Z : this.nyitva(n) && Math.abs(a.x - lapX(n)) < TX / 2 - 0.2 && Math.abs(a.z - lapZ(n)) < TZ / 2 - 0.2;
      if (a.y > 0.01 || lyuk || a.y < -0.05) {
        a.vy = Math.max(-16, a.vy - 40 * dt); a.y += a.vy * dt;
        if (a.y <= 0 && !lyuk && a.y > -0.3) { a.y = 0; a.vy = 0; }
        if (a.y < 0) {
          // A gödör fala megfogja: ami egyszer beleesett, nem csúszik ki a túlsó szélén.
          if (n >= 0 && this.nyitva(n)) { const mx = TX / 2 - 0.55, mz = TZ / 2 - 0.55; a.x = lapX(n) + Math.max(-mx, Math.min(mx, a.x - lapX(n))); a.z = lapZ(n) + Math.max(-mz, Math.min(mz, a.z - lapZ(n))); }
          a.vx *= Math.exp(-6 * dt); a.vz *= Math.exp(-6 * dt);
        }
      } else a.vy = 0;
      if (a.y < -1) { this.savba(i); continue; }
      const f = Math.exp(-KOCKA.surl * dt);
      a.vx *= f; a.vz *= f;
      a.x += a.vx * dt; a.z += a.vz * dt;
      a.grounded = a.y <= 0.01;
      if (a.y < -0.05) continue;
      const ero = this.fal(a, a.radius * 1.05, KOCKA.pattan, this.szakasz < 3);
      if (ero > 3.5) { p.tor = Math.min(1, p.tor + 0.004 * ero); this.arena.emit({ type: 'cue', slot: i, cue: 'puff' }); }
      this.virag = this.virag.filter((v) => { const ossze = v.k <= 0 && Math.hypot(v.x - a.x, v.z - a.z) < VIRAG_R; if (ossze) this.szol('tikk'); return !ossze; });
    }
    const kockak = this.kockak();
    for (let m = 0; m < kockak.length; m++) for (let k = m + 1; k < kockak.length; k++) {
      const a = actors[kockak[m]], b = actors[kockak[k]], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, er = (a.radius + b.radius) * 1.05;
      if (d >= er || Math.abs(a.y - b.y) > 1.6) continue;
      const nx = dx / d, nz = dz / d, el = (er - d) / 2, zar = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      a.x -= nx * el; a.z -= nz * el; b.x += nx * el; b.z += nz * el;
      if (zar <= 0) continue;
      // Egyforma nehéz golyók: a merőleges sebességük kicserélődik.
      const j = zar * 0.97;
      a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j;
      if (zar > 2.5) { const [ki, kit] = a.speed > b.speed ? [kockak[k], kockak[m]] : [kockak[m], kockak[k]]; this.lancol(ki, kit); emit({ type: 'hit', slot: kockak[k], by: kockak[m], cue: 'pukk' }); }
    }
    for (const i of kockak) for (const j of this.szabadok()) this.talalkozik(i, j);
    for (const i of kockak) {
      const a = actors[i];
    }
  }
  /** Jégkocka (`i`) és szabad játékos (`j`) összeér. */
  private talalkozik(i: number, j: number): void {
    const { actors, emit } = this.arena, a = actors[i], b = actors[j], p = this.szemely[i], q = this.szemely[j];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, er = a.radius * 1.05 + b.radius, nx = dx / d, nz = dz / d;
    if (d >= er || a.y < -0.2 || b.y > a.y + 2 || b.y < -0.2) return;
    const jon = a.vx * nx + a.vz * nz, fut = -(b.vx * nx + b.vz * nz);
    if (jon > 4 && jon > fut) {
      if (q.sodort > 0 || q.ved > 0) { if (q.ved > 0) return; }
      else {
        // Fölborítja, és viszi magával.
        q.sodort = 0.7; q.lokte = p.lokte; q.lokve = p.lokte >= 0 ? 1.8 : 0;
        b.knock(a.vx * 0.95 + nx * 1.5, 5.5, a.vz * 0.95 + nz * 1.5, 0.45, 0.25, 0.04);
        a.vx *= 0.9; a.vz *= 0.9;
        this.ujBaj(j, 'sodor');
        this.lancol(j, i);
        emit({ type: 'hit', slot: j, by: i, cue: 'puff' });
      }
      return;
    }
    if (b.y < 1 && fut > 2.4 && !q.lokott) { this.loves(i, j); return; }
    b.x = a.x + nx * er; b.z = a.z + nz * er;
    if (fut > 0) { b.vx += nx * fut; b.vz += nz * fut; }
  }
  /** `j` nekifutott az `i` kockának. Arra megy, amerre futott; ha a gödör majdnem ott van, beleigazít. */
  private loves(i: number, j: number): void {
    const { actors, emit } = this.arena, a = actors[i], b = actors[j], p = this.szemely[i], q = this.szemely[j], v = b.speed;
    const d = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    let ir = Math.atan2(b.vx / v * 0.8 + (a.x - b.x) / d * 0.2, b.vz / v * 0.8 + (a.z - b.z) / d * 0.2);
    ir = aimAssist(a, ir, this.godrok.filter((g) => g.k <= 0.2).map((g) => ({ x: lapX(g.n), z: lapZ(g.n) })), 14, 0.26);
    const ero = KOCKA.alap + KOCKA.futas * v;
    a.vx = Math.sin(ir) * ero; a.vz = Math.cos(ir) * ero;
    p.lokte = j; p.lokve = 9; q.lokott = 0.35;
    b.vx *= -0.12; b.vz *= -0.12;
    this.szamol.lokes++;
    this.lanc = { by: j, kik: new Set([i]), t: 0 };
    emit({ type: 'hit', slot: i, by: j, cue: 'puff' });
  }
  /** `ki` is mozgásba jött `kitol` miatt. Háromnál már karambol. */
  private lancol(ki: number, kitol: number): void {
    const l = this.lanc;
    this.szemely[ki].lokte = this.szemely[kitol].lokte; this.szemely[ki].lokve = Math.max(this.szemely[ki].lokve, 1.8);
    if (l.by < 0 || l.t > 2.5 || ki === l.by && l.kik.size < 2) return;
    const db = l.kik.size;
    l.kik.add(ki); l.kik.add(kitol);
    if (db < 3 && l.kik.size >= 3) { this.szamol.karambol++; this.szol('puki'); }
    if (l.kik.size > db) l.t = Math.min(l.t, 0.3);
  }

  private savba(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i], jegben = p.fagyott >= 0, n = lapN(a.x, a.z);
    const ok = p.lokve > 0 && p.lokte >= 0 && p.lokte !== i ? 'lokes' : 'godor';
    p.fagyott = -1; p.derm = 0; p.tor = 0;
    if (p.ved <= 0) this.talal(i, 'csont', ok); else { this.ujBaj(i, 'csont'); this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' }); }
    p.csont = CSONT;
    // Amíg integet benne valaki, a gödör nem fagy rá.
    for (const g of this.godrok) if (g.n === n && g.z >= 0) g.z = Math.max(g.z, CSONT + BEFAGY);
    // A csontváz jégkockában bukkan fel, ha úgy esett be: ezt a kijelző a `jeg` helyett a magasságából tudja.
    a.place(n < 0 ? Math.max(-FEL_X + 1, Math.min(FEL_X - 1, a.x)) : lapX(n), jegben ? -2 : -1, n < 0 ? FEL_Z + 1 : lapZ(n));
    a.grounded = false;
  }

  /** Felülről pottyan vissza, ép jégre, távol a csapdáktól. */
  private vissza(i: number): void {
    const { rng, actors } = this.arena;
    let x = 0, z = 0, legjobb = Infinity;
    for (let n = 0; n < LAPOK; n++) {
      if (this.godrok.some((g) => g.n === n)) continue;
      const px = lapX(n) + rng.range(-0.5, 0.5), pz = lapZ(n) + rng.range(-0.5, 0.5);
      const ar = rng.next() + (this.szakasz === 3 ? pz * 0.25 : 0) + this.golyok.filter((g) => Math.abs(g.z - pz) < 2).length * 3
        + this.virag.filter((v) => Math.hypot(v.x - px, v.z - pz) < 2).length * 2 + this.elok().filter((j) => j !== i && Math.hypot(actors[j].x - px, actors[j].z - pz) < 2.2).length;
      if (ar < legjobb) { legjobb = ar; x = px; z = pz; }
    }
    const a = actors[i], p = this.szemely[i];
    a.place(x, 6, z);
    a.grounded = false;
    p.csont = 0; p.golyoban = 0; p.fagyott = -1; p.derm = 0; p.lokve = 0; p.all = 0; p.ved = a.guard = VEDETT - 0.5 * Math.min(1, this.iram);
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz. Utána rövid ideig semmi sem árthat neki. */
  private talal(i: number, baj: Baj, ok: string): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[ok] = (this.elvitt[ok] ?? 0) + 1;
    p.ved = VEDETT - 0.5 * Math.min(1, this.iram);
    this.ujBaj(i, baj);
    this.arena.emit(baj === 'csont' ? { type: 'fell', slot: i, cue: 'loccs' } : { type: 'hit', slot: i, cue: baj === 'ho' ? 'puff' : undefined });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice && !this.bemutato.fut) {
      for (const i of talalt) this.lives[i]--;
      if (!this.maradt().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) {
        const p = this.szemely[i];
        p.esett = this.t; p.golyoban = 0;
        p.csont = Math.max(p.csont, 1);
        arena.emit({ type: 'out', slot: i, cue: 'ki' });
      }
      const elok = this.maradt();
      if (elok.length === 1) {
        const p = this.szemely[elok[0]];
        this.win = elok;
        this.end = this.t;
        p.fagyott = -1; p.derm = 0;
        if (p.csont > 0 || p.golyoban) this.vissza(elok[0]);
        award(arena, beaten(this.szemely.map((q) => q.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a csapdák eltűnnek, a gödrök befagynak, a győztes ép jégen marad. */
  private lecseng(dt: number): void {
    this.sugar = []; this.golyok = []; this.virag = []; this.tasak = null; this.szel = null;
    if (this.godrok.length) { this.godrok = []; this.epit(); }
    this.szemely.forEach((p, i) => {
      p.ota += dt; p.ved = 0; p.fagyott = -1; p.derm = 0; p.fuj = 9;
      if (this.lives[i] < 0) return;
      const a = this.arena.actors[i];
      if (this.lives[i] === 0) { if (p.csont > 0) p.csont -= dt; else a.place(ERKELY.x[i], ERKELY.y, ERKELY.z); return; }
      a.move(0, 0);
      if (a.y < -0.3 || p.csont > 0 || p.golyoban) this.vissza(i);
      a.step(dt, this.level);
      this.fal(a, a.radius, 0, true);
      a.drainEvents();
    });
  }

  // ---------------------------------------------------------------- a csapdák

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** Mindig élő játékos közelébe céloz; aki áll, azt szívesebben. */
  private celpont(): { x: number; z: number } {
    const { rng, actors } = this.arena, elok = this.elok();
    if (!elok.length) return { x: 0, z: 0 };
    return actors[elok.map((i) => ({ i, k: rng.next() - this.szemely[i].all * 0.35 })).sort((a, b) => a.k - b.k)[0].i];
  }
  /** Ép jégen lévő hely valaki közelében. */
  private hova(tav: number, szel = 1.2): { x: number; z: number } {
    const { rng } = this.arena, c = this.celpont();
    let jo = { x: 0, z: 0 };
    for (let k = 0; k < 12; k++) {
      const x = Math.max(-FEL_X + szel, Math.min(FEL_X - szel, c.x + rng.range(-1, 1) * (tav + k * 0.4))), z = Math.max(-FEL_Z + szel, Math.min(FEL_Z - szel, c.z + rng.range(-1, 1) * (tav + k * 0.4)));
      jo = { x, z };
      if (!this.godrok.some((g) => g.n === lapN(x, z))) break;
    }
    return jo;
  }

  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz, gyors = 1 - SIETOS * this.iram;
    // Gödör mindig legyen, mert abba lehet csúsztatni: a csapda megvárja, amíg kinyílik egy.
    if (this.telve() || !this.godrok.length || (this.orok() && this.csapdak() >= 1)) { this.kovetkezo = this.t + 0.3; return; }
    if (k === 2 && !this.csapdak() && !this.godrok.some((g) => g.k > 0) && rng.chance(0.5)) {
      this.par = (this.par + rng.int(1, PAROK.length - 1)) % PAROK.length;
      for (const c of PAROK[this.par]) this.dob(c);
      this.kovetkezo = this.t + 4 * gyors;
      return;
    }
    if (!this.sorban.length) this.sorban = rng.shuffle([...CSAPDAK, 'golyo']);
    this.dob(this.sorban.pop()!);
    this.kovetkezo = this.t + [2.6, 2.4, 2 - 0.8 * this.veg()][k - 1] * gyors;
  }
  dob(c: Csapda): void {
    const { rng } = this.arena;
    // Néhány táblán már nem férne el a jégvirág: ki kellene kerülni, de nincs merre.
    if (c === 'golyo' || (c === 'virag' && this.godrok.length > LAPOK - 5)) { this.golyo(-1); return; }
    if (c === 'virag') {
      this.virag.push({ id: ++this.id, ...this.hova(1.8), k: JELZES.virag });
      this.szol('tikk');
      return;
    }
    // A két oldalfalról vagy hátulról süt be, és a terem egyik szélétől a másikig fordul.
    const honnan = rng.pick([-1, 0, 1].filter((h) => !this.sugar.some((s) => Math.sign(s.x) === h))), ir = rng.chance(0.5) ? 1 : -1, kozep = honnan ? -honnan * Math.PI / 2 : 0;
    this.sugar.push({ id: ++this.id, x: honnan * (FEL_X + 0.4), z: honnan ? 0 : -FEL_Z - 0.4, a: kozep - ir * (honnan ? 0.95 : 1.25), ir, k: JELZES.sugar, kor: honnan ? 1.9 : 2.5 });
    this.szol('ajto');
  }
  private golyo(by: number): void {
    const { rng } = this.arena;
    const ol = rng.chance(0.5) ? -1 : 1, z = this.celpont().z + rng.range(-0.5, 0.5);
    this.golyok.push({ id: ++this.id, by, k: JELZES.golyo, kor: 0, x: ol * (FEL_X - 0.4), y: 0, z: Math.max(-FEL_Z + 1.1, Math.min(FEL_Z - 1.1, z)), vx: -ol * 8.8, r: 0.85, bent: 0 });
    this.szol('ajto');
  }

  private fujSzel(dt: number): void {
    const { actors, rng } = this.arena;
    if (!this.szel) {
      if (this.bemutato.fut || this.t < this.kovSzel) return;
      this.szel = { id: ++this.id, k: JELZES.szel, ir: rng.chance(0.5) ? 1 : -1 };
      this.szol('puki');
    }
    const w = this.szel, elott = w.k;
    w.k -= dt;
    if (elott > 0 && w.k <= 0) this.szol('suhan');
    if (w.k < -TART.szel) { this.szel = null; this.kovSzel = this.t + rng.range(4.2, 5.6) * (1 - 0.5 * this.veg()); return; }
    if (w.k > 0) return;
    const x = w.ir * 0.66 * SZEL * dt, z = 0.75 * SZEL * dt;
    for (const i of this.elok()) if (actors[i].y > -0.2) { const k = this.szemely[i].fagyott >= 0 ? 0.8 : 1; actors[i].vx += x * k; actors[i].vz += z * k; }
  }

  private pasztaz(dt: number): void {
    const { actors } = this.arena;
    for (const s of this.sugar) {
      const elott = s.k;
      s.k -= dt;
      if (elott > 0.5 && s.k <= 0.5) this.szol('csipp');
      if (s.k > 0) continue;
      if (elott > 0) this.szol('suhan');
      s.a += s.ir * s.kor / TART.sugar * dt;
      const ut = sugarUt(s, this.kockak().map((i) => ({ x: actors[i].x, z: actors[i].z, r: actors[i].radius * 1.05 })));
      for (const i of this.szabadok()) if (actors[i].y < SUGAR_UGRAS && actors[i].y > -0.3 && utTav(ut, actors[i].x, actors[i].z) < actors[i].radius * 0.55 + 0.12) this.megfagy(i);
    }
    this.sugar = this.sugar.filter((s) => s.k > -TART.sugar);
  }

  private gurul(dt: number): void {
    const { actors } = this.arena;
    for (const g of this.golyok) {
      if (g.k > 0) { g.k -= dt; if (g.k <= 0) this.szol('suhan'); continue; }
      g.kor += dt;
      g.r = Math.min(1.3, g.r + 0.4 * dt);
      g.x += g.vx * dt;
      if (g.y < 0 || !this.jeges(g.x, g.z) && Math.abs(g.x) < FEL_X) g.y -= 7 * dt;
      for (const i of this.elok()) {
        const a = actors[i], p = this.szemely[i], d = Math.hypot(a.x - g.x, a.z - g.z);
        if (g.y < -0.5 || d > g.r * 0.9 + a.radius * 0.6 || a.y > g.r * 1.1) continue;
        if (p.fagyott >= 0) {
          // A jégkockát odébb üti, mint egy dákó.
          if (Math.abs(a.vx) < Math.abs(g.vx)) { a.vx = g.vx * 1.8; a.vz += (a.z - g.z) * 5; if (g.by >= 0) { p.lokte = g.by; p.lokve = 3; } this.arena.emit({ type: 'hit', slot: i, cue: 'pukk' }); }
        } else if (p.ved <= 0) {
          this.talal(i, 'ho', 'ho');
          p.golyoban = g.id; g.bent |= 1 << i;
        }
      }
      this.virag = this.virag.filter((v) => Math.hypot(v.x - g.x, v.z - g.z) > g.r + 0.3);
      for (const i of this.maradt()) if (this.szemely[i].golyoban === g.id) { Object.assign(actors[i], { x: g.x, y: Math.max(-1, g.y) + g.r * 0.4, z: g.z, vx: g.vx, vz: 0, vy: 0 }); this.szemely[i].ved = VEDETT; }
    }
    this.golyok = this.golyok.filter((g) => {
      const falnal = g.k <= 0 && Math.sign(g.vx) * g.x > FEL_X - g.r * 0.8, savban = g.y < -1.6;
      if (!falnal && !savban && g.kor < 9) return true;
      this.szol(savban ? 'loccs' : 'puff');
      // A falnál szétesik, és kiköpi, akit fölszedett; a savból a játékos fölülről tér vissza.
      this.szemely.forEach((p, i) => {
        if (p.golyoban !== g.id) return;
        p.golyoban = 0;
        if (this.lives[i] <= 0) return;
        if (savban) { this.vissza(i); return; }
        const a = actors[i];
        a.place(Math.max(-FEL_X + 1, Math.min(FEL_X - 1, g.x)), 0.4, g.z, a.angle);
        a.push(-Math.sign(g.vx) * 6.5, 9, 0, 0.5);
        this.ujBaj(i, 'ho');
        p.ved = a.guard = 1.3;
      });
      return false;
    });
  }

  /** Jégvirág: aki belelép, megfagy. */
  private viragzik(dt: number): void {
    const { actors } = this.arena;
    this.virag = this.virag.filter((v) => {
      v.k -= dt;
      if (v.k < -TART.virag || this.nyitva(lapN(v.x, v.z))) return false;
      if (v.k > 0) return true;
      const ki = this.szabadok().find((i) => actors[i].grounded && this.szemely[i].ved <= 0 && this.szemely[i].immun <= 0 && Math.hypot(actors[i].x - v.x, actors[i].z - v.z) < VIRAG_R);
      if (ki === undefined) return true;
      this.megfagy(ki);
      return false;
    });
  }

  private tasakol(dt: number): void {
    const { actors, emit } = this.arena, f = this.tasak;
    if (!f) return;
    f.t += dt;
    if (f.y > 0 || !this.jeges(f.x, f.z)) { f.vy = Math.max(-10, f.vy - 30 * dt); f.y += f.vy * dt; if (f.y < 0 && f.y > -0.3 && this.jeges(f.x, f.z)) { f.y = 0; f.vy = 0; } }
    if (f.y < -1.4 || f.t > 12) { this.szol('loccs'); this.tasak = null; return; }
    const ki = this.szabadok().filter((i) => Math.hypot(actors[i].x - f.x, actors[i].z - f.z) < actors[i].radius + 0.65 && Math.abs(actors[i].y - f.y) < 1.6)
      .sort((i, j) => Math.hypot(actors[i].x - f.x, actors[i].z - f.z) - Math.hypot(actors[j].x - f.x, actors[j].z - f.z))[0];
    if (ki === undefined) return;
    this.tasak = null;
    if (!this.arena.practice) this.lives[ki] = Math.min(MAXELET, this.lives[ki] + 1);
    emit({ type: 'safe', slot: ki, cue: 'ding' });
  }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): FagyasztoState { return this.kep ??= this.rogzit(); }
  private rogzit(): FagyasztoState {
    const kov = (this.terv.szakasz[this.szakasz] ?? Infinity) - this.t, sz = this.szemely;
    return {
      szakasz: this.szakasz, valt: kov < 3 ? r(kov) : 0,
      godrok: this.godrok.map((g) => ({ id: g.id, n: g.n, k: r(g.k), z: r(g.z) })),
      sugar: this.sugar.map((s) => ({ id: s.id, x: r(s.x), z: r(s.z), a: r3(s.a), ir: s.ir, k: r(s.k) })),
      golyok: this.golyok.map((g) => ({ id: g.id, x: r(g.x), y: r(g.y), z: r(g.z), vx: r(g.vx), r: r(g.r), k: r(g.k), by: g.by, bent: g.bent })),
      virag: this.virag.map((v) => ({ id: v.id, x: r(v.x), z: r(v.z), k: r(v.k) })),
      szel: this.szel && { id: this.szel.id, k: r(this.szel.k), ir: this.szel.ir },
      tasak: this.tasak && { x: r(this.tasak.x), y: r(this.tasak.y), z: r(this.tasak.z) },
      jeg: sz.map((p) => (p.fagyott >= 0 ? r(Math.max(p.tor, clamp01(p.fagyott / FAGYOTT) ** 3)) : p.immun > 0 ? -2 : -1)), derm: sz.map((p) => r(p.derm)), fuj: sz.map((p) => (p.fuj < LEHEL.tolt ? r(p.fuj) : 9)),
      baj: sz.map((p) => p.baj), ota: sz.map((p) => (p.ota < 3 ? r(p.ota) : 9)),
      lanc: { by: this.lanc.by, db: this.lanc.kik.size, t: r(Math.min(9, this.lanc.t)) },
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.t < this.terv.elso ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3 && !this.tasak, bemutato: this.bemutato.allapot(), fagyaszto: this.allapot(),
    };
  }
}
/** A négy oldalszomszéd. */
const szomszed = (n: number): number[] => {
  const o = n % OSZLOP, s = Math.floor(n / OSZLOP);
  return [o > 0 ? n - 1 : -1, o < OSZLOP - 1 ? n + 1 : -1, s > 0 ? n - OSZLOP : -1, s < SOR - 1 ? n + OSZLOP : -1].filter((m) => m >= 0);
};
const r = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
