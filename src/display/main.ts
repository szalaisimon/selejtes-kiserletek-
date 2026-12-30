import type { BemutatoAllapot } from '../minigames/donto/bemutato.ts';
import { FINAL_IDS, FINALS, HINTS, PRACTICE_LIVES } from '../shared/dontok.ts';
import { graphics } from './graphics.ts';
import { percent } from '../minigames/mutagen/state.ts';
import QRCode from 'qrcode';
import { Vector3 } from 'three';
import { BUILD } from '../shared/build.ts';
import { CHARACTERS, symbolSvg, upper } from '../shared/characters.ts';
import { CsataFelirat } from './csatafelirat.ts';
import { CSAPATOK, FELVONASOK } from '../minigames/csata/state.ts';
import { CSATA, FAMILIES, FINALE, MODES } from '../shared/modes.ts';
import { cargoSvg } from '../shared/ikonok.ts';
import { PARTS } from '../shared/palya.ts';
import { awards } from '../shared/palyaszoveg.ts';
import { DEFAULT_OPTIONS, MAX_PLAYERS, type GameOptions, type DisplayMsg, type MatchInfo, type PlayerInfo, type ToDisplay } from '../shared/protocol.ts';
import { pictogram } from './pictograms.ts';
import { Sound } from './sound.ts';
import { Stage, type Frame } from './stage.ts';
import { Tuzijatek } from './tuzijatek.ts';
import { Atmenet } from './atmenet.ts';
import { Kamera } from './kamera.ts';
import { Trutyi } from './trutyi.ts';
import { MUTACIOK } from '../shared/mutaciok.ts';
import { BoardLabels } from './palyafelirat.ts';
import { rehearse } from './palyaproba.ts';

const $ = (id: string) => document.getElementById(id)!;
const SLOTS = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
const el = (className: string, html = '', slot?: number) => {
  const e = document.createElement('div');
  e.className = className;
  e.innerHTML = html;
  if (slot !== undefined) e.style.setProperty('--c', CHARACTERS[slot].color);
  return e;
};
/** A DOM-hoz csak változáskor nyúlunk, mert a játék másodpercenként 60-szor hív ide. */
function text(e: Element, value: string) { if (e.textContent !== value) e.textContent = value; }
function cls(e: Element, name: string, on: boolean) { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); }
function hide(e: HTMLElement, on: boolean) { if (e.hidden !== on) e.hidden = on; }
/** Újraindítja a belépő mozgást. */
function replay(e: HTMLElement) { e.classList.remove('play'); void e.offsetWidth; e.classList.add('play'); }
function message(value: string | null) {
  $('msg').hidden = value === null;
  $('msg').textContent = value ?? '';
}

let stage: Stage;
const sound = new Sound();
sound.onchange = () => {
  text($('music'), 'ZENE ' + sound.volume + '% (Z)');
  text($('effects'), 'EFFEKTEK ' + sound.effectVolume + '% (H)');
  hide($('hang'), !sound.muted && !sound.locked);
  $('hang').lastElementChild!.innerHTML = sound.muted ? 'NÉMÍTVA<kbd>M</kbd>' : 'KATTINTS, HOGY SZÓLJON!';
};
let fadeVolume = 0;
function cycleVolume(track: 'music' | 'effects') {
  if (track === 'music') sound.cycleMusic();
  else sound.cycleEffects();
  text($('volume'), (track === 'music' ? 'ZENE ' + sound.volume : 'EFFEKTEK ' + sound.effectVolume) + '%');
  hide($('volume'), false);
  clearTimeout(fadeVolume);
  fadeVolume = window.setTimeout(() => hide($('volume'), true), 1200);
}
for (const track of ['music', 'effects'] as const) $(track).onclick = () => { $(track).blur(); cycleVolume(track); };
void sound.load();
let frameState: Frame = { figures: [], items: [], sweeper: null, elements: [], ice: '', extra: null };
let stateAt = 0, fresh = false, left: number | null = null;
let match: MatchInfo | null = null;
let players: PlayerInfo[] = [];
let socket: WebSocket;
const send = (m: DisplayMsg) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m)); };
const modeOf = (id: string) => (id === FINALE.id ? FINALE : id === CSATA.id ? CSATA : MODES.find((m) => m.id === id) ?? MODES[0]);
const nameOf = (i: number) => players[i]?.name || CHARACTERS[i].name;
const rockets = new Tuzijatek($('raketak') as HTMLCanvasElement);
rockets.onburst = (x, y) => {
  const hit = stage.struck(x, y);
  sound.rocket(hit < 0 ? 'nyilik' : 'talalt');
  if (hit >= 0) send({ t: 'talalat', slot: hit });
};
/** Ki hány szerencsemalacot lőtt le ezen az estén. Nem ér pontot, csak dicsőséget. */
const pigs: number[] = SLOTS.map(() => 0);
rockets.onpig = (slot, x, y) => {
  pigs[slot]++;
  sound.horn();
  send({ t: 'talalat', slot });
  const e = el('malac big', '<b></b><span></span>', slot);
  text(e.children[0], 'SZERENCSEMALAC!');
  text(e.children[1], `${upper(nameOf(slot))}${pigs[slot] > 1 ? ` · MÁR ${pigs[slot]} DARAB` : ''}`);
  e.style.left = `${Math.min(innerWidth * 0.84, Math.max(innerWidth * 0.16, x))}px`;
  e.style.top = `${y}px`;
  document.body.append(e);
  setTimeout(() => e.remove(), 2400);
};
/** A telefon felületén kijelölt pont a képernyőn. A váróban a csatlakozási tábla melletti részre céloznak. */
function rocket(slot: number, x: number, y: number) {
  if (document.hidden) return;
  const lobby = match?.screen === 'lobby', from = lobby ? 0.42 : 0.03;
  rockets.launch(slot, from + (0.97 - from) * x, lobby ? 0.2 + 0.62 * y : 0.08 + 0.72 * y);
  sound.rocket('indul');
}
/** Díszlövés a győztes két oldalán, az ő jelével. */
function salute(slots: number[]) { [[0.07, 0.24], [0.43, 0.2], [0.08, 0.5], [0.42, 0.48]].forEach(([x, y], i) => rockets.launch(slots[i % slots.length], x, y, 0.8, 0.7 + i * 0.35)); setTimeout(() => { if (match?.screen === 'final') sound.horn(); }, 1300); }
const trutyi = new Trutyi($('trutyi') as HTMLCanvasElement);
trutyi.onsplat = (slot, x, y) => {
  sound.splat();
  // Az ünneplésnél a győztest is el lehet találni: megszédül, és a telefonja is jelez.
  const hit = match?.screen === 'results' && !held ? stage.struck(x, y) : -1;
  if (hit >= 0 && hit !== slot) send({ t: 'talalat', slot: hit });
};
function goo(slot: number, x: number, y: number) {
  if (document.hidden) return;
  // A tábla mondata és a pontok olvashatók maradnak: a képernyő szélére nem lehet célozni.
  trutyi.dob(slot, 0.05 + 0.9 * x, 0.1 + 0.72 * y, match?.screen === 'play' ? 'bosszu' : match?.screen === 'board' ? 'tabla' : 'kor');
}
/** A biztonsági kamera. Amíg a visszajátszás megy, az eredmény képernyője vár (`held`). */
const kamera = new Kamera($('tv'), $('vetito') as HTMLCanvasElement);
let held: MatchInfo | null = null;
const nyugodt = matchMedia('(prefers-reduced-motion:reduce)');
const table = new BoardLabels($('tabla'), slot => stage.boardHead(slot), slot => ({ human: !!players[slot]?.human, online: !!players[slot]?.online }));

