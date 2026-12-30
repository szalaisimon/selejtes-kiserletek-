import { Group } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { ETELEK, ETEL_NEV, etelSvg, FOGAS, SZTAROK, type Etel, type Fogas, type Sztar } from '../../shared/etelek.ts';
import { bench, box, gauge, ink, mint, pulse, put, splash, white } from '../asztal.ts';
import { lettering, shadowCatcher } from '../diszlet.ts';
import { smooth } from '../kozos.ts';
import { lcd } from '../premium.ts';
import type { Load, View } from '../view.ts';
import { etel, felhok, TALP, tanyer } from './kellek.ts';
import { felfedes, IDO, masik as parja, UTEM, type PukiState } from './state.ts';
import { szorny, type Jatek } from './szorny.ts';

/** A két sztár az asztal hátsó sarkaiban áll, a saját széke előtt. A székek az art/labor/probak.py-ban vannak. */
const HELYE: Record<Sztar, { x: number; z: number }> = { konor: { x: -6.75, z: -3.5 }, kolen: { x: 6.6, z: -3.3 } };
/** A névtábláké is: a székek közepe. */
const SZEK: Record<Sztar, number> = { konor: -7.6, kolen: 7.5 };
const TANYER = { z: -1.55, koz: 1.98 };
/** Tálaláskor előbb az előző menet tányérjai repülnek a falánk sztár szájába, ennyi mp után jönnek az újak. */
const LESZED = 0.24;
const hely = (k: number, db: number) => (k - (db - 1) / 2) * TANYER.koz;
const nyugi = (): Jatek => ({ hang: null, t: 0, eszik: 0, nez: 0, fel: 0, kuncog: 0, modor: 0, hajol: 0, orul: 0, pir: 0 });

/** A telefon rajzai a kijelző tálcáira is felkerülnek. */
async function rajzok(): Promise<Record<Etel, HTMLImageElement>> {
  const list = await Promise.all(ETELEK.map(async (e) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(etelSvg(e).replace('<svg ', '<svg width="128" height="128" '));
    await img.decode();
    return [e, img] as const;
  }));
  return Object.fromEntries(list) as Record<Etel, HTMLImageElement>;
}

/** Egy játékos tálcája az asztalon: tippeléskor csak az látszik, hányat adott be, felfedéskor az is, mit. */
function talca(root: Group, szin: string, kep: Record<Etel, HTMLImageElement>) {
  const g = put(root, new Group()), W = 2.5, H = 0.72;
  g.rotation.x = -0.62;
  box(g, szin, 0, 0, -0.16, W + 0.2, H + 0.2, 0.22, 0.12);
  box(g, white, 0, 0, -0.06, W + 0.04, H + 0.04, 0.1, 0.06);
  const lap = lcd(g, W, H, 0, 0, 0.01, 0);
  return {
    g,
    rajzol(db: number, bead: number, tipp: Etel[], sor: Etel[]) {
      lap.draw(JSON.stringify([db, bead, tipp, sor]), (c, w, h) => {
        const s = Math.min(h * 0.9, w / db - 3), koz = (w - db * s) / (db + 1);
        for (let i = 0; i < db; i++) {
          const x = koz + i * (s + koz), y = (h - s) / 2, nyilt = i < sor.length, jo = nyilt && tipp[i] === sor[i];
          c.lineWidth = 3;
          c.strokeStyle = nyilt ? (jo ? '#2f9c6a' : '#9fb0ba') : '#b9cdd8';
          c.fillStyle = nyilt ? (jo ? '#cdf3df' : '#e6ecef') : i < bead ? szin : '#f1f6f9';
          c.beginPath(); c.roundRect(x + 2, y + 2, s - 4, s - 4, s * 0.2); c.fill(); c.stroke();
          if (!nyilt) continue;
          if (tipp[i]) { c.globalAlpha = jo ? 1 : 0.6; c.drawImage(kep[tipp[i]], x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76); c.globalAlpha = 1; }
          // Pipa és kereszt: a színe nélkül is egyértelmű.
          c.lineWidth = s * 0.13; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = jo ? '#1d7a50' : ink;
          c.beginPath();
          if (jo) { c.moveTo(x + s * 0.55, y + s * 0.76); c.lineTo(x + s * 0.68, y + s * 0.89); c.lineTo(x + s * 0.93, y + s * 0.58); }
          else { c.moveTo(x + s * 0.62, y + s * 0.62); c.lineTo(x + s * 0.9, y + s * 0.9); c.moveTo(x + s * 0.9, y + s * 0.62); c.lineTo(x + s * 0.62, y + s * 0.9); }
          c.stroke();
        }
      });
    },
  };
}

