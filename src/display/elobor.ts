import { Color, MeshBasicMaterial, Vector3, Vector4, type Texture } from 'three';

/** Ennyi helyi fényt tud egyszerre a tábla: a szív, a soron lévő bábu, a legutóbbi lépés és egy tartalék (kapu, agy). */
export const FENYEK = 4;
/** Egyszerre ennyi lépés hullámozhat a bőrön. */
const LOKES = 3;

/** Amit a tábla minden sütött anyaga közösen tud: a sütött fényre rakódó, élő fények. Egy táblához egy tartozik. */
export class Hangulat {
  readonly ido = { value: 0 };
  /** A műtőlámpa: 1 teljes fény, 0-nál csak a terem derengése marad. */
  readonly lampa = { value: 1 };
  /** Villámlás, 0-1. Az ablak felől jön, és mindenen végigsöpör. */
  readonly villam = { value: 0 };
  /** x: hányadik szívverésnél tart, y: mennyire izzanak az erek (0-1). */
  readonly ver = { value: new Vector3(0, 0.5, 0) };
  readonly erszin = { value: new Color('#8dff3a') };
  readonly szivhely = { value: new Vector3() };
  /** Helyi fények: hely és hatósugár, illetve szín (az ereje benne van). */
  readonly hely = { value: Array.from({ length: FENYEK }, () => new Vector4(0, -999, 0, 1)) };
  readonly szin = { value: Array.from({ length: FENYEK }, () => new Color(0, 0, 0)) };
  /** Lépéshullámok: hely és az azóta eltelt idő. */
  readonly lokes = { value: Array.from({ length: LOKES }, () => new Vector4(0, -999, 0, 9)) };
  private next = 0;
  private readonly anyagok: MeshBasicMaterial[] = [];

  /** Itt lépett valaki a bőrre. */
  lepes(p: Vector3): void { this.lokes.value[this.next++ % LOKES].set(p.x, p.y, p.z, 0); }
  leptet(dt: number): void { for (const l of this.lokes.value) l.w += dt; }
  feny(n: number, p: Vector3, r: number, color: Color | string, ero: number): void {
    this.hely.value[n].set(p.x, p.y, p.z, r);
    this.szin.value[n].set(color).multiplyScalar(ero);
  }

  /** Gyenge gépen a csillanás, a domborzat, a perem és a bőr hullámzása kimarad: a fények és az erek maradnak. */
  reszletes(on: boolean): void {
    for (const m of this.anyagok) if (!!m.defines!.RESZLETES !== on) { if (on) m.defines!.RESZLETES = 1; else delete m.defines!.RESZLETES; m.needsUpdate = true; }
  }

