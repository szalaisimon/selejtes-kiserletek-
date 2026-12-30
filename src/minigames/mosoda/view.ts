import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { box, cap, gauge, ink, mint, oval, pulse, put, rim, splash, white } from '../asztal.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import { glow } from '../premium.ts';
import type { Shot, View } from '../view.ts';
import { auto } from './auto.ts';
import type { MosodaState } from './rules.ts';
import { foltok as rend, initial, kibont, percent, vehicles, wave } from './state.ts';
import { HAB, MAG, PISZOK, SAR, TRUTYI, VIZ, cseppG, darab, habG, lep, rugo, sarG, sugar, trutyiG } from './viz.ts';

/** Ennyi hab, lehulló kosz és csillanás él egyszerre egy autón. */
const HABOK = 7, HULLIK = 6, CSILLOG = 3;
/** Kocsicsere a visszaszámlálás elejétől, mp: a kész autó kigurul jobbra, aztán balról fékezve beáll a következő. */
const CSERE = { ki: 0.72, be: 0.76, gurul: 1.0, tav: 27, kerek: 0.45 };
/** Hol ül a galamb, amikor nem dolgozik. Csak egy galamb van: aki a táblán ül, az pottyant 8 mp-nél is. */
const GALAMB = { x: 1.9, y: 4.86, z: -7.45 }, INDUL = 6900, VISSZA = 9900;
/** Folt helye az autón. A telefonon ugyanez a rajz van. */
let stains = rend(0);
const hely = (j: number) => [(stains[j][0] - 50) * 0.052, (53 - stains[j][1]) * 0.051] as const;

