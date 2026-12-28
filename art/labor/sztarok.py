"""A Pukivacsora két sztárja, Konor és Kolen: tojástest, egyetlen óriási szem, bordázat és minta.

Futtatás:  .venv-blender/bin/python art/labor/sztarok.py [konor|kolen] [kep]      ->  public/models/labor/<név>.glb

Ugyanabból a szobrászműhelyből (alanyok.py) valók, mint a hat játékos, ezért illenek közéjük. Mozdulatot nem tartalmaz a fájl:
a csontokat a játék mozgatja (src/minigames/puki/szorny.ts), hogy minden puki pontosan a hangjával egy ütemben legyen.
"""
import os
import sys

from alanyok import *
import alanyok

KI = os.environ.get('LABOR_KI') or os.path.join(ITT, '..', '..', 'public', 'models', 'labor')


def tojas(c, r, k):
    """Tojás előjeles távolsága (közelítő): k > 0 esetén alul szélesebb. A paraméter az alja és a teteje közti hely (0..1)."""
    c, r = V3(*c), V3(*r)
    f = ellf((0, 0, 0), r)

    def d(p):
        q = p - c
        s = 1 + k * np.clip(q[:, 2] / r[2], -1.3, 1.3)
        return f(q * np.stack([s, s, np.ones(len(q))], 1)) * .92, np.clip(q[:, 2] / r[2] * .5 + .5, 0, 1)
    return d


def nagyszem(ch, at, r, iris, belso, pupil=.33, ring=.66, erek=7, seg=80):
    """Óriási szemgolyó rostos szivárványhártyával. A `szem` csont forgatja, a csillanás viszont a fejjel marad."""
    at = V3(*at)
    R = frame(V3(0, -1, .0))
    ang = np.arange(seg) * TAU / seg
    rnd = np.random.default_rng(7)
    rost = sum(np.sin(ang * n + rnd.uniform(0, TAU)) * a for n, a in ((9, .3), (17, .45), (29, .55), (43, .5)))
    rost = smooth(-1.1, 1.2, rost)[:, None]
    fel = (.5 - .5 * np.sin(ang))[:, None]
    black, white = hexc('#0b0a14'), hexc('#fffdf6')
    sor = [(.002, 'p'), (pupil * .6, 'p'), (pupil, 'p')] + [(pupil + (ring - pupil) * t, 'i') for t in (0, .12, .26, .42, .58, .72, .84, .93)] + \
          [(ring - .01, 'l'), (ring + .035, 'l'), (ring + .05, 'w')] + [(a, 'w') for a in np.linspace(ring + .12, 2.3, 13)]
    dudor = lambda a: 1 + .035 * float(smooth(ring + .16, ring * .45, np.float64(a)))
    V, F, _ = lathe([[(math.sin(a) * dudor(a), math.cos(a) * dudor(a)) for a, _ in sor[::-1]]], seg)
    N = normals(V, F)
    C = []
    for a, m in sor[::-1]:
        if m == 'p':
            c = np.tile(black, (seg, 1))
        elif m == 'i':
            t = (a - pupil) / (ring - pupil)
            szin = belso * (1 - smooth(.05, .5, np.float64(t))) + iris * smooth(.05, .5, np.float64(t))
            c = szin * (.52 + .5 * rost + .5 * fel) * (1 - .55 * float(smooth(.62, 1, np.float64(t))))
        elif m == 'l':
            c = np.tile(iris * .1, (seg, 1))
        else:
            v = float(smooth(1.0, 1.7, np.float64(a)))
            c = np.tile(white * (1 - v) + hexc('#ffd9cf') * v, (seg, 1))
        C.append(np.clip(c, 0, 1))
    ch.parts.append([*place((V, F, N), at, R, r), np.concatenate(C), GLOSS, 'szem'])
    for (dx, dy), s in (((-.42, .46), .2), ((-.13, .62), .07), ((.4, -.36), .09)):
        h = lathe([[(math.sin(a), math.cos(a)) for a in (s, s * .6, .001)]], 26)
        ch.part(place(h, at, frame(R @ norm(V3(dx, dy, 1.0))), r * 1.05), (1, 1, 1), GLOSS, 'head')
    for i in range(erek):
        b, pts = TAU * (i + .5) / erek + rnd.uniform(-.3, .3), []
        for j in range(7):
            t, bb = 1.75 - j * .115, b + rnd.uniform(-.1, .1)
            pts.append(at + R @ V3(math.sin(t) * math.cos(bb), math.sin(t) * math.sin(bb), math.cos(t)) * r * .998)
        ch.part(tube(spline(pts, 13), np.linspace(.016, .004, 13) * r, 6), hexc('#ee9a98'), GLOSS, 'szem')


