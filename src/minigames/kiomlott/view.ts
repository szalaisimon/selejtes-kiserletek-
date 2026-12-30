import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, ShaderMaterial, SphereGeometry } from 'three';
import { shield } from '../../display/effects.ts';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, INK, lettering, parts, plain, shadowCatcher } from '../diszlet.ts';
import { hompolygo, Kedv, Zapor, zsele } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { egybe, kozosAnyag, puhaFolt, Sok, vaszon } from './sok.ts';
import { SZAKASZOK, ESIK, FEL, HULLAM_Z, savX, TELE, type KiomlottState, type Sor } from './state.ts';

const TRUTYI = '#7fd8c6', FEHER = new Color('#ffffff');
const AKADALY = ['a_ceruza', 'a_kemcso', 'a_sav', 'm_vonalzo', 'm_polc', 'm_sav'] as const;
const SZEL = ['o_kemcsotarto', 'o_bogre', 'o_kaktusz', 'o_gomblombik', 'o_konyvek', 'o_reagens', 'o_szem', 'o_papir', 'o_iratok', 'o_telefon'] as const;
/** Az asztal szélén ennyi egységenként ismétlődnek a tárgyak, és ilyen messze bukkannak fel. */
const KOR = 150, MESSZE = 126;
/** Egy rácscella hossza a futósávon. */
const RACS = 2.6;

