import type { Actor } from '../../../game/actor.ts';
import { collideActors } from '../../../game/contact.ts';
import type { Block, Level } from '../../../game/level.ts';
import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01, smooth } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { ToronyBot } from './bot.ts';
import {
  ALAPMERET, BARD, bardHegy, CSONT, CSUSZIK, elerheto, EMELET, FEL, FELHO, GEJZIR, JELZES, LAB, LABERT, LOG, MASZIK, NYUL, PLAFON, RANT, REPED, RUGO_R, tavol, TETO, VALT,
  type Baj, type Bard, type Kep, type Mod, type Polc, type PolcFajta,
} from './state.ts';

export type Csapda = 'rugo' | 'bard';

/** Bemelegítés: előbb a mászás és a lábfogás, aztán egyenként a három csapda. Közben a sav áll. */
const LECKEK: readonly Lecke[] = [
  { id: 'maszas', cim: 'MÁSZÁS', mit: 'UGRÁS, a levegőben KAPÁS, aztán told fölfelé a kart!', mp: 7.5 },
  { id: 'lab', cim: 'LÁBFOGÁS', mit: 'Állj valaki alá: KAPÁS! Téged fognak? UGRÁS, UGRÁS!', mp: 7 },
  { id: 'polc', cim: 'REPEDŐ POLC', mit: 'Ha remeg alattad, lépj tovább!', mp: 5.5 },
  { id: 'bard', cim: 'BÁRD', mit: 'Menj ki a szürke ívből, vagy ugord át!', mp: 7.6 },
  { id: 'rugo', cim: 'RUGÓ', mit: 'Állj rá, ha fel akarsz repülni!', mp: 5 },
];
/** Az első csapda, a szakaszok kezdete és a tasakok érkezése, mp, a bemelegítés után. A próba csak a nyugodt első szakaszig megy. */
const ELES = { elso: 7, szakasz: [0, 16, 38], tasak: [12, 25] };
const PROBA = { elso: 7, szakasz: [0, 99, 99], tasak: [99], vege: 15 };
/** Induláskor a sav szintje, aztán ennyi mp alatt ér föl a rendes helyére. Az első pár másodpercben a torony sem süllyed. Szakaszonként ilyen gyors utána. */
const SAV = { be: -2.4, rendes: 1.1, ido: 9 }, TEMPO = [0.4, 0.65], NYUGI = 5;
/** A csúcs helye a képen, és hogy a sav meddig emelkedik alatta: ott megáll. */
const CSUCS = { y: 3.9, /** Négy vagy több embernél legfeljebb ennyivel később jön. */ keses: 8, sav: 2.3, /** Ennyi mp alatt ér föl odáig: a végén már a lógó lábát is eléri. */ ido: 13, /** Létszám szerint, hogy hat embernek is legyen hova lépnie. */ w: [0, 0, 2.6, 2.8, 3.2, 3.6, 3.9] };
/** A csúcson ennyi mp után letörik egy-egy darab a csúcsból, és ennyi marad belőle. */
const TORIK = { mp: [7, 12, 17, 22], marad: [0.72, 0.5, 0.34, 0.2], /** Ennyi mp után a két párkány is leszakad. */ parkany: 6 };
const VEDETT = 2, /** Ennyi ideig sziszeg a talpa, mielőtt elkapja a sav. */ AZIK = 0.3, PATTAN = 8, /** Ennyi ideig hull a bárdtól kettévágott, közben nem fogja meg polc. */ PAPIR = 0.6;
/** A kapás ennyi ideig tart. */
const KAPAS = { tart: 0.4 };
/** A kieső ennyi mp-enként dobhat, és minden további kieső ennyivel lassítja. */
const BOSSZU = { alap: 9, tobb: 3 };

/** Ami a sav előtt utoljára történt vele: a méréshez, és hogy tudjuk, mi juttatta bele. */
type Ok = 'rant' | 'lanc' | 'raz' | 'polc' | 'rugo' | 'fej' | 'bard';
interface Szemely {
  ved: number; baj: Baj; ota: number; azik: number; all: number; bosszu: number; esett: number | null; bot: ToronyBot;
  mod: Mod; /** A mostani mód óta eltelt idő. */ mt: number; polc: number; u: number; kit: number; ero: number; raz: number;
  /** Még ennyi ideig nyúl; ennyi ideig nem nyúlhat; ennyi ideig nem foghatják meg a lábát. */ kap: number; szunet: number; csuszos: number;
  /** A fogás pillanatában mért eltérés, gyorsan nullára csökken: így nem ugrik a kép. */ ox: number; oy: number;
  /** Ennyi ideje húzza lefelé a kart, és hányat kapálózott lógva. */ le: number; kapal: number;
  ok: Ok | null; okt: number; cel: { x: number; y: number }; honnan: { x: number; y: number };
}
interface P extends Polc { v: number; kor: number; block: Block }

