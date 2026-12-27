"""Cryo storage arena ("Hutokamra") for "Selejtes kiserletek" - fully scripted, Blender 5.x module.

    .venv-blender/bin/python art/huto.py <stage> [...]      (no stage = the whole pipeline)

Stages: paint, env, pos, envpost, goo, movers, export   -> public/models/huto.glb
        tile                                            -> public/models/jegtabla.glb
        check                                           contract numbers + pictures from the game camera
Options via environment: HUTO_TMP (work directory), HUTO_SCALE (percent, quick previews).

How it works (same idea as art/arena.py, the helpers come from there)
  The game camera is fixed, so the surroundings are a detailed Cycles scene rendered once from
  exactly that camera (a little wider, for 4:3 and camera shake) and PROJECTED onto light proxy
  geometry. The water is rendered straight from above into its own texture. Nothing is lit at run
  time. The floor is not here: the engine places 37 copies of jegtabla.glb.

Coordinates here are Blender's (Z up); three.js (x, y, z) = (X, Z, -Y).
"""
import json, math, os, struct, sys, tempfile
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, 'public', 'models')
OUT, OUT_TILE = os.path.join(MODELS, 'huto.glb'), os.path.join(MODELS, 'jegtabla.glb')
TMP = os.environ.get('HUTO_TMP') or os.path.join(tempfile.gettempdir(), 'huto-work')
SCALE = int(os.environ.get('HUTO_SCALE', '100'))
ENV_SPP = int(os.environ.get('HUTO_SPP', '72'))
os.makedirs(TMP, exist_ok=True)
pi, tau = math.pi, math.tau

WATER, DECK, WALL = -14.0, -5.5, 17.6      # water level, deck level, Y of the drawer wall
PIT_A, PIT_C = 14.35, 15.75                # hexagonal pit: inradius and rounded corner radius
CLEAR = 13.0                               # radius that must stay open down to the water
CAM = Vector((0, -21, 25))
TARGET = Vector((0, -0.5, 0))
TX, TY = 0.63, 0.40      # half extents of the projected picture (tangents); 16:9 needs .612 x .344
ATLAS = 2048
ENV_H = 1300             # rows 0..1300 projected view, below it the moving parts
MOV_Y = 1308
GOO_PX, GOO_W = 1024, 33.0                 # planar water texture: pixels and covered width
BACK = '#050f1c'                           # clear colour the picture fades into
HEX_R, TILE_R = 1.6, 1.56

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

# ------------------------------------------------------------------ shape of the pit and the snow


def pit_r(th):
    """Radius of the pit outline: a hexagon with round corners and nibbled edges."""
    phi = np.mod(th, pi / 3) - pi / 6
    a, k = PIT_A / np.cos(phi), .55
    c = np.full_like(a, PIT_C) if isinstance(a, np.ndarray) else PIT_C
    h = np.clip(.5 + .5 * (a - c) / k, 0, 1)
    return a + (c - a) * h - k * h * (1 - h) + .10 * np.sin(7 * th + 1) + .07 * np.sin(17 * th + 2)


def beyond(x, y):
    """How far a point is behind the edge of the pit (negative inside)."""
    return np.hypot(x, y) - pit_r(np.arctan2(y, x))


# (x, y, radius, height): snow heaped up around things that stand on the deck
HEAPS = [(16.2, -9.4, 1.0, .5), (-19.9, -4.9, 1.0, .5), (-18.4, -1.6, 1.3, .35), (-15.3, -6.7, 1.7, .5), (17.3, -5.7, 2.4, .45), (17.6, 1.9, .3, .45), (17.4, 8.6, 2.7, .5),
         (-20.6, 9.0, 2.4, .8), (-15.6, 14.6, 1.9, .7), (15.2, 15.2, 2.0, .7), (21.0, 13.0, 2.2, .8), (21.2, 3.2, 1.5, .5),
         (-22.5, -7.5, 1.8, 1.0), (22, -1.0, 1.0, .9), (-13.0, -10.6, 1.4, .9), (13.2, -11.5, 1.0, .8), (-20.5, 3.6, 1.2, .6),
         (-9.6, 16.8, 1.1, .9), (3.4, 17.0, 1.0, .8), (9.9, 16.6, .9, .8), (-2.6, 17.2, .8, .7)]
# footprints of the one that got away, from its broken block of ice to the edge: (x, y, heading)
TRACK = [(-16.6, 4.0, -.15), (-15.75, 3.45, -.35), (-15.15, 4.0, -.1), (-14.95, 3.0, -.5)]


def snow(x, y):
    """Snow depth above the deck; negative where the steel is bare."""
    u, v = (x + 32) / 64, (y + 32) / 64
    n, f = fbm(u, v, 13, 13, 201, 4), fbm(u, v, 60, 60, 211, 3)
    d = beyond(x, y)
    h = 2.3 * (n - .545) + .24 * (f - .5)
    h += .75 * ss(WALL - 2.2, WALL, y) + .9 * ss(20.5, 24, np.abs(x)) + .34 * np.exp(-((d - .75) / .7) ** 2)
    for px, py, r, k in HEAPS:
        q = np.hypot(x - px, y - py)
        h += k * np.exp(-np.maximum(q - r, 0) ** 2 / .9)
    h = np.where(h > .6, .6 + (h - .6) * .55, h)
    for px, py, a in TRACK:
        for s, (fx, fy, r) in enumerate(((0, 0, .27), (.33, 0, .13), (.27, .21, .12), (.27, -.21, .12))):
            qx, qy = px + fx * math.cos(a) - fy * math.sin(a), py + fx * math.sin(a) + fy * math.cos(a)
            q = np.hypot(x - qx, y - qy) / r
            h = np.where(q < 1.9, h * (1 - .75 * (1 - ss(.75, 1.15, q))) + .05 * np.exp(-((q - 1.3) / .25) ** 2), h)
    return h * np.sqrt(np.clip((d + .10) / .45, 0, 1)) - .03


# ------------------------------------------------------------------ painted textures


def paint_deck():
    """Deck plates, 60 x 50 units, X -30..30, Y -20..30."""
    w, hh = 2400, 2000
    s = 60 / w
    x, y = np.meshgrid((np.arange(w, dtype=np.float32) + .5) * s - 30, 30 - (np.arange(hh, dtype=np.float32) + .5) * s)
    u, v = (x + 30) / 60, (y + 20) / 60
    big, fine, wear = fbm(u, v, 9, 9, 51), fbm(u, v, 130, 130, 52, 3), fbm(u, v, 32, 32, 53, 5)
    P = 2.5
    ix, iy = np.floor(x / P).astype(int), np.floor(y / P).astype(int)
    t = np.random.default_rng(54).random((64, 64)).astype(np.float32)[iy % 64, ix % 64]
    dx, dy = np.abs((x / P + .5) % 1 - .5) * P, np.abs((y / P + .5) % 1 - .5) * P
    seam = np.minimum(dx, dy)
    col = np.broadcast_to(rgb('#3a4f63'), x.shape + (3,)).copy()
    col *= (.86 + .24 * t + .35 * (big - .5) + .25 * (fine - .5))[..., None]
    h = np.zeros_like(x)
    bolt = np.hypot(dx - .22, dy - .22)
    col = mix(col, rgb('#8597a6'), 1 - ss(.05, .085, bolt))
    h += 1 - ss(.05, .09, bolt)
    g = 1 - ss(.03, .06, seam)
    col = mix(col, rgb('#0e1822'), g)
    h -= g
    d = beyond(x, y)
    th = np.arctan2(y, x)
    lip = 1 - ss(.92, .95, d)
    st = (th / tau * 66 + d * .5) % 1
    hz = mix(np.broadcast_to(rgb('#1c232c'), col.shape), rgb('#c8982c'), ss(0, .05, st) * (1 - ss(.5, .55, st)))
    col = mix(col, hz, lip * (.35 + .65 * ss(.36, .46, wear)))
    col = mix(col, rgb('#8ba0b0'), scratches(x.shape, 1 / s, 500, 55, (.5, 2.5)) * .3)
    ice = ss(.50, .60, fbm(u, v, 11, 11, 57, 5))          # thin glaze of ice
    col = mix(col, rgb('#86b3c8'), ice * (.30 + .25 * fine))
    save_png('deck_col', col)
    save_png('deck_h', np.repeat((h * .25 * (1 - .7 * ice) + .5)[..., None], 3, 2))


def paint_water():
    """Emission of the water seen from above: black depth, light far below, somebody looking up."""
    n = 1200
    c = (np.arange(n, dtype=np.float32) + .5) / n * GOO_W - GOO_W / 2
    x, y = np.meshgrid(c, -c)
    u, v = x / 40 + .5, y / 40 + .5
    r = np.hypot(x, y)
    warp = fbm(u, v, 6, 6, 301, 4)
    a, b = fbm(u + .10 * warp, v, 7, 7, 311, 4), fbm(u, v + .10 * warp, 11, 11, 321, 4)
    col = np.broadcast_to(rgb('#04101f'), x.shape + (3,)).copy()
    glow = np.exp(-(np.hypot(x + 5.5, y - 1.5) / 4.6) ** 2) + np.exp(-(np.hypot(x - 7.5, y - 3) / 4.2) ** 2) \
        + .8 * np.exp(-(np.hypot(x - 3.0, y + 4.0) / 3.8) ** 2) + .8 * np.exp(-(np.hypot(x + 10.5, y + 5) / 3.2) ** 2)
    col = mix(col, rgb('#0f6f93'), np.clip(glow, 0, 1) * ss(.32, .72, a) * .75)
    col = mix(col, rgb('#35c3da'), np.clip(glow, 0, 1) * ss(.55, .80, a) * .38)
    vein = 1 - np.abs(a - b) * 9
    col = mix(col, rgb('#1d7d9c'), ss(.55, 1, vein) * (.16 + .20 * ss(6, 14, r)))
    # the eye: big, sleepy, out of focus
    ex, ey = x - .4, y - 5.6
    er = np.hypot(ex, ey)
    lid = ss(-.35, .35, 1.0 + .10 * ex * ex * -1 - ey) * ss(-.35, .35, ey + 2.35 - .10 * ex * ex)
    eye = (1 - ss(2.1, 3.2, er)) * lid
    iris = (1 - ss(1.3, 2.0, er)) * (.75 + .25 * np.sin(np.arctan2(ey, ex) * 26 + 5 * a))
    pupil_ = 1 - ss(.45, .95, er)
    ball = mix(np.broadcast_to(rgb('#3f8f86'), col.shape), rgb('#e6a72e'), iris)
    ball = mix(ball, rgb('#02070c'), pupil_)
    ball = mix(ball, rgb('#fff2c0'), 1 - ss(.10, .42, np.hypot(ex + .55, ey - .5)))
    col = mix(col, ball, eye * .40)
    col += (np.exp(-((er - 2.8) / 1.6) ** 2) * .10)[..., None] * rgb('#3fb7b0')
    save_png('water_emit', col)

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

def link_noise(nt, scale, detail=5, rough=.6, coord='Object'):
    co, nz = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value, nz.inputs['Roughness'].default_value = scale, detail, rough
    nt.links.new(co.outputs[coord], nz.inputs['Vector'])
    return nz.outputs[0]


def math_node(nt, op, a, b=0.0, c=0.0):
    m = nt.nodes.new('ShaderNodeMath')
    m.operation = op
    for s, v in zip(m.inputs, (a, b, c)):
        if isinstance(v, (int, float)):
            s.default_value = v
        else:
            nt.links.new(v, s)
    return m.outputs[0]


def ramp(nt, x, lo, hi):
    """Smooth 0..1 between two values."""
    m = nt.nodes.new('ShaderNodeMapRange')
    m.interpolation_type = 'SMOOTHSTEP'
    m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = lo, hi
    nt.links.new(x, m.inputs['Value'])
    return m.outputs['Result']


def mix_color(nt, f, a, b, mode='MIX'):
    m = nt.nodes.new('ShaderNodeMixRGB')
    m.blend_type = mode
    for s, v in zip(m.inputs, (f, a, b)):
        if isinstance(v, (int, float, tuple)):
            s.default_value = v
        else:
            nt.links.new(v, s)
    return m.outputs[0]


def rgba(h):
    return (*lin(rgb(h)).tolist(), 1)