// --- Kapcsolat a szerverrel ---
function connect() {
  socket = new WebSocket(`ws://${location.host}/kijelzo`);
  socket.onopen = () => { message(null); if (saved) send({ t: 'options', options: saved }); if (!$('games').hidden) send({ t: 'choosing', on: true }); };
  socket.onmessage = (e) => {
    const msg: ToDisplay = JSON.parse(e.data);
    if (msg.t === 'state') {
      if (msg.ice !== frameState.ice && !document.hidden) sound.ice(frameState.ice, msg.ice);
      frameState = msg;
      left = msg.left; between = msg.count;
      if (!document.hidden) sound.tension(msg.tension);
      stateAt = performance.now();
      fresh = true;
      if ((msg.events.length || msg.fx.length) && !document.hidden) {
        stage.handle(msg.events, msg.fx, msg.figures);
        sound.world(msg.events, msg.fx);
        if (match?.screen === 'play' && frameState.extra?.kind === 'csata') csatalap.esemeny(msg.events, frameState.extra, performance.now());
        for (const ev of msg.events) {
          if (match?.screen !== 'play' || held) continue;
          kamera.esemeny(ev, performance.now());
          if (ev.type === 'score' && match.mode !== 'mutagen' && !modeOf(match.mode).controls.gesture && match.mode !== 'beka') plus(ev.slot, (ev.points ?? 1) < 0 ? String(ev.points) : `+${ev.points ?? 1}`);
          else if (ev.type === 'fell' && modeOf(match.mode).score === 'tuleles') plus(ev.slot, '-1');
        }
      }
      tick();
    } else if (msg.t === 'raketa') rocket(msg.slot, msg.x, msg.y);
    else if (msg.t === 'trutyi') goo(msg.slot, msg.x, msg.y);
    else if (msg.t === 'match') showMatch(msg);
    else if (msg.t === 'players') {
      // A polcra pottyanás ideje a színpad `lineup` esését követi.
      if (match?.screen === 'lobby') for (const p of msg.players) if (p.human && !players[p.slot]?.human) sound.join(p.slot, 0.6);
      for (const p of msg.players) if (p.human && !players[p.slot]?.human) pigs[p.slot] = 0; // Új ember nem örököl malacot.
      players = msg.players;
      if (match?.screen === 'board' && match.board) table.draw(match.board, nameOf);
      drawPlayers();
      drawHelp();
    }
    else {
      if (msg.build !== BUILD && sessionStorage.getItem('reload') !== msg.build) { sessionStorage.setItem('reload', msg.build); location.reload(); return; }
      drawNet(msg.links, msg.reached);
    }
  };
  socket.onclose = () => { message('Leállt a játék. Indítsd el újra, ez az oldal magától kapcsolódik.'); setTimeout(connect, 1000); };
}

