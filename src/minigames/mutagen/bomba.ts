import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { pulse } from '../asztal.ts';
import { clamp01 } from '../kozos.ts';
import { glow } from '../premium.ts';
import type { ViewContext } from '../view.ts';
import { CELLS, COLS, ROWS, TILE, owner, type MutagenState } from './state.ts';

/** A pályára pottyanó ajándék: óriásecset (vastagabb csík) vagy festékbomba (egyszeri nagy folt). Mindkét grafikai nézet ezt mutatja. */
export function bomba(root: Object3D) {
  const anyag = (color: string, em = 0) => new MeshStandardMaterial({ color, roughness: 0.3, emissive: color, emissiveIntensity: em });
  const g = new Group(), feny = glow(g, '#fff6c8', 5.4), ecset = new Group(), golyo = new Group();
  const add = (p: Group, m: Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  add(ecset, new Mesh(new CylinderGeometry(0.13, 0.17, 1.5, 16), anyag('#e8a562')), 0, 0.75, 0);
  add(ecset, new Mesh(new CylinderGeometry(0.4, 0.4, 0.34, 20), anyag('#dfe9ee')), 0, -0.1, 0);
  add(ecset, new Mesh(new ConeGeometry(0.46, 0.95, 20).rotateX(Math.PI), anyag('#ff5fa8', 0.25)), 0, -0.68, 0);
  ecset.rotation.z = 0.5; ecset.position.y = 1.35;
  add(golyo, new Mesh(new SphereGeometry(0.72, 28, 20), anyag('#f6fbff', 0.15)), 0, 0, 0);
  COLORS.forEach((c, i) => { const a = i * Math.PI / 3, r = i % 2 ? 0.36 : -0.3; add(golyo, new Mesh(new SphereGeometry(0.24, 14, 10), anyag(c, 0.2)), 0.56 * Math.cos(a), r, 0.56 * Math.sin(a)); });
  add(golyo, new Mesh(new CylinderGeometry(0.16, 0.2, 0.24, 14), anyag('#33505c')), 0, 0.78, 0);
  golyo.position.y = 1.1;
  const kor = new Mesh(new TorusGeometry(1.15, 0.09, 8, 40), anyag('#fff6c8', 0.9)); kor.rotation.x = Math.PI / 2; kor.position.y = 0.08;
  feny.position.y = 1; g.add(ecset, golyo, kor); g.visible = false; root.add(g);
  return (s: MutagenState, { poses, time }: ViewContext) => {
    const b = s.bomba;
    g.visible = !!b;
    if (b) {
      // Gyorsulva pottyan, földet éréskor belapul, a végén lüktetve jelzi, hogy mindjárt eltűnik. A karikája végig a földön mutatja a helyét.
      const be = clamp01(b.t / 0.35), lap = pulse(b.t, 0.35, 0.22), y = 5 * (1 - be * be) + 0.12 * Math.sin(time * 5) * be;
      g.position.set(b.x, y, b.z); kor.position.y = 0.08 - y;
      ecset.visible = b.fajta === 0; golyo.visible = b.fajta === 1;
      ecset.rotation.y = golyo.rotation.y = time * 2.4;
      kor.scale.setScalar(1 + 0.12 * Math.sin(time * 7));
      const k = 1.1 - 0.13 * clamp01((1.2 - b.left) / 0.3) * (1 + Math.sin(time * 22));
      ecset.scale.set(k * (1 + 0.3 * lap), k * (1 - 0.35 * lap), k * (1 + 0.3 * lap)); golyo.scale.copy(ecset.scale);
    }
    poses.forEach((p, i) => { if (s.nagy[i]) p.node.scale.multiplyScalar(1.4); });
  };
}

/** Ekkora sugárban, ilyen gyorsan terül szét a festékbomba, cellában és cella/mp-ben. */
const FOLT = 9.6, TERUL = 42;
/** Melyik cella kié a képen. A festékbomba foltja középről terül szét, nem egyetlen képkockán ugrik elő. */
export function festek() {
  const kie = new Uint8Array(CELLS);
  let prev = '', sugar = FOLT, cx = 0, cz = 0, volt: MutagenState['bomba'] = null;
  return {
    kie,
    reset() { prev = ''; sugar = FOLT; volt = null; kie.fill(0); },
    /** Igaz, ha változott valami. */
    lep(s: MutagenState, dt: number): boolean {
      if (volt && !s.bomba && volt.fajta === 1 && volt.left > 0.05) { sugar = 0; cx = volt.x / TILE + COLS / 2 - 0.5; cz = volt.z / TILE + ROWS / 2 - 0.5; }
      volt = s.bomba;
      const terul = sugar < FOLT;
      if (!terul && s.paint === prev) return false;
      prev = s.paint;
      if (terul) sugar += TERUL * dt;
      for (let k = 0; k < CELLS; k++) {
        const id = owner(s.paint, k);
        if (id === kie[k]) continue;
        if (terul && sugar < FOLT) { const d = Math.hypot(k % COLS - cx, Math.floor(k / COLS) - cz); if (d > sugar && d < FOLT) continue; }
        kie[k] = id;
      }
      return true;
    },
  };
}
