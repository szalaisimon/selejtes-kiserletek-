import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Texture } from 'three';
import { COLORS } from '../../shared/protocol.ts';
import { backdrop, shadowCatcher } from '../diszlet.ts';
import { glow, lcd } from '../premium.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { Clip, Shot, View } from '../view.ts';
import { ertek, HOSSZ, KOROK, OSSZEALL, PASZTA, TARGYAK, ZAJ, type RontgenState, type TargyId } from './state.ts';

/** A képernyő mérete és a helye, és mekkora egy tárgy képe rajta. Ugyanez az art/labor/ujak.py `rontgen` jelenetében. */
const W = 13.4, H = 8, KEP = { y: 7.6, z: -5.18 }, NAGY = 4.7;
/** Két kép között a képernyő csíkká csukódik, aztán újra kinyílik. A csukódás alatt még az előző kép látszik, mp. */
const CSUK = 0.16, NYIT = 0.32;
const JO = '#7dffa0', ROSSZ = '#ff7a68', KEK = '#8feaff', INK = '#10201f';

/**
 * A kitisztulás. Nem elmosás, mert abból a körvonal azonnal kiolvasható lenne. Négy lépés:
 * zaj és egy dereng folt, aztán fénycsík pásztáz, és csak alatta éles a kép, utána a nyomában összeáll, végül a bordák is elhalványulnak.
 * A tárgy árulkodó részletét végig köd takarja, és csak az összeállás közben tűnik elő.
 */
