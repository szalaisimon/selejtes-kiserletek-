import type { MatchInfo } from '../shared/protocol.ts';
import { CsataZene, type CsataHelyzet } from './csatazene.ts';

export const TRACKS = ['labor', 'akcio'] as const;
type Track = (typeof TRACKS)[number];

/** Két helyi felvétel, egyik sem kezdődik elölről minden rajtnál. A nagy csatának saját zenéje van (`csatazene.ts`). */
export class Zene {
  private level = 0;
  private calm = false;
  volume = 50;
  private active: Track | null = 'labor';
  private quiet = true;
  private lift = false;
  private readonly tracks = new Map<Track, { gain: GainNode; target: number }>();

  private readonly harc: CsataZene;
  private helyzet: CsataHelyzet | null = null;

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) { this.harc = new CsataZene(ctx, out); }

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
        // A zene magasait finoman visszavesszük, így a játékjeleknek marad hely.
        const shelf = this.ctx.createBiquadFilter();
        shelf.type = 'highshelf';
        shelf.frequency.value = 3400;
        shelf.gain.value = id === 'akcio' ? -3 : -2;
        source.connect(shelf).connect(gain).connect(this.out);
        source.start(this.ctx.currentTime);
        this.tracks.set(id, { gain, target: 0 });
        this.mix();
      } catch { /* Zene nélkül is játszható. */ }
    }));
    // A csatáig bőven van idő: a betöltésre nem kell várni.
    void this.harc.load();
  }

  screen({ screen, mode }: MatchInfo): void {
    const game = screen === 'practice' || screen === 'countdown' || screen === 'play';
    this.lift = game && mode === 'lift';
    this.calm = screen === 'practice' || (game && mode === 'gumikar');
    this.active = game && mode === 'defib' ? null : !game || this.calm || (mode === 'csata' && screen === 'countdown') ? 'labor' : 'akcio';
    this.mix();
  }

  /** A nagy csata állása minden képkockában, `null`: nincs csata. Igaz, ha a zenéje szól, tehát a hadidob nem kell. */
  csata(h: CsataHelyzet | null): boolean {
    const elobb = !!this.helyzet;
    this.helyzet = this.harc.kesz ? h : null;
    this.harc.szolj(this.quiet ? null : this.helyzet, this.volume / 100);
    if (elobb !== !!this.helyzet) this.mix();
    return !!this.helyzet && this.volume > 0;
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
      const bed = this.calm ? .29 : id === 'labor' ? .34 : .35 + .045 * level;
      const target = this.quiet || this.helyzet || id !== this.active ? 0 : this.volume / 100 * bed;
      if (target === track.target) continue;
      track.target = target;
      const fade = !this.volume || !this.active || this.quiet ? (this.lift ? .012 : .035) : target === 0 ? .25 : .52;
      track.gain.gain.setTargetAtTime(target, this.ctx.currentTime, fade);
    }
  }
}
