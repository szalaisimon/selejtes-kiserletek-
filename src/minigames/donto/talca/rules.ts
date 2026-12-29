import { aimAssist } from '../../../game/aim.ts';
import type { Block, Level } from '../../../game/level.ts';
import { collideActors } from '../../../game/contact.ts';
import type { Controls } from '../../../shared/modes.ts';
import type { Action } from '../../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { TalcaBot } from './bot.ts';
import {
  BOMBA_R, CSONT, ERKELY, FEL_HOSSZ, FEL_KOZEP, FEL_X, FEL_Z, felszin, GOLYO_R, JELZES, melyik, RAGACS_R, RAZKODIK, RES, ROBBAN, RUGO_R, SODOR, ZSINOR,
  type Baj, type Bomba, type Folt, type Golyo, type Lap, type TalcaState,
} from './state.ts';

export type Csapda = 'golyo' | 'bomba' | 'rugo' | 'ragacs';
const CSAPDAK: readonly Csapda[] = ['golyo', 'bomba', 'rugo', 'ragacs'];
/** Párok a 2. szakaszban: mindegyikben az egyik csapda a másikat erősíti. */
const PAROK: readonly (readonly [Csapda, Csapda])[] = [['ragacs', 'golyo'], ['rugo', 'bomba'], ['golyo', 'golyo'], ['ragacs', 'bomba'], ['golyo', 'rugo']];

/** Bemelegítés: előbb a mozgás és a dőlés, aztán egyenként a négy csapda. */
const LECKEK: readonly Lecke[] = [
  { id: 'mozgas', cim: 'A TÁLCA DŐL', mit: 'Arra dől, ahol többen álltok. Próbáld ki az UGRÁST és a LÖKÉST!', mp: 7 },
  { id: 'golyo', cim: 'GURULÓ GOLYÓ', mit: 'Állj ki a nyilak útjából, vagy lökd vissza!', mp: 6 },
  { id: 'bomba', cim: 'BOMBA', mit: 'Fuss ki a piros körből, vagy lökd át máshoz!', mp: 6 },
  { id: 'rugo', cim: 'RUGÓ', mit: 'Feldob. Ne állj rá, ha a szélénél vagy!', mp: 5 },
  { id: 'ragacs', cim: 'RAGACS', mit: 'Lelassít. Kerüld ki, vagy lökj bele valakit!', mp: 5 },
];
/** Az első csapda, a szakaszok kezdete és a tasakok érkezése, mp, a bemelegítés után. A próba csak a nyugodt első szakaszig megy. */
const ELES = { elso: 1.5, szakasz: [0, 16, 34, 52], tasak: [23, 41] };
const PROBA = { elso: 1.5, szakasz: [0, 99, 99, 99], tasak: [99], vege: 16 };
/** Szakaszonként a legnagyobb lejtés, a dőlés tempója és a sav szintje. */
const LEJT = [0.13, 0.24, 0.3, 0.32], TEMPO = [2.6, 3.1, 4.2, 4.4], SAV = [-3.3, -1.72, -0.93, -0.86];
/** A sav az utolsó szakaszban idáig emelkedik, hosszú meccsen a végén még egy keveset. A magasabb oldal fele mindig száraz marad. */
const SAV_TETO = -0.4;

/** Játékosok: ennyire húzza őket a lejtő, és ennyire tapad a cipőjük a fémhez. */
const CSUSZAS = 82, TAPAD = 0.75, /** Ennél jobban a meredekebb lejtő sem húzza: futva mindig feljebb lehet jutni. */ MEREDEK = 0.24;
const VEDETT = 1.6, /** Ennyi ideig sziszeg a talpa, mielőtt megcsípi a sav: ennyi idő van fölugrani. */ AZIK = 0.32, LAPOS = 0.85, SULY = { golyo: 1.5, bomba: 0.5 };
/** A kieső ennyi mp-enként guríthat, és minden további kieső ennyivel lassítja. */
const BOSSZU = { alap: 5.5, tobb: 1.4 };

interface Szemely { ved: number; csont: number; baj: Baj; ota: number; azik: number; all: number; bosszu: number; esett: number | null; bot: TalcaBot }

/** Átlagos bot: itt lassabb és figyelmetlenebb, mint a többi döntőben, mert a dőlésre is ügyelnie kell. */
const BOTOK: Ugyesseg = { react: 0.5, slip: 0.16, daze: 0.27 };

