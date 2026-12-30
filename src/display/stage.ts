import { displayTime } from '../minigames/ora.ts';
import { playerScale } from '../shared/modes.ts';
import {
  AnimationMixer, BoxGeometry, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight,
  LoopOnce, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, RingGeometry, Scene, ShadowMaterial, Shape, ShapeGeometry, SphereGeometry, Vector3, WebGLRenderer, type AnimationAction, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARENAS, BELT_SPEED, type Arena, type ArenaId } from '../game/arenas.ts';
import type { ElementEvent, ElementKind, ElementState } from '../game/elements.ts';
import { contains } from '../game/level.ts';
import type { ExtraState, RulesId } from '../minigames/index.ts';
import type { Clip, Pose, Shot, View as GameView, ViewContext } from '../minigames/view.ts';
import { backdrop, cutout, fixedCamera, OVERSCAN } from '../minigames/diszlet.ts';
import { VIEWS } from '../minigames/views.ts';
import { CSATA, FINALE, MODES, type Mode } from '../shared/modes.ts';
import type { BoardState } from '../shared/palya.ts';
import { COLORS, MAX_PLAYERS, type FigureState, type ItemState, type WorldEvent } from '../shared/protocol.ts';
import { Blasts, flat, IceView, Particles, shield, vignette } from './effects.ts';
import { Props, USED_KINDS } from './props.ts';
import { BOARD_SKY, BoardScene } from './palya.ts';
import { Elet, perem } from './elet.ts';
import { oltoztet } from './kiegeszitok.ts';
import type { Viselt } from '../shared/kiegeszitok.ts';
import { Fogas } from './fogas.ts';
import { Sima } from './sima.ts';

const CLIPS: Clip[] = ['Idle', 'Run', 'Dash', 'Hit', 'Fall', 'Win', 'Jump', 'Carry', 'Fear', 'Sad', 'Laugh', 'Wave', 'Dizzy', 'Bored'];
const ONE_SHOT: Clip[] = ['Dash', 'Hit', 'Jump', 'Wave', 'Bored'];
const INK = '#10201f', ENAMEL = '#edf2ee', WALL = '#a9d6ef';

/** `shelf`: a váró polca. `game`: a pálya, `sign` esetén a felirat fölé tolva. `board`: a Páciens. `winner`: a győztes (holtversenynél mind), az első színében. */
export type View = { kind: 'shelf'; present: boolean[] } | { kind: 'game'; sign: boolean } | { kind: 'board' } | { kind: 'winner'; slots: number[]; /** A többiek, helyezés szerint: lent, jobb oldalt búslakodnak. */ rest: number[] };
export interface Frame {
  figures: FigureState[]; items: (ItemState | null)[]; sweeper: number | null; elements: ElementState[]; ice: string; extra: ExtraState | null;
}

interface Actor {
  root: Group; ring: Mesh; blob: Mesh; shield: Mesh;
  mixer: AnimationMixer;
  /** Mozdulatonként két példány: így ugyanaz a mozdulat is át tud úszni önmagába, ha újraindul. */
  actions: Record<Clip, [AnimationAction, AnimationAction]>;
  /** Mennyire látszik most az egyes mozdulat, és melyik felé tart, milyen gyorsan. */
  suly: Map<AnimationAction, number>; most: AnimationAction; atmenet: number;
  current: Clip;
  /** Eddig tart az egyszeri animáció (Dash, Hit, Win). */
  busyUntil: number;
  /** Becsapódáskor összenyomódik (pozitív), nekilendüléskor megnyúlik (negatív). */
  squash: number;
  /** A kirajzolt és a szerver szerinti hely eltérése. Gyorsan nullára csökken, így irányváltáskor nem ugrik. */
  ox: number; oz: number; lastX: number; lastZ: number; lastVx: number; lastVz: number;
  /** A polcon: milyen magasan van még esés közben, és milyen gyors. */
  drop: number;
  /** Az előző képkockában a levegőben volt-e; mikor jöhet a következő porpamacs, illetve unaloműzés. */
  air: boolean; dust: number; fun: number;
  life: Elet;
  grip: Fogas;
  /** Melyik újévi kiegészítője látsszon. */
  dress: (which: Viselt | null) => void;
}
interface ArenaView {
  root: Object3D; background: string;
  spinning: Object3D[]; bobbing: { node: Object3D; y: number }[];
  belts: { map: Texture; axis: 'x' | 'y'; perUnit: number; speed: number }[];
}
const BACKGROUNDS: Partial<Record<ArenaId, string>> = { labor: '#112721', menza: '#1a1410', huto: '#0a1826' };
const ARENA_FILES: Partial<Record<ArenaId, string>> = { labor: 'arena', menza: 'menza', huto: 'huto' };
/** Csak azt töltjük be, amit valamelyik választható játék használ. */
const PLAYED = [...MODES, CSATA, FINALE];
const USED_ARENAS = (Object.keys(ARENA_FILES) as ArenaId[]).filter((id) => PLAYED.some((m) => m.arena === id));
const SWEEPS = PLAYED.some((m) => m.sweeper);

/** Minőségi szintek: előbb az árnyék egyszerűsödik, aztán a fényszámítás, végül a felbontás. */
const LEVELS = [
  { shadows: true, rich: true, scale: 1 }, { shadows: false, rich: true, scale: 1 }, { shadows: false, rich: false, scale: 1 },
  { shadows: false, rich: false, scale: 0.85 }, { shadows: false, rich: false, scale: 0.7 }, { shadows: false, rich: false, scale: 0.55 },
];
/** A prémium pályák külön egyszerűsödnek, mert a fényük mindig teljes. */
const PREMIUM_LEVELS = [LEVELS[0], LEVELS[1], { ...LEVELS[1], scale: 0.8 }, { ...LEVELS[1], scale: 0.6 }];
/** Ennél több képpontot sosem számolunk: egy 4K-s tévén is elég a 2560x1440. */
const MAX_PIXELS = 2560 * 1440;
/** Próba közben a képernyő felső ekkora része marad a saját színpadnak, alatta a tábla van. */
const SIGN_ROOM = 0.66;
/** Ekkora félmagasság látszik a pálya közepénél, ha a kamera az alaptávolságban van. */
const VISIBLE = Math.hypot(25, 20.5) * Math.tan(19 * Math.PI / 180);

/** A győztes képén ennyi egység fér függőlegesen. */
const winnerTall = (aspect: number) => Math.max(5.6, 5.4 / (0.45 * aspect));

/** Mikor kell megnézni, elég gyors-e a rajzolás: ha két egymás utáni másodpercben is akadozott a játék. */
export class Pace {
  fps = 0;
  /** A legsimább másodperc eddig. Ennyit biztosan tud a kijelző. */
  private best = 0;
  private frames = 0; private since = 0; private last = 0; private slow = 0; private rest = 0;

