# Fejlesztői leírás

## Futtatás forrásból

Node.js 22 vagy újabb kell hozzá.

```sh
npm ci
npm run build
npm start            # megnyitja a kijelzőt a böngészőben
npm start -- --gyors # kisebb grafikai terhelés
```

| Környezeti változó | Mire jó |
|---|---|
| `PORT` | Az első kipróbált port. Alapból 8080, foglaltság esetén a következő kilencet is megpróbálja. |
| `NO_OPEN=1` | Nem nyit böngészőt induláskor. |
| `GYORS=1` | Ugyanaz, mint a `--gyors`. |

## Tesztek

```sh
npm run check         # típusok
npm test              # szabályok, játszma, szerver (előtte npm run build)
npm run test:ui       # minden játék igazi böngészőben, Playwright kell hozzá
npm run test:telefon  # a telefon oldala: szakadás, több ujj, frissítés, képernyőméretek
npm run test:vip      # a VIP négy telefonnal, igazi böngészőben
npm run test:jatszma  # valós idejű játszma; `-- --vegig`: a döntőig, `-- --botok`: csupa bot
```

A táblát telefonok nélkül is megnézheted: indítás után nyisd meg a `/kijelzo?palya=mind&fo=4` címet.

## Felépítés
- `src/game/` a mechanikák, tiszta logika hálózat és grafika nélkül: mozgás, ugrás, lökés, tárgyak, terepelemek, pontozás.
- `src/server/world.ts` egy minijáték, `match.ts` a játszma (váró, próba, 3-2-1, játék, közös pálya, és a végén a döntő), `server.ts` a hálózat.
- `src/game/palya.ts` a közös pálya (a Páciens) szabályai: körmenet, dobás, útválasztás, jutalmak és sorsolás. `src/shared/palya.ts` a mezők és az állapot, `src/shared/palyaszoveg.ts` minden mondata.
- `src/display/palya.ts` a pálya képe, `palyafelirat.ts` a feliratai, `kocka.ts` a dobás merevtest-szimulációja, `kockak.ts` a tálca és a kockák.
- Próbaképek szerver nélkül: `/kijelzo?palya=dobas&fo=6` (a szakasz neve, lásd `src/display/palyaproba.ts`).
- `src/server/bots.ts` a gépi játékosok.
- `src/minigames/` a saját szabályú játékok (prés, két kosár, a `donto` a Selejtező): mindegyik külön mappa, benne szabály, állapot, kirajzolás.
- `src/shared/modes.ts` a játékok leírása: pálya, gombok, elemek, pontozás, idő, család. Új játék ide kerül. A sorsoló kihagyja az előző családot, ha van másik. Egyetlen családnál elég az előző játékot kihagyni. Szűkített listán mindig legalább két játék esélyes, hogy legyen miből sorsolni.
- `src/phone/`, `src/display/`, `public/` a két felület. `art/` a Blender-szkriptek, kimenetük a `public/models/`.

## VIP, hibák, kiegészítők

- Játszma magától sosem indul. Telefonról a `{ t: 'start' }` üzenettel csak a VIP indíthat, a váróból és a végeredménytől (`Match.startBy`). A laptop `next` üzenete továbbra is indít. A VIP az elsőként csatlakozott játékos. `Match.move` átviszi az új helyére, kiesés alatt megmarad, és a `releaseAfterMs` után a legrégebben csatlakozott, jelen lévő játékos örökli.
- Ha egy játék szabálya kivételt dob, a szerver a `Match.rescue` függvényt hívja. A minijáték az addigi pontokkal zárul, a próbában mindenki egyforma. A döntő ugyanazzal a pályával és életekkel újraindul, élesben rögtön a visszaszámlálással. `MAX_FAULTS`-nál több egymás utáni hiba a váróba visz. A konzolra a játék neve, a szakasz és a hiba is kikerül.
- A döntő induló életeit a `startLives` (`src/shared/palya.ts`) igazítja, a `Board.lives()` a gyűjtött érték marad. A `BoardState.lives` a számláló, a `BoardState.start` az induló élet.
- A bemelegítés végét a `Match.warmed` jegyzi meg. Csak az új döntő törli: a próba újraindulása és az új ember nem, az éles rajt pedig mindig kihagyja.
- Az újévi kiegészítők listája a `src/shared/kiegeszitok.ts`, a geometriájuk és figuránkénti helyük a `src/display/kiegeszitok.ts`. Mind a 12 darab betöltéskor készül, a csontokra kerül, és csak a láthatóságuk vált. A cilinder Monoklin a `mantle` csonton ül, mert az a fej lengő teteje.

