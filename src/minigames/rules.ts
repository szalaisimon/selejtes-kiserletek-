import type { Actor } from '../game/actor.ts';
import type { Rng } from '../game/rng.ts';
import type { Controls } from '../shared/modes.ts';
import type { Action, Turn, WorldEvent } from '../shared/protocol.ts';

/** Amit a világból egy minijáték szabályai láthatnak. */
export interface Arena {
  readonly finalId?:import('../shared/dontok.ts').FinalId;
  readonly practice?: boolean;
  /** Az elfajzott változat megy (`MUTACIOK`): ugyanaz a játék, egyetlen elromlott szabállyal. */
  readonly mutans?: boolean;
  readonly actors: readonly Actor[];
  readonly rng: Rng;
  /** Van-e ezen a helyen játékos (ember vagy bot)? */
  playing: (slot: number) => boolean;
  /** Játszik, és most nem esik éppen a mélybe. */
  inPlay: (slot: number) => boolean;
  isBot: (slot: number) => boolean;
  /** Milyen ügyes a hely gépi játékosa: 0 könnyű, 1 közepes, 2 nehéz. Ha hiányzik, közepes. */
  skill?: (slot: number) => 0 | 1 | 2;
  /** Nyomva tartja-e most a `hold` gombot? Szakaszváltáskor is igaz marad, ha közben nem engedte el. */
  holding: (slot: number) => boolean;
  /** A bot gombnyomása és elengedése. */
  hold: (slot: number, on: boolean) => void;
  /** Merre húzza a kart: x jobbra, z lefelé (a kamera felé), együtt legfeljebb 1 hosszú. */
  stick: (slot: number) => { x: number; z: number };
  /** A bot így húzza a kart. */
  steer: (slot: number, x: number, z: number) => void;
  /** A korong sugara. Bármikor átírható. */
  ground: (radius: number) => void;
  /** Visszahozza a leesettet a kiinduló helyére. */
  revive: (slot: number) => void;
  score: (slot: number, points: number) => void;
  /** Ennyi élettel indul a döntőben: a táblán gyűjtött testrészeiből jön ki, legalább 1. */
  lives: (slot: number) => number;
  /** Esemény a kijelzőnek (hang, effekt) és a telefonnak (rezgés: `hit`, `fell`). */
  emit: (event: WorldEvent) => void;
}

/**
 * Egy minijáték saját szabályai a közös világ fölött. A mozgást, ütközést, leesést a világ intézi.
 * Tiszta logika: hálózat, grafika és `Math.random` nélkül, a véletlen mindig `arena.rng`.
 *
 * Saját színpadon (`Mode.arena` null) nincs pályafizika: a figurák helyét, sebességét és irányát a szabályok írják az
 * `arena.actors` elemeibe (`x y z vx vy vz angle`). A sebesség legyen igaz, mert a kijelző abból becsül előre.
 */
export interface Rules<S = unknown> {
  /** A mozgás és az ütközések után, lépésenként egyszer. */
  step(dt: number): void;
  /** `late`: ennyi mp-cel ezelőtt nyomta meg valójában (a wifi késése). Csak ritmusnál számít. */
  press?(slot: number, action: Action, late: number): void;
  phoneTurn?(slot: number): Turn;
  submit?(slot: number, of: string, v: number[], partial: boolean): void;
  release?(slot: number, action: Action, late?: number): void;
  /** Menet közben új játékos ült erre a helyre, a pontja nulláról indul. */
  belep?(slot: number): void;
  /** A bot döntése lépésenként. Ha nincs megadva, a világ általános botja játszik. */
  bot?(slot: number, dt: number): void;
  /** Meglökték vagy eltalálták. */
  struck?(slot: number): void;
  fell?(slot: number): void;
  /** Induló hely és nézési irány. Ha nincs megadva, a pálya alaphelyei. */
  spawn?(slot: number): { x: number; z: number; angle: number };
  /** Kiesett: a pályafizika nem mozgatja, a helyét a szabályok írják. Ha ez meg van adva, a leesett nem tér vissza magától. */
  parked?(slot: number): boolean;
  /** Mindkét kezével visz valamit: a figura cipelő mozdulatot kap. */
  carrying?(slot: number): boolean;
  /** Más gombokat kap, mint a többiek (például a kiesett). `null` vagy hiányzik: a játék közös irányítása. */
  controls?(slot: number): Controls | null;
  /** Minden, amit a kijelző kirajzol, JSON-ként 60-szor másodpercenként: legyen kicsi. */
  state(): S;
  /** Mennyire feszült most a helyzet, 0-1: ezt követi a zene. `null`: a zene hirtelen elhallgat. Ha nincs megadva, az eltelt idővel nő. */
  readonly tension?: number | null;
  /** Nagy visszaszámlálás a kijelző közepén két menet között: 3, 2, 1, majd 0 = RAJT! Előttük a 4 = DUPLA!, ha a következő menet duplán számít. `null` vagy hiányzik: nincs. */
  readonly count?: number | null;
  /** A döntők bemelegítése. A játszma ebből tudja, végigment-e már a próbában, és élesben ezen át ugorja át. */
  readonly bemutato?: import('./donto/bemutato.ts').Bemutato;
  /** Vége, mielőtt az idő letelt volna. */
  readonly done: boolean;
  /** A kamera elfordulása fokban (`Shot.yaw`). A kar ehhez igazodik: felfelé húzva a figura a képen is felfelé megy. A botok karja (`arena.steer`) világirányban marad. */
  readonly yaw?: number;
}
