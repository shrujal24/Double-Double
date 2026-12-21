# Double Double: procedural game-ready GLB assets, built with Blender's Python API.
# Fully reproducible, no paid services. Run from the repo root:
#   blender -b --factory-startup -P tools/blender/build_assets.py -- assets/textures assets/models [names...]
# Conventions: metres, Z up in Blender (Y up after glTF export), the front faces -Y in
# Blender (+Z in three.js), origin at the centre of the footprint on the ground.
import bpy, bmesh, math, os, random, sys

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
TEX = os.path.abspath(argv[0] if argv else 'assets/textures')
OUT = os.path.abspath(argv[1] if len(argv) > 1 else 'assets/models')
ONLY = set(argv[2:])
os.makedirs(OUT, exist_ok=True)

MATS, TILE, PARTS = {}, {}, []
IMGS = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); TILE.clear(); PARTS.clear(); IMGS.clear()


def img(name):
    if name not in IMGS:
        IMGS[name] = bpy.data.images.load(os.path.join(TEX, name))
    return IMGS[name]


def mat(name, color=(0.8, 0.8, 0.8), tex=None, nor=None, tile=2.0, rough=0.8, metal=0.0,
        emit=None, emit_s=0.0, alpha=None):
    """Principled material. tex/nor are texture file names; tile = metres per texture repeat."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(tex)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if emit == 'tex':
            nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    if nor:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(nor); n.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.8
        nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if emit and emit != 'tex':
        b.inputs['Emission Color'].default_value = (*emit, 1)
    if emit:
        b.inputs['Emission Strength'].default_value = emit_s
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    MATS[name] = m
    TILE[name] = tile
    return m


def _add(o, m):
    o.data.materials.append(MATS[m])
    PARTS.append(o)
    return o


def box(x, y, z, sx, sy, sz, m, rx=0.0, ry=0.0, rz=0.0, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(rx, ry, rz))
    o = bpy.context.object; o.scale = (sx, sy, sz)
    if bevel:
        bpy.ops.object.transform_apply(scale=True)
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 3
        bpy.ops.object.modifier_apply(modifier='bv')
    return _add(o, m)


def cyl(x, y, z, r, h, m, verts=16, rx=0.0, ry=0.0, rz=0.0, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(x, y, z), rotation=(rx, ry, rz))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=(x, y, z), rotation=(rx, ry, rz))
    return _add(bpy.context.object, m)


def sph(x, y, z, r, m, sx=1, sy=1, sz=1, seg=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=r, location=(x, y, z))
    o = bpy.context.object; o.scale = (sx, sy, sz)
    return _add(o, m)


def plane(x, y, z, sx, sz, m, face='front', ry=0.0):
    """A vertical decal facing -Y ('front'), +Y ('back'), -X ('left') or +X ('right')."""
    rot = {'front': (math.pi / 2, 0, 0), 'back': (math.pi / 2, 0, math.pi), 'left': (math.pi / 2, 0, -math.pi / 2), 'right': (math.pi / 2, 0, math.pi / 2)}[face]
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z), rotation=rot)
    o = bpy.context.object; o.scale = (sx, sz, 1)
    _add(o, m)
    o['decal'] = True
    return o


def prism(points, z0, z1, m):
    """Extrude a 2D polygon (x, y) list from z0 to z1."""
    bm = bmesh.new()
    vb = [bm.verts.new((x, y, z0)) for x, y in points]
    vt = [bm.verts.new((x, y, z1)) for x, y in points]
    bm.faces.new(vb[::-1]); bm.faces.new(vt)
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
    me = bpy.data.meshes.new('prism'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('prism', me); bpy.context.collection.objects.link(o)
    return _add(o, m)


def loft(rings, m, cap_top=True):
    """rings: list of (z, [(x, y), ...]) with equal point counts; builds the skin between them."""
    bm = bmesh.new()
    vs = [[bm.verts.new((x, y, z)) for x, y in pts] for z, pts in rings]
    n = len(rings[0][1])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(vs[0][::-1])
    if cap_top: bm.faces.new(vs[-1])
    me = bpy.data.meshes.new('loft'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('loft', me); bpy.context.collection.objects.link(o)
    return _add(o, m)


def world_uv(o):
    """Box-project UVs in world metres, scaled by each material's tile size. Decals keep 0..1 UVs."""
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        mname = me.materials[f.material_index].name if me.materials else ''
        t = TILE.get(mname, 2.0)
        if t <= 0:
            continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            p = l.vert.co
            if az >= ax and az >= ay: u, v = p.x, p.y
            elif ax >= ay: u, v = p.y, p.z
            else: u, v = p.x, p.z
            l[uv].uv = (u / t, v / t)
    bm.to_mesh(me); bm.free()


def finish(name):
    """Apply transforms, set UVs, join everything into one object and export a GLB."""
    for o in PARTS:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if not o.get('decal'):
            world_uv(o)
        else:
            for f in o.data.polygons: f.use_smooth = False
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    ob = bpy.context.object; ob.name = name
    # merge duplicate verts only within same-material islands is risky; keep geometry as is
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_image_format='AUTO', export_yup=True)
    print(f'EXPORTED {name}: {tris} tris, {os.path.getsize(path) // 1024} KB')


