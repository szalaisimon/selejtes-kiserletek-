import { controller } from './gesture.ts';
import NoSleep from 'nosleep.js';
import { BUILD } from '../shared/build.ts';
import { CHARACTERS, symbolSvg, upper } from '../shared/characters.ts';
import { etelSvg } from '../shared/etelek.ts';
import { KIEG_NEVEK, KIEGESZITOK, kiegSvg, type Viselt } from '../shared/kiegeszitok.ts';
import { cargoSvg } from '../shared/ikonok.ts';
import type { Controls } from '../shared/modes.ts';
import { PARTS, type PhoneBoard } from '../shared/palya.ts';
import { CLOSE_REPLACED, type Action, type PhoneMsg, type PhoneScreen, type ToPhone } from '../shared/protocol.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>('name');
const stick = $('stick'), base = $('base'), knob = $('knob');

// Privát böngészésben a tárolás hibát dobhat, attól még játszhasson.
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nem baj */ } },
};
// A crypto.randomUUID sima http-n nem elérhető, a getRandomValues igen.
let token = store.get('token');
if (!token) {
  token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  store.set('token', token);
}
nameInput.value = store.get('name') ?? '';
nameInput.placeholder = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)].name;

let socket: WebSocket | null = null;
let stopped = true;
let retry = 0;
let lastHeard = 0; // Date.now(), mert a másik óra zárolt telefonon megállhat.
let seq = Date.now() % 1e9;
const pressed = new Map<number, number>();
const rtts: number[] = [];
let myName = '';
let noSleep: NoSleep | null = null;
/** Ami most látszik. A sorszámát minden pinggel visszajelezzük, így elveszett váltás nem ragadhat be. */
let screen: PhoneScreen | null = null, rev = 0;

function send(msg: PhoneMsg) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
}
function showLost(text: string | null) {
  $('lost').hidden = text === null;
  $('lost').firstElementChild!.textContent = text ?? '';
}

/** Régi iPhone-on csak érintési események vannak. Egy ujjnak csak az egyik eseménysorát figyeljük. */
type Contact = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY' | 'isPrimary'>;
function onContact(el: EventTarget, kind: 'down' | 'move' | 'up' | 'cancel', handle: (e: Contact) => void) {
  if (window.PointerEvent) {
    el.addEventListener('pointer' + kind, (e) => handle(e as PointerEvent));
    return;
  }
  const type = { down: 'touchstart', move: 'touchmove', up: 'touchend', cancel: 'touchcancel' }[kind];
  el.addEventListener(type, (event) => {
    const { touches, changedTouches } = event as TouchEvent;
    for (let i = 0; i < changedTouches.length; i++) {
      const { identifier, clientX, clientY } = changedTouches[i];
      handle({ pointerId: identifier, clientX, clientY, isPrimary: !i && touches.length === changedTouches.length });
    }
  }, { passive: true });
}

function connect() {
  clearTimeout(retry);
  if (stopped || document.hidden) return;
  const old = socket, s = new WebSocket(`ws://${location.host}/telefon`);
  socket = s;
  old?.close();
  lastHeard = Date.now();
  s.onopen = () => { if (s === socket) send({ t: 'hello', token: token!, name: nameInput.value.trim(), build: BUILD }); };
  s.onmessage = (e) => { if (s === socket) { lastHeard = Date.now(); receive(JSON.parse(e.data)); } };
  s.onclose = (e) => {
    if (s !== socket || stopped) return;
    if (e.code === CLOSE_REPLACED) { stopped = true; showLost('A játék egy másik lapon fut tovább. Ezt bezárhatod.'); return; }
    dropped();
  };
}
function dropped() {
  dropHolds();
  const old = socket;
  socket = null;
  old?.close();
  showLost('Megszakadt a kapcsolat. Már varrjuk vissza.');
  clearTimeout(retry);
  retry = window.setTimeout(connect, 400);
}

