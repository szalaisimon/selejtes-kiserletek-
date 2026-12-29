"""A 2.0 új röntgenképei: hat hasonló körvonalú négyes. Blender nem kell hozzá: python3 art/labor/rontgen_uj.py
Minden rész saját, középen halvány, a szélén világító folt; az átfedések összeadódnak, mint az igazi filmen. Koordináták: 0-100, y lefelé."""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

KI = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'premium')
S = 4 * 384


def maszk(rajz):
    k = Image.new('L', (S, S))
    rajz(ImageDraw.Draw(k), S / 100)
    return k


def kep(nev, reszek):
    ossz = np.zeros((384, 384))
    for rajz, ero, lyuk in reszek:
        m = maszk(rajz)
        if lyuk:
            m = Image.fromarray(np.minimum(np.asarray(m), 255 - np.asarray(maszk(lyuk))))
        m = m.resize((384, 384), Image.LANCZOS)
        a = np.asarray(m) / 255
        szel = 1 - np.asarray(m.filter(ImageFilter.GaussianBlur(7))) / 255
        el = 1 - np.asarray(m.filter(ImageFilter.GaussianBlur(1.6))) / 255
        ossz = 1 - (1 - ossz) * (1 - a * np.clip(ero + 0.42 * szel + 0.5 * el, 0, 1))
    Image.fromarray((np.clip(ossz, 0, 1) * 255).astype('uint8')).convert('RGB').save(os.path.join(KI, f'rtg-{nev}.webp'), quality=88)


F = 0.44
poly = lambda *p: lambda d, k: d.polygon([(x * k, y * k) for x, y in p], fill=255)
el = lambda x, y, rx, ry=None: lambda d, k: d.ellipse([(x - rx) * k, (y - (ry or rx)) * k, (x + rx) * k, (y + (ry or rx)) * k], fill=255)
do = lambda x, y, u, v, r=0: lambda d, k: d.rounded_rectangle([x * k, y * k, u * k, v * k], r * k, fill=255)


def vonal(pts, w):
    def f(d, k):
        q = [(x * k, y * k) for x, y in pts]
        d.line(q, fill=255, width=int(w * k), joint='curve')
        for x, y in q:
            d.ellipse([x - w * k / 2, y - w * k / 2, x + w * k / 2, y + w * k / 2], fill=255)
    return f


