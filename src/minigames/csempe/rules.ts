import type { Effect } from '../../shared/protocol.ts';
import { award, clamp01, hiba, lassu, smooth } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { IRANY, jegyez, ut, type Emlek, type Fajta } from './bot.ts';
import { palya, szomszed } from './palya.ts';
import { MUTATOK, latszik, hanyas, LADA, ladaHely, LAP, lapX, lapZ, LE_Y, N, OSZLOP, SAV, type CsempeState } from './state.ts';

/** A három menet: hány mp-ig látszanak a jó csempék, és hány pirula fekszik kint. */
export const MENETEK = [{ mutat: 3.6, pirula: 2 }, { mutat: 3, pirula: 3 }, { mutat: 2.5, pirula: 4 }] as const;
export const TIMING = {
  be: 1.3, vege: 3,
  /** Egy lépés, az első ismétlés és a további ismétlések tartott karnál. */
  lep: 0.19, elso: 0.4, ismet: 0.3,
  /** Átlós, kétértelmű húzásnál ennyit vár, hátha eldől. */
  dont: 0.07,
  /** Rossz csempe: ennyit remeg az áldozattal. Elhasznált jó csempe: ennyi idő van továbbszaladni róla. Ennyi múlva nő vissza bármelyik. */
  remeg: 0.42, recseg: 0.62, vissza: 2.4,
  /** A beszakadástól ennyi idő múlva bukkan fel a ládában, és ennyi alatt ugrik a rajtra. */
  merul: 0.85, maszik: 0.6,
  /** Legkésőbb ennyivel a rajt után kezd omlani a pálya, de az első beérkező után `elsoUtan` mp-cel mindenképp. Oszloponként `sor`, `int`: ennyivel előtte remeg. */
  omlik: 10, elsoUtan: 1, sor: 0.58, int: 0.58,
  /** Utolsó esély: az omlás előtt ennyivel még egyszer felvillannak a jó csempék, ennyi időre. */
  mentoElott: 0.4, mento: 0.8,
  /** Ennyi ideig látszik a DUPLA! az utolsó menet előtt. */
  dupla: 1.3,
} as const;
/** Hunyorgó padló: ennyiszeresére rövidül a bemutató, aztán ennyi mp-enként újra felvillannak a jó csempék, ennyi időre. */
export const HUNYOR = { mutat: 0.45, minden: 2.6, ideig: 0.5 };
/** Ennyi lépést bír el egy jó csempe: a másodiktól megreped, a harmadiktól recsegni kezd, és leszakad. Aki azonnal továbblép róla, megússza. */
export const BIR = 2;
export const PIRULA = 3, CELPONT = [4, 3, 2, 1, 1, 1];
/** Az utolsó menet duplán számít. */
export const SZORZO = [1, 1, 2];
/** A kar ennél nagyobb kitérése lép, és ennél kisebb számít elengedettnek. */
const HUZ = 0.45, ENGED = 0.3;

type Hol = 'r' | 'z' | 'l' | 'c' | '-';
interface Bab {
  hol: Hol; /** Oszlop és sáv. */ c: number; s: number;
  /** Mióta van ebben a helyzetben (lépésben, zuhanásban, ládában). */ t: number;
  /** Lépés közben honnan indult. */ from: { x: number; y: number; z: number }; lep: boolean;
  /** Rossz csempén áll, már nem léphet el. */ fogva: boolean;
  /** Az elkezdett irány a karon, -1: elengedve. */ kar: number; ism: number;
  /** Átlós húzás: erre lépne, és ennyi ideje nem dőlt el. */ sejt: number; ketes: number;
  /** Lépés közben kért következő irány. */ kert: number;
  /** Többé nem jön vissza ebben a menetben. */ ki: boolean;
  /** Hányadikként ért célba. */ hely: number;
  /** Csempék, amelyekre elsőként lépett, és a felvett pirulák ebben a menetben. */ szinez: number; falt: number;
}

