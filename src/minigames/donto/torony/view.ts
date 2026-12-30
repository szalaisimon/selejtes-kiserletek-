import { Group, Mesh, PlaneGeometry, RingGeometry, type MeshBasicMaterial, type Object3D } from 'three';
import { FINALS } from '../../../shared/dontok.ts';
import { playerScale } from '../../../shared/modes.ts';
import { COLORS, type WorldEvent } from '../../../shared/protocol.ts';
import { box, cap, ink, oval, put, rim, white } from '../../asztal.ts';
import { Kedv, Zapor, zsele } from '../../formak.ts';
import { clamp01, smooth } from '../../kozos.ts';
import type { Clip, Shot, View, ViewContext } from '../../view.ts';
import { eletCimkek } from '../cimke.ts';
import { csontvaz, fekvo, jel, nezore, oszlop, parosit, reng, rugo as ujRugo, savto, SZIN, tasak as ujTasak } from '../kellek.ts';
import type { DontoState } from '../state.ts';
import { felirat, letort, ossze, T, taj, torzs } from './diszlet.ts';
import { AGYU, ALAPMERET, CSAP, CSONT, FEL, FELHO, kibont, RUGO, SULY, SZEL, TALP, tavol, TETO, type Loves, type Polc } from './state.ts';

/** A kép közepe: a kamera és a küzdőtér is végig egy helyben áll. */
const KOZEP = 3.95, KEP = { width: 22, height: 12.4 };
/** Mindenki a polcok előtt pattog, játékosonként kicsit más mélységben: így senki sem megy át semmin. */
const HAJO = 8.6;
const melyen = (i: number) => 1.15 + i * 0.3;

/** Egy polc: fehér lap, színes él, két gömbölyű vég. A szélessége képkockánként állítható, a végei nem torzulnak. Pattanáskor beereszkedik. */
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
  // Repedés: cikcakk az élen. A repedő polcon mindig ott van, a szilárdon csak az első ZUHANÁS után.
  const repedes = put(test, new Group()), cikk = Array.from({ length: 7 }, (_, i) => { const m = box(repedes, SZIN.sotet, 0, -0.17, 0.57, 0.08, 0.27, 0.05, 0.01); m.rotation.z = i % 2 ? 0.75 : -0.75; m.castShadow = false; return m; });
  const tapasz = put(fajta[1], new Group());
  for (const r of [0.7, -0.7]) box(tapasz, '#fbeedd', 0, -0.15, 0.6, 0.62, 0.17, 0.05, 0.02).rotation.z = r;
  // A csúcs: kockás él és alatta kúpos talapzat.
  for (let i = 0; i < 7; i++) if (i % 2 === 0) box(fajta[2], white, (i - 3) * 0.3, -0.24, 0.54, 0.3, 0.22, 0.03, 0.01).castShadow = false;
  const talp = put(fajta[2], new Group());
  oszlop(talp, T.krem, 0, -0.75, -1.2, 0.95, 0.9); oszlop(talp, T.barack, 0, -1.35, -1.9, 1.9, 0.5); oszlop(talp, T.krem2, 0, -1.75, -2.6, 2.5, 0.5); rim(talp, T.kek2, 0, -1.1, -1.5, 1.35, 0.12).rotation.x = Math.PI / 2;
  ossze(talp);
  let dip = 0, dipV = 0, billen = 0, no = 1;
  return {
    id: -1, node,
    /** Új polc: `kesz` esetén már ott volt, különben kinő. */
    kezd(kesz: boolean) { dip = dipV = billen = 0; no = kesz ? 1 : 0; },
    /** Ráérkeztek: `ero` 1 egy sima pattanás. `o`: a közepétől merre. */
    lok(ero: number, o: number) { dipV -= 3.4 * ero; billen += o * 0.035 * ero; },
    get dip() { return dip; },
    mutat(p: Polc | undefined, time: number, dt: number) {
      node.visible = !!p;
      if (!p) return;
      const h = Math.min(dt, 1 / 30);
      dipV += (-420 * dip - 17 * dipV) * h; dip = Math.max(-0.4, dip + dipV * h); billen *= Math.exp(-7 * h); no = Math.min(1, no + dt / 0.22);
      const esik = p.k < 0 ? -p.k : 0, raz = p.k > 0 ? 0.05 : 0, o = p.id % 2 ? 1 : -1, faj = p.f === 3 ? 0 : p.f;
      node.position.set(p.x + raz * Math.sin(time * 57 + p.id), p.y + dip + raz * 0.6 * Math.sin(time * 71), 0);
      node.scale.setScalar(no < 1 ? Math.max(0.01, smooth(no) + 0.25 * Math.sin(no * Math.PI)) : 1);
      test.rotation.set(esik * 0.5, 0, o * esik * 1.1 - billen);
      fajta.forEach((g, f) => (g.visible = f === faj));
      const w = Math.max(0.3, p.w - 0.36);
      kozep[faj].scale.x = w; vegek[faj].forEach((g, n) => (g.position.x = (n ? 1 : -1) * (p.w / 2 - 0.18)));
      repedes.visible = p.f === 1 || p.f === 3;
      if (repedes.visible) cikk.forEach((m, i) => { m.position.x = (i - 3) * (p.f === 3 ? 0.21 : 0.17); m.scale.setScalar(p.f === 3 ? 1.12 : p.k ? 1.5 : 1); });
      if (p.f === 1) tapasz.position.x = p.w * 0.3;
    },
  };
}

