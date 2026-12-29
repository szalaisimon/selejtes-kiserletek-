import type { Rng } from '../game/rng.ts';
import { findMode } from './modes.ts';
import type { WorldEvent } from './protocol.ts';

/**
 * A labor orvosi humora: lelet minden kör után, zárójelentés a játszma végén, képaláírás a biztonsági kamera felvételéhez.
 * A mondatok a páciensről szólnak, ezért ugyanaz a szöveg jó a telefonon és a kijelzőn is. Senkit sem szólítanak meg, és nevet sem ragoznak.
 */
interface Jatek { /** A kör nyertesének. */ jo: readonly string[]; /** Aki leghátul végzett. */ rossz: readonly string[]; /** Ezt a betegséget kapja, akinek ez ment a legrosszabbul. */ kor: string }
export const LELETEK: Readonly<Record<string, Jatek>> = {
  csata: { jo: ['Hadvezéri alkat. A lábujjai is vigyázzban állnak.', 'A páciens hőstettéről dal készül. Fúvós hangszerre.'], rossz: ['A páciens a vesztes oldalon állt, de legalább jól állt neki.', 'Savval mosott vitéz. Harminc fokon, kíméletesen.'], kor: 'Heveny harci láz' },
  pres: { jo: ['Idegei acélból vannak. A többi része sajnos nem.', 'A páciens hajszálnyira volt a palacsintától, és élvezte.'], rossz: ['A páciens két dimenzióban is jól érzi magát.', 'Az új magassága négy milliméter. Lekvárral kérjük.'], kor: 'Heveny kilapulás' },
  lift: { jo: ['Diszkréten szivárgott, senki sem gyanakodott rá.', 'A hasa lapos, a lelkiismerete kevésbé.'], rossz: ['A lift azóta is szellőzik.', 'A páciens hangos volt, büszke és teljesen egyedül.'], kor: 'Liftben kitörő szélvihar' },
  haz: { jo: ['Mindig ott állt, ahol az ablak. Gyanús.', 'A páciens könyöke önálló életet él, és nyert.'], rossz: ['Ráesett egy ház. A ház jól van.', 'A páciens falnak ment, aztán a fal is a páciensnek.'], kor: 'Krónikus ablakhiány' },
  szem: { jo: ['A feje kemény, és ezúttal ez dicséret.', 'Szemernyi hibát sem vétett.'], rossz: ['A páciens három szemmel többet lát, de belülről.', 'Szemet szúrt neki, aztán a torkán akadt.'], kor: 'Túlzott szemétvágy' },
  csik: { jo: ['Hosszú, ragacsos és sikeres pályafutás.', 'A csíkja hosszabb, mint a kórlapja.'], rossz: ['Valaki más trutyijában végezte. Megint.', 'A páciens a falat kereste, és meg is találta.'], kor: 'Ragacsos irányvesztés' },
  kosar: { jo: ['Könnyű volt, mint a pehely, vagy csak szerencsés.', 'A páciens mindig a jó kosárba teszi a tojásait.'], rossz: ['A trutyi langyos volt, mondta, aztán bugyogott.', 'A többséggel tartott, lefelé is.'], kor: 'Nehéz csontozat' },
  kar: { jo: ['A lába szárnyakat kapott, visszakérjük.', 'A páciens egész nap ugrana, ha hagynánk.'], rossz: ['Kisöpörték. Szó szerint.', 'A páciens későn ugrott, de szépen repült.'], kor: 'Megkésett ugróreflex' },
  korong: { jo: ['Egyedül maradt a csúcson. Kicsit magányos.', 'A páciens udvariasan mindenkit lekísért a szélig.'], rossz: ['A gravitáció ma is működik. Köszönjük a tesztet.', 'A páciens a széleket kereste, és túl is ment rajtuk.'], kor: 'Gravitációs érzékenység' },
  defib: { jo: ['A szíve helyén egy svájci óra ketyeg.', 'A ritmusérzéke hibátlan. Esküvőkre bérelhető.'], rossz: ['A páciens jazzt játszott. A szív nem díjazta.', 'Volt ritmus is, csak egy másik dalé.'], kor: 'Idült taktusvesztés' },
  csurig: { jo: ['Az utolsó cseppig pontos. Csaposnak alkalmas.', 'A páciens tudja, mikor elég. Ritka lelet.'], rossz: ['Még egy kicsi belefér, mondta. Nem fért bele.', 'A páciens habzik, de már jobban van.'], kor: 'Habzó telhetetlenség' },
  csempe: { jo: ['Memóriája kiváló, a kulcsait mégsem találja.', 'A páciens fejben már kétszer átért.'], rossz: ['Határozott léptekkel indult a semmibe.', 'Emlékezett a jó csempére. Csak nem arra lépett.'], kor: 'Rövid távú padlóvesztés' },
  lombik: { jo: ['Forró dolgokat azonnal továbbad. Pletykákat is.', 'Az egyetlen páciens, akinek megmaradt a szemöldöke.'], rossz: ['A páciens szemöldöke rövid szabadságra ment.', 'Kormos, füstöl, de barátságos.'], kor: 'Robbanékony természet' },
  futoszalag: { jo: ['A páciens mindent megevett, és repetát kért.', 'Keze gyors, gyomra feneketlen.'], rossz: ['Egeret evett. Azt mondja, csirkeíze volt.', 'A recept szerint ez nem étel volt.'], kor: 'Válogatás nélküli nassolás' },
  kiomlott: { jo: ['A páciens lábbal is gyorsabb a mosogatólénél.', 'Egyszerre két akadályt is sértetten lépett át.'], rossz: ['A hullám utolérte, és azóta barátok.', 'Ugrás helyett csúszott, csúszás helyett úszott.'], kor: 'Akadályozott mozgás' },
  szkenner: { jo: ['Szoborként is megállja a helyét.', 'A páciens fékútja nulla milliméter.'], rossz: ['A lézer szerint a páciens túl eleven.', 'Csak egy kicsit mozdult. A lézernek ennyi elég.'], kor: 'Nyughatatlan nagylábujj' },
  mutagen: { jo: ['Mindent összekent, és még meg is dicsérjük érte.', 'A takarítónő személyesen keresi a pácienst.'], rossz: ['A páciens nyoma alig látszik. A takarítónő imádja.', 'Minimalista alkotó, a kritika később felfedezi.'], kor: 'Halvány személyiségjegyek' },
  kabel: { jo: ['A karja két centivel hosszabb lett, a mosolya is.', 'A páciens gombja füstöl, a hüvelykujja hős.'], rossz: ['Húzta, de inkább csak az időt.', 'A páciens savanyú, és ez most a savtól van.'], kor: 'Hüvelykujj-fáradás' },
  kapszula: { jo: ['A páciens csillog, a zsebe csörög.', 'Az aranyat megszagolja. A bankját értesítettük.'], rossz: ['Mindent összeszedett, ami zöld és csíp.', 'A páciens sav-bázis egyensúlya elgurult.'], kor: 'Savas felhangok' },
  zuhanas: { jo: ['Zuhanni is lehet elegánsan. Tessék, a bizonyíték.', 'A páciens a réseken át él, és jól él.'], rossz: ['Minden lámpát megismert, személyesen.', 'A páciens lefelé jól halad, csak nem egyenesen.'], kor: 'Lámpavonzalom' },
  rontgen: { jo: ['A páciens átlát a szörnyeken. A rokonokon is.', 'Gyors diagnózis, orvosi pályára javasolt.'], rossz: ['A páciens szerint az egy kacsa volt. Nem kacsa volt.', 'Tippelt. A szörny megsértődött.'], kor: 'Fordított éleslátás' },
  csontdaru: { jo: ['A tornya egyenesebb, mint a gerince.', 'A páciens csontot csontra halmoz, és büszke rá.'], rossz: ['A torony ledőlt, a páciens szerint így tervezte.', 'Három csont maradt meg. Mind a padlón.'], kor: 'Statikai érzéketlenség' },
  gumikar: { jo: ['Hosszú kéz, jó szem, tele zseb.', 'A páciens mindent elért, a felső polcot is.'], rossz: ['A bomba kapta el a pácienst, nem fordítva.', 'Sokat markolt, a többit elengedte.'], kor: 'Gumis végtagok' },
  beka: { jo: ['A páciens figyel. Ez a váróban is szokatlan.', 'A békával azóta összetegeződtek.'], rossz: ['A béka a páciens fején pihen. Ne zavarják.', 'A páciens végig egy másik békát követett.'], kor: 'Békavakság' },
  kerek: { jo: ['A páciens forog, a kerék forog, minden rendben.', 'Nyolcvan lépés, és még mindig ugyanott van.'], rossz: ['Banánhéj. A legrégebbi vicc, ma is működik.', 'A bal lába nem ismeri a jobb lábát.'], kor: 'Kétballábasság' },
  karate: { jo: ['A jég elnézést kért a pácienstől.', 'A páciens keze gyors, a jege kocka.'], rossz: ['A jég nyert. A jégnek nincs is keze.', 'A páciens ujjai jelenleg jégkrémként működnek.'], kor: 'Fagyos kézfogás' },
  csirke: { jo: ['A csirke küldött egy képeslapot. Messziről.', 'A páciens tudja, honnan fúj a szél.'], rossz: ['A csirke gyalog gyorsabb lett volna.', 'A csirke felszállt, meggondolta magát, és leült.'], kor: 'Szélirány-tagadás' },
  mosoda: { jo: ['A páciens ragyog, a kocsi is.', 'A folt félti a pácienst, nem fordítva.'], rossz: ['Szétkente. Egyenletesen, ezt elismerjük.', 'A sár jól érzi magát, és maradna.'], kor: 'Felületes takarítás' },
  vagas: { jo: ['Úgy vág, mint a borotva. A pizzát bízzuk rá.', 'A páciens szeme egy vonalzó.'], rossz: ['A kisebbik fél a nagyobbik. Vagy fordítva.', 'Igazságosan felezett, csak saját magának.'], kor: 'Egyenlőtlen osztozkodás' },
  puki: { jo: ['Abszolút hallás, csak rossz helyen.', 'A páciens füle ínyenc. Az orra óvatosabb.'], rossz: ['Összekeverte a levest a hallal. A szomszéd is.', 'A páciens süket a művészetre.'], kor: 'Botfülű bélhallás' },
};

