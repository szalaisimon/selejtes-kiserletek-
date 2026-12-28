import { Group, Mesh, Vector3, type Material, type Object3D } from 'three';
import { perem } from '../../display/elet.ts';
import { PRUTY } from '../../display/pukik.ts';
import type { Etel, Sztar } from '../../shared/etelek.ts';
import { pulse, put } from '../asztal.ts';
import { clamp01, smooth } from '../kozos.ts';

const TAU = Math.PI * 2;
/** Milyen hosszú a puki: a test pontosan a hangra mozog. A párja: src/display/pukik.ts. */
const HOSSZ: Record<Etel, number> = { pizza: 1.12, hus: 0.74, leves: 1.02, krumpli: 0.92, hal: 0.32 };

interface Alkat {
  /** Hányszorosára nő a mintázott modell. */ meret: number;
  /** A csontok neve a sütött fájlban, amelyek rugózva követik a testet, és mennyire lazák. */ laza: readonly [string, number][];
  /** A felső és az alsó szemhéj ennyit fordul, mire összeér. */ felso: number; also: number;
  /** Nyugalomban ennyire van leeresztve a szemhéja. */ alap: number;
  /** Konor ráérős, Kolen kapkod. */ tempo: number;
  /** A rugók merevsége: a nehéz test lassabban lendül. */ merev: number;
  /** A puki hossza a hangjához képest. */ hang: number;
}
const ALKAT: Record<Sztar, Alkat> = {
  konor: { meret: 2.1, laza: [['tincs', 0.9], ['szarvL', 0.12], ['szarvR', 0.12]], felso: 1.02, also: -0.42, alap: 0.16, tempo: 0.72, merev: 120, hang: 1 },
  kolen: { meret: 1.82, laza: [['csapL', 0.8], ['csapR', 0.8], ['csapVL', 1.3], ['csapVR', 1.3]], felso: 1.32, also: -0.5, alap: 0, tempo: 1.45, merev: 210, hang: 0.74 },
};

export interface Jatek {
  /** Mióta pukizik ettől, vagy null. */ etel: Etel | null; t: number;
  /** 0-1: mennyire eszik most. */ eszik: number;
  /** Hová néz: -1 bal, 1 jobb, és fel-le. */ nez: number; fel: number;
  /** A másik most pukizott: kuncog, és legyez. */ kuncog: number;
  /** 0-1: mennyire hajol meg. */ hajol: number;
  /** 0-1: örül, ugrál. */ orul: number;
  /** 0-1: elégedetten mosolyog, mint aki jól végezte dolgát. */ pir: number;
}

/** Rugó: a célja felé tart, túllendül, visszaáll. Ettől van súlya mindennek. */
class Rugo {
  x: number; v = 0; cel: number;
  constructor(private readonly k: number, private readonly c: number, x = 0) { this.x = this.cel = x; }
  lep(h: number): void { this.v += ((this.cel - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; }
}
/** Mindig ugyanaz a véletlen szám: a rángás így menetről menetre egyforma. */
const veletlen = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** Egy sztár a sütött modellből (art/labor/sztarok.py). A két talpa közt van az origója, a kamera felé néz. */
export function szorny(root: Object3D, ki: Sztar, modell: Object3D) {
  const { meret, laza, felso, also, alap, tempo, merev, hang } = ALKAT[ki], nagy = ki === 'konor', oldal = nagy ? 1 : -1;
  const g = put(root, new Group()), test = put(g, modell);
  test.scale.setScalar(meret);
  const kesz = new Set<Material>();
  modell.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // A csontok kimozgatják a doboza alól.
    if (!kesz.has(o.material)) { kesz.add(o.material); perem(o.material); }
  });
  const csont = (nev: string) => { const b = modell.getObjectByName(nev); if (!b) throw new Error(`labor/${ki}.glb: hiányzik a(z) ${nev} csont`); return b; };
  const body = csont('body'), head = csont('head'), szem = csont('szem'), hejF = csont('hejF'), hejA = csont('hejA'), mouth = csont('mouth'), brow = nagy ? csont('brow') : null;
  const pofak = [csont('pofaL'), csont('pofaR')], karok = (['L', 'R'] as const).map((s) => ({ kar: csont('arm' + s), alkar: csont('fore' + s), kez: csont('hand' + s) }));
  const labak = [csont('footL'), csont('footR')], lazak = laza.map(([nev, ero]) => ({ b: csont(nev), ero }));
  // Minden csont nyugalmi iránya egységes, a helyük viszont nem: ehhez képest mozognak.
  const hely = new Map([body, head, mouth, ...labak, ...(brow ? [brow] : [])].map((b) => [b, b.position.clone()]));
  const tol = (b: Object3D, x: number, y: number, z: number) => { const p = hely.get(b)!; b.position.set(p.x + x, p.y + y, p.z + z); };

