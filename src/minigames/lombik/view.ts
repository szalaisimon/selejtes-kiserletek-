import { playerScale } from '../../shared/modes.ts';
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SkinnedMesh, Vector3, type Object3D } from 'three';
import { shield } from '../../display/effects.ts';
import { COLORS, type WorldEvent } from '../../shared/protocol.ts';
import { backdrop, INK, lettering, parts, shadowCatcher } from '../diszlet.ts';
import { derenges, folyadek, Kedv, Lotty, Rugo, uveg, Zapor } from '../formak.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Load, Shot, View, ViewContext } from '../view.ts';
import { LOMBIKOK, ORIAS, OSZLOP_MAGAS, PEZSGO, ROBBANAS, RUGOS, ROPUL, SUGAR, YAW, type LombikState } from './state.ts';

/** A figura feje fölött ennyivel viszi a lombikot. */
const FEJ = 2.3;
/** Ennyire takarja el a korom a figurát 0-5 korom után. */
const KOROM = [0, 0.58, 0.76, 0.86, 0.91, 0.95];
/** Az utolsó, duplán számító lombik ennyivel nagyobb. */
const NAGY = 1.4;
const FUST = '#4a545a';
/** A lombik gömbjének közepe és benne a nyugvó lé szintje, a kanóc töve és hossza a modellben. */
const GOMB = 0.72, SZINT = 0.93, KANOC = { x: 0.3, alja: 2.12, h: 0.34 };

