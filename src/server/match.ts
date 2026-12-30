import { RoundFlow } from '../game/phases.ts';
import { Rng } from '../game/rng.ts';
import { placePoints, placings } from '../game/scoring.ts';
import { Board } from '../game/palya.ts';
import { CSATA_KOR } from '../shared/palya.ts';
import { course } from '../game/terv.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { FINAL_IDS, PRACTICE_LIVES, type FinalId } from '../shared/dontok.ts';
import { joslatEv, joslatok } from '../shared/joslat.ts';
import type { Viselt } from '../shared/kiegeszitok.ts';
import { CSATA, FINALE, findMode, MODES, type Family } from '../shared/modes.ts';
import { feljegyez, lelet, ujKarton, ures, zarojelentes, type Karton, type Kortortenet, type Zarojelentes } from '../shared/lelet.ts';
import { MUTACIOK } from '../shared/mutaciok.ts';
import { DEFAULT_OPTIONS, GYAKRAN, MAX_PLAYERS, type GameOptions, type Action, type MatchInfo, type PhoneScreen, type RoundResult, type Screen, type WorldEvent } from '../shared/protocol.ts';
import { count } from './statisztika.ts';
import { World } from './world.ts';

export const MIN_FIGURES = 4;
/** Ennyi ideig ünneplik a minijáték győztesét, mielőtt a tábla jön. */
export const CELEBRATE = 5;
/** Ha `neha` a beállítás: ekkora eséllyel fajzik el egy játék rögtön egy elfajzott után, és minden kihagyott körrel ennyivel nő. */
export const ESELY = { alap: 0.2, no: 0.25 };
/** Ennyi hibát él túl egymás után a játszma. Egy rendben befejezett játék nullázza. */
export const MAX_FAULTS = 3;

/** A játszma: váró, a szabály, majd körönként próba -> 3-2-1 -> játék -> pálya. Amikor valaki felébreszti a Pácienst, jön a döntő, utána a végeredmény. Hálózatról nem tud. */
export class Match {
  readonly world: World;
  /** Ennyi mp óta látszik a mostani képernyő. */
  private age = 0;
  private shown: Screen = 'lobby';
  /** A közös pálya. Egyetlen játék kipróbálásakor nincs. */
  board: Board | null = null;
  /** A játékosok neve a telefonra írt mondatokhoz. */
  names: (slot: number) => string = (slot) => CHARACTERS[slot].name;
  /** Akik ezen az estén már végignézték a szabályt. Ha mindenki, az újabb meccs rögtön a játékkal indul. */
  private readonly taught = new Set<number>();
  /** Hányszor volt már terítéken egy játék ezen az estén. */
  private readonly played = new Map<string, number>();
  private lastFamily?: Family;
  private lastFinal?: FinalId;
  private lastGame?: string;
  private round = 0;
  private flow = new RoundFlow(1);
  /** A VIP helye: az elsőként csatlakozott játékos. Telefonról csak ő indíthat játszmát. */
  vip: number | null = null;
  /** Helyenként hányadikként csatlakozott a gazdája. A legkisebb örökli a VIP-et. */
  private readonly arrived: number[] = Array(MAX_PLAYERS).fill(0);
  private arrivals = 0;
  /** Helyenként a viselt újévi kiegészítő: a figura két darabja közül az egyik. Csak látvány. */
  readonly kieg: Viselt[] = Array(MAX_PLAYERS).fill(0);
  /** Külön véletlen, hogy a kiegészítők a sorsolásokat ne befolyásolják. */
  private readonly wardrobe: Rng;
  /** Ugyanígy külön véletlen a mutációknak és a leleteknek. */
  private readonly mutator: Rng;
  private readonly orvos: Rng;
  /** Elfajzott-e a mostani játék, és hány kör ment le a legutóbbi elfajzott óta. */
  private mutans = false;
  private sima = 0;
  /** Mi történt ebben a körben, és mi az egész játszmában, helyenként. */
  private kor: Kortortenet[] = [];
  private kartonok: Karton[] = [];
  private zarok: (Zarojelentes | null)[] = [];
  /** Az estén már elhangzott leletek. */
  private readonly volt = new Set<string>();
  /** A laptopon nyitva a játékválasztó. */
  private choosing = false;
  private result: RoundResult | null = null;
  /** A végeredmény jóslatai, helyenként. */
  private fortunes: (string | null)[] = [];
  /** Helyek, amelyeknek gazdája van (akkor is, ha épp megszakadt a kapcsolata). */
  private owners: readonly number[] = [];
  private online: readonly number[] = [];
  private readonly human = (slot: number) => this.owners.includes(slot);
  /** Még visszavárjuk, de most nincs itt. */
  private readonly away = (slot: number) => this.owners.includes(slot) && !this.online.includes(slot);
  private rng: Rng;
  options: GameOptions = { ...DEFAULT_OPTIONS };
  /** Az ünneplésből hátralévő mp, és ami utána a táblára kerül. */
  private party = 0;
  /** Ebben a körben a kijelző már jelzett visszajátszást. */
  private filmes = false;
  /** Ennek a döntőnek a bemelegítése a próbában már lement egyszer. A próba újraindulását túléli, új döntőnél törlődik. */
  private warmed = false;
  /** Hibák az utolsó rendben befejezett játék óta. */
  private faults = 0;
  private waiting: { place: (number | null)[]; playing: boolean[] } | null = null;

