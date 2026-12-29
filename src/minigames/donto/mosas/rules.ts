import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { MosasBot, type Test } from './bot.ts';
import {
  DEREK, FUT, HALALOS, JELZES, kul, LEFORDUL, MAGNES_R, NEHEZ, OLDAL, PALYA, PORGES, R, RAGACS_R, szog, TALAL, TAPAD, TOLT, VIZ, ZOKNI_R, ZOKNI_TALAL,
  type Baj, type Mod, type MosasState, type Ragacs, type Zokni,
} from './state.ts';

export type Csapda = 'zokni' | 'magnes' | 'ragacs' | 'viz';
const CSAPDAK: readonly Csapda[] = ['zokni', 'magnes', 'zokni', 'viz', 'ragacs', 'viz'];
/** Párok a 2. szakaszban: az egyik oda kerget, ahol a másik vár. */
const PAROK: readonly (readonly [Csapda, Csapda])[] = [['viz', 'zokni'], ['magnes', 'zokni'], ['ragacs', 'magnes'], ['zokni', 'zokni'], ['viz', 'magnes'], ['ragacs', 'zokni']];

/** Az első csapda, a centrifugák kezdete (az első kettő után új szakasz jön) és a tasakok érkezése, mp. */
const ELES = { elso: 2.8, porges: [15.5, 37], tasak: [8.5, 25, 46] };
const PROBA = { elso: 2.8, porges: [10, 27], tasak: [7, 20, 40], vege: 54 };
/** Szakaszonként a dob szögsebessége, és hogy mennyi szünet van két csapda közt. */
const FORGAS = [0.52, 0.64, 0.74], SZUNET = [3.8, 5.8, 2.7];
/** A centrifugában a dob ekkorát forog, de a cipő csúszik: ennyivel sodor. */
const PORGO = 3.1, SODOR = 1.5;
/** Tapadás futva és állva: állva csak kb. 30 fokig viszi fel a dob az embert, futva 60 fokig jut. */
const MU = { fut: 1.75, all: 0.6 };
const UGRAS = 11.5, VEDETT = 2.4, LAPOS = 0.85, MAGNES_FOG = 0.75, RAGAD = 3.2;
/** Ennyi idő alatt lesz teljesen koszos, aki nem kapaszkodik föl: a gép mindig a legkoszosabbra céloz. */
const KOSZ = 15;
const BOSSZU = { alap: 5, tobb: 1.4 };

interface Szemely extends Test {
  baj: Baj; ota: number; tilt: boolean; csucs: number; azik: number; ragad: number; magn: number; kosz: number; bosszu: number; ugrik: number; nez: number; esett: number | null; bot: MosasBot;
}
const BOTOK: Ugyesseg = { react: 0.3, slip: 0.34, daze: 0.12 };

/** Nagymosás: a TAPADÁS a forgó dobhoz ragaszt, az fölvisz, és aki elengedi, az rázuhan a többiekre. */
export class Mosas implements Rules<DontoState> {
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private szakasz: 1 | 2 | 3 = 1;
  private mod: Mod = 'megy';
  private k = 0;
  private porges = 0;
  private kovPorges: number;
  /** A 3. szakaszban néha megrándul, mintha megállna, aztán pörög tovább. */
  private csel = false;
  private fi = 0;
  private w: number;
  private ir: -1 | 1;
  private fordul = 0;
  private kovFordul: number;
  private borda = 0;
  private viz: MosasState['viz'] = null;
  private magnes: (NonNullable<MosasState['magnes']> & { cel: number }) | null = null;
  private zoknik: (Zokni & { cel: number; esik: number })[] = [];
  private ragacs: Ragacs[] = [];
  private tasak: MosasState['tasak'] = null;
  private tasakNo = 0;
  private kovetkezo: number;
  private kovKoszos = 0;
  private sorban: Csapda[] = [];
  private par: number;
  private id = 0;
  private talalt = new Set<number>();
  private kep: MosasState | null = null;
  /** Csapdánként hány életet vitt el, és ki kit lapított: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, private readonly bantas = true) {
    const { actors, rng, playing } = arena;
    this.terv = arena.practice ? PROBA : ELES;
    this.kovetkezo = this.terv.elso;
    this.kovPorges = this.terv.porges[0];
    this.kovFordul = rng.range(7, 9);
    this.ir = rng.chance(0.5) ? 1 : -1;
    this.w = this.ir * FORGAS[0];
    this.par = rng.int(0, PAROK.length - 1);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    // A dob alján sorakoznak, véletlen sorrendben.
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.szemely = actors.map((_, i) => {
      const th = (Math.max(0, sor.indexOf(i)) - (sor.length - 1) / 2) * 0.34;
      return {
        i, x: Math.sin(th) * PALYA, y: -Math.cos(th) * PALYA, vx: 0, vy: 0, th, om: 0, fold: true, fog: 0, tap: 1, ved: 0, kabul: 0,
        baj: '', ota: 9, tilt: false, csucs: -PALYA, azik: 0, ragad: 0, magn: 0, kosz: 0, bosszu: 2.5, ugrik: 0, nez: 0, esett: this.lives[i] < 0 ? null : Infinity, bot: new MosasBot(arena, i, ugyes, bantas),
      };
    });
  }

  get done(): boolean { return this.t >= this.end + 3; }
  /** A leálláskor elhallgat a zene. */
  get tension(): number | null { return this.win.length ? 0.08 : this.mod === 'csend' ? null : this.mod === 'porog' ? 1 : Math.min(0.9, 0.3 + this.t / 105); }

