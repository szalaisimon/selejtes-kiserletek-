import type { Actor } from '../../../game/actor.ts';
import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { FEL_X, FEL_Z, kupban, LEHEL, lapN, lapX, lapZ, ROBBAN, sugarUt, TX, TZ, utTav, VIRAG_R, ZSINOR, type FagyasztoState, type Pont } from './state.ts';

const IRANY = 12;
type Nyom = (action: 'jump' | 'grab') => void;

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új csapdát csak a reakcióideje után vesz észre. */
export class FagyasztoBot {
  private latta = new Map<number, number>();
  private ido = 0;
  private dont = 0;
  private cel: Pont = { x: 0, z: 0 };
  private elter = 0;
  /** A sugár távolsága az előző lépésben, sugaranként. */
  private volt = new Map<number, number>();
  private kapkod = 0;
  /** Kit üldöz, és meddig: utána mást keres. */
  private aldozat = -1;
  private turelem = 0;
  /** Vadászat után egy ideig csak magára vigyáz: így nem gyűlnek mind egy kupacba. */
  private pihen = true;
  private readonly kedvenc: Pont;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantos: boolean) {
    this.kedvenc = { x: arena.rng.range(-0.6, 0.6) * FEL_X, z: arena.rng.range(-0.5, 0.4) * FEL_Z };
  }

  step(s: FagyasztoState, elok: readonly number[], vedett: readonly boolean[], dt: number, nyom: Nyom): void {
    const { arena, slot, u } = this, { rng } = arena, a = arena.actors[slot], lom = lassu(arena, slot);
    this.ido += dt;
    // Jégkockában nyomkodja a gombot, ahogy egy ember tenné.
    if (s.jeg[slot] >= 0) { if (rng.chance(dt * 6 / lom)) nyom('grab'); return; }
    for (const c of [...s.godrok, ...s.sugar, ...s.golyok, ...s.bombak, ...s.virag, ...(s.szel ? [s.szel] : [])]) if (!this.latta.has(c.id)) {
      const kesik = rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.6, 1.5) : 0;
      this.elter = (rng.next() + rng.next() - 1) * 2 * u.slip * hiba(arena, slot);
      this.latta.set(c.id, this.ido + u.react * lom * rng.range(0.7, 1.4) + kesik);
    }
    if (this.latta.size > 80) { this.latta.clear(); this.volt.clear(); }
    const itt = this.ara(s, a.x, a.z, elok);
    if ((this.dont -= dt) <= 0) {
      this.dont = 0.1 + rng.range(0, 0.08);
      this.cel = this.valaszt(s, a, itt, elok);
      const ut = this.bantos ? this.vadasz(s, a, elok, vedett, itt) : null;
      if (ut) this.cel = ut;
    }
    let dx = this.cel.x - a.x, dz = this.cel.z - a.z;
    const d = Math.hypot(dx, dz), k = d > 0.15 ? Math.min(1, d / 0.8) / d : 0;
    // A jégen a mostani sebességét is beszámítja, különben túlcsúszna.
    let x = dx * k - a.vx * 0.07, z = dz * k - a.vz * 0.07;
    if (s.szel && s.szel.k <= 0 && !this.vak(s.szel.id)) { x -= s.szel.ir * 0.42; z -= 0.5; }
    // Aki áll, azt belepi a zúzmara: helyben is topog.
    if (d < 0.4 && a.speed < 1.5) { const f = this.ido * 5 + slot; x += Math.cos(f) * 0.9; z += Math.sin(f) * 0.9; }
    arena.steer(slot, x, z);
    if (!a.grounded || a.stun > 0) return;

    // Gödör vagy perem a lendülete előtt: ha a túloldalra tart, ugrik, különben fékez.
    const v = Math.max(1, a.speed), ex = a.x + a.vx / v * (0.35 + a.speed * 0.1), ez = a.z + a.vz / v * (0.35 + a.speed * 0.1);
    if (a.speed > 2 && !this.jeges(s, ex, ez)) {
      if ((this.kapkod -= dt) <= 0) {
        const ix = a.x + a.vx * 0.66, iz = a.z + a.vz * 0.66;
        if (this.jeges(s, Math.max(-FEL_X + 0.5, Math.min(FEL_X - 0.5, ix)), iz)) nyom('jump');
        else arena.steer(slot, -a.vx / v, -a.vz / v);
        return;
      }
    } else this.kapkod = u.slip * rng.range(0, 1) * hiba(arena, slot);
    for (const g of s.golyok) {
      if (g.k > 0 || this.vak(g.id) || Math.abs(g.z - a.z) > g.r + a.radius) continue;
      const kozel = (a.x - g.x) * Math.sign(g.vx) - g.r - a.radius * 0.6, mp = kozel / Math.max(1, Math.abs(g.vx - a.vx));
      if (kozel > 0.3 && kozel < LEHEL.tav - 1 && s.fuj[slot] >= LEHEL.tolt && rng.chance(dt * 7 / lom)) { this.fordul(g.x - a.x, g.z - a.z); nyom('grab'); return; }
      if (kozel > -0.3 && mp < 0.19 + this.elter) { nyom('jump'); return; }
    }
    const kockak = elok.filter((i) => s.jeg[i] >= 0).map((i) => { const b = arena.actors[i]; return { x: b.x, z: b.z, r: b.radius * 1.05 }; });
    for (const g of s.sugar) {
      if (g.k > 0 || this.vak(g.id)) continue;
      const t = utTav(sugarUt(g, kockak), a.x, a.z) - a.radius * 0.75 - 0.15, e = this.volt.get(g.id) ?? t, seb = (e - t) / dt;
      this.volt.set(g.id, t);
      if (seb > 0.5 && t > -0.2 && t / seb < 0.2 + this.elter * 0.8) { nyom('jump'); return; }
    }
    if (!this.bantos || s.fuj[slot] < LEHEL.tolt) return;
    // Bomba a közelében: másokra fújja.
    const bomba = s.bombak.find((b) => b.k < ZSINOR && b.k > 0.3 && !this.vak(b.id) && Math.hypot(b.x - a.x, b.z - a.z) < 2.6);
    if (bomba && rng.chance(dt * 4 / lom)) { this.fordul(bomba.x - a.x, bomba.z - a.z); nyom('grab'); return; }
    for (const i of elok) {
      const b = arena.actors[i];
      if (i === slot || s.jeg[i] >= 0 || vedett[i]) continue;
      const ir = Math.atan2(b.x - a.x, b.z - a.z);
      if (!kupban(a, ir, b.x, b.z, b.radius) || Math.hypot(b.x - a.x, b.z - a.z) > LEHEL.tav - 0.4) continue;
      if (rng.chance(dt * (s.derm[i] > 0.3 ? 3 : 1.2) / lom)) {
        const el = (rng.next() + rng.next() - 1) * 0.6 * hiba(arena, slot);
        this.fordul(Math.sin(ir + el), Math.cos(ir + el)); nyom('grab'); return;
      }
    }
  }

  private fordul(x: number, z: number): void { const d = Math.hypot(x, z) || 1; this.arena.steer(this.slot, x / d, z / d); }
  private vak(id: number): boolean { return this.ido < (this.latta.get(id) ?? Infinity); }
  private jeges(s: FagyasztoState, x: number, z: number): boolean {
    const n = lapN(x, z);
    return n < 0 ? z < FEL_Z || s.szakasz < 3 : !s.godrok.some((g) => g.n === n && g.k <= 0);
  }

  /** Jégkocka mögé kerül úgy, hogy a nekifutás egy gödör felé vigye; ha nincs kocka, valakihez közel megy fújni. */
  private vadasz(s: FagyasztoState, a: Actor, elok: readonly number[], vedett: readonly boolean[], itt: number): Pont | null {
    if (itt > 6) return null;
    const { actors, rng } = this.arena;
    if ((this.turelem -= 0.14) <= 0) { this.aldozat = -1; this.pihen = !this.pihen; this.turelem = this.pihen ? rng.range(0.8, 2.6) : rng.range(1.8, 3.6); }
    const kocka = elok.filter((i) => i !== this.slot && s.jeg[i] >= 0 && s.jeg[i] < 0.75).map((i) => ({ i, d: Math.hypot(actors[i].x - a.x, actors[i].z - a.z) })).sort((p, q) => p.d - q.d)[0];
    if (kocka && kocka.d < 7 && actors[kocka.i].speed < 5) {
      const c = actors[kocka.i], lyuk = s.godrok.filter((g) => g.k < 0.4 && (g.z < 0 || g.z > 0.8)).map((g) => ({ x: lapX(g.n), z: lapZ(g.n) }));
      if (s.szakasz === 3) lyuk.push({ x: c.x, z: FEL_Z + 1.5 });
      let jo: Pont | null = null, ar = Infinity;
      for (const l of lyuk) {
        const d = Math.hypot(l.x - c.x, l.z - c.z) || 1, nx = (l.x - c.x) / d, nz = (l.z - c.z) / d, m = { x: c.x - nx * 1.9, z: c.z - nz * 1.9 };
        const bent = Math.abs(m.x) < FEL_X - 0.4 && Math.abs(m.z) < FEL_Z - 0.4, ut = Math.hypot(m.x - a.x, m.z - a.z);
        // Már mögötte van: neki!
        const dx = c.x - a.x, dz = c.z - a.z, h = Math.hypot(dx, dz) || 1, egyenes = (dx * nx + dz * nz) / h;
        const cel = egyenes > 0.93 ? { x: c.x + nx * 1.5, z: c.z + nz * 1.5 } : m, arr = (egyenes > 0.93 ? 0 : ut) + d * 0.15 + (bent || egyenes > 0.93 ? 0 : 4);
        if (arr < ar) { ar = arr; jo = cel; }
      }
      if (jo && ar < 6) return jo;
      return { x: c.x + (c.x - a.x), z: c.z + (c.z - a.z) };
    }
    // Az életet adó tasak fontosabb a vadászatnál.
    if (s.tasak || this.pihen) return null;
    if (this.aldozat < 0 || !elok.includes(this.aldozat) || vedett[this.aldozat]) {
      const jo = elok.filter((i) => i !== this.slot && s.jeg[i] < 0 && !vedett[i]);
      if (!jo.length) return null;
      this.aldozat = jo.map((i) => ({ i, d: Math.hypot(actors[i].x - a.x, actors[i].z - a.z) - s.derm[i] * 3 + rng.range(0, 3) })).sort((p, q) => p.d - q.d)[0].i;
    }
    const b = actors[this.aldozat], d = Math.hypot(b.x - a.x, b.z - a.z) || 1, m = 3.2, cel = { x: b.x + (a.x - b.x) / d * m, z: b.z + (a.z - b.z) / d * m };
    return this.ara(s, cel.x, cel.z, []) < 5 ? cel : null;
  }

  private valaszt(s: FagyasztoState, a: Actor, itt: number, elok: readonly number[]): Pont {
    let legjobb = { x: a.x, z: a.z }, legkisebb = itt - 0.2;
    const nez = (x: number, z: number, ut: number) => {
      const ar = this.ara(s, x, z, elok) + ut * 0.12 + 0.3 * this.ara(s, (x + a.x) / 2, (z + a.z) / 2, elok);
      if (ar < legkisebb) { legkisebb = ar; legjobb = { x, z }; }
    };
    const el = this.arena.rng.range(0, Math.PI * 2);
    for (let i = 0; i < IRANY; i++) for (const r of [1.3, 2.8, 4.6]) nez(a.x + Math.cos(el + i / IRANY * 2 * Math.PI) * r, a.z + Math.sin(el + i / IRANY * 2 * Math.PI) * r, r);
    nez(this.kedvenc.x, this.kedvenc.z, 2);
    if (s.tasak) nez(s.tasak.x, s.tasak.z, 1);
    return legjobb;
  }

  /** Mennyire rossz hely ez most: a nagyobb a rosszabb. */
  private ara(s: FagyasztoState, x: number, z: number, elok: readonly number[]): number {
    const n = lapN(x, z);
    if (n < 0) return 40;
    let ar = 0.05 * Math.hypot(x, z) + Math.max(0, 1 - (FEL_X - Math.abs(x))) + Math.max(0, 1 - (FEL_Z - Math.abs(z)));
    if (s.szakasz === 3) ar += Math.max(0, 2.6 - (FEL_Z - z)) * 1.6 + (s.szel ? 1.2 * (z + FEL_Z) / FEL_Z : 0);
    for (const g of s.godrok) {
      if (this.vak(g.id) && g.k > 0) continue;
      const ox = Math.abs(x - lapX(g.n)) - TX / 2, oz = Math.abs(z - lapZ(g.n)) - TZ / 2, ki = Math.hypot(Math.max(0, ox), Math.max(0, oz));
      if (g.n === n) ar += g.k <= 0 ? 30 : 12 + 4 * Math.min(-ox, -oz);
      else ar += Math.max(0, 0.9 - ki) * 2.4;
    }
    for (const g of s.golyok) {
      if (this.vak(g.id) || g.k > 1.2 || (x - g.x) * Math.sign(g.vx) < -1) continue;
      ar += Math.max(0, g.r + 1.1 - Math.abs(z - g.z)) * 6;
    }
    for (const b of s.bombak) if (!this.vak(b.id)) ar += Math.max(0, ROBBAN + 0.5 - Math.hypot(x - b.x, z - b.z)) * (b.k < 1.6 ? 6 : 1.5);
    for (const v of s.virag) if (!this.vak(v.id)) ar += Math.max(0, VIRAG_R + 0.6 - Math.hypot(x - v.x, z - v.z)) * 6;
    for (const i of elok) if (i !== this.slot) {
      const b = this.arena.actors[i];
      ar += Math.max(0, 2.2 - Math.hypot(x - b.x, z - b.z)) * 0.9;
      // Csúszó jégkocka útjából félreáll.
      if (s.jeg[i] >= 0 && b.speed > 4) { const m = ((x - b.x) * b.vx + (z - b.z) * b.vz) / b.speed, o = Math.abs((x - b.x) * b.vz - (z - b.z) * b.vx) / b.speed; if (m > 0 && m < 7) ar += Math.max(0, 1.7 - o) * 4; }
    }
    if (s.tasak) ar -= 9 / (1 + Math.hypot(x - s.tasak.x, z - s.tasak.z));
    return ar;
  }
}
