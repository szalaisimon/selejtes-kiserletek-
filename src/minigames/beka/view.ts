import { COLORS } from '../../shared/protocol.ts';
import { Group } from 'three';
import { bench, blue, box, cap, gauge, ink, mint, oval, put, rim, white, pulse, splash } from '../asztal.ts';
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
  const tongue = oval(g, '#ff9d97', 0.1, 0.38, 0.76, 0.19, 0.09, 0.08);
  const eyes: { eye: Group; pupil: Group }[] = [];
  for (const s of [-1, 1]) {
    oval(g, green, 0.48 * s, 0.98, 0.12, 0.43);
    const eye = put(g, new Group(), 0.48 * s, 1.02, 0.28);
    oval(eye, white, 0, 0, 0, 0.345);
    const pupil = put(eye, new Group(), 0, 0, 0.26);
    oval(pupil, ink, 0, 0, 0, 0.19);
    oval(pupil, white, -0.06, 0.08, 0.17, 0.064);
    oval(g, '#ffbca4', s * 0.71, 0.53, 0.44, 0.17, 0.085, 0.07);
    eyes.push({ eye, pupil });
    oval(g, green, 0.87 * s, 0.19, 0, 0.38, 0.21, 0.53);
    for (let i = 0; i < 3; i++) oval(g, green, s * (0.42 + 0.18 * i), 0.08, 0.66, 0.13, 0.083, 0.22);
  }
  return {
    g,
    look(time: number, target: number, lick: number) {
      for (const { eye, pupil } of eyes) {
        eye.scale.y = 1 - 0.94 * pulse(time % 2.1, 1.05, 0.14);
        pupil.position.x = 0.12 * target;
      }
      tongue.scale.z = 0.1 + lick * 0.46;
      tongue.position.z = 0.76 + lick * 0.39;
      tongue.position.y = 0.38 - 0.16 * lick;
      tongue.rotation.x = 0.32 * lick;
    },
  };
}

export async function loadBeka(): Promise<View<BekaState>> {
  const lab = await bench('beka', 21, 2.3, 19),
    { root } = lab;
  box(root, white, 0, 0.46, -2.62, 18.3, 0.92, 5.3, 0.4);
  box(root, blue, 0, 0.94, -2.62, 18, 0.15, 5);
  for (let i = 0; i < 4; i++) {
    const socket = cap(root, '#577f90', place(i), 1.01, -2.65, 1.84, 0.045);
    socket.rotation.x = 0;
    rim(root, white, place(i), 1.045, -2.65, 1.77, 0.057).rotation.x = -Math.PI / 2;
  }
  const masks = Array.from({ length: 4 }, () => mask(root));
  const digits = masks.map((_, i) => gauge(root, place(i), 1.14, 0.19, 1.65, 1.02, 14));
  const status = gauge(root, 0, 6.24, -2.35, 4.9, 0.86, 12);
  // Színes zsetonok mutatják, ki melyik álarcra esküdött.
  const bets = COLORS.map((color) => {
    const coin = put(root, new Group());
    cap(coin, color, 0, 0, 0, 0.32, 0.23);
    rim(coin, white, 0, 0, 0.11, 0.27, 0.046);
    return coin;
  });
  const star = frog(root),
    guests = COLORS.map(() => ({ ...frog(root), drops: splash(root, '#b8e595', 7) }));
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
      const arc = Math.sin(Math.PI * k);
      const watch =
        show || reveal
          ? place(f)
          : jump
            ? place(from) + (place(to) - place(from)) * hop
            : phase === 'swap'
              ? place(from) + (place(to) - place(from)) * k
              : 0;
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
        // A távoli csere két külön íven kerüli meg a középső maszkot.
        const long = Math.abs(to - from) > 1;
        const bend = long ? Math.min(1, arc * 2.7) : arc;
        const settle = show && i === f ? pulse(t, 1.62, 0.18) : 0;
        g.position.set(
          place(i) + s * (place(to) - place(from)) * k,
          1.06 + lift * 1.78 + (s === -1 ? 1.12 : 0.17) * arc * Math.abs(s),
          -2.65 + s * bend * (long ? 3.02 : 2)
        );
        g.rotation.z = s * 0.14 * Math.sin(Math.PI * 2 * k) - lift * 0.105;
        g.rotation.y = -s * 0.28 * arc;
        g.scale.set(1 + 0.045 * settle, 1 - 0.085 * settle, 1);
        digits[i](String(i + 1), reveal && i === f ? mint : white);
      });
      const spring = jump ? Math.sin(Math.PI * hop) : 0;
      const crouch = show ? smooth((t - 1.26) / 0.48) : jump ? pulse(t, 0.06, 0.27) + pulse(t, 0.93, 0.32) : 0;
      star.g.visible = show || jump || reveal;
      star.g.scale.set(1 + crouch * 0.18, 1 - crouch * 0.42 + spring * 0.2, 1);
      star.g.rotation.z = jump ? Math.sign(to - from) * 0.42 * Math.sin(2 * Math.PI * hop) : 0.04 * Math.sin(t * 7);
      star.look(t, jump ? Math.sign(to - from) : Math.sin(t * 5), show ? pulse(t, 0.4, 0.52) : 0);
      star.g.position.set(
        jump ? place(from) + (place(to) - place(from)) * hop : place(f),
        1.08 + (jump ? 2.45 * Math.sin(Math.PI * hop) : 0.08 * Math.abs(Math.sin(t * 7))),
        -2.25 + (jump ? 3.2 * Math.sin(Math.PI * hop) : 0)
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
        p.node.rotation.y = reveal
          ? !wrong && victim >= 0
            ? Math.sign(ctx.poses[victim].x - p.x) * 0.68 * smooth(t / 0.5)
            : 0
          : 0.36 * Math.tanh((watch - p.x) / 5);
        p.node.rotation.z = wrong ? -0.14 * pulse(impact, 0, 0.36) : 0;
        p.clip = reveal ? (wrong ? (a === 1 ? 'Dizzy' : 'Fear') : victim < 0 ? 'Win' : 'Laugh') : null;
        const { g, look, drops } = guests[i];
        look(t + i * 0.3, -Math.sign(p.x), pulse(impact, 0.14, 0.48));
        drops(wrong ? impact : -1, p.x, 1.82, p.z, 0.8);
        g.visible = p.shown && wrong && a > 0;
        g.position.set(place(f) * (1 - a) + p.x * a, 1.08 + 0.94 * a + 3.45 * Math.sin(Math.PI * a), -2.25 + (p.z + 2.25) * a);
        g.scale.setScalar(0.68 * smooth(a / 0.18));
        g.position.y += -0.54 * squash + 0.15 * pulse(impact, 0.17, 0.26);
        g.rotation.z = Math.sin(a * Math.PI) * 0.44 * Math.sign(place(f) - p.x);
        g.scale.x *= 1 + 0.25 * squash;
        g.scale.y *= 1 - 0.31 * squash + 0.18 * Math.sin(a * Math.PI);
      });
    },
  };
}
