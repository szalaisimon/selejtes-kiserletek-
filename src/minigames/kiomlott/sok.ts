import { BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Példányosított tárgyak a Kiömlött! és a Futószalag nézetéhez: sok mozgó dolog kevés rajzolási hívással. */
const FEHER = new Color('#ffffff');
/** Egy modellrész egyetlen hálóvá olvasztva: a színek a csúcsokba kerülnek, így minden tárgy ugyanazt a két anyagot (tömör, üveg) viseli. A `melyik` szerint csak az a része, amelyiknek ilyen az anyaga. */
export function egybe(o: Object3D, feher = false, melyik: (anyag: string) => boolean = () => true): { tomor: BufferGeometry | null; uveg: BufferGeometry | null } {
  o.updateMatrixWorld(true);
  const haza = o.matrixWorld.clone().invert(), lista: BufferGeometry[][] = [[], []];
  o.traverse((m) => {
    if (!(m instanceof Mesh) || !melyik((m.material as MeshStandardMaterial).name)) return;
    const anyag = m.material as MeshStandardMaterial, g = new BufferGeometry(), src = m.geometry as BufferGeometry, n = src.getAttribute('position').count, c = anyag.color.clone();
    // A bedobott akadály a dobó színét kapja: a kék része ezért fehér.
    if (feher && c.b > 0.3) c.set('#ffffff');
    g.setAttribute('position', src.getAttribute('position').clone()); g.setAttribute('normal', src.getAttribute('normal').clone());
    g.setAttribute('color', new Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
    lista[anyag.transparent ? 1 : 0].push(g.applyMatrix4(haza.clone().multiply(m.matrixWorld)));
  });
  const [tomor, uveg] = lista.map((l) => (l.length ? mergeGeometries(l) : null));
  return { tomor, uveg };
}
const hely = new Matrix4(), p = new Vector3(), q = new Quaternion(), e = new Euler(), m3 = new Vector3();
/** Példányosított tárgy: képkockánként újra kirakjuk, csak annyit rajzol, amennyi kell. */
export class Sok {
  readonly halok: InstancedMesh[] = [];
  constructor(geo: (BufferGeometry | null)[], anyag: Material[], private readonly max: number, arnyek: boolean) {
    geo.forEach((g, i) => {
      if (!g) return;
      const m = new InstancedMesh(g, anyag[i], max);
      m.frustumCulled = false; m.castShadow = arnyek && !i;
      for (let k = 0; k < max; k++) { m.setMatrixAt(k, hely.makeScale(0, 0, 0)); m.setColorAt(k, FEHER); }
      this.halok.push(m);
    });
  }
  private n = 0;
  kezd(): void { this.n = 0; }
  rak(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, szin: Color = FEHER): void {
    this.tedd(hely.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), m3.set(sx, sy, sz)), szin);
  }
  tedd(m4: Matrix4, szin: Color = FEHER): void {
    if (this.n >= this.max) return;
    for (const m of this.halok) { m.setMatrixAt(this.n, m4); m.setColorAt(this.n, szin); }
    this.n++;
  }
  vege(): void { for (const m of this.halok) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
}

export function vaszon(w: number, h: number, rajz: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = h;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  rajz(g);
  return new CanvasTexture(c);
}
/** A két közös anyag: minden tömör, illetve minden üveges tárgyé. */
export const kozosAnyag = () => [new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }), new MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.34, depthWrite: false })];
/** Puha szélű folt a tárgyak alá. */
export const puhaFolt = () => vaszon(64, 64, (g) => { const f = g.createRadialGradient(32, 32, 4, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(0.55, '#8a8a8a'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
