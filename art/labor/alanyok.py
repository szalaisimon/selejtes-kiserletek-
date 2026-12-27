"""Selejtes kísérletek - a hat alany finomhangolt változata, teljes egészében kódból.

Futtatás:  .venv-blender/bin/python art/labor/alanyok.py [index]      ->  art/labor/ki/alany-N.glb

Az eredeti (art/characters.py) csontváza, mozdulatai, méretei és anyagnevei maradtak, a kidolgozás új:
  - a test továbbra is egy lágyan összeolvasztott távolságmező (SDF), de finomabb rácson, és a szájüreg, az ajak,
    a szemhéj meg a talp is ebből van kifaragva, nem külön ráragasztott darab;
  - a színhatárokat (has, foltok, csíkok, ajak, köröm) a háló ténylegesen követi: a felületet a határ mentén elvágjuk,
    ezért élesek, és nem a csúcssűrűségtől függ, milyen szépek;
  - a kéz tenyér, három ujj és hüvelykujj, a szem kerek, a fog lekerekített hasáb.

Koordináták (Blender): X = az alany bal keze felé, -Y = előre, Z = fel. Exportnál +Y fel, +Z előre.
"""
import json
import math
import os
import struct
import sys

import bpy
import bmesh  # csak a bpy után tölthető be
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ITT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ITT, 'ki')
FPS = 30
SKIN, GLOSS, METAL, GLASS = range(4)
UP = np.array([0., 0., 1.])
TAU = 2 * math.pi


def V3(*a):
    return np.array(a, float)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def hexc(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def smax(a, b, k):
    return -smin(-a, -b, k)


def frame(z, up=UP):
    """Forgatás, amely a helyi Z-t a megadott irányba viszi; a helyi Y az `up` felé néz."""
    z = norm(z)
    if abs(z @ up) > .98:
        up = V3(0, -1, 0)
    x = norm(np.cross(up, z))
    return np.stack([x, np.cross(z, x), z], 1)


def rot(x=0, y=0, z=0):
    return np.array(Euler([math.radians(a) for a in (x, y, z)]).to_matrix())


def spline(pts, n, *extra):
    """Catmull-Rom görbe a pontokon át, egyenletes ívhosszal; az extra oszlopokat (pl. sugár) együtt viszi."""
    P = np.asarray(pts, float)
    P = np.concatenate([P, *[np.asarray(e, float)[:, None] for e in extra]], 1)
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(Q) - 2):
        for t in np.linspace(0, 1, 16, endpoint=False):
            a, b, c, d = Q[i - 1:i + 3]
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [Q[-2]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out[:, :3], axis=0), axis=1))]
    u = np.linspace(0, s[-1], n)
    R = np.stack([np.interp(u, s, out[:, k]) for k in range(out.shape[1])], 1)
    return (R[:, :3], *[R[:, 3 + k] for k in range(len(extra))]) if extra else R[:, :3]


# ---------------------------------------------------------------- hálóelemek: (V, F, N)
def normals(V, F):
    N = np.zeros_like(V)
    for f in F:
        n = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        if len(f) == 4:
            n = n + np.cross(V[f[2]] - V[f[0]], V[f[3]] - V[f[0]])
        N[list(f)] += n
    return norm(N)


def grid_faces(rows, seg, start=0, closed=True):
    F = []
    for i in range(rows - 1):
        for j in range(seg if closed else seg - 1):
            k = (j + 1) % seg
            F.append((start + i * seg + j, start + i * seg + k, start + (i + 1) * seg + k, start + (i + 1) * seg + j))
    return F


def tube(path, radii, seg=10, closed=False, caps=True):
    P = np.asarray(path, float)
    R = np.full(len(P), radii, float) if np.isscalar(radii) else np.asarray(radii, float)
    if caps and not closed:  # félgömb végek
        t0, t1 = norm(P[0] - P[1]), norm(P[-1] - P[-2])
        a, b = R[0], R[-1]
        w = [(1., .03), (.87, .5), (.5, .87)]
        P = np.concatenate([[P[0] + t0 * a * h for h, _ in w], P, [P[-1] + t1 * b * h for h, _ in w[::-1]]])
        R = np.concatenate([[a * r for _, r in w], R, [b * r for _, r in w[::-1]]])
    n = len(P)
    T = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else norm(np.gradient(P, axis=0))
    x = frame(T[0])[:, 0]
    V = []
    ang = np.arange(seg) * TAU / seg
    for i in range(n):
        x = norm(x - T[i] * (x @ T[i]))
        y = np.cross(T[i], x)
        V.append(P[i] + R[i] * (np.cos(ang)[:, None] * x + np.sin(ang)[:, None] * y))
    V = np.concatenate(V)
    F = grid_faces(n, seg)
    if closed:
        F += [((n - 1) * seg + j, (n - 1) * seg + (j + 1) % seg, (j + 1) % seg, j) for j in range(seg)]
    return V, F, normals(V, F)


def lathe(lines, seg=28):
    """Forgástest a Z tengely körül. Minden töröttvonal külön sima darab, köztük éles él. (sugár, z) lentről fel."""
    Vs, Fs, k = [], [], 0
    ang = np.arange(seg) * TAU / seg
    for line in lines:
        for r, z in line:
            Vs.append(np.stack([np.cos(ang) * max(r, 2e-4), np.sin(ang) * max(r, 2e-4), np.full(seg, z)], 1))
        Fs += grid_faces(len(line), seg, k)
        k += len(line) * seg
    V = np.concatenate(Vs)
    return V, Fs, normals(V, Fs)


def rlathe(pts, seg=28, n=3):
    """Forgástest lekerekített sarkokkal: (sugár, z[, lekerekítés])."""
    out = []
    for i, p in enumerate(pts):
        r = p[2] if len(p) > 2 else 0
        b = np.array(p[:2], float)
        if not r or i in (0, len(pts) - 1):
            out.append(b)
            continue
        a, c = np.array(pts[i - 1][:2], float), np.array(pts[i + 1][:2], float)
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b)
        p0, p1 = b + (a - b) * min(.5, r / la), b + (c - b) * min(.5, r / lc)
        out += [p0 * (1 - t) ** 2 + 2 * b * t * (1 - t) + p1 * t * t for t in np.linspace(0, 1, n + 1)]
    return lathe([[tuple(q) for q in out]], seg)


def ball(seg=14, rings=9, power=1.):
    """Egységgömb; power < 1 esetén lekerekített kocka."""
    V, F, _ = lathe([[(math.sin(t), -math.cos(t)) for t in np.linspace(.02, math.pi - .02, rings)]], seg)
    V = np.sign(V) * np.abs(V) ** power
    return V, F, normals(V, F)


def place(part, at=(0, 0, 0), R=None, s=1.):
    V, F, N = part
    s = np.broadcast_to(np.asarray(s, float), 3)
    R = np.eye(3) if R is None else R
    return V * s @ R.T + np.asarray(at, float), F, norm(N / s) @ R.T


def flat(V, F):
    """Lapos árnyalás: minden lap saját csúcsokat kap."""
    P, G = [], []
    for f in F:
        G.append(tuple(range(len(P), len(P) + len(f))))
        P += [V[i] for i in f]
    P = np.array(P)
    return P, G, normals(P, G)


