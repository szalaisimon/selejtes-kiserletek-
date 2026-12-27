import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { BUILD } from '../src/shared/build.ts';

/** Telefon böngésző nélkül. */
export async function openPhone(port: number, token: string, name = token, build: string | undefined = BUILD) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/telefon`);
  const inbox: any[] = [];
  let code = 0;
  ws.on('message', (m) => inbox.push(JSON.parse(m.toString())));
  ws.on('close', (c) => { code = c; });
  await new Promise((r) => ws.once('open', r));
  const send = (m: unknown) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  send({ t: 'hello', token, name, build });
  while (!inbox.length) await sleep(5);
  /** Mint a valódi telefon: a legutóbb kapott képernyő sorszámát jelenti vissza. */
  const screens = () => inbox.filter((m) => m.t === 'screen');
  const beat = setInterval(() => { if (ws.readyState === 1) send({ t: 'ping', c: 0, rev: screens().at(-1)?.rev ?? 0 }); }, 50).unref();
  return { ws, inbox, send, screens, first: inbox[0], code: () => code, leave: () => { clearInterval(beat); ws.terminate(); } };
}

export async function openDisplay(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/kijelzo`);
  const inbox: any[] = [];
  ws.on('message', (m) => inbox.push(JSON.parse(m.toString())));
  await new Promise((r) => ws.once('open', r));
  return { ws, inbox, send: (m: unknown) => ws.send(JSON.stringify(m)), states: () => inbox.filter((m) => m.t === 'state'), match: () => inbox.filter((m) => m.t === 'match').at(-1) };
}
