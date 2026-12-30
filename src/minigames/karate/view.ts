import { CapsuleGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Shape, SphereGeometry, Vector3 } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { blue, box, cap, enamel, gauge, ink, mint, oval, put, rim, white, pulse } from '../asztal.ts';
import { backdrop, block, shadowCatcher } from '../diszlet.ts';
import { occluder } from '../premium.ts';
import { Zapor, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, View } from '../view.ts';
import type { KarateState } from './rules.ts';
import { CSAPAS, ertek, GUMI, INGA, KOROK, LEBEG, ORIAS } from './state.ts';

/** A veranda padlója, itt térdelnek a szörnyek. A Blender-jelenetben `PAD`. */
const PADLO = 4, BAK_Z = 2.1, BAK_Y = 0.74, TOMB = 0.86;
const FA = '#e3c7ae', FA2 = '#cfae97', KEKUL = new Color('#7fa6dd');
const { ut: UT, all: ALL, fagy: FAGY } = CSAPAS;
/** Menetváltás a visszaszámlálás elejétől: a megmaradt tömb lebillen a bakról, a kéz visszahúzódik, az új tömbök lezuhannak. */
const CSERE = { le: 0.32, jon: 0.4, koz: 0.13, esik: 0.27, huz: 0.3, elo: 0.86 };
/** Csillapított rezgés az ütés után: a csúcsa az elején van, túllendül, aztán elhal. */
const cseng = (t: number, gyors: number, hal: number) => (t <= 0 ? 0 : Math.exp(-hal * t) * Math.sin(gyors * t));

/** Karate-kéz: a kisujj éle van alul, az ujjak balra néznek. A csukló az origótól jobbra, a kabátujjban végződik. */
function kez(root: Group, color: string) {
  const g = put(root, new Group()), bor = enamel(color).clone() as MeshStandardMaterial, ujjak: Group[] = [];
  const kapszula = (hossz: number, r: number, hova: Group) => {
    const m = put(hova, new Mesh(new CapsuleGeometry(r, hossz, 8, 16), bor));
    m.castShadow = true;
    return m;
  };
  const gomb = new SphereGeometry(1, 28, 20), husos = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const m = put(g, new Mesh(gomb, bor), x, y, z);
    m.scale.set(rx, ry, rz);
    m.castShadow = true;
    return m;
  };
  const tenyer = put(g, block(color, 1.12, 1.16, 0.58, 0.27), 0, 0.02, 0);
  tenyer.material = bor;
  husos(0.12, -0.36, 0.05, 0.6, 0.3, 0.33);
  // Négy összezárt ujj, mindegyik kicsit más hosszú, világos körmökkel.
  for (const [j, h] of [0.72, 0.88, 0.82, 0.6].entries()) {
    const u = put(g, new Group(), -0.42, 0.42 - j * 0.285, 0), m = kapszula(h, 0.175, u);
    m.rotation.z = Math.PI / 2;
    m.position.x = -h / 2;
    oval(u, white, -h - 0.07, 0.03, 0.115, 0.1, 0.085, 0.07);
    ujjak.push(u);
  }
  const huvelyk = put(g, new Group(), 0.12, 0.46, 0.26), hm = kapszula(0.5, 0.2, huvelyk);
  hm.rotation.z = Math.PI / 2 - 0.35;
  hm.position.set(-0.26, 0.1, 0.05);
  oval(huvelyk, white, -0.57, 0.23, 0.2, 0.1, 0.09, 0.06);
  // Csukló és bő, fehér kabátujj a gazdája színű szegéllyel.
  const csuklo = kapszula(0.7, 0.36, g);
  csuklo.rotation.z = Math.PI / 2;
  csuklo.position.set(0.78, 0, 0);
  for (const [x, r, d, c] of [[1.18, 0.56, 0.24, color], [1.62, 0.6, 0.72, white], [2.2, 0.68, 0.62, white], [2.74, 0.74, 0.6, white]] as const) {
    const m = cap(g, c, x, 0, 0, r, d);
    m.rotation.set(0, 0, Math.PI / 2);
  }
  // Ragtapasz hibánként egy, dagadt púp, és a jégkocka, amibe a harmadik hibánál belefagy.
  const tapaszok = [[-0.05, 0.1, 0.32, 0.6], [-0.72, -0.1, 0.2, -0.5]].map(([x, y, z, a]) => {
    const t = put(g, new Group(), x, y, z);
    for (const s of [-1, 1]) box(t, '#fff1dc', 0, 0, 0, 0.66, 0.2, 0.06, 0.03).rotation.z = a + (s * Math.PI) / 4;
    return t;
  });
  const pup = husos(-0.3, 0.52, 0.12, 1, 1, 1);
  const jeg = put(g, block(blue, 2.75, 1.75, 1.45, 0.22), -0.25, 0.02, 0.05);
  jeg.material = zsele('#8bd6ff', { atlatszo: 0.5 });
  const jegcsapok = [-1.1, -0.4, 0.35].map((x, j) => {
    const m = oval(g, '#dff4ff', x, -1.0, 0.2, 0.13, 0.36 + 0.1 * (j % 2), 0.13);
    return m;
  });
  return { g, bor, alap: new Color(color), ujjak, huvelyk, tapaszok, pup, jeg, jegcsapok };
}

