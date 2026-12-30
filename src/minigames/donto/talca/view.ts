import {
  BufferAttribute, CanvasTexture, CircleGeometry, Color, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SRGBColorSpace, type Object3D,
} from 'three';
import { FINALS } from '../../../shared/dontok.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, cap, ink, oval, put, rim, white } from '../../asztal.ts';
import { forgas, Kedv, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { bevonat, bomba, csontvaz, fekvo, jel, lapul, nezore, oszlop, parosit, ragacs, rugo, SZIN, tasak, nevtabla } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { egyesit, halo, MED, mosogato, zomanc } from './hatter.ts';
import { kocsonya } from './sav.ts';
import {
  BOMBA_R, CSONT, ERKELY, FEL_KOZEP, FEL_X, FEL_Z, felszin, GOLYO_R, JELZES, melyik, RAGACS_R, RAZKODIK, RES, ROBBAN, RUGO_R, ZSINOR, type Lap,
} from './state.ts';

/** `SAVJEL`: a sav jele a tálcán, sötétebb a medencénél, hogy a halvány zománcon is látszódjon. `VESZ`: a gép golyójának jele. */
/** Ilyen széles a tálca zománc kerete. */
const KERET = 0.52;
const SAVJEL = '#6fae30', VESZ = '#ee7a2e', KEK = '#a9d3ea', SAVKEK = '#7fb4d6';
const FEHER = new Color('#ffffff');
/** Ennyi ideig lapul palacsintává, illetve kormos. */
const LAPOS = 0.85, KORMOS = 1.5, KAMERA_Y = 0.25;

/** A tálca mélyített betétjének rajza: mérőrács, vonalzó, és egy halvány SELEJT pecsét. Az egész tálcát fedi, a darabok a saját részüket mutatják belőle. */
function betet() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, k = 120, map = new CanvasTexture(c), W = c.width = FEL_X * 2 * k, H = c.height = FEL_Z * 2 * k;
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const rajz = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#bdd7e5'; g.fillRect(0, 0, W, H);
    g.translate(W / 2, H / 2); g.scale(k, k);
    const vonal = (x: number, y: number, u: number, v: number, w: number, s: string) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); };
    for (let i = -16; i <= 16; i++) vonal(i / 2, -4.7, i / 2, 4.7, i % 4 ? 0.014 : 0.035, i % 4 ? '#aecbdb' : '#98bdd1');
    for (let i = -9; i <= 9; i++) vonal(-8.4, i / 2, 8.4, i / 2, i % 4 ? 0.014 : 0.035, i % 4 ? '#aecbdb' : '#98bdd1');
    // Vonalzó elöl és hátul: középről kifelé számoz, mint egy mérleg.
    for (const o of [-1, 1]) for (let i = -38; i <= 38; i++) vonal(i / 5, o * 4.12, i / 5, o * (i % 5 ? 3.98 : 3.84), 0.03, '#6b97af');
    g.fillStyle = '#6b97af'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 0.36px Tabla, sans-serif';
    for (let i = -7; i <= 7; i++) if (i) g.fillText(String(Math.abs(i)), i, 3.6);
    // Célkereszt a csukló fölött: itt van egyensúlyban.
    for (const r of [1.15, 1.75]) { g.strokeStyle = '#8fb7cc'; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    // Pecsét a bal hátsó sarokban, kissé ferdén.
    g.save(); g.translate(-5.1, -2.05); g.rotate(-0.16); g.globalAlpha = 0.5; g.strokeStyle = g.fillStyle = '#d9756c'; g.lineWidth = 0.09;
    g.beginPath(); g.roundRect(-1.75, -0.62, 3.5, 1.24, 0.2); g.stroke(); g.lineWidth = 0.035; g.beginPath(); g.roundRect(-1.62, -0.49, 3.24, 0.98, 0.12); g.stroke();
    g.font = '900 0.86px Tabla, sans-serif'; g.fillText('SELEJT', 0, 0.05, 2.9); g.restore();
    // A keret árnyéka: ettől látszik mélyebbnek.
    const X = FEL_X - KERET, Z = FEL_Z - KERET; g.save(); g.shadowColor = 'rgba(46,84,110,.75)'; g.shadowBlur = 0.42 * k; g.shadowOffsetX = 0.1 * k; g.shadowOffsetY = 0.14 * k; g.fillStyle = '#9fbccc';
    g.beginPath(); g.rect(-11, -7, 22, 14); g.roundRect(-X, -Z, X * 2, Z * 2, 0.6); g.fill('evenodd'); g.restore();
    map.needsUpdate = true;
  };
  rajz(); void document.fonts.load('900 100px Tabla', 'SELEJT').then(rajz);
  return zomanc({ map, roughness: 0.32 });
}

