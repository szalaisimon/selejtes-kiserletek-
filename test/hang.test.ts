import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EVENT_SOUNDS, FX_SOUNDS, pair, PAIRS, sample, Sound, SOUNDS, Voices } from '../src/display/sound.ts';
import { loudness, RATE } from '../src/display/synth.ts';
import { TRACKS } from '../src/display/zene.ts';
import { EFFECTS } from '../src/shared/protocol.ts';

const peak = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('mindkét helyi zenefájl bekerült a játékba', async () => {
  const { stat } = await import('node:fs/promises');
  for (const id of TRACKS) assert.ok((await stat('public/zene/' + id + '.mp3')).size > 100000);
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
    const started: { at: number; offset: number; loop: boolean; length: number; stopped?: number }[] = [];
    const params: { value: number }[] = [];
    const param = () => ({ value: 1, setTargetAtTime(value: number) { this.value = value; } });
    const node = () => ({ gain: param(), pan: param(), connect: (o: unknown) => o });
    const source = () => {
      const s = { ...node(), playbackRate: param(), buffer: null as unknown as { length: number }, loop: false, me: null as null | (typeof started)[number],
        start(at: number, offset = 0) { started.push(s.me = { at, offset, loop: s.loop, length: s.buffer.length }); }, stop(at: number) { s.me!.stopped = at; } };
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
