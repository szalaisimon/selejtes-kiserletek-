import {
  BoxGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Shape, ShapeGeometry, SkinnedMesh, type BufferGeometry, type Object3D,
} from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { box, cap, enamel, ink, oval, put, rim, white } from '../asztal.ts';
import { lettering } from '../diszlet.ts';
import { hompolygo, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Pose } from '../view.ts';

/**
 * A döntők közös kellékei: ugyanaz a bomba, rugó, bárd, ragacs, tasak, sav, csontváz és korom mindegyikben, hogy egy játékból valónak lássanak.
 * Mindegyik induláskor készül el, a `mutat` képkockánként csak mozgatja. A helyet és az időzítést mindig a szabály állapota adja, itt csak a látvány van.
 */

/** Fakó, tiszta színek: telített csak a játékos lehet, a veszély sötét. */
export const SZIN = {
  sav: '#b4dc6c', hab: '#e8f6bd', rago: '#eaa3c6', fem: '#dbe6ec', fem2: '#93a9b8', sotet: '#1f2f3d', jel: '#f0a565', csont: '#fbf6e6', kek: '#7fb4dc', veszely: '#e2574c', sziv: '#e8546a', lang: '#ffd98a',
};

/** Áttetsző, árnyékolás nélküli jel. */
export const jel = (color: string, opacity = 1) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: DoubleSide });
/** Vízszintesen fekvő jel. */
export function fekvo(geometry: BufferGeometry, material: MeshBasicMaterial): Mesh<BufferGeometry, MeshBasicMaterial> {
  const m = new Mesh(geometry.clone().rotateX(-Math.PI / 2), material);
  m.renderOrder = 2;
  return m;
}
/** Lecsengő kilengés: 0-ról indul, túllendül, elhal. */
export const reng = (t: number, gyors = 20, hal = 7) => (t < 0 ? 0 : Math.exp(-hal * t) * Math.sin(gyors * t));
/** A kiesett a nézőhelyére fentről huppan le, összelapul és kiegyenesedik. A `kiesik` minden képkockában jelez, amíg még nincs ott. */
export function nezore() {
  const kor = COLORS.map(() => 9), ESIK = 0.34;
  return {
    kiesik(i: number) { kor[i] = 0; },
    /** Igaz, amíg még esik. */
    erkezik(i: number, node: Object3D, dt: number): boolean {
      const t = (kor[i] = Math.min(9, kor[i] + dt)), r = reng(t - ESIK, 19, 7);
      if (t < ESIK) node.position.y += 2.4 * (1 - (t / ESIK) ** 2);
      else if (t < 1.4) { node.scale.y *= 1 - 0.34 * r; node.scale.x *= 1 + 0.17 * r; node.scale.z *= 1 + 0.17 * r; }
      return t < ESIK;
    },
  };
}
/** Álló henger, mint az `asztal.ts` `cap`, de függőleges tengellyel. */
export function oszlop(parent: Object3D, color: string, x: number, y: number, z: number, r: number, h: number) { const m = cap(parent, color, x, y, z, r, h); m.rotation.x = 0; return m; }
const nyilG = new ShapeGeometry(new Shape([[-0.55, 0.85], [0.15, 0], [-0.55, -0.85], [-0.1, -0.85], [0.6, 0], [-0.1, 0.85]].map(([x, y]) => ({ x, y }) as never)));
/** Fekvő nyíl, +x felé mutat. */
export const nyil = (anyag: MeshBasicMaterial) => fekvo(nyilG, anyag);

/** Egy tárgyat végig ugyanaz a modell mutat: az `id` alapján párosítja a készletet az állapot listájával. */
export function parosit<T extends { id: number }, O extends { id: number }>(pool: O[], items: readonly T[], uj?: (o: O, it: T) => void): (T | undefined)[] {
  for (const o of pool) if (!items.some((it) => it.id === o.id)) o.id = -1;
  return pool.map((o) => {
    let it = items.find((v) => v.id === o.id);
    if (!it) { it = items.find((v) => !pool.some((q) => q.id === v.id)); if (it) { o.id = it.id; uj?.(o, it); } }
    return it;
  });
}

