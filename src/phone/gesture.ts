import { vagas } from '../minigames/vagas/phone.ts';
import { sikalas } from '../minigames/mosoda/phone.ts';
import { szog } from '../minigames/csirke/phone.ts';
import { sav } from '../minigames/karate/phone.ts';
import { futas } from '../minigames/kerek/phone.ts';
import type { Gesture } from '../shared/modes.ts';
import type { Action, PhoneMsg, Turn } from '../shared/protocol.ts';

export interface Pad {
  read(ms: number): string;
  paint?(c: CanvasRenderingContext2D, ms: number): void;
  tap?(action: Action, ms: number): void;
  point?(kind: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, ms: number): void;
  sample?(ms: number): number[];
  finish?(ms: number): void;
}
export type Factory = (turn: Turn, submit: (v: number[]) => void, color: string) => Pad;
const games: Partial<Record<Gesture, Factory>> = { vagas, sikalas, szog, sav, futas };

/** Egyetlen helyi óra. Azonos menetben az újraküldött képernyő nem indítja újra. */
export function controller(canvas: HTMLCanvasElement, label: HTMLElement, send: (m: PhoneMsg) => void) {
  const c = canvas.getContext('2d')!;
  canvas.width = canvas.height = 720;
  let current: Gesture | undefined;
  let pad: Pad | undefined,
    turn: Turn | undefined,
    start = 0,
    last = 0,
    frame = 0,
    by: number | undefined,
    pending: number[] | undefined;
  const time = () => Math.max(0, Math.round(performance.now() - start));
  function submit(v: number[]) {
    if (!turn || pending) return;
    pending = v;
    send({ t: 'submit', of: turn.of, v });
  }
  function draw() {
    if (!pad || !turn) return;
    const ms = current === 'sav' && pending ? pending[0] : Math.min(turn.duration, time());
    if (pad.paint) {
      c.setTransform(7.2, 0, 0, 7.2, 0, 0);
      c.clearRect(0, 0, 100, 100);
      c.save();
      pad.paint(c, ms);
      c.restore();
    }
    const value = pending ? 'MEGVAN!' : pad.read(ms);
    if (label.textContent !== value) label.textContent = value;
    if (pending) return;
    if (ms === turn.duration) {
      pad.finish?.(ms);
      if (!pending) label.textContent = 'LEJÁRT!';
      return;
    }
    if (pad.sample && ms - last >= 250) {
      last = ms;
      send({ t: 'progress', of: turn.of, v: pad.sample(ms) });
    }
    frame = requestAnimationFrame(draw);
  }
  function resize() {
    const parent = canvas.parentElement!;
    const size = Math.max(0, Math.min(parent.clientWidth, parent.clientHeight - label.offsetHeight - 2));
    canvas.style.flex = 'none';
    canvas.style.width = canvas.style.height = size + 'px';
  }
  window.addEventListener('resize', resize);
  return {
    show(gesture: Gesture | undefined, next: Turn | undefined, color: string) {
      if (current === gesture && next && next.of === turn?.of && next.status === turn.status) {
        if (pending && next.status === 'go') send({ t: 'submit', of: next.of, v: pending });
        return;
      }
      cancelAnimationFrame(frame);
      current = gesture;
      turn = next;
      by = undefined;
      pending = undefined;
      pad = undefined;
      last = 0;
      c.clearRect(0, 0, 100, 100);
      if (!gesture) return;
      label.textContent = next?.status === 'out' ? 'LEFAGYTÁL!' : next?.status === 'sent' ? 'MEGVAN!' : 'FIGYELJ!';
      // A megállított jelző az ütés pontos pillanatát mutatja a leleplezésig.
      if (next?.status === 'sent' && (gesture === 'sav' || gesture === 'vagas')) {
        canvas.hidden = false;
        pending = next.saved;
        pad = games[gesture]!(next, submit, color);
        draw();
        resize();
        return;
      }
      canvas.hidden = next?.status !== 'go';
      if (next?.status !== 'go') return;
      start = performance.now() - next.elapsed;
      pad = games[gesture]?.(next, submit, color);
      draw();
      resize();
    },
    tap(a: Action) {
      const ms = time();
      if (turn && !pending && ms <= turn.duration) pad?.tap?.(a, ms);
    },
    point(kind: 'down' | 'move' | 'up' | 'cancel', e: Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>) {
      if (!turn || pending || !pad?.point || time() > turn.duration) return;
      if (kind === 'down' && by === undefined) by = e.pointerId;
      if (by !== e.pointerId) return;
      const r = canvas.getBoundingClientRect();
      if (kind === 'up' || kind === 'cancel') by = undefined;
      const pos = (n: number) => Math.max(0, Math.min(100, (n * 100) / r.width));
      pad.point(kind, pos(e.clientX - r.left), pos(e.clientY - r.top), Math.min(time(), turn.duration));
    },
  };
}
