import { Quaternion, Vector3, type Object3D } from 'three';

const UP = new Vector3(0, 1, 0), root = new Quaternion(), parent = new Quaternion(), turn = new Quaternion(), rest = new Vector3(), from = new Vector3(), to = new Vector3(), elbow = new Vector3(), pole = new Vector3(), size = new Vector3();
/** Ennyiszeresére nyúlhat a karja, hogy elérje, amit fog. */
const STRETCH = 2.1;

interface Kept { bone: Object3D; turn: Quaternion; at: Vector3 }
interface Arm { bones: [Object3D, Object3D, Object3D]; upper: number; lower: number }

/** Valódi fogás: a mozdulat fölött a két kéz pontosan oda ér, ahová a játék mondja, a test pedig hátradől. */
export class Fogas {
  private readonly arms: Arm[] = [];
  private readonly kept: Kept[] = [];
  private readonly body?: Object3D;
  private held = false;

  constructor(private readonly root: Object3D, model: Object3D) {
    const find = (name: string) => model.getObjectByName(name);
    this.body = find('body');
    for (const side of 'LR') {
      const bones = [find('arm' + side), find('fore' + side), find('hand' + side)];
      if (bones.every((b) => b)) this.arms.push({ bones: bones as Arm['bones'], upper: bones[1]!.position.length(), lower: bones[2]!.position.length() });
    }
    for (const bone of [this.body, ...this.arms.flatMap((a) => a.bones)]) if (bone) this.kept.push({ bone, turn: new Quaternion(), at: new Vector3() });
  }

  /** A mozdulat léptetése előtt: a csontok visszakapják, amit a mozdulat adott nekik. */
  before(): void {
    if (!this.held) return;
    this.held = false;
    for (const k of this.kept) { k.bone.quaternion.copy(k.turn); k.bone.position.copy(k.at); }
  }

  /** `points`: a bal és a jobb kéz helye a világban. `lean`: ennyi radiánnal dől hátra `away` felé. */
  hold(points: readonly [Vector3, Vector3], lean: number, away: number): void {
    for (const k of this.kept) { k.turn.copy(k.bone.quaternion); k.at.copy(k.bone.position); }
    this.held = true;
    this.root.updateWorldMatrix(true, true);
    this.root.getWorldQuaternion(root);
    if (this.body) this.world(this.body, turn.setFromAxisAngle(rest.set(0, 0, 1), -Math.sign(away) * lean).multiply(this.body.getWorldQuaternion(new Quaternion())));
    this.arms.forEach((arm, n) => this.reach(arm, points[n]));
  }

  private reach({ bones: [shoulder, fore, hand], upper, lower }: Arm, point: Vector3): void {
    shoulder.getWorldPosition(from);
    const scale = shoulder.getWorldScale(size).x, far = Math.max(0.05, from.distanceTo(point)), k = Math.min(STRETCH, Math.max(1, far / (0.97 * (upper + lower) * scale)));
    fore.position.setLength(upper * k); hand.position.setLength(lower * k);
    const a = upper * k * scale, b = lower * k * scale, d = Math.min(far, 0.999 * (a + b)), along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
    to.copy(point).sub(from).normalize();
    // A könyök lefelé hajlik.
    pole.copy(UP).negate().addScaledVector(to, to.y).normalize();
    elbow.copy(from).addScaledVector(to, along).addScaledVector(pole, out);
    this.point(shoulder, fore, elbow);
    this.point(fore, hand, point);
    this.world(hand, turn.copy(root));
  }
  /** Úgy fordítja a csontot, hogy a gyereke a cél felé álljon. */
  private point(bone: Object3D, child: Object3D, target: Vector3): void {
    const at = bone.getWorldPosition(new Vector3());
    rest.copy(child.position).normalize().applyQuaternion(root);
    this.world(bone, turn.setFromUnitVectors(rest, at.subVectors(target, at).normalize()).multiply(root));
  }
  private world(bone: Object3D, q: Quaternion): void {
    bone.parent!.getWorldQuaternion(parent);
    bone.quaternion.copy(parent.invert().multiply(q));
    bone.updateWorldMatrix(false, true);
  }
}
