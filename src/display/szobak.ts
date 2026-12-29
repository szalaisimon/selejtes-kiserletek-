import { CircleGeometry, Color, Group, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { box, oval, put, rim } from '../minigames/asztal.ts';
import { Zapor } from '../minigames/formak.ts';
import { smooth } from '../minigames/kozos.ts';
import type { Shot } from '../minigames/view.ts';
import { GOAL, walkAt, type BoardState, type Organ, type Room } from '../shared/palya.ts';
import { COLORS, MAX_PLAYERS } from '../shared/protocol.ts';
import { arnyekanyag, gyuruanyag } from './jelek.ts';
import type { Seat } from './palya.ts';
import { Agy } from './szoba/agy.ts';
import { Gyomor } from './szoba/gyomor.ts';
import { GOMB, Halom, karika, kever, LEGTOBB, zomanc, type Allas, type Szoba } from './szoba/kozos.ts';
import { Szaj } from './szoba/szaj.ts';

/** A szobák külön térben, a test fölött vannak. */
const MAGAS = 100;
/** Egy ugrás ezen a két ponton hagyja el és éri el a talajt: előtte guggol, utána rugózik. */
const EL = 0.12, LE = 0.94;
/** Hova áll a többi bábu azon a mezőn, ahol a soron lévő áll: kétoldalt és mögé, hogy mindenki látszódjon. */
const MELLE: readonly (readonly [number, number])[] = [[1.15, -0.45], [-1.15, -0.45], [1.75, 0.35], [-1.75, 0.35], [0, -1.15]];
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), m1 = new Matrix4(), q1 = new Quaternion(), c1 = new Color();
/** A kapuk színe kívülről, és a szobába lépés átúsztatása. */
export const SZOBASZIN: Record<Organ, string> = { gyomor: '#a9c46a', szaj: '#e48a96', agy: '#a58fd0' };

const index = (room: Room, id: number) => (id === GOAL && room.organ === 'agy' ? room.steps.length : room.steps.indexOf(id));

