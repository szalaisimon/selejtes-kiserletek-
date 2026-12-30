import { CSAPATOK, FELVONASOK, MEGY, SUGAR_PONT, type CsataState } from '../minigames/csata/state.ts';
import { symbolSvg, upper } from '../shared/characters.ts';
import { COLORS } from '../shared/protocol.ts';
import type { WorldEvent } from '../shared/protocol.ts';

const make = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
/** A nevet a játékos írja be: szövegként kerül a lapra. */
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const KOPONYA = '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M32 6C17 6 8 15 8 27c0 8 4 13 9 16v9h7v-6h5v6h6v-6h5v6h7v-9c5-3 9-8 9-16C56 15 47 6 32 6zM22 22a6 7 0 1 1 0 14 6 7 0 0 1 0-14zm20 0a6 7 0 1 1 0 14 6 7 0 0 1 0-14z"/></svg>';
const SZEM = '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="m12 22-3-16 12 8L32 3l11 11 12-8-3 16z"/><path fill-rule="evenodd" d="M32 26c13 0 22 9 26 16-4 7-13 16-26 16S10 49 6 42c4-7 13-16 26-16zm0 5a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 5a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/></svg>';
export const CIMER = [KOPONYA, SZEM] as const;
const ZSOLDOS = `<i class="cs-kep zsoldos">${KOPONYA}</i>`;
/** A felvonások pontjai sorban, a végén a közös sugáré. */
const PONTOK = [FELVONASOK[1].pont, FELVONASOK[2].pont, FELVONASOK[3].pont, SUGAR_PONT];

/** A nagy csata feliratai: szembenállás, felvonáscímek, csapatállás, telitalálatok, hős. A 3D-kép fölött ülnek, és csak akkor nyúlnak a laphoz, ha tényleg változik valami. */
export class CsataFelirat {
  private lap = make('cs-lap'); private hud = make('cs-hud'); private be = make('cs-be');
  private fuggony = make('cs-fuggony', '<i></i>'); private fuggonyHol = 1; private zaras = 0;
  private readonly nyugodt = matchMedia('(prefers-reduced-motion:reduce)');
  private kulcs = ''; private hudKulcs = ''; private csikKulcs = ''; private beig = 0;
  /** Az előre betöltött arcképek. */
  private readonly kepek = COLORS.map((_, i) => Object.assign(new Image(), { src: `/portre/${i}.webp` }));

  constructor(private root: HTMLElement, private nev: (slot: number) => string) { root.append(this.hud, this.be, this.fuggony, this.lap); this.hud.classList.add('el'); this.fuggony.hidden = true; }

  private arc(ki: number): string { return ki < 0 ? ZSOLDOS : `<i class="cs-kep" style="--c:${COLORS[ki]}"><img src="${this.kepek[ki].src}" alt=""></i>`; }
  private mutat(kulcs: string, osztaly: string, html: () => string): void {
    if (kulcs === this.kulcs) return;
    this.kulcs = kulcs;
    // A régi lap nem tűnik el: a saját mozdulatával kimegy, közben már jön az új.
    const regi = this.lap;
    this.lap = make(`cs-lap ${osztaly}`, html());
    if (!regi.firstChild || this.nyugodt.matches) regi.replaceWith(this.lap);
    else { regi.classList.add('ki'); regi.after(this.lap); setTimeout(() => regi.remove(), 340); }
  }
  /** Díszletcsere két felvonás között: a függöny az előző végén csapódik be, és a következő címe alatt húzódik el. A játék órájára jár. */
  private takar(s: CsataState): void {
    const be = s.sz === 'vege' && s.fel < 3 && !s.proba, ki = s.sz === 'cim' && s.fel > 1 && !s.proba, u = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
    /** -1: még balra kint, 0: takar, 1: jobbra elment. */
    const hol = be ? -1 + u((0.5 - s.left) / 0.42) : ki ? u((s.t - 0.12) / 0.46) : 1, van = Math.abs(hol) < 1;
    if (hol === this.fuggonyHol) return; this.fuggonyHol = hol;
    this.fuggony.hidden = !van;
    if (van) { if (this.nyugodt.matches) this.fuggony.style.opacity = String(1 - Math.abs(hol)); else this.fuggony.style.transform = `translateX(${(hol * 150).toFixed(2)}vw) skewX(-9deg)`; }
  }