function receive(msg: ToPhone) {
  if (msg.t === 'reload') {
    stopped = true;
    // Egy kiadáshoz csak egyszer próbáljuk, hogy ne kerülhessen végtelen körbe.
    let tried = true;
    try { tried = sessionStorage.getItem('reload') === msg.build; sessionStorage.setItem('reload', msg.build); } catch { /* marad a kézi frissítés */ }
    if (tried) showLost('Új változat fut a laptopon. Frissítsd az oldalt!'); else location.reload();
  } else if (msg.t === 'welcome') {
    myName = msg.name;
    $('join').hidden = true;
    screen = null;
    rev = 0;
    pressed.clear();
    rtts.length = 0;
  } else if (msg.t === 'screen') {
    const first = !screen;
    show(msg);
    rev = msg.rev;
    if (first) {
      showLost(null);
      ping();
      // Csak az új kiosztásban is megmaradt irányt és tartást állítjuk vissza.
      if (finger !== null) sendMove(true);
      for (const p of pads) if ((p.action === 'hold' || isArrow(p.action, msg.controls)) && p.fingers.size) send({ t: 'press', action: 'hold', seq: ++seq, phase: msg.phase });
    }
  } else if (msg.t === 'full') {
    stopped = true;
    showLost('Megtelt. Hat alanyra van engedélyünk. Ha felszabadul egy hely, frissítsd az oldalt.');
  } else if (msg.t === 'pong') {
    rtts.push(performance.now() - msg.c);
    if (rtts.length > 10) rtts.shift();
  } else if (msg.t === 'shown') {
    const at = pressed.get(msg.seq);
    if (at === undefined || !rtts.length) return;
    pressed.delete(msg.seq);
    // A visszajelzés hazaútja nem része a válaszidőnek, ezért levonjuk.
    send({ t: 'latency', ms: performance.now() - at - Math.min(...rtts) / 2 });
  } else if (msg.t === 'hit') feedback(40);
  else if (msg.t === 'fell') feedback(250);
}
const ping = () => send({ t: 'ping', c: performance.now(), rev });

const isArrow = (a: Action, c: Controls | null) => (a === 'left' || a === 'right') && !!c?.arrows;

const touch = controller($<HTMLCanvasElement>('surface'), $('reading'), send);
for (const kind of ['down', 'move', 'up', 'cancel'] as const) {
  onContact(kind === 'down' ? $('surface') : window, kind, e => touch.point(kind, e));
}

