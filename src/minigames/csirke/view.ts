import { Group, type Material, type Mesh, Vector3 } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { box, cap, gauge, ink, oval, put, rim, white, splash, pulse } from '../asztal.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { smooth } from '../kozos.ts';
import type { Shot, View } from '../view.ts';
import type { CsirkeState } from './rules.ts';
import { flight, guess, MADARAK, windText, optimum } from './flight.ts';

/** A tanya színei. Telített csak a játékos lehet. */
const FA = '#ecd9bd', FA2 = '#cfb08c', VAJ = '#ffe8b8';
/** Ahogy a rajtnál áll: a mérőszalag nullája, 10 méter 2,1 egység. */
const NULLA = -9.5, METER = 0.21;

/** A négy madár ugyanaz a váz: más a tolla, a csőre és a farka. */
function chicken(parent: Group, color: string, madar: number) {
  const bird = put(parent, new Group()), toll = [white, '#b98260', '#ffe066', '#4d5f78'][madar], pulyka = madar === 1, csibe = madar === 2, pingvin = madar === 3;
  if (pingvin) { oval(bird, white, 0.2, 0.7, 0, 0.8, 0.6, 0.6); oval(bird, '#ffb45e', 0.42, 0.98, 0, 0.36, 0.18, 0.4); }
  if (pulyka) for (let j = -3; j <= 3; j++) { oval(bird, j % 2 ? '#e8a05e' : '#8c4f3a', -0.82, 1.3 + 0.5 * Math.cos(j * 0.45), j * 0.34, 0.12, 0.72, 0.24).rotation.x = j * 0.42; oval(bird, '#fff0cf', -0.86, 1.3 + 1.02 * Math.cos(j * 0.45), j * 0.34 + 0.5 * Math.sin(j * 0.42), 0.12, 0.13, 0.15); }
  oval(bird, toll, 0, 0.79, 0, 0.92, 0.72, 0.68);
  const head = put(bird, new Group(), 0.49, 1.42, 0);
  oval(head, toll, 0, 0, 0, 0.57);
  if (pingvin) for (const d of [-1, 1]) oval(head, white, 0.2, -0.02, d * 0.2, 0.42, 0.4, 0.33);
  if (!csibe && !pingvin) oval(head, pulyka ? '#e0574a' : '#e49c88', 0.36, pulyka ? -0.5 : -0.37, 0, 0.16, pulyka ? 0.4 : 0.24, 0.135);
  oval(head, csibe || pingvin ? '#ff9f45' : '#ffe0a2', 0.49, -0.11, 0, 0.38, 0.16, 0.27);
  const wings = [];
  for (const d of [-1, 1]) {
    oval(head, ink, 0.19, 0.12, d * 0.51, 0.133);
    oval(head, white, 0.23, 0.155, d * 0.63, 0.045);
    const wing = put(bird, new Group(), 0.1, 1, d * 0.52);
    oval(wing, color, -0.14, -0.12, d * 0.14, 0.55, 0.37, 0.16);
    for (let i = 0; i < 3; i++) oval(wing, color, -0.45 + i * 0.22, -0.34, d * 0.15, 0.18, 0.23, 0.12).rotation.z = -0.42;
    wings.push(wing);
    box(head, ink, 0.2, 0.31, d * 0.42, 0.36, 0.078, 0.12, 0.03).rotation.z = -0.42;
  }
  if (!pulyka) for (let j = 0; j < 3; j++) {
    oval(bird, toll, -0.8, 1.06, 0.15 * (j - 1), 0.23, 0.57, 0.17).rotation.z = 0.42 + j * 0.34;
  }
  // Sál és sapka a gazdája színében: repülés közben is látszik, melyik kié.
  const sal = rim(bird, color, 0.36, 1.02, 0, 0.46, 0.15);
  sal.rotation.set(Math.PI / 2, 0.5, 0);
  oval(head, color, -0.1, 0.42, 0, 0.44, 0.3, 0.42);
  oval(head, white, -0.16, 0.76, 0, 0.13);
  const feet = [-1, 1].map((s) => oval(bird, '#ffce94', s * 0.22, 0.12, s * 0.16, 0.28, 0.13, 0.17));
  return { bird, head, feet, wings };
}
/** Ennyi idő alatt tűnik el az előző menet madara. */
const TUNIK = 0.2;

