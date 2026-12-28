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
  const open = smooth((age - 0.37) / 0.34);
  c.save();
  c.translate(5, 5);
  c.scale(0.9, 0.9);
  if (!open) drawObject(c, s.objectId, s.angle);
  else
    for (const piece of divide(polygon, r.v)) {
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
  c.restore();
}

/** Egy-egy saját mérőműszer a figurák mögött, újracsatlakozáskor is a szerver listájából. */
export function resultPanel(root: Group, i: number) {
  const g = put(root, new Group(), 0, 4.35, -1.34);
  const color = CHARACTERS[i].color;
  box(g, white, 0, 0, -0.28, 3.2, 6.41, 0.63, 0.24);
  box(g, ink, 0, 0, 0.03, 3.04, 6.2, 0.22, 0.11);
  const panel = lcd(g, 3, 6, 0, 0, 0.153, 0);
  return (s: VagasState, x: number, shown: boolean, players: number, name: string) => {
    g.visible = shown && s.phase === 'reveal';
    if (!g.visible) return;
    const index = s.revealed.findIndex((r) => r.i === i),
      r = s.revealed[index];
    const age = r ? s.t - index * s.interval : 0;
    g.position.x = x;
    g.position.y = 4.34 + 0.42 * (1 - smooth(s.t / 0.18));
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
      const k = smooth((age - 0.35) / 0.29);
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
        label(ratio(r.sizes), 156, r.sizes.length > 2 ? 18 : 24, white);
        label(r.perfect ? 'SEBÉSZ!  +' + r.points : '+' + r.points + ' PONT', 185, 19, color);
      }
    });
  };
}
