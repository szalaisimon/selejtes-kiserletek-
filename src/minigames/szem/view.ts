import {
  BackSide, BoxGeometry, BufferAttribute, CircleGeometry, Color, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS } from '../../shared/protocol.ts';
import { Kedv, szemanyag, Zapor, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import { backdrop, parts, shadowCatcher } from '../diszlet.ts';
import { glow } from '../premium.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { JUMP, TIMING } from './rules.ts';
import { ALMOS, eyeAt, FULL, GYOGY, IDEGES, PIPE_Y, RADIUS, TOPS, type Eye as EyeState, type Pose, type SzemState } from './state.ts';

const PIPE_Z = -1.9, SHELF_Y = -0.34, DOTS = 11;
/** Hol ülnek a hason, ha egy, kettő vagy három van belőlük, és mekkorák. A test csontjához képest. */
const LAYOUT: { r: number; at: [number, number][] }[] = [
  { r: 0.4, at: [[0, 0.14]] },
  { r: 0.36, at: [[-0.37, 0.14], [0.37, 0.14]] },
  { r: 0.33, at: [[-0.38, 0.3], [0.38, 0.3], [0, -0.05]] },
];
/** Ennyire domborodik előre a hasuk, a modellekből mérve. */
const BELLY = [0.42, 0.4, 0.56, 0.68, 0.42, 0.4];

interface Eye { root: Group; ball: Mesh; upper: Mesh; lower: Mesh }
/** Egy rész minden hálója egyetlen, csúcsonként színezett hálóban: a sok szemgolyó így olcsó. */
function bake(node: Object3D): BufferGeometry {
  const list: BufferGeometry[] = [], back = new Matrix4();
  node.updateWorldMatrix(true, true);
  back.copy(node.matrixWorld).invert();
  node.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = (o.geometry as BufferGeometry).clone().applyMatrix4(new Matrix4().multiplyMatrices(back, o.matrixWorld)), { color } = o.material as MeshStandardMaterial;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.getAttribute('position').count, tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(tint, i * 3);
    g.setAttribute('color', new BufferAttribute(tint, 3));
    list.push(g);
  });
  return mergeGeometries(list);
}
/** `open`: 0 csukva, 1 nyitva, 1,5 ijedten kidülled. `x`, `y`: merre néz, -1 és 1 között. */
function gaze(e: Eye, open: number, x: number, y: number): void {
  e.ball.rotation.set(-y * 0.5, x * 0.55, 0);
  e.upper.rotation.x = 0.25 - 0.95 * open;
  e.lower.rotation.x = 0.25 + 0.5 * open;
}
const unit = (n: number) => Math.max(-1, Math.min(1, n));
/** Pislogás: a ciklus végén egy pillanatra becsukódik. */
const blink = (time: number, every: number) => { const t = time % every; return t > 0.16 ? 1 : Math.abs(t / 0.08 - 1); };
/** Rugó: 1-ről indul, túllendülve nullára csillapodik. */
const spring = (t: number, stiff: number, damp: number) => Math.exp(-damp * t) * Math.cos(stiff * t);

/** Egy csont felfújása erre az egy képkockára. A `restore` nélkül a pocak a többi játékban is megmaradna, mert az animáció nem ír felül mindent. */
class Swell {
  private readonly base = new Vector3();
  private set = false;
  constructor(readonly bone: Object3D) {}
  by(x: number, y: number, z: number): void {
    this.restore();
    this.base.copy(this.bone.scale);
    this.bone.scale.set(this.base.x * x, this.base.y * y, this.base.z * z);
    this.set = true;
  }
  restore(): void { if (this.set) this.bone.scale.copy(this.base); this.set = false; }
}

