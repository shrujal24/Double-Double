# Snowplow and delivery scooter -> assets/models/plow.glb, scooter.glb.
#   blender -b --factory-startup -P build_work.py -- <folder with civil.glb> <game folder>
# The plow is the garbage truck of "Generic civil service vehicles pack" (Comrade1280, CC BY 4.0), repainted orange,
# with a blade, salt spreader and beacons added here. The scooter is original. Both face -Y (the game's forward).
import bpy, sys, os, math
import numpy as np
from mathutils import Matrix, Vector
src, game = sys.argv[-2:]
TOOL = os.environ.get('GLTF_TRANSFORM', 'gltf-transform')
bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, rgb, rough=0.5, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow: b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = glow
    return m
def mesh(name, V, F, mat, smooth=50):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.materials.append(mat); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(smooth)
    for p in me.polygons: p.use_smooth = True
    return o
# skin over superellipse rings: (centre y, centre z, half width, half height, squareness, tilt in degrees)
def loft(name, rings, mat, n=20, smooth=60):
    V, F = [], []
    for y, z, w, h, e, tilt in rings:
        t = math.radians(tilt)
        for i in range(n):
            a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a); x = w * math.copysign(abs(c) ** (2 / e), c); k = h * math.copysign(abs(s) ** (2 / e), s)
            V.append((x, y + k * math.sin(t), z + k * math.cos(t)))
    for r in range(len(rings) - 1):
        for i in range(n): j = (i + 1) % n; F.append((r * n + i, r * n + j, r * n + n + j, r * n + n + i))
    F.append(tuple(range(n))); F.append(tuple(reversed(range((len(rings) - 1) * n, len(rings) * n))))
    o = mesh(name, V, F, mat, smooth); fix(o); return o
