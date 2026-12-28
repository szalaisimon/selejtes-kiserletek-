import { Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, CylinderGeometry, type Object3D } from 'three';
import { backdrop, block, plain, shadowCatcher, lettering } from './diszlet.ts';
import { lcd, lit } from './premium.ts';
import type { Shot } from './view.ts';

export const ink = '#163649',
  white = '#f6fcff',
  blue = '#92c9e6',
  mint = '#a4f3cd';

export function put<T extends Object3D>(parent: Object3D, node: T, x = 0, y = 0, z = 0) {
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

const sphere = new SphereGeometry(1, 24, 16);
const barrel = new CylinderGeometry(1, 1, 1, 32);
const materials = new Map<string, MeshStandardMaterial>();
export function enamel(color: string) {
  if (!materials.has(color)) materials.set(color, new MeshStandardMaterial({ color, roughness: 0.27, metalness: 0.09 }));
  return materials.get(color)!;
}
export function oval(parent: Object3D, color: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx) {
  const mesh = put(parent, new Mesh(sphere, enamel(color)), x, y, z);
  mesh.scale.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
}
export function box(parent: Object3D, color: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.16) {
  const mesh = put(parent, block(color, w, h, d, r), x, y, z);
  mesh.material = enamel(color);
  return mesh;
}
export function cap(parent: Object3D, color: string, x: number, y: number, z: number, r: number, d: number) {
  const mesh = put(parent, new Mesh(barrel, enamel(color)), x, y, z);
  mesh.rotation.x = Math.PI / 2;
  mesh.scale.set(r, d, r);
  mesh.castShadow = true;
  return mesh;
}
export function rim(parent: Object3D, color: string, x: number, y: number, z: number, r: number, t: number) {
  return put(parent, new Mesh(new TorusGeometry(r, t, 10, 48), enamel(color)), x, y, z);
}
/** Lekerekített műszer, a szöveg csak változáskor kerül a textúrára. */
export function gauge(parent: Object3D, x: number, y: number, z: number, w: number, h: number, pitch = 0) {
  const face = put(parent, new Group(), x, y, z);
  face.rotation.x = (-pitch * Math.PI) / 180;
  box(face, white, 0, 0, -0.17, w + 0.24, h + 0.24, 0.32, 0.15);
  box(face, ink, 0, 0, 0, w, h, 0.14, 0.08).material = plain('#102735');
  const panel = lcd(face, w * 0.96, h * 0.97, 0, 0, 0.08, 0);
  return (value: string, color = '#e6fcff') => panel.draw(value + color, (c, a, b) => lit(c, value, a / 2, b * 0.55, b * 0.9, color, a * 0.92));
}
/** A kamera párja az art/labor/probak.py-ban. */
export async function bench(id: string, width: number, y: number, pitch: number, arnyek = shadowCatcher(width, width)) {
  const shot: Shot = { x: 0, y, z: 0, width, height: width * 0.5, pitch, fov: 21, tavol: 1 };
  const root = new Group();
  root.add(await backdrop(id, shot), arnyek);
  const labels: Record<string, [string, number, number, number, number]> = {
    vagas: ['EGYBEN OLCSÓBB', 7.24, 7.22, -1.65, 5.42],
    beka: ['NEM KIRÁLYFI', 7.4, 5.25, -5, 3.54],
    kerek: ['HELYBEN FUTÁS', -9.7, 1.8, -8, 4.7],
    karate: ['JÉG · HASZNÁLT', 7, 4.8, -4.2, 3.85],
    csirke: ['SZABADTARTÁS', 11.7, 4.45, -7, 4.1],
    mosoda: ['IVÓVÍZ VOLT', 7.8, 3.36, -6.8, 4.24],
  };
  const tag = put(root, new Group());
  if (labels[id]) {
    const [label, x, h, z, w] = labels[id];
    tag.position.set(x, h, z);
    box(tag, ink, 0, 0, -0.14, w + 0.1, w * 0.26 + 0.1, 0.16, 0.08);
    box(tag, white, 0, 0, -0.05, w, w * 0.26, 0.12, 0.06);
    const word = await lettering(label, w * 0.16, ink);
    word.scale.x = Math.min(1, (w * 0.9) / word.geometry.parameters.width);
    put(tag, word, 0, 0, 0.03);
    tag.rotation.x = (-pitch * Math.PI) / 180;
    tag.rotation.z = -0.035;
  }
  return { root, shot, tag, shadows: true, premium: true };
}

/** Egy ütközés rövid visszarúgása. A szakasz két végén nulla. */
export function pulse(t: number, start: number, duration: number) {
  const u = (t - start) / duration;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Sugarasan kipattanó, majd lehulló cseppek vagy szilánkok, előre elkészített geometriával. */
export function splash(parent: Object3D, color: string, count = 9) {
  const drops = Array.from({length: count}, (_, i) =>
    oval(parent, i % 3 ? color : white, 0, 0, 0, 0.1));
  return (age: number, x: number, y: number, z: number, size = 1) => {
    drops.forEach((v, i) => {
      const t = age / (0.32 + (i % 5) * 0.045);
      v.visible = t > 0 && t < 1;
      if (!v.visible) return;
      const a = i * 2.4, d = (0.2 + t * 1.14) * size;
      v.position.set(x + Math.cos(a) * d, y + size * (t * (2.9 + (i % 3) * .63) - 4.1 * t * t), z + Math.sin(a) * d * .7);
      const r = (1 - t * t) * size * .1;
      v.scale.set(r, r * 1.88, r);
      v.rotation.z = Math.cos(a) * (t * 3 - 1.6);
    });
  };
}
