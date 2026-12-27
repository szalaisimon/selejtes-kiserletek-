import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Shape, ShapeGeometry, Vector3 } from 'three';
import { COLORS, MAX_PLAYERS, type WorldEvent } from '../../shared/protocol.ts';
import type { Load, View, ViewContext } from '../view.ts';
import { BOX, CRATES, DROP, LIMIT, SHELF, type SzallitasState } from './state.ts';

/** A tálca magassága a lábtól: a figura feltartott kezében. */
const HEAD = 2.45, SIZE = 1.12;
const GOO = '#9dff3c', PINK = '#ff5f9c';

/** Minta tálcával. A `body` a tálcánál dől, a többi áll. */
interface Sample { node: Object3D; body: Object3D }
/** A fejről lerepülő minta: leborult, vagy leadták. */
interface Loose extends Sample { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; axis: Vector3; done: boolean; delivered: boolean }

export async function loadSzallitas(load: Load): Promise<View<SzallitasState>> {
  const [cargo, pad, crate] = await Promise.all([load('minijatek/rakomany'), load('minijatek/leado'), load('kellek/lada')]);
  return new SzallitasView(cargo, pad, crate);
}

class SzallitasView implements View<SzallitasState> {
  readonly root = new Group();
  private readonly pad: Object3D;
  /** A lap világító része. Csak a hálót jegyezzük meg, az anyaga minőségi szintenként más. */
  private readonly glow: Mesh[] = [];
  private readonly arrow = arrow();
  private readonly shelf: (Sample & { grown: number })[];
  /** Fejenként: a vitt minta, az irányjelző, és mennyi idő telt el a felvétel óta. */
  private readonly carried: (Sample & { t: number; from: number; sweat: number })[];
  private readonly alarms = COLORS.map(alarm);
  private readonly pointers: Mesh<ShapeGeometry, MeshBasicMaterial>[];
  private readonly loose: Loose[];
  private readonly puddles: { mesh: Mesh<ShapeGeometry, MeshBasicMaterial>; t: number }[];
  private readonly lean: Vector3[] = Array.from({ length: MAX_PLAYERS }, () => new Vector3());
  private readonly axis = new Vector3();
  private next = 0; private nextPuddle = 0; private flash = 0;