def szemhej(ch, at, r, bone, el, szin, szel, felso=True, redo=3, seg=44):
    """Valódi, a golyó körül elforduló szemhéj, a peremén bordákkal. `el`: a szélének magassága fokban nyugalomban."""
    E = math.radians(el + (90 if felso else -90))
    pole = V3(0, -math.cos(E), math.sin(E))
    R = frame(pole, V3(1, 0, 0))
    P, C = [], []
    for a in np.linspace(.02, math.pi / 2, 30):
        x = (a - .72) / (math.pi / 2 - .72)
        b = (.5 - .5 * math.cos(TAU * redo * x)) if x > 0 else 0
        ro = 1.075 + .03 * b * min(1, max(0, x) * 3)
        P.append((math.sin(a) * ro, math.cos(a) * ro))
        C.append(szin * (.84 + .16 * b) if x > 0 else szin * (.84 + .16 * float(smooth(0, -.25, np.float64(x)))))
    for t in np.linspace(0, math.pi, 7)[1:]:   # lekerekített perem
        P.append((1.06 + .04 * math.cos(t), -.05 * math.sin(t)))
        C.append(szel)
    P.append((1.0, .2)); C.append(szel * .5)
    V, F, _ = lathe([P], seg)
    F = [f[::-1] for f in F]
    ch.parts.append([*place((V, F, normals(V, F)), at, R, r), np.repeat(np.array(C), seg, 0), SKIN, bone])


def foglalat(ch, at, r, vastag, ki=.0):
    """Húsos perem a szem körül: ebből néz ki a golyó."""
    at = V3(*at)

    def m(p, d):
        q = p - at
        l = np.hypot(np.hypot(q[:, 0], q[:, 2]) - r * 1.04, q[:, 1] - ki) - vastag
        return smin(d, l, .16)
    ch.mods.append(m)


def bordak(ch, maszk, mag, sur, ivel=0.):
    """Vízszintes, a hasra simuló bordák: a maszk 0..1."""
    ch.mods.append(lambda p, d: np.where(np.abs(d) < .15, d - mag * np.cos(TAU * (p[:, 2] + ivel * p[:, 0] ** 2) * sur) * maszk(p), d))


def gyurus(path, r0, r1, n, mely, seg=18, sor=56):
    """Bordás szarv vagy csáp: gyűrűnként megdagadó cső. Visszaadja a hálót és a gyűrűk mélységét a színezéshez."""
    P = spline(path, sor)
    t = np.linspace(0, 1, sor)
    b = np.abs(np.sin(math.pi * n * t)) ** .7
    R = (r0 + (r1 - r0) * t) * (1 - mely + mely * b)
    V, F, N = tube(P, R, seg)
    k = len(V) // seg
    b = np.r_[b[:1].repeat(3), b, b[-1:].repeat(3)][:k]
    t = np.r_[[0] * 3, t, [1] * 3][:k]
    return (V, F, N), np.repeat(b, seg)[:, None], np.repeat(t, seg)[:, None]


def csontok(ch, derek, nyak, szem, szaj, pofa):
    ch.bone('body', derek, 'root'); ch.bone('head', nyak, 'body')
    ch.bone('szem', szem, 'head'); ch.bone('hejF', szem, 'head'); ch.bone('hejA', szem, 'head'); ch.bone('mouth', szaj, 'head')
    for s, S in ((1, 'L'), (-1, 'R')):
        ch.bone('pofa' + S, (s * pofa[0], pofa[1], pofa[2]), 'head')


TEST = [(0, {'body': 1}), (.3, {'body': 1}), (.62, {'head': 1}), (1, {'head': 1})]


