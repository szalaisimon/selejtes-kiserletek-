<div align="center">

# 🧪 Selejtes kísérletek

**Bulijáték 2-6 embernek. A laptop a közös képernyő, a telefonod az irányító.**

[![Teszt](https://github.com/szalaisimon/selejtes-kiserletek-/actions/workflows/teszt.yml/badge.svg)](https://github.com/szalaisimon/selejtes-kiserletek-/actions/workflows/teszt.yml)
[![Legfrissebb kiadás](https://img.shields.io/github/v/release/szalaisimon/selejtes-kiserletek-?label=kiad%C3%A1s)](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest)

### [⬇ Letöltés Windowsra](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Windows.zip) · [⬇ Letöltés Linuxra](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Linux.tar.gz)

<img src="docs/kepek/fejlec.jpg" alt="Négy kép a játékból: a váró, a közös tábla, a Mutagén-terítés és a Mutáns-kötélhúzás" width="900">

</div>

Félresikerült laborkísérletek vagytok. 29 rövid minijátékban küzdötök meg egymással, közben egy összevarrt szörny testén haladtok az agyáig, és a döntőben dől el, ki a legkevésbé selejtes.

- **Semmit sem kell telepíteni.** A telefonra sem kell alkalmazás, elég beolvasni a QR-kódot.
- **Internet nélkül is megy.** Letöltés után csak közös wifi kell.
- **Egyedül is kipróbálható.** A hiányzó játékosokat állítható ügyességű gépek pótolják.

## 🚀 Gyors indítás

Válaszd ki, melyik illik hozzád:

| Én... | Ezt csináld |
|---|---|
| **windowsos vagyok, és csak játszani szeretnék** | [Töltsd le](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Windows.zip), csomagold ki, majd kattints duplán az **`INDITAS.bat`** fájlra. |
| **linuxos vagyok, és csak játszani szeretnék** | Másold be a terminálba a [lenti parancsot](#linux-egyetlen-paranccsal). |
| **macOS-t használok, vagy van Node.js-em** | [Indítsd forrásból](#forrásból-windows-linux-macos). |
| **elakadtam** | [Telepítés és hibaelhárítás lépésről lépésre](docs/TELEPITES.md) |

### Linux, egyetlen paranccsal

```sh
curl -L https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Linux.tar.gz | tar xz && ./selejtes-kiserletek/inditas.sh
```

Legközelebb elég ennyi: `./selejtes-kiserletek/inditas.sh`

### Forrásból (Windows, Linux, macOS)

[Node.js 22](https://nodejs.org) vagy újabb és Git kell hozzá.

```sh
git clone https://github.com/szalaisimon/selejtes-kiserletek-.git
cd selejtes-kiserletek-
npm ci
npm run build
npm start
```

### Ha elindult

1. A játék megnyílik a laptop böngészőjében.
2. Mindenki beolvassa a telefonjával a **QR-kódot**. A telefonok és a laptop **ugyanazon a wifin** legyenek.
3. Válasszatok figurát és újévi kiegészítőt. Az elsőként csatlakozó a **VIP**: ha mindenki itt van, ő tartja nyomva az **INDÍTÁS** gombot.

> **Nem nyílik meg a telefonon?** Windowson futtasd a mappában lévő `TUZFAL-ENGEDELYEZES.bat` fájlt, Linuxon ezt: `sudo ufw allow 8080:8089/tcp`. [További megoldások](docs/TELEPITES.md#a-telefon-nem-csatlakozik)

> **Akadozik?** Windowson az `INDITAS-GYORS.bat`, Linuxon az `./inditas.sh --gyors` indítja a könnyebb grafikát.

## 🎮 Így megy a játék

A váróban a **Játékválasztó** gombbal állíthatod össze az estét. Legalább három játék maradjon. A témagombok egy egész családot kapcsolnak át, a **Joystick nélkül** az összes botkormány nélkül játszható játékot kiválasztja. A külön **Próba** gomb akkor is elérhető, ha az adott játékot kivetted a sorsolásból. A böngésző megjegyzi a választást.

A **Próba → Döntők** sorból mind a hat pályát elindíthatod a tábla nélkül. Az éles rajtnál mindenki 3 élettel indul. Az eredmény után ugyanaz a döntő jön újra, az Esc visszavisz a váróba.

A **Beállítások** alatt választhatsz pályahosszt.

| Játszma | Várható körök | Legfeljebb | Szobák |
|---|---:|---:|---|
| Rövid | 6 | 8 | Agyszoba |
| Közepes (alap) | 10 | 12 | Gyomorszoba vagy Szájüreg, majd Agyszoba |
| Hosszú | 13 | 16 | Gyomorszoba, Szájüreg és Agyszoba |

1. **Minijáték.** Előbb egy tét nélküli próba, aztán élesben.
2. **Tábla.** A helyezésetek sorrendjében dobtok a kockával, testrészeket gyűjtötök, és versenyeztek a kapukért: aki egy kapuhoz elsőként ér, egy plusz életet kap.
3. **Döntő.** Ha valaki eléri az agyat, jön a döntő. Minden testrész és kapu egy plusz élet, az agyért az első kettőt, a többi egyet kap. Hogy szoros legyen, senki sem indul hatnál több élettel, és kettőnél nagyobb hátránnyal sem. Előbb jön egy rövid bemelegítés, ahol a csapdák egyenként mutatkoznak be, és még senki sem veszít életet. Ez csak a próbában megy le, egyszer, élesben már nem. Az utolsó talpon maradó nyer, akár gép is lehet. A kiesők a telefonjukról keverhetik a bajt: a Szalagon a következő csapdáról szavaznak, a többi pályán maguk dobnak be valamit a még játszók közé.

A **fognál** elfogynak a lépéseid. A következő körben legalább ötöst kell dobnod, a helyezésedért kapott lépés nem számít bele. Ha nem sikerül, legközelebb bárkinek elég a négyes, majd a hármas. Aki kitöri, testrészt kap, és rögtön továbblép. A többiek előtt is szabad az út.

Az **orr** három mezővel visszatüsszent. A **kereszt** műtétet jelent. Kapsz egy testrészt attól, akinek a legtöbb van. Ha te állsz az élen, te adsz a legkevesebbet gyűjtőnek.

A Páciens ébredése után hat pálya közül sorsolunk. Az előző döntő kimarad. Mindegyiken mást csinál a második gomb. A **Szalag** a darálóba húz. **A Páciens kezében** a cukorkát tartjátok magatoknál, és az utolsó pillanatban másra dobjátok. A **Fagyasztóban** jégkockává fújjátok egymást, és a gödörbe csúsztatjátok. A **Savtoronyban** egy nagy, álló küzdőtéren magatoktól pattogtok a sav fölött, egymás fejére zuhantok, oldalról pedig savágyúk lőnek. A **Nagymosásban** a forgó dobban futtok, és a szappan, amit a többiek alá dobsz, körbeér hozzád is, közben egy mosólabda gurul és pattog köztetek. A **Billenő tálca** arra dől, ahol többen álltok, és alatta sav van. [Képek és mérések](docs/PACIENS.md)

**A nagy csata.** A játszma közepén, sorsolás nélkül mindig ez jön: két csapat, három felvonás. Savtengeren ágyúztok egymás hajójára, éjszaka sárkányra nyilaztok, végül a Savkirály várát ostromoljátok óriásszikével, és a végső csapást mindenki együtt nyomja. A PRÓBA menüből külön is indítható.

**Mutációk.** Bármelyik minijáték elfajzhat: ilyenkor egyetlen szabálya megváltozik, a kezelése ugyanaz marad. A képernyő tetejéről zöld nyálka csorog, a próbakör pedig egy mondatban elmondja, mi más. A **Beállítások** alatt a **Mutációk** sorban választhatod, hogy sosem, néha (ez az alap) vagy mindig jöjjenek. A **Próba** menü **Mutációval** gombjával bármelyiket külön is kipróbálhatod.

**Biztonsági kamera.** Ha valaki látványosan kiesik, felrobban vagy lezuhan, a kör után lassítva visszajátsszuk. A többi játéknál rögtön az eredmény jön. A **szóköz** átugorja. A képekből a végeredménynél fotóalbum lesz, az **A** gomb nyitja, és egyetlen képként le is mentheted.

**Trutyi.** Az ünneplésnél és a tábla fölött a telefonodra koppintva trutyit dobhatsz a laptop képernyőjére. Néhány játékban a kieső bosszúból játék közben is dobálhat, ritkábban. Pontot nem ér.

**Kórlap.** Minden kör után orvosi leletet kapsz a telefonodra, a játszma végén pedig zárójelentést.

**Szilveszteri extrák.** A váróban és a végeredménynél a telefonra koppintva rakétát lőhetsz a laptop képernyőjére. Eltalálhatod vele a győztest, vagy az időnként átrepülő szerencsemalacot. A játszma végén mindenki kap egy újévi jóslatot a telefonjára. Ezek pontot nem érnek.

<table>
<tr>
<td width="50%"><img src="docs/kepek/lombik.jpg" alt="Instabil lombik"><br><b>Instabil lombik</b><br>Szedd sorozatban az aranyat, kerüld a savat, és fröccsents a többiekre.</td>
<td width="50%"><img src="docs/kepek/proba.jpg" alt="Dől a ház, a próbakör képernyője"><br><b>Próbakör</b><br>Minden játékot két mondat magyaráz el, és ki is próbálhatjátok.</td>
</tr>
<tr>
<td><img src="docs/kepek/gyoztes.jpg" alt="A győztes képernyője"><br><b>Győztes pillanat</b><br>Minden minijáték után, a végén pedig mindenkinek jut egy díj.</td>
<td><img src="docs/kepek/beallitasok.jpg" alt="A beállítások"><br><b>Beállítások</b><br>Három pályahossz, 0-5 gépi játékos, három nehézség.</td>
</tr>
</table>

<details>
<summary><b>Mind a 29 minijáték</b></summary>

| Játék | Feladat |
|---|---|
| Prés | Ugorj ki alóla minél később, de még időben |
| Zörög a lift | Csak zajban eresztheted le a hasad |
| Dől a ház | Foglalj ablakot, és lökd ki onnan a többieket |
| Szemdekázás | Fejeld tovább a szemgolyót |
| Trutyicsík | Hízlald a csíkod, és csald bele a többieket |
| Két kosár | Válassz titokban: a nehezebb kosár leszakad |
| Söprögető | Ugord át az egyre gyorsabb rudat |
| Utolsó talpon | Lökj le mindenkit az olvadó tablettáról |
| Defibrillátor | Tartsd a ritmust, amikor elhallgat a szív |
| Csurig | Tölts minél többet, de ne te futtasd ki |
| Csempejárat | Jegyezd meg az utat, a többi beszakad |
| Forró lombik | Add tovább, mielőtt nálad robban |
| Futószalag | Csak azt kapd el, ami a receptedhez kell |
| Kiömlött! | Ugorj, csússz, menekülj a hullám elől |
| Szkenner-teszt | Zöldnél fuss, pirosnál meg se moccanj |
| Mutagén-terítés | Fesd a saját színedre a padlót |
| Mutáns-kötélhúzás | Húzzátok a másik csapatot a savba, menetenként új csapatokkal |
| Instabil lombik | Gyűjts aranyat, és fröccsents savat |
| Zuhanórepülés | Zuhanj át a réseken, mielőtt a viharfelhő villáma megcsap |
| Röntgen | Találd ki elsőként, mit nyelt le a szörny |
| Gumikar | Lődd ki a gumikezed, amikor a színes fénycsíkod a kiszemelt lényre ér. Mindegyik alá oda van írva, mennyit ér: +1, +3, +5, az aranybogár +9, a bomba −4 |
| Csontdaru | Építsd a legmagasabb csonttornyot |
| Hol a béka? | Kövesd a négy álarc alatt bujkáló békát |
| Hörcsögkerék | Váltott lábbal taposs nyolcvanat, miközben a BAL és a JOBB helyet cserél |
| Kriokarate | Találd el a sáv közepét, de figyelj, néha gumi kerül a bakra |
| Klóncsirke | A szélhez igazítsd az ütést, a csirke úgyis visszajön reklamálni |
| Sugármosoda | Mosd le a világító koszt, aztán nézz fel az égre |
| Vágd ketté! | Felezz szemre, az utolsót pedig harmadold |
| Pukivacsora | Hallgasd meg Konort és Kolent, aztán tippeld meg sorban, mit ettek |

[Az új játékok képernyői és telefonjai](docs/kepek/uj-jatekok.jpg) · [Szabályok](docs/UJ-JATEKOK.md)

</details>

<details>
<summary><b>Mind a 29 mutáció</b></summary>

| Játék | Mutáció | Mi változik |
|---|---|---|
| Prés | TÜRELMETLEN PRÉS | A prés szinte azonnal lecsaphat, és már az első menetben is ijesztget. |
| Zörög a lift | HAZUDÓS LIFT | A lift szinte minden megálló előtt becsap: elhalkul, aztán mégis továbbzörög. |
| Dől a ház | SZÉDÜLŐ HÁZ | A ház minden menetben megfordul, úgyhogy a jó helyed mindig átkerül a túloldalra. |
| Szemdekázás | SZEMZÁPOR | A szemek repülés közben sokkal gyakrabban meggondolják magukat, és hármótól már az elején több jön. |
| Trutyicsík | TURBÓTRUTYI | Mindenki gyorsabban csúszik, és minden csepptől kétszer akkorát nő a csíkja. |
| Két kosár | TITKOS SÚLY | A súlyok csak az ugrás után zuhannak le, és senki sem tudja, melyik kosárba. |
| Söprögető | BOLOND KEVERŐ | A rúd folyton megáll és meggondolja magát, ráadásul hamarabb vadul meg. |
| Utolsó talpon | SZAPPANOS TABLETTA | Valaki beszappanozta a tablettát, ezért mindenki csúszik, mint a jégen. |
| Defibrillátor | SZÍVRITMUSZAVAR | A szív minden menetben sántít: rövid és hosszú dobbanások váltják egymást. |
| Csurig | GYŰSZŰLOMBIK | Feleannyi fér a lombikba, úgyhogy sokkal hamarabb kifut. |
| Csempejárat | HUNYORGÓ PADLÓ | A jó csempék alig egy pillanatra látszanak, de menet közben többször is felvillannak. |
| Forró lombik | IKERLOMBIK | Az elejétől két lombik jár körbe, kettesben pedig feleannyi ideig ég a kanóc. |
| Futószalag | EGÉRINVÁZIÓ | Gyorsabban megy a szalag, és hemzsegnek rajta az egerek. |
| Kiömlött! | SZÖKŐÁR | A hullám már a rajtnál vágtat, és rögtön vegyesen jönnek az akadályok. |
| Szkenner-teszt | BOLOND LÁMPA | A sárga hol rövid, hol hosszú, és néha piros helyett újra zöld jön utána. |
| Mutagén-terítés | TÜKÖRECSET | Az ecseted a pálya túloldalán is fest, pontosan veled szemben. |
| Mutáns-kötélhúzás | ZSÍROS KÁBEL | A kábel feleannyi húzástól is megindul, úgyhogy egy gyenge pillanat elég a bukáshoz. |
| Instabil lombik | LILA LÁZ | Folyamatosan jönnek a lila minták, és mindig arra fröccsen a sav, aki lemaradt róluk. |
| Zuhanórepülés | HURRIKÁN | Sokkal sűrűbben fúj a szél, és sokkal messzebbre sodor. |
| Röntgen | FALÁNK SZÖRNY | A szörny minden körben két tárgyat nyelt le, és mindkettőt el kell találnod. |
| Csontdaru | RÉSZEG DARU | A daru hol lomhán, hol kapkodva leng, ezért nem lehet megszokni az ütemét. |
| Gumikar | ARANYLÁZ | Egymás után röpködnek át az aranybogarak, mindegyikért kár volna lemaradni. |
| Hol a béka? | BOLHÁS BÉKA | A béka már az első menettől kezdve átugrik egy másik álarc alá. |
| Hörcsögkerék | BANÁNHULLÁM | Minden futamban sorra potyognak a banánhéjak, úgyhogy folyton meg kell állni. |
| Kriokarate | CIRKUSZI ELŐADÁS | Egyetlen sima jégtömb sincs: minden körben valami mutatvány jön. |
| Klóncsirke | GYORSTÜZELÉS | Öt dobás lesz, de mindegyikre csak négy másodperced van célozni. |
| Sugármosoda | SÁRBIRKÓZÁS | Minden kocsi egyenesen a sárgödörből jön, ezért szinte minden foltot háromszor kell átsúrolni. |
| Vágd ketté! | HARMADOLÓS | Most nemcsak az utolsót, hanem mindent két vonallal, három egyenlő részre kell vágni. |
| Pukivacsora | VISSZAFELÉ | A sort fordítva kell megadnod: az utolsó pukival kezdd, és az elsővel fejezd be. |

</details>

<details>
<summary><b>Billentyűk a laptopon</b></summary>

| Billentyű | Mit csinál |
|---|---|
| <kbd>Szóköz</kbd> | Indítás, tovább, a visszajátszás átugrása |
| <kbd>Esc</kbd> | Vissza a váróba. Futó játszmából csak a 2 másodpercen belüli második nyomás lép ki |
| <kbd>B</kbd> | Beállítások a váróban |
| <kbd>A</kbd> | Fotóalbum a végeredménynél |
| <kbd>Z</kbd> | Zene hangereje |
| <kbd>H</kbd> | Effektek hangereje |
| <kbd>M</kbd> | Némítás |
| <kbd>F</kbd> | Képfrissítés és válaszidő |

</details>

## 🛠 Fejlesztőknek

TypeScript, [three.js](https://threejs.org), WebSocket. A telefon méri a mozdulatokat, a szerver számolja a pontokat. Felépítés, tesztek és kiadás: **[docs/FEJLESZTES.md](docs/FEJLESZTES.md)**

Hibát találtál? [Jelezd itt](https://github.com/szalaisimon/selejtes-kiserletek-/issues/new/choose).