/** A futósáv mozgó rácsa: keresztvonalak, és szaggatott vonal a sávok között. A távolban elhalványul. */
function racs(): { mesh: Mesh; map: CanvasTexture } {
  const map = vaszon(128, 256, (g) => { g.fillStyle = '#777'; g.fillRect(0, 0, 128, 11); g.fillStyle = '#ddd'; g.fillRect(0, 60, 5, 136); g.fillRect(123, 60, 5, 136); });
  map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 8;
  const g = new BufferGeometry(), at: number[] = [], uv: number[] = [], color: number[] = [], z = [13, -55, -108], a = [1, 1, 0];
  z.forEach((v, j) => { for (const s of [-1, 1]) { at.push(s * FEL, 0.05, v); uv.push(s > 0 ? 1 : 0, -v / RACS); color.push(1, 1, 1, a[j]); } });
  g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('color', new Float32BufferAttribute(color, 4));
  g.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]);
  const mesh = new Mesh(g, new MeshBasicMaterial({ color: '#f4fbff', alphaMap: map, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, map };
}

const HAB = 130, zaj = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const NX = 90, PROFIL = [[0, -0.05], [-0.22, 0.3], [-0.42, 0.72], [-0.3, 1.08], [0.25, 1.24], [0.9, 1.02], [1.8, 0.8], [3.2, 0.7], [5, 0.7], [8.5, 0.7]];
/** A hab a tarajon fehér, a kamera felé mélyül a szín. Mentás, mert a méregzöld a zöld játékosé. */
const SZINEK = ['#3fae9f', '#55c2b0', '#9fe6d8', '#ffffff', '#e4fbf5', '#8fdccd', '#5cc4b4', '#46b0a2', '#379a8f', '#2b857c'];
/** A trutyihullám: elöl átbukó taraj, mögötte hullámzó tó, a kép alján végig. */
class Hullam {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor() {
    const g = new BufferGeometry(), index: number[] = [], w = NX + 1;
    g.setAttribute('position', new BufferAttribute(new Float32Array(w * PROFIL.length * 3), 3));
    g.setAttribute('color', new Float32BufferAttribute(SZINEK.flatMap((c) => { const k = new Color(c); return Array.from({ length: w }, () => [k.r, k.g, k.b]).flat(); }), 3));
    for (let j = 0; j < PROFIL.length - 1; j++) for (let i = 0; i < NX; i++) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    g.setIndex(index);
    this.mesh = new Mesh(g, hompolygo());
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** A taraj magassága és előrenyúlása egy helyen. Akit már csak egy lépés választ el tőle, annak a bokájáig nyúl. */
  magas(x: number, t: number): number { return 1 + 0.16 * Math.sin(x * 0.9 + t * 2.3) + 0.12 * Math.sin(x * 2.1 - t * 3.7); }
  elol(x: number, t: number, nyelv: readonly { x: number; ero: number }[]): number {
    let e = 0.32 * Math.sin(x * 1.3 + t * 2.9) + 0.2 * Math.sin(x * 2.7 - t * 4.3);
    for (const { x: nx, ero } of nyelv) if (ero > 0.01) e -= ero * (0.75 + 0.3 * Math.sin(t * 7 + nx)) * Math.exp(-((x - nx) ** 2) * 1.6);
    return e;
  }
  set(z0: number, t: number, nyelv: readonly { x: number; ero: number }[]): void {
    this.mesh.material.uniforms.ido.value = t;
    const pos = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i <= NX; i++) {
      const x = (i / NX * 2 - 1) * 19, magas = this.magas(x, t), elol = this.elol(x, t, nyelv);
      PROFIL.forEach(([dz, y], j) => {
        const hat = Math.exp(-Math.max(0, dz) * 0.7);
        pos.setXYZ(j * (NX + 1) + i, x, y * magas + (j > 4 ? 0.1 * Math.sin(x * 1.7 + dz * 1.9 - t * 4) : 0), z0 + dz + elol * hat);
      });
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export async function loadKiomlott(load: Load): Promise<View<KiomlottState>> {
  // Hátulról, a hullám fölül: ugyanezek a számok az art/labor/kiomlott.py `KAMERA` értékei.
  const shot: Shot = { x: 0, y: 1.3, z: -1.6, width: 16, height: 13.6, pitch: 17, fov: 50, tavol: 1 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('kiomlott', shot), load('labor/kiomlott')]);
  const db = parts(model, ...AKADALY, ...SZEL, 'lombik');

  const anyag = kozosAnyag();
  const sok = (o: Object3D, max: number, arnyek: boolean, feher = false) => { const { tomor, uveg } = egybe(o, feher); return new Sok([tomor, uveg], anyag, max, arnyek); };
  const akadaly = Object.fromEntries(AKADALY.map((n) => [n, sok(db[n], n.endsWith('sav') ? 60 : 10, true)])) as Record<(typeof AKADALY)[number], Sok>;
  const dobott = [sok(db.a_ceruza, 4, true, true), sok(db.m_vonalzo, 4, true, true)];
  const szel = SZEL.map((n) => sok(db[n], 2, false)), lombik = sok(db.lombik, 1, true);
  // A két oldalon váltakozva, minden tárgyból kettő egy körben, nem egyforma közökkel.
  const szelen = Array.from({ length: 2 * SZEL.length }, (_, i) => ({ mi: i * 7 % SZEL.length, x: (i % 2 ? 1 : -1) * (11.2 + (i * 5 % 7) * 0.55), s: (i + (i * 3 % 5) * 0.09) * KOR / (2 * SZEL.length), ry: (i % 2 ? -0.35 : 0.35) + (i % 3 - 1) * 0.25 }));

  // Puha folt minden tárgy alatt: a vetett árnyék csak a futók körül ér el odáig.
  const folt = puhaFolt();
  const lap = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const foltok = new Sok([lap], [new MeshBasicMaterial({ color: '#1d3f5c', alphaMap: folt, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false })], 40, false);
  // Csík a földön, ahová a bedobott akadály esik, a dobó színében.
  const jel = new Sok([lap], [new MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false })], 8, false);
  const buborek = new Sok([new SphereGeometry(1, 12, 8)], [zsele('#a6eadb', { atlatszo: 0.8 })], 16, false);
  // Hab a tarajon: összetapadt, bugyogó gömbök.
  const hab = new Sok([new SphereGeometry(1, 10, 8)], [new MeshStandardMaterial({ color: '#fbfffe', emissive: '#bfeee2', emissiveIntensity: 0.22, roughness: 0.7, metalness: 0 })], HAB, false), loccs = new Zapor(90, 'csepp', 0.9), kedv = new Kedv(COLORS.length);
  foltok.halok[0].renderOrder = -9; jel.halok[0].renderOrder = -8;

  const { mesh: sav, map: minta } = racs(), hullam = new Hullam(), ideje = [...Object.values(akadaly), ...dobott, ...szel, lombik, foltok, jel, buborek, hab];
  const bubbles = COLORS.map(() => { const b = shield(); b.material.color.set('#ffffff'); b.material.opacity = 0.55; b.userData.nyers = true; return b; });
  root.add(...bubbles, back, sav, shadowCatcher(2 * FEL + 1.6, 24, 0, 0.05, -4), hullam.mesh, loccs.mesh, ...ideje.flatMap((i) => i.halok));

  // Kapu a szakaszok elején: két oszlop és fölöttük a felirat. Átfutnak alatta, és mielőtt a kamera elé érne, felcsapódik.
  const kapu = new Group(), feher = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 }), csikos = [plain('#ffb4a2'), plain('#ffd27a'), plain('#a9d8ff'), plain('#c9b6ff'), plain('#ffb8d9')], tabla = new Mesh(new BoxGeometry(1, 1.9, 0.3), csikos[0]), hatter = new Mesh(new BoxGeometry(1, 2.2, 0.2), plain(INK));
  const kiirva = await Promise.all(SZAKASZOK.map((n) => lettering(n, 1.25, INK)));
  for (const o of [-1, 1]) { const m = new Mesh(new BoxGeometry(0.55, 5.4, 0.55), feher); m.position.set(o * (FEL + 0.9), 2.7, 0); m.castShadow = true; kapu.add(m); }
  tabla.position.set(0, 5.6, 0); tabla.scale.x = 2 * FEL + 2.4; hatter.position.set(0, 5.6, -0.1); hatter.scale.x = 2 * FEL + 2.7;
  kiirva.forEach((m) => { m.position.set(0, 5.6, 0.18); }); kapu.add(hatter, tabla, ...kiirva); kapu.visible = false; root.add(kapu);

  const szinek = COLORS.map((c) => new Color(c)), halvany = szinek.map((c) => c.clone().lerp(FEHER, 0.22)), dol = COLORS.map(() => 0), botlik = COLORS.map(() => 0), orom = COLORS.map(() => 0), elnyelt = COLORS.map(() => 9), nyelv = COLORS.map(() => ({ x: 0, ero: 0 })), magas = COLORS.map(() => 0), vedve = COLORS.map(() => 0), /** Mióta ért földet, amit ő dobott. */ lent = COLORS.map(() => 9);
  let ut = 0, lok = 0, konfetti = 0, utolso: KiomlottState | null = null;

  /** Egy sor a pályán. A hullámhoz érve megbillen és elmerül. */
  const sor = (s: Sor, n: number, v: number, time: number, dt: number) => {
    const z = ut - s.s, sull = clamp01((z - 3.5) / 2.4), k = s.esik / ESIK, nott = smooth((z + 2.8 + 3.3 * v + 1) / 5);
    if (sull >= 1 || nott <= 0) return;
    // A bedobott akadály fölülről csapódik be a kép fölé, ott remeg, aztán leesik.
    const kor = s.by >= 0 && k > 0 ? (1 - k) * ESIK : 9, jon = smooth(kor / 0.14);
    const y = 3.5 * (1 - jon) + (k > 0.3 ? 6.6 + 0.25 * Math.sin(time * 14) : 6.6 * (k / 0.3) ** 2) * (k > 0 ? 1 : 0) - 3.8 * sull * sull, rx = sull * 0.9;
    if (sull < 0.5) foltok.rak(0, 0.055, z, 2 * FEL + 2.4, 1, 2.1 * nott);
    if (s.by >= 0) {
      if (k > 0) jel.rak(0, 0.06, z, 2 * FEL * smooth(kor / 0.08), 1, 1.5 * (0.75 + 0.25 * Math.sin(time * 18)), 0, 0, szinek[s.by]);
      const o = lent[s.by] = k > 0 ? 0 : lent[s.by] + dt, rug = k > 0 ? 0 : 0.4 * Math.exp(-9 * o) * Math.cos(26 * o), j = 0.3 + 0.7 * jon;
      dobott[s.m ? 1 : 0].rak(0, y, z, j, j * (1 - rug), j * (1 + 0.5 * rug), rx, 0, halvany[s.by]);
    } else if (s.m === 0) akadaly[s.id * 7 % 5 < 3 ? 'a_ceruza' : 'a_kemcso'].rak(0, y, z, 1, nott, 1, rx, s.id % 2 ? Math.PI : 0);
    else if (s.m === TELE) akadaly[s.id * 7 % 5 < 3 ? 'm_vonalzo' : 'm_polc'].rak(0, y, z, 1, nott, 1, rx);
    else for (let i = 0; i < n; i++) akadaly[s.m >> i & 1 ? 'm_sav' : 'a_sav'].rak(savX(i, n), y, z, 2 * FEL / Math.max(4, n) * 0.95, nott, 1, rx);
  };

  return {
    root, shot, background: '#e4e2f0', shadows: true,
    reset() { loccs.clear(); kedv.reset(); elnyelt.fill(9); ut = lok = konfetti = 0; dol.fill(0); botlik.fill(0); orom.fill(0); utolso = null; magas.fill(0); vedve.fill(0); for (const o of nyelv) o.ero = 0; },
    handle(ev: WorldEvent, { poses, particles }: ViewContext) {
      const a = poses[ev.slot];
      if (!a || !utolso) return;
      if (ev.type === 'hit') { botlik[ev.slot] = 0.5; particles.burst(a.x, 0.8, a.z - 0.4, 9, '#ffffff', 7); if (ev.by !== undefined) orom[ev.by] = 1.2; }
      else if (ev.type === 'throw') orom[ev.slot] = 0.9;
      else if (ev.type === 'safe') { particles.burst(a.x, 0.4, a.z, 9, COLORS[ev.slot], 6); if ((utolso.ved[ev.slot] ?? 0) > 0 || utolso.lepes[ev.slot] < 1) { lok = 1; loccs.burst(a.x, 0.9, a.z, 18, TRUTYI, 7, 0.24, 0.06, 1.3); } }
      else if (ev.type === 'out') { lok = 1; elnyelt[ev.slot] = 0; loccs.burst(a.x, 0.9, a.z + 1, 26, TRUTYI, 7.5, 0.28, 0.06, 1.5); particles.burst(a.x, 0.9, a.z + 1, 10, '#ffffff', 8); }
    },
    update(s: KiomlottState, { poses, figures, time, dt, particles }: ViewContext) {
      utolso = s; loccs.update(dt);
      ut += s.v * dt;
      ut = Math.abs(s.ut - ut) > 3 ? s.ut : ut + (s.ut - ut) * Math.min(1, dt * 10);
      minta.repeat.x = Math.max(4, s.n);
      minta.offset.y = (ut / RACS) % 1;

      for (const i of ideje) i.kezd();
      for (const o of s.sorok) sor(o, s.n, Math.max(12, s.v), time, dt);
      const kz = s.kapu ? ut - s.kapu.s : 99, kn = s.kapu ? smooth((kz + 2.8 + 3.3 * Math.max(12, s.v) + 1) / 5) : 0;
      kapu.visible = kn > 0 && kz < 3.2;
      if (kapu.visible && s.kapu) {
        const fel = clamp01((kz + 1.5) / 4.5);
        kapu.position.set(0, 11 * fel * fel, kz); kapu.rotation.x = -0.9 * fel; kapu.scale.set(1, kn, 1);
        kiirva.forEach((m, i) => { m.visible = i === s.kapu!.mi; }); tabla.material = csikos[s.kapu.mi];
      }
      for (const o of szelen) {
        const z = ((ut + o.s) % KOR) - MESSZE, k = smooth((z + MESSZE) / 16);
        if (z > 13) continue;
        szel[o.mi].rak(o.x, 0, z, k, k, k, 0, o.ry);
        foltok.rak(o.x, 0.02, z, 5.4 * k, 1, 4.6 * k);
      }

      // A hullám a rajtnál gördül be, és meglódul, amikor elnyel valakit.
      lok = Math.max(0, lok - dt * 1.6);
      const be = s.phase === 'be' ? 1 - smooth((s.t - 0.5) / 1.7) : 0, eleje = HULLAM_Z - 1.0 + 9 * be - 0.9 * Math.sin(lok * Math.PI);
      // A hullám nyelve odakúszik ahhoz, akit már csak egy lépés választ el tőle, és visszahúzódik.
      nyelv.forEach((o, i) => { if (s.lepes[i] > 0) o.x = poses[i].x; o.ero += ((s.lepes[i] === 1 && s.phase === 'fut' ? 1 : 0) - o.ero) * (1 - Math.exp(-7 * dt)); });
      hullam.set(eleje, time, nyelv);
      lombik.rak(6.4, 0.9 + 0.12 * Math.sin(time * 1.9), eleje + 0.35 + 0.2 * Math.sin(time * 1.3), 0.7, 0.7, 0.7, -0.75 + 0.14 * Math.sin(time * 1.7), 2.5 + 0.2 * Math.sin(time * 0.9));
      for (let i = 0; i < 12; i++) {
        const t = (time * (0.5 + i * 0.037) + i * 0.71) % 1, r = (0.12 + 0.05 * (i % 3)) * smooth(t * 2.5) * (t > 0.88 ? (1 + 0.6 * smooth((t - 0.88) / 0.08)) * (1 - smooth((t - 0.95) / 0.05)) : 1);
        buborek.rak(((i * 5.7 + Math.floor(time * (0.5 + i * 0.037) + i * 0.71) * 3.1) % 15) - 7.5, 0.95 - 0.09 * (i % 4), eleje + 0.6 + (i % 4) * 0.7, r, r, r);
      }
      for (let i = 0; i < HAB; i++) {
        const hat = zaj(i, 1) ** 3, x = (zaj(i, 2) * 2 - 1) * 12.5, r = (0.1 + 0.2 * zaj(i, 3)) * (1 - 0.45 * hat) * (1 + 0.16 * Math.sin(time * 3.1 + i * 1.7)), m = hullam.magas(x, time);
        hab.rak(x + 0.08 * Math.sin(time * 1.3 + i), (1.2 - 0.32 * hat) * m + 0.05 * Math.sin(time * 4 + i * 2.3), eleje + 0.05 + 1.5 * hat + hullam.elol(x, time, nyelv), r, r * 0.85, r);
      }
      for (const i of ideje) i.vege();

      poses.forEach((a, i) => {
        const n = s.lepes[i], ved = s.ved[i] ?? 0;
        // Aki most mászott vissza, buborékban fut; a végén a buborék pislog.
        vedve[i] += ((n > 0 && ved > 0.06 && s.phase === 'fut' ? 1 : 0) - vedve[i]) * (1 - Math.exp(-16 * dt));
        bubbles[i].visible = vedve[i] > 0.02; bubbles[i].scale.setScalar(Math.max(0.01, vedve[i]) * (1 + 0.03 * Math.sin(time * 7)));
        bubbles[i].material.opacity = 0.55 * (ved > 0.7 ? 1 : 0.55 + 0.45 * Math.sin(time * 26));
        bubbles[i].position.set(a.x, a.y + 0.95, a.z);
        if (n < 0) return;
        // Ha a levegőben botlik meg vagy csúszásra vált, nem ott terem a földön, hanem lezuhan.
        const foldig = n > 0 && a.y < magas[i] ? Math.max(a.y, magas[i] - 21 * dt) : a.y;
        a.node.position.y += foldig - a.y; magas[i] = foldig;
        const f = figures[i], csusz = s.csuszik[i] && n > 0;
        elnyelt[i] += dt;
        let cel: Clip;
        botlik[i] = Math.max(0, botlik[i] - dt); orom[i] = Math.max(0, orom[i] - dt);
        dol[i] += ((csusz ? 1 : 0) - dol[i]) * Math.min(1, dt * 18);
        a.floor = n > 0 ? 0.05 : null;
        // Hanyatt, lábbal előre csúszik; a botlástól előrebukik.
        a.node.rotation.x = 1.2 * dol[i] - 0.75 * Math.sin(Math.min(1, botlik[i] * 2) * Math.PI);
        a.node.rotation.z = 0;
        a.node.position.y += 0.42 * dol[i];
        if (n > 0) {
          cel = s.phase === 'vege' ? 'Win' : csusz ? 'Fall' : f.air ? 'Jump' : s.v > 1 ? 'Run' : s.phase === 'be' ? (s.t < 0.6 ? 'Wave' : 'Fear') : 'Idle';
          if (s.phase === 'be' && s.t > 1.2 && s.t < 1.75) { cel = 'Jump'; a.node.position.y += 1.1 * Math.sin((s.t - 1.2) / 0.55 * Math.PI); }
        } else {
          // A hullámban ringatózik: előbb szédül, aztán szipog, és azon vidul, ha akit eltalált, megbotlik.
          cel = f.air ? 'Fall' : elnyelt[i] < 1.6 ? 'Dizzy' : s.phase === 'vege' || elnyelt[i] < 4 ? 'Sad' : orom[i] > 0 ? 'Laugh' : 'Idle';
          if (!f.air) { a.node.position.y += 0.16 * Math.sin(time * 2.6 + i * 1.7); a.node.rotation.z = 0.13 * Math.sin(time * 1.9 + i * 2.1); }
        }
        a.clip = kedv.valt(i, cel, dt, n > 0 ? 0 : 4);
      });
      if (s.phase === 'fut' && Math.random() < dt * 14) loccs.burst((Math.random() - 0.5) * 13, 1.1, eleje + 0.1, 1, TRUTYI, 2.6, 0.15, 0.06, 1.6);
      if (s.phase === 'vege' && (konfetti -= dt) <= 0) {
        konfetti = 0.26;
        poses.forEach((a, i) => { if (s.lepes[i] > 0) particles.burst(a.x + (Math.random() - 0.5) * 4, 3 + Math.random() * 1.5, a.z, 7, COLORS[i], 7); });
      }
    },
  };
}