// --- Képernyők ---
function show(next: PhoneScreen) {
  const before = screen;
  screen = next;
  // A KÉSZ annak a képernyőnek szólt, amelyiken elkezdte nyomni.
  if (next.screen !== before?.screen || next.phase !== before.phase || next.slot !== before.slot) dropHolds();
  // A telefon figuránként megjegyzi a választott kiegészítőt, és belépéskor meg figuraváltáskor újra kéri.
  if (next.slot !== before?.slot) { const want = store.get(`kieg-${next.slot}`); if (want === '0' || want === '1') send({ t: 'kieg', n: Number(want) as Viselt }); }
  const { controls, ready, slot, board } = next, lobby = next.screen === 'lobby', results = next.screen === 'results' || next.screen === 'final';
  document.documentElement.style.setProperty('--c', CHARACTERS[slot].color);
  $('game').hidden = !controls;
  $('card').hidden = !!controls || !!board;
  $('tabla').hidden = !board;
  $('touch').hidden = !controls?.gesture;
  $('pads').className = controls?.gesture ?? '';
  if (!controls) touch.show(undefined, undefined, CHARACTERS[slot].color);
  if (controls) {
    $('spectator').hidden = !!controls.gesture || controls.stick || !!controls.buttons.length;
    $('spectator').classList.toggle('bosszu', next.trutyi === 'bosszu');
    const [mire, hogyan] = $('spectator').children;
    mire.textContent = next.trutyi ? 'TRUTYIZZ NEKIK!' : 'NÉZD A KIJELZŐT!'; hogyan.textContent = next.trutyi ? 'Neked most nincs dolgod. Koppints, és oda csapódik a kijelzőn.' : '';
    // A mondat csak a próbában és a visszaszámláláskor látszik, játék közben minden hely az irányításé.
    const { mutacio } = next, latszik = !!mutacio && next.screen !== 'play';
    $('mut').hidden = !latszik;
    if (latszik) { $('mut').firstElementChild!.textContent = mutacio!.nev; $('mut').lastElementChild!.textContent = mutacio!.mit; if (before?.screen !== 'practice' && next.screen === 'practice') feedback(180); }
    showControls(controls);
    touch.show(controls.gesture, next.screen === 'countdown' ? undefined : next.turn, CHARACTERS[slot].color);
    if (before?.screen === 'countdown' && next.screen === 'play') {
      for (const p of pads) if (isArrow(p.action, controls) && p.fingers.size) send({ t: 'press', action: p.action, seq: ++seq, phase: next.phase });
    }
    const practice = next.screen === 'practice';
    strip.classList.toggle('hold', practice);
    strip.classList.toggle('on', practice && ready);
    if (practice) label(strip, ready ? 'PRÓBA · KÉSZ VAGY. MÉGSEM?' : 'PRÓBA · KÉSZ? TARTSD NYOMVA!');
    else if (next.screen === 'countdown') label(strip, 'ÉLES KÖR INDUL!');
    else if (controls.vote) label(strip, controls.vote === true ? 'MELYIK GÉP JÖJJÖN?' : controls.vote);
    else strip.lastElementChild!.innerHTML = symbolSvg(slot) + (controls.zaszlo === undefined ? ' ÉLES JÁTÉK' : ` ${['FEKETE', 'FEHÉR'][controls.zaszlo]} ZÁSZLÓ`);
    return;
  }
  release();
  lift();
  showBoard(board, slot, !!next.trutyi);
  if (board) return;
  // A név nélkül belépőt az alanya nevén hívjuk.
  const name = CHARACTERS.some((c) => c.name === myName) ? CHARACTERS[slot].name : myName;
  $<HTMLImageElement>('face').src = `/portre/${slot}.webp`;
  $('badge').hidden = results;
  $('faces').hidden = !lobby;
  faces.forEach((f, i) => { f.classList.toggle('mine', i === slot); f.disabled = next.taken.includes(i); });
  showExtras(next);
  $('place').hidden = !results;
  $('place').textContent = next.place === null ? '' : `${next.place}.`;
  $('name-big').hidden = results && next.place !== null;
  $('name-big').textContent = upper(name);
  // Játszmát telefonról csak a VIP indíthat, a többiek azt látják, kire várnak.
  const { vip } = next, wait = !vip?.name ? 'A játék a laptopról indul.' : vip.here ? `${vip.name} a VIP, ő indítja ${lobby ? 'a játékot' : 'az új játszmát'}.` : `${vip.name} a VIP, de megszakadt a kapcsolata. A laptopról is indíthattok.`;
  $('vip').hidden = !vip?.me;
  $('line').textContent = next.screen === 'final' ? (next.place === 1 ? 'Te vagy a legkevésbé selejtes.' : `${next.gained} testrésszel zártál. A tudomány köszöni.`) + (vip?.me ? '' : ' ' + wait)
    : results ? next.lelet ?? `${next.gained} pont` : !vip?.me ? 'Válassz egy figurát! ' + wait
      : vip.busy ? 'A laptopon épp játékot választanak. Utána indíthatsz.' : 'Te vagy a VIP. Válassz figurát, és ha mindenki itt van, tartsd nyomva az INDÍTÁS gombot.';
  const { joslat, zaro } = next;
  $('zaro').hidden = !zaro;
  if (zaro) $('zaro').innerHTML = '<b>ZÁRÓJELENTÉS</b>' + ([['Diagnózis', zaro.diagnozis], ['Erőssége', zaro.eros], ['Tünetek', zaro.tunet], ['Kezelés', zaro.kezeles]] as const).map(([mi, mit]) => `<p><i>${mi}</i>${mit}</p>`).join('');
  $('card').classList.toggle('vege', next.screen === 'final');
  $('joslat').hidden = !joslat;
  if (joslat) { $('joslat').firstElementChild!.textContent = `JÓSLAT · ${joslat.ev}`; $('joslat').lastElementChild!.textContent = joslat.text; }
  $('celozz').hidden = !canShoot();
  $('celozz').textContent = next.screen === 'results' ? 'Koppints: trutyi a kijelzőre!' : lobby ? 'Koppints: rakéta!' : next.place === 1 ? 'Koppints, és lövöldözz vissza!' : 'Koppints, és lődd meg a győztest!';
  $('vib').hidden = results || !navigator.vibrate;
  startBig.hidden = !vip?.me || vip.busy;
  label(startBig, next.screen === 'final' ? 'MÉG EGYET? TARTSD NYOMVA!' : 'INDÍTÁS · TARTSD NYOMVA!');
}