  constructor(seed = Date.now()) {
    this.rng = new Rng(seed);
    this.wardrobe = new Rng(seed ^ 0x2027);
    this.mutator = new Rng(seed ^ 0x2000);
    this.orvos = new Rng(seed ^ 0x20c0);
    this.world = new World(seed);
  }

  get screen(): Screen { return this.shown; }
  private go(screen: Screen): void { if (screen !== this.shown) this.age = 0; this.shown = screen; }
  get left(): number | null { return this.screen === 'lobby' || this.screen === 'final' ? null : this.screen === 'board' ? (this.board!.waiting ? null : this.board!.left) : this.waiting ? this.party : this.flow.left; }
  get finale(): boolean { return this.world.mode.id === FINALE.id && this.screen !== 'lobby' && this.screen !== 'board'; }
  /** A próba laza, a játék a végéig fokozódik. */
  get tension(): number | null {
    if (this.screen === 'board') return this.board!.tension;
    if (!this.live) return 0;
    const own = this.world.rules?.tension;
    if (own === null) return null;
    if (this.screen === 'practice') return 0;
    return Math.max(0, Math.min(1, own ?? 1 - (this.flow.left ?? 0) / this.world.mode.seconds));
  }

  /** `online`: a most is csatlakozott emberek, `owners`: mindenki, akit még visszavárunk. Ha már senkit, bemutatóként megy tovább. */
  step(dt: number, online: readonly number[], owners: readonly number[] = online, choosing = false): WorldEvent[] {
    this.owners = owners;
    this.online = online;
    this.choosing = choosing;
    this.age += dt;
    // Rövid kiesés alatt a VIP az marad, aki volt. Ha végleg elment, a legrégebben csatlakozott, jelen lévő játékos örökli.
    if (this.vip === null || !owners.includes(this.vip)) this.vip = [...online].sort((a, b) => this.arrived[a] - this.arrived[b])[0] ?? null;
    if (this.idle) return []; // Magától sosem indul játszma.
    if (this.screen === 'board') {
      const board = this.board!, { phase, moment } = board;
      board.step(dt, this.human, this.away);
      if (board.moment !== moment) this.age = 0;
      if (board.done) {
        if (phase === 'szabaly') {
          for (const i of online) this.taught.add(i);
          board.first(board.state().playing, this.offer().pool);
        } else this.begin(board.over ? FINALE.id : board.chosen!);
      }
      return [];
    }
    if (this.waiting) {
      this.party = Math.max(0, this.party - dt);
      if (!this.party) this.openBoard();
      return [];
    }
    const changed = this.flow.step(dt, owners, owners.length === 0);
    if (changed === 'countdown') this.lineUp();
    if (changed === 'results') { this.end(); return []; }
    if (this.screen === 'results') { if (this.flow.left === 0) this.begin(this.world.mode.id); return []; }
    this.go(this.flow.phase);
    if (!this.live) return [];
    const warmup = this.world.rules?.bemutato, warming = warmup?.fut;
    const events = this.world.step(dt);
    if (warming && !warmup!.fut) this.warmed = true;
    if (this.screen === 'play') feljegyez(this.kor, events);
    if (this.board && this.screen === 'play') count(this.board.stats, this.world.mode.id, events);
    if (this.world.done) {
      if (this.screen === 'practice') this.rehearse(); // A próba újrakezdődik, amíg mindenki kész nem lesz.
      else { this.flow.finish(); this.end(); }
    }
    return events;
  }

