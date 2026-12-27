"""Selejtes kísérletek - a hat alany (public/models/alany-N.glb) teljes egészében kódból.

Futtatás:  .venv-blender/bin/python art/characters.py [index]

A test egy lágyan összeolvasztott távolságmező (SDF): ugyanabból a mezőből jön a felület, a sima
normálvektor, a szín és a csontsúly is. A szem, fog, csavar stb. külön kis háló, de a végén minden
egyetlen skinned meshbe kerül. Minden szín a COLOR_0-ban van (beégetett környezeti árnyékkal).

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

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models')
FPS = 30
SKIN, GLOSS, METAL, GLASS = range(4)
RNG = np.random.default_rng(7)
UP = np.array([0., 0., 1.])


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


def frame(z, up=UP):
    """Forgatás, amely a helyi Z-t a megadott irányba viszi; a helyi Y az `up` felé néz."""
    z = norm(z)
    if abs(z @ up) > .98:
        up = V3(0, -1, 0)
    x = norm(np.cross(up, z))
    return np.stack([x, np.cross(z, x), z], 1)


def rot(x=0, y=0, z=0):
    return np.array(Euler([math.radians(a) for a in (x, y, z)]).to_matrix())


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


def tube(path, radii, seg=8, closed=False, caps=True):
    P = np.asarray(path, float)
    R = np.full(len(P), radii, float) if np.isscalar(radii) else np.asarray(radii, float)
    if caps and not closed:  # lekerekített végek
        t0, t1 = norm(P[0] - P[1]), norm(P[-1] - P[-2])
        a, b = R[0], R[-1]
        P = np.concatenate([[P[0] + t0 * a, P[0] + t0 * a * .7], P, [P[-1] + t1 * b * .7, P[-1] + t1 * b]])
        R = np.concatenate([[a * .06, a * .72], R, [b * .72, b * .06]])
    n = len(P)
    T = norm(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else norm(np.gradient(P, axis=0))
    x = frame(T[0])[:, 0]
    V = []
    ang = np.arange(seg) * 2 * math.pi / seg
    for i in range(n):
        x = norm(x - T[i] * (x @ T[i]))
        y = np.cross(T[i], x)
        V.append(P[i] + R[i] * (np.cos(ang)[:, None] * x + np.sin(ang)[:, None] * y))
    V = np.concatenate(V)
    F = grid_faces(n, seg)
    if closed:
        F += [((n - 1) * seg + j, (n - 1) * seg + (j + 1) % seg, (j + 1) % seg, j) for j in range(seg)]
    return V, F, normals(V, F)


def lathe(lines, seg=14):
    """Forgástest a Z tengely körül. Minden töröttvonal külön sima darab, köztük éles él. (sugár, z) lentről fel."""
    Vs, Fs, k = [], [], 0
    ang = np.arange(seg) * 2 * math.pi / seg
    for line in lines:
        for r, z in line:
            Vs.append(np.stack([np.cos(ang) * max(r, 1e-3), np.sin(ang) * max(r, 1e-3), np.full(seg, z)], 1))
        Fs += grid_faces(len(line), seg, k)
        k += len(line) * seg
    V = np.concatenate(Vs)
    return V, Fs, normals(V, Fs)


def ball(seg=10, rings=7, power=1.):
    """Egységgömb; power < 1 esetén lekerekített kocka."""
    V, F, _ = lathe([[(math.sin(t), -math.cos(t)) for t in np.linspace(.02, math.pi - .02, rings)]], seg)
    V = np.sign(V) * np.abs(V) ** power
    return V, F, normals(V, F)


def place(part, at=(0, 0, 0), R=None, s=1.):
    V, F, N = part
    s = np.broadcast_to(np.asarray(s, float), 3)
    R = np.eye(3) if R is None else R
    return V * s @ R.T + np.asarray(at, float), F, norm(N / s) @ R.T


def halve(V, F):
    """Az X = 0 síkban elvágja a hálót és megkettőzi a határ csúcsait: side = -1 / +1 a két oldalon, máshol 0."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V]
    for f in F:
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=.012, plane_co=(0, 0, 0), plane_no=(1, 0, 0))
    out, side, faces, ids = [], [], [], {}
    for f in bm.faces:
        s = 1 if f.calc_center_median().x > 0 else -1
        ring = []
        for v in f.verts:
            k = (v, s if abs(v.co.x) < .0121 else 0)
            if k not in ids:
                ids[k] = len(out)
                out.append(v.co[:])
                side.append(k[1])
            ring.append(ids[k])
        faces += [(ring[0], ring[n], ring[n + 1]) for n in range(1, len(ring) - 1)]
    bm.free()
    return np.array(out), faces, np.array(side)


