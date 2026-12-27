# Hat új kísérlet a tervezett 1.4.0-hoz

A választóban 28 játék van, négy oszlopban. A gépen elég a játék betűjét megnyomni. A próbakörben ugyanazt lehet kipróbálni, amit az éles körben kér a telefon.

[Hat új és négy korábbi játék a kijelzőn és a telefonon](kepek/uj-jatekok.jpg)

| Gomb | Játék | Mit érdemes figyelni? |
| --- | --- | --- |
| J | Hol a béka? | Öt menetben 4, 6, 8, 10 és 12 csere jön. A negyediktől a béka egyszer átugrik. Öt másodpercig módosíthatod a tippedet. A végén a színes korongok elárulják, ki mire fogadott. A jó tipp 2 pont, az utolsó 4. |
| K | Hörcsögkerék | Három futam, egyenként 80 lépés vagy 20 mp. Ha kétszer ugyanazt a lábad használod, 0,6 mp-ig átfordulsz. A célfotó a győztes idejét és a lemaradást mutatja. Aki nem ért célba, annál a lépésszám számít. |
| L | Kriokarate | Tíz ütésre egyenként 3 mp van. A zöld sáv 1, a közepe 2 tömböt ér. Három rontás után a kéz jégbe fagy. A kiszabaduló gumikacsa a szomszéd fejére is érkezhet. Minden tömb 1 pontot ér, az utolsó ütésnél is. |
| X | Klóncsirke | Háromszor 7 mp alatt állítsd be a szöget 10 és 80 fok között. A kezdősebesség 30, a gravitáció 20. A szél −15 és +15 közötti vízszintes gyorsulás, a gép mögött 0 métert mérünk. A legrövidebbet repülő csirke visszajön reklamálni. |
| C | Sugármosoda | Háromszor 12 mp. A sárhoz egy, a világító folthoz három áthúzás kell. A galamb 8 mp-nél minden autóra ugyanoda pottyant. Azonos tisztaságnál az utolsó sikeres törlés ideje dönt. A legkoszosabb autó gazdája is kap egy öblítést. |
| V | Vágd ketté! | Ötször 8 mp. A pont 10-ből indul, ebből az 50%-tól mért eltérés jön le százalékpontban, legfeljebb 10. Fél százalékponton belül +3 és SEBÉSZ! A piócát két, a rajzfelületen nem kereszteződő vonallal kell harmadolni. A legnagyobb eltérés számít, a bónusszal együtt duplázva. |

A futásban, a csirkereptetésben és a mosásban minden megelőzött ellenfél egy pontot ér, a harmadik menetben kettőt. A holtversenyben állók egymásért nem kapnak pontot. A kilépő helyét nem számoljuk bele. A látványos balszerencse önmagában nem változtat az eredményen.

## Mit kellett hangolni?

A tervezett menetszámokat, időket és pontokat megtartottuk. A botok közti különbséget négy helyen szűkítettük. A mosodában az első változattal a nehéz botok mind a 100 vegyes futamot megnyerték.

| Paraméter, könnyű / közepes / nehéz | Első próba | Végső érték |
| --- | --- | --- |
| Futó alaptempó, lépés/mp | 3,8 / 5,25 / 6,65 | 4,15 / 5,25 / 6,1 |
| Ütés legnagyobb időhibája, ms | 252 / 139 / 78 | 217 / 139 / 100 |
| Mosások közti alapidő, mp | 0,69 / 0,53 / 0,42 | 0,61 / 0,52 / 0,48 |
| Vágás legnagyobb oldalhibája a rajz szélességének százalékában | 8 / 4 / 1,65 | 7 / 4 / 2,45 |

A játékonkénti biztonsági időkorlát 89 mp. A vágások bemutatása fejenként 1,04 mp, összesen legalább 2 mp. A szerver a részek területét az elforgatott kontúrból számolja, az azonos oldalra eső külön darabokat összeadja. A pontokat századpontig tartja nyilván. A kijelzett egész százalékok összege mindig 100.

## Mérések

A `test/minigames/egyensuly.test.ts` játékonként 100 azonos erősségű és 100 vegyes, hatfős játszmát futtat. A vegyes csoportban minden fokozatból ketten játszanak, a fokozatok helye körbejár. Holtversenynél a győzelem megoszlik. A helyek szerinti összehasonlításhoz használt χ²-mutató ellenőrzési küszöbe 15,09. Egyik játék sem lépte át. Ez a próba nem zár ki minden kisebb helyzeti előnyt.

| Játék | Helyek szerinti χ² | Nehéz botok részesedése a vegyes győzelmekből | Leghosszabb botjáték |
| --- | ---: | ---: | ---: |
| Hol a béka? | 0,76 | 74,17% | 83,18 mp |
| Hörcsögkerék | 4,73 | 91% | 75,85 mp |
| Kriokarate | 5,12 | 86% | 55,83 mp |
| Klóncsirke | 3,88 | 83,5% | 37,55 mp |
| Sugármosoda | 9,83 | 94% | 50,95 mp |
| Vágd ketté! | 2,48 | 88% | 62,22 mp |

## Telefon és hálózat

Az öt új gesztusnál a telefon saját órája mér. A végleges üzenet `{ t: 'submit', of, v }`. Futásnál, szögállításnál és mosásnál 250 ms-onként `progress` frissíti a látványt és a saját visszaállítási pontot. A részállásért nem jár pont. A szerver ellenőrzi a menetazonosítót, az időt, a tömb hosszát és a számok tartományát. A határidő után 700 ms-ig fogadja az úton lévő választ. Ha mindenki végzett, azonnal jön a bemutató. A játék megbízható helyi hálózatra készült, a szerver az egyes érintéseket nem tudja utólag rekonstruálni.

A vágásból csak az éppen bemutatott játékos vonala kerül a közös állapotba, a legrosszabb eredménytől haladva a legjobb felé. A szerver a már beküldött választ csak a saját telefonnak adja vissza. A pióca első vonala a másodikig helyben marad, ezért teljes lapújratöltéskor újra kell húzni.

A szabálytesztek ellenőrzik a 300 ms késéssel küldött választ, a holtversenyt, a kilépést és a válasz nélkül végigfutó 2–6 fős játékokat. A böngészős próbák Chromiumban, emulált telefonokon futnak. A képes lapon a kijelző és a telefon külön felvételek, eltérő játékhelyzeteket mutathatnak. Az első három sor az új játékoké, az utolsó kettő a korábbiaké.