  /** Nem megy játszma: a váró vagy a végeredmény látszik. */
  get idle(): boolean { return this.screen === 'lobby' || this.screen === 'final'; }
  get live(): boolean { return this.screen === 'practice' || this.screen === 'play'; }

  /** A nyomva tartást visszaszámláláskor is megjegyezzük, hogy ne kelljen a rajtnál újra megnyomni. */
  press(slot: number, action: Action, seq: number, late = 0): void { if (this.live || action === 'hold') this.world.press(slot, action, seq, late); }

  setReady(slot: number, on: boolean): void {
    if (this.screen === 'practice') this.flow.setReady(slot, on);
  }
  /** Kiegészítő választása. A telefon a megjegyzettet belépéskor és figuraváltáskor magától elküldi. */
  wear(slot: number, n: unknown): void { if (n === 0 || n === 1) this.kieg[slot] = n; }
  /** A gépek véletlenül kapnak egyet a kettőből. */
  private dressBots(): void { for (let i = 0; i < MAX_PLAYERS; i++) if (!this.owners.includes(i)) this.kieg[i] = this.wardrobe.chance(0.5) ? 1 : 0; }
  /** Indítás telefonról: csak a VIP teheti, csak két játszma között, és nem a nyitott játékválasztó alatt. */
  startBy(slot: number): boolean {
    if (slot !== this.vip || !this.idle || this.choosing) return false;
    this.start();
    return true;
  }
  private isReady(slot: number): boolean {
    return this.screen === 'practice' && this.flow.isReady(slot);
  }

  /** Válasz a pályán. `late`: ennyi mp-cel ezelőtt nyomta meg valójában. */
  decide(slot: number, of: string, n: number, late = 0): boolean { return this.screen === 'board' && this.board!.decide(slot, of, n, late); }

  /** Új ember kapta a helyet. A később jövő a leghátul állóval egy szintről indul. */
  join(slot: number): void {
    this.board?.seat(slot, this.owners.filter((s) => s !== slot));
    this.arrived[slot] = ++this.arrivals;
    this.kieg[slot] = 0;
    if (this.vip === slot) this.vip = null; // A régi gazdája végleg elment, az új ember nem örökli a hellyel együtt.
    this.taught.delete(slot);
    this.flow.setReady(slot, false);
    if (this.board) { this.world.lives[slot] = this.finalLives()[slot]; this.kartonok[slot] = ujKarton(); } // Más kórlapját nem örökli.
    // A döntőben egy gép átvétele nem törölheti a már elért helyezést.
    if (!this.finale || this.world.seats[slot].out) this.world.resetSlot(slot);
    this.owners = [...new Set([...this.owners, slot])];
  }
  /** A döntő induló életei: a táblán gyűjtött életek, igazítva, hogy ne dőljön el előre. */
  private finalLives(): number[] { return this.board!.finalLives(this.world.seats.map((s) => !s.out)); }

  /** Hosszú távollét után tért vissza. Ha a helye közben kimaradt a körből, most visszaül, a testrészei megvannak. */
  comeBack(slot: number): void { if (this.world.seats[slot].out) this.world.resetSlot(slot); }

  /** A váróban átül egy másik, szabad alanyra. */
  move(from: number, to: number): boolean {
    if (this.screen !== 'lobby' || !Number.isInteger(to) || to < 0 || to >= MAX_PLAYERS || this.owners.includes(to)) return false;
    this.owners = this.owners.map((s) => (s === from ? to : s));
    this.online = this.online.map((s) => (s === from ? to : s));
    this.arrived[to] = this.arrived[from];
    this.kieg[to] = 0;
    if (this.vip === from) this.vip = to;
    this.taught.delete(to);
    if (this.taught.delete(from)) this.taught.add(to);
    this.world.resetSlot(to);
    this.world.setBot(from, true); // Különben szoborként állna a játékban, akire a hely jut.
    this.world.setBot(to, false);
    return true;
  }

