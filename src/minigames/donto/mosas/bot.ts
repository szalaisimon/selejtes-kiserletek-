import { hiba, lassu } from '../../kozos.ts';
import type { Arena } from '../../rules.ts';
import type { Ugyesseg } from '../bot.ts';
import { DEREK, FUT, koz, kul, LABDA, lejto, R, SZAPPAN, UGRAS, NEHEZ, ZOKNI, TASAK_H, szog, type MosasState } from './state.ts';

/** Amit egy játékosról a képen is látni. */
export interface Test {
  i: number; x: number; y: number;
  /** A szöge a falon, a szögsebessége, a talpa magassága a faltól, és hogy milyen gyorsan emelkedik. */ th: number; om: number; h: number; v: number;
  ved: number; tolt: number;
}
/** Ennyi idő alatt ér az ugrása tetejére. */
const CSUCS = UGRAS / NEHEZ;

/** Egy bot figyelme. Azt látja, amit a kijelzőn egy ember is, és minden új tárgyat csak a reakcióideje után vesz észre. */
export class MosasBot {
  private ido = 0;
  /** Tárgyanként: mikor vette észre, és ennél az érkezésnél mennyivel téveszt. */
  private latta = new Map<string, { mikor: number; csuszas: number }>();
  /** Merre és milyen gyorsan forog a dob: ezt is késve fogja fel, ezért szalad túl az irányváltáskor. */
  private w = 0;
  /** Mennyivel áll odébb a helyénél, és mikor gondolja újra. */
  private hely = 0;
  private ujra = 0;
  /** Mikor szállt utoljára a saját szappana. */
  private dobta = -9;
  constructor(private readonly arena: Arena, private readonly slot: number, private readonly u: Ugyesseg, private readonly bantas: boolean) {}

