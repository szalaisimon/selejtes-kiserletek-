import { BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, CanvasTexture, BufferAttribute, Color, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { glow, lcd, occluder } from '../premium.ts';
import type { Clip, Shot, View } from '../view.ts';
import { ARANY, DARABOK, FEL, HOSSZ, LOG, MERCE, ROVAS, VASTAG, type CsontdaruState } from './state.ts';

/** A sín alja, idáig ér fel a kötél, és ennél feljebb nem nőhet a képen egyik torony sem: onnan a műtőasztal alá süllyed az alja. */
const SIN = 13.5, PLAFON = 9.2, SOK = 60, INK = '#10201f';
const m4 = new Matrix4(), q = new Quaternion(), v = new Vector3(), one = new Vector3(1, 1, 1), Z = new Vector3(0, 0, 1);

/** Rajzfilmes combcsont: két bütyök mindkét végén, a közepe karcsú. */
function csont(): BufferGeometry {
  const r = VASTAG * 0.56, ball = (x: number, z: number) => new SphereGeometry(r, 16, 12).translate(x, 0, z);
  return mergeGeometries([new CapsuleGeometry(VASTAG * 0.42, 2 * FEL - 1, 6, 16).rotateZ(Math.PI / 2), ...[-1, 1].flatMap((k) => [ball(k * (FEL - 0.26), 0.24), ball(k * (FEL - 0.26), -0.24)])].map((g) => g.index ? g.toNonIndexed() : g))!;
}
const fest = (g: BufferGeometry, color: string): BufferGeometry => {
  const uj = g.index ? g.toNonIndexed() : g, n = uj.getAttribute('position').count, c = new Color(color), t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(t, i * 3);
  uj.setAttribute('color', new BufferAttribute(t, 3)); uj.deleteAttribute('uv');
  return uj;
};
/** A daru többi darabja. Mind ugyanolyan széles és vastag, mint a combcsont, csak a rajza más. */
function darabok(): BufferGeometry[] {
  const V = VASTAG / 2, E = '#fff3d6', doboz = (w: number, h: number, d: number, r: number, x = 0, y = 0, z = 0) => new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z);
  const comb = fest(csont(), E);
  const gerinc = mergeGeometries([fest(new CapsuleGeometry(0.1, 2, 4, 10).rotateZ(Math.PI / 2), '#e6cfa4'), ...[-2, -1, 0, 1, 2].flatMap((k) => [fest(doboz(0.32, 2 * V * 0.94, 0.72, 0.09, k * 0.46), E), fest(new CapsuleGeometry(0.07, 0.3, 4, 8).rotateX(Math.PI / 2.6).translate(k * 0.46, 0.05, 0.5), E)])])!;
  const fogsor = mergeGeometries([-1, 1].flatMap((s) => [fest(doboz(2.2, 0.19, 0.9, 0.09, 0, s * 0.17), '#ff9fae'), ...Array.from({ length: 8 }, (_, i) => fest(doboz(0.22, 0.19, 0.2, 0.05, (i - 3.5) * 0.255, s * 0.07, 0.42), '#ffffff'))]))!;
  const szalka = mergeGeometries([fest(new CapsuleGeometry(0.075, 1.7, 4, 10).rotateZ(Math.PI / 2), E), fest(new SphereGeometry(0.31, 18, 12).scale(1.1, 0.82, 0.9).translate(0.86, 0, 0), E), fest(new SphereGeometry(0.075, 10, 8).translate(0.94, 0.06, 0.26), '#10201f'),
    ...[-0.55, -0.27, 0.01, 0.29].flatMap((x) => [-1, 1].map((s) => fest(new CapsuleGeometry(0.05, 0.3, 4, 8).rotateZ(s * 0.5).translate(x - 0.06, s * 0.13, 0.05), E))), ...[-1, 1].map((s) => fest(new CapsuleGeometry(0.085, 0.36, 4, 8).rotateZ(s * 0.85).translate(-0.98, s * 0.12, 0), E))])!;
  return [comb, gerinc, fogsor, szalka, fest(csont(), '#ffc93d')];
}
/** Mérce a falon: szaggatott vonal és egy cédula, hogy mi ilyen magas. */
function merce(szint: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new CanvasTexture(c);
  c.width = 2048; c.height = 80; map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(37, 1.445), new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
  let elozo: boolean | null = null;
  return { mesh, fest(megvan: boolean) {
    if (megvan === elozo) return;
    elozo = megvan; g.clearRect(0, 0, 2048, 80);
    g.strokeStyle = megvan ? '#35b56a' : '#8fa3b8'; g.globalAlpha = megvan ? 0.95 : 0.6; g.lineWidth = 6; g.setLineDash([26, 20]); g.beginPath(); g.moveTo(0, 40); g.lineTo(2048, 40); g.stroke(); g.globalAlpha = 1;
    const felirat = `${(szint + 1) * 5}  ${MERCE[szint]}`; g.font = '900 50px Tabla, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(felirat).width + 44, x = 1690;
    g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, 4, w, 72, 20); g.fill(); g.fillStyle = megvan ? '#7dffa0' : '#e8f2f6'; g.fillText(felirat, x, 43); map.needsUpdate = true;
  } };
}
function tabla() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new CanvasTexture(c);
  c.width = 256; c.height = 160; map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, toneMapped: false, depthTest: false })); sprite.renderOrder = 8;
  let key = '';
  return { sprite, draw(szam: number, sor: number, rovas: number, color: string) {
    const k = `${szam}.${sor}.${rovas}`; if (k === key) return; key = k;
    g.clearRect(0, 0, 256, 160); g.fillStyle = INK; g.beginPath(); g.roundRect(38, 6, 180, 104, 30); g.fill(); g.fillStyle = color; g.beginPath(); g.roundRect(46, 14, 164, 88, 24); g.fill();
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 88px Tabla, sans-serif'; g.fillText(String(szam), 128, 62, 150);
    if (sor > 1) { g.fillStyle = INK; g.beginPath(); g.roundRect(24, 100, 208, 56, 20); g.fill(); g.fillStyle = '#7dffa0'; g.font = '900 44px Tabla, sans-serif'; g.fillText(`PONTOS ×${sor}`, 128, 130, 190); }
    // Rovások: a harmadiknál az egész torony összedől.
    else if (rovas) {
      g.fillStyle = INK; g.beginPath(); g.roundRect(44, 100, 168, 56, 20); g.fill();
      g.lineWidth = 9; g.lineCap = 'round';
      for (let n = 0; n < ROVAS; n++) { const x = 128 + (n - (ROVAS - 1) / 2) * 50; g.strokeStyle = n < rovas ? '#ff5a48' : '#ffffff3a'; g.beginPath(); g.moveTo(x - 12, 116); g.lineTo(x + 12, 140); g.moveTo(x + 12, 116); g.lineTo(x - 12, 140); g.stroke(); }
    }
    map.needsUpdate = true;
  } };
}