## Tűzijáték, szerencsemalac, jóslat

- A telefon `raketa` üzenete a célt 0-1 közötti arányban küldi. A szerver csak a váróban és a végeredménynél (`Match.idle`) engedi át a kijelzőnek, telefononként legfeljebb 300 ms-onként. A rajz a `src/display/tuzijatek.ts` 2D-s vászna, amely üresen rejtve marad. Hogy ki kapott találatot, azt a kijelző dönti el (`Stage.struck`), és `talalat` üzenettel szól az érintett telefonnak. Pontot egyik sem ad.
- A malac csak akkor repül, ha van itt csatlakozott ember. A lelőtt malacokat a kijelző számolja, oldalfrissítéskor elölről.
- A jóslatok a `src/shared/joslat.ts` fájlban vannak, a végeredmény díjainak neve szerint. Új díjhoz jóslat is kell, ezt a `test/szilveszter.test.ts` ellenőrzi.

## Mutációk, kamera, trutyi, lelet

- A mutációk neve és egymondatos leírása a `src/shared/mutaciok.ts`. A szabály az `Arena.mutans` jelzőt olvassa a játék saját `rules.ts` fájljában, a `World.setMode` harmadik paramétere állítja. Mutáció nem kér új mozdulatot a telefonon, és a döntőknek nincs mutációjuk. Új játékhoz mutáció és lelet is kell, ezt a `test/mutacio.test.ts` őrzi.
- A `Match.elfajzik` dönti el, elfajzik-e a kör: „néha" állásban az első kör sosem, utána minden kimaradt kör növeli az esélyt. Saját véletlene van, ezért a játékok és a tábla sorsolása ugyanaz marad. A próba és az éles kör mindig egyforma.
- A visszajátszás a `src/display/kamera.ts`: kis képeket ment a vászonról egy körbeforgó tárba, legfeljebb 30-at másodpercenként. Ha egy mentés sokáig tart, ritkábban ment, és túl kevés kockánál a visszajátszás elmarad. Csak robbanást, kiesést és zuhanást játszik vissza, ütést egyedül a csempejáratban. Ahol ilyen nem volt, ott rögtön az eredmény jön, de az albumba akkor is kerül kép. A kijelző `film` üzenete közli a visszajátszás hosszát, a `Match` ennyivel nyújtja meg az ünneplést (`CELEBRATE`).
- A telefon `trutyi` üzenetét a `Match.trutyi` engedélyezi: `kor` az ünneplésnél és a táblán (a szabálynál és a csata bejelentésénél nem), `bosszu` játék közben annak a kiesőnek, akinek a játék már egy gombot sem hagyott. A kijelzőn fejenként legfeljebb négy folt van egyszerre. A szerver telefononként 350, bosszúnál 1500 ms-onként enged át egyet. A rajz a `src/display/trutyi.ts`.
- A leletek és a zárójelentés szövegei a `src/shared/lelet.ts` fájlban vannak. A kör eseményeiből és a helyezésből választ, és egy estén nem ismétel, amíg van új.

## A nagy csata

A játszma közepén fixen jön (`CSATA_KOR` a `src/shared/palya.ts`-ben: rövidben a 3., közepesben az 5., hosszúban a 6. kör után). Nem sorsolható, nem zárható ki és nem fajul el, ezért a `MODES` listán kívül áll, mint a döntő. Nem számít bele a sorsoló emlékezetébe sem.

