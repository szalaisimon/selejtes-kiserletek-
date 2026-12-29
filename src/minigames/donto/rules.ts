import type { Level } from '../../game/level.ts';
import type { Controls } from '../../shared/modes.ts';
import type { Action, Effect } from '../../shared/protocol.ts';
import { award, beaten, clamp01, hiba, lassu, smooth } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { Bemutato, type Lecke } from './bemutato.ts';
import { ATLAG, Fej, type Palya, type Ugyesseg } from './bot.ts';
import { alatta, CSAP, DARAB_Y, DARABFAJTA, ERKELY, FELIRAT, GEPEK, HALF_X, HALF_Z, KAR_ALL, MAXELET, OSZLOP, RES, SOR, type Csik, type Darab, type DontoState, type Gep } from './state.ts';

export const TIMING = { be: 1.2, vege: 3, csend: 0.7, vedett: 1.5, repul: 0.9 };
/** A legrövidebb figyelmeztetés bármelyik veszély előtt. */
export const JELZES = 1.1;
/** Bemelegítés: előbb csak a szalag, aztán a három gép egyenként, nyugodt tempóban. */
const LECKEK: readonly Lecke[] = [
  { id: 'mozgas', cim: 'A SZALAG VISZ', mit: 'Balra a daráló! Fuss ellene, és próbáld ki az UGRÁST!', mp: 7 },
  { id: 'pres', cim: 'PRÉS', mit: 'Fuss ki a sötét mezőkből, mielőtt lecsap!', mp: 6.2 },
  { id: 'kar', cim: 'KAR', mit: 'Várd meg, amíg odaér, és ugord át!', mp: 5.8 },
  { id: 'trutyi', cim: 'TRUTYI', mit: 'Állj be a résbe, vagy ugord át!', mp: 6.6 },
];
/** Ennyi ideig megy a próba a bemelegítés után. */
const PROBA = 15;
/** A hajrában nincs több gyógyulás. */
export const HAJRA = 64;
/** Eddig egyenletesen gyorsul a szalag, innen egyre jobban: ez zárja le a meccset, nem a gépek özöne. */
const GYORSUL = 44;
/** Ennél balra kapja el a daráló. */
const DARALO = -7.5;
/** A kar és a trutyi fölött ilyen magasan kell lenni, és a kar ilyen közelről üt. */
const KAR_MAGAS = 0.75, KAR_ER = 0.6, CSIK_MAGAS = 0.3;
/** Négy élet a rendes. Darabonként ennyivel fürgébb, aki könnyebb, és ennyivel lassabb, aki nehezebb: kilenccel 9%-kal, így a sok élet előny, de nem kényelmes. */
const KONNYU = 0.045, NEHEZ = 0.018;
export const furge = (elet: number) => 1 + (elet < 4 ? KONNYU : NEHEZ) * (4 - elet);
/** A letépett darab: ennyi idő után kapható el, ilyen közelről, és ennyi fér a szalagra. */
export const DARAB = { eres: 0.55, kez: 1.15, max: 8 };
/** A présfej széléhez ennyire közel már majdnem telibe kapta. */
const HAJSZAL = 0.4;
const PADLO: Level = { killY: -99, blocks: [{ shape: 'box', x: 0, z: 0, w: 60, d: 60, top: 0, height: 1 }] };

