"""Selejtes kísérletek - a tizenkét pályaelem (public/models/kellek/*.glb) teljes egészében kódból.

Futtatás:  .venv-blender/bin/python art/palyaelemek.py [név ...]

Minden elem kis, lekerekített hálókból áll; a normálvektorokat maguk az építőelemek adják, ezért egyetlen
élletörés is puhának látszik. Minden szín a COLOR_0-ban van, beégetett környezeti árnyékkal.

Koordináták (Blender): X = jobbra, -Y = előre (a kamera felé), Z = fel. Exportnál +Y fel, +Z előre.
Színnyelv: sárga-fekete csík és bíborvörös = veszély, lime = segít, sötét türkiz és acél = semleges.
"""
import json
import math
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
from characters import Creature, V3, ball, frame, grid_faces, hexc, norm, normals, place, rot, tube

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'kellek')
TAU = 2 * math.pi

LIME, TEAL, DEEP, STEEL, IRON = '#86c314', '#217f88', '#184650', '#bccad1', '#566c74'
INK, CREAM, AMBER, CRIMSON, PINK, WOOD = '#1b1420', '#fff0cf', '#ffab0a', '#c01628', '#f0528f', '#b3865a'
PAINT, METAL = ('festek', .4, 0, None, 0), ('fem', .3, .55, None, 0)  # név, érdesség, fémesség, izzás színe, ereje


def deep(color):
    """Telítettebb és sötétebb a tiszta színnél, mint az alanyoknál: az ACES tónusleképezés mosná ki."""
    return hexc(color) ** 1.25 * .92 if isinstance(color, str) else np.asarray(color, float)


# ---------------------------------------------------------------- hálóelemek: (V, F, N)
def corners(profile):
    """(sugár, z[, letörés]) töröttvonal -> [(r, z, nr, nz)]. Letörés nélkül sima átmenet, 0 = éles él, b > 0 = lekerekített él."""
    P = [(*p, None)[:3] for p in profile]
    seg = [norm(V3(b[1] - a[1], a[0] - b[0])) for a, b in zip(P, P[1:])]
    out = []
    for i, (r, z, b) in enumerate(P):
        if i in (0, len(P) - 1):
            out.append((r, z, *seg[0 if i == 0 else -1]))
        elif b is None:
            out.append((r, z, *norm(seg[i - 1] + seg[i])))
        else:
            for q, n in ((P[i - 1], seg[i - 1]), (P[i + 1], seg[i])):
                d = norm(V3(q[0] - r, q[1] - z)) * b
                out.append((r + d[0], z + d[1], *n))
    return out


def turn(profile, seg=20, arc=None, skew=0.):
    """Forgástest a Z tengely körül, lentről felfelé; arc = (kezdő, záró szög) csak egy cikket ad, a skew ferdére húzza."""
    C = corners(profile)
    if arc is None:
        ang, closed = np.arange(seg) * TAU / seg, True
    else:
        ang, closed = np.linspace(*arc, seg + 1), False
    V, N, rows = [], [], []
    for r, z, nr, nz in C:
        a = ang + skew * (z - C[0][1] + C[0][0] - r)
        one = r < 1e-6 and closed
        rows.append([len(V)] * len(ang) if one else list(range(len(V), len(V) + len(ang))))
        for t in a[:1] if one else a:
            V.append((r * math.cos(t), r * math.sin(t), z))
            N.append((0, 0, math.copysign(1, nz)) if one else (nr * math.cos(t), nr * math.sin(t), nz))
    F = []
    for (A, p), (B, q) in zip(zip(rows, C), zip(rows[1:], C[1:])):
        if p[:2] == q[:2]:
            continue
        for j in range(len(ang) if closed else len(ang) - 1):
            k = (j + 1) % len(ang)
            f = tuple(dict.fromkeys((A[j], A[k], B[k], B[j])))
            if len(f) > 2:
                F.append(f)
    return np.array(V, float), F, np.array(N, float)


def inset(o, d):
    """Zárt síkbeli sokszög befelé tolva."""
    a, b = norm(o - np.roll(o, 1, 0)), norm(np.roll(o, -1, 0) - o)
    na, nb = np.stack([-a[:, 1], a[:, 0]], 1), np.stack([-b[:, 1], b[:, 0]], 1)
    m = norm(na + nb)
    return o + m * d / np.maximum((m * na).sum(1), .45)[:, None], -m


def slab(outline, h, bevel=.03, puff=0., rings=1, side=True):
    """Lekerekített élű lap az XY síkban z = 0..h között, alja nincs; puff: párnás domborulat a közepén."""
    o = np.asarray(outline, float)
    x, y = o.T
    if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() < 0:
        o = o[::-1]
    n = len(o)
    i, out = inset(o, bevel)
    z = lambda p, v: np.column_stack([p, np.full(n, v)])
    flat = np.column_stack([out, np.zeros(n)])
    up = np.tile(V3(0, 0, 1), (n, 1))
    V, N = ([z(o, 0), z(o, h - bevel)], [flat, flat]) if side else ([z(o, 0)], [flat * .5 + up * .5])
    V.append(z(i, h))
    N.append(up)
    if puff:
        c = i.mean(0)
        for k in range(1, rings + 1):
            f = 1 - k / (rings + .6)
            V.append(z(c + (i - c) * f, h + puff * (1 - f * f)))
            N.append(up)
    m = len(V)
    V, N = np.concatenate(V), np.concatenate(N)
    F = grid_faces(m, n) + [tuple(range((m - 1) * n, m * n))]
    if puff:
        k = (m - rings - 1) * n
        N[k:] = normals(V, F)[k:]
    return V, F, norm(N)


def block(w, d, h, b=.03):
    """Tömör, lekerekített élű téglatest a középpontja körül."""
    H = V3(w, d, h) / 2
    V, N, ids = [], [], {}
    for s in np.ndindex(2, 2, 2):
        s = V3(*s) * 2 - 1
        for a in range(3):
            ids[(*s, a)] = len(V)
            V.append(s * (H - b * (np.arange(3) != a)))
            N.append(s * (np.arange(3) == a))
    F = []
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            ring = []
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[a], k[u], k[v] = s, x, y
                ring.append(tuple(float(i) for i in k))
            F.append(tuple(ids[(*k, a)] for k in ring))
            if s > 0:
                continue
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):  # az a tengellyel párhuzamos élek
                k = [0., 0., 0.]
                k[u], k[v] = float(x), float(y)
                lo, hi = list(k), list(k)
                lo[a], hi[a] = -1., 1.
                F.append((ids[(*lo, u)], ids[(*lo, v)], ids[(*hi, v)], ids[(*hi, u)]))
    F += [tuple(ids[(*map(float, V3(*s) * 2 - 1), a)] for a in range(3)) for s in np.ndindex(2, 2, 2)]
    return np.array(V), F, np.array(N)


