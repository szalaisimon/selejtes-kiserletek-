"""A nagy csata zenéje, hangszerminta nélkül, számolva. Futtatás: python3 art/zene/csata.py kimenet/ (numpy és ffmpeg kell hozzá)

Három réteg egyforma hosszú és együtt indul (mely, kurt, kar): felvonásonként eggyel több szól. A `sugar` a végső nyomkodás alá megy,
a `diadal` egyszer szól a végén. Minden réteg körbeér: a zengés is a ciklus elejére fordul vissza, a fájl elején és végén pedig
a ciklus folytatása áll (`ELO`), így a lejátszó tetszőleges ponton összeérhet.
"""
import subprocess, sys, os
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
ELO = 0.25  # ennyi mp ráhagyás a ciklus előtt és után


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


NEVEK = {'C': 0, 'C#': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'Bb': 10, 'B': 11}


def h(nev):
    return NEVEK[nev[:-1]] + 12 * (int(nev[-1]) + 1)


class Szalag:
    """Sztereó sáv, amelyben minden, ami túllóg a végén, az elejére kerül vissza."""

    def __init__(self, mp, kor=True):
        self.n = int(round(mp * SR))
        self.kor = kor
        self.d = np.zeros((2, self.n))

    def rak(self, x, mp, ero=1.0, pan=0.0):
        i = int(round(mp * SR))
        l, r = np.cos((pan + 1) * np.pi / 4) * 1.2, np.sin((pan + 1) * np.pi / 4) * 1.2
        if self.kor:
            idx = (i + np.arange(len(x))) % self.n
            np.add.at(self.d[0], idx, x * ero * l)
            np.add.at(self.d[1], idx, x * ero * r)
        else:
            if i < 0:
                x, i = x[-i:], 0
            k = min(len(x), self.n - i)
            if k > 0:
                self.d[0, i:i + k] += x[:k] * ero * l
                self.d[1, i:i + k] += x[:k] * ero * r


def szuro(x, lent=0.0, fent=20000.0, meredek=4):
    """Fázismentes sávszűrő a frekvenciatartományban."""
    n = len(x) + 2048
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = 1 / np.sqrt(1 + (f / fent) ** (2 * meredek))
    if lent > 0:
        g = g * (1 - 1 / np.sqrt(1 + (f / lent) ** (2 * meredek)))
    return np.fft.irfft(X * g, n)[:len(x)]


def ido(mp):
    return np.arange(int(mp * SR)) / SR


def bur(mp, fel, le):
    """Felfutás és lecsengés, kerek éllel."""
    t = ido(mp)
    return np.minimum(1, t / fel) ** 0.7 * np.minimum(1, np.maximum(0, mp - t) / le) ** 1.3


# --- Hangszerek ---
def taiko(m=0.0, ero=1.0, nagy=True):
    mp = 1.5 if nagy else 0.7
    t = ido(mp)
    f0, f1, tau = (55, 120, 0.045) if nagy else (110, 205, 0.03)  # a dob A-ra hangol: a menet majdnem minden akkordjában benne van, vagy kvintje
    k = 2 ** (m / 12)
    fazis = 2 * np.pi * np.cumsum((f0 + (f1 - f0) * np.exp(-t / tau)) * k) / SR
    test = np.sin(fazis) * np.exp(-t / (0.34 if nagy else 0.15))
    for f, a, d in [(1.5, 0.3, 0.07), (2.0, 0.26, 0.06), (2.67, 0.14, 0.04), (4.0, 0.1, 0.03)]:
        test += a * np.sin(2 * np.pi * f0 * f * t + rng.uniform(0, 6)) * np.exp(-t / d)
    csatt = szuro(rng.standard_normal(len(t)), 300, 3400 if nagy else 5200, 2) * np.exp(-t / 0.014) * 1.5
    bor = szuro(rng.standard_normal(len(t)), 60, 420, 2) * np.exp(-t / 0.07) * 1.1
    return np.tanh((test * 1.1 + csatt * (0.5 + 0.7 * ero) + bor) * (0.7 + 0.9 * ero)) * ero


def pergo(ero=1.0):
    t = ido(0.32)
    x = szuro(rng.standard_normal(len(t)), 900, 7500, 2) * np.exp(-t / 0.055) * 1.2
    x += np.sin(2 * np.pi * (185 + 60 * np.exp(-t / 0.012)) * t) * np.exp(-t / 0.05) * 0.8
    return np.tanh(x * 1.4) * ero