const xray = () => new ShaderMaterial({
  uniforms: {
    test: { value: null }, borda: { value: null }, a: { value: null }, b: { value: null }, t: { value: 0 }, ora: { value: 0 }, ket: { value: 0 }, kesz: { value: 0 }, be: { value: 1 }, res: { value: 1 },
    ha: { value: new Vector4() }, hb: { value: new Vector4() }, ja: { value: new Vector3() }, jb: { value: new Vector3() }, meret: { value: new Vector2(W, H) },
  },
  vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform sampler2D test, borda, a, b; uniform float t, ora, ket, kesz, be, res; uniform vec4 ha, hb; uniform vec3 ja, jb; uniform vec2 meret; varying vec2 u;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    // hely: a tárgy közepe a képernyőn, az elforgatás szinusza és koszinusza.
    vec2 be_(vec2 p, vec4 g) { p -= g.xy; return vec2(p.x * g.w + p.y * g.z, p.y * g.w - p.x * g.z) / ${NAGY.toFixed(1)} + .5; }
    float eles(sampler2D k, vec2 q) { float v = texture2D(k, clamp(q, 0., 1.)).r; return v * step(0., q.x) * step(0., q.y) * step(q.x, 1.) * step(q.y, 1.); }
    float egy(sampler2D k, vec2 q, float lod) {
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 0.;
      return textureLod(k, q, lod).r;
    }
    float puha(sampler2D k, vec2 q) {
      float s = 0.;
      for (int i = 0; i < 8; i++) { float w = float(i) * .7854; s += egy(k, q + vec2(cos(w), sin(w)) * .1, 5.) + egy(k, q + vec2(cos(w), sin(w)) * .2, 5.); }
      return s / 16.;
    }
    void main() {
      vec2 p = (u - .5) * meret;
      float zaj = h(floor(p * 24.) + floor(ora * 24.)), lassu = n(p * 2.2 + vec2(ora * .35, -ora * .2)) * .6 + n(p * 5.1 - ora * .4) * .4;
      float p1 = smoothstep(0., ${ZAJ.toFixed(1)}, t), ossze = smoothstep(${PASZTA.toFixed(1)}, ${OSSZEALL.toFixed(1)}, t), tiszta = smoothstep(${OSSZEALL.toFixed(1)}, ${(HOSSZ - 0.8).toFixed(1)}, t);
      ossze = max(ossze, kesz); tiszta = max(tiszta, kesz);
      // A fénycsík oda-vissza jár a hason, 1,5 mp alatt ér át.
      float menet = max(0., t - ${ZAJ.toFixed(1)}) / 1.5, ut = 1. - abs(mod(menet, 2.) - 1.), y = mix(2.9, -3.4, ut), jar = step(${ZAJ.toFixed(1)}, t) * (1. - tiszta);
      float csik = exp(-pow((p.y - y) / .42, 2.)) * jar;
      // Az összeállás foltokban halad, nem egyszerre mindenhol.
      float nyom = smoothstep(.0, .22, ossze * 1.14 - lassu * .9 - .1);
      float lat = max(tiszta, clamp(csik * .95 + nyom, 0., 1.));
      vec2 qa = be_(p, ha), qb = be_(p, hb);
      float ma = 1. - smoothstep(ja.z * .75, ja.z * 1.25, distance(qa, ja.xy)), mb = 1. - smoothstep(jb.z * .75, jb.z * 1.25, distance(qb, jb.xy));
      float felold = smoothstep(.45, .95, ossze);
      float ka = eles(a, qa) * mix(1., mix(.0, 1., felold), ma), kb = ket > .5 ? eles(b, qb) * mix(1., mix(.0, 1., felold), mb) : 0.;
      float kod = (ma * step(.001, puha(a, qa)) + (ket > .5 ? mb * step(.001, puha(b, qb)) : 0.)) * (1. - felold) * (.35 + .4 * lassu) * lat;
      float folt = (puha(a, qa) + (ket > .5 ? puha(b, qb) : 0.)) * (.35 + .5 * lassu);
      float targy = mix(folt * (.35 + .5 * p1), (ka + kb) * 1.05, lat) + kod * .5;
      float bord = texture2D(borda, u).r * mix(1., .1, tiszta) * mix(.35, 1., p1);
      float hang = texture2D(test, u).r * mix(.4, .75, p1) * mix(1., .7, tiszta) + bord * .8;
      float f = hang * .75 + targy * mix(.9, 1.2, tiszta);
      f = mix(f, zaj, mix(.55, .13, p1) * (1. - ossze * .75) * (1. - tiszta * .6));
      f += csik * .16 + exp(-pow((p.y - y) / .05, 2.)) * jar * .75;
      f *= .94 + .06 * sin(u.y * 640.);
      f *= smoothstep(0., .06, u.x) * smoothstep(0., .06, u.y) * smoothstep(0., .06, 1. - u.x) * smoothstep(0., .06, 1. - u.y) * be;
      // A résen kívül sötét, a szélén fénycsík fut.
      float tav = abs(u.y - .5) - res * .5; f = f * (1. - smoothstep(-.012, 0., tav - .02 * step(.999, res))) + step(res, .998) * exp(-pow(tav / .012, 2.)) * smoothstep(0., .3, u.x * (1. - u.x) * 2.);
      vec3 c = mix(vec3(.004, .022, .045), vec3(.05, .36, .6), smoothstep(0., .5, f)); c = mix(c, vec3(.75, .97, 1.), smoothstep(.42, 1.15, f));
      // A megfejtésnél a tárgy zölden izzik fel.
      float k = ka + kb; c = mix(c, vec3(.12, .75, .32) * (.25 + 1.5 * k) + vec3(.7) * smoothstep(.6, 1., k), kesz * smoothstep(.03, .2, k) * (1. - smoothstep(-.012, 0., tav)));
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});

async function kepek(): Promise<Record<string, Texture>> {
  const ids = [...Object.keys(TARGYAK), 'test', 'bordak'], l = new TextureLoader();
  return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await l.loadAsync(`/premium/rtg-${id}.webp`)] as const)));
}
/** Cédula a fejek fölött: tippelt-e már, a végén pedig hogy mit és mennyiért. */
function cedula() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new CanvasTexture(c);
  c.width = 384; c.height = 128; map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, toneMapped: false, depthTest: false })); sprite.renderOrder = 9;
  let key = '';
  return { sprite, draw(szoveg: string, hat: string, tinta: string) {
    if (key === szoveg + hat) return;
    key = szoveg + hat; g.clearRect(0, 0, 384, 128);
    g.fillStyle = INK; g.beginPath(); g.roundRect(2, 14, 380, 100, 34); g.fill(); g.fillStyle = hat; g.beginPath(); g.roundRect(10, 22, 364, 84, 27); g.fill();
    g.fillStyle = tinta; g.font = '900 68px Tabla, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(szoveg, 192, 68, 340); map.needsUpdate = true;
  } };
}

