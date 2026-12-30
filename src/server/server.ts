import { createServer, type RequestListener } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  ACTIONS, CLOSE_REPLACED, COLORS, MAX_INPUT_DELAY, MAX_PLAYERS, TICK_MS,
  type DisplayMsg, type PhoneMsg, type PlayerInfo, type ToDisplay, type ToPhone, type WorldEvent,
} from '../shared/protocol.ts';
import { BUILD } from '../shared/build.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { FINALE } from '../shared/modes.ts';
import { lanAddresses } from './addresses.ts';
import { Match } from './match.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};

/** Ennél frissebb képernyőt a házigazda sem ugrik át, így a dupla Szóköz nem nyel el egy eredményt vagy próbát. */
const NEXT_GUARD = 0.7;
/** Ennyi ms telik el egy telefon két rakétája között. */
const RAKETA_MS = 300;
/** Két trutyi közt legalább ennyi ms telik el, egy telefonról. */
const TRUTYI_MS = { kor: 350, bosszu: 1500 };
/** Egy telefon másodpercenként legfeljebb 60-120 üzenetet küld, az akadás után torlódó is belefér. Ennyi fölött bontjuk. */
const FLOOD = 1000;

/** Minden fájlt induláskor olvasunk be, így csak a csomag tartalma érhető el, és játék közben nincs lemezművelet. */
async function loadFiles(dir: string) {
  const files = new Map<string, { type: string; body: Buffer }>();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const type = TYPES[extname(entry.name)];
    if (type) files.set('/' + relative(dir, full).split(sep).join('/'), { type, body: await readFile(full) });
  }
  for (const [alias, name] of [['/', '/phone.html'], ['/kijelzo', '/display.html']]) {
    const file = files.get(name);
    if (!file) throw new Error(`Hianyzo fajl: ${name}. Csomagold ki a teljes mappat.`);
    files.set(alias, file);
  }
  return files;
}

interface Player {
  token: string; name: string;
  socket: WebSocket | null;
  lastSeen: number;
  latencies: number[];
  /** A szerver és a telefon órájának eltérése az utolsó pingeknél. A legkisebb az, amelyik a leggyorsabban ideért. */
  skews: number[];
  /** Az utoljára elküldött képernyő és sorszáma. */
  screen: string; rev: number;
  /** Az utolsó rakétája. */
  rocketAt?: number;
  gooAt?: number;
}

/** Itt nem a gyorsaság dönt: a tippelés végén 0,7 mp türelmi idő van a lassú wifinek. */
const SLOW_OK: readonly string[] = ['beka', 'puki'];
/** Ennyi mp-cel ezelőtt nyomott a leggyorsabb úthoz képest. Így a wifi akadozása a ritmusjátékban sem számít. */
const lateness = (p: Player, at: unknown, limit = MAX_INPUT_DELAY) => (Number.isFinite(at) && p.skews.length ? Math.min(limit, Math.max(0, performance.now() - (at as number) - Math.min(...p.skews)) / 1000) : 0);

export interface Options {
  port: number; publicDir: string;
  /** Ennyi csend után veszi át a bot a figurát. */
  botAfterMs?: number;
  /** Ennyi távollét után már nem várjuk vissza: a játszma nélküle megy tovább, a helye kiadható. */
  releaseAfterMs?: number;
}