def mat(name, color='#808080', rough=.5, metal=0.0, emit=0.0, grime=.35, frost=.5):
    """Principled material with cloudy dirt and hoarfrost on everything that looks up."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    c = rgba(color)
    p.inputs['Base Color'].default_value = c
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if emit:
        p.inputs['Emission Color'].default_value = c
        p.inputs['Emission Strength'].default_value = emit
    else:
        col = c
        if grime:
            k = ramp(nt, link_noise(nt, 1.6, 4, .65), .36, .62)
            col = mix_color(nt, k, tuple(v * (1 - grime * 1.4) for v in c[:3]) + (1,), tuple(min(1, v * 1.15) for v in c[:3]) + (1,))
        if frost:
            geo, sp = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeSeparateXYZ')
            nt.links.new(geo.outputs['Normal'], sp.inputs[0])
            v = math_node(nt, 'MULTIPLY_ADD', sp.outputs['Z'], .5, link_noise(nt, 1.3, 4, .7))
            f = ramp(nt, v, 1.06 - .4 * frost, 1.2 - .4 * frost)
            col = mix_color(nt, f, col, rgba('#c3dbe8'))
            nt.links.new(math_node(nt, 'MULTIPLY_ADD', f, .6 - rough * .6, rough), p.inputs['Roughness'])
            nt.links.new(math_node(nt, 'MULTIPLY_ADD', f, -metal, metal), p.inputs['Metallic'])
        if not isinstance(col, tuple):
            nt.links.new(col, p.inputs['Base Color'])
    MATS[name] = m
    return m

def textured(name, col, height=None, rough=.6, emit=0.0, bump=.05):
    m = mat(name, grime=0, frost=0, rough=rough)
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
    if GROUP and not bevel:
        MOVERS[GROUP]['parts'].append((V, [tuple(f) for f in F]))
    elif GROUP:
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
    elif kind == 4:    # sad blob with a brain on top
        ball((0, 0, -.3), (.88, .7, 1.0), skin)
        for i in range(9):
            a = i * 2.4
            ball((.36 * math.cos(a) * (i % 3) / 2, .3 * math.sin(a) * (i % 3) / 2, .78 + .1 * (i % 2)), .3, mat('brain', '#d77f86', .35))
        eyes((0, -.60, .02), .24, .28)
        tube([(-.3, -.72, -.55), (0, -.76, -.42), (.3, -.72, -.55)], .05, pupil(), px=False)
    else:              # gremlin, hands and tongue against the ice
        ball((0, 0, -.25), (.85, .68, .98), skin)
        for s in (-1, 1):
            lathe_v = [(s * .55, .05, .45), (s * 1.05, .05, 1.15), (s * 1.0, .05, .3)]
            tube(lathe_v, .20, skin, .07, px=False)
            tube([(s * .75, -.2, -.4), (s * 1.0, -.6, -.1), (s * .82, -.78, .35)], .15, skin, px=False)
            for i in range(3):
                ball((s * .82 + (i - 1) * .15, -.82, .50 + (.05 if i == 1 else 0)), .10, skin, seg=10)
        eyes((0, -.58, .22), .32, .33)
        ball((0, -.66, -.42), (.30, .10, .17), pupil())
        ball((.06, -.74, -.50), (.15, .08, .13), mat('tongue', '#ff8aa0', .3, grime=0, frost=0))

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

# ------------------------------------------------------------------ ice


def grid_attr(o, name, values):
    a = o.data.attributes.new(name, 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.asarray(values, np.float32))


def ice(name='ice', tint='#8fd0e6', clear=.75, glow=.05, frost=.5, lit=False):
    """Cartoon ice. `edge` is a vertex attribute: 1 on worn edges, which are always white."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    at_ = nt.nodes.new('ShaderNodeAttribute')
    at_.attribute_name = 'edge'
    n = link_noise(nt, 2.2, 3, .7)
    geo, sp, lw = (nt.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'SeparateXYZ', 'LayerWeight'))
    nt.links.new(geo.outputs['Normal'], sp.inputs[0])
    lw.inputs['Blend'].default_value = .35
    white = ramp(nt, math_node(nt, 'ADD', math_node(nt, 'MULTIPLY_ADD', sp.outputs['Z'], .35, n), math_node(nt, 'MULTIPLY', at_.outputs['Fac'], .55)),
                 1.05 - .4 * frost, 1.35 - .4 * frost)
    c = rgba(tint)
    nt.links.new(mix_color(nt, white, c, rgba('#dcedf5')), p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .22
    p.inputs['Emission Color'].default_value = c
    p.inputs['Emission Strength'].default_value = glow
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .12
    nt.links.new(n, bp.inputs['Height'])
    nt.links.new(bp.outputs[0], p.inputs['Normal'])
    if clear:
        tr, mx = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
        tr.inputs[0].default_value = tuple(v ** .35 for v in c[:3]) + (1,)
        body = math_node(nt, 'MULTIPLY_ADD', lw.outputs['Facing'], .35, 1 - clear)
        nt.links.new(math_node(nt, 'MAXIMUM', body, white), mx.inputs[0])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(p.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
        m.use_transparent_shadow = lit      # off: contents stay dark silhouettes, and it renders twice as fast
    MATS[name] = m
    return m


def lumpy_box(size, r, seed, n=14, amp=.05):
    """Rounded, uneven box: vertices, faces, edge factor."""
    V, F, E = [], [], []
    h = [k / 2 for k in size]
    ph = np.random.default_rng(seed).uniform(0, tau, 6)
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            o = len(V)
            for j in range(n + 1):
                for i in range(n + 1):
                    p = [0, 0, 0]
                    p[ax] = sg * h[ax]
                    p[a], p[b] = (h[k] * math.sin((2 * q / n - 1) * pi / 2) for k, q in ((a, i), (b, j)))
                    core = [max(-h[k] + r, min(h[k] - r, p[k])) for k in range(3)]
                    d = Vector(p) - Vector(core)
                    q = Vector(core) + (d.normalized() * r if d.length > 1e-6 else d)
                    w = amp * (math.sin(q.x * 3.1 + q.z * 1.7 + ph[0]) + math.sin(q.y * 3.7 - q.z * 2.3 + ph[1]) + .6 * math.sin(q.z * 6 + q.x * 4 + ph[2]))
                    V.append(q * (1 + w / max(h)))
                    near = sorted((h[k] - abs(p[k])) for k in range(3))[1]
                    E.append(max(0, 1 - near / (r * 1.3)))
            for j in range(n):
                for i in range(n):
                    k = o + j * (n + 1) + i
                    q = (k, k + 1, k + n + 2, k + n + 1)
                    F.append(q if sg > 0 else q[::-1])
    return V, F, E


def ice_block(size, seed, material=None, r=.22, px=True, back=True, glow=('#0d3d5e', '#4fc6e0'), strength=.55, n=14):
    """Block of ice with a luminous back so that whatever is inside shows as a silhouette."""
    V, F, E = lumpy_box(size, r, seed, n)
    grid_attr(obj('iceblock', V, F, material or ice()), 'edge', E)
    if px:
        proxy(*grid_box(*size))
    if back:
        x, y, z = (k / 2 - .16 for k in size)
        zz = (T @ Vector((0, 0, -z))).z
        m = liquid(f'glow{glow}{zz:.1f}{strength}', *glow, zz, zz + 2 * z, strength)
        obj('iceback', [(-x, y, -z), (x, y, -z), (x, y, z), (-x, y, z), (-x, -y, -z), (x, -y, -z)], [(0, 1, 2, 3), (0, 4, 5, 1)], m)


def halo(r, color='#3cc4de', strength=1.0, n=40):
    """Soft round glow in the local XY plane."""
    name = f'halo{color}{strength}'
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        a, e, t, x = (nt.nodes.new('ShaderNode' + k) for k in ('Attribute', 'Emission', 'BsdfTransparent', 'MixShader'))
        a.attribute_name = 'edge'
        e.inputs[0].default_value, e.inputs[1].default_value = rgba(color), strength
        nt.links.new(ramp(nt, a.outputs['Fac'], 0, 1), x.inputs[0])
        nt.links.new(t.outputs[0], x.inputs[1])
        nt.links.new(e.outputs[0], x.inputs[2])
        nt.links.new(x.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
        MATS[name] = m
    V, F = lathe_mesh([(0, 0), (r * .5, 0), (r, 0)], n)
    grid_attr(obj('halo', V, F, MATS[name]), 'edge', [1 - math.hypot(v[0], v[1]) / r for v in V])


def icicle(x, y, z, l, r, material=None, px=False, n=9):
    with at((x, y, z)):
        P = [(0, .02), (r, 0), (r * .72, -l * .30), (r * .45, -l * .62), (r * .16, -l * .93), (0, -l)]
        V, F = lathe_mesh(P[::-1], n)
        grid_attr(obj('icicle', V, F, material or MATS['icicle']), 'edge', [max(0, 1 + v[2] / l * 2.2) for v in V])


def icicles(a, b, count, lmin, lmax, seed, z=None):
    rng = np.random.default_rng(seed)
    a, b = Vector(a), Vector(b)
    for i in range(count):
        p = a.lerp(b, (i + rng.uniform(.1, .9)) / count)
        l = lmin + (lmax - lmin) * rng.random() ** 2
        icicle(p.x, p.y, p.z, l, .05 + .085 * l ** .6)


def snowcap(c, w, d, h, seed, r=.3):
    """Pillow of snow on top of something."""
    n = 22
    ph = np.random.default_rng(seed).uniform(0, tau, 4)
    V = []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = 2 * i / n - 1, 2 * j / n - 1
            e = min(1, max(0, (1 - max(abs(x), abs(y))) * min(w, d) / 2 / r))
            wob = 1 + .22 * math.sin(3.1 * x + ph[0]) * math.cos(2.3 * y + ph[1]) + .13 * math.sin(6 * x + 4 * y + ph[2])
            k = 1 + .05 * math.sin(9 * (x + y) + ph[3])
            V.append((x * w / 2 * k, y * d / 2 * k, h * wob * math.sqrt(e * (2 - e)) - .04))
    with at(c):
        obj('snowcap', V, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], MATS['snow'])


# ------------------------------------------------------------------ props


def hanging_block(x, y, z, rz, kind, skin, seed, size=(2.0, 1.5, 2.7), top=-.75, turn=0.0):
    """Creature frozen in a block that hangs from the rail."""
    with at((x, y, z), rz):
        ice_block(size, seed)
        with at((0, .05, .02), turn, -.10, s=.86):
            creature(kind, skin)
        h = size[2] / 2
        tube([(0, 0, h - .1), (0, 0, h + .25), (.22, 0, h + .42), (.16, 0, h + .66), (-.06, 0, h + .62)], .07, MATS['steel'], px=False)
        tube([(0, 0, h + .5), (0, 0, top - z)], .055, MATS['dark'], curve=False, n=8)
        icicles((-size[0] / 2 + .2, -.3, -h + .1), (size[0] / 2 - .2, -.3, -h + .1), 6, .25, .8, seed)


def lamp_cage(x, y, z):
    """Sodium lamp in a wire cage on the wall, facing -Y."""
    with at((x, y, z), 0, pi / 2):
        cyl((0, 0, -.1), .42, .2, MATS['dark'], n=24, px=False)
        lathe((0, 0, .1), [(.27, 0), (.27, .28), (.16, .48), (0, .52)], MATS['sodium'], px=False)
        for i in range(4):
            a = pi * i / 4
            tube([polar(.36, a, .05), polar(.34, a, .45), (0, 0, .68), polar(.34, a + pi, .45), polar(.36, a + pi, .05)], .028, MATS['dark'], px=False, n=6)


def drawer(x, z, style, seed):
    """Front of a specimen drawer, 2.8 x 1.95, on the wall plane; style decides what went wrong."""
    rng = np.random.default_rng(seed)
    y = WALL
    door, steel, dark = MATS['door'], MATS['steel'], MATS['dark']
    w, h = 2.72, 1.86
    if style == 'open':
        box((x, y - .02, z), (w, .1, h), MATS['void'], .02, px=False)
        with at((x, y - 1.35, z - h / 2 + .32)):
            box((0, 0, 0), (w - .3, 2.9, .22), steel, .04)
            for s in (-1, 1):
                box((s * (w / 2 - .19), 0, .2), (.08, 2.9, .26), steel, .02, px=False)
            with at((0, -1.55, .05)):
                box((0, 0, 0), (w, .16, h * .62), door, .05)
                box((0, -.14, .2), (1.1, .1, .12), dark, .03, px=False)
        return y - 1.35, z - h / 2 + .32
    box((x, y - .08, z), (w, .24, h), door, .09, px=False)
    box((x, y - .22, z - h * .33), (1.15, .12, .13), dark, .04, px=False)
    for s in (-1, 1):
        box((x + s * .5, y - .20, z - h * .33), (.1, .16, .2), steel, .03, px=False)
    k = ('lampg', 'lampr', 'lampa')[rng.integers(0, 3)]
    ball((x + w * .38, y - .2, z + h * .30), .1, MATS[k], seg=12)
    if style == 'window':
        with at((x, y - .19, z + .18), 0, pi / 2):
            lathe((0, 0, 0), [(.74, 0), (.74, .1), (.60, .13), (.60, .02)], steel, px=False)
            lathe((0, 0, .01), [(0, 0), (.62, 0)], MATS['pane'], px=False)
    elif style == 'dent':       # somebody knocked from the inside
        for dx, dz, r in ((-.45, .12, .34), (.35, .3, .26), (.05, -.12, .2)):
            ball((x + dx, y - .17, z + dz), (r, .2, r), door, seg=18)
    elif style == 'frost':
        icicles((x - w * .4, y - .22, z + .1), (x + w * .4, y - .22, z + .1), 7, .2, .7, seed)
    return None


def foot(x, y, z, skin, tag=False, s=1.0):
    with at((x, y, z), s=s):
        ball((0, .1, 0), (.26, .3, .36), skin)
        for i in range(3):
            ball((-.18 + .18 * i, -.02, .32 + (.05 if i == 1 else 0)), .115, skin, seg=14)
        if tag:
            tube([(.18, -.1, .3), (.34, -.3, .1), (.3, -.34, -.12)], .02, MATS['dark'], px=False, n=6)
            box((.3, -.36, -.34), (.34, .03, .46), MATS['paper'], .01, px=False)


def cryo_tank(x, y, r, h, seed, body='tank', turn=0.0):
    steel, dark = MATS['steel'], MATS['dark']
    with at((x, y, DECK), turn):
        cyl((0, 0, 0), r * .96, .35, dark)
        lathe((0, 0, .3), [(0, 0), (r * .9, 0), (r, .25), (r, h * .5), (r, h), (r * .93, h + r * .28), (r * .7, h + r * .5), (r * .35, h + r * .62), (0, h + r * .64)], MATS[body])
        for z in (.55, h * .5 + .2, h):
            lathe((0, 0, z), [(r, 0), (r + .09, .03), (r + .09, .27), (r, .3)], steel, px=False)
        cyl((0, 0, h + r * .62 + .25), r * .28, .5, steel, n=24)
        lathe((0, 0, h + r * .62 + .95), [(r * .30, -.05), (r * .36, 0), (r * .36, .10), (r * .30, .14)], MATS['red'], px=False)
        with at((0, -r - .02, h * .62), 0, pi / 2):       # gauge that has seen better days
            cyl((0, 0, 0), .42, .16, dark, n=28, px=False)
            cyl((0, 0, .15), .34, .04, MATS['dial'], n=28, px=False)
            tube([(0, 0, .22), (.2, -.16, .22)], .035, MATS['red'], curve=False, px=False, n=6)
        icicles((-r * .8, -r * .72, h * .5 + .2), (r * .8, -r * .72, h * .5 + .2), 9, .2, .9, seed)


def snowman(x, y):
    """Morale officer of the night shift. The eyes are not coal."""
    sn, dark = MATS['snow'], MATS['dark']
    with at((x, y, DECK + .15), .35):
        for z, r in ((.85, 1.08), (2.15, .80), (3.2, .60)):
            V, F = lathe_mesh([(math.sin(pi * i / 16) if 0 < i < 16 else 0, -math.cos(pi * i / 16)) for i in range(17)], 32)
            V = [(a * r * (1 + .03 * math.sin(5 * b + z)), b * r * (1 + .03 * math.sin(4 * c + z)), c * r * .93 + z) for a, b, c in V]
            obj('snowball', V, F, sn)
            proxy(*[(lambda VF: ([(a * r, b * r, c * r * .93 + z) for a, b, c in VF[0]], VF[1]))(lathe_mesh([(math.sin(pi * i / 6) if 0 < i < 6 else 0, -math.cos(pi * i / 6)) for i in range(7)], 12))][0])
        cone, white = MATS['cone'], MATS['paper']
        with at((.05, .05, 3.62), 0, -.10, .10):
            box((0, 0, .05), (1.15, 1.15, .12), cone, .05, px=False)
            lathe((0, 0, .1), [(.42, 0), (.30, .42), (.30, .42)], cone, px=False)
            lathe((0, 0, .52), [(.30, 0), (.19, .38)], white, px=False)
            lathe((0, 0, .90), [(.19, 0), (.07, .42), (0, .44)], cone, px=False)
            proxy(*lathe_mesh([(.55, 0), (.3, .5), (0, 1.36)], 8))
        eyes((0, -.50, 3.32), .22, .24, look=(.25, -1, .75))
        tube([(0, -.55, 3.12), (.05, -.95, 3.08), (.0, -1.2, 3.02)], .11, MATS['vial'], .05, px=False)
        for i in range(6):
            a = -.55 + 1.1 * i / 5
            ball((math.sin(a) * .42, -.53 + .1 * a * a, 2.86 + .16 * a * a), .055, dark, seg=8)
        for z, q in ((2.45, .74), (2.1, .82)):
            cyl((0, -q, z), .11, .06, MATS['steel'], n=6, px=False)
        for s in (-1, 1):       # arms: spare bones
            p, q = Vector((s * .68, -.1, 2.35)), Vector((s * 1.55, -.35, 2.85 if s > 0 else 1.9))
            tube([p, q], .09, MATS['bone'], curve=False)
            for k in (-1, 1):
                ball(q + Vector((k * .09, 0, .06 if k > 0 else -.02)), .15, MATS['bone'], seg=14)


def snack(x, y, rz):
    """Somebody's lunch, day 1284 of the experiment."""
    with at((x, y, DECK + .28), rz, .05):
        box((0, 0, .12), (3.5, 2.3, .16), MATS['tray'], .07)
        for s, q in (((0, 1.12), (3.5, .14, .3)), ((0, -1.12), (3.5, .14, .3)), ((1.7, 0), (.14, 2.3, .3)), ((-1.7, 0), (.14, 2.3, .3))):
            box((*s, .24), q, MATS['tray'], .05, px=False)
        with at((-.55, .05, .88), .12):
            V, F, E = lumpy_box((2.2, 1.75, 1.25), .24, 5, 14, .05)
            grid_attr(obj('iceblock', V, F, ice('clearice', '#a9e2f0', .90, .05, .02, True)), 'edge', [e * .8 for e in E])
            proxy(*grid_box(2.2, 1.75, 1.25))
            meat, bone = MATS['meat'], MATS['bone']      # drumstick
            with at((-.10, -.05, .10), -.35, .35, s=1.18):
                V, F = lathe_mesh([(0, -.72), (.26, -.66), (.44, -.38), (.43, -.05), (.27, .28), (.13, .48), (0, .5)], 24)
                obj('meat', [(z, a, b) for a, b, z in V], F, meat)
                tube([(.4, 0, 0), (.78, 0, 0)], .085, bone, curve=False, px=False)
                for k in (-1, 1):
                    ball((.84, k * .10, 0), .135, bone, seg=14)
        with at((1.05, -.25, .2), -.3):        # coffee, spilled and frozen on the way down
            lathe((0, 0, 0), [(0, 0), (.42, 0), (.46, .1), (.46, .85), (.38, .88), (.38, .75), (0, .75)], MATS['mug'])
            lathe((0, 0, .72), [(0, 0), (.38, 0)], MATS['coffee'], px=False)
            tube([(.42, 0, .7), (.72, 0, .62), (.70, 0, .3), (.42, 0, .2)], .075, MATS['mug'], px=False)
            tube([(-.25, -.2, .78), (-.42, -.32, .86), (-.52, -.42, .55), (-.55, -.48, .02)], .10, MATS['coffee'], .16, px=False)


def popsicle(x, y, z, color, rx, ry):
    with at((x, y, z), 0, rx, ry):
        tube([(0, 0, -.5), (0, 0, .1)], .075, MATS['wood'], curve=False, px=False)
        V, F, E = lumpy_box((.72, .42, 1.15), .2, 3, 8, .01)
        with at((0, 0, .6)):
            obj('lolly', V, F, mat('lolly' + color, color, .25, frost=.35, grime=.1))
            eyes((0, -.20, .12), .15, .17, look=(0, -1, .6))
            tube([(-.13, -.23, -.2), (0, -.24, -.15), (.13, -.23, -.2)], .03, pupil(), px=False, n=6)


def freezer(x, y, rz):
    """Ice cream chest. Do not buy the ice cream."""
    body, trim, dark = MATS['fbody'], MATS['red'], MATS['dark']
    w, d, h = 4.7, 2.5, 2.1
    with at((x, y, DECK), rz):
        for s, q in (((0, -d / 2 + .12), (w, .24, h)), ((0, d / 2 - .12), (w, .24, h)), ((-w / 2 + .12, 0), (.24, d, h)), ((w / 2 - .12, 0), (.24, d, h))):
            box((*s, h / 2 + .15), q, body, .07, px=False)
        proxy(*[(lambda VF: ([(a, b, c + h / 2 + .15) for a, b, c in VF[0]], VF[1]))(grid_box(w, d, h))][0])
        box((0, -d / 2 - .01, h * .52), (w * .985, .06, .30), trim, .02, px=False)
        for i in range(7):
            box((w * .12 + i * .2, -d / 2 - .02, .55), (.09, .07, .4), dark, .02, px=False)
        box((0, 0, h - .55), (w - .5, d - .5, .1), MATS['coldglow'], .02, px=False)
        # lid, thrown open against the wind
        with at((0, d / 2 - .05, h + .15), 0, 1.02):
            box((0, d / 2, -.12), (w, d, .3), body, .1)
            box((0, d / 2, .05), (w - .36, d - .36, .08), trim, .03, px=False)
            box((0, d / 2, .08), (w - .62, d - .62, .10), MATS['liner'], .03, px=False)
            icicles((-w / 2 + .5, d - .4, .1), (w / 2 - .5, d - .4, .1), 8, .15, .5, 9)
        rng = np.random.default_rng(12)
        for i in range(16):
            with at((rng.uniform(-w / 2 + .5, w / 2 - .5), rng.uniform(-d / 2 + .45, d / 2 - .45), h - .28), rng.uniform(0, 3), rng.uniform(-.5, .5)):
                s = rng.uniform(.4, .62)
                ice_block((s, s, s), i, px=False, back=False, r=.1, n=6)
        popsicle(-1.5, .1, h + .1, '#d8648c', .22, -.22)
        popsicle(-.55, .45, h + .15, '#58b79a', .1, .1)
        popsicle(.35, .0, h + .05, '#d99a44', .3, .25)
        s1 = mat('fskin', '#8a5cb0', .35, grime=.15, frost=.3)      # and one that is not frozen enough
        tube([(1.35, .2, h - .3), (1.45, -.1, h + .75), (1.5, -.85, h + .85), (1.55, -1.35, h + .25), (1.45, -1.5, h - .7), (1.75, -1.72, h - 1.2)], .27, s1, .10)
        for i in range(4):
            ball((1.53 - .03 * i, -1.50 - .035 * i, h + .15 - .28 * i), (.13, .06, .11), mat('sucker', '#e7b8d8', .4, frost=0), seg=12)
        icicles((-w / 2 + .2, -d / 2 - .02, h + .1), (w * .1, -d / 2 - .02, h + .1), 9, .2, .75, 8)


def slip_sign(x, y, rz):
    """Caution: floor may leave."""
    m, d = MATS['sign'], MATS['pupilflat']
    with at((x, y, DECK + .1), rz):
        for s, rx in ((1, -.24), (-1, .30)):
            with at((0, s * -.42, 0), 0, rx):
                V = [(-.72, 0), (.72, 0), (.56, 2.0), (.42, 2.16), (-.42, 2.16), (-.56, 2.0)]
                obj('sign', [(a, t, b) for t in (-.05, .05) for a, b in V],
                    [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(i + 6, (i + 1) % 6 + 6, (i + 1) % 6, i) for i in range(6)], m, bevel=.03)
                if s > 0:
                    proxy([(a, 0, b) for a, b in V], [(0, 1, 2, 3, 4, 5)])
                    f = -.075
                    ball((-.10, f, 1.60), (.17, .03, .17), d, seg=16)       # somebody on the way down
                    tube([(-.05, f, 1.38), (.12, f, .92)], .11, d, curve=False, px=False, n=8)
                    tube([(.12, f, .92), (-.22, f, .70), (-.40, f, .92)], .065, d, curve=False, px=False, n=8)
                    tube([(.12, f, .92), (-.05, f, .48), (-.36, f, .45)], .065, d, curve=False, px=False, n=8)
                    tube([(-.02, f, 1.32), (.30, f, 1.42), (.38, f, 1.68)], .055, d, curve=False, px=False, n=8)
                    tube([(-.02, f, 1.32), (-.36, f, 1.24)], .055, d, curve=False, px=False, n=8)
                    tube([(-.45, f, .24), (-.15, f, .30), (.15, f, .24), (.45, f, .30)], .05, d, px=False, n=8)


FAN_TILT = .66       # the fan looks at the camera; a pure X tilt so that rotation.y keeps working in the engine


def cooler(x, y):
    """Big cooling unit; the blades themselves are the moving part `spin_fan`."""
    body, steel, dark = MATS['tank'], MATS['steel'], MATS['dark']
    with at((x, y, DECK)):
        V = [(-2.5, -1.7, 0), (2.5, -1.7, 0), (2.5, 1.9, 0), (-2.5, 1.9, 0), (-2.5, -1.7, 1.0), (2.5, -1.7, 1.0), (2.5, 1.5, 3.55), (-2.5, 1.5, 3.55), (2.5, 1.9, 3.55), (-2.5, 1.9, 3.55)]
        F = [(3, 2, 1, 0), (4, 5, 6, 7), (7, 6, 8, 9), (0, 1, 5, 4), (2, 3, 9, 8), (1, 2, 8, 6, 5), (3, 0, 4, 7, 9)]
        obj('cooler', V, F, body, bevel=.1)
        proxy(V, F)
        with at((0, -.15, 2.34), 0, FAN_TILT):
            lathe((0, 0, 0), [(1.98, -.1), (1.98, .30), (1.80, .42), (1.62, .42), (1.62, -.02)], steel, bevel=.03, px=False)
            proxy(*lathe_mesh([(1.98, 0), (1.98, .32), (1.80, .42), (1.62, .42), (1.62, .0), (.8, .02), (0, .02)], 28))
            cyl((0, 0, -.06), 1.64, .07, MATS['fanglow'], px=False)
            for i in range(8):
                ball(polar(1.9, tau * i / 8 + .2, .38), .08, dark, seg=10)
            for s in (-1, 1):
                for k in range(4):
                    box((s * 2.18, -1.2 + k * .75, .06), (.34, .34, .10), dark, .02, px=False)
        for i in range(12):
            box((-2.1 + i * .38, -1.72, .50), (.2, .1, .55), dark, .03, px=False)
        icicles((-2.4, -1.76, .95), (2.4, -1.76, .95), 15, .2, .85, 21)


def fan_blades(x, y):
    p = (x, y - .15, DECK + 2.34)
    with mover('spin_fan', p), at(p, 0, FAN_TILT):
        MOVERS['spin_fan']['tilt'] = FAN_TILT
        for i in range(5):
            with at((0, 0, .16), tau * i / 5):
                V = []
                for r_, w0, w1 in ((.3, -.16, .2), (.8, -.36, .36), (1.25, -.44, .46), (1.54, -.30, .46)):
                    V += [(r_, w0, -.10), (r_, (w0 + w1) / 2, .03), (r_, w1, .12)]
                obj('blade', V, [(k * 3 + j, k * 3 + 3 + j, k * 3 + 4 + j, k * 3 + 1 + j) for k in range(3) for j in range(2)],
                    mat('blade', '#5d7688', .4, .3, grime=.2, frost=.35))
        lathe((0, 0, .16), [(.44, -.1), (.44, .12), (.28, .28), (0, .32)], MATS['red'])


def penguin(x, y):
    """Third attempt at a penguin. The other two are in the drawers."""
    blk, wht, org = mat('pblack', '#27323f', .35, grime=.1, frost=.25), mat('pwhite', '#e8eef0', .5, grime=.05, frost=0), mat('porange', '#e8912a', .4, grime=0, frost=0)
    with at((x, y, WATER), .35):
        V, F, E = lumpy_box((2.0, 1.75, .9), .25, 77, 5, .03)
        obj('floe', V, F, MATS['floe'])
        with at((-.05, .05, .45)):
            ball((0, 0, .85), (.68, .60, .88), blk)
            ball((0, -.16, .74), (.54, .50, .70), wht)
            ball((0, 0, 1.75), (.55, .50, .50), blk)
            for ex, ez, er in ((-.28, 1.86, .23), (.24, 1.78, .18), (.0, 2.20, .20)):
                ball((ex, -.36 if ez < 2 else -.18, ez), er, eyewhite())
                ball((ex + .02, (-.36 if ez < 2 else -.18) - er * .72, ez + er * .42), er * .48, pupil())
            lathe((0, -.44, 1.60), [(.17, 0), (.10, .14), (0, .20)], org)
            with at((0, -.50, 1.58), 0, 1.35):
                lathe((0, 0, 0), [(.17, -.05), (.12, .22), (0, .42)], org)
            for s in (-1, 1):
                tube([(s * .55, 0, 1.25), (s * .95, -.1, .95), (s * 1.05, -.12, .60 if s > 0 else 1.35)], .16, blk, .09)
                ball((s * .3, -.42, .06), (.24, .34, .10), org)
            tube([(-1.05, -.12, 1.35), (-.95, -.8, 1.95), (-.75, -1.45, 2.05)], .06, MATS['bone'], .04)
            tube([(-.75, -1.45, 2.05), (-.75, -1.47, -.5)], .025, MATS['paper'], curve=False)


def tomb(x, y):
    """Floating block; the tenant is awake."""
    with at((x, y, WATER + .15), -.3, 0, .16):
        size = (2.1, 1.7, 1.9)
        ice_block(size, 9, ice('tombice', '#9fdcec', .84, .05, .35), strength=.6, n=6)
        with at((0, -.12, .02), 0, -.18, s=.78):
            creature(5, mat('tskin', '#b5548a', .4, grime=.15, frost=0))


def lamp_post(x, y, h=2.3):
    """Sodium lamp on a pole; the bulb is caged because of what happened last time."""
    dark = MATS['dark']
    cyl((x, y, DECK), .42, .22, dark, n=24)
    cyl((x, y, DECK + .2), .11, h, MATS['hazy'], n=16, pn=6)
    z = DECK + .2 + h
    cyl((x, y, z), .40, .18, dark, n=24)
    lathe((x, y, z + .16), [(.28, 0), (.31, .25), (.22, .50), (0, .58)], MATS['sodium'])
    for i in range(3):
        a = pi * i / 3 + .3
        tube([(x + .37 * math.cos(a) * k, y + .37 * math.sin(a) * k, z + .16 + e) for k, e in ((1, 0), (1, .38), (.6, .62), (0, .70), (-.6, .62), (-1, .38), (-1, 0))], .03, dark, px=False, n=6)


def shovel(x, y, rz):
    """Dropped in the middle of the job."""
    with at((x, y, DECK + .62), rz, -1.45):
        tube([(0, 0, .5), (0, 0, 2.7)], .075, MATS['wood'], curve=False)
        tube([(-.32, 0, 2.75), (.32, 0, 2.75)], .075, MATS['red'], curve=False, px=False)
        V = [(-.5, 0, .95), (.5, 0, .95), (.52, .02, .3), (.36, .05, -.1), (-.36, .05, -.1), (-.52, .02, .3)]
        obj('blade', [(a, b + t, c) for t in (-.04, .04) for a, b, c in V], [(0, 1, 2, 3, 4, 5)[::-1], (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], MATS['steel'], bevel=.02)
        proxy(V, [(5, 4, 3, 2, 1, 0)])


def crate(x, y, rz, seed):
    """Open crate of jars, one of them looks back."""
    w, d, h = 2.3, 1.7, 1.1
    wood = MATS['wood']
    with at((x, y, DECK), rz):
        proxy(*[(lambda VF: ([(a, b, c + h / 2) for a, b, c in VF[0]], VF[1]))(grid_box(w, d, h))][0])
        for z in (.2, .55, .9):
            for s in (-1, 1):
                box((0, s * (d / 2 - .04), z), (w, .08, .28), wood, .02, px=False)
                box((s * (w / 2 - .04), 0, z), (.08, d, .28), wood, .02, px=False)
        for i in range(3):
            for j in range(2):
                c = ('#4fd0c0', '#e0862e', '#7fb4e8', '#c45a86', '#8fc45a', '#4fd0c0')[(i * 2 + j + seed) % 6]
                p = (-.72 + i * .72, -.36 + j * .72, .25)
                lathe(p, [(0, 0), (.29, 0), (.30, .1), (.30, .72), (.22, .82)], mat('jar' + c, c, .15, emit=.55), px=False, n=20)
                cyl((p[0], p[1], 1.05), .25, .14, MATS[('red', 'door')[(i + j) % 2]], n=20, px=False)
                if (i, j) == (1, 0):
                    eyes((p[0], p[1] - .27, .86), .15, .15, look=(0, -1, .8))


def shelf_of_cubes(x, y, rz):
    """Pallet with small ones, stacked by somebody who was paid per piece."""
    purple, pink, blue, olive = (MATS[f'skin{i}'] for i in (1, 2, 3, 4))
    with at((x, y, DECK), rz):
        for i in range(4):
            box((-1.35 + i * .9, 0, .32), (.7, 2.6, .14), MATS['wood'], .02, px=False)
        for s in (-1, 0, 1):
            box((0, s * 1.1, .13), (3.5, .3, .26), MATS['wood'], .02, px=False)
        proxy(*[(lambda VF: ([(a, b, c + .2) for a, b, c in VF[0]], VF[1]))(grid_box(3.5, 2.6, .4))][0])
        for i, (a, b, z, k, sk) in enumerate(((-.85, -.45, 1.1, 3, pink), (.75, -.5, 1.1, 0, olive), (-.75, .75, 1.1, 1, blue), (.85, .75, 1.1, 2, purple), (0.05, .12, 2.5, 4, pink))):
            with at((a, b, z), (.12, -.1, .3, 0, .22)[i]):
                ice_block((1.42, 1.15, 1.35), 40 + i)
                with at((0, -.05, .02), 0, -.15, s=.43):
                    creature(k, sk)

def materials():
    mat('steel', '#7f93a3', .35, .7); mat('dark', '#1b2530', .5, .3); mat('hazy', '#d3a32c', .5)
    mat('door', '#7fa3b4', .38, .35, grime=.3, frost=.45); mat('void', '#03070c', .9, grime=0, frost=0)
    mat('tank', '#a9bcc6', .32, .35, grime=.25); mat('teal', '#2c6b78', .4); mat('copper', '#b0663a', .35, .7)
    mat('red', '#c23a26', .35, grime=.15, frost=.3); mat('cone', '#e8652a', .5, grime=.1, frost=.35)
    mat('paper', '#e6e2d2', .7, grime=0, frost=0); mat('dial', '#efe9d0', .4, emit=.4); mat('bone', '#e9dfc2', .5, grime=.15, frost=.2)
    mat('tray', '#c8452f', .4, grime=.1, frost=.25); mat('mug', '#e0b33a', .35, grime=.1, frost=.3); mat('coffee', '#4a2a17', .2, grime=0, frost=0)
    mat('meat', '#d9752b', .35, grime=.15, frost=0); mat('wood', '#8f6c42', .7); mat('vial', '#7fd8c0', .2, emit=.35)
    mat('fbody', '#cfd6d2', .35, grime=.2); mat('liner', '#9fc4d2', .4, frost=.6); mat('sign', '#e6b81e', .45, grime=.15, frost=.15)
    mat('pupilflat', '#14181c', .6, grime=0, frost=0); mat('hose', '#c4602e', .45, grime=.3, frost=.35)
    mat('coldglow', '#8fe8f5', emit=1.5); mat('fanglow', '#38b6d8', emit=.9); mat('pane', '#4fb4cc', emit=.75)
    mat('sodium', '#ffa336', emit=7); mat('alarm', '#ff3a22', emit=5)
    for k, c in (('lampg', '#8dff6a'), ('lampa', '#ffb02e'), ('lampr', '#ff4326')):
        mat(k, c, emit=3)
    for k, c in (('skin1', '#5a3570'), ('skin2', '#a04a60'), ('skin3', '#2a5a7c'), ('skin4', '#4c6e2c')):
        mat(k, c, .4, grime=.2, frost=.1)
    sn = mat('snow', '#cfe0ee', .65, grime=0, frost=0)
    nt = sn.node_tree
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .22
    nt.links.new(link_noise(nt, 2.4, 4, .62), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], nt.nodes['Principled BSDF'].inputs['Normal'])
    ice('icicle', '#a6dbeb', 0, .06, .55)
    ice('floe', '#7fb9cc', 0, .03, .75)
    # wall of the pit: old blue ice, half transparent, lit from somewhere behind
    ice('icewall', '#3f8fb4', .42, .02, .30)


def ice_wall():
    """Inside of the pit: ribs of frozen water with bodies in it. Returns proxy too."""
    n, k = 720, 40
    th = np.linspace(0, tau, n, False)
    z = np.linspace(DECK - .02, WATER - .6, k)
    t, zz = np.meshgrid(th, z)
    u, v = t / tau, (zz - WATER) / 16 + .1
    rib = fbm(u, v * .12, 70, 1, 401, 2) - .5
    f = fbm(u, v, 40, 4, 411, 4) - .5
    q = (DECK - zz) / (DECK - WATER)
    r = pit_r(t) - .10 + rib * (.9 * ss(0, .25, q) + .5) + f * .8 - .45 * ss(.55, 1.0, q) + .30 * (1 - ss(0, .06, q))
    r = np.clip(r, CLEAR + .35, None)
    V = np.stack([r * np.cos(t), r * np.sin(t), zz], -1).reshape(-1, 3).tolist()
    i, j = np.meshgrid(np.arange(n), np.arange(k - 1))
    a, b = (j * n + i).ravel(), (j * n + (i + 1) % n).ravel()
    o = obj('icewall', V, np.stack([a, b, b + n, a + n], -1).tolist(), MATS['icewall'])
    grid_attr(o, 'edge', ((1 - ss(0, .07, q)) * .9 + .55 * ss(.93, 1, q)).ravel())
    # light behind the ice, strongest around the tenants
    bn = 240
    V = [(rr * math.cos(tau * i / bn), rr * math.sin(tau * i / bn), z) for z, rr in ((DECK, 18.1), (WATER - .5, 18.1)) for i in range(bn)]
    F = [(i, (i + 1) % bn, bn + (i + 1) % bn, bn + i) for i in range(bn)]
    m = liquid('deepglow', '#1f8fb0', '#0b3350', WATER, DECK, .60)
    obj('wallglow', V, F, m)
    for d, kind, skin, s, dz in ((138, 1, 'skin2', 1.5, .1), (160, 4, 'skin4', 1.45, -.5),
                                 (41, 2, 'skin3', 1.55, .2), (20, 1, 'skin1', 1.45, -.4), (78, 0, 'skin2', 1.5, 0), (102, 3, 'skin1', 1.5, 0)):
        a = math.radians(d)
        rr = float(pit_r(np.array([a]))[0]) + 1.25
        with at(polar(rr, a, -9.6 + dz), a - pi / 2 + (.25 if d < 90 else -.25), 0, s=s):
            creature(kind, MATS[skin])
            with at((0, .60, .1), 0, pi / 2):
                halo(2.5)
    n = 144
    rows = [(.12, DECK), (0, -7), (0, -8.7), (0, -10.4), (0, -12.1), (0, WATER - .3)]
    pr = pit_r(np.linspace(0, tau, n, False)) - .1
    V = [((pr[i] + e) * math.cos(tau * i / n), (pr[i] + e) * math.sin(tau * i / n), z) for e, z in rows for i in range(n)]
    proxy(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)])
    # steel rim, icicles under it
    n = 240
    pr = pit_r(np.linspace(0, tau, n, False))
    prof = ((.32, -.02), (.28, .08), (-.12, .08), (-.17, .02), (-.17, -.42), (.2, -.5))
    V = [((pr[i] + dr) * math.cos(tau * i / n), (pr[i] + dr) * math.sin(tau * i / n), DECK + z) for dr, z in prof for i in range(n)]
    obj('rim', V, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(prof) - 1) for i in range(n)], MATS['steel'])
    rng = np.random.default_rng(77)
    for i in range(330):
        a = rng.uniform(math.radians(-45), math.radians(225))
        big = .5 + .5 * math.sin(5 * a + 1) * math.sin(11 * a)
        l = rng.uniform(.25, .9) + rng.random() ** 3 * 2.6 * big
        rr = float(pit_r(np.array([a]))[0]) - rng.uniform(.02, .14)
        icicle(rr * math.cos(a), rr * math.sin(a), DECK - rng.uniform(.40, .50), l, .07 + .10 * l ** .7)