- **Menete:** `vs` → háromszor `cim`, `megy`, `vege` → `sugar` → `robban` → `dij`, nagyjából 130 mp. Pont: 1 + 1 + 2 + 1, tehát az utolsó gombnyomásig fordítható. A döntetlen felvonás pontja továbbszáll a következőre. A felvonásonként változó gombot a `controls(slot)` adja.
- **Csapatok:** véletlen, egyforma létszám. Páratlannál a kisebb csapatba egy csontváz zsoldos áll be (`ki: -1`). A csapat jele zászló, mert a szín mindenhol a játékosé.
- **Fájlok:** `src/minigames/csata/state.ts` a közös geometria, ebből számol a szabály, és ugyanebből rajzol a kép, így a célvonal mindig igazat mond. `rules.ts` a szabály, `tenger.ts`, `eg.ts` és `var.ts` a három díszlet, `rajz.ts` a rajzfilmes eszköztár (lépcsős fény, tuskontúr, rajzolt robbanás). A feliratokat a `src/display/csatafelirat.ts` teszi a kép fölé.
- **Hangolás:** a hajó, a sárkány és a tornyok ellenállása létszám szerint a `rules.ts` tetején van. Nincs modellfájl, minden forma kódból készül betöltéskor.

## Beállítások, útvonal és döntő