def sweep(path, section, side=(0, 1, 0), scale=None, caps=True):
    """Keresztmetszet végighúzva egy síkbeli úton; a metszet 2. koordinátája a `side` irányba néz."""
    P, S, b = np.asarray(path, float), np.asarray(section, float), norm(V3(*side))
    T = norm(np.gradient(P, axis=0))
    s = np.ones((len(P), 2)) if scale is None else np.broadcast_to(np.asarray(scale, float).reshape(len(P), -1), (len(P), 2))
    V = np.concatenate([p + np.outer(S[:, 0] * k[0], np.cross(b, t)) + np.outer(S[:, 1] * k[1], b) for p, t, k in zip(P, T, s)])
    F = grid_faces(len(P), len(S))
    N = normals(V, F)
    # A normálvektor kifelé nézzen a metszet közepéből.
    c = np.repeat(P, len(S), 0)
    if ((V - c) * N).sum() < 0:
        N = -N
    if caps:
        n = len(S)
        for k, t in ((0, -T[0]), ((len(P) - 1) * n, T[-1])):
            F.append(tuple(range(len(V), len(V) + n)))
            V, N = np.concatenate([V, V[k:k + n]]), np.concatenate([N, np.tile(t, (n, 1))])
    return V, F, N


def oval(w, h, n=14, p=1.):
    """Ellipszis; p < 1 esetén lekerekített téglalap."""
    a = (np.arange(n) + .5) * TAU / n
    f = lambda v: np.sign(v) * np.abs(v) ** p
    return np.stack([f(np.cos(a)) * w / 2, f(np.sin(a)) * h / 2], 1)


def chevron(w, h, t):
    return np.array([(-w / 2, 0), (-w / 2, t), (0, h + t), (w / 2, t), (w / 2, 0), (0, h)], float)


def spring(r, z0, z1, turns, wire, per=12, seg=6):
    t = np.linspace(0, 1, int(turns * per) + 1)
    a = t * turns * TAU
    return tube(np.stack([r * np.cos(a), r * np.sin(a), z0 + (z1 - z0) * t], 1), wire, seg)


def bolt(r=.05, h=.05):
    return turn([(r, 0), (r, h, r * .35), (0, h)], 6)


class Shell:
    """Forgástest profilja, amelyre lapos matricát lehet csavarni: x a kerület, y a profil mentén, z kifelé."""
    def __init__(self, profile):
        C = np.array(corners(profile))
        self.C = C
        self.s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C[:, :2], axis=0), axis=1))])

    def at(self, z):
        return float(np.interp(z, self.C[:, 1], self.s))

    def wrap(self, part, z, ang=-90., lift=0.):
        V, F, N = part
        s0 = self.at(z)
        s = s0 + V[:, 1]
        r, h, nr, nz = (np.interp(s, self.s, self.C[:, i]) for i in range(4))
        k = np.hypot(nr, nz)
        nr, nz = nr / k, nz / k
        a = math.radians(ang) + V[:, 0] / np.interp(s0, self.s, self.C[:, 0])
        c, q, o = np.cos(a), np.sin(a), V[:, 2] + lift
        W = np.stack([(r + o * nr) * c, (r + o * nr) * q, h + o * nz], 1)
        t, m, n = np.stack([-q, c, 0 * c], 1), np.stack([-nz * c, -nz * q, nr], 1), np.stack([nr * c, nr * q, nz], 1)
        return W, F, N[:, :1] * t + N[:, 1:2] * m + N[:, 2:] * n