  /**
   * Élővé tesz egy sütött anyagot. `bor`: a bőr domborzata (piros, zöld) és az erek helye (kék). `nedves`: mennyire csillog.
   * `hullam`: a lépések megrezegtetik. `sajat`: ennyi saját fénye van, ami sötétben is megmarad; ezt a hátteret a bábuk fényei nem érik el.
   */
  eleszt(m: MeshBasicMaterial, opts: { bor?: Texture | null; nedves: number; elesseg?: number; hullam?: boolean; sajat?: number; perem?: number }): void {
    const { bor = null, nedves, elesseg = 46, hullam = false, sajat = 0, perem = 1 } = opts;
    m.defines = { ...m.defines, RESZLETES: 1, FENYEK, ...(bor ? { BORKEP: 1 } : {}), ...(hullam ? { HULLAM: 1 } : {}), ...(sajat ? {} : { HELYI: 1 }) };
    this.anyagok.push(m);
    const own = { uIdo: this.ido, uLampa: this.lampa, uVillam: this.villam, uVer: this.ver, uErszin: this.erszin, uSziv: this.szivhely, uHely: this.hely, uSzin: this.szin, uLokes: this.lokes, uBor: { value: bor }, uNedves: { value: nedves }, uEles: { value: elesseg }, uSajat: { value: sajat }, uPerem: { value: perem } };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, own);
      shader.vertexShader = `varying vec3 vVilag; varying vec3 vNorm;\n#ifdef HULLAM\nuniform vec4 uLokes[${LOKES}];\n#endif\n` + shader.vertexShader.replace('#include <project_vertex>', `
        #ifdef USE_SKINNING
          vNorm = normalize(mat3(modelMatrix) * objectNormal);
        #else
          vNorm = normalize(mat3(modelMatrix) * normal);
        #endif
        vec4 vilag = modelMatrix * vec4(transformed, 1.0);
        #if defined(HULLAM) && defined(RESZLETES)
          for (int i = 0; i < ${LOKES}; i++) {
            float d = distance(vilag.xyz, uLokes[i].xyz), t = uLokes[i].w;
            vilag.xyz += vNorm * 0.42 * exp(-0.42 * d - 4.6 * t) * sin(d * 1.5 - t * 17.0) * smoothstep(0.0, 0.06, t);
          }
        #endif
        vVilag = vilag.xyz;
        vec4 mvPosition = viewMatrix * vilag;
        gl_Position = projectionMatrix * mvPosition;`);
      shader.fragmentShader = `varying vec3 vVilag; varying vec3 vNorm;
        uniform float uIdo, uLampa, uVillam, uNedves, uEles, uSajat, uPerem; uniform vec3 uVer, uErszin, uSziv; uniform vec4 uHely[FENYEK]; uniform vec3 uSzin[FENYEK];
        #ifdef BORKEP
          uniform sampler2D uBor;
        #endif\n` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 N = normalize(vNorm), V = normalize(cameraPosition - vVilag), kep = diffuseColor.rgb;
          float lum = dot(kep, vec3(0.30, 0.59, 0.11)), er = 0.0;
          #ifdef BORKEP
            vec3 minta = texture2D(uBor, vMapUv).rgb;
            er = minta.b;
            #ifdef RESZLETES
              vec3 q0 = dFdx(vVilag), q1 = dFdy(vVilag); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
              vec3 q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
              float meret = max(dot(T, T), dot(B, B)), k = meret == 0.0 ? 0.0 : inversesqrt(meret);
              vec2 xy = (minta.rg * 2.0 - 1.0) * vec2(1.5, -1.5);
              N = normalize(T * (xy.x * k) + B * (xy.y * k) + N);
            #endif
          #endif
          // A sütött képben a fény már benne van: az élő fényekhez a szín világosabb, árnyéktalan becslése kell.
          vec3 szin = kep / (0.35 + 0.9 * lum), ossz = kep * mix(vec3(0.10, 0.15, 0.24), vec3(1.0), uLampa);
          ossz = mix(ossz, kep, uSajat);
          ossz += szin * uVillam * vec3(0.55, 0.72, 1.0) * (0.16 + 0.9 * max(0.0, dot(N, normalize(vec3(0.50, 0.42, -0.76)))));
          #ifdef HELYI
          for (int i = 0; i < FENYEK; i++) {
            vec3 L = uHely[i].xyz - vVilag; float d = length(L), a = max(0.0, 1.0 - d / uHely[i].w);
            ossz += szin * uSzin[i] * a * a * (0.35 + 0.65 * max(0.0, dot(N, L / max(d, 0.001))));
          }
          #endif
          #ifdef BORKEP
            // A szívtől kifelé futó lüktetés az erekben.
            float ut = distance(vVilag, uSziv) * 0.045, hullamzas = fract(uVer.x - ut), dobban = exp(-7.0 * hullamzas) + 0.55 * exp(-9.0 * fract(hullamzas - 0.24));
            ossz += uErszin * er * uVer.y * (0.10 + 0.95 * dobban * exp(-0.55 * ut));
          #endif
          #ifdef RESZLETES
            float szel = 1.0 - max(0.0, dot(N, V)), fenyes = smoothstep(0.03, 0.42, lum) * uNedves;
            vec3 H1 = normalize(V + normalize(vec3(-0.17, 0.92, 0.35))), H2 = normalize(V + normalize(vec3(0.62, 0.34, -0.70)));
            ossz += vec3(1.0, 0.93, 0.80) * uLampa * fenyes * pow(max(0.0, dot(N, H1)), uEles) * 0.40 + szin * uLampa * uNedves * pow(max(0.0, dot(N, H1)), uEles * 0.18) * 0.10;
            ossz += vec3(0.45, 0.72, 1.0) * (0.35 + 1.6 * uVillam) * uNedves * pow(max(0.0, dot(N, H2)), uEles * 0.6) * 0.30;
            float p = szel * szel * szel * uPerem;
            ossz += p * (vec3(0.10, 0.34, 0.44) * smoothstep(-0.35, 0.8, N.x - N.z * 0.6) + vec3(0.30, 0.10, 0.42) * smoothstep(0.1, 0.9, -N.x) * 0.8);
          #endif
          diffuseColor.rgb = ossz;
        }`);
    };
    m.customProgramCacheKey = () => `elobor${bor ? 1 : 0}${hullam ? 1 : 0}${sajat ? 1 : 0}`;
    m.needsUpdate = true;
  }
}
