"""Laboratory arena for "Selejtes kiserletek" - fully scripted, Blender 5.x as a Python module.

    .venv-blender/bin/python art/arena.py <stage> [...]      (no stage = the whole pipeline)

Stages: paint, env, movers, platform, export, check   (env takes some minutes, at 2 threads)
Options via environment: ARENA_TMP (work directory), ARENA_SCALE (percent, quick previews).

How it works
  The game camera is fixed, so the surroundings are a detailed Cycles scene rendered once from
  exactly that camera (wider, to cover 4:3 and camera shake) and PROJECTED onto light proxy
  geometry. Glass, reflections, glow and small parts come for free and nothing is lit at run time.
  The platform is rendered straight from above into its own texture, so it holds from any angle.
  The goo has a polar texture: the mesh may be rotated about Y freely.

Coordinates here are Blender's (Z up); three.js (x, y, z) = (X, Z, -Y).
"""
import json, math, os, struct, sys, tempfile
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'arena.glb')
TMP = os.environ.get('ARENA_TMP') or os.path.join(tempfile.gettempdir(), 'arena-work')
SCALE = int(os.environ.get('ARENA_SCALE', '100'))
os.makedirs(TMP, exist_ok=True)
pi, tau = math.pi, math.tau

R = 10.0                 # walkable radius
GOO, DECK, PIT = -14.0, -6.0, 17.5
CAM = Vector((0, -21, 25))
TARGET = Vector((0, -0.5, 0))
TX, TY = 0.63, 0.40      # half extents of the projected picture (tangents); 16:9 needs .612 x .344
ATLAS = 2048
ENV_H = 1300             # rows 0..1300 projected view, then goo strip, then moving parts
GOO_Y, GOO_H, GOO_R0, GOO_R1 = 1308, 400, 4.0, 18.0
MOV_Y = 1716
TOP = 1840               # platform top, pixels of the platform texture; the side strip is below it
ORTHO = 20.2
SIDE_Y, SIDE_H, SIDE_D = 1856, 184, 1.7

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


def emblem(x, y, aa):
    """Three lab flasks around the face of a specimen that did not make it. Returns 0..1 coverage."""
    ang = np.arctan2(x, y)
    k = np.round(ang / (tau / 3)) * (tau / 3)
    fx, fy = x * np.cos(k) - y * np.sin(k), x * np.sin(k) + y * np.cos(k)   # sector axis = +y
    flask = polygon(fx, fy, [(-.36, 1.75), (.36, 1.75), (.36, 2.75), (1.38, 4.55), (-1.38, 4.55), (-.36, 2.75)]) - .16
    line = np.abs(flask + .12) - .13
    lip = polygon(fx, fy, [(-.62, 1.62), (.62, 1.62), (.62, 1.82), (-.62, 1.82)]) - .06
    wave = 3.62 + .11 * np.sin(fx * 5.2)
    liquid = np.maximum(flask + .42, wave - fy)
    for bx, by, br in ((-.32, 4.1, .17), (.35, 4.25, .12), (.1, 3.95, .09)):
        liquid = np.maximum(liquid, br - np.hypot(fx - bx, fy - by))
    drops = np.minimum(np.hypot(fx - .08, fy - 3.3) - .11, np.hypot(fx + .1, fy - 2.95) - .075)
    ring = np.maximum(np.abs(np.hypot(x, y) - 3.05) - .17, .2 - flask)
    # face
    head = np.abs(np.hypot(x * .96, y) - 1.12) - .12
    face = 9.0
    for ex in (-.42, .42):
        for s in (-1, 1):
            face = np.minimum(face, segment(x, y, (ex - .19, .22 - .19 * s), (ex + .19, .22 + .19 * s)) - .075)
    mouth = segment(x, y, (-.5, -.42), (.5, -.42)) - .06
    for sx in (-.36, -.12, .12, .36):
        mouth = np.minimum(mouth, segment(x, y, (sx, -.55), (sx, -.29)) - .045)
    d = np.minimum.reduce([line, lip, liquid, drops, ring, head, face, mouth])
    return 1 - ss(-aa, aa, d)


def paint_platform():
    n = TOP
    s = ORTHO / n
    c = (np.arange(n, dtype=np.float32) + .5) * s - ORTHO / 2
    x, y = np.meshgrid(c, -c)
    r, th = np.hypot(x, y), np.arctan2(y, x)
    u, v = x / 24 + .5, y / 24 + .5
    big, fine, wear = fbm(u, v, 5, 5, 1), fbm(u, v, 60, 60, 2, 4), fbm(u, v, 14, 14, 3, 6)
    h = np.zeros_like(r)
    col = np.broadcast_to(rgb('#4b585b'), r.shape + (3,)).copy()

    # panels: rings with different angular division
    seam = np.full(r.shape, 9.0, np.float32)
    tone_ = np.zeros_like(r)
    rng = np.random.default_rng(8)
    bolts = []
    for a, b, k, off in ((0, 5.15, 0, 0), (5.15, 7.25, 10, .1), (7.25, 8.95, 20, .1)):
        inside = (r >= a) & (r < b)
        seam = np.minimum(seam, np.abs(r - b))
        if not k:
            continue
        f = (th / tau + off) * k
        i = np.floor(f).astype(int) % k
        tone_ = np.where(inside, rng.uniform(-1, 1, k)[i], tone_)
        side = np.abs((f - np.round(f)) / k * tau * r)
        seam = np.where(inside, np.minimum(seam, side), seam)
        for j in range(k):
            for rr in (a + .27, b - .27):
                for t in (-1, 1):
                    q = (j / k - off) * tau + t * .27 / rr
                    bolts.append((rr * math.cos(q), rr * math.sin(q)))
        if k == 10:   # tread plate on every other panel, relief only
            p, q = r * 4.2, f * 7
            d = np.abs(((p + q) % 1) - .5) + np.abs(((p - q) % 1) - .5) * .35
            h += inside * (i % 2 == 0) * (1 - ss(.10, .16, d)) * .35 * ss(.3, .4, seam)
    for j in range(12):
        q = (j + .5) / 12 * tau
        bolts.append((4.92 * math.cos(q), 4.92 * math.sin(q)))
    col *= (1 + .055 * tone_ + .16 * (big - .5) + .10 * (fine - .5))[..., None]

    # emblem, worn paint
    e = emblem(x, y, s * .8)
    chipped = ss(.40, .52, wear + .10 * (fine - .5))
    col = mix(col, rgb('#8f9a4c'), e * (.22 + .50 * chipped))
    h += e * chipped * .08

    # hazard rim
    rim = ss(9.0, 9.0 + 2 * s, r) * (1 - ss(9.78, 9.78 + 2 * s, r))
    st = (th / tau * 44 + r * .55) % 1
    aa = 44 / tau / 9.4 * s * 1.2
    stripe = ss(0, aa, st) * (1 - ss(.5, .5 + aa, st))
    paint = ss(.33, .43, wear)
    hz = mix(np.broadcast_to(rgb('#262b2c'), col.shape), rgb('#bd9330'), stripe)
    col = mix(col, hz, rim * (.30 + .70 * paint))
    seam = np.minimum(seam, np.abs(r - 9.80))
    col = mix(col, rgb('#5f6c6c'), ss(9.82, 9.85, r))

    # seams, bolts
    g = 1 - ss(.028, .055, seam)
    h -= g
    col = mix(col, rgb('#1b2425'), g * .85)
    col *= (1 - .22 * (1 - ss(0, .30, seam)) * (.4 + fine))[..., None]
    for bx, by in bolts:
        x0, x1 = int((bx - .3 + ORTHO / 2) / s), int((bx + .3 + ORTHO / 2) / s)
        y0, y1 = int((ORTHO / 2 - by - .3) / s), int((ORTHO / 2 - by + .3) / s)
        w = np.s_[y0:y1, x0:x1]
        d = np.hypot(x[w] - bx, y[w] - by)
        h[w] += (1 - ss(.075, .115, d)) * 1.2 - (1 - ss(.022, .04, np.abs(y[w] - by))) * (d < .085) * .8
        col[w] = mix(col[w], rgb('#26302f'), (1 - ss(.10, .19, d)) * .6)
        col[w] = mix(col[w], rgb('#6d7a78'), 1 - ss(.085, .11, d))

    # wear: scratches, soot, dried goo near the edge
    sc = scratches(r.shape, 1 / s, 420, 5) * (.3 + big)
    col = mix(col, rgb('#87938f'), sc * .42)
    grime = ss(.50, .72, fbm(u, v, 7, 7, 21, 6))
    col *= (1 - .26 * grime)[..., None]
    rng = np.random.default_rng(31)
    for _ in range(9):     # soot blooms
        a, q = rng.uniform(0, tau), rng.uniform(5.2, 9)
        d = np.hypot(x - q * math.cos(a), y - q * math.sin(a)) + (wear - .5) * 1.6
        col *= (1 - .25 * (1 - ss(.1, rng.uniform(.7, 1.3), d)))[..., None]
    for _ in range(11):    # splats
        a, q, rad = rng.uniform(0, tau), rng.uniform(8.2, 9.9), rng.uniform(.18, .5)
        dx, dy = x - q * math.cos(a), y - q * math.sin(a)
        d = np.hypot(dx, dy) + (wear - .5) * .9
        for _ in range(7):     # merged and stray drops
            q2, l2, r2 = rng.uniform(0, tau), rng.uniform(.6, 1.7) * rad, rng.uniform(.12, .5) * rad
            d = np.minimum(d, np.hypot(dx - l2 * math.cos(q2), dy - l2 * math.sin(q2)) + rad - r2)
        col = mix(col, rgb('#5f7d2a'), (1 - ss(rad * .8, rad * .95, d)) * .75)
        h += (1 - ss(rad * .4, rad, d)) * .5
    save_png('platform_col', col)
    save_png('platform_h', np.repeat((h * .25 + .5)[..., None], 3, 2))