const csillag = (parent: Group, r = 0.5) => {
  const v = put(parent, new Group());
  for (const a of [0, Math.PI / 2]) darab(v, cseppG, MAG).scale.set(0.075, r, 0.05), (v.children.at(-1)!.rotation.z = a);
  return v;
};
function allas(root: Group, color: string) {
  const g = put(root, new Group());
  // Lapos, vizes állás alacsony peremmel. Elöl a tisztaság sávja: ez a játék egyetlen mérőszáma.
  box(g, '#dbe4ea', 0, 0.09, 0, 6.12, 0.18, 4.5, 0.09).receiveShadow = true;
  const viz = box(g, '#86bfd8', 0, 0.16, -0.12, 5.7, 0.08, 3.86, 0.04);
  viz.castShadow = false; viz.receiveShadow = true;
  const tocsa = [[-1.6, 0.9, 0.8], [1.5, 1.1, 1.05], [0.2, 1.45, 0.6]].map(([x, z, r]) => { const t = darab(g, cseppG, VIZ, x, 0.2, z); t.scale.set(r, 0.035, r * 0.5); return t; });
  box(g, color, -2.44, 0.45, -1.95, 1.24, 0.72, 1.16, 0.16);
  box(g, white, -2.44, 0.8, -1.95, 1.06, 0.1, 1, 0.05);
  const kijelzo = put(g, new Group(), 0, 0.42, 2.42), szam = gauge(kijelzo, -0.12, 0.16, 0, 1.8, 1.04, 30);
  const savk = put(kijelzo, new Group(), 2.02, -0.05, 0);
  savk.rotation.x = -Math.PI / 6;
  box(savk, white, 0, 0, -0.1, 2.24, 0.66, 0.26, 0.2);
  box(savk, ink, 0, 0, 0, 2.0, 0.42, 0.16, 0.14);
  const tele = box(savk, color, 0, 0, 0.06, 1, 0.3, 0.14, 0.06), habos = darab(savk, habG, HAB, 0, 0, 0.16);
  habos.scale.setScalar(0.3);

  const a = auto(g, color), { kasztni } = a;
  a.car.scale.setScalar(0.86);
  a.car.position.set(0.44, 1.2, -0.1);
  const foltok = stains.map(([x, y], j) => {
    const [u, v] = hely(j), folt = put(kasztni, new Group(), u, v, y > 62 ? 1.02 : 0.93);
    const sar = darab(folt, sarG, j === 12 ? PISZOK : SAR), trutyi = darab(folt, trutyiG, TRUTYI);
    sar.rotation.z = trutyi.rotation.z = (j * 2.4) % 0.9 - 0.45;
    const feny = glow(folt, '#bfff73', 1.25), csillan = darab(folt, cseppG, MAG, -0.13, 0.14, 0.21);
    feny.position.z = 0.19;
    csillan.scale.set(0.09, 0.05, 0.03);
    return { folt, sar, trutyi, feny, csillan, x, left: -1, changed: -5 };
  });
  const habok = Array.from({ length: HABOK }, (_, j) => ({ o: darab(kasztni, habG, HAB), at: -9, x: 0, y: 0, s: 1, r: j * 1.7 }));
  const hullik = Array.from({ length: HULLIK }, (_, j) => ({ o: darab(kasztni, j % 2 ? trutyiG : sarG, j % 2 ? TRUTYI : SAR), at: -9, x: 0, y: 0, s: 1, vx: 0 }));
  const csillogok = Array.from({ length: CSILLOG }, () => ({ o: csillag(kasztni, 0.42), at: -9, x: 0, y: 0 }));
  // A tiszta karosszérián végigfutó fénycsík.
  const fenycsik = [0.34, 0.12].map((w) => { const m = put(kasztni, new Mesh(new PlaneGeometry(w, 1.5), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false })), 0, 0.2, 0.96); m.rotation.z = -0.42; return m; });
  const glints = [-1, 1].map((d) => { const v = csillag(kasztni, 0.62); v.position.set(d * 1.95, 1.05 - 0.75 * (d > 0 ? 1 : 0), 1.05); return v; });

  const korona = Array.from({ length: 7 }, () => darab(g, cseppG, VIZ));
  const pamacs = darab(g, habG, HAB);
  const habsapka = put(g, new Group());
  for (let j = 0; j < 4; j++) { const h = darab(habsapka, habG, HAB, [0, -0.36, 0.38, 0.03][j], [0, -0.06, -0.04, 0.42][j], j * 0.05); h.scale.setScalar([1.25, 0.9, 0.95, 0.9][j]); }
  const splat = darab(g, cseppG, PISZOK);
  const hose = put(g, new Group(), -2.03, 1.62, -1.44);
  cap(hose, '#5d7482', 0, 0, 0, 0.2, 0.56);
  cap(hose, color, 0, 0, 0.29, 0.26, 0.23);
  rim(hose, white, 0, 0, 0.4, 0.21, 0.045);
  return {
    g, viz, tocsa, szam, savk, tele, habos, ...a, foltok, habok, hullik, csillogok, fenycsik, glints, korona, pamacs, habsapka, splat, hose,
    jet: sugar(g), oblit: sugar(g), burst: splash(g, '#9fdff4', 12), pruszk: splash(g, '#b58c72', 10), pukk: splash(g, '#fffbd9', 10),
    targetX: 50, targetY: 80, last: -1, until: -1, ero: 0, mutat: 0, fenyes: 0, fut: 0, round: -1, hullam: 0, tisztaAt: -9, hk: 0, uk: 0, ck: 0,
    q: rugo(), dol: rugo(), le: rugo(), fel: 0.5, ide: 0, turul: -9,
  };
}
export async function loadMosoda(): Promise<View<MosodaState>> {
  // A kamera párja: art/labor/helyszin_mosoda.py.
  const shot: Shot = { x: 0, y: 2.9, z: 0, width: 23, height: 11.5, pitch: 30, fov: 21, tavol: 1 }, root = new Group();
  root.add(await backdrop('mosoda', shot), shadowCatcher(32, 22, 0, 0, 0));
  const title = gauge(root, 0, 3.75, -7.45, 6.2, 1.02, 12);

  // Két álló, forgó kefe a mosóalagút két oldalán: lassan, a kép hátsó szélén pörögnek.
  const kefek = [-1, 1].map((s) => {
    const k = put(root, new Group(), s * 4.95, 0, -9.1);
    cap(k, '#dfe9ee', 0, 2, 0, 0.17, 4.2).rotation.x = 0;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + j * 0.5;
      oval(k, (i + j) % 3 ? '#cfe3f3' : '#f3cdc4', Math.cos(a) * 0.42, 0.55 + j * 0.5, Math.sin(a) * 0.42, 0.34, 0.27, 0.34);
    }
    return k;
  });
  const allasok = COLORS.map((c) => allas(root, c));
  const pigeon = put(root, new Group()), test = put(pigeon, new Group());
  oval(test, '#97aebb', 0, 0, 0, 0.95, 0.66, 0.61);
  const fej = put(test, new Group(), 0.59, 0.6, 0);
  oval(fej, '#6b8998', 0, 0.06, 0, 0.55);
  oval(fej, '#b9a9dc', -0.06, -0.3, 0, 0.5, 0.22, 0.5);
  for (const o of [-1, 1]) { oval(fej, white, 0.22, 0.16, o * 0.44, 0.17); oval(fej, ink, 0.27, 0.15, o * 0.55, 0.1); }
  oval(fej, '#fbd699', 0.55, -0.01, 0, 0.36, 0.15, 0.23);
  for (let j = 0; j < 3; j++) oval(test, '#708995', -1, 0.22, 0.21 * (j - 1), 0.6, 0.12, 0.17).rotation.z = -0.42;
  for (const d of [-1, 1]) oval(test, '#ffa384', -0.1, -0.62, 0.26 * d, 0.25, 0.1, 0.11);
  const wings = [-1, 1].map((s) => { const w = put(test, new Group(), -0.14, 0.13, s * 0.4); oval(w, '#c9dae5', 0, 0, s * 0.42, 0.59, 0.16, 0.8); return w; });

  let kosz = 0, vegWash: MosodaState['wash'] | null = null;
  return {
    root, shot, shadows: true, premium: true, background: '#e9eef3',
    reset() {
      for (const a of allasok) a.round = -1;
      vegWash = null;
    },
    update(s, { poses, time, dt }) {
      const reveal = s.phase === 'reveal', megy = s.phase === 'active', valt = s.phase === 'count';
      if (reveal) vegWash = s.wash; else if (!valt) vegWash = null;
      // Mióta tart a kocsicsere. Amíg az előző autó ki nem gördült, az ő kosza és festése látszik.
      const csere = valt && vegWash ? s.t + (s.round === 2 ? 3.8 : 3) : 9, kilep = csere < CSERE.be, koszE = kilep ? kosz : s.kosz, allapot = kilep ? vegWash! : s.wash;
      const ms = reveal || kilep ? 12000 : Math.min(12000, Math.max(0, 1000 * s.t)), start = initial(koszE), { kocsi } = kibont(koszE);
      if (koszE !== kosz) { kosz = koszE; stains = rend(kosz); }
      const results = allapot.map((v, i) => (poses[i].shown ? percent(v.slice(3), koszE) : 101));
      const worst = Math.min(...results), allClean = worst === 100;
      title(reveal ? (allClean ? 'PATYOLAT!' : 'ÖBLÍTÉS') : (megy && wave(ms)) || `${s.round + 1}/3 · ${vehicles[kibont(s.kosz).kocsi]} · ${Math.ceil((12000 - (valt ? 0 : ms)) / 1000)} mp`);
      const dolgozik = megy && ms < 11900;
      kefek.forEach((k, j) => { k.rotation.y += (j ? -1 : 1) * dt * (dolgozik ? 1.7 : 0.5); });

      // --- A galamb: a táblán ül és forgatja a fejét, a dobás előtt felugrik, végigrepül a kocsik fölött, aztán visszaszáll.
      const repul = megy && ms > INDUL && ms < VISSZA, fesz = megy ? pulse(ms, INDUL - 420, 420) : 0;
      // Induláskor és érkezéskor is átmenet van az ülő és a repülő tartás közt.
      const ulve = -0.6 + 0.35 * Math.sin(time * 0.35), lebeg = repul ? smooth((ms - INDUL) / 260) * (1 - smooth((ms - VISSZA + 200) / 200)) : 0;
      if (repul) {
        const be = smooth((ms - INDUL) / 420), ki = smooth((ms - 9250) / (VISSZA - 9250));
        const kx = (ms - 8000) * 0.0125, ky = 5.6 + 0.16 * Math.sin(time * 16), kz = 0.6;
        pigeon.position.set((GALAMB.x * (1 - be) + kx * be) * (1 - ki) + GALAMB.x * ki, (GALAMB.y * (1 - be) + ky * be) * (1 - ki) + (GALAMB.y + 1.5 * (1 - ki)) * ki, (GALAMB.z * (1 - be) + kz * be) * (1 - ki) + GALAMB.z * ki);
        pigeon.rotation.y = ulve * (1 - be) + ki * (Math.PI * 2 + ulve);
        test.rotation.z = 0.06 + 0.09 * lebeg - 0.4 * pulse(ms, 7500, 430);
        test.scale.setScalar(1);
      } else {
        pigeon.position.set(GALAMB.x, GALAMB.y - 0.1 * fesz, GALAMB.z);
        pigeon.rotation.y = ulve;
        test.rotation.z = 0.06 + 0.1 * pulse((time * 0.5) % 3, 0, 0.3);
        test.scale.set(1 + 0.12 * fesz, 1 - 0.2 * fesz + 0.02 * Math.sin(time * 2.4), 1 + 0.12 * fesz);
      }
      pigeon.scale.setScalar(0.62 + 0.33 * lebeg);
      fej.rotation.y = repul ? 0 : 0.5 * Math.sign(Math.sin(time * 0.9)) * smooth(Math.abs(Math.sin(time * 0.9)) * 4);
      fej.position.x = 0.59 + (repul ? 0 : 0.09 * pulse((time * 1.3) % 2, 0, 0.35));
      wings.forEach((w, j) => { w.rotation.x = (j ? 1 : -1) * (lebeg * Math.sin(time * 22) * 0.95 + (1 - lebeg) * (0.25 - 0.9 * fesz)); w.scale.z = lebeg + (1 - lebeg) * (0.32 + 0.4 * fesz); });

      const count = poses.filter((p) => p.shown).length;
      poses.forEach((p, i) => {
        const w = allasok[i], { g, car, kasztni, szemek, szaj, kerekek, foltok, habok, hullik, csillogok, korona, pamacs, habsapka, splat, hose, glints, fenycsik } = w;
        const v = allapot[i], dirt = v.slice(3), clean = percent(dirt, koszE), k = clean / 100;
        g.visible = p.shown;
        if (!p.shown) return;
        const melyik = kilep ? s.round - 1 : s.round, uj = w.round !== melyik;
        if (uj) {
          Object.assign(w, { round: melyik, targetX: 50, targetY: 80, last: -1, until: -1, ero: 0, fenyes: k, hullam: 0, tisztaAt: -9, turul: -9 });
          for (const f of foltok) { f.left = -1; f.changed = -5; }
          for (const l of [habok, hullik, csillogok]) for (const h of l) h.at = -9;
        }
        // Két-három autónál van hely: nagyobb állás, tágabban.
        const S = count <= 2 ? 1.5 : count === 3 ? 1.1 : 1, X = p.x * (count <= 2 ? 1.5 : count === 3 ? 1.08 : 1);
        g.scale.setScalar(S);
        g.position.set(X, 0, p.z + 2.15);
        if (w.last !== v[0] && v[0] > 0) w.until = time + 0.62;
        w.last = v[0];
        w.targetX += (v[1] - w.targetX) * (1 - Math.exp(-dt * 15));
        w.targetY += (v[2] - w.targetY) * (1 - Math.exp(-dt * 15));
        const mos = megy && time < w.until;
        w.ero = clamp01(w.ero + dt * (mos ? 6.5 : -5));

        // --- Hullámok: a sár becsapódik, az autó összerándul, fél másodperc múlva kiprüsszenti.
        const hullam = [2600, 5200, 8000, 9200].filter((at) => megy && ms >= at).length;
        if (hullam > w.hullam) { w.q.v -= hullam === 3 ? 6.5 : 3.6; w.dol.v += hullam === 3 ? -2.6 : 1.3; }
        w.hullam = hullam;
        const pruszok = [2600, 5200, 9200].map((at) => (ms - at) / 1000).find((t) => t > 0.3 && t < 1.5) ?? -1, sziv = pulse(pruszok, 0.42, 0.42), kifuj = pulse(pruszok, 0.84, 0.3);

        // --- Foltok. Dörzsöléskor lepattan belőle egy darab, az utolsónál az egész leválik és a tócsába hull.
        let volt = false;
        foltok.forEach((f, j) => {
          const [x, y] = hely(j), n = dirt[j], elozo = f.left, zold = start[j] === 3;
          if (elozo > n && !uj) {
            f.changed = time; volt = true;
            const h = habok[w.hk++ % HABOK];
            Object.assign(h, { at: time, x, y, s: n ? 0.42 : 0.72 });
            if (n) { const d = hullik.filter((_, q) => (q % 2 === 1) === zold)[w.uk++ % (HULLIK / 2)]; Object.assign(d, { at: time, x, y, s: 0.5, vx: ((w.uk * 2.4) % 2) - 1 }); }
            else Object.assign(csillogok[w.ck++ % CSILLOG], { at: time + 0.28, x: x + 0.1, y: y + 0.12 });
          }
          f.left = n;
          const age = time - f.changed, le = n ? 0 : age, itt = ms >= stains[j][2], er = pulse(ms, stains[j][2], 230);
          f.folt.visible = itt && (n > 0 || age < 0.62);
          if (!f.folt.visible) return;
          // Levál: előbb megereszkedik és kifelé billen, aztán gyorsulva esik.
          const es = Math.max(0, le - 0.08);
          f.folt.position.set(x + 0.35 * es * ((j % 3) - 1), y - 0.35 * le - 7.5 * es * es, (stains[j][1] > 62 ? 1.02 : 0.93) + 0.7 * es);
          f.folt.rotation.set(-1.6 * es, 0, es * (j % 2 ? 4 : -4));
          f.sar.visible = !zold;
          f.trutyi.visible = f.feny.visible = zold;
          f.feny.visible &&= n > 0;
          f.csillan.visible = zold || j === 12;
          const meret = (0.98 + 0.42 * er) * (0.58 + (0.42 * (n || 1)) / start[j]) * (1 - smooth((le - 0.42) / 0.2)), lo = pulse(age, 0, 0.22) * (n ? 0.4 : 0.15), lenn = Math.sin(3 * time + j) * 0.035;
          f.folt.scale.set(meret * (1 + lo + lenn), meret * (1 - lo * 0.5 - lenn + 0.5 * pulse(le, 0, 0.3)), meret * (1 - 0.5 * er));
        });
        if (volt) { w.q.v += 1.5; w.dol.v += (w.targetX > 50 ? -1 : 1) * 0.55; }
        if (clean === 100 && w.tisztaAt < 0) { w.tisztaAt = time; w.q.v += 5; }
        const buszke = clean === 100, szegyen = (reveal || kilep) && clean < 100 && clean === worst, orul = time - w.tisztaAt;

        // --- Kocsicsere: előbb hátrahuppan, aztán kilő, az orra fölemelkedik. A következő fékezve áll be, és rábólint.
        const e = clamp01(csere / CSERE.ki), b = clamp01((csere - CSERE.be) / CSERE.gurul);
        const ut = kilep ? CSERE.tav * e * e * e - 0.42 * pulse(e, 0, 0.4) : (-CSERE.tav * (1 - b) ** 3) / S;
        const billen = kilep ? 0.1 * pulse(e, 0.1, 1.2) : -0.13 * pulse(b, 0.25, 0.6);
        car.position.x = 0.44 + ut;

        // --- A kasztni rugókon ül, a kerekek a földön maradnak.
        const elvezi = w.ero * (kifuj || sziv ? 0 : 1);
        const q = lep(w.q, (szegyen ? -0.13 : 0) + 0.09 * sziv - 0.2 * kifuj + (buszke ? 0.05 : 0), 150, 7.5, dt);
        const dol = lep(w.dol, (szegyen ? -0.085 : buszke ? 0.075 : 0) + 0.1 * sziv - 0.13 * kifuj + billen, 110, 7, dt);
        kasztni.position.set(0.05 * elvezi * Math.sin(time * 13), 0.42 * q + (buszke ? 0.2 * Math.abs(Math.sin(orul * 7)) * (0.25 + 0.75 * (1 - smooth((orul - 1) / 0.6))) : 0) + (b > 0 && b < 0.8 ? 0.03 * Math.abs(Math.sin(csere * 26)) : 0), 0);
        kasztni.scale.set(1 - 0.12 * q, 1 + 0.3 * q, 1 - 0.12 * q);
        kasztni.rotation.set(0.05 * elvezi * Math.sin(time * 9), 0, dol + 0.022 * elvezi * Math.sin(time * 13));
        car.rotation.y = szegyen ? -0.12 : 0;
        kerekek.forEach((c, j) => { c.scale.set(1 + 0.12 * Math.max(0, -q), 1 - 0.1 * Math.max(0, -q), 1); c.rotation.z = -ut / CSERE.kerek + (buszke ? -4.2 * smooth(orul / 1.6) : 0.05 * elvezi * Math.sin(time * 13 + j)); });
        w.fenyes += (k - w.fenyes) * (1 - Math.exp(-dt * 9));
        w.fest(kocsi, w.fenyes);
        w.lampak.forEach((l, j) => (l.emissiveIntensity = buszke ? 0.9 * +(Math.sin(time * 11 + j * Math.PI) > 0) : 0.12));

        // --- Arc: a sugarat követi, mosás közben hunyorog, tüsszentés előtt felhúzza a szemhéját, a végén büszke vagy szégyelli magát.
        const potty = megy && ms > 7300 && ms < 8000, ijed = megy && ms >= 8000 && ms < 8700, fintor = ijed ? 0 : kifuj > 0 ? 1 : 0;
        const kozel = Math.hypot(w.targetX - 86, w.targetY - 40) < 26 && w.ero > 0.3, csuk = kozel || buszke || (elvezi > 0.5 && Math.sin(time * 1.7 + i * 2) > -0.2) || fintor;
        const nyit = csuk ? -0.25 : potty || ijed ? 1.15 : szegyen ? 0.21 : sziv ? 0.55 : 0.8 - ((time * 0.27 + i * 0.31) % 1 > 0.965 ? 0.8 : 0);
        w.fel += (nyit - w.fel) * (1 - Math.exp(-dt * 20));
        const nx = potty ? -0.1 : szegyen ? 0.05 : ((w.targetX - 90) / 90) * 0.16 * (0.3 + 0.7 * w.ero), ny = potty ? 0.17 : szegyen ? -0.16 : -((w.targetY - 40) / 60) * 0.12 * w.ero;
        szemek.forEach(({ g: sz, pupilla, fedo, boldog }, j) => {
          boldog.visible = !!csuk && w.fel < 0.18;
          pupilla.visible = !boldog.visible;
          pupilla.position.set(nx, ny, 0);
          fedo.position.y = 0.3 * w.fel;
          fedo.scale.set(1, 1.5 - 0.8 * Math.min(1, w.fel), 1);
          fedo.rotation.z = szegyen ? (j ? -0.35 : 0.35) : 0;
          sz.scale.setScalar(1 + (ijed || potty ? 0.2 : 0) + 0.12 * sziv);
          sz.rotation.z = (j ? 1 : -1) * 0.05 * elvezi * Math.sin(time * 11);
        });
        const nagyszaj = ijed || potty ? 1.5 : kifuj ? 1.9 : sziv ? 0.6 : buszke ? 1.5 : szegyen ? 0.55 : 0.8 + 0.55 * elvezi;
        szaj.scale.set(buszke ? 1.25 : ijed ? 0.7 : 1, nagyszaj, 1);
        w.pruszk(pruszok - 0.88, 2.75, 1.05, 0.55, 0.95);

        // --- Víz: a cső mindig a célra néz, a becsapódásnál korona és hab.
        const cx = 0.44 + (w.targetX - 50) * 0.052 * 0.86, cy = 1.2 + (53 - w.targetY) * 0.051 * 0.86, cz = 0.78, tol = [-1.78, 1.68, -1.08], cel = [cx, cy, cz];
        hose.rotation.y = 1.02 + (w.targetX - 50) * 0.004;
        hose.position.z = -1.44 - 0.07 * w.ero * (1 + Math.sin(time * 38) * 0.35);
        w.jet(tol, cel, w.ero, time, !mos);
        const er = mos && w.ero > 0.9 ? 1 : 0;
        korona.forEach((c, j) => {
          const u = (time * 2.7 + j / 7) % 1, a = j * 2.4 + Math.floor(time * 2.7 + j / 7) * 1.3;
          c.visible = er > 0;
          c.position.set(cx + Math.cos(a) * (0.12 + 0.85 * u), cy + Math.sin(a) * 0.55 * u + 0.5 * u - 1.5 * u * u, cz + 0.2 + 0.45 * u);
          const r = 0.13 * (1 - u * u) + 0.01;
          c.scale.set(r, r * 1.35, r);
        });
        pamacs.visible = er > 0;
        pamacs.position.set(cx, cy, cz + 0.12);
        pamacs.scale.set(0.6 + 0.09 * Math.sin(time * 31), 0.54 + 0.09 * Math.cos(time * 27), 0.55);
        pamacs.rotation.z = time * 5;

        // Hab: kipuffan a dörzsölt helyen, ott ül egy kicsit, aztán lecsúszik.
        habok.forEach((h) => {
          const t = time - h.at, no = smooth(t / 0.16) + 0.22 * pulse(t, 0.1, 0.2), cs = Math.max(0, t - 0.3);
          h.o.visible = t >= 0 && t < 0.95;
          if (!h.o.visible) return;
          h.o.position.set(h.x + 0.05 * Math.sin(t * 5 + h.r), h.y - 1.5 * cs * cs - 0.2 * cs, 1.12);
          h.o.rotation.z = h.r;
          h.o.scale.setScalar(h.s * no * (1 - smooth((t - 0.5) / 0.45)) + 0.001);
        });
        hullik.forEach((d) => {
          const t = time - d.at;
          d.o.visible = t >= 0 && t < 0.62;
          if (!d.o.visible) return;
          d.o.position.set(d.x + d.vx * 0.9 * t, d.y + 1.3 * t - 7.5 * t * t, 1.15 + 1.1 * t);
          d.o.rotation.set(t * 7, 0, d.vx * t * 9);
          d.o.scale.setScalar(d.s * (1 - smooth((t - 0.45) / 0.17)));
        });
        csillogok.forEach((c) => {
          const t = time - c.at, m = pulse(t, 0, 0.42);
          c.o.visible = m > 0;
          c.o.position.set(c.x, c.y, 1.02);
          c.o.rotation.z = t * 3.4;
          c.o.scale.setScalar(m);
        });
        // Minél tisztább, annál erősebb a végigfutó fény. Teljesen tisztán gyorsabban ismétlődik.
        w.fut += dt * (buszke ? 0.75 : 0.36);
        const fut = ((w.fut + i * 0.17) % 1) * 1.7;
        fenycsik.forEach((m, j) => {
          const x = -2.3 + 4.4 * fut + j * 0.36;
          m.visible = k > 0.5 && x > -2.2 && x < 1.75;
          m.position.x = x;
          (m.material as MeshBasicMaterial).opacity = 0.7 * (k - 0.35) * Math.min(1, (x + 2.2) * 3, (1.75 - x) * 3);
        });
        glints.forEach((c, j) => { c.visible = buszke; c.rotation.z = time * 2.4; c.scale.setScalar(0.1 + 0.95 * pulse((time * 0.9 + j * 0.43) % 1, 0, 0.62)); });

        // --- A galamb pottyantása pontosan a fehér folt helyére érkezik.
        const a = smooth((ms - 7630) / 370), [px, py] = hely(12);
        splat.visible = megy && a > 0 && a < 1;
        splat.position.set(((-X - 2.6) / S) * (1 - a) + (0.44 + px * 0.86) * a, (5.2 / S) * (1 - a * a) + (1.2 + py * 0.86) * a * a, ((-p.z - 1.4) / S) * (1 - a) + 0.85 * a);
        splat.scale.set(0.2, 0.34, 0.2);
        w.pukk(megy ? (ms - 8000) / 1000 : -1, 0.44 + px, 1.35, 0.9, 1);

        // --- Mérő: a szám és a sáv együtt telik, a sáv elején habgombóc ül.
        w.mutat += (k - w.mutat) * (1 - Math.exp(-dt * 9));
        const hossz = Math.max(0.02, 1.88 * w.mutat);
        w.tele.scale.x = hossz;
        w.tele.position.x = -0.94 + hossz / 2;
        w.habos.position.x = -0.94 + hossz;
        w.habos.rotation.z = -hossz * 2;
        w.habos.scale.setScalar(0.3 + 0.16 * pulse(time - (foltok.reduce((m, f) => Math.max(m, f.changed), -5)), 0, 0.25));
        w.szam((reveal || kilep) && buszke ? (v[0] / 1000).toFixed(3) + ' mp' : clean + '%', buszke ? mint : white);
        w.savk.scale.setScalar(1 + 0.06 * pulse(orul, 0, 0.4));
        w.tocsa.forEach((t, j) => { const n = 0.75 + 0.35 * k + 0.05 * Math.sin(time * 4 + j * 2); t.scale.x = [0.8, 1.05, 0.6][j] * n; t.scale.z = [0.4, 0.52, 0.3][j] * n; });

        // --- A legkoszosabb autó gazdáját a saját csöve öblíti le.
        const rinse = reveal && !allClean && clean === worst, wash = smooth((s.t - 0.29) / 0.43), recoil = rinse ? pulse(s.t, 0.31, 0.38) : 0;
        // Fordított ív: az autó felől, a tócsából csap vissza a mosó arcába.
        w.oblit([1.2, 0.7, 1.3], [-2.2, 1.95, -1.55], rinse && s.t < 1.5 ? smooth(s.t / 0.3) * (1 - smooth((s.t - 1.15) / 0.35)) : 0, time, rinse && s.t > 1.15);
        w.burst(rinse ? s.t - 0.31 : -1, -2.44, 2.1, -1.55, 1.1);
        habsapka.visible = rinse && wash > 0.01;
        habsapka.scale.setScalar(wash * (1 + 0.12 * pulse(s.t, 0.72, 0.25)));
        habsapka.position.set(-2.44, 2.62 - 0.42 * recoil + 0.05 * Math.sin(time * 7), -1.8);
        p.node.scale.multiplyScalar(0.81 * S);
        p.node.position.set(X - 2.44 * S, 0.85 * S, p.z + 2.15 - 1.95 * S);
        p.node.rotation.set(0, rinse ? 0.2 : 0.72 + 0.12 * Math.sin(time * 2 + i), 0.29 * recoil + 0.05 * w.ero * Math.sin(time * 34));
        p.node.scale.y *= 1 - 0.19 * recoil;
        p.clip = rinse ? (s.t < 0.31 ? 'Fear' : s.t < 0.67 ? 'Hit' : 'Dizzy')
          : reveal && !allClean && clean < 100 ? 'Laugh'
          : ms >= 8000 && ms < 8800 && megy ? 'Fear'
          : clean === 100 ? 'Win' : kilep ? 'Wave' : reveal ? 'Sad' : null;
      });
    },
  };
}