/** Ami egy körben egy játékossal történt, az eseményekből számolva. */
export interface Kortortenet { esett: number; utott: number; robbant: number; megusz: number; lokott: number; ugras: number; pont: number; /** Egy pillanatban legfeljebb egy, akárhány esemény jár vele. */ baj: number }
export const ures = (): Kortortenet => ({ esett: 0, utott: 0, robbant: 0, megusz: 0, lokott: 0, ugras: 0, pont: 0, baj: 0 });
export function feljegyez(k: readonly Kortortenet[], events: readonly WorldEvent[]): void {
  const esett = new Set<number>(), baj = new Set<number>();
  for (const e of events) {
    const own = k[e.slot];
    if (e.type === 'hit' && e.by !== undefined && e.by !== e.slot && k[e.by]) k[e.by].lokott++;
    if (!own) continue;
    // A lökés és az átadott lombik ütés ugyan, de nem baleset.
    if (e.type === 'out' || e.type === 'fell' || e.type === 'boom' || (e.type === 'hit' && e.by === undefined)) { if (!baj.has(e.slot)) own.baj++; baj.add(e.slot); }
    if (e.type === 'out' || e.type === 'fell') { if (!esett.has(e.slot)) own.esett++; esett.add(e.slot); }
    else if (e.type === 'hit') own.utott++;
    else if (e.type === 'boom') own.robbant++;
    else if (e.type === 'safe') own.megusz++;
    else if (e.type === 'jump') own.ugras++;
    else if (e.type === 'score') own.pont++;
  }
}

