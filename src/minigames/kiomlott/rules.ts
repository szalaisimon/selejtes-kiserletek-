import type { Controls } from '../../shared/modes.ts';
import type { Action, Effect } from '../../shared/protocol.ts';
import { award, beaten, clamp01, smooth, hiba } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { ATLAG, Fej, type Ugyesseg } from './bot.ts';
import { CSUSZAS, ESIK, HULLAM_Z, LEPES, lepesZ, MAGAS, savX, minta, SZAKASZ, SZAKASZOK, TELE, UGRAS, type KiomlottState, type Sor } from './state.ts';

export const TIMING = { be: 2.6, vege: 3.2, csend: 0.7, elnyel: 0.8, botlik: 0.5 };
/** Legkésőbb ekkor vége a futásnak, akárhányan vannak még. */
export const LEGVEG = 71;
/** Két sor között legalább ennyi idő van: egy teljes mozdulat, a földet érés és egy kis tartalék. */
export const RES = 0.84;
/** Ennyi mp-cel előre van meg a pálya. */
const ELORE = 3.3;
/** Egy bedobott akadály a földet érése után még ennyi ideig nem érhet oda a legelsőhöz sem. */
export const RAADAS = 0.4;
/** Ennyi idő telik el két bedobás között. */
export const DOBAS = 4;
/** Ennyi hibátlan sor után jár vissza egy lépés. */
const VISSZA = 5;
/** Akit a bedobott akadály ejt ki, annak a helyére a dobó mászik vissza, és ennyi ideig védett: addig vált a telefonja, és addig kapja el a ritmust. */
export const VEDETT = 2.4;
/** Egy sor fele vastagsága a figurával együtt, és ennél magasabban kell lenni az alacsony fölött. */
const VASTAG = 0.45, KELL = 0.75;
/** Ennyivel előbb nyomva is számít: rögtön a mostani mozdulat után indul. */
const PUFFER = 0.16;
const ALACSONY = 'left', MAGASRA = 'right';

interface Futo {
  /** A mostani ugrás kezdete óta eltelt idő, vagy null. */ ugrik: number | null;
  /** Ennyi van még a csúszásból. */ csusz: number;
  /** A korán nyomott gomb és a kora. */ kert: 'jump' | 'dash' | null; kor: number;
  /** Sorban ennyi hibátlan akadály, és a lépései összege az idő fölött. */ tiszta: number; elony: number;
  /** Az utoljára elbírált sor. */ volt: number;
  /** Ennyi mp-ig botladozik még. */ botlik: number;
  /** Hol tart a két lépés között. */ z: number;
  /** Visszatérés után ennyi mp-ig védett. */ ved: number;
  /** A kiesés óta eltelt idő, és honnan sodorta el. */ ki: number; honnan: { y: number; z: number };
}