export async function loadLombik(load: Load): Promise<View<LombikState>> {
  const w = YAW * Math.PI / 180, shot: Shot = { x: 1.7 * Math.sin(w), y: 0.6, z: 1.7 * Math.cos(w), width: 21.33, height: 12, pitch: 34, yaw: YAW, fov: 55, tavol: 1.1 };
  const root = new Group(), [back, model] = await Promise.all([backdrop('lombik', shot), load('labor/lombik')]);
  const { lombik } = parts(model, 'lombik', 'szikra');
  // Két lombik van, üveggömbben a gazdája színére festett, lötyögő lével.
  const lombikok = [lombik, lombik.clone()].map((node, n) => {
    const resz = new Map<string, Mesh>();
    node.traverse((o) => { if (o instanceof Mesh) resz.set((o.material as MeshStandardMaterial).name, o); });
    const regi = resz.get('lombikle')!, burok = resz.get('uveg_ki')!, le = folyadek(regi.geometry, '#ffffff', { hullam: 0.05, meniszkusz: 0.07, buborek: 5 });
    regi.parent!.add(le.mesh, uveg(burok.geometry, 6)); regi.removeFromParent(); burok.removeFromParent();
    const feny = derenges('#ffa526', 1);
    feny.rotation.set(-shot.pitch * Math.PI / 180, w, 0, 'YXZ'); feny.renderOrder = 9; feny.visible = false;
    node.visible = false;
    // Tintakarika a gazda lába körül: messziről is látszik, kitől kell futni.
    const gyuru = new Mesh(new RingGeometry(1.02, 1.32, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: INK, transparent: true, depthWrite: false, toneMapped: false }));
    const hullam = new Mesh(new RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: INK, transparent: true, depthWrite: false, toneMapped: false }));
    gyuru.renderOrder = hullam.renderOrder = 1;
    gyuru.visible = hullam.visible = false;
    return { node, le, feny, kanoc: resz.get('gumi')!, gyuru, hullam, szikra: node.getObjectByName('szikra')!, slot: -1, at: new Vector3(), ota: 9, lotty: new Lotty(), nyom: new Rugo(0, 3.2, 0.22) };
  });
  // A közös buborék a világos lapon alig látszana, ezért kék.
  const bubbles = COLORS.map(() => { const b = shield(); b.material.color.set('#2c9be0'); b.material.opacity = 0.36; return b; });
  // Korom: a figura saját hálója még egyszer, sötéten, ugyanazon a csontvázon. A mi gyökerünkben van, ezért más játékban nem látszik.
  const korom = COLORS.map(() => ({ anyag: new MeshBasicMaterial({ color: '#14191c', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), halo: [] as Object3D[], most: 0 }));
  const loccs = new Zapor(56, 'csepp', 1.5), szilank = new Zapor(28, 'szilank', 1), kedv = new Kedv(COLORS.length), bumm = COLORS.map(() => 9);
  // Az égő fölött egy tábla bemondja, milyen lombik jön.
  const tabla = new Group(), lap = new Mesh(new RingGeometry(0, 1, 4, 1, Math.PI / 4), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), keret = new Mesh(lap.geometry, new MeshBasicMaterial({ color: INK, toneMapped: false }));
  const nevek = await Promise.all(LOMBIKOK.map((f) => lettering(f.nev, 1.15, INK)));
  keret.position.z = -0.03; nevek.forEach((m) => { m.position.z = 0.03; m.visible = false; }); tabla.add(keret, lap, ...nevek);
  tabla.rotation.set(-shot.pitch * Math.PI / 180, w, 0, 'YXZ'); tabla.position.set(0, OSZLOP_MAGAS + 3.3, 0); tabla.visible = false; tabla.renderOrder = 20; root.add(tabla);
  let kesz = false, tablaT = 0;
  root.add(back, model, shadowCatcher(2 * SUGAR + 0.6, 2 * SUGAR + 0.6), ...lombikok.flatMap((l) => (l.node === lombik ? [l.gyuru, l.hullam, l.feny] : [l.node, l.gyuru, l.hullam, l.feny])), ...bubbles, loccs.mesh, szilank.mesh);

  const hely = new Vector3(), pitch = shot.pitch * Math.PI / 180, hatra = new Vector3(-Math.sin(w) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(w) * Math.cos(pitch));
  const hajszal = COLORS.map(() => 0);
  let fustol = 0, utana = 9, nagy = false, utem = 0;

  return {
    root, shot, background: '#f1e8d2', shadows: true,
    reset() { for (const l of lombikok) { l.slot = -1; l.node.visible = l.gyuru.visible = l.hullam.visible = l.feny.visible = false; } for (const k of korom) k.most = 0; utana = 9; bumm.fill(9); kedv.reset(); loccs.clear(); szilank.clear(); },
    handle(e: WorldEvent, { poses, particles, blasts }: ViewContext) {
      const p = poses[e.slot];
      if (!p) return;
      if (e.type === 'boom') {
        blasts.add(p.x, p.z, 4.2);
        particles.burst(p.x, 1.8, p.z, 26, '#2a3236', 11);
        particles.burst(p.x, 1.8, p.z, 16, COLORS[e.slot], 9);
        if (nagy) { blasts.add(p.x, p.z, 6.5); particles.burst(p.x, 2.2, p.z, 30, '#2a3236', 16); }
        // A leve szétfröccsen, az üveg szilánkokra megy.
        loccs.burst(p.x, 2.6, p.z, nagy ? 40 : 26, COLORS[e.slot], nagy ? 11 : 8.5, 0.26); szilank.burst(p.x, 2.8, p.z, nagy ? 22 : 13, '#cfeeff', 9, 0.3);
        utana = 0; bumm[e.slot] = 0;
      // Hajszál: épp továbbadta, mielőtt elrobbant.
      } else if (e.type === 'safe') { particles.burst(p.x, 2.4, p.z, 18, COLORS[e.slot], 8); hajszal[e.slot] = 1.4; } else if (e.type === 'hit' && e.by !== undefined) particles.burst(p.x, FEJ + 0.4, p.z, 8, COLORS[e.slot], 5);
    },
    update(s: LombikState, { poses, figures, time, dt, particles }: ViewContext) {
      const size = playerScale("lombik", figures.filter(f => !f.out).length);
      if (!kesz) {
        // Egyszer, az első képkockán: a figurák csak itt érhetők el.
        kesz = true;
        poses.forEach((p, i) => p.node.traverse((o) => {
          if (!(o instanceof SkinnedMesh)) return;
          const m = new SkinnedMesh(o.geometry, korom[i].anyag);
          m.bind(o.skeleton, o.bindMatrix);
          m.frustumCulled = false; m.renderOrder = 3;
          korom[i].halo.push(m);
          root.add(m);
        }));
      }
      utana += dt; fustol -= dt; loccs.update(dt); szilank.update(dt);
      for (let i = 0; i < bumm.length; i++) bumm[i] += dt; nagy = s.n === ROBBANAS - 1;
      // A robbanás után és a lombik röpte alatt látszik, amíg mindenki elolvassa.
      const kint = s.phase === 'be' || s.phase === 'jon' || (s.phase === 'megy' && s.t < 0.7) || (s.phase === 'bumm' && s.t > 0.9 && s.n < ROBBANAS - 1);
      tablaT = Math.max(0, Math.min(1, tablaT + (kint ? dt : -dt) / 0.18)); tabla.visible = tablaT > 0;
      nevek.forEach((m, i) => { m.visible = i === s.fajta; });
      const szeles = (nevek[s.fajta].geometry.parameters.width + 0.8) / Math.SQRT2; lap.scale.set(szeles, 1.5 / Math.SQRT2, 1); keret.scale.set(szeles + 0.16, 1.72 / Math.SQRT2, 1);
      tabla.scale.setScalar(smooth(tablaT) * (1 + 0.03 * Math.sin(time * 5)) + 0.001);
      const forro = s.forro, rezeg = 0.015 + 0.075 * forro * forro;
      // Lassan gyorsuló, puha lüktetés. A fázist gyűjtjük, különben a gyorsuláskor ugrálna.
      utem += dt * (5 + 9 * forro);
      lombikok.forEach((l, n) => {
        const g = s.lombik[n], p = g && poses[g.slot], repul = s.phase === 'jon';
        l.node.visible = !!p && (repul || s.phase === 'megy');
        l.gyuru.visible = l.hullam.visible = l.feny.visible = l.node.visible;
        if (!g || !p) { l.slot = -1; return; }
        if (l.slot !== g.slot) { if (l.slot < 0) { l.at.set(0, OSZLOP_MAGAS - 1.2, 0); l.lotty.reset(); } else l.nyom.lok(-9); l.slot = g.slot; l.ota = 0; }
        l.ota += dt;
        if (repul) {
          // Az égőből ível az első gazdája kezébe.
          const k = clamp01((s.t + dt) / ROPUL);
          l.at.set(p.x * k, OSZLOP_MAGAS - 1 + (FEJ * size - OSZLOP_MAGAS + 1) * k + 3.2 * 4 * k * (1 - k), p.z * k);
        } else {
          // Átadáskor átlendül, különben a gazdájával mozog.
          const k = 1 - Math.exp(-dt * (l.ota < 0.25 ? 18 : 60));
          l.at.x += (p.x - l.at.x) * k; l.at.z += (p.z - l.at.z) * k; l.at.y += (p.y + FEJ * size - l.at.y) * k;
          if (l.ota < 0.3) l.at.y += 5.5 * dt * Math.cos(l.ota / 0.3 * Math.PI) * 2;
        }
        const r = repul ? 0 : rezeg, pulz = size * (nagy ? NAGY : 1) * (s.fajta === ORIAS ? 1.45 : 1) * (1 + 0.3 * forro + 0.075 * forro * Math.sin(utem)), nyom = l.nyom.fele(0, dt) + (s.fajta === RUGOS ? 0.2 * Math.sin(time * 9 + n) : 0);
        l.node.position.set(l.at.x + r * Math.sin(time * 73 + n), l.at.y + r * Math.abs(Math.sin(time * 61)), l.at.z + r * Math.cos(time * 67 + n));
        l.node.rotation.set(repul ? 0 : r * 1.6 * Math.sin(time * 47), repul ? time * 9 : p.angle, repul ? time * 7 * (1 - clamp01(s.t / ROPUL)) : r * 1.6 * Math.cos(time * 53));
        l.node.scale.set(pulz * (1 - 0.5 * nyom), pulz * (1 + nyom), pulz * (1 - 0.5 * nyom));
        // A kanóc fogy, a szikra vele jön lefelé, és körülötte egyre nagyobb a fény.
        const hossz = 1 - 0.62 * forro, lobog = 0.5 + 0.5 * Math.sin(time * 7.3 + n) * Math.sin(time * 11.9);
        l.kanoc.scale.y = hossz; l.kanoc.position.y = KANOC.alja * (1 - hossz);
        l.szikra.position.set(KANOC.x, KANOC.alja + KANOC.h * hossz, 0);
        l.szikra.rotation.z = time * 3.5;
        l.szikra.scale.setScalar(0.5 + 0.1 * lobog + 0.22 * forro);
        l.feny.position.copy(l.szikra.getWorldPosition(hely)).addScaledVector(hatra, 0.5);
        l.feny.scale.setScalar(pulz * (1.15 + 0.25 * lobog + 0.9 * forro));
        // A leve a gazdájáé: futás közben kicsap, és ahogy forrósodik, forr és alulról izzik.
        l.lotty.update(l.node.position.x, l.node.position.z, dt);
        l.le.szin.set(COLORS[g.slot]);
        if (s.fajta === PEZSGO && Math.random() < dt * 26) particles.burst(l.node.position.x, l.node.position.y + 1.9 * pulz, l.node.position.z, 1, '#ffffff', 5);
        l.le.forr = s.fajta === PEZSGO ? Math.max(0.75, forro) : forro; l.le.izzas = 0.75 * forro * (0.85 + 0.15 * Math.sin(utem));
        // A gömb közepe elfordulva is a helyén: onnan mérve áll vízszintesen a szint.
        hely.set(0, GOMB * pulz, 0).applyEuler(l.node.rotation).add(l.node.position);
        l.le.allit(hely.x, hely.y + (SZINT - GOMB) * pulz, hely.z, l.lotty.x.x, l.lotty.z.x, pulz, time);
        if (repul) {
          const k = clamp01(s.t / ROPUL);
          l.gyuru.scale.setScalar(2.4 - 1.4 * smooth(k)); (l.gyuru.material as MeshBasicMaterial).opacity = 0.25 + 0.5 * k;
          l.hullam.visible = false;
        } else {
          l.gyuru.scale.setScalar(1 + 0.05 * Math.sin(utem)); (l.gyuru.material as MeshBasicMaterial).opacity = 0.85;
          const h = utem / 6.283 % 1;
          l.hullam.scale.setScalar(1.3 + 1.1 * h); (l.hullam.material as MeshBasicMaterial).opacity = 0.6 * (1 - h);
        }
        l.gyuru.position.set(p.x, 0.03, p.z); l.hullam.position.set(p.x, 0.028, p.z);
        if (!repul && Math.random() < dt * (3 + 14 * forro)) particles.burst(l.feny.position.x, l.feny.position.y, l.feny.position.z, 1, '#ffc65a', 3);
      });

      const fust = fustol <= 0;
      if (fust) fustol = 0.11;
      const legjobb = Math.min(...s.korom.filter((k) => k >= 0));
      for (let i = 0; i < poses.length; i++) {
        const p = poses[i], f = figures[i], k = korom[i], n = s.korom[i], ved = s.ved[i] ?? 0;
        k.most += ((KOROM[Math.max(0, Math.min(5, n))] ?? 0) - k.most) * Math.min(1, dt * 9);
        k.anyag.opacity = k.most;
        // Az első képkockákon átlátszóan is kirajzolódik, hogy a robbanáskor ne akadjon meg.
        for (const o of k.halo) o.visible = p.shown && (k.most > 0.01 || s.phase === 'be');
        bubbles[i].visible = p.shown && n >= 0 && ved > 0;
        // Mielőtt lejár, egyre erősebben remeg.
        bubbles[i].scale.setScalar(1 + (ved < 0.6 ? 0.22 * (0.6 - ved) * Math.sin(time * 34) : 0));
        bubbles[i].position.set(p.x, p.y + 1.05, p.z);
        p.ring = n >= 0;
        if (n < 0) continue;
        p.floor = 0;
        // Frissen robbant: füstölög.
        if (fust && n > 0 && (utana < 2.2 ? s.phase === 'bumm' : Math.random() < 0.05 * n)) particles.puff(p.x, p.z, 0.4, FUST, 5);
        const visz = s.phase === 'megy' && s.lombik.some((l) => l.slot === i), v = Math.hypot(f.vx, f.vz), all = v <= 1.2;
        // Aki áll: fél, ha forró lombik van nála vagy mellette, és nevet, ha épp más robbant föl.
        let kozel = 99;
        if (s.phase === 'megy') for (const l of s.lombik) if (poses[l.slot]) kozel = Math.min(kozel, Math.hypot(poses[l.slot].x - p.x, poses[l.slot].z - p.z));
        let cel: Clip = all ? 'Idle' : 'Run';
        if (s.phase === 'vege') cel = n === legjobb ? 'Win' : 'Sad';
        else if (f.air) cel = 'Fall';
        else if (bumm[i] < 2.4) cel = all ? 'Dizzy' : 'Run';
        else if (visz) cel = all && forro > 0.7 ? 'Fear' : 'Carry';
        else if ((hajszal[i] -= dt) > 0) cel = 'Win';
        else if (all && s.phase === 'bumm' && utana > 0.35) cel = 'Laugh';
        else if (all && s.phase === 'megy' && ved <= 0 && kozel < 4.2 && forro > 0.25) cel = 'Fear';
        else if (all && s.phase === 'be') cel = 'Wave';
        p.clip = kedv.valt(i, cel, dt, 5);
      }
    },
  };
}
