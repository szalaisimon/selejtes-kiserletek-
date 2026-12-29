import { lineup, szint } from '../kozos.ts';
import { Rounds, type Clock } from '../menet.ts';
import type { Arena } from '../rules.ts';
import { athalad, blocks, CSAPAS, CSEL, EGYEDI, ertek, GUMI, JEG, korOf, LEBEG, ORIAS, param, VALTOZATOK, type Kor } from './state.ts';
export interface KarateState extends Clock {
  kind: 'karate';
  /** Mi áll a bakon: 0 jég, a többi egyedi kör (`KOROK`). A visszaszámlálás alatt már a következőé. */
  kor: Kor;
  misses: number[];
  hits: number[];
  frozenNow: boolean[];
}
export class Karate extends Rounds<KarateState> {
  protected readonly rounds = 10;
  protected readonly seconds = 3;
  protected readonly showFor = 2.2;
  protected double = false;
  private misses: number[];
  private hits: number[];
  private frozenNow: boolean[] = [];
  private targets: number[] = [];
  /** Menetenként a kör fajtája és a csel változata. */
  private readonly terv: number[];
  private vege = false;
  constructor(arena: Arena) {
    super(arena);
    const { rng } = arena;
    // Négy egyedi kör a tízből, a hat fajtából mindig más négy, az utolsó pedig mindig óriástömb: ott még lehet fordítani.
    const [a, b, c, d] = rng.shuffle([...EGYEDI]);
    // Az utolsó előtti ne legyen óriástömb, mert úgy elveszne a finálé súlya.
    this.terv = Array.from({ length: 10 }, () => param(JEG));
    [[rng.int(1, 2), a], [4, b], [6, d === ORIAS ? d : c], [8, d === ORIAS ? c : d]].forEach(([r, k]) => (this.terv[r] = param(k as Kor, k === CSEL ? rng.int(0, VALTOZATOK - 1) : 0)));
    // Cirkusz: sima jég helyett is mutatvány jön, két egyforma sosem egymás után.
    if (arena.mutans) for (let r = 0; r < 9; r++) {
      const kor = rng.pick(EGYEDI.filter((k) => (r ? k !== korOf(this.terv[r - 1]) : k !== GUMI && k !== LEBEG) && (r < 8 || k !== ORIAS)));
      this.terv[r] = param(kor, kor === CSEL ? rng.int(0, VALTOZATOK - 1) : 0);
    }
    this.terv[9] = param(ORIAS);
    this.misses = arena.actors.map(() => 0);
    this.hits = this.misses.slice();
    this.prepare();
  }
  /** A hosszabb bemutató eleje néma. Az óriástömbnél a kijelző ilyenkor DUPLA! feliratot ad, és az ott igaz is. */
  get count() {
    return this.phase !== 'count' || (this.t < -3 && korOf(this.parameter()) !== ORIAS) ? null : Math.ceil(-this.t);
  }
  spawn(i: number) {
    // Kevesebb játékosnál szellősebb sor, a nézet ehhez nagyobb kezeket és tömböket rajzol.
    const n = this.arena.actors.filter((_, j) => this.arena.playing(j)).length;
    return { x: lineup(this.arena, Math.min(4.6, 15 / Math.max(1, n - 1)))[i], z: -5.4, angle: 0 };
  }
  protected parameter() {
    return this.terv[this.round];
  }
  protected active(i: number) {
    return super.active(i) && this.misses[i] < 3;
  }
  protected finishEarly() {
    return !this.misses.some((_, i) => this.active(i));
  }
  protected prepare() {
    const p = this.parameter(), { rng } = this.arena, jo = athalad(this.round, p).filter((ms) => ms > 600);
    // A csel a gépet is becsapja: nagyobbat hibázik.
    const nehez = korOf(p) === CSEL ? 1.3 : 1;
    this.targets = this.arena.actors.map((_, i) =>
      Math.max(0, Math.min(3000, Math.round(jo[Math.min(jo.length - 1, rng.int(0, 1))] + rng.range(-1, 1) * szint(this.arena, i, 215, 143, 96) * nehez)))
    );
    this.hits.fill(0);
    this.frozenNow = this.hits.map(() => false);
  }
  protected valid(v: number[]) {
    return v.length === 1 && Number.isInteger(v[0]) && v[0] >= 0 && v[0] <= 3000 && v[0] <= this.t * 1000 + 120;
  }
  protected think(i: number) {
    if (this.t * 1000 >= this.targets[i]) this.submit(i, this.of, [this.targets[i]]);
  }
  protected settle() {
    const p = this.parameter();
    this.hits = this.answers.map((v, i) => {
      if (!this.active(i)) return 0;
      const n = v ? blocks(this.round, v[0], p) : 0;
      // A gumi csak visszapattint, attól még senki keze nem fagy le.
      if (!n && korOf(p) !== GUMI && ++this.misses[i] === 3) this.frozenNow[i] = true;
      return n;
    });
  }
  step(dt: number) {
    if (this.done) return;
    const before = this.phase === 'reveal' ? this.t : -1, volt = this.phase;
    super.step(dt);
    if (this.phase === 'count' && volt === 'reveal') {
      this.cue('gong');
      // Az egyedi kört hosszabban mutatjuk be.
      if (this.parameter() !== JEG) this.t = -3.8;
    }
    if (this.phase !== 'reveal' || this.done) return;
    const most = (mikor: number) => before < mikor && this.t >= mikor;
    if (most(CSAPAS.suhan)) this.cue('suhan');
    if (most(CSAPAS.ut)) {
      const gumi = korOf(this.parameter()) === GUMI;
      this.cue(this.hits.some(Boolean) ? 'pukk' : gumi ? 'hopp' : 'puff');
      // A pont a becsapódáskor jár, hogy a kijelző ne árulja el előre.
      this.pay(this.hits.map((n) => ertek(this.parameter())[n]));
    }
    if (most(CSAPAS.fagy)) this.frozenNow.forEach((frozen, slot) => {
      if (frozen) this.arena.emit({ type: 'out', slot, cue: 'ki' });
    });
    if (!this.vege && this.t >= this.showFor - 0.75 && (this.last || this.finishEarly())) {
      this.vege = true;
      this.cue('gong');
    }
  }
  state(): KarateState {
    return { ...this.clock(), kind: 'karate', kor: korOf(this.parameter()), hits: this.hits, frozenNow: this.frozenNow, misses: this.misses };
  }
}