/** Hat torony egy hosszú műtőasztalon. A csontok egyetlen közös rajzolásból jönnek, a dőlés és a billegés magasságonként hajlítja a tornyot. */
export async function loadCsontdaru(): Promise<View<CsontdaruState>> {
  const root = new Group(), shot: Shot = { x: 0, y: 7.2, z: 0, width: 35, height: 19.69, pitch: 7, fov: 22, tavol: 1 };
  root.add(await backdrop('csontdaru', shot, 'premium'), shadowCatcher(36, 6.2, 0, 0, 0, 0.4));
  occluder(root, 36, 3, 6.2, 0, -1.5, 0);
  const ivory = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), steel = new MeshStandardMaterial({ color: '#dfe8ec', roughness: 0.3, metalness: 0.55 }), white = new MeshStandardMaterial({ color: '#f4f8f9', roughness: 0.3 });
  const halom = darabok().map((g) => { const m = new InstancedMesh(g, ivory, SOK * 6); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; root.add(m); return m; });
  await document.fonts.load('900 50px Tabla', MERCE.join(''));
  const mercek = MERCE.map((_, i) => { const m = merce(i); m.fest(false); m.mesh.position.z = -7.4; root.add(m.mesh); return m; });
  const kotel = new CylinderGeometry(0.045, 0.045, 1, 8), kocsiG = new RoundedBoxGeometry(1.3, 0.55, 1.1, 3, 0.14), kerekG = new CylinderGeometry(0.2, 0.2, 1.2, 18).rotateX(Math.PI / 2), pofaG = new BoxGeometry(0.14, 0.62, 0.7), gyuruG = new TorusGeometry(1.75, 0.13, 10, 48).rotateX(Math.PI / 2), aknaG = new CylinderGeometry(1.7, 1.7, 0.06, 48);
  const allas = COLORS.map((color) => {
    const node = new Group(), festek = new MeshStandardMaterial({ color, roughness: 0.32 });
    const kocsi = new Group(), test = new Mesh(kocsiG, festek), k1 = new Mesh(kerekG, steel), k2 = new Mesh(kerekG, steel);
    k1.position.set(-0.4, 0.3, 0); k2.position.set(0.4, 0.3, 0); kocsi.add(test, k1, k2);
    const drot = new Mesh(kotel, steel), fogo = new Group(), fej = new Mesh(new RoundedBoxGeometry(1.15, 0.34, 0.75, 3, 0.1), festek), pofak = [-1, 1].map((k) => { const m = new Mesh(pofaG, steel); m.position.set(k * 0.5, -0.38, 0); fogo.add(m); return m; });
    fogo.add(fej);
    const gyuru = new Mesh(gyuruG, festek), akna = new Mesh(aknaG, white); gyuru.position.y = 0.08; akna.position.y = 0.05; gyuru.scale.z = akna.scale.z = 0.62;
    const jel = tabla(), feny = glow(root, '#7dffa0', 3.4); feny.visible = false;
    for (const m of [test, fej, gyuru, ...pofak]) m.castShadow = true;
    node.add(kocsi, drot, fogo, gyuru, akna); root.add(node, jel.sprite);
    return { node, kocsi, drot, fogo, pofak, jel, feny, x: 0, sull: 0, db: 0, melle: 0, ledolt: 0, romba: 0, sor: 0, nyit: 0, zutty: 0, orom: 0, banat: 0, daru: 0, mag: 0, mi: 0 };
  });
  // A lepotyogó csontok: ledőléskor három, mellé ejtve egy.
  const hullo = Array.from({ length: 24 }, () => ({ p: new Vector3(), v: new Vector3(), a: 0, w: 0, el: 0, mi: 0 })); let kov = 0;
  const dob = (x: number, y: number, vx: number, mi = 0) => { const h = hullo[kov++ % hullo.length]; h.p.set(x, y, 0.2); h.v.set(vx, 3 + Math.random() * 2, 2.5 + Math.random() * 2); h.a = 0; h.mi = mi; h.w = (Math.random() * 6 + 4) * (vx > 0 ? -1 : 1); h.el = 1.6; };
  // A falióra helyén a hátralévő idő, a kerületén fogyó ívvel.
  const ora = lcd(root, 3.3, 3.3, 0, 10.6, -7.7, 0);
  let sullyed = 0;
  return {
    root, shot, premium: true, shadows: true, background: '#e6e2f6',
    reset() { sullyed = 0; for (const a of allas) Object.assign(a, { sull: 0, db: 0, melle: 0, ledolt: 0, romba: 0, sor: 0, nyit: 0, zutty: 0, orom: 0, banat: 0, mag: 0 }); for (const h of hullo) h.el = 0; },
    update(s, { poses, time, dt, particles }) {
      const magas = Math.max(1, ...s.tornyok.map((t) => t?.csont.length ?? 0)), top = magas * VASTAG;
      // Mindenki együtt süllyed, így látszik, ki áll jobban. Csak a nagyon lemaradt torony marad fent legalább két csonttal.
      sullyed += (Math.max(0, top - PLAFON) - sullyed) * (1 - Math.exp(-3 * dt));
      const maradt = Math.max(0, Math.ceil(HOSSZ - s.t));
      ora.draw(String(maradt), (c, w) => {
        const o = w / 2, szin = maradt <= 10 ? '#ff5a48' : '#2f8fc4';
        c.fillStyle = '#fbfdfe'; c.beginPath(); c.arc(o, o, o * 0.9, 0, 7); c.fill();
        c.lineWidth = o * 0.16; c.lineCap = 'round'; c.strokeStyle = szin; c.beginPath(); c.arc(o, o, o * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, maradt / HOSSZ)); c.stroke();
        c.fillStyle = INK; c.font = `900 ${o * 0.95}px Tabla, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(maradt), o, o * 1.05);
      });
      // A fal mércéje a tornyokkal együtt süllyed, és kizöldül, ha valaki elérte.
      mercek.forEach((m, k) => { const y = (k + 1) * 5 * VASTAG - sullyed; m.mesh.visible = y > 0.9 && y < 12.6; m.mesh.position.y = y + 0.5; m.fest(magas - 1 >= (k + 1) * 5); });
      const n = DARABOK.map(() => 0);
      const rak = (x: number, y: number, z: number, a: number, mi = 0) => { if (n[mi] < SOK * 6) halom[mi].setMatrixAt(n[mi]++, m4.compose(v.set(x, y, z), q.setFromAxisAngle(Z, a), one)); };
      s.tornyok.forEach((w, i) => {
        const a = allas[i], p = poses[i], be = !!w && p.shown;
        a.node.visible = a.jel.sprite.visible = be; a.feny.visible = false; p.ring = false; p.floor = 0;
        if (!be || !w) return;
        a.x = w.x; a.node.position.x = w.x;
        const db = w.csont.length, sajat = Math.min(sullyed, Math.max(0, (db - 2) * VASTAG)); a.sull += (sajat - a.sull) * (1 - Math.exp(-9 * dt));
        a.daru += (w.daru - a.daru) * Math.min(1, dt * 30);
        a.mag += (db * VASTAG - a.mag) * (1 - Math.exp(-8 * dt));
        a.zutty = Math.max(0, a.zutty - dt * 5); a.nyit = Math.max(0, a.nyit - dt * 2.4); a.orom -= dt; a.banat -= dt;
        const y = (k: number) => (k + 0.5) * VASTAG - a.sull, remeg = w.rovas === ROVAS - 1 && !s.vege ? 0.05 * Math.sin(time * 34) : 0, hajol = (k: number) => (w.billeg + remeg) * (db > 1 ? (k / (db - 1)) ** 1.4 : 0);
        if (db > a.db && a.db) { a.zutty = 1; particles.dust(w.x + w.csont[db - 1], y(db - 1) - 0.3, 0.7, 4, 2.4); }
        if (w.sor > a.sor) { a.orom = 0.8; particles.burst(w.x + w.csont[db - 1], y(db - 1), 0.8, 9, '#7dffa0', 4.5); }
        if (w.melle > a.melle) { const o = a.daru; dob(w.x + o, y(db - 1), Math.sign(o - w.csont[db - 1]) * 3, a.mi); a.banat = 0.9; }
        if (w.ledolt > a.ledolt) { const d = Math.sign(w.csont[db - 1]) || 1; for (let k = 0; k < 3; k++) dob(w.x + d * 1.1, y(db + k), d * (2.5 + k)); a.banat = 1.6; particles.burst(w.x + d, y(db), 0.8, 14, '#ffffff', 6); }
        // Az egész torony szétszóródik: legfeljebb tíz csont repül, egyenletesen a magasságából.
        if (w.romba > a.romba) { const volt = Math.max(1, a.db - 1), sok = Math.min(10, volt); for (let k = 0; k < sok; k++) dob(w.x, y(1 + Math.floor(k * volt / sok)), (k % 2 ? 1 : -1) * (2 + Math.random() * 3)); a.banat = 2.2; particles.burst(w.x, y(Math.min(volt, 8) / 2), 0.8, 22, '#ff5a48', 7); }
        a.db = db; a.sor = w.sor; a.romba = w.romba; a.melle = w.melle; a.ledolt = w.ledolt;
        for (let k = 0; k < db; k++) {
          const yy = y(k); if (yy < -VASTAG) continue;
          const nyom = k >= db - 3 ? a.zutty * 0.05 * (k - db + 4) : 0;
          rak(w.x + w.csont[k] + hajol(k), yy - nyom, 0, -hajol(k) * 0.12 + (k % 2 ? 0.012 : -0.012), w.fajta[k]);
        }
        // A daru: a kocsi a sínen jár, a fogó a lengés irányába dől.
        const fogoY = Math.min(SIN - 1.5, a.mag - a.sull + LOG + 0.35), x = a.daru, dol = Math.max(-0.22, Math.min(0.22, (w.daru - a.daru) * 1.2));
        a.kocsi.position.set(x, SIN + 0.15, 0); a.drot.position.set(x, (SIN + fogoY) / 2, 0); a.drot.scale.y = Math.max(0.1, SIN - fogoY); a.fogo.position.set(x, fogoY, 0); a.fogo.rotation.z = dol;
        if (w.esik) { a.nyit = 1; const k = Math.min(1, w.esik.k); rak(w.x + w.esik.x, fogoY - 0.62 + (y(db) - fogoY + 0.62) * k * k, 0, 0, w.jon); }
        a.mi = w.jon;
        const van = !w.esik && !s.vege && a.nyit < 0.55; // Új csont a fogóban.
        if (van) rak(w.x + x, fogoY - 0.62, 0, dol, w.jon);
        if (van && w.jon === ARANY) { a.feny.visible = true; a.feny.position.set(w.x + x, fogoY - 0.62, -0.5); a.feny.material.color.set('#ffd257'); a.feny.material.opacity = 0.7 + 0.25 * Math.sin(time * 9); }
        a.pofak.forEach((m, k) => { const d = k ? 1 : -1; m.position.x = d * (0.5 + 0.25 * a.nyit); m.rotation.z = d * 0.5 * a.nyit; });
        a.jel.draw(db - 1, w.sor, w.rovas, COLORS[i]);
        const nagy = s.vege && db === magas ? 1.35 + 0.1 * Math.sin(time * 8) : 1 + 0.25 * a.zutty;
        a.jel.sprite.scale.set(2.5 * nagy, 1.56 * nagy, 1);
        a.jel.sprite.position.set(w.x + 1.35, 1.15, 2.6);
        if (a.orom > 0) { a.feny.visible = true; a.feny.material.color.set('#7dffa0'); a.feny.position.set(w.x + w.csont[db - 1] + w.billeg, y(db - 1), -0.6); a.feny.material.opacity = Math.max(0, a.orom); }
        // Dőlés előtt a gazdája már fél.
        const cel: Clip = s.vege ? (db === magas ? 'Win' : 'Sad') : a.banat > 0 ? (a.banat > 0.8 ? 'Dizzy' : 'Sad') : a.orom > 0 ? 'Win' : Math.abs(w.csont[db - 1]) > 0.95 || w.rovas === ROVAS - 1 ? 'Fear' : 'Idle';
        p.clip = cel; p.node.scale.multiplyScalar(0.8);
      });
      for (const h of hullo) {
        if (h.el <= 0) continue;
        h.el -= dt; h.v.y -= 26 * dt; h.p.addScaledVector(h.v, dt); h.a += h.w * dt;
        if (h.p.y < VASTAG / 2 && h.p.z < 3) { h.p.y = VASTAG / 2; h.v.y = Math.abs(h.v.y) * 0.4; h.w *= 0.6; }
        rak(h.p.x, h.p.y, h.p.z, h.a, h.mi);
      }
      halom.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
    },
  };
}