# ---------------------------------------------------------------- az alany
class Creature:
    def __init__(self, color):
        # Telítettebb és sötétebb a tiszta színnél: a játék ACES tónusleképezése mosná ki.
        self.main = hexc(color) ** 1.4 * .86
        self.dark = self.main ** 1.2 * .55
        self.light = self.main * .58 + np.array([1, .9, .7]) * .3
        self.prims, self.paint, self.parts, self.spots = [], [], [], []
        self.soft = .05  # a csontsúlyok átmenetének szélessége
        self.droop = 0  # ennyi fokkal lejjebb tartja a karját (ha a nyugalmi karja vízszintes)
        self.split = False  # éles színhatár az X = 0 síkban
        self.bones = {}
        self.extras = []  # (csont, erő, késés): utólag lengő részek
        self.win = 0
        self.bone('root', (0, 0, 0))

    def bone(self, name, at, parent=None):
        self.bones[name] = (np.asarray(at, float), parent)

    # --- távolságmező
    def add(self, dist, bones, k=.12, color=None):
        """bones: csontnév vagy [(t, {csont: súly})] a kapszula mentén."""
        self.prims.append((dist, bones, k, self.main if color is None else color))

    def ell(self, c, r, bones, k=.12, color=None, R=None):
        c, r = np.asarray(c, float), np.asarray(r, float)
        R = np.eye(3) if R is None else R

        def d(p):
            q = (p - c) @ R
            a = np.linalg.norm(q / r, axis=1)
            return a * (a - 1) / np.maximum(np.linalg.norm(q / r ** 2, axis=1), 1e-6), None
        self.add(d, bones, k, color)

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

    def chain(self, pts, radii, knots, k=.08, color=None):
        """Hajlékony nyúlvány kapszulákból; a knots a teljes hossz mentén (0..1) adja a csontokat."""
        n = len(pts) - 1
        for i in range(n):
            ts = [0, .33, .66, 1]
            self.cap(pts[i], pts[i + 1], radii[i], radii[i + 1],
                     [(t, mix(knots, (i + t) / n)) for t in ts], k if i == 0 else .05, color)

    def field(self, p):
        D, T, d = [], [], None
        for f, _, k, _ in self.prims:
            x, t = f(p)
            D.append(x)
            T.append(t)
            if d is None:
                d = x
            else:
                h = np.maximum(k - np.abs(d - x), 0) / k
                d = np.minimum(d, x) - h * h * k / 4
        return d, np.array(D), T

    def dist(self, p):
        return np.concatenate([self.field(q)[0] for q in np.array_split(p, max(1, len(p) // 60000))])

    def grad(self, p, e=.004):
        return norm(np.stack([self.dist(p + e * a) - self.dist(p - e * a) for a in np.eye(3)], 1))

    def weights(self, p):
        soft = self.soft
        _, D, T = self.field(p)
        S = np.exp(-(D - D.min(0)) / soft)
        W = np.zeros((len(p), len(self.names)))
        for s, t, (_, bones, _, _) in zip(S, T, self.prims):
            if isinstance(bones, str):
                W[:, self.names.index(bones)] += s
            else:
                ks = [k for k, _ in bones]
                for b in {b for _, w in bones for b in w}:
                    W[:, self.names.index(b)] += s * np.interp(t, ks, [w.get(b, 0) for _, w in bones])
        return W / W.sum(1, keepdims=True)

    def colors(self, p):
        _, D, _ = self.field(p)
        S = np.exp(-(D - D.min(0)) / .012)
        C = (S.T @ np.array([c for *_, c in self.prims])) / S.sum(0)[:, None]
        for mask, col in self.paint:
            m = np.clip(mask(p), 0, 1)[:, None]
            C = C * (1 - m) + (col(p) if callable(col) else col) * m
        return C

    def spot(self, c, r, col):
        """Kerek, kicsit kidomborodó folt; a c pont a felszín közelében van."""
        self.spots.append((V3(*c), r, col))

    def place_spots(self):
        for c, r, col in self.spots:
            for _ in range(4):
                c = c - self.grad(c[None])[0] * self.dist(c[None])[0]
            n = self.grad(c[None])[0]
            self.decal(c, n, circle(r, 12, ry=r * .86), col, .006, 2, up=V3(0, 0, 1) if abs(n[2]) < .9 else V3(0, 1, 0), puff=.02)

    def project(self, origin, out, uv, lift=0., up=UP):
        """Az (u, v) síkbeli pontokat az `out` iránnyal szemben a testfelületre vetíti."""
        R = frame(out, up)
        o = -R[:, 2]
        uv = np.asarray(uv, float)
        p = np.asarray(origin, float) + uv @ R[:, :2].T - o * .9
        t = np.zeros(len(p))
        for _ in range(60):
            t += np.clip(self.dist(p + t[:, None] * o) * .7, -.1, .2)
        t = np.minimum(t, 1.6)
        q = p + t[:, None] * o
        n = self.grad(q)
        return q + n * lift, n

    # --- külön hálók
    def part(self, part, color, mat=SKIN, bone=None):
        V, F, N = part
        C = np.broadcast_to(np.asarray(color, float), (len(V), 3)).copy()
        self.parts.append([V, F, N, C, mat, bone])

    def decal(self, origin, out, outline, color, lift=.012, rings=3, bone=None, mat=SKIN, up=UP, puff=0.):
        o = np.asarray(outline, float)
        c = o.mean(0)
        fr = np.linspace(1, .02, rings + 1)
        q, n = self.project(origin, out, np.concatenate([c + (o - c) * f for f in fr]), lift, up)
        h = np.repeat(np.sqrt(np.maximum(1 - fr ** 2, 0)), len(o))[:, None]
        q = q + n * h * puff
        F = grid_faces(rings + 1, len(o))
        if puff:
            n = normals(q, F)
        if callable(color):
            color = color(np.repeat(1 - fr, len(o)), np.concatenate([(o - c) * f for f in fr]))
        self.part((q, F, n), color, mat, bone)

    def line(self, origin, out, uv, r, color, mat=SKIN, bone=None, lift=0., closed=False, seg=5, up=UP):
        q, _ = self.project(origin, out, uv, lift, up)
        self.part(tube(q, r, seg, closed), color, mat, bone)

    def eye(self, at, r, gaze, iris, bone, pupil=.42, ring=.72, lid=None, tilt=0., lidcol=None, slit=False):
        """Szemgolyó éles íriszszéllel, csillanással; lid: mennyire lóg le a szemhéj (0..1)."""
        at = np.asarray(at, float)
        R = frame(gaze)
        edges = [0.03, pupil, pupil, ring, ring, ring + .09, ring + .09, 1.25, 1.75, 2.35, 3.1]
        white, black = hexc('#fffdf4'), hexc('#140d18')
        cols = [black, black, iris, iris * .55, iris * .22, iris * .22, white, white, white, white, white]
        seg = 16
        V, F, N = lathe([[(math.sin(a), math.cos(a)) for a in edges[::-1]]], seg)
        N = norm(V)
        if slit:
            z = V[:, 2] > math.cos(pupil + .01)
            V[z, 0] *= .45
        C = np.repeat(np.array(cols[::-1]), seg, 0)
        self.parts.append([*place((V, F, N), at, R, r), C, GLOSS, bone])
        for (dx, dy), s in (((-.42, .5), .25), ((.38, -.3), .11)):
            h = lathe([[(math.sin(a), math.cos(a)) for a in (s, s * .5, .01)]], 9)
            self.part(place(h, at, frame(R @ norm(V3(dx, dy, 1.0))), r * 1.02), (1, 1, 1), GLOSS, bone)
        if lid is not None:
            a0 = 1.5
            pole = R @ rot(z=tilt) @ rot(x=-(86 + 50 - lid * 60)) @ V3(0, 0, 1)
            L = frame(pole, R[:, 2])
            prof = [(math.sin(a) * s, math.cos(a) * s) for a, s in ((a0, 1.0), (a0 + .05, 1.1), (a0 - .1, 1.15))]
            prof += [(math.sin(a) * 1.12, math.cos(a) * 1.12) for a in (1.0, .6, .02)]
            self.part(place(lathe([prof], 18), at, L, r), self.dark if lidcol is None else lidcol, SKIN, bone)

    def mouth(self, origin, out, w, h, curve, top=(), bottom=(), lip=.045, tongue=True, wave=0., bone='mouth', lipcol=None):
        """top/bottom fogak: (u, szélesség, hossz[, szín]) - u a száj mentén -1..1."""
        n = 13
        u = np.linspace(-1, 1, n)
        ytop = lambda u: curve * u ** 2 + wave * np.sin(u * 7)
        ybot = lambda u: curve * u ** 2 - h * np.sqrt(np.maximum(1 - u ** 2, 0)) ** .8 + wave * np.sin(u * 7)
        outline = np.concatenate([np.stack([u * w, ytop(u)], 1), np.stack([u * w, ybot(u)], 1)[-2:0:-1]])
        rows = np.linspace(0, 1, 5)
        G = np.concatenate([np.stack([u * w, ytop(u) * (1 - r) + ybot(u) * r], 1) for r in rows])
        q, nn = self.project(origin, out, G, .014)
        inner = np.repeat(rows, n)[:, None]
        dark, red = hexc('#2a0714'), hexc('#7c1530')
        self.part((q, [f[::-1] for f in grid_faces(5, n, closed=False)], nn), dark * (1 - inner) + red * inner, SKIN, bone)
        self.line(origin, out, outline, lip, self.dark if lipcol is None else lipcol, bone=bone, closed=True, seg=6)
        if tongue:
            a = np.arange(14) * 2 * math.pi / 14
            c = (ytop(.1) + ybot(.1)) / 2 - h * .2
            self.decal(origin, out, np.stack([np.cos(a) * w * .5 + w * .08, np.sin(a) * h * .3 + c], 1),
                       hexc('#ff7f94'), .012, 3, bone, GLOSS, puff=.05)
        R = frame(out)
        for teeth, sgn, y in ((top, -1, ytop), (bottom, 1, ybot)):
            for t in teeth:
                uu, tw, tl = t[:3]
                p, m = self.project(origin, out, [[uu * w, y(np.float64(uu)) + sgn * tl * .42]], .02)
                f = frame(norm(m[0] + R[:, 2]))
                f = f @ rot(z=(uu * 17 % 1 - .5) * 16)
                T = ball(9, 7, .55)
                T[0][:, 0] *= 1 + .18 * sgn * T[0][:, 1]  # a fog a hegye felé kicsit keskenyedik
                self.part(place(T, p[0], f, (tw * .5, tl * .55, .045)),
                          hexc(t[3] if len(t) > 3 else '#fff6dc'), METAL if len(t) > 3 else GLOSS, bone)

    def arm(self, side, shoulder, elbow, wrist, r=(.13, .11), palm=.15, color=None, hand=None, host='body',
            names=None, fingers=3, spread=36, front=None):
        S = 'L' if side > 0 else 'R'
        a, f, h = names or ('arm' + S, 'fore' + S, 'hand' + S)
        sh, el, wr = (np.asarray(x, float) for x in (shoulder, elbow, wrist))
        self.bone(a, sh, host)
        self.bone(f, el, a)
        self.bone(h, wr, f)
        if host != 'head':
            el, wr = el * (.94, 1, 1), wr * (.9, 1, 1)
            self.bones[f], self.bones[h] = (el, a), (wr, f)
        self.cap(sh, el, r[0], r[1], [(0, {host: 1}), (.35, {a: 1}), (.7, {a: 1}), (1, {a: .5, f: .5})], .12, color)
        self.cap(el, wr, r[1], r[1] * .95, [(0, {a: .5, f: .5}), (.4, {f: 1}), (.7, {f: 1}), (1, {h: 1})], .06, color)
        d = norm(wr - el)
        fw = V3(0, -1, 0) if front is None else front
        fw = norm(fw - d * (fw @ d))
        c = wr + d * palm * .7
        col = self.main if hand is None else hand
        self.ell(c, (palm, palm * 1.02, palm * .8), h, .06, col, frame(np.cross(d, fw), d))
        for i in range(fingers):
            g = math.radians((i - (fingers - 1) / 2) * spread)
            q = d * math.cos(g) - fw * math.sin(g)
            self.cap(c + q * palm * .6, c + q * palm * 1.75, palm * .4, palm * .44, h, .045, col)
        q = norm(fw + d * .15 + V3(0, 0, .3))
        self.cap(c + q * palm * .5, c + q * palm * 1.45, palm * .4, palm * .42, h, .05, col)

    def leg(self, side, hip, foot, r=.14, size=(.19, .28, .13), color=None, toes=3, toecol=None):
        b = 'footL' if side > 0 else 'footR'
        hip, foot = np.asarray(hip, float), np.asarray(foot, float)
        self.bone(b, foot + V3(0, .06, .1), 'root')
        self.cap(hip, foot + V3(0, .06, .14), r, r * .9, [(0, {'body': 1}), (.15, {'body': 1}), (.85, {b: 1})], .12, color)
        self.ell(foot + V3(0, -.07, size[2] * .92), size, b, .08, color)
        for i in range(toes):
            u = (i / (toes - 1) - .5) * 2 if toes > 1 else 0
            self.ell(foot + V3(u * size[0] * .72, -.07 - size[1] * (.93 - .2 * u * u), size[2] * .62),
                     (.075, .085, .07), b, .035, self.dark if toecol is None else toecol)

    # --- összeállítás
    def surface(self, tris, h=.036):
        """Surface nets: a mező nullfelülete egyenletes négyszöghálóként."""
        lo, hi = V3(-1.5, -1.2, -.1), V3(1.5, 1.2, 2.8)
        n = np.ceil((hi - lo) / h).astype(int)
        ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        d = self.dist(G).reshape(n)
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
            for db, dc in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
                q = E.copy(); q[:, b] += db; q[:, c] += dc
                np.add.at(acc, tuple(q.T), P)
                np.add.at(cnt, tuple(q.T), 1)
                cells.append(q)
            quads.append((cells, d0 < 0))
        m = cnt > 0
        idx[m] = np.arange(m.sum())
        V = acc[m] / cnt[m][:, None]
        F = []
        for cells, flip in quads:
            Q = np.stack([idx[tuple(q.T)] for q in cells], 1)
            Q[~flip] = Q[~flip][:, ::-1]
            F.append(Q)
        F = np.concatenate(F)
        me = bpy.data.meshes.new('raw')
        me.from_pydata(V, [], F.tolist())
        ob = bpy.data.objects.new('raw', me)
        bpy.context.scene.collection.objects.link(ob)
        sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 2
        dm = ob.modifiers.new('d', 'DECIMATE')
        dm.ratio = tris / (2 * len(F)); dm.use_collapse_triangulate = True
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        V = np.array([v.co for v in ev.vertices])
        F = [tuple(p.vertices) for p in ev.polygons]
        bpy.data.objects.remove(ob)
        side = None
        if self.split:
            V, F, side = halve(V, F)
        for _ in range(3):
            V = V - self.grad(V) * self.dist(V)[:, None] * .9
        if side is not None:
            V[side != 0, 0] = 0
        self.side = 0 if side is None else side
        return V, F, self.grad(V)

    def build(self, name, tris):
        self.names = list(self.bones)
        V, F, N = self.surface(tris)
        self.parts.insert(0, [V, F, N, self.colors(V + np.outer(np.broadcast_to(self.side, len(V)), V3(.03, 0, 0))), self.skinmat, None])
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
        i = np.arange(40) + .5
        r, ph = np.sqrt(i / 40), i * 2.39996
        dirs = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
        ao = np.zeros(len(V))
        for j, (v, n) in enumerate(zip(V, N)):
            D = dirs @ frame(n).T
            o = Vector(v + n * .015)
            occ = 0.
            for d in D:
                hit = bvh.ray_cast(o, Vector(d), .7)
                if hit[0] is not None:
                    occ += 1 - (hit[3] / .7) ** 1.5 * .8
                elif d[2] < -.15:
                    occ += .45 * max(0., 1 + v[2] / d[2] / 1.6)
            ao[j] = 1 - occ / 40
        ao = np.clip(ao * 1.08, 0, 1)[:, None]
        glass = np.zeros(len(V), bool)
        for f, m in zip(F, M):
            if m == GLASS:
                glass[list(f)] = True
        out = C ** (1 + .45 * (1 - ao)) * (.3 + .7 * ao)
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
                if clip != 'Carry':
                    for S in 'LR':
                        raise_arm(pose, S, -self.droop)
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


TAU = 2 * math.pi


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
        reach(P, ch, S, (side * (1.0 + .04 * math.sin(2 * w)), -.06, 1.62), (side * .5, -.06, 2.22))
    P['mouth'].s = V3(.92, 1, 1.05 + .1 * math.sin(2 * w))
    eyes(P, 1.05)
    wobble(P, ch, lambda d: (12 + 6 * math.cos(2 * w - d), 8 * math.sin(w - d)))


CLIPS = {'Idle': (60, idle), 'Run': (18, run), 'Dash': (11, dash), 'Hit': (12, hit), 'Fall': (18, fall), 'Win': (36, win),
         'Jump': (11, jump), 'Carry': (18, carry)}


# ---------------------------------------------------------------- anyagok
def materials(slick):
    out = []
    for name, rough, metal, alpha in (('Bor', slick, 0, 1), ('Fenyes', .12, 0, 1), ('Fem', .32, .75, 1), ('Uveg', .06, 0, .26)):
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


STEEL, INK, BONE = hexc('#c9d3dc'), hexc('#1b1420'), hexc('#fff0cf')


def bolt(ch, at, direction, r, bone, length=1.):
    R = frame(direction)
    ch.part(place(lathe([[(r, -r), (r, r * .5 * length)], [(r, r * .5 * length), (0, r * .5 * length)]], 6), at, R), STEEL, METAL, bone)
    ch.part(place(lathe([[(r * .5, 0), (r * .5, r * 1.1 * length)], [(r * .5, r * 1.1 * length), (0, r * 1.15 * length)]], 8), at, R),
            STEEL * .7, METAL, bone)


def stitches(ch, origin, out, pts, n, size, color=INK, r=.016, bone=None, up=UP):
    """Varrat: végigfutó vonal, rajta keresztöltések."""
    pts = np.asarray(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    at = lambda x: np.stack([np.interp(x, s, pts[:, i]) for i in (0, 1)], -1)
    ch.line(origin, out, at(np.linspace(0, s[-1], n * 2)), r * .8, color, bone=bone, seg=4, up=up)
    for i in range(n):
        x = s[-1] * (i + .5) / n
        d = norm(at(min(s[-1], x + .02)) - at(max(0, x - .02)))
        q = np.array([-d[1], d[0]]) * size + d * size * (.35 if i % 2 else -.35)
        ch.line(origin, out, [at(x) - q, at(x), at(x) + q], r, color, bone=bone, seg=4, lift=.008, up=up)


def circle(r, n=14, c=(0, 0), ry=None):
    a = np.arange(n) * TAU / n
    return np.stack([np.cos(a) * r + c[0], np.sin(a) * (ry or r) + c[1]], 1)


def rect(w, h, c=(0, 0), n=3, rot_=0.):
    e = np.linspace(-1, 1, n + 1)[:-1]
    p = np.concatenate([np.stack([e, -np.ones(n)], 1), np.stack([np.ones(n), e], 1), np.stack([-e, np.ones(n)], 1),
                        np.stack([-np.ones(n), -e], 1)]) * (w / 2, h / 2)
    p = np.where(np.abs(p).sum(1, keepdims=True) > (w + h) / 2 - 1e-6, p * .93, p)
    a = math.radians(rot_)
    return p @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]) + c


def barcode(ch, origin, out, w, h, tilt=0., bone=None, up=UP):
    ch.decal(origin, out, rect(w, h, rot_=tilt), hexc('#fff8ea'), .012, 2, bone, up=up)
    a = math.radians(tilt)
    x = -w * .38
    for b in (1.6, .8, 1.2, .7, 2., .8):
        bw = w * .05 * b
        c = np.array([x + bw / 2, h * .04])
        c = np.array([c[0] * math.cos(a) - c[1] * math.sin(a), c[0] * math.sin(a) + c[1] * math.cos(a)])
        ch.decal(origin, out, rect(bw, h * .68, c, 1, tilt), INK, .02, 1, bone, up=up)
        x += bw + w * .045


# ---------------------------------------------------------------- a hat alany
FACE = V3(0, -1, .85)  # a tekintet kicsit felfelé néz, hogy a magas kamerából is látszódjon


def agyas(ch):
    """0 - piros: üvegbúra alatt rázkódó agy, elektródák, egyik keze óriási."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, 1.0), 'body'); ch.bone('mouth', (0, -.6, 1.08), 'head')
    ch.ell((0, 0, .68), (.5, .45, .42), 'body')
    ch.ell((0, .02, 1.38), (.76, .64, .46), 'head', .2)
    ch.ell((0, -.26, 1.12), (.56, .46, .33), 'head', .2)
    ch.leg(1, (.24, 0, .42), (.3, 0, 0)); ch.leg(-1, (-.24, 0, .42), (-.3, 0, 0))
    ch.arm(1, (.4, 0, .82), (.72, -.02, .66), (.88, -.1, .5), (.11, .09), .125)
    ch.arm(-1, (-.4, 0, .82), (-.76, -.04, .72), (-.93, -.16, .6), (.14, .13), .21)
    ch.paint.append((lambda p: smooth(.05, -.05, np.linalg.norm((p - V3(0, -.42, .72)) / (.32, .3, .25), axis=1) - 1), ch.light))
    for c, r in (((.6, .35, 1.45), .13), ((.35, .55, 1.3), .1), ((-.55, .42, 1.4), .16), ((-.2, .6, 1.15), .09), ((.1, .45, .8), .12)):
        ch.spot(c, r, ch.dark)
    # Búra, perem, agy
    z = 1.72
    ch.bone('brain', (0, .06, z - .05), 'head')
    ch.part(place(lathe([[(.6, -.1), (.63, -.02), (.61, .05), (.55, .07), (.5, .06)]], 24), (0, .06, z)), STEEL, METAL, 'head')
    ch.part(place(lathe([[(.53 * math.cos(a), .53 * math.sin(a)) for a in np.linspace(.05, 1.55, 8)]], 22), (0, .06, z)),
            hexc('#d8fbff'), GLASS, 'head')
    ch.part(place(lathe([[(.54, 0), (.02, .02)]], 20), (0, .06, z - .01)), hexc('#7a1024'), SKIN, 'head')
    V, F, _ = lathe([[(math.sin(t), -math.cos(t)) for t in np.linspace(.1, math.pi - .02, 15)]], 28)
    fold = np.sin(9 * V[:, 0] + 2.6 * np.sin(5 * V[:, 1] + 1)) * np.cos(7 * V[:, 2] + 2.2 * np.sin(6 * V[:, 1])) + .35
    cleft = np.exp(-(V[:, 0] / .1) ** 2)
    fold = np.clip(fold, -.6, .7) * (1 - cleft)
    B = V * (1 + .075 * fold - .2 * cleft)[:, None]
    m = smooth(-.35, .3, fold - 1.2 * cleft)[:, None]
    ch.part(place((B, F, normals(B, F)), (0, .06, z + .17), None, (.42, .43, .31)), 1, GLOSS, 'brain')
    ch.parts[-1][3] = hexc('#b8325f') * (1 - m) + hexc('#ffa9bd') * m
    ch.extras = [('brain', .55, .8)]
    for s in (1, -1):  # elektródák
        d = norm(V3(s, .1, .25))
        p = V3(s * .7, .06, 1.52)
        ch.part(tube([p, p + d * .14], .07, 8), STEEL * .8, METAL, 'head')
        ch.part(place(ball(10, 7), p + d * .25, None, .1), hexc('#ffd84a'), GLOSS, 'head')
    ch.finish = lambda: (
        ch.eye((.27, -.56, 1.47), .26, FACE + V3(.08, 0, 0), hexc('#2fb6d8'), 'eyeL', lid=.22, tilt=10),
        ch.eye((-.27, -.56, 1.44), .17, FACE + V3(.15, 0, -.1), hexc('#ffb52e'), 'eyeR', pupil=.36, lid=.34, tilt=-14),
        ch.mouth((0, -.6, 1.13), (0, -1, .3), .4, .2, .1, bottom=((-.55, .13, .17), (-.18, .1, .12), (.3, .15, .2)), top=((-.1, .11, .08), (.2, .1, .07))),
        stitches(ch, (-.5, -.3, 1.3), (-.8, -.7, .4), [(-.12, .1), (0, 0), (.02, -.16)], 4, .05))
    ch.bone('eyeL', (.27, -.5, 1.47), 'head'); ch.bone('eyeR', (-.27, -.5, 1.44), 'head')
    return 3350


def polip(ch):
    """1 - kék: polipfej, hat kunkorodó csáplábbal, monoklival és fülcédulával."""
    ch.bone('body', (0, 0, .5), 'root'); ch.bone('head', (0, 0, .95), 'body'); ch.bone('mouth', (0, -.55, 1.05), 'head')
    ch.ell((0, 0, .72), (.42, .4, .34), 'body')
    ch.ell((0, -.06, 1.18), (.58, .5, .4), 'head', .2)
    ch.bone('mantle', (0, .15, 1.45), 'head')
    ch.ell((0, .27, 1.72), (.58, .62, .5), 'mantle', .3, None, rot(x=-30))
    ch.ell((0, .6, 1.98), (.36, .38, .34), 'mantle', .3)
    ch.extras = [('mantle', .75, .9)]
    pale = hexc('#bfe6ff')
    for i, (name, a) in enumerate((('footL', -58), ('footR', -122), ('sideL', 2), ('sideR', 178), ('backL', 58), ('backR', 122))):
        d = V3(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)
        side = V3(-d[1], d[0], 0) * (1 if i % 2 else -1)
        ch.bone(name, d * .5 + V3(0, 0, .12), 'root')
        pts = [d * .16 + UP * .55, d * .36 + UP * .3, d * .56 + UP * .13, d * .76 + UP * .12 + side * .03,
               d * .9 + UP * .24 + side * .08, d * .86 + UP * .38 + side * .13, d * .74 + UP * .38 + side * .13]
        ch.chain(pts, [.19, .16, .14, .115, .09, .07, .055], [(0, {'body': 1}), (.15, {'body': 1}), (.45, {name: 1}), (1, {name: 1})], .14)
        for t, r in ((.72, .055), (.86, .05), (.98, .04)):  # tapadókorongok a csáp külső oldalán
            c = d * t + UP * (.115 if t < .8 else .2 if t < .9 else .33) + side * (.03 if t < .8 else .06 if t < .9 else .1)
            n = norm(d * (.5 if t < .8 else 1) + UP * (-.6 if t < .8 else -.2))
            ch.part(place(lathe([[(1, 0), (.85, .5), (.45, .35), (.02, .15)]], 8), c + n * (.09 if t < .8 else .065 if t < .9 else .02), frame(n), r), pale, SKIN, name)
        if i > 1:
            ch.extras.append((name, .7, i * 1.3))
    ch.arm(1, (.36, 0, .92), (.74, -.02, .85), (.96, -.12, .86), (.12, .095), .14)
    ch.arm(-1, (-.36, 0, .92), (-.74, -.04, .84), (-.96, -.14, .84), (.12, .095), .14)
    for c, r in (((.35, .3, 2.2), .15), ((-.16, -.02, 2.2), .1), ((-.45, .35, 2.0), .16), ((.55, .45, 1.8), .1), ((0, .75, 2.2), .12),
                 ((-.3, .75, 1.8), .11), ((.2, .85, 1.85), .13), ((-.38, -.1, 2.15), .07)):
        ch.spot(c, r, ch.main * .6 + pale * .3)
    ch.paint.append((lambda p: smooth(.05, -.05, np.linalg.norm((p - V3(0, -.42, .7)) / (.28, .3, .22), axis=1) - 1), ch.light))

    def finish():
        ch.eye((-.25, -.5, 1.53), .28, FACE + V3(-.05, 0, .05), hexc('#ffb01f'), 'eyeR', pupil=.34, slit=False, lid=.1, tilt=-8)
        ch.eye((.31, -.48, 1.47), .18, FACE + V3(-.12, 0, 0), hexc('#ff5d8a'), 'eyeL', lid=.4, tilt=16)
        g = norm(FACE)  # monokli
        c = V3(-.25, -.5, 1.53) + g * .16
        R = frame(g)
        a = np.arange(20) * TAU / 20
        ch.part(tube([c + R @ V3(math.cos(x) * .275, math.sin(x) * .275, 0) for x in a], .035, 6, True), hexc('#ffcf4d'), METAL, 'head')
        ch.mouth((0, -.5, 1.1), (0, -1, .2), .3, .13, .06, top=((-.5, .1, .1), (-.12, .1, .12, '#ffc53a'), (.45, .12, .1)), wave=.018)
        ch.part(place(ball(8, 6, .5), (.62, .1, 1.72), rot(y=25, x=10), (.03, .13, .16)), hexc('#ffd23d'), SKIN, 'mantle')
        ch.part(place(ball(6, 5), (.63, .06, 1.82), None, .04), STEEL, METAL, 'mantle')
    ch.finish = finish
    ch.bone('eyeL', (.31, -.42, 1.47), 'head'); ch.bone('eyeR', (-.25, -.42, 1.53), 'head')
    ch.win, ch.droop = 2, 30
    return 4300


def csapos(ch):
    """2 - sárga: szélesszájú varangytest, három különböző kocsányos szem."""
    ch.bone('body', (0, 0, .4), 'root'); ch.bone('head', (0, 0, .85), 'body'); ch.bone('mouth', (0, -.68, .95), 'head')
    ch.ell((0, .02, .64), (.68, .58, .42), 'body')
    ch.ell((0, -.04, 1.05), (.8, .66, .42), 'head', .25)
    ch.leg(1, (.32, 0, .4), (.4, 0, 0), .15, (.2, .3, .13)); ch.leg(-1, (-.32, 0, .4), (-.4, 0, 0), .15, (.2, .3, .13))
    ch.arm(1, (.58, 0, .74), (.86, -.05, .62), (.98, -.14, .5), (.12, .1), .14)
    ch.arm(-1, (-.58, 0, .74), (-.86, -.05, .62), (-.98, -.14, .5), (.12, .1), .14)
    tips = {'eyeL': ((.36, -.12, 1.25), (.62, -.2, 1.68), (.66, -.34, 1.98), .25), 'eyeM': ((-.02, 0, 1.3), (-.12, .1, 1.85), (-.04, -.08, 2.25), .3),
            'eyeR': ((-.42, -.1, 1.25), (-.72, -.12, 1.5), (-.76, -.28, 1.72), .17)}
    for i, (e, (a, b, c, r)) in enumerate(tips.items()):
        s = 'stalk' + e[-1]
        ch.bone(s, V3(*a) + V3(0, 0, .12), 'head'); ch.bone(e, c, s)
        mid = (V3(*a) + b) / 2 + V3(0, .04, 0)
        ch.chain([a, mid, b, c], [.17, .1, .085, .1], [(0, {'head': 1}), (.12, {'head': 1}), (.5, {s: 1}), (1, {s: 1})], .16)
        ch.extras.append((s, 1.15, .5 + i * .9))
    brown = hexc('#f08a12')
    for c, r in (((.45, .4, 1.3), .15), ((.1, .5, 1.35), .11), ((-.35, .45, 1.3), .17), ((-.65, .25, 1.15), .1), ((.7, .2, 1.1), .1),
                 ((.25, .6, 1.0), .12), ((-.1, .62, .95), .13), ((-.5, .5, .85), .1), ((.55, .4, .8), .13)):
        ch.spot(c, r, brown)
    ch.paint.append((lambda p: smooth(.05, -.05, np.linalg.norm((p - V3(0, -.6, .5)) / (.48, .4, .3), axis=1) - 1), ch.light))

    def finish():
        ch.eye(tips['eyeL'][2], .25, FACE + V3(.12, 0, 0), hexc('#35c46a'), 'eyeL', lid=.3, tilt=12, lidcol=brown)
        ch.eye(tips['eyeM'][2], .3, FACE + V3(-.05, 0, 0), hexc('#3b8bff'), 'eyeM', pupil=.32, lid=.12, lidcol=brown)
        ch.eye(tips['eyeR'][2], .17, FACE + V3(-.2, 0, .1), hexc('#e8452c'), 'eyeR', pupil=.5, lid=.42, tilt=-18, lidcol=brown)
        ch.mouth((0, -.66, 1.03), (0, -1, .42), .58, .27, .14, lipcol=hexc('#e07d10'), lip=.05,
                 top=((-.72, .13, .11), (-.42, .15, .15), (.12, .17, .2), (.45, .13, .12), (.74, .12, .1)),
                 bottom=((-.2, .15, .13), (.35, .13, .11)))
        for a in (38, -38):  # keresztbe tett ragtapasz
            ch.decal((.42, .1, 1.45), (.3, .2, 1), rect(.34, .11, n=4, rot_=a), hexc('#ffd9b8'), .014, 2, up=V3(0, 1, 0), puff=.012)
    ch.finish = finish
    ch.win = 1
    return 4200


def nyalka(ch):
    """3 - zöld: félig elolvadt nyálka, a fején átszúrt combcsonttal és kilátszó bordákkal."""
    ch.slick, ch.soft = .2, .025
    ch.bone('body', (0, 0, .4), 'root'); ch.bone('head', (0, 0, 1.05), 'body'); ch.bone('mouth', (0, -.5, 1.12), 'head')
    ch.ell((0, 0, 1.5), (.56, .52, .48), 'head')
    ch.ell((.05, .02, 1.94), (.27, .27, .2), 'head', .3)
    ch.ell((0, -.02, 1.15), (.62, .56, .4), 'head', .25)
    ch.ell((0, 0, .7), (.62, .55, .4), 'body', .25)
    ch.ell((0, .02, .42), (.8, .7, .17), 'body', .25)
    for i, (a, r, l) in enumerate(((20, .1, .24), (52, .075, .13), (85, .11, .28), (118, .08, .16), (150, .1, .3), (182, .08, .15), (-22, .08, .12),
                                   (-60, .09, .2), (-95, .075, .12), (-128, .1, .24), (-158, .08, .14))):  # lecsöppenő szegély
        p = V3(math.cos(math.radians(a)) * .72, math.sin(math.radians(a)) * .62, .42)
        ch.cap(p, p + V3(p[0] * .06, p[1] * .06, -l), r * .8, r, 'body', .11)
    ch.leg(1, (.27, -.02, .42), (.33, -.14, 0), .15, (.23, .32, .12), toes=3); ch.leg(-1, (-.27, -.02, .42), (-.33, -.14, 0), .15, (.23, .32, .12), toes=3)
    for s, up in ((1, .03), (-1, .02)):
        ch.arm(s, (s * .48, 0, 1.02), (s * .86, -.04, .86 + up), (s * 1.06, -.14, .72 + up), (.14, .11), .155)
        S = 'L' if s > 0 else 'R'
        ch.cap((s * .82, -.04, .84 + up), (s * .82, -.04, .66 + up), .05, .065, 'fore' + S, .1)
    ch.cap((-.42, -.3, 1.1), (-.5, -.4, .82), .07, .085, 'head', .1)
    ch.cap((.5, .2, 1.1), (.58, .26, .86), .07, .08, 'head', .1)
    ch.paint.append((lambda p: smooth(.62, .22, p[:, 2]) * .55, hexc('#1f9e6e')))
    ch.paint.append((lambda p: smooth(1.55, 2.1, p[:, 2]) * .45, hexc('#b6ff6e')))
    for c, r in (((.3, .42, 1.3), .1), ((-.3, .45, 1.45), .13), ((.0, .55, .95), .15), ((-.45, .35, .8), .1), ((.4, .4, .7), .11)):
        ch.spot(c, r, hexc('#a4f05a') * .8)

    def finish():
        # Combcsont keresztben a fejen
        a, b = V3(-.82, .06, 1.64), V3(.8, .1, 1.98)
        d = norm(b - a)
        ch.part(tube(a + (b - a) * np.linspace(0, 1, 8)[:, None], [.1, .08, .07, .068, .068, .07, .08, .1], 10), BONE, SKIN, 'head')
        for p, s in ((a, -1), (b, 1)):
            for o in (1, -1):
                q = norm(np.cross(d, V3(0, 1, 0)))
                ch.part(place(ball(10, 8), p + d * s * .06 + q * o * .1, None, .135), BONE, SKIN, 'head')
        # Szivárgó gödör a csont tövénél
        for x in (-.5, .47):
            c = a + (b - a) * ((x - a[0]) / (b[0] - a[0]))
            R = frame(d)
            ch.part(tube([c + R @ V3(math.cos(t) * .1, math.sin(t) * .1, 0) for t in np.arange(12) * TAU / 12], .045, 6, True), hexc('#2fb552'), SKIN, 'head')
        # Bordák
        o, out = (0, -.6, .72), (0, -1, .25)
        ch.line(o, out, [(0, .14), (0, 0), (0, -.17)], .035, BONE, seg=6, lift=.005)
        for y, w in ((.09, .24), (-.02, .27), (-.13, .21)):
            for s in (1, -1):
                ch.line(o, out, [(s * w * t, y + .05 * math.sin(t * 2.6) - .05 * t * t) for t in np.linspace(.05, 1, 5)], [.03, .034, .034, .03, .022], BONE, seg=6, lift=.005)
        ch.eye((.24, -.43, 1.62), .25, FACE + V3(.05, 0, .05), hexc('#a04dff'), 'eyeL', lid=.16, tilt=6)
        ch.eye((-.25, -.51, 1.38), .19, FACE + V3(-.15, 0, -.35), hexc('#ff8a1f'), 'eyeR', pupil=.36, lid=.5, tilt=-24)  # lecsúszó szem
        ch.mouth((.08, -.56, 1.16), (.05, -1, .25), .3, .17, -.05, top=((-.35, .11, .11), (.3, .13, .15)), bottom=((.05, .12, .1),), wave=.015)
        for p, r in (((.42, -.32, 1.02), .06), ((.5, -.15, 1.3), .045), ((-.3, -.52, .98), .04), ((-.5, .1, 1.5), .06), ((.3, .3, 1.88), .05)):
            n = ch.grad(V3(*p)[None])[0]
            q = V3(*p) - n * ch.dist(V3(*p)[None])[0]
            ch.part(place(ball(8, 6), q + n * r * .3, None, r), hexc('#c9ff8f'), GLOSS)
    ch.finish = finish
    ch.bone('eyeL', (.24, -.36, 1.62), 'head'); ch.bone('eyeR', (-.25, -.44, 1.38), 'head')
    ch.win = 2
    return 3600


def fejkezes(ch):
    """4 - lila: nyurga tojásfej, a feje búbjából kinőtt harmadik karral, kilógó nyelvvel, vonalkóddal."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, .92), 'body'); ch.bone('mouth', (0, -.45, 1.0), 'head')
    ch.ell((0, 0, .66), (.42, .38, .36), 'body')
    ch.ell((0, 0, 1.28), (.55, .5, .5), 'head', .22)
    ch.ell((0, -.14, 1.04), (.46, .4, .28), 'head', .2)
    ch.leg(1, (.2, 0, .4), (.26, 0, 0), .11, (.17, .27, .12)); ch.leg(-1, (-.2, 0, .4), (-.26, 0, 0), .11, (.17, .27, .12))
    ch.arm(1, (.34, 0, .84), (.72, 0, .74), (.9, -.12, .5), (.09, .075), .15)
    ch.arm(-1, (-.34, 0, .84), (-.72, 0, .74), (-.9, -.12, .5), (.09, .075), .15)
    ch.arm(1, (0, .05, 1.66), (.34, .08, 1.94), (.12, .0, 2.2), (.14, .1), .17, host='head', names=('topA', 'topF', 'topH'), front=V3(1, -.2, 0), spread=34)
    ch.extras = [('topA', .8, .3), ('topF', 1.3, 1.0), ('topH', 1.6, 1.7), ('tongue', 1., 1.2)]
    stripe = ch.main * .45 + hexc('#f3d9ff') * .55
    ch.paint.append((lambda p: smooth(.1, .5, np.sin(p[:, 2] * 24 + np.sin(p[:, 0] * 7) * .7)) * smooth(-.02, .16, p[:, 1]) * smooth(.45, .3, np.abs(p[:, 0]))
                     * smooth(1.72, 1.6, p[:, 2]) * smooth(.45, .6, p[:, 2]), stripe))
    ch.bone('eyeL', (.13, -.35, 1.42), 'head'); ch.bone('eyeR', (-.32, -.37, 1.28), 'head')
    ch.bone('tongue', (.12, -.58, .98), 'mouth')

    def finish():
        ch.eye((.13, -.38, 1.42), .32, FACE + V3(0, 0, .05), hexc('#4fd62f'), 'eyeL', pupil=.36, lid=.14, tilt=6)
        ch.eye((-.32, -.38, 1.27), .14, FACE + V3(.1, 0, 0), hexc('#ff5a36'), 'eyeR', pupil=.45, lid=.3, tilt=-20)
        ch.mouth((0, -.5, 1.03), (0, -1, .15), .3, .13, .07, top=((-.5, .1, .1), (-.2, .11, .13), (.62, .09, .08)), tongue=False)
        q, n = ch.project((0, -.5, 1.0), (0, -1, .15), [(.1, .0), (.12, -.08), (.13, -.18), (.13, -.28)], .06)
        q = np.concatenate([q[:2], [q[1] + V3(.01, -.1, -.1), q[1] + V3(.02, -.12, -.23), q[1] + V3(.03, -.1, -.33)]])
        T = tube(q, [.06, .085, .095, .1, .08], 10)
        ch.part(T, hexc('#ff6f8b'), GLOSS, 'tongue')
        barcode(ch, (0, -.4, .64), (0, -1, .2), .36, .24, -8, 'body')
        c, d = V3(.27, .055, 2.02), norm(V3(-.22, -.08, .26))  # kórházi karszalag
        ch.part(place(lathe([[(.112, -.05), (.128, -.045), (.128, .045), (.112, .05)]], 14), c, frame(d)), hexc('#f7fbff'), SKIN, 'topF')
        ch.part(place(ball(6, 5, .5), c + frame(d)[:, 1] * .125, frame(d), (.05, .02, .04)), hexc('#ff4d6b'), SKIN, 'topF')
    ch.finish = finish
    return 4300


def foltos(ch):
    """5 - narancs: két félből varrt plüsslény, féloldalas fülekkel, csavarokkal, fejébe szúrt fecskendővel."""
    ch.bone('body', (0, 0, .42), 'root'); ch.bone('head', (0, 0, .95), 'body'); ch.bone('mouth', (0, -.52, 1.08), 'head')
    ch.box((0, 0, .68), (.46, .4, .36), .28, 'body', .15)
    ch.box((0, -.02, 1.36), (.7, .54, .45), .33, 'head', .14)
    ch.ell((0, -.36, 1.17), (.36, .3, .22), 'head', .16)
    ch.leg(1, (.24, 0, .42), (.3, 0, 0), .15, (.2, .27, .14), toes=0); ch.leg(-1, (-.24, 0, .42), (-.3, 0, 0), .15, (.2, .27, .14), toes=0)
    ch.arm(1, (.38, 0, .84), (.7, -.02, .74), (.86, -.12, .6), (.13, .115), .165)
    ch.arm(-1, (-.38, 0, .84), (-.7, -.02, .74), (-.86, -.12, .6), (.13, .115), .165)
    ch.bone('ear1', (.46, .05, 1.72), 'head'); ch.bone('ear2', (.72, .06, 2.1), 'ear1')
    ch.chain([(.4, .04, 1.65), (.55, .05, 1.95), (.74, .04, 2.2), (.98, -.02, 2.14), (1.08, -.08, 1.88)], [.13, .15, .16, .17, .13],
             [(0, {'head': 1}), (.1, {'head': 1}), (.35, {'ear1': 1}), (.5, {'ear1': .6, 'ear2': .4}), (.75, {'ear2': 1})], .1)
    ch.ell((-.55, .04, 1.78), (.24, .13, .24), 'head', .06)
    burnt = hexc('#c9480c')
    cream = hexc('#ffd08a') * .8
    ch.split = True
    ch.paint.append((lambda p: (p[:, 0] > 0) * smooth(1.03, .99, p[:, 2]) * (p[:, 0] < .5), burnt))
    ch.paint.append((lambda p: smooth(-.02, .02, -p[:, 0]) * smooth(1.72, 1.76, p[:, 2]) * (np.linalg.norm((p - V3(-.55, .04, 1.82)) / (.3, .3, .24), axis=1) < 1), burnt))
    ch.paint.append((lambda p: smooth(.04, -.04, np.linalg.norm((p - V3(-.55, -.12, 1.8)) / (.15, .12, .14), axis=1) - 1), cream))
    ch.paint.append((lambda p: smooth(.05, -.05, np.linalg.norm((p - V3(0, -.6, 1.16)) / (.3, .3, .2), axis=1) - 1), cream))
    ch.paint.append((lambda p: smooth(-.03, .03, np.abs(p[:, 0]) - .78) * smooth(1.0, .9, p[:, 2]), cream))
    ch.paint.append((lambda p: smooth(.0, -.06, p[:, 1] + .12) * smooth(.26, .2, p[:, 2]), cream))
    ch.extras = [('ear1', .7, .6), ('ear2', 1.5, 1.4), ('syr', .35, .2)]
    ch.bone('syr', (-.12, .12, 1.78), 'head')
    ch.bone('eyeL', (.29, -.42, 1.5), 'head'); ch.bone('eyeR', (-.33, -.48, 1.58), 'head')

    def finish():
        ch.eye((.29, -.46, 1.52), .27, FACE + V3(-.05, 0, 0), hexc('#28a5a0'), 'eyeL', pupil=.36, lid=.2, tilt=10)
        # Gombszem kereszttel felvarrva
        g = norm(FACE + V3(-.12, 0, 0))
        c = ch.project((-.33, -.5, 1.58), g, [(0, 0)], .03)[0][0]
        R = frame(g)
        ch.part(place(lathe([[(.17, -.05), (.185, 0), (.17, .045)], [(.17, .045), (.135, .05)], [(.135, .05), (.12, .025), (.01, .02)]], 16), c, R), hexc('#25304f'), GLOSS, 'eyeR')
        for a in (45, 135):
            u = R @ rot(z=a) @ V3(.075, 0, 0)
            ch.part(tube([c + g * .02 - u, c + g * .055, c + g * .02 + u], .02, 5), hexc('#fff2d0'), SKIN, 'eyeR')
        ch.mouth((0, -.62, 1.14), (0, -1, .3), .24, .13, .05, top=((-.22, .13, .17), (.24, .13, .15)), lipcol=burnt, lip=.035)
        # Varratok: fej közepén végig, a testen a két fél határán, foltok
        stitches(ch, (0, 0, 1.8), (0, 0, 1), [(.02, -.3), (.0, 0), (.02, .36)], 6, .07, up=V3(0, 1, 0), bone='head')
        stitches(ch, (0, .5, 1.3), (0, 1, .1), [(0, .3), (0, -.24)], 5, .07, bone='head')
        stitches(ch, (0, -.4, .68), (0, -1, .1), [(.02, .22), (.02, -.24)], 4, .06, bone='body')
        ch.decal((.32, .45, 1.55), (.25, .8, .7), rect(.36, .3, n=4, rot_=14), hexc('#ffe08a'), .016, 3, 'head', puff=.015)
        e = rect(.34, .28, n=2, rot_=14)
        for i in range(8):
            m = e[i]
            ch.line((.32, .45, 1.55), (.25, .8, .7), [m * .84, m * 1.16], .013, INK, bone='head', seg=4, lift=.02)
        for s in (1, -1):
            bolt(ch, V3(s * .69, 0, 1.24), (s, 0, .1), .1, 'head', 1.5)
        # Fecskendő: tű a fejben, zöld lötty, dugattyú
        d = norm(V3(-.22, .3, 1))
        o, R = V3(-.12, .12, 1.72), frame(d)
        at = lambda prof, seg=12: place(lathe(prof, seg), o, R)
        ch.part(at([[(.022, 0), (.022, .16)]], 6), STEEL, METAL, 'syr')
        ch.part(at([[(.05, .12), (.06, .19), (.13, .21)], [(.13, .21), (.13, .25)]]), hexc('#f4f7fa'), SKIN, 'syr')
        ch.part(at([[(.105, .23), (.105, .44)], [(.105, .44), (0, .44)]]), hexc('#58ff5a'), GLOSS, 'syr')
        ch.part(at([[(.125, .23), (.125, .62)]]), hexc('#e6fbff'), GLASS, 'syr')
        ch.part(at([[(.11, .44), (.11, .5)], [(.11, .5), (0, .5)]]), INK, SKIN, 'syr')
        ch.part(at([[(.13, .61), (.19, .62), (.19, .65), (.12, .66)], [(.12, .66), (.03, .66)]]), hexc('#f4f7fa'), SKIN, 'syr')
        ch.part(at([[(.035, .5), (.035, .78)]], 6), hexc('#dfe7ee'), SKIN, 'syr')
        ch.part(at([[(0, .77), (.13, .77), (.14, .79), (.13, .82)], [(.13, .82), (0, .82)]]), hexc('#f4f7fa'), SKIN, 'syr')
    ch.finish = finish
    return 3800


CAST = [('#ff4d4d', agyas), ('#3d9bff', polip), ('#ffd23d', csapos), ('#4ddb6a', nyalka), ('#c86bff', fejkezes), ('#ff8f2e', foltos)]


def make(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    color, design = CAST[i]
    ch = Creature(color)
    ch.skinmat, ch.slick = SKIN, .5
    tris = design(ch)
    ch.names = list(ch.bones)
    ch.finish()
    ch.place_spots()
    ch.build(f'Alany{i}', tris)
    ch.animate()
    path = os.path.join(OUT, f'alany-{i}.glb')
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_animations=True, export_animation_mode='NLA_TRACKS',
        export_force_sampling=True, export_frame_range=False, export_optimize_animation_size=True, export_skins=True, export_influence_nb=4,
        export_vertex_color='MATERIAL', export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False,
        export_def_bones=False, export_rest_position_armature=True, export_apply=False)
    check(path)


def check(path):
    """A kész fájl JSON részéből ellenőrzi az integrációs szerződést."""
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    g = json.loads(raw[20:20 + n])
    A = g['accessors']
    prims = [p for m in g['meshes'] for p in m['primitives']]
    tris = sum(A[p['indices']]['count'] // 3 for p in prims)
    lo = np.min([A[p['attributes']['POSITION']]['min'] for p in prims], 0)
    hi = np.max([A[p['attributes']['POSITION']]['max'] for p in prims], 0)
    clips = {a['name']: (round(max(A[s['input']]['max'][0] for s in a['samplers']), 3), len(a['channels'])) for a in g['animations']}
    print(os.path.basename(path), 'tris', tris, 'verts', sum(A[p['attributes']['POSITION']]['count'] for p in prims),
          'bones', [len(s['joints']) for s in g['skins']], 'mats', len(g['materials']), 'meshes', len(g['meshes']), 'KB', len(raw) // 1024,
          'COLOR_0', all('COLOR_0' in p['attributes'] for p in prims), 'min', lo.round(2), 'max', hi.round(2), clips)
    assert set(clips) == set(CLIPS) and tris <= 8000 and len(raw) < 500 * 1024
    assert len(g['skins'][0]['joints']) <= 20 and len(g['materials']) <= 4 and all('COLOR_0' in p['attributes'] for p in prims)


if __name__ == '__main__':
    args = [int(a) for a in sys.argv[1:] if a.isdigit()]
    for i in args or range(len(CAST)):
        make(i)
