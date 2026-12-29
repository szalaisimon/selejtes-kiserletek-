import {Rng} from '../../game/rng.ts';
import { kez } from './kez/view.ts';
import { fagyaszto } from './fagyaszto/view.ts';
import { torony } from './torony/view.ts';
import { mosas } from './mosas/view.ts';
import {talca} from './talca/view.ts';
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry, SRGBColorSpace,
} from 'three';
import { shield } from '../../display/effects.ts';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, disc, flatten, INK, parts, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import { Kedv, Rugo, Zapor, zsele } from '../formak.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { okol } from './okol.ts';
import { alatta, CSAP, DARAB_Y, ERKELY, GEPEK, HALF_X, HALF_Z, KAR_ALL, MAXELET, MEZO, mezoX, melyikDonto, mezoZ, OSZLOP, RES, SOR, type Csik, type DontoState } from './state.ts';

const TRUTYI = '#8fdc2a', FENY = '#1f8fe0';
/** A présfejek innen, a kép fölül jönnek. */
const FENT = 13;
/** Az elülső pult lapja és a három kép helye rajta: art/labor/donto.py, `PULT`, `IKON_X`. */
const PULT = { y: -0.42, z: 6.05, tilt: 16 * Math.PI / 180, x: [-3.1, 0, 3.1] };
const DARABOK = ['d_lab', 'd_kar', 'd_ful', 'd_szem', 'd_sziv', 'd_agy'] as const;
const NX = 12, NZ = 22;