def konor(ch):
    """A nagy, ráérős tojás: tigriscsíkok, bordás has, gyűrűs szarvak, komoly szemöldök, két szelíd agyar."""
    ch.slick, ch.soft = .4, .06
    krem, sotet, vil = hexc('#fff3d6'), hexc('#4fb79f'), hexc('#d6fbec')
    ch.dark = hexc('#62c5ad')
    szem = V3(0, -.52, 1.72)
    csontok(ch, (0, 0, .35), (0, 0, 1.05), szem, (0, -.78, 1.06), (.5, -.62, 1.12))
    ch.add(tojas((0, 0, 1.3), (1.0, .9, 1.19), .17), TEST, .12)
    for s, S in ((1, 'L'), (-1, 'R')):
        ch.ell((s * .5, -.61, 1.1), (.23, .2, .2), 'pofa' + S, .2)
        ch.arm(s, (s * .92, 0, .98), (s * 1.24, -.1, .82), (s * 1.27, -.36, .6), (.15, .135), .2, spread=22, length=.85, wristr=.115)
        ch.leg(s, (s * .42, -.05, .4), (s * .5, -.34, 0), .24, (.3, .4, .18), nail=krem, toe=.95)
    foglalat(ch, szem, .52, .1, .06)

    def csikok(p):
        a = np.arctan2(np.abs(p[:, 0]), p[:, 1] + .05)  # 0 a hát közepe, pi az orra hegye
        g = np.full(len(p), 9.)
        for i, (z, veg) in enumerate(((.5, 2.25), (.76, 1.8), (1.04, 1.9), (1.32, 2.45), (1.56, 2.1), (1.8, 2.42), (2.02, 2.2), (2.22, 2.75))):
            hw = .064 * (1 - (a / veg) ** 2.6)  # a vége felé elhegyesedik
            g = np.minimum(g, np.abs(p[:, 2] - z - .16 * np.sin(a * 1.1 - .7)) - np.maximum(hw, -.05))
        vall = np.minimum(*[np.linalg.norm((p - V3(x, -.02, .95)) * (.8, 1, 1), axis=1) for x in (1.02, -1.02)])
        return np.maximum.reduce([g, .34 - p[:, 2], .4 - vall])
    ch.region(csikok, lambda p: sotet * (.85 + .3 * smooth(.4, 2.3, p[:, 2]))[:, None], .026, .062, .034)
    has = lambda p, f=ellf((0, -.72, .55), (.56, .55, .36)): np.maximum(f(p), .3 - np.minimum(*[np.hypot(np.hypot(p[:, 0] - x, (p[:, 1] + .2) * .5), np.maximum(p[:, 2] - .22, 0) * 1.3) for x in (.47, -.47)]))
    ch.region(has, krem, .012, .034)
    bordak(ch, lambda p: smooth(.02, -.07, has(p)), .017, 1 / .125, .16)
    for s in (1, -1):  # gyűrűk a karon
        for t, w in ((-.1, .028), (.45, .034)):
            c = V3(s * (1.17 + .05 * t), -.08 - .15 * t, .86 - .14 * t)
            n = norm(V3(s * .35, -.6, -.62))
            ch.region(lambda p, c=c, n=n, w=w: np.maximum(np.abs((p - c) @ n) - w, np.linalg.norm(p - c, axis=1) - .2), sotet, .014, .035, .03)
    # Halvány pöttyök a homlokon, a csíkok között.
    for c, r in (((.33, -.35, 2.24), .05), ((-.36, -.33, 2.22), .06), ((-.2, -.36, 2.32), .035), ((.17, -.33, 2.34), .042), ((.72, -.46, 1.52), .05), ((-.73, -.45, 1.5), .042), ((.77, -.42, 1.36), .032), ((-.78, -.4, 1.34), .045)):
        ch.spot(c, r, vil, bump=.012)
    ch.paint.append((lambda p: smooth(.95, .2, p[:, 2]) * .45, hexc('#74cdb5')))
    ch.paint.append((lambda p: smooth(1.9, 2.45, p[:, 2]) * .5, hexc('#c9ffe9')))
    ch.paint.append((lambda p: smooth(.24, .06, np.linalg.norm((p - V3(.54, -.68, 1.12)) * (1, .7, 1.15), axis=1)) * .75, hexc('#ff9fa0')))
    ch.paint.append((lambda p: smooth(.24, .06, np.linalg.norm((p - V3(-.54, -.68, 1.12)) * (1, .7, 1.15), axis=1)) * .75, hexc('#ff9fa0')))
    ch.mouth((0, -.8, 1.06), (0, -1, .08), .38, .17, .1, lip=.042, depth=.2, tongue=.5, top=((-.12, .1, .09), (.14, .11, .1)), bottom=((-.62, .12, .17), (.62, .12, .17)), lipcol=ch.dark)
    nagyszem(ch, szem, .5, hexc('#e8952b'), hexc('#ffe08a'))
    szemhej(ch, szem, .5, 'hejF', 34, ch.dark * 1.2, hexc('#b8f3de'))
    szemhej(ch, szem, .5, 'hejA', -50, ch.dark * 1.2, hexc('#b8f3de'), False, 2)
    ch.bone('brow', (0, -.86, 2.3), 'head')
    ch.bone('tincs', (0, 0, 2.36), 'head')
    for s, S in ((1, 'L'), (-1, 'R')):
        ch.bone('szarv' + S, (s * .5, .02, 2.12), 'head')
    # Bozontos üstök: vaskos, felcsavarodó tincsek.
    for a, m, l in ((90, 0, .34), (30, .1, .26), (150, -.1, .28), (-90, 0, .2)):
        d = V3(math.cos(math.radians(a)), math.sin(math.radians(a)) * -.6, 0)
        b = V3(m, .0, 2.33)
        ch.curve([b, b + d * .06 + UP * l * .6, b + d * .2 + UP * l * .95, b + d * .27 + UP * l * .72], [.13, .11, .075, .045], 'tincs', .07, 12, vil)
    ch.ground()

    def finish():
        for s, S in ((1, 'L'), (-1, 'R')):
            (V, F, N), b, t = gyurus([(s * .46, .02, 2.05), (s * .62, .0, 2.3), (s * .83, -.03, 2.42), (s * 1.0, -.08, 2.6)], .2, .045, 7, .2)
            c = hexc('#fff3d2') * (1 - t) + hexc('#e9a56b') * t
            ch.part((V, F, N), c * (.62 + .38 * b), SKIN, 'szarv' + S)
        # Egyetlen, bordás szemöldök: ettől olyan méltóságteljes.
        x = np.linspace(-1, 1, 9)
        P = np.stack([x * .43, -.93 + .16 * x ** 2, 2.235 - .1 * x ** 2 + .02 * np.sin(x * 9)], 1)
        P = spline(P, 60)
        u = np.linspace(-1, 1, 60)
        r = (.088 * (1 - .55 * u ** 2)) * (.74 + .26 * np.abs(np.sin(u * 13)))
        V, F, N = tube(P, r, 12)
        ch.part((V, F, N), hexc('#3b9c87'), SKIN, 'brow')
    ch.finish = finish
    return 15000


