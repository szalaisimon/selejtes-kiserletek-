import {
  AdditiveBlending, BackSide, BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion,
  RingGeometry, SphereGeometry, Vector3,
} from 'three';
import { IceField } from '../game/elements.ts';

export function flat(geometry: CircleGeometry | RingGeometry, color: string, opacity: number, y: number): Mesh<CircleGeometry | RingGeometry, MeshBasicMaterial> {
  const m = new Mesh(geometry, new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

/** Fix méretű készlet: játék közben nem foglal memóriát, és egyetlen rajzolási hívás. */
export class Particles {
  private static readonly COUNT = 220;
  readonly mesh = new InstancedMesh(new SphereGeometry(0.16, 6, 5), new MeshBasicMaterial(), Particles.COUNT);
  private items = Array.from({ length: Particles.COUNT }, () => ({ p: new Vector3(), v: new Vector3(), life: 0, max: 1, size: 1, fall: 22 }));
  private next = 0;
  private matrix = new Matrix4();
  private color = new Color();

  constructor() {
    this.mesh.frustumCulled = false;
    this.items.forEach((_, i) => this.mesh.setColorAt(i, this.color));
    this.mesh.visible = false;
  }

  burst(x: number, y: number, z: number, count: number, color: string, power: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = power * (0.4 + Math.random() * 0.6);
      this.add(x, y, z, Math.cos(a) * r, power * (0.4 + Math.random() * 0.7), Math.sin(a) * r, 0.35 + Math.random() * 0.4, 1, 22, color);
    }
  }
  /** Felfelé szálló gőz vagy füst. */
  puff(x: number, z: number, radius: number, color: string, up: number): void {
    const a = Math.random() * Math.PI * 2, r = radius * Math.sqrt(Math.random());
    this.add(x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r, 0, up * (0.7 + Math.random() * 0.6), 0, 0.5, 2.2, -2, color);
  }
  /** Apró, világos porpamacsok a talajon. */
  dust(x: number, y: number, z: number, count: number, power: number): void {
    const from = Math.random() * 6;
    for (let i = 0; i < count; i++) {
      const a = from + i / count * Math.PI * 2;
      this.add(x + Math.cos(a) * 0.35, y + 0.12, z + Math.sin(a) * 0.35, Math.cos(a) * power, 0.5 + Math.random() * 0.5, Math.sin(a) * power, 0.3 + Math.random() * 0.15, 0.75, 1.5, '#f4f9fb');
    }
  }
  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, fall: number, color: string): void {
    const it = this.items[this.next];
    it.p.set(x, y, z);
    it.v.set(vx, vy, vz);
    it.max = it.life = life;
    it.size = size;
    it.fall = fall;
    this.mesh.setColorAt(this.next, this.color.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
    this.next = (this.next + 1) % this.items.length;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    let alive = false;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.life = Math.max(0, it.life - dt);
      it.v.y -= it.fall * dt;
      it.p.addScaledVector(it.v, dt);
      const s = (it.life / it.max) * it.size;
      if (s > 0) alive = true;
      this.mesh.setMatrixAt(i, this.matrix.makeScale(s, s, s).setPosition(it.p));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = alive;
  }
}

/** Robbanás: gyorsan táguló tűzgömb és talajgyűrű. Mint minden effekt, előre létrehozott készletből. */
export class Blasts {
  readonly root = new Object3D();
  private pool = Array.from({ length: 6 }, () => {
    const ball = new Mesh(new SphereGeometry(1, 18, 12), new MeshBasicMaterial({ color: '#ffb12e', transparent: true, toneMapped: false, depthWrite: false }));
    const core = new Mesh(new SphereGeometry(0.62, 14, 10), new MeshBasicMaterial({ color: '#fff6d8', transparent: true, toneMapped: false, depthWrite: false, blending: AdditiveBlending }));
    const ring = flat(new RingGeometry(0.86, 1, 40), '#fff6d8', 1, 0.06);
    const node = new Object3D();
    node.add(ball, core, ring);
    node.visible = false;
    this.root.add(node);
    return { node, ball, core, ring, t: 1, radius: 1 };
  });
  private next = 0;

  add(x: number, z: number, radius: number): void {
    const b = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    b.node.position.set(x, 0, z);
    b.t = 0;
    b.radius = radius;
  }
  update(dt: number): void {
    for (const b of this.pool) {
      b.t += dt / 0.38;
      b.node.visible = b.t < 1;
      if (b.t >= 1) continue;
      const out = 1 - (1 - b.t) ** 3, r = b.radius * out;
      b.ball.scale.setScalar(Math.max(0.01, r * 0.62));
      b.core.scale.copy(b.ball.scale);
      b.ring.scale.setScalar(Math.max(0.01, r));
      b.ball.position.y = b.core.position.y = 0.5;
      b.ball.material.opacity = 1 - b.t ** 2;
      b.core.material.opacity = Math.max(0, 1 - b.t * 1.8);
      b.ring.material.opacity = 1 - b.t;
    }
  }
}

const TILES = new IceField().tiles;
const STATES = ['ep', 'repedt', 'torott'] as const;
/** Jégtáblák: állapotonként egy-egy rajzolási hívás, bármennyi tábla van. */
export class IceView {
  readonly root = new Object3D();
  private meshes: InstancedMesh[];
  private now = '';
  /** Táblánként: mióta esik (mp), illetve mekkorára nőtt vissza. */
  private falling = TILES.map(() => 9);
  private grown = TILES.map(() => 1);
  private m = new Matrix4(); private p = new Vector3(); private q = new Quaternion(); private s = new Vector3();
  private axis = new Vector3(0.6, 0, 0.8);
  private broke: { x: number; z: number }[] = [];

  constructor(model: Object3D) {
    this.meshes = STATES.map((name) => {
      const source = model.getObjectByName(name) as Mesh;
      if (!source?.isMesh) throw new Error(`jegtabla.glb: hiányzik a(z) ${name} tábla`);
      const mesh = new InstancedMesh(source.geometry, source.material, TILES.length);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    });
  }

  /** Van-e itt jég? A talajra rajzolt gyűrű és árnyék különben a lyuk fölött lebegne. */
  solidAt(x: number, z: number): boolean {
    let best = -1, d = IceField.R ** 2;
    for (let i = 0; i < TILES.length; i++) { const n = (TILES[i].x - x) ** 2 + (TILES[i].z - z) ** 2; if (n < d) { d = n; best = i; } }
    return best >= 0 && this.now[best] !== '3';
  }

  /** Visszatér: a most letört táblák helye. Mindig ugyanaz a tömb, a következő hívásig érvényes. */
  update(state: string, time: number, dt: number): readonly { x: number; z: number }[] {
    const broke = this.broke;
    broke.length = 0;
    for (let i = 0; i < TILES.length; i++) {
      const t = TILES[i], s = state[i], before = this.now[i] ?? s;
      if (s === '3' && before !== '3') { this.falling[i] = 0; broke.push(t); }
      if (s !== '3' && before === '3') this.grown[i] = 0;
      this.falling[i] += dt;
      this.grown[i] = Math.min(1, this.grown[i] + dt * 3);
      const fall = this.falling[i], gone = s === '3';
      const size = gone ? (fall < 0.9 ? 1 : 0) : this.grown[i];
      // A letörés előtt remeg: ez a figyelmeztetés.
      const jitter = s === '2' ? Math.sin(time * 60 + i) * 0.05 : 0;
      this.p.set(t.x + jitter, gone ? -22 * fall * fall : 0, t.z - jitter);
      this.q.setFromAxisAngle(this.axis, gone ? fall * 0.9 : 0);
      for (let k = 0; k < this.meshes.length; k++) {
        const on = gone ? k === 2 : Number(s) === k;
        this.meshes[k].setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(on ? size : 0)));
      }
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
    this.now = state;
    return broke;
  }
}

