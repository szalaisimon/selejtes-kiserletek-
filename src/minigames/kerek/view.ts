import { CanvasTexture, Group, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { box, enamel, cap, gauge, ink, oval, pulse, put, rim, splash, white } from '../asztal.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Shot, View } from '../view.ts';
import { HARAP, type KerekState } from './rules.ts';
import { BANAN, BANANOS, BIRJA, BOTLAS, CEL, CSERES, LEPES, PORGES, RAJT, jelzes, kioszt, most, porges, savkoz, utolso } from './state.ts';

/** Az aréna színei. Telített csak a játékos, a banán az egyetlen sárga a pályán. */
const MARVANY = '#f1efee', ARANY = '#f3dba6', BANANSARGA = '#ffd95e', SZOR = '#f0cfa2', SORENY = '#8a6a5c', KOROM = '#4d5a63';
/** A sávok két homokszíne: ettől válik el egymástól a hat pálya. */
const SAV = ['#dfc6a8', '#ecdac3'], KULLO = '#e9e4e0';
const NEZOK = ['#efcfc6', '#cfe0ea', '#ddd5ee', '#f3e4be', '#cde2d3'];
/** A kerék sugara. */
const R = 1.6;
/** Menetváltás a visszaszámlálás elejétől, mp: a kerekek kigurulnak jobbra, aztán az új rajthoz balról begurulnak. */
const CSERE = { ki: 0.68, be: 0.72, gurul: 1.05, tav: 17, honnan: 11 };
/** Meddig látszik a baj a kijelzőn, mp. */
const IDO = [0, 0.78, 1.45, 1.1, 1.05];

/** Banánhéj: három lelógó cikk és egy csonk. */
function banan(root: Group) {
  const g = put(root, new Group());
  for (let j = 0; j < 4; j++) {
    const cikk = put(g, new Group());
    cikk.rotation.y = (j * Math.PI) / 2 + 0.4;
    oval(cikk, BANANSARGA, 0.32, 0.2, 0, 0.36, 0.09, 0.17).rotation.z = -0.55;
    oval(cikk, '#fff1bd', 0.33, 0.13, 0, 0.3, 0.05, 0.12).rotation.z = -0.55;
  }
  box(g, BANANSARGA, 0, 0.42, 0, 0.17, 0.4, 0.17, 0.07);
  box(g, ink, 0.02, 0.64, 0, 0.13, 0.1, 0.13, 0.04);
  return g;
}
/** Az aréna oroszlánja: aki leghátul fut, annak liheg a nyakába. Csak hajt, a futam végén harap. */
function oroszlan(root: Group) {
  const g = put(root, new Group()), test = put(g, new Group(), 0, 0.95, 0);
  oval(test, SZOR, -0.25, 0, 0, 0.92, 0.6, 0.56);
  const fej = put(test, new Group(), 0.72, 0.5, 0);
  for (let j = 0; j < 9; j++) {
    const a = (j * Math.PI * 2) / 9;
    oval(fej, j % 2 ? SORENY : '#9d7a69', -0.12, Math.sin(a) * 0.52, Math.cos(a) * 0.55, 0.3, 0.33, 0.33);
  }
  oval(fej, SZOR, 0.16, 0, 0, 0.5, 0.52, 0.53);
  const felso = put(fej, new Group(), 0.5, -0.12, 0), also = put(fej, new Group(), 0.34, -0.26, 0);
  oval(felso, '#fff0da', 0.08, 0, 0, 0.34, 0.2, 0.36);
  oval(felso, ink, 0.4, 0.09, 0, 0.09, 0.08, 0.12);
  oval(also, '#e9aa9d', 0.2, -0.02, 0, 0.32, 0.1, 0.27);
  oval(also, SZOR, 0.18, -0.09, 0, 0.34, 0.11, 0.3);
  for (const o of [-1, 1]) {
    oval(fej, white, 0.5, 0.2, o * 0.24, 0.12, 0.17, 0.14);
    oval(fej, ink, 0.6, 0.2, o * 0.24, 0.06, 0.1, 0.08);
    box(fej, SORENY, 0.56, 0.4, o * 0.25, 0.1, 0.08, 0.28, 0.03).rotation.x = o * 0.45;
    oval(fej, SZOR, 0, 0.5, o * 0.42, 0.14, 0.17, 0.17);
    oval(felso, white, 0.26, -0.2, o * 0.16, 0.05, 0.12, 0.05);
  }
  const labak = [0, 1, 2, 3].map((j) => {
    const lab = put(test, new Group(), j < 2 ? 0.35 : -0.75, -0.3, j % 2 ? 0.3 : -0.3);
    oval(lab, SZOR, 0, -0.25, 0, 0.19, 0.4, 0.19);
    oval(lab, '#fff0da', 0.08, -0.56, 0, 0.24, 0.13, 0.2);
    return lab;
  });
  const farok = put(test, new Group(), -1.1, 0.15, 0);
  oval(farok, SZOR, -0.3, 0.2, 0, 0.42, 0.08, 0.08).rotation.z = -0.6;
  oval(farok, SORENY, -0.66, 0.46, 0, 0.19);
  return { g, test, fej, felso, also, labak, farok, x: -16, z: 0, v: 0, volt: -1, fazis: 0 };
}
/** Kockás célvonal a sávok fölött, egyetlen lap. */
function celvonal() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 2; c.height = 24;
  for (let i = 0; i < 48; i++) { g.fillStyle = ((i >> 1) + i) % 2 ? '#4f6675' : '#fbf6ee'; g.fillRect(i % 2, i >> 1, 1, 1); }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace; map.magFilter = NearestFilter; map.generateMipmaps = false; map.minFilter = NearestFilter;
  const m = new Mesh(new PlaneGeometry(1.3, 18.1), new MeshStandardMaterial({ map, roughness: 0.6 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(RAJT + CEL * LEPES + 0.65, 0.066, 0);
  m.receiveShadow = true;
  return m;
}
/** Eredményjelző: középen a hír, két oldalt a két gomb pontosan úgy, ahogy a telefonon éppen állnak. */
function jelzo(root: Group, pitch: number, yaw: number) {
  const allvany = put(root, new Group()), g = put(allvany, new Group());
  allvany.rotation.set((-pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0, 'YXZ');
  box(g, MARVANY, 0, 0, -0.3, 9.9, 1.72, 0.3, 0.3);
  const hir = gauge(g, 0, 0, 0, 5.3, 1.22);
  const lapok = [-1, 1].map((o) => {
    const lap = put(g, new Group());
    box(lap, o < 0 ? ink : '#ffb39c', 0, 0, -0.06, 2.02, 1.36, 0.3, 0.14);
    const t = gauge(lap, 0, 0, 0.12, 1.66, 0.96);
    t(o < 0 ? '◀ BAL' : 'JOBB ▶', o < 0 ? '#e6fcff' : '#ffc9b6');
    return lap;
  });
  const lampak = [0, 1, 2].map((j) => {
    const l = put(g, new Group(), (j - 1) * 0.85, -1.06, 0.06);
    oval(l, KOROM, 0, 0, 0, 0.27, 0.27, 0.12);
    return [oval(l, '#ff8f78', 0, 0, 0.08, 0.2, 0.2, 0.1), oval(l, '#8595a0', 0, 0, 0.07, 0.18, 0.18, 0.08)];
  });
  allvany.traverse((v) => (v.castShadow = false));
  return { allvany, g, hir, lapok, lampak, nagy: 0, le: 0, irany: 1, csere: -9, csel: -9, utolso: 0 };
}
export async function loadKerek(): Promise<View<KerekState>> {
  // A kamera párja: art/labor/helyszin_kerek.py.
  const shot: Shot = { x: -0.5, y: 2.1, z: 0, width: 29, height: 14.5, pitch: 35, yaw: 11, fov: 21, tavol: 1 }, root = new Group();
  root.add(await backdrop('kerek', shot), shadowCatcher(44, 26, 0, 0, 0));
  const tabla = jelzo(root, shot.pitch, shot.yaw!);
  tabla.allvany.position.set(-2.1, 3.95, -10.6);
  root.add(celvonal());
  const o = oroszlan(root);

  // Élő szurkolók csak a két szélen, a többiek a háttérképen ülnek.
  const nezok = [[-17.6, 3.3, -9.8], [-18.4, 3.3, -8.3], [-16.6, 3.3, -11.1], [-15.4, 3.3, -12.2], [14.7, 3.3, -13.2], [15.9, 3.3, -12.1], [17, 3.3, -10.9]].map(([x, y, z], j) => {
    const g = put(root, new Group(), x, y, z);
    g.rotation.y = 0.3;
    oval(g, NEZOK[j % 5], 0, 0.45, 0, 0.42, 0.55, 0.42);
    oval(g, '#f2ddcd', 0, 1.18, 0, 0.32);
    const kar = [-1, 1].map((s) => { const k = put(g, new Group(), s * 0.36, 0.7, 0); oval(k, NEZOK[j % 5], s * 0.1, 0.3, 0, 0.11, 0.36, 0.11); return k; });
    for (const s of [-1, 1]) oval(g, ink, s * 0.12, 1.22, 0.29, 0.045, 0.07, 0.03);
    return { g, kar, y, varat: j * 1.3 };
  });

  const futok = COLORS.map((color) => {
    const wheel = put(root, new Group()), dol = put(wheel, new Group()), cage = put(dol, new Group());
    for (const s of [-1, 1]) {
      rim(cage, s > 0 ? color : KULLO, 0, 0, s * 0.62, R - 0.06, s > 0 ? 0.1 : 0.08);
      rim(cage, ARANY, 0, 0, s * 0.62, R + 0.03, 0.045);
    }
    // Vékony, ritka fokok, hogy ne takarják a figurát. Két széles fok a játékosé: azon látszik messziről a forgás.
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5;
      box(cage, j % 5 === 0 ? color : KULLO, (R - 0.04) * Math.cos(a), (R - 0.04) * Math.sin(a), 0, 0.07, j % 5 ? 0.09 : 0.24, 1.24, 0.03).rotation.z = a;
    }
    const lane = put(root, new Group());
    const sav = box(lane, SAV[0], -0.6, 0.012, 0, 1, 0.024, 1, 0.005), elv = box(lane, '#fbf1e4', -0.6, 0.03, 0, 24.8, 0.05, 0.11, 0.02), kapu = box(lane, color, -12.2, 0.1, 0, 0.9, 0.18, 1.7, 0.08);
    const nyom = box(lane, color, 0, 0.035, 0, 1, 0.03, 0.3, 0.012);
    for (const v of [sav, elv, nyom]) v.castShadow = false;
    sav.receiveShadow = nyom.receiveShadow = true;
    kapu.receiveShadow = true;
    const csillag = Array.from({ length: 4 }, () => {
      const c = put(wheel, new Group());
      for (let k = 0; k < 3; k++) box(c, '#ffe294', 0, 0, 0, 0.52, 0.13, 0.12, 0.06).rotation.z = (k * Math.PI) / 3;
      return c;
    });
    const por = Array.from({ length: 6 }, () => oval(root, '#fbf0e4', 0, 0, 0, 0.2));
    const fust = Array.from({ length: 5 }, () => oval(wheel, '#c9d2d8', 0, 0, 0, 0.2));
    for (const v of [...por, ...fust]) v.castShadow = false;
    const baber = put(root, new Group());
    for (let j = 0; j < 14; j++) {
      const a = (j * Math.PI) / 7;
      const level = oval(baber, j % 2 ? '#a9d7a0' : '#c0e3b1', Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, 0.12, 0.13, 0.34);
      level.rotation.y = -a + 0.5;
    }
    const cedula = put(lane, new Group()), ido = gauge(cedula, 0, 0, 0, 4.2, 1.1, shot.pitch);
    cedula.rotation.y = (shot.yaw! * Math.PI) / 180;
    return {
      wheel, dol, cage, lane, sav, elv, nyom, csillag, por, fust, baber, cedula, ido, banan: banan(root), konfetti: splash(lane, color, 14), loccs: splash(root, BANANSARGA, 9),
      steps: 0, v: 0, gurul: 0, ki: 0, round: -1, until: 0, baj: 0, bajAt: -9, bajX: 0, finish: -1, elrugva: -9,
      // Ahogy az előző futam véget ért: innen gurul tovább.
      veg: { x: RAJT, elol: 0, bab: false, cedula: false }, poros: 0,
    };
  });
  let kor = -1, elsoBent = -9;
  return {
    root, shot, shadows: true, premium: true, background: '#f6ece2',
    reset() {
      for (const w of futok) { w.round = -1; w.veg.bab = w.veg.cedula = false; w.veg.x = RAJT; w.poros = 0; }
      Object.assign(tabla, { irany: 1, csere: -9, csel: -9, nagy: 0 });
      Object.assign(o, { x: -17, v: 0, volt: -1 });
      kor = -1;
    },
    update(s, { poses, dt, time }) {
      const foto = s.phase === 'reveal', ms = s.t * 1000, megy = s.phase === 'active';
      const jatszik = (i: number) => poses[i].shown, count = poses.filter((p) => p.shown).length;
      const idok = s.runners.flatMap(([n, at], i) => (jatszik(i) && n === CEL ? [at] : [])).sort((a, b) => a - b), elso = idok[0], res = idok[1] - elso;
      const legjobb = Math.max(...s.runners.map(([n], i) => (jatszik(i) ? n : 0)));
      const vesztes = utolso(s.runners, jatszik);
      // Mióta tart a menetváltás. Az utolsó futam előtt hosszabb a visszaszámlálás.
      const valt = s.phase === 'count', ota = valt ? s.t + (s.round === 2 ? 3.8 : 3) : 9;
      if (kor !== s.round) {
        kor = s.round;
        tabla.csel = -9;
        if (s.phase !== 'count') Object.assign(o, { x: -17, v: 0, volt: -1 });
        elsoBent = -9;
      }

      // --- Eredményjelző: a jelzés alatt megnő, három lámpa számol, aztán a két gomb átugrik egymáson.
      const e = megy ? most(s.musor, ms) : undefined, jon = !!e && ms < e.at, u = e ? (ms - e.at + jelzes(e)) / jelzes(e) : 0;
      const irany = megy ? kioszt(s.musor, ms) : foto ? tabla.irany : 1;
      if (irany !== tabla.irany) { tabla.irany = irany; tabla.csere = time; }
      if (e?.mi === 'csel' && !jon && tabla.utolso !== e.at) { tabla.utolso = e.at; tabla.csel = time; }
      if (!e) tabla.utolso = 0;
      tabla.nagy += ((e ? 1 : 0) - tabla.nagy) * (1 - Math.exp(-dt * 13));
      const resz = jon ? 0.03 + 0.05 * u : 0;
      tabla.g.scale.setScalar(1 + 0.42 * tabla.nagy + 0.07 * pulse(time - tabla.csere, 0, 0.4));
      // A célfotónál a pontok a kép tetején vannak, a tábla lejjebb ereszkedik.
      tabla.le += ((foto || s.phase === 'count' ? 1 : 0) - tabla.le) * (1 - Math.exp(-dt * 22));
      tabla.g.position.y = -1.5 * tabla.le;
      tabla.g.rotation.z = resz * Math.sin(time * 46);
      const cs = smooth((time - tabla.csere) / 0.42), ficam = pulse(time - tabla.csel, 0, 0.42);
      tabla.lapok.forEach((lap, j) => {
        const oldal = j ? 1 : -1, cel = oldal * tabla.irany, x = oldal * -tabla.irany * (1 - cs) + cel * cs;
        lap.position.set(3.9 * x * (1 - 0.55 * ficam), (j ? 0.1 : -0.95) * Math.sin(Math.PI * cs) - 0.12 * ficam, 0.35 + (j ? 1.1 : 0.4) * Math.sin(Math.PI * cs));
        lap.rotation.z = (j ? 1 : -1) * 0.22 * Math.sin(Math.PI * cs) + (jon && e.mi !== 'banan' ? 0.09 * Math.sin(time * 40 + j * 2) : 0) + 0.3 * ficam * (j ? 1 : -1);
        lap.scale.setScalar(1 + 0.22 * Math.sin(Math.PI * cs) + (jon && e.mi !== 'banan' ? 0.09 * Math.sin(time * 23) : 0));
      });
      tabla.lampak.forEach(([be, ki], j) => {
        be.parent!.visible = !!e;
        be.visible = !!e && u >= (j + 0.02) / 3;
        ki.visible = !be.visible;
      });
      const maradt = Math.max(0, 20 - Math.floor(Math.max(0, s.t)));
      const [szo, szin] = foto
        ? [idok.length > 1 && res === 0 ? 'HOLTVERSENY' : idok.length > 1 && res <= 300 ? `EGY HAJSZÁL · ${res} ms` : 'CÉLFOTÓ', '#e6fcff']
        : e?.mi === 'banan' ? (jon ? ['BANÁN JÖN!', '#ffe27a'] : ms < e.at + BANAN ? ['ÁLLJ!', '#ffe27a'] : ['FUSS!', '#b8f7cf'])
        : e ? (jon ? ['CSERE JÖN!', '#ffc4b3'] : e.mi === 'csere' ? ['CSERE!', '#ffc4b3'] : ['HEHE! NEM!', '#b8f7cf'])
        : [`${s.round + 1}/3  ·  ${maradt} mp`, '#e6fcff'];
      tabla.hir(szo, szin);

      nezok.forEach(({ g, kar, y, varat }, j) => {
        const unnep = pulse(time - elsoBent, j * 0.06, 0.5) + pulse(time - elsoBent, 0.6 + j * 0.06, 0.5), maga = pulse((time + varat) % 9, 0, 0.5), k = Math.min(1, unnep + maga);
        g.position.y = y + 0.5 * k;
        kar.forEach((v, i) => (v.rotation.z = (i ? -1 : 1) * (2.3 - 2.1 * k)));
      });

      let sorszam = 0;
      const size = count > 4 ? 0.79 : count > 2 ? 0.95 : 1.15, kerulet = R * size;
      const szel = savkoz(count);
      poses.forEach((p, i) => {
        const w = futok[i], { wheel, dol, cage, lane, sav, elv, nyom, csillag, por, fust, baber, cedula, ido, banan, konfetti, loccs } = w;
        wheel.visible = lane.visible = p.shown;
        if (!p.shown) { banan.visible = baber.visible = false; for (const v of por) v.visible = false; loccs(-1, 0, 0, 0); return; }
        const f = s.runners[i], [n, at, , until, mi] = f, z = p.z;
        if (w.round !== s.round) Object.assign(w, { round: s.round, ki: valt ? w.veg.x - RAJT : 0, steps: n, v: 0, until: 0, baj: 0, bajAt: -9, finish: -1, elrugva: -9 });
        if (until > w.until && !foto) Object.assign(w, { until, baj: mi, bajAt: time, bajX: w.steps, elrugva: mi === BANANOS ? time : w.elrugva });

        // Rugós követés: a 250 ms-onként érkező lépésekből folyamatos, lendületes gurulás lesz. Előre nem találunk ki lépést.
        const db = Math.max(1, Math.ceil(dt / 0.016)), h = Math.min(dt, 0.1) / db, visszagurul = (w.baj === PORGES || w.baj === CSERES) && time - w.bajAt < IDO[w.baj];
        const k = foto ? 150 : visszagurul ? (time - w.bajAt < 0.62 ? 0 : 46) : 62, c = 2 * Math.sqrt(k) * 0.86;
        for (let j = 0; j < db; j++) { w.v += (k * (n - w.steps) - (k ? c : 9) * w.v) * h; w.steps += w.v * h; }
        // Célba érés után továbbgurulnak és széthúzódnak: minden második messzebbre, a győztes a legelőre.
        const besz = w.finish >= 0 ? smooth((time - w.finish) / 0.8) : 0, elol = foto && n === CEL && at === elso ? smooth((s.t - 0.35) / 0.6) : 0;
        let gordul = 0, kigurul = besz * (0.35 + 1.5 * (sorszam % 2)) * (1 - elol) + 2.5 * elol;
        const nagy = 1 + 0.2 * Math.max(elol, valt ? w.veg.elol * (1 - smooth(ota / 0.3)) : 0);
        if (valt) {
          // Előbb hátrabillen egy hajszálnyit, aztán nekilódulva kigurul. A rajthoz fékezve érkezik, és egy kicsit túlfut.
          const e = clamp01((ota - 0.03 * i) / CSERE.ki), b = clamp01((ota - CSERE.be - 0.05 * i) / CSERE.gurul), kinn = ota < CSERE.be + 0.05 * i;
          const uj = kinn ? w.veg.x - RAJT - 0.45 * pulse(e, 0, 0.36) + CSERE.tav * e * e * e : -CSERE.honnan * (1 - b) ** 3 + 0.3 * pulse(b, 0.55, 0.45);
          if (!kinn && w.ki > 1) w.ki = uj;
          gordul = clamp01(Math.abs(uj - w.ki) / Math.max(dt, 0.001) / 8);
          kigurul = uj;
        }
        const tempo = valt ? gordul : clamp01(w.v / 7.5), x = RAJT + w.steps * LEPES + kigurul;
        w.gurul -= (w.v * LEPES * dt + kigurul - w.ki) / kerulet;
        w.ki = kigurul;

        const baj = time - w.bajAt < IDO[w.baj] && w.baj ? w.baj : 0, b = baj ? (time - w.bajAt) / IDO[baj] : 1;
        const all = megy && ms < until, fut = !foto && !baj && n < CEL && n > 0 && ms - at < 620;
        if (n === CEL && w.finish < 0 && w.steps > CEL - 1.5) { w.finish = time; if (elsoBent < 0) elsoBent = time; }
        const win = n === CEL ? at === elso : !idok.length && n === legjobb && n > 0, kes = n === CEL ? at - elso : 0;

        // Az utolsót a végén elkapja az oroszlán: a kerék felpattan és kétszer átfordul.
        const harap = foto && i === vesztes ? s.t - HARAP : -1, rep = clamp01(harap / 0.9);
        // Bukfenc: előbb megfeszül, aztán a figura a kerékkel együtt körbemegy, a végén túllendül és visszabillen.
        let kor2 = 0, hop = 0, lap = 0, oldal = 0;
        const vissza = (u: number) => Math.sin(u * Math.PI * 3) * Math.exp(-u * 4);
        if (baj === BOTLAS) {
          const u1 = smooth((b - 0.08) / 0.62);
          kor2 = -Math.PI * 2 * u1 + 0.32 * vissza(clamp01((b - 0.7) / 0.3)) + 0.22 * pulse(b, 0, 0.1);
          hop = 0.55 * pulse(b, 0.1, 0.5); lap = 0.24 * pulse(b, 0, 0.12) + 0.26 * pulse(b, 0.6, 0.2);
        } else if (baj === PORGES) {
          kor2 = -Math.PI * 8 * (b < 0.45 ? (b / 0.45) ** 1.6 : 1) + 0.4 * vissza(clamp01((b - 0.8) / 0.2));
          hop = 0.2 * Math.abs(Math.sin(time * 34)) * (b < 0.45 ? 1 : 0); lap = 0.18 * pulse(b, 0.42, 0.14);
        } else if (baj === BANANOS) {
          kor2 = Math.PI * 2 * smooth((b - 0.04) / 0.5);
          hop = 1.75 * pulse(b, 0.03, 0.5) + 0.3 * pulse(b, 0.53, 0.18); lap = 0.36 * pulse(b, 0.5, 0.14); oldal = 0.55 * pulse(b, 0.05, 0.9);
        } else if (harap > 0) {
          kor2 = -Math.PI * 4 * smooth(rep / 0.8) + 0.4 * vissza(clamp01((harap - 0.72) / 0.5));
          hop = 2.5 * pulse(harap, 0, 0.74) + 0.5 * pulse(harap, 0.74, 0.26); lap = 0.35 * pulse(harap, 0.7, 0.14);
        } else if (w.finish >= 0) { hop = 0.55 * pulse(time - w.finish, 0.05, 0.36); lap = 0.16 * pulse(time - w.finish, 0.39, 0.15); }
        if (baj === CSERES) {
          // A csere elnézése a legnagyobb bukfenc: két teljes fordulat a levegőben, közben hátragurul.
          kor2 = Math.PI * 4 * smooth((b - 0.05) / 0.62) + 0.35 * vissza(clamp01((b - 0.7) / 0.3)) - 0.25 * pulse(b, 0, 0.09);
          hop = 1.25 * pulse(b, 0.05, 0.42) + 0.55 * pulse(b, 0.47, 0.22); lap = 0.3 * pulse(b, 0, 0.1) + 0.32 * pulse(b, 0.44, 0.1) + 0.2 * pulse(b, 0.68, 0.1);
        }
        const y = 0.04 + (R + 0.02) * size * nagy * (1 - lap * 0.5) + hop;
        const elore = harap > 0 ? 0.9 * smooth(rep) : 0;
        wheel.position.set(x + elore, y, z);
        if (!valt) { w.veg.x = x + elore; w.veg.elol = elol; }
        wheel.scale.set(size * nagy * (1 + lap * 0.5), size * nagy * (1 - lap), size * nagy);
        dol.rotation.set(oldal * Math.sin(b * 9), oldal * 0.5, 0);
        cage.rotation.z = w.gurul - (elore / kerulet) + kor2;

        lane.position.z = z;
        elv.position.z = szel / 2;
        sav.scale.set(24.6, 1, szel);
        sav.material = enamel(SAV[sorszam++ % 2]);
        // Menetváltáskor a festékcsík a kapu felől szívódik fel a kigördülő kerék után.
        const szivja = valt && ota < CSERE.be, tol = szivja ? -11.7 + (w.veg.x + 11.7) * smooth(ota / 0.5) : -11.7, ig = szivja ? w.veg.x : valt ? Math.max(-11.7, Math.min(RAJT, x)) : x;
        nyom.scale.x = Math.max(0.001, ota >= CSERE.be && ota < CSERE.be + 0.05 * i ? 0 : ig - tol);
        nyom.position.x = (ig + tol) / 2;

        // A figura a kerék alján fut, bajban a kerékkel együtt forog a kerék közepe körül.
        const ford = foto ? smooth(s.t / 0.36) : w.finish >= 0 ? smooth((time - w.finish) / 0.34) : valt ? 1 - smooth(ota / 0.2) : 0, forog = !!baj || (harap > 0 && harap < 1.2);
        const mely = 1.44 * size * nagy, a = forog ? kor2 : 0;
        // Futás közben a lendülettől kicsit felszalad a kerék elejére.
        const fel = forog ? 0 : 0.24 * tempo + 0.05 * Math.sin(w.steps * Math.PI) * tempo;
        p.node.scale.multiplyScalar(size * nagy * 1.1);
        p.node.position.set(x + elore + mely * Math.sin(a + fel), y - mely * Math.cos(a + fel) * (1 - lap * 0.6), z);
        p.node.rotation.set(0, (1.3 - 0.1 * tempo) * (1 - ford) + (win ? 0.32 : 0.55) * ford, a + fel - 0.2 * tempo, 'ZXY');
        if (forog) p.node.scale.y *= 1 - lap * 0.6;
        p.clip = harap > 0 ? (harap < 0.9 ? 'Fall' : 'Dizzy')
          : baj === BANANOS && b < 0.55 ? 'Fall' : baj ? (b < 0.12 ? 'Hit' : 'Dizzy')
          : foto && i === vesztes ? 'Fear'
          : foto && n === CEL && !win ? (kes <= 300 ? 'Hit' : 'Sad')
          : n === CEL || (foto && win) ? 'Win'
          : foto ? 'Sad' : fut || gordul > 0.12 ? 'Run' : all ? 'Dizzy' : null;

        csillag.forEach((v, j) => {
          const latszik = (baj && b > 0.42) || (harap > 0.75 && harap < 2.4), q = time * 6 + (j * Math.PI) / 2;
          v.visible = !!latszik;
          v.position.set(Math.sin(q) * 1.35, 1.75 + 0.2 * Math.cos(q), Math.cos(q) * 0.75 + 0.5);
          v.rotation.z = q;
          v.scale.setScalar(baj ? Math.min(1, (1 - b) * 5) : 1);
        });
        // Porfelhő a kerék mögött: minél gyorsabb, annál nagyobb.
        w.poros += ((baj === PORGES ? 1.5 : fut || valt ? tempo : 0) - w.poros) * (1 - Math.exp(-14 * dt));
        por.forEach((v, j) => {
          const q = (time * 2.1 + j / 6 + i * 0.13) % 1, ero = w.poros;
          v.visible = ero > 0.03;
          v.position.set(x - kerulet * 0.7 - q * 1.7 * ero, 0.12 + 0.55 * q * ero, z + 0.45 * Math.sin(j * 2.4));
          v.scale.setScalar(0.26 * Math.sin(Math.PI * q) * ero * size + 0.001);
        });
        // Túlpörgés előtt füstöl a kerék, ezt a többiek is látják.
        const ho = megy ? porges(f, ms) / BIRJA : 0, fus = baj === PORGES && b < 0.6 ? 1 : clamp01((ho - 0.45) * 2.4);
        fust.forEach((v, j) => {
          const q = (time * 1.5 + j / 5) % 1;
          v.visible = fus > 0.05;
          v.position.set(-0.2 - q * 0.9 + 0.2 * Math.sin(j * 3), R + q * 1.3, 0.3 * Math.sin(j * 2));
          v.scale.setScalar((0.12 + 0.3 * q) * Math.sin(Math.PI * q) * 1.6 * fus + 0.001);
        });

        // A közönség banánhéjat dob mindenki elé, ugyanabban a pillanatban.
        const ban = e?.mi === 'banan', bt = ban ? (ms - e.at) / 1000 : 9, ide = time - w.elrugva;
        banan.visible = (ban && bt > -0.72 && bt < BANAN / 1000 + 0.2) || ide < 0.8;
        if (banan.visible) {
          const bx = x + kerulet * 0.55 + 0.75, q = clamp01((bt + 0.72) / 0.72);
          if (ide < 0.8) { banan.position.set(RAJT + w.bajX * LEPES + 1.2 - ide * 3.4, 0.05 + 6 * ide * (0.8 - ide) * 1.5, z + ide * 1.2); banan.rotation.set(ide * 9, 0, ide * 13); banan.scale.setScalar(size * 1.25 * Math.min(1, (0.8 - ide) * 5)); }
          else {
            banan.position.set(bx + (1 - q) * (3 + i * 0.4), 0.03 + (1 - q) * 5.5 + 9 * q * (1 - q), z * q + (1 - q) * -12);
            banan.rotation.set((1 - q) * 9, i, (1 - q) * 7);
            const csatt = pulse(bt, 0, 0.18), el = 1 - smooth((bt - BANAN / 1000) / 0.18);
            banan.scale.set(size * 1.4 * (1 + 0.4 * csatt) * el + 0.001, size * 1.4 * (1 - 0.5 * csatt) * el + 0.001, size * 1.4 * (1 + 0.4 * csatt) * el + 0.001);
          }
        }
        loccs(ide, RAJT + w.bajX * LEPES + 0.8, 0.2, z, 1.1);
        konfetti(w.finish < 0 ? -1 : time - w.finish, RAJT + CEL * LEPES, 1.35, 0, 1.4);

        // A győztes babérkoszorúja a célfotó után ereszkedik le.
        const bab = foto && win ? smooth((s.t - 0.5) / 0.45) : 0;
        const levesz = valt && w.veg.bab ? smooth(ota / 0.26) : 1;
        if (!valt) { w.veg.bab = bab > 0; w.veg.cedula = foto; }
        baber.visible = bab > 0 || levesz < 1;
        baber.position.set(x, y + (R + 0.25) * size + (valt ? 1.6 * levesz : 3 * (1 - bab)) + 0.12 * pulse(s.t, 0.95, 0.25), z);
        baber.rotation.set(0.22, time * 0.8, 0);
        baber.scale.setScalar(size * 1.15 * (valt ? 1 - levesz * levesz : 1) + 0.001);

        if (foto) ido(n === CEL ? (kes ? '+' + kes + ' ms' : (at / 1000).toFixed(3) + ' mp') : n + ' / ' + CEL, COLORS[i]);
        const elmegy = valt && w.veg.cedula ? smooth(ota / 0.18) : 1;
        if (foto) cedula.position.set(n === CEL ? 2.4 : x < -3 ? x + 4.6 : x - 6.4, 0.75, 0.2);
        cedula.scale.setScalar(foto ? 0.02 + 0.98 * smooth((s.t - 0.06) / 0.22) : 1.001 - elmegy);
        cedula.visible = foto || elmegy < 1;
      });

      // --- Az oroszlán mindig a legutolsó mögött liheg, a sávváltáskor átfut a másik mögé.
      const kit = vesztes >= 0 ? vesztes : o.volt, van = kit >= 0 && poses[kit].shown;
      if (vesztes >= 0) o.volt = vesztes;
      // Menetváltáskor az oroszlán a kigördülő kerekek után iramodik, a következő futamra balról jön vissza.
      if (valt && o.x > -17) {
        o.v = 1; o.fazis += dt * 20; o.x += dt * (4 + 34 * ota);
        if (o.x > 19) Object.assign(o, { x: -17, v: 0, volt: -1 });
        const ug = Math.sin(o.fazis);
        o.g.position.x = o.x; o.test.position.y = 0.95 + 0.17 * Math.abs(ug); o.test.rotation.z = 0.13 * ug - 0.1; o.fej.rotation.z = 0.08 - 0.1 * ug; o.felso.rotation.z = 0;
        o.labak.forEach((l, j) => (l.rotation.z = Math.sin(o.fazis + (j < 2 ? 0 : 2.3) + (j % 2) * 0.5)));
      }
      o.g.visible = valt ? o.x > -17 : van;
      if (van && s.phase !== 'count') {
        const w = futok[kit], cx = RAJT + w.steps * LEPES + w.ki, cz = poses[kit].z, harap = foto && vesztes >= 0 ? s.t - HARAP : -9;
        const kivar = megy && s.t < 2.2, tav = foto ? (harap > -0.32 ? kerulet + 0.55 : kerulet + 2.1) : kerulet + 1.75 + 0.35 * Math.sin(time * 2.3), hova = kivar ? -16 : cx - tav;
        const regi = o.x;
        o.x += (hova - o.x) * (1 - Math.exp(-dt * (foto ? 11 : 3.6)));
        o.z += (cz - o.z) * (1 - Math.exp(-dt * 4.5));
        const seb = clamp01(Math.abs(o.x - regi) / Math.max(dt, 0.001) / 1.6);
        o.v += (seb - o.v) * (1 - Math.exp(-dt * 8));
        o.fazis += dt * (6 + 12 * o.v);
        const ug = Math.sin(o.fazis), tamad = pulse(harap, -0.28, 0.42), nevet = foto && harap > 0.35 ? 1 : 0;
        o.g.position.set(o.x + 0.5 * tamad, 0, o.z);
        o.g.scale.setScalar(size * 1.18);
        o.test.position.y = 0.95 + 0.17 * Math.abs(ug) * o.v + 0.5 * tamad + 0.12 * nevet * Math.abs(Math.sin(time * 11));
        o.test.rotation.z = 0.13 * ug * o.v + 0.35 * tamad - 0.1;
        o.fej.rotation.z = -0.1 * ug * o.v + 0.25 * nevet + 0.08;
        o.also.rotation.z = -(0.28 + 0.2 * Math.sin(time * 9) + 0.55 * tamad) * (harap > 0.06 && harap < 0.35 ? 0.1 : 1);
        o.felso.rotation.z = 0.35 * tamad;
        o.labak.forEach((l, j) => (l.rotation.z = 1.0 * Math.sin(o.fazis + (j < 2 ? 0 : 2.3) + (j % 2) * 0.5) * o.v));
        o.farok.rotation.z = 0.3 * Math.sin(time * 5);
      }
    },
  };
}
