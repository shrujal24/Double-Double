# The player's pickup. Starts from "Rancher '50 Custom" by Daniel Zhabotinsky (CC BY 4.0, see ASSET_CREDITS.md),
# removes its badges and plates, and adds the moose antlers, driver, cargo, maple leaves, round tail lights and
# EH 2026 plate. Soft shading is baked into vertex colours. Run from the repo root:
#   blender -b --factory-startup -P tools/blender/hero_truck.py -- <pickup.glb> assets/textures <out folder>
# The source model faces +X; the result faces -Y in Blender, which is +Z in the game.
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, noise

SRC, TEX, OUT = [os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:][:3]]
os.makedirs(OUT, exist_ok=True)
SCALE, LIFT = 1.06, 0.07          # a little bigger and higher than the lowered original
random.seed(26)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
bpy.context.view_layer.update()


def mat(name, color, rough=0.6, metal=0.0, coat=0.0, emit=None, tex=None, alpha=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.03
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(TEX, tex))
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if alpha is not None: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'
    return m


PAINT = mat('paint', (0.42, 0.004, 0.007), 0.3, 0.0, 1.0)
CHROME = mat('chrome', (0.86, 0.87, 0.89), 0.08, 1.0)
GLASS = mat('glass', (0.02, 0.03, 0.035), 0.03, 0.0, alpha=0.5)
TAIL = mat('tail', (0.5, 0.004, 0.004), 0.12, 0.0, 1.0, emit=(1, 0.02, 0.015))
WHITE = mat('decal', (1, 1, 1), 0.35, tex='decal_leaf_cut.png')
WHITE.blend_method = 'CLIP'; WHITE.alpha_threshold = 0.5
WHITE.node_tree.links.new(next(n for n in WHITE.node_tree.nodes if n.type == 'TEX_IMAGE').outputs['Alpha'], WHITE.node_tree.nodes['Principled BSDF'].inputs['Alpha'])
ANTLER = mat('antler', (0.66, 0.46, 0.25), 0.6)
LEATHER = mat('leather', (0.17, 0.07, 0.03), 0.55)
CANVAS = mat('canvas', (0.105, 0.13, 0.045), 0.92)
COOLER = mat('cooler', (0.50, 0.012, 0.014), 0.38)
LID = mat('cooler_lid', (0.82, 0.81, 0.77), 0.42)
ROPE = mat('rope', (0.45, 0.31, 0.15), 0.9)
CLOTH = mat('cloth', (0.38, 0.02, 0.02), 0.95)
SKIN = mat('skin', (0.55, 0.30, 0.19), 0.7)
PLATE = mat('plate', (1, 1, 1), 0.4, tex='plate_eh2026.jpg')


# ---------- the original body: freeze transforms, drop badges and plates, swap paint and glass ----------
src = [o for o in bpy.data.objects if o.type == 'MESH']
keep, wheels = {}, []
for o in src:
    n = o.name
    if 'Badges' in n or 'Numberplates' in n or 'Brakelights' in n or 'Reverse' in n: bpy.data.objects.remove(o); continue
    mw = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(mw); o.matrix_world = Matrix()
    if mw.determinant() < 0: o.data.flip_normals()
    m = o.material_slots[0].material.name
    if 'WheelBlades' in n: wheels.append(o); continue
    if 'umper' in n: o.data.materials[0] = CHROME
    elif 'Bodymat' in m: o.data.materials[0] = PAINT
    elif 'Transperent' in m: o.data.materials[0] = GLASS
    keep.setdefault(o.data.materials[0].name, []).append(o)
for o in [o for o in bpy.data.objects if o.type != 'MESH']: bpy.data.objects.remove(o)
for m in bpy.data.materials:
    if m.name == 'UCB_Lights_and_Glass': m.name = 'head'
    if m.name.startswith('UCB_BOTTOM'): m.name = 'chassis'
    if m.name.startswith('UCB_Interiors'): m.name = 'interior'
    if m.name.startswith('RB1c'): m.name = 'wheel'