def paint_side():
    """Rim side strip: half a turn wide, used twice around. Lighting painted: key above, goo below."""
    w, hh = ATLAS, SIDE_H
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(hh) + .5) / hh)
    u, v = u.astype(np.float32), v.astype(np.float32)
    f, wear = fbm(u, v, 160, 8, 41, 4), fbm(u, v, 48, 3, 42, 5)
    z = v * SIDE_D
    col = np.broadcast_to(rgb('#3c4b4e'), v.shape + (3,)).copy()
    col = mix(col, rgb('#566466'), 1 - ss(.20, .23, z))
    st = (u * 22 + z * .6) % 1
    hz = mix(np.broadcast_to(rgb('#20282a'), col.shape), rgb('#a9822c'), ss(0, .03, st) * (1 - ss(.5, .53, st)))
    col = mix(col, hz, ss(.28, .3, z) * (1 - ss(.72, .74, z)) * (.35 + .65 * ss(.35, .45, wear)))
    p = np.abs(((u * 22 + .5) % 1) - .5) / 22 * pi * R
    seam = np.minimum(np.minimum(p, np.abs(z - .24)), np.abs(z - .78))
    col = mix(col, rgb('#0c1516'), 1 - ss(.02, .05, seam))
    b = np.hypot(((u * 44) % 1 - .5) / 44 * pi * R, z - 1.2)
    col = mix(col, rgb('#1a2526'), 1 - ss(.12, .2, b))
    col = mix(col, rgb('#7b8a84'), 1 - ss(.09, .12, b))
    col *= (.8 + .4 * f)[..., None]
    light = (.95 - .45 * v)[..., None] + (ss(.35, 1, v) ** 1.5)[..., None] * np.array([.35, 1.5, .1], np.float32)
    drip = ss(.70, .76, vnoise(u, v * 0, 90, 1, 44)) * (z < .25 + 1.1 * vnoise(u, v * 0, 90, 1, 45))
    col = mix(col * light, rgb('#5f8c22'), drip * .8)
    save_png('platform_side', col)


def paint_deck():
    """Deck plates, 60 x 50 units, X -30..30, Y -20..30."""
    w, hh = 2400, 2000
    s = 60 / w
    x, y = np.meshgrid((np.arange(w, dtype=np.float32) + .5) * s - 30, 30 - (np.arange(hh, dtype=np.float32) + .5) * s)
    r, th = np.hypot(x, y), np.arctan2(y, x)
    u, v = (x + 30) / 60, (y + 20) / 60
    big, fine, wear = fbm(u, v, 9, 9, 51), fbm(u, v, 130, 130, 52, 3), fbm(u, v, 32, 32, 53, 5)
    P = 2.5
    ix, iy = np.floor(x / P).astype(int), np.floor(y / P).astype(int)
    t = np.random.default_rng(54).random((64, 64)).astype(np.float32)[iy % 64, ix % 64]
    dx, dy = np.abs((x / P + .5) % 1 - .5) * P, np.abs((y / P + .5) % 1 - .5) * P
    seam = np.minimum(dx, dy)
    col = np.broadcast_to(rgb('#3d5558'), x.shape + (3,)).copy()
    col *= (.86 + .24 * t + .35 * (big - .5) + .25 * (fine - .5))[..., None]
    h = np.zeros_like(x)
    grate = (t > .80) & (seam > .22)
    slot = ss(.10, .16, np.abs((y * 3.2) % 1 - .5))
    col = np.where(grate[..., None], col * (.25 + .9 * slot[..., None]), col)
    h += grate * (slot - 1)
    bolt = np.hypot(dx - .22, dy - .22)
    col = mix(col, rgb('#7f918d'), 1 - ss(.05, .085, bolt))
    h += 1 - ss(.05, .09, bolt)
    g = 1 - ss(.03, .06, seam)
    col = mix(col, rgb('#101a1b'), g)
    h -= g
    # painted safety line and hazard lip around the pit
    line = (1 - ss(.10, .13, np.abs(r - 19.0))) * ss(.40, .5, wear)
    col = mix(col, rgb('#c08a2b'), line * .8)
    lip = 1 - ss(18.25, 18.28, r)
    st = (th / tau * 72 + r * .5) % 1
    hz = mix(np.broadcast_to(rgb('#1d2426'), col.shape), rgb('#c99a2e'), ss(0, .05, st) * (1 - ss(.5, .55, st)))
    col = mix(col, hz, lip * (.35 + .65 * ss(.36, .46, wear)))
    sc = scratches(x.shape, 1 / s, 700, 55, (.5, 2.5))
    col = mix(col, rgb('#8ba09a'), sc * .3)
    col *= (1 - .45 * ss(.48, .70, fbm(u, v, 14, 14, 56, 6)))[..., None]
    save_png('deck_col', col)
    save_png('deck_h', np.repeat((h * .25 + .5)[..., None], 3, 2))


