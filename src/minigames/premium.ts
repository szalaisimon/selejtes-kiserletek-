import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, type Object3D,
} from 'three';

/** A prémium laborpróbák közös élő részei. Az álló berendezés képe Blenderből jön: art/labor/premium.py. */

/** Láthatatlan test: takarja, ami a képen lévő berendezés mögé kerül. */
export function occluder(root: Object3D, w: number, h: number, d: number, x: number, y: number, z: number): void {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ colorWrite: false }));
  m.position.set(x, y, z);
  m.renderOrder = -50;
  root.add(m);
}

/** Puha fényudvar, mindig a kamera felé fordul. */
let halo: CanvasTexture | undefined;
export function glow(root: Object3D, color: string, size: number): Sprite {
  if (!halo) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = c.height = 128;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, 1], [0.18, 0.62], [0.45, 0.17], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${alpha})`);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    halo = new CanvasTexture(c);
    halo.colorSpace = SRGBColorSpace;
  }
  const s = new Sprite(new SpriteMaterial({ map: halo, color, blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  root.add(s);
  return s;
}

/** A műszer kijelzője. A `draw` csak akkor rajzol, ha a kulcs változott. */
export function lcd(root: Object3D, width: number, height: number, x: number, y: number, z: number, tilt: number) {
  const canvas = document.createElement('canvas'), k = 84;
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const c = canvas.getContext('2d')!, map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
  mesh.rotation.x = -tilt * Math.PI / 180;
  mesh.position.set(x, y, z);
  root.add(mesh);
  let key = '';
  return {
    mesh, w: canvas.width, h: canvas.height,
    draw(next: string, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
      if (next === key) return;
      key = next;
      c.clearRect(0, 0, canvas.width, canvas.height);
      // A skála, a vágómaszk és a rajzstílus kizárólag erre a képre vonatkozzon.
      c.save();
      try { paint(c, canvas.width, canvas.height); } finally { c.restore(); }
      c.shadowBlur = 0;
      map.needsUpdate = true;
    },
    clear() { key = ''; },
  };
}
/** Világító felirat a kijelzőn. */
export function lit(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, max: number): void {
  c.font = `900 ${size}px Tabla, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = c.fillStyle = color;
  c.shadowBlur = size * 0.22;
  c.fillText(text, x, y, max);
}

/** Üveggömb: középen átlátszó, a szélén a gazdája színében dereng, két csillanással. */
export const bubble = (color: string) => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { color: { value: hex(color) } },
  vertexShader: `varying vec3 n; varying vec3 v;
    void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform vec3 color; varying vec3 n; varying vec3 v;
    void main() {
      vec3 m = normalize(n); float f = pow(1. - abs(dot(m, normalize(v))), 2.2);
      float s = pow(max(0., dot(m, normalize(vec3(-.45, .62, .64)))), 70.) + .35 * pow(max(0., dot(m, normalize(vec3(.5, -.5, .7)))), 26.);
      gl_FragColor = vec4(mix(mix(vec3(.82, .95, 1.), color, .35 + .5 * f), vec3(1.), min(1., s)), min(1., .09 + .85 * f + s));
      #include <colorspace_fragment>
    }`,
});
/** Lineáris színhármas a shaderekhez. */
export function hex(color: string): [number, number, number] {
  return [1, 3, 5].map((i) => { const v = parseInt(color.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
}