added = []
def reg(o, m, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    added.append(o); return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_all(o):
    active(o)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
def mesh(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def box(c, s, m, bevel=0.02, seg=3, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.harden_normals = False; apply_all(o)
    reg(o, m); return o
def cyl(c, r, h, m, axis='Z', n=24, r2=None):
    rot = {'Z': (0, 0, 0), 'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=c, rotation=rot); return reg(bpy.context.object, m)
def tube(pts, r, m, n=8, closed=False):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(1, n // 4 - 1); cu.resolution_u = 6; cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1); sp.use_cyclic_u = closed
    for b, p in zip(sp.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); active(o); bpy.ops.object.convert(target='MESH'); return reg(bpy.context.object, m)
def auto_smooth(o, deg=38): o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(deg)


# ---------- round tail lights on the fender ends, plate, driver ----------
for s in (-1, 1):
    cyl((-2.305, s * 0.80, 0.66), 0.092, 0.05, CHROME, 'X', 28); cyl((-2.335, s * 0.80, 0.66), 0.07, 0.03, TAIL, 'X', 28)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=10, radius=0.07, location=(-2.345, s * 0.80, 0.66)); o = bpy.context.object; o.scale = (0.35, 1, 1); bpy.ops.object.transform_apply(location=False, scale=True); reg(o, TAIL)
box((-2.352, 0, 0.60), (0.018, 0.40, 0.205), CHROME, 0.006, 2)
o = mesh('plate', [(-2.363, 0.185, 0.51), (-2.363, -0.185, 0.51), (-2.363, -0.185, 0.69), (-2.363, 0.185, 0.69)], [(0, 1, 2, 3)][::1])
uv = o.data.uv_layers.new(name='UVMap'); o.data.flip_normals()
order = {0: (0, 0), 1: (1, 0), 2: (1, 1), 3: (0, 1)}
for lp in o.data.loops: uv.data[lp.index].uv = order[lp.vertex_index]
if o.data.polygons[0].normal.x > 0: o.data.flip_normals()
reg(o, PLATE, False)
# someone at the wheel, in a red toque
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.105, location=(0.33, 0.32, 1.32)); o = bpy.context.object; o.scale = (1.0, 0.86, 1.15); reg(o, SKIN)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.118, location=(0.32, 0.32, 1.375)); o = bpy.context.object; o.scale = (1.02, 0.94, 0.86); reg(o, CLOTH)
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.035, location=(0.31, 0.32, 1.49)); reg(bpy.context.object, LID)
box((0.30, 0.32, 1.02), (0.22, 0.44, 0.42), CLOTH, 0.09, 4)


# ---------- moose antlers: a cupped palm with rounded tines, sculpted by re-meshing ----------
def antler(side):
    pts = []
    N = 260
    cx, cz, a, b = 0.70, 0.30, 0.43, 0.245          # palm centre and half axes: x sideways, z up
    tilt = math.radians(24)
    tines = [(-38, 0.17, 9), (-12, 0.25, 9), (14, 0.30, 9), (39, 0.31, 9), (63, 0.29, 9), (88, 0.26, 9), (114, 0.21, 9), (141, 0.13, 10)]
    for i in range(N):
        th = 2 * math.pi * i / N; d = math.degrees(th); d = d - 360 if d > 200 else d
        r = 1 / math.sqrt((math.cos(th) / a) ** 2 + (math.sin(th) / b) ** 2)
        for c, h, w in tines: r += h * math.exp(-(((d - c) / w) ** 2) * 1.6)
        x, z = math.cos(th) * r, math.sin(th) * r
        pts.append((cx + x * math.cos(tilt) - z * math.sin(tilt), cz + x * math.sin(tilt) + z * math.cos(tilt)))
    v = [(0, p[0], p[1]) for p in pts]
    o = mesh('antler', v, [tuple(range(N))])
    active(o); sd = o.modifiers.new('s', 'SOLIDIFY'); sd.thickness = 0.062; sd.offset = 0; apply_all(o)
    # the beam from the roof bar into the palm, and the brow palm that reaches forward
    def limb(p, q, r0, r1):
        p, q = Vector(p), Vector(q); d = q - p
        bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r0, radius2=r1, depth=d.length, location=(p + q) / 2); c = bpy.context.object
        c.rotation_mode = 'QUATERNION'; c.rotation_quaternion = d.to_track_quat('Z', 'Y'); return c
    parts = [o, limb((0, -0.02, -0.06), (0, 0.22, -0.015), 0.062, 0.066), limb((0, 0.18, -0.03), (0, 0.46, 0.14), 0.068, 0.062), limb((0, 0.40, 0.11), (0, 0.66, 0.25), 0.062, 0.04),
             limb((0, 0.24, 0.0), (0.24, 0.32, 0.10), 0.05, 0.036), limb((0.22, 0.31, 0.09), (0.40, 0.26, 0.24), 0.037, 0.014), limb((0.21, 0.32, 0.09), (0.36, 0.42, 0.25), 0.035, 0.014)]
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    rm = o.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.014
    sm = o.modifiers.new('m', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 7
    apply_all(o)
    for v in o.data.vertices:                          # cup the palm, curl the tips forward and up, add grain
        p = v.co; out = max(0, p.y - 0.35); rad = math.hypot(p.y - cx, (p.z - cz) * 1.3)
        p.x += -0.10 * out + 0.62 * max(0, rad - 0.12) ** 2 + 0.010 * noise.noise(Vector((p.y * 5, p.z * 5, side * 3))) + 0.004 * noise.noise(Vector((p.y * 26, p.z * 9, 1)))
        p.z += 0.10 * out * out
    dc = o.modifiers.new('d', 'DECIMATE'); dc.ratio = 2600 / max(1, len(o.data.polygons) * 2); apply_all(o)
    if side < 0: o.data.transform(Matrix.Scale(-1, 4, (0, 1, 0))); o.data.flip_normals()
    o.data.transform(Matrix.Translation((0.34, side * 0.33, 1.872)) @ Matrix.Rotation(math.radians(-7), 4, 'Y') @ Matrix.Scale(1.06, 4))
    return reg(o, ANTLER)
antlers = [antler(1), antler(-1)]
cyl((0.34, 0, 1.835), 0.043, 1.02, ANTLER, 'Y', 16)
for s in (-1, 1):
    cyl((0.34, s * 0.27, 1.835), 0.058, 0.10, LEATHER, 'Y', 18)
    box((0.34, s * 0.27, 1.775), (0.30, 0.07, 0.035), LEATHER, 0.012, 2)
    tube([(0.18, s * 0.27, 1.76), (-0.02, s * 0.285, 1.70), (-0.135, s * 0.30, 1.56), (-0.14, s * 0.30, 1.51)], 0.014, LEATHER)

# ---------- cargo ----------
FLOOR = 0.70
def tent():
    # canvas bedroll: a spiral cross section, slightly squashed, with folds and two buckled straps
    L, prof, turns = 0.80, [], 4.2
    for i in range(int(turns * 26) + 1):
        th = i / 26 * 2 * math.pi; r = 0.055 + 0.175 * (th / (turns * 2 * math.pi)); prof.append((math.cos(th) * r * 1.05, math.sin(th) * r * 0.94))
    n, m = len(prof), 13; V, F = [], []
    for j in range(m):
        y = -L / 2 + L * j / (m - 1); strap = min(abs(abs(y) - 0.22), 0.09) / 0.09
        for i, (x, z) in enumerate(prof):
            k = (0.9 + 0.1 * strap) * (1 + 0.022 * noise.noise(Vector((x * 9, y * 7, z * 9)))); V.append((x * k, y + 0.012 * noise.noise(Vector((x * 14, z * 14, 5))), z * k))
    for j in range(m - 1):
        for i in range(n - 1): F.append((j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1))
    o = mesh('tent', V, F); active(o); sd = o.modifiers.new('s', 'SOLIDIFY'); sd.thickness = 0.016; sd.offset = 1; apply_all(o)
    o.data.transform(Matrix.Translation((-0.72, 0.21, FLOOR + 0.42))); reg(o, CANVAS); auto_smooth(o, 60)
    core = cyl((-0.72, 0.21, FLOOR + 0.42), 0.20, L * 0.95, CANVAS, 'Y', 24)
    for y in (-0.22, 0.22):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.222, minor_radius=0.012, major_segments=36, minor_segments=6, location=(-0.72, 0.21 + y, FLOOR + 0.42), rotation=(math.pi / 2, 0, 0)); t = bpy.context.object; t.scale = (1.06, 0.96, 2.0); reg(t, LEATHER)
        box((-0.93, 0.21 + y, FLOOR + 0.53), (0.02, 0.05, 0.06), CHROME, 0.005, 1)
    box((-0.72, 0.21, FLOOR + 0.09), (0.5, 0.86, 0.22), CANVAS, 0.07, 3)          # duffel bag it rests on
