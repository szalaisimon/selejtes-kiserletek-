import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, CircleGeometry, Group, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, ShadowMaterial, SRGBColorSpace, TextureLoader,
} from 'three';
import type { Shot } from './view.ts';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Díszletkészlet a saját színpadokhoz. A stílus: plakát. Egyetlen nyugodt háttérszín, néhány nagy, tömör forma, előttük a nagy agyagfigurák.
 * Telített szín csak a játékosé lehet. Ami veszélyes, az tintafekete.
 */
export const INK = '#10201f', ENAMEL = '#edf2ee';

/** Sík, tónusleképezés nélküli szín: pontosan ezt a színt adja, árnyékolás nélkül. */
export const plain = (color: string) => new MeshBasicMaterial({ color, toneMapped: false });
/** Megvilágított, matt anyag tömör tárgyakhoz. */
export const matte = (color: string) => new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });

/** Padló a megadott színnel, rajta a vetett árnyékkal. A háttér és a padló színe legyen kissé eltérő, így van horizont. */
export function floor(color: string, width = 120, depth = 60, z = 0): Group {
  const g = new Group(), plane = new PlaneGeometry(width, depth);
  const base = new Mesh(plane, plain(color)), shade = new Mesh(plane, new ShadowMaterial({ opacity: 0.22 }));
  base.rotation.x = shade.rotation.x = -Math.PI / 2;
  base.position.set(0, -0.02, z);
  shade.position.set(0, 0.012, z);
  shade.receiveShadow = true;
  g.add(base, shade);
  return g;
}