  /** Minden kirajzolt képkocka után. `null`, amíg nem telt le a másodperc, utána igaz, ha lassú. */
  frame(now: number): boolean | null {
    const pause = now - this.last > 1000; // Betöltés vagy háttérbe tett ablak, nem lassúság: tiszta lappal kezdünk.
    this.last = now;
    if (pause) { this.since = now; this.frames = this.slow = 0; return null; }
    this.frames++;
    if (now - this.since < 1000) return null;
    this.fps = Math.round(this.frames * 1000 / (now - this.since));
    this.best = Math.min(60, Math.max(this.best, this.fps));
    this.since = now;
    this.frames = 0;
    this.slow = this.fps < 54 ? this.slow + 1 : 0;
    if (this.rest > 0) this.rest--;
    return this.slow >= 2 && !this.rest;
  }
  /** Hány ms-tól hibás a rajzolás. Ha ezen a kijelzőn ment már sokkal simábban is, akkor kevesebb is gyanús. */
  get limit(): number { return this.fps < 0.8 * this.best ? 5 : 14; }
  /** Ha nem a rajzolás volt a lassú (például 30 Hz-es a tévé), fél percig nem nézzük újra. */
  settle(helped: boolean): void { this.slow = 0; this.rest = helped ? 0 : 30; }
}

const spot = new Vector3();
/** A polc két sora, három-három figurával. */
const shelfSpot = (slot: number) => ({ x: ((slot % 3) - 1) * 4.4, y: slot < 3 ? 0 : -4.7 });