// --- Tűzijáték: a kártya felső része a laptop képernyőjét jelenti, oda száll a rakéta, ahová koppintasz ---
// Az ünneplésnél, a táblán és a kiesés után ugyanígy trutyi repül. ---
const canShoot = () => screen?.screen === 'lobby' || screen?.screen === 'final' || !!screen?.trutyi;
let shotAt = 0;
const shoot = (area: HTMLElement, e: Contact) => {
  const now = performance.now(), goo = screen?.trutyi;
  if (!canShoot() || now - shotAt < (goo === 'bosszu' ? 1520 : goo ? 370 : 320)) return; // A szerver sem enged sűrűbbet.
  shotAt = now;
  const r = area.getBoundingClientRect(), spark = document.createElement('i');
  send({ t: goo ? 'trutyi' : 'raketa', x: +((e.clientX - r.left) / r.width).toFixed(3), y: +((e.clientY - r.top) / r.height).toFixed(3) });
  buzz(15);
  spark.className = goo ? 'szikra paca' : 'szikra';
  spark.style.left = `${e.clientX}px`;
  spark.style.top = `${e.clientY}px`;
  document.body.append(spark);
  spark.animate?.([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 320, easing: 'ease-out' });
  setTimeout(() => spark.remove(), 300);
};
onContact($('who'), 'down', (e) => shoot($('who'), e));
onContact($('spectator'), 'down', (e) => { if (screen?.trutyi) shoot($('spectator'), e); });
onContact($('kerdes'), 'down', (e) => { if (screen?.trutyi && !screen.board?.ask) shoot($('kerdes'), e); });

// --- A Páciens: egyszerre mindig csak egy kérdés van. A szövegek készen jönnek. ---
let asked = '', askedAt = 0;
function showBoard(board: PhoneBoard | null, me: number, dobhat: boolean) {
  if (!board) { asked = ''; return; }
  const { title, text, ask, parts, left, lives } = board, box = $('kerdes');
  if ($('cim').textContent !== title) $('cim').textContent = title;
  if ($('mondat').textContent !== text) $('mondat').textContent = text;
  // A gombok csak új kérdésnél épülnek újra, különben az ujj alól tűnnének el.
  const key = ask ? JSON.stringify(ask) : `nincs${me}${dobhat}`;
  if (key !== asked) {
    if (ask) { feedback(60); askedAt = performance.now(); } // Fel a fejjel: most te jössz.
    asked = key;
    if (ask?.fast) box.dataset.fast = '1'; else delete box.dataset.fast;
    // Egyetlen célpontnál is a játékos neve, jele és színe a fontos, nem az óriásgomb.
    box.className = !ask ? '' : ask.buttons.length === 1 && ask.buttons[0].slot === undefined ? 'egy' : ask.buttons.length > 3 ? 'racs' : 'par';
    box.classList.toggle('palyak', !!ask?.buttons[0]?.game);
    box.textContent = ''; // A régebbi mobilböngészőkben nincs replaceChildren.
    box.append(...(ask?.buttons ?? []).map(({ label: name, sub, slot, game }, n) => {
      const b = document.createElement('button'), main = document.createElement('b');
      b.type = 'button';
      main.textContent = name;
      if (slot !== undefined) { b.className = 'alany'; b.style.background = CHARACTERS[slot].color; b.innerHTML = symbolSvg(slot); }
      if (game) b.append(Object.assign(new Image(), { src: `/palyak/jatek-${game}.jpg`, alt: '' }));
      b.append(main);
      if (sub) b.append(Object.assign(document.createElement('small'), { textContent: sub }));
      b.disabled = !name; // Ezt a fogat már kihúztad.
      const go = () => { buzz(20); send({ t: 'decide', of: ask!.id, n, at: performance.now() }); };
      if (ask!.fast) onContact(b, 'down', go);
      // Ha épp most cserélődött ki a kérdés, a koppintás még az előzőnek szólt.
      else b.addEventListener('click', () => { if (performance.now() - askedAt > 350) go(); });
      return b;
    }));
    if (!ask) box.append(Object.assign(new Image(), { src: `/portre/${me}.webp`, alt: '' })); // Amíg nincs dolgod, magadat látod.
    if (!ask && dobhat) box.append(Object.assign(document.createElement('small'), { textContent: 'Unatkozol? Koppints ide: trutyi a kijelzőre!' }));
  }
  const bag = $('keszlet'), content = `v${parts.join()}`;
  if (bag.dataset.van !== content) {
    bag.innerHTML = PARTS.map((p) => `<i class="${parts.includes(p) ? 'on' : ''}">${cargoSvg(p)}</i>`).join('');
    bag.dataset.van = content;
  }
  $('tavolsag').textContent = `${left ? `Még ${left} mező az agyig` : 'Elérted az agyat'}, és ${lives} élettel indulnál a döntőben.`;
}
/** Karakterválasztó: a foglalt alany nem választható. */
const faces = CHARACTERS.map((c, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.background = c.color;
  b.setAttribute('aria-label', c.name);
  b.innerHTML = `<img src="/portre/${i}.webp" alt="">`;
  b.addEventListener('click', () => send({ t: 'choose', slot: i }));
  $('faces').append(b);
  return b;
});
/** A figura két újévi kiegészítője: mindig pontosan egy van rajta. */
const extras = ([0, 1] as const).map((n) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.addEventListener('click', () => { if (!screen) return; store.set(`kieg-${screen.slot}`, String(n)); send({ t: 'kieg', n }); });
  $('extras').append(b);
  return b;
});
let extrasOf = -1;
function showExtras({ kieg, slot }: PhoneScreen) {
  $('extras').hidden = kieg === undefined;
  $('card').classList.toggle('valaszt', kieg !== undefined);
  if (kieg === undefined) return;
  if (extrasOf !== slot) { extrasOf = slot; extras.forEach((b, n) => { const id = KIEGESZITOK[slot][n]; b.innerHTML = kiegSvg(id, slot); b.setAttribute('aria-label', KIEG_NEVEK[id]); }); }
  extras.forEach((b, n) => { b.classList.toggle('mine', n === kieg); b.setAttribute('aria-pressed', String(n === kieg)); });
}
const strip = $('strip'), startBig = $('start-big');
function label(el: HTMLElement, text: string) {
  if (el.lastElementChild!.textContent !== text) el.lastElementChild!.textContent = text;
}

