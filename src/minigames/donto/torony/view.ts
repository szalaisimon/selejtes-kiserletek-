import { CircleGeometry, Group, Mesh, RingGeometry, Vector3, type Object3D } from 'three';
import { FINALS } from '../../../shared/dontok.ts';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, cap, ink, oval, put, rim, white } from '../../asztal.ts';
import { Kedv, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import { lcd } from '../../premium.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { bard as ujBard, csontvaz, jel, oszlop, parosit, reng, rugo as ujRugo, savto, SZIN, tasak as ujTasak } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { felirat, letort, ossze, T, taj, torzs } from './diszlet.ts';
import {
  ALAPMERET, BARD, bardSzog, CSONT, FELHO, GEJZIR, JELZES, kibont, LOG, MASZIK, RANT, REPED, RUGO_R, type Polc,
} from './state.ts';

/** A polcok eleje; a lógók ez előtt vannak, az állók e mögött. */
const ELOL = 0.55, KINT = 1.2, /** A kép közepe: a kamera végig egy helyben áll, a torony süllyed. */ KOZEP = 5;

/** Egy polc: fehér lap, színes él, két gömbölyű vég. A szélessége képkockánként állítható, a végei nem torzulnak. */
function polcKeszlet(root: Object3D) {
  const node = put(root, new Group()), test = put(node, new Group());
  const fajta = [0, 1, 2].map(() => put(test, new Group()));
  const kozep = [0, 1, 2].map((f) => {
    const g = put(fajta[f], new Group()), [lap, el] = [[white, T.kek], [T.homok, T.fa], [white, ink]][f];
    box(g, lap, 0, -0.1, -0.48, 1, 0.2, 2.06, 0.06); box(g, el, 0, -0.24, -0.46, 1, 0.24, 1.98, 0.06);
    return ossze(g);
  });
  const vegek = [0, 1, 2].map((f) => [-1, 1].map(() => {
    const g = put(fajta[f], new Group()), c = [T.kek2, T.fa2, SZIN.jel][f];
    cap(g, c, 0, -0.17, -0.46, 0.24, 2.12); cap(g, white, 0, -0.17, 0.6, 0.12, 0.05);
    return ossze(g);
  }));
  // Repedés: cikcakk az élen és a lapon, foltozva.
  const repedes = Array.from({ length: 7 }, (_, i) => { const m = box(fajta[1], SZIN.sotet, 0, -0.17, 0.57, 0.07, 0.24, 0.05, 0.01); m.rotation.z = i % 2 ? 0.75 : -0.75; m.castShadow = false; return m; });
  const tapasz = put(fajta[1], new Group());
  for (const r of [0.7, -0.7]) box(tapasz, '#fbeedd', 0, -0.15, 0.6, 0.62, 0.17, 0.05, 0.02).rotation.z = r;
  // A csúcs: kockás él és alatta kúpos talapzat, zászlóval.
  for (let i = 0; i < 7; i++) if (i % 2 === 0) box(fajta[2], white, (i - 3) * 0.3, -0.24, 0.54, 0.3, 0.22, 0.03, 0.01).castShadow = false;
  const talp = put(fajta[2], new Group());
  oszlop(talp, T.krem, 0, -0.75, -1.2, 0.95, 0.9); oszlop(talp, T.barack, 0, -1.35, -1.9, 1.9, 0.5); oszlop(talp, T.krem2, 0, -1.75, -2.6, 2.5, 0.5); rim(talp, T.kek2, 0, -1.1, -1.5, 1.35, 0.12).rotation.x = Math.PI / 2;
  ossze(talp);
  return {
    id: -1, node, fel: 0,
    mutat(p: Polc | undefined, time: number) {
      node.visible = !!p;
      if (!p) return;
      const esik = p.k < 0 ? -p.k : 0, raz = p.k > 0 ? 0.03 + 0.07 * (1 - clamp01(p.k / REPED)) : 0, o = p.id % 2 ? 1 : -1;
      node.position.set(p.x + raz * Math.sin(time * 57 + p.id), p.y + raz * 0.6 * Math.sin(time * 71), 0);
      test.rotation.set(esik * 0.5, 0, o * esik * 1.1 + raz * 0.35 * Math.sin(time * 49));
      fajta.forEach((g, f) => (g.visible = f === p.f));
      {
        const w = Math.max(0.3, p.w - 0.36);
        kozep[p.f].scale.x = w; vegek[p.f].forEach((g, n) => (g.position.x = (n ? 1 : -1) * (p.w / 2 - 0.18)));
      }
      if (p.f === 1) {
        const u = p.k ? clamp01(1 - p.k / REPED) : 0;
        repedes.forEach((m, i) => { m.position.x = (i - 3) * 0.17 * (1 + 1.4 * u); m.scale.set(1 + 1.6 * u, 1.05, 1); });
        tapasz.position.x = p.w * 0.28;
      }
    },
  };
}

/** Savtorony: barackszínű esti égbe nyúló torony, alatta a mindent elborító sav. */
export function torony(): View<DontoState> {
  const root = new Group(), shot: Shot = { x: 0, y: KOZEP, z: 0, width: 19.9, height: 11.2, pitch: 4, fov: 22 };
  const hatter = taj(root), fal = torzs(root), sav = savto(root, 64, 30, T.sav), torott = letort(root);
  const polcok = Array.from({ length: 22 }, () => polcKeszlet(root));

  // ---------------------------------------------------------- a csapdák
  const bardok = Array.from({ length: 1 }, () => {
    const o = ujBard(root, BARD.hossz, 1.9), iv = new Mesh(new RingGeometry(BARD.hossz - 1.05, BARD.hossz + 0.1, 40, 1, -Math.PI / 2 - BARD.ki, BARD.ki * 2), jel(SZIN.sotet, 0.12));
    root.add(iv);
    box(o.node, T.kek2, 0, 0.1, -0.9, 0.5, 0.5, 1.8, 0.12);
    return Object.assign(o, { iv });
  });
  const rugok = Array.from({ length: 3 }, () => ujRugo(root, RUGO_R, JELZES.rugo)), tasak = ujTasak(root);
  for (const m of [tasak.gyuru]) m.scale.setScalar(0.8);

  // ------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch), csontok = COLORS.map((c) => csontvaz(root, c)), kedv = new Kedv(COLORS.length);
  for (const c of cimkek) { (c.mesh.material as Mesh['material'] & { depthTest: boolean }).depthTest = false; c.mesh.renderOrder = 30; }
  const gejzirek = COLORS.map(() => {
    const node = put(root, new Group()), anyag = zsele(SZIN.sav, { atlatszo: 0.93 }), test = oszlop(node, SZIN.sav, 0, 0, 0, 0.5, 1), fej = oval(node, SZIN.sav, 0, 0, 0, 0.8, 0.5, 0.8);
    test.material = fej.material = anyag as never;
    const hab = Array.from({ length: 5 }, (_, i) => { const a = i * 1.26; return oval(node, SZIN.hab, Math.cos(a) * 0.6, 0, Math.sin(a) * 0.5, 0.28); });
    return { node, test, fej, hab, le: 0 };
  });
  // Rángatás: a két játékos között telő gyűrű, és az áldozat fölött, hányat kell még ráznia.
  const huzas = COLORS.map((c) => {
    const node = put(root, new Group()), alap = put(node, new Mesh(new CircleGeometry(0.42, 28), jel(ink, 0.92))), iv = put(node, new Mesh(new RingGeometry(0.2, 0.36, 36, 1, 0, Math.PI * 2), jel(c, 1)), 0, 0, 0.01);
    alap.renderOrder = 31; iv.renderOrder = 32;
    for (const m of [alap, iv]) m.material.depthTest = false;
    return { node, iv };
  });
  let lejjebb = 0.75;
  const razd = [0, 1, 2].map(() => { const p = lcd(root, 2.5, 0.9, 0, 0, KINT + 1, shot.pitch); (p.mesh.material as Mesh['material'] & { depthTest: boolean }).depthTest = false; p.mesh.renderOrder = 33; return p; });
  const razdRajz = (n: number, db: number) => razd[n].draw('R' + db, (c, w, h) => {
    c.fillStyle = ink; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.3); c.fill();
    c.font = `900 ${h * 0.8}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff1c9'; c.fillText('RÁZD! ' + db, w / 2, h * 0.55, w * 0.9);
  });

  /** Szöveg nélküli gombjel: ugró nyíl egy kerek gombon. */
  const gombRajz = (n: number, color: string) => razd[n].draw('G' + color, (c, w, h) => {
    const x = w / 2, y = h / 2, q = h * 0.46;
    for (const [m, col] of [[1, ink], [0.88, '#fff8ea'], [0.72, color]] as const) { c.fillStyle = col; c.beginPath(); c.arc(x, y, q * m, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = ink; c.lineWidth = q * 0.26; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x - q * 0.34, y - q * 0.02); c.lineTo(x, y - q * 0.38); c.lineTo(x + q * 0.34, y - q * 0.02); c.moveTo(x, y - q * 0.3); c.lineTo(x, y + q * 0.42); c.stroke();
  });

  // A kiesettek két felhője.
  const felhok = [-1, 1].map((o) => {
    const g = put(root, new Group(), o * (FELHO.x + FELHO.koz), FELHO.y, 0);
    for (const [x, r] of [[-1.5, 0.62], [-0.6, 0.8], [0.45, 0.78], [1.45, 0.6]]) oval(g, T.felho, x, -0.55, -0.2, r, r * 0.68, 0.9);
    box(g, T.felho, 0, -0.32, 0, 3.6, 0.64, 1.7, 0.3);
    ossze(g);
    g.scale.setScalar(0.001);
    return g;
  });
  // Léghajó a felirattal: a kép bal szélén lebeg.
  const hajo = put(root, new Group(), -7.5, 4, 1.4);
  hajo.scale.setScalar(0.72);
  { const g = put(hajo, new Group()); oval(g, T.krem, 0, 1.55, -0.3, 2.3, 0.95, 0.95); rim(g, T.barack, 0, 1.55, -0.3, 0.9, 0.1).rotation.y = Math.PI / 2; oval(g, T.barack, 2.15, 1.55, -0.3, 0.3); for (const r of [0, Math.PI / 2]) box(g, T.barack, -2.1, 1.55, -0.3, 0.9, 1.5, 0.12, 0.05).rotation.x = r; for (const o of [-1, 1]) oszlop(g, T.fa2, o * 1.6, 0.65, -0.1, 0.04, 0.7); ossze(g); }
  // Nyugodt zománctábla: csak a döntő neve, a teendőt a bemelegítés mondja el.
  { const g = put(hajo, new Group()); box(g, T.kek2, 0, 0, -0.17, 5, 1.16, 0.3, 0.16); box(g, white, 0, 0, -0.02, 4.72, 0.9, 0.14, 0.1); ossze(g); felirat(hajo, FINALS.torony, 4.3, 0.8, 0, 0, 0.09, ink); }

  const loccs = new Zapor(150, 'csepp', 0.5), szilank = new Zapor(40, 'szilank', 0.8);
  root.add(loccs.mesh, szilank.mesh);

  let szakasz = 0, remeg = 0, savY = 0, dolt = 9, dolY = 0, utolso: Polc[] = [], elozoIdo = -1;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Helyenként: milyen mélyen áll a képen, a lengése, és hol volt a talpa. */
  const zk = COLORS.map(() => 0), leng = COLORS.map(() => 0), lengV = COLORS.map(() => 0), voltx = COLORS.map(() => 0), lab = COLORS.map(() => new Vector3());
  const kezek: [Vector3, Vector3][] = COLORS.map(() => [new Vector3(), new Vector3()]), nyul = COLORS.map(() => 9);
  const volt = COLORS.map(() => 0);

  const csobban = (x: number, db: number, ero: number, z = 0.6) => { loccs.burst(x, savY + 0.2, z, db, SZIN.sav, ero * 0.55, 0.24, savY, 1.5); loccs.burst(x, savY + 0.2, z, db >> 1, SZIN.hab, ero * 0.4, 0.16, savY, 1.9); };
  function reset() {
    szakasz = 0; remeg = 0; dolt = 9; utolso = []; elozoIdo = -1;
    for (const l of [polcok, bardok, rugok]) for (const o of l) o.id = -1;
    for (const f of felhok) f.scale.setScalar(0.001);
    zk.fill(0); leng.fill(0); lengV.fill(0); nyul.fill(9); volt.fill(0);
    fal.reset(); kedv.reset(); loccs.clear(); szilank.clear();
  }

  return {
    root, shot, background: T.eg1, shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (e.type === 'cue' && e.cue === 'ajto') remeg = Math.max(remeg, 0.22);
      if (e.type === 'cue' && e.cue === 'puki') remeg = Math.max(remeg, 0.35);
      if (!p) return;
      if (e.type === 'fell') { csobban(p.x, 26, 9); remeg = Math.max(remeg, 0.15); }
      else if (e.type === 'grab') { nyul[e.slot] = 0; if (e.cue) particles.burst(p.x, p.y + 1.9, KINT, 5, '#ffffff', 3); }
      else if (e.type === 'drop') particles.burst(p.x, p.y + 1, KINT, 12, COLORS[e.slot], 5);
      else if (e.type === 'hit') particles.burst(p.x, p.y + 1, 0.8, 12, e.by === undefined ? '#ffffff' : COLORS[e.slot], 5);
      else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, p.y + 1.4, 0.8, 16, SZIN.sziv, 6); particles.burst(p.x, p.y + 1.4, 0.8, 10, '#ffffff', 7); }
      else if (e.type === 'safe') particles.burst(p.x, p.y + 0.4, 0.8, 8, '#ffffff', 5);
    },
    update(s, { poses, figures, time, dt, particles }) {
      const t = s.torony;
      if (!t) return;
      const elso = szakasz === 0 || s.t < elozoIdo, meret = playerScale('donto', figures.filter((f) => !f.out).length), vege = s.phase === 'vege';
      elozoIdo = s.t;
      loccs.update(dt); szilank.update(dt);
      const sor = t.polcok.map(kibont), csucs = sor.find((p) => p.f === 2);
      savY = t.sav;
      if (t.szakasz !== szakasz) {
        if (!elso) {
          remeg = 0.5;
          if (t.szakasz === 3) { dolt = 0; dolY = (csucs?.y ?? 6.6) + 0.2; szilank.burst(0, dolY, -1, 26, T.krem, 8, 0.34, savY); }
        }
        szakasz = t.szakasz;
      }
      sav.mutat(savY, time, 0, 0); sav.mesh.scale.y = 1.5; sav.mesh.position.z = 9;
      hatter.mutat(t.ut, savY, time);
      const jon = t.valt > 0 && t.szakasz < 3 ? 1 - t.valt / 3 : 0;
      fal.mutat(t.ut, csucs ? csucs.y : null, t.szakasz > 1, time, dt, elso, (x) => csobban(x, 16, 8, -1), jon);
      // Oldalra dől és a savba zuhan a torony letört teteje.
      dolt += dt;
      torott.visible = dolt < 2.6;
      if (torott.visible) {
        const u = dolt, b = Math.min(2.2, 0.25 * u + 1.15 * u * u), elotte = torott.position.y;
        torott.rotation.z = -b * 0.8; torott.position.set(2.4 * smooth(u / 0.8) + u * u * 2.6, dolY - Math.max(0, u - 0.45) ** 2 * 11, -4);
        if (elotte > savY && torott.position.y <= savY) { csobban(torott.position.x, 44, 15, -1); csobban(torott.position.x + 2.5, 24, 11, -1); remeg = 0.5; }
      }

      // --------------------------------------------------------- polcok
      parosit(polcok, sor).forEach((p, n) => polcok[n].mutat(p, time));
      // Ami le fog törni, az előbb egyre jobban remeg, és porzik.
      if (t.valt) for (const [n, o] of polcok.entries()) if (o.node.visible && (!csucs || o.id === csucs.id)) {
        o.node.position.x += (0.02 + 0.04 * (1 - t.valt / 3)) * Math.sin(time * 50 + n);
        if (Math.random() < dt * 2.5) particles.dust(o.node.position.x + (Math.random() - 0.5) * 3, o.node.position.y - 0.4, 0.5, 2, 0.8);
      }
      for (const p of utolso) if (!sor.some((q) => q.id === p.id) && p.y < savY + 1.4 && p.k < 0 && !elso) csobban(p.x, 9, 6);
      for (const p of sor) if (p.k < 0 && p.k > -0.12) {
        const v = utolso.find((q) => q.id === p.id);
        if (!v || v.k < 0) continue;
        szilank.burst(p.x, p.y, 0.3, 9, p.f === 1 ? T.homok : white, 5, 0.2, savY); particles.dust(p.x, p.y - 0.2, 0.4, 6, 2.6);
      }
      utolso = sor;

      // -------------------------------------------------------- csapdák
      parosit(bardok, t.bardok).forEach((b, n) => {
        const o = bardok[n];
        o.iv.visible = !!b;
        if (!b) { o.mutat(false); return; }
        const be = b.k > 0 ? smooth((JELZES.bard - b.k) / 0.35) : 1, ki = -b.k > BARD.ido * BARD.db - 0.35 ? smooth((-b.k - BARD.ido * BARD.db + 0.35) / 0.35) : 0;
        const raz = b.k > 0 && b.k < 0.7 ? 0.05 * Math.sin(time * 60) * (1 - b.k) : 0;
        o.mutat(true, b.x, b.y + (1 - be) * 5 + ki * 5, KINT - 0.15, bardSzog(b) + raz);
        o.iv.position.set(b.x, b.y, KINT - 0.25);
        o.iv.material.opacity = be * (1 - ki) * (b.k > 0 ? 0.24 + 0.08 * Math.sin(time * 9) : 0.18);
      });
      parosit(rugok, t.rugok).forEach((f, n) => rugok[n].mutat(!!f, f?.x, f?.y, 0, f?.k));
      tasak.mutat(!!t.tasak, t.tasak?.x, t.tasak?.y, 0.1, time);
      if (t.tasak) { tasak.gyuru.scale.multiplyScalar(0.8); tasak.node.scale.setScalar(0.92); }
      // ------------------------------------------------------ játékosok
      let kiirt = 0;
      const rend = poses.map((_, i) => i).sort((a, b) => melyseg(t.fog, a) - melyseg(t.fog, b)), lancban = leghosszabb(t.fog, s.lives);
      for (const i of rend) {
        const p = poses[i], f = figures[i], n = s.lives[i], cs = csontok[i], ci = cimkek[i], gz = gejzirek[i], hz = huzas[i], [mod, kit, ero, razva] = t.fog[i];
        cs.node.visible = ci.mesh.visible = gz.node.visible = hz.node.visible = false;
        p.clip = null; p.floor = null;
        if (!f || f.out || n < 0) continue;
        const baj = t.baj[i], ota = t.ota[i];
        nyul[i] += dt;
        if (mod === 4 && !vege) {
          if (ero < CSONT) {
            p.node.visible = false; cs.node.visible = true;
            const u = smooth(ero / 0.18) * (1 - smooth((ero - CSONT + 0.16) / 0.16));
            cs.node.position.set(p.x, savY - 2.4 + 2.35 * u, 0.9); cs.node.scale.setScalar(1.15 * meret / 0.84); cs.integet(ero);
            volt[i] = 4;
            continue;
          }
          // Gejzír: vastag savoszlop, a tetején pörög a figura.
          const u = clamp01((ero - CSONT) / GEJZIR);
          if (volt[i] === 4) { volt[i] = 0; csobban(p.x, 30, 12); }
          gz.le = 0;
          oszlopot(gz, p.x, p.y, 1, time);
          p.node.visible = true; p.node.rotation.x = -u * Math.PI * 4; p.node.position.z = zk[i] = 0.9; p.clip = 'Fall';
          continue;
        }
        volt[i] = mod;
        // A gejzír lecsillapodik, miután kitette a gazdáját.
        gz.le += dt;
        if (gz.le < 0.35 && !elso) oszlopot(gz, p.x, Math.max(savY, p.y - 1 - gz.le * 26), 1 - gz.le / 0.35, time);
        p.node.visible = true;
        if (n === 0) { p.floor = FELHO.y; p.node.rotation.x = p.node.rotation.z = 0; p.node.rotation.y = p.x > 0 ? -0.5 : 0.5; p.clip = kedv.valt(i, lancban > 2 || vege || t.baj.some((b, j) => b === 'csont' && t.ota[j] < 1.3) ? 'Laugh' : ota < 3 ? 'Sad' : 'Idle', dt, 6); continue; }

        const fogoja = t.fog.findIndex(([m, k], j) => m === 2 && k === i && s.lives[j] > 0), allo = mod === 0 && !f.air;
        // Aki ugrik vagy lóg, a polcok előtt van; aki áll, a polcon. Így senki sem megy át semmin.
        const cel = allo ? 0 : mod === 3 ? KINT * (1 - smooth((ero / MASZIK - 0.55) / 0.45)) : KINT;
        zk[i] += (cel - zk[i]) * (1 - Math.exp(-(mod === 3 ? 40 : allo ? 16 : 24) * dt));
        const alatt = sor.reduce((m, q) => (q.k >= 0 && q.y <= p.y + 0.15 && Math.abs(q.x - p.x) < q.w / 2 + 0.25 && q.y > m ? q.y : m), -99);
        p.floor = alatt > savY ? alatt : null;
        // Lengés: a kéz a tengely, a mozgás és a rángatás lendíti.
        const vx = (p.x - voltx[i]) / Math.max(dt, 0.004); voltx[i] = p.x;
        if (mod === 1 || mod === 2) {
          const kap = mod === 2 ? 1.6 * Math.sin(time * 21 + i) : fogoja >= 0 ? 0.8 * Math.sin(time * 19) + (razva ? 1.4 * Math.sin(time * 33) : 0) : 0;
          lengV[i] += (-42 * leng[i] - 3.2 * lengV[i] + Math.max(-6, Math.min(6, vx)) * 0.5 + kap * 2.6) * dt; leng[i] = Math.max(-0.5, Math.min(0.5, leng[i] + lengV[i] * dt));
        } else { leng[i] *= Math.exp(-12 * dt); lengV[i] = 0; }
        const node = p.node;
        node.position.z = zk[i]; node.rotation.x = 0; node.rotation.z = 0;
        let clip: Clip = 'Idle';
        if (mod === 1 || mod === 2) {
          const fent = mod === 2 ? lab[kit] : null, polc = mod === 1 ? sor.find((q) => q.id === kit) : null;
          const hx = fent ? fent.x : p.x, hy = fent ? fent.y : (polc?.y ?? p.y + LOG * meret / ALAPMERET), hz2 = fent ? fent.z : ELOL + 0.06, hossz = Math.max(0.4, hy - p.y);
          // A test a kéz alatt leng, a két kéz pontosan a szélen vagy a bokán marad.
          node.position.set(hx + Math.sin(leng[i]) * hossz + (fent ? p.x - hx : 0) * 0.3, hy - Math.cos(leng[i]) * hossz, zk[i] + (fent ? 0.12 : 0)); node.rotation.z = leng[i];
          // Lógva megnyúlik, mint a rágó.
          node.rotation.y = 0; node.scale.y *= 1.1 + 0.05 * Math.sin(time * 5 + i); node.scale.x *= 0.95;
          const sz = fent ? 0.17 : 0.4;
          const kz = fent ? hy : hy - 0.12;
          kezek[i][0].set(hx + sz, kz, hz2); kezek[i][1].set(hx - sz, kz, hz2);
          p.hold = { points: kezek[i], lean: 0, away: 1 };
          clip = fogoja >= 0 ? 'Fall' : mod === 2 ? 'Fall' : ota > 0 && hy < savY + LOG + 0.5 ? 'Fall' : 'Idle';
        } else if (mod === 3) {
          const polc = sor.find((q) => q.id === kit), y = polc?.y ?? p.y;
          node.rotation.y = 0;
          if (ero < MASZIK * 0.75) { kezek[i][0].set(p.x + 0.42, y, ELOL + 0.05); kezek[i][1].set(p.x - 0.42, y, ELOL + 0.05); p.hold = { points: kezek[i], lean: 0, away: 1 }; }
          clip = 'Jump';
        } else {
          const fel = t.bardok.some((b) => b.k > 0 && Math.abs(b.y - BARD.hossz - p.y) < 1.2);
          clip = s.win.includes(i) ? 'Win' : f.stunned ? (ota > 0.45 ? 'Dizzy' : 'Hit') : f.air ? (f.vy < -9 ? 'Fall' : 'Jump') : Math.abs(f.vx) > 1.2 ? 'Run' : fel || fogoja >= 0 ? 'Fear' : s.phase === 'be' ? 'Wave' : 'Idle';
          // Kapás a levegőbe: a két keze fölcsap, akkor is, ha nem fog semmit.
          if (nyul[i] < 0.26) { const u = Math.sin(clamp01(nyul[i] / 0.26) * Math.PI), y = p.y + (1.1 + 0.95 * u) * meret / 0.84; kezek[i][0].set(p.x + 0.3, y, zk[i] + 0.35); kezek[i][1].set(p.x - 0.3, y, zk[i] + 0.35); p.hold = { points: kezek[i], lean: 0, away: 1 }; node.rotation.y *= 0.4; }
          if (fogoja >= 0) { node.rotation.y = 0; node.rotation.z = 0.12 * Math.sin(time * 24) + (razva ? 0.16 * Math.sin(time * 41) : 0); node.position.z = 0.25; }
          if (baj === 'rugo' && f.air && ota < 1.4) node.rotation.x = Math.PI * 4 * smooth(ota / 1.1);
          if (baj === 'papir' && ota < 1.6) {
            // Papírvékonyra vágva, falevélként hintázva hull, aztán visszapöndörödik.
            const v = ota < 1.2 ? smooth(ota / 0.06) : Math.exp(-8 * (ota - 1.2)) * Math.cos(20 * (ota - 1.2));
            node.scale.z *= Math.max(0.06, 1 - 0.94 * v); node.scale.x *= 1 + 0.12 * v; node.rotation.y = 1.25 * Math.sin(ota * 7) * v; node.rotation.z = (f.air ? 0.75 : 0.2) * Math.sin(ota * 5.2) * v;
          }
          if (baj === 'fej' && ota < 0.5) { const v = reng(ota, 16, 6); node.scale.y *= 1 - 0.45 * Math.abs(v); node.scale.x *= 1 + 0.3 * Math.abs(v); }
          if ((baj === 'rant' || baj === 'raz') && f.air && ota < 0.7) node.rotation.z = Math.sin(ota * 17) * 0.55 * (1 - ota / 0.7);
        }
        // A bokája: ide kapaszkodik, aki alatta lóg.
        const c0 = Math.cos(node.rotation.z), s0 = Math.sin(node.rotation.z), b0 = 0.14;
        lab[i].set(node.position.x - s0 * b0, node.position.y + c0 * b0, node.position.z + 0.12);
        p.clip = kedv.valt(i, clip, dt, 0);
        // Csak a legalsó húz: a többieket épp húzzák.
        if (mod === 2 && fogoja < 0) {
          hz.node.visible = true; hz.node.position.set(lab[kit].x - 0.72 * meret / 0.84, lab[kit].y, KINT + 0.9);
          hz.iv.geometry.setDrawRange(0, Math.floor(36 * clamp01(ero)) * 6); hz.node.scale.setScalar(1 + 0.15 * Math.sin(time * 26) * ero);
        }
        // Csak annak szól, akit éppen húznak: a lánc fölső tagjainak nem kell külön tábla.
        if (fogoja >= 0 && t.fog.every(([m, k], j) => m !== 2 || k !== fogoja || s.lives[j] <= 0) && kiirt < 3) {
          const db = Math.max(1, RANT.raz + RANT.tobb * (hosszLe(t.fog, i, s.lives) - 1) - razva), m = razd[kiirt].mesh, x = node.position.x;
          // Ha a szomszédjában is húznak valakit, kétfelé állnak a jelek.
          const bal = t.fog.some(([m2, k2], j) => m2 === 2 && s.lives[j] > 0 && k2 !== i && t.fog[k2][0] !== 2 && poses[k2].x > x && poses[k2].x - x < 4.4), o = bal ? -1 : 1, k = meret / 0.84;
          if (s.bemutato) {
            razdRajz(kiirt, db);
            m.position.set(x + o * 1.75 * k, node.position.y + 1.15 * k, KINT + 1); m.scale.setScalar((0.85 + 0.08 * Math.sin(time * 14)) * k);
          } else {
            // Rajt után csak egy kis, ugráló gomb: nyomkodd!
            gombRajz(kiirt, COLORS[i]);
            const ugrik = Math.abs(Math.sin(time * 11));
            m.position.set(x + o * 0.95 * k, node.position.y + (1.45 + 0.28 * ugrik) * k, KINT + 1); m.scale.set((1.05 - 0.08 * ugrik) * k, (0.92 + 0.16 * ugrik) * k, 1);
          }
          kiirt++;
        }
        // Védett: a címkéje lüktet.
        ci.mesh.visible = true; ci.mutat(n);
        ci.mesh.scale.setScalar((s.ved[i] ? 0.62 + 0.1 * Math.sin(time * 18) : 0.6) * (meret / 0.84) ** 0.5);
        if (mod === 1 || mod === 2) ci.mesh.position.set(node.position.x + 0.05, node.position.y + 0.62 * meret / 0.84, KINT + 0.95);
        else ci.mesh.position.set(node.position.x, Math.max(savY + 0.2, node.position.y - (f.air ? 0.05 : 0.2)), KINT + 0.5);
      }
      for (let k = 0; k < 3; k++) razd[k].mesh.visible = k < kiirt;
      felhok.forEach((g, n) => { const van = s.lives.some((l, i) => l === 0 && Math.sign(poses[i].x) === (n ? 1 : -1) && t.fog[i][0] !== 4); g.scale.setScalar(g.scale.x + ((van ? 1 : 0.001) - g.scale.x) * (1 - Math.exp(-6 * dt))); g.visible = g.scale.x > 0.02; });

      // ---------------------------------------------- léghajó és rázkódás
      hajo.position.y = 4 + 0.12 * Math.sin(time * 0.9); hajo.rotation.z = 0.02 * Math.sin(time * 1.3);
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 0.5;
      shot.x = r * Math.sin(time * 71); 
      // A bemelegítésnél lejjebb néz, hogy a legalsó polcon állók is teljesen látszódjanak.
      lejjebb += ((s.bemutato ? 0.75 : 0) - lejjebb) * (1 - Math.exp(-2 * dt));
      shot.y = KOZEP - lejjebb + r * Math.sin(time * 83 + 1);
    },
  };
}

type Fog = readonly (readonly [number, number, number, number])[];
/** Hányadik láncszem fölülről: a fölötte lévő helye kell előbb. */
function melyseg(fog: Fog, i: number): number { let n = 0; for (let k = i; fog[k][0] === 2 && n < 6; k = fog[k][1]) n++; return n; }
/** Hányan lógnak alatta. */
function hosszLe(fog: Fog, i: number, lives: readonly number[]): number { let n = 0; for (let k = i; n < 6; n++) { const j = fog.findIndex(([m, q], z) => m === 2 && q === k && lives[z] > 0); if (j < 0) break; k = j; } return n; }
function leghosszabb(fog: Fog, lives: readonly number[]): number { let m = 0; fog.forEach(([mod], i) => { if (mod === 2 && lives[i] > 0) m = Math.max(m, melyseg(fog, i) + 1); }); return m; }
/** A gejzír oszlopa a savtól a figura talpáig. */
function oszlopot(g: { node: Group; test: Object3D; fej: Object3D; hab: Object3D[] }, x: number, y: number, ero: number, time: number): void {
  g.node.visible = ero > 0.02;
  g.node.position.set(x, 0, 0.9);
  const h = Math.max(0.2, y + 1), w = ero * (1 + 0.12 * Math.sin(time * 37));
  g.test.scale.set(0.5 * w, h, 0.5 * w); g.test.position.y = y - h / 2;
  g.fej.position.y = y - 0.1; g.fej.scale.set(0.85 * w, 0.42 * w, 0.8 * w);
  g.hab.forEach((o, i) => { o.position.y = y - 0.25 + 0.16 * Math.sin(time * 23 + i * 2); o.scale.setScalar(0.27 * ero); });
}
