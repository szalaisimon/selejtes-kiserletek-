import { Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, RingGeometry, ShaderMaterial, SphereGeometry, Color, Vector3, type Object3D } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, ViewContext } from '../view.ts';
import { alak, doboz, egbolt, felhok, golyo, gyur, gyuru, hangulat, jel, kocka, kup, Robbanasok, rud, test, TUS, vaszon, type Darab } from './rajz.ts';
import { celpont, FEDELZET, HAJO, hajo, hajohely, hullam, irany, iv, type CsataState } from './state.ts';

/** A zászlók: fekete alapon csont koponya, fehér alapon szemgolyó koronával. */
export function zaszlokep(cs: number): ReturnType<typeof vaszon> {
  return vaszon(256, 224, (c, w, h) => {
    const [alap, arny, rajz] = cs ? ['#f7f1e4', '#d9cfe0', '#33243f'] : ['#30213f', '#1f142b', '#f6eedb'];
    c.fillStyle = alap; c.fillRect(0, 0, w, h);
    c.fillStyle = arny; for (let i = 0; i < 4; i++) c.fillRect(0, i * h / 4 + h / 5.4, w, h / 4 - h / 5.4 + 2);
    c.fillStyle = c.strokeStyle = rajz; c.lineWidth = 15; c.lineCap = 'round';
    const x = w / 2, y = h / 2;
    if (!cs) {
      for (const o of [-1, 1]) { c.beginPath(); c.moveTo(x - o * 74, y + 66); c.lineTo(x + o * 74, y + 14); c.stroke(); }
      c.beginPath(); c.ellipse(x, y - 14, 56, 50, 0, 0, 7); c.fill(); c.fillRect(x - 32, y + 16, 64, 38);
      c.fillStyle = alap; for (const o of [-1, 1]) { c.beginPath(); c.ellipse(x + o * 23, y - 10, 15, 18, 0, 0, 7); c.fill(); } for (const o of [-1, 0, 1]) c.fillRect(x + o * 18 - 3, y + 34, 6, 20);
    } else {
      c.beginPath(); c.ellipse(x, y + 18, 60, 52, 0, 0, 7); c.fill(); c.fillStyle = alap; c.beginPath(); c.ellipse(x, y + 18, 48, 40, 0, 0, 7); c.fill();
      c.fillStyle = rajz; c.beginPath(); c.arc(x, y + 18, 24, 0, 7); c.fill(); c.fillStyle = alap; c.beginPath(); c.arc(x + 9, y + 9, 8, 0, 7); c.fill();
      c.fillStyle = rajz; c.beginPath(); c.moveTo(x - 46, y - 38); [[-52, -84], [-24, -60], [0, -92], [24, -60], [52, -84], [46, -38]].forEach(([a, b]) => c.lineTo(x + a, y + b)); c.fill();
    }
    c.strokeStyle = rajz; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
  });
}
/** Lobogó vitorla vagy zászló: hullámzó sík a képpel, lépcsős árnyékkal. */
export function lobogo(parent: Object3D, w: number, h: number, cs: number, has = 0.9) {
  const m = new ShaderMaterial({
    uniforms: { kep: { value: zaszlokep(cs) }, ido: { value: 0 }, has: { value: has }, tuk: { value: cs ? -1 : 1 } }, toneMapped: false, side: 2,
    vertexShader: /* glsl */`varying vec2 u; varying float e; uniform float ido, has;
      void main() { u = uv; vec3 p = position; float k = sin(uv.x * 3.14159) * (0.6 + 0.4 * sin(uv.y * 3.14159)); p.z += has * k + 0.12 * sin(uv.x * 7.0 - ido * 4.0) * has; p.y += 0.05 * sin(uv.x * 5.0 - ido * 3.0); e = uv.x + 0.18 * sin(uv.y * 5.0 + ido * 1.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`varying vec2 u; varying float e; uniform sampler2D kep; uniform float tuk;
      void main() { vec4 c = texture2D(kep, vec2(tuk > 0.0 ? u.x : 1.0 - u.x, u.y)); c.rgb *= e > 0.72 ? vec3(0.68, 0.60, 0.80) : vec3(1.0, 0.97, 0.94); gl_FragColor = vec4(c.rgb, 1.0);
      #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(w, h, 12, 6), m); parent.add(mesh);
  return { mesh, ido: m.uniforms.ido as { value: number } };
}

const FA = [{ test: '#46325c', also: '#2c1e3d', csik: '#e8d9b4', fed: '#8a6a7c', korlat: '#c9b48f' }, { test: '#f2e7d6', also: '#b9a3b4', csik: '#6d4f7e', fed: '#c9a988', korlat: '#8e6f93' }] as const;
function hajotest(cs: number): Darab[] {
  const f = FA[cs], d: Darab[] = [
    { g: alak([[6.3, 3.5], [4.75, 0.6], [3.5, -2.2], [-4.2, -2.2], [-5.0, 0.4], [-5.7, 5.1], [-5.2, 5.1], [-5.0, 4.0], [-1.6, 4.0], [-1.6, 3.0], [1.4, 3.0], [1.4, 2.2], [4.7, 2.2]], 3.3, 0.1), c: f.test },
    { g: alak([[4.55, 0.35], [3.5, -2.2], [-4.2, -2.2], [-4.95, 0.35]], 3.42, 0.06), c: f.also },
    { g: alak([[5.6, 2.25], [5.2, 1.6], [-5.15, 1.6], [-5.3, 2.05]], 3.46, 0.03), c: f.csik },
    // Orrdísz: tátott szájú hal.
    { g: golyo, c: f.csik, p: [6.35, 3.55, 0], s: [0.75, 0.55, 0.5] }, { g: kup(0.3, 0.8), c: f.csik, p: [7.05, 3.75, 0], r: [0, 0, -1.2] },
    { g: golyo, c: '#fff6da', p: [6.5, 3.85, 0.4], s: 0.2 }, { g: golyo, c: TUS, p: [6.58, 3.88, 0.56], s: 0.09 },
  ];
  for (const { x, y } of FEDELZET) { const w = x > 2 ? 3.3 : 3.0, cx = x > 2 ? 3.05 : x > -1 ? -0.1 : -3.3; d.push({ g: kocka(w + 0.2, 0.2, 3.7, 0.05), c: f.fed, p: [cx, y - 0.1, 0] }); for (let i = 0; i < 4; i++) d.push({ g: kocka(0.12, 0.75, 0.12, 0.04), c: f.korlat, p: [cx - w / 2 + 0.2 + i * (w - 0.4) / 3, y + 0.35, -1.6] }); d.push({ g: kocka(w, 0.14, 0.18, 0.05), c: f.korlat, p: [cx, y + 0.75, -1.6] }); }
  // Lőrések és palánkvonalak a felénk néző oldalon.
  for (let i = 0; i < 4; i++) d.push({ g: rud(0.36, 0.36, 0.1, 18), c: f.csik, p: [3.2 - i * 2.05, 0.95, 1.76], r: [Math.PI / 2, 0, 0] }, { g: rud(0.25, 0.25, 0.14, 18), c: '#140d1d', p: [3.2 - i * 2.05, 0.95, 1.77], r: [Math.PI / 2, 0, 0] });
  for (const y of [2.55, 3.35]) d.push({ g: doboz(3, 0.05, 0.04), c: f.also, p: [-3.4, y, 1.77] });
  d.push({ g: doboz(5.6, 0.05, 0.04), c: f.also, p: [-2, 2.6, 1.77] });
  // Tatlámpa és árboc.
  d.push({ g: rud(0.17, 0.25, 11.2), c: f.korlat, p: [-0.75, 7.2, -1.05] }, { g: rud(0.12, 0.12, 6.4), c: f.korlat, p: [-0.75, 12.05, -0.95], r: [0, 0, Math.PI / 2] }, { g: rud(0.1, 0.1, 5.4), c: f.korlat, p: [-0.75, 7.0, -0.95], r: [0, 0, Math.PI / 2] });
  d.push({ g: kocka(0.9, 0.55, 0.9, 0.12), c: f.korlat, p: [-0.75, 12.7, -1.05] });
  return d;
}
/** Ágyú a gazdája színében, a csöve előre néz (+x). */
function agyutest(color: string): { cso: Darab[]; talp: Darab[] } {
  const v = Math.PI / 2;
  return {
    cso: [{ g: rud(0.3, 0.42, 1.5, 18), c: color, p: [0.35, 0, 0], r: [0, 0, -v] }, { g: gyuru(0.36, 0.1), c: '#2a1c38', p: [1.02, 0, 0], r: [0, v, 0] }, { g: gyuru(0.42, 0.07), c: '#2a1c38', p: [0.05, 0, 0], r: [0, v, 0] }, { g: golyo, c: color, p: [-0.45, 0, 0], s: 0.42 }, { g: golyo, c: '#2a1c38', p: [-0.95, 0, 0], s: 0.16 }, { g: rud(0.22, 0.22, 0.08, 16), c: '#120a1a', p: [1.1, 0, 0], r: [0, 0, v] }],
    talp: [{ g: kocka(1.1, 0.3, 0.9, 0.08), c: '#7a5262', p: [0, -0.3, 0] }, ...[-0.35, 0.4].flatMap((x): Darab[] => [-0.5, 0.5].map((z) => ({ g: rud(0.24, 0.24, 0.12, 14), c: '#3b2849', p: [x, -0.46, z] as [number, number, number], r: [v, 0, 0] as [number, number, number] })))],
  };
}

export function lang(parent: Object3D, h: ReturnType<typeof hangulat>, meret = 1): { node: Group; update(t: number): void } {
  const node = new Group(), r = [['#ef5a3c', 1], ['#ffb13d', 0.66], ['#fff2a0', 0.34]] as const;
  const nyelv = r.map(([c, s], i) => { const o = test(node, h, [{ g: golyo, c, p: [0, 0.45, 0], s: [0.42, 0.5, 0.3] }, { g: kup(0.38, 1.3, 9), c, p: [0, 1.15, 0] }], { vonal: i ? 0 : 0.8, izzik: 1 }); o.node.position.z = i * 0.22; o.node.scale.setScalar(s); return o.node; });
  parent.add(node); node.scale.setScalar(meret);
  return { node, update(t) { nyelv.forEach((n, i) => { n.scale.y = r[i][1] * (0.85 + 0.25 * Math.sin(t * 13 + i * 2 + node.position.x)); n.rotation.z = 0.14 * Math.sin(t * 9 + i + node.position.x); }); } };
}

export function tenger() {
  const root = new Group(), h = hangulat('#fff0d8', '#8a5aa8', '#ffb27a', -0.35, 0.75, 0.62);
  const eg = egbolt('#ff9a5c', '#e8577a', '#3c2260', '#ffd98a', 0, 6, 11, 0.13);
  root.add(eg.mesh, felhok(h, [[-34, 4, -46, 3.4], [-19, 9, -50, 2.6], [23, 7, -48, 3.2], [38, 3, -45, 3.8], [6, 17, -52, 2.2], [-40, 16, -52, 2.8], [30, 18, -52, 2.4]], '#ffd3c0'));
  // A cél a távolban: a Savkirály vára.
  const sziluett = new Mesh(gyur([{ g: doboz(6, 4, 1), c: '#7a3a68' }, { g: doboz(1.6, 8, 1), c: '#7a3a68', p: [-3.2, 1.6, 0] }, { g: doboz(1.6, 9, 1), c: '#7a3a68', p: [3.2, 2, 0] }, { g: doboz(2.4, 10, 1), c: '#7a3a68', p: [0, 2.4, 0] }, { g: kup(1.3, 2.4, 4), c: '#7a3a68', p: [-3.2, 6.8, 0] }, { g: kup(1.3, 2.4, 4), c: '#7a3a68', p: [3.2, 7.7, 0] }, { g: kup(1.9, 3, 4), c: '#7a3a68', p: [0, 8.9, 0] }, { g: golyo, c: '#7a3a68', p: [0, -3, 0], s: [9, 3, 1] }]), jel('#ffffff')); (sziluett.material as { vertexColors?: boolean }).vertexColors = true;
  sziluett.position.set(0, 2.2, -44); sziluett.scale.setScalar(0.72); root.add(sziluett);

  // Savtenger: lépcsős színek, tajtékvonalak, és a nagy hullám végiggurul rajta.
  const viz = { ido: { value: 0 }, ger: { value: -99 } };
  const tengerlap = new Mesh(new PlaneGeometry(110, 56, 110, 34).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: viz, toneMapped: false,
    vertexShader: /* glsl */`uniform float ido, ger; varying vec3 q; varying float m;
      void main() { vec3 p = position; float t = (p.x - ger) / 3.6; m = 0.22 * sin(p.x * 0.55 + ido * 1.3) + 0.2 * sin(p.z * 0.8 - ido * 1.1 + p.x * 0.2) + 3.0 * exp(-t * t) * smoothstep(26.0, 14.0, -p.z - 24.0 + 24.0); p.y += m; q = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`uniform float ido; varying vec3 q; varying float m;
      void main() { float k = m + 0.35 * sin(q.x * 0.9 + 2.0 * sin(q.z * 0.5 + ido * 0.4) + ido * 0.8) + 0.25 * sin(q.z * 1.7 - ido);
        vec3 c = mix(vec3(0.05, 0.22, 0.12), vec3(0.16, 0.48, 0.10), step(-0.2, k)); c = mix(c, vec3(0.42, 0.76, 0.10), step(0.22, k)); c = mix(c, vec3(0.86, 1.0, 0.45), smoothstep(0.03, 0.0, abs(k - 0.24)) + step(2.35, k));
        float t = clamp((-q.z - 8.0) / 44.0, 0.0, 1.0); c = mix(c, vec3(0.98, 0.42, 0.24), t * t * 0.85); gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  tengerlap.position.set(0, 0, -20); root.add(tengerlap);
  /** Fametszetszerű hullámsor a hajók előtt. */
  const sor = (z: number, y: number, r: number, a: string, b: string, seb: number) => {
    const m = new ShaderMaterial({
      uniforms: { ...viz, a: { value: new Color(a) }, b: { value: new Color(b) }, r: { value: r }, seb: { value: seb } }, toneMapped: false,
      vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`varying vec2 q; uniform vec3 a, b; uniform float ido, ger, r, seb;
        void main() { float t = (q.x - ger) / 3.6, x = q.x + ido * seb, i = floor(x / r), u = fract(x / r) - 0.5, y = q.y - 3.0 - 2.1 * exp(-t * t) - 0.16 * sin(i * 2.4 + ido * 1.6);
          float el = r * 0.42 * (sqrt(max(0.0, 1.0 - 3.4 * (u - 0.1) * (u - 0.1))) - 0.55); if (y > el) discard;
          float me = el - y; vec3 c = a;
          // Lejjebb egymás mögé bújó kagylósorok, mint a régi japán hullámképeken.
          float s = r * 0.36, jo = 9.0; for (int k = 0; k < 7; k++) { float so = float(k), ux = fract(x / r + 0.5 * so) - 0.5; vec2 g = vec2(ux * r, y + r * 0.34 + so * s); float l = length(g); if (g.y > 0.0 && l < r * 0.54) jo = l / (r * 0.54); }
          if (jo < 1.5) { c = mix(c, b, step(abs(fract(jo * 3.0 + 0.12) - 0.5), 0.09) * 0.6); c = mix(c, a * 0.62, smoothstep(0.75, 1.0, jo) * 0.55); }
          c = mix(b, c, smoothstep(0.0, 0.02, me - 0.13)); c = mix(c, a * 0.4, smoothstep(1.2, 4.6, me));
          gl_FragColor = vec4(mix(c, vec3(0.08, 0.04, 0.12), smoothstep(0.045, 0.03, me)), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const o = new Mesh(new PlaneGeometry(90, 9), m); o.position.set(0, y - 3, z); root.add(o);
  };
  sor(2.6, 0.15, 3.1, '#5cb52a', '#e9ffa0', 1.5); sor(4.4, -1.0, 4.4, '#2f8630', '#a8e84a', -1.1);

  const hajok = [0, 1].map((cs) => {
    const node = new Group(), belso = new Group(); node.add(belso); root.add(node); belso.scale.x = irany(cs);
    const t = test(belso, h, hajotest(cs)), vit = lobogo(belso, 5.8, 4.7, cs), zaszlo = lobogo(belso, 2.2, 1.3, cs, 0.35);
    vit.mesh.position.set(-0.75, 9.55, -0.8); zaszlo.mesh.position.set(-1.9, 13.6, -1);
    const lyukak = [[2.3, 1.7], [-1.4, 1.9], [-3.7, 2.7]].map(([x, y], i) => { const o = new Mesh(alak(Array.from({ length: 11 }, (_, k) => { const a = k / 11 * 6.283, r = k % 2 ? 0.42 : 0.78; return [Math.cos(a) * r, Math.sin(a) * r] as const; }), 0.04, 0), jel('#150c1c')); o.position.set(x, y, 1.83); belso.add(o); const l = lang(belso, h, 0.8); l.node.position.set(x + 0.1, y - 0.2, 1.95); return { o, l, i }; });
    const hordo = new Group(); belso.add(hordo);
    const hr = test(hordo, h, [{ g: rud(0.5, 0.5, 1.15, 16), c: '#5a3550' }, { g: golyo, c: '#5a3550', s: [0.6, 0.5, 0.6] }, { g: gyuru(0.53, 0.07), c: '#ffcf6b', p: [0, 0.32, 0], r: [Math.PI / 2, 0, 0] }, { g: gyuru(0.53, 0.07), c: '#ffcf6b', p: [0, -0.32, 0], r: [Math.PI / 2, 0, 0] }, { g: rud(0.05, 0.05, 0.4), c: '#ffe9b0', p: [0.1, 0.75, 0], r: [0, 0, -0.4] }], { vonal: 1.4 });
    const szikra = new Mesh(new SphereGeometry(0.2, 8, 6), jel('#fff2a0')); szikra.position.set(0.2, 0.98, 0); hordo.add(szikra);
    const kor = new Mesh(new RingGeometry(0.95, 1.12, 26), jel('#fff2a0', 0.9)); kor.position.z = 0.7; hordo.add(kor);
    return { node, belso, t, vit, zaszlo, lyukak, hordo, hr, szikra, kor, villan: 0 };
  });
  // Ágyúk a gazdájuk színében, meg a zsoldosé csontszínben.
  const agyuk = [...COLORS, '#e9dfc4'].map((c) => { const node = new Group(), cso = new Group(), t = agyutest(c); root.add(node); test(node, h, t.talp); const cs = test(cso, h, t.cso); node.add(cso); return { node, cso, anyag: cs.anyag, rug: 0, iv: 0, c: 0 }; });

  // Célív: pettyek a gazda színében, a végén célkereszt.
  const PETTY = 20, m4 = new Matrix4(), petty = new InstancedMesh(new SphereGeometry(0.17, 8, 6), jel('#ffffff', 1, { elol: true }), 7 * PETTY), pettyker = new InstancedMesh(new SphereGeometry(0.25, 8, 6), jel(TUS, 1, { elol: true }), 7 * PETTY), szin = new Color();
  petty.frustumCulled = pettyker.frustumCulled = false; petty.renderOrder = 9; pettyker.renderOrder = 8; for (let i = 0; i < 7; i++) for (let k = 0; k < PETTY; k++) petty.setColorAt(i * PETTY + k, szin.set(COLORS[i] ?? '#fff6da')); root.add(pettyker, petty);
  const celok = [...COLORS, '#fff6da'].map((c) => { const g = new Group(), k = new Mesh(new RingGeometry(0.62, 0.86, 28), jel(c, 1, { elol: true })), s = new Mesh(new RingGeometry(0.54, 0.96, 28), jel(TUS, 1, { elol: true })); s.renderOrder = 8; k.renderOrder = 9; g.add(s, k); g.userData.nyers = true; root.add(g); return { g, k }; });

  const golyok = Array.from({ length: 18 }, () => { const node = new Group(), t = test(node, h, [{ g: golyo, c: '#ffffff', s: 0.36 }], { izzik: 0.5, vonal: 1.3 }), cs = new Mesh(kup(0.33, 2.3, 10).rotateX(Math.PI).translate(0, -1.15, 0), jel('#ffffff', 0.65)); node.add(cs); root.add(node); node.visible = false; node.userData.nyers = true; return { node, t, cs, id: -1 }; });
  const orias = test(root, h, [{ g: golyo, c: '#fff2a0', s: 1.1 }, ...Array.from({ length: 7 }, (_, i): Darab => ({ g: kup(0.55, 2.6, 8), c: i % 2 ? '#ef5a3c' : '#ffb13d', p: [-1.1 - 0.3 * (i % 3), Math.sin(i * 0.9) * 0.7, Math.cos(i * 0.9) * 0.7], r: [0, 0, Math.PI / 2] }))], { izzik: 0.8, vonal: 1.6 });
  orias.node.userData.nyers = true;
  const bumm = new Robbanasok(h, 10); root.add(bumm.root);
  const shot: Shot = { x: 0, y: 5.6, z: 0, width: 33, height: 17.4, pitch: 5, fov: 26 };
  let elozo: (number | null)[] = [null, null], kov = 0;
  const v = new Vector3();

  return {
    root, shot, bumm, background: '#e8577a',
    reset() { bumm.clear(); for (const g of golyok) { g.id = -1; g.node.visible = false; } elozo = [null, null]; },
    update(s: CsataState, ctx: ViewContext, szine: (ki: number) => number) {
      const { ora } = s, letszam = [0, 1].map((cs) => s.harcosok.filter((k) => k.cs === cs).length), dt = ctx.dt;
      viz.ido.value = ora; eg.u.ido.value = ora * 0.12; viz.ger.value = hullam(ora) ?? -99;
      const vege = s.sz === 'vege' && s.nyer !== null && s.nyer >= 0, vesztes = vege ? 1 - s.nyer! : -1;
      hajok.forEach((o, cs) => {
        const p = hajo(cs, ora), sul = cs === vesztes ? smooth((s.t - 2) / 2.2) : 0;
        o.node.position.set(p.x, p.y - 9 * sul, 0); o.node.rotation.z = p.dol + irany(cs) * -0.55 * sul;
        o.vit.ido.value = o.zaszlo.ido.value = ora;
        o.villan = Math.max(0, o.villan - dt * 5); o.t.anyag.uniforms.villan.value = o.villan;
        const elet = s.fel === 1 ? s.allas[cs] : 1;
        for (const { o: l, l: lg, i } of o.lyukak) { l.visible = lg.node.visible = elet < 0.78 - i * 0.26 || cs === vesztes && s.t > 1.5; if (lg.node.visible) lg.update(ctx.time + i); }
        const hx = s.hordo[cs]; o.hordo.visible = hx !== null && s.sz !== 'vege';
        if (hx !== null) { const lx = hx * irany(cs), fy = lx > 1.4 ? FEDELZET[0].y : lx > -1.6 ? FEDELZET[1].y : FEDELZET[2].y; o.hordo.position.set(lx, fy + 0.6, 1.25); const u = Math.sin(ctx.time * 7); o.hordo.scale.setScalar(1 + 0.06 * u); o.szikra.scale.setScalar(0.7 + 0.5 * Math.abs(Math.sin(ctx.time * 23))); o.kor.scale.setScalar(1 + 0.12 * u); }
        else if (elozo[cs] !== null && s.fel === 1) { v.set(elozo[cs]!, 4, 1).applyMatrix4(m4.makeTranslation(p.x, p.y, 0)); bumm.add(v.x, v.y, 2.2, 3); o.villan = 1; }
        elozo[cs] = hx;
      });
      agyuk.forEach((a) => { a.node.visible = false; }); celok.forEach((c) => { c.g.visible = false; });
      let db = 0;
      s.harcosok.forEach((k) => {
        const n = szine(k.ki), a = agyuk[n], p = hajohely(k, letszam[k.cs], ora), i = irany(k.cs), sul = k.cs === vesztes ? smooth((s.t - 2) / 2.2) : 0;
        a.node.visible = true; a.rug = Math.max(0, a.rug - dt * 4);
        a.node.position.set(p.x + i * (1.0 - 0.45 * a.rug), p.y + 0.68 - 9 * sul, 0.75); a.node.scale.x = i; a.node.rotation.z = p.dol;
        // A cső követi a töltést, lövés után pedig visszaereszkedik. Az ív nem villan: kinő, és a lövés után elfogy.
        const lo = k.c !== null && s.sz === 'megy', c = a.c += ((k.c ?? 0) - a.c) * (1 - Math.exp(-dt * (k.c === null ? 9 : 45))); a.iv = clamp01(a.iv + dt * (lo ? 9 : -9));
        a.cso.rotation.z = 0.5 + 0.35 * c; a.cso.scale.setScalar(1 + 0.13 * c + (k.c === null ? 0 : 0.03 * Math.sin(ctx.time * 40) * c)); a.anyag.uniforms.villan.value = k.c === null ? 0 : 0.35 * c * (0.5 + 0.5 * Math.sin(ctx.time * 26));
        if (!a.iv) return;
        const x1 = celpont(k.cs, k.c ?? c, ora + HAJO.ido), cel = hajo(1 - k.cs, ora + HAJO.ido), rajta = Math.abs(x1 - cel.x) < HAJO.fel, x0 = p.x + i * 1.9, y0 = p.y + 1.45, y1 = rajta ? cel.y + 2.9 : 0;
        for (let q = 1; q < PETTY; q++) { const e = iv(x0, y0, x1, y1, q / PETTY), r = (0.7 + 0.5 * q / PETTY) * clamp01(a.iv * 2 - q / PETTY); petty.setMatrixAt(db, m4.makeScale(r, r, r).setPosition(e.x, e.y, 2.4)); pettyker.setMatrixAt(db, m4); petty.setColorAt(db++, szin.set(COLORS[k.ki] ?? '#fff6da')); }
        const o = celok[n]; o.g.visible = true; o.g.position.set(x1, y1, 2.5); o.g.scale.setScalar(Math.max(0.01, a.iv * (rajta ? 1.25 + 0.12 * Math.sin(ctx.time * 18) : 0.7)));
      });
      petty.count = pettyker.count = db; petty.instanceMatrix.needsUpdate = pettyker.instanceMatrix.needsUpdate = true; if (petty.instanceColor) petty.instanceColor.needsUpdate = true;
      // Golyók: aki eltűnt, az becsapódott.
      for (const g of golyok) if (g.id >= 0 && !s.golyok.some((x) => x.id === g.id)) {
        const { x, y } = g.node.position, viz2 = y < 1.6; if (s.fel === 1 && s.sz === 'megy') { bumm.add(x, Math.max(0.4, y), 2.3, viz2 ? 1.3 : 1.7, viz2); if (!viz2) hajok[x > 0 ? 1 : 0].villan = 0.75; }
        g.id = -1; g.node.visible = false;
      }
      for (const b of s.golyok) {
        if (s.fel !== 1) break;
        let g = golyok.find((x) => x.id === b.id);
        if (!g) { g = golyok.find((x) => x.id < 0); if (!g) continue; g.id = b.id; const k = s.harcosok[b.h], n = szine(k.ki), c = COLORS[k.ki] ?? '#fff6da'; g.t.anyag.uniforms.szin.value.set(c); (g.cs.material as { color: Color }).color.set(c); agyuk[n].rug = 1; bumm.add(b.x, b.y, 1.6, 0.8); }
        g.node.visible = true; g.node.position.set(b.x, b.y, 1.2); g.node.rotation.z = Math.atan2(b.vy, b.vx) - Math.PI / 2;
      }
      // Lezárás: a győztes óriásgolyója, robbanássorozat, süllyedés.
      orias.node.visible = vege && s.t < 1.5;
      if (vege) {
        const a = hajo(s.nyer!, ora), b = hajo(vesztes, ora), i = irany(s.nyer!), u = clamp01(s.t / 1.5), e = iv(a.x + i * 3, 4.5, b.x, b.y + 3, u);
        orias.node.position.set(e.x, e.y, 2.6); orias.node.rotation.z = Math.atan2(4.6 * (1 - 2 * u), i * 4.6) ; orias.node.scale.setScalar(1.25 + 0.15 * Math.sin(ctx.time * 30));
        if (s.t > 1.5 && s.t < 3.1 && ctx.time > kov) { const n = Math.floor(s.t * 10); kov = ctx.time + 0.13; bumm.add(b.x + 4.2 * Math.sin(n * 2.7), 2 + 3 * Math.abs(Math.sin(n * 1.3)), 2.4, s.t < 1.65 ? 5.5 : 2.4 + (n % 3)); if (s.t < 1.65) hajok[vesztes].villan = 0.8; }
        if (s.t > 3 && ctx.time > kov) { kov = ctx.time + 0.2; bumm.add(b.x + 3 * Math.sin(s.t * 9), 0.3, 2.8, 1.8, true); }
      }
      bumm.update(dt * (s.sz === 'vege' && s.t > 1.5 && s.t < 2 ? 0.45 : 1));
      // Kamera: címnél az egyik hajó orrától úszik ki, lezárásnál ráközelít a süllyedőre.
      const be = s.sz === 'vs' ? 0 : s.sz === 'cim' ? smooth(s.t / (s.t + s.left)) : 1, ra = vege ? smooth((s.t - 1.1) / 0.9) * 0.75 : 0;
      shot.x = -7 * (1 - be) + (vege ? hajo(vesztes, ora).x * 0.8 * ra : 0); shot.y = 5.6 - 0.8 * (1 - be) - 1 * ra; shot.width = 33 - 12 * (1 - be) - 13 * ra; shot.height = 17.4 - 6 * (1 - be) - 7 * ra; shot.yaw = -24 * (1 - be) + (vege ? irany(vesztes) * 12 * ra : 0); shot.pitch = 5 - 3 * (1 - be);
    },
  };
}