def snow_field():
    s = .09
    xs, ys = np.arange(-30, 30.01, s), np.arange(-13, WALL + .3, s)
    x, y = np.meshgrid(xs, ys)
    h = snow(x, y)
    ok = (h > -.02) & (beyond(x, y) > -.12)
    V = np.stack([x, y, DECK + h], -1).reshape(-1, 3)
    nx = len(xs)
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(len(ys) - 1))
    q = np.stack([j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i], -1).reshape(-1, 4)
    q = q[ok.ravel()[q].any(1)]
    used, inv = np.unique(q, return_inverse=True)
    me = bpy.data.meshes.new('snow')
    me.from_pydata(V[used], [], inv.reshape(q.shape))
    me.materials.append(MATS['snow'])
    me.shade_smooth()
    o = bpy.data.objects.new('snow', me)
    bpy.context.scene.collection.objects.link(o)


def deck():
    V, F = [], []
    n = 240
    pr = pit_r(np.linspace(0, tau, n, False))
    rows = [0, .5, 1.2, 2.4, 4, 6, 8.5, 11.5, 15, 19, 24, 30]
    V = [((pr[i] + d) * math.cos(tau * i / n), (pr[i] + d) * math.sin(tau * i / n), DECK) for d in rows for i in range(n)]
    F = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(rows) - 1) for i in range(n)]
    obj('deck', V, F, textured('deck', 'deck_col', 'deck_h', .38, bump=.05), uv=[((v[0] + 30) / 60, (v[1] + 20) / 50) for v in V])
    proxy(V, F)


