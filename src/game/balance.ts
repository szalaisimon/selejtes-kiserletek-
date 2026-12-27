/** Billegő teher (Instabil szállítás): fordított inga két tengelyen, a hordozó gyorsulása billenti ki. */
export class Balance {
  leanX = 0; leanZ = 0;
  private spinX = 0; private spinZ = 0;
  fallen = false;

  constructor(
    /** 1 = alap, nagyobb = billegősebb. */
    public wobble = 1,
    /** Ekkora dőlésnél (radián) leesik. */
    public limit = 0.9,
  ) {}

  /** 0 = áll, 1 = épp leesik. */
  get danger(): number { return Math.min(1, Math.hypot(this.leanX, this.leanZ) / this.limit); }

  reset(): void { this.leanX = this.leanZ = this.spinX = this.spinZ = 0; this.fallen = false; }

  /** `ax`, `az`: a hordozó gyorsulása. Visszatér: most esett-e le. */
  step(dt: number, ax: number, az: number): boolean {
    if (this.fallen) return false;
    const kick = KICK * this.wobble, topple = 5 * this.wobble, hold = 9, damp = 2.2;
    // A hordozó enyhén visszaegyensúlyoz, ezért óvatos mozgással megmenthető.
    const step = (lean: number, spin: number, a: number): [number, number] => {
      const v = (spin + (-a * kick + Math.sin(lean) * topple - lean * hold) * dt) * Math.exp(-damp * dt);
      return [lean + v * dt, v];
    };
    [this.leanX, this.spinX] = step(this.leanX, this.spinX, clamp(ax));
    [this.leanZ, this.spinZ] = step(this.leanZ, this.spinZ, clamp(az));
    if (Math.hypot(this.leanX, this.leanZ) < this.limit) return false;
    return (this.fallen = true);
  }

  /** Ütközés: a hordozó egyszerre ennyi sebességet kapott, a teher pedig lemarad fölüle. */
  knock(vx: number, vz: number): void {
    if (this.fallen) return;
    this.spinX -= clamp(vx) * KICK * this.wobble;
    this.spinZ -= clamp(vz) * KICK * this.wobble;
  }
}
/** Ennyit billent egységnyi sebességváltozás. */
const KICK = 0.32;
/** Hirtelen irányváltás kb. 125: ezt még át kell engedni. */
const clamp = (v: number) => (Number.isFinite(v) ? Math.max(-130, Math.min(130, v)) : 0);