  const r = (k = merev, c = 0.9) => new Rugo(k, 2 * Math.sqrt(k) * c);
  const nyul = r(merev * 1.6, 0.34), magas = r(merev * 1.4, 0.5), dolX = r(merev, 0.5), dolZ = r(merev, 0.42), fordul = r(merev * 0.6, 0.8), biccX = r(merev * 1.1, 0.5), biccZ = r(merev * 0.9, 0.45);
  const nezX = r(420, 0.8), nezY = r(420, 0.8), pilla = r(700, 0.75), pillaA = r(600, 0.8), nyit = r(520, 0.5), szeles = r(420, 0.55), pofa = r(380, 0.4), homlok = r(260, 0.55);
  /** Mindkét karnál: oldalra emel, előre emel, könyök, csukló. */
  const kar = [0, 1].map(() => ({ ki: r(merev, 0.5), elore: r(merev, 0.5), konyok: r(merev * 1.2, 0.5), csuklo: r(merev * 1.6, 0.5) }));
  const rugok = [nyul, magas, dolX, dolZ, fordul, biccX, biccZ, nezX, nezY, pilla, pillaA, nyit, szeles, pofa, homlok, ...kar.flatMap((k) => Object.values(k))];
  const leng = { x: 0, z: 0, vx: 0, vz: 0 }, volt = new Vector3(), seb = new Vector3(), most = new Vector3(), gyors = new Vector3();
  let ismert = false, elozo: Etel | null = null, elozoT = 0;