  constructor(cargo: Object3D, pad: Object3D, crate: Object3D) {
    for (const m of [cargo, pad, crate]) m.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
    const sample = (): Sample => { const node = cargo.clone(); this.root.add(node); return { node, body: node.getObjectByName('mozgo') ?? node }; };
    this.pad = pad;
    pad.traverse((o) => { if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && o.material.name === 'zold_feny') this.glow.push(o); });
    this.root.add(pad, this.arrow, ...this.alarms);
    for (const { x, z } of [...SHELF.z.map((z) => ({ x: SHELF.x, z })), ...CRATES]) {
      const node = crate.clone();
      node.position.set(x, 0, z);
      this.root.add(node);
    }
    this.shelf = SHELF.z.map((z) => { const s = sample(); s.node.position.set(SHELF.x, BOX, z); return { ...s, grown: 1 }; });
    this.carried = COLORS.map(() => { const s = sample(); s.node.scale.setScalar(SIZE); return { ...s, t: 0, from: 0, sweat: 0 }; });
    this.loose = COLORS.map(() => ({ ...sample(), t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, axis: new Vector3(1, 0, 0), done: true, delivered: false }));
    this.pointers = COLORS.map((color) => {
      const m = new Mesh(pointer(), new MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false }));
      this.root.add(m);
      return m;
    });
    const splat = puddle();
    this.puddles = COLORS.map(() => { const mesh = new Mesh(splat, new MeshBasicMaterial({ color: GOO, toneMapped: false, transparent: true, depthWrite: false })); this.root.add(mesh); return { mesh, t: 9 }; });
    this.reset();
  }

  reset(): void {
    for (const s of [...this.carried, ...this.loose]) s.node.visible = false;
    for (const l of this.loose) l.done = true;
    for (const p of this.puddles) { p.t = 9; p.mesh.visible = false; }
    for (const p of this.pointers) p.visible = false;
    for (const a of this.alarms) a.visible = false;
    for (const s of this.shelf) s.grown = 1;
  }

  handle(e: WorldEvent, ctx: ViewContext): void {
    if (e.type !== 'drop' && e.type !== 'deliver') return;
    const c = this.carried[e.slot], pose = ctx.poses[e.slot];
    if (!c || !pose) return;
    const l = this.loose[this.next++ % this.loose.length], lean = this.lean[e.slot], s = ctx.figures[e.slot];
    c.node.visible = false;
    l.node.visible = true;
    l.done = false; l.t = 0; l.delivered = e.type === 'deliver';
    l.x = pose.x; l.y = pose.y + HEAD; l.z = pose.z;
    if (l.delivered) { l.vx = (this.pad.position.x - l.x) / 0.36; l.vz = (this.pad.position.z - l.z) / 0.36; l.vy = 3; this.flash = 1; l.body.quaternion.identity(); }
    else {
      const d = lean.length() || 1;
      l.vx = (lean.x / d) * 4 + (s?.vx ?? 0) * 0.4; l.vz = (lean.z / d) * 4 + (s?.vz ?? 0) * 0.4; l.vy = 5;
      l.axis.set(lean.z / d, 0, -lean.x / d);
    }
  }

  update(state: SzallitasState, ctx: ViewContext): void {
    const { time, dt } = ctx;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.pad.position.set(DROP.x, this.flash * 0.12, state.dropZ);
    this.pad.scale.setScalar(1 + this.flash * 0.12);
    this.arrow.position.set(DROP.x, 2.6 + Math.sin(time * 5) * 0.25, state.dropZ);
    for (const g of this.glow) (g.material as MeshStandardMaterial).emissiveIntensity = 1.6 + Math.sin(time * 5) * 0.6 + this.flash * 3;

    this.shelf.forEach((s, i) => {
      s.grown = Math.min(1, s.grown + dt * 2.2);
      s.node.scale.setScalar(Math.max(0.01, 0.9 * s.grown));
      s.body.rotation.z = Math.sin(time * 2.1 + i * 1.7) * 0.07;
    });
    state.loads.forEach((load, i) => this.carry(i, load, ctx));
    for (const l of this.loose) if (!l.done) this.fall(l, ctx);
    for (const p of this.puddles) {
      p.t += dt;
      p.mesh.visible = p.t < 2.5;
      if (!p.mesh.visible) continue;
      p.mesh.scale.setScalar(Math.min(1, p.t * 9) * 0.95);
      p.mesh.material.opacity = Math.min(0.85, (2.5 - p.t) * 1.2);
    }
  }

  private carry(i: number, load: [number, number] | null, ctx: ViewContext): void {
    const c = this.carried[i], pose = ctx.poses[i], p = this.pointers[i], alarm = this.alarms[i], { time, dt } = ctx;
    const on = pose.shown && pose.y > -0.4;
    p.visible = on;
    if (on) { // Kis nyíl a talajgyűrűn: merre van a dolga.
      const tx = load ? DROP.x : SHELF.x, tz = load ? this.pad.position.z : Math.max(SHELF.z[0], Math.min(SHELF.z[SHELF.z.length - 1], pose.z));
      const a = Math.atan2(tx - pose.x, tz - pose.z), r = 1.28 + Math.sin(time * 7) * 0.07;
      p.position.set(pose.x + Math.sin(a) * r, 0.06, pose.z + Math.cos(a) * r);
      p.rotation.y = a;
    }
    alarm.visible = false;
    if (!load || !pose.shown) { c.node.visible = false; return; }
    if (!c.node.visible) { // Most kapta: a legközelebbi ládáról ugrik a kezébe.
      c.node.visible = true; c.t = 0; c.from = 0; c.sweat = 0;
      SHELF.z.forEach((z, k) => { if (Math.abs(z - pose.z) < Math.abs(SHELF.z[c.from] - pose.z)) c.from = k; });
      this.shelf[c.from].grown = -0.4;
    }
    c.t = Math.min(1, c.t + dt / 0.22);
    const k = c.t, hop = Math.sin(k * Math.PI) * 0.9;
    c.node.position.set(SHELF.x + (pose.x - SHELF.x) * k, BOX + (pose.y + HEAD - BOX) * k + hop, SHELF.z[c.from] + (pose.z - SHELF.z[c.from]) * k);

    const lean = this.lean[i].set(load[0], 0, load[1]), angle = lean.length(), danger = Math.min(1, angle / LIMIT);
    // A valódinál kicsit nagyobb dőlés, remegés, izzadás és jel: messziről is látszódjon, mielőtt leesik.
    const shake = danger > 0.5 ? Math.sin(time * 42 + i) * (danger - 0.5) * 0.3 : 0;
    this.axis.set(lean.z, 0, -lean.x);
    if (angle > 1e-4) c.body.quaternion.setFromAxisAngle(this.axis.multiplyScalar(1 / angle), angle * (1 + danger * 0.3) + shake); else c.body.quaternion.identity();
    if (danger > 0.6) {
      alarm.visible = time * 5 % 1 < 0.7;
      alarm.position.set(pose.x, pose.y + HEAD + 2.6, pose.z);
    }
    c.sweat += dt * danger;
    if (danger > 0.55 && c.sweat > 0.09) { c.sweat = 0; ctx.particles.burst(pose.x + lean.x, pose.y + HEAD + 1.4, pose.z + lean.z, 1, '#cfeaff', 4); }
  }

  private fall(l: Loose, ctx: ViewContext): void {
    const { dt, particles } = ctx;
    l.t += dt;
    l.vy -= (l.delivered ? 18 : 26) * dt;
    l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
    if (l.delivered) {
      const k = Math.max(0, 1 - Math.max(0, l.t - 0.36) / 0.2);
      if (l.t > 0.36) { l.x = this.pad.position.x; l.z = this.pad.position.z; }
      l.node.position.set(l.x, Math.max(0.15, l.y), l.z);
      l.node.scale.setScalar(Math.max(0.01, k * SIZE));
      if (k <= 0) { this.stop(l); particles.burst(l.x, 0.4, l.z, 14, GOO, 6); }
      return;
    }
    l.node.position.set(l.x, l.y, l.z);
    l.node.scale.setScalar(SIZE);
    l.body.quaternion.setFromAxisAngle(l.axis, LIMIT + l.t * 5);
    const table = Math.abs(l.x) < 9 && Math.abs(l.z) < 6.5;
    if (l.y < 0.3 && l.y > -1 && table) {
      this.stop(l);
      particles.burst(l.x, 0.4, l.z, 14, PINK, 7);
      particles.burst(l.x, 0.4, l.z, 10, GOO, 5);
      const p = this.puddles[this.nextPuddle++ % this.puddles.length];
      p.t = 0; p.mesh.position.set(l.x, 0.05, l.z); p.mesh.rotation.y = l.x * 7;
    } else if (l.y < -9) this.stop(l);
  }
  private stop(l: Loose): void { l.done = true; l.node.visible = false; }
}