def water():
    n = 96
    V = [(0, 0, WATER)] + [polar(r, tau * i / n, WATER) for r in (8, 16.4) for i in range(n)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    m = textured('water', 'water_emit', rough=.12, emit=1.0)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    p.inputs['Specular IOR Level'].default_value = .25
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = .5, .25
    nt.links.new(link_noise(nt, .9, 2), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], p.inputs['Normal'])
    obj('water', V, F, m, uv=[(v[0] / GOO_W + .5, v[1] / GOO_W + .5) for v in V])
    # floes: broken plates, big near the wall, crumbs towards the middle
    rng = np.random.default_rng(91)
    placed = []
    tries = 0
    while len(placed) < 150 and tries < 9000:
        tries += 1
        a = rng.uniform(0, tau)
        edge = float(pit_r(np.array([a]))[0])
        r = edge * math.sqrt(rng.uniform(.03, 1))
        s = rng.uniform(.18, .5) + 1.0 * rng.random() ** 2 * max(0, r / edge - .45) * 1.6
        x, y = polar(r, a)[:2]
        if r < .62 * edge and rng.random() < .72 or math.hypot(x - 14.2, y + 1.0) < s + 1.7 or math.hypot(x + 14.0, y + 1.3) < s + 1.8 or math.hypot(x - .4, y - 5.6) < s + 2.6:
            continue
        if any(math.hypot(x - q, y - w) < (s + e) * .93 for q, w, e in placed):
            continue
        placed.append((x, y, s))
        m = int(rng.integers(5, 8))
        an = np.sort(rng.uniform(0, tau, m) * .35 + np.arange(m) * tau / m)
        ra = s * rng.uniform(.78, 1.12, m)
        P = [(ra[i] * math.cos(an[i]), ra[i] * math.sin(an[i])) for i in range(m)]
        h = .10 + .22 * s
        V = [(px, py, -.3) for px, py in P] + [(px, py, h) for px, py in P]
        with at((x, y, WATER), 0, rng.normal(0, .05), rng.normal(0, .05)):
            obj('floe', V, [tuple(range(m))[::-1], tuple(range(m, 2 * m))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], MATS['floe'], bevel=.09)