/** A döntő: mindenki a szalagon, annyi élettel, amennyit gyűjtött. Az utolsó talpon maradó nyer. */
export class Donto implements Rules<DontoState>, Palya {
  /** Amíg fut, a meccs órája áll. */
  readonly bemutato = new Bemutato(LECKEK);
  private phase: DontoState['phase'] = 'be';
  private t = 0;
  readonly lives: number[];
  private readonly ved: number[];
  /** Mikor esett ki. `Infinity`: még bent van, `null`: nem játszik. */
  private readonly ki: (number | null)[];
  private readonly ules: ({ x: number; t: number; from: { x: number; y: number; z: number } } | null)[];
  private readonly pressed: number[];
  private readonly fej: Fej[];
  private readonly rajt: { x: number; z: number; angle: number }[];
  pres: DontoState['pres'] = null;
  kar: DontoState['kar'] = { x: KAR_ALL, v: 0, ir: -1, k: null };
  trutyi: DontoState['trutyi'] = null;
  readonly no = { pres: 0, kar: 0, trutyi: 0 };
  /** Ennyiszer jön még ugyanaz a gép egymás után. */
  private ujra = { pres: 0, kar: 0 };
  private hanyadik = 0;
  private kovetkezo = 0;
  private lap: [Gep, Gep] = ['pres', 'kar'];
  private paid = false;
  private win: number[] = [];
  private readonly votes: number[];
  private restart = 0;
  private get voting(): boolean { return this.phase === 'megy' && this.hanyadik >= GEPEK.length; }
  darabok: (Darab & { vx: number; vy: number; vz: number; t: number })[] = [];
  private darabId = 0;

  constructor(private readonly arena: Arena, ugyes: Ugyesseg = ATLAG) {
    const { actors, playing, rng } = arena, order = rng.shuffle(actors.map((_, i) => i).filter(playing));
    this.votes = actors.map(() => -1);
    this.lives = actors.map((_, i) => (playing(i) ? Math.max(1, Math.min(MAXELET, Math.round(arena.lives(i)) || 1)) : -1));
    this.ved = actors.map(() => 0);
    this.ki = actors.map((_, i) => (playing(i) ? Infinity : null));
    this.ules = actors.map(() => null);
    this.pressed = actors.map(() => 9);
    this.fej = actors.map((_, i) => new Fej(arena, i, { react: ugyes.react * lassu(arena, i), slip: ugyes.slip * hiba(arena, i), daze: ugyes.daze * hiba(arena, i) }));
    // Két lépcsős sorban állnak, senki sincs közelebb a darálóhoz fél lépésnél többel.
    this.rajt = actors.map((_, i) => { const k = order.indexOf(i); return { x: 0.6 + (k - (order.length - 1) / 2) * 2.45, z: k % 2 ? 1.65 : -1.65, angle: 0 }; });
  }

  get done(): boolean { return this.phase === 'vege' && this.t - this.vegeAt >= TIMING.vege; }
  private vegeAt = 0;
  get count(): number | null { return this.bemutato.count; }
  /** Számít, ha eltalálnak: a bemelegítésben is látszik és lök, csak életet nem visz. */
  private get uthet(): boolean { return this.phase === 'megy' || this.bemutato.fut; }
  get tension(): number | null {
    if (this.phase === 'vege') return this.t - this.vegeAt < TIMING.csend ? null : 0.1;
    return this.phase === 'be' ? 0.3 : Math.min(1, 0.4 + 0.45 * this.tempo + (this.bent.length === 2 ? 0.15 : 0));
  }
  /** 0 az elején, 1 az utolsó harmadban. */
  get tempo(): number { return clamp01((this.t - 12) / 40); }
  /** Lassan gyorsul, a végén egyre jobban, végül senki sem fut el előle. */
  get szalag(): number { return this.bemutato.fut ? (this.bemutato.lecke?.id === 'mozgas' ? 0.9 * smooth(this.bemutato.ota / 2) : 0.9) : this.fek * (1 + 1.4 * clamp01(this.t / GYORSUL) + (Math.max(0, this.t - this.restart - GYORSUL) / 21) ** 2); }
  /** Ha megvan a győztes, a szalag leáll. */
  private get fek(): number { return this.phase === 'vege' ? 1 - smooth((this.t - this.vegeAt) / 0.6) : 1; }
  private get bent(): number[] { return this.lives.flatMap((n, i) => (n > 0 ? [i] : [])); }