/** A KÉSZ és az INDÍTÁS is nyomva tartást kér, a KÉSZ visszavonásához elég egy koppintás. */
const HOLD_MS = 600;
const holds = [strip, startBig].map((el) => {
  let timer = 0, by = -1;
  const drop = (id = by) => { if (id === by) { by = -1; clearTimeout(timer); el.classList.remove('down'); } };
  onContact(el, 'down', (e) => {
    if (!el.classList.contains('hold') || !screen) return;
    const { phase } = screen;
    if (screen.ready) { send({ t: 'ready', on: false, phase }); return; }
    drop();
    by = e.pointerId;
    el.classList.add('down');
    timer = window.setTimeout(() => { drop(); buzz(30); send(el === startBig ? { t: 'start', phase } : { t: 'ready', on: true, phase }); }, HOLD_MS);
  });
  return drop;
});
function dropHolds(id?: number) { for (const drop of holds) drop(id); }

setInterval(() => {
  // Háttérben is járhat az időzítő. Ne akadályozza a botot az átvételben.
  if (stopped || document.hidden) return;
  if (socket && Date.now() - lastHeard > 2500) { dropped(); return; }
  ping();
  if (finger !== null) sendMove(true); // A mozdulatlan ujj nem küld semmit, pedig a figura közben új helyre kerülhetett.
}, 500);
document.addEventListener('visibilitychange', () => {
  letGo();
  if (document.hidden || stopped) return;
  if (socket?.readyState !== WebSocket.OPEN || Date.now() - lastHeard > 2500) connect();
  else ping();
  noSleep?.enable().catch(() => { /* legfeljebb elalszik a képernyő */ });
});
// Hívás, értesítés, elforgatás: ilyenkor a gomb felengedése sokszor nem érkezik meg.
for (const type of ['blur', 'pagehide', 'orientationchange'] as const) addEventListener(type, letGo);
window.screen.orientation?.addEventListener?.('change', letGo);

// --- Visszajelzés: Androidon rezgés, mindenhol villanás ---
function buzz(ms: number) { navigator.vibrate?.(ms); }
function feedback(ms: number) {
  buzz(ms);
  $('flash').animate?.([{ opacity: 0.8 }, { opacity: 0 }], { duration: Math.max(120, ms) });
}
$('vib').addEventListener('click', () => {
  $('vib').textContent = navigator.vibrate?.([100, 60, 100, 60, 300]) ? 'Rezgett? Akkor jó.' : 'Ez a telefon nem tud rezegni.';
  setTimeout(() => { $('vib').textContent = 'Rezgésteszt'; }, 2000);
});

// --- Irányítás: a joystick ott jelenik meg, ahová az ujjad teszed ---
const REACH = 60;
let finger: number | null = null, ox = 0, oy = 0;
let move = { x: 0, y: 0 }, sent = { x: 0, y: 0 }, queued = false;

