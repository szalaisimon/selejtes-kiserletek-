import {
  AddEquation, BufferGeometry, CanvasTexture, CircleGeometry, Color, CustomBlending, Float32BufferAttribute, Group, LinearFilter, MathUtils, Mesh, MeshBasicMaterial, Object3D, OneMinusSrcAlphaFactor,
  RepeatWrapping, Shape, ShapeGeometry, Sprite, SpriteMaterial, SrcAlphaFactor, SRGBColorSpace, TextureLoader, Vector3, type MeshStandardMaterial, type Quaternion,
} from 'three';
import { Kedv, Rugo } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import { backdrop, disc, ENAMEL, fixedCamera, INK, OVERSCAN, parts, plain, shadowCatcher } from '../diszlet.ts';
import type { Clip, Load, Pose, Shot, View, ViewContext } from '../view.ts';
import { nevtabla } from '../nevtabla.ts';
import { DOOR, JARATOK, ROW_Z, SCOLD, SCOLD_LENGTH, type LiftState } from './state.ts';

const GAS = '#a3bd62';
/** A figurák bőre és hasa, a modellek csúcsszíneiből. */
const SKIN = ['#ef2929', '#1c76ef', '#efb51c', '#29c144', '#a945ef', '#ef6911'], TUMMY = ['#f3a38f', '#b7bdec', '#ecd49a', '#a9e79c', '#d9b3f8', '#efc78c'];
const BACK = -2.6, DOOR_W = 3.7, DOOR_H = 4.75, BOSS_Z = -1.35, ROOM = 6.2, FLOORS = 5;
/** Ennyi zajnál vált a tábla ERESZD!-ről CSEND!-re. Magasabban, mint ahol baj van, hogy legyen idő elengedni. */
const SIGN = 0.6;
/** A szekrény képe (art/labor/lift.py, `csik`): 32 egység széles, 24 egységenként ismétlődik, és alul a -10-es magasságnál kezdődik. */
const STRIP = { width: 32, tall: 24, bottom: -10 };
/** Minden, ami a fülkéhez tartozik, csendben ennyire sötétül el: csak a figurák és az ellenőr maradnak fényben. */
const HUSH = new Color('#7f97b4'), LIT = new Color('#ffffff');
const { lerp } = MathUtils, ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Halad a cél felé, túllendül, aztán megáll: ettől kocsonyás a has. */
class Spring {
  v = 0;
  constructor(public x: number, private stiff: number, private damp: number) {}
  to(goal: number, dt: number): number {
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((goal - this.x) * this.stiff - this.v * this.damp) * h; this.x += this.v * h; }
    return this.x;
  }
}
const at = <T extends Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };

interface Joint { bone: Object3D; p: Vector3; q: Quaternion; s: Vector3 }
const keep = (j: Joint) => { j.p.copy(j.bone.position); j.q.copy(j.bone.quaternion); j.s.copy(j.bone.scale); };
const put = (j: Joint) => { j.bone.position.copy(j.p); j.bone.quaternion.copy(j.q); j.bone.scale.copy(j.s); };

/** Egy figura csontjai, amiket itt átállítunk. A rajzolás után visszakapják a sajátjukat, hogy más játékban ne maradjanak így. */
class Rig {
  private body: Object3D; private head: Object3D; private loose: Object3D[];
  private own: Joint[] = []; private still: Joint[] = [];
  private bent = false;
  constructor(node: Object3D) {
    this.body = node.getObjectByName('body')!; this.head = node.getObjectByName('head')!;
    this.loose = this.body.children.filter((c) => /^(arm|head)/.test(c.name));
    node.getObjectByName('root')!.traverse((bone) => { for (const list of [this.own, this.still]) list.push({ bone, p: bone.position.clone(), q: bone.quaternion.clone(), s: bone.scale.clone() }); });
  }
  /** `fat` 0 lapos, 1 tele: a törzs nő, a fej és a karok a felszínén maradnak a saját méretükben. `frozen`: megáll a mozdulat közben. */
  bend(fat: number, look: number, frozen: boolean): void {
    this.own.forEach(keep);
    this.still.forEach(frozen ? put : keep);
    this.bent = true;
    const wide = 0.72 + 1.2 * fat, tall = 0.86 + 1.2 * fat, deep = 0.62 + 1.1 * fat, { body } = this;
    body.scale.x *= wide; body.scale.y *= tall; body.scale.z *= deep;
    body.position.y += 0.34 * (tall - 1);
    for (const b of this.loose) { b.scale.x /= wide; b.scale.y /= tall; b.scale.z /= deep; }
    this.head.rotation.y += look;
  }
  restore(): void { if (this.bent) { this.bent = false; this.own.forEach(put); } }
}


