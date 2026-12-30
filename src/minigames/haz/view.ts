import { BoxGeometry, type BufferAttribute, Color, Group, Mesh, MeshBasicMaterial, Path, RingGeometry, Shape, ShapeGeometry, SphereGeometry, type MeshStandardMaterial } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, ENAMEL, INK, matte, parts, plain, shadowCatcher } from '../diszlet.ts';
import { Kedv, Rugo, Zapor } from '../formak.ts';
import { smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { nevtabla } from '../nevtabla.ts';
import { RITMUSOK, HINGE, LAPOK, spots, TALL, THICK, W, WALL, WIDTH, YAW, type HazState } from './state.ts';

const WHITE = new Color('#ffffff'), FREE = new Color('#f4fcff'), EDGE = new Color('#8fdcff'), BLACK = new Color(INK);
const FRAME = 0.3, ARC = 48;

/** Lekerekített téglalap az origó körül, `grow` egységgel kijjebb. */
function rounded<T extends Path>(p: T, grow: number, w = W, tall = TALL): T {
  const x = w / 2 + grow, y = tall / 2 + grow, r = 0.34 + grow;
  p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false); p.lineTo(x, y - r); p.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  p.lineTo(-x + r, y); p.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false); p.lineTo(-x, -y + r); p.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
const paint = (o: Mesh) => o.material as MeshBasicMaterial;
const glass = (color: string) => new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
/** Vízszintes, átlátszó lap a pult fölött. A sorrendjük rögzített, hogy ne vibráljanak. */
function sheet(geometry: ShapeGeometry | RingGeometry, color: string, y: number): Mesh {
  const m = new Mesh(geometry, glass(color));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = y * 100;
  return m;
}

