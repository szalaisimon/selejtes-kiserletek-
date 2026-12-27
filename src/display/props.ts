import { type BufferGeometry, CircleGeometry, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, type MeshBasicMaterial } from 'three';
import { Barrel, Magnet, Mine, type ElementKind, type ElementState } from '../game/elements.ts';
import { MODES, type Mode } from '../shared/modes.ts';
import { flat, type Particles } from './effects.ts';

/** Amelyik elem bármelyik játékban előfordul. A többi modelljét be sem töltjük. */
export const USED_KINDS = [...new Set(MODES.flatMap((m) => (m.elements ?? []).map((e) => e.kind)))];
const most = (kind: ElementKind) => Math.max(...MODES.map((m) => (m.elements ?? []).filter((e) => e.kind === kind).length));

interface Prop {
  node: Object3D;
  /** Mozgó rész és alaphelyzete. */
  part: Object3D | null; restY: number;
  /** Veszélyzóna a padlón. */
  zone: Mesh<CircleGeometry | RingGeometry, MeshBasicMaterial> | null;
  /** Villogó részek. A hálót jegyezzük meg, mert az anyaga minőségi szintenként más. */
  glow: Mesh<BufferGeometry, MeshStandardMaterial>[]; base: number[];
  used: boolean;
}
const ZONES: Partial<Record<ElementKind, number>> = { hordo: Barrel.BLAST.radius, akna: Mine.BLAST.radius, magnes: Magnet.RADIUS };

/** Terepelemek kirajzolása a szerver állapotából. Minden példány induláskor elkészül. */
export class Props {
  readonly root = new Object3D();
  private pools = new Map<ElementKind, Prop[]>();
  private all: Prop[];
  private rails: Mesh[] = [];

  constructor(models: Map<ElementKind, Object3D>) {
    for (const [kind, model] of models) {
      this.pools.set(kind, Array.from({ length: most(kind) }, () => {
        const node = model.clone(), part = node.getObjectByName('mozgo') ?? node.getObjectByName('spin_lapat') ?? null;
        const glow: Prop['glow'] = [];
        node.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          o.castShadow = true;
          // Az izzó részek külön villognak, ezért saját anyag kell nekik.
          if (['szikra', 'izzas', 'feny'].includes(o.material.name)) { o.material = o.material.clone(); glow.push(o); }
        });
        const radius = ZONES[kind];
        const zone = radius ? flat(new RingGeometry(radius - 0.14, radius, 48), kind === 'magnes' ? '#edf2ee' : '#ff5a2e', 0, 0.05) : null;
        node.visible = false;
        this.root.add(node);
        if (zone) { zone.visible = false; this.root.add(zone); }
        return { node, part, restY: part?.position.y ?? 0, zone, glow, base: glow.map((g) => g.material.emissiveIntensity), used: false };
      }));
    }
    this.all = [...this.pools.values()].flat();
    const slot = new MeshStandardMaterial({ color: '#10201f', roughness: 0.9 });
    this.rails = Array.from({ length: most('fureszlap') }, () => {
      const m = new Mesh(new PlaneGeometry(1, 0.34), slot);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.root.add(m);
      return m;
    });
  }

  setMode(mode: Mode): void {
    const saws = (mode.elements ?? []).filter((e) => e.kind === 'fureszlap');
    this.rails.forEach((rail, i) => {
      const s = saws[i], to = s?.to;
      rail.visible = !!to;
      if (!to) return;
      rail.position.set((s.x + to.x) / 2, 0.02, (s.z + to.z) / 2);
      rail.scale.x = Math.hypot(to.x - s.x, to.z - s.z) + 0.4;
      rail.rotation.z = -Math.atan2(to.z - s.z, to.x - s.x);
    });
  }

  update(states: ElementState[], time: number, dt: number, particles: Particles): void {
    for (const p of this.all) { p.used = p.node.visible = false; if (p.zone) p.zone.visible = false; }
    for (const s of states) {
      const pool = this.pools.get(s.kind);
      if (pool) for (const p of pool) if (!p.used) { p.used = true; this.draw(p, s, time, dt, particles); break; }
    }
  }

  private draw(p: Prop, s: ElementState, time: number, dt: number, particles: Particles): void {
    const { node, part, zone } = p;
    node.visible = s.on;
    if (!s.on) return;
    node.position.set(s.x, s.y, s.z);
    const pulse = 0.5 + 0.5 * Math.sin(time * 22);
    switch (s.kind) {
      case 'bumper': part?.scale.set(1 + s.s * 0.22, 1 - s.s * 0.4, 1 + s.s * 0.22); break;
      case 'rugo': if (part) part.position.y = p.restY + s.s * 0.8; break;
      case 'hordo': {
        node.rotation.y = s.angle;
        this.warn(p, s, 0.4 + 0.6 * pulse);
        node.scale.setScalar(1 + s.s * (0.1 + 0.12 * pulse));
        break;
      }
      case 'gozfuvoka':
        this.warn(p, s, pulse);
        if (part) part.rotation.x += ((s.s >= 1 ? -1.2 : s.s > 0 ? -0.12 * pulse : 0) - part.rotation.x) * Math.min(1, dt * 18);
        if (s.s >= 1) { particles.puff(s.x, s.z, 0.6, '#edf2ee', 14); particles.puff(s.x, s.z, 0.6, '#c9d8d4', 11); }
        break;
      case 'magnes': {
        node.position.y += Math.sin(time * 1.8) * 0.15;
        node.rotation.z = s.s ? Math.sin(time * 34) * 0.06 : Math.sin(time * 1.1) * 0.08;
        // A gyűrű befelé húzódik: ebből látszik, hogy magához ránt.
        const k = 1 - ((time * 1.5) % 1);
        if (zone) { zone.visible = s.s > 0; zone.position.set(s.x, 0.05, s.z); zone.scale.setScalar(Math.max(0.05, k)); zone.material.opacity = 0.75 * (1 - k * 0.6); }
        break;
      }
      case 'akna':
        if (part) part.position.y = p.restY - s.s * 0.09;
        this.warn(p, s, 0.3 + 0.7 * pulse);
        break;
      case 'fureszlap': if (part) part.rotation.y += dt * 15; break;
      case 'ventilator': node.rotation.y = s.angle; if (part) part.rotation.y += dt * 18; break;
    }
  }

  /** Amíg élesedik, villog, és a padlón látszik a veszélyzóna. */
  private warn({ zone, glow, base }: Prop, s: ElementState, strength: number): void {
    const on = s.s > 0;
    if (zone) { zone.visible = on; zone.position.set(s.x, 0.05, s.z); zone.material.opacity = strength; }
    for (let i = 0; i < glow.length; i++) glow[i].material.emissiveIntensity = base[i] * (on ? 1 + 4 * strength : 1);
  }
}
