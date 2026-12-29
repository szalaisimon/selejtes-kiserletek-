import { aimAssist } from '../../../game/aim.ts';
import { collideActors } from '../../../game/contact.ts';
import type { Level } from '../../../game/level.ts';
import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01, smooth } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { KezBot } from './bot.ts';
import {
  BARD, bardHely, bardZ, BOMBA_R, FEL_X, FEL_Z, HUPPAN_R, IDO, inEllipszis, JELZES, kozepe, MAROK_R, nezoHely, NEZO, RENGES_V, ROBBAN, SODOR, SOPOR_X, SOPOR_Y, soporV, szelek, TALBAN, talX, TAPS_Z, TELIK, TENYER, TU_R, ZSINOR,
  type Baj, type Bomba, type Cukor, type Keze, type KezMod, type KezState, type Parna, type Tu,
} from './state.ts';

export type Csapda = 'bard' | 'tu' | 'bomba';
export type Tamadas = 'csap' | 'csel' | 'marok' | 'sopor' | 'taps';
/** A kéz szokásai szakaszonként: ebből a pakliból húz, csel sosem jön kétszer egymás után. */
const PAKLI: readonly (readonly Tamadas[])[] = [
  ['csap', 'csel', 'csap', 'marok'], ['csap', 'marok', 'csel', 'csap', 'marok'],
  // A tapsot és a söprést a bemelegítés nem mutatja be, ezért nem is jön magától.
  ['csap', 'marok', 'csap', 'csel'], ['csap', 'marok', 'csap', 'csel'],
];
/** Bemelegítés: előbb a cukorka, aztán a kéz, végül egyenként a három csapda. */
const LECKEK: readonly Lecke[] = [
  { id: 'cukorka', cim: 'CUKORKA', mit: 'Vedd fel, és tartsd: telik a csíkod! DOBÁS: másé lesz.', mp: 8 },
  { id: 'kez', cim: 'LECSAP A KÉZ', mit: 'A cukorkásra csap. Dobd másra, mielőtt leér!', mp: 6.2 },
  { id: 'marok', cim: 'FELKAP A KÉZ', mit: 'Akit felkap, az kormányoz: ess rá valakire!', mp: 6.5 },
  { id: 'bard', cim: 'BÁRDOK', mit: 'Elölről jönnek. Húzódj hátra, a Páciens feje felé!', mp: 7.1 },
  { id: 'tu', cim: 'INJEKCIÓ', mit: 'Azt keresi, aki kerüli a cukorkát. Lépj ki a körből!', mp: 5.4 },
  { id: 'bomba', cim: 'BOMBA', mit: 'Fuss ki a körből, vagy DOBD el, ha mellette állsz!', mp: 5.2 },
];
/** A rajt utáni óra. A próba csak a nyugodt első szakaszig megy. */
const ELES = { elso: 1.5, szakasz: [0, 15, 29, 42] };
const PROBA = { elso: 1.5, szakasz: [0, 99, 99, 99], vege: 15 };
/** Szakaszonként legfeljebb ennyi veszély lehet egyszerre a takarón. */
const EGYSZERRE = [1, 2, 2, 2];
/** Ezek a mozdulatok számítanak veszélynek. */
const TAMAD: ReadonlySet<KezMod> = new Set(['emel', 'csel', 'csap', 'nyul', 'fog', 'tart', 'hajit', 'soprok', 'sopor', 'tapsk', 'taps']);
/** A hajrában ennyi mp után a Páciens magától is csuklani kezd: rengés fut végig az ágyon, egyre sűrűbben. */
const CSUKLIK = { elso: 3, lassu: 3.4, gyors: 1.5, alatt: 26 };
/** Ennyit les ütés előtt, [legalább, legfeljebb]. */
const TURELEM = [[2, 3.4], [1.7, 3], [1.3, 2.5], [0.7, 1.5]];
/** Ennyi ideig heverhet a cukorka: utána a kéz fölveszi, és ahhoz vágja, akinél a legrégebben volt. */
const HEVER = 2.4;
const VEDETT = 1.7, LAPOS = 0.8;
/** Aki most kapta, ennyi ideig nem dobhatja tovább. Aki eldobta vagy elejtette, ennyi ideig nem veszi fel újra. */
const KEZBEN = 0.42, ELENGED = 0.7;
const DOBAS = { v: 15.5, fel: 4.2, g: 19, parna: 16, tolt: 3.6 };
const BOSSZU = { alap: 6, tobb: 1.5 };

/** Aki éppen nem a saját lábán áll. `marok`: a kézben, `repul`: hajítják, `bard`: rákenődött, `lufi`: felfújta az injekció, `tal`: az ágytálban ül. */
interface Fogva { mi: 'marok' | 'repul' | 'bard' | 'lufi' | 'tal'; t: number; n: number; x: number; y: number; z: number; tx: number; tz: number; /** Ha ráesik valakire, az bánja. */ eles: boolean }
interface Szemely {
  ved: number; baj: Baj; ota: number; csik: number; fogva: Fogva | null; esett: number | null; bot: KezBot;
  /** Mióta nem volt nála cukorka. */ gyava: number; /** Mióta áll. */ all: number; /** Ennyi mp múlva dobhat cukorkát, illetve párnát. */ kezben: number; parna: number; /** Mikor vált meg utoljára a cukorkától. */ dobta: number; bosszu: number; /** Amit kiesőként kért, de még nem fért ki a többi veszély mellé. */ kert: Csapda | null;
}
interface Kez_ extends Keze { var: number; cukor: number; pakli: Tamadas[]; volt: Tamadas | ''; hx: number; hz: number }
interface Cuki extends Cukor { vx: number; vy: number; vz: number; hever: number; /** Aki eldobta vagy elejtette, és meddig nem érhet hozzá. */ volt: number; tilt: number; ut: number }

/** Átlagos bot. */
const BOTOK: Ugyesseg = { react: 0.42, slip: 0.16, daze: 0.2 };

/** A Páciens keze: akinél a cukorka, annak telik a csíkja, de őt figyeli a kéz. Dobd másra, mielőtt lecsap. */
export class Kez implements Rules<DontoState> {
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
  private ol: -1 | 0 | 1 = 0;
  private level: Level = { blocks: [], killY: -30 };
  private kezek: Kez_[] = [];
  private cukor: Cuki[] = [];
  private bomba: (Bomba & { vx: number; vy: number; vz: number; volt: number })[] = [];
  private tu: (Tu & { cel: number })[] = [];
  private parna: (Parna & { vx: number; vy: number; vz: number; t: number })[] = [];
  private bard: number | null = null;
  private csuklas = CSUKLIK.elso;
  private readonly hajraTol: number;
  private renges: { x: number; z: number; r: number; by: number } | null = null;
  private id = 0;
  private kovetkezo: number;
  private sorban: Csapda[];
  private talalt = new Set<number>();
  private kep: KezState | null = null;
  /** Csapdánként hány életet vitt el: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};
  /** Hány csík telt meg, hány cukorka talált célba, hányszor maradt el az ütés: csak a méréshez. */
  readonly szamlal: Record<string, number> = {};

