import {
  backward, basePlan, forward, type Plan, CSATA_IDO, DRAW_TIME, FIELDS, FORKS, BRAIN_LIVES, GATE_LIVES, GATES, GOAL, noStats, startLives, PAGES, PALMS, PARTS, EVENT_TIME, ROOM_CHANCE, walkTime,
  type BoardPhase, type BoardState, type BoardStats, type Gain, type Part, type PhoneBoard, type Room, type RoomEvent, type RoomEventKind, type Route,
} from '../shared/palya.ts';
import {FINAL_IDS,type FinalId} from '../shared/dontok.ts';
import { phoneText } from '../shared/palyaszoveg.ts';
import { CSATA } from '../shared/modes.ts';
import { MAX_PLAYERS } from '../shared/protocol.ts';
import type { Rng } from './rng.ts';

/** A játékos döntéseire nincs időkorlát. A bot csak rövid gondolkodás után lép. `tavol`: ennyi mp után dönt a gép az helyett, akinek megszakadt a kapcsolata. */
export const BOARD = { szabaly: 16, helyezes: 5.2, rolled: 2.8, szedes: 3, agy: 7, lock: 0.5, tavol: 8 };
/** Ráadás lépés a 2. és a 3. helyért. Az első testrészt kap. */
export const PLACE_STEPS = [0, 2, 1];
/** Ennyi kör után a Páciens magától felébred, hogy az este akkor is véget érjen, ha mindenki balszerencsés. */
export const MAX_ROUNDS = 13;
/** Ennyi a rövid játszmában. */
export const SHORT_ROUNDS = 8;

const each = <T>(make: (slot: number) => T): T[] => Array.from({ length: MAX_PLAYERS }, (_, i) => make(i));
const nobody = () => false;

/** A teljes kör szerveroldali állapotgépe. Egyszerre egy bábu léphet. */
export class Board {
  phase: BoardPhase = 'szabaly';
  /** A szakaszból hátralévő mp, és az eleje óta eltelt. */
  left = 0; private t = 0;
  /** Vége: jöhet a `chosen` játék, vagy ha `over`, a döntő. */
  done = false;
  parts: Part[][] = each(() => []);
  at: number[] = each(() => 0);
  route: Route[] = each(() => [null, null]);
  wakers: number[] = [];
  previousFinal?:FinalId;
  /** Ez után a kör után jön a nagy csata. `null`: ebben a játszmában nincs. */
  csata: number | null = null;
  over = false;
  chosen: string | null = null;
  readonly stats: BoardStats[] = each(noStats);
  round = 0;
  private tooth = 5;
  private page = 0;
  private playing: boolean[] = each(() => false);
  private place: (number | null)[] = each(() => null);
  private bonus: number[] = each(() => 0);
  private dice: (number[] | null)[] = each(() => null);
  private ready: boolean[] = each(() => false);
  private fork: (number | null)[] = each(() => null);
  private paths: number[][] = each(() => []);
  private gains: Gain[] = [];
  private event: RoomEvent | null = null;
  /** Amelyik szobában ebben a körben már történt valami. */
  private quiet: Room[] = [];
  private palmed: number[] = [];
  private gates: (number | null)[];
  private opened: number[] = [];
  private order: number[] = [];
  private turn: number | null = null;
  private chooser: number | null = null;
  private offer: string[] = [];
  private eligible: string[] = [];
  private serial = 0;
  private delay = 0;
  /** Helyenként ennyi mp-e nincs itt a játékos. */
  private gone: number[] = each(() => 0);

  /** `start`: innen indul mindenki. Ami kapu mögötte van, az már senkié. */
  constructor(private readonly rng: Rng, private readonly rounds = MAX_ROUNDS, start = 0, readonly plan: Plan = basePlan(start,rounds)) {
    this.at.fill(start);
    this.gates = GATES.map((id) => (id < start ? -1 : null));
  }

  /** A meccs eleje: képes szabálymagyarázat, amíg mindenki el nem olvasta. */
  explain(playing: readonly boolean[]): void {
    this.playing = [...playing];
    this.page = 0;
    this.enter('szabaly', BOARD.szabaly);
  }

  /** Az első játék előtt is ugyanaz a képes sorsoló indul. */
  first(playing: readonly boolean[], offer: readonly string[]): void {
    this.playing = [...playing]; this.offer = [...offer]; this.done = false;
    this.draw();
  }