/** Cikcakkos törésvonal, mindkét fél ezt követi. */
const TORES: readonly (readonly [number, number])[] = [[0.06, 0.5], [0.24, 0.22], [-0.14, 0.02], [0.17, -0.22], [-0.04, -0.5]];
function fel(oldal: number) {
  const s = new Shape(), W = 1.16, H = TOMB - 0.06;
  TORES.forEach(([x, y], i) => (i ? s.lineTo(x, y * H) : s.moveTo(x, y * H)));
  s.lineTo(oldal * W, -H / 2);
  s.lineTo(oldal * W, H / 2);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 1.4, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -0.7);
}
const FELEK = [fel(-1), fel(1)];

/** A tömbök anyaga körönként. A gumi tömör és matt, a jég áttetsző. */
const anyagok = () => {
  const jeg = zsele('#74cbff', { atlatszo: 0.7, feny: 0.9 }), csel = zsele('#c3b2f2', { atlatszo: 0.74, feny: 0.9 }), dob = zsele('#8fe0cb', { atlatszo: 0.72, feny: 0.9 }), orias = zsele('#5fb2ee', { atlatszo: 0.76, feny: 1 });
  const gumi = enamel('#f4b3c0');
  const lebeg = zsele('#ffdf86', { atlatszo: 0.72, feny: 0.9 }), inga = zsele('#ff9fb6', { atlatszo: 0.74, feny: 0.9 });
  return [jeg, gumi, orias, csel, dob, lebeg, inga];
};
type Anyagok = ReturnType<typeof anyagok>;

/** Egy tömb a bakon. A felsőben fürdőkacsa, az alsóban műfogsor telel. */
function tomb(root: Group, j: number, anyag: Anyagok) {
  const g = put(root, new Group()), kincs = put(root, new Group());
  if (j) {
    oval(kincs, '#ffde87', 0, -0.06, 0, 0.49, 0.28, 0.31);
    oval(kincs, '#ffde87', 0.24, 0.2, 0.05, 0.25);
    oval(kincs, ink, 0.3, 0.25, 0.27, 0.055);
    oval(kincs, '#f3a185', 0.52, 0.14, 0.07, 0.17, 0.08, 0.14);
  } else {
    for (const s of [-1, 1]) {
      const iv = put(kincs, new Group(), 0, s * 0.14, 0);
      box(iv, '#ffb9b4', 0, s * 0.08, 0, 0.92, 0.2, 0.42, 0.1);
      for (let i = 0; i < 4; i++) box(iv, white, (i - 1.5) * 0.2, -s * 0.05, 0.12, 0.17, 0.2, 0.2, 0.05);
    }
  }
  const ep = put(g, block(blue, 2.36, TOMB, 1.5, 0.15));
  const felek = FELEK.map((geo) => {
    const m = put(root, new Mesh(geo, anyag[0]));
    m.castShadow = true;
    return m;
  });
  // Sima, fehér dércsíkok, a gumin bütykök.
  const der = put(g, new Group());
  for (const s of [-1, 1]) box(der, '#e6f8ff', s * 0.96, 0.12, 0.75, 0.085, 0.31, 0.05, 0.02).rotation.z = -0.42;
  const butyok = put(g, new Group());
  for (let i = 0; i < 5; i++) oval(butyok, '#fbd3da', (i - 2) * 0.43, 0, 0.74, 0.13, 0.13, 0.07);
  // A repedés a későbbi törésvonalon fut végig, két mellékággal.
  const reped = put(g, new Group(), 0, 0, 0.775);
  const vonal = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    const m = box(reped, '#2f6f9d', (x0 + x1) / 2, (y0 + y1) / 2, 0, v, Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.03, 0.01);
    m.rotation.z = -Math.atan2(x1 - x0, y1 - y0);
  };
  TORES.slice(1).forEach(([x, y], i) => vonal(TORES[i][0], TORES[i][1] * TOMB * 0.94, x, y * TOMB * 0.94, 0.06));
  vonal(0.24, 0.19, 0.66, 0.27, 0.04);
  vonal(-0.14, 0.02, -0.6, -0.1, 0.04);
  vonal(0.17, -0.19, 0.52, -0.3, 0.035);
  /** Hol ért véget az előző menet: egyben maradt-e, és hol hever a kincse. */
  return { g, kincs, ep, felek, der, butyok, reped, ult: { egesz: true, reped: 0, kincs: false, hol: new Vector3(), dol: 0, nagy: 1 } };
}