/** Billenő tálca: a tálca arra dől, ahol többen állnak. Alul sav, felül golyó, bomba, rugó és ragacs. */
export class Talca implements Rules<DontoState> {
  /** Amíg fut, a meccs órája áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private readonly helyek: number[];
  private szakasz: 1 | 2 | 3 | 4 = 1;
  private lapok: (Lap & { v: number; dobbant: number })[] = [{ kozep: 0, fel: FEL_X, s: 0, v: 0, dobbant: 0 }];
  private level: Level = { blocks: [], killY: -30 };
  private vesz = -1;
  private sav = SAV[0];
  private golyok: (Golyo & { vz: number; kor: number })[] = [];
  private bombak: (Bomba & { vx: number; vy: number; vz: number; volt: number })[] = [];
  private rugok: Folt[] = [];
  private ragacs: Folt[] = [];
  private infuzio: { x: number; y: number; z: number; vx: number; vy: number; t: number } | null = null;
  private id = 0;
  private kovetkezo: number;
  private tasak = 0;
  private sorban: Csapda[];
  private par: number;
  private talalt = new Set<number>();
  private kep: TalcaState | null = null;
  /** Csapdánként hány életet vitt el: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, lokos = true) {
    const { actors, rng, playing } = arena;
    this.terv = arena.practice ? PROBA : ELES;
    this.kovetkezo = this.terv.elso;
    this.sorban = rng.shuffle([...CSAPDAK]);
    this.par = rng.int(0, PAROK.length - 1);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    this.szemely = actors.map((_, i) => ({ ved: 0, csont: 0, baj: '', ota: 9, azik: 0, all: 0, bosszu: 2.5, esett: this.lives[i] < 0 ? null : Infinity, bot: new TalcaBot(arena, i, ugyes, lokos) }));
    // Felváltva a két oldalra kerülnek, hogy a tálca egyensúlyból induljon.
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    this.epit();
  }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  get tension(): number { return this.win.length ? 0.08 : Math.min(1, 0.3 + this.t / 105); }

  spawn(i: number): { x: number; z: number; angle: number } {
    const n = Math.max(0, this.helyek[i]), oldal = n % 2 ? 1 : -1, sor = n >> 1;
    return { x: oldal * (2.2 + sor * 1.7), z: [0, -1.9, 1.9][sor], angle: 0 };
  }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'dash', label: 'LÖKÉS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJ GOLYÓ KÉSZÜL...' : 'GURÍTS BE EGY GOLYÓT!',
      buttons: [{ action: 'left', label: 'BALRÓL' }, { action: 'right', label: 'JOBBRÓL' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || this.bent >= 3) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      this.golyo(action === 'left' ? -1 : 1, i);
      return;
    }
    if (p.csont > 0) return;
    if (action === 'jump') a.jump();
    // Embernek a közeli ellenfélre vagy bombára igazít: ujjal nem lehet pontosan célozni.
    if (action === 'dash') a.dash(this.arena.isBot(i) ? a.heading
      : aimAssist(a, a.heading, [...this.elok().filter((j) => j !== i).map((j) => this.arena.actors[j]), ...this.bombak.filter((b) => b.y < 1)], 3.4, 0.7));
  }

  bot(i: number, dt: number): void {
    const { arena } = this;
    arena.steer(i, 0, 0);
    if ((!this.bemutato.fut && this.t < 0.4) || (this.bemutato.fut && this.bemutato.lecke?.id === 'mozgas' && this.bemutato.ota < 1.2) || this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.9)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (this.szemely[i].csont > 0) return;
    this.szemely[i].bot.step(this.allapot(), this.elok().map((j) => arena.actors[j]), dt, (action) => this.press(i, action));
  }

  /** Aki még játszik, és éppen nem a savban integet. */
  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 && this.szemely[i].csont <= 0 ? [i] : [])); }
  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }

  /** A bemelegítés egy lépése: a lecke csapdája kétszer jön, másodszor csak akkor, ha az elsőnek már vége. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt);
    if (uj || !this.bemutato.lecke) { this.golyok = []; this.bombak = []; this.rugok = []; this.ragacs = []; this.lecke = 0; if (uj) this.szol('ding'); }
    if (vege) for (const i of this.maradt()) if (this.szemely[i].csont <= 0) this.szemely[i].ved = VEDETT;
    const id = this.bemutato.lecke?.id as Csapda | 'mozgas' | undefined, { ota } = this.bemutato;
    if (!id || id === 'mozgas') return;
    if ((!this.lecke && ota > 0.7) || (this.lecke === 1 && id !== 'bomba' && id !== 'golyo' && ota > 2.2)) { this.lecke++; this.dob(id); }
  }
  /** Hányszor jött már a mostani lecke csapdája. */
  private lecke = 0;

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    this.kep = null;
    const { arena } = this;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol(dt);
    if (!this.bemutato.fut && this.t >= this.kovetkezo) this.kiad();
    this.billen(dt);
    this.mozog(dt);
    this.gurul(dt);
    this.robban(dt);
    this.foltok(dt);
    this.tasakol(dt);
    this.levon();
    if (arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé ül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // ------------------------------------------------------------------ a tálca

  private epit(): void {
    const blocks: Block[] = this.lapok.map((l) => ({ shape: 'box', x: l.kozep, z: 0, w: l.fel * 2, d: FEL_Z * 2, top: 0, height: 0.6 }));
    // Az első szakaszban a két végén perem fogja meg a csúszót.
    if (this.szakasz === 1) for (const o of [-1, 1]) blocks.push({ shape: 'box', x: o * (FEL_X + 0.2), z: 0, w: 0.4, d: FEL_Z * 2, top: 1, height: 1 });
    this.level = { blocks, killY: -30 };
  }

  private szakaszol(dt: number): void {
    const { szakasz } = this.terv, kesz = this.szakasz;
    if (kesz === 3 && this.vesz < 0 && this.t >= szakasz[3] - RAZKODIK) {
      // Az a fél esik le, amelyiken kevesebben állnak: a többségnek nem kell mozdulnia, a többieknek át kell ugraniuk.
      const db = this.lapok.map((_, n) => this.elok().filter((i) => melyik(this.lapok, this.arena.actors[i].x, this.arena.actors[i].z, 0.6) === n).length);
      this.vesz = db[0] === db[1] ? this.arena.rng.int(0, 1) : db[0] < db[1] ? 0 : 1;
      this.szol('dobb');
    }
    if (kesz < 4 && this.t >= szakasz[kesz]) {
      this.szakasz = (kesz + 1) as 2 | 3 | 4;
      if (this.szakasz === 3) {
        const s = this.lapok[0].s;
        this.lapok = [-1, 1].map((o) => ({ kozep: o * FEL_KOZEP, fel: FEL_HOSSZ, s, v: o * 0.5, dobbant: 0 }));
      }
      if (this.szakasz === 4) { this.lapok.splice(this.vesz, 1); this.vesz = -1; }
      this.epit();
      this.szol('dobb');
    }
    let cel = SAV[this.szakasz - 1];
    if (this.szakasz === 4) cel += (SAV_TETO - cel) * clamp01((this.t - szakasz[3]) / 16) + 0.12 * clamp01((this.t - szakasz[3] - 24) / 14);
    this.sav += (cel - this.sav) * (1 - Math.exp(-1.6 * dt));
  }

  /** A súly a tengelytől mért távolsággal számít; aki ugrik, az nem nyom. */
  private billen(dt: number): void {
    const { actors } = this.arena, elok = this.elok(), max = LEJT[this.szakasz - 1], w = TEMPO[this.szakasz - 1];
    this.lapok.forEach((l, n) => {
      const rajta = (o: { x: number; z: number }) => melyik(this.lapok, o.x, o.z, 0.3) === n, kar = (x: number) => Math.max(-1, Math.min(1, (x - l.kozep) / l.fel));
      let m = 0;
      for (const i of elok) if (actors[i].grounded && rajta(actors[i])) m += kar(actors[i].x);
      for (const g of this.golyok) if (g.k <= 0 && g.y < 0.1 && rajta(g)) m += SULY.golyo * kar(g.x);
      for (const b of this.bombak) if (b.y < 0.1 && rajta(b)) m += SULY.bomba * kar(b.x);
      const cel = max * Math.max(-1, Math.min(1, m / (0.4 + 0.4 * elok.length / this.lapok.length)));
      l.v += (w * w * (cel - l.s) - 2 * 0.42 * w * l.v) * dt;
      l.s = Math.max(-max * 1.25, Math.min(max * 1.25, l.s + l.v * dt));
      l.dobbant = Math.max(0, l.dobbant - dt);
    });
  }

  /** Libikóka: aki nagyot ugrik a tálca végén, a túlsó végén állókat feldobja. */
  private dobbant(i: number, ero: number): void {
    const { actors } = this.arena, a = actors[i], n = melyik(this.lapok, a.x, a.z, 0.2), l = this.lapok[n];
    if (!l) return;
    const kar = (a.x - l.kozep) / l.fel;
    l.v += 0.85 * kar * ero;
    if (Math.abs(kar) < 0.45 || ero < 0.85 || l.dobbant > 0) return;
    l.dobbant = 0.7;
    const tul = (x: number, z: number) => (melyik(this.lapok, x, z) === n ? Math.max(0, -Math.sign(kar) * (x - l.kozep) / l.fel - 0.3) : 0);
    let volt = false;
    for (const j of this.elok()) {
      const b = actors[j], u = tul(b.x, b.z);
      if (!u || !b.grounded || j === i) continue;
      b.push(-Math.sign(kar) * 2.5, 8 + 6 * u * ero, 0);
      this.ujBaj(j, 'rugo');
      volt = true;
    }
    for (const b of this.bombak) { const u = tul(b.x, b.z); if (u && b.y < 0.1) { b.vy = 9; b.vx = Math.sign(kar) * 5; volt = true; } }
    if (volt) this.szol('suhan');
  }

  // --------------------------------------------------------------- a játékosok

  private mozog(dt: number): void {
    const { actors, emit } = this.arena, elok = this.elok();
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.bosszu = Math.max(0, p.bosszu - dt);
      if (n === 0 && p.csont <= 0) { a.place((i - 2.5) * ERKELY.koz, ERKELY.y, ERKELY.z); return; }
      if (p.csont > 0) {
        a.vx = a.vz = 0;
        if ((p.csont -= dt) <= 0 && n > 0) this.vissza(i);
        return;
      }
      if (n < 0) return;
      const lap = this.lapok[melyik(this.lapok, a.x, a.z, 0.2)], ragad = a.grounded && this.ragacs.some((r) => r.k <= 0 && Math.hypot(r.x - a.x, r.z - a.z) < RAGACS_R);
      Object.assign(a.mods, ragad ? { speed: 0.4, jump: 0.8, mass: 2.6, grip: 1.4, dash: 0.45 } : { speed: 0.9, jump: 1, mass: 1, grip: TAPAD, dash: 0.68 });
      if (lap && a.grounded && !ragad && !a.dashing && a.freeze <= 0) a.vx += CSUSZAS * Math.max(-MEREDEK, Math.min(MEREDEK, lap.s)) * dt;
      p.all = a.speed > 2.5 ? 0 : p.all + dt;
      const vy = a.vy;
      a.step(dt, this.level);
      for (const e of a.drainEvents()) {
        if (e === 'land') this.dobbant(i, clamp01(-vy / 13)); else emit({ type: e, slot: i });
      }
      const y = felszin(this.lapok, a.x);
      if (a.y < -0.6 && a.y + y < this.sav) { this.savba(i); return; }
      // Belelóg a tálca vége a savba: egy pillanatig még el lehet ugrani.
      p.azik = a.grounded && y < this.sav ? p.azik + dt : Math.max(0, p.azik - dt * 2);
      if (p.azik > AZIK && p.ved <= 0) {
        this.talal(i, 'csip');
        a.push(-Math.sign(a.x - (lap?.kozep ?? 0)) * 7, 9, 0);
      }
    });
    for (const c of collideActors(actors, (i) => elok.includes(i) && this.szemely[i].csont <= 0)) if (c.type !== 'push') {
      emit({ type: 'hit', slot: c.on, by: c.by });
      if (c.type === 'clash') emit({ type: 'hit', slot: c.by, by: c.on });
    }
  }

  private savba(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (p.ved <= 0) this.talal(i, 'csont'); else { this.ujBaj(i, 'csont'); this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' }); }
    p.csont = CSONT; p.azik = 0;
    const x = Math.sign(a.x || 1) * Math.max(Math.abs(a.x), melyik(this.lapok, a.x, 0) < 0 ? 0 : Math.abs(a.x)), z = Math.abs(a.z) > FEL_Z ? Math.sign(a.z) * (FEL_Z + 1.1) : a.z;
    a.place(x, 0, z);
  }

  /** Felülről pottyan vissza, a magasabb oldalra, távol a csapdáktól. */
  private vissza(i: number): void {
    const { rng, actors } = this.arena, s = this.allapot();
    let x = 0, z = 0, legjobb = Infinity;
    for (let n = 0; n < 14; n++) {
      const l = rng.pick(this.lapok.filter((_, k) => k !== this.vesz)), px = l.kozep + rng.range(-0.55, 0.55) * l.fel, pz = rng.range(-0.6, 0.6) * FEL_Z;
      const ar = -felszin(this.lapok, px) + s.bombak.filter((b) => Math.hypot(b.x - px, b.z - pz) < ROBBAN + 1).length * 5 + s.golyok.filter((g) => Math.abs(g.z - pz) < 2).length * 3
        + s.rugok.filter((r) => Math.hypot(r.x - px, r.z - pz) < 2).length * 2 + this.elok().filter((j) => j !== i && Math.hypot(actors[j].x - px, actors[j].z - pz) < 1.8).length;
      if (ar < legjobb) { legjobb = ar; x = px; z = pz; }
    }
    const a = actors[i], p = this.szemely[i];
    a.place(x, 7, z);
    a.grounded = false;
    p.csont = 0; p.ved = a.guard = VEDETT;
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz. Utána rövid ideig semmi sem árthat neki. */
  private talal(i: number, baj: Baj): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[baj] = (this.elvitt[baj] ?? 0) + 1;
    p.ved = VEDETT;
    this.ujBaj(i, baj);
    this.arena.emit(baj === 'csont' ? { type: 'fell', slot: i, cue: 'loccs' } : { type: 'hit', slot: i, cue: baj === 'csip' ? 'loccs' : baj === 'lapos' ? 'puff' : undefined });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice && !this.bemutato.fut) {
      for (const i of talalt) this.lives[i]--;
      if (!this.maradt().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) {
        this.szemely[i].esett = this.t;
        this.szemely[i].csont = Math.max(this.szemely[i].csont, 1);
        arena.emit({ type: 'out', slot: i, cue: 'ki' });
      }
      const elok = this.maradt();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        if (this.szemely[elok[0]].csont > 0) this.vissza(elok[0]);
        award(arena, beaten(this.szemely.map((p) => p.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a csapdák eltűnnek, a tálca kiegyenesedik, a győztes középre érkezik. */
  private lecseng(dt: number): void {
    this.golyok = []; this.bombak = []; this.rugok = []; this.ragacs = []; this.infuzio = null;
    for (const l of this.lapok) { l.v += (9 * -l.s - 2.6 * l.v) * dt; l.s += l.v * dt; }
    this.szemely.forEach((p, i) => {
      p.ota += dt; p.ved = 0;
      if (this.lives[i] < 0) return;
      const a = this.arena.actors[i];
      if (this.lives[i] === 0) { if (p.csont > 0) p.csont -= dt; else a.place((i - 2.5) * ERKELY.koz, ERKELY.y, ERKELY.z); return; }
      a.move(0, 0);
      if (a.y < -0.5 || p.csont > 0) this.vissza(i);
      a.step(dt, this.level);
      a.drainEvents();
    });
  }

  // ---------------------------------------------------------------- a csapdák

  private szol(cue: 'dobb' | 'ajto' | 'tikk' | 'csipp' | 'suhan' | 'loccs' | 'pukk' | 'hopp' | 'puki' | 'ding'): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** Mindig élő játékos közelébe céloz; aki áll, azt szívesebben. */
  private celpont(): { x: number; z: number } {
    const { rng, actors } = this.arena, elok = this.elok();
    if (!elok.length) return { x: rng.pick(this.lapok).kozep, z: 0 };
    const i = elok.map((i) => ({ i, k: rng.next() - this.szemely[i].all * 0.35 })).sort((a, b) => a.k - b.k)[0].i;
    return actors[i];
  }
  private hova(tav: number, szel = 1.3): { x: number; z: number } {
    const { rng } = this.arena, c = this.celpont(), l = this.lapok[Math.max(0, melyik(this.lapok, c.x, c.z, 1))];
    const x = c.x + rng.range(-tav, tav), z = c.z + rng.range(-tav, tav);
    return { x: Math.max(l.kozep - l.fel + szel, Math.min(l.kozep + l.fel - szel, x)), z: Math.max(-FEL_Z + szel, Math.min(FEL_Z - szel, z)) };
  }

  /** Ennyi mozgó csapda van bent, a kiesők golyóit is számolva. A földön lévő ragacs nem számít. */
  private get bent(): number { return this.golyok.length + this.bombak.length + this.rugok.length + this.ragacs.filter((f) => f.k > 0).length; }

  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz;
    // Legfeljebb kettő, a végén három lehet egyszerre, hogy hatan is követni tudják.
    if (this.bent > (k === 2 ? 0 : k === 4 ? 2 : 1)) { this.kovetkezo = this.t + 0.2; return; }
    if (k === 2) {
      this.par = (this.par + rng.int(1, PAROK.length - 1)) % PAROK.length;
      for (const c of PAROK[this.par]) this.dob(c);
      this.kovetkezo = this.t + 3.3;
      return;
    }
    if (!this.sorban.length) this.sorban = rng.shuffle(k === 1 ? [...CSAPDAK] : [...CSAPDAK, 'golyo', 'bomba']);
    this.dob(this.sorban.pop()!);
    // A káoszban egymásba érnek a csapdák, a vége felé egyre sűrűbben.
    const hajra = clamp01((this.t - this.terv.szakasz[2]) / 32);
    this.kovetkezo = this.t + (k === 1 ? 3 : 1.75 - 0.95 * hajra);
  }
  dob(c: Csapda): void {
    const { rng } = this.arena;
    if (c === 'golyo') { this.golyo(this.szakasz === 4 ? (Math.sign(this.lapok[0].kozep) as -1 | 1) : rng.chance(0.5) ? -1 : 1, -1); return; }
    const id = ++this.id;
    if (c === 'bomba') this.bombak.push({ id, ...this.hova(1.6), y: 13, k: JELZES.bomba + ZSINOR, vx: 0, vy: 0, vz: 0, volt: 0 });
    if (c === 'rugo') this.rugok.push({ id, ...this.hova(0.7), k: JELZES.rugo });
    if (c === 'ragacs') { this.ragacs.push({ id, ...this.hova(2, 1.7), k: JELZES.ragacs }); if (this.ragacs.length > 3) this.ragacs.shift(); }
  }

  private golyo(ol: -1 | 1, by: number): void {
    const { rng } = this.arena, z = this.celpont().z + rng.range(-0.5, 0.5);
    this.golyok.push({ id: ++this.id, ol, by, k: JELZES.golyo, kor: 0, x: ol * (FEL_X + 1.7), y: 1.5, z: Math.max(-FEL_Z + 0.9, Math.min(FEL_Z - 0.9, z)), vx: -ol * 7, vz: 0 });
    this.szol('ajto');
  }

  private gurul(dt: number): void {
    const { actors } = this.arena;
    for (const g of this.golyok) {
      if (g.k > 0) { g.k -= dt; continue; }
      g.kor += dt;
      const n = melyik(this.lapok, g.x, g.z, 0.35), hid = n >= 0 || (Math.abs(g.z) < FEL_Z && this.lapok.length === 2 && Math.abs(g.x) < RES / 2);
      if (hid && g.y <= 0.02) {
        // Lefelé gyorsul, a ragacsban elakad.
        const l = this.lapok[Math.max(0, n)], ragad = this.ragacs.some((r) => r.k <= 0 && Math.hypot(r.x - g.x, r.z - g.z) < RAGACS_R + 0.3);
        g.vx += ((n < 0 ? 0 : 26 * l.s) + Math.sign(g.vx) * 2.2) * dt;
        if (ragad) { g.vx *= Math.exp(-2.4 * dt); if (Math.abs(g.vx) < 2) g.vx = 2 * Math.sign(g.vx); }
        g.vx = Math.max(-13, Math.min(13, g.vx));
        g.y = 0;
      } else g.y = Math.max(hid ? 0 : -9, g.y - (hid ? 7 : 11) * dt);
      g.x += g.vx * dt; g.z += g.vz * dt;
      if (g.y < -0.7) continue;
      for (const i of this.elok()) {
        const a = actors[i], d = Math.hypot(a.x - g.x, a.z - g.z), ir = Math.sin(a.angle) * (g.x - a.x) + Math.cos(a.angle) * (g.z - a.z);
        if (d > GOLYO_R + a.radius * 0.8 || a.y - g.y > GOLYO_R * 1.45 || a.y < -0.3) continue;
        if (a.dashing && ir > 0) {
          // Visszalökte: merész, de megéri.
          const x = Math.sin(a.angle), z = Math.cos(a.angle);
          g.vx = (Math.abs(x) > 0.25 ? Math.sign(x) : Math.sign(g.vx)) * Math.max(8, Math.abs(g.vx)); g.vz = z * 7; g.by = i;
          a.stopDash(0.08);
          this.arena.emit({ type: 'safe', slot: i, cue: 'pukk' });
        } else if (this.szemely[i].ved <= 0) {
          this.talal(i, 'lapos');
          a.stopDash(0);
          a.vx = a.vz = 0; a.vy = Math.min(a.vy, 0);
          a.stun = Math.max(a.stun, LAPOS);
          a.guard = Math.max(a.guard, LAPOS);
        }
      }
      for (const b of this.bombak) if (b.y < 1 && Math.hypot(b.x - g.x, b.z - g.z) < GOLYO_R + BOMBA_R) { b.vx = g.vx * 1.5; b.vz = (b.z - g.z) * 6; b.vy = 4; }
    }
    this.golyok = this.golyok.filter((g) => {
      const el = g.y + felszin(this.lapok, g.x) < this.sav - 0.4;
      if (el) this.szol('loccs');
      return !el && g.kor < 12;
    });
  }

  private robban(dt: number): void {
    const { actors, emit } = this.arena;
    const marad: typeof this.bombak = [];
    for (const b of this.bombak) {
      const elott = b.k;
      b.k -= dt;
      const n = melyik(this.lapok, b.x, b.z), l = this.lapok[n];
      if (b.k > ZSINOR) b.y = 13 * (1 - ((JELZES.bomba + ZSINOR - b.k) / JELZES.bomba) ** 2);
      else {
        b.vy -= 34 * dt; b.y += b.vy * dt;
        if (l && b.y <= 0 && b.y > -0.7) {
          b.y = 0; b.vy = b.vy < -5 ? -b.vy * 0.3 : 0;
          b.vx += 24 * l.s * dt;
          const f = Math.exp(-1.7 * dt); b.vx *= f; b.vz *= f;
        }
        b.x += b.vx * dt; b.z += b.vz * dt;
        // Lökéssel elrúgható.
        for (const i of this.elok()) {
          const a = actors[i], x = Math.sin(a.angle), z = Math.cos(a.angle);
          if (!a.dashing || Math.abs(a.y - b.y) > 1.2 || Math.hypot(a.x - b.x, a.z - b.z) > a.radius + BOMBA_R + 0.35 || x * (b.x - a.x) + z * (b.z - a.z) < 0) continue;
          b.vx = x * 11; b.vz = z * 11; b.vy = 5;
          a.stopDash(0.05);
          emit({ type: 'safe', slot: i, cue: 'puff' });
        }
        // Sercegő zsinór: egyre sűrűbben kattog.
        const utem = b.k > 1.2 ? 0.45 : 0.2;
        if (Math.floor(elott / utem) !== Math.floor(b.k / utem)) this.szol('tikk');
      }
      if (b.y + felszin(this.lapok, b.x) < this.sav) { this.szol('loccs'); continue; }
      if (b.k > 0) { marad.push(b); continue; }
      this.szol('pukk');
      this.ragacs = this.ragacs.filter((r) => Math.hypot(r.x - b.x, r.z - b.z) > ROBBAN + 0.6);
      if (l) l.v += 0.7 * (b.x - l.kozep) / l.fel;
      for (const g of this.golyok) if (g.k <= 0 && Math.hypot(g.x - b.x, g.z - b.z) < ROBBAN + 0.6) g.vx = Math.sign(g.x - b.x || 1) * 10;
      for (const i of this.elok()) {
        const a = actors[i], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1;
        if (d > SODOR || Math.abs(a.y - b.y) > 3 || a.y < -0.5) continue;
        const kozel = d < ROBBAN, vedett = this.szemely[i].ved > 0;
        if (vedett) continue;
        if (kozel) this.talal(i, 'korom');
        a.knock(dx / d * (kozel ? 8 : 9) / a.mass, kozel ? 11 : 6, dz / d * (kozel ? 6 : 7) / a.mass, kozel ? 0.45 : 0.25, 0.4, kozel ? 0.09 : 0);
      }
    }
    this.bombak = marad;
  }

  private foltok(dt: number): void {
    const { actors, emit, rng } = this.arena;
    for (const r of this.rugok) {
      const elott = r.k;
      r.k -= dt;
      // Háromszor megremeg, aztán kilő.
      for (const m of [1.5, 1, 0.5]) if (elott > m && r.k <= m) this.szol('csipp');
      if (elott <= 0 || r.k > 0) continue;
      let volt = false;
      const l = this.lapok[melyik(this.lapok, r.x, r.z)];
      if (!l) continue;
      for (const i of this.elok()) {
        const a = actors[i];
        if (!a.grounded || Math.hypot(a.x - r.x, a.z - r.z) > RUGO_R + a.radius * 0.5) continue;
        a.stopDash(0);
        a.push(Math.sign(a.x - l.kozep || 1) * 6.5, 17.5 * a.mass, rng.range(-2, 2));
        this.ujBaj(i, 'rugo');
        emit({ type: 'safe', slot: i, cue: 'hopp' });
        volt = true;
      }
      for (const b of this.bombak) if (b.y < 0.5 && Math.hypot(b.x - r.x, b.z - r.z) < RUGO_R + 0.4) {
        const c = this.celpont();
        b.vy = 15; b.vx = (c.x - b.x) / 0.85; b.vz = (c.z - b.z) / 0.85; b.k = Math.max(b.k, 1.15);
        volt = true;
      }
      for (const g of this.golyok) if (g.k <= 0 && Math.hypot(g.x - r.x, g.z - r.z) < RUGO_R + GOLYO_R) g.vx = -Math.sign(g.vx) * Math.max(6, Math.abs(g.vx));
      if (!volt) this.szol('hopp');
    }
    this.rugok = this.rugok.filter((r) => r.k > -0.7 && melyik(this.lapok, r.x, r.z) >= 0);
    for (const r of this.ragacs) { const elott = r.k; r.k -= dt; if (elott > 0 && r.k <= 0) this.szol('puki'); }
    this.ragacs = this.ragacs.filter((r) => r.k > -8 && melyik(this.lapok, r.x, r.z) >= 0);
  }

  private tasakol(dt: number): void {
    const { actors, emit, rng } = this.arena;
    if (this.tasak < this.terv.tasak.length && this.t >= this.terv.tasak[this.tasak]) {
      this.tasak++;
      const l = rng.pick(this.lapok);
      this.infuzio = { x: l.kozep, y: 11, z: rng.range(-0.6, 0.6) * FEL_Z, vx: 0, vy: 0, t: 0 };
      this.szol('ding');
    }
    const f = this.infuzio;
    if (!f) return;
    f.t += dt;
    const l = this.lapok[melyik(this.lapok, f.x, f.z)];
    f.vy = Math.max(-9, f.vy - 30 * dt); f.y += f.vy * dt;
    if (l && f.y <= 0 && f.y > -0.7) {
      f.y = 0; f.vy = 0;
      f.vx = (f.vx + 30 * l.s * dt) * Math.exp(-1.3 * dt);
    }
    f.x += f.vx * dt;
    if (f.y + felszin(this.lapok, f.x) < this.sav) { this.szol('loccs'); this.infuzio = null; return; }
    // Aki közelebb van, azé. Döntetlennél a tálca mélyebb oldalán álló.
    const ki = this.elok().filter((i) => Math.hypot(actors[i].x - f.x, actors[i].z - f.z) < actors[i].radius + 0.65 && Math.abs(actors[i].y - f.y) < 1.6)
      .sort((i, j) => Math.hypot(actors[i].x - f.x, actors[i].z - f.z) - Math.hypot(actors[j].x - f.x, actors[j].z - f.z))[0];
    if (ki === undefined) return;
    this.infuzio = null;
    if (!this.arena.practice) this.lives[ki] = Math.min(MAXELET, this.lives[ki] + 1);
    emit({ type: 'safe', slot: ki, cue: 'ding' });
  }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): TalcaState { return this.kep ??= this.rogzit(); }
  private rogzit(): TalcaState {
    const kov = this.terv.szakasz[this.szakasz] ?? Infinity;
    return {
      szakasz: this.szakasz, valt: kov - this.t < 3 ? r(kov - this.t) : 0,
      lapok: this.lapok.map(({ kozep, fel, s }) => ({ kozep: r(kozep), fel: r(fel), s: r4(s) })), vesz: this.vesz, sav: r(this.sav),
      golyok: this.golyok.map((g) => ({ id: g.id, x: r(g.x), y: r(g.y), z: r(g.z), vx: r(g.vx), ol: g.ol, k: r(g.k), by: g.by })),
      bombak: this.bombak.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), z: r(b.z), k: r(b.k) })),
      rugok: this.rugok.map((f) => ({ id: f.id, x: r(f.x), z: r(f.z), k: r(f.k) })), ragacs: this.ragacs.map((f) => ({ id: f.id, x: r(f.x), z: r(f.z), k: r(f.k) })),
      infuzio: this.infuzio && { x: r(this.infuzio.x), y: r(this.infuzio.y), z: r(this.infuzio.z) },
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))),
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.t < this.terv.elso ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 4, bemutato: this.bemutato.allapot(), talca: this.allapot(),
    };
  }
}
const r = (n: number) => Math.round(n * 1000) / 1000;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
