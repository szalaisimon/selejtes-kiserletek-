import type { MatchInfo } from '../shared/protocol.ts';

export const TRACKS = ['labor', 'akcio'] as const;
type Track = (typeof TRACKS)[number];

/** Két helyi felvétel. Egyik sem kezdődik elölről minden rajtnál. */
export class Zene {
  level = 0;
  volume = 50;
  private active: Track | null = 'labor';
  private quiet = true;
  private lift = false;
  private readonly tracks = new Map<Track, { gain: GainNode; target: number }>();

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) {}

  /** Ha valamelyik felvétel hiányzik, a másik és az összes játékjelzés továbbra is működik. */
  async load(): Promise<void> {
    await Promise.all(TRACKS.map(async (id) => {
      try {
        const response = await fetch('/zene/' + id + '.mp3');
        if (!response.ok) return;
        const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
        const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
        gain.gain.value = 0;
        source.buffer = buffer; source.loop = true;
        source.connect(gain).connect(this.out);
        source.start(this.ctx.currentTime);
        this.tracks.set(id, { gain, target: 0 });
        this.mix();
      } catch { /* Zene nélkül is játszható. */ }
    }));
  }

  screen({ screen, mode }: MatchInfo): void {
    const game = screen === 'practice' || screen === 'countdown' || screen === 'play';
    this.lift = game && mode === 'lift';
    this.active = !game ? 'labor' : mode === 'defib' ? null : 'akcio';
    this.mix();
  }

  /** A zenét külön halkítjuk, az időzítéshez szükséges hangok maradnak. */
  setVolume(value: number): void { this.volume = value; this.mix(); }

  tension(value: number | null): void {
    this.quiet = value === null;
    this.level = value ?? 0;
    this.mix();
  }

  /** A liftben a csend maga is jel. Egyébként lassan keverünk, hangmagasság-váltás nélkül. */
  private mix(): void {
    const level = Math.round(this.level * 10) / 10;
    for (const [id, track] of this.tracks) {
      const target = this.quiet || id !== this.active ? 0 : this.volume / 100 * (id === 'labor' ? 0.44 : 0.48 + 0.14 * level);
      if (target === track.target) continue;
      track.target = target;
      track.gain.gain.setTargetAtTime(target, this.ctx.currentTime, this.lift ? 0.012 : !this.active || this.quiet ? 0.035 : 0.34);
    }
  }
}