  /** A többi játékos mediánjától legalább hat mezővel elmaradó utolsó ember választhat. */
  private trailing(human: (slot: number) => boolean): number | null {
    const people = this.slots().filter(human);
    if (!people.length) return null;
    const distance = (i: number) => this.plan.left[this.at[i]];
    const last = this.rng.shuffle(people).sort((a,b) => distance(b) - distance(a))[0];
    const rest = this.slots().filter(i => i !== last).map(distance).sort((a,b) => a-b);
    if (!rest.length) return null;
    const mid = (rest.length - 1) / 2;
    const median = (rest[Math.floor(mid)] + rest[Math.ceil(mid)]) / 2;
    return distance(last) - median >= 6 ? last : null;
  }

  /** A sorsolás egyszer történik. Kézi döntés után csak a választott kép forog. */
  private draw(picked?: string): void {
    if (picked) this.offer = [picked];
    else this.chooser = null;
    this.chosen = picked ?? (this.offer.length ? this.rng.pick(this.offer) : null);
    this.enter('sorsolas', DRAW_TIME);
  }

  /** Új kör. `place`: helyezés a most véget ért játékban, `human`: ki irányít embert, `offer`: a sorsolható játékok. */
  open(place: readonly (number | null)[], playing: readonly boolean[], human: (slot: number) => boolean, offer: readonly string[], eligible: readonly string[] = offer): void {
    this.round++; this.quiet = [];
    this.done = false;
    this.place = [...place]; this.playing = [...playing]; this.offer = [...offer];
    this.eligible = [...eligible];
    this.chosen = null; this.turn = null; this.palmed = []; this.opened = [];
    this.order = this.rng.shuffle(this.slots()).sort((a, b) => (place[a] ?? 99) - (place[b] ?? 99));
    this.dice = each(() => null); this.fork = each(() => null); this.paths = each(() => []);
    this.bonus = each((i) => (playing[i] && place[i] ? PLACE_STEPS[place[i]! - 1] ?? 0 : 0));
    this.chooser = null;
    this.enter('helyezes', BOARD.helyezes);
    const last = Math.max(...this.slots().map((i) => place[i] ?? 0));
    for (const i of this.slots()) {
      if (place[i] === 1) { this.stats[i].wins++; this.give(i); }
      else if (place[i] === last) this.stats[i].lasts++;
      else if (place[i] === 2) this.stats[i].seconds++;
    }
  }

  /** `away`: embert vár a hely, de épp megszakadt a kapcsolata. */
  step(dt: number, human: (slot: number) => boolean, away: (slot: number) => boolean = nobody): void {
    if (this.done) return;
    this.left = Math.max(0, this.left - dt);
    this.t += dt;
    for (const i of this.slots()) this.gone[i] = away(i) ? this.gone[i] + dt : 0;
    const slot = this.turn;
    if (this.phase === 'szabaly') {
      const people = this.slots().filter((i) => human(i) && !away(i));
      if (people.length && people.every(i => this.ready[i])) this.left = Math.min(this.left, BOARD.lock);
    } else if (this.waiting) {
      const player = this.asker;
      // Aki itt van, azt bármeddig kivárjuk. A leszakadt játékos helyett egy idő után a gép dönt.
      if (player !== null && ((human(player) && this.gone[player] < BOARD.tavol) || this.t < this.delay)) return;
      if (this.phase === 'dobas') this.roll(slot!);
      else if (this.phase === 'ut') this.chooseRoute(slot!, this.rng.chance(this.parts[slot!].length < 3 ? 0.4 : 0.1));
      else this.draw();
    }
    if (this.left > 0) return;
    switch (this.phase) {
      case 'szabaly':
        if (++this.page < PAGES) this.enter('szabaly', BOARD.szabaly);
        else { this.page = PAGES - 1; this.done = true; }
        break;
      case 'tusszentes':
      case 'esemeny':
      case 'mutet':
      case 'helyezes':
      case 'szedes': this.advance(human); break;
      case 'dobas':
        if (this.tooth && this.at[slot!]===this.plan.tooth) {
          this.enter('fog',2.45);
          if(this.dice[slot!]![0]>=this.tooth){this.tooth=0;this.give(slot!)}
          else this.tooth=Math.max(3,this.tooth-1);
        } else this.travel(slot!);
        break;
      case 'fog':
        if(this.tooth)this.advance(human);
        else this.travel(slot!);
        break;
      case 'ut': this.travel(slot!); break;
      case 'lepes': this.land(slot!, human); break;
      case 'valasztas': break;
      case 'csata':
      case 'sorsolas': this.done = true; break;
      case 'kijarat':this.enter('agy',BOARD.agy);break;
      case 'agy':
        if(!this.plan.rooms.length)this.done=true;
        else{
          this.offer=this.rng.shuffle(FINAL_IDS.filter(id=>id!==this.previousFinal));
          this.draw();
        }
        break;
    }
  }

