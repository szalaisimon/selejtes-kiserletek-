import { DataTexture, Group, Mesh, NearestFilter, PlaneGeometry, RGBAFormat, ShaderMaterial, UnsignedByteType } from 'three';
import { CHARACTERS } from '../../shared/characters.ts';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, ENAMEL, INK, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import { hex, lcd, lit } from '../premium.ts';
import type { Shot, View } from '../view.ts';
import { bomba, festek } from './bomba.ts';
import { CELLS, COLS, ROWS, TILE, percent, type MutagenState } from './state.ts';

/**
 * A festék élő trutyi: a szabályok 64 x 32 cellájából lekerekített, domború, csillogó foltok lesznek.
 * Minden képpont a környező 36 cella színei közül a legerősebbet kapja, a pontokat továbbra is a cellák adják.
 * Egy cella: a mostani gazdája, az előző, és hogy hol tart a kettő közt az átfestés, ettől folyik a széle, és nem cellánként ugrik.
 */
function goo(map: DataTexture) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: map }, time: { value: 0 }, colors: { value: COLORS.flatMap(hex) } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float time; uniform float colors[18]; varying vec2 at;
      void main() {
        vec2 p = vec2(at.x, 1. - at.y) * vec2(${COLS}., ${ROWS}.) - .5, base = floor(p), f = p - base;
        float w[7]; for (int i = 0; i < 7; i++) w[i] = 0.;
        float sum = 0.;
        for (int y = -2; y <= 3; y++) for (int x = -2; x <= 3; x++) {
          vec2 d = vec2(float(x), float(y)) - f; float g = exp(-dot(d, d) * .5);
          ivec2 c = clamp(ivec2(base) + ivec2(x, y), ivec2(0), ivec2(${COLS - 1}, ${ROWS - 1}));
          vec4 t = texelFetch(map, c, 0);
          w[int(t.r * 255. + .5)] += g * t.b; w[int(t.g * 255. + .5)] += g * (1. - t.b); sum += g;
        }
        int best = 0, next = 0; float a = -1., b = 0.;
        for (int i = 0; i < 7; i++) { if (w[i] > a) { b = a; next = best; a = w[i]; best = i; } else if (w[i] > b) { b = w[i]; next = i; } }
        float edge = (a - b) / sum;
        if (best == 0) { gl_FragColor = vec4(.03, .12, .14, .26 * (1. - smoothstep(0., .5, edge)) * step(.001, b)); return; }
        float wave = .055 * sin(p.x * .9 + time * .8 + sin(p.y * .7 - time * .5) * 1.6) * sin(p.y * 1.1 - time * .6);
        float h = sqrt(smoothstep(0., .8, edge)) + wave;
        vec2 slope = vec2(dFdx(h), dFdy(h)) / max(1e-4, length(vec2(dFdx(p.x), dFdy(p.y))) * .7);
        vec3 n = normalize(vec3(-slope * .8, 1.));
        vec3 col = vec3(colors[(best - 1) * 3], colors[(best - 1) * 3 + 1], colors[(best - 1) * 3 + 2]);
        float light = clamp(dot(n, normalize(vec3(-.45, .6, .75))), 0., 1.);
        col *= .62 + .55 * light;
        col += pow(clamp(dot(n, normalize(vec3(-.32, .5, .95))), 0., 1.), 42.) * .5 * (1. - .75 * smoothstep(.0, .06, .06 - length(slope)));
        // Két festék között sötétebb árok fut, a szabad padló felé puhán fogy el.
        gl_FragColor = next == 0 ? vec4(col, .97 * smoothstep(0., .05, edge)) : vec4(col * (.72 + .28 * smoothstep(0., .12, edge)), .97);
        #include <colorspace_fragment>
      }`,
  });
}

export async function loadPremium(): Promise<View<MutagenState>> {
  const shot: Shot = { x: 0, y: 0, z: -1.15, width: 35.3, height: 19.86, pitch: 60, fov: 22, tavol: 18.56 / 19.86 };
  const root = new Group(), cells = new Uint8Array(CELLS * 4), map = new DataTexture(cells, COLS, ROWS, RGBAFormat, UnsignedByteType), festve = festek();
  map.magFilter = map.minFilter = NearestFilter;
  map.unpackAlignment = 1;
  const paint = new Mesh(new PlaneGeometry(COLS * TILE, ROWS * TILE), goo(map));
  paint.rotation.x = -Math.PI / 2;
  paint.position.y = 0.02;
  paint.renderOrder = -20;
  const shade = shadowCatcher(24.6, 12.6, 0, 0.03, 0, 0.34);
  shade.renderOrder = -10;
  root.add(await backdrop('mutagen', shot, 'premium'), paint, shade);
  const timer = lcd(root, 7.7, 1.55, 0, 0.8, -8.55, 90), chart = lcd(root, 14.6, 9.6, 0, 4.2, 1.6, shot.pitch);
  // Az eredménylap mindig a figurák előtt van.
  chart.mesh.renderOrder = 60;
  chart.mesh.material.depthTest = false;
  const splat = COLORS.map(() => 0), ajandek = bomba(root);
  let folyik = false;
  return {
    root, shot, premium: true, shadows: true, background: '#b4e0d2',
    reset() { splat.fill(0); festve.reset(); cells.fill(0); map.needsUpdate = true; chart.clear(); },
    handle(e, { particles, poses }) {
      if (e.type !== 'safe') return;
      const p = poses[e.slot]; particles.burst(p.x, 0.8, p.z, 26, COLORS[e.slot], 9); particles.burst(p.x, 0.8, p.z, 10, '#ffffff', 7);
    },
    update(s, ctx) {
      const { nameOf, poses, figures, time, dt, particles } = ctx;
      ajandek(s, ctx);
      if (festve.lep(s, dt) || folyik) {
        const { kie } = festve, no = Math.ceil(255 * dt / 0.12);
        folyik = false;
        for (let k = 0, n = 0; k < CELLS; k++, n += 4) {
          if (cells[n] !== kie[k]) { if (cells[n + 2] > 127) cells[n + 1] = cells[n]; cells[n] = kie[k]; cells[n + 2] = 0; }
          if (cells[n + 2] < 255) { cells[n + 2] = Math.min(255, cells[n + 2] + no); folyik = true; }
        }
        map.needsUpdate = true;
      }
      paint.material.uniforms.time.value = time;
      const last = s.remaining <= 5;
      timer.draw(`${s.remaining}`, (c, w, h) => {
        // Az idő csíkban is fogy, így egy pillantásból látszik.
        c.fillStyle = '#1d4552';
        c.fillRect(w * 0.06, h * 0.82, w * 0.88, h * 0.09);
        c.fillStyle = last ? '#ff6a55' : '#59e2ff';
        c.fillRect(w * 0.06, h * 0.82, w * 0.88 * s.remaining / 27, h * 0.09);
        lit(c, s.result ? 'VÉGE!' : `${s.remaining} mp`, w / 2, h * 0.44, h * 0.68, last ? '#ff6a55' : '#8feaff', w * 0.9);
      });
      poses.forEach((p, i) => {
        if (!p.shown) return;
        p.node.scale.multiplyScalar(0.86);
        if (time > splat[i] && !s.result && Math.hypot(figures[i].vx, figures[i].vz) > 1) {
          particles.burst(p.x, 0.3, p.z, 3, COLORS[i], 3.5);
          splat[i] = time + 0.12;
        }
        if (s.result) p.clip = s.counts[i] === Math.max(...s.counts) ? 'Win' : null;
      });
      chart.mesh.visible = s.result > 0;
      if (!chart.mesh.visible) return;
      const progress = smooth(clamp01(s.result / 1.25));
      chart.mesh.scale.setScalar(0.85 + 0.15 * smooth(s.result / 0.25));
      const slots = s.counts.map((_, i) => i).filter((i) => poses[i].shown).sort((a, b) => s.counts[b] - s.counts[a]), best = s.counts[slots[0]];
      chart.draw(`${progress}${slots.join()}`, (c, w, h) => {
        c.fillStyle = ENAMEL; c.strokeStyle = INK; c.lineWidth = 10;
        c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 40); c.fill(); c.stroke();
        c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = INK;
        c.font = '900 104px Tabla, sans-serif';
        c.fillText(best === s.counts[slots[1]] ? 'HOLTVERSENY' : 'LEGTÖBB MUTAGÉN', 62, 106, w - 124);
        const row = (h - 200) / Math.max(4, slots.length);
        slots.forEach((i, j) => {
          const y = 178 + row * (j + 0.5), tall = row * 0.66, full = w - 640;
          c.font = `900 ${Math.min(72, row * 0.72)}px Tabla, sans-serif`;
          c.fillStyle = INK; c.textAlign = 'left';
          c.fillText((nameOf?.(i) ?? CHARACTERS[i].name).toLocaleUpperCase('hu'), 62, y, 290);
          c.fillStyle = '#10201f1f';
          c.beginPath(); c.roundRect(370, y - tall / 2, full, tall, tall / 2); c.fill();
          c.fillStyle = COLORS[i];
          c.beginPath(); c.roundRect(370, y - tall / 2, Math.max(tall, full * s.counts[i] / Math.max(1, best) * progress), tall, tall / 2); c.fill();
          c.fillStyle = INK; c.textAlign = 'right';
          c.fillText(percent(s.counts[i] * progress), w - 56, y, 200);
        });
      });
    },
  };
}
