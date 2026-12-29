import type { Factory } from '../../phone/gesture.ts';
import { ALLO, BANAN, BANANOS, BIRJA, CEL, JELZES, jelzes, kioszt, lep, most, musor, porges } from './state.ts';

const STILUS = `
#pads.futas #buttons .pad.jobbos:not(.down){background:var(--c);color:var(--ink)}
#pads.futas #buttons .pad{transition:opacity .12s;overflow:hidden}
#pads.futas #reading{width:100%;box-sizing:border-box}
#pads.futas #buttons.jon .pad{animation:hreszket .13s linear infinite;box-shadow:inset 0 0 0 9px var(--enamel)}
#pads.futas #buttons.allj .pad,#pads.futas #buttons.allj .pad.down{background:#ffdf7a;color:var(--ink)}
#pads.futas #buttons.fekszik .pad{opacity:.3}
@keyframes hreszket{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}`;
/** A két gomb képe. A helyük nem mozdul, csak a feliratuk és a színük, így az ujj sosem ér mellé. */
function gombok() {
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('horcsog')) {
    const s = document.createElement('style');
    s.id = 'horcsog';
    s.textContent = STILUS;
    document.head.append(s);
  }
  const doboz = document.getElementById('buttons'),
    lista = [...document.querySelectorAll<HTMLElement>('#buttons .pad')],
    sav = document.getElementById('reading');
  if (!doboz || lista.length !== 2 || !sav) return null;
  let volt = 0,
    ore = 0;
  function mutat(irany: number, jon: boolean, allj: boolean, fekszik: boolean, ho: number) {
    doboz!.classList.toggle('jon', jon);
    doboz!.classList.toggle('allj', allj);
    doboz!.classList.toggle('fekszik', fekszik);
    sav!.style.background = ho > 0.3 ? `linear-gradient(90deg,#ff7a66 ${Math.round(ho * 100)}%,transparent ${Math.round(ho * 100)}%)` : '';
    lista.forEach((el, i) => {
      const jobb = (i === 1) === (irany === 1),
        felirat = allj ? 'ÁLLJ!' : jobb ? 'JOBB' : 'BAL',
        span = el.firstElementChild as HTMLElement;
      el.classList.toggle('jobbos', jobb);
      if (span.textContent !== felirat) span.textContent = felirat;
      // A felirat a másik gomb felől csúszik át: látszik, hogy helyet cseréltek.
      if (volt && volt !== irany) span.animate?.([{ transform: `translateX(${i ? '-' : ''}110%) scale(1.3)` }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,1.5,.5,1)' });
    });
    volt = irany;
  }
  const alap = () => {
    clearTimeout(ore);
    volt = 0;
    mutat(1, false, false, false, 0);
  };
  alap();
  return {
    alap,
    mutat(...a: Parameters<typeof mutat>) {
      mutat(...a);
      // Ha a játék közben véget ér, a gombok maguktól visszaállnak.
      clearTimeout(ore);
      ore = window.setTimeout(alap, 500);
    },
  };
}
const rezeg = (minta: number | number[]) => {
  if (typeof navigator !== 'undefined') navigator.vibrate?.(minta);
};

export const futas: Factory = ({ saved, duration, param, round }, submit) => {
  const m = musor(param, round),
    kep = gombok();
  let v = saved.length === ALLO.length ? saved.slice() : ALLO.slice(),
    jelzett = -1;
  const sample = () => v.slice();
  return {
    sample,
    read(ms) {
      const e = most(m, ms),
        fekszik = ms < v[3],
        ho = porges(v, ms) / BIRJA;
      if (e && jelzett !== e.at) {
        jelzett = e.at;
        rezeg([40, 60, 40]);
      }
      const jon = !!e && ms < e.at;
      kep?.mutat(kioszt(m, ms), jon && e.mi !== 'banan', !!e && e.mi === 'banan' && ms >= e.at - JELZES / 3 && ms < e.at + BANAN, fekszik, ho);
      if (fekszik && v[4] === BANANOS) return 'BANÁNHÉJ!';
      if (e?.mi === 'banan') return ms < e.at + BANAN ? 'BANÁN! ÁLLJ MEG!' : 'FUSS!';
      if (jon) return 'CSERE JÖN! ' + Math.ceil(((e.at - ms) * 3) / jelzes(e));
      if (fekszik) return ['', 'ÁTFORDULTÁL!', 'KIPÖRÖGTÉL!', '', 'ELNÉZTED A CSERÉT!'][v[4]];
      if (e) return e.mi === 'csere' ? 'CSERE!' : 'HEHE! NINCS CSERE!';
      if (ho > 0.62) return 'LASSÍTS, KIPÖRÖG!';
      return v[0] + ' / ' + CEL + '   ·   ' + Math.ceil((duration - ms) / 1000) + ' mp';
    },
    tap(a, ms) {
      const elotte = v;
      v = lep(v, a === 'left' ? -1 : 1, ms, m);
      if (v !== elotte && v[3] > elotte[3]) rezeg(180);
      if (v[0] === CEL && elotte[0] < CEL) {
        kep?.alap();
        submit(sample());
      }
    },
    finish() {
      kep?.alap();
      submit(sample());
    },
  };
};
