import {FINAL_IDS,FINALS,type FinalId} from '../shared/dontok.ts';
import { symbolSvg, upper } from '../shared/characters.ts';
import { cargoSvg } from '../shared/ikonok.ts';
import { findMode, MODES } from '../shared/modes.ts';
import { DRAW, DRAW_TIME, EVENT_REVEAL, EVENT_TIME, PARTS, walkAt, walkTime, type BoardState, type Organ } from '../shared/palya.ts';
import { eventText, screenText, stepText, waitText } from '../shared/palyaszoveg.ts';
import { COLORS, MAX_PLAYERS } from '../shared/protocol.ts';
import { ROLL_TIME } from './kockak.ts';

/** A sorsoló dob: ennyi kártya fut el, gyorsan indul, és hosszan kigurul. */
const REEL = { start: 1, cards: 24, easing: 'cubic-bezier(.22,.62,.28,1)' };


const SLOTS = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
const make = (className: string, html = '') => { const e = document.createElement('div'); e.className = className; e.innerHTML = html; return e; };
/** A nevet a játékos írja be: szövegként kerül a lapra. */
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const away = (left: number) => (left ? `${left} mező az agyig` : 'Célba ért!');
/** A sor végig rögzített, a kiemelés balról jobbra halad. */
export class BoardLabels {
  private head = make('mondo sign', '<div><header></header><h2 class="big"></h2><p></p></div>');
  private next = make('sorsolo');
  private drawKey = '';
  private spin?: Animation;
  /** A sorsoló képei betöltéskor lejönnek, hogy az első pörgésnél se akadjon el a dob. */
  private readonly pictures = ['jatek-csata', ...MODES.map((m) => `jatek-${m.id}`), ...FINAL_IDS.map((id) => `donto-${id}`)].map((name) => Object.assign(new Image(), { src: `/palyak/${name}.jpg` }));
  private drawTitle?: HTMLElement;
  private drawWinner = '';
  private row = make('lapok');
  private flying = make('repul');
  private marker = make('jelolo');
  private cards = SLOTS.map(i => {
    const card = make('jatekos', `<b class="lepes"></b><header>${symbolSvg(i)}<span></span><small><b></b><svg viewBox="0 0 24 22"><path d="M12 21C-4 10 2 0 8 1c2 0 4 2 4 4 0-2 2-4 4-4 6-1 12 9-4 20z"/></svg></small></header><div class="reszek">${PARTS.map(p => `<i>${cargoSvg(p)}</i>`).join('')}</div><footer></footer>`);
    card.style.setProperty('--c', COLORS[i]);
    return card;
  });
  private board: BoardState | null = null;
  private flown = '';
  private rolledAt = 0;
  private remaining: number | null = null;
  private current = '';
  private message = '';
  /** A szobaesemény első mondata: amíg nem derül ki, mi lesz belőle. */
  private build: { title: string; text: string } | null = null;

  constructor(private root: HTMLElement, private at: (slot: number) => { x: number; y: number }, private who: (slot: number) => { human: boolean; online: boolean }) {
    this.row.append(...this.cards);
    root.append(this.marker, this.head, this.next, this.row, this.flying);
  }