export async function loadSzem(load: Load): Promise<View<SzemState>> {
  const shot: Shot = { x: 0, y: 3.6, z: 0, width: 16.2, height: 8.5, pitch: 7, fov: 20, tavol: 1.2 };
  const [wall, model] = await Promise.all([backdrop('szem', shot), load('labor/szem')]);
  const part = parts(model, 'szem', 'szem_golyo', 'szem_felso', 'szem_also', 'hasiszem', 'hasiszem_golyo', 'hasiszem_felso', 'hasiszem_also', 'szaj', 'tabla', 'cedula', 'fedo1', 'fedo2', 'fedo3', 'fedo4', 'fedo5', 'fedo6');
  const root = new Group(), white = szemanyag();
  root.add(wall, shadowCatcher(30, 10, 0, SHELF_Y, 0, 0.26), model);
  part.szem.visible = part.hasiszem.visible = false;

  const maker = (golyo: Object3D, felso: Object3D, also: Object3D) => {
    const ball = bake(golyo), top = bake(felso), low = bake(also);
    for (const g of [top, low]) g.deleteAttribute('color');
    return (color: Color): Eye => {
      const lid = zsele(color, { atlatszo: 1, feny: 0.7 }), e = { root: new Group(), ball: new Mesh(ball, white), upper: new Mesh(top, lid), lower: new Mesh(low, lid) };
      e.ball.castShadow = true;
      e.root.add(e.ball, e.upper, e.lower);
      return e;
    };
  };
  const big = maker(part.szem_golyo, part.szem_felso, part.szem_also), small = maker(part.hasiszem_golyo, part.hasiszem_felso, part.hasiszem_also);
  const tint = COLORS.map((c) => new Color(c)), steel = new Color('#57aee2');
  const dots = new SphereGeometry(0.17, 14, 10);
  /** A repülő szemek: a külső csomópont nyúlik meg a röpte irányában, a belső forog. */
  const flyers = [0, 1, 2].map(() => {
    const eye = big(steel), at = new Group(), stretch = new Group(), turn = new Group(), color = zsele('#ffffff', { atlatszo: 0.85 });
    turn.add(eye.root); stretch.add(turn); at.add(stretch);
    const trail = Array.from({ length: DOTS }, () => new Mesh(dots, color));
    // Gyógyszem: zöld derengés és kereszt a tetején. Ideges szem: piros derengés. Álmos: buborék az orra fölött.
    const feny = glow(at, '#5dff9a', 4.4), jel = new Group(), zold = new MeshBasicMaterial({ color: '#19c25e', toneMapped: false }), feher = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    for (const [w, h] of [[0.86, 0.3], [0.3, 0.86]]) { const a = new Mesh(new BoxGeometry(w, h, 0.1), zold), b = new Mesh(new BoxGeometry(w + 0.16, h + 0.16, 0.08), feher); b.position.z = -0.03; jel.add(b, a); }
    jel.position.set(0, 1.35, 0.4); at.add(jel); feny.position.z = -0.7;
    const zzz = [0, 1, 2].map((k) => { const m = new Mesh(new SphereGeometry(0.13 + 0.06 * k, 14, 10), new MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.85, toneMapped: false })); at.add(m); return m; });
    root.add(at, ...trail);
    return { eye, at, stretch, turn, feny, jel, zzz, trail, color, lid: new Color(), clock: 0, key: '', nyitva: 1, nx: 0, ny: 0 };
  });
  const seats = tint.map((c, i) => {
    const lid = c.clone().multiplyScalar(0.72), belly = Array.from({ length: FULL }, () => small(lid));
    root.add(...belly.map((b) => b.root));
    const node = part[`fedo${i + 1}` as 'fedo1'], rings: Mesh[] = [];
    node.traverse((o) => { if (!(o instanceof Mesh)) return; o.receiveShadow = true; if ((o.material as MeshStandardMaterial).name.startsWith('jel')) rings.push(o); });
    // Fényoszlop a célpont mögött: felfelé elhalványul, a figurát nem takarja.
    const tube = new CylinderGeometry(1.02, 0.92, 3.1, 40, 1, true), n = tube.getAttribute('position').count, fade = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) { c.toArray(fade, k * 4); fade[k * 4 + 3] = tube.getAttribute('position').getY(k) < 0 ? 1 : 0; }
    tube.setAttribute('color', new BufferAttribute(fade, 4));
    const beam = new Mesh(tube, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: BackSide, toneMapped: false }));
    const shade = new Mesh(new CircleGeometry(1, 36), new MeshBasicMaterial({ color: '#10201f', transparent: true, depthWrite: false, toneMapped: false }));
    shade.rotation.x = -Math.PI / 2;
    root.add(beam, shade);
    return { belly, node, rings, beam, shade, now: 'ures' as Pose, t: 9, bonk: 9, dip: 0, arny: 0, fenyes: 0 };
  });

  const loccs = new Zapor(60, 'csepp', 0.8), kedv = new Kedv(COLORS.length);
  root.add(loccs.mesh);
  /** Mióta megy a kör, és mióta nyelt valaki. */
  let kezdet = 0, porul = 9, porulJart = -1;
  let bones: { body: Object3D; mouthBone: Object3D; chest: Swell; head: Swell; mouth: Swell }[] = [];
  // Rajzoláskor a csontok helye már ki van számolva, így itt vissza lehet állítani őket.
  wall.onBeforeRender = () => { for (const b of bones) { b.chest.restore(); b.head.restore(); b.mouth.restore(); } };
  const at = new Vector3(), look = new Vector3(), mouth = new Vector3(), upright = new Quaternion(), color = new Color(), pale = new Color('#ffffff');
  /** Mennyire leng a tábla és a cédula. Bomba és nyelés meglöki. */
  let sway = 0, swing = 0;

  /** Egy röpte pontja térben: a csőből a sor fölé ér ki. */
  const path = (e: EyeState, t: number, out: Vector3) => { const p = eyeAt(e, t); return out.set(p.x, p.y, e.from < 0 ? PIPE_Z * (1 - smooth(t / e.len * 1.5)) : 0); };

  function fly(f: typeof flyers[number], e: EyeState, ctx: ViewContext, spots: readonly { x: number }[]): void {
    const { dt, time, poses, particles } = ctx, key = `${e.phase}${e.from}${e.to}${e.x0}${e.y0}`;
    // Saját óra: a hálózat egyenetlensége nem rántja meg a legfontosabb mozgó tárgyat.
    if (key !== f.key || Math.abs(e.t - f.clock) > 0.12) {
      if (key !== f.key && e.phase === 'repul' && e.from >= 0) {
        seats[e.from].bonk = 0;
        particles.burst(e.x0, e.y0 - RADIUS, 0.3, 3 + Math.round(9 * e.q), '#ffffff', 4 + 7 * e.q);
        loccs.burst(e.x0, e.y0 - RADIUS, 0.5, 5 + Math.round(9 * e.q), COLORS[e.from], 3 + 5 * e.q, 0.13, SHELF_Y);
        if (e.q > 0.6) sway = Math.min(0.3, sway + 0.12);
      } else if (key !== f.key && e.phase === 'repul' && e.from === -2) particles.burst(e.x0, e.y0, 0.6, 9, '#ffffff', 4); // Megcsikordul a levegőben.
      f.key = key; f.clock = e.t;
    } else f.clock += dt + (e.t - f.clock) * 0.12;
    const t = f.clock, k = clamp01(t / e.len), flying = e.phase === 'repul';
    f.at.visible = e.phase !== 'var' && !(e.phase === 'nyel' && t > TIMING.gulp) && !(e.phase === 'el' && t > 1.2);
    let open = blink(time, 2.3), gx = 0, gy = 0, size = 1, long = 0, angle = 0, spin = 0, roll = 0;
    if (e.phase === 'cso') {
      const peek = smooth(t / 0.22);
      f.at.position.set(0, PIPE_Y + 1.15 * (1 - peek), PIPE_Z);
      // Már a csőből azt nézi, akihez menni fog.
      gx = t < 0.2 ? 0 : unit(e.x1 * 0.25); gy = -0.9; open = 0.3 + 1.1 * peek;
    } else if (flying) {
      path(e, t, at); path(e, t + 0.05, look);
      f.at.position.copy(at);
      look.sub(at);
      const speed = Math.hypot(look.x, look.y) / 0.05;
      angle = Math.atan2(look.y, look.x);
      long = Math.min(0.3, speed * 0.014) * (k < 1 ? 1 : 0);
      const hop = e.from >= 0;
      // Fejelés után összelapul és bukfencezik egyet, aztán a célpontra mered, egyre rémültebben. A bomba az útja végéig pörög.
      if (hop && t < 0.1) { const s = 0.3 * (1 - t / 0.1); long = long * (t / 0.1) + s; angle = t < 0.05 ? 0 : angle; }
      const way = Math.sign(e.x1 - e.x0) || 1;
      if (hop && e.q > 0.6) roll = -way * Math.PI * 4 * (1 - (1 - k) ** 1.4);
      else if (hop) spin = Math.PI * 2 * (1 - (1 - clamp01(k / 0.5)) ** 2);
      gx = unit((e.x1 - at.x) * 0.4);
      gy = -0.35 - 0.65 * smooth(k * 1.6);
      open = hop && t < 0.12 ? 0.12 : 1 + 0.5 * smooth((k - 0.45) * 2);
      // Cselre készül: hunyorítva már arra sandít, akihez valójában megy. Aztán pördül egyet.
      if (e.csel >= 0 && k > 0.12) { gx = Math.sign(spots[e.csel].x - at.x); gy = 0.1; open = 0.62;
        // A megkezdett bukfencet gyorsan befejezi, nem áll meg benne.
        const m = smooth((k - 0.12) / 0.1);
        spin += ((hop && e.q <= 0.6 ? Math.PI * 2 : 0) - spin) * m; roll += ((hop && e.q > 0.6 ? -way * Math.PI * 2 : 0) - roll) * m;
      }
      if (e.from === -2) { roll = -way * Math.PI * 2 * smooth(k / 0.35); if (t < 0.1) open = 0.12; }
    } else if (e.phase === 'nyel') {
      const p = poses[e.to], j = clamp01(t / TIMING.gulp), b = bones[e.to];
      b.mouthBone.getWorldPosition(mouth);
      f.at.position.set(e.x0 + (p.x - e.x0) * j, e.y0 + (mouth.y - e.y0) * j ** 1.5, 1.35 * Math.sin(Math.PI * 0.8 * j));
      size = 1 - 0.68 * smooth((j - 0.35) / 0.65);
      open = 1.5; gy = 0.9;
      angle = Math.PI / 2; long = 0.25 * j;
    } else if (e.phase === 'el') { f.at.position.set(e.x0, e.y0 + 13 * t, 0); angle = Math.PI / 2; long = 0.25; open = 1.5; gy = -0.6; }
    f.jel.visible = e.fajta === GYOGY; f.feny.visible = e.fajta === GYOGY || e.fajta === IDEGES;
    f.feny.material.color.set(e.fajta === GYOGY ? '#5dff9a' : '#ff5a4a'); f.feny.material.opacity = 0.55 + 0.3 * Math.sin(time * (e.fajta === GYOGY ? 6 : 19));
    f.jel.scale.setScalar(1 + 0.14 * Math.sin(time * 7));
    f.zzz.forEach((m, j) => { const u = (time * 0.7 + j / 3) % 1; m.visible = e.fajta === ALMOS; m.position.set(0.7 + 0.5 * u + 0.1 * Math.sin(time * 3 + j), 0.8 + 1.1 * u, 0.3); m.scale.setScalar(0.4 + 0.8 * u); });
    if (e.fajta === ALMOS && e.phase !== 'nyel') open = Math.min(open, 0.42 + 0.1 * Math.sin(time * 2));
    if (e.fajta === IDEGES && e.phase !== 'nyel') { open = 1.5; f.at.position.x += 0.05 * Math.sin(time * 61); f.at.position.y += 0.04 * Math.sin(time * 73); }
    f.stretch.rotation.z = angle;
    f.stretch.scale.set(size * (1 + long), size * (1 - long * 0.62), size);
    f.turn.rotation.set(spin, 0, roll - angle);
    const puha = 1 - Math.exp(-34 * dt);
    f.nyitva += (open - f.nyitva) * puha; f.nx += (gx - f.nx) * puha; f.ny += (gy - f.ny) * puha;
    gaze(f.eye, f.nyitva, f.nx, f.ny);
    // A szemhéja annak a színét veszi föl, akihez megy.
    const to = e.to >= 0 && e.phase !== 'el' ? tint[e.to] : steel;
    f.lid.lerp(to, 1 - Math.exp(-30 * dt));
    (f.eye.upper.material as ShaderMaterial).uniforms.szin.value.copy(f.lid);
    // A csíkja annak a színe, aki küldte.
    f.color.uniforms.szin.value.copy(e.from >= 0 ? tint[e.from] : pale).lerp(pale, 0.2);
    f.trail.forEach((d, j) => {
      const back = t - (0.05 + 0.04 * j);
      d.visible = flying && back > 0 && k < 1;
      if (!d.visible) return;
      path(e, back, d.position);
      d.position.z -= 0.5;
      d.scale.setScalar((1 + 1.6 * e.q) * (1 - j / DOTS));
    });
  }

  return {
    root, shot, background: '#d3ece4', shadows: true,
    reset() { for (const f of flyers) { f.key = ''; f.lid.copy(steel); } for (const s of seats) { s.now = 'ures'; s.t = s.bonk = 9; } sway = kezdet = 0; porul = 9; loccs.clear(); kedv.reset(); },
    handle(e, { poses, particles }) {
      if (e.type !== 'safe' || !poses[e.slot]) return;
      const p = poses[e.slot]; particles.burst(p.x, 1.6, 0.8, 22, '#5dff9a', 7); loccs.burst(p.x, 1.2, 0.8, 10, '#ffffff', 5, 0.2, SHELF_Y);
    },
    update(s: SzemState, ctx: ViewContext) {
      const { poses, time, dt } = ctx;
      loccs.update(dt); kezdet += dt; porul += dt;
      if (!bones.length) bones = poses.map(({ node }) => {
        const [body, head, lips] = ['body', 'head', 'mouth'].map((name) => node.getObjectByName(name)!);
        return { body, mouthBone: lips, chest: new Swell(body), head: new Swell(head), mouth: new Swell(lips) };
      });
      s.eyes.forEach((e, n) => fly(flyers[n], e, ctx, poses));
      const peeking = s.eyes.find((e) => e.phase === 'cso');
      part.szaj.scale.x = part.szaj.scale.z = 1 + (peeking ? 0.13 * Math.sin(Math.PI * clamp01(peeking.t / 0.3)) : 0);
      sway *= Math.exp(-0.9 * dt); swing += dt * 4.2;
      part.tabla.rotation.z = (0.012 + sway * 0.5) * Math.sin(swing);
      part.cedula.rotation.z = (0.03 + sway) * Math.sin(swing * 1.5 + 1);

      for (let i = 0; i < poses.length; i++) {
        const q = poses[i], pose = s.pose[i], seat = seats[i], b = bones[i], n = s.eaten[i], on = pose !== 'ures';
        if (pose !== seat.now) { seat.now = pose; seat.t = 0; if (pose === 'nyel') { sway = Math.min(0.3, sway + 0.05); porul = 0; porulJart = i; } if (pose === 'ki') { porul = 0; porulJart = i; loccs.burst(q.x, 1.2, 0.6, 10, COLORS[i], 4, 0.16, 0); } }
        seat.t += dt; seat.bonk += dt;
        const t = seat.t, k = s.eyes.findIndex((e) => e.to === i && e.phase === 'repul'), mine = k >= 0, near = mine ? clamp01(flyers[k].clock / s.eyes[k].len) : 0;
        const called = mine || s.eyes.some((e) => e.to === i && e.phase === 'cso');
        seat.node.visible = on; 
        // A fénye és a szem árnyéka azonnal ott van, elmúlni viszont elhalkul.
        seat.fenyes = called ? Math.min(1, seat.fenyes + dt / 0.06) : seat.fenyes * Math.exp(-14 * dt); seat.arny = mine ? 0.1 + 0.42 * near ** 2 : seat.arny * Math.exp(-14 * dt);
        seat.beam.visible = on && seat.fenyes > 0.02; seat.shade.visible = on && seat.arny > 0.01;
        seat.belly.forEach((e, j) => { e.root.visible = on && j < n; });
        if (!on) continue;

        // A fedő: a célponté világít, elrugaszkodáskor és érkezéskor megbillen.
        const press = pose === 'ugrik' ? 0.09 * Math.exp(-16 * t) : pose === 'erkezik' || pose === 'szedul' ? 0.09 * Math.exp(-14 * t) : 0;
        seat.node.position.set(q.x, -press, 0);
        for (const m of seat.rings) {
          const paint = m.material as MeshStandardMaterial, pulse = 0.5 + 0.5 * Math.sin(time * 7);
          paint.color.copy(tint[i]);
          if (pose === 'ki') paint.color.lerp(color.set('#8b9aa3'), 0.85);
          paint.emissive.copy(tint[i]).multiplyScalar(called ? 0.55 + 0.6 * pulse : 0);
        }
        seat.beam.position.set(q.x, 1.55, 0);
        (seat.beam.material as MeshBasicMaterial).opacity = (0.6 + 0.4 * near) * seat.fenyes;
        // A szem árnyéka a helyén: ahogy közeledik, összehúzódik és sötétedik.
        seat.shade.position.set(q.x, 0.03, 0);
        if (mine) seat.shade.scale.setScalar(1.12 - 0.4 * near);
        (seat.shade.material as MeshBasicMaterial).opacity = seat.arny;

        // Mozdulatok. A magasságot a szerver adja, itt a test nyúlása, lapulása, dőlése.
        let clip: Clip = 'Idle', tall = 1, lean = 0, tilt = 0;
        const side = q.x > 0 ? 1 : -1;
        if (pose === 'ugrik') {
          clip = 'Jump';
          tall = t < JUMP.up ? 1 + 0.3 * Math.sin(Math.PI * clamp01((t + 0.04) / 0.3)) : 1 - 0.07 * clamp01((t - JUMP.up) / 0.2);
          lean = t < JUMP.up ? -0.16 * smooth(t / 0.1) : 0.12;
        } else if (pose === 'erkezik') tall = 1 - 0.26 * spring(t, 18, 12);
        else if (pose === 'szedul') {
          clip = 'Hit';
          tall = 1 - 0.32 * spring(t, 18, 9);
          tilt = 0.22 * Math.sin(t * 17) * smooth(t / 0.1);
          lean = 0.2 * (1 - clamp01(t / JUMP.miss));
        } else if (pose === 'nyel') {
          const full = t - TIMING.gulp;
          tall = full < 0 ? 1 + 0.12 * smooth(t / 0.12) : 1 - 0.24 * spring(full, 22, 7);
          lean = full < 0 ? -0.3 * smooth(t / 0.12) : -0.3 * Math.exp(-12 * full);
        } else if (pose === 'ki') tilt = side * 1.5 * (t < 0.36 ? (t / 0.36) ** 2 : 1 - 0.14 * Math.abs(Math.sin((t - 0.36) * 11)) * Math.exp(-5 * (t - 0.36)));
        else if (mine) { tall = 1 - 0.1 * smooth((near - 0.45) * 2); lean = -0.12 * smooth(near * 2); } // Rugózva várja, felfelé néz.
        else if (t < 1) tall = 1 - 0.1 * spring(t, 18, 9);
        // Fejeléskor előrebólint és a szem súlya alatt összenyomódik.
        if (seat.bonk < 0.3) { lean += 0.5 * Math.sin(Math.PI * seat.bonk / 0.3); tall -= 0.3 * Math.exp(-18 * seat.bonk); }
        if (s.end > 0.3) clip = s.win.includes(i) ? 'Win' : pose === 'ki' ? 'Dizzy' : 'Sad';
        else if (pose === 'ki') clip = 'Dizzy';
        // Az utolsó falatnál már retteg; aki épp nyugton áll, kineveti, aki nyelt.
        else if (clip === 'Idle' && pose !== 'nyel') clip = mine && n >= FULL - 1 && near > 0.15 ? 'Fear' : !called && porul > 0.35 && porul < 1.4 && porulJart !== i ? 'Laugh' : kezdet < 1.6 && !called ? 'Wave' : 'Idle';
        q.clip = kedv.valt(i, clip, dt, called ? 0 : 7);
        const fat = 1 / Math.sqrt(Math.max(0.4, tall));
        q.node.scale.set(fat, tall, fat);
        q.node.rotation.x = lean; q.node.rotation.z = tilt;
// Oldalra dől, hogy a teli hasa felénk nézzen.
        if (pose === 'ki') { const lie = clamp01(t / 0.36); q.node.position.set(q.x + side * 1.15 * lie, 0.78 * lie, 0.25 * lie); }

        // A has: minden szemtől kerekebb, nyeléskor előbb a torok, aztán a pocak dagad meg.
        const swallowing = pose === 'nyel', full = swallowing ? t - TIMING.gulp : -1, pop = t - TIMING.pop;
        const throat = full >= 0 ? Math.sin(Math.PI * clamp01(full / 0.3)) : 0;
        const bulge = 1 + 0.07 * n + (full > 0.12 ? (pop < 0 ? 0.55 * smooth((full - 0.12) / 0.2) : 0.55 * Math.max(0, spring(pop, 20, 8))) : 0);
        b.chest.by(bulge, 1 + (bulge - 1) * 0.45, bulge);
        const cheeks = 1 + 0.35 * throat;
        b.head.by(cheeks / bulge, 1 / (1 + (bulge - 1) * 0.45), cheeks / bulge);
        const gape = swallowing ? (full < 0 ? smooth(t / 0.09) : Math.max(0, 1 - full / 0.07)) : mine && near > 0.8 ? 0.3 : 0;
        b.mouth.by(1 + 0.9 * gape, 1 + 2.6 * gape, 1 + 0.3 * gape);

        if (!n) continue;
        b.body.updateWorldMatrix(true, false);
        q.node.getWorldQuaternion(upright);
        const { r: radius, at: spots } = LAYOUT[Math.min(n, FULL) - 1];
        const seen = flyers[mine ? k : 0];
        for (let j = 0; j < spots.length; j++) {
          const e = seat.belly[j], fresh = swallowing && pop > -0.05 && j === n - 1 ? Math.max(0, pop) : 9, [sx, sy] = spots[j];
          e.root.position.set(sx, sy, BELLY[i] - 0.3 * sx * sx).applyMatrix4(b.body.matrixWorld);
          e.root.quaternion.copy(upright);
          e.root.rotateY(sx * 0.6);
          e.root.scale.setScalar(radius * (1 - spring(fresh, 20, 9)));
          look.copy(seen.at.position).sub(e.root.position);
          const watching = seen.at.visible && fresh > 0.5 && pose !== 'ki';
          const lids = fresh < 0.5 ? 1.5 : pose === 'ki' ? 0.35 * blink(time + j, 3) : blink(time + i * 0.7 + j * 1.1, 2.6 + j * 0.3) * (mine && near > 0.7 ? 1.35 : 1);
          gaze(e, lids, watching ? unit(look.x * 0.3) : 0, watching ? unit(look.y * 0.25) : 0);
        }
      }
    },
  };
}
