import {
  BackSide, BufferAttribute, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
  type BufferGeometry, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Zapor } from '../../minigames/formak.ts';
import type { Shot } from '../../minigames/view.ts';
import type { RoomEvent } from '../../shared/palya.ts';
import type { Seat } from '../palya.ts';

/**
 * A belső szobák közös alapja. Minden darab csúcsszínes és összeolvasztott, egyetlen saját zománcanyaggal: nem kell hozzá fényforrás,
 * ezért gyenge gépen is ugyanígy néz ki, és egy egész fal egyetlen rajzolás.
 */

/** Ennyi mezeje lehet egy szobának, az agy céljával együtt. */
export const LEGTOBB = 7;

/** Amit a szoba egy képkockához megkap. Egyetlen példány van belőle, képkockánként átíródik. */
export interface Allas {
  /** Hány mező van a szobában (az agyban a céllal együtt). */
  n: number; time: number; dt: number;
  /** Mennyire van lenyomva az egyes mezőkön álló tárgy. */
  dips: Float32Array;
  seats: Seat[]; turn: number;
  /** A szoba eseménye, a kora, és hogy hányadik mezőről hányadikra visz. */
  event: RoomEvent | null; t: number; from: number; to: number; ofrom: number; oto: number;
  /** Most kezdődött el, illetve most ért ide az óra: a hangos pillanatokhoz. */
  most(mp: number): boolean;
  csepp: Zapor;
  /** A csökkentett mozgást kérőknél nincs pörgés. */
  nyugodt: boolean;
}
/** Egy szoba: saját tér, saját út, saját esemény. Minden hely a szoba saját terében értendő. */
export interface Szoba {
  readonly root: Group;
  readonly shot: Shot;
  /** Ez fröccsen a lépések alól. */
  readonly csepp: string;
  /** Hányad részben kövesse a kamera a soron lévőt. */
  readonly koveto: { x: number; y: number };
  /** Hová lép a bábu a `k`. mezőn. -1 a bejárat, `n` a kijárat; törtszámnál a kettő között. */
  hely(k: number, n: number, out: Vector3): Vector3;
  update(a: Allas): void;
}

const m1 = new Matrix4(), q1 = new Quaternion(), e1 = new Euler(), p1 = new Vector3(), s1 = new Vector3(), c1 = new Color();
export const GOMB = new SphereGeometry(1, 24, 16), GOLYO = new SphereGeometry(1, 14, 10), HENGER = new CylinderGeometry(1, 1, 1, 28), KARIKA = new TorusGeometry(1, 0.22, 10, 36), KAPSZULA = new CapsuleGeometry(1, 1, 6, 16);
export const doboz = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const karika = (r: number, t: number) => new TorusGeometry(r, t, 10, 40);
/** Puha cső a megadott pontokon át. */
export const cso = (pontok: readonly (readonly [number, number, number])[], r: number, zart = false, db = 80) => new TubeGeometry(new CatmullRomCurve3(pontok.map((p) => new Vector3(...p)), zart), db, r, 10, zart);

/** Darabokból egyetlen, csúcsszínes háló. */
export class Halom {
  private readonly lista: BufferGeometry[] = [];
  /** `elo`: ennyit mozdul a felülete a szoba lélegzésével. */
  tesz(g: BufferGeometry, color: string, hely: readonly [number, number, number] = [0, 0, 0], meret: number | readonly [number, number, number] = 1, forgas: readonly [number, number, number] = [0, 0, 0], elo = 0): this {
    const c = g.clone(), n = c.getAttribute('position').count, szin = new Float32Array(n * 3);
    typeof meret === 'number' ? s1.setScalar(meret) : s1.set(...meret);
    c.applyMatrix4(m1.compose(p1.set(...hely), q1.setFromEuler(e1.set(...forgas)), s1));
    c1.set(color);
    for (let i = 0; i < n; i++) szin.set([c1.r, c1.g, c1.b], i * 3);
    for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal') c.deleteAttribute(name);
    c.setAttribute('color', new BufferAttribute(szin, 3));
    c.setAttribute('elo', new BufferAttribute(new Float32Array(n).fill(elo), 1));
    if (!c.index) c.setIndex(Array.from({ length: n }, (_, i) => i));
    c.clearGroups();
    this.lista.push(c);
    return this;
  }
  kesz(parent: Object3D, anyag: ShaderMaterial, x = 0, y = 0, z = 0): Mesh<BufferGeometry, ShaderMaterial> {
    const m = new Mesh(mergeGeometries(this.lista), anyag);
    for (const g of this.lista) g.dispose();
    m.position.set(x, y, z); parent.add(m);
    return m;
  }
}

/** Merről süt a lámpa, ugyanonnan, ahonnan a többi játékban. */
export const LAMPA = 'normalize((viewMatrix * vec4(-0.36, 0.86, 0.38, 0.0)).xyz)';
/** Fényes, csúcsszínes zománc. A `kod` a távoli részeket a háttér színébe mossa, hogy a bábuk elváljanak tőle. */
export function zomanc(ido: { value: number }, kod = '#ffffff', tol = 60, ig = 90): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ido, kod: { value: new Color(kod) }, kodtav: { value: [tol, ig] }, lok: { value: 0 } }, vertexColors: true, toneMapped: false,
    vertexShader: /* glsl */`attribute float elo; varying vec3 vN, vP, vC; varying float vUp; uniform float ido, lok;
      void main() {
        vec3 p = position + normal * elo * (sin(ido * 1.35 + position.x * 0.33 + position.y * 0.5) * 0.6 + lok);
        vC = color; vN = normalMatrix * normal; vUp = normalize(mat3(modelMatrix) * normal).y;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`varying vec3 vN, vP, vC; varying float vUp; uniform vec3 kod; uniform vec2 kodtav;
      void main() {
        vec3 N = normalize(vN), V = normalize(-vP), L = ${LAMPA}, H = normalize(L + V);
        float d = dot(N, L) * 0.5 + 0.5, f = 1.0 - max(0.0, dot(N, V)), h = max(0.0, dot(N, H));
        vec3 c = vC * mix(vec3(0.42, 0.36, 0.47), vec3(1.07, 1.03, 0.98), smoothstep(0.02, 0.86, d));
        c += vC * (0.10 * max(0.0, -vUp) + 0.20 * f * f * f) * vec3(0.85, 0.95, 1.1);
        c += 0.55 * smoothstep(0.35, 0.75, pow(h, 80.0)) + 0.07 * pow(h, 9.0);
        c = mix(c, kod, smoothstep(kodtav.x, kodtav.y, -vP.z));
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
/** A szoba háttere: egy nagy gömb belseje, lentről fölfelé halványuló színnel. */
export function egbolt(parent: Object3D, lent: string, fent: string): void {
  const m = new Mesh(new SphereGeometry(48, 24, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, toneMapped: false, uniforms: { lent: { value: new Color(lent) }, fent: { value: new Color(fent) } },
    vertexShader: 'varying float vY; void main(){ vY = position.y / 48.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vY; uniform vec3 lent, fent; void main(){ gl_FragColor = vec4(mix(lent, fent, smoothstep(-0.45, 0.35, vY)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  m.renderOrder = -1;
  parent.add(m);
}

/** Rugalmas mozgás 0-ról 1-re: a végén kicsit túllendül. */
export const ruganyos = (u: number) => { const t = Math.max(0, Math.min(1, u)), k = 1.9; return 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; };
export const szakasz = (t: number, tol: number, ig: number) => Math.max(0, Math.min(1, (t - tol) / (ig - tol)));
export const kever = (a: number, b: number, u: number) => a + (b - a) * u;