/** Festett felület a padlón: zóna, sáv, jelölés. */
export function paint(color: string, width: number, depth: number, x: number, z: number, y = 0): Mesh {
  const m = new Mesh(new PlaneGeometry(width, depth), plain(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/** Lekerekített tömb. A helye a közepe. */
export function block(color: string, w: number, h: number, d: number, radius = 0.18): Mesh {
  return solid(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), color);
}
export function solid(geometry: BufferGeometry, color: string): Mesh {
  const m = new Mesh(geometry, matte(color));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Szöveg a játék betűtípusával, egy áttetsző lapon. A `height` a lap magassága egységben, a szélesség a szövegé. */
export async function lettering(text: string, height: number, color: string): Promise<Mesh<PlaneGeometry, MeshBasicMaterial>> {
  await document.fonts.load('900 200px Tabla', text);
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '900 200px Tabla';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 24;
  c.height = 210;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(text, c.width / 2, 112);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(new PlaneGeometry(height * c.width / c.height, height), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
}

/** Színes korong a figura alatt, hogy messziről is látszódjon, ki hol áll. */
export function disc(color: string, radius: number): Mesh {
  const m = new Mesh(new CircleGeometry(radius, 40), plain(color));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Palacsintává lapult figura: `k` 0 ép, 1 teljesen lapos. */
export function flatten(node: { scale: { set(x: number, y: number, z: number): void } }, k: number): void {
  node.scale.set(1 + 0.75 * k, 1 - 0.93 * k, 1 + 0.75 * k);
}

/** Ennyivel nagyobb a kirenderelt háttér a 16:9-es kivágásnál. Ugyanez a szám az art/labor/lib.py-ban: `TULLOG`. */
export const OVERSCAN = 1.25;
/** A kirenderelt háttér kamerája: 16:9-es ablakra számolt, rögzített távolság. */
export function fixedCamera(shot: Shot) {
  const tan = Math.tan(shot.fov * Math.PI / 360), pitch = shot.pitch * Math.PI / 180;
  const tall = Math.max(shot.height, shot.width * 9 / 16) * (shot.tavol ?? 1);
  return { tan, pitch, yaw: (shot.yaw ?? 0) * Math.PI / 180, tall, far: tall / (2 * tan) };
}
/** A Blenderben kirenderelt labor (`public/models/labor/<name>.webp`) a kamera mögötti legtávolabbi síkon. Minden más elé rajzolódik. */
export async function backdrop(name: string, shot: Shot, folder = 'models/labor'): Promise<Mesh> {
  const map = await new TextureLoader().loadAsync(`/${folder}/${name}.webp`), { tall, pitch, yaw } = fixedCamera(shot);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  const h = tall * OVERSCAN, m = new Mesh(new PlaneGeometry(h * 16 / 9, h), new MeshBasicMaterial({ map, toneMapped: false, depthTest: false, depthWrite: false }));
  // A célpontban, a kamerára merőlegesen: ott pont akkora, amekkora a kivágás.
  m.position.set(shot.x, shot.y, shot.z);
  m.rotation.set(-pitch, yaw, 0, 'YXZ');
  m.renderOrder = -100;
  m.frustumCulled = false;
  return m;
}
/** Kivágás a `back` háttérrel azonos kamerájú, másik képből: a (x, y, z) pont körüli darab, puha széllel. A `backdrop` elé kerül, képpontra illeszkedik. */
export function cutout(back: Mesh, shot: Shot, x: number, y: number, z: number, wide: number, up: number, down: number): Mesh {
  const { tall, pitch, yaw, far } = fixedCamera(shot), sin = Math.sin(pitch), cos = Math.cos(pitch), h = tall * OVERSCAN, w = h * 16 / 9;
  const dx = x - shot.x, dz = z - shot.z, px = dx * Math.cos(yaw) - dz * Math.sin(yaw), py = y - shot.y, pz = dx * Math.sin(yaw) + dz * Math.cos(yaw), k = far / (far - (py * sin + pz * cos));
  const cx = px * k, cy = (py * cos - pz * sin) * k, xs = [-wide, -wide + 0.3, wide - 0.3, wide], ys = [-down, -down + 0.3, up - 0.3, up];
  const g = new BufferGeometry(), at: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  ys.forEach((v, j) => xs.forEach((u, i) => {
    const lx = cx + u * k, ly = cy + v * k;
    at.push(lx, ly, 0); uv.push(lx / w + 0.5, ly / h + 0.5); color.push(1, 1, 1, i % 3 && j % 3 ? 1 : 0);
    if (i < 3 && j < 3) { const n = j * 4 + i; index.push(n, n + 1, n + 5, n, n + 5, n + 4); }
  }));
  g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('color', new Float32BufferAttribute(color, 4));
  g.setIndex(index);
  const map = (back.material as MeshBasicMaterial).map;
  const m = new Mesh(g, new MeshBasicMaterial({ map, vertexColors: true, transparent: true, toneMapped: false, depthTest: false, depthWrite: false }));
  m.position.copy(back.position);
  m.rotation.copy(back.rotation);
  m.renderOrder = -99;
  m.frustumCulled = false;
  return m;
}
/** Láthatatlan felület, amelyen csak a figurák és a mozgó részek árnyéka látszik. Vízszintes, `y` magasan. */
export function shadowCatcher(width: number, depth: number, x = 0, y = 0, z = 0, opacity = 0.3): Mesh {
  const m = new Mesh(new PlaneGeometry(width, depth), new ShadowMaterial({ color: '#1d3f5c', opacity }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.012, z);
  m.receiveShadow = true;
  return m;
}
/**
 * A műszer mozgó részei név szerint (`mozgo('nev')` a Blender-szkriptben). A `takaro` anyagú részek láthatatlanul takarják, ami mögöttük van.
 * Hiányzó névnél azonnal hibázik, nem játék közben.
 */
export function parts<K extends string>(model: Object3D, ...names: K[]): Record<K, Object3D> {
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshStandardMaterial;
    if (m.name === 'takaro') { o.material = new MeshBasicMaterial({ colorWrite: false }); o.renderOrder = -50; return; }
    o.castShadow = !m.transparent;
    if (m.transparent) m.depthWrite = false;
  });
  return Object.fromEntries(names.map((n) => {
    const o = model.getObjectByName(n);
    if (!o) throw new Error(`hiányzik a(z) ${n} rész`);
    return [n, o];
  })) as Record<K, Object3D>;
}
