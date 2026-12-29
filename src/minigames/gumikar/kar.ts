import {
  BufferAttribute, CapsuleGeometry, CylinderGeometry, DynamicDrawUsage, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type Object3D,
} from 'three';
import { enamel, ink, oval, put, white } from '../asztal.ts';
import { hex } from '../premium.ts';

const RINGS = 26, SIDES = 12, side = new Vector3();
/** Vastag gumikar két pont között. Nyúlva elvékonyodik, visszarántva hullámzik. A csúcsai képkockánként mozdulnak, a hálója végig ugyanaz. */
export function rubber(root: Object3D, color: string) {
  const g = new CylinderGeometry(1, 1, 1, SIDES, RINGS - 1, true), pos = g.getAttribute('position') as BufferAttribute, nor = g.getAttribute('normal') as BufferAttribute;
  pos.setUsage(DynamicDrawUsage); nor.setUsage(DynamicDrawUsage);
  // A sima henger közös anyaga helyett saját: a gumi puhábban csillog, mint a zománc.
  const mesh = put(root, new Mesh(g, new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0})));
  mesh.castShadow = true; mesh.frustumCulled = false;
  return {
    mesh,
    /** `thick`: vastagság, `wave`: a hullám kilengése, `phase`: hol tart. */
    draw(a: Vector3, b: Vector3, thick: number, wave: number, phase: number) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = Math.hypot(dx, dz) || 1e-4;
      side.set(-dz / flat, 0, dx / flat);
      let n = 0;
      for (let j = 0; j < RINGS; j++) {
        const u = j / (RINGS - 1), hump = Math.sin(Math.PI * u), sway = wave * hump * Math.sin(u * 11 - phase), r = thick * (1 + 0.35 * (1 - hump) + 0.1 * wave * Math.sin(u * 17 - phase * 1.4));
        const x = a.x + dx * u + side.x * sway, y = a.y + dy * u, z = a.z + dz * u + side.z * sway;
        for (let i = 0; i <= SIDES; i++, n++) {
          const w = i / SIDES * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
          pos.setXYZ(n, x + side.x * c * r, y + s * r, z + side.z * c * r); nor.setXYZ(n, side.x * c, s, side.z * c);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
  };
}

/** Nagy rajzfilmkesztyű, +z felé mutat, a kézfeje van fölül. `grip` 0: tárt tenyér, 1: marok. */
export function glove(root: Object3D, color: string) {
  const g = put(root, new Group()), skin = enamel(color), ball = new SphereGeometry(1, 22, 16);
  const palm = put(g, new Mesh(ball, skin), 0, 0, 0.1);
  palm.scale.set(0.82, 0.5, 0.78); palm.castShadow = true;
  const cuff = put(g, new Mesh(new TorusGeometry(0.46, 0.2, 12, 28), enamel(white)), 0, 0, -0.62);
  cuff.castShadow = true;
  const fingers = [-1, 0, 1].map((n) => {
    const f = put(g, new Group(), n * 0.5, 0.02, 0.62 - Math.abs(n) * 0.12), m = put(f, new Mesh(new CapsuleGeometry(0.27, n ? 0.42 : 0.56, 6, 14).rotateX(Math.PI / 2), skin), 0, 0, 0.34);
    m.castShadow = true; f.rotation.y = n * 0.3;
    return f;
  });
  const thumb = put(g, new Group(), -0.68, 0, 0.1), t = put(thumb, new Mesh(new CapsuleGeometry(0.25, 0.42, 6, 14).rotateX(Math.PI / 2), skin), 0, 0, 0.3);
  t.castShadow = true;
  // Három varrás a kézfejen, mint a rajzfilmekben.
  for (const n of [-1, 0, 1]) { const s = oval(g, ink, n * 0.3, 0.47 - Math.abs(n) * 0.07, 0.12, 0.045, 0.035, 0.26); s.castShadow = false; }
  return {
    g,
    pose(grip: number, spread = 0) {
      fingers.forEach((f, i) => { f.rotation.x = 1.35 * grip - 0.12; f.rotation.y = (i - 1) * (0.3 + 0.18 * spread) * (1 - 0.8 * grip); });
      thumb.rotation.set(0.7 * grip, -0.95 + 0.9 * grip - 0.25 * spread, 0);
    },
  };
}

/** Vastag célzófény a kesztyűtől addig, amit eltalálna: nyilak futnak rajta. Az útja 1 egység = 1 világbeli egység. */
export function beam(root: Object3D, color: string) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { color: { value: hex(color) }, len: { value: 1 }, time: { value: 0 }, hit: { value: 1 } },
    vertexShader: 'varying vec2 p; uniform float len; void main() { p = vec2(uv.x * 2. - 1., (1. - uv.y) * len); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 p; uniform vec3 color; uniform float len, time, hit;
      void main() {
        float a = abs(p.x), f = fract((p.y + a * .55 - time * 3.4) / 1.5), v = smoothstep(.0, .05, f) * smoothstep(.56, .5, f) * step(a, .74);
        float szel = smoothstep(.8, .86, a) * smoothstep(1., .96, a), be = smoothstep(.0, .5, p.y), ki = mix(smoothstep(len, len - 5., p.y), 1., hit);
        gl_FragColor = vec4(mix(color * .5, color, max(v, .25)), be * ki * max(max(v * .95, szel * .95), .3));
        #include <colorspace_fragment>
      }`,
  });
  const turn = put(root, new Group(), 0, 0.05, 0), m = put(turn, new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), material));
  m.renderOrder = 3; m.frustumCulled = false;
  return {
    turn,
    draw(x: number, z: number, angle: number, from: number, to: number, hit: boolean, time: number) {
      const len = Math.max(0.01, to - from);
      turn.position.x = x + Math.sin(angle) * from; turn.position.z = z + Math.cos(angle) * from; turn.rotation.y = angle;
      m.scale.set(0.95, 1, len);
      material.uniforms.len.value = len; material.uniforms.time.value = time; material.uniforms.hit.value = hit ? 1 : 0;
    },
  };
}