/** Hömpölygő savfelület buborékokkal. A `mutat` a szintjét állítja. */
export function savto(root: Object3D, w: number, d: number, color = SZIN.sav) {
  const g = new PlaneGeometry(w, d, 1, 1), c = new Color(color);
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: 4 }, () => [c.r, c.g, c.b]).flat(), 3));
  const m = hompolygo(), mesh = put(root, new Mesh(g, m));
  mesh.rotation.x = -Math.PI / 2;
  const bub = Array.from({ length: 22 }, (_, i) => ({ o: oval(root, i % 3 ? color : SZIN.hab, 0, 0, 0, 0.1), x: Math.sin(i * 12.2) * w * 0.46, z: Math.cos(i * 4.5) * d * 0.45, f: i * 0.37 }));
  for (const b of bub) b.o.castShadow = false;
  return {
    mesh,
    mutat(y: number, time: number, x = 0, z = 0) {
      mesh.position.set(x, y, z); m.uniforms.ido.value = time;
      for (const { o, x: bx, z: bz, f } of bub) {
        const u = (time * 0.7 + f) % 1;
        o.position.set(x + bx + Math.sin(f * 40 + Math.floor(time * 0.7 + f)) * 1.1, y + 0.05 + 0.1 * u, z + bz);
        o.scale.setScalar(0.26 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.001);
      }
    },
  };
}

/** Pislogó, fekete, gömbölyű bomba égő zsinórral. `r`: a teste, `robban`: a robbanás sugara. */
export function bomba(root: Object3D, r: number, robban: number) {
  const node = put(root, new Group()), test = put(node, new Group()), fekete = oval(test, '#262b38', 0, 0, 0, r), k = r / 0.55;
  fekete.material = fekete.material.clone();
  const resz = put(test, new Group()); resz.scale.setScalar(k);
  oszlop(resz, SZIN.fem2, 0, 0.55, 0, 0.2, 0.22);
  for (const o of [-1, 1]) { oval(resz, white, o * 0.2, 0.12, 0.44, 0.15, 0.17, 0.1); oval(resz, SZIN.sotet, o * 0.2, 0.1, 0.53, 0.07); }
  const zsinor = oszlop(resz, '#e9d8b0', 0, 0.86, 0, 0.055, 0.6); zsinor.rotation.z = -0.25;
  const szikra = put(resz, new Group(), 0.12, 1.15, 0);
  for (let i = 0; i < 4; i++) { const s = new Mesh(new BoxGeometry(0.1, 0.62, 0.1), new MeshBasicMaterial({ color: i % 2 ? '#ffe9a0' : '#ff9a4a', toneMapped: false })); s.rotation.z = i * Math.PI / 4; szikra.add(s); }
  const gyuru = fekvo(new RingGeometry(robban - 0.16, robban, 48), jel(SZIN.veszely, 0.9)), telik = fekvo(new CircleGeometry(robban - 0.16, 48), jel(SZIN.veszely, 0.28));
  root.add(gyuru, telik);
  return {
    id: -1, node, test, gyuru, telik,
    /** `ido`: a zsinórból hátralévő rész, 1 - 0. `eses`: még a levegőben, az érkezésig 0 - 1; földön 1. A földi jel a `talaj` magasságában fekszik. */
    mutat(van: boolean, x = 0, y = 0, z = 0, ido = 1, time = 0, talaj = y, eses = 1) {
      node.visible = gyuru.visible = telik.visible = van;
      if (!van) return;
      const veg = 1 - clamp01(ido), duzzad = eses < 1 ? 0 : veg * veg * 0.32 + 0.1 * veg * Math.sin(time * (14 + 30 * veg));
      node.position.set(x, y + r, z); node.scale.setScalar(1.2 * (1 + duzzad));
      fekete.material.emissive.setRGB(eses < 1 ? 0 : 0.9 * clamp01(Math.sin(time * (9 + 26 * veg)) * veg * 1.6), 0, 0);
      const h = 0.15 + 0.85 * (1 - veg);
      zsinor.scale.y = 0.6 * h; zsinor.position.y = 0.62 + 0.28 * h;
      szikra.position.set(0.03 + 0.12 * (1 - veg), 0.68 + 0.56 * (1 - veg), 0); szikra.rotation.z = time * 9; szikra.scale.setScalar(0.7 + 0.45 * Math.abs(Math.sin(time * 31)));
      gyuru.position.set(x, talaj + 0.06, z); telik.position.set(x, talaj + 0.05, z);
      gyuru.scale.setScalar(1.5 - 0.5 * smooth(eses)); gyuru.material.opacity = 0.25 + 0.65 * eses;
      // A kitöltött kör a zsinórral együtt nő: mire a gyűrűig ér, robban.
      telik.scale.setScalar(eses < 1 ? 0.12 + 0.12 * eses : 0.24 + 0.76 * veg);
    },
  };
}

