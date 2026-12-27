import { BufferAttribute, CircleGeometry, Color, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Vector3, type PerspectiveCamera, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoardState } from '../shared/palya.ts';
import { COLORS, MAX_PLAYERS } from '../shared/protocol.ts';
import { FACES, FRAMES, HALF, throwDie, type Throw } from './kocka.ts';

/** Ahol a tálca lebeg, és a belső fele-méretei. */
const TRAY = { x: 0, y: 0, z: 0, hw: 5.4, hd: 3.2 };
const INK = '#10201f', q = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), none = new Matrix4().makeScale(0, 0, 0), m = new Matrix4(), up = new Vector3(0, 1, 0);

function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
/** Hol vannak a pöttyök egy lapon, -1 és 1 között. */
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
function die(): BufferGeometry {
  const parts = [tint(new RoundedBoxGeometry(HALF * 2, HALF * 2, HALF * 2, 3, 0.34), '#ffffff')];
  for (const { value, axis } of FACES) {
    const turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, axis)), r = value === 1 ? 0.34 : 0.23;
    for (const [x, z] of PIPS[value]) parts.push(tint(new CylinderGeometry(r, r, 0.03, 14).translate(x * 0.52, HALF + 0.005, z * 0.52).applyMatrix4(turn), INK));
  }
  return mergeGeometries(parts);
}

/** A jobb felső sarokban az aktív játékos kockái látszanak. A gurulás előre kiszámolt szimuláció lejátszása. */
export class Dice {
  readonly root = new Object3D();
  onknock: (force: number) => void = () => {};
  private mesh = new InstancedMesh(die(), new MeshStandardMaterial({ name: 'kocka', vertexColors: true, roughness: 0.32 }), MAX_PLAYERS * 2);
  private shade = new InstancedMesh(new CircleGeometry(HALF * 1.35, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.24, depthWrite: false }), MAX_PLAYERS * 2);
  private rolls: ({ data: Throw; t: number } | null)[] = Array(MAX_PLAYERS * 2).fill(null);
  private on = false; private slide = 0; private round = -1; private slot = -1;

  constructor() {
    const steel = new MeshStandardMaterial({ name: 'talca', color: '#8c1c30', roughness: 0.55 }), edge = new MeshStandardMaterial({ name: 'talcaperem', color: '#c2ced6', roughness: 0.22, metalness: 0.5 }), brass = new MeshStandardMaterial({ name: 'talcarez', color: '#e0a050', roughness: 0.25, metalness: 0.55 }); // Bordó bőrrel bélelt acéltálca, mint az ágy.
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, of = steel) => { const b = new Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.45), of); b.position.set(x, y, z); this.root.add(b); };
    const w = TRAY.hw + 0.5, d = TRAY.hd + 0.5;
    box(w * 2 + 1, 0.8, d * 2 + 1, 0, -0.42, 0);
    for (const s of [-1, 1]) { box(1, 2, d * 2 + 1.4, s * w, 0.2, 0, edge); box(w * 2 + 1.4, 2, 1, 0, 0.2, s * d, edge); for (const t of [-1, 1]) box(1.5, 2.4, 1.5, s * w, 0.2, t * d, brass); }
    for (let i = 0; i < MAX_PLAYERS * 2; i++) { this.mesh.setColorAt(i, new Color(COLORS[i >> 1])); this.mesh.setMatrixAt(i, none); this.shade.setMatrixAt(i, none); }
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
    this.root.add(this.shade, this.mesh);
    this.root.visible = false;
  }

  /** Megszakított dobás után akár ugyanaz a körszám következhet egy új játszmában. */
  reset(): void {
    this.on = this.root.visible = false;
    this.round = -1; this.slide = 0; this.rolls.fill(null);
  }

  set(b: BoardState): void {
    this.on = b.phase === 'dobas' && b.turn !== null && !!b.dice[b.turn];
    if (!this.on) return;
    if (b.round !== this.round || this.slot !== b.turn) { this.slot = b.turn!; this.round = b.round; this.rolls.fill(null); }
    b.dice.forEach((dice, slot) => dice?.forEach((value, n) => {
      const i = slot * 2 + n;
      if (slot !== b.turn || this.rolls[i] || !b.playing[slot]) return;
      const others = this.rolls.flatMap((r) => (r ? [{ x: r.data.x, z: r.data.z }] : []));
      this.rolls[i] = { data: throwDie(value, TRAY, others, Math.random), t: -n * 0.07 };
    }));
  }

  /** A dobótálca a jobb felső sarokban marad, miközben a kamera a pályát mutatja. */
  anchor(camera: PerspectiveCamera): void {
    if (!this.root.visible) return;
    const distance = 12, height = 2 * distance * Math.tan(camera.fov * Math.PI / 360);
    const depth = p.set(0,0,-distance).applyMatrix4(camera.projectionMatrix).z;
    this.root.position.set(1 - 0.47 / camera.aspect, 0.65, depth).unproject(camera);
    this.root.quaternion.copy(camera.quaternion);
    this.root.rotateX(Math.PI / 2);
    this.root.scale.setScalar(height * 0.028 * this.slide);
  }
  update(dt: number): void {
    this.slide += ((this.on ? 1 : 0) - this.slide) * (1 - Math.exp(-7 * dt));
    this.root.visible = this.slide > 0.02;
    if (!this.root.visible) return;

    this.rolls.forEach((r, i) => {
      const before = r ? Math.floor(Math.max(0, r.t) * 60) : 0;
      if (r) r.t += dt;
      if (!r || r.t < 0) { this.mesh.setMatrixAt(i, none); this.shade.setMatrixAt(i, none); return; }
      const f = Math.min(FRAMES - 1, r.t * 60), a = Math.floor(f), d = r.data.frames;
      const now = a;
      if (r.data.hits.some((h) => h > before && h <= now)) this.onknock(1 - a / FRAMES);
      const o = a * 7;
      p.set(d[o], d[o + 1], d[o + 2]); q.set(d[o + 3], d[o + 4], d[o + 5], d[o + 6]);
      this.mesh.setMatrixAt(i, m.compose(p, q, one));
      const k = Math.max(0, 1 - (p.y - HALF) / 9);
      this.shade.setMatrixAt(i, m.makeScale(k, 1, k).setPosition(p.x, 0.02 + i * 0.001, p.z));
    });
    this.mesh.instanceMatrix.needsUpdate = this.shade.instanceMatrix.needsUpdate = true;
  }
}
/** Ennyi mp után áll meg egy kocka: addig a szám sem jelenik meg máshol. */
export const ROLL_TIME = FRAMES / 60 + 0.1;
