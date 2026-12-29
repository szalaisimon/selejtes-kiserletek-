import { CapsuleGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, TorusKnotGeometry, Vector3, type ShaderMaterial } from 'three';
import { uveg } from '../../minigames/formak.ts';
import { smooth } from '../../minigames/kozos.ts';
import { cso, doboz, egbolt, GOLYO, GOMB, Halom, HENGER, karika, KARIKA, KAPSZULA, kever, LEGTOBB, ruganyos, szakasz, zomanc, type Allas, type Szoba } from './kozos.ts';

/**
 * Az agy: levendulás álomvilág, felhőkkel. Balról jobbra emelkedő lépcső vezet az idegpályán a szundikáló óriásagy tetejére, ahol a nagy gomb a cél.
 * Az esemény egy gondolat: a rossz gondolat sötét gomolyag, villámmal megcserél két bábut. Ha nincs kit, egy jó ötlet előre küld, vagy a bábu elfelejti, miért jött.
 */
const AGY = '#f2b3c4', AGY2 = '#e59db3', FELHO = '#f7f3ff', TINTA = '#4c4668';
const TETO = 0.55;
const FEL = new Vector3(0, 1, 0), M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), D = new Vector3();

const felho = (h: Halom, x: number, y: number, z: number, m: number, szin = FELHO) => {
  for (const [dx, dy, r] of [[-1.35, -0.1, 0.75], [-0.5, 0.3, 1.0], [0.6, 0.22, 0.92], [1.4, -0.12, 0.66], [0, -0.25, 0.95]]) h.tesz(GOMB, szin, [x + dx * m, y + dy * m, z], [r * m, r * m * 0.82, r * m * 0.7]);
  return h;
};

export class Agy implements Szoba {
  readonly root = new Group();
  readonly shot = { x: 0, y: 2.75, z: 0, width: 24.5, height: 15.2, pitch: 11, fov: 28 };
  readonly koveto = { x: 0.12, y: 0 };
  readonly csepp = '#e4dbfa';
  private readonly ido = { value: 0 };
  private readonly agy: Group; private readonly agyanyag: ShaderMaterial; private readonly szemhej: Mesh[] = []; private readonly pupilla: Mesh[] = []; private readonly szaj: Mesh; private readonly takony: Group;
  private readonly lepcsok: Group[] = []; private readonly gomb: Group; private readonly gombfej: Mesh;
  private readonly palya: InstancedMesh; private readonly jelek: InstancedMesh; private volt = 0;
  private readonly gondolatok: { g: Group; targy: Mesh; x: number; y: number; z: number; f: number }[] = [];
  private readonly rossz: Group; private readonly gomolyag: Mesh; private readonly jo: Group; private readonly villam: InstancedMesh; private readonly villamszin = new MeshBasicMaterial({ color: '#fff3b8', toneMapped: false });
  private readonly a = new Vector3(); private readonly b = new Vector3(); private readonly c = new Vector3(); private readonly d = new Vector3(); private nyitva = 0;