// --- Képernyők ---
const screens = { lobby: $('lobby'), practice: $('practice'), count: $('count'), hud: $('hud'), results: $('results') };
/** Hol látszik a figura a felvételen: a kép közepéből vett 16:9-es rész arányában. `null`, ha nincs a képen. */
function filmHely(slot: number): { x: number; y: number } | null {
  const at = slot < 0 ? null : stage.project(slot, 'body', spot), s = Math.min(innerWidth / 16, innerHeight / 9);
  if (!at) return null;
  const x = 0.5 + (at.x - innerWidth / 2) / (16 * s), y = 0.5 + (at.y - innerHeight / 2) / (9 * s);
  return x > 0 && x < 1 && y > 0 && y < 1 ? { x, y } : null;
}
/** Az élő játék végén előbb a biztonsági kamera felvétele megy le, és csak utána az eredmény. */
function showMatch(next: MatchInfo) {
  const eredmeny = next.screen === 'results' || next.screen === 'final';
  if (held) {
    held = next;
    if (eredmeny) return;
    held = null;
    kamera.leall(false);
  } else if (match?.screen === 'play' && eredmeny && next.result) {
    const elso = next.result.winners[0] ?? 0, van = kamera.zar(performance.now(), next.finale ? 'A döntő' : modeOf(next.mode).name, match.mutans, elso, !!next.board);
    if (van && !document.hidden) {
      held = next;
      csatalap.draw(false, null, performance.now()); sound.csata(null);
      count(''); trutyi.clear(); sound.tape();
      send({ t: 'film', mp: kamera.lejatszik(upper(nameOf(kamera.fo)), nyugodt.matches, () => { const m = held; held = null; if (m) present(m); }) });
      return;
    }
  }
  present(next);
}
const canvas3d = $('view') as HTMLCanvasElement;
const atmenet = new Atmenet($('valtas'), canvas3d, () => nyugodt.matches);
/** Betöltött-e már a színpad. */
let kesz = false;
/** Ami között átmenet kell. A próba és az éles kör ugyanaz a jelenet: ott a kép nő meg. */
const jelenet = (m: MatchInfo) => (m.screen === 'practice' || m.screen === 'countdown' || m.screen === 'play' ? `jatek-${m.mode}-${m.finalId ?? ''}` : m.screen === 'results' || m.screen === 'final' ? 'eredmeny' : m.screen);
function present(next: MatchInfo) {
  const before = match, mode = modeOf(next.mode), innen = canvas3d.getBoundingClientRect();
  // Új jelenet: a régi utolsó képe még egy pillanatig elöl marad, és elhúzódik.
  if (before && kesz && jelenet(before) !== jelenet(next) && !(before.screen === 'board' && (stage.aperture || table.covering))) atmenet.elkap(() => stage.ujra());
  match = next;
  document.body.dataset.phase = next.screen;
  document.body.dataset.mode = next.mode;
  if (before?.screen === 'practice' && next.screen === 'countdown') atmenet.no(innen);
  const s = next.screen, fresh = s === 'countdown' && before?.screen !== s;
  if (before?.mode !== next.mode || fresh) stage.setMode(mode);
  stage.dress(next.kieg);
  const results = s === 'results' || s === 'final';
  hide(screens.lobby, s !== 'lobby');
  hide(screens.practice, s !== 'practice');
  hide($('readies'), s !== 'practice');
  hide($('tabla'), s !== 'board');
  if (before?.screen !== s) { hide(screens.count, true); counted = null; } // A `count` mutatja meg, amikor kell.
  cls(screens.count, 'kicsi', s === 'practice');
  hide(screens.hud, s !== 'play');
  hide(screens.results, !results);
  if (before?.screen !== s || before.round !== next.round || before.mode !== next.mode || before.finalId !== next.finalId) {
    sound.screen(next);
    if (s === 'play') kamera.indul(next.mode === 'csempe'); // Ott az ütés azt jelenti, hogy beszakad alatta a csempe.
    if (s === 'board' && before?.screen !== 'board' && (before?.screen === 'lobby' || before?.screen === 'final' || !next.board?.round)) kamera.album.length = 0;
    if (s === 'practice' || s === 'countdown' || s === 'play') trutyi.clear();
    mutacio(next, before);
    fotok(s === 'final');
    if (s !== 'lobby' || before?.screen === 'final') rockets.clear();
    if (s === 'final' && next.result?.winners.length) salute(next.result.winners);
    if (s !== 'lobby') { closePicker(); hide($('options'), true); }
    if (!screens.practice.hidden) {
      $('picto').innerHTML = pictogram(mode.id);
      text($('verb'), mode.verb);
      const finalId = next.finalId;
      text($('hint'), finalId&&finalId!=='szalag'?HINTS[finalId]:mode.leiras);
      const [tag, count] = $('note').children;
      text(tag, finalId?FINALS[finalId]:next.finale ? 'DÖNTŐ' : mode.name.toLocaleUpperCase('hu'));
      const training = next.board ? 'Most senki sem esik ki, és a rajtnál mindenki visszakapja az életeit.'
        : `Most senki sem esik ki. A rajtnál mindenki ${PRACTICE_LIVES} életet kap. Az utolsó túlélő nyer!`;
      text($('training').children[1], next.finale ? training : 'Próbáld ki nyugodtan, mert most még nem számít az eredmény.');
      text(count, next.finale || !next.rounds ? '' : `${next.round}. játék`);

    }
    if (results) drawResults(next);
  }
  drawOptions(next.options);
  drawView();
  if (s === 'board' && next.board) {
    sound.board(before?.screen === 'board' ? before.board : null, next.board);
    stage.setBoard(next.board);
    table.draw(next.board, nameOf);
  }
  drawPlayers();
  drawHelp();
}
/** Elfajzott játék: a próba elején nagy bejelentés, utána végig egy sáv mondja, mi romlott el. Játék közben csak a csorgó trutyi emlékeztet rá. */
let mutacioIdo = 0;
function mutacio(m: MatchInfo, before: MatchInfo | null) {
  const s = m.screen, on = m.mutans && (s === 'practice' || s === 'countdown' || s === 'play'), uj = on && s === 'practice' && (before?.screen !== 'practice' || before.mode !== m.mode || !before.mutans);
  hide($('csorgo'), !on);
  hide($('mutsav'), !on || s !== 'countdown');
  hide($('muthint'), !on);
  cls($('practice'), 'mutans', on);
  clearTimeout(mutacioIdo);
  hide($('mutacio'), !uj);
  if (!on) return;
  const { nev, mit } = MUTACIOK[m.mode];
  for (const e of [$('mutsav'), $('muthint')]) { text(e.children[0], nev); text(e.children[1], mit); }
  if (!uj) return;
  text($('mut-nev'), nev);
  sound.mutant();
  replay($('mutacio'));
  mutacioIdo = window.setTimeout(() => hide($('mutacio'), true), 2600);
}

/** Az este képei: a végeredménynél három kép kikandikál, kattintásra vagy A betűre az egész album kinyílik. */
function fotok(on: boolean) {
  const { album } = kamera;
  hide($('fotok'), !on || !album.length);
  if (!on) { hide($('album'), true); return; }
  const kep = (f: (typeof album)[number]) => {
    const e = el('foto', '<b></b><small></small>', f.slot < 0 ? undefined : f.slot), c = document.createElement('canvas');
    c.width = f.kep.width; c.height = f.kep.height;
    c.getContext('2d')!.drawImage(f.kep, 0, 0);
    e.prepend(c);
    text(e.children[1], f.alairas); text(e.children[2], f.jatek + (f.mutans ? ' · MUTÁCIÓ' : ''));
    return e;
  };
  $('fotok').firstElementChild!.replaceChildren(...album.slice(-3).map(kep));
  $('kepek').replaceChildren(...album.map((f, i) => { const e = kep(f); e.style.setProperty('--n', String(i)); return e; }));
  const n = album.length, oszlop = n > 15 ? 6 : n > 12 ? 5 : n > 10 ? 4 : n > 8 ? 5 : n > 6 ? 4 : n === 3 || n > 4 ? 3 : Math.min(n, 2);
  $('kepek').style.setProperty('--oszlop', String(oszlop)); $('kepek').style.setProperty('--sor', String(Math.ceil(n / oszlop)));
}
function albumNyit(on: boolean) {
  if (on && (match?.screen !== 'final' || !kamera.album.length)) return;
  hide($('album'), !on);
  if (on) sound.splat();
}
$('fotok').onclick = () => { $('fotok').blur(); albumNyit(true); };
$('album-zar').onclick = () => albumNyit(false);
$('album-ment').onclick = () => {
  $('album-ment').blur();
  kamera.plakat('SELEJTES KÍSÉRLETEK').toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'selejtes-este.jpg'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/jpeg', 0.9);
};