  /** `tabla`: a labortáblán még csak bejelentjük. `s`: maga a csata. Egyik sem: minden eltűnik. */
  draw(tabla: boolean, s: CsataState | null, now: number): void {
    const van = tabla || !!s;
    if (!van) {
      if (this.root.hidden) return;
      if (!this.zaras) { this.zaras = now + 340; this.mutat('', '', () => ''); this.hud.classList.add('el'); this.be.innerHTML = ''; this.fuggony.hidden = true; this.fuggonyHol = 1; }
      if (now > this.zaras) { this.root.hidden = true; this.hudKulcs = this.csikKulcs = ''; this.hud.innerHTML = ''; }
      return;
    }
    this.zaras = 0; this.root.hidden = false;
    if (tabla) { this.hud.classList.add('el'); this.mutat('hir', 'hir', () => '<div class="cs-sugarak"></div><div class="cs-szalag a"><b>FÉLIDŐ!</b></div><div class="cs-szalag b"><b>JÖN A NAGY CSATA</b></div><p>KÉT CSAPAT · HÁROM FELVONÁS · EGY SAVKIRÁLY</p>'); return; }
    if (!s) return;
    if (now > this.beig && this.be.firstChild) this.be.innerHTML = '';
    this.allas(s); this.takar(s);
    const f = FELVONASOK[s.fel], gazda = s.pont[0] + s.pont[1];
    /** Ennyit ér most a felvonás, a döntetlenekből maradt pontokkal együtt. */
    const er = PONTOK.slice(0, s.sz === 'sugar' ? 4 : s.fel).reduce((a, b) => a + b, 0) - gazda;
    switch (s.sz) {
      case 'vs': return this.mutat('vs', 'vs', () => {
        const oldal = (cs: 0 | 1) => `<section class="o${cs}"><h2>${CIMER[cs]}${CSAPATOK[cs].nev}</h2><div class="${s.harcosok.length > 4 ? 'harom' : ''}">${s.harcosok.filter((h) => h.cs === cs).map((h, i) => `<figure style="--k:${i}" class="${(h.ki < 0 ? '' : this.nev(h.ki)).length > 8 ? 'hosszu' : ''}">${this.arc(h.ki)}<figcaption>${h.ki < 0 ? 'ZSOLDOS' : safe(upper(this.nev(h.ki)))}</figcaption></figure>`).join('')}</div></section>`;
        return `${oldal(0)}${oldal(1)}<div class="cs-vs"><b>VS</b></div>`;
      });
      case 'cim': return this.mutat(`cim${s.fel}`, 'cim', () => `<div class="cs-tabla"><small>${s.fel}. FELVONÁS${er > 1 ? ` · ${er} PONTOT ÉR` : ''}</small><b>${f.cim}</b><strong>${f.teendo}</strong><p>${f.magyar}</p></div>`);
      case 'megy': return s.t < 0.9 ? this.mutat(`rajt${s.fel}`, 'rajt', () => '<b>RAJTA!</b>') : s.left < 5.2 ? this.mutat(`le${Math.ceil(s.left)}`, 'le', () => `<b>${Math.max(1, Math.ceil(s.left))}</b>`) : this.mutat('', '', () => '');
      case 'vege': return s.t < 2 ? this.mutat('', '', () => '') : this.mutat(`vege${s.fel}`, 'vege', () => (s.nyer === -1 || s.nyer === null ? '<div class="cs-szalag dont"><b>DÖNTETLEN</b><span>A pont továbbszáll a következőre!</span></div>' : `<div class="cs-szalag o${s.nyer}">${CIMER[s.nyer]}<b>${CSAPATOK[s.nyer].nev}</b><span>+${f.pont} PONT</span></div>`));
      case 'sugar': return s.t < 9.6 ? this.mutat('sugar', 'sugar', () => `<div class="cs-tabla"><small>UTOLSÓ CSAPÁS · MIND EGYÜTT</small><b>NYOMJÁTOK!</b><p>A szorgosabb csapat kap érte ${er} pontot.</p></div>`) : this.mutat('', '', () => '');
      case 'robban': return s.t < 3.1 ? this.mutat('', '', () => '') : this.mutat('rob', 'vege', () => '<div class="cs-szalag gyoz"><b>A SAVKIRÁLY ELSZÁLLT!</b></div>');
      case 'dij': return this.mutat('dij', 'veged', () => { const gy = s.pont[1] > s.pont[0] ? 1 : 0, dont = s.pont[0] === s.pont[1]; return `<div class="cs-szalag ${dont ? 'dont' : `o${gy}`}">${dont ? '' : CIMER[gy]}<b>${dont ? 'DÖNTETLEN' : `GYŐZÖTT A ${CSAPATOK[gy].nev}`}</b><span>${s.pont[0]} : ${s.pont[1]}</span></div>${s.hos === null ? '' : `<div class="cs-hos" style="--c:${COLORS[s.hos]}">${this.arc(s.hos)}<small>A CSATA HŐSE</small><b>${safe(upper(this.nev(s.hos)))}</b></div>`}`; });
    }
  }

