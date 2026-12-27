import { Rng } from '../game/rng.ts';

/** Meleg, tompa hangokhoz ennyi bőven elég, és feleannyi memória és számolás, mint a szokásos 48000. */
export const RATE = 24000;
const TAU = Math.PI * 2;
export type Clip = Float32Array<ArrayBuffer>;
export const clip = (seconds: number): Clip => new Float32Array(Math.round(seconds * RATE));

/** 'C4', 'Eb3', 'F#2' -> félhangok száma (C4 = 60). */
export function midi(note: string): number {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(note)!;
  return 12 * (Number(octave) + 1) + [9, 11, 0, 2, 4, 5, 7][letter.charCodeAt(0) - 65] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
}
export const hz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** Lágy indulás: ettől kerek a hang, és nem kattan. */
const soft = (i: number, samples: number): number => (i >= samples ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * i) / samples));
/** A végét elsimítja. */
export function close(d: Clip, seconds = 0.03): Clip {
  const n = Math.min(d.length, Math.round(seconds * RATE));
  for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
  return d;
}

/** Megütött test: külön lecsengő, tiszta rezgések. */
export function modes(d: Clip, parts: readonly (readonly [hz: number, power: number, decay: number])[], attack = 0.003, at = 0): Clip {
  const start = Math.round(at * RATE), rise = attack * RATE;
  for (const [f, power, decay] of parts) {
    if (f > RATE * 0.4) continue;
    const turn = (TAU * f) / RATE, keep = Math.exp(-1 / (decay * RATE)), a = 2 * keep * Math.cos(turn), b = keep * keep;
    const n = Math.min(Math.round(decay * 7 * RATE), d.length - start);
    for (let i = 1, y2 = 0, y1 = Math.sin(turn) * keep * power; i < n; i++) { d[start + i] += y1 * soft(i, rise); const y = a * y1 - b * y2; y2 = y1; y1 = y; }
  }
  return d;
}

/** Szűrt zaj, időben változó közepű sávban. Az `env` és az `f` a kezdet óta eltelt mp-ből számol. */
export function breath(d: Clip, rng: Rng, len: number, f: (t: number) => number, q: number, env: (t: number) => number, at = 0): Clip {
  const start = Math.round(at * RATE), n = Math.min(Math.round(len * RATE), d.length - start);
  let s1 = 0, s2 = 0, g = 0, a1 = 0, level = 0, step = 0, even = 0;
  for (let i = 0; i < n; i++) {
    if (i % 16 === 0) {
      const now = f(i / RATE), next = env((i + 16) / RATE);
      g = Math.tan((Math.PI * now) / RATE); a1 = 1 / (1 + g * (g + 1 / q));
      even = Math.sqrt(RATE / Math.PI / now / q);
      step = (next - level) / 16;
    }
    const band = a1 * (s1 + g * (rng.range(-1, 1) - s2)), low = s2 + g * band;
    s1 = 2 * band - s1; s2 = 2 * low - s2;
    d[start + i] += band * even * level;
    level += step;
  }
  return d;
}

/** Tiszta hang csúszó magassággal. A `warm` felhangokat ad hozzá. */
export function tone(d: Clip, len: number, f: (t: number) => number, env: (t: number) => number, warm = 0, at = 0): Clip {
  const start = Math.round(at * RATE), n = Math.min(Math.round(len * RATE), d.length - start), scale = warm ? 1 / Math.tanh(warm) : 1;
  for (let i = 0, phase = 0, level = 0, step = 0, turn = 0; i < n; i++) {
    if (i % 16 === 0) { turn = (TAU * f(i / RATE)) / RATE; step = (env((i + 16) / RATE) - level) / 16; }
    phase += turn;
    d[start + i] += level * (warm ? scale * Math.tanh(warm * Math.sin(phase)) : Math.sin(phase));
    level += step;
  }
  return d;
}

/** Rövid, kerek burok: `rise` alatt felfut, aztán lecseng. */
export const bump = (rise: number, decay: number) => (t: number) => soft(t, rise) * Math.exp(-Math.max(0, t - rise) / decay);

/** Rezonancia: ennyire erősít az `at` körül. */
const peak = (f: number, at: number, width: number) => 1 / (1 + ((f - at) / width) ** 2);

// --- Hangszerek ---

/** Nagybőgő, ujjal pengetve. Az alaphangot a laptop nem adja vissza, ezért a 2-5. felhang viszi a dallamot. */
export function bass(note: number, rng: Rng, seconds = 0.95): Clip {
  const f = hz(note), parts = Array.from({ length: 9 }, (_, i) => {
    const n = i + 1;
    return [f * n * (1 + 0.00012 * n * n), 0.6 * (Math.abs(Math.sin(n * Math.PI * 0.17)) / n) * (0.5 + 1.9 * peak(f * n, 380, 230)) * rng.range(0.85, 1.1), 0.42 / (1 + 0.32 * i)] as const;
  });
  const d = modes(clip(seconds), parts, 0.006);
  return close(breath(d, rng, 0.05, () => 230, 0.9, (t) => 0.22 * bump(0.004, 0.012)(t)), 0.08);
}