/** Átlagos bot: a mászás közben figyel, de nem tökéletesen. */
const BOTOK: Ugyesseg = { react: 0.42, slip: 0.16, daze: 0.2 };

/** Savtorony: alulról jön a sav, polcról polcra kapaszkodva mászunk, és lerántjuk egymást. */
export class Torony implements Rules<DontoState> {
  /** Amíg fut, a meccs órája és a sav áll. */
  readonly bemutato = new Bemutato(LECKEK);
  /** Hányszor jött már a mostani lecke csapdája, és melyik polcot repesztette meg. */
  private lecke = 0;
  private torott: Polc | null = null;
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
  /** Ekkor dől le a torony, és marad csak a csúcs. */
  private csucsKor = Infinity;
  private csucsW = 0;
  private tort = 0;
  private bardok: (Bard & { volt: number })[] = [];
  private rugok: { id: number; x: number; y: number; k: number; p: number }[] = [];
  private tasak: { p: number; u: number } | null = null;
  private tasakDb = 0;
  private id = 0;
  private kovetkezo: number;
  private utolso: Csapda;
  private talalt = new Set<number>();
  private kep: Kep | null = null;
  /** Ami miatt az életek elvesztek: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, bantos = true) {
    const { actors, rng, playing } = arena;
    this.terv = arena.practice ? PROBA : ELES;
    this.kovetkezo = this.terv.elso;
    this.utolso = rng.pick(['rugo', 'bard'] as const);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    this.szemely = actors.map((_, i) => ({
      ved: 0, baj: '', ota: 9, azik: 0, all: 0, bosszu: 2.5, esett: this.lives[i] < 0 ? null : Infinity, bot: new ToronyBot(arena, i, ugyes, bantos),
      mod: 0, mt: 0, polc: -1, u: 0, kit: -1, ero: 0, raz: 0, kap: 0, szunet: 0, csuszos: 0, ox: 0, oy: 0, le: 0, kapal: 0, ok: null, okt: 9, cel: { x: 0, y: 0 }, honnan: { x: 0, y: 0 },
    }));
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    this.felso = [this.polc(0, 0, FEL * 2, 0)];
    this.epit();
  }

  /** A lógás hossza ezeknél a figuráknál. */
  private get log(): number { return LOG * this.arena.actors[0].mods.size / ALAPMERET; }
  private get lab(): number { return LAB * this.arena.actors[0].mods.size / ALAPMERET; }
  get count(): number | null { return this.bemutato.count; }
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
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJ RUGÓ KÉSZÜL...' : 'TEGYÉL EGY RUGÓT ALÁJUK!',
      buttons: [{ action: 'left', label: 'BALRA' }, { action: 'right', label: 'JOBBRA' }],
    };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      this.rugoz(action === 'left' ? -1 : 1);
      return;
    }
    if (p.mod > 2) return;
    if (action === 'jump') {
      if (this.fogo(i) >= 0) this.raz(i);
      else if (p.mod === 1) {
        // Eltolt karral fölhúzza magát. Anélkül csak kapálózik, és végül lecsúszik a keze.
        if (tolja(this.arena, i)) this.felhuz(i);
        else if (++p.kapal >= CSUSZIK.ugras) { this.elenged(i, -3); this.ujBaj(i, 'raz'); p.szunet = 0.6; }
      }
      else if (p.mod === 2) this.elenged(i);
      else a.jump();
    }
    if (action === 'grab') {
      if (p.mod === 0 && p.szunet <= 0 && a.stun <= 0 && this.fogo(i) < 0) { p.kap = KAPAS.tart; p.szunet = KAPAS.tart + CSUSZIK.ures; this.arena.emit({ type: 'grab', slot: i }); }
    }
  }

  bot(i: number, dt: number): void {
    const { arena } = this;
    arena.steer(i, 0, 0);
    if ((!this.bemutato.fut && this.t < 0.4) || (this.bemutato.lecke?.id === 'maszas' && this.bemutato.ota < 1.2) || this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.8)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (this.szemely[i].mod > 2) return;
    // Bemelegítéskor a gépiek lent maradnak, ahol a tábla nem takarja őket.
    this.szemely[i].bot.step(this.bemutato.fut ? { ...this.allapot(), plafon: 4 } : this.allapot(), this.lives, dt, (action) => this.press(i, action), this.bemutato.lecke?.id === 'lab', this.bemutato.fut && this.bemutato.lecke?.id !== 'lab');
  }

  /** Aki még játszik, és nem a sav vagy a gejzír viszi éppen. */
  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 && this.szemely[i].mod < 4 ? [i] : [])); }
  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }
  private get szint(): number { return this.sav; }
  private get plafon(): number { return this.bemutato.fut ? 6 : PLAFON; }

  /** A bemelegítés egy lépése: leckénként egyetlen csapda, a repedő polc helyén a lecke után új nő. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt);
    if (uj || vege || !this.bemutato.lecke) {
      this.bardok = []; this.rugok = []; this.lecke = 0;
      for (const p of this.polcok) if (p.f === 1 && p.y < EMELET * 2.5) { p.f = 0; if (p.k > 0) p.k = 0; }
      const t = this.torott;
      if (t && !this.polcok.some((p) => p.k >= 0 && Math.abs(p.x - t.x) < 0.1 && Math.abs(p.y - t.y) < 0.1)) this.polc(t.x, t.y, t.w, 0);
      this.torott = null;
      if (uj) this.szol('ding');
    }
    if (vege) for (const i of this.maradt()) if (this.szemely[i].mod !== 4) this.szemely[i].ved = VEDETT;
    const id = this.bemutato.lecke?.id, { ota } = this.bemutato;
    if ((id === 'bard' && !this.lecke && ota > 0.4) || (id === 'rugo' && ((!this.lecke && ota > 0.4) || (this.lecke === 1 && ota > 2.6)))) { this.lecke++; this.dob(id); }
    if (id === 'polc' && !this.lecke && ota > 0.5) {
      // Az reped meg, amelyiken a legtöbben állnak: így biztosan látja valaki közelről.
      const p = this.polcok.filter((q) => q.k === 0 && q.y > 1 && q.y < 4).sort((a, b) => this.terhe(b).length - this.terhe(a).length || a.y - b.y)[0];
      if (p) { this.lecke++; p.f = 1; this.torott = { ...p }; }
    }
  }

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol();
    // A szakaszváltást három szívdobbanás előzi meg.
    const v = this.valtIg();
    if (!this.bemutato.fut && v < VALT && Math.ceil(v) !== Math.ceil(v + dt)) this.szol('dobb');
    this.sullyed(dt);
    if (!this.bemutato.fut && this.t >= this.kovetkezo) this.kiad();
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
        if (rng.chance(0.45)) { const w = rng.range(7.6, 8.8); t.push([rng.range(-1, 1) * (FEL - w / 2), w, 0]); } else for (const o of [-1, 1]) { const w = rng.range(4.5, 5); t.push([o * (FEL - w / 2 - rng.range(0, 0.2)), w, 0]); }
      } else {
        // Fölfelé haladva egyre keskenyebb, és egyre ritkább a második polc.
        const u = clamp01((this.t - this.terv.szakasz[1]) / 24), w = rng.range(3.8, 4.6) - 1.3 * u, x = rng.range(-1, 1) * (FEL - w / 2), w2 = rng.range(3, 3.8) - 0.9 * u, x2 = -Math.sign(x || 1) * rng.range(1.2, FEL - w2 / 2);
        t.push([x, w, 0]);
        if (Math.abs(x - x2) > (w + w2) / 2 + 0.7 && !rng.chance(0.75 * u)) t.push([x2, w2, rng.chance(0.4) ? 1 : 0]);
      }
      if (alul.every((p) => t.some(([x, w, f]) => f !== 1 && elerheto(p, { x, w, y: p.y + EMELET })))) return t;
    }
    return [[0, 7, 0]];
  }

  private szakaszol(): void {
    const { szakasz } = this.terv, { rng } = this.arena;
    // A csúcsra legfeljebb hárman valók: amíg többen vannak, a torony fogy tovább alattuk, de egyszer mindenképp ledől.
    if (this.szakasz === 2 && this.csucsKor === Infinity && this.t >= szakasz[2] - VALT && (this.maradt().length <= 3 || this.t >= szakasz[2] + CSUCS.keses)) this.csucsKor = this.t + VALT;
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
            const w = Math.min(p.w, rng.range(3.6, 4.4)), szel = (p.w - w) / 2, kozel = elozo.length ? rng.pick(elozo).x + rng.range(-1.6, 1.6) : rng.range(p.x - szel, p.x + szel);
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
    if (this.szakasz === 2 && this.t >= this.csucsKor) {
      this.szakasz = 3;
      const sor = this.polcok.filter((p) => p.k >= 0 && p.f === 0).sort((a, b) => Math.abs(a.y - 6.2) - Math.abs(b.y - 6.2))[0], y = sor?.y ?? 6.2;
      // A csúcs fölött minden lezuhan, alatta két széles párkány marad, amíg a sav el nem éri.
      for (const p of this.polcok) if (p.k >= 0 && p.y > y - EMELET - 0.1) { if (p.y > y - 0.1) p.k = 0.1 + 0.05 * (TETO - Math.min(TETO, p.y)); else p.k = 0.05; }
      this.csucsW = CSUCS.w[Math.max(2, this.maradt().length)];
      this.csucs = this.polc(0, y, this.csucsW, 2);
      for (const o of [-1, 1]) this.polc(o * 3.9, y - EMELET, 3.4, 0);
      this.bardok = []; this.rugok = [];
      this.kovetkezo = this.t + 5;
      this.szol('ajto');
    }
  }

  /** Minden süllyed a képhez képest: ettől látszik mászásnak. Egyenletes és lassú, nem függ attól, ki hol tart. */
  private sullyed(dt: number): void {
    const { actors } = this.arena;
    let kell = 0;
    if (this.bemutato.fut) this.sav = SAV.be;
    else if (this.csucs) {
      kell = Math.max(0, Math.min(0.6, (this.csucs.y - CSUCS.y) * 1.2));
      this.sav = SAV.rendes + (CSUCS.sav - SAV.rendes) * clamp01((this.t - this.csucsKor - 6) / CSUCS.ido);
    } else {
      this.sav = SAV.be + (SAV.rendes - SAV.be) * smooth(this.t / SAV.ido);
      if (this.t > NYUGI) kell = TEMPO[this.szakasz - 1] + (this.szakasz === 2 ? 0.2 * clamp01((this.t - this.terv.szakasz[1]) / 24) : 0);
    }
    this.tempo += (kell - this.tempo) * (1 - Math.exp(-1.5 * dt));
    const d = this.tempo * dt;
    this.ut += d;
    for (const l of [this.polcok, this.bardok]) for (const p of l) p.y -= d;
    for (const p of this.polcok) p.block.top = p.y;
    this.lives.forEach((n, i) => { if (n > 0) actors[i].y -= d; });
    this.epit();
  }

  private keres(id: number): P | undefined { return this.polcok.find((p) => p.id === id); }
  /** Amelyik polcon áll. */
  private alatta(a: { x: number; y: number }): P | undefined { return this.polcok.find((p) => p.k >= 0 && Math.abs(p.y - a.y) < 0.06 && tavol(p, a.x) <= 0.21); }
  /** Hányan nehezednek rá, a rajta lógó lánccal együtt. */
  private terhe(p: P): number[] {
    const kozv = this.elok().filter((i) => (this.szemely[i].mod === 1 || this.szemely[i].mod === 3 ? this.szemely[i].polc === p.id : this.szemely[i].mod === 0 && this.arena.actors[i].grounded && this.alatta(this.arena.actors[i]) === p));
    return kozv.flatMap((i) => this.lanc(i));
  }

  private polcol(dt: number): void {
    for (const p of this.polcok) {
      p.kor += dt;
      if (p.k < 0) {
        p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt;
        continue;
      }
      if (p.f === 1 && !p.k && this.terhe(p).length) { p.k = REPED; this.szol('csipp'); }
      if (p.k > 0 && (p.k -= dt) <= 0) this.leszakad(p);
    }
    this.polcok = this.polcok.filter((p) => {
      const el = p.y < Math.max(-1.6, this.sav - 1.1);
      if (el && p.k < 0 && p.y > this.sav - 3 && p.w > 1.2) this.szol('loccs');
      return !el;
    });
    for (const p of this.polcok) p.block.top = p.y;
    const c = this.csucs, mp = this.t - this.csucsKor;
    if (c && mp > TORIK.parkany) for (const p of this.polcok) if (p.f !== 2 && p.k === 0) p.k = REPED;
    if (c && this.tort < TORIK.mp.length && mp >= TORIK.mp[this.tort]) {
      // Mindkét végéből letörik egy darab, és a savba esik.
      const uj = this.csucsW * TORIK.marad[this.tort++], darab = (c.w - uj) / 2;
      for (const o of [-1, 1]) { const d = this.polc(o * (uj + darab) / 2, c.y, Math.max(0.35, darab), 2); d.k = -0.01; }
      c.w = uj; c.block = { ...c.block, w: uj + 0.4 } as Block;
      this.szol('ajto');
    }
  }
  private leszakad(p: P): void {
    const rajta = this.terhe(p);
    p.k = -0.001;
    this.szol('puff');
    for (const i of rajta) this.leesik(i, 'polc', 0);
  }

  // --------------------------------------------------------------- a játékosok

  /** Ki kapaszkodik a lábába. */
  private fogo(i: number): number { return this.szemely.findIndex((p, j) => p.mod === 2 && p.kit === i && this.lives[j] > 0); }
  /** Ő és mindenki, aki alatta lóg. */
  private lanc(i: number): number[] { const ki = [i]; for (let j = this.fogo(i); j >= 0 && !ki.includes(j); j = this.fogo(j)) ki.push(j); return ki; }

  private modba(i: number, mod: Mod): void { const p = this.szemely[i]; if (mod) this.arena.actors[i].angle = 0; p.mod = mod; p.mt = 0; p.ero = 0; p.raz = 0; p.kap = 0; p.le = 0; p.kapal = 0; if (mod === 1 || mod === 2) p.szunet = 0.12; }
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
    if (p.mod !== 1 || p.mt < 0.1 || this.fogo(i) >= 0 ) return;
    const polc = p.polc;
    this.modba(i, 3);
    p.polc = polc;
    this.arena.emit({ type: 'jump', slot: i });
  }

  /** Álltában a fölötte lévő lábát kapja el, ugorva a polc szélét. Így mindig ő dönti el, mászik-e vagy ránt. */
  private kap(i: number): void {
    const { actors, emit } = this.arena, a = actors[i], p = this.szemely[i];
    let kit = -1, ar = Infinity;
    if (a.grounded) for (const j of this.elok()) {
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
    const jo = this.polcok.filter((s) => s.k >= 0 && s.y < this.plafon && s.y - a.y > NYUL.le && s.y - a.y < NYUL.fel && tavol(s, a.x) < NYUL.x).sort((s, z) => tavol(s, a.x) - tavol(z, a.x))[0];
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
          if (this.lefele(i, dt)) this.elenged(i); else if (tolja(this.arena, i)) this.felhuz(i);
        } else {
          const u = clamp01(p.mt / MASZIK);
          a.y = s.y - this.log * (1 - smooth(u));
          if (u >= 1) { this.modba(i, 0); p.polc = -1; a.place(a.x, s.y, 0, a.angle); p.csuszos = 0.25; }
        }
        return;
      }
      if (p.mod === 2) {
        const b = actors[p.kit], fold = this.polcok.filter((s) => s.k >= 0 && s.y <= a.y + 0.3 && tavol(s, a.x) < 0.2).reduce((m, s) => Math.max(m, s.y), -99);
        a.x = b.x + p.ox; a.y = Math.max(b.y - this.lab + p.oy, fold); a.vx = a.vy = a.vz = 0; a.grounded = a.y === fold;
        if (this.lefele(i, dt)) this.elenged(i);
        return;
      }
      // Szabadon: a közös mozgás, de csak a lába alatti polcok léteznek számára, így alulról át lehet ugrani rajtuk.
      const { wishX, wishZ } = a, fogjak = this.fogo(i) >= 0;
      const x = Math.abs(wishX) < 0.12 || fogjak ? 0 : Math.sign(wishX) * Math.min(1, Math.abs(wishX) * 1.25);
      a.wishX = x; a.wishZ = 0;
      Object.assign(a.mods, { speed: 0.74, jump: 1, mass: 1, grip: 1 });
      const level: Level = { blocks: ((p.baj === 'papir' && p.ota < PAPIR) || (p.baj === 'rant' && p.ota < 0.5) ? [] : this.polcok).filter((s) => s.k >= 0 && s.y <= a.y + 0.3).map((s) => s.block), killY: -30 };
      const elott = a.y;
      a.step(dt, level);
      a.wishX = wishX; a.wishZ = wishZ;
      if (Math.abs(x) > 0.1) a.angle = Math.sign(x) * 1.15; else if (a.grounded && Math.abs(a.vx) < 1) a.angle = 0;
      a.z = 0; a.vz = 0;
      // A papírrá vágott lassan, lengve hull.
      if (p.baj === 'papir' && p.ota < 1.4) a.vy = Math.max(a.vy, -3.6);
      // Akit lerántottak, az a rántó polcán is átesik, eggyel lejjebb már megkapaszkodhat.
      if (p.baj === 'rant' && p.ota < 0.6) a.vy = Math.max(a.vy, -7);
      if (Math.abs(a.x) > FEL + 2.2) { a.x = Math.sign(a.x) * (FEL + 2.2); a.vx = 0; }
      // A kép teteje fölé senki sem repül ki.
      if (a.y > TETO - 1.6 && a.vy > 0) a.vy *= Math.exp(-14 * dt);
      if (a.y > TETO) { a.y = TETO; a.vy = Math.min(0, a.vy); }
      for (const e of a.drainEvents()) emit({ type: e, slot: i });
      if (a.grounded && elott > -50 && this.lefele(i, dt)) {
        const s = this.alatta(a);
        if (s && !fogjak && this.polcok.some((q) => q !== s && q.k >= 0 && q.y < s.y - 0.5 && q.y > this.szint + 0.3 && tavol(q, a.x) < 1.5)) { a.y -= 0.36; a.vy = -3; a.grounded = false; }
      }
      p.all = a.speed > 1.5 ? 0 : p.all + dt;
      if (!a.grounded && fogjak) this.elenged(i);
      if (p.kap > 0) { p.kap -= dt; if (a.stun <= 0) this.kap(i); }
    };
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.okt += dt; p.bosszu = Math.max(0, p.bosszu - dt); p.szunet = Math.max(0, p.szunet - dt); p.csuszos = Math.max(0, p.csuszos - dt);
      if (n < 0) return;
      if (p.mod === 4) this.repul(i, dt);
      else if (n === 0) { a.place(...this.felhon(i)); return; }
      else if (p.mod !== 2) lep(i);
    });
    // A lábba kapaszkodók felülről lefelé, mert a helyük a fölöttük lévőétől függ.
    for (const i of this.elok()) if (this.szemely[i].mod < 2 && this.fogo(i) >= 0) for (const j of this.lanc(i).slice(1)) if (this.szemely[j].mod === 2) lep(j);
    for (const c of this.utkozik()) {
      actors[c.by].z = actors[c.on].z = 0;
      if (c.type !== 'stomp') continue;
      // Fejre ugrás: a felső kicsit pattan, az alsót félrelöki, és kormányzás nélkül ő is lepottyan róla. A csúcson így lehet helyet cserélni.
      const f = actors[c.by], l = actors[c.on];
      f.vy = PATTAN; f.vx = -(Math.sign(l.x - f.x) || 1) * 4.5 + f.wishX * 5; f.vz = 0;
      l.stun = Math.min(l.stun, 0.2);
      if (l.grounded) l.vx = (Math.sign(l.x - f.x) || 1) * 7;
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
      if (Math.abs(fent.x - lent.x) > 2 || this.polcok.some((p) => p.k >= 0 && p.y > lent.y + 0.3 && p.y < fent.y + 0.1 && tavol(p, fent.x) < 0.3)) continue;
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
      if (Math.floor(elott * 4) !== Math.floor(p.ero * 4)) this.szol('tikk');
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
    for (const i of this.elok()) {
      const p = this.szemely[i], a = actors[i];
      p.azik = a.y < l ? p.azik + dt : Math.max(0, p.azik - dt * 2);
      if (p.azik > AZIK || a.y < l - 0.7) this.savba(i);
    }
  }
  private savba(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    this.elenged(i, -1);
    if (p.ved <= 0) this.talal(i, p.okt < 2.6 && p.ok ? p.ok : 'sav', 'csont');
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
    // A csúcson csak a leérkezésig védett: aki nem kormányoz rá, annak a visszaesés is egy élet.
    p.ved = this.csucs ? 0.5 : VEDETT; p.ok = null; p.azik = 0;
  }
  /** Magasan lévő, ép polc, ahol kevesen vannak. Induláskor választ, utána kitart mellette. */
  private erkezo(i: number): { x: number; y: number } {
    const p = this.szemely[i], { actors, rng } = this.arena;
    let s = this.keres(p.polc);
    if (!s || s.k !== 0) {
      const jo = this.polcok.filter((q) => q.k === 0 && q.f !== 1 && q.y > this.szint + (this.csucs ? 0.4 : 2) && q.y < (this.csucs ? 9 : this.plafon - 0.8));
      const ar = (q: P) => Math.abs(q.y - 6) * (this.csucs ? 0.3 : 1) + 1.5 * this.elok().filter((j) => Math.abs(actors[j].y - q.y) < 1 && tavol(q, actors[j].x) < 0.6).length + rng.range(0, 1.2);
      s = jo.map((q) => ({ q, a: ar(q) })).sort((a, b) => a.a - b.a)[0]?.q ?? this.csucs ?? this.polcok[0];
      p.polc = s?.id ?? -1;
      p.u = s ? rng.range(-0.35, 0.35) * s.w : 0;
    }
    return s ? { x: s.x + p.u, y: s.y } : { x: 0, y: 5 };
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz. Utána rövid ideig semmi sem árthat neki. */
  private talal(i: number, mi: string, baj: Baj): void {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i)) return;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[mi] = (this.elvitt[mi] ?? 0) + 1;
    p.ved = VEDETT;
    this.ujBaj(i, baj);
    this.arena.emit(baj === 'csont' ? { type: 'fell', slot: i, cue: 'loccs' } : { type: 'hit', slot: i, cue: 'suhan' });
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
    this.bardok = []; this.rugok = []; this.tasak = null;
    this.sav += ((this.csucs ? 1 : 0.4) - this.sav) * (1 - Math.exp(-1.5 * dt));
    for (const p of this.polcok) { if (p.k > 0) p.k = 0; if (p.k < 0) { p.k -= dt; p.v += 26 * dt; p.y -= p.v * dt; p.block.top = p.y; } }
    this.polcok = this.polcok.filter((p) => p.y > this.sav - 1.2);
    const jo = this.polcok.filter((p) => p.k === 0), hely = this.csucs ?? jo.sort((a, b) => Math.abs(a.y - 5) - Math.abs(b.y - 5))[0];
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
      a.step(dt, { blocks: this.polcok.filter((s) => s.k >= 0 && s.y <= a.y + 0.3).map((s) => s.block), killY: -30 });
      if (a.grounded) a.angle = 0;
      a.drainEvents();
    });
  }

  // ---------------------------------------------------------------- a csapdák

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  /** Mindig élő játékos közelébe céloz; aki áll, azt szívesebben. */
  private celpont(ol = 0): Actor | undefined {
    const { rng, actors } = this.arena, jo = this.elok().filter((i) => !ol || Math.sign(actors[i].x || ol) === ol);
    return jo.map((i) => ({ i, k: rng.next() - this.szemely[i].all * 0.6 })).sort((a, b) => a.k - b.k).map(({ i }) => actors[i])[0];
  }
  /** Egy polc a célpont közelében, amelyik még jó darabig a sav fölött lesz. */
  private hova(ol = 0): { p: P; x: number } | null {
    const { rng } = this.arena, c = this.celpont(ol), jo = this.polcok.filter((p) => p.k === 0 && (p === this.csucs || p.y > this.sav + 1.5) && p.y < (this.bemutato.fut ? 4 : this.plafon) && (!this.bemutato.fut || p.y > 1));
    if (!jo.length) return null;
    const x = c?.x ?? 0, y = c?.y ?? 6, p = jo.sort((a, b) => Math.abs(a.y - y) + tavol(a, x) * 0.6 - Math.abs(b.y - y) - tavol(b, x) * 0.6)[0], szel = Math.max(0, p.w / 2 - 0.75);
    return { p, x: Math.max(p.x - szel, Math.min(p.x + szel, x + rng.range(-1, 1) * (this.csucs ? 0.2 : 1))) };
  }

  /** Egyszerre egy csapda, felváltva. A 2. szakaszban néha a kettő együtt. */
  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz;
    // Amíg sokan vannak a csúcson, elég nekik egymás: csapda csak az utolsó háromnak jön.
    if (k === 3) {
      // Aki a csúcson csak áll vagy egy helyben ugrál, az alá rugó nő: kivárni nem lehet.
      if (this.elok().some((i) => this.szemely[i].all > 2.5)) { this.rugoz(); this.kovetkezo = this.t + 3; return; }
      if (this.maradt().length > 3) { this.kovetkezo = this.t + 0.5; return; }
    }
    this.utolso = this.utolso === 'bard' || this.bardok.length ? 'rugo' : 'bard';
    this.dob(this.utolso);
    if (k === 2 && rng.chance(0.35)) this.dob(this.utolso === 'bard' ? 'rugo' : 'bard');
    this.kovetkezo = this.t + [5.5, 4.8, 6.2][k - 1];
  }
  dob(c: Csapda): void {
    const { rng } = this.arena;
    if (c === 'rugo') this.rugoz();
    if (c === 'bard' && !this.bardok.length) {
      // Úgy lóg be, hogy a legalsó pontján épp a célpont polca fölött seper el.
      const h = this.csucs ? { p: this.csucs } : this.hova(), y = h?.p.y ?? 5, x = Math.max(-2.6, Math.min(2.6, this.csucs ? 0 : (h?.p.x ?? 0) + rng.range(-0.8, 0.8)));
      this.bardok.push({ id: ++this.id, x, y: y + BARD.hossz + 0.3, ol: rng.chance(0.5) ? -1 : 1, k: JELZES.bard, volt: 0 });
      this.szol('ajto');
    }
  }
  /** Rugó valakinek a közelébe. A kieső azt is megmondhatja, melyik oldalra. */
  private rugoz(ol = 0): void {
    const h = this.hova(ol);
    if (!h || this.rugok.length > 2) return;
    this.rugok.push({ id: ++this.id, x: h.x, y: h.p.y, p: h.p.id, k: JELZES.rugo });
    this.szol('csipp');
  }

  private csapdak(dt: number): void {
    const { actors, emit, rng } = this.arena;
    for (const r of this.rugok) {
      const p = this.keres(r.p), elott = r.k;
      if (!p || p.k < 0 || p.y < this.szint) { r.k = -9; continue; }
      r.y = p.y; r.k -= dt;
      for (const m of [1.5, 1, 0.5]) if (elott > m && r.k <= m) this.szol('csipp');
      // Egy pillanatig azt is feldobja, aki épp ekkor érkezik rá.
      if (r.k > 0 || r.k < -0.35) continue;
      if (elott > 0) { this.szol('hopp'); if (p.f === 1 && !p.k) p.k = 0.4; }
      for (const i of this.elok()) {
        const a = actors[i];
        if (this.szemely[i].mod !== 0 || !a.grounded || Math.abs(a.y - r.y) > 0.1 || Math.abs(a.x - r.x) > RUGO_R + 0.35) continue;
        this.elenged(i);
        // Két emeletet repít föl, és kicsit kifelé: a szélén állónak vissza kell kormányoznia.
        a.push(Math.sign(a.x || rng.range(-1, 1)) * 3.2, this.bemutato.fut ? 15.5 : 18.5, 0);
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
        if (p.ved > 0 || (p.ok === 'bard' && p.okt < 1.8) || Math.hypot(h.x - a.x, dy) > BARD.r + a.radius * 0.45) continue;
        // A bárd nem visz életet: papírvékonyra vágva hull lefelé, polcokon át. Csak a sav öl, ezért ér valamit magasan lenni.
        // A láncot is elvágja: aki alatta lógott, az is esik.
        for (const j of this.lanc(i).slice(1)) { this.szemely[j].ok = 'lanc'; this.szemely[j].okt = 0; }
        this.leesik(i, 'bard', PAPIR, 1);
        a.push(ir * 2.5, 0, 0);
        p.ved = 0.1; this.ujBaj(i, 'papir');
        emit({ type: 'hit', slot: i, cue: 'suhan' });
      }
      for (const p of this.polcok) if (p.f === 1 && !p.k && tavol(p, h.x) < BARD.r && Math.abs(h.y - p.y) < 0.5) p.k = 0.8;
    }
    this.bardok = this.bardok.filter((b) => -b.k < BARD.ido * BARD.db);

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
  /** Ennyi mp múlva törik le valami. */
  private valtIg(): number { return (this.szakasz === 1 ? this.terv.szakasz[1] : this.szakasz === 2 ? this.csucsKor : this.csucsKor + (TORIK.mp[this.tort] ?? Infinity)) - this.t; }
  private rogzit(): Kep {
    const v = this.valtIg(), tas = this.tasak, tp = tas && this.keres(tas.p);
    return {
      szakasz: this.szakasz, valt: !this.bemutato.fut && v < VALT && v > 0 ? r(v) : 0, ut: r(this.ut), sav: r(this.sav),
      plafon: this.plafon, polcok: this.polcok.filter((p) => p.y < TETO + 1.2).map((p) => ({ id: p.id, x: r(p.x), y: r(p.y), w: r(p.w), f: p.f, k: r(p.k) })),
      bardok: this.bardok.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), ol: b.ol, k: r(b.k) })), rugok: this.rugok.map((f) => ({ id: f.id, x: r(f.x), y: r(f.y), k: r(f.k) })),
      tasak: tas && tp ? { x: r(tp.x + tas.u), y: r(tp.y) } : null,
      fog: this.szemely.map((p) => [p.mod, p.mod === 2 ? p.kit : p.mod === 1 || p.mod === 3 ? p.polc : 0, r(p.mod === 2 ? Math.min(1, p.ero) : p.mod === 0 ? p.kap : p.mt), p.raz]),
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))),
    };
  }
  state(): DontoState {
    const { plafon: _, ...kep } = this.allapot();
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.bemutato.fut && this.bemutato.lecke?.id === 'maszas' && this.bemutato.ota < 1.5 ? 'be' : 'megy', t: this.t, win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.szakasz === 3 && !this.tasak, bemutato: this.bemutato.allapot(), torony: { ...kep, polcok: kep.polcok.filter((p) => p.y < TETO + 0.6).map((p) => [p.id, p.x, p.y, p.w, p.f, p.k]) },
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
/** Fölfelé vagy oldalra tolja a kart: ettől húzódzkodik föl. Aki csak nyomkod, az lógva marad. */
const tolja = (arena: Arena, i: number) => { const { x, z } = arena.stick(i); return z < 0.45 && Math.hypot(x, z) > 0.4; };
