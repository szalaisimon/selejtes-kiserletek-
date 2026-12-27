"""Second arena, "Menza": the canteen kitchen of the lab. Fully scripted, Blender 5.x as a Python module.

    .venv-blender/bin/python art/menza.py <stage> [...]      (no stage = the whole pipeline)

Stages: paint, goo, env, movers, platform, export, check   (env takes some minutes, at 2 threads)
Options via environment: MENZA_TMP (work directory), MENZA_SCALE (percent, quick previews).

Same method (and mostly the same helpers) as art/arena.py: the surroundings are one detailed Cycles
picture from the fixed game camera, PROJECTED onto light proxy geometry; the counter is rendered
straight from above into its own texture. The stew has a planar patch in the middle and a polar
strip around it, both with half-turn symmetry, so the mesh "goo" may be rotated about Y freely.
The belts carry a tiling texture; U runs along x, BELT_K repeats per world unit.

Coordinates here are Blender's (Z up); three.js (x, y, z) = (X, Z, -Y).
"""
import json, math, os, struct, sys, tempfile
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'menza.glb')
TMP = os.environ.get('MENZA_TMP') or os.path.join(tempfile.gettempdir(), 'menza-work')
SCALE = int(os.environ.get('MENZA_SCALE', '100'))
os.makedirs(TMP, exist_ok=True)
pi, tau = math.pi, math.tau

HX, HY, THICK = 9.0, 6.5, 1.2            # walkable half extents and thickness
BELTS = {'belt_a': (4.4, 1), 'belt_b': (-4.4, -1)}      # centre in Blender Y, chevron direction along X
BELT_W, BELT_H, BELT_K = 2.4, .02, 2 / 3
GOO, DECK = -14.0, -6.4                  # stew surface, kitchen counter around the pot
PA, PB = 17.0, 14.5                      # half axes of the pot mouth
CAM = Vector((0, -21, 25))
TARGET = Vector((0, -0.5, 0))
TX, TY = 0.63, 0.40      # half extents of the projected picture (tangents); 16:9 needs .612 x .344
CLEAR = '#0e120d'        # colour of the far edges
ATLAS = 2048
ENV_H = 1300             # rows 0..1300 projected view, then the stew strip, then small parts
GOO_Y, GOO_H, GOO_R0, GOO_R1 = 1308, 400, 5.0, 18.6
MOV_Y = 1716
GOO_N, GOO_S = 1600, 38.0                # stew picture from above: pixels, world size
ORTHO = 18.2                             # platform picture from above, world width
TW, TH = 2048, 1486                      # its pixels
SIDE_Y, SIDE_H = 1500, 176               # front panel strip in the same texture
PLAT_H = 1684                            # height of that texture

# ------------------------------------------------------------------ numpy painting helpers


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def vnoise(u, v, nx, ny, seed):
    """Value noise on [0,1)^2, periodic in both axes."""
    g = np.random.default_rng(seed).random((ny, nx), dtype=np.float32)
    x, y = u * nx, v * ny
    xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x0, x1, y0, y1 = xi % nx, (xi + 1) % nx, yi % ny, (yi + 1) % ny
    return (g[y0, x0] * (1 - fx) + g[y0, x1] * fx) * (1 - fy) + (g[y1, x0] * (1 - fx) + g[y1, x1] * fx) * fy


def fbm(u, v, nx, ny, seed, octaves=5):
    s, a, n = 0, 0.5, 0
    for i in range(octaves):
        s = s + a * vnoise(u, v, nx << i, ny << i, seed + i)
        n += a
        a *= 0.5
    return s / n


def mix(a, b, m):
    return a + (np.asarray(b, np.float32) - a) * m[..., None]


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def polygon(px, py, pts):
    """Signed distance to a polygon (negative inside)."""
    d = np.full(px.shape, 1e9, np.float32)
    s = np.ones(px.shape, np.float32)
    for i, (ax, ay) in enumerate(pts):
        bx, by = pts[i - 1]
        ex, ey, wx, wy = bx - ax, by - ay, px - ax, py - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = py >= ay, py < by, ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)


