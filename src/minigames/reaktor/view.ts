import { CanvasTexture, Color, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type MeshStandardMaterial } from 'three';
import { backdrop, parts, shadowCatcher } from '../diszlet.ts';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import type { Load, Shot, View, ViewContext } from '../view.ts';
import { LONGEST, ROW, worth, type Pedal, type ReaktorState } from './state.ts';

/** A munkalap, a lombik közepe és a kijelző helye az art/labor/reaktor.py szerint. */
const FLOOR = -0.4, FLASK = new Vector3(0, 3.6, -3.6), LCD = new Vector3(-0.36, 1.6, -0.44), PEDAL_DEPTH = 0.1;
const CALM = new Color('#ffffff'), DIM = new Color('#4b4056'), COOL = new Color('#58cdf2'), WARM = new Color('#ff8a1c'), HOT = new Color('#f01a04'), BURNT = new Color('#39454c'), INKY = new Color('#10201f');
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1);

/** A `Stage` minőségi szintenként anyagot cserél, ezért mindig a háló mostani anyagát festjük. */
const paint = (mesh: Mesh, color: Color, glow: number) => {
  const m = mesh.material as MeshStandardMaterial;
  m.color.copy(color);
  m.emissive.copy(color).multiplyScalar(glow);
};
/** Az összes háló, amelynek az anyaga így kezdődik. */
function wearing(root: Object3D, material: string): Mesh[] {
  const found: Mesh[] = [];
  root.traverse((o) => { if (o instanceof Mesh && (o.material as MeshStandardMaterial).name.startsWith(material)) found.push(o); });
  if (!found.length) throw new Error(`reaktor: hiányzik a(z) ${material} anyag`);
  return found;
}
/** Egy rész, amelyet a modellben elfoglalt helyéhez képest mozgatunk. */
function joint(o: Object3D) {
  const q = o.quaternion.clone(), at = o.position.clone(), size = o.scale.clone(), turn = new Quaternion();
  return { o, at, size, turn(axis: Vector3, angle: number) { o.quaternion.copy(q).multiply(turn.setFromAxisAngle(axis, angle)); } };
}
/** Szaggatott, sosem ismétlődőnek látszó remegés, -1 és 1 között. */
const jitter = (t: number, seed: number) => Math.sin(t * 47 + seed) * 0.6 + Math.sin(t * 83 + seed * 2.7) * 0.4;

/** Számok egy sorban, a szöveg betűtípusával. Az `offset` választ közülük. */
async function digits(): Promise<CanvasTexture> {
  await document.fonts.load('900 200px Tabla');
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 128 * LONGEST; c.height = 192;
  g.font = '900 210px Tabla'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#a9ecff';
  for (let i = 0; i < LONGEST; i++) g.fillText(String(i + 1), 128 * i + 64, 104);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.repeat.x = 1 / LONGEST;
  return map;
}

