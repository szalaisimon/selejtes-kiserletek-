import type { Controls } from '../../../shared/modes.ts';
import type { Action, Effect } from '../../../shared/protocol.ts';
import { award, beaten, clamp01 } from '../../kozos.ts';
import type { Arena, Rules } from '../../rules.ts';
import { Bemutato, type Lecke } from '../bemutato.ts';
import type { Ugyesseg } from '../bot.ts';
import { MAXELET, type DontoState } from '../state.ts';
import { MosasBot, type Test } from './bot.ts';
import {
  CSUSZ, DEREK, DOBAS, FUT, KOR, koz, kul, LABDA, lejto, NEHEZ, PALYA, R, SZAPPAN, SZEL, tar, TASAK_H, tolt, UGRAS, VALT, ZOKNI,
  szog, type Baj, type Labda, type Mod, type MosasState, type Targy, type Zokni,
} from './state.ts';

const LECKEK: readonly Lecke[] = [
  { id: 'futas', cim: 'FUTÁS', mit: 'A dob visz! Fuss ellene, és próbáld ki az UGRÁST!', mp: 5.5 },
  { id: 'szappan', cim: 'SZAPPAN', mit: 'Dobj egyet, aztán ugord át, mert körbeér!', mp: 8.5 },
  { id: 'valt', cim: 'IRÁNYVÁLTÁS', mit: 'Kattog a gomb? Megáll, és visszafelé indul!', mp: 5.4 },
  { id: 'zokni', cim: 'ÓRIÁSZOKNI', mit: 'Széles! Fuss neki, és úgy ugord át!', mp: 5 },
  { id: 'labda', cim: 'MOSÓLABDA', mit: 'Ha gurul, ugord át! Ha pattan, fuss át alatta!', mp: 6.5 },
];
/** A rajt után, mp: a szakaszok, és hogy először mikor jön gépi szappan, zokni, tasak, irányváltás. A próba csak a nyugodt első szakaszig megy. */
const ELES = { szakasz: [0, 15, 32], szappan: 3, zokni: 13, tasak: 7, valt: 17.5, labda: 5 };
const PROBA = { szakasz: [0, 99, 99], szappan: 3, zokni: 99, tasak: 7, valt: 99, labda: 5, vege: 15 };
/** Szakaszonként a dob szögsebessége, és két gépi szappan, zokni, irányváltás közt eltelő idő. */
const FORGAS = [0.68, 0.82, 0.96], SZUNET = [5.5, 4.5, 3.6], ZOKNIK = [11, 10, 8], VALTAS = [99, 9.5, 7.5], TASAKOK = 12;
/** Szakaszonként ennyi ideig van bent a mosólabda, és ennyi idő múlva jön a következő. */
const LABDAK = { bent: [8, 9, 11], szunet: [7, 5.5, 3.5] };
/** Ennél gyorsabban csak a legvégén forog, akkor is lassan emelkedve: aki teljes erőből fut, az itt még épp hogy helyben marad. */
const CSUCSFORGAS = 1.34;
/** A bemelegítésben kicsit gyorsabban ér körbe a szappan, hogy a dobója is meglássa. */
const TANFORGAS = 0.76;
const VEDETT = 1.7;
/** Legfeljebb ilyen gyorsan tolják szét egymást. Aki nem fut, azt a szomszédja sem tartja meg. */
const TOL = 4.6;
/** Két ugrás közt ennyit van a talpán: aki folyton ugrál, az nem ugrik át mindent. */
const ROGYASZT = 0.13;
/** A dobója ennyi elfordulásig még nem csúszhat el a saját szappanán. */
const GAZDA = 0.9;
/** Ekkora esésből érkezve lapos, és ekkora gyorsulással zuhan. */
const ZUHAN = 30;
const BOSSZU = { alap: 7, tobb: 2 };
/** Ennyivel a szappan fölött ment el a talpa: hajszálon múlt. */
const HAJSZAL = 0.42;

interface Szemely extends Test {
  /** A földet érése óta eltelt idő, a megnyomott ugrás, és a megcsúszás ideje. */ talp: number; ugrik: number; ota: number;
  baj: Baj; fazis: 0 | 1 | 2 | 3; kie: number;
  /** Zuhanás közben a derék sebessége, csúszás közben a gyorsulása és iránya. */ vx: number; vy: number; gy: number; s: -1 | 1;
  /** Húzza-e a kart. */ fut: boolean;
  bosszu: number; nez: number; esett: number | null; bot: MosasBot;
  /** Melyik tárgy fölött jár éppen, és mekkora volt a legkisebb hézag. */ folott: number; hezag: number;
}
interface Bentlabda extends Labda { /** Merre és milyen gyorsan gurul, és mennyi ideje van még, és meddig lapul. */ v: number; mp: number; all: number; /** Ennyit vár még arra, aki az útjában áll. */ turel: number }
interface Bent extends Targy { /** Mennyit utazott már, radián. */ ut: number }
const BOTOK: Ugyesseg = { react: 0.4, slip: 0.055, daze: 0.13 };

