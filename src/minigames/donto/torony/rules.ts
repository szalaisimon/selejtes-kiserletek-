import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01, smooth } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { ToronyBot } from './bot.ts';
import {
  AGYU, ALAPMERET, CSAP, CSONT, EMELET, FEJ, FEL, FELHO, FORDUL, G, PALYA, PLAFON, REPED, RUGO, SULY, SZEL, TALP, tavol, TEMPO, TETO, UGRAS, VALT,
  type Baj, type Kep, type Loves, type Mod, type Polc, type PolcFajta, type Suly,
} from './state.ts';

/** Bemelegítés: előbb csak kormányozni kell, aztán egyenként minden, ami később számít. Közben a sav áll, és alul végig padló van. */
const LECKEK: readonly Lecke[] = [
  { id: 'pattogas', cim: 'PATTOGÁS', mit: 'Magadtól ugrálsz, csak kormányozz a karral!', mp: 6 },
  { id: 'fej', cim: 'FEJRE PATTANÁS', mit: 'Ess rá valakire: te kilősz, ő leesik!', mp: 5.5 },
  { id: 'zuhanas', cim: 'ZUHANÁS', mit: 'Nyomd meg valaki fölött, és lecsapsz, mint egy kő!', mp: 6 },
  { id: 'polc', cim: 'REPEDŐ POLC', mit: 'Egyetlen pattanást bír ki!', mp: 4 },
  { id: 'rugo', cim: 'RUGÓ', mit: 'Pattanj rá: egészen a tetejéig repít!', mp: 4 },
  { id: 'agyu', cim: 'SAVÁGYÚ', mit: 'Oldalról lő! Ugord át, vagy maradj alatta!', mp: 5 },
];
/** A szakaszok kezdete és a tasakok érkezése, mp, a bemelegítés után. A próba csak a nyugodt első szakaszig megy. */
const ELES = { szakasz: [0, 22, 50], tasak: [9, 20, 32, 42] };
const PROBA = { szakasz: [0, 99, 99], tasak: [6], vege: 15 };
/** A sav szintje: induláskor a kép alatt van, aztán szakaszonként egyre följebb ér. */
const SAV = { be: -2.6, elso: -1.4, masodik: -0.75, ido: 10 };
/** Ennyi mp után nő vissza a letört polc a két első szakaszban: a repedős hamarabb. */
const VISSZA = { szilard: 5, repedo: 3 };
/** A 2. szakaszban járó polc sebessége, rad/mp. */
const JAR = 0.7;
/** Szakaszonként két savágyúlövés közt eltelő idő, az első lövés, és mekkora eséllyel lő mindkét oldal. */
const LOVES = { elso: 6, szunet: [5, 3.7, 3.1], dupla: [0, 0.3, 0.2] };
/** A csúcs helye és mérete létszám szerint. A sav `ido` mp alatt ér föl alatta `sav` magasságig, aztán `vegso`-ig kúszik. */
const CSUCS = { y: EMELET, sav: 0.6, ido: 20, vegso: 4.1, /** Ennyi mp-nél ér föl a végső szintre: így egy meccs sem húzódhat el. */ vegido: 75, w: [0, 0, 5.4, 6, 6.8, 7.6, 8.2] };
/** A csúcson ennyi mp után letörik egy-egy darab, és ennyi marad belőle. */
const TORIK = { mp: [9, 17, 25, 33], marad: [0.78, 0.58, 0.42, 0.3] };
/** A csúcs alatt lassan ide-oda járó polc: akit leütnek, annak ez az esélye. */
const JARO = { w: 3.2, ki: 4.4, v: 0.55 };
const VEDETT = 1.35, /** Ennél közelebb egymás mellett puhán széttolják egymást. */ TOL = 1.15;
/** A kieső ennyi mp-enként dobhat, és minden további kieső ennyivel lassítja. */
const BOSSZU = { alap: 7, tobb: 3 };

/** Ami a sav előtt utoljára történt vele: a méréshez. */
type Ok = 'fejre' | 'zuhanas' | 'melle' | 'polc' | 'suly' | 'agyu';
interface Szemely {
  ved: number; baj: Baj; ota: number; bosszu: number; esett: number | null; bot: ToronyBot;
  mod: Mod; /** A mostani mód óta eltelt idő. */ mt: number; /** Ennyi mp-e pattant utoljára polcon. */ pat: number;
  /** Becsapódás: ennyi ideig áll az idő számára. */ megall: number;
  /** Ekkora sebességgel indul el a polcról. */ rug: number;
  /** Még ennyi polcon esik át, melyiken esett át utoljára, és ennyi ideig nem eshetnek rá újra. */ at: number; atment: number; szunet: number;
  /** Ebben a levegőben már lecsapott. */ csapott: boolean; /** Korán nyomta meg: ennyi ideig még él a szándéka. */ kert: number;
  ok: Ok | null; okt: number;
}
interface P extends Polc { v: number; /** A csúcs alatt ide-oda jár. */ jar?: number; /** Hányadik polca a küzdőtérnek. */ hely?: number }

/** Átlagos bot. */
const BOTOK: Ugyesseg = { react: 0.35, slip: 0.3, daze: 0.2 };