  /** Aki menet közben veszi át egy bot helyét, az egy pillanatig védett. */
  spawn(slot: number): { x: number; z: number; angle: number } { if (this.phase === 'megy') this.ved[slot] = TIMING.vedett; return this.rajt[slot]; }
  parked(slot: number): boolean { return this.lives[slot] === 0; }
  controls(slot: number): Controls | null {
    if (!this.parked(slot)) return null;
    return { stick: false, vote: this.voting, buttons: this.voting ? this.lap.map((g, i) => ({
      action: i === 0 ? 'left' : 'right', label: FELIRAT[g], on: this.votes[slot] === i,
    })) : [] };
  }

  press(slot: number, action: Action): void {
    if (this.parked(slot) && this.voting && (action === 'left' || action === 'right')) {
      this.votes[slot] = action === 'left' ? 0 : 1;
      return;
    }
    if (action !== 'jump' || this.lives[slot] < 1) return;
    this.pressed[slot] = 0;
    this.arena.actors[slot].jump();
  }
  /** Minden koppintás teljes ugrás: a gomb gyors elengedése nem vágja félbe. */
  release(slot: number, action: Action): void {
    const a = this.arena.actors[slot];
    if (action === 'jump' && this.lives[slot] > 0 && (a.vy > 0 || this.pressed[slot] < 0.12)) a.jump();
  }

  bot(slot: number, dt: number): void {
    if (this.parked(slot) || this.phase === 'vege') { this.arena.steer(slot, 0, 0); return; }
    if (this.lives[slot] > 0 && this.fej[slot].step(this, dt)) this.arena.actors[slot].jump();
  }

  /** A bemelegítés egy lépése: minden leckében csak a saját gépe megy, a prés kétszer is. */
  private tanit(dt: number): void {
    const { uj, vege } = this.bemutato.lep(dt), { lecke, ota } = this.bemutato;
    if (uj || !lecke || vege) {
      this.pres = this.trutyi = null;
      this.kar = { x: KAR_ALL * Math.sign(this.kar.x), v: 0, ir: -Math.sign(this.kar.x), k: null };
      this.lecke = 0;
      if (uj) this.szol('ding');
    }
    const gep = lecke?.id;
    if (!gep || gep === 'mozgas') return;
    if ((!this.lecke && ota > 0.5) || (this.lecke === 1 && gep === 'pres' && ota > 3.3)) { this.lecke++; this.indit(gep as Gep); }
  }
  /** Hányszor indult már a mostani lecke gépe. */
  private lecke = 0;

  step(dt: number): void {
    const { arena } = this;
    if (this.bemutato.fut) this.tanit(dt); else this.bemutato.lep(dt);
    if (!this.bemutato.fut) this.t += dt;
    arena.actors.forEach((_, i) => {
      this.pressed[i] += dt;
      this.ved[i] = Math.max(0, this.ved[i] - dt);
      if (this.lives[i] >= 0 && !arena.playing(i)) { this.lives[i] = -1; this.ki[i] = null; this.ules[i] = null; }
      // Aki menet közben csatlakozik, a kiesettek közé kerül.
      else if (this.lives[i] < 0 && arena.playing(i)) { this.lives[i] = 0; this.ki[i] = 0; this.leul(i); }
    });
    const talalt = new Set<number>();
    this.mozog(dt, talalt);
    if (this.phase === 'be' && !this.bemutato.fut && this.t >= TIMING.be) this.phase = 'megy';
    if (this.phase === 'megy') {
      if (this.t >= HAJRA && this.t - dt < HAJRA) { this.darabok.length = 0; this.szol('ding'); }
      this.utemez(dt);
    }
    this.gepek(dt, talalt);
    this.elkap(dt);
    if (this.phase === 'megy') this.levon(talalt); else for (const i of talalt) this.ved[i] = TIMING.vedett;
    if (this.phase === 'vege' && !this.paid && this.t - this.vegeAt >= TIMING.csend) { this.paid = true; award(arena, beaten(this.ki)); }
  }

