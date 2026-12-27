"""Selejtes kísérletek - a négy minijáték kellékei (public/models/minijatek/*.glb) teljes egészében kódból.

    .venv-blender/bin/python art/minijatek_kellekek.py [név ...]      (név nélkül mindet elkészíti)

A formázó eszközök (távolságmezős "gyurma", cső, vetítés) az alanyokéival közösek: art/characters.py.
Minden szín a COLOR_0-ban van, beégetett környezeti árnyékkal; az anyag színe ezt szorozza. A motor által
színezett anyagok (mag, feny, szin) COLOR_0-ja ezért csak szürke árnyék.

Koordináták (Blender): X = jobbra, -Y = előre, Z = fel. Exportnál +Y fel, +Z előre.
"""
import json
import math
import os
import struct
import sys

import bpy
import bmesh  # csak a bpy után tölthető be
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from characters import UP, V3, Creature, circle, frame, grid_faces, hexc, norm, place, rot, smooth, tube  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'models', 'minijatek')
TAU = 2 * math.pi
CAMDIR = norm(V3(0, -21, 25))  # innen néz a játék kamerája

# név: (érdesség, fémesség, alapszín, izzás)
MATS = {
    'festek': (.42, 0, None, 0),      # festett, gumi, plüss
    'fenyes': (.13, 0, None, 0),      # üveg, zselé, szem
    'fem': (.3, .7, None, 0),
    'mag': (.16, 0, '#35e010', .3),  # reaktormag: a motor átszínezi
    'feny': (.3, 0, None, 0),         # fehér: a motor a játékos színére festi
    'szin': (.42, 0, None, 0),        # fehér: a motor a gazda színére festi
    'zold_feny': (.35, 0, '#86dc2c', .12),
    'izzas': (.3, 0, '#00dcc8', .36),
}


def c(h, k=1.):
    """Kicsit telítettebb a tiszta színnél: a játék ACES tónusleképezése mosná ki."""
    return hexc(h) ** 1.22 * k


CREAM, WHITE, NAVY, INK = c('#f7e9cb'), c('#fffaf0'), c('#2b4150'), c('#1c1424')
STEEL, BRASS, PINK, MINT, WOOD = c('#c3cfd4'), c('#e0aa45'), c('#ff6f91'), c('#9fe3cb'), c('#c08048')
GREY = V3(1, 1, 1)


# ---------------------------------------------------------------- hálóelemek: (V, F, N)
def normals(V, F):
    N = np.zeros_like(V)
    for f in F:
        P = V[list(f)]
        N[list(f)] += np.cross(P, np.roll(P, -1, 0)).sum(0)
    return norm(N)


def join(*parts):
    k, Vs, Fs, Ns = 0, [], [], []
    for V, F, N in parts:
        Vs.append(V); Ns.append(N)
        Fs += [tuple(i + k for i in f) for f in F]
        k += len(V)
    return np.concatenate(Vs), Fs, np.concatenate(Ns)


def loft(lines, outline, closed=True):
    """Egymásra rakott körvonalak: outline(méret) -> n x 2 pont, CCW. Minden (méret, z) töröttvonal külön sima
    darab, köztük éles él; a None méret a közép egyetlen csúcsa."""
    Vs, Fs, k = [], [], 0
    for line in lines:
        prev = None
        for p, z in line:
            if p is None:
                row = [k]
                Vs.append(V3(0, 0, z)[None])
            else:
                o = outline(p)
                row = list(range(k, k + len(o)))
                Vs.append(np.c_[o, np.full(len(o), z)])
            k += len(row)
            if prev:
                n = max(len(prev), len(row))
                for i in range(n if closed else n - 1):
                    j = (i + 1) % n
                    a = (prev[i % len(prev)], prev[j % len(prev)], row[j % len(row)], row[i % len(row)])
                    Fs.append(tuple(dict.fromkeys(a)))
            prev = row
    V = np.concatenate(Vs)
    return V, Fs, normals(V, Fs)


def lathe(lines, seg=14, a0=0., a1=None, mod=None):
    """Forgástest a Z tengely körül, (sugár, z) lentről fel. a0..a1: csak egy cikk; mod(szög, sugár): hullámos szél."""
    ang = a0 + np.arange(seg) * TAU / seg if a1 is None else np.linspace(a0, a1, seg + 1)

    def ring(r):
        q = r if mod is None else mod(ang, r)
        return np.stack([np.cos(ang) * q, np.sin(ang) * q], 1)
    return loft([[(p if p else None, z) for p, z in line] for line in lines], ring, a1 is None)


def ball(seg=10, rings=6):
    return lathe([[(math.sin(t) if 0 < i < rings else 0, -math.cos(t)) for i, t in enumerate(np.linspace(0, math.pi, rings + 1))]], seg)


def dome(seg=8, rings=2, h=1.):
    return lathe([[(math.cos(t) if i < rings else 0, h * math.sin(t)) for i, t in enumerate(np.linspace(0, math.pi / 2, rings + 1))]], seg)


def rrect(hw, hd, r, n=4):
    """Lekerekített téglalap körvonala befelé tolva: outline(behúzás)."""
    a = np.linspace(0, math.pi / 2, n)

    def f(inset):
        q = max(r - inset, .01)
        x, y = hw - inset - q, hd - inset - q
        return np.concatenate([np.stack([sx * x + q * np.cos(a + o), sy * y + q * np.sin(a + o)], 1)
                               for sx, sy, o in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5))])
    return f


