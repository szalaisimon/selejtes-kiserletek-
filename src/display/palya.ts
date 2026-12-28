import {
  AnimationMixer, BoxGeometry, BufferAttribute, CircleGeometry, Color, CylinderGeometry, InstancedMesh, LatheGeometry, LoopOnce, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, SkinnedMesh, TextureLoader, Vector2, Vector3,
  type AnimationAction, type BufferGeometry, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { parts as named } from '../minigames/diszlet.ts';
import type { Clip, Shot } from '../minigames/view.ts';
import { forward, TRACK, FIELD_COUNT, FIELDS, FORKS, GOAL, PARTS, SECTIONS, FIRST, LEG, sectionOf, walkAt, walkTime, type BoardState, type Part, type Route } from '../shared/palya.ts';
import { COLORS, MAX_PLAYERS } from '../shared/protocol.ts';
import { Hangulat } from './elobor.ts';
import { Dice, ROLL_TIME } from './kockak.ts';
import { Tooth } from './fog.ts';
import { Chambers } from './szobak.ts';
import { Kapuk } from './kapu.ts';
import { BRAIN, CSOVEK, LANCOK, MODEL, REF, SPOTS } from './palyaadat.ts';
import { Diszlet } from './palyadiszlet.ts';
import { Parazs } from './parazs.ts';

const SLOTS = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
/** Az egész test. Fent a felirat, lent a kártyák takarnak, ezért bővebb a kivágás. */
const WHOLE: Shot = { x: -2, y: 5, z: 0, width: 98, height: 67, pitch: 74, fov: 24 };
/** Ilyen szögből látszik a soron lévő útja: elég lapos, hogy a test domborodjon, de a túlsó oldal mezői se bújjanak el. */
const TURN_PITCH = 60;
/** A testrészek színe a pályán, hogy messziről is felismerhetők legyenek: a húsuk és rajta a varrás, folt. */
const PART_COLORS: Record<Part, readonly [string, string]> = { agy: ['#ff9fb8', '#d63f70'], sziv: ['#ff2f48', '#8c1029'], szem: ['#fff4d8', '#ff9a1e'], ful: ['#f6b48c', '#b9583f'], kar: ['#8fd45c', '#5a2f86'], lab: ['#58ccb4', '#8a4a24'] };
/** Ennél nagyobb eltérésnél (mp) a kép rögtön a szerver órájához ugrik, alatta észrevétlenül igazodik. */
const DRIFT = 0.4;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp01 = (x: number) => Math.max(0, Math.min(1, x)), smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** Egy figura helye a pályán, ezt rajzolja ki a színpad. */
export interface Seat { shown: boolean; x: number; y: number; z: number; angle: number; scale: number; tilt: number; clip: Clip; /** Most ért földet: ennyire nyomódjon össze. */ bump: number }

/** Festett gomb: a szín a csúcsokban van, így egy típus egyetlen rajzolás. */
function paint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
const disc = (color: string, k = 1) => paint(new LatheGeometry([[0, -0.35], [1.06, -0.35], [1.12, -0.26], [1.14, 0.06], [1.08, 0.24], [0.98, 0.3], [0.84, 0.3], [0.76, 0.24], [0.71, 0.17], [0, 0.17]].map(([x, y]) => new Vector2(x * k, y)), 30), color);
const INK = '#1d161a', CREAM = '#f4efe2';
function buttons(): Record<'sima' | 'resz' | 'tenyer', BufferGeometry> {
  const hole = (x: number, z: number) => paint(new CylinderGeometry(0.13, 0.13, 0.02, 10).translate(x, 0.18, z), INK);
  const stitch = (turn: number) => paint(new BoxGeometry(0.72, 0.13, 0.12).rotateY(turn).translate(0, 0.23, 0), INK);
  const star = Array.from({ length: 5 }, (_, i) => paint(new BoxGeometry(0.34, 0.12, 1.0).translate(0, 0.26, -0.42).rotateY(i * Math.PI * 2 / 5), CREAM));
  return {
    sima: mergeGeometries([disc(CREAM), hole(-0.24, -0.24), hole(0.24, -0.24), hole(-0.24, 0.24), hole(0.24, 0.24), stitch(Math.PI / 4), stitch(-Math.PI / 4)]),
    resz: disc('#2f8fd8'),
    tenyer: mergeGeometries([disc('#2f8fd8', 1.45), ...star]),
  };
}

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), m1 = new Matrix4(), UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1), ends = [new Vector3(), new Vector3()];
const shade = new Color(), side = new Vector3(), local = new Quaternion(), RAD = Math.PI / 180;
/** A hanyatt fekvő test oldaliránya (efelé görbülnek az ujjak), a szája, és amerre tüsszent. */
const OLDAL = new Vector3(0, 0, -1), SZAJ = new Vector3(18.5, 12.4, -3.7), LELEGZET = new Vector3(-0.35, 0.8, 0.5);

/** Egy pont a bőrön: a hozzá legközelebbi csúcs csontjaival mozog. */
interface Pin { mesh: SkinnedMesh; bones: number[]; weights: number[]; rest: Vector3; normal: Vector3; pos: Vector3; up: Vector3 }

/** A sötét műtő: ami a falakon túl lenne. */
export const BOARD_SKY = '#050d12';