  step(s: MosasState, p: Test, tarsak: readonly Test[], dt: number, nyom: (a: 'jump' | 'tap') => void): void {
    const { arena, slot, u } = this, { rng } = arena, lass = lassu(arena, slot);
    this.ido += dt;
    this.w += (s.w - this.w) * (1 - Math.exp(-dt / (0.05 + 0.5 * u.react * lass)));
    if ((this.ujra -= dt) <= 0) { this.ujra = rng.range(1.2, 3); this.hely = rng.range(-0.05, 0.05) * u.react * 5; }
    // Mindenki a saját helyét tartja a sorban: a dob ívén egyenletesen elosztva, kicsit a forgással szemben.
    let elottem = 0;
    for (const t of tarsak) if (t.i !== p.i && (t.th < p.th || (t.th === p.th && t.i < p.i))) elottem++;
    let cel = -s.ir * (0.08 + this.hely) + (elottem - (tarsak.length - 1) / 2) * koz(tarsak.length) / R, siet = 0;

    // Ami felém tart a falon: mikor ér ide a közepe?
    const jon = (kulcs: string, th: number, k: number, fel: number, zokni: boolean, w = s.w) => {
      // Ami még száll, arra is figyel: oda néz, ahová érkezik.
      const d = kul(th + w * k * 0.5, p.th), rel = w - p.om, t = Math.max(k, Math.abs(d) / Math.max(0.05, Math.abs(rel)));
      // Már fölötte jár: tovább fut, különben a végére esne.
      if (d * rel > 0 && zokni && p.h && Math.abs(d) * R < fel + 1) siet = -Math.sign(d);
      if (d * rel > 0 && Math.abs(d) * R > fel) { if (Math.abs(d) > 0.5) this.latta.delete(kulcs); return; }
      if (Math.abs(d) > 1.9) return;
      let l = this.latta.get(kulcs);
      if (!l) {
        const kesik = rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.3, 1.2) : 0;
        this.latta.set(kulcs, l = { mikor: this.ido + u.react * lass * rng.range(0.6, 1.3) + kesik, csuszas: (rng.next() + rng.next() + rng.next() - 1.5) * 2 * u.slip * hiba(arena, slot) });
      }
      if (this.ido < l.mikor) return;
      // A széles zokninak neki kell futni, különben ráesik.
      if (zokni && Math.abs(d) < 1.1 && !siet) siet = Math.sign(d);
      const szel = Math.max(k, (Math.abs(d) * R - fel) / R / Math.max(0.05, Math.abs(rel))); // Mikor ér ide a széle.
      if (!p.h && szel < 0.13 + Math.max(0, l.csuszas) && t < CSUCS + 0.04 + l.csuszas) nyom('jump');
    };
    if (s.szappan.some((o) => o.by === slot && o.k > 0)) this.dobta = this.ido;
    // A frissen dobott sajátja még nem árt neki.
    for (const o of s.szappan) if (o.by !== slot || this.ido > this.dobta + 0.8) jon('s' + o.id, o.th, o.k, SZAPPAN.fel, false);
    if (s.zokni) jon('z', s.zokni.th, s.zokni.k, ZOKNI.fel * s.zokni.m, true);
    const l = s.labda;
    if (l && !p.ved) {
      // Amíg lapul mellette, addig is odébb áll.
      if (l.g > 0 && !l.vx && !l.vy) { const d = kul(szog(l.x, l.y), p.th); if (Math.abs(d) * R < 2.1) siet = d > 0 ? -1 : 1; }
      else if (l.g > 0) jon('l' + l.n, szog(l.x, l.y), 0, LABDA.r + LABDA.test, false, (l.vx * Math.cos(szog(l.x, l.y)) + l.vy * Math.sin(szog(l.x, l.y))) / R);
      else {
        // Száll: megnézi, hová esik, és onnan elszalad.
        let x = l.x, y = l.y, vy = l.vy, t = l.k;
        for (; t < 1.6 && Math.hypot(x, y) < R - LABDA.r + 0.05; t += 0.05) { vy -= LABDA.g * 0.05; x += l.vx * 0.05; y += vy * 0.05; }
        const kulcs = 'e' + l.n, o = this.latta.get(kulcs) ?? { mikor: this.ido + u.react * lass * rng.range(0.7, 1.4) + (rng.chance(u.daze * hiba(arena, slot)) ? rng.range(0.3, 1.2) : 0), csuszas: 0 };
        this.latta.set(kulcs, o);
        const d = kul(szog(x, y), p.th);
        if (this.ido >= o.mikor && y < 0 && t < 1.3 && Math.abs(d) * R < 2.3) siet = d > 0 ? -1 : 1;
      }
    }
    if (this.latta.size > 40) this.latta.clear();

    if (s.tasak && Math.abs(s.tasak.th) < 1.1) {
      const d = kul(s.tasak.th, p.th);
      cel = Math.max(-0.7, Math.min(0.7, s.tasak.th));
      if (!p.h && Math.abs(d + (s.w - p.om) * 0.22) * R < 0.8 && p.h + DEREK < TASAK_H && rng.chance(dt * 12)) nyom('jump');
    }

    // Akkor dob, ha a dob épp valaki alá viszi. Néha csak úgy.
    if (this.bantas && p.tolt >= 1 && s.mod !== 'fek') {
      const mogott = tarsak.some((t) => t.i !== p.i && !t.ved && kul(t.th, p.th) * s.ir > 0.45 && kul(t.th, p.th) * s.ir < 1.3);
      if (rng.chance(dt * (mogott ? 1.6 : 0.25) / lass)) nyom('tap');
    }

    // Helyben futni annyi, mint pont olyan gyorsan futni, ahogy a dob visz.
    const kell = siet ? siet * 5 : Math.max(-4.5, Math.min(4.5, kul(cel, p.th) * R * 2.6)), futas = kell - this.w * R, kar = futas / (FUT * lejto(p.th, Math.sign(futas)));
    const k = Math.max(-1, Math.min(1, kar)) / 1.5;
    arena.steer(slot, Math.cos(p.th) * k, -Math.sin(p.th) * k);
  }
}