  /** Csak a dobás, az út és a minijáték vár kézi válaszra. */
  get waiting(): boolean {
    if (this.phase === 'valasztas') return this.chosen === null && this.offer.length > 1;
    return this.turn !== null && (this.phase === 'dobas' ? !this.dice[this.turn] : this.phase === 'ut' && !this.ready[this.turn]);
  }

  /** Akinek a válaszára a pálya most vár. */
  private get asker(): number | null { return this.phase === 'valasztas' ? this.chooser : this.turn; }

  /** Csak az aktuális játékos élő kérdésének érvényes válaszát fogadjuk el. */
  decide(slot: number, of: string, n: number, _late = 0): boolean {
    if (typeof of !== 'string' || of !== this.asked(slot) || !Number.isInteger(n) || n < 0) return false;
    if (this.phase === 'valasztas' && n < this.offer.length) {
      this.draw(this.offer[n]);
    } else if (this.phase === 'ut' && n < 2) this.chooseRoute(slot, n === 0);
    else if (this.phase === 'dobas' && n === 0) this.roll(slot);
    else if (this.phase === 'szabaly' && n === 0) this.ready[slot] = true;
    else return false;
    return true;
  }
  asked(slot: number): string | null {
    if (this.done || !this.playing[slot] || this.ready[slot]) return null;
    if (this.phase === 'valasztas' && slot === this.chooser && !this.chosen) return `${this.round}.jatek`;
    if (this.phase === 'szabaly' || (slot === this.turn && (this.phase === 'dobas' || this.phase === 'ut'))) return `${this.round}.${this.serial}`;
    return null;
  }
  /** A házigazda döntést senkitől sem vehet el, de akinek megszakadt a kapcsolata, azt nem kell tovább várni. */
  hurry(away: (slot: number) => boolean = nobody): void {
    if (this.phase !== 'szabaly' && this.waiting) {
      if (this.asker !== null && away(this.asker)) this.gone[this.asker] = BOARD.tavol;
      return;
    }
    this.left = 0;
  }

  /** Új játékos ült a helyre: a leghátul állóval egy mezőről, a legkevesebb testrésszel indul. */
  seat(slot: number, others: readonly number[]): void {
    // A dobási sorrend a kör elején rögzül. A botot átvevő játékos örökli az állást.
    if (this.playing[slot] && !this.done && this.phase !== 'szabaly') return;
    const last = [...others].sort((a, b) => this.plan.left[this.at[b]] - this.plan.left[this.at[a]])[0], want = others.length ? Math.min(...others.map((i) => this.parts[i].length)) : 0;
    this.at[slot] = last === undefined ? this.plan.start : this.at[last];
    this.route[slot] = last === undefined ? [null, null] : [...this.route[last]];
    this.parts[slot] = this.rng.shuffle([...PARTS]).slice(0, want);
    this.paths[slot] = [];
    this.stats[slot] = noStats();
    this.gates = this.gates.map((g) => (g === slot ? -1 : g));
    if (this.phase === 'szabaly') this.playing[slot] = true;
  }
  /** Ennyi életet gyűjtött a döntőre: egy alapból, egy minden testrészért és minden elsőként elért kapuért, és még kettő annak, aki elsőként ért az agyhoz (egy, aki utána). */
  lives(slot: number): number { const woke = this.wakers.indexOf(slot);
    return 1 + this.parts[slot].length + GATE_LIVES * this.gates.filter((g) => g === slot).length + (woke < 0 ? 0 : BRAIN_LIVES[woke ? 1 : 0]);
  }

  /** Ennyi élettel indul a döntő. `playing`: ki játszik a döntőben, alapból a tábla játékosai. */
  finalLives(playing: readonly boolean[] = this.playing): number[] { return startLives(each((i) => this.lives(i)), playing); }

