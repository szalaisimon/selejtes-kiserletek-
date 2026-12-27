import { CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import { BRAIN_LIVES, GATE_LIVES, GATES, type BoardState } from '../shared/palya.ts';
import { COLORS } from '../shared/protocol.ts';

const FREE = '#ffd21f', INK = '#1d161a', RADIUS = 2, dir = new Vector3();
/** Ilyen közelről takarná el a tábla a bábut. */
const COVERS = 3.4;

/** Lebegő tábla: szív és hogy hány életet ér. */
function sign(): { sprite: Sprite; draw: (lives: number, color: string) => void } {
  // Böngésző nélkül, a tesztben nincs mire rajzolni.
  if (typeof document === 'undefined') return { sprite: new Sprite(), draw() {} };
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, map = new CanvasTexture(canvas);
  canvas.width = 256; canvas.height = 144;
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const sprite = new Sprite(new SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
  sprite.renderOrder = 6;
  let key = '';
  return {
    sprite,
    draw(lives, color) {
      if (key === lives + color) return;
      key = lives + color;
      c.clearRect(0, 0, 256, 144);
      c.fillStyle = INK; c.beginPath(); c.roundRect(4, 4, 248, 136, 40); c.fill();
      c.fillStyle = color; c.beginPath(); c.roundRect(14, 14, 228, 116, 32); c.fill();
      c.fillStyle = INK;
      c.font = '900 104px Tabla, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`+${lives}`, 82, 77);
      c.fillStyle = '#e0243f'; c.beginPath();
      c.moveTo(182, 112); c.bezierCurveTo(120, 72, 142, 32, 168, 36); c.bezierCurveTo(177, 37, 182, 47, 182, 52); c.bezierCurveTo(182, 47, 187, 37, 196, 36); c.bezierCurveTo(222, 32, 244, 72, 182, 112);
      c.fill();
      map.needsUpdate = true;
    },
  };
}

/** A pálya kapui és az agy fölötti tábla. Az elvitt kapu a gazdája színét kapja, és a táblája eltűnik. */
export class Kapuk {
  readonly root = new Group();
  private readonly gates = GATES.map(() => {
    const node = new Group(), steel = new MeshStandardMaterial({ color: '#e3ebee', roughness: 0.35, metalness: 0.4 }), light = new MeshBasicMaterial({ color: FREE, toneMapped: false }), label = sign();
    const arch = new Mesh(new TorusGeometry(RADIUS, 0.2, 10, 36, Math.PI), light);
    node.add(arch);
    for (const k of [-1, 1]) { const foot = new Mesh(new CylinderGeometry(0.34, 0.46, 0.9, 18), steel); foot.position.set(k * RADIUS, -0.1, 0); node.add(foot); }
    this.root.add(node, label.sprite);
    return { node, light, label, open: 0, dim: 0 };
  });
  private readonly brain = sign();
  private brainDim = 0;

  constructor() { this.root.add(this.brain.sprite); }

  /** `spot`: egy mező mostani helye. `mover`: a soron lévő bábu; előtte a tábla elhalványul, hogy látni lehessen. */
  update(b: BoardState, spot: (id: number) => Vector3, brain: Vector3, time: number, dt: number, near: number, mover: { x: number; z: number } | null): void {
    const ease = 1 - Math.exp(-7 * dt), covers = (p: Vector3) => (mover && Math.hypot(mover.x - p.x, mover.z - p.z) < COVERS ? 1 : 0);
    this.gates.forEach((g, n) => {
      const id = GATES[n], p = spot(id), owner = b.gates[n], fresh = b.opened.includes(n) && b.phase === 'szedes';
      dir.copy(spot(id + 1)).sub(spot(id - 1));
      g.node.position.copy(p);
      g.node.rotation.y = Math.atan2(dir.x, dir.z);
      g.open += ((owner === null ? 0 : 1) - g.open) * ease;
      g.dim += (covers(p) - g.dim) * ease;
      g.light.color.set(owner === null ? FREE : owner < 0 ? '#7f8d92' : COLORS[owner]);
      g.node.scale.setScalar(fresh ? 1 + 0.12 * Math.sin(time * 14) : 1);
      g.label.sprite.visible = g.open < 0.97;
      g.label.sprite.position.set(p.x, p.y + RADIUS + 1.1 + 0.12 * Math.sin(time * 2 + n) + 2.5 * g.open, p.z);
      g.label.sprite.material.opacity = (1 - g.open) * (1 - 0.85 * g.dim);
      g.label.sprite.scale.set(3.2 * near, 1.8 * near, 1);
      g.label.draw(GATE_LIVES, FREE);
    });
    const { sprite } = this.brain;
    this.brain.draw(BRAIN_LIVES[b.wakers.length ? 1 : 0], FREE);
    sprite.visible = b.phase !== 'agy';
    this.brainDim += (covers(brain) - this.brainDim) * ease;
    sprite.material.opacity = 1 - 0.85 * this.brainDim;
    sprite.position.set(brain.x, brain.y + 3.4 + 0.15 * Math.sin(time * 2), brain.z);
    sprite.scale.set(3.9 * near, 2.2 * near, 1);
  }
}
