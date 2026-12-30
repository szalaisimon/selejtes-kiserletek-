import { BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, SphereGeometry, SRGBColorSpace } from 'three';
import { Kedv, Rugo } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { backdrop, INK, parts, plain, solid } from '../diszlet.ts';
import type { Load, Shot, View, ViewContext } from '../view.ts';
import { BACK_ROW, GOO, HOVER, MAX_WEIGHTS, POPS, SIDE, SWING, type KosarState } from './state.ts';

/** A gerenda forgáspontja, a serpenyő felső rúdja, és hogy a kengyel rúdja mennyivel lóg a gerenda vége alatt: art/labor/kosar.py. */
const TOP = 4.85, YOKE = 3.65, BAR = 0.36, CLIP = TOP - BAR - YOKE;
/** A súlytartó tányér közepe a kosárhoz képest, és egy súly magassága: a következő erre kerül. */
const TRAY = { x: 2.35, y: YOKE + 0.12 }, TALL = 1.5;
/** Ennyivel nagyobbak a figurák, hogy a kosárból is kilátszódjanak. */
const BIG = 1.18;
const WATER = '#c4ebfc', FOAM = '#ffffff', NAMES = ['bal', 'jobb'] as const, STRANDS = [1, 2, 3] as const;

/** Vízen ringó holmi. Ha a kosár arra merül el vagy jön fel, lenyomja, aztán feldobja a víz. */
interface Floater { node: Object3D; y: number; turn: number; dip: number; speed: number; side: 0 | 1 }

/** Számkijelző a kosár elején: ennyi főt nyom. Mentazöld, ha könnyebb, korall, ha nehezebb. */
async function numbers(): Promise<CanvasTexture[][]> {
  await document.fonts.load('900 200px Tabla', '-0123456789');
  return ['#a8f0d2', '#ff9f8c', '#d9f2ff'].map((color) => Array.from({ length: 11 }, (_, n) => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = c.height = 128;
    g.fillStyle = '#0f2831'; g.fillRect(0, 0, 128, 128);
    g.font = '900 124px Tabla'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
    g.fillText(String(n - 1), 64, 70); // A lufi egyedül -1.
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    return map;
  }));
}
/** Pipa egy fehér korongon: már választott. Hogy mit, azt nem árulja el. */
function tick(): Group {
  const g = new Group(), ink = plain('#1f8f6b'), disc = new Mesh(new CylinderGeometry(0.3, 0.3, 0.06, 28).rotateX(Math.PI / 2), plain('#ffffff'));
  const short = new Mesh(new BoxGeometry(0.08, 0.2, 0.04), ink), long = new Mesh(new BoxGeometry(0.08, 0.36, 0.04), ink);
  short.position.set(-0.1, -0.05, 0.05); short.rotation.z = 0.75;
  long.position.set(0.06, 0.01, 0.05); long.rotation.z = -0.6;
  g.add(disc, short, long);
  g.visible = false;
  return g;
}

