"""A Pukivacsora kellékei: az öt felhő, az öt étel, a talpas tál és a fényes bura.

Futtatás:  .venv-blender/bin/python art/labor/vacsora.py [név...]      ->  public/models/labor/puki.glb   (név nélkül mind)

Ugyanaz a szobrászműhely, mint a figuráké (alanyok.py): olvasztott testek, a háló által követett színhatárok, sütött árnyék.
Minden darab az origóban áll, külön néven; a játék (src/minigames/puki/kellek.ts) név szerint veszi elő őket.
A hal buborékai átlátszók, azokat a játék rajzolja.
"""
import os
import sys

from alanyok import *
from sztarok import KI

ANYAG = {}


def anyag(nev, erd, fem=0.):
    """Egy anyag egyszer: a darabok osztoznak rajta."""
    if nev not in ANYAG:
        m = bpy.data.materials.new(nev)
        m.use_nodes = True
        nt = m.node_tree
        bs, vc = nt.nodes['Principled BSDF'], nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Color'
        nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
        bs.inputs['Roughness'].default_value, bs.inputs['Metallic'].default_value = erd, fem
        m.use_backface_culling = True
        ANYAG[nev] = m
    return ANYAG[nev]


class Targy(Creature):
    """Csontok nélküli test, ugyanazzal a mezővel, vágással és árnyéksütéssel."""
    def __init__(self, szin, bor='etel'):
        super().__init__('#ffffff')
        self.main = hexc(szin)
        self.bor = bor
        self.le = 0.

    def mesh(self, name, V, F, N, C, M, W):
        me = bpy.data.meshes.new(name)
        V = V - V3(0, 0, self.le)
        me.from_pydata(V.tolist(), [], F)
        for m in (anyag('etel', .5) if self.bor == 'etel' else anyag('felho', .92), anyag('fenyes', .14), anyag('krom', .16, .85)):
            me.materials.append(m)
        me.polygons.foreach_set('material_index', M)
        me.polygons.foreach_set('use_smooth', [True] * len(F))
        at = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).ravel())
        me.color_attributes.active_color = at
        me.color_attributes.render_color_index = 0
        me.update()
        me.normals_split_custom_set_from_vertices(N.tolist())
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        self.obj = ob

    def csak(self, name):
        """Mező nélkül, kizárólag kész darabokból."""
        self.names = ['root']
        Vs, Fs, Ns, Cs, Ms, k = [], [], [], [], [], 0
        for V, F, N, C, mat, _ in self.parts:
            Vs.append(V); Ns.append(N); Cs.append(C); Fs += [tuple(int(i) + k for i in f) for f in F]; Ms += [mat] * len(F); k += len(V)
        V, N, C = map(np.concatenate, (Vs, Ns, Cs))
        self.mesh(name, V, Fs, N, np.clip(self.bake(V, N, C, Fs, Ms), 0, 1), Ms, None)

    def kesz(self, name, tris):
        self.place_spots()
        self.build(name, tris)

    def test(self, d, k=.1):
        self.add(lambda p: (d(p), None), 'root', k)


def hasab(r, l, power=.32, seg=12):
    """Lekerekített élű hasáb, zárt végekkel."""
    V, F, _ = ball(seg, 9, power)
    k = len(V) - seg
    F = F + [tuple(range(seg))[::-1], tuple(range(k, k + seg))]
    return V * (r, r, l), F, normals(V * (r, r, l), F)


def hab(n, mag, seed=1, sur=11.):
    """Prézli: apró, szabálytalan dudorok."""
    rnd = np.random.default_rng(seed)
    D = norm(rnd.normal(size=(n, 3))) * rnd.uniform(.7, 1.5, (n, 1)) * sur * TAU / 3
    F = rnd.uniform(0, TAU, n)

    def f(p):
        z = np.zeros(len(p))
        for d, a in zip(D, F):
            z += np.sin(p @ d + a)
        return z / math.sqrt(n) * mag
    return f