def bot(ero=1.0):
    t = ido(0.16)
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1240, 0.8, 0.018), (2130, 0.5, 0.012), (690, 0.5, 0.022)])
    return (x + szuro(rng.standard_normal(len(t)), 1500, 8000, 2) * np.exp(-t / 0.006)) * ero


def cintanyer(mp=3.2, ero=1.0, dagad=0.0):
    t = ido(mp)
    x = np.zeros(len(t))
    for _ in range(34):
        f = rng.uniform(2400, 11500)
        x += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / rng.uniform(0.25, 1.1)) * 0.07
    x += szuro(rng.standard_normal(len(t)), 3800, 13000, 2) * (0.5 * np.exp(-t / 0.55) + 0.7 * np.exp(-t / 0.05))
    if dagad:
        x = szuro(rng.standard_normal(len(t)), 2500, 12000, 2) * (t / mp) ** 2.6 * np.minimum(1, (mp - t) / 0.05)
    return x * ero * 1.1


FUR = {}


def fureszek(f, mp, szolam=6, elhang=9, vib=5.4, melyseg=0.0035, kesik=0.15):
    """Vonóskar: több, picit elhangolt fűrészfog, külön rezgéssel. Tükröződés ellen felhangokból építve."""
    t = ido(mp)
    x = np.zeros(len(t))
    felso = max(1, min(40, int(9000 / f)))
    for _ in range(szolam):
        d = 2 ** (rng.normal(0, elhang) / 1200)
        v = 1 + melyseg * np.sin(2 * np.pi * rng.uniform(vib - 0.5, vib + 0.5) * t + rng.uniform(0, 6)) * np.minimum(1, t / kesik)
        fz = 2 * np.pi * np.cumsum(f * d * v) / SR + rng.uniform(0, 6)
        z = np.exp(1j * fz)
        a, p = np.zeros(len(t)), np.ones(len(t), complex)
        for n in range(1, felso + 1):
            p = p * z
            a += p.imag / n
        x += a
    return x / szolam


def spicc(m, mp, ero=1.0, fenyes=1.0):
    """Rövid, pattanó vonás."""
    kulcs = (m, round(mp, 3), round(ero, 2), round(fenyes, 2))
    if kulcs not in FUR:
        x = fureszek(hz(m), mp + 0.12, 6, 10, melyseg=0)
        t = ido(mp + 0.12)
        env = np.minimum(1, t / 0.009) * np.exp(-t / (mp * 0.62)) * np.minimum(1, (mp + 0.12 - t) / 0.05)
        vonas = szuro(rng.standard_normal(len(t)), 1200, 5200, 2) * np.exp(-t / 0.018) * 0.22
        FUR[kulcs] = szuro((x * env + vonas * env) * ero, 90, 1800 + 3400 * fenyes * ero, 2)
    return FUR[kulcs]


def vonos(m, mp, ero=1.0, fel=0.12, le=0.25, fenyes=1.0):
    return szuro(fureszek(hz(m), mp + le, 7, 8) * bur(mp + le, fel, le) * ero, 60, 1100 + 2300 * fenyes, 2)


def kurt(m, mp, ero=1.0, szolam=4, fenyes=1.0, le=0.22):
    """Kürtök: a hang alulról csúszik be, és minél erősebb, annál fényesebb."""
    L = mp + le
    t = ido(L)
    f = hz(m)
    ki = np.zeros(len(t))
    for _ in range(szolam):
        kes = rng.uniform(0, 0.018)
        tt = np.maximum(0, t - kes)
        env = np.minimum(1, tt / 0.055) ** 1.2 * (0.8 + 0.2 * np.exp(-tt / 0.18)) * np.minimum(1, np.maximum(0, L - t) / le) ** 1.4 * (1 + 0.1 * np.minimum(1, tt / max(0.4, mp * 0.8)))
        d = 2 ** (rng.normal(0, 5) / 1200)
        ff = f * d * (1 - 0.045 * np.exp(-tt / 0.035)) * (1 + 0.0032 * np.sin(2 * np.pi * rng.uniform(4.8, 5.6) * t + rng.uniform(0, 6)) * np.minimum(1, tt / 0.5))
        fz = 2 * np.pi * np.cumsum(ff) / SR + rng.uniform(0, 6)
        for n in range(1, max(2, min(18, int(7000 / f))) + 1):
            suly = np.exp(-((n - 1.6) / (3.2 + 2.4 * fenyes)) ** 2) + 0.12 / n
            ki += suly * env ** (1 + 0.22 * n / fenyes) * np.sin(n * fz) / (1 + 0.05 * n)
    ki = ki / szolam
    return szuro(np.tanh(ki * 0.9) * ero, 70, 5200, 2)


