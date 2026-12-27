import type { Actor } from './actor.ts';

/** A lökés mindig ugyanakkora, így kiszámítható: nem függ attól, mekkora lendülettel érkezett a támadó. */
export const SHOVE = {
  speed: 15, lift: 5, stun: 0.35,
  /** Ennyivel messzebbről is talál, mint ahol a testek összeérnek. */
  reach: 0.3,
  /** Becsapódáskor mindketten ennyi időre megállnak: ettől van súlya az ütésnek. */
  freeze: 0.07,
  /** A kábulás után ennyi ideig nem lökhető újra. */
  guard: 0.3,
};
const CLASH = { speed: 9, lift: 3, stun: 0.15 };
/** Az átfedés ekkora része szűnik meg lépésenként: puha testek, nem biliárdgolyók. */
const SOFTNESS = 0.5;
const STOMP_BOUNCE = 9;
const STOMP_STUN = 0.5;
/** Ha a felső magától nem halad legalább ennyivel, oldalra pattan, különben örökké az alsó fején ugrálna. */
const STOMP_SIDE = 5;

/** `push`: csak tolja (számít, ki tolta le, de nem találat). `shove`: lökés. `clash`: két lökés egymásnak. */
export type Contact = { type: 'push' | 'shove' | 'clash' | 'stomp'; by: number; on: number };

/** Játékosok ütközése: tolakodás, lökés, átugrás és fejre ugrás. */
export function collideActors(actors: readonly Actor[], active: (i: number) => boolean = () => true): Contact[] {
  const out: Contact[] = [];
  for (let i = 0; i < actors.length; i++) {
    for (let j = i + 1; j < actors.length; j++) {
      if (!active(i) || !active(j)) continue;
      const a = actors[i], b = actors[j];
      const touch = a.radius + b.radius;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= touch + (a.dashing || b.dashing ? SHOVE.reach : 0)) continue;
      if (a.y >= b.y + b.height || b.y >= a.y + a.height) continue; // Átugrotta.

      // Pontosan egymáson állva is legyen egy érvényes irány.
      const nx = d > 1e-9 ? dx / d : 1, nz = d > 1e-9 ? dz / d : 0;
      const [top, low, topI, lowI, side] = a.y > b.y ? [a, b, i, j, -1] : [b, a, j, i, 1];
      if (d < touch && top.vy < 0 && top.y > low.y + low.height * 0.55) {
        top.y = low.y + low.height;
        top.vy = STOMP_BOUNCE;
        top.grounded = false;
        if (top.speed < STOMP_SIDE) { top.vx = nx * side * STOMP_SIDE; top.vz = nz * side * STOMP_SIDE; }
        if (low.guard > 0) continue; // Láncban nem lehet kábítani.
        low.stun = Math.max(low.stun, STOMP_STUN);
        low.guard = STOMP_STUN + SHOVE.guard;
        out.push({ type: 'stomp', by: topI, on: lowI });
        continue;
      }
      const ab = shoves(a, b, nx, nz), ba = shoves(b, a, -nx, -nz);
      // Becsapódáskor pont összeérnek, nem lógnak egymásba: a mozgásban lévő támadót tesszük vissza.
      const back = Math.max(0, touch - d);
      if (ab && ba) {
        a.x -= nx * back / 2; a.z -= nz * back / 2;
        b.x += nx * back / 2; b.z += nz * back / 2;
        for (const [who, s] of [[a, -1], [b, 1]] as const) {
          who.knock(nx * s * CLASH.speed / who.mass, CLASH.lift, nz * s * CLASH.speed / who.mass, CLASH.stun, SHOVE.guard, SHOVE.freeze);
        }
        out.push({ type: 'clash', by: i, on: j });
        continue;
      }
      if (ab) { a.x -= nx * back; a.z -= nz * back; shove(a, b, nx, nz); out.push({ type: 'shove', by: i, on: j }); continue; }
      if (ba) { b.x += nx * back; b.z += nz * back; shove(b, a, -nx, -nz); out.push({ type: 'shove', by: j, on: i }); continue; }
      if (d >= touch) continue;

      const total = a.mass + b.mass, shareA = b.mass / total, shareB = a.mass / total;
      const fix = (touch - d) * (d > 1e-9 ? SOFTNESS : 1);
      a.x -= nx * fix * shareA; a.z -= nz * fix * shareA;
      b.x += nx * fix * shareB; b.z += nz * fix * shareB;
      const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz, closing = va - vb;
      if (closing <= 0) continue;
      // Rugalmatlan: nem pattannak szét, hanem együtt mozognak tovább, a nehezebb tolja a könnyebbet.
      a.vx -= nx * closing * shareA; a.vz -= nz * closing * shareA;
      b.vx += nx * closing * shareB; b.vz += nz * closing * shareB;
      if (Math.abs(va) > 2 || Math.abs(vb) > 2) out.push(Math.abs(va) >= Math.abs(vb) ? { type: 'push', by: i, on: j } : { type: 'push', by: j, on: i });
    }
  }
  return out;
}

/** Éppen lök, a másik előtte van, és nincs védve. */
function shoves(by: Actor, on: Actor, nx: number, nz: number): boolean {
  return by.dashing && on.guard <= 0 && Math.sin(by.angle) * nx + Math.cos(by.angle) * nz > 0.35;
}

function shove(by: Actor, on: Actor, nx: number, nz: number): void {
  // Főleg arra repül, amerre a támadó célzott, nem oldalra, ha kicsit mellé talált.
  let x = Math.sin(by.angle) * 0.7 + nx * 0.3, z = Math.cos(by.angle) * 0.7 + nz * 0.3;
  const power = (SHOVE.speed * by.mods.dash * Math.sqrt(by.mass)) / on.mass / Math.hypot(x, z);
  x *= power; z *= power;
  on.angle = Math.atan2(-x, -z); // Hátrafelé repül, a támadóval szemben.
  on.knock(x, SHOVE.lift, z, SHOVE.stun, SHOVE.guard, SHOVE.freeze);
  by.stopDash(SHOVE.freeze);
}