  constructor() {
    const { root, ido } = this;
    egbolt(root, '#b9a9e0', '#e6defa');
    const anyag = zomanc(ido, '#ddd3f6', 36, 74), h = new Halom();
    // Távoli idegsejtek hálója és felhőtenger alul.
    for (let i = 0; i < 9; i++) {
      const x = -17 + i * 4.3, y = 7.2 + 2.6 * Math.sin(i * 2.3), z = -15 - (i % 3) * 2;
      h.tesz(GOMB, '#cdbff0', [x, y, z], 0.75 + 0.2 * (i % 3));
      if (i) h.tesz(cso([[x - 4.3, 7.2 + 2.6 * Math.sin((i - 1) * 2.3), -15 - ((i - 1) % 3) * 2], [x - 2.2, y + (i % 2 ? 1.6 : -1.4), z], [x, y, z]], 0.2, false, 16), '#cdbff0');
      for (let k = 0; k < 3; k++) h.tesz(KAPSZULA, '#cdbff0', [x + Math.cos(k * 2.1 + i) * 1.1, y + Math.sin(k * 2.1 + i) * 1.1, z], [0.12, 0.5, 0.12], [0, 0, k * 2.1 + i - Math.PI / 2]);
    }
    for (let i = 0; i < 9; i++) felho(h, -17 + i * 4.3, -3.6 + 0.5 * Math.sin(i * 1.9), -6 + 1.8 * Math.cos(i * 2.4), 2.3, i % 2 ? '#ece4fd' : FELHO);
    for (let i = 0; i < 7; i++) felho(h, -15 + i * 5, -5.0 + 0.4 * Math.sin(i * 2.7), 3.4, 1.9, i % 2 ? FELHO : '#efe8ff');
    // Balra a bejárat, a fül felől.
    h.tesz(karika(1.4, 0.5), AGY, [-11.3, 1.0, 0.2], 1, [0, 0.8, 0]).tesz(GOMB, '#6a5488', [-11.35, 1.0, 0.15], [1.25, 1.25, 0.3], [0, 0.8, 0]);
    h.kesz(root, anyag);

    // Az óriásagy: két félteke, tekervényekkel. Szundikál, és ha ér hozzá valaki, kinyitja a szemét.
    this.agy = new Group(); this.agy.position.set(6.9, 1.2, -2.6); this.agy.rotation.y = 0.3; root.add(this.agy);
    const a = new Halom();
    for (const o of [-1, 1]) {
      a.tesz(GOMB, AGY, [o * 1.75, 0, 0], [2.9, 3.0, 3.0], [0, 0, 0], 0.05);
      // Tekervények: kanyargó puha csövek a felszínen.
      for (let j = 0; j < 6; j++) {
        const p: [number, number, number][] = [];
        for (let i = 0; i <= 12; i++) {
          const u = -0.25 + 1.75 * i / 12 + 0.1 * Math.sin(i * 1.9 + j), v = -0.75 + j * 0.42 + 0.17 * Math.sin(i * 1.7 + j * 1.3);
          p.push([o * (1.75 + 2.9 * Math.sin(u) * Math.cos(v)), 3.0 * Math.sin(v), 3.0 * Math.cos(u) * Math.cos(v)]);
        }
        a.tesz(cso(p, 0.42, false, 44), j % 2 ? AGY2 : '#f7c3d0', [0, 0, 0], 1, [0, 0, 0], 0.04);
      }
    }
    a.tesz(GOMB, AGY2, [0, -2.9, -0.4], [2.6, 1.2, 2.0]).tesz(KAPSZULA, AGY2, [0, -4.2, -0.6], [0.9, 1.4, 0.9]);
    // Hálósapka helyett szemek: fehér golyó, pupilla, szemhéj.
    for (const o of [-1, 1]) a.tesz(GOMB, '#fffaf4', [o * 1.05, 0.2, 2.95], [0.86, 0.92, 0.6]);
    for (const o of [-1, 1]) a.tesz(GOMB, '#f59fb0', [o * 2.2, -0.95, 2.75], [0.55, 0.3, 0.22]);
    this.agyanyag = zomanc(ido); a.kesz(this.agy, this.agyanyag);
    for (const o of [-1, 1]) {
      this.pupilla.push(new Halom().tesz(GOLYO, TINTA, [0, 0, 0], [0.34, 0.42, 0.16]).tesz(GOLYO, '#ffffff', [-0.1, 0.15, 0.13], 0.1).kesz(this.agy, anyag, o * 1.0, 0.1, 3.5));
      this.szemhej.push(new Halom().tesz(GOMB, '#eba6ba', [0, 0, 0], [0.94, 1.0, 0.7]).tesz(cso([[-0.72, -0.28, 0.52], [0, -0.55, 0.66], [0.72, -0.28, 0.52]], 0.06, false, 10), TINTA).kesz(this.agy, anyag, o * 1.05, 0.2, 2.98));
    }
    this.szaj = new Halom().tesz(GOLYO, '#8a4a66', [0, 0, 0], [0.42, 0.34, 0.2]).tesz(GOLYO, '#f2909f', [0, -0.14, 0.1], [0.26, 0.14, 0.12]).kesz(this.agy, anyag, 0, -1.25, 3.05);
    this.takony = uveg(GOMB, 5, '#cfe9f7', 1); this.agy.add(this.takony);

    // A cél a nagy, piros gomb az agy tetején.
    this.gomb = new Group(); root.add(this.gomb);
    new Halom().tesz(HENGER, '#d5dfe8', [0, -0.05, 0], [1.75, 0.55, 1.75]).tesz(karika(1.68, 0.16), '#f6fcff', [0, 0.22, 0], 1, [Math.PI / 2, 0, 0]).tesz(HENGER, '#93a9b8', [0, -0.5, 0], [1.3, 0.6, 1.3]).kesz(this.gomb, anyag);
    this.gombfej = new Halom().tesz(HENGER, '#e8837a', [0, 0, 0], [1.38, 0.5, 1.38]).tesz(karika(1.3, 0.12), '#f0968c', [0, 0.23, 0], 1, [Math.PI / 2, 0, 0]).tesz(HENGER, '#f7b3a8', [0, 0.255, 0], [0.9, 0.03, 0.9]).kesz(this.gomb, anyag);
    // A lépcső: párnás idegvégek, lelógó gyökerekkel.
    for (let i = 0; i < LEGTOBB; i++) {
      const g = new Group(), t = new Halom(), szin = ['#b7c4ee', '#d7bdea', '#b9dbe8'][i % 3];
      t.tesz(GOMB, szin, [0, -0.35, 0], [1.38, 0.78, 1.25]).tesz(HENGER, '#fbf4ff', [0, 0.36, 0], [0.98, 0.14, 0.92]).tesz(HENGER, '#e9dcf7', [0, 0.42, 0], [0.76, 0.06, 0.72]);
      for (let k = 0; k < 3; k++) t.tesz(cso([[(k - 1) * 0.55, -0.8, 0], [(k - 1) * 0.8, -1.3, 0.1], [(k - 1) * 0.65 + 0.2 * Math.sin(i + k), -1.75 - 0.25 * ((i + k) % 2), 0]], 0.13, false, 8), szin).tesz(GOLYO, '#fbf4ff', [(k - 1) * 0.65 + 0.2 * Math.sin(i + k), -1.8 - 0.25 * ((i + k) % 2), 0], 0.2);
      t.kesz(g, anyag); root.add(g); this.lepcsok.push(g);
    }
    this.palya = new InstancedMesh(new CapsuleGeometry(1, 1, 4, 10), new MeshBasicMaterial({ color: '#efe6fb', toneMapped: false }), LEGTOBB * 6);
    this.jelek = new InstancedMesh(GOLYO, new MeshBasicMaterial({ color: '#fff6d2', toneMapped: false }), 5);
    this.palya.frustumCulled = this.jelek.frustumCulled = false; root.add(this.palya, this.jelek);

    // Lassan forgó gondolatbuborékok a háttérben: egy bárány, egy fagyi, egy szív.
    const targyak = [
      new Halom().tesz(GOMB, '#fffdf8', [0, 0, 0], [0.62, 0.46, 0.42]).tesz(GOLYO, '#fffdf8', [-0.3, 0.3, 0], 0.3).tesz(GOLYO, '#fffdf8', [0.3, 0.3, 0], 0.32).tesz(GOLYO, '#8d84a6', [-0.72, 0.18, 0], [0.26, 0.3, 0.24]).tesz(KAPSZULA, '#8d84a6', [-0.3, -0.52, 0], [0.08, 0.14, 0.08]).tesz(KAPSZULA, '#8d84a6', [0.3, -0.52, 0], [0.08, 0.14, 0.08]),
      new Halom().tesz(HENGER, '#e2b27c', [0, -0.42, 0], [0.2, 0.7, 0.2]).tesz(GOMB, '#f3bccb', [0, 0.12, 0], 0.46).tesz(GOMB, '#d5ecc4', [0, 0.6, 0], 0.36).tesz(GOLYO, '#e8837a', [0, 0.98, 0], 0.13),
      new Halom().tesz(GOMB, '#f0a0ad', [-0.26, 0.16, 0], [0.4, 0.42, 0.26], [0, 0, 0.5]).tesz(GOMB, '#f0a0ad', [0.26, 0.16, 0], [0.4, 0.42, 0.26], [0, 0, -0.5]).tesz(doboz(0.62, 0.62, 0.4, 0.16), '#f0a0ad', [0, -0.12, 0], 1, [0, 0, Math.PI / 4]),
    ];
    ([[-6.4, 7.0, -5.5], [-0.9, 8.1, -7], [-9.6, 4.2, -7]] as const).forEach(([x, y, z], i) => {
      const g = new Group(); root.add(g);
      felho(new Halom(), 0, 0, -0.5, 0.95).tesz(GOLYO, FELHO, [0.9, -1.45, -0.4], 0.3).tesz(GOLYO, FELHO, [1.35, -1.95, -0.4], 0.18).kesz(g, anyag);
      this.gondolatok.push({ g, targy: targyak[i].kesz(g, anyag, 0, 0, 0.62), x, y, z, f: i * 2.1 });
    });
    // A rossz gondolat: sötét felhő, benne összegabalyodott gomolyag. A jó ötlet: világos felhő villanykörtével.
    this.rossz = new Group(); this.jo = new Group(); root.add(this.rossz, this.jo);
    const sotet = felho(new Halom(), 0, 0, 0, 1.1, '#6a6390');
    for (const o of [-1, 1]) sotet.tesz(GOLYO, '#fffaf4', [o * 0.42, 0.2, 0.86], [0.27, 0.3, 0.14]).tesz(GOLYO, TINTA, [o * 0.36, 0.14, 0.98], 0.12).tesz(doboz(0.72, 0.18, 0.18, 0.08), TINTA, [o * 0.45, 0.56, 0.92], 1, [0, 0, o * 0.45]);
    sotet.kesz(this.rossz, anyag);
    this.gomolyag = new Halom().tesz(new TorusKnotGeometry(0.62, 0.085, 90, 6, 3, 7), TINTA).kesz(this.rossz, anyag, 0, 1.55, 0.2);
    felho(new Halom(), 0, 0, -0.5, 0.95).tesz(GOLYO, FELHO, [0.5, -1.25, -0.2], 0.3).tesz(GOMB, '#fff0a8', [0, 0.3, 0.55], [0.55, 0.6, 0.5]).tesz(HENGER, '#b9c7d2', [0, -0.42, 0.55], [0.28, 0.34, 0.28]).tesz(KARIKA, '#93a9b8', [0, -0.4, 0.55], 0.28, [Math.PI / 2, 0, 0]).kesz(this.jo, anyag);
    this.villam = new InstancedMesh(new CapsuleGeometry(1, 1, 3, 8), this.villamszin, 12); this.villam.frustumCulled = false; root.add(this.villam);
  }