/** Nagymosás: mindenki a forgó dob alján fut. A ledobott szappan a falra tapad, körbeér, és a gazdáját is elkapja. */
export class Mosas implements Rules<DontoState> {
  /** Amíg fut, a meccs órája áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private lecke = 0;
  private t = 0;
  private end = Infinity;
  private win: number[] = [];
  private readonly lives: number[];
  private readonly szemely: Szemely[];
  /** Mennyivel indultak több élettel a rendes háromnál, 0-1. */
  private readonly sok: number;
  private readonly terv: typeof ELES & { vege?: number };
  private readonly kov: { szappan: number; zokni: number; tasak: number; valt: number; labda: number };
  private szakasz: 1 | 2 | 3 = 1;
  private mod: Mod = 'megy';
  private k = 0;
  private fi = 0;
  private w: number;
  /** A fékezés kezdetén mért sebesség. */
  private w0 = 0;
  private ir: -1 | 1;
  private szappan: Bent[] = [];
  private zokni: (Bent & Zokni) | null = null;
  private tasak: Bent | null = null;
  private labda: Bentlabda | null = null;
  private id = 0;
  private talalt = new Set<number>();
  private kep: MosasState | null = null;
  /** Mi hány életet vitt el: csak a méréshez. */
  readonly elvitt: Record<string, number> = {};

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = BOTOK, private readonly bantas = true) {
    const { actors, rng, playing } = arena;
    // Sok élettel indulva hamarabb jönnek a szakaszok, különben a kelleténél hosszabb lenne a meccs.
    const bent = actors.map((_, i) => i).filter(playing), sok = clamp01((bent.reduce((a, i) => a + arena.lives(i), 0) / Math.max(1, bent.length) - 3) / 4);
    this.sok = sok;
    this.terv = arena.practice ? PROBA : { ...ELES, szakasz: [0, 15 - 7 * sok, 32 - 17 * sok], valt: 17.5 - 8 * sok };
    const { szappan, zokni, tasak, valt, labda } = this.terv;
    this.kov = { szappan, zokni, tasak, valt, labda };
    this.ir = rng.chance(0.5) ? 1 : -1;
    this.w = 0;
    this.lives = actors.map((_, i) => (playing(i) ? Math.min(MAXELET, Math.max(1, Math.round(arena.lives(i)) || 1)) : -1));
    // A dob alján sorakoznak, véletlen sorrendben.
    const sor = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.szemely = actors.map((_, i) => ({
      i, th: (Math.max(0, sor.indexOf(i)) - (sor.length - 1) / 2) * 1.6 / R, om: 0, h: 0, v: 0, x: 0, y: 0, vx: 0, vy: 0, gy: 0, s: 1, talp: 9, ugrik: 0, ved: 0, tolt: 1, baj: '', fazis: 0, kie: -1, ota: 9,
      fut: false, bosszu: 2.5, nez: 0, folott: 0, hezag: 0, esett: this.lives[i] < 0 ? null : Infinity, bot: new MosasBot(arena, i, ugyes, bantas),
    }));
    for (const p of this.szemely) this.falra(p);
  }

  get count(): number | null { return this.bemutato.count; }
  get done(): boolean { return this.t >= this.end + 3; }
  /** Ahogy megáll a dob, elhallgat a zene. */
  get tension(): number | null { return this.win.length ? 0.08 : this.mod === 'all' ? null : this.mod === 'jelez' ? 0.95 : Math.min(0.85, 0.3 + this.t / 110); }

  spawn(i: number): { x: number; z: number; angle: number } { return { x: this.szemely[i].x, z: 0, angle: 0 }; }
  parked(i: number): boolean { return this.lives[i] === 0; }
  controls(i: number): Controls | null {
    if (!this.parked(i)) return { stick: true, buttons: [{ action: 'jump', label: 'UGRÁS' }, { action: 'tap', label: 'SZAPPAN' }] };
    if (this.win.length) return { stick: false, buttons: [] };
    return { stick: false, vote: this.szemely[i].bosszu > 0 ? 'ÚJAT KERESEL A KOSÁRBAN...' : 'MIT DOBSZ KÖZÉJÜK?', buttons: [{ action: 'left', label: 'SZAPPANT' }, { action: 'right', label: 'ZOKNIT' }] };
  }

  press(i: number, action: Action): void {
    const p = this.szemely[i];
    if (this.lives[i] < 0 || this.end < Infinity) return;
    if (this.parked(i)) {
      if ((action !== 'left' && action !== 'right') || p.bosszu > 0 || p.fazis) return;
      if (action === 'right' ? !this.zokniz(i) : !this.szappanoz(i, Math.PI)) return;
      p.bosszu = BOSSZU.alap + BOSSZU.tobb * (this.lives.filter((n) => n === 0).length - 1);
      return;
    }
    if (p.fazis) return;
    if (action === 'jump') p.ugrik = 0.2;
    // Hátrafelé dobja: a dob előbb a mögötte futók alá viszi, aztán körbehozza.
    if (action === 'tap' && p.tolt >= 1 && this.bemutato.lecke?.id !== 'futas' && this.szappanoz(i, p.th + this.ir * 0.24)) { p.tolt = 0; this.arena.emit({ type: 'throw', slot: i, cue: 'csipp' }); }
  }

  bot(i: number, dt: number): void {
    const { arena, bemutato } = this;
    arena.steer(i, 0, 0);
    if ((bemutato.fut ? bemutato.lecke?.id === 'futas' && bemutato.ota < 1.2 : this.t < 0.1) || this.win.length || this.end < Infinity) return;
    if (this.parked(i)) { if (this.szemely[i].bosszu <= 0 && arena.rng.chance(dt * 0.9)) this.press(i, arena.rng.chance(0.5) ? 'left' : 'right'); return; }
    const p = this.szemely[i];
    if (this.lives[i] > 0 && p.fazis !== 1) p.bot.step(this.allapot(), p, this.elok().map((j) => this.szemely[j]), dt, (a) => this.press(i, a));
  }

  private elok(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }

  /** A bemelegítés egy lépése: futás, szappan, egyetlen irányváltás, egyetlen zokni, egyetlen mosólabda. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), { lecke, ota } = this.bemutato;
    if (uj || !lecke) { this.szappan = []; this.zokni = this.labda = null; }
    if (uj) { this.lecke = 0; this.szol('ding'); }
    // Az első szappanok ne egyszerre jöjjenek.
    if (vege) for (const i of this.elok()) { const p = this.szemely[i]; p.ved = VEDETT; p.tolt = Math.min(p.tolt, this.arena.rng.range(0, 0.6)); }
    if (this.lecke || ota < 0.5) return;
    if (lecke?.id === 'valt') { this.lecke = 1; this.modba('jelez'); }
    if (lecke?.id === 'zokni') { this.lecke = 1; this.zokniz(-1, 2.3); }
    if (lecke?.id === 'labda') { this.lecke = 1; this.labdaz(99); }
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
    this.utazik(dt);
    this.pattog(dt);
    this.mozog(dt);
    this.utkozik();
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

  /** Mióta tart a centrifuga, mp. Ezzel gyorsul a dob és nő a zokni: a végén már senki sem bírja. */
  private get hajra(): number { return Math.max(0, this.t - Math.max(this.lassit, this.terv.szakasz[2])); }
  /** Ha az utolsók egyszerre estek el, innen gyorsul újra a dob. */
  private lassit = 0;
  private szakaszol(): void {
    const { t, kov, elok } = { t: this.t, kov: this.kov, elok: this.elok().length };
    if (this.szakasz < 3 && t >= this.terv.szakasz[this.szakasz]) { this.szakasz++; this.szol('ajto'); if (this.szakasz === 3) this.tasak = null; }
    if (this.bemutato.fut || this.mod !== 'megy') return;
    const n = this.szakasz - 1;
    if (t >= kov.valt) { this.modba('jelez'); return; }
    if (t >= kov.zokni) kov.zokni = t + (this.zokniz(-1) ? ZOKNIK[n] * (elok < 3 ? 0.8 : 1) : 0.5); // Ha nincs neki hely, mindjárt újra próbálja.
    if (this.labda) kov.labda = t + LABDAK.szunet[n]; else if (t >= kov.labda) this.labdaz(LABDAK.bent[n]);
    // A gép csak akkor ad szappant, ha a játékosok nem dobtak eleget, és nem jár bent a mosólabda.
    if (t >= kov.szappan) { if (!this.labda && this.szappan.length < tar(elok, n + 1) - (elok < 3 ? 1 : 2)) this.szappanoz(-1, Math.PI); kov.szappan = t + SZUNET[n]; }
    if (t >= kov.tasak && this.szakasz < 3 && !this.tasak) { const th = this.szabad(Math.PI, 0.5); if (th !== null) { this.tasak = { id: ++this.id, th, k: 0, el: 1, by: -1, ut: 0 }; kov.tasak = t + TASAKOK; this.szol('csipp'); } }
  }

  private gep(dt: number): void {
    if (this.mod === 'megy' || this.mod === 'jelez') {
      const cel = this.ir * (this.bemutato.fut ? TANFORGAS : Math.min(CSUCSFORGAS + 0.012 * (1 + 1.2 * this.sok) * Math.max(0, Math.min(28, this.hajra - 20 + 5 * this.sok)), FORGAS[this.szakasz - 1] + 0.016 * (1 + 1.3 * this.sok) * this.hajra));
      this.w += (cel - this.w) * (1 - Math.exp(-3.4 * dt));
    }
    if (this.mod !== 'megy') {
      const elott = this.k;
      this.k -= dt;
      if (this.mod === 'jelez') for (const m of [1.35, 0.9, 0.45]) if (elott > m && this.k <= m) this.szol('tikk');
      if (this.mod === 'fek') this.w = this.w0 * clamp01(this.k / VALT.fek);
      if (this.k <= 0) this.modba(({ jelez: 'fek', fek: 'all', all: 'megy' } as const)[this.mod]);
    }
    this.fi = (this.fi + this.w * dt) % (Math.PI * 2);
  }

  private modba(mod: Mod): void {
    this.mod = mod;
    this.k = mod === 'megy' ? 0 : VALT[mod];
    if (mod === 'jelez') this.szol('tikk');
    if (mod === 'fek') this.w0 = this.w;
    if (mod === 'all') {
      // Nagyot zökken: aki futott, azt a lendülete előrerepíti, és innen minden visszafelé jön.
      this.w = 0; this.ir = this.ir > 0 ? -1 : 1;
      for (const i of this.elok()) { const p = this.szemely[i]; if (!p.fazis && !p.h) { p.h = 0.001; p.v = 6.6; p.om += this.ir * 1.1; } }
      this.szol('ajto');
    }
    if (mod === 'megy') { if (!this.bemutato.fut) this.kov.valt = this.t + VALTAS[this.szakasz - 1]; this.szol('suhan'); }
  }

  // --------------------------------------------------------------- ami a falon utazik

  /** Két tárgy közt legalább ekkora üres fal kell: ennyi alatt földet ér, és újra el tud rugaszkodni, aki helyben fut. */
  private get koz(): number { return (1.9 + 0.66 * Math.max(0.6, Math.abs(this.w)) * R) / R; }
  /** A `th` helyhez legközelebbi pont, ahol marad átugorható hézag a többihez. `null`: nincs ilyen a közelben. */
  private szabad(th: number, fel: number, kihagy: Targy | null = null): number | null {
    const mas: [number, number][] = this.szappan.filter((s) => s !== kihagy).map((s) => [s.th, SZAPPAN.fel]);
    if (this.zokni && this.zokni !== kihagy) mas.push([this.zokni.th, ZOKNI.fel * this.zokni.m]);
    for (let d = 0; d <= 1.3; d += 0.08) for (const o of [this.ir, -this.ir]) {
      const itt = th + o * d;
      if (mas.every(([m, f]) => Math.abs(kul(m, itt)) > this.koz + (f + fel) / R)) return kul(itt, 0);
    }
    return null;
  }
  /** Bedob egy szappant. Ha már tele a dob, a legrégebbi szétpukkan. */
  private szappanoz(by: number, th: number): boolean {
    const tele = this.szappan.length >= tar(this.elok().length, this.szakasz) ? this.szappan[0] : null, hely = this.szabad(th, SZAPPAN.fel, tele);
    if (hely === null) return false;
    if (tele) this.szappan.shift();
    this.szappan.push({ id: ++this.id, th: hely, k: DOBAS, el: 1, by, ut: 0 });
    if (by < 0 || !this.lives[by]) this.szol('csipp');
    return true;
  }
  private zokniz(by: number, honnan = Math.PI): boolean {
    if (this.zokni) return false;
    const m = [0.92, 1.15, 1.35][this.szakasz - 1] + 0.02 * Math.min(25, this.hajra), th = this.szabad(honnan === Math.PI ? Math.PI : -this.ir * honnan, ZOKNI.fel * m);
    if (th === null) return false;
    this.zokni = { id: ++this.id, th, k: DOBAS, el: 1, by, ut: 0, m };
    this.szol('dobb');
    return true;
  }

  /** Fönt megjelenik a mosólabda, egy pillanatig lebeg, aztán lepottyan. */
  private labdaz(mp: number): void {
    this.labda = { x: 0, y: R - 1.1, vx: 0, vy: 0, k: LABDA.lebeg, g: 0, el: 1, n: 0, v: this.arena.rng.chance(0.5) ? 1 : -1, mp: mp + LABDA.lebeg, all: 0, turel: 0 };
    this.szol('csipp');
  }
  /** Nem a dobbal megy: gurul a falán, a szélén visszafordul, aztán nagyot pattan át rajta. */
  private pattog(dt: number): void {
    const l = this.labda;
    if (!l) return;
    l.mp -= dt; l.el = clamp01(l.mp / LABDA.fogy);
    if (l.mp <= 0) { this.labda = null; this.szol('pukk'); return; }
    if (l.k > 0) { l.k = Math.max(0, l.k - dt); return; }
    const r = R - LABDA.r, v = LABDA.v[this.szakasz - 1] * (l.all > 0 ? 0 : 1);
    if (l.g > 0) {
      let th = szog(l.x, l.y);
      if (Math.abs(th) > LABDA.szel) l.v = -Math.sign(th);
      // Két veszély sosem ér oda egyszerre: a szappant szétpukkasztja, a zokniról visszapattan, a zökkenés alatt pedig áll.
      this.szappan = this.szappan.filter((s) => s.k > 0 || Math.abs(kul(s.th, th)) * R > LABDA.puk);
      if (this.zokni) { const d = kul(this.zokni.th, th); if (Math.abs(d) * R < LABDA.puk + ZOKNI.fel * this.zokni.m) l.v = d > 0 ? -1 : 1; }
      if (this.mod === 'fek' || this.mod === 'all') l.all = Math.max(l.all, LABDA.lapul);
      // Összelapulva nem bánt senkit, és kicsit megvárja, amíg elállnak előle.
      if (l.all > dt || l.all < -0.5 || l.turel <= 0 || !this.elok().some((i) => { const p = this.szemely[i], d = kul(p.th, th) * R; return !p.fazis && !p.ved && Math.abs(d) < LABDA.ut; })) l.all -= dt; else l.turel -= dt;
      th += l.v * v / r * dt;
      // Senkit sem lep meg: addig gurul, amíg van mellette valaki.
      if (l.g > dt || !this.elok().some((i) => { const p = this.szemely[i]; return !p.fazis && !p.ved && Math.abs(kul(p.th, th)) * R < LABDA.ures; })) l.g -= dt;
      l.x = Math.sin(th) * r; l.y = -Math.cos(th) * r; l.vx = Math.cos(th) * l.v * v; l.vy = Math.sin(th) * l.v * v;
      if (l.g > 0) return;
      // Nagyot pattan, mindig a dob közepe felé.
      if (th * l.v > 0.35) l.v = -l.v;
      l.g = 0; l.n++;
      l.vx = l.v * v * 0.8; l.vy = LABDA.ugrik;
      this.szol('hopp');
      return;
    }
    l.vy -= LABDA.g * dt; l.x += l.vx * dt; l.y += l.vy * dt;
    const d = Math.hypot(l.x, l.y);
    if (d < r || l.x * l.vx + l.y * l.vy <= 0) return;
    // Földet ért: innen gurul tovább, a következő pattanásig.
    l.x *= r / d; l.y *= r / d; l.n++;
    // Arra indul, amerre messzebb van a legközelebbi játékos.
    const itt = szog(l.x, l.y), hely = (o: number) => Math.min(...this.elok().map((i) => kul(this.szemely[i].th, itt) * o).filter((d) => d > 0), 1.2 - itt * o);
    if (Math.abs(hely(1) - hely(-1)) > 0.05) l.v = hely(1) > hely(-1) ? 1 : -1; else if (l.vx) l.v = Math.sign(l.vx);
    l.g = this.arena.rng.range(1.4, 2.2); l.all = LABDA.lapul; l.turel = 1.1;
    this.szol('puff');
  }

  private utazik(dt: number): void {
    const visz = (o: Bent | null, meddig: number): boolean => {
      if (!o) return false;
      o.th = kul(o.th + this.w * dt, 0); o.ut += Math.abs(this.w) * dt; o.k = Math.max(0, o.k - dt);
      o.el = clamp01((meddig - o.ut) / 0.9);
      return o.el > 0;
    };
    this.szappan = this.szappan.filter((s) => visz(s, KOR * Math.PI * 2));
    if (!visz(this.zokni, 5.6)) this.zokni = null;
    if (!visz(this.tasak, 5.6)) this.tasak = null;
  }

  // --------------------------------------------------------------- a játékosok

  private falra(p: Szemely): void { p.x = Math.sin(p.th) * (PALYA - p.h); p.y = -Math.cos(p.th) * (PALYA - p.h); }

  private mozog(dt: number): void {
    const { arena } = this, toltes = tolt(this.elok().length) * (1 - 0.3 * this.sok);
    for (const p of this.szemely) {
      if (this.lives[p.i] < 0 || (!this.lives[p.i] && !p.fazis)) continue;
      p.ota += dt; p.talp += dt; p.ugrik = Math.max(0, p.ugrik - dt);
      if (!p.fazis) p.ved = Math.max(0, p.ved - dt);
      p.tolt = Math.min(1, p.tolt + dt / toltes);
      if (p.fazis) { this.csuszik(p, dt); continue; }
      const st = arena.stick(p.i), kar = Math.max(-1, Math.min(1, (st.x * Math.cos(p.th) - st.z * Math.sin(p.th)) * 1.5)), irany = Math.sign(kar);
      p.fut = Math.abs(kar) > 0.1;
      if (p.ugrik > 0 && !p.h && p.talp > ROGYASZT) { p.v = UGRAS; p.h = 0.001; p.ugrik = 0; arena.emit({ type: 'jump', slot: p.i }); }
      const fut = kar * FUT * lejto(p.th, irany) / R;
      if (p.h > 0) {
        // A levegőben is úgy halad, ahogy futott: aki helyben fut, az helyben ugrik. Kar nélkül a lendülete viszi, és a lejtő húzza le.
        if (kar) p.om += (this.w + fut - p.om) * (1 - Math.exp(-6 * dt)); else p.om -= Math.sin(p.th) * 9 / R * dt;
        p.v -= NEHEZ * dt; p.h += p.v * dt;
        if (p.h <= 0) { p.h = p.v = 0; p.talp = 0; arena.emit({ type: 'land', slot: p.i }); }
      } else p.om += (this.w + (kar ? fut : -0.3 * this.w * Math.abs(Math.sin(p.th))) - p.om) * (1 - Math.exp(-(kar ? 11 : 8) * dt));
      p.th += p.om * dt;
      if (Math.abs(p.th) > SZEL && p.h < 0.4) { this.elcsuszik(p, 'vitte', -1); continue; }
      p.th = Math.max(-SZEL - 0.02, Math.min(SZEL + 0.02, p.th));
      this.falra(p);
      if (Math.abs(kar) > 0.15) p.nez = irany * 1.15; else p.nez *= Math.exp(-5 * dt);
    }
    // Egymáson átfuthatnak, de aki egymásban áll, lágyan szétcsúszik, hogy mindenki látszódjon.
    const e = this.elok(), hely = koz(e.length) + 0.25;
    for (const i of e) for (const j of e) {
      const p = this.szemely[i], q = this.szemely[j];
      if (i >= j || p.fazis || q.fazis) continue;
      const d = kul(p.th, q.th) * R;
      if (Math.abs(d) >= hely) continue;
      const el = Math.min(TOL, (hely - Math.abs(d)) * 9) * (d < 0 ? -1 : 1) / R * dt;
      if (p.fut || el * this.w > 0) p.th += el;
      if (q.fut || el * this.w < 0) q.th -= el;
    }
  }

  /** Hanyatt vágódik, a dob a hátán fölviszi, fent egy pillanatig a semmin lóg, aztán lepottyan. */
  private elcsuszik(p: Szemely, baj: Baj, kie: number): void {
    const s = (baj === 'vitte' ? Math.sign(p.th) : Math.sign(this.w) || this.ir) as -1 | 1, ut = Math.max(0.35, CSUSZ.teto - s * p.th);
    p.baj = baj; p.fazis = 1; p.ota = 0; p.kie = kie; p.s = s; p.h = p.v = p.ugrik = 0; p.folott = 0;
    p.om = baj === 'vitte' ? this.w : s * 0.8; p.gy = 2 * (s * ut - p.om * CSUSZ.ido) / CSUSZ.ido ** 2;
    if (p.ved <= 0) this.talalt.add(p.i);
    this.arena.emit({ type: 'hit', slot: p.i, by: kie < 0 ? undefined : kie, cue: 'suhan' });
  }
  private csuszik(p: Szemely, dt: number): void {
    const { rng } = this.arena;
    if (p.fazis === 1) {
      p.om += p.gy * dt; p.th += p.om * dt; this.falra(p);
      if (p.ota < CSUSZ.ido) return;
      p.fazis = 2; p.om = 0;
      const ido = Math.sqrt(2 * (p.y + PALYA * 0.95) / ZUHAN);
      p.vx = (rng.range(-1.6, 1.6) - p.x) / ido; p.vy = 0;
      return;
    }
    if (p.fazis === 2) {
      if (p.ota < CSUSZ.ido + CSUSZ.log) return;
      p.vy -= ZUHAN * dt; p.x += (p.vx + this.arena.stick(p.i).x * 3.5) * dt; p.y += p.vy * dt;
      const d = Math.hypot(p.x, p.y);
      if (d < PALYA) return;
      if (p.y > 0) { p.x *= PALYA / d; p.y *= PALYA / d; return; }
      p.th = Math.atan2(p.x, -p.y); p.om = this.w; p.fazis = 3; p.talp = 0; this.falra(p);
      this.arena.emit({ type: 'drop', slot: p.i, cue: 'puff' });
      p.gy = p.ota;
      return;
    }
    p.om = this.w * 0.6; p.th += p.om * dt; this.falra(p);
    if (p.ota - p.gy > CSUSZ.lapos) { p.fazis = 0; p.ved = Math.max(p.ved, VEDETT - 1.2 * clamp01(this.hajra / 32)); /* A végén már alig véd. */ p.ota = Math.min(p.ota, 9); }
  }

  /** Ki lép rá valamire, ki viszi el a tasakot. A védett minden fölött átfut. */
  private utkozik(): void {
    const { arena } = this, elok = this.elok();
    for (const i of elok) {
      const p = this.szemely[i];
      if (p.fazis) continue;
      let folott: { id: number; magas: number } | null = null;
      for (const s of this.szappan) if (!s.k && s.el > 0.3 && Math.abs(kul(s.th, p.th)) * R < SZAPPAN.fel && !(s.by === i && s.ut < GAZDA)) {
        folott = { id: s.id, magas: SZAPPAN.magas };
        if (p.h < SZAPPAN.magas && !p.ved) { this.rekord(p, 'szappan', s.by); break; }
      }
      const z = this.zokni;
      if (!p.fazis && z && !z.k && z.el > 0.3 && Math.abs(kul(z.th, p.th)) * R < ZOKNI.fel * z.m) {
        folott = { id: z.id, magas: ZOKNI.magas };
        // Magára húzza, és vele megy: a többiek megússzák.
        if (p.h < ZOKNI.magas && !p.ved) { this.rekord(p, 'zokni', z.by); this.zokni = null; }
      }
      const l = this.labda;
      if (!p.fazis && l && !l.k && l.el >= 1 && !(l.g > 0 && l.all > 0) && !p.ved) {
        // A figura tengelye a fal felől a dob közepe felé áll: ennek a legközelebbi pontjától mérünk.
        const s = Math.sin(p.th), c = -Math.cos(p.th), alja = R - p.h, m = Math.max(alja - LABDA.fej, Math.min(alja - LABDA.lab, l.x * s + l.y * c));
        if (Math.hypot(l.x - s * m, l.y - c * m) < LABDA.r + LABDA.test) this.rekord(p, 'labda', -1);
      }
      if (p.fazis) continue;
      // Hajszálon múlt: a talpa épp hogy elment fölötte.
      if (folott && !p.ved) { const h = p.h - folott.magas; if (p.folott !== folott.id) { p.folott = folott.id; p.hezag = h; } else p.hezag = Math.min(p.hezag, h); } else if (p.folott) {
        if (p.hezag < HAJSZAL && !p.ved) arena.emit({ type: 'safe', slot: i, cue: 'hopp' });
        p.folott = 0;
      }
    }
    const t = this.tasak;
    if (!t || this.bemutato.fut) return;
    const ki = elok.filter((i) => { const p = this.szemely[i]; return !p.fazis && this.lives[i] < MAXELET && Math.abs(kul(t.th, p.th)) * R < 1.15 && Math.abs(p.h + DEREK - TASAK_H) < 1.05; })
      .sort((a, b) => Math.abs(kul(t.th, this.szemely[a].th)) - Math.abs(kul(t.th, this.szemely[b].th)))[0];
    if (ki === undefined) return;
    this.tasak = null;
    if (!arena.practice) this.lives[ki]++;
    arena.emit({ type: 'safe', slot: ki, cue: 'pont' });
  }
  /** Egymás bántása nélkül mérve a játékosok szappana senkinek nem árt. */
  private rekord(p: Szemely, baj: Baj, kie: number): void { if (this.bantas || kie < 0) this.elcsuszik(p, baj, kie); }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(): void {
    const { arena, talalt } = this;
    if (!talalt.size) return;
    if (!this.bemutato.fut) for (const i of talalt) { const b = this.szemely[i].baj; this.elvitt[b] = (this.elvitt[b] ?? 0) + 1; }
    if (!arena.practice && !this.bemutato.fut) {
      for (const i of talalt) this.lives[i]--;
      if (!this.elok().length) { for (const i of talalt) this.lives[i] = 1; this.lassit = this.t; }
      for (const i of talalt) if (!this.lives[i]) { this.szemely[i].esett = this.t; arena.emit({ type: 'out', slot: i, cue: 'ki' }); }
      const elok = this.elok();
      if (elok.length === 1) {
        this.win = elok;
        this.end = this.t;
        award(arena, beaten(this.szemely.map((q) => q.esett)));
      }
    }
    talalt.clear();
  }

  /** Eldőlt: a dob megáll, minden szappan szétpukkan, a győztes az aljára érkezik. Aki éppen repül, még leesik. */
  private lecseng(dt: number): void {
    this.szappan = []; this.zokni = this.tasak = this.labda = null; this.mod = 'megy'; this.k = 0;
    this.w *= Math.exp(-2.5 * dt); this.fi += this.w * dt;
    for (const p of this.szemely) {
      if (this.lives[p.i] < 0) continue;
      p.ota += dt;
      if (p.fazis) { this.csuszik(p, dt); continue; }
      if (!this.lives[p.i]) continue;
      p.ved = 0; p.nez *= Math.exp(-6 * dt);
      if (p.h > 0) { p.v -= NEHEZ * dt; p.h = Math.max(0, p.h + p.v * dt); }
      p.om = -p.th * 3; p.th += p.om * dt; this.falra(p);
    }
    this.kiir(dt);
  }

  /** A figurák helye: a derék a pont, a talpa ennyivel lejjebb, ha egyenesen áll. A nézet forgatja a dob falára. */
  private kiir(dt: number): void {
    this.szemely.forEach((p, i) => {
      if (this.lives[i] < 0) return;
      const a = this.arena.actors[i];
      a.z = a.freeze = 0;
      if (this.lives[i] === 0 && !p.fazis) {
        a.x = a.y = a.vx = a.vy = a.vz = a.stun = 0; a.grounded = true;
        if (this.end === Infinity) { p.ota += dt; p.bosszu = Math.max(0, p.bosszu - dt); }
        return;
      }
      const c = Math.cos(p.th), s = Math.sin(p.th), r = PALYA - p.h, zuhan = p.fazis === 2, log = zuhan && p.ota < CSUSZ.ido + CSUSZ.log;
      a.x = p.x; a.y = p.y + R - DEREK;
      a.vx = log ? 0 : zuhan ? p.vx : c * p.om * r - s * p.v; a.vy = log ? 0 : zuhan ? p.vy : s * p.om * r + c * p.v;
      // A futómozdulat a falhoz képesti sebességgel megy: a saját nézet a z-t nem használja, ebből csak a lépés üteme lesz.
      a.vz = p.fazis || p.h ? 0 : (p.om - this.w) * R;
      a.angle = p.nez; a.grounded = !p.h && !zuhan; a.stun = p.fazis ? 0.1 : 0;
    });
  }

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }

  // ------------------------------------------------------------------ állapot

  /** Lépésenként egyszer készül el: a botok és a kijelző ugyanazt nézik. */
  private allapot(): MosasState { return this.kep ??= this.rogzit(); }
  private rogzit(): MosasState {
    const targy = (o: Targy) => ({ id: o.id, th: r4(o.th), k: r(o.k), el: r(o.el), by: o.by }), sz = this.szemely, z = this.zokni, l = this.labda;
    return {
      szakasz: this.szakasz, mod: this.mod, k: r(this.k), fi: r4(this.fi), w: r4(this.w), ir: this.ir,
      szappan: this.szappan.map(targy), zokni: z && { ...targy(z), m: r(z.m) }, tasak: this.tasak && targy(this.tasak),
      labda: l && { x: r(l.x), y: r(l.y), vx: r(l.vx), vy: r(l.vy), k: r(l.k), g: r(l.g), el: r(l.el), n: l.n },
      baj: sz.map((p) => p.baj), ota: sz.map((p) => r(Math.min(9, p.ota))), fazis: sz.map((p) => p.fazis), kie: sz.map((p) => p.kie), tolt: sz.map((p) => r(p.tolt)),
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
