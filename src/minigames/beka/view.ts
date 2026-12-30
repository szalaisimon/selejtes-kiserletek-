import { COLORS } from '../../shared/protocol.ts';
import { DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, Shape } from 'three';
import { blue, box, cap, enamel, gauge, ink, mint, oval, put, rim, white, pulse, splash } from '../asztal.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import { glow } from '../premium.ts';
import type { Shot, View } from '../view.ts';
import { CROAK, DISZEK, HOP, hossz, KEVERES, LEAP, REST, type BekaState } from './rules.ts';

/** A négy tavirózsalevél helye a vízen. A maszkok ezek között cserélnek. */
const place = (i: number) => (i - 1.5) * 6.3;
/** Ide csobbannak a fejekről visszaugró békák, a stég és a levelek közé. */
const TO_Z = -3.4;
const PAD_Z = -7.6, PAD_Y = -0.1, SIZE = 1.3;

/** A menetváltás órája a visszaszámlálás elejétől: a béka lebukik, a maszk lecsapódik, aztán új dísz pottyan a fejekre. */
const CSUK = { le: 0.14, csap: 0.3, disz: 0.62, gap: 0.09, esik: 0.26 };

/** Egy békaugrás: leguggol, megnyúlva repül, reccsenve érkezik, túllendül, megnyugszik. */
function leap(t: number, start: number, fly: number) {
  const k = clamp01((t - start) / fly), after = t - start - fly;
  const crouch = k > 0 ? 0 : smooth((t - start + 0.17) / 0.12);
  const stretch = k > 0 && k < 1 ? 0.2 + 0.36 * Math.abs(1 - 2 * k) : 0;
  const land = after > 0 ? Math.exp(-7.5 * after) * Math.cos(24 * after) : 0;
  const tall = Math.max(0.35, 1 - 0.46 * crouch + stretch - 0.56 * land);
  return { k, y: 4 * k * (1 - k), tall, wide: 1 / Math.sqrt(tall), lean: k < 1 ? 1 - 2 * k : 0, land };
}
/** Kemény, túllendülő nyitás 0-ról 1-re. */
const pop = (u: number) => (u <= 0 ? 0 : 1 - Math.exp(-7 * u) * Math.cos(9 * u));

