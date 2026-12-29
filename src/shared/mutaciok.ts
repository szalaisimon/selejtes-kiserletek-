/**
 * A 2.0 mutációi: minden minijátéknak van egy elfajzott változata. Ugyanaz a gomb, ugyanaz a pálya, de egy szabály elromlott benne.
 * A `nev` a nagy felirat, a `mit` egyetlen teljes mondat, ami a leírás mellé kerül. A változást maguk a szabályok végzik (`Arena.mutans`).
 */
export interface Mutacio { nev: string; mit: string }
export const MUTACIOK: Readonly<Record<string, Mutacio>> = {
  pres: { nev: 'TÜRELMETLEN PRÉS', mit: 'A prés szinte azonnal lecsaphat, és már az első menetben is ijesztget.' },
  lift: { nev: 'HAZUDÓS LIFT', mit: 'A lift szinte minden megálló előtt becsap: elhalkul, aztán mégis továbbzörög.' },
  haz: { nev: 'SZÉDÜLŐ HÁZ', mit: 'A ház minden menetben megfordul, úgyhogy a jó helyed mindig átkerül a túloldalra.' },
  szem: { nev: 'SZEMZÁPOR', mit: 'A szemek repülés közben sokkal gyakrabban meggondolják magukat, és hármótól már az elején több jön.' },
  csik: { nev: 'TURBÓTRUTYI', mit: 'Mindenki gyorsabban csúszik, és minden csepptől kétszer akkorát nő a csíkja.' },
  kosar: { nev: 'TITKOS SÚLY', mit: 'A súlyok csak az ugrás után zuhannak le, és senki sem tudja, melyik kosárba.' },
  kar: { nev: 'BOLOND KEVERŐ', mit: 'A rúd folyton megáll és meggondolja magát, ráadásul hamarabb vadul meg.' },
  korong: { nev: 'SZAPPANOS TABLETTA', mit: 'Valaki beszappanozta a tablettát, ezért mindenki csúszik, mint a jégen.' },
  defib: { nev: 'SZÍVRITMUSZAVAR', mit: 'A szív minden menetben sántít: rövid és hosszú dobbanások váltják egymást.' },
  csurig: { nev: 'GYŰSZŰLOMBIK', mit: 'Feleannyi fér a lombikba, úgyhogy sokkal hamarabb kifut.' },
  csempe: { nev: 'HUNYORGÓ PADLÓ', mit: 'A jó csempék alig egy pillanatra látszanak, de menet közben többször is felvillannak.' },
  lombik: { nev: 'IKERLOMBIK', mit: 'Az elejétől két lombik jár körbe, kettesben pedig feleannyi ideig ég a kanóc.' },
  futoszalag: { nev: 'EGÉRINVÁZIÓ', mit: 'Gyorsabban megy a szalag, és hemzsegnek rajta az egerek.' },
  kiomlott: { nev: 'SZÖKŐÁR', mit: 'A hullám már a rajtnál vágtat, és rögtön vegyesen jönnek az akadályok.' },
  szkenner: { nev: 'BOLOND LÁMPA', mit: 'A sárga hol rövid, hol hosszú, és néha piros helyett újra zöld jön utána.' },
  mutagen: { nev: 'TÜKÖRECSET', mit: 'Az ecseted a pálya túloldalán is fest, pontosan veled szemben.' },
  kabel: { nev: 'ZSÍROS KÁBEL', mit: 'A kábel feleannyi húzástól is megindul, úgyhogy egy gyenge pillanat elég a bukáshoz.' },
  kapszula: { nev: 'LILA LÁZ', mit: 'Folyamatosan jönnek a lila minták, és mindig arra fröccsen a sav, aki lemaradt róluk.' },
  zuhanas: { nev: 'HURRIKÁN', mit: 'Kétszer olyan sűrűn fúj a szél, és sokkal messzebbre sodor.' },
  rontgen: { nev: 'FALÁNK SZÖRNY', mit: 'A szörny minden körben két tárgyat nyelt le, és mindkettőt el kell találnod.' },
  csontdaru: { nev: 'RÉSZEG DARU', mit: 'A daru hol lomhán, hol kapkodva leng, ezért nem lehet megszokni az ütemét.' },
  gumikar: { nev: 'ARANYLÁZ', mit: 'Egymás után röpködnek át az aranybogarak, mindegyikért kár volna lemaradni.' },
  beka: { nev: 'BOLHÁS BÉKA', mit: 'A béka már az első menettől kezdve átugrik egy másik álarc alá.' },
  kerek: { nev: 'BANÁNHULLÁM', mit: 'Minden futamban sorra potyognak a banánhéjak, úgyhogy folyton meg kell állni.' },
  karate: { nev: 'CIRKUSZI ELŐADÁS', mit: 'Egyetlen sima jégtömb sincs: minden körben gumi, óriástömb, csel vagy dobszó jön.' },
  csirke: { nev: 'GYORSTÜZELÉS', mit: 'Öt dobás lesz, de mindegyikre csak négy másodperced van célozni.' },
  mosoda: { nev: 'SÁRBIRKÓZÁS', mit: 'Minden kocsi egyenesen a sárgödörből jön, ezért szinte minden foltot háromszor kell átsúrolni.' },
  vagas: { nev: 'HARMADOLÓS', mit: 'Most nemcsak az utolsót, hanem mindent két vonallal, három egyenlő részre kell vágni.' },
  puki: { nev: 'VISSZAFELÉ', mit: 'A sort fordítva kell megadnod: az utolsó pukival kezdd, és az elsővel fejezd be.' },
};
