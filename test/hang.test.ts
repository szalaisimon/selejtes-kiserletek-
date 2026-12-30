import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EVENT_SOUNDS, FX_SOUNDS, pair, PAIRS, sample, Sound, SOUNDS, Voices } from '../src/display/sound.ts';
import { loudness, RATE } from '../src/display/synth.ts';
import { ALAPHANGOK, alaphang, type Hely } from '../src/display/alaphang.ts';
import { World } from '../src/server/world.ts';
import { CSATA_RETEGEK, csataKeveres } from '../src/display/csatazene.ts';
import { TRACKS } from '../src/display/zene.ts';
import { HANGOK } from '../src/shared/etelek.ts';
import { EFFECTS, PUKIK, type PukiHang } from '../src/shared/protocol.ts';
import { CROAK, LEAP } from '../src/minigames/beka/rules.ts';
import { UTEM } from '../src/minigames/puki/state.ts';

/** Hangkép: 30 sáv negyedoktávonként, 24 egyforma hosszú szeletben. A tempót így kiejti. */
function hangkep(d: Float32Array): number[][] {
  return Array.from({ length: 30 }, (_, b) => {
    const g = Math.tan(Math.PI * 110 * 2 ** (b / 5) / RATE), a1 = 1 / (1 + g * (g + 1 / 5)), sums = new Array<number>(24).fill(0);
    let s1 = 0, s2 = 0;
    d.forEach((x, i) => {
      const band = a1 * (s1 + g * (x - s2)), low = s2 + g * band;
      s1 = 2 * band - s1; s2 = 2 * low - s2;
      sums[Math.floor(i * 24 / d.length)] += band * band;
    });
    return sums.map((e) => Math.max(-6.5, Math.log10(e / d.length * 24 + 1e-12)));
  });
}
/** Két hangkép hasonlósága (-1..1), legfeljebb `tol` sávval eltolt magasság mellett a legjobb. */
function hasonlo(a: number[][], b: number[][], tol: number): number {
  let best = -1;
  for (let s = 0; s <= tol; s++) {
    const x = a.slice(0, 30 - s).flat(), y = b.slice(s).flat(), mx = x.reduce((p, v) => p + v, 0) / x.length, my = y.reduce((p, v) => p + v, 0) / y.length;
    let xy = 0, xx = 0, yy = 0;
    x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; });
    best = Math.max(best, xy / Math.sqrt(xx * yy));
  }
  return best;
}

const peak = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('mindkét helyi zenefájl bekerült a játékba', async () => {
  const { stat } = await import('node:fs/promises');
  for (const id of TRACKS) assert.ok((await stat('public/zene/' + id + '.mp3')).size > 100000);
});

describe('a nagy csata zenéje', () => {
  test('minden rétege megvan', async () => {
    const { stat } = await import('node:fs/promises');
    for (const id of CSATA_RETEGEK) assert.ok((await stat(`public/zene/csata-${id}.mp3`)).size > 60000, id);
  });
  test('felvonásonként erősödik, a robbanás alatt csend, utána diadal', () => {
    const k = (fel: 1 | 2 | 3, sz: 'megy' | 'sugar' | 'robban' | 'dij', t = 5, left = 20) => csataKeveres({ fel, sz, t, left }), szol = (r: Record<string, number>) => Object.keys(r).filter((id) => r[id] > 0).join();
    assert.equal(szol(k(1, 'megy')), 'mely'); assert.equal(szol(k(2, 'megy')), 'mely,kurt'); assert.equal(szol(k(3, 'megy')), 'mely,kurt,kar');
    assert.equal(szol(k(1, 'megy', 28, 4)), 'mely,kurt', 'a hajrában beúszik a következő');
    assert.equal(szol(k(3, 'sugar')), 'sugar'); assert.ok(k(3, 'sugar', 10, 1).sugar > k(3, 'sugar', 1, 10).sugar);
    assert.equal(szol(k(3, 'robban', 1)), ''); assert.equal(szol(k(3, 'robban', 3)), 'diadal'); assert.equal(szol(k(3, 'dij')), 'diadal');
  });
});