function leaf(root: Group, i: number) {
  const g = put(root, new Group(), place(i), PAD_Y, PAD_Z), shape = new Shape();
  shape.moveTo(0, 0);
  shape.absarc(0, 0, 2.35, 0.32 + i, 6.0 + i, false);
  shape.lineTo(0, 0);
  const m = put(g, new Mesh(new ExtrudeGeometry(shape, { depth: 0.1, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 40 }), enamel('#93c9ac')), 0, -0.18, 0);
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  const ring = put(g, new Mesh(new RingGeometry(0.93, 1, 56), new MeshBasicMaterial({ color: '#e6f3ff', transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })), 0, -0.17, 0);
  ring.rotation.x = -Math.PI / 2;
  return { g, ring, digit: gauge(g, 0, 0.12, 2.95, 1.5, 0.86, 9) };
}
function mask(root: Group) {
  const g = put(root, new Group());
  oval(g, '#668990', 0, 1.56, 0, 1.74, 1.69, 1.25);
  box(g, '#597881', 0, 0.43, 0, 3.06, 0.76, 2.25, 0.36);
  for (const s of [-1, 1]) {
    const lens = put(g, new Group(), s * 0.77, 2.02, 0.98);
    lens.rotation.y = s * 0.3;
    cap(lens, white, 0, 0, 0, 0.79, 0.31);
    cap(lens, ink, 0, 0, 0.19, 0.68, 0.18);
    rim(lens, blue, 0, 0, 0.29, 0.58, 0.055);
    oval(lens, '#c7ebfc', -0.21, 0.24, 0.31, 0.2, 0.11, 0.04).rotation.z = 0.62;
    oval(lens, white, 0.13, 0.34, 0.31, 0.063);
    box(g, blue, s * 1.65, 1.68, 0, 0.33, 0.84, 0.74);
  }
  cap(g, ink, 0, 0.84, 1.12, 0.73, 0.71);
  for (let j = 0; j < 3; j++) rim(g, blue, 0, 0.84, 1.12 + j * 0.23, 0.73, 0.093);
  cap(g, white, 0, 0.84, 1.64, 0.72, 0.24);
  for (let j = -2; j <= 2; j++) box(g, ink, 0.2 * j, 0.84, 1.78, 0.11, 0.88 - 0.1 * j * j, 0.09);
  return { g, diszek: Array.from({ length: DISZEK }, (_, i) => dekor(g, i)) };
}
/** Ami a maszk fején ül: cilinder, party-csákó, nyuszifül, virág, ördögszarv. */
function dekor(g: Group, melyik: number) {
  const d = put(g, new Group(), 0, 3.1, 0);
  if (melyik === 0) {
    cap(d, ink, 0, 0.06, 0, 1.15, 0.16).rotation.x = 0;
    cap(d, ink, 0, 0.66, 0, 0.74, 1.1).rotation.x = 0;
    cap(d, '#ff9c8d', 0, 0.3, 0, 0.77, 0.26).rotation.x = 0;
  } else if (melyik === 1) {
    for (let j = 0; j < 5; j++) cap(d, j % 2 ? '#fff3c4' : '#f58fb6', 0, 0.12 + j * 0.3, 0, 0.82 - j * 0.16, 0.3).rotation.x = 0;
    oval(d, '#ffd45e', 0, 1.62, 0, 0.27);
  } else if (melyik === 2) {
    for (const s of [-1, 1]) {
      const f = put(d, new Group(), s * 0.56, 0.7, 0);
      f.rotation.z = -s * 0.2;
      oval(f, '#f4f0f7', 0, 0, 0, 0.34, 1.05, 0.24);
      oval(f, '#ffb5c5', 0, -0.05, 0.16, 0.19, 0.78, 0.12);
    }
  } else if (melyik === 3) {
    cap(d, '#6fbf74', 0, 0.3, 0, 0.09, 0.8).rotation.x = 0;
    for (let j = 0; j < 6; j++) oval(d, '#ff9ecb', Math.cos(j * 1.047) * 0.44, 1 + Math.sin(j * 1.047) * 0.44, 0, 0.3, 0.3, 0.14);
    oval(d, '#ffe07a', 0, 1, 0.1, 0.27, 0.27, 0.16);
  } else for (const s of [-1, 1]) for (let j = 0; j < 4; j++) oval(d, j > 2 ? '#ffd9a0' : '#e8635a', s * (0.7 + 0.1 * j * j * 0.5), 0.02 + 0.28 * j, 0, 0.34 - 0.07 * j, 0.26, 0.34 - 0.07 * j);
  return d;
}
function frog(root: Group) {
  const g = put(root, new Group()),
    green = '#8ad56c';
  const sac = oval(g, '#e1f3a5', 0, 0.3, 0.5, 0.5, 0.4, 0.4);
  oval(g, green, 0, 0.54, 0, 0.96, 0.58, 0.65);
  oval(g, '#e1f3a5', 0, 0.31, 0.29, 0.74, 0.34, 0.44);
  oval(g, ink, 0, 0.47, 0.69, 0.32, 0.13, 0.04);
  const tongue = oval(g, '#ff9d97', 0.1, 0.38, 0.76, 0.19, 0.09, 0.08);
  const eyes: { eye: Group; pupil: Group }[] = [];
  for (const s of [-1, 1]) {
    oval(g, green, 0.48 * s, 0.98, 0.12, 0.43);
    const eye = put(g, new Group(), 0.48 * s, 1.02, 0.28);
    oval(eye, white, 0, 0, 0, 0.345);
    const pupil = put(eye, new Group(), 0, 0, 0.26);
    oval(pupil, ink, 0, 0, 0, 0.19);
    oval(pupil, white, -0.06, 0.08, 0.17, 0.064);
    oval(g, '#ffbca4', s * 0.71, 0.53, 0.44, 0.17, 0.085, 0.07);
    eyes.push({ eye, pupil });
    oval(g, green, 0.87 * s, 0.19, 0, 0.38, 0.21, 0.53);
    for (let i = 0; i < 3; i++) oval(g, green, s * (0.42 + 0.18 * i), 0.08, 0.66, 0.13, 0.083, 0.22);
  }
  return {
    g,
    look(time: number, target: number, lick: number, croak = 0) {
      for (const { eye, pupil } of eyes) {
        eye.scale.y = 1 - 0.94 * pulse(time % 2.1, 1.05, 0.14);
        pupil.position.x = 0.12 * target;
      }
      // A brekegés: a torokzsák nagyra fújódik, a szem kidülled.
      sac.scale.set(0.5 + 0.38 * croak, 0.3 + 0.22 * croak, 0.36 + 0.42 * croak);
      sac.position.z = 0.3 + 0.36 * croak;
      for (const { eye } of eyes) eye.scale.x = eye.scale.z = 1 + 0.2 * croak;
      tongue.scale.z = 0.1 + lick * 0.46;
      tongue.position.z = 0.76 + lick * 0.39;
      tongue.position.y = 0.38 - 0.16 * lick;
      tongue.rotation.x = 0.32 * lick;
    },
  };
}