const meshes = (o: Object3D): Mesh[] => { const all: Mesh[] = []; o.traverse((m) => { if (m instanceof Mesh) all.push(m); }); return all; };
/** Ugyanaz a rész saját anyagokkal, hogy a festése másra ne hasson. */
function own(o: Object3D): Object3D {
  const mine = new Map<unknown, MeshStandardMaterial>();
  for (const m of meshes(o)) { if (!mine.has(m.material)) mine.set(m.material, (m.material as MeshStandardMaterial).clone()); m.material = mine.get(m.material)!; }
  return o;
}
const skin = (o: Object3D, material: string, color: string) => { for (const m of meshes(o)) { const s = m.material as MeshStandardMaterial; if (s.name.startsWith(material)) s.color.set(color); } };

/** Pecsét a figura fölött: kezdőként is rögtön látszik, ki bukott le, akkor is, ha többen vannak. */
function stamp(color: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new CanvasTexture(c);
  c.width = 512; c.height = 150; map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, toneMapped: false, depthTest: false })); sprite.renderOrder = 9; sprite.visible = false;
  let was = '';
  return { sprite, draw(text: string) {
    if (text === was) return; was = text;
    g.clearRect(0, 0, 512, 150); g.fillStyle = INK; g.beginPath(); g.roundRect(6, 6, 500, 138, 34); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(18, 18, 476, 114, 24); g.fill();
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 100px Tabla, sans-serif'; g.fillText(text, 256, 80, 440);
    map.needsUpdate = true;
  } };
}

/** A szekrény, amelyben a lift jár: a fülke képe mögött fut, az ablakokon át és a két oldalon látszik. A közepe messzebb van, ezért kisebb és lassabb. */
async function shelves(shot: Shot): Promise<Mesh<BufferGeometry, MeshBasicMaterial>> {
  const map = await new TextureLoader().loadAsync('/models/labor/lift-akna.webp'), { tall, pitch } = fixedCamera(shot);
  map.colorSpace = SRGBColorSpace; map.generateMipmaps = false; map.minFilter = LinearFilter; map.wrapT = RepeatWrapping;
  const h = tall * OVERSCAN / 2, w = h * 16 / 9, at: number[] = [], uv: number[] = [];
  for (const [x0, x1, scale] of [[-w, -7.5, 1.14], [-7.5, 7.5, 0.89], [7.5, w, 1.14]]) {
    for (const [x, y] of [[x0, -h], [x1, -h], [x1, h], [x0, -h], [x1, h], [x0, h]]) {
      at.push(x, y, 0);
      uv.push(x / STRIP.width + 0.5, (shot.y + y / scale - STRIP.bottom) / STRIP.tall);
    }
  }
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2));
  const m = new Mesh(g, new MeshBasicMaterial({ map, toneMapped: false, depthTest: false, depthWrite: false }));
  m.position.set(shot.x, shot.y, shot.z); m.rotation.x = -pitch;
  m.renderOrder = -110; m.frustumCulled = false;
  return m;
}

