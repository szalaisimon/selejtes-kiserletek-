import { CHARACTERS } from '../shared/characters.ts';
import { KEPALAIRAS } from '../shared/lelet.ts';
import type { WorldEvent } from '../shared/protocol.ts';

/** A felvétel mérete képpontban, sűrűsége, és hogy az esemény előtt és után mennyi látszik belőle, mp-ben. */
const W = 640, H = 360, SURU = 20, ELOTTE = 1.15, UTANA = 0.6, HELY = Math.ceil((ELOTTE + UTANA) * SURU) + 1;
/** Ennyi mp a visszatekerés, utána ennyiszeres sebességgel megy a jelenet. */
const TEKER = 0.4, LASSU = 0.62;
type Mi = keyof typeof KEPALAIRAS;
/** Melyik esemény mennyire látványos. Azonos súlynál a későbbi nyer, mert az dönt. */
const SULY: Partial<Record<WorldEvent['type'], [Mi, number]>> = { boom: ['boom', 5], out: ['out', 5], fell: ['fell', 4], hit: ['hit', 2] };

type Hely = { x: number; y: number } | null;
/** `hol`: helyenként hol látszott a figura, a kép arányában. A karika ezt követi. */
interface Kocka { kep: HTMLCanvasElement; at: number; hol: Hely[] }
interface Pillanat { mi: Mi; suly: number; slot: number; at: number }
/** Egy kör emlékképe az albumba. `slot` -1, ha nem egyvalakiről szól. */
export interface Foto { kep: HTMLCanvasElement; slot: number; alairas: string; jatek: string; mutans: boolean }

const vaszon = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/**
 * Biztonsági kamera: játék közben az utolsó pillanatok kicsinyített képei körbe-körbe íródnak, és a legnagyobb esemény körüli rész megmarad.
 * A kész képet másolja, ezért mind a 29 játékkal működik, és egyik nézetnek sem kell tudnia róla.
 */
export class Kamera {
  readonly album: Foto[] = [];
  private kor: Kocka[] = [];
  private tar: HTMLCanvasElement[] = [];
  private kesz: Kocka[] = [];
  private jo: Pillanat | null = null;
  private keres: Pillanat | null = null;
  private utolso = 0;
  /** Két felvétel közti idő ms-ban. Gyenge gépen nő, hogy a másolás az idő hatodánál többet ne vigyen el, de egyetlen akadás ne ritkítsa meg hosszan a felvételt. */
  private koz = 1000 / SURU;
  private lejatszas: { t: number; kockak: Kocka[]; p: Pillanat; alairas: string; nev: string; vege: () => void } | null = null;
  private hallotta = false;
  private hanyadik = 0;

  constructor(private readonly tv: HTMLElement, private readonly vetito: HTMLCanvasElement) { vetito.width = W; vetito.height = H; }

  /** Új menet: tiszta szalag. */
  indul(): void { const regi = [...this.kor, ...this.kesz]; this.kor = []; this.kesz = []; this.jo = this.keres = null; this.elenged(regi); }
  /** A vászon csak akkor írható újra, ha sem a körben, sem a megtartott jelenetben nincs már rá szükség. */
  private elenged(k: Kocka[]): void { for (const e of k) if (!this.kor.includes(e) && !this.kesz.includes(e) && !this.tar.includes(e.kep)) this.tar.push(e.kep); }
  /** Akiről a megtartott jelenet szól. */
  get fo(): number { return this.jo?.slot ?? 0; }

  /** Közvetlenül a kirajzolás után kell hívni, mert a színpad vászna később már üres lehet. */
  felvesz(szinpad: HTMLCanvasElement, now: number, hol: () => Hely[]): void {
    if (now - this.utolso < this.koz) return;
    this.utolso = now;
    if (this.kor.length >= HELY) this.elenged([this.kor.shift()!]);
    const kep = this.tar.pop() ?? vaszon(W, H), g = kep.getContext('2d')!, start = performance.now();
    // A vászon közepéből 16:9-es részt veszünk, bármilyen arányú is a képernyő.
    const s = Math.min(szinpad.width / W, szinpad.height / H), w = W * s, h = H * s;
    g.drawImage(szinpad, (szinpad.width - w) / 2, (szinpad.height - h) / 2, w, h, 0, 0, W, H);
    this.koz = Math.max(1000 / SURU, this.koz * 0.6, Math.min(160, 6 * (performance.now() - start)));
    this.kor.push({ kep, at: now, hol: hol() });
    if (this.keres && now - this.keres.at > UTANA * 1000) this.megtart();
  }
  /** Történt valami. */
  esemeny(e: WorldEvent, now: number): void {
    const s = SULY[e.type];
    if (!s || e.slot < 0) return;
    const [mi, suly] = s, regi = this.keres ?? this.jo;
    // Ha épp most vettünk fel egy ugyanilyen erős jelenetet, a tömeges kiesésből az első szereplő marad.
    if (regi && (suly < regi.suly || (suly === regi.suly && now - regi.at < 400))) return;
    this.keres = { mi, suly, slot: e.slot, at: now };
  }
  private megtart(): void {
    const p = this.keres!;
    this.keres = null;
    // A képek a körben is bent maradnak, mert egy rögtön következő, nagyobb esemény előzménye is ez.
    const regi = this.kesz;
    this.kesz = this.kor.filter((k) => k.at >= p.at - ELOTTE * 1000);
    this.elenged(regi);
    this.jo = p;
  }