  /** Két sáv felül, középen az idő és a pontok. A fekete-fehér a csapaté, a színes jelek a játékosoké. */
  private allas(s: CsataState): void {
    const kell = !['vs', 'dij', 'cim', 'robban'].includes(s.sz); if (this.hud.classList.contains('el') === kell) this.hud.classList.toggle('el', !kell); if (!kell) return;
    const kulcs = `${s.fel}${s.sz === 'sugar'}${s.pont}${s.harcosok.map((h) => h.ki)}`;
    if (kulcs !== this.hudKulcs) {
      this.hudKulcs = kulcs; this.csikKulcs = '';
      const oldal = (cs: 0 | 1) => `<section class="o${cs}">${CIMER[cs]}<div><header>${s.harcosok.filter((h) => h.cs === cs).map((h) => (h.ki < 0 ? '<i class="z"></i>' : `<i style="color:${COLORS[h.ki]}">${symbolSvg(h.ki)}</i>`)).join('')}<em></em></header><div class="cs-csik"><u></u></div></div></section>`;
      // Kis zászlók: ki hány pontnál tart, és mennyi van még hátra.
      const pip = PONTOK.reduce((a, b) => a + b, 0), a = s.pont[0], b = s.pont[1];
      this.hud.innerHTML = `${oldal(0)}<div class="cs-ora"><b></b><span>${Array.from({ length: pip }, (_, i) => `<i class="${i < a ? 'o0' : i >= pip - b ? 'o1' : ''}"></i>`).join('')}</span></div>${oldal(1)}`;
    }
    const vegso = s.sz === 'sugar', v = vegso || s.fel === 2, szam = vegso ? s.nyomas : s.allas, max = Math.max(vegso ? 40 : 24, ...szam), ora = s.sz === 'megy' || s.sz === 'sugar' ? String(Math.max(0, Math.ceil(s.sz === 'megy' ? Math.min(MEGY[s.fel], s.left) : s.left))) : '';
    const csik = [0, 1].map((cs) => (v ? szam[cs] / max : szam[cs]).toFixed(3)), felirat = [0, 1].map((cs) => (v ? `${szam[cs]} ${vegso ? 'NYOMÁS' : 'PONT'}` : s.fel === 1 ? 'HAJÓ' : 'TORONYROMBOLÁS')), k = csik.join() + felirat.join() + ora;
    if (k === this.csikKulcs) return; this.csikKulcs = k;
    [0, 1].forEach((cs) => { const o = this.hud.children[cs * 2] as HTMLElement; o.querySelector('u')!.style.transform = `scaleX(${csik[cs]})`; o.querySelector('em')!.textContent = felirat[cs]; o.classList.toggle('baj', s.fel === 1 && s.allas[cs] < 0.3); });
    this.hud.querySelector('.cs-ora b')!.textContent = ora;
  }

  /** Telitalálatnál a játékos arca vág be egy csíkon, mint a rajzfilmekben. */
  esemeny(events: readonly WorldEvent[], s: CsataState | null, now: number): void {
    if (!s || s.sz !== 'megy' || now < this.beig + 2600) return;
    for (const e of events) {
      const h = e.slot >= 0 ? s.harcosok.find((x) => x.ki === e.slot) : undefined; if (!h) continue;
      const mit = e.type === 'boom' && e.cue === 'bumm' ? 'TELIBE A HORDÓT!' : e.type === 'boom' && e.cue === 'ding' ? 'ARANYDENEVÉR!' : e.type === 'safe' && h.sor > 0 && h.sor % 3 === 0 ? `${h.sor} HIBÁTLAN!` : '';
      if (!mit) continue;
      this.beig = now + 1150; this.be.className = `cs-be o${h.cs}`; this.be.innerHTML = `<div style="--c:${COLORS[h.ki]}">${this.arc(h.ki)}<b>${mit}</b></div>`;
      return;
    }
  }
}