export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(38, 1, 1, 160);
  private sun = new DirectionalLight('#fff1dc', 2.6);
  private sky = new HemisphereLight('#d8f4ff', '#5cff6a', 0.9);
  /** Ellenfény, hogy a figurák széle elváljon a háttértől. */
  private back = new DirectionalLight('#7dff5a', 1.6);
  private shadowFloors: Partial<Record<ArenaId, Mesh>>;
  private actors: Actor[] = [];
  private arenas: Partial<Record<ArenaId, ArenaView>> = {};
  private ice: IceView | null = null;
  private props!: Props;
  private games = {} as Record<RulesId, GameView>;
  private board!: BoardScene;
  private ctx: ViewContext & { poses: Pose[] };
  private particles = new Particles();
  private blasts = new Blasts();
  private sima = new Sima();
  /** A figurák és a hozzájuk tartozó karikák, foltok, pajzsok. */
  private testek: Object3D[] = [];
  private stars = Array.from({ length: 6 }, () => star());
  private items: { node: Object3D; blob: Mesh }[] = [];
  private arm: Object3D | null = null;
  private armPivot: Object3D | null = null;
  private shelf = new Group();
  private jars: { node: Group; bubbles: Mesh[] }[] = [];
  /** Vízszintesen 1.84, lefelé 1.1 félmagasságnyira ér véget a díszlet. */
  private rim = vignette(1.84 * VISIBLE, 1.1 * VISIBLE, 0.18 * VISIBLE);
  private disc = new Mesh(new CircleGeometry(2.05, 56), new MeshBasicMaterial({ color: ENAMEL, toneMapped: false }));
  private time = 0;
  /** Koppant egy kocka. */
  onknock: (force: number) => void = () => {};
  private view: View = { kind: 'game', sign: false };
  private mode: Mode = MODES[0];
  private ground: Arena | null = ARENAS.labor;
  /** Minden megvilágított anyag gyors párja, és akik viselik. Aki játék közben fest, a háló mostani anyagát fesse. */
  private lit: { rich: MeshStandardMaterial; fast: MeshLambertMaterial; meshes: Mesh[] }[] = [];
  level = 0;
  private pace = new Pace();
  private sized = '';
  private pixel = new Uint8Array(4);
  private told = new Set<string>();

  constructor(readonly canvas: HTMLCanvasElement, fast = false, nameOf?: (slot: number) => string) {
    if (fast) this.level = LEVELS.length - 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: !fast, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = !fast;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(WALL);
    const poses: Pose[] = Array.from({ length: MAX_PLAYERS }, () => ({ x: 0, y: 0, z: 0, angle: 0, shown: false, node: new Object3D(), clip: null, ring: true, floor: 0, hold: null }));
    this.ctx = { nameOf, poses, figures: [], time: 0, dt: 0, particles: this.particles, blasts: this.blasts };

    if (!fast) this.reflections();
    this.scene.environmentIntensity = 0.45;
    // Alvás után a videokártya mindent elfelejt. A three.js a modelleket újra feltölti, de amit mi rajzoltunk, azt nem.
    canvas.addEventListener('webglcontextrestored', () => { if (!fast) this.reflections(); this.renderer.shadowMap.needsUpdate = true; });

    this.sun.position.set(-7, 18, 7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -12; box.right = box.top = 12; box.near = 2; box.far = 40;
    this.back.position.set(8, 5, -14);
    const floor = (g: CircleGeometry | PlaneGeometry) => {
      const m = new Mesh(g, new ShadowMaterial({ opacity: 0.45 }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.035;
      m.receiveShadow = true;
      return m;
    };
    // Jégen nincs vetett árnyék: a lyukak fölött lebegne.
    this.shadowFloors = { labor: floor(new CircleGeometry(10, 48)), menza: floor(new PlaneGeometry(18, 13)) };
    this.disc.position.set(0, 1.25, -2.5);
    this.scene.add(this.sky, this.sun, this.back, this.particles.mesh, this.blasts.root, this.shelf, this.disc, this.rim, ...this.stars.map((s) => s.node));
    for (const f of Object.values(this.shadowFloors)) if (f) this.scene.add(f);
    this.rim.position.z = 0.5;
    this.scene.updateMatrixWorld = shownOnly;
  }

  /** Egy világos szoba tükröződése a figurákon. */
  private reflections(): void {
    const pmrem = new PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
  }

  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const get = async (name: string) => (await loader.loadAsync(`/models/${name}.glb`));
    const [empty, full] = await Promise.all([backdrop('varo', SHELF_SHOT), backdrop('varo-teli', SHELF_SHOT)]);
    this.jars = Array.from({ length: MAX_PLAYERS }, (_, i) => {
      const { x, y } = shelfSpot(i), node = new Group(), bubbles = [0, 1, 2, 3].map(() => new Mesh(BUBBLE, new MeshBasicMaterial({ color: '#f4feff', transparent: true, opacity: 0.75, toneMapped: false })));
      node.add(cutout(full, SHELF_SHOT, x, y, JAR.z, 2.2, i < 3 ? 4.5 : 3.7, 0.4), ...bubbles);
      this.shelf.add(node);
      return { node, bubbles };
    });
    this.shelf.add(empty);
    const ids = USED_ARENAS, items = Math.max(...PLAYED.map((m) => m.items));
    const [arenas, tile, arm, item, kinds, people] = await Promise.all([
      Promise.all(ids.map((id) => get(ARENA_FILES[id]!))), ids.includes('huto') ? get('jegtabla') : null, SWEEPS ? get('kellek/kar') : null, items ? get('targy') : null,
      Promise.all(USED_KINDS.map(async (k): Promise<[ElementKind, Object3D]> => [k, (await get(`kellek/${k}`)).scene])),
      Promise.all(Array.from({ length: MAX_PLAYERS }, (_, i) => get(`alany-${i}`))),
    ]);

    ids.forEach((id, i) => { this.arenas[id] = this.arena(arenas[i].scene, BACKGROUNDS[id]!); this.scene.add(arenas[i].scene); });
    if (tile) {
      tile.scene.traverse(bright);
      this.ice = new IceView(tile.scene);
      this.arenas.huto!.root.add(this.ice.root);
    }
    this.props = new Props(new Map(kinds));
    if (arm) {
      this.arm = arm.scene;
      this.armPivot = arm.scene.getObjectByName('kar') ?? arm.scene;
      this.arm.traverse(shadowed);
      this.scene.add(this.arm);
    }
    item?.scene.traverse(shadowed);
    if (item) this.items = Array.from({ length: items }, () => {
      const node = item.scene.clone(), blob = flat(new CircleGeometry(0.5, 20), '#000000', 0.4, 0.04);
      this.scene.add(node, blob);
      return { node, blob };
    });
    this.props.root.updateMatrixWorld = shownOnly;
    this.scene.add(this.props.root);
    // Fejlesztéshez: `/kijelzo?csak=szem` csak azt az egy játékot tölti be.
    const only = new URLSearchParams(location.search).get('csak');
    const own = (Object.keys(VIEWS) as RulesId[]).filter((id) => PLAYED.some((m) => m.rules === id) && (!only || only === id));
    const model = async (name: string) => (await get(name)).scene;
    const [board, ...views] = await Promise.all([BoardScene.load(get), ...own.map((id) => VIEWS[id](model))]);
    this.board = board;
    board.root.traverse(bright);
    board.onknock = (force) => this.onknock(force);
    // Minden lépésnél fröccsen egy kis zöld trutyi, az utolsónál a játékos színe is.
    board.onstep = (p, slot, last) => { this.particles.burst(p.x, p.y + 0.4, p.z, last ? 14 : 6, '#a8ff4a', last ? 6.5 : 4); if (last) this.particles.burst(p.x, p.y + 0.6, p.z, 12, COLORS[slot], 8); };
    board.onsneeze = (p, dir) => { for (let i = 0; i < 5; i++) this.particles.burst(p.x + dir.x * i * 1.6, p.y + dir.y * i * 1.2, p.z + dir.z * i * 1.6, 7, i % 2 ? '#c8ff6a' : '#8fe03a', 5); };
    this.scene.add(board.root);
    own.forEach((id, i) => { this.games[id] = views[i]; this.scene.add(views[i].root); });

    // Külön mélységanyag a csontos testeknek: a közösnél képkockánként kétszer kellene shadert váltani.
    const bones = new MeshDepthMaterial();
    this.actors = people.map((gltf, i) => {
      const root = new Group();
      root.add(gltf.scene);
      gltf.scene.traverse((o) => { shadowed(o); o.frustumCulled = false; if (o instanceof Mesh) { o.customDepthMaterial = bones; perem(o.material); } });
      const dress = oltoztet(gltf.scene, i);
      dress(this.worn[i] ?? null);
      const mixer = new AnimationMixer(gltf.scene);
      const actions = Object.fromEntries(CLIPS.map((name) => {
        const clip = gltf.animations.find((c) => c.name === name);
        if (!clip) throw new Error(`alany-${i}.glb: hiányzik a(z) ${name} animáció`);
        const pair = [clip, clip.clone()].map((c) => mixer.clipAction(c));
        if (ONE_SHOT.includes(name)) for (const action of pair) { action.setLoop(LoopOnce, 1); action.clampWhenFinished = true; }
        return [name, pair];
      })) as Actor['actions'];
      actions.Idle[0].play();
      mixer.update(i * 0.37); // Ne egyszerre lélegezzenek.
      const ring = flat(new RingGeometry(0.92, 1.1, 32), COLORS[i], 0.95, 0.055);
      const blob = flat(new CircleGeometry(0.9, 24), '#000000', 0.38, 0.045);
      const bubble = shield();
      this.scene.add(root, ring, blob, bubble);
      return { root, ring, blob, shield: bubble, mixer, actions, suly: new Map([[actions.Idle[0], 1]]), most: actions.Idle[0], atmenet: 0.05, current: 'Idle' as Clip, busyUntil: 0, squash: 0, ox: 0, oz: 0, lastX: 0, lastZ: 0, lastVx: 0, lastVz: 0, drop: 9, air: false, dust: 0, fun: 6 + i * 3, life: new Elet(root, gltf.scene), grip: new Fogas(root, gltf.scene), dress };
    });
    this.actors.forEach((a, i) => { this.ctx.poses[i].node = a.root; });
    this.testek = this.actors.flatMap((a) => [a.root, a.ring, a.blob, a.shield]);
    const pairs = new Map<MeshStandardMaterial, Stage['lit'][number]>();
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      const m = o.material;
      let pair = pairs.get(m);
      if (!pair) {
        const fast = new MeshLambertMaterial({
          name: m.name, color: m.color, map: m.map, vertexColors: m.vertexColors, transparent: m.transparent, opacity: m.opacity,
          emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, emissiveMap: m.emissiveMap, side: m.side, depthWrite: m.depthWrite,
        });
        if (Object.hasOwn(m, 'onBeforeCompile') && m.customProgramCacheKey() === 'perem') perem(fast);
        pairs.set(m, pair = { rich: m, fast, meshes: [] });
      }
      pair.meshes.push(o);
    });
    this.lit = [...pairs.values()];
    await this.warmUp();
  }

  /**
   * Minden shader, modell és textúra most kerül a videokártyára, nem az első játékváltáskor vagy szintváltáskor:
   * mindkét anyagsorral egyszer kirajzolunk mindent, azt is, ami rejtve van vagy kilóg a képből.
   */
  private async warmUp(): Promise<void> {
    const was = new Map<Object3D, [boolean, boolean]>();
    this.scene.traverse((o) => { was.set(o, [o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    // Betöltés közben minden modell egyszerre látszik. A feltöltéshez elég egy apró kép.
    this.renderer.setSize(4, 4, false);
    this.sized = '';
    for (const level of this.lowest ? [this.level] : [2, 0]) {
      this.wear(level);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.render(this.scene, this.camera);
    }
    for (const [o, [visible, culled]] of was) { o.visible = visible; o.frustumCulled = culled; }
    this.show({ kind: 'shelf', present: [] });
  }

  private arena(root: Object3D, background: string): ArenaView {
    const view: ArenaView = { root, background, spinning: [], bobbing: [], belts: [] };
    root.traverse((o) => {
      bright(o);
      if (o.name.startsWith('spin_')) view.spinning.push(o);
      if (o.name.startsWith('bob_')) view.bobbing.push({ node: o, y: o.position.y });
      if (o instanceof Mesh && o.name.startsWith('belt_') && o.material.map) view.belts.push(beltOf(o, o.name === 'belt_a' ? BELT_SPEED : -BELT_SPEED));
    });
    return view;
  }

  /** A prémium kör saját minősége nem állítja át a többi játék automatikus szintjét. */
  private fine = 0;
  private get premium(): boolean {
    return this.view.kind === 'game' && !!this.own?.premium;
  }
  private get quality() { return this.premium ? PREMIUM_LEVELS[this.fine] : LEVELS[this.level]; }

  get lowest(): boolean { return this.premium ? this.fine >= PREMIUM_LEVELS.length - 1 : this.level >= LEVELS.length - 1; }
  get description(): string { const l = this.quality; return `${this.pace.fps} FPS | ${Math.round(l.scale * 100)}%${l.shadows ? ' + árnyék' : l.rich ? '' : ' (gyors)'}`; }

  setLevel(level: number): void {
    this.level = Math.min(level, LEVELS.length - 1);
    this.wear(this.level);
    this.show(this.view);
  }
  private wear(level: number): void {
    for (const l of this.lit) for (const m of l.meshes) m.material = LEVELS[level].rich ? l.rich : l.fast;
    this.board?.reszletes(LEVELS[level].rich);
  }

  /** Minden kép után hívandó: ha tartósan lassú, egyszerűsít. Igaz, ha letelt egy másodperc, és friss a `description`. */
  keepUp(now: number): boolean {
    const slow = this.pace.frame(now);
    if (slow) this.pace.settle(this.lighten());
    return slow !== null;
  }
  /** Annyit egyszerűsít, amennyi kell. Hamis, ha nem a rajzoláson múlik, ekkor nem nyúl semmihez. */
  private lighten(): boolean {
    if (this.lowest) return false;
    let ms = this.cost();
    if (ms < this.pace.limit) return false;
    do {
      const step = ms > 30 ? 2 : 1;
      if (this.premium) { this.fine = Math.min(this.fine + step, PREMIUM_LEVELS.length - 1); this.show(this.view); } else this.setLevel(this.level + step);
      if (this.lowest) break;
      ms = this.cost();
    } while (ms > 14);
    return true;
  }
  /** Egy kép valódi ideje ms-ban. A visszaolvasás megvárja a videokártyát; az első rajzolás az átméretezés, az nem számít. */
  private cost(): number {
    const gl = this.renderer.getContext();
    let from = 0;
    for (let i = 0; i < 3; i++) {
      if (i === 1) from = performance.now();
      this.renderer.render(this.scene, this.camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
    }
    return (performance.now() - from) / 2;
  }

  gameView(id: RulesId): GameView | undefined { return this.games[id]; }

  /** Csak a helyi nézetet cseréli. Folyamatban lévő körnél az állapot változatlan. */
  replaceView(id: RulesId, next: GameView): void {
    const current = this.games[id];
    if (current === next) return;
    if (current) this.scene.remove(current.root);
    this.games[id] = next;
    this.scene.add(next.root);
    next.reset?.();
    this.show(this.view);
  }

  setMode(mode: Mode): void {
    this.mode = mode;
    this.ground = mode.arena && ARENAS[mode.arena];
    this.props.setMode(mode);
    for (const a of this.actors) (a.blob.material as MeshBasicMaterial).opacity = this.own ? 0.2 : 0.38;
    for (const p of this.ctx.poses) { p.clip = null; p.ring = !this.own; p.floor = 0; }
    for (const a of this.actors) a.root.rotation.set(0, a.root.rotation.y, 0, 'XYZ');
    this.sima.tiszta(); this.elozoShot = null;
    if (mode.rules) this.games[mode.rules]?.reset?.();
    this.show(this.view);
  }

  private worn: readonly Viselt[] = [];
  /** Kin melyik kiegészítő van. A darabok betöltéskor elkészültek, itt csak a láthatóságuk vált. */
  dress(worn: readonly Viselt[]): void { this.worn = worn; this.actors.forEach((a, i) => a.dress(worn[i] ?? null)); }

  show(view: View): void {
    if (view.kind === 'shelf') {
      const before = this.view.kind === 'shelf' ? this.view.present : [];
      view.present.forEach((on, i) => { if (on && !before[i] && this.actors[i]) { this.actors[i].drop = 1; this.particles.burst(shelfSpot(i).x, shelfSpot(i).y + JAR.top, JAR.z, 16, '#d9f7ff', 5); } });
    }
    if (view.kind === 'board' && this.view.kind !== 'board') this.board.open();
    if (view.kind !== this.view.kind) this.sima.tiszta();
    if (view.kind !== this.view.kind) for (const a of this.actors) { a.busyUntil = 0; a.squash = 0; a.root.rotation.x = a.root.rotation.z = 0; }
    this.view = view;
    this.wear(this.premium ? 0 : this.level);
    const game = view.kind === 'game', table = view.kind === 'board';
    for (const [id, a] of Object.entries(this.arenas)) a.root.visible = game && id === this.mode.arena;
    for (const [id, f] of Object.entries(this.shadowFloors)) if (f) f.visible = game && id === this.mode.arena && this.quality.shadows && this.renderer.shadowMap.enabled;
    if (this.props) { this.props.root.visible = game; if (this.arm) this.arm.visible = game && !!this.mode.sweeper; }
    for (const [id, g] of Object.entries(this.games)) g.root.visible = game && id === this.mode.rules;
    for (const it of this.items) it.node.visible = it.blob.visible = false;
    if (this.board) this.board.root.visible = table;
    this.shelf.visible = view.kind === 'shelf';
    this.disc.visible = view.kind === 'winner';
    // Ahol nincs, ami az árnyékot mutassa, ott nem is számoljuk.
    this.renderer.shadowMap.autoUpdate = game && this.quality.shadows && this.renderer.shadowMap.enabled && (this.own ? !!this.own.shadows : !!this.mode.arena && !!this.shadowFloors[this.mode.arena]);
    this.sun.shadow.intensity = this.renderer.shadowMap.autoUpdate ? 1 : 0; // Különben az utolsó árnyékok odaégnének.
    // A közös pályákon a reaktorlé zöldje világít vissza, saját színpadon semleges a fény.
    this.sky.groundColor.set(table || (game && this.own) ? '#b9aea0' : '#5cff6a');
    // Az olcsóbb anyag nem tükröz, a gyors indításnál pedig tükröződő szoba sincs: a hiányzó szórt fényt az ég pótolja, különben sötét és szürke lenne a kép.
    this.sky.intensity = game && this.own && (!LEVELS[this.premium ? 0 : this.level].rich || !this.scene.environment) ? 2.5 : 0.9;
    // A táblán a vihar kékje világít hátulról: a bábuk körvonala elválik a testtől.
    this.back.color.set(table ? '#8fc4ff' : game && this.own ? '#ffffff' : '#7dff5a');
    this.back.intensity = table ? 2.6 : 1.6;
    (this.scene.background as Color).set(game ? this.own?.background ?? (this.mode.arena && this.arenas[this.mode.arena]?.background) ?? WALL : view.kind === 'winner' ? COLORS[view.slots[0]] : view.kind === 'board' ? BOARD_SKY : WALL);
    this.resize();
  }

  /** A mostani játék saját színpada, ha van. */
  private get own(): GameView | null { const g = this.mode.rules && this.games[this.mode.rules]; return g?.shot ? g : null; }

  /** Olyan messziről nézünk, hogy a kivágás teljesen elférjen. A próbán a tábla fölötti részben. */
  private frameShot(shot: Shot, sign: boolean): void {
    const cam = this.camera, room = sign ? SIGN_ROOM : 1, tan = Math.tan(shot.fov * Math.PI / 360), pitch = shot.pitch * Math.PI / 180, yaw = (shot.yaw ?? 0) * Math.PI / 180;
    const need = Math.max(shot.height / room, shot.width / cam.aspect);
    let far = need / (2 * tan);
    cam.fov = shot.fov;
    if (shot.tavol) {
      // Kirenderelt háttér előtt a kamera egy helyben áll, csak a látószöge igazodik az ablakhoz, amíg a háttér széle engedi.
      const base = fixedCamera(shot), tall = Math.min(Math.max(need, base.tall), base.tall * OVERSCAN * 16 / 9 / cam.aspect);
      far = base.far;
      cam.fov = 2 * Math.atan(tall / (2 * far)) * 180 / Math.PI;
    }
    cam.position.set(shot.x + far * Math.cos(pitch) * Math.sin(yaw), shot.y + far * Math.sin(pitch), shot.z + far * Math.cos(pitch) * Math.cos(yaw));
    cam.up.set(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw)); // Pontosan felülről is értelmes, merre van a kép teteje.
    cam.lookAt(shot.x, shot.y, shot.z);
    cam.up.set(0, 1, 0);
    cam.far = far + 160;
    cam.setViewOffset(innerWidth, innerHeight, 0, (1 - room) / 2 * innerHeight, innerWidth, innerHeight);
    cam.updateMatrixWorld();
  }

  private aim(): void {
    const { center } = this.board, shot=this.board.chambers.shot??this.board.shot;
    this.frameShot(shot, false);
    this.camera.setViewOffset(innerWidth, innerHeight, (0.5 - center.x) * innerWidth, (0.5 - center.y) * innerHeight, innerWidth, innerHeight);
    this.camera.updateMatrixWorld();
  }

  resize(): void {
    const w = innerWidth, h = innerHeight, cam = this.camera, view = this.view;
    // A méret beállítása letörli a képet, ezért csak akkor, ha tényleg változott.
    const scale = this.quality.scale * Math.min(1, Math.sqrt(MAX_PIXELS / (w * h))), key = `${w}x${h}@${scale}`;
    if (key !== this.sized) { this.sized = key; this.renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false); }
    cam.aspect = w / h;
    cam.far = 160;
    const shot = view.kind === 'game' && this.own?.shot;
    if (view.kind === 'shelf') { this.rim.visible = false; this.frameShot(SHELF_SHOT, false); return; }
    if (view.kind === 'board') { this.rim.visible = false; if (this.board) this.aim(); return; }
    if (shot) { this.rim.visible = false; this.frameShot(shot, view.sign); return; }
    // Hová kerüljön a világ közepe a képernyőn (0-1).
    let cx = 0.5, cy = 0.5;
    if (view.kind === 'game') {
      // Keskenyebb ablakban távolabbról nézünk, hogy a teljes pálya elférjen.
      const far = Math.max(1, 1.5 / cam.aspect) * (view.sign ? 1.16 : 1.04);
      cam.fov = 38;
      cam.position.set(0, 25 * far, 21 * far);
      cam.lookAt(0, 0, 0.5);
      cy = view.sign ? 0.35 : 0.53;
    } else {
      cam.fov = 20;
      const tall = winnerTall(cam.aspect);
      cam.position.set(0, 2.2, tall / (2 * Math.tan(Math.PI / 18)));
      cam.lookAt(0, 1.2, 0);
      cx = 0.25; cy = 0.4;
    }
    // A próba távolabbi, illetve a szélesvásznú ablak nézetében látszana a díszlet széle.
    this.rim.visible = view.kind === 'game' && (view.sign || cam.aspect > 1.8);
    this.rim.quaternion.copy(cam.quaternion);
    this.rim.material.color.copy(this.scene.background as Color);
    cam.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h);
    cam.updateMatrixWorld();
  }

  handle(events: WorldEvent[], fx: ElementEvent[], state: FigureState[]): void {
    const own = this.mode.rules && this.games[this.mode.rules];
    if (own?.handle) try { for (const e of events) own.handle(e, this.ctx); } catch (e) { this.tell(e); }
    for (const e of events) {
      const a = this.actors[e.slot], s = state[e.slot];
      if (!a || !s) continue;
      if (e.type === 'dash') { this.once(a, 'Dash', 0.3); a.squash = -0.22; }
      else if (e.type === 'land') a.squash = 0.18;
      else if (e.type === 'hit') {
        this.once(a, 'Hit', 0.45);
        a.squash = 0.4;
        const by = e.by === undefined ? undefined : state[e.by];
        if (by && this.actors[e.by!]) this.actors[e.by!].squash = 0.25;
        // A csillag a becsapódás pontján mutatja, ki kit talált el.
        const near = by && Math.hypot(by.x - s.x, by.z - s.z) < 3;
        this.stars[this.nextStar++ % this.stars.length].pop(near ? (s.x + by.x) / 2 : s.x, (near ? (s.y + by.y) / 2 : s.y) + 1.5, near ? (s.z + by.z) / 2 : s.z);
      } else if (e.type === 'fell' && !own?.shot) this.particles.burst(s.x, 0, s.z, 16, this.mode.arena === 'huto' ? '#cfeaff' : '#9dff3c', 8);
      else if (e.type === 'score' && !s.stunned) this.once(a, 'Win', 0.7);
    }
    for (const e of fx) {
      if (e.type === 'boom') {
        this.blasts.add(e.x, e.z, e.kind === 'akna' ? 2.6 : 4);
        this.particles.burst(e.x, 0.6, e.z, 26, '#ffb12e', 13);
        this.particles.burst(e.x, 0.6, e.z, 12, '#3a3f42', 9);
      } else if (e.type === 'launch' && e.kind === 'rugo') this.particles.burst(e.x, 0.2, e.z, 8, '#c8f04a', 5);
      else if (e.type === 'hit' && e.kind === 'fureszlap') this.particles.burst(e.x, 0.6, e.z, 10, '#ffe08a', 8);
    }
  }
  private nextStar = 0;

  /** Újrarajzolja a mostani képet: a váltás előtt így lehet lefényképezni. */
  ujra(): void { try { this.renderer.render(this.scene, this.camera); } catch (e) { this.tell(e); } }
  /** Ugyanabban a játékban máshová vágott a kamera. */
  onvagas = () => {};
  private elozoShot: Shot | null = null;
  private vagas(shot: Shot): void {
    const e = this.elozoShot;
    if (e && this.mode.id !== 'csata' && Math.hypot(shot.x - e.x, shot.y - e.y, shot.z - e.z) + 40 * Math.abs(Math.log(shot.width / e.width)) + 0.3 * Math.abs(shot.pitch - e.pitch) > 5) { this.onvagas(); this.sima.tiszta(); }
    this.elozoShot = { ...shot };
  }

  /** Egy képkocka. Az `ahead` rövid előrebecslés, így nem kell puffereléssel késleltetni. `fresh`: most jött új állapot. */
  render(frame: Frame, ahead: number, fresh: boolean, dt: number): void {
    this.time += dt;
    // Egy hibás elem miatt nem állhat meg a kép: a többi akkor is mozog és kirajzolódik.
    try {
      if (this.view.kind === 'game') this.game(frame, ahead, fresh, dt);
      else if (this.view.kind === 'board') this.table(dt);
      else if (this.view.kind === 'shelf') this.lineup(this.view.present, dt);
      else this.winner(this.view.slots, this.view.rest, dt);
    } catch (e) { this.tell(e); }
    try {
      this.particles.update(dt);
      this.blasts.update(dt);
      for (const s of this.stars) s.update(dt, this.camera);
      this.renderer.render(this.scene, this.camera);
    } catch (e) { this.tell(e); }
  }
  /** Ugyanazt a hibát csak egyszer írjuk ki, különben másodpercenként hatvanszor jönne. */
  private tell(e: unknown): void {
    if (this.told.has(String(e))) return;
    this.told.add(String(e));
    console.error(e);
  }

  private lineup(present: boolean[], dt: number): void {
    this.actors.forEach((a, i) => {
      const on = !!present[i], spot = shelfSpot(i);
      a.root.visible = on;
      a.ring.visible = a.shield.visible = false;
      a.blob.visible = on && a.drop === 0;
      this.bubble(i, !on);
      if (!on) return;
      if (a.drop > 0) {
        a.drop = Math.max(0, a.drop - dt / HOP);
        if (a.drop === 0) { a.squash = 0.45; this.once(a, 'Wave', 1.7); a.fun = this.time + 6 + Math.random() * 6; this.particles.burst(spot.x, spot.y + 0.1, 0.4, 14, COLORS[i], 5); }
      } else this.idle(a);
      if (this.time >= a.busyUntil) this.play(a, a.drop > 0 ? 'Fall' : 'Idle');
      // Az üveg szájától ívben a polcra.
      const t = a.drop;
      a.root.position.set(spot.x, spot.y + JAR.top * t + 5.2 * t * (1 - t), JAR.z * t);
      a.root.rotation.y = 0;
      a.blob.position.set(spot.x, spot.y + 0.02, 0);
      this.pose(a, dt);
    });
  }

  /** Várakozás közben néha csinál valamit, mindenki a maga módján. */
  private idle(a: Actor): void {
    if (this.time < a.fun || this.time < a.busyUntil || a.current !== 'Idle') return;
    const wave = Math.random() < 0.3;
    this.once(a, wave ? 'Wave' : 'Bored', wave ? 1.3 : 2.9);
    a.fun = this.time + 7 + Math.random() * 9;
  }

  /** A gazdátlan alany az üvegében úszik, körülötte buborékok. */
  private bubble(slot: number, full: boolean): void {
    const jar = this.jars[slot], spot = shelfSpot(slot);
    if (!jar) return;
    jar.node.visible = full;
    if (full) jar.bubbles.forEach((b, n) => {
      const t = (this.time * (0.22 + n * 0.035) + slot * 0.37 + n * 0.61) % 1;
      b.position.set(spot.x + (n % 2 ? 1 : -1) * (0.82 + 0.1 * (n >> 1)) + Math.sin(t * 9 + n) * 0.05, spot.y + 0.35 + t * 1.95, JAR.z + 0.9);
      b.scale.setScalar((0.045 + 0.014 * n) * Math.min(1, t * 6, (1 - t) * 12));
    });
  }

  /** A pálya új állása. Az első hívás előtt a nézet már `board` legyen. */
  setBoard(state: BoardState): void { this.board.set(state); }
  /** Ennyi van hátra a tábla mostani szakaszából a szerver szerint. */
  boardClock(left: number | null): void { this.board.sync(left); }
  get aperture() { return this.view.kind === 'board' ? this.board.chambers.iris : 0; }
  private table(dt: number): void {
    this.board.update(dt, this.time);
    this.aim();
    this.board.dice.anchor(this.camera);
    this.actors.forEach((a, i) => {
      const s = this.board.visibleSeats[i];
      a.root.visible = s.shown;
      a.ring.visible = a.shield.visible = a.blob.visible = false;
      if (!s.shown) return;
      if (s.bump) { a.squash = s.bump; s.bump = 0; }
      if (s.clip !== 'Idle') { a.busyUntil = 0; this.play(a, s.clip); } else { if (this.time >= a.busyUntil) this.play(a, 'Idle'); this.idle(a); }
      a.root.position.set(s.x, s.y, s.z);
      a.root.rotation.set(0, s.angle, s.tilt);
      this.pose(a, dt);
      a.root.scale.multiplyScalar(s.scale);
    });
  }

  private winner(slots: number[], rest: number[], dt: number): void {
    const n = slots.length, size = n === 1 ? 1 : n === 2 ? 0.72 : n === 3 ? 0.54 : 0.46;
    this.actors.forEach((a, i) => {
      const at = slots.indexOf(i);
      a.root.visible = at >= 0;
      a.ring.visible = a.shield.visible = a.blob.visible = false;
      const sad = rest.indexOf(i);
      if (at < 0 && sad >= 0) {
        // A sötét sáv tetején állnak, a képernyő jobb széléhez igazítva.
        const tall = winnerTall(this.camera.aspect), right = 0.75 * tall * this.camera.aspect;
        a.root.visible = true;
        a.root.position.set(right - 0.8 - (rest.length - 1 - sad) * 0.88, 1.2 - 0.333 * tall, 0);
        a.root.rotation.set(0, -0.35, 0);
        if (this.time >= a.busyUntil) this.play(a, sad === rest.length - 1 || i % 2 ? 'Sad' : 'Laugh');
        this.pose(a, dt);
        a.root.scale.multiplyScalar(0.46);
        return;
      }
      if (at < 0) return;
      // Négytől két sorban állnak.
      const row = n > 3 ? at % 2 : 0, col = n > 3 ? at >> 1 : at, cols = n > 3 ? Math.ceil((n - row) / 2) : n;
      a.root.position.set((col - (cols - 1) / 2) * (n === 3 ? 2 : 2.7) * size, n > 3 ? row * 1.25 : (1 - size) * 1.1, n > 3 ? -row * 0.8 : 0);
      a.root.rotation.y = 0.12;
      if (this.time >= a.busyUntil) this.play(a, 'Win');
      this.pose(a, dt);
      a.root.scale.multiplyScalar(size);
    });
  }

  private game({ figures, items, sweeper, elements, ice, extra }: Frame, ahead: number, fresh: boolean, dt: number): void {
    this.sima.vissza();
    const size = playerScale(this.mode.id, figures.filter(f => !f.out).length);
    const arena = this.mode.arena && this.arenas[this.mode.arena], shadows = this.quality.shadows && this.renderer.shadowMap.enabled && (this.own ? !!this.own.shadows : this.mode.arena !== 'huto');
    if (ice && this.ice) for (const t of this.ice.update(ice, this.time, dt)) this.particles.burst(t.x, 0, t.z, 8, '#cfeaff', 5);

    for (let i = 0; i < figures.length; i++) {
      const s = figures[i], a = this.actors[i], p = this.ctx.poses[i];
      if (!a) continue;
      a.root.visible = !s.out;
      if (s.out) { a.ring.visible = a.blob.visible = a.shield.visible = false; continue; }
      const speed = Math.hypot(s.vx, s.vz), x = s.x + s.vx * ahead, z = s.z + s.vz * ahead;
      if (fresh) {
        a.ox = a.lastX + a.lastVx * dt - x;
        a.oz = a.lastZ + a.lastVz * dt - z;
        if (Math.hypot(a.ox, a.oz) > 2) a.ox = a.oz = 0; // Áthelyezték, nem mozgott.
      }
      const keep = Math.exp(-45 * dt);
      a.ox *= keep; a.oz *= keep;
      a.lastX = x + a.ox; a.lastZ = z + a.oz; a.lastVx = s.vx; a.lastVz = s.vz;
      a.root.position.set(a.lastX, s.y, a.lastZ);
      const turn = Math.atan2(Math.sin(s.angle - a.root.rotation.y), Math.cos(s.angle - a.root.rotation.y));
      a.root.rotation.y += turn * (1 - Math.exp(-25 * dt));
      const falling = !!this.mode.arena && s.y < -0.4, grounded = !falling && p.floor !== null && this.solid(a.lastX, a.lastZ);
      if (p.clip) { if (this.time >= a.busyUntil) this.play(a, p.clip); }
      else if (falling) this.play(a, 'Fall');
      else if (this.time >= a.busyUntil) this.play(a, s.stunned ? 'Dizzy' : s.carrying ? 'Carry' : s.air ? 'Jump' : speed > 0.8 ? 'Run' : 'Idle');
      // Földet éréskor rugózik egyet, és port ver, futás közben apró pamacsok maradnak utána.
      if (a.air && !s.air && p.floor !== null && !falling) { a.squash = Math.max(a.squash, 0.2); if (!s.out) this.particles.dust(a.lastX, p.floor, a.lastZ, 5, 2.4); }
      a.air = s.air;
      if (!s.air && speed > 4 && p.floor !== null && !falling && this.time > a.dust) { a.dust = this.time + 0.16; this.particles.dust(a.lastX - s.vx * 0.07, p.floor, a.lastZ - s.vz * 0.07, 1, 0.7); }
      for (const r of a.actions.Run) r.timeScale = this.mode.id === 'kerek' ? 1.52 : Math.min(1.8, Math.max(0.6, speed / 6));
      for (const r of a.actions.Carry) r.timeScale = Math.min(1.8, speed / 5);
      this.pose(a, dt);
      a.ring.scale.setScalar(size); a.blob.scale.setScalar(size); a.shield.scale.setScalar(size);
      a.ring.position.set(a.lastX, (p.floor ?? 0) + 0.055, a.lastZ);
      a.blob.position.set(a.lastX, (p.floor ?? 0) + 0.045, a.lastZ);
      a.ring.visible = grounded && p.ring;
      a.blob.visible = grounded && !shadows;
      a.shield.visible = s.safe && !falling;
      a.shield.position.set(a.lastX, s.y + 1.2 * size, a.lastZ);
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], s = items[i];
      it.node.visible = it.blob.visible = !!s;
      if (!s) continue;
      const holder = this.actors[s.holder];
      // Kézben a már kisimított figurához igazodik, különben remegne a fej fölött.
      const x = holder ? holder.lastX : s.x + s.vx * ahead, z = holder ? holder.lastZ : s.z + s.vz * ahead;
      it.node.position.set(x, s.y, z);
      if (!holder) { it.node.rotation.x += s.vz * dt * 1.6; it.node.rotation.z -= s.vx * dt * 1.6; } else it.node.rotation.set(0, figures[s.holder]?.angle ?? 0, 0);
      it.blob.visible = s.y > 0 && this.solid(x, z);
      it.blob.position.set(x, 0.04, z);
    }
    if (sweeper !== null && this.armPivot) this.armPivot.rotation.y = sweeper;
    this.props.update(elements, this.time, dt, this.particles);
    if (arena) {
      for (const o of arena.spinning) o.rotation.y += dt * 0.8;
      for (let i = 0; i < arena.bobbing.length; i++) arena.bobbing[i].node.position.y = arena.bobbing[i].y + Math.sin(this.time * 1.4 + i * 2) * 0.18;
      for (const b of arena.belts) b.map.offset[b.axis] = (b.map.offset[b.axis] - b.speed * b.perUnit * dt) % 1;
    }
    if (extra && extra.kind === this.mode.rules) {
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i], p = this.ctx.poses[i];
        p.x = a.lastX; p.y = a.root.position.y; p.z = a.lastZ; p.angle = a.root.rotation.y; p.shown = a.root.visible; p.hold = null;
      }
      this.ctx.figures = figures; this.ctx.time = this.time; this.ctx.dt = dt;
      const g = this.games[extra.kind];
      if (!g) return;
      g.update(displayTime(extra, ahead), this.ctx);
      if (size !== 1) for (const a of this.actors) a.root.scale.multiplyScalar(size);
      if (g.shot && this.view.kind === 'game') { this.vagas(g.shot); this.frameShot(g.shot, this.view.sign); }
      this.sima.simit([g.root, ...this.testek], this.camera, dt);
      this.ctx.poses.forEach((p, i) => { this.actors[i]?.grip.fog(p.node.visible ? p.hold : null, dt); });
    }
  }

  /** Van-e itt padló? A gyűrű és az árnyék csak arra rajzolható. */
  private solid(x: number, z: number): boolean {
    if (this.mode.arena === 'huto') return !!this.ice?.solidAt(x, z);
    if (!this.ground) return true;
    for (const b of this.ground.blocks) if (contains(b, x, z)) return true;
    return false;
  }

  private pose(a: Actor, dt: number): void {
    a.squash = a.life.spring(a.squash, dt);
    a.root.scale.set(1 + a.squash * 0.45, 1 - a.squash * 0.7, 1 + a.squash * 0.45);
    a.grip.before();
    a.life.before();
    this.atuszik(a, dt);
    a.mixer.update(dt);
    a.life.after(dt);
  }

  /** Egy hely képernyő-koordinátája képpontban: a figura feje fölött, illetve a polcon a cédula helye. */
  project(slot: number, what: 'head' | 'body' | 'shelf', out: Vector3): Vector3 | null {
    if (what !== 'shelf') {
      const a = this.actors[slot];
      if (!a || (what === 'head' ? a.root.position.y < -3 : !a.root.visible)) return null;
      out.copy(a.root.position);
      if (what === 'head') out.y = Math.max(0, out.y) + 3; else out.y += 1;
    } else {
      const s = shelfSpot(slot);
      out.set(s.x, s.y - 0.42, SHELF_FRONT);
    }
    out.project(this.camera);
    return out.set((out.x + 1) / 2 * innerWidth, (1 - out.y) / 2 * innerHeight, 0);
  }

  /** Rakéta robbant a képernyő e pontján, a váróban vagy a végeredménynél. Akit eltalált, megszédül, és kormot köp. A helyét adja vissza, vagy -1-et. */
  struck(x: number, y: number): number {
    if (this.view.kind !== 'winner' && this.view.kind !== 'shelf') return -1;
    let best = -1, near = 1;
    this.actors.forEach((a, i) => {
      if (!a.root.visible) return;
      const { x: px, y: py, z: pz } = a.root.position, tall = 2.3 * a.root.scale.y;
      const at = (h: number) => { spot.set(px, py + h, pz).project(this.camera); return [(spot.x + 1) / 2 * innerWidth, (1 - spot.y) / 2 * innerHeight]; };
      const [cx, cy] = at(tall / 2), [, top] = at(tall), far = Math.hypot(x - cx, y - cy) / ((cy - top) * 1.15);
      if (far < near) { near = far; best = i; }
    });
    if (best < 0) return -1;
    const a = this.actors[best], { x: px, y: py, z: pz } = a.root.position, size = a.root.scale.y;
    this.once(a, 'Hit', 0.45);
    a.squash = 0.4;
    this.particles.burst(px, py + 1.2 * size, pz + 0.6, 12, '#2b2f33', 5 * size);
    this.stars[this.nextStar++ % this.stars.length].pop(px, py + 1.6 * size, pz + 0.8);
    return best;
  }

  /** Egy figura feje a pályán, képpontban. */
  boardHead(slot: number): { x: number; y: number } {
    spot.copy(this.board.head(slot)).project(this.camera);
    return { x: (spot.x + 1) / 2 * innerWidth, y: (1 - spot.y) / 2 * innerHeight };
  }

  private once(a: Actor, clip: Clip, seconds: number): void {
    a.busyUntil = this.time + seconds;
    this.play(a, clip, true);
  }

  private play(a: Actor, clip: Clip, restart = false): void {
    if (a.current === clip && !restart) return;
    const [x, y] = a.actions[clip], to = a.most === x || (a.suly.get(x) ?? 0) > (a.suly.get(y) ?? 0) ? y : x;
    to.reset().play();
    a.suly.set(to, 0);
    a.most = to;
    a.atmenet = clip === 'Hit' || clip === 'Dash' ? 0.028 : clip === 'Jump' || clip === 'Fall' ? 0.045 : 0.07;
    a.current = clip;
  }
  /** Átúszás: minden mozdulat onnan halkul el, ahol épp tart, így félbeszakítva sem ugrik a test. */
  private atuszik(a: Actor, dt: number): void {
    const k = 1 - Math.exp(-dt / a.atmenet);
    let mind = 0;
    for (const [action, w] of a.suly) {
      const uj = action === a.most ? w + (1 - w) * k : w * (1 - k);
      if (action !== a.most && uj < 0.01) { action.stop(); a.suly.delete(action); } else { a.suly.set(action, uj); mind += uj; }
    }
    for (const [action, w] of a.suly) action.setEffectiveWeight(w / mind);
  }
}