  /** Vége a körnek: az emlékkép az albumba kerül. Igaz, ha van elég kocka a visszajátszáshoz. */
  zar(now: number, jatek: string, mutans: boolean, gyoztes: number, albumba: boolean): boolean {
    if (this.keres) this.megtart();
    if (!this.jo && this.kor.length) { this.keres = { mi: 'vege', suly: 0, slot: gyoztes, at: now - 500 }; this.megtart(); }
    const { jo, kesz } = this;
    if (!jo || !kesz.length) return false;
    const lista = KEPALAIRAS[jo.mi], alairas = lista[this.hanyadik++ % lista.length];
    if (albumba) {
      const kep = vaszon(W, H), kocka = kesz.reduce((a, b) => (Math.abs(b.at - jo.at - 120) < Math.abs(a.at - jo.at - 120) ? b : a));
      this.rajzol(kep.getContext('2d')!, kocka, null, 0, jo.slot, kocka.hol[jo.slot] && jo.mi !== 'vege' ? 0.5 : 0, 0);
      this.album.push({ kep, slot: jo.slot, alairas, jatek, mutans });
    }
    this.felirat = alairas;
    return kesz.length >= 5; // Kevesebb kockából diavetítés lenne, a fotó viszont akkor is megvan.
  }
  private felirat = '';
  private itt = { x: 0.5, y: 0.5 };

  /** Lassítva visszajátssza a felvételt. `vege`: a végén, vagy ha átugorják. */
  lejatszik(nev: string, nyugodt: boolean, vege: () => void): void {
    // Kevesebb mozgást kérő gépen a visszatekerés villogása kimarad, a felvétel nem.
    this.lejatszas = { t: nyugodt ? TEKER : 0, kockak: this.kesz, p: this.jo!, alairas: this.felirat, nev, vege };
    this.hallotta = false;
    this.itt = { x: 0.5, y: 0.5 };
    this.tv.hidden = false;
    this.tv.classList.remove('most');
    const [, ki, mit] = this.tv.querySelectorAll('b');
    ki.textContent = nev; mit.textContent = this.felirat;
    this.tv.style.setProperty('--c', CHARACTERS[this.jo!.slot]?.color ?? '#edf2ee');
  }
  /** `szol`: igaz, ha a végén szólni kell annak, aki elindította. */
  leall(szol: boolean): void {
    const l = this.lejatszas;
    this.lejatszas = null;
    this.tv.hidden = true;
    if (l && szol) l.vege();
  }

