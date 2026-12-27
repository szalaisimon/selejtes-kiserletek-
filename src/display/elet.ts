import { Group, Material, MathUtils, Object3D, Quaternion, Vector3 } from 'three';

/** Ami lötyög a figurákon, és mennyire: agy, köpeny, nyeles szemek, fülek, nyelv, copf. A fej is lemarad egy kicsit. */
const LOOSE: Record<string, number> = { head: 0.35, brain: 0.8, mantle: 0.9, stalkL: 1.1, stalkM: 1, stalkR: 1.1, ear1: 0.8, ear2: 1, syr: 0.7, tongue: 1.5, topA: 0.7, topF: 0.9, topH: 0.8, backL: 0.5, backR: 0.5, sideL: 0.6, sideR: 0.6 };
/** Legfeljebb ennyire (radián) tér ki. */
const MOST = 0.55;

/**
 * A kész mozdulatok fölötti élet: a laza részek lemaradnak, aztán túllendülnek, amikor a figura nekiindul, megáll vagy földet ér,
 * az összenyomódás pedig rugózik. Csak látvány, a szabályok nem tudnak róla.
 */
export class Elet {
  private readonly bones: { node: Object3D; gain: number; chain: Object3D[]; saved: Quaternion }[] = [];
  private readonly at = new Vector3();
  private readonly speed = new Vector3();
  private readonly sway = { x: 0, z: 0, vx: 0, vz: 0 };
  private squashing = 0;
  private known = false;

  constructor(private readonly root: Group, model: Object3D) {
    model.traverse((node) => {
      const gain = LOOSE[node.name];
      if (!gain) return;
      const chain: Object3D[] = [];
      for (let o = node.parent; o && o !== root; o = o.parent) chain.unshift(o);
      this.bones.push({ node, gain, chain, saved: node.quaternion.clone() });
    });
  }

  /** Rugózó összenyomódás: kicsit mindig túllendül, nyúlásba. */
  spring(squash: number, dt: number): number {
    const h = Math.min(dt, 1 / 30);
    this.squashing += (-260 * squash - 15 * this.squashing) * h;
    return MathUtils.clamp(squash + this.squashing * h, -0.35, 0.6);
  }

  /** A mozdulat léptetése előtt: a csontok visszakapják, amit a mozdulat adott nekik. */
  before(): void { for (const b of this.bones) b.node.quaternion.copy(b.saved); }
  /** A mozdulat után: rátesszük a lengést. */
  after(dt: number): void {
    const { root, at, speed, sway } = this, h = Math.min(dt, 1 / 30);
    v.copy(root.position).sub(at);
    at.copy(root.position);
    // Áthelyezték, vagy most került elő: ez nem mozgás.
    if (!this.known || dt <= 0 || v.length() > 3) { v.set(0, 0, 0); this.known = true; } else v.divideScalar(dt);
    // A gyorsulás a figura saját irányaiban. Aki függőlegesen gyorsul, annak a laza részei előrebuknak.
    a.copy(v).sub(speed).divideScalar(Math.max(h, 1 / 120)).clampLength(0, 160);
    speed.lerp(v, 1 - Math.exp(-14 * dt));
    a.applyAxisAngle(UP, -root.rotation.y);
    sway.vx += (-210 * sway.x - 12 * sway.vx - 1.5 * a.z - 0.35 * a.y) * h;
    sway.vz += (-210 * sway.z - 12 * sway.vz + 1.5 * a.x) * h;
    sway.x = MathUtils.clamp(sway.x + sway.vx * h, -MOST, MOST);
    sway.z = MathUtils.clamp(sway.z + sway.vz * h, -MOST, MOST);
    const still = Math.abs(sway.x) + Math.abs(sway.z) < 0.004;
    for (const b of this.bones) {
      b.saved.copy(b.node.quaternion);
      if (still) continue;
      parent.identity();
      for (const o of b.chain) parent.multiply(o.quaternion);
      turn.setFromAxisAngle(axis.set(1, 0, 0), sway.x * b.gain).multiply(tilt.setFromAxisAngle(axis.set(0, 0, 1), sway.z * b.gain));
      // A figura irányaiban mért fordulat a csont szülőjének irányaiban.
      b.node.quaternion.premultiply(turn.premultiply(tilt.copy(parent).invert()).multiply(parent));
    }
  }
}
const v = new Vector3(), a = new Vector3(), axis = new Vector3(), UP = new Vector3(0, 1, 0), parent = new Quaternion(), turn = new Quaternion(), tilt = new Quaternion();

/** Halvány fényperem a körvonalon: a figura minden háttér elől kiválik. */
export function perem(m: Material): void {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float perem = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + 0.25) * perem * perem * perem * 0.55;`);
  };
  m.customProgramCacheKey = () => 'perem';
}
