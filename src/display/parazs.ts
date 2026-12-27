import { AdditiveBlending, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial, type Vector3 } from 'three';

const szin = new Color();
/** Izzó, puha fénypontok egyetlen rajzolásból: gyöngyök az úton, szikrák, derengések. Minden képkockában `torol`, tetszőleges számú `pont`, majd `kesz`. */
export class Parazs {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly at: InstancedBufferAttribute; private readonly look: InstancedBufferAttribute;
  private n = 0;
  constructor(private readonly most = 160) {
    const g = new PlaneGeometry(1, 1);
    this.at = new InstancedBufferAttribute(new Float32Array(most * 4), 4); this.look = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
    this.at.setUsage(DynamicDrawUsage); this.look.setUsage(DynamicDrawUsage);
    g.setAttribute('iHely', this.at); g.setAttribute('iSzin', this.look);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      name: 'parazs', transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
      vertexShader: `attribute vec4 iHely, iSzin; varying vec4 vSzin; varying vec2 vU;
        void main() { vSzin = iSzin; vU = position.xy * 2.0; vec4 p = viewMatrix * vec4(iHely.xyz, 1.0); p.xy += position.xy * iHely.w; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec4 vSzin; varying vec2 vU;
        void main() { float r = length(vU), mag = smoothstep(0.5, 0.18, r) * vSzin.a, fel = pow(max(0.0, 1.0 - r), 2.2); gl_FragColor = vec4(mix(vSzin.rgb, vec3(1.0), 0.6) * mag + vSzin.rgb * fel * 0.8, 1.0);
          #include <colorspace_fragment>
        }`,
    }), most);
    const egy = new Matrix4(); for (let i = 0; i < most; i++) this.mesh.setMatrixAt(i, egy);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.count = 0;
  }
  torol(): void { this.n = 0; }
  /** `mag`: mennyire tömör a közepe: 1 gyöngy, 0 csak derengés. */
  pont(p: Vector3, meret: number, color: Color | string, ero = 1, mag = 1): void {
    if (this.n >= this.most || ero <= 0) return;
    szin.set(color); this.at.setXYZW(this.n, p.x, p.y, p.z, meret); this.look.setXYZW(this.n++, szin.r * ero, szin.g * ero, szin.b * ero, mag * Math.min(1, ero));
  }
  kesz(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) this.at.needsUpdate = this.look.needsUpdate = true; }
}
