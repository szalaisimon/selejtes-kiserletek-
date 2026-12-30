import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RingGeometry, Vector3, type Object3D,
} from 'three';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, lettering, parts, shadowCatcher } from '../diszlet.ts';
import { Kedv, Rugo, zsele } from '../formak.ts';
import { lcd } from '../premium.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { legkozelebb, pont } from './ritmus.ts';
import { AGY, IRANY, MONITOR, RITMUSOK, UTEM, type DefibState } from './state.ts';

/** A szív gépének peremén a nyolc lámpahely és a rekesz: art/labor/defib.py, `gep`. */
const LAMPA = { r: 2.13, y: 1.6 }, REKESZ = { r: 1.95, y: 2.35, lap: 12 };
/** Ennyi pontból áll egy görbe, és ennyi mp alatt ér körbe a képernyőn. */
const PONT = 110, SOR = 1.9;

const sik = (color: string, opacity = 1) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
const fekvo = <T extends Mesh>(m: T, x: number, y: number, z: number): T => { m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return m; };
/** Egy szívütés rajza az EKG-n: kis hullám, nagy tüske, visszarúgás. A `d` mp a nyomáshoz képest. */
function tuske(d: number): number {
  if (d < -0.12 || d > 0.34) return 0;
  const g = (c: number, w: number) => Math.exp(-(((d - c) / w) ** 2));
  return 1.05 * g(0, 0.022) - 0.28 * g(0.05, 0.022) + 0.16 * g(0.2, 0.05) + 0.07 * g(-0.08, 0.025);
}
/** Ugyanez a kész rajzon, ahol nyolc ütem fér el: két pontnál sosem keskenyebb, így a magassága mindig igaz. */
const csucs = (n: number) => Math.exp(-((n / 1.15) ** 2)) - 0.3 * Math.exp(-(((n - 2.6) / 1.1) ** 2));

/** Egy monitor görbéje: szalag, amelynek csak a pontjai mozognak. */
class Gorbe {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** Magasság 0-1 között pontonként; a `NaN` megszakítja. */
  readonly v = new Float32Array(PONT);
  constructor(color: string, x: number, z: number, private readonly w: number, private readonly h: number) {
    const g = new BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new BufferAttribute(new Float32Array(PONT * 6), 3));
    for (let i = 0; i < PONT - 1; i++) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    g.setIndex(index);
    this.mesh = new Mesh(g, sik(color));
    this.mesh.material.side = 2;
    this.mesh.frustumCulled = false;
    fekvo(this.mesh, x, MONITOR.y + 0.03, z);
  }
  /** `n` pontig rajzol, a többi rejtve marad. */
  draw(n = PONT): void {
    const p = this.mesh.geometry.getAttribute('position') as BufferAttribute, { v, w, h } = this, X = (i: number) => (i / (PONT - 1) - 0.5) * w, Y = (i: number) => -0.24 * h + v[i] * 0.62 * h;
    for (let i = 0; i < PONT; i++) {
      const on = i < n && v[i] === v[i], a = Math.max(0, i - 1), b = Math.min(PONT - 1, i + 1), ya = v[a] === v[a] ? Y(a) : Y(i), yb = v[b] === v[b] ? Y(b) : Y(i);
      let dx = X(b) - X(a), dy = yb - ya;
      const l = Math.hypot(dx, dy) || 1;
      dx *= 0.036 / l; dy *= 0.036 / l;
      // Rejtett pont: a szalag szélessége nulla.
      const x = X(i), y = on ? Y(i) : -0.24 * h, k = on ? 1 : 0;
      p.setXYZ(i * 2, x - dy * k, y + dx * k, 0); p.setXYZ(i * 2 + 1, x + dy * k, y - dx * k, 0);
    }
    p.needsUpdate = true;
  }
}

/** A szív fölé csukódó rekesz, mint egy fényképezőgépé. `r` a lyuk sugara. */
class Rekesz {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  constructor() {
    const n = REKESZ.lap, g = new BufferGeometry(), color = new Float32Array(n * 18), a = new Color('#21434f'), b = new Color('#17323d');
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 18), 3));
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) (i % 2 ? a : b).toArray(color, i * 18 + k * 3);
    const up = new Float32Array(n * 18);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    g.setAttribute('color', new BufferAttribute(color, 3)); g.setAttribute('normal', new BufferAttribute(up, 3));
    this.mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: 2 }));
    this.mesh.position.y = REKESZ.y;
    this.mesh.frustumCulled = false;
  }
  set(r: number): void {
    const p = this.mesh.geometry.getAttribute('position') as BufferAttribute, n = REKESZ.lap, R = REKESZ.r, tw = 1.5 * (1 - r / R);
    this.mesh.visible = r < R * 0.985;
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, P = (q: number, t: number, k: number) => p.setXYZ(i * 6 + k, Math.cos(t) * q, 0, Math.sin(t) * q);
      P(R, a, 0); P(R, b, 1); P(r, b + tw, 2); P(R, a, 3); P(r, b + tw, 4); P(r, a + tw, 5);
    }
    p.needsUpdate = true;
  }
}