/** Bármelyik játékra jó mondatok, ha tényleg megtörtént, amiről szólnak. */
const TORTENT: readonly { ha: (k: Kortortenet, hely: number, utolso: boolean) => boolean; mit: readonly string[] }[] = [
  { ha: (k) => k.robbant >= 2, mit: ['Többször felrobbant. Kezd belejönni.', 'A páciens füstjelekkel kér segítséget.'] },
  { ha: (k) => k.esett >= 3, mit: ['Annyit esett, hogy a padló már tegezi.', 'A páciens a földön érzi igazán otthon magát.'] },
  { ha: (k) => k.lokott >= 4, mit: ['Személyes terét szélesen értelmezi.', 'A páciens lökött. Mindkét értelemben.'] },
  { ha: (k) => k.utott >= 4, mit: ['Minden ütést begyűjtött. Bélyeggel is ilyen szorgalmas.', 'A páciens kék-zöld, de jól áll neki.'] },
  { ha: (k) => k.megusz >= 4, mit: ['Kilenc életéből még hét megvan.', 'Az őrangyala túlóráért folyamodott.'] },
  { ha: (k) => k.ugras >= 30, mit: ['Egész idő alatt ugrált. Senki sem kérte rá.', 'Gyanítjuk, hogy a páciens valójában szöcske.'] },
  { ha: (k, hely, utolso) => !k.esett && hely > 1 && !utolso, mit: ['Sértetlen. A labor csalódott.', 'Tünetmentes. Ezt még kivizsgáljuk.'] },
];
/** Aki se nem nyert, se nem lett utolsó, és semmi említésre méltó nem történt vele. */
const KOZEP: readonly string[] = [
  'A középmezőny szíve, lelke és átlaga.', 'Állapota kielégítő. A mienk is.', 'Túlélte, tehát a kísérlet részben sikeres.', 'A páciens lelkes. Az eredmény kevésbé.',
  'Biztató tünetek, bizonytalan kimenetel.', 'Semmi komoly, csak a szokásos.', 'Megfigyelésre bent tartjuk. Szórakoztató.', 'A páciens szerint edzett. A leletek szerint nem.',
];
const MUTANS_JO: readonly string[] = ['A mutáció jót tett neki. Kérünk belőle mintát.', 'Elfajzott körülmények között virágzik.', 'A páciens gyorsabban alkalmazkodik, mint a vírusok.'];
const MUTANS_ROSSZ: readonly string[] = ['A mutáció nem kért engedélyt. A pácienstől sem.', 'Új végtag nem nőtt, pedig most jól jött volna.', 'A páciens még az előző szabállyal játszik.'];