def glyphs(s, size, ex=.01):
    """Kihúzott felirat a labor tábla-betűjével: x jobbra, y fel, z kifelé."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.extrude, cu.resolution_u = s, bpy.data.fonts.load(os.path.join(ITT, 'tabla.ttf'), check_existing=True), size, ex, 3
    cu.align_x = cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    V, F = np.array([v.co for v in me.vertices]), [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    return flat(V, F)


# ---------------------------------------------------------------- távolságok
def ellf(c, r, R=None):
    """Ellipszoid előjeles távolsága (közelítő)."""
    c, r = np.asarray(c, float), np.asarray(r, float)
    R = np.eye(3) if R is None else R

    def d(p):
        q = (p - c) @ R
        a = np.linalg.norm(q / r, axis=1)
        return a * (a - 1) / np.maximum(np.linalg.norm(q / r ** 2, axis=1), 1e-6)
    return d


def polysd(q, poly):
    """Pontok előjeles távolsága egy síkbeli sokszögtől (belül negatív)."""
    best, inside = np.full(len(q), 9.), np.zeros(len(q), bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        e = b - a
        w = q - a
        t = np.clip(w @ e / max(e @ e, 1e-12), 0, 1)
        best = np.minimum(best, np.linalg.norm(w - t[:, None] * e, axis=1))
        up = (a[1] <= q[:, 1]) != (b[1] <= q[:, 1])
        if up.any():
            x = a[0] + (q[:, 1] - a[1]) / (e[1] if e[1] else 1e-12) * e[0]
            inside ^= up & (q[:, 0] < x)
    return np.where(inside, -best, best)


def remesh(V, F, ratio, iters=2):
    """Simítás, majd a lapos részek ritkítása."""
    me = bpy.data.meshes.new('raw')
    me.from_pydata(V.tolist(), [], [tuple(f) for f in np.asarray(F).tolist()])
    ob = bpy.data.objects.new('raw', me)
    bpy.context.scene.collection.objects.link(ob)
    if iters:
        sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = iters
    dm = ob.modifiers.new('d', 'DECIMATE')
    dm.ratio = min(1, ratio); dm.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V = np.array([v.co for v in ev.vertices])
    F = [tuple(p.vertices) for p in ev.polygons]
    bpy.data.objects.remove(ob)
    return V, F


# ---------------------------------------------------------------- az alany
class Creature:
    def __init__(self, color):
        # Telítettebb és sötétebb a tiszta színnél: a játék ACES tónusleképezése mosná ki.
        self.main = hexc(color) ** 1.4 * .86
        self.dark = self.main ** 1.15 * .62
        self.prims, self.mods, self.paint, self.regions, self.grips, self.parts, self.spots, self.fills, self.dense, self.lids, self.cores = [], [], [], [], [], [], [], [], [], [], []
        self.soft = .08  # a csontsúlyok átmenetének szélessége
        self.droop = 0  # ennyi fokkal lejjebb tartja a karját (ha a nyugalmi karja vízszintes)
        self.bones = {}
        self.extras = []  # (csont, erő, késés): utólag lengő részek
        self.win = 0
        self.calm = {}  # szem -> a kidülledés mekkora része marad (a monokli mögött)
        self.elbow = (1.0, 1.62)  # könyök helye, amikor a feje fölött cipel
        self.bone('root', (0, 0, 0))

    def bone(self, name, at, parent=None):
        self.bones[name] = (np.asarray(at, float), parent)

    # --- távolságmező
    def add(self, dist, bones, k=.12, color=None):
        """bones: csontnév vagy [(t, {csont: súly})] a kapszula mentén."""
        self.prims.append((dist, bones, k, self.main if color is None else color))

    def ell(self, c, r, bones, k=.12, color=None, R=None):
        self.add(lambda p, g=ellf(c, r, R): (g(p), None), bones, k, color)

    def box(self, c, half, rad, bones, k=.12, color=None, R=None):
        c, h = np.asarray(c, float), np.asarray(half, float) - rad
        R = np.eye(3) if R is None else R

        def d(p):
            q = np.abs((p - c) @ R) - h
            return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - rad, None
        self.add(d, bones, k, color)

    def cap(self, a, b, ra, rb, bones, k=.08, color=None):
        a, b = np.asarray(a, float), np.asarray(b, float)

        def d(p):
            t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1) - ra - (rb - ra) * t, t
        self.add(d, bones, k, color)

    def curve(self, pts, radii, knots, k=.08, n=18, color=None):
        """Sima, hajlékony nyúlvány; a knots a teljes hossz mentén (0..1) adja a csontokat. Visszaadja a mintavételezett görbét."""
        P, R = spline(pts, n, radii)

        def d(p):
            best, tt = np.full(len(p), 9.), np.zeros(len(p))
            for i in range(n - 1):
                a, e = P[i], P[i + 1] - P[i]
                t = np.clip((p - a) @ e / (e @ e), 0, 1)
                x = np.linalg.norm(p - a - t[:, None] * e, axis=1) - R[i] - (R[i + 1] - R[i]) * t
                m = x < best
                best[m], tt[m] = x[m], (i + t[m]) / (n - 1)
            return best, tt
        self.add(d, knots, k, color)
        return P, R

    def field(self, p, mods=None):
        D, T, d = [], [], None
        for f, _, k, _ in self.prims:
            x, t = f(p)
            D.append(x)
            T.append(t)
            d = x if d is None else smin(d, x, k)
        for m in self.mods[:mods]:
            d = m(p, d)
        return d, D, T

    def dist(self, p, mods=None):
        return np.concatenate([self.field(q, mods)[0] for q in np.array_split(p, max(1, len(p) // 60000))])

    def grad(self, p, e=.004, mods=None):
        return norm(np.stack([self.dist(p + e * a, mods) - self.dist(p - e * a, mods) for a in np.eye(3)], 1))

    def snap(self, c, mods=None):
        """A legközelebbi felszíni pont és ottani normális."""
        c = np.asarray(c, float)
        for _ in range(5):
            c = c - self.grad(c[None], mods=mods)[0] * self.dist(c[None], mods)[0] * .9
        return c, self.grad(c[None], mods=mods)[0]

    def weights(self, p):
        soft = self.soft
        _, D, T = self.field(p, 0)
        D = np.array(D)
        S = np.exp(-(D - D.min(0)) / soft)
        W = np.zeros((len(p), len(self.names)))
        for s, t, (_, bones, _, _) in zip(S, T, self.prims):
            if isinstance(bones, str):
                W[:, self.names.index(bones)] += s
            else:
                ks = [k for k, _ in bones]
                for b in {b for _, w in bones for b in w}:
                    W[:, self.names.index(b)] += s * np.interp(t, ks, [w.get(b, 0) for _, w in bones])
        W /= W.sum(1, keepdims=True)
        # A szem körüli bőr teljesen a szemmel együtt mozog, különben a kidülledő golyó átütné; a száj csak a maradékot kaphatja.
        E = np.zeros((len(p), len(self.names)))
        for fn, bone in self.lids:
            E[:, self.names.index(bone)] += np.clip(fn(p), 0, 1)
        E /= np.maximum(E.sum(1, keepdims=True), 1)
        for fn, _ in self.cores:  # az ajak maga mindig a szájé, különben a dagadó szemhéj elnyeli a szája sarkát
            E *= 1 - np.clip(fn(p), 0, 1)[:, None]
        for fn, bone in self.grips:
            E[:, self.names.index(bone)] += np.clip(fn(p), 0, 1) * (1 - E.sum(1))
        return W * (1 - E.sum(1, keepdims=True)) + E

    def colors(self, p):
        C = np.tile(self.main, (len(p), 1))
        for mask, col in self.paint:
            m = np.clip(mask(p), 0, 1)[:, None]
            C = C * (1 - m) + (col(p) if callable(col) else col) * m
        return C

    # --- faragás és éles színhatár
    def region(self, g, col, bump=0., w=.035, fine=.05):
        """Ahol g(p) < 0, ott a szín `col`; a háló a határ mentén el lesz vágva. bump: ennyire domborodik ki, fine: a határ menti élhossz."""
        self.regions.append((g, col, fine))
        if bump:
            self.mods.append(lambda p, d: np.where(d < .12, d - bump * smooth(0, -w, g(p)), d))

    def spot(self, c, r, col, ry=.84, turn=0., bump=.007):
        """Kerek, éles szélű, kicsit kidomborodó folt; a c pont a felszín közelében van."""
        self.spots.append((V3(*c), r, col, ry, turn, bump))

    def place_spots(self):
        todo = []
        for c, r, col, ry, turn, bump in self.spots:
            c, n = self.snap(c)
            R = frame(n) @ rot(z=turn)
            todo.append((ellf(c, (r, r * ry, r), R), col, bump, max(.018, r * .34)))
        for g, col, bump, fine in todo:
            self.region(g, col, bump, .03, fine)

    def project(self, origin, out, uv, lift=0., up=UP, mods=None):
        """Az (u, v) síkbeli pontokat az `out` iránnyal szemben a testfelületre vetíti."""
        R = frame(out, up)
        o = -R[:, 2]
        uv = np.asarray(uv, float)
        p = np.asarray(origin, float) + uv @ R[:, :2].T - o * .9
        t = np.zeros(len(p))
        for _ in range(60):
            t += np.clip(self.dist(p + t[:, None] * o, mods) * .7, -.1, .2)
        t = np.minimum(t, 1.6)
        q = p + t[:, None] * o
        n = self.grad(q, mods=mods)
        return q + n * (lift if np.isscalar(lift) else np.asarray(lift)[:, None]), n

    # --- külön hálók
    def part(self, part, color, mat=SKIN, bone=None):
        V, F, N = part
        C = np.broadcast_to(np.asarray(color, float), (len(V), 3)).copy()
        self.parts.append([V, F, N, C, mat, bone])

    def decal(self, origin, out, outline, color, thick=.012, rings=4, bone=None, mat=SKIN, up=UP, puff=0.):
        """Ráragasztott, valódi vastagságú címke vagy folt, a testre simulva."""
        o = np.asarray(outline, float)
        c = o.mean(0)
        fr = np.r_[1, 1, .985, np.linspace(.94, .02, max(2, rings))]
        li = np.r_[-.004, thick * .75, thick, np.full(max(2, rings), thick)]
        q, n = self.project(origin, out, np.concatenate([c + (o - c) * f for f in fr]), np.repeat(li, len(o)), up)
        q = q + n * np.repeat(np.sqrt(np.maximum(1 - fr ** 2, 0)), len(o))[:, None] * puff
        F = grid_faces(len(fr), len(o))
        self.part((q, F, normals(q, F)), color, mat, bone)

    def line(self, origin, out, uv, r, color, mat=SKIN, bone=None, lift=0., closed=False, seg=8, up=UP, mods=None):
        q, _ = self.project(origin, out, uv, lift, up, mods)
        self.part(tube(q, r, seg, closed), color, mat, bone)

    def eye(self, at, r, gaze, iris, bone, pupil=.42, ring=.7, lid=.2, low=-.12, tilt=0., lidcol=None, seg=36, veins=0, lidk=.05, fat=1.15, back=.55):
        """Szemgolyó a testből kinövő szemhéjakkal. lid, low: mennyire takar a felső és az alsó szemhéj (0..1)."""
        at = np.asarray(at, float)
        R = frame(gaze)
        white, black = hexc('#fffdf6'), hexc('#0d0b14')
        rim = iris * .2
        spec = [(.001, 0), (pupil, 0), (pupil, 1), (pupil + (ring - pupil) * .45, 2), (ring - .07, 3), (ring - .02, 4), (ring + .045, 5), (ring + .045, 6),
                (.95, 6), (1.2, 6), (1.5, 6), (1.8, 6), (2.15, 6)]
        V, F, _ = lathe([[(math.sin(a), math.cos(a)) for a, _ in spec[::-1]]], seg)
        N = norm(V)
        ang = np.arange(seg) * TAU / seg
        glow = (.5 - .5 * np.sin(ang + .5))[:, None]  # alul világosabb félhold az íriszben
        pale = iris * .5 + .5 * np.array([1, 1, .96])
        ringcol = {0: lambda: black, 1: lambda: iris * .62 * (1 - glow) + pale * glow, 2: lambda: iris * .8 * (1 - glow) + (iris * .55 + pale * .45) * glow,
                   3: lambda: iris * .62, 4: lambda: rim, 5: lambda: rim, 6: lambda: white}
        C = np.concatenate([np.broadcast_to(ringcol[k](), (seg, 3)) for _, k in spec[::-1]])
        self.parts.append([*place((V, F, N), at, R, r), C, GLOSS, bone])
        for (dx, dy), s in (((-.27, .27), .19), ((.3, -.28), .085)):
            h = lathe([[(math.sin(a), math.cos(a)) for a in (s, s * .55, .001)]], 18)
            self.part(place(h, at, frame(R @ norm(V3(dx, dy, 1.0))), r * 1.014), (1, 1, 1), GLOSS, bone)
        rnd = np.random.default_rng(int(r * 1000))
        for i in range(veins):
            b, pts = TAU * (i + .5) / veins + rnd.uniform(-.25, .25), []
            for j in range(6):
                t, bb = 1.62 - j * .12, b + rnd.uniform(-.13, .13)
                pts.append(at + R @ V3(math.sin(t) * math.cos(bb), math.sin(t) * math.sin(bb), math.cos(t)) * r * .996)
            self.part(tube(spline(pts, 9), np.linspace(.02, .007, 9) * r, 6), hexc('#e06a72'), GLOSS, bone)
        self.lids.append((lambda p: smooth(1.46, 1.16, np.linalg.norm(p - at, axis=1) / r), bone))
        # Szemhéj: a golyónál kicsit nagyobb gömb fele, a mezőbe olvasztva; a lapos vágás a golyó belsejében marad.
        T = rot(z=tilt)
        col = self.dark if lidcol is None else lidcol
        for amount, sg in ((lid, -1), (low, 1)):
            if amount is None:
                continue
            pole = R @ T @ rot(x=sg * (136 - amount * 60)) @ V3(0, 0, 1)
            g = lambda p, pole=pole, f=fat if sg < 0 else 1 + (fat - 1) * .7: smax(np.linalg.norm(p - at, axis=1) - r * f, .05 * r - (p - at) @ pole, .055)
            self.add(lambda p, g=g: (g(p), None), bone, lidk)
            if sg < 0:
                self.region(lambda p, pole=pole: np.maximum.reduce([np.linalg.norm(p - at, axis=1) - r * fat - .012, -((p - at) @ pole) - r * .03,
                                                                    -((p - at) @ R[:, 2]) - r * back]), col, fine=.035)

    def mouth(self, origin, out, w, h, curve, top=(), bottom=(), lip=.045, depth=.17, tongue=.5, wave=0., bone='mouth', lipcol=None, side=0., reach=.3):
        """A testbe faragott szájüreg kiemelkedő ajakkal. top/bottom fogak: (u, szélesség, hossz[, szín]) - u a száj mentén -1..1."""
        n = 25
        u = np.sin(np.linspace(-1, 1, n) * math.pi / 2)
        ytop = lambda u: curve * u ** 2 + wave * np.sin(u * 7) + side * u
        ybot = lambda u: curve * u ** 2 - h * np.sqrt(np.maximum(1 - u ** 2, 0)) ** .8 + wave * np.sin(u * 7) + side * u
        poly = np.concatenate([np.stack([u * w, ytop(u)], 1), np.stack([u * w, ybot(u)], 1)[-2:0:-1]])
        R, o = frame(out), np.asarray(origin, float)
        lvl = len(self.mods)

        def sd(p):
            q = (p - o) @ R
            s = np.full(len(p), 1.)
            m = (np.abs(q[:, 0]) < w + .45) & (np.abs(q[:, 1]) < h + .6) & (q[:, 2] > -.55)
            if m.any():
                s[m] = np.maximum(polysd(q[m, :2], poly), -q[m, 2] - reach)
            return s

        def carve(p, d):
            s, base = sd(p), d
            d = np.where(s < .3, smin(d, np.sqrt(s * s + d * d + 1e-9) - lip, .035), d)
            return np.where(s < .3, smax(d, np.minimum(-(s + lip * .25), base + depth), .03), d)
        self.mods.append(carve)
        dark, red = hexc('#22040f'), hexc('#8a1734')

        def inside(p):
            t = smooth(0, -depth * .8, self.dist(p, lvl))[:, None]
            return red * (1 - t) + dark * t
        self.region(lambda p: sd(p) - lip * 1.02, self.dark if lipcol is None else lipcol, fine=.035)
        self.region(lambda p: np.maximum(sd(p) - .035, self.dist(p, lvl) + .014), inside, fine=.045)
        self.grips.append((lambda p: smooth(.22, .03, sd(p)), bone))
        self.cores.append((lambda p: smooth(.075, .03, sd(p)), bone))

        def fill():
            for teeth, sgn, y in ((top, -1, ytop), (bottom, 1, ybot)):
                for t in teeth:
                    uu, tw, tl = t[:3]
                    p, m = self.project(o, out, [[uu * w, float(y(np.float64(uu))) + sgn * (tl * .5 - .025)]], -.03, mods=lvl)
                    f = frame(norm(m[0] + R[:, 2] * 1.5)) @ rot(z=(uu * 17 % 1 - .5) * 13 + math.degrees(math.atan(2 * curve * uu / w)) * .5)
                    V, F, _ = ball(18, 13, .62)
                    k = V[:, 2] * sgn  # +1 a fog hegye
                    V = V * np.stack([1 - .1 * k - .06 * np.maximum(-k, 0), 1 - .12 * k, np.ones(len(V))], 1)
                    if len(t) > 3:
                        C = hexc(t[3])
                    else:
                        a = smooth(.1, -1., k)[:, None]
                        C = hexc('#fffaf0') * (1 - a) + hexc('#f0d9a2') * a
                    self.part(place((V, F, normals(V, F)), p[0], np.stack([f[:, 0], -f[:, 2], f[:, 1]], 1), (tw * .5, .05, tl * .56)), C, METAL if len(t) > 3 else GLOSS, bone)
            if tongue:
                c = float(ybot(np.float64(.1))) + h * .27
                p, m = self.project(o, out, [[w * .08, c]], -depth * .62, mods=lvl)
                V, F, _ = ball(26, 15)
                V[:, 2] *= 1 - .28 * np.exp(-(V[:, 0] / .16) ** 2) * (V[:, 2] > 0)
                g = np.exp(-(V[:, 0] / .14) ** 2)[:, None] * (V[:, 2:] > 0)
                f = frame(norm(R[:, 2]))
                self.part(place((V, F, normals(V, F)), p[0], np.stack([f[:, 0], -f[:, 2], f[:, 1]], 1), (w * tongue, depth * .6, h * .36)),
                          hexc('#ff7f94') * (1 - g) + hexc('#e2506e') * g, GLOSS, bone)
        self.fills.append(fill)

    def arm(self, side, shoulder, elbow, wrist, r=(.13, .11), palm=.15, host='body', names=None, spread=26, front=None, length=1., wristr=None, grip=.3):
        """Hajlékony kar, a végén rendes kézzel: tenyér, három ujj, hüvelykujj."""
        S = 'L' if side > 0 else 'R'
        a, f, h = names or ('arm' + S, 'fore' + S, 'hand' + S)
        sh, el, wr = (np.asarray(x, float) for x in (shoulder, elbow, wrist))
        self.bone(a, sh, host)
        self.bone(f, el, a)
        self.bone(h, wr, f)
        if host != 'head':
            el, wr = el * (.94, 1, 1), wr * (.9, 1, 1)
            self.bones[f], self.bones[h] = (el, a), (wr, f)
        wrr = r[1] * .84 if wristr is None else wristr
        l1, l2 = np.linalg.norm(el - sh), np.linalg.norm(wr - el)
        e = l1 / (l1 + l2)
        self.curve([sh, el, wr], [r[0], r[1], wrr],
                   [(0, {host: 1}), (.35 * e, {a: 1}), (.7 * e, {a: 1}), (e, {a: .5, f: .5}), (e + .4 * (1 - e), {f: 1}), (e + .72 * (1 - e), {f: 1}), (1, {h: 1})], .13, 14)
        d = norm(wr - el)
        fw = V3(0, -1, 0) if front is None else front
        fw = norm(fw - d * (fw @ d))
        n = np.cross(d, fw)  # a tenyér felőli oldal: a test felé
        if n @ V3(-side, 0, 0) < 0 and host != 'head':
            n = -n
        P = palm
        c = wr + d * P * .78
        Rm = np.stack([fw, d, np.cross(fw, d)], 1)
        self.box(c, (P * .84, P * .86, P * .56), P * .5, h, .07, R=Rm)
        for i, (off, ang, ln) in enumerate(((.62, 1, 1.0), (0, 0, 1.12), (-.62, -1, .95))):
            g = math.radians(ang * spread)
            q = d * math.cos(g) + fw * math.sin(g)
            ln *= length
            a0 = c + d * P * .48 + fw * P * off * .86
            a1 = a0 + q * P * .72 * ln
            a2 = a1 + norm(q + n * grip) * P * .52 * ln
            self.curve([a0, a1, a2], [P * .36, P * .345, P * .39], h, .03, 7)
        a0 = c + fw * P * .42 - d * P * .2
        a1 = a0 + norm(fw + d * .35 + n * .15) * P * .72
        a2 = a1 + norm(fw * .45 + d + n * grip) * P * .5
        self.curve([a0, a1, a2], [P * .4, P * .36, P * .39], h, .035, 7)
        return c, d, wr, el

    def leg(self, side, hip, foot, r=.14, size=(.19, .28, .13), toes=3, nail=None, shin=.8, toe=1., k=.12):
        b = 'footL' if side > 0 else 'footR'
        hip, foot = np.asarray(hip, float), np.asarray(foot, float)
        self.bone(b, foot + V3(0, .06, .1), 'root')
        self.cap(hip, foot + V3(0, .06, .14), r, r * shin, [(0, {'body': 1}), (.15, {'body': 1}), (.85, {b: 1})], k)
        w, l, t = size
        self.ell(foot + V3(0, .05, t * .8), (w * .84, l * .6, t * .95), b, .06)          # sarok
        self.ell(foot + V3(0, -.12, t * .72), (w * 1.02, l * .72, t * .86), b, .09)      # talppárna
        for i in range(toes):
            u = (i / (toes - 1) - .5) * 2 if toes > 1 else 0
            c = foot + V3(u * w * .74, -.1 - l * (.72 - .16 * u * u), t * .62)
            q = norm(V3(u * .28, -1, 0))
            s = np.array([.082, .115, .08]) * toe * w / .19
            self.ell(c, s, b, .03, R=np.stack([np.cross(q, UP), q, UP], 1))
            if nail is not None:
                e = ellf(c + q * s[1] * .72 + UP * s[2] * .62, s * (.62, .55, .6), np.stack([np.cross(q, UP), q, UP], 1))
                self.region(e, nail, .006, .02)

    def ground(self):
        """Lapos talp: a z = 0 síkon áll."""
        self.mods.append(lambda p, d: np.where(p[:, 2] < .1, smax(d, .002 - p[:, 2], .03), d))

    # --- összeállítás
    def surface(self, tris, h=.02):
        """Surface nets: a mező nullfelülete egyenletes négyszöghálóként. Finoman csak a felszín közelében számol."""
        m = 5
        lo, hi = V3(-1.5, -1.2, -.12), V3(1.5, 1.2, 2.88)
        nb = np.ceil((hi - lo) / (h * m)).astype(int)
        n = nb * m
        ax = [lo[i] + (np.arange(nb[i]) * m + (m - 1) / 2) * h for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        dc = self.dist(G).reshape(nb)
        d = dc.repeat(m, 0).repeat(m, 1).repeat(m, 2)
        act = np.argwhere(np.abs(dc) < h * m * 1.25 + .03)
        off = np.stack(np.meshgrid(*[np.arange(m)] * 3, indexing='ij'), -1).reshape(-1, 3)
        ix = (act[:, None] * m + off[None]).reshape(-1, 3)
        d[tuple(ix.T)] = self.dist(lo + ix * h)
        inside = d < 0
        acc, cnt = np.zeros((*(n - 1), 3)), np.zeros(n - 1)
        quads = []
        idx = np.full(n - 1, -1)
        for a in range(3):
            b, c = (a + 1) % 3, (a + 2) % 3
            s0 = [slice(None)] * 3; s1 = [slice(None)] * 3
            s0[a] = slice(0, -1); s1[a] = slice(1, None)
            E = np.argwhere(inside[tuple(s0)] != inside[tuple(s1)])
            E = E[(E[:, b] > 0) & (E[:, c] > 0) & (E[:, b] < n[b] - 1) & (E[:, c] < n[c] - 1)]
            e1 = E.copy(); e1[:, a] += 1
            d0, d1 = d[tuple(E.T)], d[tuple(e1.T)]
            P = lo + E * h
            P[:, a] += h * d0 / (d0 - d1)
            cells = []
            for db, dc_ in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
                q = E.copy(); q[:, b] += db; q[:, c] += dc_
                np.add.at(acc, tuple(q.T), P)
                np.add.at(cnt, tuple(q.T), 1)
                cells.append(q)
            quads.append((cells, d0 < 0))
        ok = cnt > 0
        idx[ok] = np.arange(ok.sum())
        V = acc[ok] / cnt[ok][:, None]
        F = []
        for cells, flip in quads:
            Q = np.stack([idx[tuple(q.T)] for q in cells], 1)
            Q[~flip] = Q[~flip][:, ::-1]
            F.append(Q)
        F = np.concatenate(F)
        V, F = remesh(V, F, tris / (2 * len(F)))
        for _ in range(3):
            V = V - self.grad(V) * np.clip(self.dist(V), -.03, .03)[:, None] * .9
        return V, F

    def refine(self, V, F, L, lock, g, fine):
        """A g = 0 határ mentén addig felezi a hosszú éleket, amíg a vonal sima nem lesz."""
        for _ in range(5):
            s = g(V)
            E = np.stack([np.linalg.norm(V[F[:, a]] - V[F[:, b]], axis=1) for a, b in ((0, 1), (1, 2), (2, 0))], 1)
            m = (s[F].min(1) < fine * .4) & (s[F].max(1) > -fine * .4) & (E.max(1) > fine * 1.4)
            if not m.any():
                break
            long_ = E > np.maximum(fine * 1.4, E.max(1, keepdims=True) * .7)
            mark = {tuple(sorted((int(F[i, k]), int(F[i, (k + 1) % 3])))) for i, k in zip(*np.nonzero(long_ & m[:, None]))}
            idx = {e: len(V) + n for n, e in enumerate(mark)}
            e = np.array(list(mark))
            P = V[e].mean(1)
            for _ in range(2):
                P = P - self.grad(P) * np.clip(self.dist(P), -.03, .03)[:, None] * .9
            NF, NL = [], []
            for f, lab in zip(F.tolist(), L):
                h = [idx.get((min(f[k], f[(k + 1) % 3]), max(f[k], f[(k + 1) % 3]))) for k in range(3)]
                c = sum(x is not None for x in h)
                if c == 0:
                    t = [f]
                elif c == 3:
                    t = [[f[0], h[0], h[2]], [h[0], f[1], h[1]], [h[2], h[1], f[2]], h]
                elif c == 1:
                    k = next(i for i in range(3) if h[i] is not None)
                    a, b, d = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
                    t = [[a, h[k], d], [h[k], b, d]]
                else:
                    k = next(i for i in range(3) if h[i] is None)
                    a, b, d = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
                    x, y = h[(k + 1) % 3], h[(k + 2) % 3]
                    t = [[a, b, x], [a, x, y], [y, x, d]]
                NF += t
                NL += [lab] * len(t)
            lock = np.r_[lock, lock[e].all(1)]
            V, F, L = np.concatenate([V, P]), np.array(NF), np.array(NL)
        return V, F, L, lock

    def cut(self, V, F, L, lock, g, label):
        """A g = 0 vonal mentén elvágja a háromszögeket; ahol g < 0, a címke `label` lesz."""
        s = g(V)
        F = np.asarray(F)
        near = np.abs(s) < .1
        if not (s < 0).any():
            return V, F, L, lock
        el = np.full(len(V), 9.)
        for a, b in ((0, 1), (1, 2), (2, 0)):
            x = np.linalg.norm(V[F[:, a]] - V[F[:, b]], axis=1)
            np.minimum.at(el, F[:, a], x); np.minimum.at(el, F[:, b], x)

        def tang(P):
            e = .002
            G = np.stack([g(P + e * a) - g(P - e * a) for a in np.eye(3)], 1) / (2 * e)
            N = self.grad(P)
            return G - N * (G * N).sum(1, keepdims=True)
        i = np.nonzero(near & ~lock)[0]
        if len(i):  # a határhoz nagyon közeli csúcsok rácsúsznak a határra, így nem lesznek szilánkok
            T = tang(V[i])
            mv = -s[i][:, None] * T / np.maximum((T * T).sum(1, keepdims=True), 1e-4)
            j = np.linalg.norm(mv, axis=1) < el[i] * .33
            V = V.copy()
            V[i[j]] += mv[j]
            s[i[j]] = 0
            lock = lock.copy(); lock[i[j]] = True
        S = np.sign(s)
        mixed = (S[F].min(1) < 0) & (S[F].max(1) > 0)
        keep = F[~mixed]
        Lk = L[~mixed].copy()
        kin = S[keep].min(1) < 0
        zero = (S[keep] == 0).all(1)
        if zero.any():
            kin[zero] = g(V[keep[zero]].mean(1)) < 0
        Lk[kin] = label
        new, ids, NF, NL = [], {}, [], []
        for f, lab in zip(F[mixed], L[mixed]):
            polys = {-1: [], 1: []}
            for k in range(3):
                a, b = int(f[k]), int(f[(k + 1) % 3])
                for sd in (-1, 1):
                    if S[a] in (0, sd):
                        polys[sd].append(a)
                if S[a] * S[b] < 0:
                    e = (min(a, b), max(a, b))
                    if e not in ids:
                        ids[e] = len(V) + len(new)
                        t = s[e[0]] / (s[e[0]] - s[e[1]])
                        new.append(V[e[0]] * (1 - t) + V[e[1]] * t)
                    polys[-1].append(ids[e]); polys[1].append(ids[e])
            for sd, q in polys.items():
                if len(q) == 4:
                    P = [V[x] if x < len(V) else new[x - len(V)] for x in q]
                    if np.linalg.norm(P[0] - P[2]) > np.linalg.norm(P[1] - P[3]):
                        q = q[1:] + q[:1]
                    tri = [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
                else:
                    tri = [tuple(q)] if len(q) == 3 else []
                NF += tri
                NL += [label if sd < 0 else lab] * len(tri)
        if new:
            P = np.array(new)
            for _ in range(2):
                T = tang(P)
                P = P - np.clip(g(P), -.02, .02)[:, None] * T / np.maximum((T * T).sum(1, keepdims=True), .05)
                P = P - self.grad(P) * np.clip(self.dist(P), -.02, .02)[:, None] * .9
            V = np.concatenate([V, P])
            lock = np.r_[lock, np.ones(len(P), bool)]
            keep = np.concatenate([keep, np.array(NF)])
            Lk = np.r_[Lk, NL]
        return V, keep, Lk, lock

    def build(self, name, tris):
        self.names = list(self.bones)
        V, F = self.surface(tris)
        F = np.asarray(F)
        L, lock = np.full(len(F), -1), np.zeros(len(V), bool)
        for g, fine in self.dense:
            V, F, L, lock = self.refine(V, F, L, lock, g, fine)
        for i, (g, _, fine) in enumerate(self.regions):
            V, F, L, lock = self.cut(*self.refine(V, F, L, lock, g, fine), g, i)
        # A határon minden szín saját csúcsot kap, a normális közös marad.
        key = np.unique(np.stack([F.ravel(), np.repeat(L, 3)], 1), axis=0, return_inverse=True)
        inst, inv = key[0], key[1].reshape(-1, 3)
        P = V[inst[:, 0]]
        C = self.colors(P)
        for i, (_, col, _) in enumerate(self.regions):
            m = inst[:, 1] == i
            if m.any():
                C[m] = col(P[m]) if callable(col) else col
        self.parts.insert(0, [P, [tuple(f) for f in inv], self.grad(P), C, SKIN, None])
        self.body_tris = len(inv)
        Vs, Fs, Ns, Cs, Ms, Ws, k = [], [], [], [], [], [], 0
        for V, F, N, C, mat, bone in self.parts:
            if bone is None:
                W = self.weights(V)
            else:
                W = np.zeros((len(V), len(self.names)))
                for b, w in (bone if isinstance(bone, dict) else {bone: 1}).items():
                    W[:, self.names.index(b)] = w
            Vs.append(V); Ns.append(N); Cs.append(C); Ws.append(W)
            Fs += [tuple(int(i) + k for i in f) for f in F]
            Ms += [mat] * len(F)
            k += len(V)
        V, N, C, W = map(np.concatenate, (Vs, Ns, Cs, Ws))
        order = np.argsort(-W, 1)  # legfeljebb 4 csont csúcsonként
        np.put_along_axis(W, order[:, 4:], 0, 1)
        W[W < .02] = 0
        W /= W.sum(1, keepdims=True)
        C = np.clip(self.bake(V, N, C, Fs, Ms), 0, 1)
        self.mesh(name, V, Fs, N, C, Ms, W)

    def bake(self, V, N, C, F, M):
        """Környezeti árnyék sugárvetéssel, a talajt is beleszámolva; az árnyék telített marad, nem szürkül."""
        opaque = [f for f, m in zip(F, M) if m != GLASS]
        bvh = BVHTree.FromPolygons([Vector(v) for v in V], opaque)
        n_ = 48
        i = np.arange(n_) + .5
        r, ph = np.sqrt(i / n_), i * 2.39996
        dirs = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
        ao = np.zeros(len(V))
        seen = {}
        for j, (v, n) in enumerate(zip(V, N)):
            key = (*np.round(v, 5), *np.round(n, 3))
            if key in seen:
                ao[j] = ao[seen[key]]
                continue
            seen[key] = j
            D = dirs @ frame(n).T
            o = Vector(v + n * .012)
            occ = 0.
            for d in D:
                hit = bvh.ray_cast(o, Vector(d), .6)
                if hit[0] is not None:
                    occ += 1 - (hit[3] / .6) ** 1.4 * .8
                elif d[2] < -.15:
                    occ += .35 * max(0., 1 + v[2] / d[2] / 1.4)
            ao[j] = 1 - occ / n_
        ao = np.clip(ao * 1.1, 0, 1)[:, None]
        glass = np.zeros(len(V), bool)
        for f, m in zip(F, M):
            if m == GLASS:
                glass[list(f)] = True
        out = C ** (1 + .4 * (1 - ao)) * (.4 + .6 * ao)
        out[glass] = C[glass]
        return out

    def mesh(self, name, V, F, N, C, M, W):
        me = bpy.data.meshes.new(name)
        me.from_pydata(V, [], F)
        for m in materials(self.slick):
            me.materials.append(m)
        me.polygons.foreach_set('material_index', M)
        me.polygons.foreach_set('use_smooth', [True] * len(F))
        at = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1))], 1).ravel())
        me.color_attributes.active_color = at
        me.color_attributes.render_color_index = 0
        me.update()
        me.normals_split_custom_set_from_vertices(N.tolist())
        arm = bpy.data.armatures.new('Rig')
        rig = bpy.data.objects.new('Rig', arm)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for b, (at_, parent) in self.bones.items():
            e = arm.edit_bones.new(b)
            e.head, e.tail, e.roll = at_, at_ + UP * .2, 0
        for b, (_, parent) in self.bones.items():
            if parent:
                arm.edit_bones[b].parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = rig
        for i, b in enumerate(self.names):
            g = ob.vertex_groups.new(name=b)
            for j in np.nonzero(W[:, i])[0]:
                g.add([int(j)], float(W[j, i]), 'REPLACE')
        ob.modifiers.new('Rig', 'ARMATURE').object = rig
        self.rig, self.obj = rig, ob

    # --- animáció
    def animate(self):
        rig = self.rig
        rig.animation_data_create()
        for clip, (frames, fn) in CLIPS.items():
            act = bpy.data.actions.new(clip)
            rig.animation_data.action = act
            for f in range(frames + 1):
                pose = {b: Pose() for b in self.names}
                fn(pose, f / frames, self)
                if clip not in ('Carry', 'Fear', 'Laugh', 'Wave'):  # Ezek pontos helyre nyúlnak.
                    for S in 'LR':
                        raise_arm(pose, S, -self.droop)
                for b, part in self.calm.items():
                    pose[b].s = np.where(pose[b].s > 1, 1 + (pose[b].s - 1) * part, pose[b].s)
                for b, p in pose.items():
                    pb = rig.pose.bones[b]
                    # A csontok mind függőlegesek: világ (x, y, z) -> csont (x, z, -y).
                    pb.location = (p.l[0], p.l[2], -p.l[1])
                    q = Euler([math.radians(a) for a in p.r]).to_quaternion()
                    pb.rotation_mode = 'QUATERNION'
                    q = Quaternion((q.w, q.x, q.z, -q.y))
                    if f and q.dot(self.last[b]) < 0:
                        q = -q
                    if not f:
                        self.last = getattr(self, 'last', {})
                    self.last[b] = q
                    pb.rotation_quaternion = q
                    pb.scale = (p.s[0], p.s[2], p.s[1])
                    for path in ('location', 'rotation_quaternion', 'scale'):
                        pb.keyframe_insert(path, frame=f)
            slot = rig.animation_data.action_slot
            track = rig.animation_data.nla_tracks.new()
            track.name = clip
            strip = track.strips.new(clip, 0, act)
            strip.action_slot = slot
            track.mute = True
            rig.animation_data.action = None
        for pb in rig.pose.bones:
            pb.matrix_basis.identity()


def mix(knots, t):
    ks = [k for k, _ in knots]
    names = {b for _, w in knots for b in w}
    return {b: float(np.interp(t, ks, [w.get(b, 0) for _, w in knots])) for b in names}


class Pose:
    def __init__(self):
        self.l, self.r, self.s = V3(0, 0, 0), V3(0, 0, 0), V3(1, 1, 1)


def squash(p, s):
    p.s = p.s * V3(s ** -.55, s ** -.55, s)


def raise_arm(P, S, up=0., fwd=0., fore=0., forefwd=0., hand=0.):
    side = 1 if S == 'L' else -1
    P['arm' + S].r += V3(0, -side * up, -side * fwd)
    P['fore' + S].r += V3(0, -side * fore, -side * forefwd)
    P['hand' + S].r += V3(0, -side * hand, 0)


def wobble(P, ch, fn):
    """Utánlengés: fn(késleltetett idő) -> (x, y) dőlés fokban."""
    for bone, amp, delay in ch.extras:
        x, y = fn(delay)
        P[bone].r += V3(x * amp, y * amp, 0)


def eyes(P, s, sy=None):
    for b in ('eyeL', 'eyeR', 'eyeM'):
        if b in P:
            P[b].s = P[b].s * V3(s, s, s if sy is None else sy)


def key(t, *pts):
    """Simított görbe kulcspontokon: (idő, érték)."""
    for (a, x), (b, y) in zip(pts, pts[1:]):
        if t <= b:
            return x + (y - x) * float(smooth(a, b, t))
    return pts[-1][1]


def idle(P, t, ch):
    w = TAU * t
    b = math.sin(w)
    squash(P['body'], 1 + .05 * b)
    P['body'].r += V3(0, 2.5 * math.sin(w), 0)
    P['head'].r += V3(2 * math.cos(w), -5 * math.sin(w - .5), 5 * math.sin(w))
    squash(P['head'], 1 - .03 * math.sin(w - .7))
    for S, o in (('L', 0), ('R', 1.1)):
        raise_arm(P, S, 6 + 7 * math.sin(w - .6 - o), 0, 8 * math.sin(w - 1.2 - o), 0, 14 * math.sin(2 * w - o))
    P['mouth'].s = V3(1 + .05 * b, 1, 1 - .08 * b)
    blink = max(0, 1 - abs(t - .62) / .045)
    if 'eyeL' in P:
        P['eyeL'].s = V3(1, 1, 1 - .85 * blink)
        P['eyeR'].s = V3(1, 1, 1 - .85 * max(0, 1 - abs(t - .66) / .045))
    if 'eyeM' in P:  # a középső szem külön kacsint
        P['eyeM'].s = V3(1, 1, 1 - .85 * max(0, 1 - abs(t - .3) / .045))
    wobble(P, ch, lambda d: (4 * math.cos(w - d), 7 * math.sin(w - d)))


def run(P, t, ch):
    w = TAU * t
    hop = abs(math.sin(w))
    P['body'].l += V3(.05 * math.sin(w), 0, .02 + .2 * hop)
    squash(P['body'], .86 + .26 * hop)
    P['body'].r += V3(13, 9 * math.sin(w), 8 * math.sin(w))
    P['head'].r += V3(-6 + 8 * math.cos(2 * w), -13 * math.sin(w - .4), 0)
    squash(P['head'], 1.06 - .13 * abs(math.sin(w - .45)))
    for S, o in (('L', 0), ('R', math.pi)):
        c, s = math.cos(w + o), math.sin(w + o)
        foot = P['foot' + S]
        foot.l += V3(0, -.3 * c, .34 * max(0, s))
        foot.r += V3(-32 * c * (s > 0) - 6 * c, 0, 0)
        foot.s = V3(1, 1.12, .86) if s <= 0 else V3(.95, 1, 1.08)
        raise_arm(P, S, 48 + 14 * math.sin(2 * w + o), 42 * c, 20 + 22 * math.sin(2 * w - 1), 0, 35 * math.sin(2 * w - 1.8))
    P['mouth'].s = V3(1, 1, 1.12 + .14 * math.sin(2 * w))
    wobble(P, ch, lambda d: (-10 + 14 * math.cos(2 * w - d), 13 * math.sin(w - d)))


def dash(P, t, ch):
    push = key(t, (0, 0), (.16, -.45), (.42, 1), (.62, .9), (1, 0))
    st = key(t, (0, 1), (.16, .72), (.42, 1.22), (.62, 1.12), (.82, .93), (1, 1))
    squash(P['body'], st)
    P['body'].r += V3(34 * push, 0, 0)
    P['body'].l += V3(0, -.24 * push, .12 * max(0, push))
    P['head'].r += V3(-10 * push, 0, 12 * math.sin(t * TAU))
    P['head'].l += V3(0, -.06 * push, 0)
    for S, o in (('L', 1), ('R', -1)):
        raise_arm(P, S, 28 * abs(push), -72 * push, 0, -20 * push, 0)
        P['foot' + S].l += V3(0, .32 * max(0, push) * (1 if o > 0 else .3), .16 * max(0, push) * (o > 0))
        P['foot' + S].r += V3(38 * max(0, push) * (o > 0), 0, 0)
    P['mouth'].s = V3(1.1, 1, 1 - .25 * push)
    wobble(P, ch, lambda d: (-34 * push, 0))


def hit(P, t, ch):
    st = key(t, (0, 1), (.2, .5), (.5, 1.2), (.75, .9), (1, 1))
    damp = math.sin(math.pi * min(1, t * 1.02)) if t < 1 else 0
    squash(P['root'], st)
    a = TAU * t * 2
    P['head'].r += V3(20 * damp * math.sin(a), 22 * damp * math.cos(a), 0)
    P['body'].r += V3(-16 * damp, 10 * damp * math.sin(a), 0)
    for S, o in (('L', 0), ('R', 1.5)):
        raise_arm(P, S, damp * (75 + 20 * math.sin(a + o)), 0, 30 * damp * math.cos(a + o), 0, 30 * damp * math.sin(a))
    eyes(P, 1 + .28 * damp)
    P['mouth'].s = V3(1 - .15 * damp, 1, 1 + .35 * damp)
    wobble(P, ch, lambda d: (25 * damp * math.cos(a - d), 30 * damp * math.sin(a - d)))


def fall(P, t, ch):
    w = TAU * t
    squash(P['body'], 1.1 + .05 * math.sin(2 * w))
    P['body'].l += V3(0, 0, .16)
    P['body'].r += V3(-10 + 8 * math.sin(w), 13 * math.cos(w), 0)
    P['head'].r += V3(-6 + 9 * math.cos(w), 16 * math.sin(w), 0)
    for S, o in (('L', 0), ('R', math.pi)):
        raise_arm(P, S, 52 + 32 * math.sin(2 * w + o), 38 * math.cos(2 * w + o), 26 * math.sin(2 * w + o - .8), 0,
                  40 * math.sin(2 * w + o - 1.5))
        P['foot' + S].l += V3(0, -.24 * math.sin(2 * w + o), .2 + .12 * math.cos(2 * w + o))
        P['foot' + S].r += V3(-25 + 30 * math.sin(2 * w + o), 0, 0)
    eyes(P, 1.13 + .04 * math.sin(2 * w))
    P['mouth'].s = V3(1.02, 1, 1.4 + .1 * math.sin(2 * w))
    wobble(P, ch, lambda d: (20 * math.sin(2 * w - d), 22 * math.cos(w - d)))


def win(P, t, ch):
    w = TAU * t
    hop = abs(math.sin(2 * w)) if ch.win != 1 else abs(math.sin(w))
    P['root'].l += V3(0, 0, .3 * hop * (1 if ch.win == 1 else .55))
    squash(P['root'], .84 + .28 * hop)
    if ch.win == 1:  # ugrós pörgés
        P['root'].r += V3(0, 0, 360 * t)
    if ch.win == 2:  # csípőkörzés
        P['body'].r += V3(12 * math.cos(w), 16 * math.sin(w), 0)
        P['body'].l += V3(.13 * math.sin(w), -.08 * math.cos(w), 0)
    else:
        P['body'].r += V3(0, 13 * math.sin(w), 16 * math.sin(w))
        P['body'].l += V3(.12 * math.sin(w), 0, 0)
    P['head'].r += V3(6 * math.cos(2 * w), -20 * math.sin(w), 0)
    for S, o in (('L', 0), ('R', math.pi)):
        pump = math.sin(w + o)
        raise_arm(P, S, 50 + 38 * pump, 14 * pump, 26 + 20 * math.sin(2 * w + o), 0, 35 * math.sin(4 * w))
        if ch.win != 1:
            P['foot' + S].l += V3(0, 0, .24 * max(0, pump))
            P['foot' + S].r += V3(-25 * max(0, pump), 0, 0)
    P['mouth'].s = V3(1.08, 1, 1.18 + .12 * math.sin(2 * w))
    wobble(P, ch, lambda d: (12 * math.cos(2 * w - d), 24 * math.sin(w - d)))


def between(a, b):
    """Legrövidebb forgatás a irányból b irányba."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def reach(P, ch, S, elbow, wrist, amount=1.):
    """Gumikar: a könyököt és a csuklót a megadott pontra viszi (a test nyugalmi terében), a kar közben nyúlik."""
    rest = [ch.bones[n + S][0] for n in ('arm', 'fore', 'hand')]
    sh, el, wr = rest[0], rest[1] * (1 - amount) + V3(*elbow) * amount, rest[2] * (1 - amount) + V3(*wrist) * amount
    A, F = between(rest[1] - rest[0], el - sh), between(rest[2] - rest[1], wr - el)
    deg = lambda M: np.degrees(np.array(Matrix(M).to_euler()))
    P['arm' + S].r, P['fore' + S].r = deg(A), deg(A.T @ F)
    P['fore' + S].l = A.T @ (el - sh) - (rest[1] - rest[0])
    P['hand' + S].l = F.T @ (wr - el) - (rest[2] - rest[1])


