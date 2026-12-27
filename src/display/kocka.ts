import { Quaternion, Vector3 } from 'three';

/** A kocka fél éle. */
export const HALF = 1.05;
/** Ennyi képkocka egy dobás, 60 képkocka/mp-cel: ennyi idő után biztosan áll. */
export const FRAMES = 102;
/** Melyik oldalán hány pötty van: a szemköztiek összege hét. */
export const FACES: readonly { value: number; axis: Vector3 }[] = [
  { value: 1, axis: new Vector3(0, 1, 0) }, { value: 6, axis: new Vector3(0, -1, 0) }, { value: 3, axis: new Vector3(1, 0, 0) }, { value: 4, axis: new Vector3(-1, 0, 0) }, { value: 2, axis: new Vector3(0, 0, 1) }, { value: 5, axis: new Vector3(0, 0, -1) },
];
/** Hol gurulhat: a közepe és a fele. `y`: az asztal lapja. */
export interface Tray { x: number; y: number; z: number; hw: number; hd: number }
/** Egy kész dobás, képkockánként x, y, z és a forgás négy száma. `hits`: ezeken a képkockákon koppant. */
export interface Throw { frames: Float32Array; hits: number[]; x: number; z: number }

const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z).multiplyScalar(HALF))));
const SUB = 4, DT = 1 / 60 / SUB, G = 70, BOUNCE = 0.38, GRIP = 0.45, INERTIA = HALF * HALF * 2 / 3;
const NORMALS = [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];

/**
 * Valódi merevtest-szimuláció: a kocka sarkai az asztalnak és a tálca láthatatlan peremének ütköznek, a már kint lévő kockákról lepattan.
 * A számot a szerver dönti el, ezért előbb lefut az egész dobás, és a kockát úgy festjük meg, hogy a kívánt szám essen felülre.
 */
export function throwDie(value: number, tray: Tray, others: readonly { x: number; z: number }[], random: () => number): Throw {
  let best: Throw | null = null, clear = -Infinity;
  for (let tries = 0; tries < 24; tries++) {
    const t = simulate(value, tray, others, random), gap = Math.min(Infinity, ...others.map((o) => Math.hypot(o.x - t.x, o.z - t.z)));
    if (gap > clear || !best) { best = t; clear = gap; }
    if (gap > HALF * 2.9) break;
  }
  return best!;
}

function simulate(value: number, tray: Tray, others: readonly { x: number; z: number }[], random: () => number): Throw {
  const r = (a: number, b: number) => a + (b - a) * random();
  const p = new Vector3(r(-0.7, 0.7) * tray.hw, r(6, 9), tray.hd + r(1, 3)), v = new Vector3(r(-9, 9), r(-4, 5), r(-26, -14)), w = new Vector3(r(-16, 16), r(-8, 8), r(-16, 16)), q = new Quaternion().setFromAxisAngle(new Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize(), r(0, 6));
  const frames = new Float32Array(FRAMES * 7), hits: number[] = [], arm = new Vector3(), at = new Vector3(), push = new Vector3(), spin = new Quaternion(), track: { p: Vector3; q: Quaternion }[] = [];
  let quiet = 0;
  for (let f = 0; f < FRAMES; f++) {
    let bang = 0;
    for (let s = 0; s < SUB; s++) {
      v.y -= G * DT;
      p.addScaledVector(v, DT);
      spin.set(w.x * DT / 2, w.y * DT / 2, w.z * DT / 2, 0).multiply(q);
      q.set(q.x + spin.x, q.y + spin.y, q.z + spin.z, q.w + spin.w).normalize();
      // A padló, és a négy perem. Az elülső perem csak azután zár, hogy a kocka már beért.
      for (const n of NORMALS) {
        const edge = n.y ? 0 : n.x ? -tray.hw : n.z > 0 ? -tray.hd : p.z > tray.hd - HALF && v.z < 0 ? -Infinity : -tray.hd;
        let deep = 0;
        for (const c of CORNERS) {
          arm.copy(c).applyQuaternion(q);
          const d = at.copy(p).add(arm).dot(n) - edge;
          if (d >= 0) continue;
          deep = Math.min(deep, d);
          const speed = push.copy(w).cross(arm).add(v), into = speed.dot(n);
          if (into >= 0) continue;
          const lever = arm.clone().cross(n), jn = -(1 + (into < -3 ? BOUNCE : 0)) * into / (1 + lever.lengthSq() / INERTIA), slide = speed.addScaledVector(n, -into), fast = slide.length();
          bang = Math.max(bang, -into);
          const kick = n.clone().multiplyScalar(jn);
          if (fast > 1e-4) { slide.divideScalar(fast); const across = arm.clone().cross(slide); kick.addScaledVector(slide, -Math.min(GRIP * jn, fast / (1 + across.lengthSq() / INERTIA))); }
          v.add(kick);
          w.addScaledVector(arm.clone().cross(kick), 1 / INERTIA);
        }
        p.addScaledVector(n, -deep * 0.6);
      }
      for (const o of others) {
        const dx = p.x - (o.x - tray.x), dz = p.z - (o.z - tray.z), d = Math.hypot(dx, dz) || 1, near = HALF * 2.5;
        if (d >= near || p.y > HALF * 3) continue;
        const into = (v.x * dx + v.z * dz) / d;
        p.x += dx / d * (near - d) * 0.3; p.z += dz / d * (near - d) * 0.3;
        if (into < 0) { v.x -= 1.4 * into * dx / d; v.z -= 1.4 * into * dz / d; bang = Math.max(bang, -into); }
      }
      const calm = p.y < HALF * 1.6 ? 0.985 : 0.9995;
      w.multiplyScalar(calm); v.x *= p.y < HALF * 1.6 ? 0.99 : 1; v.z *= p.y < HALF * 1.6 ? 0.99 : 1;
    }
    if (bang > 6 && f - quiet > 4) { hits.push(f); quiet = f; }
    track.push({ p: p.clone(), q: q.clone() });
  }
  // Melyik oldala van felül a végén: onnan nézve festjük meg. Az utolsó képkockákban teljesen kisimul.
  const local = new Vector3(0, 1, 0).applyQuaternion(q.clone().invert()), top = FACES.map((x) => x.axis).reduce((a, b) => (b.dot(local) > a.dot(local) ? b : a));
  const flat = new Quaternion().setFromUnitVectors(top.clone().applyQuaternion(q), new Vector3(0, 1, 0)).multiply(q), paint = new Quaternion().setFromUnitVectors(FACES.find((x) => x.value === value)!.axis, top);
  track.forEach((k, f) => {
    const t = Math.max(0, (f - (FRAMES - 22)) / 21), s = t * t * (3 - 2 * t);
    k.q.slerp(flat, s).multiply(paint);
    k.p.y += (HALF - k.p.y) * s;
    frames.set([k.p.x + tray.x, k.p.y + tray.y, k.p.z + tray.z, k.q.x, k.q.y, k.q.z, k.q.w], f * 7);
  });
  return { frames, hits, x: p.x + tray.x, z: p.z + tray.z };
}
