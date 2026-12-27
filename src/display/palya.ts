import {
  AnimationMixer, RingGeometry, BoxGeometry, BufferAttribute, Color, CylinderGeometry, InstancedMesh, LatheGeometry, LoopOnce, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, SkinnedMesh, Vector2, Vector3,
  type AnimationAction, type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { parts as named } from '../minigames/diszlet.ts';
import type { Clip, Shot } from '../minigames/view.ts';
import { after, TRACK, FIELD_COUNT, FIELDS, FORKS, GOAL, PARTS, SECTIONS, FIRST, togo, walkAt, walkTime, type BoardState, type Part, type Route } from '../shared/palya.ts';
import { COLORS, MAX_PLAYERS } from '../shared/protocol.ts';
import { Dice, ROLL_TIME } from './kockak.ts';
import { Kapuk } from './kapu.ts';
import { BRAIN, MODEL, REF, SPOTS } from './palyaadat.ts';

const SLOTS = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
/** Az egész test. Fent a felirat, lent a kártyák takarnak, ezért bővebb a kivágás. */
const WHOLE: Shot = { x: -2, y: 5, z: 0, width: 98, height: 67, pitch: 74, fov: 24 };
/** Ekkora dobásig látszik előre az út, amíg valaki soron van. */
const AHEAD = 7;
/** Lépés közben ennyi mező látszik a cél után: a kamera a bábuval tart, és az érkezésre közelít. */
const BEYOND = 2;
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
const shade = new Color(), side = new Vector3(), local = new Quaternion();

/** Egy pont a bőrön: a hozzá legközelebbi csúcs csontjaival mozog. */
interface Pin { mesh: SkinnedMesh; bones: number[]; weights: number[]; rest: Vector3; normal: Vector3; pos: Vector3; up: Vector3 }

/** A csempefal mentazöld, hogy a kék asztal és a zöld test elváljon tőle. A képe sütött, ezért a csúcsok színe szorozza. */
export const BOARD_SKY = '#a9d8cb';
function mint(table: Object3D): void {
  table.traverse((o) => {
    if (!(o instanceof Mesh) || !/nagy/.test(o.name + (o.material as MeshBasicMaterial).name)) return;
    const at = o.geometry.getAttribute('position'), c = new Float32Array(at.count * 3).fill(1);
    for (let i = 0; i < at.count; i++) { v1.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld); if (v1.z < -57 && v1.y > -0.9) c.set([1.45, 1.42, 1.02], i * 3); }
    o.geometry.setAttribute('color', new BufferAttribute(c, 3));
    (o.material as MeshBasicMaterial).vertexColors = true;
  });
}

/** A Páciens a műtőasztalon, rajta a pálya és a bábuk. Minden kép az állapotból és a szakasz kezdete óta eltelt időből áll elő. */
export class BoardScene {
  readonly root = new Object3D();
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
  private spark: InstancedMesh; private sparkAt = 0;
  private wake = 0; private gaze = new Vector3();
  private fresh = true;
  readonly dice = new Dice();
  private kapuk = new Kapuk();
  private trail = new InstancedMesh(new RingGeometry(0.82, 1, 36).rotateX(-Math.PI/2), new MeshBasicMaterial({ toneMapped: false }), 16);
  /** Koppant a kocka, 0-1 erővel. */
  set onknock(f: (force: number) => void) { this.dice.onknock = f; }

