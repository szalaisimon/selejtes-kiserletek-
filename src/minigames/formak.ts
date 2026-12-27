import {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, FrontSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion,
  ShaderMaterial, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import type { Clip } from './view.ts';

/**
 * Az élő tárgyak közös anyagai és mozgása: zselé, üveg, lötyögő folyadék, rugó, fröccsenés.
 * Az anyagok egyetlen rövid, fényforrás nélküli shaderek: a gyenge gépen is ugyanígy látszanak, és olcsóbbak a megvilágított anyagnál.
 */

/** Merről süt a lámpa, világtérben. Ugyanonnan, ahonnan a Stage napja. */
const LAMPA = 'normalize((viewMatrix * vec4(-0.36, 0.86, 0.38, 0.0)).xyz)';
const CSUCS = /* glsl */`
  varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec3 vW;
  uniform vec3 szin;
  void main() {
    vec3 n = normal; vec4 p = vec4(position, 1.0);
    vC = szin;
    #ifdef USE_COLOR
      vC *= color;
    #endif
    #ifdef USE_INSTANCING
      mat3 im = mat3(instanceMatrix);
      n = im * (n / max(vec3(1e-6), vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]))));
      p = instanceMatrix * p;
      #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
      #endif
    #endif
    vN = normalMatrix * n;
    vec4 mv = modelViewMatrix * p;
    vW = (modelMatrix * p).xyz;
    vP = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const ELEJE = /* glsl */`varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec3 vW;`;

/** Nedves zselé: a széle áttetszőbb és világosabb, a teteje élesen csillan. A szín a hálóé, a példányé vagy a csúcsoké. */
export function zsele(color: string | Color = '#ffffff', opts: { vertexColors?: boolean; atlatszo?: number; feny?: number; /** Belefagyott buborékok, ennyi egységenként: álló, vízszintes felülethez. */ buborek?: number } = {}): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { szin: { value: new Color(color) }, sur: { value: opts.atlatszo ?? 0.9 }, feny: { value: opts.feny ?? 1 }, bub: { value: opts.buborek ?? 0 } },
    vertexColors: !!opts.vertexColors, transparent: true, depthWrite: true, toneMapped: false,
    vertexShader: CSUCS,
    fragmentShader: /* glsl */`${ELEJE}
      uniform float sur, feny, bub;
      float zaj(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP), L = ${LAMPA}, H = normalize(L + V);
        float f = 1.0 - max(0.0, dot(N, V)), d = dot(N, L) * 0.5 + 0.5;
        // Belül sötétebb és telt, a lámpával szemközti szélén átüt a fény.
        vec3 c = vC * mix(0.5, 1.04, d * d) + vC * 0.34 * pow(1.0 - d, 2.0) + (vC * 0.42 + 0.05) * pow(f, 3.0);
        if (bub > 0.0) {
          vec2 q = vW.xz * bub, i = floor(q), u = fract(q) - 0.5 - 0.5 * (vec2(zaj(i + 3.1), zaj(i + 7.7)) - 0.5);
          float r = mix(0.06, 0.17, zaj(i + 1.7)), l = length(u);
          c += step(0.45, zaj(i)) * vC * (0.22 * smoothstep(r, r - 0.04, l) + 0.5 * smoothstep(0.04, 0.0, length(u - vec2(-0.35, -0.35) * r)));
        }
        float s = pow(max(0.0, dot(N, H)), 90.0), puha = pow(max(0.0, dot(N, H)), 14.0);
        c += feny * (smoothstep(0.25, 0.6, s) * 0.85 + 0.09 * puha);
        gl_FragColor = vec4(min(c, vec3(1.0)), clamp(sur - 0.28 * pow(f, 2.5) + s, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
}

/** Hömpölygő trutyi nagy felületre: csúcsszínek, márványos habcsíkok, amelyek a kamera felé úsznak, és mozgó, nedves csillanás. Az `ido` uniformot képkockánként állítani kell. */
export function hompolygo(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { szin: { value: new Color('#ffffff') }, ido: { value: 0 } }, vertexColors: true, toneMapped: false, vertexShader: CSUCS,
    fragmentShader: /* glsl */`${ELEJE}
      uniform float ido;
      void main() {
        vec2 p = vW.xz * vec2(0.85, 1.15); p.y -= ido * 0.55;
        // Egymásba hajló hullámok szintvonalai: ettől márványos a hab, zajtextúra nélkül.
        vec2 w = p + 0.55 * vec2(sin(p.y * 1.7 + ido * 0.6), sin(p.x * 1.4 - ido * 0.5));
        float m = sin(w.x * 1.6 + 0.6 * sin(w.y * 2.1)) + sin(w.y * 1.9 + 0.8 * sin(w.x * 1.3)), k = abs(fract(m * 0.75) - 0.5) * 2.0;
        vec3 N = normalize(vN + 0.42 * vec3(cos(w.x * 3.2 + ido), 0.0, cos(w.y * 3.6 - ido * 1.3))), V = normalize(-vP), L = ${LAMPA}, H = normalize(L + V);
        float f = 1.0 - max(0.0, dot(N, V)), d = dot(N, L) * 0.5 + 0.5, h = max(0.0, dot(N, H));
        vec3 c = vC * mix(0.55, 1.12, d) + vC * 0.35 * pow(f, 2.0);
        c = mix(c, vC * 0.45 + 0.52, 0.62 * smoothstep(0.80, 0.93, k) + 0.16 * smoothstep(0.35, 0.8, k));
        c += 0.8 * smoothstep(0.45, 0.75, pow(h, 70.0)) + 0.14 * pow(h, 10.0);
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Nedves szemgolyó a csúcsok színével: a pereme rózsás, az alja árnyékos, a széle nedvesen csillan. (A lámpa fényfoltja a modell része.) */
export function szemanyag(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { szin: { value: new Color('#ffffff') } }, vertexColors: true, toneMapped: false, vertexShader: CSUCS,
    fragmentShader: /* glsl */`${ELEJE}
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP), L = ${LAMPA};
        float f = 1.0 - max(0.0, dot(N, V)), d = dot(N, L) * 0.5 + 0.5;
        vec3 c = vC * mix(vec3(0.62, 0.55, 0.66), vec3(1.04), smoothstep(0.05, 0.8, d));
        c = mix(c, c * vec3(1.0, 0.72, 0.72), 0.5 * smoothstep(0.35, 0.85, f)) + vC * vec3(0.16, 0.2, 0.26) * pow(f, 4.0);
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Szappanbuborék: a közepe átlátszó, a széle telt, rajta lassan kavargó hártya és ablaktükröződés. Az `ido` uniformot képkockánként állítani kell. */
export function buborekanyag(color: string, ido: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { szin: { value: new Color(color) }, ido }, transparent: true, depthWrite: false, toneMapped: false, vertexShader: CSUCS,
    fragmentShader: /* glsl */`${ELEJE}
      uniform float ido;
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP);
        float f = 1.0 - max(0.0, dot(N, V)), h = 0.5 + 0.5 * sin(N.y * 7.0 + 2.2 * sin(N.x * 3.0 + ido * 0.9) + ido * 1.3);
        vec2 u = N.xy - vec2(-0.40, 0.47); u = vec2(u.x + 0.35 * u.y, u.y - 0.2 * u.x) / vec2(0.15, 0.18);
        float a = smoothstep(1.0, 0.86, max(abs(u.x), abs(u.y))) * smoothstep(0.03, 0.14, min(abs(u.x), abs(u.y)));
        float b = 0.55 * smoothstep(0.05, 0.02, abs(length(N.xy) - 0.84)) * smoothstep(0.55, 0.9, dot(normalize(N.xy + 1e-4), vec2(0.72, -0.69)));
        vec3 c = mix(vC * (0.92 + 0.16 * h), vC * 0.45 + 0.55, 0.3 * h * (1.0 - f) + 0.45 * smoothstep(0.86, 1.0, f));
        gl_FragColor = vec4(mix(c, vec3(1.0), max(a, b)), min(1.0, 0.48 + 0.1 * h + 0.55 * pow(f, 1.8) + a + b));
        #include <colorspace_fragment>
      }`,
  });
}

