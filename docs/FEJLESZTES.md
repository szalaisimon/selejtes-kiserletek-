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
- A szerver dönt mindenről, a telefon csak bemenetet küld, és mindig azt mutatja, amit a szerver mond.
- A játékosok saját színük és jelük alapján is azonosíthatók. A sorsoló színesen mutatja az esélyeseket.
- Nincs kamerarázás, és játék közben nincs név a fejek fölött.

## Kiadás

1. Írd át a verziót a `package.json` és a `package-lock.json` fájlban (`npm version 1.1.0 --no-git-tag-version`).
2. Told fel a `main` ágra.

A `Kiadás` munkafolyamat észreveszi, hogy ehhez a verzióhoz még nincs kiadás. Lefuttatja a teszteket, összerakja a windowsos és a linuxos csomagot, mindkettőt elindítva kipróbálja, majd közzéteszi őket.

Kézzel így készül csomag: `./package.sh linux <mappa>` vagy `./package.sh windows <mappa>`. A mappa a [nodejs.org](https://nodejs.org) oldalról letöltött, kicsomagolt Node.js.

## Grafika

A Zuhanórepülés, a Röntgen és a Csontdaru csak prémium változatban készült, a képeik forrása az `art/labor/ujak.py`. A modelleket és a háttereket az `art/` mappa Python-szkriptjei készítik Blenderrel (`bpy`). A kimenet a `public/models/` és a `public/premium/` mappába kerül. A játék futtatásához ezek nem kellenek. Új prémium pályához a `src/display/graphics.ts` listájába kell egy sor.