/** Kék fedelű rugó. `k`: ennyi mp múlva lő ki, utána negatív. `jelzes`: ennyivel előbb jelenik meg. */
export function rugo(root: Object3D, r: number, jelzes: number) {
  const node = put(root, new Group()), fedel = put(node, new Group());
  oszlop(fedel, SZIN.kek, 0, 0.06, 0, r, 0.16); oszlop(fedel, white, 0, 0.15, 0, r * 0.8, 0.06);
  for (const z of [-0.28, 0.28]) { const n = nyil(jel('#3d7fb0', 1)); n.scale.setScalar(0.62); n.rotation.y = Math.PI / 2; n.position.set(0, 0.2, z); fedel.add(n); }
  const spiral = put(node, new Group());
  for (let i = 0; i < 5; i++) rim(spiral, SZIN.fem2, 0, i * 0.2 + 0.1, 0, r * 0.62, 0.09).rotation.x = Math.PI / 2;
  return {
    id: -1, node,
    mutat(van: boolean, x = 0, y = 0, z = 0, k = 1) {
      node.visible = van;
      if (!van) return;
      const jon = clamp01((jelzes - k) / 0.2), rug = [1.5, 1, 0.5].reduce((m, at) => m + reng(at - k, 44, 9), 0), ki = k <= 0 ? smooth(-k / 0.07) * (1 - smooth((-k - 0.2) / 0.45)) : 0;
      node.position.set(x, y, z); node.scale.setScalar(Math.max(0.001, jon));
      fedel.position.y = 0.16 * Math.abs(rug) + ki * 1.9 + (k <= 0 ? 0.25 * reng(-k - 0.07, 38, 8) : 0); fedel.rotation.z = rug * 0.16;
      spiral.visible = fedel.position.y > 0.05; spiral.scale.y = Math.max(0.05, fedel.position.y);
    },
  };
}

/** Lengő bárd: a nyél a felfüggesztésénél forog (z tengely). `hossz`: a tengelytől az éléig. Sötét fej, világos él, az íve előre látszik. */
export function bard(root: Object3D, hossz: number, szeles = 1.7) {
  const node = put(root, new Group()), inga = put(node, new Group());
  rim(node, SZIN.fem2, 0, 0, 0, 0.34, 0.12); oval(node, SZIN.sotet, 0, 0, 0, 0.24);
  oszlop(inga, '#d9b88d', 0, -(hossz - 1) / 2, 0, 0.13, hossz - 1);
  const s = new Shape(), w = szeles / 2;
  s.moveTo(-w * 0.35, 1.15); s.lineTo(w * 0.35, 1.15); s.quadraticCurveTo(w * 0.45, 0.75, w, 0.45); s.quadraticCurveTo(0, -0.28, -w, 0.45); s.quadraticCurveTo(-w * 0.45, 0.75, -w * 0.35, 1.15);
  const feny = new Shape(); feny.moveTo(w, 0.45); feny.quadraticCurveTo(0, -0.28, -w, 0.45); feny.quadraticCurveTo(0, 0.06, w, 0.45);
  const lemez = put(inga, new Mesh(new ShapeGeometry(s, 16), enamel(SZIN.sotet).clone()), 0, -hossz, 0.05);
  (lemez.material as ReturnType<typeof enamel>).side = DoubleSide; lemez.castShadow = true;
  put(inga, new Mesh(new ShapeGeometry(feny, 16), new MeshBasicMaterial({ color: '#f4fbff', side: DoubleSide, toneMapped: false })), 0, -hossz, 0.07);
  box(inga, SZIN.sotet, 0, -hossz + 1.05, 0, w * 0.8, 0.3, 0.34, 0.08);
  return { id: -1, node, inga, mutat(van: boolean, x = 0, y = 0, z = 0, szog = 0) { node.visible = van; if (van) { node.position.set(x, y, z); inga.rotation.z = szog; } } };
}

