/**
 * A döntők közös bemelegítése: mielőtt bármi számítana, előbb az irányítást próbálják ki, aztán minden csapda külön, lassan, egyedül mutatkozik be.
 * A szabály a leckék sorrendjét adja meg, és a `lep()` jelzésére indítja a hozzájuk tartozó egyetlen csapdát. Közben senki sem veszít életet,
 * a pálya nem alakul át, és a meccs saját órája áll. A végén 3-2-1, RAJT.
 */
export interface Lecke {
  /** A szabály ebből tudja, mit indítson. */ id: string;
  /** Rövid név, csupa nagybetűvel: „GURULÓ GOLYÓ". */ cim: string;
  /** Egyetlen teendő, legfeljebb kb. 45 betű: „Ugord át, vagy lökd másra!" */ mit: string;
  /** Meddig tart, mp. */ mp: number;
}
/** Amit a kijelző kap. `n`: hányadik lecke, 0-tól. `k`: ennyi van még belőle, mp. A visszaszámlálás alatt `n` a leckék száma. */
export interface BemutatoAllapot { n: number; db: number; cim: string; mit: string; k: number }
/** A 3-2-1 hossza. */
export const VISSZA = 3;

export class Bemutato {
  private n = -1;
  private k = 0;
  private raj = 0;
  constructor(private readonly leckek: readonly Lecke[]) {}

  /** Még tart: nincs életvesztés, és a meccs órája áll. A 3-2-1 is ide tartozik. */
  get fut(): boolean { return this.n < this.leckek.length || this.k > 0; }
  /** A mostani lecke. A visszaszámlálás alatt és utána `null`. */
  get lecke(): Lecke | null { return this.leckek[Math.max(0, this.n)] ?? null; }
  /** Ennyi ideje tart a mostani lecke, mp. */
  get ota(): number { return this.lecke ? this.lecke.mp - this.k : VISSZA - this.k; }
  /** 3, 2, 1, majd egy pillanatig 0 = RAJT. A szabály `count` mezője ezt adja vissza. */
  get count(): number | null {
    if (this.fut) return this.n >= this.leckek.length ? Math.max(1, Math.ceil(this.k)) : null;
    return this.raj > 0 ? 0 : null;
  }
  /**
   * Lépésenként egyszer. `uj`: most kezdődött ez a lecke. `vege`: most jár le a visszaszámlálás, innen számít minden: a szabály ilyenkor
   * takarítsa el a bemutatott csapdákat, állítsa vissza az életeket és a helyeket.
   */
  lep(dt: number): { uj: Lecke | null; vege: boolean } {
    if (!this.fut) { this.raj = Math.max(0, this.raj - dt); return { uj: null, vege: false }; }
    this.k -= dt;
    if (this.k > 1e-9) return { uj: null, vege: false };
    this.n++;
    const uj = this.leckek[this.n] ?? null;
    if (uj) this.k = uj.mp;
    else if (this.n === this.leckek.length) this.k = VISSZA;
    else { this.k = 0; this.raj = 0.7; }
    return { uj, vege: this.n > this.leckek.length };
  }
  /** Mintha már lezajlott volna. `rajt`: a RAJT! felirat ilyenkor is kiíródik, amikor elindul az éles döntő. */
  atugor(rajt = false): void { this.n = this.leckek.length + 1; this.k = 0; this.raj = rajt ? 0.7 : 0; }

  allapot(): BemutatoAllapot | undefined {
    if (!this.fut) return undefined;
    const l = this.lecke;
    return { n: Math.max(0, this.n), db: this.leckek.length, cim: l?.cim ?? 'KEZDŐDIK!', mit: l?.mit ?? 'Innentől minden találat egy élet.', k: Math.round(this.k * 100) / 100 };
  }
}
