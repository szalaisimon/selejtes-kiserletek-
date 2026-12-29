import { MAX_INPUT_DELAY, type Action, type Effect } from '../../shared/protocol.ts';
import { hiba } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { kez, terv } from './bot.ts';
import { elteres, ertekel, legkozelebb, median, pont, PONTOS } from './ritmus.ts';
import { AGY, IRANY, MENETEK, RITMUSOK, SANTA, UTEM, type DefibState, type Ekg } from './state.ts';

/** Szakaszok hossza mp-ben. `rajz`: ennyi idő alatt fut végig az EKG, utána jár a pont. */
export const TIMING = { be: 1.4, elso: 0.5, farok: 0.75, ertek: 4.2, rajz: 1.7, vege: 1.2, /** Ennyi ideig látszik a DUPLA! az utolsó menet előtt. */ dupla: 1.4 };
/** Az utolsó, legnehezebb menet duplán számít. */
export const SZORZO = [1, 1, 2];
/** A menet legrosszabbját a végén háromszor megrázzák: ennyivel az EKG kirajzolása után. */
export const BUNTETES = [0.8, 1.2, 1.6];
/** Egy lépés. Az ütemek ennek a többszörösein vannak, így a dobbanás pontosan az ütem lépésében szólal meg. */
const LEPES = 1 / 60, EPS = 1e-6;
/** A csend ötödik üteme (a 4. után) újra hallatszik. */
export const HALLHATO = UTEM + UTEM / 2;
/** Ennyi nyomást jegyzünk meg egy menetből: ennél többet úgysem érhet meg. */
const SOK = 120;
const kerek = (t: number) => Math.round(t / LEPES) * LEPES;