/** Rágótócsa. `kor`: mióta van a földön (mp), `el`: mennyi marad belőle, 0-1. */
export function ragacs(root: Object3D, r: number) {
  const node = put(root, new Group()), anyag = zsele(SZIN.rago, { atlatszo: 0.96, buborek: 1.1 }), g = new CylinderGeometry(1, 1, 1, 28);
  for (const [x, z, q] of [[0, 0, 1], [0.62, 0.42, 0.62], [-0.66, 0.3, 0.6], [0.2, -0.66, 0.66], [-0.42, -0.5, 0.55]]) { const m = put(node, new Mesh(g, anyag), x * r * 0.75, 0.06, z * r * 0.75); m.scale.set(q * r * 0.72, 0.12, q * r * 0.72); }
  return {
    id: -1, node,
    mutat(van: boolean, x = 0, y = 0, z = 0, kor = 9, el = 1) {
      node.visible = van;
      if (!van) return;
      const terul = 1 - Math.exp(-14 * kor) + 0.12 * reng(kor, 22, 6);
      node.position.set(x, y, z); node.scale.set(terul * el, Math.max(0.02, el * (1 + 1.6 * Math.exp(-9 * kor))), terul * el);
    },
  };
}

/** Életet adó tasak, alatta lüktető gyűrűvel. */
export function tasak(root: Object3D) {
  const node = put(root, new Group()), g = put(node, new Group(), 0, 0.75, 0), gyuru = fekvo(new RingGeometry(0.95, 1.2, 36), jel(SZIN.sziv, 0.9));
  box(g, white, 0, 0, 0, 1.15, 1.35, 0.55, 0.22); box(g, SZIN.sziv, 0, 0, 0.27, 0.78, 0.26, 0.08, 0.03); box(g, SZIN.sziv, 0, 0, 0.27, 0.26, 0.78, 0.08, 0.03); rim(g, SZIN.fem2, 0, 0.78, 0, 0.17, 0.05);
  root.add(gyuru);
  return {
    node, gyuru,
    mutat(van: boolean, x = 0, y = 0, z = 0, time = 0, talaj = y) {
      node.visible = gyuru.visible = van;
      if (!van) return;
      node.position.set(x, y, z); g.rotation.set(-0.35, 0.5 * Math.sin(time * 2.4), 0.12 * Math.sin(time * 5)); g.position.y = 0.95 + 0.18 * Math.abs(Math.sin(time * 5));
      gyuru.position.set(x, talaj + 0.07, z); gyuru.scale.setScalar(1 + 0.16 * Math.sin(time * 9) + (y - talaj) * 0.08);
    },
  };
}

/** Csontváz: koponya, bordák, két integető kar. A nyakában a gazdája színe. */
export function csontvaz(root: Object3D, color: string) {
  const node = put(root, new Group()), kar: Group[] = [], fej = put(node, new Group(), 0, 1.95, 0);
  oval(fej, SZIN.csont, 0, 0, 0, 0.62, 0.6, 0.56);
  const all = box(fej, SZIN.csont, 0, -0.52, 0.1, 0.62, 0.34, 0.5, 0.12);
  for (const o of [-1, 1]) { oval(fej, SZIN.sotet, o * 0.24, 0.02, 0.45, 0.19, 0.22, 0.14); oval(fej, SZIN.sav, o * 0.24, 0.02, 0.58, 0.07); }
  for (let i = -1; i <= 1; i++) box(all, SZIN.sotet, i * 0.15, 0.02, 0.24, 0.04, 0.24, 0.06, 0.01);
  rim(node, color, 0, 1.2, 0, 0.42, 0.13).rotation.x = Math.PI / 2;
  oszlop(node, SZIN.csont, 0, 0.55, 0, 0.11, 1.5);
  for (let i = 0; i < 3; i++) { const b = rim(node, SZIN.csont, 0, 0.85 - i * 0.3, 0, 0.46 - i * 0.06, 0.075); b.rotation.x = Math.PI / 2; b.scale.y = 0.7; }
  for (const o of [-1, 1]) {
    const k = put(node, new Group(), o * 0.5, 0.98, 0), also = put(k, new Group(), 0, 0.86, 0);
    oszlop(k, SZIN.csont, 0, 0.42, 0, 0.09, 0.85); oval(k, SZIN.csont, 0, 0.86, 0, 0.14); oszlop(also, SZIN.csont, 0, 0.36, 0, 0.08, 0.72);
    for (let u = -1; u <= 1; u++) box(also, SZIN.csont, u * 0.13, 0.86, 0, 0.09, 0.34, 0.09, 0.04).rotation.z = -u * 0.35;
    k.userData.also = also; kar.push(k);
  }
  node.visible = false;
  return {
    node, fej, all, kar,
    /** Integet: `ota` mp a baj óta. */
    integet(ota: number) {
      node.rotation.z = 0.16 * Math.sin(ota * 11); all.position.y = -0.52 - 0.13 * Math.abs(Math.sin(ota * 19));
      kar.forEach((k, m) => { const o = m ? 1 : -1; k.rotation.z = -o * (0.55 + 0.35 * Math.sin(ota * 17)); (k.userData.also as Group).rotation.z = o * (0.35 + 0.6 * Math.sin(ota * 17 + 1)); });
    },
  };
}

