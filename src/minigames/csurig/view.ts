import {
  BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, Vector3, type Material,
} from 'three';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, INK, lettering, parts } from '../diszlet.ts';
import { folyadek, forgas, Kedv, Lotty, Rugo, uveg as uvegbol, Zapor, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { CSOVEK, HELY, LEVEK, LOMBIK, OSZTAS, SKALA, sugar, SZAJ, YAW, type CsurigState } from './state.ts';

/** A lé alja, és a hab teteje üres, illetve csordultig telt lombiknál. */
const LE = 1.02, HAB0 = 1.75, HAB1 = SZAJ.y - 0.05;
const SZEM = 230, BUBI = 26, FOLY = 260, CSEPP = 24, FORDUL = 40, SOROK = 22;
/** Ennyi mp a kancsó megbillenése, és ennyi ideig ömlik belőle. */
const BILLEN = 0.16, OMLIK = 0.62;

const sima = (color: string, roughness = 0.5) => new MeshStandardMaterial({ color, roughness, metalness: 0 });
const lapos = (color: string) => new MeshBasicMaterial({ color, toneMapped: false });
/** Mindig ugyanaz a szám egy sorszámhoz, 0-1. */
const zaj = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

/** A lé formája: a teljes üveg belseje. Hogy meddig áll benne, azt az anyaga vágja le. */
function belso(): BufferGeometry {
  const p: [number, number][] = [[0, LE]];
  for (let j = 0; j <= SOROK; j++) { const y = LE + (SZAJ.y - LE) * j / SOROK; p.push([sugar(y) * 0.955, y]); }
  p.push([0, SZAJ.y]);
  return forgas(p, FORDUL);
}
/** Kémcső: félgömb alja van, a teteje zárt, hogy a felszín látsszon. */
function kemcso(r: number, h: number): BufferGeometry {
  const p: [number, number][] = [];
  for (let j = 0; j <= 6; j++) { const a = j / 6 * Math.PI / 2; p.push([Math.sin(a) * r, r - Math.cos(a) * r]); }
  for (let j = 1; j <= 6; j++) p.push([r, r + (h - r) * j / 6]);
  p.push([0, h]);
  return forgas(p, 24);
}

export async function loadCsurig(load: Load): Promise<View<CsurigState>> {
  const shot: Shot = { x: 0, y: 6.15, z: 0, width: 21.6, height: 12.15, pitch: -14, yaw: YAW, fov: 32, tavol: 1.08 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('csurig', shot), load('labor/csurig')]);
  const { lombik, jelolo, kancso, szintalp: talp } = parts(model, 'lombik', 'jelolo', 'kancso', 'szintalp');
  let burok: Mesh | null = null;
  lombik.traverse((o) => { if (o instanceof Mesh) { o.castShadow = false; if ((o.material as Material).name === 'uveg_ki') burok = o; else if ((o.material as Material).transparent) o.renderOrder = 5; } });

  const uveg = new Group(), le = folyadek(belso(), '#4cc6f4', { hullam: 0.014, meniszkusz: 0.02, buborek: 5.5, atlatszo: 0.86 }), leng1 = new Lotty(), gomb = new SphereGeometry(1, 14, 10), kicsi = new SphereGeometry(1, 8, 6);
  const sok = (n: number, g: BufferGeometry, m: Material) => { const o = new InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = false; return o; };
  const HAB = new MeshStandardMaterial({ color: '#fbfdff', emissive: '#cfe9f6', emissiveIntensity: 0.22, roughness: 0.75, metalness: 0 });
  const hab = sok(SZEM, gomb, HAB), bubi = sok(BUBI, kicsi, sima('#e8fbff', 0.2)), foly = sok(FOLY, gomb, HAB), sapka = sok(COLORS.length * 9, gomb, HAB);
  le.mesh.renderOrder = 1; hab.renderOrder = 2;
  uveg.add(lombik, le.mesh, hab, bubi);
  if (burok) { const b = burok as Mesh; b.parent!.add(uvegbol(b.geometry, 6, '#bfe6fb')); b.removeFromParent(); }
  const loccs = new Zapor(60, 'csepp', 0.9), habcsepp = new Zapor(40, 'csepp', 0.7), kedv = new Kedv(COLORS.length);

  // Dugó: ha senki sem mer tölteni, ez zárja le a lombikot.
  const dugo = new Group(), test = new Mesh(new CylinderGeometry(2.5, 2.2, 1, 48), sima('#8ccbf0', 0.45)), fej = new Mesh(new CylinderGeometry(2.95, 2.95, 0.26, 48), sima('#f3f7f9', 0.35));
  fej.position.y = 0.6; dugo.add(test, fej); dugo.visible = false;
  // Az utolsó lombik duplán számít: ez ott áll a mérőcsövek fölött, amíg tart.
  const dupla = await lettering('DUPLA!', 1.15, INK), tabla = new Mesh(new BoxGeometry(3.3, 1.25, 0.12), lapos('#ffffff')), cimke = new Group();
  dupla.position.z = 0.08; cimke.add(tabla, dupla); cimke.position.set(CSOVEK.x, CSOVEK.alja + CSOVEK.h + 1.35, CSOVEK.z + 0.35); cimke.visible = false;
  // Címke a lombik hasán: mi van benne.
  const nevek = await Promise.all(LEVEK.map((l) => lettering(l.nev, 0.8, INK))), matrica = new Group(), papir = new Mesh(new BoxGeometry(3.1, 0.95, 0.06), lapos('#ffffff')), szegely = new Mesh(new BoxGeometry(3.26, 1.11, 0.04), lapos(INK));
  nevek.forEach((m) => { m.position.z = 0.06; }); szegely.position.z = -0.02; matrica.add(szegely, papir, ...nevek); matrica.position.set(0, 2.15, 3.42); matrica.renderOrder = 6;
  // Hányadik lombik: három lámpa a fűtőkosáron.
  const lampak = [-0.62, 0, 0.62].map((x) => { const m = new Mesh(new CircleGeometry(0.17, 24), lapos('#ffffff')); m.position.set(x, 0.62, 3.75); return m; });

  const festett = (from: Object3D, color: string): Object3D => {
    const o = from.clone(), m = new Map<string, MeshStandardMaterial>();
    o.traverse((c) => {
      if (!(c instanceof Mesh) || (c.material as MeshStandardMaterial).name !== 'szin') return;
      const old = c.material as MeshStandardMaterial, uj = m.get(old.uuid) ?? old.clone();
      uj.color.set(color); m.set(old.uuid, uj); c.material = uj;
    });
    return o;
  };
  const csoG = kemcso(CSOVEK.r * 0.86, CSOVEK.h), csoU = kemcso(CSOVEK.r * 0.99, CSOVEK.h), jelG = new CircleGeometry(0.2, 28), jelK = new CircleGeometry(0.255, 28), rud = new BoxGeometry(0.16, 1.5, 0.05), tinta = lapos(INK), feher = lapos('#ffffff');
  const seats = COLORS.map((color) => {
    const node = new Group(), k = festett(kancso, color), t = festett(talp, color), folyo = folyadek(csoG, color, { hullam: 0.035, meniszkusz: 0.09, buborek: 4.5 }), cso = new Group(), jel = new Group(), iksz = new Group();
    const belso = new Mesh(jelG, lapos(color)), kulso = new Mesh(jelK, tinta);
    belso.position.z = 0.02; jel.add(kulso, belso);
    for (const d of [1, -1]) { const b = new Mesh(rud, tinta), f = new Mesh(rud, feher); b.rotation.z = f.rotation.z = d * 0.72; f.scale.set(1.9, 1.09, 1); f.position.z = -0.03; iksz.add(f, b); }
    cso.add(folyo.mesh, uvegbol(csoU, 7, '#e4f6ff', 0.75));
    k.rotation.order = 'YXZ';
    const omlo = sok(CSEPP, kicsi, zsele(color));
    node.add(k, t, cso, jel, iksz, omlo);
    root.add(node);
    return { node, k, t, cso, jel, iksz, omlo, ont: 9, melle: false, folyo, szint: new Rugo(0, 1.5, 0.28), dol: new Rugo(0, 2.4, 0.42), feny: 0, volt: 0, esik: 1, hely: -1, bukas: 9 };
  });
  kancso.visible = talp.visible = false;
  root.add(back, uveg, model, foly, sapka, loccs.mesh, habcsepp.mesh, dugo, cimke, matrica, ...lampak);

  const m4 = new Matrix4(), hol = new Vector3(), irany3 = new Vector3(), nyujt = new Vector3(), forgat = new Quaternion(), FEL = new Vector3(0, 1, 0);
  const gombot = (o: InstancedMesh, i: number, x: number, y: number, z: number, r: number) => { o.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(x, y, z)); };
  /** Lombikcsere: a régi felfelé távozik, az új leereszkedik, és rugózva leül a melegítőre. `le_` ennyivel van a helye fölött. */
  const CSERE = { el: 0.42, jon: 0.5, er: 0.95 }, MAGAS = 13, ul = new Rugo(0, 3.4, 0.3);
  let ittLe = -1, dugva = false, leult = true;
  let szint = 0, dagad = 0, kitor = 9, mult = 0, zarva = 0, leng = 0;
  const HELYEK = HELY as readonly (readonly [number, number, number])[];

  return {
    root, shot, background: '#d9efe8', shadows: true,
    reset() { ittLe = -1; dugva = false; leult = true; ul.ide(0); szint = dagad = zarva = leng = 0; kitor = 9; for (const s of seats) { s.ont = s.bukas = 9; s.esik = 1; s.szint.ide(0); s.dol.ide(0); s.volt = s.feny = 0; } kedv.reset(); loccs.clear(); habcsepp.clear(); },
    handle(e: WorldEvent) {
      const s = seats[e.slot];
      if (!s) return;
      if (e.type === 'deliver' || e.type === 'drop') { s.ont = 0; s.melle = e.type === 'drop'; s.esik = 0; s.dol.lok(9); }
      else if (e.type === 'out') s.bukas = 0;
    },
    update(s: CsurigState, { poses, dt, time, particles }: ViewContext) {
      loccs.update(dt); habcsepp.update(dt);
      mult += dt * (0.5 + 2.2 * s.ideg);
      const kifut = s.phase === 'kifut', tolt = s.most.some((m) => m !== null && m <= OSZTAS), forr = s.phase === 'forr' && tolt;
      const cserel = s.phase === 'uj' && s.n > 0, el = cserel && s.t < CSERE.el;
      if (!el) { if (ittLe !== s.le && cserel) { szint = s.hab; dagad = 0; kitor = 9; } ittLe = s.le; }
      if (cserel && s.t < CSERE.er) leult = false;
      else if (!leult) { leult = true; ul.lok(-3.2); for (const x of [-2.4, 2.4]) particles.burst(x, 0.9, 2.6, 5, '#ffffff', 3.5); }
      const fent = (el ? MAGAS * (s.t / CSERE.el) ** 2 : cserel && s.t < CSERE.er ? MAGAS * (1 - clamp01((s.t - CSERE.jon) / (CSERE.er - CSERE.jon))) ** 1.6 : 0) + ul.fele(0, dt);
      // A hab: lassan hullámzik, és ha töltöttek, az átfutás végén megemelkedik. Hogy visszaül-e, csak akkor derül ki.
      dagad += ((forr ? 0.13 + 0.09 * s.hab : kifut ? 0.12 : 0) - dagad) * Math.min(1, dt * (forr ? 5 : 3.5));
      if (!el) szint += (s.hab - szint) * (1 - Math.exp(-13 * dt));
      const hullam = 0.018 * Math.sin(time * 2.1) + 0.02 * s.ideg * Math.sin(time * 5.3 + 1), kesz = Math.min(kifut ? 1.02 : 1, szint + dagad + hullam);
      const top = HAB0 + (HAB1 - HAB0) * kesz, vastag = 0.75 + 1.05 * szint + 1.6 * dagad;
      const raz = (s.phase === 'megy' || forr ? s.ideg : 0) * (forr ? 1.6 : 1);
      uveg.position.x = Math.sin(time * 47) * 0.028 * raz; uveg.rotation.z = Math.sin(time * 39 + 1) * 0.005 * raz + (cserel ? 0.05 * Math.sin(s.t * 9) * clamp01(fent / 3) : 0); uveg.position.y = fent;
      leng1.update(uveg.position.x * 6, uveg.position.x * 4, dt, 0.02);
      le.forr = 0.2 + 0.8 * s.ideg; le.izzas = 0;
      le.allit(uveg.position.x, fent + Math.max(LE + 0.15, top - vastag * 0.8), 0, leng1.x.x, leng1.z.x, 4.2, time);
      for (let i = 0; i < SZEM; i++) {
        // Kétharmada az üveg fala mentén elöl, a többi a tetején.
        const fal = i % 3 !== 0, a = fal ? (zaj(i, 1) - 0.5) * 4.2 : zaj(i, 1) * 6.283, h = fal ? zaj(i, 2) : 0.86 + 0.14 * zaj(i, 2), r = (0.2 + 0.26 * zaj(i, 3)) * (0.8 + 0.35 * h) * (1 + 0.14 * Math.sin(mult * 2.4 + i * 1.7));
        const y = top - vastag * (1 - h) + 0.05 * Math.sin(mult * 3 + i), R = Math.max(0, sugar(y) * 0.965 - r) * (fal ? 1 : Math.sqrt(zaj(i, 4)));
        gombot(hab, i, Math.sin(a) * R, y - r * 0.4 + (fal ? 0 : 0.2 * (1 - R / 2.6)), Math.cos(a) * R, r);
      }
      for (let i = 0; i < BUBI; i++) {
        const v = 0.35 + 1.5 * s.ideg, k = (time * v * (0.5 + zaj(i, 5)) * 0.35 + zaj(i, 6)) % 1, fel = top - vastag * 0.8, y = LE + 0.25 + (fel - LE - 0.25) * k, a = (zaj(i, 7) - 0.5) * 2.6, on = i < 7 + (BUBI - 7) * s.ideg;
        const R = sugar(y) * 0.955;
        gombot(bubi, i, Math.sin(a) * R, y, Math.cos(a) * R, on ? (0.05 + 0.07 * zaj(i, 8)) * Math.min(1, k * 8, (1 - k) * 8) : 0);
      }

      // Kifut: a hab végigfolyik az üveg oldalán, és a kamera felé zúdul.
      if (kifut) { if (kitor > 8 || s.t < kitor - 0.5) { kitor = s.t; habcsepp.burst(0, SZAJ.y + 0.2, 0.6, 34, '#f4fbff', 6.5, 0.34, 0.1, 1.5); } else kitor += dt; } else if (kitor < 9) kitor += dt;
      foly.visible = kifut || (s.phase === 'uj' && s.t < 0.45 && kitor < 5);
      if (foly.visible) {
        const el = kifut ? 1 : Math.max(0, 1 - s.t * 4.5); foly.position.y = kifut ? 0 : fent;
        for (let i = 0; i < FOLY; i++) {
          const a = (zaj(i, 11) - 0.5) * (i % 2 ? 2.9 : 3.6), tapad = i % 2 === 0, t = kitor - zaj(i, 12) * (tapad ? 0.9 : 1.7);
          if (t <= 0) { gombot(foly, i, 0, -9, 0, 0); continue; }
          if (tapad) {
            const alja = 1.4 + 6 * zaj(i, 13), y = Math.max(alja, 8.35 - 6.5 * t * t * 0.7 - 0.6 * t), R = (y > SZAJ.y ? SZAJ.r : sugar(y)) + 0.12;
            gombot(foly, i, Math.sin(a) * R, y, Math.cos(a) * R, (0.24 + 0.26 * zaj(i, 14)) * Math.min(1, t * 7) * el);
          } else {
            const vz = 3 + 13 * zaj(i, 15), y = 8.2 + (0.6 + 2.4 * zaj(i, 16)) * t - 9.5 * t * t, le_ = y < 0.15;
            gombot(foly, i, Math.sin(a) * (2.6 + 2.4 * t), Math.max(0.12, y), Math.cos(a) * 2.5 + vz * (le_ ? 1.05 : t), (0.17 + 0.26 * zaj(i, 14)) * Math.min(1, t * 6) * (1 + 0.5 * t) * (le_ ? Math.max(0, 1 - (t - 1.05) * 1.3) : 1) * el);
          }
        }
        foly.instanceMatrix.needsUpdate = true;
      }

      nevek.forEach((m, i) => { m.visible = i === ittLe; });
      matrica.position.y = 2.15 + fent;
      matrica.scale.setScalar(s.phase === 'uj' && !cserel ? Math.min(1, s.t * 5) * (1 + 0.3 * Math.exp(-s.t * 4)) : 1); matrica.position.x = uveg.position.x;
      le.szin.set(LEVEK[ittLe].szin);
      cimke.visible = s.n === LOMBIK - 1;
      cimke.scale.setScalar(s.phase === 'uj' ? Math.min(1, s.t * 5) * (1 + 0.25 * Math.exp(-s.t * 4)) : 1);

      // Skála.
      jelolo.position.y = SKALA.alja + s.jel * SKALA.egy;
      lampak.forEach((l, i) => l.material.color.set(i < s.n || s.phase === 'vege' ? '#17323d' : i === s.n ? (Math.sin(time * 5) > -0.4 ? '#ffffff' : '#a9e4ff') : '#7fb4d0'));

      // Dugó.
      const zar = s.phase === 'zar' || (s.phase === 'vege' && zarva > 0.5);
      zarva = zar ? Math.min(1, zarva + dt / 0.28) : 0;
      // Utolsó esély: ha az előbb senki sem töltött, a dugó már ott leng a lombik fölött.
      leng += ((s.ures > 0 && (s.phase === 'megy' || s.phase === 'forr') ? 1 : 0) - leng) * Math.min(1, dt * 6);
      // A bedugaszolt lombik a dugójával együtt megy el.
      if (zar) dugva = true; else if (!el) dugva = false;
      const viszi = dugva && el;
      dugo.visible = zarva > 0 || leng > 0.03 || viszi;
      dugo.rotation.z = zarva ? 0 : 0.09 * Math.sin(time * 6) * leng;
      if (viszi) dugo.position.y = SZAJ.y - 0.35 + fent;
      else if (!zarva) dugo.position.y = SZAJ.y + 7 - 3 * leng;
      else dugo.position.y = SZAJ.y - 0.35 + (1 - zarva * zarva) * 4 + (zarva >= 1 ? 0.18 * Math.abs(Math.sin(s.t * 14)) * Math.exp(-s.t * 5) : 0);

      seats.forEach((o, i) => {
        const p = poses[i];
        o.node.visible = p.shown;
        for (let j = 0; j < 9; j++) gombot(sapka, i * 9 + j, 0, -9, 0, 0);
        if (!p.shown) return;
        o.ont += dt; o.bukas += dt;
        let h = 0;
        for (let k = 1; k < HELYEK.length; k++) if (Math.abs(HELYEK[k][0] - p.x) < Math.abs(HELYEK[h][0] - p.x)) h = k;
        const [hx, hy, hz] = HELYEK[h], bukott = s.bukott[i], vegen = kifut || s.phase === 'zar' || s.phase === 'vege';
        o.t.position.set(hx, hy, hz);

        // Kancsó: a figura előtt tartja, a csőre a lombik szája felé néz.
        const cx = o.melle ? hx * 0.5 + Math.sign(hx) * 3.2 : 0, cz = o.melle ? 4.4 : 0.6, irany = Math.atan2(-(cz - hz), cx - hx), l = Math.hypot(cx - hx, cz - hz), ux = (cx - hx) / l, uz = (cz - hz) / l;
        const dol = smooth(o.ont / BILLEN) * (1 - smooth((o.ont - BILLEN - OMLIK) / 0.3)), el = 1.02, dont = o.dol.fele(o.ont < BILLEN * 0.4 ? 0 : o.ont < BILLEN + OMLIK ? 1 : 0, dt);
        o.k.visible = !(kifut && bukott);
        o.k.position.set(p.x + ux * el, hy + 1.15 + 0.35 * dol, p.z + uz * el);
        o.k.rotation.set(0, irany, -1.85 * dont + 0.05 * Math.sin(time * 1.7 + i));
        const sx = p.x + ux * (el + 1.1), sy = hy + 1.1, sz = p.z + uz * (el + 1.1), tx = o.melle ? cx : ux * -0.4, ty = o.melle ? 0.2 : SZAJ.y - 0.4, tz = o.melle ? cz : 0.3;
        for (let j = 0; j < CSEPP; j++) {
          const q = (o.ont - BILLEN * 0.6 - (j % CSEPP) / CSEPP * OMLIK) / (o.melle ? 0.6 : 0.4), on = q > 0 && q < 1;
          // Nyúlós sugár: a cseppek a haladás irányában megnyúlva egymásba érnek.
          const v = o.melle ? 2 * q : 1, r = on ? (0.15 + 0.05 * zaj(j, i)) * (1 - 0.25 * q) : 0;
          irany3.set(tx - sx, (ty - sy) * v, tz - sz).normalize();
          o.omlo.setMatrixAt(j, m4.compose(hol.set(sx + (tx - sx) * q, sy + (ty - sy) * (o.melle ? q * q : q), sz + (tz - sz) * q), forgat.setFromUnitVectors(FEL, irany3), nyujt.set(r, r * 2.4 * (0.6 + 0.8 * v), r)));
        }
        o.omlo.instanceMatrix.needsUpdate = true;
        if (o.melle && o.esik === 0 && o.ont > 0.75) { o.esik = 1; loccs.burst(cx, 0.3, cz, 12, COLORS[i], 5, 0.24, 0.02); }
        // A habba csobban.
        if (!o.melle && o.esik === 0 && o.ont > 0.42) { o.esik = 1; loccs.burst(tx, ty, tz, 7, COLORS[i], 3.2, 0.17, Math.min(SZAJ.y - 0.4, top), 1.6); }

        // Hol állította meg.
        const most = s.most[i];
        o.jel.visible = most !== null && (s.phase === 'megy' || s.phase === 'forr' || kifut);
        if (most !== null) {
          const leesik = o.melle && o.ont > 0.35 ? 6 * (o.ont - 0.35) ** 2 : 0;
          o.jel.position.set(SKALA.x - 0.62 + h * 0.33, Math.max(0.2, SKALA.alja + most * SKALA.egy - leesik), SKALA.z + 0.24 + h * 0.012);
          o.jel.scale.setScalar(1 + 0.8 * Math.exp(-o.ont * 9));
        }

        // Mérőcső: ennyi az övé ebből a lombikból.
        // Új adagnál a szint túllendül, a lé pezseg és felfénylik, aztán megnyugszik.
        if (s.gyujt[i] > o.volt) { o.feny = 1; o.folyo.forr = 1; }
        o.volt = s.gyujt[i]; o.feny = Math.max(0, o.feny - dt / 1.1);
        const x = CSOVEK.x + (h - 2.5) * CSOVEK.koz, tele = Math.min(1, s.gyujt[i] / CSOVEK.tele) * CSOVEK.h, urul = bukott || !tele, mag = Math.min(CSOVEK.h - 0.05, urul ? Math.max(0, o.szint.x * Math.exp(-(bukott ? 3.4 : 8) * dt)) : o.szint.fele(tele, dt));
        if (urul) o.szint.ide(mag);
        o.cso.visible = mag > 0.03;
        o.cso.position.set(x, CSOVEK.alja, CSOVEK.z);
        o.folyo.forr = 0.12 + 0.8 * o.feny; o.folyo.izzas = 0.5 * o.feny;
        o.folyo.allit(x, CSOVEK.alja + mag, CSOVEK.z, 0.16 * Math.sin(time * 2.1 + i) * (0.35 + o.feny) + 0.02 * o.szint.v, 0, 1, time + i * 3);
        o.iksz.visible = bukott && vegen;
        o.iksz.position.set(x + 0.1, CSOVEK.alja + CSOVEK.h * 0.45, CSOVEK.z + 0.42);
        o.iksz.scale.setScalar(0.72 * smooth(o.bukas / 0.2));

        // Figura: előrehajolva lesi a habot. Aki bukott, azt beteríti; aki megúszta, annak jó kedve van.
        p.floor = null;
        p.node.position.y = hy; // A visszaszámlálás alatt a szerver még a földre teszi.
        const lesi = !vegen, retteg = kedv.most(i) === 'Fear';
        const toltott = most !== null && most <= OSZTAS;
        const cel: Clip = lesi ? (s.phase === 'forr' && toltott ? 'Fear' : s.phase === 'uj' && s.n === 0 && s.t > 0.15 * h ? 'Wave' : 'Idle')
          : bukott && kifut ? (o.bukas < 0.5 ? 'Hit' : 'Dizzy') : kifut ? (s.t > 0.4 ? 'Laugh' : 'Idle') : s.gyujt[i] > 0 && !bukott ? 'Win' : 'Sad';
        p.clip = kedv.valt(i, cel, dt, 8);
        p.node.rotation.x = lesi ? 0.2 + 0.1 * dol + 0.05 * Math.sin(time * 1.3 + i * 2) + (forr ? 0.12 : 0) - (retteg ? 0.2 : 0) : 0;
        if (kifut && bukott) {
          const be = smooth((o.bukas - 0.05) / 0.25) * (1 - smooth((s.t - 2.7) / 0.5));
          for (let j = 0; j < 9; j++) { const a = zaj(j, i + 20) * 6.283, r = 0.24 + 0.2 * zaj(j, i + 30), y = 0.5 + 1.75 * zaj(j, i + 40); gombot(sapka, i * 9 + j, p.x + Math.sin(a) * 0.6, hy + y, p.z + 0.35 + Math.abs(Math.cos(a)) * 0.45, r * be); }
        }
      });
      hab.instanceMatrix.needsUpdate = bubi.instanceMatrix.needsUpdate = sapka.instanceMatrix.needsUpdate = true;
    },
  };
}
