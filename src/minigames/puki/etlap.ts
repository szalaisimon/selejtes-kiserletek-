import type { Rng } from '../../game/rng.ts';
import { ETELEK, FELHOK, FOGAS, HANGOK, type Fogas } from '../../shared/etelek.ts';

/** Ennyi ismerős kerülhet át az előző vacsoráról ételből, hangból és felhőből külön-külön. */
const ISMEROS = 2;

/** Öt darab a készletből, legfeljebb kettő olyan, ami az előző vacsorán is volt. */
function huz<T>(rng: Rng, keszlet: readonly T[], volt: readonly T[]): T[] {
  const uj = rng.shuffle(keszlet.filter((x) => !volt.includes(x))), regi = rng.shuffle(keszlet.filter((x) => volt.includes(x)));
  const marad = volt.length ? rng.int(0, ISMEROS) : 0;
  return rng.shuffle([...uj.slice(0, FOGAS - marad), ...regi.slice(0, marad)]);
}
const kozos = (a: Fogas, b: Fogas) => Number(a.etel === b.etel) + Number(a.hang === b.hang) + Number(a.felho === b.felho);

/** Új étlap: az étel, a hang és a felhő egymástól függetlenül kerül össze. Ami az előző vacsorán összetartozott, az most biztosan nem. */
export function sorsol(rng: Rng, elozo: readonly Fogas[] = []): Fogas[] {
  for (;;) {
    const etel = huz(rng, ETELEK, elozo.map((f) => f.etel)), hang = huz(rng, HANGOK, elozo.map((f) => f.hang)), felho = huz(rng, FELHOK, elozo.map((f) => f.felho));
    const menu = etel.map((e, i) => ({ etel: e, hang: hang[i], felho: felho[i] }));
    if (menu.every((f) => elozo.every((r) => kozos(f, r) < 2))) return menu;
  }
}

/** Az előző étlap, világonként. A véletlen forrása a világgal együtt él, ezért elég azt megjegyezni. */
const elozok = new WeakMap<Rng, { menu: Fogas[]; proba: boolean }>();
/** A próbakör után ugyanaz az étlap jön élesben is, így megéri kóstolgatni. Minden más vacsora új étlapot kap. */
export function etlap(rng: Rng, proba: boolean): Fogas[] {
  const volt = elozok.get(rng), menu = volt?.proba && !proba ? volt.menu : sorsol(rng, volt?.menu);
  elozok.set(rng, { menu, proba });
  return menu;
}