def paint_goo():
    """Polar strip (row 0 = inner radius), half a turn wide, seamless."""
    w, hh = ATLAS, GOO_H
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(hh) + .5) / hh)
    u, v = u.astype(np.float32), v.astype(np.float32)
    r = GOO_R0 + v * (GOO_R1 - GOO_R0)
    wu = u + .07 * (fbm(u, v, 12, 4, 61, 3) - .5)
    wv = v + .22 * (fbm(u, v, 12, 4, 71, 3) - .5)
    a = fbm(wu, wv, 16, 5, 81, 4)
    b = fbm(wu + .03 * a, wv + .1 * a, 22, 8, 91, 3)
    vein = 1 - np.abs(a - b) * 5.5
    col = np.broadcast_to(rgb('#2f7d12'), u.shape + (3,)).copy()
    col = mix(col, rgb('#17500f'), ss(.50, .62, b))
    col = mix(col, rgb('#6fc31c'), ss(.45, .80, vein) * .85)
    col = mix(col, rgb('#c5f548'), ss(.86, .99, vein) * .8)
    rng = np.random.default_rng(62)
    for _ in range(170):
        cu, cr, rad = rng.random(), rng.uniform(10, 17.3), rng.choice([.12, .18, .28, .42], p=[.35, .35, .2, .1])
        dx, dy = ((u - cu + .5) % 1 - .5) * pi * cr, r - cr
        d = np.hypot(dx, dy)
        col = mix(col, rgb('#59a818'), (1 - ss(rad * .8, rad, d)) * .8)
        col = mix(col, rgb('#d6ff62'), (1 - ss(.02, .06, np.abs(d - rad))) * .75)
        col = mix(col, rgb('#f4ffc0'), 1 - ss(rad * .12, rad * .28, np.hypot(dx + rad * .35, dy + rad * .35)))
    save_png('goo_emit', col)
    shade = (.34 + .66 * ss(9.5, 14.5, r)) * (1 - .30 * ss(16.4, 17.6, r))
    save_png('goo_strip', col * shade[..., None])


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
        hi.image = bpy.data.images.load(os.path.join(TMP, height + '.png'))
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


# ------------------------------------------------------------------ props


def eyewhite():
    return mat('eyewhite', '#f2f0dc', .25, emit=.55)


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


def creature(kind, skin):
    """Failed experiment, about 2.6 tall, centred at the origin, facing -Y."""
    if kind == 0:      # squid with a chicken beak
        ball((0, 0, .55), (.72, .62, .85), skin)
        eyes((0, -.52, .62), .27, .30)
        lathe((0, -.62, .18), [(.2, 0), (.12, .12), (0, .2)], mat('beak', '#e08a1e', .4), px=False)
        for i in range(6):
            a = tau * i / 6 + .3
            tube([(.4 * math.cos(a), .35 * math.sin(a), 0), (.62 * math.cos(a), .5 * math.sin(a), -.6),
                  (.35 * math.cos(a + .5), .35 * math.sin(a), -1.05), (.62 * math.cos(a + .8), .5 * math.sin(a), -1.45)], .17, skin, .05, px=False)
    elif kind == 1:    # two heads, one belly, second thoughts
        ball((0, 0, -.55), (.72, .6, .8), skin)
        for s, z in ((-1, .72), (1, .98)):
            tube([(s * .2, 0, 0), (s * .42, 0, z * .5), (s * .48, 0, z)], .2, skin, px=False)
            ball((s * .5, 0, z), (.46, .42, .46), skin)
            eyes((s * .5, -.34, z + .06), .16, .17, dead=s > 0)
        for s in (-1, 1):
            tube([(s * .55, 0, -.3), (s * .95, -.1, -.1), (s * 1.0, -.1, .45)], .14, skin, px=False)
            tube([(s * .3, 0, -1.1), (s * .4, -.05, -1.6)], .2, skin, curve=False, px=False)
    elif kind == 2:    # fish with legs
        ball((0, 0, .3), (.95, .5, .68), skin)
        eyes((-.35, -.42, .5), .25, .27)
        lathe((1.0, 0, .3), [(0, -.5), (.4, 0), (0, .5)], skin, px=False, n=6)
        tube([(-.2, 0, .85), (.05, 0, 1.3), (.45, 0, 1.2)], .16, skin, .04, px=False)
        for s in (-.32, .32):
            tube([(s, 0, -.2), (s * 1.3, -.1, -.75), (s, 0, -1.3)], .13, skin, px=False)
            ball((s - .1, -.18, -1.36), (.27, .2, .12), skin)
    elif kind == 3:    # one big eyeball on spider legs
        ball((0, 0, .35), .85, eyewhite())
        ball((-.1, -.56, .6), .43, mat('iris', '#d8542a', .3, grime=0))
        ball((-.12, -.79, .7), .22, pupil())
        for i in range(6):
            a = tau * i / 6 + .52
            tube([(.6 * math.cos(a), .6 * math.sin(a), 0), (1.0 * math.cos(a), .95 * math.sin(a), .1),
                  (.95 * math.cos(a), .9 * math.sin(a), -1.4)], .09, skin, .05, px=False)
    else:              # sad blob with a brain on top
        ball((0, 0, -.3), (.88, .7, 1.0), skin)
        for i in range(9):
            a = i * 2.4
            ball((.36 * math.cos(a) * (i % 3) / 2, .3 * math.sin(a) * (i % 3) / 2, .78 + .1 * (i % 2)), .3, mat('brain', '#d77f86', .35))
        eyes((0, -.60, .02), .24, .28)
        tube([(-.3, -.72, -.55), (0, -.76, -.42), (.3, -.72, -.55)], .05, pupil(), px=False)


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


def slime():
    """Thick glowing goo: streaky noise, darker towards the silhouette, wet highlights on top."""
    m = mat('goolid', '#58a814', .12, grime=0)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    co, mp, nz, cr, lw, mr, mx = (nt.nodes.new('ShaderNode' + k) for k in ('TexCoord', 'Mapping', 'TexNoise', 'ValToRGB', 'LayerWeight', 'MapRange', 'MixRGB'))
    mp.inputs['Scale'].default_value = (2.2, 2.2, .30)
    nz.inputs['Scale'].default_value, nz.inputs['Distortion'].default_value, nz.inputs['Detail'].default_value = 1.0, .5, .6
    e = cr.color_ramp.elements
    e[0].position, e[0].color = .40, (*lin(rgb('#3f8f12')).tolist(), 1)
    e[1].position, e[1].color = .62, (*lin(rgb('#c9f94a')).tolist(), 1)
    e.new(.50).color = (*lin(rgb('#7fd01c')).tolist(), 1)
    lw.inputs['Blend'].default_value = .5
    mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = .30, .95, 1, .22
    mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = 1
    for a, b in ((co.outputs['Object'], mp.inputs['Vector']), (mp.outputs[0], nz.inputs['Vector']), (nz.outputs[0], cr.inputs[0]),
                 (lw.outputs['Facing'], mr.inputs[0]), (cr.outputs[0], mx.inputs[1]), (mr.outputs[0], mx.inputs[2]), (mx.outputs[0], p.inputs['Emission Color'])):
        nt.links.new(a, b)
    p.inputs['Emission Strength'].default_value = 1.0
    return m


