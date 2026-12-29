import { CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { buborekanyag, uveg } from '../../minigames/formak.ts';
import { smooth } from '../../minigames/kozos.ts';
import { cso, doboz, egbolt, GOLYO, GOMB, Halom, HENGER, karika, KARIKA, kever, LAMPA, LEGTOBB, ruganyos, szakasz, zomanc, type Allas, type Szoba } from './kozos.ts';

/**
 * A gyomor: kerek savmedence barackszín redők között. A közepén egy óriási buborék lélegzik, körülötte félig megemésztett ételek úsznak, azokon vezet az út.
 * Az esemény egy böffentés: buborék nő a bábu köré, felviszi, átlebeg vele, kipukkad, és a bábu a tóba dobott kő módjára pottyan a másik ételre.
 */
const FAL = ['#f0b98c', '#f7cfa6', '#e9a982'], SAV = '#b9da72', KREM = '#fff6e2';
const m1 = new Matrix4();
const TETO = 0.62;
/** Alsó félgömb. */
const FELGOMB = new SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

function savto(ido: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    toneMapped: false, uniforms: { ido, szin: { value: new Color(SAV) }, hely: { value: Array.from({ length: LEGTOBB + 1 }, () => new Vector2(99, 99)) } },
    vertexShader: 'varying vec3 vW, vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */`varying vec3 vW, vP; uniform float ido; uniform vec3 szin; uniform vec2 hely[${LEGTOBB + 1}];
      void main() {
        vec2 p = vW.xz, w = p + 0.5 * vec2(sin(p.y * 0.9 + ido * 0.5), sin(p.x * 0.8 - ido * 0.4));
        // Nagy, lassú foltok és minden úszó tárgy körül két táguló, elhaló gyűrű.
        float m = sin(w.x * 0.75) * sin(w.y * 0.9 + 0.6 * sin(w.x * 0.5)), gy = 0.0, ar = 0.0;
        for (int i = 0; i < ${LEGTOBB + 1}; i++) {
          float r = length(p - hely[i]), nagy = i == ${LEGTOBB} ? 2.6 : 1.35;
          ar = max(ar, smoothstep(nagy + 0.55, nagy - 0.1, r));
          for (int k = 0; k < 2; k++) { float u = fract(ido * 0.28 + float(i) * 0.31 + float(k) * 0.5); gy += smoothstep(0.11, 0.0, abs(r - nagy - 1.5 * u)) * (1.0 - u) * smoothstep(0.0, 0.12, u); }
        }
        vec3 N = normalize((viewMatrix * vec4(0.13 * cos(w.x * 1.6 + ido), 1.0, 0.13 * cos(w.y * 1.8 - ido * 1.2), 0.0)).xyz), V = normalize(-vP), H = normalize(${LAMPA} + V);
        vec3 c = szin * (1.0 + 0.055 * smoothstep(-0.25, 0.35, m)) * mix(1.0, 0.70, ar);
        c = mix(c, vec3(0.97, 1.0, 0.84), 0.55 * min(1.0, gy));
        c += 0.35 * smoothstep(0.5, 0.8, pow(max(0.0, dot(N, H)), 60.0));
        // A partnál világosabb, habos szegély.
        c = mix(c, vec3(0.96, 0.98, 0.80), smoothstep(10.2, 12.4, length(p * vec2(1.0, 1.42))) * 0.7);
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Hét különböző étel, mindnek ugyanott van a teteje, és mindegyiken világos perem jelöli a mezőt. */
function etelek(root: Group, anyag: ShaderMaterial): Group[] {
  const kesz = [
    // Halkonzerv, felhajtott fedéllel.
    (h: Halom) => h.tesz(doboz(3.0, 1.3, 2.3, 0.6), '#d9e4e6', [0, 0, 0]).tesz(doboz(3.06, 0.62, 2.36, 0.3), '#8fb6c9', [0, -0.12, 0]).tesz(doboz(2.7, 0.2, 2.0, 0.1), '#f3f7f4', [0, 0.52, 0]),
    // Pirítós, egy harapás hiányzik belőle.
    (h: Halom) => h.tesz(doboz(2.7, 0.9, 2.3, 0.35), '#d6a468', [0, 0.1, 0]).tesz(GOMB, '#d6a468', [-0.6, 0.1, -1.0], [0.85, 0.45, 0.6]).tesz(GOMB, '#d6a468', [0.6, 0.1, -1.0], [0.85, 0.45, 0.6]).tesz(doboz(2.3, 0.2, 1.95, 0.1), '#f6dba8', [0, 0.52, 0]),
    // Fánk rózsaszín mázzal.
    (h: Halom) => {
      h.tesz(KARIKA, '#dcab6f', [0, -0.02, 0], [1.0, 1.0, 2.0], [Math.PI / 2, 0, 0]).tesz(HENGER, '#dcab6f', [0, 0, 0], [1.05, 0.7, 1.05]).tesz(HENGER, '#f3bccb', [0, 0.42, 0], [1.2, 0.36, 1.2]).tesz(karika(1.12, 0.16), '#f3bccb', [0, 0.44, 0], 1, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 9; i++) h.tesz(GOLYO, ['#fff6e2', '#a9d3dd', '#f7e08f'][i % 3], [1.12 * Math.cos(i * 0.7), 0.6, 1.12 * Math.sin(i * 0.7)], [0.13, 0.05, 0.06], [0, i, 0]);
      return h;
    },
    // Lyukas sajt.
    (h: Halom) => { h.tesz(HENGER, '#f4d98c', [0, 0, 0], [1.42, 1.1, 1.42]).tesz(karika(1.36, 0.12), '#f8e6ab', [0, 0.5, 0], 1, [Math.PI / 2, 0, 0]); for (let i = 0; i < 7; i++) h.tesz(GOLYO, '#ddb862', [1.4 * Math.cos(i * 0.9), -0.05 + 0.2 * Math.sin(i * 3), 1.4 * Math.sin(i * 0.9)], [0.2, 0.17, 0.2]); return h; },
    // Dinnye, magokkal.
    (h: Halom) => { h.tesz(FELGOMB, '#9fc98d', [0, 0.42, 0], [1.55, 1.2, 1.55]).tesz(HENGER, '#9fc98d', [0, 0.36, 0], [1.54, 0.22, 1.54]).tesz(HENGER, '#eef4d4', [0, 0.42, 0], [1.46, 0.24, 1.46]).tesz(HENGER, '#f3a497', [0, 0.46, 0], [1.34, 0.26, 1.34]); for (let i = 0; i < 8; i++) h.tesz(GOLYO, '#5d4a4c', [1.12 * Math.cos(i * 0.785), 0.59, 1.12 * Math.sin(i * 0.785)], [0.07, 0.03, 0.11], [0, -i * 0.785 + Math.PI / 2, 0]); return h; },
    // Csokis keksz.
    (h: Halom) => { h.tesz(HENGER, '#d9a870', [0, 0.1, 0], [1.42, 0.8, 1.42]).tesz(karika(1.36, 0.2), '#d9a870', [0, 0.32, 0], 1, [Math.PI / 2, 0, 0]); for (let i = 0; i < 9; i++) h.tesz(GOLYO, '#8a6250', [1.16 * Math.cos(i * 0.7 + 0.2), 0.53, 1.16 * Math.sin(i * 0.7 + 0.2)], [0.18, 0.1, 0.16]); return h; },
    // Úszógumi: valaki strandnak nézte.
    (h: Halom) => { for (let i = 0; i < 8; i++) h.tesz(GOLYO, i % 2 ? '#fbf6ec' : '#a9d3dd', [1.02 * Math.cos(i * 0.785), 0.1, 1.02 * Math.sin(i * 0.785)], [0.56, 0.5, 0.56]); return h.tesz(HENGER, '#fbf6ec', [0, 0.32, 0], [1.05, 0.5, 1.05]); },
  ];
  return kesz.map((f) => {
    const g = new Group(), h = f(new Halom());
    h.tesz(HENGER, KREM, [0, 0.565, 0], [0.98, 0.07, 0.98]).tesz(HENGER, '#f0dcb8', [0, 0.59, 0], [0.8, 0.05, 0.8]);
    h.kesz(g, anyag); root.add(g);
    return g;
  });
}

export class Gyomor implements Szoba {
  readonly root = new Group();
  readonly shot = { x: 0, y: -0.1, z: 0.4, width: 23.5, height: 14.8, pitch: 39, fov: 30 };
  readonly koveto = { x: 0.16, y: 0 };
  readonly csepp = SAV;
  private readonly ido = { value: 0 };
  private readonly fal: ShaderMaterial; private readonly to: ShaderMaterial;
  private readonly tal: Group[]; private readonly nagy: Group; private readonly hal: Mesh; private readonly bolt: Group;
  private readonly bub: Group; private readonly gyongy: InstancedMesh; private volt = 0; private readonly aprok: { m: Mesh; x: number; z: number; f: number; r: number }[];
  private readonly a = new Vector3(); private readonly b = new Vector3();

  constructor() {
    const { root, ido } = this;
    egbolt(root, '#f0c39c', '#fbe6cd');
    this.bolt = new Group(); root.add(this.bolt);
    // Hátul egymás fölé hajló, puha redők, elöl alacsony part.
    const fal = this.fal = zomanc(ido, '#fbe3c8', 34, 80), h = new Halom();
    const redo = (r: number, y: number, v: number, tol: number, ig: number, szin: string, mag: number, nyujt = 0.72) => {
      const p: [number, number, number][] = [];
      for (let i = 0; i <= 26; i++) { const a = kever(tol, ig, i / 26), rr = r + 0.55 * Math.sin(i * 1.35 + mag); p.push([rr * Math.cos(a), y + 0.3 * Math.sin(i * 0.9 + mag * 2), -rr * nyujt * Math.sin(a)]); }
      for (const w of [p[0], p[26]]) h.tesz(GOMB, szin, w, v, [0, 0, 0], 0.14);
      h.tesz(cso(p, v, false, 110), szin, [0, 0, 0], 1, [0, 0, 0], 0.14);
    };
    for (let j = 0; j < 6; j++) redo(13.0 + [0, 1.1, 1.7, 1.9, 1.5, 0.6][j], 0.1 + j * 2.35, 1.7, -[0.8, 0.55, 0.4, 0.3, 0.3, 0.3][j], Math.PI + [0.8, 0.55, 0.4, 0.3, 0.3, 0.3][j], FAL[j % 3], j * 1.7);
    redo(12.7, -1.0, 1.35, Math.PI, Math.PI * 2, FAL[1], 4, 0.86);
    // A be- és a kijárat: puha, gyűrűs torok.
    for (const o of [-1, 1]) {
      const x = o * 8.9, y = 2.5, z = -5.3, ry = -o * 0.55;
      h.tesz(karika(1.75, 0.62), '#ee9f94', [x, y, z], 1, [0, ry, 0], 0.08).tesz(karika(1.28, 0.36), '#f7bdb0', [x + -o * 0.25, y, z + 0.35], 1, [0, ry, 0], 0.06).tesz(GOMB, '#8c4a55', [x, y, z], [1.35, 1.35, 0.3], [0, ry, 0]);
    }
    h.kesz(this.bolt, fal);
    this.to = savto(ido);
    const viz = new Mesh(new CircleGeometry(17, 40).rotateX(-Math.PI / 2), this.to); viz.position.y = -0.42; viz.scale.z = 0.86; root.add(viz);
    this.tal = etelek(root, zomanc(ido));
    // A középső nagy buborék, benne egy fej-gerinc-farok hal.
    this.nagy = new Group(); this.nagy.position.set(0, -0.3, -0.5); root.add(this.nagy);
    const csont = new Halom().tesz(GOMB, '#fdf8e8', [-1.0, 0, 0], [0.5, 0.42, 0.3]).tesz(GOLYO, '#5b5a66', [-1.1, 0.1, 0.24], 0.1).tesz(doboz(1.7, 0.13, 0.13, 0.06), '#fdf8e8', [0.1, 0, 0]);
    for (let i = 0; i < 4; i++) csont.tesz(doboz(0.12, 0.98 - i * 0.18, 0.12, 0.05), '#fdf8e8', [-0.32 + i * 0.32, 0, 0], 1, [0, 0, 0.2]);
    csont.tesz(doboz(0.12, 0.62, 0.12, 0.05), '#fdf8e8', [1.05, 0.2, 0], 1, [0, 0, -0.75]).tesz(doboz(0.12, 0.62, 0.12, 0.05), '#fdf8e8', [1.05, -0.2, 0], 1, [0, 0, 0.75]);
    this.hal = csont.kesz(this.nagy, zomanc(ido)); this.hal.scale.setScalar(1.25);
    const hej = new Mesh(new SphereGeometry(1, 40, 28), buborekanyag('#d3ea8c', ido)); hej.scale.setScalar(2.55); hej.renderOrder = 3; this.nagy.add(hej);
    this.bub = uveg(hej.geometry, 6, '#d6f08c', 1); root.add(this.bub);
    const hab = new MeshBasicMaterial({ color: '#eef8c4', toneMapped: false });
    // Habgyöngyök jelölik az utat mezőtől mezőig, ahogy kint a fonal.
    this.gyongy = new InstancedMesh(GOLYO, new MeshBasicMaterial({ color: KREM, toneMapped: false }), 3 * (LEGTOBB + 1)); this.gyongy.frustumCulled = false; root.add(this.gyongy);
    this.aprok = Array.from({ length: 12 }, (_, i) => { const m = new Mesh(GOLYO, hab); root.add(m); return { m, x: 9.6 * Math.sin(i * 2.4 + 0.5) * Math.sqrt((i + 1.5) / 13), z: 5.6 * Math.cos(i * 2.4 + 0.5) * Math.sqrt((i + 1.5) / 13), f: i * 0.37, r: 0.16 + 0.07 * (i % 4) }; });
  }

  hely(k: number, n: number, out: Vector3): Vector3 {
    if (k < 0 || k > n - 1) { const kint = k < 0 ? -k : k - n + 1, o = k < 0 ? -1 : 1; this.korben(k < 0 ? 0 : n - 1, n, this.b); return out.set(o * 8.8, 1.5, -4.6).lerp(this.b, 1 - Math.min(1, kint)); }
    return this.korben(k, n, out);
  }
  /** Patkó a nagy buborék körül: hátul indul, elöl megy el, és a másik oldalon ér hátra. */
  private korben(k: number, n: number, out: Vector3): Vector3 {
    const fok = n > 4 ? 128 : n > 3 ? 96 : 74, a = (90 - fok + (2 * fok * k) / Math.max(1, n - 1)) * Math.PI / 180;
    return out.set(-7.9 * Math.cos(a), TETO, 0.2 + 3.9 * Math.sin(a));
  }

  update(s: Allas): void {
    const { time, n } = s, e = s.event, t = e ? s.t : -1;
    this.ido.value = time;
    // Korgás: a falak összehúzódnak, a tó kavarog, a nagy buborék beszippantja magát, aztán a böffentéstől kipufog.
    const korog = e ? szakasz(t, 0, 0.35) * (1 - szakasz(t, 1.25, 1.45)) : 0, boff = e ? Math.exp(-3.2 * Math.max(0, t - 1.35)) * (t > 1.35 ? Math.sin((t - 1.35) * 17) : 0) : 0;
    this.fal.uniforms.lok.value = 1.6 * korog * Math.sin(t * 24) * 0.4 - 1.1 * korog + 2.2 * boff;
    this.bolt.scale.set(1 - 0.02 * korog + 0.02 * boff, 1 - 0.05 * korog + 0.06 * boff, 1);
    const lelek = 0.9 + 0.13 * Math.sin(time * 1.1) + 0.02 * Math.sin(time * 5.3), kicsi = e ? 1 - 0.5 * szakasz(t, 0.1, 1.3) + 0.5 * ruganyos(szakasz(t, 3.0, 3.9)) : 1;
    this.nagy.scale.set(lelek * kicsi * (2 - lelek) ** 0.3, lelek * kicsi, lelek * kicsi);
    this.hal.rotation.set(0.25 * Math.sin(time * 0.7), time * 0.45, 0.2 * Math.sin(time * 0.9)); this.hal.position.y = 1.05 + 0.12 * Math.sin(time * 1.4);
    const ring = this.to.uniforms.hely.value as Vector2[];
    for (let i = 0; i < LEGTOBB; i++) {
      const g = this.tal[i];
      g.visible = i < n;
      if (!g.visible) { ring[i].set(99, 99); continue; }
      const p = this.korben(i, n, this.a), rezeg = e && i === s.from ? korog * 0.13 * Math.sin(t * 31) : 0;
      g.position.set(p.x, 0.07 * Math.sin(time * 1.5 + i * 1.3) - 0.5 * s.dips[i], p.z);
      g.rotation.set(0.035 * Math.sin(time * 1.2 + i * 2) + 0.3 * rezeg, 0.35 * Math.sin(i * 2.7), 0.035 * Math.cos(time * 1.4 + i) + rezeg);
      ring[i].set(p.x, p.z);
    }
    ring[LEGTOBB].set(0, -0.5);
    for (const b of this.aprok) {
      const u = (time * (0.32 + 0.05 * (b.f % 3)) + b.f) % 1, k = u < 0.86 ? Math.sin(Math.PI * 0.5 * u / 0.86) : 0;
      b.m.position.set(b.x, -0.42 + 0.1 * k, b.z); b.m.scale.set(b.r * k + 0.001, b.r * k * 0.8 + 0.001, b.r * k + 0.001);
    }
    if (n !== this.volt) {
      this.volt = n; this.gyongy.count = 0;
      for (let j = 0; j < n - 1; j++) {
        const db = n > 4 ? 2 : 3;
        for (let i = 0; i < db; i++) { const p = this.korben(j + 0.5 + (i - (db - 1) / 2) * (n > 4 ? 0.13 : 0.1), n, this.a); this.gyongy.setMatrixAt(this.gyongy.count++, m1.makeScale(0.17, 0.1, 0.17).setPosition(p.x, -0.36, p.z)); }
      }
      this.gyongy.instanceMatrix.needsUpdate = true;
    }
    this.bub.visible = !!e && t > 0.75 && t < 3.0;
    if (e) this.boff(s, t);
  }

  private boff(s: Allas, t: number): void {
    const honnan = this.hely(s.from, s.n, this.a), hova = this.hely(s.to, s.n, this.b), seat = s.seats[s.event!.slot], pukk = 3.0, le = 3.32;
    const no = ruganyos(szakasz(t, 0.8, 1.4)), fel = smooth(szakasz(t, 1.3, 2.1)), at = smooth(szakasz(t, 1.6, 2.9)), mag = 2.5 * fel + 0.18 * Math.sin(t * 5) * fel;
    if (t < pukk) {
      seat.x = kever(honnan.x, hova.x, at); seat.z = kever(honnan.z, hova.z, at) + 0.5 * Math.sin(Math.PI * at); seat.y = honnan.y + mag;
      seat.clip = 'Fear'; seat.tilt = s.nyugodt ? 0 : fel * 0.45 * Math.sin((t - 1.3) * 4.2); seat.angle = s.nyugodt ? 0 : at * Math.PI * 2;
      const r = 2.05 * no * (1 + 0.05 * Math.sin(t * 9) + 0.12 * szakasz(t, 2.85, pukk));
      this.bub.position.set(seat.x, seat.y + 1.35 - 1.9 * (1 - Math.min(1, no)), seat.z);
      this.bub.scale.set(r * (1 + 0.06 * Math.sin(t * 7)), r * (1 - 0.06 * Math.sin(t * 7)), r);
      if (s.most(0.8)) s.csepp.burst(honnan.x, 0, honnan.z, 10, SAV, 4.5, 0.2, -0.4);
      return;
    }
    // Egy pillanatra megáll a levegőben, aztán zuhan.
    const esik = szakasz(t, pukk + 0.1, le);
    seat.x = hova.x; seat.z = hova.z; seat.y = hova.y + 2.5 * (1 - esik * esik); seat.angle = 0;
    seat.clip = t < le ? 'Fall' : 'Dizzy'; seat.tilt = 0;
    if (s.most(pukk)) s.csepp.burst(hova.x, seat.y + 1.3, hova.z, 14, '#dff0a6', 6, 0.17, -0.4, 0.5);
    if (s.most(le)) { s.dips[s.to] = 1.3; seat.bump = 0.5; s.csepp.burst(hova.x, 0, hova.z, 18, SAV, 7, 0.26, -0.4); }
  }
}