def iv(x, y, r, a, b, n=24, ry=None):
    return [(x + r * math.cos(math.radians(a + (b - a) * i / n)), y + (ry or r) * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]


def egyutt(*fs):
    def f(d, k):
        for g in fs:
            g(d, k)
    return f


r = lambda rajz, ero=F, lyuk=None: (rajz, ero, lyuk)

# Hosszúkás, hegyes vagy lángoló végű
kep('ceruza', [r(poly((43, 24), (57, 24), (57, 84), (43, 84))), r(poly((43, 24), (57, 24), (50, 6))), r(poly((47.6, 12), (52.4, 12), (50, 6)), .7), r(do(47.6, 14, 52.4, 82), .3), r(do(42, 80, 58, 85), .6), r(do(43, 85, 57, 94, 3), .3)])
kep('gyertya', [r(do(41, 30, 59, 92, 3)), r(poly((50, 5), (56, 15), (55, 22), (50, 25), (45, 22), (44, 15)), .3), r(vonal([(50, 32), (50, 22)], 1.6), .7), r(vonal([(43, 31), (42, 44)], 5), .3), r(vonal([(57, 31), (58, 38)], 5), .3), r(do(49.3, 34, 50.7, 90), .4)])
kep('repa', [r(poly((38, 30), (43, 25), (57, 25), (62, 30), (59, 52), (54, 78), (50, 94), (46, 78), (41, 52))), r(vonal([(50, 26), (50, 7)], 4), .35), r(vonal([(47, 26), (38, 10)], 4), .35), r(vonal([(53, 26), (62, 10)], 4), .35)] + [r(vonal([(a, y), (b, y + 1)], 1.4), .5) for a, b, y in ((41, 49, 40), (52, 58, 50), (44, 51, 60), (49, 54, 71))])
kep('raketa', [r(poly((41, 30), (44, 17), (50, 6), (56, 17), (59, 30), (59, 74), (41, 74))), r(el(50, 36, 5.5), .7), r(poly((41, 56), (28, 78), (41, 74))), r(poly((59, 56), (72, 78), (59, 74))), r(do(45, 74, 55, 80), .6), r(poly((45, 80), (55, 80), (52, 95), (50, 88), (48, 95)), .25)])

# Füles, dobozos test
kep('bogre', [r(do(24, 26, 66, 82, 6)), r(vonal(iv(66, 53, 15, -80, 80), 6), .35), r(do(24, 26, 66, 31, 2), .55), r(do(28, 38, 62, 78, 4), .22)] + [r(vonal([(x, 20), (x + 3, 14), (x, 8)], 2.2), .25) for x in (36, 45, 54)])
kep('kanna', [r(el(47, 60, 25, 22)), r(vonal([(68, 62), (80, 50), (86, 38)], 7), .4), r(vonal(iv(23, 56, 13, 95, 265), 5), .35), r(do(34, 34, 60, 40, 3), .5), r(el(47, 31, 4.5), .5), r(do(34, 80, 60, 84, 1), .5)])
kep('lakat', [r(do(26, 44, 74, 86, 6)), r(vonal([(35, 46), (35, 30), *iv(50, 30, 15, 180, 360), (65, 46)], 7), .55), r(egyutt(el(50, 60, 5), poly((48, 61), (52, 61), (54, 74), (46, 74))), .75), r(do(30, 48, 70, 82, 4), .15)])
kep('taska', [r(do(20, 38, 80, 82, 7)), r(vonal([(37, 40), (38, 26), (62, 26), (63, 40)], 5), .4), r(do(20, 52, 80, 56), .4), r(do(45, 49, 55, 61, 2), .75), r(do(25, 42, 27, 80), .4), r(do(73, 42, 75, 80), .4)])

# Sok láb
labak = lambda y0, w: [r(vonal([(50 + s * 8, y0 + i * 6), (50 + s * (24 + i), y0 - 12 + i * 11), (50 + s * (31 + i * 1.5), y0 + 2 + i * 15)], w), .4) for s in (-1, 1) for i in range(4)]
kep('pok', [r(el(50, 62, 16, 19)), r(el(50, 37, 9)), r(el(46.5, 34, 1.8), .8), r(el(53.5, 34, 1.8), .8), r(poly((50, 54), (54, 62), (50, 70), (46, 62)), .4)] + labak(36, 2.6))
kep('rak', [r(el(50, 56, 23, 15)), r(vonal([(34, 47), (24, 34)], 4.5), .45), r(vonal([(66, 47), (76, 34)], 4.5), .45), r(el(22, 25, 11), F, poly((22, 25), (15, 8), (29, 8))), r(el(78, 25, 11), F, poly((78, 25), (71, 8), (85, 8))), r(vonal([(44, 43), (43, 34)], 2), .5), r(vonal([(56, 43), (57, 34)], 2), .5), r(el(43, 33, 2.6), .7), r(el(57, 33, 2.6), .7)] + [r(vonal([(50 + s * 18, 62 + i * 2), (50 + s * (30 + i), 66 + i * 6), (50 + s * (31 - i * 2), 76 + i * 5)], 2.6), .4) for s in (-1, 1) for i in range(3)])
kep('polip', [r(el(50, 34, 22, 24)), r(el(43, 40, 3), .75), r(el(57, 40, 3), .75)] + [r(vonal([(50 + x * .55, 52), (50 + x * .8, 66), (50 + x * 1.15, 74), (50 + x * 1.1 + (4 if x > 0 else -4), 88)], 6), .3) for x in (-30, -18, -6, 6, 18, 30)])
kep('teknos', [r(el(50, 54, 27, 24)), r(el(50, 21, 8, 9)), r(el(47, 18, 1.5), .8), r(el(53, 18, 1.5), .8), r(poly((50, 44), (59, 49), (59, 60), (50, 65), (41, 60), (41, 49)), .3), r(poly((47, 76), (53, 76), (50, 88)), .4)] + [r(vonal(p, 1.4), .5) for p in (((50, 44), (50, 32)), ((59, 49), (71, 42)), ((59, 60), (71, 67)), ((50, 65), (50, 77)), ((41, 60), (29, 67)), ((41, 49), (29, 42)))] + [r(el(x, y, 7, 6), .4) for x, y in ((25, 34), (75, 34), (25, 74), (75, 74))])

# Kerek fej, hosszú nyél
kep('gitar', [r(egyutt(el(50, 73, 19, 17), el(50, 54, 14, 12))), r(el(50, 59, 5.5), .6), r(do(46.8, 16, 53.2, 56), .45), r(do(44.5, 5, 55.5, 17, 2), .5), r(do(42, 77, 58, 80), .7)] + [r(do(46.5, y, 53.5, y + 1), .6) for y in range(20, 48, 5)] + [r(el(x, y, 1.7), .7) for x in (43, 57) for y in (8, 13)])
kep('teniszuto', [r(el(50, 32, 20, 26), .45, el(50, 32, 16.5, 22.5)), r(vonal([(41, 55), (48, 66)], 3), .45), r(vonal([(59, 55), (52, 66)], 3), .45), r(do(46.8, 64, 53.2, 95, 2), .5)] + [r(do(x - .4, 11, x + .4, 53), .3) for x in range(38, 64, 4)] + [r(do(35, y - .4, 65, y + .4), .3) for y in range(16, 50, 4)])
kep('serpenyo', [r(el(50, 32, 25)), r(el(50, 32, 20), .15), r(el(48, 33, 12, 10), .2), r(el(51, 31, 4.5), .5), r(do(46.5, 56, 53.5, 95, 3), .45), r(el(50, 90, 1.8), .8)])
kep('nagyito', [r(el(50, 32, 24), .5, el(50, 32, 19)), r(el(50, 32, 19), .1), r(vonal(iv(50, 32, 13, 190, 250), 2.6), .6), r(do(48, 55, 52, 63), .7), r(do(45, 62, 55, 95, 4))])

# L alak
kep('csizma', [r(poly((36, 8), (60, 8), (60, 56), (64, 64), (80, 69), (84, 78), (84, 84), (34, 84), (34, 40))), r(do(33, 84, 85, 89, 1), .6), r(do(34, 89, 48, 93), .6), r(do(35, 8, 61, 15), .5), r(vonal([(40, 74), (58, 72), (78, 78)], 2.2), .45), r(vonal([(48, 20), (47, 68)], 3.4), .3)])
kep('zokni', [r(egyutt(do(38, 8, 62, 66), el(52, 69, 14, 15), do(50, 60, 76, 84, 11), el(72, 72, 12))), r(do(36, 8, 64, 19, 2), .5), r(el(46, 76, 8), .3), r(el(76, 72, 8, 11), .3), r(do(38, 30, 62, 34), .3), r(do(38, 42, 62, 46), .3)])
kep('pipa', [r(poly((56, 40), (82, 40), (80, 68), (76, 78), (68, 80), (60, 78), (56, 68))), r(do(61, 40, 77, 66, 2), .3), r(vonal([(58, 72), (44, 66), (32, 46), (16, 38)], 6.5), .5), r(do(54, 37, 84, 42, 1), .6), r(vonal([(68, 32), (72, 24), (66, 16), (70, 8)], 2.6), .25)])
kep('hokiuto', [r(poly((30, 6), (37, 5), (57, 70), (82, 76), (84, 86), (78, 88), (50, 82))), r(poly((30, 6), (37, 5), (42, 22), (35, 23)), .5), r(poly((62, 72), (82, 76), (84, 86), (64, 85)), .4), r(el(28, 84, 9, 4.5), .6)])

# Lekerekített tégla
kep('taviranyito', [r(do(35, 8, 65, 92, 6)), r(el(50, 17, 3.4), .75), r(do(40, 78, 60, 86, 2), .3)] + [r(el(x, y, 2.6), .6) for x in (42, 50, 58) for y in (30, 39, 48, 57)] + [r(el(50, 69, 4.6), .5)])
kep('mobil', [r(do(33, 8, 67, 92, 6)), r(do(36, 16, 64, 78, 1), .16), r(el(50, 85, 3.4), .6), r(do(45, 11, 55, 13, 1), .7), r(do(40, 44, 60, 70, 1), .35), r(el(59, 24, 2.6), .7)])
kep('csoki', [r(do(33, 8, 67, 92, 3), .3)] + [r(do(x, y, x + 13, y + 15, 2), .3) for x in (36, 51) for y in (12, 31, 50, 69)])
kep('domino', [r(do(33, 8, 67, 92, 5)), r(do(36, 49, 64, 51), .8)] + [r(el(x, y, 3.2), .8) for x, y in ((41, 18), (59, 18), (50, 28.5), (41, 39), (59, 39), (41, 60), (59, 60), (41, 82), (59, 82), (41, 71), (59, 71))])
