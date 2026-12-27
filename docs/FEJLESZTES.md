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
- `src/shared/modes.ts` a játékok leírása: pálya, gombok, elemek, pontozás, idő, család. Új játék ide kerül. Egymás után sosem jön kettő ugyanabból a családból.
- `src/phone/`, `src/display/`, `public/` a két felület. `art/` a Blender-szkriptek, kimenetük a `public/models/`.

## Szabályok, amiket tartunk
- Egy játék legfeljebb 2 mechanikát kér a telefonon (kemény határ: 3). Teszt őrzi.
- A 28 játékban a szerver pontoz. Az öt gesztusos játéknál a telefon helyben méri a mozdulatokat. A közös menetkezelő a `src/minigames/menet.ts`, a telefon órája és a beküldés a `src/phone/gesture.ts` fájlban van. [Üzenetek, időzítés, tesztek](UJ-JATEKOK.md)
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

Az új hat hátteret játékonként külön Blender-folyamattal lehet újrasütni a gyökérből, például `blender -b -t 6 -P art/labor/probak.py -- beka`. A többi azonosító `kerek`, `karate`, `csirke`, `mosoda` és `vagas`. A kamera párja a `src/minigames/asztal.ts` fájlban van. A háttereket a `backdrop()` tölti be. A szörnyek, a feliratok és a mozgó tárgyak a Three.js jelenet részei.

A Gumikar saját tenyésztőgépe az `art/labor/gumikar.py` szkripttel készül. A Blender és a játék kamerájának azonos beállításokkal kell futnia. A képre a `src/minigames/gumikar/view.ts` illeszti rá a kijelzőket és a karokat. Az animált lényeket a `creatures.ts` testrészenként, négy közös rajzolási hívással jeleníti meg.

A Zuhanórepülés, a Röntgen és a Csontdaru csak prémium változatban készült, a képeik forrása az `art/labor/ujak.py`. A modelleket és a háttereket az `art/` mappa Python-szkriptjei készítik Blenderrel (`bpy`). A kimenet a `public/models/` és a `public/premium/` mappába kerül. A játék futtatásához ezek nem kellenek. Új prémium pályához a `src/display/graphics.ts` listájába kell egy sor.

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

A `src/display/sound.ts` lejátszás előtt külön illeszti a két változat hangerejét. A `Voices` ritkítja a közös hangokat, az ütem és a veszélyjelzés elsőbbséget kap. Gumikarban a próba effektek nélkül megy. Élesben két bombahang között legalább két másodperc telik el, az aranybogár külön jelzést kap. A `src/display/zene.ts` a két eredeti felvétel közötti átmenetet és a hangszínt kezeli. A böngésző megjegyzi mindkét csatorna hangerejét.