tent()
def cooler():
    x, y, z = -0.78, -0.42, FLOOR + 0.02
    box((x, y, z + 0.23), (0.40, 0.56, 0.44), COOLER, 0.035, 4); box((x, y, z + 0.445), (0.415, 0.575, 0.03), LID, 0.012, 2)
    box((x, y, z + 0.50), (0.425, 0.585, 0.09), LID, 0.03, 4)
    box((x - 0.205, y, z + 0.43), (0.03, 0.075, 0.12), CHROME, 0.008, 2)
    box((x - 0.204, y, z + 0.25), (0.008, 0.30, 0.13), LID, 0.003, 1)
    for s in (-1, 1): tube([(x - 0.12, y + s * 0.285, z + 0.35), (x - 0.10, y + s * 0.32, z + 0.33), (x + 0.10, y + s * 0.32, z + 0.33), (x + 0.12, y + s * 0.285, z + 0.35)], 0.012, LID)
cooler()
tube([(-1.75, 0.745, 1.18), (-1.0, 0.36, FLOOR + 0.66), (-0.72, 0.15, FLOOR + 0.67), (-0.75, -0.42, FLOOR + 0.585), (-1.0, -0.62, FLOOR + 0.56), (-1.72, -0.745, 1.18)], 0.010, ROPE, 6)
tube([(-0.28, 0.745, 1.18), (-0.55, 0.40, FLOOR + 0.66), (-0.80, -0.1, FLOOR + 0.60), (-0.86, -0.45, FLOOR + 0.58), (-0.90, -0.745, 1.18)], 0.010, ROPE, 6)
# spare wheel lies flat behind the cargo
spare = wheels[0].copy(); spare.data = wheels[0].data.copy(); bpy.context.collection.objects.link(spare)
c = sum((v.co for v in spare.data.vertices), Vector()) / len(spare.data.vertices)
spare.data.transform(Matrix.Translation((-1.62, 0.18, FLOOR + 0.13)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation(-c))

# ---------- maple leaf on both doors: a flat leaf pressed onto the curved door ----------
def leaf(side):
    n, size = 14, 0.56; body = max(keep['paint'], key=lambda q: len(q.data.polygons)); V, U = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            u, w = i / n, j / n; ok, loc, _, _ = body.ray_cast(Vector((0.47 + (u - 0.5) * size, side * 1.4, 0.86 + (w - 0.5) * size)), Vector((0, -side, 0)))
            assert ok, 'the leaf runs off the door'
            V.append(loc + Vector((0, side * 0.006, 0))); U.append((u if side < 0 else 1 - u, w))
    q = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]
    o = mesh('leaf', V, q if side < 0 else [f[::-1] for f in q]); uv = o.data.uv_layers.new(name='UVMap')
    for lp in o.data.loops: uv.data[lp.index].uv = U[lp.vertex_index]
    reg(o, WHITE)