def jump(P, t, ch):
    """Az utolsó kocka tartható légi póz."""
    st = key(t, (0, 1), (.27, .6), (.62, 1.26), (1, 1.12))
    air = key(t, (0, 0), (.3, 0), (.72, 1), (1, 1))
    crouch = key(t, (0, 0), (.27, 1), (.55, 0))
    squash(P['body'], st)
    P['body'].l += V3(0, 0, .16 * air - .06 * crouch)
    P['body'].r += V3(14 * crouch - 5 * air, 0, 0)
    P['head'].r += V3(8 * crouch - 9 * air, 0, 0)
    for S, o in (('L', 1), ('R', -1)):
        raise_arm(P, S, -14 * crouch + (54 + 8 * o) * air, 30 * crouch, 24 * air, 0, 26 * air)
        P['foot' + S].l += V3(-.05 * o * air, -.16 * air if o > 0 else .1 * air, (.4 if o > 0 else .3) * air)
        P['foot' + S].r += V3((-18 if o > 0 else 38) * air, 0, 0)
    eyes(P, 1 + .1 * air)
    P['mouth'].s = V3(1.04, 1, 1 + .25 * air - .15 * crouch)
    wobble(P, ch, lambda d: (12 * crouch - 13 * air, 5 * air))


def carry(P, t, ch):
    """Futás ütemére, a kezek a fej fölött tartják a (külön rajzolt) terhet."""
    w = TAU * t
    hop = abs(math.sin(w))
    squash(P['body'], .93 + .1 * hop)
    P['body'].l += V3(.03 * math.sin(w), 0, .1 * hop)
    P['body'].r += V3(2, 4 * math.sin(w), 4 * math.sin(w))
    P['head'].r += V3(3 * math.cos(2 * w), -5 * math.sin(w - .4), 0)
    for S, o, side in (('L', 0, 1), ('R', math.pi, -1)):
        c, s = math.cos(w + o), math.sin(w + o)
        foot = P['foot' + S]
        foot.l += V3(0, -.26 * c, .3 * max(0, s))
        foot.r += V3(-32 * c * (s > 0) - 6 * c, 0, 0)
        foot.s = V3(1, 1.12, .86) if s <= 0 else V3(.95, 1, 1.08)
        reach(P, ch, S, (side * (ch.elbow[0] + .04 * math.sin(2 * w)), -.06, ch.elbow[1]), (side * .5, -.06, 2.22))
    P['mouth'].s = V3(.92, 1, 1.05 + .1 * math.sin(2 * w))
    eyes(P, 1.05)
    for S in 'LR':  # a kocsányos szemek előrehajolnak a felemelt karok elől
        if 'stalk' + S in P:
            P['stalk' + S].r += V3(24, 0, 0)
    wobble(P, ch, lambda d: (12 + 6 * math.cos(2 * w - d), 8 * math.sin(w - d)))