  /** Csak két játszma között állítható, menet közben senkinek sem változik a játék. */
  setOptions(o: GameOptions): boolean {
    if (this.screen !== 'lobby' && this.screen !== 'final') return false;
    if (!o || typeof o.short !== 'boolean' || ![0, 1, 2].includes(o.skill) || !(o.bots === null || (Number.isInteger(o.bots) && o.bots >= 0 && o.bots < MAX_PLAYERS))) return false;
    if (o.excluded !== undefined && (!Array.isArray(o.excluded) || !o.excluded.every(id => typeof id === 'string'))) return false;
    const excluded = MODES.filter(m => o.excluded?.includes(m.id)).map(m => m.id);
    if (MODES.length - excluded.length < 3) return false;
    if (o.length !== undefined && !['rovid','kozepes','hosszu'].includes(o.length)) return false;
    if (o.mutacio !== undefined && !GYAKRAN.includes(o.mutacio)) return false;
    const length = o.short ? 'rovid' : o.length ?? 'hosszu';
    this.options = { length, short: length === 'rovid', bots: o.bots, skill: o.skill, excluded, mutacio: o.mutacio ?? 'neha' };
    return true;
  }

  start(): void {
    this.waiting = null;
    const plan = course(this.rng, this.options.length ?? 'kozepes');
    this.board = new Board(this.rng,plan.rounds,plan.start,plan);
    this.board.previousFinal=this.lastFinal;
    this.board.csata = CSATA_KOR[this.options.length ?? 'kozepes'];
    this.round = 0;
    this.faults = 0;
    this.sima = 0;
    this.kartonok = Array.from({ length: MAX_PLAYERS }, ujKarton);
    this.dressBots();
    this.result = null;
    this.seatFigures();
    const playing = this.world.seats.map(s => !s.out);
    if (this.online.length && this.online.every(i => this.taught.has(i))) this.board.first(playing, this.offer().pool);
    else this.board.explain(playing);
    this.go('board');
  }

  /** A legkevesebbszer játszott pályák azonos eséllyel indulnak. A legutóbbi műfaj kimarad.
   *  Szűkített listán gyakran egyetlen ilyen maradna, és a dobon csak az az egy kép pörögne. Ott ezért mindig legalább két játék esélyes: előbb a műfaj, aztán a játszások száma enged. */
  private offer(): { pool: string[]; eligible: string[] } {
    const times = (id: string) => this.played.get(id) ?? 0;
    const enabled = MODES.filter(m => !this.options.excluded?.includes(m.id)), enough = enabled.length < MODES.length ? 2 : 1;
    const fresh = enabled.filter(m => m.family !== this.lastFamily);
    const options = this.rng.shuffle((fresh.length >= enough ? fresh : enabled.filter(m => m.id !== this.lastGame)).map(m => m.id))
      .sort((a,b) => times(a) - times(b));
    // A kevés hátralévő játék ne mind ugyanabból a családból maradjon a végére.
    const least = options.filter(id => times(id) === times(options[0])), candidates = least.length >= enough ? least : options.slice(0, enough);
    const count = (id: string) => candidates.filter(x => findMode(x)!.family === findMode(id)!.family).length;
    const largest = Math.max(...candidates.map(count));
    const pool = largest*2 <= candidates.length ? candidates : candidates.filter(id => count(id) === largest);
    return { pool, eligible: options.slice(0, 5) };
  }

  /** Próba a váróból indulhat, vagy egy másik próba helyett. Futó játékot, visszaszámlálást és játszmát nem szakíthat félbe. */
  private get pickable(): boolean { return this.screen === 'lobby' || (!this.board && (this.screen === 'practice' || this.screen === 'results')); }