/** Pizzicato vonós: Karplus-Strong húr. A húr alakja rögzített, csak egy kis része véletlen, így minden hang egyformán szól. */
export function pizz(note: number, rng: Rng, ring = 0.5, seconds = 0.6): Clip {
  const f = hz(note), d = clip(seconds), a = 0.12;
  // A hurok szűrőjének késését levonjuk, a tört mintát egy átengedő szűrő adja: így pontosan hangolt.
  const w = (TAU * f) / RATE, lag = Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
  const total = RATE / f - lag, size = Math.floor(total - 0.3), rest = total - size, c = (1 - rest) / (1 + rest);
  const string = new Float32Array(size), pluck = 0.13 * size, loss = 10 ** (-3 / (f * ring));
  let mean = 0;
  for (let i = 0; i < size; i++) mean += string[i] = (i < pluck ? i / pluck : (size - i) / (size - pluck)) + rng.range(-0.09, 0.09);
  for (let i = 0; i < size; i++) string[i] -= mean / size;
  let p = 0, dull = 0, x1 = 0, y1 = 0, smooth = 0, s1 = 0, s2 = 0;
  // A hangszer teste 520 Hz körül zeng.
  const g = Math.tan((Math.PI * 520) / RATE), a1 = 1 / (1 + g * (g + 0.8));
  for (let i = 0; i < d.length; i++) {
    const out = string[p];
    dull += (out - dull) * (1 - a);
    y1 = c * dull * loss + x1 - c * y1; x1 = dull * loss;
    string[p] = y1;
    p = p + 1 === size ? 0 : p + 1;
    smooth += (out - smooth) * 0.75;
    const band = a1 * (s1 + g * (smooth - s2)), low = s2 + g * band;
    s1 = 2 * band - s1; s2 = 2 * low - s2;
    d[i] = (1.5 * smooth + 1.6 * band) * soft(i, 60);
  }
  return close(d, 0.1);
}

/** Marimba puha verővel: a rúd második módusa két oktávval van az alaphang fölött. */
export function marimba(note: number, rng: Rng, seconds = 0.8): Clip {
  const f = hz(note), ring = 0.2 * (262 / f) ** 0.55;
  const d = modes(clip(seconds), [
    // A rúd és a cső alig más hangon szól: ettől él a lecsengés.
    [f, 0.75, ring], [f * 1.0021, 0.3, ring * 1.4], [f * 4, 0.3 * rng.range(0.85, 1.15), ring * 0.4], [f * 9.9, 0.06, ring * 0.14], [860, 0.16, 0.009],
  ], 0.0025);
  return close(breath(d, rng, 0.03, () => 420, 0.8, (t) => 0.14 * bump(0.003, 0.006)(t)), 0.1);
}

/** Egy periódus, a felhangok erejét a hangszer rezonanciái adják. */
function wave(f: number, power: (hz: number, n: number) => number): Float32Array {
  const table = new Float32Array(1025);
  let sum = 0;
  for (let n = 1; n * f < 3600; n++) {
    const p = power(n * f, n);
    sum += p * p;
    for (let i = 0; i < 1025; i++) table[i] += p * Math.sin((TAU * n * i) / 1024 + n * n * 0.7);
  }
  return table.map((x) => x / Math.sqrt(sum));
}
const WAVES = new Map<string, [dark: Float32Array, bright: Float32Array]>();
const reeds = {
  /** Fagott: a 480 Hz körüli rezonancia adja az orrhangját. */
  fagott: (bright: number) => (f: number) => (peak(f, 480, 190) + bright * 0.5 * peak(f, 1150, 260) + 0.16) / (1 + (f / (700 + 900 * bright)) ** 2),
  /** Klarinét: mélyben csak a páratlan felhangok szólnak. */
  klarinet: (bright: number) => (f: number, n: number) => (n % 2 ? 1 : 0.1) / n ** (1.6 - 0.5 * bright) / (1 + (f / 1700) ** 2),
};
export function reed(kind: keyof typeof reeds, note: number, rng: Rng, len: number): Clip {
  const f = hz(note), d = clip(len + 0.12), key = kind + note;
  let tables = WAVES.get(key);
  if (!tables) WAVES.set(key, tables = [wave(f, reeds[kind](0)), wave(f, reeds[kind](1))]);
  const [dark, bright] = tables, shake = rng.range(0, TAU);
  let phase = rng.range(0, 1024), turn = 0, level = 0, mix = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / RATE;
    if (i % 16 === 0) {
      // Kicsit alulról csúszik rá, aztán éppen csak remeg.
      const cents = -28 * Math.exp(-t / 0.018) + 7 * Math.min(1, t / 0.3) * Math.sin(TAU * 5.1 * t + shake);
      turn = (1024 * f * 2 ** (cents / 1200)) / RATE;
      level = soft(t, 0.022) * (0.72 + 0.28 * Math.exp(-t / 0.12)) * (t < len ? 1 : Math.exp(-(t - len) / 0.028));
      mix = level * level;
    }
    phase = (phase + turn) % 1024;
    const k = Math.floor(phase), r = phase - k;
    d[i] = level * ((dark[k] + (dark[k + 1] - dark[k]) * r) * (1 - mix) + (bright[k] + (bright[k + 1] - bright[k]) * r) * mix);
  }
  return close(d);
}