def at(ch, bone, x=0., y=0., z=0.):
    """Egy csont nyugalmi helye, eltolva."""
    return V3(*ch.bones[bone][0]) + V3(x, y, z)


def fear(P, t, ch):
    """Összehúzza magát, a szája elé kapja a kezét, és reszket."""
    w = TAU * t
    shake = math.sin(7 * w)
    squash(P['body'], .88 + .02 * math.sin(2 * w))
    P['body'].l += V3(.022 * shake, .05, 0)
    P['body'].r += V3(-7, 2.2 * shake, 9 * math.sin(w))
    P['head'].r += V3(9, 2.5 * math.sin(7 * w + 1), 12 * math.sin(w))
    P['head'].l += V3(0, 0, -.05)
    for S, side in (('L', 1), ('R', -1)):
        wide = 'stalkM' in ch.names  # széles száj: elé és alá kell nyúlni
        wrist = at(ch, 'mouth', side * (.13 if wide else .2), -.62 if wide else -.3, (-.3 if wide else -.1) + .02 * math.sin(7 * w + side))
        sh = at(ch, 'arm' + S)
        reach(P, ch, S, (sh + wrist) / 2 + V3(side * .26, -.1, -.14), wrist, .92)
        P['foot' + S].l += V3(-.06 * side, 0, .05 * max(0, math.sin(4 * w + (side > 0) * math.pi)))
    eyes(P, 1.16 + .02 * shake)
    P['mouth'].s = V3(.8, 1, .75 + .08 * shake)
    wobble(P, ch, lambda d: (10 + 5 * math.cos(7 * w - d), 6 * math.sin(7 * w - d)))


def sad(P, t, ch):
    """Lógó fej, lógó karok, és loopban kettőt szipog."""
    w = TAU * t
    sob = max(0, math.sin(4 * w)) ** 3 * (1 if t < .5 else 0)
    squash(P['body'], .91 + .035 * math.sin(w) + .05 * sob)
    P['body'].r += V3(11, 2.5 * math.sin(w), 0)
    P['head'].r += V3(21 - 7 * sob, 4 * math.sin(w - .6), 7 * math.sin(w))
    P['head'].l += V3(0, -.05, -.05 + .03 * sob)
    for S, o in (('L', 0), ('R', .7)):
        raise_arm(P, S, -16 + 5 * sob, 12 + 7 * math.sin(w - o), -8, 6 * math.sin(w - 1 - o), 0)
    for b in ('eyeL', 'eyeR', 'eyeM'):
        if b in P:
            P[b].s = V3(1, 1, .72 - .2 * sob)
    P['mouth'].s = V3(.86, 1, .62 + .3 * sob)
    wobble(P, ch, lambda d: (17 + 5 * math.sin(w - d), 4 * math.sin(w - d)))


def laugh(P, t, ch):
    """Hátravetett fejjel nevet: az egyik kezével mutogat, a másikkal a hasát fogja."""
    w = TAU * t
    ha = abs(math.sin(2 * w))
    squash(P['body'], .93 + .12 * ha)
    P['body'].r += V3(-13 + 5 * ha, 5 * math.sin(w), 0)
    P['body'].l += V3(0, .04, .05 * ha)
    P['head'].r += V3(-15 + 9 * ha, 7 * math.sin(w), 0)
    sh = at(ch, 'armL')
    reach(P, ch, 'L', sh + V3(.17, -.3, .06), sh + V3(.16, -.7, .16 + .1 * ha), .95)
    sh = at(ch, 'armR')
    belly = V3(-.2, -.52, .62 + .04 * ha)
    reach(P, ch, 'R', (sh + belly) / 2 + V3(-.27, -.12, 0), belly, .9)
    for b in ('eyeL', 'eyeR', 'eyeM'):
        if b in P:
            P[b].s = V3(1.02, 1, .6 + .1 * ha)
    P['mouth'].s = V3(1.14, 1, 1.18 + .3 * ha)
    wobble(P, ch, lambda d: (-8 + 14 * math.cos(4 * w - d), 9 * math.sin(2 * w - d)))


