import type { Object3D, Vector3 } from 'three';
import type { Blasts, Particles } from '../display/effects.ts';
import type { FigureState, WorldEvent } from '../shared/protocol.ts';

/** Egy modell a `public/models/` mappából, kiterjesztés nélkül. */
export type Load = (name: string) => Promise<Object3D>;

/** Egy figura kirajzolt, már kisimított helye. Ehhez igazodjon minden, amit visz, különben remegne. */
export interface Pose {
  x: number; y: number; z: number; angle: number; shown: boolean;
  /** Maga a figura. A színpad képkockánként beállítja a helyét, irányát, méretét; az `update` utána még elforgathatja, átméretezheti, elrejtheti. */
  node: Object3D;
  /** Ez az animáció menjen a szokásos helyett, amíg vissza nem állítod `null`-ra. */
  clip: Clip | null;
  /** Színes gyűrű a lába körül. Saját színpadon alapból nincs. */
  ring: boolean;
  /** Milyen magasan van alatta a talaj, ahová az árnyéka esik. `null`: nincs árnyék. */
  floor: number | null;
  /** Amit a két kezével fog: a bal és a jobb kéz helye, és hogy mennyire (radián) és merre (x előjele) dől hátra. Képkockánként újra meg kell adni. */
  hold: { points: [Vector3, Vector3]; lean: number; away: number } | null;
}
export type Clip = 'Idle' | 'Run' | 'Dash' | 'Hit' | 'Fall' | 'Win' | 'Jump' | 'Carry'
  /** Összehúzza magát és reszket | lógó fejjel szipog | mutogat és nevet | egyszer integet | dülöngél | egyszeri unaloműző, mindenkinek saját. */
  | 'Fear' | 'Sad' | 'Laugh' | 'Wave' | 'Dizzy' | 'Bored';

/** Képkivágás. A megadott téglalap minden ablakban teljesen látszik, körülötte bármennyi látszhat a háttérből. */
export interface Shot {
  x: number; y: number; z: number; width: number; height: number;
  /** Fokban: 0 szemből, 90 felülről, negatív alulról. */
  pitch: number;
  /** Fokban, a célpont körül: 0 szemből, 45 jobb elölről, -45 bal elölről, 180 hátulról. Ha a játékban kar is van, a szabályok `yaw` mezője ugyanez legyen. */
  yaw?: number;
  /** Kisebb szám laposabb, plakátszerűbb kép. */
  fov: number;
  /**
   * Kirenderelt háttérhez (`diszlet.ts`, `backdrop`): ennyivel nagyobb a kép a biztosan látszó téglalapnál, mint a Blender-jelenet `jatekkamera(tavol=...)` értéke.
   * Ilyenkor a kamera nem mozdulhat, a `shot` játék közben sem változhat, különben elcsúszna a háttér.
   */
  tavol?: number;
}

export interface ViewContext {
  nameOf?: (slot: number) => string;
  poses: readonly Pose[]; figures: readonly FigureState[];
  /** Mp a betöltés óta, illetve az előző képkocka óta. */
  time: number; dt: number;
  particles: Particles; blasts: Blasts;
}

/** Egy minijáték saját kirajzolása. Induláskor minden elkészül, játék közben nem hoz létre semmit. */
export interface View<S = unknown> {
  /** A színpad ezt mutatja és rejti el. Az anyagai a közös minőségi szintekkel együtt váltanak. */
  root: Object3D;
  /** Saját színpadnál kötelező. Játék közben is átírható, a kamera képkockánként követi. */
  shot?: Shot;
  background?: string;
  /** Vetett árnyék. Azokra a hálókra esik, amelyeknek `receiveShadow` be van állítva. Gyenge gépen folt helyettesíti. */
  shadows?: boolean;
  premium?: boolean;
  update(state: S, ctx: ViewContext): void;
  handle?(event: WorldEvent, ctx: ViewContext): void;
  /** Másik játék jön, vagy a próba után most kezdődik az éles kör. */
  reset?(): void;
}