/** Egy menet: 8 hallható dobbanás, aztán 8 ütem fejben. A csend ütemei érnek pontot. */
export class Defib implements Rules<DefibState> {
  private phase: DefibState['phase'] = 'be';
  private n = 0;
  /** A menet kezdete óta, illetve a szakasz kezdete óta eltelt idő. */
  private t = 0; private since = 0;
  /** A menet mind a 16 üteme, a `t` óráján. */
  beats: number[] = [];
  private db = 0;
  private ritmus = 0;
  private readonly nyomas: number[][];
  /** Amit az állandó késésükről tudunk. `null`: még semmit. */
  private readonly kesik: (number | null)[];
  /** Ütemenként tudja-e már, hogy elrontotta. */
  private readonly biralt: number[];
  private readonly ugyes: number[];
  private readonly tervek: number[][];
  private ekg: Ekg | null = null;
  private paid = false;
  /** A menet legrosszabbjai, és hányszor kaptak már áramot. */
  private vesztes: number[] = []; private razva = 0;

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena;
    this.nyomas = actors.map(() => []);
    this.kesik = actors.map(() => null);
    this.biralt = actors.map(() => 0);
    this.ugyes = actors.map(() => rng.range(0.15, 1));
    this.tervek = actors.map(() => []);
    this.kezd();
  }

  get done(): boolean { return this.phase === 'vege' && this.since >= TIMING.vege; }
  readonly tension = null;
  get count(): number | null { return this.phase === 'be' && this.elo && this.t < this.elo ? 4 : null; }
  /** Ennyivel később indul a menet a DUPLA! felirat miatt. */
  private get elo(): number { return SZORZO[this.n] > 1 ? TIMING.dupla : 0; }

  spawn(slot: number): { x: number; z: number; angle: number } {
    const a = IRANY[slot] * Math.PI / 180;
    return { x: Math.cos(a) * AGY.kozep, z: -Math.sin(a) * AGY.kozep, angle: a - Math.PI / 2 };
  }

  press(slot: number, action: Action, late = 0): void {
    if (action !== 'tap' || (this.phase !== 'hall' && this.phase !== 'csend') || !this.arena.playing(slot)) return;
    const list = this.nyomas[slot];
    if (list.length < SOK) list.push(this.t - late);
    // A csendben mindenki hallja a többit. A közepén hallható dobbanás előtt nincs sípolás, hogy azt semmi se nyomja el.
    const elotte = this.beats[HALLHATO] - this.t;
    this.arena.emit({ type: 'cue', slot, ...(this.phase === 'csend' && !(elotte > 0 && elotte < 0.27) ? { cue: 'csipp' as Effect } : {}) });
  }

  bot(slot: number): void {
    const terv = this.tervek[slot];
    while (terv.length && this.t >= terv[0]) { terv.shift(); this.press(slot, 'tap'); }
  }

  step(dt: number): void {
    this.t += dt; this.since += dt;
    const { arena, beats, t } = this;
    arena.actors.forEach((a) => { a.y = AGY.y + AGY.hat; a.vx = a.vy = a.vz = 0; });
    if (this.phase === 'be' && t >= beats[0] - TIMING.elso - EPS) this.valt('hall');
    if (this.phase === 'hall' && this.db < UTEM && t >= beats[this.db] - EPS) this.dobban();
    // Az utolsó hallható után rögtön, látványosan elhallgat.
    if (this.phase === 'hall' && this.db === UTEM && t >= beats[UTEM - 1] + 0.2 - EPS) this.valt('csend');
    if (this.phase === 'csend') {
      if (this.db === UTEM && t >= beats[HALLHATO] - EPS) this.dobban();
      this.aram();
      if (t >= beats[beats.length - 1] + TIMING.farok - EPS) this.kiertekel();
    }
    if (this.phase === 'ertek') {
      if (!this.paid && this.since >= TIMING.rajz) this.fizet();
      while (this.razva < BUNTETES.length && this.since >= TIMING.rajz + BUNTETES[this.razva]) { this.razva++; for (const slot of this.vesztes) if (arena.playing(slot)) arena.emit({ type: 'hit', slot }); }
      if (this.since >= TIMING.ertek) { if (++this.n < 3) this.kezd(); else { this.n = 2; this.valt('vege'); } }
    }
  }

  state(): DefibState {
    return { kind: 'defib', phase: this.phase, t: Math.round(this.since * 100) / 100, n: this.n, db: this.db, ekg: this.ekg, ritmus: this.ritmus };
  }

  private valt(phase: DefibState['phase']): void { this.phase = phase; this.since = 0; }

  private kezd(): void {
    const { rng } = this.arena, koz: number[] = [];
    this.ritmus = this.arena.mutans ? SANTA : rng.pick(MENETEK[this.n]);
    // Ami a mintában ugyanakkora, az a menetben is végig ugyanakkora.
    const { koz: minta } = RITMUSOK[this.ritmus], u = rng.next(), mp = minta.map(([a, b]) => a + (b - a) * u);
    for (let i = 1; i < 2 * UTEM; i++) koz.push(mp[(i - 1) % mp.length]);
    this.t = 0; this.db = 0; this.ekg = null; this.paid = false; this.vesztes = []; this.razva = 0;
    // Előbb a köz kerekedik lépésre, így az ütemek egyenletesek maradnak.
    this.beats = [kerek(this.elo + TIMING.be + TIMING.elso)];
    for (const k of koz) this.beats.push(this.beats[this.beats.length - 1] + kerek(k));
    this.nyomas.forEach((l, i) => { l.length = 0; this.biralt[i] = 0; this.tervek[i] = terv(rng, this.beats, kez(rng, this.ugyes[i], hiba(this.arena, i))); });
    this.valt('be');
  }

  private dobban(): void { this.db++; this.arena.emit({ type: 'cue', slot: -1, cue: 'dobb' }); }

  /** Ennyit késik a menetben: amit most mértünk, annak híján az előző menete, végül az asztal mediánja. */
  private keses(): number[] {
    const most = this.nyomas.map((l, i) => (this.arena.playing(i) ? elteres(this.beats, l, this.kesik[i] ?? 0) : null));
    const mert = most.filter((m) => m !== null), asztal = mert.length ? median(mert) : 0;
    return most.map((m, i) => m ?? this.kesik[i] ?? asztal);
  }

  /** Aki egy ütemet elrontott vagy kihagyott, kap egy kis áramot, amint már biztosan nem jöhet jó nyomás. */
  private aram(): void {
    const { beats, t } = this, vege = PONTOS[2] + MAX_INPUT_DELAY + LEPES;
    if (!this.arena.actors.some((_, i) => this.arena.playing(i) && this.biralt[i] < UTEM && t >= beats[UTEM + this.biralt[i]] + vege - 0.2)) return;
    const kesik = this.keses();
    this.arena.actors.forEach((_, i) => {
      const k = UTEM + this.biralt[i];
      if (!this.arena.playing(i) || k >= beats.length || t < beats[k] + kesik[i] + vege) return;
      this.biralt[i]++;
      if (!this.nyomas[i].some((p) => legkozelebb(beats, p - kesik[i]) === k && pont(p - kesik[i] - beats[k]) > 0)) this.arena.emit({ type: 'hit', slot: i });
    });
  }

  private kiertekel(): void {
    const { beats, arena } = this, r = (x: number) => Math.round(x * 1000) / 1000, kesik = this.keses(), elso = beats[UTEM];
    this.ekg = { u: beats.slice(UTEM).map((b) => r(b - elso)), ny: [], p: [] };
    arena.actors.forEach((_, i) => {
      const be = arena.playing(i);
      if (be) this.kesik[i] = elteres(beats, this.nyomas[i], this.kesik[i] ?? 0) ?? this.kesik[i];
      this.ekg!.p.push(be ? ertekel(beats, this.nyomas[i], kesik[i]) : []);
      this.ekg!.ny.push(be ? this.nyomas[i].filter((p) => legkozelebb(beats, p - kesik[i]) >= UTEM).slice(0, 40).map((p) => r(p - kesik[i] - elso)) : []);
    });
    this.valt('ertek');
  }

  private fizet(): void {
    this.paid = true;
    const ossz = this.ekg!.p.map((p) => (p.length ? p.reduce((a, b) => a + b, 0) : null)), mind = ossz.filter((o) => o !== null), min = Math.min(...mind);
    // Ha mindenki egyforma volt, senkit sem büntetnek.
    if (min < Math.max(...mind)) this.vesztes = ossz.flatMap((o, i) => (o === min ? [i] : []));
    ossz.forEach((o, slot) => {
      const points = (o ?? 0) * SZORZO[this.n];
      if (points && this.arena.playing(slot)) { this.arena.score(slot, points); this.arena.emit({ type: 'score', slot, points, cue: 'pont' }); }
    });
  }
}