- A váróban a Játékválasztó és a Próba nyitása közben a `choosing` üzenet miatt a VIP sem indíthat. A kijelző bontásakor a szerver is törli a zárolást.
- A külön döntő indítása `{ t: 'pick', id: 'donto', finalId }`. A `FINAL_IDS` elemei választhatók. Ha a mező hiányzik, a Szalag indul. Próba csak a váróból vagy egy másik próba helyett indítható, visszaszámlálás, játék és játszma közben a szerver elutasítja. Billentyű nem küld ilyen üzenetet, csak a Próba menü. A külön próba és ismétlése a `PRACTICE_LIVES` értéket használja. A táblás döntő pályáját és életeit továbbra is a szerver a játszma alapján határozza meg.
- A váró a böngésző `selejtes.options` kulcsába ment. Az `excluded` csak a kikapcsolt azonosítókat tárolja. A `Match.setOptions` csak váróban vagy a végeredménynél enged változtatni, és legalább három ismert játéknak bent kell maradnia. A régi `short: true` a rövid, a `short: false` a korábbi teljes, vagyis hosszú pálya. Új mentés nélkül a közepes indul.
- A `src/game/terv.ts` minden rajtnál új gráfot készít. A `plan.left` a rövid ágakon mért távolság. A szobák saját mezőazonosítót kapnak, ezért a mező száma nem alkalmas a hátralévő út kiszámítására. Lépéshez a `forward`, tüsszentéshez a `backward` kell, az adott bábu útválasztásaival. A külső rögzítési pontok és a `palyaadat.ts` változatlanok.
- A `src/display/szobak.ts` külön térben rajzolja a belső útvonalat: ő helyezi el a bábukat, a kamerát, a jeleket és az átúsztatást. A szobák a `src/display/szoba/` mappában vannak (`gyomor.ts`, `szaj.ts`, `agy.ts`), mindegyik megadja a mezők helyét (`hely`) és lejátssza a saját eseményét. A `kozos.ts` csúcsszínes, összeolvasztott darabjai (`Halom`) egyetlen, fényforrás nélküli anyagot használnak, ezért `?gyors=1` módban is ugyanígy néznek ki. Amíg szoba látszik, a testet nem rajzoljuk. Az eseményt a `Board.roomEvent` dönti el (`esemeny` szakasz, `event` mező), a kijelzőn az `at` ilyenkor már a végállapot. A figurák és a feliratok ugyanazt a `walkAt` órát használják. A `kijarat` után az `agy` indítja a külső ébredést. A `finalDraw` fennmarad a döntő sorsolása alatt, így a Páciens nem alszik vissza.
- Pályapróbához használd például a `/kijelzo?palya=gyomor&mp=1.5`, `/kijelzo?palya=szaj&mp=1.5` vagy `/kijelzo?palya=fog&fo=6` címet, a szobaeseményhez a `/kijelzo?palya=esemeny&szoba=agy&mp=2` címet (`gyomor`, `szaj` vagy `agy`). A `mag` paraméterrel ismételhető egy adott próba.
- A szerver a `src/shared/dontok.ts` listájából sorsol. A legutóbbi döntőt a `Match` tárolja a szerver következő újraindításáig. A minijátékok és a döntők ugyanazt a kártyadobot és hangidőzítést használják. A dob magától pörög, a kijelző csak akkor igazítja a szerver órájához, ha elcsúszott. Csökkentett mozgásnál (Windowson a kikapcsolt animációs effektusok vagy az akkumulátorkímélő) is ugyanúgy, folyamatosan csúszik. A sorsoló alatt a 3D-s tábla nem rajzolódik. Az előnézetek a `kepek/donto-<id>.jpg` fájlokból kerülnek a buildbe.
- A Szalag külön szabálya a `src/minigames/donto/rules.ts`. A Billenő tálca szabálya, botja és színpada a `src/minigames/donto/talca` mappában van. A közös `Actor` fizikáját használja vízszintes síkon, a dőlést a `felszin` függvény teszi hozzá, ezért a bot, a szabály és a kijelző ugyanazt a magasságot látja. A gombjait a `controls` adja: élőnek UGRÁS és LÖKÉS, kiesőnek BALRÓL és JOBBRÓL. A többi döntő ugyanígy épül fel, a saját mappájában: `kez`, `fagyaszto`, `torony`, `mosas`. Mindegyikben `state.ts` (méretek és állapot), `rules.ts` (szabály), `bot.ts` és `view.ts` van. A Nagymosás a dob valódi keresztmetszetében fut, a Savtorony oldalnézetben, egy helyben álló küzdőtéren (`PALYA`: hét rögzített polc, a letört visszanő), mindkettőnél az y a magasság. A bomba, a rugó, a bárd, a sav, a csontváz és a korom közös kelléke a `donto/kellek.ts` fájlban van. Minden döntő közös bemelegítéssel indul (`donto/bemutato.ts`): a `LECKEK` sorban, egyenként mutatja be a csapdákat, közben nincs életvesztés és áll a meccs órája, a végén 3-2-1. A feliratát a kijelző `#lecke` eleme írja ki. A rajt után a jelenetben nincs utasító szöveg, csak névtábla. A `bemutato.atugor()` ugorja át, tesztben, és élesben mindig. A próba a bemelegítésből és egy nyugodt első szakaszból áll. A `melyikDonto()` a kitöltött saját mezőből tudja, melyik nézet kell.
- A telefon ugyanazt a kart, ugrást és két szavazógombot használja. Ha a `vote` szöveg, a telefon azt írja a gombok fölé a szavazás kérdése helyett. Az egyidejű utolsó találat esetén a még bent lévők kapnak egy új esélyt. A győzelmet a szerver állapítja meg.

### Ismételhető mérések

```sh
node --import tsx test/meres.ts 25  # 2250 tábla és döntő, egyenlő esélyű minijáték-helyezések
node --import tsx test/estek.ts     # teljes meccsek a 90 kombináció lefedéséig
ROVID=1 GYORS=1 npm run test:jatszma -- --vegig
```

A `ROVID=1` böngészőpróba a régi formában mentett rövid beállítást tölti vissza. A `GYORS=1` csak a grafikai terhelést csökkenti, az órát nem gyorsítja. A [képes mérési lap](PACIENS.md) tartalmazza az átlagokat és a képernyőképeket.