const clear = (color: string, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
/** Fekvő, lekerekített négyzet, `hole`: ekkora lyukkal (keret). */
function lapka(w: number, d: number, r: number, hole = 0): ShapeGeometry {
  const kor = (s: Shape, a: number, b: number, q: number) => {
    s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.absarc(a - q, -b + q, q, -Math.PI / 2, 0, false); s.lineTo(a, b - q); s.absarc(a - q, b - q, q, 0, Math.PI / 2, false);
    s.lineTo(-a + q, b); s.absarc(-a + q, b - q, q, Math.PI / 2, Math.PI, false); s.lineTo(-a, -b + q); s.absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const s = kor(new Shape(), w / 2, d / 2, r);
  if (hole) s.holes.push(kor(new Shape(), w / 2 - hole, d / 2 - hole, Math.max(0.05, r - hole)));
  return new ShapeGeometry(s, 6);
}
const fekvo = (g: BufferGeometry, m: MeshBasicMaterial, y: number): Mesh<BufferGeometry, MeshBasicMaterial> => { const o = new Mesh(g, m); o.rotation.x = -Math.PI / 2; o.position.y = y; o.renderOrder = 1; return o; };

/** A szalag mozgó mintája: halvány varratok és nyilak a daráló felé. Ebből látszik, merre és milyen gyorsan visz. */
function minta(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 256; c.height = 512;
  g.strokeStyle = '#a9d2ea'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(4, 0); g.lineTo(4, 512); g.stroke();
  g.strokeStyle = '#c5e2f2'; g.lineWidth = 13; g.lineCap = g.lineJoin = 'round';
  for (const y of [128, 384]) { g.beginPath(); g.moveTo(152, y - 34); g.lineTo(116, y); g.lineTo(152, y + 34); g.stroke(); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.wrapS = RepeatWrapping; t.anisotropy = 4;
  t.repeat.set((2 * HALF_X + 1) / MEZO, 1);
  return t;
}

/** Az életek száma egyetlen képen, számjegyenként egy lap: a kijelző túloldaláról is leolvasható, akkor is, ha kilenc. */
async function szamok(): Promise<{ map: CanvasTexture; geo: PlaneGeometry[] }> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '900 120px Tabla';
  await document.fonts.load(font, '0123456789');
  c.width = 128 * (MAXELET + 1); c.height = 128;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
  const geo = Array.from({ length: MAXELET + 1 }, (_, n) => {
    g.fillText(String(n), n * 128 + 64, 70, 104);
    const p = new PlaneGeometry(1.24, 1.24), uv = p.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (n + uv.getX(i)) / (MAXELET + 1));
    return p;
  });
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  return { map, geo };
}

/** Egy darab trutyihullám. A hossza és a szélessége menet közben változik, ezért a pontjait írja át, nem a méretét: így a vége kerek marad. */
class Hullam {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(anyag: ShaderMaterial) {
    const g = new BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new BufferAttribute(new Float32Array((NX + 1) * (NZ + 1) * 3), 3));
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; index.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2); }
    g.setIndex(index);
    this.mesh = new Mesh(g, anyag);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(x: number, w: number, z0: number, z1: number, high: number, time: number): void {
    this.mesh.visible = z1 - z0 > 0.25 && high > 0.02;
    if (!this.mesh.visible) return;
    const p = this.mesh.geometry.getAttribute('position') as BufferAttribute, r = Math.min(w / 2, 0.7, (z1 - z0) / 2);
    for (let j = 0; j <= NZ; j++) {
      const v = (1 - Math.cos(j / NZ * Math.PI)) / 2, z = z0 + (z1 - z0) * v, end = Math.min(z - z0, z1 - z), k = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - end / r) ** 2));
      const half = w / 2 * (0.35 + 0.65 * k) * (k > 0 ? 1 : 0) * (1 + 0.1 * Math.sin(z * 2.6 + time * 7));
      for (let i = 0; i <= NX; i++) {
        const u = i / NX * 2 - 1, h = high * k * (1 - Math.abs(u) ** 2.6) * (1 + 0.16 * Math.sin(z * 3.4 - time * 9 + u));
        p.setXYZ(j * (NX + 1) + i, x + u * half - 0.35 * h, 0.03 + h, z);
      }
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export async function conveyor(load: Load): Promise<View<DontoState>> {
  const rng=new Rng(1642);
  const shot: Shot = { x: -0.6, y: 0.9, z: -0.2, width: 22.76, height: 12.81, pitch: 42, fov: 22, tavol: 1.12 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('donto', shot), load('labor/donto')]);
  model.scale.multiplyScalar(MEZO / 3.4);
  const { sopro: kar, karlampa, karlampa2, dob1, dob2, prestalp, ...darab } = parts(model, 'sopro', 'karlampa', 'karlampa2', 'dob1', 'dob2', 'prestalp', ...DARABOK);

  const varrat = minta(), szalag = fekvo(new PlaneGeometry(2 * HALF_X + 1, 2 * HALF_Z - 0.35), new MeshBasicMaterial({ map: varrat, transparent: true, depthWrite: false, toneMapped: false }), 0.008);
  szalag.renderOrder = -10;
  // Prés: mezőnként egy keret, egy betelő árnyék és egy fej.
  const keret = clear(INK, 0.9), arnyek = clear(INK, 0.5), g1 = lapka(MEZO - 0.14, MEZO - 0.14, 0.5, 0.13), g2 = lapka(MEZO - 0.14, MEZO - 0.14, 0.5);
  const mezok = Array.from({ length: OSZLOP * SOR }, (_, n) => {
    const node = new Group(), fill = fekvo(g2, arnyek, 0.02), fej = prestalp.clone();
    node.position.set(mezoX(n), 0, mezoZ(n));
    node.visible = false;
    fej.position.set(0, FENT, 0);
    node.add(fekvo(g1, keret, 0.024), fill, fej);
    return { node, fill, fej };
  });
  prestalp.visible = false;
  // A Páciens két ökle: minden csapásnál két fejet ő ad, a bal szélen és a jobb szélen. A szabálynak mindegy.
  const balOkol = okol(), jobbOkol = balOkol.clone(), oklok = [balOkol, jobbOkol];
  jobbOkol.scale.x = -1;
  for (const o of oklok) o.visible = false;
  let okle = [-1, -1];
  // Kar: induláskor nyilak futnak előtte.
  const nyil = new Shape();
  nyil.moveTo(0, 0); nyil.lineTo(-0.75, 1); nyil.lineTo(-0.3, 1); nyil.lineTo(0.45, 0); nyil.lineTo(-0.3, -1); nyil.lineTo(-0.75, -1); nyil.closePath();
  const nyilG = new ShapeGeometry(nyil), nyilak = [0, 1, 2, 3].map((n) => { const m = clear(INK, 0); m.side = DoubleSide; const o = [-1.7, 1.7].map((z) => { const a = fekvo(nyilG, m, 0.026); a.position.z = z; return a; }); root.add(...o); return { m, o, n }; });
  // Trutyi: két hullám, mindegyik két darab a rés két oldalán, és a sávjuk előre a szalagon.
  const le = zsele(TRUTYI, { atlatszo: 0.95, buborek: 1.5 }), hullam = Array.from({ length: 4 }, () => new Hullam(le));
  const savM = clear(TRUTYI, 0), savG = new PlaneGeometry(1, 1), sav = [0, 1].map(() => fekvo(savG, savM, 0.016));

  // Életek: rendszám a figura lába előtt, a kamera felé döntve. Mindig legfelül van, tömegben is olvasható.
  const { map: szam, geo: szamG } = await szamok(), korG = new CircleGeometry(1, 32), szamM = new MeshBasicMaterial({ map: szam, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const tabla = COLORS.map((c, i) => {
    const node = new Group(), lap = (color: string, r: number, order: number) => { const m = clear(color, 1); m.depthTest = false; const o = new Mesh(korG, m); o.scale.setScalar(r); o.renderOrder = order; return o; };
    const jegy = new Mesh(szamG[1], szamM);
    jegy.renderOrder = 23 + i * 4;
    node.rotation.x = -shot.pitch * Math.PI / 180;
    node.add(lap(INK, 0.68, 20 + i * 4), lap('#ffffff', 0.63, 21 + i * 4), lap(c, 0.53, 22 + i * 4), jegy);
    node.visible = false;
    return { node, jegy, volt: 0, ugrik: 0, x: 0, z: 0, ox: 0, oz: 0 };
  });
  const bubbles = COLORS.map(() => shield());

  // A letépett darabok: a szalag viszi őket a darálóba, hacsak el nem kapja valaki. A lüktető karika mondja, hogy érdemes utánuk menni.
  const karikaG = new CircleGeometry(1, 32), repul = Array.from({ length: 8 }, () => {
    const node = new Group(), test = new Group(), db = DARABOK.map((d) => { const o = darab[d].clone(); o.position.set(0, 0, 0); o.visible = false; test.add(o); return o; }), fest: Mesh[] = [];
    const karika = [clear(INK, 0.9), clear('#ffffff', 1), clear('#ffffff', 0.5)].map((m, n) => { const o = fekvo(karikaG, m, 0.03 + n * 0.006); node.add(o); return o; });
    node.visible = false;
    node.add(test);
    node.traverse((o) => { if (o instanceof Mesh && (o.material as MeshStandardMaterial).name === 'darab') { o.material = (o.material as MeshStandardMaterial).clone(); fest.push(o); } });
    return { node, test, db, fest, karika, id: -1, slot: 0, spin: 0 };
  });
  for (const d of DARABOK) darab[d].visible = false;

  // Pult: melyik gép megy, miből választanak a kiesettek, és ki mire szavazott.
  const pult = new Group(), megyM = PULT.x.map(() => clear(FENY, 0)), lapM = clear(FENY, 0), jelG = lapka(2.75, 1.76, 0.3), jelK = lapka(2.75, 1.76, 0.3, 0.12);
  pult.position.set(0, PULT.y, PULT.z);
  pult.rotation.x = PULT.tilt;
  const kepek = PULT.x.map((x, k) => { const f = fekvo(jelG, megyM[k], 0.12), o = fekvo(jelK, lapM, 0.13); f.position.x = o.position.x = x; pult.add(f, o); return o; });
  const voksok = COLORS.map((c) => { const d = disc(c, 0.22); d.position.y = 0.16; pult.add(d); return d; });

  const loccs = new Zapor(90, 'csepp', 0.8), kedv = new Kedv(COLORS.length), pukk = COLORS.map(() => new Rugo(0, 2.6, 0.25)), szedul = COLORS.map(() => 0), kiesett = COLORS.map(() => 99), karLeng = new Rugo(0, 1.8, 0.2);
  root.add(back, model, szalag, shadowCatcher(2 * HALF_X + 1, 2 * HALF_Z + 0.2), shadowCatcher(13.4, 2.2, 0, ERKELY.y, ERKELY.z), ...mezok.map((m) => m.node), ...oklok, ...hullam.map((h) => h.mesh), ...sav, ...tabla.map((t) => t.node), ...bubbles, ...repul.map((r) => r.node), pult, loccs.mesh);

  const lampak = [karlampa, karlampa2].flatMap((l) => { const out: Mesh[] = []; l.traverse((o) => { if (o instanceof Mesh) out.push(o); }); return out; }), nyugodt = (lampak[0].material as MeshStandardMaterial).color.clone();
  const lapos = COLORS.map(() => 0);
  let karX = KAR_ALL, k = 0, lathato = -1, csapott = false, orom = 0, konfetti = 0, karV = 0, habzik = 0, utolso: DontoState | null = null;

  return {
    root, shot, background: '#d9d3ee', shadows: true,
    reset() { lapos.fill(0); szedul.fill(0); kiesett.fill(99); kedv.reset(); loccs.clear(); karLeng.ide(0); karV = 0; for (const q of pukk) q.ide(0); karX = KAR_ALL; lathato = -1; csapott = false; for (const o of oklok) o.visible = false; orom = konfetti = 0; utolso = null; for (const r of repul) { r.node.visible = false; r.id = -1; } for (const t of tabla) { t.volt = t.ugrik = 0; t.node.visible = false; } },
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot], s = utolso;
      if (!p || !s) return;
      if (e.type === 'safe') { particles.burst(p.x, 0.3, p.z, 8, '#ffffff', 6); loccs.burst(p.x, 0.4, p.z, 6, COLORS[e.slot], 5, 0.15); }
      if (e.type === 'score' && s.phase === 'megy') particles.burst(p.x, 1.2, p.z, 14, COLORS[e.slot], 7);
      if (e.type !== 'hit') return;
      const pres = s.pres && s.pres.k < 0.06 && s.pres.k > -0.15 && p.y < 0.4 && !e.cue?.startsWith('puki');
      szedul[e.slot] = 1.5;
      if (pres) { lapos[e.slot] = 1.6; loccs.burst(p.x, 0.3, p.z, 12, COLORS[e.slot], 6.5, 0.22, 0, 0.7); }
      if (e.cue === 'puki') loccs.burst(p.x, 0.6, p.z, 18, TRUTYI, 7, 0.25);
      else if (p.x < -HALF_X + 1.6 && !pres) particles.burst(-HALF_X, 0.4, p.z, 12, '#ffffff', 8);
      orom = 0.9;
    },
    update(s: DontoState, { poses, figures, time, dt, particles }: ViewContext) {
      utolso = s; loccs.update(dt);
      szalag.material.color.set(s.rush ? '#ff673b' : '#ffffff');
      varrat.offset.x = (varrat.offset.x + s.szalag * dt / MEZO) % 1;
      dob1.rotation.z -= dt * (2 + s.szalag); dob2.rotation.z += dt * (2 + s.szalag);

      // Prés: a keret rögtön teljes, az árnyék belül betelik, és amikor tele van, csap.
      const { pres } = s;
      if (pres) {
        k = lathato === pres.m && Math.abs(k - pres.k) < 0.25 ? k - dt + (pres.k - k + dt) * Math.min(1, dt * 20) : pres.k;
        if (lathato !== pres.m) { const ms = mezok.flatMap((_, n) => (pres.m >> n & 1 ? [n] : [])).sort((a, b) => a % OSZLOP - b % OSZLOP); okle = [ms[0], ms[ms.length - 1]]; }
        lathato = pres.m;
        const kesz = clamp01(1 - k / pres.warn), fel = clamp01((-k - CSAP.lent) / CSAP.fel);
        const ota = Math.max(0, -k), utes = k <= 0 ? Math.exp(-11 * ota) * Math.cos(ota * 34) : 0;
        // Lecsapáskor összenyomódik, visszapattan, aztán elrugaszkodva szalad föl.
        const y = k > 0 ? FENT * clamp01(k / CSAP.le) : 0.06 + 0.34 * Math.max(0, -utes) + FENT * fel * fel, nyom = 1 - 0.24 * utes + 0.18 * Math.sin(Math.PI * Math.min(1, fel * 1.6));
        arnyek.opacity = k > 0 ? 0.3 + 0.45 * kesz : 0.6 * (1 - fel); keret.opacity = 0.9 * (1 - fel);
        mezok.forEach((m, n) => { m.node.visible = !!(pres.m >> n & 1); m.fill.scale.setScalar(k > 0 ? 0.25 + 0.75 * kesz : 1); m.fej.position.y = y; m.fej.scale.set(2 - nyom, nyom, 2 - nyom); m.fej.visible = y < FENT - 0.1 && !okle.includes(n); });
        oklok.forEach((o, n) => { o.visible = y < FENT - 0.1; o.position.set(mezoX(okle[n]), y, mezoZ(okle[n])); });
        if (k <= 0 && !csapott) mezok.forEach((m, n) => { if (pres.m >> n & 1) for (const d of [-1, 0, 1]) particles.burst(mezoX(n) + d * MEZO * 0.4, 0.2, mezoZ(n) + MEZO / 2, 3, '#ffffff', 6); });
        csapott = k <= 0;
      } else if (lathato >= 0) { lathato = -1; csapott = false; for (const o of [...mezok.map((m) => m.node), ...oklok]) o.visible = false; }

      // Kar: lendületet vesz, villog a lámpája, és nyilak futnak arra, amerre indul.
      const jel = s.kar.k !== null, villog = jel ? 0.5 - 0.5 * Math.cos(time * 9) : 0;
      karX += s.kar.v * dt;
      karX += ((s.kar.v ? s.kar.x : s.kar.x - (jel ? s.kar.ir * 0.4 : 0)) - karX) * Math.min(1, dt * 14);
      // Induláskor és megálláskor a két vége utánaleng.
      karLeng.lok((s.kar.v - karV) * 0.05); karV = s.kar.v;
      kar.position.x = karX; kar.rotation.y = 0.12 * karLeng.fele(0, dt); kar.position.y = jel ? 0.05 * Math.sin(time * 40) * Math.sin(time * 9) ** 2 : 0;
      for (const l of lampak) { const m = l.material as MeshStandardMaterial; m.color.copy(nyugodt).lerp(FEHER, villog); m.emissive.copy(m.color).multiplyScalar(villog); }
      for (const { m, o, n } of nyilak) {
        m.opacity += ((jel ? 0.2 + 0.45 * Math.max(0, Math.sin(time * 8 - n * 1.1)) : 0) - m.opacity) * Math.min(1, dt * 14);
        for (const a of o) { a.visible = m.opacity > 0.01; if (jel) { a.position.x = -s.kar.ir * (HALF_X - 1.1 - n * 1.5); a.scale.x = s.kar.ir * 0.9; } }
      }

      // Trutyi: előbb felbugyog az aknában és kirajzolódik a sávja, aztán jön.
      const goo = s.trutyi;
      hullam.forEach((h, n) => {
        const c: Csik | undefined = goo?.csik[n >> 1];
        if (!goo || !c) { h.mesh.visible = false; return; }
        const nal = goo.k > 0 && n < 2 ? Math.min(c.x, 9.6) : c.x, x = nal, high = 0.62 * (goo.k > 0 ? (n < 2 ? 0.45 + 0.35 * Math.abs(Math.sin(time * 9)) : 0) : smooth((HALF_X + 2.2 - c.x) / 1.2 + 0.6)) * smooth((c.x + HALF_X + 1.3) / 1.2);
        if (n % 2) h.set(x, c.w, c.res + RES, HALF_Z + 0.02, high, time); else h.set(x, c.w, -HALF_Z - 0.02, c.res - RES, high, time);
      });
      // A hullám taraja csöpög, az aknában bugyog.
      if (goo && (habzik -= dt) <= 0) {
        habzik = 0.09;
        for (const c of goo.csik) { const z = (rng.next() * 2 - 1) * HALF_Z; if (Math.abs(z - c.res) > RES + 0.2 && c.x > -HALF_X && c.x < 10) loccs.burst(goo.k > 0 ? 9.4 : c.x + 0.3, 0.6, z, 1, TRUTYI, goo.k > 0 ? 2.6 : 1.6, 0.13, 0, 1.7); }
      }
      const elso = goo?.csik.find((c) => c.x > -HALF_X + 1);
      savM.opacity += ((goo && elso ? (goo.k > 0 ? 0.32 + 0.08 * Math.sin(time * 6) : 0.2) : 0) - savM.opacity) * Math.min(1, dt * 14);
      sav.forEach((m, n) => {
        m.visible = savM.opacity > 0.01;
        if (!elso) return;
        const z0 = n ? elso.res + RES : -HALF_Z, z1 = n ? HALF_Z : elso.res - RES, x1 = goo!.k > 0 ? HALF_X : Math.min(HALF_X, elso.x), w = x1 + HALF_X;
        m.scale.set(Math.max(0.01, w), Math.max(0.01, z1 - z0), 1);
        m.position.set(-HALF_X + w / 2, 0.016, (z0 + z1) / 2);
      });

      // Figurák.
      orom = Math.max(0, orom - dt);
      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], n = s.lives[i], bent = n > 0, ved = s.ved[i] ?? 0;
        // A lapos egy darabig úgy marad, aztán rugósan visszapukkan, és túl is lendül.
        const volt = lapos[i];
        lapos[i] = Math.max(0, lapos[i] - dt * 1.8);
        if (volt > 0.45 && lapos[i] <= 0.45) { lapos[i] = 0; pukk[i].x = 0.95; pukk[i].v = -3; }
        const nyul = pukk[i].fele(0, dt);
        szedul[i] -= dt; kiesett[i] = n === 0 ? kiesett[i] + dt : -0.4;
        bubbles[i].visible = bent && ved > 0 && s.phase !== 'vege' && (ved > 0.5 || Math.sin(time * 26) > 0);
        bubbles[i].position.set(p.x, p.y + 0.95, p.z);
        const t = tabla[i];
        // Változáskor megugrik, az utolsó életnél lüktet.
        if (t.volt !== n) { if (n > 0) t.jegy.geometry = szamG[Math.min(MAXELET, n)]; if (t.volt > 0) t.ugrik = 1; t.volt = n; }
        t.ugrik = Math.max(0, t.ugrik - dt * 2.2);
        t.node.visible = bent;
        t.node.scale.setScalar(1 + 0.75 * t.ugrik * t.ugrik + (n === 1 && s.phase === 'megy' ? 0.16 * Math.max(0, Math.sin(time * 9)) : 0));
        if (n < 0) continue;
        const f = figures[i], own = Math.hypot(f.vx + s.szalag, f.vz);
        p.floor = bent ? 0 : p.z < ERKELY.z + 1.2 ? ERKELY.y : null;
        const all = own <= 1.4, veszely = !!pres && k > 0 && alatta(pres.m, p.x, p.z);
        const elotte = jel && Math.abs(p.x - karX) < 4 || !!goo && goo.csik.some((c) => c.x > p.x && c.x - p.x < 3.5 && Math.abs(p.z - c.res) > RES - 0.5);
        let cel: Clip | null;
        if (bent) cel = s.phase === 'vege' ? (s.win.includes(i) ? 'Win' : 'Sad') : f.air ? null : lapos[i] > 0 ? 'Hit' : !all ? 'Run' : szedul[i] > 0 && szedul[i] < 1.1 ? 'Dizzy' : s.phase === 'be' ? 'Wave' : veszely || elotte ? 'Fear' : 'Idle';
        // A kiesett szipog egy kicsit, aztán kárörvend, ha valaki más kap egyet.
        else cel = f.air ? 'Jump' : s.phase === 'vege' || kiesett[i] < 3 ? 'Sad' : orom > 0 && orom < 0.8 ? 'Laugh' : 'Idle';
        p.clip = cel && kedv.valt(i, cel, dt, bent ? 0 : 5);
        if (lapos[i] > 0) flatten(p.node, Math.min(1, lapos[i]));
        else if (Math.abs(nyul) > 0.01) flatten(p.node, Math.max(-0.45, nyul));
      }

      // A rendszámok a figurájukat követik, de sosem takarják el egymást.
      tabla.forEach((t, i) => { t.x = poses[i].x + t.ox; t.z = Math.min(HALF_Z + 0.7, poses[i].z + 1.05) + t.oz; });
      for (let kor = 0; kor < 3; kor++) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        const p = tabla[i], q = tabla[j], x = q.x - p.x || 0.01, z = (q.z - p.z) * 0.8, d = Math.hypot(x, z), k = (1.36 - d) / 2 / Math.max(0.05, d);
        if (!p.node.visible || !q.node.visible || k <= 0) continue;
        p.x -= x * k; q.x += x * k; p.z -= z * k; q.z += z * k;
      }
      tabla.forEach((t, i) => {
        const f = Math.min(1, dt * 10), x = t.x - poses[i].x, z = t.z - Math.min(HALF_Z + 0.7, poses[i].z + 1.05);
        t.ox += (x * 0.9 - t.ox) * f; t.oz += (z * 0.9 - t.oz) * f;
        t.node.position.set(poses[i].x + t.ox, 0.35, Math.min(HALF_Z + 0.9, poses[i].z + 1.05 + t.oz));
      });

      for (const r of repul) {
        const d = r.id < 0 ? undefined : s.darabok.find((o) => o.id === r.id);
        if (!d) {
          // Vagy elkapták, vagy a daráló ette meg.
          if (r.id >= 0 && r.node.position.x < -HALF_X + 0.9) particles.burst(-HALF_X - 0.3, 0.3, r.node.position.z, 10, COLORS[r.slot], 7);
          r.id = -1; r.node.visible = false;
          continue;
        }
        const f = Math.min(1, dt * 22), y = r.test.position.y, fekszik = d.y <= DARAB_Y + 0.01;
        r.node.position.x += (d.x - r.node.position.x) * f; r.node.position.z += (d.z - r.node.position.z) * f;
        r.test.position.y = y + (d.y + (fekszik ? 0.4 + 0.18 * Math.sin(time * 7) : 0) - y) * f;
        r.spin += dt * (fekszik ? 2.6 : 11);
        r.test.rotation.set(fekszik ? 0 : r.spin, r.spin, 0);
        const kor = time * 1.7 % 1;
        r.karika[0].scale.setScalar(0.98); r.karika[1].scale.setScalar(0.88); r.karika[2].scale.setScalar(0.88 + 0.6 * kor);
        r.karika[2].material.opacity = 0.65 * (1 - kor);
        for (const k of r.karika) k.visible = fekszik;
      }
      for (const d of s.darabok) {
        if (repul.some((r) => r.id === d.id)) continue;
        const r = repul.find((o) => o.id < 0);
        if (!r) break;
        r.id = d.id; r.slot = d.slot; r.spin = d.id * 1.7;
        r.db.forEach((o, n) => { o.visible = n === d.mi; });
        for (const m of r.fest) (m.material as MeshStandardMaterial).color.set(COLORS[d.slot]);
        r.karika[2].material.color.set(COLORS[d.slot]);
        r.node.position.set(d.x, 0, d.z); r.test.position.y = d.y; r.test.scale.setScalar(1.55);
        r.node.visible = true;
      }

      // Pult.
      const ki = s.voting && s.lives.includes(0), megy = [!!pres, jel || !!s.kar.v, !!goo];
      megyM.forEach((m, n) => { m.opacity += ((megy[n] ? 0.42 : 0) - m.opacity) * Math.min(1, dt * 12); });
      lapM.opacity = ki ? 0.65 + 0.35 * Math.sin(time * 5) : 0;
      kepek.forEach((o, n) => { o.visible = ki && s.lap.includes(GEPEK[n]); });
      const sor = [0, 0];
      voksok.forEach((d, i) => {
        const v = s.szavazat[i];
        d.visible = ki && s.lives[i] === 0 && v >= 0;
        if (d.visible) d.position.set(PULT.x[GEPEK.indexOf(s.lap[v])] - 1.02 + 0.5 * sor[v]++, 0.16, 0.56);
      });

      if (s.phase === 'vege' && (konfetti -= dt) <= 0) {
        konfetti = 0.28;
        poses.forEach((p, i) => { if (s.win.includes(i)) particles.burst(p.x + (rng.next() - 0.5) * 5, 3 + rng.next() * 2, p.z - 0.5, 7, COLORS[i], 7); });
      }
    },
  };
}
const FEHER = new Color('#ffffff');

