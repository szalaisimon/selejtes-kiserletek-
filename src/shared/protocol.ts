import type { ElementEvent, ElementState } from '../game/elements.ts';
import type { Phase } from '../game/phases.ts';
import type { ExtraState } from '../minigames/index.ts';
import { CHARACTERS } from './characters.ts';
import type { FinalId } from './dontok.ts';
import type { Viselt } from './kiegeszitok.ts';
import type { Zarojelentes } from './lelet.ts';
import type { Mutacio } from './mutaciok.ts';
import { HANGOK, SZTAROK, type Hang, type Sztar } from './etelek.ts';
import type { Controls } from './modes.ts';
import type { BoardState, PhoneBoard } from './palya.ts';

export const MAX_PLAYERS = 6;
export const TICK_MS = 1000 / 60;
/** Legfeljebb ennyi másodperc késést írunk jóvá egy gombnyomásnál. */
export const MAX_INPUT_DELAY = 0.25;
export const ARENA_RADIUS = 10;
export const COLORS: readonly string[] = CHARACTERS.map((c) => c.color);

export const ACTIONS = ['jump', 'dash', 'grab', 'hold', 'tap', 'left', 'right', 'v1', 'v2', 'v3', 'v4', 'v5', 'undo'] as const;
export type Action = (typeof ACTIONS)[number];

/** Amit éppen mindenki lát. `board`: a Páciens, a közös pálya két minijáték között. A `final` a játszma végeredménye. */
export type Screen = 'lobby' | Phase | 'board' | 'final';

/** Telefon -> szerver */
export type PhoneMsg =
  | { t: 'submit' | 'progress'; of: string; v: number[] }
  | { t: 'hello'; token: string; name: string; build: string }
  | { t: 'move'; x: number; y: number }
  /** `at`: a telefon órája a nyomáskor, ugyanaz az óra, mint a `ping` `c` mezője. */
  | { t: 'press'; action: Action; seq: number; at?: number; phase?: number }
  | { t: 'release'; action: Action; at?: number }
  | { t: 'ready'; on: boolean; phase?: number }
  /** A VIP indítja a játszmát a váróból vagy a végeredménytől. Mástól a szerver nem fogadja el. */
  | { t: 'start'; phase?: number }
  /** A figura két újévi kiegészítője közül választ. Csak látvány. */
  | { t: 'kieg'; n: Viselt }
  /** Tűzijáték a váróban és a végeredménynél. A cél a képernyő arányában, 0-1. Csak látvány. */
  | { t: 'raketa'; x: number; y: number }
  /** Trutyi a kijelzőre, két játék között, vagy bosszúból, ha már kiesett. A cél a képernyő arányában, 0-1. Csak látvány. */
  | { t: 'trutyi'; x: number; y: number }
  /** Másik alany választása a váróban. */
  | { t: 'choose'; slot: number }
  /** Válasz a pályán. `of`: melyik kérdésre, `n`: hányadik gomb, `at`: mint a `press`-nél. */
  | { t: 'decide'; of: string; n: number; at?: number }
  /** `rev`: a telefonon látható képernyő sorszáma. Ha elmaradt, a szerver újraküldi. */
  | { t: 'ping'; c: number; rev: number }
  | { t: 'latency'; ms: number };

/** Minden, amit a telefon kirajzol. Mindig teljes, így egyetlen üzenet is helyreállítja. */
export interface Turn {
  of: string; round: number; status: 'go' | 'sent' | 'wait' | 'out';
  objectId?: number;
  param: number; duration: number; elapsed: number; saved: number[];
}
/** `me`: ez a telefon a VIP. `name`: a VIP neve, `null`, ha most nincs. `here`: él a kapcsolata. `busy`: a laptopon nyitva a játékválasztó, addig nem indulhat. */
export interface PhoneVip { me: boolean; name: string | null; here: boolean; busy: boolean }
export interface PhoneScreen {
  turn?: Turn;
  screen: Screen;
  /** A szerver szakaszazonosítója. A rev-től eltérően egy új kijelölés vagy belépő nem változtatja meg. */
  phase?: number;
  /** A játékos helye, egyben a választott alany. */
  slot: number;
  /** Mások által elfoglalt alanyok a váróban. */
  taken: number[];
  /** Csak akkor van, ha a telefon éppen irányít. */
  controls: Controls | null;
  ready: boolean;
  /** Ki indíthat. Csak a váróban és a végeredménynél van. */
  vip?: PhoneVip;
  /** A figurán lévő kiegészítő. Csak a váróban van, ott választható. */
  kieg?: Viselt;
  place: number | null;
  gained: number;
  /** A játék elfajzott változata megy. */
  mutacio?: Mutacio;
  /** Most dobhat trutyit a kijelzőre. `bosszu`: kiesett, és közben mások még játszanak. */
  trutyi?: 'kor' | 'bosszu';
  /** A kör utáni orvosi vélemény, illetve a játszma végén az egész estéé. */
  lelet?: string;
  zaro?: Zarojelentes;
  /** Újévi jóslat, csak a játszma végeredményénél. */
  joslat?: { ev: number; text: string };
  /** Csak a pálya képernyőjén van. */
  board: PhoneBoard | null;
}

