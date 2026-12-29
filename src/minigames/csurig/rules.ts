import { MAX_INPUT_DELAY, type Action, type Effect } from '../../shared/protocol.ts';
import { clamp01, hiba, smooth } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { alkat, dont, gauss, type Alkat } from './bot.ts';
import { HELY, LEVEK, LOMBIK, MELLE, OSZTAS, ULES, type CsurigState } from './state.ts';

/** `forr`: ennyi ideig tart, amíg a hab eldönti. Minél telibb a lombik, annál tovább húzza. `dupla`: az utolsó lombik előtt ennyi ideig látszik a DUPLA! felirat. */
export const TIMING = { uj: 1.6, dupla: 1.2, forr: [0.7, 1.55], csend: 0.3, kifut: 3.3, zar: 2.3, vege: 0.6 } as const;
/** Ennyi üres átfutás után zárul (az utolsó esély `UTOLSO`-szor olyan hosszú), és ennyi átfutás után mindenképp. */
export const URES = 2, UTOLSO = 0.8, LEGTOBB = 8;
/** Eddig (mp a játék elejétől) kell végeznie egy-egy lombiknak, hogy az időkorlátba sose ütközzön. */
const LEJAR = [21, 42, 63];
/** Egy lombik ennyi pontnyit fogad be fejenként. Lombikonként új, és feltűnően más, mint az előző. */
export const FER = { min: 17, max: 37, elter: 6 };
/** Gyűszűlombik: feleannyi fér bele. */
export const GYUSZU: typeof FER = { min: 9, max: 19, elter: 3 };
/** Egy átfutás hossza mp-ben a játék elején és a végén. */
const ELEJE = 2.6, VEGE = 1.6;
const TELJES = OSZTAS + MELLE;

export class Csurig implements Rules<CsurigState> {
  private phase: CsurigState['phase'] = 'uj';
  private t = 0;
  private n = 0;
  /** Hányadik átfutás ebben a lombikban. */
  private menet = 0;
  /** Mióta tart a játék. */
  private ido = 0;
  /** Mennyi fér bele, és mennyi van benne. Ezt senki sem tudja meg. */
  fer = 0; benne = 0;
  /** Ennyivel csal a hab: lombikonként állandó. */
  private csal = 0;
  private lat = 0;
  private readonly lek: number[];
  private ures = 0;
  readonly gyujt: number[];
  private readonly most: (number | null)[];
  private readonly bukott: boolean[];
  private readonly alkat: Alkat[];
  /** Mikor nyom a bot az átfutásban. */
  private readonly terv: (number | null)[];
  private readonly hely: number[];
  private paid = false; private nyikorog = 0;

  constructor(private readonly arena: Arena) {
    const { actors, rng } = arena;
    this.lek = rng.shuffle(LEVEK.map((_, i) => i));
    this.gyujt = actors.map(() => 0);
    this.most = actors.map(() => null);
    this.bukott = actors.map(() => false);
    this.alkat = actors.map((_, i) => { const a = alkat(rng), h = hiba(arena, i); return { ...a, vak: a.vak * h, kez: a.kez * h, ovatos: 1 + (a.ovatos - 1) * h }; });
    this.terv = actors.map(() => null);
    this.hely = actors.map(() => -1);
    this.ultet();
    this.lombik();
  }

  get done(): boolean { return this.phase === 'vege' && this.t >= TIMING.vege; }
  /** Az utolsó lombik duplán számít, így a lemaradó is fordíthat. */
  private get utolso(): boolean { return this.n === LOMBIK - 1; }
  get count(): number | null { return this.utolso && this.phase === 'uj' && this.t >= 0.4 && this.t < 0.4 + TIMING.dupla ? 4 : null; }
  get tension(): number | null {
    if (this.phase === 'forr' && this.most.some((m) => m !== null)) return null;
    return this.phase === 'megy' ? Math.min(1, 0.25 + 0.75 * this.ideg) : 0.2;
  }
  /** Egy átfutás hossza most: lombikról lombikra és azon belül is gyorsul. */
  get hossz(): number { return (ELEJE - (ELEJE - VEGE) * clamp01((this.n * 5 + this.menet) / 15)) * (this.ures ? UTOLSO : 1); }
  /** A jelölő helye: alulról fel a tetejéig, aztán vissza. */
  jel(t = this.t): number { const k = clamp01(t / this.hossz) * 2; return TELJES * (k < 1 ? k : 2 - k); }
  private get ideg(): number { return clamp01((this.lat - 0.45) / 0.55); }