/** A Páciens a műtőasztalon, rajta a pálya és a bábuk. Minden kép az állapotból és a szakasz kezdete óta eltelt időből áll elő. */
export class BoardScene {
  readonly root = new Object3D();
  readonly tooth=new Tooth();
  readonly chambers=new Chambers();
  get visibleSeats(){return this.chambers.shot?this.chambers.seats:this.seats}
  private pin(id:number){
    const room=this.board?.plan.rooms.find(r=>r.steps.includes(id)||r.organ==='agy'&&id===GOAL);
    return room?this.pins[room.entry]:id>=GOAL?this.brain:this.pins[id]
  }
  readonly seats: Seat[] = SLOTS.map(() => ({ shown: false, x: 0, y: 0, z: 0, angle: 0, scale: 0.82, tilt: 0, clip: 'Idle', bump: 0 }));
  /** Amit a kamera most mutat. Mindig simán úszik a következő kivágásra. */
  readonly shot: Shot = { ...WHOLE };
  /** A képernyő melyik pontjára essen a kivágás közepe (0-1): a felirat balra fent, a műszer és a kártyák lent takarnak. */
  readonly center = { x: 0.5, y: 0.5 };
  private want: Shot = WHOLE; private wantCenter = { x: 0.5, y: 0.5 };
  private board: BoardState | null = null;
  /** A szakasz, illetve az esemény egy részének kezdete óta eltelt idő. */
  private t = 0; private lastFrame = 0; private key = '';
  private hops: number[] = SLOTS.map(() => 0);
  /** Mennyire áll félre, aki másokkal osztozik egy mezőn. */
  private readonly aside = SLOTS.map(() => new Vector2());
  /** Ennyivel jár még a kép a valódi helye mögött, ha egy szakasz váratlanul máshová tette: odacsúszik, nem ugrik. */
  private readonly lag = SLOTS.map(() => new Vector3());
  private rebase = false;
  /** A tábla megnyitásakor mindenki rögtön a helyén van. */
  private settled = false;
  /** Ennyi ideje dobott a soron lévő. */
  private rolled = 0;
  private mixer: AnimationMixer;
  private actions: Record<string, AnimationAction> = {};
  private playing = 'alvas';
  private bones: Record<string, Object3D> = {};
  /** A klip saját póza a tekintet, a szájnyitás és a szívdobbanás előtt. */
  private readonly base: { bone: Object3D; turn: Quaternion; scale: Vector3 }[] = [];
  private pins: Pin[] = [];
  private brain!: Pin;
  /** A gombok rugón ülnek: mennyire vannak lenyomva, és milyen gyorsan mozognak. */
  private dips = new Float32Array(FIELD_COUNT); private pushes = new Float32Array(FIELD_COUNT);
  private kinds: { mesh: InstancedMesh; ids: number[] }[] = [];
  private thread: InstancedMesh; private links: [number, number][] = [];
  private goodies: { node: Object3D; id: number }[] = [];
  /** A tábla élő fényei, és minden, ami a test körül mozog. */
  readonly hangulat = new Hangulat();
  private readonly diszlet: Diszlet;
  private readonly parazs = new Parazs();
  private readonly arnyek = new InstancedMesh(new CircleGeometry(1, 28).rotateX(-Math.PI / 2), arnyekanyag(), MAX_PLAYERS);
  /** A csövek, a bilincsek és a nyakcsavar testhez rögzített pontjai. */
  private csoveg: Pin[] = []; private bilincs: Pin[] = []; private tapad: Pin[] = []; private readonly csohely = { kar: new Vector3(...CSOVEK.kar[CSOVEK.kar.length - 1] as [number, number, number]), nyak: new Vector3(...CSOVEK.nyak[CSOVEK.nyak.length - 1] as [number, number, number]) };
  private readonly elter = { kar: new Vector3(), nyak: new Vector3() };
  /** Hány szívverésen van túl, és mennyire ébred épp (0-1). */
  private ver = 0; private rohan = 0; private vihar: 'nincs' | 'csend' | 'tombol' = 'nincs';
  /** A legutóbbi lépés helye, színe és kora: ott villan fel a bőr. */
  private readonly nyom = { p: new Vector3(0, -99, 0), slot: 0, t: 9 };
  /** Az előző lépéstől ennyire riadt még (0-1), és mikor pislog legközelebb. */
  private ijed = 0; private pislog = 3; private csinyelt = false; private prusszent = false;
  /** Lépett valaki: a színpad szikrát és pacát szór oda. */
  onstep: (p: Vector3, slot: number, last: boolean) => void = () => {};
  /** Tüsszentett: honnan és merre. */
  onsneeze: (p: Vector3, dir: Vector3) => void = () => {};
  private wake = 0; private gaze = new Vector3();
  private fresh = true;
  readonly dice = new Dice();
  private kapuk = new Kapuk();
  private trail = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), gyuruanyag(this.hangulat.ido), 20);
  /** Koppant a kocka, 0-1 erővel. */
  set onknock(f: (force: number) => void) { this.dice.onknock = f; }

  private constructor(body: GLTF, table: Object3D, models: Object3D, bor: Texture | null) {
    this.root.add(body.scene, table);
    body.scene.scale.setScalar(MODEL.scale);
    body.scene.position.set(MODEL.x, MODEL.y, MODEL.z);
    this.mixer = new AnimationMixer(body.scene);
    for (const clip of body.animations) {
      const a = this.actions[clip.name] = this.mixer.clipAction(clip);
      if (clip.name !== 'alvas') { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; }
    }
    this.actions.alvas.play();
    const skins: SkinnedMesh[] = [];
    body.scene.traverse((o) => {
      if (o instanceof SkinnedMesh) { skins.push(o); o.frustumCulled = false; }
      if ((o as { isBone?: boolean }).isBone) this.bones[o.name] = o;
    });
    this.mixer.update(REF);
    for (const name of ['szem_j', 'szemhej_j', 'all', 'sziv', 'ujjak_k', 'ujjak_t', 'huvelyk_k', 'huvelyk_t', 'labujj_k', 'alkar_t', 'alkar_k', 'labszar_k']) {
      const bone = this.bones[name];
      if (bone) this.base.push({ bone, turn: bone.quaternion.clone(), scale: bone.scale.clone() });
    }
    this.root.updateMatrixWorld(true);
    for (const s of skins) s.skeleton.update();
    const vertices = skins.filter((s) => !/reszlet/i.test(s.name + (s.material as MeshBasicMaterial).name)).map((mesh) => {
      const n = mesh.geometry.getAttribute('position').count, at = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v1).applyMatrix4(mesh.matrixWorld); at.set([v1.x, v1.y, v1.z], i * 3); }
      return { mesh, at };
    });
    const pin = (s: readonly number[]): Pin => {
      let best = Infinity, mesh = skins[0], index = 0;
      for (const m of vertices) for (let i = 0; i < m.at.length; i += 3) { const d = (m.at[i] - s[0]) ** 2 + (m.at[i + 1] - s[1]) ** 2 + (m.at[i + 2] - s[2]) ** 2; if (d < best) { best = d; mesh = m.mesh; index = i / 3; } }
      const bi = mesh.geometry.getAttribute('skinIndex'), bw = mesh.geometry.getAttribute('skinWeight'), bones = [0, 1, 2, 3].map((k) => bi.getComponent(index, k)), weights = [0, 1, 2, 3].map((k) => bw.getComponent(index, k));
      const p: Pin = { mesh, bones, weights, rest: new Vector3(), normal: new Vector3(), pos: new Vector3(s[0], s[1], s[2]), up: new Vector3(s[3], s[4], s[5]).normalize() };
      skin(p, m1).invert();
      p.rest.copy(p.pos).applyMatrix4(m1); p.normal.copy(p.up).transformDirection(m1);
      return p;
    };
    this.pins = TRACK.map(i => pin(SPOTS[i]));
    this.brain = pin(BRAIN);
    this.csoveg = (['kar', 'nyak'] as const).map((k) => pin([...CSOVEK[k][CSOVEK[k].length - 1], 0, 1, 0]));
    this.bilincs = LANCOK.map(([a]) => pin([...a, 0, 1, 0]));
    this.tapad = [this.brain, ...this.csoveg, ...this.bilincs];

    // A sütött fényre élő fények kerülnek: csillanás, erek, villám, a lépések hulláma.
    const { hangulat } = this, basic = (o: Object3D) => (o instanceof Mesh && o.material instanceof MeshBasicMaterial ? o.material : null);
    for (const mesh of skins) { const m = basic(mesh); if (m) hangulat.eleszt(m, /bor$/i.test(m.name) ? { bor, nedves: 0.95, elesseg: 52, hullam: true } : /ruha/i.test(m.name) ? { nedves: 0.75, elesseg: 40, hullam: true } : { nedves: 0.7, elesseg: 60, hullam: true }); }
    table.traverse((o) => { const m = basic(o); if (m?.map) hangulat.eleszt(m, m.name.startsWith('agy') ? { nedves: 0.9, elesseg: 34, perem: 0.6 } : m.name.startsWith('terem') ? { nedves: 0.35, elesseg: 60, perem: 0, sajat: 0.45 } : { nedves: 0.5, perem: 0.5, sajat: 0.3 }); });
    this.diszlet = new Diszlet(table, hangulat);

    const geometry = buttons(), look = () => new MeshStandardMaterial({ name: 'gomb', vertexColors: true, roughness: 0.3, metalness: 0.04 });
    const all = Array.from({ length: FIELD_COUNT }, (_, i) => i), of = { sima: all.filter((i) => !FIELDS[i].part && !FIELDS[i].palm), resz: all.filter((i) => FIELDS[i].part), tenyer: all.filter((i) => FIELDS[i].palm) };
    for (const [kind, ids] of Object.entries(of) as [keyof typeof of, number[]][]) {
      const mesh = new InstancedMesh(geometry[kind], look(), ids.length);
      mesh.frustumCulled = false;
      this.kinds.push({ mesh, ids });
      this.root.add(mesh);
    }
    const run = (first: number, n: number) => Array.from({ length: n - 1 }, (_, i): [number, number] => [first + i, first + i + 1]);
    this.links = (Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).flatMap((s) => run(FIRST[s], SECTIONS[s]));
    for (const f of FORKS) this.links.push([f.from, f.arm], [f.from, f.short], [f.armEnd, f.join], [f.shortEnd, f.join]);
    this.thread = new InstancedMesh(new CylinderGeometry(0.16, 0.16, 1, 7), new MeshStandardMaterial({ name: 'fonal', color: CREAM, roughness: 0.7 }), this.links.length * 2);
    this.thread.frustumCulled = false;

    const pieces = named(models, ...PARTS) as Record<Part, Object3D>;
    for (const [part, o] of Object.entries(pieces) as [Part, Object3D][]) {
      o.removeFromParent();
      const [body, mark] = PART_COLORS[part], own = new Map<string, MeshStandardMaterial>();
      o.traverse((c) => {
        if (!(c instanceof Mesh)) return;
        const { name } = c.material as MeshStandardMaterial, color = name === 'keramia' ? body : name === 'kek' ? mark : name === 'irisz' ? '#ff9a1e' : null;
        if (color && !own.has(name)) { const m = (c.material as MeshStandardMaterial).clone(); m.color.set(color); m.emissive.set(color).multiplyScalar(0.16); m.roughness = 0.28; own.set(name, m); }
        c.material = own.get(name) ?? c.material;
      });
    }
    for (const id of of.resz) {
      const node = new Object3D(), model = pieces[FIELDS[id].part!].clone();
      model.position.set(0, 0, 0); node.add(model); node.scale.setScalar(0.62);
      this.goodies.push({ node, id });
      this.root.add(node);
    }
    this.trail.frustumCulled = this.arnyek.frustumCulled = false;
    this.trail.setColorAt(0, shade.set('#ffffff'));
    this.trail.renderOrder = 2; this.arnyek.renderOrder = 1;
    this.root.add(this.tooth.root,this.chambers.root,this.thread, this.dice.root, this.arnyek, this.trail, this.kapuk.root, this.diszlet.root, this.parazs.mesh);
    this.follow();
  }

  static async load(get: (name: string) => Promise<GLTF>): Promise<BoardScene> {
    // Böngésző nélkül, a tesztben nincs mibe tölteni a képet.
    const bor = typeof document === 'undefined' ? null : new TextureLoader().loadAsync('/models/labor/paciens-bor.webp');
    const [body, table, models, map] = await Promise.all([get('labor/paciens'), get('labor/paciens-asztal'), get('labor/testresz'), bor]);
    if (map) { map.flipY = false; map.colorSpace = NoColorSpace; map.anisotropy = 4; }
    return new BoardScene(body, table.scene, models.scene, map);
  }

  /** Új képernyő: a kamera a teljes testről indul. */
  open(): void {
    this.board = null; this.key = ''; this.fresh = true; this.settled = false;
    this.wake = 0; this.gaze.set(0, 0, 0);
    this.dips.fill(0); this.pushes.fill(0); this.dice.reset(); this.diszlet.reset(); this.rohan = 0; this.nyom.t = 9;
  }
  set(b: BoardState): void {
    const key = [b.round, b.phase, b.page, b.turn].join('.');
    if (key !== this.key) {
      this.key = key; this.t = 0; this.lastFrame = performance.now();
      this.hops.fill(0); this.rolled = 0; this.rebase = true; this.csinyelt = false;
      const id = b.phase === 'agy'||b.finalDraw ? 'ebredes' : 'alvas';
      if(b.phase==='tusszentes')this.prusszent=false;
      this.animate(b.phase==='tusszentes'?'tusszentes':id);
      if(b.phase==='fog')this.ijed=1;
    }
    this.dice.set(b);
    this.board = b;
    this.want = this.frame(b);
    // A kijelölt út előtérbe kerül, a többi mező visszafogottabb.
    const path = b.turn === null ? [] : b.paths[b.turn];
    for (const {mesh, ids} of this.kinds) {
      ids.forEach((id, n) => mesh.setColorAt(n, shade.setScalar(path.length > 1 && !path.includes(id) ? 0.38 : 1)));
      mesh.instanceColor!.needsUpdate = true;
    }
    this.wantCenter = b.phase === 'agy'||b.phase==='kijarat'||b.finalDraw ? { x: 0.6, y: 0.6 } : b.phase === 'szabaly' ? { x: 0.58, y: 0.62 } : (b.phase === 'lepes'||b.phase==='tusszentes') ? { x: 0.52, y: 0.51 } : { x: 0.55, y: 0.46 };
    if (this.fresh) { Object.assign(this.shot, { yaw: 0 }, this.want); Object.assign(this.center, this.wantCenter); this.fresh = false; }
  }
  /** A szerver órája szerint: aki lépés közben nyitja meg vagy frissíti a kijelzőt, az is ott látja a bábut, ahol tart. */
  sync(left: number | null): void {
    const b = this.board;
    if (!b || b.turn === null || (b.phase !== 'lepes'&&b.phase!=='tusszentes') || left === null) return;
    const path = b.paths[b.turn], t = walkTime([path]) - left, drift = t - this.t;
    if (Math.abs(drift) <= DRIFT) { this.t += drift * 0.08; return; }
    this.t = t; this.rebase = true;
    this.hops[b.turn] = Math.floor(walkAt(t, path.length - 1));
    this.want = this.frame(b);
  }
  private animate(name: string): void {
    if (name === this.playing && (name === 'alvas'||name==='ebredes'&&this.board?.phase==='agy')) return;
    const from = this.actions[this.playing], to = this.actions[name];
    to.reset().setEffectiveWeight(1).play();
    if (from !== to) from.crossFadeTo(to, 0.25, false);
    this.playing = name;
  }

  /** Mit mutasson a kamera: közeli kép csak ott, ahol épp történik valami. */
  private frame(b: BoardState): Shot {
    if(b.phase==='mutet'&&b.turn!==null){
      const p=this.spot(b.at[b.turn]);
      return {x:p.x,y:p.y+1.6,z:p.z,width:18,height:13,pitch:44,fov:25};
    }
    if(b.turn!==null&&b.at[b.turn]===b.plan.tooth&&(b.phase==='fog'||b.phase==='dobas'&&b.tooth)){
      const p=this.spot(b.plan.tooth);
      return {x:p.x+1.3,y:p.y+2,z:p.z,width:18,height:13,pitch:36,fov:25};
    }
    if (b.phase === 'szabaly') return b.page === 0 ? { x: 14, y: 4, z: -4, width: 62, height: 42, pitch: 44, fov: 26, yaw: -12 } : b.page === 1 ? { x: -9, y: 4, z: 2, width: 62, height: 40, pitch: 52, fov: 26 } : b.page === 2 ? { x: -28, y: 3, z: 4, width: 50, height: 32, pitch: 46, fov: 26, yaw: 8 } : { x: 8, y: 3, z: 2, width: 50, height: 32, pitch: 50, fov: 26 };
    if (b.phase === 'agy'||b.phase==='kijarat'||b.finalDraw) return { x: 9, y: 11, z: -5, width: 58, height: 40, pitch: 20, fov: 28, yaw: -40 };
    if (b.turn === null || (b.phase !== 'lepes'&&b.phase!=='tusszentes')) return WHOLE;
    // A bábu vízszintes útját követjük, az ugrás ívétől nem bólogat a kamera.
    const path = b.paths[b.turn], last = path.length - 1;
    if (last < 1) return WHOLE;
    const at = walkAt(this.t, last), i = Math.floor(at), f = at - i;
    const a = this.spot(path[i]), c = this.spot(path[Math.min(i + 1, last)]);
    return { x: lerp(a.x, c.x, f), y: lerp(a.y, c.y, f) + 1.65, z: lerp(a.z, c.z, f),
      width: 21, height: 14.5, pitch: TURN_PITCH, fov: 25 };
  }
  spot(id: number): Vector3 { return this.pin(id).pos; }
  /** Hol áll most a bábu: a feliratokhoz. */
  head(slot: number): Vector3 { const s = this.visibleSeats[slot]; return v3.set(s.x, s.y + 3.4 * s.scale, s.z); }

  update(dt: number, time: number): void {
    const b = this.board;
    if (!b) return;
    // Lassú kijelzőn is ugyanakkor fejeződjön be a lépés, mint a szerveren.
    const now = performance.now(), elapsed = Math.max(dt, (now-this.lastFrame)/1000);
    this.lastFrame = now;
    this.t += elapsed;
    if (this.playing === 'tusszentes' && !this.actions.tusszentes.isRunning()) this.animate('alvas');
    else if (this.playing === 'terdreflex' && !this.actions.terdreflex.isRunning()) this.animate('alvas');
    // A Three.js az állandó csatornákat nem írja újra. A múlt képkocka ráadása így nem adódhat hozzá ismét.
    for (const b of this.base) { b.bone.quaternion.copy(b.turn); b.bone.scale.copy(b.scale); }
    this.mixer.update(dt);
    for (const b of this.base) { b.turn.copy(b.bone.quaternion); b.scale.copy(b.bone.scale); }
    this.csiny(b);
    this.face(b, dt, time);
    this.root.updateMatrixWorld(true);
    this.follow();
    this.dress(b, dt, time);
    if (b.turn !== null && b.dice[b.turn]) this.rolled += elapsed;
    for (const i of SLOTS) this.seat(b, i, dt);
    this.rebase = false; this.settled = true;
    this.parazs.torol(); this.diszlet.villamok.torol();
    this.el(b, time, elapsed);
    this.markPath(b, time);
    this.kapuk.update(b, (id) => this.spot(id), this.spot(GOAL), time, elapsed, Math.max(0.8, Math.min(1.25, this.shot.height / 42)), b.turn === null ? null : this.seats[b.turn], this.diszlet.villamok);
    this.diszlet.villamok.kesz(); this.parazs.kesz();
    this.dice.update(elapsed);
    // A rövid indulási szünet alatt közelítünk, döntéskor mindkét út látszik.
    const walking = (b.phase === 'lepes'||b.phase==='tusszentes');
    if (walking||b.phase==='mutet'||b.phase==='fog'||b.phase==='dobas'&&b.turn!==null&&b.at[b.turn]===b.plan.tooth) this.want = this.frame(b);
    const uszas = b.turn !== null ? 0 : (b.phase === 'agy' ? 7 : 4) * Math.sin(time * 0.32);
    const k = 1 - Math.exp(-(walking ? 10 : 6) * elapsed), s = this.shot, w = this.want;
    s.x = lerp(s.x, w.x, k); s.y = lerp(s.y, w.y, k); s.z = lerp(s.z, w.z, k); s.width = lerp(s.width, w.width, k); s.height = lerp(s.height, w.height, k); s.pitch = lerp(s.pitch, w.pitch, k); s.fov = lerp(s.fov, w.fov, k); s.yaw = lerp(s.yaw ?? 0, (w.yaw ?? 0) + uszas, k);
    this.center.x = lerp(this.center.x, this.wantCenter.x, k); this.center.y = lerp(this.center.y, this.wantCenter.y, k);
    if(b.plan.tooth>=0)this.tooth.update(b,this.t,time,this.spot(b.plan.tooth));else this.tooth.root.visible=false;
    this.chambers.update(b,this.t,time,this.seats,id=>this.spot(id));
  }

  /** A fél szeme az éllovast követi, és minél közelebb jár valaki az agyhoz, annál éberebb. A szája kinyílik, amikor fogat húznak benne, és rácsapódik a rossz fognál. */
  private face(b: BoardState, dt: number, time: number): void {
    if (b.phase === 'agy'||b.finalDraw) { this.rancigal(time); return; }
    if (this.playing === 'ebredes') return;
    const lead = SLOTS.filter((i) => b.playing[i]).sort((x, y) => b.plan.left[b.at[x]] - b.plan.left[b.at[y]])[0], { bones } = this;
    if (lead === undefined || !bones.szem_j) return;
    const slow = 1 - Math.exp(-5 * dt), near = clamp01(1 - b.plan.left[b.at[lead]] / 30);
    this.wake += (near - this.wake) * slow;
    const slot = b.turn ?? lead;
    const target = this.gaze.lengthSq() === 0 ? this.spot(b.at[slot]) : this.head(slot);
    if (this.gaze.lengthSq() === 0) this.gaze.copy(target); else this.gaze.lerp(target, slow);
    // A két szem köti össze a fej jobb irányát: ekörül nyílik a szemhéj és az állkapocs.
    bones.szem_j.getWorldPosition(side).sub(bones.szem_b.getWorldPosition(v3)).normalize();
    // Pislog, és minden lépésre összerezzen: a szeme kipattan, a szája és az ujjai megrándulnak.
    this.ijed *= Math.exp(-3.4 * dt);
    this.pislog -= dt; if (this.pislog < -0.2) this.pislog = 2 + Math.random() * 4.5;
    const csuk = this.pislog < 0 ? Math.sin(Math.PI * clamp01(-this.pislog / 0.2)) : 0, nyit = 10 + 34 * this.wake + 5 * Math.sin(time * 1.7) + 16 * this.ijed;
    this.turn(bones.szemhej_j, side, (-nyit * (1 - csuk) + 14 * csuk) * RAD);
    this.rangas(b, time);
    const eye = bones.szem_j, from = v2.copy(UP).applyQuaternion(eye.getWorldQuaternion(q1).normalize()), to = v3.copy(this.gaze).sub(eye.getWorldPosition(v1)).normalize();
    q2.setFromUnitVectors(from, to);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(q2.w)));
    if (angle > 0.5) q2.slerp(q1.identity(), 1 - 0.5 / angle);
    this.world(eye, q2);
  }
  /** Ébredéskor rángatja a láncait: a leláncolt alkarja és lábszára nekifeszül, ellazul, és újra. A szabad kezével csapkod. */
  private rancigal(time: number): void {
    const { bones } = this;
    if (!bones.alkar_t) return;
    ([['alkar_t', 'kez_t', 0, 13], ['labszar_k', 'labfej_k', 2.1, 9], ['alkar_k', 'kez_k', 4, 10]] as const).forEach(([tol, ig, f, fok]) => {
      const huz = Math.max(0, Math.sin(time * 4.6 + f) + 0.35 * Math.sin(time * 11 + f)) * this.rohan;
      // A végtag irányára és a függőlegesre merőleges tengely körül: így pont felfelé emelkedik.
      bones[ig].getWorldPosition(v1).sub(bones[tol].getWorldPosition(v2)); side.crossVectors(v1, UP).normalize();
      this.turn(bones[tol], side, huz * fok * RAD);
    });
    // Tágra nyílt szemmel, csattogó fogakkal ordít.
    bones.szem_j.getWorldPosition(side).sub(bones.szem_b.getWorldPosition(v3)).normalize();
    this.turn(bones.szemhej_j, side, -30 * this.rohan * RAD);
    this.turn(bones.all, side, (10 + 9 * Math.sin(time * 13)) * this.rohan * RAD);
  }
  /** Álmában is él: motyog, dobol az ujjaival, és ahol épp mászkálnak rajta, ott kapálózik. A mezőket hordozó csontok nem mozdulnak vele. */
  private rangas(b: BoardState, time: number): void {
    const { bones, ijed } = this, i = b.turn, hol = i === null ? null : sectionOf(b.at[i]), kar = (s: string) => (hol === s ? 1 : 0);
    const motyog = Math.max(0, Math.sin(time * 0.9) + Math.sin(time * 0.37)) * 0.5, harap = kar('fej') * (0.5 + 0.5 * Math.sin(time * 9));
    this.turn(bones.all, side, (5 * motyog * Math.max(0, Math.sin(time * 8.5)) + 9 * ijed + 8 * harap) * RAD);
    const dobol = Math.max(0, Math.sin(time * 0.61 + 2)) ** 3, ujj = (k: number, f: number) => (11 * dobol * Math.max(0, Math.sin(time * 13 + f)) + 16 * ijed + k * (12 + 12 * Math.sin(time * 6 + f))) * RAD;
    this.turn(bones.ujjak_k, OLDAL, ujj(kar('kar1'), 0)); this.turn(bones.huvelyk_k, OLDAL, 0.7 * ujj(kar('kar1'), 1.4));
    this.turn(bones.ujjak_t, OLDAL, -ujj(kar('kar2'), 2)); this.turn(bones.huvelyk_t, OLDAL, -0.7 * ujj(kar('kar2'), 3));
    const csikis = SLOTS.some((n) => b.playing[n] && b.at[n] < LEG) ? Math.max(0, Math.sin(time * 1.3)) : 0;
    this.turn(bones.labujj_k, OLDAL, (9 * csikis * Math.sin(time * 15) + 14 * ijed) * RAD);
  }
  /** Körönként egyszer, amikor úgyis az egész test látszik: rúg egyet, ha senki sincs a lábán, vagy tüsszent, ha a fején nincs senki. */
  private csiny(b: BoardState): void {
    if (this.playing === 'tusszentes' && !this.prusszent && this.actions.tusszentes.time > 0.98) { this.prusszent = true; this.onsneeze(SZAJ, LELEGZET); }
    if (b.phase !== 'helyezes' || this.csinyelt || this.t < 1.3) return;
    this.csinyelt = true;
    const ures = (jo: (id: number) => boolean) => SLOTS.every((i) => !b.playing[i] || !jo(b.at[i])), lab = ures((id) => id < LEG), fej = ures((id) => id >= FIRST.fej);
    const mit = lab && (b.round % 2 === 0 || !fej) ? 'terdreflex' : fej && b.round > 1 ? 'tusszentes' : null;
    if (mit) { this.prusszent = false; this.ijed = 0.8; this.animate(mit); }
  }
  private turn(bone: Object3D, axis: Vector3, angle: number): void { this.world(bone, q2.setFromAxisAngle(axis, angle)); }
  /** Világbeli elforgatás egy csonton, a mozgása tetejére. */
  private world(bone: Object3D, turn: Quaternion): void {
    // A légzés nem egyenletesen nyújtja a szülőt. A forgatás nem vihet át ebből méretváltozást.
    bone.parent!.getWorldQuaternion(q1).normalize();
    bone.quaternion.premultiply(local.copy(q1).invert().multiply(turn).multiply(q1)).normalize();
  }

  /** A gombok, a csövek és a láncok a bőrrel együtt mozognak. */
  private follow(): void {
    for (const l of [this.pins, this.tapad]) for (const p of l) { skin(p, m1); p.pos.copy(p.rest).applyMatrix4(m1); p.up.copy(p.normal).transformDirection(m1); }
  }
  private dress(b: BoardState, dt: number, time: number): void {
    // Csillapított rugó, kis lépésekben, hogy akadozó képnél se szálljon el.
    for (let i = 0; i < FIELD_COUNT; i++) if (this.dips[i] || this.pushes[i]) {
      for (let n = 0; n < 4; n++) { this.pushes[i] += (-420 * this.dips[i] - 11 * this.pushes[i]) * dt / 4; this.dips[i] += this.pushes[i] * dt / 4; }
      if (Math.abs(this.dips[i]) + Math.abs(this.pushes[i]) < 0.002) this.dips[i] = this.pushes[i] = 0;
    }
    for (const { mesh, ids } of this.kinds) {
      ids.forEach((id, n) => {
        if(id<b.plan.start||b.plan.rooms.some(r=>r.steps.includes(id))){mesh.setMatrixAt(n,m1.makeScale(0,0,0));return}
        const p = this.pins[id], dip = this.dips[id];
        q1.setFromUnitVectors(UP, p.up);
        mesh.setMatrixAt(n, m1.compose(v1.copy(p.pos).addScaledVector(p.up, -0.3 * dip), q1, v2.set(0.78 + 0.1 * dip, 1, 0.78 + 0.1 * dip)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.links.forEach(([x, y], n) => {
      if(x<b.plan.start||b.plan.rooms.some(r=>r.steps.includes(y))){for(const i of [0,1])this.thread.setMatrixAt(n*2+i,m1.makeScale(0,0,0));return}
      // Gombtól gombig, a szélüktől: a jeleken ne menjen át.
      const a = this.pins[x], c = this.pins[y], long = a.pos.distanceTo(c.pos), cut = Math.min(0.45, 0.82 / long), mid = v3.copy(a.pos).add(c.pos).multiplyScalar(0.5).addScaledVector(a.up, 0.2 + 0.055 * long);
      this.bar(this.thread, n * 2, ends[0].copy(a.pos).lerp(mid, cut * 2), mid); this.bar(this.thread, n * 2 + 1, mid, ends[1].copy(c.pos).lerp(mid, cut * 2));
    });
    this.thread.instanceMatrix.needsUpdate = true;
    for (const { node, id } of this.goodies) {
      const p = this.pins[id], busy = SLOTS.some((i) => b.playing[i] && b.at[i] === id);
      node.visible = id>=b.plan.start && !busy && (b.turn === null || b.paths[b.turn].length === 0 || b.paths[b.turn].includes(id));
      node.position.copy(p.pos); node.position.y += 1.4 + 0.08 * Math.sin(time * 2 + id);
      node.rotation.set(-0.45, 0.35 * Math.sin(time * 0.9 + id), 0);
    }
  }
  private bar(mesh: InstancedMesh, n: number, a: Vector3, c: Vector3): void {
    const d = v1.copy(c).sub(a), long = d.length();
    mesh.setMatrixAt(n, m1.compose(v2.copy(a).addScaledVector(d, 0.5), q1.setFromUnitVectors(UP, d.normalize()), ONE.set(1, long, 1)));
  }
  /** Az út, amelyen a soron lévő végigmegy. Amint megállt a kocka, már az indulás előtt látszik, legfeljebb a következő válaszútig. */
  private route(b: BoardState): readonly number[] {
    const i = b.turn!, dice = b.dice[i];
    if (b.phase !== 'dobas' || !dice || this.rolled < ROLL_TIME) return b.paths[i];
    const path = [b.at[i]], whole = b.parts[i].length === PARTS.length, way: Route = [b.route[i][0] ?? (whole ? false : null), b.route[i][1] ?? (whole ? false : null)]; // Teljes készlettel mindig a rövid út jön.
    for (let n = dice.reduce((x, y) => x + y, b.bonus[i]); n > 0; n--) {
      const next = forward(b.plan,path[path.length - 1], way);
      if (next === null||b.tooth&&path.at(-1)===b.plan.tooth) break;
      path.push(next);
    }
    return path;
  }
  /** Világos gyűrű jelöli a hátralévő lépéseket, színes az aktív bábut. A célmező körül a játékos színében forog egy gyűrű. */
  private markPath(b: BoardState, time: number): void {
    this.trail.count = 0;
    if (b.turn === null) return;
    const i = b.turn, s = this.seats[i], path = this.route(b);
    /** `mod`: 0 sima gyűrű, 1 forgó, szaggatott célgyűrű, 2 pulzáló korong a bábu alatt. */
    const ring = (p: { pos: Vector3; up: Vector3 }, lift: number, size: number, color: string, mod: number) => {
      const n = this.trail.count++;
      this.trail.setMatrixAt(n, m1.compose(v1.copy(p.pos).addScaledVector(p.up, lift), q1.setFromUnitVectors(UP, p.up), v2.set(size, 1 + mod, size)));
      this.trail.setColorAt(n, shade.set(color));
    }, at = (id: number) => (this.pin(id));

    for (let k = this.hops[i] + 1; k < path.length; k++) ring(at(path[k]), 0.36, k === path.length - 1 ? 1.95 : 1.28, k === path.length - 1 ? COLORS[i] : '#fff078', k === path.length - 1 ? 1 : 0);
    // Az úton fénygyöngyök futnak a cél felé, a soron lévő színében.
    if (path.length > 1 && this.hops[i] < path.length - 1) this.gyongyok(path.slice(this.hops[i]), COLORS[i], time);
    if (b.phase === 'ut') {
      const fork = FORKS[b.fork[i]!];
      for (const id of [fork.arm, fork.short]) { const color = id === fork.arm ? '#62d8ff' : '#fff078'; ring(at(id), 0.36, 1.75, color, 1); this.gyongyok([fork.from, id], color, time); }
    }
    if (s.shown) ring({ pos: v3.set(s.x, s.y - 0.18, s.z), up: this.alatta(b, i).up }, 0.3, 1.9, COLORS[i], 2);
    this.trail.instanceMatrix.needsUpdate = true;
    this.trail.instanceColor!.needsUpdate = true;
  }
  private gyongyok(ids: readonly number[], color: string, time: number): void {
    const KOZ = 1.55;
    let at = (time * 5.2) % KOZ;
    for (let k = 1; k < ids.length; k++) {
      const a = this.pin(ids[k-1]), c = this.pin(ids[k]), long = a.pos.distanceTo(c.pos), iv = 0.34 + 0.03 * long;
      for (; at < long; at += KOZ) if (at > 0.95 && at < long - 0.95) { const t = at / long; this.parazs.pont(v1.lerpVectors(a.pos, c.pos, t).addScaledVector(a.up, iv * 4 * t * (1 - t) + 0.12), 1.15, color, 0.95); }
      at -= long;
    }
  }
  /** Gyenge gépen a látvány drágább része kimarad: a csillanás, a padlóköd és a por. A játékhoz kellő jelek mind maradnak. */
  reszletes(on: boolean): void { this.reszletgazdag = on; this.hangulat.reszletes(on); this.diszlet.reszletes(on); }
  private reszletgazdag = true;
  /** A test és a terem élete: szívverés, erek, lámpa, villám, a helyi fények és a díszlet. */
  private el(b: BoardState, time: number, dt: number): void {
    const { hangulat: h, bones } = this, ebred = b.phase === 'agy'||b.finalDraw, i = b.turn;
    this.rohan += ((ebred ? 1 : 0) - this.rohan) * (1 - Math.exp(-2.2 * dt));
    const tempo = 1 + 0.75 * this.wake + 1.1 * this.rohan;
    this.actions.alvas.timeScale = 1 + 0.45 * this.wake;
    this.ver += dt * tempo;
    h.ido.value = time; h.leptet(dt); this.nyom.t += dt;
    // Ébredéskor a lámpa pislogva kialszik, és a vihar meg az izzó erek világítanak.
    const huny = b.finalDraw?1:ebred ? smooth((this.t - 0.25) / 1.1) : 0, pislog = ebred && !b.finalDraw && this.t < 1.6 && Math.sin(this.t * 16) > 0.2 ? 0.35 : 0;
    h.lampa.value = 1 - 0.62 * clamp01(huny + pislog);
    // Előbb a lámpa hal meg, a sötétben csap le az első villám: a kettő együtt túl sűrűn villogna.
    if (!ebred) this.vihar = 'nincs';
    else if (this.vihar === 'nincs') { this.vihar = 'csend'; this.diszlet.csend(); }
    else if (this.vihar === 'csend' && this.t >= 1.75) { this.vihar = 'tombol'; this.diszlet.csapas(1); }
    const dobban = Math.exp(-6 * (this.ver % 1)) + 0.5 * Math.exp(-8 * ((this.ver + 0.76) % 1));
    h.ver.value.set(this.ver, clamp01(0.42 + 0.4 * this.wake + 0.7 * this.rohan), 0);
    h.erszin.value.set('#8dff3a').lerp(shade.set('#ff5a1e'), 0.75 * clamp01(this.wake * 0.7 + this.rohan));
    const sziv = bones.sziv ? bones.sziv.getWorldPosition(v1) : v1.set(6.5, 6, 0);
    h.szivhely.value.copy(sziv); sziv.y += 2.2;
    h.feny(0, sziv, 9, '#ff2a3c', 0.25 + 1.1 * dobban * (0.8 + 0.6 * this.wake));
    this.parazs.pont(sziv, 9 + 2 * dobban, '#ff1f35', 0.10 + 0.16 * dobban, 0);
    if (i !== null && this.seats[i].shown) { const s = this.seats[i]; h.feny(1, v2.set(s.x, s.y + 1.6, s.z), 6.5, COLORS[i], 0.42); } else h.feny(1, v2.set(0, -99, 0), 1, '#000000', 0);
    h.feny(2, this.nyom.p, 5.5 + 5 * this.nyom.t, COLORS[this.nyom.slot], 1.5 * Math.exp(-5.5 * this.nyom.t));
    // Az agy a cél: halványan, lassan derengve hívogat.
    v2.copy(this.brain.pos).addScaledVector(this.brain.up, 1.6);
    h.feny(3, v2, 11, ebred ? '#7fd0ff' : '#ff9ad0', (0.34 + 0.16 * Math.sin(time * 2.2)) * (1 + 1.6 * this.rohan));
    // Ébredéskor felizzik a szeme.
    if (this.rohan > 0.02 && bones.szem_j) for (const eye of [bones.szem_j, bones.szem_b]) this.parazs.pont(eye.getWorldPosition(v2).addScaledVector(this.brain.up, 1.2), 7.5 + Math.sin(time * 21), '#ffb21e', 0.75 * this.rohan, 0);
    // Porszemek szállnak a műtőlámpa fényében.
    if (this.reszletgazdag) for (let n = 0; n < 22; n++) {
      const u = (n * 0.618 + time * 0.011 * (1 + n % 3)) % 1, m = (n * 0.377 + time * 0.007) % 1;
      this.parazs.pont(v2.set(-44 + 80 * u, 8 + 13 * m + Math.sin(time * 0.4 + n), -17 + 34 * ((n * 0.2847) % 1) + 2 * Math.sin(time * 0.23 + n * 2)), 0.42, '#ffdca0', 0.5 * h.lampa.value * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(time * 1.3 + n * 5)), 0.6);
    }
    this.csoveg.forEach((p, n) => { const k = n ? 'nyak' : 'kar'; this.elter[k].copy(p.pos).sub(this.csohely[k]); });
    this.diszlet.update(dt, time, { eber: this.wake, rohan: this.rohan, kar: this.elter.kar, nyak: this.elter.nyak, bilincs: this.bilincs.map((p) => p.pos), csavar: this.csoveg[1].pos });
    // Lágy árnyék a bábuk alatt, a bőr síkjában: emelkedéskor szétterül és halványul.
    SLOTS.forEach((n) => {
      const s = this.seats[n], pin = this.alatta(b, n), mag = Math.max(0, s.y - 0.3 - pin.pos.y), r = s.shown ? 1.15 * s.scale * (1 + 0.25 * mag) : 0;
      this.arnyek.setMatrixAt(n, m1.compose(v1.set(s.x, s.y - mag - 0.24, s.z).addScaledVector(pin.up, 0.36), q1.setFromUnitVectors(UP, pin.up), v2.set(r, 1, r)));
    });
    this.arnyek.instanceMatrix.needsUpdate = true;
  }
  /** Melyik mező fölött jár épp a bábu. */
  private alatta(b: BoardState, i: number): Pin {
    const path = b.paths[i], id = (b.phase === 'lepes'||b.phase==='tusszentes') && b.turn === i && path.length > 1 ? path[Math.min(path.length - 1, Math.round(walkAt(this.t, path.length - 1)))] : b.at[i];
    return this.pin(id);
  }

  private seat(b: BoardState, i: number, dt: number): void {
    const s = this.seats[i], path = b.paths[i], seen = this.settled && s.shown, active = b.turn;
    // Aki a soron lévő útjában áll, addig összemegy, hogy a lépések látszódjanak.
    const crowded = active !== null && active !== i && (b.at[active] === b.at[i] || b.paths[active].includes(b.at[i])), there = b.playing[i] && !crowded;
    s.shown = there || (seen && s.scale > 0.05);
    if (!s.shown) { s.scale = 0; return; }
    const moving = path.length > 1 && (b.phase === 'lepes'||b.phase==='tusszentes');
    const at = moving ? walkAt(this.t, path.length - 1) : 0, k = Math.floor(at);
    // Egy gombon többen: kicsit összébb állnak.
    const here = SLOTS.filter((o) => b.playing[o] && b.at[o] === b.at[i] && (b.turn === null || b.at[o] !== b.at[b.turn] || o === b.turn)), n = here.length, side = n > 1 && !(moving && at < path.length - 1) ? here.indexOf(i) - (n - 1) / 2 : 0;
    const size = !there ? 0 : b.turn === i ? 1.08 : n > 1 ? 0.62 : 0.82, target = v1;
    let clip: Clip = 'Idle', up = 0;
    if (moving && at < path.length - 1) {
      const f = at - k, a = this.spot(path[k]), c = this.spot(path[k + 1]);
      target.copy(a).lerp(c, f);
      up = 1.35 * 4 * f * (1 - f);
      clip = 'Jump';
      const angle = Math.atan2(c.x - a.x, c.z - a.z);
      if (at > 0) s.angle += Math.atan2(Math.sin(angle - s.angle), Math.cos(angle - s.angle)) * (1 - Math.exp(-18 * dt));
      if (at <= 0) clip = 'Idle';
    } else {
      target.copy(this.spot(moving ? path[path.length - 1] : b.at[i]));
      s.angle += Math.atan2(Math.sin(-s.angle), Math.cos(-s.angle)) * (1 - Math.exp(-8 * dt));
      if(b.phase==='fog'&&i===b.turn)clip=b.tooth?'Dizzy':'Laugh';
      else if (b.phase === 'szedes' && b.gains.some((g) => g.to === i)) clip = 'Win';
      else if (b.phase === 'helyezes' && b.place[i] === 1) clip = 'Win';
      else if (b.phase === 'helyezes' && b.place[i] !== null && b.place[i] === Math.max(...b.place.map((p) => p ?? 0))) clip = 'Sad';
      else if (b.phase === 'agy') clip = b.wakers.includes(i) ? 'Win' : 'Fear';
    }
    // Akadozó képnél egyszerre több mezőt is átléphet: mindegyik gomb lenyomódik.
    if (k > this.hops[i]) {
      while (this.hops[i] < k) { const id = path[++this.hops[i]], p = this.spot(id); if (id < FIELD_COUNT) this.pushes[id] = 26; this.ijed = Math.min(1, this.ijed + 0.55); this.hangulat.lepes(p); this.nyom.p.copy(p).y += 1; this.nyom.slot = i; this.nyom.t = 0; this.onstep(p, i, this.hops[i] === path.length - 1); }
      s.bump = 0.22;
    }
    const ease = seen ? 1 - Math.exp(-10 * dt) : 1, aside = this.aside[i], lag = this.lag[i];
    if (there) { aside.x += (side * 1.05 - aside.x) * ease; aside.y += ((side ? 0.3 : 0) - aside.y) * ease; }
    target.x += aside.x; target.y += 0.3 + up; target.z += aside.y;
    if (!seen) lag.set(0, 0, 0); else if (this.rebase) lag.set(s.x, s.y, s.z).sub(target); else lag.multiplyScalar(1 - ease);
    s.x = target.x + lag.x; s.y = target.y + lag.y; s.z = target.z + lag.z;
    // Aki most tűnik fel, a semmiből nő meg; a tábla megnyitásakor mindenki rögtön a méretében áll.
    s.scale += (size - s.scale) * (this.settled ? 1 - Math.exp(-10 * dt) : 1);
    s.clip = clip; s.tilt = 0;
    if (b.phase === 'fog' && active === i) {
      const wind = Math.sin(Math.PI * smooth(this.t / .22));
      const recoil = Math.sin(Math.PI * smooth((this.t - .18) / .42));
      s.tilt = -.39 * wind + .29 * recoil;
      s.x += .44 * wind - .48 * recoil;
      s.y += .57 * recoil;
      s.clip = this.t < .19 ? 'Dash' : b.tooth ? (this.t < .45 ? 'Hit' : 'Dizzy') : 'Laugh';
    }
    if (b.phase === 'tusszentes' && moving) {
      const u = at / (path.length - 1);
      s.clip = u === 1 ? 'Dizzy' : 'Fear';
      s.tilt = smooth(u) * Math.PI * 4;
      s.y += 3.2 * Math.sin(Math.PI * u) - up;
    }
    if(b.phase==='mutet'){if(b.gains.some(g=>g.from===i))s.clip='Sad';if(b.gains.some(g=>g.to===i))s.clip='Laugh'}
  }
}

/** A pont csontjainak együttes elmozdulása. */
function skin(p: Pin, out: Matrix4): Matrix4 {
  const { skeleton, bindMatrix, bindMatrixInverse, matrixWorld } = p.mesh, sum = out.elements.fill(0);
  for (let k = 0; k < 4; k++) {
    const w = p.weights[k];
    if (!w) continue;
    const bone = skeleton.bones[p.bones[k]], m = M.multiplyMatrices(bone.matrixWorld, skeleton.boneInverses[p.bones[k]]).elements;
    for (let i = 0; i < 16; i++) sum[i] += m[i] * w;
  }
  return out.multiply(bindMatrix).premultiply(bindMatrixInverse).premultiply(matrixWorld);
}
const M = new Matrix4();

/** Puha árnyékfolt. */
function arnyekanyag(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'arnyek', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; void main(){ float r = length(vU); gl_FragColor = vec4(0.02, 0.01, 0.03, 0.62 * smoothstep(1.0, 0.25, r)); }',
  });
}
/** Világító jelölés a bőrön. Az y irányú nyújtás mondja meg a fajtáját: 1 sima gyűrű, 2 forgó célgyűrű, 3 korong a bábu alatt. */
function gyuruanyag(ido: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    name: 'jelgyuru', transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, uniforms: { uIdo: ido },
    vertexShader: 'varying vec2 vU; varying vec3 vSzin; varying float vMod; void main(){ vU = position.xz; vSzin = instanceColor; vMod = length(instanceMatrix[1].xyz); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vU; varying vec3 vSzin; varying float vMod; uniform float uIdo;
      void main() {
        float r = length(vU), a = atan(vU.y, vU.x), fel = 0.0, mag = 0.0;
        if (vMod < 1.5) { mag = smoothstep(0.62, 0.66, r) * smoothstep(0.80, 0.76, r); fel = exp(-26.0 * pow(r - 0.71, 2.0) * 6.0) * 0.55; }
        else if (vMod < 2.5) {
          float rr = 0.80 + 0.05 * sin(uIdo * 6.0), szag = smoothstep(-0.15, 0.05, sin(a * 6.0 - uIdo * 3.4));
          mag = smoothstep(rr - 0.085, rr - 0.05, r) * smoothstep(rr + 0.055, rr + 0.02, r) * szag + smoothstep(0.52, 0.55, r) * smoothstep(0.64, 0.61, r);
          fel = exp(-14.0 * pow(r - 0.62, 2.0) * 4.0) * 0.55;
        } else { float h = fract(uIdo * 0.9), rr = 0.62; mag = smoothstep(rr - 0.05, rr - 0.01, r) * smoothstep(rr + 0.09, rr + 0.05, r); fel = smoothstep(0.75, 0.2, r) * 0.45 + smoothstep(0.07, 0.0, abs(r - 0.66 - 0.32 * h)) * (1.0 - h) * 0.8; }
        float k = clamp(mag + fel, 0.0, 1.0) * smoothstep(1.0, 0.94, r);
        gl_FragColor = vec4(mix(vSzin, vec3(1.0), mag * 0.18), k);
        #include <colorspace_fragment>
      }`,
  });
}