/** Vassúly a kiesőktől: billeg fent, aztán leszakad. Előre látszik, hová esik. */
function sulyKeszlet(root: Object3D) {
  const node = put(root, new Group()), g = put(node, new Group()), vas = '#39424f', r = SULY.r;
  oszlop(g, vas, 0, r * 0.62, 0, r * 0.95, r * 1.2); oszlop(g, '#525d6c', 0, r * 1.28, 0, r * 0.62, r * 0.18); rim(g, SZIN.fem2, 0, r * 1.62, 0, r * 0.34, 0.1);
  ossze(g);
  felirat(node, 'BUMM', 1.35, 0.62, 0, r * 0.62, r * 0.97, '#fff1c9');
  const csik = put(root, new Mesh(new PlaneGeometry(r * 1.7, 1), jel(SZIN.sotet, 0.12)));
  return {
    id: -1, node,
    mutat(s: { x: number; y: number; k: number } | undefined, sav: number, time: number) {
      node.visible = !!s; csik.visible = !!s && s.k > 0;
      if (!s) return;
      const be = s.k > 0 ? smooth((SULY.jelzes - s.k) / 0.3) : 1, u = s.k > 0 ? 1 - s.k / SULY.jelzes : 0;
      node.position.set(s.x, s.y - 0.7 + (1 - be) * 3, 2.1); node.rotation.z = s.k > 0 ? (0.08 + 0.12 * u) * Math.sin(time * (9 + 16 * u)) : 0;
      node.scale.set(s.k > 0 ? 1 : 0.92, s.k > 0 ? 1 : 1.16, 1);
      csik.position.set(s.x, (s.y + sav) / 2, 0.8); csik.scale.y = Math.max(0.1, s.y - sav); csik.material.opacity = be * (0.13 + 0.07 * Math.sin(time * 14));
    },
  };
}

