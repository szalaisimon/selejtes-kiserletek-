import type { Controls } from '../../shared/modes.ts';
import type { Action } from '../../shared/protocol.ts';
import { award, clamp01, lineup, szint } from '../kozos.ts';
import type { Arena, Rules } from '../rules.ts';
import { CSOPORTOK, ertek, HOSSZ, KOROK, OSSZEALL, PASZTA, TARGYAK, ZAJ, type RontgenState, type TargyId } from './state.ts';

export const IDO = { keszul: 1.2, valasz: 3.6 };
/** A négy válasz gombja, ebben a sorrendben. */
export const VALASZ: readonly Action[] = ['v1', 'v2', 'v3', 'v4'];
const r = (n: number) => Math.round(n * 100) / 100;

/** Öt kör: mit nyelt le a szörny? A kép lassan tisztul ki, a korai jó tipp többet ér, de körönként csak egy tipp van. */
export class Rontgen implements Rules<RontgenState> {
  private phase: RontgenState['phase'] = 'keszul';
  private kor = 0;
  private t = 0;
  private targyak: TargyId[] = [];
  private fok: number[] = [];
  private valaszok: TargyId[] = [];
  private readonly csoportok: number[];
  private readonly tippek: number[][];
  private readonly mikor: number[];
  private readonly kapott: number[];
  /** Mikor és mit nyom a bot ebben a körben. */
  private readonly terv: { at: number; mit: number[] }[];
  private hely: number[];

  constructor(private readonly arena: Arena) {
    this.csoportok = arena.rng.shuffle(CSOPORTOK.map((_, i) => i));
    this.tippek = arena.actors.map(() => []);
    this.mikor = arena.actors.map(() => 0);
    this.kapott = arena.actors.map(() => 0);
    this.terv = arena.actors.map(() => ({ at: 99, mit: [] }));
    this.hely = lineup(arena, 3);
    this.ujKor();
  }

  get done(): boolean { return this.kor >= KOROK; }
  private get utolso(): boolean { return this.kor === KOROK - 1; }
  /** Ennyi dolgot kell eltalálni. */
  private get kell(): number { return this.ketto ? 2 : 1; }
  /** Két tárgy van a hasában: az utolsó körben mindig, a falánk szörnynél végig. */
  private get ketto(): boolean { return this.utolso || !!this.arena.mutans; }
  get tension(): number { return this.phase === 'kerdes' ? 0.25 + 0.6 * this.t / HOSSZ : 0.15; }
  spawn(slot: number): { x: number; z: number; angle: number } { return { x: this.hely?.[slot] ?? 0, z: 0, angle: 0 }; }

  controls(slot: number): Controls {
    return { stick: false, buttons: this.valaszok.map((id, n) => ({ action: VALASZ[n], label: TARGYAK[id].nev, on: this.tippek[slot].includes(n) })) };
  }
  press(slot: number, action: Action, late: number): void {
    const n = VALASZ.indexOf(action), tipp = this.tippek[slot];
    if (n < 0 || this.phase !== 'kerdes' || tipp.length >= this.kell || tipp.includes(n)) return;
    this.tippek[slot] = [...tipp, n];
    this.mikor[slot] = Math.max(0, this.t - late);
    this.arena.emit({ type: 'cue', slot, cue: 'csipp' });
  }
  bot(slot: number): void {
    const { at, mit } = this.terv[slot], db = this.tippek[slot].length;
    if (this.phase === 'kerdes' && db < this.kell && this.t >= at + 0.45 * db) this.press(slot, VALASZ[mit[db]], 0);
  }

  step(dt: number): void {
    if (this.done) return;
    this.t += dt;
    const { arena } = this;
    this.hely = lineup(arena, 3);
    arena.actors.forEach((a, i) => { a.x = this.hely[i]; a.z = a.vx = a.vz = 0; a.y = 0; a.angle = 0; a.grounded = true; });
    if (this.phase === 'keszul') { if (this.t >= IDO.keszul) this.lep('kerdes'); return; }
    if (this.phase === 'kerdes') {
      const mind = arena.actors.every((_, i) => !arena.playing(i) || this.tippek[i].length >= this.kell);
      if (this.t < HOSSZ && !mind) return;
      this.lep('valasz');
      arena.actors.forEach((_, i) => {
        const jo = this.tippek[i].filter((n) => this.targyak.includes(this.valaszok[n])).length;
        this.kapott[i] = arena.playing(i) && jo === this.kell ? ertek(this.mikor[i]) * this.kell : 0;
      });
      award(arena, this.kapott);
      return;
    }
    if (this.t >= IDO.valasz) { this.kor++; if (!this.done) this.ujKor(); }
  }
  private lep(phase: RontgenState['phase']): void { this.phase = phase; this.t = 0; this.arena.emit({ type: 'cue', slot: -1, cue: phase === 'valasz' ? 'ding' : 'ajto' }); }

  private ujKor(): void {
    const { rng } = this.arena, a = rng.shuffle([...CSOPORTOK[this.csoportok[this.kor]]]);
    this.phase = 'keszul'; this.t = 0;
    if (this.ketto) {
      // Két tárgy két csoportból, és mindkettőnek van egy hasonmása a válaszok között.
      const b = rng.shuffle([...CSOPORTOK[this.csoportok[(this.kor + 1) % CSOPORTOK.length]]]);
      this.targyak = [a[0], b[0]];
      this.valaszok = rng.shuffle([a[0], a[1], b[0], b[1]]);
    } else { this.targyak = [a[0]]; this.valaszok = rng.shuffle(a); }
    this.fok = this.targyak.map(() => Math.round(rng.range(-65, 65)));
    this.mikor.fill(0); this.kapott.fill(0);
    this.arena.actors.forEach((_, i) => {
      this.tippek[i] = [];
      // Ahogy tisztul a kép, úgy nő az esélye, hogy felismeri. A jobb gép előbb és pontosabban lát.
      const kep = szint(this.arena, i, 0.85, 1, 1.12), at = rng.range(...szint<[number, number]>(this.arena, i, [2.5, 9.6], [2.5, 8.8], [3.4, 7.2]));
      const biztos = kep * (at < ZAJ ? 0.3 : at < PASZTA ? 0.35 + 0.25 * (at - ZAJ) / (PASZTA - ZAJ) : at < OSSZEALL ? 0.65 + 0.25 * (at - PASZTA) / (OSSZEALL - PASZTA) : 0.95);
      const mit: number[] = [];
      for (const id of this.targyak) {
        const jo = this.valaszok.indexOf(id), mas = this.valaszok.map((_, n) => n).filter((n) => n !== jo && !mit.includes(n));
        mit.push(rng.chance(clamp01(biztos)) && !mit.includes(jo) ? jo : rng.pick(mas));
      }
      this.terv[i] = { at, mit };
    });
  }

  state(): RontgenState {
    const mutat = this.phase === 'valasz';
    return {
      kind: 'rontgen', phase: this.phase, kor: this.kor, t: r(this.t), targyak: this.targyak, fok: this.fok, valaszok: this.valaszok,
      // A kérdés alatt csak az látszik, hányat jelölt meg.
      tippek: this.tippek.map((x) => (mutat ? x : x.map(() => -1))), kapott: this.kapott,
    };
  }
}