/** A kar négy iránya közül a legerősebb és a második: 0 jobbra, 1 le, 2 balra, 3 fel. */
function ketto(x: number, z: number): [number, number, number] {
  const e = [x, z, -x, -z], a = e.indexOf(Math.max(...e)), rest = e.filter((_, i) => i !== a);
  return [a, e[a], Math.max(...rest)];
}
/** Merre lép a kar, -1: semerre. A `volt` irányt kicsit nehezebb elhagyni, így tartás közben és a karon körbeérő ujjnál sem billeg. */
export function irany(x: number, z: number, volt = -1): number {
  if (Math.hypot(x, z) < (volt < 0 ? HUZ : ENGED)) return -1;
  const [best, ero] = ketto(x, z);
  return volt >= 0 && best !== volt && ero < 1.35 * [x, z, -x, -z][volt] ? volt : best;
}

export class Csempe implements Rules<CsempeState> {
  private phase: CsempeState['phase'] = 'be';
  private t = 0;
  round = 0;
  jo: boolean[] = [];
  pirula: number[] = [];
  /** Csempénként ki színezte be, hányan léptek rá, és mennyi van még hátra a remegésből, illetve a visszanövésből. */
  szin: number[] = []; lepes: number[] = []; private remeg: number[] = []; private hiany: number[] = [];
  readonly bab: Bab[];
  private emlek: (Emlek | null)[] = [];
  private sorrend: number[] = [];
  private beert = 0;
  private omlott = -1;
  /** Ekkor kezd omlani a pálya ebben a menetben. */
  private omlik: number = TIMING.omlik;
  private mentve = false;
  /** Az első menet mindig egyszerre mutat, a többi két másik módon. */
  private readonly modok: number[];

  constructor(private readonly arena: Arena, private readonly fajta: (slot: number) => Fajta = () => 'atlag') {
    this.bab = arena.actors.map(() => ({
      hol: '-', c: -1, s: 0, t: 0, from: { x: 0, y: 0, z: 0 }, lep: false, fogva: false, kar: -1, ism: 0, sejt: -1, ketes: 0, kert: -1, ki: false, hely: -1, szinez: 0, falt: 0,
    }));
    this.modok = arena.mutans ? [0, 0, 0] : [0, ...arena.rng.shuffle([1, 2, 3])];
    this.felall();
  }

  get done(): boolean { return this.phase === 'vege' && this.round === MENETEK.length - 1 && this.t >= TIMING.vege; }
  /** Ennyivel tovább állnak fel a DUPLA! felirat miatt. */
  private get elo(): number { return SZORZO[this.round] > 1 ? TIMING.dupla : 0; }
  /** Az utolsó menet előtt DUPLA!, aztán RAJT!, amint eltűnnek a jelek. */
  get count(): number | null { return this.phase === 'megy' && this.t < 0.6 ? 0 : this.phase === 'be' && this.t < this.elo ? 4 : null; }
  private get mento(): boolean { const t = this.t - this.omlik + TIMING.mentoElott; return this.phase === 'megy' && ((t >= 0 && t < TIMING.mento) || (!!this.arena.mutans && this.t >= HUNYOR.minden && this.t < this.omlik && this.t % HUNYOR.minden < HUNYOR.ideig)); }
  /** Ennyi mp-ig látszanak a menet elején. */
  private get mutat(): number { return MENETEK[this.round].mutat * MUTATOK[this.modok[this.round]].szor * (this.arena.mutans ? HUNYOR.mutat : 1); }
  get tension(): number { return this.phase === 'megy' ? Math.min(1, 0.4 + 0.6 * clamp01(this.t > this.omlik ? 1 : (this.t - 3) / 9)) : this.phase === 'mutat' ? 0.25 : 0.1; }
  /** Hányadik oszlopig omlott le a pálya: -1 még a rajt is megvan, 0 csak a rajt csapódott le. */
  private get omlas(): number { return this.phase === 'megy' ? Math.max(-1, Math.floor((this.t - this.omlik) / TIMING.sor)) : this.omlott; }

