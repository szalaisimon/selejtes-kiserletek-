import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector4, type Object3D } from 'three';
import { zsele } from '../../formak.ts';

/** Hullámzás: lassú, nagy, egymásba hajló halmok. A csúcsok és a képpontok ugyanebből számolnak. */
const HULLAM = /* glsl */`
  uniform float ido;
  float hullam(vec2 p) {
    vec2 w = p + 0.9 * vec2(sin(p.y * 0.55 + ido * 0.35), sin(p.x * 0.48 - ido * 0.3));
    return (sin(w.x * 0.85 + ido * 0.55) + sin(w.y * 1.05 - ido * 0.45) + 0.42 * sin((w.x + w.y) * 1.2 + ido * 0.8) + 0.48 * sin((w.x - w.y) * 1.35 - ido * 0.9)) / 2.9;
  }`;

/**
 * Vastag, kocsonyás sav: nagy, fényes halmok, a mélyében úszó buborékokkal, a falnál sekély, világos szegéllyel, a felszínén habbal és pukkanó buborékokkal.
 * Fényforrás és vetett árnyék nélkül is ugyanígy néz ki, a fölötte lógó lapok árnyékát maga számolja ki. Négy rajzolási hívás az egész.
 * `w`, `d`: a medence belső mérete, `r`: a sarkának sugara. A hullám legfeljebb 0,05 magas, így a szintje a szabályéval egyezik.
 */