  draw(b: BoardState, name: (slot: number) => string): void {
    const before = this.board, turn = b.turn;
    this.board = b;
    // Az új szakasz ideje a következő állapottal jön meg, addig a régi nem számít.
    if (before?.phase !== b.phase || before.turn !== turn || before.round !== b.round) this.remaining = null;
    this.root.dataset.phase = b.phase;
    const {title, text} = screenText(b, name);
    const [header,h,p] = this.head.firstElementChild!.children;
    const isTurn = turn !== null;
    this.root.classList.toggle('soros', isTurn);
    if (isTurn) {
      this.root.style.setProperty('--active', COLORS[turn]);
      const n = b.order.indexOf(turn);
      const html = `<b>${symbolSvg(turn)}${safe(upper(name(turn)))}</b><span>${b.round}. KÖR · ${n+1}/${b.order.length}</span>`;
      if (header.innerHTML !== html) header.innerHTML = html;
      if (turn !== before?.turn || !this.marker.firstChild) this.marker.innerHTML = `${symbolSvg(turn)}<b></b>`;
      if (b.dice[turn] && !before?.dice[turn]) this.rolledAt = performance.now();
    }
    this.marker.hidden = !isTurn;
    this.current = title; this.message = text;
    this.build = b.event ? eventText(b, name).before : null;
    if (!this.build) { if (h.textContent !== title) h.textContent = title; if (p.textContent !== text) p.textContent = text; }
    const active = b.phase === 'valasztas' && !b.chosen ? b.chooser : turn;
    for (const i of SLOTS) {
      const card = this.cards[i], had = before?.parts[i] ?? b.parts[i];
      card.hidden = !b.playing[i];
      if (!b.playing[i]) continue;
      const [badge, top, parts, footer] = card.children;
      const index = b.order.indexOf(i);
      card.style.order = String(index);
      top.children[1].textContent = upper(name(i));
      top.lastElementChild!.firstElementChild!.textContent = String(b.phase === 'agy' ? b.start[i] : b.lives[i]); // Gyűjtés közben a saját, a döntő előtt már az induló élet.
      if (b.phase !== 'lepes' || i !== turn) footer.textContent = away(b.plan.left[b.at[i]]); // A lépőé mezőről mezőre fogy, lásd `tick`.
      PARTS.forEach((part, n) => {
        const box = parts.children[n], on = b.parts[i].includes(part);
        box.classList.toggle('van', on);
        if (on && !had.includes(part)) this.flash(box, 'uj'); else if (!on && had.includes(part)) this.flash(box, 'ment');
      });
      const now = active === i;
      card.classList.toggle('most', now);
      card.classList.toggle('kesz', b.ready[i] && b.phase === 'szabaly');
      badge.textContent = b.phase === 'agy' ? b.start[i] + ' ÉLET'
        : b.phase === 'helyezes' ? `${b.place[i]}. HELY${b.bonus[i] ? '  +'+b.bonus[i] : ''}`
        : now ? (b.phase === 'valasztas' ? 'VÁLASZT' : 'MOST')
        : isTurn && index === b.order.indexOf(turn)+1 ? 'UTÁNA' : '';
    }
    this.fly(b);
    this.drawGames(b, name);
    this.tick(this.remaining);
  }

  /** A nyerő kártya helyét a szerver eredménye rögzíti, a kijelző csak lejátszik. */
  private drawGames(b: BoardState, name: (slot: number) => string): void {
    const choosing = b.phase === 'valasztas';
    this.next.hidden = !choosing && b.phase !== 'sorsolas';
    if (this.next.hidden) { this.drawKey = ''; this.spin?.cancel(); return; }
    const ids = b.offer;
    const label=(id:string)=>b.finalDraw?FINALS[id as FinalId]:findMode(id)!.name;
    const key = [b.round,b.phase,b.chooser,b.chosen,...ids].join('.');
    if (key === this.drawKey) return;
    this.drawKey = key;
    this.remaining = DRAW_TIME;
    this.spin?.cancel();
    const card = (id: string) => {
      const prefix=b.finalDraw?'donto':'jatek';
      return `<article class="${ids.includes(id) ? 'eszelyes' : 'kimarad'}"><img src="/palyak/${prefix}-${id}.jpg" alt=""><b class="big">${safe(upper(label(id)))}</b></article>`;
    };
    const manual = b.chooser !== null;
    const source = b.finalDraw?'DÖNTŐ · '+ids.length+' esélyes pálya':manual ? `${safe(name(b.chooser!))} ${choosing ? 'választhat a színes játékok közül' : 'választása'}` : `${b.round === 0 ? 'Első minijáték' : 'Következő minijáték'} · ${b.round + 1}. kör, legfeljebb ${b.rounds} · ${ids.length} esélyes`;
    this.next.className = (b.finalDraw?'sorsolo dontopalyak':'sorsolo') + (choosing ? ' dontes' : '');
    this.next.innerHTML = `<div class="forras">${source}</div><h2 class="big"></h2>
      <div class="kinalat">${(b.finalDraw?FINAL_IDS:MODES.map(m=>m.id)).map(card).join('')}</div>`;
    this.drawTitle = this.next.querySelector('h2')!;
    if (choosing) {
      this.drawTitle.textContent = 'VÁLASSZ A TELEFONODON!';
      return;
    }
    const selected = b.chosen!;
    this.drawWinner = upper(label(selected));
    this.drawTitle.textContent = manual ? 'KIVÁLASZTVA' : 'SORSOLÁS';
    const reel = make('dob'), strip = make('szalag');
    // A dob mindig folyamatosan csúszik. A Windows akkumulátorkímélő módja is csökkentett mozgást kér, attól még sorsolásnak kell látszania.
    const stop = REEL.start + REEL.cards, start = REEL.start, win = ids.indexOf(selected);
    strip.innerHTML = Array.from({length: stop+3}, (_,i) => card(ids[(win+i-stop+ids.length*stop)%ids.length])).join('');
    strip.children[stop].className = 'nyertes';
    reel.append(strip, make('mutato'));
    this.next.append(reel);
    const shift = (n: number) => `translate3d(${-100*n}%,0,0)`;
    this.spin = strip.animate([{ transform: shift(start) }, { transform: shift(stop) }], {
      duration: DRAW.spin*1000, delay: DRAW.preview*1000, easing: REEL.easing, fill: 'both'
    });
  }