# ---------------------------------------------------------------- az elem
class Prop:
    def __init__(self, name, ground=True, reach=.6, root=None, floor=None):
        """ground: vet-e rá árnyékot a talaj; floor: mindig a talajon áll-e (ekkor az alja elhagyható)."""
        self.name, self.ground, self.reach, self.root = name, ground, reach, root or name
        self.floor = ground if floor is None else floor
        self.nodes = {}
        self.node(self.root)
        self.parts = []

    def node(self, name, at=(0, 0, 0), R=None):
        """Innentől ide kerülnek az elemek; a pont a csomópont forgáspontja."""
        if name not in self.nodes:
            self.nodes[name] = (V3(*at), np.eye(3) if R is None else R)
        self.cur = name

    def add(self, part, color, mat=PAINT, occ=None):
        """occ: mely csomópontok vetnek rá környezeti árnyékot (alapból mind)."""
        V, F, N = part
        C = color(V) if callable(color) else deep(color)
        self.parts.append((V, F, N, np.broadcast_to(C, (len(V), 3)).copy(), mat, self.cur, occ))

    def ring(self, profile, n, colors=(AMBER, INK), seg=3, skew=0., mat=PAINT, start=0., **kw):
        """Veszélycsíkos gyűrű: n pár váltakozó színű cikk."""
        for i in range(2 * n):
            a = start + i * math.pi / n
            self.add(turn(profile, seg, (a, a + math.pi / n), skew), colors[i % 2], mat, **kw)

    def eye(self, at, r, gaze, iris, lid=None, tilt=0., lidcol=TEAL, pupil=.44, ring=.76, back=2.1, seg=14, white='#fffbee'):
        """Az alanyokéval egyező szem: fehérje, sötét szélű írisz, két csillanás; lid: mennyire lóg le a szemhéj (0..1)."""
        at, R = V3(*at), frame(norm(V3(*gaze)))
        iris, black, white = deep(iris), hexc('#140d18'), hexc(white)
        ang = np.arange(seg) * TAU / seg
        for (a0, c0), (a1, c1) in (((back, white), (1.45, white)), ((1.45, white), (ring + .1, white)), ((ring + .1, iris * .2), (ring, iris * .25)),
                                   ((ring, iris * .55), (pupil, iris)), ((pupil, black), (0, black))):
            n = seg if a1 else 1
            N = np.array([(math.sin(a0) * math.cos(t), math.sin(a0) * math.sin(t), math.cos(a0)) for t in ang]
                         + [(math.sin(a1) * math.cos(t), math.sin(a1) * math.sin(t), math.cos(a1)) for t in ang[:n]])
            F = [(j, (j + 1) % seg, seg + (j + 1) % seg, seg + j) if a1 else (j, (j + 1) % seg, seg) for j in range(seg)]
            self.add(place((N, F, N), at, R, r), lambda V, c0=c0, c1=c1, n=n: np.array([c0] * seg + [c1] * n))
        for (dx, dy), s in (((-.4, .48), .26), ((.36, -.3), .12)):
            t = np.arange(8) * TAU / 8
            N = np.concatenate([np.stack([math.sin(s) * np.cos(t), math.sin(s) * np.sin(t), 0 * t + math.cos(s)], 1), [(0, 0, 1)]])
            self.add(place((N, [(j, (j + 1) % 8, 8) for j in range(8)], N), at, frame(R @ norm(V3(dx, dy, 1))), r * 1.025), (1, 1, 1), occ=())
        if lid is not None:
            pole = R @ rot(z=tilt) @ rot(x=-(136 - lid * 60)) @ V3(0, 0, 1)
            prof = [(math.sin(a) * q, math.cos(a) * q) for a, q in ((1.5, 1.), (1.53, 1.1), (1.25, 1.13), (.75, 1.12), (0, 1.12))]
            prof[-1] = (0, 1.12)
            self.add(place(turn(prof, seg), at, frame(pole, R[:, 2]), r), lidcol)

    def skull(self, put, s=1.):
        """Halálfej-matrica: put(lap) teszi a helyére, s a szélessége."""
        a = np.arange(18) * TAU / 18 + math.pi / 2
        head = np.stack([np.cos(a) * .5, np.sin(a) * .44 + .1], 1)
        jaw = head[:, 1] < -.13
        head[jaw] = np.stack([np.clip(head[jaw, 0] * 1.1, -.27, .27), np.full(jaw.sum(), -.44)], 1)
        head = head[np.concatenate([[True], np.linalg.norm(np.diff(head, axis=0), axis=1) > .03])]
        self.add(put(slab(head * s, .02 * s, .02 * s, .045 * s, 2)), CREAM)
        for x, r in ((-.2, .15), (.2, .12)):
            self.add(put(shift(slab(oval(r * 2 * s, r * 2.1 * s, 8), .075 * s, .006), x * s, .06 * s)), INK)
        for x in (-.09, .09):
            self.add(put(shift(slab(oval(.07 * s, .2 * s, 4), .055 * s, .004), x * s, -.36 * s)), INK)

    def bake(self):
        """Környezeti árnyék sugárvetéssel, a talajt is beleszámolva; az árnyék telített marad, nem szürkül."""
        i = np.arange(48) + .5
        r, ph = np.sqrt(i / 48), i * 2.39996
        dirs = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
        trees, out, reach = {}, [], self.reach
        for V, F, N, C, mat, node, occ in self.parts:
            names = tuple(self.nodes) if occ is None else tuple(occ)
            if names not in trees:
                bv, bf = [], []
                for v, f, _, _, m, nd, _ in self.parts:
                    if nd in names:
                        bf += [tuple(int(q) + len(bv) for q in g) for g in f]
                        bv += [Vector(p) for p in v]
                trees[names] = BVHTree.FromPolygons(bv, bf) if bf else None
            ao = np.ones(len(V))
            for j, (v, n) in enumerate(zip(V, N)):
                o, occl = Vector(v + n * .012), 0.
                for d in dirs @ frame(n).T:
                    hit = trees[names].ray_cast(o, Vector(d), reach) if trees[names] else (None,)
                    if hit[0] is not None:
                        occl += 1 - (hit[3] / reach) ** 1.5 * .8
                    elif self.ground and d[2] < -.15:
                        occl += .45 * max(0., 1 + v[2] / d[2] / 1.4)
                ao[j] = 1 - occl / 48
            ao = np.clip(ao * 1.08, 0, 1)[:, None]
            out.append(np.clip(C ** (1 + .45 * (1 - ao)) * (.3 + .7 * ao), 0, 1))
        return out

    def cull(self):
        """Kidobja a lapokat, amelyek a saját csomópontjuk belsejében (vagy a talpon) vannak, így sosem látszanak."""
        i = np.arange(40) + .5
        z, ph = 1 - i / 40, i * 2.39996
        dirs = np.stack([np.sqrt(1 - z * z) * np.cos(ph), np.sqrt(1 - z * z) * np.sin(ph), z], 1)
        for name in self.nodes:
            bv, bf = [], []
            for V, F, _, _, _, nd, _ in self.parts:
                if nd == name:
                    bf += [tuple(int(q) + len(bv) for q in g) for g in F]
                    bv += [Vector(p) for p in V]
            tree = BVHTree.FromPolygons(bv, bf)

            def seen(V, N, f):
                P, n = V[list(f)], norm(N[list(f)].sum(0))
                D = dirs @ frame(n).T
                for q in np.concatenate([[P.mean(0)], *(P.mean(0) * (1 - w) + q * w for w in (.5, .96) for q in (P, (P + np.roll(P, 1, 0)) / 2))]):
                    q = Vector(q + n * .004)
                    if any((not self.floor or name != self.root or d[2] > 0) and tree.ray_cast(q, Vector(d))[0] is None for d in D):
                        return True
            for k, (V, F, N, *rest) in enumerate(self.parts):
                if rest[2] == name:
                    F = [f for f in F if seen(V, N, f)]
                    used = np.unique([i for f in F for i in f]).astype(int)
                    new = dict(zip(used.tolist(), range(len(used))))
                    self.parts[k] = (V[used], [tuple(new[int(i)] for i in f) for f in F], N[used], rest[0][used], *rest[1:])
        self.parts = [q for q in self.parts if q[1]]

    def export(self):
        colors, obs = self.bake(), {}
        self.parts = [(*q[:3], C, *q[4:]) for q, C in zip(self.parts, colors)]
        self.cull()
        colors = [q[3] for q in self.parts]
        for name, (at, R) in self.nodes.items():
            Vs, Fs, Ns, Cs, Ms, mats, k, me = [], [], [], [], [], [], 0, None
            for (V, F, N, _, mat, node, _), C in zip(self.parts, colors):
                if node != name:
                    continue
                if mat not in mats:
                    mats.append(mat)
                for f in F:  # a körüljárást a megadott normálvektorhoz igazítja
                    p = V[list(f)]
                    if np.cross(p, np.roll(p, -1, 0)).sum(0) @ N[list(f)].sum(0) < 0:
                        f = f[::-1]
                    Fs.append(tuple(int(i) + k for i in f))
                Ms += [mats.index(mat)] * len(F)
                Vs.append((V - at) @ R); Ns.append(N @ R); Cs.append(C)
                k += len(V)
            if Vs:
                me = bpy.data.meshes.new('halo_' + name)  # a motor a spin_ kezdetű csomópontokat forgatja, a hálót ne
                me.from_pydata(np.concatenate(Vs), [], Fs)
                for m in mats:
                    me.materials.append(material(m))
                me.polygons.foreach_set('material_index', Ms)
                me.polygons.foreach_set('use_smooth', [True] * len(Fs))
                C = np.concatenate(Cs)
                ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
                ca.data.foreach_set('color', np.column_stack([C, np.ones(len(C))]).ravel())
                me.color_attributes.active_color = ca
                me.color_attributes.render_color_index = 0
                me.update()
                me.normals_split_custom_set_from_vertices(np.concatenate(Ns).tolist())
            ob = obs[name] = bpy.data.objects.new(name, me)
            bpy.context.scene.collection.objects.link(ob)
            ob.matrix_basis = Matrix.Translation(at) @ Matrix(R).to_4x4()
            if name != self.root:
                ob.parent = obs[self.root]
        path = os.path.join(OUT, self.name + '.glb')
        os.makedirs(OUT, exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_vertex_color='MATERIAL',
            export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False, export_apply=False)
        return path


def shift(part, x=0., y=0., z=0.):
    return part[0] + V3(x, y, z), part[1], part[2]


def material(spec):
    name, rough, metal, glow, power = spec
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Color'
    nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value, bs.inputs['Metallic'].default_value = rough, metal
    if glow:
        bs.inputs['Emission Color'].default_value = (*hexc(glow), 1)
        bs.inputs['Emission Strength'].default_value = power
    m.use_backface_culling = True
    return m