# ---------------------------------------------------------------- shared materials
def common_mats():
    mat('brick', tex='red_brick_03_diff_512.jpg', nor='red_brick_03_nor_512.jpg', tile=2.4, rough=0.9)
    mat('stone', tex='white_sandstone_blocks_02_diff_512.jpg', nor='white_sandstone_blocks_02_nor_512.jpg', tile=2.6, rough=0.85)
    mat('greystone', tex='greystone_diff_512.jpg', nor='white_sandstone_blocks_02_nor_512.jpg', tile=2.4, rough=0.9)
    mat('concrete', tex='concrete_wall_003_diff_512.jpg', nor='concrete_wall_003_nor_512.jpg', tile=3.0, rough=0.9)
    mat('slate', tex='slate_dark_diff_512.jpg', nor='roof_slates_02_nor_512.jpg', tile=1.6, rough=0.85)
    mat('wood', tex='synthetic_wood_diff_512.jpg', nor='synthetic_wood_nor_512.jpg', tile=1.2, rough=0.7)
    mat('pavers', tex='square_concrete_pavers_diff_512.jpg', nor='square_concrete_pavers_nor_512.jpg', tile=2.0, rough=0.9)
    mat('green', (0.06, 0.2, 0.13), rough=0.5)
    mat('trim', (0.86, 0.84, 0.78), rough=0.6)
    mat('dark', (0.05, 0.055, 0.06), rough=0.4, metal=0.6)
    mat('metal', (0.6, 0.62, 0.64), rough=0.35, metal=1.0)
    mat('black', (0.02, 0.02, 0.022), rough=0.5)
    mat('lit_room', tex='interior_room.jpg', tile=-1, emit='tex', emit_s=1.4, rough=0.1)
    mat('lit_shop', tex='interior_shop.jpg', tile=-1, emit='tex', emit_s=1.5, rough=0.1)
    mat('lit_office', tex='interior_office.jpg', tile=-1, emit='tex', emit_s=1.3, rough=0.1)
    mat('glass', tex='glass_reflect.jpg', tile=-1, rough=0.05, metal=0.3)
    mat('rail_glass', (0.7, 0.85, 0.9), rough=0.05, alpha=0.35)
    mat('leaf', (0.18, 0.42, 0.12), rough=0.9)
    mat('flower_r', (0.8, 0.08, 0.1), rough=0.8)
    mat('flower_w', (0.95, 0.93, 0.9), rough=0.8)
    mat('lamp', (1.0, 0.8, 0.5), emit=(1.0, 0.75, 0.4), emit_s=4.0)
    mat('soil', (0.18, 0.12, 0.08))
    mat('vine_dark', (0.45, 0.05, 0.06), rough=0.8)
    mat('awning_red', tex='awning_red.jpg', tile=-1, rough=0.8)
    mat('awning_yellow', tex='awning_yellow.jpg', tile=-1, rough=0.8)


def window(x, y, z, w, h, face='front', kind='room', frame='dark', sill='trim', depth=0.15, lit=None):
    """Recessed window: glass decal + frame bars + sill. y is the facade plane."""
    lit = random.random() < 0.65 if lit is None else lit
    gm = ('lit_' + kind) if lit else 'glass'
    off = -0.02
    if face == 'front':
        plane(x, y - 0.012, z, w, h, gm, 'front')
        box(x, y - 0.05, z + h / 2 + 0.04, w + 0.16, 0.1, 0.08, frame)
        box(x, y - 0.05, z - h / 2 - 0.04, w + 0.16, 0.1, 0.08, frame)
        box(x - w / 2 - 0.04, y - 0.05, z, 0.08, 0.1, h, frame)
        box(x + w / 2 + 0.04, y - 0.05, z, 0.08, 0.1, h, frame)
        box(x, y - 0.04, z, 0.05, 0.06, h, frame)
        box(x, y - 0.04, z + h * 0.18, w, 0.06, 0.05, frame)
        if sill: box(x, y - 0.14, z - h / 2 - 0.12, w + 0.35, 0.28, 0.12, sill)
    else:  # left side, facade plane at x = y param
        sx = y
        plane(sx - 0.012, x, z, w, h, gm, 'left')
        box(sx - 0.05, x, z + h / 2 + 0.04, 0.1, w + 0.16, 0.08, frame)
        box(sx - 0.05, x, z - h / 2 - 0.04, 0.1, w + 0.16, 0.08, frame)
        box(sx - 0.05, x - w / 2 - 0.04, z, 0.1, 0.08, h, frame)
        box(sx - 0.05, x + w / 2 + 0.04, z, 0.1, 0.08, h, frame)
        box(sx - 0.04, x, z, 0.06, 0.05, h, frame)
        if sill: box(sx - 0.14, x, z - h / 2 - 0.12, 0.28, w + 0.35, 0.12, sill)


def hood(x, y, z, w, m='stone'):
    """Victorian window hood: lintel with a raised centre and keystone."""
    box(x, y - 0.12, z, w + 0.5, 0.24, 0.22, m)
    box(x, y - 0.14, z + 0.2, w * 0.6, 0.2, 0.2, m)
    box(x, y - 0.18, z + 0.05, 0.22, 0.3, 0.45, m)


def planter(x, y, w, d, flowers=('flower_r', 'flower_w')):
    box(x, y, 0.35, w, d, 0.7, 'dark', bevel=0.03)
    box(x, y, 0.68, w - 0.1, d - 0.1, 0.06, 'soil')
    for i in range(int(w * 3)):
        px = x - w / 2 + 0.2 + random.random() * (w - 0.4); py = y - d / 2 + 0.15 + random.random() * (d - 0.3)
        sph(px, py, 0.85 + random.random() * 0.15, 0.16 + random.random() * 0.08, 'leaf', seg=6)
        if random.random() < 0.6: sph(px, py - 0.05, 1.0, 0.09, random.choice(flowers), seg=6)


def window_box(x, y, z, w):
    box(x, y - 0.22, z, w, 0.3, 0.25, 'dark')
    for i in range(int(w * 4)):
        px = x - w / 2 + 0.1 + random.random() * (w - 0.2)
        sph(px, y - 0.3, z + 0.18, 0.12, 'leaf', seg=6)
        if random.random() < 0.6: sph(px, y - 0.36, z + 0.24, 0.07, random.choice(['flower_r', 'flower_r', 'flower_w']), seg=6)
    for i in range(3):  # trailing vines
        px = x - w / 2 + 0.2 + random.random() * (w - 0.4)
        box(px, y - 0.38, z - 0.3, 0.06, 0.04, 0.5, 'leaf')


