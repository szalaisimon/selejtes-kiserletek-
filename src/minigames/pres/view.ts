import { CylinderGeometry, Mesh, MeshBasicMaterial, Object3D, Shape, ShapeGeometry } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, flatten, parts, shadowCatcher } from '../diszlet.ts';
import { forgas, Kedv, Rugo, Zapor, zsele } from '../formak.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { smooth } from '../kozos.ts';
import { gepszem, nevtabla, type Arckifejezes } from '../nevtabla.ts';
import { KEDVEK, LOWEST, SAFE_Z, TOP, type PresState } from './state.ts';

/** A préstalp mérete és a tárgylemez teteje: art/labor/pres.py. */
const WIDTH = 18.4, DEPTH = 5, GLASS = 0.085;
/** Ennyi egység süllyedés alatt fordul körbe az élességállító gomb. */
const THREAD = 5;
/** A kilapult a lap aljára tapad, vele emelkedik, aztán fejenként kicsit később leválik, és lebegve visszahull. */
const PEEL = { from: 0.55, step: 0.13, fall: 0.75 };

/** Kinti hely: lapos gumipárna, a közepe benyomva, és akkora, amekkora a figura. */
const parna = () => forgas([[1.06, 0], [1.03, 0.08], [0.92, 0.13], [0.72, 0.11], [0.62, 0.05], [0, 0.05]], 40);
/** Nyúlós szál a talp és a lemez között: középen elvékonyodik. */
function szal(): CylinderGeometry {
  const g = new CylinderGeometry(1, 1, 1, 10, 10).translate(0, 0.5, 0), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = 0.4 + 0.6 * (2 * p.getY(i) - 1) ** 4; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}
/** Ilyen magasan szakadnak el a szálak, és hol tapadnak a figurához képest. */
/** Milyen arcot vág a prés az egyes kedvében. */
const ARCOK: Arckifejezes[] = [{ nyit: 0.45, szemold: 0, gyors: 0 }, { nyit: 1.2, szemold: 0.3, gyors: 7 }, { nyit: 0.62, szemold: -0.42, gyors: 1.3 }, { nyit: 1.1, szemold: -0.25, gyors: 0 }, { nyit: 1, szemold: 0.15, gyors: 2.4 }];
const SZAKAD = 4.2, TAPAD = [[-0.8, 0.5], [0.1, -0.3], [0.75, 0.65]] as const;

