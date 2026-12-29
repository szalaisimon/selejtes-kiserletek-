// Minden játéknak két összetett mondatban kell elmondania magát, a telefon gombjait a feliratukkal megnevezve.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FELVONASOK } from '../src/minigames/csata/state';
import { CSATA, FINALE, MODES } from '../src/shared/modes';

for (const m of [...MODES, CSATA, FINALE]) {
  test(`${m.name}: két összetett mondatban elmagyarázza magát`, () => {
    // A gombok felirata is végződhet felkiáltójellel, az nem mondatvég.
    const szoveg = m.controls.buttons.reduce((s, b) => s.replaceAll(b.label, b.label.replace(/[.!?]/g, '')), m.leiras);
    const mondatok = szoveg.match(/[^.!?]+[.!?]+/g) ?? [];
    assert.equal(mondatok.length, 2);
    assert.equal(mondatok.join(''), szoveg, 'a vége is lezárt mondat');
    for (const s of mondatok) { assert.match(s, /,/, `nem összetett: ${s}`); assert.ok(s.length <= 135, `${s.length} karakter: ${s}`); }
    assert.ok(m.leiras.length <= 220, `${m.leiras.length} karakter`);
    assert.doesNotMatch(`${m.name}${m.verb}${m.hint}${m.leiras}`, /\u2014/);
  });
  test(`${m.name}: a leírás megnevezi, amit a telefonon csinálni kell`, () => {
    // A csatában felvonásonként más a gomb, azt a felvonás címe írja ki.
    if (m === CSATA) { for (const f of Object.values(FELVONASOK)) assert.match(f.teendo, /^(TARTSD|HÚZD|ÜSD)/); return; }
    // A Pukivacsora gombjain játékonként más ételek vannak, ott a leírás együtt nevezi meg őket.
    if (m.controls.buttons.some((b) => b.etel)) assert.match(m.leiras, /ételek gombjaival/);
    else for (const b of m.controls.buttons) assert.ok(m.leiras.includes(b.label), `hiányzik a gomb: ${b.label}`);
    if (m.controls.stick) assert.match(m.leiras, /húzd az ujjad a telefonon/i);
    // A „kar” a testrészt is jelenti, ezért az irányítást nem hívjuk így.
    assert.doesNotMatch(m.leiras, /\bkar(t|ral)?\b/i);
  });
}
