import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { zsele } from '../../minigames/formak.ts';
import { smooth } from '../../minigames/kozos.ts';
import { cso, doboz, egbolt, GOLYO, GOMB, Halom, HENGER, karika, kever, KAPSZULA, LAMPA, LEGTOBB, ruganyos, szakasz, zomanc, type Allas, type Szoba } from './kozos.ts';

/**
 * A száj, szemből nézve: az alsó fogsor az út, mögötte az óriási nyelv ide-oda leng, fölötte a felső fogsor, hátul a nyelvcsap.
 * Az esemény a nyelv: felemelkedik, rácsap a bábura, és vagy átviszi valaki máshoz és odaragasztja, vagy beljebb nyalja, vagy kiköpi.
 */
const INY = '#f0a3ab', INY2 = '#f6bcbd', FOG = '#fdf6e2', NYAL = '#bfe3ee', NYELV = '#ee8f9f';
const TETO = 1.0;

/** Egyetlen hajló cső, a tövétől a hegyéig. A csúcsok helyét a videokártya számolja a négy vezérlőpontból. */
function nyelvanyag(p: Vector3[]): ShaderMaterial {
  return new ShaderMaterial({
    toneMapped: false, uniforms: { p: { value: p }, szin: { value: new Color(NYELV) }, vastag: { value: 1 } },
    vertexShader: /* glsl */`uniform vec3 p[4]; uniform float vastag; varying vec3 vN, vP; varying vec2 vU;
      vec3 bez(float u) { float v = 1.0 - u; return v*v*v*p[0] + 3.0*v*v*u*p[1] + 3.0*v*u*u*p[2] + u*u*u*p[3]; }
      void main() {
        float u = 1.0 - pow(1.0 - position.x, 2.2), a = position.y, v = 1.0 - u;
        vec3 T = normalize(3.0*v*v*(p[1]-p[0]) + 6.0*v*u*(p[2]-p[1]) + 3.0*u*u*(p[3]-p[2]) + vec3(0.0, 1e-4, 1e-4));
        vec3 S = normalize(vec3(1.0, 0.0, 0.0) - T * T.x), B = cross(T, S);
        float e = sqrt(max(0.0, 1.0 - pow(u, 5.0))), w = mix(4.4, 2.3, smoothstep(0.05, 0.85, u)) * e * vastag, h = mix(1.6, 0.7, smoothstep(0.0, 0.8, u)) * e;
        // Középen hosszanti barázda.
        float fel = max(0.0, sin(a)), barazda = exp(-9.0 * cos(a) * cos(a)) * fel;
        vec3 q = bez(u) + S * cos(a) * w + B * sin(a) * h * (1.0 - 0.42 * barazda);
        vec3 n = normalize(S * cos(a) / max(w, 0.05) + B * sin(a) / max(h, 0.05) + T * 3.2 * pow(u, 9.0));
        n = normalize(n + S * 0.5 * cos(a) * 2.6 * -barazda);
        vN = normalMatrix * n; vU = vec2(u, a); vec4 mv = modelViewMatrix * vec4(q, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`varying vec3 vN, vP; varying vec2 vU; uniform vec3 szin;
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP), L = ${LAMPA}; if (dot(N, V) < 0.0) N = -N;
        vec3 H = normalize(L + V); float d = dot(N, L) * 0.5 + 0.5, f = 1.0 - max(0.0, dot(N, V)), h = max(0.0, dot(N, H)), fel = smoothstep(0.1, 0.7, sin(vU.y));
        // Ízlelőbimbók sorban, a barázdában sötétebb.
        vec2 q = vec2(vU.x * 17.0, cos(vU.y) * 6.0); q.x += 0.5 * mod(floor(q.y), 2.0); float r = length(fract(q) - 0.5);
        vec3 c = szin * (1.0 - 0.16 * fel * exp(-60.0 * cos(vU.y) * cos(vU.y))) + 0.055 * fel * smoothstep(0.26, 0.16, r);
        c *= mix(vec3(0.55, 0.45, 0.55), vec3(1.08, 1.04, 1.02), smoothstep(0.0, 0.85, d));
        c += szin * 0.25 * f * f * f + 0.6 * smoothstep(0.4, 0.75, pow(h, 60.0)) + 0.08 * pow(h, 8.0);
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export class Szaj implements Szoba {
  readonly root = new Group();
  readonly shot = { x: 0, y: 2.7, z: 0, width: 24.5, height: 15, pitch: 21, fov: 28 };
  readonly koveto = { x: 0.14, y: 0 };
  readonly csepp = NYAL;
  private readonly ido = { value: 0 };
  private readonly fogak: Group[] = []; private readonly felso: Group; private readonly csap: Group;
  private readonly p = [new Vector3(0, -1.0, -10.5), new Vector3(0, 1.4, -7), new Vector3(0, 2.8, -4), new Vector3(0, 1.6, -1.2)];
  private readonly hegy = new Vector3(0, 1.6, -1.2); private readonly cel = new Vector3();
  private readonly nyelv: ShaderMaterial; private readonly tapadas: Mesh; private readonly szalak: InstancedMesh; private readonly tocsa: Mesh;
  private readonly a = new Vector3(); private readonly b = new Vector3();

  constructor() {
    const { root, ido } = this;
    egbolt(root, '#dc8f98', '#f6c6c4');
    const anyag = zomanc(ido, '#f3b9b8', 36, 78), h = new Halom();
    // Garat: egymásba szűkülő gyűrűk, a legbelső sötét.
    for (let i = 0; i < 4; i++) h.tesz(karika(8.6 - i * 1.75, 1.45), ['#f3b1b2', '#ea9ba3', '#d98592', '#bf6b7e'][i], [0, 4.6 - i * 0.25, -8.5 - i * 1.6], [1.5, 0.86, 1], [0, 0, 0], 0.12);
    h.tesz(GOMB, '#7d3f55', [0, 3.8, -15], [5.2, 3.6, 0.6]);
    // Pofazacskók, és a szájfenék.
    for (const o of [-1, 1]) for (let i = 0; i < 4; i++) h.tesz(GOMB, i % 2 ? '#f3b1b2' : '#eda4ab', [o * (13.6 - i * 0.35), 1.2 + i * 2.6, -3.2 - i * 0.9], [2.9, 2.2, 4.6], [0, 0, o * 0.25], 0.16);
    h.tesz(GOMB, '#de8d98', [0, -3.1, -3], [14, 2.2, 9]);
    h.tesz(GOMB, '#e592a0', [0, -1.3, -5.2], [5.4, 2.9, 4.2], [0, 0, 0], 0.08);
    // Az alsó íny a fogak alatt, elöl az ajak.
    const iv = (x: number) => this.iv(x);
    h.tesz(cso(Array.from({ length: 13 }, (_, i) => { const x = -12 + i * 2; return [x, -0.75, iv(x) - 0.05]; }), 1.25), INY, [0, 0, 0], 1, [0, 0, 0], 0.05);
    h.tesz(cso(Array.from({ length: 13 }, (_, i) => { const x = -13.5 + i * 2.25; return [x, -2.0 + 0.016 * x * x, iv(x) + 2.4]; }), 1.15), '#e58793', [0, 0, 0], 1, [0, 0, 0], 0.06);
    // Be- és kijárat: a két pofában.
    for (const o of [-1, 1]) h.tesz(karika(1.45, 0.52), INY2, [o * 11.2, 2.3, -2.7], 1, [0, -o * 0.75, 0], 0.05).tesz(GOMB, '#7d3f55', [o * 11.25, 2.3, -2.75], [1.3, 1.3, 0.3], [0, -o * 0.75, 0]);
    h.kesz(root, anyag);
    // Felső fogsor az ínnyel: néha összekoccan.
    this.felso = new Group(); root.add(this.felso);
    const f = new Halom().tesz(cso(Array.from({ length: 13 }, (_, i) => { const x = -13.5 + i * 2.25; return [x, 9.3, iv(x) * 0.7 - 3.6]; }), 1.5), INY);
    for (let i = -5; i <= 5; i++) { const x = i * 2.3, hossz = Math.abs(i) === 2 ? 3.1 : 2.45; f.tesz(doboz(2.1, hossz, 1.7, 0.72), i === 3 ? '#f0d596' : FOG, [x, 8.1 - hossz / 2, iv(x) * 0.7 - 3.5], 1, [0, -x * 0.03, 0]); }
    f.kesz(this.felso, zomanc(ido, '#f3b9b8', 36, 78));
    this.csap = new Group(); this.csap.position.set(0, 8.2, -9.2); root.add(this.csap);
    new Halom().tesz(KAPSZULA, INY, [0, -1.2, 0], [0.6, 1.0, 0.6]).tesz(GOMB, '#e58793', [0, -3.0, 0], [0.95, 1.15, 0.95]).kesz(this.csap, anyag);
    // Az út fogai: mindegyik kicsit más.
    const zom = zomanc(ido);
    for (let i = 0; i < LEGTOBB; i++) {
      const g = new Group(), t = new Halom(), szin = i === 4 ? '#f3dc9e' : i % 2 ? '#fffaf0' : FOG;
      t.tesz(doboz(2.3, 2.3, 2.1, 0.7), szin, [0, -0.35, 0]);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.tesz(GOMB, szin, [x * 0.55, 0.42, z * 0.5], [0.62, 0.5, 0.56]);
      t.tesz(HENGER, i === 4 ? '#e3c272' : '#efe2c6', [0, 0.86, 0], [0.86, 0.12, 0.86]).tesz(HENGER, '#fffdf6', [0, 0.9, 0], [0.7, 0.1, 0.7]);
      if (i === 1) t.tesz(GOLYO, '#8a7a72', [0.75, -0.1, 0.98], [0.3, 0.26, 0.14]);
      if (i === 2) t.tesz(doboz(0.5, 0.5, 0.2, 0.08), '#b9cdd6', [0, -0.1, 1.02]).tesz(cso([[-1.15, -0.1, 0.95], [0, -0.1, 1.12], [1.15, -0.1, 0.95]], 0.06, false, 12), '#93a9b8');
      if (i === 5) t.tesz(doboz(0.62, 0.95, 0.14, 0.06), '#a9cf8f', [-0.4, -0.15, 1.04], 1, [0, 0, 0.3]);
      t.kesz(g, zom); root.add(g); this.fogak.push(g);
    }
    this.nyelv = nyelvanyag(this.p);
    const lap = new PlaneGeometry(1, 1, 44, 32), pos = lap.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + 0.5, (pos.getY(i) + 0.5) * Math.PI * 2, 0);
    this.nyelv.side = 2;
    const nyelv = new Mesh(lap, this.nyelv); nyelv.frustumCulled = false; root.add(nyelv);
    // Nyáltócsa a nyelv alatt, nyálszálak a fogsorok között, és a ragadós folt a két bábu lábánál.
    const nyal = zsele(NYAL, { atlatszo: 0.75 });
    this.tocsa = new Mesh(GOMB, nyal); this.tocsa.position.set(0, -1.2, -2.2); this.tocsa.scale.set(9.5, 0.55, 3.4); root.add(this.tocsa);
    this.szalak = new InstancedMesh(KAPSZULA, new MeshBasicMaterial({ color: '#dff2f6', transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false }), 5); this.szalak.frustumCulled = false; root.add(this.szalak);
    this.tapadas = new Mesh(GOMB, zsele(NYAL, { atlatszo: 0.8, buborek: 1.4 })); root.add(this.tapadas);
  }

  /** Az alsó fogsor íve: középen jön a legközelebb. */
  private iv(x: number): number { return 2.6 - 0.036 * x * x; }
  hely(k: number, n: number, out: Vector3): Vector3 {
    const koz = n > 4 ? 2.75 : 3.6;
    if (k < 0 || k > n - 1) { const kint = Math.min(1, k < 0 ? -k : k - n + 1), o = k < 0 ? -1 : 1; this.hely(k < 0 ? 0 : n - 1, n, out); return out.set(kever(out.x, o * 11.1, kint), kever(out.y, 1.2, kint), kever(out.z, -2.2, kint)); }
    const x = (k - (n - 1) / 2) * koz;
    return out.set(x, TETO, this.iv(x));
  }

  update(s: Allas): void {
    const { time, n } = s, t = s.event ? s.t : -1;
    this.ido.value = time;
    // Hat másodpercenként kétszer összekoccan.
    const u = time % 6.4, kocc = (v: number) => (v < 0 || v > 0.34 ? 0 : v < 0.12 ? smooth(v / 0.12) : 1 - smooth((v - 0.12) / 0.22)), harap = s.event ? 0 : Math.max(kocc(u), kocc(u - 0.42));
    this.felso.position.y = 0.16 * Math.sin(time * 1.1) - 0.95 * harap + (s.event ? 1.5 * smooth(szakasz(t, 0.1, 0.6)) * (1 - smooth(szakasz(t, 3.4, 4.3))) : 0);
    this.csap.rotation.set(0.12 * Math.sin(time * 1.9), 0, 0.3 * Math.sin(time * 1.6) + (t > 0 ? 0.25 * Math.sin(t * 15) * Math.exp(-1.4 * Math.max(0, t - 1.3)) : 0));
    for (let i = 0; i < LEGTOBB; i++) {
      const g = this.fogak[i];
      g.visible = i < n;
      if (!g.visible) continue;
      const p = this.hely(i, n, this.a), remeg = s.event && i === s.from && t < 1.1 ? 0.05 * Math.sin(t * 38) * szakasz(t, 0.2, 0.6) : 0;
      g.position.set(p.x + remeg, TETO - 0.96 - 0.5 * s.dips[i] - 0.12 * harap, p.z); g.rotation.set(0.05 * s.dips[i], -p.x * 0.03, remeg);
      g.scale.setScalar(n > 4 ? 1 : 1.12);
    }
    // A nyelv nyugalomban lassan ide-oda leng a fogak mögött.
    const { cel, hegy, p } = this;
    cel.set(4.2 * Math.sin(time * 0.62), 1.55 + 0.5 * Math.sin(time * 1.24), -0.7 - 0.8 * Math.abs(Math.sin(time * 0.62)));
    let iv = 0.15, merev = 5;
    this.tapadas.visible = false;
    if (s.event) { const m = this.nyal(s, t); iv = m; merev = 60; }
    hegy.lerp(cel, 1 - Math.exp(-merev * s.dt));
    p[3].copy(hegy);
    p[2].set(hegy.x * 0.8, hegy.y + iv, hegy.z - 2.6); p[1].set(hegy.x * 0.2, 1.2 + 0.5 * iv, -6.8);
    this.tocsa.scale.y = 0.55 + 0.05 * Math.sin(time * 1.7);
    for (let i = 0; i < 5; i++) {
      // Nyálszál: lassan megnyúlik, elszakad, és újrakezdi.
      const q = (time * 0.16 + i * 0.37) % 1, hossz = 0.4 + 2.6 * smooth(q) * (q < 0.9 ? 1 : 1 - (q - 0.9) * 10), x = [-9.2, -4.6, 2.3, 6.9, 10.6][i], v = 0.075 * (1 - 0.5 * q);
      this.szalak.setMatrixAt(i, M.makeScale(v, hossz / 3, v).setPosition(x, 5.55 + this.felso.position.y - hossz / 2, this.iv(x) * 0.7 - 3.3));
    }
    this.szalak.instanceMatrix.needsUpdate = true;
  }

  /** A nyelv útja és a bábué. Visszaadja, mennyire domborodik a nyelv háta. */
  private nyal(s: Allas, t: number): number {
    const e = s.event!, seat = s.seats[e.slot], { cel } = this, honnan = this.hely(s.from, s.n, this.a), hova = this.hely(s.to, s.n, this.b), CSAP = 1.4, ERK = 2.5;
    const fel = smooth(szakasz(t, 0.15, 0.75)), le = szakasz(t, 1.12, CSAP) ** 2, viz = smooth(szakasz(t, 1.62, ERK));
    if (t < CSAP) {
      // Felemelkedik a bábu fölé, mint egy kobra, megáll, és rácsap.
      cel.set(kever(cel.x, honnan.x, fel), kever(cel.y, kever(5.3 + 0.15 * Math.sin(t * 20), 3.0, le), fel), kever(cel.z, kever(honnan.z - 2.4, honnan.z + 0.1, le), fel));
      seat.x = honnan.x; seat.z = honnan.z; seat.y = honnan.y - 0.5 * s.dips[s.from];
      seat.clip = 'Fear'; seat.angle = Math.PI * 0.9 * fel;
      return kever(0.15, 1.2, fel) - 0.4 * le;
    }
    if (s.most(CSAP)) { s.dips[s.from] = 0.9; seat.bump = 0.75; s.csepp.burst(honnan.x, honnan.y + 1, honnan.z, 18, NYAL, 6, 0.2, honnan.y - 0.9); }
    const kopes = e.kind === 'kopi', ive = (kopes ? 4.2 : 2.6) * 4 * viz * (1 - viz), el = smooth(szakasz(t, ERK + (e.kind === 'ragaszt' ? 0.35 : 0.1), ERK + 1));
    if (t < ERK) {
      // A hegyére tapadva viszi. Kiköpéskor elengedi, és a bábu egyedül repül.
      seat.x = kever(honnan.x, hova.x, viz); seat.z = kever(honnan.z, hova.z, viz) + 0.25 * Math.sin(Math.PI * viz); seat.y = honnan.y + ive;
      seat.clip = viz > 0 ? (kopes ? 'Fall' : 'Fear') : 'Hit'; seat.angle = kever(Math.PI * 0.9, 0, viz); seat.tilt = s.nyugodt ? 0 : kopes ? viz * Math.PI * 2 : 0.35 * Math.sin(viz * Math.PI * 3) * (1 - viz);
      const tapad = kopes ? 1 - smooth(szakasz(viz, 0.12, 0.5)) : 1;
      cel.set(kever(honnan.x, seat.x, tapad), kever(3.4, seat.y + 0.9, tapad), kever(honnan.z - 2.2, seat.z - 0.55, tapad));
      return 0.8;
    }
    if (s.most(ERK)) {
      s.dips[s.to] = 1.1; seat.bump = 0.55; s.csepp.burst(hova.x, hova.y + 0.6, hova.z, 14, NYAL, 5, 0.18, hova.y - 0.9);
      if (e.other !== null) s.seats[e.other].bump = 0.45;
    }
    seat.clip = e.kind === 'izlik' ? 'Laugh' : 'Dizzy';
    cel.set(kever(hova.x, cel.x, el), kever(hova.y + (kopes ? 2.4 : 1.1), cel.y, el), kever(hova.z - (kopes ? 2.4 : 0.6), cel.z, el));
    if (e.other !== null) {
      // Összeragadtak: a lábuk közös nyálcsomóban, egymásnak dőlve.
      const o = s.seats[e.other], ragad = ruganyos(szakasz(t, ERK, ERK + 0.4)) * (1 - 0.35 * szakasz(t, 3.9, 4.6)), ing = 0.1 * Math.sin(t * 7) * Math.exp(-(t - ERK));
      o.clip = 'Dizzy'; o.tilt = ing + 0.12 * Math.sign(o.x - seat.x) * ragad; seat.tilt = ing - 0.1 * Math.sign(o.x - seat.x) * ragad;
      this.tapadas.visible = true; this.tapadas.position.set((seat.x + o.x) / 2, hova.y + 0.12, hova.z + 0.15); this.tapadas.scale.set(1.35 * ragad + 0.01, (0.42 + 0.05 * Math.sin(t * 9)) * ragad + 0.01, 0.95 * ragad + 0.01);
    }
    return kever(0.8, 0.15, el);
  }
}
const M = new Matrix4();