def specimen(loc, kind, skin, r=1.45, h=3.3, tint=('#c6ff4a', '#1f8a3a'), cs=1.0, turn=0.0):
    x, y = loc
    steel, trim, dark = MATS['steel'], MATS['teal'], MATS['dark']
    z0 = DECK + .75
    with at((x, y, DECK), turn):
        lathe((0, 0, 0), [(0, 0), (r + .42, 0), (r + .42, .28), (r + .22, .5), (r + .22, .75), (0, .75)], trim, bevel=.05)
        lathe((0, 0, .75), [(r, 0), (r, h)], glass(), n=64, pn=20)
        liq = liquid(f'liq{tint[0]}{h}', *tint, z0, z0 + h, 1.25)
        # back half shell and floor glow behind the silhouette
        n = 24
        V = [(r * .94 * math.cos(pi * i / n * 1.16 - .25), r * .94 * math.sin(pi * i / n * 1.16 - .25), z) for z in (.78, .72 + h) for i in range(n + 1)]
        obj('liquid', V, [(i, i + 1, i + n + 2, i + n + 1) for i in range(n)], liq)
        lathe((0, 0, .77), [(0, 0), (r * .94, 0)], liq, px=False)
        rng = np.random.default_rng(int(abs(x) * 10) + kind)
        for _ in range(16):
            a, q = rng.uniform(0, tau), rng.uniform(.4, .85) * r
            ball((q * math.cos(a), q * math.sin(a), rng.uniform(1, h + .4)), rng.uniform(.03, .1), mat('bubble', '#e6ffb0', .2, emit=1.2), seg=10)
        with at((0, 0, .78 + h * .50), 0, -.12, s=cs):
            creature(kind, skin)
        lathe((0, 0, .75 + h), [(r + .02, -.05), (r + .25, 0), (r + .25, .3), (r - .1, .52), (.5, .62), (0, .62)], steel, bevel=.04)
        cyl((0, 0, 1.35 + h), .3, .22, dark, n=24)
        for i in range(8):
            cyl(polar(r + .13, tau * i / 8 + .2, .72 + h), .07, .4, dark, n=10, px=False)
        for i, k in enumerate(('lampg', 'lampa', 'lampr')):   # status lamps on the plinth
            box((-.4 + .4 * i, -r - .23, .62), (.2, .08, .14), MATS[k], .02, px=False)


def barrel(x, y, rz, color, tip=False, open_=False):
    m = mat('barrel' + color, color, .42, .15, grime=.42)
    p = [(0, 0), (.62, 0), (.66, .05), (.62, .1), (.62, .6), (.67, .65), (.62, .7), (.62, 1.2), (.67, 1.25), (.62, 1.3), (.62, 1.78), (.66, 1.84), (.6, 1.88), (.58, 1.8), (0, 1.8)]
    with at((x, y, DECK + (.66 if tip else 0)), rz, pi / 2 if tip else 0):
        lathe((0, 0, 0), p, m, px=False)
        proxy(*lathe_mesh([(0, 0), (.65, 0), (.65, .95), (.65, 1.86), (0, 1.86)], 12))
        lathe((0, 0, .72), [(.628, 0), (.628, .46)], MATS['hazy'], px=False)
        if open_:
            cyl((0, 0, 1.72), .56, .12, MATS['goolid'], px=False)
        else:
            cyl((.3, .1, 1.8), .11, .08, MATS['dark'], n=12, px=False)