  spawn(i: number): { x: number; z: number; angle: number } { return { x: this.szemely[i].x, z: 0, angle: 0 }; }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'hold', label: 'TAPADÁS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJ ZOKNI ÁZIK...' : 'DOBJ BE EGY ZOKNIT!',
      buttons: [{ action: 'left', label: 'BALRÓL' }, { action: 'right', label: 'JOBBRÓL' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || this.zoknik.length >= 5) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      this.zokni(i, action === 'left' ? -1 : 1);
      return;
    }
    if (action !== 'jump') return; // A TAPADÁS lenyomását és elengedését az `arena.holding` mutatja, lépésenként.
    if (p.ragad > 0) { p.ragad -= RAGAD / 5; this.arena.emit({ type: 'cue', slot: i, cue: 'tikk' }); } else p.ugrik = 0.13;
  }
  /** Elengedte a TAPADÁST: azonnal leválik, nem a következő lépésben. */
  release(i: number, action: Action): void {
    const p = this.szemely[i];
    if (action === 'hold' && p.fog === 1 && this.lives[i] > 0) this.elenged(p);
  }

  bot(i: number, dt: number): void {
    const { arena } = this;
    arena.steer(i, 0, 0);
    if (this.t < 0.9 || this.win.length || this.end < Infinity) { arena.hold(i, false); return; }
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.9)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (this.lives[i] <= 0) return;
    this.szemely[i].bot.step(this.allapot(), this.szemely[i], this.elok().map((j) => this.szemely[j]), dt, () => this.press(i, 'jump'));
  }

  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }

  step(dt: number): void {
    this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.elok().length) { this.end = this.t; return; }
    this.gep(dt);
    if (this.mod === 'megy' && this.t >= this.kovetkezo) this.kiad();
    // Aki csupa kosz (legyek körözik), annak külön zokni jár, amíg föl nem kapaszkodik, vagy el nem talál valakit.
    if (this.mod === 'megy' && this.t >= this.kovKoszos && this.elok().some((i) => this.szemely[i].kosz >= 1)) {
      this.kovKoszos = this.t + 2.8;
      this.dob('zokni');
    }
    // A csend alatt minden megáll a levegőben.
    if (this.mod !== 'csend') {
      this.zuhog(dt);
      this.vonz(dt);
      this.azik(dt);
      this.ragad(dt);
      this.mozog(dt);
      this.razuhan();
      this.tasakol(dt);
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

  private gep(dt: number): void {
    const { rng } = this.arena;
    let cel = this.ir * FORGAS[this.szakasz - 1], gyors = 3;
    if (this.mod === 'megy') {
      if (this.t >= this.kovPorges) this.modba('fel');
      else if (this.t >= this.kovFordul && this.kovPorges - this.t > 4 && !this.fordul) { this.fordul = JELZES.fordul; this.szol('ajto'); }
      if (this.fordul > 0) {
        this.fordul -= dt;
        if (this.fordul < 0.5) cel = 0; // Lelassul, mielőtt megfordul.
        if (this.fordul <= 0) { this.fordul = 0; this.ir = -this.ir as -1 | 1; this.kovFordul = this.t + rng.range(6, 9); this.szol('dobb'); }
      }
    } else {
      const elott = this.k;
      this.k -= dt;
      if (this.mod === 'fel') { cel = this.ir * PORGO; gyors = 1.6; if (this.k <= 0) this.modba('porog'); }
      else if (this.mod === 'porog') {
        cel = this.ir * PORGO; gyors = 5;
        // Három lámpa alszik ki egymás után, aztán leáll.
        for (const m of [2.1, 1.4, 0.7]) if (elott > m && this.k <= m) this.szol('tikk');
        if (this.k <= 0) {
          if (this.csel) { this.csel = false; this.k = rng.range(0.9, 1.5); this.w *= 0.25; this.szol('puff'); } else this.modba('csend');
        }
      } else if (this.mod === 'csend') { this.w = 0; cel = 0; if (this.k <= 0) this.modba('potyog'); }
      else { cel = 0; if (this.k <= 0) this.modba('megy'); }
    }
    this.w += (cel - this.w) * (1 - Math.exp(-gyors * dt));
    this.fi = (this.fi + this.w * dt) % (Math.PI * 2);
    this.borda += ((this.szakasz > 1 && (this.mod === 'megy' || this.mod === 'potyog') ? 1 : 0) - this.borda) * (1 - Math.exp(-4 * dt));
  }

  private modba(mod: Mod): void {
    const { rng } = this.arena;
    this.mod = mod;
    if (mod === 'fel') {
      this.k = PORGES.fel; this.fordul = 0;
      this.csel = this.szakasz === 3 && rng.chance(0.4);
      this.magnes = null;
      if (this.viz) this.viz.k = Math.min(this.viz.k, -VIZ.tart); // A centrifuga kinyomja a vizet.
      this.szol('ajto');
    }
    if (mod === 'porog') this.k = PORGES.tart;
    if (mod === 'csend') {
      this.k = PORGES.csend;
      this.porges++;
      if (this.porges <= 2) this.szakasz = (this.porges + 1) as 2 | 3;
      this.szol('dobb');
      for (const i of this.elok()) { const p = this.szemely[i]; p.ragad = 0; if (p.fog && p.magn <= 0) p.fog = 0; }
    }
    if (mod === 'potyog') {
      this.k = PORGES.potyog;
      // Mindenki egyszerre: aki nem az alján van, lepotyog.
      for (const i of this.elok()) { const p = this.szemely[i]; p.om = 0; p.vx = p.vy = 0; p.csucs = p.y; if (p.y > -PALYA * 0.5) p.fold = false; }
      for (const z of this.zoknik) if (!z.k) { z.vx = z.vy = 0; if (z.y > -R * 0.5) z.f = 0; }
      this.szol('suhan');
    }
    if (mod === 'megy') {
      this.k = 0;
      this.ir = rng.chance(0.5) ? 1 : -1;
      this.kovFordul = this.t + rng.range(5, 8);
      this.kovetkezo = this.t + 0.3;
      this.kovPorges = this.terv.porges[this.porges] ?? this.t + Math.max(3.6, 7.2 - 0.9 * (this.porges - 2));
    }
  }

  // --------------------------------------------------------------- a játékosok

  private get porog(): boolean { return this.mod === 'porog' || (this.mod === 'fel' && this.k < 0.6); }

  /** Elengedi a falat: a felső felén leválik, alul csúszni kezd. */
  private elenged(p: Szemely): void {
    p.fog = 0; p.ragad = 0;
    if (Math.cos(p.th) < 0.2) this.levalik(p);
  }
  private levalik(p: Szemely): void {
    p.fold = false; p.fog = 0;
    p.vx = Math.cos(p.th) * p.om * PALYA; p.vy = Math.sin(p.th) * p.om * PALYA;
    p.csucs = p.y;
  }

  private mozog(dt: number): void {
    const { arena } = this;
    for (const i of this.elok()) {
      const p = this.szemely[i], a = arena.actors[i], tart = arena.holding(i);
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.ugrik = Math.max(0, p.ugrik - dt); p.kabul = Math.max(0, p.kabul - dt);
      p.kosz = Math.min(1, p.kosz + dt / KOSZ);
      if (!tart) p.tilt = false;
      if (p.magn > 0) { this.magnesen(p, dt); continue; }
      const st = arena.stick(i), fut = p.kabul > 0 ? 0 : 1, lapos = p.baj === 'lapos' && p.ota < LAPOS;
      const fogna = tart && !p.tilt && p.kabul <= 0 && this.mod !== 'potyog';
      if (p.fold) {
        if (p.ugrik > 0 && p.kabul <= 0 && p.ragad <= 0) { this.ugor(p); arena.emit({ type: 'jump', slot: i }); continue; }
        const volt = p.fog;
        p.fog = p.ragad > 0 ? 2 : fogna ? 1 : 0;
        if (volt && !p.fog) this.elenged(p);
        if (!volt && p.fog === 1) arena.emit({ type: 'grab', slot: i });
        if (p.fold) this.falon(p, st.x * Math.cos(p.th) - st.z * Math.sin(p.th), fut, lapos, dt);
      } else this.levegoben(p, st.x * fut, tart, fogna, dt);
      // Tapadás: fogy, amíg a dob viszi; a centrifugában nem kell hozzá erő.
      if (p.fog === 1 && !this.porog) {
        const elott = p.tap * TAPAD;
        p.tap = Math.max(0, p.tap - dt / TAPAD);
        for (const m of [0.9, 0.6, 0.3]) if (elott > m && p.tap * TAPAD <= m) arena.emit({ type: 'cue', slot: i, cue: 'tikk' });
        if (p.tap <= 0) { p.tilt = true; this.elenged(p); }
        if (Math.abs(p.th) > 1.75) p.kosz = 0;
      } else if (p.fold && !p.fog) p.tap = Math.min(1, p.tap + dt / TOLT);
      // Csak akkor kopog, ha tényleg fut.
      const elore = Math.abs(p.om - (p.fog ? this.w : 0)) * PALYA;
      if (Math.abs(st.x) + Math.abs(st.z) > 0.15 && fut && (p.fold ? elore > 1 : true)) p.nez = Math.sign(p.fold ? p.om : st.x) * 1.15; else p.nez *= Math.exp(-6 * dt);
    }
    this.tolakszik(dt);
  }

  private falon(p: Szemely, irany: number, fut: number, lapos: boolean, dt: number): void {
    const porog = this.porog, vizes = !!this.viz && this.viz.k < 0 && p.y - DEREK * Math.cos(p.th) < -R + this.viz.h - 0.2;
    if (p.fog || (lapos && Math.cos(p.th) > 0.3)) p.om = this.w;
    else {
      const kar = Math.max(-1, Math.min(1, irany * 1.9)) * fut, sin = Math.sin(p.th), cos = Math.cos(p.th);
      const viz = porog ? this.ir * SODOR : this.w, cel = viz + kar * FUT * (vizes ? 0.85 : 1) / PALYA;
      const nyomo = porog ? 45 : NEHEZ * Math.max(0, cos + 0.12) + p.om * p.om * PALYA, max = nyomo * (kar ? MU.fut : MU.all);
      p.om += Math.max(-max, Math.min(max, (cel - p.om) * PALYA * 11)) / PALYA * dt;
      if (!porog) p.om -= NEHEZ * sin / PALYA * dt;
      p.th += p.om * dt;
      if (!porog && Math.cos(p.th) < -0.12) { this.kiszamol(p); this.levalik(p); return; }
      this.bordak(p, dt);
      if (!p.fold) return;
      p.th = kul(p.th, 0);
      this.kiszamol(p);
      return;
    }
    p.th = kul(p.th + p.om * dt, 0);
    this.kiszamol(p);
  }
  private kiszamol(p: Szemely): void {
    p.x = Math.sin(p.th) * PALYA; p.y = -Math.cos(p.th) * PALYA;
    p.vx = Math.cos(p.th) * p.om * PALYA; p.vy = Math.sin(p.th) * p.om * PALYA;
  }

  /** A borda maga előtt tolja, aki nem ugorja át, és fölviszi, amíg le nem gurul róla. */
  private bordak(p: Szemely, dt: number): void {
    if (this.borda < 0.6) return;
    const fel = 0.82 / PALYA;
    for (let n = 0; n < 3; n++) {
      const b = this.fi + n * Math.PI * 2 / 3, d = kul(p.th, b);
      if (Math.abs(d) >= fel) continue;
      p.th += (d < 0 ? -fel - d : fel - d) * Math.min(1, dt * 30);
      const elol = Math.sign(d || 1) === Math.sign(this.w);
      if (elol ? p.om * Math.sign(this.w) < Math.abs(this.w) : p.om * Math.sign(this.w) > Math.abs(this.w)) p.om = this.w;
    }
  }

  private ugor(p: Szemely): void {
    const n = { x: -Math.sin(p.th), y: Math.cos(p.th) }, fent = p.fog && n.y < 0;
    if (p.fog) p.om = this.w;
    this.levalik(p);
    // A mennyezetről lefelé rúgja el magát: gyorsabban ér le. Alulról inkább fölfelé ugrik.
    if (fent || this.porog) { p.vx += n.x * 8; p.vy += n.y * 8; } else { p.vx += n.x * UGRAS * 0.42; p.vy = Math.max(p.vy, 0) * 0.5 + UGRAS * (0.62 + 0.38 * Math.max(0, n.y)); }
    p.ugrik = 0;
  }

  private levegoben(p: Szemely, kar: number, tart: boolean, fogna: boolean, dt: number): void {
    const { arena } = this;
    if (this.porog) {
      // A pörgés mindenkit a falhoz lapít.
      const d = Math.hypot(p.x, p.y) || 1; p.vx += p.x / d * 60 * dt; p.vy += (p.y / d * 60) * dt;
    } else {
      p.vy = Math.max(-26, p.vy - NEHEZ * dt);
      if (Math.abs(p.vx) < 6 || Math.sign(kar) !== Math.sign(p.vx)) p.vx += kar * 12 * dt;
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
    // Mellé esett: minél magasabbról, annál tovább szédül. A zokni és a víz felfogja.
    if (this.puha(p.x, p.y)) { arena.emit({ type: 'safe', slot: p.i, cue: 'puff' }); return; }
    if (p.ved <= 0 || p.baj !== 'mag') p.kabul = this.mod === 'potyog' ? 0.35 : Math.min(0.85, 0.3 + (eses - HALALOS) * 0.09);
    p.om *= 0.2;
    if (tart) p.tilt = true;
    arena.emit({ type: 'drop', slot: p.i, cue: 'puff' });
  }
  private puha(x: number, y: number): boolean {
    return (!!this.viz && this.viz.k < 0 && y - DEREK * 0.6 < -R + this.viz.h) || this.zoknik.some((z) => z.f && Math.hypot(z.x - x, z.y - y) < 1.7);
  }

  /** Puhán széttolják egymást: átférnek, de két ember nem állhat egy ponton. Ettől senki nem repül el. */
  private tolakszik(dt: number): void {
    const e = this.elok();
    for (const i of e) for (const j of e) {
      const p = this.szemely[i], q = this.szemely[j];
      if (i >= j || !p.fold || !q.fold || p.magn > 0 || q.magn > 0) continue;
      const d = kul(p.th, q.th), sz = 1.45 / PALYA;
      if (Math.abs(d) >= sz) continue;
      // Aki tapad, azt alig lehet arrébb tolni; a centrifugában viszont csak pár ember fér el fönt.
      const el = (sz - Math.abs(d)) * (d < 0 ? -1 : 1) * dt, ero = (r: Szemely) => (this.porog ? 9 : r.fog ? 2.6 : 6);
      p.th += el * ero(p); q.th -= el * ero(q);
    }
  }

  /** A mechanika lényege: aki magasról érkezik valakire, kilapítja, és visszapattan. */
  private razuhan(): void {
    if (this.porog) return;
    const e = this.elok();
    for (const i of e) {
      const p = this.szemely[i];
      if (p.fold || p.magn > 0 || p.vy > -7 || p.csucs - p.y < HALALOS) continue;
      for (const j of e) {
        const q = this.szemely[j];
        if (j === i || q.magn > 0 || q.vy < p.vy + 5 || q.y > p.y + 0.1 || Math.abs(q.x - p.x) > TALAL || Math.hypot(q.x - p.x, q.y - p.y) > 1.75) continue;
        const vedett = q.ved > 0;
        p.vy = 9.5; p.vx = (p.x >= q.x ? 1 : -1) * 2.2; p.csucs = p.y; p.tap = 1; p.kosz = 0;
        if (!vedett) {
          if (this.bantas) this.talal(j, 'lapos', i);
          q.kabul = LAPOS; q.ragad = 0;
          if (q.fog) q.tilt = true;
          if (q.fold) { if (q.fog) this.elenged(q); q.om = this.w; } else { q.vy = p.vy - 30; q.csucs = q.y; }
        }
        this.arena.emit({ type: 'safe', slot: i, cue: 'pukk' });
        break;
      }
    }
  }

  private talal(i: number, baj: Baj, by?: number): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    this.elvitt[baj] = (this.elvitt[baj] ?? 0) + 1;
    p.ved = VEDETT; p.baj = baj; p.ota = 0; p.azik = 0;
    this.arena.emit({ type: 'hit', slot: i, by, cue: baj === 'ment' ? 'loccs' : baj === 'mag' ? 'csipp' : 'puff' });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice) {
      for (const i of talalt) this.lives[i]--;
      if (!this.elok().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) { this.szemely[i].esett = this.t; arena.hold(i, false); arena.emit({ type: 'out', slot: i, cue: 'ki' }); }
      const elok = this.elok();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        const p = this.szemely[elok[0]];
        p.fog = 0; p.ragad = p.magn = p.kabul = 0;
        if (p.fold && Math.cos(p.th) < 0.2) this.levalik(p);
        award(arena, beaten(this.szemely.map((q) => q.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a dob megáll, a csapdák eltűnnek, a győztes az aljára érkezik. */
  private lecseng(dt: number): void {
    this.zoknik = []; this.ragacs = []; this.viz = this.magnes = this.tasak = null; this.mod = 'megy'; this.k = this.fordul = 0;
    this.w *= Math.exp(-2.5 * dt); this.fi += this.w * dt; this.borda *= Math.exp(-3 * dt);
    for (const i of this.elok()) {
      const p = this.szemely[i];
      p.ota += dt; p.ved = 0; p.kabul = 0; p.magn = 0; p.fog = 0; p.nez = 0; p.tap = 1; p.kosz = 0;
      if (p.fold) { p.om = -p.th * 3; p.th += p.om * dt; this.kiszamol(p); } else { this.levegoben(p, 0, false, false, dt); p.kabul = 0; }
      this.arena.actors[i].drainEvents();
    }
    for (const p of this.szemely) if (this.lives[p.i] === 0) p.ota += dt;
    this.kiir(dt);
  }

  /** A figurák helye: a derék a pont, a talpa ennyivel lejjebb, ha egyenesen áll. A nézet forgatja a dob falára. */
  private kiir(dt: number): void {
    this.szemely.forEach((p, i) => {
      if (this.lives[i] < 0) return;
      const a = this.arena.actors[i];
      if (this.lives[i] === 0) { a.x = 0; a.y = 0; a.z = 0; a.vx = a.vy = a.vz = 0; a.grounded = true; a.stun = 0; if (this.end === Infinity) { p.ota += dt; p.bosszu = Math.max(0, p.bosszu - dt); } return; }
      const all = this.mod === 'csend' && this.end === Infinity;
      a.x = p.x; a.y = p.y + R - DEREK; a.z = 0; a.vx = all ? 0 : p.vx; a.vy = all ? 0 : p.vy; a.vz = 0;
      a.angle = p.nez; a.grounded = p.fold; a.stun = p.kabul; a.freeze = 0;
    });
  }

  // ---------------------------------------------------------------- a csapdák

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** A gép a legkoszosabbat mossa: arra céloz, aki rég nem kapaszkodott föl. */
  private celpont(): number {
    const { rng } = this.arena, elok = this.elok(), foglalt = [this.magnes?.cel, ...this.zoknik.filter((z) => z.k > 0).map((z) => z.cel)];
    return elok.map((i) => ({ i, k: rng.next() * 0.55 + this.szemely[i].kosz - (foglalt.includes(i) ? 2 : 0) })).sort((a, b) => b.k - a.k)[0]?.i ?? 0;
  }

  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz;
    if (k === 2) {
      this.par = (this.par + rng.int(1, PAROK.length - 1)) % PAROK.length;
      for (const c of PAROK[this.par]) this.dob(c);
      this.kovetkezo = this.t + SZUNET[1];
      return;
    }
    if (!this.sorban.length) this.sorban = rng.shuffle([...CSAPDAK]);
    this.dob(this.sorban.pop()!);
    if (this.t > 66 && rng.chance(this.elok().length < 4 ? 0.95 : 0.55)) this.dob('zokni'); // Hosszú meccs végén egyre több a ruha.
    this.kovetkezo = this.t + SZUNET[k - 1] * (k === 3 ? (1 - 0.78 * clamp01((this.t - 56) / 26)) * (this.elok().length < 4 ? 0.72 : 1) : 1);
  }
  dob(c: Csapda): void {
    if (c === 'zokni') this.zokni(-1, this.arena.rng.chance(0.5) ? 1 : -1);
    if (c === 'magnes' && !this.magnes) { this.magnes = { x: 0, k: JELZES.magnes, cel: this.celpont() }; this.szol('csipp'); }
    if (c === 'viz' && !this.viz) { this.viz = { k: JELZES.viz, h: 0 }; this.szol('loccs'); }
    if (c === 'ragacs') {
      const p = this.szemely[this.celpont()], a = p.fold ? p.th + this.arena.rng.range(-0.4, 0.4) : this.arena.rng.range(-0.6, 0.6);
      this.ragacs.push({ id: ++this.id, a: Math.max(-1, Math.min(1, a)), k: JELZES.ragacs });
      if (this.ragacs.length > 3) this.ragacs.shift();
    }
  }
  private zokni(by: number, ol: -1 | 1): void {
    if (this.zoknik.length >= 4) return;
    this.zoknik.push({ id: ++this.id, x: ol * OLDAL, y: 3, vx: 0, vy: 0, k: JELZES.zokni, f: 0, by, cel: this.celpont(), esik: 0 });
    this.szol('csipp');
  }

  /** Az óriászokni fent lóg, követi a célpontját, lezuhan, aztán a dob újra fölviszi. Másodszorra elnyeli a gép. */
  private zuhog(dt: number): void {
    const ut = R - ZOKNI_R, szel = OLDAL;
    this.zoknik = this.zoknik.filter((z) => {
      if (z.k > 0) {
        const elott = z.k, cel = this.szemely[z.cel];
        z.k = Math.max(0, z.k - dt);
        if (z.k > JELZES.zar && this.lives[z.cel] > 0) z.x += Math.max(-6.5 * dt, Math.min(6.5 * dt, Math.max(-szel, Math.min(szel, cel.x)) - z.x));
        z.x = Math.max(-szel, Math.min(szel, z.x)); z.y = Math.sqrt(ut * ut - z.x * z.x) - 0.35;
        if (elott > JELZES.zar && z.k <= JELZES.zar) this.szol('csipp');
        if (!z.k) this.szol('suhan');
        return true;
      }
      if (z.f) {
        const a = szog(z.x, z.y) + (this.porog ? this.ir * SODOR : this.w) * dt;
        z.x = Math.sin(a) * ut; z.y = -Math.cos(a) * ut; z.vx = Math.cos(a) * this.w * ut; z.vy = Math.sin(a) * this.w * ut;
        if (!this.porog && Math.abs(a) > LEFORDUL && a * this.w > 0) z.f = 0;
        return true;
      }
      if (this.porog) { const d = Math.hypot(z.x, z.y) || 1; z.vx += z.x / d * 60 * dt; z.vy += z.y / d * 60 * dt; } else z.vy -= NEHEZ * dt;
      z.x += z.vx * dt; z.y += z.vy * dt;
      if (z.vy < -6 && !this.porog) for (const i of this.elok()) {
        const p = this.szemely[i];
        if (p.ved > 0 || p.magn > 0 || p.y > z.y + 0.6 || z.vy > p.vy - 5 || Math.abs(p.x - z.x) > ZOKNI_TALAL || Math.hypot(p.x - z.x, p.y - z.y) > 1.8) continue;
        this.talal(i, 'zokni');
        p.kabul = Math.max(p.kabul, 0.8); p.vx *= 0.3;
        if (p.fog) this.elenged(p);
        return false; // Magára húzta, vele megy.
      }
      const d = Math.hypot(z.x, z.y), ki = z.vx * z.x + z.vy * z.y;
      if (d < ut || ki <= 0) return true;
      z.x *= ut / d; z.y *= ut / d;
      if (z.y > 0 && !this.porog) { z.vx -= ki / d * z.x / ut; z.vy -= ki / d * z.y / ut; return true; }
      z.f = 1;
      this.szol('puff');
      // Felszívja a vizet: aki bedobja, a többieknek is segít.
      if (this.viz && this.viz.k < 0 && z.y < -R + this.viz.h) this.viz.k -= 1.2;
      return ++z.esik < 2;
    });
  }

  /** A mágnes a célpontja fölé áll, aztán minden vascipőt fölránt, ami alatta van. */
  private vonz(dt: number): void {
    const m = this.magnes;
    if (!m) return;
    const elott = m.k, cel = this.szemely[m.cel];
    m.k -= dt;
    if (m.k > JELZES.zar && this.lives[m.cel] > 0) m.x += Math.max(-4.6 * dt, Math.min(4.6 * dt, Math.max(-OLDAL, Math.min(OLDAL, cel.x)) - m.x));
    for (const n of [1.5, 1.1, JELZES.zar]) if (elott > n && m.k <= n) this.szol('csipp');
    if (elott > 0 && m.k <= 0) this.szol('ajto');
    if (m.k <= 0 && m.k > -0.3) for (const i of this.elok()) {
      const p = this.szemely[i];
      if (p.ved > 0 || p.magn > 0 || Math.abs(p.x - m.x) > MAGNES_R) continue;
      this.talal(i, 'mag');
      p.magn = MAGNES_FOG; p.fold = false; p.fog = 0; p.ragad = 0;
    }
    if (m.k < -1.1) this.magnes = null;
  }
  private magnesen(p: Szemely, dt: number): void {
    p.magn -= dt;
    const m = this.magnes, x = m ? m.x + (p.i % 3 - 1) * 0.55 : p.x, y = Math.sqrt(PALYA * PALYA - x * x) - 1.3;
    const nx = p.x + (x - p.x) * (1 - Math.exp(-14 * dt)), ny = p.y + (y - p.y) * (1 - Math.exp(-14 * dt));
    p.vx = (nx - p.x) / dt; p.vy = (ny - p.y) / dt; p.x = nx; p.y = ny; p.csucs = ny;
    if (p.magn <= 0) { p.magn = 0; p.vx = p.vy = 0; p.tap = Math.max(p.tap, 0.4); }
  }

  /** Forró lúg a dob alján: aki benne marad, összemegy, mint a gyapjú. */
  private azik(dt: number): void {
    const v = this.viz;
    if (v) {
      const elott = v.k;
      v.k -= dt;
      if (elott > 0 && v.k <= 0) this.szol('loccs');
      const cel = v.k < 0 && v.k > -VIZ.tart ? VIZ.magas : 0;
      v.h += Math.max(-3 * dt, Math.min(2.6 * dt, cel - v.h));
      if (v.k <= -VIZ.tart && v.h <= 0.01) this.viz = null;
      else if (v.k < 0) this.ragacs = this.ragacs.filter((r) => r.k > 0 || Math.cos(r.a) * R < R - v.h); // Lemossa a ragacsot.
    }
    for (const i of this.elok()) {
      const p = this.szemely[i], talp = p.y - DEREK * (p.fold ? Math.cos(p.th) : 1);
      const benne = !!v && v.k < 0 && v.h > 0.6 && p.magn <= 0 && talp < -R + v.h - 0.35;
      p.azik = benne && p.ved <= 0 ? p.azik + dt / VIZ.azik : Math.max(0, p.azik - dt * 1.6);
      if (p.azik >= 1) {
        // Kiköpi a víz: így látszik, mekkorára ment össze.
        this.talal(i, 'ment');
        if (p.fold) { p.ragad = 0; this.levalik(p); }
        p.vy = 12; p.vx *= 0.4;
      }
    }
  }

  /** Rágó a zsebből: a falra ragad, és aki rálép, azt a dob elviszi. */
  private ragad(dt: number): void {
    this.ragacs = this.ragacs.filter((r) => {
      const elott = r.k;
      r.k -= dt;
      if (r.k > 0) return true;
      if (elott > 0) this.szol('puki');
      r.a = kul(r.a + this.w * dt, 0);
      if (!this.porog && this.mod !== 'potyog') for (const i of this.elok()) {
        const p = this.szemely[i];
        if (!p.fold || p.ragad > 0 || p.magn > 0 || p.ved > 0 || Math.abs(kul(p.th, r.a)) * R > RAGACS_R) continue;
        p.ragad = RAGAD; p.fog = 2;
        this.arena.emit({ type: 'grab', slot: i, cue: 'puki' });
        return false;
      }
      return r.k > -11;
    });
    for (const i of this.elok()) {
      const p = this.szemely[i];
      if (p.ragad <= 0) continue;
      p.ragad -= dt;
      // Fent elereszti: a ragacs ingyen lift is lehet.
      if (p.ragad <= 0 || (Math.abs(p.th) > 2.75 && p.th * this.w > 0)) this.elenged(p);
    }
  }

  private tasakol(dt: number): void {
    const { rng, emit } = this.arena;
    if (this.mod === 'megy' && this.tasakNo < this.terv.tasak.length && this.t >= this.terv.tasak[this.tasakNo]) {
      this.tasakNo++;
      this.tasak = { x: rng.range(-1.3, 1.3), t: 0 };
      this.szol('ding');
    }
    const f = this.tasak;
    if (!f) return;
    f.t += dt;
    if (f.t < 0.5) return;
    // Aki közelebb van, azé.
    const y = Math.sqrt((R - 0.9) ** 2 - f.x * f.x), tav = (i: number) => Math.hypot(this.szemely[i].x - f.x, this.szemely[i].y - y);
    const ki = this.elok().filter((i) => tav(i) < 1.65 && this.szemely[i].magn <= 0).sort((i, j) => tav(i) - tav(j))[0];
    if (ki === undefined) return;
    this.tasak = null;
    if (!this.arena.practice) this.lives[ki] = Math.min(MAXELET, this.lives[ki] + 1);
    emit({ type: 'safe', slot: ki, cue: 'ding' });
  }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): MosasState { return this.kep ??= this.rogzit(); }
  private rogzit(): MosasState {
    // A szakasz a centrifuga leállásakor vált.
    const mp = this.porges > 1 || this.win.length ? 0 : this.mod === 'fel' ? this.k + PORGES.tart : this.mod === 'porog' ? this.k : 0;
    return {
      szakasz: this.szakasz, valt: r(mp), mod: this.mod, k: r(this.k), fi: r4(this.fi), w: r(this.w), fordul: r(this.fordul), borda: r(this.borda),
      viz: this.viz && { k: r(this.viz.k), h: r(this.viz.h) }, magnes: this.magnes && { x: r(this.magnes.x), k: r(this.magnes.k) },
      zoknik: this.zoknik.map((z) => ({ id: z.id, x: r(z.x), y: r(z.y), vx: r(z.vx), vy: r(z.vy), k: r(z.k), f: z.f, by: z.by })), ragacs: this.ragacs.map((q) => ({ id: q.id, a: r(q.a), k: r(q.k) })),
      tasak: this.tasak && { x: r(this.tasak.x), t: r(this.tasak.t) },
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))), tap: this.szemely.map((p) => r(p.tap)), fog: this.szemely.map((p) => p.fog), kosz: this.szemely.map((p) => r(p.kosz)), azik: this.szemely.map((p) => r(p.azik)),
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.t < this.terv.elso ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3 && !this.tasak && this.tasakNo >= this.terv.tasak.length, mosas: this.allapot(),
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 1000) / 1000;