  /** Emelkedő, enyhén hullámzó lépcső, a végén az agy teteje. */
  hely(k: number, n: number, out: Vector3): Vector3 {
    if (k < 0) { this.hely(0, n, out); const u = Math.min(1, -k); return out.set(kever(out.x, -11.0, u), kever(out.y, 0, u), kever(out.z, 0.6, u)); }
    const u = Math.min(1, k / Math.max(1, n - 1)), veg = smooth(szakasz(k, n - 2, n - 1));
    return out.set(-8.2 + 14.8 * u, TETO - 0.4 + 4.6 * u ** 1.25 + 0.55 * veg, 2.2 + 0.45 * Math.sin(k * 2.2) * (1 - veg) - 4.2 * veg);
  }

  update(s: Allas): void {
    const { time, n } = s, e = s.event, t = e ? s.t : -1;
    this.ido.value = time;
    if (n !== this.volt) this.huzal(n);
    for (let i = 0; i < LEGTOBB; i++) {
      const g = this.lepcsok[i];
      g.visible = i < n - 1;
      if (!g.visible) continue;
      const p = this.hely(i, n, this.a);
      g.position.set(p.x, p.y - 0.45 + 0.03 * Math.sin(time * 1.6 + i) - 0.5 * s.dips[i], p.z); g.rotation.set(0.12 * s.dips[i], 0, 0.03 * Math.sin(time * 1.3 + i * 1.7));
    }
    const cel = this.hely(n - 1, n, this.a), nyom = Math.max(0, s.dips[n - 1]);
    this.gomb.position.set(cel.x, cel.y - 0.62, cel.z); this.gombfej.position.y = 0.36 - 0.3 * Math.min(1, nyom);

    // Az agy lélegzik; ha a közelében jár valaki vagy történik valami, felnéz, különben szundikál.
    let kozel = 9, kx = 0;
    for (const v of s.seats) if (v.shown) { const d = Math.hypot(v.x - cel.x, v.y - cel.y); if (d < kozel) { kozel = d; kx = v.x; } }
    const ebren = e ? 1 : kozel < 5.2 ? 0.85 : 0, pisl = time % 4.7 < 0.16 ? 0 : 1;
    this.nyitva += (ebren - this.nyitva) * (1 - Math.exp(-7 * s.dt));
    const lel = Math.sin(time * 1.25), nyit = this.nyitva * pisl, kacag = t > 2.7 ? Math.max(0, 1 - (t - 2.7) / 1.8) : 0;
    this.agy.scale.set(1 + 0.016 * lel, 1 - 0.018 * lel + 0.05 * kacag * Math.sin(t * 26), 1); this.agy.rotation.z = 0.02 * Math.sin(time * 0.8);
    for (const m of this.szemhej) { m.position.y = 0.2 + 0.95 * nyit; m.scale.set(1, 1 - 0.55 * nyit, 1 - 0.2 * nyit); }
    const nez = Math.max(-1, Math.min(0.4, (kx - cel.x) / 9));
    this.pupilla.forEach((m, i) => { m.position.x = (i ? 1 : -1) + 0.34 * nez; m.visible = nyit > 0.3; });
    this.szaj.scale.setScalar(kacag > 0 ? 1.5 + 0.35 * Math.sin(t * 26) : 0.75 + 0.35 * Math.max(0, lel));
    const alom = (1 - Math.min(1, this.nyitva * 2)) * (0.35 + 0.65 * (0.5 + 0.5 * lel));
    this.takony.visible = alom > 0.05; this.takony.scale.setScalar(1.05 * alom); this.takony.position.set(0.95, -0.75 - 0.5 * alom, 3.3 + alom);

    for (const v of this.gondolatok) { v.g.position.set(v.x + 0.35 * Math.sin(time * 0.4 + v.f), v.y + 0.25 * Math.sin(time * 0.7 + v.f), v.z); v.targy.rotation.y = s.nyugodt ? 0 : time * 0.7 + v.f; }
    // Az idegpályán apró jelek futnak a cél felé.
    for (let i = 0; i < 5; i++) {
      const p = this.hely((time * 0.5 + i * (n - 1) / 5) % (n - 1), n, this.b);
      this.jelek.setMatrixAt(i, M.makeScale(0.17, 0.17, 0.17).setPosition(p.x, p.y - 0.62, p.z - 0.05));
    }
    this.jelek.instanceMatrix.needsUpdate = true;
    this.rossz.visible = this.jo.visible = this.villam.visible = false;
    if (e) { if (e.kind === 'csere') this.csere(s, t); else this.egyedul(s, t, e.kind === 'otlet'); }
  }
  /** Az idegpálya rövid kapszulákból, a lépcsők között. */
  private huzal(n: number): void {
    this.volt = n; this.palya.count = (n - 1) * 6;
    for (let i = 0; i < this.palya.count; i++) {
      const p = this.hely(i / 6, n, this.a), q = this.hely((i + 1) / 6, n, this.b);
      rud(this.palya, i, p, q, 0.17, -0.62);
    }
    this.palya.instanceMatrix.needsUpdate = true;
  }

