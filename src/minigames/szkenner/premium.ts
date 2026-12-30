import {
  AdditiveBlending, CanvasTexture, DirectionalLight, Group, LinearFilter, Mesh,
  MeshBasicMaterial, PlaneGeometry, ShadowMaterial, SRGBColorSpace, Vector3,
} from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { PROGRAMOK, RAJT, rajthoz, type SzkennerState } from './state.ts';

/** A műszer fotójához illesztett kamera és az optikák képpontjai. */
const W = 1672, H = 941, pitch = 51.8, height = 22.4, width = height * W / H;
const angle = pitch * Math.PI / 180;
const shot = { x: 0.21, y: 0, z: -0.87, pitch, width, height, fov: 24.5 };
const eyes = [[1326,324],[1343,388],[1360,456],[1376,526],[1394,599],[1411,678]];
const signals = {
  green: ['FUSS!', '#51ff97'], amber: ['ENGEDD EL!', '#ffb627'],
  red: ['ÁLLJ!', '#ff3833'], finish: ['FUTAM VÉGE', '#aeecff'], ready: ['', '#aeecff'],
};

/** A pálya képe csak fázisváltáskor vagy kieséskor frissül. */
function instrument(image: HTMLImageElement, root: Group) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  const k = 1.45, far = height / (2 * Math.tan(shot.fov * Math.PI / 360));
  const plate = new Mesh(new PlaneGeometry(width * k, height * k), new MeshBasicMaterial({ map, toneMapped: false }));
  plate.rotation.x = -angle;
  plate.position.set(shot.x, 0, shot.z).addScaledVector(new Vector3(0, Math.sin(angle), Math.cos(angle)), far * (1 - k));
  root.add(plate);

  function glow(x: number, y: number, r: number, color: string) {
    const light = c.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, '#fff');
    light.addColorStop(0.23, color);
    light.addColorStop(1, color + '00');
    c.fillStyle = light;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  let previous = '';
  return (s: SzkennerState, lanes: number[]) => {
    const key = [s.signal, s.heat, ...s.out, ...lanes].join('/');
    if (key === previous) return;
    previous = key;
    const [label, color] = signals[s.signal];
    c.drawImage(image, 0, 0, W, H);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const x of [565, 1111]) {
      c.shadowBlur = 32; c.shadowColor = color;
      c.fillStyle = color + '99';
      c.beginPath(); c.roundRect(x - 84, 191, 168, 51, 10); c.fill();
      c.shadowBlur = 0;
      c.save(); c.translate(x, 216); c.scale(1, 0.37);
      glow(0, 0, 108, color);
      c.restore();
    }
    c.restore();
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 57px Tabla, sans-serif';
    c.shadowBlur = 14; c.shadowColor = color; c.fillStyle = color;
    // Két futam közt a kijelző bemondja, milyen lámpa jön.
    c.fillText(s.signal === 'ready' || (s.signal === 'finish' && s.heat < 3) ? `JÖN: ${PROGRAMOK[s.program].nev}` : `${s.heat}/3  ·  ${label}`, 842, 217, 313);
    c.restore();
    for (let lane = 0; lane < 6; lane++) {
      const [x, y] = eyes[lane], i = lanes[lane];
      const row = 301 + 427 * lane / (7 - lane / 6);
      if (lane) {
        c.fillStyle = '#b4e6f356';
        c.fillRect(357 - (row - 301) * 0.18, row, 853 + (row - 301) * 0.37, 1.6);
      }
      if (i < 0) continue;
      const left = 379 - (y - 300) * 0.18;
      c.save();
      c.translate(left, y + 13);
      c.transform(1, 0, -0.18, 1, 0, 0);
      c.fillStyle = COLORS[i];
      c.shadowColor = '#001327'; c.shadowBlur = 7;
      c.beginPath(); c.roundRect(-18, -18, 36, 36, 6); c.fill();
      if (s.out[i]) {
        c.fillStyle = '#281727'; c.font = 'bold 35px sans-serif'; c.textAlign = 'center';
        c.fillText('×', 0, 12);
      }
      c.restore();
      c.save(); c.globalCompositeOperation = 'lighter';
      glow(x, y, 46, s.out[i] ? '#ff231d' : color);
      c.restore();
    }
    map.needsUpdate = true;
  };
}

