import { BoxGeometry, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { INK } from '../diszlet.ts';

/** Fakó színek, mint az asztalon fekvő óriásé: telített csak a játékos lehet. */
const BOR = '#93a68c', ARNYAS = '#7d9179', KOROM = '#4a4038', UJJ = '#4f4956';

/** A Páciens ökle: a prés két feje helyett ez csap le. Az alja az origója, a karja a képből lóg be. Egyetlen háló, a színek a csúcsaiban. */
export function okol(): Mesh {
  const lista: BufferGeometry[] = [];
  const rak = (g: BufferGeometry, szin: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const c = new Color(szin), n = g.getAttribute('position').count, kesz = g.index ? g.toNonIndexed() : g, m = kesz.getAttribute('position').count;
    kesz.deleteAttribute('uv');
    kesz.setAttribute('color', new Float32BufferAttribute(Float32Array.from({ length: m * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    if (n) lista.push(kesz.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  };
  rak(new RoundedBoxGeometry(2.7, 2.3, 2, 4, 0.7), ARNYAS, 0.1, 1.2, -0.25);
  // Négy behajlított ujj egymás fölött, elöl körömmel, és keresztben rajtuk a hüvelykujj.
  for (let i = 0; i < 4; i++) {
    const y = 0.38 + i * 0.56, hossz = [1.45, 1.7, 1.75, 1.6][i];
    rak(new CapsuleGeometry(0.33, hossz, 6, 14), BOR, 0.05, y, 0.88, 0, 0, Math.PI / 2);
    rak(new SphereGeometry(0.38, 14, 10), BOR, -1.05, y, 0.6);
    rak(new CapsuleGeometry(0.17, 0.16, 4, 10).scale(1, 1, 0.5), KOROM, 0.05 + hossz / 2 + 0.05, y, 1.14, 0, 0, Math.PI / 2);
  }
  rak(new CapsuleGeometry(0.36, 1.25, 6, 14), BOR, 0.55, 1.95, 1.2, 0, 0, 0.95);
  rak(new CapsuleGeometry(0.19, 0.2, 4, 10).scale(1, 1, 0.5), KOROM, 0.02, 1.6, 1.5, 0, 0, 0.95);
  // Csukló, körben durva varrat, fölötte szakadt ruhaujj.
  rak(new CylinderGeometry(0.98, 0.88, 2.6, 24), BOR, 0.1, 3.2, -0.25);
  rak(new TorusGeometry(0.95, 0.06, 6, 32), INK, 0.1, 2.95, -0.25, Math.PI / 2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rak(new BoxGeometry(0.09, 0.46, 0.09), INK, 0.1 + Math.sin(a) * 0.96, 2.95, -0.25 + Math.cos(a) * 0.96, 0, a, i % 2 ? 0.2 : -0.2); }
  rak(new CylinderGeometry(1.45, 1.3, 14, 24), UJJ, 0.1, 11, -0.25);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; rak(new CylinderGeometry(0.34, 0.02, 0.5 + 0.35 * (i * 5 % 3), 4), UJJ, 0.1 + Math.sin(a) * 1.2, 3.85, -0.25 + Math.cos(a) * 1.2, 0, a); }
  const o = new Mesh(mergeGeometries(lista), new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }));
  o.castShadow = true;
  return o;
}
