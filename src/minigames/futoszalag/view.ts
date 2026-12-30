import { BufferGeometry, Color, Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Shape, ShapeGeometry, Vector3 } from 'three';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, parts, shadowCatcher } from '../diszlet.ts';
import { pulse } from '../asztal.ts';
import { egybe, kozosAnyag, puhaFolt, Sok, vaszon } from '../kiomlott/sok.ts';
import { Kedv, Rugo, Zapor } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { ujEtel } from './etelek.ts';
import { allomas, FEL_X, HOSSZ, pont, RETEG, SUGAR, SZALAG_SZEL, SZALAG_Y, SZEK_Y, targyS, TARGYAK, ULES, YAW, type FutoszalagState } from './state.ts';

/** Az art/labor/futoszalag.py `KUKA` és `HELY` értékei. */
const KUKA = { x: 7.4, z: -10.6 }, HELY = [[-1, 0.5], [0, 0.5], [1, 0.5], [-0.5, -0.5], [0.5, -0.5]];
/** Egy réteg vastagsága a szendvicsben, a `TARGYAK` sorrendjében. */
const VASTAG = [0.28, 0.25, 0.17, 0.26, 0.22, 0.24, 0.24, 0.95, 0.34, 0.3, 0.27, 0.26, 0.23, 0.33], KENYER = 0.28;
/** A tálca közepe ennyire van a szalag közepétől, és ilyen magasan. */
const TALCA = 1.68, TALCA_Y = 0.68;
/** Egy elkapott tárgy ennyi mp alatt ér a tálcára. */
const REPUL = 0.34, FOG = 0.08;
/** Két menet között ennyi idő alatt gurulnak át a székek az új helyükre, a másik irányba menők ennyivel kijjebb. A szendvics a bírálat végén (`BIR`) fogy el. */
const ATUL = 1, SAV = 1.7, BIR = 4;
const NYIL = 2.4;

/** Kétféle részből álló tárgy: az egyik a játékos színét kapja, a másik a sajátjában marad. */
class Festett {
  constructor(readonly szines: Sok, readonly sajat: Sok) {}
  private readonly m4 = new Matrix4();
  rak(x: number, y: number, z: number, meret: number, ry: number, szin: Color): void { this.szines.rak(x, y, z, meret, meret, meret, 0, ry, szin); this.sajat.rak(x, y, z, meret, meret, meret, 0, ry); }
  tedd(m4: Matrix4, szin: Color): void { this.szines.tedd(this.m4.copy(m4), szin); this.sajat.tedd(this.m4); }
}