export async function loadLift(load: Load): Promise<View<LiftState>> {
  const shot: Shot = { x: 0, y: 3.492, z: ROW_Z, width: 17.3, height: 7.5, pitch: 5, fov: 20, tavol: 1.45 };
  const [shaft, wall, model] = await Promise.all([shelves(shot), backdrop('lift', shot), load('labor/lift')]);
  const wallPaint = wall.material as MeshBasicMaterial, rest = wall.position.clone();
  // A fülke képének átlátszó ablakai vannak. Nem `transparent`, mert akkor a tömör tárgyak után, rájuk rajzolódna.
  Object.assign(wallPaint, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor });

  const p = parts(model, 'ajto_b', 'ajto_j', 'lampa_b', 'lampa_j', 'zajmero_tu', 'jelzo_be', 'jelzo_ki', 'pok', 'kialtas', 'gaz', 'has',
    'ellenor', 'ellenor_kar', 'ellenor_fej', 'ellenor_szem', 'ellenor_pupilla', 'ellenor_szemhej', 'ellenor_szaj', 'ellenor_kalap', 'ellenor_ful_b', 'ellenor_ful_j');
  const floors = Array.from({ length: FLOORS }, (_, i) => model.getObjectByName(`emelet_${i}_be`)!);
  const root = new Group(), cabin = new Group();
  // Hátfal az ajtó nyílásával: láthatatlan, de eltakarja, ami mögé csúszik vagy repül.
  const s = new Shape();
  s.moveTo(-14, -6); s.lineTo(-DOOR_W / 2, -6); s.lineTo(-DOOR_W / 2, DOOR_H); s.lineTo(DOOR_W / 2, DOOR_H); s.lineTo(DOOR_W / 2, -6); s.lineTo(14, -6); s.lineTo(14, 16); s.lineTo(-14, 16);
  const mask = at(new Mesh(new ShapeGeometry(s), new MeshBasicMaterial({ colorWrite: false })), 0, 0, BACK);
  mask.renderOrder = -50;

  const leaves = [p.ajto_b, p.ajto_j], lamps = [p.lampa_b, p.lampa_j];
  // Ami a fülkével együtt sötétül: saját anyaggal és az eredeti színével.
  const dimmed = [...leaves, ...lamps, p.zajmero_tu, p.pok].flatMap((o) => meshes(own(o))).map((mesh) => {
    const m = mesh.material as MeshStandardMaterial;
    return { mesh, color: m.color.clone(), glow: m.emissiveIntensity };
  });
  for (const o of [...leaves, ...lamps, p.zajmero_tu, p.pok, p.jelzo_be, p.jelzo_ki, p.kialtas, p.gaz, ...floors]) for (const m of meshes(o)) m.castShadow = false;
  const boss = {
    root: p.ellenor, arm: p.ellenor_kar, head: p.ellenor_fej, eye: p.ellenor_szem, pupil: p.ellenor_pupilla, lid: p.ellenor_szemhej, mouth: p.ellenor_szaj, hat: p.ellenor_kalap,
    ears: [p.ellenor_ful_b, p.ellenor_ful_j],
  }, hatY = boss.hat.position.y;
  const shout = p.kialtas;
  const glow = (o: Mesh, opacity: number) => { const m = o.material as MeshBasicMaterial; m.transparent = true; m.opacity = opacity; m.depthWrite = false; return o; };
  const halos = SKIN.map(() => glow(new Mesh(new CircleGeometry(1, 48), plain(ENAMEL)), 0.8)), stamps = SKIN.map(stamp), puddles = SKIN.map(() => glow(disc(ENAMEL, 1.25), 0.75));
  const clouds = SKIN.map(() => { const c = p.gaz.clone(); skin(c, 'gaz', GAS); return c; });
  const paunches = SKIN.map((c, i) => { const hold = new Group(), ball = own(p.has.clone()); skin(ball, 'has_bor', c); skin(ball, 'has_folt', TUMMY[i]); hold.add(ball); return hold; });
  cabin.add(...leaves, ...lamps, p.zajmero_tu, p.jelzo_be, p.jelzo_ki, p.pok, ...floors, boss.root, ...halos, ...puddles);
  const ground = shadowCatcher(15.3, 5.2, 0, 0, 0, 0.32);
  root.add(shaft, wall, mask, ground, cabin, shout, ...clouds, ...paunches, ...stamps.map((o) => o.sprite));

  const tabla = await nevtabla(root, JARATOK.map((j) => j.nev), 0.62, shot); tabla.node.position.set(0, 5.6, 1.6);
  const tint = new Color();
  const bellies = Array.from({ length: 6 }, () => new Spring(0.6, 190, 9)), looks = Array(6).fill(0), puffs = Array(6).fill(0), leans = Array(6).fill(0);
  const ears = new Spring(0, 260, 14), needle = new Spring(1, 420, 24);
  const kedv = new Kedv(6);
  /** Megálláskor és induláskor a kabin a kötelén rugózik egyet. */
  const kotel = new Rugo(0, 3.2, 0.3), ugral = Array(6).fill(0), hopp = Array(6).fill(0);
  let rigs: Rig[] = [], lost: number[] = [], swing = 0, yaw = Math.PI, point = 0, ride = 0, dim = 0, moz = 0, fazis = '';

  const restore = () => { for (const r of rigs) r.restore(); };
  // A figurák után, a képkocka legvégén.
  shaft.onBeforeRender = restore;

  /** A kirepülő lufi útja: cikázik a kabinban, aztán ki az ajtón, el az ellenőrrel együtt. A hasa közepe körül pörög. `k` 0-1. */
  const spin = new Vector3();
  const fly = (p: Pose, k: number, i: number) => {
    const bump = DOOR.bump / DOOR.out, inside = smooth(k / bump), away = clamp01((k - bump) / (1 - bump)), wild = Math.sin(Math.min(1, k / bump) * Math.PI), room = ROOM;
    const x = MathUtils.clamp(lerp(p.x, 0, inside) + Math.sin(k * 21 + i) * room * wild, -room, room), y = lerp(1.1, 2.5, inside) + Math.abs(Math.sin(k * 15 + i)) * 2.4 * wild + away * 0.4;
    p.node.rotation.set(k * 9, k * 7, k * 22);
    spin.set(0, 1.1, 0).applyEuler(p.node.rotation);
    p.node.position.set(x, y, lerp(ROW_Z, BACK, inside) + 1.2 * wild - away * 15).sub(spin);
  };

  return {
    root, shot, background: '#d9efe8', shadows: true,
    reset() { kedv.reset(); kotel.ide(0); ugral.fill(0); hopp.fill(0); moz = 0; fazis = ''; bellies.forEach((b) => { b.x = 0.6; b.v = 0; }); looks.fill(0); puffs.fill(0); leans.fill(0); yaw = Math.PI; point = dim = 0; needle.x = 1; needle.v = 0; ears.x = ears.v = 0; },
    update({ phase, t, round, loud, floor, belly, gas, caught, near, laugh, jarat }: LiftState, { poses, time, dt }: ViewContext) {
      if (!rigs.length) rigs = poses.map((p) => new Rig(p.node));
      restore();
      tabla.mutat(jarat, phase === 'be' && t > (round ? 0.9 : 0) || (phase === 'megy' && t < 0.5 && floor > 1 && loud < 1), dt, time);
      const scold = phase === 'szidas', moving = phase === 'megy' ? loud : 0, quiet = phase === 'csend' || phase === 'ajto' || scold, flying = phase === 'repul';
      const k = flying ? t / DOOR.out : 0, back = phase === 'be' && round > 0;
      if (flying) lost = caught;

      // A zaj: minden, ami a kabinban lóg vagy zörög. Csendben egyszerre megáll.
      swing += dt * 8.5 * (0.35 + 0.65 * moving);
      if (phase !== fazis) { if (phase === 'csend') kotel.lok(1.1); else if (phase === 'megy') kotel.lok(-0.7); fazis = phase; }
      // A lengés gyorsan elhal, nem fagy meg; a két menet közt épp csak ringanak a lámpák.
      moz += (Math.max(moving, quiet ? 0 : 0.1) - moz) * ease(quiet ? 16 : 12, dt);
      const shake = moving * 0.05, sx = Math.sin(time * 83) * shake, sy = Math.sin(time * 71 + 1) * shake + kotel.fele(0, dt);
      cabin.position.set(sx, sy, 0);
      wall.position.set(rest.x + sx, rest.y + sy, rest.z);
      dim += ((quiet ? 1 : phase === 'megy' ? (1 - loud) * 0.75 : 0) - dim) * ease(18, dt);
      tint.lerpColors(LIT, HUSH, dim);
      wallPaint.color.copy(tint); shaft.material.color.copy(tint);
      for (const { mesh, color, glow } of dimmed) { const m = mesh.material as MeshStandardMaterial; m.color.copy(color).multiply(tint); m.emissiveIntensity = glow * (1 - 0.9 * dim); }
      lamps.forEach((l, i) => { l.rotation.z = Math.sin(swing + i * 0.5) * 0.45 * moz; });
      p.pok.rotation.z = Math.sin(swing * 0.8 + 1) * 0.3 * moz;
      p.pok.scale.y = 1 + Math.sin(swing * 1.7) * 0.12 * moz;
      p.zajmero_tu.rotation.z = needle.to(1 - 2 * loud, dt) + Math.sin(time * 61) * 0.07 * moving;
      // A szekrény csak akkor fut felfelé a fülke mögött, ha a lift is megy.
      ride = (ride + dt * 13 * moving) % STRIP.tall;
      shaft.material.map!.offset.y = -ride / STRIP.tall;
      const loudSign = loud > SIGN;
      p.jelzo_be.visible = loudSign && phase === 'megy';
      p.jelzo_ki.visible = quiet && !loudSign || phase === 'megy' && !loudSign && t > 0.3;
      floors.forEach((f, i) => { f.visible = i === floor; });
      const open = flying ? 1 : phase === 'ajto' ? smooth((t - DOOR.open) / 0.5) : back ? 1 - smooth((t - 0.75) / 0.35) : 0;
      leaves.forEach((l, i) => { l.position.x = (i ? 1 : -1) * (DOOR_W / 4 + open * (DOOR_W / 2)); });

      // Az ellenőr az ajtót nézi, a füle a csendben felmered. A lebukóhoz odafordul, és üvölt.
      // Ha többen buktak le, mindegyikre pontosan egyszer néz rá.
      const victim = !caught.length || flying ? -1 : scold ? caught[Math.min(caught.length - 1, Math.floor(t / (SCOLD_LENGTH - SCOLD.back) * caught.length))] : caught[Math.floor(t / 0.6) % caught.length], vx = victim < 0 ? 0 : poses[victim].x;
      const face = victim >= 0 && (phase === 'ajto' ? t > 0.75 : t < SCOLD_LENGTH - SCOLD.back) ? MathUtils.clamp(Math.atan2(vx, ROW_Z - BOSS_Z), -0.7, 0.7) : (vx || yaw < 0 ? Math.sign(vx || yaw) : 1) * Math.PI;
      // Gyanús nesz: félig felé fordul, kivár, aztán mégis hagyja.
      const doubt = phase === 'csend' && near >= 0 && t < 0.5, dx = doubt ? poses[near].x : 0, side = doubt ? Math.sign(dx || 1) : 0;
      if (doubt && yaw * side < 0) yaw += side * 2 * Math.PI;
      yaw += ((doubt ? side * 1.75 : face) - yaw) * ease(doubt || scold && victim >= 0 ? 14 : phase === 'ajto' ? 9 : 6.5, dt);
      const angry = scold && t > SCOLD.hush && t < SCOLD_LENGTH - SCOLD.back ? 1 : 0;
      const hop = angry * Math.abs(Math.sin(t * 17)) * 0.16 * point;
      boss.root.visible = !(flying && k > 0.98);
      boss.root.position.set(0, hop, back ? lerp(-9, BOSS_Z, smooth(t / 0.7)) : BOSS_Z);
      // A fej a test után fordul; hátul is folytonos, akármelyik irányból ér oda.
      const csavar = 0.15 * Math.sin(yaw);
      boss.root.rotation.set(0, yaw - csavar, 0);
      if (flying && t > DOOR.bump) { const f = clamp01((t - DOOR.bump) / (DOOR.out - DOOR.bump)); boss.root.position.set(f * 0.7, f * 2.2, BOSS_Z - f * 15); boss.root.rotation.set(-f * 7, 0, f * 5); }
      boss.head.rotation.set(angry * (0.12 + Math.sin(t * 34) * 0.07), csavar, round ? 0.05 : 0);
      boss.hat.rotation.set(-0.07, 0, round ? 0.32 : 0.17);
      boss.hat.position.y = hatY + hop * 0.5;
      boss.mouth.scale.y = 0.35 + 0.65 * point;
      boss.eye.scale.setScalar(1 + 0.18 * point);
      boss.lid.rotation.x = -0.35 - 0.35 * point;
      boss.pupil.rotation.set(0.14, Math.sign(vx) * 0.12, 0);
      const perk = ears.to(quiet || phase === 'megy' ? 1 - loud : 0, dt);
      boss.ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(0, 0, s * (-1.45 + 1.75 * perk)); const size = 0.85 + 0.4 * perk; e.scale.set(size * s, size, size); });
      point += (angry - point) * ease(14, dt);
      boss.arm.rotation.set(-point * (1.3 + 0.2 * Math.sin(t * 24)), 0, 0.17 * (1 - point));
      shout.visible = angry > 0;
      shout.position.set(Math.sign(vx || 1) * 2.15, 4.5, 0.1);
      shout.rotation.z = Math.floor(t * 12) % 2 ? 0.07 : -0.07;
      shout.scale.setScalar(0.85 + 0.12 * (Math.floor(t * 12) % 2));

      const spot = scold && t < SCOLD_LENGTH - 0.15 ? smooth(t / 0.18) : 0;

      const best = Math.min(...belly.filter((b) => b >= 0));
      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], puddle = puddles[i], cloud = clouds[i], hold = paunches[i], on = belly[i] >= 0;
        const halo = halos[i], seal = stamps[i].sprite;
        if (!on) { cloud.visible = hold.visible = puddle.visible = halo.visible = seal.visible = false; continue; }
        const me = caught.includes(i), late = back && lost.includes(i), loser = me && (flying || phase === 'ajto'), side = p.x > 0 ? 1 : -1, sweat = phase === 'csend' && near === i, tease = laugh.includes(i);
        // Beszálláskor mindenki felfúvódik, a végén a vesztes még egyet dagad.
        let goal = phase === 'be' ? lerp(0.05, 1, smooth((t - 0.45) / 0.6)) : belly[i];
        if (loser) goal = flying ? 1.15 * (1 - k) : Math.max(goal, goal + 0.35 * smooth((t - 0.8) / 0.6));
        const fat = Math.max(-0.12, bellies[i].to(goal, dt)), jelly = moving * Math.sin(time * 26 + i * 1.7) * 0.035 * (0.3 + fat);
        const target = victim >= 0 && !me ? Math.atan2(poses[victim].x - p.x, 1.4) : 0;
        looks[i] += (target - looks[i]) * ease(5.5, dt);
        leans[i] += ((gas[i] > 0 ? 0.14 + 0.12 * gas[i] : 0) - leans[i]) * ease(16, dt);
        puffs[i] += (gas[i] - puffs[i]) * ease(gas[i] > puffs[i] ? 7 : 9, dt);

        p.node.position.y += sy;
        p.node.position.x += sx;
        p.node.rotation.set(0, looks[i] * 0.45, side * leans[i]);
        // Akit bámulnak, reszket; a többiek a szidás végén meg a kirepüléskor nevetnek rajta. Akinek a szusszanása hajszálon múlt, az a csendben is remeg.
        const cel: Clip = flying && loser ? 'Fall' : flying && t > DOOR.out && belly[i] === best ? 'Win' : scold && me && t > SCOLD_LENGTH - SCOLD.back ? 'Sad' : loser || sweat || scold && me ? 'Fear' : tease || scold && t > SCOLD.hush + 0.3 || flying && t > DOOR.bump ? 'Laugh' : phase === 'be' && !round && t > 0.1 * i ? 'Wave' : 'Idle';
        p.clip = kedv.valt(i, cel, dt);
        if (late && t < 0.7) { const w = smooth(t / 0.7); p.clip = 'Run'; p.node.position.set(p.x * w * w, 0, lerp(-9, ROW_Z, w)); }
        puddle.visible = scold && me && spot > 0;
        puddle.position.set(p.x, 0.02, ROW_Z + 0.35); puddle.scale.setScalar(Math.max(0.01, spot));
        if (scold && me) { p.node.rotation.z = Math.sin(time * 40) * 0.035; }
        // Aki nevet, ugrál is hozzá: a talajról indul, és az utolsó ugrását is befejezi.
        if (tease || Math.sin(hopp[i]) > 0.05) { const volt = Math.floor(hopp[i] / Math.PI); hopp[i] += 11 * dt; if (!tease && Math.floor(hopp[i] / Math.PI) > volt) hopp[i] = 0; ugral[i] = Math.abs(Math.sin(hopp[i])) * 0.3; } else { hopp[i] = 0; ugral[i] = 0; }
        p.node.position.y += ugral[i];
        halo.visible = puddle.visible;
        halo.position.set(p.x, 1.9, BACK + 0.34); halo.scale.setScalar(Math.max(0.01, spot * 1.7));
        // A pecsét nagyból csapódik a helyére, és a jelenet végéig ott marad. Az ajtónál azt mutatja, kit visz el a huzat.
        const hit = scold && me ? t - 0.12 : phase === 'ajto' && loser ? t - 0.75 : -1;
        seal.visible = hit > 0;
        if (seal.visible) {
          stamps[i].draw(scold ? 'LEBUKOTT!' : 'LEGTELIBB HAS!');
          const land = smooth(hit / 0.16), size = lerp(1.9, 1, land) * (scold ? 1 - smooth((t - SCOLD_LENGTH + 0.2) / 0.2) : 1);
          seal.position.set(p.x, 3.75, ROW_Z + 0.4); seal.material.rotation = (i % 2 ? 1 : -1) * 0.07; seal.material.opacity = land;
          seal.scale.set(Math.max(0.01, 2.5 * size), Math.max(0.01, 2.5 * size * 150 / 512), 1);
        }
        if (sweat) p.node.rotation.z = Math.sin(time * 44) * 0.03;
        if (phase === 'ajto' && loser && t > 0.8) { const w = (t - 0.8) * 0.09; p.node.rotation.z = Math.sin(time * 46) * w; }
        if (flying && loser) fly(p, Math.min(1, k), i);
        p.floor = flying && loser ? null : 0;
        p.node.visible = !(flying && loser && k >= 1);
        rigs[i].bend(fat + jelly, looks[i] * 0.6, phase === 'csend' && !sweat || (scold && t < SCOLD.hush && !me && !tease));
        const ball = hold.children[0], size = Math.max(0.3, 0.42 + 0.68 * (fat + jelly));
        hold.visible = p.node.visible;
        hold.position.copy(p.node.position); hold.quaternion.copy(p.node.quaternion);
        ball.position.set(0, Math.max(0.78, size + 0.04), 0.08 + 0.42 * fat);
        ball.scale.setScalar(size);

        const puff = flying && loser ? 0.9 * (1 - k * 0.5) : puffs[i];
        cloud.visible = puff > 0.03 && p.node.visible;
        if (flying && loser) cloud.position.copy(p.node.position);
        else cloud.position.set(p.x + side * (0.95 + 0.3 * fat), 0.5 + 0.1 * Math.sin(time * 9 + i), ROW_Z - 0.35);
        cloud.scale.setScalar(Math.max(0.01, puff * (1.05 + 0.06 * Math.sin(time * 21 + i * 2))));
      }
    },
  };
}