def fix(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()
def ring(name, R, r, mat, y, z, w=None, a0=0, a1=360, seg=28, sec=10, x=0):  # tyre, rim or fender: a bent tube around the x axis
    V, F, full = [], [], a1 - a0 >= 360; m = seg if full else seg + 1
    for i in range(m):
        a = math.radians(a0 + (a1 - a0) * i / seg)
        for j in range(sec):
            b = 2 * math.pi * j / sec; q = R + r * math.cos(b); V.append((x + (w or r) * math.sin(b), y + q * math.cos(a), z + q * math.sin(a)))
    for i in range(seg):
        for j in range(sec): k = (j + 1) % sec; i2 = (i + 1) % m; F.append((i * sec + j, i * sec + k, i2 * sec + k, i2 * sec + j))
    o = mesh(name, V, F, mat); fix(o); return o
def tube(name, pts, r, mat, sec=8):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = max(0, sec // 4 - 1); c.use_fill_caps = True
    s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.materials.clear(); me.materials.append(mat); bpy.data.objects.remove(o)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o
def disc(name, r, w, mat, y, z, x=0, n=20): return tube(name, [(x - w, y, z), (x + w, y, z)], r, mat, 16)
def blob(name, c, s, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=c); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=True, scale=True); o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
def box(name, lo, hi, mat, bevel=0.03, rot=None):
    c = [(a + b) / 2 for a, b in zip(lo, hi)]; bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = [b - a for a, b in zip(lo, hi)]; 
    bpy.ops.object.transform_apply(location=False, scale=True)
    if rot: o.rotation_euler = rot
    m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; bpy.ops.object.modifier_apply(modifier='b'); o.data.materials.append(mat); return o
def export(obs, name, extra=''):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); o = bpy.context.object; o.name = name
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    print('OUT', name, [round(d, 2) for d in o.dimensions], len(o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=f'/tmp/{name}_raw.glb', export_format='GLB', use_selection=True)
    f = f'/tmp/{name}_raw.glb'
    if extra: os.system(f'{TOOL} webp {f} /tmp/{name}_w.glb --quality 86 > /dev/null'); f = f'/tmp/{name}_w.glb'
    os.system(f'{TOOL} meshopt {f} {game}/assets/models/{name}.glb --level medium > /dev/null'); o.hide_set(True)

# ---------- scooter: 1.75 m long, wheels at y -0.62 and +0.60 ----------
paint = material('paint', (1, 1, 1), 0.28); dark = material('dark', (0.018, 0.018, 0.02), 0.6); seat = material('seat', (0.03, 0.022, 0.018), 0.75)
chrome = material('chrome', (0.75, 0.76, 0.78), 0.2, 1.0); lamp = material('lamp', (1, 0.93, 0.72), 0.2, 0, 2.0); tail = material('tail', (1, 0.03, 0.02), 0.3, 0, 1.6); amber = material('amber', (1, 0.38, 0.02), 0.3, 0, 0.8)
s = []
for y in (-0.62, 0.60):
    s += [ring('tyre', 0.19, 0.062, dark, y, 0.25, 0.056), ring('rim', 0.135, 0.018, chrome, y, 0.25, 0.045), disc('hub', 0.05, 0.075, chrome, y, 0.25)]
    for k in range(5):
        a = 2 * math.pi * k / 5; s.append(tube('spoke', [(0, y, 0.25), (0, y + 0.135 * math.cos(a), 0.25 + 0.135 * math.sin(a))], 0.017, chrome))
s += [ring('fender', 0.262, 0.03, paint, -0.62, 0.25, 0.085, 20, 200, 18)]
# floor, rear body, shield, seat
s += [loft('floor', [(-0.42, 0.335, 0.15, 0.035, 5, 0), (-0.30, 0.31, 0.175, 0.045, 5, 0), (0.12, 0.31, 0.175, 0.045, 5, 0), (0.2, 0.33, 0.16, 0.06, 5, 0)], dark)]
s += [loft('rear', [(0.08, 0.50, 0.10, 0.16, 3, 0), (0.13, 0.52, 0.15, 0.20, 3, 0), (0.30, 0.55, 0.19, 0.20, 2.6, 0), (0.52, 0.59, 0.205, 0.17, 2.5, 0), (0.74, 0.64, 0.17, 0.12, 2.4, 0), (0.88, 0.67, 0.10, 0.07, 2.2, 0), (0.92, 0.68, 0.04, 0.03, 2, 0)], paint, 24)]
s += [loft('seat', [(0.05, 0.755, 0.08, 0.03, 3, 0), (0.12, 0.775, 0.125, 0.045, 3, 0), (0.32, 0.77, 0.15, 0.05, 3, 0), (0.52, 0.80, 0.16, 0.055, 3, 0), (0.72, 0.815, 0.13, 0.05, 3, 0), (0.80, 0.81, 0.08, 0.03, 3, 0)], seat)]
def shield():   # one curved plate, wide at the knees, drawn in to the bars
    V, F, R, C = [], [], 9, 13
    for side in (0, 1):
        for i in range(R):
            t = i / (R - 1); z = 0.33 + 0.66 * t; w = 0.17 + 0.075 * math.sin(math.pi * min(1, t * 1.15)) - 0.07 * max(0, t - 0.75) * 4; y0 = -0.38 - 0.10 * t
            for j in range(C): u = j / (C - 1) * 2 - 1; V.append((u * w, y0 + 0.09 * u * u + (0.028 if side else 0), z + 0.02 * (1 - u * u)))
    n = R * C
    for i in range(R - 1):
        for j in range(C - 1): a = i * C + j; F += [(a, a + 1, a + C + 1, a + C), (n + a, n + a + C, n + a + C + 1, n + a + 1)]
    edge = [j for j in range(C)] + [i * C + C - 1 for i in range(1, R)] + [(R - 1) * C + j for j in range(C - 2, -1, -1)] + [i * C for i in range(R - 2, 0, -1)]
    for a, b in zip(edge, edge[1:] + edge[:1]): F.append((a, b, n + b, n + a))
    o = mesh('shield', V, F, paint, 40); fix(o); return o
s += [shield(), loft('nose', [(-0.60, 0.70, 0.03, 0.10, 2.2, 15), (-0.56, 0.70, 0.07, 0.19, 2.3, 12), (-0.48, 0.70, 0.10, 0.25, 2.4, 9), (-0.42, 0.70, 0.12, 0.27, 2.5, 8)], paint)]
s += [loft('head', [(-0.63, 1.03, 0.05, 0.05, 2.2, 0), (-0.60, 1.03, 0.095, 0.08, 2.3, 0), (-0.50, 1.04, 0.12, 0.085, 2.4, 0), (-0.40, 1.05, 0.10, 0.06, 2.4, 0), (-0.35, 1.05, 0.05, 0.03, 2, 0)], paint), blob('lamp', (0, -0.615, 1.03), (0.075, 0.035, 0.065), lamp), ring('bezel', 0.0, 0.0001, chrome, -0.6, 1.0)]
for x in (-1, 1):
    s += [tube('fork', [(x * 0.075, -0.62, 0.25), (x * 0.075, -0.50, 0.62)], 0.022, chrome), tube('bar', [(x * 0.08, -0.47, 1.05), (x * 0.22, -0.45, 1.07), (x * 0.36, -0.40, 1.08)], 0.016, chrome), tube('grip', [(x * 0.25, -0.445, 1.073), (x * 0.37, -0.395, 1.082)], 0.024, dark)]
    s += [tube('stalk', [(x * 0.20, -0.45, 1.07), (x * 0.27, -0.47, 1.26)], 0.008, chrome), blob('mirror', (x * 0.285, -0.465, 1.30), (0.062, 0.014, 0.05), dark), blob('blinkF', (x * 0.155, -0.52, 0.86), (0.03, 0.03, 0.022), amber), blob('blinkR', (x * 0.155, 0.80, 0.66), (0.026, 0.04, 0.02), amber)]
s += [blob('tail', (0, 0.885, 0.69), (0.07, 0.04, 0.032), tail), tube('pipe', [(0.13, 0.22, 0.24), (0.145, 0.42, 0.21), (0.15, 0.55, 0.23)], 0.024, chrome), tube('muffler', [(0.155, 0.50, 0.24), (0.165, 0.86, 0.33)], 0.048, chrome, 12)]
s += [box('engine', (-0.12, 0.28, 0.18), (0.10, 0.62, 0.40), dark, 0.05), box('plate', (-0.075, 0.90, 0.46), (0.075, 0.912, 0.56), material('plate', (0.85, 0.86, 0.84), 0.5), 0.004)]
# rack for the delivery box
for x in (-0.13, 0.13): s.append(tube('rack', [(x, 0.60, 0.82), (x, 0.66, 0.93), (x, 1.0, 0.93)], 0.012, chrome))
s += [tube('rack', [(-0.13, 1.0, 0.93), (0.13, 1.0, 0.93)], 0.012, chrome), tube('rack', [(-0.13, 0.8, 0.93), (0.13, 0.8, 0.93)], 0.012, chrome), tube('stay', [(0, 0.80, 0.72), (0, 0.92, 0.93)], 0.014, dark)]
export([o for o in s if o.name != 'bezel' and not o.name.startswith('bezel')], 'scooter')

# ---------- snowplow ----------
old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{src}/civil.glb'); bpy.context.view_layer.update()
new = [o for o in bpy.data.objects if o not in old]; parts = [o for o in new if o.type == 'MESH' and o.name.startswith('garbage_truck_')]
P = np.array([(o.matrix_world @ v.co)[:] for o in parts for v in o.data.vertices]); w, e = np.linalg.eigh(np.cov(P[:, :2].T)); ax = Vector(e[:, 1])
glass = next(o for o in parts if 'glass' in o.name); g = sum((glass.matrix_world @ Vector(c) for c in glass.bound_box), Vector()) / 8
if ax.dot(g.to_2d() - Vector(P[:, :2].mean(0))) < 0: ax = -ax   # the cab is the front
T = Matrix.Rotation(-math.pi / 2 - math.atan2(ax.y, ax.x), 4, 'Z'); keep = []
for o in parts:
    me = o.data.copy(); me.transform(T @ o.matrix_world); q = bpy.data.objects.new('p_' + o.name, me); bpy.context.scene.collection.objects.link(q); keep.append(q)
P = np.array([v.co[:] for q in keep for v in q.data.vertices]); lo, hi = P.min(0), P.max(0); k = 6.9 / (hi[1] - lo[1])
for q in keep: q.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2 + 0.35 / k, -lo[2])))
W, H = (hi[0] - lo[0]) * k, (hi[2] - lo[2]) * k; F0 = -3.45 + 0.35; print('PLOW body', round(W, 2), round(H, 2))
for o in new: bpy.data.objects.remove(o)
body = next(m for q in keep for m in q.data.materials if m.name.startswith('garbagetruck_tex')); body.name = 'plowbody'
done = set()
for n in body.node_tree.nodes:
    if n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
        im = n.inputs['Base Color'].links[0].from_node.image; c = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4); r, gr, b = c[:, 0], c[:, 1], c[:, 2]; m = c[:, :3].max(1); mn = c[:, :3].min(1)
        green = (gr > r * 1.5) & (gr > 0.05); white = (m - mn < 0.1) & (m > 0.3); v = np.where(green, np.clip(gr / 0.26, 0, 1.1), m)
        for q in (green, white): c[q, 0] = 0.96 * v[q]; c[q, 1] = 0.40 * v[q]; c[q, 2] = 0.03 * v[q]
        im.pixels = c.ravel().tolist(); im.update(); im.scale(512, 512); im.pack(); done.add(im.name)