/** Egy pont helye a képen, a perspektívától eltekintve: x jobbra, y felfelé. És vissza, adott magasságban. */
const FI = YAW * Math.PI / 180, SIN = Math.sin(55 * Math.PI / 180), COS = Math.cos(55 * Math.PI / 180);
const kepre = (x: number, y: number, z: number) => ({ x: x * Math.cos(FI) - z * Math.sin(FI), y: (-x * Math.sin(FI) - z * Math.cos(FI)) * SIN + y * COS });
const vissza3 = (k: { x: number; y: number }, y: number) => { const f = (k.y - y * COS) / SIN; return { x: k.x * Math.cos(FI) - f * Math.sin(FI), z: -k.x * Math.sin(FI) - f * Math.cos(FI) }; };
type Doboz = { x: number; y: number; w: number; h: number };
const atfed = (a: Doboz, b: Doboz) => Math.max(0, a.w + b.w - Math.abs(a.x - b.x)) * Math.max(0, a.h + b.h - Math.abs(a.y - b.y));
const LAP_Y = 1.3;
/** Hová kerüljenek a recepttáblák: a gazdájuk mellé, úgy, hogy ne takarjanak se figurát, se szendvicset, se szalagot, se egymást. */
export function receptHelyek(n: number): { x: number; z: number }[] {
  const all = Array.from({ length: n }, (_, k) => pont(allomas(k, n))), fig = all.map((p) => { const k = kepre(p.x + p.nx * ULES, SZEK_Y, p.z + p.nz * ULES); return { x: k.x, y: k.y + 0.65, w: 1.15, h: 1.45 }; });
  const tal = all.map((p) => { const k = kepre(p.x + p.nx * TALCA, TALCA_Y, p.z + p.nz * TALCA); return { x: k.x, y: k.y + 0.4, w: 1.05, h: 1.35 }; });
  const szalag = Array.from({ length: 40 }, (_, i) => { const p = pont(i / 40 * HOSSZ), k = kepre(p.x, SZALAG_Y, p.z); return { x: k.x, y: k.y, w: 0.8, h: 0.7 }; });
  // A középső adagolót is hagyjuk szabadon: onnan pottyannak a tárgyak.
  for (const x of [-2.4, 0, 2.4]) { const k = kepre(x, 1, 0); szalag.push({ x: k.x, y: k.y, w: 1.4, h: 1.4 }); }
  const lap: Doboz[] = fig.map((f) => ({ x: f.x * 1.4, y: f.y * 1.4, w: 1.8, h: 1.3 }));
  for (let kor = 0; kor < 4; kor++) lap.forEach((_, i) => {
    let legjobb = Infinity;
    for (let a = 0; a < 360; a += 7.5) for (let r = 2.4; r < 5.4; r += 0.2) {
      const l = { ...lap[i], x: fig[i].x + r * Math.cos(a * Math.PI / 180), y: fig[i].y + r * Math.sin(a * Math.PI / 180) };
      const ki = Math.max(0, Math.abs(l.x) + l.w - 12.6) + Math.max(0, Math.abs(l.y - 0.62) + l.h - 6.9);
      let ar = r * 0.35 + ki * 14;
      for (const d of fig) ar += atfed(l, d) * 5;
      for (const d of tal) ar += atfed(l, d) * 5;
      for (const d of szalag) ar += atfed(l, d) * 3;
      lap.forEach((d, j) => { if (j !== i) ar += atfed(l, d) * 8; });
      if (ar < legjobb) { legjobb = ar; lap[i] = l; }
    }
  });
  return lap.map((l) => vissza3(l, LAP_Y));
}