MAGANHANGZO = {'a': [(750, 1.0, 90), (1150, 0.6, 110), (2700, 0.22, 170), (3300, 0.14, 200)], 'o': [(430, 1.0, 80), (820, 0.5, 100), (2600, 0.14, 170), (3200, 0.09, 200)]}


def korus(m, mp, ero=1.0, hang='a', fel=0.22, le=0.4):
    L = mp + le
    x = fureszek(hz(m), L, 9, 13, 5.1, 0.007, 0.35)
    x += szuro(rng.standard_normal(len(x)), 500, 5000, 2) * 0.05
    n = len(x) + 2048
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = sum(a / (1 + ((f - c) / b) ** 2) for c, a, b in MAGANHANGZO[hang]) + 0.03
    return np.fft.irfft(X * g, n)[:len(x)] * bur(L, fel, le) * ero * 1.5


def braam(m, mp, ero=1.0):
    t = ido(mp)
    x = sum(fureszek(hz(m + d), mp, 5, 12, melyseg=0.002) * a for d, a in [(0, 1), (12, 0.7), (7, 0.45), (-12, 0.6)])
    env = np.minimum(1, t / 0.03) * np.exp(-t / (mp * 0.55)) * np.minimum(1, (mp - t) / 0.2)
    return szuro(np.tanh(x * env * 2.4), 35, 900, 2) * ero


# --- Zengés és keverés ---
def terem(mp=2.3, sotet=3600):
    t = ido(mp)
    ir = []
    for _ in range(2):
        x = rng.standard_normal(len(t)) * np.exp(-t / (mp / 6.2)) * np.minimum(1, t / 0.012)
        x = 0.6 * szuro(x, 180, sotet, 1) + 0.4 * szuro(x * np.exp(-t / 0.25), 250, 8500, 1)
        for d in rng.uniform(0.008, 0.07, 9):
            x[int(d * SR)] += rng.choice([-1, 1]) * 9 * np.exp(-d / 0.04)
        ir.append(x / np.sqrt(np.sum(x ** 2)))
    return ir


IR = terem()


def zeng(s, arany):
    n = s.n if s.kor else s.n + len(IR[0])
    ki = np.zeros_like(s.d)
    for c in range(2):
        ir = IR[c]
        if s.kor:  # körkörös: a lecsengés a ciklus elejére fordul
            hosszu = np.zeros(int(np.ceil(len(ir) / n)) * n)
            hosszu[:len(ir)] = ir
            ir = hosszu.reshape(-1, n).sum(0)
        ki[c] = np.fft.irfft(np.fft.rfft(s.d[c], n) * np.fft.rfft(ir, n), n)[:s.n]
    s.d = s.d + arany * ki
    return s


def kever(reszek, csucs=0.9, hajt=1.0):
    d = sum(reszek)
    d = d - d.mean(axis=1, keepdims=True)
    return np.tanh(d * hajt / np.percentile(np.abs(d), 99.7)) * csucs