## Szabályok, amiket tartunk
- Egy játék legfeljebb 2 mechanikát kér a telefonon (kemény határ: 3). Teszt őrzi.
- A 29 játékban a szerver pontoz. Az öt gesztusos játéknál a telefon helyben méri a mozdulatokat. A közös menetkezelő a `src/minigames/menet.ts`, a telefon órája és a beküldés a `src/phone/gesture.ts` fájlban van. [Üzenetek, időzítés, tesztek](UJ-JATEKOK.md)
- A játékosok saját színük és jelük alapján is azonosíthatók. A sorsoló színesen mutatja az esélyeseket.
- Nincs kamerarázás, és játék közben nincs név a fejek fölött.

## Kiadás

1. Írd át a verziót a `package.json` és a `package-lock.json` fájlban (`npm version 1.2.0 --no-git-tag-version`).
2. Frissítsd az újdonságokat a `.github/KIADAS.md` elején: ez lesz a kiadás leírása.
3. Told fel a `main` ágra.

A `Kiadás` munkafolyamat észreveszi, hogy ehhez a verzióhoz még nincs kiadás. Lefuttatja a teszteket, összerakja a windowsos és a linuxos csomagot, mindkettőt elindítva kipróbálja, majd közzéteszi őket.

A `Windows-próba` munkafolyamat kézzel indítható. A kiadott csomagot próbálja ki valódi Windowson: indítófájlok, tűzfal, telefonok, teljes játszma. Videokártya nélküli gépen fut, ezért a hosszú játszmák ott a lassúság miatt is megállhatnak.

