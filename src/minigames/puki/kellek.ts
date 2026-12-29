import { Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ETELEK, FELHOK, type Etel, type Felho } from '../../shared/etelek.ts';
import { enamel, put } from '../asztal.ts';
import { bubble } from '../premium.ts';
import { UJ_ETELEK, UJ_FELHOK, type UjEtel, type UjFelho } from './formak.ts';

const ido = { value: 0 };
/** Gomolygó anyag: a felület lassan hullámzik, a széle fényesebb, mint a napsütötte gőzé. */
function gomolyog(m: MeshStandardMaterial): MeshStandardMaterial {
  m.roughness = 0.95;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.ido = ido;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float ido;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float fazis = modelMatrix[3].x * 1.7;
        transformed += normal * (0.045 * sin(ido * 5.0 + position.x * 3.1 + position.y * 2.3 + fazis) + 0.03 * sin(ido * 7.3 - position.y * 4.7 + position.z * 3.0));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float szele = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.13 + (diffuseColor.rgb * 0.5 + 0.5) * szele * szele * szele * 0.5;`);
  };
  m.customProgramCacheKey = () => 'pukifelho';
  return m;
}

/** A buborékfelhő. Átlátszók, ezért ezek itt készülnek, vékony gyűrűkörvonallal és csillanással. */
const BUBOREK = [[-0.55, 0.35, 0.86], [0.85, 0.72, 0.55], [0.72, -0.62, 0.7], [-0.72, -1.0, 0.42], [-1.4, -0.5, 0.26], [0.05, 1.42, 0.3], [1.55, -0.02, 0.22]] as const;
const buborekok = () => {
  const egybe = (f: (r: number) => BufferGeometry[]) => mergeGeometries(BUBOREK.flatMap(([x, y, r]) => f(r).map((g) => g.translate(x, y, 0))))!;
  return {
    test: egybe((r) => [new SphereGeometry(r, 28, 20)]),
    gyuru: egybe((r) => [new TorusGeometry(r, 0.022 + 0.02 * r, 8, 44)]),
    feny: egybe((r) => [new SphereGeometry(r * 0.2, 14, 10).scale(1, 0.55, 0.3).rotateZ(0.75).translate(-r * 0.42, r * 0.48, r * 0.68), new SphereGeometry(r * 0.07, 10, 8).translate(-r * 0.62, r * 0.18, r * 0.68)]),
  };
};

/** Egy-egy fajtából ennyi látszhat egyszerre: hat játékos, a tányérok fölött öt, egy szabadon szálló és a csóvája. */
const PELDANY = 15;
/** Ezek a felhők a sütött modellből jönnek (art/labor/vacsora.py), a buborék a fenti, a többit a formak.ts számolja ki. Mind nagyjából 3 egység széles, és a körvonaláról is felismerhető. */
const SUTOTT: Partial<Record<Felho, string>> = { gomoly: 'felho_pizza', kocka: 'felho_hus', csiga: 'felho_leves', pamacs: 'felho_krumpli' };
export function felhok(root: Object3D, modell: Object3D) {
  const pool = {} as Record<Felho, Group[]>;
  const b = buborekok(), hartya = bubble('#2f8fca'), gyuru = enamel('#7cc0e6'), feny = new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.9 });
  const sutott = (e: Felho) => modell.getObjectByName(SUTOTT[e] ?? '') as Mesh | undefined, anyag = gomolyog(sutott('gomoly')!.material as MeshStandardMaterial);
  for (const e of FELHOK) {
    const halo = e === 'buborek' ? null : sutott(e)?.geometry ?? UJ_FELHOK[e as UjFelho]();
    pool[e] = Array.from({ length: PELDANY }, () => {
      const g = put(root, new Group());
      if (halo) { const m = put(g, new Mesh(halo, anyag)); m.castShadow = true; } else g.add(new Mesh(b.test, hartya), new Mesh(b.gyuru, gyuru), new Mesh(b.feny, feny));
      g.visible = false;
      return g;
    });
  }
  const kint = {} as Record<Felho, number>;
  return {
    /** Képkockánként egyszer: utána a `kell` osztja ki őket. */
    kezd(time: number) { ido.value = time; for (const e of FELHOK) { kint[e] = 0; for (const g of pool[e]) g.visible = false; } },
    /** `nyult`: ennyire nyúlik meg menet közben fölfelé. */
    kell(e: Felho, x: number, y: number, z: number, meret: number, time: number, nyult = 0): Group | null {
      if (meret <= 0.001) return null;
      const g = pool[e][kint[e]++];
      if (!g) return null;
      g.visible = true;
      g.position.set(x, y, z);
      // A külön szálló pamacsok együtt is akkorának látsszanak, mint a többi.
      if (e === 'pamacs') meret *= 1.18; else if (e === 'sziv') meret *= 1 + 0.07 * Math.max(0, Math.sin(time * 9));
      const s = 1 + nyult + 0.03 * Math.sin(time * 4.3);
      g.scale.set(meret / Math.sqrt(s), meret * s, meret / Math.sqrt(s));
      // A spirál pörög, a kockák zötyögnek, a szív dobog, a tölcsér örvénylik, a karika gurul, a többi ringatózik: a mozgás is segít.
      g.rotation.set(0, 0.26 * Math.sin(time * 1.6), 0.1 * Math.sin(time * 2.2));
      if (e === 'csiga') g.rotation.set(0, 0, time * 2.6);
      else if (e === 'kocka') g.rotation.z = 0.13 * Math.tanh(4 * Math.sin(time * 7));
      else if (e === 'tolcser') g.rotation.set(0, time * 5.5, 0.12 * Math.sin(time * 3.1));
      else if (e === 'karika') g.rotation.z = -time * 1.5;
      else if (e === 'csillag') g.rotation.z = 0.5 * Math.sin(time * 2.6);
      else if (e === 'vihar') { const r = Math.sin(time * 11) * Math.max(0, Math.sin(time * 3.3)); g.position.x += 0.07 * r * meret; g.rotation.z = 0.05 * r; }
      else if (e === 'kigyo') g.rotation.z = 0.22 * Math.sin(time * 4.4);
      return g;
    },
  };
}

/** Egy sütött darab példánya, árnyékkal. */
function darab(parent: Object3D, modell: Object3D, nev: string): Group {
  const g = put(parent, new Group()), d = modell.getObjectByName(nev);
  if (!d) throw new Error(`labor/puki.glb: hiányzik a(z) ${nev}`);
  g.add(d.clone());
  g.traverse((o) => { if (o instanceof Mesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
const ujak = new Map<Etel, BufferGeometry>();
let mazas: MeshStandardMaterial | null = null;
/** Egy étel: a sütött modellből, vagy a 2.0 újai közül. A háló minden példányban közös. */
export function etel(parent: Object3D, modell: Object3D, e: Etel): Group {
  const uj = UJ_ETELEK[e as UjEtel];
  if (!uj) return darab(parent, modell, e);
  if (!ujak.has(e)) ujak.set(e, uj());
  mazas ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const g = put(parent, new Group()), m = put(g, new Mesh(ujak.get(e)!, mazas));
  m.castShadow = m.receiveShadow = true;
  return g;
}

/** Ennyivel áll az asztal fölött a tál lapja: a játékosok feje fölött is látszik. */
export const TALP = 0.97;
/** Talpas tál fényes burával. A bura külön mozog, alatta minden étel készen vár. */
export function tanyer(root: Object3D, modell: Object3D) {
  const g = darab(root, modell, 'tanyer'), fedo = darab(g, modell, 'fedo');
  const etelek = Object.fromEntries(ETELEK.map((e) => { const f = etel(g, modell, e); f.position.y = 0.15; return [e, f]; })) as Record<Etel, Group>;
  return {
    g, fedo,
    /** `nott`: 0-1, ahogy a bura alól előbukkan. */
    mutat(e: Etel | null, nott = 1) { for (const x of ETELEK) { etelek[x].visible = x === e; etelek[x].scale.setScalar(MERET[x] * nott); } },
  };
}
/** Minden étel nagyjából akkora, mint a tál. */
const MERET: Record<Etel, number> = { pizza: 0.98, hus: 0.98, leves: 0.86, krumpli: 0.92, hal: 0.92, bab: 0.84, sajt: 0.9, tojas: 0.98, kaposzta: 0.84, virsli: 0.84, fank: 0.9, chili: 0.84 };