def kolen(ch):
    """A kis pimasz tojás: gerezdes bordák, párducfoltok, ferde vigyor, két rugós csáp."""
    ch.slick, ch.soft = .38, .06
    krem, sotet, vil = hexc('#fff5e2'), hexc('#ef8d64'), hexc('#fff0de')
    ch.dark = hexc('#ffbf9f')
    szem = V3(0, -.36, 1.42)
    csontok(ch, (0, 0, .4), (0, 0, .92), szem, (0, -.6, .84), (.4, -.45, .88))
    ch.add(tojas((0, 0, 1.12), (.72, .66, .94), .1), TEST, .12)
    for s, S in ((1, 'L'), (-1, 'R')):
        ch.ell((s * .4, -.45, .87), (.17, .15, .15), 'pofa' + S, .16)
        ch.arm(s, (s * .62, 0, .9), (s * .98, -.06, .74), (s * 1.08, -.26, .5), (.105, .085), .155, spread=28, length=1.1, wristr=.07)
        ch.leg(s, (s * .26, 0, .38), (s * .34, -.16, 0), .13, (.22, .33, .13), nail=krem)
    foglalat(ch, szem, .48, .085, .04)

    def gerezd(p, d):
        a = np.arctan2(p[:, 0], -p[:, 1])
        fent = smooth(1.86, 1.95, p[:, 2])  # a homlokon elöl is végigfut
        m = np.maximum(smooth(.62, .95, np.abs(a)), fent) * smooth(.34, .6, p[:, 2]) * smooth(2.08, 1.9, p[:, 2])
        return np.where(np.abs(d) < .12, d - .024 * (np.sqrt(.06 + np.cos(a * 9) ** 2) - .62) * m, d)
    ch.mods.append(gerezd)
    has = lambda p, f=ellf((0, -.56, .53), (.38, .42, .27)): np.maximum(f(p), .19 - np.minimum(*[np.hypot(np.hypot(p[:, 0] - x, (p[:, 1] + .1) * .5), np.maximum(p[:, 2] - .22, 0) * 1.3) for x in (.29, -.29)]))
    ch.region(has, krem, .01, .034)
    bordak(ch, lambda p: smooth(.02, -.06, has(p)), .013, 1 / .095, .2)
    # Párducfoltok: sötét karika, benne világosabb közép.
    for c, r, f in (((.44, -.36, 1.86), .1, 20), ((-.45, -.34, 1.88), .085, -10), ((.13, -.3, 2.0), .06, 0), ((-.17, -.28, 2.02), .075, 40), ((.6, -.32, 1.6), .085, 60), ((-.62, -.3, 1.58), .1, 15),
                    ((.62, -.36, 1.3), .1, 0), ((-.62, -.38, 1.28), .075, 30), ((.6, -.36, 1.06), .06, 0), ((-.58, -.42, 1.08), .05, 0), ((.7, -.02, 1.42), .12, 0), ((-.7, -.02, 1.38), .12, 0), ((.7, .06, 1.12), .1, 0), ((-.7, .06, 1.1), .1, 0),
                    ((.02, .1, 2.08), .07, 0), ((.45, .5, 1.5), .13, 0), ((-.4, .52, 1.6), .14, 0), ((.5, -.42, .6), .07, 10), ((-.5, -.42, .62), .08, -20),
                    ((0, .66, 1.2), .15, 0), ((.42, .5, .9), .11, 0), ((-.45, .48, 1.0), .12, 0), ((.1, .5, 1.85), .1, 0)):
        ch.spot(c, r, sotet, .8, f, .012)
        ch.spot(c, r * .5, hexc('#ffc4a2'), .75, f + 25, -.006)
    ch.paint.append((lambda p: smooth(.85, .2, p[:, 2]) * .4, hexc('#ffc09c')))
    ch.paint.append((lambda p: smooth(1.6, 2.1, p[:, 2]) * .5, hexc('#ffe3c4')))
    for s in (1, -1):
        ch.paint.append((lambda p, s=s: smooth(.19, .05, np.linalg.norm((p - V3(s * .43, -.5, .88)) * (1, .7, 1.15), axis=1)) * .8, hexc('#ff7f86')))
    ch.mouth((.02, -.62, .86), (0, -1, .1), .33, .17, .09, lip=.034, depth=.17, tongue=.55, side=.035,
             top=((-.66, .085, .09), (-.36, .1, .12), (.12, .11, .14), (.5, .09, .1)), bottom=((-.1, .08, .07),), lipcol=hexc('#f7ab88'))
    nagyszem(ch, szem, .46, hexc('#2d9fc4'), hexc('#b9f5ff'), pupil=.3)
    szemhej(ch, szem, .46, 'hejF', 58, ch.dark * 1.08, hexc('#ffd9bd'))
    szemhej(ch, szem, .46, 'hejA', -58, ch.dark * 1.08, hexc('#ffd9bd'), False, 2)
    for s, S in ((1, 'L'), (-1, 'R')):
        ch.bone('csap' + S, (s * .2, .02, 2.0), 'head'); ch.bone('csapV' + S, (s * .36, -.02, 2.32), 'csap' + S)
        ch.cap((s * .19, .02, 1.95), (s * .23, .02, 2.07), .1, .075, 'head', .06)
    for s in (1, -1):  # csíkos zoknik helyett csíkos alkar
        for t, w in ((.2, .026), (.45, .03), (.7, .024)):
            c = V3(s * (.92 + .06 * t), -.06 - .18 * t, .74 - .24 * t)
            n = norm(V3(s * .2, -.5, -.6))
            ch.region(lambda p, c=c, n=n, w=w: np.maximum(np.abs((p - c) @ n) - w, np.linalg.norm(p - c, axis=1) - .17), sotet, .01, .03, .03)
    ch.ground()

    def finish():
        for s, S in ((1, 'L'), (-1, 'R')):
            path = [(s * .2, .02, 2.02), (s * .26, .0, 2.17), (s * .38, -.02, 2.3), (s * .55, -.06, 2.42)]
            (V, F, N), b, t = gyurus(path, .062, .045, 9, .32, 12, 60)
            i = len(ch.parts)
            ch.part((V, F, N), (ch.dark * (1 - t) + hexc('#ffc79d') * t) * (.6 + .4 * b), SKIN, 'csap' + S)
            ch.parts[i][5] = None
            ch.parts[i].append((t[:, 0], 'csap' + S, 'csapV' + S, .55))
            V, F, _ = ball(24, 15)
            ch.part(place((V * (1 + .035 * np.cos(np.arctan2(V[:, 1], V[:, 0]) * 8))[:, None], F, normals(V, F)), (s * .6, -.07, 2.46), frame(V3(s * .7, -.1, .6)), .135), hexc('#ffa384'), GLOSS, 'csapV' + S)
    ch.finish = finish
    return 14000