export async function loadReaktor(load: Load): Promise<View<ReaktorState>> {
  const shot: Shot = { x: 0, y: 4.5, z: 0, width: 21, height: 12.2, pitch: 11, fov: 24, tavol: 1.3 };
  const [model, map, back] = await Promise.all([load('labor/reaktor'), digits(), backdrop('reaktor', shot)]);
  const p = parts(model, 'lombik', 'szem_bal_golyo', 'szem_jobb_golyo', 'szemoldok_bal', 'szemoldok_jobb', 'szaj', 'szaj_also', 'izzadsag', 'hab', 'buborek1', 'buborek2', 'buborek3', 'tu', 'dugo', 'higany', 'rugo_bal', 'rugo_jobb', 'led');
  const root = new Object3D(), room = back.material as MeshBasicMaterial;
  const flask = joint(p.lombik), brows = [joint(p.szemoldok_bal), joint(p.szemoldok_jobb)], mouth = joint(p.szaj), jaw = joint(p.szaj_also), sweat = joint(p.izzadsag), foam = joint(p.hab),
    needle = joint(p.tu), cork = joint(p.dugo), mercury = joint(p.higany), springs = [joint(p.rugo_bal), joint(p.rugo_jobb)], bubbles = [p.buborek1, p.buborek2, p.buborek3].map(joint), eyes = [p.szem_bal_golyo, p.szem_jobb_golyo];
  const liquid = wearing(p.lombik, 'folyadek_ki'), alarm = wearing(p.led, '');
  for (const m of [...alarm, ...liquid]) m.material = (m.material as MeshStandardMaterial).clone(); // Más részekkel közös anyag, azokat ne fesse.
  // Ennyit ér, ha most engedi el: a műszer kijelzőjén.
  const price = new Mesh(new PlaneGeometry(0.86, 1.29), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  price.position.copy(LCD);
  root.add(back, model, price, shadowCatcher(21, 10, 0, FLOOR, 1));

  const cross = new MeshBasicMaterial({ color: '#10201f', toneMapped: false, transparent: true, depthTest: false }), bar = new PlaneGeometry(2.3, 0.26);
  const pedals = COLORS.map((_, i) => {
    const node = model.getObjectByName(`pedal${i + 1}`)!, plate = joint(model.getObjectByName(`pedal${i + 1}_lap`)!), light = wearing(node, `jel${i + 1}`);
    // Aki kimaradt, azt a kamera felé néző X húzza át.
    const out = new Object3D();
    for (const turn of [1, -1]) { const b = new Mesh(bar, cross); b.rotation.z = turn * Math.PI / 4; b.renderOrder = 9; out.add(b); }
    out.position.set(0, 1.3, ROW.z + 1.4);
    root.add(out);
    return { node, light, out, plate, color: new Color(COLORS[i]), down: 0 };
  });

  const color = new Color(), dim = new Color(), gaze = new Vector3(0, 1, 8), look = new Vector3(0, 1, 8);
  let boil = 0, puff = 0, drip = 0, glance = 0, rage = 0, flash = 0;

  return {
    root, shot, background: '#a9d6ef', shadows: true,
    reset() { boil = puff = drip = glance = rage = flash = 0; for (const q of pedals) q.down = 0; },
    handle(e: WorldEvent, { blasts, particles }: ViewContext) {
      if (e.type !== 'boom') return;
      flash = 1;
      blasts.add(0, -1, 9);
      particles.burst(0, 4, -1, 28, '#ffb12e', 13);
      particles.burst(0, 4, -1, 20, '#7fe3ff', 11);
    },
    update({ phase, t, pedals: states, duh }: ReaktorState, { dt, time, particles, poses }: ViewContext) {
      const charging = phase === 'tolt', burnt = phase === 'vege' ? Math.max(0, 1 - t / 1.9) : 0;
      rage += ((charging ? duh : 0) - rage) * Math.min(1, dt * 14);
      flash = Math.max(0, flash - dt * 3.5);
      const fury = Math.max(0, rage - 0.5) * 2; // Csak rohamban nagyobb nullánál.

      // A terem elsötétül, rohamban villódzik, a lombik izzik.
      const flicker = fury > 0.15 && jitter(time * 0.6, 3) > 0.35 ? 0.3 : 0;
      room.color.copy(CALM).lerp(DIM, Math.min(1, rage * 0.75 + flicker));
      if (flash) room.color.multiplyScalar(1 + 1.6 * flash);
      color.copy(COOL).lerp(WARM, Math.min(1, rage * 3)).lerp(HOT, Math.min(1, Math.max(0, rage - 0.25) * 2)).lerp(BURNT, burnt);
      for (const m of liquid) { paint(m, color, 0.2 * (1 - burnt)); (m.material as MeshStandardMaterial).opacity = 0.62 + 0.33 * rage; }
      paint(alarm[0], dim.copy(rage > 0.3 && jitter(time * 0.35, 1) > 0 ? HOT : INKY), 1);

      // Duzzad, rángatózik, a robbanás után összecsuklik.
      const size = 1 + 0.07 * rage + 0.15 * fury + 0.012 * rage * Math.sin(time * 19), sag = burnt * burnt * (0.42 + 0.1 * Math.sin(time * 26)), shake = 0.02 * rage + 0.13 * fury;
      flask.o.scale.set(flask.size.x * (size + sag * 0.25), flask.size.y * (size - sag + 0.03 * fury * jitter(time, 5)), flask.size.z * (size + sag * 0.25));
      flask.o.position.set(flask.at.x + shake * jitter(time, 0), flask.at.y + shake * 0.35 * Math.abs(jitter(time, 9)), flask.at.z);
      flask.turn(FRONT, (0.01 * rage + 0.05 * fury) * jitter(time * 0.7, 2));

      // Mindig azt nézi, aki még rajta van, és egyre sűrűbben kapkodja a fejét.
      glance -= dt;
      if (glance <= 0) {
        glance = charging ? 0.9 - 0.65 * rage : 1.6;
        const targets = poses.filter((_, i) => (charging ? states[i] === 'tart' : states[i] !== 'ures')), at = targets[Math.floor(Math.random() * targets.length)];
        if (at) gaze.set(at.x, 1.2, ROW.z); else gaze.set(0, 2, 9);
      }
      look.lerp(gaze, Math.min(1, dt * 22));
      eyes.forEach((e, i) => { e.lookAt(look.x, look.y, look.z); e.scale.setScalar(1 + 0.16 * fury * (i ? 1 : 0.6) + 0.02 * fury * jitter(time, i)); });
      const scared = phase === 'keszul' ? 0.25 : burnt;
      brows.forEach((b, i) => { b.turn(UP, (i ? 1 : -1) * (0.62 * rage - 0.25 * scared)); b.o.position.set(b.at.x, b.at.y - 0.22 * rage + 0.3 * scared, b.at.z + 0.06); });
      const open = 0.1 * rage + 0.95 * fury + 0.12 * fury * jitter(time, 4) + 0.5 * burnt;
      mouth.o.scale.set(mouth.size.x * (1 + 0.1 * fury), mouth.size.y, mouth.size.z * (1 + 0.55 * open));
      jaw.o.position.z = jaw.at.z + 0.16 * open;
      jaw.o.position.x = jaw.at.x + (charging ? 0.05 * rage * Math.sin(time * 60) : 0); // Csikorgatja a fogát.

      needle.turn(UP, -(charging ? Math.min(LONGEST, t) + 0.12 * fury * jitter(time, 6) : 0) * 33.75 * Math.PI / 180);
      const lift = 0.35 * rage + 0.5 * fury + 0.1 * rage * Math.abs(jitter(time, 7)) + (phase === 'vege' ? 9 * Math.min(1, t * 3) * Math.max(0, 1 - Math.max(0, t - 1.6) * 2) : 0);
      cork.o.position.y = cork.at.y + lift;
      cork.turn(FRONT, 0.14 * fury * jitter(time, 8));
      for (const s of springs) s.o.scale.y = s.size.y * (1 + Math.min(0.9, 0.7 * lift));
      mercury.o.scale.y = mercury.size.y * (1 + 0.65 * rage);

      boil += dt * (0.25 + 2.6 * rage);
      foam.o.scale.y = foam.size.y * (1 + 1.6 * rage + 0.3 * rage * Math.sin(time * 14));
      bubbles.forEach((b, i) => { const k = (boil + i / 3) % 1; b.o.position.y = b.at.y - 0.6 + 1.5 * k; b.o.visible = k > 0.05 && k < 0.9; });
      drip = (drip + dt * (0.35 + rage)) % 1;
      sweat.o.position.y = sweat.at.y - 1.5 * drip * drip;
      sweat.o.scale.setScalar(0.4 + 0.8 * Math.min(1, drip * 4) * (drip > 0.85 ? (1 - drip) / 0.15 : 1));

      puff -= dt;
      if (puff <= 0 && (rage > 0.25 || burnt > 0.35)) {
        puff = burnt ? 0.05 : 0.28 - 0.2 * rage;
        if (burnt) particles.puff(0, -1.5, 2.2, '#3a3f42', 7); else particles.burst(1.7, 8.9, -3, 1 + Math.round(3 * fury), '#f4fbff', 3 + 5 * fury);
      }

      price.visible = charging;
      map.offset.x = (Math.min(LONGEST, worth(t)) - 1) / LONGEST;
      price.scale.setScalar(1 + 0.35 * Math.max(0, 1 - (t % 1) * 5)); // Minden új pontnál megugrik.

      for (let i = 0; i < pedals.length; i++) {
        const q = pedals[i], s = states[i], held = s === 'tart', pose = poses[i];
        q.node.visible = s !== 'ures';
        q.out.visible = s === 'kimaradt';
        q.node.position.x = q.out.position.x = pose.x;
        pose.clip = pose.y > 0.2 ? 'Fall' : s === 'utolso' ? 'Win' : null;
        pose.floor = 0;
        q.down += ((held ? PEDAL_DEPTH : 0) - q.down) * Math.min(1, dt * 30);
        q.plate.o.position.y = q.plate.at.y - q.down;
        // Aki rajta van, vele süllyed, és rohamban reszket a félelemtől.
        pose.node.position.y -= q.down;
        if (held && charging) { pose.node.position.x += (0.012 + 0.05 * rage) * jitter(time, i * 5); pose.node.scale.y *= 1 - 0.12 * fury; }
        const light = held ? 1 : s === 'utolso' ? 0.5 + 0.5 * Math.sin(time * 22) : s === 'var' ? 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(time * 11)) : 0.16;
        for (const m of q.light) paint(m, dim.copy(q.color).multiplyScalar(light), held ? 0.6 : 0.2);
      }
    },
  };
}