/** Szerver -> telefon */
export type ToPhone =
  | { t: 'welcome'; slot: number; color: string; name: string }
  | ({ t: 'screen'; rev: number } & PhoneScreen)
  /** Régi oldal maradt nyitva a telefonon. */
  | { t: 'reload'; build: string }
  | { t: 'full' }
  | { t: 'pong'; c: number }
  | { t: 'shown'; seq: number }
  | { t: 'hit' }
  | { t: 'fell' };

/** A játszma beállításai a váróban. */
export interface GameOptions {
  length?: import('./palya.ts').Length;
  /** A korábbi mentések egyetlen kapcsolója. */
  short: boolean;
  excluded?: string[];
  /** Ennyi gépi játékos. `null`: négy főig töltik fel a létszámot. */
  bots: number | null;
  /** 0 könnyű, 1 közepes, 2 nehéz. */
  skill: 0 | 1 | 2;
  /** Milyen gyakran fajzik el egy játék. A 2.0 előtti mentésekben hiányzik, ott `neha`. */
  mutacio?: MutacioGyakran;
}
export const GYAKRAN = ['nincs', 'neha', 'mindig'] as const;
export type MutacioGyakran = (typeof GYAKRAN)[number];
export const DEFAULT_OPTIONS: GameOptions = { length: 'kozepes', short: false, bots: null, skill: 1, mutacio: 'neha' };

/** Kijelző -> szerver */
export type DisplayMsg =
  /** Egy gombnyomás már látszik a képernyőn. */
  | { t: 'shown'; slot: number; seq: number }
  /** Ezt a figurát eltalálta egy rakéta, vagy ő találta el a szerencsemalacot. A telefonja jelez. */
  | { t: 'talalat'; slot: number }
  /** Elindult a visszajátszás, és ennyi mp-ig tart: az ünneplés ennyivel tovább vár. */
  | { t: 'film'; mp: number }
  /** Indítás, illetve továbblépés, képernyőtől függően. */
  | { t: 'next' }
  | { t: 'lobby' }
  /** A váróban állítható. A hibás vagy elkésett beállítást a szerver figyelmen kívül hagyja. */
  | { t: 'choosing'; on: boolean }
  | { t: 'options'; options: GameOptions }
  /** Egyetlen játék kipróbálása. */
  | { t: 'pick'; id: string; finalId?: FinalId; /** Az elfajzott változatát. */ mutans?: boolean };

/** Az összes játék közös, halk hangkészlete. `pont`: pontot ért, `pukk`: kipukkad, `puff`: tompa érkezés vagy ütés, `suhan`: suhanás,
 *  `ki`: valaki kiesett, `tikk`: feszültség, `ding`: gong, csengő, `puki`: trombitaszó hátulról, `ajto`: nehéz ajtó vagy gép mozdul, `hopp`: ugrás,
 *  `dobb`: szívdobbanás, `csipp`: műszer rövid sípja, `loccs`: kifut vagy átcsap a folyadék. */
const KOZOS = ['pont', 'pukk', 'puff', 'suhan', 'ki', 'tikk', 'ding', 'puki', 'ajto', 'hopp', 'dobb', 'csipp', 'loccs'] as const;
/** A Pukivacsora hangjai: itt a hang maga a feladvány, ezért egyik sem maradhat ki, és mind mindig ugyanúgy szól. */
export type PukiHang = `${Sztar}-${Hang}`;
const pukik = (list: readonly Hang[]) => SZTAROK.flatMap((s) => list.map((h): PukiHang => `${s}-${h}`));
/** Az első öt fajta a régi helyén maradt, a 2.0 hangjai a lista végén állnak. */
const PUKIK_REGI = pukik(HANGOK.slice(0, 5)), PUKIK_UJ = pukik(HANGOK.slice(5));
export const PUKIK: readonly PukiHang[] = [...PUKIK_REGI, ...PUKIK_UJ];
/** Egy-egy helyszín saját hangja. `brekeg`: béka, `gong`: a dódzsó nagy gongja, `dorges`: villámcsapás, `duda`: papírtrombita,
 *  `kurt`: csatakürt, `agyu`: ágyúlövés, `ij`: íjhúr pendül, `csatt`: kard csendül, `sugar`: a végső sugár feltöltődik, `bumm`: nagy robbanás, `sarkany`: sárkányüvöltés,
 *  `hadidob`: a csata alatti dobszó, `mutans`: valami bugyogva elfajzik, `cuppan`: trutyi csapódik a képernyőre, `szalag`: a biztonsági kamera visszateker.
 *  A lista végén állnak, mert a hang véletlenje a sorszámból jön: így a régiek egy mintányit sem változnak. */