  /** Egyetlen játék kipróbálása: ugyanaz ismétlődik, pálya nélkül. A döntő is kipróbálható. */
  pick(id: string, finalId?: FinalId, mutans = false): boolean {
    if (!this.pickable) return false;
    if (finalId !== undefined && (id !== FINALE.id || !FINAL_IDS.includes(finalId))) return false;
    if (id !== FINALE.id && id !== CSATA.id && !MODES.some((m) => m.id === id)) return false;
    this.board = null;
    this.waiting = null;
    this.round = 0;
    this.warmed = false;
    this.dressBots();
    this.world.finalId = finalId ?? 'szalag';
    this.world.lives.fill(PRACTICE_LIVES);
    this.mutans = mutans && id in MUTACIOK;
    this.begin(id);
    return true;
  }

  /** A házigazda továbblép: a váróból indít, a próbát lezárja, a pályát sietteti, az eredményt átugorja. `guard` mp-nél frissebb képernyőt nem ugrik át. */
  next(guard = 0): void {
    if (this.age < guard) return;
    if (this.screen === 'lobby' || this.screen === 'final') this.start();
    else if (this.screen === 'practice') this.flow.skipPractice();
    else if (this.screen === 'board') this.board!.hurry(this.away);
    else if (this.waiting) this.openBoard();
    else if (this.screen === 'results') this.begin(this.world.mode.id);
  }

  toLobby(): void {
    this.go('lobby');
    this.board = null;
    this.waiting = null;
    this.result = null;
  }

  /**
   * Egy játék szabálya kivételt dobott. A játszma nem vész el: a minijáték az addigi pontokkal lezárul, és jön a tábla, a döntő újraindul.
   * Ha a hiba `MAX_FAULTS`-nál többször ismétlődik, vagy nem megy játszma, a váró jön. `log`: minden közben jött hibát megkap.
   */
  rescue(log: (e: unknown) => void = () => {}): void {
    for (;;) {
      this.world.rules = null; // A hibás szabályt és pályaelemet többé senki sem kérdezi meg, a következő játék újat hoz.
      this.world.elements = [];
      if (!this.board || this.idle || ++this.faults > MAX_FAULTS) {
        if (this.screen !== 'final') this.toLobby();
        return;
      }
      try { this.recover(); return; } catch (e) { log(e); }
    }
  }
  private recover(): void {
    const board = this.board!, starting = this.screen === 'board' && board.done; // Már a játék felépítése hibás.
    if (starting ? board.over : this.finale) {
      const live = this.screen === 'countdown' || this.screen === 'play', { warmed } = this;
      this.round--;
      this.begin(FINALE.id);
      this.warmed = warmed;
      if (warmed) this.world.rules?.bemutato?.atugor(true);
      if (live) { this.flow.skipPractice(); this.flow.step(0, []); this.lineUp(); this.go(this.flow.phase); }
    } else if (starting || this.live || this.screen === 'countdown') {
      // Élesben az addigi pont számít. A próbában még senkinek sincs, ott mindenki egyforma.
      for (const s of this.world.seats) if (this.screen !== 'play' || !Number.isFinite(s.score)) s.score = s.falls = 0;
      this.finish();
    } // A táblán és az ünneplés alatt elég, hogy a hibás szabály eltűnt.
  }

  /** Tiszta lap a rajthoz, mindenki a helyén. A bemelegítés a próba része, élesben sosem megy le, akkor sem, ha a próbát félbehagyták. */
  private lineUp(): void {
    this.world.setMode(this.world.mode.id, false, this.mutans);
    this.kor = Array.from({ length: MAX_PLAYERS }, ures);
    this.world.rules?.bemutato?.atugor(true);
  }
  /** Próba, tiszta lappal. A bemelegítés döntőnként egyszer megy le, az újrakezdett próba már a játékkal indul. */
  private rehearse(): void {
    this.world.setMode(this.world.mode.id, true, this.mutans);
    if (this.warmed) this.world.rules?.bemutato?.atugor(true);
  }

  /** Az első kör mindig a rendes játék, hogy legyen mihez képest elfajzani. Utána a kihagyott körökkel nő az esély, így egy rövid játszmából sem marad ki. */
  private elfajzik(id: string): boolean {
    const { mutacio } = this.options;
    if (!(id in MUTACIOK) || mutacio === 'nincs') return false;
    if (mutacio === 'mindig') return true;
    const igen = this.round > 1 && this.mutator.chance(ESELY.alap + ESELY.no * this.sima);
    this.sima = igen ? 0 : this.sima + 1;
    return igen;
  }