leaf(1); leaf(-1)

# ---------- shading baked into vertex colours ----------
bpy.context.view_layer.update()
everything = [o for l in keep.values() for o in l] + added + [spare]
for o in everything:
    active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ground = mesh('ground', [(-6, -6, -0.0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)])
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.device = 'CPU'
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.9
for g in [o for o in everything if o.data.materials[0].name == 'glass']: g.hide_render = True
bake = [o for o in everything if o.data.materials[0].name not in ('glass', 'tail', 'decal', 'plate')]
for o in bake:
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color_index = 0; o.data.color_attributes.render_color_index = 0
bpy.ops.object.select_all(action='DESELECT')
for o in bake: o.select_set(True)
bpy.context.view_layer.objects.active = bake[0]
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
bpy.data.objects.remove(ground)
for o in bake:
    c = o.data.color_attributes['Col'].data; name = o.data.materials[0].name
    lo = {'paint': 0.42, 'chrome': 0.5}.get(name, 0.25)
    for i, v in enumerate(o.data.vertices):
        k = lo + (1 - lo) * min(1, c[i].color[0] * 1.12)
        if name == 'antler':                            # darker at the root, pale worn tips
            t = min(1, max(0, (abs(v.co.y) - 0.35) / 0.95)); g = 0.5 + 0.5 * noise.noise(Vector((v.co.y * 9, v.co.z * 9, v.co.x * 4)))
            tip = min(1, max(0, (v.co.z - 2.12) / 0.45)); base = Vector((0.62, 0.52, 0.42)).lerp(Vector((1.12, 1.12, 1.10)), t * 0.55 + tip * 0.35 + g * 0.18); c[i].color = (min(1, base.x * k), min(1, base.y * k), min(1, base.z * k), 1)
        else: c[i].color = (k, k, k, 1)