# ---------------------------------------------------------------- buildings
def victorian():
    """Three-storey red-brick corner shop: green storefront, awnings, arched windows, cornice."""
    reset(); common_mats(); random.seed(11)
    W, D, H = 14.0, 12.0, 12.6
    F = -D / 2
    box(0, 0, H / 2, W, D, H, 'brick')
    box(0, F - 0.06, 0.35, W + 0.14, 0.2, 0.7, 'stone')           # stone plinth
    box(-W / 2 - 0.06, 0, 0.35, 0.2, D + 0.14, 0.7, 'stone')
    # storefront: green pilasters, glass, sign band
    box(0, F - 0.12, 4.15, W + 0.2, 0.3, 0.75, 'green')            # sign fascia
    box(0, F - 0.3, 4.6, W + 0.4, 0.6, 0.18, 'green')              # fascia cap
    xs = [-5.6, -1.9, 1.9, 5.6]
    for x in [-7.0, -3.75, 0.0, 3.75, 7.0]:
        box(x, F - 0.15, 1.95, 0.5, 0.32, 3.9, 'green')
        box(x, F - 0.2, 3.75, 0.62, 0.42, 0.25, 'green')
    for i, x in enumerate([-5.4, -1.9, 1.9, 5.4]):
        if i == 2:  # door
            plane(x, F - 0.03, 1.45, 1.6, 2.9, 'lit_shop'); box(x, F - 0.02, 2.95, 1.8, 0.1, 0.12, 'green')
            box(x, F - 0.25, 0.1, 2.2, 0.6, 0.2, 'stone')
        else:
            plane(x, F - 0.03, 2.05, 2.9, 2.9, 'lit_shop'); box(x, F - 0.02, 0.55, 3.0, 0.14, 0.18, 'green')
            box(x, F + 0.03, 2.05, 0.06, 0.08, 2.9, 'green')
    # awnings (red stripes, yellow) as slanted boxes
    for x, m in [(-5.4, 'awning_red'), (5.4, 'awning_yellow'), (-1.9, 'awning_red')]:
        a = box(x, F - 0.85, 3.25, 3.2, 1.5, 0.06, m, rx=-0.45)
        plane(x, F - 1.56, 2.92, 3.2, 0.3, m, 'front')
    # upper floors: tall windows with stone arches and sills
    for fl, z in enumerate([6.6, 10.0]):
        for x in [-5.6, -3.3, 0.0, 3.3, 5.6] if fl == 0 else [-5.6, -3.3, -1.1, 1.1, 3.3, 5.6]:
            w, h = (1.3, 2.3) if fl == 0 else (1.0, 2.0)
            window(x, F, z, w, h, kind='room', frame='dark', sill='stone')
            hood(x, F, z + h / 2 + 0.18, w)
            if fl == 0 and random.random() < 0.8: window_box(x, F, z - h / 2 - 0.25, w + 0.2)
        for y in [-3.5, 0.0, 3.5]:
            window(y, -W / 2, z, 1.0 if fl else 1.2, 2.0 if fl else 2.2, face='left', sill='stone')
    for y in [-3.5, 0.0, 3.5]:
        window(y, -W / 2, 2.2, 1.6, 2.4, face='left', kind='shop', sill='stone')
    # string courses
    box(0, F - 0.07, 5.1, W + 0.14, 0.18, 0.22, 'stone'); box(-W / 2 - 0.07, 0, 5.1, 0.18, D + 0.14, 0.22, 'stone')
    box(0, F - 0.07, 8.5, W + 0.14, 0.14, 0.16, 'stone'); box(-W / 2 - 0.07, 0, 8.5, 0.14, D + 0.14, 0.16, 'stone')
    # cornice with brackets and dentils
    box(0, F - 0.35, H - 0.2, W + 0.9, 0.9, 0.5, 'green'); box(-W / 2 - 0.35, 0, H - 0.2, 0.9, D + 0.9, 0.5, 'green')
    box(0, F - 0.2, H - 0.75, W + 0.4, 0.45, 0.35, 'green'); box(-W / 2 - 0.2, 0, H - 0.75, 0.45, D + 0.4, 0.35, 'green')
    for x in [i * 0.9 - W / 2 + 0.45 for i in range(int(W / 0.9))]:
        box(x, F - 0.4, H - 1.05, 0.25, 0.5, 0.35, 'green')
    for y in [i * 0.9 - D / 2 + 0.45 for i in range(int(D / 0.9))]:
        box(-W / 2 - 0.4, y, H - 1.05, 0.5, 0.25, 0.35, 'green')
    box(0, F - 0.3, H + 0.55, 3.0, 0.5, 1.2, 'green'); cyl(0, F - 0.3, H + 1.2, 0.25, 0.5, 'green', verts=8)  # pediment
    box(-W / 2 + 0.2, F + 0.2, H + 0.6, 0.6, 0.6, 1.2, 'green')
    for x, y in [(-4, 3), (2, 4), (5, -2)]:
        box(x, y, H + 0.9, 0.9, 0.7, 1.8, 'brick'); box(x, y, H + 1.85, 1.05, 0.85, 0.15, 'stone')
    box(0, 0, H + 0.05, W - 0.4, D - 0.4, 0.1, 'dark')  # roof membrane
    planter(-5.4, F - 1.9, 2.0, 0.7)
    finish('bldg_victorian')