/** Az elrejtett részek (másik pálya, tartalék kellékek) mátrixait nem számolja újra. Csak az origóban álló gyökerekre jó. */
function shownOnly(this: Object3D, force?: boolean): void {
  for (let i = 0; i < this.children.length; i++) if (this.children[i].visible) this.children[i].updateMatrixWorld(force);
}
function shadowed(o: Object3D): void { if (o instanceof Mesh) o.castShadow = true; }
/** A bevilágítás bele van sütve, a tónusleképezés csak elszürkítené. */
function bright(o: Object3D): void { if (o instanceof Mesh && o.material instanceof MeshBasicMaterial) o.material.toneMapped = false; }

/** A váró polcának eleje: itt lógnak a névcédulák. */
const SHELF_FRONT = 1.7;
/** A befőttesüvegek mélysége és a szájuk magassága (varo.py), és ennyi idő alatt ér le, aki kiugrik. */
const JAR = { z: -2.3, top: 2.2 }, HOP = 0.6, BUBBLE = new SphereGeometry(1, 10, 8);
/** A váró képe, art/labor/varo.py. A bal oldalt a QR-tábla takarja. */
const SHELF_SHOT: Shot = { x: -4.9, y: -0.8, z: 0, width: 24.7, height: 13.9, pitch: 7, fov: 20, tavol: 1 };

