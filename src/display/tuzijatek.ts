import { CHARACTERS } from '../shared/characters.ts';

/** Repülési idő és a szétnyílt jel élete mp-ben. */
const FLY = 0.6, LIFE = 2.1, MOST = 36;
/** A malac ennyi mp alatt repül át, ennyit pihen két útja között, és ekkora a képernyő magasságához mérve. */
const MALAC = { at: 9, pihen: 15, elso: 5, meret: 0.15 }, ARANY = '#ffc93a', SOTET = '#0a0f1f';
/** Ennyi csóva fut szét egy rakétából. */
const CSOVA = 30;
/** Repülő szerencsemalac, szájában négylevelű lóherével. Jobbra néz. */
const RAJZ = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="300" viewBox="0 0 120 100"><g stroke="#10201f" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
<path fill="none" d="M20 55c-9-1-12-9-6-12 5-2 8 5 2 7-5 1-9-3-9-7"/><path fill="#e887a5" d="M36 74v12h10V76M72 76v10h10V72"/>
<ellipse cx="55" cy="57" rx="36" ry="24" fill="#ffa9c2"/><path fill="#ffa9c2" d="M74 33 77 18l13 11z"/><circle cx="87" cy="47" r="19" fill="#ffa9c2"/><path fill="#e887a5" d="M82 34 91 19l8 15z"/>
<ellipse cx="103" cy="51" rx="8" ry="10" fill="#e887a5"/><path d="M101 48v4M106 48v4"/><path fill="none" d="M88 60q6 5 12 2"/>
<path fill="#edf2ee" d="M48 47C40 20 20 14 14 18c0 7 4 8 7 9-3 2-2 7 5 8-2 4 4 8 9 7 1 5 8 7 13 5z"/>
<path fill="none" stroke="#2c8a3f" d="M98 64l7 13"/><g fill="#4db35c" stroke-width="2.500"><circle cx="101" cy="81" r="5"/><circle cx="110" cy="81" r="5"/><circle cx="101" cy="89" r="5"/><circle cx="110" cy="89" r="5"/></g></g>
<circle cx="88" cy="43" r="4" fill="#10201f"/><circle cx="89.500" cy="41.500" r="1.400" fill="#fff"/><ellipse cx="82" cy="54" rx="4" ry="2.500" fill="#ff7f9f"/></svg>`;
interface Rocket { /** A helyek után a lóhere jön: az a szerencsemalacé. */ slot: number; x: number; y: number; from: number; t: number; size: number }

/** A játékos jele pontokból, -1 és 1 között. Ilyen alakban nyílik ki a rakétája. */
async function points(symbol: string): Promise<[number, number][]> {
  const size = 68, image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-2 -2 68 68">${symbol}</svg>`)}`;
  await image.decode();
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, out: [number, number][] = [];
  c.width = c.height = size;
  g.drawImage(image, 0, 0);
  const { data } = g.getImageData(0, 0, size, size);
  for (let y = 4; y < size; y += 5) for (let x = 4; x < size; x += 5) if (data[(y * size + x) * 4 + 3] > 120) out.push([(x / size - 0.5) * 2, (y / size - 0.5) * 2]);
  return out;
}

/** Telefonról lőtt rakéták a 3D-s kép és a feliratok között. Amíg nincs mit rajzolni, a vászon rejtve marad, és nem kerül semmibe. */
export class Tuzijatek {
  /** Kinyílt. A hely képpontban. */
  onburst: (x: number, y: number) => void = () => {};
  /** Valaki lelőtte a szerencsemalacot. A hely képpontban. */
  onpig: (slot: number, x: number, y: number) => void = () => {};
  private readonly pig = new Image();
  /** `t`: negatívnál még pihen. `hit`: ennyi mp óta zuhan. */
  private fly = { t: -MALAC.elso, y: 0.3, dir: 1, hit: -1 };
  private readonly g: CanvasRenderingContext2D;
  private readonly shapes: [number, number][][] = [...CHARACTERS, 0].map(() => []);
  private rockets: Rocket[] = [];
  private readonly glows = new Map<string, HTMLCanvasElement>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    this.pig.src = `data:image/svg+xml,${encodeURIComponent(RAJZ)}`;
    const clover = '<circle cx="20" cy="20" r="14"/><circle cx="44" cy="20" r="14"/><circle cx="20" cy="44" r="14"/><circle cx="44" cy="44" r="14"/>';
    [...CHARACTERS.map((c) => c.symbol), clover].forEach((symbol, i) => { points(symbol).then((p) => { this.shapes[i] = p; }).catch(() => { /* jel nélkül csak a csóva látszik */ }); });
  }
  /** `x`, `y`: a cél a képernyő arányában. `delay`: ennyi mp múlva indul. */
  launch(slot: number, x: number, y: number, size = 1, delay = 0): void {
    if (this.rockets.length < MOST) this.rockets.push({ slot, x, y, from: x + (0.5 - x) * 0.25, t: -delay, size });
  }
  clear(): void { this.rockets = []; this.rest(MALAC.elso); }
  private rest(seconds: number): void { this.fly = { t: -seconds, y: 0.24 + Math.random() * 0.34, dir: Math.random() < 0.5 ? 1 : -1, hit: -1 }; }
  /** A malac helye a képernyő arányában. A váróban a csatlakozási tábla mögül bújik elő. */
  private pigAt(from: number): [number, number] {
    const { t, y, dir } = this.fly, u = t / MALAC.at;
    return [from + (1.08 - from) * (dir > 0 ? u : 1 - u), y + 0.035 * Math.sin(t * 2.6)];
  }

  /** `sky`: hol kezdődik az ég a képernyő arányában, vagy `null`, ha most nem repülhet malac. */
  step(dt: number, sky: number | null): void {
    const { canvas, g, fly } = this;
    if (sky === null) this.rest(MALAC.elso);
    else if (fly.hit >= 0) { fly.hit += dt; if (fly.hit > 1.4) this.rest(MALAC.pihen); }
    else if ((fly.t += dt) > MALAC.at) this.rest(MALAC.pihen);
    const flying = sky !== null && this.fly.t > 0, idle = !this.rockets.length && !flying;
    if (canvas.hidden !== idle) canvas.hidden = idle;
    if (idle) return;
    // Nagy felbontású kijelzőn sem rajzolunk többet a kelleténél.
    const k = Math.min(1, 1600 / innerWidth), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else g.clearRect(0, 0, w, h);
    if (flying && this.pig.complete) {
      const [x, y] = this.pigAt(sky), { hit, dir, t } = this.fly, down = Math.max(0, hit), size = MALAC.meret * h;
      g.save();
      g.translate(x * w, (y - 0.25 * down + 1.1 * down * down) * h);
      g.scale(dir, 1);
      g.rotate(hit < 0 ? 0.09 * Math.sin(t * 5) : down * 9);
      g.drawImage(this.pig, -0.6 * size, -0.5 * size, 1.2 * size, size);
      g.restore();
    }
    for (const r of [...this.rockets]) {
      const before = r.t;
      r.t += dt;
      if (before < FLY && r.t >= FLY) {
        const [px, py] = flying && this.fly.hit < 0 ? this.pigAt(sky) : [9, 9];
        if (Math.hypot((r.x - px) * w, (r.y - py) * h) < h * 0.13) {
          this.fly.hit = 0;
          this.rockets.push({ slot: CHARACTERS.length, x: px, y: py, from: px, t: FLY, size: 1.3 });
          this.onpig(r.slot, px * innerWidth, py * innerHeight);
        } else this.onburst(r.x * innerWidth, r.y * innerHeight);
      }
      if (r.t < 0) continue;
      if (r.t < FLY) this.rise(r, w, h); else this.bloom(r, r.t - FLY, w, h);
    }
    this.rockets = this.rockets.filter((r) => r.t < FLY + LIFE);
  }

  /** Puha szélű fényfolt, színenként egyszer készül el. */
  private glow(color: string): HTMLCanvasElement {
    let c = this.glows.get(color);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [at, alpha] of [[0, 'ff'], [0.25, '99'], [0.55, '30'], [1, '00']] as const) fade.addColorStop(at, color + alpha);
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
      this.glows.set(color, c);
    }
    return c;
  }
  private light(color: string, x: number, y: number, radius: number, alpha: number): void {
    if (alpha <= 0 || radius <= 0) return;
    this.g.globalAlpha = Math.min(1, alpha);
    this.g.drawImage(this.glow(color), x - radius, y - radius, radius * 2, radius * 2);
  }

  /** Emelkedő rakéta: izzó fej, vékonyodó csóva, lehulló szikrák. */
  private rise(r: Rocket, w: number, h: number): void {
    const { g } = this, color = CHARACTERS[r.slot]?.color ?? ARANY, head = r.t / FLY;
    const at = (u: number): [number, number] => { const e = 1 - (1 - u) ** 2; return [(r.from + (r.x - r.from) * e) * w, (1.04 + (r.y - 1.04) * e) * h]; };
    const steps = 14;
    g.lineCap = 'round';
    for (const [ink, wide, alpha] of [[SOTET, 0.02, 0.09], [color, 0.009, 0.75], ['#fff6d8', 0.0035, 1]] as const) for (let i = 0; i < steps; i++) {
      const u = head - i * 0.022;
      if (u <= 0) break;
      const [x, y] = at(u), [px, py] = at(Math.max(0, u - 0.022)), left = 1 - i / steps;
      g.globalAlpha = alpha * left;
      g.strokeStyle = ink;
      g.lineWidth = wide * h * (0.3 + 0.7 * left);
      g.beginPath(); g.moveTo(x, y); g.lineTo(px, py); g.stroke();
    }
    g.globalCompositeOperation = 'lighter';
    const [x, y] = at(head);
    this.light(color, x, y, h * 0.045, 0.9);
    this.light('#ffffff', x, y, h * 0.016, 1);
    for (let i = 1; i < 9; i++) { const [sx, sy] = at(Math.max(0, head - i * 0.045)); this.light(ARANY, sx + Math.sin(i * 7.3 + r.t * 9) * h * 0.012, sy + i * h * 0.004, h * 0.007, 1 - i / 9); }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  /** Kinyílás: sötét füst, villanás, szétfutó és lehajló csóvák, középen sziporkákból a játékos jele. */
  private bloom(r: Rocket, t: number, w: number, h: number): void {
    const { g } = this, color = CHARACTERS[r.slot]?.color ?? ARANY, cx = r.x * w, cy = r.y * h, R = h * 0.25 * r.size;
    const left = Math.max(0, 1 - t / LIFE), open = (at: number) => 1 - Math.exp(-at * 4.2);
    // A füst sötétje előtt a fény világos és a játékossal azonos színű háttéren is ragyog.
    this.light(SOTET, cx, cy + h * 0.05 * t, R * (0.9 + 0.75 * open(t)), 0.75 * Math.min(1, t * 14) * left);
    this.light(SOTET, cx, cy + h * 0.05 * t, R * (0.8 + 0.6 * open(t)), 0.4 * Math.min(1, t * 14) * left);
    g.globalCompositeOperation = 'lighter';
    const at = (i: number, time: number): [number, number] => {
      const own = (i * 37 % 17) / 17, a = (i / CSOVA) * Math.PI * 2 + own * 0.16, far = R * (0.8 + 0.28 * own) * open(time);
      return [cx + Math.cos(a) * far, cy + Math.sin(a) * far + h * 0.075 * time * time];
    };
    // A csóvák szeletenként egy-egy vonallal készülnek, így sok rakéta is olcsó.
    const alive = Math.min(1, left * 1.9), parts = 7, long = 0.045 + 0.02 * t;
    g.lineCap = 'round';
    for (let k = 0; k < parts && t - k * long > 0; k++) {
      const fade = 1 - k / parts;
      g.beginPath();
      for (let i = 0; i < CSOVA; i++) { const [x, y] = at(i, t - k * long), [px, py] = at(i, Math.max(0, t - (k + 1) * long)); g.moveTo(x, y); g.lineTo(px, py); }
      g.strokeStyle = color;
      g.globalAlpha = 0.2 * fade * alive; g.lineWidth = h * 0.013 * fade; g.stroke();
      g.globalAlpha = 0.95 * fade * alive; g.lineWidth = h * 0.0042 * (0.35 + 0.65 * fade); g.stroke();
      if (t < 0.6) { g.strokeStyle = '#ffffff'; g.globalAlpha = (0.6 - t) * 1.4 * fade; g.lineWidth = h * 0.0022; g.stroke(); }
    }
    for (let i = 0; i < CSOVA; i++) { const [x, y] = at(i, t), blink = left < 0.55 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 17 + i * 2.4)) : 1; this.light(color, x, y, h * 0.017, alive * blink); this.light('#ffffff', x, y, h * 0.006, alive * blink); }
    // A jel: apró, külön pislákoló sziporkák.
    const size = R * 0.46 * (1 - Math.exp(-t * 8)), shine = Math.min(1, left * 2.4);
    this.shapes[r.slot].forEach(([x, y], i) => {
      const own = (i * 37 % 11) / 11, blink = 0.62 + 0.38 * Math.sin(t * (9 + 6 * own) + i * 1.9), px = cx + x * size, py = cy + y * size + h * 0.03 * t * t * (0.6 + own);
      this.light(color, px, py, h * 0.0125, shine * blink);
      this.light('#ffffff', px, py, h * 0.0048, shine * blink);
    });
    if (t < 0.22) { this.light('#ffffff', cx, cy, R * (0.5 + 2.2 * t), 1 - t / 0.22); this.light(color, cx, cy, R * 1.5, 0.8 * (1 - t / 0.22)); }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }
}
