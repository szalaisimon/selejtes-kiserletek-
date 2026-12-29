import type { Actor } from '../../../game/actor.ts';
import { collideActors } from '../../../game/contact.ts';
import type { Block, Level } from '../../../game/level.ts';
import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01, smooth } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { ToronyBot } from './bot.ts';
import {
  ALAPMERET, BARD, bardHegy, CSO, CSONT, csoVeg, elerheto, EMELET, FEL, FELHO, GEJZIR, HOROG, HULLAM, hullamzas, JELZES, LAB, LABERT, LOG, MASZIK, NYUL, RANT, REPED, RUGO_R, tavol, TETO, ULLO_R, VALT,
  type Baj, type Bard, type Cso, type Hullam, type Kep, type Mod, type Polc, type PolcFajta, type Ullo,
} from './state.ts';

export type Csapda = 'hullam' | 'rugo' | 'cso' | 'bard';
const CSAPDAK: readonly Csapda[] = ['hullam', 'rugo', 'cso', 'bard'];
/** Párok a 2. szakaszban: az egyik oda kerget, ahol a másik vár. */
const PAROK: readonly (readonly [Csapda, Csapda])[] = [['bard', 'hullam'], ['cso', 'hullam'], ['rugo', 'cso'], ['bard', 'rugo'], ['rugo', 'hullam']];

/** Az első csapda, a szakaszok kezdete és a tasakok érkezése, mp. A próba tömörített: mindenből látni valamit. */
const ELES = { elso: 4, szakasz: [0, 16, 37], tasak: [10, 19, 27, 34] };
const PROBA = { elso: 3.6, szakasz: [0, 14, 31], tasak: [9, 20], vege: 52 };
/** Induláskor a sav szintje, aztán ennyi mp alatt ér föl a rendes helyére. Szakaszonként ilyen gyorsan süllyed a torony. */
const SAV = { be: -2.4, rendes: [0.9, 1.9], ido: 7 }, TEMPO = [0.55, 1];
/** E fölött az első mászó húzza maga után a savat. */
const HUZ = { y: 7.8, ero: 0.75 };
/** A csúcs helye a képen, és hogy a sav meddig emelkedik alatta. */
const CSUCS = { y: 7.3, w: 2.1 };
const VEDETT = 2, /** Ennyi ideig sziszeg a talpa, mielőtt elkapja a sav. */ AZIK = 0.24, LAPOS = 0.85, PATTAN = 15.5;
/** A kapás ennyi ideig tart, és ennyi ideig nem próbálhatja újra, ha nem fogott semmit. */
const KAPAS = { tart: 0.26, szunet: 0.16 };
/** A csúcson az első özönvíz ideje, és ennyi mp-enként jön a többi. */
const OZON = [9, 15];
/** A kieső ennyi mp-enként dobhat, és minden további kieső ennyivel lassítja. */
const BOSSZU = { alap: 6.5, tobb: 2 };

/** Ami a sav előtt utoljára történt vele: a méréshez, és hogy tudjuk, mi juttatta bele. */
type Ok = 'rant' | 'lanc' | 'raz' | 'polc' | 'rugo' | 'cso' | 'fej' | 'bard';
interface Szemely {
  ved: number; baj: Baj; ota: number; azik: number; all: number; bosszu: number; esett: number | null; bot: ToronyBot;
  mod: Mod; /** A mostani mód óta eltelt idő. */ mt: number; polc: number; u: number; kit: number; ero: number; raz: number;
  /** Még ennyi ideig nyúl; ennyi ideig nem nyúlhat; ennyi ideig nem foghatják meg a lábát. */ kap: number; szunet: number; csuszos: number;
  /** A fogás pillanatában mért eltérés, gyorsan nullára csökken: így nem ugrik a kép. */ ox: number; oy: number;
  /** Ennyi ideje húzza lefelé a kart. */ le: number;
  /** Pattant már valaki fején, mióta a földön állt. */ pattant: boolean;
  ok: Ok | null; okt: number; cel: { x: number; y: number }; honnan: { x: number; y: number };
}
interface P extends Polc { v: number; kor: number; block: Block }

/** Átlagos bot: a mászás közben figyel, de nem tökéletesen. */
const BOTOK: Ugyesseg = { react: 0.42, slip: 0.16, daze: 0.2 };

/** Savtorony: alulról jön a sav, polcról polcra kapaszkodva mászunk, és lerántjuk egymást. */
export class Torony implements Rules<DontoState> {
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  private readonly terv: typeof ELES & { vege?: number };
  private readonly helyek: number[];
  private szakasz: 1 | 2 | 3 = 1;
  private polcok: P[] = [];
  /** A legfelső kész emelet polcai: erre épül a következő. */
  private felso: P[] = [];
  private sav = SAV.be;
  private ut = 0;
  private tempo = 0;
  private csucs: P | null = null;
  private lufi = 1;
  private lufiOl = 1;
  private hullam: Hullam | null = null;
  /** A mentőhorog, és hogy mikor jön a következő özönvíz. */
  private horog: P | null = null;
  private ozon = 0;
  private bardok: (Bard & { volt: number })[] = [];
  private rugok: { id: number; x: number; y: number; k: number; p: number }[] = [];
  private cso: (Cso & { p: number }) | null = null;
  private ullok: (Ullo & { v: number; volt: boolean })[] = [];
  private tasak: { p: number; u: number } | null = null;
  private tasakDb = 0;
  private id = 0;
  private kovetkezo: number;
  private sorban: Csapda[];
  private par: number;
  private talalt = new Set<number>();
  private kep: Kep | null = null;
  /** Ami miatt az életek elvesztek: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, bantos = true) {
    const { actors, rng, playing } = arena;
    this.terv = arena.practice ? PROBA : ELES;
    this.kovetkezo = this.terv.elso;
    this.sorban = rng.shuffle([...CSAPDAK]);
    this.par = rng.int(0, PAROK.length - 1);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    this.szemely = actors.map((_, i) => ({
      ved: 0, baj: '', ota: 9, azik: 0, all: 0, bosszu: 2.5, esett: this.lives[i] < 0 ? null : Infinity, bot: new ToronyBot(arena, i, ugyes, bantos),
      mod: 0, mt: 0, polc: -1, u: 0, kit: -1, ero: 0, raz: 0, kap: 0, szunet: 0, csuszos: 0, ox: 0, oy: 0, le: 0, pattant: false, ok: null, okt: 9, cel: { x: 0, y: 0 }, honnan: { x: 0, y: 0 },
    }));
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    this.felso = [this.polc(0, 0, FEL * 2, 0)];
    this.epit();
  }

  /** A lógás hossza ezeknél a figuráknál. */
  private get log(): number { return LOG * this.arena.actors[0].mods.size / ALAPMERET; }
  private get lab(): number { return LAB * this.arena.actors[0].mods.size / ALAPMERET; }
  get done(): boolean { return this.t >= this.end + 3; }
  get tension(): number { return this.win.length ? 0.08 : Math.min(1, 0.3 + this.t / 95); }