const SAJAT_NEZET = { kez, fagyaszto, torony, mosas, talca };

/**
 * Mind a hat színpad betöltéskor elkészül: így kapják meg a közös minőségi szintek anyagait, és a döntő első képkockája sem akad meg.
 * Egyszerre csak a kisorsolt látszik.
 */
export async function loadDonto(load: Load): Promise<View<DontoState>> {
  const szalag = await conveyor(load), root = new Group();
  const mind = { szalag, ...Object.fromEntries(Object.entries(SAJAT_NEZET).map(([id, nezet]) => [id, nezet()])) } as Record<ReturnType<typeof melyikDonto>, View<DontoState>>;
  for (const v of Object.values(mind)) { v.root.visible = v === szalag; root.add(v.root); }
  let current = szalag;
  return {
    root, shadows: true,
    get background() { return current.background; },
    get shot() { return current.shot; },
    reset() { current.reset?.(); },
    handle(e, ctx) { current.handle?.(e, ctx); },
    update(s, ctx) {
      const next = mind[melyikDonto(s)];
      if (next !== current) { current.root.visible = false; current = next; current.root.visible = true; }
      // A színpad csak az irányt állítja be képkockánként. A bukfencet mindig egyenes figurán kezdjük, különben a kiesők polcán is ferdén állna.
      for (const p of ctx.poses) p.node.rotation.x = p.node.rotation.z = 0;
      current.update(s, ctx);
    },
  };
}