def rail():
    """Meat rail along the back left edge, yesterday's failures on hooks."""
    A, B = Vector((-20.2, -.2, -.75)), Vector((-10.6, 15.9, -.75))
    d = (B - A).normalized()
    rz = math.atan2(d.y, d.x)
    beam, dark = MATS['hazy'], MATS['dark']
    L = (B - A).length
    with at((A + B) / 2, rz):
        for dz in (-.16, .16):
            box((0, 0, dz), (L, .44, .09), beam, .02, px=False)
        box((0, 0, 0), (L, .12, .3), beam, .02, px=False)
        proxy(*grid_box(L, .44, .42))
        snowcap((-1.5, 0, .2), 6, .5, .22, 3, .2)
        snowcap((5, 0, .2), 5, .5, .2, 4, .2)
        icicles((-L / 2 + .4, -.18, -.2), (L / 2 - .4, -.18, -.2), 26, .15, .65, 31)
    for p in (A + d * .5, B - d * .3):
        box((p.x, p.y, (DECK - .75) / 2), (.34, .34, -.75 - DECK), beam, .04)
    blocks = ((2.6, None), (6.4, (1, 'skin2')), (10.1, (4, 'skin1')), (13.7, (2, 'skin4')), (16.9, (3, 'skin3')))
    for i, (k, c) in enumerate(blocks):
        p = A + d * k
        cyl((p.x, p.y, -.98), .20, .30, dark, n=18, px=False)
        if c:
            hanging_block(p.x, p.y, -2.75 - .12 * (i % 2), rz * .55 + (.10, -.08, .05, -.12, .1)[i], c[0], MATS[c[1]], 60 + i)
        else:       # empty hook
            tube([(p.x, p.y, -.9), (p.x, p.y, -2.2)], .055, dark, curve=False, n=8)
            tube([(p.x, p.y, -2.2), (p.x + .28, p.y, -2.5), (p.x + .14, p.y, -2.85), (p.x - .2, p.y, -2.7)], .08, MATS['steel'], px=False)
    # what is left of the block that hung there
    q = A + d * 2.6
    with at((q.x + .1, q.y + .1, DECK)):
        for i, (x, y, z, s, a, t) in enumerate(((-.8, .3, .75, 1.2, .3, .25), (.9, .5, .55, .95, 1.1, -.3), (.1, 1.0, .5, .9, 2, .4), (1.2, -.5, .3, .5, .5, .3), (-1.5, -.5, .3, .55, .9, 0), (.2, -.95, .2, .36, 1.9, .3))):
            with at((x, y, z), a, t, t * .6):
                ice_block((s, s * .8, s * 1.1), 80 + i, r=.12, back=i < 3, strength=.35, n=8)


def build():
    global T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PROXY.clear(); MOVERS.clear(); MATS.clear()
    T = Matrix()
    materials()
    water()
    deck()
    ice_wall()
    snow_field()
    rail()
    steel, dark = MATS['steel'], MATS['dark']

    # the floor of the game: only blocks light, never seen
    for q in range(-3, 4):
        for r in range(-3, 4):
            if abs(q + r) <= 3:
                x, y = HEX_R * math.sqrt(3) * (q + r / 2), -HEX_R * 1.5 * r
                V = [(x + TILE_R * math.sin(tau * i / 6), y + TILE_R * math.cos(tau * i / 6), z) for z in (-.7, 0) for i in range(6)]
                obj('tiles', V, [(5, 4, 3, 2, 1, 0), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], mat('tile', '#4f8b98', .5, grime=0, frost=0))

    # --- back wall: the archive
    box((0, WALL + .5, 0), (74, 1, 14), mat('wall', '#31485c', .6, grime=.4), 0, px=False)
    V, F = grid_box(74, 1, 14)
    proxy([(a, b + WALL + .5, c) for a, b, c in V], F)
    styles = [['window', 'open', 'frost', 'window', 'dent', 'window', 'open', 'frost'],
              ['frost', 'window', 'dent', 'plain', 'window', 'frost', 'window', 'dent'],
              ['plain', 'frost', 'window', 'plain', 'frost', 'window', 'plain', 'frost'],
              ['plain'] * 8]
    skins = [MATS[f'skin{i}'] for i in (1, 2, 3, 4)]
    for j, row in enumerate(styles):
        for i, st in enumerate(row):
            x, z = -10.5 + 3 * i, DECK + 1.25 + 2.05 * j
            tray = drawer(x, z, st, 100 + 10 * j + i)
            if tray:
                ty, tz = tray
                sk = skins[(i + 1) % 4]
                with at((x, ty, tz + .2)):       # tenant under a frozen sheet, feet first
                    V, F, E = lumpy_box((1.7, 2.1, .75), .34, i, 12, .06)
                    grid_attr(obj('sheet', [v + Vector((0, .25, .32)) for v in V], F, MATS['floe']), 'edge', E)
                    for s in (-1, 1):
                        foot(s * .42, -.95, .38, sk, tag=s > 0, s=1.15)
                proxy(*[(lambda VF: ([(a + x, b + ty, c + tz + .4) for a, b, c in VF[0]], VF[1]))(grid_box(2.4, 3.0, 1.0))][0])
            elif st == 'window':          # face at the window
                sk = skins[(i + j) % 4]
                ball((x, WALL - .24, z + .02), (.44, .10, .42), sk, seg=18)
                eyes((x, WALL - .33, z + .2), .17, .19, dead=(i + j) % 3 == 0, look=(0, -1, .5))
                for s in (-1, 1):
                    ball((x + s * .38, WALL - .33, z - .12), (.13, .06, .16), sk, seg=10)
    for i in range(9):
        box((-12 + 3 * i, WALL - .02, 0), (.2, .3, 14), dark, px=False)
    for x in (-9, -3, 3, 9):
        lamp_cage(x, WALL - .12, -2.42)
    for s in (-1, 1):     # pipes at both ends
        for x, r, m in ((12.9, .34, 'copper'), (13.8, .24, 'steel'), (14.6, .42, 'tank'), (26, .4, 'copper'), (24.8, .3, 'steel')):
            tube([(s * x, WALL - .45, -7), (s * x, WALL - .45, 7)], r, MATS[m], curve=False, px=False)
            for z in (-4, -1.5, 1.5):
                tube([(s * x, WALL - .45, z), (s * x, WALL - .45, z + .3)], r + .09, dark, curve=False, px=False)
        for z in (-3.0, -.2):
            tube([(s * 14.6, WALL - .5, z), (s * 24, WALL - .5, z)], .22, steel, curve=False, px=False)
            icicles((s * 15, WALL - .5, z - .15), (s * 23.6, WALL - .5, z - .15), 26, .2, 1.1, 50 + int(z * 3 + s))
    icicles((-12, WALL - .3, -3.15), (12, WALL - .3, -3.15), 34, .1, .5, 61)

    # --- corners: cryo tanks
    cryo_tank(-20.6, 9.6, 2.35, 3.6, 1, 'tank', .35)
    cryo_tank(-15.7, 14.9, 1.65, 3.1, 2, 'teal', .2)
    cryo_tank(15.3, 15.2, 1.75, 3.3, 3, 'teal', -.2)
    cryo_tank(20.9, 13.6, 2.2, 3.7, 4, 'tank', -.35)
    tube([(-18.3, 9.2, DECK + 1.0), (-17.2, 9.6, DECK + .35), (-16.6, 11.4, DECK + .3), (-15.9, 13.1, DECK + .8)], .2, MATS['hose'])
    tube([(-14.1, 14.6, DECK + .9), (-13.0, 14.4, DECK + .3), (-12.2, 15.6, DECK + .3), (-12.9, 17.2, DECK + .8)], .17, MATS['hose'])
    tube([(13.6, 14.9, DECK + 1), (12.6, 14.2, DECK + .3), (12.0, 15.4, DECK + .3), (12.9, 17.2, DECK + .8)], .17, MATS['hose'])
    tube([(18.7, 13.2, DECK + 1.1), (17.6, 12.4, DECK + .35), (17.3, 11.4, DECK + .4), (17.6, 10.4, DECK + 1.2)], .22, MATS['hose'])

    # --- right: cooling unit, alarm, pallet, freezer
    cooler(17.7, 8.3)
    tube([(15.3, 7.8, DECK + .7), (14.5, 7.2, DECK + .4), (14.0, 6.6, DECK + .25), (13.5, 6.5, DECK - .6), (13.6, 6.5, -8.5)], .22, MATS['hose'])
    tube([(15.3, 8.8, DECK + .6), (14.3, 8.6, DECK + .4), (13.4, 8.0, DECK + .25), (12.8, 7.7, DECK - .7), (12.9, 7.7, -9.6)], .16, dark)
    cyl((17.6, 1.9, DECK), .5, .25, dark, n=28)
    tube([(17.6, 1.9, DECK + .2), (17.6, 1.9, DECK + 2.5)], .13, MATS['hazy'], curve=False)
    cyl((17.6, 1.9, DECK + 2.4), .52, .22, dark, n=28)
    shelf_of_cubes(20.9, 3.6, -.35)
    freezer(17.3, -5.7, -.42)
    slip_sign(-16.7, .8, .14)

    # --- left front: staff corner
    for x, y in ((-20.6, 1.9), (-13.4, 12.9), (-17.6, -8.3), (21.4, -.6), (14.6, 11.8)):
        lamp_post(x, y, 2.3 if y > -8 else 1.5)
    shovel(14.2, -8.6, .35)
    crate(16.2, -9.4, .3, 0)
    crate(-19.9, -4.9, -.3, 3)
    snowman(-18.5, -1.9)
    snack(-15.4, -6.7, .32)

    # --- moving parts
    fan_blades(17.7, 8.3)
    with mover('spin_alarm', (17.6, 1.9, DECK + 2.62)):
        lathe((17.6, 1.9, DECK + 2.62), [(.40, 0), (.40, .42), (.26, .66), (0, .74)], MATS['alarm'])
    with mover('bob_tomb', (-14.3, -1.2, WATER)):
        tomb(-14.3, -1.2)
    with mover('bob_penguin', (14.35, -1.0, WATER)):
        penguin(14.35, -1.0)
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
    # cold key from the side of the engine's sun (-7, 18, 7)
    lamp('AREA', (-10, -12, 22), (0, 4, -6), 3300, '#82c4ff', 5)
    lamp('AREA', (0, 6, 24), (0, 10, -6), 1500, '#4f9cf0', 16)
    lamp('AREA', (0, 8, 7), (0, 18, -4), 420, '#6cb0f0', 12)
    # sodium
    for x in (-9, -3, 3, 9):
        lamp('POINT', (x, WALL - 1.1, -2.6), (0, 0, 0), 105, '#ffa840', .3)
    for x, y, e in ((-20.6, 1.9, 150), (-13.4, 12.9, 80), (-17.6, -8.3, 120), (21.4, -.6, 130), (14.6, 11.8, 100)):
        lamp('POINT', (x + (.3 if x < 0 else -.3), y - .5, DECK + 3.0), (0, 0, 0), e, '#ffa840', .35)
    # alarm: red wash over the corner it stands in
    lamp('POINT', (17.0, 1.2, DECK + 3.0), (0, 0, 0), 240, '#ff2a18', .35)
    # light from below, through water and ice
    for x, y in ((-10.5, 5.5), (10.5, 5.5), (0, 9.5), (-11, -4), (11, -4)):
        lamp('POINT', (x, y, WATER + 1.4), (0, 0, 0), 110, '#2fb6dc', 1.2)
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = rgba('#175fa6')
    bg.inputs[1].default_value = .30