  state(): DontoState {
    const r = (n: number) => Math.round(n * 100) / 100, { pres, kar, trutyi } = this;
    return {
      kind: 'donto', phase: this.bemutato.fut && (this.bemutato.lecke?.id !== 'mozgas' || this.bemutato.ota > 1.6) ? 'megy' : this.phase, t: r(this.t), lives: this.lives, win: this.win, ved: this.ved.map(r), szalag: r(this.szalag),
      pres: pres && { m: pres.m, k: r(pres.k), warn: r(pres.warn) },
      kar: { x: r(kar.x), v: r(kar.v), ir: kar.ir, k: kar.k === null ? null : r(kar.k) },
      trutyi: trutyi && { k: r(trutyi.k), v: r(trutyi.v), csik: trutyi.csik.map((c) => ({ x: r(c.x), w: r(c.w), res: r(c.res) })) },
      darabok: this.darabok.map((d) => ({ id: d.id, slot: d.slot, mi: d.mi, x: r(d.x), y: r(d.y), z: r(d.z) })),
      lap: this.lap, szavazat: [...this.votes], voting: this.voting, rush: this.t >= HAJRA, bemutato: this.bemutato.allapot(),
    };
  }

  /** Futás, ugrás és a szalag. A szalag a levegőben lévőt is viszi, így a folytonos ugrálás nem menekülés. */
  private mozog(dt: number, talalt: Set<number>): void {
    const { arena, szalag } = this;
    arena.actors.forEach((a, i) => {
      if (this.lives[i] < 0) return;
      if (this.lives[i] === 0) { this.erkely(i, dt); return; }
      const viszi = this.elozo;
      a.vx += viszi;
      // Akiről már sok minden lerepült, az könnyebb: kicsit fürgébb és magasabbra ugrik. Így a lemaradónak is van esélye.
      a.mods.speed = furge(this.lives[i]);
      a.mods.jump = (1 + a.mods.speed) / 2;
      if (this.phase === 'vege') a.move(0, 0);
      a.step(dt, PADLO);
      for (const e of a.drainEvents()) arena.emit({ type: e, slot: i });
      if (!a.wishX && !a.wishZ && a.grounded) a.angle *= Math.exp(-6 * dt); // Álltában a kamera felé fordul.
      a.x = Math.min(HALF_X - 0.36, a.x - szalag * dt);
      a.z = Math.max(-HALF_Z + 0.36, Math.min(HALF_Z - 0.36, a.z));
      if (a.x < DARALO) {
        a.x = DARALO;
        if (this.uthet) { if (!this.ved[i]) { talalt.add(i); this.zuhan(i, 'pukk'); } a.knock(13, 12, -a.z * 0.8, 0.5, 0, 0); }
      }
      a.vx -= szalag;
    });
    this.elozo = szalag;
    this.szet(dt);
  }
  /** A szalag sebessége az előző lépésben: a figurák sebességében benne van, mert a kijelző abból becsül előre. */
  private elozo = 0;