def condo():
    """Six-storey modern condo: brick and stone volumes, glass balconies, warm windows, rooftop units."""
    reset(); common_mats(); random.seed(22)
    W, D, FH, N = 16.0, 14.0, 3.2, 6
    H = FH * N + 0.6
    F = -D / 2
    box(-2.5, 0, H / 2, 11.0, D, H, 'brick')                       # brick mass
    box(5.5, 0.5, H / 2, 5.0, D - 1, H, 'stone')                   # stone mass
    box(-7.6, 0, H / 2, 0.9, D + 0.2, H + 0.3, 'stone')            # stone end fin
    box(0, F - 0.05, 1.8, W + 0.1, 0.2, 3.6, 'stone')              # stone base
    # lobby
    plane(-1.0, F - 0.17, 1.6, 4.4, 3.0, 'lit_room'); box(-1.0, F - 1.0, 3.4, 5.4, 2.0, 0.25, 'dark')
    box(-1.0, F - 0.2, 3.1, 4.6, 0.12, 0.12, 'dark')
    box(-3.4, F - 0.25, 2.3, 0.2, 0.15, 0.4, 'lamp'); box(1.4, F - 0.25, 2.3, 0.2, 0.15, 0.4, 'lamp')
    for x in [-6.0, 3.5]:
        plane(x, F - 0.17, 1.8, 2.0, 2.2, random.choice(['lit_room', 'glass']))
    # upper floors
    for f in range(1, N):
        z = f * FH + 1.6
        for x in [-6.0, -3.6, -1.2]:
            window(x, F, z, 1.6, 2.1, kind='room', sill=None)
        # balconies on the stone side
        plane(5.5, F + 0.5 - 0.02, z - 0.1, 4.4, 2.6, random.choice(['lit_room', 'lit_room', 'glass']))
        box(5.5, F + 0.5 - 0.03, z - 0.1, 0.08, 0.1, 2.6, 'dark')
        box(5.5, F - 0.7, z - 1.6, 5.0, 2.4, 0.22, 'concrete')
        box(5.5, F - 1.88, z - 1.0, 5.0, 0.05, 1.0, 'rail_glass')
        box(5.5, F - 1.88, z - 0.48, 5.0, 0.08, 0.06, 'metal')
        if random.random() < 0.8: sph(4.0, F - 1.2, z - 1.15, 0.35, 'leaf', seg=8); box(4.0, F - 1.2, z - 1.35, 0.4, 0.4, 0.3, 'dark')
        if random.random() < 0.5: box(6.6, F - 1.1, z - 1.2, 0.6, 0.6, 0.6, 'wood')  # chair
        for y in [-4.0, 0.0, 4.0]:  # side windows
            window(y, -W / 2 + 0.4 - 0.45, z, 1.2, 2.0, face='left', sill=None)
        box(-2.5, F - 0.06, f * FH, 11.0, 0.16, 0.18, 'concrete')  # floor slab line
    box(-2.5, F - 0.1, H - 0.2, 11.2, 0.3, 0.4, 'concrete')
    # roof: parapet, rails, mechanical units
    for x, y, sx, sy in [(-2, 2, 3.0, 2.0), (2.5, 3, 2.2, 1.6), (-5.5, 4, 1.6, 1.6)]:
        box(x, y, H + 0.8, sx, sy, 1.6, 'metal')
        for i in range(3): box(x - sx / 2 + 0.4 + i * (sx - 0.8) / 2, y, H + 1.62, 0.5, sy * 0.8, 0.05, 'dark')
    for x in [-7.5, 7.5]:
        box(x, 0, H + 0.6, 0.05, D, 0.05, 'metal')
    box(0, F + 0.05, H + 0.6, W, 0.05, 0.05, 'metal')
    for i in range(9): box(-8 + i * 2, F + 0.05, H + 0.3, 0.05, 0.05, 0.6, 'metal')
    planter(-5.5, F - 0.9, 2.6, 0.8); planter(3.8, F - 0.9, 3.0, 0.8)
    finish('bldg_condo')


def modern():
    """Two-storey stone-and-glass commercial block with dark metal frame and wood fins."""
    reset(); common_mats(); random.seed(33)
    W, D, H = 16.0, 12.0, 8.6
    F = -D / 2
    box(-6.0, 0, H / 2, 4.0, D, H, 'stone')
    box(6.6, 0, (H - 0.6) / 2, 2.8, D, H - 0.6, 'stone')
    box(0.6, 0.5, H / 2, 8.8, D - 1, H, 'dark')                    # recessed core
    box(0.6, F - 0.3, H - 0.45, 9.2, 0.9, 0.9, 'dark')              # metal crown band
    box(0.6, F - 0.25, 4.15, 9.2, 0.8, 0.5, 'dark')                 # floor band
    plane(0.6, F + 0.4, 6.1, 8.6, 3.2, 'lit_office')               # upper glass
    plane(0.6, F + 0.4, 1.95, 8.6, 3.6, 'lit_room')                # ground glass (restaurant)
    for x in [-3.6, -1.5, 0.6, 2.7, 4.8]:
        box(x, F + 0.3, 6.1, 0.12, 0.2, 3.2, 'black'); box(x, F + 0.3, 1.95, 0.12, 0.2, 3.6, 'black')
    box(0.6, F + 0.3, 7.0, 8.8, 0.2, 0.1, 'black'); box(0.6, F + 0.3, 2.9, 8.8, 0.2, 0.1, 'black')
    for x in [4.9, 5.1, 5.3, 5.5, 5.7, 5.9, 6.1]:                   # wood fins
        box(x - 0.1, F - 0.05, 4.2, 0.12, 0.35, 8.2, 'wood')
    # side volume windows + awnings
    plane(-6.0, F - 0.02, 1.9, 3.0, 2.6, 'lit_room'); box(-6.0, F - 0.02, 3.25, 3.2, 0.12, 0.1, 'black')
    plane(-6.0, F - 0.02, 6.1, 3.0, 2.6, random.choice(['lit_office', 'glass']))
    box(-6.0, F - 0.8, 3.55, 3.4, 1.5, 0.06, 'dark', rx=-0.35)
    box(-0.8, F - 0.6, 3.55, 6.0, 1.6, 0.06, 'dark', rx=-0.3)
    for x in [-3.7, 4.4]:
        box(x, F - 0.12, 2.6, 0.18, 0.15, 0.45, 'lamp'); box(x, F - 0.05, 2.6, 0.26, 0.1, 0.6, 'black')
    for y in [-3.0, 1.5]:
        window(y, -W / 2, 2.0, 1.4, 2.4, face='left', kind='room', sill=None)
        window(y, -W / 2, 6.0, 1.4, 2.4, face='left', kind='office', sill=None)
    box(0, 0, H + 0.05, W - 0.4, D - 0.4, 0.1, 'black')
    for x in [-5.5, 1.0, 6.5]:
        planter(x, F - 0.8, 1.6, 0.8)
    for x in [-3.0, 3.5]:  # tall grasses
        box(x, F - 0.9, 0.35, 1.0, 0.8, 0.7, 'dark')
        for i in range(7): box(x - 0.4 + i * 0.13, F - 0.9, 1.0, 0.04, 0.04, 0.9 + random.random() * 0.4, 'leaf', ry=random.random() * 0.4 - 0.2)
    finish('bldg_modern')