  state(): BoardState {
    return {
      finalDraw:this.over&&this.phase==='sorsolas', plan: this.plan, tooth:this.tooth, phase: this.phase, round: this.round, rounds: this.rounds, order: this.order, turn: this.turn, page: this.page, playing: this.playing, at: this.at, paths: this.paths, parts: this.parts, route: this.route, place: this.place, bonus: this.bonus,
      dice: this.dice, ready: this.ready, fork: this.fork, gains: this.gains, event: this.event, palmed: this.palmed, gates: this.gates, opened: this.opened,
      chooser: this.chooser, offer: this.offer, chosen: this.chosen, wakers: this.wakers, lives: each((i) => this.lives(i)), start: this.finalLives(), stats: this.stats,
    };
  }
  phone(slot: number, name: (slot: number) => string): PhoneBoard {
    const id = this.asked(slot), { title, text, buttons, fast } = phoneText(this.state(), slot, id !== null, name);
    return { parts: this.parts[slot], left: this.plan.left[this.at[slot]], lives: this.finalLives()[slot], title, text, ask: id !== null && buttons.length ? { id, buttons, fast } : null };
  }
  /** Mennyire feszült a helyzet, 0-1. Az agyhoz közeledve egyre jobban. */
  get tension(): number {
    if (this.phase === 'agy') return 1;
    const near = this.slots().length ? Math.max(0, 1 - Math.min(...this.slots().map((i) => this.plan.left[this.at[i]])) / 24) : 0;
    return Math.min(1, 0.15 + 0.45 * near);
  }

  /** Minden új szakasznál és kérdésnél más. */
  get moment(): number { return this.serial; }

  private slots(): number[] { return this.playing.flatMap((p, i) => (p ? [i] : [])); }
  private enter(phase: BoardPhase, seconds: number): void {
    this.phase = phase; this.left = seconds; this.t = 0; this.serial++;
    this.gains = []; this.event = null; this.ready = each(() => false); this.paths = each(() => []);
    this.delay = this.rng.range(0.9, 1.3);
  }

  /** Mindenki befejezheti a körét akkor is, ha valaki már beért. */
  private advance(human: (slot: number) => boolean): void {
    const next = this.turn === null ? 0 : this.order.indexOf(this.turn) + 1;
    this.turn = this.order[next] ?? null;
    this.palmed = []; this.opened = []; this.fork.fill(null);
    if (this.turn !== null) this.enter('dobas', 0);
    else if (this.lastRoll) {
      this.chooser = null; this.over = true;
      if(this.plan.rooms.length)this.enter('kijarat',1.25);else this.enter('agy',BOARD.agy);
    } else if (this.round === this.csata) {
      // Félidő: nincs sorsolás és választás, mindig ugyanaz a nagy csata jön.
      this.chooser = null; this.offer = [CSATA.id]; this.chosen = CSATA.id;
      this.enter('csata', CSATA_IDO);
    } else {
      this.chooser = this.eligible.length >= 2 ? this.trailing(human) : null;
      if (this.chooser === null) this.draw();
      else {
        this.offer = this.eligible;
        this.enter('valasztas', 0);
      }
    }
  }
  private get lastRoll(): boolean { return this.wakers.length > 0 || this.round >= this.rounds; }
  private roll(slot: number): void {
    this.dice[slot] = [this.rng.int(1, 6)];
    if (this.dice[slot]![0] === 6) this.stats[slot].sixes++;
    this.ready[slot] = true;
    this.left = BOARD.rolled;
  }
  private chooseRoute(slot: number, arm: boolean): void {
    this.route[slot][this.fork[slot]!] = arm;
    this.ready[slot] = true; this.left = 0.85;
  }

  private total(slot: number): number { return this.dice[slot]!.reduce((a, b) => a + b, 0) + this.bonus[slot]; }

  /** A teljes út csak a szükséges útválasztások után indul el. */
  private travel(i: number): void {
    const total = this.total(i), path = [this.at[i]];
    while (path.length <= total && path.at(-1) !== GOAL) {
      const from = path.at(-1)!;
      if (this.parts[i].length === PARTS.length) {
        const fork = FORKS.findIndex(f => f.from === from);
        if (fork >= 0 && this.route[i][fork] === null) this.route[i][fork] = false;
      }
      const next = forward(this.plan,from, this.route[i]);
      if (next === null) break;
      path.push(next);
      if(this.tooth && next===this.plan.tooth)break;
    }
    const end = path.at(-1)!, fork = FORKS.findIndex(f => f.from === end);
    if (fork >= 0 && path.length <= total && this.route[i][fork] === null) {
      this.fork[i] = fork; this.enter('ut', 0); return;
    }
    this.fork[i] = null;
    this.enter('lepes', walkTime([path]));
    this.paths[i] = path; this.at[i] = end;
    if (path.slice(1).some(id => PALMS.includes(id))) this.palmed = [i];
    this.opened = GATES.flatMap((id, g) => (this.gates[g] === null && path.indexOf(id) > 0 ? [g] : []));
  }