  /** A be- és kijárat szűkülő képe a szoba színében zárul. */
  private iris(organ: Organ): void {
    if (this.szoba === organ) return;
    this.szoba = organ;
    const { style } = this.root.ownerDocument.documentElement;
    style.setProperty('--iris', { gyomor: '#c98f62', szaj: '#c4707f', agy: '#9b86cc' }[organ]); style.setProperty('--iris2', { gyomor: '#7a4c3a', szaj: '#7d3f55', agy: '#574a86' }[organ]);
  }
  private szoba: Organ | null = null;

  /** Kocka és ráadás külön látszik, a végösszeg a lépés alatt is olvasható. */
  tick(left: number | null): void {
    this.remaining = left;
    const b = this.board;
    if (b?.phase === 'sorsolas' && this.spin && this.drawTitle && left !== null) {
      // A dob magától pörög, és menet közben semmi sem ráncigálja: egy lassú gép órája sem állíthatja vissza.
      // Csak az elején igazodik a szerverhez, vagy ha a kijelző sokat kihagyott, például most nyitották meg.
      const at = Math.max(0, (DRAW_TIME - left) * 1000), now = Number(this.spin.currentTime ?? 0), stopped = (DRAW.preview + DRAW.spin) * 1000, off = at - now;
      if ((now < stopped && off > 1200) || (now < DRAW.preview * 800 && Math.abs(off) > 150)) this.spin.currentTime = at;
      const reveal = Number(this.spin.currentTime ?? 0) >= stopped;
      this.next.classList.toggle('megvan', reveal);
      const label = reveal ? this.drawWinner : b.chooser !== null ? 'KIVÁLASZTVA' : 'SORSOLÁS';
      if (this.drawTitle.textContent !== label) this.drawTitle.textContent = label;
    }
    if (!b || b.turn === null) return;
    const i = b.turn, d = b.dice[i], bonus = b.bonus[i], near = b.plan.rooms.find((r) => r.entry === b.at[i] || r.steps.includes(b.at[i]) || b.paths[i].some((id) => r.steps.includes(id)));
    if (near) this.iris(near.organ);
    let title = this.current, text = this.message, rest = 0;
    if (this.build && left !== null && left > EVENT_TIME - EVENT_REVEAL) ({ title, text } = this.build);
    else if (d && (b.phase === 'dobas' || b.phase === 'lepes')) {
      const n = d.reduce((a,b) => a+b, 0) + bonus;
      if (b.phase === 'lepes' || performance.now() - this.rolledAt >= ROLL_TIME * 1000) {
        title = `${n} LÉPÉS`;
        if (b.phase === 'lepes') {
          const path = b.paths[i], steps = path.length - 1, done = left === null ? 0 : Math.floor(walkAt(walkTime([path]) - left, steps)), foot = this.cards[i].children[3], far = away(b.plan.left[path[done]]);
          const room=b.plan.rooms.find(r=>r.steps.includes(path[done])||r.organ==='agy'&&r.exit===path[done]);
          title = room ? ({agy:'AGYSZOBA',szaj:'SZÁJÜREG',gyomor:'GYOMORSZOBA'})[room.organ] : stepText(steps, done); rest = steps - done;
          if (foot.textContent !== far) foot.textContent = far;
        }
        if(b.phase==='lepes'&&b.tooth&&b.at[i]===b.plan.tooth&&rest===0){
          title='MEGFOGOTT!';
          text='A következő dobásnál '+b.tooth+' kell. A ráadás nem számít.';
        }else if(b.phase==='dobas'&&b.tooth&&b.at[i]===b.plan.tooth){
          title=d[0]>=b.tooth?'SIKERÜLT!':'KEVÉS!';
          text='Dobás · '+d[0]+'   /   Fog · '+b.tooth+'+';
        }else text = `Dobás · ${d.join(' + ')}${bonus ? ' + ' + bonus + ' ráadás' : ''}`;
      } else title = 'GURUL A KOCKA…';
    } else ({ title, text } = waitText(b, this.who(i)) ?? { title, text });
    const count = this.marker.lastElementChild, value = rest ? String(rest) : '';
    if (count && count.textContent !== value) count.textContent = value;
    const [,h,p] = this.head.firstElementChild!.children;
    if (h.textContent !== title) h.textContent = title;
    if (p.textContent !== text) p.textContent = text;
  }