/** Savágyú az egyik oszlopon: a célzott magasságba csúszik, felfújódik, és lő. Halvány sáv mutatja, hol fog átmenni a lövés. */
function agyuKeszlet(root: Object3D, o: -1 | 1) {
  const node = put(root, new Group(), o * (FEL + 0.15), 4, 1.9), test = put(node, new Group()), cso = put(test, new Group());
  { const g = put(cso, new Group()); for (const [x, r, h, c] of [[-0.05, 0.62, 0.9, T.kek], [-0.62, 0.46, 0.5, T.krem], [-0.98, 0.56, 0.26, T.kek2]] as const) { const m = oszlop(g, c, o * x, 0, 0, r, h); m.rotation.z = Math.PI / 2; } rim(g, T.barack, 0, 0, 0, 0.64, 0.09).rotation.y = Math.PI / 2; ossze(g); }
  box(test, T.krem2, 0, 0, -0.35, 0.5, 1.5, 0.7, 0.16);
  // Üvegtartály a tetején: ahogy töltődik, úgy emelkedik benne a sav.
  const sav = oval(test, SZIN.sav, 0, 0.72, 0.1, 0.36), uveg = oval(test, white, 0, 0.72, 0.1, 0.46);
  uveg.material = jel('#ffffff', 0.35) as never; uveg.castShadow = false;
  const csik = put(root, new Mesh(new PlaneGeometry(1, 2 * AGYU.r), jel(SZIN.sav, 0.3)));
  const golyo = put(root, new Group()), mag = oval(golyo, SZIN.sav, 0, 0, 0, AGYU.r), farok = [0.38, 0.27, 0.17].map((r, i) => oval(golyo, i ? SZIN.hab : SZIN.sav, o * (0.55 + i * 0.36), 0, 0, r));
  mag.material = zsele(SZIN.sav, { atlatszo: 0.95 }) as never;
  let y = 4, rug = 9, id = -1, volt = false;
  return {
    reset() { y = 4; rug = 9; id = -1; volt = false; },
    mutat(g: Loves | undefined, time: number, dt: number, elso: boolean, van: boolean, loccsan: (x: number, y: number, db: number) => void) {
      node.visible = van; rug += dt;
      const toltes = g && g.k > 0 ? 1 - g.k / AGYU.jelzes : 0;
      if (g && g.k > 0) y += (g.y - y) * (elso ? 1 : 1 - Math.exp(-9 * dt)); else if (!g) y += Math.sin(time * 0.7 + o) * 0.1 * dt;
      if (g && g.k <= 0 && (g.id !== id || !volt)) { rug = 0; loccsan(o * (FEL - 1), g.y, 12); }
      if (volt && !g) loccsan(-o * (FEL - 0.2), y, 16);
      if (g) id = g.id; volt = !!g && g.k <= 0;
      node.position.y = y;
      const remeg = toltes * toltes * 0.07;
      test.position.set(remeg * Math.sin(time * 67) + o * 0.5 * Math.max(0, reng(rug, 16, 7)), remeg * Math.sin(time * 83), 0);
      cso.scale.set(1 - 0.16 * toltes, 1 + 0.34 * toltes, 1 + 0.34 * toltes);
      sav.scale.setScalar(0.12 + 0.26 * (g && g.k <= 0 ? 0 : toltes));
      csik.visible = van && toltes > 0; golyo.visible = van && !!g && g.k <= 0;
      if (csik.visible) { const h = 2 * FEL * smooth(toltes * 2.2); csik.scale.x = Math.max(0.01, h); csik.position.set(o * (FEL - h / 2), g!.y, 0.75); csik.material.opacity = 0.2 + 0.16 * Math.abs(Math.sin(time * (7 + 9 * toltes))); }
      if (golyo.visible) { golyo.position.set(g!.x, g!.y, 2.1); const p = 1 + 0.1 * Math.sin(time * 31); mag.scale.set(AGYU.r * 1.25 * p, AGYU.r / p, AGYU.r); farok.forEach((f, i) => { f.position.y = 0.1 * Math.sin(time * 26 + i * 1.7); }); if (Math.random() < dt * 22) loccsan(g!.x + o * 0.6, g!.y, 1); }
    },
  };
}