/**
 * A díszlet csak a játék nézetéből van megépítve, a széle csipkés. Ez a keret a háttér színébe mossa:
 * `x`, `y` a teljesen fedett határ a kép közepétől, befelé `soft` szélességben halványul el. Fent nem kell, ott a kép vége van.
 */
export function vignette(x: number, y: number, soft: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const far = 3 * x, pos: number[] = [], alpha: number[] = [], index: number[] = [];
  for (const [w, h, a] of [[far, far, 1], [x, y, 1], [x - soft, y - soft, 0]]) {
    pos.push(-w, far, 0, -w, -h, 0, w, -h, 0, w, far, 0);
    for (let i = 0; i < 4; i++) alpha.push(1, 1, 1, a);
  }
  for (const ring of [0, 4]) for (let i = ring; i < ring + 3; i++) index.push(i, i + 1, i + 4, i + 1, i + 5, i + 4);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(alpha, 4));
  g.setIndex(index);
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = 20;
  m.frustumCulled = false;
  return m;
}

/** Körvonal a frissen visszatért, még védett játékos körül. */
export function shield(): Mesh<SphereGeometry, MeshBasicMaterial> {
  const m = new Mesh(new SphereGeometry(1.5, 20, 14), new MeshBasicMaterial({ color: '#edf2ee', transparent: true, opacity: 0.28, side: BackSide, depthWrite: false, toneMapped: false }));
  m.visible = false;
  return m;
}
