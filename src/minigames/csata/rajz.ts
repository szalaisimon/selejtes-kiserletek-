import {
  BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FrontSide, Group, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry,
  Quaternion, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Euler, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Rajzfilmes anyagok a nagy csatához: lépcsős árnyék, éles csillanás, tuskörvonal.
 * Fényforrás és árnyéktérkép nélkül számol, ezért a gyenge gépen is ugyanilyen, és olcsóbb a megvilágított anyagnál.
 */
export const TUS = '#1a1026';

/** A pálya hangulata: honnan süt a fő fény, milyen színű az árnyék és az ellenfény. Egy helyen állítva az egész jelenet átszíneződik. */
export interface Hangulat { feny: { value: Color }; arny: { value: Color }; szel: { value: Color }; irany: { value: Vector3 } }
export const hangulat = (feny: string, arny: string, szel: string, x: number, y: number, z: number): Hangulat =>
  ({ feny: { value: new Color(feny) }, arny: { value: new Color(arny) }, szel: { value: new Color(szel) }, irany: { value: new Vector3(x, y, z).normalize() } });

export interface Manga extends ShaderMaterial { uniforms: { szin: { value: Color }; villan: { value: number }; [k: string]: { value: unknown } } }
/** `villan`: 0-1, ennyire fehér (találat pillanata). `izzik`: ennyire világít magától. */
export function manga(h: Hangulat, opts: { izzik?: number; ketoldalas?: boolean; atlatszo?: boolean } = {}): Manga {
  return new ShaderMaterial({
    uniforms: { ...h, szin: { value: new Color('#ffffff') }, villan: { value: 0 }, izzik: { value: opts.izzik ?? 0 }, sur: { value: 1 } }, vertexColors: true, toneMapped: false, side: opts.ketoldalas ? DoubleSide : FrontSide, transparent: !!opts.atlatszo,
    vertexShader: /* glsl */`varying vec3 vN; varying vec3 vP; varying vec3 vC; uniform vec3 szin;
      void main() { vC = color * szin; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */`varying vec3 vN; varying vec3 vP; varying vec3 vC; uniform vec3 feny, arny, szel, irany; uniform float villan, izzik, sur;
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP), L = normalize((viewMatrix * vec4(irany, 0.0)).xyz);
        if (!gl_FrontFacing) N = -N;
        float d = dot(N, L), f = 1.0 - max(0.0, dot(N, V)), w = fwidth(d) + 0.004;
        // Két éles lépcső: fény, félárnyék, mélyárnyék.
        float a = smoothstep(0.12 - w, 0.12 + w, d), b = smoothstep(-0.42 - w, -0.42 + w, d);
        vec3 c = mix(vC * arny * 0.72, vC * mix(arny, vec3(1.0), 0.34), b); c = mix(c, vC * feny, a);
        float s = dot(N, normalize(L + V)); c += feny * 0.42 * smoothstep(0.965, 0.975, s) * a;
        c = mix(c, szel, 0.75 * smoothstep(0.66, 0.70, f) * smoothstep(-0.25, 0.1, dot(N.xy, normalize(vec2(-L.x, 0.55)))));
        c = mix(c, vC * 1.12, izzik); c = mix(c, vec3(1.0), villan);
        gl_FragColor = vec4(min(c, vec3(1.0)), sur);
        #include <colorspace_fragment>
      }`,
  }) as unknown as Manga;
}
/** A körvonal: ugyanaz a test kifordítva, a képernyőn állandó vastagsággal. */
const tusok = new Map<string, ShaderMaterial>();
export function tus(vastag = 1, color = TUS): ShaderMaterial {
  const kulcs = vastag + color;
  if (!tusok.has(kulcs)) tusok.set(kulcs, new ShaderMaterial({
    uniforms: { v: { value: 0.0042 * vastag }, szin: { value: new Color(color) } }, side: BackSide, toneMapped: false,
    vertexShader: /* glsl */`uniform float v; attribute vec3 sima;
      void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * sima); vec2 k = normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-5);
        float ar = projectionMatrix[1][1] / projectionMatrix[0][0]; p.xy += k * vec2(v / ar, v) * 2.0 * p.w; gl_Position = p; }`,
    fragmentShader: /* glsl */`uniform vec3 szin; void main() { gl_FragColor = vec4(szin, 1.0);
      #include <colorspace_fragment>
      }`,
  }));
  return tusok.get(kulcs)!;
}

type Hely = [number, number, number];
/** Egy darab: forma, szín, hely, forgatás, méret. */
export interface Darab { g: BufferGeometry; c: string; p?: Hely; r?: Hely; s?: Hely | number }
const m4 = new Matrix4(), q4 = new Quaternion(), e4 = new Euler(), s4 = new Vector3(), p4 = new Vector3();
/** Egyetlen hálóba olvasztja a darabokat, csúcsszínekkel. Egy test így egy (körvonallal kettő) rajzolási hívás. */
export function gyur(darabok: readonly Darab[]): BufferGeometry {
  const all = darabok.map(({ g, c, p = [0, 0, 0], r = [0, 0, 0], s = 1 }) => {
    const n = (g.index ? g.toNonIndexed() : g.clone()), db = n.getAttribute('position').count, k = new Color(c);
    for (const name of Object.keys(n.attributes)) if (name !== 'position' && name !== 'normal') n.deleteAttribute(name);
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    // Az éles sarkoknál is összefüggő körvonalhoz: azonos helyű csúcsok közös, átlagolt normálja.
    const pos = n.getAttribute('position'), nor = n.getAttribute('normal'), kozos = new Map<string, Vector3>(), kulcs = (i: number) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    for (let i = 0; i < db; i++) { const v = kozos.get(kulcs(i)) ?? new Vector3(); v.add(p4.set(nor.getX(i), nor.getY(i), nor.getZ(i))); kozos.set(kulcs(i), v); }
    const sima = new Float32Array(db * 3); for (let i = 0; i < db; i++) { const v = p4.copy(kozos.get(kulcs(i))!); if (v.lengthSq() < 1e-6) v.set(nor.getX(i), nor.getY(i), nor.getZ(i)); v.normalize().toArray(sima, i * 3); }
    n.setAttribute('sima', new Float32BufferAttribute(sima, 3));
    n.setAttribute('color', new Float32BufferAttribute(Array.from({ length: db }, () => [k.r, k.g, k.b]).flat(), 3));
    const sc = typeof s === 'number' ? s4.setScalar(s) : s4.set(...s);
    m4.compose(new Vector3(...p), q4.setFromEuler(e4.set(...r)), sc.clone()); n.applyMatrix4(m4);
    const nm = m4.clone().invert().transpose(), sa = n.getAttribute('sima');
    for (let i = 0; i < db; i++) { p4.fromBufferAttribute(sa, i).transformDirection(nm); sa.setXYZ(i, p4.x, p4.y, p4.z); }
    return n;
  });
  const g = mergeGeometries(all, false)!;
  g.computeBoundingSphere();
  return g;
}
export interface Test { node: Group; mesh: Mesh<BufferGeometry, Manga>; anyag: Manga }
/** Kész test körvonallal. */
export function test(parent: Object3D, h: Hangulat, darabok: readonly Darab[] | BufferGeometry, opts: { vonal?: number; izzik?: number; ketoldalas?: boolean } = {}): Test {
  const g = darabok instanceof BufferGeometry ? darabok : gyur(darabok), node = new Group(), anyag = manga(h, opts), mesh = new Mesh(g, anyag);
  if (opts.vonal !== 0) node.add(new Mesh(g, tus(opts.vonal ?? 1)));
  node.add(mesh); parent.add(node);
  return { node, mesh, anyag };
}

// --- Formák ---
export const gomb = (r = 1, n = 3) => new IcosahedronGeometry(r, n);
const lagy = (r: number, sx: number, sy: number) => new SphereGeometry(r, sx, sy);
export const golyo = lagy(1, 20, 14);
export const kocka = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.05, h / 2.05, d / 2.05));
export const rud = (r1: number, r2: number, h: number, n = 14) => new CylinderGeometry(r1, r2, h, n);
export const kup = (r: number, h: number, n = 10) => new ConeGeometry(r, h, n);
export const gyuru = (r: number, t: number, iv = Math.PI * 2) => new TorusGeometry(r, t, 8, 30, iv);
export const lap = (w: number, h: number) => new PlaneGeometry(w, h);
export const alak = (pontok: readonly (readonly [number, number])[], vastag = 0.3, perem = 0.06): BufferGeometry => {
  const s = new Shape(); pontok.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
  const g = new ExtrudeGeometry(s, { depth: vastag, bevelEnabled: perem > 0, bevelSize: perem, bevelThickness: perem, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -vastag / 2);
  return g;
};
export const sik = (pontok: readonly (readonly [number, number])[]) => new ShapeGeometry(new Shape(pontok.map(([x, y]) => ({ x, y }) as never)));
export const doboz = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

/** Rajzolt kép textúrának. */
export function vaszon(w: number, h: number, rajz: (c: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  const e = document.createElement('canvas'); e.width = w; e.height = h; rajz(e.getContext('2d')!, w, h);
  const t = new CanvasTexture(e); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const jel = (color: string, opacity = 1, opts: { elol?: boolean } = {}) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !opts.elol, toneMapped: false, side: DoubleSide });

// --- Rajzfilmes robbanás: gomolygó gömbfürt, amely fehéren villan, sárgán nő, aztán lila füstté fakul ---
const FAZIS = ['#ffffff', '#fff2a0', '#ffb13d', '#ef5a3c', '#6b3a63', '#33233f'].map((c) => new Color(c));
export class Robbanasok {
  readonly root = new Group();
  private pool; private next = 0;
  constructor(h: Hangulat, db = 9) {
    const g = gyur([{ g: gomb(1, 2), c: '#ffffff' }]), tuskuszal = new ShapeGeometry(new Shape(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, r = i % 2 ? 0.52 : 1 + 0.35 * ((i * 7) % 5) / 5; return { x: Math.cos(a) * r, y: Math.sin(a) * r } as never; })));
    this.pool = Array.from({ length: db }, () => {
      const node = new Group(), anyag = manga(h, { izzik: 0.55 }), vonal = tus(0.9);
      const gombok = Array.from({ length: 8 }, (_, i) => { const a = i * 2.4, k = i ? 0.75 : 0, o = new Group(); o.add(new Mesh(g, vonal), new Mesh(g, anyag)); node.add(o); return { o, x: Math.cos(a) * k, y: Math.sin(a) * k * 0.9 + 0.1, z: Math.sin(a * 1.7) * 0.4, r: i ? 0.42 + 0.2 * ((i * 3) % 4) / 4 : 0.8 }; });
      const csillag = new Mesh(tuskuszal, jel('#ffffff')), keret = new Mesh(tuskuszal, jel(TUS)); csillag.position.z = 1.3; keret.position.z = 1.25; csillag.renderOrder = 12; keret.renderOrder = 11; node.add(keret, csillag);
      node.visible = false; node.userData.nyers = true; this.root.add(node);
      return { node, anyag, gombok, csillag, keret, t: 9, r: 1, zold: false };
    });
  }
  /** `zold`: savas loccsanás tűz helyett. */
  add(x: number, y: number, z: number, r: number, zold = false): void {
    const p = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    p.node.position.set(x, y, z); p.t = 0; p.r = r; p.zold = zold; p.node.visible = true;
  }
  clear(): void { for (const p of this.pool) { p.t = 9; p.node.visible = false; } }
  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.node.visible) continue;
      p.t += dt / (0.55 + 0.22 * Math.sqrt(p.r));
      if (p.t >= 1) { p.node.visible = false; continue; }
      const no = 1 - (1 - Math.min(1, p.t * 2.2)) ** 3, f = p.t * (FAZIS.length - 1.01), i = Math.floor(f);
      p.anyag.uniforms.szin.value.copy(FAZIS[i]).lerp(FAZIS[i + 1], f - i); if (p.zold) p.anyag.uniforms.szin.value.set(p.t < 0.2 ? '#f6ffd0' : p.t < 0.6 ? '#b6f03c' : '#5a9a2c');
      p.gombok.forEach(({ o, x, y, z, r }, n) => { const s = p.r * r * no * (p.t < 0.45 ? 1 : Math.max(0, 1 - ((p.t - 0.45) / 0.55) ** (1 + n % 3 * 0.5))); o.scale.setScalar(Math.max(1e-3, s)); o.position.set(x * p.r * no * 1.1, (y * no + 0.55 * p.t * p.t) * p.r, z * p.r); });
      const cs = p.t < 0.16; p.csillag.visible = p.keret.visible = cs; if (cs) { const s = p.r * (0.8 + 5 * p.t); p.csillag.scale.setScalar(s); p.keret.scale.setScalar(s * 1.12); p.csillag.rotation.z = p.keret.rotation.z = p.r * 7; }
    }
  }
}

/** Égbolt: függőleges színátmenet, sugárzó korong és lassan forgó, éles fénypászmák. */
export function egbolt(also: string, kozep: string, felso: string, korong: string, x: number, y: number, r: number, pasztak = 0.1, udvar = 0.42) {
  const m = new ShaderMaterial({
    uniforms: { a: { value: new Color(also) }, b: { value: new Color(kozep) }, c: { value: new Color(felso) }, k: { value: new Color(korong) }, hely: { value: new Vector3(x, y, r) }, ido: { value: 0 }, p: { value: pasztak }, dul: { value: 0 }, udv: { value: udvar } },
    depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 q; uniform vec3 a, b, c, k, hely; uniform float ido, p, dul, udv;
      void main() {
        float h = q.y / 60.0 + 0.5; vec3 s = mix(a, b, smoothstep(0.30, 0.52, h)); s = mix(s, c, smoothstep(0.5, 0.86, h));
        vec2 d = q - hely.xy; float l = length(d), sz = atan(d.y, d.x);
        // A végső jelenetben a pászmák felerősödnek és pörögnek.
        float pa = step(0.0, sin(sz * 11.0 + ido)) * (0.55 + 0.45 * smoothstep(60.0, 5.0, l));
        s = mix(s, k, pa * (p + 0.35 * dul));
        s = mix(s, k, 0.5 * udv * smoothstep(hely.z * 1.95, hely.z * 1.94, l)); s = mix(s, k, udv * smoothstep(hely.z * 1.42, hely.z * 1.41, l)); s = mix(s, mix(k, vec3(1.0), 0.55), smoothstep(hely.z + 0.06, hely.z - 0.06, l));
        gl_FragColor = vec4(s, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(190, 60), m); mesh.position.set(0, 8, -58); mesh.renderOrder = -60;
  return { mesh, u: m.uniforms as unknown as { a: { value: Color }; b: { value: Color }; c: { value: Color }; k: { value: Color }; ido: { value: number }; dul: { value: number } } };
}
/** Gomolyfelhők egy hálóban. */
export function felhok(h: Hangulat, helyek: readonly (readonly [number, number, number, number])[], color: string): Mesh<BufferGeometry, Manga> {
  const g = gomb(1, 2), d: Darab[] = [];
  for (const [x, y, z, r] of helyek) for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2, k = 1 - a * a * 0.72; d.push({ g, c: color, p: [x + a * r * 2.3, y + (i % 2 ? 0.16 : -0.05) * r, z + (i % 3) * 0.3 * r], s: [r * k * 1.05, r * k * 0.8, r * k * 0.7] }); }
  const m = new Mesh(gyur(d), manga(h)); m.renderOrder = -40;
  return m;
}
export const elrejt = (o: Object3D, igen: boolean) => { o.visible = !igen; };