def greystone():
    """Montreal greystone with mansard slate roof, dormers, outdoor staircase, iron railing and vines."""
    reset(); common_mats(); random.seed(44)
    W, D, H = 8.0, 12.0, 7.6
    F = -D / 2
    box(0, 0, H / 2, W, D, H, 'greystone')
    box(0, F - 0.06, 0.5, W + 0.14, 0.2, 1.0, 'stone')
    # mansard roof: trapezoid profile extruded along y
    prism([(-W / 2 - 0.15, F - 0.15), (W / 2 + 0.15, F - 0.15), (W / 2 + 0.15, D / 2), (-W / 2 - 0.15, D / 2)], H, H + 0.25, 'green')
    bm_pts = [(-W / 2 - 0.1, F - 0.1), (W / 2 + 0.1, F - 0.1), (W / 2 + 0.1, D / 2), (-W / 2 - 0.1, D / 2)]
    top = [(-W / 2 + 1.0, F + 1.0), (W / 2 - 1.0, F + 1.0), (W / 2 - 1.0, D / 2 - 1.0), (-W / 2 + 1.0, D / 2 - 1.0)]
    loft([(H + 0.25, bm_pts), (H + 3.4, top)], 'slate')
    box(0, 0, H + 3.45, W - 2, D - 2, 0.1, 'dark')
    box(0, F - 0.25, H + 0.15, W + 0.5, 0.5, 0.3, 'green')            # cornice
    for x in [-2.4, 0.0, 2.4]:                                        # dormers
        box(x, F + 0.3, H + 1.6, 1.4, 1.2, 1.9, 'green')
        cyl(x, F + 0.3, H + 2.55, 0.7, 1.2, 'green', verts=16, rx=math.pi / 2)
        window(x, F - 0.25, H + 1.55, 0.8, 1.3, kind='room', frame='trim', sill=None)
    # facade windows with stone surrounds (raised ground floor)
    for z in [2.6, 5.7]:
        for x in [-2.4, 0.0 if z > 3 else None, 2.4]:
            if x is None: continue
            window(x, F, z, 1.1, 2.0, kind='room', frame='trim', sill='stone')
            box(x, F - 0.12, z + 1.15, 1.6, 0.25, 0.3, 'stone')
            hood(x, F, z + 1.25, 1.1)
    # door at top of stairs
    plane(0.0, F - 0.02, 3.0, 1.2, 2.4, 'lit_room'); box(0, F - 0.05, 4.4, 1.7, 0.25, 0.4, 'stone')
    hood(0, F, 4.45, 1.3)
    box(0.95, F - 0.1, 3.6, 0.3, 0.15, 0.45, 'lamp')
    # basement windows
    for x in [-2.4, 2.4]: window(x, F, 0.6, 1.0, 0.6, kind='room', frame='trim', sill=None)
    # staircase from the sidewalk to the raised door
    for i in range(9):
        box(0, F - 3.2 + i * 0.36, 0.1 + i * 0.2, 1.4, 0.4, 0.2, 'stone')
    box(0, F - 0.4, 1.8, 1.6, 0.8, 0.12, 'stone')
    for sx in [-0.75, 0.75]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.03, depth=3.9, location=(sx, F - 1.85, 1.55), rotation=(math.atan2(3.0, 1.8), 0, 0))
        _add(bpy.context.object, 'black')
        for i in range(0, 9, 2): box(sx, F - 3.2 + i * 0.36, 0.6 + i * 0.2, 0.03, 0.03, 1.0, 'black')
    # iron fence and garden
    for x in [-3.9, -2.5, -1.1, 1.1, 2.5, 3.9]:
        box(x, F - 1.4, 0.55, 0.05, 0.05, 1.1, 'black')
    box(-2.5, F - 1.4, 1.05, 2.9, 0.05, 0.05, 'black'); box(2.5, F - 1.4, 1.05, 2.9, 0.05, 0.05, 'black')
    for i in range(10):
        sph(-3.6 + random.random() * 2.4, F - 0.9 + random.random() * 0.5, 0.35, 0.3, 'leaf', seg=6)
        sph(-3.6 + random.random() * 2.4, F - 0.95, 0.6, 0.14, 'flower_w', seg=6)
    # climbing vine with red leaves on the corner
    for i in range(40):
        z = random.random() * 7.0; y = F + random.random() * 2.5
        sph(W / 2 + 0.08, y, z, 0.14 + random.random() * 0.1, random.choice(['flower_r', 'vine_dark', 'leaf']), sx=0.4, seg=6)
    finish('bldg_greystone')


# ---------------------------------------------------------------- vehicles
def _wheels(xs, ys, r=0.52, w=0.32):
    for x in xs:
        for y in ys:
            cyl(x, y, r, r, w, 'black', verts=18, ry=math.pi / 2)
            cyl(x + (0.17 if x > 0 else -0.17), y, r, r * 0.55, 0.04, 'metal', verts=12, ry=math.pi / 2)