  spawn(slot: number): { x: number; z: number; angle: number } { this.ultet(); const [x, , z] = HELY[Math.max(0, this.hely[slot])]; return { x, z, angle: nez(x, z) }; }

  press(slot: number, action: Action, late = 0): void {
    if (action !== 'tap' || this.most[slot] !== null || !this.arena.playing(slot)) return;
    // A végén megnyomott gomb a forrás elején még beérhet, de a következő átfutásba már nem számíthat bele.
    const keses = Math.min(MAX_INPUT_DELAY, Math.max(0, late));
    const at = this.t - keses + (this.phase === 'forr' ? this.hossz : 0);
    if ((this.phase !== 'megy' && this.phase !== 'forr') || at < 0 || at >= this.hossz || this.ontve) return;
    const h = Math.round(this.jel(at) * 100) / 100;
    this.most[slot] = h;
    // `deliver`: beletalált, `drop`: mellé.
    if (h > OSZTAS) this.arena.emit({ type: 'drop', slot, cue: 'puki' });
    else this.arena.emit({ type: 'deliver', slot, cue: 'csipp', points: ennyi(h) });
  }

  bot(slot: number): void {
    const at = this.terv[slot];
    if (this.phase === 'megy' && at !== null && this.t >= at) { this.terv[slot] = null; this.press(slot, 'tap'); }
  }

  step(dt: number): void {
    const { arena, phase } = this;
    this.t += dt; this.ido += dt;
    if (this.actorsChanged()) this.ultet();
    arena.actors.forEach((a, i) => {
      if (this.hely[i] < 0) return;
      const [x, y, z] = HELY[this.hely[i]];
      a.x = x; a.y = y; a.z = z; a.angle = nez(x, z); a.vx = a.vy = a.vz = 0;
    });
    // A hab lassan követi, ami bent van, és magától is hullámzik egy kicsit.
    const cel = phase === 'uj' ? 0.04 : clamp01(this.benne / this.fer + this.csal * smooth(this.benne / this.fer * 1.6));
    if (phase !== 'kifut') this.lat += (cel - this.lat) * Math.min(1, dt * (phase === 'uj' ? 5 : LEVEK[this.lek[this.n]].koveti));
    if (phase === 'megy') {
      if (this.ideg > 0.25 && (this.nyikorog -= dt) <= 0) { this.nyikorog = 1.5 - 1.1 * this.ideg; this.szol('tikk'); }
      if (this.t >= this.hossz || this.mindenki()) this.valt('forr');
    } else if (phase === 'uj') { if (this.t >= TIMING.uj + (this.utolso ? 0.4 : 0)) this.indul(); }
    else if (phase === 'forr') this.eldol();
    else if (phase === 'kifut' || phase === 'zar') {
      if (!this.paid && this.t >= 0.9) this.fizet();
      if (this.t >= TIMING[phase]) { if (this.n + 1 < LOMBIK) { this.n++; this.lombik(); } else this.valt('vege'); }
    }
  }

  state(): CsurigState {
    const r = (x: number) => Math.round(x * 100) / 100;
    return {
      kind: 'csurig', phase: this.phase, t: r(this.t), n: this.n, le: this.lek[this.n], jel: this.phase === 'megy' ? r(this.jel()) : 0, hab: r(this.lat), ideg: r(this.ideg),
      gyujt: this.gyujt, most: this.most.map((m) => (m === null ? null : r(m))), bukott: this.bukott, ures: this.ures,
    };
  }