def rbox(w, d, h, r, seg=1):
    """Lekerekített élű téglatest az origó körül."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = (v.co.x * w, v.co.y * d, v.co.z * h)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES')
    bm.verts.index_update()
    V, F = np.array([v.co for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return V, F, normals(V, F)


def inset(P, d):
    e = norm(np.roll(P, -1, 0) - P)
    n = np.stack([e[:, 1], -e[:, 0]], 1)
    m = np.roll(n, 1, 0)
    return P - (n + m) / np.maximum(1 + (n * m).sum(1), .35)[:, None] * d


def prism(P, z0, z1, ch=0.):
    """Kihúzott síkidom (CCW), letört felső éllel; az alja nyitott."""
    P = np.asarray(P, float)
    n = len(P)
    top = inset(P, ch) if ch else P
    out = [(np.c_[top, np.full(n, z1)], [tuple(range(n))], np.tile(UP, (n, 1)))]
    rows = [(P, z0), (P, z1 - ch), (top, z1)] if ch else [(P, z0), (P, z1)]
    for i in range(n):
        j = (i + 1) % n
        V = np.concatenate([[[*p[i], z], [*p[j], z]] for p, z in rows])
        F = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(rows) - 1)]
        out.append((V, F, normals(V, F)))
    return join(*out)


def patch(outline, dome_h=.0, rings=2):
    """Kerekded lapos folt, a közepén kicsit kidomborodik (helyi Z = kifelé)."""
    o = np.asarray(outline, float)
    m = o.mean(0)
    k = np.linspace(1, 0, rings + 1)
    return loft([[(i if f else None, dome_h * math.sqrt(1 - f * f)) for i, f in enumerate(k)]], lambda i: m + (o - m) * k[i]) \
        if np.allclose(m, 0, atol=1e-6) else place(patch(o - m, dome_h, rings), (*m, 0))


def eyeball(at, r, gaze, iris, seg=12, pupil=.44, ring=.78, back=1.9, white=WHITE, lid=None, tilt=0., lidcol=None, up=UP):
    """[(háló, szín)]: éles írisz, csillanás, opcionális szemhéj (0 = nyitva, 1 = csukva)."""
    R = frame(gaze, up)
    s = lambda *a: [(math.sin(x) if x else 0, math.cos(x)) for x in a]
    out = []
    for a, col in ((s(back, 1.35, ring + .11), white), (s(ring + .11, ring), iris * .2), (s(ring, pupil), iris), (s(pupil, 0), INK * .5)):
        V, F, _ = lathe([a], seg)
        out.append((place((V, F, norm(V)), at, R, r), col))
    for d, q in ((V3(-.36, .42, 1), .24), (V3(.34, -.26, 1), .11)):
        out.append((place((np.c_[circle(q, 7), np.full(7, 1.01)], [tuple(range(7))], np.tile(UP, (7, 1))), at, frame(R @ norm(d)), r), GREY))
    if lid is not None:
        b = math.radians(136 - 60 * lid)
        q = math.radians(tilt)
        u = R[:, 1] * math.cos(q) + R[:, 0] * math.sin(q)
        L = frame(R[:, 2] * math.cos(b) + u * math.sin(b), R[:, 2])
        out.append((place(lathe([[(math.sin(a) * k if a else 0, math.cos(a) * k) for a, k in ((1.5, 1.0), (1.52, 1.12), (.9, 1.12), (0, 1.12))]], seg), at, L, r), lidcol))
    return out


def sector(r0, r1, a0, a1, z, n=6):
    a = np.radians(np.linspace(a0, a1, n + 1))
    V = np.concatenate([np.c_[np.cos(a) * r, np.sin(a) * r, np.full(n + 1, z)] for r in (r1, r0)])
    F = [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)]
    return V, F, np.tile(UP, (len(V), 1))


def bezier(*p, n=10):
    """Sima görbe a megadott pontokon át (Catmull-Rom)."""
    P = np.asarray([2 * np.subtract(p[0], 0) - np.asarray(p[1], float), *p, 2 * np.asarray(p[-1], float) - p[-2]], float)
    out = []
    for u in np.linspace(0, len(p) - 1, n):
        i = min(int(u), len(p) - 2)
        t = u - i
        a, b, cc, d = P[i:i + 4]
        out.append(.5 * (2 * b + (cc - a) * t + (2 * a - 5 * b + 4 * cc - d) * t * t + (3 * b - 3 * cc + d - a) * t ** 3))
    return np.array(out)


def clay(color=WHITE):
    ch = Creature('#ffffff')
    ch.main = np.asarray(color, float)
    ch.dark = ch.main * .4
    return ch


# ---------------------------------------------------------------- a kellék
class Prop:
    def __init__(self, name, double=False):
        self.name, self.double = name, double
        self.nodes = {name: (np.zeros(3), np.eye(3), True)}  # hely, forgatás, vet-e árnyékot a többire
        self.empties, self.parts = {}, []

    def node(self, name, at=(0, 0, 0), R=None, shade=True):
        self.nodes[name] = (np.asarray(at, float), np.eye(3) if R is None else R, shade)
        return name

    def add(self, part, color, mat='festek', node=None):
        V, F, N = part
        C = color(V) if callable(color) else color
        self.parts.append((V, F, N, np.broadcast_to(np.asarray(C, float), (len(V), 3)), mat, node or self.name))

    def shrink(self, first, k, z=.045):
        """A first. részlet utániakat a tányér közepe felé kicsinyíti, hogy a búra alá férjenek."""
        for i, q in enumerate(self.parts[first:], first):
            self.parts[i] = ((q[0] - (0, 0, z)) * k + (0, 0, z), *q[1:])

    def adds(self, parts, mat='fenyes', node=None):
        for p, col in parts:
            self.add(p, col, mat, node)

    def clay(self, ch, tris, at=(0, 0, 0), R=None, s=1., mat='festek', node=None, h=.036, extra='fenyes'):
        """A gyurma felszíne és a rá vetített részletei, a helyére méretezve."""
        V, F, N = ch.surface(tris, h)
        for v, f, n, col, m, _ in [[V, F, N, ch.colors(V), None, None]] + ch.parts:
            self.add(place((v, f, n), at, R, s), col, mat if m is None else ('festek' if m == 0 else extra), node)

    def shade(self, V, N, F, C, reach, ground, low, grad):
        bvh = BVHTree.FromPolygons([Vector(v) for v in V], F)
        i = np.arange(36) + .5
        r, ph = np.sqrt(i / 36), i * 2.39996
        dirs = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
        ao = np.zeros(len(V))
        for j, (v, n) in enumerate(zip(V, N)):
            o = Vector(v + n * reach * .02)
            for d in dirs @ frame(n).T:
                hit = bvh.ray_cast(o, Vector(d), reach)
                if hit[0] is not None:
                    ao[j] += 1 - (hit[3] / reach) ** 1.5 * .8
                elif ground and d[2] < -.15:
                    ao[j] += .45 * max(0., 1 + v[2] / d[2] / (reach * 2))
        ao = np.clip((1 - ao / 36) * 1.1, 0, 1)[:, None]
        z = (V[:, 2:] - V[:, 2].min()) / max(np.ptp(V[:, 2]), 1e-6)
        return np.clip(C ** (1 + .4 * (1 - ao)) * (low + (1 - low) * ao) * (1 - grad * (1 - z)), 0, 1)

    def save(self, reach=.5, ground=True, low=.32, grad=.12):
        P = self.parts
        V, N, C = (np.concatenate([p[i] for p in P]) for i in (0, 2, 3))
        F, solid, k, own = [], [], 0, []
        for v, f, *_, mat, node in P:
            q = [tuple(int(i) + k for i in t) for t in f]
            F.append(q)
            if self.nodes[node][2]:
                solid += q
            own.append((k, k + len(v)))
            k += len(v)
        C = self.shade(V, N, solid, C, reach, ground, low, grad)
        used = list(dict.fromkeys(p[4] for p in P))
        mats = {m: material(m, self.double) for m in used}
        objs = {}
        for name, (at, R, _) in self.nodes.items():
            idx = [i for i, p in enumerate(P) if p[5] == name]
            ob = bpy.data.objects.new(name, self.mesh(name, [own[i] for i in idx], [F[i] for i in idx], [P[i][4] for i in idx], V, N, C, at, R, mats) if idx else None)
            bpy.context.scene.collection.objects.link(ob)
            ob.matrix_world = Matrix.Translation(at) @ Matrix(R.tolist()).to_4x4()
            objs[name] = ob
        for name, (at, R) in self.empties.items():
            objs[name] = ob = bpy.data.objects.new(name, None)
            bpy.context.scene.collection.objects.link(ob)
            ob.matrix_world = Matrix.Translation(at) @ Matrix(R.tolist()).to_4x4()
        for name, ob in objs.items():
            if name != self.name:
                ob.parent = objs[self.name]
        path = os.path.join(OUT, self.name + '.glb')
        os.makedirs(OUT, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_skins=False,
                                  export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False,
                                  export_tangents=False, export_cameras=False, export_lights=False, export_apply=False)
        return check(path)

    def mesh(self, name, spans, faces, matnames, V, N, C, at, R, mats):
        ids = np.concatenate([np.arange(a, b) for a, b in spans])
        back = {int(g): i for i, g in enumerate(ids)}
        me = bpy.data.meshes.new(name)
        me.from_pydata((V[ids] - at) @ R, [], [tuple(back[i] for i in f) for q in faces for f in q])
        slots = list(dict.fromkeys(matnames))
        for m in slots:
            me.materials.append(mats[m])
        me.polygons.foreach_set('material_index', [slots.index(m) for m, q in zip(matnames, faces) for _ in q])
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        col = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        col.data.foreach_set('color', np.c_[C[ids], np.ones(len(ids))].ravel())
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = 0
        me.update()
        me.normals_split_custom_set_from_vertices((N[ids] @ R).tolist())
        return me


def material(name, double):
    rough, metal, base, glow = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    col = (*(hexc(base) if base else GREY), 1)
    p.inputs['Base Color'].default_value = col
    p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = rough, metal
    p.inputs['Emission Color'].default_value = col if glow else (0, 0, 0, 1)
    p.inputs['Emission Strength'].default_value = glow
    m.use_backface_culling = not double
    return m


# ---------------------------------------------------------------- A. Túltöltött reaktor
def reaktor():
    p = Prop('reaktor')
    has = p.node('has', (0, 0, .5))
    prof = lambda a: (1.2 * math.cos(a) ** .8, 1.6 + 1.1 * math.sin(a))
    lat = np.radians([-62, -45, -28, -11, 6, 23, 40, 56, 70])
    # talp: gumiperem, figyelmeztető sávok, zománcozott csésze
    p.add(lathe([[(1.6, 0), (1.7, .05), (1.7, .1)]], 28), NAVY)
    for i in range(14):
        a = TAU * i / 14
        p.add(lathe([[(1.7, .1), (1.7, .24)], [(1.7, .24), (1.56, .32)]], 2, a, a + TAU / 14), c('#f0b63c') if i % 2 else INK)
    p.add(lathe([[(1.56, .32), (1.28, .34)], [(1.28, .34), (1.22, .5), (1.04, .72), (.94, .78)], [(.94, .78), (.86, .74)]], 28), CREAM)
    for i in range(6):
        a = TAU * (i + .5) / 6
        p.add(place(dome(6, 2, .8), (1.42 * math.cos(a), 1.42 * math.sin(a), .32), None, .09), STEEL, 'fem')
    # has: túlfújt üvegpárnák, amelyeket pántok tartanak össze; belül világít a mag
    fr = np.array([0, .15, .38, .62, .85])
    ang = np.concatenate([(i + fr) * TAU / 6 for i in range(6)]) - math.pi / 2 - TAU / 12
    puff = np.tile(np.sin(np.pi * fr) ** .55, 6)
    rows = [np.c_[np.cos(ang) * prof(a)[0] * (.93 + .1 * puff), np.sin(ang) * prof(a)[0] * (.93 + .1 * puff), np.full(30, prof(a)[1])] for a in lat]
    V, F = np.concatenate(rows), grid_faces(len(lat), 30)
    glow = np.concatenate([(.3 + .8 * puff ** 1.4) * (.55 + .45 * smooth(-1.1, .1, a)) for a in lat])
    p.add((V, F, normals(V, F)), np.clip(glow, 0, 1)[:, None] * GREY, 'mag', has)
    for i in range(6):
        t = TAU * i / 6 - math.pi / 2 - TAU / 12
        rows = []
        for a in lat:
            r, z = prof(a)
            for w, k in ((-.09, .0), (-.07, .07), (.07, .07), (.09, .0)):
                q = t + w / max(r, .5)
                rows.append(((r * .95 + k) * math.cos(q), (r * .95 + k) * math.sin(q), z))
        V, F = np.array(rows), grid_faces(len(lat), 4, closed=False)
        p.add((V, F, normals(V, F)), STEEL * .8, 'fem', has)
    on = lambda az, el, up=0.: (V3(math.cos(math.radians(az - 90)) * prof(math.radians(el))[0], math.sin(math.radians(az - 90)) * prof(math.radians(el))[0], prof(math.radians(el))[1]),
                                norm(V3(math.cos(math.radians(az - 90)), math.sin(math.radians(az - 90)), math.tan(math.radians(el * .9)) + up)))
    # arc: két nyomásmérő-szem a vörös tartományban, összeszorított fogak
    for az, el, r, look, brow in ((-23, 33, .37, (.12, -.1), -16), (21, 37, .29, (-.12, -.12), 20)):
        at, n = on(az, el)
        R = frame(n)
        at = at + n * .04
        p.add(place(lathe([[(1.0, -.5), (1.16, .05), (1.16, .22), (1.0, .32)], [(1.0, .32), (.9, .2)]], 15), at, R, r), CREAM, 'festek', has)
        p.add(place(lathe([[(.92, .2), (0, .24)]], 15), at, R, r), WHITE, 'fenyes', has)
        p.add(place(sector(.62, .86, 8, 82, .27, 5), at, R, r), c('#ff3b52'), 'fenyes', has)
        p.add(place(dome(10, 2, .35), at + R @ V3(*look, .2) * r, R, (r * .42, r * .42, r * .3)), INK * .6, 'fenyes', has)
        p.add(place(patch(circle(.13, 6), 0, 1), at + R @ V3(look[0] - .13, look[1] + .16, .34) * r, R, r), GREY, 'fenyes', has)
        p.add(place(rbox(1.5, .34, .3, .12), at + R @ V3(0, 1.3, .1) * r, R @ rot(z=brow), r), INK, 'festek', has)
    at, n = on(0, 6)
    R = frame(n)
    p.add(place(rbox(.92, .4, .2, .09), at + n * .06, R), INK, 'festek', has)
    for i in range(5):
        for s in (-1, 1):
            t = np.array([(-.074, -.074), (.074, -.074), (.074, .074), (-.074, .074)])
            p.add(place(prism(t, 0, .1, .025), at + n * .12 + R @ V3((i - 2) * .16, s * .082, -.02 * abs(i - 2)), R), WHITE, 'fenyes', has)
    for az, el, w, h in ((-46, 20, .1, .34), (-66, 40, .07, .15), (44, 6, .06, .26)):  # csillanás az üvegen
        at, n = on(az, el)
        q = np.stack([circle(1, 8)[:, 0] * w, circle(1, 8)[:, 1] * h], 1)
        p.add(place(patch(q, .03, 1), at + n * .035, frame(n) @ rot(z=-14)), GREY, 'fenyes', has)
    # kupak: szelep és vészlámpa
    p.add(lathe([[(.62, 2.5), (.68, 2.56), (.66, 2.7), (.46, 2.86), (.3, 2.9)], [(.3, 2.9), (.3, 2.98)], [(.3, 2.98), (.22, 2.98)]], 16), CREAM, 'festek', has)
    p.add(lathe([[(.23, 2.96), (.25, 3.12), (.22, 3.28), (.12, 3.38), (0, 3.4)]], 12), GREY, 'mag', has)
    for s in (-1, 1):
        p.add(tube(bezier((s * .5, .1, 2.72), (s * .72, .1, 2.9), (s * .66, .1, 3.14), n=4), [.07, .07, .08, .1], 6), BRASS, 'fem', has)
    # billegő gyűrű súlyokkal
    R = rot(x=9)
    g = p.node('spin_gyuru', (0, 0, 1.3), R, shade=False)
    a = np.arange(28) * TAU / 28
    p.add(place(tube(np.c_[np.cos(a), np.sin(a), a * 0] * 1.57, .055, 5, True), (0, 0, 1.3), R), STEEL, 'fem', g)
    for i in range(3):
        q = TAU * i / 3 + .5
        p.add(place(rbox(.2, .42, .24, .06), R @ V3(1.58 * math.cos(q), 1.58 * math.sin(q), 0) + V3(0, 0, 1.3), R @ rot(z=math.degrees(q))), PINK, 'festek', g)
    return p.save(.8)


def pedal():
    p = Prop('pedal')
    m = p.node('mozgo')
    p.add(lathe([[(.95, 0), (1.0, .03), (1.0, .1), (.97, .135)], [(.97, .135), (.9, .135)], [(.9, .135), (.9, .02)]], 32), NAVY)
    for i in range(8):
        a = TAU * (i + .5) / 8
        p.add(place(rbox(.09, .26, .05, .02), (.945 * math.cos(a), .945 * math.sin(a), .13), rot(z=math.degrees(a))), CREAM)
    p.add(lathe([[(.88, .0), (.88, .14), (.85, .185), (.78, .2), (.7, .19), (.66, .15)]], 32), GREY, 'feny', m)
    p.add(lathe([[(.67, .155), (.45, .16), (0, .165)]], 24), c('#3c5666'), 'festek', m)
    bolt = np.array([(.1, .5), (-.3, -.06), (-.04, -.06), (-.12, -.5), (.3, .1), (.05, .1), (.22, .5)])
    p.add(prism(bolt, .15, .198, .02), GREY, 'feny', m)
    return p.save(.25, grad=0, low=.45)


# ---------------------------------------------------------------- B. Instabil szállítás
def rakomany():
    p = Prop('rakomany')
    p.add(lathe([[(.34, 0), (.4, .015), (.52, .07), (.55, .13)], [(.55, .13), (.53, .145), (.5, .12)], [(.5, .12), (.44, .075), (0, .07)]], 24), STEEL, 'fem')
    m = p.node('mozgo', (0, 0, .07))
    s, at = .5, V3(0, 0, .07)
    ch = clay(c('#ff5f9c'))
    lit = c('#ff9cc0')
    ch.box((0, 0, .55), (.76, .74, .62), .4, None)
    ch.box((.03, 0, 1.45), (.72, .7, .85), .4, None, .3)
    for i, (x, z) in enumerate(((-.8, .35), (.8, .3), (.1, .3))):  # megfolyt alja
        ch.ell((x * .75, -.3 if i < 2 else -.5, .16), (.34, .32, .2), None, .18)
    ch.paint.append((lambda q: smooth(1.5, 2.3, q[:, 2]) * .8, lit))
    ch.paint.append((lambda q: smooth(.5, .0, q[:, 2]) * .6, c('#c42a70')))
    out = V3(0, -1, .3)
    pale, body = c('#d8ffd0'), c('#7fdcb0')
    egg = np.stack([circle(1, 18)[:, 0] * (.5 - .06 * circle(1, 18)[:, 1]), circle(1, 18)[:, 1] * .66], 1)
    ch.decal((0, -.7, 1.32), out, egg, lambda k, q: ch.main * .55 * (1 - smooth(0, .34, k))[:, None] + body * smooth(0, .34, k)[:, None], .012, 4, puff=.05, mat=1)
    for sx in (-1, 1):  # az üvegre tapadt kezek
        ch.decal((sx * .5, -.7, .95), out, circle(.13, 9), pale, .03, 1, puff=.04, mat=1)
        for k in (-1, 0, 1):
            ch.decal((sx * .5 + k * .12, -.7, 1.12 - abs(k) * .03), out, circle(.055, 6, ry=.12), pale, .03, 1, puff=.03, mat=1)
    ch.line((0, -.75, .98), out, [(-.2, -.07), (-.1, .04), (0, -.03), (.1, .05), (.2, -.06)], .035, INK, lift=.05, seg=5)
    p.clay(ch, 900, at, None, s, 'fenyes', m)
    for x, z, r, lid, look in ((-.21, 1.62, .27, 8, (.25, .1)), (.25, 1.6, .21, -8, (-.35, .1))):
        p.adds(eyeball(at + V3(x, -.7, z) * s, r * s, V3(look[0], -1, .75 + look[1]), c('#3a2a7a'), 12, .5, .8), 'fenyes', m)
        p.add(place(rbox(.34, .1, .08, .035), at + V3(x * 1.1, -.72, z + r + .1) * s, frame(V3(0, -1, .8)) @ rot(z=24 if x < 0 else -24), s), INK, 'festek', m)
    # periszkópszerű csáp a tetején
    path = at + bezier((.18, .05, 2.2), (.2, .05, 2.5), (.05, 0, 2.7), (-.12, -.06, 2.86), n=7) * s
    p.add(tube(path, np.array([.13, .1, .085, .08, .075, .08, .09]) * s, 7), body, 'fenyes', m)
    p.add(place(ball(8, 5), path[-1], None, .085), pale, 'fenyes', m)
    for x, y, z, w, h in ((-.52, -.66, 1.85, .07, .22), (-.6, -.66, 1.4, .045, .08)):
        q = np.stack([circle(1, 7)[:, 0] * w, circle(1, 7)[:, 1] * h], 1)
        pt, n = ch.project((x, y, z), V3(-.35, -1, .3), q, .02)
        p.add((at + pt * s, [tuple(range(7))], n), GREY, 'fenyes', m)
    return p.save(.35)


def leado():
    p = Prop('leado')
    sq = rrect(1.3, 1.3, .34, 5)
    p.add(loft([[(.03, 0), (0, .03), (0, .07), (.05, .1)]], sq), NAVY)
    p.add(loft([[(.05, .1), (.09, .115), (.3, .115)], [(.3, .115), (.33, .07)]], sq), CREAM)
    p.add(loft([[(.34, .05), (.35, .1), (.4, .12), (.7, .12), (None, .12)]], sq), GREY, 'zold_feny')
    chev = np.array([(-.36, -.17), (0, .1), (.36, -.17), (.36, .02), (0, .3), (-.36, .02)])
    for k in range(4):
        R = rot(z=90 * k)
        p.add(place(prism(chev, .11, .145, .012), R @ V3(0, -.76, 0), R), c('#2f9a63'))
        a = R @ V3(1.1, 1.1, .11)
        p.add(place(lathe([[(.12, 0), (.12, .02), (.08, .038), (0, .04)]], 8), a), STEEL, 'fem')
    p.add(lathe([[(.49, .11), (.48, .13), (.43, .14)], [(.43, .14), (0, .14)]], 24), CREAM)
    tick = np.array([(-.33, .02), (-.21, .14), (-.07, 0), (.22, .3), (.34, .18), (-.07, -.24)])[::-1]
    p.add(prism(tick, .13, .15, .008), c('#2f9a63'))
    # mérlegskála az elülső kereten
    o = V3(0, -1.27, 0)
    p.add(place(prism(np.concatenate([[(-.34, 0)], [(.34, 0)], np.stack([np.cos(np.linspace(0, math.pi, 9)) * .34, .02 + np.sin(np.linspace(0, math.pi, 9)) * .26], 1)]), .1, .135, .01), o + V3(0, .02, 0)), WHITE)
    for a, col in ((150, c('#2f9a63')), (110, c('#2f9a63')), (70, BRASS), (30, PINK)):
        d = V3(math.cos(math.radians(a)) * .26, math.sin(math.radians(a)) * .2, 0)
        p.add(place(rbox(.07, .05, .02, .006), o + d + V3(0, .04, .137), rot(z=a)), col)
    p.add(place(prism([(-.03, 0), (.03, 0), (0, .2)], .13, .15), o + V3(0, .05, 0), rot(z=28)), INK)
    return p.save(.25, grad=0, low=.45)


# ---------------------------------------------------------------- C. Testrészek
# A végtagok a futószalagon fekve készülnek: hossztengelyük X (a csavaros vég -X felé), az elejük néz fel.
LIE = np.array([[0, 0, -1], [1, 0, 0], [0, -1, 0]], float)  # lógó -> fekvő


def limb_end(z, r, p, put):
    """Tiszta vágás: acélgallér, benne hatlapú anya és kiálló csavar."""
    p.add(put(lathe([[(r * .96, -.09), (r * 1.14, -.05), (r * 1.14, .05), (r * 1.0, .09)], [(r * 1.0, .09), (r * .5, .09)]], 14), z), STEEL, 'fem')
    p.add(put(lathe([[(r * .66, .08), (r * .66, .18)], [(r * .66, .18), (r * .36, .18)]], 6), z), STEEL * .6, 'fem')
    p.add(put(lathe([[(r * .36, .17), (r * .36, .3), (r * .24, .34), (0, .34)]], 8), z), STEEL, 'fem')


VAG = .325  # a végtag közepétől a vágás síkjáig


def kar(name, side):
    p, s, mid, top = Prop(name), .5, .96, 1.52
    lay = lambda part, z=0.: place(part, LIE @ V3(0, 0, z - mid) * s, LIE, s)
    low = dict(at=LIE @ V3(0, 0, -mid) * s, R=LIE, s=s)
    a = clay(GREY)
    a.chain([(0, 0, top - .16), (.07 * side, .02, 1.22), (.04 * side, 0, 1.08), (0, 0, 1.0)], [.25, .255, .235, .2], [(0, {}), (1, {})], .1)
    p.clay(a, 380, mat='szin', **low)
    h = clay(c('#fff2da'))
    q = V3(-.02 * side, 0, .72)
    h.ell(q, (.29, .2, .29), None)
    for g, l, r in ((-36, .52, .105), (0, .56, .11), (34, .52, .105)):
        d = V3(math.sin(math.radians(g)), 0, -math.cos(math.radians(g)))
        h.cap(q + d * .16, q + d * l, r, r * 1.14, None, .045)
    h.cap(q + V3(-side * .1, -.05, .05), q + V3(-side * .47, -.1, .08), .12, .135, None, .06)  # hüvelykujj befelé
    p.clay(h, 700, **low)
    p.add(lay(lathe([[(.2, .82), (.29, .85), (.305, .93), (.29, 1.01), (.2, 1.03)]], 14)), WHITE)
    limb_end(top, .25, p, lay)
    return p.save(.3, False, .4, 0)


def lab(name, side):
    p, s, mid, top = Prop(name), .5, 1.2, 1.76
    lay = lambda part, z=0.: place(part, LIE @ V3(0, 0, z - mid) * s, LIE, s)
    low = dict(at=LIE @ V3(0, 0, -mid) * s, R=LIE, s=s)
    a = clay(GREY)
    a.chain([(0, 0, top - .2), (.06 * side, -.07, 1.4), (.02 * side, -.02, 1.1), (0, 0, .85)], [.3, .28, .23, .2], [(0, {}), (1, {})], .12)
    p.clay(a, 380, mat='szin', **low)
    f = clay(c('#fff2da'))  # laborbakancs
    u = norm(V3(.97 * side, -.24, 0))  # kacsaláb: kifelé fordul, így fekve, felülről is L alakú
    B = np.stack([norm(np.cross(u, UP)), u, UP], 1)
    o = V3(0, 0, .3)
    f.cap(o + V3(0, 0, .5), o + V3(0, 0, .25), .23, .24, None)
    f.box(o + u * .02 + V3(0, 0, .27), (.25, .29, .18), .14, None, .1, None, B)
    f.box(o + u * .4 + V3(0, 0, .26), (.27, .32, .17), .15, None, .16, None, B)
    p.clay(f, 560, **low)
    sole = lambda q: rrect(.3 - q, .56 - q, .27 - q, 5)(0) + (0, .2)
    p.add(lay(place(loft([[(None, 0), (.03, 0)], [(.03, 0), (0, .03), (0, .11), (.05, .13)]], sole), o, B)), NAVY)
    for k in range(3):  # fűző
        q = o + u * (.2 + .1 * k) + V3(0, 0, .54 - .055 * k)
        p.add(lay(place(rbox(.3, .06, .07, .02), q, B @ rot(x=-32))), INK)
    p.add(lay(lathe([[(.23, .72), (.29, .75), (.305, .83), (.28, .91), (.2, .93)]], 14)), NAVY)
    limb_end(top, .3, p, lay)
    return p.save(.3, False, .4, 0)


def torzs():
    p = Prop('torzs')
    bone = c('#fff0d2')
    p.add(lathe([[(.41, 0), (.44, .02), (.44, .05)]], 24), NAVY)
    p.add(lathe([[(.44, .05), (.43, .09), (.38, .11), (.3, .115)]], 24), GREY, 'szin')
    p.add(lathe([[(.3, .11), (.12, .13), (.08, .16), (.05, .19)]], 14), STEEL, 'fem')
    first = len(p.parts)
    p.add(tube([(0, .05, .14), (0, .05, .78)], .045, 8, caps=False), STEEL, 'fem')
    ch = clay(bone)  # medence és gerinc, dupla méretben
    for x in (-1, 1):
        ch.ell((x * .25, 0, 1.72), (.27, .2, .2), None, .1, None, rot(y=x * 24))
    ch.ell((0, .02, 1.64), (.16, .17, .16), None, .08)
    for z in (1.88, 2.06, 2.24, 2.42, 2.56):
        ch.ell((0, .16, z), (.13, .13, .1), None, .03)
    p.clay(ch, 420, s=.5)
    for z, rx, ry in ((.98, .235, .17), (1.09, .285, .205), (1.2, .265, .19)):
        a = np.arange(14) * TAU / 14
        p.add(tube(np.c_[np.cos(a) * rx, np.sin(a) * ry - .01, z + np.sin(a) * .035], .037, 6, True), bone)
    p.add(place(rbox(.09, .07, .34, .03), (0, -.215, 1.07), rot(x=-9)), bone)
    for x in (-1, 1):  # szív, amelyik nem adja fel
        p.add(place(ball(8, 5), (x * .05, -.05, 1.11), rot(y=x * 28), (.08, .085, .11)), GREY, 'szin')
    p.add(tube([(-.36, .0, 1.285), (-.15, -.03, 1.3), (.15, -.03, 1.3), (.36, .0, 1.285)], .05, 7), bone)
    # fej híján villanykörte
    p.add(lathe([[(.09, 1.29), (.095, 1.31), (.075, 1.325), (.09, 1.34), (.075, 1.355), (.08, 1.37)]], 10), STEEL * .8, 'fem')
    p.add(lathe([[(.075, 1.365), (.085, 1.4), (.125, 1.445), (.14, 1.49), (.125, 1.545), (.075, 1.588), (0, 1.6)]], 14), GREY, 'szin')
    p.add(place(patch(circle(1, 7) * (.022, .045), 0, 1), (-.07, -.108, 1.535), frame(V3(-.55, -.8, .5)) @ rot(z=-25)), GREY)
    for name, joint, d, socket in (('hely_bal_kar', (.36, 0, 1.28), (.8, -.1, -.58), .15), ('hely_jobb_kar', (-.36, 0, 1.28), (-.8, -.1, -.58), .15),
                                   ('hely_bal_lab', (.18, 0, .83), (.42, -.06, -.9), .17), ('hely_jobb_lab', (-.18, 0, .83), (-.42, -.06, -.9), .17)):
        d, joint = norm(V3(*d)), V3(*joint)
        z = V3(0, -1, 0)
        z = norm(z - d * (z @ d))
        p.empties[name] = (joint + d * (VAG + .02), np.stack([d, np.cross(z, d), z], 1))
        p.add(place(lathe([[(0, -.06), (socket * .8, -.05), (socket, .0), (socket, .03)], [(socket, .03), (socket * .74, .03)], [(socket * .74, .03), (0, -.03)]], 12),
                    joint, frame(d)), STEEL * .85, 'fem')
    # az egész hátradől, hogy a bordák a magas kamerába nézzenek
    T, o, k = rot(x=-17), V3(0, .05, .12), 1.03
    move = lambda q: (q - o) @ T.T * k + o + V3(0, -.12, 0)
    for i, q in enumerate(p.parts[first:], first):
        p.parts[i] = (move(q[0]), q[1], q[2] @ T.T, *q[3:])
    p.empties = {n: (move(at), T @ R) for n, (at, R) in p.empties.items()}
    return p.save(.35)


# ---------------------------------------------------------------- D. Kóstolópróba
def tanyer(p, col, rim=None, r=.75, seg=26, lip=.1):
    """Sekély tányér; a tartalom z = .05-re ül."""
    p.add(lathe([[(r * .6, 0), (r * .66, .02), (r * .97, lip * .85), (r, lip)]], seg), col * .8)
    p.add(lathe([[(r, lip), (r * .985, lip + .015), (r * .93, lip * .95)]], seg), col if rim is None else rim)
    p.add(lathe([[(r * .93, lip * .95), (r * .7, .052), (r * .6, .05), (0, .05)]], seg), col)


def fogas0():
    """Halászlé, amelyik visszanéz."""
    p = Prop('fogas-0')
    p.add(lathe([[(.36, 0), (.4, .03)], [(.4, .03), (.58, .1), (.71, .22), (.75, .34)]], 26), c('#e9dcc0'))
    p.add(lathe([[(.75, .34), (.735, .37), (.69, .355)]], 26), c('#c9553a'))
    p.add(lathe([[(.69, .355), (.66, .29)]], 26), c('#e9dcc0'))
    p.add(lathe([[(.675, .3), (.4, .31), (0, .31)]], 20), lambda V: c('#d98b1e') * (1 - .35 * smooth(.35, .68, np.hypot(V[:, 0], V[:, 1])))[:, None], 'fenyes')
    ch = clay(c('#4f9fb0'))
    ch.ell((-.2, 0, 1.2), (.8, .42, .56), None)
    ch.ell((-.78, 0, 1.18), (.42, .36, .42), None, .2)
    ch.ell((.55, 0, 1.22), (.42, .2, .26), None, .25)
    for z, q in ((1.45, -48), (.86, 38)):
        ch.ell((1.04, 0, z), (.17, .1, .38), None, .1, c('#2f6d86'), rot(y=-q))
    ch.ell((-.1, .02, 1.8), (.42, .09, .22), None, .08, c('#2f6d86'), rot(y=8))
    for z in (1.33, 1.03):
        ch.ell((-1.2, -.02, z), (.13, .22, .09), None, .04, c('#f0a08a'))
    ch.paint.append((lambda q: smooth(1.12, .8, q[:, 2]) * (q[:, 0] < .8), c('#f2ead0')))
    ch.paint.append((lambda q: smooth(.02, .1, np.sin(q[:, 0] * 11)) * smooth(1.35, 1.6, q[:, 2]) * (q[:, 0] > -.35) * .6, c('#2f6d86')))
    ch.decal((.02, -.4, 1.05), (0, -1, 0), circle(.26, 10, ry=.15) + (.1, 0), c('#2f6d86'), .03, 2, puff=.07)
    R, at = rot(x=-52, z=0) @ rot(y=-6), V3(.045, -.595, -.055)
    p.clay(ch, 900, at, R, .525, 'fenyes')
    p.adds(eyeball(at + R @ V3(-.62, -.34, 1.36) * .525, .19, norm(V3(.05, -.75, 1)), c('#ffd84a'), 16, .52, .9))
    for x, y, r in ((.42, -.42, .09), (-.1, -.55, .07), (.3, .42, .08)):
        p.add(place(dome(9, 2, .5), (x, y, .3), None, r), c('#ff7a3c'))
        p.add(place(patch(circle(.45, 6), 0, 1), (x, y, .305 + r * .5), None, r), c('#ffb27a'))
    return p.save(.35)


def fogas1():
    """Kocsonya, amelyik jelentkezik."""
    p = Prop('fogas-1')
    tanyer(p, c('#dcefe6'), c('#4aa89a'))
    lob = lambda k: lambda a, r: r * (1 + k * np.cos(a * 8 + math.pi))
    p.add(lathe([[(.5, .05), (.53, .1), (.5, .2), (.42, .34), (.36, .4), (.28, .425)], [(.28, .425), (.2, .4), (0, .39)]], 40, mod=lob(.055)),
          lambda V: c('#ff4f93') * (.62 + .5 * smooth(.05, .42, V[:, 2]))[:, None] + c('#ffc0dc') * (.35 * smooth(.3, .43, V[:, 2]))[:, None], 'fenyes')
    for a in (-128, -62, 150):
        d = V3(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)
        p.add(place(patch(np.stack([circle(1, 7)[:, 0] * .025, circle(1, 7)[:, 1] * .085], 1), 0, 1), d * .505 + V3(0, 0, .25), frame(d + V3(0, 0, .5))), GREY, 'fenyes')
    h = clay(c('#cfe46a'))
    q = V3(0, 0, 1.05)
    h.cap((0, .05, .1), (0, 0, .8), .19, .17, None)
    h.ell(q, (.3, .2, .3), None, .1)
    for g, l in ((-30, .52), (-2, .6), (27, .54)):
        d = V3(math.sin(math.radians(g)), -.05, math.cos(math.radians(g)))
        h.cap(q + d * .16, q + d * l, .1, .115, None, .05)
    h.cap(q + V3(-.12, -.05, -.05), q + V3(-.46, -.1, .12), .1, .12, None, .06)
    R = rot(x=-34) @ rot(y=-7)
    p.clay(h, 800, (.02, -.2, .1), R, .455, 'festek')
    p.add(place(lathe([[(.19, .72), (.23, .74), (.23, .82), (.19, .84)]], 12), (.02, -.2, .1), R, .455), WHITE)
    for x, y, col in ((.55, -.3, c('#c8e86a')), (-.58, -.18, c('#c8e86a')), (-.5, .35, c('#c8e86a'))):
        p.add(place(ball(7, 4), (x, y, .1), None, .055), col)
    return p.save(.3)


def fogas2():
    """Spagetti szemgolyóval."""
    p = Prop('fogas-2')
    tanyer(p, c('#3e6f94'), c('#e9f0f2'), seg=24)
    noodle = c('#ffe08c')
    p.add(lathe([[(.54, .05), (.52, .13), (.38, .26), (.18, .34), (0, .36)]], 16), noodle * .7)
    rng = np.random.default_rng(5)
    for k, (r0, z0, turns, a0) in enumerate(((.55, .1, .95, 0), (.52, .17, .85, 2.2), (.44, .24, 1.0, 4.0), (.38, .29, .9, .8), (.27, .345, .9, 3))):
        a = a0 + np.linspace(0, turns * TAU, 20)
        r = r0 + .035 * np.sin(a * 3 + k) - .04 * np.linspace(0, 1, 20)
        p.add(tube(np.c_[np.cos(a) * r, np.sin(a) * r, z0 + .03 * np.sin(a * 2.3 + k * 2)], .055, 5), noodle)
    p.add(tube(bezier((.2, -.3, .3), (.42, -.42, .27), (.56, -.42, .15), (.63, -.3, .13), (.66, -.16, .16), n=9), .05, 5), noodle)
    sauce = lambda a, r: r * (1 + .16 * np.sin(a * 5 + .6) + .1 * np.sin(a * 3))
    p.add(lathe([[(.4, .27), (.4, .32), (.3, .4), (0, .43)]], 20, mod=sauce), c('#a81d30'), 'fenyes')
    for x, y, z, r, g, col in ((-.17, -.16, .47, .19, (.15, -1, .9), c('#3fb8e8')), (.2, -.1, .45, .155, (-.5, -.8, .9), c('#7ac943')), (.03, .2, .48, .165, (.5, -.4, 1.1), c('#c07a2a'))):
        p.adds(eyeball((x, y, z), r, V3(*g), col, 12, .42, .78, 2.1))
    p.add(place(prism(np.array([(0, -.1), (.07, 0), (0, .12), (-.07, 0)]), 0, .02), (.0, -.36, .37), rot(x=30, z=40)), c('#3f9a4a'))
    return p.save(.25)


def fogas3():
    """Gyanús hamburger."""
    p = Prop('fogas-3')
    f = rrect(.75, .57, .5, 9)
    p.add(loft([[(.05, 0), (.03, .02), (0, .07)], [(0, .07), (.02, .085), (.06, .06)], [(.06, .06), (.1, .045), (None, .045)]], f), c('#8d6a4a'))
    first = len(p.parts)
    bun, seed, red = c('#e2893a'), c('#fff0c4'), c('#6b1028')
    F0 = V3(0, -.04, 0)
    p.add(place(lathe([[(.4, .05), (.48, .085), (.49, .13), (.45, .16)]], 20), F0), bun)
    V, F, _ = lathe([[(.4, .15), (.56, .15), (.55, .18), (.3, .19)]], 45, mod=lambda a, r: r * (1 + (.06 * np.sin(a * 9) if r > .5 else 0)))
    V[:, 2] += np.where(np.hypot(V[:, 0], V[:, 1]) > .45, .022 * np.sin(np.arctan2(V[:, 1], V[:, 0]) * 9 + 1.5), 0)
    p.add((V + F0, F, normals(V, F)), c('#8fd63c'))
    p.add(place(lathe([[(.45, .17), (.5, .195), (.5, .235), (.46, .26)], [(.46, .26), (.3, .262), (0, .26)]], 20), F0), lambda V: np.where(np.hypot(V[:, :1], V[:, 1:2] + .04) < .4, red, c('#5e2d1c')))
    # a felső zsemle hátul csuklik, elöl tátva a száj
    R, at = rot(x=-24), V3(0, .4, .27)
    top = lambda part: place(part, at + R @ V3(0, -.42, 0), R)
    p.add(top(lathe([[(.44, .0), (.47, .03), (.475, .09), (.42, .2), (.29, .28), (.14, .315), (0, .32)]], 20)), bun)
    p.add(top(lathe([[(0, .03), (.3, .02), (.44, .0)]], 20)), lambda V: red)
    for i, g in enumerate((-66, -40, -14, 14, 40, 66)):  # felső fogsor: a zsemle pereméről lóg
        a = math.radians(g - 90)
        d = V3(math.cos(a), math.sin(a), 0)
        l = (.1, .13, .17, .13, .16, .1)[i]
        p.add(top(place(rbox(.15, .07, l, .03), d * .45 + V3(0, 0, .02 - l * .3), rot(z=g) @ rot(x=-14))), WHITE, 'fenyes')
    for i, g in enumerate((-56, -30, 32, 58)):  # alsó fogsor
        a = math.radians(g - 90)
        p.add(place(rbox(.13, .07, .12, .03), F0 + V3(math.cos(a), math.sin(a), 0) * .43 + V3(0, 0, .29), rot(z=g)), WHITE, 'fenyes')
    p.add(tube(bezier((.0, -.2, .3), (.02, -.44, .32), (.04, -.57, .25), (.06, -.62, .13), n=7), [.09, .11, .12, .125, .12, .11, .085], 8), PINK, 'fenyes')
    for x, y, q in ((0, .03, 20), (-.3, .08, 60), (.28, .12, -40), (.08, .27, 0), (-.13, .22, 30), (.21, -.1, 80), (-.2, -.13, 10)):
        z = float(np.interp(math.hypot(x, y), [0, .14, .29, .42], [.318, .313, .278, .2]))
        p.add(top(place(dome(6, 1, .5), (x, y, z), frame(norm(V3(x, y, .35))) @ rot(z=q), (.035, .055, .045))), seed)
    for x, r, tl in ((-.17, .125, -20), (.17, .1, 20)):
        e = at + R @ V3(x, -.42 - .3, .24)
        p.adds(eyeball(e, r, V3(-x * .6, -1, .8), c('#a4c639'), 12, .42, .76, 1.9, lid=.42, tilt=tl, lidcol=c('#a85c1e')))
    p.shrink(first, .81)
    return p.save(.25)


def fogas4():
    """Magától világító torta."""
    p = Prop('fogas-4')
    tanyer(p, c('#33485a'), c('#f1d27c'))
    a0, a1 = math.radians(-52), math.radians(258)
    choc = c('#6a3a2a')
    lay = [(.05, .19, .47), (.19, .245, .45), (.245, .39, .47)]
    for z0, z1, r in lay:
        glow = r < .46
        p.add(lathe([[(r, z0), (r, z1)]], 22, a0, a1), GREY if glow else choc, 'izzas' if glow else 'festek')
        for a, s in ((a0, 1), (a1, -1)):
            u = V3(math.cos(a), math.sin(a), 0)
            xs = (0, .24, r)
            V = np.array([u * x + V3(0, 0, z) for z in (z0, z1) for x in xs])
            F = [(i, i + 1, i + 4, i + 3)[::s] for i in range(2)]
            n = np.cross(u, UP) * s
            p.add((V, F, np.tile(n, (6, 1))), GREY if glow else choc * 1.3, 'izzas' if glow else 'festek')
    # máz: lecsorgó, izzó
    n = 40
    a = np.linspace(a0, a1, n + 1)
    drip = .335 - .09 * np.abs(np.sin(a * 3.5 + .4)) ** 1.6 - .05 * np.sin(a * 2 + 1)
    rows = [np.c_[np.cos(a) * r, np.sin(a) * r, z if np.ndim(z) else np.full(n + 1, z)] for r, z in ((.475, drip), (.505, drip + .02), (.505, .36), (.49, .41), (.44, .435), (.2, .435))]
    V = np.concatenate(rows + [V3(0, 0, .435)[None]])
    k = n + 1
    F = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(5) for j in range(n)] + [(5 * k + j, 5 * k + j + 1, 6 * k) for j in range(n)]
    p.add((V, F, normals(V, F)), GREY, 'izzas')
    for a, s in ((a0, 1), (a1, -1)):
        u = V3(math.cos(a), math.sin(a), 0)
        V = np.array([V3(0, 0, .385), u * .49 + V3(0, 0, .385), u * .49 + V3(0, 0, .41), u * .44 + V3(0, 0, .435), V3(0, 0, .435)])
        p.add((V, [(0, 1, 2, 3, 4)[::s]], np.tile(np.cross(u, UP) * s, (5, 1))), GREY, 'izzas')
    # kémcsőgyertyák
    for i, (x, y, h) in enumerate(((-.23, -.12, .15), (-.03, .17, .185), (.21, .08, .13))):
        q = V3(x, y, .43)
        p.add(place(lathe([[(.042, 0), (.042, h)], [(.042, h), (0, h + .005)]], 8), q), PINK if i % 2 == 0 else WHITE)
        p.add(place(lathe([[(0, 0), (.036, .035), (.03, .07), (0, .13)]], 7), q + V3(0, 0, h + .015)), c('#ffc23a', 1.2), 'fenyes')
    # gyanús buborékok a mázon
    for x, y, r in ((-.12, -.36, .055), (-.36, .1, .05), (.1, .37, .045), (.37, .0, .05)):
        p.add(place(dome(8, 2, .8), (x, y, .43), None, r), GREY, 'izzas')
    for g in (190, 230, 285 - 360, 100, 60, 145):  # cukorgolyók a talpán
        q = math.radians(g)
        p.add(place(dome(7, 2, 1), (.52 * math.cos(q), .52 * math.sin(q), .05), None, .06), CREAM)
    return p.save(.3, low=.4)


def fogas5():
    """Szendvics, amelyik még él."""
    p = Prop('fogas-5')
    f = rrect(.75, .58, .5, 9)
    p.add(loft([[(.05, 0), (.03, .02), (0, .08)], [(0, .08), (.02, .095), (.06, .07)], [(.06, .07), (.1, .045), (None, .045)]], f), c('#8fd8c4'))
    first = len(p.parts)
    tri = np.array([(-.56, -.3), (.56, -.3), (.0, .44)])

    def rounded(P, r, n=4):
        out = []
        for i in range(3):
            a, b, d = P[i - 1], P[i], P[(i + 1) % 3]
            u, v = norm(a - b), norm(d - b)
            half = math.acos(u @ v) / 2
            m = b + norm(u + v) * r / math.sin(half)
            s, e = b + u * r / math.tan(half) - m, b + v * r / math.tan(half) - m
            g0, g1 = math.atan2(s[1], s[0]), math.atan2(e[1], e[0])
            g1 += TAU if g1 < g0 else 0
            out += [m + r * V3(math.cos(g), math.sin(g)) for g in np.linspace(g0, g1, n)]
        return np.array(out)
    o = rounded(tri, .1, 5)
    crust, crumb = c('#b9702f'), c('#fff0cc')

    def slice_(at, R):
        ring = lambda q: inset(o, q)
        p.add(place(loft([[(.02, 0), (0, .03), (0, .09), (.025, .12)]], ring), at, R), crust)
        p.add(place(loft([[(.025, .12), (.05, .125), (None, .125)]], ring), at, R), crumb)
        p.add(place(loft([[(None, .0), (.02, 0)]], ring), at, R), crumb)
    slice_(V3(0, 0, .045), np.eye(3))
    slice_(V3(0, .02, .3), rot(x=7, y=-5))
    fr = lambda q: inset(o, q) * (1 + .05 * np.sin(np.arange(len(o)) * 2.6))[:, None]
    p.add(place(loft([[(0, 0), (-.05, .02), (0, .04)]], fr), (0, 0, .165)), c('#86cf3a'))
    p.add(place(loft([[(.05, 0), (.02, .05), (.05, .1)]], lambda q: inset(o, q)), (0, 0, .2)), c('#4c1440'))
    tent, pale = c('#8e2a72'), c('#ffb9d2')
    arms = [
        [(-.25, -.2, .24), (-.5, -.32, .22), (-.66, -.26, .32), (-.62, -.16, .5), (-.5, -.16, .52)],
        [(.22, -.2, .24), (.46, -.36, .2), (.64, -.34, .26), (.66, -.2, .42), (.55, -.14, .5)],
        [(.0, -.22, .24), (.04, -.44, .21), (.0, -.54, .16), (-.12, -.55, .14), (-.2, -.47, .15)],
        [(.2, .12, .26), (.42, .2, .27), (.52, .22, .42), (.44, .18, .6), (.32, .14, .6)],
        [(-.2, .12, .26), (-.4, .22, .28), (-.5, .26, .42), (-.42, .24, .58), (-.34, .16, .56)],
    ]
    for i, pts in enumerate(arms):
        path = bezier(*pts, n=11)
        r = np.linspace(.085, .032, 11)
        p.add(tube(path, r, 7), lambda V: tent * (1 + .5 * smooth(.2, .6, V[:, 2]))[:, None], 'fenyes')
        t = norm(np.gradient(path, axis=0))
        mid = path[4:9].mean(0)
        for k in (2, 4, 6, 8):
            n = mid - path[k]
            n = norm(norm(n - t[k] * (n @ t[k])) + CAMDIR * .9)
            n = norm(n - t[k] * (n @ t[k]))
            p.add(place(dome(6, 1, .5), path[k] + n * r[k] * .85, frame(n), r[k] * .55), pale, 'fenyes')
    # a szendvics lakója kikukucskál
    for x, r in ((-.12, .1), (.11, .085)):
        p.adds(eyeball((x, -.3, .275), r, V3(-x, -1, .75), c('#ffd84a'), 12, .4, .8))
    p.shrink(first, .9)
    return p.save(.28)


def fogas6():
    """Egy szem borsó. Szomorú."""
    p = Prop('fogas-6')
    w = c('#f4f6f8')
    p.add(lathe([[(.44, 0), (.47, .02), (.72, .085), (.75, .1)]], 30), w * .8)
    p.add(lathe([[(.75, .1), (.735, .115), (.7, .108)]], 30), c('#e0aa45'), 'fem')
    p.add(lathe([[(.7, .108), (.52, .075)], [(.52, .075), (.49, .05), (.3, .045), (0, .045)]], 30), w, 'fenyes')
    V, F, N = lathe([[(.5, 0), (.53, .006), (.56, 0)]], 30)
    p.add(place((V, F, N), (0, 0, .08)), c('#e0aa45'), 'fem')
    # nagyképű szószcsík
    a = np.radians(np.linspace(150, 330, 14))
    wd = np.interp(np.arange(14), [0, 3, 9, 13], [.07, .06, .035, .008])
    r = .34
    V = np.concatenate([np.c_[np.cos(a) * (r + s * wd), np.sin(a) * (r + s * wd), np.full(14, .05 + (.014 if s == 0 else 0))] for s in (1, 0, -1)])
    F = [(i * 14 + j + 1, i * 14 + j, (i + 1) * 14 + j, (i + 1) * 14 + j + 1)[::-1] for i in range(2) for j in range(13)]
    p.add((V, F, normals(V, F)), c('#8a3d22'), 'fenyes')
    for x, y, s in ((.36, .02, .035), (.34, .13, .027), (.28, .22, .02)):
        p.add(place(dome(8, 1, .4), (x, y, .046), None, s), c('#8a3d22'), 'fenyes')
    pea, at = c('#6fc02c'), V3(0, 0, .235)
    V, F, N = ball(18, 11)
    p.add(place((V, F, N), at, None, (.2, .19, .19)), lambda V: pea * (.8 + .35 * smooth(.1, .4, V[:, 2]))[:, None], 'fenyes')
    for x, r, tl in ((-.075, .075, -24), (.08, .066, 24)):
        p.adds(eyeball(at + V3(x, -.125, .085), r, V3(-x * .5, -1, .75), c('#5a3a1a'), 12, .62, .95, 1.6, lid=.3, tilt=tl, lidcol=pea * .7))
    m = at + V3(0, -.187, -.015)
    p.add(tube([m + V3(-.05, .01, -.035), m + V3(0, -.012, 0), m + V3(.05, .01, -.035)], .012, 5), INK)
    d = at + V3(.13, -.165, .02)
    p.add(place(lathe([[(0, -.05), (.03, -.03), (.026, .0), (0, .06)]], 8), d, rot(x=-12)), c('#7fd8ff'), 'fenyes')
    p.add(tube(bezier((-.03, .02, .42), (-.05, .02, .47), (-.1, .03, .49), n=4), [.02, .016, .014, .02], 5), c('#3f7a1e'))  # szár
    return p.save(.22)


def mereg():
    p = Prop('mereg')
    goo = c('#a8e01c')
    p.add(lathe([[(.18, 0), (.235, .015), (.25, .055), (.235, .12), (.17, .285), (.1, .46), (.077, .5), (.072, .53)]], 20), lambda V: goo * (.5 + .55 * smooth(0, .4, V[:, 2]))[:, None], 'fenyes')
    p.add(lathe([[(.072, .53), (.07, .66)]], 12), goo * .8, 'fenyes')
    p.add(lathe([[(.07, .65), (.11, .665), (.11, .705), (.07, .72)]], 12), NAVY)
    p.add(lathe([[(.062, .71), (.082, .88), (.07, .9)], [(.07, .9), (0, .9)]], 10), c('#b9703a'))
    p.add(place(ball(7, 5), (.085, -.05, .62), None, (.028, .028, .06)), goo * 1.1, 'fenyes')  # lecsorduló csepp
    # saját figyelmeztető jel: kidőlt kóstoló, kereszt szemekkel, kilógó nyelvvel - ferde táblán, hogy fentről is látszódjon
    R, at = frame(V3(0, -1, .42)), V3(0, -.186, .235)
    a = np.radians(np.arange(24) * 15 + 90)
    tri = lambda s: np.stack([np.cos(a), np.sin(a)], 1) * (s * (1 + .2 * np.cos(3 * (a - math.pi / 2))))[:, None]
    on = lambda P, z0, z1, col, mat='festek': p.add(place(prism(P, z0, z1), at, R), col, mat)
    on(tri(.198), -.03, .03, INK)
    on(tri(.165), .03, .036, c('#ffc21f'))
    bar = lambda x, y, w, h, q=0: np.array([(-w, -h), (w, -h), (w, h), (-w, h)]) @ rot(z=q)[:2, :2].T + (x, y)
    for x in (-.064, .064):
        for q in (45, -45):
            on(bar(x, .025, .052, .015, q), .036, .042 + q * 2e-5, INK)
    on(bar(0, -.05, .085, .014), .036, .043, INK)
    p.add(place(patch(circle(1, 10) * (.034, .05), .02, 2), at + R @ V3(.03, -.09, .04), R), c('#ff3f6e'), 'fenyes')
    p.add(place(patch(circle(1, 8) * (.024, .07), 0, 1), (-.17, -.075, .285), frame(V3(-.85, -.42, .4)) @ rot(z=-14)), GREY, 'fenyes')
    return p.save(.25)


BURA = [(.765, .055), (.765, .2), (.745, .38), (.685, .54), (.56, .665), (.36, .75), (.15, .788), (0, .795)]


def bura():
    p = Prop('bura', double=True)
    p.add(lathe([[(.78, 0), (.8, .015), (.8, .045), (.76, .06)]], 32), BRASS, 'fem')
    # a csillogást részben a színbe festjük, hogy a gyors (Lambert) képen is fém legyen
    shine = lambda V: STEEL * (.62 + .5 * smooth(.25, .75, V[:, 2]) - .22 * np.exp(-((V[:, 2] - .3) / .07) ** 2) + .25 * np.exp(-((V[:, 2] - .44) / .06) ** 2))[:, None]
    fine = [(float(np.interp(t, range(8), [q[0] for q in BURA])), float(np.interp(t, range(8), [q[1] for q in BURA]))) for t in (0, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7)]
    p.add(lathe([fine], 32), shine, 'fem')
    p.add(lathe([[(.12, .785), (.06, .8), (.045, .815)], [(.045, .815), (.085, .83), (.09, .86), (.055, .892), (0, .9)]], 14), BRASS, 'fem')
    # a kupola felszínére simuló darabok
    phi, rho = zip(*[(math.atan2(z - .1, r), math.hypot(r, z - .1)) for r, z in BURA])

    def wrap(part, d, spin, lift):
        d = norm(d)
        V = place(part, d * .6, frame(d) @ rot(z=spin))[0]
        q = norm(V)
        k = np.interp(np.arcsin(q[:, 2]), phi, rho) + lift + V @ d - .6
        W = q * k[:, None] + (0, 0, .1)
        return W, part[1], normals(W, part[1])
    p.add(wrap(patch(circle(1, 10) * (.05, .17), 0, 2), V3(-.62, -.62, .62), -16, .012), GREY, 'fenyes')
    strip = loft([[(0, 0), (.012, .02)], [(.012, .02), (.03, .022), (None, .022)]], rrect(.17, .055, .05, 3))
    for g, l in ((28, 0), (-62, .008)):  # ragtapasz a horpadáson
        p.add(wrap(strip, V3(.5, -.66, .72), g, l), c('#ffcfa8'))
    return p.save(.4, low=.5, grad=0)


PROPS = {
    'reaktor': reaktor, 'pedal': pedal, 'rakomany': rakomany, 'leado': leado,
    'bal-kar': lambda: kar('bal-kar', 1), 'jobb-kar': lambda: kar('jobb-kar', -1), 'bal-lab': lambda: lab('bal-lab', 1), 'jobb-lab': lambda: lab('jobb-lab', -1),
    'torzs': torzs, 'fogas-0': fogas0, 'fogas-1': fogas1, 'fogas-2': fogas2, 'fogas-3': fogas3, 'fogas-4': fogas4, 'fogas-5': fogas5, 'fogas-6': fogas6,
    'mereg': mereg, 'bura': bura,
}


# ---------------------------------------------------------------- ellenőrzés a kész fájlból
def read(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    g, data = json.loads(raw[20:20 + n]), raw[28 + n:]
    types = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

    def acc(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = np.dtype(types[a['componentType']])
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        step = v.get('byteStride', k * t.itemsize)
        q = np.ndarray((a['count'], k), t, data, o, (step, t.itemsize)).astype(float)
        return q / np.iinfo(t).max if a.get('normalized') else q
    return raw, g, acc


def check(path):
    raw, g, acc = read(path)
    pts, tris, cols = [], 0, []

    def walk(i, M):
        nonlocal tris
        n = g['nodes'][i]
        q = n.get('rotation', [0, 0, 0, 1])
        L = Matrix.LocRotScale(Vector(n.get('translation', (0, 0, 0))), Quaternion((q[3], *q[:3])), Vector(n.get('scale', (1, 1, 1))))
        M = M @ np.array(L)
        for pr in g['meshes'][n['mesh']]['primitives'] if 'mesh' in n else ():
            v = acc(pr['attributes']['POSITION'])
            pts.append(v @ M[:3, :3].T + M[:3, 3])
            tris += g['accessors'][pr['indices']]['count'] // 3
            cols.append(acc(pr['attributes']['COLOR_0'])[:, :3])
        for k in n.get('children', ()):
            walk(k, M)
    for r in g['scenes'][0]['nodes']:
        walk(r, np.eye(4))
    P = np.concatenate(pts)
    lo, hi = P.min(0), P.max(0)
    info = dict(name=os.path.basename(path), tris=tris, verts=len(P), kb=round(len(raw) / 1024, 1), size=(hi - lo).round(3).tolist(), lo=lo.round(3).tolist(), hi=hi.round(3).tolist(),
                radius=round(float(np.hypot(P[:, 0], P[:, 2]).max()), 3), nodes=[n['name'] for n in g['nodes']], mats=[m['name'] for m in g['materials']],
                draws=sum(len(m['primitives']) for m in g['meshes']))
    assert tris < 3000 and len(raw) < 220 * 1024 and len(g['materials']) <= 4, info
    assert not any(k in g for k in ('textures', 'images', 'skins', 'animations', 'cameras')) and 'KHR_lights_punctual' not in g.get('extensionsUsed', []), info
    assert all(m.get('alphaMode', 'OPAQUE') == 'OPAQUE' for m in g['materials']) and np.concatenate(cols).max() <= 1
    print(info['name'], info['tris'], 'tris', info['kb'], 'KB', 'size', info['size'], 'lo', info['lo'], 'r', info['radius'], info['nodes'], info['mats'], 'draws', info['draws'], flush=True)
    return info


if __name__ == '__main__':
    for name in sys.argv[1:] or PROPS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        PROPS[name]()