export function kocsonya(root: Object3D, w: number, d: number, r = 1.4, szinek = { sav: '#cbe8a2', mely: '#99cb7c', hab: '#f0f9d6' }) {
  const lapok = [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)];
  const m = new ShaderMaterial({
    uniforms: {
      ido: { value: 0 }, sav: { value: new Color(szinek.sav) }, mely: { value: new Color(szinek.mely) }, hab: { value: new Color(szinek.hab) },
      fel: { value: new Vector4(w / 2, d / 2, r, 0) }, lap: { value: lapok }, lapz: { value: 0 },
    },
    toneMapped: false,
    vertexShader: /* glsl */`${HULLAM}
      varying vec3 vW;
      void main() { vec4 p = modelMatrix * vec4(position, 1.0); p.y += 0.05 * hullam(p.xz); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */`${HULLAM}
      uniform vec3 sav, mely, hab; uniform vec4 fel; uniform vec4 lap[2]; uniform float lapz;
      varying vec3 vW;
      float zaj(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Úszó buborék a felszín alatt: x a teste, y a csillanása és a pereme.
      vec2 buborek(vec2 q, float t) {
        vec2 i = floor(q); float z = zaj(i), el = fract(t * (0.5 + 0.5 * z) + z * 7.0);
        vec2 u = fract(q) - 0.5 - 0.45 * (vec2(zaj(i + 3.1), zaj(i + 7.7)) - 0.5);
        float s = mix(0.07, 0.24, zaj(i + 1.7)) * smoothstep(0.0, 0.35, el), l = length(u), van = step(0.42, z) * smoothstep(1.0, 0.86, el);
        return van * vec2(smoothstep(s, s - 0.03, l), smoothstep(s * 0.34, s * 0.2, length(u - vec2(-0.38, -0.38) * s)) + 0.55 * smoothstep(0.035, 0.0, abs(l - s + 0.03)) * smoothstep(-0.2, 0.9, dot(u / (l + 1e-4), vec2(0.7, 0.7))));
      }
      float doboz(vec2 p, vec2 f, float puha) { vec2 a = smoothstep(f + puha, f - puha, abs(p)); return a.x * a.y; }
      void main() {
        vec2 p = vW.xz; float e = 0.09, h = hullam(p);
        vec3 N = normalize(vec3((h - hullam(p + vec2(e, 0.0))) * 0.34 / e, 1.0, (h - hullam(p + vec2(0.0, e))) * 0.34 / e));
        vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(-0.36, 0.86, 0.38));
        // Távolság a medence falától: ott sekély, világos, és fölfut rá a széle.
        vec2 q = abs(p) - fel.xy + fel.z; float fal = -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - fel.z);
        vec3 c = mix(mely, sav, smoothstep(-0.75, 0.7, h * 0.8 + 1.6 * (dot(N, L) - 0.84)));
        // Két mélységben úsznak a buborékok, a nézőponttal együtt elcsúsznak: ettől vastag.
        vec2 csusz = V.xz / V.y; vec2 also = buborek((p - csusz * 1.5) * 0.52 + 4.3, ido * 0.12), felso = buborek((p - csusz * 0.5) * 0.95, ido * 0.2);
        c = mix(c, mely * 0.86 + sav * 0.1, 0.5 * also.x); c += 0.13 * also.y;
        c = mix(c, sav * 0.75 + hab * 0.3, 0.55 * felso.x); c += 0.32 * felso.y * hab;
        c = mix(c, sav * 0.55 + hab * 0.45, 0.7 * smoothstep(1.5, 0.1, fal));
        // A tálca árnyéka: minél közelebb ér a savhoz, annál élesebb és sötétebb.
        float arny = 0.0, alatt = 0.0, habos = 0.0;
        for (int i = 0; i < 2; i++) {
          float s = lap[i].z, m = -(p.x - lap[i].x) * s - vW.y, y = max(0.0, m);
          vec2 o = p - vec2(lap[i].x + 0.42 * y, -0.44 * y);
          // Ahol a tálca alámerült, ott átdereng rajta, és a vízvonalán hab gyűlik.
          float bent = lap[i].w * doboz(p - vec2(lap[i].x, 0.0), vec2(lap[i].y, lapz), 0.04) * step(m, 0.0);
          alatt = max(alatt, bent * exp(m * 2.6)); habos = max(habos, bent * smoothstep(-0.055, -0.01, m));
          arny = max(arny, step(0.0, m) * lap[i].w * doboz(o, vec2(lap[i].y, lapz), 0.12 + 0.22 * y) * mix(0.55, 0.3, clamp(y / 3.5, 0.0, 1.0)));
        }
        c = mix(c, c * mely * 0.9, arny * 1.25); c = mix(c, sav * 0.5 + vec3(0.27, 0.42, 0.42), 0.78 * alatt);
        // Kocsonya: a lámpa felé dőlő halmok széles, puha fényt kapnak, a tetejükön egy tömör, kerek csillanással.
        float f = pow(1.0 - max(0.0, dot(N, V)), 3.0), lejt = dot(N, normalize(vec3(-0.11, 1.0, 0.13))), nedves = 1.0 - 0.6 * arny;
        c += nedves * (0.16 * smoothstep(0.975, 0.9985, lejt) + 0.3 * smoothstep(0.99935, 0.9997, lejt)) * mix(hab, vec3(1.0), 0.5) + 0.2 * f * hab;
        c = mix(c, hab, max(habos, smoothstep(0.2, 0.1, fal + 0.06 * h)));
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(w, d, 56, 34).rotateX(-Math.PI / 2), m);
  mesh.frustumCulled = false; root.add(mesh);

  // Felszíni buborékok: megnőnek, megremegnek, elpattannak.
  const N = 30, g = new IcosahedronGeometry(1, 2), mat = new Matrix4(), bub = new InstancedMesh(g, zsele(szinek.sav, { atlatszo: 0.8 }), N);
  // Hab a fal mentén: a szinttel együtt mozog.
  const HN = 84, habok = new InstancedMesh(new IcosahedronGeometry(1, 1), zsele(szinek.hab, { atlatszo: 0.97, feny: 0.5 }), HN);
  const vel = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < HN; i++) {
    // Hét kupac, a sarkokban és a hátsó fal előtt.
    const k = i % 7, [x, z] = [[-0.97, -0.93], [-0.55, -0.985], [0.36, -0.985], [0.97, -0.93], [0.985, -0.1], [-0.985, 0.25], [0.7, -0.985]][k], a = vel(i) * Math.PI * 2, t = Math.sqrt(vel(i + 200)), s = (0.4 - 0.24 * t) * (0.7 + 0.5 * vel(i + 400));
    const oldal = Math.abs(x) > 0.98, sz = oldal ? 0.3 : 1.35, m2 = oldal ? 1.35 : 0.34;
    habok.setMatrixAt(i, mat.makeScale(s, s * 0.8, s).setPosition(Math.max(-w / 2 + s, Math.min(w / 2 - s, x * w / 2 + Math.cos(a) * t * sz)), 0.02, Math.max(-d / 2 + s, z * d / 2 + Math.sin(a) * t * m2)));
  }
  for (const o of [bub, habok]) { o.frustumCulled = false; root.add(o); }
  return {
    mesh,
    /** A sav szintje, és a fölötte lógó lapok: közép, fél hossz, lejtés (a magasság `-(x - kozep) * s`). `lapz`: a lapok fél mélysége. */
    mutat(y: number, time: number, felette: readonly { kozep: number; fel: number; s: number }[] = [], lapz = 0) {
      mesh.position.y = habok.position.y = bub.position.y = y; m.uniforms.ido.value = time; m.uniforms.lapz.value = lapz;
      lapok.forEach((l, i) => { const f = felette[i]; if (f) l.set(f.kozep, f.fel, f.s, 1); else l.w = 0; });
      for (let i = 0; i < N; i++) {
        const t = time * (0.28 + 0.2 * vel(i + 31)) + vel(i), kor = Math.floor(t), u = t - kor, x = (vel(i * 7 + kor * 13) - 0.5) * (w - 1.6), z = (vel(i * 5 + kor * 17 + 3) - 0.5) * (d - 1.6);
        const no = Math.min(1, u / 0.55), pukk = Math.max(0, (u - 0.94) / 0.06), s = (0.14 + 0.3 * vel(i + 71) ** 2) * (no * no * (3 - 2 * no)) * (1 + 0.45 * pukk) * (pukk >= 1 ? 0 : 1), r2 = 0.06 * Math.sin(time * 9 + i);
        bub.setMatrixAt(i, mat.makeScale(s * (1 + r2), s * (0.95 - r2) * (1 - 0.8 * pukk), s * (1 + r2)).setPosition(x, 0.04 + 0.12 * s, z));
      }
      bub.instanceMatrix.needsUpdate = true;
    },
  };
}