def felszinen(n, ny=1.):
    """n egyenletesen elszórt irány."""
    i = np.arange(n) + .5
    z = 1 - 2 * i / n
    a = i * 2.39996
    w = np.sqrt(1 - z * z)
    return np.stack([w * np.cos(a), w * np.sin(a) * ny, z], 1)


O = V3(0, 0, 1.38)   # a felhők közepe a szobrászdobozban


def felho_szin(ch, vil, sot):
    vil, sot = hexc(vil), hexc(sot)
    ch.paint.append((lambda p: smooth(2.4, .5, p[:, 2] + .25 * p[:, 1]), sot))
    ch.main = vil
    ch.le = O[2]


# ------------------------------------------------------------------ felhők
def felho_pizza(nev):
    """Kerek: sok dagadt pamacs egyetlen gömbben."""
    ch = Targy('#ffffff', 'felho')
    felho_szin(ch, '#fff3c9', '#f6cf7d')
    ch.ell(O, (.98, .8, .98), 'root')
    rnd = np.random.default_rng(3)
    for i, d in enumerate(felszinen(24)):
        r = (.5, .36, .42, .3)[i % 4] * rnd.uniform(.94, 1.06)
        ch.ell(O + d * V3(1, .8, 1) * (1.36 - r), (r, r, r), 'root', .16)
    ch.kesz(nev, 6500)


def felho_hus(nev):
    """Szögletes: összetorlódott, ropogós kockák."""
    ch = Targy('#ffffff', 'felho')
    felho_szin(ch, '#ffdcb4', '#eda867')
    for (x, y, z), a, (rx, ry, rz) in (((0, 0, 0), .68, (12, -14, 8)), ((-.86, -.2, .66), .4, (-10, 12, -16)), ((.84, -.12, .7), .37, (8, 20, 18)), ((.9, -.26, -.62), .38, (-14, -10, -9)), ((-.88, -.18, -.66), .41, (10, -18, 14)),
                                       ((.06, -.3, 1.04), .27, (20, 8, 32)), ((-1.18, .05, -.02), .25, (0, 25, 10)), ((1.2, .05, .04), .24, (18, 0, -20)), ((0, -.34, -1.06), .26, (12, 30, 5)), ((-.16, -.72, .1), .33, (22, 16, 12)), ((.42, -.62, -.2), .24, (5, 40, -20))):
        ch.box(O + V3(x, y, z), (a, a, a), a * .2, 'root', .035, R=rot(rx, ry, rz))
    n = hab(16, .012, 5, 9)
    ch.mods.append(lambda p, d: np.where(d < .08, d - n(p), d))
    ch.kesz(nev, 6500)


