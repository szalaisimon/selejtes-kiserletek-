import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector3 } from 'three';
import { shield } from '../../display/effects.ts';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, plain } from '../diszlet.ts';
import { Kedv, Rugo, Zapor, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../view.ts';
import { ARANY, dropKind, dropX, dropZ, FREE, MAX_DROPS, type CsikState, type Mark } from './state.ts';
import { Ribbon } from './szalag.ts';

/** Fenéken csúszik, hátradőlve: így felülről is az arca látszik. */
const LEAN = -0.95, FLAT = -1.45;
/** Ekkora a figura, és ennyire van a lábától a közepe. */
const SIZE = 1.22, MIDDLE = 1.05;
/** Az asztal cseppjeinek színe: senkié sem. */
const NEUTRAL = '#12c7bd';
const BIG = 0.52;
/** Ennyi mp alatt szívódik fel a halott, és utána semmi sem látszik belőle, amíg vissza nem pottyan. */
const MELT = 1.1;
/** Ennyi felszedett csepp röpülhet egyszerre a gazdájához: a helyére közben már új pottyanhat. */
const REPUL = 24;

/** Nyíl az asztalon, +Z felé mutat. */
function arrow(): ShapeGeometry {
  const s = new Shape();
  s.moveTo(-0.3, 0); s.lineTo(-0.3, 0.8); s.lineTo(-0.85, 0.8); s.lineTo(0, 1.9); s.lineTo(0.85, 0.8); s.lineTo(0.3, 0.8); s.lineTo(0.3, 0); s.closePath();
  const g = new ShapeGeometry(s);
  g.rotateX(-Math.PI / 2).rotateY(Math.PI);
  return g;
}
/** Trutyicsepp: egységnyi sugarú, kövér, kissé hullámos dombocska. */
function blob(): BufferGeometry {
  const around = 28, rows = 7, pos: number[] = [0, 1, 0], index: number[] = [];
  for (let r = 1; r <= rows; r++) for (let i = 0; i < around; i++) {
    const a = i / around * Math.PI * 2, f = Math.sin(r / rows * Math.PI / 2), h = Math.cos(r / rows * Math.PI / 2), lobe = 1 + f ** 3 * (0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 3));
    pos.push(Math.cos(a) * f * lobe, h ** 0.8, Math.sin(a) * f * lobe);
    const b = 1 + (r - 1) * around, next = (i + 1) % around;
    if (r === 1) index.push(0, 1 + next, 1 + i);
    else index.push(b - around + i, b - around + next, b + i, b - around + next, b + next, b + i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** Kis arany korona az állás vezetőjének. */
function crown(): Group {
  const g = new Group(), gold = new MeshStandardMaterial({ color: '#ffc21a', roughness: 0.25, metalness: 0.35, emissive: '#7a4a00', emissiveIntensity: 0.6 });
  g.add(new Mesh(new CylinderGeometry(0.52, 0.42, 0.34, 20), gold));
  const band = new Mesh(new CylinderGeometry(0.47, 0.45, 0.16, 20), new MeshStandardMaterial({ color: '#7a1030', roughness: 0.5, metalness: 0 }));
  band.position.y = -0.2;
  g.add(band);
  const spike = new CylinderGeometry(0, 0.2, 0.5, 6), ball = new SphereGeometry(0.12, 10, 8);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, s = new Mesh(spike, gold), b = new Mesh(ball, gold);
    s.position.set(Math.cos(a) * 0.46, 0.3, Math.sin(a) * 0.46);
    b.position.set(Math.cos(a) * 0.5, 0.54, Math.sin(a) * 0.5);
    g.add(s, b);
  }
  g.scale.setScalar(1.15);
  return g;
}

export async function loadCsik(): Promise<View<CsikState>> {
  const shot: Shot = { x: 0, y: 0, z: -0.75, width: 30.4, height: 17.1, pitch: 66, fov: 16, tavol: 1.1 };
  const root = new Group(), board = await backdrop('csik', shot), puddle = blob();

  // Az összes csepp egyetlen háló: hely, méret és szín szerint sokszorozva.
  const drops = new InstancedMesh(puddle, zsele('#ffffff', { atlatszo: 0.95 }), MAX_DROPS + REPUL);
  drops.instanceMatrix.setUsage(DynamicDrawUsage);
  drops.frustumCulled = false;
  const tints = [...COLORS, NEUTRAL, '#ffc400'].map((c, i) => new Color(c).multiplyScalar(i >= FREE ? 1 : 0.94));
  for (let i = 0; i < MAX_DROPS + REPUL; i++) drops.setColorAt(i, tints[FREE]);
  const blobs = Array.from({ length: MAX_DROPS + REPUL }, (_, i) => ({ code: 0, x: 0, z: 0, size: new Rugo(0, 2.6, 0.32), to: -1, spin: i * 2.4, ugrik: 1, y: 0 }));

  const trails = COLORS.map((c) => new Ribbon(c)), sign = arrow(), arrows = COLORS.map((c) => new Mesh(sign, plain(c))), bubbles = COLORS.map(() => shield()), top = crown();
  const splats = COLORS.map((c, i) => { const m = new Mesh(puddle, zsele(tints[i])); m.rotation.y = i * 1.3; m.visible = false; return m; });
  const loccs = new Zapor(72, 'csepp', 0.8), kedv = new Kedv(COLORS.length);
  root.add(board, ...trails.flatMap((t) => [t.shade, t.mesh]), drops, loccs.mesh, ...splats, ...arrows, ...bubbles, top);

  let crowned = -1, pop = 0, ropte = 0, dontetlen = 0, korona = 0, kovetkezo = 0;
  top.userData.nyers = true; top.visible = false;
  /** A korona az előző fejről röpül át: innen indult, és ennyi van hátra. */
  const honnan = new Vector3();
  const guy = COLORS.map(() => ({ mark: 'ures' as Mark, since: 0, yaw: 0, tilt: LEAN, roll: 0, ved: 0, length: 0, bite: 0, nevet: 0, lep: new Rugo(1, 2.6, 0.3) }));
  const turn = new Euler(), matrix = new Matrix4(), place = new Vector3(), quat = new Quaternion(), size = new Vector3(), up = new Vector3(0, 1, 0);

  return {
    root, shot, background: '#cdebe0', shadows: false,
    reset() {
      crowned = -1; pop = ropte = dontetlen = korona = 0; top.visible = false; loccs.clear(); kedv.reset();
      for (const t of trails) t.clear();
      for (const b of blobs) { b.code = 0; b.size.ide(0); b.ugrik = 1; b.to = -1; }
      for (const g of guy) { g.mark = 'ures'; g.since = 0; g.length = 0; g.ved = 0; }
    },
    handle(e) { if (e.type === 'score' && trails[e.slot]) { trails[e.slot].flash = 1; guy[e.slot].nevet = 1.3; } },
    update(s: CsikState, { poses, figures, time, dt, particles }: ViewContext) {
      const { king } = s;
      loccs.update(dt);
      if (king >= 0 && king !== crowned) { ropte = top.visible ? 1 : 0; honnan.copy(top.position); crowned = king; pop = 1; particles.burst(poses[king].x, 2.5, poses[king].z, 10, '#ffc21a', 6); }
      // Egy pillanatnyi holtverseny alatt marad a fején, különben minden cseppnél eltűnne és újra kinőne.
      dontetlen = king >= 0 ? 0 : dontetlen + dt;
      const viseli = crowned >= 0 && dontetlen < 0.4 && s.marks[crowned] !== 'kint' && s.marks[crowned] !== 'ures';
      korona += ((viseli ? 1 : 0) - korona) * (1 - Math.exp(-(viseli ? 14 : 20) * dt));
      top.visible = korona > 0.02;
      pop = Math.max(0, pop - 1.6 * dt); ropte = Math.max(0, ropte - dt / 0.4);

      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], g = guy[i], m = s.marks[i] ?? 'ures', angle = figures[i].angle, dead = m === 'kint';
        if (m !== g.mark) {
          if (m === 'ved' || g.mark === 'ures') { trails[i].clear(); g.length = 0; g.yaw = angle; g.tilt = LEAN; g.lep.ide(1); }
          if (dead) loccs.burst(p.x, 0.6, p.z, 22, COLORS[i], 7.5, 0.3, 0, 1.1);
          g.mark = m; g.since = 0;
        }
        g.since += dt;
        g.nevet -= dt;
        const gone = m === 'ures' || (dead && g.since > MELT), air = p.y > 0.05;
        p.node.visible = !gone;
        p.floor = gone || dead ? null : 0;
        arrows[i].visible = !gone && !dead && (s.phase === 'be' || air);
        // Leérkezve nő köré, lüktet, és mielőtt halálossá válna minden, elfogy.
        g.ved += ((m === 'ved' ? 1 : 0) - g.ved) * (1 - Math.exp(-(m === 'ved' ? 12 : 24) * dt));
        bubbles[i].visible = g.ved > 0.02 && !gone; bubbles[i].scale.setScalar(Math.max(0.01, g.ved) * (1 + 0.07 * Math.sin(time * 16)));
        splats[i].visible = dead && !gone;
        // A halotté egy pillanat alatt cseppekre esik szét.
        g.length = dead ? g.length * Math.exp(-9 * dt) : s.len[i] ?? 0;
        if (m === 'ures' || (dead && g.length < 0.4)) trails[i].clear();
        else if (!air) trails[i].follow(p.x, p.z, angle, g.length, dt);
        if (gone) { p.node.rotation.set(0, 0, 0); continue; }

        const off = Math.atan2(Math.sin(angle - g.yaw), Math.cos(angle - g.yaw));
        // Halálkor megpördül és elterül, csúszás közben a kanyarba dől.
        g.yaw += dead ? 14 * Math.exp(-5 * g.since) * dt : off * (1 - Math.exp(-28 * dt));
        g.tilt += ((dead ? FLAT : air ? -0.25 : LEAN) - g.tilt) * (1 - Math.exp(-(dead ? 16 : 12) * dt));
        g.roll += ((dead ? 0 : Math.max(-0.5, Math.min(0.5, -off * 3))) - g.roll) * (1 - Math.exp(-12 * dt));
        g.bite = Math.max(0, g.bite - 5 * dt);
        const lie = Math.sin(g.tilt), sin = Math.sin(g.yaw), cos = Math.cos(g.yaw), melt = dead ? smooth((g.since - 0.55) / (MELT - 0.55)) : 0;
        const bob = !air && !dead ? 0.05 * Math.sin(time * 17 + i * 2) : 0, big = SIZE * (1 + 0.2 * Math.sin(Math.PI * g.bite) * (0.4 + 0.6 * g.bite)) * (1 - 0.95 * melt), hop = dead ? Math.sin(Math.PI * clamp01(g.since / 0.35)) * 1.1 : 0;
        p.node.quaternion.setFromEuler(turn.set(g.tilt, g.yaw, g.roll + bob, 'YXZ'));
        p.node.position.set(p.x - sin * lie * MIDDLE * big, p.y + hop + 0.42 * Math.abs(lie), p.z - cos * lie * MIDDLE * big);
        p.node.scale.setScalar(big);
        p.clip = kedv.valt(i, dead ? (g.since < 0.45 ? 'Hit' : 'Dizzy') : air ? 'Fall' : s.phase === 'be' ? 'Wave' : g.nevet > 0 ? 'Laugh' : 'Carry', dt);

        if (arrows[i].visible) { arrows[i].position.set(p.x + Math.sin(angle) * 1.5, 0.03, p.z + Math.cos(angle) * 1.5); arrows[i].rotation.y = angle; }
        bubbles[i].position.set(p.x, p.y + 0.8, p.z);
        if (dead) { const k = smooth(g.since / 0.35) * (1 - melt) * 1.5; splats[i].position.set(p.x, 0.012, p.z); splats[i].scale.set(k, 0.3 * k + 0.001, k); }
        if (i === crowned && !dead && top.visible) {
          // A feje fölött lebeg.
          const high = 2.3 * SIZE;
          top.position.set(p.node.position.x + sin * lie * high, p.node.position.y + Math.cos(g.tilt) * high + 0.75, p.node.position.z + cos * lie * high);
          if (ropte > 0) { const u = smooth(ropte); top.position.lerp(honnan, u); top.position.y += 2.2 * Math.sin(Math.PI * u); }
          top.rotation.set(-0.7, 0, 0.12 * Math.sin(time * 3));
        }
      }
      top.scale.setScalar(Math.max(0.01, korona) * (1.3 + 0.8 * Math.sin(Math.PI * pop) * pop));

      for (let k = 0; k < MAX_DROPS + REPUL; k++) {
        const b = blobs[k], code = k < MAX_DROPS ? s.drops[k] ?? 0 : 0;
        if (k < MAX_DROPS && code !== b.code) {
          if (b.code) {
            // Aki felvette, ahhoz röpül oda, vagy ha senki sincs a közelben, elszárad.
            const o = blobs[MAX_DROPS + kovetkezo++ % REPUL], hely = MAX_DROPS + (kovetkezo - 1) % REPUL;
            let near = 2.2;
            o.to = -1;
            for (let i = 0; i < poses.length; i++) { const d = Math.hypot(poses[i].x - b.x, poses[i].z - b.z); if (d < near && !figures[i].out) { near = d; o.to = i; } }
            o.code = b.code; o.x = b.x; o.z = b.z; o.y = 0; o.spin = b.spin; o.size.ide(b.size.x); o.ugrik = o.to >= 0 ? 0 : 1;
            drops.setColorAt(hely, tints[dropKind(b.code)] ?? tints[FREE]); drops.instanceColor!.needsUpdate = true;
          }
          b.size.ide(0);
          if (code) { b.x = dropX(code); b.z = dropZ(code); drops.setColorAt(k, tints[dropKind(code)] ?? tints[FREE]); drops.instanceColor!.needsUpdate = true; }
          b.code = code;
        }
        let x = b.x, z = b.z, nyul = 0;
        if (code) b.size.fele(1, dt); // Kipattan, túllendül, megnyugszik.
        else if (b.ugrik < 1 && poses[b.to]) {
          // Aki felvette, annak a csíkjába ugrik: összehúzza magát, ível, és csobban.
          b.ugrik = Math.min(1, b.ugrik + dt / 0.26);
          const p = poses[b.to], f = smooth((b.ugrik - 0.15) / 0.85), a = figures[b.to].angle;
          x += (p.x - Math.sin(a) * 0.7 - x) * f; z += (p.z - Math.cos(a) * 0.7 - z) * f;
          b.y = 1.5 * Math.sin(Math.PI * f); nyul = b.ugrik < 0.15 ? -0.35 * b.ugrik / 0.15 : 0.45 * Math.sin(Math.PI * f);
          if (b.ugrik >= 1) { b.size.ide(0); trails[b.to].gulp(); guy[b.to].bite = 1; loccs.burst(x, 0.45, z, 3, COLORS[b.to], 2.6, 0.13, 0, 1.6); }
        } else if (b.size.x > 0) b.size.ide(Math.max(0, b.size.x - 7 * dt));
        // Nyugalomban is reng: hol szélesebb, hol magasabb, mint a kocsonya.
        const fogy = b.ugrik < 1 ? 1 - 0.75 * smooth((b.ugrik - 0.6) / 0.4) : 1, reng = 0.07 * Math.sin(time * 5.2 + b.spin * 3) + nyul, arany = dropKind(b.code) === ARANY, r = BIG * (arany ? 1.75 + 0.12 * Math.sin(time * 6) : 1) * Math.max(0, b.size.x) * fogy, wide = r * (1 - 0.6 * reng);
        matrix.compose(place.set(x, 0.012 + b.y, z), quat.setFromAxisAngle(up, b.spin), size.set(wide, r * 0.85 * (1 + reng), wide));
        drops.setMatrixAt(k, matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
