import { Box3, Euler, MathUtils, Matrix4, Quaternion, Vector3, type InstancedMesh, type Object3D, type PerspectiveCamera, type Sprite } from 'three';

/** Ennyi idő alatt nő elő, ami megjelenik, zsugorodik el, ami eltűnik, és csúszik a helyére, amit egyik képkockáról a másikra odébb tettek. */
const BE = 0.2, KI = 0.13, CSUSZ = 0.24;
/** Ekkora ugrás (egység, illetve radián) már nem mozgás, hanem áthelyezés. */
const UGRAS = 0.3, FORDUL = 0.45;
/** A kép magasságának ekkora része fölött díszlet: az nem pattan elő, azt az átmenet takarja. */
const NAGY = 0.62;
/** Ekkora méret alatt az elem gyakorlatilag nem látszik: a körbejáró por, füst, buborék itt kezd új kört, ezt nem kell odacsúsztatni. */
const ALIG = 0.03;

interface Emlek {
  /** Járt-e itt az előző képkocka. Ami most került elő egy rejtett szülővel együtt, annak nincs múltja. */
  kocka: number;
  lat: boolean;
  /** Amit a játék adott: ezt kapja vissza a következő állapot előtt. */
  p: Vector3; q: Quaternion; s: Vector3; r: Euler;
  /** Az előző képkocka lépése. */
  v: Vector3; w: number; n: number;
  /** A maradék eltérés, amely nullára csökken. */
  dp: Vector3; dq: Quaternion; ds: Vector3;
  /** A méret az utolsó átméretezés előtt: a simított méret ennél és a mostaninál sosem nagyobb. */
  regi: Vector3;
  hatra: number;
  /** 0-1: mennyire nőtt elő. `ki`: épp elzsugorodik. */
  nott: number; ki: boolean; ujra: boolean;
  modosult: boolean;
  /** A doboz közepe és sugara a saját egységeiben. A közép csak akkor kell, ha az elem nem a saját origója körül van. */
  kozep: Vector3 | null; sugar: number;
}

const doboz = new Box3(), inv = new Matrix4(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), EGY = new Quaternion();
/** Kicsit túllendül, aztán beáll. */
const pattan = (t: number) => { const u = t - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; };
/** Méretváltozás logaritmusban, és egyforma-e kettő. */
const arany = (most: number, elobb: number) => Math.log(Math.max(1e-3, most) / Math.max(1e-3, elobb));
const tart = (d: number, regi: number, most: number) => Math.min(Math.exp(d), Math.max(1, regi / Math.max(1e-6, most)));
const egy = (a: number, b: number) => Math.abs(a - b) < 0.1;
const lep = (t: number) => t * t * (3 - 2 * t);

/**
 * A folytonosság közös gondja: a játékok csak azt mondják meg, mi hol van, a váltásokat ez a réteg simítja el.
 * Az állapot és a rajzolás között dolgozik, a játék a következő képkockában a saját értékeit látja viszont.
 * Ami ne simuljon (például mert maga a hirtelen váltás a jel), annak `userData.nyers = true`.
 */
export class Sima {
  private kocka = 0;
  private readonly emlek = new WeakMap<Object3D, Emlek>();
  private readonly nyulkalt: { o: Object3D; e: Emlek }[] = [];
  private readonly valtok: { o: Object3D; e: Emlek; be: boolean }[] = [];
  private elso = true;

  /** Új jelenet: ami most látszik, az onnan indul, nem pattan elő. */
  tiszta(): void { this.vissza(); this.elso = true; this.kocka += 2; }

  /** A játék frissítése előtt: minden visszakapja, amit a játék adott neki. */
  vissza(): void {
    for (const { o, e } of this.nyulkalt) {
      // A szögeket is vissza kell adni: a játékok gyakran csak az egyiket írják, és a kvaternióból visszaszámolt hármas más lehet.
      o.position.copy(e.p); o.rotation.copy(e.r); o.scale.copy(e.s); o.visible = e.lat;
      e.modosult = false;
    }
    this.nyulkalt.length = 0;
  }

  /** A játék frissítése után. */
  simit(gyokerek: readonly Object3D[], cam: PerspectiveCamera, dt: number): void {
    this.kocka++;
    this.valtok.length = 0;
    for (const g of gyokerek) this.jar(g, cam, dt);
    this.elso = false;
    this.cserek();
    for (const { o, e, be } of this.valtok) {
      if (be) { e.nott = 0; e.ki = false; } else { e.ki = true; e.nott = Math.min(e.nott, 1); }
      this.rajzol(o, e, dt);
    }
  }