  /** Ennyi van hátra a látható dob szerint: a kattogás is ehhez igazodik, így a hang és a kép mindig együtt jár. */
  drawLeft(left: number | null): number | null { return left === null || !this.spin ? left : DRAW_TIME - Number(this.spin.currentTime ?? 0) / 1000; }
  /** A sorsoló vagy a választó lapja teljesen eltakarja a táblát. */
  get covering(): boolean { return !this.next.hidden; }

  follow(): void {
    const i = this.board?.turn;
    if (i == null) return;
    // Ha a bábu a kép szélén túl jár, a jelölő a szélén mutatja, merre van.
    const { x, y } = this.at(i), edge = innerHeight * 0.05, px = Math.max(edge, Math.min(innerWidth - edge, x)), py = Math.max(edge * 2, Math.min(innerHeight - edge, y));
    this.marker.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-125%)`;
  }

  private flash(e: Element, name: string): void { e.classList.remove('uj', 'ment'); void (e as HTMLElement).offsetWidth; e.classList.add(name); }

  /** A megszerzett vagy ellopott testrész odarepül az új gazdája kártyájára. */
  private fly(b: BoardState): void {
    const key = `${b.round}.${b.phase}.${JSON.stringify(b.gains)}`;
    if (key === this.flown || !b.gains.length) { if (!b.gains.length) this.flown = key; return; }
    this.flown = key;
    const fresh = b.gains;
    fresh.forEach((g, n) => {
      const who = g.to ?? g.from!, card = this.cards[who].children[2].children[PARTS.indexOf(g.part)].getBoundingClientRect(), from = g.from !== null && g.to !== null ? this.cards[g.from].children[2].children[PARTS.indexOf(g.part)].getBoundingClientRect() : null;
      const head = this.at(who), a = from ? { x: from.x + from.width / 2, y: from.y } : g.to === null ? { x: card.x, y: card.y } : head, c = g.to === null ? { x: head.x, y: innerHeight * 1.2 } : { x: card.x + card.width / 2, y: card.y + card.height / 2 };
      const e = make('darab', cargoSvg(g.part)), high = Math.min(a.y, c.y) - innerHeight * 0.16;
      e.style.setProperty('--c', COLORS[who]);
      this.flying.append(e);
      const frames = Array.from({ length: 13 }, (_, i) => { const t = i / 12, y = (1 - t) ** 2 * a.y + 2 * t * (1 - t) * (2 * high - (a.y + c.y) / 2) + t * t * c.y; return { transform: `translate(${a.x + (c.x - a.x) * t}px,${y}px) translate(-50%,-50%) rotate(${360 * t}deg) scale(${1.9 - 1.1 * t})` }; });
      e.animate(frames, { duration: 850, delay: n * 130, easing: 'ease-in', fill: 'backwards' }).onfinish = () => e.remove();
    });
  }

}