/** A Billenő tálca színpada: kórházi mosogató, benne kocsonyás sav, rajta egyetlen himbálózó zománctálca. */
export function talca(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KAMERA_Y, z: -1.6, width: 25.2, height: 14.17, pitch: 37, fov: 24 };
  const { csap } = mosogato(root), sav = kocsonya(root, MED.x * 2, MED.z * 2, MED.r);
  const csepp = put(root, new Mesh(forgas([[0, -0.3], [0.2, -0.22], [0.27, 0], [0.16, 0.26], [0, 0.6]], 16), zsele(SZIN.sav, { atlatszo: 0.95 })), csap.x, csap.y, csap.z);
  // Amit a sav már kikezdett: egy csont és egy kanál úszik benne.
  const uszok = [new Group(), new Group()].map((g, i) => {
    if (i) { cap(g, '#d3dfe6', 0.9, 0, 0, 0.13, 2).rotation.set(0, 0, Math.PI / 2); oval(g, '#d3dfe6', -0.55, 0, 0, 0.75, 0.2, 0.52); oval(g, '#a9bcc8', -0.55, 0.1, 0, 0.56, 0.12, 0.36); } else {
      cap(g, SZIN.csont, 0, 0, 0, 0.17, 1.6).rotation.set(0, 0, Math.PI / 2); for (const o of [-1, 1]) for (const z of [-0.19, 0.19]) oval(g, SZIN.csont, o * 0.9, 0, z, 0.27);
    }
    return put(root, egyesit(g));
  });

  // ------------------------------------------------------------- a tálca
  // Mindig két fél van: az elején egyben mozognak, aztán a köztük lévő két csík letörik.
  const betetM = betet(), B = RES / 2;
  /** A rajz egy darabja, a helyén: x0-tól x1-ig. */
  const lapka = (parent: Object3D, x0: number, x1: number) => {
    const z = FEL_Z - KERET + 0.06, g = new PlaneGeometry(x1 - x0, z * 2).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, 0), p = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / FEL_X + 1) / 2, (1 - p.getZ(i) / FEL_Z) / 2);
    const m = put(parent, new Mesh(g, betetM)); m.receiveShadow = true;
    return m;
  };
  /** Lekerekített élű lemez, a teteje kicsivel a felszín fölött. */
  const lemez = (s: Shape) => new ExtrudeGeometry(s, { depth: 0.3, bevelThickness: 0.045, bevelSize: 0.07, bevelOffset: -0.07, bevelSegments: 3, curveSegments: 8 }).rotateX(Math.PI / 2);
  const keret = new Shape(), KX = FEL_X - KERET;
  keret.moveTo(B, -FEL_Z); keret.lineTo(FEL_X - 0.3, -FEL_Z); keret.absarc(FEL_X - 0.3, -FEL_Z + 0.3, 0.3, -Math.PI / 2, 0, false); keret.lineTo(FEL_X, FEL_Z - 0.3); keret.absarc(FEL_X - 0.3, FEL_Z - 0.3, 0.3, 0, Math.PI / 2, false);
  keret.lineTo(B, FEL_Z); keret.lineTo(B, FEL_Z - KERET); keret.lineTo(KX - 0.6, FEL_Z - KERET); keret.absarc(KX - 0.6, FEL_Z - KERET - 0.6, 0.6, Math.PI / 2, 0, true);
  keret.lineTo(KX, -FEL_Z + KERET + 0.6); keret.absarc(KX - 0.6, -FEL_Z + KERET + 0.6, 0.6, 0, -Math.PI / 2, true); keret.lineTo(B, -FEL_Z + KERET); keret.closePath();
  const keretG = lemez(keret);
  // A sav nyelve a tálca végén: hullámos szélű folt.
  const nyelv = new Shape(); nyelv.moveTo(0.6, FEL_Z - 0.08); nyelv.lineTo(0.6, -FEL_Z + 0.08);
  for (let i = 0; i <= 60; i++) { const z = (i / 60 * 2 - 1) * (FEL_Z - 0.08); nyelv.lineTo(-0.5 + 0.17 * Math.sin(z * 2.6) + 0.08 * Math.sin(z * 5.3 + 1), z); }
  const nyelvG = new ShapeGeometry(nyelv);
  const felek = [-1, 1].map((o) => {
    const node = put(root, new Group()), hossz = FEL_X - B, x = o * (B + hossz / 2), g = new Group();
    const k = halo(g, keretG, white); if (o < 0) k.rotation.y = Math.PI;
    // Alul kék sáv, alatta acél fenék: oldalról látszik a vastagsága.
    box(g, SAVKEK, x, -0.45, 0, hossz - 0.02, 0.32, FEL_Z * 2 - 0.02, 0.12); box(g, white, x, -0.66, 0, hossz - 0.16, 0.2, FEL_Z * 2 - 0.16, 0.08);
    box(g, '#bdd7e5', x - o * 0.2, -0.17, 0, hossz - 0.4, 0.3, FEL_Z * 2 - 0.4, 0.05);
    // Csúszásgátló bordák: a dőlést is ezek mutatják. A pecsét helye szabad.
    for (const bx of [2.5, 4.5, 6.5]) for (const z of [-1, 1]) if (o > 0 || z > 0 || bx !== 4.5) box(g, '#d9ebf4', o * bx, 0.01, z * 2.15, 0.3, 0.09, 2.1, 0.044);
    for (const z of [-1, 1]) for (const cx of [1.25, 3.1, 4.95, 6.8]) { oszlop(g, SZIN.fem2, o * cx, 0.05, z * (FEL_Z - 0.27), 0.14, 0.05); box(g, ink, o * cx, 0.077, z * (FEL_Z - 0.27), 0.2, 0.012, 0.045, 0.005).rotation.y = cx; }
    // Sötét kockák a végén: itt a széle, perem nélkül is.
    for (let i = 0; i < 5; i++) box(g, ink, o * (FEL_X - 0.27), 0.04, (i - 2) * 1.76, 0.36, 0.03, 0.88, 0.014);
    const test = put(node, egyesit(g)), lap = lapka(node, o < 0 ? -KX - 0.06 : B, o < 0 ? -B : KX + 0.06);
    // Ez a csík zölden izzik, amikor a vége a savhoz közelít.
    const veg = put(node, fekvo(nyelvG, jel(SAVJEL, 0)), 0, 0.085, 0); if (o < 0) veg.rotation.y = Math.PI;
    // Perem: az első szakasz végén letörik.
    const pg = new Group(); box(pg, white, 0, 0.36, 0, 0.42, 1.3, FEL_Z * 2, 0.2); for (let i = 0; i < 5; i++) box(pg, '#24404f', 0, 0.36, (i - 2) * 2.02, 0.46, 1.34, 1.01, 0.1);
    const tg = new Group(), tx = o * B / 2;
    for (const z of [-1, 1]) { const s = new Shape(), a = z * (FEL_Z - KERET / 2), h = KERET / 2; s.moveTo(-B / 2, a - h); s.lineTo(B / 2, a - h); s.lineTo(B / 2, a + h); s.lineTo(-B / 2, a + h); s.closePath(); halo(tg, lemez(s), white, tx); }
    box(tg, '#bdd7e5', tx, -0.17, 0, B - 0.02, 0.3, FEL_Z * 2 - 0.4, 0.03); box(tg, SAVKEK, tx, -0.45, 0, B, 0.32, FEL_Z * 2 - 0.02, 0.08); box(tg, white, tx, -0.66, 0, B, 0.2, FEL_Z * 2 - 0.16, 0.05);
    const torek = put(node, egyesit(tg)); lapka(torek, Math.min(0, o * B), Math.max(0, o * B));
    // A törés után a belső élen lepattogzott a zománc.
    const cs = new Shape(); cs.moveTo(B, -FEL_Z + 0.06); for (let i = 0; i <= 22; i++) cs.lineTo(B + 0.1 + 0.2 * Math.abs(Math.sin(i * 7.3)), (i / 11 - 1) * (FEL_Z - 0.06)); cs.lineTo(B, FEL_Z - 0.06);
    const csorba = put(node, fekvo(new ShapeGeometry(cs), new MeshBasicMaterial({ color: '#7f98a8', side: DoubleSide })), 0, 0.055, 0); if (o < 0) csorba.rotation.y = Math.PI;
    return { o, node, belso: [test, lap, csorba] as Object3D[], veg, csorba, perem: put(node, egyesit(pg)), torek, s: 0, kozep: 0, esik: 0, ott: true };
  });
  const arnyek = felek.map((f) => { const g = new PlaneGeometry(FEL_X - RES / 2 - 0.3, FEL_Z * 2 - 0.3).rotateX(-Math.PI / 2).translate(f.o * (RES / 2 + (FEL_X - RES / 2) / 2), 0.045, 0), m = put(f.node, new Mesh(g, jel(SZIN.sotet, 0))); m.renderOrder = 1; m.visible = false; return m; });
  // Törésvonal: a kettétörés előtt cikcakkban fut végig.
  const repedes = Array.from({ length: 12 }, (_, i) => { const m = box(root, SZIN.sotet, 0, 0, 0, 0.2, 0.05, 0.98, 0.02); m.rotation.y = i % 2 ? 0.62 : -0.62; m.castShadow = false; m.visible = false; return m; });
  // Tartók: középen a gömbcsukló, később a két dugattyú.
  const tarto = (r: number) => { const g = new Group(); oszlop(g, white, 0, -3.2, 0, r, 4.4); oval(g, SZIN.fem2, 0, -0.95, 0, r * 1.12, r * 0.7, r * 1.12); for (const y of [-1.6, -2.4]) rim(g, KEK, 0, y, 0, r * 1.02, 0.12).rotation.x = Math.PI / 2; return egyesit(g); };
  const csuklo = put(root, tarto(0.78)), kis = tarto(0.58), dugattyuk = [-1, 1].map((o) => put(root, kis.clone(), o * FEL_KOZEP, -6, 0));

  // ---------------------------------------------------------- a csapdák
  const nyilG = new ShapeGeometry(new Shape([[-0.6, 0.92], [0.12, 0], [-0.6, -0.92], [-0.02, -0.92], [0.7, 0], [-0.02, 0.92]].map(([x, y]) => ({ x, y }) as never)));
  const golyoTest = new Group(); oval(golyoTest, '#33475a', 0, 0, 0, GOLYO_R); for (const o of [-1, 1]) { cap(golyoTest, white, 0, 0, o * GOLYO_R * 0.93, 0.32, 0.16); cap(golyoTest, '#33475a', 0, 0, o * GOLYO_R * 0.98, 0.16, 0.16); }
  const golyoM = egyesit(golyoTest), pantG = rim(new Group(), white, 0, 0, 0, GOLYO_R * 0.985, 0.14).geometry;
  // A cső, amiben indulásig billeg: vastag, kockás szájú zománccső, a képen kívülről jön.
  const csoG = new Group(), torok = halo(csoG, forgas([[1.24, -7], [1.24, 1.3], [1.5, 1.36], [1.6, 1.52], [1.5, 1.72], [1.3, 1.78], [1.14, 1.68], [1.12, 1.4]], 40), white); torok.rotation.z = -Math.PI / 2;
  { const b = halo(csoG, forgas([[1.12, 1.4], [1.04, 0.5], [0, 0.45]], 40), SZIN.sotet); b.rotation.z = -Math.PI / 2; }
  // A szája kockás, mint a medence pereme.
  { const s = halo(csoG, forgas([[1.5, 1.2], [1.68, 1.3], [1.72, 1.5], [1.62, 1.72], [1.42, 1.82], [1.2, 1.74]], 54).toNonIndexed(), white), p = s.geometry.getAttribute('position'), t = new Float32Array(p.count * 3), sotet = new Color('#24404f');
    for (let i = 0; i < p.count; i += 3) { const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), k = Math.floor((Math.atan2(x, z) / Math.PI + 1) * 9) % 2; for (let j = 0; j < 3; j++) (k ? sotet : FEHER).toArray(t, (i + j) * 3); }
    s.geometry.setAttribute('color', new BufferAttribute(t, 3)); s.rotation.z = -Math.PI / 2; }
  cap(csoG, KEK, 0.1, 0, 0, 1.3, 0.34).rotation.set(0, 0, Math.PI / 2);
  const csoM = egyesit(csoG);
  const golyok = Array.from({ length: 7 }, () => {
    const node = put(root, new Group()), forog = put(node, golyoM.clone()), m = jel(VESZ, 0);
    const pant = put(forog, new Mesh(pantG, new MeshStandardMaterial({ color: VESZ, roughness: 0.3 }))), cso = put(root, csoM.clone());
    const nyilak = Array.from({ length: 8 }, () => { const n = fekvo(nyilG, m); root.add(n); return n; });
    return { node, forog, pant, cso, nyilak, m, id: -1, nyilt: 0 };
  });
  const bombak = Array.from({ length: 5 }, () => ({ ...bomba(root, BOMBA_R, ROBBAN), volt: false, x: 0, y: 0, z: 0 }));
  for (const b of bombak) b.gyuru.geometry = fekvo(new RingGeometry(ROBBAN - 0.2, ROBBAN, 56), b.gyuru.material).geometry;
  const rugok = Array.from({ length: 4 }, () => {
    // Sötétkék gyűrű a töve körül: a halvány zománcon messziről is ez jelzi.
    const gyuru = fekvo(new RingGeometry(RUGO_R - 0.04, RUGO_R + 0.2, 40), jel('#2f78b5', 1)); root.add(gyuru);
    return { ...rugo(root, RUGO_R, JELZES.rugo), gyuru };
  });
  const ragacsok = Array.from({ length: 4 }, () => {
    const folt = fekvo(new CircleGeometry(RAGACS_R, 32), jel('#c9578f', 0.4)); root.add(folt);
    return { ...ragacs(root, RAGACS_R), folt, csepp: oval(root, SZIN.rago, 0, 0, 0, 0.55, 0.75, 0.55) };
  });
  const elet = tasak(root);

  // ------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch), gyuruk = COLORS.map((color) => { const m = fekvo(new RingGeometry(0.7, 0.92, 32), jel(color, 1)); root.add(m); return m; });
  for (const c of cimkek) { const m = c.mesh.material as MeshBasicMaterial; m.depthTest = false; c.mesh.renderOrder = 30; c.mesh.scale.setScalar(0.8); }
  const csontok = COLORS.map((color) => csontvaz(root, color)), kedv = new Kedv(COLORS.length), korom = bevonat(root, '#1b2230', shot.pitch);

  const nev = nevtabla(root, FINALS.talca, 0, ERKELY.y - 0.62, ERKELY.z + 1.5, 11.6, 1.25, 22);
  const loccs = new Zapor(120, 'csepp', 0.5), szilank = new Zapor(36, 'szilank', 0.8);
  root.add(loccs.mesh, szilank.mesh);

  let szakasz = 0, remeg = 0, pan = 0, csop = false, lapok: Lap[] = [], savY = -3.3;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hossz = COLORS.map(() => 0), nezok = nezore();
  /** A tálcára fekteti: a felszín magasságára, a lejtésével együtt. */
  const fektet = (o: Object3D, x: number, z: number, fel = 0.03) => {
    const n = melyik(lapok, x, z, 0.3), l = lapok[n];
    o.position.set(x, felszin(lapok, x) + fel, z);
    o.rotation.z = l ? -Math.atan(l.s) : 0;
    return n >= 0;
  };

  function reset() {
    szakasz = 0; remeg = 0; lapok = [];
    for (const f of felek) { f.s = 0; f.kozep = 0; f.esik = 0; f.ott = true; }
    for (const l of [golyok, bombak, ragacsok, rugok]) for (const o of l) o.id = -1;
    for (const g of golyok) g.nyilt = 0;
    for (const b of bombak) b.volt = false;
    hossz.fill(0); kedv.reset(); loccs.clear(); szilank.clear();
  }
  const csobban = (x: number, z: number, db: number, ero: number) => { loccs.burst(x, savY + 0.2, z, db, SZIN.sav, ero * 0.6, 0.24, savY, 1.5); loccs.burst(x, savY + 0.2, z, db >> 1, SZIN.hab, ero * 0.45, 0.16, savY, 1.9); };

  return {
    root, shot, background: '#f3d9cb', shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (e.type === 'cue' && e.cue === 'dobb') remeg = Math.max(remeg, 0.3);
      if (!p) return;
      const y = lapok.length ? felszin(lapok, p.x) + p.y : p.y;
      if (e.type === 'fell') csobban(p.x, p.z, 26, 9);
      else if (e.type === 'hit' && e.by === undefined) particles.burst(p.x, y + 0.8, p.z, 14, COLORS[e.slot], 6);
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, y + 1.6, p.z, 16, SZIN.sziv, 6); particles.burst(p.x, y + 1.6, p.z, 10, '#ffffff', 7); }
      else if (e.type === 'safe') particles.burst(p.x, y + 0.5, p.z, 8, '#ffffff', 6);
    },
    update(s, { poses, figures, time, dt, particles, blasts }) {
      const t = s.talca;
      if (!t) return;
      loccs.update(dt); szilank.update(dt);
      const puha = 1 - Math.exp(-32 * dt), k = t.szakasz, elso = szakasz === 0;

      // -------- szakaszváltás: ami leválik, az lezuhan
      if (k !== szakasz) {
        if (!elso) {
          remeg = 0.45;
          if (k === 3) { szilank.burst(0, 0.4, 0, 30, white, 9, 0.3); for (const z of [-3, 0, 3]) particles.burst(0, 0.3, z, 8, SZIN.lang, 7); }
        }
        szakasz = k;
      }
      nev.visible = !s.bemutato;
      savY = t.sav;
      lapok = t.lapok;
      felek.forEach((f, n) => {
        const ket = k >= 3, mienk = t.lapok.find((l) => (ket ? Math.sign(l.kozep) === f.o : true));
        if (mienk) { f.s += (mienk.s - f.s) * (elso ? 1 : puha); f.kozep = mienk.kozep; f.esik = 0; f.ott = true; } else {
          if (f.ott) { f.ott = false; csobban(f.kozep, 0, 40, 13); csobban(f.kozep, 3, 20, 10); }
          f.esik += dt;
        }
        // Az eső fél jól láthatóan megy tönkre: sötétedve lüktet, és egyre erősebben rázkódik.
        const baj = t.vesz === n ? clamp01(1 - (t.valt || RAZKODIK) / RAZKODIK) : 0, ar = arnyek[n];
        ar.visible = t.vesz === n; ar.position.x = -f.kozep; if (ar.visible) { const m = ar.material as MeshBasicMaterial; m.opacity = 0.18 + 0.34 * baj + 0.16 * Math.sin(time * (9 + 14 * baj)); }
        const raz = t.vesz === n ? (0.1 + 0.08 * baj) * Math.sin(time * 47 + n) - 0.08 * baj : 0, le = f.esik * f.esik * 14;
        f.node.visible = le < 9;
        f.node.position.set(f.kozep, -le + raz, 0);
        f.node.rotation.set(f.esik * 0.7, 0, -Math.atan(f.s) + f.o * f.esik * 0.9 + raz * 0.05);
        // A dőlés a képen se rövidítse meg a tálcát: a szabály vízszintesen mér.
        f.node.scale.x = Math.sqrt(1 + f.s * f.s);
        for (const g of f.belso) g.position.x = -f.kozep;
        f.veg.position.x = f.o * (FEL_X - 0.6) - f.kozep; f.csorba.visible = k > 2;
        const zuhan = (o: Object3D, x: number, van: boolean, ir: number) => {
          const u = (o.userData.t = van ? 0 : (o.userData.t ?? 0) + dt), volt = o.userData.y ?? 0, y = -13 * u * u;
          o.visible = y > -9; o.position.set(x - f.kozep + ir * u * 2.2, y, 0); o.rotation.z = -ir * u * 2.6;
          if (volt > savY && y <= savY) csobban(x + ir * u * 2.2, 0, 24, 9);
          o.userData.y = y;
        };
        zuhan(f.perem, f.o * (FEL_X + 0.2), k === 1, f.o);
        zuhan(f.torek, 0, k < 3, 0);
        if (elso) for (const o of [f.perem, f.torek]) if (o.userData.t) { o.userData.t = 9; o.visible = false; }
        const vegen = mienk ? felszin([mienk], f.o * FEL_X) - savY : 9;
        f.veg.material.opacity = k > 1 ? 0.95 * clamp01(1 - (vegen - 0.1) / 0.75) * (0.75 + 0.25 * Math.sin(time * 16)) : 0;
        if (mienk && k > 1 && vegen < 0.25 && Math.random() < dt * 22) loccs.burst(f.o * (FEL_X - Math.random()), savY + 0.1, (Math.random() - 0.5) * 2 * FEL_Z, 2, SZIN.hab, 2.6, 0.13, savY, 1.6);
      });
      const oldal = k === 4 && t.lapok[0] ? Math.sign(t.lapok[0].kozep) : 0;
      csuklo.position.y += ((k < 3 ? 0 : -6) - csuklo.position.y) * (1 - Math.exp(-5 * dt));
      dugattyuk.forEach((d, n) => { const o = n ? 1 : -1; d.position.y += ((k < 3 || (oldal && oldal !== o) ? -6 : 0) - d.position.y) * (1 - Math.exp(-9 * dt)); });
      const reped = k === 2 && t.valt > 0 ? 1 - t.valt / 3 : 0;
      repedes.forEach((m, i) => { m.visible = reped * 12 > i; if (m.visible) { fektet(m, 0, (i - 5.5) * 0.78, 0.02); m.rotation.y = i % 2 ? 0.62 : -0.62; } });
      sav.mutat(savY, time, felek.flatMap((f) => { const l = t.lapok.length > 1 ? t.lapok[f.o < 0 ? 0 : 1] : f.o < 0 ? t.lapok[0] : undefined; return l ? [l] : []; }), FEL_Z);
      // Csöpög a csap: a csepp megnyúlva log, aztán leesik.
      { const u = time * 0.55 % 1, log = Math.min(1, u / 0.6), es = Math.max(0, (u - 0.6) / 0.4), y = csap.y - 0.1 - 9 * es * es; csepp.visible = y > savY; csepp.position.y = y; csepp.scale.setScalar(0.35 + 0.65 * log); if (csepp.visible) csop = true; else if (csop) { csop = false; loccs.burst(csap.x, savY + 0.1, csap.z, 4, SZIN.sav, 2.2, 0.12, savY, 1.6); } }
      uszok.forEach((g, i) => { g.position.set(i ? 10.4 : -10.4, savY + 0.02 + 0.05 * Math.sin(time * 1.1 + i * 2), i ? 5 : 4.4); g.rotation.set(0.1 * Math.sin(time * 0.9 + i), (i ? 0.6 : -0.5) + 0.2 * Math.sin(time * 0.23 + i), 0.12 * Math.sin(time * 1.3 + i)); });

      // ------------------------------------------------------- golyók
      parosit(golyok, t.golyok, (o) => { o.nyilt = 0; o.forog.rotation.set(0, 0, 0); }).forEach((g, n) => {
        const o = golyok[n], kint = g && g.k > 0;
        o.nyilt += ((kint ? 1 : 0) - o.nyilt) * (1 - Math.exp(-(kint ? 9 : 6) * dt));
        o.node.visible = !!g; o.cso.visible = o.nyilt > 0.02;
        if (!g) { for (const v of o.nyilak) v.visible = false; o.cso.position.x += Math.sign(o.cso.position.x) * dt * 6; return; }
        // Induláskor a cső rúg egyet hátra.
        o.cso.position.set(g.ol * (FEL_X + 3.3 + (1 - o.nyilt) * 5), 2.05 + (kint ? 0.07 * Math.sin(time * 34) * (1 - g.k / JELZES.golyo) : 0), g.z);
        o.cso.rotation.set(0, g.ol > 0 ? Math.PI : 0, -g.ol * g.ol * 0.16);
        // A pántja mutatja, ki gurította; a gépé narancs. A háló mostani anyagát festi, mert gyors módban másik van rajta.
        const szin = g.by < 0 ? VESZ : COLORS[g.by]; (o.pant.material as MeshStandardMaterial).color.set(szin);
        // Az első szakaszban átbukik a peremen.
        const perem = k === 1 ? 1.35 * smooth(1 - Math.abs(Math.abs(g.x) - FEL_X - 0.2) / 1.7) : 0;
        const y = g.k > 0 ? 0 : Math.max(perem - g.y, 0) + felszin(lapok, g.x), bil = kint ? 0.22 * Math.sin(time * 13) * smooth(1 - g.k / JELZES.golyo) : 0;
        o.node.position.set(kint ? g.ol * (FEL_X + 1.9 + 0.5 * clamp01(g.k)) + bil : g.x, g.y + y + GOLYO_R - (kint ? 0.3 : 0), g.z);
        o.forog.rotation.z += kint ? -bil * dt * 6 : -g.vx * dt / GOLYO_R;
        // Nyilak a sávjában: a rajtig egyre erősebben futnak végig.
        o.m.color.set(szin);
        o.m.opacity = kint ? 0.25 + 0.7 * smooth(1 - g.k / JELZES.golyo) : Math.max(0, o.m.opacity - dt * 3);
        o.nyilak.forEach((v, i) => {
          const x = -g.ol * (((i + (time * 2.2) % 1) / 8) * 2 - 1) * FEL_X;
          v.visible = fektet(v, x, g.z, 0.075) && o.m.opacity > 0.02;
          v.rotation.y = 0; v.scale.set(-g.ol, 1, 1.05);
        });
      });

      // ------------------------------------------------------- bombák
      parosit(bombak, t.bombak, (o) => { o.volt = true; o.test.rotation.set(0, 0, 0); }).forEach((b, n) => {
        const o = bombak[n];
        if (!b) {
          o.mutat(false);
          if (!o.volt) return;
          // Eltűnt: vagy a savba esett, vagy most robbant.
          o.volt = false;
          if (o.y < savY + 0.6) csobban(o.x, o.z, 18, 8);
          else {
            blasts.add(o.x, o.z, ROBBAN + 0.4);
            particles.burst(o.x, o.y + 0.5, o.z, 26, '#ffb765', 13); particles.burst(o.x, o.y + 0.5, o.z, 16, SZIN.sotet, 9);
            remeg = 0.35;
          }
          return;
        }
        const y = felszin(lapok, b.x), hull = b.k > ZSINOR;
        if (!hull) { o.test.rotation.z -= (b.x - o.x) / BOMBA_R * 0.6; o.test.rotation.x += (b.z - o.z) / BOMBA_R * 0.6; }
        o.x = b.x; o.y = b.y + y; o.z = b.z;
        o.mutat(true, b.x, b.y + y, b.z, clamp01(b.k / ZSINOR), time, y, hull ? clamp01(1 - (b.k - ZSINOR) / JELZES.bomba) : 1);
        o.gyuru.visible = o.telik.visible = melyik(lapok, b.x, b.z) >= 0;
        fektet(o.gyuru, b.x, b.z, 0.07); fektet(o.telik, b.x, b.z, 0.06);
      });

      // -------------------------------------------------- rugók, rágó, tasak
      parosit(rugok, t.rugok).forEach((f, n) => {
        const o = rugok[n], van = !!f && melyik(lapok, f.x, f.z, 0.3) >= 0;
        o.mutat(van, 0, 0, 0, f?.k); o.gyuru.visible = van;
        if (!van) return;
        fektet(o.node, f.x, f.z, 0); fektet(o.gyuru, f.x, f.z, 0.065);
        // Összehúzódva érkezik, és a kilövésig egyre sűrűbben villog.
        o.gyuru.scale.setScalar(1 + 0.5 * (1 - smooth((JELZES.rugo - f.k) / 0.25))); o.gyuru.material.opacity = f.k > 0 ? 0.75 + 0.25 * Math.sin(time * (10 + 22 * (1 - f.k / JELZES.rugo))) : 0.4;
      });
      parosit(ragacsok, t.ragacs).forEach((f, n) => {
        const o = ragacsok[n], kor = f ? -f.k : 0;
        o.mutat(!!f && f.k <= 0, 0, 0, 0, kor, 1 - smooth((kor - 7.2) / 0.8));
        o.folt.visible = !!f; o.csepp.visible = !!f && f.k > 0;
        if (!f) return;
        const rajta = fektet(o.node, f.x, f.z, 0), u = clamp01(1 - f.k / JELZES.ragacs);
        fektet(o.folt, f.x, f.z, 0.05);
        o.folt.scale.setScalar(f.k > 0 ? 0.35 + 0.65 * u : 1.04); o.folt.material.opacity = f.k > 0 ? 0.25 + 0.45 * u : rajta ? 0.35 : 0;
        // Fentről lassan megnyúlva csöppen le, és szétplaccsan.
        o.csepp.position.set(f.x, felszin(lapok, f.x) + 0.4 + 11 * (1 - u * u), f.z); o.csepp.scale.set(0.6 - 0.12 * u, 0.7 + 0.7 * u, 0.6 - 0.12 * u);
      });
      { const f = t.infuzio, y = f ? felszin(lapok, f.x) : 0;
        elet.mutat(!!f, f?.x, y + (f?.y ?? 0), f?.z, time, y); if (f) elet.gyuru.visible = fektet(elet.gyuru, f.x, f.z, 0.08); }

      // --------------------------------------------------- játékosok
      const eltol = poses.map(() => 0);
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) {
        if (s.lives[i] <= 0 || s.lives[j] <= 0 || Math.abs(poses[i].z - poses[j].z) > 1) continue;
        const dx = poses[i].x + eltol[i] - poses[j].x - eltol[j], el = Math.max(0, 1.12 - Math.abs(dx)) * 0.5 * (dx < 0 ? -1 : 1);
        eltol[i] += el; eltol[j] -= el;
      }
      const esett = t.baj.some((b, i) => b === 'csont' && t.ota[i] < 1.4) || s.phase === 'vege';
      poses.forEach((p, i) => {
        const f = figures[i], cs = csontok[i], cimke = cimkek[i], gy = gyuruk[i], n = s.lives[i];
        cs.node.visible = cimke.mesh.visible = gy.visible = false;
        korom.mutat(poses, i, 0);
        p.clip = null; p.floor = null;
        if (!f || f.out || n < 0) return;
        const baj = t.baj[i], ota = t.ota[i], nezo = n === 0 && p.z < ERKELY.z + 0.5, savban = baj === 'csont' && (n === 0 ? !nezo : ota < CSONT && s.phase !== 'vege');
        if (n === 0 && !nezo) nezok.kiesik(i);
        if (savban) {
          // Kibukkan a savból, kétszer integet, aztán gluggy. Aki kiesett, a végén is így búcsúzik.
          p.node.visible = false; cs.node.visible = true;
          const fel = smooth(ota / 0.22) * (1 - smooth((ota - 0.85) / 0.3)), x = Math.max(-12.6, Math.min(12.6, p.x));
          cs.node.position.set(x, savY - 2.5 + 2.35 * fel + 0.12 * Math.sin(ota * 18), p.z); cs.node.scale.setScalar(1.25);
          cs.integet(ota);
          return;
        }
        if (n === 0 && !nezo) {
          // A tálcán ütötték ki: ott szédeleg, aztán elfogy.
          const y = felszin(lapok, p.x);
          p.node.position.y += y; p.floor = y; p.node.visible = ota < 0.82; p.clip = kedv.valt(i, ota < 0.3 ? 'Hit' : 'Dizzy', dt, 0);
          if (baj === 'lapos') { const l = lapul(ota, LAPOS); p.node.scale.y *= l.y; p.node.scale.x *= l.x; p.node.scale.z *= l.x; }
          if (baj === 'korom') korom.mutat(poses, i, 1, ota, y + f.y);
          return;
        }
        if (n === 0) { p.floor = ERKELY.y; const esik = nezok.erkezik(i, p.node, dt); p.clip = kedv.valt(i, esik ? 'Fall' : esett ? 'Laugh' : ota < 3 ? 'Sad' : 'Idle', dt, esik ? 0 : 6); return; }
        const le = f.y < -0.5, y = felszin(lapok, p.x), l = lapok[melyik(lapok, p.x, p.z, 0.2)], sebes = Math.hypot(f.vx, f.vz);
        p.node.position.y += y;
        p.floor = l && !le ? y : null;
        // Belenéz a lejtőbe: a lába a tálcán, a teste félig egyenesen.
        p.node.rotation.z = l && !f.air ? -Math.atan(l.s) * 0.55 * Math.cos(f.angle) : 0;
        p.node.rotation.x = l && !f.air ? Math.atan(l.s) * 0.55 * Math.sin(f.angle) : 0;
        if (baj === 'lapos' && ota < LAPOS + 0.5) {
          const l = lapul(ota, LAPOS);
          p.node.scale.y *= l.y; p.node.scale.x *= l.x; p.node.scale.z *= l.x;
        }
        // Felrepítve szaltózik, amíg földet nem ér.
        hossz[i] = f.air && !le && (baj === 'rugo' || baj === 'korom' || baj === 'csip') && ota < 1.6 ? hossz[i] + dt : 0;
        if (hossz[i]) p.node.rotation.x += Math.PI * 2 * smooth(ota / (baj === 'rugo' ? 0.95 : 0.6));
        if (le) { p.node.rotation.z = 0.5 * Math.sin(time * 15); p.node.rotation.x = 0.35 * Math.cos(time * 12); }
        const sotet = baj === 'korom' ? 1 - smooth((ota - KORMOS + 0.5) / 0.5) : 0;
        korom.mutat(poses, i, sotet, ota, y + f.y);
        if (sotet > 0.5 && Math.random() < dt * 14) particles.burst(p.x, y + f.y + 2.2, p.z, 1, '#4a4356', 1.6);
        if (baj === 'csip' && ota < 0.9 && Math.random() < dt * 30) loccs.burst(p.x, y + f.y + 0.2, p.z, 1, SZIN.sav, 2, 0.14, y - 0.5, 1);
        const felo = t.bombak.some((b) => b.k < 1.3 && Math.hypot(b.x - p.x, b.z - p.z) < ROBBAN) || (y < savY + 0.5 && !f.air);
        let cel: Clip = s.win.includes(i) ? 'Win' : le ? 'Fall' : f.stunned && baj !== 'lapos' ? 'Hit' : f.air ? 'Jump' : sebes > 1.4 ? 'Run' : felo ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
        if (cel === 'Hit' && ota > 0.5) cel = 'Dizzy';
        p.clip = kedv.valt(i, cel, dt, 0);
        // Védett: a gyűrűje lüktet.
        const v = s.ved[i];
        gy.visible = !le && !!l; fektet(gy, p.x, p.z, 0.075); gy.scale.setScalar(v ? 1.12 + 0.22 * Math.sin(time * 18) : 1);
        gy.material.opacity += ((f.air ? 0.45 : 1) - gy.material.opacity) * (1 - Math.exp(-14 * dt));
        cimke.mesh.visible = !le; cimke.mutat(n);
        cimke.mesh.position.set(p.x + eltol[i], y + 0.25, p.z + 1.35);
      });

      // ---------------------------------------------- felirat és rázkódás
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 1.6;
      // Az utolsó félre lassan rááll a kamera.
      pan += (0.62 * oldal * FEL_KOZEP - pan) * (elso ? 1 : 1 - Math.exp(-1.4 * dt));
      shot.x = pan + r * Math.sin(time * 71); shot.y = KAMERA_Y + r * Math.sin(time * 83 + 1);
    },
  };
}