  return {
    g,
    /** Itt jön ki a felhő, a talpától mérve. */
    farol: { x: oldal * meret * 0.78, y: meret * 0.62 },
    update(time: number, dt: number, j: Jatek) {
      const len = (j.etel ? HOSSZ[j.etel] : 1) * hang, u = j.etel ? j.t / len : 9;
      /** Mennyire nyomja éppen, és mennyire könnyebbült meg utána. */
      const megy = u < 1 ? smooth(j.t / 0.07) * (1 - smooth((u - 0.88) / 0.12)) : 0, utan = j.etel && u >= 1 ? 1 - smooth((j.t - len - 0.2) / 0.35) : 0;
      const T = time * tempo, lelegzik = Math.sin(T * 2.1), sulyt = Math.sin(T * 0.9);

      // --- Nyugalom: lélegzik, egyik lábáról a másikra áll, nézelődik ---
      nyul.cel = 0.014 * lelegzik; magas.cel = 0; dolX.cel = 0.01 * lelegzik; dolZ.cel = 0.028 * sulyt; fordul.cel = 0.3 * j.nez; biccX.cel = -0.1 * j.fel; biccZ.cel = -0.03 * sulyt + 0.05 * j.nez * oldal;
      nezX.cel = 0.5 * j.nez + 0.1 * veletlen(Math.floor(time * 0.7 * tempo) + (nagy ? 0 : 50)); nezY.cel = -0.3 * j.fel + 0.05 * veletlen(Math.floor(time * 0.7 * tempo) + 9);
      let huny = alap, alul = 0, tatva = 1 + 0.02 * lelegzik, szel = 1, duzzad = 0, szemold = 0, raz = 0, lab = [0, 0], billeg = 0;
      kar.forEach((k, i) => { k.ki.cel = 0.05 + 0.04 * Math.sin(T * 2.1 + 0.6 + i); k.elore.cel = 0.05 * Math.sin(T * 1.1 + i * 2); k.konyok.cel = 0.1; k.csuklo.cel = 0; });
      const mindketto = (f: (k: (typeof kar)[number], s: number, i: number) => void) => kar.forEach((k, i) => f(k, i ? -1 : 1, i));

      // --- Puki: mind az öt más testjáték, a hanggal egy ütemben ---
      if (megy > 0) {
        // Fél fenékre dől, a felhő felőli oldala emelkedik.
        dolZ.cel += megy * oldal * 0.17; biccZ.cel -= megy * oldal * 0.13; duzzad = megy; szemold = nagy ? megy : 0;
        nezX.cel = nagy ? 0 : 0.35 * -oldal; mindketto((k, s) => { k.ki.cel += megy * (s === oldal ? 0.55 : 0.2); k.konyok.cel += megy * 0.35; });
        if (j.etel === 'pizza') {
          // Mint egy operaénekes: behunyt szemmel kezdi, egyre feljebb nyúlik, a csúcson kikerekedik a szeme.
          const f = smooth((u - 0.05) / 0.7);
          nyul.cel = megy * (-0.14 + 0.32 * f); biccX.cel = -megy * 0.26 * f; huny = f < 0.75 ? 1 - 0.5 * f : -0.45; tatva = 0.55 + 0.7 * f * megy; szel = 0.74;
          raz = 0.012 * Math.sin(j.t * TAU * 27) * f; mindketto((k) => { k.elore.cel -= megy * 0.9 * f; k.ki.cel += megy * 0.5 * f; });
        } else if (j.etel === 'hus') {
          // Recseg: szorosan behunyt szemmel, szaggatottan rázkódik.
          const n = Math.floor(j.t * 34);
          raz = 0.055 * veletlen(n) * megy; nyul.cel = -0.07 + 0.09 * veletlen(n + 7); magas.cel = 0.05 * Math.max(0, veletlen(n + 3)); huny = 1; alul = 1; szel = 1.16; tatva = 0.62 + 0.2 * veletlen(n + 1); billeg = 0.05 * veletlen(n + 5);
        } else if (j.etel === 'leves') {
          // Bugyog: hullámzik a hasa, a végén hosszan beszippantja a tésztát.
          const sz = smooth((u - 0.58) / 0.12), b = Math.sin((j.t / hang) * TAU * 4.3);
          nyul.cel = megy * (0.13 * b * (1 - sz) + 0.2 * sz); biccZ.cel += 0.16 * b * (1 - sz) * megy; dolZ.cel += 0.07 * b * (1 - sz) * megy; huny = 0.5 * (1 - sz) - 0.4 * sz; szel = 1 - 0.55 * sz; tatva = 0.7 + 0.22 * b * (1 - sz) + 0.05 * sz; biccX.cel = 0.12 * (1 - sz) - 0.22 * sz;
          duzzad = megy * ((0.75 + 0.5 * b) * (1 - sz) - 0.45 * sz);
        } else if (j.etel === 'krumpli') {
          // Pattog: minden kis prütyre ugrik egyet, felváltva a két lábán, az utolsó hosszúra nagyot.
          const p = j.t / hang, n = Math.max(0, PRUTY.filter((k) => p >= k).length - 1), veg = PRUTY[n + 1] ?? HOSSZ.krumpli, h = (veg === HOSSZ.krumpli ? 1.5 : 1) * Math.sin(Math.PI * clamp01((p - PRUTY[n]) / (veg - PRUTY[n]))), f = n % 2 ? 1 : -1;
          magas.x = magas.cel = 0.2 * h * megy; magas.v = 0; nyul.cel = 0.12 * h - 0.08; dolZ.cel = f * 0.13 * megy; biccZ.cel = -f * 0.16 * megy; lab = [Math.max(0, f) * 0.5 * h, Math.max(0, -f) * 0.5 * h];
          huny = nagy ? 0.45 : -0.2; tatva = 0.7 + 0.5 * h; mindketto((k, s) => { k.ki.cel = 0.5 + 0.5 * h * (s === f ? 1 : 0.4); });
        } else {
          // Kicsusszan: gyors guggolás, kerekre nyílt szem.
          nyul.cel = -0.3 * megy; huny = -0.9; alul = -0.4; szel = 0.5; tatva = 0.6; nezX.cel = 0; mindketto((k) => { k.ki.cel = 0.95; k.konyok.cel = 0.8; });
        }
      } else if (utan > 0) {
        // Megkönnyebbülés: a kicsusszanó halnál ártatlanul körbenéz, a többinél boldogan lehunyja a szemét.
        const artatlan = j.etel === 'hal';
        huny = artatlan ? 0.1 - 0.5 * utan : alap + (0.8 - alap) * utan; alul = artatlan ? 0 : 0.7 * utan; szel = artatlan ? 0.8 : 1 + 0.14 * utan; tatva = artatlan ? 0.45 : 0.86;
        if (artatlan) { nezX.cel = 0.5 * Math.sin(time * 9); nezY.cel = -0.3; }
        biccX.cel = -0.14 * utan; szemold = nagy ? 0.6 * utan : 0;
      }

      // --- Kuncog a másikon, és legyez maga előtt ---
      if (j.kuncog > 0) {
        const q = j.kuncog, ha = Math.abs(Math.sin(time * 10.5));
        nyul.cel -= 0.09 * q * ha; magas.cel += 0.03 * q * ha; biccX.cel -= 0.16 * q * ha; huny = Math.max(huny, 0.72 * q); alul = Math.max(alul, 0.9 * q); tatva = 1 + q * (0.18 + 0.3 * ha); szel = 1 + 0.12 * q; dolZ.cel -= 0.07 * q * oldal;
        const f = kar[nagy ? 0 : 1], m = kar[nagy ? 1 : 0];
        f.elore.cel = -1.75 * q; f.ki.cel = 0.35 * q; f.konyok.cel = 0.55 * q; f.csuklo.cel = 0.75 * q * Math.sin(time * 21);
        m.elore.cel = -0.7 * q; m.ki.cel = -0.12 * q; m.konyok.cel = 0.9 * q;
      }
      // --- Falatozik: két kézzel tömi, dagad a pofája ---
      if (j.eszik > 0) {
        const q = j.eszik, csam = Math.sin(time * 19);
        tatva = 0.75 + 0.65 * Math.abs(csam) * q; duzzad = q * (0.7 + 0.5 * csam); biccX.cel = q * (0.1 + 0.08 * csam); nezY.cel = 0.35 * q; huny = Math.max(huny, 0.2);
        mindketto((k, s, i) => { const f = 0.5 + 0.5 * Math.sin(time * 19 + i * Math.PI); k.elore.cel = -q * (0.85 + 0.75 * f); k.ki.cel = -0.1 * q; k.konyok.cel = q * (0.7 + 0.5 * f) * (s ? 1 : 0); });
      }
      // --- Örül: páros lábbal ugrál, a karja az égben ---
      if (j.orul > 0) {
        const q = j.orul, h = Math.abs(Math.sin(time * 6.2 * (nagy ? 0.85 : 1.15)));
        magas.cel += (nagy ? 0.26 : 0.42) * q * h; nyul.cel += q * ((nagy ? 0.1 : 0.16) * h - 0.09); huny = -0.35 * q; alul = 0.55 * q; tatva = 1 + 0.42 * q; szel = 1 + 0.14 * q; szemold = q * 0.6; biccZ.cel += 0.1 * q * Math.sin(time * 6.2); lab = [0.35 * h * q, 0.35 * h * q];
        mindketto((k, s) => { k.ki.cel = q * (1.9 + 0.35 * Math.sin(time * 13 + s)); k.elore.cel = -0.25 * q; k.konyok.cel = 0.35 * q; k.csuklo.cel = 0.4 * q * Math.sin(time * 15); });
      }
      // --- Meghajol: egyik kar a hasán, a másik hátul ---
      if (j.hajol > 0) {
        const q = j.hajol, elol = kar[nagy ? 0 : 1], hatul = kar[nagy ? 1 : 0];
        dolX.cel = 0.4 * q; biccX.cel = 0.1 * q; nezY.cel = -0.42 * q; huny = 0.08; alul = 0.5 * q; tatva = 0.86;
        elol.elore.cel = -0.75 * q; elol.ki.cel = -0.35 * q; elol.konyok.cel = 1.1 * q; hatul.elore.cel = 0.8 * q; hatul.ki.cel = 0.55 * q;
      }
      // Az elégedettségtől is mosolyog.
      szel += 0.08 * j.pir * (1 - megy); alul = Math.max(alul, 0.3 * j.pir * (1 - megy));

      // Pislogás: Konor lomhán, Kolen gyorsan, néha duplán.
      const kor = (time * (nagy ? 0.8 : 1.1) + (nagy ? 0 : 1.7)) % 3.4, pislog = Math.max(pulse(kor, 1.1, nagy ? 0.24 : 0.15), nagy ? 0 : pulse(kor, 1.34, 0.15));
      pilla.cel = huny; pillaA.cel = alul; nyit.cel = tatva; szeles.cel = szel; pofa.cel = duzzad; homlok.cel = szemold;
      // Új puki kezdetén meglökjük a rugókat: ettől van ereje az elsőnek is.
      if (j.etel && (j.etel !== elozo || j.t < elozoT)) { nyul.v -= 2.6; dolZ.v += oldal * 1.7; pofa.v += 5; }
      elozo = j.etel; elozoT = j.t;

      for (let maradt = Math.min(dt, 0.1); maradt > 0; maradt -= 1 / 120) for (const x of rugok) x.lep(Math.min(maradt, 1 / 120));

      // --- A csontokra írva ---
      const s = Math.max(0.55, 1 + nyul.x), w = s ** -0.6;
      body.scale.set(w, s, w);
      tol(body, 0, magas.x, 0);
      body.rotation.set(dolX.x, fordul.x, dolZ.x + raz + billeg);
      head.rotation.set(biccX.x, fordul.x * 0.5, biccZ.x - raz * 0.6);
      szem.rotation.set(nezY.x, nezX.x, 0);
      const f = clamp01(Math.max(0, pilla.x) + pislog), le = Math.min(0, pilla.x);
      // A szemhéj a tekintettel együtt is mozdul egy kicsit.
      hejF.rotation.x = felso * f + 0.34 * le + 0.4 * nezY.x;
      hejA.rotation.x = also * Math.max(clamp01(pillaA.x), 0.55 * pislog, f > 0.75 ? f * 0.6 : 0) + 0.25 * Math.max(0, nezY.x);
      mouth.scale.set(Math.max(0.35, szeles.x), Math.max(0.3, nyit.x), 1);
      pofak.forEach((b) => b.scale.setScalar(Math.max(0.6, 1 + 0.75 * pofa.x)));
      if (brow) { tol(brow, 0, 0.13 * homlok.x - 0.1 * clamp01(pilla.x - alap), 0); brow.rotation.z = 0.1 * homlok.x; }
      karok.forEach(({ kar: a, alkar, kez }, i) => {
        const k = kar[i], o = i ? -1 : 1;
        a.rotation.set(k.elore.x, 0, o * k.ki.x);
        alkar.rotation.set(-k.konyok.x, 0, o * 0.3 * k.konyok.x);
        kez.rotation.set(-0.2 * k.konyok.x, 0, o * k.csuklo.x);
      });
      // A lába a test alatt marad, ugrásnál behúzza.
      labak.forEach((b, i) => { tol(b, 0, magas.x * 0.9 + 0.22 * lab[i], 0); b.rotation.x = 0.5 * lab[i] + 0.5 * Math.min(0.6, magas.x); });

      // --- Csápok, üstök: lemaradnak a fejről, aztán túllendülnek ---
      head.updateWorldMatrix(true, false);
      most.setFromMatrixPosition(head.matrixWorld).y += 6 * nyul.x;
      const ido = Math.min(dt, 1 / 30);
      if (ido > 0) {
        gyors.copy(most).sub(volt).divideScalar(Math.max(dt, 1 / 240));
        if (!ismert || most.distanceTo(volt) > 3) { gyors.set(0, 0, 0); seb.set(0, 0, 0); ismert = true; }
        const ax = (gyors.x - seb.x) / ido, ay = (gyors.y - seb.y) / ido, az = (gyors.z - seb.z) / ido;
        seb.lerp(gyors, 1 - Math.exp(-14 * dt));
        leng.vx += (-190 * leng.x - 7 * leng.vx - 0.5 * az - 0.3 * ay) * ido; leng.vz += (-190 * leng.z - 7 * leng.vz + 0.6 * ax) * ido;
        leng.x = Math.max(-0.6, Math.min(0.6, leng.x + leng.vx * ido)); leng.z = Math.max(-0.6, Math.min(0.6, leng.z + leng.vz * ido));
      }
      volt.copy(most);
      lazak.forEach(({ b, ero }, i) => b.rotation.set(ero * (leng.x + 0.05 * Math.sin(T * 3 + i)), 0, ero * (leng.z + 0.05 * Math.sin(T * 2.3 + i * 1.7) + (raz + billeg) * 2)));
    },
  };
}