/** Kis háromszög, a hegye +Z felé, a padlóra fektetve. */
function pointer(): ShapeGeometry {
  const s = new Shape();
  s.moveTo(0, -0.42); s.lineTo(0.42, 0.16); s.lineTo(-0.42, 0.16);
  const g = new ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Szétfröccsent trutyi. */
function puddle(): ShapeGeometry {
  const s = new Shape();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2, r = 0.78 + Math.sin(a * 3) * 0.12 + Math.sin(a * 5 + 1) * 0.14;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Lapos jel fekete körvonallal, a kamera felé döntve. Pontonként félszélesség és magasság, fentről lefelé. */
function board(color: string, ...parts: { back: [number, number][]; front: [number, number][] }[]): Group {
  const shape = (half: [number, number][]) => {
    const s = new Shape();
    half.forEach(([x, y], i) => { s[i ? 'lineTo' : 'moveTo'](x, y); });
    for (const [x, y] of [...half].reverse()) s.lineTo(-x, y);
    return s;
  };
  const g = new Group();
  const back = new Mesh(new ShapeGeometry(parts.map((p) => shape(p.back))), new MeshBasicMaterial({ color: '#10201f', toneMapped: false }));
  const front = new Mesh(new ShapeGeometry(parts.map((p) => shape(p.front))), new MeshBasicMaterial({ color, toneMapped: false }));
  front.position.z = 0.03;
  g.add(back, front);
  g.rotation.x = -0.87;
  return g;
}
/** A leadó fölött, hogy a tömegben is látszódjon. */
const arrow = () => board(GOO, { back: [[0.5, 0.93], [0.5, 0.18], [1.08, 0.18], [0, -1.14]], front: [[0.36, 0.8], [0.36, 0.05], [0.8, 0.05], [0, -0.93]] });
/** Felkiáltójel: mindjárt leesik. */
const alarm = () => board('#edf2ee',
  { back: [[0.36, 0.85], [0.24, -0.2]], front: [[0.23, 0.73], [0.13, -0.09]] },
  { back: [[0.27, -0.24], [0.27, -0.76]], front: [[0.15, -0.35], [0.15, -0.65]] });