def wave(P, t, ch):
    """Szökken egyet, és magasra emelt kézzel integet."""
    up = key(t, (0, 0), (.16, 1), (.84, 1), (1, 0))
    hop = max(0, math.sin(math.pi * min(1, t / .3)))
    a = TAU * 3 * t
    squash(P['body'], 1 + .1 * hop * up - .05 * (1 - up) + .02 * math.sin(a))
    P['root'].l += V3(0, 0, .22 * hop)
    P['body'].r += V3(-3 * up, -7 * up + 2 * math.sin(a), 0)
    P['head'].r += V3(-5 * up, 9 * up + 3 * math.sin(a - .8), 0)
    sh = at(ch, 'armL')
    reach(P, ch, 'L', sh + V3(.46, -.16, .34), sh + V3(.6 + .27 * math.sin(a), -.24, 1.0 - .07 * abs(math.sin(a))), up)
    P['handL'].r += V3(0, 26 * up * math.sin(a - .5), 0)
    raise_arm(P, 'R', 10 * up + 5 * math.sin(a), 0, 10 * up, 0, 0)
    P['mouth'].s = V3(1 + .08 * up, 1, 1 + .2 * up)
    eyes(P, 1 + .05 * up)
    wobble(P, ch, lambda d: (-9 * up, 11 * up * math.sin(a - d)))


def dizzy(P, t, ch):
    """Körbe-körbe dülöngél, a két szeme nem ugyanakkora."""
    w = TAU * t
    squash(P['body'], .95 + .04 * math.sin(2 * w))
    P['body'].r += V3(13 * math.cos(w), 15 * math.sin(w), 0)
    P['body'].l += V3(.07 * math.sin(w), -.05 * math.cos(w), 0)
    P['head'].r += V3(-17 * math.cos(w - .7), -20 * math.sin(w - .7), 14 * math.sin(w))
    for S, o in (('L', 0), ('R', math.pi)):
        raise_arm(P, S, 18 + 26 * math.sin(w + o), 14 * math.cos(w + o), 10, 0, 22 * math.sin(2 * w + o))
        P['foot' + S].l += V3(0, -.09 * math.sin(w + o), .1 * max(0, math.sin(w + o)))
    for b, o in (('eyeL', 0), ('eyeR', math.pi), ('eyeM', 1.6)):
        if b in P:
            k = 1 + .2 * math.sin(2 * w + o)
            P[b].s = V3(k, k, k)
    P['mouth'].s = V3(.95, 1, 1.05 + .14 * math.sin(w))
    wobble(P, ch, lambda d: (16 * math.cos(w - d), 18 * math.sin(w - d)))


def bored(P, t, ch):
    """Egyszeri unaloműző, mindenkinek a saját poénja. Az elején és a végén nyugalmi állás."""
    w = TAU * t
    on = key(t, (0, 0), (.14, 1), (.84, 1), (1, 0))
    who = ch.names
    squash(P['body'], 1 + .02 * math.sin(3 * w) * on)
    if 'brain' in who:  # Megkopogtatja a saját agyát, az pedig rezeg.
        tap = abs(math.sin(4 * w)) * on
        top = at(ch, 'brain', -.3, -.1, .42 + .14 * tap)
        sh = at(ch, 'armR')
        reach(P, ch, 'R', (sh + top) / 2 + V3(-.42, -.06, 0), top, on)
        raise_arm(P, 'L', -6 * on, 10 * on)
        P['head'].r += V3(4 * on, 9 * on, -10 * on)
        P['brain'].s = V3(1 + .1 * (1 - tap) * on, 1 + .1 * (1 - tap) * on, 1 - .16 * (1 - tap) * on)
        for b in ('eyeL', 'eyeR'):
            P[b].r += V3(-16 * on, 0, 0)
    elif 'mantle' in who:  # Nagyot nyújtózik, aztán felfújja és kiereszti a fejét.
        big = key(t, (0, 0), (.35, 1), (.6, 1), (.72, -.35), (.86, .1), (1, 0))
        squash(P['body'], 1 + .1 * big)
        P['mantle'].s = V3(1 + .3 * max(0, big), 1 + .3 * max(0, big), 1 + .16 * big)
        for S in 'LR':
            raise_arm(P, S, 74 * max(0, big), 0, 16 * big, 0, 20 * math.sin(5 * w) * on)
        P['head'].r += V3(-13 * big, 0, 0)
        P['mouth'].s = V3(1 - .2 * big, 1, 1 + .5 * max(0, big))
    elif 'stalkM' in who:  # A három szeme háromfelé néz, aztán egymásra.
        far = key(t, (0, 0), (.15, 1), (.45, 1), (.58, 0), (1, 0))
        near_ = key(t, (0, 0), (.5, 0), (.62, 1), (.84, 1), (1, 0))
        P['stalkL'].r += V3(-6 * near_, 26 * far - 17 * near_, 60 * near_)
        P['stalkR'].r += V3(-6 * near_, -26 * far + 17 * near_, -60 * near_)
        P['stalkM'].r += V3(-20 * far + 30 * near_, 0, 26 * math.sin(4 * w) * near_)
        P['head'].r += V3(0, 6 * math.sin(2 * w) * on, 0)
        eyes(P, 1 + .16 * near_)
        for S in 'LR':
            raise_arm(P, S, 20 * near_, 26 * near_, 34 * near_, 0, 0)
    elif 'topA' in who:  # Táncoltatja, ami a fején van, és kiölti a nyelvét.
        for n, b in enumerate(('topA', 'topF', 'topH')):
            P[b].r += V3(24 * on * math.sin(4 * w - n), 26 * on * math.sin(3 * w - 1.3 * n), 0)
        P['tongue'].s = V3(1 + .1 * on, 1 + .7 * on, 1)
        P['tongue'].r += V3(0, 0, 22 * on * math.sin(4 * w))
        P['head'].r += V3(-4 * on, 10 * on * math.sin(2 * w), 0)
        P['mouth'].s = V3(1 + .1 * on, 1, 1 + .22 * on)
        for S, o in (('L', 0), ('R', math.pi)):
            raise_arm(P, S, on * (26 + 22 * math.sin(4 * w + o)), 0, 24 * on, 0, 20 * on)
    elif 'ear1' in who:  # A fecskendő megböki, ettől a füle égnek áll.
        push = key(t, (0, 0), (.3, 0), (.42, 1), (.62, 1), (.8, 0), (1, 0))
        jolt = math.sin(18 * w) * push
        P['syr'].l += V3(.03, -.02, -.11) * push
        P['ear1'].r += V3(0, -22 * push, 0)
        P['ear2'].r += V3(0, -64 * push + 6 * jolt, 0)
        P['body'].l += V3(.02 * jolt, 0, 0)
        P['head'].r += V3(0, 3 * jolt, 0)
        eyes(P, 1 + .22 * push)
        P['mouth'].s = V3(1 - .1 * push, 1, 1 + .4 * push)
        look = key(t, (0, 0), (.12, 1), (.28, 1), (.36, 0), (1, 0))
        P['head'].r += V3(-6 * look, 12 * look, 16 * look)
        for S in 'LR':
            raise_arm(P, S, 58 * push + 6 * jolt, 0, 20 * push, 0, 0)
    else:  # Tócsává olvad, aztán visszapattan.
        melt = key(t, (0, 0), (.42, 1), (.6, 1), (.7, -.35), (.82, .12), (1, 0))
        squash(P['root'], 1 - .52 * melt)
        P['head'].r += V3(8 * max(0, melt), 8 * math.sin(3 * w) * on, 0)
        for S in 'LR':
            raise_arm(P, S, 26 * melt, 0, -10 * melt)
        eyes(P, 1 + .1 * melt, 1 - .3 * max(0, melt))
        P['mouth'].s = V3(1 + .2 * max(0, melt), 1, 1 - .3 * melt)
    wobble(P, ch, lambda d: (5 * on * math.cos(3 * w - d), 6 * on * math.sin(3 * w - d)))


CLIPS = {'Idle': (60, idle), 'Run': (18, run), 'Dash': (11, dash), 'Hit': (12, hit), 'Fall': (18, fall), 'Win': (36, win),
         'Jump': (11, jump), 'Carry': (18, carry),
         'Fear': (24, fear), 'Sad': (72, sad), 'Laugh': (24, laugh), 'Wave': (36, wave), 'Dizzy': (36, dizzy), 'Bored': (84, bored)}


# ---------------------------------------------------------------- anyagok
def materials(slick):
    out = []
    for name, rough, metal, alpha in (('Bor', slick, 0, 1), ('Fenyes', .12, 0, 1), ('Fem', .3, .75, 1), ('Uveg', .06, 0, .15)):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bs = nt.nodes['Principled BSDF']
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Color'
        nt.links.new(vc.outputs['Color'], bs.inputs['Base Color'])
        bs.inputs['Roughness'].default_value = rough
        bs.inputs['Metallic'].default_value = metal
        bs.inputs['Alpha'].default_value = alpha
        m.use_backface_culling = True
        if alpha < 1:
            m.surface_render_method = 'BLENDED'
        out.append(m)
    return out


STEEL, INK, BONE, ENAMEL, LAB = hexc('#d5dee5'), hexc('#17232d'), hexc('#fff0cf'), hexc('#f7fbfd'), hexc('#8ccbf0')
BRASS = hexc('#f2b93c')


def bolt(ch, at, direction, r, bone, length=1.):
    """Hatlapfejű csavar alátéttel."""
    R = frame(direction)
    ch.part(place(rlathe([(0, -.03), (r * 1.55, -.03), (r * 1.55, r * .16, r * .12), (0, r * .16)], 24), at, R), STEEL * .8, METAL, bone)
    V, F, _ = lathe([[(r * 1.06, 0), (r * 1.06, r * .62 * length), (r * .9, r * .8 * length)], [(r * .9, r * .8 * length), (0, r * .8 * length)]], 6)
    ch.part(place(flat(V, F), at, R), STEEL, METAL, bone)
    ch.part(place(rlathe([(r * .55, 0), (r * .55, r * 1.25 * length, r * .15), (0, r * 1.25 * length)], 16), at, R), STEEL * .75, METAL, bone)


def stitches(ch, origin, out, pts, n, size, color=INK, r=.017, bone=None, up=UP, seam=True):
    """Varrat: végigfutó besüppedt vonal, rajta a bőrbe bukó keresztöltések."""
    pts = np.asarray(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    at = lambda x: np.stack([np.interp(x, s, pts[:, i]) for i in (0, 1)], -1)
    if seam:
        ch.line(origin, out, at(np.linspace(0, s[-1], n * 3)), r * .55, color, bone=bone, seg=6, up=up)
    for i in range(n):
        x = s[-1] * (i + .5) / n
        d = norm(at(min(s[-1], x + .02)) - at(max(0, x - .02)))
        q = np.array([-d[1], d[0]]) * size + d * size * (.22 if i % 2 else -.22)
        ch.line(origin, out, [at(x) + q * t for t in (-1, -.8, -.4, 0, .4, .8, 1)], r, color, bone=bone, seg=8,
                lift=[-r * .9, r * .2, r * .75, r * .9, r * .75, r * .2, -r * .9], up=up)


def circle(r, n=28, c=(0, 0), ry=None):
    a = np.arange(n) * TAU / n
    return np.stack([np.cos(a) * r + c[0], np.sin(a) * (ry or r) + c[1]], 1)


def rrect(w, h, r, c=(0, 0), rot_=0., n=5, side=4):
    """Lekerekített téglalap körvonala, az oldalakon is pontokkal, hogy rásimuljon a testre."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        arc = [np.array([cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))]) for i in range(n + 1)]
        if out:
            out += [out[-1] * (1 - t) + arc[0] * t for t in np.linspace(0, 1, side + 1)[1:-1]]
        out += arc
    out += [out[-1] * (1 - t) + out[0] * t for t in np.linspace(0, 1, side + 1)[1:-1]]
    a = math.radians(rot_)
    return np.array(out) @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]) + c


def turn2(p, deg):
    a = math.radians(deg)
    return np.array([p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a)])


def barcode(ch, origin, out, w, h, tilt=0., bone=None, text=''):
    ch.decal(origin, out, rrect(w, h, .035, rot_=tilt), ENAMEL, .014, 3, bone)
    x = -w * .4
    for b in (1.6, .7, 1.2, .6, 2., .8, 1.1):
        bw = w * .046 * b
        ch.decal(origin, out, rrect(bw, h * .56, .002, turn2((x + bw / 2, h * .12), tilt), tilt, 1, 2), INK, .018, 1, bone)
        x += bw + w * .043
    p, n = ch.project(origin, out, [turn2((0, -h * .33), tilt)], .016)
    ch.part(place(glyphs(text, h * .24, .002), p[0], frame(n[0]) @ rot(z=tilt)), INK, SKIN, bone)


def labyrinth(sub=6, k1=3, k2=11, steps=40, seed=3):
    """Agytekervény-minta egy gömbön: ismételt élesítés, míg egyforma vastag, kanyargó redők maradnak."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    V = np.array([v.co for v in bm.verts])
    F = [tuple(v.index for v in f.verts) for f in bm.faces]
    E = np.array([(e.verts[0].index, e.verts[1].index) for e in bm.edges])
    bm.free()
    I, J = np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]]
    deg = np.bincount(I, minlength=len(V))

    def blur(u, k):
        for _ in range(k):
            u = .5 * u + .5 * np.bincount(I, u[J], len(V)) / deg
        return u
    u = np.random.default_rng(seed).normal(size=len(V))
    for _ in range(steps):
        a = blur(u, k1)
        u = np.tanh(6 * (a - blur(a, k2)) + .12)
        u /= np.abs(u).max()
    return V, F, blur(u, 2)


# ---------------------------------------------------------------- a hat alany
FACE = V3(0, -1, .85)  # a tekintet kicsit felfelé néz, hogy a magas kamerából is látszódjon