/** Egy mondat a listából, lehetőleg olyan, ami ezen az estén még nem hangzott el. */
function friss(rng: Rng, lista: readonly string[], volt: Set<string>): string {
  const uj = lista.filter((s) => !volt.has(s)), s = rng.pick(uj.length ? uj : [...lista]);
  volt.add(s);
  return s;
}
/** `hely`: 1-től, `utolso`: leghátul végzett (és nem egyedül elöl). `volt`: ami már elhangzott, ide íródik az új is. */
export function lelet(rng: Rng, mode: string, k: Kortortenet, hely: number, utolso: boolean, mutans: boolean, volt: Set<string>): string {
  const jatek = LELETEK[mode], eset = TORTENT.filter((t) => t.ha(k, hely, utolso) && t.mit.some((s) => !volt.has(s)));
  if (mutans && (hely === 1 || utolso) && rng.chance(0.4)) return friss(rng, hely === 1 ? MUTANS_JO : MUTANS_ROSSZ, volt);
  if (eset.length && rng.chance(hely === 1 || utolso ? 0.3 : 0.75)) return friss(rng, rng.pick(eset).mit, volt);
  if (jatek && hely === 1) return friss(rng, jatek.jo, volt);
  if (jatek && utolso) return friss(rng, jatek.rossz, volt);
  return friss(rng, KOZEP, volt);
}