for m in {m for q in keep for m in q.data.materials}:
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image.name not in done: n.image.scale(256, 256); n.image.pack(); done.add(n.image.name)
yellow = material('blade', (0.92, 0.55, 0.02), 0.45); steel = material('steel', (0.42, 0.43, 0.45), 0.4, 0.9); black = material('frame', (0.02, 0.02, 0.022), 0.55); beacon = material('beacon', (1, 0.42, 0.02), 0.3, 0, 2.5)
def curved(x0, x1, th=0.03, n=12, cols=8):   # the mouldboard: a hollow curve that throws snow forward
    V, F = [], []
    for side in (0, 1):
        for i in range(n):
            t = i / (n - 1); z = 0.12 + 1.25 * t; y = 0.34 * (1 - (2 * t - 0.75) ** 2) * 0.9 + (th if side else 0)
            for j in range(cols): V.append((x0 + (x1 - x0) * j / (cols - 1), y, z))
    N = n * cols
    for i in range(n - 1):
        for j in range(cols - 1): a = i * cols + j; F += [(a, a + 1, a + cols + 1, a + cols), (N + a, N + a + cols, N + a + cols + 1, N + a + 1)]
    ed = [j for j in range(cols)] + [i * cols + cols - 1 for i in range(1, n)] + [(n - 1) * cols + j for j in range(cols - 2, -1, -1)] + [i * cols for i in range(n - 2, 0, -1)]
    for a, b in zip(ed, ed[1:] + ed[:1]): F.append((a, b, N + b, N + a))
    o = mesh('board', V, F, yellow, 40); fix(o); return o