def puddle(x, y, r, seed):
    n, z = 40, DECK
    ph = np.random.default_rng(seed).uniform(0, tau, 3)
    f = lambda a: 1 + .16 * math.sin(2 * a + ph[0]) + .13 * math.sin(3 * a + ph[1]) + .09 * math.sin(5 * a + ph[2])
    V = [(x, y, z + .05)] + [(x + r * k * f(a) * math.cos(a), y + r * k * f(a) * math.sin(a), z + dz)
                             for k, dz in ((.8, .05), (1, .008)) for a in np.linspace(0, tau, n, False)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    obj('puddle', V, F, MATS['goolid'])


def console(x, y, rz, w=3.2, screens=2):
    """Desk with slanted top; the operator side faces local -Y."""
    dark = MATS['dark']
    with at((x, y, DECK), rz):
        box((0, .1, .55), (w, 1.3, 1.1), MATS['teal'])
        V = [(-w / 2, -.8, 1.1), (w / 2, -.8, 1.1), (w / 2, .75, 1.1), (-w / 2, .75, 1.1), (-w / 2, -.8, 1.22), (w / 2, -.8, 1.22), (w / 2, .75, 1.75), (-w / 2, .75, 1.75)]
        F = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        obj('desk', V, F, MATS['cream'], bevel=.05)
        proxy(V, F)
        rng = np.random.default_rng(int(abs(x * 7 + y)))
        with at((0, -.02, 1.485), 0, math.atan2(.53, 1.55)):
            for i in range(int(w / .32) - 1):
                for j in range(3):
                    k = ('lampg', 'lampa', 'lampr', 'btn', 'btn', 'dark', 'dark')[rng.integers(0, 7)]
                    cyl((-w / 2 + .35 + i * .32, -.52 + j * .3, 0), .10, .09, MATS[k], n=14, px=False, bevel=.02)
            tube([(w / 2 - .4, .35, 0), (w / 2 - .4, .25, .55)], .05, dark, curve=False, px=False)
            ball((w / 2 - .4, .24, .6), .14, MATS['red'])
        for i in range(screens):
            sw = w / screens * .88
            with at(((i - (screens - 1) / 2) * (w / screens), .72, 2.35), 0, -.42):
                box((0, 0, 0), (sw, .32, 1.15), dark)
                box((0, -.17, 0), (sw * .84, .03, .88), MATS[f'scr{i % 2}'], .01, px=False)
                for k in range(16):      # trace on the screen
                    zz = .26 * math.sin(k * 1.3 + i * 2) * math.exp(-((k - 7) / 5) ** 2) + .05 * math.sin(k * 2.9)
                    box((-sw * .36 + sw * .72 * k / 15, -.20, zz), (sw * .05, .03, .1), MATS['trace'], .01, px=False)


def lamp_post(x, y, h=1.3, lit=True):
    dark = MATS['dark']
    cyl((x, y, DECK), .32, .18, dark, n=24)
    cyl((x, y, DECK + .18), .11, h, MATS['hazy'], n=16, pn=6)
    cyl((x, y, DECK + .18 + h), .34, .16, dark, n=24)
    if lit:
        lathe((x, y, DECK + .34 + h), [(.27, 0), (.27, .25), (.17, .42), (0, .47)], MATS['amber'])


def build():
    global T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PROXY.clear(); MOVERS.clear(); MATS.clear()
    T = Matrix()
    steel, dark = mat('steel', '#5d7478', .38, .75), mat('dark', '#1a2528', .5, .3)
    copper, teal, cream = mat('copper', '#a8582f', .35, .8), mat('teal', '#1f6f70', .45), mat('cream', '#a89f82', .5)
    yellow, hazy = mat('craney', '#c4922a', .42, .1, grime=.4), mat('hazy', '#d3a32c', .5)
    goolid, foam, amber = slime(), mat('foam', '#a5e23a', .2, emit=.55), mat('amber', '#ff9322', .2, emit=5)
    red, cable = mat('red', '#c43a22', .3, grime=0), mat('cable', '#b5532a', .5)
    mat('btn', '#d9d4bd', .4, grime=0); mat('trace', '#e9ffd0', emit=3)
    mat('scr0', '#1fae8a', .3, emit=.9); mat('scr1', '#e08a24', .3, emit=.9)
    for k, c in (('lampg', '#9dff3c'), ('lampa', '#ffb02e'), ('lampr', '#ff4326')):
        mat(k, c, emit=3.5)

    # --- goo
    n, rs = 128, np.linspace(0, 18, 10)
    V = [polar(max(r, .01), tau * i / n, GOO) for r in rs for i in range(n + 1)]
    uv = [(2 * i / n, 1 - (max(r, GOO_R0) - GOO_R0) / (GOO_R1 - GOO_R0)) for r in rs for i in range(n + 1)]
    F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(9) for i in range(n)]
    obj('goo', V, F, textured('goo', 'goo_emit', emit=1.5), uv=uv)

    # --- platform (hidden from the environment camera, still blocks light)
    n = 160
    V = [(0, 0, 0)] + [polar(R, tau * i / n) for i in range(n)]
    obj('platform_top', V, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], textured('platform', 'platform_col', 'platform_h', .62, bump=.045),
        uv=[(v[0] / ORTHO + .5, v[1] / ORTHO + .5) for v in V])
    lathe((0, 0, -SIDE_D), [(3, -2.5), (8.6, 0), (R, .15), (R, SIDE_D - .01)], steel, n=160, px=False, name='platform_side')

    # --- pit wall and deck
    n = 144
    ring = lambda rows, sectors=n: ([polar(r, tau * i / n, z) for r, z in rows for i in range(n)],
                                    [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(rows) - 1) for i in range(n)])
    V, F = ring([(PIT, DECK), (PIT, -7.6), (PIT, -9.2), (PIT, -10.8), (PIT, -12.4), (PIT, GOO - .5)])
    F = [f[::-1] for f in F]     # faces the pit
    obj('pitwall', V, F, mat('pitwall', '#345256', .55, .2, grime=.5))
    proxy(V, F)
    for i in range(36):      # ribs and rivets on the wall
        a = tau * (i + .5) / 36
        with at(polar(PIT - .1, a), a):
            box((0, 0, -10.1), (.34, .34, 8.4), dark, px=False)
            for z in (-7.2, -9.4, -11.6):
                ball((-.2, 0, z), .1, steel, seg=10)
    for z in (-8.1, -10.6):
        lathe((0, 0, z), [(PIT, 0), (PIT - .22, .05), (PIT - .22, .28), (PIT, .33)], steel, n=n, px=False)
    lathe((0, 0, DECK - .32), [(PIT, 0), (PIT - .28, 0), (PIT - .28, .36), (PIT + .1, .36)], hazy, n=n, px=False)
    V, F = ring([(PIT, DECK)] + [(r, DECK) for r in np.arange(18.5, 46, 1.5)])
    obj('deck', V, F, textured('deck', 'deck_col', 'deck_h', .42, bump=.05), uv=[((v[0] + 30) / 60, (v[1] + 20) / 50) for v in V])
    proxy(V, F)

    # --- goo outlets
    for deg, z in ((-16, -8.6), (14, -8.9), (196, -8.6), (161, -8.9), (52, -8.6), (128, -8.7)):
        p = lambda r, zz: polar(r, math.radians(deg), zz)
        tube([p(PIT + .3, z), p(PIT - .9, z)], .85, copper, curve=False, n=28)
        tube([p(PIT - .85, z), p(PIT - 1.1, z)], .98, dark, curve=False, n=28)
        tube([p(PIT - 1.0, z - .1), p(PIT - 1.35, z - .5), p(PIT - 1.75, z - 2.2), p(PIT - 1.9, GOO)], .52, goolid, .78, n=28)
        for i in range(7):
            b = i * 2.4
            q = Vector(p(PIT - 1.9, GOO)) + Vector((math.cos(b), math.sin(b), 0)) * (.7 + .1 * (i % 3))
            ball(q, .30 + .07 * (i % 3), foam, seg=14, px=True)

    # --- railing around the pit, open where the machines are
    for d in range(0, 360, 5):
        if 200 < d < 340 or 172 < d < 184:
            continue
        a = math.radians(d)
        tube([polar(18.05, a, DECK), polar(18.05, a, DECK + 1.05)], .055, yellow, curve=False, n=8, px=d % 10 == 0)
    for lo, hi in ((-20, 172), (184, 200)):
        for z, r in ((1.05, .075), (.55, .05)):
            tube([polar(18.05, math.radians(d), DECK + z) for d in np.arange(lo, hi + .1, 4)], r, yellow, curve=False, n=8)

    # --- back wall
    wy = 26.0
    box((0, wy + .5, DECK + 5), (70, 1, 10), mat('wall', '#28474b', .6, grime=.4), 0)
    for i in range(-9, 10):
        box((i * 3.4, wy - .08, DECK + 5), (.35, .3, 10), dark, px=False)
        box((i * 3.4 + 1.7, wy - .03, DECK + 1.3), (2.5, .12, 1.9), teal, px=False)
    for z, r, m in ((3.1, .38, copper), (4.1, .26, steel), (.35, .2, dark)):
        tube([(-34, wy - .5, DECK + z), (34, wy - .5, DECK + z)], r, m, curve=False, px=False)
        proxy(*tube_mesh([Vector((x, wy - .5, DECK + z)) for x in np.arange(-34, 35, 2)], [r] * 35, 6))
        for i in range(-8, 9):
            tube([(i * 4 + .8, wy - .5, DECK + z), (i * 4 + 1.15, wy - .5, DECK + z)], r + .08, dark, curve=False, px=False)

    # --- the exhibition: specimens along the back
    purple, pink, blue, olive = (mat(k, c, .4, grime=.2) for k, c in (('skin1', '#4a2a5c'), ('skin2', '#96485a'), ('skin3', '#1f4560'), ('skin4', '#3d5a22')))
    t_green, t_amber, t_cyan = ('#c6ff4a', '#1f8a3a'), ('#ffc14a', '#a8440f'), ('#7affd2', '#0f6f78')
    specimen((-15.6, 20.2), 4, purple, tint=t_cyan, turn=.25)
    specimen((-10.9, 21.6), 2, purple, tint=t_green, turn=.18)
    specimen((-6.6, 21.9), 0, pink, tint=t_green, turn=.08)
    specimen((6.6, 21.9), 1, purple, tint=t_green, turn=-.08)
    specimen((10.9, 21.6), 3, olive, tint=t_amber, turn=-.18)
    specimen((15.6, 20.2), 0, blue, tint=t_cyan, turn=-.25)
    console(0, 20.9, 0, 5.6, 3)
    for s in (-1, 1):       # hoses from caps to wall, cables over the floor
        for x, y in ((15.6, 20.2), (10.9, 21.6), (6.6, 21.9)):
            tube([(s * x, y, DECK + 4.9), (s * x, y + .8, DECK + 5.5), (s * (x - .4), y + 2.4, DECK + 5), (s * (x - .4), wy - .4, DECK + 4.2)], .17, dark)
        tube([(s * 2.8, 21.2, DECK + .1), (s * 3.6, 20.2, DECK + .1), (s * 4.3, 19.2, DECK + .1), (s * 5.0, 20.8, DECK + .15)], .11, cable)
        tube([(s * 2.8, 20.9, DECK + .1), (s * 4.4, 18.9, DECK + .1), (s * 7.6, 19.1, DECK + .1), (s * 8.8, 20.2, DECK + .1), (s * 9.4, 21.4, DECK + .1)], .09, dark)
        lamp_post(s * 12.9, 18.9, lit=s > 0)

    # --- corners behind the UI panels
    for s in (-1, 1):
        with at((s * 22.2, 15.8, DECK), s * -.8):
            cyl((0, 0, 0), 2.5, 3.4, teal)
            lathe((0, 0, 3.4), [(2.5, 0), (2.3, .7), (1.5, 1.3), (0, 1.5)], steel)
            for z in (.7, 2.6):
                lathe((0, 0, z), [(2.5, 0), (2.62, .05), (2.62, .3), (2.5, .35)], copper, px=False)
        tube([(s * 21, 13.6, DECK + 1.5), (s * 19.8, 12.2, DECK + 1.2), (s * 20.5, 9.8, DECK + .4), (s * 23.5, 9, DECK + .4)], .32, copper)
    box((-21.6, 9.6, DECK + 1.1), (3, 2.2, 2.2), cream)
    box((21.8, 10.4, DECK + 1.0), (2.6, 2.4, 2.0), cream)
    barrel(-19.3, 11.6, .4, '#8a3524')
    barrel(19.4, 12.4, .4, '#2f6d6a')

    # --- left: claw crane with yesterday's result
    with at((-20.4, 3.6, DECK)):
        cyl((0, 0, 0), 1.35, .5, dark)
        cyl((0, 0, .5), 1.05, 1.1, yellow)
        box((-.1, 0, 2.5), (1.7, 1.7, 1.9), yellow, .15)
        box((-.1, -.86, 2.7), (1.1, .06, .9), MATS['scr1'], .02, px=False)
        for i in range(5):
            box((-.6 + i * .28, -.87, 1.85), (.12, .06, .3), dark, .01, px=False)
    A, B = Vector((-20.2, 3.6, -3.0)), Vector((-15.2, 1.2, -.1))
    d = (B - A).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized() * .42
    upv = side.cross(d).normalized() * .42
    for k in (side + upv, side - upv, -side + upv, -side - upv):
        tube([A + k * 1.4, B + k * .7], .10, yellow, curve=False)
    L = (B - A).length
    for i in range(6):
        q0, q1 = A + d * L * i / 6, A + d * L * (i + 1) / 6
        f0, f1 = 1.4 - .7 * i / 6, 1.4 - .7 * (i + 1) / 6
        for s in (1, -1):
            tube([q0 + (side * s + upv) * f0, q1 + (side * s - upv) * f1], .055, yellow, curve=False, px=False)
            tube([q0 + (side * s + upv) * f0, q1 + (-side * s + upv) * f1], .055, yellow, curve=False, px=False)
    with at(B, math.atan2(d.y, d.x)):
        box((0, 0, 0), (.9, .8, .7), dark, .1)
        tube([(0, -.5, 0), (0, .5, 0)], .3, steel, curve=False)
    with mover('bob_claw', (B.x, B.y, -2.2)):
        tube([(B.x, B.y, -.1), (B.x, B.y, -2.0)], .07, mat('rope', '#0f1718', .5, grime=0), curve=False)
        with at((B.x, B.y, -2.2), .35, s=1.2):
            cyl((0, 0, -.1), .42, .42, steel, r2=.26)
            cyl((0, 0, -.32), .5, .24, hazy)
            for i in range(4):
                a = tau * i / 4 + .4
                tube([polar(.4, a, -.2), polar(1.0, a, -.62), polar(1.02, a, -1.25), polar(.55, a, -1.85)], .13, steel, .06)
            s1 = mat('skin5', '#ff7aa6', .4, grime=.1)
            ball((0, 0, -1.35), (.68, .62, .72), s1)
            eyes((0, -.5, -1.08), .2, .22, dead=True, look=(.35, -1, .9))
            for s in (-1, 1):
                tube([(s * .5, -.1, -1.5), (s * .85, -.2, -1.85), (s * .8, -.2, -2.45)], .15, s1, .11)
                tube([(s * .25, 0, -1.9), (s * .32, -.05, -2.4), (s * .28, -.1, -2.95)], .18, s1, .14)
                ball((s * .3, -.2, -3.0), (.2, .3, .13), s1)

    # --- left front: barrels that should have been disposed of
    barrel(-18.6, -3.4, .2, '#8a3524')
    barrel(-20.0, -2.7, 1, '#2f6d6a')
    barrel(-19.6, -4.4, 2, '#7d8a2c', open_=True)
    barrel(-17.55, -5.6, -1.05, '#8a3524', tip=True)
    puddle(-16.75, -7.0, 1.15, 5)
    puddle(-19.9, -6.6, .6, 2)
    box((-19.0, -8.6, DECK + .7), (1.7, 1.5, 1.4), mat('crate', '#8a6236', .7, grime=.45))
    slat = mat('crate2', '#5d4022', .7)
    for z in (.18, .7, 1.22):
        box((-19.0, -9.37, DECK + z), (1.74, .08, .2), slat, .02, px=False)
    for s in (-1, 1):
        box((-19 + s * .6, -8.6, DECK + 1.42), (.24, 1.56, .08), slat, .02, px=False)

    # --- right: jars bench, one more specimen, floor fan, control desk
    with at((20.2, 6.4, DECK), -.15):
        box((0, 0, .75), (3.4, 1.7, 1.5), cream)
        box((0, 0, 1.56), (3.6, 1.9, .14), steel)
        for i, (jx, jy, c, k) in enumerate(((-1.25, -.35, '#a4f03a', 3), (-.45, .3, '#ff9a2e', 0), (.35, -.35, '#5fe8d0', 2), (1.2, .2, '#a4f03a', 4))):
            glow = mat('jar' + c, c, .2, emit=1.6)
            lathe((jx, jy, 1.63), [(0, 0), (.4, 0), (.42, .1), (.42, .95), (.3, 1.08)], glass(), px=False)
            with at((jx, jy, 1.63)):
                proxy(*lathe_mesh([(0, 0), (.4, 0), (.42, .95), (0, 1.2)], 10))
            lathe((jx, jy, 1.65), [(0, 0), (.37, 0), (.37, .12)], glow, px=False)
            obj('jarback', [(jx + .37 * math.cos(pi * q / 12), jy + .37 * math.sin(pi * q / 12), z) for z in (1.7, 2.5) for q in range(13)],
                [(q, q + 1, q + 14, q + 13) for q in range(12)], glow)
            with at((jx, jy, 2.12), s=.27):
                creature(k, (purple, pink, blue, olive)[i])
            cyl((jx, jy, 2.7), .34, .13, red if i % 2 else dark, n=24, px=False)
    specimen((19.7, 2.0), 1, pink, r=1.3, h=3.0, tint=t_green, turn=-.5, cs=.9)
    with at((19.9, -2.6, DECK)):
        lathe((0, 0, 0), [(2.05, 0), (2.05, .3), (1.85, .55), (1.62, .55), (1.62, .05)], yellow, bevel=.03, pn=28)
        cyl((0, 0, 0), 1.64, .06, mat('ember', '#ff7a1c', emit=1.5), px=False)
        proxy(*lathe_mesh([(1.64, .06), (.8, .06), (0, .06)], 20))
        for i in range(8):
            ball(polar(1.95, tau * i / 8, .43), .09, dark, seg=10)
    with mover('spin_fan', (19.9, -2.6, DECK + .3)), at((19.9, -2.6, DECK + .3)):
        for i in range(5):
            with at((0, 0, 0), tau * i / 5):
                V = []
                for r_, w0, w1 in ((.3, -.16, .2), (.8, -.34, .34), (1.25, -.42, .42), (1.5, -.30, .42)):
                    V += [(r_, w0, -.10), (r_, (w0 + w1) / 2, .03), (r_, w1, .12)]
                F = [(k * 3 + j, k * 3 + 3 + j, k * 3 + 4 + j, k * 3 + 1 + j) for k in range(3) for j in range(2)]
                obj('blade', V, F, mat('blade', '#30464a', .45, .3, grime=.2))
        lathe((0, 0, 0), [(.42, -.1), (.42, .12), (.26, .26), (0, .3)], hazy)
    console(19.2, -7.3, .45, 3.2, 2)
    barrel(20.6, -5.4, .3, '#2f6d6a')
    tube([(17.4, -5.9, DECK + .1), (17.3, -4.5, DECK + .1), (18.0, -3.9, DECK + .1), (18.4, -3.9, DECK + .2)], .1, cable)

    # --- warning beacon (left), its light head turns
    bx, by, bz = -12.9, 18.9, DECK + 1.64
    with mover('spin_beacon', (bx, by, bz)):
        lathe((bx, by, bz), [(.30, 0), (.30, .28), (.19, .46), (0, .52)], amber)

    # --- something still alive in the vat
    fx, fy = polar(15.3, math.radians(183))[:2]
    with mover('bob_mutant', (fx, fy, GOO)), at((fx, fy, GOO), .5):
        s2 = mat('skin6', '#3fae9a', .3, grime=.15)
        ball((0, 0, .1), (.95, .85, .95), s2)
        for ex, ez, er in ((-.48, 1.0, .3), (.12, 1.28, .36), (.62, .88, .23)):
            tube([(ex * .6, 0, .6), (ex, -.05, ez)], .13, s2, curve=False)
            ball((ex, -.1, ez + .1), er, eyewhite())
            ball((ex + .05, -.1 - er * .6, ez + .1 + er * .5), er * .48, pupil())
        tube([(-.45, -.78, .42), (0, -.88, .3), (.45, -.76, .46)], .06, pupil())
        for s in (-1, 1):
            tube([(s * .8, -.1, .1), (s * 1.3, -.2, .5), (s * 1.35, -.2, 1.1)], .16, s2, .13)
            ball((s * 1.35, -.2, 1.2), .22, s2)

    lights()