# ---------------------------------------------------------------- a tizenkét elem
def bumper():
    """Rugós flipper-gomba: a kalapjából kinövő óriásszemmel bámulja, akit mindjárt visszapattint."""
    p = Prop('bumper')
    p.add(turn([(.9, 0), (.9, .12, .04), (.6, .15, .02), (.56, .06)], 24), TEAL)
    for i in range(8):
        a = (i + .5) * TAU / 8
        p.add(place(bolt(.055, .04), (.75 * math.cos(a), .75 * math.sin(a), .125)), STEEL, METAL)
    p.node('mozgo', (0, 0, .1))
    p.add(turn([(.44, .06), (.36, .3), (.4, .56)], 14), INK)
    p.add(spring(.47, .13, .5, 2.5, .07, 14), STEEL, METAL)
    prof = [(.4, .5), (.7, .47), (.86, .56), (.87, .66), (.8, .8), (.62, .94), (.36, 1.02), (0, 1.03)]
    cap = Shell(prof)
    pink, dark = deep('#ee4a8b'), deep('#a3205c')
    p.add(turn(prof, 26), lambda V: dark + (pink - dark) * np.clip((V[:, 2:] - .5) / .2, 0, 1))
    for a, z, r in ((-158, .72, .13), (-22, .74, .15), (25, .7, .17), (72, .78, .15), (115, .7, .13), (160, .78, .16), (-128, .9, .08)):
        t = math.radians(a)
        s = cap.at(z)
        q = [np.interp(s, cap.s, cap.C[:, i]) for i in range(4)]
        n = V3(q[2] * math.cos(t), q[2] * math.sin(t), q[3])
        p.add(place(turn([(1, -.1), (.72, .3), (0, .42)], 10), (q[0] * math.cos(t), q[0] * math.sin(t), q[1]), frame(n), (r, r, r * .55)), CREAM)
    # Vigyor a kalap peremén
    u = np.linspace(-1, 1, 9)
    lip = np.concatenate([np.stack([u * .36, .1 * u ** 2 + .02], 1), np.stack([u * .36, .1 * u ** 2 + .02 - .17 * np.sqrt(1 - u ** 2)], 1)[-2:0:-1]])
    p.add(cap.wrap(slab(lip * 1.14 + (0, .012), .03, .025, .0, side=True), .63), dark * 1.2)
    p.add(cap.wrap(slab(lip, .038, .012), .63), '#3a0a1c')
    for x, w in ((-.13, .11), (.02, .13), (.17, .1)):
        p.add(cap.wrap(shift(slab(oval(w, .1, 8, .5), .07, .025), x, -.012), .63), CREAM)
    at = (0, -.06, .93)
    p.add(place(tube(np.stack([.36 * np.cos(np.arange(16) * TAU / 16), .36 * np.sin(np.arange(16) * TAU / 16), np.zeros(16)], 1), .075, 6, True),
                (0, -.05, 1.0), rot(x=8)), pink * .8)
    p.eye(at, .36, (0, -.62, .8), '#23a6a0', lid=.3, tilt=-14, lidcol='#c22f70', seg=18)
    return p


def rugo():
    """Ugrópárna. A rugó a tető alatt lóg (nyugalomban a padló alatt), így felfelé tolva kihúzódik a tálból."""
    p = Prop('rugo')
    p.add(turn([(.95, 0), (.95, .13, .04), (.84, .15, .02), (.82, .03, .01), (0, .02)], 28), lambda V: np.where(np.hypot(V[:, :1], V[:, 1:2]) > .83, deep(TEAL), deep(INK)), occ=('rugo',))
    for i in range(6):
        a = (i + .5) * TAU / 6
        p.add(place(bolt(.05, .035), (.89 * math.cos(a), .89 * math.sin(a), .135)), CREAM)
    p.node('mozgo', (0, 0, .15))
    p.add(turn([(.5, .1), (.74, .1), (.8, .15, .03), (.8, .23, .04), (.68, .27), (0, .28)], 28), LIME, occ=('mozgo',))
    p.add(turn([(.812, .15), (.83, .165), (.83, .195), (.812, .21)], 28), CREAM, occ=('rugo',))
    for y, k in ((.02, 1.), (-.42, .8)):
        p.add(shift(slab(chevron(.86 * k, .3 * k, .24 * k), .036, .02), 0, y, .264), CREAM)
    p.add(spring(.46, -.68, .12, 3.6, .075, 13), STEEL, METAL, occ=())
    return p


def hordo():
    """Robbanó mérgező hordó, középponti origóval: csíkos öv, halálfej, kicsurgó lötty és égő kanóc."""
    p = Prop('hordo', ground=False, reach=.4)
    red, dark = CRIMSON, deep(CRIMSON) * .55
    p.add(turn([(0, -.46), (.36, -.46, 0), (.38, -.5, .01), (.45, -.5, .025), (.46, -.42, .02), (.435, -.41)], 24), dark)
    p.add(turn([(.44, -.42), (.465, -.32), (.472, -.24)], 24), red)
    p.ring([(.46, -.24), (.487, -.24, .01), (.487, .12, .01), (.46, .12)], 6, seg=2, skew=1.1)
    p.add(turn([(.472, .12), (.466, .18), (.445, .27)], 24), red)
    p.add(turn([(.44, .25), (.465, .26, .02), (.46, .33, .025), (.395, .33, .02), (.385, .28)], 24), dark)
    p.add(turn([(.4, .275), (.2, .285), (0, .29)], 20), dark * .45)
    goo = '#8fe010'
    shell = Shell([(.44, -.42), (.47, -.3), (.481, -.23), (.481, .11), (.47, .18), (.462, .29), (.46, .33)])
    a = np.arange(16) * TAU / 16
    for side in (-90, 90):
        p.add(shell.wrap(slab(np.stack([np.cos(a), np.sin(a)], 1) * .25, .01, .006, .006, 1), -.06, side), INK)
        p.skull(lambda s: shell.wrap(s, -.06, side, .012), .4)
    # Lötty folyik a peremen át
    drip = np.array([(-.13, .1), (-.125, -.03), (-.1, -.2), (-.06, -.22), (-.035, -.07), (.0, -.03), (.02, -.12), (.055, -.13), (.075, -.02), (.12, .02), (.12, .1)])
    for g, k, m in ((-140, 1.05, 1), (28, 1.1, -1)):
        p.add(shell.wrap(slab(drip * (k * m, k), .03, .024, .01, 1), .245, g), goo)
        t = math.radians(g)
        p.add(shift(slab(oval(.24, .17, 10, .8) @ rot(z=g + 90)[:2, :2].T, .025, .02, .01, 1), .4 * math.cos(t), .4 * math.sin(t), .32), goo)
    # Tekergő kanóc, a végén nagy szikra: a kamera felől nézve robbanásjel a sötét fedélen
    t = np.linspace(0, 1, 9)
    p.add(tube(np.stack([.3 * np.cos(.6 + t * 4), .27 * np.sin(.6 + t * 4), .3 + .06 * t], 1) * np.stack([1 - .6 * t ** 3, 1 - .6 * t ** 3, 0 * t + 1], 1), .035, 6), CREAM)
    tip, spark = V3(0, -.02, .35), ('szikra', .4, 0, '#ff8a10', .7)
    for n, r0, r1, z, h, c, w in ((11, .16, .3, 0, .07, '#ff6a08', .1), (9, .1, .2, .06, .05, '#ffd021', .5)):
        k = np.arange(2 * n)
        o = np.stack([np.cos((k + w) * math.pi / n), np.sin((k + w) * math.pi / n)], 1) * np.where(k % 2, r0, r1 * (1 + .12 * np.sin(k * 2)))[:, None]
        p.add(shift(slab(o, h, .03, .02, 1), *(tip + V3(0, 0, z - .03))), c, spark)
    p.add(shift(turn([(.09, -.01), (.07, .03), (0, .045)], 8), *(tip + V3(0, 0, .09))), '#fffbe0', spark)
    return p


