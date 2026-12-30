import {
  BufferGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, RingGeometry, Shape, ShapeGeometry, Vector3,
} from 'three';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, parts, plain, shadowCatcher } from '../diszlet.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Load, Shot, View, ViewContext } from '../view.ts';
import { nevtabla } from '../nevtabla.ts';
import { MUTATOK, KAMERA, LAP, lapX, lapZ, LE_Y, N, OSZLOP, SAV, type CsempeState } from './state.ts';

/** Mutatáskor a jók meleg fehéren kiemelkednek, talpnyommal, a többi elsötétül és lesüllyed. Különben a színük semmit sem árul el: két pasztell sakktáblában, hogy könnyebb legyen megszámolni, melyik merre van. */
const ALAP = [new Color('#a9cde0'), new Color('#b4dccf')], JO = new Color('#fffdf4'), ROSSZ = new Color('#4a6f83'), FEHER = new Color('#ffffff'), SAJAT = COLORS.map((c) => new Color(c).multiplyScalar(0.86));
const REPEDT = SAJAT.map((c) => c.clone().lerp(FEHER, 0.3)), CSEREP = new Color('#e3bd96');
const SZILANK = 6, PIRULAK = 4, HABOK = 10, NO = 0.42, FORDUL = 0.36;
/** Kicsit nagyobb figurák, mint a világ többi részén: messziről is lássék, ki kicsoda. */
const FIGURA = 1.14;

/** Kilendül a célján túl, aztán beáll. */
const rugo = (k: number) => { const t = clamp01(k) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
const elso = (o: Object3D): Mesh => { let m: Mesh | null = null; o.traverse((c) => { if (c instanceof Mesh) m ??= c; }); return m!; };
/** Máz és agyag: a csempe teteje a példány színét kapja, az alja agyagszínűre árnyalva. A pereme világosabb, a tálkája árnyalatnyit mélyebb. */
function mazas(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), out: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), k = y > -0.045 && nor.getY(i) > 0.9 ? (y < -0.012 ? 0.93 : 1) : 0.9;
    if (y < -0.2) out.push(CSEREP.r, CSEREP.g, CSEREP.b); else out.push(k, k, k);
  }
  g.setAttribute('color', new Float32BufferAttribute(out, 3));
  return g;
}

interface Allas {
  jel: string; szin: Color; /** Remegés közben erre vált a színe. */ hova: Color;
  /** Mekkorára nőtt vissza (0-1, a hullám miatt negatívról is indulhat), a magassága, és mennyire nyomja le, aki rajta áll. */
  no: number; y: number; nyom: number; ugras: number;
  /** Mióta zuhan darabokban, illetve mióta repedt. */ tor: number; reped: number; loccs: boolean;
  /** Új menetkor átfordul (0-1, a hullám miatt negatívról indul); a feléig még az előző menet képe (`elozo`) látszik rajta. */ fordul: number; elozo: string;
}