/** A belső szobák színpada: melyik látszik, hol állnak benne a bábuk, és mit mutat a kamera. */
export class Chambers {
  readonly root = new Group();
  readonly seats: Seat[] = Array.from({ length: MAX_PLAYERS }, () => ({ shown: false, x: 0, y: 0, z: 0, angle: 0, scale: 0, tilt: 0, clip: 'Idle', bump: 0 }));
  /** A szoba képe, vagy `null`, ha épp a test látszik. */
  shot: Shot | null = null;
  /** Mennyire zárt a kép: 1 teljesen. */
  iris = 0;
  private readonly szobak: Record<Organ, Szoba> = { gyomor: new Gyomor(), szaj: new Szaj(), agy: new Agy() };
  private readonly ido = { value: 0 };
  private readonly kapuk: Record<Organ, Group>;
  private readonly symbols = [put(this.root, new Group()), put(this.root, new Group())];
  private readonly csepp = new Zapor(70, 'csepp', 0.7);
  private readonly jelek = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), gyuruanyag(this.ido), LEGTOBB + 2);
  private readonly arnyek = new InstancedMesh(new CircleGeometry(1, 28).rotateX(-Math.PI / 2), arnyekanyag(), MAX_PLAYERS);
  private readonly kep: Shot = { x: 0, y: 0, z: 0, width: 20, height: 14, pitch: 30, fov: 30 };
  private readonly allas: Allas;
  /** A mezőkön álló tárgyak rugói: helyzet és sebesség. */
  private readonly nyomas = new Float32Array(LEGTOBB + 1);
  /** Mennyivel áll félre és mekkora egy-egy bábu, simítva. */
  private readonly felre = this.seats.map(() => ({ x: 0, z: 0, s: 0 }));
  private melyik: Organ | null | undefined;
  private vagas = 0; private lepett = -1; private szallt = -1; private kulcs = ''; private elozo = 0;

  constructor() {
    const [nose, cross] = this.symbols;
    oval(nose, '#ec9779', 0, 0.34, 0, 0.47, 0.8, 0.42);
    for (const side of [-1, 1]) {
      oval(nose, '#e38667', side * 0.37, 0, 0.08, 0.37, 0.31, 0.36);
      oval(nose, '#562d39', side * 0.29, -0.06, 0.39, 0.148, 0.11, 0.08);
    }
    for (const a of [0, Math.PI / 2]) box(cross, '#fbf6e6', 0, 0, 0, 1.49, 0.53, 0.42, 0.09).rotation.z = a;
    rim(cross, '#c4545c', 0, 0, 0, 0.96, 0.15);
    // Kívülről minden szoba kapuja egy puha, a szoba színében játszó gyűrű, sötét nyílással.
    const anyag = zomanc(this.ido), ajto = (organ: Organ) => {
      const g = put(this.root, new Group());
      new Halom().tesz(GOMB, '#3b2433', [0, 0, 0], [1.1, 0.16, 1.1]).tesz(karika(1.22, 0.34), SZOBASZIN[organ], [0, 0.12, 0], 1, [Math.PI / 2, 0, 0]).tesz(karika(0.98, 0.16), '#fbeee2', [0, 0.3, 0], 1, [Math.PI / 2, 0, 0]).kesz(g, anyag);
      return g;
    };
    this.kapuk = { gyomor: ajto('gyomor'), szaj: ajto('szaj'), agy: ajto('agy') };
    const jatekter = put(this.root, new Group(), 0, MAGAS);
    for (const s of Object.values(this.szobak)) { s.root.visible = false; jatekter.add(s.root); }
    this.jelek.frustumCulled = this.arnyek.frustumCulled = false;
    this.jelek.setColorAt(0, c1.set('#ffffff'));
    this.jelek.renderOrder = 2; this.arnyek.renderOrder = 1;
    jatekter.add(this.csepp.mesh, this.arnyek, this.jelek);
    this.allas = {
      n: 1, time: 0, dt: 0, dips: new Float32Array(LEGTOBB + 1), seats: this.seats, turn: 0, event: null, t: 0, from: 0, to: 0, ofrom: 0, oto: 0, csepp: this.csepp,
      nyugodt: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
      most: (mp) => this.elozo < mp && this.allas.t >= mp,
    };
  }

  /** A tábla megnyitásakor nincs miből átúsztatni. */
  open(): void { this.melyik = undefined; this.vagas = 0; this.csepp.clear(); }

  /** `route`: a soron lévő útja, már a dobás után. `seats`: a bábuk kint, a testen. */
  update(b: BoardState, t: number, time: number, dt: number, seats: Seat[], spot: (id: number) => Vector3, route: readonly number[]): void {
    this.ido.value = time;
    this.iris = 0;
    for (const organ of Object.keys(this.kapuk) as Organ[]) this.kapuk[organ].visible = false;
    for (const room of b.plan.rooms) {
      const g = this.kapuk[room.organ], nyel = seats.some((s, i) => s.shown && b.paths[i].length > 1 && Math.hypot(s.x - spot(room.entry).x, s.z - spot(room.entry).z) < 1.1 && s.y < spot(room.entry).y + 1.4) ? 1 : 0;
      g.visible = true; g.position.copy(spot(room.entry)).y += 0.19;
      const k = 1 + 0.045 * Math.sin(3.4 * time) + 0.16 * nyel; g.scale.set(k, 1, k);
    }
    this.symbols.forEach((v, n) => {
      const id = n ? b.plan.surgery : b.plan.sneeze;
      v.visible = id >= 0;
      if (!v.visible) return;
      v.position.copy(spot(id));
      if (b.at.some((at, j) => b.playing[j] && at === id)) v.position.x += 1.85;
      v.position.y += 1.4 + 0.22 * Math.sin(time * 3);
      v.rotation.set(-0.65, 0.3 * Math.sin(time * 2), 0);
    });
    const i = b.turn, p = i === null ? [] : b.paths[i], a = p.length > 1 ? walkAt(t, p.length - 1) : 0, k = Math.floor(a), f = a - k;
    const id = i === null ? -1 : p[k] ?? b.at[i], next = p[k + 1] ?? id;
    const room = i === null || b.phase === 'ut' ? undefined : b.plan.rooms.find((r) => index(r, f < 0.5 ? id : next) >= 0);
    // A szoba és a külvilág két színpad: a nyílás pontosan a váltáskor zárul be. Ha a sor kerül máshová, a vágás után nyílik ki.
    if (b.plan.rooms.some((r) => (index(r, id) >= 0) !== (index(r, next) >= 0))) this.iris = smooth(1 - Math.abs(2 * f - 1));
    const uj = room?.organ ?? null, valtott = uj !== this.melyik;
    if (valtott) { if (this.melyik !== undefined && this.iris < 0.6) this.vagas = 1; this.melyik = uj; }
    this.vagas = Math.max(0, this.vagas - dt / 0.4);
    this.iris = Math.max(this.iris, smooth(this.vagas));
    for (const [organ, s] of Object.entries(this.szobak)) s.root.visible = organ === uj;
    this.csepp.mesh.visible = this.jelek.visible = this.arnyek.visible = !!room;
    if (!room || i === null) {
      this.shot = null;
      // Ugrás a nyílásba, illetve kimászás az ellenkező irányban.
      if (i !== null && this.iris && f && b.plan.rooms.some((r) => index(r, id) >= 0 || index(r, next) >= 0)) {
        const u = Math.sin(f * Math.PI), s = seats[i];
        s.scale *= 1 - 0.91 * u; s.y -= 1.55 * u; s.tilt += Math.PI * 0.36 * u;
      }
      return;
    }
    this.szoba(this.szobak[room.organ], room, b, i, { t, time, dt, a, k, f, id, next, valtott, seats, route });
  }

  private szoba(sz: Szoba, room: Room, b: BoardState, i: number, o: { t: number; time: number; dt: number; a: number; k: number; f: number; id: number; next: number; valtott: boolean; seats: Seat[]; route: readonly number[] }): void {
    const { allas: s, felre } = this, { time, dt, t, a, k, f, valtott } = o, n = room.steps.length + Number(room.organ === 'agy'), p = b.paths[i], ropul = b.phase === 'tusszentes';
    /** A bejárat -1, a kijárat n. */
    const hol = (id: number) => { const x = index(room, id); return x >= 0 ? x : id === room.exit ? n : -1; };
    const x = hol(o.id), y = hol(o.next), kulcs = `${b.round}.${b.phase}.${i}`;
    if (kulcs !== this.kulcs) { this.kulcs = kulcs; this.lepett = k; this.szallt = k - 1; this.elozo = 0; }
    if (valtott) { s.dips.fill(0); this.nyomas.fill(0); this.csepp.clear(); }
    s.n = n; s.time = time; s.dt = dt; s.turn = i; s.t = b.event ? t : 0; s.event = b.event;
    if (b.event) { const e = b.event; s.from = hol(e.from); s.to = hol(e.to); s.ofrom = s.to; s.oto = s.from; }

    // A lépő: guggolás, ív, rugózó érkezés.
    const u = Math.max(0, Math.min(1, (f - EL) / (LE - EL))), uton = o.id !== o.next;
    sz.hely(x, n, v1); sz.hely(y, n, v2);
    const messze = v1.distanceTo(v2), hop = ropul ? 2.6 * Math.sin(Math.PI * a / (p.length - 1)) : (1.25 + 0.16 * messze) * 4 * u * (1 - u);
    v1.lerp(v2, uton ? (ropul ? f : u) : 0);
    const zoom = x < 0 || x >= n ? 1 - f : y < 0 || y >= n ? f : 0;
    for (let slot = 0; slot < this.seats.length; slot++) {
      const v = this.seats[slot], ki = o.seats[slot], h = index(room, b.at[slot]), en = slot === i;
      v.shown = b.playing[slot] && (en || h >= 0);
      ki.bump = 0;
      if (!v.shown) { felre[slot].s = 0; continue; }
      let hanyadik = 0, tarsak = 0;
      for (let j = 0; j < this.seats.length; j++) if (j !== i && j !== slot && b.playing[j] && b.at[j] === b.at[slot]) { tarsak++; if (j < slot) hanyadik++; }
      const vele = !en && (b.event ? (b.at[slot] === b.event.from && b.event.other !== slot && t < 1.9) || (b.at[slot] === b.event.to && t > 1.1) : b.at[i] === b.at[slot] && (b.phase !== 'lepes' || a > p.length - 2.2)), hova = MELLE[hanyadik], ide = felre[slot];
      const cx = en ? 0 : vele ? hova[0] : (hanyadik - tarsak / 2) * 0.95, cz = en ? 0.12 : vele ? hova[1] : tarsak ? 0.2 * Math.cos(hanyadik * Math.PI) : 0;
      const cs = en ? 1.06 : vele ? 0.62 : tarsak ? 0.7 : 0.86, e = ide.s === 0 || valtott ? 1 : 1 - Math.exp(-9 * dt);
      ide.x += (cx - ide.x) * e; ide.z += (cz - ide.z) * e; ide.s += (cs - ide.s) * e;
      if (en) v2.copy(v1); else sz.hely(h, n, v2);
      const mezo = en ? Math.round(kever(x, y, u)) : h, nyom = mezo >= 0 && mezo < n ? s.dips[mezo] : 0;
      v.x = v2.x + ide.x; v.z = v2.z + ide.z; v.y = v2.y - 0.5 * nyom * (hop > 0.4 && en ? 0 : 1);
      v.scale = ide.s; v.tilt = 0; v.angle += (0 - v.angle) * e; v.clip = b.phase === 'lepes' && !en ? 'Idle' : ki.clip;
      if (en) {
        v.y += hop;
        if (!ropul) { v.tilt = uton && !s.nyugodt ? -0.2 * Math.sin(2 * Math.PI * u) * Math.sign(y - x) : 0; v.angle = Math.sin(u * Math.PI) * 0.95 * Math.sign(y - x); v.clip = uton ? 'Jump' : ki.clip === 'Jump' ? 'Idle' : ki.clip; } else { v.tilt = ki.tilt; v.clip = ki.clip; }
        v.scale *= 1 - 0.94 * zoom * zoom;
        // Leguggol, elrugaszkodáskor megnyúlik, érkezéskor összenyomódik.
        if (k > this.lepett) {
          this.lepett = k;
          if (x >= 0 && x < n) { this.nyomas[x] = 13; v.bump = o.id === p[p.length - 1] ? 0.42 : 0.3; this.csepp.burst(v.x, v2.y - 0.5, v.z, 6, sz.csepp, 4.2, 0.15, v2.y - 1); }
        }
        if (uton && f >= EL && this.szallt < k) { this.szallt = k; v.bump = -0.24; }
      }
      if (b.phase === 'szedes' && b.at[slot] === GOAL) v.clip = 'Win';
    }
    sz.update(s);
    if (b.event) this.elozo = t;
    for (let j = 0; j < n; j++) for (let q = 0; q < 4; q++) { this.nyomas[j] += (-300 * s.dips[j] - 13 * this.nyomas[j]) * dt / 4; s.dips[j] += this.nyomas[j] * dt / 4; }
    this.csepp.update(dt);
    this.jelol(sz, room, b, i, n, o.route, time);
    if (room.steps.includes(b.plan.sneeze)) { sz.hely(index(room, b.plan.sneeze), n, v1); this.symbols[0].position.set(v1.x + 1.15, MAGAS + v1.y + 0.75 + 0.12 * Math.sin(time * 3), v1.z - 0.75); this.symbols[0].rotation.x = -0.3; }

    // A kamera: az egész szobát mutatja, a soron lévő felé hajolva. Az eseményre ráközelít, a be- és kijáratnál a nyílásnál jár.
    const v = this.seats[i], c = this.kep, alap = sz.shot, ev = b.event ? smooth(t / 0.7) * (1 - smooth((t - 3.9) / 0.7)) : 0;
    let kx = v.x, ky = v.y;
    if (b.event) { sz.hely(s.from, n, v1); sz.hely(s.to, n, v2); kx = (v1.x + v2.x) / 2; ky = Math.max(v1.y, v2.y); }
    const koz = Math.max(0.5 * ev, zoom), vissza = kever(1, 0.86, ev) * kever(1, 0.42, zoom), g = valtott ? 1 : 1 - Math.exp(-(zoom ? 14 : 4.5) * dt);
    c.x += (kever(alap.x + kx * sz.koveto.x, kx, koz) - c.x) * g;
    c.y += (kever(alap.y + ky * sz.koveto.y, ky + 1.6, zoom || 0.28 * ev) - c.y) * g;
    c.z += (kever(alap.z, zoom ? v.z : alap.z, zoom) - c.z) * g;
    c.width += (alap.width * vissza - c.width) * g; c.height += (alap.height * vissza - c.height) * g;
    c.pitch = alap.pitch; c.fov = alap.fov;
    const ki = (this.shot ??= { ...c });
    Object.assign(ki, c); ki.y += MAGAS;
    for (const seat of this.seats) seat.y += MAGAS;
  }

  /** Árnyék mindenki alatt, gyűrű a hátralévő mezőkön, a célmezőn a játékos színében forgó gyűrű. */
  private jelol(sz: Szoba, room: Room, b: BoardState, i: number, n: number, route: readonly number[], time: number): void {
    let db = 0;
    const gyuru = (p: Vector3, meret: number, szin: string, fajta: number) => { this.jelek.setMatrixAt(db, m1.compose(v2.set(p.x, p.y + 0.06, p.z), q1.identity(), v3.set(meret, 1 + fajta, meret))); this.jelek.setColorAt(db++, c1.set(szin)); };
    for (let k = this.lepett + 1; k < route.length; k++) {
      const m = index(room, route[k]);
      if (m < 0 || k === 0) continue;
      const veg = k === route.length - 1;
      gyuru(sz.hely(m, n, v1), veg ? 1.7 : 1.1, veg ? COLORS[i] : '#fff8e0', veg ? 1 : 0);
    }
    this.seats.forEach((s, slot) => {
      let r = 0;
      if (s.shown) for (let k = 0; k < n && !r; k++) {
        sz.hely(k, n, v1);
        if (Math.hypot(s.x - v1.x, s.z - v1.z) < 1.9) r = 0.95 * s.scale * (1 - 0.18 * Math.min(4, Math.max(0, s.y - v1.y)));
      }
      this.arnyek.setMatrixAt(slot, m1.compose(v2.set(s.x, v1.y + 0.05, s.z), q1.identity(), v3.set(r, 1, r)));
      if (slot === i && r && !b.event) gyuru(v1.set(s.x, v1.y + 0.02, s.z), 1.5, COLORS[i], 2);
    });
    this.jelek.count = db;
    this.jelek.instanceMatrix.needsUpdate = this.arnyek.instanceMatrix.needsUpdate = true;
    if (this.jelek.instanceColor) this.jelek.instanceColor.needsUpdate = true;
  }
}
