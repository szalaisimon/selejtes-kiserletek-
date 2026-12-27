import {
  BoxGeometry, CanvasTexture, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry,
  SRGBColorSpace, type Object3D,
} from 'three';

/** A négy laborpróba tálcái, fénycsíkjai és műszerfeliratai. */
const cube = new BoxGeometry();
const ball = new SphereGeometry(1, 16, 12);
export const ink = '#102336';

export function block(root: Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: string, lit = false) {
  const mesh = new Mesh(cube, lit ? new MeshBasicMaterial({ color }) : new MeshStandardMaterial({ color, roughness: 0.6 }));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = !lit;
  root.add(mesh);
  return mesh;
}

export function orb(root: Object3D, radius: number, color: string, lit = false) {
  const mesh = new Mesh(ball, lit ? new MeshBasicMaterial({ color }) : new MeshStandardMaterial({ color, roughness: 0.25 }));
  mesh.scale.setScalar(radius);
  root.add(mesh);
  return mesh;
}

export function tray(root: Object3D, w: number, d: number, rim: string) {
  block(root, 0, -0.55, 0, w + 0.6, 0.8, d + 0.6, '#294663');
  block(root, 0, -0.13, 0, w, 0.26, d, '#426480');
  for (const k of [-1, 1]) {
    block(root, k * (w / 2 + 0.1), 0, 0, 0.19, 0.25, d, rim, true);
    block(root, 0, 0, k * (d / 2 + 0.1), w, 0.25, 0.19, rim, true);
    for (const j of [-1, 1]) block(root, j * w / 2, 0, k * d / 2, 0.5, 0.47, 0.5, '#a3c6d6');
  }
}

/** A textúrát csak változó szövegnél töltjük újra. */
export function panel(root: Object3D, width: number, height: number, pitch: number, z: number, y = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 60);
  canvas.height = Math.round(height * 60);
  const c = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map }));
  mesh.rotation.x = -pitch * Math.PI / 180;
  mesh.position.set(0, y, z);
  root.add(mesh);
  let prev = '';
  function label(text: string, color = '#baf5ff') {
    if (text + color === prev) return;
    prev = text + color;
    c.fillStyle = ink;
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = color;
    c.font = `900 ${height * 42}px Tabla, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, canvas.width / 2, canvas.height * 0.53, canvas.width * 0.95);
    map.needsUpdate = true;
  }
  return { mesh, c, map, label };
}