  spawn(slot: number): { x: number; z: number; angle: number } { const b = this.bab[slot]; return { x: lapX(-1), z: lapZ(b.s), angle: b.hol === '-' ? 0 : Math.PI / 4 }; }

  /** Új menet: friss pálya, mindenki a rajtra, külön sávba. */
  private felall(): void {
    const { rng, playing, actors } = this.arena;
    Object.assign(this, palya(rng, MENETEK[this.round].pirula));
    this.szin = Array(N).fill(-1); this.lepes = Array(N).fill(0); this.remeg = Array(N).fill(0); this.hiany = Array(N).fill(0);
    this.sorrend = rng.shuffle(actors.map((_, i) => i));
    this.beert = 0; this.omlott = -1; this.omlik = TIMING.omlik; this.mentve = false; this.emlek = []; this.haboz.clear();
    const db = actors.filter((_, i) => playing(i)).length, savok = db > 4 ? [0, 1, 2, 3, 4, 5] : db > 2 ? [1, 2, 3, 4] : [2, 3];
    let k = 0;
    for (const i of this.sorrend) {
      Object.assign(this.bab[i], { hol: playing(i) ? 'r' : '-', c: -1, s: savok[k % savok.length], t: 0, lep: false, fogva: false, kar: -1, ism: 0, sejt: -1, ketes: 0, kert: -1, ki: false, hely: -1, szinez: 0, falt: 0 });
      if (playing(i)) k++;
      const s = this.spawn(i);
      actors[i].place(s.x, 0, s.z, s.angle);
    }
  }

  /** A bot ugyanúgy egy csempét lép, mint a kar. */
  bot(slot: number, dt: number): void {
    const b = this.bab[slot], { rng } = this.arena, fajta = this.fajta(slot);
    if (this.phase !== 'megy' || b.hol !== 'r') return;
    const e = (this.emlek[slot] ??= jegyez(rng, this.jo, MENETEK[this.round].mutat * (this.arena.mutans ? HUNYOR.mutat : 1), fajta, hiba(this.arena, slot)));
    if (b.fogva) return;
    e.var -= dt;
    if (e.var > 0 || b.lep) return;
    const tud = (i: number) => (this.szin[i] >= 0 ? 1 : e.hisz[i]);
    // A repedt csempét látja, és kerüli, a lyukat is. A még érintetlen jó csempe a legvonzóbb, mert pontot ér.
    const ar = (i: number) => (this.hiany[i] > 0 || this.remeg[i] > 0 ? 9 : this.lepes[i] >= BIR ? 2.2 : this.szin[i] >= 0 ? 1.05 : tud(i) > 0 ? 0.75 : tud(i) < 0 ? 40 : fajta === 'vak' ? 1 : 5);
    let d = -1;
    if (fajta === 'koveto') d = this.kovet(b);
    else {
      const p = this.pirulaert(b, e, ar);
      d = (p >= 0 ? ut(b.c, b.s, ar, p) : ut(b.c, b.s, ar)).d;
    }
    if (d < 0) { e.var = 0.12; return; }
    const c = b.c + IRANY[d][0], s = b.s + IRANY[d][1], i = hanyas(c, s), palyan = c >= 0 && c < OSZLOP;
    // Lyuk vagy remegő csempe előtt vár egy kicsit, ha van még idő. Ha nem biztos a dolgában, előbb megtorpan.
    if (palyan && (this.hiany[i] > 0 || this.remeg[i] > 0) && this.t < this.omlik) { e.var = 0.15; return; }
    if (palyan && tud(i) <= 0 && fajta !== 'vak' && !this.haboz.has(slot)) { this.haboz.add(slot); e.var = rng.range(0.15, 0.6); return; }
    this.haboz.delete(slot);
    this.lep(slot, d);
    e.var = TIMING.lep + rng.range(0.14, 0.34) * lassu(this.arena, slot) * e.tempo + (rng.chance(0.14) ? rng.range(0.2, 0.7) : 0);
  }
  /** Melyik piruláért éri meg most elmenni, -1: egyikért sem. Ha a zsákutca töve már repedt lenne visszafelé, többnyire lemond róla. */
  private pirulaert(b: Bab, e: Emlek, ar: (i: number) => number): number {
    const { rng } = this.arena, moho = e.moho === 1;
    if (this.t > this.omlik - 2.5 && !moho) return -1;
    if (e.pirula >= 0 && this.pirula.includes(e.pirula)) return this.jarhato(e.pirula) || moho ? e.pirula : (e.pirula = -1);
    if (e.pirula === -2) return -1;
    let best = -1, k = Infinity;
    for (const p of this.pirula) { const a = ut(b.c, b.s, ar, p).ar; if (a < k && (moho || this.jarhato(p))) { k = a; best = p; } }
    // Fut a célért, ha nem csábítja elég erősen. A döntése a menet végéig, illetve a következő piruláig áll.
    e.pirula = best >= 0 && (moho || (k < 14 && rng.chance(e.moho))) ? best : -2;
    return Math.max(-1, e.pirula);
  }
  /** Vissza is lehet-e jönni a zsákutcából. */
  private jarhato(p: number): boolean { return szomszed(p).some((k) => this.jo[k] && this.lepes[k] < BIR) || this.bab.some((b) => b.hol === 'r' && szomszed(p).includes(hanyas(b.c, b.s))); }
  /** Csak a már beszínezett csempéken megy, azokon a lehető legelőrébb. */
  private kovet(b: Bab): number {
    let best = -1, tavol = b.c;
    for (let i = 0; i < N; i++) {
      if (this.szin[i] < 0 || Math.floor(i / SAV) <= tavol) continue;
      const { d } = ut(b.c, b.s, (k) => (this.szin[k] >= 0 && this.hiany[k] <= 0 ? 1 : Infinity), i);
      if (d >= 0) { best = d; tavol = Math.floor(i / SAV); }
    }
    return best < 0 && b.c === OSZLOP - 1 ? 0 : best;
  }
  private readonly haboz = new Set<number>();