/** Puha vetett árnyék, illetve a lézer fényudvara. */
function fade(root: Group, beam: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const gradient = beam ? c.createLinearGradient(0, 0, 0, 96) : c.createRadialGradient(48, 48, 0, 48, 48, 48);
  if (beam) {
    for (const [t, color] of [[0,'#ff000000'],[0.4,'#ff1212bb'],[0.47,'#ff4433'],[0.5,'white'],[0.53,'#ff4433'],[0.6,'#ff1212bb'],[1,'#ff000000']] as const) gradient.addColorStop(t, color);
  } else {
    gradient.addColorStop(0, '#011528bb');
    gradient.addColorStop(1, '#01152800');
  }
  c.fillStyle = gradient; c.fillRect(0, 0, 96, 96);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  if (beam) material.blending = AdditiveBlending;
  const mesh = new Mesh(new PlaneGeometry(), material);
  mesh.rotation.x = beam ? -angle : -Math.PI / 2;
  root.add(mesh);
  return mesh;
}

export async function loadPremium(): Promise<View<SzkennerState>> {
  const image = new Image();
  image.src = '/premium/szkenner.png';
  await image.decode();
  const root = new Group(), draw = instrument(image, root);
  const rim = new DirectionalLight('#ffdfaa', 1.65);
  rim.position.set(-6, 4, -7);
  root.add(rim);
  const ground = new Mesh(new PlaneGeometry(24, 13), new ShadowMaterial({ opacity: 0.28 }));
  ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);
  const lanes = eyes.map(() => -1);
  const actors = COLORS.map(() => ({ ray: fade(root, true), shadow: fade(root, false), until: 0 })), vissza = rajthoz();
  for (const { ray } of actors) ray.userData.nyers = true; // Lézer: egyből ott van.
  return {
    root, shot, premium: true, shadows: true, background: '#182331',
    reset() { actors.forEach(a => a.until = 0); },
    handle(e, { time, poses, particles }) {
      if (e.type !== 'hit') return;
      const p = poses[e.slot];
      actors[e.slot].until = time + 0.42;
      particles.burst(p.x, 1, p.z, 14, COLORS[e.slot], 6);
      particles.burst(p.x, 1.1, p.z, 7, '#fff7ab', 5);
      particles.dust(p.x, 0.8, p.z, 6, 3);
    },
    update(s, { poses, time, dt }) {
      const haza = vissza(s, dt);
      // A háttér és a figurák perspektívája ablakátméretezéskor is egyezzen.
      const scale = Math.max(1, W / H * innerHeight / innerWidth);
      shot.fov = 2 * Math.atan(Math.tan(24.5 * Math.PI / 360) * scale) * 180 / Math.PI;
      lanes.fill(-1);
      poses.forEach((p, i) => {
        const { ray, shadow, until } = actors[i];
        ray.visible = p.shown && s.out[i] && time < until;
        shadow.visible = p.shown && p.y >= -0.1;
        if (!p.shown) return;
        const lane = Math.round(p.z / 2.15 + 2.5);
        lanes[lane] = i;
        p.floor = null;
        p.node.scale.multiplyScalar(0.86);
        p.node.rotation.y = Math.PI * 0.30;
        p.clip = s.out[i] ? 'Hit' : s.signal === 'red' ? 'Fear' : s.signal === 'finish' ? haza > 0.01 ? 'Run' : 'Win' : null;
        const vx = haza > 0 && !s.out[i] ? (RAJT - p.x) * haza : 0;
        if (vx) { p.node.position.x += vx; p.node.rotation.y -= Math.PI * 0.6 * smooth(haza * 8) * smooth((1 - haza) * 8); }
        if (p.y < -0.8) p.node.visible = false;
        shadow.position.set(p.x + vx + 0.48, 0.02, p.z + 0.16);
        shadow.scale.set(3.2, 1.55, 1);
        shadow.material.opacity = Math.max(0, 1 - p.y);
        if (!ray.visible) return;
        const end = 12.62;
        ray.position.set((end + p.x) / 2, 0.95, p.z);
        const el = 0.42 - (until - time);
        ray.scale.set(end - p.x, 0.95 + 0.9 * Math.exp(-22 * el), 1);
        ray.material.opacity = smooth((until - time) / 0.22);
      });
      draw(s, lanes);
    },
  };
}