def agyas(ch):
    """0 - piros: üvegbúra alatt rázkódó agy, elektródák, egyik keze óriási."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, 1.0), 'body'); ch.bone('mouth', (0, -.6, 1.08), 'head')
    ch.ell((0, .01, .66), (.49, .44, .4), 'body')
    ch.ell((0, .02, 1.36), (.76, .63, .44), 'head', .2)
    ch.ell((0, -.27, 1.12), (.55, .45, .31), 'head', .2)
    ch.leg(1, (.24, 0, .42), (.3, 0, 0), .15, nail=hexc('#ffd9c2')); ch.leg(-1, (-.24, 0, .42), (-.3, 0, 0), .15, nail=hexc('#ffd9c2'))
    ch.arm(1, (.4, 0, .82), (.72, -.02, .66), (.88, -.1, .5), (.115, .085), .125)
    ch.arm(-1, (-.4, 0, .82), (-.76, -.04, .72), (-.93, -.16, .6), (.125, .135), .225, wristr=.13, spread=24)
    # Nyak a búrának: a fej teteje gallérrá szűkül, lapos a pereme
    zc, yc = 1.735, .12
    ch.add(lambda p: (smax(np.hypot(p[:, 0], p[:, 1] - yc) - .55, np.abs(p[:, 2] - 1.6) - .115, .06), None), 'head', .16)
    ch.region(ellf((0, -.44, .61), (.29, .3, .225)), hexc('#ff9c86'), .01)
    for c, r in (((.62, .33, 1.42), .13), ((.36, .56, 1.28), .1), ((-.55, .44, 1.36), .15), ((-.24, .62, 1.14), .085), ((.08, .5, .84), .12), ((-.3, .4, .62), .08),
                 ((.72, -.12, 1.22), .07), ((.66, -.2, 1.08), .045)):
        ch.spot(c, r, ch.dark)
    ch.eye((.27, -.56, 1.45), .255, FACE + V3(.06, 0, 0), hexc('#2fb6d8'), 'eyeL', lid=.2, low=-.1, tilt=9, veins=7)
    ch.eye((-.27, -.57, 1.42), .165, FACE + V3(.12, 0, -.08), hexc('#ffb52e'), 'eyeR', pupil=.36, lid=.42, low=.12, tilt=-14)
    ch.mouth((0, -.6, 1.13), (0, -1, .3), .4, .2, .1, lip=.042,
             bottom=((-.55, .13, .19), (-.16, .1, .13), (.32, .16, .22)), top=((-.12, .115, .1), (.2, .1, .085), (.62, .09, .08)))
    ch.ground()
    # Búra: gumitömítés, acélperem csavarokkal, üveg, benne az agy
    ch.bone('brain', (0, .06, 1.67), 'head')
    o = (0, yc, zc)
    ch.part(place(rlathe([(.5, -.05), (.585, -.05), (.6, -.02, .02), (.585, .02, .02), (.5, .02)], 40), o), LAB, SKIN, 'head')
    ch.part(place(rlathe([(.47, .01), (.6, .01, .02), (.6, .085, .03), (.545, .1, .02), (.52, .08, .01), (.46, .08)], 40), o), STEEL, METAL, 'head')
    for i in range(8):
        a = TAU * (i + .5) / 8
        ch.part(place(rlathe([(.036, -.01), (.036, .022, .014), (0, .028)], 12), o + V3(math.cos(a) * .6, math.sin(a) * .6, .048), frame(V3(math.cos(a), math.sin(a), 0))), STEEL * .7, METAL, 'head')
    ch.part(place(lathe([[(.535 * math.cos(a), .02 + .5 * math.sin(a)) for a in np.linspace(.1, 1.55, 11)]], 36), o), hexc('#d8fbff'), GLASS, 'head')
    ch.part(place(lathe([[(.54, .055), (.02, .06)]], 32), o), hexc('#7a1024'), SKIN, 'head')
    V, F, u = labyrinth()
    cleft = np.exp(-(V[:, 0] / .07) ** 2) * smooth(-.5, .1, V[:, 2])
    ridge = np.sqrt(np.clip((u + .55) / 1.35, 0, 1))
    B = V * (1 + .15 * (ridge - .75) - .16 * cleft)[:, None]
    B = B * (.425, .435, .33) + V3(0, yc, 1.95)
    m = (ridge * (1 - .8 * cleft))[:, None]
    n0 = len(B)
    V2, F2 = remesh(B, F, .36, 0)
    near = np.array([np.argmin(((B - v) ** 2).sum(1)) for v in V2])
    ch.part((V2, F2, normals(V2, F2)), hexc('#c23a68') * (1 - smooth(.35, .85, m[near])) + hexc('#ffb0c1') * smooth(.35, .85, m[near]), GLOSS, 'brain')
    ch.extras = [('brain', .55, .8)]

    def finish():
        for s in (1, -1):  # elektródák: aljzat, porcelán szigetelő, réz gomb
            d = norm(V3(s, .1, .25))
            p, _ = ch.snap(V3(s * .74, .06, 1.5))
            R = frame(d)
            ch.part(place(rlathe([(0, -.05), (.115, -.05), (.115, .025, .02), (.07, .035)], 24), p, R), STEEL * .85, METAL, 'head')
            ch.part(place(rlathe([(.065, 0), (.065, .05), (.088, .062, .015), (.088, .082, .015), (.058, .095, .01), (.08, .108, .015), (.08, .126, .015), (.045, .14)], 24), p, R), ENAMEL, GLOSS, 'head')
            ch.part(place(rlathe([(.035, .1), (.035, .2)], 14), p, R), STEEL, METAL, 'head')
            ch.part(place(ball(20, 13), p + d * .26, None, .095), hexc('#ffd84a'), GLOSS, 'head')
            # vezeték az elektródától a perem alá
            q = V3(s * .52, .42, 1.76)
            ch.part(tube(spline([p + d * .03 + V3(0, .1, .03), p + V3(s * .1, .26, .02), p + V3(-s * .02, .42, .1), q], 14), .024, 8), INK, SKIN, 'head')
        stitches(ch, (-.5, -.3, 1.24), (-.8, -.7, .3), [(-.13, .14), (-.03, .03), (.02, -.15)], 5, .055, r=.0125)
    ch.finish, ch.calm = finish, {'eyeL': .6}
    ch.bone('eyeL', (.27, -.5, 1.47), 'head'); ch.bone('eyeR', (-.27, -.5, 1.44), 'head')
    return 10000


def lerp(A, t):
    i = np.clip(t.astype(int), 0, len(A) - 2)
    f = (t - i)[:, None] if A.ndim > 1 else t - i
    return A[i] * (1 - f) + A[i + 1] * f


def near(p, P, Rr):
    """A görbe legközelebbi pontja: (paraméter, odamutató vektor, távolság, ottani sugár)."""
    best, T = np.full(len(p), 9.), np.zeros(len(p))
    for i in range(len(P) - 1):
        e = P[i + 1] - P[i]
        t = np.clip((p - P[i]) @ e / (e @ e), 0, 1)
        x = np.linalg.norm(p - P[i] - t[:, None] * e, axis=1)
        m = x < best
        best[m], T[m] = x[m], i + t[m]
    return T, p - lerp(P, T), best, lerp(np.asarray(Rr), T)


def polip(ch):
    """1 - kék: polipfej, hat kunkorodó csáplábbal, monoklival és fülcédulával."""
    ch.bone('body', (0, 0, .5), 'root'); ch.bone('head', (0, 0, .95), 'body'); ch.bone('mouth', (0, -.55, 1.05), 'head')
    pale = hexc('#a9dcff')
    ch.ell((0, 0, .72), (.41, .39, .34), 'body')
    ch.ell((0, -.06, 1.18), (.58, .5, .39), 'head', .2)
    ch.bone('mantle', (0, .15, 1.45), 'head')
    ch.ell((0, .25, 1.7), (.58, .6, .5), 'mantle', .28, None, rot(x=-30))
    ch.ell((0, .58, 1.98), (.38, .4, .34), 'mantle', .3)
    ch.ell((0, .8, 2.1), (.17, .2, .16), 'mantle', .25)
    ch.extras = [('mantle', .75, .9)]
    ch.region(ellf((0, -.44, .77), (.25, .3, .205)), pale, .01)
    for i, (name, a) in enumerate((('footL', -58), ('footR', -122), ('sideL', 2), ('sideR', 178), ('backL', 58), ('backR', 122))):
        d = V3(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)
        side = V3(-d[1], d[0], 0) * (1 if i % 2 else -1)
        ch.bone(name, d * .5 + V3(0, 0, .12), 'root')
        # Le a padlóig, aztán csigavonalban felkunkorodik
        pts, rad = [d * .14 + UP * .56, d * .34 + UP * .31, d * .53 + UP * .145], [.2, .165, .14]
        c = d * .755 + UP * .275
        for t in np.linspace(0, 1, 9):
            w, rr = math.radians(-100 + 330 * t), .16 - .105 * t
            pts.append(c + d * math.cos(w) * rr + UP * math.sin(w) * rr + side * (.02 + .15 * t))
            rad.append(.125 - .078 * t)
        P, Rr = ch.curve(pts, rad, [(0, {'body': 1}), (.12, {'body': 1}), (.36, {name: 1}), (1, {name: 1})], .13, 26)
        T = norm(np.gradient(P, axis=0))
        O = norm(np.cross(T, np.cross(d, UP)))  # kifelé (a csiga külső oldala, lent a padló felé)
        O = np.where((O @ -UP)[8] > 0, 1, -1) * O

        def under(p, P=P, Rr=Rr, O=O):  # világos alsó oldal, hegyesen kezdődik
            t, v, l, rr = near(p, P, Rr)
            o = norm(lerp(O, t))
            c = (v * o).sum(1) / np.maximum(l, 1e-6)
            return np.maximum((.5 + .7 * (1 - smooth(4.5, 10, t)) - c) * rr, l - rr * 1.7)
        ch.region(under, pale * .5 + ch.main * .5, fine=.04)
        S_ = norm(np.cross(O, T))
        for j, f in ((10, 1), (12, 1), (14, 1), (16, 1), (18, 1), (20, 1), (22, .95), (24, .9)):  # tapadókorongok párban a külső oldalon
            for s in (1, -1):
                n = norm(O[j] + S_[j] * s * .5)
                r = Rr[j] * .36 * f
                if (P[j] + n * Rr[j])[2] < .02:
                    continue
                ch.part(place(rlathe([(.95, -.5), (1, .18, .1), (.8, .4, .12), (.5, .2, .1), (.02, .08)], 11, 1), P[j] + n * Rr[j] * .97, frame(n), r), pale, SKIN, name)
        if i > 1:
            ch.extras.append((name, .7, i * 1.3))
    ch.arm(1, (.36, 0, .92), (.74, -.02, .85), (.96, -.12, .86), (.12, .09), .13)
    ch.arm(-1, (-.36, 0, .92), (-.74, -.04, .84), (-.96, -.14, .84), (.12, .09), .13)
    for c, r in (((.32, .28, 2.2), .16), ((-.14, .0, 2.2), .1), ((-.47, .33, 2.0), .165), ((.56, .5, 1.78), .1), ((.02, .8, 2.3), .13),
                 ((-.36, .78, 1.8), .12), ((.24, .86, 1.8), .14), ((-.44, -.06, 1.98), .07), ((.18, -.02, 2.12), .055), ((-.5, .42, 1.45), .08), ((.1, .45, 1.32), .1)):
        ch.spot(c, r, pale * .72 + ch.main * .3)
        if r > .09:
            ch.spot(c, r * .56, ch.main * .8, bump=-.005)
    er, el = V3(-.25, -.5, 1.53), V3(.31, -.48, 1.46)
    ch.eye(er, .28, FACE + V3(-.05, 0, .05), hexc('#ffb01f'), 'eyeR', pupil=.34, lid=.06, low=-.12, tilt=-8)
    ch.eye(el, .18, FACE + V3(-.12, 0, 0), hexc('#ff5d8a'), 'eyeL', lid=.5, low=.05, tilt=14)
    ch.mouth((0, -.5, 1.1), (0, -1, .2), .29, .14, .06, lip=.036, depth=.14, side=.012,
             top=((-.52, .1, .1), (-.14, .1, .13, '#ffc53a'), (.22, .09, .08), (.56, .11, .1)))
    ch.ground()

    def finish():
        g = norm(FACE)  # monokli: réz keret, lánc a fülcédulához
        c = er + g * .15
        R = frame(g)
        ch.part(place(rlathe([(.262, -.035), (.31, -.035, .01), (.325, 0, .012), (.31, .035, .01), (.275, .04, .008), (.262, .01, .005), (.262, -.035)], 44), c, R), BRASS, METAL, 'head')
        k = c + R @ V3(-.335, -.02, 0)
        ch.part(place(rlathe([(0, -.03), (.03, -.03, .01), (.03, .03, .01), (0, .03)], 12), k, R), BRASS, METAL, 'head')
        # Lánc: a monokli szélétől a fej oldalán hátra
        e, n = ch.snap(V3(-.6, .3, 1.62))
        path = spline([k, k + V3(-.05, .12, -.17), (k + e) / 2 + V3(-.05, 0, -.27), e + V3(0, -.1, -.13), e + n * .03], 60)
        for _ in range(3):  # a lánc a fejre simul
            path = path + ch.grad(path) * np.maximum(.028 - ch.dist(path), 0)[:, None]
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        m = int(s[-1] / .042)
        for i in range(m):
            p = np.array([np.interp((i + .5) * s[-1] / m, s, path[:, a]) for a in range(3)])
            ch.part(place(ball(8, 6), p, None, .021), BRASS, METAL, 'head')
        ch.part(place(rlathe([(0, -.02), (.035, -.02), (.035, .02, .012), (0, .028)], 14), e, frame(n)), BRASS, METAL, 'head')
        # Fülcédula: a köpenybe lőtt sárga állatjelölő, rajta a sorszám
        e, n = ch.snap(V3(.62, .1, 1.78))
        R = frame(norm(n + V3(0, -.25, .1)))
        at = e + n * .035 + R @ V3(0, -.1, 0)
        o = np.concatenate([rrect(.25, .24, .045, (0, -.05)), ]) 
        o = np.array([(x * (1 - .55 * float(smooth(.0, .12, np.float64(y)))), y if y < .06 else .06 + (y - .06) * 3.2) for x, y in o])
        ch.part(place(plate(o, .032, .01), at, R), hexc('#ffd23d'), SKIN, 'mantle')
        ch.part(place(glyphs('2', .2, .004), at + R @ V3(0, -.055, .017), R), INK, SKIN, 'mantle')
        ch.part(place(rlathe([(0, -.06), (.036, -.06), (.036, .03, .012), (0, .036)], 16), at + R @ V3(0, .095, 0), R), STEEL, METAL, 'mantle')
    ch.finish = finish
    ch.bone('eyeL', (.31, -.42, 1.47), 'head'); ch.bone('eyeR', (-.25, -.42, 1.53), 'head')
    ch.win, ch.droop, ch.calm = 2, 30, {'eyeR': .25}
    return 12000


def plate(outline, thick, bev):
    """Lekerekített élű lapka az xy síkban."""
    o = np.asarray(outline, float)
    c = o.mean(0)
    rings = [((o - c) * f + c, z) for f, z in ((.02, -thick / 2), (1 - bev * 8, -thick / 2), (1, -thick / 2 + bev), (1, thick / 2 - bev), (1 - bev * 8, thick / 2), (.02, thick / 2))]
    V = np.concatenate([np.c_[r, np.full(len(r), z)] for r, z in rings])
    F = grid_faces(len(rings), len(o))
    return V, F, normals(V, F)


def csapos(ch):
    """2 - sárga: szélesszájú varangytest, három különböző kocsányos szem."""
    ch.bone('body', (0, 0, .4), 'root'); ch.bone('head', (0, 0, .85), 'body'); ch.bone('mouth', (0, -.68, .95), 'head')
    orange, brown = hexc('#f08a12'), hexc('#e2700a')
    ch.ell((0, .02, .62), (.67, .57, .41), 'body')
    ch.ell((0, -.04, 1.05), (.8, .66, .41), 'head', .25)
    for s in (1, -1):
        ch.leg(s, (s * .32, 0, .4), (s * .4, 0, 0), .165, (.2, .3, .125), nail=None, toe=1.12)
        for u in (-1, 0, 1):  # békatappancsok
            ch.region(ellf((s * .4 + u * .165, -.42 + .05 * u * u, .06), (.085, .085, .1)), orange, .004)
    ch.arm(1, (.58, 0, .74), (.86, -.05, .62), (.98, -.14, .5), (.125, .09), .135)
    ch.arm(-1, (-.58, 0, .74), (-.86, -.05, .62), (-.98, -.14, .5), (.125, .09), .135)
    tips = {'eyeL': ((.36, -.12, 1.25), (.62, -.2, 1.68), (.66, -.34, 1.98), .25), 'eyeM': ((-.02, 0, 1.3), (-.12, .1, 1.85), (-.04, -.08, 2.25), .3),
            'eyeR': ((-.42, -.1, 1.25), (-.72, -.12, 1.5), (-.76, -.28, 1.72), .17)}
    for i, (e, (a, b, c, r)) in enumerate(tips.items()):
        s = 'stalk' + e[-1]
        ch.bone(s, V3(*a) + V3(0, 0, .12), 'head'); ch.bone(e, c, s)
        mid = (V3(*a) + b) / 2 + V3(0, .04, 0)
        ch.curve([a, mid, b, c], [.19, .105, .08, .1], [(0, {'head': 1}), (.12, {'head': 1}), (.5, {s: 1}), (1, {s: 1})], .2, 16)
        ch.extras.append((s, 1.15, .5 + i * .9))
    ch.region(ellf((0, -.6, .5), (.47, .42, .3)), hexc('#fff0b8'), .012)
    for c, r in (((.47, .42, 1.26), .15), ((.12, .55, 1.32), .11), ((-.33, .5, 1.27), .165), ((-.68, .25, 1.12), .1), ((.74, .16, 1.08), .1),
                 ((.27, .62, .98), .12), ((-.1, .64, .95), .13), ((-.5, .5, .85), .1), ((.55, .42, .78), .13), ((-.2, .55, .62), .09), ((.1, .57, .66), .07),
                 ((.3, -.46, 1.36), .05), ((.4, -.4, 1.34), .032), ((-.55, -.36, 1.25), .04)):
        ch.spot(c, r, orange)
    ch.eye(tips['eyeL'][2], .25, FACE + V3(.12, 0, 0), hexc('#35c46a'), 'eyeL', lid=.34, low=-.2, tilt=12, lidcol=orange, lidk=.07, back=9)
    ch.eye(tips['eyeM'][2], .3, FACE + V3(-.05, 0, 0), hexc('#3b8bff'), 'eyeM', pupil=.32, lid=.16, low=-.2, lidcol=orange, lidk=.07, veins=8, back=9)
    ch.eye(tips['eyeR'][2], .17, FACE + V3(-.2, 0, .1), hexc('#e8452c'), 'eyeR', pupil=.5, lid=.5, low=-.05, tilt=-18, lidcol=orange, lidk=.06, back=9)
    ch.mouth((0, -.66, 1.03), (0, -1, .42), .58, .28, .14, lipcol=brown, lip=.044, depth=.2, tongue=.45, reach=.46,
             top=((-.74, .12, .11), (-.44, .15, .16), (.12, .18, .22), (.46, .13, .13), (.75, .11, .1)),
             bottom=((-.24, .15, .14), (.36, .13, .12)))
    ch.ground()

    def finish():
        o, out, up = (-.17, -.34, 1.42), (-.1, -.75, .8), V3(0, 1, .6)  # ragtapasz a homlokon
        for a in (32, -40):
            ch.decal(o, out, rrect(.33, .115, .055, rot_=a), hexc('#ffc9a3'), .014 if a > 0 else .024, 3, up=up)
        ch.decal(o, out, rrect(.105, .1, .015, rot_=-40), hexc('#ffe2c8'), .031, 2, up=up)
        for t in (-.115, -.085, .085, .115):
            for v in (-.022, .022):
                p, n = ch.project(o, out, [turn2((t, v), -40)], .0245, up=up)
                ch.part(place(lathe([[(.0075, 0), (.001, .001)]], 8), p[0], frame(n[0])), hexc('#c98a63'), SKIN)
    ch.finish = finish
    ch.win = 1
    return 10500


def nyalka(ch):
    """3 - zöld: félig elolvadt nyálka, a fején átszúrt combcsonttal és kilátszó bordákkal."""
    ch.slick, ch.soft = .16, .035
    ch.bone('body', (0, 0, .4), 'root'); ch.bone('head', (0, 0, 1.05), 'body'); ch.bone('mouth', (0, -.5, 1.12), 'head')
    ch.ell((0, 0, 1.5), (.56, .52, .48), 'head')
    ch.ell((.06, .02, 1.93), (.26, .26, .2), 'head', .3)
    ch.ell((0, -.02, 1.15), (.62, .56, .4), 'head', .25)
    ch.ell((0, 0, .7), (.61, .55, .4), 'body', .25)
    ch.ell((0, .02, .44), (.8, .7, .16), 'body', .25)
    # Lecsöppenő szegély: mindegyik csepp nyakas, a végén kövér
    for a, r, l in ((20, .1, .25), (52, .075, .13), (85, .11, .29), (118, .08, .16), (150, .1, .3), (182, .08, .15), (-22, .085, .13),
                    (-60, .09, .2), (-95, .075, .12), (-128, .1, .25), (-158, .08, .14)):
        p = V3(math.cos(math.radians(a)) * .71, math.sin(math.radians(a)) * .61, .44)
        e = p + V3(p[0] * .07, p[1] * .07, -l)
        ch.curve([p, p * .4 + e * .6 + V3(0, 0, .02), e], [r * 1.0, r * .72, r * 1.02], 'body', .12, 8)
    ch.leg(1, (.27, -.02, .42), (.33, -.14, 0), .15, (.22, .3, .115)); ch.leg(-1, (-.27, -.02, .42), (-.33, -.14, 0), .15, (.22, .3, .115))
    for s, up in ((1, .03), (-1, .02)):
        ch.arm(s, (s * .48, 0, 1.02), (s * .86, -.04, .86 + up), (s * 1.06, -.14, .72 + up), (.14, .105), .15, wristr=.095)
        S = 'L' if s > 0 else 'R'
        ch.curve([(s * .76, -.04, .87 + up), (s * .77, -.04, .77 + up), (s * .77, -.04, .67 + up)], [.05, .036, .056], 'arm' + S, .11, 8)
        ch.curve([(s * .92, -.1, .8 + up), (s * .925, -.1, .72 + up), (s * .925, -.1, .665 + up)], [.04, .026, .038], 'fore' + S, .08, 8)
    ch.curve([(-.42, -.32, 1.1), (-.49, -.41, .96), (-.5, -.42, .82)], [.07, .055, .082], 'head', .1, 8)
    ch.curve([(.5, .2, 1.1), (.57, .25, .97), (.58, .26, .84)], [.07, .055, .08], 'head', .1, 8)
    ch.paint.append((lambda p: smooth(.7, .1, p[:, 2]) * .6, hexc('#12875a')))
    ch.paint.append((lambda p: smooth(1.45, 2.1, p[:, 2]) * .55, hexc('#b6ff6e')))
    for c, r in (((.3, .46, 1.3), .1), ((-.3, .47, 1.45), .13), ((.0, .57, .95), .15), ((-.45, .37, .8), .1), ((.42, .42, .7), .11), ((.2, .4, 1.72), .06), ((-.1, .52, 1.2), .05)):
        ch.spot(c, r, hexc('#a4f05a') * .8, bump=.014)
    # Kiolvadt ablak a mellkason, benne a bordákkal
    wo, wout = V3(0, -.6, .69), V3(0, -1, .18)
    WR = frame(wout)
    egg = np.array([(math.cos(a) * .275 * (1 + .1 * math.sin(a)), math.sin(a) * .205) for a in np.arange(40) * TAU / 40])

    def win_sd(p):
        q = (p - wo) @ WR
        s = np.full(len(p), 1.)
        m = (np.abs(q[:, 0]) < .6) & (np.abs(q[:, 1]) < .5) & (q[:, 2] > -.4)
        s[m] = np.maximum(polysd(q[m, :2], egg), -q[m, 2] - .32)
        return s
    lvl = len(ch.mods)

    def window(p, d):
        s, base = win_sd(p), d
        d = np.where(s < .3, smin(d, np.sqrt((s - .01) ** 2 + d * d + 1e-9) - .034, .05), d)
        return np.where(s < .3, smax(d, np.minimum(-s, base + .15), .03), d)
    ch.mods.append(window)
    ch.region(lambda p: np.maximum(win_sd(p) + .012, ch.dist(p, lvl) - .005), lambda p: hexc('#0a5a33') + (hexc('#0f7a42') - hexc('#0a5a33')) * smooth(-.12, 0, ch.dist(p, lvl))[:, None])
    # A csont két vége körül felgyűrődő nyálka
    a, b = V3(-.82, .06, 1.64), V3(.8, .1, 1.98)
    d = norm(b - a)
    for x in (-.53, .43):
        c = a + (b - a) * ((x - a[0]) / (b[0] - a[0]))
        ch.cap(c - d * .05, c + d * .05, .125, .115, 'head', .1)
    ch.eye((.24, -.43, 1.6), .25, FACE + V3(.05, 0, .05), hexc('#a04dff'), 'eyeL', lid=.16, low=-.16, tilt=6)
    ch.eye((-.25, -.51, 1.37), .185, FACE + V3(-.15, 0, -.35), hexc('#ff8a1f'), 'eyeR', pupil=.36, lid=.56, low=.0, tilt=-22)  # lecsúszó szem
    ch.mouth((.08, -.56, 1.16), (.05, -1, .25), .3, .17, -.05, lip=.04, depth=.15, wave=.012,
             top=((-.4, .11, .12), (.3, .14, .17)), bottom=((.0, .12, .11), (.5, .09, .08)))
    ch.ground()

    def finish():
        n = 11
        t = np.linspace(0, 1, n)
        ch.part(tube(a + (b - a) * t[:, None], .062 + .034 * np.abs(2 * t - 1) ** 3, 18), BONE, SKIN, 'head')
        for p, s in ((a, -1), (b, 1)):
            q = norm(np.cross(d, V3(0, 1, 0)))
            for o in (1, -1):
                ch.part(place(ball(20, 13), p + d * s * .055 + q * o * .092, np.stack([d, np.cross(q, d), q], 1), (.135, .12, .118)), BONE, SKIN, 'head')
        # Bordák: gerinc hátul, az ívek a nyílás pereme alá futnak
        pr = lambda uv, lift: ch.project(wo, wout, uv, lift, mods=lvl)[0]
        y = np.linspace(.2, -.2, 7)
        ch.part(tube(pr(np.c_[np.zeros(7), y], -.085), .036, 12), BONE, SKIN, 'body')
        for yy in (.14, .05, -.04, -.13):
            ch.part(place(ball(14, 9, .8), pr([(0, yy + .004)], -.062)[0], WR, (.05, .034, .036)), BONE * .97, SKIN, 'body')
        for yy, w in ((.115, .25), (.02, .285), (-.075, .25)):
            for s in (1, -1):
                u = np.linspace(.04, 1, 11)
                uv = np.c_[s * w * u, yy + .055 * np.sin(u * 2.5) - .075 * u ** 2]
                ch.part(tube(pr(uv, -.075 + .062 * np.sin(u * 2.3) - .07 * smooth(.8, 1, u)), .029 - .006 * u, 12), BONE, SKIN, 'body')
        for p, r in (((.44, -.34, 1.0), .06), ((.52, -.2, 1.3), .045), ((-.27, -.55, .98), .04), ((-.5, .1, 1.5), .06), ((.28, .3, 1.9), .05), ((.36, -.52, .92), .032), ((-.52, -.12, 1.2), .034)):
            q, nn = ch.snap(p)
            ch.part(place(ball(18, 11), q + nn * r * .25, None, r), hexc('#c9ff8f'), GLOSS)
    ch.finish = finish
    ch.bone('eyeL', (.24, -.36, 1.62), 'head'); ch.bone('eyeR', (-.25, -.44, 1.38), 'head')
    ch.win = 2
    return 12000


def fejkezes(ch):
    """4 - lila: nyurga tojásfej, a feje búbjából kinőtt harmadik karral, kilógó nyelvvel, vonalkóddal."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, .92), 'body'); ch.bone('mouth', (0, -.45, 1.0), 'head')
    pale = hexc('#e4b8ff')
    ch.ell((0, 0, .65), (.41, .37, .35), 'body')
    ch.ell((0, 0, 1.28), (.55, .5, .5), 'head', .22)
    ch.ell((0, -.14, 1.04), (.46, .4, .28), 'head', .2)
    ch.leg(1, (.2, 0, .4), (.26, 0, 0), .115, (.165, .26, .115), nail=pale, shin=.78); ch.leg(-1, (-.2, 0, .4), (-.26, 0, 0), .115, (.165, .26, .115), nail=pale, shin=.78)
    ch.arm(1, (.34, 0, .84), (.72, 0, .74), (.9, -.12, .5), (.095, .068), .14, length=1.12)
    ch.arm(-1, (-.34, 0, .84), (-.72, 0, .74), (-.9, -.12, .5), (.095, .068), .14, length=1.12)
    ch.arm(1, (0, .05, 1.66), (.34, .08, 1.94), (.12, .0, 2.2), (.15, .092), .165, host='head', names=('topA', 'topF', 'topH'), front=V3(1, -.2, 0), spread=30, wristr=.075, grip=.12)
    ch.extras = [('topA', .8, .3), ('topF', 1.3, 1.0), ('topH', 1.6, 1.7), ('tongue', 1., 1.2)]

    def stripes(p):  # hátul körbefutó, a végükön elvékonyodó csíkok
        side = np.abs(np.arctan2(p[:, 0], p[:, 1] + .02))  # 0 = hát közepe
        w = np.sin(p[:, 2] * 26 + 1.1 * np.cos(side * 2.2) + .8)
        s = (.1 + 1.1 * smooth(.5, 1.45, side) - w) * .034
        return np.maximum.reduce([s, .5 - p[:, 2], p[:, 2] - 1.66, (side - 1.5) * .3])
    ch.region(stripes, pale, .006, .02)
    ch.bone('eyeL', (.13, -.35, 1.42), 'head'); ch.bone('eyeR', (-.32, -.37, 1.28), 'head')
    ch.bone('tongue', (.12, -.58, .98), 'mouth')
    ch.eye((.13, -.38, 1.42), .32, FACE + V3(0, 0, .05), hexc('#4fd62f'), 'eyeL', pupil=.36, lid=.12, low=-.12, tilt=6, veins=8, fat=1.12)
    ch.eye((-.33, -.38, 1.26), .14, FACE + V3(.1, 0, 0), hexc('#ff5a36'), 'eyeR', pupil=.45, lid=.36, low=.0, tilt=-20)
    ch.mouth((0, -.5, 1.03), (0, -1, .15), .31, .15, .08, lip=.036, depth=.14, tongue=0,
             top=((-.55, .1, .1), (-.22, .115, .15), (.66, .09, .08)), bottom=((-.4, .09, .08),))
    ch.ground()

    def finish():
        # Nyelv: vastag szalag, középen barázdával, a száj sarkából lóg ki
        lv = 0
        q, n = ch.project((0, -.5, 1.0), (0, -1, .15), [(.12, .0), (.135, -.07)], [-.09, .035], mods=lv)
        p1 = q[1]
        path = np.array([q[0], (q[0] + p1) / 2 + V3(0, -.015, .025), p1, p1 + V3(.012, -.05, -.1), p1 + V3(.02, -.055, -.2), p1 + V3(.028, -.03, -.29)])
        P, wd, th = spline(path, 18, [.075, .082, .09, .1, .105, .085], [.03, .034, .036, .036, .036, .034])
        seg = 20
        P = np.concatenate([P, [P[-1] + norm(P[-1] - P[-2]) * x for x in (.03, .052, .062)]])
        wd, th = np.r_[wd, wd[-1] * .82, wd[-1] * .52, .004], np.r_[th, th[-1] * .85, th[-1] * .55, .003]
        T = norm(np.gradient(P, axis=0))
        V, C = [], []
        for i in range(len(P)):
            nn = norm(np.cross(V3(1, 0, 0), T[i]))
            nn = nn * (1 if nn[1] < 0 else -1)
            ang = np.arange(seg) * TAU / seg
            g = np.exp(-(np.cos(ang) / .22) ** 2) * (np.sin(ang) > 0)
            V.append(P[i] + np.outer(np.cos(ang) * wd[i], V3(1, 0, 0)) + np.outer(np.sin(ang) * th[i] * (1 - .5 * g), nn))
            C.append(hexc('#ff6f8b') * (1 - .75 * g[:, None]) + hexc('#d8385c') * .75 * g[:, None])
        V = np.concatenate(V)
        F = grid_faces(len(P), seg)
        nn = normals(V, F)
        if ((V - np.repeat(P, seg, 0)) * nn).sum() < 0:
            F = [f[::-1] for f in F]
            nn = -nn
        ch.part((V, F, nn), np.concatenate(C), GLOSS, 'tongue')
        barcode(ch, (-.12, -.4, .66), (-.3, -1, .1), .3, .22, -7, 'body', 'S-05')
        c, d = V3(.262, .055, 2.03), norm(V3(-.22, -.08, .26))  # kórházi karszalag
        R = frame(d)
        ch.part(place(rlathe([(.09, -.055), (.112, -.055, .008), (.112, .055, .008), (.09, .055)], 32), c, R), ENAMEL, SKIN, 'topF')
        k = norm(-V3(0, 1, 0) - d * (-V3(0, 1, 0) @ d))
        Q = np.stack([np.cross(d, k), d, k], 1)
        ch.part(place(ball(14, 9, .45), c + k * .112, Q, (.062, .044, .014)), LAB, SKIN, 'topF')
        ch.part(place(glyphs('5', .075, .003), c + k * .127, Q), INK, SKIN, 'topF')
        ch.part(place(rlathe([(.02, 0), (.02, .014, .006), (0, .016)], 12), c + k * .1 + Q[:, 0] * .095 - k * .045, frame(norm(k + Q[:, 0] * 1.4))), hexc('#ff4d6b'), GLOSS, 'topF')
    ch.elbow, ch.calm = (.84, 1.5), {'eyeL': .6}
    ch.finish = finish
    return 10500