def bus_city():
    """12 m low-floor city bus: white body, blue roof and skirt, big black glass, LED destination sign."""
    reset(); common_mats(); random.seed(55)
    mat('bus_white', (0.92, 0.93, 0.94), rough=0.35, metal=0.1)
    mat('bus_blue', (0.08, 0.27, 0.62), rough=0.35, metal=0.1)
    mat('livery_city', tex='livery_city.jpg', tile=-1, rough=0.35)
    mat('dest', tex='dest_sign.jpg', tile=-1, emit='tex', emit_s=2.0)
    mat('head', (1, 1, 1), emit=(1, 0.97, 0.9), emit_s=3)
    mat('tail', (0.8, 0.05, 0.05), emit=(1, 0.1, 0.05), emit_s=2)
    mat('amber', (1, 0.6, 0.1), emit=(1, 0.55, 0.1), emit_s=2)
    L, Wd, H = 12.0, 2.55, 3.0
    box(0, 0, 0.35 + H / 2, Wd, L, H, 'bus_white', bevel=0.18)
    box(0, 0, 0.3 + 0.35, Wd + 0.02, L - 0.1, 0.6, 'bus_blue', bevel=0.05)
    box(0, 0.6, 0.35 + H + 0.25, 1.8, 4.0, 0.5, 'bus_white', bevel=0.12)   # roof pods
    box(0, -3.4, 0.35 + H + 0.2, 1.6, 1.8, 0.4, 'bus_white', bevel=0.1)
    box(0, 0, 0.35 + H - 0.12, Wd + 0.01, L - 0.3, 0.25, 'bus_blue', bevel=0.05)
    for face, x in [('left', -Wd / 2 - 0.012), ('right', Wd / 2 + 0.012)]:
        plane(x, 0, 0.35 + H / 2, L - 0.6, H - 0.2, 'livery_city', face)
    plane(0, -L / 2 - 0.012, 1.95, Wd - 0.25, 1.9, 'glass', 'front')            # windshield
    plane(0, -L / 2 - 0.014, 3.05, Wd - 0.5, 0.4, 'dest', 'front')
    plane(0, L / 2 + 0.012, 2.3, Wd - 0.5, 1.2, 'glass', 'back')
    plane(0, L / 2 + 0.014, 3.05, Wd - 0.8, 0.35, 'dest', 'back')
    box(0, -L / 2 - 0.05, 0.55, Wd - 0.1, 0.15, 0.4, 'bus_blue', bevel=0.05)
    for x in [-0.95, 0.95]:
        box(x, -L / 2 - 0.02, 0.95, 0.5, 0.05, 0.16, 'head'); box(x, L / 2 + 0.02, 0.95, 0.3, 0.05, 0.35, 'tail')
    for x in [-1.0, -0.5, 0.0, 0.5, 1.0]: box(x * 0.9, -L / 2 + 0.05, 0.35 + H + 0.02, 0.12, 0.06, 0.06, 'amber')
    for x in [-1, 1]:  # mirrors
        box(x * 1.55, -L / 2 + 0.2, 2.6, 0.06, 0.06, 0.45, 'black'); box(x * 1.55, -L / 2 + 0.1, 2.3, 0.08, 0.2, 0.5, 'black')
    _wheels([-1.1, 1.1], [-3.6, 3.4])
    finish('bus_city')


def bus_go():
    """GO-style highway coach: white, green front cap and swoosh, tinted windows, twin rear axles."""
    reset(); common_mats(); random.seed(66)
    mat('bus_white', (0.93, 0.94, 0.94), rough=0.3, metal=0.1)
    mat('bus_green', (0.1, 0.5, 0.18), rough=0.3, metal=0.1)
    mat('livery_go', tex='livery_go.jpg', tile=-1, rough=0.3)
    mat('dest', tex='dest_go.jpg', tile=-1, emit='tex', emit_s=2.0)
    mat('head', (1, 1, 1), emit=(1, 0.97, 0.9), emit_s=3)
    mat('tail', (0.8, 0.05, 0.05), emit=(1, 0.1, 0.05), emit_s=2)
    mat('amber', (1, 0.6, 0.1), emit=(1, 0.55, 0.1), emit_s=2)
    L, Wd, H = 13.5, 2.6, 3.3
    box(0, 0, 0.45 + H / 2, Wd, L, H, 'bus_white', bevel=0.25)
    box(0, -L / 2 + 0.5, 0.45 + H / 2 + 0.3, Wd + 0.02, 1.2, H - 0.4, 'bus_green', bevel=0.22)
    box(0, 0, 0.45 + H - 0.1, Wd - 0.3, L - 1.0, 0.3, 'bus_green', bevel=0.12)
    for face, x in [('left', -Wd / 2 - 0.012), ('right', Wd / 2 + 0.012)]:
        plane(x, 0.3, 0.45 + H / 2, L - 1.6, H - 0.3, 'livery_go', face)
    plane(0, -L / 2 - 0.012, 2.6, Wd - 0.3, 1.9, 'glass', 'front')
    plane(0, -L / 2 - 0.014, 3.55, Wd - 0.6, 0.3, 'dest', 'front')
    plane(0, L / 2 + 0.012, 2.6, Wd - 0.5, 1.2, 'glass', 'back')
    for x in [-0.95, 0.95]:
        box(x, -L / 2 - 0.02, 1.15, 0.55, 0.05, 0.18, 'head'); box(x, L / 2 + 0.02, 1.2, 0.3, 0.05, 0.4, 'tail')
    for x in [-1.0, -0.5, 0.0, 0.5, 1.0]: box(x * 0.9, -L / 2 + 0.1, 0.45 + H + 0.05, 0.14, 0.06, 0.06, 'amber')
    for x in [-1, 1]:  # big coach mirrors
        box(x * 1.5, -L / 2 - 0.2, 3.2, 0.06, 0.5, 0.06, 'bus_white'); box(x * 1.62, -L / 2 - 0.42, 2.85, 0.12, 0.1, 0.6, 'bus_white', bevel=0.03)
    _wheels([-1.12, 1.12], [-4.3, 3.2, 4.5], r=0.55)
    finish('bus_go')