  private jar(o: Object3D, cam: PerspectiveCamera, dt: number): void {
    if (o.userData.nyers) return;
    let e = this.emlek.get(o);
    if (!e) {
      e = { kocka: 0, lat: o.visible, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), r: o.rotation.clone(), v: new Vector3(), w: 0, n: 0, dp: new Vector3(), dq: new Quaternion(), ds: new Vector3(), regi: new Vector3(), hatra: 0, nott: 1, ki: false, ujra: false, modosult: false, kozep: null, sugar: -1 };
      this.emlek.set(o, e);
    }
    const friss = this.elso || e.kocka !== this.kocka - 1, volt = e.lat;
    e.kocka = this.kocka;
    if (friss) { e.lat = o.visible; e.p.copy(o.position); e.q.copy(o.quaternion); e.r.copy(o.rotation); e.s.copy(o.scale); e.v.set(0, 0, 0); e.w = e.n = 0; e.hatra = 0; e.nott = 1; e.ki = false; if (o.visible) this.gyerekek(o, cam, dt); return; }
    if (!o.visible) {
      if (volt) { e.lat = false; if (e.nott > 0.05 && this.lehet(o, e, cam)) this.valtok.push({ o, e, be: false }); }
      else if (e.ki) this.rajzol(o, e, dt);
      return;
    }
    e.lat = true;
    if (!volt && e.ki) { e.ki = false; this.ugrik(o, e, cam); this.rajzol(o, e, dt); } // Még el sem tűnt egészen: onnan folytatja.
    else if (!volt) {
      // Amíg rejtve volt, bárhová kerülhetett: onnan indul, ahol most van.
      e.p.copy(o.position); e.q.copy(o.quaternion); e.r.copy(o.rotation); e.s.copy(o.scale); e.v.set(0, 0, 0); e.w = e.n = 0; e.hatra = 0;
      if (this.lehet(o, e, cam)) this.valtok.push({ o, e, be: true }); else { e.nott = 1; e.ki = false; }
    } else {
      this.ugrik(o, e, cam);
      if (e.hatra > 0 || e.nott < 1) this.rajzol(o, e, dt);
    }
    this.gyerekek(o, cam, dt);
  }
  private gyerekek(o: Object3D, cam: PerspectiveCamera, dt: number): void {
    if ((o as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return;
    for (const c of o.children) this.jar(c, cam, dt);
  }

  /** Az áthelyezést megkülönbözteti a mozgástól: az ugrás sokkal nagyobb, mint az előző lépés. */
  private ugrik(o: Object3D, e: Emlek, cam: PerspectiveCamera): void {
    const lepes = v3.copy(o.position).sub(e.p), hossz = lepes.length(), elobb = e.v.length();
    let hely = false;
    if (hossz > UGRAS && hossz > 3 * elobb + 0.12 && Math.min(o.scale.y, e.s.y) > ALIG * Math.max(1, e.s.y)) {
      const hol = this.kepen(o, cam);
      if (hol && hossz * hol.meret < 0.75) hely = true;
      else if (hol && this.lehet(o, e, cam)) e.nott = 0; // A kép másik végén kezdi újra: ott nő elő.
    }
    const fok = o.quaternion.angleTo(e.q), fordul = hely || (fok > FORDUL && fok > 3 * e.w + 0.2);
    // Csak az számít átméretezésnek, ami egyformán nőtt: mindhárom tengelyen, vagy lapos elemnél kettőn. A lapulás, nyúlás, pislogás a játék saját mozdulata.
    const x = arany(o.scale.x, e.s.x), y = arany(o.scale.y, e.s.y), z = arany(o.scale.z, e.s.z), nagyit = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    const egyforma = (egy(x, y) && (egy(y, z) || egy(z, 0))) || (egy(x, z) && egy(y, 0)) || (egy(y, z) && egy(x, 0));
    const meret = egyforma && nagyit > 0.22 && nagyit > 3 * e.n + 0.08 && Math.min(o.scale.x, o.scale.y, o.scale.z) > 1e-3;
    if (hely || fordul || meret) {
      // Az óra közös és újraindul: előbb minden régi eltérésből csak annyi marad, amennyi még hátravolt, különben a rég lecsengett is visszarúgna.
      const m = this.maradt(e);
      e.dp.multiplyScalar(m); e.dq.slerp(EGY, 1 - m); e.ds.multiplyScalar(m); e.hatra = CSUSZ;
      if (hely) e.dp.sub(lepes).add(e.v);
      if (fordul) e.dq.premultiply(q1.copy(o.quaternion).invert().multiply(e.q));
      if (meret) { e.ds.sub(v1.set(x, y, z)); e.regi.copy(e.s); }
    }
    if (nagyit > 0.22 && !egyforma) e.ds.set(0, 0, 0);
    e.v.copy(o.position).sub(e.p); e.w = fok; e.n = nagyit;
    e.p.copy(o.position); e.q.copy(o.quaternion); e.r.copy(o.rotation); e.s.copy(o.scale);
  }
  private maradt(e: Emlek): number { return e.hatra > 0 ? lep(e.hatra / CSUSZ) : 0; }

  private rajzol(o: Object3D, e: Emlek, dt: number): void {
    if (!e.modosult) { e.modosult = true; this.nyulkalt.push({ o, e }); }
    if (e.ki) { e.nott = Math.max(0, e.nott - dt / KI); if (e.nott <= 0) { e.ki = false; o.visible = false; return; } o.visible = true; }
    else if (e.nott < 1) e.nott = Math.min(1, e.nott + dt / BE);
    if (e.hatra > 0) e.hatra = Math.max(0, e.hatra - dt);
    const m = this.maradt(e), k = Math.max(0.001, e.ki ? lep(e.nott) : pattan(e.nott));
    o.position.copy(e.p); o.quaternion.copy(e.q); o.scale.copy(e.s);
    if (m > 0) { o.position.addScaledVector(e.dp, m); o.quaternion.multiply(q1.identity().slerp(e.dq, m)); }
    if (k !== 1 || m > 0) {
      v2.set(k * tart(e.ds.x * m, e.regi.x, e.s.x), k * tart(e.ds.y * m, e.regi.y, e.s.y), k * tart(e.ds.z * m, e.regi.z, e.s.z));
      o.scale.multiply(v2);
      // Ami nem a saját origója körül áll, az is a közepe körül nőjön.
      if (e.kozep) o.position.add(v1.copy(e.kozep).multiply(e.s).multiply(v2.set(1 - v2.x, 1 - v2.y, 1 - v2.z)).applyQuaternion(o.quaternion));
    }
  }

  /** Mekkora a képen, és rajta van-e. `meret`: egy egység a kép magasságában mérve, a szülője méretével együtt. */
  private kepen(o: Object3D, cam: PerspectiveCamera): { meret: number } | null {
    if (o.parent) v1.copy(o.position).applyMatrix4(o.parent.matrixWorld); else v1.copy(o.position);
    const tav = v1.distanceTo(cam.position), nagyit = o.parent ? v2.setFromMatrixColumn(o.parent.matrixWorld, 1).length() : 1;
    v1.project(cam);
    return v1.z < 1 && Math.abs(v1.x) < 1.15 && Math.abs(v1.y) < 1.15 ? { meret: nagyit / (2 * tav * Math.tan(cam.fov * Math.PI / 360)) } : null;
  }
  private lehet(o: Object3D, e: Emlek, cam: PerspectiveCamera): boolean {
    if (e.sugar < 0) this.mer(o, e);
    if (!e.sugar) return false;
    const hol = this.kepen(o, cam) ?? (e.kozep ? { meret: 0.03 } : null);
    return !!hol && 2 * e.sugar * Math.max(e.s.x, e.s.y, e.s.z) * hol.meret < NAGY;
  }
  private mer(o: Object3D, e: Emlek): void {
    if ((o as Sprite).isSprite) { e.sugar = 0.5; return; }
    if ((o as InstancedMesh).isInstancedMesh) { e.sugar = 0; return; }
    const lat = o.visible; o.visible = true; o.updateWorldMatrix(true, true);
    doboz.setFromObject(o); o.visible = lat;
    if (doboz.isEmpty()) { e.sugar = 0; return; }
    const nagyit = Math.max(1e-4, v2.setFromMatrixColumn(o.matrixWorld, 1).length());
    doboz.getSize(v1); e.sugar = v1.length() / 2 / nagyit;
    if (Math.abs(o.matrixWorld.determinant()) < 1e-9) { e.sugar = -1; return; }
    doboz.getCenter(v1).applyMatrix4(inv.copy(o.matrixWorld).invert());
    e.kozep = v1.length() > e.sugar * 0.6 ? v1.clone() : null;
  }

  /** Ha ugyanott egyszerre tűnik el valami és kerül elő más (egészből darabok, csukott szemből nyitott), az csere: ott a hirtelen váltás a helyes. */
  private cserek(): void {
    const { valtok } = this, n = valtok.length;
    if (n < 2 || n > 60) return;
    const hely = valtok.map(({ o, e }) => { const p = new Vector3(); if (e.kozep) p.copy(e.kozep).multiply(e.s).applyQuaternion(e.q); p.add(e.p); if (o.parent) p.applyMatrix4(o.parent.matrixWorld); return p; });
    const csere = new Set<number>();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (valtok[i].be || !valtok[j].be) continue;
      const a = valtok[i].e.sugar * valtok[i].e.s.y, b = valtok[j].e.sugar * valtok[j].e.s.y;
      if (hely[i].distanceTo(hely[j]) < 0.6 * Math.max(a, b) && a < 4 * b && b < 6 * a) { csere.add(i); csere.add(j); }
    }
    for (const i of csere) { const { e } = valtok[i]; e.nott = valtok[i].be ? 1 : 0; e.ki = false; }
    this.valtok.splice(0, n, ...valtok.filter((_, i) => !csere.has(i)));
  }

  /** Mennyire van elő egy elem (0-1), a hozzá tartozó, külön rajzolt részekhez. */
  arany(o: Object3D): number { const e = this.emlek.get(o); return e ? MathUtils.clamp(e.nott, 0, 1) : 1; }
}
