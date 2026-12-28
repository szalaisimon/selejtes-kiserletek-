import { BackSide, ConeGeometry, Color, Float32BufferAttribute, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Etel, Sztar } from '../../shared/etelek.ts';
import { box, cap, ink, oval, pulse, put, white } from '../asztal.ts';
import { smooth } from '../kozos.ts';

interface Alkat {
  szor: string; arny: string; hab: string; arc: string;
  /** A test féltengelyei. */ r: [number, number, number];
  /** Szőrpamacsok száma, hossza. */ db: number; hossz: number;
  /** Konor ráérős, Kolen kapkod. */ tempo: number;
}
const ALKAT: Record<Sztar, Alkat> = {
  konor: { szor: '#a5e3cb', arny: '#84cdb3', hab: '#d8f5e9', arc: '#f7c3c0', r: [2.35, 2.5, 1.95], db: 3600, hossz: 0.6, tempo: 0.75 },
  kolen: { szor: '#ffc6a4', arny: '#f2aa84', hab: '#ffe6d3', arc: '#f9a9a0', r: [1.55, 1.85, 1.35], db: 2400, hossz: 0.44, tempo: 1.5 },
};
/** Milyen hosszú a puki, és hány lökés van benne: a test pontosan a hangra mozog. A párja: src/display/pukik.ts. */
const HOSSZ: Record<Etel, number> = { pizza: 1.06, hus: 0.72, leves: 1.06, krumpli: 0.72, hal: 0.26 };

/**
 * Bolyhos golyó: rengeteg apró pamacs egyetlen rajzolással. A bundát a gravitáció és egy kis kócosság fésüli.
 * A pamacsok a test felületéről kapják a fényt, ettől puhák és nem pikkelyesek. A `nyirt` mondja meg, hol rövid (0-1) a szőr.
 */
function bunda(root: Object3D, r: readonly number[], db: number, hossz: number, szinek: readonly string[], nyirt: (x: number, y: number, z: number) => number = () => 1): InstancedMesh {
  const cone = new ConeGeometry(0.105, 1, 5, 1, true).translate(0, 0.42, 0), hely = cone.getAttribute('position'), feny: number[] = [], arny: number[] = [];
  for (let i = 0; i < hely.count; i++) { const v = 0.8 + 0.26 * Math.min(1, Math.max(0, hely.getY(i))); feny.push(0, 1, 0); arny.push(v, v, v); }
  cone.setAttribute('normal', new Float32BufferAttribute(feny, 3));
  cone.setAttribute('color', new Float32BufferAttribute(arny, 3));
  const mesh = new InstancedMesh(cone, new MeshStandardMaterial({ roughness: 1, vertexColors: true }), db);
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), n = new Vector3(), s = new Vector3(), c = new Color(), e = new Euler();
  for (let i = 0; i < db; i++) {
    const y = 1 - (2 * (i + 0.5)) / db, w = Math.sqrt(1 - y * y), a = i * 2.39996, zaj = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, zaj2 = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1;
    at.set(Math.cos(a) * w * r[0], y * r[1], Math.sin(a) * w * r[2]);
    n.set(at.x / r[0] ** 2, at.y / r[1] ** 2, at.z / r[2] ** 2).normalize();
    n.y -= 0.5 * w; n.x += 0.34 * (zaj - 0.5); n.z += 0.34 * (zaj2 - 0.5);
    q.setFromUnitVectors(up, n.normalize()).multiply(new Quaternion().setFromEuler(e.set(0, zaj * 6, 0)));
    const l = hossz * (0.75 + 0.5 * zaj) * nyirt(at.x / r[0], y, at.z / r[2]);
    s.set(1 + 0.6 * zaj2, l, 1 + 0.6 * zaj2);
    mesh.setMatrixAt(i, m.compose(at.multiplyScalar(0.94), q, s));
    mesh.setColorAt(i, c.set(szinek[Math.floor(zaj2 * 2.999)]).multiplyScalar(0.96 + 0.08 * zaj));
  }
  // Az árnyékot a test adja, a szőrszálaké csak számolás volna.
  mesh.frustumCulled = false;
  root.add(mesh);
  return mesh;
}