/** Savtorony: barackszínű esti égbe nyúló torony, alatta a mindent elborító sav. */
export function torony(): View<DontoState> {
  let emel = 0;
  const root = new Group(), shot: Shot = { x: 0, y: KOZEP, z: 0, ...KEP, pitch: 4, fov: 22 };
  const hatter = taj(root), fal = torzs(root), sav = savto(root, 64, 30, T.sav), torott = letort(root);
  const polcok = Array.from({ length: 24 }, () => polcKeszlet(root));
  // A két szélső oszlop rugalmas: aki nekiugrik, azt visszadobja.
  const ruganyok = [-1, 1].map((o) => {
    const node = put(root, new Group(), o * (FEL + 0.2), 0, 1.9), g = put(node, new Group());
    oszlop(g, T.krem, 0, 6, 0, 0.1, 16); for (let i = 0; i < 9; i++) rim(g, T.kek2, 0, i * 1.5, 0, 0.17, 0.07).rotation.x = Math.PI / 2;
    ossze(g);
    return { node, o, t: 9, y: 5 };
  });
  const rugok = Array.from({ length: 6 }, () => ujRugo(root, RUGO.r, RUGO.jelzes)), tasak = ujTasak(root), sulyok = [0, 1].map(() => sulyKeszlet(root)), agyuk = ([-1, 1] as const).map((o) => ({ o, ...agyuKeszlet(root, o) }));

  // ------------------------------------------------------- a játékosok
  const cimkek = eletCimkek(root, shot.pitch), csontok = COLORS.map((c) => csontvaz(root, c)), kedv = new Kedv(COLORS.length);
  for (const c of cimkek) { (c.mesh.material as Mesh['material'] & { depthTest: boolean }).depthTest = false; c.mesh.renderOrder = 30; }
  const gejzirek = COLORS.map(() => {
    const node = put(root, new Group()), anyag = zsele(SZIN.sav, { atlatszo: 0.93 }), test = oszlop(node, SZIN.sav, 0, 0, 0, 0.5, 1), fej = oval(node, SZIN.sav, 0, 0, 0, 0.8, 0.5, 0.8);
    test.material = fej.material = anyag as never;
    const hab = Array.from({ length: 5 }, (_, i) => { const a = i * 1.26; return oval(node, SZIN.hab, Math.cos(a) * 0.6, 0, Math.sin(a) * 0.5, 0.28); });
    return { node, test, fej, hab, x: 0 };
  });
  // Csíkozás a gyors mozgás mögött: három, a farka felé elkeskenyedő sáv a játékos színében.
  const csikok = COLORS.map((c) => {
    const node = put(root, new Group()), g = new PlaneGeometry(1, 1).translate(0, 0.5, 0), pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.5) pos.setX(i, pos.getX(i) * 0.15);
    const savok = [[-0.42, 0.8], [0, 1], [0.42, 0.72]].map(([x, h], n) => { const m = put(node, new Mesh(g, jel(n === 1 ? '#fffaf0' : c, 0.6)), x, 0, 0); m.scale.set(n === 1 ? 0.5 : 0.3, h, 1); return m; });
    node.userData.nyers = true; // Pattanáskor átfordul a csík: ez nem forgás, a közös simítás ne lengesse át.
    return { node, savok, ero: 0, fel: -1 };
  });
  // Becsapódás: fekvő, táguló gyűrű.
  const gyuruk = Array.from({ length: 6 }, () => { const m = fekvo(new RingGeometry(0.72, 1, 36), jel('#fffaf0', 0.9)); root.add(m); m.visible = false; return { m, t: 9, r: 1 }; });
  let gyuruN = 0;
  const gyuruz = (x: number, y: number, z: number, r: number) => { const g = gyuruk[gyuruN++ % gyuruk.length]; g.t = 0; g.r = r; g.m.position.set(x, y + 0.08, z); };

  // A kiesettek két felhője.
  const felhok = [-1, 1].map((o) => {
    const g = put(root, new Group(), o * (FELHO.x + FELHO.koz / 2), FELHO.y, 0.4);
    for (const [x, r] of [[-1.05, 0.55], [-0.35, 0.74], [0.45, 0.7], [1.1, 0.52]]) oval(g, T.felho, x, -0.55, -0.2, r, r * 0.68, 0.9);
    box(g, T.felho, 0, -0.32, 0, 2.7, 0.64, 1.7, 0.3);
    ossze(g);
    g.scale.setScalar(0.001);
    return g;
  });
  // Léghajó a névtáblával: a torony mögött, a bal szélen lebeg.
  const hajo = put(root, new Group(), -5.6, HAJO, -5);
  hajo.scale.setScalar(0.66);
  { const g = put(hajo, new Group()); oval(g, T.krem, 0, 1.55, -0.3, 2.3, 0.95, 0.95); rim(g, T.barack, 0, 1.55, -0.3, 0.9, 0.1).rotation.y = Math.PI / 2; oval(g, T.barack, 2.15, 1.55, -0.3, 0.3); for (const r of [0, Math.PI / 2]) box(g, T.barack, -2.1, 1.55, -0.3, 0.9, 1.5, 0.12, 0.05).rotation.x = r; for (const o of [-1, 1]) oszlop(g, T.fa2, o * 1.6, 0.65, -0.1, 0.04, 0.7); ossze(g); }
  { const g = put(hajo, new Group()); box(g, T.kek2, 0, 0, -0.17, 5, 1.16, 0.3, 0.16); box(g, white, 0, 0, -0.02, 4.72, 0.9, 0.14, 0.1); ossze(g); felirat(hajo, FINALS.torony, 4.3, 0.8, 0, 0, 0.09, ink); }

  const loccs = new Zapor(150, 'csepp', 0.5), szilank = new Zapor(60, 'szilank', 0.8);
  root.add(loccs.mesh, szilank.mesh);

  let szakasz = 0, remeg = 0, savY = 0, dolt = 9, dolY = 0, utolso: Polc[] = [], elozoIdo = -1, tavolrol = 1;
  const csend = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Helyenként: a nyúlás és a dőlés kisimítva, az előző pattanás óta eltelt idő, az előző mód, és mióta áll a levegőben a ZUHANÁS előtt. */
  const nyul = COLORS.map(() => 1), dol = COLORS.map(() => 0), pat = COLORS.map(() => 9), volt = COLORS.map(() => 0), all = COLORS.map(() => 0);

  const csobban = (x: number, db: number, ero: number, z = 1.2) => { loccs.burst(x, savY + 0.2, z, db, SZIN.sav, ero * 0.55, 0.24, savY, 1.5); loccs.burst(x, savY + 0.2, z, db >> 1, SZIN.hab, ero * 0.4, 0.16, savY, 1.9); };
  const nezok = nezore();
  function reset() {
    szakasz = 0; remeg = 0; dolt = 9; utolso = []; elozoIdo = -1;
    for (const l of [polcok, rugok, sulyok]) for (const o of l) o.id = -1;
    for (const f of felhok) f.scale.setScalar(0.001);
    for (const g of gyuruk) { g.t = 9; g.m.visible = false; }
    for (const c of csikok) c.ero = 0;
    nyul.fill(1); dol.fill(0); pat.fill(9); volt.fill(0);
    for (const a of agyuk) a.reset();
    fal.reset(); kedv.reset(); loccs.clear(); szilank.clear();
  }

  return {
    root, shot, background: T.eg1, shadows: true, reset,
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (e.type === 'cue' && e.cue === 'ajto') remeg = Math.max(remeg, 0.4);
      if (!p) return;
      const z = melyen(e.slot);
      if (e.type === 'fell') { csobban(p.x, 26, 10); remeg = Math.max(remeg, 0.15); }
      else if (e.type === 'land' && e.cue) { gyuruz(p.x, p.y, z, 1.9); szilank.burst(p.x, p.y + 0.1, z, 7, white, 6, 0.17, savY); particles.dust(p.x, p.y, z, 9, 5); remeg = Math.max(remeg, 0.24); }
      else if (e.type === 'drop') { particles.dust(p.x, p.y, z, 6, 3.4); szilank.burst(p.x, p.y, 0.7, 5, T.kek, 4, 0.16, savY); }
      else if (e.type === 'hit') {
        const nagy = e.cue === 'pukk';
        if (e.cue === 'loccs') { loccs.burst(p.x, p.y + 1.1, z, 26, SZIN.sav, 8, 0.22, savY); loccs.burst(p.x, p.y + 1.1, z, 12, SZIN.hab, 6, 0.15, savY); }
        particles.burst(p.x, p.y + 1.3, z + 0.4, nagy ? 16 : 8, COLORS[e.slot], nagy ? 8 : 5);
        gyuruz(p.x, p.y + 1.2, z, nagy ? 2.3 : 1.4);
        if (nagy) { particles.burst(p.x, p.y + 1.3, z + 0.4, 12, '#ffffff', 9); remeg = Math.max(remeg, 0.34); }
      } else if (e.type === 'safe' && e.cue === 'ding') { particles.burst(p.x, p.y + 1.4, z, 16, SZIN.sziv, 6); particles.burst(p.x, p.y + 1.4, z, 10, '#ffffff', 7); }
      else if (e.type === 'safe') { particles.burst(p.x, p.y + 0.2, z, 10, '#ffffff', 6); gyuruz(p.x, p.y, z, 1.5); }
    },
    update(s, { poses, figures, time, dt, particles }) {
      const t = s.torony;
      if (!t) return;
      const elso = szakasz === 0 || s.t < elozoIdo, meret = playerScale('donto', figures.filter((f) => !f.out).length) / ALAPMERET, vege = s.phase === 'vege';
      elozoIdo = s.t;
      loccs.update(dt); szilank.update(dt);
      const sor = t.polcok.map(kibont), csucs = sor.find((p) => p.f === 2 && p.k >= 0);
      savY = t.sav;
      if (t.szakasz !== szakasz) {
        if (!elso) {
          remeg = 0.5;
          if (t.szakasz === 3) { dolt = 0; dolY = (csucs?.y ?? 6.6) + 0.2; szilank.burst(0, dolY, -1, 26, T.krem, 8, 0.34, savY); }
        }
        szakasz = t.szakasz;
      }
      sav.mutat(savY, time, 0, 0); sav.mesh.scale.y = 1.5; sav.mesh.position.z = 9;
      hatter.mutat(0, savY, time);
      const jon = t.valt > 0 && t.szakasz < 3 ? 1 - t.valt / 3 : 0;
      fal.mutat(0, csucs ? csucs.y : null, t.szakasz > 1, time, dt, elso, (x) => csobban(x, 16, 8, -1), jon);
      // Oldalra dől és a savba zuhan a torony letört teteje.
      dolt += dt;
      torott.visible = dolt < 2.6;
      if (torott.visible) {
        const u = dolt, b = Math.min(2.2, 0.25 * u + 1.15 * u * u), elotte = torott.position.y;
        torott.rotation.z = -b * 0.8; torott.position.set(2.4 * smooth(u / 0.8) + u * u * 2.6, dolY - Math.max(0, u - 0.45) ** 2 * 11, -4);
        if (elotte > savY && torott.position.y <= savY) { csobban(torott.position.x, 44, 15, -1); csobban(torott.position.x + 2.5, 24, 11, -1); remeg = 0.5; }
      }

      // --------------------------------------------------------- polcok
      parosit(polcok, sor, (o, p) => o.kezd(elso || p.k < 0 || p.f === 2 || p.y > TETO - 0.4)).forEach((p, n) => polcok[n].mutat(p, time, dt));
      // Ami le fog törni, az előbb egyre jobban remeg, és porzik.
      if (t.valt) for (const [n, o] of polcok.entries()) if (o.node.visible && (!csucs || o.id === csucs.id)) {
        o.node.position.x += (0.02 + 0.04 * (1 - t.valt / 3)) * Math.sin(time * 50 + n);
        if (Math.random() < dt * 2.5) particles.dust(o.node.position.x + (Math.random() - 0.5) * 3, o.node.position.y - 0.4, 0.5, 2, 0.8);
      }
      for (const p of utolso) if (!sor.some((q) => q.id === p.id) && p.y < savY + 1.4 && p.k < 0 && !elso) csobban(p.x, 9, 6);
      for (const p of sor) if (p.k < 0 && p.k > -0.12) {
        const v = utolso.find((q) => q.id === p.id);
        if (!v || v.k < 0) continue;
        szilank.burst(p.x, p.y, 0.6, 11, p.f === 1 ? T.homok : white, 5, 0.2, savY); particles.dust(p.x, p.y - 0.2, 0.7, 7, 2.6);
      }
      utolso = sor;

      // ------------------------------------------------ rugó, súly, tasak
      parosit(rugok, t.rugok).forEach((f, n) => { const q = f && sor.find((r) => Math.abs(r.y - f.y) < 0.03 && tavol(r, f.x) === 0), polc = q && polcok.find((o) => o.id === q.id); rugok[n].mutat(!!f, f?.x, (f?.y ?? 0) + (polc?.dip ?? 0), 0.1, f?.k); });
      parosit(sulyok, t.sulyok).forEach((f, n) => sulyok[n].mutat(f, savY, time));
      for (const a of agyuk) a.mutat(t.lovesek.find((g) => g.o === a.o), time, dt, elso, !vege, (x, y, db) => { loccs.burst(x, y, 2.1, db, SZIN.sav, db > 1 ? 7 : 1.5, 0.2, savY, 0.5); if (db > 1) loccs.burst(x, y, 2.1, db >> 1, SZIN.hab, 5, 0.14, savY, 0.5); });
      tasak.mutat(!!t.tasak, t.tasak?.x, t.tasak?.y, 0.3, time);
      for (const r of ruganyok) { r.t += dt; r.node.position.x = r.o * (FEL + 0.2 + 0.42 * reng(r.t, 34, 7)); }
      for (const g of gyuruk) { g.t += dt; const u = g.t / 0.3; g.m.visible = u < 1; if (g.m.visible) { g.m.scale.set(g.r * (0.3 + 0.7 * Math.sqrt(u)), 1, g.r * 1.6 * (0.3 + 0.7 * Math.sqrt(u))); g.m.material.opacity = 0.9 * (1 - u); } }

      // ------------------------------------------------------ játékosok
      const esett = vege || t.baj.some((b, j) => b === 'csont' && t.ota[j] < 1.3 && s.lives[j] >= 0);
      poses.forEach((p, i) => {
        const f = figures[i], n = s.lives[i], cs = csontok[i], ci = cimkek[i], gz = gejzirek[i], cv = csikok[i], [mod, ota] = t.moz[i], z = melyen(i);
        cs.node.visible = ci.mesh.visible = gz.node.visible = cv.node.visible = false;
        p.clip = null; p.floor = null;
        if (!f || f.out || n < 0) return;
        const baj = t.baj[i], bajota = t.ota[i], node = p.node;
        if (mod === 4 && (n === 0 || !vege)) {
          if (n === 0) nezok.kiesik(i);
          node.visible = false; cs.node.visible = true;
          const u = smooth(bajota / 0.12) * (1 - smooth((bajota - CSONT + 0.1) / 0.1));
          cs.node.position.set(p.x, savY - 2.4 + 2.4 * u, z); cs.node.scale.setScalar(1.15 * meret); cs.integet(bajota);
          nyul[i] = 1; volt[i] = 4; cv.ero = 0;
          return;
        }
        node.visible = true;
        if (n === 0) { p.floor = FELHO.y; node.position.z = 0.4; node.rotation.set(0, p.x > 0 ? -0.5 : 0.5, 0); const esik = nezok.erkezik(i, node, dt); p.clip = kedv.valt(i, esik ? 'Fall' : esett ? 'Laugh' : bajota < 3 ? 'Sad' : 'Idle', dt, esik ? 0 : 6); return; }

        const itt = mod === 1 ? sor.find((q) => q.k >= 0 && Math.abs(q.y - f.y) < 0.12 && tavol(q, p.x) < SZEL + 0.15) : undefined, alatt = itt && polcok.find((o) => o.id === itt.id);
        // Most ért le: a polc beereszkedik alatta, és porzik.
        if (mod === 1 && (pat[i] > ota || volt[i] !== 1)) { alatt?.lok(volt[i] === 3 ? 2.6 : 1, itt ? Math.max(-1, Math.min(1, (p.x - itt.x) / (itt.w / 2))) : 0); particles.dust(p.x, f.y, z, 4, 2.2); }
        if (volt[i] === 4) csobban(p.x, 30, 13);
        const oszl = ruganyok[p.x > 0 ? 1 : 0];
        if (Math.abs(p.x) > FEL - 0.5 && oszl.t > 0.18 && f.vx * oszl.o < -3) oszl.t = 0;
        all[i] = mod === 2 ? all[i] + dt : 0; pat[i] = ota; volt[i] = mod;
        // Gejzír: a sav oszlopa kíséri, amíg fölfelé viszi.
        if (baj === 'gejzir' && bajota < 0.62) oszlopot(gz, bajota < 0.05 ? (gz.x = p.x) : gz.x, bajota < 0.34 ? p.y : p.y - (bajota - 0.34) * 34, savY, 1 - smooth((bajota - 0.34) / 0.28), time);

        // ---------------------------- összenyomódás, megnyúlás, forgás
        const v = f.vy, csap = mod === 3;
        let cel = mod === 1 ? 1 - 0.42 * Math.sin(Math.PI * clamp01(0.25 + 0.75 * ota / TALP)) : mod === 2 ? 0.8 : csap ? 1.34 : 1 + 0.17 * clamp01((Math.abs(v) - 4) / 11);
        if (mod === 0 && v > 10 && baj !== '' && bajota < 0.3) cel += 0.14;
        nyul[i] += (cel - nyul[i]) * (1 - Math.exp(-(mod === 1 ? 70 : 26) * dt));
        let sy = nyul[i], sx = 1 / Math.sqrt(sy), forog = 0;
        const lapos = baj === 'fej' || baj === 'suly' || baj === 'agyu' ? 0.34 : baj === 'nyom' ? 0.5 : 0;
        if (lapos && bajota < lapos + 0.5) {
          // Palacsinta, aztán rugózva visszaáll.
          const u = bajota < lapos ? smooth(bajota / 0.04) : Math.exp(-8 * (bajota - lapos)) * Math.cos(22 * (bajota - lapos));
          sy *= 1 - (baj === 'nyom' ? 0.72 : 0.6) * u; sx *= 1 + (baj === 'nyom' ? 0.62 : 0.45) * u;
        }
        if (mod === 2) forog = Math.PI * 2 * smooth(all[i] / CSAP.elo);
        node.scale.y *= sy; node.scale.x *= sx; node.scale.z *= sx;
        dol[i] += ((mod === 1 || csap ? 0 : -f.vx * 0.035) - dol[i]) * (1 - Math.exp(-12 * dt));
        // Szaltó a rugó, a gejzír és a telitalálat után.
        const szalto = baj === 'rugo' ? 0.95 : baj === 'gejzir' ? 0.7 : baj === 'kilo' ? 0.6 : 0;
        if (szalto && bajota < szalto && mod === 0) forog = Math.PI * 2 * smooth(bajota / szalto) * (baj === 'rugo' ? 2 : 1);
        // A forgás a test közepe körül történik, nem a talpánál.
        const kozep = 0.95 * meret;
        node.rotation.x = -forog; node.rotation.z = dol[i] + (lapos && bajota < lapos + 0.3 && f.air ? 0.3 * Math.sin(bajota * 30) : 0);
        node.position.set(p.x, p.y + (mod === 1 ? alatt?.dip ?? 0 : 0) + (forog ? kozep * (1 - Math.cos(forog)) : 0), z + (forog ? kozep * Math.sin(forog) : 0));
        if (vege && s.win.includes(i)) { node.rotation.set(0, node.rotation.y, 0); }

        const alul = sor.reduce((m, q) => (q.k >= 0 && q.y <= p.y + 0.1 && tavol(q, p.x) < SZEL && q.y > m ? q.y : m), -99);
        p.floor = alul > savY ? alul : null;
        const clip: Clip = vege && s.win.includes(i) ? 'Win' : lapos && bajota < lapos + 0.15 ? 'Hit' : csap || mod === 2 ? 'Fall' : p.y < savY + 1.3 && v < 0 ? 'Fear' : v < -10 ? 'Fall' : mod === 1 && ota > 1 ? 'Wave' : 'Jump';
        p.clip = kedv.valt(i, clip, dt, 0);

        // Csíkozás: a mozgással ellentétes irányba húzódik.
        const gyors = csap ? 1 : clamp01((Math.abs(v) - 14.5) / 4);
        cv.ero += (gyors - cv.ero) * (1 - Math.exp(-(gyors > cv.ero ? 40 : 9) * dt));
        if (cv.ero > 0.04) {
          if (Math.abs(v) > 3 && cv.fel !== (v > 0 ? -1 : 1)) { cv.fel = -cv.fel; cv.ero *= 0.25; }
          cv.node.visible = true; cv.node.position.set(p.x, p.y + (cv.fel > 0 ? 1.5 : 0.3) * meret, z - 0.35); cv.node.scale.set(1.25 * meret, cv.fel * (csap ? 3.4 : 2.5) * cv.ero, 1);
          for (const m of cv.savok) (m.material as MeshBasicMaterial).opacity = 0.62 * cv.ero;
        }
        // Védett: a címkéje lüktet.
        ci.mesh.visible = true; ci.mutat(n);
        ci.mesh.scale.setScalar((s.ved[i] ? 0.6 + 0.1 * Math.sin(time * 18) : 0.56) * meret ** 0.5);
        ci.mesh.position.set(p.x, Math.max(savY + 0.1, p.y - 0.2), z + 0.6);
      });
      felhok.forEach((g, n) => { const van = s.lives.some((l, i) => l === 0 && Math.sign(poses[i].x) === (n ? 1 : -1) && t.moz[i][0] !== 4); g.scale.setScalar(g.scale.x + ((van ? 1 : 0.001) - g.scale.x) * (1 - Math.exp(-6 * dt))); g.visible = g.scale.x > 0.02; });

      // ---------------------------------------------- léghajó és rázkódás
      hajo.position.y = HAJO + 0.12 * Math.sin(time * 0.9); hajo.rotation.z = 0.02 * Math.sin(time * 1.3);
      remeg = Math.max(0, remeg - dt);
      const r = csend ? 0 : remeg * remeg * 0.7;
      shot.x = r * Math.sin(time * 71);
      // A bemelegítésnél távolabbról néz, hogy a tábla alatt is mindenki látszódjon, a rajtnál pedig közel jön.
      tavolrol += ((s.bemutato && s.bemutato.n < s.bemutato.db ? 1 : 0) - tavolrol) * (elso ? 1 : 1 - Math.exp(-2.2 * dt));
      shot.width = KEP.width + 2.8 * tavolrol; shot.height = KEP.height + 1.6 * tavolrol;
      // Ha valaki kiugrana a kép tetején, a kamera lágyan utánaemelkedik, hogy mindenki végig látsszon.
      const legfelso = figures.reduce((m, f, i) => (f && !f.out && s.lives[i] > 0 ? Math.max(m, f.y + 2.5) : m), 0);
      emel += (Math.max(0, Math.min(1.8, legfelso - 10.1)) - emel) * (1 - Math.exp(-6 * dt));
      shot.y = KOZEP + 0.5 * tavolrol + emel + r * Math.sin(time * 83 + 1);
    },
  };
}

/** A gejzír oszlopa a savtól a figura talpáig. */
function oszlopot(g: { node: Group; test: Object3D; fej: Object3D; hab: Object3D[] }, x: number, y: number, sav: number, ero: number, time: number): void {
  y = Math.max(sav, y);
  g.node.visible = ero > 0.02;
  g.node.position.set(x, 0, 1);
  const h = Math.max(0.2, y - sav + 1), w = ero * (1 + 0.12 * Math.sin(time * 37));
  g.test.scale.set(0.5 * w, h, 0.5 * w); g.test.position.y = y - h / 2;
  g.fej.position.y = y - 0.1; g.fej.scale.set(0.85 * w, 0.42 * w, 0.8 * w);
  g.hab.forEach((o, i) => { o.position.y = y - 0.25 + 0.16 * Math.sin(time * 23 + i * 2); o.scale.setScalar(0.27 * ero); });
}