  private csere(s: Allas, t: number): void {
    const e = s.event!, en = s.seats[e.slot], o = s.seats[e.other!], a = this.hely(s.from, s.n, this.a), b = this.hely(s.to, s.n, this.b), CSAP = 1.4, ERK = 2.75;
    const jon = ruganyos(szakasz(t, 0.1, 0.65)), el = 1 - smooth(szakasz(t, 2.9, 3.25)), kx = (a.x + b.x) / 2, ky = Math.max(a.y, b.y) + 5.0;
    this.rossz.visible = t < 3.25; this.rossz.position.set(kx, ky + 0.12 * Math.sin(t * 5), kever(a.z, b.z, 0.5) - 1.4);
    this.rossz.scale.setScalar(Math.max(0.01, jon * el * (1 + 0.12 * Math.sin(Math.PI * szakasz(t, 1.1, 1.5))))); this.gomolyag.rotation.set(t * 1.3, t * 2.1, 0);
    // Villám mindkettőjükre, két lüktetéssel: nem villog.
    const v = t < CSAP ? 0 : Math.max(0, 1 - (t - CSAP) / 0.55);
    this.villam.visible = v > 0;
    if (v > 0) {
      for (let k = 0; k < 2; k++) {
        const cel = k ? b : a, ox = kx + (k ? 0.8 : -0.8) * Math.sign(b.x - a.x), oy = ky - 0.7;
        for (let i = 0; i < 6; i++) {
          const f = (u: number, out: Vector3) => out.set(kever(ox, cel.x, u) + (u > 0 && u < 1 ? 0.42 * Math.sin(u * 40 + k * 2) : 0), kever(oy, cel.y + 2.2, u), kever(this.rossz.position.z + 0.4, cel.z + 0.7, u));
          rud(this.villam, k * 6 + i, f(i / 6, this.c), f((i + 1) / 6, this.d), 0.15 * v, 0);
        }
      }
      this.villam.instanceMatrix.needsUpdate = true;
    }
    const u = smooth(szakasz(t, 1.65, ERK)), iv = 4 * u * (1 - u);
    const tesz = (seat: typeof en, honnan: Vector3, hova: Vector3, mag: number, elore: number, ir: number) => {
      seat.x = kever(honnan.x, hova.x, u); seat.y = kever(honnan.y, hova.y, u) + mag * iv + (t < 1.65 ? 0.25 * szakasz(t, CSAP, 1.65) * Math.abs(Math.sin(t * 40)) : 0); seat.z = kever(honnan.z, hova.z, u) + elore * iv;
      seat.angle = s.nyugodt ? 0 : ir * u * Math.PI * 4; seat.tilt = t < 1.65 && t > CSAP ? 0.12 * Math.sin(t * 55) : 0;
      seat.clip = t < 0.35 ? 'Idle' : t < CSAP ? 'Fear' : t < 1.65 ? 'Hit' : t < ERK ? 'Fall' : 'Dizzy';
    };
    tesz(en, a, b, 2.9, 0.6, 1); tesz(o, b, a, 1.0, 1.9, -1);
    if (s.most(CSAP)) { en.bump = o.bump = -0.3; }
    if (s.most(ERK)) { en.bump = o.bump = 0.5; s.dips[s.to] = s.dips[s.from] = 0.9; s.csepp.burst(b.x, b.y + 0.3, b.z, 9, '#6a6390', 4, 0.15, b.y - 1.5); s.csepp.burst(a.x, a.y + 0.3, a.z, 9, '#6a6390', 4, 0.15, a.y - 1.5); }
  }
  private egyedul(s: Allas, t: number, jo: boolean): void {
    const e = s.event!, seat = s.seats[e.slot], a = this.hely(s.from, s.n, this.a), b = this.hely(s.to, s.n, this.b), g = jo ? this.jo : this.rossz, IND = jo ? 1.9 : 2.1, ERK = IND + 0.62;
    const u = szakasz(t, IND, ERK), n = ruganyos(szakasz(t, 0.25, 0.8)) * (1 - smooth(szakasz(t, 3.7, 4.1)));
    seat.x = kever(a.x, b.x, u); seat.z = kever(a.z, b.z, u); seat.y = kever(a.y, b.y, u) + (jo ? 2.6 : 1.3) * 4 * u * (1 - u);
    const ir = Math.sign(b.x - a.x), fordul = smooth(szakasz(t, 1.4, 1.9)) * (1 - smooth(szakasz(t, ERK, ERK + 0.4)));
    seat.angle = jo ? (s.nyugodt ? 0 : u * Math.PI * 2) : ir * 1.35 * fordul + (t < 1.4 ? 0.7 * Math.sin(t * 5) * szakasz(t, 0.4, 0.8) : 0);
    seat.clip = u > 0 && u < 1 ? 'Jump' : t < 1.4 ? 'Idle' : jo ? 'Win' : 'Sad'; seat.tilt = 0;
    if (t < 1.4 && !jo) seat.tilt = 0.14 * Math.sin(t * 4) * szakasz(t, 0.4, 0.8);
    g.visible = n > 0.02;
    // A körte (vagy a gomolyag) a feje fölött: az ötletnél felpattan, amikor megjön.
    const tin = Math.sin(Math.PI * szakasz(t, 1.4, 1.65)), y = seat.y + 4.5;
    g.position.set(seat.x + (jo ? 0 : 0.1 * Math.sin(t * 9)), kever(Math.max(a.y, b.y) + 4.7, y, 0.3), seat.z - 0.9); g.scale.setScalar(Math.max(0.01, 0.9 * n * (1 + 0.25 * tin))); g.rotation.z = 0.05 * Math.sin(t * 4);
    this.gomolyag.rotation.set(t * 1.3, t * 2.1, 0);
    if (jo && s.most(1.4)) { seat.bump = -0.3; s.csepp.burst(seat.x, seat.y + 4.6, seat.z, 12, '#fff0a8', 4, 0.13, seat.y - 2); }
    if (s.most(ERK)) { s.dips[s.to] = 0.9; seat.bump = 0.42; }
  }
}
/** Kapszula két pont között. */
function rud(m: InstancedMesh, n: number, a: Vector3, b: Vector3, r: number, y: number): void {
  D.copy(b).sub(a); const long = D.length() || 1e-3;
  Q.setFromUnitVectors(FEL, D.divideScalar(long)); S.set(r, long / 2.6, r);
  m.setMatrixAt(n, M.compose(D.copy(a).add(b).multiplyScalar(0.5).setY(D.y + y), Q, S));
}