/** Egy játékos egész estéje: melyik játékban hányadik lett, és hányszor járt pórul. */
export interface Karton { korok: { mode: string; hely: number; db: number }[]; baj: number; trutyi: number }
export const ujKarton = (): Karton => ({ korok: [], baj: 0, trutyi: 0 });
export interface Zarojelentes { diagnozis: string; eros: string; tunet: string; kezeles: string }

const KEZELES: readonly string[] = [
  'Naponta háromszor egy szelet pizza, étkezés helyett.', 'Két hét pihenés, és tilos a visszavágóról beszélni.', 'Hideg borogatás a hüvelykujjra, meleg kakaó belülre.',
  'Egy nagy ölelés, orvosi felügyelet nélkül.', 'Reggelente tíz perc dicsekvés, tükör előtt.', 'Kanapé, takaró és egy másik kísérleti alany.',
  'Nevetés, amíg meg nem fájdul a hasa.', 'Azonnali visszavágó. Ez az egyetlen ismert ellenszer.', 'Az utolsó szelet torta, vita nélkül.', 'Mosogatás alóli felmentés, egy estére.',
];
const EGESZSEGES = 'Gyanúsan egészséges';
/** A végső papír: a leggyengébb játéka adja a betegséget, a legjobb az erősségét. `null`, aki egyetlen kört sem játszott végig. */
export function zarojelentes(rng: Rng, k: Karton, kezelesek: Set<string>): Zarojelentes | null {
  if (!k.korok.length) return null;
  // Az arányos helyezés dönt: hatból a harmadik jobb, mint háromból a harmadik.
  const arany = (r: Karton['korok'][number]) => (r.db > 1 ? (r.hely - 1) / (r.db - 1) : 0), sor = [...k.korok].sort((a, b) => arany(a) - arany(b));
  const legjobb = sor[0], legrosszabb = sor[sor.length - 1], nyert = k.korok.filter((r) => r.hely === 1).length;
  return {
    diagnozis: arany(legrosszabb) > 0 ? LELETEK[legrosszabb.mode]?.kor ?? EGESZSEGES : EGESZSEGES,
    eros: `${findMode(legjobb.mode)?.name ?? legjobb.mode}, ${legjobb.hely}. hely`,
    tunet: `${nyert} győzelem, ${k.baj} baleset${k.trutyi ? `, ${k.trutyi} trutyi` : ''}`,
    kezeles: friss(rng, KEZELES, kezelesek),
  };
}

/** Képaláírás a biztonsági kamera felvételéhez. A név külön, ragozatlanul áll mellette. */
export const KEPALAIRAS: Readonly<Record<'boom' | 'out' | 'fell' | 'hit' | 'vege', readonly string[]>> = {
  boom: ['PUKK.', 'EZT ELSZÁMOLTA', 'KORMOS PILLANAT', 'BÚCSÚ A SZEMÖLDÖKTŐL'],
  out: ['VISZLÁT!', 'EDDIG BÍRTA', 'NEM ÍGY TERVEZTE', 'EZ FÁJT', 'KÖSZÖNJÜK, KÖVETKEZŐ!'],
  fell: ['LEFELÉ KÖNNYEBB', 'HOPPÁ', 'A PADLÓ HÍVTA', 'ÉRKEZÉS NEM VOLT'],
  hit: ['EZ BIZONY TALÁLT', 'AÚ', 'KÖZELI TALÁLKOZÁS', 'NEM NÉZETT ODA'],
  vege: ['BIZONYÍTÉK', 'A DÖNTŐ PILLANAT', 'ÍGY TÖRTÉNT', 'A LABOR MINDENT LÁT'],
};
