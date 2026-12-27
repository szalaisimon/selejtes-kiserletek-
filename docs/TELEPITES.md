# Telepítés és hibaelhárítás

[Windows](#windows) · [Linux](#linux) · [macOS](#macos) · [A telefon nem csatlakozik](#a-telefon-nem-csatlakozik) · [Egyéb gondok](#egyéb-gondok)

## Mi kell hozzá?

- Egy laptop vagy számítógép: 64 bites Windows 10/11, Linux (x64) vagy macOS
- Egy friss Chrome, Edge vagy Firefox a laptopon
- Játékosonként egy telefon, bármilyen böngészővel
- Közös wifi. Internet csak a letöltéshez kell.

## Windows

1. Töltsd le a [**Selejtes-Windows.zip**](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Windows.zip) fájlt.
2. Kattints rá jobb gombbal, és válaszd **Az összes kibontása** lehetőséget. A zipen belülről nem indul el.
3. Nyisd meg a `selejtes-kiserletek` mappát, és kattints duplán az **`INDITAS.bat`** fájlra.
4. Ha a Windows kék „A Windows megvédte a számítógépét” ablakot mutat, kattints a **További információ**, majd a **Futtatás mindenképpen** gombra. Azért jelenik meg, mert a csomag nincs digitálisan aláírva.
5. Ha a tűzfal rákérdez, engedélyezd a hozzáférést **magánhálózaton**.

Kilépéshez zárd be a fekete ablakot. Eltávolításhoz elég törölni a mappát. Ha futtattad a `TUZFAL-ENGEDELYEZES.bat` fájlt, a „Selejtes kiserletek” szabályt a Windows tűzfal beállításaiban törölheted.

## Linux

Egyetlen paranccsal:

```sh
curl -L https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Linux.tar.gz | tar xz && ./selejtes-kiserletek/inditas.sh
```

Vagy kézzel:

1. Töltsd le és csomagold ki a [**Selejtes-Linux.tar.gz**](https://github.com/szalaisimon/selejtes-kiserletek-/releases/latest/download/Selejtes-Linux.tar.gz) fájlt.
2. Nyiss terminált a `selejtes-kiserletek` mappában, és futtasd: `./inditas.sh`

Kilépéshez nyomj <kbd>Ctrl</kbd>+<kbd>C</kbd>-t. Eltávolításhoz elég törölni a mappát.

## macOS

Kész csomag nincs, de forrásból indítható. Telepítsd a [Node.js](https://nodejs.org) 22-es vagy újabb változatát, majd a Terminálban:

```sh
git clone https://github.com/szalaisimon/selejtes-kiserletek-.git
cd selejtes-kiserletek-
npm ci
npm run build
npm start
```

## A telefon nem csatlakozik

Ebben a sorrendben próbáld:

1. **Azonos wifi.** A telefon és a laptop ugyanazon a hálózaton legyen, és ez ne vendégwifi legyen. A telefonon kapcsold ki a mobilnetet.
2. **Tűzfal.**
   - Windows: kattints duplán a `TUZFAL-ENGEDELYEZES.bat` fájlra. Csak ezt a játékot engedi be, és csak a helyi hálózatról. Ha áthelyezed a mappát, futtasd újra.
   - Ubuntu, Linux Mint: `sudo ufw allow 8080:8089/tcp`
   - Fedora: `sudo firewall-cmd --add-port=8080-8089/tcp`
3. **VPN.** Kapcsold ki a laptopon és a telefonon is.
4. **Másik hálózat.** Ha a QR-kód alatt látod a „Másik hálózat” feliratot, kattints rá, és olvasd be az új kódot.
5. **Kézi cím.** Írd be a telefon böngészőjébe a QR-kód alatti címet, `http://` kezdettel.
6. **Hotspot.** Kapcsolj be hotspotot az egyik telefonon, és mindenki, a laptop is, arra csatlakozzon.

A `localhost` cím csak a laptopon működik, a telefonon nem.

## Egyéb gondok

| Jelenség | Megoldás |
|---|---|
| Akadozik a kép | Windowson az `INDITAS-GYORS.bat`, Linuxon az `./inditas.sh --gyors` kisebb terheléssel indít. A váróban a GRAFIKA legyen KLASSZIKUS. |
| Nincs hang | Kattints egyszer a játékba, mert a böngésző csak ezután engedi a hangot. Az <kbd>M</kbd> némít, a <kbd>Z</kbd> a zenét, a <kbd>H</kbd> a játékhangokat szabályozza. |
| „A böngésző nem tud 3D-t megjeleníteni” | Kapcsold be a böngészőben a hardveres gyorsítást, vagy próbáld Chrome-ban. |
| Nem nyílik meg a böngésző | Másold be a terminálban vagy a fekete ablakban a `Laptop:` mellett látható címet. |
| Megszakadt egy telefon | Nyisd meg újra ugyanazt az oldalt. A helyed egy percig foglalt marad, addig gép játszik helyetted. |

Nem segített? [Nyiss egy hibajegyet](https://github.com/szalaisimon/selejtes-kiserletek-/issues/new/choose).

> A játék szervere a helyi hálózaton bárkinek elérhető, ezért csak megbízható hálózaton futtasd, és ne tedd ki az internetre.
