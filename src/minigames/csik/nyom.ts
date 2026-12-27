import { DRY, MAX_LENGTH } from './state.ts';

/** Ilyen sűrűn jegyezzük meg, merre járt. */
export const GAP = 0.25;
const SIZE = 96;

/** Egy játékos csíkja: merre járt mostanában. Körbeforgó, előre lefoglalt tömb. */
export class Trail {
  private xs = new Float32Array(SIZE); private zs = new Float32Array(SIZE);
  private at = 0;
  /** Ennyi pont van benne. */
  count = 0;
  /** Milyen hosszú most, és mennyi lehetne. Csak csúszás közben nyúlik, a felszáradt vége nem jön vissza. */
  length = 0;
  want = 0;
  private x = 0; private z = 0;
  /** Az utolsó megjegyzett pont óta megtett út. */
  private since = 0;

  clear(x: number, z: number, want: number): void { this.count = 0; this.length = 0; this.since = 0; this.want = want; this.x = x; this.z = z; this.put(x, z); }

  move(x: number, z: number): void {
    const d = Math.hypot(x - this.x, z - this.z);
    this.x = x; this.z = z;
    this.want = Math.min(this.want, MAX_LENGTH);
    this.length = Math.min(this.length + d, this.want);
    this.since += d;
    if (this.since >= GAP) { this.since -= GAP; this.put(x, z); }
  }
  private put(x: number, z: number): void { this.at = (this.at + 1) % SIZE; this.xs[this.at] = x; this.zs[this.at] = z; this.count = Math.min(SIZE, this.count + 1); }

  /** Hány pontja nedves még, ha közben `ahead` utat csúszik tovább. A legfrissebb a 0. */
  wet(ahead = 0): number { return Math.min(this.count, Math.floor((this.length - DRY - this.since - ahead) / GAP) + 1); }
  px(k: number): number { return this.xs[(this.at - k + SIZE) % SIZE]; }
  pz(k: number): number { return this.zs[(this.at - k + SIZE) % SIZE]; }

  /** Van-e nedves csík ezen a ponton `r` távolságon belül? */
  touches(x: number, z: number, r: number, ahead = 0): boolean {
    for (let k = 0, n = this.wet(ahead); k < n; k++) {
      const dx = this.px(k) - x, dz = this.pz(k) - z, d = dx * dx + dz * dz;
      if (d < r * r) return true;
      // Messziről nem kell pontonként közelíteni: ennyi ponton át biztosan nem érhet ide.
      if (d > 16) k += Math.floor((Math.sqrt(d) - r) / GAP) - 1;
    }
    return false;
  }
}
