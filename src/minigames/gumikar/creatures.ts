import {
  CanvasTexture, Color, ConeGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, type Group,
} from 'three';
import { glow } from '../premium.ts';
import { LOOT, type Kind, type Target } from './state.ts';

const ink = '#12132c', white = '#fffdf3', coral = '#ff5273', yellow = '#ffb300';
const signs = [-1, 1];
/** A lények ennyit dőlnek hátra, a kamera felé: így szemből látszik az arcuk. */
const TILT = -0.5;

/** Értékjelvény: egyetlen képen mind az öt, a lény elé tűzve. Fehér a jó, fekete a rossz. */
const TAGS: Kind[] = ['big', 'mid', 'small', 'gold', 'bomb'];
function tags(root: Group, count: number) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = 256 * TAGS.length; canvas.height = 160;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 12;
  TAGS.forEach((kind, i) => {
    const { points } = LOOT[kind], bad = points < 0;
    c.fillStyle = bad ? '#17212c' : kind === 'gold' ? '#fff3bf' : '#ffffff'; c.strokeStyle = bad ? '#ffffff' : '#163649';
    c.beginPath(); c.roundRect(256 * i + 22, 12, 212, 136, 52); c.fill(); c.stroke();
    c.font = '900 138px Tabla, sans-serif'; c.fillStyle = bad ? '#ffffff' : '#163649';
    c.fillText((bad ? '−' : '+') + Math.abs(points), 256 * i + 128, 87);
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  const shapes = TAGS.map((_, i) => { const g = new PlaneGeometry(1.6, 1), uv = g.getAttribute('uv'); for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / TAGS.length); return g; });
  return Array.from({ length: count }, () => { const m = new Mesh(shapes[0], material); m.rotation.x = TILT; m.renderOrder = 8; m.visible = false; root.add(m); return { m, shapes }; });
}