def lights():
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
    # key comes from the same side as the sun of the engine (-7, 18, 7)
    lamp('SPOT', (-9, -9, 24), (0, 0, 0), 11500, '#fff0dc', 2.5, spot_size=.95, spot_blend=.9)
    lamp('AREA', (0, 6, 26), (0, 8, -6), 3300, '#8fe0e0', 16)
    lamp('AREA', (0, 12, 8), (0, 24, -5), 1500, '#a8e6df', 14)
    for s in (-1, 1):
        lamp('AREA', (s * 14, -4, 8), (s * 20, 0, -6), 1300, '#d2f0ea', 5)
        lamp('POINT', (s * 21.5, -5.5, -1.0), (0, 0, 0), 420, '#ffa040', .5)
        lamp('POINT', (s * 9, 18.6, -3.2), (0, 0, 0), 150, '#ffa040', .4)
        lamp('POINT', (s * 12.9, 18.6, -3.6), (0, 0, 0), 160, '#ff8a20', .3)
        lamp('POINT', (s * 21, 13, 0), (0, 0, 0), 420, '#ff9a3c', .5)
    lamp('SPOT', (-11, -9, 9), (-15.2, 1.2, -3.6), 1500, '#ffe9c8', 1, spot_size=.42, spot_blend=.6)
    lamp('SPOT', (-12, -14, 9), (-19, -5, -6), 1900, '#ffe0b0', 1.5, spot_size=.55, spot_blend=.8)
    lamp('SPOT', (-13, 0, 10), (-21, 5, -5), 1500, '#ffe0b0', 1.5, spot_size=.5, spot_blend=.8)
    lamp('POINT', (0, 18.4, -2.5), (0, 0, 0), 170, '#ffb860', .5)
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*lin(rgb('#2f7f86')).tolist(), 1)
    bg.inputs[1].default_value = .22