# ---------------------------------------------------------------- CN Tower
def cn_tower():
    """CN Tower, metres. Y-shaped tapering shaft, main pod with glass bands, SkyPod, antenna, podium."""
    reset(); common_mats(); random.seed(77)
    mat('concrete_t', tex='concrete_wall_003_diff_512.jpg', nor='concrete_wall_003_nor_512.jpg', tile=6.0, rough=0.85)
    mat('pod_white', (0.9, 0.9, 0.88), rough=0.4)
    mat('pod_glass', tex='interior_office.jpg', tile=-1, emit='tex', emit_s=0.8, rough=0.05)
    mat('red', (0.75, 0.06, 0.06), rough=0.4)
    mat('redlight', (1, 0.1, 0.1), emit=(1, 0.1, 0.1), emit_s=5)

    def yshape(r, core):
        pts = []
        for k in range(3):
            a = k * 2 * math.pi / 3 + math.pi / 2
            b0 = a - math.pi / 3; b1 = a + math.pi / 3
            # wing tip (two corners) then the notch towards the core
            pts += [(math.cos(a - 0.09) * r, math.sin(a - 0.09) * r), (math.cos(a + 0.09) * r, math.sin(a + 0.09) * r),
                    (math.cos(b1) * core, math.sin(b1) * core)]
        return pts
    rings = [(0, yshape(32, 13)), (60, yshape(24, 11)), (150, yshape(16, 9.5)), (250, yshape(11.5, 8.6)), (330, yshape(9.5, 8.2))]
    loft(rings, 'concrete_t')
    cyl(0, 0, 330 + 60, 7.0, 120, 'concrete_t', verts=20, r2=5.6)          # upper shaft to SkyPod
    # elevator glass strip on one wing
    plane(0, -31.0, 60, 3.0, 110, 'pod_glass', 'front')
    # main pod
    cyl(0, 0, 334, 20, 6, 'pod_white', verts=40, r2=24)
    cyl(0, 0, 340, 24, 6, 'pod_glass', verts=40)
    cyl(0, 0, 343.5, 24.5, 1.2, 'red', verts=40)
    cyl(0, 0, 348, 23, 8, 'pod_glass', verts=40, r2=21)
    cyl(0, 0, 353, 21, 2.5, 'pod_white', verts=40, r2=17)
    bpy.ops.mesh.primitive_torus_add(major_radius=24.5, minor_radius=2.2, major_segments=40, minor_segments=10, location=(0, 0, 331))
    _add(bpy.context.object, 'pod_white')
    cyl(0, 0, 326, 14, 8, 'pod_white', verts=32, r2=20)
    # SkyPod
    cyl(0, 0, 447, 8.5, 6, 'pod_glass', verts=28); cyl(0, 0, 451, 9, 2, 'pod_white', verts=28)
    cyl(0, 0, 443.5, 6, 2, 'pod_white', verts=28, r2=8.5)
    # antenna mast with red/white bands
    cyl(0, 0, 452 + 50, 3.0, 100, 'pod_white', verts=12, r2=1.2)
    for z in [525, 535, 545]:
        cyl(0, 0, z, 1.8, 4, 'red', verts=12)
    sph(0, 0, 553, 1.2, 'redlight', seg=8)
    for z in [100, 200, 300, 445]:
        for k in range(3):
            a = k * 2 * math.pi / 3 + math.pi / 2; r = {100: 21, 200: 14, 300: 10.3, 445: 8.8}[z]
            sph(math.cos(a) * r, math.sin(a) * r, z, 0.9, 'redlight', seg=6)
    # podium: curved glass base pavilion and plaza
    cyl(0, 0, 0.15, 60, 0.3, 'pavers', verts=48)
    cyl(0, -10, 5, 42, 10, 'pod_glass', verts=40)
    cyl(0, -10, 10.4, 44, 0.8, 'pod_white', verts=40)
    finish('cn_tower')

# ---------------------------------------------------------------- hero truck
def truck_mats():
    mat('paint', (0.55, 0.02, 0.03), rough=0.25, metal=0.35)
    mat('chrome', (0.85, 0.86, 0.88), rough=0.15, metal=1.0)
    mat('rubber', (0.03, 0.03, 0.03), rough=0.95)
    mat('bedliner', (0.06, 0.06, 0.065), rough=0.9)
    mat('tint', (0.03, 0.05, 0.07), rough=0.05, metal=0.5)
    mat('plate', tex='plate_eh2026.jpg', tile=-1, rough=0.5)
    mat('leafdecal', tex='decal_leaf.jpg', tile=-1, rough=0.3, metal=0.3)
    mat('cooler', tex='cooler.jpg', tile=-1, rough=0.6)
    mat('canvas', (0.26, 0.3, 0.14), rough=0.9)
    mat('antler', (0.72, 0.55, 0.34), rough=0.55)
    mat('head', (1, 0.97, 0.85), emit=(1, 0.95, 0.8), emit_s=3)
    mat('tail', (0.8, 0.05, 0.05), emit=(1, 0.08, 0.04), emit_s=2.5)


