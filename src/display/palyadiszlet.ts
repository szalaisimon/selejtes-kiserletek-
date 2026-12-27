import {
  AdditiveBlending, BoxGeometry, BufferAttribute, CatmullRomCurve3, Color, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
  type BufferGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Hangulat } from './elobor.ts';
import { CSOVEK, LANCOK, LANGOK, TORNYOK } from './palyaadat.ts';
import { Villamok } from './villamok.ts';

const vec = (p: readonly number[]) => new Vector3(p[0], p[1], p[2]), FEL = new Vector3(0, 1, 0);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), m1 = new Matrix4(), EGY = new Vector3(1, 1, 1);
/** Olcsó, ismétlődés nélküli zaj a shadereknek. */
const ZAJ = `float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float zj(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ return zj(p)*0.55 + zj(p*2.03+7.1)*0.29 + zj(p*4.1+3.7)*0.16; }`;
const VILAG = `varying vec3 vP; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const VEG = '\n#include <colorspace_fragment>\n}';

/** Láncszem: hosszúkás gyűrű, a hossza y irányú. */
const SZEM = 1.18;

/** Minden, ami a Páciens körül él: gyertyák, csövek, bugyogó lé, Tesla-ívek, láncok, vihar az ablakban, köd a padlón, és egy pók. */
export class Diszlet {
  readonly root = new Object3D();
  readonly villamok = new Villamok();
  private readonly hangulat: Hangulat;
  private readonly csovek: { mesh: Mesh<TubeGeometry, ShaderMaterial>; veg: Vector3 }[] = [];
  private readonly lancok: InstancedMesh; private readonly szemek: { tol: Vector3; ig: Vector3; n: number }[];
  private readonly jelzok: MeshBasicMaterial[] = []; private readonly jelszin: Color[] = [];
  private readonly gallerok: Mesh[] = []; private readonly kodok: Mesh[] = [];
  private readonly tornyok = TORNYOK.map(vec);
  private readonly pok = new Pok();
  /** Mikor villámlik legközelebb, és mennyi van még a mostaniból. */
  private kovetkezo = 5; private villan = 0;

  constructor(table: Object3D, hangulat: Hangulat) {
    this.hangulat = hangulat;
    const { ido, ver, lampa, villam } = hangulat, swap = (name: string, make: (at: Mesh) => Material) => table.traverse((o) => { if (o instanceof Mesh && o.name.startsWith(name)) { o.geometry.computeBoundingBox(); o.material = make(o); } });
    swap('elo_le_agy', (o) => {
      const box = o.geometry.boundingBox!;
      o.renderOrder = 2;
      return new ShaderMaterial({
        name: 'le', transparent: true, depthWrite: false, toneMapped: false, uniforms: { uIdo: ido, uVer: ver, uKoz: { value: box.getCenter(new Vector3()) }, uAlj: { value: box.min.y }, uMag: { value: box.max.y - box.min.y } }, vertexShader: VILAG,
        fragmentShader: `varying vec3 vP; varying vec3 vN; uniform float uIdo, uAlj, uMag; uniform vec3 uVer, uKoz; ${ZAJ}
          void main(){ vec3 V = normalize(cameraPosition-vP); float f = abs(dot(normalize(vN),V)), h = (vP.y-uAlj)/uMag, a = atan(vP.x-uKoz.x, vP.z-uKoz.z);
            float suru = fb(vec2(a*2.2+uIdo*0.12, h*4.0-uIdo*0.35));
            vec3 c = mix(vec3(0.55,1.0,0.16), vec3(0.03,0.36,0.05), f*0.75) * (0.75+0.6*suru) * (1.0+0.35*exp(-6.0*fract(uVer.x)));
            float bub = 0.0; for(int k=0;k<3;k++){ float s = 3.0+float(k)*1.7; vec2 u = vec2(a*s*0.9, h*s*1.3-uIdo*(0.55+0.2*float(k))); vec2 i = floor(u); float r = hs(i+float(k)*9.0); vec2 d = fract(u)-0.5-(vec2(r,hs(i+3.3))-0.5)*0.5; bub += smoothstep(0.16*r+0.03, 0.10*r, length(d))*step(0.45,r); }
            c += bub*vec3(0.5,0.9,0.35)*0.55; c += smoothstep(0.96,1.0,h)*vec3(0.5,0.9,0.3);
            gl_FragColor = vec4(c, mix(0.92, 0.46, f));${VEG}`,
      });
    });
    swap('elo_le_kad', () => new ShaderMaterial({
      name: 'kad', toneMapped: false, uniforms: { uIdo: ido, uVer: ver }, vertexShader: VILAG,
      fragmentShader: `varying vec3 vP; varying vec3 vN; uniform float uIdo; uniform vec3 uVer; ${ZAJ}
        void main(){ vec2 p = vP.xz*0.32; float n = fb(p+vec2(fb(p*1.3+uIdo*0.12), fb(p*1.1-uIdo*0.10))*1.6);
          vec3 c = mix(vec3(0.05,0.40,0.04), vec3(0.62,1.0,0.18), smoothstep(0.30,0.72,n));
          for(int k=0;k<2;k++){ vec2 u = vP.xz*(0.34+0.19*float(k))+float(k)*4.7, i = floor(u); float r = hs(i+float(k)), t = fract(uIdo*(0.35+0.4*r)+r*7.0), d = length(fract(u)-0.5-(vec2(hs(i+1.7),hs(i+4.1))-0.5)*0.5), s = 0.10+0.22*r; float b = smoothstep(s*t, s*t*0.7, d)*step(t,0.86), g = smoothstep(0.05,0.0,abs(d-s*t*1.0))*step(0.12,t); c = mix(c, vec3(0.80,1.0,0.42), b*0.45); c += g*vec3(0.35,0.5,0.15)*(t<0.86?1.0:(1.0-t)*7.0); }
          gl_FragColor = vec4(c, 1.0);${VEG}`,
    }));
    swap('elo_ablak', (o) => {
      const { min, max } = o.geometry.boundingBox!;
      return new ShaderMaterial({
        name: 'vihar', toneMapped: false, uniforms: { uIdo: ido, uVillam: villam, uLo: { value: min.clone() }, uMeret: { value: max.clone().sub(min) } }, vertexShader: VILAG,
        fragmentShader: `varying vec3 vP; varying vec3 vN; uniform float uIdo, uVillam; uniform vec3 uLo, uMeret; ${ZAJ}
          void main(){ vec2 u = (vP.xy-uLo.xy)/uMeret.xy, p = u*vec2(1.3,1.0);
            vec3 c = mix(vec3(0.05,0.10,0.20), vec3(0.02,0.04,0.12), u.y);
            float hold = length(p-vec2(0.36,0.70)); c += vec3(0.80,0.88,1.0)*smoothstep(0.125,0.115,hold)*(0.85+0.15*zj(p*18.0)) + vec3(0.22,0.34,0.62)*exp(-5.0*hold);
            float f = fb(p*vec2(3.0,5.0)+vec2(uIdo*0.09,0.0)); c = mix(c, vec3(0.10,0.15,0.26)+uVillam*vec3(0.55,0.65,0.95), smoothstep(0.42,0.72,f)*0.85);
            float x0 = 0.72+0.14*sin(floor(uIdo*0.37)*5.1), x = x0+0.10*(fb(vec2(u.y*5.0,floor(uIdo*0.37)))-0.5)+0.03*(zj(vec2(u.y*22.0,1.0))-0.5);
            c += vec3(0.85,0.93,1.0)*uVillam*(0.006/(abs(u.x-x)+0.002))*step(0.12,u.y); c += uVillam*0.35*vec3(0.5,0.65,1.0);
            float hegy = 0.16+0.10*zj(vec2(u.x*7.0,2.0))+0.04*zj(vec2(u.x*31.0,5.0)); c = mix(vec3(0.012,0.022,0.045), c, smoothstep(hegy, hegy+0.012, u.y));
            float eso = hs(vec2(floor(u.x*130.0+u.y*6.0), floor(u.y*3.0+uIdo*7.0))); c += step(0.955,eso)*vec3(0.18,0.24,0.34);
            gl_FragColor = vec4(c,1.0);${VEG}`,
      });
    });
    table.traverse((o) => {
      // Három színe van, ezért a betöltő három hálóra bontja egy csoport alatt.
      if (!(o instanceof Mesh) || ![o.name, o.parent?.name].some((n) => n?.startsWith('elo_jelzo'))) return;
      const name = (o.material as Material).name, c = new Color(/piros/.test(name) ? '#ff3a2a' : /sarga/.test(name) ? '#ffc62e' : '#6dff3c'), m = new MeshBasicMaterial({ name: 'jelzo', color: c, toneMapped: false });
      o.material = m; this.jelzok.push(m); this.jelszin.push(c.clone());
    });

    // A lángok: mindig a kamera felé fordulnak, de a világ felfelé irányába nyúlnak. Felülről nézve izzó pontok.
    const lap = new InstancedMesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      name: 'lang', transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { uIdo: ido },
      vertexShader: `varying vec2 vU; varying float vMag; void main(){ vMag = float(gl_InstanceID)*3.7; vU = position.xy*2.0; vec4 p = viewMatrix*vec4(instanceMatrix[3].xyz,1.0); vec2 fel = (viewMatrix*vec4(0,1,0,0)).xy; float all = length(fel); fel = all<0.001?vec2(0,1):fel/all; float m = 7.0; p.xy += (vec2(fel.y,-fel.x)*position.x + fel*(position.y+0.03*all))*m; vMag = vMag+all*100.0*0.0; gl_Position = projectionMatrix*p; }`,
      fragmentShader: `varying vec2 vU; varying float vMag; uniform float uIdo; ${ZAJ}
        void main(){ float r = length(vU), lob = 0.82+0.18*zj(vec2(uIdo*9.0,vMag))+0.10*sin(uIdo*23.0+vMag*4.0);
          vec2 u = vU*vec2(4.6,2.5); u.y += 0.25; u.x += 0.35*(zj(vec2(uIdo*5.0+vMag,u.y*1.5))-0.5)*max(0.0,u.y+0.4);
          float t = clamp((u.y+0.55)/1.75,0.0,1.0), w = 0.62*sqrt(t+0.02)*(1.0-t)*1.55, l = smoothstep(w, w*0.35, abs(u.x))*step(-0.55,u.y)*step(u.y,1.2);
          vec3 c = mix(vec3(1.0,0.42,0.06), vec3(1.0,0.90,0.52), smoothstep(0.9,0.15,abs(u.x)/max(w,0.01))*(1.0-t*0.6))*l*1.25;
          c += vec3(1.0,0.50,0.14)*pow(max(0.0,1.0-r),2.4)*0.62*lob; gl_FragColor = vec4(c,1.0);${VEG}`,
    }), LANGOK.length);
    LANGOK.forEach((p, i) => lap.setMatrixAt(i, m1.makeTranslation(p[0], p[1], p[2])));
    lap.frustumCulled = false; lap.renderOrder = 3; lap.name = 'langok';

    // Üvegcsövek, bennük lökésekben halad a lé a test felé.
    for (const [nev, szin] of [['kar', '#7dff35'], ['nyak', '#d05bff']] as const) {
      const pontok = CSOVEK[nev].map(vec), veg = new Vector3(), hossz = new CatmullRomCurve3(pontok, false, 'centripetal'), g = new TubeGeometry(hossz, 84, 0.62, 12);
      const mesh = new Mesh(g, new ShaderMaterial({
        name: 'cso', toneMapped: false, uniforms: { uIdo: ido, uVer: ver, uLampa: lampa, uVillam: villam, uVeg: { value: veg }, uSzin: { value: new Color(szin) }, uHossz: { value: hossz.getLength() } },
        vertexShader: `uniform vec3 uVeg, uVer; uniform float uHossz, uIdo; varying vec3 vP; varying vec3 vN; varying vec2 vU;
          void main(){ float lok = pow(0.5+0.5*sin(uv.x*uHossz*0.55-uVer.x*6.2832), 6.0); vec4 w = modelMatrix*vec4(position+normal*0.16*lok,1.0); w.xyz += uVeg*smoothstep(0.45,1.0,uv.x); vP = w.xyz; vN = normal; vU = uv; gl_Position = projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform vec3 uSzin, uVer; uniform float uHossz, uIdo, uLampa, uVillam; varying vec3 vP; varying vec3 vN; varying vec2 vU; ${ZAJ}
          void main(){ vec3 V = normalize(cameraPosition-vP), N = normalize(vN); float f = max(0.0,dot(N,V)), lok = pow(0.5+0.5*sin(vU.x*uHossz*0.55-uVer.x*6.2832), 3.0), b = zj(vec2(vU.x*uHossz*1.7-uIdo*4.0, vU.y*9.0));
            vec3 c = uSzin*(0.16+0.95*lok)*(0.55+0.45*f)*(0.8+0.4*b); c = mix(vec3(0.30,0.42,0.44)*(0.35+0.65*uLampa), c, smoothstep(0.10,0.55,f));
            vec3 H = normalize(V+normalize(vec3(-0.17,0.92,0.35))); c += pow(max(0.0,dot(N,H)),70.0)*(0.25+0.75*uLampa)*0.9; c += uVillam*0.25*vec3(0.6,0.75,1.0);
            gl_FragColor = vec4(c,1.0);${VEG}`,
      }));
      mesh.frustumCulled = false; this.csovek.push({ mesh, veg }); this.root.add(mesh);
      const vege = pontok[pontok.length - 1], gall = new Mesh(new TorusGeometry(0.78, 0.26, 8, 20), new MeshStandardMaterial({ name: 'gallér', color: '#e0a25a', metalness: 0.75, roughness: 0.28 }));
      gall.userData.hely = vege.clone(); gall.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), v1.copy(pontok[pontok.length - 2]).sub(vege).normalize()); gall.position.copy(vege).addScaledVector(v1, 0.5); gall.userData.alap = gall.position.clone(); this.gallerok.push(gall); this.root.add(gall);
    }

    this.szemek = LANCOK.map(([tol, ig]) => ({ tol: vec(tol), ig: vec(ig), n: Math.round(vec(tol).distanceTo(vec(ig)) * 1.12 / SZEM) }));
    this.lancok = new InstancedMesh(new TorusGeometry(0.56, 0.17, 6, 14).scale(0.78, 1.28, 1), new MeshStandardMaterial({ name: 'lanc', color: '#aab6bf', metalness: 0.7, roughness: 0.32 }), this.szemek.reduce((n, l) => n + l.n, 0));
    this.lancok.frustumCulled = false;

    // Köd a padlón: két réteg, hogy mélysége legyen.
    for (const [y, suru, s] of [[-31, 0.75, 1], [-22, 0.42, 1.7]] as const) {
      const kod = new Mesh(new PlaneGeometry(210, 146).rotateX(-Math.PI / 2), new ShaderMaterial({
        name: 'kod', transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, uniforms: { uIdo: ido, uVillam: villam }, vertexShader: VILAG,
        fragmentShader: `varying vec3 vP; varying vec3 vN; uniform float uIdo, uVillam; ${ZAJ}
          void main(){ vec2 p = vP.xz*0.028*${s.toFixed(1)}; float n = fb(p+vec2(uIdo*0.035,-uIdo*0.02)+fb(p*1.7-uIdo*0.03)*0.9); float zold = exp(-0.0011*dot(vP.xz-vec2(68.0,-2.0),vP.xz-vec2(68.0,-2.0)));
            vec3 c = mix(vec3(0.05,0.17,0.21), vec3(0.16,0.42,0.08), zold)+uVillam*vec3(0.18,0.25,0.38); gl_FragColor = vec4(c, smoothstep(0.34,0.86,n)*${suru.toFixed(2)});${VEG}`,
      }));
      kod.position.set(-10, y, 11); kod.renderOrder = 1; this.kodok.push(kod); this.root.add(kod);
    }
    this.root.add(lap, this.lancok, this.villamok.mesh, this.pok.root);
  }

  reset(): void { this.kovetkezo = 5 + Math.random() * 5; this.villan = 0; this.hangulat.villam.value = 0; }
  /** Gyenge gépen a padlóköd kimarad: nagy felületet fed, ezért az a legdrágább. */
  reszletes(on: boolean): void { for (const k of this.kodok) k.visible = on; }
  /** Most csapjon le, a következő pedig csak jóval utána. */
  csapas(ero = 1): void { this.villan = ero; this.kovetkezo = 7 + Math.random() * 5; }
  /** Vihar előtti csend: a következő `csapas` előtt nem villámlik. */
  csend(): void { this.villan = 0; this.kovetkezo = Infinity; }

  /**
   * `eber`: mennyire éber a Páciens (0-1), `rohan`: épp ébred. `kar`, `nyak`: ennyit mozdultak a csövek végei a nyugalmi helyükhöz képest,
   * `bilincs`: hol vannak a láncok testi végei, `csavar`: a nyak csavarja, ide csapnak az ívek ébredéskor.
   */
  update(dt: number, time: number, s: { eber: number; rohan: number; kar: Vector3; nyak: Vector3; bilincs: readonly Vector3[]; csavar: Vector3 }): void {
    const { hangulat, villamok } = this;
    // Villámlás: ritkán magától, ébredéskor sűrűn. Kettős villanás, gyors lecsengés. Másodpercenként háromnál többször semmi se villogjon az egész képen: az fényérzékenyeknek rohamot okozhat.
    this.kovetkezo -= dt * (1 + 4 * s.rohan);
    if (this.kovetkezo <= 0) { this.kovetkezo = 7 + Math.random() * 9; this.villan = 0.55 + 0.45 * Math.random(); }
    this.villan = Math.max(0, this.villan - dt * 1.5);
    const k = this.villan; hangulat.villam.value = k * k * (0.68 + 0.32 * Math.cos((1 - k) * 12));

    this.csovek[0].veg.copy(s.kar); this.csovek[1].veg.copy(s.nyak);
    this.gallerok.forEach((g, i) => g.position.copy(g.userData.alap as Vector3).add(this.csovek[i].veg));
    this.jelzok.forEach((m, i) => m.color.copy(this.jelszin[i]).multiplyScalar(0.35 + 0.65 * (Math.sin(time * (2.1 + i * 1.3) + i * 2) > -0.2 ? 1 : 0)));

    // Láncok: belógnak, és megfeszülnek, amikor a Páciens rángatja őket.
    let n = 0;
    this.szemek.forEach((l, i) => {
      const a = s.bilincs[i], c = l.ig, tav = a.distanceTo(c), hossz = l.n * SZEM, log = Math.max(0.15, Math.sqrt(Math.max(0, hossz * hossz - tav * tav)) * 0.42);
      for (let j = 0; j < l.n; j++) {
        const t = (j + 0.5) / l.n, at = (u: number, out: Vector3) => { out.lerpVectors(a, c, u); out.y -= log * 4 * u * (1 - u); return out; };
        at(t, v1); at(Math.min(1, t + 0.02), v2); at(Math.max(0, t - 0.02), v3); v2.sub(v3).normalize();
        v1.y = Math.max(v1.y, -1.55);
        q1.setFromUnitVectors(FEL, v2); q2.setFromAxisAngle(FEL, (j % 2 ? Math.PI / 2 : 0) + 0.5);
        this.lancok.setMatrixAt(n++, m1.compose(v1, q1.multiply(q2), EGY));
      }
    });
    this.lancok.instanceMatrix.needsUpdate = true;

    // Tesla-tornyok: időnként átüt az ív; minél éberebb a Páciens, annál többször. Ébredéskor a nyakcsavarba is belecsap.
    const [p, q] = this.tornyok, lok = Math.sin(time * 1.9) + Math.sin(time * 3.7 + 1) * 0.7 + 1.1 * s.eber + 3 * s.rohan;
    if (lok > 0.1) villamok.gorbe((t, out) => { out.lerpVectors(p, q, t); out.y += 2.6 * Math.sin(Math.PI * t); }, time, 1, '#54b8ff', { darab: 13, vastag: 1.5, ingas: 1.7, agak: 4 });
    if (lok > 1.2) villamok.gorbe((t, out) => { out.lerpVectors(p, q, t); out.y -= 1.4 * Math.sin(Math.PI * t); }, time, 2, '#8a6cff', { darab: 11, vastag: 1.0, ingas: 1.5 });
    if (s.rohan > 0.05) for (let i = 0; i < 2; i++) if (Math.sin(time * (7 + i * 3) + i) > -0.35) villamok.gorbe((t, out) => { out.lerpVectors(this.tornyok[i], s.csavar, t); out.y += 5 * Math.sin(Math.PI * t); }, time, 3 + i, i ? '#9d7bff' : '#5cc4ff', { darab: 18, vastag: 1.7 * s.rohan, ingas: 1.9, agak: 5 });
    this.pok.update(dt, time);
  }
}

/** Házi pók: az ágy szélén kószál, meg-megáll. */
class Pok {
  readonly root = new Object3D();
  private readonly labak: InstancedMesh; private readonly test = new Object3D();
  private ut = 0; private megy = 0; private var = 2;
  constructor() {
    const fek = new MeshStandardMaterial({ name: 'pok', vertexColors: true, roughness: 0.4 });
    const fest = (g: BufferGeometry, c: string) => { const k = new Color(c), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new BufferAttribute(a, 3)); return g; };
    const g = mergeGeometries([fest(new SphereGeometry(0.72, 14, 10).scale(1, 0.85, 1.15).translate(0, 0.75, -0.75), '#2a1836'), fest(new SphereGeometry(0.46, 12, 9).translate(0, 0.66, 0.3), '#33203f'),
      ...[-1, 1].flatMap((s) => [fest(new SphereGeometry(0.23, 10, 8).translate(s * 0.22, 0.92, 0.56), '#fff6d8'), fest(new SphereGeometry(0.11, 8, 6).translate(s * 0.22, 0.97, 0.74), '#0b0610')])]);
    this.test.add(new Mesh(g, fek));
    this.labak = new InstancedMesh(fest(new BoxGeometry(0.13, 0.13, 1), '#1d1026'), fek, 16);
    this.labak.frustumCulled = false; this.test.add(this.labak); this.root.add(this.test); this.root.scale.setScalar(1.05);
  }
  update(dt: number, time: number): void {
    this.var -= dt;
    if (this.var <= 0) { this.megy = this.megy ? 0 : 1; this.var = this.megy ? 1.2 + Math.random() * 2.2 : 1.5 + Math.random() * 4; }
    this.ut += dt * 5.2 * this.megy;
    // Oda-vissza a matrac felső szélén, enyhe kígyózással.
    const L = 46, u = this.ut % (2 * L), vissza = u > L, x = (vissza ? 2 * L - u : u) - 22, z = -25.4 + 0.9 * Math.sin(x * 0.5), irany = Math.atan2(vissza ? -1 : 1, 0.45 * Math.cos(x * 0.5) * (vissza ? -1 : 1));
    this.root.position.set(x, -1.95, z); this.root.rotation.y += Math.atan2(Math.sin(irany - this.root.rotation.y), Math.cos(irany - this.root.rotation.y)) * (1 - Math.exp(-6 * dt));
    this.test.position.y = 0.05 * Math.sin(time * 3);
    for (let i = 0; i < 8; i++) {
      const s = i < 4 ? -1 : 1, k = i % 4, fazis = this.ut * 3.4 + (k + (s > 0 ? 1 : 0)) * Math.PI, a = (k - 1.5) * 0.52 + 0.22 * Math.sin(fazis) * this.megy, emel = Math.max(0, Math.cos(fazis)) * 0.35 * this.megy;
      const cx = s * Math.cos(a), cz = Math.sin(a) + 0.1; v1.set(cx * 0.35, 0.6, cz * 0.35); v2.set(cx * 1.15, 1.25 + emel, cz * 1.15); v3.set(cx * 1.9, 0.02 + emel, cz * 1.9);
      this.lab(i * 2, v1, v2); this.lab(i * 2 + 1, v2, v3);
    }
    this.labak.instanceMatrix.needsUpdate = true;
  }
  private lab(n: number, a: Vector3, b: Vector3): void {
    const d = P1.copy(b).sub(a), l = d.length();
    this.labak.setMatrixAt(n, m1.compose(P2.copy(a).addScaledVector(d, 0.5), q1.setFromUnitVectors(ELORE, d.normalize()), P3.set(1, 1, l)));
  }
}
const P1 = new Vector3(), P2 = new Vector3(), P3 = new Vector3(), ELORE = new Vector3(0, 0, 1);
