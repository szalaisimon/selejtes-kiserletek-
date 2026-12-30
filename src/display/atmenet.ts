/** Két jelenet között: az utolsó kép ferdén elhúzódik, mögötte már az új él. Semmit sem késleltet, mert a játék közben megy tovább. */
const IDO = 480, GORBE = 'cubic-bezier(.62,0,.22,1)';

export class Atmenet {
  private readonly g: CanvasRenderingContext2D;
  private futnak: Animation[] = [];

  constructor(private readonly doboz: HTMLElement, private readonly kep: HTMLCanvasElement, private readonly nyugodt: () => boolean) {
    this.g = doboz.querySelector('canvas')!.getContext('2d')!;
  }

  /** `rajzol`: kirajzolja a mostani, még régi jelenetet. A váltás előtt kell hívni. */
  elkap(rajzol: () => void): void {
    if (document.hidden) return;
    const { canvas } = this.g, k = Math.min(1, 1280 / Math.max(1, this.kep.width));
    rajzol();
    canvas.width = Math.max(1, Math.round(this.kep.width * k)); canvas.height = Math.max(1, Math.round(this.kep.height * k));
    this.g.drawImage(this.kep, 0, 0, canvas.width, canvas.height);
    this.helyre();
    this.megy([[0, 0], [118, 0], [106, 100], [0, 100]]);
  }
  /** Vágás ugyanabban a játékban: a régi képet már nem lehet elkapni, ezért festék csapódik elé, és az húzódik el. */
  csap(): void {
    if (document.hidden) return;
    const { canvas } = this.g;
    canvas.width = canvas.height = 2; this.g.fillStyle = '#10201f'; this.g.fillRect(0, 0, 2, 2);
    this.helyre();
    this.megy([[0, 0], [118, 0], [106, 100], [0, 100]]);
  }
  /** A próba kis képéből nő ki az éles kör. */
  no(elotte: DOMRect): void {
    const m = this.kep.getBoundingClientRect();
    if (document.hidden || this.nyugodt() || !elotte.width || elotte.width > m.width * 0.95) return;
    this.kep.animate([{ transformOrigin: '0 0', transform: `translate(${elotte.left - m.left}px,${elotte.top - m.top}px) scale(${elotte.width / m.width},${elotte.height / m.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: IDO, easing: GORBE });
  }

  /** Pontosan a kép fölé: a próbában az csak a képernyő egy része. */
  private helyre(): void {
    const h = this.kep.getBoundingClientRect();
    Object.assign(this.doboz.style, { left: `${h.left}px`, top: `${h.top}px`, width: `${h.width}px`, height: `${h.height}px` });
  }
  private megy(alak: [number, number][]): void {
    for (const a of this.futnak) a.cancel();
    const kepe = this.g.canvas, sav = this.doboz.querySelector('i')!, poli = (tol: number) => `polygon(${alak.map(([x, y]) => `${x ? x - tol : -20}% ${y}%`).join()})`;
    this.doboz.hidden = false;
    const kesz = this.nyugodt()
      ? [this.doboz.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' })]
      : [kepe.animate([{ clipPath: poli(0) }, { clipPath: poli(130) }], { duration: IDO, easing: GORBE, fill: 'forwards' }),
        sav.animate([{ transform: 'translateX(118%) skewX(-12deg)' }, { transform: 'translateX(-30%) skewX(-12deg)' }], { duration: IDO, easing: GORBE, fill: 'forwards' })];
    this.futnak = kesz;
    kesz[0].onfinish = () => { this.doboz.hidden = true; };
  }
}
