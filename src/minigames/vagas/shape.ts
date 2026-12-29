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
  'MAMUTCSONT',
  'AGYMINTA',
  'KAKTUSZ',
  'PIZZASZELET',
  'PINCESZELLEM',
  'TENGERALATTJÁRÓ',
  'LUFITACSKÓ',
  'GUMIKROKODIL',
];
/** A hosszú tárgyak: ezek közül kerül ki a záró kör, amelyiket három részre kell vágni. */
export const HOSSZUAK = [4, 17, 18, 19];
/** Sarkos vázlatból kerekded körvonal. */
const kerek = (p: Polygon, n = 2): Polygon =>
  n
    ? kerek(
        p.flatMap(([x, y], j): Polygon => {
          const [u, v] = p[(j + 1) % p.length];
          return [
            [x + (u - x) / 4, y + (v - y) / 4],
            [x + (3 * (u - x)) / 4, y + (3 * (v - y)) / 4],
          ];
        }),
        n - 1
      )
    : p;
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
  kerek([[30, 44], [14, 42], [8, 28], [18, 16], [30, 20], [38, 34], [60, 50], [72, 54], [88, 52], [94, 66], [84, 78], [80, 90], [64, 90], [58, 74], [40, 58], [32, 58]]),
  kerek([[12, 52], [12, 34], [26, 28], [32, 16], [48, 20], [62, 12], [74, 24], [88, 30], [88, 50], [80, 64], [66, 66], [64, 86], [54, 86], [50, 70], [34, 74], [18, 68]]),
  kerek([[42, 88], [42, 64], [22, 64], [14, 54], [14, 34], [24, 34], [26, 50], [42, 50], [42, 18], [50, 8], [58, 18], [58, 42], [72, 42], [74, 26], [84, 26], [84, 48], [76, 56], [58, 56], [58, 88]], 1),
  [[12, 24], [20, 16], [34, 13], [50, 12], [66, 13], [80, 16], [88, 24], [84, 31], [73, 50], [70, 63], [65, 65], [62, 58], [51, 90]],
  kerek([[24, 88], [22, 44], [28, 20], [50, 8], [72, 20], [78, 44], [80, 88], [70, 76], [61, 90], [50, 76], [40, 90], [33, 76]], 1),
  kerek([[8, 60], [12, 48], [28, 42], [40, 42], [42, 28], [46, 16], [54, 16], [54, 28], [60, 42], [78, 44], [84, 36], [92, 36], [92, 76], [84, 76], [78, 68], [60, 74], [24, 74], [12, 70]], 1),
  kerek([[6, 38], [18, 30], [22, 16], [34, 18], [34, 34], [42, 42], [76, 42], [84, 24], [92, 26], [88, 46], [88, 60], [84, 80], [74, 80], [72, 62], [40, 62], [40, 80], [28, 80], [28, 56], [20, 48], [8, 48]], 1),
  kerek([[4, 50], [6, 42], [28, 40], [32, 30], [42, 30], [46, 38], [62, 36], [78, 42], [94, 32], [96, 40], [82, 58], [74, 62], [74, 74], [64, 74], [62, 64], [46, 64], [44, 76], [34, 76], [32, 62], [6, 58]], 1),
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
      '#f6ecd2',
      '#f7b3bd',
      '#a8dc8c',
      '#ffd770',
      '#e6f4ff',
      '#ffd35c',
      '#ff9fbf',
      '#a5dd7e',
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
      '#c4a878',
      '#c4657f',
      '#3f8f5c',
      '#ec8f3c',
      '#86a9d6',
      '#d98a26',
      '#d8487f',
      '#3f9450',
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
  if (r >= 12) reszlet(c, r, dot, eye, navy, ivory);
  else if (r === 5) {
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
type Pont = (x: number, y: number, r: number, fill: string) => void;
/** A nyolc új tárgy rajza. Egyenként egy-két jellemző részlet, hogy a sötét műtőasztalon is azonnal kiderüljön, mi az. */
function reszlet(c: CanvasRenderingContext2D, r: number, dot: Pont, eye: (x: number, y: number) => void, navy: string, ivory: string) {
  const ut = (p: number[][], color: string, w: number) => {
    c.beginPath();
    p.forEach(([x, y]) => c.lineTo(x, y));
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke();
  };
  const iv = (x: number, y: number, s: number, a: number, b: number, color: string, w: number) => {
    c.beginPath();
    c.arc(x, y, s, a, b);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke();
  };
  if (r === 12) {
    ut([[36, 42], [62, 60]], '#ffffff', 4);
    ut([[44, 52], [48, 57], [47, 62]], '#8d7446', 1.4);
    ut([[60, 57], [65, 62], [63, 68]], '#8d7446', 1.4);
    dot(19, 27, 3, '#fffdf4');
    dot(80, 62, 3, '#fffdf4');
  } else if (r === 13) {
    ut([[50, 18], [47, 30], [52, 42], [48, 56], [51, 68]], '#a2415f', 2.2);
    for (const [x, y, s, a] of [[27, 40, 9, 3.4], [38, 32, 7, 0.4], [33, 56, 9, 2.6], [40, 50, 6, 5.6], [64, 28, 8, 3], [76, 38, 8, 0.2], [66, 46, 8, 2.2], [76, 54, 6, 5.4], [60, 60, 6, 0.8]]) iv(x, y, s, a, a + 3, '#b9506f', 1.9);
  } else if (r === 14) {
    for (const x of [46.5, 50, 53.5]) ut([[x, 16], [x, 88]], '#2f7a4a', 0.9);
    for (let j = 0; j < 26; j++) {
      const [x, y] = j < 14 ? [44 + (j % 2) * 12, 18 + j * 5] : j < 20 ? [19 + (j % 2) * 5, 37 + (j - 14) * 4.5] : [77 + (j % 2) * 5, 29 + (j - 20) * 4.5];
      ut([[x - 1.6, y - 1.6], [x + 1.6, y + 1.6]], ivory, 0.8);
    }
    dot(50, 13, 6, '#ff6f9e');
    dot(50, 13, 2.4, '#ffe27a');
  } else if (r === 15) {
    ut([[13, 23], [30, 18], [50, 17], [70, 18], [87, 23]], '#b9692c', 9);
    for (const [x, y] of [[34, 34], [58, 33], [46, 51], [66, 47], [51, 70]]) {
      dot(x, y, 6, '#b8352c');
      dot(x - 1.5, y - 1.5, 4, '#dc5a48');
    }
    ut([[46, 39], [50, 42]], '#3f8f4a', 2.4);
    ut([[60, 60], [57, 57]], '#3f8f4a', 2.4);
  } else if (r === 16) {
    dot(40, 36, 6, navy);
    dot(60, 36, 6, navy);
    dot(42, 34, 2, ivory);
    dot(62, 34, 2, ivory);
    dot(50, 52, 7, navy);
    dot(50, 55, 4, '#ff8fa3');
    dot(31, 46, 3.4, '#ffb7c6');
    dot(69, 46, 3.4, '#ffb7c6');
  } else if (r === 17) {
    for (const x of [26, 42, 58]) {
      dot(x, 57, 5.6, navy);
      dot(x, 57, 4, '#9fe6ff');
      dot(x - 1.4, 55.6, 1.3, ivory);
    }
    ut([[12, 67], [80, 67]], '#b96a1c', 2.4);
    ut([[40, 42], [62, 42]], '#b96a1c', 1.6);
    ut([[84, 38], [84, 75]], '#b96a1c', 1.6);
  } else if (r === 18) {
    dot(23, 31, 3, navy);
    dot(24, 30, 1, ivory);
    dot(9, 42, 3, navy);
    for (const [a, b, u, v] of [[33, 34, 28, 52], [42, 42, 40, 62], [73, 42, 73, 62], [84, 43, 88, 47]]) ut([[a, b], [u, v]], '#a92860', 1.7);
    ut([[46, 47], [68, 47]], '#ffe3ee', 3);
    ut([[31, 66], [31, 74]], '#ffe3ee', 2);
    ut([[78, 66], [78, 74]], '#ffe3ee', 2);
  } else {
    eye(37, 36);
    ut([[4, 51], [18, 50], [32, 51]], navy, 1.4);
    for (let j = 0; j < 6; j++) ut([[7 + j * 4, 50.5], [8.5 + j * 4, 53.5], [10 + j * 4, 50.5]], ivory, 1);
    for (let j = 0; j < 6; j++) ut([[48 + j * 6, 45 + (j % 2)], [51 + j * 6, 41 + (j % 2)], [54 + j * 6, 45 + (j % 2)]], '#2d7540', 1.8);
    for (const [x, y] of [[50, 54], [60, 56], [70, 52]]) dot(x, y, 2.4, '#6bb95c');
    dot(8, 45, 1.2, navy);
  }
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