def truck():
    """The red moose-antler pickup. Wheels are a separate model (truck_wheel) so they can spin."""
    reset(); common_mats(); truck_mats(); random.seed(88)
    # lower body and fenders (front is -Y)
    box(0, 0.05, 0.9, 1.96, 4.9, 0.62, 'paint', bevel=0.12)
    for y in [-1.6, 1.6]:
        for x in [-0.93, 0.93]:
            # flared wheel arch: a rounded lip above the tyre
            for k in range(7):
                a = math.pi * (0.12 + 0.76 * k / 6)
                box(x * 1.03, y + math.cos(a) * 0.66, 0.5 + math.sin(a) * 0.66, 0.26, 0.4, 0.14, 'paint', rx=a + math.pi / 2, bevel=0.03)
    box(0, -1.75, 1.22, 1.9, 1.55, 0.36, 'paint', bevel=0.14)             # hood
    box(0, -2.52, 0.95, 1.7, 0.08, 0.5, 'chrome')                        # grille frame
    for z in [0.82, 0.92, 1.02, 1.12]: box(0, -2.54, z, 1.2, 0.04, 0.03, 'chrome')
    for x in [-0.66, 0.66]:
        cyl(x, -2.53, 1.0, 0.16, 0.06, 'chrome', verts=16, rx=math.pi / 2)
        cyl(x, -2.56, 1.0, 0.12, 0.04, 'head', verts=16, rx=math.pi / 2)
        box(x * 1.25, -2.5, 0.75, 0.16, 0.05, 0.08, 'tail')                   # amber-ish parking light
    box(0, -2.62, 0.62, 2.1, 0.22, 0.2, 'chrome', bevel=0.04)            # front bumper
    # cab
    box(0, -0.35, 1.72, 1.86, 1.6, 0.98, 'paint', bevel=0.16)
    plane(0, -1.16, 1.85, 1.6, 0.6, 'tint', 'front')                     # windshield
    for x, f in [(-0.935, 'left'), (0.935, 'right')]:
        plane(x, -0.45, 1.86, 1.1, 0.55, 'tint', f)
        plane(x * 1.002, 0.2, 1.05, 0.7, 0.7, 'leafdecal', f)             # maple leaf on the door
        box(x * 1.12, -1.05, 1.75, 0.08, 0.22, 0.16, 'chrome')            # mirror
        box(x * 1.06, -1.05, 1.62, 0.12, 0.05, 0.05, 'chrome')
        box(x * 1.02, 0.05, 0.56, 0.12, 2.2, 0.06, 'chrome')              # running board
    plane(0, 0.46, 1.92, 1.4, 0.45, 'tint', 'back')                      # rear window
    # bed
    for x in [-0.92, 0.92]:
        box(x, 1.6, 1.35, 0.12, 1.9, 0.5, 'paint', bevel=0.03)
        box(x, 1.6, 1.62, 0.16, 1.95, 0.05, 'chrome')
    box(0, 2.52, 1.2, 1.96, 0.1, 0.62, 'paint', bevel=0.03)              # tailgate
    box(0, 2.58, 1.22, 1.5, 0.03, 0.4, 'paint', bevel=0.02)              # pressed panel
    box(0, 1.6, 1.12, 1.72, 1.9, 0.06, 'bedliner')
    plane(0, 2.62, 0.82, 0.62, 0.31, 'plate', 'back')
    for x in [-0.86, 0.86]:
        box(x, 2.56, 1.25, 0.2, 0.06, 0.42, 'tail')
        box(x, 2.565, 1.02, 0.2, 0.06, 0.08, 'head')                      # reverse light
    box(0, 2.66, 0.62, 2.1, 0.22, 0.2, 'chrome', bevel=0.04)             # rear bumper
    box(0, 2.8, 0.55, 0.12, 0.2, 0.08, 'dark')                           # hitch
    # cargo: cooler and rolled sleeping bag
    box(-0.35, 1.05, 1.42, 0.75, 0.5, 0.5, 'cooler', bevel=0.04)
    box(-0.35, 1.05, 1.7, 0.78, 0.53, 0.08, 'trim', bevel=0.02)
    cyl(0.35, 1.25, 1.42, 0.27, 0.9, 'canvas', verts=14, ry=math.pi / 2)
    for x in [0.15, 0.55]: cyl(x, 1.25, 1.42, 0.285, 0.05, 'black', verts=14, ry=math.pi / 2)
    # antler roof mounts and palmate moose antlers
    for sx in [-1, 1]:
        box(sx * 0.45, -0.35, 2.24, 0.3, 0.25, 0.12, 'dark')
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.07, depth=0.9, location=(sx * 0.85, -0.35, 2.45), rotation=(0, sx * 1.05, 0))
        _add(bpy.context.object, 'antler')
        palm = sph(sx * 1.5, -0.3, 2.75, 0.5, 'antler', sx=1.35, sy=0.2, sz=0.42, seg=16)
        palm.rotation_euler = (0.1, sx * -0.35, 0)
        for k in range(5):
            t = k / 4.0
            px = sx * (1.05 + t * 1.05); pz = 2.95 + math.sin(t * math.pi) * 0.12 + (t - 0.3) * 0.45 * (1 if t > 0.3 else 0)
            ln = 0.5 + 0.15 * math.sin(t * math.pi)
            bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.11, radius2=0.03, depth=ln, location=(px, -0.3, pz + ln / 2 - 0.05), rotation=(0, sx * (-0.35 + t * 0.9), 0))
            _add(bpy.context.object, 'antler')
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.08, radius2=0.015, depth=0.5, location=(sx * 1.15, -0.62, 2.6), rotation=(-0.9, 0, 0))
        _add(bpy.context.object, 'antler')                                  # brow tine forward
    finish('truck')


def truck_wheel():
    """One off-road wheel, axle along X, centred at the origin (radius 0.5)."""
    reset(); common_mats(); truck_mats()
    cyl(0, 0, 0, 0.5, 0.36, 'rubber', verts=24, ry=math.pi / 2)
    for k in range(18):  # tread blocks
        a = k * 2 * math.pi / 18
        box(0, math.cos(a) * 0.5, math.sin(a) * 0.5, 0.34, 0.09, 0.06, 'rubber', rx=a)
    cyl(0.17, 0, 0, 0.3, 0.04, 'chrome', verts=20, ry=math.pi / 2)
    cyl(0.19, 0, 0, 0.11, 0.04, 'dark', verts=12, ry=math.pi / 2)
    for k in range(6):
        a = k * math.pi / 3
        cyl(0.2, math.cos(a) * 0.19, math.sin(a) * 0.19, 0.025, 0.03, 'dark', verts=6, ry=math.pi / 2)
    finish('truck_wheel')


BUILDERS = {'bldg_victorian': victorian, 'bldg_condo': condo, 'bldg_modern': modern, 'bldg_greystone': greystone,
            'bus_city': bus_city, 'bus_go': bus_go, 'cn_tower': cn_tower, 'truck': truck, 'truck_wheel': truck_wheel}
for nm, fn in BUILDERS.items():
    if ONLY and nm not in ONLY:
        continue
    fn()