  step(dt: number): void {
    const l = this.lejatszas;
    if (!l) return;
    l.t += dt;
    const g = this.vetito.getContext('2d')!, { kockak, p } = l, eleje = kockak[0].at, hossz = kockak[kockak.length - 1].at - eleje;
    if (l.t < TEKER) {
      // Visszatekerés: a képek hátrafelé suhannak, torzult csíkokkal.
      const u = l.t / TEKER;
      this.rajzol(g, kockak[Math.floor((1 - u) * (kockak.length - 1))], null, 0, p.slot, 0, 0);
      for (let i = 0; i < 9; i++) { const y = Math.random() * H, h = 2 + Math.random() * 16; g.drawImage(this.vetito, 0, y, W, h, (Math.random() - 0.5) * 90, y, W, h); g.fillStyle = `rgba(255,255,255,${Math.random() * 0.4})`; g.fillRect(0, y, W, 1 + Math.random() * 3); }
      return;
    }
    const at = eleje + (l.t - TEKER) * 1000 * LASSU, n = kockak.findIndex((k) => k.at > at), ota = (at - p.at) / 1000;
    if (n < 0 || at > eleje + hossz) { this.leall(true); return; }
    const a = kockak[Math.max(0, n - 1)], b = kockak[n], u = b.at > a.at ? (at - a.at) / (b.at - a.at) : 0;
    const egyedi = p.mi !== 'vege', kozel = egyedi ? Math.min(1, Math.max(0, (ota + 0.75) / 0.8)) : 0;
    this.rajzol(g, a, b, Math.min(1, Math.max(0, u)), p.slot, kozel * kozel * (3 - 2 * kozel), egyedi ? Math.max(0, ota + 0.1) : 0);
    if (!this.hallotta && ota > -0.05) { this.hallotta = true; this.tv.classList.add('most'); }
  }
  /** Egy kép, a következőbe átúsztatva. `kozel`: 0-1, mennyire hajol rá a szereplőre. `kor`: ennyi mp óta rajzolódik köré a karika. */
  private rajzol(g: CanvasRenderingContext2D, a: Kocka, b: Kocka | null, u: number, slot: number, kozel: number, kor: number): void {
    const innen = a.hol[slot] ?? b?.hol[slot] ?? this.itt, oda = b?.hol[slot] ?? innen, p = { x: innen.x + (oda.x - innen.x) * u, y: innen.y + (oda.y - innen.y) * u };
    this.itt = p; // Ha a figura eltűnik a képről, a karika ott marad, ahol utoljára látszott.
    const z = 1 + 0.6 * kozel, w = W / z, h = H / z, x = Math.max(0, Math.min(W - w, p.x * W - w / 2)), y = Math.max(0, Math.min(H - h, p.y * H - h / 2));
    g.globalAlpha = 1;
    g.drawImage(a.kep, x, y, w, h, 0, 0, W, H);
    if (b) { g.globalAlpha = u; g.drawImage(b.kep, x, y, w, h, 0, 0, W, H); g.globalAlpha = 1; }
    if (kor <= 0) return;
    // Kézzel húzott karika, mint a sportközvetítésben.
    const cx = (p.x * W - x) * z, cy = (p.y * H - y) * z, ive = Math.min(1, kor / 0.28) * Math.PI * 2.15;
    g.lineCap = 'round';
    for (const [szin, vastag] of [['#10201f', 13], [CHARACTERS[slot]?.color ?? '#edf2ee', 7]] as const) {
      g.strokeStyle = szin; g.lineWidth = vastag; g.beginPath();
      for (let i = 0; i <= 36; i++) { const s = -2 + (ive * i) / 36, r = 1 + 0.05 * Math.sin(s * 1.5); g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(s) * 62 * r, cy + Math.sin(s) * 56 * r); }
      g.stroke();
    }
  }

  /** Az este képei egyetlen letölthető plakáton. */
  plakat(cim: string): HTMLCanvasElement {
    const n = this.album.length, oszlop = n > 6 ? 4 : n > 4 ? 3 : Math.max(1, Math.min(2, n)), sor = Math.ceil(n / oszlop), szel = 1920, koz = 44, kw = (szel - koz * (oszlop + 1)) / oszlop, kh = (kw - 32) * (H / W) + 128;
    const c = vaszon(szel, Math.round(230 + sor * (kh + koz))), g = c.getContext('2d')!;
    g.fillStyle = '#10201f'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#edf2ee'; g.textAlign = 'center'; g.font = '900 120px Tabla, sans-serif'; g.fillText(cim, szel / 2, 150, szel - 100);
    this.album.forEach((f, i) => {
      g.save();
      g.translate(koz + (i % oszlop) * (kw + koz) + kw / 2, 200 + Math.floor(i / oszlop) * (kh + koz) + kh / 2);
      g.rotate(((i * 37) % 7 - 3) * 0.008);
      g.fillStyle = '#edf2ee'; g.fillRect(-kw / 2, -kh / 2, kw, kh);
      g.drawImage(f.kep, -kw / 2 + 16, -kh / 2 + 16, kw - 32, (kw - 32) * (H / W));
      g.fillStyle = '#10201f'; g.font = '900 52px Tabla, sans-serif'; g.fillText(f.alairas, 0, kh / 2 - 60, kw - 40);
      g.font = '700 26px Szoveg, sans-serif'; g.fillText(f.jatek, 0, kh / 2 - 22, kw - 40);
      g.restore();
    });
    return c;
  }
}
