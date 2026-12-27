import {
  BoxGeometry, CapsuleGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, RingGeometry,
  type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CHARACTERS, upper } from '../../shared/characters.ts';
import { COLORS } from '../../shared/protocol.ts';
import { lcd } from '../premium.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { creatures, GUIDE } from './creatures.ts';
import type { View } from '../view.ts';
import { LOOT, SECTOR, type GumikarState } from './state.ts';

const INK = '#09253c';
const enamel = (color: string) => new MeshStandardMaterial({ color, roughness: 0.26, metalness: 0.14 });
const lit = (color: string) => new MeshBasicMaterial({ color, toneMapped: false });

function flat(parent: Object3D, geometry: CircleGeometry | RingGeometry, material: Material, y: number) {
  const m = new Mesh(geometry, material);
  m.rotation.x = -Math.PI / 2; m.position.y = y; parent.add(m); return m;
}

/** Színkódolt beálló, forgó mutató és teleszkópos kesztyű. */
function launcher(color: string) {
  const base = new Group(), scale = new Group(), aim = new Group(), arm = new Group(), fist = new Group();
  const paint = enamel(color), bright = lit(color), white = lit('#f7fffe'), dark = lit(INK);
  flat(base, new CircleGeometry(1.37, 40), dark, 0.11);
  flat(base, new CircleGeometry(1.26, 40), bright, 0.13);
  flat(base, new CircleGeometry(1.07, 40), dark, 0.14);
  flat(base, new RingGeometry(1.06, 1.12, 40), white, 0.15);
  const arc = (inner: number, outer: number) => new RingGeometry(inner, outer, 56, 1, -Math.PI / 2 - SECTOR, SECTOR * 2);
  flat(scale, arc(1.55, 2.45), new MeshBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false }), 0.17);
  flat(scale, arc(2.24, 2.46), dark, 0.18); flat(scale, arc(2.27, 2.43), bright, 0.2);
  for (let i = -6; i <= 6; i++) {
    const angle = SECTOR * i / 6, mark = new Mesh(new BoxGeometry(0.075, 0.035, i % 3 ? 0.15 : 0.35), white);
    mark.rotation.y = angle; mark.position.set(2.19 * Math.sin(angle), 0.22, 2.19 * Math.cos(angle)); scale.add(mark);
  }
  const pointer = new Mesh(new ConeGeometry(0.29, 0.85, 12), bright);
  pointer.rotation.x = Math.PI / 2; pointer.position.z = 2.96; aim.add(pointer);
  const needle = new Mesh(new BoxGeometry(0.14, 0.11, 1.52), white);
  needle.position.z = 1.93; aim.add(needle);
  for (let i = 0; i < 4; i++) {
    const dot = flat(aim, new CircleGeometry(0.09, 10), bright, 0);
    dot.position.z = 3.75 + 0.49 * i;
  }
  const tube = new Mesh(new CylinderGeometry(0.155, 0.19, 1, 16).rotateX(Math.PI / 2), paint);
  tube.castShadow = true;
  const palm = new Mesh(new RoundedBoxGeometry(0.83, 0.46, 0.71, 3, 0.21), paint);
  const cuff = new Mesh(new CylinderGeometry(0.33, 0.33, 0.24, 16).rotateX(Math.PI / 2), white);
  cuff.position.z = -0.38;
  fist.add(palm, cuff);
  for (let n = -1; n <= 1; n++) {
    const finger = new Mesh(new CapsuleGeometry(0.13, n ? 0.19 : 0.3, 4, 10), paint);
    finger.rotation.x = Math.PI / 2; finger.position.set(n * 0.275, 0, 0.35); fist.add(finger);
  }
  const thumb = new Mesh(new CapsuleGeometry(0.14, 0.24, 4, 10), paint);
  thumb.position.set(-0.45, 0.02, 0.04); thumb.rotation.set(1.57, 0, 0.65); fist.add(thumb);
  arm.add(fist, tube); aim.position.y = 1.48; arm.position.y = 1.37;
  base.add(arm, aim, scale);
  return { base, scale, aim, arm, fist, tube };
}

/** Ugyanaz a jel az eredményjelzőn és a telefonon. */
async function badges() {
  return Promise.all(CHARACTERS.map(async ({ symbol }) => {
    const icon = new Image();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="-2 -2 68 68" color="#102335" fill="currentColor">' + symbol + '</svg>';
    icon.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await icon.decode();
    return icon;
  }));
}

