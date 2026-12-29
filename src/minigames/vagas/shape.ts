export type Point = [number, number];
export type Polygon = Point[];
export const labels = [
  'VÉRZSÁK',
  'GUMIKESZTYŰ',
  'PATKÓMÁGNES',
  'NEM UBORKA',
  'ÓRIÁSPIÓCA',
  'GUMIKACSA',
  'TEJFOG',
  'LOMBIK',
  'PÓTKULCS',
  'MINTACSIZMA',
  'KÍSÉRLETI HAL',
  'HAJSZÁRÍTÓ',
];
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
  [
    [10, 43],
    [26, 48],
    [38, 44],
    [45, 44],
    [42, 34],
    [45, 24],
    [53, 18],
    [64, 17],
    [73, 22],
    [78, 31],
    [79, 36],
    [91, 39],
    [86, 46],
    [76, 48],
    [74, 63],
    [68, 72],
    [56, 78],
    [33, 77],
    [19, 70],
    [12, 57],
  ],
  [
    [19, 34],
    [22, 23],
    [32, 17],
    [44, 18],
    [53, 22],
    [65, 18],
    [74, 21],
    [80, 30],
    [79, 43],
    [71, 57],
    [68, 76],
    [63, 85],
    [57, 82],
    [54, 67],
    [49, 59],
    [45, 61],
    [39, 78],
    [34, 83],
    [28, 79],
    [28, 61],
    [21, 47],
  ],
  [
    [36, 12],
    [64, 12],
    [64, 20],
    [60, 20],
    [60, 41],
    [83, 73],
    [82, 81],
    [77, 85],
    [23, 85],
    [17, 80],
    [17, 74],
    [40, 41],
    [40, 20],
    [36, 20],
  ],
  [
    [8, 51],
    [12, 38],
    [22, 30],
    [36, 30],
    [46, 38],
    [49, 44],
    [91, 44],
    [92, 57],
    [86, 57],
    [86, 67],
    [77, 67],
    [77, 57],
    [69, 57],
    [69, 62],
    [62, 62],
    [62, 56],
    [48, 56],
    [42, 66],
    [33, 71],
    [20, 70],
    [12, 63],
  ],
  [
    [23, 16],
    [57, 16],
    [57, 27],
    [54, 27],
    [54, 55],
    [61, 60],
    [76, 60],
    [85, 65],
    [85, 77],
    [79, 80],
    [21, 80],
    [21, 68],
    [26, 54],
    [26, 27],
    [23, 27],
  ],
  [
    [8, 30],
    [27, 42],
    [41, 33],
    [42, 22],
    [58, 27],
    [64, 33],
    [77, 36],
    [88, 44],
    [92, 51],
    [85, 53],
    [88, 57],
    [74, 65],
    [63, 67],
    [57, 76],
    [44, 77],
    [46, 67],
    [34, 62],
    [27, 56],
    [10, 70],
    [15, 49],
  ],
  [
    [13, 37],
    [16, 26],
    [28, 19],
    [45, 19],
    [70, 28],
    [87, 28],
    [87, 50],
    [68, 50],
    [48, 56],
    [57, 80],
    [52, 85],
    [39, 85],
    [31, 58],
    [20, 53],
    [14, 46],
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
  grad.addColorStop(
    0.28,
    [
      '#f2afa5',
      '#ffe6ab',
      '#f88e83',
      '#c1e797',
      '#c9b8ed',
      '#ffe880',
      '#fffad9',
      '#c8f7ff',
      '#f9d895',
      '#f9bb8a',
      '#a6e6db',
      '#ebb6dc',
    ][r]
  );
  grad.addColorStop(
    1,
    [
      '#c96872',
      '#f2ae74',
      '#ae535d',
      '#659a71',
      '#8060aa',
      '#efa346',
      '#c6bd92',
      '#64adcf',
      '#b36635',
      '#b65441',
      '#398798',
      '#ac619e',
    ][r]
  );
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
  const dot = (x: number, y: number, r: number, fill: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  const navy = '#193544',
    ivory = '#f7fffc';
  const eye = (x: number, y: number) => {
    dot(x, y, 5, ivory);
    dot(x + 1, y, 3, navy);
    dot(x + 2, y - 1, 1, ivory);
  };
  if (r === 5) {
    eye(67, 31);
    c.fillStyle = '#ed9660';
    c.fillRect(76, 35, 18, 14);
    c.beginPath();
    c.ellipse(40, 58, 18, 10, -0.18, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(76, 42);
    c.lineTo(91, 41);
    c.strokeStyle = navy;
    c.stroke();
  } else if (r === 6) {
    eye(39, 36);
    eye(59, 36);
    c.strokeStyle = navy;
    c.beginPath();
    c.arc(49, 40, 8, 0.35, 2.77);
    c.stroke();
    dot(70, 28, 4, '#e1ba7d');
  } else if (r === 7) {
    c.fillStyle = '#77c6a5';
    c.fillRect(10, 55, 80, 40);
    c.fillStyle = ivory;
    for (let i = 0; i < 5; i++) c.fillRect(45, 28 + i * 5, i % 2 ? 7 : 11, 1.3);
    for (let j = 0; j < 7; j++) dot(34 + j * 5, 69 + Math.sin(j * 2.7) * 6, 1 + (j % 3), ivory);
  } else if (r === 8) {
    dot(28, 50, 14, '#bd824d');
    dot(28, 50, 10, '#ffe6a1');
    c.fillStyle = ivory;
    c.fillRect(50, 48, 41, 2);
  } else if (r === 9) {
    c.fillStyle = navy;
    c.fillRect(15, 73, 72, 8);
    c.fillRect(18, 19, 49, 6);
    c.fillStyle = ivory;
    c.fillRect(38, 32, 5, 17);
    c.fillRect(32, 38, 17, 5);
    for (let j = 0; j < 5; j++) dot(31 + 10 * j, 79, 2, '#eeaa69');
  } else if (r === 10) {
    eye(74, 46);
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.arc(37 + j * 7, 49, 13, -1, 1);
      c.stroke();
    }
  } else if (r === 11) {
    dot(33, 38, 15, ivory);
    dot(33, 38, 12, navy);
    for (let j = 0; j < 4; j++) {
      c.fillStyle = '#c1e1ea';
      c.fillRect(25, 31 + j * 4, 16, 2);
    }
    c.fillStyle = navy;
    c.fillRect(76, 26, 6, 26);
    c.fillRect(41, 63, 5, 10);
  } else if (r === 0) {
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

/** A telefonnak küldött egyetlen szám: az elforgatás foka, és hogy harmadolni kell-e. */
export const csomag = (angle: number, harmad: boolean) => angle + (harmad ? 1000 : 0);
export const kibont = (param: number) => (param > 500 ? { angle: param - 1000, harmad: true } : { angle: param, harmad: false });
