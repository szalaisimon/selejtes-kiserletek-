import { Group } from 'three';
import { CHARACTERS } from '../../shared/characters.ts';
import { bench, blue, box, gauge, ink, mint, put, white, rim } from '../asztal.ts';
import { lcd } from '../premium.ts';
import { clamp01, smooth } from '../kozos.ts';
import type { View } from '../view.ts';
import { drawObject, labels } from './shape.ts';
import type { VagasState } from './rules.ts';
import { resultPanel } from './results.ts';

/** Ennyivel a kép fölött várakozik a vetítő, amíg a mérőműszerek dolgoznak. */
const FENT = 10.5;

export async function loadVagas(): Promise<View<VagasState>> {
  const lab = await bench('vagas', 21, 3, 11),
    { root } = lab;
  const machine = put(root, new Group(), 0, 4.22, -1.92);
  box(machine, white, 0, 0, -0.55, 9.3, 7.58, 1.3, 0.57);
  box(machine, blue, 0, 0, 0.08, 8.7, 7.09, 0.38, 0.15);
  box(machine, ink, 0, 0, 0.24, 8.41, 6.83, 0.23);
  const plate = lcd(machine, 7.2, 7.2, 0, 0, 0.4, 0);
  const sign = gauge(machine, -6.84, 0.69, 0, 4.8, 1.23, 9);
  const light = gauge(machine, -6.84, -0.86, 0, 3.9, 0.95, 9);
  const reading = gauge(machine, 6.84, 0.69, 0, 4.8, 1.23, 9);
  for (const d of [-1, 1]) {
    box(machine, white, d * 5.16, -2.16, -0.25, 1.03, 4.4, 0.53);
    for (let i = 0; i < 4; i++) rim(machine, blue, d * 5.12, -1.44 - i * 0.57, 0.08, 0.19, 0.04);
  }
  const panels = CHARACTERS.map((_, i) => resultPanel(root, i));
  const fordul = CHARACTERS.map(() => 0);
  /** Volt-e már eredmény: csak akkor van mit visszahúzni a következő tárgy előtt. */
  let volt = false, tagY = NaN;
  return {
    ...lab,
    update(s, { poses, nameOf, dt }) {
      const review = s.phase === 'reveal', valt = s.phase === 'count';
      // Mióta tart a menetváltás. A dupla kör előtt hosszabb a visszaszámlálás.
      const ota = valt ? s.t + (s.round === 4 ? 3.8 : 3) : 9;
      volt = review || (volt && valt);
      const csere = volt && !review;
      // A vetítő megroggyan és fölhúzzák, visszafelé pedig leereszkedik, és egy hajszálnyit túlfut.
      const e = clamp01(s.t / 0.28), b = clamp01((ota - 0.24) / 0.5);
      const fel = review ? e * e * e * FENT - 0.22 * Math.sin(Math.PI * clamp01(e / 0.45)) : csere ? (1 - b) ** 3 * FENT - 0.16 * Math.sin(Math.PI * clamp01((b - 0.6) / 0.4)) : 0;
      if (Number.isNaN(tagY)) tagY = lab.tag.position.y;
      machine.position.y = 4.22 + fel;
      lab.tag.position.y = tagY + fel;
      lab.tag.visible = machine.visible = fel < FENT - 0.01;
      // A tárgy balról csúszik a vetítő alá, és pörögve áll be a végleges szögébe.
      const jon = valt ? clamp01((ota - (csere ? 0.56 : 0.1)) / 0.55) : 1, hol = (1 - jon) ** 3;
      if (!review) {
        sign(labels[s.objectId]);
        light(s.round === 4 ? '3 RÉSZ · DUPLA' : s.round + 1 + '/5   ·   ' + (s.harmad ? '3 RÉSZ' : '2 RÉSZ'), mint);
        reading(s.phase === 'active' ? Math.max(0, 8 - Math.floor(s.t)) + ' mp' : 'SZIKÉT!');
        plate.draw(s.objectId + '/' + s.angle + '/' + (jon < 1 ? Math.round(hol * 400) : 0), (c, w, h) => {
          c.scale(w / 100, h / 100);
          c.strokeStyle = '#426678';
          c.lineWidth = 0.21;
          for (let j = 10; j < 100; j += 5) {
            c.beginPath();
            c.moveTo(j, 7);
            c.lineTo(j, 93);
            c.moveTo(6, j);
            c.lineTo(94, j);
            c.stroke();
          }
          c.translate(-105 * hol, 0);
          drawObject(c, s.objectId, s.angle - 110 * hol);
        });
      }
      const slots = poses.flatMap((p, i) => (p.shown ? [i] : []));
      poses.forEach((p, i) => {
        const x = (slots.indexOf(i) - (slots.length - 1) / 2) * (slots.length > 4 ? 3.29 : 4.29);
        panels[i](s, x, p.shown, slots.length, nameOf?.(i) || CHARACTERS[i].name, csere ? ota : 9);
        const offset = x * 0.907 - p.x;
        const slide = review ? smooth(s.t / 0.32) : csere ? 1 - smooth(ota / 0.45) : 0;
        p.node.position.x += slide * offset;
        p.node.scale.multiplyScalar(1 - slide * 0.1);
        const j = s.revealed.findIndex((r) => r.i === i),
          r = s.revealed[j];
        const age = s.t - j * s.interval;
        const blunder = s.result && s.result.error >= 10 && s.progress > 0.55;
        fordul[i] += ((review && !r && s.result ? Math.sign(poses[s.result.i].x - p.x) * 0.68 : 0) - fordul[i]) * (1 - Math.exp(-13 * dt));
        p.node.rotation.y = fordul[i];
        p.node.position.y += r?.perfect ? 0.49 * Math.sin(Math.PI * smooth((age - 0.38) / 0.58)) : 0;
        p.clip =
          r && age > 0.38
            ? r.perfect
              ? 'Win'
              : r.error >= 10
                ? 'Sad'
                : age < 1
                  ? 'Wave'
                  : blunder
                    ? 'Laugh'
                    : null
            : review && blunder
              ? 'Laugh'
              : null;
      });
    },
  };
}