/** Hány textúraismétlés jut egy egységre a szalag mentén, és melyik tengelyen. A modellből mérjük ki. */
function beltOf(mesh: Mesh, speed: number): ArenaView['belts'][number] {
  const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv');
  let xx = 0, xu = 0, xv = 0, mx = 0, mu = 0, mv = 0;
  const n = pos.count;
  for (let i = 0; i < n; i++) { mx += pos.getX(i) / n; mu += uv.getX(i) / n; mv += uv.getY(i) / n; }
  for (let i = 0; i < n; i++) { const d = pos.getX(i) - mx; xx += d * d; xu += d * (uv.getX(i) - mu); xv += d * (uv.getY(i) - mv); }
  const u = xu / xx, v = xv / xx;
  return { map: (mesh.material as MeshBasicMaterial).map!, axis: Math.abs(u) >= Math.abs(v) ? 'x' : 'y', perUnit: Math.abs(u) >= Math.abs(v) ? u : v, speed };
}

/** Képregényes becsapódás-csillag: a rázkódás helyett ez mutatja az ütés erejét. */
function star() {
  const shape = (r1: number, r2: number) => {
    const s = new Shape(), n = 9;
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    return new ShapeGeometry(s);
  };
  const paint = (color: string) => new MeshBasicMaterial({ color, toneMapped: false, depthTest: false, transparent: true });
  const back = new Mesh(shape(1.35, 0.72), paint(INK)), front = new Mesh(shape(1.12, 0.56), paint(ENAMEL));
  const node = new Group();
  back.renderOrder = 10; front.renderOrder = 11;
  node.add(back, front);
  node.visible = false;
  let t = 1;
  return {
    node,
    pop(x: number, y: number, z: number) { node.position.set(x, y, z); t = 0; },
    update(dt: number, camera: PerspectiveCamera) {
      t += dt / 0.13;
      node.visible = t < 1;
      if (t >= 1) return;
      node.quaternion.copy(camera.quaternion);
      node.scale.setScalar(0.4 + 0.4 * (1 - (1 - t) ** 3));
    },
  };
}