  /** Egy csempényi lépés. Lépés közben a következő irányt megjegyzi. */
  lep(slot: number, d: number): void {
    const b = this.bab[slot], a = this.arena.actors[slot];
    if (this.phase !== 'megy' || b.hol !== 'r' || b.fogva) return;
    if (b.lep) { b.kert = d; return; }
    const c = b.c + IRANY[d][0], s = b.s + IRANY[d][1];
    a.angle = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][d];
    if (c < -1 || s < 0 || s >= SAV || (c === -1 && this.omlas >= 0)) return;
    b.from = { x: a.x, y: 0, z: a.z };
    Object.assign(b, { c, s, t: 0, lep: true, kert: -1 });
  }

  step(dt: number): void {
    const { arena } = this;
    this.t += dt;
    this.bab.forEach((b, i) => {
      if (b.hol !== '-' && !arena.playing(i)) b.hol = '-';
      // Aki menet közben csatlakozik, a ládából mászik ki, vagy ott várja a következőt.
      else if (b.hol === '-' && arena.playing(i)) Object.assign(b, { hol: 'l', t: 0, c: -1, lep: false, fogva: false, kar: -1, kert: -1, hely: -1, szinez: 0, falt: 0, ki: this.phase !== 'megy' || this.t + TIMING.maszik > this.omlik });
    });
    if (this.phase === 'be' && this.t >= TIMING.be + this.elo) this.valt('mutat', 'ding');
    else if (this.phase === 'mutat' && this.t >= this.mutat) this.valt('megy');
    else if (this.phase === 'vege' && this.t >= TIMING.vege && this.round < MENETEK.length - 1) { this.round++; this.valt('be'); this.felall(); }
    if (this.phase === 'megy') { this.omol(); this.ment(); }
    this.csempek(dt);
    for (const i of this.sorrend) this.mozdul(i, dt);
    if (this.phase === 'megy' && this.bab.every((b) => b.hol === '-' || b.hol === 'c' || (b.hol === 'l' && b.ki))) this.lezar();
  }
  private valt(phase: CsempeState['phase'], cue?: Effect): void { this.phase = phase; this.t = 0; if (cue) this.szol(-1, cue); }
  private szol(slot: number, cue: Effect): void { this.arena.emit({ type: 'cue', slot, cue }); }

  /** Az utolsó felvillanás kezdete: aki még úton van, újra látja, merre rohanhat. */
  private ment(): void {
    if (!this.mento) { this.mentve = false; return; }
    if (this.mentve) return;
    this.mentve = true;
    this.szol(-1, 'ding');
    for (const e of this.emlek) if (e) this.jo.forEach((j, i) => { if (this.arena.rng.chance(0.75)) e.hisz[i] = j ? 1 : -1; });
  }
  private omol(): void {
    const was = this.omlott, now = Math.min(this.omlas, OSZLOP);
    if (now <= was) return;
    this.omlott = now;
    this.szol(-1, now === 0 ? 'ajto' : 'puff');
    this.pirula = this.pirula.filter((p) => p >= now * SAV);
    // `now` 0: a rajtlap csapódik le, 1: az első oszlop potyog le, és így tovább.
    this.bab.forEach((b, i) => { if (b.hol === 'r' && b.c < now) { b.ki = true; this.zuhan(i); } });
  }
  private csempek(dt: number): void {
    for (let i = 0; i < N; i++) {
      if (this.remeg[i] > 0) {
        this.remeg[i] -= dt;
        if (this.remeg[i] <= 0) {
          // Tiszta lappal nő vissza: nincs színe, és újra két lépést bír.
          this.hiany[i] = TIMING.vissza; this.szin[i] = -1; this.lepes[i] = 0;
          this.szol(-1, 'pukk');
          this.bab.forEach((b, s) => { if (b.hol === 'r' && !b.lep && b.c >= 0 && hanyas(b.c, b.s) === i) this.zuhan(s); });
        }
      } else if (this.hiany[i] > 0) this.hiany[i] = Math.max(0, this.hiany[i] - dt);
    }
  }

  private zuhan(slot: number): void {
    const b = this.bab[slot], a = this.arena.actors[slot];
    b.from = { x: a.x, y: a.y, z: a.z };
    // Ha a rajt is odavan, vagy odalesz, mire kimászna, nincs hová visszatérni.
    if (this.t + TIMING.merul + TIMING.maszik > this.omlik) b.ki = true;
    Object.assign(b, { hol: 'z', t: 0, lep: false, fogva: false, kert: -1, sejt: -1, c: -1 });
    this.arena.emit({ type: 'hit', slot, cue: 'suhan' });
  }

  private mozdul(slot: number, dt: number): void {
    const b = this.bab[slot], a = this.arena.actors[slot], x = a.x, y = a.y, z = a.z;
    if (b.hol === '-') return;
    b.t += dt;
    let ugrott = false;
    if (b.hol === 'r') {
      this.kar(slot, dt);
      const h = this.hely(slot);
      if (b.lep) {
        const k = clamp01(b.t / TIMING.lep);
        a.x = b.from.x + (h.x - b.from.x) * k; a.z = b.from.z + (h.z - b.from.z) * k; a.y = 0.5 * 4 * k * (1 - k);
        if (k >= 1) { b.lep = false; this.leer(slot); if (b.kert >= 0) { const d = b.kert; b.kert = -1; this.lep(slot, d); } }
      } else { const k = 1 - Math.exp(-10 * dt); a.x += (h.x - a.x) * k; a.z += (h.z - a.z) * k; a.y = 0; }
    } else if (b.hol === 'z') {
      const was = a.y;
      a.y = b.from.y - 17 * b.t * b.t;
      if (was > LE_Y - 0.6 && a.y <= LE_Y - 0.6) this.szol(slot, 'loccs');
      a.y = Math.max(LE_Y - 3.2, a.y);
      if (b.t >= TIMING.merul) { const l = ladaHely(slot); Object.assign(b, { hol: 'l', t: 0 }); a.x = l.x; a.z = l.z; a.y = LADA.y - 2.2; a.angle = 0; ugrott = true; }
    } else if (b.hol === 'l') {
      const l = ladaHely(slot);
      if (b.ki || this.phase !== 'megy') { a.x = l.x; a.z = l.z; a.y = LADA.y - 2.2 * (1 - smooth(b.t / 0.4)); a.angle = 0; ugrott = b.t <= dt; }
      else {
        // Kiugrik a ládából a legüresebb, azon belül a legközelebbi rajthelyre.
        if (b.t <= dt * 1.5) { b.c = -1; b.s = [0, 1, 2, 3, 4, 5].map((s) => ({ s, n: this.bab.filter((o) => o !== b && o.hol === 'r' && o.c === -1 && o.s === s).length })).sort((p, q) => p.n - q.n || p.s - q.s)[0].s; }
        const k = clamp01(b.t / TIMING.maszik), hx = lapX(-1), hz = lapZ(b.s);
        a.x = l.x + (hx - l.x) * k; a.z = l.z + (hz - l.z) * k; a.y = (LADA.y - 0.8) * (1 - k) + 2.6 * 4 * k * (1 - k);
        a.angle = Math.atan2(hx - l.x, hz - l.z);
        if (k >= 1) { Object.assign(b, { hol: 'r', t: 0, kar: -1, sejt: -1 }); a.y = 0; a.angle = Math.PI / 2; if (this.omlas >= 0) { b.ki = true; this.zuhan(slot); } }
      }
    } else {
      const k = clamp01(b.t / 0.4), hx = lapX(OSZLOP) + 0.35, hz = lapZ(b.s);
      a.x = b.from.x + (hx - b.from.x) * k; a.z = b.from.z + (hz - b.from.z) * k; a.y = k < 1 ? 0.7 * 4 * k * (1 - k) : 0;
      if (k >= 1) a.angle = -0.25;
    }
    a.grounded = b.hol === 'r' || (b.hol === 'c' && b.t > 0.4) || (b.hol === 'l' && (b.ki || this.phase !== 'megy'));
    if (ugrott) a.vx = a.vy = a.vz = 0;
    else { a.vx = (a.x - x) / dt; a.vy = (a.y - y) / dt; a.vz = (a.z - z) / dt; }
  }

  private kar(slot: number, dt: number): void {
    const b = this.bab[slot], { stick, isBot } = this.arena;
    if (isBot(slot) || this.phase !== 'megy') return;
    const { x, z } = stick(slot), d = irany(x, z, b.kar);
    if (d < 0) {
      // Egy gyors, átlós pöccintés sem vész el.
      if (b.sejt >= 0) this.lep(slot, b.sejt);
      b.kar = b.sejt = -1; b.ketes = 0;
      return;
    }
    if (b.kar < 0) {
      const [, ero, masik] = ketto(x, z);
      if (ero < 1.25 * masik && b.ketes < TIMING.dont) { b.sejt = d; b.ketes += dt; return; }
    }
    b.sejt = -1; b.ketes = 0;
    if (d !== b.kar) { b.kar = d; b.ism = TIMING.elso; this.lep(slot, d); return; }
    b.ism -= dt;
    if (b.ism <= 0) { b.ism += TIMING.ismet; this.lep(slot, d); }
  }

  /** Hová áll a csempén: ha többen vannak, egymás mellé húzódnak. */
  private hely(slot: number): { x: number; z: number } {
    const b = this.bab[slot], x = lapX(b.c), z = lapZ(b.s), itt = this.bab.flatMap((o, i) => (o.hol === 'r' && o.c === b.c && o.s === b.s ? [i] : []));
    if (itt.length < 2) return { x, z };
    const w = (itt.indexOf(slot) / itt.length) * Math.PI * 2;
    return { x: x - Math.cos(w) * 0.28 * LAP, z: z + Math.sin(w) * 0.2 * LAP };
  }

  /** Megérkezett egy csempére, vagy a célba. */
  private leer(slot: number): void {
    const b = this.bab[slot], a = this.arena.actors[slot];
    if (b.c < 0) return;
    if (b.c >= OSZLOP) {
      // A célban mindenkinek külön hely jut: a legközelebbi szabad sáv.
      const foglalt = this.bab.filter((o) => o.hol === 'c').map((o) => o.s);
      const s = [0, 1, 2, 3, 4, 5].filter((k) => !foglalt.includes(k)).sort((p, q) => Math.abs(p - b.s) - Math.abs(q - b.s))[0] ?? b.s;
      Object.assign(b, { hol: 'c', t: 0, s, hely: this.beert++, from: { x: a.x, y: 0, z: a.z } });
      if (!b.hely) this.omlik = Math.min(this.omlik, this.t + TIMING.elsoUtan);
      this.szol(slot, b.hely ? 'pont' : 'ding');
      return;
    }
    const i = hanyas(b.c, b.s);
    // A visszafelé induló akkor is lezuhan, ha a következő omlásig még van idő.
    if (b.c < this.omlott || this.hiany[i] > 0) { this.zuhan(slot); return; }
    if (!this.jo[i]) {
      b.fogva = true;
      if (this.remeg[i] <= 0) { this.remeg[i] = TIMING.remeg; this.szol(slot, 'tikk'); }
      // Aki látja, megjegyzi, hogy az a csempe rossz.
      this.emlek.forEach((e, s) => { if (e && this.arena.rng.chance(s === slot ? 0.92 : 0.5)) e.hisz[i] = -1; });
      return;
    }
    this.lepes[i]++;
    if (this.szin[i] < 0) { this.szin[i] = slot; b.szinez++; this.szol(slot, 'pont'); }
    else if (this.lepes[i] === BIR) this.szol(slot, 'csipp');
    else if (this.lepes[i] > BIR && this.remeg[i] <= 0) { this.remeg[i] = TIMING.recseg; this.szol(slot, 'tikk'); }
    if (this.pirula.includes(i)) {
      this.pirula = this.pirula.filter((p) => p !== i);
      b.falt++;
      const e = this.emlek[slot];
      if (e) e.pirula = -1;
      const points = PIRULA * SZORZO[this.round];
      this.arena.score(slot, points);
      this.arena.emit({ type: 'score', slot, points, cue: 'ding' });
    }
  }

  /** A menet vége: a színezett csempék és a beérkezés pontjai egyszerre. A pirula pontja már a felvételkor megvolt. */
  private lezar(): void {
    this.omlott = this.omlas;
    award(this.arena, this.bab.map((b) => (b.hol === '-' ? 0 : SZORZO[this.round] * (b.szinez + (b.hely >= 0 ? CELPONT[b.hely] ?? 0 : 0)))));
    this.valt('vege');
  }

  state(): CsempeState {
    const megy = this.phase === 'megy', mod = this.modok[this.round], mutat = (c: number, s: number) => (this.phase === 'mutat' ? latszik(mod, this.t / this.mutat, c, s) : this.mento), le = this.omlott, int = megy ? Math.floor((this.t + TIMING.int - this.omlik) / TIMING.sor) : -1;
    let tiles = '';
    for (let i = 0; i < N; i++) {
      const c = Math.floor(i / SAV), szin = this.szin[i];
      tiles += c < le || this.hiany[i] > 0 ? 'x' : this.remeg[i] > 0 || c < int ? '!' : szin >= 0 ? (this.lepes[i] >= BIR ? 'abcdef' : '012345')[szin] : mutat(c, i % SAV) ? (this.jo[i] ? '#' : '_') : '.';
    }
    return {
      kind: 'csempe', mod, phase: this.phase, t: Math.round(this.t * 100) / 100, round: this.round, tiles, pirula: this.pirula,
      rajt: Math.round(100 * smooth(megy ? (this.t - this.omlik) / 0.5 : this.phase === 'vege' && le >= 0 ? (TIMING.vege - 0.35 - this.t) / 0.6 : 0)) / 100,
      hol: this.bab.map((b) => b.hol).join(''),
    };
  }
}