# ------------------------------------------------------------------ rendering


def setup(w, h, samples, percent=SCALE):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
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


def stage_paint():
    paint_platform(); paint_side(); paint_deck(); paint_goo()


def stage_env():
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name:
            o.hide_render = True
        if o.name.startswith('platform'):
            o.visible_camera = False
    setup(ATLAS, ENV_H, 72)
    camera(tx=TX)
    render('env.exr')
    stage_envpost()


def stage_envpost():
    a = load(os.path.join(TMP, 'env.exr'))
    h, w = a.shape[:2]
    k = w / ATLAS
    hot = np.clip(a - .75, 0, 3)
    a = a + blur(hot, 9 * k) * .30 + blur(hot, 38 * k) * .28 + blur(hot, 110 * k) * .16
    # vignette towards the clear colour of the page
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = (x / w * 2 - 1) * TX, (1 - y / h * 2) * TY
    v = ss(.40, .74, np.hypot(x, y * 1.35))[..., None]
    a = a * (1 - .5 * v) + lin(rgb('#071a1c')) * v * .5
    save_png('env', tone(a))


def stage_movers():
    build()
    for o in bpy.context.scene.objects:
        if '|' not in o.name and o.type == 'MESH':
            o.visible_camera = False
    sc = setup(ATLAS, ENV_H, 72)
    sc.render.film_transparent = True
    camera(tx=TX)
    render('movers.exr')


def stage_platform():
    build()
    setup(TOP, TOP, 64)
    for o in bpy.context.scene.objects:
        if '|' in o.name:
            o.hide_render = True
    camera(ortho=ORTHO)
    render('platform.exr')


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