/** A lények egyforma alkatrészeit együtt küldjük a videokártyára. */
export function creatures(root: Group) {
  const jelly = new MeshStandardMaterial({ roughness: 0.32, metalness: 0.03 });
  const flesh = new InstancedMesh(new SphereGeometry(1, 16, 11), jelly, 900);
  const tips = new InstancedMesh(new ConeGeometry(1, 2, 12), jelly, 80);
  const lights = new InstancedMesh(new SphereGeometry(1, 10, 7), new MeshBasicMaterial({ toneMapped: false }), 200);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!, gradient = c.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, '#1d3f5c99'); gradient.addColorStop(.6, '#1d3f5c55'); gradient.addColorStop(1, '#1d3f5c00');
  c.fillStyle = gradient; c.fillRect(0, 0, 64, 64);
  const shadows = new InstancedMesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false,
  }), 30);
  const batches = [flesh, tips, lights, shadows];
  const tint = new Color(), local = new Matrix4(), pose = new Matrix4();
  for (const mesh of batches) {
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, tint);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
    root.add(mesh);
  }
  const halo = glow(root, '#ffb425', 5);
  halo.material.opacity = .6;
  const badges = tags(root, 24), lean = new Matrix4(), turn = new Matrix4();

  /** Az arc helyi síkjában x jobbra, y felfelé, z a néző felé mutat. */
  function part(color: string, x: number, y: number, z: number, w: number, h = w, d = w, roll = 0, mesh: InstancedMesh = flesh) {
    const a = Math.cos(roll), b = Math.sin(roll);
    local.set(w*a, -h*b, 0, x, w*b, h*a, 0, y, 0, 0, d, z, 0, 0, 0, 1);
    mesh.setMatrixAt(mesh.count, local.premultiply(pose));
    mesh.setColorAt(mesh.count++, tint.set(color));
  }

  /** Külön mozgó szembogár és felső szemhéj. */
  function eye(x: number, y: number, z: number, r: number, blink: number, look: number) {
    part(ink, x, y, z, r*1.08, r*blink*1.08, r*.70);
    if (blink < .23) return;
    part(white, x, y, z+r*.1, r, r*blink, r*.8);
    const pupil = x+r*look;
    part(ink, pupil, y, z+r*.8, r*.59, r*.68*blink, r*.28);
    part(white, pupil-r*.16, y+r*.24*blink, z+r*1.07, r*.16, r*.18*blink, r*.08, 0, lights);
  }

  /** A béka levegőt vesz, a polip tapogatói hullámoznak, a kis denevér füle rezeg. */
  function animal(kind: Kind, time: number, phase: number, held: boolean) {
    const wave = Math.sin(time*3+phase), flap = Math.sin(time*(held ? 24 : 9)+phase);
    const blink = held ? 1 : Math.max(.13, Math.min(1, (1-Math.cos(time*1.82+phase))*160));
    const look = held ? 0 : .26*Math.sin(phase+time*1.6);
    if (kind === 'big') {
      part('#8fd8b4', 0, -.09, 0, .98, .78, .68);
      part('#e6f7d3', 0, -.35, .39, .75, .48, .29);
      for (const s of signs) {
        part('#6dbb98', s*.73, -.52+.05*flap, .06, .25, .39, .25, -.53*s);
        part('#aee8c9', s*.43, -.73, .36, .26, .18, .2);
        part('#8fd8b4', s*.46, .42, .15, .48, .5, .47);
        eye(s*.44, .42, .47, .364, blink, look-.11*s);
        part(coral, s*.61, -.11, .59, .15, .085, .05);
      }
      part(ink, 0, -.22, .67, held ? .22 : .39, held ? .32 : .17+wave*.04, .08);
      part(coral, 0, -.30, .74, .19, .092, .04);
    } else if (kind === 'mid') {
      const blue = '#b9a8ea';
      for (let i=-2; i<=2; i++) {
        const bob = Math.sin(phase+time*5+i*1.6);
        part(i%2 ? '#d9cffa' : blue, i*.37, -.58+.09*bob, .18, .20, .43, .22, i*.19+.16*bob);
      }
      part(blue, 0, .16, 0, .93, .86, .77);
      for (const s of signs) part('#d2c6f7', s*.71, .72, .12, .17, .39, .16, -s*(.64+.16*wave));
      eye(0, .23, .62, .60, blink, look);
      part(ink, 0, -.52, .55, .21, held ? .22 : .105, .11);
    } else if (kind === 'small') {
      for (const s of signs) {
        part('#d993bb', s*.59, .6, 0, .45, .68+.06*flap, .43, -s*(.42+.1*flap), tips);
        part('#fbd3e4', s*.94, -.05+.16*flap, 0, .48, .22, .21, s*flap*.55);
      }
      part('#f3b3cf', 0, 0, .04, 1.01, .89, .78);
      for (const s of signs) {
        eye(.43*s, .12, .64, .365, blink, look);
        part(white, s*.22, -.51, .77, .12, .19, .1, Math.PI, tips);
      }
      part(ink, 0, -.39, .73, .39, held ? .35 : .19, .08);
    } else if (kind === 'gold') {
      for (const s of signs) {
        const wing = Math.sin(time*21);
        part('#fffbd1', s*1.15, .32+wing*.24, 0, .72, .32, .2, s*(.6+wing*.43), lights);
        part('#ffeda2', s*1.08, -.28+wing*.14, 0, .47, .22, .18, s*(wing*.42-.28));
        part(yellow, s*.44, 1, .12, .29, .45, .25, -s*.44, tips);
      }
      part(yellow, 0, 1.11, .17, .34, .52, .32, 0, tips);
      part('#ffbd09', 0, 0, .08, 1, .91, .8);
      for (const s of signs) eye(.41*s, .06, .68, .354, blink, look);
      part(ink, 0, -.43, .77, .24, .17, .08);
      part('#fff692', 0, .82, .68, .63, .12, .09, 0, lights);
      for (let i=0; i<4; i++) {
        const a = time*2+i*1.57, size = .15+.1*Math.sin(time*9+i*3);
        for (const angle of [0, Math.PI/2]) part('#fff9a6', Math.cos(a)*1.98, Math.sin(a)*1.98, .4, size, size*.29, .04, angle, lights);
      }
    } else {
      part('#171629', 0, -.06, 0, .96);
      part('#ff3342', 0, -.09, -.12, 1.04, 1.02, .38);
      part('#e34329', .37, .73, .12, .39, .27, .33, -.43);
      part('#ffb338', .63, 1.04, .15, .09, .40, .1, -.62);
      for (const s of signs) {
        part('#ff2736', s*.37, .03, .86, .36, .18, .1, s*.43, lights);
        part('#ffdc83', s*.35, 0, .96, .13, .11, .04, s*.43, lights);
      }
      for (let i=0; i<3; i++) part('#ffab15', .83, 1.35, .21, .075, .38+.11*flap, .08, time*3+i*1.047, lights);
      part('#fff49a', .83, 1.35, .30, .18, .18, .16, 0, lights);
    }
  }

  /** `scared`: valaki épp rá céloz. `home`: a behúzott lény útja a szájig, 1-ről 0-ra. */
  function draw({ kind, x, z, owner }: Target, i: number, time: number, scared: boolean, home: number) {
    const r = LOOT[kind].radius, gold = kind === 'gold', held = owner >= 0;
    const phase = gold || held ? 0 : x*5.2+z*2.7, wave = Math.sin(time*3+phase);
    const roll = held ? .3*Math.sin(time*19) : scared && kind !== 'bomb' ? .07*Math.sin(time*34) : .06*wave;
    const stretch = 1+(held ? .1 : .035)*Math.sin(time*(held ? 21 : 3.7)+phase);
    const size = r*Math.min(1, .3+home), y = held ? r+.35 : gold ? 2.05+.16*Math.sin(time*6) : r*.86;
    pose.makeRotationX(-Math.PI/2).setPosition(x, .03, z+.1);
    part(white, 0, 0, 0, size*(gold ? 1.1 : 1.45), size*(gold ? .8 : 1.15), 1, 0, shadows);
    pose.makeRotationX(TILT).multiply(turn.makeRotationZ(roll)).multiply(lean.makeScale(size*stretch, size/stretch, size)).setPosition(x, y, z);
    if (gold) { halo.visible = true; halo.position.set(x, y, z-.6); }
    animal(kind, time, phase, held);
    const { m, shapes } = badges[i], w = kind === 'small' || gold ? 1.08 : 1.2;
    m.visible = true; m.geometry = shapes[TAGS.indexOf(kind)];
    m.scale.setScalar(w*Math.min(1, .3+home));
    m.position.set(x, Math.max(.66, y-size*.62), z+size*1.05);
  }

  return (targets: readonly Target[], time: number, scared: ReadonlySet<Target>, home: (owner: number) => number) => {
    halo.visible = false;
    for (const mesh of batches) mesh.count = 0;
    for (const { m } of badges) m.visible = false;
    targets.slice(0, badges.length).forEach((t, i) => draw(t, i, time, scared.has(t), t.owner < 0 ? 1 : home(t.owner)));
    for (const mesh of batches) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  };
}