# ------------------------------------------------------------------ rendering


def setup(w, h, samples, percent=SCALE):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .03
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 3
    sc.cycles.transparent_max_bounces = 6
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
    paint_deck(); paint_water()


def stage_env():
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name:
            o.hide_render = True
        if o.name.startswith('tiles'):
            o.visible_camera = False
    setup(ATLAS, ENV_H, ENV_SPP)
    camera(tx=TX)
    render('env.exr')


def stage_pos():
    """World position of every pixel, for the mist."""
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name or o.name.startswith('tiles') or o.type == 'LIGHT':
            o.hide_render = True
    m = bpy.data.materials.new('pos')
    m.use_nodes = True
    nt = m.node_tree
    g, a, e = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeVectorMath'), nt.nodes.new('ShaderNodeEmission')
    a.operation = 'MULTIPLY_ADD'
    a.inputs[1].default_value, a.inputs[2].default_value = (.01,) * 3, (.5,) * 3
    nt.links.new(g.outputs['Position'], a.inputs[0])
    nt.links.new(a.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    bpy.context.view_layer.material_override = m
    sc = setup(ATLAS, ENV_H, 4, min(SCALE, 50))
    sc.cycles.use_denoising = False
    camera(tx=TX)
    render('pos.exr')


def grow(a, h, w):
    """Bilinear resize."""
    H, W = a.shape[:2]
    if (H, W) == (h, w):
        return a
    y, x = np.clip((np.arange(h) + .5) * H / h - .5, 0, H - 1), np.clip((np.arange(w) + .5) * W / w - .5, 0, W - 1)
    y0, x0 = np.minimum(y.astype(int), H - 2), np.minimum(x.astype(int), W - 2)
    fy, fx = (y - y0)[:, None, None].astype(np.float32), (x - x0)[None, :, None].astype(np.float32)
    p, q = a[y0], a[y0 + 1]
    return (p[:, x0] * (1 - fx) + p[:, x0 + 1] * fx) * (1 - fy) + (q[:, x0] * (1 - fx) + q[:, x0 + 1] * fx) * fy


def view_xy(h, w):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return ((x + .5) / w * 2 - 1) * TX, (1 - (y + .5) / h * 2) * TY


def mist(a, X, Y, Z, k):
    """Cold air: lies on the water along the walls, spills over the deck in wisps, thickens towards the back."""
    wisp = fbm(X / 60 + .5, (Y + Z * .8) / 60 + .5, 9, 14, 501, 5)
    d = beyond(X, Y)
    pit = (d < .3) * ss(-10.5, WATER, Z) * (.10 + .50 * ss(.46, .70, wisp)) * ss(9, 14.5, np.hypot(X, Y))
    low = (d >= .3) * np.exp(-np.maximum(Z - DECK, 0) / .8) * ss(.48, .68, wisp) * .22
    f = blur(np.repeat(np.clip(pit + low + ss(8, 20, Y) * .10, 0, .8)[..., None], 3, 2), 5 * k)
    return a * (1 - f) + f * lin(rgb('#3585ad'))


def stage_envpost():
    a = load(os.path.join(TMP, 'env.exr'))
    h, w = a.shape[:2]
    k = w / ATLAS
    p = grow((load(os.path.join(TMP, 'pos.exr')) - .5) * 100, h, w)
    X, Y, Z = p[..., 0], p[..., 1], p[..., 2]
    a = mist(a, X, Y, Z, k)
    hot = np.clip(a - .75, 0, 3)
    a = a + blur(hot, 9 * k) * .28 + blur(hot, 38 * k) * .24 + blur(hot, 110 * k) * .16
    # vignette into the clear colour of the page
    x, y = view_xy(h, w)
    v = ss(.42, .78, np.hypot(x, y * 1.35))[..., None]
    a = a * (1 - .60 * v) + lin(rgb(BACK)) * v * .5
    e = np.maximum(ss(.612, TX - .003, np.abs(x)), ss(.372, TY - .003, np.abs(y)))[..., None]
    a = a * (1 - e) + lin(rgb(BACK)) * e
    save_png('env', tone(a))


def stage_goo():
    """Water straight from above, everything else only gives light and shade."""
    build()
    for o in bpy.context.scene.objects:
        if '|' in o.name or o.name.startswith('tiles'):
            o.hide_render = True
        elif o.type == 'MESH' and not o.name.startswith(('water', 'floe')):
            o.visible_camera = False
        elif o.type == 'LIGHT':
            o.visible_glossy = False         # no glitter: this picture is used for every angle
    MATS['water'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    setup(GOO_PX, GOO_PX, 96)
    camera(ortho=GOO_W)
    render('goo.exr')
    stage_goopost()


def stage_goopost():
    a = load(os.path.join(TMP, 'goo.exr'))
    n = a.shape[0]
    c = (np.arange(n, dtype=np.float32) + .5) / n * GOO_W - GOO_W / 2
    x, y = np.meshgrid(c, -c)
    save_png('goo', tone(mist(a, x, y, np.full_like(x, WATER), n / GOO_PX)))


def stage_movers():
    build()
    for o in bpy.context.scene.objects:
        if '|' not in o.name and o.type == 'MESH':
            o.visible_camera = False
            if o.name.startswith('tiles'):
                o.hide_render = True
    sc = setup(ATLAS, ENV_H, 96)
    sc.render.film_transparent = True
    camera(tx=TX)
    render('movers.exr')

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

def uv_px(x, y):
    return x / ATLAS, y / ATLAS


def stage_export():
    build()
    atlas = np.zeros((ATLAS, ATLAS, 3), np.float32) + rgb(BACK)
    atlas[:ENV_H] = grow(load(os.path.join(TMP, 'env.png')), ENV_H, ATLAS)
    atlas[ENV_H:MOV_Y] = atlas[ENV_H - 1]
    mv = grow(load(os.path.join(TMP, 'movers.exr'), True), ENV_H, ATLAS)
    al = mv[..., 3]
    mcol = tone(mv[..., :3] / np.maximum(al, 1e-3)[..., None])
    cursor = 4
    for name, m in MOVERS.items():
        if name == 'spin_alarm':
            continue
        pts = [project(v) for V, _ in m['parts'] for v in V]
        x0, x1 = max(int(min(p[0] for p in pts)) - 6, 0), min(int(max(p[0] for p in pts)) + 7, ATLAS)
        y0, y1 = max(int(min(p[1] for p in pts)) - 6, 0), min(int(max(p[1] for p in pts)) + 7, ENV_H)
        print('mover', name, x1 - x0, 'x', y1 - y0)
        assert MOV_Y + y1 - y0 <= ATLAS and cursor + x1 - x0 < 1790, name + ' does not fit'
        atlas[MOV_Y:MOV_Y + y1 - y0, cursor:cursor + x1 - x0] = dilate(mcol[y0:y1, x0:x1], np.where(al[y0:y1, x0:x1] > .9, 1, 0), 14)
        m['shift'] = (cursor - x0, MOV_Y - y0)
        cursor += x1 - x0 + 6
    b = (.5 + .5 * np.cos(np.linspace(0, tau, 240, False) * 2)) ** 2          # alarm: brightness by angle, two beams
    atlas[MOV_Y:MOV_Y + 40, 1800:2040] = tone((np.outer(b, [1.9, .20, .10]) + [.34, .025, .02]).astype(np.float32))[None]
    save_png('atlas_view', atlas)

    def uvs(V, shift=(0, 0)):
        return [uv_px(p[0] + shift[0], p[1] + shift[1]) for p in map(project, V)]

    # ---- surroundings: keep what the camera (with shake and the 4:3 pull back) can see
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
                    UV.append((uv[i][0], min(uv[i][1], (ENV_H - 1.5) / ATLAS)))
                I.append(use[i])
    nodes.append(dict(name='surroundings', P=P, UV=UV, I=I, mat=0))

    # ---- water
    n, rs = 64, [0, 8, 16.4]
    P = [Vector((0, 0, 0))] + [Vector(polar(r, tau * i / n)) for r in rs[1:] for i in range(n)]
    UV = [(p.x / GOO_W + .5, .5 - p.y / GOO_W) for p in P]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    nodes.append(dict(name='goo', P=P, UV=UV, I=[i for t in triangles(F) for i in t], mat=1, at=(0, 0, WATER)))

    # ---- moving parts
    for name, m in MOVERS.items():
        P, UV, I = [], [], []
        piv = m['pivot']
        back = Matrix.Rotation(-m.get('tilt', 0), 3, 'X')
        for V, F in m['parts']:
            o = len(P)
            if name == 'spin_alarm':      # unwrapped per face, angle -> brightness
                for f in F:
                    q = [V[i] - piv for i in f]
                    an = [math.atan2(p.y, p.x) % tau if math.hypot(p.x, p.y) > .01 else None for p in q]
                    ref = next(a for a in an if a is not None)
                    an = [ref if a is None else a + (tau if ref - a > pi else -tau if a - ref > pi else 0) for a in an]
                    s = len(P)
                    P += q
                    UV += [uv_px(1800 + min(max(a / tau, .004), .996) * 240, MOV_Y + 20) for a in an]
                    for k in range(1, len(f) - 1):
                        I += [s, s + k, s + k + 1]
                continue
            P += [back @ (v - piv) for v in V]
            UV += uvs(V, m['shift'])
            for t in triangles(F):
                nrm = (V[t[1]] - V[t[0]]).cross(V[t[2]] - V[t[0]])
                if nrm.length < 1e-9 or name.startswith('bob_') and nrm.normalized().dot((CAM - V[t[0]]).normalized()) < -.12:
                    continue     # these never turn, their far side is never seen
                I += [o + i for i in t]
        # drop unused points
        used = sorted(set(I))
        new = {k: i for i, k in enumerate(used)}
        nodes.append(dict(name=name, P=[P[i] for i in used], UV=[UV[i] for i in used], I=[new[i] for i in I], mat=2 if name == 'spin_fan' else 0,
                          at=tuple(piv), tilt=m.get('tilt', 0)))
    goo = grow(load(os.path.join(TMP, 'goo.png')), GOO_PX, GOO_PX)
    write_glb(OUT, nodes, [save_jpeg('huto_atlas', atlas, 90), save_jpeg('huto_viz', goo, 90)],
              [('huto', 0, False), ('viz', 1, False), ('lapat', 0, True)], ['huto-atlas', 'huto-viz'])


def write_glb(path, nodes, images, materials_, names, wrap=33071):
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

    for m in nodes:
        P, big = np.array([(p[0], p[2], -p[1]) for p in m['P']], np.float32), len(m['P']) > 65535
        at_ = dict(POSITION=accessor(P, 'VEC3', 5126, 34962, True), TEXCOORD_0=accessor(np.array(m['UV'], np.float32), 'VEC2', 5126, 34962))
        idx = accessor(np.array(m['I'], np.uint32 if big else np.uint16), 'SCALAR', 5125 if big else 5123, 34963)
        meshes.append(dict(name=m['name'], primitives=[dict(attributes=at_, indices=idx, material=m['mat'])]))
        nd = dict(name=m['name'], mesh=len(meshes) - 1)
        if 'at' in m:
            x, y, z = m['at']
            nd['translation'] = [x, z, -y]
        if m.get('tilt'):
            nd['rotation'] = [math.sin(m['tilt'] / 2), 0, 0, math.cos(m['tilt'] / 2)]
        gn.append(nd)
    g = dict(asset=dict(version='2.0', generator='art/huto.py'), scene=0, scenes=[dict(nodes=list(range(len(gn))))], nodes=gn, meshes=meshes,
             materials=[dict(name=k, doubleSided=two, extensions={'KHR_materials_unlit': {}},
                             pbrMetallicRoughness=dict(baseColorTexture=dict(index=tex), metallicFactor=0, roughnessFactor=1)) for k, tex, two in materials_],
             textures=[dict(source=i, sampler=0) for i in range(len(images))],
             samplers=[dict(magFilter=9729, minFilter=9987, wrapS=wrap, wrapT=wrap)],
             images=[dict(mimeType='image/jpeg', name=k, bufferView=view(d)) for k, d in zip(names, images)],
             accessors=acc, bufferViews=views, extensionsUsed=['KHR_materials_unlit'])
    blob.extend(b'\0' * (-len(blob) % 4))
    g['buffers'] = [dict(byteLength=len(blob))]
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    print(path, os.path.getsize(path), 'bytes')

# ------------------------------------------------------------------ the ice tile, three states

TW, TH = 1024, 512               # atlas of the tile
TPX, TSPAN = 336, 3.36           # one top view: pixels and covered width
STRIP = {'ep': (0, 344), 'repedt': (336, 344), 'torott': (672, 344), 'under': (0, 424), 'gap': (336, 424)}      # 336 x 72 each
GLOW_AT = (700, 436)
HIT = Vector((.16, -.10))        # where the heel landed


def hex_corner(i, r=TILE_R):
    return Vector((r * math.sin(tau * i / 6), r * math.cos(tau * i / 6)))


def hex_exit(p, d):
    """Where a ray from inside leaves the tile, and the side it leaves through."""
    best = (9, 0)
    for i in range(6):
        a, b = hex_corner(i), hex_corner(i + 1)
        n = Vector((a.y - b.y, b.x - a.x))
        k = d.dot(n)
        t = (a - p).dot(n) / k if abs(k) > 1e-9 else -1
        if t > 1e-6 and t < best[0]:
            best = (t, i)
    return p + d * best[0], best[1]


def crack_net():
    """Seven rays from the hit; the same net is drawn thin on `repedt` and is torn open on `torott`."""
    ang = [math.radians(a) for a in (12, 70, 118, 170, 222, 275, 322)]
    rad = (.62, .50, .66, .55, .68, .52, .60)
    inner = [HIT + Vector((math.cos(a), math.sin(a))) * r for a, r in zip(ang, rad)]
    outer = [hex_exit(p, Vector((math.cos(a + k), math.sin(a + k)))) for p, a, k in zip(inner, ang, (.15, -.2, .12, -.14, .18, -.1, .1))]
    return inner, outer


def shards():
    """Counter-clockwise outlines of the broken pieces."""
    inner, outer = crack_net()
    out = [[HIT, inner[0], inner[1], inner[2]], [HIT, inner[2], inner[3], inner[4]], [HIT, inner[4], inner[5], inner[6], inner[0]]]
    for i in range(7):
        j = (i + 1) % 7
        (p, sp), (q, sq) = outer[i], outer[j]
        poly = [inner[i], p]
        s = sp                       # sides count clockwise, we walk counter-clockwise
        while s != sq:
            poly.append(hex_corner(s))
            s = (s - 1) % 6
        out.append(poly + [q, inner[j]])
    return out


def paint_tile():
    n = TPX * 2
    c = (np.arange(n, dtype=np.float32) + .5) / n * TSPAN - TSPAN / 2
    x, y = np.meshgrid(c, -c)
    u, v = x / 4 + .5, y / 4 + .5
    px = TSPAN / n
    f1, f2, f3 = fbm(u, v, 5, 5, 601, 5), fbm(u, v, 26, 26, 611, 4), fbm(u, v, 60, 60, 621, 3)
    jag = [(fbm(u, v, 22, 22, s, 3) - .5) * .13 for s in (631, 641)]
    hx = [tuple(hex_corner(i, TILE_R - .12)) for i in range(6)]
    d0 = polygon(x, y, hx) - .12 * .866
    inner, outer = crack_net()

    def lines(segs, warp=1.0):
        """Distance to a set of (a, b, width at a, width at b) minus the width."""
        d = np.full(x.shape, 9.0, np.float32)
        qx, qy = x + jag[0] * warp, y + jag[1] * warp
        for a, b, wa, wb in segs:
            ex, ey = b[0] - a[0], b[1] - a[1]
            t = np.clip(((qx - a[0]) * ex + (qy - a[1]) * ey) / (ex * ex + ey * ey), 0, 1)
            d = np.minimum(d, np.hypot(qx - a[0] - ex * t, qy - a[1] - ey * t) - (wa + (wb - wa) * t))
        return d

    for state in ('ep', 'repedt', 'torott'):
        d = d0 + (f2 - .5) * (.05 if state == 'ep' else .08)
        t = np.clip(1 + d / .17, 0, 1)
        h = -.15 * (1 - np.sqrt(np.clip(1 - t * t, 0, 1))) + .035 * (f1 - .5) + .012 * (f2 - .5)
        base = {'ep': '#247e98', 'repedt': '#3389a2', 'torott': '#1b5470'}[state]
        col = np.broadcast_to(rgb(base), x.shape + (3,)).copy()
        col *= (1 + .20 * (f1 - .5) + .05 * (f2 - .5))[..., None]
        col = mix(col, rgb('#1b6a86'), ss(.40, .75, fbm(u, v, 4, 4, 651, 3)) * .40)          # deeper, clearer spots
        # feathers and bubbles inside the ice
        vein = 1 - np.abs(fbm(u + .05 * f1, v, 8, 8, 661, 4) - .5) * 26
        col = mix(col, rgb('#8ec3cc'), ss(.35, 1, vein) * .16)
        rng = np.random.default_rng(66)
        for _ in range(14):
            a, r, s = rng.uniform(0, tau), 1.25 * math.sqrt(rng.random()), rng.uniform(.018, .045)
            q = np.hypot(x - r * math.cos(a), y - r * math.sin(a))
            col = mix(col, rgb('#a9d6dc'), (1 - ss(px, 2.5 * px, np.abs(q - s))) * .32)
        # light in the edge, snow blown against it
        q = x * .82 + y * .57 + .05 * (f1 - .5)
        for a, b, k in ((-.62, .17, .30), (-.26, .06, .24), (.78, .10, .18)):       # glints of a cartoon
            along = ss(1.25, .7, np.abs(-x * .57 + y * .82 + .15 * np.sign(a)))
            col = mix(col, rgb('#a3d6e0'), (1 - ss(b - .03, b + .03, np.abs(q - a))) * along * (k if state != 'torott' else k * .4))
        col = mix(col, rgb('#86c8d6'), ss(-.20, -.02, d) * .55)
        near = np.minimum.reduce([np.hypot(x - a, y - b) - r + (f2 - .5) * .5 for a, b, r in ((-1.16, -.42, .32), (1.04, .62, .34), (.30, -1.26, .26), (-.62, 1.04, .22))])
        dust = (1 - ss(-.10, .10, near)) * (.46 if state != 'torott' else .30)
        col = mix(col, rgb('#c3e0e7'), dust * (.8 + .4 * (f3 - .5)))
        h += dust * .06
        emit = np.zeros_like(col)
        if state == 'repedt':
            segs = [(HIT, inner[i], .050, .040) for i in range(7)] + [(inner[i], outer[i][0], .042, .022) for i in (0, 2, 3, 4, 6)]
            segs += [(inner[1], inner[1] + (outer[1][0] - inner[1]) * .55, .036, 0), (inner[5], inner[5] + (outer[5][0] - inner[5]) * .6, .036, 0)]
            segs += [(inner[a], inner[b], .030, .022) for a, b in ((0, 1), (2, 3), (4, 5))]
            for i, (k, turn) in enumerate(((.45, .7), (.55, -.8), (.4, .75), (.5, -.7), (.5, .8))):
                r = (0, 2, 3, 4, 6)[i]
                p = inner[r].lerp(outer[r][0], k)
                e = outer[r][0] - inner[r]
                q = Vector((e.x * math.cos(turn) - e.y * math.sin(turn), e.x * math.sin(turn) + e.y * math.cos(turn))).normalized() * .42
                segs.append((p, p + q, .026, 0))
            c_ = lines(segs)
            col = mix(col, rgb('#a7d3da'), (1 - ss(.0, .34, c_ + (f2 - .5) * .22)) * .50)     # bruised white around the lines
            col = mix(col, rgb('#eef9fb'), 1 - ss(.028, .060, c_))
            col = mix(col, rgb('#123a50'), 1 - ss(-px, px * 1.5, c_ + .004))
            h -= .07 * (1 - ss(-.02, .03, c_))
        elif state == 'torott':
            net = lines([(HIT, inner[i], .050, .050) for i in range(7)] + [(inner[i], outer[i][0], .050, .062) for i in range(7)]
                        + [(inner[i], inner[(i + 1) % 7], .045, .045) for i in range(7)], .8)
            net = net + (f2 - .5) * .10
            for k, poly in enumerate(shards()):        # every piece has its own shade
                inside = 1 - ss(-px, px, polygon(x, y, [tuple(p) for p in poly]))
                col *= (1 + inside * (-.16, .10, -.04, .13, -.12, .05, -.08, .15, -.02, -.15)[k])[..., None]
            fine = lines([(inner[i].lerp(outer[i][0], .3), hex_corner((8 - i) % 6, 1.2), .014, .0) for i in range(7)], 1.4)
            col = mix(col, rgb('#8ec6d2'), (1 - ss(0, .03, fine)) * .6)
            col = mix(col, rgb('#a5dbe4'), (1 - ss(.02, .085, net)) * .75)
            g = 1 - ss(-.012, .012, net)
            col = mix(col, rgb('#000000'), g)
            hot = (1 - ss(-.055, -.012, net))[..., None]
            emit = g[..., None] * (rgb(CRACK_GLOW[0]) * (1 - hot) + rgb(CRACK_GLOW[1]) * hot)
            emit += ((1 - ss(.0, .20, net)) * (1 - g) * .30)[..., None] * rgb(CRACK_GLOW[0])
            h -= .10 * (1 - ss(-.03, .035, net))
        save_png('tile_' + state, col)
        save_png('tile_e_' + state, emit)
        np.save(os.path.join(TMP, 'tile_h_' + state + '.npy'), h[::4, ::4])


CRACK_GLOW = ('#2fd2f2', '#e4fdff')


def paint_strips(atlas):
    """Sides (three faces next to each other), underside, walls of the gaps. Light painted in."""
    w, hh = 336, 72
    u, v = np.meshgrid((np.arange(w, dtype=np.float32) + .5) / w, (np.arange(hh, dtype=np.float32) + .5) / hh)
    f, g = fbm(u, v, 24, 5, 701, 4), fbm(u, v * .3, 40, 1, 711, 3)
    face = np.array([1.08, .70, .88], np.float32)[np.minimum((u * 3).astype(int), 2)]
    edge = np.abs((u * 3 + .5) % 1 - .5) / 3 * w                       # pixels to the nearest corner
    body = mix(np.broadcast_to(rgb('#3f97b1'), u.shape + (3,)), rgb('#1c5f7e'), ss(.10, .80, v + .25 * (g - .5)))
    body = mix(body, rgb('#46a9c2'), ss(.80, .97, v + .10 * (g - .5)) * .7)
    body = mix(body, rgb('#9ed0d8'), ss(.55, .75, g) * .35 * (1 - v))
    body = mix(body, rgb('#b4dbe3'), (1 - ss(.04, .15, v + .2 * (f - .5))) * .85)
    body *= (face * (.85 + .3 * f))[..., None]
    body = mix(body, rgb('#9bcdd6'), (1 - ss(.6, 2.4, edge)) * .45)
    rng = np.random.default_rng(72)
    px, py = u * w, v * hh
    cr = np.full(u.shape, 99.0, np.float32)
    for x0 in (20, 78, 130, 187, 246, 300):
        p = (x0, -2)
        for _ in range(5):
            q = (p[0] + rng.uniform(-13, 13), p[1] + rng.uniform(10, 17))
            cr = np.minimum(cr, segment(px, py, p, q))
            p = q
    for state in ('ep', 'repedt', 'torott'):
        s = body.copy()
        if state == 'repedt':
            s = mix(mix(s, rgb('#dff2f5'), (1 - ss(1.5, 3.6, cr)) * .8), rgb('#0e3145'), 1 - ss(.7, 1.6, cr))
        elif state == 'torott':
            s = s * .8
            s = mix(mix(s, rgb(CRACK_GLOW[0]), (1 - ss(1.5, 7, cr)) * .7), rgb(CRACK_GLOW[1]), 1 - ss(.8, 2.2, cr))
        x0, y0 = STRIP[state]
        atlas[y0:y0 + hh, x0:x0 + w] = s
        atlas[y0 - 4:y0, x0:x0 + w] = s[0]
        atlas[y0 + hh:y0 + hh + 4, x0:x0 + w] = s[-1]
    x0, y0 = STRIP['under']
    s = mix(np.broadcast_to(rgb('#174a60'), u.shape + (3,)), rgb('#3f8aa0'), ss(.45, .7, f)) * (.75 + .5 * g)[..., None]
    atlas[y0 - 4:y0 + hh + 4, x0:x0 + w] = np.pad(s, ((4, 4), (0, 0), (0, 0)), 'edge')
    x0, y0 = STRIP['gap']
    s = mix(np.broadcast_to(rgb('#8fd0dc'), u.shape + (3,)), rgb(CRACK_GLOW[0]), ss(.05, .5, v))
    s = mix(s, rgb(CRACK_GLOW[1]), ss(.5, 1, v))
    atlas[y0 - 4:y0 + hh + 4, x0:x0 + w] = np.pad(s, ((4, 4), (0, 0), (0, 0)), 'edge')
    atlas[424:500, 684:760] = rgb(CRACK_GLOW[1]) * .5 + rgb(CRACK_GLOW[0]) * .5


def render_tile_tops():
    """Tops of the three states, straight from above under an even cold sky."""
    global T
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    T = Matrix()
    for k, state in enumerate(('ep', 'repedt', 'torott')):
        h = np.load(os.path.join(TMP, f'tile_h_{state}.npy'))
        n = h.shape[0]
        c = (np.arange(n) + .5) / n * TSPAN - TSPAN / 2
        x, y = np.meshgrid(c, -c)
        V = np.stack([x + (k - 1) * TSPAN, y, h], -1).reshape(-1, 3)
        i, j = np.meshgrid(np.arange(n - 1), np.arange(n - 1))
        a = (j * n + i).ravel()
        m = textured('tile_' + state, 'tile_' + state, rough=.38)
        nt = m.node_tree
        ti = nt.nodes.new('ShaderNodeTexImage')
        ti.image = bpy.data.images.load(os.path.join(TMP, f'tile_e_{state}.png'))
        nt.links.new(ti.outputs[0], nt.nodes['Principled BSDF'].inputs['Emission Color'])
        nt.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1
        obj('top', V.tolist(), np.stack([a, a + n, a + n + 1, a + 1], -1).tolist(), m, uv=np.stack([(x + TSPAN / 2) / TSPAN, (y + TSPAN / 2) / TSPAN], -1).reshape(-1, 2))
    l = bpy.data.lights.new('l', 'SUN')
    l.energy, l.angle, l.color = 1.1, .5, (1, .97, .92)
    o = bpy.data.objects.new('l', l)
    o.rotation_euler = Vector((7, 7, -12)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = rgba('#e6f4ff')
    w.node_tree.nodes['Background'].inputs[1].default_value = .72
    setup(TPX * 3, TPX, 128, 100)
    camera(ortho=TSPAN * 3)
    render('tiles.exr')


def tile_mesh(state):
    """Flat lists P, UV, I of one state."""
    k = ('ep', 'repedt', 'torott').index(state)
    P, UV, I = [], [], []

    def top_uv(x, y):
        return ((k + .5 + x / TSPAN) * TPX / TW, (.5 - y / TSPAN) * TPX / TH)

    def strip_uv(name, u, v):
        x0, y0 = STRIP[name]
        return ((x0 + 2 + u * 332) / TW, (y0 + 1 + v * 70) / TH)

    def face(pts, uv):
        o = len(P)
        P.extend(Vector(p) for p in pts)
        UV.extend(uv)
        for i in range(1, len(pts) - 1):
            I.extend((o, o + i, o + i + 1))

    rng = np.random.default_rng(5)
    # outline with chopped corners, counter-clockwise from above
    ring = []
    for i in range(6):
        a, b, c = hex_corner(i + 1), hex_corner(i), hex_corner(i - 1)
        ring += [b.lerp(c, .11), b.lerp(a, .11)]
    ring = ring[::-1]
    m = len(ring)
    jit = rng.uniform(.982, 1.0, m)
    z_low = rng.uniform(-.74, -.60, m)
    r_low = rng.uniform(.93, .985, m)

    def sides(z0, s0, name):
        """Side band and lumpy underside below height z0."""
        for i in range(m):
            j = (i + 1) % m
            short = (ring[i] - ring[j]).length < .5
            f = (i // 2) % 3
            u0, u1 = (f / 3 + .14, f / 3 + .18) if short else (f / 3 + .05, f / 3 + .32)
            p, q = ring[i] * jit[i], ring[j] * jit[j]
            face([(*(p * s0), z0), (*(p * r_low[i]), z_low[i]), (*(q * r_low[j]), z_low[j]), (*(q * s0), z0)],
                 [strip_uv(name, u0, 0), strip_uv(name, u0, .92), strip_uv(name, u1, .92), strip_uv(name, u1, 0)])
        c0 = (.05, .1, -.84)
        low = [(*(ring[i] * jit[i] * r_low[i] * .55), z_low[i] - .05 - .10 * (i % 3 == 0)) for i in range(m)]
        uu = lambda p: strip_uv('under', .5 + p[0] / 3.6, .5 + p[1] / 3.6)
        for i in range(m):
            j = (i + 1) % m
            a, b = (*(ring[i] * jit[i] * r_low[i]), z_low[i]), (*(ring[j] * jit[j] * r_low[j]), z_low[j])
            face([a, low[i], low[j], b], [uu(q) for q in (a, low[i], low[j], b)])
            face([low[i], c0, low[j]], [uu(q) for q in (low[i], c0, low[j])])
        for x, y, r, l in ((-.7, .35, .16, .30), (.55, .75, .13, .22), (.85, -.35, .17, .34), (-.35, -.75, .15, .28)):      # stubs of icicles
            z = -.72
            c3 = [(x + r * math.cos(tau * i / 4), y + r * math.sin(tau * i / 4), z) for i in range(4)]
            for i in range(4):
                face([c3[i], (x, y, z - l), c3[(i + 1) % 4]], [strip_uv('under', .1, .2), strip_uv('under', .15, .9), strip_uv('under', .2, .2)])

    if state != 'torott':
        inn = [p * j * .905 for p, j in zip(ring, jit)]
        face([(*p, 0) for p in inn], [top_uv(*p) for p in inn])
        for i in range(m):
            j = (i + 1) % m
            p, q = ring[i] * jit[i], ring[j] * jit[j]
            face([(*inn[i], 0), (*p, -.13), (*q, -.13), (*inn[j], 0)], [top_uv(*inn[i]), top_uv(*p * .985), top_uv(*q * .985), top_uv(*inn[j])])
        sides(-.13, 1.0, state)
    else:
        for n, poly in enumerate(shards()):
            c = sum(poly, Vector((0, 0))) / len(poly)
            edge = [min(((p - hex_corner(i)).dot(Vector((hex_corner(i).y - hex_corner(i + 1).y, hex_corner(i + 1).x - hex_corner(i).x)).normalized()) for i in range(6)), key=abs) for p in poly]
            tip = Vector(rng.uniform(-.055, .055, 2))
            dz = -.02 if n < 3 else rng.uniform(-.07, .02)
            if n < 3:
                dz -= .05
            pts = []
            for i, p in enumerate(poly):        # pull every outline in by half a gap
                e0, e1 = (p - poly[i - 1]).normalized(), (poly[(i + 1) % len(poly)] - p).normalized()
                on0 = abs(edge[i]) < 1e-3 and abs(edge[i - 1]) < 1e-3
                on1 = abs(edge[i]) < 1e-3 and abs(edge[(i + 1) % len(poly)]) < 1e-3
                w0, w1 = .012 if on0 else .055, .012 if on1 else .055
                n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x))
                det = n0.x * n1.y - n0.y * n1.x
                a0, a1 = n0.dot(p) + w0, n1.dot(p) + w1
                pts.append(Vector(((a0 * n1.y - n0.y * a1) / det, (n0.x * a1 - a0 * n1.x) / det)) if abs(det) > .15 else p + (n0 * w0 + n1 * w1) / 2)
            top = [(p.x, p.y, min(.0, dz + (p - c).dot(tip))) for p in pts]
            face(top, [top_uv(*p) for p in pts])
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                rim = abs(edge[i]) < 1e-3 and abs(edge[j]) < 1e-3
                a, b = top[i], top[j]
                s = rng.uniform(0, .6)
                name, zb, v1 = ('torott', -.36, .5) if rim else ('gap', -.36, 1)
                face([a, (a[0], a[1], zb), (b[0], b[1], zb), b], [strip_uv(name, s, .0), strip_uv(name, s, v1), strip_uv(name, s + .3, v1), strip_uv(name, s + .3, 0)])
        cap = [hex_corner(i, TILE_R * .95) for i in range(6)][::-1]
        face([(*p, -.35) for p in cap], [(GLOW_AT[0] / TW, GLOW_AT[1] / TH)] * 6)
        sides(-.34, .975, 'torott')
    return P, UV, I


def stage_tile():
    paint_tile()
    render_tile_tops()
    stage_tileglb()


def stage_tileglb():
    atlas = np.zeros((TH, TW, 3), np.float32) + rgb('#2a5f74')
    atlas[:TPX, :TPX * 3] = tone(load(os.path.join(TMP, 'tiles.exr')))
    atlas[TPX:TPX + 4, :TPX * 3] = atlas[TPX - 1, :TPX * 3]
    paint_strips(atlas)
    save_png('tile_atlas', atlas)
    nodes = []
    for state in ('ep', 'repedt', 'torott'):
        P, UV, I = tile_mesh(state)
        nodes.append(dict(name=state, P=P, UV=UV, I=I, mat=0))
    write_glb(OUT_TILE, nodes, [save_jpeg('jeg', atlas, 88)], [('jeg', 0, False)], ['jegtabla'], wrap=33071)

# ------------------------------------------------------------------ verification


def read_glb(path):
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    return d, json.loads(d[20:20 + n]), d[28 + n:]


def jpeg_size(b):
    i = 2
    while True:
        k, l = b[i + 1], struct.unpack('>H', b[i + 2:i + 4])[0]
        if 0xC0 <= k <= 0xC3:
            return struct.unpack('>HH', b[i + 5:i + 9])[::-1]
        i += 2 + l


def stage_numbers():
    """Every number of the contract, read back from the files."""
    def ok(name, value, good):
        print(f"{'ok  ' if good else 'FAIL'} {name}: {value}")

    for path, size, tris in ((OUT, 4 << 20, 45000), (OUT_TILE, 200 << 10, None)):
        d, g, blob = read_glb(path)
        print('--', os.path.basename(path))
        ok('bytes', len(d), len(d) < size)
        tri = {m['name']: sum(g['accessors'][p['indices']]['count'] // 3 for p in m['primitives']) for m in g['meshes']}
        if tris:
            ok('triangles', (sum(tri.values()), tri), sum(tri.values()) <= tris)
            ok('meshes', len(g['meshes']), len(g['meshes']) <= 12)
        else:
            ok('triangles', tri, max(tri.values()) <= 250)
            ok('names, siblings, shared origin', [(n['name'], n.get('translation')) for n in g['nodes']],
               [n['name'] for n in g['nodes']] == ['ep', 'repedt', 'torott'] and not any('translation' in n or 'rotation' in n or 'children' in n for n in g['nodes']))
        ok('unlit', [m['name'] for m in g['materials']], all('KHR_materials_unlit' in m['extensions'] for m in g['materials']))
        ok('alpha materials', sum(m.get('alphaMode', 'OPAQUE') != 'OPAQUE' for m in g['materials']), True)
        ok('no animations, cameras, lights, skins', '', not any(k in g for k in ('animations', 'cameras', 'skins')) and g['extensionsUsed'] == ['KHR_materials_unlit'])
        im = [(i['mimeType'], jpeg_size(blob[(v := g['bufferViews'][i['bufferView']])['byteOffset']:][:v['byteLength']]), g['bufferViews'][i['bufferView']]['byteLength']) for i in g['images']]
        ok('textures', im, len(im) <= 2 and all(max(s) <= 2048 and t == 'image/jpeg' for t, s, _ in im))
        for m, n in zip(g['meshes'], g['nodes']):
            a = g['accessors'][m['primitives'][0]['attributes']['POSITION']]
            v = g['bufferViews'][a['bufferView']]
            p = np.frombuffer(blob, np.float32, a['count'] * 3, v['byteOffset']).reshape(-1, 3).astype(float)
            q = n.get('rotation')
            if q:
                c, s = 1 - 2 * q[0] ** 2, 2 * q[0] * q[3]
                p = p @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]])
            p = p + np.array(n.get('translation', (0, 0, 0)))
            u = g['accessors'][m['primitives'][0]['attributes']['TEXCOORD_0']]
            uv = np.frombuffer(blob, np.float32, u['count'] * 2, g['bufferViews'][u['bufferView']]['byteOffset'])
            r = np.hypot(p[:, 0], p[:, 2])
            print('    ', m['name'], 'min', p.min(0).round(2), 'max', p.max(0).round(2), 'r', r.min().round(2), r.max().round(3), 'uv', uv.min().round(3), uv.max().round(3))
            if tris and n['name'] != 'goo':
                idx = np.frombuffer(blob, np.uint16 if g['accessors'][m['primitives'][0]['indices']]['componentType'] == 5123 else np.uint32,
                                    g['accessors'][m['primitives'][0]['indices']]['count'], g['bufferViews'][g['accessors'][m['primitives'][0]['indices']]['bufferView']]['byteOffset']).reshape(-1, 3)
                t = p[idx][:, :, [0, 2]]      # smallest distance of any triangle to the axis, seen from above
                near = np.full(len(t), 1e9)
                for i in range(3):
                    a_, e = t[:, i], t[:, (i + 1) % 3] - t[:, i]
                    k = np.clip(-(a_ * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), 0, 1)
                    near = np.minimum(near, np.hypot(*(a_ + e * k[:, None]).T))
                ok('     open radius', near.min().round(3), near.min() >= CLEAR)


def tile_centres():
    return [(HEX_R * math.sqrt(3) * (q + r / 2), HEX_R * 1.5 * r) for q in range(-3, 4) for r in range(-3, 4) if abs(q + r) <= 3]


def shot(name, w, h, states=None, actors=True, pull=1.0, moved=False, turn=False):
    """Both files in a clean scene, seen by the camera of the game."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    bpy.ops.import_scene.gltf(filepath=OUT)
    bpy.ops.import_scene.gltf(filepath=OUT_TILE)
    if moved:
        for o in bpy.data.objects:
            if o.name.startswith('spin_'):
                o.rotation_mode = 'QUATERNION'
                o.rotation_quaternion = o.rotation_quaternion @ Matrix.Rotation(.9, 4, 'Z').to_quaternion()
            if o.name.startswith('bob_'):
                o.location.z += .18
    src = {k: bpy.data.objects[k] for k in ('ep', 'repedt', 'torott')}
    rng = np.random.default_rng(4)
    for i, (x, z) in enumerate(tile_centres()):
        s = (states or MIXED)[i]
        if s != '-':
            o = src[{'e': 'ep', 'r': 'repedt', 't': 'torott'}[s]].copy()
            o.location = (x, -z, 0)
            if turn:
                o.rotation_mode = 'XYZ'
                o.rotation_euler[2] = int(rng.integers(0, 6)) * pi / 3
            bpy.context.scene.collection.objects.link(o)
    for o in src.values():
        o.hide_render = True
    sc = setup(w, h, 24, 100)
    sc.cycles.use_denoising = False
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.color_depth = '8'
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 0, 1, 1)      # any hole would be shocking pink
    if actors:
        stand_ins(sc)
    camera(vfov=38, pull=pull)
    render(name)


#        rows r = -3 .. 3 are mixed up on purpose; '-' has fallen already
MIXED = 'eere' 'eetee' 'reee-e' 'eeteree' 'e-eere' 'etere' 'ertt'


def stand_ins(sc):
    for i, c in enumerate(('#ff4d4d', '#3d9bff', '#ffd23d', '#4ddb6a', '#c86bff', '#ff8f2e')):
        x, y = ((-5.4, 3.6), (0.2, 5.4), (5.6, 2.4), (-6.6, -2.0), (1.2, -1.6), (4.4, -5.6))[i]
        m = mat(f'actor{i}', c, .5, grime=0, frost=0)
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
        t.inputs[0].default_value = (.27, .27, .27, 1)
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


def stage_look():
    shot('check_1366.png', 1366, 768)


def stage_check():
    stage_numbers()
    shot('check_1366.png', 1366, 768)
    shot('check_moved.png', 1366, 768, moved=True, turn=True)
    shot('check_fallen.png', 1366, 768, states='-' * 37, actors=False)
    shot('check_4x3.png', 1024, 768, pull=1.125)
    shot('check_16x10.png', 1280, 800)


if __name__ == '__main__':
    for s in sys.argv[1:] or ['paint', 'env', 'pos', 'envpost', 'goo', 'movers', 'export', 'tile', 'check']:
        print('==', s, flush=True)
        globals()['stage_' + s]()