blade = [curved(-1.75, 1.75), box('edge', (-1.77, -0.09, 0.04), (1.77, -0.03, 0.22), steel, 0.01), tube('lip', [(-1.75, -0.14, 1.38), (1.75, -0.14, 1.38)], 0.035, black)]
for x in (-1.5, -0.75, 0, 0.75, 1.5): blade.append(box('rib', (x - 0.03, 0.30, 0.2), (x + 0.03, 0.46, 1.15), black, 0.01))
blade.append(tube('beam', [(-1.6, 0.45, 0.55), (1.6, 0.45, 0.55)], 0.06, black))
for x in (-1.72, 1.72): blade += [tube('marker', [(x, 0.05, 1.3), (x, 0.05, 1.85)], 0.014, black), blob('tip', (x, 0.05, 1.87), (0.04, 0.04, 0.05), beacon)]
M = Matrix.Translation((0, F0 - 0.95, 0)) @ Matrix.Rotation(math.radians(-14), 4, 'Z')
for o in blade: o.data.transform(M @ o.matrix_world); o.matrix_world = Matrix.Identity(4)
arms = [tube('arm', [(x * 0.55, F0 + 0.35, 0.55), (x * 0.45, F0 - 0.5, 0.45)], 0.07, black) for x in (-1, 1)] + [tube('ram', [(0, F0 + 0.1, 1.05), (0, F0 - 0.45, 0.7)], 0.05, steel)]
R0 = -lo[1] * 0 + 3.45 + 0.35
spread = [disc('spinner', 0.32, 0.03, steel, R0 + 0.15, 0.55), tube('chute', [(0, R0 - 0.1, 1.2), (0, R0 + 0.15, 0.75)], 0.13, black)]
spread[0].data.transform(Matrix.Translation((0, R0 + 0.15, 0.55)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((0, -R0 - 0.15, -0.55)))
lights = [blob('beacon', (x, F0 + 0.55, 2.0), (0.1, 0.1, 0.09), beacon) for x in (-0.5, 0.5)]
top = max(v.co.z for q in keep for v in q.data.vertices if v.co.y < F0 + 0.9); 
for o in lights: o.data.transform(Matrix.Translation((0, 0, top + 0.06 - 2.0)))
export(keep + blade + arms + spread + lights, 'plow', 'webp')