def segment(px, py, a, b):
    ex, ey = b[0] - a[0], b[1] - a[1]
    t = np.clip(((px - a[0]) * ex + (py - a[1]) * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
    return np.hypot(px - a[0] - ex * t, py - a[1] - ey * t)


def new_image(name, a):
    h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    buf = np.ones((h, w, 4), np.float32)
    buf[..., :3] = np.clip(a[::-1], 0, 1)
    img.pixels.foreach_set(buf.ravel())
    return img


def save_png(name, a):
    """a: h x w x 3 (row 0 = top), values as stored."""
    img = new_image(name, a)
    img.filepath_raw = os.path.join(TMP, name + '.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def save_height(name, h):
    """Float EXR: eight bits would show as contour lines under a glossy surface."""
    img = bpy.data.images.new(name, h.shape[1], h.shape[0], alpha=False, float_buffer=True)
    buf = np.ones((*h.shape, 4), np.float32)
    buf[..., :3] = h[::-1, :, None]
    img.pixels.foreach_set(buf.ravel())
    img.filepath_raw, img.file_format = os.path.join(TMP, name + '.exr'), 'OPEN_EXR'
    img.save()
    bpy.data.images.remove(img)


def save_jpeg(name, a, quality):
    img = new_image(name, a)
    img.file_format = 'JPEG'
    p = os.path.join(TMP, name + '.jpg')
    img.save(filepath=p, quality=quality)
    bpy.data.images.remove(img)
    return open(p, 'rb').read()


def load(path, alpha=False):
    img = bpy.data.images.load(path)
    w, h = img.size
    buf = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    a = buf.reshape(h, w, 4)[::-1]
    return a.copy() if alpha else a[..., :3].copy()


def scratches(shape, scale, count, seed, length=(0.4, 2.2)):
    """Sparse thin scratches; returns a 0..1 mask."""
    h, w = shape
    rng = np.random.default_rng(seed)
    m = np.zeros(shape, np.float32)
    for _ in range(count):
        l = rng.uniform(*length) * scale
        a, x, y, bend = rng.uniform(0, tau), rng.uniform(0, w), rng.uniform(0, h), rng.normal(0, 0.25)
        t = np.linspace(0, 1, int(l) * 2 + 2)
        xs = (x + np.cos(a + bend * t) * l * t).astype(int)
        ys = (y + np.sin(a + bend * t) * l * t).astype(int)
        ok = (xs >= 0) & (xs < w - 1) & (ys >= 0) & (ys < h)
        k = rng.uniform(0.25, 1) * np.sin(pi * t[ok])
        np.maximum.at(m, (ys[ok], xs[ok]), k)
        np.maximum.at(m, (ys[ok], xs[ok] + 1), k * 0.5)
    return m


# ------------------------------------------------------------------ painted textures


def emblem(x, y):
    """The dish of the day: a plate that has given up, bent fork, bitten knife. Signed distance."""
    r = np.hypot(x, y)
    d = np.minimum(np.abs(r - 2.0) - .13, np.abs(r - 1.42) - .035)
    for ex in (-.55, .55):
        for s in (-1, 1):
            d = np.minimum(d, segment(x, y, (ex - .24, .30 - .24 * s), (ex + .24, .30 + .24 * s)) - .09)
    d = np.minimum(d, segment(x, y, (-.68, -.55), (.68, -.55)) - .07)
    for sx in (-.51, -.17, .17, .51):
        d = np.minimum(d, segment(x, y, (sx, -.72), (sx, -.38)) - .055)
    fx = x + 3.15
    d = np.minimum(d, segment(fx, y, (0, -1.95), (0, .35)) - .13)
    d = np.minimum(d, segment(fx, y, (-.42, .62), (.42, .62)) - .15)
    for a, b in (((-.45, .6), (-.45, 1.75)), ((-.15, .6), (-.15, 1.8)), ((.15, .6), (.15, 1.7)), ((.45, .6), (.45, 1.15)), ((.45, 1.15), (.85, 1.6))):
        d = np.minimum(d, segment(fx, y, a, b) - .075)
    kx = x - 3.15
    d = np.minimum(d, segment(kx, y, (0, -1.95), (0, -.45)) - .15)
    blade = polygon(kx, y, [(-.26, -.2), (.2, -.2), (.2, 1.9), (-.02, 1.75), (-.26, 1.2)]) - .05
    for by, br in ((.35, .2), (.72, .24), (1.08, .17)):
        blade = np.maximum(blade, br - np.hypot(kx + .34, y - by))
    return np.minimum(d, blade)


def blot(x, y, rng, bx, by, rad, wear):
    """Signed distance of a splash with merged and stray drops."""
    dx, dy = x - bx, y - by
    d = np.hypot(dx, dy) + (wear - .5) * .9
    for _ in range(8):
        a, l, q = rng.uniform(0, tau), rng.uniform(.6, 1.8) * rad, rng.uniform(.12, .5) * rad
        d = np.minimum(d, np.hypot(dx - l * math.cos(a), dy - l * math.sin(a)) + rad - q)
    return d - rad * .88


def paint_platform():
    s = ORTHO / TW
    x, y = np.meshgrid((np.arange(TW, dtype=np.float32) + .5) * s - ORTHO / 2, (TH / 2 - .5 - np.arange(TH, dtype=np.float32)) * s)
    ax, ay = np.abs(x), np.abs(y)
    u, v = x / 24 + .5, y / 24 + .5
    big, fine, wear = fbm(u, v, 5, 5, 1), fbm(u, v, 70, 70, 2, 4), fbm(u, v, 14, 14, 3, 6)
    brushed = fbm(u, v, 9, 420, 4, 3)
    h = np.zeros_like(x)
    lines = lambda d, w: 1 - ss(w, w + 2.2 * s, d)

    # brushed steel counter
    col = np.broadcast_to(rgb('#555e5a'), x.shape + (3,)).copy()
    col *= (1 + .30 * (brushed - .5) + .18 * (big - .5))[..., None]

    # inlaid oilcloth in the middle: tray checks, very low contrast
    cx, cy = 8.28, 2.72
    inlay = ss(-s, s, np.minimum(cx - ax, cy - ay))
    q = 1.036
    i, j = np.floor(x / q + 40).astype(int), np.floor(y / q + 40.5).astype(int)
    odd = (i + j) % 2
    tl = np.random.default_rng(7).uniform(-1, 1, (96, 96)).astype(np.float32)[j, i]
    cloth = mix(np.broadcast_to(rgb('#4a6258'), col.shape), rgb('#3c5048'), odd.astype(np.float32))
    cloth = cloth * (1 + .05 * tl + .20 * (big - .5) + .12 * (fine - .5))[..., None]
    joint = np.minimum(np.abs((x / q + .5) % 1 - .5), np.abs((y / q) % 1 - .5)) * q
    cloth *= (1 - .32 * lines(joint, .012))[..., None]
    col = mix(col, cloth, inlay)
    h -= inlay * .25 + inlay * lines(joint, .014) * .25
    border = np.abs(np.maximum(ax - cx, ay - cy)) - .055     # riveted trim around the cloth
    col = mix(col, rgb('#76807a'), lines(border, 0) * .85)
    h += lines(border, 0) * .7
    col *= (1 - .35 * inlay * (1 - ss(0, .22, -np.maximum(ax - cx, ay - cy))))[..., None]

    # emblem, worn paint
    e = lines(emblem(x, y), 0)
    chipped = ss(.40, .52, wear + .10 * (fine - .5))
    col = mix(col, rgb('#9a8f55'), e * (.20 + .46 * chipped))
    h += e * chipped * .08

    # diner trim along the open edges, two rows of small checks
    n = 1 / .22
    trim = np.maximum((ay > 6.02) & (ay < 6.46) & (ax < 8.96), (ax > 8.52) & (ax < 8.96) & ((ay < 2.98) | (ay > 6.02)))
    chk = ((np.floor((x + 8.96) * n + 40) + np.floor((ay - 6.02) * n + 40)) % 2)
    chk = np.where((ay < 5.9), (np.floor((ax - 8.52) * n + 40) + np.floor((y + 2.98) * n + 40)) % 2, chk).astype(np.float32)
    worn = ss(.34, .44, wear)
    col = mix(col, mix(np.broadcast_to(rgb('#24292a'), col.shape), rgb('#b5a574'), chk), trim * (.35 + .65 * worn))
    lip = np.maximum(ax - 9, ay - 6.5)
    col = mix(col, rgb('#7f8983'), ss(-.045, -.03, lip))

    # belt troughs with side rails
    for c, _ in BELTS.values():
        d = np.abs(y - c) - BELT_W / 2
        col = mix(col, rgb('#1a1f1f'), 1 - ss(-.02, .0, d))
        rail = (d > .02) & (d < .20)
        col = np.where(rail[..., None], np.float32(rgb('#6c7670')) * (.9 + .35 * (brushed[..., None] - .5)), col)
        h += rail * 1.3
        g = lines(np.abs(d - .22), .012)
        col = mix(col, rgb('#1c2323'), g)
        for sg in (-1, 1):
            yy = c + sg * (BELT_W / 2 + .11)
            bx = np.abs((x / 1.0 + .5) % 1 - .5)
            b = np.hypot(bx, y - yy)
            col = mix(col, rgb('#2a3130'), (1 - ss(.055, .085, b)))
            col = mix(col, rgb('#98a29a'), (1 - ss(.040, .058, b)))
            h += 1 - ss(.035, .06, b)

    # wear
    sc = scratches(x.shape, 1 / s, 460, 5) * (.3 + big)
    col = mix(col, rgb('#97a29a'), sc * .34)
    grime = ss(.50, .72, fbm(u, v, 7, 7, 21, 6))
    col *= (1 - .24 * grime)[..., None]
    rng = np.random.default_rng(12)
    for bx, by, r0 in ((-6.3, 1.2, .62), (-5.6, .7, .62), (5.9, -1.5, .7), (6.9, 1.7, .55), (1.4, 2.0, .5)):    # mug rings
        d = np.abs(np.hypot(x - bx, y - by) - r0) + (wear - .5) * .05
        a = np.arctan2(y - by, x - bx) + bx
        col = mix(col, rgb('#241b14'), (1 - ss(.02, .055, d)) * (.18 + .42 * ss(-.6, .8, np.sin(a) + .5 * np.sin(2.3 * a))))
    for bx, by, rad in ((-8.0, -6.0, .3), (7.6, -5.95, .26), (-3.4, 5.95, .22), (8.3, 1.2, .3), (-7.4, -2.2, .24), (3.9, -2.3, .18), (2.2, -6.1, .2)):
        d = blot(x, y, rng, bx, by, rad, wear)
        col = mix(col, rgb('#4a2c2a'), lines(d, 0) * .66)
        col = mix(col, rgb('#7c5a4c'), lines(np.abs(d + .05), .012) * .35)
        h += (1 - ss(-rad * .5, 0, d)) * .5
    save_png('platform_col', col)
    save_height('platform_h', h * .2 + .5)


def paint_belts():
    """One repeat = 1.5 world units along U, 2.4 across V. The chevrons are symmetric in V."""
    w, hh = 256, 384
    u, v = np.meshgrid((np.arange(w, dtype=np.float32) + .5) / w, (np.arange(hh, dtype=np.float32) + .5) / hh)
    x, z = u * 1.5, (v - .5) * BELT_W
    for k, (name, (_, sg)) in enumerate(BELTS.items()):
        fine, wear = fbm(u, v, 24, 38, 101 + 9 * k, 4), fbm(u, v, 5, 8, 104 + 9 * k, 5)
        rib = (u * 6) % 1
        relief = ss(0, .10, rib) * (1 - ss(.86, .96, rib))
        col = np.broadcast_to(rgb('#30332f'), u.shape + (3,)).copy()
        col *= (.90 + .35 * (fine - .5) + .25 * (wear - .5))[..., None]
        c = ((sg * x + np.abs(z) * .62) / 1.5) % 1          # apex leads in the direction of travel
        m = ss(.30, .315, c) * (1 - ss(.66, .675, c)) * (1 - ss(.94, .955, np.abs(z)))
        col = mix(col, rgb('#ab8c42'), m * (.34 + .48 * ss(.33, .47, wear + .15 * (fine - .5))))
        edge = ss(1.01, 1.02, np.abs(z))
        col = mix(col, rgb('#20231f'), edge)
        st = (1 - ss(.055, .075, np.hypot((rib - .5) * .25, np.abs(z) - 1.10)))
        col = mix(col, rgb('#6f776c'), st)
        col *= (.60 + .44 * relief + .10 * np.exp(-((rib - .16) / .05) ** 2))[..., None]
        col *= (1 - .55 * ss(1.13, 1.2, np.abs(z)))[..., None]
        save_png(name, col)


def paint_front():
    """Front panel of the counter, 18 x THICK, relief comes from real knobs in the scene."""
    w, hh = 2048, 138
    u, v = np.meshgrid((np.arange(w, dtype=np.float32) + .5) / w, (np.arange(hh, dtype=np.float32) + .5) / hh)
    x, z = (u - .5) * 18, v * THICK
    brushed, wear, fine = fbm(u, v, 30, 48, 41, 4), fbm(u, v, 48, 4, 42, 5), fbm(u, v, 200, 12, 43, 3)
    col = np.broadcast_to(rgb('#8d968c'), u.shape + (3,)) * (1 + .3 * (brushed[..., None] - .5))
    p = np.abs((x / 3 + .5) % 1 - .5) * 3
    seam = np.minimum(np.abs(p - 1.5), np.minimum(np.abs(z - .16), np.abs(z - 1.06)))
    col = mix(col, rgb('#1d2322'), 1 - ss(.012, .03, seam))
    b = np.hypot(np.abs(np.abs(p - 1.5) - .16), np.abs(np.abs(z - .61) - .33))
    col = mix(col, rgb('#2a302e'), 1 - ss(.05, .07, b))
    col *= (1 - .45 * ss(.48, .66, wear))[..., None]
    n = lambda k, seed: vnoise(u, v * 0, k, 1, seed)
    drip = ss(.64, .70, n(110, 44)) * (1 - ss(-.02, .02, z - (.10 + 1.0 * n(110, 45) ** 1.5)))
    col = mix(col, rgb('#5d4266') * (.8 + .6 * fine[..., None]), drip * .9)
    save_png('front_col', col)


def paint_tiles():
    """Mint tiles, 60 x 50 units, X -30..30, Y -20..30 (counter); the wall uses the same picture."""
    w, hh = 2400, 2000
    s = 60 / w
    x, y = np.meshgrid((np.arange(w, dtype=np.float32) + .5) * s - 30, 30 - (np.arange(hh, dtype=np.float32) + .5) * s)
    u, v = (x + 30) / 60, (y + 20) / 60
    big, fine, wear = fbm(u, v, 9, 9, 51), fbm(u, v, 130, 130, 52, 3), fbm(u, v, 32, 32, 53, 5)
    P = 1.5
    ix, iy = np.floor(x / P).astype(int), np.floor(y / P).astype(int)
    rng = np.random.default_rng(54)
    t, t2 = (rng.random((64, 64)).astype(np.float32)[iy % 64, ix % 64] for _ in range(2))
    dx, dy = np.abs((x / P + .5) % 1 - .5) * P, np.abs((y / P + .5) % 1 - .5) * P
    seam = np.minimum(dx, dy)
    fx, fy = (x / P) % 1 - .5, (y / P) % 1 - .5
    col = np.broadcast_to(rgb('#8cc6b6'), x.shape + (3,)).copy()
    col = mix(col, rgb('#a9bf9c'), (t > .84) * .8)            # sicker ones
    col = mix(col, rgb('#5a9290'), (t2 > .90) * .9)           # replacements of the wrong shade
    col *= (.88 + .20 * t + .25 * (big - .5) + .12 * (fine - .5))[..., None]
    h = np.zeros_like(x) + ss(.035, .12, seam) + (t - .5) * fx * .5 + (t2 - .5) * fy * .5
    crack = np.abs(fbm(u, v, 40, 40, 57, 3) - .5)             # some tiles are cracked
    cr = (1 - ss(.006, .014, crack)) * (t2 < .16)
    miss = (t > .33) & (t < .347)
    col = mix(col, rgb('#23302a'), np.maximum(cr * .85, miss * .92))
    h -= cr * .5 + miss * .9
    g = 1 - ss(.035, .06, seam)
    col = mix(col, rgb('#26332c'), g * .95)
    col *= (1 - .30 * (1 - ss(.03, .32, seam)) * ss(.35, .6, wear))[..., None]
    col = mix(col, rgb('#5a4a2c'), ss(.52, .74, fbm(u, v, 14, 14, 56, 6)) * .62)      # old grease
    rng = np.random.default_rng(58)
    for _ in range(26):
        bx, by, rad = rng.uniform(-24, 24), rng.uniform(-10, 21), rng.uniform(.2, .55)
        w_ = np.s_[max(int((30 - by - 2.5) / s), 0):int((30 - by + 2.5) / s), max(int((bx + 27.5) / s), 0):int((bx + 32.5) / s)]
        d = blot(x[w_], y[w_], rng, bx, by, rad, wear[w_])
        c = rgb(('#6b3a4a', '#a8662a', '#6b3a4a', '#7d8a34')[rng.integers(0, 4)])
        col[w_] = mix(col[w_], c, (1 - ss(-.03, 0, d)) * .85)
        h[w_] += (1 - ss(-.1, 0, d)) * .4
    save_png('tiles_col', col)
    save_height('tiles_h', h * .25 + .5)


def paint_goo():
    """Albedo and height of the stew, seen from above, equal under a half turn."""
    n = GOO_N
    a = (np.arange(n, dtype=np.float32) + .5) / n
    u, v = np.meshgrid(a, a)
    sym = lambda f: (f + f[::-1, ::-1] - 1) / math.sqrt(2) + .5
    w1, w2 = sym(fbm(u, v, 7, 7, 61, 4)) - .5, sym(fbm(u, v, 7, 7, 71, 4)) - .5
    x, y = (u - .5) * GOO_S, (.5 - v) * GOO_S
    r = np.hypot(x, y)
    # stirred: the pattern is dragged around the middle
    tw = .75 * np.sin(r * .22)
    xs, ys = x * np.cos(tw) - y * np.sin(tw), x * np.sin(tw) + y * np.cos(tw)
    us, vs = xs / GOO_S / 1.5 + .5 + w1 * .10, ys / GOO_S / 1.5 + .5 + w2 * .10
    f = sym(fbm(us, vs, 13, 13, 81, 3))
    g = sym(fbm(us + w2 * .03, vs, 21, 21, 91, 3))
    vein = 1 - np.abs(f - g) * 5
    col = np.broadcast_to(rgb('#5d4266'), u.shape + (3,)).copy()
    col = mix(col, rgb('#38283f'), ss(.46, .62, g))
    col = mix(col, rgb('#705844'), ss(.48, .72, f) * .75)
    col = mix(col, rgb('#86698a'), ss(.45, .90, vein) * .6)
    col = mix(col, rgb('#b59ab2'), ss(.90, .995, vein) * .5)
    h = .5 + .9 * (f - .5) + .16 * ss(.6, .95, vein)
    save_png('goo_col', col)
    save_height('goo_h', h)


# ------------------------------------------------------------------ scene building

PROXY = []           # (verts, faces) of the static surroundings that get exported
MOVERS = {}          # name -> dict(pivot, parts=[(verts, faces)])
GROUP = None         # currently built moving part
T = Matrix()         # current local transform
MATS = {}


class at:
    """with at((x, y, z), rz): build in a local frame."""
    def __init__(self, loc, rz=0.0, rx=0.0, ry=0.0, s=1.0):
        self.m = (Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y')
                  @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Scale(s, 4))

    def __enter__(self):
        global T
        self.old = T
        T = T @ self.m

    def __exit__(self, *_):
        global T
        T = self.old


class mover:
    def __init__(self, name, pivot):
        self.name, self.pivot = name, Vector(pivot)

    def __enter__(self):
        global GROUP
        GROUP = self.name
        MOVERS[self.name] = dict(pivot=self.pivot, parts=[])

    def __exit__(self, *_):
        global GROUP
        GROUP = None


def mat(name, color='#808080', rough=.5, metal=0.0, emit=0.0, grime=.35):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    c = (*lin(rgb(color)).tolist(), 1)
    p.inputs['Base Color'].default_value = c
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if emit:
        p.inputs['Emission Color'].default_value = c
        p.inputs['Emission Strength'].default_value = emit
    elif grime:
        co, nz, rm, mx = (nt.nodes.new('ShaderNode' + k) for k in ('TexCoord', 'TexNoise', 'ValToRGB', 'MixRGB'))
        nz.inputs['Scale'].default_value = 1.6
        nz.inputs['Detail'].default_value = 6
        nz.inputs['Roughness'].default_value = .65
        lo, hi = rm.color_ramp.elements
        lo.position, hi.position = .36, .62
        lo.color, hi.color = (1 - grime * 1.6,) * 3 + (1,), (1.15,) * 3 + (1,)
        mx.blend_type = 'MULTIPLY'
        mx.inputs[0].default_value = 1
        mx.inputs[1].default_value = c
        nt.links.new(co.outputs['Object'], nz.inputs['Vector'])
        nt.links.new(nz.outputs[0], rm.inputs[0])
        nt.links.new(rm.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], p.inputs['Base Color'])
    MATS[name] = m
    return m


def textured(name, col, height=None, rough=.6, emit=0.0, bump=.05):
    m = mat(name, grime=0, rough=rough)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage')
    ti.image = bpy.data.images.load(os.path.join(TMP, col + '.png'))
    if emit:
        p.inputs['Base Color'].default_value = (0, 0, 0, 1)
        nt.links.new(ti.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    else:
        nt.links.new(ti.outputs['Color'], p.inputs['Base Color'])
    if height:
        hi, bp = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeBump')
        hi.image = bpy.data.images.load(os.path.join(TMP, height + '.exr'))
        hi.image.colorspace_settings.name = 'Non-Color'
        bp.inputs['Distance'].default_value = bump
        bp.inputs['Strength'].default_value = .9
        nt.links.new(hi.outputs['Color'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m


def obj(name, V, F, material, smooth=True, bevel=0.0, uv=None):
    """Create a render object. V local; T is applied. In a mover group the same mesh is exported."""
    V = [T @ Vector(v) for v in V]
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    if uv is not None:
        l = me.uv_layers.new()
        vi = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', vi)
        l.data.foreach_set('uv', np.asarray(uv, np.float32)[vi].ravel())
    me.materials.append(material)
    o = bpy.data.objects.new((GROUP + '|' if GROUP else '') + name, me)
    bpy.context.scene.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, 1 if GROUP else 3, 'ANGLE'
        b.angle_limit = .6
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=.7)
    if GROUP:
        dg = bpy.context.evaluated_depsgraph_get()
        em = o.evaluated_get(dg).to_mesh()
        MOVERS[GROUP]['parts'].append(([v.co.copy() for v in em.vertices], [tuple(p.vertices) for p in em.polygons]))
    return o


def proxy(V, F):
    if GROUP is None:
        PROXY.append(([T @ Vector(v) for v in V], F))


def grid_box(sx, sy, sz, step=1.6):
    V, F = [], []
    h = (sx / 2, sy / 2, sz / 2)
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        na, nb = max(1, math.ceil(2 * h[a] / step)), max(1, math.ceil(2 * h[b] / step))
        for sg in (-1, 1):
            o = len(V)
            for j in range(nb + 1):
                for i in range(na + 1):
                    p = [0, 0, 0]
                    p[ax], p[a], p[b] = sg * h[ax], h[a] * (2 * i / na - 1), h[b] * (2 * j / nb - 1)
                    V.append(p)
            for j in range(nb):
                for i in range(na):
                    k = o + j * (na + 1) + i
                    q = [k, k + 1, k + na + 2, k + na + 1]
                    F.append(tuple(q if sg > 0 else q[::-1]))
    return V, F


def box(c, size, material, bevel=.06, px=True, name='box'):
    x, y, z = (k / 2 for k in size)
    V = [(c[0] + i * x, c[1] + j * y, c[2] + k * z) for k in (-1, 1) for j in (-1, 1) for i in (-1, 1)]
    F = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    if px:
        v, f = grid_box(*size)
        proxy([(a + c[0], b + c[1], d + c[2]) for a, b, d in v], f)
    return obj(name, V, F, material, bevel=min(bevel, min(size) * .3))


def lathe_mesh(profile, n):
    V, F, rows = [], [], []
    for r, z in profile:
        if r < 1e-6:
            rows.append([len(V)] * n)
            V.append((0, 0, z))
        else:
            rows.append(list(range(len(V), len(V) + n)))
            V += [(r * math.cos(tau * i / n), r * math.sin(tau * i / n), z) for i in range(n)]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = []
            for k in (a[i], a[j], b[j], b[i]):
                if k not in q:
                    q.append(k)
            if len(q) > 2:
                F.append(tuple(q))
    return V, F


def lathe(c, profile, material, n=48, px=True, bevel=0.0, name='lathe', pn=16):
    with at(c):
        if GROUP:
            n = min(n, 14)
        if px and GROUP is None:
            fine = [profile[0]]
            for p, q in zip(profile, profile[1:]):
                k = max(1, math.ceil(math.dist(p, q) / 1.6))
                fine += [(p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k) for i in range(1, k + 1)]
            proxy(*lathe_mesh(fine, pn))
        V, F = lathe_mesh(profile, n)
        return obj(name, V, F, material, bevel=bevel)


def cyl(c, r, h, material, r2=None, n=48, px=True, bevel=.05, name='cyl', pn=16):
    r2 = r if r2 is None else r2
    return lathe(c, [(0, 0), (r, 0), (r2, h), (0, h)], material, n, px, bevel, name, pn)


def ball(c, r, material, px=False, seg=24, name='ball'):
    r = (r, r, r) if isinstance(r, (int, float)) else r
    if GROUP:
        seg = 12

    def sphere(k, n):
        V, F = lathe_mesh([(math.sin(pi * i / k) if 0 < i < k else 0, -math.cos(pi * i / k)) for i in range(k + 1)], n)
        return [(a * r[0], b * r[1], d * r[2]) for a, b, d in V], F
    with at(c):
        if px:
            proxy(*sphere(6, 10))
        return obj(name, *sphere(seg // 2, seg), material)


def smooth_path(pts, k=8):
    P = [Vector(p) for p in pts]
    if len(P) < 3:
        return P
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(k):
            t = j / k
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def tube_mesh(path, radii, n):
    V, F = [], []
    N = None
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if N is None:
            N = t.cross(Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))).normalized()
        N = (N - t * N.dot(t)).normalized()
        B = t.cross(N)
        V += [p + (N * math.cos(tau * j / n) + B * math.sin(tau * j / n)) * radii[i] for j in range(n)]
    for i in range(len(path) - 1):
        F += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
    F += [tuple(range(n))[::-1], tuple(range(len(V) - n, len(V)))]
    return V, F


def tube(pts, r, material, r2=None, px=True, curve=True, n=16, name='tube'):
    r2 = r if r2 is None else r2
    rad = lambda P: [r + (r2 - r) * i / (len(P) - 1) for i in range(len(P))]
    path = smooth_path(pts, 4 if GROUP else 8) if curve else [Vector(p) for p in pts]
    if px and GROUP is None:
        q = smooth_path(pts, 3) if curve else path
        proxy(*tube_mesh(q, rad(q), 6))
    V, F = tube_mesh(path, rad(path), 6 if GROUP else n)
    return obj(name, V, F, material)


def polar(r, a, z=0.0):
    return (r * math.cos(a), r * math.sin(a), z)

def eyewhite():
    return mat('eyewhite', '#f2f0dc', .25, emit=.42)


def pupil():
    return mat('pupil', '#0a0f0f', .3, grime=0)


def eyes(c, r, gap, dead=False, look=(0, -1, .5)):
    """Cartoon eyes that look at the camera; the second one is always a bit too small."""
    L = Vector(look).normalized()
    for s in (-1, 1):
        k = r * (1.0 if s < 0 else .78)
        p = Vector(c) + Vector((s * gap, 0, 0))
        ball(p, k, eyewhite(), name='eye')
        if dead:
            q = p + L * k * .92
            for t in (-1, 1):
                d = Vector((k * .5, 0, t * k * .5))
                tube([q - d, q + d], k * .16, pupil(), curve=False, px=False)
        else:
            ball(p + L * k * .72, k * .45, pupil(), name='pupil')


def glass():
    if 'glass' in MATS:
        return MATS['glass']
    m = bpy.data.materials.new('glass')
    m.use_nodes = True
    nt = m.node_tree
    tr, gl, mx, lw = (nt.nodes.new('ShaderNode' + k) for k in ('BsdfTransparent', 'BsdfGlossy', 'MixShader', 'LayerWeight'))
    tr.inputs[0].default_value = (.86, .97, .9, 1)
    gl.inputs['Roughness'].default_value = .08
    lw.inputs['Blend'].default_value = .30
    nt.links.new(lw.outputs['Fresnel'], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(gl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    MATS['glass'] = m
    return m


def liquid(name, low, high, z0, z1, strength):
    """Glowing liquid: vertical gradient emission."""
    if name in MATS:
        return MATS[name]
    m = mat(name, grime=0)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (0, 0, 0, 1)
    co, sp, mr, cr = (nt.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'SeparateXYZ', 'MapRange', 'ValToRGB'))
    mr.inputs[1].default_value, mr.inputs[2].default_value = z0, z1
    for e, c in zip(cr.color_ramp.elements, (low, high)):
        e.color = (*lin(rgb(c)).tolist(), 1)
    nt.links.new(co.outputs['Position'], sp.inputs[0])
    nt.links.new(sp.outputs['Z'], mr.inputs[0])
    nt.links.new(mr.outputs[0], cr.inputs[0])
    nt.links.new(cr.outputs[0], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m




def paint_small():
    """Steam wisps, the roast on the spit (unwrapped, light included), and its eye."""
    n = 256
    u, v = np.meshgrid((np.arange(n, dtype=np.float32) + .5) / n, (np.arange(n, dtype=np.float32) + .5) / n)
    for k in range(3):
        w1, w2 = fbm(u, v, 3, 3, 201 + 20 * k, 4) - .5, fbm(u, v, 3, 3, 206 + 20 * k, 4) - .5
        f = fbm(u + w1 * .45, v * .55 + w2 * .3, 5, 5, 211 + 20 * k, 5)
        core = np.clip(1 - (np.abs(u - .5 + w1 * .35 * (1 - v)) / (.16 + .26 * (1 - v))) ** 2, 0, 1)
        a = ss(.36, .78, f) * core * ss(0, .45, v) * (1 - ss(.86, 1, v))
        save_png(f'steam{k}', np.repeat(a[..., None], 3, 2))
    w, hh = 384, 256
    u, v = np.meshgrid((np.arange(w, dtype=np.float32) + .5) / w, (np.arange(hh, dtype=np.float32) + .5) / hh)
    wob = fbm(u, v, 5, 4, 231, 4) - .5
    layer = v * 15 + wob * 1.5
    k = np.floor(layer).astype(int)
    e = layer - k
    rng = np.random.default_rng(232)
    t = rng.random(64).astype(np.float32)[k % 64]
    f, g = fbm(u, v, 22, 60, 233, 4), fbm(u, v, 9, 14, 237, 4)
    col = mix(np.broadcast_to(rgb('#b0652c'), u.shape + (3,)).copy(), rgb('#7c3a18'), ss(.25, .85, t + (g - .5)))
    col = mix(col, rgb('#e3a85c'), ss(.56, .74, f) * .7)
    col = mix(col, rgb('#4a1f10'), ss(.60, .74, g) * .6)
    round_ = np.sqrt(np.clip(1 - (e * 2 - 1) ** 2, 0, 1))
    col *= (.40 + .72 * round_ * (1.12 - .45 * e))[..., None]
    col *= (1.12 - .45 * v)[..., None]
    col = np.clip(col + (ss(.80, 1, round_) * ss(.52, .66, f) * (1 - v * .6))[..., None] * rgb('#ffd9a0') * .30, 0, 1)
    save_png('roast', col)
    n = 72
    x, y = np.meshgrid((np.arange(n, dtype=np.float32) + .5) / n * 2 - 1, (np.arange(n, dtype=np.float32) + .5) / n * 2 - 1)
    r = np.hypot(x, y)
    col = np.broadcast_to(rgb('#efe6c8'), r.shape + (3,)) * (1 - .45 * ss(.45, 1, np.hypot(x, y - -.15)))[..., None]
    col = mix(col, rgb('#5a8f3a'), 1 - ss(.50, .54, r))
    col = mix(col, rgb('#2f5a22'), (1 - ss(.03, .07, np.abs(r - .5))))
    col = mix(col, rgb('#0c0d0b'), 1 - ss(.26, .30, r))
    col = mix(col, rgb('#ffffff'), 1 - ss(.10, .14, np.hypot(x + .2, y + .22)))
    save_png('roast_eye', col)


# ------------------------------------------------------------------ props


def eyeball(c, r, iris='#5a8f3a', look=(0, -.75, .65), px=False):
    L = Vector(look).normalized()
    ball(c, r, eyewhite(), px=px, seg=20, name='eye')
    ball(Vector(c) + L * r * .52, r * .58, mat('iris' + iris, iris, .25, grime=0), seg=16)
    ball(Vector(c) + L * r * .84, r * .29, pupil(), seg=12)


def checks(name, c1, c2, size, rz=0.0, loc=(0, 0, 0), rough=.6):
    """Gingham in a local frame."""
    m = mat(name, c1, rough, grime=0)
    nt = m.node_tree
    co, mp, ck = (nt.nodes.new('ShaderNode' + k) for k in ('TexCoord', 'Mapping', 'TexChecker'))
    mp.vector_type = 'TEXTURE'
    mp.inputs['Location'].default_value = loc
    mp.inputs['Rotation'].default_value = (0, 0, rz)
    ck.inputs['Color1'].default_value = (*lin(rgb(c1)).tolist(), 1)
    ck.inputs['Color2'].default_value = (*lin(rgb(c2)).tolist(), 1)
    ck.inputs['Scale'].default_value = 1 / size
    nt.links.new(co.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], ck.inputs['Vector'])
    nt.links.new(ck.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def stained(name, clean, dirty, z0, z1, rough=.35, metal=0.0, wave=1.6):
    """Clean above z1, dirty below z0, runny border."""
    m = mat(name, clean, rough, metal, grime=.0)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo, sep, mp, nz, ad, mr, rm, n2, r2, mx = (nt.nodes.new('ShaderNode' + k) for k in (
        'NewGeometry', 'SeparateXYZ', 'Mapping', 'TexNoise', 'Math', 'MapRange', 'ValToRGB', 'TexNoise', 'ValToRGB', 'MixRGB'))
    mp.inputs['Scale'].default_value = (.45, .45, .10)
    nz.inputs['Detail'].default_value = 1.5
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    nt.links.new(geo.outputs['Position'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], nz.inputs['Vector'])
    ad.operation, ad.inputs[1].default_value = 'MULTIPLY_ADD', wave * 4
    nt.links.new(nz.outputs[0], ad.inputs[0])
    nt.links.new(sep.outputs['Z'], ad.inputs[2])
    mr.inputs[1].default_value, mr.inputs[2].default_value = z0 + wave * 2, z1 + wave * 2
    nt.links.new(ad.outputs[0], mr.inputs[0])
    a, b = rm.color_ramp.elements
    a.color, b.color = (*lin(rgb(dirty)).tolist(), 1), (*lin(rgb(clean)).tolist(), 1)
    a.position, b.position = .30, .62
    nt.links.new(mr.outputs[0], rm.inputs[0])
    n2.inputs['Scale'].default_value, n2.inputs['Detail'].default_value = .9, 7
    a, b = r2.color_ramp.elements
    a.position, b.position, a.color, b.color = .34, .58, (.74, .67, .55, 1), (1.05, 1.05, 1.05, 1)
    nt.links.new(geo.outputs['Position'], n2.inputs['Vector'])
    nt.links.new(n2.outputs[0], r2.inputs[0])
    mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = 1
    nt.links.new(rm.outputs[0], mx.inputs[1])
    nt.links.new(r2.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], p.inputs['Base Color'])
    return m


def steam(c, w, h, k=0, strength=.5, color='#ffe9c4'):
    """A wisp on a card that faces the camera. Only ever seen by the camera."""
    key = f'steam{k}{strength}{color}'
    if key not in MATS:
        m = MATS[key] = bpy.data.materials.new(key)
        m.use_nodes = True
        nt = m.node_tree
        ti, tr, em, mx, mu = (nt.nodes.new('ShaderNode' + n) for n in ('TexImage', 'BsdfTransparent', 'Emission', 'MixShader', 'Math'))
        ti.image = bpy.data.images.load(os.path.join(TMP, f'steam{k % 3}.png'))
        ti.image.colorspace_settings.name = 'Non-Color'
        ti.extension = 'CLIP'
        mu.operation, mu.inputs[1].default_value = 'MULTIPLY', strength
        em.inputs[0].default_value = (*lin(rgb(color)).tolist(), 1)
        em.inputs[1].default_value = .75
        nt.links.new(ti.outputs[0], mu.inputs[0])
        nt.links.new(mu.outputs[0], mx.inputs[0])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(em.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    b = Vector(c)
    f = (CAM - b).normalized()
    side = Vector((0, 0, 1)).cross(f).normalized() * w / 2
    up = f.cross(side).normalized() * h
    o = obj('steam', [b - side, b + side, b + side + up, b - side + up], [(0, 1, 2, 3)], MATS[key], uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    for k_ in ('diffuse', 'glossy', 'transmission', 'shadow'):
        setattr(o, 'visible_' + k_, False)


def ell(o, a, z=0.0):
    """Point on the pot mouth, o outwards."""
    return ((PA + o) * math.cos(a), (PB + o) * math.sin(a), z)


def ell_ring(rows, n=144, inside=False):
    V = [ell(o, tau * i / n, z) for o, z in rows for i in range(n)]
    F = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(rows) - 1) for i in range(n)]
    return V, [f[::-1] for f in F] if inside else F


def jar(x, y, r, h, tint, lid, fill):
    with at((x, y, DECK)):
        liq = liquid(f'liq{x}', tint[1], tint[0], DECK, DECK + h * .9, .85)
        prof = [(0, 0), (r - .15, 0), (r, .18), (r, h * .84), (r * .84, h * .95), (r * .84, h)]
        lathe((0, 0, 0), prof, glass(), n=64, pn=20)
        n = 24
        V = [(r * .95 * math.cos(pi * i / n * 1.16 - .25), r * .95 * math.sin(pi * i / n * 1.16 - .25), z) for z in (.05, h * .82) for i in range(n + 1)]
        obj('liquid', V, [(i, i + 1, i + n + 2, i + n + 1) for i in range(n)], liq)
        lathe((0, 0, .06), [(0, 0), (r * .95, 0)], liq, px=False)
        fill(r * .9, h * .82)
        lathe((0, 0, h), [(r * .84, -.06), (r * .92, 0), (r * .92, .36), (r * .84, .46), (0, .46)], lid, bevel=.03)
        for i in range(24):
            a = tau * i / 24
            box((r * .925 * math.cos(a), r * .925 * math.sin(a), h + .2), (.07, .07, .26), lid, .02, px=False)


def fill_eyes(r, h):
    rng = np.random.default_rng(3)
    k, irises = .56, ('#5a8f3a', '#3f7fb5', '#b5762a', '#5a8f3a', '#8a4fa0')
    for lvl in range(4):
        z = k + lvl * k * 1.55
        for i in range(6):
            a = tau * (i + .5 * (lvl % 2)) / 6 + rng.uniform(-.1, .1)
            q = r - k * 1.02
            eyeball((q * math.cos(a), q * math.sin(a), min(z, h - .2)), k * rng.uniform(.86, 1.05), irises[rng.integers(0, 5)],
                    (rng.uniform(-.45, .45), -.75, rng.uniform(.3, 1.0)))
    for a, q in ((-1.9, .5), (-.7, .55)):     # two look the wrong way
        eyeball((q * math.cos(a), q * math.sin(a), h - .1), k * .95, '#b5762a', (math.cos(a), -.3, .9))


def fill_pickles(r, h):
    green = mat('pickle', '#3f5a1a', .35, grime=.2)
    for i, (a, q, z, tilt) in enumerate(((-1.95, .62, 1.05, .18), (-1.15, .66, 1.25, -.12), (-.35, .6, .95, .2), (-2.8, .6, 1.3, -.1), (1.2, .5, 1.2, .1), (-1.55, .25, 1.75, .3))):
        with at((q * r * .85 * math.cos(a), q * r * .85 * math.sin(a), z), 0, 0, tilt):
            ball((0, 0, 0), (.42, .42, .98), green)
            rng = np.random.default_rng(i)
            for _ in range(9):
                b, zz = rng.uniform(0, tau), rng.uniform(-.7, .7)
                k = .41 * math.sqrt(1 - (zz / .98) ** 2)
                ball((k * math.cos(b), k * math.sin(b), zz), .06, green, seg=8)
            if i < 3 or i == 5:
                eyes((0, -.34, .42), .15, .17, dead=i == 1, look=(0, -1, .7))
                tube([(-.14, -.42, .02), (0, -.44, .10), (.14, -.42, .02)], .035, pupil(), px=False)


def burner(x, y, r):
    dark = MATS['dark']
    with at((x, y, DECK)):
        lathe((0, 0, 0), [(0, 0), (r + .5, 0), (r + .5, .16), (r + .2, .3), (0, .3)], dark, bevel=.03, pn=20)
        fl, tip = mat('flame', '#3f8dff', emit=3.2), mat('flame2', '#ffb45a', emit=3)
        for i in range(26):
            a = tau * i / 26
            with at(polar(r + .06, a, .3), a, 0, .35):
                lathe((0, 0, 0), [(0, 0), (.13, .14), (.07, .38), (0, .62)], fl, n=8, px=False)
                lathe((0, 0, .34), [(.05, 0), (.045, .12), (0, .36)], tip, n=8, px=False)


def stockpot(x, y, r, h, tilt=.0):
    steel, dark = MATS['steel'], MATS['dark']
    burner(x, y, r * .9)
    with at((x, y, DECK + .55)):
        lathe((0, 0, 0), [(0, 0), (r - .12, 0), (r, .14), (r, h - .1), (r + .12, h - .04), (r + .12, h + .06), (r - .05, h + .06), (r - .08, h - .3), (0, h - .3)], MATS['enamel'], n=64, pn=20)
        lathe((0, 0, h * .55), [(r + .01, 0), (r + .01, .22)], MATS['cream'], n=64, px=False)
        for s in (-1, 1):
            tube([(s * r, -.45, h * .7), (s * (r + .55), -.4, h * .72), (s * (r + .55), .4, h * .72), (s * r, .45, h * .7)], .13, dark)
        lathe((0, 0, h - .22), [(0, 0), (r - .1, 0)], MATS['goolid'], n=48, px=False)


def lid(x, y, z, r, rx, ry):
    with at((x, y, z), 0, rx, ry):
        lathe((0, 0, 0), [(r + .1, 0), (r + .1, .12), (r * .9, .22), (r * .4, .5), (0, .55)], MATS['enamel'], n=64, pn=18)
        cyl((0, 0, .5), .16, .18, MATS['dark'], n=20, px=False)
        ball((0, 0, .82), .27, MATS['dark'], px=True)


def tentacle(pts, r, skin, sucker):
    tube(pts, r, skin, .06, n=20)
    path = smooth_path(pts, 6)
    for i in range(2, len(path) - 2, 2):
        p = T @ path[i]
        f = (T.inverted().to_3x3() @ (CAM - p)).normalized()
        k = r + (.06 - r) * i / len(path)
        ball(path[i] + f * k * .75, k * .5, sucker, seg=10)


def tray(x, y, z, rz, w, d, top):
    with at((x, y, z), rz):
        box((0, 0, .06), (w, d, .12), MATS['trayrim'], .05)
        box((0, 0, .125), (w - .3, d - .3, .03), top, .01, px=False)


def pudding(x, y, z, r, h):
    """Fluted jelly with something looking out of it."""
    n, prof = 72, [(.55, 1.0), (.80, .98), (.88, .86), (.93, .5), (1.0, .14), (1.08, .0)]
    V, F = [(0, 0, h)], []
    for q, zz in prof:
        for i in range(n):
            a = tau * i / n
            k = r * q * (1 + .07 * math.cos(9 * a) * (.3 + q * .7))
            V.append((k * math.cos(a), k * math.sin(a), zz * h))
    F += [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    F += [(1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n) for j in range(len(prof) - 1) for i in range(n)]
    with at((x, y, z)):
        obj('jelly', V, F, MATS['jelly'])
        proxy(*lathe_mesh([(r * 1.08, 0), (r, .14 * h), (r * .88, .86 * h), (r * .7, h), (0, h)], 16))
        eyes((0, -r * .80, h * .60), .27, .33, look=(.25, -1, .8))
        tube([(-.32, -r * .97, h * .24), (0, -r * .98, h * .33), (.32, -r * .97, h * .24)], .05, pupil(), px=False)
        ball((0, 0, h + .24), .3, MATS['red'], px=True)
        tube([(0, 0, h + .5), (.08, 0, h + .8), (.3, 0, h + 1.0)], .035, MATS['dark'], px=False)


def toast(x, z, dead, tilt):
    with at((x, 0, z), 0, 0, tilt):
        n = 14
        P = [(-.72, -1), (.72, -1), (.72, .25)] + [(.36 + .46 * math.cos(a), .46 + .40 * math.sin(a)) for a in np.linspace(-.5, pi * .75, n)] \
            + [(-.36 + .46 * math.cos(a), .46 + .40 * math.sin(a)) for a in np.linspace(pi * .25, pi + .5, n)] + [(-.72, .25)]
        for k, y0, y1, m in ((1.0, -.17, .17, 'crust'), (.86, -.185, .185, 'bread')):
            V = [(p[0] * k, yy, p[1] * k) for yy in (y0, y1) for p in P]
            c = len(P)
            F = [tuple(range(c)), tuple(range(2 * c - 1, c - 1, -1))] + [(i, i + c, (i + 1) % c + c, (i + 1) % c) for i in range(c)]
            obj('toast', V, F, MATS[m], bevel=.03)
        proxy(*grid_box(1.5, .34, 1.9))
        eyes((0, -.16, .38), .19, .30, dead=dead, look=(0, -1, .3))
        tube([(-.28, -.2, -.18), (0, -.2, -.06 if dead else -.02), (.28, -.2, -.18)], .05, pupil(), px=False)


def toaster(x, y, rz):
    chrome, dark = MATS['chrome'], MATS['dark']
    with at((x, y, DECK), rz):
        box((0, 0, .15), (4.3, 2.3, .3), dark, .1)
        box((0, 0, 1.35), (4.1, 2.1, 2.2), MATS['mustard'], .42)
        box((0, 0, .55), (4.16, 2.16, .22), chrome, .05, px=False)
        for s in (-1, 1):
            box((s * .95, 0, 2.44), (1.65, .55, .06), dark, .02, px=False)
        toast(-.95, 2.95, True, -.10)
        toast(.95, 2.45, False, .05)
        box((2.12, 0, 1.3), (.1, .3, 1.5), dark, .03, px=False)
        box((2.35, 0, 1.8), (.45, .6, .22), dark, .08)
        cyl((-1.3, -1.02, 1.2), .01, .01, dark, px=False)
        with at((-1.35, -1.05, 1.25), 0, pi / 2):
            cyl((0, 0, 0), .32, .16, chrome, n=24, px=False)
            box((0, 0, .18), (.08, .5, .08), dark, .02, px=False)
        ball((-.55, -1.05, 1.25), .1, MATS['lampr'], seg=12)


def hung(x, kind, swing, y=15.75, z=-1.65):
    """Utensil on the rail."""
    st, dark, wood = MATS['chrome'], MATS['dark'], MATS['wood']
    with at((x, y, z), 0, 0, swing, 1.2):
        tube([(0, .1, .12), (0, -.02, .22), (0, -.12, .05), (0, -.05, -.15)], .05, dark, px=False)
        L = 2.0
        if kind == 'ladle':
            tube([(0, 0, -.1), (0, 0, -L), (0, -.05, -L - .5)], .1, st, n=10)
            lathe((0, -.42, -L - .55), [(0, -.62), (.38, -.55), (.66, -.28), (.74, 0), (.68, 0), (.34, -.45), (0, -.52)], st, n=40, pn=14)
        elif kind == 'turner':
            tube([(0, 0, -.1), (0, 0, -L)], .1, wood, curve=False, n=10)
            box((0, 0, -L - .75), (1.15, .08, 1.5), st, .03)
            for i in (-1, 0, 1):
                box((i * .3, -.05, -L - .75), (.12, .03, .95), dark, .01, px=False)
        elif kind == 'whisk':
            tube([(0, 0, -.1), (0, 0, -L + .4)], .13, wood, curve=False, n=10)
            for i in range(5):
                a = pi * i / 5
                c, s = math.cos(a) * .55, math.sin(a) * .55
                z0 = -L + .4
                tube([(0, 0, z0), (c * .7, s * .7, z0 - .7), (c, s, z0 - 1.4), (0, 0, z0 - 2.0), (-c, -s, z0 - 1.4), (-c * .7, -s * .7, z0 - .7), (0, 0, z0)], .035, st, px=False, n=6)
            with at((0, 0, -L + .4)):
                proxy(*lathe_mesh([(0, -2.0), (.45, -1.75), (.55, -1.3), (.3, -.6), (0, 0)], 10))
        elif kind == 'skimmer':
            tube([(0, 0, -.1), (0, 0, -L)], .1, st, curve=False, n=10)
            with at((0, 0, -L - .72), 0, pi / 2):
                lathe((0, 0, -.05), [(0, 0), (.80, 0), (.86, .08), (.80, .12), (0, .08)], st, n=40, pn=16)
                for i in range(1, 19):
                    q, a = .165 * math.sqrt(i) , i * 2.4
                    cyl((q * math.cos(a), q * math.sin(a), .06), .055, .05, dark, n=8, px=False, bevel=0)
        elif kind == 'cleaver':
            tube([(0, 0, -.1), (0, 0, -1.4)], .17, wood, curve=False, n=12)
            box((-.32, 0, -2.6), (1.35, .1, 2.4), st, .03)
            ball((-.7, -.06, -1.7), (.16, .02, .16), dark, seg=14)
        elif kind == 'fork':
            tube([(0, 0, -.1), (0, 0, -L)], .1, wood, curve=False, n=10)
            for s in (-1, 1):
                tube([(0, 0, -L), (s * .34, 0, -L - .35), (s * .34, -.05, -L - 1.6)], .07, st, .03, n=8)


def bone_hand(x, y, z):
    """Somebody down there is happy with the menu."""
    b = MATS['bone']
    with at((x, y, z), .15, -.15, .06, 1.45):
        for s in (-1, 1):
            tube([(s * .16, 0, -.6), (s * .2, 0, 1.3)], .13, b, curve=False)
        ball((0, 0, 1.55), (.42, .3, .28), b, px=True)
        ball((0, -.05, 2.05), (.55, .34, .52), b, px=True)
        for i in range(4):          # folded fingers
            zz = 1.72 + i * .27
            tube([(.42, -.05, zz), (.62, -.32, zz), (.30, -.50, zz), (-.12, -.42, zz)], .125, b, n=10)
            for q in ((.6, -.32), (.12, -.49)):
                ball((*q, zz), .155, b, seg=12)
        tube([(-.40, -.1, 2.1), (-.52, -.18, 2.6), (-.42, -.18, 3.2)], .15, b, .13, n=12)
        ball((-.52, -.18, 2.62), .19, b, seg=12)
        ball((-.42, -.18, 3.22), .17, b, seg=12)


def shaker(x, y, s=1.0):
    """Pepper caster in the shape of the previous cook."""
    b = MATS['bone']
    with at((x, y, DECK), 0, 0, 0, s):
        cyl((0, 0, 0), .75, .5, MATS['chrome'], r2=.68, n=32)
        box((0, -.1, .82), (.95, .95, .55), b, .2)
        for i in range(5):
            box((-.32 + i * .16, -.60, .80), (.03, .03, .34), pupil(), .005, px=False)
        with at((0, 0, 1.75), 0, -.62):          # looks up at the camera
            ball((0, 0, 0), (1.05, 1.0, .98), b, px=True, seg=36)
            for sx in (-.40, .40):
                ball((sx, -.74, -.02), (.31, .30, .34), pupil(), seg=20)
            ball((0, -.95, -.42), (.11, .10, .15), pupil(), seg=12)
            for i in range(5):
                box((-.26 + i * .13, -.80, -.70), (.035, .12, .26), pupil(), .005, px=False)
            for i in range(9):
                q, a = .13 * math.sqrt(i), i * 2.4
                c, s_ = q * math.cos(a) * 1.3, q * math.sin(a) - .1
                ball((c, s_, .97 * math.sqrt(max(0, 1 - c * c - s_ * s_))), .06, pupil(), seg=8)


def squeeze(x, y, h, m, rz=0.0, tip=False):
    with at((x, y, DECK + (.72 if tip else 0)), rz, pi / 2 if tip else 0):
        lathe((0, 0, 0), [(0, 0), (.66, 0), (.72, .1), (.72, h * .62), (.60, h * .74), (.34, h * .80), (0, h * .8)], m, n=40, pn=14)
        lathe((0, 0, h * .8), [(.36, 0), (.36, .14), (.17, .24), (.08, .75), (0, .75)], m, n=24, px=False)
        for z in (.35, .35 + h * .32):
            lathe((0, 0, z), [(.74, 0), (.74, .07)], MATS['cream'], n=40, px=False)


def splash(x, y, r, seed, m, z=DECK):
    n = 40
    ph = np.random.default_rng(seed).uniform(0, tau, 3)
    f = lambda a: 1 + .16 * math.sin(2 * a + ph[0]) + .13 * math.sin(3 * a + ph[1]) + .09 * math.sin(5 * a + ph[2])
    V = [(x, y, z + .06)] + [(x + r * k * f(a) * math.cos(a), y + r * k * f(a) * math.sin(a), z + dz)
                             for k, dz in ((.8, .06), (1, .008)) for a in np.linspace(0, tau, n, False)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    obj('splash', V, F, m)


# ------------------------------------------------------------------ the kitchen


def palette():
    for a in (('steel', '#7d827a', .32, .8), ('chrome', '#c9c9ba', .30, .55, 0, .2), ('dark', '#1d2322', .45, .3), ('copper', '#b5642f', .32, .8),
              ('cream', '#d9cda4', .45, 0, 0, .25), ('mustard', '#b98a2c', .35, 0, 0, .3), ('wood', '#8a5a2c', .6, 0, 0, .4), ('wood2', '#a8743a', .55, 0, 0, .45),
              ('enamel', '#7c2f28', .22, 0, 0, .25), ('teal', '#1f5a52', .3, 0, 0, .3), ('bone', '#e6dcb6', .5, 0, 0, .18), ('red', '#c43a22', .25, 0, 0, 0),
              ('trayrim', '#6f4a2a', .4), ('jelly', '#5f9a34', .12, 0, .12), ('crust', '#7a4218', .7), ('bread', '#eec27a', .8, 0, 0, .3),
              ('goolid', '#6a4c74', .15, 0, .22), ('ham', '#dc7f84', .3, 0, 0, .2), ('fat', '#e8cdb0', .35, 0, 0, .15), ('skinchef', '#63bd8e', .3, 0, .10),
              ('hat', '#fff4da', .7, 0, .28), ('tent', '#7a4a8c', .3, 0, 0, .2), ('sucker', '#c98fb4', .4, 0, 0, 0), ('salami', '#8f3a34', .4, 0, 0, .3),
              ('coil', '#ff6a1c', .3, 0, 5), ('violet', '#8f6bff', .3, 0, 6), ('lampr', '#ff4326', .3, 0, 3), ('foam', '#b596b4', .3, 0, .12), ('carrot', '#d9742a', .5, 0, 0, .1),
              ('pea', '#7f9a3a', .4, 0, 0, 0)):
        k = dict(zip(('color', 'rough', 'metal', 'emit', 'grime'), a[1:]))
        mat(a[0], **k)


def fresh():
    global T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PROXY.clear(); MOVERS.clear(); MATS.clear()
    T = Matrix()
    palette()


def build_goo():
    """The stew alone, from above. Everything twice, half a turn apart."""
    fresh()
    k = GOO_S / 2
    m = textured('goo', 'goo_col', 'goo_h', .27, bump=.42)
    obj('goo', [(-k, -k, 0), (k, -k, 0), (k, k, 0), (-k, k, 0)], [(0, 1, 2, 3)], m, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    film = mat('film', '#84668a', .10, grime=0)
    bone, rng = MATS['bone'], np.random.default_rng(77)
    spots = []

    def free(r0, r1, rad):
        for _ in range(400):
            r, a = rng.uniform(r0, r1), rng.uniform(0, pi)
            p = (r * math.cos(a), r * math.sin(a))
            if all(math.hypot(p[0] - s * q[0], p[1] - s * q[1]) > rad + q[2] for q in spots for s in (1, -1)):
                spots.append((*p, rad))
                return p
        return None

    things = []
    for kind, rad, count in (('fish', 1.5, 1), ('teeth', .9, 1), ('bone', 1.0, 3), ('eye', .75, 5), ('carrot', .7, 6), ('onion', .7, 2), ('peas', .6, 4), ('bubble', .7, 15), ('small', .45, 34)):
        for _ in range(count):
            p = free(2.5 if kind != 'fish' else 11.5, 16.6 if kind != 'fish' else 14.5, rad)
            if p:
                things.append((kind, p, rng.uniform(0, tau), rng.uniform(.85, 1.15), rng.integers(0, 99)))
    for turn in (0, pi):
        for kind, p, rz, s, sd in things:
            with at((0, 0, 0), turn), at((*p, 0), rz, 0, 0, s):
                if kind == 'eye':
                    eyeball((0, 0, .08), .52, ('#5a8f3a', '#3f7fb5', '#b5762a')[sd % 3], (.25, .1, 1))
                elif kind == 'carrot':
                    for i in range(1 + sd % 3):
                        with at((.42 * i - .3, .3 * (i % 2), .10), 0, .25, .2 * i):
                            cyl((0, 0, 0), .36, .16, MATS['carrot'], n=28)
                            cyl((0, 0, .1), .15, .08, mat('core', '#eb9a45', .5, grime=0), n=16)
                elif kind == 'onion':
                    for q in (.55, .38):
                        lathe((0, 0, .02), [(q, 0), (q + .04, .08), (q - .02, .12), (q - .08, .06)], mat('onion', '#d8c7a0', .3, grime=0), n=36)
                elif kind == 'peas':
                    for i in range(5):
                        ball((.3 * math.cos(i * 2.4) * (i ** .5) * .6, .3 * math.sin(i * 2.4) * (i ** .5) * .6, .05), .15, MATS['pea'])
                elif kind == 'bone':
                    tube([(-.6, 0, .08), (.6, 0, .08)], .13, bone, curve=False)
                    for a in (-1, 1):
                        for b in (-1, 1):
                            ball((a * .68, b * .14, .1), .2, bone)
                elif kind == 'fish':
                    tube([(-.9, 0, .12), (1.0, .1, .12)], .07, bone, .04)
                    for i in range(6):
                        w = .55 - .07 * i
                        tube([(-.35 + i * .22, -w, .02), (-.45 + i * .22, 0, .16), (-.35 + i * .22, w, .02)], .045, bone, n=8)
                    ball((-1.0, 0, .08), (.45, .36, .25), bone)
                    ball((-1.02, .08, .30), .11, pupil())
                    obj('tail', [(1.0, .1, .1), (1.5, .55, .1), (1.35, .1, .1), (1.5, -.35, .1)], [(0, 1, 2, 3)], bone)
                elif kind == 'teeth':
                    tube([(-.5, -.35, .1), (-.45, .3, .1), (0, .5, .1), (.45, .3, .1), (.5, -.35, .1)], .17, mat('gum', '#d9808a', .25, grime=0))
                    for i in range(9):
                        a = pi * i / 8
                        box((.48 * math.cos(a), -.15 + .58 * math.sin(a), .28), (.17, .17, .2), mat('tooth', '#efe9d2', .3, grime=0), .05)
                elif kind == 'bubble':
                    rs = np.random.default_rng(sd)
                    for i in range(rs.integers(2, 6)):
                        q, a = (0, 0) if not i else (rs.uniform(.3, .6), rs.uniform(0, tau))
                        r = .42 if not i else rs.uniform(.1, .26)
                        ball((q * math.cos(a), q * math.sin(a), -.08), r, film)
                        ball((q * math.cos(a), q * math.sin(a), 0), (r * 1.09, r * 1.09, .04), MATS['foam'])
                else:
                    ball((0, 0, -.04), .16 + .001 * sd, film)
    lamp('AREA', (0, 0, 22), (0, 0, 0), 5200, '#ffe6c4', 9)
    lamp('SPOT', (-14, 10, 16), (0, 0, 0), 5200, '#ffddb0', 1.2, spot_size=1.9, spot_blend=.6)
    world('#8a7a6a', .35)


def build():
    fresh()
    steel, dark, copper, chrome = (MATS[k] for k in ('steel', 'dark', 'copper', 'chrome'))

    # --- stew, for bounce light and reflections (the exported mesh has its own picture)
    k = GOO_S / 2
    obj('goo', [(-k, -k, GOO), (k, -k, GOO), (k, k, GOO), (-k, k, GOO)], [(0, 1, 2, 3)], textured('goo', 'goo_col', 'goo_h', .3, bump=.4), uv=[(0, 0), (1, 0), (1, 1), (0, 1)])

    # --- counter (hidden from the environment camera, still blocks light)
    top = textured('platform', 'platform_col', 'platform_h', .56, bump=.05)
    V = [(-HX, -HY, 0), (HX, -HY, 0), (HX, HY, 0), (-HX, HY, 0)]
    obj('platform_top', V, [(0, 1, 2, 3)], top, uv=[(v[0] / ORTHO + .5, v[1] / (ORTHO * TH / TW) + .5) for v in V])
    V = [(sx * HX, sy * HY, z) for z in (-.002, -THICK) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F = [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (4, 7, 6, 5)]
    obj('platform_side', V, F, textured('front', 'front_col', rough=.45), smooth=False,
        uv=[(v[0] / 18 + .5, 1 + min(v[2], 0) / THICK) for v in V])
    for i in range(6):        # knobs and pilot lights on the front panel
        x = -7.5 + 3 * i
        for dx in (-.62, .10):
            with at((x + dx, -HY, -.61), 0, pi / 2):
                lathe((0, 0, 0), [(.33, 0), (.33, .05), (.27, .08), (.24, .3), (0, .32)], dark, n=32, px=False, name='platform_knob')
                with at((0, 0, .33), .5 + i * 1.3 + dx):
                    box((0, .09, 0), (.055, .26, .05), MATS['cream'], .01, px=False, name='platform_mark')
        ball((x + .78, -HY, -.61), .10, MATS['lampr' if i % 3 else 'coil'], seg=14, name='platform_lamp')

    # --- legs of the counter
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl((sx * 7.7, sy * 5.1, GOO - .5), .40, 12.4, steel, n=32, pn=12)
            lathe((sx * 7.7, sy * 5.1, -5.0), [(.42, 0), (.58, .05), (.58, .35), (.42, .4)], dark, n=32, px=False)
            for i in range(9):
                a = i * 2.4 + sx
                ball((sx * 7.7 + .62 * math.cos(a), sy * 5.1 + .62 * math.sin(a), GOO), .16 + .05 * (i % 3), MATS['foam'], seg=12, px=i % 2 == 0)
    for sy in (-1, 1):
        tube([(-7.7, sy * 5.1, -8.2), (7.7, sy * 5.1, -8.2)], .20, steel, curve=False)

    # --- the pot
    wall = stained('potwall', '#d2c8a2', '#4f3a4a', -13.6, -11.2, .25, wave=.8)
    V, F = ell_ring([(0, -5.6), (0, -6.8), (.10, -8), (.22, -9.2), (.35, -10.4), (.45, -11.6), (.55, -12.8), (.6, GOO - .4)], inside=True)
    obj('potwall', V, F, wall)
    proxy(V, F)
    lip = [Vector(ell(.22, tau * i / 180, -5.55)) for i in range(181)]
    V, F = tube_mesh(lip, [.42] * 181, 16)
    obj('lip', V, F[:-2], MATS['teal'])
    V, F = tube_mesh(lip[::2], [.42] * 91, 8)
    proxy(V, F[:-2])
    V, F = ell_ring([(.40, -5.75), (.52, -6.15), (.75, -6.32), (1.75, -6.34), (1.80, -6.40)])
    obj('flange', V, F, steel)
    proxy(V, F)
    for i in range(40):
        a = tau * (i + .5) / 40
        ball(ell(1.32, a, -6.33), (.15, .15, .10), dark, seg=12)
    rng = np.random.default_rng(91)
    chip = mat('chip', '#1b1d1a', .6, grime=0)
    for i in range(46):                                            # chipped enamel
        a = rng.uniform(0, tau)
        q = Vector(ell(0, a))
        r = rng.uniform(.06, .22)
        up = rng.random() < .55
        ball((q.x, q.y, rng.uniform(-6.6, -6.0) if up else rng.uniform(-11, -7)), (r * 1.3, r * 1.3, r), chip, seg=10)
    for s in (-1, 1):       # loop handles
        q = [Vector(ell(.6, math.radians(d), -5.95)) for d in (-20, -4)]
        o = Vector((2.9, -.6, .55))
        P = [q[0], q[0] + o * .55, q[0] + o + Vector((0, .5, 0)), q[1] + o + Vector((0, -.6, 0)), q[1] + o * .55, q[1]]
        tube([(s * p.x, s * p.y, p.z) for p in P], .40, MATS['teal'], n=24)
        for p in q:
            ball((s * p.x, s * p.y, p.z), (.7, .8, .45), MATS['teal'], px=True)

    # --- kitchen counter and wall, mint tiles
    tiles = textured('tiles', 'tiles_col', 'tiles_h', .26, bump=.05)
    n = 144
    V, F = ell_ring([(.3, DECK)] + [(o, DECK) for o in np.arange(1.3, 32, 1.5)], n)
    obj('deck', V, F, tiles, uv=[((v[0] + 30) / 60, (v[1] + 20) / 50) for v in V])
    proxy(V, F)
    wy = 23.6
    xs, zs = np.arange(-36, 36.1, 1.5), np.arange(DECK, 9, 1.5)
    V = [(x, wy, z) for z in zs for x in xs]
    F = [(j * len(xs) + i, j * len(xs) + i + 1, (j + 1) * len(xs) + i + 1, (j + 1) * len(xs) + i) for j in range(len(zs) - 1) for i in range(len(xs) - 1)]
    obj('wall', V, F, tiles, uv=[(v[0] / 60 + .5, (v[2] - DECK) / 50 + .03) for v in V])
    proxy(V, F)
    tube([(-34, wy - .1, DECK + .1), (34, wy - .1, DECK + .1)], .3, MATS['teal'], curve=False, px=False)
    for z, r, m in ((-2.4, .34, copper), (-1.4, .20, steel)):
        tube([(-34, wy - .6, z), (34, wy - .6, z)], r, m, curve=False, px=False)
        proxy(*tube_mesh([Vector((x, wy - .6, z)) for x in np.arange(-34, 35, 2)], [r] * 35, 6))
        for i in range(-8, 9):
            tube([(i * 4 + .8, wy - .6, z), (i * 4 + 1.15, wy - .6, z)], r + .09, dark, curve=False, px=False)

    # --- rail with utensils, centre back
    for s in (-1, 1):
        cyl((s * 6.6, 15.95, DECK), .55, .25, dark, n=28)
        tube([(s * 6.6, 15.95, DECK + .2), (s * 6.6, 15.95, -1.4)], .18, chrome, curve=False, n=16)
        ball((s * 6.6, 15.95, -1.3), .34, MATS['red'], px=True)
    tube([(-6.6 + 1.32 * i, 15.95, -1.4) for i in range(11)], .16, chrome, curve=False, n=16)
    for x, kind, sw in ((-5.3, 'ladle', .05), (-3.2, 'turner', -.04), (-1.2, 'whisk', .03), (1.0, 'cleaver', -.10), (3.15, 'skimmer', .05), (5.2, 'ladle', .10)):
        hung(x, kind, sw)

    # --- left back: things that watch you eat
    jar(-10.2, 16.0, 1.85, 3.7, ('#ffd27a', '#b5561f'), checks('gingham', '#b8332a', '#e8dcc0', .32), fill_eyes)
    stockpot(-15.6, 14.0, 2.35, 2.7)
    lid(-15.2, 13.6, DECK + 3.75, 2.35, -.22, -.30)
    with at((-15.6, 14.0, DECK + 3.1)):
        tentacle([(-1.0, -1.7, -.3), (-1.4, -2.5, .35), (-2.3, -2.9, -.2), (-2.5, -3.1, -1.3), (-1.9, -3.3, -1.9), (-1.5, -3.3, -1.4)], .36, MATS['tent'], MATS['sucker'])
        tentacle([(.9, -1.8, -.3), (1.2, -2.5, .5), (1.9, -2.7, 1.1), (2.5, -2.6, .7), (2.3, -2.6, .3)], .28, MATS['tent'], MATS['sucker'])
    steam((-15.4, 14.2, DECK + 3.4), 5, 7, 1, .7)
    steam((-17.0, 14.0, DECK + 3.4), 4, 5.5, 2, .5)
    with at((-20.4, 17.2, DECK)):
        for i in range(9):
            cyl((.05 * math.sin(i * 3), .05 * math.cos(i * 5), i * .22), 1.7, .16, MATS['cream'], r2=1.8, n=48, bevel=.03, pn=16, px=i in (0, 4, 8))

    # --- left: butcher block
    with at((-20.4, 6.9, DECK), .16):
        box((0, 0, .7), (4.4, 3.4, 1.4), MATS['wood2'], .12)
        for i in range(-2, 3):
            box((i * .85, 0, 1.401), (.03, 3.3, .02), dark, .001, px=False)
        with at((-.7, .55, 1.4), .5, 0, .16):
            box((0, 0, .75), (2.5, .12, 1.7), chrome, .03)
            ball((-.85, -.07, 1.3), (.16, .02, .16), dark, seg=14)
            tube([(1.2, 0, 1.25), (2.6, 0, 1.55)], .19, MATS['wood'], .23, curve=False)
        with at((.2, -.85, 1.98), .1, 0, pi / 2):
            cyl((0, 0, -1.6), .56, 2.0, MATS['salami'], n=36)
            for i in range(4):
                with at((.18 + .09 * i, 0, .62 + i * .22), 0, 0, .3 + .16 * i):
                    cyl((0, 0, 0), .56, .1, MATS['salami'], n=36, bevel=.03)
        ball((-1.4, -.85 - .30, 2.45), .01, dark)
        with at((-1.05, -1.22, 2.32), .1):
            eyes((0, -.02, .02), .20, .22, look=(.6, -1, .8))
        splash(1.3, .9, .5, 4, mat('blob', '#8d3a30', .2, grime=0), 1.4)

    # --- left front: dessert on a pile of trays, sauces
    for i in range(6):
        tray(-19.8, -1.5, DECK + i * .17, .12 + .13 * math.sin(i * 2.3), 3.2, 2.7,
             checks(f'cloth{i}', '#a8382c', '#e0d3b4', .30, .12 + .13 * math.sin(i * 2.3), (-19.8, -1.5, 0)))
    cyl((-19.8, -1.5, DECK + 1.04), 1.32, .1, MATS['cream'], r2=1.42, n=48, bevel=.03, pn=18)
    pudding(-19.8, -1.5, DECK + 1.14, 1.0, 1.55)
    squeeze(-16.6, -8.9, 3.0, MATS['mustard'])
    shaker(-18.3, -6.1, 1.0)

    # --- right back: breakfast, pickles
    toaster(10.9, 15.7, -.16)
    jar(15.9, 13.7, 1.6, 3.2, ('#d6e85a', '#5d7a1c'), MATS['teal'], fill_pickles)
    stockpot(20.3, 16.4, 1.9, 2.4)
    steam((20.2, 16.4, DECK + 3.0), 4.5, 6.5, 0, .6)

    # --- tap over the pot
    tube([(13.2, 13.6, DECK), (13.2, 13.6, -4.2), (12.8, 12.9, -3.2), (12.0, 11.4, -3.1), (11.6, 10.6, -3.6), (11.55, 10.5, -4.3)], .34, copper, n=24)
    tube([(11.55, 10.5, -4.2), (11.54, 10.48, -4.6)], .45, dark, curve=False, n=24)
    lathe((13.2, 13.6, DECK), [(.9, 0), (.9, .15), (.5, .35), (.36, .35)], copper, n=36)
    with at((13.2, 13.6, -3.7)):
        tube([(0, 0, 0), (0, 0, 1.0)], .13, dark, curve=False)
        tube([polar(.62, tau * i / 24, 1.0) for i in range(25)], .11, MATS['red'], curve=False, n=10)
        for i in range(4):
            tube([(0, 0, 1.0), polar(.6, tau * i / 4 + .3, 1.0)], .07, MATS['red'], curve=False, n=8, px=False)
    ball((11.55, 10.5, -5.3), (.17, .17, .26), MATS['goolid'], px=True)
    ball((11.55, 10.5, -7.2), (.14, .14, .24), MATS['goolid'], px=True)

    # --- right: fly catcher
    fx, fy, fz = FLYLAMP
    with at((fx, fy, DECK)):
        cyl((0, 0, 0), 1.35, .22, dark, n=40, pn=18)
        lathe((0, 0, .22), [(1.15, 0), (1.25, .16), (1.15, .12), (0, .06)], steel, n=40, px=False)
        rng = np.random.default_rng(5)
        for i in range(13):                       # yesterday's shift
            a, q = rng.uniform(0, tau), rng.uniform(.3, .95)
            ball((q * math.cos(a), q * math.sin(a), .36), (.13, .09, .08), pupil(), seg=10)
        cyl((0, 0, 1.5), .95, .22, dark, n=40)
        cyl((0, 0, 3.7), .95, .3, dark, r2=.6, n=40)
        for s in (-1, 1):
            tube([(s * 1.05, .1, .1), (s * 1.05, .1, 3.8)], .09, steel, curve=False, px=False)
        tube([(0, 0, 3.9), (0, .1, 4.4), (.4, .3, 4.6)], .08, dark, px=False)
        for i in range(3):
            a = tau * i / 3 + .5
            tube([polar(.38, a, 1.7), polar(.38, a, 3.7)], .17, MATS['violet'], curve=False)
        proxy(*lathe_mesh([(.85, 1.7), (.85, 2.7), (.85, 3.7)], 16))
        for i in range(16):
            a = tau * i / 16
            tube([polar(.88, a, 1.7), polar(.88, a, 3.72)], .03, dark, curve=False, n=6, px=False)

    # --- right: spit roast, heater behind it
    rx, ry, rz = ROAST
    with at((rx, ry, DECK)):
        cyl((0, 0, 0), 1.85, .3, dark, n=48, pn=20)
        lathe((0, 0, .3), [(1.7, 0), (1.8, .2), (1.68, .22), (1.55, .06), (0, .06)], chrome, n=48, px=False)
        with at((1.55, .75, 0), -1.12):
            box((0, .55, 2.9), (3.0, .5, 5.2), chrome, .1)
            box((0, .28, 2.9), (2.6, .1, 4.6), dark, .02, px=False)
            for i in range(7):
                tube([(-1.15, .16, 1.0 + i * .62), (1.15, .16, 1.0 + i * .62)], .13, MATS['coil'], curve=False, px=False)
            box((0, -.6, 5.6), (3.0, 1.9, .2), chrome, .08)
    lamp('AREA', (rx + .9, ry + .45, -3.6), (rx - 3, ry - 1.5, -4.4), 260, '#ff7a28', 2.4)

    # --- right front: the ladle, more seasoning
    a, b = Vector((14.2, -3.0, -13.4)), Vector((14.7, -9.9, -.35))
    d = (b - a).normalized()
    tube([a, a + (b - a) * .5, b], .30, chrome, .24, curve=False, n=24)
    ball(b, .34, dark, px=True)
    with at(a - d * .3, 0):
        lathe((-.5, .7, .9), [(0, -1.1), (.75, -.95), (1.25, -.45), (1.35, 0), (1.25, .02), (1.2, -.15), (0, -.15)], chrome, n=48, pn=18)
        lathe((-.5, .7, .9), [(0, -.08), (1.22, -.08)], MATS['goolid'], n=48, px=False)
        eyeball((-.75, .55, .95), .46, '#5a8f3a', (-.1, -.7, .8), px=True)
        with at((-.05, .95, .88), 0, .2):
            cyl((0, 0, 0), .34, .16, MATS['carrot'], n=24, px=False)
    squeeze(18.9, -6.6, 2.8, MATS['enamel'])
    splash(18.2, -8.0, .7, 9, MATS['enamel'])

    bone_hand(14.9, .3, GOO)
    for i in range(10):
        a = i * 2.4
        ball((15.0 + (.5 + .05 * i) * math.cos(a), .4 + (.5 + .05 * i) * math.sin(a), GOO), .15 + .05 * (i % 3), MATS['foam'], seg=12, px=i % 3 == 0)

    # --- meat hook with the dish that got away
    hx, hy, hz = HOOK
    path = [(hx, hy, z) for z in np.arange(hz + 2.6, 14, .52)]
    for i, p in enumerate(path):          # chain links
        with at(p, 0 if i % 2 else pi / 2):
            tube([(.17 * math.cos(tau * j / 14), 0, .33 * math.sin(tau * j / 14)) for j in range(15)], .065, steel, curve=False, n=8, px=False)
    proxy(*tube_mesh([Vector(p) for p in path[::3]], [.2] * len(path[::3]), 6))
    with mover('bob_hook', (hx, hy, hz)), at((hx, hy, hz)):
        box((0, 0, 2.45), (.95, .5, .95), MATS['mustard'], .14)
        ball((0, -.26, 2.5), (.26, .08, .26), dark)
        tube([(0, 0, 2.0), (0, 0, 1.45), (.42, 0, 1.0), (.36, 0, .45), (-.1, 0, .32), (-.42, 0, .62), (-.46, 0, .95)], .15, chrome, .05)
        ball((0, 0, -.75), (1.05, .78, 1.18), MATS['ham'])
        ball((0, .05, .12), (.56, .5, .45), MATS['fat'])
        tube([(.05, .1, .2), (.05, .1, .62)], .17, MATS['bone'], curve=False)
        eyes((0, -.62, -.42), .27, .33, dead=True, look=(.35, -1, .7))
        tube([(-.38, -.74, -1.05), (-.05, -.83, -.88), (.34, -.76, -1.02)], .06, pupil())
        for s in (-1, 1):
            tube([(s * .85, -.1, -.7), (s * 1.3, -.15, -1.1), (s * 1.28, -.15, -1.6)], .15, MATS['ham'], .11)
            tube([(s * .4, 0, -1.7), (s * .5, -.05, -2.15), (s * .46, -.1, -2.6)], .19, MATS['ham'], .14)
            ball((s * .48, -.22, -2.65), (.21, .32, .13), MATS['ham'])

    # --- the cook tastes from the inside
    cx, cy, cz = COOK
    sk = MATS['skinchef']
    with mover('bob_cook', (cx, cy, cz)), at((cx, cy, cz), .22):
        ball((0, 0, .55), (1.12, 1.0, 1.2), sk)
        eyes((0, -.78, .98), .36, .42, look=(.3, -1, .9))
        tube([(-.5, -.92, .42), (0, -1.03, .26), (.5, -.92, .46)], .075, pupil())
        lathe((0, .12, 1.45), [(.70, 0), (.78, .75), (0, .75)], MATS['hat'])
        for i in range(6):
            a = tau * i / 6 + .3
            ball((.62 * math.cos(a), .12 + .6 * math.sin(a), 2.42), .47, MATS['hat'])
        ball((0, .12, 2.6), .62, MATS['hat'])
        for s in (-1, 1):
            tube([(s * .95, -.2, 0), (s * 1.45, -.4, .35), (s * 1.5, -.5, .9)], .19, sk, .16)
            ball((s * 1.5, -.5, 1.02), .27, sk)
        tube([(1.42, -.62, .55), (1.62, -.62, 2.3)], .08, MATS['wood2'], curve=False)
        ball((1.66, -.62, 2.5), (.27, .12, .36), MATS['wood2'])

    lights()


HOOK, COOK = (-14.3, 3.4, -2.6), (-14.6, -1.3, GOO + .25)
FLYLAMP, ROAST = (18.9, 9.8, -3.6), (19.9, 3.6, -5.95)


def lamp(kind, loc, target, energy, color, size=1.0, **kw):
    l = bpy.data.lights.new('l', kind)
    l.energy, l.color = energy, lin(rgb(color)).tolist()
    if kind == 'AREA':
        l.size = size
    else:
        l.shadow_soft_size = size
    for k, v in kw.items():
        setattr(l, k, v)
    o = bpy.data.objects.new('light', l)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    o.visible_glossy = kind == 'AREA'
    bpy.context.scene.collection.objects.link(o)


def world(color, strength):
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*lin(rgb(color)).tolist(), 1)
    bg.inputs[1].default_value = strength


def lights():
    # key comes from the same side as the sun of the engine (-7, 18, 7)
    lamp('SPOT', (-9, -9, 24), (0, 0, 0), 15000, '#ffe3b4', 2.5, spot_size=.98, spot_blend=.9)
    lamp('AREA', (0, 6, 26), (0, 8, -6), 4600, '#e6e6bc', 16)
    for s in (-1, 1):
        lamp('SPOT', (s * 11.5, 8, 8), (s * 13.2, 15.4, -5), 6000, '#ffb868', 1, spot_size=1.25, spot_blend=.8)      # tungsten pendants
        lamp('SPOT', (s * 17.5, -3, 7), (s * 19.8, 4, -6), 4200, '#ffb868', 1, spot_size=1.4, spot_blend=.8)
        lamp('SPOT', (s * 16.0, -13, 5), (s * 18.6, -5.5, -6), 2600, '#ffc070', .8, spot_size=1.5, spot_blend=.8)
    lamp('SPOT', (0, 7, 8), (0, 16.4, -5), 5200, '#ffb868', 1, spot_size=1.25, spot_blend=.8)
    fx, fy, fz = FLYLAMP
    lamp('POINT', (fx - 1.6, fy - 1.6, -3.4), (0, 0, 0), 190, '#8a5cff', .4)
    for x, y in ((-15.6, 11.2), (20.3, 13.6)):
        lamp('POINT', (x, y, DECK + .5), (0, 0, 0), 40, '#4f8dff', .3)
    lamp('AREA', (0, -17, 3), (0, -6.5, -1), 420, '#ffd9a0', 5)          # front panel
    # stew glow from below
    lamp('AREA', (0, 0, GOO + .3), (0, 0, 0), 360, '#a878b0', 22)
    world('#5a6a50', .28)


# ------------------------------------------------------------------ rendering


def setup(w, h, samples, percent=SCALE):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples if percent > 60 else samples // 3
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .02
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 5
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.threads_mode, sc.render.threads = 'FIXED', 2
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, percent
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    return sc


def camera(tx=None, vfov=None, pull=1.0, ortho=None):
    c = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    c.clip_end = 200
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
        o.location = (0, 0, 20)
        c.clip_start = 19
        return
    o.location = Vector((0, -21 * pull, 25 * pull))
    o.rotation_euler = (TARGET - o.location).to_track_quat('-Z', 'Y').to_euler()
    if vfov:
        c.sensor_fit, c.angle = 'VERTICAL', math.radians(vfov)
    else:
        c.sensor_fit, c.angle = 'HORIZONTAL', 2 * math.atan(tx)


def render(name):
    bpy.context.scene.render.filepath = os.path.join(TMP, name)
    bpy.ops.render.render(write_still=True)


def blur(a, sigma):
    h, w = a.shape[:2]
    pad = int(sigma * 3)
    a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'edge')
    H, W = a.shape[:2]
    k = np.exp(-2 * (pi * sigma) ** 2 * (np.fft.fftfreq(H)[:, None] ** 2 + np.fft.rfftfreq(W)[None] ** 2))
    out = np.stack([np.fft.irfft2(np.fft.rfft2(a[..., i]) * k, (H, W)) for i in range(3)], -1)
    return out[pad:pad + h, pad:pad + w].astype(np.float32)


def tone(x):
    """Soft shoulder that keeps the saturated colours of a cartoon. Linear in, sRGB out."""
    x = np.maximum(x, 0)
    return srgb(np.where(x < .55, x, .55 + .45 * (1 - np.exp(-(x - .55) / .45))))


# ------------------------------------------------------------------ assembling and exporting


def project(p):
    """World point -> atlas pixel (x, y from the top) of the projected view."""
    f = (TARGET - CAM).normalized()
    rgt = f.cross(Vector((0, 0, 1))).normalized()
    up = rgt.cross(f)
    d = p - CAM
    z = d.dot(f)
    return (d.dot(rgt) / z / TX * .5 + .5) * ATLAS, (.5 - d.dot(up) / z / TY * .5) * ENV_H


def triangles(F):
    return [(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)]


def resize_to(a, w, h):
    """Nearest; only used for reduced-scale previews."""
    if a.shape[:2] == (h, w):
        return a
    return a[(np.arange(h) * a.shape[0] // h)][:, (np.arange(w) * a.shape[1] // w)]


def dilate(c, m, n):
    """Grow colours outwards from the covered pixels so filtering never meets a black border."""
    m = (m > .5).astype(np.float32)
    c = c * m[..., None]
    for _ in range(n):
        s, k = np.zeros_like(c), np.zeros_like(m)
        for sh in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s += np.roll(c, sh, (0, 1))
            k += np.roll(m, sh, (0, 1))
        new = (m < .5) & (k > 0)
        c[new] = s[new] / k[new][:, None]
        m[new] = 1
    return c

def stage_paint():
    paint_platform(); paint_belts(); paint_front(); paint_tiles(); paint_goo(); paint_small()


def stage_goo():
    build_goo()
    setup(GOO_N, GOO_N, 64)
    camera(ortho=GOO_S)
    render('goo.exr')
    a = load(os.path.join(TMP, 'goo.exr'))
    save_png('goo_lit', tone((a + a[::-1, ::-1]) / 2))      # highlights too must survive a half turn


def stage_env():
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name:
            o.hide_render = True
        if o.name.startswith('platform'):
            o.visible_camera = False
    setup(ATLAS, ENV_H, 96)
    camera(tx=TX)
    render('env.exr')
    stage_envpost()


def stage_envpost():
    a = load(os.path.join(TMP, 'env.exr'))
    h, w = a.shape[:2]
    k = w / ATLAS
    hot = np.clip(a - .75, 0, 3)
    a = a + blur(hot, 9 * k) * .30 + blur(hot, 38 * k) * .26 + blur(hot, 110 * k) * .14
    # vignette towards the clear colour of the page
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (x / w * 2 - 1) * TX, (1 - y / h * 2) * TY
    v = ss(.42, .76, np.hypot(x, y * 1.35))[..., None]
    a = a * (1 - .55 * v) + lin(rgb(CLEAR)) * v * .5
    save_png('env', tone(a))


def stage_movers():
    build()
    for o in bpy.context.scene.objects:
        if '|' not in o.name and o.type == 'MESH':
            o.visible_camera = False
    sc = setup(ATLAS, ENV_H, 96)
    sc.render.film_transparent = True
    camera(tx=TX)
    render('movers.exr')


def stage_platform():
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name:
            o.hide_render = True
        elif o.type == 'MESH' and not o.name.startswith('platform'):
            o.visible_camera = False
    sc = setup(TW, TH, 96)
    camera(ortho=ORTHO)
    render('platform.exr')
    # the front panel, straight on
    cam = sc.camera
    cam.location, cam.rotation_euler, cam.data.ortho_scale = (0, -30, -THICK / 2), (pi / 2, 0, 0), 2 * HX
    sc.render.resolution_y = SIDE_H
    render('front.exr')
    # light alone, for the belts
    cam.location, cam.rotation_euler, cam.data.ortho_scale = (0, 0, 20), (0, 0, 0), ORTHO
    m = mat('white', '#e7e7e7', 1, grime=0)
    m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    bpy.data.objects['platform_top'].data.materials[0] = m
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 364, 264, 100
    render('light.exr')


# ------------------------------------------------------------------ export


SWATCH = dict(fly='#14120e', wing='#a9b9bd', flyeye='#a8321e', skewer='#a9a795', onion='#e2d3ab', onion2='#a88c52')


def small_parts():
    """Hand built moving parts that turn all the way around; UVs in atlas pixels relative to MOV_Y."""
    out = {}

    class Part:
        def __init__(self):
            self.P, self.UV, self.I = [], [], []

        def add(self, V, F, uv):
            o = len(self.P)
            self.P += [Vector(v) for v in V]
            self.UV += uv
            self.I += [o + i for t in triangles(F) for i in t]

    sw = {k: (1800 + 30 * (i % 8) + 12, 12 + 30 * (i // 8)) for i, k in enumerate(SWATCH)}
    # roast: u around, v down
    p = Part()
    n, m, h = 26, 13, 3.9
    rng = np.random.default_rng(44)
    ph = rng.uniform(0, tau, (m + 1, 3))
    V, uv = [], []

    def radius(t):
        return .66 + .70 * float(ss(0, .62, t)) - .42 * float(ss(.80, 1, t))
    for j in range(m + 1):
        t = 1 - j / m
        for i in range(n + 1):
            a = tau * i / n
            r = radius(t) * (1 + .055 * math.sin(2 * a + ph[j, 0]) + .05 * math.sin(3 * a + ph[j, 1]) + .025 * math.sin(7 * a + ph[j, 2]))
            V.append((r * math.cos(a), r * math.sin(a), .35 + t * h))
            uv.append((2 + 380 * i / n, 2 + 252 * j / m))
    F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(m) for i in range(n)]
    p.add(V, F, uv)
    o = [V[i] for i in range(n)]
    p.add(o + [(0, 0, h + .45)], [(i, (i + 1) % n, n) for i in range(n)], [(2 + 380 * i / n, 3) for i in range(n)] + [(190, 40)])
    for (r, z), c in zip(((.62, h + .62), (.40, h + .95)), ('onion', 'onion2')):
        S, f = lathe_mesh([(0, -.3), (.8, -.2), (1, .05), (.75, .35), (0, .5)], 12)
        p.add([(a * r, b * r, z + d * r) for a, b, d in S], f, [sw[c]] * len(S))
    S, f = lathe_mesh([(.09, 0), (.09, h + 2.0), (0, h + 2.0)], 6)
    p.add(S, f, [sw['skewer']] * len(S))
    for a, t, r in ((-1.2, .62, .36), (1.0, .42, .30), (2.9, .75, .33)):
        d = Vector((math.cos(a), math.sin(a), .28)).normalized()
        c = Vector((math.cos(a), math.sin(a), 0)) * radius(t) * .96 + Vector((0, 0, .35 + t * h))
        sx, sy = Vector((0, 0, 1)).cross(d).normalized(), None
        sy = d.cross(sx)
        S, f = lathe_mesh([(1, -.2), (1, .1), (.86, .5), (.5, .87), (0, 1)], 14)
        p.add([c + (sx * v[0] + sy * v[1] + d * v[2]) * r for v in S], f, [(386 + 36 + v[0] * 33, 36 - v[1] * 33) for v in S])
    out['spin_roast'] = (ROAST, p)
    # flies
    p = Part()
    for i in range(7):
        a, r, z, s = i * 2.4, 1.55 + .22 * (i % 4), -.9 + .42 * i % 2.1, .24 + .03 * (i % 3)
        c, f_ = Vector(polar(r, a, z)), Vector((-math.sin(a), math.cos(a), .25 * math.sin(i * 2)))
        f_.normalize()
        sd = Vector((0, 0, 1)).cross(f_).normalized()
        up = f_.cross(sd)
        tr = lambda V: [c + (f_ * v[0] + sd * v[1] + up * v[2]) * s for v in V]
        S, f = lathe_mesh([(0, -1), (.55, -.6), (.62, .1), (0, .8)], 7)
        p.add(tr([(v[2], v[0], v[1]) for v in S]), f, [sw['fly']] * len(S))
        for q in (-1, 1):
            S, f = lathe_mesh([(0, -1), (1, 0), (0, 1)], 5)
            p.add(tr([(.72 + v[0] * .27, q * .30 + v[1] * .27, .22 + v[2] * .27) for v in S]), f, [sw['flyeye']] * len(S))
            p.add(tr([(.25, q * .1, .5), (-.15, q * 1.25, 1.0), (-.95, q * 1.35, .85), (-1.0, q * .55, .6)]), [(0, 1, 2, 3)], [sw['wing']] * 4)
    out['spin_flies'] = (FLYLAMP, p)
    return out, sw


def stage_export():
    build()
    # ---- atlas
    atlas = np.zeros((ATLAS, ATLAS, 3), np.float32) + rgb(CLEAR)
    atlas[:ENV_H] = resize_to(load(os.path.join(TMP, 'env.png')), ATLAS, ENV_H)
    atlas[ENV_H:GOO_Y] = atlas[ENV_H - 1]
    # stew: polar strip outside GOO_R0, planar patch inside
    goo = load(os.path.join(TMP, 'goo_lit.png'))
    gs = goo.shape[0]
    shade = lambda r: (.30 + .70 * ss(6.5, 14.0, r)) * (1 - .42 * ss(15.2, 17.6, r))

    def sample(x, y):
        fx, fy = (x / GOO_S + .5) * gs - .5, (.5 - y / GOO_S) * gs - .5
        x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
        a, b = (fx - x0)[..., None], (fy - y0)[..., None]
        x0, y0 = np.clip(x0, 0, gs - 2), np.clip(y0, 0, gs - 2)
        c = (goo[y0, x0] * (1 - a) + goo[y0, x0 + 1] * a) * (1 - b) + (goo[y0 + 1, x0] * (1 - a) + goo[y0 + 1, x0 + 1] * a) * b
        return c * shade(np.hypot(x, y))[..., None]
    a, r = np.meshgrid((np.arange(ATLAS) + .5) / ATLAS * pi, GOO_R0 + np.arange(GOO_H) / (GOO_H - 1) * (GOO_R1 - GOO_R0))
    atlas[GOO_Y:GOO_Y + GOO_H] = sample(r * np.cos(a), r * np.sin(a))
    atlas[GOO_Y + GOO_H:MOV_Y] = atlas[GOO_Y + GOO_H - 1]
    PC, PW = (ATLAS - 126, MOV_Y + 200), 124         # planar patch: centre and half size in pixels
    c = (np.arange(2 * PW) + .5 - PW) / (PW - 6) * GOO_R0
    x, y = np.meshgrid(c, -c)
    atlas[PC[1] - PW:PC[1] + PW, PC[0] - PW:PC[0] + PW] = sample(x, y)

    parts, sw = small_parts()
    for k, (x, y) in sw.items():
        atlas[MOV_Y + y - 13:MOV_Y + y + 14, x - 13:x + 14] = rgb(SWATCH[k])
    RX = 4
    atlas[MOV_Y:MOV_Y + 256, RX:RX + 384] = load(os.path.join(TMP, 'roast.png'))
    atlas[MOV_Y:MOV_Y + 72, RX + 386:RX + 458] = load(os.path.join(TMP, 'roast_eye.png'))
    mv = resize_to(load(os.path.join(TMP, 'movers.exr'), True), ATLAS, ENV_H)
    al = mv[..., 3]
    mcol = tone(mv[..., :3] / np.maximum(al, 1e-3)[..., None])
    cursor = RX + 464
    for name, m in MOVERS.items():
        pts = [project(v) for V, _ in m['parts'] for v in V]
        x0, x1 = max(int(min(p[0] for p in pts)) - 6, 0), min(int(max(p[0] for p in pts)) + 7, ATLAS)
        y0, y1 = max(int(min(p[1] for p in pts)) - 6, 0), min(int(max(p[1] for p in pts)) + 7, ENV_H)
        print('mover', name, x1 - x0, 'x', y1 - y0)
        assert MOV_Y + y1 - y0 <= ATLAS and cursor + x1 - x0 < 1780, name + ' does not fit'
        atlas[MOV_Y:MOV_Y + y1 - y0, cursor:cursor + x1 - x0] = dilate(mcol[y0:y1, x0:x1], al[y0:y1, x0:x1], 12)
        m['shift'] = (cursor - x0, MOV_Y - y0)
        cursor += x1 - x0 + 6

    def uvs(V, shift=(0, 0)):
        return [((p[0] + shift[0]) / ATLAS, (p[1] + shift[1]) / ATLAS) for p in map(project, V)]

    # ---- surroundings: keep what the camera (with shake and 4:3 pull back) can see
    nodes = []
    P, UV, I = [], [], []
    for V, F in PROXY:
        uv, use = uvs(V), {}
        for t in triangles(F):
            a, b_, c = (V[i] for i in t)
            nrm = (b_ - a).cross(c - a)
            if nrm.length < 1e-7 or nrm.normalized().dot((CAM - (a + b_ + c) / 3).normalized()) < -.06:
                continue
            xs, ys = [uv[i][0] for i in t], [uv[i][1] * ATLAS / ENV_H for i in t]
            if max(xs) < 0 or min(xs) > 1 or max(ys) < 0 or min(ys) > 1:
                continue
            for i in t:
                if i not in use:
                    use[i] = len(P)
                    P.append(V[i])
                    UV.append((uv[i][0], min(uv[i][1], (ENV_H - .5) / ATLAS)))
                I.append(use[i])
    nodes.append(dict(name='surroundings', P=P, UV=UV, I=I, mat=0))

    # ---- stew
    n = 96
    P, UV = [Vector((0, 0, 0))], [(PC[0] / ATLAS, PC[1] / ATLAS)]
    k = (PW - 6) / GOO_R0
    for i in range(n):
        x, y = polar(GOO_R0, tau * i / n)[:2]
        P.append(Vector((x, y, 0)))
        UV.append(((PC[0] + x * k) / ATLAS, (PC[1] - y * k) / ATLAS))
    I = [q for i in range(n) for q in (0, 1 + i, 1 + (i + 1) % n)]
    o, rs = len(P), [GOO_R0, 7.5, 10, 12.5, 15, 18.2]
    for r in rs:
        for i in range(n + 1):
            P.append(Vector(polar(r, tau * i / n)))
            UV.append((2 * i / n, (GOO_Y + .5 + (r - GOO_R0) / (GOO_R1 - GOO_R0) * (GOO_H - 1)) / ATLAS))
    F = [(o + j * (n + 1) + i, o + (j + 1) * (n + 1) + i, o + (j + 1) * (n + 1) + i + 1, o + j * (n + 1) + i + 1) for j in range(len(rs) - 1) for i in range(n)]
    nodes.append(dict(name='goo', P=P, UV=UV, I=I + [i for t in triangles(F) for i in t], mat=1, at=(0, 0, GOO)))

    # ---- moving parts
    for name, m in MOVERS.items():
        P, UV, I = [], [], []
        piv = m['pivot']
        for V, F in m['parts']:
            o = len(P)
            P += [v - piv for v in V]
            UV += uvs(V, m['shift'])
            for t in triangles(F):
                nrm = (V[t[1]] - V[t[0]]).cross(V[t[2]] - V[t[0]])
                if nrm.length > 1e-9 and nrm.normalized().dot((CAM - V[t[0]]).normalized()) < -.12:
                    continue     # these never turn, their far side is never seen
                I += [o + i for i in t]
        nodes.append(dict(name=name, P=P, UV=UV, I=I, mat=0, at=tuple(piv)))
    for name, (at_, p) in parts.items():
        off = RX if name == 'spin_roast' else 0
        nodes.append(dict(name=name, P=p.P, I=p.I, mat=3 if name == 'spin_flies' else 0, at=at_,
                          UV=[((x + (off if x < 1790 else 0) + .0) / ATLAS, (MOV_Y + y) / ATLAS) for x, y in p.UV]))

    # ---- counter: texture and mesh
    pt = np.zeros((PLAT_H, TW, 3), np.float32) + rgb('#2a302e')
    top = tone(resize_to(load(os.path.join(TMP, 'platform.exr')), TW, TH))
    ix = np.clip(np.arange(TW), int((ORTHO / 2 - HX) / ORTHO * TW) + 2, TW - int((ORTHO / 2 - HX) / ORTHO * TW) - 3)     # repeat the rim outwards
    m = int((TH / TW * ORTHO / 2 - HY) / ORTHO * TW) + 2
    pt[:TH] = top[np.clip(np.arange(TH), m, TH - m - 1)][:, ix]
    pt[TH:SIDE_Y - 6] = pt[TH - 1]
    side = tone(resize_to(load(os.path.join(TMP, 'front.exr')), TW, SIDE_H))
    pt[SIDE_Y - 6:SIDE_Y] = side[1]
    pt[SIDE_Y:SIDE_Y + SIDE_H] = side
    pt[SIDE_Y + SIDE_H:] = side[-2]
    P, UV, N, I = [], [], [], []
    gx, gy = np.linspace(-HX, HX, 13), np.linspace(-HY, HY, 9)
    for y in gy:
        for x in gx:
            P.append(Vector((x, y, 0)))
            N.append(Vector((0, 0, 1)))
            UV.append((x / ORTHO + .5, (TH / 2 - y / ORTHO * TW) / PLAT_H))
    for j in range(8):
        for i in range(12):
            a = j * 13 + i
            I += [a, a + 1, a + 14, a, a + 14, a + 13]
    row = lambda z: (SIDE_Y + 1 + (-z / THICK) * (SIDE_H - 2)) / PLAT_H
    for a, b_, nn in (((-HX, -HY), (HX, -HY), (0, -1, 0)), ((HX, -HY), (HX, HY), (1, 0, 0)), ((HX, HY), (-HX, HY), (0, 1, 0)), ((-HX, HY), (-HX, -HY), (-1, 0, 0))):
        o = len(P)
        w = math.dist(a, b_) / 18
        for q, u in ((a, .5 - w / 2), (b_, .5 + w / 2)):
            for z in (0, -THICK):
                P.append(Vector((*q, z)))
                N.append(Vector(nn))
                UV.append((min(max(u, .001), .999), row(z)))
        I += [o, o + 1, o + 3, o, o + 3, o + 2]
    nodes.insert(0, dict(name='platform', P=P, UV=UV, N=N, I=I, mat=2))

    # ---- belts: tiling texture times baked light in vertex colours
    light = blur(load(os.path.join(TMP, 'light.exr')), 7) / float(lin(rgb('#e7e7e7'))[0])
    lh, lw = light.shape[:2]
    probe = lambda x, y: light[min(max(int((.5 - y / (ORTHO * lh / lw)) * lh), 0), lh - 1), min(max(int((x / ORTHO + .5) * lw), 0), lw - 1)]
    gx, cols = np.linspace(-HX, HX, 25), {}
    for name, (c, _) in BELTS.items():
        cols[name] = np.array([probe(np.clip(x, -8.4, 8.4), y) for y in (c - BELT_W / 2 + .2, c, c + BELT_W / 2 - .2) for x in gx])
    M = max(float(v.max()) for v in cols.values())
    print('belt light', M, [v.min() for v in cols.values()])
    images = [('menza-atlas', save_jpeg('atlas', atlas, 90)), ('menza-counter', save_jpeg('platform_tex', pt, 90))]
    for i, (name, (c, _)) in enumerate(BELTS.items()):
        P = [Vector((x, y, BELT_H)) for y in (c - BELT_W / 2, c, c + BELT_W / 2) for x in gx]
        UV = [((x + HX) * BELT_K, v) for v in (1, .5, 0) for x in gx]
        I = [q for j in range(2) for k in range(24) for q in (j * 25 + k, j * 25 + k + 1, j * 25 + k + 26, j * 25 + k, j * 25 + k + 26, j * 25 + k + 25)]
        nodes.append(dict(name=name, P=P, UV=UV, I=I, N=[Vector((0, 0, 1))] * len(P), C=cols[name] / M, mat=4 + i))
        images.append((name, save_jpeg(name + '_tex', srgb(lin(load(os.path.join(TMP, name + '.png'))) * M), 90)))
    write_glb(nodes, images)


def write_glb(nodes, images):
    blob = bytearray()
    views, acc, meshes, gn = [], [], [], []

    def view(data, target=None):
        blob.extend(b'\0' * (-len(blob) % 4))
        v = dict(buffer=0, byteOffset=len(blob), byteLength=len(data))
        if target:
            v['target'] = target
        blob.extend(data)
        views.append(v)
        return len(views) - 1

    def accessor(a, kind, comp, target, bounds=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=comp, count=len(a), type=kind)
        if bounds:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d)
        return len(acc) - 1

    yup = lambda L: np.array([(p[0], p[2], -p[1]) for p in L], np.float32)
    for m in nodes:
        P, big = yup(m['P']), len(m['P']) > 65535
        at_ = dict(POSITION=accessor(P, 'VEC3', 5126, 34962, True), TEXCOORD_0=accessor(np.array(m['UV'], np.float32), 'VEC2', 5126, 34962))
        if 'N' in m:
            at_['NORMAL'] = accessor(yup(m['N']), 'VEC3', 5126, 34962)
        if 'C' in m:
            at_['COLOR_0'] = accessor(np.clip(np.array(m['C'], np.float32), 0, 1), 'VEC3', 5126, 34962)
        idx = accessor(np.array(m['I'], np.uint32 if big else np.uint16), 'SCALAR', 5125 if big else 5123, 34963)
        meshes.append(dict(name=m['name'], primitives=[dict(attributes=at_, indices=idx, material=m['mat'])]))
        nd = dict(name=m['name'], mesh=len(meshes) - 1)
        if 'at' in m:
            x, y, z = m['at']
            nd['translation'] = [x, z, -y]
        gn.append(nd)
    unlit = lambda name, tex, two=False: dict(name=name, doubleSided=two, extensions={'KHR_materials_unlit': {}},
                                              pbrMetallicRoughness=dict(baseColorTexture=dict(index=tex), metallicFactor=0, roughnessFactor=1))
    g = dict(asset=dict(version='2.0', generator='art/menza.py'), scene=0, scenes=[dict(nodes=list(range(len(gn))))], nodes=gn, meshes=meshes,
             materials=[unlit('kitchen', 0), unlit('goo', 0), unlit('platform', 1), unlit('flies', 0, True), unlit('belt_a', 2), unlit('belt_b', 3)],
             textures=[dict(source=i, sampler=0) for i in range(4)],
             samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=33071)],
             images=[dict(mimeType='image/jpeg', name=k, bufferView=view(d)) for k, d in images],
             accessors=acc, bufferViews=views, extensionsUsed=['KHR_materials_unlit'])
    blob.extend(b'\0' * (-len(blob) % 4))
    g['buffers'] = [dict(byteLength=len(blob))]
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


# ------------------------------------------------------------------ verification


def stage_contract():
    """Every number of the contract, read back from the file."""
    d = open(OUT, 'rb').read()
    js = struct.unpack('<I', d[12:16])[0]
    g, blob = json.loads(d[20:20 + js]), d[28 + js:]
    arr = lambda i: np.frombuffer(blob, {5126: '<f4', 5123: '<u2', 5125: '<u4'}[g['accessors'][i]['componentType']],
                                  g['accessors'][i]['count'] * {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[g['accessors'][i]['type']],
                                  g['bufferViews'][g['accessors'][i]['bufferView']]['byteOffset']).reshape(g['accessors'][i]['count'], -1)
    geo = {}
    for nd in g['nodes']:
        p = g['meshes'][nd['mesh']]['primitives'][0]
        P = arr(p['attributes']['POSITION']) + np.float32(nd.get('translation', (0, 0, 0)))
        geo[nd['name']] = (P, arr(p['indices']).reshape(-1, 3), arr(p['attributes']['TEXCOORD_0']))
        assert geo[nd['name']][1].max() < len(P)
    tris = {k: len(v[1]) for k, v in geo.items()}
    print('bytes', len(d), '| meshes', len(g['meshes']), '| triangles', sum(tris.values()), tris)
    assert len(d) < 4e6 and len(g['meshes']) <= 14 and sum(tris.values()) <= 45000
    print('extensions', g['extensionsUsed'], '| animations', 'animations' in g, '| cameras', 'cameras' in g, '| lights', 'KHR_lights_punctual' in str(g))
    for m in g['materials']:
        assert 'KHR_materials_unlit' in m['extensions'] and m.get('alphaMode', 'OPAQUE') == 'OPAQUE'
    for im in g['images']:
        v = g['bufferViews'][im['bufferView']]
        print('image', im['name'], im['mimeType'], v['byteLength'], 'bytes')
    for k, (P, I, uv) in geo.items():
        print(f'{k:13s} x {P[:, 0].min():7.2f} {P[:, 0].max():7.2f}  y {P[:, 1].min():7.2f} {P[:, 1].max():7.2f}  z {P[:, 2].min():7.2f} {P[:, 2].max():7.2f}'
              f'  uv {uv.min():.3f} {uv.max():.3f}')
    # open gap: nothing above the stew closer than 3 units to the counter (its own legs and beams are under it)
    P, I, _ = geo['surroundings']
    movers = [geo[k][0][geo[k][1]] for k in geo if k[:4] in ('bob_', 'spin')]
    t = np.concatenate([P[I]] + movers)
    w = np.random.default_rng(0).dirichlet((1, 1, 1), 60)
    q = np.concatenate([np.einsum('k,nkj->nj', b, t) for b in np.concatenate([w, np.eye(3)])])
    out = np.hypot(np.maximum(np.abs(q[:, 0]) - HX, 0), np.maximum(np.abs(q[:, 2]) - HY, 0))
    ok = (q[:, 1] > GOO + .02) & (out > .001)
    print('smallest gap around the counter above the stew', out[ok].min(), 'at', q[ok][out[ok].argmin()])
    # nothing between camera and counter: rays from a grid on the counter (and a player's height above it) to the camera
    cam, hit = np.array((0, 25, 21), float), 0
    a, e1, e2 = t[:, 0].astype(float), (t[:, 1] - t[:, 0]).astype(float), (t[:, 2] - t[:, 0]).astype(float)
    for x in np.linspace(-9, 9, 19):
        for z in np.linspace(-6.5, 6.5, 14):
            for y in (.01, 2.4):
                o = np.array((x, y, z))
                dd = cam - o
                h = np.cross(dd, e2)
                det = (e1 * h).sum(1)
                with np.errstate(all='ignore'):
                    u = ((o - a) * h).sum(1) / det
                    qv = np.cross(o - a, e1)
                    v, k = (qv @ dd) / det, (e2 * qv).sum(1) / det
                    hit += int(((u >= 0) & (v >= 0) & (u + v <= 1) & (k > 0) & (k < 1) & (np.abs(det) > 1e-9)).any())
    print('blocked sight lines between camera and counter:', hit)
    for n in BELTS:
        P, _, uv = geo[n]
        k = np.polyfit(P[:, 0], uv[:, 0], 1)[0]
        print(n, 'U per world unit along x', round(float(k), 4), '| U depends on z:', bool(np.ptp(uv[P[:, 0] == P[0, 0], 0]) > 1e-6))


def stage_check(only=None):
    """Re-import the GLB and look at it with the game camera."""
    def shot(name, w, h, actors=False, pull=1.0, moved=False):
        if only and only not in name:
            return
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=OUT)
        if moved:
            for o in bpy.data.objects:
                if o.name.startswith('spin_') or o.name == 'goo':
                    o.rotation_mode = 'XYZ'
                    o.rotation_euler[2] += .9
                if o.name.startswith('bob_'):
                    o.location.z += .18
        sc = setup(w, h, 16, 100)
        sc.cycles.use_denoising = False
        sc.render.image_settings.file_format = 'JPEG'
        sc.render.image_settings.quality = 95
        sc.render.image_settings.color_mode = 'RGB'
        sc.world = bpy.data.worlds.new('w')
        sc.world.use_nodes = True
        sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.4, .4, .4, 1) if actors else (1, 0, 1, 1)      # any hole would be shocking pink
        if actors:
            stand_ins(sc)
        camera(vfov=38, pull=pull)
        render(name)

    shot('check_1366.jpg', 1366, 768)
    shot('check_actors.jpg', 1366, 768, actors=True, moved=True)
    shot('check_4x3.jpg', 1024, 768, pull=1.125)
    shot('check_16x10.jpg', 1280, 800)


def stand_ins(sc):
    spots = ((-6.5, 4.4), (-3.0, .8), (4.6, 1.6), (6.9, -4.4), (-5.6, -4.6), (1.2, -2.0))
    for i, (c, (x, y)) in enumerate(zip(('#ff4d4d', '#3d9bff', '#ffd23d', '#4ddb6a', '#c86bff', '#ff8f2e'), spots)):
        MATS.pop(f'actor{i}', None)
        m = mat(f'actor{i}', c, .5, grime=0)
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Emission Color'].default_value = p.inputs['Base Color'].default_value
        p.inputs['Emission Strength'].default_value = .45
        for z, r in ((.75, .75), (1.8, .6)):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=32, ring_count=16)
            bpy.context.object.data.materials.append(m)
            bpy.ops.object.shade_smooth()
        # stand-in for the shadow map of the engine: 45% black, sun at (-7, 18, 7)
        sh = bpy.data.materials.new('s')
        sh.use_nodes = True
        t = sh.node_tree.nodes.new('ShaderNodeBsdfTransparent')
        t.inputs[0].default_value = (.27, .27, .27, 1)     # linear; about 55% in sRGB
        sh.node_tree.links.new(t.outputs[0], sh.node_tree.nodes['Material Output'].inputs['Surface'])
        bpy.ops.mesh.primitive_circle_add(radius=.72, fill_type='NGON', vertices=40, location=(x + .5, y + .5, .03))
        o = bpy.context.object
        o.scale, o.rotation_euler = (1.65, 1, 1), (0, 0, pi / 4)
        o.data.materials.append(sh)
    l = bpy.data.lights.new('s', 'SUN')
    l.energy = 1.6
    o = bpy.data.objects.new('s', l)
    o.rotation_euler = Vector((7, 7, -18)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(o)


if __name__ == '__main__':
    for s in sys.argv[1:] or ['paint', 'goo', 'env', 'movers', 'platform', 'export', 'contract', 'check']:
        print('==', s, flush=True)
        globals()['stage_' + s]()
