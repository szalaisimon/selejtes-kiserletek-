import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { MosasBot, type Test } from './bot.ts';
import {
  DEREK, FENT, FUT, HALALOS, JELZES, kul, NEHEZ, oldal, PALYA, PORGES, R, SOROZAT, szog, TALAL, TAPAD, TOLT, ZOKNI_M, ZOKNI_MAX, ZOKNI_R, ZOKNI_TALAL,
  type Baj, type Mod, type MosasState, type Zokni,
} from './state.ts';

const LECKEK: readonly Lecke[] = [
  { id: 'mozgas', cim: 'FUTÁS ÉS TAPADÁS', mit: 'Tartsd nyomva a TAPADÁST, és a dob fölvisz!', mp: 8 },
  { id: 'ess', cim: 'ESS RÁ VALAKIRE', mit: 'Fönt engedd el a gombot, és zuhanj rá a többiekre!', mp: 10.5 },
  { id: 'zokni', cim: 'ÓRIÁSZOKNI', mit: 'Amíg fönt lóg, fuss ki alóla!', mp: 6 },
  { id: 'leallas', cim: 'LEÁLLÁS', mit: 'Fuss a dob tetejére, mert megáll, és mindenki lepotyog!', mp: 7.5 },
];
/** Az első zokni, a szakaszok és az első leállás ideje a rajt után, mp. A próba csak a nyugodt első szakaszig megy. */
const ELES = { elso: 4, szakasz: [0, 20, 40], porges: 13 };
const PROBA = { elso: 4, szakasz: [0, 99, 99], porges: 99, vege: 15 };
/** Szakaszonként a dob szögsebessége, két zokni és két leállás közt eltelő idő. */
const FORGAS = [0.42, 0.48, 0.54], SZUNET = [5.4, 4, 3.4], PORGET = [14, 13, 17];
/** A pörgő dob ekkorát forog, de a cipő csúszik: ennyivel sodor. */
const PORGO = 2.4, SODOR = 1.05;
/** Tapadás futva és állva: állva a dob aljánál marad az ember, futva kb. 60 fokig jut. */
const MU = { fut: 1.8, all: 0.34 };
const UGRAS = 9.4, VEDETT = 2.4, LAPOS = 0.9;
/** Ekkora távolságra tolják egymást, hogy mindenki látszódjon. */
const KOZ = 1.75;
const BOSSZU = { alap: 7, tobb: 2 };

interface Szemely extends Test { baj: Baj; ota: number; sor: number; ossz: number; tilt: boolean; csucs: number; lusta: number; bosszu: number; ugrik: number; nez: number; esett: number | null; bot: MosasBot }
const BOTOK: Ugyesseg = { react: 0.5, slip: 0.42, daze: 0.36 };

/** Nagymosás: a TAPADÁS a forgó dobhoz ragaszt, az fölvisz, és aki elengedi, az rázuhan a többiekre. */
export class Mosas implements Rules<DontoState> {
  /** Amíg fut, a meccs órája áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private lecke = 0;
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private szakasz: 1 | 2 | 3 = 1;
  private mod: Mod = 'megy';
  private k = 0;
  private kovPorges: number;
  private fi = 0;
  private w: number;
  private ir: -1 | 1;
  private zokni: (Zokni & { cel: number }) | null = null;
  private kovetkezo: number;
  private id = 0;
  private talalt = new Set<number>();
  private kep: MosasState | null = null;
  /** Mi hány életet vitt el: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, private readonly bantas = true) {
    const { actors, rng, playing } = arena;
    // Sok élettel indulva hamarabb jönnek a szakaszok, különben a kelleténél hosszabb lenne a meccs.
    const bent = actors.map((_, i) => i).filter(playing), sok = clamp01((bent.reduce((a, i) => a + arena.lives(i), 0) / Math.max(1, bent.length) - 3) / 6);
    this.terv = arena.practice ? PROBA : { ...ELES, szakasz: [0, 20 - 9 * sok, 40 - 22 * sok] };
    this.kovetkezo = this.terv.elso;
    this.kovPorges = this.terv.porges;
    this.ir = rng.chance(0.5) ? 1 : -1;
    this.w = this.ir * FORGAS[0];
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    // A dob alján sorakoznak, véletlen sorrendben.
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.szemely = actors.map((_, i) => {
      const th = (Math.max(0, sor.indexOf(i)) - (sor.length - 1) / 2) * KOZ / PALYA;
      return {
        i, x: Math.sin(th) * PALYA, y: -Math.cos(th) * PALYA, vx: 0, vy: 0, th, om: 0, fold: true, fog: 0, tap: 1, ved: 0, kabul: 0,
        baj: '', ota: 9, sor: 0, ossz: 0, tilt: false, csucs: -PALYA, lusta: 0, bosszu: 2.5, ugrik: 0, nez: 0, esett: this.lives[i] < 0 ? null : Infinity, bot: new MosasBot(arena, i, ugyes, bantas),
      };
    });
  }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  /** A leálláskor elhallgat a zene. */
  get tension(): number | null { return this.win.length ? 0.08 : this.mod === 'csend' ? null : this.mod === 'porog' ? 1 : Math.min(0.9, 0.3 + this.t / 105); }

