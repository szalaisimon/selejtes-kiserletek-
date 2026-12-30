import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, type Color, type MeshStandardMaterial } from 'three';
import { backdrop, parts } from '../diszlet.ts';
import { Kedv, Rugo } from '../formak.ts';
import { roundCatcher } from '../korong/view.ts';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { gepszem, nevtabla, type Arckifejezes } from '../nevtabla.ts';
import { PROGRAMOK, RADIUS, SCALE, TABLE_Y, TOP, type KarState } from './state.ts';

const ARCOK: Arckifejezes[] = [{ nyit: 0.8, szemold: 0, gyors: 0 }, { nyit: 1.2, szemold: 0.35, gyors: 8 }, { nyit: 0.95, szemold: -0.35, gyors: 2 }, { nyit: 0.42, szemold: 0.05, gyors: 0 }];
/** Ennyi radián hosszú csíkot húz maga után. */
const TAIL = 1.9;
/** A kar mögött halványuló csíkok: 0 szögnél a kar +z felé áll, a csík -x felől követi. */
function tail(): Mesh<BufferGeometry, MeshBasicMaterial> {
  const at: number[] = [], rgba: number[] = [], index: number[] = [], N = 40;
  for (const [from, to] of [[1.75, 2.45], [2.7, 3.75], [4.0, 5.5]]) {
    const base = at.length / 3, mid = (from + to) / 2;
    for (let i = 0; i <= N; i++) {
      const g = i / N, half = (to - from) / 2 * (1 - 0.6 * g), a = g * TAIL;
      for (const r of [mid - half, mid + half]) { at.push(-Math.sin(a) * r, 0, Math.cos(a) * r); rgba.push(1, 1, 1, (1 - g) ** 1.2); }
      if (i < N) index.push(base + 2 * i, base + 2 * i + 1, base + 2 * i + 2, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(at, 3));
  geo.setAttribute('color', new Float32BufferAttribute(rgba, 4));
  geo.setIndex(index);
  const m = new Mesh(geo, new MeshBasicMaterial({ color: '#3f9bd8', vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }));
  m.position.y = 0.02;
  m.renderOrder = 1;
  return m;
}

export async function loadKar(load: Load): Promise<View<KarState>> {
  const shot: Shot = { x: 0, y: 0.75 * SCALE, z: 0, width: 19.4 * SCALE, height: 12.7 * SCALE, pitch: 30, yaw: -32, fov: 24, tavol: 1.15 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('kar', shot), load('labor/kar')]);
  const { kar, lampa, iranytu, szint, cel, 'gomb-fordulat': gomb } = parts(model, 'kar', 'lampa', 'iranytu', 'szint', 'cel', 'gomb-fordulat');
  // A gép és a kar nagyobb, de a kar vastagsága és magassága marad, különben nem lehetne átugrani.
  model.scale.setScalar(SCALE);
  kar.scale.y = 1 / SCALE;
  const streak = tail();
  kar.add(streak);
  // A tányéron és a gép két oldalán az asztalon.
  root.add(back, model, roundCatcher(RADIUS, 0, 0), ...[-1, 1].flatMap((s) => [-3.4, -0.4, 2.6].map((z) => roundCatcher(1.7 * SCALE, s * 8.1 * SCALE, z * SCALE, TABLE_Y))));
  let lamp: Mesh | null = null;
  lampa.traverse((o) => { if (o instanceof Mesh) lamp = o; });
  const calm = ((lamp as Mesh | null)!.material as MeshStandardMaterial).color.clone();
  const arrowFrom = cel.position.x, width = 2.9;
  // A kar rugalmas: tempóváltáskor és ütéskor megbillen a csuklóján, aztán lecseng.
  kar.rotation.order = 'YXZ';
  const billen = new Rugo(0, 2.6, 0.13), kedv = new Kedv(COLORS.length), lent = COLORS.map(() => 9), nevet = COLORS.map(() => 0);
  let elozo = 0;
  // A kar közepén ül egy szempár: a kedvéből látszik a program, és mindig arra néz, amerre forog.
  const szem = gepszem(root, 0.5), tabla = await nevtabla(root, PROGRAMOK.map((p) => p.nev), 1.25, shot);
  szem.node.position.set(0, 2.35, 0); szem.node.rotation.y = shot.yaw! * Math.PI / 180; tabla.node.position.set(0, 8.1, 0);
  const tarcsa = new Rugo(0, 3, 0.8);
  let shown = 0, level = 0, sign = 1, perdul = 0, villan = 0, csik = 0;
  return {
    root, shot, background: '#dfeeea', shadows: true,
    reset() { kedv.reset(); lent.fill(9); nevet.fill(0); billen.ide(0); tarcsa.ide(0); perdul = villan = csik = 0; },
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      // Hajszál: a talpa alatt húzott el a kar.
      if (e.type === 'safe' && p) particles.burst(p.x, 0.75, p.z, 9, '#ffffff', 6);
      if (e.type === 'hit') { billen.lok(0.9); lent.forEach((l, i) => { if (i !== e.slot && l > 3 && l < 90) nevet[i] = 1.6; }); }
      if (e.type === 'land' && p && p.y < -1) particles.burst(p.x, TABLE_Y + 0.1, p.z, 7, '#ffffff', 4);
    },
    update({ phase, angle, speed, want, rush, votes, program }: KarState, { poses, figures, dt, time, particles }: ViewContext) {
      // Két állapot között is simán forog. A menet elején a helyére fordul.
      const gap = Math.atan2(Math.sin(angle - shown), Math.cos(angle - shown));
      if (phase === 'megy') { perdul = speed; shown += speed * dt + gap * (1 - Math.exp(-18 * dt)); }
      // A menet végén kifut a lendülete, aztán komótosan a következő rajthelyére fordul.
      else if (phase === 'vege') {
        // A talpon maradt előtt megáll, nem szalad át rajta.
        let hely = 9;
        for (const p of poses) if (p.shown && p.y > -0.5) { const a = (Math.atan2(p.x, p.z) - shown) * Math.sign(perdul || 1); hely = Math.min(hely, a - Math.floor(a / (2 * Math.PI)) * 2 * Math.PI); }
        perdul = Math.sign(perdul) * Math.min(Math.abs(perdul) * Math.exp(-3.2 * dt), Math.max(0, hely - 0.3) * 6); shown += perdul * dt;
      }
      else { perdul += (Math.max(-3.4, Math.min(3.4, gap * 4.5)) - perdul) * (1 - Math.exp(-9 * dt)); shown += perdul * dt; }
      billen.lok(Math.max(-0.6, Math.min(0.6, (Math.abs(perdul) - elozo) * 0.35))); elozo = Math.abs(perdul);
      kar.rotation.y = shown;
      kar.rotation.x = Math.max(-0.05, Math.min(0.012, -Math.abs(billen.fele(0, dt)) * 0.6 + 0.004 * Math.sin(time * 9) * Math.min(1, Math.abs(speed))));
      iranytu.rotation.y = shown;
      szem.mutat(rush && phase === 'megy' ? { nyit: 1.3, szemold: -0.5, gyors: 11 } : ARCOK[program] ?? ARCOK[1], Math.sign(want || speed) * 0.7, -0.3, dt, time);
      tabla.mutat(program, phase === 'indul' || (phase === 'megy' && level * TOP < 0.35), dt, time);

      const pace = Math.abs(perdul), next = phase === 'megy' ? Math.abs(want) : 0, ease = 1 - Math.exp(-9 * dt);
      level += (pace / TOP - level) * ease;
      const mark = Math.max(0, tarcsa.fele(next / TOP, dt));
      szint.scale.x = Math.max(0.004, Math.min(1, level));
      cel.position.x = arrowFrom + width * Math.min(1, mark);
      gomb.rotation.y = (130 - 260 * Math.min(1, mark)) * Math.PI / 180;

      // Váltás előtt puhán lüktet: világosan, ha gyorsul, sötéten, ha lassul.
      const change = next - pace, lukt = phase === 'megy' && Math.abs(change) > 0.12 ? 0.5 - 0.5 * Math.cos(time * (rush ? 13 : 10)) : 0;
      const paint = (lamp as Mesh | null)!.material as MeshStandardMaterial;
      villan += (lukt - villan) * (1 - Math.exp(-28 * dt));
      const flash = villan;
      tint(paint.color.copy(calm), flash, change > 0);
      paint.emissive.copy(paint.color).multiplyScalar(change > 0 ? flash * 0.9 : 0);

      if (rush && phase === 'megy' && Math.random() < dt * 14) particles.burst(0, 1.7, 0, 3, '#ffffff', 7); // Füstöl a csapágy.

      // Álltában a csík már arról az oldalról látszik, amerre indulni fog.
      if (pace > 0.05) sign = Math.sign(perdul); else if (want) sign = Math.sign(want);
      streak.scale.x = sign;
      csik += ((phase === 'indul' ? 0 : Math.max(Math.min(0.9, pace * 0.3), phase === 'megy' && want ? 0.25 * flash : 0)) - csik) * (1 - Math.exp(-20 * dt));
      streak.material.opacity = csik;
      // Aki kérte a fordulást, az asztalon ugrálva bíztatja a többieket.
      poses.forEach((p, i) => {
        const parked = p.y <= TABLE_Y + 0.1, f = figures[i];
        lent[i] = parked ? (lent[i] > 90 ? 0 : lent[i] + dt) : 99; nevet[i] -= dt;
        p.ring = p.y > -0.3;
        const all = !f.air && !f.stunned && Math.hypot(f.vx, f.vz) < 0.8;
        // Lent előbb szédül, aztán szomorkodik, és kineveti a következőt. Fent álltában az őrült tempótól már retteg.
        const cel: Clip | null = parked ? (lent[i] < 1.3 ? 'Dizzy' : phase === 'megy' && votes.includes(i) ? 'Win' : nevet[i] > 0 ? 'Laugh' : phase === 'vege' || lent[i] < 3.4 ? 'Sad' : 'Idle')
          : phase === 'vege' && p.y > -0.1 ? 'Win' : !all ? null : phase === 'indul' ? 'Wave' : phase === 'megy' && (rush || pace > TOP * 0.6) ? 'Fear' : 'Idle';
        p.clip = cel ? kedv.valt(i, cel, dt, parked ? 5 : 0) : (kedv.valt(i, 'Run', dt), null);
      });
    },
  };
}
const tint = (c: Color, k: number, up: boolean): void => { if (up) { c.r += (1 - c.r) * k; c.g += (1 - c.g) * k; c.b += (1 - c.b) * k; } else c.multiplyScalar(1 - 0.85 * k); };