  private begin(id: string): void {
    const mode = findMode(id)!, finale = id === FINALE.id;
    if (this.board && !finale && id !== CSATA.id) {
      this.played.set(id, (this.played.get(id) ?? 0) + 1);
      this.lastFamily = mode.family;
      this.lastGame = id;
    }
    // Ugyanannak a döntőnek az ismételt próbáján sem jön elő újra.
    if (!finale || this.board || !this.finale) this.warmed = false;
    this.round++;
    this.kor = [];
    this.result = null;
    this.seatFigures();
    if (this.board && finale) this.world.finalId = this.lastFinal = this.board.chosen as FinalId;
    if (this.board && finale) this.world.lives = this.finalLives();
    if (this.board) this.mutans = this.elfajzik(id);
    this.world.setMode(id, true, this.mutans);
    if (this.warmed) this.world.rules?.bemutato?.atugor(true);
    // A döntőben kizárólag az utolsó túlélő állítja meg a játékot.
    this.flow = new RoundFlow(finale ? null : mode.seconds);
    this.go(this.flow.phase);
    this.age = 0;
  }
  /** Ennyi gépi játékos jár a mostani emberekhez. Kettőnél kevesebben sosem játszanak. */
  private get bots(): number {
    const people = this.owners.length, { bots } = this.options;
    return Math.min(MAX_PLAYERS - people, Math.max(2 - people, bots ?? MIN_FIGURES - people, 0));
  }
  /** Botok töltik fel a létszámot, a többi hely üres. Előbb az folytatja, akinek a pályán már van állása: egy elment játékost így a gép visz tovább. */
  private seatFigures(): void {
    this.world.skill.fill(this.options.skill);
    const { seats } = this.world, going = (i: number) => (this.board && this.round > 1 && !seats[i].out ? 0 : 1);
    const spare = seats.map((_, i) => i).filter((i) => !this.owners.includes(i)).sort((a, b) => going(a) - going(b) || a - b).slice(0, this.bots);
    seats.forEach((s, i) => {
      const out = !this.owners.includes(i) && !spare.includes(i);
      if (this.board && this.round > 1 && s.out && spare.includes(i)) this.board.seat(i, seats.flatMap((o, n) => (o.out ? [] : [n])));
      s.out = out;
    });
  }

  /** Rendben ért véget a játék. */
  private end(): void { this.faults = 0; this.finish(); }
  /** A kijelző visszajátssza a kört: az ünneplés utána kezdődik, ezért ennyivel később jön a tábla. Több kijelzőnél az első számít. */
  film(mp: number): void {
    if (this.screen !== 'results' || !this.waiting || this.filmes) return;
    this.filmes = true;
    this.party += Math.min(8, Math.max(0, Number(mp) || 0));
  }
  /** Vége a játéknak: a helyezésért a pályán jár jutalom. A döntő után végeredmény, egyetlen játéknál eredménytábla. */
  private finish(): void {
    const { seats } = this.world, playing = seats.map((s) => !s.out), who = playing.flatMap((p, i) => (p ? [i] : []));
    // Azonos pontnál a kevesebb leesés dönt.
    const rank = who.map((i) => seats[i].score - seats[i].falls / 1000), places = placings(rank), points = placePoints(rank);
    const at = <T>(list: T[], none: T) => seats.map((_, i) => (playing[i] ? list[who.indexOf(i)] : none));
    const place = at<number | null>(places, null), over = !!this.board && this.finale;
    this.result = {
      place, gained: at(points, 0), score: seats.map((s) => s.score), totals: this.board ? this.board.parts.map((p) => p.length) : seats.map((s) => s.score),
      winners: place.flatMap((p, i) => (p === 1 ? [i] : [])),
      lelet: over ? place.map(() => '') : this.leletek(place),
    };
    if (over) {
      const kezelesek = new Set<string>();
      this.zarok = this.kartonok.map((k, i) => (playing[i] ? zarojelentes(this.orvos, k, kezelesek) : null));
      this.fortunes = joslatok(this.board!.state(), this.arrivals + this.round);
      this.go('final');
    }
    else {
      if (this.board) { this.waiting = { place, playing }; this.party = CELEBRATE; this.filmes = false; }
      this.go('results');
    }
  }
  /** Mindenki kap egy orvosi véleményt a körről, és a játszmában a kartonjára is felkerül az eredménye. */
  private leletek(place: readonly (number | null)[]): string[] {
    const db = place.filter((p) => p !== null).length, vege = Math.max(...place.map((p) => p ?? 0));
    return place.map((hely, i) => {
      if (hely === null) return '';
      const kor = this.kor[i] ?? ures(), mode = this.world.mode.id;
      if (this.board && this.screen === 'play') { const k = this.kartonok[i]; k.korok.push({ mode, hely, db }); k.baj += kor.baj; }
      return lelet(this.orvos, mode, kor, hely, hely === vege && hely > 1, this.mutans, this.volt);
    });
  }
  /** Most dobhat-e trutyit a kijelzőre: az ünneplés alatt, a táblán, amíg más jön, vagy ha kiesett, és mások még játszanak. */
  trutyi(slot: number): PhoneScreen['trutyi'] {
    const { seats } = this.world;
    if (this.screen === 'results') return 'kor';
    if (this.screen === 'board') return this.board!.phase !== 'szabaly' && this.board!.phase !== 'csata' && this.board!.asked(slot) === null ? 'kor' : undefined;
    if (this.screen !== 'play' || seats[slot].out) return undefined;
    const { stick, gesture, buttons } = this.world.controls(slot);
    return !stick && !gesture && !buttons.length ? 'bosszu' : undefined;
  }
  /** Eldobta: a zárójelentésbe is bekerül. */
  dobott(slot: number): void { const k = this.kartonok[slot]; if (this.board && k) k.trutyi++; }

