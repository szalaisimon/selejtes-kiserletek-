import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape, ShapeGeometry,
  SRGBColorSpace, TubeGeometry, Vector3, type Object3D, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cap, enamel, ink, oval, put, rim, white } from '../../asztal.ts';
import { forgas, uveg } from '../../formak.ts';
import { oszlop, SZIN } from '../kellek.ts';
import { ERKELY } from './state.ts';

/** A medence belső fele mérete és a sarka. */
export const MED = { x: 13.7, z: 8.05, r: 1.5 };
const PULT = -0.12, FAL_Z = -13.6;
const KEK = '#a9d3ea', CSEMPE = ['#eec8b5', '#ebbfaa', '#f1d1c1'], FUGA = '#f8e6db', KROM = '#aebfcb', LILA = '#cfc6ea', MENTA = '#bfe6d3', VAJ = '#f5e3b5', BARACK = '#f3c3ae';

/** `?gyors=1` módban nincs környezeti fény, minden megvilágított felület sötét és szürke lenne. */
const gyors = () => new URLSearchParams(location.search).get('gyors') === '1';
/** Zománc a helyszín és a tálca hálóihoz. Gyors módban olcsóbb anyag, amelyhez a hiányzó szórt fényt a saját színe adja. */
export function zomanc(p: { map?: Texture; vertexColors?: boolean; roughness?: number }): MeshStandardMaterial | MeshLambertMaterial {
  if (!gyors()) return new MeshStandardMaterial({ roughness: 0.27, metalness: 0.09, ...p });
  const m = new MeshLambertMaterial({ map: p.map ?? null, vertexColors: !!p.vertexColors });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.42;'); };
  m.customProgramCacheKey = () => 'zomanc';
  return m;
}
let fenyes: ReturnType<typeof zomanc> | undefined;
/** Álló részek egyetlen hálóba: a csoport minden zománc hálója a saját színével, egy anyaggal. Egy rajzolási hívás marad belőle. */
export function egyesit(g: Object3D): Mesh {
  g.updateMatrixWorld(true);
  const vissza = new Matrix4().copy(g.matrixWorld).invert(), all: BufferGeometry[] = [], c = new Color();
  g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const q: BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), n = q.getAttribute('position').count, volt = q.getAttribute('color'), be = new BufferGeometry(), t = new Float32Array(n * 3);
    q.applyMatrix4(new Matrix4().multiplyMatrices(vissza, o.matrixWorld));
    c.copy((o.material as MeshStandardMaterial).color);
    for (let i = 0; i < n; i++) { t[i * 3] = c.r * (volt ? volt.getX(i) : 1); t[i * 3 + 1] = c.g * (volt ? volt.getY(i) : 1); t[i * 3 + 2] = c.b * (volt ? volt.getZ(i) : 1); }
    be.setAttribute('position', q.getAttribute('position')); be.setAttribute('normal', q.getAttribute('normal')); be.setAttribute('color', new BufferAttribute(t, 3));
    all.push(be);
  });
  const m = new Mesh(mergeGeometries(all), fenyes ??= zomanc({ vertexColors: true }));
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const halo = (parent: Object3D, geometry: BufferGeometry, color: string, x = 0, y = 0, z = 0) => put(parent, new Mesh(geometry, enamel(color)), x, y, z);

