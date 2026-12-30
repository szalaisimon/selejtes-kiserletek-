import { Group } from 'three';
import { CHARACTERS, upper } from '../../shared/characters.ts';
import { box, ink, put, white } from '../asztal.ts';
import { lcd } from '../premium.ts';
import { clamp01, smooth } from '../kozos.ts';
import { divide } from './area.ts';
import { drawObject, line, shape, trace, type Polygon } from './shape.ts';
import type { Result, VagasState } from './rules.ts';

/** Egész százalékok úgy, hogy együtt mindig százat adjanak. */
function ratio(sizes: number[]) {
  let total = 0;
  return sizes
    .map((n) => {
      const before = Math.round(total);
      total += n;
      return Math.round(total) - before;
    })
    .join(' : ');
}

/** Akár rövid a mozdulat, akár hosszú, a lézer a kontúr első pontjától az utolsóig halad. */
export function span(p: Polygon, v: number[]) {
  const { side } = line(v),
    points: Polygon = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      u = side(a),
      w = side(b);
    if ((u >= 0) === (w >= 0)) return;
    const k = u / (u - w);
    points.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
  });
  const { dx, dy } = line(v);
  points.sort(([x, y], [a, b]) => (x - a) * dx + (y - b) * dy);
  return [points[0], points.at(-1)];
}

/** A darabok a vágás normálisa mentén nyílnak szét. A két metszésnek külön fénypontja van. */
function cut(c: CanvasRenderingContext2D, s: VagasState, r: Result, age: number, color: string) {
  const polygon = shape(s.objectId, s.angle);
  const cuts = r.v.length === 4 ? [r.v] : [r.v.slice(0, 4), r.v.slice(4)];
  // Szétpattan, és egy kicsit visszarugózik.
  const o = clamp01((age - 0.37) / 0.34), open = smooth(o) + 0.35 * Math.sin(Math.PI * o) * o;
  const darabok = open ? divide(polygon, r.v) : [];
  c.save();
  c.translate(5, 5);
  c.scale(0.9, 0.9);
  // A tárgy a lézer alatt nő ki a lapra.
  const be = 0.8 + 0.2 * smooth(age / 0.1);
  c.translate(50, 50);
  c.scale(be, be);
  c.translate(-50, -50);
  if (!open) drawObject(c, s.objectId, s.angle);
  else
    for (const piece of darabok) {
      c.save();
      for (const v of cuts) {
        const { dx, dy, side } = line(v);
        const sign = Math.sign(piece.reduce((a, p) => a + side(p), 0));
        c.translate(sign * dy * open * 4.6, -sign * dx * open * 4.6);
      }
      trace(c, piece);
      c.clip();
      drawObject(c, s.objectId, s.angle);
      c.restore();
    }
  cuts.forEach((v, j) => {
    const u = clamp01((age / 0.38) * cuts.length - j);
    if (!u) return;
    const [a, b] = span(polygon, v);
    if (!a || !b) return;
    const x = a[0] + (b[0] - a[0]) * u,
      y = a[1] + (b[1] - a[1]) * u;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(x, y);
    c.strokeStyle = color;
    c.lineWidth = 2.6;
    c.stroke();
    c.strokeStyle = white;
    c.lineWidth = 0.85;
    c.stroke();
    if (u < 1) {
      c.shadowColor = color;
      c.shadowBlur = 16;
      c.beginPath();
      c.arc(x, y, 5, 0, Math.PI * 2);
      c.fillStyle = white;
      c.fill();
      c.shadowBlur = 0;
    }
  });
  // A leeső darabok árnya a saját mérlegserpenyőjébe pottyan, onnan nő ki a tömege.
  const es = clamp01((age - 0.5) / 0.2);
  if (es > 0 && es < 1)
    darabok.forEach((piece, j) => {
      const kx = piece.reduce((a, p) => a + p[0], 0) / piece.length, ky = piece.reduce((a, p) => a + p[1], 0) / piece.length;
      const cel = 50 + ((j - (darabok.length - 1) * 0.5) * 71) / (darabok.length - 1), k = 1 - 0.78 * es;
      c.save();
      c.translate(kx + (cel - kx) * smooth(es), ky + (112 - ky) * es * es);
      c.scale(k, k);
      c.translate(-kx, -ky);
      trace(c, piece);
      c.globalAlpha = 0.75;
      c.fillStyle = color;
      c.fill();
      c.restore();
    });
  c.restore();
}