/** Kétrétegű üveg ugyanarra a formára: a belső fal halványan, a külső a szélén fehéren és két csillanással. */
export function uveg(geometry: BufferGeometry, order = 5, color = '#d9f2ff', ero = 1): Group {
  const g = new Group();
  for (const kint of [false, true]) {
    const m = new Mesh(geometry, new ShaderMaterial({
      uniforms: { szin: { value: new Color(color) }, ero: { value: ero } }, side: kint ? FrontSide : BackSide, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: CSUCS,
      fragmentShader: /* glsl */`${ELEJE}
        uniform float ero;
        void main() {
          vec3 N = normalize(vN), V = normalize(-vP), L = ${LAMPA};
          float f = 1.0 - abs(dot(N, V));
          ${kint ? /* glsl */`
          // Ablak tükröződik benne: balra fent négy kis tábla, jobbra lent halvány ív.
          vec2 u = N.xy - vec2(-0.40, 0.47); u = vec2(u.x + 0.35 * u.y, u.y - 0.2 * u.x) / vec2(0.13, 0.16);
          float a = smoothstep(1.0, 0.86, max(abs(u.x), abs(u.y))) * smoothstep(0.03, 0.14, min(abs(u.x), abs(u.y)));
          float b = 0.4 * smoothstep(0.045, 0.02, abs(length(N.xy) - 0.86)) * smoothstep(0.55, 0.9, dot(normalize(N.xy + 1e-4), vec2(0.72, -0.69)));
          float k = 0.045 + 0.8 * pow(f, 3.2);
          vec3 c = mix(vC, vec3(1.0), 0.35 + 0.65 * max(a, b));
          gl_FragColor = vec4(c, min(1.0, (k + 0.9 * a + b) * ero));` : /* glsl */`
          gl_FragColor = vec4(vC * 0.82, (0.05 + 0.5 * pow(f, 2.2)) * ero);`}
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = order + (kint ? 1 : 0);
    g.add(m);
  }
  return g;
}

/**
 * Folyadék egy zárt formában: ami a (lötyögő) szint fölött van, nem látszik, a túlsó fal helyén pedig a felszín.
 * Az `update`-hez a világbeli középpont és szint kell, így a tartály közben foroghat, repülhet, nőhet.
 */
export interface Folyadek { mesh: Mesh<BufferGeometry, ShaderMaterial>; szin: Color; allit(x: number, y: number, z: number, dolx: number, dolz: number, meret: number, time: number): void; set forr(v: number); set izzas(v: number) }
export function folyadek(geometry: BufferGeometry, color: string, opts: { meniszkusz?: number; hullam?: number; buborek?: number; atlatszo?: number } = {}): Folyadek {
  const kozep = { value: new Vector3() }, dol = { value: new Vector2() }, meret = { value: 1 }, ido = { value: 0 }, forr = { value: 0 }, izzas = { value: 0 }, szin = { value: new Color(color) };
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { szin, kozep, dol, meret, ido, forr, izzas, men: { value: opts.meniszkusz ?? 0.05 }, hul: { value: opts.hullam ?? 0.03 }, suru: { value: opts.buborek ?? 5 }, sur: { value: opts.atlatszo ?? 1 } },
    side: DoubleSide, transparent: opts.atlatszo !== undefined, toneMapped: false, vertexShader: CSUCS,
    fragmentShader: /* glsl */`${ELEJE}
      uniform vec3 kozep; uniform vec2 dol; uniform float meret, ido, forr, izzas, men, hul, suru, sur;
      float zaj(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float buborek(vec2 q, float t) {
        q.y -= t; vec2 c = floor(q), u = fract(q) - 0.5; float r = zaj(c);
        u -= vec2(0.5 * (zaj(c + 3.1) - 0.5) + 0.06 * sin(t * 4.0 + r * 9.0), 0.4 * (zaj(c + 7.7) - 0.5));
        float s = mix(0.09, 0.26, zaj(c + 1.7)), l = length(u);
        return step(1.0 - mix(0.35, 0.85, forr), r) * (smoothstep(s, s - 0.05, l) * 0.35 + 0.65 * smoothstep(0.05, 0.02, abs(l - s + 0.03)));
      }
      void main() {
        vec3 q = (vW - kozep) / meret;
        float h = dol.x * q.x + dol.y * q.z + hul * (1.0 + 2.5 * forr) * (sin(q.x * 7.0 + ido * (3.0 + 5.0 * forr)) + sin(q.z * 8.0 - ido * (2.6 + 6.0 * forr))) * 0.5;
        if (q.y > h) discard;
        vec3 V = normalize(-vP), c;
        if (gl_FrontFacing) {
          vec3 N = normalize(vN), L = ${LAMPA};
          float f = 1.0 - max(0.0, dot(N, V)), d = dot(N, L) * 0.5 + 0.5, mely = clamp((h - q.y) * 1.1, 0.0, 1.0);
          c = vC * mix(1.0, 0.6, mely) * mix(0.72, 1.05, d) + (vC * 0.4 + 0.04) * pow(f, 2.5);
          vec2 k = (vP.xy - (viewMatrix * vec4(kozep, 1.0)).xy) / meret * suru;
          c += (vC * 0.45 + 0.2) * buborek(k, ido * (0.7 + 3.2 * forr)) * (1.0 - f * f);
          // Alulról izzik: minél forróbb, annál feljebb ér.
          c += (vC * 0.55 + vec3(0.2, 0.15, 0.08)) * (1.3 * izzas * smoothstep(0.15, 1.0, mely * (0.6 + 0.6 * izzas)) * (1.0 - 0.5 * f));
          // Meniszkusz: a falnál felkúszó, világos perem.
          c = mix(c, vC * 0.5 + 0.5, 0.8 * smoothstep(men, men * 0.5, h - q.y));
        } else {
          c = mix(vC, vec3(1.0), 0.14 + 0.25 * izzas);
        }
        gl_FragColor = vec4(min(c, vec3(1.0)), sur);
        #include <colorspace_fragment>
      }`,
  }));
  return {
    mesh, szin: szin.value,
    allit(x, y, z, dolx, dolz, m, time) { kozep.value.set(x, y, z); dol.value.set(dolx, dolz); meret.value = m; ido.value = time; },
    set forr(v: number) { forr.value = v; }, set izzas(v: number) { izzas.value = v; },
  };
}

/** Csillapított rugó egy számra: túllendül, aztán megnyugszik. `kemeny`: hányat rezegne mp-enként, `fek`: 1-nél már nem lendül túl. */
export class Rugo {
  v = 0;
  constructor(public x = 0, private readonly kemeny = 3, private readonly fek = 0.35) {}
  ide(x: number): void { this.x = x; this.v = 0; }
  lok(v: number): void { this.v += v; }
  fele(cel: number, dt: number): number {
    const w = this.kemeny * Math.PI * 2, n = Math.max(1, Math.ceil(dt * w / 0.5)), h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) { this.v += (w * w * (cel - this.x) - 2 * this.fek * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
/** Egy vitt edényben a lé dőlése: a tartály gyorsulásával szemben kicsap, aztán visszaleng. */
export class Lotty {
  readonly x = new Rugo(0, 1.7, 0.13); readonly z = new Rugo(0, 1.9, 0.13);
  private px = 0; private pz = 0; private vx = 0; private vz = 0; private uj = true;
  reset(): void { this.uj = true; this.x.ide(0); this.z.ide(0); }
  update(px: number, pz: number, dt: number, ero = 0.03): void {
    if (dt <= 0) return;
    if (this.uj) { this.uj = false; this.px = px; this.pz = pz; this.vx = this.vz = 0; }
    const vx = (px - this.px) / dt, vz = (pz - this.pz) / dt;
    // A sebességváltozás lökése a rugónak, korlátozva: áthelyezéskor se boruljon ki.
    this.x.lok(Math.max(-3, Math.min(3, (vx - this.vx) * ero * 12))); this.z.lok(Math.max(-3, Math.min(3, (vz - this.vz) * ero * 12)));
    this.px = px; this.pz = pz; this.vx = vx; this.vz = vz;
    this.x.fele(0, dt); this.z.fele(0, dt);
    this.x.x = Math.max(-0.6, Math.min(0.6, this.x.x)); this.z.x = Math.max(-0.6, Math.min(0.6, this.z.x));
  }
}

/** Fröccsenő darabok előre lefoglalt készletből. `csepp`: röptében megnyúlik, a földön tócsává lapul és felszárad; `szilank`: pörög és pattan. */
export class Zapor {
  readonly mesh: InstancedMesh;
  private all: { p: Vector3; v: Vector3; r: number; alap: number; t: number; fold: number; spin: number }[];
  private next = 0; private m = new Matrix4(); private q = new Quaternion(); private s = new Vector3(); private e = new Vector3(); private c = new Color(); private el = false;
  constructor(private readonly n: number, private readonly fajta: 'csepp' | 'szilank' = 'csepp', private readonly marad = 1.1) {
    const g = fajta === 'csepp' ? new IcosahedronGeometry(1, 2) : new IcosahedronGeometry(1, 0).scale(1, 0.12, 0.6);
    this.mesh = new InstancedMesh(g, zsele('#ffffff', { atlatszo: fajta === 'csepp' ? 0.95 : 0.7 }), n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.all = Array.from({ length: n }, (_, i) => { this.mesh.setColorAt(i, this.c); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); return { p: new Vector3(), v: new Vector3(), r: 0, alap: 0, t: -1, fold: 0, spin: i }; });
  }
  /** `alap`: milyen magasan van a föld, `lapos`: a fölfelé induló sebesség aránya. */
  burst(x: number, y: number, z: number, count: number, color: string, power: number, r = 0.2, alap = 0, fel = 0.9): void {
    for (let i = 0; i < count; i++) {
      const o = this.all[this.next], a = Math.random() * Math.PI * 2, v = power * (0.35 + 0.65 * Math.random());
      o.p.set(x, y, z); o.v.set(Math.cos(a) * v, power * fel * (0.35 + 0.65 * Math.random()), Math.sin(a) * v);
      o.r = r * (0.55 + 0.75 * Math.random()); o.alap = alap; o.t = 0; o.fold = 0;
      this.mesh.setColorAt(this.next, this.c.set(color));
      this.next = (this.next + 1) % this.n;
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.el = true;
  }
  clear(): void { for (const o of this.all) if (o.t >= 0) o.t = 99; this.el = true; }
  update(dt: number): void {
    if (!this.el) return;
    this.el = false;
    this.all.forEach((o, i) => {
      if (o.t < 0) return;
      this.el = true;
      o.t += dt;
      const csepp = this.fajta === 'csepp';
      if (!o.fold) {
        o.v.y -= 24 * dt; o.p.addScaledVector(o.v, dt);
        if (o.p.y <= o.alap + 0.03 && o.v.y < 0) {
          if (!csepp && o.v.y < -4) { o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; o.p.y = o.alap + 0.03; }
          else { o.fold = 1e-4; o.p.y = o.alap + 0.02; }
        }
      } else o.fold += dt;
      const el = o.fold ? Math.max(0, 1 - o.fold / this.marad) : o.t > 3 ? 0 : 1;
      if (!el) { o.t = -1; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); return; }
      if (o.fold && csepp) {
        // Szétplaccsan, kicsit visszahúzódik, aztán felszárad.
        const k = 1 + 0.9 * (1 - Math.exp(-o.fold * 26)) * (1 - 0.18 * Math.min(1, o.fold * 5)), z = Math.min(1, el * 2.2);
        this.q.identity(); this.s.set(o.r * k * z, o.r * 0.28 * z, o.r * k * z);
      } else if (csepp) {
        const v = o.v.length(), k = 1 + Math.min(0.9, v * 0.05);
        this.q.setFromUnitVectors(UP, this.e.copy(o.v).divideScalar(v || 1)); this.s.set(o.r / Math.sqrt(k), o.r * k, o.r / Math.sqrt(k));
      } else { if (!o.fold) this.q.setFromAxisAngle(this.e.set(Math.sin(o.spin), 0.5, Math.cos(o.spin)).normalize(), o.spin + o.t * 13); else this.q.setFromAxisAngle(UP, o.spin); this.s.setScalar(o.r * Math.min(1, el * 2)); }
      this.mesh.setMatrixAt(i, this.m.compose(o.p, this.q, this.s));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const UP = new Vector3(0, 1, 0);

/** Puha szélű fényfolt, mindig a kamera felé fordítva kell tartani. */
export function derenges(color: string, size: number, belso = '#ffffff'): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64), k = new Color(color).getStyle().replace('rgb', 'rgba');
  c.width = c.height = 128;
  r.addColorStop(0, belso); r.addColorStop(0.22, k.replace(')', ',0.85)')); r.addColorStop(0.55, k.replace(')', ',0.28)')); r.addColorStop(1, k.replace(')', ',0)'));
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
}

/** Forgástest a (sugár, magasság) pontokból, sima normálokkal. A külseje akkor néz kifelé, ha a pontok alulról fölfelé mennek, fent befelé. Zárt, ha a két vége a tengelyen van. */
export function forgas(pontok: readonly (readonly [number, number])[], korul = 32): BufferGeometry {
  const w = korul + 1, pos = new Float32Array(pontok.length * w * 3), index: number[] = [];
  pontok.forEach(([r, y], j) => { for (let i = 0; i < w; i++) { const a = i / korul * Math.PI * 2, n = (j * w + i) * 3; pos[n] = Math.sin(a) * r; pos[n + 1] = y; pos[n + 2] = Math.cos(a) * r; } });
  for (let j = 0; j < pontok.length - 1; j++) for (let i = 0; i < korul; i++) { const a = j * w + i; index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  // A varratnál a két szélső oszlop normálja legyen közös.
  const n = g.getAttribute('normal');
  for (let j = 0; j < pontok.length; j++) { const a = j * w, b = a + korul, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

const KEDVEK: readonly Clip[] = ['Fear', 'Sad', 'Laugh', 'Wave', 'Dizzy', 'Bored'];
const HOSSZ: Partial<Record<Clip, number>> = { Wave: 1.2, Bored: 2.8, Laugh: 0.8, Fear: 0.6, Sad: 0.6, Dizzy: 0.6 };
/** Hangulatok helyenként: egy elkezdett mozdulat végigmegy, nem kapcsolgat. A játékos saját mozgása (Run, Jump, Carry, Hit...) mindig azonnal felváltja. */
export class Kedv {
  private s: { most: Clip; ota: number; all: number }[];
  constructor(n: number) { this.s = Array.from({ length: n }, (_, i) => ({ most: 'Idle' as Clip, ota: 9, all: -i * 1.7 })); }
  reset(): void { this.s.forEach((o, i) => { o.most = 'Idle'; o.ota = 9; o.all = -i * 1.7; }); }
  most(slot: number): Clip { return this.s[slot].most; }
  /** `unalom`: ennyi mp tétlenség után egyszer unatkozik, 0: soha. */
  valt(slot: number, cel: Clip, dt: number, unalom = 0): Clip {
    const o = this.s[slot], kedv = KEDVEK.includes(o.most);
    o.ota += dt;
    o.all = cel === 'Idle' ? o.all + dt : Math.min(0, -slot * 0.9);
    if (cel === 'Idle' && unalom && o.all > unalom) { cel = 'Bored'; o.all = -slot * 1.3; }
    if (cel !== o.most && !(kedv && o.ota < (HOSSZ[o.most] ?? 0.5) && (cel === 'Idle' || KEDVEK.includes(cel)))) { o.most = cel; o.ota = 0; }
    return o.most;
  }
}
