import { Group, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cap, ink, oval, put, white } from '../asztal.ts';
import { lettering, shadowCatcher } from '../diszlet.ts';
import { egyesit } from '../donto/talca/hatter.ts';
import { oszlop } from '../donto/kellek.ts';
import { forgas, uveg } from '../formak.ts';
import { HX, HZ } from './state.ts';

/** A szörnyek dobogójának teteje. */
export const STAGE = 0.62;
const KEK = '#a9d3ea', PULT = -0.75, WALL = -13.2;

/** A simogató: nagy zománctálca a pulton, mögötte a szörnyek dobogója. Az egész álló rész egyetlen háló. */
export async function petting(root: Object3D): Promise<void> {
  const g = new Group(), glass: BufferGeometry[] = [];
  box(g, '#e8dccb', 0, PULT - 0.5, 2, 90, 1, 34, 0.1);
  // Csempefal és szegély.
  box(g, '#f3ecf7', 0, 5, WALL - 0.4, 90, 14, 0.4, 0.02);
  for (let j = 0; j < 3; j++) for (let i = -10; i <= 10; i++) box(g, ['#ded3ee', '#d6cbea', '#e5dcf2'][(i * 5 + j * 3 + 60) % 3], (i + (j % 2) / 2) * 3.5, PULT + 2.3 + j * 3.1, WALL - 0.2, 3.32, 2.92, 0.3, 0.12);
  box(g, white, 0, PULT + 0.35, WALL + 0.1, 90, 0.7, 0.5, 0.2);
  // Tálca: világos fenék, fehér perem, kék csík. Hátul a kék dobogó.
  const X = HX + 0.55, Z = HZ + 0.55;
  box(g, '#e3f1f5', 0, -0.3, 0, 2 * X, 0.6, 2 * Z, 0.1);
  for (const s of [-1, 1]) {
    box(g, white, s * (X + 0.2), 0.02, 0, 0.95, 1.5, 2 * Z + 1.3, 0.42);
    box(g, KEK, s * (X + 0.7), -0.25, 0, 0.12, 0.34, 2 * Z - 0.6, 0.05);
  }
  box(g, white, 0, 0.02, Z + 0.2, 2 * X + 1.35, 1.5, 0.95, 0.42); box(g, white, 0, 0.02, -Z - 0.2, 2 * X + 1.35, 1.3, 0.95, 0.42);
  box(g, KEK, 0, STAGE - 0.75, -Z - 2.5, 2 * X + 1.2, 1.4, 4, 0.3); box(g, '#c9e4f2', 0, STAGE - 0.08, -Z - 2.5, 2 * X + 0.4, 0.14, 3.4, 0.06);
  // Halvány rács a fenéken: mélységet ad, de nem vonja el a szemet.
  for (let x = -12; x <= 12; x += 3) put(g, box(g, '#d2e6ed', x, 0.012, 0, 0.07, 0.012, 2 * HZ, 0.005), x, 0.004, 0);
  for (let z = -6; z <= 6; z += 3) put(g, box(g, '#d2e6ed', 0, 0.012, z, 2 * HX, 0.012, 0.07, 0.005), 0, 0.004, z);
  // Etetőtálak és üvegek a pult két szélén, a játéktéren kívül.
  const jar = (x: number, z: number, r: number, h: number, lid: string, fill: string) => {
    glass.push(forgas([[0, 0.02], [r * 0.9, 0.02], [r, 0.2], [r, h - 0.5], [r * 0.82, h - 0.1], [r * 0.82, h]], 30).translate(x, PULT, z));
    oszlop(g, fill, x, PULT + h * 0.3, z, r * 0.9, h * 0.55); oszlop(g, lid, x, PULT + h + 0.2, z, r * 0.95, 0.5);
  };
  jar(-16.6, -10.6, 1.4, 3.6, '#f3c3ae', '#cfe8d4'); jar(-19.8, -10.2, 1.5, 2.9, KEK, '#f5e3b5'); jar(16.8, -10.6, 1.45, 3.3, '#cfc6ea', '#f3d3df'); jar(20.2, -10.4, 1.4, 4, '#f3c3ae', '#cfe3f3');
  for (const [x, z, c] of [[-17.3, 1.5, '#cfc6ea'], [17.4, 4.2, '#f3c3ae']] as const) {
    oszlop(g, c, x, PULT + 0.35, z, 1.9, 0.7); oszlop(g, white, x, PULT + 0.68, z, 1.65, 0.12);
    for (let i = 0; i < 9; i++) oval(g, i % 2 ? '#d9b58c' : '#c99e72', x + 1.1 * Math.cos(i * 2.4) * Math.sqrt(i / 9), PULT + 0.85, z + 1.1 * Math.sin(i * 2.4) * Math.sqrt(i / 9), 0.34, 0.28, 0.3);
  }
  // Szemgolyólabda és radír a sarkokban.
  oval(g, '#fbf8f4', 17.2, PULT + 1, -3.4, 1); oval(g, KEK, 16.95, PULT + 1.45, -2.65, 0.52, 0.52, 0.3); oval(g, ink, 16.9, PULT + 1.58, -2.42, 0.27, 0.27, 0.18);
  box(g, '#f3c3ae', -17.2, PULT + 0.45, 6.2, 2.4, 0.9, 1.3, 0.25).rotation.y = 0.5; box(g, white, -18.1, PULT + 0.46, 6.7, 0.9, 0.92, 1.32, 0.25).rotation.y = 0.5;
  // Tábla a tálca elején.
  box(g, ink, 0, 0.1, Z + 0.68, 6.7, 1.24, 0.16, 0.14); box(g, white, 0, 0.1, Z + 0.72, 6.5, 1.06, 0.16, 0.12);
  for (const s of [-1, 1]) cap(g, '#aebfcb', s * 2.95, 0.1, Z + 0.82, 0.1, 0.06);
  const still = egyesit(g); still.castShadow = false; root.add(still, uveg(mergeGeometries(glass), 1, '#cfe8f5'));
  const word = await lettering('SIMOGATÓ', 1, ink); put(root, word, 0, 0.09, Z + 0.83);
  root.add(shadowCatcher(2 * HX, 2 * HZ, 0, 0.01, 0, 0.16));
}