  /** Az ünneplés után a tábla: a helyezésért jutalom jár, és mindenki dob. */
  private openBoard(): void {
    const { place, playing } = this.waiting!, { pool, eligible } = this.offer();
    this.waiting = null;
    this.board!.open(place, playing, this.human, pool, eligible);
    this.go('board');
  }

  info(): MatchInfo {
    return {
      screen: this.screen, mode: this.world.mode.id, round: this.round, rounds: this.board ? -1 : 0, mutans: this.mutans && this.screen !== 'lobby' && this.screen !== 'board' && this.screen !== 'final', finale: this.finale,
      finalId: this.finale ? this.world.finalId : undefined, board: this.board ? this.board.state() : null,
      ready: Array.from({ length: MAX_PLAYERS }, (_, i) => this.isReady(i)), vip: this.vip, kieg: [...this.kieg], result: this.result, options: this.options,
    };
  }

  phone(slot: number): PhoneScreen {
    const controlling = this.live || this.screen === 'countdown';
    const { mode } = this.world, trutyi = this.trutyi(slot), own = this.screen === 'results' && this.result?.lelet[slot], zaro = this.screen === 'final' && this.zarok[slot];
    const won = this.screen === 'final' && this.result?.winners.includes(slot), fortune = this.screen === 'final' && this.fortunes[slot];
    return {
      screen: this.screen, slot, taken: this.screen === 'lobby' ? this.owners.filter((s) => s !== slot) : [], controls: controlling ? this.world.controls(slot) : null, ready: this.isReady(slot),
      ...(this.idle ? { vip: { me: slot === this.vip, name: this.vip === null ? null : this.names(this.vip), here: this.vip !== null && !this.away(this.vip), busy: this.choosing } } : {}),
      ...(this.screen === 'lobby' ? { kieg: this.kieg[slot] } : {}),
      place: won ? 1 : this.result?.place[slot] ?? null, gained: (this.screen === 'final' ? this.result?.totals[slot] : this.result?.score[slot]) ?? 0,
      ...(controlling && this.mutans ? { mutacio: MUTACIOK[mode.id] } : {}),
      ...(trutyi ? { trutyi } : {}), ...(own ? { lelet: own } : {}), ...(zaro ? { zaro } : {}),
      ...(fortune ? { joslat: { ev: joslatEv(new Date()), text: fortune } } : {}),
      board: this.screen === 'board' ? this.board!.phone(slot, this.names) : null,
    };
  }
}
