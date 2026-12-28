import { CanvasTexture, Color, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector2, Vector3 } from 'three';
import { BRAIN_LIVES, GATE_LIVES, GATES, type BoardState } from '../shared/palya.ts';
import { COLORS } from '../shared/protocol.ts';
import type { Villamok } from './villamok.ts';

const FREE = '#ffd21f', INK = '#1d161a', RADIUS = 2, dir = new Vector3();
/** Legfeljebb ennyire fordul el a kapu a nézőtől. */
const FERDE = 0.75;
/** Ilyen közelről takarná el a tábla a bábut. */
const COVERS = 3.4;

/** Lebegő tábla: szív és hogy hány életet ér. */
export function sign(tooth=false): { sprite: Sprite; draw: (lives: number, color: string) => void } {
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
      if(tooth){c.fillText(lives+'+',128,77);map.needsUpdate=true;return}
      c.fillText(`+${lives}`, 82, 77);
      c.fillStyle = '#e0243f'; c.beginPath();
      c.moveTo(182, 112); c.bezierCurveTo(120, 72, 142, 32, 168, 36); c.bezierCurveTo(177, 37, 182, 47, 182, 52); c.bezierCurveTo(182, 47, 187, 37, 196, 36); c.bezierCurveTo(222, 32, 244, 72, 182, 112);
      c.fill();
      map.needsUpdate = true;
    },
  };
}

/** Az oszlop alakja: talp, nyak, három szigetelőgyűrű. */
const OSZLOP = new LatheGeometry([[0.62, -0.55], [0.62, -0.2], [0.42, -0.05], [0.24, 0.1], [0.24, 0.3], [0.46, 0.42], [0.24, 0.54], [0.24, 0.72], [0.42, 0.84], [0.22, 0.96], [0.22, 1.12], [0.36, 1.24], [0.16, 1.36], [0, 1.38]].map(([x, y]) => new Vector2(x, y)), 18), GOMB = new SphereGeometry(0.34, 18, 12);
const bal = new Vector3(), jobb = new Vector3(), szin = new Color();

/** A pálya kapui és az agy fölötti tábla: két réz oszlop, köztük sistergő ív. Az elvitt kapu a gazdája színét kapja, és a táblája eltűnik. */
export class Kapuk {
  readonly root = new Group();
  private readonly gates = GATES.map(() => {
    const node = new Group(), steel = new MeshStandardMaterial({ name: 'kapuoszlop', color: '#d9904c', roughness: 0.3, metalness: 0.55 }), light = new MeshBasicMaterial({ color: FREE, toneMapped: false }), label = sign();
    // A vékony, izzó ív akkor is megmarad, ha a szikrák épp máshol járnak: így a kapu minden képkockán látszik.
    const arch = new Mesh(new TorusGeometry(RADIUS, 0.09, 8, 36, Math.PI), light);
    arch.position.y = 0.95; node.add(arch);
    for (const k of [-1, 1]) { const post = new Mesh(OSZLOP, steel), ball = new Mesh(GOMB, light); post.position.x = ball.position.x = k * RADIUS; ball.position.y = 1.2; node.add(post, ball); }
    this.root.add(node, label.sprite);
    return { node, arch, light, label, open: 0, dim: 0, turn: NaN };
  });
  private readonly brain = sign();
  private brainDim = 0;

  constructor() { this.root.add(this.brain.sprite); }

  /** `spot`: egy mező mostani helye. `mover`: a soron lévő bábu; előtte a tábla elhalványul, hogy látni lehessen. */
  update(b: BoardState, spot: (id: number) => Vector3, brain: Vector3, time: number, dt: number, near: number, mover: { x: number; z: number } | null, villamok: Villamok): void {
    const ease = 1 - Math.exp(-7 * dt), covers = (p: Vector3) => (mover && Math.hypot(mover.x - p.x, mover.z - p.z) < COVERS ? 1 : 0);
    this.gates.forEach((g, n) => {
      const id = GATES[n], p = spot(id), owner = b.gates[n], fresh = b.opened.includes(n) && b.phase === 'szedes';
      g.node.visible=id>=b.plan.start; if(!g.node.visible){g.label.sprite.visible=false;return} g.node.position.copy(p);
      if (Number.isNaN(g.turn)) {
        // Az útra merőlegesen áll, de élével sosem fordul a kamera felé: úgy csak egy vonalnak látszana. Egyszer dől el, hogy a légzéstől ne billegjen.
        dir.copy(spot(id + 1)).sub(spot(id - 1)); if (dir.z < 0) dir.negate();
        g.turn = Math.max(-FERDE, Math.min(FERDE, Math.atan2(dir.x, dir.z)));
      }
      g.node.rotation.y = g.turn;
      g.open += ((owner === null ? 0 : 1) - g.open) * ease;
      g.dim += (covers(p) - g.dim) * ease;
      g.light.color.set(owner === null ? FREE : owner < 0 ? '#7f8d92' : COLORS[owner]);
      g.node.scale.setScalar(fresh ? 1 + 0.12 * Math.sin(time * 14) : 1);
      const nx = Math.cos(g.node.rotation.y), nz = -Math.sin(g.node.rotation.y), taken = owner !== null;
      bal.set(p.x - nx * RADIUS, p.y + 1.15, p.z - nz * RADIUS); jobb.set(p.x + nx * RADIUS, p.y + 1.15, p.z + nz * RADIUS);
      szin.copy(g.light.color);
      for (let i = 0; i < (fresh ? 3 : taken ? 1 : 2); i++) villamok.gorbe((t, out) => { const a = Math.PI * t; out.lerpVectors(bal, jobb, 0.5 - 0.5 * Math.cos(a)); out.y += RADIUS * Math.sin(a); }, time, 20 + n * 5 + i, szin, { darab: 9, vastag: fresh ? 1.3 : 0.75, ingas: fresh ? 0.7 : 0.34, ero: (taken && !fresh ? 0.45 : 1) * (1 - 0.85 * g.dim) });
      // Aki épp a kapuban áll, azt nem takarhatja az ív.
      g.arch.visible = g.dim < 0.5;
      g.label.sprite.visible = g.open < 0.97;
      g.label.sprite.position.set(p.x, p.y + RADIUS + 2.0 + 0.12 * Math.sin(time * 2 + n) + 2.5 * g.open, p.z);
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