def lada():
    """Mintaláda: a léckék résén két rossz szem és pár ujj kandikál ki, felül is néz valaki."""
    p = Prop('lada', reach=.5, floor=False)
    dark = deep('#3b2320')
    p.add(shift(block(1.16, 1.12, 1.3, .02), 0, .02, .67), dark * .5)
    wood = deep(WOOD)
    tone = lambda i: wood * (1 - .11 * (i * 7 % 3))
    fr = lambda a: rot(z=a) @ rot(x=90)
    n = 0
    for face in range(4):
        R = rot(z=90 * face) @ rot(x=90)
        for k, (y, h) in enumerate(((.25, .25), (.5, .23), (1.19, .15)) if face == 0 else ((.28, .3), (.6, .31), (.91, .28), (1.18, .24))):
            n += 1
            w = 1.2
            p.add(place(slab([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], .1, .03), R @ V3(0, y, .57), R @ rot(z=[-1.2, .8, 0, 1][n % 4])), tone(n))
        holes = ((-.2, .5), (.25, .49), (.0, .25)) if face == 0 else ((-.3, .6), (0, .6), (.3, .6), (0, 1.17))
        for x, y in holes:
            p.add(place(slab(oval(.17, .17, 10), .012, .01), R @ V3(x, y, .672), R), INK)
    # Fedél: középen nyílás a harmadik szemnek
    for i, (x, y, w, d) in enumerate(((0, .43, 1.2, .27), (-.42, .08, .4, .4), (.42, .08, .4, .4), (0, -.28, 1.2, .29), (0, -.53, 1.2, .16))):
        p.add(shift(slab([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], .1, .03), x, y, 1.29), tone(i + 1))
    for x, y in ((-.42, .43), (.42, .43), (-.42, -.28), (0, -.28), (.42, -.28)):
        p.add(shift(slab(oval(.15, .15, 10), .012, .01), x, y, 1.386), INK)
    # Élvasalás
    b = .14
    for x in (-1, 1):
        for y in (-1, 1):
            p.add(shift(block(b, b, 1.32, .03), x * (.7 - b / 2), y * (.7 - b / 2), .66), TEAL)
            for z in (b / 2, 1.4 - b / 2):
                if z > .7: p.add(shift(block(b * 1.16, b * 1.16, b * 1.16, .035), x * (.7 - b * .58), y * (.7 - b * .58), .7 + (1 if z > .7 else -1) * (.7 - b * .58)), STEEL, METAL)
        for z in (b / 2, 1.4 - b / 2):
            p.add(shift(block(1.12, b, b, .03), 0, x * (.7 - b / 2), z), TEAL)
            p.add(shift(block(b, 1.12, b, .03), x * (.7 - b / 2), 0, z), TEAL)
    p.eye((-.2, -.46, .85), .235, (.12, -.85, .6), '#8fd419', lid=.35, tilt=14, lidcol='#6d43a3', seg=14)
    p.eye((.22, -.5, .83), .185, (-.1, -.85, .6), '#e0452e', lid=.15, tilt=-10, lidcol='#6d43a3', seg=12)
    p.eye((0, .08, 1.195), .19, (0, -.5, 1), '#2aa3b0', lid=.1, tilt=8, lidcol='#6d43a3', seg=12)
    for x in (-.52, -.44, .45, .53):
        p.add(tube([(x, -.6, .63), (x, -.665, .655), (x, -.672, .55)], .036, 5), '#8d5ac6')
    return p


def kar():
    """Söprögető kar: csíkos hurkasor rugón ülő bokszkesztyűvel, közepén unott, félszemű motorral."""
    p = Prop('kar', root='kar_gyoker', reach=.6)
    p.node('motor')
    p.add(turn([(.9, 0), (.9, .07, .03), (.8, .1)], 24), INK)
    p.add(turn([(.6, .06), (.6, .72)], 16), INK)
    prof = [(.78, .74), (.86, .78, .03), (.84, .9), (.7, 1.08), (.4, 1.19), (0, 1.22)]
    p.add(turn(prof, 24), TEAL)
    for i in range(6):
        a = i * TAU / 6 + math.pi / 6 + math.pi
        p.add(place(bolt(.06, .05), (.78 * math.cos(a), .78 * math.sin(a), .96), frame(V3(math.cos(a), math.sin(a), .9))), STEEL, METAL)
    p.add(place(tube(np.stack([.35 * np.cos(np.arange(14) * TAU / 14), .35 * np.sin(np.arange(14) * TAU / 14), np.zeros(14)], 1), .065, 6, True),
                (0, -.09, 1.06), rot(x=14)), STEEL, METAL)
    p.eye((0, -.1, .985), .38, (0, -.6, .8), '#ef8a1c', lid=.32, tilt=8, lidcol=DEEP, seg=16)
    p.node('kar')
    p.ring([(.62, .1), (.87, .12, .04), (.87, .7, .04), (.62, .73)], 7, seg=2, skew=.9)
    n, L0, L1 = 13, .8, 7.0
    sec = oval(.75, .6, 12, .72)
    for i in range(n):
        a, b = L0 + (L1 - L0) * i / n, L0 + (L1 - L0) * (i + 1) / n
        y = np.linspace(a, b, 4)
        V, F, N = sweep(np.stack([0 * y, -y, 0 * y + .375], 1), sec, (1, 0, 0), [.9, 1, 1, .9], caps=i == n - 1)
        V[:, 1] -= V[:, 0] * .5  # ferde csíkok
        p.add((V, F, N), (AMBER, INK)[i % 2])
    pole = lambda part, y: place(part, (0, -y, .375), rot(x=90))
    p.add(pole(turn([(.24, 0), (.34, .04, .03), (.34, .2, .04), (0, .22)], 14), 6.95), STEEL, METAL)
    p.add(pole(spring(.21, 0, .85, 3.6, .055, 11, 5), 7.12), STEEL, METAL)
    # Bokszkesztyű: távolságmezőből, mint az alanyok; hossztengelye Z, a játékbeli méret kétszeresében
    g = Creature(CRIMSON)
    g.ell((0, 0, 1.55), (.8, .72, .85), 'root')
    g.ell((.1, 0, .95), (.68, .66, .6), 'root', .3)
    g.ell((.06, .0, 1.9), (.78, .7, .5), 'root', .2)
    g.cap((-.68, -.1, .85), (-.86, -.2, 1.6), .24, .27, 'root', .1)
    V, F, N = g.surface(590)
    V, N = V * (.52, .5, .56), norm(N / V3(.52, .5, .56))
    h = V[:, 1].max() - V[:, 1].min()
    V[:, 1] = (V[:, 1] - V[:, 1].min()) / h * .74 - .37
    V[:, 2] += 9.4 - 7.72 - V[:, 2].max()
    p.add(pole((V, F, N), 7.72), lambda V: np.tile(deep('#cf2030'), (len(V), 1)))
    p.add(pole(turn([(.2, 0), (.3, .02, .03), (.31, .3, .05), (.2, .34)], 14), 7.9), CREAM)
    return p