  spawn(i: number): { x: number; z: number; angle: number } {
    const n = this.helyek.filter((k) => k >= 0).length;
    return { x: (Math.max(0, this.helyek[i]) - (n - 1) / 2) * 1.75, z: 0, angle: 0 };
  }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'grab', label: 'KAPÁS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJ ÜLLŐ KÉSZÜL...' : 'EJTS LE EGY ÜLLŐT!',
      buttons: [{ action: 'left', label: 'BALRA' }, { action: 'right', label: 'JOBBRA' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || this.ullok.length >= 4) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      this.ullo(action === 'left' ? -1 : 1, i);
      return;
    }
    if (p.mod > 2) return;
    if (action === 'jump') {
      if (this.fogo(i) >= 0) this.raz(i);
      else if (p.mod === 1) this.felhuz(i);
      else if (p.mod === 2) this.elenged(i);
      else a.jump();
    }
    if (action === 'grab') {
      if (p.mod === 1) this.felhuz(i);
      else if (p.mod === 0 && p.szunet <= 0 && a.stun <= 0 && this.fogo(i) < 0) { p.kap = KAPAS.tart; p.szunet = KAPAS.tart + KAPAS.szunet; this.arena.emit({ type: 'grab', slot: i }); }
    }
  }

  bot(i: number, dt: number): void {
    const { arena } = this;
    arena.steer(i, 0, 0);
    if (this.t < 1 || this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.8)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (this.szemely[i].mod > 2) return;
    this.szemely[i].bot.step(this.allapot(), this.lives, dt, (action) => this.press(i, action));
  }

  /** Aki még játszik, és nem a sav vagy a cső viszi éppen. */
  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 && this.szemely[i].mod < 4 ? [i] : [])); }
  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }
  private get szint(): number { return this.sav + hullamzas(this.hullam); }

  step(dt: number): void {
    this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol();
    this.sullyed(dt);
    if (this.csucs && this.t >= this.ozon) this.ozonviz(); else if (this.t >= this.kovetkezo) this.kiad();
    this.polcol(dt);
    this.csapdak(dt);
    this.mozog(dt);
    this.rangat(dt);
    this.savaz(dt);
    this.tasakol();
    this.levon();
    if (this.arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé ül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { if (n >= 0) this.elenged(i); this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // ------------------------------------------------------------------ a torony

  private polc(x: number, y: number, w: number, f: PolcFajta): P {
    // A járható rész kicsit szélesebb a képnél: félig lelógó talppal is megáll.
    const p: P = { id: ++this.id, x, y, w, f, k: 0, v: 0, kor: 0, block: { shape: 'box', x, z: 0, w: w + 0.4, d: 4, top: y, height: 0.2 } };
    this.polcok.push(p);
    return p;
  }

  /** Emeleteket épít, amíg a kép fölé nem ér. Minden polcról el kell érni legalább egy szilárdat a következő emeleten. */
  private epit(): void {
    if (this.szakasz === 3) return;
    while (this.felso[0].y < TETO + 2.5) {
      const y = this.felso[0].y + EMELET, alul = this.felso, terv = this.emelet(alul);
      this.felso = terv.map(([x, w, f]) => this.polc(x, y, w, f));
    }
  }
  private emelet(alul: readonly P[]): [number, number, PolcFajta][] {
    const { rng } = this.arena;
    for (let n = 0; n < 40; n++) {
      const t: [number, number, PolcFajta][] = [];
      if (this.szakasz === 1) {
        if (rng.chance(0.45)) { const w = rng.range(6.6, 7.8); t.push([rng.range(-1, 1) * (FEL - w / 2), w, 0]); } else for (const o of [-1, 1]) { const w = rng.range(3.9, 4.7); t.push([o * (FEL - w / 2 - rng.range(0, 0.4)), w, 0]); }
      } else {
        const w = rng.range(2.7, 3.4), x = rng.range(-1, 1) * (FEL - w / 2), w2 = rng.range(2.1, 2.7), x2 = -Math.sign(x || 1) * rng.range(1.2, FEL - w2 / 2);
        t.push([x, w, 0]);
        if (Math.abs(x - x2) > (w + w2) / 2 + 1) t.push([x2, w2, rng.chance(0.6) ? 1 : 0]);
      }
      if (alul.every((p) => t.some(([x, w, f]) => f !== 1 && elerheto(p, { x, w, y: p.y + EMELET })))) return t;
    }
    return [[0, 7, 0]];
  }

  private szakaszol(): void {
    const { szakasz } = this.terv, { rng } = this.arena;
    if (this.szakasz === 1 && this.t >= szakasz[1]) {
      // A széles polcok kettétörnek: mindegyiknek csak egy darabja marad, a többi lezuhan.
      this.szakasz = 2;
      const sorok = [...new Set(this.polcok.filter((p) => p.k >= 0).map((p) => p.y))].sort((a, b) => a - b);
      let elozo: P[] = [];
      for (const y of sorok) {
        const sor = this.polcok.filter((p) => p.y === y && p.k >= 0);
        let uj: { p: P; x: number; w: number }[] = [];
        for (let n = 0; n < 40; n++) {
          uj = sor.map((p) => {
            // Lehetőleg az alatta lévő emelet közelében marad meg.
            const w = Math.min(p.w, rng.range(2.8, 3.5)), szel = (p.w - w) / 2, kozel = elozo.length ? rng.pick(elozo).x + rng.range(-1.6, 1.6) : rng.range(p.x - szel, p.x + szel);
            return { p, w, x: Math.max(p.x - szel, Math.min(p.x + szel, kozel)) };
          });
          if (elozo.every((e) => uj.some((u) => elerheto(e, { ...u, y })))) break;
          // Biztos, ami biztos: ha a véletlen elvágná az utat, középen marad egy szélesebb darab.
          if (n === 39) uj[0] = { p: sor[0], x: 0, w: 6.4 };
        }
        for (const { p, x, w } of uj) {
          for (const [a, b] of [[p.x - p.w / 2, x - w / 2], [x + w / 2, p.x + p.w / 2]]) if (b - a > 0.7) { const d = this.polc((a + b) / 2, y, b - a - 0.1, 0); d.k = -0.01; d.v = rng.range(0, 1.5); }
          p.x = x; p.w = w; p.block = { ...p.block, x, w: w + 0.4 } as Block;
        }
        elozo = uj.map((u) => u.p);
      }
      this.felso = elozo;
      this.kovetkezo = Math.max(this.kovetkezo, this.t + 1.4);
      this.szol('ajto');
    }
    if (this.szakasz === 2 && this.t >= szakasz[2]) {
      this.szakasz = 3;
      const sor = this.polcok.filter((p) => p.k >= 0 && p.f === 0).sort((a, b) => Math.abs(a.y - 6.6) - Math.abs(b.y - 6.6))[0], y = sor?.y ?? 6.6;
      for (const p of this.polcok) if (p.k >= 0 && p.y > y - 0.1) p.k = Math.max(0.05, 0.1 + 0.12 * (TETO - p.y) * 0.3);
      this.csucs = this.polc(0, y, CSUCS.w, 2);
      this.bardok = []; this.cso = null; this.rugok = [];
      this.kovetkezo = this.t + 3;
      this.lufi = 1.2;
      this.ozon = this.t + OZON[0];
      this.szol('ajto');
    }
  }

  /** Minden süllyed a képhez képest: ettől látszik mászásnak. Aki elöl mászik, maga után húzza a savat. */
  private sullyed(dt: number): void {
    const { actors } = this.arena;
    let d = 0;
    if (this.csucs) {
      const cel = Math.max(-1.4, Math.min(1.4, (this.csucs.y - CSUCS.y) * 1.2));
      this.tempo += (cel - this.tempo) * (1 - Math.exp(-4 * dt));
      d = this.tempo * dt;
      const mp = this.t - this.terv.szakasz[2], alatta = mp < 8 ? 6.6 + (4.9 - 6.6) * mp / 8 : 4.9 - 2.55 * clamp01((mp - 12) / 15);
      const kell = this.csucs.y - alatta - this.sav;
      this.sav += Math.max(-1, Math.min(1, kell * 2)) * dt;
    } else {
      this.sav = SAV.be + (SAV.rendes[0] - SAV.be) * smooth(this.t / SAV.ido) + (SAV.rendes[1] - SAV.rendes[0]) * smooth((this.t - this.terv.szakasz[1]) / 6);
      const elol = Math.max(0, ...this.elok().filter((i) => this.szemely[i].ved <= 0 && (actors[i].grounded || this.szemely[i].mod)).map((i) => actors[i].y));
      const kell = this.t < 3 ? 0 : TEMPO[this.szakasz - 1] * (this.szakasz === 2 ? 1 + 0.35 * clamp01((this.t - this.terv.szakasz[1]) / 20) : 1) + HUZ.ero * Math.max(0, elol - HUZ.y);
      this.tempo += (kell - this.tempo) * (1 - Math.exp(-3 * dt));
      d = this.tempo * dt;
    }
    this.ut += d;
    for (const l of [this.polcok, this.bardok]) for (const p of l) p.y -= d;
    for (const p of this.polcok) p.block.top = p.y;
    this.lives.forEach((n, i) => { if (n > 0 && this.szemely[i].mod !== 5) actors[i].y -= d; });
    this.epit();
  }

  private keres(id: number): P | undefined { return this.polcok.find((p) => p.id === id); }
  /** Amelyik polcon áll. */
  private alatta(a: { x: number; y: number }): P | undefined { return this.polcok.find((p) => p.k >= 0 && p.f !== 4 && Math.abs(p.y - a.y) < 0.06 && tavol(p, a.x) <= 0.21); }
  /** Hányan nehezednek rá, a rajta lógó lánccal együtt. */
  private terhe(p: P): number[] {
    const kozv = this.elok().filter((i) => (this.szemely[i].mod === 1 || this.szemely[i].mod === 3 ? this.szemely[i].polc === p.id : this.szemely[i].mod === 0 && this.arena.actors[i].grounded && this.alatta(this.arena.actors[i]) === p));
    return kozv.flatMap((i) => this.lanc(i));
  }

  private polcol(dt: number): void {
    const { actors, rng } = this.arena;
    for (const p of this.polcok) {
      p.kor += dt;
      if (p.k < 0) {
        const elott = p.y;
        p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt;
        // Aki alatta van, annak a fejére esik: elengedi, amit fog.
        for (const i of this.elok()) {
          const a = actors[i], s = this.szemely[i];
          if (s.ved > 0 || s.mod === 3 || a.y + a.height * 0.8 > elott || a.y + a.height * 0.8 < p.y || tavol(p, a.x) > 0.2 || (s.baj === 'fej' && s.ota < 1)) continue;
          this.leesik(i, 'polc', 0.3);
          this.ujBaj(i, 'fej');
          this.arena.emit({ type: 'hit', slot: i, cue: 'puff' });
        }
        continue;
      }
      if (p.f === 1 || p.f === 3) {
        const n = this.terhe(p).length;
        if (p.f === 1 && !p.k && n) { p.k = REPED; this.szol('csipp'); }
        if (p.f === 3) {
          // Egy embert még elbír a léggömb, kettővel süllyed.
          const v = n === 0 ? 1 : n === 1 ? 0.35 : -0.75 - 0.35 * (n - 2);
          p.v += (v - p.v) * (1 - Math.exp(-3 * dt));
          p.y += p.v * dt;
          if (!p.k && (p.kor > 8.5 || p.y > TETO - 2)) p.k = REPED;
        }
      }
      if (p === this.horog) {
        // Leereszkedik a csúcs fölé, a víz után elenged mindenkit, és fölszalad.
        const h = this.hullam, le = !!h && -h.k < HULLAM.fel + h.a + 0.2;
        p.y += le ? (this.csucs!.y + HOROG.y - p.y) * (1 - Math.exp(-4.5 * dt)) : 7 * dt;
        if (!le) for (const i of this.elok()) if (this.szemely[i].mod === 1 && this.szemely[i].polc === p.id) this.elenged(i);
      }
      if (p.k > 0 && (p.k -= dt) <= 0) this.leszakad(p);
    }
    this.polcok = this.polcok.filter((p) => {
      const el = p.y < this.sav - 1.1 || (p === this.horog && p.y > TETO + 2.5);
      if (el && p === this.horog) this.horog = null;
      if (el && p.k < 0 && p.y > this.sav - 3 && p.w > 1.2) this.szol('loccs');
      return !el;
    });
    for (const p of this.polcok) p.block.top = p.y;
    if (this.szakasz === 3 && (this.lufi -= dt) <= 0) {
      const mp = this.t - this.terv.szakasz[2];
      this.lufi = 2.9 + 2.6 * clamp01(mp / 30);
      this.lufiOl = -this.lufiOl;
      this.polc(this.lufiOl * rng.range(2.5, 3.7), this.sav - 0.9, 2, 3);
    }
  }
  private leszakad(p: P): void {
    const rajta = this.terhe(p);
    p.k = -0.001;
    if (p.f === 3) p.v = 0;
    this.szol(p.f === 3 ? 'pukk' : 'puff');
    for (const i of rajta) this.leesik(i, 'polc', 0);
  }

  // --------------------------------------------------------------- a játékosok

  /** Ki kapaszkodik a lábába. */
  private fogo(i: number): number { return this.szemely.findIndex((p, j) => p.mod === 2 && p.kit === i && this.lives[j] > 0); }
  /** Ő és mindenki, aki alatta lóg. */
  private lanc(i: number): number[] { const ki = [i]; for (let j = this.fogo(i); j >= 0 && !ki.includes(j); j = this.fogo(j)) ki.push(j); return ki; }

  private modba(i: number, mod: Mod): void { const p = this.szemely[i]; if (mod) this.arena.actors[i].angle = 0; p.mod = mod; p.mt = 0; p.ero = 0; p.raz = 0; p.kap = 0; p.le = 0; }
  /** Elengedi, amit fog, és akik a lábán lógtak, azok is esnek. */
  private elenged(i: number, vy = -1): void {
    for (const j of this.lanc(i).slice(1)) this.szabadul(j, vy);
    if (this.szemely[i].mod !== 0) this.szabadul(i, vy);
  }
  private szabadul(i: number, vy: number): void {
    const a = this.arena.actors[i];
    this.modba(i, 0);
    this.szemely[i].kit = this.szemely[i].polc = -1;
    this.szemely[i].szunet = Math.max(this.szemely[i].szunet, 0.2);
    a.place(a.x, a.y, 0, a.angle);
    a.grounded = false; a.vy = vy;
  }
  /** Leesett valami miatt: megjegyzi, mi volt az, és egy pillanatig tehetetlen. */
  private leesik(i: number, ok: Ok, stun: number, vy = -2): void {
    const a = this.arena.actors[i], p = this.szemely[i];
    this.elenged(i, vy);
    a.grounded = false; a.vy = Math.min(a.vy, vy); a.stun = Math.max(a.stun, stun);
    p.ok = ok; p.okt = 0;
  }

  private felhuz(i: number): void {
    const p = this.szemely[i];
    if (p.mod !== 1 || p.mt < 0.1 || this.fogo(i) >= 0 || this.keres(p.polc)?.f === 4) return;
    const polc = p.polc;
    this.modba(i, 3);
    p.polc = polc;
    this.arena.emit({ type: 'jump', slot: i });
  }

  /** A levegőben (vagy lentről) elkap egy lábat vagy egy polc szélét. A láb az első: ettől izgalmas valaki fölött lógni. */
  private kap(i: number): void {
    const { actors, emit } = this.arena, a = actors[i], p = this.szemely[i];
    let kit = -1, ar = Infinity;
    for (const j of this.elok()) {
      const q = this.szemely[j], b = actors[j], dy = b.y - a.y, dx = Math.abs(b.x - a.x);
      if (j === i || q.mod === 3 || q.ved > 0 || q.csuszos > 0 || (q.mod === 0 && !b.grounded) || dy < LABERT.le || dy > LABERT.fel || dx > LABERT.x || this.fogo(j) >= 0 || this.lanc(i).includes(j)) continue;
      if (dx + Math.abs(dy - this.lab) * 0.5 < ar) { ar = dx + Math.abs(dy - this.lab) * 0.5; kit = j; }
    }
    if (kit >= 0) {
      this.modba(i, 2);
      p.kit = kit;
      // Új láncszem: mindenki fölötte elölről kezdheti a rázást, így nő a lánc.
      for (const j of this.felette(i)) this.szemely[j].raz = 0;
      p.ox = a.x - actors[kit].x; p.oy = a.y - (actors[kit].y - this.lab);
      emit({ type: 'grab', slot: i, by: kit, cue: 'csipp' });
      return;
    }
    if (a.grounded) return;
    const jo = this.polcok.filter((s) => s.k >= 0 && s.y - a.y > NYUL.le && s.y - a.y < NYUL.fel && tavol(s, a.x) < NYUL.x).sort((s, z) => tavol(s, a.x) - tavol(z, a.x))[0];
    if (!jo) return;
    // Ha már lóg ott valaki, mellé kapaszkodik.
    const szel = Math.max(0, jo.w / 2 - 0.35), masok = this.elok().filter((j) => j !== i && this.szemely[j].mod === 1 && this.szemely[j].polc === jo.id).map((j) => this.szemely[j].u);
    const itt = a.x - jo.x, szabad = [itt, ...masok.flatMap((m) => [m - 0.95, m + 0.95])].map((u) => Math.max(-szel, Math.min(szel, u))).filter((u) => masok.every((m) => Math.abs(m - u) > 0.9) && Math.abs(u - itt) < 1.4);
    // Tele van a széle: marad a többiek lába.
    if (!szabad.length) return;
    const u = szabad.sort((n, m) => Math.abs(n - itt) - Math.abs(m - itt))[0];
    this.modba(i, 1);
    p.polc = jo.id; p.u = u;
    p.ox = a.x - (jo.x + u); p.oy = a.y - (jo.y - this.log);
    emit({ type: 'grab', slot: i, cue: 'tikk' });
  }

  private mozog(dt: number): void {
    const { actors, emit } = this.arena;
    const lep = (i: number) => {
      const p = this.szemely[i], a = actors[i];
      p.mt += dt;
      const e = Math.exp(-20 * dt);
      p.ox *= e; p.oy *= e;
      if (p.mod === 1 || p.mod === 3) {
        const s = this.keres(p.polc);
        if (!s || s.k < 0) { this.leesik(i, 'polc', 0); return; }
        a.x = s.x + p.u + p.ox; a.vx = a.vy = a.vz = 0; a.grounded = false;
        if (p.mod === 1) {
          a.y = s.y - this.log + p.oy;
          if (this.lefele(i, dt)) this.elenged(i);
        } else {
          const u = clamp01(p.mt / MASZIK);
          a.y = s.y - this.log * (1 - smooth(u));
          if (u >= 1) { this.modba(i, 0); p.polc = -1; a.place(a.x, s.y, 0, a.angle); p.csuszos = 0.25; }
        }
        return;
      }
      if (p.mod === 2) {
        const b = actors[p.kit], fold = this.polcok.filter((s) => s.k >= 0 && s.f !== 4 && s.y <= a.y + 0.3 && tavol(s, a.x) < 0.2).reduce((m, s) => Math.max(m, s.y), -99);
        a.x = b.x + p.ox; a.y = Math.max(b.y - this.lab + p.oy, fold); a.vx = a.vy = a.vz = 0; a.grounded = a.y === fold;
        if (this.lefele(i, dt)) this.elenged(i);
        return;
      }
      // Szabadon: a közös mozgás, de csak a lába alatti polcok léteznek számára, így alulról át lehet ugrani rajtuk.
      const { wishX, wishZ } = a, fogjak = this.fogo(i) >= 0;
      const x = Math.abs(wishX) < 0.12 || fogjak ? 0 : Math.sign(wishX) * Math.min(1, Math.abs(wishX) * 1.25);
      a.wishX = x; a.wishZ = 0;
      const lap = p.baj === 'lapos' && p.ota < LAPOS;
      Object.assign(a.mods, { speed: 0.82, jump: 1, mass: 1, grip: 1 });
      const level: Level = { blocks: this.polcok.filter((s) => s.k >= 0 && s.f !== 4 && s.y <= a.y + 0.3).map((s) => s.block), killY: -30 };
      const elott = a.y;
      a.step(dt, level);
      a.wishX = wishX; a.wishZ = wishZ;
      if (Math.abs(x) > 0.1 && !lap) a.angle = Math.sign(x) * 1.15; else if (a.grounded && Math.abs(a.vx) < 1) a.angle = 0;
      a.z = 0; a.vz = 0;
      // A papírrá vágott lassan, lengve hull.
      if (p.baj === 'papir' && p.ota < 1.5) a.vy = Math.max(a.vy, -4.5);
      if (Math.abs(a.x) > FEL + 2.2) { a.x = Math.sign(a.x) * (FEL + 2.2); a.vx = 0; }
      // A kép teteje fölé senki sem repül ki.
      if (a.y > TETO - 1.6 && a.vy > 0) a.vy *= Math.exp(-14 * dt);
      if (a.y > TETO) { a.y = TETO; a.vy = Math.min(0, a.vy); }
      for (const e of a.drainEvents()) emit({ type: e, slot: i });
      if (a.grounded && elott > -50 && this.lefele(i, dt)) {
        const s = this.alatta(a);
        if (s && !fogjak && this.polcok.some((q) => q !== s && q.k >= 0 && q.y < s.y - 0.5 && q.y > this.szint + 0.3 && tavol(q, a.x) < 1.5)) { a.y -= 0.36; a.vy = -3; a.grounded = false; }
      }
      if (a.grounded) p.pattant = false;
      p.all = a.speed > 1.5 || !a.grounded ? 0 : p.all + dt;
      if (!a.grounded && fogjak) this.elenged(i);
      if (p.kap > 0) { p.kap -= dt; if (a.stun <= 0) this.kap(i); }
    };
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.okt += dt; p.bosszu = Math.max(0, p.bosszu - dt); p.szunet = Math.max(0, p.szunet - dt); p.csuszos = Math.max(0, p.csuszos - dt);
      if (n < 0) return;
      if (p.mod === 4) this.repul(i, dt);
      else if (n === 0) { a.place(...this.felhon(i)); return; }
      else if (p.mod === 5) this.csoben(i, dt);
      else if (p.mod !== 2) lep(i);
    });
    // A lábba kapaszkodók felülről lefelé, mert a helyük a fölöttük lévőétől függ.
    for (const i of this.elok()) if (this.szemely[i].mod < 2 && this.fogo(i) >= 0) for (const j of this.lanc(i).slice(1)) if (this.szemely[j].mod === 2) lep(j);
    for (const c of this.utkozik()) {
      actors[c.by].z = actors[c.on].z = 0;
      if (c.type !== 'stomp') continue;
      // Fejre ugrás: jóval magasabbra visz, mint egy ugrás, az alsó összenyomódik.
      const f = actors[c.by], l = actors[c.on];
      // Másodszorra, földet érés nélkül, már csak kicsit dob.
      const p = this.szemely[c.by];
      f.vy = p.pattant ? 8 : PATTAN; p.pattant = true; f.vx = Math.sign(f.wishX) * Math.min(1, Math.abs(f.wishX)) * 6; f.vz = 0;
      l.stun = Math.min(l.stun, 0.35);
      // Az alsót félretolja: a csúcson így lehet helyet cserélni.
      if (l.grounded) l.vx = (Math.sign(l.x - f.x) || 1) * 5.5;
      this.ujBaj(c.on, 'fej');
      this.szemely[c.on].ok = 'fej'; this.szemely[c.on].okt = 0;
      emit({ type: 'hit', slot: c.on, by: c.by, cue: 'hopp' });
    }
  }
  /** Csak azok tolják egymást, akik közt nincs polc: aki fölöttünk áll, annak a lábát el kell érni, nem kilökni alóla magunkat. */
  private utkozik(): { type: string; by: number; on: number }[] {
    const { actors } = this.arena, jo = this.elok().filter((i) => this.szemely[i].mod === 0 && this.fogo(i) < 0), ki: { type: string; by: number; on: number }[] = [];
    for (const [n, i] of jo.entries()) for (const j of jo.slice(n + 1)) {
      const [fent, lent] = actors[i].y > actors[j].y ? [actors[i], actors[j]] : [actors[j], actors[i]];
      if (Math.abs(fent.x - lent.x) > 2 || this.polcok.some((p) => p.k >= 0 && p.f !== 4 && p.y > lent.y + 0.3 && p.y < fent.y + 0.1 && tavol(p, fent.x) < 0.3)) continue;
      for (const c of collideActors([actors[i], actors[j]])) ki.push({ type: c.type, by: c.by ? j : i, on: c.on ? j : i });
    }
    return ki;
  }
  private lefele(i: number, dt: number): boolean {
    const p = this.szemely[i], { x, z } = this.arena.stick(i);
    p.le = z > 0.72 && Math.abs(x) < 0.55 ? p.le + dt : 0;
    if (p.le < 0.13) return false;
    p.le = -0.4;
    return true;
  }
  private felhon(i: number): [number, number, number] {
    const n = this.lives.map((_, k) => k).filter((k) => this.szemely[k].esett !== null).indexOf(i), o = n % 2 ? 1 : -1;
    return [o * (FELHO.x + (n >> 1) * FELHO.koz), FELHO.y, 0];
  }

  /** A lábat rángatók: a legalsó számít. Kettőnél helyet cserélnek, hosszabb láncnál mindenki leszakad. */
  private rangat(dt: number): void {
    const { actors, emit } = this.arena;
    for (const i of this.elok()) {
      const p = this.szemely[i];
      if (p.mod !== 2) continue;
      if (this.fogo(i) >= 0) { p.ero = Math.max(0, p.ero - dt); continue; }
      const fent = p.kit, lanc = this.felette(i), ido = lanc.length > 2 ? RANT.lanc : RANT.ido, elott = p.ero;
      p.ero += dt / ido;
      if (Math.floor(elott * 4) !== Math.floor(p.ero * 4)) this.szol(lanc.length > 2 ? 'csipp' : 'tikk');
      if (p.ero < 1) continue;
      const a = actors[fent], q = this.szemely[fent];
      if (lanc.length > 2) {
        // Emberlánc: a legalsó mindenkit magával ránt.
        for (const j of lanc) {
          this.szabadul(j, -3);
          actors[j].vx = this.arena.rng.range(-2.5, 2.5); actors[j].stun = 0.55; actors[j].grounded = false;
          if (this.alatta(actors[j])) actors[j].y -= 0.4;
          const s = this.szemely[j];
          s.ok = 'lanc'; s.okt = 0; s.csuszos = 1;
          this.ujBaj(j, 'rant');
          emit({ type: 'drop', slot: j, by: i });
        }
        this.szol('puki');
        return;
      }
      const polc = q.mod === 1 ? this.keres(q.polc) : this.alatta(a), logott = q.mod === 1, u = q.u, o = a.x >= (polc?.x ?? 0) ? 1 : -1;
      // Helyet cserélnek: ő föl, a másik le.
      this.szabadul(fent, -4);
      if (!logott) { a.y -= 0.4; a.x += o * 0.5; }
      a.vx = o * 2.2; a.stun = 0.3; a.grounded = false;
      q.ok = 'rant'; q.okt = 0; q.csuszos = 1;
      this.ujBaj(fent, 'rant');
      emit({ type: 'drop', slot: fent, by: i, cue: 'suhan' });
      if (polc) {
        const b = actors[i], ux = logott ? u : Math.max(-polc.w / 2 + 0.2, Math.min(polc.w / 2 - 0.2, b.x - polc.x));
        this.modba(i, logott ? 1 : 3);
        p.kit = -1; p.polc = polc.id; p.u = ux; p.ox = b.x - (polc.x + ux); p.oy = b.y - (polc.y - this.log); p.csuszos = 0.4;
      } else this.szabadul(i, -1);
    }
  }
  /** A lánc fölfelé: ő, akit fog, akit az fog... */
  private felette(i: number): number[] { const ki = [i]; for (let p = this.szemely[i]; p.mod === 2 && !ki.includes(p.kit); p = this.szemely[p.kit]) ki.push(p.kit); return ki; }

  /** Lerázza, aki a lábán lóg. */
  private raz(i: number): void {
    const p = this.szemely[i], j = this.fogo(i);
    if (++p.raz < RANT.raz + RANT.tobb * (this.lanc(i).length - 2)) return;
    p.raz = 0; p.csuszos = 0.9;
    for (const k of this.lanc(i).slice(1)) {
      this.szabadul(k, -3);
      const s = this.szemely[k];
      this.arena.actors[k].stun = 0.25; s.szunet = 0.6; s.ok = 'raz'; s.okt = 0;
      this.ujBaj(k, 'raz');
    }
    this.arena.emit({ type: 'safe', slot: i, by: j, cue: 'puff' });
  }

  // ------------------------------------------------------------------- a sav

  private savaz(dt: number): void {
    const { actors } = this.arena, l = this.szint;
    if (this.hullam) { const h = this.hullam, e = h.k; h.k -= dt; if (e > 0 && h.k <= 0) this.szol('loccs'); if (-h.k > HULLAM.fel + h.a + HULLAM.le) this.hullam = null; }
    for (const i of this.elok()) {
      const p = this.szemely[i], a = actors[i];
      p.azik = a.y < l ? p.azik + dt : Math.max(0, p.azik - dt * 2);
      if (p.azik > AZIK || a.y < l - 0.55) this.savba(i);
    }
  }
  private savba(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    this.elenged(i, -1);
    if (p.ved <= 0) this.talal(i, p.okt < 2.6 && p.ok ? p.ok : hullamzas(this.hullam) > 0.35 ? 'hullam' : 'sav', 'csont');
    else { this.ujBaj(i, 'csont'); this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' }); }
    this.modba(i, 4);
    p.azik = 0;
    a.place(Math.max(-FEL - 1.4, Math.min(FEL + 1.4, a.x)), this.sav - 0.6, 0);
    a.grounded = false;
  }
  /** A csontváz integet, aztán a gejzír fölrepíti a torony tetejére. */
  private repul(i: number, dt: number): void {
    const p = this.szemely[i], a = this.arena.actors[i], elott = p.mt;
    p.mt += dt;
    if (p.mt < CSONT) { a.y = this.sav - 0.6; return; }
    if (!this.lives[i]) { this.modba(i, 0); a.place(...this.felhon(i)); return; }
    if (elott < CSONT) { p.honnan = { x: a.x, y: this.sav - 0.6 }; this.szol('suhan'); }
    // A célja vele együtt mozog a toronnyal.
    const c = this.erkezo(i), u = clamp01((p.mt - CSONT) / GEJZIR), v = 1 - (1 - u) ** 2.2;
    p.cel = c;
    a.x = p.honnan.x + (c.x - p.honnan.x) * smooth(u); a.y = p.honnan.y + (c.y + 2.6 - p.honnan.y) * v; a.vx = a.vy = 0;
    if (u < 1) return;
    this.modba(i, 0);
    const x = a.x, y = a.y;
    a.place(x, y, 0); a.grounded = false; a.vy = 1;
    p.ved = a.guard = VEDETT; p.ok = null; p.azik = 0;
  }
  /** Magasan lévő, ép polc, ahol kevesen vannak. Induláskor választ, utána kitart mellette. */
  private erkezo(i: number): { x: number; y: number } {
    const p = this.szemely[i], { actors, rng } = this.arena;
    let s = this.keres(p.polc);
    if (!s || s.k !== 0) {
      const jo = this.polcok.filter((q) => q.k === 0 && q.f !== 1 && q.f !== 4 && q.y > this.szint + (this.csucs ? 0.4 : 2) && q.y < 10.2);
      const ar = (q: P) => Math.abs(q.y - 8) * (this.csucs ? 0.3 : 1) + 1.5 * this.elok().filter((j) => Math.abs(actors[j].y - q.y) < 1 && tavol(q, actors[j].x) < 0.6).length + rng.range(0, 1.2);
      s = jo.map((q) => ({ q, a: ar(q) })).sort((a, b) => a.a - b.a)[0]?.q ?? this.csucs ?? this.polcok[0];
      p.polc = s?.id ?? -1;
      p.u = s ? rng.range(-0.35, 0.35) * s.w : 0;
    }
    return s ? { x: s.x + p.u, y: s.y } : { x: 0, y: 8 };
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz. Utána rövid ideig semmi sem árthat neki. */
  private talal(i: number, mi: string, baj: Baj): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    this.elvitt[mi] = (this.elvitt[mi] ?? 0) + 1;
    p.ved = VEDETT;
    this.ujBaj(i, baj);
    this.arena.emit(baj === 'csont' ? { type: 'fell', slot: i, cue: 'loccs' } : { type: 'hit', slot: i, cue: baj === 'lapos' ? 'puff' : 'suhan' });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!arena.practice) {
      for (const i of talalt) this.lives[i]--;
      if (!this.maradt().length) for (const i of talalt) this.lives[i] = 1;
      for (const i of talalt) if (!this.lives[i]) {
        this.szemely[i].esett = this.t;
        this.elenged(i);
        // Aki nem a savban esett ki, az is integet még egyet onnan.
        if (this.szemely[i].mod !== 4) this.modba(i, 4);
        arena.emit({ type: 'out', slot: i, cue: 'ki' });
      }
      const elok = this.maradt();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        award(arena, beaten(this.szemely.map((p) => p.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a csapdák eltűnnek, a sav visszahúzódik, a győztes a legfelső polcra kerül. */
  private lecseng(dt: number): void {
    const { actors } = this.arena;
    if (this.horog) { this.horog.k = -0.01; this.horog = null; }
    this.bardok = []; this.rugok = []; this.ullok = []; this.cso = null; this.tasak = null; this.hullam = null;
    this.sav += ((this.csucs ? 1.6 : 0.4) - this.sav) * (1 - Math.exp(-1.5 * dt));
    for (const p of this.polcok) { if (p.k > 0) p.k = 0; if (p.k < 0) { p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt; p.block.top = p.y; } }
    this.polcok = this.polcok.filter((p) => p.y > this.sav - 1.2);
    const jo = this.polcok.filter((p) => p.k === 0 && p.f < 3), hely = this.csucs ?? jo.sort((a, b) => Math.abs(a.y - 6) - Math.abs(b.y - 6))[0];
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ota += dt; p.ved = 0;
      if (n < 0) return;
      if (n === 0) { p.mt += dt; if (p.mod !== 4 || p.mt > CSONT) { p.mod = 0; a.place(...this.felhon(i)); } return; }
      if (p.mod || (this.win.length && hely && a.grounded && Math.abs(a.y - hely.y) > 0.2) || a.y < this.sav) {
        this.modba(i, 0);
        if (hely) a.place(hely.x, hely.y + 3, 0);
        a.grounded = false;
      }
      a.move(0, 0);
      a.step(dt, { blocks: this.polcok.filter((s) => s.k >= 0 && s.f !== 4 && s.y <= a.y + 0.3).map((s) => s.block), killY: -30 });
      if (a.grounded) a.angle = 0;
      a.drainEvents();
    });
  }

  // ---------------------------------------------------------------- a csapdák

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** Mindig élő játékos közelébe céloz; aki áll, azt szívesebben. */
  private celpont(ol = 0): Actor | undefined {
    const { rng, actors } = this.arena, jo = this.elok().filter((i) => !ol || Math.sign(actors[i].x || ol) === ol);
    return jo.map((i) => ({ i, k: rng.next() - this.szemely[i].all * 0.3 })).sort((a, b) => a.k - b.k).map(({ i }) => actors[i])[0];
  }
  /** Egy polc a célpont közelében, amelyik még jó darabig a sav fölött lesz. */
  private hova(): { p: P; x: number } | null {
    const { rng } = this.arena, c = this.celpont(), jo = this.polcok.filter((p) => p.k === 0 && p.f < 3 && p.y > this.sav + 2 && p.y < 10);
    if (!jo.length) return null;
    const x = c?.x ?? 0, y = c?.y ?? 6, p = jo.sort((a, b) => Math.abs(a.y - y) + tavol(a, x) * 0.6 - Math.abs(b.y - y) - tavol(b, x) * 0.6)[0], szel = Math.max(0, p.w / 2 - 0.75);
    return { p, x: Math.max(p.x - szel, Math.min(p.x + szel, x + rng.range(-1, 1))) };
  }

  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz;
    if (k === 2) {
      this.par = (this.par + rng.int(1, PAROK.length - 1)) % PAROK.length;
      for (const c of PAROK[this.par]) this.dob(c);
      this.kovetkezo = this.t + 3.9;
      return;
    }
    if (!this.sorban.length) this.sorban = rng.shuffle(k === 1 ? [...CSAPDAK] : ['hullam', 'bard', 'rugo', 'hullam']);
    const c = this.sorban.pop()!;
    this.dob(k === 3 && c === 'cso' ? 'bard' : c);
    const hajra = clamp01((this.t - this.terv.szakasz[2]) / 30);
    this.kovetkezo = this.t + (k === 1 ? 3.4 : 2.5 - 1.1 * hajra);
  }
  /** A nagy pillanat: a sav elönti a csúcsot, és az egyetlen horogba csak egy ember fér. A többieknek az ő lába marad. */
  private ozonviz(): void {
    this.ozon = this.t + OZON[1];
    this.kovetkezo = Math.max(this.kovetkezo, this.t + HOROG.jelez + HOROG.all + 1.4);
    this.hullam = { k: HOROG.jelez, m: this.csucs!.y + HOROG.szint - this.sav, a: HOROG.all };
    this.bardok = this.bardok.filter((b) => b.k < 0); this.rugok = [];
    this.horog = this.polc(0, TETO + 2, 0.7, 4);
    this.szol('dobb'); this.szol('ajto');
  }
  dob(c: Csapda): void {
    const { rng } = this.arena, id = ++this.id;
    if (c === 'hullam' && !this.hullam) {
      let m = [1.9, 2.4, 1.5][this.szakasz - 1];
      // A hajrában a hullám átcsap a csúcson is: csak az marad száraz, aki időben felugrik.
      if (this.csucs) { const mp = this.t - this.terv.szakasz[2]; if (mp > 13 && rng.chance(0.35 + mp / 60)) m = Math.max(m, this.csucs.y + 0.2 - this.sav); }
      this.hullam = { k: JELZES.hullam, m, a: HULLAM.all };
      this.szol('dobb');
    }
    if (c === 'rugo') { const h = this.hova(); if (h) { this.rugok.push({ id, x: h.x, y: h.p.y, p: h.p.id, k: JELZES.rugo }); this.szol('csipp'); } }
    if (c === 'cso' && !this.cso) { const h = this.hova(); if (h) { this.cso = { id, x: h.x, y: h.p.y, p: h.p.id, k: JELZES.cso, ir: rng.chance(0.5) ? 1 : -1, v: 1.6 }; this.szol('ajto'); } }
    if (c === 'bard' && this.bardok.length < 2) {
      // Úgy lóg be, hogy a legalsó pontján épp a célpont polca fölött seper el.
      const h = this.csucs && rng.chance(0.75) ? { p: this.csucs } : this.hova(), y = h?.p.y ?? 6, x = Math.max(-2.6, Math.min(2.6, this.csucs ? rng.range(-0.8, 0.8) : (h?.p.x ?? 0) + rng.range(-0.8, 0.8)));
      if (this.bardok.some((b) => Math.abs(b.y - y - BARD.hossz - 0.3) < 1.5)) return;
      this.bardok.push({ id, x, y: y + BARD.hossz + 0.3, ol: rng.chance(0.5) ? -1 : 1, k: JELZES.bard, volt: 0 });
      this.szol('ajto');
    }
  }
  private ullo(ol: -1 | 1, by: number): void {
    const c = this.celpont(ol), x = c ? c.x : ol * this.arena.rng.range(1, FEL - 1);
    this.ullok.push({ id: ++this.id, x: Math.max(-FEL, Math.min(FEL, x)), y: TETO + 0.6, k: JELZES.ullo, by, v: 0, volt: false });
    this.szol('csipp');
  }

  private csapdak(dt: number): void {
    const { actors, emit, rng } = this.arena;
    for (const r of this.rugok) {
      const p = this.keres(r.p), elott = r.k;
      if (!p || p.k < 0 || p.y < this.szint) { r.k = -9; continue; }
      r.y = p.y; r.k -= dt;
      for (const m of [1.5, 1, 0.5]) if (elott > m && r.k <= m) this.szol('csipp');
      if (elott <= 0 || r.k > 0) continue;
      this.szol('hopp');
      if (p.f === 1 && !p.k) p.k = 0.4;
      for (const i of this.elok()) {
        const a = actors[i];
        if (this.szemely[i].mod !== 0 || !a.grounded || Math.abs(a.y - r.y) > 0.1 || Math.abs(a.x - r.x) > RUGO_R + 0.35) continue;
        this.elenged(i);
        // Két emeletet repít föl, de kifelé: aki nem kormányoz vissza, a savban köt ki.
        a.push(Math.sign(a.x || rng.range(-1, 1)) * 8.5, 18, 0, 0.5);
        this.ujBaj(i, 'rugo');
        this.szemely[i].ok = 'rugo'; this.szemely[i].okt = -0.8;
        emit({ type: 'safe', slot: i, cue: 'hopp' });
      }
    }
    this.rugok = this.rugok.filter((r) => r.k > -0.7);

    for (const b of this.bardok) {
      const elott = b.k;
      b.k -= dt;
      if (b.k > 0) continue;
      const fel = BARD.ido / 2, menet = Math.floor((-b.k + fel / 2) / fel);
      if (elott > 0 || menet !== b.volt) { b.volt = menet; this.szol('suhan'); }
      const h = bardHegy(b), ir = -b.ol * Math.sign(Math.sin(-b.k / BARD.ido * 2 * Math.PI));
      for (const i of this.elok()) {
        const a = actors[i], p = this.szemely[i], dy = h.y - Math.max(a.y + 0.2, Math.min(a.y + a.height * 0.9, h.y));
        if (p.ved > 0 || (p.ok === 'bard' && p.okt < 1) || Math.hypot(h.x - a.x, dy) > BARD.r + a.radius * 0.45) continue;
        const allt = p.mod === 0;
        if (allt) this.talal(i, 'bard', 'papir');
        // A láncot is elvágja: aki alatta lógott, az is esik.
        for (const j of this.lanc(i).slice(1)) { this.szemely[j].ok = 'lanc'; this.szemely[j].okt = 0; }
        // Aki lóg, annak csak a kezéről vágja le a polcot: leesik, de még elkaphat valamit.
        if (allt) { this.elenged(i, 3); a.push(ir * 5, 5, 0, 0.8); } else { this.leesik(i, 'bard', 0.25); this.ujBaj(i, 'raz'); emit({ type: 'hit', slot: i, cue: 'suhan' }); }
      }
      for (const p of this.polcok) if ((p.f === 3 || p.f === 1) && !p.k && tavol(p, h.x) < BARD.r && h.y > p.y - 0.4 && h.y < p.y + (p.f === 3 ? 3 : 0.5)) p.k = p.f === 3 ? 0.05 : 0.5;
    }
    this.bardok = this.bardok.filter((b) => -b.k < BARD.ido * BARD.db);

    const c = this.cso;
    if (c) {
      const p = this.keres(c.p);
      c.k -= dt;
      if (!p || p.k < 0 || p.y < this.szint - 0.3 || -c.k > CSO.nyitva) { this.cso = null; } else {
        c.y = p.y;
        // A nyíl kiszámíthatatlanul fordul, de előtte fél másodpercig villog.
        if ((c.v -= dt) <= 0) { c.ir = -c.ir; c.v = rng.range(1, 2); this.szol('csipp'); }
        if (c.k <= 0) for (const i of this.elok()) {
          const a = actors[i], s = this.szemely[i];
          if (s.mod !== 0 || !a.grounded || Math.abs(a.y - c.y) > 0.1 || Math.abs(a.x - c.x) > CSO.r || (s.baj === 'cso' && s.ota < 1.5)) continue;
          this.elenged(i);
          this.modba(i, 5);
          s.cel = { x: c.x, y: c.ir };
          this.ujBaj(i, 'cso');
          emit({ type: 'safe', slot: i, cue: 'suhan' });
        }
      }
    }

    for (const u of this.ullok) {
      if (u.k > 0) { u.k -= dt; continue; }
      const elott = u.y;
      u.v = Math.min(24, u.v + 60 * dt); u.y -= u.v * dt;
      for (const p of this.polcok) if ((p.f === 1 || p.f === 3) && p.k >= 0 && p.y < elott && p.y >= u.y && tavol(p, u.x) < ULLO_R) this.leszakad(p);
      for (const i of this.elok()) {
        const a = actors[i], s = this.szemely[i];
        if (s.ved > 0 || Math.abs(a.x - u.x) > ULLO_R + a.radius * 0.5 || u.y > a.y + a.height || elott < a.y) continue;
        // Csak az elsőt lapítja ki, a láncban alatta lévőket már csak lesodorja.
        if (u.volt) { if (s.mod) this.leesik(i, 'lanc', 0.3); continue; }
        u.volt = true;
        this.talal(i, 'ullo', 'lapos');
        if (s.mod) { this.leesik(i, 'polc', LAPOS); } else { this.elenged(i); a.vx = 0; a.stun = LAPOS; }
      }
    }
    this.ullok = this.ullok.filter((u) => { const el = u.y < this.szint - 0.5; if (el) this.szol('loccs'); return !el; });
  }
  private csoben(i: number, dt: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    p.mt += dt;
    const v = csoVeg(p.cel.y, p.cel.x, this.szint);
    a.x = v.x; a.y = v.y; a.vx = a.vy = 0;
    if (p.mt < CSO.ut) return;
    const fel = p.cel.y > 0;
    this.modba(i, 0);
    a.place(v.x, v.y, 0); a.grounded = false;
    a.vx = -Math.sign(v.x) * (fel ? 6.5 : 7); a.vy = fel ? 3 : 9.5;
    this.ujBaj(i, 'cso');
    if (!fel) { p.ok = 'cso'; p.okt = 0; }
    this.arena.emit({ type: 'safe', slot: i, cue: fel ? 'hopp' : 'puki' });
  }

  private tasakol(): void {
    const { actors, emit, rng } = this.arena;
    if (this.tasakDb < this.terv.tasak.length && this.t >= this.terv.tasak[this.tasakDb]) {
      this.tasakDb++;
      const p = this.polcok.filter((q) => q.k === 0 && q.f === 0 && q.y > this.sav + 1.9).sort((a, b) => a.y - b.y)[0];
      if (p && this.szakasz < 3) { this.tasak = { p: p.id, u: rng.range(-0.3, 0.3) * p.w }; this.szol('ding'); }
    }
    const f = this.tasak, p = f && this.keres(f.p);
    if (!f) return;
    if (!p || p.k < 0 || p.y < this.sav - 0.5) { this.tasak = null; return; }
    const x = p.x + f.u, i = this.elok().find((j) => Math.abs(actors[j].x - x) < 1 && actors[j].y < p.y + 1 && actors[j].y + actors[j].height > p.y - 0.1);
    if (i === undefined) return;
    if (!this.arena.practice) this.lives[i] = Math.min(MAXELET, this.lives[i] + 1);
    this.tasak = null;
    emit({ type: 'safe', slot: i, cue: 'ding' });
  }

  // ----------------------------------------------------------------- az állapot

  private allapot(): Kep { return (this.kep ??= this.rogzit()); }
  private rogzit(): Kep {
    const kov = this.szakasz < 3 ? this.terv.szakasz[this.szakasz] : Infinity, tas = this.tasak, tp = tas && this.keres(tas.p);
    return {
      szakasz: this.szakasz, valt: kov - this.t < VALT ? r(kov - this.t) : 0, ut: r(this.ut), sav: r(this.sav), hullam: this.hullam && { k: r(this.hullam.k), m: r(this.hullam.m), a: this.hullam.a },
      polcok: this.polcok.filter((p) => p.y < TETO + 1.2).map((p) => ({ id: p.id, x: r(p.x), y: r(p.y), w: r(p.w), f: p.f, k: r(p.k) })),
      bardok: this.bardok.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), ol: b.ol, k: r(b.k) })), rugok: this.rugok.map((f) => ({ id: f.id, x: r(f.x), y: r(f.y), k: r(f.k) })),
      cso: this.cso && { id: this.cso.id, x: r(this.cso.x), y: r(this.cso.y), k: r(this.cso.k), ir: this.cso.ir, v: r(this.cso.v) }, ullok: this.ullok.map((u) => ({ id: u.id, x: r(u.x), y: r(u.y), k: r(u.k), by: u.by })),
      tasak: tas && tp ? { x: r(tp.x + tas.u), y: r(tp.y) } : null,
      fog: this.szemely.map((p) => [p.mod, p.mod === 2 ? p.kit : p.mod === 1 || p.mod === 3 ? p.polc : 0, r(p.mod === 2 ? Math.min(1, p.ero) : p.mod === 0 ? p.kap : p.mt), p.raz]),
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))),
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.t < 1.6 ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3 && !this.tasak, torony: { ...this.allapot(), polcok: this.allapot().polcok.filter((p) => p.y < TETO + 0.6).map((p) => [p.id, p.x, p.y, p.w, p.f, p.k]) },
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
