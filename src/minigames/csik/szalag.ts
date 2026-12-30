import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';
import { zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import { DRY } from './state.ts';

/** A csík félszélessége és magassága. */
const HALF = 0.44, HEIGHT = 0.36;
const SIDES = 12, ROW = SIDES + 1, RINGS = 150, GAP = 0.17, POINTS = 256;
/** Ennyivel nyúlik túl a halálos részen a száradó vége. */
const TAPER = DRY + 0.7;
/** Ennyi lenyelt csepp dudora mehet végig rajta egyszerre. */
const GULPS = 4;
/** A keresztmetszet előre kiszámolva. */
const COS = Array.from({ length: ROW }, (_, j) => Math.cos(Math.PI * j / SIDES)), SIN = Array.from({ length: ROW }, (_, j) => Math.sin(Math.PI * j / SIDES) ** 0.8);
const HAT = Array.from({ length: ROW }, (_, j) => Math.max(0, 1 - Math.abs(j / SIDES - 0.42) * 7));
const SLOPE = COS.map((c, j) => { const h = Math.sin(Math.PI * j / SIDES), l = Math.hypot(c * HEIGHT, h * HALF); return { side: c * HEIGHT / l, up: h * HALF / l }; });

/** Egy játékos csíkja: a figura útjából képkockánként újraépített, előre lefoglalt szalag. A vége elvékonyodik és kifakul, ahogy felszárad. */
export class Ribbon {
  readonly mesh: Mesh;
  /** Ugyanaz a háló kilapítva: a puha árnyéka. */
  readonly shade: Mesh;
  private pos = new Float32Array(RINGS * ROW * 3);
  private normal = new Float32Array(this.pos.length);
  private color = new Float32Array(this.pos.length);
  private xs = new Float32Array(POINTS); private zs = new Float32Array(POINTS); private ss = new Float32Array(POINTS);
  private at = 0; private count = 0;
  private x = 0; private z = 0; private s = 0; private angle = 0; private ido = 0;
  private wet: Color; private dry: Color;
  private gulps = new Float32Array(GULPS).fill(99); private nextGulp = 0;
  /** Éppen halált okozott: 1, aztán lecseng. */
  flash = 0;
  /** Ennyire világos most: gyorsan, de nem egy képkocka alatt fut fel. */
  private feny = 0;

  constructor(color: string) {
    this.wet = new Color(color).multiplyScalar(0.92);
    this.dry = this.wet.clone().lerp(new Color('#dfeaf0'), 0.78);
    const g = new BufferGeometry(), index = new Uint16Array((RINGS - 1) * SIDES * 6);
    for (let k = 0, n = 0; k < RINGS - 1; k++) for (let j = 0; j < SIDES; j++) {
      const a = k * ROW + j, c = a + ROW;
      for (const v of [a, c, a + 1, a + 1, c, c + 1]) index[n++] = v;
    }
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('normal', new BufferAttribute(this.normal, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.color, 3).setUsage(DynamicDrawUsage));
    g.setIndex(new BufferAttribute(index, 1));
    g.setDrawRange(0, 0);
    this.mesh = new Mesh(g, zsele('#ffffff', { vertexColors: true, atlatszo: 0.94, buborek: 2.3 }));
    this.shade = new Mesh(g, new MeshBasicMaterial({ color: '#2f5f86', transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false }));
    this.shade.scale.y = 0.01;
    this.shade.position.set(0.1, 0.012, 0.13);
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
  }

  clear(): void { this.count = 0; this.gulps.fill(99); this.flash = this.feny = 0; this.mesh.geometry.setDrawRange(0, 0); }
  gulp(): void { this.gulps[this.nextGulp++ % GULPS] = 0; }

  /** A figura ide ért, a csíkja `length` hosszú. */
  follow(x: number, z: number, angle: number, length: number, dt: number): void {
    const d = Math.hypot(x - this.x, z - this.z);
    if (this.count && d > 3) this.count = 0; // Áthelyezték.
    if (!this.count) { this.put(x, z, 0); this.x = x; this.z = z; this.s = 0; }
    else {
      // Akadozó képnél két képkocka közt nagyot halad: a kanyart ilyenkor ívvel pótoljuk, hogy ne legyen szögletes a csík.
      const n = Math.max(1, Math.ceil(d / GAP)), x0 = this.x, z0 = this.z, s0 = this.s, a = Math.sin(this.angle) * d, b = Math.cos(this.angle) * d, a1 = Math.sin(angle) * d, b1 = Math.cos(angle) * d;
      for (let k = 1; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, h = 3 * t2 - 2 * t3, u = t3 - 2 * t2 + t, v = t3 - t2;
        const px = x0 + (x - x0) * h + a * u + a1 * v, pz = z0 + (z - z0) * h + b * u + b1 * v, ps = s0 + d * t;
        if (ps - this.ss[this.at] >= GAP * 0.99) this.put(px, pz, ps);
      }
      this.s += d; this.x = x; this.z = z;
    }
    this.angle = angle;
    this.ido += dt;
    for (let i = 0; i < GULPS; i++) this.gulps[i] += 15 * dt;
    this.flash = Math.max(0, this.flash - 2.5 * dt);
    this.feny += (this.flash - this.feny) * (1 - Math.exp(-26 * dt));
    this.build(Math.min(length, this.s - this.ss[(this.at - this.count + 1 + POINTS) % POINTS]));
  }
  private put(x: number, z: number, s: number): void {
    this.at = (this.at + 1) % POINTS;
    this.xs[this.at] = x; this.zs[this.at] = z; this.ss[this.at] = s;
    this.count = Math.min(POINTS, this.count + 1);
  }

  private build(length: number): void {
    let rings = 0, px = this.x, pz = this.z, ps = this.s, dx = 0, dz = 0;
    const end = this.s - length;
    for (let k = 0; k < this.count && rings < RINGS; k++) {
      const i = (this.at - k + POINTS) % POINTS;
      let x = this.xs[i], z = this.zs[i], s = this.ss[i];
      const last = s <= end;
      if (last && ps > s) { const f = (ps - end) / (ps - s); x = px + (x - px) * f; z = pz + (z - pz) * f; s = end; }
      const l = Math.hypot(px - x, pz - z);
      if (l > 0.02) {
        // Az irány két szakasz átlaga, így a kanyarban sem törik meg.
        const ex = (px - x) / l, ez = (pz - z) / l, mx = rings ? dx + ex : ex, mz = rings ? dz + ez : ez, m = Math.hypot(mx, mz) || 1;
        this.ring(rings++, px, pz, mx / m, mz / m, this.s - ps, ps, length);
        dx = ex; dz = ez; px = x; pz = z; ps = s;
      }
      if (last) break;
    }
    if (rings && rings < RINGS) this.ring(rings++, px, pz, dx, dz, this.s - ps, ps, length);
    const g = this.mesh.geometry;
    g.setDrawRange(0, Math.max(0, rings - 1) * SIDES * 6);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
  }

  /** `back`: ennyire van a figurától, `s`: a csíkhoz rögzített hossz, ettől a dudorok egy helyben maradnak. */
  private ring(k: number, x: number, z: number, dx: number, dz: number, back: number, s: number, length: number): void {
    const left = clamp01((length - back) / Math.min(TAPER, length * 0.6 + 0.01)), wet = smooth(left * 1.15);
    let w = Math.sqrt(1 - (1 - left) ** 2) * (1 + 0.08 * Math.sin(s * 2.7) * Math.sin(s * 0.9) + 0.03 * Math.sin(s * 5.3)) * (1 + 0.25 * this.feny)
      // Zselésen reng: a hullám a fejétől a vége felé fut végig rajta.
      * (1 + 0.055 * Math.sin(back * 1.9 - this.ido * 9) * Math.min(1, back * 0.5));
    for (let i = 0; i < GULPS; i++) { const g = (back - this.gulps[i]) / 0.55; if (g > -2 && g < 2) w *= 1 + 0.42 * Math.exp(-g * g * 1.5); }
    const h = HEIGHT * w * (0.25 + 0.75 * wet), r0 = this.dry.r + (this.wet.r - this.dry.r) * wet, g0 = this.dry.g + (this.wet.g - this.dry.g) * wet, b0 = this.dry.b + (this.wet.b - this.dry.b) * wet;
    for (let j = 0, n = k * ROW * 3; j < ROW; j++, n += 3) {
      const c = COS[j], nx = dz * SLOPE[j].side, ny = SLOPE[j].up, nz = -dx * SLOPE[j].side;
      this.pos[n] = x + dz * c * HALF * w; this.pos[n + 1] = 0.015 + SIN[j] * h; this.pos[n + 2] = z - dx * c * HALF * w;
      this.normal[n] = nx; this.normal[n + 1] = ny; this.normal[n + 2] = nz;
      // A pereme sötétebb, a háta mentén végig világos csík: attól gömbölyű, akármerre kanyarodik.
      const k = Math.min(1, 0.55 * this.feny + 0.34 * wet * HAT[j]), e = 0.7 + 0.3 * Math.min(1, SIN[j] * 1.5), r = r0 * e, g = g0 * e, b = b0 * e;
      this.color[n] = r + (1 - r) * k; this.color[n + 1] = g + (1 - g) * k; this.color[n + 2] = b + (1 - b) * k;
    }
  }
}