export async function loadHaz(load: Load): Promise<View<HazState>> {
  const shot: Shot = { x: 0, y: 4, z: 0.55, width: 18.5, height: 13.9, pitch: 33, yaw: YAW, fov: 22, tavol: 1.3 };
  const root = new Group(), model = await load('labor/haz'), names = LAPOK.map((_, i) => `haz_${String(i).padStart(2, '0')}`);
  const part = parts(model, 'fedel', 'haz_ures', ...names), masks = names.map((n) => part[n]), lid = part.fedel;
  lid.traverse((o) => { o.castShadow = false; }); // A közelgő veszélyt az egyenletes sötétedés mutatja, nem egy ferde árnyék.
  lid.rotation.order = 'YXZ'; // Előbb tükröz, aztán dől.
  // Menetenként más színű a ház, és a tábla bemondja, milyen kedve van.
  // A gyenge gépen a kijelző kicseréli a háló anyagát, ezért mindig a hálón éppen lévőt színezzük.
  const HAZSZIN = ['#ffffff', '#ffc99c', '#b4efc8', '#ffc0d6', '#ffea8a'].map((c) => new Color(c)), falak: { mesh: Mesh; alap: Color }[] = [];
  for (const m of [...masks, part.haz_ures]) m.traverse((o) => { if (!(o instanceof Mesh)) return; const a = o.material as MeshStandardMaterial; if (a.name === 'zomanc' || a.name === 'keramia') falak.push({ mesh: o, alap: a.color.clone() }); });
  const tabla = await nevtabla(root, RITMUSOK, 0.85, shot); tabla.node.position.set(0, 0.9, 6);
  root.add(await backdrop('haz', shot), shadowCatcher(26, 15, 0, 0, 1), model);

  // Az egész lap elsötétül, csak ott világít, ahová ablak érkezik.
  const dim = sheet(new ShapeGeometry(rounded(new Shape(), 0, 16.06, 6.47), 8), '#164f86', 0.016);
  dim.position.z = HINGE + 3.785;
  root.add(dim);

  // A fénylő helyek pontosan ott és akkorák, ahová és amekkora ablak érkezik.
  const inside = new ShapeGeometry(rounded(new Shape(), 0), 8), rim = rounded(new Shape(), FRAME);
  rim.holes.push(rounded(new Path(), 0));
  const border = new ShapeGeometry(rim, 8);
  const lights = Array.from({ length: 4 }, () => {
    const g = new Group(), fill = sheet(inside, '#ffffff', 0.02), frame = sheet(border, '#ffffff', 0.024);
    g.add(fill, frame);
    root.add(g);
    return { g, fill, frame, owner: -1, pop: 0, held: 0 };
  });

  // A lökés töltése: a figura körüli gyűrű körbeér, ha kész.
  const full = new RingGeometry(1, 1.24, ARC, 1, Math.PI / 2, -Math.PI * 2), halo = new RingGeometry(1.24, 1.33, ARC);
  const gauges = COLORS.map((c) => {
    const track = sheet(full, '#ffffff', 0.03), arc = sheet(full.clone(), c, 0.034), edge = sheet(halo, ENAMEL, 0.034);
    paint(track).opacity = 0.4;
    paint(arc).side = 2; paint(track).side = 2;
    root.add(track, arc, edge);
    return { track, arc, edge, ready: 1, pop: 0 };
  });

  // Akit a fedél elkapott, annak a színében kidudorodik a hátulja.
  const dome = new SphereGeometry(1, 24, 16), bar = new BoxGeometry(1.05, 0.24, 0.1), ink = plain(INK);
  const bumps = COLORS.map((c) => {
    const m = new Mesh(dome, matte(c));
    for (const turn of [1, -1]) { const b = new Mesh(bar, ink); b.rotation.z = turn * Math.PI / 4; b.position.z = -0.99; m.add(b); }
    m.visible = false;
    lid.add(m);
    return m;
  });

  const flat = COLORS.map(() => 0), tint = new Color(), own = COLORS.map((c) => new Color(c));
  // Az ablakok nem felbukkannak: a lyukak a közepükből nyílnak ki, és oda is csukódnak vissza. A keretük környéki pontokat húzzuk össze.
  const ablakok = masks.map((m, i) => {
    const all: { pos: BufferAttribute; hol: Int32Array; tol: Float32Array; ig: Float32Array }[] = [];
    m.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const pos = o.geometry.getAttribute('position') as BufferAttribute, hol: number[] = [], tol: number[] = [], ig: number[] = [];
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v), y = pos.getY(v), s = LAPOK[i].find((q) => Math.abs(x - q.x) < W / 2 + 0.36 && Math.abs(y - q.h) < TALL / 2 + 0.36);
        if (s) { hol.push(v); tol.push(s.x, s.h); ig.push(x, y); }
      }
      if (hol.length) all.push({ pos, hol: Int32Array.from(hol), tol: Float32Array.from(tol), ig: Float32Array.from(ig) });
    });
    return all;
  });
  /** `k`: 0 csukva, 1 nyitva. */
  const nyit = (i: number, k: number): void => { for (const { pos, hol, tol, ig } of ablakok[i]) { for (let v = 0; v < hol.length; v++) pos.setXY(hol[v], tol[2 * v] + (ig[2 * v] - tol[2 * v]) * k, tol[2 * v + 1] + (ig[2 * v + 1] - tol[2 * v + 1]) * k); pos.needsUpdate = true; } };
  /** Gyorsan kinyílik, kicsit túllendül, és beáll. */
  const kipattan = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

  const loccs = new Zapor(70, 'csepp', 1), kedv = new Kedv(COLORS.length), pattan = new Rugo(0, 3.2, 0.16), szedul = COLORS.map(() => 0);
  root.add(loccs.mesh);
  let dark = 0, hush = false, side = false, spin = 1, elozo = 0, lapja = -1, tukor = false, nyilt = 0, keszul = 0;
  const falszin = new Color('#ffffff'); let ujhaz = true;

  return {
    root, shot, background: '#f3e6d4', shadows: true,
    reset() { flat.fill(0); szedul.fill(0); loccs.clear(); kedv.reset(); pattan.ide(0); lapja = -1; nyilt = keszul = 0; ujhaz = true; hush = false; spin = 1; for (const l of lights) { l.owner = -1; l.pop = 0; } },
    update({ phase, t, lap, flip, open, turn, fall, step, owner, where, dash, ritmus, round }: HazState, { poses, figures, time, dt, particles }: ViewContext) {
      // Az álló tengelye körül fordul át, mint egy kártyalap: félúton, élével felénk cseréli ki az ablakait.
      if (phase === 'fut' && open && flip !== side && lapja >= 0) spin = 0;
      side = flip;
      spin = Math.min(1, spin + dt / 0.42);
      if (open && spin > 0.5 && (lapja !== lap || tukor !== flip)) { if (lapja !== lap) nyilt = 0; lapja = lap; tukor = flip; }
      const elobb = nyilt;
      nyilt = Math.max(0, Math.min(1, nyilt + (open ? dt / 0.2 : -dt / 0.24)));
      if (!nyilt) lapja = -1;
      else if (nyilt !== elobb) nyit(lapja, open ? kipattan(nyilt) : smooth(nyilt));
      for (let i = 0; i < masks.length; i++) { masks[i].visible = i === lapja; masks[i].scale.x = tukor ? -1 : 1; }
      part.haz_ures.visible = lapja < 0;
      // Az új menetre átfestődik.
      if (ujhaz) falszin.copy(HAZSZIN[round]); else falszin.lerp(HAZSZIN[round], 1 - Math.exp(-7 * dt));
      ujhaz = false;
      for (const f of falak) (f.mesh.material as MeshStandardMaterial).color.copy(f.alap).multiply(falszin);
      keszul = turn ? keszul + dt : 0;
      tabla.mutat(ritmus, phase === 'var' || (phase === 'fut' && t < 0.7), dt, time);
      const falling = step === 4, danger = falling ? 1 : step / 4;

      // Kattanásonként erősebben remeg, zuhanás közben már nem.
      const shake = phase === 'fut' && !falling ? 0.004 * step : 0, angle = fall * Math.PI / 2 + Math.sin(time * 53) * shake;
      loccs.update(dt);
      // Csapáskor kétszer megpattan a lapon, felnyíláskor túllendül, és visszaleng a helyére.
      if (phase === 'lent' && !hush) pattan.lok(3.4);
      if (phase === 'fel' && fall <= 0.02 && elozo > 0.02) pattan.lok(1.3);
      elozo = fall;
      const rug = pattan.fele(0, dt);
      lid.rotation.x = angle - (phase === 'lent' ? Math.abs(rug) * 0.45 : fall < 0.05 ? rug * 0.45 : 0);
      lid.scale.x = Math.max(0.03, Math.abs(Math.cos(Math.PI * smooth(spin)))) * (turn ? 1 - 0.1 * Math.abs(Math.sin(keszul * 7)) : 1); // Fordulás előtt nekiveselkedik.
      dark += ((phase === 'fut' || phase === 'lent' ? 0.5 + 0.38 * danger : 0) - dark) * (1 - Math.exp(-13 * dt));
      paint(dim).opacity = dark;

      const all = open && lap >= 0 ? spots(lap, flip) : [], calm = 1 - smooth(fall * 1.2);
      lights.forEach((l, k) => {
        const o = all[k];
        l.g.visible = !!o && (phase === 'fut' || phase === 'lent' || t < 0.5);
        if (!o) { l.owner = -1; return; }
        const by = owner[k] ?? -1;
        l.held += dt;
        if (by !== l.owner) { l.owner = by; l.pop = 1; l.held = 0; }
        // Hajszál: aki csak az utolsó pillanatban ért be, annak a színében szikrázik az ablaka.
        if (phase === 'lent' && !hush && by >= 0 && l.held < 0.6) for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) particles.burst(o.x + x * W / 2, 0.5, HINGE + o.h + z * TALL / 2, 7, COLORS[by], 7);
        l.pop = Math.max(0, l.pop - dt * 5);
        const pulse = 0.5 + 0.5 * Math.sin(time * (5 + 9 * danger));
        l.g.position.set(o.x, 0, HINGE + o.h);
        l.frame.scale.setScalar(1 + 0.12 * l.pop);
        paint(l.fill).color.copy(by < 0 ? FREE : tint.copy(own[by]).lerp(WHITE, 0.42 + 0.4 * l.pop));
        paint(l.frame).color.copy(by < 0 ? tint.copy(EDGE).lerp(WHITE, pulse) : own[by]);
        if (turn) paint(l.frame).color.lerp(BLACK, 0.5 - 0.5 * Math.cos(keszul * 10)); // Mindjárt elköltözik.
        paint(l.fill).opacity = 0.97;
      });

      // Csapáskor por szalad ki a fedél széle alól.
      if (phase === 'lent' && !hush) for (let i = 0; i < 18; i++) particles.puff((i / 17 - 0.5) * WIDTH, HINGE + WALL + 0.9 - 2.2 * Number(i < 1 || i > 16), 0.2, '#ffffff', 5);
      hush = phase === 'lent';

      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], w = where[i], f = figures[i], g = gauges[i], bump = bumps[i], safe = owner.includes(i);
        const alive = w === 'talpon', show = alive && p.shown && phase !== 'lent' && phase !== 'fel';
        g.track.visible = g.arc.visible = show;
        const ready = dash[i] >= 1;
        if (ready && g.ready < 1) g.pop = 1;
        g.ready = dash[i]; g.pop = Math.max(0, g.pop - dt * 4);
        g.edge.visible = show && ready;
        if (show) {
          g.arc.geometry.setDrawRange(0, 6 * Math.round(ARC * dash[i]));
          paint(g.arc).opacity = ready ? 1 : 0.75;
          for (const m of [g.track, g.arc, g.edge]) { m.position.x = p.x; m.position.z = p.z; m.scale.setScalar((ready ? 1 : 0.92) + 0.25 * g.pop); }
        }
        bump.visible = w === 'lapos' && (phase === 'lent' || (phase === 'fel' && t < 0.7));
        if (bump.visible) {
          const k = phase === 'lent' ? Math.min(1, t / 0.12) * (1 + 0.35 * Math.exp(-t * 7) * Math.sin(t * 38)) : 1, h = Math.hypot(f.y, f.z - HINGE);
          bump.position.set(f.x, h, -THICK);
          bump.scale.set(1.05 * k, 0.95 * k, 0.42 * k);
        }

        if (w === 'ures') { p.node.visible = false; flat[i] = 0; continue; } // Menet közben ült be: a következő menetben száll be.
        if (w === 'lapos') {
          if (!flat[i]) loccs.burst(f.x, 0.5, f.z, 14, COLORS[i], 7, 0.24, 0, 0.8);
          szedul[i] = 1.8;
          // Arccal kifelé a fedélre kenve: a magassága megmutatja, milyen messze állt.
          flat[i] = 1;
          const h = Math.hypot(f.y, f.z - HINGE) - 1.35, off = 0.12 + i * 0.09; // Egymásra csúszva se vibráljanak.
          p.clip = 'Fall';
          p.floor = null;
          p.node.position.set(f.x, h * Math.cos(angle) - off * Math.sin(angle), HINGE + h * Math.sin(angle) + off * Math.cos(angle));
          p.node.rotation.set(angle, 0, 0);
          p.node.scale.set(1.42, 1.12, 0.07);
          p.node.visible = phase === 'fel' || fall < 0.6;
          continue;
        }
        p.floor = 0;
        p.node.visible = true;
        // Aki áll, és nincs helye, a kattanásokra egyre jobban retteg. Aki megúszta, ünnepel, vagy kineveti a kilapítottat.
        const all = Math.hypot(f.vx, f.vz) < 0.8 && !f.stunned && !f.air, kent = where.includes('lapos');
        szedul[i] -= dt;
        const cel: Clip | null = f.stunned ? null : falling && !safe ? 'Fear' : safe && (phase === 'lent' || phase === 'fel') ? (kent && phase === 'fel' ? 'Laugh' : 'Win') : !all ? null : szedul[i] > 0 && phase !== 'fut' ? 'Dizzy' : phase === 'var' && t < 1.3 ? 'Wave' : phase === 'fut' && step >= 2 && !safe ? 'Fear' : 'Idle';
        p.clip = cel ? kedv.valt(i, cel, dt, 6) : (kedv.valt(i, 'Run', dt), null);
        p.node.rotation.x = 0;
        flat[i] = Math.max(0, flat[i] - dt * 5);
        if (flat[i] > 0) p.node.scale.set(1 + 0.3 * flat[i], 1 + 0.12 * flat[i], 1 - 0.93 * smooth(flat[i]));
        if (falling && !safe) {
          // Akire rádől, azt már útközben összenyomja.
          const tall = Math.min(1, 0.8 + 0.2 * calm, Math.max(0.06, (p.z - HINGE) / Math.tan(Math.max(0.01, angle)) / 2.4));
          p.node.scale.set(1.5 - 0.5 * tall, tall, 1.5 - 0.5 * tall);
        }
      }
    },
  };
}