describe('hangok', () => {
  test('mind megvan, rövid, kerek és halk', () => {
    for (const e of EFFECTS) {
      const d = sample(e), rise = d.slice(0, 24);
      assert.ok(d.every(Number.isFinite) && d.length <= 2 * RATE, e);
      assert.ok(peak(d) < 0.45 && peak(rise) < peak(d) * 0.35, `${e}: túl éles`);
      assert.ok(Math.abs(loudness(d) - SOUNDS[e].level) < 0.1 && Math.abs(d.at(-1)!) < 0.002, e);
    }
  });
  test('az alaphang halk, hézagmentesen ismétlődik, és minden jelzésnél jóval csendesebb', () => {
    const legHalkabb = Math.min(...EFFECTS.map((e) => SOUNDS[e].level));
    for (const hely of Object.keys(ALAPHANGOK) as Hely[]) {
      const d = alaphang(hely);
      assert.ok(d.every(Number.isFinite) && d.length >= 6 * RATE && peak(d) < 0.06, hely);
      assert.ok(loudness(d) < legHalkabb - 7, hely);
      let lepes = 0;
      for (let i = 1; i < d.length; i++) lepes = Math.max(lepes, Math.abs(d[i] - d[i - 1]));
      assert.ok(Math.abs(d[0] - d.at(-1)!) < lepes, `${hely}: kattan az ismétlésnél`);
    }
    assert.equal(Object.keys(ALAPHANGOK).length, 2);
  });
  test('a béka, a gong és a villám a képpel egyszerre szól', () => {
    const meccs = (mode: string, mp: number, nez: (cue: string | undefined, s: any, slot: number) => void) => {
      const w = new World(14);
      w.setMode(mode);
      for (let j = 0; j < mp * 60 && !w.done; j++) for (const e of w.step(1 / 60)) nez(e.cue, w.extra(), e.slot);
    };
    let brekk = 0, gong = 0, dorges = 0;
    meccs('beka', 120, (cue, s) => { if (cue !== 'brekeg') return; brekk++; assert.ok([['show', CROAK.show], ['reveal', CROAK.reveal], ['reveal', LEAP.from + LEAP.fly + CROAK.head]].some(([f, t]) => s.phase === f && Math.abs(s.t - (t as number)) < 0.02)); });
    meccs('karate', 120, (cue, s) => { assert.notEqual(cue, 'ding'); if (cue !== 'gong') return; gong++; assert.ok(s.phase === 'count' || (s.phase === 'reveal' && Math.abs(s.t - 1.45) < 0.02)); });
    meccs('zuhanas', 200, (cue, s, slot) => { if (cue !== 'dorges') return; dorges++; assert.equal(slot, -1); assert.ok(s.szint.includes(3)); });
    assert.ok(brekk >= 10 && gong >= 3 && dorges >= 3, `${brekk} ${gong} ${dorges}`);
  });
  test('a hangpárok két különböző felvétele azonos szintre áll, a szélek csendesek', async () => {
    const { readFile } = await import('node:fs/promises');
    for (const effect of PAIRS) {
      const file = await readFile('public/hang/' + effect + '.wav');
      assert.equal(file.toString('ascii', 0, 4), 'RIFF');
      assert.equal(file.readUInt16LE(22), 1);
      assert.equal(file.readUInt32LE(24), RATE);
      assert.equal(file.readUInt16LE(34), 16);
      const start = file.indexOf('data') + 8;
      const data = Float32Array.from(new Int16Array(file.buffer, file.byteOffset + start, (file.length - start)/2), x => x/32768);
      const [a,b] = pair(effect, { getChannelData: () => data, sampleRate: RATE, length: data.length } as unknown as AudioBuffer);
      assert.equal(a.offset, 0); assert.equal(b.offset, a.duration);
      const half = data.length/2;
      assert.notDeepEqual(data.slice(0, half), data.slice(half));
      for (const take of [a,b]) {
        const pos = Math.round(take.offset*RATE), clip = data.slice(pos, pos+half).map(x => x*take.gain);
        assert.ok(peak(clip) <= .381 && peak(clip) > .02, effect);
        assert.ok(Math.abs(loudness(clip)-SOUNDS[effect].level) < 1, effect+' '+loudness(clip));
        assert.equal(clip[0], 0); assert.equal(clip.at(-1), 0);
      }
    }
  });
  test('a tizenkét puki messziről is más, Konor és Kolen pedig ugyanazt más hangon mondja', () => {
    const kep = Object.fromEntries(PUKIK.map((p) => [p, hangkep(sample(p))]));
    for (const s of ['konor', 'kolen'] as const) for (const a of HANGOK) for (const b of HANGOK) {
      if (a < b) assert.ok(hasonlo(kep[`${s}-${a}`], kep[`${s}-${b}`], 0) < 0.72, `${s}: ${a} és ${b} összetéveszthető`);
    }
    for (const a of HANGOK) {
      const jo = HANGOK.map((b) => hasonlo(kep[`konor-${a}`], kep[`kolen-${b}`], 8));
      assert.equal(HANGOK[jo.indexOf(Math.max(...jo))], a, `${a}: ${jo.map((x) => x.toFixed(2))}`);
      assert.ok(sample(`kolen-${a}`).length < sample(`konor-${a}`).length, 'Kolen a gyorsabb');
    }
    // A következő puki sosem vág bele az előzőbe.
    for (const p of PUKIK) assert.ok(sample(p).length / RATE < UTEM[p.startsWith('konor') ? 'konor' : 'kolen'], p);
  });
  test('a pukik szétváló, csattanva záruló légcsomagokból állnak, nem sima zümmögésből', () => {
    for (const p of PUKIK) {
      const d = sample(p);
      let ero = 0, csucs = 0, el = 0;
      d.forEach((x, i) => { ero += x * x; csucs += x ** 4; el += (x - (d[i - 1] ?? 0)) ** 2; });
      // Valódi felvételeken a csúcsosság 6 fölött van, a színkép pedig 1 kHz fölé is felér.
      assert.ok((csucs * d.length) / ero ** 2 > 6 && el / ero > 0.06, `${p}: ${((csucs * d.length) / ero ** 2).toFixed(1)}, ${(el / ero).toFixed(3)}`);
    }
  });
  test('a legtöbb esemény néma, és ugyanaz a hang nem szól sűrűn', () => {
    for (const e of ['land', 'dash', 'grab', 'throw'] as const) assert.equal(EVENT_SOUNDS[e], undefined);
    for (const key of Object.keys(FX_SOUNDS)) assert.ok(!key.endsWith('-warn'));
    const v = new Voices();
    assert.equal(v.allow('puff', 1), 1); assert.equal(v.allow('puff', 1.2), 0); assert.ok(v.allow('puff', 1.5) < 1);
    const crowd = new Voices();
    assert.equal(EFFECTS.filter((e) => crowd.allow(e, 5)).length, 1);
  });
});