Kézzel így készül csomag: `./package.sh linux <mappa>` vagy `./package.sh windows <mappa>`. A mappa a [nodejs.org](https://nodejs.org) oldalról letöltött, kicsomagolt Node.js.

## Grafika

A kijelző célzott képeihez fordítás után futtasd a `KEPEK=/tmp/proba node --import tsx test/probakepek.mjs` parancsot. A végén opcionálisan felsorolhatod a játékazonosítókat. A Playwright rögzített magú World állapotokat küld a kijelzőnek. Ez a próba az elrendezést mutatja, a hálózati ellenőrzésre a `test:ui` és a `test:telefon` szolgál.

A kültéri helyszínek közös kelléktára az `art/labor/kulter.py` (ég, fa, felhő, szikla, víz, tűz, hó, kerítés, SELEJT-pecsét), a futtatása mintalapot készít. A jeleneteik az `art/labor/helyszin_<id>.py` fájlokban vannak, például `python art/labor/helyszin_csirke.py`. A `LABOR_KI=<mappa> LABOR_SZEL=960` gyors próbaképet ad a játék mappáján kívülre. A kamera számai a játék nézetében lévő `Shot` értékeivel egyeznek.

A laborban maradt játékok hátterét játékonként külön Blender-folyamattal lehet újrasütni a gyökérből, például `blender -b -t 6 -P art/labor/probak.py -- beka`. A többi azonosító `kerek`, `karate`, `csirke`, `mosoda`, `vagas` és `puki`. A kamera párja a `src/minigames/asztal.ts` fájlban van. A háttereket a `backdrop()` tölti be. A szörnyek, a feliratok és a mozgó tárgyak a Three.js jelenet részei.

A Pukivacsora két sztárja ugyanabból a szobrászműhelyből való, mint a hat játékos (`art/labor/alanyok.py`): tojástest, egy óriási szem, kidomborodó bordák, élesen kivágott minta, csontváz. Újrasütésük a gyökérből:

| Parancs | Mit készít |
| --- | --- |
| `.venv-blender/bin/python art/labor/sztarok.py` | `labor/konor.glb` és `labor/kolen.glb` |
| `.venv-blender/bin/python art/labor/vacsora.py` | `labor/puki.glb`: a felhők, az ételek, a talpas tál és a bura |

Egy-egy darabot névvel is kérhetsz, például `sztarok.py konor`. A `SZTAR_KEP=<mappa>` ellenőrző képet is ment. A modellekben nincs mozdulat: a csontokat a `src/minigames/puki/szorny.ts` mozgatja rugókkal, hogy minden puki a hangjával egy ütemben legyen. A felhőket és a tányérokat a `kellek.ts` kezeli.

A tizenkét hangfajta receptje, szörnyenként külön hangolva, a `src/display/pukik.ts` fájlban van. Úgy születnek, mint az igaziak: a `pfr()` apró légcsomagokat présel ki, amelyek lassan nyílnak és csattanva zárulnak, a `hasa()` pedig a test zengését adja hozzá. Az ütem, a dallam és a szín fajtánként más, a magasság és a tempó szörnyenként. A `PRUTY` ütemlistára a szörny is ugrál. Ezek a `FELADVANY` halmaz tagjai a `sound.ts`-ben, ezért a hangkeverő sosem ritkítja és nem hangolja el őket. Az ételek, hangok és felhők listája, az ételek neve és a telefonon is látható rajza a `src/shared/etelek.ts` fájlban van. Új elem a lista végére kerülhet, az első öt hang helye kötött. Az aznapi párosítást az `src/minigames/puki/etlap.ts` sorsolja, a hét új étel és hét új felhő hálóját betöltéskor a `formak.ts` számolja ki.

A Gumikar pályája, a SIMOGATÓ, élő jelenet, nincs hozzá Blender-kép: a tálcát és a pultot a `src/minigames/gumikar/hatter.ts` rakja össze egyetlen hálóba. A gumikart, a kesztyűt és a célzófényt a `kar.ts`, a lényeket és az értékjelvényüket a `creatures.ts` rajzolja. Azt, hogy kit találna el a lövés, a `state.ts` `first()` függvénye mondja meg: ebből dolgozik a szabály, a gépi játékos és a célzófény is, ezért a fény mindig arra mutat, amit a kéz tényleg elkap. A lények színe szándékosan fakó, telített szín csak a játékosé.

A Zuhanórepülés, a Röntgen és a Csontdaru csak prémium változatban készült. A Röntgen és a Csontdaru képének forrása az `art/labor/ujak.py`, a Zuhanórepülés ege élő jelenet (`src/minigames/zuhanas/eg.ts`). A modelleket és a háttereket az `art/` mappa Python-szkriptjei készítik Blenderrel (`bpy`). A kimenet a `public/models/` és a `public/premium/` mappába kerül. A játék futtatásához ezek nem kellenek. Új prémium pályához a `src/display/graphics.ts` listájába kell egy sor.

### Folyamatos mozgás

- A `src/display/sima.ts` a játék frissítése és a rajzolás között dolgozik. Ami a `root` alatt látszani kezd, kinő, ami eltűnik, elzsugorodik, amit odébb tettek, elfordítottak vagy egyformán átméreteztek, odacsúszik. A játék a következő képkockában a saját értékeit kapja vissza. Teszt: `test/sima.test.ts`.
- Nem simít példányosított hálót, színt, átlátszóságot, feliratot, lapulást és egytengelyű nyújtást: ezeket a játék nézete mozgatja. `userData.nyers = true` egy egész ágat kihagy. Ez kell a lövedékekre, robbanásokra és az időzítést jelző gyűrűkre.
- Listát azonosító szerint párosíts a modellekhez (`parosit` a `donto/kellek.ts`-ben), ne sorszám szerint. Különben egy kieső elem után a modellek gazdát cserélnek, és a simítás ezt mozgásnak látja.
- A figurák mozdulatait a `stage.ts` `play` és `atuszik` függvénye súlyozza, a kétkezes fogást a `fogas.ts` `fog` függvénye.
- Két képernyő között az `atmenet.ts` húzza el a régi képet. A csata felvonásai között a `csatafelirat.ts` függönye takar.

### A tábla (Páciens)

A tábla fénye a textúrákba van sütve, ezért gyenge gépen is gyors. Erre élő fények kerülnek a böngészőben:

| Fájl | Mit csinál |
| --- | --- |
| `src/display/elobor.ts` | A sütött anyagok élő fényei: nedves csillanás, lüktető erek, műtőlámpa, villám, lépéshullám. |
| `src/display/palyadiszlet.ts` | A mozgó díszlet: lángok, csövek, láncok, vihar az ablakban, padlóköd, pók. |
| `src/display/villamok.ts`, `src/display/parazs.ts` | Elektromos ívek és izzó pontok, fajtánként egyetlen rajzolásból. |
| `src/display/palyaadat.ts` | A mezők és az élő díszlet helye. Kézzel ne írd, a `terkep` lépés készíti. |

Gyenge gépen a `BoardScene.reszletes(false)` kikapcsolja a csillanást, a ködöt és a port. A játékhoz kellő jelek mind maradnak.

Újrasütés csak akkor kell, ha a szörny vagy a terem változik. Python 3 és ezek a csomagok kellenek hozzá egy `.venv-blender` környezetben: `bpy` (5.1.2 verzióval készült), `numpy`, `scipy`, `scikit-image`, `pillow`. A lépések a projekt gyökeréből:

1. `npx tsx art/labor/paciens_mezok.ts`: a mezők listája a szkripteknek.
2. `python art/labor/paciens_modell.py <lépés>`, sorban: `halo`, `reszletek`, `uv`, `csont`, majd `sut Bor 3072`, `sut Ruha 3072`, `sut Reszlet 1536`, végül `exportj 1024`. Csak a szörny változásakor kell. Utána töröld az `art/labor/ki/paciens/_kesz.blend` fájlt, hogy az új test kerüljön a díszletbe.
3. `python art/labor/paciens_palya.py terkep`: a `palyaadat.ts`.
4. `python art/labor/paciens_palya.py test 2048 20`: a testre sütött fény.
5. `python art/labor/paciens_palya.py asztal 2048 16`: a terem. Darabonként is megy, a végére írt `agy`, `terem`, `kellek`, majd `ossze` szóval.
6. `python art/labor/paciens_osszerak.py`: a `public/models/labor/` kész fájljai. A fényerő és a színerő az elején álló `KIDOLGOZ` táblában állítható, ahhoz nem kell újra sütni.

Gyors ellenőrző kép sütés nélkül: `python art/labor/paciens_palya.py kep egesz` (vagy `fej`, `agy`, `has`, `lab`, `kar`), a kimenet az `art/labor/ki/paciens/kepek/` mappába kerül.


## Hangkeverés

A kijelző a `public/hang` mappából tölti be az effektpárokat. Minden WAV két azonos hosszúságú változatot tartalmaz. Újragyártásukhoz a `FORRAS.txt` szerinti három Kenney-csomagot külön mappákba kell kicsomagolni, majd a közös szülőmappával futtatni a `python3 art/hang.py <mappa>` parancsot. A játék futtatásához és fordításához elegendőek a mellékelt WAV-fájlok.

A `src/display/sound.ts` lejátszás előtt külön illeszti a két változat hangerejét. A `Voices` ritkítja a közös hangokat, az ütem és a veszélyjelzés elsőbbséget kap. Gumikarban a próba effektek nélkül megy. Élesben két bombahang között legalább két másodperc telik el, az aranybogár külön jelzést kap. A `src/display/zene.ts` a két eredeti felvétel közötti átmenetet és a hangszínt kezeli. A nagy csatának saját zenéje van: a `src/display/csatazene.ts` három egyforma hosszú, együtt induló réteget kever (`mely`, `kurt`, `kar`), felvonásonként eggyel többet, a végső sugárnál a `sugar` fájlra vált, a robbanás alatt csend van, utána a `diadal` szól egyszer. A fájlokat hangszerminta nélkül a `python3 art/zene/csata.py public/zene` számolja (numpy és ffmpeg kell hozzá, a játék futtatásához nem). Levett vagy hiányzó zenénél a `hadidob` adja az ütemet. A böngésző megjegyzi mindkét csatorna hangerejét. A `src/display/alaphang.ts` két játéknak (Hol a béka?, Hörcsögkerék) ad halk hátteret az effektcsatornán. Új hang az `EFFECTS` lista végére kerüljön, mert a sorszám adja a hang véletlen magját.