export async function loadKosar(load: Load): Promise<View<KosarState>> {
  const shot: Shot = { x: 0, y: 2.15, z: 0, width: 20.1, height: 11.2, pitch: 12, yaw: 24, fov: 20, tavol: 1.35 };
  const root = new Object3D(), [back, model] = await Promise.all([backdrop('kosar', shot), load('labor/kosar')]);
  root.add(back, model);
  const named: Record<string, Object3D> = parts(model, 'gerenda', 'suly', 'kacsa', 'petri_hajo', 'csepp', ...NAMES.flatMap((name) => [
    `kengyel_${name}`, `kosar_${name}`, `lepcso_${name}`, ...STRANDS.flatMap((n) => ['kapocs', 'szakadt_fent', 'szakadt_lent'].map((what) => `${what}_${name}_${n}`)),
  ]));
  const digits = await numbers();
  const beam = named.gerenda, drip = named.csepp, spout = drip.position.y;
  const baskets = NAMES.map((name) => {
    const strands = STRANDS.map((n) => ({ whole: named[`kapocs_${name}_${n}`], upper: named[`szakadt_fent_${name}_${n}`], lower: named[`szakadt_lent_${name}_${n}`] }));
    const hung = named[`kosar_${name}`];
    hung.traverse((o) => { o.receiveShadow = true; });
    named[`lepcso_${name}`].position.y += BACK_ROW - 0.7; // A modell lépcsőjének teteje 0,7.
    // A tábla jobb oldalán, ugyanolyan dőlésben.
    const box = new Group(), face = new MeshBasicMaterial({ map: digits[2][1], toneMapped: false }), shell = solid(new RoundedBoxGeometry(1.3, 1.3, 0.2, 3, 0.16), '#f6fafb'), glass = new Mesh(new PlaneGeometry(1.02, 1.02), face);
    glass.position.z = 0.115;
    box.add(shell, glass);
    box.position.set(1.75, -0.98, 2.75);
    hung.add(box);
    return { top: named[`kengyel_${name}`], hung, step: named[`lepcso_${name}`], strands, under: false, box, face, shown: -1, pulse: 0, rezeg: new Rugo(0, 2.6, 0.16), gone: 0, y: 0 };
  });
  const floaters: Floater[] = [named.kacsa, named.petri_hajo].map((node) => ({ node, y: node.position.y, turn: node.rotation.y, dip: 0, speed: 0, side: 1 }));

  const ticks = Array.from({ length: 6 }, () => { const g = tick(); root.add(g); return { g, k: 0 }; });
  // A súlyok zsinóron ereszkednek be.
  const cord = new CylinderGeometry(0.035, 0.035, 14, 6).translate(0, 7 + TALL, 0);
  const weights = Array.from({ length: MAX_WEIGHTS }, (_, i) => {
    const iron = i ? named.suly.clone() : named.suly, node = new Object3D(), rope = solid(cord, INK);
    iron.position.set(0, 0, 0);
    node.add(iron, rope);
    root.add(node);
    return { node, iron, rope, h: 0, bump: 0 };
  });

  // Lufi: nyíllal fölfelé. A súlytányérhoz kötve húzza a kosarát.
  const lufik = Array.from({ length: MAX_WEIGHTS }, () => {
    const node = new Group(), test = solid(new SphereGeometry(1.15, 32, 24), '#ff9ecb'), csomo = solid(new ConeGeometry(0.2, 0.3, 14), '#ff9ecb'), zsinor = solid(new CylinderGeometry(0.03, 0.03, 1.7, 6), INK), nyil = new Group();
    test.scale.y = 1.16; test.position.y = 3; csomo.position.y = 1.6; zsinor.position.y = 0.8;
    const szar = new Mesh(new BoxGeometry(0.24, 0.62, 0.06), plain('#ffffff')), hegy = new Mesh(new ConeGeometry(0.42, 0.5, 3), plain('#ffffff')); szar.position.y = -0.22; hegy.position.y = 0.3; hegy.scale.z = 0.2; nyil.add(szar, hegy); nyil.position.set(0, 3, 1.2);
    node.add(test, csomo, zsinor, nyil); node.rotation.y = shot.yaw! * Math.PI / 180; node.visible = false; root.add(node);
    return node;
  });

  const kedv = new Kedv(ticks.length), nyul = ticks.map(() => 1);
  let kezdett = false;
  return {
    root, shot, background: '#bfe6d8', shadows: true,
    reset() { kedv.reset(); nyul.fill(1); kezdett = false; for (const b of baskets) { b.rezeg.ide(0); b.gone = 0; } for (const w of weights) w.h = w.bump = 0; for (const p of ticks) p.k = 0; for (const b of baskets) b.shown = -1; for (const f of floaters) f.dip = f.speed = 0; },
    update({ phase, t, tilt, y, down, where, suly, kesz, weights: loads }: KosarState, { poses, time, dt, particles }: ViewContext) {
      const lean = Math.asin(Math.max(-1, Math.min(1, tilt * SWING / SIDE)));

      beam.rotation.z = -lean;

      // Csak a nehezebb kosár szálai pattannak: a harmadik után szakad le.
      const heavy = suly[1] > suly[0] ? 1 : 0, popped = phase === 'recseg' ? POPS.filter((at) => t >= at).length : 0, broken = phase === 'zuhan' || (phase === 'be' && t < 0.9);
      if (phase !== 'be') kezdett = true;
      const players = where.reduce((n, w) => n + (w === 'ures' ? 0 : 1), 0);
      baskets.forEach((b, s) => {
        const end = TOP + (s ? -1 : 1) * tilt * SWING, gone = broken ? (down[s] ? 3 : 0) : s === heavy ? popped : 0;
        // Üresben is ring kicsit; ha pattan egy szál vagy rákoppan egy súly, megrezzen, és ami rajta van, vele mozog.
        if (gone > b.gone && gone < 3) b.rezeg.lok(-1.7);
        b.gone = gone;
        b.y = y[s] + b.rezeg.fele(0, dt) + 0.03 * Math.sin(time * 1.5 + s * Math.PI);
        const stretch = (end - BAR - b.y - YOKE) / CLIP;
        b.hung.position.y = b.y;
        b.top.position.y = end;
        b.step.visible = players > 4;
        b.strands.forEach((r, i) => {
          const whole = i >= gone, thin = 1 - 0.45 * clamp01((stretch - 1) / 0.6);
          r.whole.visible = whole;
          r.upper.visible = r.lower.visible = !whole;
          if (whole) r.whole.scale.set(1, Math.max(0.1, stretch), thin);
        });
        // A kijelző: szám és szín együtt mondja, melyik oldal a nehezebb. Változáskor nagyot dobban.
        const code = suly[s] + 1 + 20 * (suly[0] === suly[1] ? 2 : s === heavy ? 1 : 0);
        if (code !== b.shown) { if (b.shown >= 0 && code % 20 !== b.shown % 20) b.pulse = 1; b.shown = code; b.face.map = digits[Math.floor(code / 20)][Math.min(10, code % 20)]; }
        b.pulse = Math.max(0, b.pulse - dt * 3);
        b.box.scale.setScalar(1 + 0.3 * Math.sin(b.pulse * Math.PI) * b.pulse + (phase === 'recseg' && s === heavy && popped ? 0.07 * Math.sin(time * 16) : 0));
        const under = y[s] < GOO;
        if (under !== b.under) {
          b.under = under;
          for (let i = -2; i <= 2; i++) particles.burst((s ? SIDE : -SIDE) + i * 1.5, GOO + 0.2, 2.2 - 0.3 * i * i, under ? 7 : 3, i % 2 ? FOAM : WATER, under ? 13 : 7);
        }
      });

      // Egy oldalon a később jövő súly a korábbi tetejére kerül.
      weights.forEach((w, i) => {
        const l = loads[i];
        const lufi = lufik[i]; lufi.visible = !!l?.lufi && !(phase === 'zuhan' && down[l.side] && y[l.side] < GOO - 3);
        if (l) { lufi.position.set((l.side ? 1 : -1) * (SIDE + TRAY.x), baskets[l.side].y + TRAY.y + l.h, 0); lufi.rotation.z = 0.09 * Math.sin(time * 2.3 + i); }
        w.node.visible = !!l && !l.lufi && !(phase === 'zuhan' && down[l.side] && y[l.side] < GOO - 3);
        if (!l) { w.h = w.bump = 0; return; }
        const under = loads.reduce((n, o, j) => n + (j < i && o.side === l.side ? 1 : 0), 0), out = l.side ? 1 : -1;
        if (w.h > 0 && !l.h) { w.bump = 1; baskets[l.side].rezeg.lok(-1.3); particles.burst(out * (SIDE + TRAY.x), y[l.side] + TRAY.y + under * TALL, 0.9, 6, FOAM, 5); }
        w.h = l.h;
        w.bump = Math.max(0, w.bump - dt * 3.5);
        const swing = l.h > 0 ? Math.sin(time * 5 + i) * 0.05 * Math.min(1, l.h) : 0, squash = Math.sin(w.bump * Math.PI * 3) * w.bump * 0.16;
        w.node.position.set(out * (SIDE + TRAY.x) + (under ? 0.09 * (i % 2 ? 1 : -1) : 0), baskets[l.side].y + TRAY.y + under * TALL + l.h, 0);
        w.rope.visible = l.h > 0;
        w.node.rotation.z = swing;
        w.iron.rotation.y = under ? 0.2 * (i % 2 ? 1 : -1) : 0;
        w.iron.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
      });

      for (const [i, f] of floaters.entries()) {
        const at = y[f.side], push = at - 1.2 < GOO && at + YOKE + 1 > GOO ? -2.6 : 0;
        f.speed += (90 * (push - f.dip) - (push ? 14 : 4.5) * f.speed) * Math.min(dt, 1 / 30);
        f.dip += f.speed * Math.min(dt, 1 / 30);
        f.node.position.y = f.y + f.dip + Math.sin(time * 1.7 + i * 2) * 0.05;
        f.node.rotation.set(Math.sin(time * 1.3 + i) * 0.05, f.turn + Math.sin(time * 0.35 + i) * 0.35, Math.sin(time * 1.9 + i * 3) * 0.07 + clamp01(f.dip) * 0.5);
      }
      const d = (time % 2.6) - 1.5;
      drip.scale.setScalar(d < 0 ? 0.35 + 0.65 * (d + 1.5) / 1.5 : 1);
      drip.position.y = spout - 11 * Math.max(0, d) ** 2;

      // A választást csak a pipa jelzi: a figura mozdulata nem árulkodik.
      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], w = where[i], mine = w === 'jobb' ? 1 : 0, mark = ticks[i];
        p.floor = null;
        p.node.rotation.z = 0;
        if (w === 'bal' || w === 'jobb') { p.node.position.y += baskets[mine].y - y[mine]; p.node.rotation.z = 0.025 * Math.sin(time * 1.5 + i * 1.9); }
        p.node.scale.multiplyScalar(BIG);
        mark.k += ((kesz[i] === '1' ? 1 : 0) - mark.k) * (1 - Math.exp(-13 * dt));
        mark.g.visible = mark.k > 0.05 && w !== 'ures';
        if (mark.g.visible) {
          mark.g.position.set(p.x, p.y + 3.35 + Math.sin(time * 3 + i) * 0.05, p.z + 0.4);
          mark.g.rotation.y = -shot.yaw! * Math.PI / 180;
          mark.g.scale.setScalar(1.5 * mark.k * (1 + 0.5 * (1 - mark.k)));
        }
        if (w === 'ures') continue;
        if (w === 'zuhan') {
          const falling = phase === 'zuhan' && t > HOVER && t < HOVER + 0.65;
          p.clip = falling ? 'Fall' : phase === 'zuhan' && t <= HOVER ? 'Fear' : 'Sad';
          // Zuhanás előtt egy pillanatra összehúzza magát.
          const k = phase === 'zuhan' ? (falling ? 1.18 : t < HOVER ? 1 - 0.14 * smooth((t - HOVER + 0.18) / 0.18) : 1) : 1;
          nyul[i] += (k - nyul[i]) * (1 - Math.exp(-26 * dt));
          p.node.scale.set(BIG / Math.sqrt(nyul[i]), BIG * nyul[i], BIG / Math.sqrt(nyul[i]));
          kedv.valt(i, 'Sad', dt);
          continue;
        }
        nyul[i] = 1;
        if (w === 'ugrik') p.clip = 'Jump';
        else if (phase === 'zuhan' && t > HOVER + 0.3) p.clip = i % 2 ? 'Laugh' : 'Win';
        else p.clip = phase === 'recseg' && popped && mine === heavy ? 'Fear' : phase === 'be' && t > 0.5 && t < 2 && !kezdett ? 'Wave' : 'Idle'; // Aki a recsegő kosárban ül, már tudja.
        // Unalmában nézelődik, de ez a választásától független.
        p.clip = kedv.valt(i, p.clip, dt, w === 'ugrik' ? 0 : 6);
      }
    },
    handle(e, { poses, particles }) { if (e.type === 'out') particles.burst(poses[e.slot].x, GOO + 0.2, 2, 9, WATER, 10); },
  };
}