# --- A darab ---
U = 60 / 132  # egy ütem negyede; a nyolcadok a régi hadidob 4,4 Hz-es rácsán vannak
AKKORD = {'Dm': 'D F A', 'Bb': 'Bb D F', 'F': 'F A C', 'C': 'C E G', 'Gm': 'G Bb D', 'A': 'A C# E', 'Em': 'E G B', 'B': 'B Eb F#', 'Am': 'A C E', 'G': 'G B D'}
MENET = ['Dm', 'Dm', 'Bb', 'Bb', 'F', 'C', 'Gm', 'A', 'Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'A', 'A']
DALLAM = [('D4', 2), ('E4', 1), ('F4', 1), ('A4', 3), ('F4', 1), ('Bb4', 2), ('A4', 1), ('G4', 1), ('F4', 3), ('D4', 1),
          ('C5', 2), ('A4', 1), ('F4', 1), ('G4', 3), ('E4', 1), ('Bb4', 1.5), ('A4', .5), ('G4', 1), ('D4', 1), ('A4', 2), ('C#5', 2),
          ('D5', 3), ('C5', .5), ('A4', .5), ('Bb4', 2), ('D5', 2), ('C5', 3), ('A4', 1), ('G4', 2), ('C5', 1), ('E5', 1),
          ('D5', 2), ('Bb4', 1), ('G4', 1), ('A4', 2), ('F4', 1), ('D4', 1), ('E4', 2), ('A4', 2), ('C#5', 2), ('E5', 1), ('C#5', 1)]


def hangok(akkord, also):
    """Az akkord hangjai az `also` hang fölött, sorban fölfelé."""
    alap = [NEVEK[x] for x in AKKORD[akkord].split()]
    return sorted(m for a in alap for m in range(a, 128, 12) if m >= also)


def ostinato(s, menet, u, also, ero, fenyes, pan=0.0, sor=(0, 0, 1, 0, 2, 0, 1, 0, 3, 0, 2, 0, 1, 0, 2, 1), hang=(1, .5, .6, .85, .5, .6, .9, .5, 1, .5, .6, .85, .5, .6, .9, .7)):
    for b, a in enumerate(menet):
        t = hangok(a, also)
        for i in range(16):
            s.rak(spicc(t[sor[i]], u / 4 * 0.95, ero * hang[i], fenyes), (b * 4 + i / 4) * u + rng.normal(0, 0.002), 1, pan)


def bassz(s, menet, u, ero):
    for b, a in enumerate(menet):
        m = min(hangok(a, 26))
        s.rak(vonos(m, 4 * u, 0.3 * ero, 0.05, 0.2, 0.25), b * 4 * u)
        s.rak(vonos(m + 12, 4 * u, 0.4 * ero, 0.08, 0.2, 0.4), b * 4 * u, 1, 0.15)
        for i in range(8):
            s.rak(spicc(m + 12, u / 2 * 0.9, ero * (1 if i in (0, 3, 6) else 0.6), 0.5), (b * 4 + i / 2) * u, 1.1, -0.1)


def dallam(s, u, eltol, ero, szolam, fenyes, hangszer=kurt, pan=0.0):
    t = 0
    for nev, d in DALLAM:
        s.rak(hangszer(h(nev) + eltol, d * u * 0.94, ero, szolam, fenyes) if hangszer is kurt else hangszer(h(nev) + eltol, d * u * 0.96, ero), t * u, 1, pan)
        t += d


def main(ki):
    os.makedirs(ki, exist_ok=True)
    kor = 16 * 4 * U

    # 1. réteg: mély vonósok, basszus, nagydobok. Magában is megáll: ez szól a tengeren.
    v, d = Szalag(kor), Szalag(kor)
    ostinato(v, MENET, U, 50, 1.0, 1.1, -0.3)
    ostinato(v, MENET, U, 62, 0.62, 1.3, 0.35)
    bassz(v, MENET, U, 1.0)
    for b in range(16):
        for i, e, n in [(0, 1, 1), (1.5, .7, 1), (3, .85, 1), (2, .35, 0), (2.5, .5, 0), (3.5, .45, 0), (3.75, .55, 0)]:
            d.rak(taiko(0 if n else 3, e, bool(n)), (b * 4 + i) * U, 1, 0 if n else 0.35)
        if b % 4 == 3:
            for i in range(8):
                d.rak(taiko(5 - i * 0.5, 0.45 + 0.07 * i, False), (b * 4 + 2 + i / 4) * U, 1, -0.4 + 0.1 * i)
    for b, a in enumerate(MENET):  # tartott kürtkvint a háttérben
        if b % 2 == 0:
            m = min(hangok(a, 48))
            for x in (m, m + 7 if a not in ('A',) else m + 7):
                v.rak(kurt(x, 7.6 * U if MENET[(b + 1) % 16] == a else 3.8 * U, 0.3, 3, 0.55, 0.5), b * 4 * U, 1, 0.3)
    mely = [zeng(v, 0.45).d * 1.5, zeng(d, 0.3).d * 0.5]

    # 2. réteg: a kürtök témája és a menetdob.
    k, p = Szalag(kor), Szalag(kor)
    dallam(k, U, 0, 1.0, 5, 1.0, pan=0.12)
    dallam(k, U, -12, 0.6, 3, 0.7, pan=-0.2)
    for b in range(16):
        for i, e in [(0, .8), (.5, .3), (.75, .4), (1, .8), (1.5, .35), (2, .8), (2.5, .3), (2.75, .4), (3, .85), (3.25, .35), (3.5, .5), (3.75, .55)]:
            p.rak(pergo(e), (b * 4 + i) * U + rng.normal(0, 0.003), 0.5, -0.18)
        for i in (0, 1.5, 3):
            p.rak(bot(0.5), (b * 4 + i) * U, 0.5, 0.5)
    kurtok = [zeng(k, 0.6).d * 1.0, zeng(p, 0.3).d * 0.75]

    # 3. réteg: kórus, magas vonósok, cintányérok, dupla nagydobok, tercelő trombiták.
    c, m2, d2 = Szalag(kor), Szalag(kor), Szalag(kor)
    for b, a in enumerate(MENET):
        t = hangok(a, 57)
        for i, x in enumerate(t[:4]):
            c.rak(korus(x, 4 * U, 0.55, 'a' if b % 4 in (0, 2, 3) else 'o'), b * 4 * U, 1, -0.5 + 0.33 * i)
        c.rak(korus(min(hangok(a, 41)), 4 * U, 0.6, 'o'), b * 4 * U)
    ostinato(m2, MENET, U, 69, 0.7, 1.0, 0.4, (3, 2, 1, 2, 3, 2, 1, 0, 3, 2, 1, 2, 4, 3, 2, 1))
    t = 0
    for nev, dd in DALLAM:  # trombiták: az akkord fölötte lévő hangján
        akk = MENET[int(t // 4) % 16]
        folott = next(x for x in hangok(akk, h(nev) + 3))
        m2.rak(kurt(folott, dd * U * 0.92, 0.5, 3, 1.5), t * U, 1, -0.35)
        t += dd
    for b in range(0, 16, 4):
        d2.rak(cintanyer(3.4, 1), b * 4 * U, 0.55, 0.2)
        d2.rak(cintanyer(2 * U, 1, 1), (b * 4 + 14) * U, 0.5, -0.2)
        d2.rak(braam(min(hangok(MENET[b], 26)), 3.4 * U, 0.8), b * 4 * U)
    for b in range(16):
        for i, e in [(0, 1), (.75, .6), (1.5, .85), (2.25, .6), (3, .95), (3.5, .75)]:
            d2.rak(taiko(-2, e, True), (b * 4 + i) * U, 0.75, 0.25)
            d2.rak(taiko(6, e * .7, False), (b * 4 + i + .25) * U, 0.6, -0.4)
    kar = [zeng(c, 0.8).d * 1.05, zeng(m2, 0.5).d * 1.0, zeng(d2, 0.35).d * 0.55]

    # Végső sugár: egy hanggal feljebb, gyorsabban, nyolc ütem, végig emelkedve.
    u = 60 / 160
    s, sd = Szalag(32 * u), Szalag(32 * u)
    vm = ['Em', 'C', 'G', 'B', 'Em', 'C', 'Am', 'B']
    ostinato(s, vm, u, 52, 1.0, 0.9, -0.3)
    ostinato(s, vm, u, 76, 0.75, 1.1, 0.4, (3, 2, 1, 2, 3, 2, 1, 0, 3, 2, 1, 2, 4, 3, 2, 1))
    bassz(s, vm, u, 1.0)
    t = 0
    for nev, dd in [('E5', 3), ('D5', .5), ('B4', .5), ('C5', 2), ('E5', 2), ('D5', 3), ('B4', 1), ('Eb5', 2), ('F#5', 2), ('G5', 3), ('F#5', .5), ('E5', .5), ('E5', 2), ('G5', 2), ('A5', 2), ('G5', 1), ('E5', 1), ('F#5', 2), ('B5', 2)]:
        s.rak(kurt(h(nev) - 12, dd * u * 0.94, 1.0, 5, 1.3), t * u, 1, 0.1)
        s.rak(kurt(h(nev), dd * u * 0.94, 0.45, 3, 1.5), t * u, 1, -0.3)
        s.rak(korus(h(nev), dd * u, 0.7), t * u, 1, 0.2)
        t += dd
    for b, a in enumerate(vm):
        for i, x in enumerate(hangok(a, 59)[:3]):
            s.rak(korus(x, 4 * u, 0.5), b * 4 * u, 1, -0.4 + 0.4 * i)
        for i in range(8):
            sd.rak(taiko(-1, (1, .6, .75, .65, .95, .6, .8, .7)[i], True), (b * 4 + i / 2) * u, 0.8, 0.15 * (-1) ** i)
        for i in range(16):
            sd.rak(pergo(0.35 + 0.35 * (i % 4 == 0) + 0.03 * b), (b * 4 + i / 4) * u, 0.4, -0.2)
        if b % 2 == 0:
            sd.rak(cintanyer(2.6, 1), b * 4 * u, 0.5, 0.2)
    vegso = [zeng(s, 0.55).d, zeng(sd, 0.3).d * 0.6]

    # Diadal: D-dúr, két felütés, aztán nagy, kitartott záróhang.
    g, gd = Szalag(8.6, False), Szalag(8.6, False)
    q = 60 / 116
    for m0, mikor, meddig, e in [('A4', 0, .33, .8), ('A4', .33, .33, .8), ('A4', .67, .33, .85), ('D5', 1, 1.5, 1), ('C5', 2.5, .5, .85), ('D5', 3, 1, .95), ('E5', 4, 1, .95), ('F#5', 5, 6.5, 1)]:
        # D, F, D, A7, D: a kísérő hangok a dallam alatt.
        alap = {'A4': [-3, -7], 'D5': [-5, -8, -12], 'C5': [-3, -7, -12], 'E5': [-3, -7, -12], 'F#5': [-4, -9, -16]}[m0]
        for x, f, pan in [(0, 1.0, .1)] + [(a, .62, -.3 + .2 * i) for i, a in enumerate(alap)]:
            g.rak(kurt(h(m0) + x, meddig * q * 0.95, e * f, 4, 1.35, 0.35 if m0 != 'F#5' else 1.2), mikor * q, 1, pan)
        if meddig >= 1:
            for i, x in enumerate([0] + alap):
                g.rak(korus(h(m0) + x, meddig * q, 0.5, 'a', 0.12, 0.6 if m0 != 'F#5' else 1.3), mikor * q, 1, -.4 + .3 * i)
                g.rak(vonos(h(m0) + x + 12, meddig * q, 0.3, 0.06, 0.4 if m0 != 'F#5' else 1.2), mikor * q, 1, .4 - .25 * i)
    for a, mikor, meddig in [('D2', 1, 1.5), ('F2', 2.5, .5), ('D2', 3, 1), ('A1', 4, 1), ('D2', 5, 6.5)]:
        g.rak(vonos(h(a), meddig * q, 1.0, 0.04, 0.5, 0.4), mikor * q)
        g.rak(braam(h(a), max(1.0, meddig * q), 0.7), mikor * q)
        gd.rak(taiko(0, 1, True), mikor * q)
        gd.rak(cintanyer(3.6, 1), mikor * q, 0.4 if meddig < 6 else 0.75, .2)
    for i in range(12):
        gd.rak(taiko(2, 0.35 + 0.05 * i, True), (4 + i / 12) * q, 0.8, -.3 + .05 * i)
    gd.rak(cintanyer(1.0 * q, 1, 1), 4 * q, .6)
    diadal = [zeng(g, 0.6).d, zeng(gd, 0.35).d * 0.85]

    # A három réteg közös szintet kap, hogy együtt szólva is maradjon helyük.
    for nev, reszek, csucs, hajt, korben in [('mely', mely, 0.62, 0.95, True), ('kurt', kurtok, 0.55, 0.9, True), ('kar', kar, 0.55, 0.95, True), ('sugar', vegso, 0.85, 1.25, True), ('diadal', diadal, 0.9, 1.15, False)]:
        x = kever(reszek, csucs, hajt)
        if korben:
            e = int(ELO * SR)
            x = np.concatenate([x[:, -e:], x, x[:, :e]], axis=1)
        else:
            x[:, -int(0.6 * SR):] *= np.linspace(1, 0, int(0.6 * SR)) ** 2
        ut = os.path.join(ki, f'csata-{nev}')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '5', ut + '.mp3'], input=x.T.astype('<f4').tobytes(), check=True)
        print(nev, round(x.shape[1] / SR, 3), 'mp, átlagos szint', round(20 * np.log10(np.sqrt(np.mean(x ** 2))), 1), 'dB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'public/zene')