def gozfuvoka():
    """Gőzfúvóka: izzó rács, a közepén csapófedél gőzjellel. A fedél zsanérja hátul van: rotation.x < 0 nyitja."""
    p = Prop('gozfuvoka', reach=.25)
    p.ring([(.9, 0), (.89, .055, .025), (.7, .075, .02), (.67, .02)], 8, seg=3)
    glow = ('izzas', .5, 0, '#ff3a08', .6)
    # Középen sötét kürtő (csak nyitott fedélnél látszik), körülötte izzás
    heat = {.7: '#c02a04', .55: '#f07010', .42: '#ffa01c', .3: '#5a0c04', 0: '#200404'}
    p.add(turn([(r, .012 + (.7 - r) * .005) for r in heat], 20),
          lambda V: np.array([hexc(heat[min(heat, key=lambda r: abs(r - q))]) for q in np.hypot(V[:, 0], V[:, 1])]), glow, occ=())
    for i in range(10):
        a = i * 36 + 18
        p.add(place(slab([(.3, -.035), (.71, -.05), (.71, .05), (.3, .035)], .045, .015), (0, 0, .012), rot(z=a)), DEEP, occ=('gozfuvoka',))
    p.node('mozgo', (0, .4, .055))
    p.add(turn([(.33, .045), (.42, .05), (.42, .078, .015), (.36, .088), (0, .09)], 22), STEEL, METAL, occ=())
    p.add((*turn([(.4, .05), (0, .05)], 22)[:2], np.tile(V3(0, 0, -1), (23, 1))), IRON, METAL, occ=())  # az alja, nyitott állapothoz
    p.add(shift(block(.3, .1, .05, .02), 0, .4, .065), INK, occ=())
    for x in (-.17, 0, .17):
        t = np.linspace(-1, 1, 8)
        V, F, N = tube(np.stack([x + .045 * np.sin(t * 3.4), t * .2 - .02, 0 * t], 1), .034, 5)
        p.add((V * (1, 1, .35) + V3(0, 0, .088), F, N), CRIMSON, occ=())
    return p


def magnes():
    """Függő óriáspatkó: acél pólusain villám, rajta ragadt csavarok és egy kanál."""
    p = Prop('magnes', ground=False, reach=.5)
    a = np.linspace(0, math.pi, 11)
    path = np.concatenate([[(.7, .42)], np.stack([.7 * np.cos(a), 1.12 + .7 * np.sin(a)], 1), [(-.7, .42)]])
    path = np.stack([path[:, 0], 0 * path[:, 0], path[:, 1]], 1)
    sec = oval(.6, .62, 14, .55)
    p.add(sweep(path, sec, (0, 1, 0), caps=False), '#b8152e')
    for s in (-1, 1):
        z = np.array([0, .03, .4, .43, .43])
        p.add(sweep(np.stack([0 * z + s * .7, 0 * z, z + np.array([0, 0, 0, 0, .001])], 1), sec, (0, 1, 0), [.9, 1, 1, .96, .6]), STEEL, METAL)
        bolt_ = np.array([(.04, .17), (-.09, -.02), (-.01, -.02), (-.05, -.17), (.09, .03), (.01, .03)]) * 1.0
        p.add(place(slab(bolt_ * (1, 1.), .03, .012), (s * .7, -.3, .21), rot(x=90)), AMBER)
    p.eye((-.3, -.3, 1.72), .22, (.15, -1, .55), '#23a6a0', lid=.35, tilt=16, lidcol='#8c1230', seg=14)
    p.eye((.28, -.3, 1.76), .16, (-.1, -1, .6), '#e8a51c', lid=.2, tilt=-12, lidcol='#8c1230', seg=12)
    # Kampó és lánc
    p.add(shift(turn([(.24, 0), (.24, .12, .04), (.1, .16, .02), (.1, .2)], 12), 0, 0, 2.08), DEEP)
    t = np.arange(12) * TAU / 12
    p.add(shift(tube(np.stack([.15 * np.cos(t), 0 * t, .15 * np.sin(t)], 1), .05, 6, True), 0, 0, 2.38), STEEL, METAL)
    # Odaragadt vacak
    tilt = frame(V3(.35, -1, .5))
    p.add(place(turn([(.11, 0), (.11, .09, .02), (0, .09)], 6), (.74, -.27, .62), tilt), IRON, METAL)
    p.add(place(turn([(.05, .08), (.05, .3, .015), (0, .3)], 7), (.74, -.27, .62), tilt), STEEL, METAL)
    p.add(place(turn([(.055, 0), (.06, .05, .01), (.115, .05, .015), (.115, 0)][::-1], 6), (-.58, -.3, .56), frame(V3(-.3, -1, .1))), IRON, METAL)
    return p


def ventilator():
    """Óriásventilátor +Z felé fúj; a rácsra kötött szalagok mutatják a szél irányát."""
    p = Prop('ventilator')
    p.add(turn([(.62, 0), (.62, .1, .05), (.3, .18), (.12, .3), (.1, .34)], 20), TEAL)
    p.ring([(.655, 0), (.655, .06, .02), (.6, .1)], 8, seg=2)
    p.add(turn([(.085, .25), (.085, .72)], 10), STEEL, METAL)
    H, at = rot(x=-14), V3(0, 0, 1.5)  # a fej kicsit fölfelé néz, hogy a magas kamerából is látsszon a lapát
    back = lambda part: place(part, at, H @ rot(x=-90))  # helyi Z = hátra
    head = lambda part: place(part, at, H)
    p.add(back(turn([(.8, -.2), (.86, -.22), (.9, -.17), (.9, .17), (.86, .22), (.8, .2), (.79, 0), (.8, -.2)], 26)), TEAL)
    p.add(back(turn([(.13, .1), (.22, .12), (.24, .34), (.17, .46), (0, .48)], 14)), DEEP)
    ringed = lambda r, w, y, seg: back(tube(np.stack([r * np.cos(np.arange(seg) * TAU / seg), r * np.sin(np.arange(seg) * TAU / seg), np.full(seg, y)], 1), w, 5, True))
    for i in range(3):
        d = rot(y=120 * i + 60) @ V3(0, 0, 1)
        p.add(head(tube([V3(0, .16, 0) + d * .1, V3(0, .16, 0) + d * .84], .045, 5, caps=False)), DEEP)
    p.add(ringed(.48, .03, -.24, 18), CREAM)
    for i in range(6):
        d = rot(y=60 * i + 30) @ V3(0, 0, 1)
        p.add(head(tube([V3(0, -.27, 0) + d * .1, V3(0, -.25, 0) + d * .48, V3(0, -.19, 0) + d * .84], .03, 4, caps=False)), CREAM)
    p.add(head(place(turn([(.15, 0), (.15, .05, .02), (0, .08)], 12), (0, -.25, 0), rot(x=90))), AMBER)
    for d, c, l in ((-72, PINK, .95), (-32, CREAM, .8), (64, PINK, 1.0)):
        o = at + H @ (V3(0, -.2, 0) + rot(y=d) @ V3(0, 0, .86))
        t = np.linspace(0, 1, 10)
        P = o + np.stack([.04 * np.sin(t * 9 + d), -t * l, .1 * np.sin(t * 9 + d) * t - .03 * t], 1)
        p.add(sweep(P, oval(.03, .14, 6), (1, 0, 0), np.stack([1 + 0 * t, .5 + t * .6], 1)), c)
    p.node('spin_lapat', at, H @ rot(x=90))  # a helyi Z előre néz -> exportban ez a helyi Y
    fwd = lambda part: place(part, at, H @ rot(x=90))
    p.add(fwd(turn([(.19, -.1), (.19, .07, .05), (0, .1)], 14)), IRON, METAL)
    blade = np.array([(.1, -.08), (.42, -.26), (.66, -.22), (.72, -.02), (.62, .18), (.36, .17), (.1, .09)])
    for i in range(4):
        for up in (1, -1):  # mindkét oldala
            V, F, N = slab(blade, .035, .025, .03, 1)
            V, N = V * (1, 1, up), N * (1, 1, up)
            R = rot(z=90 * i + 20) @ rot(x=-24)
            p.add(fwd(place((V, F, N), (0, 0, 0), R)), CRIMSON if i == 0 else LIME)
    return p