/** A szalag futó mintája: nyilak arra, amerre éppen visz. */
function futoMinta() {
  const map = vaszon(128, 256, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(36, 100); g.lineTo(64, 140); g.lineTo(92, 100); g.stroke(); g.fillStyle = '#888'; g.fillRect(0, 0, 128, 7); });
  map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 4;
  const at: number[] = [], uv: number[] = [], index: number[] = [], N = 140, db = Math.round(HOSSZ / NYIL);
  for (let i = 0; i <= N; i++) {
    const s = i / N * HOSSZ, { x, z, nx, nz } = pont(s);
    for (const o of [-1, 1]) { const d = o * (SZALAG_SZEL / 2 - 0.12); at.push(x + nx * d, SZALAG_Y + 0.012, z + nz * d); uv.push((o + 1) / 2, -i / N * db); }
    if (i < N) { const a = 2 * i; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mesh = new Mesh(g, new MeshBasicMaterial({ color: '#7db9dc', alphaMap: map, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = -10;
  return { mesh, map, db };
}
/** Láthatatlan, stadion alakú árnyékfogó a sziget tetején. */
function szigetArnyek(): Mesh {
  const r = SUGAR + SZALAG_SZEL / 2 + 1.4, s = new Shape();
  s.moveTo(-FEL_X, -r); s.lineTo(FEL_X, -r); s.absarc(FEL_X, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-FEL_X, r); s.absarc(-FEL_X, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const m = shadowCatcher(1, 1, 0, SZALAG_Y + 0.06, 0);
  m.geometry = new ShapeGeometry(s, 24);
  return m;
}

export async function loadFutoszalag(load: Load): Promise<View<FutoszalagState>> {
  // Magasról, sarkosan: ugyanezek a számok az art/labor/futoszalag.py `KAMERA` értékei.
  const shot: Shot = { x: 0, y: 0.9, z: 0.2, width: 25.5, height: 15.6, pitch: 55, yaw: YAW, fov: 26, tavol: 1 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('futoszalag', shot), load('labor/futoszalag')]);
  const kesz = (['sajt', 'paradicsom', 'salata', 'tojas', 'szalonna', 'hal', 'gomba', 'szem', 'eger'] as const).map((t) => `t_${t}` as const), nevek = TARGYAK.map((t) => `t_${t}` as const);
  const uj = { t_fank: ujEtel('fank'), t_avokado: ujEtel('avokado'), t_polipkar: ujEtel('polipkar'), t_zokni: ujEtel('zokni'), t_kolbasz: ujEtel('kolbasz') };
  const db = { ...parts(model, ...kesz, 'kenyer', 'talca', 'szek', 'recept', 'pipa', 'fogo', 'kez'), ...uj };
  const anyag = kozosAnyag(), sok = (n: keyof typeof db, max: number, arnyek = true, melyik?: (a: string) => boolean) => { const { tomor, uveg } = egybe(db[n], false, melyik); return new Sok([tomor, uveg], anyag, max, arnyek); };
  // A `festheto` anyagú rész a játékos színét kapja, a többi a sajátját.
  const festett = (n: keyof typeof db) => new Festett(sok(n, 6, true, (a) => a.startsWith('festheto')), sok(n, 6, true, (a) => !a.startsWith('festheto')));
  const targy = nevek.map((n) => sok(n, 64)), kenyer = sok('kenyer', 12), talca = festett('talca'), szek = festett('szek'), recept = festett('recept'), pipa = sok('pipa', 30, false), fogo = festett('fogo'), kez = sok('kez', 1);
  const foltok = new Sok([new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)], [new MeshBasicMaterial({ color: '#1d3f5c', alphaMap: puhaFolt(), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })], 40, false);
  foltok.halok[0].renderOrder = -9;
  const futo = futoMinta(), minden = [...targy, kenyer, ...[talca, szek, recept, fogo].flatMap((f) => [f.szines, f.sajat]), pipa, kez, foltok];
  root.add(back, futo.mesh, shadowCatcher(44, 34, 0, 0.03, 0), szigetArnyek(), ...minden.flatMap((m) => m.halok));

  const szin = COLORS.map((c) => new Color(c)), tompa = new Color('#8b9aa3'), most = new Color();
  // A recept lapja mindig pontosan a kamerával szemben áll.
  const lapQ = new Quaternion().setFromEuler(new Euler(-shot.pitch * Math.PI / 180, YAW * Math.PI / 180, 0, 'YXZ')).multiply(new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)));
  const m4 = new Matrix4(), v = new Vector3(), w = new Vector3(), meret = new Vector3(), jobb = new Vector3(1, 0, 0).applyQuaternion(lapQ), fel = new Vector3(0, 0, -1).applyQuaternion(lapQ), elo = new Vector3(0, 1, 0).applyQuaternion(lapQ), kepFel = YAW * Math.PI / 180;
  const lapok = [0, 1, 2, 3, 4, 5, 6].map((n) => receptHelyek(n));
  interface Hely { recept: number[]; menet: number; volt: number; repul: number; honnan: Vector3; fogta: boolean; orom: number;
    /** A helye a szalag mentén, és ahonnan indult. */ s: number; s0: number; /** A táblája tőle kifelé és oldalra. */ lapKi: number; lapOld: number;
    /** Mióta tart ez a menet, mióta van fedele a szendvicsnek, mennyire szürke, és melyik hozzávaló mióta van kipipálva. */ ul: number; teto: number; szurke: number; pipa: number[] }
  const hely: Hely[] = COLORS.map(() => ({ recept: [], menet: 0, volt: 0, repul: 9, honnan: new Vector3(), fogta: false, orom: 0, s: 0, s0: 0, lapKi: 0, lapOld: 0, ul: 9, teto: -1, szurke: 0, pipa: [] }));
  const elozoTargy: number[] = [], tunt: number[] = [];
  const kezHol = new Vector3(), vitt = COLORS.map(() => new Vector3());
  /** A szendvics rugózása: ráhuppan az új réteg, és az egész összenyomódik. */
  const nyom = COLORS.map(() => new Rugo(0, 3.1, 0.2)), loccs = new Zapor(60, 'csepp', 0.7), kedv = new Kedv(COLORS.length);
  root.add(loccs.mesh);
  let ut = 0, konfetti = 0, utolso: FutoszalagState | null = null, bedobta = false;

  /** A kéz útja a bírálatkor: elviszi a legjobbat, aztán a legrosszabbat a kukába. Visszaadja, kinek a szendvicse van nála, és `vitt`-be írja, mennyivel mozdult el. */
  const kezUt = (s: FutoszalagState, hol: (slot: number) => Vector3): number => {
    const { t } = s, be = (a: number, b: number) => smooth((t - a) / (b - a));
    if (s.jo >= 0 && t < 2) {
      const h = hol(s.jo);
      kezHol.copy(h); kezHol.y += 15 * (1 - be(0.3, 0.95)) + 17 * be(1.25, 1.95);
      if (t > 1.25) { vitt[s.jo].set(0, 17 * be(1.25, 1.95), 0); return s.jo; }
      return -1;
    }
    if (s.rossz < 0) { kezHol.y = 40; return -1; }
    const h = hol(s.rossz), k = be(2.75, 3.4), fent = 15 * (1 - be(2, 2.6)) + 6 * Math.sin(Math.PI / 2 * k);
    kezHol.set(h.x + (KUKA.x - h.x) * k, h.y + fent + 15 * be(3.55, 4), h.z + (KUKA.z - h.z) * k);
    if (t > 2.75) { const esik = be(3.4, 3.65); vitt[s.rossz].set((KUKA.x - h.x) * k, 6 * Math.sin(Math.PI / 2 * k) - (h.y + 3.4) * esik, (KUKA.z - h.z) * k); return s.rossz; }
    return -1;
  };
  const tetoY = (r: readonly number[]) => TALCA_Y + 0.08 + KENYER + r.reduce((a, b) => a + VASTAG[b], 0);

  return {
    root, shot, background: '#eaf0f4', shadows: true,
    reset() { loccs.clear(); kedv.reset(); for (const n of nyom) n.ide(0); ut = konfetti = 0; utolso = null; bedobta = false; for (const h of hely) Object.assign(h, { recept: [], menet: 0, volt: 0, repul: 9, fogta: false, orom: 0, s: 0, s0: 0, lapKi: 0, lapOld: 0, ul: 9, teto: -1, szurke: 0, pipa: [] }); elozoTargy.length = 0; },
    handle(ev: WorldEvent, { poses, particles }: ViewContext) {
      const s = utolso, h = hely[ev.slot];
      if (!s || !h || s.all[ev.slot] < 0) return;
      const p = pont(allomas(s.all[ev.slot], s.n));
      if (ev.type === 'grab') { h.orom = 0.5; loccs.burst(p.x, SZALAG_Y + 0.3, p.z, 7, COLORS[ev.slot], 4, 0.13, SZALAG_Y); }
      else if (ev.type === 'hit') particles.burst(p.x, SZALAG_Y + 0.4, p.z, 9, '#10201f', 6);
      else if (ev.type === 'deliver') { h.orom = 2; particles.burst(poses[ev.slot].x, 2.6, poses[ev.slot].z, 18, COLORS[ev.slot], 8); }
    },
    update(s: FutoszalagState, { poses, figures, time, dt, particles }: ViewContext) {
      utolso = s; loccs.update(dt);
      ut += s.v * dt;
      ut = Math.abs(s.ut - ut) > 1.5 ? s.ut : ut + (s.ut - ut) * Math.min(1, dt * 12);
      futo.map.repeat.y = -s.ir;
      futo.map.offset.y = -s.ir * (ut / HOSSZ * futo.db) % 1;
      // Két sorozat között megfordul a szalag: a nyilak elhalványulnak, és már a másik irányba mutatva térnek vissza.
      futo.mesh.material.opacity = s.phase === 'ki' ? 1 - smooth(s.t / 0.35) : s.phase === 'be' ? smooth((s.t - 0.15) / 0.4) : s.phase === 'fut' ? 1 : 0;
      // Amit most vettek el, az onnan repül tovább, ahol a szalagon volt.
      tunt.length = 0;
      if (s.phase === 'fut' && elozoTargy.length === s.targy.length) for (let k = 0; k < s.targy.length; k++) if (s.targy[k] < 0 && elozoTargy[k] >= 0) tunt.push(k);
      elozoTargy.length = s.targy.length; for (let k = 0; k < s.targy.length; k++) elozoTargy[k] = s.targy[k];

      for (const m of minden) m.kezd();

      // A tárgyak a középső tölcsérből pottyannak a helyükre, és ami a kör végén megmarad, oda ugrik vissza.
      s.targy.forEach((mi, k) => {
        if (mi < 0) return;
        const p = pont(targyS(k, s.n, ut)), be = s.phase === 'be' ? clamp01((s.t - 0.1 - k * 0.035) / 0.5) : s.phase === 'ki' ? 1 - clamp01((s.t - k * 0.01) / 0.36) : s.phase === 'fut' ? 1 : 0;
        if (be <= 0) return;
        const kint = smooth(be / 0.22), ive = 4 * be * (1 - be), y = SZALAG_Y + 0.03 + 0.4 * (1 - be) + 3 * ive;
        // Földet érve összenyomódik és utánarezeg, menet közben a tojás meg a szem halkan reng.
        const m = (0.4 + 0.6 * be) * kint, ota = s.t - 0.6 - k * 0.035 + (s.phase === 'fut' ? 1.15 : 0), rug = (s.phase !== 'ki' && ota > 0 ? 0.34 * Math.exp(-7 * ota) * Math.cos(24 * ota) : 0) + (s.phase === 'fut' ? smooth(s.t / 0.5) : s.phase === 'ki' ? be : 0) * 0.035 * Math.sin(time * 6 + k * 2.1);
        targy[mi].rak(p.x * be, y, p.z * be, m * (1 + 0.4 * rug), m * (1 - rug), m * (1 + 0.4 * rug), 0, kepFel + (1 - be) * 5 + 0.05 * Math.sin(time * 1.7 + k));
        if (be > 0.7) { const f = smooth((be - 0.7) / 0.3); foltok.rak(p.x * be, SZALAG_Y + 0.02, p.z * be, 2 * f, 1, 1.9 * f); }
      });

      const legtobb = Math.max(...figures.map((f, i) => (s.all[i] < 0 ? -1 : f.score)));
      for (const u of vitt) u.set(0, 0, 0);
      const talcaHely = (i: number) => { const p = pont(allomas(s.all[i], s.n)); return w.set(p.x + p.nx * TALCA, tetoY(s.reteg[i]) + 0.1, p.z + p.nz * TALCA); };
      if (s.phase === 'bir') {
        const kie = kezUt(s, talcaHely);
        if (s.t < 4) kez.rak(kezHol.x, kezHol.y, kezHol.z, 1.1, 1.1, 1.1, 0, kepFel);
        if (kie === s.rossz && s.t > 3.6 && !bedobta) { bedobta = true; particles.burst(KUKA.x, 4.4, KUKA.z, 16, '#ffffff', 7); }
      } else bedobta = false;

      poses.forEach((a, i) => {
        if (s.all[i] < 0) { a.node.visible = false; a.floor = null; return; } // Menet közben jött: a következőben ül le.
        const h = hely[i], s1 = allomas(s.all[i], s.n), r = s.reteg[i], hiba = r.length - (RETEG - s.kell[i].length), tilt = s.var[i] > 0, sz = szin[i];
        h.orom = Math.max(0, h.orom - dt); h.repul += dt; h.ul += dt;
        if (h.menet && h.menet !== s.menet) { h.ul = 0; h.s0 = h.s; h.teto = -1; h.pipa.length = 0; }
        // A két menet között mindenki átgurul az új helyére, a rövidebb úton. A tányérja és a receptje előbb kiürül, és csak ott telik meg újra.
        const u = smooth(h.ul / ATUL), tav = u < 1 ? ((s1 - h.s0 + HOSSZ * 1.5) % HOSSZ) - HOSSZ / 2 : 0;
        h.s = s1 - tav * (1 - u);
        const p = pont(h.s), sav = tav < 0 ? SAV * Math.sin(Math.PI * u) : 0;
        p.x += p.nx * sav; p.z += p.nz * sav;
        if (u < 1) { a.node.position.x = p.x + p.nx * ULES; a.node.position.z = p.z + p.nz * ULES; a.node.rotation.y = Math.atan2(-p.nx, -p.nz); }
        const ota = h.ul - ATUL + 0.1, itt = s.phase === 'bir' && s.menet === 1 ? 1 - smooth((s.t - BIR + 0.3) / 0.25) : ota > 1 ? 1 : smooth(ota / 0.25) * (1 + 0.16 * pulse(ota, 0.1, 0.3));
        if (h.menet !== s.menet || h.recept.length !== RETEG || s.kell[i].some((k) => !h.recept.includes(k))) { if (s.kell[i].length === RETEG || h.recept.length !== RETEG) { h.recept = [...s.kell[i]]; for (let k = 0; h.recept.length < RETEG; k++) if (!h.recept.includes(k)) h.recept.push(k); } h.menet = s.menet; h.volt = r.length; }
        if (r.length > h.volt) {
          h.repul = 0; h.fogta = true; h.honnan.set(p.x, SZALAG_Y + 0.03, p.z);
          let least = 4;
          for (const k of tunt) { const q = pont(targyS(k, s.n, ut)), tav = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (tav < least) { least = tav; h.honnan.set(q.x, SZALAG_Y + 0.03, q.z); } }
        }
        h.volt = r.length;

        szek.rak(p.x + p.nx * ULES, 0, p.z + p.nz * ULES, 1, 0, sz);
        foltok.rak(p.x + p.nx * ULES, 0.04, p.z + p.nz * ULES, 3, 1, 3);
        const tx = p.x + p.nx * TALCA, tz = p.z + p.nz * TALCA;
        talca.rak(tx, TALCA_Y, tz, 1, 0, sz);

        // A szendvics: minél több a hiba, annál jobban dülöngél. A legfelső réteg még úton lehet.
        const d = vitt[i], ossz = tetoY(r) - TALCA_Y, bill = (0.02 + 0.06 * hiba) * Math.sin(time * (2.2 + 0.3 * hiba) + i), lat = !((i === s.jo && (s.phase === 'vege' || (s.phase === 'bir' && s.t > 1.95))) || (i === s.rossz && (s.phase === 'vege' || (s.phase === 'bir' && s.t > 3.66))));
        if (h.repul - dt < REPUL && h.repul >= REPUL && h.fogta) { nyom[i].lok(6.5); loccs.burst(tx, TALCA_Y + ossz, tz, 4, '#ffffff', 2.4, 0.09, TALCA_Y); }
        const ny = nyom[i].fele(0, dt), lapul = (1 - 0.75 * ny) * itt, szeles = (1 + 0.3 * ny) * itt;
        const dx = (y: number) => bill * ((y - TALCA_Y) / 1.4) ** 1.4 + 0.05 * hiba * Math.sin(y * 7);
        let y = TALCA_Y + 0.08;
        if (lat) {
          kenyer.rak(tx + d.x, y + d.y, tz + d.z, 0.92 * szeles, lapul, 0.92 * szeles, 0, kepFel);
          y += KENYER * lapul;
          r.forEach((mi, k) => {
            const x = dx(y), uj = k === r.length - 1 && h.repul < REPUL ? smooth((h.repul - FOG) / (REPUL - FOG)) : 1, forog = (k * 2.4 % 1.1) - 0.5, nagy = 1 - 0.1 * uj;
            targy[mi].rak(h.honnan.x + (tx + x - h.honnan.x) * uj + d.x, h.honnan.y + (y - h.honnan.y) * uj + 1.6 * 4 * uj * (1 - uj) / 2 + d.y, h.honnan.z + (tz - h.honnan.z) * uj + d.z, nagy * szeles, nagy * lapul, nagy * szeles, 0, kepFel + (forog + Math.PI * 2) * uj);
            y += VASTAG[mi] * lapul;
          });
          // A fedél akkor esik rá, amikor az utolsó réteg már a helyén van.
          if ((s.kesz[i] > 0 || s.phase === 'bir' || s.phase === 'vege') && r.length) {
            if (h.teto < 0 && h.repul >= REPUL) h.teto = 0;
            if (h.teto >= 0) {
              const elobb = h.teto; h.teto += dt;
              const k = clamp01(h.teto / 0.24), no = smooth(h.teto / 0.09);
              if (elobb < 0.24 && h.teto >= 0.24) nyom[i].lok(4.5);
              kenyer.rak(tx + dx(y) + d.x, y + 3 * (1 - k * k) + d.y, tz + d.z, 0.92 * szeles * no, lapul * no, 0.92 * szeles * no, 0, kepFel);
            }
          }
        }
        foltok.rak(tx, TALCA_Y + 0.02, tz, 2.6, 1, 2.6);

        // A fogó: nyugalomban a szalag széle fölött, lecsap, és ha fogott, a tálcáig viszi.
        const c = s.csap[i], fogott = h.fogta && h.repul < 0.6;
        if (c > 0.6) h.fogta = false;
        const le = c < 0.07 ? c / 0.07 : c < 0.13 ? 1 : 1 - smooth((c - 0.13) / 0.25), vissza = fogott && c > 0.13 ? Math.sin(Math.PI * clamp01((c - 0.13) / 0.45)) : 0;
        // Nyugalomban a tálca mellett, a szalag szélénél vár; a nyele mindig a gazdája keze felé mutat.
        const ki = 1.5 * (1 - le) * (1 - vissza) + TALCA * vissza, oldal = 1.6 * (1 - le) * (1 - vissza), fy = SZALAG_Y + 0.12 + (1 - le) * 0.35 + vissza * Math.max(0.9, ossz - 0.3);
        const fx = p.x + p.nx * ki + p.nz * oldal, fz = p.z + p.nz * ki - p.nx * oldal, gx = p.x + p.nx * (ULES - 0.2) + p.nz * 0.75 - fx, gz = p.z + p.nz * (ULES - 0.2) - p.nx * 0.75 - fz;
        h.szurke += ((tilt ? 1 : 0) - h.szurke) * (1 - Math.exp(-28 * dt)); most.copy(sz).lerp(tompa, h.szurke);
        fogo.rak(fx, fy, fz, 0.74, Math.atan2(-gx, -gz), most);

        // Aki kész, a szájába dobja, amit a többiek elől elvett.
        if (s.falat[i] >= 0 && c < 0.6) {
          const u = clamp01((c - 0.1) / 0.4), q = (1 - 0.75 * u ** 3) * (1 - smooth((u - 0.8) / 0.2));
          if (u < 1) targy[s.falat[i]].rak(p.x + (a.x - p.x) * u, SZALAG_Y + 0.2 + (a.y + 1.1 - SZALAG_Y) * u + 5 * u * (1 - u), p.z + (a.z - p.z) * u, q, q, q, 0, kepFel + u * 7);
        }

        // A recept: ami még kell, az rajta van; ami megvan, ott pipa. Amíg nem nyúlhat, szürke.
        // A táblája a gazdájához képest áll: átüléskor kifelé és oldalra mérve úszik át az új helyére.
        const l = lapok[s.n][s.all[i]], q1 = pont(s1), ki1 = (l.x - q1.x) * q1.nx + (l.z - q1.z) * q1.nz, old1 = (l.z - q1.z) * q1.nx - (l.x - q1.x) * q1.nz;
        if (u >= 1) { h.lapKi = ki1; h.lapOld = old1; }
        const lk = h.lapKi + (ki1 - h.lapKi) * u, lo = h.lapOld + (old1 - h.lapOld) * u;
        const { x: cx, y: cy, z: cz } = v.set(p.x + p.nx * lk - p.nz * lo, LAP_Y, p.z + p.nz * lk + p.nx * lo);
        recept.tedd(m4.compose(v, lapQ, meret.setScalar(1)), most);
        foltok.rak(cx, 0.04, cz, 4.2, 1, 3.4);
        h.recept.forEach((mi, k) => {
          const [ux, uy] = HELY[k], kell = s.kell[i].includes(mi);
          v.set(cx, cy, cz).addScaledVector(jobb, ux).addScaledVector(fel, uy).addScaledVector(elo, 0.05);
          // Ami megvan, az a papíron összemegy, és a helyére pattan a pipa.
          const kesz = h.pipa[k] = kell ? 0 : (h.pipa[k] ?? 0) + dt;
          if (kesz < 0.08) targy[mi].tedd(m4.compose(v, lapQ, meret.setScalar(Math.max(0.001, itt * 0.56 * (1 - kesz / 0.08)))));
          if (kesz > 0.04) pipa.tedd(m4.compose(v, lapQ, meret.setScalar(Math.max(0.001, itt * 1.1 * smooth((kesz - 0.04) / 0.1) * (1 + 0.45 * pulse(kesz, 0.06, 0.24))))), sz);
        });

        a.floor = SZEK_Y + 0.02;
        const gyoz = s.phase === 'vege' ? figures[i].score === legtobb : s.phase === 'bir' && s.t > 1.2 && i === s.jo;
        // A bírálatkor mindenki retteg, míg a kéz ott köröz, aztán a kidobott szendvics gazdája szipog, a többi rajta nevet.
        const bir = s.phase === 'bir';
        const cel: Clip = tilt ? (s.var[i] > 0.9 ? 'Hit' : 'Dizzy') : gyoz ? 'Win' : bir ? (s.rossz >= 0 && s.t > 3.5 ? (i === s.rossz ? 'Sad' : 'Laugh') : s.t > 1.9 && i !== s.jo || s.t < 1.2 ? 'Fear' : 'Idle')
          : s.phase === 'vege' ? 'Sad' : (s.phase === 'fut' && s.kesz[i] > 0) || h.orom > 0 ? 'Win' : c < 0.3 ? 'Dash' : s.phase === 'be' && s.t < 1.1 ? 'Wave' : 'Idle';
        a.clip = kedv.valt(i, cel, dt, 9);
      });
      for (const m of minden) m.vege();

      if (s.phase === 'vege' && (konfetti -= dt) <= 0) { konfetti = 0.3; poses.forEach((a, i) => { if (figures[i].score === legtobb && s.all[i] >= 0) particles.burst(a.x, 3, a.z, 7, COLORS[i], 7); }); }
    },
  };
}