/** Bevonat a figurákra: a saját hálójuk még egyszer, a megadott színnel. Korom (két pislogó szemmel), jég vagy más. `pitch`: a kamera dőlése. */
export function bevonat(root: Object3D, color: string, pitch: number, szemmel = true) {
  const tag = COLORS.map(() => ({
    anyag: new MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), halo: [] as Object3D[], szem: put(root, new Group()),
  }));
  for (const { szem } of tag) {
    for (const o of [-1, 1]) { oval(szem, white, o * 0.27, 0, 0, 0.25, 0.28, 0.12); oval(szem, SZIN.sotet, o * 0.27, -0.02, 0.1, 0.1); }
    szem.rotation.x = -pitch * Math.PI / 180; szem.visible = false;
  }
  let kesz = false;
  return {
    /** Képkockánként, minden helyre. `ero`: 0 semmi, 1 teljesen fedi. `y`: a figura talpa a világban. */
    mutat(poses: readonly Pose[], i: number, ero: number, ota = 0, y = 0) {
      if (!kesz) {
        kesz = true; // A figurák csak az első képkockán érhetők el.
        poses.forEach((p, n) => p.node.traverse((o) => {
          if (!(o instanceof SkinnedMesh) || !tag[n]) return;
          const m = new SkinnedMesh(o.geometry, tag[n].anyag);
          m.bind(o.skeleton, o.bindMatrix); m.frustumCulled = false; m.renderOrder = 3; m.visible = false;
          tag[n].halo.push(m); root.add(m);
        }));
      }
      const t = tag[i];
      t.anyag.opacity = 0.93 * ero;
      for (const h of t.halo) h.visible = ero > 0.02;
      t.szem.visible = szemmel && ero > 0.6;
      if (t.szem.visible) { t.szem.position.set(poses[i].x, y + 1.35, poses[i].z + 0.75); t.szem.scale.y = (ota * 2.3) % 1 > 0.84 ? 0.12 : 1; }
    },
  };
}
/** Palacsinta: ennyi mp-ig lapos, utána rugózva feláll. A `scale` szorzói. */
export function lapul(ota: number, lapos = 0.85): { x: number; y: number } {
  const v = ota < 0.07 ? ota / 0.07 : ota < lapos ? 1 : Math.exp(-9 * (ota - lapos)) * Math.cos(24 * (ota - lapos));
  return { x: 1 + 0.6 * v, y: Math.max(0.09, 1 - 0.9 * v) };
}

/**
 * A döntő névtáblája: fehér zománc, sötét betűkkel, világítás nélkül. Szándékosan nem ír ki utasítást: a teendőt a bemelegítés mondja el
 * (`bemutato.ts`), utána a veszélyt a forma, a mozgás és a hang jelzi.
 */
export function nevtabla(root: Object3D, nev: string, x: number, y: number, z: number, w: number, h: number, pitch = 0) {
  const node = put(root, new Group(), x, y, z);
  node.rotation.x = -pitch * Math.PI / 180;
  box(node, ink, 0, 0, -0.17, w + 0.24, h + 0.24, 0.32, 0.15); box(node, white, 0, 0, 0, w, h, 0.14, 0.08);
  void lettering(nev, h * 0.92, ink).then((szo) => { szo.scale.x = Math.min(1, w * 0.92 / szo.geometry.parameters.width); szo.position.set(0, -0.02, 0.09); node.add(szo); });
  return node;
}