export async function loadBeka(): Promise<View<BekaState>> {
  // A kamera párja: art/labor/helyszin_beka.py.
  const shot: Shot = { x: 0, y: 3.5, z: 0, width: 21, height: 11.8, pitch: 9, fov: 34, tavol: 1 },
    root = new Group();
  root.add(await backdrop('beka', shot), shadowCatcher(23, 8, 0, 0, 5.9));
  const pads = Array.from({ length: 4 }, (_, i) => leaf(root, i));
  const masks = pads.map(() => mask(root));
  // Minden maszk egyforma, csere után a modellek visszaállnak a saját levelükre: ezt a közös simítás nem húzhatja el.
  for (const m of masks) m.g.userData.nyers = true;
  // Mikor ért utoljára a levélre egy maszk: ettől rogy meg, és ettől fut szét a gyűrű a vízen.
  const landed = masks.map(() => -9);
  let last = { phase: '', t: 0, from: 0, to: 0 };
  const status = gauge(root, 0, 8.32, -9.6, 7.4, 1, 9);
  // Ritka szentjánosbogarak a kép két szélén.
  const flies = [[-9.4, 4.4, -1], [-8.2, 6.6, -4], [9.5, 3.9, -1], [8.3, 7.2, -5], [-10.6, 2.9, -3]].map(([x, y, z], i) => ({ x, y, z, i, light: glow(root, '#fff0a0', 1), core: oval(root, '#fff3b8', 0, 0, 0, 0.07) }));
  for (const f of flies) f.core.castShadow = false;
  // Színes zsetonok mutatják, ki melyik álarcra esküdött.
  const bets = COLORS.map((color) => {
    const coin = put(root, new Group());
    cap(coin, color, 0, 0, 0, 0.32, 0.23);
    rim(coin, white, 0, 0, 0.11, 0.27, 0.046);
    return coin;
  });
  const star = frog(root),
    guests = COLORS.map(() => ({ ...frog(root), drops: splash(root, '#b8e595', 9) }));
  // A vendégbékák és a zsetonok útja elejétől végéig itt dől el.
  for (const o of [...guests.map((v) => v.g), ...bets]) o.userData.nyers = true;
  // Az előző menet vége: a visszaszámlálás alatt innen pakol össze a színpad.
  const veg = { f: -1, disz: 0, picks: [] as number[] }, yaw = COLORS.map(() => 0);
  return {
    root, shot, shadows: true, premium: true, background: '#7f9fcd',
    reset() {
      landed.fill(-9);
      veg.f = -1;
    },
    update({ phase, round, t, from, to, hova, fajta, disz, frog: f, picks }, ctx) {
      const jump = phase === 'jump',
        reveal = phase === 'reveal',
        show = phase === 'show',
        swap = phase === 'swap',
        pick = phase === 'pick',
        time = ctx.time,
        zar = phase === 'count' && veg.f >= 0,
        csapda = zar ? veg.f : f;
      if (reveal) { veg.f = f; veg.picks = picks; veg.disz = disz; } else if (!zar) veg.f = -1;
      status(
        round +
          1 +
          '/5   ' +
          (pick
            ? t < 5
              ? 'TIPP!   ' + Math.ceil(5 - t)
              : 'STOP'
            : jump
              ? 'ÁTSZÖKIK!'
              : phase === 'count' || (show && fajta)
                ? 'KEVERÉS: ' + KEVERES[fajta]
              : reveal
                ? 'BREKK!'
                : show
                  ? 'ITT VAGYOK!'
                  : 'FIGYELJ!')
      );
      const kesz = hossz(round, hova) - REST;
      if (swap && t >= kesz && (last.phase !== 'swap' || last.t < kesz || last.t > t)) hova.forEach((h, i) => { if (h !== i) landed[i] = time; });
      if (jump && t >= 0.92 && (last.phase !== 'jump' || last.t < 0.92)) landed[from] = landed[to] = time;
      if (show && t >= 1.66 && (last.phase !== 'show' || last.t < 1.66)) landed[f] = time;
      if (zar && t >= CSUK.csap && (last.phase !== 'count' || last.t < CSUK.csap)) landed[csapda] = time;
      last = { phase, t, from, to };
      const victim = ctx.poses.findIndex((p, i) => p.shown && picks[i] !== f);
      const k = swap ? smooth(t / kesz) : 0,
        hop = leap(t, HOP.from, HOP.to - HOP.from);
      const arc = Math.sin(Math.PI * k);
      const watch = show || reveal ? place(f) : jump || swap ? place(from) + (place(to) - place(from)) * (jump ? hop.k : k) : 0;
      const dir = Math.sign(to - from);
      masks.forEach(({ g, diszek }, i) => {
        // Aki a `from` irányába indul, az elöl megy, a szembejövő hátul.
        const ide = hova[i], merre = Math.sign(ide - i), s = swap && merre ? (merre === dir ? 1 : -1) : 0;
        // Díszcsere: a régi kalap felpattan és elfogy, az új rápottyan, a maszk belerogy.
        const cs = zar ? t - CSUK.disz - i * CSUK.gap : 9, ej = clamp01((cs - 0.12) / CSUK.esik), ul = cs - 0.12 - CSUK.esik;
        diszek.forEach((d, j) => {
          const regi = zar && j === veg.disz && cs < 0.2, uj = j === disz && (!zar || cs > 0.12);
          d.visible = regi || uj;
          if (regi) {
            const k = clamp01(cs / 0.2);
            d.position.y = 3.1 + 1.5 * k * (2 - k); d.rotation.y = 5 * k; d.scale.setScalar(Math.max(0.001, 1 - k * k));
          } else if (uj) {
            const h = ul > 0 ? Math.exp(-9 * ul) * Math.cos(30 * ul) : 0;
            d.position.y = 3.1 + 4 * (1 - ej * ej); d.rotation.y = 4 * (1 - ej);
            d.scale.set(1 + 0.16 * h, (1 - 0.3 * h) * Math.min(1, 0.3 + 2 * ej), 1 + 0.16 * h);
          }
        });
        const lift =
          show && i === f
            ? pop(t / 0.22) * (1 - smooth((t - 1.5) / 0.16))
            : reveal && i === f
              ? pop(t / 0.22)
              : zar && i === csapda
                ? 1 - smooth((t - CSUK.le) / (CSUK.csap - CSUK.le))
              : jump && (i === from || i === to)
                ? pop(t / 0.2) * (1 - smooth((t - 0.8) / 0.12))
                : 0;
        // Az egyik elöl, alacsonyan, a másik hátul, magasan: a két út a csere közepén sem takarja egymást. Távoli cserénél végig ott maradnak, hogy a köztük állót is kikerüljék.
        const long = Math.abs(ide - i) > 1,
          bend = long ? Math.min(1, arc * 1.7) : arc;
        const since = time - landed[i],
          squash = (s && k < 1 ? 0 : Math.exp(-11 * since) * Math.cos(26 * since)) + (ul > 0 && ul < 1 ? 0.6 * Math.exp(-12 * ul) * Math.cos(28 * ul) : 0),
          ringat = 0.025 * Math.sin(time * 1.3 + i * 1.7);
        const speed = s ? merre * arc : 0;
        const tall = 1 - 0.13 * squash + 0.05 * Math.abs(speed);
        g.position.set(
          place(i) + (s ? (place(ide) - place(i)) * k : 0),
          ringat + lift * 2.75 + (s > 0 ? (long ? 1.05 : 0.7) : s < 0 ? 3.35 : 0) * bend,
          PAD_Z + (s > 0 ? (long ? 3.1 : 2.2) : s < 0 ? -1.9 : 0) * bend
        );
        g.rotation.z = -speed * 0.2 - lift * 0.1;
        g.rotation.y = speed * 0.4;
        g.scale.set(SIZE / Math.sqrt(tall), SIZE * tall, SIZE / Math.sqrt(tall));
        const { g: pad, ring, digit } = pads[i];
        pad.position.y = PAD_Y - 0.12 * squash + ringat;
        const wave = clamp01(since / 0.7);
        ring.visible = wave < 1;
        ring.scale.setScalar(2.4 + 1.5 * wave);
        ring.material.opacity = 0.75 * (1 - wave);
        digit(String(i + 1), (reveal || (zar && t < CSUK.csap)) && i === csapda ? mint : white);
      });
      // A csillag maga: mutatkozik, lebukik, átszökik.
      const duck = show ? smooth((t - 1.32) / 0.2) : zar ? smooth(t / 0.2) : 0,
        born = show ? pop(t / 0.25) : 1,
        proud = reveal ? pulse(t, CROAK.reveal, 0.42) + pulse(t, 1.35, 0.4) : show ? pulse(t, CROAK.show, 0.4) : 0;
      star.g.visible = show || jump || reveal || (zar && t < CSUK.csap + 0.05);
      const tall = jump ? hop.tall : (1 - 0.45 * duck) * (0.75 + 0.25 * born) * (1 + 0.05 * Math.sin(time * 7));
      star.g.scale.set(1.5 / Math.sqrt(tall), 1.5 * tall, 1.5 / Math.sqrt(tall));
      star.g.rotation.z = jump ? -dir * 0.75 * hop.lean * (hop.k > 0 ? 1 : 0) : 0.04 * Math.sin(time * 7);
      star.look(time, jump ? dir : Math.sin(time * 5), show ? pulse(t, 0.9, 0.36) : 0, proud);
      star.g.position.set(
        jump ? place(from) + (place(to) - place(from)) * hop.k : place(csapda),
        PAD_Y + 0.16 + (jump ? (2.5 + 0.25 * Math.abs(to - from)) * hop.y : 0),
        PAD_Z + 0.4 + (jump ? 3.3 * hop.y : 0)
      );
      for (const { x, y, z, i, light, core } of flies) {
        const px = x + 0.7 * Math.sin(time * 0.43 + i * 2.1) + 0.2 * Math.sin(time * 1.7 + i), py = y + 0.5 * Math.sin(time * 0.61 + i * 1.3);
        const on = smooth(0.5 + 0.9 * Math.sin(time * 1.1 + i * 1.9));
        light.position.set(px, py, z);
        core.position.set(px, py, z);
        light.scale.setScalar(0.25 + 1.15 * on);
        core.scale.setScalar(0.045 + 0.035 * on);
      }
      let turn = 0;
      ctx.poses.forEach((p, i) => {
        const tippek = zar ? veg.picks : picks,
          rossz = (reveal || zar) && p.shown && tippek[i] !== csapda,
          wrong = rossz && reveal,
          sorszam = rossz ? turn++ : 0,
          start = LEAP.from + sorszam * LEAP.gap,
          jumpIn = leap(zar ? 9 : t, start, LEAP.fly),
          impact = t - start - LEAP.fly;
        const bet = bets[i],
          choice = tippek[i],
          // Összepakoláskor a zseton visszaszáll a gazdájához.
          haza = zar ? smooth((t - 0.04 * i) / 0.36) : 0;
        bet.visible = p.shown && (reveal || zar) && choice >= 0 && haza < 1;
        if (bet.visible) {
          const pile = tippek.flatMap((c, j) => (c === choice && ctx.poses[j].shown ? [j] : []));
          // A maszk tetejére kerülnek: ott a fejeken ülő békák sem takarják el őket.
          const x = place(choice) + (pile.indexOf(i) - (pile.length - 1) / 2) * 0.92,
            slide = zar ? 1 - haza : smooth(t / 0.3),
            top = 4.3 + 2.75 * (choice === csapda ? (zar ? 1 : pop(t / 0.22)) : 0);
          bet.position.set(p.x + (x - p.x) * slide, 0.5 + (top - 0.5) * slide + 1.2 * Math.sin(slide * Math.PI), p.z + (PAD_Z + 0.9 - p.z) * slide);
          bet.scale.setScalar(1.35 * (zar ? 1 - smooth((haza - 0.7) / 0.3) : smooth(t / 0.12)) + 0.001);
          bet.rotation.x = -0.3;
        }
        const hit = wrong ? jumpIn.land : 0,
          croak = wrong ? pulse(impact, CROAK.head, 0.34) + pulse(impact, 0.72, 0.3) : 0;
        p.node.scale.multiplyScalar(0.86);
        // A fej alóla kirogy, aztán ugyanazzal a rugóval túllendül, amelyikkel a béka.
        p.node.scale.y *= 1 - 0.4 * hit;
        p.node.scale.x *= 1 + 0.2 * hit;
        p.node.scale.z *= 1 + 0.2 * hit;
        const fordul = reveal
          ? !wrong && victim >= 0
            ? Math.sign(ctx.poses[victim].x - p.x) * 0.68
            : 0
          : 0.36 * Math.tanh((watch - p.x) / 5);
        yaw[i] += (fordul - yaw[i]) * (1 - Math.exp(-13 * ctx.dt));
        p.node.rotation.y = yaw[i];
        p.node.rotation.z = 0;
        p.clip = reveal ? (wrong ? (impact > 0.25 ? 'Dizzy' : 'Fear') : victim < 0 ? 'Win' : 'Laugh') : null;
        const { g, look, drops } = guests[i],
          head = 1.86 * (1 - 0.4 * hit),
          a = jumpIn.k;
        look(time + i * 0.3, -Math.sign(p.x), pulse(impact, 1.05, 0.3), croak);
        // A menet végén a fejekről visszaugranak a tóba.
        const vissza = leap(t, 0.1 + sorszam * 0.06, 0.4), merul = zar ? t - 0.5 - sorszam * 0.06 : -1;
        drops(wrong ? impact : rossz && merul > 0 ? merul : -1, p.x, wrong ? 1.9 : -0.1, wrong ? p.z + 0.3 : TO_Z, 1);
        g.visible = (wrong && t > start - 0.1) || (rossz && zar && merul < 0.12);
        if (zar) {
          if (!g.visible) return;
          const q = vissza.k, m = 0.74 * (1 - smooth(merul / 0.12)) + 0.001;
          g.position.set(p.x, 1.86 * (1 - q) - 0.3 * q + 2.6 * vissza.y, p.z + (TO_Z - p.z) * q);
          g.rotation.set(-0.6 * vissza.lean * (q > 0 ? 1 : 0), Math.PI * smooth(q / 0.5), 0);
          g.scale.set(m * vissza.wide, m * vissza.tall, m * vissza.wide);
          return;
        }
        const side = Math.sign(p.x - place(f)) || 1,
          size = 0.74 * smooth((t - start + 0.1) / 0.16) + 0.001;
        g.position.set(place(f) + (p.x - place(f)) * a, PAD_Y + 0.1 + (head - PAD_Y - 0.1) * a + 3.1 * jumpIn.y, PAD_Z + 0.9 + (p.z - PAD_Z - 0.9) * a);
        g.rotation.z = -side * 0.8 * jumpIn.lean * (a > 0 ? 1 : 0) + (impact > 0 ? 0.05 * Math.sin(time * 5 + i) : 0);
        g.rotation.x = a > 0 && a < 1 ? 0.5 * jumpIn.lean : 0;
        g.rotation.y = 0;
        const fat = 1 + 0.08 * croak;
        g.scale.set(size * jumpIn.wide * fat, size * jumpIn.tall * fat, size * jumpIn.wide * fat);
      });
    },
  };
}