def foltos(ch):
    """5 - narancs: két félből varrt plüsslény, féloldalas fülekkel, csavarokkal, fejébe szúrt fecskendővel."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, .95), 'body'); ch.bone('mouth', (0, -.52, 1.08), 'head')
    burnt, cream, thread = hexc('#c9480c'), hexc('#ffd99c'), hexc('#3a1a10')
    ch.box((0, 0, .68), (.46, .4, .36), .29, 'body', .15)
    ch.box((0, -.02, 1.36), (.7, .54, .45), .34, 'head', .13)
    ch.ell((0, -.37, 1.17), (.36, .3, .22), 'head', .14)
    ch.leg(1, (.24, 0, .42), (.3, 0, 0), .155, (.2, .27, .14), toes=0, shin=.86); ch.leg(-1, (-.24, 0, .42), (-.3, 0, 0), .155, (.2, .27, .14), toes=0, shin=.86)
    hands = [ch.arm(1, (.38, 0, .84), (.7, -.02, .74), (.86, -.12, .6), (.13, .11), .155, length=.8),
             ch.arm(-1, (-.38, 0, .84), (-.7, -.02, .74), (-.86, -.12, .6), (.13, .11), .155, length=.8)]
    ch.bone('ear1', (.46, .05, 1.72), 'head'); ch.bone('ear2', (.72, .06, 2.1), 'ear1')
    P, Rr = ch.curve([(.4, .04, 1.62), (.5, .05, 1.92), (.7, .05, 2.17), (.93, .0, 2.12), (1.05, -.07, 1.86)], [.13, .135, .15, .165, .12],
                     [(0, {'head': 1}), (.12, {'head': 1}), (.38, {'ear1': 1}), (.55, {'ear1': .6, 'ear2': .4}), (.78, {'ear2': 1}), (1, {'ear2': 1})], .1, 22)
    ch.ell((-.55, .04, 1.78), (.25, .13, .25), 'head', .07)
    # Varrásvonal: a két fél között végig sekély árok
    ch.mods.append(lambda p, d: d + .016 * np.exp(-(p[:, 0] / .02) ** 2) * smooth(.2, .32, p[:, 2]) * (np.abs(p[:, 0]) < .1))
    ch.dense += [(lambda p, k=k: np.abs(p[:, 0]) - k, .05) for k in (.05, .02)]
    torso, skull = ch.prims[0][0], ch.prims[1][0]
    ch.region(lambda p: np.maximum(-p[:, 0], np.minimum(p[:, 2] - .88, torso(p)[0] - skull(p)[0])), burnt)
    earo = ellf((-.55, .04, 1.78), (.25, .13, .25))
    ch.region(lambda p: np.maximum(earo(p) - .02, 1.71 - p[:, 2] + (p[:, 0] + .55) * .55), burnt)
    ch.region(ellf((-.56, -.11, 1.84), (.145, .12, .14)), cream, -.012)
    # A hosszú fül belseje
    Pf = P + V3(0, -1, 0) * (Rr * .95)[:, None]

    def inner(p):
        t, v, l, rr = near(p, Pf, Rr)
        u = t / (len(P) - 1)
        return l - rr * .66 * smooth(.2, .5, u) * (1 - .45 * smooth(.8, 1, u)) + .2 * (u < .2)
    ch.region(inner, cream, -.01)
    ch.region(ellf((0, -.62, 1.17), (.32, .3, .225)), cream, .008)
    for c, d, wr, el in hands:  # krém kesztyűk
        ch.region(lambda p, c=c, d=d, wr=wr: np.maximum(-((p - wr) @ d) + .0, np.linalg.norm(p - c, axis=1) - .4), cream, .008, .02)
    for s in (1, -1):
        ch.region(lambda p, s=s: np.maximum(p[:, 1] + .13 + (p[:, 2] - .1) * .5, ellf((s * .3, -.14, .07), (.33, .42, .235))(p)), cream, .006, .02)
    ch.extras = [('ear1', .7, .6), ('ear2', 1.5, 1.4), ('syr', .35, .2)]
    ch.bone('syr', (-.12, .12, 1.78), 'head')
    ch.bone('eyeL', (.29, -.42, 1.5), 'head'); ch.bone('eyeR', (-.33, -.48, 1.58), 'head')
    ch.eye((.29, -.46, 1.51), .265, FACE + V3(-.05, 0, 0), hexc('#28a5a0'), 'eyeL', pupil=.36, lid=.24, low=-.08, tilt=10, lidcol=burnt)
    ch.mouth((0, -.62, 1.14), (0, -1, .3), .24, .14, .05, top=((-.25, .14, .19), (.27, .14, .175)), lipcol=burnt, lip=.032, depth=.13)
    ch.ground()

    def finish():
        # Gombszem: perem, négy lyuk, kereszt cérna
        g = norm(FACE + V3(-.12, 0, 0))
        c = ch.project((-.33, -.5, 1.58), g, [(0, 0)], .03)[0][0]
        R = frame(g) @ rot(z=8)
        navy = hexc('#25304f')
        ch.part(place(rlathe([(0, -.05), (.185, -.05), (.2, -.01, .02), (.185, .05, .02), (.155, .05, .015), (.135, .025, .015), (0, .022)], 36), c, R), navy, GLOSS, 'eyeR')
        for x, y in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            ch.part(place(rlathe([(.034, .02), (.031, .034, .008), (.02, .03, .006), (.018, .024), (0, .0235)], 14), c + R @ V3(x * .05, y * .05, 0), R), navy * .45, GLOSS, 'eyeR')
        for a in (45, 135):
            u = R @ rot(z=a) @ V3(.07, 0, 0)
            ch.part(tube(spline([c + g * .012 - u, c + g * .05 - u * .75, c + g * (.056 if a < 90 else .08), c + g * .05 + u * .75, c + g * .012 + u], 9), .02, 8), hexc('#fff2d0'), SKIN, 'eyeR')
        # Orr: puha, lekerekített háromszög
        q, n = ch.project((0, -.62, 1.31), (0, -1, .35), [(0, 0)], .012)
        V, F, _ = ball(20, 13, .85)
        V = V * np.stack([.72 + .34 * V[:, 2], np.ones(len(V)), np.ones(len(V))], 1)
        f = frame(n[0])
        ch.part(place((V, F, normals(V, F)), q[0], np.stack([f[:, 0], -f[:, 2], f[:, 1]], 1), (.062, .036, .04)), hexc('#5a2412'), GLOSS, 'head')
        # Varratok a két fél határán
        stitches(ch, (0, .06, 1.8), (0, .1, 1), [(0, -.4), (0, .34)], 5, .07, thread, up=V3(0, 1, 0), bone='head', seam=False)
        stitches(ch, (0, .5, 1.3), (0, 1, .1), [(0, .3), (0, -.22)], 5, .07, thread, bone='head', seam=False)
        stitches(ch, (0, -.4, .66), (0, -1, .1), [(0, .2), (0, -.24)], 4, .06, thread, bone='body', seam=False)
        stitches(ch, (0, .4, .66), (0, 1, .1), [(0, .2), (0, -.22)], 4, .06, thread, bone='body', seam=False)
        # Foltok: fej hátulja, has oldala
        for o, out, w, h, a, col, bone in (((.32, .45, 1.55), (.25, .8, .7), .36, .32, 14, '#ffe08a', 'head'), ((-.24, -.36, .64), (-.5, -1, .05), .26, .24, -12, '#ffc24d', 'body')):
            ch.decal(o, out, rrect(w, h, .045, rot_=a), hexc(col), .02, 4, bone, puff=.012)
            for i in range(10):
                x, y = [(-.3, .5), (0, .5), (.3, .5), (.5, .22), (.5, -.22), (.3, -.5), (0, -.5), (-.3, -.5), (-.5, -.22), (-.5, .22)][i]
                m, k = np.array([x * w, y * h]), np.array([0, np.sign(y)]) if abs(y) == .5 else np.array([np.sign(x), 0])
                ch.line(o, out, [turn2(m + k * s, a) for s in (-.036, -.024, 0, .024, .036)], .0105, thread, bone=bone, seg=6, lift=[.012, .03, .03, .012, -.008])
        for s in (1, -1):
            p, _ = ch.snap(V3(s * .7, .02, 1.24))
            bolt(ch, p, (s, 0, .1), .1, 'head', 1.35)
        # Fecskendő: tű a fejben, zöld lötty, dugattyú, beosztás
        d = norm(V3(-.22, .3, 1))
        o, R = V3(-.12, .12, 1.72), frame(d)
        at = lambda prof, seg=28: place(rlathe(prof, seg), o, R)
        ch.part(at([(.02, 0), (.02, .16)], 12), STEEL, METAL, 'syr')
        ch.part(at([(0, .11), (.045, .11, .01), (.058, .17, .02), (.13, .2, .03), (.138, .25, .01), (0, .25)]), LAB, SKIN, 'syr')
        ch.part(at([(0, .235), (.106, .235, .01), (.106, .44, .01), (0, .44)]), hexc('#58ff5a'), GLOSS, 'syr')
        ch.part(place(lathe([[(.126, .235), (.126, .63)]], 28), o, R), hexc('#e6fbff'), GLASS, 'syr')
        for i, z in enumerate(np.linspace(.28, .56, 7)):
            w = .95 if i % 2 == 0 else .55
            a = np.linspace(-w / 2, w / 2, 6) - 1.35
            V = np.array([[math.cos(x) * .1275, math.sin(x) * .1275, z + e] for e in (-.006, .006) for x in a])
            F = grid_faces(2, 6, closed=False)
            ch.part(place((V, F, normals(V, F)), o, R), INK, SKIN, 'syr')
        ch.part(at([(0, .44), (.112, .44, .012), (.112, .465, .01), (.1, .475, .01), (.112, .485, .01), (.112, .51, .012), (0, .51)]), INK, SKIN, 'syr')
        ch.part(at([(.1, .615), (.19, .615, .015), (.195, .635, .012), (.19, .655, .015), (.1, .66)]), ENAMEL, SKIN, 'syr')
        ch.part(at([(.034, .5), (.034, .78)], 14), ENAMEL * .92, SKIN, 'syr')
        ch.part(at([(0, .765), (.135, .765, .015), (.142, .79, .012), (.135, .815, .015), (0, .82)]), LAB, SKIN, 'syr')
    ch.finish = finish
    return 10500


CAST = [('#ff4d4d', agyas), ('#3d9bff', polip), ('#ffd23d', csapos), ('#4ddb6a', nyalka), ('#c86bff', fejkezes), ('#ff8f2e', foltos)]


def make(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    color, design = CAST[i]
    ch = Creature(color)
    ch.slick = .42
    tris = design(ch)
    ch.names = list(ch.bones)
    ch.place_spots()
    for fill in ch.fills:
        fill()
    ch.finish()
    ch.build(f'Alany{i}', tris)
    ch.animate()
    kesz = os.path.join(OUT, f'alany-{i}.glb')  # a többiek is ebből dolgoznak: csak ellenőrzött, kész fájl kerül a helyére
    path = os.path.join(OUT, f'.uj-alany-{i}.glb')
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS',
        export_force_sampling=True, export_frame_range=False, export_optimize_animation_size=True, export_skins=True, export_influence_nb=4,
        export_vertex_color='MATERIAL', export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
        export_def_bones=False, export_rest_position_armature=True, export_apply=False)
    check(path, os.path.join(ITT, '..', '..', 'public', 'models', f'alany-{i}.glb'))
    os.replace(path, kesz)


def info(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    g = json.loads(raw[20:20 + n])
    A = g['accessors']
    prims = [p for m in g['meshes'] for p in m['primitives']]
    kids = {c: g['nodes'][i].get('name') for i, x in enumerate(g['nodes']) for c in x.get('children', [])}
    joints = {g['nodes'][j]['name']: (np.round(g['nodes'][j].get('translation', [0, 0, 0]), 3).tolist(), kids.get(j)) for j in g['skins'][0]['joints']}
    clips = {a['name']: round(max(A[s['input']]['max'][0] for s in a['samplers']), 3) for a in g['animations']}
    return {'tris': sum(A[p['indices']]['count'] // 3 for p in prims), 'kb': len(raw) // 1024, 'joints': joints, 'clips': clips,
            'mats': [m['name'] for m in g['materials']], 'mesh': [m['name'] for m in g['meshes']], 'color': all('COLOR_0' in p['attributes'] for p in prims),
            'lo': np.min([A[p['attributes']['POSITION']]['min'] for p in prims], 0).round(2).tolist(), 'hi': np.max([A[p['attributes']['POSITION']]['max'] for p in prims], 0).round(2).tolist()}


def check(path, old):
    """A kész fájlt az eredetihez méri: ugyanaz a csontváz, ugyanazok a mozdulatok, színek a csúcsokban."""
    a, b = info(path), info(old)
    print(os.path.basename(path), 'háromszög', a['tris'], f"({b['tris']})", 'KB', a['kb'], 'min', a['lo'], b['lo'], 'max', a['hi'], b['hi'], a['mats'], flush=True)
    assert a['joints'] == b['joints'], [(k, a['joints'].get(k), b['joints'].get(k)) for k in b['joints'] if a['joints'].get(k) != b['joints'].get(k)]
    assert all(a['clips'].get(k) == v for k, v in b['clips'].items()) and a['mesh'] == b['mesh'] and a['color']


if __name__ == '__main__':
    args = [int(a) for a in sys.argv[1:] if a.isdigit()]
    for i in args or range(len(CAST)):
        make(i)