SZEREPLOK = {'konor': ('#97e6cc', konor), 'kolen': ('#ffd6bd', kolen)}


class Sztar(Creature):
    """Annyiban más, hogy pasztell marad a színe, és a szeme árnyéka nem sül rá a mozgó részekre."""
    def __init__(self, szin):
        super().__init__(szin)
        self.main = hexc(szin) * .94

    def bake(self, V, N, C, F, M):
        """A szemhéj és a szemgolyó forog: ezekre nem süthető rá a nyugalmi helyzet árnyéka, mert csukott szemnél csíkos volna."""
        out, k = super().bake(V, N, C, F, M), 0
        for p in self.parts:
            n = len(p[0])
            sutott = {'hejF': .12, 'hejA': .12, 'szem': .45}.get(p[5] if isinstance(p[5], str) else '', 1)
            out[k:k + n] = C[k:k + n] * (1 - sutott) + out[k:k + n] * sutott
            k += n
        return out


def epit(nev):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    szin, terv = SZEREPLOK[nev]
    ch = Sztar(szin)
    ch.slick = .4
    tris = terv(ch)
    ch.names = list(ch.bones)
    ch.place_spots()
    for f in ch.fills:
        f()
    ch.finish()
    # A csápok fokozatosan hajolnak két csontjuk között: a hetedik elem mondja meg, hogyan.
    hajlos = {id(p[0]): p[6] for p in ch.parts if len(p) > 6}
    ch.parts = [p[:6] for p in ch.parts]

    def weights(p):
        if id(p) not in hajlos:
            return Creature.weights(ch, p)
        t, a, b, k = hajlos[id(p)]
        W, m = np.zeros((len(p), len(ch.names))), smooth(k - .3, k + .3, t)
        W[:, ch.names.index(a)], W[:, ch.names.index(b)] = 1 - m, m
        return W
    ch.weights = weights
    ch.build(nev, tris)
    ch.obj.data.validate()
    return ch


