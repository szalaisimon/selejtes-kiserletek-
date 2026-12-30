import type { CsataState } from '../minigames/csata/state.ts';

/** A nagy csata zenéje. A fájlokat az `art/zene/csata.py` számolja. Az első három réteg egyforma hosszú, és egyszerre indul. */
export const CSATA_RETEGEK = ['mely', 'kurt', 'kar', 'sugar', 'diadal'] as const;
type Reteg = (typeof CSATA_RETEGEK)[number];
/** Mp. A fájlok elején `ELO` ráhagyás van: ott a ciklus vége szól, így az ismétlés varrata nem hallatszik. */
const ELO = 0.25, KOR: Partial<Record<Reteg, number>> = { mely: 64 * 60 / 132, kurt: 64 * 60 / 132, kar: 64 * 60 / 132, sugar: 32 * 60 / 160 };
/** Teljes hangerőnél ennyi: az akciózenénél valamivel erősebb, a jelzéseknek marad hely. */
const ALAP = 0.16;
/** A felvonás utolsó ennyi mp-ében már beúszik a következő réteg. */
const HAJRA = 8;
/** A robbanás után ennyi mp csend, aztán a diadal. */
export const CSEND = 2.4;

export type CsataHelyzet = Pick<CsataState, 'fel' | 'sz' | 't' | 'left'>;

/** Melyik réteg milyen erős. Csak az állapotból számol, ezért újratöltés után is jó helyről megy tovább. */
export function csataKeveres({ fel, sz, t, left }: CsataHelyzet): Record<Reteg, number> {
  const k: Record<Reteg, number> = { mely: 0, kurt: 0, kar: 0, sugar: 0, diadal: 0 };
  if (sz === 'sugar') k.sugar = 0.95 + 0.4 * Math.min(1, t / Math.max(1, t + left));
  else if (sz === 'robban' || sz === 'dij') k.diadal = sz === 'dij' || t >= CSEND ? 1.1 : 0;
  else {
    const hajra = sz === 'vege' || (sz === 'megy' && left < HAJRA) ? 0.5 : 0;
    k.mely = sz === 'vs' ? 0.85 : 1.1;
    k.kurt = sz === 'vs' ? 0 : fel > 1 ? 1.15 : hajra;
    k.kar = sz === 'vs' ? 0 : fel > 2 ? 1.25 : fel === 2 ? hajra : 0;
  }
  return k;
}

export class CsataZene {
  private readonly buffers = new Map<Reteg, AudioBuffer>();
  private readonly szol = new Map<Reteg, { source: AudioBufferSourceNode; gain: GainNode; cel: number }>();

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) {}

  async load(): Promise<void> {
    await Promise.all(CSATA_RETEGEK.map(async (id) => {
      try {
        const res = await fetch(`/zene/csata-${id}.mp3`);
        if (res.ok) this.buffers.set(id, await this.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch { /* Marad a hadidob és az akciózene. */ }
    }));
  }
  /** Fél zenekar nem szólal meg: vagy minden réteg megvan, vagy egyik sem kell. */
  get kesz(): boolean { return this.buffers.size === CSATA_RETEGEK.length; }

  /** Minden képkockában hívható. `null`: nincs csata, elhalkul. */
  szolj(h: CsataHelyzet | null, hangero: number): void {
    const k = h && this.kesz ? csataKeveres(h) : null, most = this.ctx.currentTime;
    for (const id of CSATA_RETEGEK) {
      let s = this.szol.get(id);
      const kell = k?.[id] ?? 0;
      // A három réteg a csata elején együtt indul, akkor is, ha némelyik még néma: így maradnak ütemben.
      const fut = !!k && (kell > 0 || (id !== 'sugar' && id !== 'diadal' && h!.sz !== 'sugar' && h!.sz !== 'robban' && h!.sz !== 'dij'));
      if (!fut) {
        if (s) { const le = h?.sz === 'robban' ? 0.03 : h ? 0.12 : 0.35; s.gain.gain.setTargetAtTime(0, most, le); s.source.stop(most + le * 6); this.szol.delete(id); }
        continue;
      }
      if (!s) {
        const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), kor = KOR[id];
        source.buffer = this.buffers.get(id)!; gain.gain.value = 0;
        if (kor) { source.loop = true; source.loopStart = ELO; source.loopEnd = ELO + kor; }
        source.connect(gain).connect(this.out);
        source.start(most, kor ? ELO : 0);
        this.szol.set(id, s = { source, gain, cel: 0 });
      }
      const cel = Math.round(kell * ALAP * hangero * 1000) / 1000;
      if (cel === s.cel) continue;
      // Ami most lép be, a robbanás és a sugár azonnal, a réteg két ütem alatt.
      s.gain.gain.setTargetAtTime(cel, most, s.cel === 0 && (id === 'sugar' || id === 'diadal') ? 0.02 : id === 'sugar' ? 0.2 : 0.6);
      s.cel = cel;
    }
  }
}