  /** `artos`: a botok egymásnak dobnak és ugranak. Enélkül csak a pálya bánt. */
  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, artos = true) {
    const { actors, rng, playing } = arena;
    this.sorban = rng.shuffle<Csapda>(['tu', 'bomba']);
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    // Sok élettel hamarabb jönnek a szakaszok, hogy a döntő ne nyúljon el.
    const bent = this.lives.filter((n) => n > 0), atlag = bent.reduce((a, b) => a + b, 0) / Math.max(1, bent.length), elobb = 1 - 0.25 * clamp01((atlag - 3) / 5);
    this.terv = arena.practice ? PROBA : { ...ELES, szakasz: ELES.szakasz.map((t) => t * elobb) };
    this.hajraTol = this.terv.szakasz[3];
    this.kovetkezo = this.terv.elso + 2.4;
    this.szemely = actors.map((_, i) => ({ ved: 0, baj: '', ota: 9, csik: 0, fogva: null, esett: this.lives[i] < 0 ? null : Infinity, bot: new KezBot(arena, i, ugyes, artos), gyava: rng.next(), all: 0, kezben: 0, parna: 0.5, dobta: 9, bosszu: 2.5, kert: null }));
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.helyek = actors.map((_, i) => sor.indexOf(i));
    this.kezek = [this.ujKez(-1)];
    this.epit();
  }
  private ujKez(o: number): Kez_ { return { m: 'alszik', k: 0, x: o * 4.6, y: 0.2, z: -5.6, tx: 0, tz: 0, a: -1, var: 1.6, cukor: 0, pakli: [], volt: '', hx: o * 4.6, hz: -5.6 }; }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  get tension(): number { return this.win.length ? 0.08 : Math.min(1, 0.3 + this.t / 95 + (this.kezek.some((h) => h.m === 'emel' || h.m === 'nyul' || h.m === 'tart') ? 0.12 : 0)); }
  /** Körben a takaró szélén, a cukorka körül. */
  spawn(i: number): { x: number; z: number; angle: number } {
    const n = Math.max(0, this.helyek[i]), db = Math.max(1, this.helyek.filter((h) => h >= 0).length), w = (n + 0.5) / db * Math.PI * 2, x = Math.sin(w) * 5.2, z = Math.cos(w) * 2.9;
    return { x, z, angle: Math.atan2(-x, -z) };
  }
  parked(i: number): boolean { return this.lives[i] === 0; }
  carrying(i: number): boolean { return this.nala(i) !== undefined; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'grab', label: 'DOBÁS' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return {
      stick: false, vote: this.szemely[i].bosszu > 0 ? 'A NŐVÉR ÚJAT HOZ...' : 'MIT KAPJANAK?',
      buttons: [{ action: 'left', label: 'INJEKCIÓT' }, { action: 'right', label: 'BOMBÁT' }],
    };
  }

  /** Hány veszély fenyeget éppen. A két kéz tapsa egynek számít. */
  private veszely(): number {
    return this.kezek.filter((h, n) => TAMAD.has(h.m) && !(n && (h.m === 'tapsk' || h.m === 'taps'))).length + this.bomba.length + this.tu.filter((q) => q.k > 0).length + (this.bard === null ? 0 : 1) + (this.renges ? 1 : 0);
  }
  /** A kiesők csapdája is csak akkor jön, ha van neki hely. */
  private kuld(): void { for (const p of this.szemely) if (p.kert && this.veszely() < 2) { this.dob(p.kert); p.kert = null; } }
  private nala(i: number): Cuki | undefined { return this.cukor.find((c) => c.h === i); }
  /** Aki még játszik, és a saját lábán áll. */
  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 && !this.szemely[i].fogva ? [i] : [])); }
  private maradt(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }
  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }
  private jegyez(mi: string): void { this.szamlal[mi] = (this.szamlal[mi] ?? 0) + 1; }

  press(i: number, action: Action): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      p.kert = action === 'left' ? 'tu' : 'bomba';
      this.kuld();
      return;
    }
    if (p.fogva || a.stun > 0) return;
    if (action === 'jump') a.jump();
    if (action === 'grab') this.hajit(i);
  }

  /** DOBÁS: a cukorkát, ha nála van; különben a lábánál heverő bombát; különben egy párnát, ami kiüti másnál a cukorkát. */
  private hajit(i: number): void {
    const { arena } = this, { actors } = arena, a = actors[i], p = this.szemely[i], c = this.nala(i);
    if (!this.bemutato.fut && this.t < this.terv.elso - 0.9) return;
    const tobbi = this.elok().filter((j) => j !== i), v = c ? DOBAS.v : DOBAS.parna;
    /** Oda céloz, ahol a másik lesz, mire odaér. Botnak nem segít. */
    const irany = (kik: number[], kup: number) => (arena.isBot(i) ? a.heading : aimAssist(a, a.heading, kik.map((j) => { const b = actors[j], t = Math.hypot(b.x - a.x, b.z - a.z) / v; return { x: b.x + b.vx * t * 0.8, z: b.z + b.vz * t * 0.8 }; }), 11, kup));
    if (c) {
      if (p.kezben > 0) return;
      const w = irany(tobbi.filter((j) => !this.nala(j)), 0.7);
      a.angle = w;
      Object.assign(c, { h: -1, x: a.x + Math.sin(w) * 0.5, y: a.y + 1.5, z: a.z + Math.cos(w) * 0.5, vx: Math.sin(w) * DOBAS.v, vy: DOBAS.fel, vz: Math.cos(w) * DOBAS.v, volt: i, tilt: ELENGED, hever: 0, ut: 0 });
      p.dobta = 0; p.gyava = 0; p.parna = Math.max(p.parna, 0.9);
      arena.emit({ type: 'throw', slot: i, cue: 'suhan' });
      return;
    }
    const b = this.bomba.filter((b) => b.y < 1.2 && b.k < ZSINOR && Math.hypot(b.x - a.x, b.z - a.z) < 2).sort((q, r) => Math.hypot(q.x - a.x, q.z - a.z) - Math.hypot(r.x - a.x, r.z - a.z))[0];
    if (b) {
      const w = irany(tobbi, 0.7);
      a.angle = w;
      Object.assign(b, { vx: Math.sin(w) * 10.5, vz: Math.cos(w) * 10.5, vy: 7.5, y: Math.max(b.y, 0.4), volt: i, k: Math.max(b.k, 0.8) });
      arena.emit({ type: 'throw', slot: i, cue: 'suhan' });
      return;
    }
    if (p.parna > 0) return;
    const gazdak = tobbi.filter((j) => this.nala(j)), elore = irany(gazdak, 0.95), w = elore !== a.heading ? elore : irany(tobbi, 0.5);
    a.angle = w; p.parna = DOBAS.tolt;
    this.parna.push({ id: ++this.id, x: a.x + Math.sin(w) * 0.5, y: a.y + 1.1, z: a.z + Math.cos(w) * 0.5, by: i, vx: Math.sin(w) * DOBAS.parna, vy: 3, vz: Math.cos(w) * DOBAS.parna, t: 0 });
    arena.emit({ type: 'throw', slot: i, cue: 'suhan' });
  }

  bot(i: number, dt: number): void {
    const { arena } = this, p = this.szemely[i];
    if (p.fogva?.mi !== 'marok') arena.steer(i, 0, 0);
    if ((this.bemutato.fut ? this.bemutato.lecke?.id === 'cukorka' && this.bemutato.ota < 1.2 : this.t < 0.4) || this.win.length || this.end < Infinity || this.lives[i] < 0) return;
    if (this.parked(i)) { if (p.bosszu <= 0 && arena.rng.chance(dt * 0.9)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    if (p.fogva && p.fogva.mi !== 'marok') return;
    p.bot.step({ s: this.allapot(), elok: this.elok(), kezben: p.kezben, parna: p.parna, gyogyul: this.szakasz < 4, fogva: !!p.fogva, lives: this.lives }, dt, (action) => this.press(i, action));
  }

  /** A bemelegítés egy lépése: minden lecke tiszta takaróval indul, és csak a saját csapdáját kapja. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), { lecke, ota } = this.bemutato, id = lecke?.id;
    if (uj || !lecke || vege) {
      this.bomba = []; this.tu = []; this.parna = []; this.bard = null; this.lecke = 0;
      // A cukorka csak ott van játékban, ahol róla szól a lecke, hogy a többinél a csapdára figyeljenek.
      this.cukor = id === 'cukorka' ? [] : id === 'kez' || id === 'marok' ? this.cukor.slice(0, 1) : [];
      for (const p of this.szemely) p.csik = 0;
      if (uj) this.szol('ding');
      if (id === 'kez') { const h = this.kezek[0]; this.valt(h, 'vissza'); h.tx = h.tz = 0; }
      if (id === 'bard') { const h = this.kezek[0]; if (h.m !== 'les') this.valt(h, 'vissza'); for (const p of this.szemely) p.fogva = null; }
    }
    if (vege) for (const p of this.szemely) { p.gyava = this.arena.rng.next(); p.all = 0; p.parna = 0.5; p.fogva = null; }
    for (const h of this.kezek) h.var = 1.2;
    const jon = (n: number, mp: number) => this.lecke === n && ota > mp && !!++this.lecke;
    if (id === 'kez' && (jon(0, 0.8) || (this.kezek[0].m === 'les' && jon(1, 3.4)))) this.tamad(this.kezek[0], 'csap');
    if (id === 'marok' && this.kezek[0].m === 'les' && jon(0, 0.6)) this.tamad(this.kezek[0], 'marok');
    if (id === 'bard' && jon(0, 0.1)) this.dob('bard');
    if (id === 'tu' && (jon(0, 0.5) || jon(1, 2.9))) this.dob('tu');
    if (id === 'bomba' && jon(0, 0.5)) this.dob('bomba');
  }
  /** Hányszor jött már a mostani lecke csapdája. */
  private lecke = 0;

  step(dt: number): void {
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    this.kep = null;
    if (this.end < Infinity) { this.lecseng(dt); return; }
    this.jelenlet();
    if (!this.maradt().length) { this.end = this.t; return; }
    this.szakaszol();
    if (!this.bemutato.fut) { if (this.t >= this.kovetkezo) this.kiad(); this.kuld(); }
    this.mozog(dt);
    this.cukorka(dt);
    for (const h of this.kezek) this.kezet(h, dt);
    this.parnaz(dt);
    this.robban(dt);
    this.szur(dt);
    this.leng(dt);
    this.reng(dt);
    this.levon();
    if (this.arena.practice && this.t >= (this.terv.vege ?? Infinity)) this.end = this.t;
  }

  /** Aki közben elment, kiesik a számításból; aki most jött, a kiesők közé ül. */
  private jelenlet(): void {
    this.lives.forEach((n, i) => {
      if (!this.arena.playing(i)) { if (n >= 0) { this.kiejt(i); this.szemely[i].fogva = null; } this.lives[i] = -1; this.szemely[i].esett = null; } else if (n < 0) { this.lives[i] = 0; this.szemely[i].esett = 0; }
    });
  }

  // ------------------------------------------------------------------- az ágy

  /** 0-1: a hajrá közepétől nő. */
  /** A hajrában nincs gyógyulás, és csuklik a Páciens. Az ágy közepe csak akkor csúszik le, amikor már legfeljebb négyen vannak: hatan nem férnének el rajta. */
  private get hajra(): boolean { return this.t >= this.hajraTol; }
  private get duh(): number { return this.szakasz === 4 ? clamp01((this.t - this.terv.szakasz[3] - 10) / 18) : 0; }
  private get szel(): [number, number] { return szelek(this.szakasz, this.ol); }
  private epit(): void {
    const [a, b] = this.szel, x = (a + b) / 2, w = b - a, fal = (fx: number, fz: number, fw: number, fd: number) => ({ shape: 'box' as const, x: fx, z: fz, w: fw, d: fd, top: 40, height: 60 });
    const blocks = [{ shape: 'box' as const, x, z: 0, w, d: FEL_Z * 2, top: 0, height: 1 }, fal(x, FEL_Z + 0.5, w + 2, 1), fal(x, -FEL_Z - 0.5, w + 2, 1)];
    if (this.szakasz < 3 || this.ol > 0) blocks.push(fal(-FEL_X - 0.5, 0, 1, 12));
    if (this.szakasz < 3 || this.ol < 0) blocks.push(fal(FEL_X + 0.5, 0, 1, 12));
    this.level = { blocks, killY: -30 };
  }
  private szakaszol(): void {
    const { szakasz } = this.terv, { rng, actors } = this.arena, k = this.szakasz;
    if (k === 2 && !this.ol && this.t >= szakasz[2] - 2.9) {
      // Az a szárny csúszik le, amelyiken kevesebben állnak.
      const db = this.elok().reduce((s, i) => s + Math.sign(Math.round(actors[i].x / 1.5)), 0);
      this.ol = db ? (db > 0 ? -1 : 1) : rng.chance(0.5) ? 1 : -1;
      this.szol('ajto');
    }
    if (k === 3 && this.maradt().length > 4) szakasz[3] = Math.max(szakasz[3], this.t + 3.2);
    if (k === 4 || this.t < szakasz[k]) return;
    this.szakasz = (k + 1) as 2 | 3 | 4;
    this.szol('dobb');
    for (const h of this.kezek) h.pakli = [];
    if (this.szakasz === 2) {
      // Megrántja a takarót: mindenki hoppan egyet, a cukorka elszabadul.
      for (const i of this.elok()) if (actors[i].grounded) actors[i].push(0, 6.5, 0);
      this.kovetkezo = this.t + 0.8;
    }
    if (this.szakasz === 3) {
      const uj = this.ujKez(1);
      uj.var = 1.4; uj.cukor = 1;
      this.kezek.push(uj);
      this.sorban = [];
    }
    if (this.szakasz >= 3) {
      this.bomba = this.bomba.filter((b) => this.agyon(b.x)); this.tu = this.tu.filter((b) => this.agyon(b.x));
      this.kovetkezo = this.t + 2.6;
    }
    this.epit();
  }
  private agyon(x: number, tart = 0): boolean { const [a, b] = this.szel; return x > a - tart && x < b + tart; }
  private bele(x: number, z: number, be = 1): { x: number; z: number } { const [a, b] = this.szel; return { x: Math.max(a + be, Math.min(b - be, x)), z: Math.max(-FEL_Z + be, Math.min(FEL_Z - be, z)) }; }

  // --------------------------------------------------------------- a játékosok

  private mozog(dt: number): void {
    const { actors, emit } = this.arena;
    this.lives.forEach((n, i) => {
      const p = this.szemely[i], a = actors[i];
      p.ved = Math.max(0, p.ved - dt); p.ota += dt; p.bosszu = Math.max(0, p.bosszu - dt); p.kezben = Math.max(0, p.kezben - dt); p.parna = Math.max(0, p.parna - dt); p.dobta += dt;
      if (n < 0) return;
      if (n === 0 && !p.fogva) { const h = nezoHely(i, this.szakasz >= 3 ? this.ol : 0); a.place(h.x, NEZO.y, h.z, -Math.sign(h.x) * 0.7); return; }
      if (n > 0 && !this.nala(i)) p.gyava += dt;
      if (p.fogva) { this.viszi(i, p.fogva, dt); return; }
      p.all = a.speed > 2.5 ? 0 : p.all + dt;
      const c = this.nala(i);
      Object.assign(a.mods, { speed: c ? 0.8 : 0.9, jump: c ? 0.92 : 1, mass: 1, grip: 1, dash: 0 });
      a.step(dt, this.level);
      for (const e of a.drainEvents()) if (e !== 'land') emit({ type: e, slot: i });
      if (a.y < -0.8) this.leesik(i);
    });
    for (const c of collideActors(actors, (i) => this.lives[i] > 0 && !this.szemely[i].fogva)) {
      if (c.type !== 'stomp') continue;
      // Fejre ugrás: nem fáj, de kiesik a kezéből a cukorka.
      actors[c.on].stun = Math.min(actors[c.on].stun, 0.3);
      emit({ type: 'hit', slot: c.on, by: c.by });
      if (this.nala(c.on)) { this.jegyez('fejesek'); this.kiejt(c.on, actors[c.by]); }
      this.ujBaj(c.on, 'parna');
    }
  }

  private viszi(i: number, f: Fogva, dt: number): void {
    const a = this.arena.actors[i], n = this.lives[i];
    f.t += dt; a.vx = a.vz = a.vy = 0; a.grounded = false;
    if (f.mi === 'marok') {
      const h = this.kezek[f.n];
      if (!h || (h.m !== 'tart' && h.m !== 'hajit' && h.m !== 'fog')) { this.szemely[i].fogva = null; return; }
      a.x = h.x; a.z = h.z + 0.35; a.y = Math.max(0, h.y - 2.1);
      return;
    }
    if (f.mi === 'repul') {
      const u = clamp01(f.t / IDO.repul), x = f.x + (f.tx - f.x) * u, z = f.z + (f.tz - f.z) * u;
      a.vx = (f.tx - f.x) / IDO.repul; a.vz = (f.tz - f.z) / IDO.repul;
      a.x = x; a.z = z; a.y = f.y * (1 - u) + 9 * u * (1 - u);
      if (u >= 1) this.huppan(i, f);
      return;
    }
    if (f.mi === 'bard') {
      // Rákenődött a bárd lapjára: viszi magával, aztán lepottyan.
      if (this.bard === null || f.t > 1.15) { const v = this.bele(a.x, a.z, 0.8); a.x = v.x; a.z = v.z; a.vx = 0; this.szemely[i].fogva = null; a.push((this.szel[0] + this.szel[1]) / 2 > a.x ? 2 : -2, 3, -3.5); return; }
      const b = bardHely(f.n, this.bard, kozepe(this.szakasz, this.ol), this.szakasz < 3 ? 1 : 0.72);
      a.x = b.x + f.tx; a.y = b.y + 0.35 + Math.abs(f.tx) * 0.5; a.z = bardZ(this.bard) + 0.25;
      return;
    }
    if (f.mi === 'lufi') {
      // Felfúvódik és fölszáll, majd sípolva körbeszáguld, és lepottyan.
      const u = f.t / 1.7;
      if (u >= 1) { this.szemely[i].fogva = null; a.stun = 0.15; return; }
      const v = this.bele(f.x + (u < 0.45 ? 0 : 2.6 * Math.sin((u - 0.45) * 19) * (u - 0.45) * 2 + (f.tx - f.x) * (u - 0.45) / 0.55), f.z + (u < 0.45 ? 0 : 1.6 * Math.sin((u - 0.45) * 15)));
      a.x = v.x; a.z = v.z; a.y = u < 0.45 ? 2.6 * smooth(u / 0.45) : 2.6 + 0.7 * Math.sin((u - 0.45) * 22);
      return;
    }
    // Az ágytálban ül, onnan pöcköli vissza a Páciens.
    a.x = f.x; a.z = f.z; a.y = f.y;
    if (f.t < TALBAN) return;
    if (n <= 0) { this.szemely[i].fogva = null; return; }
    const hova = this.nyugodt(i);
    this.szemely[i].fogva = { ...f, mi: 'repul', t: 0, tx: hova.x, tz: hova.z, eles: false };
    this.szemely[i].ved = VEDETT + IDO.repul;
  }

  private leesik(i: number): void {
    const a = this.arena.actors[i], p = this.szemely[i];
    this.kiejt(i);
    if (p.ved <= 0) this.talal(i, 'tal', 'leeses'); else this.ujBaj(i, 'tal');
    this.arena.emit({ type: 'fell', slot: i, cue: 'loccs' });
    p.fogva = { mi: 'tal', t: 0, n: 0, x: talX(this.szakasz, this.ol), y: -3.3, z: Math.max(-1.2, Math.min(1.2, a.z)), tx: 0, tz: 0, eles: false };
  }

  /** Ahol a legkevesebb a baj: távol a kezektől, a csapdáktól és a többiektől. */
  private nyugodt(i: number): { x: number; z: number } {
    const { rng, actors } = this.arena, [a, b] = this.szel;
    let jo = { x: (a + b) / 2, z: 0 }, legjobb = Infinity;
    for (let n = 0; n < 14; n++) {
      const x = rng.range(a + 1.2, b - 1.2), z = rng.range(-FEL_Z + 1.2, FEL_Z - 1.2);
      const ar = this.kezek.filter((h) => Math.hypot(h.tx - x, h.tz - z) < 3.5).length * 3 + this.bomba.filter((q) => Math.hypot(q.x - x, q.z - z) < ROBBAN + 1).length * 5 + this.tu.filter((q) => Math.hypot(q.x - x, q.z - z) < 2).length * 3
        + this.elok().filter((j) => j !== i && Math.hypot(actors[j].x - x, actors[j].z - z) < 1.8).length + (this.bard !== null && z > -0.5 ? 2 : 0);
      if (ar < legjobb) { legjobb = ar; jo = { x, z }; }
    }
    return jo;
  }

  private ujBaj(i: number, baj: Baj): void { this.szemely[i].baj = baj; this.szemely[i].ota = 0; }
  /** Egy életet visz, a csík lenullázódik, és a cukorka kipattan. Utána rövid ideig semmi sem árthat neki. */
  private talal(i: number, baj: Baj, kulcs: string): boolean {
    const p = this.szemely[i];
    if (p.ved > 0 || this.talalt.has(i) || this.lives[i] <= 0) return false;
    this.talalt.add(i);
    if (!this.bemutato.fut) this.elvitt[kulcs] = (this.elvitt[kulcs] ?? 0) + 1;
    p.ved = VEDETT - 0.6 * this.duh; p.csik = 0;
    this.kiejt(i);
    this.ujBaj(i, baj);
    if (baj !== 'tal') this.arena.emit({ type: 'hit', slot: i, cue: baj === 'lufi' ? 'puki' : 'puff' });
    return true;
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
        p.esett = this.t;
        // Előbb eljátssza a baját, csak utána kerül a nézők közé.
        p.fogva ??= { mi: 'tal', t: TALBAN - 1.2, n: 0, x: arena.actors[i].x, y: 0, z: arena.actors[i].z, tx: 0, tz: 0, eles: false };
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

  /** Eldőlt: a csapdák eltűnnek, a kéz a győztesnek mutatja, hogy jól van. */
  private lecseng(dt: number): void {
    this.bomba = []; this.tu = []; this.parna = []; this.cukor = []; this.bard = null; this.renges = null;
    const gy = this.win[0], { actors } = this.arena;
    this.szemely.forEach((p, i) => {
      p.ota += dt; p.ved = 0; p.csik = 0;
      if (this.lives[i] < 0) return;
      const a = actors[i];
      if (this.lives[i] === 0) { if (p.fogva && p.fogva.t < TALBAN && (p.fogva.mi === 'tal')) { p.fogva.t += dt; return; } p.fogva = null; const h = nezoHely(i, this.szakasz >= 3 ? this.ol : 0); a.place(h.x, NEZO.y, h.z, -Math.sign(h.x) * 0.7); return; }
      a.move(0, 0);
      if (p.fogva) { if (p.fogva.mi === 'repul') { p.fogva.eles = false; this.viszi(i, p.fogva, dt); return; } p.fogva = null; }
      if (a.y < -0.8 || !this.agyon(a.x)) a.place(kozepe(this.szakasz, this.ol), 6, 0);
      a.step(dt, this.level); a.drainEvents();
    });
    this.kezek.forEach((h, n) => {
      if (h.m !== 'oke') { h.m = 'oke'; h.k = 0; }
      h.k += dt;
      const o = n ? 1 : -1, a = actors[gy], cel = a && !n ? { x: Math.max(-6.2, Math.min(6.2, a.x + 2.9 * (a.x > kozepe(this.szakasz, this.ol) ? -1 : 1))), y: 2.5, z: Math.min(1.2, a.z - 0.6) } : { x: o * 5.4, y: 3, z: -4.8 }, f = 1 - Math.exp(-5 * dt);
      h.x += (cel.x - h.x) * f; h.y += (cel.y - h.y) * f; h.z += (cel.z - h.z) * f;
    });
  }

  // ------------------------------------------------------------- a cukorka

  /** Kipattan a kezéből. `fele`: aki kiütötte, afelé pattan, különben előre. */
  private kiejt(i: number, fele?: { x: number; z: number }): void {
    const c = this.nala(i), a = this.arena.actors[i], { rng } = this.arena;
    if (!c) return;
    const w = fele ? Math.atan2(fele.x - a.x, fele.z - a.z) + rng.range(-0.6, 0.6) : rng.range(-1.7, 1.7), v = rng.range(3, 4.8);
    Object.assign(c, { h: -1, x: a.x, y: a.y + 1.5, z: a.z, vx: Math.sin(w) * v, vy: 8.5, vz: Math.cos(w) * v, volt: i, tilt: 0.9, hever: 0, ut: -1 });
    this.szemely[i].gyava = 0;
  }
  /** Ennyi cukorkának kell játékban lennie. */
  private get kell(): number {
    // A bemelegítésben több is van, hogy mindenki kipróbálhassa.
    if (this.bemutato.fut) return this.bemutato.lecke?.id === 'cukorka' ? Math.min(3, Math.ceil(this.maradt().length / 2)) : this.bemutato.lecke?.id === 'kez' ? 1 : 0;
    return this.t < this.terv.elso - 1 ? 0 : 1;
  }
  private cukorka(dt: number): void {
    const { actors, emit } = this.arena;
    if (this.cukor.length < this.kell) {
      this.cukor.push({ id: ++this.id, x: kozepe(this.szakasz, this.ol) + [0, -3.4, 3.4][this.cukor.length % 3], y: 11, z: 0.2, h: -1, vx: 0, vy: 0, vz: 0, hever: 0, volt: -1, tilt: 0, ut: -1 });
      this.szol('ding');
    } else if (this.cukor.length > this.kell) { const n = this.cukor.findIndex((c) => c.h === -1 && c.y < 0.5); if (n >= 0) this.cukor.splice(n, 1); }
    for (const c of this.cukor) {
      c.tilt = Math.max(0, c.tilt - dt);
      if (c.h >= 0) {
        const p = this.szemely[c.h], a = actors[c.h];
        c.x = a.x; c.y = a.y + 2; c.z = a.z;
        p.gyava = 0;
        p.csik += dt / TELIK;
        if (p.csik >= 1) this.megtelt(c.h);
        continue;
      }
      if (c.h === -2) continue;
      const elozo = c.y;
      c.vy -= DOBAS.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const [a, b] = this.szel;
      // A korlátról visszapattan, a leszakadt oldalon viszont kizuhan, és új jön helyette.
      if (Math.abs(c.z) > FEL_Z - 0.4) { c.z = Math.sign(c.z) * (FEL_Z - 0.4); c.vz *= -0.45; }
      if (this.szakasz < 3 || this.ol > 0) if (c.x < a + 0.4) { c.x = a + 0.4; c.vx *= -0.45; }
      if (this.szakasz < 3 || this.ol < 0) if (c.x > b - 0.4) { c.x = b - 0.4; c.vx *= -0.45; }
      if (c.y <= 0 && elozo > -0.4 && this.agyon(c.x)) {
        c.y = 0; c.vy = c.vy < -4 ? -c.vy * 0.38 : 0;
        const f = Math.exp(-4.5 * dt); c.vx *= f; c.vz *= f; c.ut = -1;
        c.hever += dt;
      }
      if (c.y < -6) { c.y = 11; c.vy = 0; c.vx = c.vz = 0; c.x = kozepe(this.szakasz, this.ol); c.z = 0; c.volt = -1; continue; }
      const ki = this.elok().filter((i) => !this.nala(i) && !(c.volt === i && c.tilt > 0) && actors[i].stun <= 0.15 && Math.hypot(actors[i].x - c.x, actors[i].z - c.z) < actors[i].radius + (c.ut >= 0 ? 0.72 : 0.6) && c.y > actors[i].y - 0.7 && c.y < actors[i].y + 2.5)
        .sort((i, j) => Math.hypot(actors[i].x - c.x, actors[i].z - c.z) - Math.hypot(actors[j].x - c.x, actors[j].z - c.z))[0];
      if (ki === undefined) continue;
      const dobott = c.ut >= 0;
      c.h = ki; c.hever = 0;
      this.szemely[ki].kezben = dobott ? KEZBEN : 0.12;
      if (dobott) this.jegyez('hozzavagva');
      emit({ type: 'grab', slot: ki, by: dobott ? c.volt : undefined, cue: dobott ? 'pukk' : 'pont' });
    }
  }
  private megtelt(i: number): void {
    const p = this.szemely[i], a = this.arena.actors[i];
    p.csik = 0;
    this.ujBaj(i, 'tele');
    this.jegyez('tele');
    this.arena.emit({ type: 'safe', slot: i, cue: 'ding' });
    if (this.szakasz < 4) { if (!this.arena.practice && !this.bemutato.fut) this.lives[i] = Math.min(MAXELET, this.lives[i] + 1); return; }
    // Hajrá: gyógyulás helyett rengést küld a többiekre. Előbb fölugrik, és csak a dobbanásától indul a gyűrű.
    this.renges = { x: a.x, z: a.z, r: -RENGES_V * 0.7, by: i };
  }

  // ------------------------------------------------------------------ a kéz

  private valt(h: Kez_, m: KezMod): void { h.m = m; h.k = 0; }
  /** Amit figyel: a saját cukorkája, vagy ha nincs neki, az, aki a legrégebben nem nyúlt cukorkához. */
  private figyel(h: Kez_): { x: number; z: number; y: number } {
    const { actors } = this.arena, c = this.cukor[Math.min(h.cukor, this.cukor.length - 1)];
    if (c && (h.cukor === 0 || this.cukor.length > 1)) return c;
    const i = this.leggyavabb();
    return i >= 0 ? actors[i] : c ?? { x: kozepe(this.szakasz, this.ol), z: 0, y: 0 };
  }
  private leggyavabb(kiveve = -1): number { return this.elok().filter((i) => i !== kiveve && !this.nala(i)).sort((i, j) => this.szemely[j].gyava + this.szemely[j].all - this.szemely[i].gyava - this.szemely[i].all)[0] ?? -1; }
  private megy(h: Kez_, x: number, y: number, z: number, gyors: number, dt: number): void { const f = 1 - Math.exp(-gyors * dt); h.x += (x - h.x) * f; h.y += (y - h.y) * f; h.z += (z - h.z) * f; }

  tamad(h: Kez_, mi?: Tamadas): void {
    const { rng } = this.arena;
    if (!mi) {
      if (!h.pakli.length) h.pakli = rng.shuffle([...PAKLI[this.szakasz - 1]]);
      // Csel után mindig igazi jön, és az első mozdulata sem csel.
      let n = h.pakli.length - 1;
      if (h.pakli[n] === 'csel' && (h.volt === 'csel' || !h.volt)) n = Math.max(0, h.pakli.findIndex((q) => q !== 'csel'));
      mi = h.pakli[n];
      const masik = this.kezek.find((q) => q !== h);
      if ((mi === 'taps' && (!masik || masik.m !== 'les')) || ((mi === 'taps' || mi === 'sopor') && (this.bard !== null || this.kezek.some((q) => q !== h && q.m !== 'les')))) { h.var = 0.25; if (rng.chance(0.25)) h.pakli.unshift(h.pakli.splice(n, 1)[0]); return; }
      h.pakli.splice(n, 1);
    }
    h.volt = mi;
    h.hx = h.x; h.hz = h.z;
    this.jegyez(mi);
    if (mi === 'csap' || mi === 'csel') { this.valt(h, mi === 'csap' ? 'emel' : 'csel'); this.szol('csipp'); }
    if (mi === 'marok') { this.valt(h, 'nyul'); this.szol('ajto'); }
    if (mi === 'sopor') {
      // A korlát felől indul: aki nem ugrik, azt a szakadék felé viszi.
      const ir = this.ol || (rng.chance(0.5) ? 1 : -1), [a, b] = this.szel;
      this.valt(h, 'soprok'); h.a = ir; h.tx = ir > 0 ? a + 0.6 : b - 0.6; h.tz = 1.7;
      this.szol('suhan');
    }
    if (mi === 'taps') {
      for (const q of this.kezek) { q.hx = q.x; q.hz = q.z; this.valt(q, 'tapsk'); }
      this.szol('csipp');
    }
  }

  private kezet(h: Kez_, dt: number): void {
    const { rng, actors } = this.arena, n = this.kezek.indexOf(h), o = n ? 1 : -1, volt = h.k;
    // Hosszú hajrában egyre dühösebb: gyorsabban emel, de a lecsapás és a megállás ideje nem változik.
    h.k += dt * (h.m === 'emel' || h.m === 'vissza' || h.m === 'nyul' ? 1 + 0.6 * this.duh : 1);
    const c = this.figyel(h), atlep = (m: number) => volt < m && h.k >= m;
    const kovet = (g: number) => { const f = 1 - Math.exp(-g * dt), v = this.bele(c.x, c.z, 0.7); h.tx += (v.x - h.tx) * f; h.tz += (v.z - h.tz) * f; };
    switch (h.m) {
      case 'alszik':
        if (this.cukor.length && h.k > h.var) { this.valt(h, 'vissza'); h.tx = c.x; h.tz = c.z; this.szol('ajto'); }
        return;
      case 'les': {
        // A Páciens feje mellett lebeg, hogy az arca is látszódjon, a mutatóujja a cukorkára szegeződik.
        kovet(9);
        this.megy(h, o * 3.5 + h.tx * 0.34, 3.7 + 0.15 * Math.sin(this.t * 2.3 + n), -4.7 + 0.18 * h.tz, 6, dt);
        const sajat = this.cukor[h.cukor];
        if (sajat && !this.bemutato.fut && sajat.h === -1 && sajat.y < 0.2 && sajat.hever > HEVER && this.elok().length > 1) { this.valt(h, 'csip'); h.tx = sajat.x; h.tz = sajat.z; h.hx = h.x; h.hz = h.z; return; }
        if ((h.var -= dt) > 0) return;
        // A földön heverő cukorkára nem csap: arra a felcsippentés jár.
        if (!this.elok().length || (sajat && sajat.h < 0 && this.cukor.length > h.cukor)) { h.var = 0.15; return; }
        // A bárdok közé nem nyúl be.
        if (this.bard !== null && h.tz + TENYER.z > bardZ(this.bard + 1) - 0.4) { h.var = 0.15; return; }
        // Egyszerre csak az egyik kéz üthet, és csak ha nincs már elég veszély. Hajrában mindkettő csaphat, más csapda viszont akkor már nem jön.
        if (this.kezek.some((q) => q !== h && TAMAD.has(q.m) && !(this.szakasz === 4 && (q.m === 'emel' || q.m === 'csap' || q.m === 'csel'))) || this.veszely() >= EGYSZERRE[this.szakasz - 1]) { h.var = 0.2; return; }
        this.tamad(h);
        return;
      }
      case 'emel':
        kovet(13);
        this.megy(h, h.tx, 6.4, h.tz - 0.3, 9, dt);
        if (h.k >= IDO.emel) { const v = this.bele(c.x, c.z, 0.6); h.tx = v.x; h.tz = v.z; h.hx = h.y; this.valt(h, 'csap'); }
        return;
      case 'csel':
        // Pont úgy kezdi, mint az ütést. Aztán félúton megáll, és megrázza az ujját.
        if (h.k < IDO.emel * 0.9) { kovet(13); this.megy(h, h.tx, 6.4, h.tz - 0.3, 9, dt); } else this.megy(h, h.tx, h.k < IDO.emel * 1.06 ? 2.6 : 4.4, h.tz - 0.6, h.k < IDO.emel * 1.06 ? 16 : 7, dt);
        if (atlep(IDO.emel * 0.9)) this.szol('suhan');
        if (h.k >= IDO.csel) { this.valt(h, 'les'); h.var = rng.range(0.35, 1.1); }
        return;
      case 'csap': {
        const u = clamp01(h.k / IDO.zar);
        h.x += (h.tx - h.x) * (1 - Math.exp(-22 * dt)); h.z += (h.tz - h.z) * (1 - Math.exp(-22 * dt));
        h.y = h.hx * (1 - u ** 3.2) + 0.45 * u ** 3.2;
        if (u >= 1) { h.x = h.tx; h.z = h.tz; this.valt(h, 'lent'); this.lecsap(h); }
        return;
      }
      case 'lent':
        // Amíg ott fekszik, tömör: aki nem alatta van, azt a szélére tolja.
        for (const i of this.elok()) {
          const a = actors[i], dx = a.x - h.x, dz = a.z - h.z, d = Math.hypot(dx / (TENYER.x + 0.35), dz / (TENYER.z + 0.35));
          if (d >= 1 || a.y > 1 || (this.szemely[i].baj === 'lapos' && this.szemely[i].ota < IDO.lent + 0.2)) continue;
          const v = this.bele(h.x + dx / Math.max(0.05, d), h.z + dz / Math.max(0.05, d), 0.6); a.x = v.x; a.z = v.z;
        }
        if (h.k >= IDO.lent) this.valt(h, 'vissza');
        return;
      case 'vissza':
        this.megy(h, o * 2.4 + h.tx * 0.5, 3.9, -4.4, 6.5, dt);
        if (h.k >= IDO.vissza) { this.valt(h, 'les'); h.a = -1; const [a, b] = TURELEM[this.szakasz - 1]; h.var = rng.range(a, b) * (this.kezek.length > 1 && n ? 1.2 : 1) * (this.szakasz === 4 ? 1 - 0.7 * clamp01((this.t - this.terv.szakasz[3]) / 22) : [1.7, 1.7, 1.7, 1.25, 1][this.maradt().length] ?? 0.7); }
        return;
      case 'nyul':
        kovet(13);
        this.megy(h, h.tx, 6.2, h.tz - 0.2, 8, dt);
        if (h.k >= IDO.nyul) { const v = this.bele(c.x, c.z, 0.5); h.tx = v.x; h.tz = v.z; h.hx = h.y; h.a = -1; this.valt(h, 'fog'); }
        return;
      case 'fog': {
        const u = clamp01(h.k / IDO.fog);
        h.x += (h.tx - h.x) * (1 - Math.exp(-22 * dt)); h.z += (h.tz - h.z) * (1 - Math.exp(-22 * dt));
        h.y = h.hx * (1 - u ** 2.4) + 2.1 * u ** 2.4;
        if (u < 1) return;
        h.x = h.tx; h.z = h.tz;
        const kor = this.elok().filter((i) => actors[i].y < 1.7 && this.szemely[i].ved <= 0 && Math.hypot(actors[i].x - h.x, actors[i].z - h.z) < MAROK_R)
          .sort((i, j) => (this.nala(j) ? 1 : 0) - (this.nala(i) ? 1 : 0) || Math.hypot(actors[i].x - h.x, actors[i].z - h.z) - Math.hypot(actors[j].x - h.x, actors[j].z - h.z));
        this.szol('puff');
        if (!kor.length) { this.hajszal(h, MAROK_R + 0.9); this.valt(h, 'ures'); return; }
        const i = h.a = kor[0], p = this.szemely[i];
        this.jegyez('felkapva');
        this.kiejt(i);
        p.fogva = { mi: 'marok', t: 0, n, x: 0, y: 0, z: 0, tx: 0, tz: 0, eles: true };
        this.ujBaj(i, 'marok');
        this.arena.emit({ type: 'grab', slot: i, cue: 'hopp' });
        const cel = this.tomeg(i);
        h.tx = cel.x; h.tz = cel.z;
        this.valt(h, 'tart');
        return;
      }
      case 'ures': this.megy(h, h.tx, 2.3, h.tz, 5, dt); if (h.k >= IDO.ures) this.valt(h, 'vissza'); return;
      case 'tart': {
        // Magasra emeli, és közben az áldozat a botjával kormányozza a célkeresztet: a többiek közé dobathatja magát.
        const a = actors[h.a];
        if (!a || this.lives[h.a] <= 0) { this.valt(h, 'vissza'); return; }
        if (h.k > 0.35) { const v = this.bele(h.tx + a.wishX * 10 * dt, h.tz + a.wishZ * 10 * dt, 0.6); h.tx = v.x; h.tz = v.z; }
        const kx = kozepe(this.szakasz, this.ol);
        this.megy(h, kx + (h.tx - kx) * 0.25, 4.9 + 0.2 * Math.sin(h.k * 15), -1.9, 6, dt);
        if (h.k >= IDO.tart) { this.valt(h, 'hajit'); this.szol('suhan'); }
        return;
      }
      case 'hajit': {
        // Hátralendít, aztán előre: az ív csúcsán engedi el.
        const u = h.k / IDO.hajit;
        this.megy(h, h.x, u < 0.55 ? 5.8 : 4.4, u < 0.55 ? -4.2 : -0.6, 16, dt);
        if (h.a >= 0 && u >= 0.8) {
          const f = this.szemely[h.a]?.fogva, a = actors[h.a];
          if (f?.mi === 'marok') Object.assign(f, { mi: 'repul', t: 0, x: a.x, y: a.y, z: a.z, tx: h.tx, tz: h.tz });
          h.a = -1;
        }
        if (u >= 1.5) this.valt(h, 'vissza');
        return;
      }
      case 'csip': {
        const cu = this.cukor[h.cukor];
        const u = clamp01(h.k / IDO.csip);
        if (!cu || (cu.h !== -1 && cu.h !== -2) || (cu.h === -1 && Math.hypot(cu.x - h.tx, cu.z - h.tz) > 1)) { this.valt(h, 'vissza'); return; }
        this.megy(h, h.tx, u < 0.4 ? 4.4 : 1.7, h.tz - 0.9, u < 0.4 ? 10 : 16, dt);
        if (u >= 1) { cu.h = -2; h.a = this.leggyavabb(); this.valt(h, 'pocok'); }
        return;
      }
      case 'pocok': {
        const cu = this.cukor[h.cukor], i = h.a, a = actors[i];
        if (!cu || cu.h !== -2) { if (h.k >= IDO.pocok + 0.3) this.valt(h, 'vissza'); return; }
        this.megy(h, kozepe(this.szakasz, this.ol) * 0.6, 4.6, -3.9, 9, dt);
        cu.x = h.x; cu.y = h.y - 0.4; cu.z = h.z + 1.9;
        if (a) { h.tx = a.x; h.tz = a.z; }
        if (h.k < IDO.pocok) return;
        // Pontosan rádobja: aki kivár, az kapja.
        const t = 0.62, cel = a && this.lives[i] > 0 ? { x: a.x + a.vx * t * 0.7, z: a.z + a.vz * t * 0.7 } : { x: kozepe(this.szakasz, this.ol), z: 0 };
        Object.assign(cu, { h: -1, vx: (cel.x - cu.x) / t, vz: (cel.z - cu.z) / t, vy: (1 - cu.y) / t + DOBAS.g * t / 2, volt: -1, tilt: 0, hever: 0, ut: 0 });
        this.szol('pukk');
        h.a = -1;
        return;
      }
      case 'soprok':
        // Az élére állítva dobol az ujjaival, aztán nekilendül.
        this.megy(h, h.tx - h.a * (h.k > IDO.soprok - 0.35 ? 0.9 : 0), h.k < 0.5 ? 2.6 : 0.55, h.tz, 9, dt);
        for (const m of [0.85, 1.05, 1.25]) if (atlep(m)) this.szol('tikk');
        if (h.k >= IDO.soprok) { this.valt(h, 'sopor'); this.szol('suhan'); }
        return;
      case 'sopor': {
        const [a, b] = this.szel;
        h.x += h.a * soporV(h.k) * dt; h.y = 0.55;
        for (const i of this.elok()) {
          const q = actors[i];
          if (Math.abs(q.x - h.x) > (q.z > h.tz - 2.7 ? SOPOR_X : SOPOR_X * 0.6) + q.radius * 0.4 || q.y > SOPOR_Y || q.y < -0.5) continue;
          if (this.talal(i, 'sodor', 'sopres')) q.knock(h.a * 11, 8.5, 0, 0.55, 0.4, 0.05);
        }
        for (const q of this.bomba) if (q.y < 1 && Math.abs(q.x - h.x) < SOPOR_X + BOMBA_R) { q.vx = h.a * 15; q.vy = 5; }
        for (const q of this.cukor) if (q.h === -1 && q.y < 1 && Math.abs(q.x - h.x) < SOPOR_X + 0.4) { q.vx = h.a * 13; q.vy = 6; }
        if (h.a > 0 ? h.x > b - 0.4 : h.x < a + 0.4) { h.tx = h.x; h.tz = 0; this.valt(h, 'vissza'); }
        return;
      }
      case 'tapsk': {
        // A sáv az első kézhez tartozó cukorkát követi, a végén megáll.
        const elso = this.kezek[0];
        if (!n) { if (h.k < IDO.tapsk - 0.7) kovet(10); } else { h.tx = elso.tx; h.tz = elso.tz; }
        const [a, b] = this.szel, nyit = smooth(h.k / 0.6), ki = 3.6 + 0.9 * smooth((h.k - 0.8) / 0.4);
        this.megy(h, n ? Math.min(b + 1.6, elso.tx + ki) * nyit + h.x * (1 - nyit) : Math.max(a - 1.6, elso.tx - ki) * nyit + h.x * (1 - nyit), 1.6, elso.tz - 0.2, 10, dt);
        if (h.k >= IDO.tapsk) { this.valt(h, 'taps'); h.hx = h.x; }
        return;
      }
      case 'taps': {
        const u = clamp01(h.k / IDO.taps);
        if (volt < IDO.taps) h.x = h.hx + (h.tx + o * 0.62 - h.hx) * u * u;
        if (volt < IDO.taps && h.k >= IDO.taps && !n) {
          this.szol('pukk');
          const jobb = this.kezek[1]?.hx ?? h.tx + 4;
          for (const i of this.elok()) {
            const q = actors[i];
            if (Math.abs(q.z - h.tz) > TAPS_Z || q.x < h.hx - 0.5 || q.x > jobb + 0.5 || q.y > 2.6) continue;
            if (!this.talal(i, 'taps', 'taps')) continue;
            q.x = h.tx; q.vx = q.vz = 0; q.stun = Math.max(q.stun, LAPOS + 0.4); q.guard = q.stun;
          }
        }
        if (h.k >= IDO.taps + 0.5) { this.valt(h, 'vissza'); h.tx = h.x; }
        return;
      }
      case 'faj': this.megy(h, o * 2.6 + 0.35 * Math.sin(h.k * 19), 5.2 + 0.4 * Math.sin(h.k * 26), -4.6, 9, dt); if (h.k >= IDO.faj) { this.valt(h, 'les'); h.var = rng.range(0.8, 1.6); } return;
      case 'oke': return;
    }
  }

  private lecsap(h: Kez_): void {
    const { actors, emit } = this.arena;
    this.szol('dobb');
    const b = this.bomba.filter((q) => q.y < 1.5 && inEllipszis(q.x - h.x, q.z - h.z, 0.3));
    for (const i of this.elok()) {
      const a = actors[i], dx = a.x - h.x, dz = a.z - h.z;
      if (a.y < 2 && inEllipszis(dx, dz, 0.15)) {
        if (!this.talal(i, 'lapos', 'tenyer')) continue;
        a.vx = a.vz = 0; a.vy = Math.min(0, a.vy); a.stun = Math.max(a.stun, IDO.lent + LAPOS); a.guard = a.stun;
      } else if (a.grounded && Math.hypot(dx, dz) < 5.5) a.push(0, 4.2, 0); // Az ágy rugózik egyet.
    }
    this.hajszal(h);
    // Aki az utolsó pillanatban vágta máshoz, annak külön jelzés jár.
    for (const i of this.elok()) if (this.szemely[i].dobta < IDO.zar + 0.75 && this.talalt.size && !this.talalt.has(i)) { this.jegyez('utolso'); this.ujBaj(i, 'huh'); emit({ type: 'safe', slot: i, cue: 'ding' }); }
    // A tenyere alatt robban: megégeti magát, és egy ideig nem bánt senkit.
    if (b.length) { for (const q of b) q.k = Math.min(q.k, 0.02); this.valt(h, 'faj'); this.jegyez('megegett'); }
  }
  private hajszal(h: Kez_, r = 0): void {
    for (const i of this.elok()) {
      const a = this.arena.actors[i], dx = a.x - h.x, dz = a.z - h.z;
      if (this.talalt.has(i) || !(r ? Math.hypot(dx, dz) < r : inEllipszis(dx, dz, 0.85)) || this.szemely[i].ved > 0) continue;
      this.ujBaj(i, 'huh');
      this.arena.emit({ type: 'safe', slot: i });
    }
  }
  /** A legnagyobb kupac közepe, ahová az áldozatot eleve célozza. */
  private tomeg(kit: number): { x: number; z: number } {
    const { actors } = this.arena, el = this.elok().filter((i) => i !== kit);
    if (!el.length) return { x: kozepe(this.szakasz, this.ol), z: 0 };
    return el.map((i) => ({ x: actors[i].x, z: actors[i].z, n: el.filter((j) => Math.hypot(actors[i].x - actors[j].x, actors[i].z - actors[j].z) < 3).length })).sort((a, b) => b.n - a.n)[0];
  }
  /** A bedobott földet ér: akire ráesik, az bánja, és az puhára esik. Ha senkire, magát üti meg. */
  private huppan(i: number, f: Fogva): void {
    const { actors, emit } = this.arena, a = actors[i], p = this.szemely[i];
    p.fogva = null; a.x = f.tx; a.z = f.tz; a.y = 0; a.vx = a.vz = 0; a.vy = 0; a.grounded = true;
    if (!f.eles) return;
    this.szol('dobb');
    let volt = false;
    for (const j of this.elok()) {
      const b = actors[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (j === i || d > HUPPAN_R || b.y > 1.6) continue;
      if (!this.talal(j, 'huppan', 'huppan')) continue;
      volt = true;
      b.vx = b.vz = 0; b.stun = Math.max(b.stun, LAPOS + 0.2); b.guard = b.stun;
    }
    if (volt) { p.ved = Math.max(p.ved, 0.9); a.push(0, 7, 0); emit({ type: 'safe', slot: i, cue: 'ding' }); return; }
    if (this.talal(i, 'marok', 'marok')) { a.stun = LAPOS; a.guard = LAPOS; }
  }

  // ---------------------------------------------------------------- a csapdák

  private kiad(): void {
    const { rng } = this.arena, k = this.szakasz, hajra = clamp01((this.t - this.terv.szakasz[3]) / 22);
    // Amíg sokan vannak, a hajrában csak a kéz és a csuklás támad: így hatan is követni tudják.
    if (this.veszely() >= EGYSZERRE[k - 1] || (this.hajra && k === 3)) { this.kovetkezo = this.t + 0.3; return; }
    if (!this.sorban.length) this.sorban = rng.shuffle<Csapda>(k === 1 ? ['tu', 'bomba'] : k === 4 ? ['tu', 'bomba', 'bomba', 'bomba'] : ['tu', 'bomba', 'bard']);
    this.dob(this.sorban.pop()!);
    this.kovetkezo = this.t + [5.5, 4.6, 3.8, 2.8 - 1.6 * hajra][k - 1] * (k > 1 && this.maradt().length > 4 ? 0.75 : 1);
  }
  dob(c: Csapda): void {
    const { rng, actors } = this.arena, elok = this.elok(), id = ++this.id;
    if (!elok.length) return;
    if (c === 'tu') {
      // Az injekció azt keresi, aki a legrégebben nem mert cukorkához nyúlni.
      const volt = new Set(this.tu.map((q) => q.cel)), cel = [...elok].filter((i) => !volt.has(i)).sort((i, j) => this.bemutato.fut ? actors[j].z - actors[i].z : this.szemely[j].gyava + this.szemely[j].all * 1.5 - this.szemely[i].gyava - this.szemely[i].all * 1.5)[0] ?? elok[0];
      this.tu.push({ id, cel, x: actors[cel].x, z: actors[cel].z, k: JELZES.tu });
      this.szol('csipp');
    }
    if (c === 'bomba') {
      const a = actors[rng.pick(elok)], h = this.bele(a.x + rng.range(-1.8, 1.8), a.z + rng.range(-1.6, 1.6), 1);
      this.bomba.push({ id, ...h, y: 13, k: JELZES.bomba + ZSINOR, vx: 0, vy: 0, vz: 0, volt: -1 });
    }
    if (c === 'bard' && this.bard === null) { this.bard = -JELZES.bard; this.szol('ajto'); }
  }

  private parnaz(dt: number): void {
    const { actors, emit } = this.arena;
    this.parna = this.parna.filter((q) => {
      q.t += dt; q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      for (const i of this.elok()) {
        const a = actors[i];
        if (i === q.by || Math.hypot(a.x - q.x, a.z - q.z) > a.radius + 0.55 || q.y < a.y - 0.3 || q.y > a.y + 2.4) continue;
        a.push(q.vx * 0.22, 0, q.vz * 0.22, 0.12);
        this.ujBaj(i, 'parna');
        emit({ type: 'hit', slot: i, by: q.by, cue: 'puff' });
        if (this.nala(i)) { this.jegyez('parnaval'); this.kiejt(i, { x: actors[q.by].x, z: actors[q.by].z }); }
        return false;
      }
      return q.y > 0 && q.t < 0.8;
    });
  }

  private robban(dt: number): void {
    const { actors } = this.arena, marad: typeof this.bomba = [];
    for (const b of this.bomba) {
      const elott = b.k;
      b.k -= dt;
      if (b.k > ZSINOR) b.y = 13 * (1 - ((JELZES.bomba + ZSINOR - b.k) / JELZES.bomba) ** 2);
      else {
        b.vy -= 30 * dt; b.y += b.vy * dt;
        if (b.y <= 0 && b.y > -0.7 && this.agyon(b.x)) { b.y = 0; b.vy = b.vy < -5 ? -b.vy * 0.3 : 0; const f = Math.exp(-3.2 * dt); b.vx *= f; b.vz *= f; }
        b.x += b.vx * dt; b.z += b.vz * dt;
        if (Math.abs(b.z) > FEL_Z - BOMBA_R) { b.z = Math.sign(b.z) * (FEL_Z - BOMBA_R); b.vz *= -0.5; }
        const [a, c] = this.szel;
        if ((this.szakasz < 3 || this.ol > 0) && b.x < a + BOMBA_R) { b.x = a + BOMBA_R; b.vx *= -0.5; }
        if ((this.szakasz < 3 || this.ol < 0) && b.x > c - BOMBA_R) { b.x = c - BOMBA_R; b.vx *= -0.5; }
        // Akit dobás közben eltalál, annál megáll.
        for (const i of this.elok()) if (i !== b.volt && Math.hypot(b.vx, b.vz) > 5 && Math.hypot(actors[i].x - b.x, actors[i].z - b.z) < actors[i].radius + BOMBA_R && Math.abs(actors[i].y - b.y) < 2) { b.vx *= 0.1; b.vz *= 0.1; this.arena.emit({ type: 'hit', slot: i, by: b.volt >= 0 ? b.volt : undefined, cue: 'puff' }); }
        const utem = b.k > 1.1 ? 0.45 : 0.2;
        if (Math.floor(elott / utem) !== Math.floor(b.k / utem)) this.szol('tikk');
      }
      if (b.y < -5) continue;
      if (b.k > 0) { marad.push(b); continue; }
      this.szol('pukk');
      for (const i of this.elok()) {
        const a = actors[i], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1;
        if (d > SODOR || Math.abs(a.y - b.y) > 3) continue;
        if (this.szemely[i].ved > 0) continue;
        const kozel = d < ROBBAN;
        if (kozel) this.talal(i, 'korom', 'bomba');
        a.knock(dx / d * (kozel ? 7 : 5), kozel ? 10 : 5, dz / d * (kozel ? 6 : 5), kozel ? 0.45 : 0.15, 0.4, kozel ? 0.09 : 0);
      }
      for (const c of this.cukor) if (c.h === -1 && Math.hypot(c.x - b.x, c.z - b.z) < SODOR) { c.vy = 10; c.vx += (c.x - b.x) * 2; c.vz += (c.z - b.z) * 2; }
    }
    this.bomba = marad;
  }

  private szur(dt: number): void {
    const { actors } = this.arena;
    for (const q of this.tu) {
      const elott = q.k, a = actors[q.cel];
      q.k -= dt;
      if (q.k > JELZES.tuZar && this.lives[q.cel] > 0 && !this.szemely[q.cel].fogva) { const v = this.bele(a.x, a.z, 0.5), f = 1 - Math.exp(-9 * dt); q.x += (v.x - q.x) * f; q.z += (v.z - q.z) * f; }
      if (elott > JELZES.tuZar && q.k <= JELZES.tuZar) this.szol('tikk');
      if (elott <= 0 || q.k > 0) continue;
      this.szol('puff');
      if (!this.agyon(q.x)) continue;
      for (const i of this.elok()) {
        const b = actors[i];
        if (Math.hypot(b.x - q.x, b.z - q.z) > TU_R || b.y > 2.4 || !this.talal(i, 'lufi', 'tu')) continue;
        const v = this.bele(b.x + this.arena.rng.range(-4, 4), b.z);
        this.szemely[i].fogva = { mi: 'lufi', t: 0, n: 0, x: b.x, y: 0, z: b.z, tx: v.x, tz: b.z, eles: false };
        this.szemely[i].ved = VEDETT + 1.2;
      }
    }
    this.tu = this.tu.filter((q) => q.k > -0.9);
  }

  private leng(dt: number): void {
    if (this.bard === null) return;
    const { actors } = this.arena, kozep = kozepe(this.szakasz, this.ol), arany = this.szakasz < 3 ? 1 : 0.72, elott = this.bard;
    this.bard += dt;
    if (this.bard > BARD.ido) { this.bard = null; return; }
    if (this.bard < 0) return;
    const z = bardZ(this.bard);
    for (const n of [0, 1]) {
      const b = bardHely(n, this.bard, kozep, arany), v = bardHely(n, elott, kozep, arany);
      if (v.szog * b.szog < 0 && !n) this.szol('suhan');
      if (b.y > 2.2) continue;
      for (const i of this.elok()) {
        const a = actors[i];
        if (Math.abs(a.z - z) > BARD.z + a.radius * 0.55 || Math.abs(a.x - b.x) > BARD.fel + a.radius * 0.5 || a.y + a.height * 0.9 < b.y || a.y > b.y + 1.6) continue;
        if (this.talal(i, 'bard', 'bard')) { const hany = this.szemely.filter((q) => q.fogva?.mi === 'bard').length; this.szemely[i].fogva = { mi: 'bard', t: 0, n, x: 0, y: 0, z: 0, tx: [0, 0.85, -0.85, 1.5][hany % 4], tz: 0, eles: false }; this.szemely[i].ved = VEDETT + 1; }
      }
    }
  }

  private reng(dt: number): void {
    const { actors, rng } = this.arena;
    if (this.hajra && this.szakasz >= 3 && !this.renges && (this.csuklas -= dt) <= 0) {
      const [a, b] = this.szel, u = clamp01((this.t - this.hajraTol - CSUKLIK.elso) / CSUKLIK.alatt);
      this.renges = { x: (a + b) / 2 + rng.range(-1, 1), z: -FEL_Z, r: -RENGES_V * (1.1 - 0.35 * u), by: -1 };
      this.csuklas = CSUKLIK.lassu + (CSUKLIK.gyors - CSUKLIK.lassu) * u;
      this.szol('puki');
    }
    const g = this.renges;
    if (!g) return;
    const elott = g.r;
    // Kivárja, amíg elfér a többi veszély mellett.
    if (g.r < 0 && g.r > -0.6 && this.veszely() > 2) return;
    g.r += RENGES_V * dt;
    if (elott < 0 && g.r >= 0) this.szol('dobb');
    if (g.r < 0) return;
    for (const i of this.elok()) {
      const a = actors[i], d = Math.hypot(a.x - g.x, a.z - g.z);
      if (i === g.by || Math.abs(d - g.r) > 0.35 || a.y > 0.3) continue;
      if (this.talal(i, 'renges', 'renges')) a.knock((a.x - g.x) / (d || 1) * 3, 11, (a.z - g.z) / (d || 1) * 3, 0.4, 0.3, 0.05);
    }
    // Az ágy végén elhal: utána jöhet a következő.
    const [a, b] = this.szel;
    if (g.r > Math.hypot(Math.max(g.x - a, b - g.x), FEL_Z - g.z) + 0.5) this.renges = null;
  }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): KezState { return this.kep ??= this.rogzit(); }
  private rogzit(): KezState {
    const kov = this.terv.szakasz[this.szakasz] ?? Infinity;
    return {
      szakasz: this.szakasz, valt: kov - this.t < 3 ? r(kov - this.t) : 0, ol: this.ol,
      kezek: this.kezek.map((h) => ({ m: h.m, k: r(Math.min(9, h.k)), x: r(h.x), y: r(h.y), z: r(h.z), tx: r(h.tx), tz: r(h.tz), a: h.a })),
      cukor: this.cukor.map((c) => ({ id: c.id, x: r(c.x), y: r(c.y), z: r(c.z), h: c.h })), csik: this.szemely.map((p) => r(p.csik)),
      bomba: this.bomba.map((b) => ({ id: b.id, x: r(b.x), y: r(b.y), z: r(b.z), k: r(b.k) })), tu: this.tu.map((q) => ({ id: q.id, x: r(q.x), z: r(q.z), k: r(q.k) })), parna: this.parna.map((q) => ({ id: q.id, x: r(q.x), y: r(q.y), z: r(q.z), by: q.by })),
      bard: this.bard === null ? null : r(this.bard), renges: this.renges && { x: r(this.renges.x), z: r(this.renges.z), r: r(this.renges.r), by: this.renges.by },
      baj: this.szemely.map((p) => p.baj), ota: this.szemely.map((p) => r(Math.min(9, p.ota))),
    };
  }
  state(): DontoState {
    return {
      kind: 'donto', phase: this.win.length ? 'vege' : this.t < this.terv.elso ? 'be' : 'megy', t: r(this.t), win: this.win, lives: this.lives, ved: this.szemely.map((p) => r(p.ved)),
      szalag: 0, pres: null, kar: { x: 0, v: 0, ir: 1, k: null }, trutyi: null, darabok: [], lap: ['pres', 'kar'], szavazat: [], voting: false,
      rush: this.hajra, bemutato: this.bemutato.allapot(), kez: this.allapot(),
    };
  }
}
const r = (n: number) => Math.round(n * 100) / 100;