def stage_export():
    build()
    # ---- atlas
    atlas = np.zeros((ATLAS, ATLAS, 3), np.float32) + rgb('#071a1c')
    atlas[:ENV_H] = resize_to(load(os.path.join(TMP, 'env.png')), ATLAS, ENV_H)
    atlas[ENV_H:GOO_Y] = atlas[ENV_H - 1]
    atlas[GOO_Y:GOO_Y + GOO_H] = load(os.path.join(TMP, 'goo_strip.png'))
    atlas[GOO_Y + GOO_H:MOV_Y] = atlas[GOO_Y + GOO_H - 1]
    mv = resize_to(load(os.path.join(TMP, 'movers.exr'), True), ATLAS, ENV_H)
    al = mv[..., 3]
    mcol = tone(mv[..., :3] / np.maximum(al, 1e-3)[..., None])
    cursor = 4
    for name, m in MOVERS.items():
        if name == 'spin_beacon':
            continue
        pts = [project(v) for V, _ in m['parts'] for v in V]
        x0, x1 = max(int(min(p[0] for p in pts)) - 6, 0), min(int(max(p[0] for p in pts)) + 7, ATLAS)
        y0, y1 = max(int(min(p[1] for p in pts)) - 6, 0), min(int(max(p[1] for p in pts)) + 7, ENV_H)
        print('mover', name, x1 - x0, 'x', y1 - y0)
        assert MOV_Y + y1 - y0 <= ATLAS and cursor + x1 - x0 < 1790, name + ' does not fit'
        atlas[MOV_Y:MOV_Y + y1 - y0, cursor:cursor + x1 - x0] = dilate(mcol[y0:y1, x0:x1], al[y0:y1, x0:x1], 12)
        m['shift'] = (cursor - x0, MOV_Y - y0)
        cursor += x1 - x0 + 6
    # beacon: brightness by angle, two beams
    b = (.5 + .5 * np.cos(np.linspace(0, tau, 240, False) * 2)) ** 2
    atlas[MOV_Y:MOV_Y + 40, 1800:2040] = tone((np.outer(b, [2.6, 1.05, .28]) + [.45, .10, .02]).astype(np.float32))[None]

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
                    UV.append(uv[i])
                I.append(use[i])
    nodes.append(dict(name='surroundings', P=P, UV=UV, I=I, mat=0))

    # ---- goo
    n, rs = 96, [0, 4, 8, 11, 14, 17.6]
    P = [Vector(polar(max(r, .001), tau * i / n)) for r in rs for i in range(n + 1)]
    UV = [(2 * i / n, (GOO_Y + .5 + (max(r, GOO_R0) - GOO_R0) / (GOO_R1 - GOO_R0) * (GOO_H - 1)) / ATLAS) for r in rs for i in range(n + 1)]
    F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(len(rs) - 1) for i in range(n)]
    nodes.append(dict(name='goo', P=P, UV=UV, I=[i for t in triangles(F) for i in t], mat=1, at=(0, 0, GOO)))

    # ---- moving parts
    for name, m in MOVERS.items():
        P, UV, I = [], [], []
        piv = m['pivot']
        for V, F in m['parts']:
            o = len(P)
            if name == 'spin_beacon':      # unwrapped per face, angle -> brightness
                for f in F:
                    q = [V[i] - piv for i in f]
                    an = [math.atan2(p.y, p.x) % tau if math.hypot(p.x, p.y) > .01 else None for p in q]
                    ref = next(a for a in an if a is not None)
                    an = [ref if a is None else a + (tau if ref - a > pi else -tau if a - ref > pi else 0) for a in an]
                    s = len(P)
                    P += q
                    UV += [((1800 + min(max(a / tau, .004), .996) * 240) / ATLAS, (MOV_Y + 20) / ATLAS) for a in an]
                    for k in range(1, len(f) - 1):
                        I += [s, s + k, s + k + 1]
                continue
            P += [v - piv for v in V]
            UV += uvs(V, m['shift'])
            for t in triangles(F):
                nrm = (V[t[1]] - V[t[0]]).cross(V[t[2]] - V[t[0]])
                if name.startswith('bob_') and nrm.length > 1e-9 and nrm.normalized().dot((CAM - V[t[0]]).normalized()) < -.12:
                    continue     # these never turn, their far side is never seen
                I += [o + i for i in t]
        nodes.append(dict(name=name, P=P, UV=UV, I=I, mat=3 if name == 'spin_fan' else 0, at=tuple(piv)))

    # ---- platform texture and mesh
    top = tone(resize_to(load(os.path.join(TMP, 'platform.exr')), TOP, TOP))
    c = (np.arange(TOP) + .5) * ORTHO / TOP - ORTHO / 2
    x, y = np.meshgrid(c, -c)
    k = np.minimum(1, (R - .03) / np.maximum(np.hypot(x, y), 1e-6))   # repeat the rim outwards
    top = top[((ORTHO / 2 - y * k) / ORTHO * TOP).astype(int), ((x * k + ORTHO / 2) / ORTHO * TOP).astype(int)]
    pt = np.zeros((ATLAS, ATLAS, 3), np.float32) + rgb('#2a3638')
    pt[:TOP, :TOP] = top
    side = load(os.path.join(TMP, 'platform_side.png'))
    pt[SIDE_Y - 12:SIDE_Y] = side[0]
    pt[SIDE_Y:SIDE_Y + SIDE_H] = side
    pt[SIDE_Y + SIDE_H:] = side[-1]
    n = 96
    P, UV, N, I = [], [], [], []
    for r in (.001, 5, R):
        for i in range(n):
            p = Vector(polar(r, tau * i / n))
            P.append(p)
            N.append(Vector((0, 0, 1)))
            UV.append(((p.x + ORTHO / 2) / ORTHO * TOP / ATLAS, (ORTHO / 2 - p.y) / ORTHO * TOP / ATLAS))
    for j in range(2):
        for i in range(n):
            a, b_, c_, d = j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n
            I += [a, b_, c_] + ([a, c_, d] if j else [])
    o = len(P)
    for (r, z), row in zip(((R, 0), (R, -SIDE_D + .15), (R - .15, -SIDE_D), (6, -SIDE_D - 1.2)), (.5, SIDE_H - 14, SIDE_H - 1, SIDE_H + 4)):
        for i in range(n + 1):
            P.append(Vector(polar(r, tau * i / n, z)))
            N.append(Vector(polar(1, tau * i / n)))
            UV.append((2 * i / n, (SIDE_Y + row) / ATLAS))
    for j in range(3):
        for i in range(n):
            a, b_ = o + j * (n + 1) + i, o + (j + 1) * (n + 1) + i
            I += [a, b_, b_ + 1, a, b_ + 1, a + 1]
    nodes.insert(0, dict(name='platform', P=P, UV=UV, N=N, I=I, mat=2))
    write_glb(nodes, [save_jpeg('atlas', atlas, 90), save_jpeg('platform_tex', pt, 90)])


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
        idx = accessor(np.array(m['I'], np.uint32 if big else np.uint16), 'SCALAR', 5125 if big else 5123, 34963)
        meshes.append(dict(name=m['name'], primitives=[dict(attributes=at_, indices=idx, material=m['mat'])]))
        nd = dict(name=m['name'], mesh=len(meshes) - 1)
        if 'at' in m:
            x, y, z = m['at']
            nd['translation'] = [x, z, -y]
        gn.append(nd)
    unlit = lambda name, tex, two=False: dict(name=name, doubleSided=two, extensions={'KHR_materials_unlit': {}},
                                              pbrMetallicRoughness=dict(baseColorTexture=dict(index=tex), metallicFactor=0, roughnessFactor=1))
    g = dict(asset=dict(version='2.0', generator='art/arena.py'), scene=0, scenes=[dict(nodes=list(range(len(gn))))], nodes=gn, meshes=meshes,
             materials=[unlit('lab', 0), unlit('goo', 0), unlit('platform', 1), unlit('fan', 0, True)],
             textures=[dict(source=0, sampler=0), dict(source=1, sampler=0)],
             samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=33071)],
             images=[dict(mimeType='image/jpeg', name=k, bufferView=view(d)) for k, d in zip(('arena-atlas', 'arena-platform'), images)],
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


def stage_check():
    """Re-import the GLB and look at it with the game camera."""
    d = open(OUT, 'rb').read()
    g = json.loads(d[20:20 + struct.unpack('<I', d[12:16])[0]])
    tri = {m['name']: sum(g['accessors'][p['indices']]['count'] // 3 for p in m['primitives']) for m in g['meshes']}
    print('GLB', len(d), 'bytes; triangles', sum(tri.values()), tri)
    print('nodes', [(n['name'], n.get('translation')) for n in g['nodes']], g['extensionsUsed'],
          'animations' in g, 'cameras' in g, [m['name'] for m in g['materials']])

    def shot(name, w, h, actors=False, pull=1.0, moved=False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=OUT)
        print([(i.name, tuple(i.size)) for i in bpy.data.images if i.size[0]])
        if moved:
            for o in bpy.data.objects:
                if o.name.startswith('spin_') or o.name == 'goo':
                    o.rotation_mode = 'XYZ'
                    o.rotation_euler[2] += .9
                if o.name.startswith('bob_'):
                    o.location.z += .18
        sc = setup(w, h, 24, 100)
        sc.cycles.use_denoising = False
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_mode = 'RGB'
        sc.world = bpy.data.worlds.new('w')
        sc.world.use_nodes = True
        sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.4, .45, .45, 1) if actors else (1, 0, 1, 1)      # any hole would be shocking pink
        if actors:
            stand_ins(sc)
        camera(vfov=38, pull=pull)
        render(name)

    shot('check_1366.png', 1366, 768)
    shot('check_actors.png', 1366, 768, actors=True, moved=True)
    shot('check_4x3.png', 1024, 768, pull=1.125)
    shot('check_16x10.png', 1280, 800)


def stand_ins(sc):
    for i, c in enumerate(('#ff4d4d', '#3d9bff', '#ffd23d', '#4ddb6a', '#c86bff', '#ff8f2e')):
        x, y = polar(6.2, tau * i / 6 + .4)[:2]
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
        bpy.ops.mesh.primitive_circle_add(radius=.72, fill_type='NGON', vertices=40, location=(x + .5, y + .5, .012))
        o = bpy.context.object
        o.scale, o.rotation_euler = (1.65, 1, 1), (0, 0, pi / 4)
        o.data.materials.append(sh)
    l = bpy.data.lights.new('s', 'SUN')
    l.energy = 1.6
    o = bpy.data.objects.new('s', l)
    o.rotation_euler = Vector((7, 7, -18)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(o)


if __name__ == '__main__':
    for s in sys.argv[1:] or ['paint', 'env', 'movers', 'platform', 'export', 'check']:
        print('==', s, flush=True)
        globals()['stage_' + s]()