/** Savtorony: mindenki magától pattog a nagy küzdőtéren, egymás fejére ugrik, és kerülgeti a savágyúkat. */
export class Torony implements Rules<DontoState> {
  /** Amíg fut, a meccs órája és a sav áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private readonly helyek: number[];
  private szakasz: 1 | 2 | 3 = 1;
  private polcok: P[] = [];
  /** A bemelegítés padlója. Amíg van, a küzdőtér még nem áll készen. */
  private padlo: P | null = null;
  /** Letört polcok: melyik, és mennyi mp múlva nő vissza. */
  private vissza: { hely: number; k: number }[] = [];
  private lovesek: (Loves & { volt: Set<number> })[] = [];
  private kovLoves = LOVES.elso;
  private oldal: -1 | 1;
  private jarK = 0;
  private sav = SAV.be;
  private csucs: P | null = null;
  private csucsW = 0;
  private tort = 0;
  private rugok: { id: number; p: number; u: number; k: number }[] = [];
  private sulyok: (Suly & { volt: Set<number> })[] = [];
  private tasak: { p: number; u: number } | null = null;
  private tasakDb = 0;
  private id = 0;
  private talalt = new Set<number>();
  private kep: Kep | null = null;
  /** Ami miatt az életek elvesztek: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, bantos = true) {
    const { actors, rng, playing } = arena;
    this.terv = arena.practice ? PROBA : ELES;
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    this.szemely = actors.map((_, i) => ({
      ved: 0, baj: '', ota: 9, bosszu: 2.5, esett: this.lives[i] < 0 ? null : Infinity, bot: new ToronyBot(arena, i, ugyes, bantos),
      mod: 1, mt: 0, pat: 9, megall: 0, rug: UGRAS.polc, at: 0, atment: -1, szunet: 0, csapott: false, kert: 0, ok: null, okt: 9,
    }));
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    // Egymás után indulnak, mint a pattogó kukorica.
    rng.shuffle(sor).forEach((i, n) => { this.szemely[i].mt = -0.25 - 0.9 * n / sor.length; });
    this.oldal = rng.chance(0.5) ? 1 : -1;
    // A bemelegítés alatt lent végig padló van, a repedő polcok csak a saját leckéjükben jönnek elő.
    this.padlo = this.polc(0, 0, FEL * 2, 0);
    PALYA.forEach((p, n) => { if (p.y && !p.f) this.rak(n); });
  }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  get tension(): number { return this.win.length ? 0.08 : Math.min(1, 0.3 + this.t / 95); }

  spawn(i: number): { x: number; z: number; angle: number } {
    // Felváltva a két alsó polcra, középről kifelé.
    const n = Math.max(0, this.helyek[i]), o = n % 2 ? 1 : -1;
    return { x: o * (4.75 + ((n >> 1) - 1) * 1.65), z: 0, angle: 0 };
  }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'dash', label: 'ZUHANÁS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'TÖLTŐDIK...' : 'DOBJ BE NEKIK VALAMIT!',
      buttons: [{ action: 'left', label: 'RUGÓ' }, { action: 'right', label: 'SÚLY' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      if (action === 'left') this.rugoz(); else this.sulyoz();
      return;
    }
    if (action === 'dash' && p.mod < 2) p.kert = 0.22;
  }

  bot(i: number, dt: number): void {
    const { arena } = this;
    arena.steer(i, 0, 0);
    if (this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.8)) this.press(i, arena.rng.chance(0.4) ? 'left' : 'right'); return; }
    if (this.szemely[i].mod === 4) return;
    const l = this.bemutato.lecke?.id;
    this.szemely[i].bot.step(this.allapot(), this.lives, dt, () => this.press(i, 'dash'), l === 'zuhanas' || !this.bemutato.fut, l === 'fej' || l === 'zuhanas', this.szemely[i].csapott);
  }

  /** Aki még játszik, és nem a savban van éppen. */
  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 && this.szemely[i].mod < 4 ? [i] : [])); }
  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }
  private get meret(): number { return this.arena.actors[0].mods.size / ALAPMERET; }

  /** A bemelegítés egy lépése: leckénként egyetlen új dolog. Ami közben eltört, az a lecke végén újranő. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), id = this.bemutato.lecke?.id;
    if (uj || vege || !this.bemutato.lecke) {
      this.rugok = []; this.lovesek = []; this.lott = 0;
      for (const p of this.polcok) { if (p.f === 1 && p.k >= 0) p.k = -0.001; if (p.f === 3) p.f = 0; }
      PALYA.forEach((p, n) => { if (p.y && !p.f) this.potol(n); });
      if (uj) this.szol('ding');
      if (id === 'rugo' && this.padlo) for (const u of [-4.5, 0, 4.5]) this.rugoz(this.padlo, u);
    }
    // A repedő polcok a lecke alatt újra meg újra visszanőnek, hogy mindenki kipróbálhassa.
    const { ota } = this.bemutato;
    if (id === 'polc' && Math.floor(ota / 1.4) !== Math.floor((ota - dt) / 1.4)) PALYA.forEach((p, n) => { if (p.f) this.potol(n); });
    // Egy lövés balról, egy jobbról, a padló fölött.
    if (id === 'agyu' && ota > [0.4, 2.2, 99][this.lott]) { this.lo(this.lott ? 1 : -1, 0); this.lott++; }
    if (vege) { this.keszul(); for (const i of this.maradt()) if (this.szemely[i].mod !== 4) this.szemely[i].ved = VEDETT; }
  }
  private lott = 0;
  private potol(hely: number): void { if (!this.polcok.some((p) => p.k >= 0 && p.hely === hely)) this.rak(hely); }
  /** A bemelegítés padlója eltűnik, és kész a küzdőtér. Ha a bemelegítés kimaradt, még a visszaszámlálás alatt, hogy senki alól se tűnjön el semmi. */
  private keszul(): void {
    const { padlo } = this;
    if (!padlo) return;
    this.padlo = null; this.rugok = []; this.lovesek = [];
    this.polcok = this.polcok.filter((p) => p !== padlo);
    PALYA.forEach((_, n) => this.potol(n));
    // A két alsó polc külső végén egy-egy állandó rugó: onnan egy ugrás a teteje.
    for (const p of this.polcok) if (!p.y && p.k === 0) this.rugok.push({ id: ++this.id, p: p.id, u: Math.sign(p.x) * 1.7, k: RUGO.kesz });
  }

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else { this.bemutato.lep(dt); }
    if (!this.bemutato.fut) { this.keszul(); this.t += dt; }
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol();
    // A szakaszváltást három szívdobbanás előzi meg.
    const v = this.valtIg();
    if (!this.bemutato.fut && v < VALT && Math.ceil(v) !== Math.ceil(v + dt)) this.szol('dobb');
    this.emelkedik();
    this.polcol(dt);
    this.mozog(dt);
    this.eszkozok(dt);
    this.agyuz(dt);
    this.tasakol();
    this.levon();
    if (this.arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé ül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // --------------------------------------------------------------- a küzdőtér

  private polc(x: number, y: number, w: number, f: PolcFajta): P {
    const p: P = { id: ++this.id, x, y, w, f, k: 0, v: 0 };
    this.polcok.push(p);
    return p;
  }

  /** A küzdőtér `hely`-edik polca, a mostani szakasz méretében. */
  private rak(hely: number): P { const p = PALYA[hely], q = this.polc(p.x, p.y, this.szakasz > 1 ? p.w2 : p.w, p.f); q.hely = hely; return q; }

  private szakaszol(): void {
    const { szakasz } = this.terv;
    if (this.szakasz === 1 && this.t >= szakasz[1]) {
      // A polcok két vége letörik, és a középső elindul.
      this.szakasz = 2;
      for (const p of this.polcok) {
        if (p.k < 0 || p.hely === undefined) continue;
        const { w2 } = PALYA[p.hely], darab = (p.w - w2) / 2;
        if (darab > 0.1) for (const o of [-1, 1]) { const d = this.polc(p.x + o * (w2 + darab) / 2, p.y, Math.max(0.35, darab), 0); d.k = -0.01; d.v = this.arena.rng.range(0, 1.5); }
        p.w = Math.min(p.w, w2);
        for (const f of this.rugok) if (f.p === p.id) f.u = Math.max(-w2 / 2 + 0.7, Math.min(w2 / 2 - 0.7, f.u));
      }
      this.szol('ajto');
    }
    if (this.szakasz === 2 && this.t >= szakasz[2]) {
      this.szakasz = 3;
      // Minden lezuhan, csak a középső polc marad: az lesz a csúcs, alatta egy lassan járó polc.
      this.polcok = this.polcok.filter((p) => p.hely !== 2);
      for (const p of this.polcok) if (p.k >= 0) p.k = p.y > CSUCS.y ? 0.05 : 0.45;
      this.csucsW = CSUCS.w[Math.max(2, this.maradt().length)];
      this.csucs = this.polc(0, CSUCS.y, this.csucsW, 2);
      this.polc(0, CSUCS.y - EMELET, JARO.w, 0).jar = 0;
      this.rugok = []; this.tasak = null; this.vissza = [];
      this.szol('ajto');
    }
  }

  /** Csak a sav mozdul: a küzdőtér egy helyben marad. */
  private emelkedik(): void {
    const { szakasz } = this.terv, mp = this.t - szakasz[2];
    if (this.bemutato.fut) this.sav = SAV.be;
    else if (this.csucs) this.sav = SAV.masodik + (CSUCS.sav - SAV.masodik) * smooth(mp / CSUCS.ido) + (CSUCS.vegso - CSUCS.sav) * clamp01((mp - 25) / (CSUCS.vegido - 25)) ** 1.5;
    else this.sav = SAV.be + (SAV.elso - SAV.be) * smooth(this.t / SAV.ido) + (SAV.masodik - SAV.elso) * smooth((this.t - szakasz[1]) / (szakasz[2] - szakasz[1]));
  }

  private keres(id: number): P | undefined { return this.polcok.find((p) => p.id === id); }

  private polcol(dt: number): void {
    // Ami letört, pár mp múlva visszanő, így a küzdőtér sosem ürül ki.
    for (const v of this.vissza) if ((v.k -= dt) <= 0 && this.szakasz < 3) this.potol(v.hely);
    this.vissza = this.vissza.filter((v) => v.k > 0);
    // A középső polc a 2. szakaszban jár, és a végére visszatér középre: ott lesz a csúcs.
    if (this.szakasz === 2) this.jarK += dt * JAR;
    for (const p of this.polcok) {
      const ki = p.hely === undefined || p.k ? 0 : PALYA[p.hely].jar ?? 0;
      if (ki) p.x = ki * Math.sin(this.jarK) * clamp01((this.terv.szakasz[2] - this.t) / 3);
      if (p.k < 0 && !p.v && p.hely !== undefined && this.szakasz < 3 && !this.bemutato.fut && !this.vissza.some((v) => v.hely === p.hely)) this.vissza.push({ hely: p.hely, k: p.f === 1 ? VISSZA.repedo : VISSZA.szilard });
      if (p.jar !== undefined && p.k >= 0) { p.jar += dt * JARO.v; p.x = JARO.ki * Math.sin(p.jar); }
      if (p.k < 0) { p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt; continue; }
      if (p.k > 0 && (p.k -= dt) <= 0) { p.k = -0.001; if (this.szakasz < 3 || p.f === 1) this.szol('tikk'); }
    }
    this.polcok = this.polcok.filter((p) => p.y > this.sav - 1.1);
    const c = this.csucs;
    if (c && this.tort < TORIK.mp.length && this.t - this.terv.szakasz[2] >= TORIK.mp[this.tort]) {
      // Mindkét végéből letörik egy darab, és a savba esik.
      const uj = this.csucsW * TORIK.marad[this.tort++], darab = (c.w - uj) / 2;
      for (const o of [-1, 1]) { const d = this.polc(o * (uj + darab) / 2, c.y, Math.max(0.35, darab), 2); d.k = -0.01; }
      c.w = uj;
      this.szol('ajto');
    }
  }

  /** Rácsaptak: az ép polc megreped, a megrepedt letörik, és pár mp múlva visszanő. Három szilárd polc mindig marad. */
  private repeszt(p: P): void {
    if (p.f === 1) { p.k = p.k || 0.06; return; }
    if (p.f === 0) p.f = 3;
    else if (p.f === 3 && p.k === 0 && p.hely !== undefined && this.polcok.filter((q) => q !== p && q.k === 0 && (q.f === 0 || q.f === 3)).length >= 3) p.k = 0.04;
  }

  // --------------------------------------------------------------- a játékosok

  private modba(i: number, mod: Mod): void { const p = this.szemely[i]; p.mod = mod; p.mt = 0; }

  private mozog(dt: number): void {
    const { actors } = this.arena;
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.bosszu = Math.max(0, p.bosszu - dt);
      if (n < 0) return;
      p.ota += dt; p.pat += dt; p.okt += dt;
      if (n === 0 && p.mod !== 4) { a.place(...this.felhon(i)); return; }
      if (p.megall > 0) { p.megall -= dt; a.freeze = 0.01; return; }
      a.freeze = 0;
      p.ved = Math.max(0, p.ved - dt); p.szunet = Math.max(0, p.szunet - dt); p.kert = Math.max(0, p.kert - dt); p.mt += dt;
      a.z = a.vz = 0;
      if (p.mod === 4) this.savban(i); else this.lep(i, dt);
    });
    // Az első leckében mindenki csak a karral ismerkedik: egymáson átmennek.
    if (this.bemutato.lecke?.id !== 'pattogas') this.talalkoznak(dt);
  }

  private lep(i: number, dt: number): void {
    const { actors, stickX } = { actors: this.arena.actors, stickX: this.arena.stick(i).x }, p = this.szemely[i], a = actors[i];
    // Kis holtjáték, aztán gyorsan a teljes sebesség: ujjal is könnyen elérhető a széle.
    const x = Math.abs(stickX) < 0.1 ? 0 : Math.sign(stickX) * Math.min(1, Math.abs(stickX) * 1.3), lapos = (p.baj === 'fej' || p.baj === 'nyom' || p.baj === 'suly' || p.baj === 'agyu') && p.ota < 0.4;
    a.angle = x ? Math.sign(x) * Math.min(1.1, 0.4 + Math.abs(x) * 0.7) : 0;
    if (p.mod === 1) {
      // Összenyomódva: egy pillanat, és már lő is ki.
      a.vx += (x * TEMPO - a.vx) * (1 - Math.exp(-FORDUL * dt));
      a.x += a.vx * 0.4 * dt; this.fal(i);
      if (a.y < this.sav - 0.25) { this.savba(i); return; }
      if (p.mt < TALP) return;
      this.modba(i, 0);
      a.vy = p.rug; a.grounded = false; p.csapott = false;
    }
    // Aki lecsap, az lemond a védettségéről; közvetlenül a kilövés után viszont még nem lehet véletlenül eldobni.
    if (p.mod === 0 && p.kert > 0 && !p.csapott && p.pat > 0.14 && !p.at && (p.baj !== 'gejzir' || p.ota > 0.8)) { p.ved = 0; this.modba(i, 2); p.csapott = true; p.kert = 0; a.vy = 0; this.szol('suhan'); }
    if (p.mod === 2) {
      // Megáll a levegőben, és közben magától ráfordul arra, aki alatta van.
      const c = this.celpont(i);
      a.vx = c === null ? x * 2 : Math.max(-14, Math.min(14, (c - a.x) / Math.max(0.03, CSAP.elo - p.mt)));
      a.vy = 1.5; a.x += a.vx * dt; a.y += a.vy * dt; this.fal(i);
      if (p.mt >= CSAP.elo) { this.modba(i, 3); a.vy = -CSAP.v; }
      return;
    }
    if (p.mod === 3) { a.vx = x * 2.5; a.vy = -CSAP.v; } else {
      a.vx += (x * TEMPO * (lapos ? 0.45 : 1) - a.vx) * (1 - Math.exp(-FORDUL * dt));
      a.vy = Math.max(-21, a.vy - G * dt);
      // A kép teteje fölé senki sem repül ki: puhán megáll.
      if (a.y > PLAFON - 1.2 && a.vy > 0) a.vy *= Math.exp(-9 * dt * clamp01((a.y - PLAFON + 1.2) / 1.2));
      if (a.y > PLAFON && a.vy > 0) a.vy = 0;
    }
    a.x += a.vx * dt;
    this.fal(i);
    const elott = a.y;
    a.y += a.vy * dt;
    if (a.vy <= 0) this.erkezik(i, elott);
    if (a.vy <= 0 && a.y < this.sav - 0.25) this.savba(i);
  }
  /** A két szélső oszlop rugós: visszapattan róluk. */
  private fal(i: number): void {
    const a = this.arena.actors[i], szel = FEL - 0.35;
    if (Math.abs(a.x) <= szel) return;
    const o = Math.sign(a.x);
    a.x = o * szel;
    if (a.vx * o > 0) a.vx = -o * Math.max(4.5, Math.abs(a.vx) * 0.75);
  }
  /** Aki alatta van, és köztük nincs polc: annak a helye. */
  private celpont(i: number): number | null {
    const { actors } = this.arena, a = actors[i];
    let c: number | null = null, d = CSAP.cel * this.meret;
    for (const j of this.elok()) {
      const b = actors[j];
      if (j === i || this.szemely[j].ved > 0 || b.y > a.y - 0.8 || Math.abs(b.x - a.x) > d || this.polcok.some((p) => p.k >= 0 && p.y > b.y + 0.4 && p.y < a.y && tavol(p, b.x) < SZEL)) continue;
      c = b.x; d = Math.abs(b.x - a.x);
    }
    return c;
  }

  /** Leért egy polcra: fölpattan róla, átesik rajta, vagy beleveri magát. */
  private erkezik(i: number, elott: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    const itt = this.polcok.filter((q) => q.k >= 0 && q.id !== p.atment && q.y <= elott + 0.03 && q.y >= a.y && tavol(q, a.x) < SZEL).sort((q, r) => r.y - q.y)[0];
    if (!itt) return;
    // A két alsó polc megfogja, akit fentről értek: onnan csak a ZUHANÁS nyom a savba.
    if (p.at > 0 && itt.hely !== undefined && !PALYA[itt.hely].y && p.ok !== 'zuhanas') p.at = 0;
    if (p.at > 0) { p.at--; p.atment = itt.id; this.arena.emit({ type: 'drop', slot: i }); return; }
    const csap = p.mod === 3, rugo = this.rugok.find((r) => r.p === itt.id && Math.abs(itt.x + r.u - a.x) < RUGO.r + 0.35);
    a.y = itt.y; a.grounded = true; a.vy = 0; p.pat = 0; p.atment = -1;
    // Akit a gejzír hozott, az az első talajfogás után még kap egy lélegzetnyi időt.
    if (p.ved > 0) p.ved = Math.max(p.ved, 1);
    // Két pattanás sosem egészen egyforma: különben akik együtt indulnak, örökké egy magasságban ugrálnának.
    p.rug = UGRAS.polc * this.arena.rng.range(0.97, 1.04);
    this.modba(i, 1);
    if (rugo) {
      rugo.k = 0; p.rug = UGRAS.rugo; this.ujBaj(i, 'rugo');
      this.arena.emit({ type: 'safe', slot: i, cue: 'hopp' });
    } else if (csap) {
      // Aki mellé csap, az beleveri magát: a következő pattanása nem ér föl a fölötte lévő szintre.
      p.megall = 0.08; p.rug *= 0.8; this.repeszt(itt);
      p.ok = 'melle'; p.okt = 0;
      this.arena.emit({ type: 'land', slot: i, cue: 'puff' });
    } else this.arena.emit({ type: 'land', slot: i });
    if (itt.f === 1 && !itt.k) { itt.k = REPED; p.ok = 'polc'; p.okt = 0; }
  }

  /** Fejre pattanás és ZUHANÁS. Aki oldalról ér a másikhoz, azt csak puhán tolja. */
  private talalkoznak(dt: number): void {
    const { actors } = this.arena, jo = this.elok(), k = this.meret;
    for (const [n, x] of jo.entries()) for (const y of jo.slice(n + 1)) {
      const [i, j] = actors[x].y >= actors[y].y ? [x, y] : [y, x], a = actors[i], b = actors[j], p = this.szemely[i], q = this.szemely[j], dx = b.x - a.x, dy = a.y - b.y;
      if (dy > b.height || p.mod === 4 || q.mod === 4) continue;
      const csap = p.mod === 3;
      if (q.ved <= 0 && q.szunet <= 0 && Math.abs(dx) < (csap ? CSAP.x : FEJ.x) * k && dy > b.height * (csap ? 0.1 : 0.42) && a.vy < 0 && a.vy - b.vy < -3 && p.megall <= 0 && !p.at) { this.raesik(i, j, csap); continue; }
      if (p.ved > 0 || q.ved > 0 || Math.abs(dx) > TOL * k || p.mod > 1 || q.mod > 1) continue;
      const el = (TOL * k - Math.abs(dx)) * 8 * dt * (dx < 0 ? 1 : -1);
      a.x += el; b.x -= el; this.fal(i); this.fal(j);
    }
  }
  private raesik(i: number, j: number, csap: boolean): void {
    const { actors, emit } = this.arena, a = actors[i], b = actors[j], p = this.szemely[i];
    // Fölül: nagyot pattan, és újra lecsaphat.
    a.y = Math.max(a.y, b.y + b.height * 0.6); a.vy = csap ? UGRAS.talalat : UGRAS.fej; a.grounded = false; p.csapott = false; p.pat = 0.1;
    this.modba(i, 0);
    this.ujBaj(i, 'kilo');
    p.megall = csap ? 0.1 : 0.045;
    this.lenyom(j, csap ? 2 : 1, csap ? 'nyom' : 'fej', csap ? 'zuhanas' : 'fejre');
    emit({ type: 'hit', slot: j, by: i, cue: csap ? 'pukk' : 'hopp' });
  }
  /** Összelapul, és ennyi polcon esik át. */
  private lenyom(j: number, db: number, baj: Baj, ok: Ok): void {
    const b = this.arena.actors[j], q = this.szemely[j];
    this.modba(j, 0);
    b.grounded = false; b.vy = db > 1 ? -17 : -9; b.vx *= 0.3;
    q.at = db; q.atment = -1; q.szunet = FEJ.szunet; q.megall = db > 1 ? 0.1 : 0.045; q.ok = ok; q.okt = 0;
    this.ujBaj(j, baj);
  }
  private felhon(i: number): [number, number, number] {
    const n = this.lives.map((_, k) => k).filter((k) => this.szemely[k].esett !== null).indexOf(i), o = n % 2 ? 1 : -1;
    return [o * (FELHO.x + (n >> 1) % 2 * FELHO.koz), FELHO.y, 0];
  }

  // ------------------------------------------------------------------- a sav

  private savba(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    // A védettség a többiektől véd: aki a gejzírből vissza is esik, mert nem talált polcot, az újra veszít egyet.
    if (p.ved <= 0 || (p.baj === 'gejzir' && p.ota > 0.5)) this.talal(i, p.okt < 3 && p.ok ? p.ok : 'sav');
    else this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' });
    this.ujBaj(i, 'csont');
    this.modba(i, 4);
    p.at = 0; p.atment = -1; p.csapott = false; p.kert = 0;
    a.vx = a.vy = 0; a.grounded = false;
  }
  /** A csontváz integet, aztán a gejzír kilövi, és a levegőben már ő kormányoz. */
  private savban(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    a.y = this.sav - 0.6;
    if (p.mt < CSONT) return;
    this.modba(i, 0);
    if (!this.lives[i]) { a.place(...this.felhon(i)); return; }
    a.vy = UGRAS.gejzir + this.arena.rng.range(-1, 1); p.ved = VEDETT; p.ok = null; p.pat = 0.1;
    this.ujBaj(i, 'gejzir');
    this.szol('suhan');
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz. */
  private talal(i: number, mi: string): void {
    if (this.talalt.has(i)) return;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[mi] = (this.elvitt[mi] ?? 0) + 1;
    this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice && !this.bemutato.fut) {
      for (const i of talalt) this.lives[i]--;
      if (!this.maradt().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) { this.szemely[i].esett = this.t; arena.emit({ type: 'out', slot: i, cue: 'ki' }); }
      const elok = this.maradt();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        award(arena, beaten(this.szemely.map((p) => p.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a sav visszahúzódik, a győztes a legfelső polcra kerül. */
  private lecseng(dt: number): void {
    const { actors } = this.arena;
    this.rugok = []; this.sulyok = []; this.lovesek = []; this.tasak = null;
    this.sav += ((this.csucs ? -0.4 : -1.6) - this.sav) * (1 - Math.exp(-1.5 * dt));
    for (const p of this.polcok) { if (p.k > 0) p.k = 0; if (p.k < 0) { p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt; } }
    this.polcok = this.polcok.filter((p) => p.y > this.sav - 1.2);
    const hely = this.csucs ?? this.polcok.filter((p) => p.k === 0).sort((a, b) => Math.abs(a.y - EMELET) - Math.abs(b.y - EMELET))[0];
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ota += dt; p.mt += dt; p.pat += dt; p.ved = 0;
      if (n < 0) return;
      if (n === 0) { if (p.mod !== 4 || p.mt > CSONT) { p.mod = 0; a.place(...this.felhon(i)); } return; }
      if (!this.win.length) return;
      // A győztes fölülről pottyan a csúcsra, és ott ünnepel.
      if (p.mod !== 1 && (p.mod || a.y < (hely?.y ?? 0) || Math.abs(a.x - (hely?.x ?? 0)) > 0.1)) { if (hely) a.place(hely.x, Math.max(a.y, hely.y + 2.5), 0); a.vy = 0; }
      p.mod = 0; a.freeze = 0; a.vx = 0; a.angle = 0;
      const fold = hely?.y ?? 0;
      a.vy -= G * dt; a.y += a.vy * dt; a.grounded = a.y <= fold;
      if (a.grounded) { a.y = fold; a.vy = 0; p.mod = 1; }
    });
  }

  // -------------------------------------------------- rugó, súly, tasak

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** Új rugó: a kieső valamelyik élő játékos közelébe teszi. */
  private rugoz(p?: P, u?: number): void {
    const { rng, actors } = this.arena;
    if (!p) {
      const c = rng.pick(this.elok().length ? this.elok() : [0]), jo = this.polcok.filter((q) => q.k === 0 && q.f !== 1 && q.y > this.sav + 0.8 && q.y < PLAFON && !this.rugok.some((r) => r.p === q.id));
      p = jo.sort((a, b) => Math.hypot(tavol(a, actors[c].x), a.y - actors[c].y) - Math.hypot(tavol(b, actors[c].x), b.y - actors[c].y))[0];
      if (!p) return;
      const szel = Math.max(0, p.w / 2 - 1);
      u = Math.max(-szel, Math.min(szel, actors[c].x - p.x));
    }
    this.rugok.push({ id: ++this.id, p: p.id, u: u ?? 0, k: RUGO.jelzes });
    if (!this.bemutato.fut) this.szol('csipp');
  }
  /** Súly a legmagasabban lévő fölé. Mindenen átesik, ami az útjába kerül. */
  private sulyoz(): void {
    const { actors, rng } = this.arena, i = this.elok().sort((a, b) => actors[b].y - actors[a].y)[0];
    if (i === undefined || this.sulyok.length > 1) return;
    this.sulyok.push({ id: ++this.id, x: Math.max(1 - FEL, Math.min(FEL - 1, actors[i].x + rng.range(-1, 1))), y: TETO - 0.6, k: SULY.jelzes, volt: new Set() });
    this.szol('csipp');
  }

  private eszkozok(dt: number): void {
    const { actors, emit } = this.arena;
    for (const r of this.rugok) if (r.k > RUGO.kesz) r.k = Math.max(RUGO.kesz, r.k - dt); else if (r.k <= 0 && (r.k -= dt) < -RUGO.vissza) r.k = RUGO.kesz;
    this.rugok = this.rugok.filter((r) => { const p = this.keres(r.p); return p && p.k >= 0 && p.y > this.sav - 0.3; });
    for (const s of this.sulyok) {
      const elott = s.k;
      s.k -= dt;
      if (s.k > 0) continue;
      if (elott > 0) this.szol('suhan');
      const y = s.y;
      s.y -= SULY.v * dt;
      for (const p of this.polcok) if (p.k >= 0 && p.y <= y && p.y > s.y && tavol(p, s.x) < 0.4) { this.repeszt(p); this.szol('puff'); }
      for (const i of this.elok()) {
        const a = actors[i], q = this.szemely[i];
        if (s.volt.has(i) || q.ved > 0 || Math.abs(a.x - s.x) > SULY.r + 0.35 || s.y > a.y + a.height || s.y < a.y - 0.3) continue;
        s.volt.add(i);
        this.lenyom(i, 1, 'suly', 'suly');
        emit({ type: 'hit', slot: i, cue: 'pukk' });
      }
      if (s.y < this.sav && y >= this.sav) this.szol('loccs');
    }
    this.sulyok = this.sulyok.filter((s) => s.y > this.sav - 1.5);
  }

  /** A savágyúk: felváltva a két oldalról, többnyire oda, ahol a legtöbben vannak. */
  private agyuz(dt: number): void {
    const { actors, emit, rng } = this.arena, n = this.szakasz - 1;
    if (!this.bemutato.fut && this.t >= this.kovLoves) {
      this.kovLoves = this.t + LOVES.szunet[n];
      const elok = this.elok(), szintek = n === 2 ? [CSUCS.y] : [0, EMELET, EMELET * 2];
      const suly = szintek.map((y) => elok.filter((i) => Math.abs(actors[i].y - y - 1.2) < 1.8).length), sor = rng.shuffle([...szintek.keys()]).sort((a, b) => suly[b] - suly[a]);
      const cel = rng.chance(0.65) ? sor[0] : rng.int(0, sor.length - 1);
      this.oldal = this.oldal > 0 ? -1 : 1;
      this.lo(this.oldal, szintek[cel]);
      // Két ágyú sosem ugyanarra a szintre lő: valahol mindig nyugalom van.
      if (szintek.length > 1 && rng.chance(LOVES.dupla[n])) this.lo(this.oldal > 0 ? -1 : 1, szintek[sor.find((k) => k !== cel)!]);
    }
    for (const g of this.lovesek) {
      const elott = g.k;
      g.k -= dt;
      if (g.k > 0) continue;
      if (elott > 0) this.arena.emit({ type: 'cue', slot: -1, cue: 'pukk' });
      g.x -= g.o * AGYU.v * dt;
      for (const i of this.elok()) {
        const a = actors[i], q = this.szemely[i];
        if (g.volt.has(i) || q.ved > 0 || Math.abs(a.x - g.x) > AGYU.r + 0.35 * this.meret || g.y < a.y - AGYU.r + 0.1 || g.y > a.y + a.height + AGYU.r - 0.1) continue;
        g.volt.add(i);
        // Összelapítja és nagyot lök rajta: élet csak akkor jár érte, ha a savba is beleesik.
        this.lenyom(i, 0, 'agyu', 'agyu');
        a.vx = -g.o * 11;
        emit({ type: 'hit', slot: i, cue: 'loccs' });
      }
    }
    this.lovesek = this.lovesek.filter((g) => Math.abs(g.x) < FEL + 0.6);
  }
  private lo(o: -1 | 1, szint: number): void {
    this.lovesek.push({ id: ++this.id, o, y: szint + AGYU.fel, k: AGYU.jelzes, x: o * (FEL - 0.3), volt: new Set() });
    this.szol('csipp');
  }

  private tasakol(): void {
    const { actors, emit, rng } = this.arena;
    if (this.tasakDb < this.terv.tasak.length && this.t >= this.terv.tasak[this.tasakDb] && !this.bemutato.fut) {
      this.tasakDb++;
      const p = this.polcok.filter((q) => q.k === 0 && q.f !== 1 && q.y > this.sav + 1).sort((a, b) => a.y - b.y)[0];
      if (p && this.szakasz < 3) { this.tasak = { p: p.id, u: rng.range(-0.3, 0.3) * p.w }; this.szol('ding'); }
    }
    const f = this.tasak, p = f && this.keres(f.p);
    if (!f) return;
    if (!p || p.k < 0 || p.y < this.sav - 0.5) { this.tasak = null; return; }
    const x = p.x + f.u, i = this.elok().find((j) => Math.abs(actors[j].x - x) < 1.05 && actors[j].y < p.y + 1.5 && actors[j].y > p.y - 0.1);
    if (i === undefined) return;
    if (!this.arena.practice) this.lives[i] = Math.min(MAXELET, this.lives[i] + 1);
    this.tasak = null;
    emit({ type: 'safe', slot: i, cue: 'ding' });
  }

  // ----------------------------------------------------------------- az állapot

  private allapot(): Kep { if (this.padlo && !this.bemutato.fut) { this.keszul(); this.kep = null; } return (this.kep ??= this.rogzit()); }
  /** Ennyi mp múlva törik le valami. */
  private valtIg(): number { return (this.szakasz < 3 ? this.terv.szakasz[this.szakasz] : this.terv.szakasz[2] + (TORIK.mp[this.tort] ?? Infinity)) - this.t; }
  private rogzit(): Kep {
    const v = this.valtIg(), tas = this.tasak, tp = tas && this.keres(tas.p);
    return {
      szakasz: this.szakasz, valt: !this.bemutato.fut && v < VALT && v > 0 ? r(v) : 0, sav: r(this.sav),
      polcok: this.polcok.filter((p) => p.y < TETO + 0.6).map((p) => ({ id: p.id, x: r(p.x), y: r(p.y), w: r(p.w), f: p.f, k: r(p.k) })),
      rugok: this.rugok.flatMap((f) => { const p = this.keres(f.p); return p && p.y < TETO + 0.6 ? [{ id: f.id, x: r(p.x + f.u), y: r(p.y), k: r(f.k) }] : []; }),
      sulyok: this.sulyok.map((s) => ({ id: s.id, x: r(s.x), y: r(s.y), k: r(s.k) })),
      lovesek: this.lovesek.map((g) => ({ id: g.id, o: g.o, y: r(g.y), k: r(g.k), x: r(g.x) })),
      tasak: tas && tp ? { x: r(tp.x + tas.u), y: r(tp.y) } : null,
      moz: this.szemely.map((p) => [p.mod, r(Math.min(9, p.pat))]), baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))),
    };
  }
  state(): DontoState {
    const kep = this.allapot(), lecke = this.bemutato.lecke?.id;
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.bemutato.fut && lecke === 'pattogas' && this.bemutato.ota < 0.1 ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3, bemutato: this.bemutato.allapot(), torony: { ...kep, polcok: kep.polcok.map((p) => [p.id, p.x, p.y, p.w, p.f, p.k]) },
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
