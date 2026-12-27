import { COLORS } from '../../shared/protocol.ts';
import { Group } from 'three';
import { bench, blue, box, cap, gauge, ink, mint, oval, put, rim, white } from '../asztal.ts';
import { smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { pace, type BekaState } from './rules.ts';

const place = (i: number) => (i - 1.5) * 4.36;
function mask(root: Group) {
  const g = put(root, new Group());
  oval(g, '#668990', 0, 1.56, 0, 1.74, 1.69, 1.25);
  box(g, '#597881', 0, 0.43, 0, 3.06, 0.76, 2.25, 0.36);
  for (const s of [-1, 1]) {
    const lens = put(g, new Group(), s * 0.77, 2.02, 0.98);
    lens.rotation.y = s * 0.3;
    cap(lens, white, 0, 0, 0, 0.79, 0.31);
    cap(lens, ink, 0, 0, 0.19, 0.68, 0.18);
    rim(lens, blue, 0, 0, 0.29, 0.58, 0.055);
    oval(lens, '#c7ebfc', -0.21, 0.24, 0.31, 0.2, 0.11, 0.04).rotation.z = 0.62;
    oval(lens, white, 0.13, 0.34, 0.31, 0.063);
    box(g, blue, s * 1.65, 1.68, 0, 0.33, 0.84, 0.74);
  }
  cap(g, ink, 0, 0.84, 1.12, 0.73, 0.71);
  for (let j = 0; j < 3; j++) rim(g, blue, 0, 0.84, 1.12 + j * 0.23, 0.73, 0.093);
  cap(g, white, 0, 0.84, 1.64, 0.72, 0.24);
  for (let j = -2; j <= 2; j++) box(g, ink, 0.2 * j, 0.84, 1.78, 0.11, 0.88 - 0.1 * j * j, 0.09);
  return g;
}
function frog(root: Group) {
  const g = put(root, new Group()),
    green = '#8ad56c';
  oval(g, green, 0, 0.54, 0, 0.96, 0.58, 0.65);
  oval(g, '#e1f3a5', 0, 0.31, 0.29, 0.74, 0.34, 0.44);
  oval(g, ink, 0, 0.47, 0.69, 0.32, 0.13, 0.04);
  oval(g, '#ffb19a', 0.1, 0.38, 0.76, 0.19, 0.09, 0.08);
  for (const s of [-1, 1]) {
    oval(g, green, 0.48 * s, 0.98, 0.12, 0.43);
    oval(g, white, 0.48 * s, 1.02, 0.28, 0.345);
    oval(g, ink, 0.47 * s, 1.02, 0.54, 0.19);
    oval(g, white, 0.47 * s - 0.06, 1.1, 0.71, 0.064);
    oval(g, green, 0.87 * s, 0.19, 0, 0.38, 0.21, 0.53);
    for (let i = 0; i < 3; i++) oval(g, green, s * (0.42 + 0.18 * i), 0.08, 0.66, 0.13, 0.083, 0.22);
  }
  return g;
}

export async function loadBeka(): Promise<View<BekaState>> {
  const lab = await bench('beka', 21, 2.3, 19),
    { root } = lab;
  box(root, white, 0, 0.46, -2.62, 18.3, 0.92, 5.3, 0.4);
  box(root, blue, 0, 0.94, -2.62, 18, 0.15, 5);
  const masks = Array.from({ length: 4 }, () => mask(root));
  const digits = masks.map((_, i) => gauge(root, place(i), 1.14, 0.19, 1.65, 1.02, 14));
  const status = gauge(root, 0, 5.94, -4, 3.78, 0.82, 12);
  // Színes zsetonok mutatják, ki melyik álarcra esküdött.
  const bets = COLORS.map((color) => {
    const coin = put(root, new Group());
    cap(coin, color, 0, 0, 0, 0.32, 0.23);
    rim(coin, white, 0, 0, 0.11, 0.27, 0.046);
    return coin;
  });
  const star = frog(root),
    guests = Array.from({ length: 6 }, () => frog(root));
  return {
    ...lab,
    update({ phase, round, t, from, to, frog: f, picks }, ctx) {
      const jump = phase === 'jump',
        reveal = phase === 'reveal',
        show = phase === 'show',
        pick = phase === 'pick';
      status(
        round +
          1 +
          '/5   ' +
          (pick
            ? t < 5
              ? 'TIPP!   ' + Math.ceil(5 - t)
              : 'STOP'
            : jump
              ? 'ÁTSZÖKIK!'
              : reveal
                ? 'BREKK!'
                : show
                  ? 'ITT VAGYOK!'
                  : 'FIGYELJ!')
      );
      const victim = ctx.poses.findIndex((p, i) => p.shown && picks[i] !== f);
      const k = phase === 'swap' ? smooth(t / pace(round)) : 0,
        hop = smooth((t - 0.24) / 0.76);
      masks.forEach((g, i) => {
        const s = i === from ? 1 : i === to ? -1 : 0;
        const lift =
          show && i === f
            ? 1 - smooth((t - 1.25) / 0.54)
            : reveal && i === f
              ? smooth(t / 0.32)
              : jump && s
                ? smooth(t / 0.22) * (1 - smooth((t - 1.02) / 0.28))
                : 0;
        g.position.set(place(i) + s * (place(to) - place(from)) * k, 1.03 + lift * 1.75, -2.65 + s * 2.15 * Math.sin(Math.PI * k));
        g.rotation.z = s * 0.1 * Math.sin(Math.PI * k) - lift * 0.1;
        digits[i](String(i + 1), reveal && i === f ? mint : white);
      });
      star.visible = show || jump || reveal;
      star.position.set(
        jump ? place(from) + (place(to) - place(from)) * hop : place(f),
        1.04 + (jump ? 2.45 * Math.sin(Math.PI * hop) : 0.08 * Math.abs(Math.sin(t * 7))),
        -2.25 + (jump ? 2.7 * Math.sin(Math.PI * hop) : 0)
      );
      ctx.poses.forEach((p, i) => {
        const wrong = reveal && picks[i] !== f,
          a = smooth((t - 0.36 - i * 0.046) / 0.75);
        const bet = bets[i],
          choice = picks[i];
        bet.visible = p.shown && reveal && choice >= 0;
        if (bet.visible) {
          const pile = picks.flatMap((c, j) => (c === choice && ctx.poses[j].shown ? [j] : []));
          const x = place(choice) + (pile.indexOf(i) - (pile.length - 1) / 2) * 0.65;
          const slide = smooth(t / 0.32);
          bet.position.set(p.x + (x - p.x) * slide, 0.51 + 1.6 * Math.sin(slide * Math.PI), p.z + (0.88 - p.z) * slide);
          bet.rotation.x = -0.3;
        }
        const impact = t - 1.11 - i * 0.046;
        const squash = wrong && impact > 0 ? Math.sin(Math.min(1, impact / 0.24) * Math.PI) : 0;
        p.node.scale.multiplyScalar(0.86);
        p.node.scale.y *= 1 - 0.31 * squash;
        p.node.rotation.y = reveal && !wrong && victim >= 0 ? Math.sign(ctx.poses[victim].x - p.x) * 0.68 * smooth(t / 0.5) : 0;
        p.clip = reveal ? (wrong ? (a === 1 ? 'Dizzy' : 'Fear') : victim < 0 ? 'Win' : 'Laugh') : null;
        const g = guests[i];
        g.visible = p.shown && wrong && a > 0;
        g.position.set(place(f) * (1 - a) + p.x * a, 1.08 + 0.94 * a + 3.45 * Math.sin(Math.PI * a), -2.25 + (p.z + 2.25) * a);
        g.scale.setScalar(0.68);
        g.position.y -= 0.54 * squash;
        g.rotation.z = Math.sin(a * Math.PI) * 0.44 * Math.sign(place(f) - p.x);
        g.scale.x *= 1 + 0.25 * squash;
        g.scale.y *= 1 - 0.31 * squash;
      });
    },
  };
}