  spawn(i: number): { x: number; z: number; angle: number } { return { x: this.szemely[i].x, z: 0, angle: 0 }; }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'hold', label: 'TAPADÁS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 || !this.szabad ? 'ÚJ ZOKNI ÁZIK...' : 'DOBJ BE EGY ZOKNIT!',
      buttons: [{ action: 'left', label: 'BALRÓL' }, { action: 'right', label: 'JOBBRÓL' }],
    };
  }
  /** Egyszerre egyetlen zokni lehet a dobban, és leállás közben egy sem indul. */
  private get szabad(): boolean { return !this.zokni && this.mod === 'megy'; }

  press(i: number, action: Action): void {
    const p = this.szemely[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || !this.szabad) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      this.lelog(i, action === 'left' ? -1 : 1);
      this.kovetkezo = Math.max(this.kovetkezo, this.t + 4.2);
      return;
    }
    if (action === 'jump') p.ugrik = 0.13; // A TAPADÁS lenyomását és elengedését az `arena.holding` mutatja, lépésenként.
  }
  /** Elengedte a TAPADÁST: azonnal leválik, nem a következő lépésben. */
  release(i: number, action: Action): void {
    const p = this.szemely[i];
    if (action === 'hold' && p.fog && this.lives[i] > 0) this.elenged(p);
  }

  bot(i: number, dt: number): void {
    const { arena, bemutato } = this;
    arena.steer(i, 0, 0);
    if ((bemutato.fut ? bemutato.lecke?.id === 'mozgas' && bemutato.ota < 1.2 : this.t < 0.4) || this.win.length || this.end < Infinity) { arena.hold(i, false); return; }
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.9)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (this.lives[i] <= 0) return;
    this.szemely[i].bot.step(this.allapot(), this.szemely[i], this.elok().map((j) => this.szemely[j]), dt, () => this.press(i, 'jump'));
  }

  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }

  /** A bemelegítés egy lépése: előbb csak a dob, aztán egyetlen zokni, végül egyetlen leállás. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), { lecke, ota } = this.bemutato;
    if (uj || !lecke) this.zokni = null;
    if (uj) { this.lecke = 0; this.szol('ding'); }
    if (vege) for (const i of this.elok()) { const p = this.szemely[i]; p.ved = VEDETT; p.sor = p.ossz = p.lusta = 0; p.tap = 1; }
    if (this.lecke || ota < 0.5) return;
    if (lecke?.id === 'zokni') { this.lecke = 1; this.lelog(-1, this.arena.rng.chance(0.5) ? 1 : -1); }
    if (lecke?.id === 'leallas') { this.lecke = 1; this.modba('porog'); }
  }

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.elok().length) { this.end = this.t; return; }
    this.szakaszol();
    this.gep(dt);
    // Csend: minden megáll a levegőben.
    if (this.mod !== 'csend') {
      this.zuhog(dt);
      this.mozog(dt);
      this.razuhan();
    }
    this.levon();
    this.kiir(dt);
    if (this.arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé kerül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // --------------------------------------------------------------------- a dob

  /** A 3. szakaszban: mennyire járunk a végén, 0-1. A zokni ezzel nő, és ezzel sűrűsödik minden. */
  private get hajra(): number { return clamp01((this.t - this.terv.szakasz[2]) / 21); }
  private szakaszol(): void {
    if (this.szakasz < 3 && this.t >= this.terv.szakasz[this.szakasz]) { this.szakasz++; this.szol('ajto'); }
    if (this.bemutato.fut || this.mod !== 'megy' || this.zokni) return;
    if (this.t >= this.kovPorges) this.modba('porog');
    else if (this.t >= this.kovetkezo && this.kovPorges - this.t > 1) this.lelog(-1, this.arena.rng.chance(0.5) ? 1 : -1);
  }

  private gep(dt: number): void {
    let cel = this.ir * FORGAS[this.szakasz - 1];
    if (this.mod !== 'megy') {
      const elott = this.k;
      this.k -= dt;
      if (this.mod === 'porog') {
        cel = this.ir * PORGO;
        for (const m of [3, 2, 1]) if (elott > m && this.k <= m) this.szol('tikk');
        if (this.k <= 0) this.modba('csend');
      } else { cel = 0; if (this.k <= 0) this.modba(this.mod === 'csend' ? 'potyog' : 'megy'); }
      if (this.mod === 'csend') this.w = 0;
    }
    this.w += (cel - this.w) * (1 - Math.exp(-2.2 * dt));
    this.fi = (this.fi + this.w * dt) % (Math.PI * 2);
  }

  private modba(mod: Mod): void {
    const { rng } = this.arena;
    this.mod = mod;
    this.k = mod === 'megy' ? 0 : PORGES[mod === 'porog' ? 'tart' : mod];
    if (mod === 'porog') this.szol('ajto');
    if (mod === 'csend') { this.szol('dobb'); for (const i of this.elok()) this.szemely[i].fog = 0; }
    if (mod === 'potyog') {
      // Mindenki egyszerre: aki nem az alján van, lepotyog.
      for (const i of this.elok()) { const p = this.szemely[i]; p.om = 0; p.vx = p.vy = 0; p.csucs = p.y; if (p.y > -PALYA * 0.5) p.fold = false; }
      this.szol('suhan');
    }
    if (mod === 'megy') {
      // A dob csak a leállás után vált irányt, amúgy végig egyenletesen forog.
      this.ir = rng.chance(0.5) ? 1 : -1;
      this.kovetkezo = this.t + 2;
      this.kovPorges = this.t + PORGET[this.szakasz - 1];
    }
  }

  // --------------------------------------------------------------- a játékosok

  /** A pörgés már mindenkit a falhoz lapít. */
  private get porog(): boolean { return this.mod === 'porog' && this.k < PORGES.tart - 0.6; }

  /** Elengedi a falat: a felső felén leválik, alul csúszni kezd. */
  private elenged(p: Szemely): void { p.fog = 0; if (Math.cos(p.th) < 0.2) this.levalik(p); }
  private levalik(p: Szemely): void {
    p.fold = false; p.fog = 0;
    p.vx = Math.cos(p.th) * p.om * PALYA; p.vy = Math.sin(p.th) * p.om * PALYA;
    p.csucs = p.y;
  }

  private mozog(dt: number): void {
    const { arena } = this;
    for (const i of this.elok()) {
      const p = this.szemely[i], tart = arena.holding(i);
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.ugrik = Math.max(0, p.ugrik - dt); p.kabul = Math.max(0, p.kabul - dt); p.lusta += dt;
      if (!tart) p.tilt = false;
      const st = arena.stick(i), fut = p.kabul > 0 ? 0 : 1, lapos = p.baj === 'lapos' && p.ota < LAPOS;
      const fogna = tart && !p.tilt && p.kabul <= 0 && this.mod !== 'potyog';
      if (p.fold) {
        if (p.ugrik > 0 && p.kabul <= 0) { this.ugor(p); arena.emit({ type: 'jump', slot: i }); continue; }
        const volt = p.fog;
        p.fog = fogna ? 1 : 0;
        if (volt && !p.fog) this.elenged(p);
        if (!volt && p.fog) arena.emit({ type: 'grab', slot: i });
        if (p.fold) this.falon(p, st.x * Math.cos(p.th) - st.z * Math.sin(p.th), fut, lapos, dt);
      } else this.levegoben(p, st.x * fut, tart, fogna, dt);
      // Tapadás: fogy, amíg a dob viszi; pörgéskor nem kell hozzá erő.
      if (p.fog && !this.porog) {
        const elott = p.tap * TAPAD;
        p.tap = Math.max(0, p.tap - dt / TAPAD * (1 + 0.9 * this.hajra)); // A hajrában kopik a cipő.
        for (const m of [1.2, 0.8, 0.4]) if (elott > m && p.tap * TAPAD <= m) arena.emit({ type: 'cue', slot: i, cue: 'tikk' });
        if (p.tap <= 0) { p.tilt = true; this.elenged(p); }
        if (Math.abs(p.th) > FENT) p.lusta = 0;
      } else if (p.fold && !p.fog) p.tap = Math.min(1, p.tap + dt / TOLT);
      const elore = Math.abs(p.om - (p.fog ? this.w : 0)) * PALYA;
      if (Math.abs(st.x) + Math.abs(st.z) > 0.15 && fut && (!p.fold || elore > 1)) p.nez = Math.sign(p.fold ? p.om : st.x) * 1.1; else p.nez *= Math.exp(-6 * dt);
    }
    this.tolakszik(dt);
  }

  private falon(p: Szemely, irany: number, fut: number, lapos: boolean, dt: number): void {
    const porog = this.porog;
    if (p.fog || (lapos && Math.cos(p.th) > 0.3)) p.om = this.w;
    else {
      const kar = Math.max(-1, Math.min(1, irany * 1.9)) * fut, viz = porog ? this.ir * SODOR : this.w, cel = viz + kar * FUT / PALYA;
      const nyomo = porog ? 45 : NEHEZ * Math.max(0, Math.cos(p.th) + 0.12) + p.om * p.om * PALYA, max = nyomo * (kar ? MU.fut : MU.all) * (porog ? 1 : 1.05);
      p.om += Math.max(-max, Math.min(max, (cel - p.om) * PALYA * 11)) / PALYA * dt;
      if (!porog) p.om -= NEHEZ * Math.sin(p.th) / PALYA * dt;
    }
    p.th = kul(p.th + p.om * dt, 0);
    this.kiszamol(p);
    if (!p.fog && !porog && Math.cos(p.th) < -0.12) this.levalik(p);
  }
  private kiszamol(p: Szemely): void {
    p.x = Math.sin(p.th) * PALYA; p.y = -Math.cos(p.th) * PALYA;
    p.vx = Math.cos(p.th) * p.om * PALYA; p.vy = Math.sin(p.th) * p.om * PALYA;
  }

  private ugor(p: Szemely): void {
    const n = { x: -Math.sin(p.th), y: Math.cos(p.th) }, fent = p.fog && n.y < 0;
    if (p.fog) p.om = this.w;
    this.levalik(p);
    // A mennyezetről lefelé rúgja el magát: gyorsabban ér le. Alulról inkább fölfelé ugrik.
    if (fent || this.porog) { p.vx += n.x * 6; p.vy += n.y * 6; } else { p.vx += n.x * UGRAS * 0.42; p.vy = Math.max(p.vy, 0) * 0.5 + UGRAS * (0.62 + 0.38 * Math.max(0, n.y)); }
    p.ugrik = 0;
  }

  private levegoben(p: Szemely, kar: number, tart: boolean, fogna: boolean, dt: number): void {
    const { arena } = this;
    if (this.porog) { const d = Math.hypot(p.x, p.y) || 1; p.vx += p.x / d * 45 * dt; p.vy += p.y / d * 45 * dt; } else {
      p.vy = Math.max(-22, p.vy - NEHEZ * dt);
      if (Math.abs(p.vx) < 4.5 || Math.sign(kar) !== Math.sign(p.vx)) p.vx += kar * 9 * dt;
      p.vx *= Math.exp(-0.5 * dt);
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.csucs = Math.max(p.csucs, p.y);
    const d = Math.hypot(p.x, p.y), ki = (p.vx * p.x + p.vy * p.y) / (d || 1);
    if (d < PALYA || ki <= 0) return;
    p.x *= PALYA / d; p.y *= PALYA / d;
    p.th = szog(p.x, p.y);
    const om = (p.vx * Math.cos(p.th) + p.vy * Math.sin(p.th)) / PALYA;
    if (Math.cos(p.th) < 0 && !fogna && !this.porog) { p.vx -= ki * p.x / PALYA; p.vy -= ki * p.y / PALYA; return; }
    const eses = p.csucs - p.y;
    p.fold = true; p.om = om; p.fog = 0;
    arena.emit({ type: 'land', slot: p.i });
    if (eses < HALALOS || Math.cos(p.th) < 0.45 || this.porog) return;
    // Mellé esett: minél magasabbról, annál tovább szédül, és odavan a sorozata. A leállás mindenkit érint, ott rövidebb.
    p.kabul = this.mod === 'potyog' ? 0.4 : Math.min(1.6, 0.7 + (eses - HALALOS) * 0.13);
    if (this.mod !== 'potyog') p.sor = 0;
    p.om *= 0.2;
    if (tart) p.tilt = true;
    arena.emit({ type: 'drop', slot: p.i, cue: 'puff' });
  }

  /** Széttolják egymást, hogy mindenki látszódjon: két ember nem állhat egy ponton. Ettől senki nem repül el. */
  private tolakszik(dt: number): void {
    const e = this.elok(), sz = KOZ / PALYA, ero = 0.3;
    for (let kor = 0; kor < 3; kor++) for (const i of e) for (const j of e) {
      const p = this.szemely[i], q = this.szemely[j];
      if (i >= j || !p.fold || !q.fold) continue;
      const d = kul(p.th, q.th);
      if (Math.abs(d) >= sz) continue;
      const el = (sz - Math.abs(d)) * (d < 0 ? -1 : 1) * ero;
      p.th += el; q.th -= el;
    }
  }

  /** A mechanika lényege: aki magasról érkezik valakire, kilapítja, és visszapattan. */
  private razuhan(): void {
    if (this.porog) return;
    const e = this.elok();
    for (const i of e) {
      const p = this.szemely[i];
      if (p.fold || p.vy > -6 || p.csucs - p.y < HALALOS) continue;
      for (const j of e) {
        const q = this.szemely[j];
        if (j === i || q.vy < p.vy + 4 || q.y > p.y + 0.1 || Math.abs(q.x - p.x) > TALAL || Math.hypot(q.x - p.x, q.y - p.y) > 1.9) continue;
        const vedett = q.ved > 0;
        p.vy = 7.5; p.vx = (p.x >= q.x ? 1 : -1) * 2.4; p.csucs = p.y; p.lusta = 0;
        if (!vedett) {
          this.jutalom(p);
          if (this.bantas) this.talal(j, 'lapos', i);
          q.kabul = LAPOS;
          if (q.fog) { q.tilt = true; this.elenged(q); }
          if (q.fold) q.om = this.w; else { q.vy = Math.min(q.vy, -8); q.csucs = q.y; }
        }
        this.arena.emit({ type: 'safe', slot: i, cue: 'pukk' });
        break;
      }
    }
  }

  /** Telitalálat: teli cipő, rövid védelem, és minden másodikért egy élet. */
  private jutalom(p: Szemely): void {
    p.ossz++; p.tap = 1;
    p.ved = Math.max(p.ved, 0.8);
    if (this.szakasz === 3 || ++p.sor < SOROZAT) return;
    p.sor = 0;
    if (!this.arena.practice && !this.bemutato.fut) this.lives[p.i] = Math.min(MAXELET, this.lives[p.i] + 1);
    this.arena.emit({ type: 'safe', slot: p.i, cue: 'ding' });
  }

  private talal(i: number, baj: Baj, by?: number): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[baj] = (this.elvitt[baj] ?? 0) + 1;
    p.ved = VEDETT - 1.5 * this.hajra; p.baj = baj; p.ota = 0;
    this.arena.emit({ type: 'hit', slot: i, by, cue: 'puff' });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice && !this.bemutato.fut) {
      for (const i of talalt) this.lives[i]--;
      if (!this.elok().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) { this.szemely[i].esett = this.t; arena.hold(i, false); arena.emit({ type: 'out', slot: i, cue: 'ki' }); }
      const elok = this.elok();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        const p = this.szemely[elok[0]];
        p.fog = p.kabul = 0;
        if (p.fold && Math.cos(p.th) < 0.2) this.levalik(p);
        award(arena, beaten(this.szemely.map((q) => q.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a dob megáll, a zokni eltűnik, a győztes az aljára érkezik. */
  private lecseng(dt: number): void {
    this.zokni = null; this.mod = 'megy'; this.k = 0;
    this.w *= Math.exp(-2.5 * dt); this.fi += this.w * dt;
    for (const i of this.elok()) {
      const p = this.szemely[i];
      p.ota += dt; p.ved = p.kabul = p.fog = p.nez = 0; p.tap = 1;
      if (p.fold) { p.om = -p.th * 3; p.th += p.om * dt; this.kiszamol(p); } else { this.levegoben(p, 0, false, false, dt); p.kabul = 0; }
    }
    for (const p of this.szemely) if (this.lives[p.i] === 0) p.ota += dt;
    this.kiir(dt);
  }

  /** A figurák helye: a derék a pont, a talpa ennyivel lejjebb, ha egyenesen áll. A nézet forgatja a dob falára. */
  private kiir(dt: number): void {
    this.szemely.forEach((p, i) => {
      if (this.lives[i] < 0) return;
      const a = this.arena.actors[i];
      a.z = a.vz = a.freeze = 0;
      if (this.lives[i] === 0) { a.x = a.y = a.vx = a.vy = a.stun = 0; a.grounded = true; if (this.end === Infinity) { p.ota += dt; p.bosszu = Math.max(0, p.bosszu - dt); } return; }
      const all = this.mod === 'csend' && this.end === Infinity;
      a.x = p.x; a.y = p.y + R - DEREK; a.vx = all ? 0 : p.vx; a.vy = all ? 0 : p.vy;
      a.angle = p.nez; a.grounded = p.fold; a.stun = p.kabul;
    });
  }

  // ----------------------------------------------------------------- a zokni

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** A gép arra céloz, aki a legrégebben nem ment föl és nem talált el senkit. */
  private celpont(): number {
    const { rng } = this.arena;
    return this.elok().map((i) => ({ i, k: rng.next() * 9 + this.szemely[i].lusta })).sort((a, b) => b.k - a.k)[0]?.i ?? 0;
  }
  private lelog(by: number, ol: -1 | 1): void {
    const m = ZOKNI_M[this.szakasz - 1] + (ZOKNI_MAX - ZOKNI_M[2]) * this.hajra + 0.06 * (this.elok().length - 3);
    this.zokni = { id: ++this.id, x: ol * oldal(m), y: 4, vy: 0, k: JELZES.zokni - 1 * this.hajra, f: 0, by, m, cel: this.celpont() };
    this.szol('csipp');
  }

  /** A zokni fent lóg, követi, akit kinézett, megáll, lezuhan, és a földön összeesik. */
  private zuhog(dt: number): void {
    const z = this.zokni;
    if (!z) return;
    if (z.f) { if ((z.f += dt) > 0.7 - 0.25 * this.hajra) this.zokni = null; return; }
    const ut = R - ZOKNI_R * z.m, szel = oldal(z.m);
    if (z.k > 0) {
      const elott = z.k, cel = this.szemely[z.cel];
      z.k = Math.max(0, z.k - dt);
      if (z.k > JELZES.zar - 0.3 * this.hajra && this.lives[z.cel] > 0) z.x += Math.max(-4.2 * dt, Math.min(4.2 * dt, Math.max(-szel, Math.min(szel, cel.x)) - z.x));
      z.y = Math.sqrt(ut * ut - z.x * z.x) - 0.35;
      if (elott > JELZES.zar && z.k <= JELZES.zar) this.szol('csipp');
      if (!z.k) this.szol('suhan');
      return;
    }
    z.vy -= NEHEZ * dt; z.y += z.vy * dt;
    let kapott = false;
    for (const i of this.elok()) {
      const p = this.szemely[i];
      if (p.ved > 0 || p.y > z.y - 0.3 * z.m || z.vy > Math.min(p.vy - 3, -5) || Math.abs(p.x - z.x) > ZOKNI_TALAL * z.m || p.y < z.y - 1.2 * z.m) continue;
      this.talal(i, 'zokni');
      p.kabul = Math.max(p.kabul, 0.9); p.vx *= 0.3;
      if (p.fog) this.elenged(p);
      kapott = true;
    }
    if (kapott) { this.zokni = null; this.szunet(); return; } // Magára húzta, vele megy.
    if (Math.hypot(z.x, z.y) >= ut && z.y < 0) { z.y = -Math.sqrt(ut * ut - z.x * z.x); z.vy = 0; z.f = 1e-3; this.szol('puff'); this.szunet(); }
  }

  /** Két zokni közt mindig marad idő fölmászni. Kevés játékosnál több, a hajrában kevesebb. */
  private szunet(): void { this.kovetkezo = this.t + (SZUNET[this.szakasz - 1] - 2 - 1.35 * this.hajra) * [1.7, 1.2, 1][Math.min(2, this.elok().length - 2)]; }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): MosasState { return this.kep ??= this.rogzit(); }
  private rogzit(): MosasState {
    const z = this.zokni;
    return {
      szakasz: this.szakasz, mod: this.mod, k: r(this.k), fi: r4(this.fi), w: r(this.w),
      zokni: z && { id: z.id, x: r(z.x), y: r(z.y), vy: r(z.vy), k: r(z.k), f: r4(z.f), by: z.by, m: r(z.m) },
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))), tap: this.szemely.map((p) => r(p.tap)), fog: this.szemely.map((p) => p.fog), sor: this.szemely.map((p) => p.sor),
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.bemutato.fut || this.t < 1 ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3, bemutato: this.bemutato.allapot(), mosas: this.allapot(),
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 1000) / 1000;
