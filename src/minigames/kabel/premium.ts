import { BufferAttribute, CanvasTexture, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, ShaderMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3 } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { glow, lcd, lit, occluder } from '../premium.ts';
import type { Shot, View } from '../view.ts';
import type { KabelState } from './state.ts';

/** A buborékok színe és fénye a háromféle lében. */
const LEVEK = [['#e6ff9a', '#a8e020'], ['#e6c0ff', '#a03ae0'], ['#ffd07a', '#ff5a10']];
const BLUE = '#55dcff', PINK = '#ff86bd', ACID = '#c9ff4f', TOP = 0.2, SURFACE = -1.06, LONG = 20.4, SEGMENTS = 100, BUBBLES = 18;

/** Fortyogó sav: lassan kavargó világos erek és fény. */
const acid = () => new ShaderMaterial({
  uniforms: { time: { value: 0 }, le: { value: 0 } },
  vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float time; uniform float le; varying vec2 p;
    void main() {
      vec2 q = p * 1.5; float t = time;
      for (int i = 0; i < 3; i++) { q += .55 * vec2(sin(q.y * 1.3 + t), cos(q.x * 1.5 - t * .8)); }
      float vein = pow(.5 + .5 * sin(q.x * 1.4 + q.y * 1.1), 5.);
      vec2 rim = smoothstep(vec2(0.), vec2(.35), vec2(1.86, 5.02) - abs(p));
      vec3 c = mix(vec3(.2, .5, .015), vec3(.46, .88, .05), .5 + .5 * sin(q.x + q.y * .6));
      c = mix(c, vec3(.9, 1., .5), vein * .75);
      vec4 k = vec4(mix(vec3(.8, 1., .35), c, rim.x * rim.y), 1.);
      // Ugyanaz a fortyogás más lével: lila szörp vagy láva.
      if (le > 1.5) k.rgb = vec3(min(1., k.g * 1.15), k.r * .62, k.b * .15); else if (le > .5) k.rgb = vec3(k.r * .95 + .12, k.b * .55 + k.r * .12, k.g * .95);
      gl_FragColor = k;
      #include <colorspace_fragment>
    }`,
});

/** Sodrott, csíkos kábel. A csíkok maguk is világítanak, annál jobban, minél erősebben húzzák. */
function rope() {
  const g = new CylinderGeometry(0.17, 0.17, LONG, 12, SEGMENTS, true).rotateZ(Math.PI / 2), at = g.getAttribute('position') as BufferAttribute, rest = Float32Array.from(at.array);
  at.setUsage(DynamicDrawUsage);
  const c = document.createElement('canvas'), k = c.getContext('2d')!;
  c.width = c.height = 64;
  k.fillStyle = '#16323f'; k.fillRect(0, 0, 64, 64);
  k.fillStyle = '#e9fbff';
  for (const d of [-64, 0, 64]) { k.beginPath(); k.moveTo(d, 0); k.lineTo(d + 26, 0); k.lineTo(d + 90, 64); k.lineTo(d + 64, 64); k.fill(); }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(1, 26);
  const mesh = new Mesh(g, new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#5fd8ff', emissiveIntensity: 0.2, roughness: 0.35 }));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    /** `phase`: a rezgés eltelt útja. Nem idő szorozva sebességgel, mert az minden tempóváltásnál ugrana. */
    bend(phase: number, tension: number) {
      const a = at.array as Float32Array, high = 0.03 + 0.1 * tension;
      for (let i = 0; i < a.length; i += 3) {
        const x = rest[i], fade = 1 - (2 * x / LONG) ** 2, w = x * 1.7 + phase;
        a[i + 1] = rest[i + 1] + fade * (high * Math.sin(w) - 0.16 * (1 - tension));
        a[i + 2] = rest[i + 2] + fade * high * Math.cos(w);
      }
      at.needsUpdate = true;
    },
    /** Hol van a kábel közepe ezen a helyen, a háló saját rendszerében. */
    at(out: Vector3, x: number, phase: number, tension: number): Vector3 {
      const high = 0.03 + 0.1 * tension, fade = 1 - (2 * x / LONG) ** 2, w = x * 1.7 + phase;
      return out.set(x, fade * (high * Math.sin(w) - 0.16 * (1 - tension)), fade * high * Math.cos(w));
    },
  };
}

export async function loadPremium(): Promise<View<KabelState>> {
  const shot: Shot = { x: 0, y: 0.9, z: -1, width: 34, height: 19.14, pitch: 33, fov: 23, tavol: 17.72 / 19.14 };
  const root = new Group(), pool = new Mesh(new PlaneGeometry(3.72, 10.04), acid());
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = SURFACE;
  root.add(await backdrop('kabel', shot, 'premium'), pool);
  for (const k of [-1, 1]) {
    root.add(shadowCatcher(11.2, 8.8, k * 7.75, TOP, 0, 0.42));
    occluder(root, 11.2, 2.75, 8.8, k * 7.75, 0.16 - 1.375, 0);
  }
  const bubbles = new InstancedMesh(new SphereGeometry(1, 12, 8), new MeshStandardMaterial({ color: '#e6ff9a', emissive: '#a8e020', emissiveIntensity: 0.5, roughness: 0.1 }), BUBBLES), matrix = new Matrix4();
  bubbles.frustumCulled = false;
  const sign = lcd(root, 10.7, 2.7, 0, 3.13, -7.1, 33), cable = rope();
  // A fényjelző: izzó gömb fém foglalatban.
  const mark = new Group(), bulb = new Mesh(new SphereGeometry(0.44, 24, 16), new MeshStandardMaterial({ color: '#ffb400', emissive: '#ff8a00', emissiveIntensity: 0.6, roughness: 0.2 })), light = glow(mark, '#ff9a1a', 4), steel = new MeshStandardMaterial({ color: '#d5e0e6', metalness: 0.6, roughness: 0.3 });
  bulb.castShadow = true;
  for (const k of [-1, 1]) { const t = new Mesh(new TorusGeometry(0.27, 0.1, 10, 24), steel); t.rotation.y = Math.PI / 2; t.position.x = k * 0.42; mark.add(t); }
  mark.add(bulb);
  const splash = COLORS.map(() => { const m = new Mesh(new TorusGeometry(0.7, 0.09, 8, 32), new MeshBasicMaterial({ color: '#f0ffb0', transparent: true, depthWrite: false })); m.rotation.x = Math.PI / 2; m.visible = false; root.add(m); return { m, since: 9 }; });
  root.add(bubbles, cable.mesh, mark);
  const hands = COLORS.map((): [Vector3, Vector3] => [new Vector3(), new Vector3()]);
  /** A tenyér elölről és felülről fekszik rá a kábelre. */
  const palm = new Vector3(0, 0.27, 0.22);
  let sparks = 0, offset = 0, flow = 0, shake = 0, pull = 0, tolt = 0;
  return {
    root, shot, premium: true, shadows: true, background: '#b4e0d2',
    reset() { sparks = offset = 0; for (const s of splash) s.since = 9; },
    update(s, { time, dt, poses, particles }) {
      const win = s.winner, text = s.swap !== null ? 'ÚJ CSAPATOK' : win === null ? s.tul ? 'DUPLÁT ÉR!' : 'HÚZD!' : win === 0 ? 'DÖNTETLEN' : win < 0 ? 'BAL NYERT' : 'JOBB NYERT';
      offset += (s.offset - offset) * (1 - Math.exp(-18 * dt));
      // Alul az erőmérő: a mutató ugyanott jár, ahol a fényjelző.
      const dial = Math.round(offset * 60);
      sign.draw([s.heat, text, s.swap === null && s.remaining, dial].join(), (c, w, h) => {
        lit(c, `${s.heat}/3`, w * 0.1, h * 0.36, h * 0.36, '#8feaff', w * 0.18);
        lit(c, text, w * 0.5, h * 0.36, h * 0.56, !win ? s.tul ? '#ffe450' : '#f2fdff' : win < 0 ? BLUE : PINK, w * 0.58);
        if (win === null && s.swap === null) lit(c, `${s.remaining} mp`, w * 0.9, h * 0.36, h * 0.36, s.remaining <= 3 ? '#ff6a55' : '#8feaff', w * 0.18);
        c.shadowBlur = 0;
        for (let k = -12; k <= 12; k++) {
          const on = dial / 5 >= k - 0.5 && k > 0 || dial / 5 <= k + 0.5 && k < 0;
          c.fillStyle = k < 0 ? BLUE : k > 0 ? PINK : '#ffe450';
          c.globalAlpha = on || !k ? 1 : 0.22;
          c.fillRect(w * (0.5 + k * 0.036) - 13, h * (k ? 0.76 : 0.71), 26, h * (k ? 0.14 : 0.24));
        }
        c.globalAlpha = 1;
      });
      // A húzás ereje simán követi a szervert, a sav és a kábel pedig a saját tempójában halad: egyik sem ugrik.
      pull += (s.tension - pull) * (1 - Math.exp(-5 * dt));
      flow += dt * (0.45 + 0.35 * pull); shake += dt * (3 + 12 * pull);
      pool.material.uniforms.time.value = flow; pool.material.uniforms.le.value = s.le;
      bubbles.material.color.set(LEVEK[s.le][0]); bubbles.material.emissive.set(LEVEK[s.le][1]);
      tolt += ((s.tul ? 1 : 0) - tolt) * (1 - Math.exp(-10 * dt));
      for (let j = 0; j < BUBBLES; j++) {
        const life = (time * (0.45 + 0.06 * (j % 5)) + j * 0.37) % 1, turn = Math.floor(time * (0.45 + 0.06 * (j % 5)) + j * 0.37), size = life < 0.9 ? 0.05 + 0.2 * life * (0.6 + 0.4 * (j % 3)) : 0;
        matrix.makeScale(size, size * 0.8, size).setPosition(Math.sin(37 * j + turn * 2.3) * 1.5, SURFACE, Math.sin(11 * j + turn * 5.1) * 4.4);
        bubbles.setMatrixAt(j, matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
      cable.mesh.visible = mark.visible = win === null && s.swap === null;
      cable.mesh.position.set(1.9 * offset, 0.92, 0);
      cable.mesh.material.emissiveIntensity = 0.12 + 0.5 * pull + tolt * (1 + 0.5 * Math.sin(time * 26)); cable.mesh.material.emissive.set(tolt > 0.3 ? '#ffd23a' : '#5fd8ff');
      cable.bend(shake, pull);
      mark.position.set(2.45 * offset, 0.92 - 0.16 * (1 - pull), 0);
      light.material.opacity = 0.5 + 0.3 * pull;
      light.scale.setScalar(3.4 + 2.6 * tolt + 1.2 * pull + 0.1 * Math.sin(time * 6));
      sparks -= dt;
      if (sparks <= 0 && (s.tension > 0.38 || s.tul) && win === null && s.swap === null) {
        particles.burst(mark.position.x, 1.5, 0, 3, '#ffe479', 3);
        sparks = 0.17;
      }
      poses.forEach((p, i) => {
        const lost = !!win && s.side[i] === -win, ring = splash[i];
        ring.since += dt;
        ring.m.visible = ring.since < 0.6;
        ring.m.scale.setScalar(0.5 + 2.2 * ring.since);
        ring.m.material.opacity = Math.max(0, 1 - ring.since / 0.6);
        p.ring = !lost;
        p.floor = lost ? null : TOP;
        p.clip = lost ? 'Fall' : win !== null ? 'Win' : 'Idle';
        if (!lost) p.node.position.y += TOP;
        else if (p.y < SURFACE - 0.4) {
          if (p.shown && ring.since > 5) { ring.since = 0; ring.m.position.set(Math.max(-1.3, Math.min(1.3, p.x)), SURFACE + 0.05, p.z); particles.burst(ring.m.position.x, SURFACE + 0.2, p.z, 16, ACID, 7); }
          if (p.y < SURFACE - 1.6) p.node.visible = false;
        }
        if (s.swap !== null) {
          // Átállás: a sav fölött ugrik, a saját oldalán fut. Aki a helyén marad, arra a szabály nem fordítja oldalra.
          p.clip = p.y > 0.15 || p.y < -0.05 ? 'Jump' : Math.abs(p.angle) > 1 ? 'Run' : 'Idle';
          p.floor = Math.abs(p.x) < 1.9 ? null : TOP;
        }
        if (win === null && s.swap === null && s.side[i]) {
          const side = s.side[i], tug = Math.sin(time * 11 + i) * pull;
          p.node.position.x += side * tug * 0.07;
          // A bal és a jobb keze a képen a másik oldalon van, mert felénk fordul.
          hands[i].forEach((h, n) => cable.at(h, p.x - side * 0.4 + (n ? -0.36 : 0.36) - cable.mesh.position.x, shake, pull).add(cable.mesh.position).add(palm));
          p.hold = { points: hands[i], lean: 0.1 + 0.2 * pull + 0.05 * tug, away: side };
        }
      });
    },
  };
}