/** Ujjcsettintés, közelről, de puhán. */
export function snap(rng: Rng): Clip {
  const d = clip(0.16), tune = rng.range(0.96, 1.05);
  for (const [at, power] of [[0, 0.35], [0.011, 1]]) {
    breath(d, rng, 0.12, () => 1250 * tune, 3, (t) => power * bump(0.0025, 0.017)(t), at);
    breath(d, rng, 0.1, () => 640 * tune, 2.2, (t) => 0.6 * power * bump(0.0025, 0.013)(t), at);
  }
  return close(d);
}

/** Filces lábdob. */
export function kick(rng: Rng): Clip {
  const d = tone(clip(0.35), 0.3, (t) => 66 + 110 * Math.exp(-t / 0.024), bump(0.005, 0.06), 1.6);
  return close(modes(d, [[205 * rng.range(0.98, 1.02), 0.9, 0.042], [345, 0.3, 0.02]], 0.005));
}

/** Közös kis terem és enyhe szalagtelítés: négy tompa visszhang, egy szétszóró, a végén kerekebb csúcsok.
 *  A `loop` végének lecsengése az elejére kerül, így az ismétlés hézagmentes. Szakaszonként enged levegőt a böngészőnek. */
export function* room(d: Float32Array, amount: number, loop: boolean, gain: number): Generator<void> {
  const a = new Float32Array(743), b = new Float32Array(877), c = new Float32Array(991), e = new Float32Array(1123), spread = new Float32Array(241);
  const places = [0, 0, 0, 0, 0], dulls = new Float64Array(4);
  const run = (from: number, to: number, write: boolean) => {
    // Helyi változókkal jóval gyorsabb, mint a külsőkkel.
    let [pa, pb, pc, pe, q] = places, [da, db, dc, de] = dulls;
    for (let i = from; i < to; i++) {
      const x = d[i], oa = a[pa], ob = b[pb], oc = c[pc], oe = e[pe];
      da += (oa - da) * 0.4; db += (ob - db) * 0.4; dc += (oc - dc) * 0.4; de += (oe - de) * 0.4;
      a[pa] = x + da * 0.66; b[pb] = x + db * 0.66; c[pc] = x + dc * 0.66; e[pe] = x + de * 0.66;
      if (++pa === 743) pa = 0;
      if (++pb === 877) pb = 0;
      if (++pc === 991) pc = 0;
      if (++pe === 1123) pe = 0;
      const old = spread[q], y = (oa + ob + oc + oe) * 0.25 - 0.5 * old;
      spread[q] = y;
      if (++q === 241) q = 0;
      if (!write) continue;
      // tanh közelítése, sokkal olcsóbban.
      const v = x + amount * (old + 0.5 * y), v2 = v * v;
      d[i] = (gain * v * (108 + v2)) / (108 + 9 * v2);
    }
    places.splice(0, 5, pa, pb, pc, pe, q); dulls.set([da, db, dc, de]);
  };
  if (loop) run(d.length - Math.round(0.7 * RATE), d.length, false);
  for (let i = 0; i < d.length; i += 30000) { yield; run(i, Math.min(d.length, i + 30000), true); }
}

/** 0,6-ig változatlan, fölötte puhán a 0,92-höz simul: sosem reccsen. */
export function squeeze(x: number): number {
  const a = Math.abs(x);
  return a <= 0.6 ? x : Math.sign(x) * (0.6 + 0.32 * Math.tanh((a - 0.6) / 0.32));
}

/** A leghangosabb tizedmásodperc ereje dB-ben, 150 Hz alatt levágva, mert azt a laptop hangszórója nem adja vissza. */
export function loudness(d: Float32Array, rate = RATE): number {
  const step = Math.round(0.02 * rate), c = Math.exp((-TAU * 150) / rate), sums = new Float64Array(Math.ceil(d.length / step) + 4);
  for (let i = 0, x1 = 0, y1 = 0, y2 = 0; i < d.length; i++) {
    const before = y1;
    y1 = d[i] - x1 + c * y1; x1 = d[i]; y2 = y1 - before + c * y2;
    sums[Math.floor(i / step)] += y2 * y2;
  }
  let best = 1e-12;
  for (let i = 0; i + 4 < sums.length; i++) best = Math.max(best, (sums[i] + sums[i + 1] + sums[i + 2] + sums[i + 3] + sums[i + 4]) / (5 * step));
  return 10 * Math.log10(best);
}