function sendMove(force = false) {
  queued = false;
  if (!force && move.x === sent.x && move.y === sent.y) return;
  sent = move;
  send({ t: 'move', x: +move.x.toFixed(3), y: +move.y.toFixed(3) });
}
function queueMove() {
  if (!queued) { queued = true; requestAnimationFrame(() => sendMove()); }
}
function place(el: HTMLElement, x: number, y: number) {
  const r = stick.getBoundingClientRect();
  el.style.left = `${x - r.left}px`;
  el.style.top = `${y - r.top}px`;
}
function release() {
  finger = null;
  move = { x: 0, y: 0 };
  // Alaphelyzetben középen látszik, hogy ez mozgatás.
  for (const el of [base, knob]) el.style.left = el.style.top = '';
  sendMove();
}
onContact(stick, 'down', (e) => {
  // Az első ujj mindig új kezdet: ha a korábbi felengedése elveszett, nem ragad be a kar.
  if (finger !== null && !e.isPrimary) return;
  finger = e.pointerId; ox = e.clientX; oy = e.clientY;
  move = { x: 0, y: 0 };
  place(base, ox, oy); place(knob, ox, oy);
  queueMove();
});
onContact(window, 'move', (e) => {
  if (e.pointerId !== finger) return;
  const dx = e.clientX - ox, dy = e.clientY - oy;
  const scale = Math.max(REACH, Math.hypot(dx, dy));
  move = { x: dx / scale, y: dy / scale };
  place(knob, ox + move.x * REACH, oy + move.y * REACH);
  queueMove();
});

const pads: { action: Action; el: HTMLElement; fingers: Set<number> }[] = [];
/** Felengedi a gombokat: egy ujjét, vagy mindet. A `release` akkor is elmegy, ha a gomb közben eltűnt. */
function lift(id?: number) {
  for (const p of pads) {
    if (!p.fingers.size || (id !== undefined && !p.fingers.delete(id))) continue;
    if (id === undefined) p.fingers.clear();
    if (p.fingers.size) continue;
    p.el.classList.remove('down');
    if (!screen?.controls?.gesture) send({ t: 'release', action: p.action, at: performance.now() });
  }
}
/** Mindent elenged, amit ujj foghat. */
function letGo() { release(); lift(); dropHolds(); }
// Az ablak figyel, nem a gomb: az ujj lecsúszhat róla, és a gombot közben el is vehetjük.
for (const type of ['up', 'cancel'] as const) {
  onContact(window, type, (e) => {
    if (e.pointerId === finger) release();
    lift(e.pointerId);
    dropHolds(e.pointerId);
  });
}