/** Villám a megrázott körül: két cikcakk, képkockánként más irányban. */
function villam(): Mesh<BufferGeometry, MeshBasicMaterial> {
  const at: number[] = [];
  for (const s of [-1, 1]) {
    const p = [[0, 1.35], [0.42, 0.8], [0.12, 0.74], [0.55, 0.05], [0.2, 0], [0.5, -0.95], [-0.12, 0.14], [0.2, 0.2], [-0.2, 0.92], [0.06, 0.96]].map(([x, y]) => [s * (0.75 + x), y * s]);
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[i + 1], c = p[9 - i], d = p[8 - i]; at.push(a[0], 0, a[1], b[0], 0, b[1], c[0], 0, c[1], b[0], 0, b[1], d[0], 0, d[1], c[0], 0, c[1]); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  const m = new Mesh(g, sik('#f2fdff'));
  m.material.side = 2;
  m.visible = false;
  return m;
}

export async function loadDefib(load: Load): Promise<View<DefibState>> {
  const shot: Shot = { x: 0, y: 1, z: -0.25, width: 21.6, height: 12.15, pitch: 90, fov: 20, tavol: 1.1 };
  const root = new Group(), [back, model, felirat] = await Promise.all([backdrop('defib', shot), load('labor/defib'), lettering('CSEND!', 0.92, '#e9fbff')]);
  const { sziv, keret, monkeret, lapat, csont } = parts(model, 'sziv', 'keret', 'monkeret', 'lapat', 'csont');

  // A sötétség csak a háttérképet festi, így a figurák és ami az övék, világos marad.
  const hatter = back.material as MeshBasicMaterial, SOTET = new Color('#4a6675'), FEHER = new Color('#ffffff');

  // A szív húsa nedves zselé: a csillanás és a peremfény a dobbanással együtt mozdul rajta.
  sziv.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    const m = c.material as MeshStandardMaterial;
    if (m.name === 'szivhus' || m.name === 'szivpitvar') c.material = zsele(m.color, { atlatszo: 1 });
  });
  const dobbanas = new Rugo(0, 2.6, 0.2), kedv = new Kedv(COLORS.length), razott = COLORS.map(() => 9);
  const LAMPA_BE = new Color('#ffffff'), LAMPA_KI = new Color('#5c97b5'), LAMPA_SOTET = new Color('#17323d');
  const rekesz = new Rekesz(), kor = fekvo(new Mesh(new RingGeometry(1.0, 1.08, 64), sik('#bfeaff', 0.99)), 0, REKESZ.y + 0.02, 0);
  fekvo(felirat, 0, REKESZ.y + 0.03, 0);
  const lampak = Array.from({ length: UTEM }, (_, k) => { const t = (90 - k * 45) * Math.PI / 180; return fekvo(new Mesh(new CircleGeometry(0.105, 24), sik('#ffffff')), Math.cos(t) * LAMPA.r, LAMPA.y, -Math.sin(t) * LAMPA.r); });

  const festett = (from: Object3D, color: string): Object3D => {
    const o = from.clone(), m = new Map<string, MeshStandardMaterial>();
    o.traverse((c) => {
      if (!(c instanceof Mesh) || (c.material as MeshStandardMaterial).name !== 'szin') return;
      const old = c.material as MeshStandardMaterial, uj = m.get(old.uuid) ?? old.clone();
      uj.color.set(color); m.set(old.uuid, uj); c.material = uj;
    });
    o.position.set(0, 0, 0);
    return o;
  };
  const jel = new CircleGeometry(1, 20), hely = new Matrix4(), q = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)), v3 = new Vector3(), s3 = new Vector3();
  const seats = COLORS.map((color, i) => {
    const node = new Group(), agy = new Group(), [mx, mz] = MONITOR.at[i], a = IRANY[i] * Math.PI / 180;
    agy.rotation.y = a;
    const k = festett(keret, color), mk = festett(monkeret, color), jobb = festett(lapat, color), bal = festett(lapat, color), cs = csont.clone(), v = villam();
    mk.position.set(mx, MONITOR.y, mz);
    // Az ágy +x felé fekszik: a két lapát a mellkas két oldalán vár.
    jobb.rotation.y = -Math.PI / 2; bal.rotation.y = Math.PI / 2;
    cs.visible = false;
    agy.add(k, jobb, bal, v);
    v.position.set(4.25, 3.1, 0); v.rotation.y = Math.PI / 2;
    const g = new Gorbe(color, mx, mz, MONITOR.w - 0.5, MONITOR.h - 0.5);
    // Az ütemek helye a kész EKG-n: pötty, akkora, amennyit ért, a hibásnál kis sötét lyuk.
    const utem = new InstancedMesh(jel, sik('#ffffff'), UTEM), vonal = new InstancedMesh(new PlaneGeometry(1, 1), sik('#2f6475'), UTEM);
    utem.frustumCulled = vonal.frustumCulled = false;
    for (let u = 0; u < UTEM; u++) utem.setColorAt(u, new Color(color));
    const villan = fekvo(new Mesh(new PlaneGeometry(MONITOR.w - 0.36, MONITOR.h - 0.36), new MeshBasicMaterial({ color, transparent: true, opacity: 0, toneMapped: false, depthWrite: false })), mx, MONITOR.y + 0.02, mz);
    node.add(agy, mk, cs, villan, g.mesh, vonal, utem);
    root.add(node);
    return { node, jobb, bal, cs, v, g, utem, vonal, villan, mx, mz, nyom: 9, aram: 9, uto: 9, kesz: false, el: 0 };
  });
  const tint = new Color();
  kor.userData.nyers = true;
  for (const p of [keret, monkeret, lapat, csont]) p.visible = false;
  root.add(back, model, shadowCatcher(26, 16), shadowCatcher(26, 16, 0, AGY.y, 0, 0.12), rekesz.mesh, kor, felirat, ...lampak);

  // A szív alján a ritmus neve, alatta a mintája: hosszú köz, nagy lyuk a két pötty között.
  const tabla = lcd(root, 3.7, 1.06, 0, REKESZ.y + 0.05, 1.86, 90);
  let dobb = 9, csukva = 0, elo = 0;
  const dir = new Quaternion(), le = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)), fel = new Vector3(0, 1, 0);

  return {
    root, shot, background: '#e2def5', shadows: true,
    reset() { dobbanas.ide(0); kedv.reset(); razott.fill(9); dobb = 9; csukva = elo = 0; hatter.color.set('#ffffff'); for (const s of seats) { s.nyom = s.aram = s.uto = 9; s.g.v.fill(0); s.kesz = false; s.el = 0; } },
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      if (e.type === 'cue' && e.cue === 'dobb') { dobb = 0; dobbanas.lok(1.5); return; }
      const s = seats[e.slot];
      if (!s) return;
      if (e.type === 'cue') { s.nyom = 0; s.uto = 0; }
      else if (e.type === 'hit') { s.aram = 0; razott[e.slot] = 0; const p = poses[e.slot]; particles.burst(p.x, 2, p.z, 5, '#dff8ff', 6); }
    },
    update(s: DefibState, { poses, dt, time }: ViewContext) {
      dobb += dt;
      tabla.mesh.visible = s.phase === 'be' || s.phase === 'hall';
      const hol = s.phase === 'hall' ? s.db : 0;
      if (tabla.mesh.visible) tabla.draw(s.ritmus + '/' + hol, (c, w, h) => {
        const { nev, koz } = RITMUSOK[s.ritmus];
        c.fillStyle = '#10201f'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 34); c.fill();
        c.fillStyle = '#f2fdff'; c.font = `900 ${h * 0.5}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(nev, w / 2, h * 0.36, w * 0.9);
        let x = 0; const at = Array.from({ length: UTEM }, (_, i) => { const e = x; x += koz[i % koz.length][0]; return e; }), k = w * 0.8 / at[UTEM - 1];
        at.forEach((e, i) => { c.fillStyle = i < hol ? '#ff8f9c' : '#4c7787'; c.beginPath(); c.arc(w * 0.1 + e * k, h * 0.78, i === hol - 1 ? 11 : 8, 0, 7); c.fill(); });
      });
      const csend = s.phase === 'csend', ertek = s.phase === 'ertek' || s.phase === 'vege', rajz = s.phase === 'vege' ? 9 : s.t;
      csukva += ((csend ? 1 : 0) - csukva) * (1 - Math.exp(-(csend ? 18 : 7.5) * dt));
      if (!csend && csukva < 0.004) csukva = 0;

      // Szív: dupla dobbanás. A rekesz alatt is ver, de azt nem látni.
      const ver = Math.exp(-dobb * 9) * Math.min(1, dobb * 40), masod = dobb > 0.16 ? Math.exp(-(dobb - 0.16) * 11) * Math.min(1, (dobb - 0.16) * 40) * 0.5 : 0, k = ver + masod;
      // Keresztben összehúzódik, hosszában kinyúlik, aztán remegve visszaáll.
      const reng = dobbanas.fele(0, dt);
      sziv.scale.set(1 + 0.2 * k - 0.35 * reng, 1 + 0.2 * k, 1 + 0.2 * k + 0.35 * reng);
      sziv.rotation.y = 0.05 * Math.sin(time * 0.9);
      sziv.visible = csukva < 0.99;
      rekesz.set(REKESZ.r * Math.max(0.0001, 1 - smooth(csukva)));
      // A csend közepén a zárt rekesz alól dobban egyet: kidudorodik, és fénygyűrű fut ki belőle.
      const lok = csend ? k : 0;
      rekesz.mesh.scale.set(1 + 0.05 * lok, 1, 1 + 0.05 * lok);
      felirat.visible = csukva > 0.8;
      felirat.scale.setScalar((0.85 + 0.15 * clamp01((csukva - 0.8) * 5)) * (1 + 0.22 * lok));
      kor.visible = csend && dobb < 0.45;
      if (kor.visible) { kor.scale.setScalar(1 + dobb * 9); kor.material.opacity = 0.99 * (1 - smooth(dobb / 0.45)); }
      hatter.color.copy(FEHER).lerp(SOTET, csukva * (1 - 0.35 * lok));
      lampak.forEach((l, i) => {
        const on = s.phase === 'hall' && i < s.db, uj = on && i === s.db - 1 ? Math.exp(-dobb * 5) : 0;
        if (on) l.material.color.copy(LAMPA_BE); else l.material.color.lerp(csend ? LAMPA_SOTET : LAMPA_KI, 1 - Math.exp(-12 * dt)); // Felgyulladni az ütemre gyullad, kialudni elhalkul.
        l.scale.setScalar(1 + 0.7 * uj);
      });

      const fej = (time / SOR % 1) * (PONT - 1), volt = elo;
      elo = Math.floor(fej);
      seats.forEach((o, i) => {
        const p = poses[i];
        o.node.visible = p.shown;
        if (!p.shown) return;
        razott[i] += dt; o.nyom += dt; o.aram += dt; o.uto += dt;
        const { mx, mz } = o;

        // Lapátok: nyomásra a mellkasra csapnak, aztán lassan visszahúzódnak.
        const be = o.nyom < 0.05 ? o.nyom / 0.05 : 1 - smooth((o.nyom - 0.09) / 0.2), all = 1.42 - 0.6 * be, ugrik = Math.sin(Math.PI * clamp01(o.nyom / 0.22));
        o.jobb.position.set(4.2, 1.95, all); o.jobb.rotation.y = Math.PI / 2;
        o.bal.position.set(4.2, 1.95, -all); o.bal.rotation.y = -Math.PI / 2;
        o.villan.material.opacity = 0.5 * Math.exp(-o.nyom * 9);

        // A figura hanyatt fekszik, lábbal a szív felé.
        const razas = o.aram < 0.55, t = o.aram, rang = razas ? Math.sin(t * 95) * 0.09 * (1 - t / 0.55) : 0;
        dir.setFromAxisAngle(fel, IRANY[i] * Math.PI / 180 - Math.PI / 2 + rang);
        p.node.quaternion.copy(dir).multiply(le);
        p.node.position.x -= Math.cos(IRANY[i] * Math.PI / 180) * AGY.talp; p.node.position.z += Math.sin(IRANY[i] * Math.PI / 180) * AGY.talp;
        p.node.position.y = AGY.y + AGY.hat + 0.32 * ugrik + (razas ? 0.5 * Math.sin(Math.PI * t / 0.55) : 0);
        p.floor = null;
        // Rázás után szédül, a többiek közben nevetnek rajta; a csend végéhez közeledve egyre feszültebb, akit már megráztak.
        const jegy = s.phase === 'ertek' && rajz > 1.8 ? (s.ekg?.p[i] ?? []).reduce((a, b) => a + b, 0) : -1;
        const cel: Clip = razas ? 'Hit' : razott[i] < 1.8 ? 'Dizzy' : razott.some((r, j) => j !== i && r > 0.25 && r < 1.4) && s.phase !== 'csend' ? 'Laugh' : jegy >= 16 ? 'Win' : jegy >= 0 && jegy < 8 ? 'Sad' : s.phase === 'be' && s.t < 1.4 ? 'Wave' : 'Idle';
        p.clip = kedv.valt(i, cel, dt);
        if (ugrik > 0.01) p.node.scale.set(p.node.scale.x * (1 + 0.1 * ugrik), p.node.scale.y * (1 - 0.06 * ugrik), p.node.scale.z);
        // Röntgen: a rázás alatt felvillan a csontváza.
        const rontgen = razas && (t > 0.05 && t < 0.2 || t > 0.3 && t < 0.42); // Kétszer látszik, nem villog.
        o.cs.visible = rontgen;
        if (rontgen) { p.node.visible = false; o.cs.position.copy(p.node.position); o.cs.quaternion.copy(p.node.quaternion); o.cs.scale.setScalar(1.04); }
        o.v.visible = razas && t < 0.5 && t > 0.02;
        if (o.v.visible) { const n = Math.floor(t * 9), fogy = 1.15 - 0.5 * t; o.v.rotation.y = Math.PI / 2 + (n % 2 ? Math.PI : 0) + 0.12 * Math.sin(n * 5); o.v.scale.set((n % 4 < 2 ? 1 : -1) * fogy, 1, fogy); }

        // Monitor.
        if (ertek && s.ekg?.p[i]?.length) {
          const { u, ny, p: pontok } = s.ekg, veg = u[UTEM - 1], bal = -0.32, hossz = veg + 0.75, szel = MONITOR.w - 0.5, H = MONITOR.h - 0.5, meddig = clamp01(rajz / 1.7), lepes = hossz / (PONT - 1);
          const veg2 = meddig * PONT;
          // A rajzoló fej előtt még a régi jel látszik, egy kis réssel.
          for (let j = 0; j < PONT; j++) { if (j > veg2 + 6) break; if (j > veg2) { o.g.v[j] = NaN; continue; } const at = bal + j / (PONT - 1) * hossz; let y = 0; for (const n of ny[i]) y += (0.28 + 0.24 * pont(n - u[legkozelebb(u, n)])) * csucs((at - n) / lepes); o.g.v[j] = Math.max(-0.35, Math.min(1.1, y)); }
          o.g.draw();
          for (let j = 0; j < UTEM; j++) {
            const x = mx + ((u[j] - bal) / hossz - 0.5) * szel, on = smooth((meddig * 1.05 - (u[j] - bal) / hossz) / 0.05), n = pontok[i][j];
            o.vonal.setMatrixAt(j, hely.compose(v3.set(x, MONITOR.y + 0.022, mz - 0.08 * H), q, s3.set(0.05 * on, H * 0.72 * on, 1)));
            const r = on * (n ? 0.045 + 0.035 * n : 0.05);
            o.utem.setMatrixAt(j, hely.compose(v3.set(x, MONITOR.y + 0.04, mz + 0.41 * H), q, s3.set(r, r, r)));
            o.utem.setColorAt(j, tint.set(n ? COLORS[i] : '#4c7787'));
          }
          o.utem.visible = o.vonal.visible = true;
          o.utem.instanceMatrix.needsUpdate = o.vonal.instanceMatrix.needsUpdate = o.utem.instanceColor!.needsUpdate = true;
          o.kesz = true; o.el = 1;
        } else {
          // A kész rajz kisimul, a jelölések összehúzódnak.
          if (o.kesz) {
            const uj = Math.max(0, o.el - dt / 0.24), k = uj / o.el;
            o.el = uj;
            for (let j = 0; j < PONT; j++) o.g.v[j] *= k;
            for (let j = 0; j < UTEM; j++) for (const m of [o.utem, o.vonal]) { m.getMatrixAt(j, hely); m.setMatrixAt(j, hely.scale(s3.set(k, m === o.utem ? k : 1, 1))); }
            o.utem.instanceMatrix.needsUpdate = o.vonal.instanceMatrix.needsUpdate = true;
            if (!uj) o.kesz = false;
          }
          o.utem.visible = o.vonal.visible = o.kesz;
          // Élőben: a fej körbejár, maga mögött hagyja a jelet, előtte egy kis rés törli a régit.
          for (let j = volt; j !== elo; j = (j + 1) % PONT) o.g.v[j] = tuske(o.uto - 0.05 - (elo - j + PONT) % PONT * SOR / PONT);
          for (let j = 1; j < 9; j++) o.g.v[(elo + j) % PONT] = NaN;
          o.g.draw();
        }
      });
    },
  };
}