export async function startServer({ port, publicDir, botAfterMs = 3000, releaseAfterMs = 60000 }: Options) {
  const match = new Match(), world = match.world;
  const players: (Player | null)[] = Array(MAX_PLAYERS).fill(null);
  /** Kijelzőnként a legutóbb elküldött `match` üzenet. */
  const choosing = new Set<WebSocket>();
  const displays = new Map<WebSocket, string>();
  let phase = 0, shown = match.screen, mode = world.mode;
  /** A korábbi próbáról úton lévő KÉSZ vagy nyomás a következő játékban már nem érvényes. */
  function currentPhase() {
    if (match.screen !== shown || world.mode !== mode) {
      phase++;
      shown = match.screen;
      mode = world.mode;
    }
    return phase;
  }
  match.names = (slot) => players[slot]?.name ?? CHARACTERS[slot].name;
  const now = () => performance.now(); // A gép órája ugorhat (ébredés, pontos idő), ez nem.
  const gone = (p: Player) => now() - p.lastSeen > releaseAfterMs;

  const files = await loadFiles(publicDir);
  /** Megnyitotta-e már egy másik eszköz az oldalt? Ebből látszik, hogy a tűzfal és a Wi-Fi rendben van. */
  let reached = false;

  const serve: RequestListener = (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const file = files.get(path);
    if (!file) { res.writeHead(404).end(); return; }
    if (path === '/') noteVisitor(req.socket.remoteAddress ?? '', req.headers['user-agent'] ?? '');
    res.writeHead(200, { 'content-type': file.type, 'content-length': file.body.length, 'cache-control': 'no-store' }).end(file.body);
  };

  const http = createServer(serve);

  http.setTimeout(20000); // Aki csatlakozik, de nem kér semmit, azt nem tartjuk örökké. A játék kapcsolataira nem vonatkozik.

  function noteVisitor(remote: string, agent: string) {
    const ip = remote.replace('::ffff:', '');
    if (ip === '127.0.0.1' || ip === '::1') return;
    if (!reached) console.log(`  Az elso telefon elerte a laptopot: ${ip}  (${/iPhone|iPad|Android/.exec(agent)?.[0] ?? 'bongeszo'})`);
    reached = true;
    toDisplays(netInfo());
  }

  const toPhone = (slot: number, msg: ToPhone) => {
    const s = players[slot]?.socket;
    if (s?.readyState === 1) s.send(JSON.stringify(msg));
  };
  const keepsUp = (d: WebSocket) => d.readyState === 1 && d.bufferedAmount < 256 * 1024;
  const toDisplays = (msg: ToDisplay) => {
    const data = JSON.stringify(msg);
    for (const d of displays.keys()) if (keepsUp(d)) d.send(data);
  };
  /** Képernyőváltás. A lemaradt kijelző később kapja meg, de sosem marad ki neki. */
  const syncDisplays = () => {
    const data = JSON.stringify({ t: 'match', ...match.info() } satisfies ToDisplay);
    for (const [d, had] of displays) if (had !== data && keepsUp(d)) { displays.set(d, data); d.send(data); }
  };
  /** A telefon mindig azt mutatja, amit a szerver szerint kell. Ha a telefon lemaradt (`has` más), újraküldjük. */
  const syncPhone = (slot: number, has?: number) => {
    const p = players[slot];
    if (!p?.socket) return;
    const screen = { ...match.phone(slot), phase: currentPhase() };
    // Újracsatlakozáskor friss órát és saját állást küldünk, egyébként csak váltáskor.
    const turn = screen.controls?.gesture ? world.rules?.phoneTurn?.(slot) : undefined;
    const key = JSON.stringify([screen, turn?.of, turn?.status]);
    if (key !== p.screen) { p.screen = key; p.rev++; } else if (has === undefined || has === p.rev) return;
    toPhone(slot, { t: 'screen', rev: p.rev, ...screen, turn });
  };
  const links = () => {
    const actual = (http.address() as AddressInfo).port;
    return lanAddresses().map((a) => ({ name: a.name, url: `http://${a.address}:${actual}/` }));
  };
  const netInfo = (): ToDisplay => ({ t: 'net', build: BUILD, links: links(), reached });
  const playerList = (): PlayerInfo[] => world.seats.map((f, slot) => {
    const seat = players[slot], p = seat && !gone(seat) ? seat : null;
    const sorted = p ? [...p.latencies].sort((a, b) => a - b) : [];
    return {
      slot, name: p?.name ?? CHARACTERS[slot].name, human: !!p, online: !!p && !f.bot,
      p95: sorted.length >= 5 ? Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]) : null,
    };
  });

  const letGo = (slot: number) => {
    world.setMove(slot, 0, 0);
    if (world.controls(slot).arrows) { world.release(slot, 'left'); world.release(slot, 'right'); }
    if (world.seats[slot].held) world.release(slot, 'hold');
  };
  /** Egy hibás minijáték se állítsa le az estét: naplózzuk (egyformát csak egyszer), és megy tovább. */
  let reported = '';
  const attempt = (run: () => void, rescue?: (e: unknown) => void) => {
    try { run(); } catch (e) {
      const fresh = String(e) !== reported;
      reported = String(e);
      if (rescue) rescue(fresh ? e : null); else if (fresh) console.error('  Hiba jatek kozben:', e);
    }
  };

  function join_(socket: WebSocket, token: string, name: string): number {
    let slot = players.findIndex((p) => p?.token === token);
    if (slot >= 0) {
      const old = players[slot]!.socket;
      players[slot]!.socket = socket;
      players[slot]!.skews.length = 0; // Oldalfrissítéskor a performance.now() elölről indul.
      if (name) players[slot]!.name = name;
      if (old && old !== socket) old.close(CLOSE_REPLACED);
      letGo(slot); // Amit közben elengedett, arról nem tudunk. Amit még fog, azt a telefon újraküldi.
      match.comeBack(slot);
    } else {
      slot = players.findIndex((p) => p === null);
      if (slot < 0) slot = players.findIndex((p) => p !== null && gone(p));
      if (slot < 0) return -1;
      players[slot]?.socket?.terminate();
      players[slot] = { token, name: name || CHARACTERS[slot].name, socket, lastSeen: now(), latencies: [], skews: [], screen: '', rev: 0 };
      match.join(slot);
    }
    players[slot]!.lastSeen = now();
    world.setBot(slot, false);
    return slot;
  }

  /** Akitől jött életjel a legutóbbi kör óta. A zárolt telefon kapcsolata magától nem mindig bomlik le. */
  const alive = new WeakSet<WebSocket>();
  const wss = new WebSocketServer({ server: http, maxPayload: 1024, perMessageDeflate: false });
  wss.on('error', () => { /* a http 'error' eseménye kezeli */ });

  wss.on('connection', (socket, req) => {
    socket.on('error', () => socket.terminate());
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));

    if (req.url?.startsWith('/kijelzo')) {
      displays.set(socket, '');
      socket.on('close', () => { choosing.delete(socket); displays.delete(socket); });
      socket.send(JSON.stringify(netInfo()));
      socket.send(JSON.stringify({ t: 'players', players: playerList() } satisfies ToDisplay));
      syncDisplays();
      socket.on('message', (raw) => attempt(() => {
        const msg = parse<DisplayMsg>(raw.toString());
        if (msg?.t === 'shown' && Number.isInteger(msg.slot)) toPhone(msg.slot, { t: 'shown', seq: msg.seq });
        else if (msg?.t === 'talalat' && Number.isInteger(msg.slot) && (match.idle || match.screen === 'results')) toPhone(msg.slot, { t: 'hit' });
        else if (msg?.t === 'film') match.film(msg.mp);
        else if (msg?.t === 'next') match.next(NEXT_GUARD);
        else if (msg?.t === 'lobby') match.toLobby();
        else if (msg?.t === 'choosing' && socket.readyState === 1) {
          if (msg.on === true && match.screen === 'lobby') choosing.add(socket);
          else choosing.delete(socket);
        }
        else if (msg?.t === 'options') match.setOptions(msg.options);
        else if (msg?.t === 'pick' && match.pick(msg.id, msg.finalId, msg.mutans === true)) phase++; // Ugyanaz a próba is újraindítható.
      }));
      return;
    }

    let count = 0, since = now();
    socket.on('message', (raw) => attempt(() => {
      if (socket.readyState !== 1) return; // Bontás után is jöhet még, ami már úton volt.
      if (now() - since > 1000) { since = now(); count = 0; }
      if (++count > FLOOD) { socket.terminate(); return; }
      const msg = parse<PhoneMsg>(raw.toString());
      if (!msg) return;
      // A hely karakterválasztáskor változhat, ezért mindig a kapcsolat alapján keressük.
      let slot = players.findIndex((p) => p?.socket === socket);
      if (msg.t === 'hello') {
        if (slot >= 0 || typeof msg.token !== 'string' || msg.token.length < 8) return;
        if (msg.build !== BUILD) {
          socket.send(JSON.stringify({ t: 'reload', build: BUILD } satisfies ToPhone));
          // Az első kiadás oldala a 'reload' üzenetet még nem ismeri, de a nevet kiírja.
          if (msg.build === undefined) socket.send(JSON.stringify({ t: 'welcome', slot: 0, color: '#ffd23d', name: 'Frissítsd az oldalt!' } satisfies ToPhone));
          return;
        }
        slot = join_(socket, msg.token, typeof msg.name === 'string' ? [...msg.name.trim()].slice(0, 12).join('') : '');
        if (slot < 0) { socket.send(JSON.stringify({ t: 'full' } satisfies ToPhone)); return; }
        toPhone(slot, { t: 'welcome', slot, color: COLORS[slot], name: players[slot]!.name });
        players[slot]!.screen = '';
        syncPhone(slot);
        toDisplays({ t: 'players', players: playerList() });
        return;
      }
      const player = players[slot];
      if (!player) return;
      if (world.seats[slot].bot) player.skews.length = 0; // Zároláskor a telefon órája megállhatott.
      player.lastSeen = now();
      match.comeBack(slot);
      world.setBot(slot, false);
      if ((msg.t === 'ready' || msg.t === 'start' || msg.t === 'press') && msg.phase !== undefined && msg.phase !== currentPhase()) return;
      if (msg.t === 'move' && Number.isFinite(msg.x) && Number.isFinite(msg.y)) world.setMove(slot, msg.x, msg.y);
      else if ((msg.t === 'submit' || msg.t === 'progress') && match.live && !world.seats[slot].out)
        world.rules?.submit?.(slot, msg.of, msg.v, msg.t === 'progress');
      else if (msg.t === 'press' && Number.isInteger(msg.seq) && ACTIONS.includes(msg.action)) {
        if ((match.live || match.screen === 'countdown') && world.controls(slot).buttons.some((b) => b.action === msg.action)) match.press(slot, msg.action, msg.seq, lateness(player, msg.at, SLOW_OK.includes(world.mode.id) ? 0.7 : MAX_INPUT_DELAY));
      }
      else if (msg.t === 'release' && ACTIONS.includes(msg.action)) world.release(slot, msg.action, lateness(player, msg.at));
      else if (msg.t === 'choose') {
        const other = players[msg.slot];
        if ((other && !gone(other)) || !match.move(slot, msg.slot)) return;
        other?.socket?.terminate();
        players[msg.slot] = player;
        players[slot] = null;
        if (CHARACTERS.some((c) => c.name === player.name)) player.name = CHARACTERS[msg.slot].name; // Név nélkül az alany neve a játékosé.
        toDisplays({ t: 'players', players: playerList() });
      } else if (msg.t === 'decide') match.decide(slot, msg.of, msg.n, lateness(player, msg.at));
      else if (msg.t === 'ready') match.setReady(slot, msg.on === true);
      else if (msg.t === 'start') match.startBy(slot);
      else if (msg.t === 'raketa') {
        if (!match.idle || !Number.isFinite(msg.x) || !Number.isFinite(msg.y) || now() - (player.rocketAt ?? -Infinity) < RAKETA_MS) return;
        player.rocketAt = now();
        const unit = (v: number) => Math.min(1, Math.max(0, v));
        toDisplays({ t: 'raketa', slot, x: unit(msg.x), y: unit(msg.y) });
      }
      else if (msg.t === 'trutyi') {
        const mikor = match.trutyi(slot);
        // Bosszúból ritkábban: a többieknek látniuk kell, mit játszanak.
        if (!mikor || !Number.isFinite(msg.x) || !Number.isFinite(msg.y) || now() - (player.gooAt ?? -Infinity) < TRUTYI_MS[mikor]) return;
        player.gooAt = now();
        match.dobott(slot);
        const unit = (v: number) => Math.min(1, Math.max(0, v));
        toDisplays({ t: 'trutyi', slot, x: unit(msg.x), y: unit(msg.y) });
      }
      else if (msg.t === 'kieg') match.wear(slot, msg.n);
      else if (msg.t === 'ping') {
        if (Number.isFinite(msg.c)) { player.skews.push(now() - msg.c); if (player.skews.length > 20) player.skews.shift(); }
        toPhone(slot, { t: 'pong', c: msg.c }); syncPhone(slot, msg.rev);
      }
      else if (msg.t === 'latency' && Number.isFinite(msg.ms)) {
        player.latencies.push(msg.ms);
        if (player.latencies.length > 100) player.latencies.shift();
      }
    }));
    socket.on('close', () => {
      const slot = players.findIndex((p) => p?.socket === socket), player = players[slot];
      if (!player) return;
      player.socket = null;
      attempt(() => letGo(slot));
    });
  });

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, '0.0.0.0', () => { http.off('error', reject); resolve(); });
  });

  // A Windows időzítői pontatlanok, ezért a ténylegesen eltelt idő alapján lépünk.
  let last = now(), debt = 0;
  /** Ha egy játék szabálya hibás, a játszma menthető része megmarad. Játszma közben az ismétlődő hibát is naplózzuk, a játék nevével. */
  const rescue = (error: unknown) => {
    const running = !!match.board;
    const where = `${world.mode.id === FINALE.id ? `donto (${world.finalId})` : world.mode.id}, ${match.screen}`, more: unknown[] = [];
    match.rescue((e) => { more.push(e); });
    if (running || error) console.error(`  Hibas jatek: ${where}. Folytatas: ${match.screen}.`, error ?? reported, ...more);
  };
  const loop = setInterval(() => attempt(tick, rescue), 4);
  function tick() {
    const time = now(), gap = time - last;
    last = time;
    // Ha a gép akadt meg, arról a telefonok nem tehetnek: nem vesszük el tőlük a figurát.
    if (gap > 250) for (const p of players) if (p) p.lastSeen = Math.min(time, p.lastSeen + gap);
    debt = Math.min(debt + gap, 100);
    let stepped = false;
    const events: WorldEvent[] = [];
    const owners = players.flatMap((p, i) => (p && !gone(p) ? [i] : [])), online = owners.filter((i) => !world.seats[i].bot);
    while (debt >= TICK_MS) {
      debt -= TICK_MS;
      stepped = true;
      if (match.screen !== 'lobby') choosing.clear();
      events.push(...match.step(TICK_MS / 1000, online, owners, choosing.size > 0));
    }
    if (!stepped) return;
    for (const e of events) if (e.slot >= 0 && ['hit', 'drop', 'fell', 'out'].includes(e.type)) toPhone(e.slot, { t: e.type === 'fell' || e.type === 'out' ? 'fell' : 'hit' });
    players.forEach((p, slot) => {
      if (!p || time - p.lastSeen > botAfterMs) world.setBot(slot, true);
      syncPhone(slot);
    });
    syncDisplays();
    toDisplays({
      t: 'state', left: match.left, figures: world.snapshot(), items: world.itemSnapshot(), events,
      sweeper: world.mode.sweeper ? world.sweeper.angle : null, elements: world.elementSnapshot(), fx: world.drainFx(), ice: world.iceSnapshot(), extra: world.extra(), count: match.live ? world.rules?.count ?? null : null, tension: match.tension === null ? null : Math.round(match.tension * 100) / 100,
    });
  }
  const slow = setInterval(() => {
    // A váróban a régen elment játékos helye felszabadul.
    if (match.screen === 'lobby') players.forEach((p, i) => { if (p && !p.socket && gone(p)) players[i] = null; });
    toDisplays({ t: 'players', players: playerList() });
  }, 500);
  const pulse = setInterval(() => {
    for (const c of wss.clients) if (alive.delete(c)) c.ping(); else c.terminate();
  }, 10000);
  // Ha menet közben csatlakozik a gép a Wi-Fire, a QR-kód magától frissül.
  const net = setInterval(() => toDisplays(netInfo()), 3000);

  return {
    port: (http.address() as AddressInfo).port,
    links, match, world, playerList,
    close: () => {
      for (const t of [loop, slow, pulse, net]) clearInterval(t);
      for (const c of wss.clients) c.terminate();
      wss.close();
      return new Promise<void>((r) => http.close(() => r()));
    },
  };
}

function parse<T extends { t: string }>(raw: string): T | null {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && typeof v.t === 'string' ? v : null;
  } catch { return null; }
}