let built = '', shape = '';
/** A hosszú felirat kisebb betűvel fér ki. */
const write = (el: HTMLElement, text: string) => { el.firstElementChild!.textContent = text; el.classList.toggle('hosszu', text.length > 8); };
function showControls(controls: Controls) {
  // Csak akkor építjük újra, ha tényleg más, különben az ujj alól tűnne el a gomb.
  // A beadott sor és a visszavonás a gombok fölötti sávban él, attól sem cserélődhet ki semmi.
  const key = JSON.stringify(controls, (k, v) => (k === 'on' || k === 'talca' ? undefined : k === 'buttons' ? (v as Controls['buttons']).filter((b) => b.action !== 'undo') : v));
  if (key === built) return mark(controls);
  built = key;
  // Tartós gombnál, ha játék közben csak a felirat más, az ujj közben nyomva maradhat: a gomb marad, a szöveg cserélődik.
  const kind = `${screen?.screen}.${screen?.phase}.${controls.stick}.${controls.buttons.map((b) => b.action)}`, same = kind === shape && controls.buttons.every((b) => b.action === 'hold');
  shape = kind;
  if (same) { controls.buttons.forEach((b, i) => write(pads[i].el, b.label)); return mark(controls); }
  release();
  lift();
  stick.hidden = !controls.stick;
  const box = $('buttons');
  // Négy válasznál két sorban, két oszlopban állnak, mint a kijelzőn.
  box.className = controls.stick ? '' : controls.buttons.length > 3 ? 'solo negy' : 'solo';
  box.classList.toggle('szam', controls.buttons[0]?.label === '1');
  box.classList.toggle('trio', !!controls.arrows && controls.buttons.length === 3);
  box.classList.toggle('vote', !!controls.vote);
  const etlap = !!controls.buttons[0]?.etel;
  box.classList.toggle('etlap', etlap);
  $('talca').hidden = !etlap;
  box.hidden = !controls.buttons.length;
  box.textContent = '';
  pads.length = 0;
  const wire = (action: Action, el: HTMLElement) => {
    const pad = { action, el, fingers: new Set<number>() };
    onContact(el, 'down', (e) => {
      if (e.isPrimary) lift(); // Az első ujjnál semmi más nem lehet lenyomva.
      pad.fingers.add(e.pointerId);
      el.classList.add('down');
      if (action === 'hold' && pad.fingers.size > 1) return; // Tartásnál a második ujj nem új nyomás.
      if (controls.gesture) { touch.tap(action); return; }
      if (action === 'undo') buzz(20);
      seq++;
      pressed.set(seq, performance.now());
      if (pressed.size > 20) pressed.delete(pressed.keys().next().value!);
      sendMove(); // A legfrissebb irány előzze meg a gombot.
      send({ t: 'press', action, seq, at: pressed.get(seq), phase: screen?.phase });
    });
    pads.push(pad);
  };
  for (const { action, label: text, etel } of controls.buttons) {
    if (action === 'undo') continue;
    const el = document.createElement('div'), face = document.createElement('span');
    el.className = 'pad big';
    el.dataset.action = action;
    el.append(face);
    if (etel) face.insertAdjacentHTML('afterend', etelSvg(etel));
    write(el, text);
    wire(action, el);
    box.append(el);
  }
  if (etlap) {
    // Mindig új elem, hogy a régi figyelők ne halmozódjanak.
    const old = $('vissza'), el = old.cloneNode(true) as HTMLElement;
    old.parentNode!.replaceChild(el, old);
    wire('undo', el);
  }
  mark(controls);
}
/** Amit választott, az kijelölve marad. */
function mark(controls: Controls) {
  controls.buttons.forEach((b, i) => pads[i]?.el.classList.toggle('on', !!b.on));
  if (controls.buttons[0]?.etel) showTray(controls);
}
/** A beadott ételek sorban, felfedéskor pipával vagy kereszttel. Amíg a kijelző a főszereplő, a gombok halványak. */
let tray = '';
function showTray({ talca, buttons }: Controls) {
  const proba = screen?.screen === 'practice', box = $('sor'), key = JSON.stringify([proba, talca]);
  $('buttons').classList.toggle('var', !proba && !talca?.nyitva);
  $('vissza').classList.toggle('ki', !buttons.some((b) => b.action === 'undo'));
  if (key === tray) return;
  tray = key;
  if (!talca) { box.innerHTML = `<b>${proba ? 'KÓSTOLJ BELE!' : 'FIGYELJ!'}</b>`; return; }
  box.innerHTML = Array.from({ length: talca.hely }, (_, n) => {
    const etel = talca.sor[n], jo = talca.jo[n];
    return `<i class="${etel ? 'van' : n === talca.sor.length && talca.nyitva ? 'jon' : ''}">${etel ? etelSvg(etel) : ''}${jo === undefined ? '' : `<em class="${jo ? 'jo' : 'rossz'}"><svg viewBox="0 0 20 20"><path d="${jo ? 'M4 11l4 4 8-10' : 'M5 5l10 10M15 5L5 15'}"/></svg></em>`}</i>`;
  }).join('');
}
// iPhone-on ez akadályozza meg a görgetést és a dupla koppintásos nagyítást. A gyors nyomkodásnál a pályán is kell.
// Csak a gyors nyomkodásnál, mert ez a kattintást is elnyeli: a DOBJ! és az ÉRTEM! arra vár.
$('kerdes').addEventListener('touchstart', (e) => { if (e.cancelable && $('kerdes').dataset.fast) e.preventDefault(); }, { passive: false });
$('game').addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  nameInput.blur();
  store.set('name', nameInput.value.trim());
  showLost('Csatlakozás...');
  stopped = false;
  connect();
  // Csak kényelmi funkciók, a hibájuk nem akadályozhatja a belépést.
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { /* iPhone-on nincs */ }); } catch { /* ugyanaz */ }
  try { noSleep = noSleep ?? new NoSleep(); noSleep.enable().catch(() => { /* legfeljebb elalszik a képernyő */ }); } catch { /* ugyanaz */ }
});
