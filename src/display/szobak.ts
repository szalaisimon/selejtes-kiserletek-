import { Group, MeshStandardMaterial, PointLight, Vector3 } from 'three';
import { smooth } from '../minigames/kozos.ts';
import { box, oval, put, rim, cap } from '../minigames/asztal.ts';
import { GOAL, walkAt, type BoardState, type Organ, type Room } from '../shared/palya.ts';
import type { Shot } from '../minigames/view.ts';
import type { Seat } from './palya.ts';

const height = 100,
  gold = '#cb8740',
  flesh = '#883947',
  ivory = '#ecd69c';
const glow = (color: string) => new MeshStandardMaterial({ color, emissive: color, toneMapped: false });
const flame = glow('#ffda72'),
  spark = glow('#a7faff');
/** A szoba saját színpad. A bejárat és a kijárat a külső gombokra van kötve. */
function trail(k: number, n: number, brain: boolean) {
  if (brain) {
    if (n === 7 && k >= 0 && k < n)
      return [
        [-7.6, 1.08],
        [-4.7, 3.1],
        [-4.1, -1.23],
        [0, -1.94],
        [4.12, -1.26],
        [7.2, 1.62],
        [0, 1.7],
      ][k];
    const a = (k / (n - 2)) * Math.PI * 1.28 - 0.14 * Math.PI;
    return k === n - 1 ? [0, 1.7] : [-6.84 * Math.cos(a), 0.98 - 2.65 * Math.sin(a)];
  }
  return [(k - (n - 1) / 2) * (n > 5 ? 2.54 : 3.1), 1.08 * Math.cos(k * Math.PI)];
}
function makeRoom(organ: Organ) {
  const root = new Group(),
    mouth = organ === 'szaj',
    brain = organ === 'agy';
  root.position.y = height;
  const pool = brain ? '#21152f' : mouth ? '#581e2c' : '#657a22';
  box(root, pool, 0, -2.14, 0, 66, 2, 64);
  const lights = [-1, 1].map((side) => put(root, new PointLight('#ff8c43', 48, 16), side * 7, 3, -2));
  const flames: ReturnType<typeof oval>[] = [];
  for (const side of [-1, 1]) {
    for (let n = 0; n < 3; n++) {
      const x = side * (8.4 + n * 0.66),
        z = -2.9 + n * 0.8,
        h = 1.6 + n * 0.53;
      cap(root, ivory, x, h / 2 - 1, z, 0.23, h).rotation.x = 0;
      flames.push(oval(root, ivory, x, h - 0.72, z, 0.135, 0.37, 0.135));
      flames.at(-1)!.material = flame;
    }
  }
  // Egymásba érő, nedves redők a hátsó és az oldalfalakon.
  for (let j = 0; j < 3; j++)
    for (let n = -12; n <= 12; n++) {
      const a = n * 0.16 + 0.055 * j;
      const m = oval(
        root,
        brain ? ['#512240', '#783349', '#963c55'][j] : ['#360f21', '#5a2430', '#742837'][j],
        (14 - j) * Math.sin(a),
        5 - j * 2.7,
        -(11 - j) * Math.cos(a),
        2.6,
        3.8,
        2.1,
      );
      m.rotation.z = Math.sin(n) * 0.32;
    }
  const pivot = put(root, new Group(), 0, 6.6, -6);
  const ripples=Array.from({length:7},(_,i)=>{
    const wave=rim(root,brain?'#7bc7cb':mouth?'#eca799':'#c3d950',0,0,0,1,.038);
    wave.rotation.x=-Math.PI/2;
    return wave;
  });
  const motes: ReturnType<typeof oval>[] = [];
  if (mouth) {
    oval(root, '#b74757', 0, -1.4, 1, 9, 1.44, 6);
    oval(root, '#cf6272', 0, -0.8, 3, 7.1, 1, 3.5);
    for (let j = -5; j <= 5; j++) {
      const x = j * 1.95,
        z = -6.1 + Math.abs(j) ** 2 * 0.18;
      if (j) box(root, ivory, x, 3.8 + Math.cos(j) * 0.25, z, 1.96, 2.85, 2, 0.64).rotation.z = j * 0.052;
      if (j % 2) oval(root, '#a5cfcd', x + 0.81, 1.46, z, 0.082, 1.73, 0.082);
    }
    oval(pivot, flesh, 0, -1.3, 0, 0.49, 2, 0.5);
    oval(pivot, '#ce5355', 0, -3.1, 0, 0.94, 1.32, 0.93);
  } else if (brain) {
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const x = side * (1.15 + i * 0.79),
          y = 1.7 + 0.9 * Math.cos(i * 0.5),
          z = -4.5;
        oval(root, '#bf6477', x, y, z, 1.16, 2.6, 1.25).rotation.z = side * (0.35 + 0.3 * Math.sin(i));
        for (let k = 0; k < 3; k++) {
          const loop = rim(root, '#e28b88', x, y + k * 0.84 - 1, z + 1, 0.58, 0.23);
          loop.rotation.y = 0.72 * side;
          loop.scale.y = 0.74;
        }
      }
    for (let j = 0; j < 3; j++) rim(pivot, gold, 0, 0, 0, 1.3 + j * 0.24, 0.09).rotation.y = j;
    oval(pivot, ivory, 0, 0, 0, 0.48).material = spark;
  } else {
    // Félig megemésztett falat és egy gazdátlan szemüveg.
    for (const side of [-1, 1]) rim(root, gold, -6 + side * 0.86, -0.64, 4, 0.85, 0.11).rotation.x = -0.44;
    box(root, '#be894d', 6, -0.64, 4, 3, 0.8, 2, 0.35).rotation.z = 0.34;
    oval(root, '#edc897', 6, -0.27, 4, 1, 0.29, 0.74);
  }
  for (let n = 0; n < 42; n++) {
    const x = 10 * Math.sin(n * 48.1),
      z = 5 * Math.cos(n * 27.3);
    const m = oval(root, brain ? '#6fd8e9' : mouth ? '#dbb8ac' : '#c3d950', x, 0, z, 0.1);
    if (brain) m.material = spark;
    motes.push(m);
  }
  const rings = brain ? [0, 1, 2].map(() => rim(root, ivory, 0, 1, 1.7, 1, 0.04)) : [];
  for (const r of rings) {
    r.rotation.x = -Math.PI / 2;
    r.material = spark;
  }
  const stones = Array.from({ length: 7 }, (_, i) => {
    const tile = put(root, new Group());
    if (mouth) box(tile, ivory, 0, 0.17, 0, 2.34, 1.16, 2.2, 0.48);
    else if (brain) {
      oval(tile, '#994f64', 0, -0.13, 0, 1.43, 0.95, 1.4);
      rim(tile, gold, 0, 0.52, 0, 1, 0.12).rotation.x = -Math.PI / 2;
    } else if (i % 3 === 0) {
      cap(tile, '#a54b37', 0, -0.24, 0, 1.14, 1.9).rotation.x = 0;
      for (const y of [0.7, -0.87]) rim(tile, ivory, 0, y, 0, 1.15, 0.095).rotation.x = -Math.PI / 2;
      cap(tile, '#9b926c', 0, 0.66, 0, 1.08, 0.12).rotation.x = 0;
    } else if (i % 3 === 1) {
      box(tile, '#b87733', 0, 0.26, 0, 2.55, 0.88, 2.22, 0.28);
      box(tile, '#eabb68', 0, 0.68, 0, 2.19, 0.1, 1.91, 0.1);
      for (let k = 0; k < 3; k++) oval(tile, '#775432', Math.cos(k * 2) * 0.74, 0.72, Math.sin(k * 2) * 0.72, 0.19, 0.04, 0.19);
    } else {
      box(tile, '#4e4540', 0, 0.19, 0, 2.95, 0.96, 1.8, 0.46);
      box(tile, '#8e4533', -0.38, 0.46, 0, 1.84, 0.6, 1.65, 0.27);
      for (let k = 0; k < 3; k++) box(tile, ivory, k * 0.31 - 0.52, 0.762, 0, 0.1, 0.09, 1.24, 0.04);
    }
    rim(tile, ivory, 0, 0.78, 0, 0.77, 0.046).rotation.x = -Math.PI / 2;
    return tile;
  });
  root.visible = false;
  return {
    root,
    update(n: number, t: number, step:number, landing:number) {
      ripples.forEach((wave,i)=>{
        const u=(t*.57+i*.36)%1;
        const [x,z]=trail(i,n,brain);
        wave.position.set(x,mouth?.13:brain?.45:-1.08,z);
        wave.visible=i<n&&u<.91;
        wave.scale.set(1.05+u*.88,1.05+u*.72,.5);
      });
      rings.forEach((v, i) => {
        const u = (t * 0.84 + i / 3) % 1;
        v.scale.setScalar(1 + u * 1.16);
        v.position.y = 0.79 + 0.35 * u;
        v.visible = u < 0.8;
      });
      pivot.rotation.z = mouth ? Math.sin(t * 2.8) * 0.46 : t;
      if (brain) {
        pivot.position.y = 3.9 + 0.3 * Math.sin(t * 2);
        pivot.rotation.y = t * 1.7;
      }
      for (const [i, l] of lights.entries()) l.intensity = 50 + 7 * Math.sin(t * 13 + i);
      flames.forEach((f, i) => (f.scale.y = 0.34 + 0.09 * Math.sin(t * 13 + i)));
      motes.forEach((m, i) => {
        const u = (t * (0.33 + (i % 5) * 0.04) + i * 0.73) % 1;
        m.position.y = brain ? -1 + u * 6 : mouth ? 2.45 - u * 3.5 : -1.19 + u * 0.44;
        m.scale.setScalar(Math.sin(Math.PI * u) * (brain ? 0.059 : mouth ? 0.089 : 0.14 + 0.08 * (i % 4)));
      });
      stones.forEach((tile, i) => {
        const [x, z] = trail(i, n, brain);
        tile.visible = i < n;
        tile.position.set(x,.07*Math.sin(t*3+i)-(i===step?landing*.24:0),z);
        tile.rotation.z = Math.sin(i + t * 2) * 0.044;
      });
    },
  };
}
function index(room: Room, id: number) {
  return id === GOAL && room.organ === 'agy' ? room.steps.length : room.steps.indexOf(id);
}
export class Chambers {
  readonly root = new Group();
  readonly seats: Seat[] = [];
  shot: Shot | null = null;
  iris = 0;
  private rooms = new Map<Organ, ReturnType<typeof makeRoom>>();
  private symbols = [put(this.root, new Group()), put(this.root, new Group())];
  constructor() {
    const [nose, cross] = this.symbols;
    oval(nose, '#ec9779', 0, 0.34, 0, 0.47, 0.8, 0.42);
    for (const side of [-1, 1]) {
      oval(nose, '#e38667', side * 0.37, 0, 0.08, 0.37, 0.31, 0.36);
      oval(nose, '#562d39', side * 0.29, -0.06, 0.39, 0.148, 0.11, 0.08);
    }
    for (const a of [0, Math.PI / 2]) box(cross, ivory, 0, 0, 0, 1.49, 0.53, 0.42, 0.09).rotation.z = a;
    rim(cross, '#972b33', 0, 0, 0, 0.96, 0.15);
  }
  private doors = Array.from({ length: 3 }, () => {
    const door = put(this.root, new Group());
    oval(door, '#240f1a', 0, 0, 0, 1.12, 0.21, 1.12);
    for (let j = 0; j < 2; j++)
      rim(door, j ? gold : flesh, 0, 0.2 + j * 0.08, 0, 1.05 + j * 0.25, j ? 0.115 : 0.23).rotation.x = -Math.PI / 2;
    return door;
  });
  update(b: BoardState, t: number, time: number, seats: Seat[], spot: (id: number) => Vector3) {
    this.shot = null;
    this.iris=0;
    for (const r of this.rooms.values()) r.root.visible = false;
    this.doors.forEach((d, i) => {
      const room = b.plan.rooms[i];
      d.visible = !!room;
      if (room) d.position.copy(spot(room.entry)).y += 0.19;
      d.scale.setScalar(1 + 0.048 * Math.sin(4 * time));
    });
    this.symbols.forEach((v, n) => {
      const id = n ? b.plan.surgery : b.plan.sneeze;
      v.visible = id >= 0;
      if (v.visible) {
        v.position.copy(spot(id));
        if (b.at.some((at, j) => b.playing[j] && at === id)) v.position.x += 1.85;
        v.position.y += 1.4 + 0.22 * Math.sin(time * 3);
        v.rotation.set(-0.65, 0.3 * Math.sin(time * 2), 0);
      }
    });
    const i = b.turn;
    if (i === null || b.phase==='ut') return;
    const p = b.paths[i],
      a = p.length ? walkAt(t, p.length - 1) : 0,
      k = Math.floor(a),
      f = a - k;
    const id = p[k] ?? b.at[i],
      next = p[k + 1] ?? id;
    const room = b.plan.rooms.find((r) => index(r, f < 0.5 ? id : next) >= 0);
    // A kamra és a külső világ külön színpad. A nyílás pontosan a váltáskor záródik.
    if(b.plan.rooms.some(r=>(index(r,id)>=0)!==(index(r,next)>=0)))this.iris=smooth(1-Math.abs(2*f-1));
    if (!room) {
      // Ugrás a nyílásba, illetve kimászás az ellenkező irányban.
      const transition = b.plan.rooms.some((r) => index(r, id) !== -1 || index(r, next) !== -1);
      if (transition) {
        const u = Math.sin(f * Math.PI);
        const s = seats[i];
        s.scale *= 1 - 0.91 * u;
        s.y -= 1.55 * u;
        s.tilt += Math.PI * 0.36 * u;
      }
      return;
    }
    if (!this.rooms.has(room.organ)) {
      const r = makeRoom(room.organ);
      this.rooms.set(room.organ, r);
      this.root.add(r.root);
    }
    const r = this.rooms.get(room.organ)!,
      n = room.steps.length + Number(room.organ === 'agy');
    r.root.visible = true;

    const pos = (id: number) => (index(room, id) < 0 && room.exit === id ? n : index(room, id));
    const x = pos(id),
      y = pos(next),
      j = x + (y - x) * smooth(f);
    const landing=k>0&&k<p.length-1?Math.sin(Math.PI*Math.min(1,f*3.1)):0;
    r.update(n,time,x,landing);
    const zoom = x < 0 || x >= n ? 1 - f : y < 0 || y >= n ? f : 0;
    if (room.steps.includes(b.plan.sneeze)) {
      const [x, z] = trail(index(room, b.plan.sneeze), n, false);
      this.symbols[0].position.set(x, height + 1.6, z - 1.24);
    }
    for (const [slot, s] of seats.entries()) {
      const m = slot === i ? j : index(room, b.at[slot]);
      const v = (this.seats[slot] = { ...s });
      s.bump = 0;
      v.shown = s.shown && (slot === i || m >= 0);
      const [x1, z1] = trail(Math.floor(m), n, room.organ === 'agy'),
        [x2, z2] = trail(Math.ceil(m), n, room.organ === 'agy'),
        u = m - Math.floor(m);
      v.x = x1 + (x2 - x1) * u;
      v.z = z1 + (z2 - z1) * u;
      if (slot !== i && v.shown) {
        const same = b.at.flatMap((id, n) => (b.playing[n] && id === b.at[slot] ? [n] : []));
        const side = same.indexOf(slot) - (same.length - 1) / 2;
        v.x += side * 0.94;
        // A hátul, közvetlenül a lépő mögött álló figurák félrehúzódnak.
        if (Math.abs(v.x - x1) < 1.17 && v.z < z1) v.x += v.x < x1 ? -1 : 1;
      }
      v.y = height + 0.81 + 0.07 * Math.sin(time * 3 + m);
      if (slot === i) {
        const hop=b.phase==='tusszentes'?2.28*Math.sin(Math.PI*a/(p.length-1)):Math.sin(Math.PI*f)*1.5;
        v.y+=hop-.24*landing;
        if(b.phase!=='tusszentes')v.tilt=-.17*Math.sin(2*Math.PI*f)*Math.sign(y-x);
        v.scale *= 1 - zoom * 1.6;
        v.angle = Math.sin(f * Math.PI) * Math.sign(y - x);
      }
      if (b.at[slot] === GOAL && m === n - 1 && f === 0) v.clip = 'Win';
    }
    this.shot = {
      x: this.seats[i].x * (.31+.43*zoom),
      y: height + 1.24,
      z: 0,
      pitch: 29,
      width: 23 - zoom * 15,
      height: 14.8 - zoom * 9,
      fov: 32,
    };
  }
}