/** Kiömlött: együtt futnak a trutyihullám előtt. Három hiba, és elnyel. */
export class Kiomlott implements Rules<KiomlottState> {
  private phase: KiomlottState['phase'] = 'be';
  private t = 0;
  private vegeAt = 0;
  private ut = 0;
  private readonly lepes: number[];
  private readonly sav: number[];
  private n: number;
  private readonly futo: Futo[];
  /** Mikor esett ki. `Infinity`: még fut, `null`: nem játszik. */
  private readonly kiesett: (number | null)[];
  private readonly fej: Fej[];
  sorok: Sor[] = [];
  private kovetkezo = 0;
  /** A szakaszok sorrendje, a mostani, hányadik soránál tart, és fordítva indult-e. */
  private szakaszok: number[] = [];
  private szakasz = { mi: 0, k: SZAKASZ, t: false };
  private kapu: KiomlottState['kapu'] = null;
  /** A kiesettek kért akadályai (1 alacsony, 2 magas), és mikor dobott mindegyikük utoljára. */
  private readonly kert: number[];
  private readonly dobott: number[];
  /** Kit kinek a dobása talált el ebben a lépésben. */
  private readonly vissza = new Map<number, number>();
  private pihen = 0;
  private paid = false;

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = ATLAG) {
    const { actors, playing, rng } = arena, order = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.n = Math.max(1, order.length);
    this.sav = actors.map((_, i) => order.indexOf(i));
    this.lepes = this.sav.map((s) => (s < 0 ? -1 : LEPES));
    this.kiesett = this.sav.map((s) => (s < 0 ? null : Infinity));
    this.futo = actors.map(() => ({ ugrik: null, csusz: 0, kert: null, kor: 9, tiszta: 0, elony: 0, volt: -1, botlik: 0, z: lepesZ(LEPES), ved: 0, ki: 0, honnan: { y: 0, z: 0 } }));
    this.fej = actors.map((_, i) => { const h = hiba(arena, i); return new Fej(rng, { slip: ugyes.slip * h, hiba: ugyes.hiba * h }); });
    this.kert = actors.map(() => 0);
    this.dobott = actors.map(() => -99);
  }

  get done(): boolean { return this.phase === 'vege' && this.t - this.vegeAt >= TIMING.vege; }
  get tension(): number | null {
    if (this.phase === 'vege') return this.t - this.vegeAt < TIMING.csend ? null : 0.1;
    return this.phase === 'be' ? 0.35 : Math.min(1, 0.4 + 0.45 * this.nehez + (this.bent.length === 2 ? 0.15 : 0));
  }
  /** 0 az elején, 0.45 a 35. mp-ben, onnan gyorsabban nő. */
  get nehez(): number { const t = Math.max(0, this.t - TIMING.be); return Math.max(this.arena.mutans ? 0.35 : 0, Math.min(1, 0.45 * Math.min(1, t / 33) + 0.55 * clamp01((t - 33) / 24))); }
  /** Egység/mp. */
  get v(): number {
    if (this.phase === 'vege') return this.teljes * (1 - smooth((this.t - this.vegeAt) / 0.9));
    return this.teljes * smooth((this.t - TIMING.be + 0.7) / 0.9);
  }
  private get teljes(): number { return 12 + 11 * this.nehez; }
  /** Átlagosan hány lépésre járt a hullámtól. */
  private elony(slot: number): number { return this.futo[slot].elony / Math.max(1, this.t); }
  private get bent(): number[] { return this.lepes.flatMap((n, i) => (n > 0 ? [i] : [])); }

  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.x(slot), z: lepesZ(LEPES), angle: 0 }; }
  parked(slot: number): boolean { return this.lepes[slot] === 0; }
  controls(slot: number): Controls | null {
    if (!this.parked(slot) || this.phase !== 'fut') return null;
    return { stick: false, buttons: [{ action: ALACSONY, label: 'ALACSONY' }, { action: MAGASRA, label: 'MAGAS' }] };
  }
  private x(slot: number): number { return this.sav[slot] < 0 ? 0 : savX(this.sav[slot], this.n); }

  press(slot: number, action: Action): void {
    if (this.phase !== 'fut') return;
    if (this.parked(slot)) { if (action === ALACSONY || action === MAGASRA) this.kert[slot] = action === ALACSONY ? 1 : 2; return; }
    if (this.lepes[slot] < 1 || (action !== 'jump' && action !== 'dash')) return;
    const f = this.futo[slot];
    f.kert = action; f.kor = 0;
    this.mozdul(slot);
  }
  /** Ugrás közben a csúszás nem vész el, hanem lerántja a földre; csúszásból rögtön lehet ugrani. */
  private mozdul(slot: number): void {
    const f = this.futo[slot];
    if (!f.kert) return;
    if (f.kert === 'jump') { if (f.ugrik !== null) return; f.csusz = 0; f.ugrik = 0; this.szol(slot, 'jump', 'hopp'); }
    else {
      if (f.ugrik !== null) { if (f.ugrik < UGRAS / 2) return; f.ugrik = null; }
      if (f.csusz > CSUSZAS * 0.35) return;
      f.csusz = CSUSZAS;
      this.szol(slot, 'dash', 'suhan');
    }
    f.kert = null;
  }
  private szol(slot: number, type: 'jump' | 'dash', cue: Effect): void { this.arena.emit({ type, slot, cue }); }

  bot(slot: number, dt: number): void {
    if (this.phase !== 'fut') return;
    if (this.parked(slot)) { if (!this.kert[slot] && this.arena.rng.chance(0.35 * dt)) this.kert[slot] = this.arena.rng.int(1, 2); return; }
    if (this.lepes[slot] < 1) return;
    const f = this.futo[slot], v = Math.max(1, this.v), sor = this.sorok.find((s) => s.id > f.volt), z = this.arena.actors[slot].z;
    const mi = this.fej[slot].step(sor, sor ? (sor.s - this.ut + z) / v : 9, !!sor && this.magas(sor, slot), this.nehez, f.ugrik === null);
    if (mi) this.press(slot, mi);
  }
  private magas(s: Sor, slot: number): boolean { return !!(s.m >> this.sav[slot] & 1); }

  step(dt: number): void {
    const { arena } = this;
    this.t += dt;
    arena.actors.forEach((_, i) => {
      if (this.lepes[i] >= 0 && !arena.playing(i)) { this.lepes[i] = -1; this.kiesett[i] = null; }
      // Aki menet közben csatlakozik, a hullámból dobál.
      else if (this.lepes[i] < 0 && arena.playing(i)) { this.lepes[i] = 0; this.kiesett[i] = 0; if (this.sav[i] < 0) this.sav[i] = i % this.n; this.futo[i].ki = 9; }
    });
    if (this.phase === 'be' && this.t >= TIMING.be) this.phase = 'fut';
    this.ut += this.v * dt;
    if (this.phase === 'fut') { this.palya(); this.dob(dt); }
    for (const s of this.sorok) if (s.esik > 0) { s.esik = Math.max(0, s.esik - dt); if (!s.esik) arena.emit({ type: 'cue', slot: -1, cue: 'puff' }); }
    this.sorok = this.sorok.filter((s) => this.ut - s.s < 13);
    const elbukott = new Set<number>();
    arena.actors.forEach((_, i) => { if (this.lepes[i] > 0) this.fut(i, dt, elbukott); else if (!this.lepes[i]) this.uszik(i, dt); });
    if (this.phase === 'fut') this.levon(elbukott);
    if (this.phase === 'vege' && !this.paid && this.t - this.vegeAt >= TIMING.csend) { this.paid = true; award(arena, beaten(this.kiesett)); }
  }

  state(): KiomlottState {
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      kind: 'kiomlott', phase: this.phase, t: r(this.t), ut: r(this.ut), v: r(this.v), n: this.n, sav: this.sav, lepes: this.lepes,
      csuszik: this.futo.map((f) => f.csusz > 0), ved: this.futo.map((f) => r(f.ved)), kapu: this.kapu && { s: r(this.kapu.s), mi: this.kapu.mi }, sorok: this.sorok.map((s) => ({ ...s, s: r(s.s), esik: r(s.esik) })),
    };
  }

  /** Előre kirakja a következő sorokat. A kettő közti táv a várható sebességhez igazodik. */
  private palya(): void {
    const { rng } = this.arena, v = this.teljes, elol = this.ut - lepesZ(LEPES);
    while (true) {
      const utolso = this.sorok.at(-1), koz = Math.max(RES, (1.75 - 1.02 * this.nehez) * rng.range(0.85, 1.25)) * v * GYORSUL;
      // A legelső futótól számítva ennyire előre van meg minden.
      const s = Math.max(this.kovetkezo, utolso ? utolso.s + koz : elol + 2.4 * v);
      if (s > elol + ELORE * v) { this.kovetkezo = s; return; }
      this.kovetkezo = 0;
      const id = this.id++, sz = this.szakasz;
      // Először egy alacsony, aztán egy magas: így magától kiderül a két gomb. A negyedik után jön az első kapu.
      let m = id < 2 ? id * TELE : rng.chance(0.5) ? TELE : 0;
      if (id >= (this.arena.mutans ? 2 : 4)) {
        if (sz.k >= SZAKASZ) {
          if (!this.szakaszok.length) this.szakaszok = rng.shuffle(SZAKASZOK.map((_, i) => i)).sort((a, b) => Number(a === sz.mi) - Number(b === sz.mi));
          Object.assign(sz, { mi: this.szakaszok.shift()!, k: 0, t: rng.chance(0.5) });
          this.kapu = { s: s - 0.42 * RES * v, mi: sz.mi };
        }
        m = sz.mi ? minta(sz.mi, sz.k, this.n, sz.t) : this.n > 1 && rng.chance(0.45 + 0.35 * this.nehez) ? rng.int(1, 2 ** this.n - 2) : m;
        sz.k++;
      }
      this.sorok.push({ id, s, m, by: -1, esik: 0 });
    }
  }
  private id = 0;

  /** A kiesettek közül az dob, aki a legrégebben dobott. Oda esik, ahol a szomszédai között elfér; ha most nincs ilyen hely, megvárja. */
  private dob(dt: number): void {
    this.pihen -= dt;
    if (this.pihen > 0 || this.t > LEGVEG - 4) return;
    const ki = this.kert.map((k, i) => (k && this.parked(i) ? i : -1)).filter((i) => i >= 0).sort((a, b) => this.dobott[a] - this.dobott[b])[0];
    if (ki === undefined) return;
    const s = this.hely();
    if (s === null) return;
    const uj: Sor = { id: 0, s, m: this.kert[ki] === 2 ? TELE : 0, by: ki, esik: ESIK };
    this.sorok.push(uj);
    // Az azonosítók a sorrendet követik: a futók ezzel tartják számon, melyiken vannak túl.
    this.sorok.sort((a, b) => a.s - b.s);
    const n = this.sorok.indexOf(uj), utana = this.sorok.slice(n + 1);
    uj.id = utana[0]?.id ?? this.id;
    for (const u of utana) u.id++;
    this.id++;
    this.kert[ki] = 0; this.dobott[ki] = this.t; this.pihen = DOBAS;
    this.arena.emit({ type: 'throw', slot: ki, cue: 'tikk' });
  }
  /** Hová eshet: a legelső futó is odaér még a figyelmeztetés után, és mindkét szomszédjától legalább `RES` mp választja el. */
  private hely(): number | null {
    const v = this.teljes, elol = this.ut - lepesZ(LEPES), koz = RES * v * GYORSUL, tol = elol + (ESIK + RAADAS) * v * GYORSUL;
    const elozo = this.sorok.filter((s) => s.s <= tol).at(-1), utana = this.sorok.filter((s) => s.s > tol);
    let a = Math.max(tol, elozo ? elozo.s + koz : tol);
    for (const u of utana) { if (a + koz <= u.s) return a; a = Math.max(a, u.s + koz); }
    // A sor végére mindig elfér: a következő akadály majd utána jön.
    if (a > elol + (ELORE + 1) * v) return null;
    this.kovetkezo = Math.max(this.kovetkezo, a + koz);
    return a;
  }

  private fut(slot: number, dt: number, elbukott: Set<number>): void {
    const a = this.arena.actors[slot], f = this.futo[slot], x = a.x, y = a.y, z = a.z;
    f.botlik = Math.max(0, f.botlik - dt); f.ved = Math.max(0, f.ved - dt);
    if (this.phase === 'fut') f.elony += this.lepes[slot] * dt;
    f.kor += dt;
    if (f.kor > PUFFER && f.ugrik === null) f.kert = null;
    if (f.kert === 'jump' && f.kor > PUFFER) f.kert = null;
    if (f.ugrik !== null) {
      f.ugrik += dt;
      if (f.ugrik >= UGRAS) { f.ugrik = null; this.arena.emit({ type: 'land', slot }); }
    }
    this.mozdul(slot);
    f.csusz = Math.max(0, f.csusz - dt);
    // Hátra gyorsan csúszik, előre lassan küzdi vissza magát.
    const cel = lepesZ(this.lepes[slot]), seb = f.z < cel ? 7 : f.ved > 0 ? 4 : 2;
    f.z += Math.max(-seb * dt, Math.min(seb * dt, cel - f.z));
    const k = f.ugrik === null ? 0 : f.ugrik / UGRAS;
    a.x += (this.x(slot) - a.x) * Math.min(1, dt * 6);
    a.z = f.z; a.y = 4 * MAGAS * k * (1 - k);
    a.vx = (a.x - x) / dt; a.vy = (a.y - y) / dt; a.vz = (a.z - z) / dt;
    a.grounded = f.ugrik === null;
    // Előbb a kamera felé néznek, a hullámra; amikor meglátják, megfordulnak és futnak.
    a.angle = this.phase === 'be' ? Math.PI * smooth((this.t - TIMING.be + 0.95) / 0.35) : this.phase === 'vege' ? Math.PI * (1 - smooth((this.t - this.vegeAt - 0.4) / 0.6)) : Math.PI;
    if (this.phase !== 'fut') return;
    for (const s of this.sorok) {
      const d = this.ut - a.z - s.s; // Pozitív, ha már túl van rajta.
      if (s.id <= f.volt || d < -VASTAG) continue;
      if (f.ved > 0) { f.volt = s.id; continue; }
      if (this.magas(s, slot) ? f.csusz <= 0 : a.y < KELL) {
        f.volt = s.id; f.tiszta = 0; f.botlik = TIMING.botlik; f.ugrik = null; f.csusz = 0; f.kert = null;
        elbukott.add(slot);
        this.arena.emit({ type: 'hit', slot, cue: 'pukk', ...(s.by >= 0 && s.by !== slot ? { by: s.by } : {}) });
        if (s.by >= 0) this.vissza.set(slot, s.by);
      } else if (d > VASTAG) {
        f.volt = s.id;
        if (++f.tiszta >= VISSZA) { f.tiszta = 0; if (this.lepes[slot] < LEPES) { this.lepes[slot]++; this.arena.emit({ type: 'safe', slot, cue: 'pont' }); } }
      }
      break;
    }
  }

  /** Az egy lépésben elbukottak egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(elbukott: Set<number>): void {
    for (const i of elbukott) this.lepes[i]--;
    // Aki az utolsó lépését vette el valakinek, az jön a helyére: a futók száma nem nő, a párbajból így lehet még fordulat.
    const jon = new Set([...this.vissza].filter(([ki, by]) => !this.lepes[ki] && this.parked(by) && !elbukott.has(by) && this.arena.playing(by)).map(([, by]) => by));
    this.vissza.clear();
    // Ha az utolsók egyszerre buktak el, mind a hullám szélén maradnak.
    if (!this.bent.length && !jon.size) for (const i of elbukott) this.lepes[i] = 1;
    for (const i of elbukott) if (!this.lepes[i]) {
      const a = this.arena.actors[i];
      // Ha ketten ugyanakkor esnek ki, az a jobb, aki addig messzebb járt a hullámtól.
      this.kiesett[i] = this.t + this.elony(i) * 1e-3;
      Object.assign(this.futo[i], { ki: 0, honnan: { y: a.y, z: a.z } });
      this.arena.emit({ type: 'out', slot: i, cue: 'loccs' });
    }
    for (const i of jon) this.visszater(i);
    if (this.bent.length > 1 && this.t < LEGVEG) return;
    // Az időkorlátnál az a jobb, aki messzebb van a hullámtól, aztán aki eddig is messzebb járt tőle.
    for (const i of this.bent) this.kiesett[i] = 1000 + 100 * this.lepes[i] + this.elony(i);
    this.phase = 'vege';
    this.vegeAt = this.t;
    for (const s of this.sorok) s.esik = 0;
  }

  /** Kiugrik a hullámból, és egy lépéssel fut tovább. */
  private visszater(slot: number): void {
    this.lepes[slot] = 1; this.kiesett[slot] = Infinity; this.kert[slot] = 0;
    Object.assign(this.futo[slot], { ugrik: 0, csusz: 0, kert: null, kor: 9, tiszta: 0, botlik: 0, z: this.arena.actors[slot].z, ved: VEDETT });
    this.arena.emit({ type: 'safe', slot, cue: 'pont' });
  }

  /** Akit elnyelt, a hullám taraján úszik, a kamera felé fordulva. */
  private uszik(slot: number, dt: number): void {
    const f = this.futo[slot], a = this.arena.actors[slot], x = a.x, z = a.z;
    f.ki += dt;
    const k = clamp01(f.ki / TIMING.elnyel);
    a.x += (this.x(slot) * 0.8 - a.x) * Math.min(1, dt * 4);
    a.z = f.honnan.z + (HULLAM_Z - f.honnan.z) * smooth(k);
    a.y = f.honnan.y * (1 - k) + 6 * k * (1 - k) - 0.2 * k;
    a.angle = Math.PI * (1 - smooth(k));
    a.vx = (a.x - x) / dt; a.vz = (a.z - z) / dt; a.vy = 0;
    a.grounded = k >= 1;
  }
}
/** A távok a kirakás pillanatának sebességéből jönnek; ennyivel lehet gyorsabb, mire odaérnek. */
const GYORSUL = 1.07;
