import { CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const UJ = {
  /** Rózsaszín fánk, szórócukorral. */
  fank(be: Be) {
    be('#e2a867', new TorusGeometry(0.47, 0.24, 14, 30).rotateX(Math.PI / 2).scale(1, 0.62, 1), 0, 0.13, 0);
    be('#ff86b4', new TorusGeometry(0.47, 0.235, 14, 30).rotateX(Math.PI / 2).scale(1, 0.55, 1), 0, 0.19, 0);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.36 + 0.075 * (i % 4); be(['#ffffff', '#6fd3ff', '#ffe45e', '#8be08a'][i % 4], new CapsuleGeometry(0.025, 0.09, 3, 6).rotateZ(Math.PI / 2).rotateY(i * 1.9), Math.cos(a) * r, 0.325 - 0.05 * Math.abs(i % 4 - 1.5), Math.sin(a) * r); }
  },
  /** Félbevágott avokádó, nagy barna maggal. */
  avokado(be: Be) {
    const korte = (m: number, y: number, h: number, c: string) => { be(c, new SphereGeometry(1, 26, 14).scale(0.55 * m, h, 0.5 * m), 0, y, 0.16); be(c, new SphereGeometry(1, 22, 12).scale(0.36 * m, h * 0.96, 0.5 * m), 0, y, -0.32); };
    korte(1, 0.12, 0.13, '#3e6b35'); korte(0.88, 0.16, 0.115, '#d5e88a'); be('#8a5230', new SphereGeometry(0.25, 20, 14).scale(1, 0.75, 1), 0, 0.26, 0.2); be('#c98f66', new SphereGeometry(0.06, 10, 8), -0.08, 0.42, 0.14);
  },
  /** Lila polipkar, tapadókorongokkal. */
  polipkar(be: Be) {
    const p = Array.from({ length: 13 }, (_, i) => { const a = i * 0.52, r = 0.66 - 0.042 * i; return new Vector3(Math.cos(a) * r, 0.13, Math.sin(a) * r); });
    be('#9b6fd6', new TubeGeometry(new CatmullRomCurve3(p), 60, 0.135, 12), 0, 0, 0); be('#9b6fd6', new SphereGeometry(0.135, 12, 10), p[0].x, 0.13, p[0].z); be('#9b6fd6', new SphereGeometry(0.135, 12, 10), p[12].x, 0.13, p[12].z);
    p.forEach((q, i) => { if (i < 12) be('#ffd3ec', new CylinderGeometry(0.07, 0.07, 0.05, 14), q.x, 0.265, q.z); });
  },
  /** Csíkos zokni. Az illata nem látszik. */
  zokni(be: Be) {
    const v = new Vector3(-0.3, 0, -0.55);
    for (let i = 0; i < 5; i++) be(i % 2 ? '#ffffff' : '#4aa8e8', new RoundedBoxGeometry(0.44, 0.2, 0.205, 3, 0.07), v.x, 0.11, v.z + i * 0.19);
    be('#4aa8e8', new RoundedBoxGeometry(0.85, 0.22, 0.44, 3, 0.1), 0.05, 0.12, 0.45); be('#ff7a68', new SphereGeometry(0.22, 16, 12).scale(1, 0.55, 1), 0.44, 0.12, 0.45); be('#ff7a68', new SphereGeometry(0.2, 16, 12).scale(1, 0.55, 1), -0.33, 0.12, 0.5); be('#e8f4fb', new RoundedBoxGeometry(0.52, 0.23, 0.14, 3, 0.06), -0.3, 0.12, -0.68);
  },
  /** Két kolbász, mustárral. */
  kolbasz(be: Be) {
    for (const z of [-0.21, 0.21]) { be('#a8452f', new CapsuleGeometry(0.17, 1, 6, 16).rotateZ(Math.PI / 2), 0, 0.17, z); for (const s of [-1, 1]) be('#7c2f20', new SphereGeometry(0.05, 8, 6), s * 0.7, 0.17, z); }
    const m = Array.from({ length: 11 }, (_, i) => new Vector3(-0.6 + i * 0.12, 0.345, (i % 2 ? 1 : -1) * 0.2)); be('#ffd23d', new TubeGeometry(new CatmullRomCurve3(m), 70, 0.045, 8), 0, 0, 0);
  },
};
type Be = (szin: string, g: BufferGeometry, x: number, y: number, z: number) => void;
export type UjEtel = keyof typeof UJ;
/** A Blender-modellből hiányzó ételek, ugyanakkorák és ugyanolyan szemből nézve is olvashatók, mint a többi. */
export function ujEtel(id: UjEtel): Group {
  const g = new Group();
  UJ[id]((szin, geo, x, y, z) => { const m = new Mesh(geo, new MeshStandardMaterial({ color: szin })); m.position.set(x, y, z); g.add(m); });
  return g;
}
