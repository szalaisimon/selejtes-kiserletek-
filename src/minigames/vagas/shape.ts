export type Point = [number, number];
export type Polygon = Point[];
export const labels = ['VÉRZSÁK', 'GUMIKESZTYŰ', 'PATKÓMÁGNES', 'NEM UBORKA', 'ÓRIÁSPIÓCA'];
const shapes: Polygon[] = [
  [
    [36, 15],
    [46, 15],
    [46, 10],
    [54, 10],
    [54, 15],
    [64, 15],
    [73, 22],
    [74, 68],
    [68, 76],
    [58, 78],
    [58, 88],
    [51, 88],
    [51, 78],
    [44, 78],
    [44, 85],
    [37, 85],
    [37, 77],
    [29, 72],
    [26, 65],
    [27, 23],
  ],
  [
    [34, 86],
    [32, 70],
    [16, 52],
    [14, 45],
    [18, 40],
    [23, 40],
    [32, 49],
    [26, 22],
    [29, 18],
    [34, 18],
    [40, 39],
    [39, 13],
    [43, 10],
    [48, 12],
    [50, 38],
    [53, 15],
    [58, 13],
    [62, 17],
    [60, 42],
    [68, 26],
    [73, 24],
    [77, 27],
    [75, 39],
    [73, 60],
    [64, 73],
    [64, 86],
  ],
  [
    [16, 21],
    [36, 21],
    [36, 55],
    [38, 61],
    [44, 66],
    [55, 66],
    [62, 61],
    [64, 55],
    [64, 21],
    [84, 21],
    [84, 56],
    [81, 68],
    [76, 76],
    [65, 83],
    [55, 86],
    [45, 86],
    [35, 83],
    [24, 76],
    [19, 68],
    [16, 56],
  ],
  [
    [14, 35],
    [16, 28],
    [23, 24],
    [30, 25],
    [31, 22],
    [35, 22],
    [36, 27],
    [47, 34],
    [58, 38],
    [70, 39],
    [82, 44],
    [88, 54],
    [88, 64],
    [81, 73],
    [71, 76],
    [59, 73],
    [55, 76],
    [51, 74],
    [51, 70],
    [36, 64],
    [22, 52],
    [16, 45],
  ],
  [
    [9, 56],
    [10, 44],
    [16, 32],
    [25, 26],
    [36, 25],
    [47, 29],
    [59, 43],
    [66, 46],
    [72, 42],
    [79, 31],
    [86, 30],
    [91, 35],
    [91, 47],
    [86, 62],
    [76, 71],
    [62, 75],
    [50, 72],
    [39, 61],
    [31, 49],
    [24, 48],
    [18, 57],
    [13, 60],
  ],
];
export function shape(round: number, angle: number): Polygon {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return shapes[round].map(([x, y]) => [50 + (x - 50) * c - (y - 50) * s, 50 + (x - 50) * s + (y - 50) * c]);
}
export function line([x, y, u, v]: number[]) {
  const n = Math.hypot(u - x, v - y);
  const dx = (u - x) / n,
    dy = (v - y) / n;
  return { dx, dy, side: ([a, b]: Point) => (a - x) * dy - (b - y) * dx };
}
/** A vonalat az egész munkafelületre meghosszabbítjuk. */
export function crosses(v: number[]) {
  const [x, y, a, b, u, w, r, s] = v,
    det = (a - x) * (s - w) - (b - y) * (r - u);
  if (Math.abs(det) < 1e-8) return Math.abs(line(v).side([u, w])) < 1e-6;
  const k = ((u - x) * (s - w) - (w - y) * (r - u)) / det;
  const inside = (n: number) => n >= 0 && n <= 100;
  return inside(x + k * (a - x)) && inside(y + k * (b - y));
}
export function trace(c: CanvasRenderingContext2D, p: Polygon) {
  c.beginPath();
  p.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
}
export function drawObject(c: CanvasRenderingContext2D, r: number, a: number) {
  c.save();
  c.translate(50, 50);
  c.rotate((a * Math.PI) / 180);
  c.translate(-50, -50);
  const grad = c.createLinearGradient(10, 20, 75, 92);
  grad.addColorStop(0, '#fffcf1');
  grad.addColorStop(0.28, ['#f2afa5', '#ffe6ab', '#f88e83', '#c1e797', '#c9b8ed'][r]);
  grad.addColorStop(1, ['#c96872', '#f2ae74', '#ae535d', '#659a71', '#8060aa'][r]);
  trace(c, shapes[r]);
  c.fillStyle = grad;
  c.fill();
  c.strokeStyle = '#e8faff';
  c.lineJoin = 'round';
  c.lineWidth = 1.3;
  c.stroke();
  c.clip();
  c.fillStyle = '#f8feff';
  c.strokeStyle = '#ffffff99';
  c.lineWidth = 2;
  if (r === 0) {
    c.fillRect(27, 16, 50, 16);
    c.fillRect(47, 39, 6, 22);
    c.fillRect(39, 47, 22, 6);
    for (let j = 0; j < 7; j++) c.fillRect(29, 35 + j * 4, 5 - (j % 2) * 2, 1.3);
  } else if (r === 1) {
    c.fillRect(29, 74, 40, 4);
    c.beginPath();
    c.arc(50, 47, 15, 0.2, 2.4);
    c.stroke();
  } else if (r === 2) {
    c.fillRect(12, 20, 76, 15);
    c.fillStyle = '#153348';
    c.font = '900 11px Tabla';
    c.fillText('N', 23, 32);
    c.fillText('S', 72, 32);
  } else {
    for (let j = 0; j < 10; j++) {
      c.beginPath();
      c.arc(26 + j * 6, 39 + Math.sin(j * 0.5) * 4 + 2.3 * j, r === 3 ? 1.38 : 12, 0.3, r === 3 ? Math.PI * 2 : 2.4);
      r === 3 ? c.fill() : c.stroke();
    }
    if (r === 4) {
      for (const x of [81, 87]) {
        c.beginPath();
        c.arc(x, 40, 3.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#152a3a';
        c.fillRect(x - 1, 39, 2, 3);
        c.fillStyle = 'white';
      }
    }
  }
  c.restore();
}
export function laser(c: CanvasRenderingContext2D, v: number[], color: string) {
  for (let j = 0; j < v.length; j += 4) {
    const { dx, dy } = line(v.slice(j));
    c.beginPath();
    c.moveTo(v[j] - dx * 145, v[j + 1] - dy * 145);
    c.lineTo(v[j] + dx * 145, v[j + 1] + dy * 145);
    c.strokeStyle = color;
    c.lineWidth = 1.9;
    c.stroke();
    c.strokeStyle = 'white';
    c.lineWidth = 0.48;
    c.stroke();
  }
}
