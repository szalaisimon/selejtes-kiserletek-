import { CHARACTERS } from '../shared/characters.ts';

/** Repülési idő mp-ben, és meddig marad a képernyőn: ünneplés alatt tovább, játék közben hamar lecsúszik, hogy látni lehessen. */
const FLY = 0.24, MARAD = { kor: 3.4, tabla: 2, bosszu: 1.7 }, MOST = 14, FEJENKENT = 4, INK = '#10201f';
interface Folt {
  slot: number; x: number; y: number; from: number; t: number; meret: number; marad: number;
  /** A folt széle: szögenként a sugár. */ szel: number[];
  /** Kirepült cseppek: szög, távolság, sugár. */ csepp: [number, number, number][];
  /** Lefolyó csíkok: hol, milyen hosszú, milyen vastag. */ csik: [number, number, number][];
  folt: boolean;
}
const veletlen = (a: number, b: number) => a + Math.random() * (b - a);

/** A telefonokról dobált trutyi, a játékos színében és jelével, minden fölött. Amíg nincs folt, a vászon rejtve marad, és nem kerül semmibe. */
export class Trutyi {
  /** Odacsapódott. A hely képpontban. */
  onsplat: (slot: number, x: number, y: number) => void = () => {};
  private foltok: Folt[] = [];
  private readonly g: CanvasRenderingContext2D;
  private readonly jelek: HTMLImageElement[];

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    this.jelek = CHARACTERS.map((c) => {
      const kep = new Image();
      kep.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 64 64" fill="${INK}" color="${INK}">${c.symbol}</svg>`)}`;
      return kep;
    });
  }
  /** `x`, `y`: a cél a képernyő arányában. */
  dob(slot: number, x: number, y: number, mikor: keyof typeof MARAD): void {
    // Aki szaporán dobál, a saját régi foltját váltja le, így a kép sosem telik be.
    const enyem = this.foltok.filter((f) => f.slot === slot);
    if (enyem.length >= FEJENKENT) this.foltok.splice(this.foltok.indexOf(enyem[0]), 1);
    else if (this.foltok.length >= MOST) this.foltok.shift();
    const agak = 8;
    this.foltok.push({
      slot, x, y, from: x + veletlen(-0.25, 0.25), t: 0, meret: { kor: 0.105, tabla: 0.08, bosszu: 0.066 }[mikor] * veletlen(0.85, 1.15), marad: MARAD[mikor], folt: false,
      szel: Array.from({ length: agak * 2 }, (_, i) => (i % 2 ? veletlen(0.7, 0.86) : veletlen(0.92, 1.32))),
      csepp: Array.from({ length: 9 }, () => [veletlen(0, Math.PI * 2), veletlen(1.25, 2.1), veletlen(0.05, 0.16)]),
      csik: [-0.55, -0.1, 0.4].map((h) => [h + veletlen(-0.12, 0.12), veletlen(0.7, 2), veletlen(0.09, 0.17)]),
    });
  }
  clear(): void { this.foltok = []; }

  step(dt: number): void {
    const { canvas, g } = this, idle = !this.foltok.length;
    if (canvas.hidden !== idle) canvas.hidden = idle;
    if (idle) return;
    const k = Math.min(1, 1600 / innerWidth), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else g.clearRect(0, 0, w, h);
    g.lineJoin = g.lineCap = 'round';
    for (const f of this.foltok) {
      f.t += dt;
      if (f.t < FLY) this.repul(f, w, h);
      else {
        if (!f.folt) { f.folt = true; this.onsplat(f.slot, f.x * innerWidth, f.y * innerHeight); }
        this.lapul(f, f.t - FLY, w, h);
      }
    }
    this.foltok = this.foltok.filter((f) => f.t < FLY + f.marad);
  }
  private repul(f: Folt, w: number, h: number): void {
    const { g } = this, u = f.t / FLY, x = (f.from + (f.x - f.from) * u) * w, y = (1.1 + (f.y - 1.1) * (1 - (1 - u) ** 2)) * h, r = f.meret * h * (0.75 - 0.35 * u);
    g.fillStyle = CHARACTERS[f.slot].color; g.strokeStyle = INK; g.lineWidth = h * 0.006;
    g.beginPath(); g.ellipse(x, y, r * 0.8, r * 1.15, 0, 0, 7); g.stroke(); g.fill();
  }
  private lapul(f: Folt, t: number, w: number, h: number): void {
    const { g } = this, vege = Math.max(0, t - f.marad + 0.6) / 0.6, R = f.meret * h;
    // Csattanáskor túllendül, aztán visszaáll.
    const nyul = 1 + 0.35 * Math.exp(-t * 11) * Math.cos(t * 34) - Math.exp(-t * 38), folyik = 1 - Math.exp(-t * 0.9);
    g.save();
    g.translate(f.x * w, (f.y + 0.02 * t * t * 0.3 + 0.12 * vege * vege) * h);
    g.scale(nyul * R, nyul * R * (1 + 0.12 * folyik));
    g.globalAlpha = 1 - vege;
    // Minden rész külön alak: előbb mindnek a körvonala, aztán a kitöltésük, így egyetlen folttá olvadnak össze.
    const alak = (): Path2D[] => {
      const test = new Path2D(), reszek = [test], n = f.szel.length, pont = (i: number): [number, number] => { const a = (i / n) * Math.PI * 2, r = f.szel[i % n]; return [Math.cos(a) * r, Math.sin(a) * r]; };
      const kozep = (i: number): [number, number] => { const [ax, ay] = pont(i), [bx, by] = pont(i + 1); return [(ax + bx) / 2, (ay + by) / 2]; };
      test.moveTo(...kozep(0));
      for (let i = 1; i <= n; i++) test.quadraticCurveTo(...pont(i), ...kozep(i));
      for (const [cx, hossz, vastag] of f.csik) { const alja = 0.6 + hossz * folyik, c = new Path2D(); c.moveTo(cx - vastag * 1.5, 0.2); c.quadraticCurveTo(cx - vastag * 0.7, 0.6, cx - vastag, alja); c.arc(cx, alja, vastag * 1.2, Math.PI, 0, true); c.quadraticCurveTo(cx + vastag * 0.7, 0.6, cx + vastag * 1.5, 0.2); reszek.push(c); }
      const ki = 1 - Math.exp(-t * 16);
      for (const [a, d, r] of f.csepp) { const x = Math.cos(a) * d * ki, y = Math.sin(a) * d * ki; const c = new Path2D(); c.arc(x, y, r, 0, 7); reszek.push(c); }
      return reszek;
    };
    const reszek = alak();
    g.strokeStyle = INK; g.lineWidth = 0.13; for (const r of reszek) g.stroke(r);
    g.fillStyle = CHARACTERS[f.slot].color; for (const r of reszek) g.fill(r);
    // Nedves fény a bal felső szélén, középen a dobó jele.
    g.strokeStyle = '#ffffffb0'; g.lineWidth = 0.09;
    g.beginPath(); g.arc(-0.05, -0.05, 0.56, Math.PI * 1.02, Math.PI * 1.42); g.stroke();
    if (this.jelek[f.slot].complete) g.drawImage(this.jelek[f.slot], -0.34, -0.32, 0.68, 0.68);
    g.restore();
  }
}
