import { Group, type Vector3 } from 'three';
import { box, oval, put, rim, splash, pulse } from '../minigames/asztal.ts';
import { sign } from './kapu.ts';
import type { BoardState } from '../shared/palya.ts';

/** A fog a gyökere körül billeg. A kihúzott fog helyén a fogmeder marad. */
export class Tooth {
  readonly root = new Group();
  private crown = put(this.root, new Group());
  private crumbs = splash(this.root,'#fcd598',14);
  private plate = sign(true);
  private cracks = [put(this.crown, new Group()), put(this.crown, new Group())];
  constructor() {
    const enamel = '#ffedbe';
    rim(this.root, '#a34549', 0, 0.26, 0, 1.05, 0.29).rotation.x = -Math.PI / 2;
    oval(this.root, '#2f1821', 0, 0.19, 0, 1.02, 0.16, 1.02);
    for (const side of [-1, 1]) {
      oval(this.crown, '#e1ba7d', side * 0.64, 0.7, 0, 0.52, 1.35, 0.72).rotation.z = side * 0.16;
      for (const z of [-1, 1]) oval(this.crown, enamel, side * 0.62, 2.38, z * 0.43, 0.89, 1.03, 0.82);
    }
    box(this.crown, enamel, 0, 2, 0, 3.01, 2.28, 2.47, 0.73);
    for (let n = 0; n < 2; n++)
      for (let j = 0; j < 5; j++) {
        const k = n ? 1 : -1;
        box(
          this.cracks[n],
          '#522f27',
          k * (0.12 + j * 0.157 + (j % 2) * 0.24),
          2.98 - j * 0.31,
          1.235,
          0.116,
          0.53,
          0.098,
          0.03,
        ).rotation.z = k * (j % 2 ? 0.83 : -0.29);
      }
    this.plate.sprite.scale.set(3.2, 1.8, 1);
    this.plate.sprite.position.set(0, 5.25, 0.25);
    this.crown.add(this.plate.sprite);
  }
  update(b: BoardState, t: number, time: number, p: Vector3) {
    this.root.visible = true;
    this.root.position.copy(p);
    this.root.position.x += 2.23;
    this.root.position.z -= 1.1;
    const hit = b.phase === 'fog',
      fly = hit && !b.tooth,
      u = Math.min(1, Math.max(0,(t-.15)/1.26));
    const impact=hit?pulse(t,0,.24):0;
    this.crown.scale.set(1+.12*impact,1-.21*impact,1+.12*impact);
    this.crumbs(hit?t-.12:-1,0,1.82,.48,fly?2.16:1.26);
    this.crown.visible = !!b.tooth || (fly && u < 1);
    this.plate.sprite.visible = !!b.tooth;
    this.plate.draw(b.tooth, '#ffde72');
    this.cracks.forEach((g,n)=>{
      g.visible=b.tooth<5-n;
      g.children.forEach((segment,j)=>{
        segment.visible=!hit||b.tooth!==4-n||t>.08+.048*j;
      });
    });
    this.crown.position.set(fly ? 9 * u : 0, fly ? 23 * u - 14 * u * u : 0, fly ? -5 * u : 0);
    this.crown.rotation.z = fly
      ? -u * 9
      : 0.06 * Math.sin(time * 3) + (hit ? 0.73 * Math.sin(16 * t) * Math.exp(-2.2 * t) : 0) + 0.07 * (5 - b.tooth);
    this.crown.rotation.x = fly ? u * 8 : 0;
  }
}