# ---------- join per material, face -Y, export ----------
R = Matrix.Scale(SCALE, 4) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
groups = {}
for o in everything: groups.setdefault(o.data.materials[0].name, []).append(o)
final = []
for name, l in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in l:
        o.hide_render = False
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        for u in o.data.uv_layers: u.name = 'UVMap'
        o.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    if len(l) > 1: bpy.ops.object.join()
    o = l[0]; o.name = 'truck_' + name; o.data.transform(R @ Matrix.Translation((0, 0, LIFT))); final.append(o)
for m in bpy.data.materials:                            # textures that were only needed for the original paint
    if m.name in ('chassis', 'interior', 'wheel', 'head'):
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        for l in list(b.inputs['Specular IOR Level'].links): nt.links.remove(l)
        b.inputs['Specular IOR Level'].default_value = 0.5
def shrink(limit):
    for im in bpy.data.images:
        if im.size[0] > limit.get(im.name, limit['*']): im.scale(limit['*'], limit['*'])
shrink({'*': 512})
def export(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_apply=True, export_colors=True, export_yup=True, export_image_format='WEBP', export_image_quality=82)
    print(name, sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons), 'triangles', os.path.getsize(os.path.join(OUT, name + '.glb')) // 1024, 'KB')
export(final, 'truck')
w = wheels[0]; P = [v.co.copy() for v in w.data.vertices]
c = Vector([(min(p[i] for p in P) + max(p[i] for p in P)) / 2 for i in range(3)])
for q in wheels:
    P2 = [v.co for v in q.data.vertices]; print('wheel at', q.name, [round((min(p[i] for p in P2) + max(p[i] for p in P2)) / 2 * SCALE, 3) for i in range(3)], 'r', round((max(p.z for p in P2) - min(p.z for p in P2)) / 2 * SCALE, 3))
# axle along X, chrome side facing +X (the left wheel of the source faces +Y)
w.data.transform(Matrix.Scale(SCALE * 1.06, 4) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation(-c)); w.matrix_world = Matrix()
export([w], 'truck_wheel')