export async function loadRontgen(): Promise<View<RontgenState>> {
  const root = new Group(), shot: Shot = { x: 0, y: 6.3, z: -1, width: 32, height: 18, pitch: 7, fov: 24, tavol: 1 };
  const [back, kep] = await Promise.all([backdrop('rontgen', shot, 'premium'), kepek()]);
  const anyag = xray(), u = anyag.uniforms, film = new Mesh(new PlaneGeometry(W, H), anyag);
  film.position.set(0, KEP.y, KEP.z);
  u.test.value = kep.test; u.borda.value = kep.bordak; u.a.value = u.b.value = kep.villa;
  root.add(back, shadowCatcher(26, 5, 0, 0.05, 1.1, 0.42), film);
  const lapok = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => lcd(root, 5, 2.5, sx * 11.6, KEP.y + sy * 2.1 + 0.4, -5.35, 0));
  // Fent hátralévő idő és a tipp mostani értéke, a képernyő aljára írva.
  const allas = lcd(root, 12.6, 0.95, 0, KEP.y + H / 2 - 0.62, KEP.z + 0.03, 0);
  const jelek = COLORS.map(() => { const j = cedula(); j.sprite.visible = false; root.add(j.sprite); return j; });
  const siker = COLORS.map((c) => { const h = glow(root, c, 4.5); h.visible = false; return h; });
  let kesz = 0, kor = -1, t = 0, pukk = COLORS.map(() => 0), regi: RontgenState | null = null;
  const fordul = COLORS.map(() => 0), felirat = COLORS.map(() => '');
  const hely = (id: TargyId, fok: number, x: number, y: number, h: Vector4, j: Vector3) => { const r = fok * Math.PI / 180, [a, b, c] = TARGYAK[id].jel; h.set(x, y, Math.sin(r), Math.cos(r)); j.set(a, b, c); };
  return {
    root, shot, premium: true, shadows: true, background: '#dcefe9',
    reset() { kor = -1; regi = null; kesz = 0; t = 0; pukk = COLORS.map(() => 0); },
    handle(e) { if (e.type === 'cue' && e.slot >= 0) pukk[e.slot] = 1; },
    update(s, { poses, time, dt, particles }) {
      const mutat = s.phase === 'valasz', kerdes = s.phase === 'kerdes', ketto = s.targyak.length > 1;
      // Az új kör elején még az előző kép és az előző válaszok látszanak, amíg a képernyő becsukódik.
      const keszul = s.phase === 'keszul', csuk = keszul && regi && s.t < CSUK ? regi : null, nyilas = !keszul ? 1 : csuk ? 1 - smooth(s.t / CSUK) : smooth((s.t - (regi ? CSUK : 0)) / NYIT);
      if (mutat) regi = s;
      if (s.kor !== kor && !csuk) {
        kor = s.kor; t = 0; kesz = 0;
        u.a.value = kep[s.targyak[0]]; hely(s.targyak[0], s.fok[0], ketto ? -1.35 : 0, -0.5, u.ha.value, u.ja.value);
        if (ketto) { u.b.value = kep[s.targyak[1]]; hely(s.targyak[1], s.fok[1], 1.35, -0.5, u.hb.value, u.jb.value); }
        u.ket.value = ketto ? 1 : 0;
      }
      // A kép két állapot között is folyamatosan tisztul.
      if (kerdes) { t += dt; t += (s.t - t) * Math.min(1, dt * 10); } else if (keszul && !csuk) t = 0;
      if (!csuk) kesz += ((mutat ? 1 : 0) - kesz) * (1 - Math.exp(-6 * dt));
      u.t.value = t; u.ora.value = time; u.kesz.value = kesz; u.be.value = keszul && !csuk ? 0.45 + 0.4 * smooth(s.t) + 0.05 * Math.sin(time * 9) * clamp01(1 - s.t) : 1; u.res.value = nyilas;

      const maradt = Math.max(0, Math.ceil(HOSSZ - s.t)), pont = ertek(s.t) * s.targyak.length;
      allas.draw([s.kor, s.phase, maradt, pont].join(), (c, w, h) => {
        const ir = (sz: string, x: number, color: string, align: CanvasTextAlign) => { c.font = `900 ${h * 0.74}px Tabla, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.lineWidth = 9; c.strokeStyle = 'rgba(3,16,26,.85)'; c.lineJoin = 'round'; c.strokeText(sz, x, h / 2); c.fillStyle = color; c.fillText(sz, x, h / 2); };
        ir(`${s.kor + 1}/${KOROK}`, 20, KEK, 'left');
        if (kerdes) { ir(`A JÓ TIPP MOST ${pont} PONT`, w / 2, pont > 2 * s.targyak.length ? JO : '#ffe07a', 'center'); ir(`${maradt} mp`, w - 20, maradt <= 3 ? ROSSZ : KEK, 'right'); }
        else if (mutat) ir('EZT NYELTE LE!', w / 2, JO, 'center');
        else ir(ketto ? 'KETTŐT NYELT LE, DUPLA PONTÉRT!' : 'MIT NYELT LE?', w / 2, '#f2fdff', 'center');
      });
      s.valaszok.forEach((_, n) => {
        // A táblák egymás után fordulnak át: a régi felirat összecsukódik, az új kinyílik.
        const ota = keszul ? s.t - 0.05 * n : 9, elozo = keszul && regi && ota < 0.13 ? regi : null, forras = elozo ?? s, id = forras.valaszok[n], valasz = mutat || !!elozo;
        const jo = valasz && forras.targyak.includes(id), rossz = valasz && !jo, mind = forras.tippek.flatMap((x, i) => (x.includes(n) ? [i] : []));
        const b = clamp01((ota - (regi ? 0.13 : 0)) / 0.22), pop = mutat && jo ? 0.09 * Math.sin(Math.PI * clamp01(s.t / 0.3)) : 0;
        lapok[n].mesh.scale.set(1 + pop, Math.max(0.001, elozo ? 1 - smooth(ota / 0.13) : smooth(b) + 0.12 * Math.sin(Math.PI * b) * b) + pop, 1);
        lapok[n].draw([id, forras.phase, mind.join('')].join(), (c, w, h) => {
          if (jo) { c.fillStyle = '#1f7a45'; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 22); c.fill(); }
          c.globalAlpha = rossz ? 0.35 : 1;
          c.fillStyle = jo ? '#ffffff' : KEK; c.textAlign = 'center'; c.textBaseline = 'middle';
          let px = h * 0.46; c.font = `900 ${px}px Tabla, sans-serif`; const sz = c.measureText(TARGYAK[id].nev).width; if (sz > w * 0.88) { px *= w * 0.88 / sz; c.font = `900 ${px}px Tabla, sans-serif`; }
          c.fillText(TARGYAK[id].nev, w / 2, valasz && mind.length ? h * 0.38 : h * 0.52);
          c.globalAlpha = 1;
          // Kik tippelték: színes pöttyök.
          if (valasz) mind.forEach((i, k) => { c.fillStyle = COLORS[i]; c.beginPath(); c.arc(w / 2 + (k - (mind.length - 1) / 2) * 50, h * 0.76, 19, 0, 7); c.fill(); });
        });
      });

      poses.forEach((p, i) => {
        const j = jelek[i], db = s.tippek[i].length, jo = s.kapott[i] > 0;
        pukk[i] = Math.max(0, pukk[i] - dt * 3);
        siker[i].visible = p.shown && mutat && jo;
        j.sprite.visible = p.shown && (mutat || db > 0);
        p.ring = true; p.floor = 0.05;
        if (!p.shown) return;
        p.node.position.y += 0.05; p.node.scale.multiplyScalar(1.12);
        siker[i].position.set(p.x, 1.4, -0.9);
        j.sprite.position.set(p.x, 3.5 + (mutat && jo ? 0.15 * Math.abs(Math.sin(time * 6)) : 0), 0.4);
        const k = 1 + 0.35 * pukk[i]; j.sprite.scale.set(2.9 * k, 0.97 * k, 1);
        if (mutat) { if (jo) j.draw(`+${s.kapott[i]}`, JO, INK); else j.draw(db ? 'NEM!' : 'LEMARADT', ROSSZ, INK); } else if (db) j.draw(db < s.targyak.length ? 'MÉG EGY!' : 'TIPPELT', COLORS[i], INK);
        // Ha a cédulán más szöveg jelenik meg, egyet pattan.
        const szoveg = mutat ? (jo ? '+' : '-') : String(db); if (felirat[i] !== szoveg) { felirat[i] = szoveg; if (mutat) pukk[i] = 0.8; }
        const clip: Clip = mutat ? (jo ? 'Win' : i % 2 ? 'Sad' : 'Laugh') : db >= s.targyak.length ? (i % 2 ? 'Wave' : 'Idle') : kerdes && s.t > OSSZEALL ? 'Fear' : 'Idle';
        p.clip = mutat && !jo ? 'Sad' : clip;
        if (mutat && jo && s.t < 0.3 && Math.random() < dt * 40) particles.burst(p.x, 2.6, 0.4, 5, COLORS[i], 5);
        // Gondolkodás közben hátra, a képernyőre sandítanak.
        fordul[i] += ((kerdes && !db && Math.sin(time * 0.9 + i * 1.7) > 0.2 ? 2.5 * (i % 2 ? 1 : -1) : 0) - fordul[i]) * (1 - Math.exp(-9 * dt)); p.node.rotation.y = fordul[i];
      });
    },
  };
}
