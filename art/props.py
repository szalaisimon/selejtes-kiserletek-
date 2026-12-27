"""Throwable prop: a specimen jar with a failed creature squashed inside -> public/models/targy.glb

    .venv-blender/bin/python art/props.py [preview.png]

One mesh, two plain Principled materials: "targy_festek" (colours in COLOR_0) and "targy_le"
(glowing liquid). Origin in the centre, about 0.9 across and tall. Z up here, Y up in the file.
"""
import math, os, sys
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'targy.glb')
pi, tau = math.pi, math.tau
GLASS = [(.33, -.34), (.40, -.27), (.425, -.10), (.425, .10), (.40, .24), (.33, .31)]

bpy.ops.wm.read_factory_settings(use_empty=True)
V, F, C, M = [], [], [], []      # vertices, faces, colour per face, material per face


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(k / 12.92 if k <= .04045 else ((k + .055) / 1.055) ** 2.4 for k in c) + (1.0,)


def add(verts, faces, color, material=0):
    o = len(V)
    V.extend(Vector(v) for v in verts)
    F.extend(tuple(o + i for i in f) for f in faces)
    C.extend([lin(color)] * len(faces))
    M.extend([material] * len(faces))


def lathe(profile, n, color, material=0):
    P, Q, rows = [], [], []
    for r, z in profile:
        rows.append([len(P)] * n if r == 0 else list(range(len(P), len(P) + n)))
        P += [(0, 0, z)] if r == 0 else [(r * math.cos(tau * i / n), r * math.sin(tau * i / n), z) for i in range(n)]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = list(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(f) > 2:
                Q.append(tuple(f))
    add(P, Q, color, material)


def wall(z):
    """Radius of the glass at a height."""
    for (r0, z0), (r1, z1) in zip(GLASS, GLASS[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return GLASS[0][0] if z < 0 else GLASS[-1][0]


def pressed(ang, z, w, h, color, lift, n=14, bulge=.012):
    """Something soft squeezed flat against the inside of the glass: an oval patch on the wall."""
    P = []
    for k, up in ((1.0, 0), (.8, bulge), (0, bulge * 1.25)):
        for i in range(n if k else 1):
            t = tau * i / n
            zz = z + h * k * math.sin(t)
            r = wall(zz) + lift + up
            a = ang + w * k * math.cos(t) / .42
            P.append((r * math.cos(a), r * math.sin(a), zz))
    Q = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    add(P, Q, color)


# jar: glowing liquid, chunky lids, feet of the lid are the grip for the eye while it spins
lathe(GLASS, 24, '#a6ee2e', 1)
lathe([(0, -.45), (.37, -.45), (.43, -.42), (.43, -.31), (.39, -.29), (.33, -.29)], 24, '#f2a81d')
lathe([(.33, .27), (.40, .27), (.435, .29), (.435, .38), (.39, .41), (.22, .41), (.20, .45), (0, .45)], 24, '#f2a81d')
lathe([(.437, -.385), (.443, -.375), (.443, -.355), (.437, -.345)], 24, '#33292a')
lathe([(.442, .315), (.448, .322), (.448, .345), (.442, .352)], 24, '#33292a')
lathe([(.13, .451), (.13, .462), (0, .464)], 16, '#e2432b')          # a very inviting button

SKIN, DARK, WHITE, CHEEK = '#ff6fa3', '#1c1420', '#fff8e8', '#d93f78'
FACE = -pi / 2
pressed(FACE, -.02, .36, .25, SKIN, .002, 24, .016)                      # face
for s, w in ((-1, .125), (1, .095)):
    pressed(FACE + s * .33, .075, w, w * 1.08, WHITE, .016, 16)           # eyes, one is bigger
    pressed(FACE + s * .33 - s * .07, .075 + s * .012, w * .42, w * .46, DARK, .030, 10, .006)
pressed(FACE + .02, -.13, .13, .055, DARK, .014, 14, .006)                 # mouth
pressed(FACE + .10, -.17, .060, .065, CHEEK, .020, 10)                     # tongue
for s in (-1, 1):                                                         # hands begging to be let out
    a = FACE + s * 1.38
    pressed(a, .02, .085, .080, SKIN, .003)
    for k in (-1, 0, 1):
        pressed(a + k * .17, .135 - abs(k) * .025, .030, .055, SKIN, .003, 8)
pressed(FACE + pi, -.03, .20, .20, SKIN, .002, 20, .016)                  # behind: the other end
pressed(FACE + pi, -.04, .012, .10, CHEEK, .016, 8, .004)
for s in (-1, 1):
    pressed(FACE + pi + s * .78, -.13, .075, .095, SKIN, .003)            # soles
    pressed(FACE + pi + s * .78, -.15, .040, .050, CHEEK, .016, 10, .004)

me = bpy.data.meshes.new('targy')
me.from_pydata(V, [], F)
for name, color, rough, metal, emit in (('targy_festek', None, .42, 0, 0), ('targy_le', '#a6ee2e', .18, 0, .55)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value, p.inputs['Metallic'].default_value = rough, metal
    if color:
        p.inputs['Base Color'].default_value = p.inputs['Emission Color'].default_value = lin(color)
        p.inputs['Emission Strength'].default_value = emit
    else:
        a = m.node_tree.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Color'
        m.node_tree.links.new(a.outputs['Color'], p.inputs['Base Color'])
    me.materials.append(m)
col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
for p in me.polygons:
    p.material_index = M[p.index]
    for l in p.loop_indices:
        col.data[l].color = C[p.index] if M[p.index] == 0 else (1, 1, 1, 1)
me.shade_smooth()
me.set_sharp_from_angle(angle=.75)
o = bpy.data.objects.new('targy', me)
bpy.context.scene.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_animations=False, export_apply=True,
                          export_texcoords=False, export_vertex_color='MATERIAL')

if len(sys.argv) > 1:       # three poses, seen from the angle of the game camera on a floor-coloured plane
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=OUT)
    src = bpy.context.selected_objects[0]
    print('size', tuple(round(k, 3) for k in src.dimensions), 'triangles', sum(len(p.vertices) - 2 for p in src.data.polygons))
    for i, rot in enumerate(((0, 0, 0), (0, 0, pi), (.9, .5, .3), (-1.2, .3, .6))):
        d = src.copy()
        d.location, d.rotation_mode, d.rotation_euler = ((i - 1.5) * 1.3, 0, .46), 'XYZ', rot
        bpy.context.scene.collection.objects.link(d)
    src.hide_render = True
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = lin('#4b585b')
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(m)
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    l.data.energy, l.rotation_euler = 3, Vector((7, 7, -18)).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    c.location = (0, -6, 7.6)
    c.rotation_euler = (Vector((0, 0, .45)) - c.location).to_track_quat('-Z', 'Y').to_euler()
    c.data.angle = math.radians(34)
    sc = bpy.context.scene
    sc.collection.objects.link(l)
    sc.collection.objects.link(c)
    sc.camera = c
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .6, 1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = .6
    sc.render.engine, sc.cycles.samples, sc.render.threads_mode, sc.render.threads = 'CYCLES', 32, 'FIXED', 2
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y, sc.render.filepath = 1000, 420, os.path.abspath(sys.argv[1])
    bpy.ops.render.render(write_still=True)