  /** Akik egymásban állnak, lassan szétcsúsznak, de a prés alá senkit sem tol be a tömeg. */
  private szet(dt: number): void {
    const b = this.bent, { actors } = this.arena, m = this.pres && this.pres.k > 0 ? this.pres.m : 0;
    const tol = (a: { x: number; z: number }, x: number, z: number) => {
      z = Math.max(-HALF_Z + 0.36, Math.min(HALF_Z - 0.36, z));
      if (m && alatta(m, x, z, 0) && !alatta(m, a.x, a.z, 0)) return;
      a.x = Math.min(HALF_X - 0.36, x); a.z = z;
    };
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = actors[b[i]], q = actors[b[j]], dx = q.x - p.x || 0.01, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d >= 1.6 * p.mods.size || Math.abs(p.y - q.y) > 1) continue;
      const k = 1.8 * dt / d;
      tol(p, p.x - dx * k, p.z - dz * k); tol(q, q.x + dx * k, q.z + dz * k);
    }
  }

  private utemez(dt: number): void {
    this.kovetkezo -= dt;
    const megy = this.megy, elso = this.hanyadik < 4 || this.t < 22;
    if (this.kovetkezo > 0 || megy.length > (elso ? 0 : 1) || (!elso && this.lap.some((g) => megy.includes(g)))) return;
    let gep: Gep = GEPEK[this.hanyadik];
    if (this.hanyadik >= GEPEK.length) {
      const balance = this.votes.reduce((sum, v, i) => sum + (this.parked(i) && v >= 0 ? (v ? 1 : -1) : 0), 0);
      gep = balance === 0 ? this.arena.rng.pick(this.lap) : this.lap[balance > 0 ? 1 : 0];
      this.votes.fill(-1);
    }
    this.indit(gep);
    this.hanyadik++;
    if (this.hanyadik > GEPEK.length) {
      this.lap = GEPEK.filter((g) => g !== gep) as [Gep, Gep];
    }
    this.kovetkezo = elso ? 1.5 : 3.1 - 1.7 * this.tempo;
  }
  private get megy(): Gep[] {
    return GEPEK.filter((g) => (g === 'pres' ? this.pres : g === 'trutyi' ? this.trutyi : this.kar.v || this.kar.k !== null));
  }

  private indit(gep: Gep): void {
    const { rng } = this.arena, { tempo } = this;
    if (gep === 'pres') { this.ujra.pres = tempo > 0.45 && rng.chance(0.55) ? 1 : 0; this.celoz(); }
    else if (gep === 'kar') { this.ujra.kar = tempo > 0.3 && rng.chance(0.5) ? 1 : 0; this.lendul(); }
    else {
      const n = tempo > 0.2 && rng.chance(0.4 + 0.4 * tempo) ? 2 : 1, w = 1.3 + tempo, csik: Csik[] = [];
      // A rés a szalag szélén van, vagy középtájt: vékony csücsök sosem marad mellette.
      const szele = HALF_Z - RES, uj = () => (rng.chance(0.6) ? (rng.chance(0.5) ? szele : -szele) : rng.range(-0.7, 0.7));
      let res = uj();
      for (let k = 0; k < n; k++) {
        csik.push({ x: HALF_X + 1.2 + w / 2 + k * 6, w, res });
        const volt = res;
        while (Math.abs(res - volt) < 1.2) res = uj();
      }
      this.trutyi = { k: Math.max(JELZES, 1.6 - 0.4 * tempo), v: 4.6 + 3.3 * tempo, csik };
      this.no.trutyi++;
      this.szol('puki');
    }
  }
  /** A prés mezői. Nem céloz senkire, és minden mezőnek van biztos szomszédja. */
  private celoz(): void {
    const { rng } = this.arena, { tempo } = this, all = Array.from({ length: OSZLOP * SOR }, (_, n) => n), warn = Math.max(JELZES, 2 - 0.75 * tempo);
    let m = 0, left = Math.round(3 + 4.4 * tempo + rng.next() * 0.6);
    for (const n of rng.shuffle(all)) {
      if (!left) break;
      const next = m | 1 << n;
      if (all.every((a) => all.some((b) => !(next >> b & 1) && szomszed(a, b)))) { m = next; left--; }
    }
    this.pres = { m, k: warn, warn };
    this.no.pres++;
    this.szol('tikk');
  }
  private lendul(): void {
    this.kar = { x: this.kar.x, v: 0, ir: -Math.sign(this.kar.x), k: Math.max(JELZES, 1.6 - 0.45 * this.tempo) };
    this.no.kar++;
    this.szol('tikk');
  }

  private gepek(dt: number, talalt: Set<number>): void {
    const { arena, pres, kar, trutyi } = this, { actors } = arena, el = this.bent.filter((i) => this.uthet && !this.ved[i] && !talalt.has(i));
    if (pres) {
      const before = pres.k;
      pres.k -= dt;
      if (before > 0 && pres.k <= 0) {
        this.szol('puff');
        for (const i of el) if (alatta(pres.m, actors[i].x, actors[i].z)) { talalt.add(i); actors[i].stun = 0.65; actors[i].y = 0; actors[i].vx = actors[i].vy = actors[i].vz = 0; this.zuhan(i, 'pukk'); }
        // Hajszálon múlt: a fej mellette csapott le. A kijelző megmutatja.
        if (this.uthet) for (const i of el) if (!talalt.has(i) && actors[i].y < 0.5 && alatta(pres.m, actors[i].x, actors[i].z, -HAJSZAL)) arena.emit({ type: 'safe', slot: i, cue: 'hopp' });
      }
      if (pres.k < -(CSAP.lent + CSAP.fel)) { this.pres = null; if (this.ujra.pres-- > 0 && this.phase === 'megy') this.celoz(); }
    }
    if (kar.k !== null) {
      kar.k -= dt;
      if (kar.k <= 0) { kar.k = null; kar.v = kar.ir * (6.3 + 4.9 * this.tempo); this.szol('suhan'); }
    } else if (kar.v) {
      const x = kar.x;
      kar.x += kar.v * dt;
      for (const i of el) {
        const a = actors[i];
        if (a.y > KAR_MAGAS || talalt.has(i) || a.x < Math.min(x, kar.x) - KAR_ER || a.x > Math.max(x, kar.x) + KAR_ER) continue;
        talalt.add(i);
        this.zuhan(i, 'pukk');
        a.knock(Math.sign(kar.v) * 5, 11, 0, 0.45, 0, 0);
      }
      if (Math.abs(kar.x) >= KAR_ALL && Math.sign(kar.x) === kar.ir) { this.kar = { x: KAR_ALL * kar.ir, v: 0, ir: -kar.ir, k: null }; if (this.ujra.kar-- > 0 && this.phase === 'megy') this.lendul(); }
    }
    if (trutyi) {
      if (trutyi.k > 0) trutyi.k -= dt;
      else {
        for (const c of trutyi.csik) {
          c.x -= trutyi.v * dt;
          for (const i of el) {
            const a = actors[i];
            if (a.y > CSIK_MAGAS || talalt.has(i) || Math.abs(a.x - c.x) > c.w / 2 || Math.abs(a.z - c.res) < RES - 0.15) continue;
            talalt.add(i);
            this.zuhan(i, 'puki');
            a.knock(-4, 7, 0, 0.45, 0, 0);
          }
        }
        if (trutyi.csik.every((c) => c.x < -HALF_X - 1.5)) this.trutyi = null;
      }
    }
  }

  private szol(cue: Effect): void { this.arena.emit({ type: 'cue', slot: -1, cue }); }
  private zuhan(slot: number, cue: Effect): void { if (this.uthet) this.arena.emit({ type: 'hit', slot, cue }); }

  /** A letépett darabok a daráló felé repülnek, a szalag viszi őket tovább. Aki odaér, azé az élet; ha ketten érnek oda, a közelebbié. */
  private elkap(dt: number): void {
    const { actors } = this.arena;
    for (const d of this.darabok) {
      d.t += dt;
      d.vy -= 34 * dt;
      d.x += (d.y > DARAB_Y ? d.vx : -this.szalag) * dt; d.z += d.vz * dt; d.y += d.vy * dt;
      if (d.y <= DARAB_Y) { d.y = DARAB_Y; d.vy = d.vz = 0; }
      if (d.t < DARAB.eres || this.phase !== 'megy') continue;
      const tav = (i: number) => Math.hypot(actors[i].x - d.x, actors[i].z - d.z);
      const ki = this.bent.filter((i) => this.lives[i] < MAXELET && actors[i].stun <= 0 && tav(i) < DARAB.kez && Math.abs(actors[i].y - d.y) < 1.6).sort((a, b) => tav(a) - tav(b))[0];
      if (ki === undefined) continue;
      d.t = -1;
      this.lives[ki]++;
      this.arena.emit({ type: 'score', slot: ki, points: 1, cue: 'pont' }); // A kijelző ettől ír ki egy +1-et a feje fölé.
    }
    this.darabok = this.darabok.filter((d) => d.t >= 0 && d.x > -HALF_X - 0.3);
  }
  private letep(slot: number): void {
    if (this.t >= HAJRA || this.darabok.length >= DARAB.max) return;
    const { rng, actors } = this.arena, a = actors[slot], y = a.y + 1.4, vy = 12, ido = (vy + Math.sqrt(vy * vy + 68 * (y - DARAB_Y))) / 34;
    const x = Math.max(-6.4 - 0.8 * this.tempo, a.x - rng.range(4, 8) - 2 * this.tempo), z = Math.max(-HALF_Z + 0.6, Math.min(HALF_Z - 0.6, -Math.sign(a.z || 1) * rng.range(0.2, 2.6)));
    this.darabok.push({ id: this.darabId++, slot, mi: this.lives[slot] % DARABFAJTA, x: a.x, y, z: a.z, vx: (x - a.x) / ido, vy, vz: (z - a.z) / ido, t: 0 });
  }

  /** Az egy lépésben ért találatok egyszerre számítanak, így a sorrend senkinek sem előny. */
  private levon(talalt: Set<number>): void {
    for (const i of talalt) { if (!this.arena.practice) this.lives[i]--; this.ved[i] = TIMING.vedett; this.fej[i].zavar = 5; }
    // Próba alatt a találat és a védettség érezhető, de mindenki végig gyakorolhat.
    if (this.arena.practice) {
      if (this.t >= PROBA) { this.phase = 'vege'; this.vegeAt = this.t; }
      return;
    }
    // Egyidejű utolsó találatnál minden érintett kap még egy esélyt.
    // Ha a szalag már legyőzhetetlen, újra nekifuthatnak az utolsó életükkel.
    if (talalt.size && !this.bent.length) {
      for (const i of talalt) this.lives[i] = 1;
      if (this.t >= HAJRA) {
        this.restart = this.t - GYORSUL;
        for (const i of talalt) {
          const a = this.arena.actors[i];
          a.place(this.rajt[i].x, 0, this.rajt[i].z);
          a.vx = -this.elozo;
        }
      }
      return;
    }
    for (const i of talalt) {
      this.letep(i);
      if (this.lives[i] > 0) continue;
      this.ki[i] = this.t;
      this.leul(i);
      this.arena.emit({ type: 'out', slot: i, cue: 'ki' });
    }
    const survivors = this.bent;
    if (survivors.length === 1) {
      this.win = survivors;
      // A még csak jelzett veszélyek ne csapjanak le az ünneplés közben.
      if (this.pres && this.pres.k > 0) this.pres = null;
      this.kar.k = null;
      if (this.trutyi && this.trutyi.k > 0) this.trutyi = null;
      this.phase = 'vege';
      this.vegeAt = this.t;
    }
  }

  /** Egy szabad hely az erkélyen, a legközelebbi. */
  private leul(slot: number): void {
    const a = this.arena.actors[slot], x = ERKELY.x.filter((s) => !this.ules.some((u) => u?.x === s)).sort((p, q) => Math.abs(p - a.x) - Math.abs(q - a.x))[0] ?? 0;
    this.ules[slot] = { x, t: 0, from: { x: a.x, y: a.y, z: a.z } };
    a.stun = 0;
  }
  private erkely(slot: number, dt: number): void {
    const u = this.ules[slot], a = this.arena.actors[slot];
    if (!u) return;
    const x = a.x, z = a.z, was = u.t;
    u.t += dt;
    const k = clamp01(u.t / TIMING.repul), s = smooth(k);
    a.x = u.from.x + (u.x - u.from.x) * s;
    a.z = u.from.z + (ERKELY.z - u.from.z) * s;
    a.y = u.from.y + (ERKELY.y - u.from.y) * k + 4 * k * (1 - k) * 4;
    a.vx = (a.x - x) / dt; a.vz = (a.z - z) / dt; a.vy = 0;
    a.angle = k < 1 ? a.angle + 9 * dt : 0;
    a.grounded = k >= 1;
    if (was < TIMING.repul && k >= 1) this.arena.emit({ type: 'land', slot, cue: 'puff' });
  }
}

/** Ugyanaz a mező, vagy oldalról, sarokról érintkeznek. */
const szomszed = (a: number, b: number) => Math.abs(a % OSZLOP - b % OSZLOP) <= 1;
