import {
  BufferGeometry, CircleGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector2, Vector3, type PlaneGeometry, type Texture,
} from 'three';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, fixedCamera, INK, OVERSCAN, parts, shadowCatcher } from '../diszlet.ts';
import { buborekanyag, Kedv, Rugo, Zapor } from '../formak.ts';
import { FULL } from '../kieses.ts';
import { smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { blast, BUBBLE, SHRINK, YAW, type KorongState } from './state.ts';

/** A víz szintje: aki kiesett, annak csak a feje áll ki belőle. Alatta a tál alja, és a tál belső sugara. */
const LEVEL = -0.95, BOTTOM = -2.75, BOWL = 8.95;

/** Kerek árnyékfogó. */
export function roundCatcher(r: number, x: number, z: number, y = 0): Mesh {
  const m = shadowCatcher(1, 1, x, y, z);
  m.geometry = new CircleGeometry(r, 64);
  return m;
}

/**
 * Vízfelszín a kirenderelt kép előtt. A képet önmagára rajzolja, ezért magában láthatatlan; csak azt festi vízszínűre, ami élőben a felszín alatt van
 * (a tabletta oldala, az úszók teste).
 */
function surface(back: Mesh, shot: Shot): Mesh {
  const { pitch, yaw, tall, far } = fixedCamera(shot), h = tall * OVERSCAN, w = h * 16 / 9;
  const eye = new Vector3(shot.x + far * Math.cos(pitch) * Math.sin(yaw), shot.y + far * Math.sin(pitch), shot.z + far * Math.cos(pitch) * Math.cos(yaw)), mid = new Vector3(shot.x, shot.y, shot.z);
  const ahead = mid.clone().sub(eye).normalize(), up = new Vector3(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw)), right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), v = new Vector3();
  const at: number[] = [], uv: number[] = [], index: number[] = [], R = 16, A = 96;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {
    const r = BOWL * i / R, a = j / A * Math.PI * 2;
    v.set(Math.cos(a) * r, LEVEL, Math.sin(a) * r);
    at.push(v.x, v.y, v.z);
    v.sub(eye);
    v.multiplyScalar(far / v.dot(ahead)).add(eye).sub(mid);
    uv.push(0.5 + v.dot(right) / w, 0.5 + v.dot(up) / h);
    if (i < R && j < A) { const k = i * (A + 1) + j; index.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(at, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const map = (back as Mesh<PlaneGeometry, MeshBasicMaterial>).material.map as Texture;
  const m = new Mesh(geo, new MeshBasicMaterial({ map, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }));
  m.renderOrder = 2;
  return m;
}

/** Ennél közelebb a peremhez már kapálózik, aki ott egyensúlyoz. */
const TEETER = 0.42;

/** Szappanbuborék a gazdája színében, csillanással. */
const BALL = new SphereGeometry(1, 28, 20), IDO = { value: 0 }, skins = COLORS.map((color) => buborekanyag(color, IDO));
function soap(): { node: Group; ball: Mesh } {
  const node = new Group(), ball = new Mesh(BALL, skins[0]);
  ball.renderOrder = 4; ball.castShadow = true;
  node.add(ball);
  node.visible = false;
  return { node, ball };
}

export async function loadKorong(load: Load): Promise<View<KorongState>> {
  const shot: Shot = { x: 0, y: 0.3, z: 1.35, width: 2 * FULL + 8, height: 1.5 * FULL + 4, pitch: 34, yaw: YAW, fov: 24, tavol: 1.3 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('korong', shot), load('labor/korong')]);
  const { tabletta, felirat, hab, jelolo, kacsa, csepp, ...rest } = parts(model, 'tabletta', 'felirat', 'hab', 'jelolo', 'kacsa', 'csepp', 'buborek-1', 'buborek-2', 'buborek-3');
  const bubbles = [rest['buborek-1'], rest['buborek-2'], rest['buborek-3']];
  for (const o of [tabletta, felirat]) o.traverse((c) => { c.receiveShadow = true; });
  // A játék élő fénye erősebb a kirendereltnél, a fehérek kiégnének.
  const seen = new Set<unknown>();
  for (const [o, k] of [[tabletta, 0.8], [felirat, 0.62], [kacsa, 0.72]] as const) o.traverse((c) => { if (c instanceof Mesh && !seen.has(c.material)) { seen.add(c.material); c.material.color.multiplyScalar(k); } });
  hab.traverse((c) => { if (c instanceof Mesh && c.material.transparent) c.renderOrder = 3; });
  const bed = roundCatcher(BOWL, 0, 0, BOTTOM);
  bed.renderOrder = 1;
  // A tál pereme a képben van, de az elöl úszók testét el kell takarnia.
  const rim = new Mesh(new LatheGeometry([[9.1, -4], [9.1, -1.42], [10.2, -1.42], [10.3, -4]].map(([x, y]) => new Vector2(x, y)), 72), new MeshBasicMaterial({ colorWrite: false, side: 2 }));
  rim.renderOrder = -50;
  root.add(rim);
  // Gyűrű a vízen az úszók körül.
  const wave = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });
  const rings = COLORS.map(() => { const m = new Mesh(new RingGeometry(0.86, 1, 48), wave); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; return m; });
  const flying = Array.from({ length: 12 }, soap), blown = COLORS.map(soap);
  let last: KorongState['b'] = [];
  // A gejzír: középen dagadó, gazdátlan buborék, körülötte tintakarika mutatja, meddig ér.
  const gush = soap(), zone = new Mesh(new RingGeometry(0.93, 1, 72), new MeshBasicMaterial({ color: INK, transparent: true, depthWrite: false, toneMapped: false }));
  const disk = new Mesh(new CircleGeometry(1, 64), new MeshBasicMaterial({ color: INK, transparent: true, depthWrite: false, toneMapped: false }));
  gush.ball.material = buborekanyag('#8fc4de', IDO);
  // Két készlet: ami a tabletta fölött pukkan, a tetejére hull, a csobbanás a vízre.
  const cseppek = new Zapor(90, 'csepp', 0.7), viz = new Zapor(90, 'csepp', 0.12), kedv = new Kedv(COLORS.length), vizben = COLORS.map(() => 9), nevet = COLORS.map(() => 0), hoki = COLORS.map(() => new Rugo(0, 1.6, 0.16));
  root.add(cseppek.mesh, viz.mesh);
  for (const [m, y, o] of [[disk, 0.016, 1], [zone, 0.02, 2]] as const) { m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = o; m.visible = false; }
  root.add(gush.node, zone, disk);
  // A gejzír váltásai a játékéi: a pukkanás hirtelen, a leülés lassú, a karika rögtön ott van.
  gush.node.userData.nyers = zone.userData.nyers = disk.userData.nyers = true;
  let grown = -1, dagad = 0, karika = 0, hatar = 1, lukt = 0;
  const hol = { x: 0, z: 0 };
  root.add(back, model, bed, surface(back, shot), ...rings, ...[...flying, ...blown].map((b) => b.node));
  const duck = { y: kacsa.position.y, turn: kacsa.rotation.y }, drop = csepp.position.y;
  let r0 = FULL;
  return {
    root, shot, background: '#e3edf3', shadows: true,
    reset() { grown = -1; dagad = karika = 0; last = []; cseppek.clear(); viz.clear(); kedv.reset(); vizben.fill(9); nevet.fill(0); for (const h of hoki) h.ide(0); },
    handle(e: WorldEvent) { if (e.type === 'hit' && e.by !== undefined) nevet[e.by] = 1.4; },
    update({ phase, r, t, b: shots, l: loads, g, gx, gz }: KorongState, { poses, figures, particles, time, dt }: ViewContext) {
      IDO.value = time; cseppek.update(dt); viz.update(dt);
      r0 += (r - r0) * (1 - Math.exp(-(phase === 'megy' ? 30 : 7) * dt));
      const k = Math.max(0.01, r0 / FULL), melting = phase === 'megy' && t > SHRINK.after;
      tabletta.scale.set(k, 1, k);
      const word = Math.min(1, r0 / 3.3);
      felirat.scale.set(word, 1, word);
      hab.scale.setScalar(k * (melting ? 1 + 0.012 * Math.sin(time * 14) : 1));
      hab.rotation.y = time * (melting ? 0.12 : 0.04);
      bubbles.forEach((b, i) => {
        const up = (time * (melting ? 0.9 : 0.35) + i / 3) % 1;
        b.position.y = BOTTOM + 0.2 + (LEVEL - BOTTOM - 0.3) * up;
        b.scale.set(k, 1, k);
        b.rotation.y = i * 2 + Math.floor(time * (melting ? 0.9 : 0.35) + i / 3) * 1.7;
      });
      // Az idő a tál peremén: onnan kezd fogyni, ahol a csík kihegyesedik.
      const clock = phase === 'megy' ? Math.min(24, t) : phase === 'indul' ? 0 : null;
      if (clock !== null) jelolo.rotation.y += ((135 - 270 * clock / 24) * Math.PI / 180 - jelolo.rotation.y) * (1 - Math.exp(-8 * dt));
      kacsa.position.y = duck.y + 0.06 * Math.sin(time * 1.7);
      kacsa.rotation.y = duck.turn + 0.25 * Math.sin(time * 0.5);
      const fall = (time % 2.2) / 2.2;
      csepp.position.y = fall < 0.75 ? drop + 0.1 : drop + 0.1 - 0.75 * ((fall - 0.75) / 0.25) ** 2;
      csepp.scale.setScalar(fall < 0.75 ? 0.2 + 0.8 * fall / 0.75 : 1);

      const swells = g >= 0, reach = blast(r);
      if (swells) {
        // Előbb csak bugyog, aztán egyre gyorsabban nő és remeg. A karika végig ott mutatja a határt, ahol tényleg lök.
        const wob = (0.03 + 0.07 * g) * Math.sin(time * (10 + 12 * g)), size = reach * (0.16 + 0.62 * g * g) * smooth(g / 0.07); dagad = size; hatar = reach;
        karika = Math.min(1, karika + dt / 0.07);
        gush.node.position.set(gx, size * 0.45, gz); zone.position.x = disk.position.x = gx; zone.position.z = disk.position.z = gz; hol.x = gx; hol.z = gz;
        gush.node.scale.set(size * (1 + wob), size * (1 - wob), size * (1 + wob));
        disk.scale.setScalar(reach * Math.max(0.01, g));
        lukt += dt * (6 + 6 * g);
        zone.material.opacity = 0.5 + 0.4 * g * (0.5 + 0.5 * Math.sin(lukt));
        disk.material.opacity = 0.08 + 0.16 * g;
        if (Math.random() < dt * (6 + 22 * g)) particles.puff(gx, gz, reach * 0.7, '#ffffff', 5);
      } else if (grown > 0.85 && phase === 'megy') {
        for (const [n, power] of [[34, 13], [22, 8], [14, 5]]) particles.burst(hol.x, 1, hol.z, n, '#ffffff', power);
        cseppek.burst(hol.x, 1.2, hol.z, 34, '#a4ddf8', Math.min(7, r * 1.3), 0.26, 0.02, 1.2);
        dagad = 0;
      }
      if (!swells) {
        // Kipukkadt: a karika a szélére fut és elhalványul. Ha a menet ért véget, a buborék visszaül.
        karika = Math.max(0, karika - dt / 0.22); hatar *= 1 + 0.9 * dt; dagad *= Math.exp(-14 * dt);
        gush.node.scale.setScalar(Math.max(0.001, dagad)); gush.node.position.y = dagad * 0.45;
        zone.material.opacity = Math.min(zone.material.opacity, 0.7 * karika); disk.material.opacity = Math.min(disk.material.opacity, 0.24 * karika);
      }
      zone.scale.setScalar(hatar); gush.node.visible = dagad > 0.02; zone.visible = disk.visible = karika > 0;
      grown = g;

      flying.forEach(({ node, ball }, i) => {
        const s = shots[i];
        node.visible = !!s;
        if (!s) return;
        ball.material = skins[s[2]];
        node.position.set(s[0], BUBBLE.y + 0.1 * Math.sin(time * 7 + i), s[1]);
        const wob = 0.07 * Math.sin(time * 13 + i);
        node.scale.set(BUBBLE.radius * (1 + wob), BUBBLE.radius * (1 - wob), BUBBLE.radius * (1 + wob));
      });
      // Amelyik eltűnt, az szétpukkant.
      for (const [x, z, by] of last) if (!shots.some((s) => s[2] === by && Math.hypot(s[0] - x, s[1] - z) < 1.5)) (Math.hypot(x, z) < r ? cseppek : viz).burst(x, BUBBLE.y, z, 14, COLORS[by], 3.6, 0.17, Math.hypot(x, z) < r ? 0.02 : LEVEL, 0.9);
      last = shots;

      poses.forEach((p, i) => {
        const { node: puff, ball } = blown[i], full = loads[i];
        puff.visible = p.shown && full > 0.04;
        if (puff.visible) {
          // A szája előtt fújódik, a tabletta felé. Ha kész, türelmetlenül remeg.
          const size = 0.62 * Math.sqrt(full) * (full >= 1 ? 1 + 0.07 * Math.sin(time * 16) : 1), n = Math.hypot(p.x, p.z) || 1;
          ball.material = skins[i];
          puff.position.set(p.x * (1 - 1.35 / n), 0.25, p.z * (1 - 1.35 / n));
          puff.scale.setScalar(size);
        }
        const swims = p.shown && p.y < LEVEL - 0.3, m = rings[i], was = m.visible;
        m.visible = swims;
        p.ring = p.y > -0.3;
        // Hajszálon múlik: aki a perem legszélén áll, hadonászva egyensúlyoz.
        const f = figures[i], hangs = phase === 'megy' && p.shown && !f.air && !f.stunned && Math.hypot(p.x, p.z) > r - TEETER;
        // Aki áll, és rajta van a dagadó buborék körén, megretten. A vízben prüszköl, szomorkodik, aztán azon vidul, akit eltalált.
        const all = p.shown && !f.air && !f.stunned && Math.hypot(f.vx, f.vz) < 0.8;
        vizben[i] = swims ? (was ? vizben[i] + dt : 0) : 9; nevet[i] -= dt;
        const cel: Clip | null = swims ? (nevet[i] > 0 ? 'Laugh' : vizben[i] < 1.3 ? 'Dizzy' : phase === 'vege' || vizben[i] < 3.4 ? 'Sad' : 'Idle')
          : phase === 'vege' && p.y > -0.1 ? 'Win' : hangs ? 'Fall' : !all ? null : swells && g > 0.35 && Math.hypot(p.x - gx, p.z - gz) < reach + 0.3 ? 'Fear' : phase === 'indul' && t < 1.4 ? 'Wave' : 'Idle';
        p.clip = cel ? kedv.valt(i, cel, dt, swims ? 0 : 6) : (kedv.valt(i, 'Run', dt), null);
        if (hangs && !swims) p.node.rotation.z = 0.16 * Math.sin(time * 19 + i); else p.node.rotation.z = 0;
        if (!swims) return;
        // Becsobban, alámerül, feldobja a víz, aztán ringatózik.
        if (!was) { viz.burst(p.x, LEVEL + 0.1, p.z, 18, '#dff4ff', 5, 0.17, LEVEL, 1.5); particles.burst(p.x, LEVEL, p.z, 6, '#ffffff', 5); hoki[i].ide(0); hoki[i].lok(-6); }
        p.node.position.y += 0.07 * Math.sin(time * 2.2 + i * 1.7) + hoki[i].fele(0, dt);
        p.node.rotation.z = 0.09 * Math.sin(time * 1.7 + i * 2.3);
        m.position.set(p.x, LEVEL + 0.02, p.z);
        m.scale.setScalar((1.3 + 0.14 * Math.sin(time * 2 + i)) * (0.45 + 0.55 * Math.min(1, vizben[i] * 2.4)));
      });
    },
  };
}