describe('lejátszás', () => {
  /** Hangkártya helyett: feljegyzi, mi indult el és mi állt le. */
  async function fake(state = 'running') {
    const started: { at: number; offset: number; loop: boolean; length: number; rate: number; stopped?: number }[] = [];
    const params: { value: number }[] = [];
    const param = () => ({ value: 1, setTargetAtTime(value: number) { this.value = value; }, cancelScheduledValues() {} });
    const node = () => ({ gain: param(), pan: param(), connect: (o: unknown) => o });
    const source = () => {
      const s = { ...node(), playbackRate: param(), buffer: null as unknown as { length: number }, loop: false, me: null as null | (typeof started)[number],
        start(at: number, offset = 0) { started.push(s.me = { at, offset, loop: s.loop, length: s.buffer.length, rate: s.playbackRate.value }); }, stop(at: number) { s.me!.stopped = at; } };
      return s;
    };
    const ctx = {
      state, currentTime: 1, destination: node(), createGain: () => { const n = node(); params.push(n.gain); return n; }, decodeAudioData: async () => ({ length: 1200, sampleRate: RATE, getChannelData: () => new Float32Array(1200).fill(.15) }), createBiquadFilter: () => ({ ...node(), frequency: param() }), createStereoPanner: node, createWaveShaper: node, createBufferSource: source,
      createBuffer: (_: number, length: number) => { const d = new Float32Array(length); return { length, duration: length / RATE, getChannelData: () => d }; },
      resume: async () => { ctx.state = 'running'; }, suspend: async () => { ctx.state = 'suspended'; },
    };
    Object.assign(globalThis, { AudioContext: function () { return ctx; } });
    const sound = new Sound();
    const fetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => new Response(new Uint8Array(4));
      await sound.load();
    } finally { globalThis.fetch = fetch; }
    return { sound, ctx, started, music: () => params.slice(1, 3).map((p) => p.value), loops: () => started.filter((s) => s.loop && s.stopped === undefined), cues: () => started.filter((s) => !s.loop).length };
  }

  test('külön zene a táblán és játékban, a ritmus és a csend alatt néma, a jelzés megmarad', async () => {
    const { sound, music, loops, cues } = await fake();
    sound.tension(0);
    assert.equal(loops().length, 2);
    assert.ok(music()[0] > 0 && music()[1] === 0);
    sound.screen({ screen: 'play', mode: 'pres' } as never);
    assert.ok(music()[0] === 0 && music()[1] > 0);
    sound.tension(null); assert.deepEqual(music(), [0, 0]);
    sound.screen({ screen: 'play', mode: 'defib' } as never);
    sound.tension(1); assert.deepEqual(music(), [0, 0]);
    sound.screen({ screen: 'board' } as never);
    sound.cycleMusic(); sound.cycleMusic();
    assert.equal(sound.volume, 0); assert.deepEqual(music(), [0, 0]);
    sound.count('3'); assert.equal(cues(), 1);
    assert.equal(loops().length, 2);
  });
  test('csatában a rétegek együtt indulnak, a többi zene hallgat, utána visszatér; levett zenénél a hadidob szól', async () => {
    const { sound, ctx, music, loops, cues } = await fake(), c = (fel: number, sz: string, t = 5) => ({ fel, sz, t, left: 20, ora: ctx.currentTime }) as never;
    await new Promise((r) => setTimeout(r, 5));
    sound.tension(0); sound.screen({ screen: 'play', mode: 'csata' } as never);
    sound.csata(c(1, 'megy'));
    assert.deepEqual(music(), [0, 0]); assert.equal(loops().length, 2 + 3); assert.equal(cues(), 0, 'a zene mellett nincs hadidob');
    sound.csata(c(3, 'megy')); assert.equal(loops().length, 2 + 3);
    sound.csata(c(3, 'sugar')); assert.equal(loops().length, 2 + 1);
    sound.csata(c(3, 'robban', 1)); assert.equal(loops().length, 2); assert.deepEqual(music(), [0, 0]);
    sound.csata(c(3, 'robban', 3)); assert.equal(cues(), 1, 'a diadal egyszer szól'); sound.csata(c(3, 'dij')); assert.equal(cues(), 1);
    sound.csata(null); sound.screen({ screen: 'results', mode: 'csata' } as never); assert.ok(music()[0] > 0);
    sound.cycleMusic(); sound.cycleMusic(); assert.equal(sound.volume, 0);
    const elott = cues(); for (let i = 0; i < 40; i++) { ctx.currentTime += 0.1; sound.csata(c(1, 'megy')); } assert.ok(cues() > elott + 4);
  });
  test('kattintás előtt és némítva csend van, utána szól; a `cue` felülírja a szokásos hangot', async () => {
    const { sound, ctx, loops, cues } = await fake('suspended');
    const land = () => { ctx.currentTime += 2; sound.world([{ type: 'land', slot: 0, cue: 'puff' }], []); };
    sound.tension(0); land();
    assert.ok(sound.locked); assert.equal(cues(), 0); assert.equal(ctx.state, 'suspended');
    sound.unlock(); sound.tension(0); land();
    assert.ok(!sound.locked); assert.equal(loops().length, TRACKS.length); assert.equal(cues(), 1);
    sound.world([{ type: 'land', slot: 0 }], []); assert.equal(cues(), 1);
    sound.toggle(); land(); assert.ok(sound.muted); assert.equal(cues(), 1);
    sound.toggle(); land(); assert.equal(cues(), 2);
  });
  test('alaphang csak a két helyen szól, és váltáskor, váróban, csendben, elnémult szervernél azonnal megáll', async () => {
    const { sound, ctx, loops, started, cues } = await fake(), n = TRACKS.length;
    const kep = (screen: string, mode = '') => { sound.screen({ screen, mode } as never); sound.tension(0.4); };
    for (const mode of ['defib', 'lift', 'puki', 'pres', 'karate', 'zuhanas']) { kep('play', mode); assert.equal(loops().length, n, mode); }
    for (const mode of Object.keys(ALAPHANGOK)) for (const utana of ['lobby', 'results', 'board', 'final']) {
      kep('practice', mode); assert.equal(loops().length, n + 1);
      const en = started.at(-1)!;
      kep('countdown', mode); kep('play', mode); sound.tension(0.9);
      assert.equal(started.at(-1), en, 'a rajtnál nem kezdődik elölről');
      sound.screen({ screen: utana, mode } as never);
      assert.ok(en.stopped! - ctx.currentTime > 0.02 && en.stopped! - ctx.currentTime <= 0.1, utana);
      sound.tension(0); assert.equal(loops().length, n);
    }
    kep('play', 'kerek'); assert.equal(loops().length, n + 1);
    kep('play', 'defib'); assert.equal(loops().length, n);
    kep('play', 'beka'); sound.tension(null); assert.equal(loops().length, n, 'a csend csend');
    // A célba érés csak a morajt emeli, külön hang nem indul tőle, és a jelzést sem nyeli el.
    kep('play', 'kerek');
    const had = cues();
    sound.world([{ type: 'deliver', slot: 1 }], []); assert.equal(cues(), had);
    sound.world([{ type: 'deliver', slot: 2 }, { type: 'cue', slot: -1, cue: 'csipp' }], []); assert.equal(cues(), had + 1);
  });
  test('némítva és kattintás előtt nem indul alaphang, utána igen', async () => {
    const { sound, loops } = await fake('suspended'), kezd = loops().length;
    sound.screen({ screen: 'play', mode: 'beka' } as never);
    sound.tension(0.2); sound.world([{ type: 'deliver', slot: 0 }], []); assert.equal(loops().length, kezd);
    sound.unlock(); sound.tension(0.2); assert.equal(loops().length, kezd + 1);
    sound.toggle(); sound.screen({ screen: 'play', mode: 'kerek' } as never); sound.tension(0.2);
    assert.equal(loops().length, kezd, 'némán váltva nem marad bent a régi');
    sound.toggle(); sound.tension(0.2); assert.equal(loops().length, kezd + 1);
  });
  test('a pukik a sűrű próbakörben is hiánytalanul, mindig ugyanúgy szólnak, és a pontjelzést sem nyelik el', async () => {
    const { sound, ctx, started, cues } = await fake(), fart = (cue: PukiHang) => ({ type: 'cue' as const, slot: -1, cue });
    for (const screen of ['practice', 'play']) {
      sound.screen({ screen, mode: 'puki' } as never);
      const had = started.length;
      for (const p of PUKIK) { ctx.currentTime += 0.02; sound.world([fart(p)], []); sound.world([fart(p)], []); }
      sound.world([fart('konor-nyikk'), fart('kolen-lufi'), { type: 'score', slot: 2, points: 3, cue: 'pont' }], []);
      const mine = started.slice(had);
      assert.equal(mine.length, 2 * PUKIK.length + 3, 'egy sem maradt ki');
      PUKIK.forEach((p, i) => { for (const s of mine.slice(2 * i, 2 * i + 2)) assert.ok(s.rate === 1 && s.length === sample(p).length && s.offset === 0, p); });
    }
    sound.toggle(); const n = cues(); sound.world([fart('konor-nyulos')], []); assert.equal(cues(), n, 'némítva csend');
  });
  test('Gumikarban hat játékos fogásai is csendesek, csak a bomba és az arany szól', async () => {
    const { sound, cues, ctx } = await fake();
    const score = (slot: number, points: number) => ({ slot, type: 'score' as const, points });
    sound.screen({ screen: 'practice', mode: 'gumikar' } as never);
    sound.world([score(0, -4), score(1, 9)], []);
    sound.screen({ screen: 'play', mode: 'gumikar' } as never);
    for (let i=0; i<6; i++) {
      ctx.currentTime += .85;
      sound.world([{ slot: i, type: 'throw' }, { slot: i, type: 'grab' }, score(i, [1,3,5][i%3])], []);
    }
    assert.equal(cues(), 0);
    sound.world([score(0, -4), score(2, -4)], []);
    ctx.currentTime += 1;
    sound.world([score(1, -4)], []);
    assert.equal(cues(), 1);
    sound.world([score(3, 9)], []);
    assert.equal(cues(), 2);
  });
  test('a hangerők függetlenek, az effektek váltakoznak és nincs dupla pontjelzés', async () => {
    const { sound, started, music, ctx, cues } = await fake();
    sound.tension(.8);
    const before = music();
    sound.cycleEffects(); sound.cycleEffects();
    assert.equal(sound.effectVolume, 0);
    sound.count('3'); assert.equal(cues(), 0);
    assert.deepEqual(music(), before);
    sound.cycleEffects();
    assert.equal(sound.effectVolume, 100);
    for (let i=0; i<2; i++) {
      ctx.currentTime += 1;
      sound.world([{ type: 'jump', slot: 1 }, { type: 'score', points: 6, slot: 0 }], []);
    }
    assert.equal(cues(), 2);
    assert.notEqual(started.at(-1)?.offset, started.at(-2)?.offset);
    sound.world([{ type: 'cue', cue: 'dobb', slot: -1 }], []);
    assert.equal(cues(), 3);
    assert.equal(started.at(-1)?.at, ctx.currentTime);
  });
  test('hangkártya nélkül is játszható', async () => {
    Object.assign(globalThis, { AudioContext: function () { throw new Error('nincs'); } });
    const sound = new Sound();
    const fetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => new Response(new Uint8Array(4));
      await sound.load();
    } finally { globalThis.fetch = fetch; }
    sound.tension(1); sound.screen({ screen: 'countdown' } as never); sound.count('3'); sound.world([{ type: 'fell', slot: 0 }], []); sound.unlock();
    assert.ok(!sound.locked);
  });
});