export async function loadCsirke(): Promise<View<CsirkeState>> {
  // A kamera párja: art/labor/helyszin_csirke.py.
  const shot: Shot = { x: 0, y: 4.5, z: 0, width: 33, height: 16.5, pitch: 20, fov: 21, tavol: 1 }, root = new Group();
  root.add(await backdrop('csirke', shot), shadowCatcher(33, 21, 0, 0, 1.6));

  // Szélzsák: hat csíkos gyűrű egy rúdon. A dőlése a szél ereje, az iránya a szél iránya.
  const RUD = { x: -13.4, y: 6.7, z: -8.4 };
  cap(root, white, RUD.x, RUD.y / 2, RUD.z, 0.13, RUD.y + 0.5).rotation.x = 0;
  oval(root, FA2, RUD.x, 0.1, RUD.z, 0.6, 0.3, 0.6);
  oval(root, ink, RUD.x, RUD.y + 0.3, RUD.z, 0.2);
  const zsak = Array.from({ length: 6 }, (_, j) => {
    const g = put(root, new Group()), m = cap(g, j % 2 ? white : '#ef9f90', 0.31, 0, 0, 0.62 - j * 0.07, 0.64);
    m.rotation.set(0, 0, Math.PI / 2);
    return g;
  });
  let szel = 0, /** Mióta múlt el az eredményhirdetés. */ vege = 9;

  // A tehén feje a kerítés fölött: kérődzik, és a leghosszabb repülést nézi.
  const tehen = put(root, new Group(), 8.6, 2.65, -11.2);
  box(tehen, white, 0, 0, 0, 1.25, 1.35, 1, 0.42);
  oval(tehen, '#8d9aa6', -0.4, 0.3, 0.36, 0.36, 0.42, 0.24);
  const pofa = put(tehen, new Group(), 0, -0.62, 0.35);
  box(pofa, '#f4c3b8', 0, 0, 0, 1.35, 0.78, 0.95, 0.36);
  for (const o of [-1, 1]) {
    oval(pofa, '#c98f86', o * 0.3, 0.08, 0.46, 0.09, 0.12, 0.05);
    oval(tehen, ink, o * 0.32, 0.22, 0.5, 0.14, 0.18, 0.09);
    oval(tehen, white, o * 0.32 + 0.04, 0.29, 0.58, 0.045);
    oval(tehen, o < 0 ? '#8d9aa6' : white, o * 0.85, 0.32, 0, 0.42, 0.2, 0.14).rotation.z = o * -0.35;
    oval(tehen, FA, o * 0.45, 0.82, 0, 0.13, 0.32, 0.13).rotation.z = o * -0.3;
  }
  const szemhej = [-1, 1].map((o) => box(tehen, '#8d9aa6', o * 0.32, 0.3, 0.56, 0.36, 0.2, 0.1, 0.05));

  const status = gauge(root, 1.6, 8.3, -9.4, 9.6, 1.5, 20);
  // Mérőszalag: egy hosszú, fehér léc a rét szélén.
  box(root, white, 1, 0.1, 9.7, 22, 0.2, 1.25, 0.1);
  for (let j = 0; j <= 100; j += 2) {
    const x = NULLA + METER * j;
    box(root, ink, x, 0.21, 9.28, 0.055, 0.03, j % 10 ? 0.3 : 0.55, 0.01);
    if (j % 10 === 0) gauge(root, x, 0.52, 9.92, 1.4, 0.84, 30)(String(j));
  }
  const lanes = COLORS.map((color) => {
    const g = put(root, new Group());
    // Kis tyúkól, a tetején a gazdája színe.
    box(g, FA, -12.89, 1.05, 0, 1.5, 2.1, 2.1, 0.2);
    for (const y of [0.55, 1.1, 1.65]) box(g, FA2, -12.89, y, 1.04, 1.36, 0.06, 0.06, 0.02);
    for (const o of [-1, 1]) box(g, color, -12.89, 2.42, o * 0.56, 1.8, 0.2, 1.36, 0.08).rotation.x = o * 0.5;
    box(g, FA2, -12.1, 0.95, 0, 0.12, 1.5, 1.3, 0.05);
    box(g, ink, -12.04, 0.95, 0, 0.1, 1.3, 1.1, 0.05);
    box(g, white, 1, 0.03, 1.24, 21, 0.05, 0.1, 0.02).castShadow = false;
    const hammer = put(g, new Group(), -10.83, 1.14, 0.37);
    box(hammer, FA2, 0, 0.99, 0, 0.22, 2.15, 0.22);
    box(hammer, color, 0, 2, 0, 1.28, 0.84, 0.83, 0.26);
    box(hammer, white, 0, 2, 0, 0.31, 0.89, 0.87);
    const flag = put(g, new Group());
    const distance = gauge(flag, 0, 0.5, 0, 3.8, 1.05, 20);
    // Az eredmény a földet ért madarak előtt látszik, a nagy pulyka se takarja el.
    let elol = 30;
    flag.traverse((o) => { const m = (o as Mesh).material as Material | undefined; if (m && !Array.isArray(m)) { const k = m.clone(); k.depthTest = false; k.transparent = true; (o as Mesh).material = k; o.renderOrder = elol++; } });
    const mark = box(g, color, 0, 0.1, 0, 0.18, 0.1, 1.92);
    const line = box(g, color, 0, 0.084, 0, 1, 0.04, 0.14);
    // Hozzávetőleges célterület: széles, csíkos folt, amely a szöggel együtt vándorol. A röppályának csak az eleje látszik.
    const savk = put(g, new Group()), sav = box(savk, color, 0, 0.05, 0, 1, 0.06, 1.5, 0.02), csikok = Array.from({ length: 9 }, () => box(savk, white, 0, 0.09, 0, 0.16, 0.05, 1.5, 0.02));
    sav.castShadow = false;
    for (const v of csikok) v.castShadow = false;
    const dots = Array.from({ length: 7 }, () => oval(g, color, 0, 0, 0, 0.085));
    const trail = Array.from({ length: 7 }, () => oval(g, color, 0, 0, 0, 0.14));
    return { g, hammer, flag, distance, mark, line, savk, sav, csikok, dots, trail, angle: 45, tol: 0, ig: 0, puff: splash(g, '#ffe5ac'), hol: new Vector3(), nagy: new Vector3(), regi: -1, dol: 0, csap: 0, madarak: MADARAK.map((_, m) => { const c = chicken(g, color, m); c.bird.userData.nyers = true; return c; }) };
  });
  return {
    root, shot, shadows: true, premium: true, background: '#dcebdc',
    reset() {
      for (const lane of lanes) { lane.angle = 45; lane.regi = -1; lane.dol = lane.csap = 0; }
    },
    update(s, { poses, time, dt }) {
      const small = poses.filter((p) => p.shown).length >= 5;
      const reveal = s.phase === 'reveal';
      vege = reveal ? 0 : vege + dt;
      const landed = s.distances.filter((d, i) => d >= 0 && poses[i].shown);
      const short = Math.min(...landed),
        longest = Math.max(...landed);
      // A táblák egyszerre nyílnak, amikor már mindenki földet ért: addig egyik sem lóg más pályájára.
      const mind = Math.max(0, ...s.distances.map((d, i) => (d >= 0 ? flight(s.angles[i], s.wind, s.madar).duration : 0)));
      const revenge = reveal && s.t > 4.5 && short < longest;
      // Lengve áll be, erős szélben vízszintesen lobog.
      szel += (s.wind - szel) * (1 - Math.exp(-dt * 3));
      const ero = Math.min(1, Math.abs(szel) / 12), ir = szel < 0 ? -1 : 1;
      zsak.forEach((g, j) => {
        const lej = -Math.PI / 2 * (1 - ero ** 0.6) * (1 - 0.06 * j) + (0.05 + 0.13 * ero) * Math.sin(time * (3 + 6 * ero) - j * 0.8), a = ir > 0 ? lej : Math.PI - lej;
        const prev = zsak[j - 1];
        g.position.set(prev ? prev.position.x + Math.cos(prev.rotation.z) * 0.58 : RUD.x, prev ? prev.position.y + Math.sin(prev.rotation.z) * 0.58 : RUD.y, RUD.z + 0.1);
        g.rotation.z = a;
      });
      const legjobb = s.distances.indexOf(longest), repul = reveal && s.t > 0.3 && legjobb >= 0, lep = Math.max(0, Math.min(1, (s.t - 0.34) / 2.4));
      const nez = repul ? -0.75 + 1.1 * lep : 0.22 * Math.sin(time * 0.6);
      tehen.rotation.y += (nez - tehen.rotation.y) * (1 - Math.exp(-dt * 5));
      tehen.rotation.x += ((repul && s.t < 2.2 ? -0.3 : 0.05) - tehen.rotation.x) * (1 - Math.exp(-dt * 4));
      const rag = repul ? 0 : 1;
      pofa.position.set(0.1 * rag * Math.sin(time * 5), -0.62 - 0.05 * rag * Math.abs(Math.sin(time * 5)), 0.35);
      const pislog = (time * 0.31) % 1;
      for (const v of szemhej) v.scale.y = 0.35 + 1.55 * (pislog > 0.93 ? Math.sin(Math.PI * (pislog - 0.93) / 0.07) : 0);
      status(
        reveal && s.t >= 3.37
          ? 'IDEÁLIS SZÖG   ' + optimum(s.wind) + '°'
          : MADARAK[s.madar].nev + '   ·   ' + windText(s.wind) + (s.phase === 'active' ? '   ·   ' + Math.max(0, s.ido - Math.floor(s.t)) + ' mp' : '')
      );

      poses.forEach((p, i) => {
        const lane = lanes[i],
          { g, hammer, flag, distance, madarak, mark, savk, sav, csikok, dots, line, trail, puff } = lane, { bird, head, feet, wings } = madarak[s.madar];
        madarak.forEach((m, j) => (m.bird.visible = j === s.madar));
        g.visible = p.shown;
        if (!p.shown) return;
        g.position.z = p.z;
        const d = s.distances[i],
          a = s.angles[i];
        lane.angle += (a - lane.angle) * (1 - Math.exp(-dt * 13));
        const f = flight(a, s.wind, s.madar);
        const t = reveal && d >= 0 ? s.t - 0.34 : -1,
          u = Math.max(0, Math.min(f.duration, t));
        const landedAt = t - f.duration,
          flying = t > 0 && landedAt < 0;
        const offended = d === short && short < longest,
          winner = d === longest && d > short;
        const walk = offended ? smooth((t - 3.24) / 1.63) : 0;
        const turn = offended ? smooth((t - 3) / 0.33) : smooth((landedAt - 0.36) / 0.5) * 0.51;
        const peck = offended ? pulse(t, 4.87, 0.36) : 0;
        const kick = offended ? pulse(t, 5, 0.42) : 0;
        const march = Math.sin(Math.PI * walk);
        const leap = winner ? pulse(t, 3.54, 0.59) + pulse(t, 4.22, 0.54) : 0;
        const bounce = pulse(landedAt, 0.082, 0.32) + 0.37 * pulse(landedAt, 0.4, 0.19);
        const squash = pulse(landedAt, 0, 0.14) + 0.46 * pulse(landedAt, 0.35, 0.114);
        const eject = s.phase === 'active' ? smooth((s.t - 0.048 * i) / 0.54) : reveal ? 1 : 0;
        const launch = reveal && d >= 0 ? pulse(s.t, 0.02, 0.22) : 0;
        const x = -9.5 + Math.max(0, f.x(u)) * 0.21 * (1 - walk);
        const base = (small ? 0.76 : 0.98) * eject * MADARAK[s.madar].meret;
        bird.scale.set(base * (1 + 0.25 * squash), base * (1 - 0.39 * squash + 0.13 * bounce - 0.21 * launch), base);
        bird.position.set(
          x - (1 - eject) * 2.1 - peck * 0.49,
          0.1 +
            0.64 * peck +
            f.y(u) * 0.21 +
            3.8 * eject * (1 - eject) +
            Math.abs(Math.sin(t * 24)) * 0.21 * march +
            0.51 * bounce +
            leap * 0.58,
          0
        );
        const pitch = flying
          ? Math.atan2(MADARAK[s.madar].v * Math.sin((a * Math.PI) / 180) - 20 * u, Math.abs(MADARAK[s.madar].v * Math.cos((a * Math.PI) / 180) + s.wind * u)) *
            0.52
          : 0;
        // Elrugaszkodáskor és földet éréskor átbillen, nem átugrik.
        lane.dol += (pitch - lane.dol) * (1 - Math.exp(-20 * dt)); lane.csap += ((flying || leap ? 1.15 : 0.15 + march * 0.46) - lane.csap) * (1 - Math.exp(-18 * dt));
        bird.rotation.set(0, -turn * Math.PI, lane.dol - 0.22 * march - 0.31 * peck + 0.055 * Math.sin(time * 5 + i), 'YXZ');
        // Új menet: az előző madár ott, ahol leért, összehúzza magát, és csak utána ugrik elő a következő az ólból.
        if (reveal) { lane.regi = s.madar; lane.hol.copy(bird.position); lane.nagy.copy(bird.scale); }
        else if (lane.regi >= 0 && vege < TUNIK) {
          const r = madarak[lane.regi].bird, k = vege / TUNIK;
          bird.visible = false; r.visible = true;
          r.position.copy(lane.hol); r.position.y += 0.5 * Math.sin(Math.PI * k); r.scale.copy(lane.nagy).multiplyScalar(Math.max(0.001, 1 - k * k));
        } else lane.regi = -1;
        head.rotation.z = peck * -0.73 + 0.12 * Math.sin(time * 7 + i) + 0.19 * leap;
        head.position.x = 0.49 + 0.13 * Math.sin(time * 20) * march + 0.24 * peck;
        wings.forEach((v, j) => {
          v.rotation.x = (j ? 1 : -1) * (0.24 + Math.sin(time * 25 + i) * lane.csap);
        });
        feet.forEach((foot, j) => {
          const step = (j ? 1 : -1) * march;
          foot.position.x = (j ? 1 : -1) * 0.22 + step * Math.sin(t * 24) * 0.35;
          foot.position.y = 0.12 + Math.max(0, step * Math.cos(t * 24)) * 0.22;
        });
        // Az ütő, a tollak és a csirke ugyanabban a pillanatban találkoznak.
        const swing = smooth((t + 0.15) / 0.15) * (1 - smooth((t - 0.05) / 0.4));
        hammer.rotation.z = 0.53 - 0.006 * lane.angle + 0.51 * launch - 1.66 * swing;
        hammer.scale.setScalar(1 - 0.39 * smooth((t - 0.09) / 0.51));
        puff(t, -9.6, 0.92, 0.4, 1.1);
        p.node.scale.multiplyScalar(small ? 0.79 : 0.94);
        p.node.position.x += 0.26 - 0.51 * kick;
        p.node.rotation.set(0, 0.84 - 0.55 * smooth((t - 3.1) / 0.4), 0.15 * launch - 0.26 * swing + 0.46 * kick);
        p.clip =
          offended && revenge
            ? kick > 0.22
              ? 'Hit'
              : t > 5.23
                ? 'Dizzy'
                : 'Fear'
            : winner && t > 3
              ? 'Win'
              : t > 4
                ? 'Laugh'
                : flying
                  ? 'Wave'
                  : null;
        // Csak becslés: a sáv széle a szög állítása közben végig vándorol, a közepe nem a valódi hossz.
        const cel = eject === 1 && !reveal, g2 = guess(a, s.wind, s.t, s.madar), puha = 1 - Math.exp(-dt * 11);
        savk.visible = cel && s.phase === 'active';
        if (savk.visible) {
          lane.tol += (g2.from - lane.tol) * (lane.ig ? puha : 1); lane.ig += (g2.to - lane.ig) * (lane.ig ? puha : 1);
          const x0 = NULLA + lane.tol * METER, w = (lane.ig - lane.tol) * METER, nyit = smooth((s.t - 0.6) / 0.35);
          sav.position.x = x0 + w / 2; sav.scale.x = Math.max(0.001, w * nyit);
          csikok.forEach((v, j) => { const u = ((j + time * 0.35) % 9) / 9; v.position.x = x0 + w * (0.5 + (u - 0.5) * nyit); v.scale.set(Math.min(1, Math.min(u, 1 - u) * 12) + 0.001, 1, 0.62); });
        } else lane.ig = 0;
        const preview = flight(lane.angle, s.wind, s.madar);
        dots.forEach((v, j) => {
          const at = 0.12 + j * 0.13;
          v.visible = cel && at < preview.duration * 0.55;
          v.position.set(NULLA + Math.max(0, preview.x(at)) * METER, 0.6 + preview.y(at) * METER, 0);
          v.scale.setScalar(0.15 - j * 0.013);
        });
        trail.forEach((v, j) => {
          const at = t - 0.045 * (j + 1);
          v.visible = at > 0 && at < f.duration;
          if (v.visible) {
            v.position.set(-9.5 + Math.max(0, f.x(at)) * 0.21, 0.92 + f.y(at) * 0.21, 0);
            v.scale.setScalar(0.132 - j * 0.014);
          }
        });
        line.visible = reveal && t > 0;
        line.position.x = -9.5 + Math.max(0, f.x(u)) * 0.105;
        line.scale.x = Math.max(0.001, f.x(u) * 0.21);
        const nyilt = t - mind;
        mark.visible = landedAt >= 0;
        flag.visible = nyilt >= 0;
        if (mark.visible) {
          mark.position.x = -9.5 + d * 0.21;
          flag.position.x = mark.position.x + (d < 21 ? 3.14 : -3.14);
          flag.scale.setScalar(smooth(nyilt / 0.17) + 0.08 * pulse(nyilt, 0.11, 0.21) + 0.001);
          distance(a + '°  ·  ' + d.toFixed(1) + ' m', COLORS[i]);
        }
      });
    },
  };
}