  private constructor(body: GLTF, table: Object3D, models: Object3D) {
    this.root.add(body.scene, table);
    mint(table);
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
    for (const name of ['szem_j', 'szemhej_j', 'all', 'sziv']) {
      const bone = this.bones[name];
      if (bone) this.base.push({ bone, turn: bone.quaternion.clone(), scale: bone.scale.clone() });
    }
    this.root.updateMatrixWorld(true);
    for (const s of skins) s.skeleton.update();
    const vertices = skins.filter((s) => !/reszlet/i.test(s.name + (s.material as MeshBasicMaterial).name)).map((mesh) => {
      const n = mesh.geometry.getAttribute('position').count, at = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v1).applyMatrix4(mesh.matrixWorld); at.set([v1.x, v1.y, v1.z], i * 3); }
      // A régi gombok árnyékát is tartalmazó fénytérkép korrekciója a bőrön.
      // A maszk az alvó pózban készül, így rá van rögzítve a mozgó testre.
      const material = mesh.material as MeshBasicMaterial;
      if (material.map) {
        const mask = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          const x = at[3*i], y = at[3*i+1], z = at[3*i+2];
          let dist = 10, nearest = 0;
          for (let k=0; k<SPOTS.length; k++) {
            const p = SPOTS[k], d = (x-p[0])**2 + (y-p[1])**2 + (z-p[2])**2;
            if (d < dist) { dist = d; nearest = k; }
          }
          const tone = /ruha/i.test(material.name) ? [0.09,0.11,0.15] :
            nearest < 11 ? [0.27,0.30,0.24] : nearest >= 44 && nearest <= 63 ? [0.22,0.14,0.17] :
            nearest >= 71 && nearest <= 90 ? [0.19,0.16,0.22] : [0.375,0.42,0.265];
          mask.set([...tone, clamp01((2.8 - Math.sqrt(dist)) / 1.15)], i*4);
        }
        mesh.geometry.setAttribute('undertone',new BufferAttribute(mask,4));
        material.onBeforeCompile = shader => {
          shader.vertexShader = 'attribute vec4 undertone; varying vec4 vTone;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = undertone;');
          shader.fragmentShader = 'varying vec4 vTone;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            float shade = dot(diffuseColor.rgb,vec3(0.30,0.59,0.11)) / max(0.05,dot(vTone.rgb,vec3(0.30,0.59,0.11)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vTone.rgb * (0.936 + 0.06 * shade), vTone.a * (1.0 - smoothstep(0.40, 0.96, shade)));
          `);
        };
      }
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

    const geometry = buttons(), look = () => new MeshStandardMaterial({ name: 'gomb', vertexColors: true, roughness: 0.38 });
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
    for (const o of Object.values(pieces)) o.removeFromParent();
    for (const id of of.resz) {
      const node = new Object3D(), model = pieces[FIELDS[id].part!].clone();
      model.position.set(0, 0, 0); node.add(model); node.scale.setScalar(0.50);
      this.goodies.push({ node, id });
      this.root.add(node);
    }
    this.spark = new InstancedMesh(new CylinderGeometry(0.1, 0.1, 1, 5), new MeshBasicMaterial({ color: '#c9f3ff', toneMapped: false }), 10);
    this.spark.frustumCulled = false;
    this.trail.frustumCulled = false;
    this.root.add(this.thread, this.spark, this.dice.root, this.trail, this.kapuk.root);
    this.follow();
  }

  static async load(get: (name: string) => Promise<GLTF>): Promise<BoardScene> {
    const [body, table, models] = await Promise.all([get('labor/paciens'), get('labor/paciens-asztal'), get('labor/testresz')]);
    return new BoardScene(body, table.scene, models.scene);
  }

  /** Új képernyő: a kamera a teljes testről indul. */
  open(): void {
    this.board = null; this.key = ''; this.fresh = true; this.settled = false;
    this.wake = 0; this.gaze.set(0, 0, 0);
    this.dips.fill(0); this.pushes.fill(0); this.dice.reset();
  }
  set(b: BoardState): void {
    const key = [b.round, b.phase, b.page, b.turn].join('.');
    if (key !== this.key) {
      this.key = key; this.t = 0; this.lastFrame = performance.now();
      this.hops.fill(0); this.rolled = 0; this.rebase = true;
      const id = b.phase === 'agy' ? 'ebredes' : 'alvas';
      this.animate(id);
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
    this.wantCenter = b.phase === 'agy' ? { x: 0.6, y: 0.6 } : b.phase === 'szabaly' ? { x: 0.58, y: 0.62 } : b.turn === null ? { x: 0.55, y: 0.46 } : { x: 0.54, y: 0.52 };
    if (this.fresh) { Object.assign(this.shot, { yaw: 0 }, this.want); Object.assign(this.center, this.wantCenter); this.fresh = false; }
  }
  /** A szerver órája szerint: aki lépés közben nyitja meg vagy frissíti a kijelzőt, az is ott látja a bábut, ahol tart. */
  sync(left: number | null): void {
    const b = this.board;
    if (!b || b.turn === null || b.phase !== 'lepes' || left === null) return;
    const path = b.paths[b.turn], t = walkTime([path]) - left, drift = t - this.t;
    if (Math.abs(drift) <= DRIFT) { this.t += drift * 0.08; return; }
    this.t = t; this.rebase = true;
    this.hops[b.turn] = Math.floor(walkAt(t, path.length - 1));
    this.want = this.frame(b);
  }
  private animate(name: string): void {
    if (name === this.playing && name === 'alvas') return;
    const from = this.actions[this.playing], to = this.actions[name];
    to.reset().setEffectiveWeight(1).play();
    if (from !== to) from.crossFadeTo(to, 0.25, false);
    this.playing = name;
  }

  /** Mit mutasson a kamera: közeli kép csak ott, ahol épp történik valami. */
  private frame(b: BoardState): Shot {
    if (b.phase === 'szabaly') return b.page === 0 ? { x: 14, y: 4, z: -4, width: 62, height: 42, pitch: 44, fov: 26, yaw: -12 } : b.page === 1 ? { x: -9, y: 4, z: 2, width: 62, height: 40, pitch: 52, fov: 26 } : b.page === 2 ? { x: -28, y: 3, z: 4, width: 50, height: 32, pitch: 46, fov: 26, yaw: 8 } : { x: 8, y: 3, z: 2, width: 50, height: 32, pitch: 50, fov: 26 };
    if (b.phase === 'agy') return { x: 9, y: 11, z: -5, width: 58, height: 40, pitch: 20, fov: 28, yaw: -40 };
    if (b.turn === null) return WHOLE;
    // Ugyanabból a szögből nézünk végig az egész úton, a dobás alatt is.
    if (b.phase === 'szedes' && !this.fresh) return this.want;
    // Lépés közben a hátralévő út látszik. Már dobás előtt látszik, meddig juthat el egy nagy dobással, és hol van a következő kapu.
    const path = b.paths[b.turn], walks = path.length > 1, ids = walks ? path.slice(Math.min(this.hops[b.turn], path.length - 2)) : [b.at[b.turn]];
    for (let id = ids[ids.length - 1], n = 0; n < (walks ? BEYOND : AHEAD) && id < GOAL; n++) { id = after(id, [b.route[b.turn][0] ?? false, b.route[b.turn][1] ?? false])!; ids.push(id); }
    if (b.phase === 'ut') {
      const fork = FORKS[b.fork[b.turn]!];
      ids.push(fork.from, fork.short, fork.arm);
    }
    const points = ids.map(id => this.spot(id));
    const bounds = (key: 'x' | 'y' | 'z') => {
      const coords = points.map(p => p[key]), min = Math.min(...coords), max = Math.max(...coords);
      return { mid: (min + max)/2, range: max-min };
    };
    const x = bounds('x'), y = bounds('y'), z = bounds('z');
    const height = Math.max(23, (z.range + 9 + y.range * 0.45) * 1.65);
    return { x: x.mid, y: y.mid + 1.4, z: z.mid, width: Math.max(34, x.range + 14), height, pitch: 70, fov: 23 };
  }
  spot(id: number): Vector3 { return id >= GOAL ? this.brain.pos : this.pins[id].pos; }
  /** Hol áll most a bábu: a feliratokhoz. */
  head(slot: number): Vector3 { const s = this.seats[slot]; return v3.set(s.x, s.y + 3.4 * s.scale, s.z); }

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
    this.face(b, dt, time);
    this.root.updateMatrixWorld(true);
    this.follow();
    this.dress(b, dt, time);
    if (b.turn !== null && b.dice[b.turn]) this.rolled += elapsed;
    for (const i of SLOTS) this.seat(b, i, dt);
    this.rebase = false; this.settled = true;
    this.markPath(b, time);
    this.kapuk.update(b, (id) => this.spot(id), this.brain.pos, time, elapsed, Math.max(0.8, Math.min(1.25, this.shot.height / 42)), b.turn === null ? null : this.seats[b.turn]);
    this.lightning(time);
    this.dice.update(elapsed);
    const k = 1 - Math.exp(-3.8 * elapsed), s = this.shot, w = this.want;
    s.x = lerp(s.x, w.x, k); s.y = lerp(s.y, w.y, k); s.z = lerp(s.z, w.z, k); s.width = lerp(s.width, w.width, k); s.height = lerp(s.height, w.height, k); s.pitch = lerp(s.pitch, w.pitch, k); s.fov = lerp(s.fov, w.fov, k); s.yaw = lerp(s.yaw ?? 0, w.yaw ?? 0, k);
    this.center.x = lerp(this.center.x, this.wantCenter.x, k); this.center.y = lerp(this.center.y, this.wantCenter.y, k);
  }

  /** A fél szeme az éllovast követi, és minél közelebb jár valaki az agyhoz, annál éberebb. A szája kinyílik, amikor fogat húznak benne, és rácsapódik a rossz fognál. */
  private face(b: BoardState, dt: number, time: number): void {
    if (this.playing === 'ebredes') return;
    const lead = SLOTS.filter((i) => b.playing[i]).sort((x, y) => togo[b.at[x]] - togo[b.at[y]])[0], { bones } = this;
    if (lead === undefined || !bones.szem_j) return;
    const slow = 1 - Math.exp(-5 * dt), near = clamp01(1 - togo[b.at[lead]] / 30);
    this.wake += (near - this.wake) * slow;
    const slot = b.turn ?? lead;
    const target = this.gaze.lengthSq() === 0 ? this.spot(b.at[slot]) : this.head(slot);
    if (this.gaze.lengthSq() === 0) this.gaze.copy(target); else this.gaze.lerp(target, slow);
    // A két szem köti össze a fej jobb irányát: ekörül nyílik a szemhéj és az állkapocs.
    bones.szem_j.getWorldPosition(side).sub(bones.szem_b.getWorldPosition(v3)).normalize();
    this.turn(bones.szemhej_j, side, -(10 + 34 * this.wake + 5 * Math.sin(time * 1.7)) * Math.PI / 180);
    const eye = bones.szem_j, from = v2.copy(UP).applyQuaternion(eye.getWorldQuaternion(q1).normalize()), to = v3.copy(this.gaze).sub(eye.getWorldPosition(v1)).normalize();
    q2.setFromUnitVectors(from, to);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(q2.w)));
    if (angle > 0.5) q2.slerp(q1.identity(), 1 - 0.5 / angle);
    this.world(eye, q2);
  }
  private turn(bone: Object3D, axis: Vector3, angle: number): void { this.world(bone, q2.setFromAxisAngle(axis, angle)); }
  /** Világbeli elforgatás egy csonton, a mozgása tetejére. */
  private world(bone: Object3D, turn: Quaternion): void {
    // A légzés nem egyenletesen nyújtja a szülőt. A forgatás nem vihet át ebből méretváltozást.
    bone.parent!.getWorldQuaternion(q1).normalize();
    bone.quaternion.premultiply(local.copy(q1).invert().multiply(turn).multiply(q1)).normalize();
  }

  /** A gombok a bőrrel együtt mozognak. */
  private follow(): void {
    for (const p of this.pins) { skin(p, m1); p.pos.copy(p.rest).applyMatrix4(m1); p.up.copy(p.normal).transformDirection(m1); }
    skin(this.brain, m1); this.brain.pos.copy(this.brain.rest).applyMatrix4(m1); this.brain.up.copy(this.brain.normal).transformDirection(m1);
  }
  private dress(b: BoardState, dt: number, time: number): void {
    // Csillapított rugó, kis lépésekben, hogy akadozó képnél se szálljon el.
    for (let i = 0; i < FIELD_COUNT; i++) if (this.dips[i] || this.pushes[i]) {
      for (let n = 0; n < 4; n++) { this.pushes[i] += (-420 * this.dips[i] - 11 * this.pushes[i]) * dt / 4; this.dips[i] += this.pushes[i] * dt / 4; }
      if (Math.abs(this.dips[i]) + Math.abs(this.pushes[i]) < 0.002) this.dips[i] = this.pushes[i] = 0;
    }
    for (const { mesh, ids } of this.kinds) {
      ids.forEach((id, n) => {
        const p = this.pins[id], dip = this.dips[id];
        q1.setFromUnitVectors(UP, p.up);
        mesh.setMatrixAt(n, m1.compose(v1.copy(p.pos).addScaledVector(p.up, -0.3 * dip), q1, v2.set(0.78 + 0.1 * dip, 1, 0.78 + 0.1 * dip)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.links.forEach(([x, y], n) => {
      // Gombtól gombig, a szélüktől: a jeleken ne menjen át.
      const a = this.pins[x], c = this.pins[y], long = a.pos.distanceTo(c.pos), cut = Math.min(0.45, 0.82 / long), mid = v3.copy(a.pos).add(c.pos).multiplyScalar(0.5).addScaledVector(a.up, 0.16 + 0.03 * long);
      this.bar(this.thread, n * 2, ends[0].copy(a.pos).lerp(mid, cut * 2), mid); this.bar(this.thread, n * 2 + 1, mid, ends[1].copy(c.pos).lerp(mid, cut * 2));
    });
    this.thread.instanceMatrix.needsUpdate = true;
    for (const { node, id } of this.goodies) {
      const p = this.pins[id], busy = SLOTS.some((i) => b.playing[i] && b.at[i] === id);
      node.visible = !busy && (b.turn === null || b.paths[b.turn].length === 0 || b.paths[b.turn].includes(id));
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
      const next = after(path[path.length - 1], way);
      if (next === null) break;
      path.push(next);
    }
    return path;
  }
  /** Világos gyűrű jelöli a hátralévő lépéseket, színes az aktív bábut. A célmező a játékos színében lüktet. */
  private markPath(b: BoardState, time: number): void {
    this.trail.count = 0;
    if (b.turn === null) return;
    const i = b.turn, s = this.seats[i], path = this.route(b);
    const ring = (x: number, y: number, z: number, size: number, color: string) => {
      const n = this.trail.count++;
      this.trail.setMatrixAt(n, m1.makeScale(size, 1, size).setPosition(x,y,z));
      this.trail.setColorAt(n, shade.set(color));
    };

    for (let k = this.hops[i] + 1; k < path.length; k++) {
      const p = this.spot(path[k]);
      ring(p.x, p.y + 0.5, p.z, k === path.length-1 ? 1.25 : 0.98, '#fff078');
      if (k === path.length - 1) ring(p.x, p.y + 0.46, p.z, 1.68 + 0.14 * Math.sin(time * 6), COLORS[i]);
    }
    if (b.phase === 'ut') {
      const fork = FORKS[b.fork[i]!];
      for (const id of [fork.arm,fork.short]) {
        const p = this.spot(id);
        ring(p.x,p.y + 0.5,p.z,1.22,id === fork.arm ? '#62d8ff' : '#fff078');
      }
    }
    ring(s.x, s.y+0.12, s.z, 1.38, COLORS[i]);
    this.trail.instanceMatrix.needsUpdate = true;
    this.trail.instanceColor!.needsUpdate = true;
  }
  private lightning(time: number): void {
    if (time < this.sparkAt) return;
    this.sparkAt = time + 0.06 + (Math.random() < 0.12 ? 0.9 : 0);
    const off = this.sparkAt - time > 0.5, a = new Vector3(27, 7.4, -31.5), c = new Vector3(36, 6.4, -28.5), joints = Array.from({ length: 11 }, (_, i) => a.clone().lerp(c, i / 10).add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(i % 10 ? 1.3 : 0)));
    this.spark.visible = !off;
    for (let i = 0; i < 10; i++) this.bar(this.spark, i, joints[i], joints[i + 1]);
    this.spark.instanceMatrix.needsUpdate = true;
  }

  private seat(b: BoardState, i: number, dt: number): void {
    const s = this.seats[i], path = b.paths[i], seen = this.settled && s.shown, active = b.turn;
    // Aki a soron lévő útjában áll, addig összemegy, hogy a lépések látszódjanak.
    const crowded = active !== null && active !== i && (b.at[active] === b.at[i] || b.paths[active].includes(b.at[i])), there = b.playing[i] && !crowded;
    s.shown = there || (seen && s.scale > 0.05);
    if (!s.shown) { s.scale = 0; return; }
    const moving = path.length > 1 && b.phase === 'lepes';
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
      if (b.phase === 'szedes' && b.gains.some((g) => g.to === i)) clip = 'Win';
      else if (b.phase === 'helyezes' && b.place[i] === 1) clip = 'Win';
      else if (b.phase === 'helyezes' && b.place[i] !== null && b.place[i] === Math.max(...b.place.map((p) => p ?? 0))) clip = 'Sad';
      else if (b.phase === 'agy') clip = b.wakers.includes(i) ? 'Win' : 'Fear';
    }
    // Akadozó képnél egyszerre több mezőt is átléphet: mindegyik gomb lenyomódik.
    if (k > this.hops[i]) {
      while (this.hops[i] < k) { const id = path[++this.hops[i]]; if (id < FIELD_COUNT) this.pushes[id] = 26; }
      s.bump = 0.22;
      this.want = this.frame(b);
    }
    const ease = seen ? 1 - Math.exp(-10 * dt) : 1, aside = this.aside[i], lag = this.lag[i];
    if (there) { aside.x += (side * 1.05 - aside.x) * ease; aside.y += ((side ? 0.3 : 0) - aside.y) * ease; }
    target.x += aside.x; target.y += 0.3 + up; target.z += aside.y;
    if (!seen) lag.set(0, 0, 0); else if (this.rebase) lag.set(s.x, s.y, s.z).sub(target); else lag.multiplyScalar(1 - ease);
    s.x = target.x + lag.x; s.y = target.y + lag.y; s.z = target.z + lag.z;
    // Aki most tűnik fel, a semmiből nő meg; a tábla megnyitásakor mindenki rögtön a méretében áll.
    s.scale += (size - s.scale) * (this.settled ? 1 - Math.exp(-10 * dt) : 1);
    s.clip = clip; s.tilt = 0;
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
