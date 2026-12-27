import { AdditiveBlending, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';

/** Ennyiszer rajzolódik át egy ív másodpercenként: ettől sistereg, képkockaszámtól függetlenül. */
const SISTERGES = 22;
const a = new Vector3(), b = new Vector3(), ELOL = new Vector3(), szin = new Color();
const veletlen = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) - 0.5; };

/** Izzó elektromos ívek egyetlen rajzolásból. Minden képkockában `torol`, tetszőleges számú `iv`, majd `kesz`. */
export class Villamok {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly from: InstancedBufferAttribute; private readonly to: InstancedBufferAttribute; private readonly look: InstancedBufferAttribute;
  private n = 0;

  constructor(private readonly most = 220) {
    const g = new PlaneGeometry(1, 1), attr = (size: number) => { const x = new InstancedBufferAttribute(new Float32Array(most * size), size); x.setUsage(DynamicDrawUsage); return x; };
    g.setAttribute('iTol', this.from = attr(3)); g.setAttribute('iIg', this.to = attr(3)); g.setAttribute('iSzin', this.look = attr(4));
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
      vertexShader: `attribute vec3 iTol, iIg; attribute vec4 iSzin; varying vec4 vSzin; varying vec2 vHely;
        void main() {
          vec3 u = iIg - iTol; float hossz = max(length(u), 0.0001); u /= hossz;
          vec3 p = mix(iTol, iIg, position.y + 0.5) + u * position.y * iSzin.w * 0.35;
          p += normalize(cross(u, cameraPosition - p)) * position.x * iSzin.w;
          vSzin = iSzin; vHely = position.xy;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec4 vSzin; varying vec2 vHely;
        void main() {
          float d = abs(vHely.x) * 2.0, mag = smoothstep(0.26, 0.10, d), fel = pow(max(0.0, 1.0 - d), 2.6);
          gl_FragColor = vec4(mix(vSzin.rgb, vec3(1.0), 0.75) * mag + vSzin.rgb * fel * 0.75, 1.0);
          #include <colorspace_fragment>
        }`,
    }), most);
    const egy = new Matrix4(); for (let i = 0; i < most; i++) this.mesh.setMatrixAt(i, egy);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.count = 0;
  }
  torol(): void { this.n = 0; }
  private szakasz(p: Vector3, q: Vector3, color: Color, wide: number, power: number): void {
    if (this.n >= this.most) return;
    const i = this.n++;
    this.from.setXYZ(i, p.x, p.y, p.z); this.to.setXYZ(i, q.x, q.y, q.z); this.look.setXYZW(i, color.r * power, color.g * power, color.b * power, wide);
  }
  /**
   * Cikázó ív a `hely` görbe mentén (0-1). `ingas`: ennyire tér ki, a két végén semennyire. `mag`: minden ívnek más, hogy ne egyszerre rezdüljenek.
   * `agak`: ennyi rövid elágazás nő ki belőle.
   */
  gorbe(hely: (t: number, out: Vector3) => void, time: number, mag: number, color: string | Color, opts: { darab?: number; vastag?: number; ingas?: number; ero?: number; agak?: number } = {}): void {
    const { darab = 10, vastag = 0.7, ingas = 0.8, ero = 1, agak = 0 } = opts, kor = Math.floor(time * SISTERGES + mag * 7.3) + mag * 91;
    szin.set(color);
    hely(0, a);
    for (let i = 1; i <= darab; i++) {
      const t = i / darab, k = ingas * Math.sin(Math.PI * t) ** 0.6 * (i < darab ? 1 : 0);
      hely(t, b);
      b.x += veletlen(kor + i * 3.1) * 2 * k; b.y += veletlen(kor + i * 5.7) * 2 * k; b.z += veletlen(kor + i * 9.3) * 2 * k;
      this.szakasz(a, b, szin, vastag * (0.75 + 0.5 * (veletlen(kor + i) + 0.5)), ero);
      if (agak && i < darab && veletlen(kor + i * 13.7) + 0.5 < agak / darab) {
        ELOL.copy(b); ELOL.x += veletlen(kor + i * 17) * 5 * ingas; ELOL.y += veletlen(kor + i * 19) * 4 * ingas; ELOL.z += veletlen(kor + i * 23) * 5 * ingas;
        this.szakasz(b, ELOL, szin, vastag * 0.5, ero * 0.7);
      }
      a.copy(b);
    }
  }
  iv(p: Vector3, q: Vector3, time: number, mag: number, color: string | Color, opts?: Parameters<Villamok['gorbe']>[4]): void {
    this.gorbe((t, out) => { out.lerpVectors(p, q, t); }, time, mag, color, opts);
  }
  kesz(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.from.needsUpdate = this.to.needsUpdate = this.look.needsUpdate = true;
  }
}