function drawView() {
  if (!match) return;
  const s = match.screen;
  if (s === 'lobby') stage.show({ kind: 'shelf', present: SLOTS.map((i) => !!players[i]?.human) });
  else if (s === 'results' || s === 'final') stage.show({ kind: 'winner', slots: match.result?.winners.length ? match.result.winners : [0], rest: s === 'final' ? SLOTS.filter((i) => match!.result?.place[i] && !match!.result.winners.includes(i)).sort((a, b) => match!.result!.place[a]! - match!.result!.place[b]!) : [] });
  else if (s === 'board') stage.show({ kind: 'board' });
  else stage.show({ kind: 'game', sign: false });
}

/** Ami az idővel változik: visszaszámlálás, óra, várakozás. */
let counted: string | null = null;
/** A játék saját visszaszámlálása két menet között. */
let between: number | null = null;
function count(show: string) {
  if (show === counted) return;
  counted = show;
  hide(screens.count, !show);
  sound.count(show);
  cls(screens.count, 'go', show.length > 1);
  // A Két kosárnál a 3-2-1 alatt még választanak: ne takarja a kosarakat.
  if (match?.screen === 'play') cls(screens.count, 'kicsi', match.mode === 'kosar' && show.length === 1);
  if (show) { text(screens.count.firstElementChild!.firstElementChild!, show); replay(screens.count); }
}
/** A döntő bemelegítése: melyik csapda jön, és mit kell tenni ellene. A visszaszámlálás alatt a 3-2-1 beszél helyette. */
let lessonKey = '';
function lesson(b: BemutatoAllapot | undefined) {
  const on = !!b && b.n < b.db, key = on ? `${b.n}${b.cim}` : '';
  if (key === lessonKey) return;
  lessonKey = key;
  const box = $('lecke');
  hide(box, !on);
  if (!on) return;
  text($('lecke-cim'), b.cim);
  text($('lecke-mit'), b.mit);
  $('lecke-hol').innerHTML = Array.from({ length: b.db }, (_, i) => `<i class="${i < b.n ? 'kesz' : i === b.n ? 'most' : ''}"></i>`).join('');
  replay(box);
}
const csatalap = new CsataFelirat($('csata'), nameOf);
function tick() {
  if (!match || held) return;
  const s = match.screen, mode = modeOf(match.mode), seconds = left === null ? 0 : Math.ceil(left);
  const donto = frameState.extra, csata = donto?.kind === 'csata' && s === 'play' ? donto : null;
  csatalap.draw(s === 'board' && match.board?.phase === 'csata', csata, performance.now());
  sound.csata(csata);
  if (s === 'practice' && donto?.kind === 'csata') { const f = FELVONASOK[donto.fel]; text($('verb'), donto.sz === 'sugar' ? 'NYOMJÁTOK!' : f.cim); text($('hint'), donto.sz === 'sugar' ? 'A végén mindenki együtt nyomkodja a gombot.' : `${f.teendo[0]}${f.teendo.slice(1).toLocaleLowerCase('hu')} ${f.magyar}`); }
  lesson((s === 'practice' || s === 'play') && donto?.kind === 'donto' ? donto.bemutato : undefined);
  sound.lottery(s==='board'&&match?.board?.phase==='sorsolas'?table.drawLeft(left):null);
  if (s === 'board') { table.tick(left); stage.boardClock(left); }
  else if (s === 'practice') {
    hide(wait, left === null);
    if (left !== null) text(wait, `INDUL: ${seconds}`);
    count('');
  } else if (s === 'countdown' || s === 'play') {
    const go = s === 'play', show = go ? ((left !== null && left > mode.seconds - 0.6) || between === 0 ? 'RAJT!' : between === 4 ? 'DUPLA!' : between ? String(between) : '') : String(Math.max(1, seconds));
    count(go && mode.id === CSATA.id ? '' : show);
    const extra = frameState.extra;
    cls(screens.hud, 'rush', go && extra?.kind === 'donto' && extra.rush && extra.phase === 'megy');
    const remaining = extra?.kind === 'gumikar' ? extra.remaining : seconds;
    const clock = $('clock'), shown = extra?.kind === 'gumikar' ? remaining : go ? seconds : mode.seconds;
    hide(clock, !!mode.hideClock);
    if (go && shown <= 5 && !mode.hideClock && clock.textContent !== String(shown)) sound.lastSeconds(shown);
    text(clock, String(shown));
    cls(clock, 'last', go && shown <= 5);
    drawScores();
  }
}

// Fényfüzér a váróban, a hat játékos színeivel.
$('fuzer').innerHTML = `<path d="${Array.from({ length: 6 }, (_, i) => `M${i * 100} 6q50 34 100 0`).join('')}"/>` + Array.from({ length: 24 }, (_, i) => { const u = (i % 4 + 0.5) / 4; return `<circle cx="${(i >> 2) * 100 + u * 100}" cy="${11 + 68 * u * (1 - u)}" r="6" fill="${CHARACTERS[i % 6].color}" style="animation-delay:${-(i % 3) * 0.8}s"/>`; }).join('');

// A képernyő tetejéről csorgó trutyi: hullámos perem különböző hosszú csíkokkal, fölötte egy világosabb réteg.
$('csorgo').firstElementChild!.innerHTML = [[86, 0], [40, 5]].map(([hossz, tol]) => {
  let d = 'M-20-40H1620V14';
  for (let i = 19; i >= 0; i--) { const x = i * 84 - 20 + tol, le = 14 + hossz * (((i * 53 + tol * 7) % 17) / 17) ** 1.6; d += `Q${x + 74} 12 ${x + 66} ${le}Q${x + 50} ${le + 26} ${x + 34} ${le}Q${x + 26} 12 ${x} 14`; }
  return `<path d="${d}Z"/>`;
}).join('');