/** Profil végighúzva egy lekerekített téglalapon. A profil pontjai: (kifelé, magasság), bentről kifelé haladva fölül. `kocka`: ennyi váltakozó színű darab. */
function korbe(profil: readonly (readonly [number, number])[], szin: string, kocka = 0, masik = szin): BufferGeometry {
  const { x: X, z: Z, r } = MED, ut = new Path();
  ut.moveTo(-X + r, Z); ut.lineTo(X - r, Z); ut.absarc(X - r, Z - r, r, Math.PI / 2, 0, true); ut.lineTo(X, -Z + r); ut.absarc(X - r, -Z + r, r, 0, -Math.PI / 2, true);
  ut.lineTo(-X + r, -Z); ut.absarc(-X + r, -Z + r, r, -Math.PI / 2, -Math.PI, true); ut.lineTo(-X, Z - r); ut.absarc(-X + r, Z - r, r, Math.PI, Math.PI / 2, true);
  const db = kocka ? kocka * 4 : 160, pos: number[] = [], nor: number[] = [], col: number[] = [], a = new Color(szin), b = new Color(masik), A = new Vector3();
  const at = Array.from({ length: db + 1 }, (_, i) => { const v = ut.getPointAt(i % db / db), t = ut.getTangentAt(i % db / db); return { x: v.x, z: v.y, nx: -t.y, nz: t.x }; });
  // Sima normálok: egy profilpontban a két szomszédos szakasz átlaga, befelé és fölfelé néz.
  const pn = profil.map((_, k) => { let n = 0, y = 0; for (const j of [k - 1, k]) if (profil[j] && profil[j + 1]) { const dn = profil[j + 1][0] - profil[j][0], dy = profil[j + 1][1] - profil[j][1], l = Math.hypot(dn, dy); n -= dy / l; y += dn / l; } return [n, y]; });
  for (let i = 0; i < db; i++) for (let j = 0; j < profil.length - 1; j++) {
    const p = at[i], q = at[i + 1], c = kocka && Math.floor(i / 4) % 2 ? b : a;
    for (const [v, k] of [[p, j], [q, j + 1], [q, j], [p, j], [p, j + 1], [q, j + 1]] as const) {
      pos.push(v.x + v.nx * profil[k][0], profil[k][1], v.z + v.nz * profil[k][0]); A.set(v.nx * pn[k][0], pn[k][1], v.nz * pn[k][0]).normalize(); nor.push(A.x, A.y, A.z); col.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  for (const [nev, t] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(nev, new Float32BufferAttribute(t, 3));
  return g;
}

/** Címkék egyetlen képen. A betűtípus később is megjöhet, akkor újrarajzolja. */
const CIMKEK: readonly [string, string, string][] = [['SZEMEK', 'ma még frissek', white], ['SAV', 'nem szörp', VAJ], ['SZAPPAN', 'hatástalan', white], ['MÉLY SAV', '', '#5f9cc6'], ['LÖTTY', '3/4 adag', white], ['FÜL', 'párban olcsóbb', white]];
function cimkelap() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new CanvasTexture(c);
  c.width = 1024; c.height = 768; map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  const rajz = () => {
    CIMKEK.forEach(([nagy, kicsi, hatter], i) => {
      const x = (i % 2) * 512, y = (i >> 1) * 256, tabla = !kicsi, szin = tabla ? white : ink;
      g.fillStyle = hatter; g.fillRect(x, y, 512, 256);
      g.strokeStyle = szin; g.lineWidth = 7; g.beginPath(); g.roundRect(x + 18, y + 18, 476, 220, 24); g.stroke();
      g.fillStyle = szin; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `900 ${tabla ? 116 : 108}px Tabla, sans-serif`; g.fillText(nagy, x + 256, y + (tabla ? 134 : 106), 430);
      if (kicsi) { g.font = '900 42px Tabla, sans-serif'; g.fillText(kicsi, x + 256, y + 192, 430); }
    });
    map.needsUpdate = true;
  };
  rajz(); void document.fonts.load('900 100px Tabla', 'MÉLY SAV').then(rajz);
  /** A `n`. címke uv-jére írja át a geometriát. */
  const uv = (geometry: BufferGeometry, n: number) => { const a = geometry.getAttribute('uv'); for (let i = 0; i < a.count; i++) a.setXY(i, ((n % 2) + a.getX(i)) / 2, 1 - ((n >> 1) + 1 - a.getY(i)) / 3); return geometry; };
  return { map, uv };
}

/** Az álló helyszín: a mosogatómedence, a pult, a csempefal és a nagy, nyugodt tárgyak. Az egész hat rajzolási hívás. */
export function mosogato(root: Object3D): { csap: Vector3 } {
  const g = new Group(), uvegek: BufferGeometry[] = [], cimke = cimkelap(), cimkeG: BufferGeometry[] = [], arnyek: BufferGeometry[] = [];
  /** Tompa folt a tárgyak tövében: vetett árnyék nélkül is ülnek a pulton. */
  const folt = (x: number, z: number, rx: number, rz = rx) => arnyek.push(new PlaneGeometry(rx * 3, rz * 3).rotateX(-Math.PI / 2).translate(x + 0.25, PULT + 0.02, z - 0.1));
  const felirat = (n: number, r: number, h: number, x: number, y: number, z: number, szog = 0, iv = 1.5) => cimkeG.push(cimke.uv(new CylinderGeometry(r, r, h, 14, 1, true, -iv / 2 + szog, iv), n).translate(x, y, z));

  // Medence: zománcozott belső fal, rajta kék sáv, fölül kockás gumiperem.
  halo(g, korbe([[-1.6, -6], [-0.5, -5.6], [-0.12, -4.6], [0, -3.8], [0, -1.02]], '#eaf3f6'), white);
  halo(g, korbe([[0, -1.02], [0, -0.72]], KEK), white);
  halo(g, korbe([[0, -0.72], [0, -0.3], [0.1, -0.16]], '#eaf3f6'), white);
  halo(g, korbe([[-0.04, -0.34], [-0.1, -0.12], [0.02, 0.14], [0.3, 0.27], [0.62, 0.22], [0.84, 0.02], [0.86, -0.2]], '#24404f', 66, white), white);
  // Szintjelző a hátsó falon: a sav kúszik fölfelé rajta.
  for (let i = 0; i < 9; i++) halo(g, new BoxGeometry(i % 2 ? 0.45 : 0.85, 0.07, 0.05), i === 8 ? SZIN.veszely : ink, -10.9, -3.1 + i * 0.3, -MED.z + 0.02);
  // Tábla a hátsó falon, lassan ellepi a sav.
  box(g, white, 9.6, -1.72, -MED.z + 0.05, 3.3, 1.2, 0.12, 0.1); for (const o of [-1, 1]) cap(g, KROM, 9.6 + o * 1.5, -1.72, -MED.z + 0.13, 0.07, 0.06);
  cimkeG.push(cimke.uv(new PlaneGeometry(2.7, 1), 3).translate(9.6, -1.72, -MED.z + 0.13));

  // Pult, benne a medence helye; elöl a szekrény.
  const lap = new Shape([[-60, 11], [60, 11], [60, FAL_Z], [-60, FAL_Z]].map(([x, z]) => ({ x, y: -z }) as never)), lyuk = new Path(), X = MED.x + 0.6, Z = MED.z + 0.6, R = MED.r + 0.6;
  lyuk.moveTo(-X + R, Z); lyuk.absarc(-X + R, Z - R, R, Math.PI / 2, Math.PI); lyuk.absarc(-X + R, -Z + R, R, Math.PI, Math.PI * 1.5); lyuk.absarc(X - R, -Z + R, R, Math.PI * 1.5, Math.PI * 2); lyuk.absarc(X - R, Z - R, R, 0, Math.PI / 2); lyuk.closePath();
  lap.holes.push(lyuk);
  halo(g, new ShapeGeometry(lap, 10).rotateX(-Math.PI / 2), '#cfdde4', 0, PULT, 0);
  box(g, white, 0, PULT - 0.3, 11, 120, 0.6, 0.5, 0.2); box(g, '#cfe0e6', 0, PULT - 8, 10.7, 120, 15, 0.4, 0.05);
  // Fali szegély és csempék: nagy, párnás lapok.
  box(g, KEK, 0, PULT + 0.2, FAL_Z + 0.1, 120, 0.55, 0.5, 0.2);
  box(g, FUGA, 0, 6, FAL_Z - 0.35, 120, 14, 0.3, 0.02);
  const T = 2.55, csempe = new RoundedBoxGeometry(T - 0.14, T - 0.14, 0.4, 2, 0.13), elol = new BufferGeometry();
  { // Csak az eleje kell.
    const p = csempe.getAttribute('position'), n = csempe.getAttribute('normal'), P: number[] = [], Q: number[] = [];
    for (let i = 0; i < p.count; i += 3) if (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 0.1) for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); Q.push(n.getX(k), n.getY(k), n.getZ(k)); }
    elol.setAttribute('position', new Float32BufferAttribute(P, 3)); elol.setAttribute('normal', new Float32BufferAttribute(Q, 3));
  }
  for (let j = 0; j < 3; j++) for (let i = -15; i <= 15; i++) halo(g, elol, CSEMPE[(i * 5 + j * 3 + 90) % 3], (i + (j % 2) / 2) * T, 1.72 + j * T, FAL_Z - 0.1);

  // A kiesettek polca: innen gurítják be a golyót.
  box(g, white, 0, ERKELY.y - 0.3, ERKELY.z, 13.8, 0.6, 2.4, 0.28); box(g, KEK, 0, ERKELY.y - 0.62, ERKELY.z, 13.4, 0.2, 2.1, 0.08);
  box(g, '#c3dcea', 0, ERKELY.y - 0.03, ERKELY.z, 12.6, 0.07, 1.7, 0.03); for (let i = -12; i <= 12; i++) halo(g, new BoxGeometry(0.12, 0.05, 1.5), white, i * 0.5, ERKELY.y, ERKELY.z);
  for (const o of [-1, 1]) for (const z of [-0.7, 0.7]) { oszlop(g, KROM, o * 6.1, 0.7, ERKELY.z + z, 0.17, 1.8); oszlop(g, white, o * 6.1, PULT + 0.12, ERKELY.z + z, 0.34, 0.24); }
  folt(-6.1, ERKELY.z, 0.5, 1.2); folt(6.1, ERKELY.z, 0.5, 1.2);

  // Hattyúnyakú csap, ebből csöpög a sav.
  const cx = -10, cz = -10.1; folt(cx, cz, 1.2);
  oszlop(g, white, cx, PULT + 0.16, cz, 1.05, 0.32); oszlop(g, KROM, cx, PULT + 0.6, cz, 0.62, 0.9); rim(g, KEK, cx, PULT + 1.05, cz, 0.6, 0.1).rotation.x = Math.PI / 2;
  halo(g, new TubeGeometry(new CatmullRomCurve3([[0, 0.8, 0], [0, 1.9, 0], [0.2, 2.6, 0.2], [0.85, 2.9, 0.8], [1.55, 2.6, 1.55], [1.8, 2.05, 1.9], [1.82, 1.5, 1.95]].map(([x, y, z]) => new Vector3(cx + x, PULT + y, cz + z))), 40, 0.34, 16), KROM);
  oszlop(g, white, cx + 1.82, PULT + 1.45, cz + 1.95, 0.44, 0.34); oszlop(g, ink, cx + 1.82, PULT + 1.24, cz + 1.95, 0.3, 0.1);
  for (const o of [-1, 1]) { const f = put(g, new Group(), cx + o * 1.5, PULT + 0.12, cz + 0.1); folt(cx + o * 1.5, cz, 0.6); oszlop(f, KROM, 0, 0.3, 0, 0.3, 0.6); oval(f, o < 0 ? BARACK : KEK, 0, 0.78, 0, 0.55, 0.32, 0.55); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; oval(f, white, Math.sin(a) * 0.6, 0.76, Math.cos(a) * 0.6, 0.22); } }

  /** Csavaros üveg, benne a megadott tárgyakkal. */
  const uveges = (x: number, z: number, r: number, h: number, teto: string, n: number) => {
    folt(x, z, r); uvegek.push(forgas([[0, 0.02], [r * 0.9, 0.02], [r, 0.2], [r, h - 0.5], [r * 0.82, h - 0.1], [r * 0.82, h]], 36).translate(x, PULT, z));
    oszlop(g, teto, x, PULT + h + 0.2, z, r * 0.95, 0.5); oszlop(g, white, x, PULT + h + 0.46, z, r * 0.8, 0.08); felirat(n, r + 0.02, r * 0.82, x, PULT + r * 0.62, z, -x * 0.02);
  };
  const szemgolyo = (x: number, y: number, z: number, r: number, szin: string, fx: number, fy: number) => { const s = put(g, new Group(), x, y, z); oval(s, '#fbf8f4', 0, 0, 0, r); s.rotation.set(-fy, fx, 0); oval(s, szin, 0, 0, r * 0.72, r * 0.52, r * 0.52, r * 0.36); oval(s, ink, 0, 0, r * 0.9, r * 0.26, r * 0.26, r * 0.2); oval(s, white, -r * 0.16, r * 0.2, r * 1.06, r * 0.09); };
  uveges(-13.7, -11.4, 1.55, 3.2, BARACK, 0);
  for (const [x, y, z, r, c, fx, fy] of [[-0.6, 0.62, 0.1, 0.6, KEK, -0.2, 0.2], [0.65, 0.62, 0.2, 0.6, MENTA, 0.5, 0.3], [0, 1.6, 0.35, 0.66, '#8fbfe0', 0.3, 0.5], [-0.75, 1.95, -0.2, 0.55, LILA, -0.6, 0.4], [0.8, 2.2, 0, 0.56, KEK, 0.1, 0.8]] as const) szemgolyo(-13.7 + x, PULT + y, -11.4 + z, r, c, fx, fy);
  // Szappanadagoló a jar és a csap között hátul.
  folt(-17.6, -11.2, 1.3); oszlop(g, LILA, -17.6, PULT + 1.3, -11.2, 1.2, 2.6); oval(g, LILA, -17.6, PULT + 2.6, -11.2, 1.2, 0.5, 1.2); oszlop(g, white, -17.6, PULT + 3.3, -11.2, 0.35, 0.7); box(g, white, -17.2, PULT + 3.75, -11, 1.5, 0.35, 0.5, 0.15); felirat(2, 1.22, 1, -17.6, PULT + 1.3, -11.2, 0.3);

  // Gömblombik a jobb oldalon, benne lötty.
  folt(9.5, -11.2, 1.7);
  uvegek.push(forgas([[0, 0.02], [1.75, 0.04], [1.85, 0.3], [0.62, 2.75], [0.52, 3.6], [0.72, 3.75]], 36).translate(9.5, PULT, -11.2));
  halo(g, forgas([[0, 0.06], [1.64, 0.1], [1.7, 0.32], [1.12, 1.62], [0, 1.64]], 36), MENTA, 9.5, PULT, -11.2);
  for (const [x, y, z, r] of [[-0.4, 1.7, 0.4, 0.22], [0.3, 1.7, 0.5, 0.15], [0.1, 1.72, -0.2, 0.28]]) oval(g, '#dcf5e8', 9.5 + x, PULT + y, -11.2 + z, r);
  // Savas hordó: ez a savat adja, ezért rajta a csepp.
  folt(13.3, -11.3, 1.7); oszlop(g, VAJ, 13.3, PULT + 1.55, -11.3, 1.5, 3.1); for (const h of [0.12, 1.02, 2.1, 3.05]) rim(g, h > 1 && h < 3 ? '#ecd59b' : ink, 13.3, PULT + h, -11.3, 1.5, h > 1 && h < 3 ? 0.09 : 0.13).rotation.x = Math.PI / 2;
  oszlop(g, '#ecd59b', 13.3, PULT + 3.1, -11.3, 1.4, 0.1); oszlop(g, ink, 13.8, PULT + 3.2, -11, 0.28, 0.2); felirat(1, 1.53, 0.92, 13.3, PULT + 1.56, -11.3, -0.25, 1.35);
  // Szivacsok, távolabb még egy üveg és egy flakon a széles kijelzőre.
  folt(17, -11, 1.5, 1); [['#f5e3b5', 0.35], ['#f3c9b8', 1.05], ['#bfe6d3', 1.75]].forEach(([c, y], i) => (box(g, c as string, 17 + i * 0.12, PULT + (y as number), -11, 2.7, 0.62, 1.7, 0.24).rotation.y = 0.1 - i * 0.14));
  uveges(21.2, -11.4, 1.6, 3.4, KEK, 5); for (const [x, y] of [[-0.4, 0.7], [0.5, 1.2], [-0.2, 2]]) { oval(g, '#f2c4b4', 21.2 + x, PULT + y, -11.2, 0.55, 0.75, 0.3); oval(g, '#e6ab9b', 21.2 + x + 0.08, PULT + y, -10.95, 0.28, 0.45, 0.12); }
  folt(-22, -11, 1.5); oszlop(g, MENTA, -22, PULT + 1.5, -11.2, 1.3, 3); oval(g, MENTA, -22, PULT + 3, -11.2, 1.3, 0.8, 1.3); oszlop(g, white, -22, PULT + 3.9, -11.2, 0.5, 0.6); felirat(4, 1.32, 1.05, -22, PULT + 1.5, -11.2, 0.35);

  const allo = egyesit(g); allo.castShadow = false; root.add(allo);
  root.add(uveg(mergeGeometries(uvegek), 5, '#cfe8f5'));
  const c = new Mesh(mergeGeometries(cimkeG), zomanc({ map: cimke.map, roughness: 0.5 })); c.receiveShadow = true; root.add(c);
  const sz = document.createElement('canvas'), k = sz.getContext('2d')!; sz.width = sz.height = 128;
  const s = k.createRadialGradient(64, 64, 8, 64, 64, 64); s.addColorStop(0, 'rgba(38,66,88,.5)'); s.addColorStop(0.55, 'rgba(38,66,88,.26)'); s.addColorStop(1, 'rgba(38,66,88,0)'); k.fillStyle = s; k.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(sz); map.colorSpace = SRGBColorSpace;
  root.add(new Mesh(mergeGeometries(arnyek), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })));
  return { csap: new Vector3(cx + 1.82, PULT + 1.1, cz + 2.4) };
}