def felho_leves(nev):
    """Csiga: a közepéből kifelé hízó, bordás gomolyag, a végén kunkorral."""
    ch = Targy('#ffffff', 'felho')
    felho_szin(ch, '#fbe0ff', '#c9a2ea')
    P, R = [], []
    for u in np.linspace(0, 1, 26):
        a, r = u * math.pi * 4.7 + .5, .06 + 1.06 * u ** .92
        P.append(O + V3(math.cos(a) * r, .34 * u - .3, math.sin(a) * r))
        R.append(.13 + .2 * math.sin(math.pi * min(1, u * 1.05) ** .85) ** .8 * (.55 + .6 * u))
    P.append(P[-1] + norm(P[-1] - P[-2]) * .3 + V3(.1, 0, .1)); R.append(.05)
    path, rad = spline(P, 130, R)
    hossz = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    borda = 1 + .11 * (np.abs(np.sin(hossz * math.pi / .27)) - .5)
    V, F, N = tube(path, rad * borda, 14)
    t = np.repeat(np.clip(np.linspace(-3, len(V) // 14 - 4, len(V) // 14) / 129, 0, 1), 14)
    ch.ell(O + V3(.95, -.2, 1.0), (.17, .17, .17), 'root', .02); ch.ell(O + V3(-1.16, -.1, -.86), (.2, .2, .2), 'root', .02); ch.ell(O + V3(1.24, -.1, .66), (.1, .1, .1), 'root', .02)
    vil, sot = hexc('#fbe0ff'), hexc('#c9a2ea')
    m = smooth(2.5, .6, V[:, 2])[:, None]
    ch.part((V, F, N), (vil * (1 - m) + sot * m) * (.86 + .14 * np.repeat(borda, 1)[np.minimum(129, (t * 129).astype(int))][:, None]), SKIN, 'root')
    ch.kesz(nev, 900)


def felho_krumpli(nev):
    """Sok apró pamacs, egymástól jól elválva."""
    ch = Targy('#ffffff', 'felho')
    felho_szin(ch, '#f1ffd9', '#bfe88f')
    rnd = np.random.default_rng(11)
    for x, z, r in ((0, .05, .32), (-.76, .16, .27), (.74, .1, .29), (-.37, .72, .27), (.4, .7, .25), (-.38, -.62, .29), (.38, -.63, .27), (-1.24, -.3, .2), (1.24, -.36, .22), (-1.1, .8, .2), (1.08, .74, .22), (.02, 1.24, .2), (0, -1.2, .2), (-1.0, -.95, .18), (.96, -.98, .19)):
        c = O + V3(x, rnd.uniform(-.25, .25), z)
        # Lapos aljú kis felhő: három púp, a középső a legnagyobb.
        ch.ell(c + V3(0, 0, -.18 * r), (r * .95, r * .6, r * .5), 'root', .01)
        for x_, z_, k in ((-.5, .02, .52), (.06, .3, .66), (.56, -.02, .46)):
            ch.ell(c + V3(x_ * r, -.12 * r, z_ * r), (r * k, r * k, r * k), 'root', .05)
    ch.kesz(nev, 8000)


# ------------------------------------------------------------------ ételek
def pizza(nev):
    ch = Targy('#f3bd6c')
    H = np.array([(0, -1.02), (.86, .56), (-.86, .56)], float)

    def szelet(p):
        lejt = p[:, 2] - .16 + .1 * smooth(-.2, -1.0, p[:, 1])     # a hegye lekonyul
        e = np.stack([polysd(p[:, :2], H) + .06, np.abs(lejt) - .035], 1)
        return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - .06
    ch.test(szelet)
    ch.curve([(-.9, .5, .24), (-.45, .72, .28), (0, .78, .29), (.45, .72, .28), (.9, .5, .24)], [.15, .19, .2, .19, .15], 'root', .07, 20)
    sajt = hexc('#ffe08a')

    def sajtos(p):     # a szélén lecsorgó sajt
        f = polysd(p[:, :2] * (1, 1.02), H) + .07 - .06 * np.sin(p[:, 0] * 9 + p[:, 1] * 7) - .5 * np.clip(.2 - p[:, 2], -.05, .12) * (np.sin(p[:, 1] * 11 + np.sign(p[:, 0]) * 1.3) - .2)
        return np.maximum.reduce([f, .1 - p[:, 2], p[:, 1] - .5 - .03 * np.sin(p[:, 0] * 14)])
    ch.region(sajtos, sajt, .035, .05, .04)
    for x, y, r in ((-.34, .22, .19), (.32, .3, .2), (.02, -.28, .18)):
        for g, c, b in ((r, '#e2705a', .035), (r * .72, '#ef8f78', -.008)):
            ch.region(lambda p, x=x, y=y, g=g: np.maximum(np.hypot(p[:, 0] - x, p[:, 1] - y) - g, .1 - p[:, 2]), hexc(c), b, .03, .035)
    for x, y in ((-.06, .1), (.12, .44), (-.12, -.56)):
        ch.spot((x, y, .24), .05, sajt * .93, bump=.02)
    for x, y, a in ((.13, .02, 30), (-.17, .46, -50), (.06, -.62, 100)):   # bazsalikom
        V, F, N = ball(14, 8)
        V = V * (.12, .055, .02); V[:, 2] += .03 * (V[:, 0] / .12) ** 2
        ch.part(place((V, F, normals(V, F)), (x, y, .27 - (.09 if y < -.5 else 0)), rot(0, 0, a)), hexc('#7dbb63'), SKIN, 'root')
    ch.paint.append((lambda p: smooth(.3, .46, p[:, 2]) * smooth(.4, .6, p[:, 1]) * .7, hexc('#d98f45')))
    ch.kesz(nev, 5000)


def hus(nev):
    ch = Targy('#e8a653')
    for x, y, r, m in ((-.38, .06, .55, .15), (.24, -.06, .62, .17), (.02, .2, .52, .15), (.66, .14, .34, .13), (-.72, -.12, .27, .12)):
        ch.ell((x, y, .15), (r, r * .78, m), 'root', .2)
    n = hab(26, .016, 2, 21)
    ch.mods.append(lambda p, d: np.where(d < .1, d - n(p), d))
    ch.paint.append((lambda p: smooth(.2, 1.2, n(p) / .016) * .85, hexc('#f8d089')))
    ch.paint.append((lambda p: smooth(-.2, -1.3, n(p) / .016) * .7, hexc('#b86f2c')))
    # Citromkarika, gerezdekkel.
    c, R = V3(.36, -.3, .42), rot(32, 0, 0) @ rot(0, 0, 10)
    ch.part(place(rlathe([(0, -.05), (.33, -.05, .03), (.33, .05, .03), (0, .05)], 40), c, R), hexc('#ffd84a'), GLOSS, 'root')
    ch.part(place(rlathe([(0, .0), (.29, .0), (.29, .058, .008), (0, .058)], 36), c, R), hexc('#fffbe0'), GLOSS, 'root')
    for i in range(8):
        V, F, N = ball(12, 7, .8)
        V = V * (.105, .083, .02); V[:, 1] *= .35 + .65 * (V[:, 0] / .105 * .5 + .5)
        ch.part(place((V, F, normals(V, F)), c + R @ (rot(0, 0, i * 45) @ V3(.155, 0, .056)), R @ rot(0, 0, i * 45)), hexc('#ffe45e'), GLOSS, 'root')
    for i in range(9):   # petrezselyem
        a = i * 2.4
        ch.part(place(ball(8, 6), (-.46 + .06 * math.cos(a) * math.sqrt(i), .02 + .05 * math.sin(a) * math.sqrt(i), .36 + .02 * (i % 3)), s=(.055, .05, .035)), hexc('#7dbb63') * (.85 + .1 * (i % 3)), SKIN, 'root')
    ch.kesz(nev, 9500)


def leves(nev):
    ch = Targy('#ffffff')
    feher, kek, le = hexc('#fbfdfe'), hexc('#7db9e2'), hexc('#f4b740')
    kulso = [(.0, .0), (.36, .0, .02), (.38, .07, .03), (.62, .16, .1), (.86, .42, .12), (.93, .68, .03), (.99, .72, .02), (.97, .76, .02), (.87, .71, .03), (.8, .5)]
    ch.part(rlathe(kulso, 48, 3), feher, GLOSS, 'root')
    for z, r, w in ((.6, .925, .035), (.5, .9, .014)):
        ch.part(rlathe([(r - .04, z - w), (r + .008, z - w, .006), (r + .024, z + w, .006), (r - .03, z + w)], 56), kek, GLOSS, 'root')
    for s in (1, -1):   # két kis fül
        ch.part(tube(spline([(s * .88, -.14, .6), (s * 1.12, -.12, .64), (s * 1.12, .12, .64), (s * .88, .14, .6)], 18), .045, 10), feher, GLOSS, 'root')
    ch.part(rlathe([(0, .632), (.5, .63), (.84, .625)], 56), le, GLOSS, 'root')
    rnd = np.random.default_rng(4)
    for i in range(9):   # hullámos tészta, félig a lében
        a = i * 2.4; c = V3(math.cos(a), math.sin(a), 0) * (.12 + .17 * math.sqrt(i)); b = rnd.uniform(0, TAU)
        pts = [c + V3(math.cos(b) * t + math.sin(b) * .085 * math.sin(t * 19), math.sin(b) * t - math.cos(b) * .085 * math.sin(t * 19), .635 + .028 * math.sin(t * 9 + i)) for t in np.linspace(-.3, .3, 30)]
        pts = [q * np.r_[np.minimum(1, .78 / max(.01, np.hypot(q[0], q[1]))).repeat(2), 1] for q in pts]
        ch.part(tube(np.array(pts), .036, 7), hexc('#ffeaa6'), GLOSS, 'root')
    for x, y, a in ((.42, -.4, 20), (-.46, -.3, -15), (.1, .5, 10), (-.3, .42, 5), (.02, -.52, -10)):
        ch.part(place(rlathe([(0, -.03), (.135, -.03, .02), (.135, .03, .02), (0, .035)], 22), (x, y, .665), rot(a, a * .7, 0)), hexc('#f28a45'), GLOSS, 'root')
        ch.part(place(rlathe([(0, .036), (.055, .034)], 14), (x, y, .665), rot(a, a * .7, 0)), hexc('#ffb87a'), GLOSS, 'root')
    for i in range(12):
        a, r = i * 2.4 + 1, .2 + .5 * ((i * .37) % 1)
        ch.part(place(ball(8, 5), (math.cos(a) * r, math.sin(a) * r, .655), rot(0, 0, i * 50), (.045, .03, .014)), hexc('#6fb556'), SKIN, 'root')
    ch.csak(nev)


def krumpli(nev):
    """Csíkos papírdoboz, belőle kiálló hasábok."""
    ch = Targy('#fffdf8')

    def doboz(p, be=0.):
        z = p[:, 2]
        w = .4 + .2 * z / .9 - be; m = .2 + .1 * z / .9 - be
        q = np.stack([np.abs(p[:, 0]) - w + .1, np.abs(p[:, 1]) - m + .1], 1)
        d = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - .1
        elol = smooth(-.05, .05, p[:, 1])
        teto = (.72 + .2 * np.abs(p[:, 0] / .6) ** 1.6) * (1 - elol) + (1.12 - .32 * np.abs(p[:, 0] / .6) ** 2) * elol
        return np.maximum(d, np.maximum(z - teto if be == 0 else z - 3, .0 + be - z))
    ch.test(lambda p: smax(doboz(p), -doboz(p, .05), .02) * .85)
    csik = hexc('#f08a78')
    ch.region(lambda p: (np.abs(((p[:, 0] / (.4 + .2 * p[:, 2] / .9) * 3.5 + 4.5) % 2) - 1) - .5) * .15, csik, 0, .03, .07)
    rnd = np.random.default_rng(8)
    for i in range(19):
        x, y = (-.42 + .84 * (i % 7) / 6) * (.95 if i < 14 else .8), (-.12, .03, .15)[i // 7] + rnd.uniform(-.02, .02)
        L = rnd.uniform(.36, .46) + (.09 if i // 7 else 0)
        R = rot(rnd.uniform(-7, 7), x * 34 + rnd.uniform(-7, 7), rnd.uniform(-25, 25))
        V, F, N = place(hasab(.068, L), (x, y, .52 + L * (.75 + .1 * (i // 7))), R)
        t = smooth(L * .5, L, np.abs((V - V3(x, y, .52 + L * .8)) @ R[:, 2]))[:, None]
        a = hexc('#ffd35c') * (.94 + .12 * rnd.random())
        ch.part((V, F, N), a * (1 - t * .75) + hexc('#e89a35') * t * .75, SKIN, 'root')
    ch.kesz(nev, 2600)


def hal(nev):
    ch = Targy('#e8a653')
    n = hab(26, .013, 9, 21)
    rud = (((-.05, .28, .17), 6), ((.02, -.3, .17), -5), ((0, .0, .49), 17))
    for c, a in rud:
        ch.box(c, (.8, .2, .155), .09, 'root', .015, R=rot(0, 0, a))
    # A felsőbe már beleharaptak: fehér, réteges hal van benne.
    R = rot(0, 0, 17)
    har = [V3(.8, -.14, .5), V3(.76, .1, .48), V3(.72, -.02, .66)]

    def harapas(p):
        q = (p - V3(0, 0, .49)) @ R
        return np.minimum.reduce([np.linalg.norm(q - (h - V3(0, 0, .49)), axis=1) - .19 for h in har])
    ch.mods.append(lambda p, d: smax(np.where(d < .1, d - n(p) * (harapas(p) > .02), d), np.where(p[:, 2] > .335, -harapas(p), -9.), .015))
    ch.region(lambda p: np.maximum.reduce([harapas(p) - .018, .345 - p[:, 2]]), lambda p: hexc('#fffaf0') * (.9 + .1 * np.sin(p[:, 2] * 90))[:, None], 0, .03, .03)
    ch.paint.append((lambda p: smooth(.2, 1.2, n(p) / .013) * .85, hexc('#f8d089')))
    ch.paint.append((lambda p: smooth(-.2, -1.3, n(p) / .013) * .7, hexc('#b86f2c')))
    # Zászlócska: ebben tényleg hal van.
    kek = hexc('#74b8e4')
    ch.part(tube(np.array([(-.3, -.08, .55), (-.3, -.08, .8), (-.3, -.08, 1.12)]), .017, 8), hexc('#f2dcb4'), SKIN, 'root')
    ch.part(place(ball(26, 17), (-.22, -.1, 1.2), None, (.31, .085, .185)), kek, GLOSS, 'root')
    for s in (1, -1):
        ch.part(place(ball(14, 9), (.17, -.1, 1.2 + s * .1), rot(0, -s * 38, 0), (.16, .035, .075)), kek * .82, GLOSS, 'root')
    ch.part(place(ball(12, 7), (-.2, -.1, 1.39), rot(0, 14, 0), (.13, .03, .07)), kek * .82, GLOSS, 'root')
    ch.part(place(ball(16, 11), (-.38, -.165, 1.24), None, .062), (1, 1, 1), GLOSS, 'root'); ch.part(place(ball(12, 9), (-.395, -.213, 1.245), None, .034), INK, GLOSS, 'root')
    ch.part(tube(spline([(-.5, -.13, 1.14), (-.44, -.165, 1.115), (-.37, -.175, 1.13)], 9), .012, 6), INK, SKIN, 'root')
    ch.kesz(nev, 9000)


# ------------------------------------------------------------------ edények
def csipkes(prof, seg, n, mely, honnan):
    """Forgástest, a pereme felé egyre hullámosabb szélű."""
    V, F, _ = rlathe(prof, seg, 4)
    r, a = np.hypot(V[:, 0], V[:, 1]), np.arctan2(V[:, 1], V[:, 0])
    V[:, :2] *= (1 + mely * np.cos(a * n) * smooth(honnan, honnan + .25, r))[:, None]
    return V, F, normals(V, F)


def tanyer(nev):
    """Talpas porcelántál: a lapja z=0,2-nél van, a talpa a mélyben."""
    ch = Targy('#ffffff')
    feher, kek = hexc('#fbfdfe'), hexc('#7db9e2')
    ch.part(csipkes([(0, .1), (.3, .09), (.7, .1, .05), (1.02, .19, .02), (1.05, .235, .02), (1.0, .24, .02), (.76, .165, .05), (.7, .15), (0, .15)], 64, 16, .025, .72), feher, GLOSS, 'root')
    ch.part(csipkes([(.84, .19), (.86, .206, .004), (.93, .229, .004), (.95, .2)], 64, 16, .025, .72), kek, GLOSS, 'root')
    T = -.97
    ch.part(rlathe([(.0, T), (.56, T, .03), (.56, T + .06, .03), (.46, T + .11, .05), (.16, T + .2, .1), (.1, T + .42, .1), (.1, T + .5), (.17, T + .53, .02), (.17, T + .58, .02), (.1, T + .62), (.1, T + .8, .1), (.3, .02, .1), (.42, .1)], 40, 4), feher, GLOSS, 'root')
    ch.part(rlathe([(.4, T + .11), (.505, T + .085, .01), (.54, T + .066), (.4, T + .05)], 40), kek, GLOSS, 'root')
    ch.csak(nev)


def fedo(nev):
    """Fényes bura gombbal, a pereme z=0-nál."""
    ch = Targy('#ffffff')
    ezust = hexc('#e6eef4')
    p = [(.86, .0), (.94, .0, .015), (.94, .05, .015), (.885, .065, .02)] + [(.87 * math.cos(t), .07 + .76 * math.sin(t)) for t in np.linspace(.06, 1.36, 18)] + [(.13, .845), (.0, .85)]
    ch.part(rlathe(p, 48, 2), ezust, METAL, 'root')
    for z, w in ((.2, .012), (.26, .008)):
        r = .87 * math.sqrt(1 - ((z - .07) / .76) ** 2)
        ch.part(rlathe([(r - .02, z - w * 2), (r + w, z - w, w * .6), (r + w - .004, z + w, w * .6), (r - .03, z + w * 2)], 48, 2), ezust, METAL, 'root')
    ch.part(rlathe([(.0, .82), (.17, .825, .01), (.16, .86, .015), (.06, .875, .02), (.05, .93)], 28), ezust, METAL, 'root')
    ch.part(place(ball(24, 15), (0, 0, 1.0), None, (.115, .115, .1)), hexc('#ffffff'), GLOSS, 'root')
    # Belül is látszik, amikor felbillen.
    V, F, N = rlathe([(.0, .8), (.45, .71, .2), (.76, .4, .3), (.85, .0)], 40, 3)
    ch.part((V, [f[::-1] for f in F], -N), ezust * .8, METAL, 'root')
    ch.csak(nev)


DARABOK = {f.__name__: f for f in (felho_pizza, felho_hus, felho_leves, felho_krumpli, pizza, hus, leves, krumpli, hal, tanyer, fedo)}


def kep(ki, nevek, w=1500, h=760):
    """Ellenőrző kép: minden darab egymás mellett."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 20; s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'AgX'
    wo = bpy.data.worlds.new('w'); s.world = wo; wo.use_nodes = True
    wo.node_tree.nodes['Background'].inputs[0].default_value = (.62, .66, .82, 1); wo.node_tree.nodes['Background'].inputs[1].default_value = .75
    for at_, e, sz, c in (((-4, -5, 7), 900, 3, (1, .95, .88)), ((5, -4, 3), 300, 3, (.8, .9, 1))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = e, sz, c
        o = bpy.data.objects.new('l', l); o.location = at_; o.rotation_euler = (-Vector(at_)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
    x = 0
    for n in nevek:
        o = bpy.data.objects[n]; f = n.startswith('felho'); sz = 3.0 if f else 2.2
        o.location = (x + sz / 2, 0, 0 if f else -.4); x += sz
        if not f:
            o.rotation_euler = (0, 0, .25)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = x + .2; o = bpy.data.objects.new('c', c); o.location = (x / 2, -12, 5.2); o.rotation_euler = (Vector((x / 2, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o
    s.render.filepath = ki; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    nevek = [a for a in sys.argv[1:] if a in DARABOK] or list(DARABOK)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n in nevek:
        DARABOK[n](n)
        print(n, len(bpy.data.objects[n].data.loop_triangles) or sum(len(p.vertices) - 2 for p in bpy.data.objects[n].data.polygons), flush=True)
    if len(nevek) == len(DARABOK):
        os.makedirs(KI, exist_ok=True)
        path = os.path.join(KI, 'puki.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_vertex_color='MATERIAL', export_texcoords=False, export_cameras=False, export_lights=False)
        print('puki.glb', os.path.getsize(path) // 1024, 'kB')
    if os.environ.get('SZTAR_KEP'):
        kep(os.path.join(os.environ['SZTAR_KEP'], 'kellek-' + nevek[0] + '.png'), nevek, 1500, int(1500 / (sum(3.0 if n.startswith('felho') else 2.2 for n in nevek) + .2) * 2.9))