// --- Cédulák ---
const labels = SLOTS.map((i) => { const e = el('tag', '', i); $('labels').append(e); return e; });
const chips = SLOTS.map((i) => { const e = el('chip', symbolSvg(i), i); $('readies').append(e); return e; });
const wait = el('');
wait.id = 'wait';
wait.hidden = true;
$('readies').append(wait);
const scores = SLOTS.map((i) => { const e = el('score', `${symbolSvg(i)}<span></span>`, i); $('tags').append(e); return e; });

let playersKey = '';
function drawPlayers() {
  if (!match) return;
  const key = JSON.stringify([players.map((p) => [p.name, p.human, p.online]), match.ready, match.vip, match.screen, options]);
  if (key === playersKey) return;
  playersKey = key;
  drawView();
  for (const p of players) {
    const label = labels[p.slot];
    label.className = `tag big${p.human ? ' on' : ''}${p.human && !p.online ? ' off' : ''}${p.human && p.slot === match.vip ? ' vip' : ''}`;
    label.innerHTML = symbolSvg(p.slot);
    if (p.human) label.append(upper(p.name));
    chips[p.slot].hidden = !p.human || !p.online;
    cls(chips[p.slot], 'on', match.ready[p.slot]);
  }
  const here = players.filter((p) => p.human).length;
  text($('line'), lineup(here));
  placeLabels();
}
const spot = new Vector3();
function placeLabels() {
  for (const i of SLOTS) { const at = stage.project(i, 'shelf', spot); if (at) labels[i].style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-50%)`; }
}

const shownScore: number[] = SLOTS.map(() => NaN);
/** Az állás csak akkor csúszik be, amikor változott: játék közben a pályát nézzék, ne a számokat. */
let scoredAt = -Infinity;
function drawScores() {
  cls($('tags'), 'away', match?.mode === 'mutagen' || (frameState.extra?.kind === 'vagas' && frameState.extra.phase === 'reveal') || performance.now() - scoredAt > 2600);
  const best = Math.max(...frameState.figures.filter((f) => !f.out).map((f) => f.score));
  frameState.figures.forEach((f, i) => {
    const e = scores[i];
    hide(e, f.out);
    if (f.score === shownScore[i]) return;
    const changed = match?.screen === 'play' && !Number.isNaN(shownScore[i]);
    shownScore[i] = f.score;
    text(e.lastElementChild!, String(f.score));
    if (changed) { e.classList.add('bump'); setTimeout(() => e.classList.remove('bump'), 90); scoredAt = performance.now(); }
  });
  frameState.figures.forEach((f, i) => cls(scores[i], 'lead', !f.out && f.score === best && best > 0 && frameState.figures.some((o) => !o.out && o.score < best)));
}

/** A pont ott jelenik meg, ahol megszerezték. Ha ott már van egy, fölé kerül. */
const plusAt: { x: number; y: number }[] = [];
function plus(slot: number, value: string) {
  const at = stage.project(slot, 'head', spot);
  if (!at || $('pluses').childElementCount > 12) return;
  const e = el('plus', value, slot), h = innerHeight * 0.085, x = Math.max(h, Math.min(innerWidth - h, at.x));
  let y = Math.max(innerHeight * 0.24, at.y);
  while (plusAt.some((p) => Math.abs(p.x - x) < h * 1.4 && Math.abs(p.y - y) < h)) y -= h;
  const spotTaken = { x, y };
  plusAt.push(spotTaken);
  $('pluses').append(e);
  e.animate([
    { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(1.5)` },
    { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(1)`, offset: 0.15 },
    { transform: `translate(${x}px,${y - innerHeight * 0.07}px) translate(-50%,-50%) scale(1)` },
  ], { duration: 750, easing: 'ease-out' }).onfinish = () => { e.remove(); plusAt.splice(plusAt.indexOf(spotTaken), 1); };
}

// --- Eredmény ---
function drawResults(m: MatchInfo) {
  const r = m.result;
  if (!r) return;
  const cs = m.mode === CSATA.id && frameState.extra?.kind === 'csata' ? frameState.extra.pont : [0, 0], csata = cs[0] === cs[1] ? null : CSAPATOK[cs[1] > cs[0] ? 1 : 0].nev; // Csatában a csapat győz, az nem holtverseny.
  const final = m.screen === 'final', first = r.winners[0] ?? 0, tie = r.winners.length > 1, place = r.place[first] ?? 1;
  const human = !!players[first]?.human, anyHuman = players.some((p) => p.human);
  $('won-sym').innerHTML = r.winners.map(symbolSvg).join('');
  $('won-sym').style.display = 'flex';
  const name = $('won-name');
  text(name, csata ? csata : tie ? 'HOLTVERSENY' : upper(nameOf(first)));
  name.style.fontSize = '';
  if (name.scrollWidth > name.clientWidth) name.style.fontSize = `calc(min(23vh,13vw)*${(name.clientWidth / name.scrollWidth).toFixed(3)})`;
  text($('stamp'), csata ? 'GYŐZÖTT' : tie ? 'EGYFORMA SELEJT' : final ? `${['I', 'II', 'III', 'IV', 'V', 'VI'][place - 1]}. OSZTÁLYÚ` : human ? 'MEGFELELT' : 'CSAK EGY GÉP');
  text($('won-line'), tie ? r.winners.map(nameOf).join(', ')
    : !final ? r.lelet[first] ? `„${r.lelet[first]}”` : ''
      : !anyHuman ? 'Emberre már szükség sincs.' : !human ? 'Egy gép maradt talpon. A labor büszke rá.' : 'Mindenki más mehet vissza a gyártósorra.');
  const order = SLOTS.filter((i) => r.place[i] !== null).sort((a, b) => r.place[a]! - r.place[b]!);
  $('rows').replaceChildren(...order.map((i) => {
    const parts = final && m.board ? `<div class="reszek">${PARTS.map((p) => `<span${m.board!.parts[i].includes(p) ? ' class="van"' : ''}>${cargoSvg(p)}</span>`).join('')}</div>` : `<i>${r.place[i]}. hely</i>`;
    const row = el(`row${final && m.board ? ' vege' : ''}`, `${symbolSvg(i)}<b>${final ? `${r.place[i]}.` : m.mode === 'mutagen' ? percent(r.score[i]) : r.score[i]}</b><small></small>${parts}`, i);
    if (!final && m.mode === 'mutagen') row.querySelector('b')!.style.fontSize = '6.5vh';
    text(row.querySelector('small')!, upper(nameOf(i)));
    return row;
  }));
  // Mindenki kaphat egy díjat azért, amiben tényleg ő volt az első.
  for (const a of final && m.board ? awards(m.board) : []) {
    const e = el('dij', '<b></b><span></span>', a.slot);
    text(e.children[0], upper(a.title)); text(e.children[1], a.text);
    $('rows').children[order.indexOf(a.slot)]?.append(e);
  }
  cls($('results'), 'vegso', final);
  // Játszma közben ez csak rövid ünneplés, magától jön utána a tábla.
  hide($('more'), !final && m.rounds !== 0);
  $('more').innerHTML = 'MÉG EGYET!<kbd>SZÓKÖZ</kbd>';
  replay($('stamp'));
}

// --- Vezérlés a laptopról ---
function next() {
  if (held) { kamera.leall(true); return; } // A visszajátszást átugorja, de a kör eredményét nem.
  if (!$('album').hidden) { albumNyit(false); return; }
  // Teljes képernyő csak kattintásra vagy billentyűre kérhető, ezért itt.
  if (match?.screen === 'lobby' && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { /* ablakban is jó */ });
  send({ t: 'next' });
}
let editing = false;
let off = new Set<string>();
const gameButtons = MODES.map((m) => {
  const b = document.createElement('button');
  b.innerHTML = `<img loading="lazy" alt="" src="/palyak/jatek-${m.id}.jpg"><span>${upper(m.name)}</span><kbd hidden></kbd>`;
  b.onclick = () => {
    b.blur();
    if (!editing) return send({ t: 'pick', id: m.id, mutans: mutansProba });
    if (off.has(m.id)) off.delete(m.id); else off.add(m.id);
    updatePicker();
  };
  $('list').append(b);
  return b;
});
$('start').onclick = $('more').onclick = (e) => { (e.currentTarget as HTMLElement).blur(); next(); };
// A nagy csata a játszma közepén magától jön, itt külön is kipróbálható.
{
  const b = document.createElement('button');
  b.className = 'csata';
  b.innerHTML = `<img loading="lazy" alt="" src="/palyak/jatek-csata.jpg"><span>${upper(CSATA.name)}</span>`;
  b.onclick = () => { b.blur(); send({ t: 'pick', id: CSATA.id }); };
  $('final-list').append(b);
}
// A döntő külön próbálható, így sosem kerül a minijátékok sorsolásába.
for (const finalId of FINAL_IDS) {
  const b = document.createElement('button');
  b.innerHTML = `<img loading="lazy" alt="" src="/palyak/donto-${finalId}.jpg"><span>${FINALS[finalId]}</span>`;
  b.onclick = () => {
    b.blur();
    send({ t: 'pick', id: FINALE.id, finalId });
  };
  $('final-list').append(b);
}
/** A PRÓBA menüből az elfajzott változat is kipróbálható. */
let mutansProba = false;
$('mutans-proba').onclick = () => { $('mutans-proba').blur(); mutansProba = !mutansProba; updatePicker(); };
const themes = ['IDEGEK','ÜGYESSÉG','MENEKÜLÉS','BLÖFF','LÖKÉS','MEMÓRIA','RITMUS','SZEMMÉRTÉK'];
const presets = ['MIND','EGYIK SEM','JOYSTICK NÉLKÜL', ...themes].map((title,i) => {
  const b = document.createElement('button');
  b.textContent = title;
  const ids = MODES.filter(m => i === 0 || (i === 2 ? !m.controls.stick : i >= 3 && m.family === FAMILIES[i-3])).map(m => m.id);
  const on = () => ids.every(id => !off.has(id)) && (i >= 3 || ids.length === MODES.length - off.size);
  b.onclick = () => {
    if (i < 3) off = new Set(MODES.map(m => m.id).filter(id => !ids.includes(id)));
    else {
      const remove = on();
      for (const id of ids) if (remove) off.add(id); else off.delete(id);
    }
    updatePicker();
  };
  $('filters').append(b);
  return { b, on };
});
function updatePicker() {
  const n = MODES.length - off.size;
  hide($('filters'), !editing);
  hide($('final-list'), editing);
  hide($('mutans-proba'), editing);
  $('mutans-proba').setAttribute('aria-pressed', String(mutansProba));
  text($('mutans-proba'), mutansProba ? 'MUTÁCIÓVAL ✓' : 'MUTÁCIÓVAL');
  text($('games-title'), editing ? 'JÁTÉKVÁLASZTÓ' : 'KIPRÓBÁLÁS');
  text($('edit-games'), editing ? 'MÉGSEM' : 'JÁTÉKVÁLASZTÓ');
  text($('games-close'), editing ? 'MENTÉS' : 'BEZÁRÁS');
  ($('games-close') as HTMLButtonElement).disabled = editing && n < 3;
  text($('selection'), editing ? n + ' / ' + MODES.length + ' játék · ' + (n<3?'Legalább három játék kell.':'Kattintással be- és kikapcsolhatod a játékokat.') : `FÉLIDEI CSATA ÉS DÖNTŐK  ·  A DÖNTŐBEN FEJENKÉNT ${PRACTICE_LIVES} ÉLET`);
  for (const p of presets) p.b.setAttribute('aria-pressed',String(p.on()));
  gameButtons.forEach((b,i)=>{
    const on = !off.has(MODES[i].id);
    if (editing) b.setAttribute('aria-pressed',String(on)); else b.removeAttribute('aria-pressed');
    hide(b.lastElementChild as HTMLElement, !editing);
    text(b.lastElementChild!, on ? '✓' : '–');
  });
}
function picker(edit: boolean) {
  if ($('games').hidden) {
    send({ t: 'choosing', on: true });
    hide($('options'), true);
    hide($('games'), false);
  }
  editing=edit;
  off = new Set(options.excluded);
  updatePicker();
}
function closePicker() {
  if ($('games').hidden) return;
  hide($('games'), true);
  send({ t: 'choosing', on: false });
}
$('edit-games').onclick = () => editing ? closePicker() : picker(true);
$('choose').onclick = $('options-games').onclick = () => picker(true);
$('games-close').onclick = () => {
  if (editing && MODES.length - off.size >= 3) setOption({excluded:[...off]});
  closePicker();
};
$('pick').onclick = () => picker(false);

// --- Beállítások a váróban ---
let options: GameOptions = DEFAULT_OPTIONS;
/** A legutóbbi estén választott beállítás. Hibás adatnál a szerver a sajátját tartja meg. */
let saved: GameOptions | null = null;
try { saved = JSON.parse(localStorage.getItem('selejtes.options') ?? 'null'); } catch { /* privát ablak */ }
const SKILLS = ['KÖNNYŰ', 'KÖZEPES', 'NEHÉZ'];
/** Hányan vannak itt, hány gép jár hozzájuk a szerver szabálya szerint, és ki indíthat. */
function lineup(people: number): string {
  if (!people) return '';
  const bots = Math.min(MAX_PLAYERS - people, Math.max(2 - people, options.bots ?? 4 - people, 0));
  const vip = match?.vip == null ? null : players[match.vip];
  return `${people} csatlakozott${bots ? `, és ${bots} gép játszik még` : ''}. ${!vip?.human ? 'A laptopról indíthattok.' : vip.online ? `Ha mindenki itt van, ${vip.name} indít, ő a VIP.` : `${vip.name} a VIP, de megszakadt a kapcsolata.`}`;
}
function setOption(change: Partial<GameOptions>) {
  saved = { ...options, ...change };
  try { localStorage.setItem('selejtes.options', JSON.stringify(saved)); } catch { /* privát ablak */ }
  send({ t: 'options', options: saved });
}
const ROWS: { title: string; help: string; choices: { label: string; is: (o: GameOptions) => boolean; set: Partial<GameOptions> }[] }[] = [
  { title: 'JÁTSZMA', help: 'Kb. 6, 10 vagy 13 kör. Az agyszobáig vezető út hossza is változik.', choices: (['rovid','kozepes','hosszu'] as const).map((length,i)=>({label:['RÖVID','KÖZEPES','HOSSZÚ'][i],is:o=>o.length===length,set:{length,short:length==='rovid'}})) },
  { title: 'GÉPI JÁTÉKOSOK', help: 'Az AUTO négy főre egészíti ki a csapatot, összesen hatan játszhattok.', choices: [null, 0, 1, 2, 3, 4, 5].map((bots) => ({ label: bots === null ? 'AUTO' : String(bots), is: (o) => o.bots === bots, set: { bots } })) },
  { title: 'A GÉPEK ÜGYESSÉGE', help: 'Gyerekekkel a könnyű, rutinos társaságban a nehéz ad szoros játékot.', choices: SKILLS.map((label, n) => ({ label, is: (o) => o.skill === n, set: { skill: n as GameOptions['skill'] } })) },
  { title: 'MUTÁCIÓK', help: 'Az elfajzott játékokban elromlik egy szabály. NÉHA: nagyjából minden harmadik kör ilyen.', choices: (['nincs', 'neha', 'mindig'] as const).map((mutacio, i) => ({ label: ['NINCS', 'NÉHA', 'MINDIG'][i], is: (o) => (o.mutacio ?? 'neha') === mutacio, set: { mutacio } })) },
];
const switches: { button: HTMLButtonElement; is: (o: GameOptions) => boolean }[] = [];
for (const { title, help, choices } of ROWS) {
  const row = el('sor', `<h3>${title}</h3><div></div><small>${help}</small>`);
  for (const { label, is, set } of choices) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => { button.blur(); setOption(set); };
    row.children[1].append(button);
    switches.push({ button, is });
  }
  $('option-rows').append(row);
}
function drawOptions(next: GameOptions) {
  options = next;
  const count = MODES.length - (next.excluded?.length ?? 0);
  for (const id of ['choose', 'options-games']) text($(id), 'JÁTÉKVÁLASZTÓ · ' + count + '/' + MODES.length);
  for (const { button, is } of switches) { const on = is(next); if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on)); }
}
$('settings-open').onclick = () => { $('settings-open').blur(); hide($('options'), false); };
$('options-close').onclick = () => hide($('options'), true);
$('options').onclick = (e) => { if (e.target === $('options')) hide($('options'), true); };
$('games').onclick = (e) => { if (e.target === $('games') && !editing) closePicker(); };
for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(type, () => sound.unlock());
/** Futó játszmából csak a 2 mp-en belüli második Esc lép ki, hogy egy véletlen nyomás ne vigye el az estét. */
const ESC_MS = 2000;
let escAt = -Infinity, escTimer = 0;
function leave() {
  const running = !!match?.board && match.screen !== 'lobby' && match.screen !== 'final', now = performance.now(), sure = now - escAt < ESC_MS;
  clearTimeout(escTimer);
  hide($('kilepes'), !running || sure);
  escAt = running && !sure ? now : -Infinity;
  if (!running || sure) send({ t: 'lobby' }); else escTimer = window.setTimeout(() => hide($('kilepes'), true), ESC_MS);
}
// Játékot betű nem indít, mert egy véletlen gomb elvinné a játszmát. Kipróbálni csak a Próba menüből lehet.
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if ((!$('options').hidden || (match?.screen === 'lobby' && e.target instanceof HTMLButtonElement)) && (e.key === ' ' || e.key === 'Enter')) return;
  if (!$('games').hidden && (e.key === ' ' || e.key === 'Enter' || (editing && e.key.length === 1))) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
  else if (e.key.toLowerCase() === 'b' && match?.screen === 'lobby') { closePicker(); hide($('options'), !$('options').hidden); }
  else if (e.key.toLowerCase() === 'a' && match?.screen === 'final') albumNyit(!!$('album').hidden);
  else if (e.key === 'Escape') { if (!$('album').hidden) albumNyit(false); else if (!$('options').hidden) hide($('options'), true); else if (!$('games').hidden) closePicker(); else leave(); }
  else if (e.key.toLowerCase() === 'm') sound.toggle();
  else if (e.key.toLowerCase() === 'z') cycleVolume('music');
  else if (e.key.toLowerCase() === 'h') cycleVolume('effects');
  else if (e.key.toLowerCase() === 'f') hide($('perf'), !$('perf').hidden);
});

// --- Csatlakozási tábla és hibakereső segítség ---
let links: { name: string; url: string }[] = [], chosen = '', netKey = '', reached = false;
const startedAt = performance.now();
let helpClosed = false;

function drawNet(next: typeof links, isReached: boolean) {
  links = next;
  reached = isReached;
  if (!links.some((l) => l.url === chosen)) chosen = links[0]?.url ?? '';
  const key = JSON.stringify([links, chosen, reached]);
  if (key === netKey) return;
  netKey = key;
  const at = links.findIndex((l) => l.url === chosen);
  hide($('qr'), !chosen);
  text($('url'), chosen.replace(/^http:\/\/|\/$/g, ''));
  text($('tip'), chosen ? 'Csak akkor nyílik meg, ha a telefon ugyanazon a wifin van, mint a laptop.' : 'Nincs hálózat, ezért csatlakoztasd a laptopot a wifire.');
  if (chosen) QRCode.toCanvas($('qr') as HTMLCanvasElement, chosen, { scale: 12, margin: 1, color: { dark: '#10201f', light: '#edf2ee' } });
  hide($('other'), links.length < 2);
  text($('other'), `Másik hálózat (${at + 1}/${links.length}: ${links[at]?.name})`);
  $('other').onclick = () => { $('other').blur(); chosen = links[(at + 1) % links.length].url; drawNet(links, reached); };
  drawHelp();
}

function drawHelp() {
  const show = match?.screen === 'lobby' && !reached && !helpClosed && !!chosen && !players.some((p) => p.human) && performance.now() - startedAt > 25000;
  if (show === !$('help').hidden) return;
  $('help').hidden = !show;
  if (!show) return;
  const title = document.createElement('h2'), list = document.createElement('ol'), close = document.createElement('button');
  title.textContent = 'BEOLVASTAD, ÉS SEMMI?';
  const steps = [
    'Kapcsold ki a telefonon a mobilnetet, és lépj ugyanarra a wifire, amelyen a laptop is van, de ez ne vendégwifi legyen.',
    /Windows/.test(navigator.userAgent)
      ? 'Futtasd a játék mappájában a TUZFAL-ENGEDELYEZES.bat fájlt, majd olvasd be újra a kódot.'
      : 'Ha be van kapcsolva a tűzfal, futtasd a laptopon ezt a parancsot: sudo ufw allow 8080:8089/tcp',
    'Kapcsold ki a VPN-t a laptopon, és ha a kód alatt látod a „Másik hálózat” feliratot, kattints rá.',
    'Ha így sem megy, kapcsolj be hotspotot az egyik telefonon, és a laptoppal meg a többi telefonnal is arra lépjetek.',
  ];
  list.append(...steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  close.textContent = 'ÉRTEM';
  close.onclick = () => { helpClosed = true; $('help').hidden = true; };
  $('help').firstElementChild!.replaceChildren(title, list, close);
}

// --- Képkocka ---
const seen: number[] = Array(MAX_PLAYERS).fill(0);
const shown: DisplayMsg[] = [];
let previous = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  // Az előző képkockában kirajzolt gombnyomások mostanra kikerültek a képernyőre.
  for (const s of shown) send(s);
  shown.length = 0;
  // 120-144 Hz-es kijelzőn minden második frissítés elég, így fele annyi a munka.
  if (now - previous < 9) return;
  for (let i = 0; i < frameState.figures.length; i++) {
    const { seq } = frameState.figures[i];
    if (seq === seen[i]) continue;
    seen[i] = seq;
    if (seq) shown.push({ t: 'shown', slot: i, seq });
  }

  const dt = Math.min(0.1, (now - previous) / 1000);
  previous = now;
  // A sorsoló lapja eltakarja a táblát. Gyenge gépen a felesleges 3D-kép a pörgéstől venné el az időt.
  if (match?.screen !== 'board' || !table.covering) stage.render(frameState, Math.min(0.034, Math.max(0, (performance.now() - stateAt) / 1000)), fresh, dt);
  if (match?.screen === 'play' && !held) kamera.felvesz(stage.canvas, now, () => SLOTS.map(filmHely));
  kamera.step(dt);
  trutyi.step(dt);
  const calm = match?.screen === 'lobby' || match?.screen === 'final';
  rockets.step(dt, calm && players.some((p) => p.human && p.online) ? (match!.screen === 'lobby' ? 0.36 : -0.08) : null);
  const iris = $('iris');
  hide(iris, !stage.aperture);
  if (stage.aperture) iris.style.setProperty('--hole', (84-96*stage.aperture).toFixed(2)+'vmax');
  if (match?.screen === 'board') table.follow();
  fresh = false;
  if (stage.keepUp(now) && !$('perf').hidden) {
    const ms = players.filter((p) => p.human && p.p95 !== null).map((p) => `${p.name} ${p.p95} ms`).join(', ');
    $('perf').textContent = `${stage.description}${ms ? ` | ${ms}` : ''}`;
  }
}

async function start() {
  const canvas = $('view') as HTMLCanvasElement;
  const query = new URLSearchParams(location.search);
  // Alvás után a böngésző elveheti a videokártyát. Többnyire vissza is adja, és a kép folytatódik. Ha nem, újratöltjük az oldalt, amint él a szerver.
  let lost = 0;
  canvas.addEventListener('webglcontextlost', () => { clearInterval(lost); lost = window.setInterval(() => { if (!document.hidden && (!socket || socket.readyState === WebSocket.OPEN)) location.reload(); }, 4000); });
  canvas.addEventListener('webglcontextrestored', () => clearInterval(lost));
  try {
    stage = new Stage(canvas, query.get('gyors') === '1', nameOf);
    stage.onknock = (force) => sound.knock(force);
  } catch {
    message('A böngésző nem tud 3D-t megjeleníteni. Kapcsold be a hardveres gyorsítást, vagy próbáld Chrome-ban.');
    return;
  }
  addEventListener('resize', () => { stage.resize(); placeLabels();});
  try {
    await stage.load();
    graphics(stage, $('graphics') as HTMLButtonElement);
  } catch (e) {
    message(`Nem töltődött be a játék. Frissítsd az oldalt! (${(e as Error).message})`);
    return;
  }
  message(null);
  kesz = true;
  // Az éles csatában a felvonások közt a saját függönye takar.
  stage.onvagas = () => { if (match?.mode !== CSATA.id || match.screen !== 'play') atmenet.csap(); };
  if (query.has('palya')) rehearse(query, (m, time) => { left = time; showMatch(m); tick(); }); else connect();
  previous = performance.now();
  requestAnimationFrame(frame);
}
start();