  /** Ha már mindenki megállította, nincs mire várni. */
  private mindenki(): boolean {
    const { arena } = this;
    if (arena.actors.some((_, i) => arena.playing(i) && this.most[i] === null)) return this.kesz = false;
    if (!this.kesz) { this.kesz = true; this.keszT = this.t; }
    return this.t - this.keszT >= 0.35;
  }
  private kesz = false; private keszT = 0;

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }
  private valt(phase: CsurigState['phase']): void { this.phase = phase; this.t = 0; }

  private kik = '';
  private actorsChanged(): boolean { const k = this.hely.map((_, i) => (this.arena.playing(i) ? 1 : 0)).join(''); if (k === this.kik) return false; this.kik = k; return true; }
  /** Balról jobbra, sorrendben, középre igazítva. */
  private ultet(): void {
    const bent = this.hely.flatMap((_, i) => (this.arena.playing(i) ? [i] : []));
    this.hely.fill(-1);
    bent.forEach((s, k) => { this.hely[s] = ULES[bent.length][k]; });
  }

  private lombik(): void {
    const { rng } = this.arena, fo = this.hely.filter((h) => h >= 0).length || 4, volt = this.fer / this.fo;
    const F = this.arena.mutans ? GYUSZU : FER;
    let egy = rng.range(F.min, F.max);
    while (this.n && Math.abs(egy - volt) < F.elter) egy = rng.range(F.min, F.max);
    this.fo = fo; this.fer = egy * fo; this.benne = 0; this.csal = rng.range(...LEVEK[this.lek[this.n]].csal);
    this.menet = this.ures = 0; this.paid = false; this.nyikorog = 0;
    this.gyujt.fill(0); this.most.fill(null); this.bukott.fill(false);
    this.valt('uj');
  }
  private fo = 1;

  private indul(): void {
    const { rng } = this.arena, fel = this.hossz / 2;
    this.valt('megy');
    this.kesz = false;
    this.most.fill(null);
    this.arena.actors.forEach((_, i) => {
      const cel = dont(rng, this.alkat[i], this.lat, this.gyujt[i]);
      // Felfelé vagy lefelé menet kapja el, emberi hibával.
      const at = cel === null ? 0 : cel / TELJES * fel, jo = rng.chance(0.75) ? at : 2 * fel - at;
      this.terv[i] = cel === null ? null : Math.max(0.12, jo + gauss(rng) * this.alkat[i].kez);
    });
  }

  /** Az átfutás végén egyszerre ömlik be minden: így nem számít, ki nyomott előbb. A habnak idő kell, amíg eldönti. */
  private eldol(): void {
    const { most } = this, tolt = most.flatMap((m, i) => (m !== null && m <= OSZTAS ? [i] : []));
    if (this.t <= MAX_INPUT_DELAY) return;
    if (tolt.length && !this.ontve) this.beont(tolt);
    if (this.t < (tolt.length ? this.forr : TIMING.csend)) return;
    this.ontve = false;
    this.menet++;
    this.ures = tolt.length ? 0 : this.ures + 1;
    if (this.benne > this.fer) {
      // Ha mindenki töltött, a legkevesebbet töltő megússza: különben az egész lombik senkinek sem hozna semmit.
      const mind = tolt.length > 1 && most.every((_, i) => !this.arena.playing(i) || tolt.includes(i)), min = mind ? Math.min(...tolt.map((i) => ennyi(most[i]!))) : -1;
      for (const i of tolt) if (ennyi(most[i]!) !== min) { this.gyujt[i] = 0; this.bukott[i] = true; this.arena.emit({ type: 'out', slot: i, cue: 'loccs' }); }
      this.lat = 1;
      this.valt('kifut');
    } else if (this.ures >= URES || this.menet >= LEGTOBB || this.ido > LEJAR[this.n]) { this.szol('ding'); this.valt('zar'); }
    else this.indul();
  }
  private ontve = false;
  private forr: number = TIMING.forr[0];
  private beont(tolt: number[]): void {
    if (this.ontve) return;
    this.ontve = true;
    for (const i of tolt) { const p = ennyi(this.most[i]!); this.gyujt[i] += p; this.benne += p; }
    this.forr = TIMING.forr[0] + (TIMING.forr[1] - TIMING.forr[0]) * smooth((this.benne / this.fer - 0.5) / 0.45);
    this.szol('suhan');
  }

  private fizet(): void {
    this.paid = true;
    this.gyujt.forEach((gyujt, slot) => { const points = gyujt * (this.utolso ? 2 : 1); if (points && this.arena.playing(slot)) { this.arena.score(slot, points); this.arena.emit({ type: 'score', slot, points, cue: 'pont' }); } });
  }
}
/** Ennyi pontot ér és ennyit tölt, ha itt áll meg: 1-10. */
export const ennyi = (h: number): number => Math.max(1, Math.min(OSZTAS, Math.ceil(h)));
/** A figura a lombik szája felé néz, de az arca a kamera felől is látszik. */
const nez = (x: number, z: number) => Math.atan2(-x, 5 - z) * 0.9;