export async function loadPuki(load: Load): Promise<View<PukiState>> {
  const [lab, kep, kellek, ...modellek] = await Promise.all([bench('puki', 22, 2.9, 14, shadowCatcher(17.2, 10, 0, 0, 1.1)), rajzok(), load('labor/puki'), ...SZTAROK.map((k) => load('labor/' + k))]), { root } = lab;
  const sztar = Object.fromEntries(SZTAROK.map((k, i) => [k, szorny(root, k, modellek[i])])) as Record<Sztar, ReturnType<typeof szorny>>;
  for (const k of SZTAROK) {
    // A névtábla a szék tetején áll, ahol semmi sem takarja el.
    const tabla = put(root, new Group(), SZEK[k], k === 'konor' ? 6.85 : 5.4, -6.7);
    tabla.rotation.x = -0.2;
    box(tabla, k === 'konor' ? '#a5e3cb' : '#ffc6a4', 0, 0, -0.08, 2.9, 0.98, 0.2, 0.14);
    box(tabla, white, 0, 0, 0.02, 2.66, 0.74, 0.12, 0.08);
    put(tabla, await lettering(k.toUpperCase(), 0.74, ink), 0, -0.01, 0.1);
  }
  const kiiras = gauge(root, 0, 6.55, -6, 5.6, 1.0, 14);
  const tanyerok = Array.from({ length: 5 }, () => tanyer(root, kellek)), szamok = tanyerok.map((_, i) => ({ g: gauge(root, 0, 0.62, TANYER.z + 0.62, 0.62, 0.54, 14), i }));
  // A számtáblák helye menetenként más: a csoportjukat a gyökér gyerekei közül vesszük elő.
  const szamHely = root.children.slice(-5);
  const mintak = Object.fromEntries(ETELEK.map((e) => { const g = etel(root, kellek, e); g.scale.setScalar(1.7); return [e, g]; })) as Record<Etel, Group>;
  const felho = felhok(root, kellek), talcak = COLORS.map((c) => talca(root, c, kep)), pottyok = COLORS.map(() => splash(root, '#d5e4ff', 9));
  /** Az előző menet vége: ami még az asztalon és a tálcákon áll. */
  const veg = { db: 0, sor: [] as Etel[], tipp: [] as Etel[][], bead: [] as number[] }, fordul = COLORS.map(() => 0);

  return {
    ...lab,
    update(s, { poses, time, dt }) {
      const { phase, round, t, ki, n, mult, db } = s, szol = s.etel, bemutat = phase === 'etlap' || phase === 'kostolo';
      const felfed = phase === 'leleplezes', itelet = felfed ? t - felfedes(db) : -1, vege = phase === 'meghajlas', masik = parja(ki);
      // A mai étlap: melyik ételnek milyen a hangja és a felhője. A végén mind az öt együtt látszik.
      const fogas = (e: Etel): Fogas => s.menu.find((f) => f.etel === e) ?? s.menu[0], lista = phase === 'etlap' && n === FOGAS;
      felho.kezd(time);
      const { db: regiDb, sor: regiSor } = veg, leszed = phase === 'talalas' && t < LESZED && regiDb > 0;
      if (felfed) Object.assign(veg, { db, sor: s.sor, tipp: s.tipp, bead: s.bead });
      else if (phase !== 'talalas') veg.db = 0;

      // --- Kiírás ---
      kiiras(
        phase === 'kostolo' ? (szol && mult < IDO.etlap ? ETEL_NEV[szol] : 'KÓSTOLD MEG!')
          : phase === 'etlap' ? (szol ? ETEL_NEV[szol] : lista ? 'EZ A MAI ÉTLAP!' : 'ÉTLAP')
            : vege ? 'KÖSZÖNJÜK!'
              : `${round + 1}/5   ${phase === 'tipp' ? (t < IDO.tipp ? `TIPP!   ${Math.max(1, Math.ceil(IDO.tipp - t))}` : 'STOP') : felfed ? 'MI VOLT AZ?' : phase === 'talalas' ? 'TÁLALVA!' : 'FIGYELJ!'}`,
        phase === 'tipp' ? '#ffe9a8' : felfed || vege ? mint : undefined,
      );

      // --- A két sztár ---
      const jatek: Record<Sztar, Jatek> = { konor: nyugi(), kolen: nyugi() };
      const kozepre = (k: Sztar) => (k === 'konor' ? 1 : -1);
      for (const k of SZTAROK) { const j = jatek[k]; j.nez = kozepre(k) * 0.5; j.fel = -0.3; }
      if (szol && !vege) {
        Object.assign(jatek[ki], { hang: fogas(szol).hang, t: mult, nez: kozepre(ki) * -0.2, fel: 0.4 });
        jatek[masik].nez = kozepre(masik); jatek[masik].fel = 0;
        jatek[masik].kuncog = pulse(mult, 0.25, 1); jatek[masik].modor = (round * 2 + n + (ki === 'konor' ? 0 : 1)) % 3;
        jatek[ki].pir = smooth((mult - 0.5) / 0.4);
      } else if (phase === 'talalas') {
        for (const k of SZTAROK) if (round === 4 || k === ki) jatek[k].eszik = pulse(t, 0.05, IDO.talalas + 0.1);
      } else if (phase === 'tipp') {
        for (const k of SZTAROK) { jatek[k].nez = Math.sin(time * (k === 'konor' ? 0.9 : 1.7)); jatek[k].fel = -0.6; }
      } else if (felfed) {
        const most = Math.min(db - 1, Math.max(0, Math.floor((t - 0.35) / IDO.fedo))), x = hely(most, db);
        for (const k of SZTAROK) { jatek[k].nez = Math.tanh((x - HELYE[k].x) / 6); jatek[k].orul = itelet > 0 ? smooth(itelet / 0.25) * (1 - smooth((itelet - 1.3) / 0.35)) : 0; }
      }
      for (const k of SZTAROK) {
        const { g } = sztar[k], itt = HELYE[k];
        // A végén átugranak az asztalon, és elöl hajolnak meg.
        const u = vege ? smooth(t / 0.62) : 0, cel = k === 'konor' ? -2.7 : 2.5;
        g.position.set(itt.x + (cel - itt.x) * u, 0.02 + 1.7 * Math.sin(Math.PI * u), itt.z + (-0.4 - itt.z) * u);
        // Kicsit a középső tálak felé fordulnak, a végén a közönség felé.
        g.rotation.y = kozepre(k) * 0.2 * (1 - u);
        if (vege) {
          const j = jatek[k];
          j.nez = 0; j.fel = -0.2;
          j.hajol = smooth((t - 0.66) / 0.24) * (1 - smooth((t - 1.5) / 0.26));
          j.orul = smooth((t - 1.72) / 0.2);
          j.pir = szol ? 1 : 0;
          if (szol && k === ki) { j.hang = fogas(szol).hang; j.t = mult; }
        }
        sztar[k].update(time, dt, jatek[k]);
      }

      // --- A felhő: a hang képe. Kijön, a saját tányérja fölé száll, és mire a következő jön, eloszlik. ---
      if (szol) {
        const { felho: alak } = fogas(szol), hossz = bemutat ? IDO.etlap : UTEM[ki], be = smooth(mult / 0.42), el = 1 - smooth((mult - hossz + 0.2) / 0.17), { g, farol } = sztar[ki];
        const x0 = g.position.x + farol.x, z0 = g.position.z - 0.7, x1 = bemutat ? 0 : vege ? 0 : hely(n, db), y1 = vege ? 3.9 : 4.25;
        const ut = (be: number) => [x0 + (x1 - x0) * be, farol.y + (y1 - farol.y) * be + 0.5 * Math.sin(Math.PI * be) + 0.12 * Math.sin(mult * 5), z0 + (TANYER.z - z0) * be] as const;
        const eltunik = vege ? 1 - smooth((mult - 0.6) / 0.3) : el, meret = (vege ? 0.55 : 1.0) * smooth(mult / 0.3) * eltunik;
        felho.kell(alak, ...ut(be), meret * (1 + 0.16 * pulse(mult, 0.36, 0.3)), mult, 0.2 * pulse(mult, 0.02, 0.4) - 0.1 * pulse(mult, 0.4, 0.22));
        // Csóva: kis foszlányok maradnak le mögötte.
        if (alak !== 'pamacs') for (const k of [1, 2, 3]) { const kes = mult - 0.11 * k, b = smooth(kes / 0.42); if (kes > 0) felho.kell(alak, ...ut(b * (0.94 - 0.2 * k)), meret * (0.36 - 0.07 * k) * (1 - smooth((kes - 0.25) / 0.4)), mult + k * 2); }
      }

      // --- Étlap: középen az étel, fölötte a felhője ---
      for (const e of ETELEK) {
        const g = mintak[e], on = bemutat && szol === e && mult < IDO.etlap + (phase === 'kostolo' ? 0.3 : 0);
        g.visible = on;
        if (!on) continue;
        const nott = smooth(mult / 0.2);
        g.position.set(0, 0.35 + 0.3 * pulse(mult, 0, 0.35), TANYER.z + 0.6);
        // Rugalmasan pattan elő, és körbemutatja magát.
        g.scale.setScalar(1.75 * nott * (1 + 0.22 * Math.exp(-mult * 7) * Math.sin(mult * 24)));
        g.rotation.set(0.5, 0.35 * Math.sin(mult * 2.6), 0);
      }

      // --- Tányérok ---
      tanyerok.forEach(({ g, fedo, mutat }, i) => {
        const on = !bemutat && !vege && i < (leszed ? regiDb : db), x = lista ? (i - 2) * 2.2 : hely(i, db);
        g.visible = on || lista; szamHely[i].visible = on;
        if (lista) {
          // Az egész étlap egymás mellett: étel a tálon, fölötte a mai felhője.
          const f = s.menu[i], be = mult - 0.12 * i, el = 1 - smooth((mult - IDO.osszes + 0.22) / 0.2), jon = smooth(be / 0.3);
          fedo.visible = false;
          // Kicsit a kamera felé dől, hogy a tálba is bele lehessen látni.
          g.position.set(x, TALP + 0.5 * Math.sin(Math.PI * jon) * (1 - jon), TANYER.z + 0.7); g.scale.setScalar(Math.max(0.001, 1.06 * jon * el)); g.rotation.x = 0.42;
          mutat(f.etel, 1 + 0.25 * Math.exp(-Math.max(0, be) * 7) * Math.sin(Math.max(0, be) * 24));
          felho.kell(f.felho, x, 3.55 + 0.08 * Math.sin(time * 3 + i), TANYER.z, 0.7 * smooth((be - 0.15) / 0.25) * el, time + i);
          return;
        }
        g.rotation.x = 0;
        if (!on) return;
        szamHely[i].position.x += ((leszed ? hely(i, regiDb) : x) - szamHely[i].position.x) * (1 - Math.exp(-16 * dt));
        if (leszed) {
          // Kicsit megemelkedik, aztán a sztár beszippantja tányérostul.
          const e = smooth((t - 0.012 * i) / (LESZED - 0.05)), innen = hely(i, regiDb), eszi = round === 4 ? SZTAROK[innen > 0 ? 1 : 0] : ki, h = HELYE[eszi];
          g.position.set(innen + (h.x * 0.86 - innen) * e * e, TALP + 2.6 * e * e + 0.9 * Math.sin(Math.PI * e), TANYER.z + (h.z + 1.2 - TANYER.z) * e * e);
          g.scale.setScalar(Math.max(0.001, 1 - 0.95 * e * e * e)); g.rotation.x = -0.6 * e;
          fedo.visible = false;
          mutat(regiSor[i] ?? null, 1);
          szamok[i].g(String(i + 1), white);
          return;
        }
        const jon = phase === 'talalas' ? smooth((t - (regiDb ? LESZED : 0) - 0.04 * i) / 0.38) : 1, nyilik = felfed ? smooth((t - 0.35 - i * IDO.fedo) / 0.3) : 0, most = phase === 'puki' && i === n;
        g.position.set(x, TALP + 1.6 * Math.sin(Math.PI * jon) * (1 - jon), TANYER.z - 5 * (1 - jon));
        g.scale.setScalar(0.4 + 0.6 * jon);
        fedo.visible = nyilik < 0.98;
        fedo.position.set(0.5 * nyilik, 0.17 + 1.9 * nyilik + (most ? 0.1 * Math.abs(Math.sin(mult * 20)) * (1 - smooth(mult / 0.8)) : 0), -1.1 * nyilik);
        fedo.rotation.set(-0.9 * nyilik, 0, most ? 0.09 * Math.sin(mult * 26) * (1 - smooth(mult / 0.8)) : 0);
        fedo.scale.setScalar(1 - 0.7 * smooth((nyilik - 0.6) / 0.4));
        const elo = t - 0.35 - i * IDO.fedo;
        mutat(i < s.sor.length ? s.sor[i] : null, 1 + 0.28 * Math.exp(-Math.max(0, elo - 0.1) * 8) * Math.sin(Math.max(0, elo - 0.1) * 26));
        szamok[i].g(String(i + 1), most || (felfed && i < s.sor.length) ? mint : white);
        // Felfedéskor a felhő is visszajön a tányérja fölé, hogy összekösse a hangot az étellel.
        if (i < s.sor.length) { const kor = t - 0.35 - i * IDO.fedo; felho.kell(fogas(s.sor[i]).felho, x, 3.05 + 0.08 * Math.sin(time * 3 + i), TANYER.z - 0.4, 0.44 * smooth(kor / 0.25) * (1 + 0.25 * pulse(kor, 0, 0.4)) * (1 - smooth((itelet - 0.05) / 0.3)), time + i); }
      });

      // --- Játékosok ---
      const utolso = s.sor[db - 1] && fogas(s.sor[db - 1]).felho;
      poses.forEach((p, i) => {
        const tal = talcak[i], tipp = s.tipp[i] ?? [], jo = felfed && s.sor.length === db && db === tipp.length && tipp.every((e, k) => e === s.sor[k]);
        tal.g.visible = p.shown && !bemutat && !vege;
        // Új menetben a tálca átfordul, és üresen érkezik vissza.
        const atfordul = phase === 'talalas' && regiDb ? smooth(t / 0.42) : 0;
        tal.g.position.set(p.x, 0.36 + 0.5 * Math.sin(Math.PI * atfordul), 6.05);
        tal.g.rotation.x = -0.62 - Math.PI * 2 * atfordul;
        if (tal.g.visible) { if (atfordul > 0 && atfordul < 0.5) tal.rajzol(regiDb, veg.bead[i] ?? 0, veg.tipp[i] ?? [], regiSor); else tal.rajzol(db, s.bead[i] ?? 0, tipp, s.sor); }
        p.node.scale.multiplyScalar(0.88);
        p.clip = null;
        pottyok[i](-1, 0, 0, 0);
        if (!p.shown) return;
        const figyel = szol ? sztar[ki].g.position.x : phase === 'talalas' ? HELYE[ki].x : 0;
        fordul[i] += ((szol || phase === 'talalas' ? 0.5 * Math.tanh((figyel - p.x) / 6) : 0) - fordul[i]) * (1 - Math.exp(-11 * dt));
        p.node.rotation.y = fordul[i];
        if (szol) p.clip = (i + n) % 3 === 0 && mult > 0.3 ? 'Laugh' : null;
        if (vege) { p.clip = 'Win'; return; }
        if (itelet < 0) return;
        const sorrend = i * 0.05, v = itelet - sorrend;
        if (jo) {
          // Hibátlan: felpattan a saját felhőjére, és lovagol rajta.
          const fel = smooth(v / 0.4) * (1 - smooth((itelet - IDO.itelet + 0.22) / 0.2)), kor = time * 3.4 + i;
          const x = p.x + 0.35 * Math.sin(kor) * fel, y = 1.75 * fel + 0.2 * Math.sin(kor * 2) * fel;
          p.node.position.set(x, p.y + y, p.z - 0.6 * fel);
          p.node.rotation.set(-0.12 * Math.cos(kor * 2) * fel, 0.5 * Math.cos(kor) * fel, -0.16 * Math.cos(kor) * fel);
          p.floor = 0;
          p.clip = 'Win';
          felho.kell(utolso, x, p.y + y - 0.55, p.z - 0.6 * fel, 0.82 * fel, time + i);
        } else {
          // Hibázott: a felhő a tányérok felől eltalálja, és szédülten billeg a gomolyagban.
          const ut = smooth(v / 0.42), talal = v - 0.42, x0 = hely(Math.min(db - 1, Math.max(0, i % db)), db);
          const csapodik = talal > 0 ? Math.exp(-talal * 5) * Math.sin(talal * 22) : 0;
          const elfogy = 1 - smooth((itelet - IDO.itelet + 0.35) / 0.3);
          felho.kell(utolso, x0 + (p.x - x0) * ut + (talal > 0 ? 0.35 * Math.sin(time * 5 + i) : 0), 2.4 - 0.55 * ut + 1.6 * Math.sin(Math.PI * ut), TANYER.z + (p.z - 1 - TANYER.z) * ut, (0.35 + 0.35 * ut + 0.16 * csapodik) * smooth(v / 0.12) * elfogy, time + i);
          pottyok[i](talal, p.x, 2, p.z, 0.9);
          p.node.scale.y *= 1 - 0.3 * pulse(talal, 0, 0.22);
          p.node.rotation.set(0, 0.3 * Math.sin(time * 6 + i) * smooth(talal / 0.2) * elfogy, 0.2 * Math.sin(time * 4.4 + i) * smooth(talal / 0.2) * elfogy);
          p.clip = talal > 0 ? 'Dizzy' : 'Fear';
        }
      });
    },
  };
}