/** Egy-egy saját mérőműszer a figurák mögött, újracsatlakozáskor is a szerver listájából. */
export function resultPanel(root: Group, i: number) {
  const g = put(root, new Group(), 0, 4.35, -1.34);
  const color = CHARACTERS[i].color;
  box(g, white, 0, 0, -0.28, 3.2, 6.41, 0.63, 0.24);
  box(g, ink, 0, 0, 0.03, 3.04, 6.2, 0.22, 0.11);
  const panel = lcd(g, 3, 6, 0, 0, 0.153, 0);
  // Fentről ereszkedik le a felhúzott vetítő helyére, és menetváltáskor oda is húzzák vissza. Addig a kész mérés látszik rajta.
  return (s: VagasState, x: number, shown: boolean, players: number, name: string, csere: number) => {
    const reveal = s.phase === 'reveal', e = clamp01((s.t - 0.04 - 0.02 * i) / 0.26), le = clamp01((csere - 0.02 * i) / 0.28);
    g.visible = shown && (reveal ? e > 0 : le < 1);
    if (!g.visible) return;
    g.position.y = 4.57 + 9.5 * (reveal ? (1 - e) ** 3 : le * le * le) - 0.2 * Math.sin(Math.PI * clamp01(reveal ? (e - 0.5) * 2 : le * 2.4));
    if (!reveal) return;
    const index = s.revealed.findIndex((r) => r.i === i),
      r = s.revealed[index];
    const age = r ? s.t - index * s.interval : 0;
    g.position.x = x;
    g.scale.x = players > 4 ? 1 : 1.22;
    const key = [name, !r && s.t > 2.82, s.angle, s.objectId, r?.v, r?.points, Math.min(32, Math.floor(age * 36))].join('/');
    panel.draw(key, (c, w, h) => {
      c.scale(w / 100, h / 200);
      const label = (value: string, y: number, size: number, fill: string) => {
        c.font = '900 ' + size + 'px Tabla,sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = fill;
        c.fillText(value, 50, y, 95);
      };
      c.fillStyle = color;
      c.fillRect(1, 1, 98, 27);
      label(upper(name), 16, 21, ink);
      if (!r) {
        label(s.t > 2.82 ? 'KIMARADT' : '…', 89, 23, white);
        return;
      }
      c.save();
      c.translate(0, 29);
      cut(c, s, r, age, color);
      c.restore();
      const k = smooth((age - 0.6) / 0.24), elo = clamp01((age - 0.38) / 0.16), pop = 0.6 + 0.4 * smooth(elo) + 0.22 * Math.sin(Math.PI * elo);
      c.save();
      c.translate(50, 134);
      c.rotate((r.sizes.at(-1)! - r.sizes[0]) * 0.004 * k * (1 + 0.47 * Math.sin(Math.PI * k)));
      c.fillStyle = white;
      c.fillRect(-39, -1, 78, 2);
      r.sizes.forEach((n, j) => {
        const x = ((j - (r.sizes.length - 1) * 0.5) * 64) / (r.sizes.length - 1);
        c.fillStyle = color;
        c.fillRect(x - 9, -1 - n * k * 0.21, 18, n * k * 0.21);
      });
      c.restore();
      if (age > 0.38) {
        label(ratio(r.sizes), 156, (r.sizes.length > 2 ? 18 : 24) * pop, white);
        label(r.perfect ? 'SEBÉSZ!  +' + r.points : '+' + r.points + ' PONT', 185, 19 * pop, color);
      }
    });
  };
}