const HELYI = ['brekeg', 'gong', 'dorges', 'duda', 'mutans', 'cuppan', 'szalag', 'kurt', 'agyu', 'ij', 'csatt', 'sugar', 'bumm', 'sarkany'] as const;
export type Effect = (typeof KOZOS)[number] | PukiHang | (typeof HELYI)[number] | 'hadidob';
export const EFFECTS: readonly Effect[] = [...KOZOS, ...PUKIK_REGI, ...HELYI, ...PUKIK_UJ, 'hadidob'];

/** `boom`, `safe`, `drop`, `deliver`: a minijátékok saját eseményei (robbanás, megúszta, elejtette, leadta). `out`: kiesett. `cue`: csak hang. `slot` -1, ha senkié. */
export type WorldEvent = {
  type: 'jump' | 'land' | 'dash' | 'grab' | 'throw' | 'hit' | 'fell' | 'score' | 'boom' | 'safe' | 'drop' | 'deliver' | 'out' | 'cue';
  slot: number; /** Aki okozta, ha volt ilyen. */ by?: number; /** Ennyi pontot ért. */ points?: number; /** Bármelyik eseményhez adható, a szokásos hang helyett szól. */ cue?: Effect;
};

export interface FigureState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  angle: number;
  /** Az utolsó feldolgozott gombnyomás sorszáma */
  seq: number;
  bot: boolean;
  /** Nem vesz részt a játékban. */
  out: boolean;
  score: number;
  /** Most tért vissza, még védett. */
  safe: boolean;
  air: boolean; stunned: boolean; carrying: boolean;
}
export interface ItemState { x: number; y: number; z: number; vx: number; vz: number; holder: number }
export interface PlayerInfo {
  slot: number; name: string; human: boolean; online: boolean; p95: number | null;
}

/** Egy kör eredménye. Minden tömb hely szerint indexelt, a nem játszóknál a helyezés null. */
export interface RoundResult {
  place: (number | null)[]; score: number[]; gained: number[]; totals: number[];
  /** Akit a képernyő győztesként mutat. Holtversenynél több is lehet. */
  winners: number[];
  /** Orvosi vélemény helyenként. A nem játszóknál és a végeredménynél üres. */
  lelet: string[];
}
export interface MatchInfo {
  screen: Screen; mode: string;
  /** Hányadik kör, 1-től. Egyetlen játék kipróbálásakor `rounds` 0, játszmában -1, mert nincs előre megadva. */
  round: number; rounds: number;
  ready: boolean[];
  /** A VIP helye: telefonról csak ő indíthat játszmát. `null`, ha senki sincs itt. */
  vip: number | null;
  /** Helyenként a viselt kiegészítő. */
  kieg: Viselt[];
  result: RoundResult | null;
  /** A játék elfajzott változata megy (`MUTACIOK`). */
  mutans: boolean;
  /** Ez a döntő (Selejtező). */
  finale: boolean;
  finalId?: FinalId;
  /** A pálya állása. A `board` képernyőn él, de a játszma alatt végig megvan. */
  board: BoardState | null;
  options: GameOptions;
}

/** Szerver -> kijelző */
export type ToDisplay =
  | { t: 'net'; build: string; links: { name: string; url: string }[]; reached: boolean }
  | { t: 'players'; players: PlayerInfo[] }
  | ({ t: 'match' } & MatchInfo)
  | { t: 'raketa'; slot: number; x: number; y: number }
  | { t: 'trutyi'; slot: number; x: number; y: number }
  | {
    t: 'state'; /** A szakaszból hátralévő mp, vagy null, ha nincs időkorlát. */ left: number | null;
    figures: FigureState[]; items: (ItemState | null)[]; events: WorldEvent[]; sweeper: number | null;
    elements: ElementState[]; fx: ElementEvent[]; /** Táblánként 0 ép, 1 repedt, 2 törött, 3 nincs; üres, ha nincs jég. */ ice: string;
    /** A minijáték saját állapota, ha van. */ extra: ExtraState | null;
    /** Mennyire feszült a helyzet, 0-1. Ezt követi a zene. `null`: hirtelen csend, a zene elhallgat. */ tension: number | null;
    /** Visszaszámlálás két menet között: 3, 2, 1, 0 = rajt, előttük 4 = DUPLA!. */ count: number | null;
  };

/** Ha egy telefon új lapon nyílik meg, a régi lap ezzel a kóddal záródik. */
export const CLOSE_REPLACED = 4001;