export async function loadCsempe(load: Load): Promise<View<CsempeState>> {
  const shot: Shot = { x: 0, y: 0.35, z: -0.2, width: 31, height: 16.4, ...KAMERA, tavol: 1.06 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('csempe', shot), load('labor/csempe')]);
  const { csempe, repedes, nyom, pirula, rajt } = parts(model, 'csempe', 'repedes', 'nyom', 'pirula', 'rajt');
  const darabok = Array.from({ length: SZILANK }, (_, i) => Object.values(parts(model, `szilank${i}`))[0]);
  const helyek = darabok.map((d) => d.position.clone());
  const maz = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.17, metalness: 0, vertexColors: true, envMapIntensity: 1.15 });
  const sok = (g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial, arnyek: boolean) => {
    const o = new InstancedMesh(g, m, N);
    o.castShadow = o.receiveShadow = arnyek; o.frustumCulled = false;
    root.add(o);
    return o;
  };
  const egesz = sok(mazas(elso(csempe).geometry), maz, true), torott = darabok.map((d) => sok(mazas(elso(d).geometry), maz, true));
  const rajzRepedes = sok(elso(repedes).geometry, new MeshBasicMaterial({ color: '#22404e', toneMapped: false, side: DoubleSide }), false), rajzNyom = sok(elso(nyom).geometry, new MeshStandardMaterial({ color: '#2b8a7c', roughness: 0.5 }), false);
  // Csillanás a mázon: két kis ferde fénycsík az ép csempék hátsó sarkában.
  const csik = (x0: number, h: number) => [[x0, -0.8], [x0 + h, -0.8], [x0 + h - 0.07, -0.68], [x0 - 0.07, -0.68]];
  const fenyek = new BufferGeometry(), sarkok = [csik(-0.78, 0.62), csik(-0.02, 0.16)];
  fenyek.setAttribute('position', new Float32BufferAttribute(sarkok.flatMap((n) => n.flatMap(([x, z]) => [x, 0, z])), 3));
  fenyek.setIndex([0, 3, 1, 1, 3, 2, 4, 7, 5, 5, 7, 6]);
  const fenyfolt = sok(fenyek, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }), false);
  // Sötétebb folt ott, ahol hiányzik a csempe: a lyuk messziről se tévesszen meg senkit.
  const lyukak = sok(new PlaneGeometry(LAP * 0.96, LAP * 0.96).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#0f5a63', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }), false);
  const szinesek = [egesz, ...torott];
  for (const m of szinesek) for (let i = 0; i < N; i++) m.setColorAt(i, ALAP[0]);
  for (const o of [csempe, repedes, nyom, ...darabok]) o.removeFromParent();
  rajt.traverse((o) => { o.receiveShadow = true; });
  const vizszel = OSZLOP * LAP;
  root.add(back, model, shadowCatcher(3, SAV * LAP, lapX(OSZLOP) + 0.3, 0, 0), shadowCatcher(vizszel + 6, SAV * LAP + 1.2, 0, LE_Y, 0, 0.26));

  // Pirulák: lebegnek és forognak, alattuk gyűrű, mellettük néha csillan egyet a máz.
  const csillagAlak = new Shape();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? 0.11 : 0.62, a = i * Math.PI / 4; csillagAlak[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const csillagG = new ShapeGeometry(csillagAlak), gyuruG = new RingGeometry(0.66, 0.84, 40), folt = new CircleGeometry(0.66, 32);
  const pirulak = Array.from({ length: PIRULAK }, (_, i) => {
    const test = i ? pirula.clone(true) : pirula, dol = new Group(), csillag = new Mesh(csillagG, plain('#ffffff')), gyuru = new Mesh(gyuruG, plain('#ffb48c')), belso = new Mesh(folt, plain('#ffdcc8'));
    test.removeFromParent(); test.position.set(0, 0, 0); test.rotation.set(0, 0, 0); test.scale.setScalar(1.25);
    dol.add(test);
    gyuru.rotation.x = belso.rotation.x = -Math.PI / 2;
    csillag.rotation.x = -KAMERA.pitch * Math.PI / 180;
    root.add(dol, csillag, gyuru, belso);
    return { dol, csillag, gyuru, belso, hol: -1, kelt: 0, ki: 0, felvett: false };
  });

  // Karikák a habon, ahol valami beleesik.
  const habG = new RingGeometry(0.82, 1, 40);
  const habok = Array.from({ length: HABOK }, () => {
    const m = new Mesh(habG, new MeshBasicMaterial({ color: '#f6fffd', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false;
    root.add(m);
    return { m, t: 1, r: 1 };
  });
  let kovetkezo = 0;
  const karika = (x: number, z: number, r: number) => { const h = habok[kovetkezo++ % HABOK]; h.m.position.set(x, LE_Y + 0.05, z); h.t = 0; h.r = r; };

  const tabla = await nevtabla(root, MUTATOK.map((m) => m.nev), 1.5, { pitch: KAMERA.pitch, yaw: 0 }); tabla.node.position.set(0, 1.2, -SAV * LAP / 2 - 2.6);
  const allas: Allas[] = Array.from({ length: N }, () => ({ jel: '', szin: ALAP[0].clone(), hova: new Color(), no: 0, y: 0, nyom: 0, ugras: 0, tor: 9, reped: 9, loccs: true, fordul: 1, elozo: '' }));
  const hely = new Matrix4(), pos = new Vector3(), q = new Quaternion(), meret = new Vector3(), tengely = new Vector3(), cel = new Color(), rejt = new Matrix4().makeScale(0, 0, 0), billent = new Matrix4(), vissza = new Matrix4();
  const celban = COLORS.map(() => 0), terhel = new Float32Array(N);
  let menet = -1;

  return {
    root, shot, background: '#e6cba3', shadows: true,
    reset() { menet = -1; celban.fill(0); for (const a of allas) { a.jel = ''; a.tor = 9; a.fordul = 1; } for (const p of pirulak) p.hol = -1; },
    handle(e: WorldEvent, { poses, particles }: ViewContext) {
      const p = poses[e.slot];
      if (e.type === 'cue' && e.cue === 'loccs' && p) { particles.burst(p.x, LE_Y + 0.1, p.z, 20, '#e9fffa', 8.5); karika(p.x, p.z, 2.2); }
    },
    update(s: CsempeState, { poses, figures, time, dt, particles }: ViewContext) {
      rajt.rotation.z = -1.75 * s.rajt;
      tabla.mutat(s.mod, s.phase === 'be' || s.phase === 'mutat', dt, time);
      const mento = s.phase === 'megy' && s.tiles.includes('#'), mutat = s.phase === 'mutat' || mento;
      // Új menet: balról jobbra hullámban a meglévő csempék átfordulnak, a hiányzók felugranak a habból.
      if (s.round !== menet) {
        const elso = menet < 0; menet = s.round;
        allas.forEach((a, i) => {
          const kes = 0.055 * Math.floor(i / SAV) + 0.025 * (i % SAV);
          if (!elso && a.jel !== '' && a.jel !== 'x' && s.tiles[i] !== 'x') { a.elozo = a.jel; a.fordul = -kes / FORDUL; } else { a.no = -kes; a.jel = ''; a.tor = 9; a.fordul = 1; }
        });
      }
      terhel.fill(0);
      for (let i = 0; i < poses.length; i++) if (s.hol[i] === 'r' && poses[i].y < 0.12) { const k = csempeAlatt(poses[i].x, poses[i].z); if (k >= 0) terhel[k] = 1; }

      for (let i = 0; i < N; i++) {
        const a = allas[i], c = Math.floor(i / SAV), sav = i % SAV, atfordul = a.fordul < 1 && s.tiles[i] !== 'x', felig = atfordul && a.fordul < 0.5, jel = felig ? a.elozo : s.tiles[i], x = lapX(c), z = lapZ(sav), szam = '012345'.indexOf(jel), rep = 'abcdef'.indexOf(jel);
        a.fordul = atfordul ? Math.min(1, a.fordul + dt / FORDUL) : 1;
        if (atfordul && !felig && a.jel === a.elozo) { a.elozo = ''; a.jel = jel; a.reped = 9; a.ugras = 0; a.szin.copy(ALAP[(c + sav) % 2]); }
        if (jel !== a.jel) {
          if (jel === 'x' && a.jel !== '') { a.tor = 0; a.loccs = false; particles.burst(x, -0.1, z, 5, '#fff7ea', 4); }
          else if (jel === 'x') a.tor = 9;
          else if (a.jel === 'x') a.no = 0;
          else if (szam >= 0) { a.ugras = 1; particles.burst(x, 0.15, z, 7, COLORS[szam], 4); }
          else if (rep >= 0) { a.ugras = 0.7; a.reped = 0; particles.burst(x, 0.1, z, 6, '#ffffff', 3.4); }
          if (jel === '!') { if ('abcdef'.indexOf(a.jel) < 0) a.reped = 0; a.hova.copy(a.jel === '.' || a.jel === '_' ? ROSSZ : a.szin); }
          a.jel = jel;
        }
        a.no = Math.min(1, a.no + dt / NO); a.tor += dt; a.reped += dt; a.ugras = Math.max(0, a.ugras - dt * 3.4);
        let remeg = 0, egy = 0, dar = 0, talp = 0;
        if (jel === 'x') { if (a.tor < 0.9) dar = 1; } else {
          const fel = a.no <= 0 ? 0 : 1, szines = szam >= 0 || rep >= 0, jo = jel === '#', lat = jo || jel === '_', be = !lat ? 0 : s.phase === 'mutat' ? s.mod ? 1 : smooth((s.t - c * 0.05 - sav * 0.012) / 0.22) : mento ? 1 : 0;
          cel.copy(szam >= 0 ? SAJAT[szam] : rep >= 0 ? REPEDT[rep] : mutat && be > 0 ? (jo ? JO : ROSSZ) : ALAP[(c + sav) % 2]);
          let y = 0;
          if (mutat && !szines && jel !== '!') { y = jo ? be * (0.42 + 0.05 * Math.sin(time * 7 - c * 0.8)) : -0.22 * be; if (jo) talp = be; }
          if (jel === '!') { remeg = 0.06; cel.copy(a.hova); }
          a.szin.lerp(cel, 1 - Math.exp(-(mutat ? 20 : 13) * dt));
          a.nyom += ((terhel[i] ? 0.07 : 0) - a.nyom) * (1 - Math.exp(-20 * dt));
          a.y += (y - a.y) * (1 - Math.exp(-18 * dt));
          if (rep >= 0 || jel === '!') dar = fel; else egy = fel;
        }
        const no = jel === 'x' ? 1 : rugo(a.no), alap = a.y - a.nyom - 0.17 * Math.sin(a.ugras * Math.PI) - (jel === 'x' ? 0 : 1.5 * (1 - no));
        const rx = remeg * Math.sin(time * 71 + i), ry = remeg * 0.7 * Math.sin(time * 83 + i * 2), rz = remeg * Math.cos(time * 67 + i);

        // Átfordulás a saját tengelye körül, kicsit megemelkedve: félúton élével néz felénk, ott cserél képet.
        const f = clamp01(a.fordul), forog = f > 0 && f < 1;
        if (forog) { const u = smooth(f); billent.makeRotationX(Math.PI * (u < 0.5 ? u : u - 1)).setPosition(x, 1.15 * Math.sin(Math.PI * u) + alap, z).multiply(vissza.makeTranslation(-x, -alap, -z)); }
        const tesz = (o: InstancedMesh, m: Matrix4) => o.setMatrixAt(i, forog && m !== rejt ? m.premultiply(billent) : m);
        pos.set(x, alap, z);
        tesz(egesz, egy ? hely.compose(pos, q.identity(), meret.setScalar(Math.max(0.001, 0.5 + 0.5 * no))) : rejt);
        tesz(rajzNyom, talp > 0.02 && egy ? hely.compose(pos.set(x, alap + 0.004, z), q.identity(), meret.set(1.06 * talp, 1, 1.06 * talp)) : rejt);
        tesz(fenyfolt, egy && no > 0.9 ? hely.compose(pos.set(x, alap - 0.018, z), q.identity(), meret.setScalar(1)) : rejt);
        const lyuk = jel === 'x' ? smooth((a.tor - 0.05) / 0.2) : 1 - smooth(a.no / 0.6);
        lyukak.setMatrixAt(i, lyuk > 0.02 ? hely.compose(pos.set(x, -0.66, z), q.identity(), meret.setScalar(lyuk)) : rejt);
        const terjed = jel === 'x' ? 0 : dar ? smooth(a.reped / 0.16) : 0;
        tesz(rajzRepedes, terjed > 0 ? hely.compose(pos.set(x + rx, alap + 0.012, z + rz), q.identity(), meret.set(0.2 + 0.8 * terjed, 1, 0.2 + 0.8 * terjed)) : rejt);
        for (let k = 0; k < SZILANK; k++) {
          if (!dar || a.y - 17 * a.tor * a.tor < LE_Y - 1.4 && jel === 'x') { torott[k].setMatrixAt(i, rejt); continue; }
          const h = helyek[k], kesik = 0.035 * ((k * 5 + i) % SZILANK), t = jel === 'x' ? Math.max(0, a.tor - kesik) : 0;
          // Repedten kicsit megbillennek a darabok, leszakadva szétszállnak és pörögnek.
          const billen = jel === 'x' ? 0.05 + t * (3.2 + ((i * 7 + k * 3) % 5)) : (0.035 + remeg * 0.9 * Math.sin(time * 57 + k * 2 + i)) * terjed;
          pos.set(x + h.x * (1 + 0.55 * t) + rx, alap + ry * 0.8 - 17 * t * t - (jel === 'x' ? 0 : 0.012 * ((k * 3 + i) % 4)), z + h.z * (1 + 0.55 * t) + rz);
          q.setFromAxisAngle(tengely.set(h.z, 0, -h.x).normalize(), billen);
          tesz(torott[k], hely.compose(pos, q, meret.setScalar(1)));
        }
        if (jel === 'x' && !a.loccs && a.tor > 0.36) { a.loccs = true; particles.burst(x, LE_Y + 0.1, z, 5, '#e9fffa', 5); karika(x, z, 1.5); }
        for (const m of szinesek) m.setColorAt(i, a.szin);
      }
      for (const m of [...szinesek, rajzNyom, rajzRepedes, fenyfolt, lyukak]) m.instanceMatrix.needsUpdate = true;
      for (const m of szinesek) m.instanceColor!.needsUpdate = true;

      for (const p of s.pirula) if (!pirulak.some((o) => o.hol === p && !o.ki)) { const o = pirulak.find((k) => k.hol < 0); if (o) { o.hol = p; o.kelt = -0.5 - 0.05 * Math.floor(p / SAV); o.ki = 0; } }
      pirulak.forEach((o, n) => {
        const van = o.hol >= 0;
        o.dol.visible = o.gyuru.visible = o.belso.visible = o.csillag.visible = van && o.kelt > 0;
        if (!van) return;
        o.kelt += dt;
        const a = allas[o.hol], x = lapX(Math.floor(o.hol / SAV)), z = lapZ(o.hol % SAV);
        if (!o.ki && !s.pirula.includes(o.hol)) { o.ki = 0.001; o.felvett = a.jel !== 'x'; if (o.felvett) { particles.burst(x, 1.2, z, 12, '#ffb48c', 7); particles.burst(x, 1.2, z, 8, '#ffffff', 6); } }
        if (o.ki) { o.ki += dt; if (o.ki > (o.felvett ? 0.32 : 0.7)) { o.hol = -1; o.ki = 0; return; } }
        const be = rugo(o.kelt / 0.45), fel = o.ki && o.felvett ? o.ki / 0.32 : 0, le = o.ki && !o.felvett ? 17 * o.ki * o.ki : 0, meretez = Math.max(0.001, be * (1 - fel * fel));
        o.dol.position.set(x, a.y + 1.05 + 0.12 * Math.sin(time * 2.6 + n * 1.7) + 1.6 * fel - le, z);
        o.dol.rotation.set(-KAMERA.pitch * Math.PI / 180, 0, -time * 1.7 - n); // A kép síkjában forog, így sosem fordul véggel felénk.
        o.dol.scale.setScalar(meretez);
        const kor = o.ki ? 0 : be * (1 + 0.05 * Math.sin(time * 5 + n));
        o.gyuru.visible = o.belso.visible = kor > 0.02;
        o.gyuru.position.set(x, a.y - a.nyom + 0.005, z); o.belso.position.set(x, a.y - a.nyom + 0.002, z);
        o.gyuru.scale.setScalar(Math.max(0.001, kor)); o.belso.scale.copy(o.gyuru.scale);
        // Csillanás: kétmásodpercenként felszikrázik és elfordul.
        const sz = Math.max(0, Math.sin(((time * 0.55 + n * 0.37) % 1) * Math.PI * 4)) * (((time * 0.55 + n * 0.37) % 1) < 0.25 ? 1 : 0);
        o.csillag.visible = sz > 0.02 && !o.ki;
        o.csillag.position.set(x + 0.36, o.dol.position.y + 0.42, z + 0.7);
        o.csillag.rotation.z = time * 1.4;
        o.csillag.scale.setScalar(Math.max(0.001, 0.95 * sz));
      });
      for (const h of habok) {
        h.m.visible = h.t < 1;
        if (h.t >= 1) continue;
        h.t = Math.min(1, h.t + dt / 0.75);
        h.m.scale.setScalar(h.r * (0.25 + 0.75 * (1 - (1 - h.t) ** 2)));
        (h.m.material as MeshBasicMaterial).opacity = 0.85 * (1 - h.t);
      }

      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], f = figures[i], h = s.hol[i];
        p.floor = h === 'r' || h === 'c' ? 0 : null;
        p.node.scale.multiplyScalar(FIGURA);
        celban[i] = h === 'c' ? celban[i] + dt : 0;
        if (h === 'z') p.clip = 'Fall';
        else if (h === 'c') p.clip = celban[i] < 0.4 ? 'Run' : celban[i] < 1.9 ? 'Win' : (Math.floor((celban[i] - 1.9) / 1.3) + i) % 2 ? 'Wave' : 'Laugh';
        else if (h === 'l') p.clip = f.air ? 'Jump' : 'Sad';
        else p.clip = Math.hypot(f.vx, f.vz) > 1.2 ? 'Run' : s.tiles[csempeAlatt(p.x, p.z)] === '!' || (s.rajt > 0 && s.phase === 'megy') ? 'Fear' : 'Idle';
      }
    },
  };
}

/** Melyik csempe fölött van, -1: egyiké fölött sem. */
function csempeAlatt(x: number, z: number): number {
  const c = Math.round(x / LAP + (OSZLOP - 1) / 2), s = Math.round(z / LAP + (SAV - 1) / 2);
  return c >= 0 && c < OSZLOP && s >= 0 && s < SAV ? c * SAV + s : -1;
}