def ment(nev):
    os.makedirs(KI, exist_ok=True)
    path = os.path.join(KI, nev + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_skins=True, export_influence_nb=4,
                              export_vertex_color='MATERIAL', export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
                              export_def_bones=False, export_rest_position_armature=True, export_apply=False)
    i = info_(path)
    print(nev, i['tris'], 'háromszög', i['kb'], 'kB', flush=True)


def info_(path):
    raw = open(path, 'rb').read()
    g = json.loads(raw[20:20 + struct.unpack('<I', raw[12:16])[0]])
    return {'tris': sum(g['accessors'][p['indices']]['count'] // 3 for m in g['meshes'] for p in m['primitives']), 'kb': len(raw) // 1024, 'csont': [g['nodes'][j]['name'] for j in g['skins'][0]['joints']]}


def kep(nev, ki, forg=0, w=760, h=900):
    """Gyors ellenőrző kép."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'AgX'
    wo = bpy.data.worlds.new('w'); s.world = wo; wo.use_nodes = True
    wo.node_tree.nodes['Background'].inputs[0].default_value = (.62, .66, .82, 1); wo.node_tree.nodes['Background'].inputs[1].default_value = .75
    for at_, e, sz, c in (((-3, -4, 5), 420, 3, (1, .95, .88)), ((4, -3, 2.5), 130, 3, (.8, .9, 1)), ((1, 4, 4), 260, 2, (1, 1, 1))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = e, sz, c
        o = bpy.data.objects.new('l', l); o.location = at_; o.rotation_euler = (Vector((0, 0, 1.2)) - Vector(at_)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
    bpy.data.objects['Rig'].rotation_euler = (0, 0, math.radians(forg))
    c = bpy.data.cameras.new('c'); c.lens = 62; o = bpy.data.objects.new('c', c); o.location = (0, -6.6, 2.0); o.rotation_euler = (Vector((0, 0, 1.33)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o
    s.render.filepath = ki; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    kepek = os.environ.get('SZTAR_KEP')
    for nev in [a for a in sys.argv[1:] if a in SZEREPLOK] or SZEREPLOK:
        epit(nev)
        ment(nev)
        if kepek:
            kep(nev, os.path.join(kepek, nev + '.png'), 0)
            kep(nev, os.path.join(kepek, nev + '-oldal.png'), 38)