  /** A kék mezőre érkezés és a tenyér érintése automatikus jutalom. */
  private land(i: number, human: (slot: number) => boolean): void {
    const field = FIELDS[this.at[i]], palm = this.palmed.includes(i);
    this.gates = this.gates.map((g, n) => (this.opened.includes(n) ? i : g));
    if (this.at[i]===this.plan.sneeze){
      const path=[this.at[i]];
      for(let j=0;j<3;j++)path.push(backward(this.plan,path.at(-1)!,this.route[i]));
      this.enter('tusszentes',walkTime([path],'tusszentes'));
      this.paths[i]=path; this.at[i]=path[3];
      if(palm)this.give(i);
      return;
    }
    if (this.at[i]===this.plan.surgery){
      this.enter('mutet',BOARD.szedes);
      if(palm)this.give(i);
      const others=this.rng.shuffle(this.slots().filter(n=>n!==i)).sort((a,b)=>this.parts[b].length-this.parts[a].length);
      if(!others.length)return;
      const rich=this.parts[i].length>=this.parts[others[0]].length;
      const from=rich?i:others[0],to=rich?others.at(-1)!:i;
      const spare=this.parts[from].filter(x=>!this.parts[to].includes(x));
      if(spare.length){
        const part=this.rng.pick(spare);
        this.parts[from]=this.parts[from].filter(x=>x!==part);
        this.parts[to]=[...this.parts[to],part];
        this.gains.push({from,to,part});
      }
      return;
    }
    if (!palm && !this.opened.length && this.roomEvent(i)) return;
    if (this.at[i] === GOAL) this.wakers = [...this.wakers, i];
    if (this.at[i] !== GOAL && !this.opened.length && (!(palm || field?.part) || this.parts[i].length === PARTS.length)) {
      this.advance(human);
      return;
    }
    this.enter('szedes', BOARD.szedes);
    if (palm) this.give(i);
    if (field?.part) this.give(i, field.part);
  }

  /**
   * A szoba saját eseménye azzal, aki most állt meg benne. Előre és hátra ugyanolyan eséllyel visz, és a szobán belül marad,
   * így a pálya hosszát nem változtatja meg. A tüsszentő mezőre sosem tesz.
   */
  private roomEvent(i: number): boolean {
    const room = this.plan.rooms.find((r) => r.steps.includes(this.at[i]));
    if (!room || this.quiet.includes(room) || !this.rng.chance(ROOM_CHANCE)) return false;
    const { organ, steps } = room, from = this.at[i], k = steps.indexOf(from), free = (n: number) => n >= 0 && n < steps.length && steps[n] !== this.plan.sneeze;
    const near = this.slots().filter((n) => n !== i && this.at[n] !== from && steps.includes(this.at[n]) && Math.abs(steps.indexOf(this.at[n]) - k) <= 3);
    let kind: RoomEventKind, to: number, other: number | null = null;
    if (organ !== 'gyomor' && near.length) {
      other = this.rng.pick(near); to = this.at[other];
      kind = organ === 'szaj' ? 'ragaszt' : 'csere';
      if (kind === 'csere') this.at[other] = from;
    } else {
      const far = organ === 'gyomor' ? 2 : 1, ways = [-1, 1].flatMap((d) => { const n = [far, 1].map((s) => k + d * s).find(free); return n === undefined ? [] : [n]; });
      if (!ways.length) return false;
      const n = this.rng.pick(ways);
      to = steps[n];
      kind = organ === 'gyomor' ? 'boff' : organ === 'szaj' ? (n > k ? 'izlik' : 'kopi') : n > k ? 'otlet' : 'felejt';
    }
    this.quiet.push(room);
    this.enter('esemeny', EVENT_TIME);
    this.at[i] = to;
    this.event = { organ, kind, slot: i, from, to, other };
    return true;
  }

  /** Testrész a pályáról. Ha az a darab már megvan, egy másik hiányzót kap helyette. */
  private give(slot: number, want?: Part): void {
    const lack = PARTS.filter((p) => !this.parts[slot].includes(p));
    if (!lack.length) return;
    const part = want && lack.includes(want) ? want : this.rng.pick(lack);
    this.parts[slot] = [...this.parts[slot], part];
    this.gains = [...this.gains, { part, to: slot, from: null }];
  }
}