def kapu():
    """Leadó csúszda: jóindulatú zöld száj, nyelvén befelé mutató nyilak."""
    p = Prop('kapu')
    a = np.linspace(0, math.pi, 11)
    path = np.concatenate([[(1.0, 0), (1.0, .5)], np.stack([1.0 * np.cos(a), .98 + .88 * np.sin(a)], 1), [(-1.0, .5), (-1.0, 0)]])
    path = np.stack([path[:, 0], 0 * path[:, 0] - .02, path[:, 1]], 1)
    green = deep('#74ba12')
    p.add(sweep(path, oval(.6, 1.12, 16, .62), (0, 1, 0), caps=False), lambda V: green * (.62 + .45 * np.clip(V[:, 2:] / 1.8, 0, 1)))
    # Hátfal: sötét torok, kívülről zöld púp
    arch = np.concatenate([[(.8, 0)], np.stack([.8 * np.cos(a), .98 + .72 * np.sin(a)], 1), [(-.8, 0)]])
    p.add(place(slab(arch, .06, .02), (0, .3, 0), rot(x=90)), lambda V: deep('#8c1238') * np.clip(1.2 - V[:, 2:] / 1.4, .25, 1), occ=())
    p.add(place(slab(arch * (1.02, 1.02), .3, .2, .06, 2), (0, .28, 0), rot(z=180) @ rot(x=90)), green * .7)
    # Nyelv
    y = np.linspace(.26, -.5, 7)
    p.add(sweep(np.stack([0 * y, y, .13 - .05 * np.cos((y + .1) * 4)], 1), oval(.16, 1.16, 12, .8), (1, 0, 0), np.stack([np.ones(7), [1, 1, 1, 1, .98, .88, .6]], 1)), PINK)
    for q in (.02, -.3):
        p.add(shift(slab(chevron(.5, .15, .13), .03, .015), 0, q - .06, .17 if q < 0 else .15), CREAM)
    for x, w, l in ((-.42, .26, .26), (-.12, .28, .32), (.2, .26, .24), (.47, .2, .22)):
        V, F, N = ball(8, 6, .55)
        p.add(place((V, F, N), (x, -.36, 1.5 - abs(x) * .22), rot(y=x * 14), (w / 2, .09, l / 2 + .06)), CREAM)
    p.eye((-.52, -.1, 2.12), .36, (.12, -.8, .55), '#2a8fd0', lid=.12, tilt=10, lidcol='#4d8a12', seg=16)
    p.eye((.44, -.1, 2.24), .36, (-.05, -.8, .62), '#e0762a', lid=.2, tilt=-8, lidcol='#4d8a12', seg=16)
    return p


def akna():
    """Taposóakna nagy vörös gombbal; a gomb a pajkos halálfejével együtt süllyed."""
    p = Prop('akna', reach=.3)
    p.add(turn([(.5, 0), (.5, .07, .025), (.46, .085)], 20), INK)
    p.ring([(.47, .075), (.35, .17, .02), (.32, .17)], 5, seg=3)
    p.add(turn([(.345, .16), (.345, .2, .02), (.29, .2, .015), (.28, .1)], 18), STEEL, METAL)
    p.add(turn([(.3, .12), (0, .12)], 12), INK)
    p.node('mozgo', (0, 0, .12))
    prof = [(.265, .1), (.265, .19), (.235, .235), (.14, .265), (0, .275)]
    p.add(turn(prof, 18), '#dc1f26', occ=('mozgo',))
    q = Shell(prof)

    def drape(s):
        V, F, N = s
        r = np.hypot(V[:, 0], V[:, 1])
        return V + np.outer(np.interp(-r, -q.C[:, 0], q.C[:, 1]), (0, 0, 1)), F, N
    p.skull(drape, .36)
    return p


def fureszlap():
    """Körfűrész egy megvadult porszívón: a lap vízszintes, így bármerre mehet és felülről is teljes kör."""
    p = Prop('fureszlap')
    p.add(turn([(.6, .06), (.74, .1, .04), (.76, .3, .06), (.4, .36)], 24), DEEP)
    p.ring([(.775, .12), (.785, .14, .01), (.785, .25, .01), (.775, .27)], 8, seg=2, skew=.9)
    for i in range(4):
        d = rot(z=45 + 90 * i) @ V3(1, 0, 0)
        p.add(place(turn([(0, -.07), (.15, -.07, .03), (.15, .07, .03), (0, .07)], 10), d * .66 + V3(0, 0, .15), rot(y=90)), INK)
    red, dark = '#c41c2b', deep('#c41c2b') * .5
    p.add(turn([(.42, .5), (.43, .56, .03), (.4, .7), (.28, .84), (.1, .9), (0, .905)], 20), red)
    p.add(turn([(.36, .4), (.36, .54)], 12), INK)
    p.eye((-.17, -.24, .72), .19, (.05, -.8, .6), '#f2b81e', lid=.5, tilt=-24, lidcol=dark, seg=12, pupil=.36)
    p.eye((.17, -.24, .72), .16, (-.05, -.8, .6), '#f2b81e', lid=.5, tilt=24, lidcol=dark, seg=12, pupil=.36)
    p.node('spin_lapat', (0, 0, .45))
    n, o = 11, []
    for i in range(n):
        for da, r in ((0, .76), (.3, .8), (.62, .93), (.82, .995), (.96, .97), (1.0, .82)):
            t = (i + da) * TAU / n
            o.append((r * math.cos(t), r * math.sin(t)))
    steel, tip, jam = deep('#aebcc4'), deep('#f4f8fa'), deep('#d4152e')

    def paint(V):
        r = np.hypot(V[:, 0], V[:, 1])[:, None]
        C = steel + (tip - steel) * np.clip((r - .78) / .15, 0, 1)
        t = np.arctan2(V[:, 1], V[:, 0]) / TAU * n % n
        return np.where((r > .85) & ((np.floor(t) % 5 == 0))[:, None], jam, C)
    V, F, N = slab(o, .07, .025)
    # A lap teteje több gyűrűből, hogy az árnyék és a szín szépen fusson rajta
    F = F[:-1]
    k = len(V)
    i, _ = inset(np.array(o), .025)
    V = np.concatenate([V, np.column_stack([norm(i) * .62, np.full(len(i), .07)]), np.column_stack([norm(i) * .4, np.full(len(i), .08)])])
    N = np.concatenate([N, np.tile(V3(0, 0, 1), (2 * len(i), 1))])
    F += grid_faces(3, len(i), k - len(i))
    p.add(shift((V, F, N), 0, 0, .41), paint, METAL)
    p.add((np.column_stack([np.array(o), np.full(len(o), .41)]), [tuple(range(len(o)))], np.tile(V3(0, 0, -1), (len(o), 1))), steel * .5, METAL)
    for i in range(5):
        p.add(place(slab(oval(.1, .2, 8) + (.6, 0), .008, .006), (0, 0, .478), rot(z=72 * i)), INK)
    return p