export interface Jatek {
  /** Mióta pukizik ettől, vagy null. */ etel: Etel | null; t: number;
  /** 0-1: mennyire eszik most. */ eszik: number;
  /** Hová néz: -1 bal, 1 jobb, és fel-le. */ nez: number; fel: number;
  /** A másik most pukizott: kuncog, és legyez. */ kuncog: number;
  /** 0-1: mennyire hajol meg. */ hajol: number;
  /** 0-1: örül, tapsol. */ orul: number;
  /** 0-1: elpirul. */ pir: number;
}

/** Egy sztár. Az origója a feneke közepe, a kamera felé néz. */
export function szorny(root: Object3D, ki: Sztar) {
  const { szor, arny, hab, arc, r, db, hossz, tempo } = ALKAT[ki], nagy = ki === 'konor';
  const g = put(root, new Group()), test = put(g, new Group()), [rx, ry, rz] = r, kozep = ry * 0.98;
  const has = put(test, new Group(), 0, kozep, 0);
  has.add(new Mesh(new SphereGeometry(1, 28, 20), new MeshStandardMaterial({ color: arny, roughness: 1 })));
  has.children[0].scale.set(rx * 0.97, ry * 0.97, rz * 0.97);
  has.children[0].castShadow = true;
  // Az arc és az előke helyén rövid a bunda, különben benőné a mosolyt.
  bunda(has, r, db, hossz, [szor, szor, hab], (x, y, z) => (z < 0 ? 1 : Math.max(0.12, smooth((Math.hypot(x / 0.72, (y - 0.12) / 0.62) - 0.72) / 0.5)) * (y < -0.1 && Math.abs(x) < 0.55 ? 0.12 : 1)));

  // Arc: a szemek nagyok és messziről is olvashatók.
  const fej = put(has, new Group(), 0, ry * (nagy ? 0.3 : 0.26), rz * 0.86), sz = nagy ? 0.62 : 0.56, tav = nagy ? 0.72 : 0.58;
  const szemek = [-1, 1].map((s) => {
    const szem = put(fej, new Group(), s * tav, 0.22, 0.16);
    oval(szem, white, 0, 0, 0, sz, sz * (nagy ? 1 : 1.16), sz * 0.72);
    const bogar = put(szem, new Group(), 0, 0, sz * 0.62);
    oval(bogar, ink, 0, 0, 0, sz * 0.5, sz * 0.54, sz * 0.24);
    oval(bogar, white, -sz * 0.15, sz * 0.2, sz * 0.2, sz * 0.16, sz * 0.16, sz * 0.08);
    // Konor félig lehunyt, elégedett szemhéja, Kolen huncut szemöldöke.
    const pilla = put(fej, new Group(), s * tav, 0.22 + sz * (nagy ? 0.74 : 1.42), 0.42);
    oval(pilla, arny, 0, 0, 0, sz * (nagy ? 0.98 : 0.6), sz * (nagy ? 0.42 : 0.15), sz * (nagy ? 0.56 : 0.2)).rotation.z = -s * (nagy ? 0.12 : 0.26);
    return { szem, bogar, pilla };
  });
  const orr = oval(fej, arny, 0, -0.32, 0.44, nagy ? 0.36 : 0.24, nagy ? 0.27 : 0.2, 0.26);
  const pofi = [-1, 1].map((s) => oval(fej, arc, s * (tav + 0.52), -0.5, 0.02, 0.42, 0.33, 0.24));
  const mosoly = put(fej, new Group(), 0, -0.58, 0.36);
  const iv = put(mosoly, new Mesh(new TorusGeometry(nagy ? 0.62 : 0.56, 0.075, 8, 28, Math.PI * 0.86), new MeshBasicMaterial({ color: ink })));
  iv.rotation.z = Math.PI * 1.07;
  for (const x of nagy ? [-0.3, 0.3] : [0.18]) box(mosoly, white, x, -0.55, 0.03, 0.23, 0.27, 0.12, 0.05);
  const o = oval(fej, ink, 0, -0.98, 0.34, 0.3, 0.3, 0.12);
  // Előke, mert ez mégiscsak egy vacsora.
  const elo = put(has, new Group(), 0, -ry * 0.6, rz * 0.94);
  elo.rotation.x = -0.1;
  box(elo, white, 0, -0.1, 0.2, rx * 0.92, ry * 0.58, 0.12, 0.06);
  box(elo, nagy ? '#c8efdf' : '#ffdcc6', 0, -ry * 0.29, 0.22, rx * 0.92, 0.16, 0.12, 0.05);
  for (const s of [-1, 1]) oval(elo, white, s * rx * 0.16, ry * 0.22, 0.28, rx * 0.17, 0.17, 0.1).rotation.z = s * 0.35;
  oval(elo, nagy ? '#a5e3cb' : '#ffc6a4', 0, ry * 0.22, 0.33, 0.13);

  if (nagy) for (const s of [-1, 1]) {
    // Két lekerekített szarv, mint egy nagyon udvarias bölényé.
    const szarv = put(has, new Group(), s * rx * 0.55, ry * 0.86, 0.1);
    szarv.rotation.z = -s * 0.5;
    oval(szarv, '#fff3d9', 0, 0.12, 0, 0.3, 0.5, 0.3); oval(szarv, '#f2dfb8', s * 0.06, 0.5, 0, 0.19, 0.28, 0.19);
  }
  const csapok = nagy ? [] : [-1, 0, 1].map((s) => {
    const csap = put(has, new Group(), s * 0.42, ry * 0.92, 0);
    csap.rotation.z = -s * 0.42;
    cap(csap, arny, 0, 0.42, 0, 0.075, 0.9).rotation.x = 0;
    oval(csap, hab, 0, 0.95, 0, 0.24);
    return csap;
  });
  if (!nagy) for (const s of [-1, 1]) { const f = oval(has, szor, s * rx * 1.02, ry * 0.42, 0, 0.5, 0.36, 0.2); f.rotation.z = s * 0.5; oval(has, arc, s * rx * 1.04, ry * 0.41, 0.12, 0.3, 0.2, 0.14).rotation.z = s * 0.5; }

  // Mancsok: az asztal szélén pihennek, tapsolnak, legyeznek.
  const mancs = [-1, 1].map((s) => {
    const kar = put(test, new Group(), s * rx * 0.86, kozep * 0.86, rz * 0.45), kez = put(kar, new Group(), 0, -ry * 0.5, 0.75);
    oval(kar, arny, 0, -ry * 0.24, 0.36, rx * 0.2, ry * 0.36, rx * 0.2).rotation.x = -0.85;
    bunda(kez, [rx * 0.27, rx * 0.22, rx * 0.27], nagy ? 320 : 240, hossz * 0.5, [szor, hab, szor]);
    oval(kez, arny, 0, 0, 0, rx * 0.26, rx * 0.21, rx * 0.26);
    for (const u of [-1, 0, 1]) oval(kez, hab, u * rx * 0.15, -0.06, rx * 0.29, rx * 0.085);
    return { kar, kez };
  });
  for (const s of [-1, 1]) oval(test, arny, s * rx * 0.42, 0.18, rz * 0.62, rx * 0.34, 0.27, rx * 0.44);

  let look = 0, up = 0;
  return {
    g,
    /** Itt jön ki a felhő. */
    farol: { x: (nagy ? 1 : -1) * rx * 0.95, y: 0.9 },
    update(time: number, dt: number, j: Jatek) {
      const k = 1 - Math.exp(-dt * 9);
      look += (j.nez - look) * k; up += (j.fel - up) * k;
      const len = j.etel ? HOSSZ[j.etel] * (nagy ? 1 : 0.74) : 1, u = j.etel ? j.t / len : 9, megy = u < 1 ? smooth(u * 9) * (1 - smooth((u - 0.86) / 0.14)) : 0;
      const lelegzik = Math.sin(time * 1.9 * tempo);
      let sx = 1 + 0.012 * lelegzik, sy = 1 - 0.014 * lelegzik, ugras = 0, raz = 0;
      // Minden puki más mozdulat, a hanggal egy ütemben.
      if (megy > 0) {
        if (j.etel === 'pizza') { sy += 0.17 * smooth((u - 0.1) / 0.75) * megy; sx -= 0.08 * smooth((u - 0.1) / 0.75) * megy; raz = 0.012 * Math.sin(time * 80); }
        else if (j.etel === 'hus') { raz = 0.05 * Math.sin(time * 71) * Math.sin(time * 47 + 1); sy += 0.045 * Math.sin(time * 93) * megy; }
        else if (j.etel === 'leves') { const b = Math.sin(u * TAU * (u < 0.6 ? 6 : 12)); sy += 0.06 * b * megy; sx -= 0.05 * b * megy; }
        else if (j.etel === 'krumpli') { const b = Math.abs(Math.sin(u * Math.PI * 9)); ugras = 0.17 * b * megy; sy -= 0.05 * (1 - b) * megy; }
        else { sy -= 0.16 * smooth(u * 3) * megy; sx += 0.12 * smooth(u * 3) * megy; }
      }
      // Utána elégedetten visszahuppan.
      const huss = u >= 1 && u < 3 ? Math.exp(-(u - 1) * len * 6) * Math.sin((u - 1) * len * 26) : 0;
      sy += 0.05 * huss;
      const nevet = j.kuncog * Math.abs(Math.sin(time * 11)) * 0.05, taps = j.orul * Math.abs(Math.sin(time * 7 * tempo));
      test.scale.set(sx, sy - nevet, sx);
      test.position.y = ugras + 0.24 * taps;
      // Fél fenékre dől, ahogy illik.
      const dol = megy * (nagy ? -0.13 : 0.17);
      test.rotation.set(0.66 * j.hajol, 0.2 * look, dol + raz + 0.02 * Math.sin(time * 1.3 * tempo));
      fej.position.x = 0.12 * look;
      const pislog = 1 - 0.93 * pulse((time * (nagy ? 0.8 : 1.15) + (nagy ? 0 : 1.7)) % 3.4, 1.1, 0.16), hunyor = Math.max(megy * (nagy ? 0.75 : 0.5), j.kuncog * 0.55, j.hajol * 0.9);
      szemek.forEach(({ szem, bogar, pilla }, i) => {
        szem.scale.y = Math.max(0.09, pislog * (1 - hunyor));
        bogar.position.x = 0.3 * sz * look; bogar.position.y = 0.3 * sz * up;
        pilla.position.y = 0.22 + sz * (nagy ? 0.78 - 0.45 * hunyor : 1.42 + 0.22 * i - 0.4 * hunyor + 0.12 * Math.sin(time * 2.4 + i));
      });
      const fuj = Math.max(megy, j.eszik * (0.5 + 0.5 * Math.sin(time * 24))), pir = 1 + 0.55 * fuj + 0.3 * j.pir;
      pofi.forEach((p) => p.scale.set(0.42 * pir, 0.33 * pir, 0.24 + 0.22 * fuj));
      const nyit = megy > 0.05 || j.eszik > 0.05;
      mosoly.visible = !nyit;
      mosoly.scale.setScalar(1 + 0.18 * Math.max(j.orul, j.kuncog));
      o.visible = nyit;
      const szaj = j.eszik ? 0.14 + 0.2 * Math.abs(Math.sin(time * 12)) : 0.16 + 0.14 * megy + 0.04 * Math.sin(time * 60);
      o.scale.set(j.eszik ? 0.34 : szaj, szaj, 0.12);
      orr.position.y = -0.32 + 0.03 * Math.sin(time * 5) * j.kuncog;
      csapok.forEach((c, i) => { c.rotation.x = 0.16 * Math.sin(time * 5.5 + i * 1.7) + 0.35 * megy * Math.sin(time * 40 + i) - 0.3 * j.hajol; });
      mancs.forEach(({ kar, kez }, i) => {
        const s = i ? 1 : -1, legyez = j.kuncog * (i === (nagy ? 1 : 0) ? 1 : 0), dob = Math.max(0, Math.sin(time * 4 * tempo + i * 1.4)) * 0.05 * (1 - megy);
        kar.rotation.set(-1.2 * legyez - 1.15 * j.orul - 0.5 * j.eszik * (0.5 + 0.5 * Math.sin(time * 13 + i * 3)) - dob * 4 + 0.35 * megy, 0, s * (0.12 - 0.35 * j.orul * (0.4 + 0.6 * Math.sin(time * 14 * tempo)) + 0.3 * megy) + s * 0.25 * legyez);
        kez.rotation.set(0, 0, legyez * 0.7 * Math.sin(time * 19));
      });
    },
  };
}
const TAU = Math.PI * 2;
/** Vékony, sötét körvonal egy alakhoz: a felhők formája így messziről és színek nélkül is olvasható. */
export const kontur = new MeshBasicMaterial({ color: '#5d7f99', side: BackSide });
