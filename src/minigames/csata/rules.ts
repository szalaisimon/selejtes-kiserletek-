import type { Controls } from '../../shared/modes.ts';
import type { Action } from '../../shared/protocol.ts';
import { clamp01, smooth, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import {
  celpont, EG, FELVONASOK, gerinc, HAJO, hajo, hajohely, IDO, ijhely, ijirany, irany, iv, IZULET, MEGY, PROBA, SUGAR_PONT, toltes, VAR, varhely,
  type Csapat, type CsataState, type Denever, type Felvonas, type Goly, type Harcos, type Labda, type Szakasz,
} from './state.ts';

const AGYU: Controls = { stick: false, buttons: [{ action: 'hold', label: 'TÖLTSD!' }] };
const IJ: Controls = { stick: true, buttons: [] };
const KARD: Controls = { stick: false, buttons: [{ action: 'tap', label: 'ÜSD!' }] };
const SUGAR: Controls = { stick: false, buttons: [{ action: 'tap', label: 'NYOMD!' }] };
/** Átvezető jelenetben nincs mit nyomni. */
const NEZD: Controls = { stick: false, buttons: [] };

/** Egy harcos fejében: ami csak a szabályé. */
interface Elme { h: Harcos; tolt: number; var: number; tett: number; huz: { x: number; z: number } | null; gep: number; cel: number; terv: number }
interface Loves extends Goly { x0: number; y0: number; x1: number; y1: number; u: number }
interface Repulo extends Denever { t: number; seb: number; alap: number; hull: number; f0: number }
/** Mennyit bír egy hajó, illetve egy torony, a csapat létszáma szerint. Kimérve: közepes gépekkel nagyjából a felvonás végére dől el. */
const HAJOFAL = [0, 20, 36, 46], TORONYFAL = [0, 38, 58, 78], SARKANY_ELET = 15;
const kerek = (n: number) => Math.round(n * 1000) / 1000;

/**
 * A játszma közepén álló nagy csata: két legénység három felvonásban, mindig más fegyverrel.
 * Egyszerre mindig csak egy mozdulat kell hozzá. Minden felvonást látványos lezárás követ, a végén mindenki együtt dönti le a királyt.
 */
export class Csata implements Rules<CsataState> {
  private readonly hadak: Elme[] = [];
  private readonly letszam: [number, number] = [0, 0];
  private fel: Felvonas = 1;
  private sz: Szakasz;
  private t = 0;
  private hossz: number;
  private ora = 0;
  private allas: [number, number] = [1, 1];
  private readonly pont: [number, number] = [0, 0];
  private nyer: Csapat | -1 | null = null;
  private hordo: [number | null, number | null] = [-2.8, 2.8];
  private readonly hordoVar: [number, number] = [0, 0];
  private golyok: Loves[] = [];
  private denever: Repulo[] = [];
  private jon = 0.4;
  private sarkany: { hp: number; max: number; o: number; b: 1 | -1 } | null = null;
  private volt = false;
  private labdak: (Labda & { rontott: boolean })[] = [];
  private utem = 1.2;
  private kor = 0;
  private sugar = 0.35;
  private readonly nyomas: [number, number] = [0, 0];
  /** Ki nyomta utoljára: egyenlő nyomásnál ő billenti át. */
  private utolso: Csapat | -1 = -1;
  private hos: number | null = null;
  private id = 0;
  private lovesek = 0;
  done = false;

  constructor(private readonly arena: Arena) {
    const slots = arena.rng.shuffle(arena.actors.map((_, i) => i).filter(arena.playing));
    slots.forEach((s, n) => this.ujonc(s, (n % 2) as Csapat));
    this.kiegyenlit();
    this.sz = arena.practice ? 'cim' : 'vs';
    this.hossz = arena.practice ? PROBA.cim : IDO.vs;
  }

  // --- Legénység ---
  private ujonc(ki: number, cs: Csapat): void {
    this.hadak.push({ h: { ki, cs, h: this.letszam[cs]++, c: null, k: 0, sor: 0 }, tolt: 0, var: 0, tett: 0, huz: null, gep: this.arena.rng.range(0.2, 0.9), cel: 0, terv: 0 });
  }
  /** Páratlan létszámnál zsoldos áll be a kisebb csapatba. */
  private kiegyenlit(): void {
    const [a, b] = this.letszam;
    if (a !== b) this.ujonc(-1, a < b ? 0 : 1);
  }
  /** Menet közben érkező: a zsoldos helyére áll, vagy új párt kap. */
  private felall(): void {
    this.arena.actors.forEach((_, i) => {
      if (!this.arena.playing(i) || this.hadak.some((e) => e.h.ki === i)) return;
      const zsoldos = this.hadak.find((e) => e.h.ki < 0);
      if (zsoldos) { zsoldos.h.ki = i; zsoldos.huz = null; zsoldos.h.c = null; return; }
      this.ujonc(i, this.letszam[0] <= this.letszam[1] ? 0 : 1);
      this.kiegyenlit();
    });
  }
  private elme(slot: number): Elme | undefined { return this.hadak.find((e) => e.h.ki === slot); }
  private gepi(e: Elme): boolean { return e.h.ki < 0 || this.arena.isBot(e.h.ki); }

  // --- Irányítás ---
  controls(slot: number): Controls {
    const e = this.elme(slot);
    if (!e) return KARD;
    const c = this.sz === 'vs' || this.sz === 'robban' || this.sz === 'dij' ? NEZD : this.sz === 'sugar' ? SUGAR : this.fel === 1 ? AGYU : this.fel === 2 ? IJ : KARD;
    return { ...c, zaszlo: e.h.cs };
  }
  press(slot: number, action: Action, late = 0): void {
    const e = this.elme(slot);
    if (!e || action !== 'tap') return;
    if (this.sz === 'sugar') this.nyom(e);
    else if (this.sz === 'megy' && this.fel === 3) this.ut(e, late);
  }

  /** Az ágyú oda lő, ahol a célkör az elengedés pillanatában látszott, a wifi késése nem viszi tovább. */
  release(slot: number, action: Action, late = 0): void {
    const e = this.elme(slot);
    if (e && action === 'hold' && this.fel === 1 && e.h.c !== null) { e.tolt = Math.max(0, e.tolt - late); e.h.c = toltes(e.tolt); }
  }
  /** Aki géptől veszi át a helyet, a csapata eddigi pontjait is megkapja. */
  belep(slot: number): void {
    this.felall();
    const e = this.elme(slot);
    if (e && !this.arena.practice) this.arena.score(slot, this.pont[e.h.cs]);
  }

  spawn(i: number) {
    const e = this.elme(i);
    if (!e) return { x: 0, z: -40, angle: 0 };
    if (this.fel === 1) return { x: hajohely(e.h, this.letszam[e.h.cs], this.ora).x, z: 0, angle: irany(e.h.cs) * 1.15 };
    if (this.fel === 2) return { x: ijhely(e.h), z: 0, angle: irany(e.h.cs) * 0.5 };
    return { ...varhely(e.h), angle: Math.PI };
  }

  // --- Lépés ---
  step(dt: number): void {
    if (this.done) return;
    this.felall();
    // A felvonás utolsó pillanata lassítva megy, hogy mindenki lássa.
    const lassu = this.sz === 'vege' && this.t < 1.1 ? 0.35 : 1, d = dt * lassu;
    this.t += dt; this.ora += d;
    for (const e of this.hadak) { e.h.k = Math.max(0, e.h.k - dt); e.var = Math.max(0, e.var - dt); if (this.fel === 3 && e.h.c !== null) e.h.c += dt; if (e.h.ki < 0) this.gepel(e, dt); }
    if (this.fel === 1) this.tenger(d);
    else if (this.fel === 2) this.eg(d);
    else this.var(d);
    if (this.sz === 'sugar') this.tol(dt);
    this.helyez();
    if (this.t >= this.hossz) this.tovabb();
  }

  private most(sz: Szakasz, hossz: number): void { this.sz = sz; this.t = 0; this.hossz = hossz; }
  private tovabb(): void {
    const { practice, emit } = this.arena;
    switch (this.sz) {
      case 'vs': this.most('cim', IDO.cim); this.szol('kurt'); break;
      case 'cim':
        this.most('megy', practice ? PROBA.megy : MEGY[this.fel]);
        emit({ type: 'cue', slot: -1, cue: 'gong' });
        break;
      case 'megy': this.lezar(); break;
      case 'vege':
        if (this.fel === 3) { this.indulSugar(); break; }
        this.felvonas((this.fel + 1) as Felvonas);
        break;
      case 'sugar': this.sugarVege(); break;
      case 'robban': this.most('dij', IDO.dij); break;
      case 'dij': this.done = true; break;
    }
  }
  private felvonas(f: Felvonas): void {
    this.fel = f;
    this.golyok = []; this.denever = []; this.labdak = []; this.sarkany = null;
    this.allas = f === 1 ? [1, 1] : [0, 0];
    this.nyer = null;
    for (const e of this.hadak) { e.cel = 0; e.terv = 0; e.h.c = null; e.h.k = 0; e.h.sor = 0; e.var = 0; e.huz = null; e.tolt = 0; e.gep = this.arena.rng.range(0.2, 0.9); }
    for (const e of this.hadak) if (e.h.ki >= 0) this.arena.hold(e.h.ki, false);
    this.most('cim', this.arena.practice ? PROBA.cim : IDO.cim);
    this.helyez();
    for (const e of this.hadak) if (e.h.ki >= 0) this.arena.revive(e.h.ki);
    this.szol('kurt');
  }
  private szol(cue: 'kurt' | 'agyu' | 'ij' | 'csatt' | 'sugar' | 'bumm' | 'sarkany' | 'gong' | 'loccs' | 'puff' | 'pukk' | 'suhan', slot = -1): void { this.arena.emit({ type: 'cue', slot, cue }); }

  /** Lejárt az idő, vagy eldőlt: kihirdeti a felvonás nyertesét. */
  private lezar(): void {
    if (this.arena.practice) { if (this.fel === 3) this.indulSugar(); else this.felvonas((this.fel + 1) as Felvonas); return; }
    const [a, b] = this.allas, kul = a - b;
    this.nyer = Math.abs(kul) < 1e-6 ? -1 : kul > 0 ? 0 : 1;
    const er = FELVONASOK[this.fel].pont;
    // Döntetlennél a pont továbbszáll a következőre, így a végén mindig van győztes.
    this.tet += er;
    if (this.nyer !== -1) { this.oszt(this.nyer, this.tet); this.tet = 0; }
    for (const e of this.hadak) { e.h.c = null; e.huz = null; }
    this.golyok = []; this.labdak = [];
    if (this.fel === 1 && this.nyer !== -1) this.szol('agyu');
    if (this.fel === 2 && this.nyer !== -1) this.szol('ij');
    if (this.fel === 3) this.szol('bumm');
    this.most('vege', this.fel === 3 ? 3 : IDO.vege);
    this.bummok = 0;
  }
  private bummok = 0;
  /** Ennyi pont vár gazdára. */
  private tet = 0;
  private oszt(cs: Csapat, n: number): void {
    this.pont[cs] += n;
    for (const { h } of this.hadak) if (h.cs === cs && h.ki >= 0) { this.arena.score(h.ki, n); this.arena.emit({ type: 'score', slot: h.ki, points: n, cue: 'pont' }); }
  }
  private talal(e: Elme, sebzes: number, ossz: number): void { e.tett += sebzes / ossz; }

  // --- 1. felvonás ---
  private tenger(dt: number): void {
    if (this.sz === 'vege') {
      // A győztes sortüze: 1.3 mp-nél csapódik be, aztán süllyed.
      if (this.nyer !== -1 && !this.bummok && this.t > 1.5) { this.bummok = 1; this.szol('bumm'); for (const { h } of this.hadak) if (h.cs === 1 - this.nyer! && h.ki >= 0) this.arena.emit({ type: 'hit', slot: h.ki }); }
      if (this.bummok === 1 && this.t > 3) { this.bummok = 2; this.szol('loccs'); }
      return;
    }
    const megy = this.sz === 'megy';
    for (const cs of [0, 1] as const) if (this.hordo[cs] === null && (this.hordoVar[cs] -= dt) <= 0) this.hordo[cs] = this.arena.rng.pick([-2.8, 0, 2.8]);
    for (const e of this.hadak) {
      const { h } = e, tart = h.ki >= 0 ? this.arena.holding(h.ki) : e.cel > 0;
      if (!megy || h.k > 0 || e.var > 0) { if (h.k > 0) { h.c = null; e.tolt = 0; } continue; }
      if (tart) { e.tolt += dt; h.c = toltes(e.tolt); }
      else if (h.c !== null) { if (e.tolt > 0.12) this.elsut(e, h.c); h.c = null; e.tolt = 0; }
    }
    for (const g of [...this.golyok]) {
      g.u += dt / HAJO.ido;
      const p = iv(g.x0, g.y0, g.x1, g.y1, Math.min(1, g.u));
      g.vx = p.x - g.x; g.vy = p.y - g.y; g.x = p.x; g.y = p.y;
      if (g.u < 1) continue;
      this.golyok.splice(this.golyok.indexOf(g), 1);
      this.becsap(g);
    }
  }
  private elsut(e: Elme, c: number): void {
    const { h } = e, p = hajohely(h, this.letszam[h.cs], this.ora), i = irany(h.cs), x1 = celpont(h.cs, c, this.ora + HAJO.ido), cel = hajo(1 - h.cs, this.ora + HAJO.ido);
    const rajta = Math.abs(x1 - cel.x) < HAJO.fel;
    const x0 = p.x + i * 1.25, y0 = p.y + 1.05;
    this.golyok.push({ id: ++this.id, h: this.hadak.indexOf(e), x: x0, y: y0, vx: 0, vy: 0, x0, y0, x1, y1: rajta ? cel.y + 2.9 : 0, u: 0 });
    e.var = 0.55; this.lovesek++;
    this.szol('agyu', h.ki);
  }
  private becsap(g: Loves): void {
    const e = this.hadak[g.h], ellen = (1 - e.h.cs) as Csapat, s = hajo(ellen, this.ora), dx = g.x1 - s.x;
    if (Math.abs(dx) >= HAJO.fel || this.sz !== 'megy') { this.szol('loccs'); e.h.sor = 0; return; }
    const hordo = this.hordo[ellen], nagy = hordo !== null && Math.abs(dx - hordo) < 1, seb = nagy ? 3 : 1, max = HAJOFAL[this.letszam[ellen]] ?? 46;
    if (nagy) { this.hordo[ellen] = null; this.hordoVar[ellen] = 2.6; this.arena.emit({ type: 'boom', slot: e.h.ki, cue: 'bumm' }); e.h.sor++; } else this.szol('puff', e.h.ki);
    this.talal(e, seb, max);
    this.allas[ellen] = Math.max(0, this.allas[ellen] - seb / max);
    for (const o of this.hadak) {
      if (o.h.cs !== ellen || o.h.k > 0 || Math.abs(hajohely(o.h, this.letszam[ellen], this.ora).x - g.x1) > (nagy ? 1.9 : 1.1)) continue;
      o.h.k = nagy ? 1.1 : 0.7;
      if (o.h.ki >= 0) this.arena.emit({ type: 'hit', slot: o.h.ki, by: e.h.ki >= 0 ? e.h.ki : undefined });
    }
    if (!this.allas[ellen] && !this.arena.practice) this.lezar();
    else if (!this.allas[ellen]) this.allas[ellen] = 1;
  }

  // --- 2. felvonás ---
  private eg(dt: number): void {
    const { rng, practice } = this.arena, megy = this.sz === 'megy';
    if (this.sz === 'vege') {
      if (this.sarkany && this.t > 1.5 && !this.bummok) { this.bummok = 1; this.sarkany.hp = 0; this.szol('sarkany'); this.szol('bumm'); }
      if (this.sarkany && this.t < 1.5) this.sarkany.o += dt;
      return;
    }
    if (megy) {
      if ((this.jon -= dt) <= 0 && this.denever.length < 9) {
        this.jon = rng.range(0.4, 0.75) * (this.sarkany ? 1.9 : 1);
        const f = rng.chance(0.13) ? 2 : rng.chance(0.24) ? 1 : 0, b = rng.chance(0.5) ? 1 : -1;
        this.denever.push({ id: ++this.id, f, b, x: -b * (EG.x + 1.5), y: 0, hp: f === 1 ? 2 : 1, t: 0, seb: f === 2 ? rng.range(8, 10) : f === 1 ? rng.range(3, 4) : rng.range(4, 6.2), alap: rng.range(5.8, 11.4), hull: rng.range(0.6, 1.5), f0: rng.range(0, 6) });
      }
      if (!this.volt && this.t > (practice ? 4 : 11)) { this.volt = true; const max = SARKANY_ELET * this.hadak.length; this.sarkany = { hp: max, max, o: 0, b: rng.chance(0.5) ? 1 : -1 }; this.szol('sarkany'); }
      if (this.sarkany) this.sarkany.o += dt;
    }
    for (const d of [...this.denever]) {
      d.t += dt; d.x += d.b * d.seb * dt; d.y = d.alap + d.hull * Math.sin(d.f0 + d.t * (d.f === 2 ? 4.4 : 2.3));
      if (Math.abs(d.x) > EG.x + 2) this.denever.splice(this.denever.indexOf(d), 1);
    }
    for (const e of this.hadak) {
      const { h } = e;
      const s = h.ki >= 0 ? this.arena.stick(h.ki) : e.huz && e.cel > 0 ? e.huz : { x: 0, z: 0 }, ero = Math.hypot(s.x, s.z);
      if (!megy) { h.c = null; e.huz = null; continue; }
      if (ero > 0.3) { if (e.var <= 0) { e.huz = { x: s.x, z: s.z }; h.c = ijirany(s.x, s.z); } }
      else if (h.c !== null && ero < 0.16) { this.kilo(e, h.c); h.c = null; if (h.ki >= 0) e.huz = null; }
    }
    for (const n of [...this.golyok]) {
      // Két részlépés: a gyors nyíl se ugorjon át egy denevért.
      for (let r = 0; r < 2 && this.golyok.includes(n); r++) {
        const l = dt / 2;
        n.vy -= EG.g * l; n.x += n.vx * l; n.y += n.vy * l;
        if (Math.abs(n.x) > EG.x + 3 || n.y > EG.y + 5 || n.y < 0) { this.golyok.splice(this.golyok.indexOf(n), 1); break; }
        this.ever(n);
      }
    }
  }
  private kilo(e: Elme, a: number): void {
    const x = ijhely(e.h);
    this.golyok.push({ id: ++this.id, h: this.hadak.indexOf(e), x: x + Math.cos(a) * 0.9, y: EG.vall + Math.sin(a) * 0.9, vx: Math.cos(a) * EG.nyil, vy: Math.sin(a) * EG.nyil, x0: 0, y0: 0, x1: 0, y1: 0, u: 0 });
    e.var = 0.3; this.lovesek++;
    this.szol('ij', e.h.ki);
  }
  private ever(n: Loves): void {
    const e = this.hadak[n.h], torol = () => { this.golyok.splice(this.golyok.indexOf(n), 1); };
    if (this.sarkany && this.sz === 'megy') for (let i = 0; i < IZULET; i++) {
      const g = gerinc(this.sarkany.o, i, this.sarkany.b), r = i ? 1.15 : 1.7;
      if (Math.hypot(g.x - n.x, g.y - n.y) > r) continue;
      const seb = i ? 1 : 2;
      this.sarkany.hp -= seb; torol(); this.kap(e, seb);
      if (!i) { e.h.sor++; this.szol('bumm', e.h.ki); } else this.szol('puff', e.h.ki);
      if (this.sarkany.hp <= 0) { this.kap(e, 5); if (this.arena.practice) this.sarkany.hp = this.sarkany.max; else this.lezar(); }
      return;
    }
    for (const d of this.denever) {
      if (Math.hypot(d.x - n.x, d.y - n.y) > (d.f === 1 ? 1.25 : 1.05)) continue;
      torol();
      if (--d.hp <= 0) { this.denever.splice(this.denever.indexOf(d), 1); this.arena.emit({ type: 'boom', slot: e.h.ki, by: d.id, cue: d.f === 2 ? 'ding' : 'pukk' }); } else this.szol('csatt', e.h.ki);
      this.kap(e, d.f === 2 ? 3 : 1);
      return;
    }
  }
  private kap(e: Elme, n: number): void { this.allas[e.h.cs] += n; this.talal(e, n, 14 * this.hadak.length); }

  // --- 3. felvonás ---
  private var(dt: number): void {
    const { rng } = this.arena, megy = this.sz === 'megy';
    if (megy && (this.utem -= dt) <= 0) {
      const u = clamp01(this.t / this.hossz), n = this.letszam[0], mind = n > 1 && rng.chance(0.2), T = 1.5 - 0.42 * u - (rng.chance(0.25) ? 0.22 : 0), csavar = u > 0.35 && rng.chance(0.3);
      // Mindkét csapat ugyanazt kapja ugyanakkor, így egyik sincs hátrányban.
      const sor = mind ? Array.from({ length: n }, (_, i) => i) : [this.kor++ % n];
      for (const e of this.hadak) if (sor.includes(e.h.h)) this.labdak.push({ rontott: false, id: ++this.id, h: this.hadak.indexOf(e), t: 0, T, v: 0, csavar });
      this.utem = (n === 1 ? 1.15 : mind ? 1.25 : 0.95) - 0.36 * u;
      this.szol('suhan');
    }
    for (const l of [...this.labdak]) {
      l.t += dt / (l.v ? VAR.vissza : l.T);
      const e = this.hadak[l.h], ki = () => { this.labdak.splice(this.labdak.indexOf(l), 1); };
      if (l.v && l.t >= 1) { ki(); this.romol(e, l.v === 2 ? 2 : 1); }
      else if (!l.v && (l.t - 1) * l.T > VAR.jo * 0.75) {
        ki(); e.h.k = 0.55; e.h.sor = 0;
        if (e.h.ki >= 0) this.arena.emit({ type: 'hit', slot: e.h.ki, cue: 'loccs' });
      }
    }
  }
  /** Az ütés a legközelebbi, még nem visszaütött labdára szól. `late`: ennyivel ezelőtt nyomta meg valójában. */
  private ut(e: Elme, late: number): void {
    if (e.h.k > 0 || e.var > 0) return;
    e.h.c = 0;
    const l = this.labdak.filter((x) => !x.v && this.hadak[x.h] === e).sort((a, b) => b.t - a.t)[0], tav = l ? (l.t - 1) * l.T - late : -9;
    // Aki vaktában csapkod, visszaüti ugyan, de hibátlan már nem lehet.
    if (!l || Math.abs(tav) > VAR.jo) { if (l) l.rontott = true; e.var = 0.32; this.szol('suhan', e.h.ki); return; }
    const pontos = !l.rontott && Math.abs(tav) <= VAR.pontos;
    l.v = pontos ? 2 : 1; l.t = 0; e.var = 0.1;
    e.h.sor = pontos ? e.h.sor + 1 : 0;
    this.arena.emit({ type: 'safe', slot: e.h.ki, points: undefined, cue: 'csatt' });
  }
  private romol(e: Elme, n: number): void {
    const max = TORONYFAL[this.letszam[e.h.cs]] ?? 78;
    this.talal(e, n, max);
    this.allas[e.h.cs] = Math.min(1, this.allas[e.h.cs] + n / max);
    this.szol(n > 1 ? 'bumm' : 'puff', e.h.ki);
    if (this.allas[e.h.cs] >= 1) { if (this.arena.practice) this.allas[e.h.cs] = 0; else if (this.sz === 'megy') this.lezar(); }
  }

  // --- A végső sugár ---
  private indulSugar(): void {
    this.labdak = []; this.sugar = 0.35;
    for (const e of this.hadak) { e.h.c = null; e.h.k = 0; e.var = 0; }
    this.most('sugar', this.arena.practice ? PROBA.sugar : IDO.sugar);
    this.szol('sugar');
  }
  private nyom(e: Elme): void {
    if (e.var > 0 || this.t < 0.6) return;
    e.var = 0.075; e.h.c = 0;
    this.nyomas[e.h.cs]++; this.utolso = e.h.cs;
    e.tett += 0.0015;
    this.sugar = Math.min(1, this.sugar + 0.0115 * 6 / this.hadak.length);
  }
  /** A király visszanyom, de az idő a harcosoknak dolgozik: ezt a jelenetet nem lehet elveszíteni, csak lassan megnyerni. */
  private tol(dt: number): void {
    const u = this.t / this.hossz;
    this.sugar = Math.max(0.12, this.sugar - dt * (u < 0.55 ? 0.17 : 0.02));
    if (u > 0.72) this.sugar = Math.min(1, this.sugar + dt * 0.34);
    if (this.sugar >= 1 && this.t > 5 && !this.arena.practice) this.t = this.hossz;
  }
  private sugarVege(): void {
    if (this.arena.practice) { this.done = true; return; }
    this.sugar = 1;
    const [a, b] = this.nyomas;
    this.nyer = a === b ? this.utolso : a > b ? 0 : 1;
    if (this.nyer !== -1) this.oszt(this.nyer, SUGAR_PONT + this.tet);
    // A hős mindig a győztesek közül kerül ki, kivéve, ha ott csak a zsoldos küzdött.
    const gyoz = this.pont[1] > this.pont[0] ? 1 : 0, elo = this.hadak.filter((e) => e.h.ki >= 0), jo = elo.filter((e) => e.h.cs === gyoz);
    const jatszik = (jo.length ? jo : elo).sort((x, y) => y.tett - x.tett);
    this.hos = jatszik[0]?.h.ki ?? null;
    this.most('robban', IDO.robban);
    this.szol('bumm');
  }

  // --- Gépek ---
  bot(i: number, dt: number): void { const e = this.elme(i); if (e) this.gepel(e, dt); }
  private gepel(e: Elme, dt: number): void {
    const { rng } = this.arena, { h } = e, kez = (a: number, b: number, c: number) => szint(this.arena, Math.max(0, h.ki), a, b, c);
    if (!this.gepi(e)) return;
    if (this.sz === 'sugar') { if ((e.gep -= dt) <= 0) { e.gep = rng.range(0.11, 0.21) * kez(1.3, 1, 0.8); this.nyom(e); } return; }
    if (this.sz !== 'megy' || h.k > 0) { if (this.fel === 1 && h.ki >= 0) this.arena.hold(h.ki, false); e.cel = 0; return; }
    e.gep -= dt;
    if (this.fel === 1) {
      if (e.cel > 0) { e.cel -= dt; if (e.cel <= 0 && h.ki >= 0) this.arena.hold(h.ki, false); return; }
      if (e.gep > 0 || e.var > 0) return;
      const hordo = this.hordo[1 - h.cs], celoz = hordo !== null && rng.chance(kez(0.15, 0.4, 0.7)) ? hordo * irany(h.cs) : rng.range(-3.2, 3.2);
      const c = clamp01((celoz + 9.5) / 17 + rng.range(-1, 1) * kez(0.26, 0.15, 0.06));
      e.cel = Math.max(0.15, c * 1.25 + (rng.chance(0.2) ? 2 * (1 - c) * 1.25 : 0));
      e.gep = e.cel + rng.range(0.25, 0.8) * kez(1.6, 1, 0.6);
      if (h.ki >= 0) this.arena.hold(h.ki, true);
    } else if (this.fel === 2) {
      if (e.cel > 0) {
        e.cel -= dt;
        // Húzás közben lassan ráfordul.
        if (e.huz && h.ki >= 0) this.arena.steer(h.ki, e.huz.x, e.huz.z);
        if (e.cel <= 0 && h.ki >= 0) this.arena.steer(h.ki, 0, 0);
        return;
      }
      if (e.gep > 0 || e.var > 0) return;
      const x = ijhely(h), kesik = 0.42, cel = this.sarkany && rng.chance(0.7) ? gerinc(this.sarkany.o + kesik + 0.35, rng.chance(kez(0.15, 0.35, 0.7)) ? 0 : rng.int(1, 5), this.sarkany.b)
        : (() => { const d = [...this.denever].filter((k) => Math.abs(k.x) < EG.x - 1).sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x))[rng.int(0, 1)] ?? this.denever[0]; return d ? { x: d.x + d.b * d.seb * (kesik + 0.35), y: d.alap } : null; })();
      if (!cel) { e.gep = 0.2; return; }
      const tav = Math.hypot(cel.x - x, cel.y - EG.vall), a = Math.atan2(cel.y - EG.vall + EG.g / 2 * (tav / EG.nyil) ** 2, cel.x - x) + rng.range(-1, 1) * kez(0.36, 0.17, 0.05);
      e.huz = { x: -Math.cos(a), z: Math.max(0.02, Math.sin(a)) }; e.cel = kesik;
      e.gep = kesik + rng.range(0.3, 0.9) * kez(2, 1, 0.6);
    } else {
      const l = this.labdak.filter((k) => !k.v && this.hadak[k.h] === e).sort((a, b) => b.t - a.t)[0];
      if (!l) return;
      // Labdánként egyszer dönti el, mennyit téved.
      if (e.terv !== l.id) { e.terv = l.id; e.cel = (rng.range(-1, 1) + rng.range(-1, 1)) * kez(0.21, 0.145, 0.085); }
      if ((l.t - 1) * l.T >= e.cel) { this.ut(e, 0); e.terv = -1; }
    }
  }

  // --- Figurák ---
  private helyez(): void {
    for (const { h } of this.hadak) {
      if (h.ki < 0) continue;
      const a = this.arena.actors[h.ki];
      a.vx = a.vz = a.vy = 0; a.stun = h.k; a.grounded = true;
      if (this.fel === 1) {
        const p = hajohely(h, this.letszam[h.cs], this.ora), i = irany(h.cs), sullyed = this.sz === 'vege' && this.nyer === 1 - h.cs ? smooth((this.t - 2) / 2.2) : 0;
        a.x = p.x; a.y = p.y - 9 * sullyed; a.z = 0.2; a.angle = i * 1.15;
      } else if (this.fel === 2) { a.x = ijhely(h); a.y = 0; a.z = 0; a.angle = h.c === null ? irany(h.cs) * 0.5 : Math.max(-1.1, Math.min(1.1, Math.cos(h.c) * 1.3)); }
      else {
        const p = varhely(h), dij = this.sz === 'dij';
        a.x = p.x; a.y = 0; a.z = p.z; a.angle = dij ? 0 : Math.PI + p.x * 0.05;
      }
    }
  }

  get tension(): number {
    if (this.sz === 'megy') return 0.55 + 0.4 * clamp01(this.t / this.hossz);
    return this.sz === 'sugar' ? 1 : this.sz === 'vege' || this.sz === 'robban' ? 0.8 : 0.45;
  }

  state(): CsataState {
    return {
      kind: 'csata', proba: !!this.arena.practice, fel: this.fel, sz: this.sz, t: kerek(this.t), left: kerek(Math.max(0, this.hossz - this.t)), ora: kerek(this.ora),
      harcosok: this.hadak.map(({ h }) => ({ ...h, c: h.c === null ? null : kerek(h.c), k: kerek(h.k) })),
      allas: [kerek(this.allas[0]), kerek(this.allas[1])], pont: [...this.pont], nyer: this.nyer, hordo: [...this.hordo],
      golyok: this.golyok.map((g) => ({ id: g.id, h: g.h, x: kerek(g.x), y: kerek(g.y), vx: kerek(g.vx), vy: kerek(g.vy) })),
      denever: this.denever.map((d) => ({ id: d.id, f: d.f, x: kerek(d.x), y: kerek(d.y), hp: d.hp, b: d.b })),
      sarkany: this.sarkany && { hp: kerek(Math.max(0, this.sarkany.hp / this.sarkany.max)), o: kerek(this.sarkany.o), b: this.sarkany.b },
      labdak: this.labdak.map(({ rontott: _, ...l }) => ({ ...l, t: kerek(l.t), T: kerek(l.T) })), sugar: kerek(this.sugar), nyomas: [...this.nyomas], hos: this.hos,
    };
  }
}