def jelzolampa():
    """Figyelmeztető lámpa: a 'feny' anyagot (izzás) a motor fényesíti."""
    p = Prop('jelzolampa', reach=.3)
    p.add(turn([(.25, 0), (.25, .05, .02), (.235, .06)], 16), INK)
    p.ring([(.235, .055), (.22, .2), (.21, .21)], 5, seg=2, skew=1.2)
    p.add(turn([(.2, .2), (.235, .21, .015), (.235, .27, .015), (.18, .28)], 16), STEEL, METAL)
    lamp = ('feny', .15, 0, '#ff4a0a', .35)
    lo, hi = hexc('#c01a04'), hexc('#ff6212')
    p.add(turn([(.19, .26), (.2, .45), (.195, .6), (.165, .73), (.1, .81), (0, .84)], 16), lambda V: lo + (hi - lo) * np.clip((V[:, 2:] - .3) / .5, 0, 1), lamp, occ=())
    for i in range(4):
        d = rot(z=90 * i + 45) @ V3(1, 0, 0)
        p.add(tube([d * r + V3(0, 0, z) for r, z in ((.215, .25), (.225, .45), (.212, .65), (.15, .81), (.04, .875))], .022, 5, caps=False), DEEP)
    p.add(turn([(.07, .85), (.075, .88, .01), (0, .9)], 10), DEEP)
    return p


# ---------------------------------------------------------------- ellenőrzés
#        méret (x, y, z a játékban), háromszögkeret, elvárt csomópontok
SPEC = {
    bumper: ((1.8, 1.3, 1.8), 2500, {'mozgo'}),
    rugo: ((1.9, .3, 1.9), 2500, {'mozgo'}),
    hordo: ((1, 1, 1), 2500, set()),
    lada: ((1.4, 1.4, 1.4), 2500, set()),
    kar: ((1.8, 1.4, 10.3), 3500, {'motor', 'kar'}),
    gozfuvoka: ((1.8, .1, 1.8), 2500, {'mozgo'}),
    magnes: ((2, None, None), 2500, set()),
    ventilator: ((1.8, 2.4, None), 2500, {'spin_lapat'}),
    kapu: ((2.6, 2.6, 1.2), 2500, set()),
    akna: ((1, .3, 1), 2500, {'mozgo'}),
    fureszlap: ((2, None, 2), 2500, {'spin_lapat'}),
    jelzolampa: ((.5, .9, .5), 2500, set()),
}


def read(path):
    """A GLB beolvasása: csomópontonkénti világtér-pontok és összesítők, a fájl nyers bájtjaiból."""
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    g, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    A, points, tris = g['accessors'], {}, 0

    def visit(i, M):
        nonlocal tris
        nd = g['nodes'][i]
        q = nd.get('rotation', (0, 0, 0, 1))
        M = M @ Matrix.LocRotScale(nd.get('translation', (0, 0, 0)), Matrix.Identity(3).to_quaternion().__class__((q[3], *q[:3])), nd.get('scale', (1, 1, 1)))
        P = [np.zeros((0, 3))]
        for pr in g['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else ():
            a = A[pr['attributes']['POSITION']]
            bv = g['bufferViews'][a['bufferView']]
            P.append(np.frombuffer(blob, '<f4', a['count'] * 3, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3))
            tris += A[pr['indices']]['count'] // 3
        points[nd['name']] = np.concatenate(P) @ np.array(M.to_3x3()).T + np.array(M.translation)
        for c in nd.get('children', ()):
            visit(c, M)
    for i in g['scenes'][0]['nodes']:
        visit(i, Matrix.Identity(4))
    return g, points, tris, len(raw)


def check(fn, path):
    size, budget, wanted = SPEC[fn]
    g, points, tris, nbytes = read(path)
    P = np.concatenate(list(points.values()))
    if fn is rugo:  # a rugó nyugalomban szándékosan a padló alatt van
        P = P[P[:, 1] > -1e-4]
    lo, hi = P.min(0), P.max(0)
    prims = [q for m in g['meshes'] for q in m['primitives']]
    mats = [m['name'] for m in g['materials']]
    print(f'{fn.__name__:11} tris {tris:5} KB {nbytes / 1024:5.1f} min {lo.round(3)} max {hi.round(3)} méret {(hi - lo).round(3)}',
          'rajzolás', len(prims), 'anyag', mats, 'csomópont', list(points))
    bad = []
    if tris > budget or nbytes > 200 * 1024 or len(mats) > 3: bad.append('keret')
    if not wanted <= set(points): bad.append('csomópont')
    if not all('COLOR_0' in q['attributes'] and 'TEXCOORD_0' not in q['attributes'] for q in prims): bad.append('COLOR_0')
    if any(k in g for k in ('textures', 'images', 'animations', 'cameras', 'skins')) or 'KHR_lights_punctual' in g.get('extensionsUsed', ()): bad.append('tiltott elem')
    if any(m.get('alphaMode', 'OPAQUE') != 'OPAQUE' or m.get('doubleSided') or m['pbrMetallicRoughness'].get('baseColorFactor', [1] * 4) != [1] * 4 for m in g['materials']): bad.append('anyag')
    for k, (want, got) in enumerate(zip(size, hi - lo)):
        if want and (got > want + .005 if fn is gozfuvoka and k == 1 else abs(got / want - 1) > .05): bad.append(f'{"xyz"[k]} méret {got:.3f}, kellene {want}')
    if bad:
        print('   HIBA:', bad)
    return not bad


if __name__ == '__main__':
    pick = [f for f in SPEC if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]]
    results = []
    for fn in pick:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        results.append(check(fn, fn().export()))
    sys.exit(not all(results))