export async function loadKarate(): Promise<View<KarateState>> {
  // A kamera párja: art/labor/helyszin_karate.py.
  const shot: Shot = { x: 0, y: 4.2, z: 0, width: 21, height: 11.8, pitch: 7, fov: 30, tavol: 1 }, root = new Group();
  root.add(await backdrop('karate', shot), shadowCatcher(23, 9, 0, 0, 2.6, 0.24), shadowCatcher(23, 3, 0, PADLO, -5.6, 0.26));

  // A képen lévő kőalap és veranda takarja a szörnyeket, amikor lebuknak mögé.
  occluder(root, 25.4, PADLO + 0.12, 0.6, 0, (PADLO + 0.12) / 2, -4.35);
  occluder(root, 25.4, PADLO - 0.02, 5, 0, (PADLO - 0.02) / 2, -7);

  // Cégér az eresz alatt.
  const title = gauge(root, 0, 8.72, -4.6, 9.6, 1.12, 7);
  for (const s of [-1, 1]) cap(root, FA2, s * 4.2, 9.6, -4.8, 0.06, 1.2).rotation.x = 0;

  // Gong a veranda jobb szélén: a kör végén megkondul.
  const allvany = put(root, new Group(), 9.15, PADLO, -5.6);
  for (const s of [-1, 1]) {
    cap(allvany, FA, s * 1.28, 1.55, 0, 0.13, 3.1).rotation.x = 0;
    box(allvany, FA2, s * 1.28, 0.12, 0, 0.5, 0.24, 1.1, 0.09);
  }
  box(allvany, FA, 0, 3.12, 0, 3.3, 0.26, 0.36, 0.12);
  const gong = put(allvany, new Group(), 0, 3, 0);
  for (const s of [-1, 1]) cap(gong, white, s * 0.5, -0.32, 0, 0.035, 0.6).rotation.x = 0;
  cap(gong, '#e9cf9a', 0, -1.5, 0, 1.02, 0.18);
  rim(gong, '#d9b87c', 0, -1.5, 0.04, 1.0, 0.1);
  rim(gong, '#d9b87c', 0, -1.5, 0.1, 0.56, 0.035);
  oval(gong, '#f4dfb4', 0, -1.5, 0.09, 0.32, 0.32, 0.14);
  const vero = put(allvany, new Group(), 1.55, 0.6, 0.75);
  cap(vero, FA2, 0, 0.62, 0, 0.07, 1.3).rotation.x = 0;
  oval(vero, white, 0, 1.3, 0, 0.27, 0.27, 0.32);
  const hullam = [0, 1].map(() => {
    const m = rim(allvany, '#fff3d6', 0, 1.5, 0.2, 1, 0.035);
    m.castShadow = false;
    return m;
  });

  // Ritka hóesés: a kép két szélén és a hegyek előtt, a játéktér fölött soha.
  // Fény nélküli fehér: a gyors módban se legyen sötét pötty.
  const feher = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const pelyhek = Array.from({ length: 34 }, (_, i) => {
    const a = (i * 0.618) % 1, b = (i * 0.383) % 1, hat = i % 3 === 0, s = i % 2 ? 1 : -1, m = oval(root, '#ffffff', 0, 0, 0, 0.05 + 0.05 * b);
    (m as Mesh).material = feher;
    m.castShadow = false;
    return { m, x: s * (hat ? 9.2 + 5.5 * a : 9.2 + 2.2 * a), z: hat ? -9 - 6 * b : -2 + 5 * b, i, v: 0.55 + 0.4 * b };
  });

  const szilank = new Zapor(150, 'szilank', 0.7);
  root.add(szilank.mesh);
  const anyag = anyagok();
  const helyek = COLORS.map((color) => {
    const g = put(root, new Group());
    // Alacsony fabak a gazdája színű csíkkal, elöl a kijelző.
    for (const s of [-1, 1]) box(g, FA2, s * 1.0, 0.3, 0, 0.42, 0.6, 1.5, 0.1);
    box(g, FA, 0, 0.62, 0, 2.72, 0.24, 1.78, 0.1);
    box(g, color, 0, 0.62, 0.86, 2.5, 0.14, 0.1, 0.05);
    const parna = put(root, new Group());
    box(parna, '#dfe5f3', 0, 0.12, 0, 1.75, 0.26, 1.35, 0.13);
    box(parna, color, 0, 0.12, 0.62, 1.2, 0.09, 0.14, 0.04);
    return { g, parna, screen: gauge(g, 0, 0.44, 1.2, 1.9, 0.72, 7), tombok: [tomb(g, 0, anyag), tomb(g, 1, anyag)], kez: kez(g, color), volt: -1, kek: 0 };
  });

  let elozoKor = 0;
  return {
    root, shot, shadows: true, premium: true, background: '#e6eef6',
    reset() {
      szilank.clear();
      for (const h of helyek) { h.volt = -1; h.kek = 0; for (const o of h.tombok) o.ult.egesz = o.ult.kincs = false; }
    },
    update(s, { poses, time, dt }) {
      if (s.phase !== 'count') elozoKor = s.kor;
      const reveal = s.phase === 'reveal', szamol = s.phase === 'count', t = reveal ? s.t : -1, kor = s.kor;
      const orias = kor === ORIAS, gumi = kor === GUMI;
      const egyedi = KOROK[kor], ota = t - UT;
      // Mióta tart a menetváltás. `pakol`: még az előző menet romjai mennek le a színről.
      const cs = szamol ? s.t + (kor ? 3.8 : 3) : 9, pakol = cs < CSERE.le, hatrabb = szamol ? smooth(cs / CSERE.huz) * (1 - smooth((cs - CSERE.elo) / 0.36)) : 0;
      const tort = s.hits.some((n, i) => n > 0 && poses[i].shown);
      title(
        reveal && kor
          ? egyedi.nev + '!   ' + (t < UT ? '' : tort ? 'RECCS!' : gumi ? 'BOING!' : 'A JÉG NYERT')
          : t >= UT
          ? s.round + 1 + '/10   ' + (tort ? 'RECCS!' : 'A JÉG NYERT')
          : kor && (szamol || s.phase === 'active')
            ? szamol ? egyedi.mit : egyedi.nev + '!   ' + Math.max(0, 3 - Math.floor(s.t)) + ' mp'
            : s.round + 1 + '/10   ' + (s.phase === 'active' ? '−196 °C   ' + Math.max(0, 3 - Math.floor(s.t)) + ' mp' : '−196 °C'),
        kor ? '#ffe9a8' : undefined
      );

      // A gong a leleplezés végén szól, és a következő menet elején cseng le.
      const kong = reveal && (s.round === 9 || poses.every((p, i) => !p.shown || s.misses[i] >= 3)) ? t - 1.45 : szamol ? cs : -1;
      const lendul = pulse(kong, -0.3, 0.6);
      gong.rotation.x = 0.34 * cseng(kong, 13, 1.7);
      vero.rotation.set(-0.35 * lendul, 0, 0.22 + 0.62 * lendul);
      hullam.forEach((m, j) => {
        const u = clamp01((kong - j * 0.16) / 0.55);
        m.visible = kong > j * 0.16 && u < 1;
        m.scale.setScalar(0.9 + 1.1 * u);
        m.scale.z = Math.max(0.05, 1 - u);
      });
      for (const { m, x, z, i, v } of pelyhek) {
        const le = (time * v + i * 1.37) % 11.5;
        m.position.set(x + 0.45 * Math.sin(time * 0.8 + i), 10.6 - le, z);
      }

      // Ritkább sornál nagyobb kezek és tömbök.
      const sor = poses.filter((p) => p.shown).map((p) => p.x).sort((a, b) => a - b);
      const koz = sor.length > 1 ? sor[1] - sor[0] : 4.6, nagyit = 1 + (0.22 * clamp01((koz - 3) / 1.6));
      const vesztes = poses.findIndex((p, i) => p.shown && !s.hits[i]);
      const celok = poses.map((p, i) => (!p.shown || !s.hits[i] ? -1 : poses.findIndex((q, j) => q.shown && !s.hits[j] && Math.abs(q.x - p.x) < koz * 1.03)));
      poses.forEach((p, i) => {
        const h = helyek[i], { g, parna, screen, tombok, kez: k } = h;
        g.visible = parna.visible = p.shown;
        if (!p.shown) return;
        g.position.set(p.x, 0, BAK_Z);
        g.scale.setScalar(nagyit);
        const n = s.hits[i], hideg = s.misses[i] >= 3, regi = hideg && !s.frozenNow[i];
        const hibazott = reveal && !regi && !n, hiba = s.misses[i] - (hibazott && !gumi && t < UT ? 1 : 0);

        // A tömbök: új menetben felülről zuhannak a bakra, az egyedi anyag ezért már a visszaszámláláskor látszik.
        const sx = orias ? 1.2 : 1, sy = orias ? 1.42 : 1, magas = TOMB * sy;
        const csapodas = (ido: number) => cseng(ido, 26, 9);
        const melyseg = (j: number) => (j ? UT : UT + ALL + 0.03);
        tombok.forEach(({ g: test, kincs, ep, felek, der, butyok, reped, ult }, j) => {
          const felso = j === 1, ert = melyseg(j), torik = n >= 2 - j ? ert + (felso ? ALL : 0.03) : 99, tor = t - torik;
          if (pakol) {
            // Ami egyben maradt, előrebillen és lezuhan a bakról. A kiszabadult kacsa még szökken egyet, aztán elfogy.
            const u = clamp01((cs - 0.03 * (1 - j)) / 0.28), m = elozoKor === ORIAS ? TOMB * 1.42 : TOMB, v = elozoKor === ORIAS ? 1.2 : 1, rugalmas = elozoKor === GUMI;
            for (const m of felek) m.visible = false;
            test.visible = ult.egesz && u < 1;
            test.position.set(0, BAK_Y + m * (0.5 + j) + 1.6 * u - 6.4 * u * u, 2.6 * u);
            test.rotation.set(2.1 * u * u, 0, 0.16 * u * (i % 2 ? 1 : -1));
            test.scale.set(v, m / TOMB, v);
            ep.material = anyag[elozoKor];
            der.visible = !rugalmas; butyok.visible = rugalmas;
            reped.visible = ult.reped > 0; reped.scale.setScalar(ult.reped || 1);
            kincs.visible = !rugalmas && (ult.egesz ? test.visible : ult.kincs && u < 1);
            if (ult.egesz) { kincs.position.copy(test.position); kincs.rotation.copy(test.rotation); kincs.scale.setScalar(1); }
            else { kincs.position.copy(ult.hol); kincs.position.y += 1.5 * u * (2 - u); kincs.rotation.set(0, 0, ult.dol - 5 * u); kincs.scale.setScalar(Math.max(0.001, ult.nagy * (1 - u * u))); }
            return;
          }
          const zuhan = clamp01((cs - CSERE.jon - j * CSERE.koz) / CSERE.esik), erkezik = zuhan * zuhan, puffan = szamol ? cs - CSERE.jon - j * CSERE.koz - CSERE.esik : 9;
          const alap = BAK_Y + magas * (0.5 + j);
          const egesz = tor < 0;
          test.visible = egesz && zuhan > 0;
          // Ütéskor a tömb összenyomódik, a gumi mélyen behorpad és rezeg.
          const nyom = felso || !gumi ? (gumi ? 0.42 * pulse(t, UT - 0.01, 0.24) - 0.24 * csapodas(t - UT - 0.23) : 0.12 * pulse(t, ert - 0.01, 0.16)) : 0.1 * pulse(t, UT, 0.24);
          const lapul = nyom + (gumi ? 0.3 : 0.1) * csapodas(puffan);
          test.position.set(0, BAK_Y + (alap - BAK_Y) * (1 - (felso ? nyom * 0.5 : 0)) - (magas * lapul) / 2 + (1 - erkezik) * 9.5, 0);
          test.scale.set(sx * (1 + 0.35 * lapul), sy * (1 - lapul), sx * (1 + 0.35 * lapul));
          test.rotation.x = 0;
          test.rotation.z = hibazott && felso && !gumi ? 0.09 * cseng(ota, 30, 8) : 0;
          // A lebegő jég a bak fölött úszik, az ingás oldalra ring, amíg le nem csap a kéz.
          const el = reveal ? 1 - smooth(t / 0.3) : smooth((puffan - 0.25) / 0.5);
          if (kor === LEBEG) test.position.y += el * (0.26 + 0.14 * Math.sin(time * 2.6 + i)) * (1 + 0.4 * j);
          if (kor === INGA) { test.position.x = el * 0.3 * Math.sin(time * 3.4) * (j ? 1 : 0.4); test.rotation.z += el * -0.1 * Math.sin(time * 3.4) * (j ? 1 : 0.4); }
          ep.material = anyag[kor];
          der.visible = !gumi;
          butyok.visible = gumi;
          reped.visible = egesz && !regi && !gumi && t >= ert && (n > 0 || felso);
          reped.scale.setScalar(n ? 1 : 0.55);
          // Valódi törés: a két fél a törésvonal mentén szétválik, kidől és lepattan a bakról.
          felek.forEach((m, o) => {
            m.visible = !egesz && tor < 1.15;
            if (!m.visible) return;
            const e = o ? 1 : -1, sebes = felso ? 1.35 : 1.0, ev = tor * sebes, esik = alap + 1.7 * ev * (felso ? 1 : 0.5) - 8.2 * ev * ev, fold = 0.42, pattan = esik < fold ? 0.22 * Math.abs(Math.sin((fold - esik) * 1.6)) * Math.exp(-(fold - esik) * 0.7) : 0;
            m.material = anyag[kor];
            m.position.set(e * (0.05 + 1.25 * (1 - Math.exp(-2.6 * tor))), Math.max(fold, esik) + pattan, (felso ? 0.3 : 0.1) * (1 - Math.exp(-3 * tor)));
            m.rotation.z = -e * (0.22 + 1.5 * (1 - Math.exp(-3.4 * tor)));
            m.rotation.y = e * 0.4 * smooth(tor / 0.5);
            m.scale.set(sx, sy, sx).multiplyScalar(1 - smooth((tor - 0.8) / 0.33));
          });
          // A kiszabadult kincs: a kacsa a hibázó szomszéd fejére száll, a fogsor kattogva elugrál.
          const a = clamp01(tor / 0.85), cel = celok[i], ide = cel >= 0 ? poses[cel] : null, masodik = cel >= 0 && celok.indexOf(cel) !== i;
          kincs.visible = !gumi && (egesz ? test.visible : felso || tor < 1.3);
          if (egesz) {
            kincs.position.copy(test.position);
            kincs.rotation.set(0, 0, test.rotation.z);
            kincs.scale.setScalar(1);
          } else if (felso) {
            const x1_ = (ide ? ide.x * 0.86 : p.x * 0.86 + 0.95) - p.x, y1_ = ide ? PADLO + (masodik ? 2.95 : 2.3) : PADLO + 0.32, z1_ = (ide ? -5.2 : -4.5) - BAK_Z, x1 = x1_ / nagyit, y1 = y1_ / nagyit, z1 = z1_ / nagyit, er = tor - 0.85;
            kincs.position.set(x1 * a, alap + (y1 - alap) * a + 7.5 * a * (1 - a) + 0.3 * Math.abs(cseng(er, 15, 6)), z1 * a);
            kincs.rotation.set(0, 0, Math.PI * 4 * smooth(a));
            kincs.scale.setScalar(1.15 - 0.2 * Math.abs(cseng(er, 26, 8)));
          } else {
            kincs.position.set(-0.3 + 0.45 * tor, BAK_Y + 0.42 + 0.9 * Math.abs(Math.sin(tor * 6.5)) * Math.exp(-1.6 * tor), 0.25);
            kincs.rotation.set(0.25, 0, 0.3 * Math.sin(tor * 24));
            kincs.scale.setScalar((1 + 0.12 * Math.sin(tor * 40)) * (1 - smooth((tor - 1) / 0.3)));
          }
          ult.egesz = egesz; ult.reped = reped.visible ? reped.scale.x : 0; ult.kincs = kincs.visible; ult.hol.copy(kincs.position); ult.dol = kincs.rotation.z; ult.nagy = kincs.scale.x;
        });

        // Szilánkok pontosan a repedések pillanatában.
        const teteje = BAK_Y + 2 * magas;
        for (const [j, mikor] of [UT, UT + ALL, UT + 2 * ALL + 0.03].entries()) {
          if (!(h.volt >= 0 && h.volt < mikor && t >= mikor) || regi) continue;
          if (j === 0) szilank.burst(p.x, teteje * nagyit, BAK_Z + 0.4, gumi ? 0 : n ? 5 : 7, '#e8f9ff', 4.5, 0.12, 0.05, 1.1);
          else if (n >= j) szilank.burst(p.x, (teteje - magas * (j - 0.5)) * nagyit, BAK_Z + 0.5, orias ? 16 : 11, gumi ? '#f4b3c0' : j === 1 ? '#a6defb' : '#d5f2ff', 6.5, 0.2, 0.05, 1.0);
        }
        h.volt = t;

        // A kéz. Várakozik, felemelkedik és remeg, lecsap, egy pillanatra megáll, aztán vagy átszakítja a tömböt, vagy visszapattan.
        const kesz = reveal && !regi, fel_ = kesz ? smooth(t / 0.3) : 0;
        const lecsap = kesz ? clamp01((t - CSAPAS.suhan) / (UT - CSAPAS.suhan)) ** 2 : 0;
        const varo = teteje + 1.42 - 3.2 * (nagyit - 1) + 0.09 * Math.sin(time * 2.3 + i * 1.1), magasba = varo + 1.15, erint = teteje + 0.52;
        const remeg = kesz && t < CSAPAS.suhan ? 0.075 * smooth((t - 0.1) / 0.3) * Math.sin(t * 95 + i) : 0;
        let y = varo + (magasba - varo) * fel_, x = 0.1, dol = 0.1 + 0.05 * Math.sin(time * 1.7 + i), z = 0.1, hatra = 0;
        // Nekikészül: megereszkedik egy kicsit, aztán lendül föl.
        y += remeg * 0.6 - (kesz ? 0.26 * pulse(t, 0, 0.16) : 0);
        dol += -0.42 * fel_ + remeg;
        hatra = -0.5 * fel_;
        y += (erint - y) * lecsap;
        dol += (0.1 - dol) * lecsap;
        hatra *= 1 - lecsap;
        const megall = ota - ALL;
        let nyul = 1 + 0.22 * pulse(t, CSAPAS.suhan, UT - CSAPAS.suhan + 0.05) - 0.2 * pulse(t, UT, ALL + 0.05), dagad = 0, kek = 0, fagy = regi ? 1 : 0;
        if (kesz && megall > 0) {
          if (n) {
            // Átszakít: gyorsan lefut a törés aljáig, ott még egyszer megáll, aztán rugózva visszajön.
            const alj = n === 2 ? BAK_Y + 0.55 : BAK_Y + magas + 0.5, le = 1 - Math.exp(-megall * 34), vissza = megall - 0.3;
            y = erint + (alj - erint) * le;
            if (vissza > 0) y += (varo - alj) * (1 - Math.exp(-7 * vissza) * Math.cos(11 * vissza));
            dol = 0.1 + 0.16 * le * (vissza > 0 ? Math.exp(-5 * vissza) : 1) + (vissza > 0.5 && n === 2 ? 0.2 * Math.sin((t - 1.4) * 15) * (1 - smooth((t - 1.8) / 0.3)) : 0);
          } else if (gumi) {
            // A gumi elnyeli, aztán kilövi: a kéz kalimpálva felszáll, és elernyedve potyog vissza.
            const be = Math.min(1, megall / 0.1), ki = megall - 0.12;
            y = erint - 0.62 * Math.sin((be * Math.PI) / 2);
            if (ki > 0) {
              const u = clamp01(ki / 0.95);
              y = erint - 0.62 + (varo - erint + 0.62) * u + 9.5 * u * (1 - u) + 0.25 * cseng(ki - 0.95, 16, 6);
              dol = 0.1 - 0.75 * Math.sin(Math.PI * u) + 0.22 * cseng(ki, 17, 2.5);
            }
          } else {
            // Koppanás: visszapattan, az egész kar zsibbad, a kéz megdagad és bekékül.
            y = erint + (Math.max(varo - 0.35, erint + 0.1) - erint) * (1 - Math.exp(-6.5 * megall) * Math.cos(13 * megall));
            const zsibbad = Math.exp(-3.4 * megall) * Math.sin(megall * 62);
            dol = 0.1 + 0.3 * zsibbad - 0.35 * smooth(megall / 0.2);
            x += 0.12 * zsibbad;
            dagad = smooth(megall / 0.32) + 0.35 * cseng(megall - 0.2, 20, 5) - 0.75 * smooth((t - 1.75) / 0.4);
            kek = smooth(megall / 0.4);
          }
        }
        if (s.frozenNow[i] && t >= FAGY - 0.12) {
          fagy = Math.max(0, 1 - Math.exp(-9 * (t - FAGY + 0.12)) * Math.cos(17 * (t - FAGY + 0.12)));
          dagad *= 1 - clamp01(fagy);
        }
        // A megfagyott kéz a tömbök tetejére puffan, és ott dideregve kivárja a végét.
        if (fagy > 0) {
          const dol2 = regi ? 1 : smooth((t - FAGY - 0.2) / 0.34) ** 2, ert = regi ? 9 : t - FAGY - 0.54;
          y += (teteje + 0.95 - y) * dol2 + 0.3 * Math.abs(cseng(ert, 16, 6));
          dol += (0.16 - dol) * dol2 + 0.05 * cseng(ert, 28, 5) + (regi ? 0.012 * Math.sin(time * 38 + i) : 0);
          kek = 1;
        }
        const k1 = Math.max(hibazott && !gumi ? 0.78 * kek : 0, 0.13 * Math.min(2, hiba));
        h.kek += ((fagy > 0 ? 0.7 : k1) - h.kek) * (1 - Math.exp(-13 * dt));
        k.bor.color.copy(k.alap).lerp(KEKUL, h.kek);
        // Menetváltáskor a karja mentén visszahúzódik, hogy ne az új tömbök útjában legyen.
        y += (varo + 0.35 - y) * (fagy > 0 ? hatrabb : 0);
        k.g.position.set(x + 0.18 + 1.5 * hatrabb, y + 0.3 * hatrabb, z - 2.3 * hatrabb);
        const nagy = 0.98 * (orias ? 1.06 : 1);
        k.g.scale.set((nagy * (1 + 0.1 * dagad)) / Math.sqrt(nyul), nagy * nyul * (1 + 0.38 * dagad), nagy * (1 + 0.5 * dagad));
        k.g.rotation.set(hatra * 0.4, 0.86 - 0.042 * p.x + 0.24 * fel_ * (1 - lecsap), dol, 'YXZ');
        // Várakozás közben az ujjak sorban megmozdulnak, a dagadt kézen szétállnak.
        const el = s.phase === 'active' || szamol;
        k.ujjak.forEach((u, j) => {
          u.rotation.z = (el && !hideg ? 0.13 * Math.max(0, Math.sin(time * 3.1 - j * 0.6 + i)) : 0) + dagad * 0.3 * (1.5 - j) * -1;
        });
        k.huvelyk.rotation.z = -0.5 * clamp01(dagad) + (el && !hideg ? 0.12 * Math.sin(time * 2.1 + i) : 0);
        k.tapaszok.forEach((m, j) => (m.visible = hiba > j && !(hibazott && !gumi && hiba === j + 1 && t < 1.5)));
        k.pup.scale.setScalar(Math.max(0.001, 0.42 * dagad * (1 + 0.12 * Math.sin(time * 22))));
        k.jeg.visible = fagy > 0;
        k.jeg.scale.setScalar(Math.max(0.001, fagy));
        k.jegcsapok.forEach((m) => {
          m.visible = fagy > 0.5;
        });

        // A háttérben térdelnek. A kéz emelésekor lebuknak a veranda pereme mögé, és csak a törés után pattannak fel reagálni.
        const kacsa = !gumi && celok.includes(i) ? cseng(t - UT - ALL - 0.85, 24, 8) : 0, kacsas = !gumi && celok.includes(i) && t > UT + ALL + 0.85;
        const hx = p.x * 0.86, hajol = !regi && s.phase === 'active' ? pulse(s.t, 0, 0.7) * 0.6 : 0, elo = t - UT - 0.3 - 0.03 * i;
        const bukik = reveal ? smooth((t - 0.07) / 0.17) : 0, fent = elo > 0 ? 1 - Math.exp(-9 * elo) * Math.cos(15 * elo) : 0, lent = bukik * (1 - fent);
        const ugrik = 0.28 * pulse(t, 0, 0.14);
        parna.position.set(hx, PADLO, -5.4);
        p.node.position.set(hx, PADLO + 0.02 + ugrik - 3 * lent, -5.4 + 0.25 * hajol);
        p.node.visible = lent < 0.95;
        p.node.scale.multiplyScalar(0.92);
        p.node.scale.y *= 0.88 - 0.12 * hajol - 0.28 * kacsa + 0.5 * ugrik;
        p.node.rotation.set(1.05 * hajol, n && vesztes >= 0 && ota > 0.4 ? 0.55 * Math.sign(poses[vesztes].x - p.x) * smooth((ota - 0.4) / 0.3) : 0, 0);
        p.floor = lent > 0.1 ? null : PADLO;
        p.clip = regi ? 'Sad' : t < UT + 0.2 ? null : kacsas ? 'Dizzy' : fagy > 0 ? 'Fear' : n === 2 ? 'Win' : n ? 'Laugh' : ota < 0.75 ? 'Hit' : 'Sad';

        const pont = ertek(kor)[n];
        screen(
          kacsas ? 'HÁP!' : regi || (s.frozenNow[i] && t >= FAGY) ? 'JÉG!' : t >= UT ? (n ? '+' + pont : gumi ? 'BOING!' : 'AU!') : 'HIBA  ' + hiba + '/3',
          hideg && t !== -1 && t >= FAGY ? blue : regi ? blue : t >= UT && n ? mint : white
        );
      });
      szilank.update(dt);
    },
  };
}