export async function loadGumikar(): Promise<View<GumikarState>> {
  const root = new Group();
  const shot = { x: 0, y: .4, z: 0, pitch: 81, width: 39.6, height: 25.3, fov: 16, tavol: 1 };
  const [lab, icons] = await Promise.all([
    backdrop('gumikar', shot, 'premium'), badges(), document.fonts.load('900 100px Tabla', 'ÁÉÓ123459'),
  ]);
  root.add(lab, shadowCatcher(23, 23, 0, 0, 0, .51));
  const drawCreatures = creatures(root);
  const panel = lcd(root, 6, 12.5, -15.85, .82, 0, 90);
  const guide = lcd(root, 6, 12.3, 15.85, .82, 0, 90);
  guide.draw('guide', (c, w, h) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 128px Tabla, sans-serif';
    GUIDE.forEach((kind, i) => {
      const { color, points } = LOOT[kind];
      c.fillStyle = color;
      c.fillText(points > 0 ? '+' + points : '−' + -points, w*.72, (i+.53)*h/GUIDE.length);
      if (i) { c.fillStyle = '#baffff36'; c.fillRect(22, i*h/GUIDE.length, w-44, 3); }
    });
  });
  const recent = COLORS.map(() => ({ points: 0, until: 0 }));
  const players = COLORS.map(launcher);
  for (const p of players) root.add(p.base);
  return {
    root, shot, premium: true, shadows: true, background: '#b8ded3',
    reset() { for (const r of recent) r.until = 0; },
    handle(e, { particles, poses, time }) {
      if (e.type !== 'score') return;
      const p = poses[e.slot], value = e.points ?? 0;
      recent[e.slot] = { points: value, until: time+.72 };
      particles.burst(p.x, 1.35, p.z, value < 0 ? 24 : 10,
        value < 0 ? '#ff4a24' : value === LOOT.gold.points ? '#ffde44' : COLORS[e.slot], 5);
    },
    update(s, { poses, figures, time, nameOf }) {
      drawCreatures(s.targets, time);
      // A pont és az utolsó fogás értéke a gép kijelzőjén marad. A mutató mindig látszik.
      let key = '';
      for (let i=0; i<figures.length; i++) {
        const f = figures[i], r = recent[i];
        if (!f.out) key += [i, nameOf?.(i), f.score, r.until > time ? r.points : 0].join('/') + '|';
      }
      panel.draw(key, (c, w, h) => {
        const active = figures.filter(f => !f.out).length, row = h/6;
        c.textBaseline = 'middle';
        let y = h/2 - (active-1)*row/2;
        figures.forEach((f,i) => {
          if (f.out) return;
          const r = recent[i], change = r.until > time;
          c.fillStyle = COLORS[i];
          c.beginPath(); c.roundRect(15, y-row*.42, w-30, row*.84, 24); c.fill();
          if (change) {
            c.fillStyle = r.points < 0 ? '#97152e' : '#102335';
            c.beginPath(); c.roundRect(29, y-44, 88, 88, 19); c.fill();
            c.font = '900 68px Tabla, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center';
            c.fillText((r.points > 0 ? '+' : '') + r.points, 73, y+4, 72);
          } else c.drawImage(icons[i], 39, y-34, 68, 68);
          c.fillStyle = '#102335'; c.textAlign = 'left'; c.font = '900 70px Tabla, sans-serif';
          const name = upper(nameOf?.(i) || CHARACTERS[i].name);
          c.fillText(name.length > 10 ? name.slice(0, 9) + '…' : name, 133, y+5, 176);
          c.textAlign = 'right'; c.font = '900 111px Tabla, sans-serif';
          c.fillText(String(f.score), w-39, y+7, 147);
          y += row;
        });
      });
      s.arms.forEach((h, i) => {
        const { base, scale, aim, arm, fist, tube } = players[i], p = poses[i];
        base.visible = !figures[i].out;
        if (!base.visible) return;
        base.position.set(h.x, 0, h.z);
        p.node.rotation.set(-1.07, 0, 0); p.node.position.set(h.x, 0.35, h.z + 0.85);
        p.node.scale.multiplyScalar(0.93); p.floor = null;
        p.clip = h.length ? 'Carry' : 'Idle';
        aim.visible = scale.visible = !h.length && s.remaining > 0;
        scale.rotation.y = h.axis; aim.rotation.y = arm.rotation.y = h.angle;
        arm.visible = h.length > 0;
        tube.scale.z = Math.max(.001, h.length - .96);
        tube.position.z = h.length - tube.scale.z / 2;
        fist.position.z = h.length - .18;
        fist.scale.setScalar(Math.min(1, h.length / 1.16));
        fist.rotation.x = h.back ? -0.48 : 0;
      });
    },
  };
}