/** A tárgylemez alatti lámpa ablaka: két végén félkörös sáv, éppen akkora, mint a talp. */
function lamp(): Mesh<ShapeGeometry, MeshBasicMaterial> {
  const s = new Shape(), r = DEPTH / 2, a = WIDTH / 2 - r;
  s.moveTo(-a, -r); s.lineTo(a, -r); s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-a, r); s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const m = new Mesh(new ShapeGeometry(s, 24), new MeshBasicMaterial({ color: '#1583d6', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = GLASS;
  return m;
}

export async function loadPres(load: Load): Promise<View<PresState>> {
  // Egyetlen, hat főre mért állás: a háttér kirenderelt kép.
  const shot: Shot = { x: 0, y: 5, z: 2, width: 20.3, height: 11.2, pitch: 17, yaw: -20, fov: 22, tavol: 1.45 };
  const root = new Object3D(), [back, model] = await Promise.all([backdrop('pres', shot), load('labor/pres')]);
  const { presfej: press, elesseg_b: left, elesseg_j: right } = parts(model, 'presfej', 'elesseg_b', 'elesseg_j');
  const glow = lamp(), pg = parna(), sg = szal(), spots = COLORS.map((c) => new Mesh(pg, zsele(c, { atlatszo: 0.96 })));
  const tocsa = forgas([[1, 0], [0.97, 0.02], [0.8, 0.045], [0, 0.05]], 32), nyomok = COLORS.map((c) => { const m = new Mesh(tocsa, zsele(c)); m.visible = false; return m; });
  const szalak = COLORS.map((c) => TAPAD.map(() => { const m = new Mesh(sg, zsele(c)); m.visible = false; return m; })), loccs = new Zapor(80, 'csepp', 0.9), kedv = new Kedv(COLORS.length);
  root.add(back, model, glow, shadowCatcher(24, 11, 0, GLASS, -1.4), ...spots, ...nyomok, ...szalak.flat(), loccs.mesh);

  const szem = gepszem(press, 0.62), tabla = await nevtabla(root, KEDVEK.map((k) => k.nev), 0.95, shot);
  szem.node.position.set(0, 1.25, DEPTH / 2 + 0.12); tabla.node.position.set(0, 11, 6);

  const lapos = COLORS.map(() => 0);
  /** Visszapukkanás: túllendül, egy pillanatra hosszúra nyúlik. */
  const pukk = COLORS.map(() => new Rugo(0, 2.4, 0.24)), szedul = COLORS.map(() => 0), nyomas = COLORS.map(() => new Rugo(0, 3, 0.25)), kintVolt = COLORS.map(() => false);
  /** A prés visszaugrása a csapás után, és a fej összenyomódása. */
  const vissza = new Rugo(0, 2.8, 0.2);
  /** Mennyire húzza össze magát, aki alatta áll. */
  const guggol = COLORS.map(() => 0);
  let feny = 0, lelegzik = 1, shake = 0, hit = false, elozo = 'be', volt = false;

  return {
    root, shot, background: '#f0dcd2', shadows: true,
    reset() { lapos.fill(0); guggol.fill(0); feny = 0; lelegzik = 1; szedul.fill(0); shake = 0; hit = false; volt = false; elozo = 'be'; vissza.ide(0); loccs.clear(); kedv.reset(); for (const q of [...pukk, ...nyomas]) q.ide(0); },
    update({ phase, t, height, where, close, kedv: melyik }: PresState, { poses, figures, time, dt, particles }: ViewContext) {
      const danger = phase === 'ereszkedik' ? Math.min(1, (TOP - height) / (TOP - LOWEST)) : 0;
      shake += dt * (10 + 40 * danger);
      // Lefelé les a zsákmányra, csapáskor összeszorítja a szemét. A tábla a beállás alatt és az elején bemondja, milyen kedve van.
      const alatt = poses.filter((_, i) => where[i] === 'alatt'), kire = alatt.length ? alatt.reduce((s, p) => s + p.x, 0) / alatt.length / 7 : 0;
      szem.mutat(phase === 'lent' ? { nyit: 0.12, szemold: -0.5, gyors: 0 } : ARCOK[melyik] ?? ARCOK[1], kire, -0.75, dt, time);
      tabla.mutat(melyik, phase === 'be' || (phase === 'ereszkedik' && t < 0.9), dt, time);
      loccs.update(dt);
      const valaki = where.includes('lapos');
      if (phase === 'lent' && !hit) vissza.lok(5.5);
      if (phase === 'fel' && elozo === 'lent') vissza.lok(-2.2); // Előbb beleül, aztán szakad föl.
      elozo = phase;
      // Fent, nyugalmában lélegzik, a dolga közben nem.
      lelegzik += ((phase === 'be' || (phase === 'fel' && t > 1) ? 1 : 0) - lelegzik) * (1 - Math.exp(-8 * dt));
      const rug = vissza.fele(0, dt), y = Math.max(GLASS, height + (hit || phase === 'fel' ? 0.35 * Math.max(0, rug) : 0)) + 0.05 * lelegzik * Math.sin(time * (melyik === 1 ? 4.5 : 1.7));
      press.position.set(danger > 0.55 ? Math.sin(shake) * 0.03 * danger : 0, y, 0);
      press.scale.set(1 + 0.03 * rug, 1 - 0.09 * rug, 1 + 0.03 * rug);
      left.rotation.x = right.rotation.x = -height / THREAD * Math.PI * 2;
      feny += (danger - feny) * (1 - Math.exp(-(danger > feny ? 40 : 9) * dt));
      glow.material.opacity = feny * (0.34 + 0.08 * Math.sin(time * 6));
      if (phase === 'lent' && !hit) {
        for (const x of [-8, -5, -2, 2, 5, 8]) particles.burst(x, 0.2, DEPTH / 2, 5, '#ffffff', 6);
        // Ami belőlük kifröccsen a talp széle alól.
        where.forEach((w, i) => { if (w === 'lapos') loccs.burst(poses[i].x, 0.3, DEPTH / 2 - 0.2, 15, COLORS[i], 5.5, 0.24, GLASS, 0.8); });
      }
      hit = phase === 'lent';

      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], w = where[i];
        spots[i].visible = w !== 'ures';
        // Aki menet közben ült be, a következő menetben jelenik meg.
        if (w === 'ures') { lapos[i] = 0; p.node.visible = false; nyomok[i].visible = false; for (const o of szalak[i]) o.visible = false; continue; }
        // A párna besüpped, amikor ráérkezik, aztán utánarezeg.
        const kint = w === 'kint' && p.y < 0.05 && p.z > SAFE_Z - 0.2;
        if (kint && !kintVolt[i]) nyomas[i].lok(9);
        kintVolt[i] = kint;
        const be = nyomas[i].fele(kint ? 0.25 : 0, dt);
        spots[i].position.set(p.x, GLASS - 0.04, SAFE_Z);
        spots[i].scale.set(1 + 0.12 * be, Math.max(0.2, 1 - 0.8 * be), 1 + 0.12 * be);
        szedul[i] -= dt;
        // Kiugrik, vagy a talp alatt egyre jobban összehúzza magát.
        const jar = Math.abs(figures[i].vz) > 0.8;
        const cel: Clip = w === 'lapos' ? 'Hit' : w === 'kint'
          ? (p.z < SAFE_Z - 0.1 && p.y > 0.05 ? 'Jump' : phase === 'be' && jar ? 'Run' : close[i] && phase === 'lent' ? 'Hit' : phase === 'fel' && t < 1.6 ? (valaki && !close[i] ? 'Laugh' : 'Win') : phase === 'lent' && valaki ? 'Laugh' : 'Idle')
          : jar ? 'Run' : szedul[i] > 0 ? 'Dizzy' : phase === 'be' && !volt ? 'Wave' : danger > 0.42 ? 'Fear' : 'Idle';
        p.clip = kedv.valt(i, cel, dt, 5);
        const pinched = w === 'kint' && close[i] && (phase === 'lent' || (phase === 'fel' && t < 0.35));
        if (w === 'lapos') { lapos[i] = 1; szedul[i] = 2.2; volt = true; }
        // Hajszálon múlt: félig laposan ér ki, aztán visszapukkan.
        else if (pinched) { if (lapos[i] < 0.62) particles.burst(p.x, 0.4, SAFE_Z - 0.6, 7, '#ffffff', 6); lapos[i] = 0.62; volt = true; }
        else if (lapos[i] > 0) { pukk[i].x = lapos[i]; pukk[i].v = -4; lapos[i] = 0; } // Az új kör elején visszapukkan.
        const nyul = lapos[i] ? 0 : pukk[i].fele(0, dt);
        guggol[i] += ((w === 'alatt' && phase === 'ereszkedik' ? danger * 0.16 : 0) - guggol[i]) * (1 - Math.exp(-22 * dt));
        const duck = guggol[i] > 0.002 ? guggol[i] : 0;
        p.node.position.y += GLASS;
        p.node.rotation.x = 0;
        if (lapos[i] > 0) {
          flatten(p.node, lapos[i]);
          p.node.rotation.z = pinched ? Math.sin(time * 30) * 0.06 : 0;
          if (w === 'lapos' && phase === 'fel') {
            const off = PEEL.from + PEEL.step * i, k = Math.max(0, Math.min(1, (t - off) / PEEL.fall)), top = TOP * smooth(off / 0.9), sway = Math.sin(k * Math.PI * 3) * (1 - k);
            p.node.position.y = GLASS + (k ? top * (1 - k * k * (1.6 - 0.6 * k)) : height) - (k ? 0 : 0.2) + (k ? 0 : y - height);
            p.node.position.x += sway * 0.5;
            p.node.rotation.set(0.35 * Math.sin(k * Math.PI), 0, sway * 0.6);
            p.floor = 0;
          }
        }
        else if (Math.abs(nyul) > 0.01) { flatten(p.node, Math.max(-0.5, Math.min(0.95, nyul))); p.node.rotation.z = 0.12 * nyul; }
        else if (duck) { p.node.scale.set(1 + duck * 0.5, 1 - duck, 1 + duck * 0.5); p.node.rotation.z = Math.sin(time * 38 + i) * 0.05 * danger * danger; }
        else p.node.rotation.z = 0;

        // Tócsa a helyén, és nyúlós szálak a talpig, amíg el nem szakadnak.
        const ragad = w === 'lapos' && (phase === 'lent' || phase === 'fel'), szakadt = phase === 'fel' && y > SZAKAD, foszlik = phase === 'fel' ? smooth((t - 1.2) / 0.7) : 0;
        nyomok[i].visible = ragad && foszlik < 1;
        if (ragad) { const m = 1.5 * Math.min(1, phase === 'lent' ? 0.4 + t * 6 : 1) * (1 - 0.7 * foszlik); nyomok[i].position.set(p.x, GLASS, 0); nyomok[i].scale.set(m, 1.6 * (1 - foszlik), m * 0.9); }
        if (szalak[i][0].visible && szakadt) for (const [dx, dz] of TAPAD) loccs.burst(p.x + dx, 1.4, dz, 3, COLORS[i], 1.6, 0.13, GLASS, 0.4);
        szalak[i].forEach((o, n) => {
          o.visible = ragad && phase === 'fel' && !szakadt && y > GLASS + 0.1;
          if (o.visible) { const r = 0.5 / Math.sqrt(0.6 + y) * (1 - 0.55 * y / SZAKAD); o.position.set(p.x + TAPAD[n][0], GLASS, TAPAD[n][1]); o.scale.set(r, y - GLASS, r); }
        });
      }
    },
  };
}
