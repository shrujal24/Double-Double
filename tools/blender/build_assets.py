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
    mat('antler', (0.66, 0.52, 0.34), rough=0.6)
    mat('antler_base', (0.38, 0.27, 0.17), rough=0.7)
    mat('head', (1, 0.97, 0.85), emit=(1, 0.95, 0.8), emit_s=3)
    mat('tail', (0.7, 0.01, 0.01), emit=(1, 0.02, 0.02), emit_s=1.6)


def soft(o, level=2):
    """Smooth a bevelled block with a subdivision surface (rounded 1950s sheet metal)."""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    md = o.modifiers.new('ss', 'SUBSURF'); md.levels = level; md.render_levels = level
    bpy.ops.object.modifier_apply(modifier='ss'); bpy.ops.object.shade_smooth()
    return o


def truck():
    """Classic rounded 1950s pickup in red, with moose antlers on a roof bar. Front is -Y.
    Wheels are a separate model (truck_wheel) so they can spin: axles at y = +/-1.6, x = +/-0.98, radius 0.5."""
    reset(); common_mats(); truck_mats(); random.seed(88)
    mat('leather', (0.33, 0.18, 0.08), rough=0.7); mat('rope', (0.55, 0.45, 0.3), rough=0.9)
    mat('cooler_lid', (0.92, 0.92, 0.9), rough=0.4)
    # chassis / rocker panels
    soft(box(0, 0.0, 0.75, 1.7, 4.95, 0.46, 'paint', bevel=0.08), 1)
    # front fenders: long bulbous pontoons flowing back to the cab
    for sx in (-1, 1):
        soft(box(sx * 0.8, -1.55, 0.95, 0.42, 1.9, 0.62, 'paint', bevel=0.18), 1)
        soft(box(sx * 0.85, 1.6, 0.98, 0.36, 1.6, 0.56, 'paint', bevel=0.16), 1)   # rear fender flare
        box(sx * 0.98, 0.1, 0.5, 0.14, 1.2, 0.05, 'chrome', bevel=0.02)           # running board
    # hood and nose
    soft(box(0, -1.6, 1.12, 1.3, 1.7, 0.5, 'paint', bevel=0.2), 1)
    soft(box(0, -2.4, 0.86, 1.42, 0.3, 0.62, 'paint', bevel=0.12), 1)
    box(0, -2.55, 0.86, 1.0, 0.06, 0.38, 'chrome', bevel=0.03)                   # grille
    for z in (0.74, 0.86, 0.98): box(0, -2.585, z, 0.92, 0.03, 0.04, 'dark')
    for sx in (-1, 1):
        cyl(sx * 0.8, -2.38, 1.08, 0.14, 0.14, 'chrome', verts=20, rx=math.pi / 2)
        cyl(sx * 0.8, -2.45, 1.08, 0.11, 0.04, 'head', verts=20, rx=math.pi / 2)
    soft(box(0, -2.62, 0.6, 1.96, 0.2, 0.2, 'chrome', bevel=0.05), 1)          # front bumper
    # cab with rounded roof
    soft(box(0, -0.25, 1.6, 1.66, 1.52, 1.0, 'paint', bevel=0.18), 1)
    soft(box(0, -0.2, 2.12, 1.56, 1.3, 0.42, 'paint', bevel=0.16), 1)
    plane(0, -1.035, 1.85, 1.4, 0.55, 'tint', 'front')
    plane(0, 0.545, 1.88, 1.3, 0.5, 'tint', 'back')
    for sx, f in ((-1, 'left'), (1, 'right')):
        plane(sx * 0.855, -0.3, 1.86, 1.05, 0.5, 'tint', f)
        plane(sx * 0.857, -0.2, 1.35, 0.5, 0.5, 'leafdecal', f)                # maple leaf on the door
        box(sx * 0.96, -0.95, 1.86, 0.06, 0.16, 0.2, 'chrome', bevel=0.02)        # mirror
        rod((sx * 0.8, -0.95, 1.75), (sx * 0.95, -0.95, 1.8), 0.015, 'chrome', verts=6)
    # bed: flush sides, embossed tailgate, round tail lights on the corners
    for sx in (-1, 1):
        soft(box(sx * 0.78, 1.55, 1.2, 0.12, 2.05, 0.62, 'paint', bevel=0.05), 1)
        box(sx * 0.78, 1.55, 1.53, 0.16, 2.05, 0.05, 'chrome')
        cyl(sx * 0.78, 2.6, 1.08, 0.1, 0.1, 'tail', verts=16, rx=math.pi / 2)
        cyl(sx * 0.78, 2.56, 1.08, 0.12, 0.06, 'chrome', verts=16, rx=math.pi / 2)
    box(0, 0.53, 1.2, 1.56, 0.1, 0.62, 'paint')
    box(0, 2.56, 1.18, 1.5, 0.09, 0.6, 'paint', bevel=0.03)                      # tailgate
    box(0, 2.61, 1.2, 1.22, 0.03, 0.38, 'paint', bevel=0.04)                      # pressed panel
    box(0, 1.55, 0.95, 1.46, 2.0, 0.06, 'bedliner')
    plane(0, 2.62, 0.82, 0.52, 0.26, 'plate', 'back')
    soft(box(0, 2.68, 0.6, 1.98, 0.2, 0.2, 'chrome', bevel=0.07), 1)           # rear bumper
    # cargo: red cooler with white lid, green bedroll with leather straps, rope tie-down
    box(0.32, 1.3, 1.22, 0.7, 0.48, 0.48, 'cooler', bevel=0.04)
    box(0.32, 1.3, 1.49, 0.74, 0.52, 0.08, 'cooler_lid', bevel=0.03)
    soft(cyl(-0.32, 1.35, 1.24, 0.3, 0.75, 'canvas', verts=16, ry=math.pi / 2), 1)
    for y in (1.15, 1.55): torus(-0.32, y, 1.24, 0.31, 0.02, 'leather', rx=math.pi / 2)
    rod((-0.75, 2.2, 1.55), (0.75, 1.0, 1.55), 0.012, 'rope', verts=4)
    rod((-0.75, 1.0, 1.55), (0.75, 2.2, 1.55), 0.012, 'rope', verts=4)
    # roof bar for the antlers, strapped down
    rod((-0.95, -0.32, 2.33), (0.95, -0.32, 2.33), 0.045, 'antler_base', verts=10)
    for sx in (-0.35, 0.35): box(sx, -0.32, 2.28, 0.08, 0.3, 0.1, 'leather')
    # antler roof mounts and broad palmate moose antlers (cupped palm, blunt tines along the outer rim)
    import mathutils
    for sx in [-1, 1]:
        pass
        rod((sx * 0.55, -0.32, 2.33), (sx * 0.98, -0.32, 2.6), 0.085, 'antler_base', verts=10)
        tilt = mathutils.Matrix.Rotation(sx * -0.55, 4, 'Y') @ mathutils.Matrix.Rotation(-0.15, 4, 'X')
        c = mathutils.Vector((sx * 1.45, -0.3, 2.78))
        palm = sph(c.x, c.y, c.z, 0.55, 'antler', sx=1.2, sy=0.9, sz=0.3, seg=18)
        palm.rotation_euler = tilt.to_euler()
        for k in range(7):
            th = math.radians(-70 + k * 27)                       # arc around the outer / upper rim
            loc = mathutils.Vector((math.cos(th) * 0.6 * sx, math.sin(th) * 0.45, 0.05))
            tip_dir = mathutils.Vector((math.cos(th) * sx, math.sin(th) * 0.6, 0.6)).normalized()
            p0 = c + (tilt.to_3x3() @ loc)
            ln = 0.28 + 0.12 * math.sin(k / 6 * math.pi)
            p1 = p0 + (tilt.to_3x3() @ tip_dir) * ln
            bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.085, radius2=0.035, depth=ln, location=(p0 + p1) / 2)
            o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (p1 - p0).to_track_quat('Z', 'Y')
            _add(o, 'antler'); sph(p1.x, p1.y, p1.z, 0.036, 'antler', seg=6)
        rod((sx * 1.0, -0.4, 2.7), (sx * 1.15, -0.85, 2.95), 0.06, 'antler', verts=8)          # brow tine forward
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


# ---------------------------------------------------------------- helpers for props
def profile(pts_xz, y0, y1, m):
    """Extrude a closed (x, z) profile along Y from y0 to y1 (jersey barriers, rails)."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in pts_xz]
    b = [bm.verts.new((x, y1, z)) for x, z in pts_xz]
    bm.faces.new(a); bm.faces.new(b[::-1])
    n = len(pts_xz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('prof'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('prof', me); bpy.context.collection.objects.link(o)
    return _add(o, m)


def ico(x, y, z, r, m, sx=1, sy=1, sz=1, sub=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=(x, y, z))
    o = bpy.context.object; o.scale = (sx, sy, sz)
    bpy.ops.object.shade_smooth()
    return _add(o, m)


def torus(x, y, z, R, r, m, rx=0.0, ry=0.0, rz=0.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=18, minor_segments=6, location=(x, y, z), rotation=(rx, ry, rz))
    return _add(bpy.context.object, m)


def rod(p0, p1, r, m, verts=8):
    """Cylinder between two points."""
    import mathutils
    v0, v1 = mathutils.Vector(p0), mathutils.Vector(p1)
    d = v1 - v0
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(v0 + v1) / 2)
    o = bpy.context.object
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return _add(o, m)


def prop_mats():
    mat('orange', (0.95, 0.32, 0.03), rough=0.55)
    mat('reflect', (0.97, 0.97, 0.97), rough=0.2, emit=(0.5, 0.5, 0.5), emit_s=0.4)
    mat('amber', (1, 0.6, 0.1), emit=(1, 0.55, 0.1), emit_s=3)
    mat('red_lit', (1, 0.1, 0.05), emit=(1, 0.08, 0.04), emit_s=3)
    mat('green_lit', (0.1, 1, 0.4), emit=(0.1, 1, 0.45), emit_s=2.5)
    mat('lens_off', (0.08, 0.08, 0.08), rough=0.2)
    mat('yellow', (0.98, 0.78, 0.08), rough=0.5)
    mat('pole', (0.32, 0.34, 0.36), rough=0.45, metal=0.7)
    mat('galv', (0.62, 0.64, 0.66), rough=0.4, metal=0.8)
    mat('rubber', (0.03, 0.03, 0.03), rough=0.9)
    mat('chrome', (0.85, 0.86, 0.88), rough=0.15, metal=1.0)
    mat('hydrant_red', (0.75, 0.05, 0.04), rough=0.4)
    mat('white', (0.93, 0.93, 0.92), rough=0.5)


# ---------------------------------------------------------------- Toronto Flexity-style streetcar
def streetcar(name='streetcar', red=(0.78, 0.04, 0.05), band=(0.02, 0.02, 0.025), dest='dest_504.jpg'):
    """30 m five-module low-floor streetcar: red body, black window band, sloped nose, pantograph."""
    reset(); common_mats(); prop_mats(); random.seed(101)
    mat('tc_red', red, rough=0.3, metal=0.1)
    mat('tc_black', band, rough=0.15, metal=0.3)
    mat('tc_grey', (0.55, 0.57, 0.6), rough=0.5, metal=0.4)
    mat('dest', tex=dest, tile=-1, emit='tex', emit_s=2.0)
    mat('head', (1, 1, 1), emit=(1, 0.97, 0.9), emit_s=3)
    mat('tail', (0.8, 0.05, 0.05), emit=(1, 0.1, 0.05), emit_s=2)
    L, Wd = 30.0, 2.54
    mods = [(-12.3, 5.0), (-6.4, 5.6), (0.0, 6.0), (6.4, 5.6), (12.3, 5.0)]
    for i, (y, ln) in enumerate(mods):
        box(0, y, 0.75, Wd, ln, 1.0, 'tc_red', bevel=0.08)                   # skirt + lower body
        box(0, y, 0.22, Wd - 0.1, ln - 0.2, 0.18, 'tc_black')
        box(0, y, 1.95, Wd - 0.04, ln, 1.4, 'tc_black', bevel=0.05)          # window band
        box(0, y, 3.0, Wd, ln, 0.7, 'tc_red', bevel=0.12)                    # roof edge
        box(0, y, 3.42, Wd - 0.5, ln - 0.6, 0.25, 'tc_grey', bevel=0.06)     # roof equipment
        if name == 'ctrain': box(0, y, 1.12, Wd + 0.02, ln - 0.1, 0.16, 'white')   # C-Train white stripe
        for sx in (-1, 1):  # window mullions + doors
            for k in range(int(ln // 1.6)):
                yy = y - ln / 2 + 0.8 + k * 1.6
                box(sx * (Wd / 2 + 0.005), yy, 1.95, 0.02, 0.09, 1.4, 'tc_red')
            if i in (1, 2, 3):
                box(sx * (Wd / 2 + 0.01), y, 1.55, 0.03, 1.4, 2.3, 'tc_black')
                box(sx * (Wd / 2 + 0.02), y, 1.55, 0.02, 0.05, 2.3, 'tc_grey')
                box(sx * (Wd / 2 + 0.02), y, 2.72, 0.02, 1.5, 0.08, 'tc_grey')
        if i < 4:
            box(0, y + ln / 2 + 0.35, 1.8, Wd - 0.25, 0.7, 2.8, 'tc_black')  # bellows
    # sloped noses at both ends
    for e in (-1, 1):
        y0 = e * (L / 2 - 0.5)
        box(0, y0 + e * 0.6, 0.85, Wd - 0.1, 0.9, 1.2, 'tc_red', bevel=0.3)
        box(0, y0 + e * 0.45, 2.15, Wd - 0.15, 0.6, 1.6, 'tc_black', rx=-e * 0.25, bevel=0.2)
        box(0, y0 + e * 0.3, 3.05, Wd - 0.1, 0.6, 0.55, 'tc_red', bevel=0.2)
        face = 'front' if e < 0 else 'back'
        plane(0, y0 + e * 0.62, 3.05, 1.6, 0.32, 'dest', face)
        for x in (-0.9, 0.9):
            box(x, y0 + e * 1.06, 0.95, 0.35, 0.04, 0.14, 'head' if e < 0 else 'tail')
        box(0, y0 + e * 1.1, 0.5, Wd - 0.4, 0.08, 0.18, 'tc_black')
    # pantograph on the middle module
    box(0, 0, 3.6, 0.9, 1.2, 0.1, 'tc_grey')
    for sx in (-0.3, 0.3):
        rod((sx, -0.4, 3.65), (sx, 0.2, 4.4), 0.03, 'galv')
        rod((sx, 0.2, 4.4), (sx, -0.3, 5.05), 0.025, 'galv')
    box(0, -0.3, 5.1, 1.4, 0.12, 0.05, 'galv')
    for y in (-11, -5, 5, 11):
        box(0, y, 3.62, 1.2, 1.6, 0.18, 'tc_grey', bevel=0.04)               # HVAC pods
    finish(name)


def ctrain():
    """Calgary-style LRT car: red and white with a dark window band."""
    streetcar('ctrain', red=(0.72, 0.05, 0.07), band=(0.05, 0.06, 0.07), dest='dest_ctrain.jpg')


# ---------------------------------------------------------------- construction set
def construction():
    reset(); common_mats(); prop_mats()
    mat('stripes', tex='stripes.jpg', tile=-1, rough=0.3, emit='tex', emit_s=0.25)
    mat('chevron', tex='chevron.jpg', tile=-1, rough=0.3, emit='tex', emit_s=0.3)
    mat('arrowboard', tex='arrowboard.jpg', tile=-1, emit='tex', emit_s=2.5)
    mat('fence_mesh', (0.95, 0.4, 0.05), rough=0.7, alpha=0.55)
    mat('sandbag', (0.25, 0.22, 0.15), rough=0.95)
    mat('asphalt', (0.12, 0.12, 0.13), rough=0.95)
    mat('asphalt_lt', (0.33, 0.33, 0.35), rough=0.95)
    mat('water', (0.2, 0.25, 0.28), rough=0.05, metal=0.2)


def cone():
    construction()
    box(0, 0, 0.02, 0.42, 0.42, 0.04, 'rubber', bevel=0.02)
    cyl(0, 0, 0.36, 0.17, 0.66, 'orange', verts=16, r2=0.035)
    cyl(0, 0, 0.47, 0.13, 0.1, 'reflect', verts=16, r2=0.115)
    cyl(0, 0, 0.30, 0.165, 0.09, 'reflect', verts=16, r2=0.15)
    finish('cone')


def water_barrier():
    construction()
    profile([(-0.3, 0), (0.3, 0), (0.3, 0.12), (0.2, 0.45), (0.2, 0.95), (-0.2, 0.95), (-0.2, 0.45), (-0.3, 0.12)], -0.9, 0.9, 'orange')
    for y in (-0.55, 0.0, 0.55):
        box(0, y, 0.78, 0.42, 0.3, 0.12, 'reflect')
    cyl(0, 0.6, 1.0, 0.08, 0.08, 'white', verts=10)
    for y in (-0.9, 0.9): box(0, y, 0.6, 0.16, 0.08, 0.3, 'orange', bevel=0.03)
    finish('water_barrier')


def jersey():
    construction()
    profile([(-0.3, 0), (0.3, 0), (0.3, 0.08), (0.2, 0.33), (0.08, 0.82), (-0.08, 0.82), (-0.2, 0.33), (-0.3, 0.08)], -1.9, 1.9, 'concrete')
    for y in (-1.6, 1.6):
        box(0.09, y, 0.6, 0.02, 0.25, 0.08, 'reflect'); box(-0.09, y, 0.6, 0.02, 0.25, 0.08, 'reflect')
    finish('jersey')


def chevron_sign():
    construction()
    for x in (-0.45, 0.45):
        box(x, 0, 0.75, 0.06, 0.06, 1.5, 'galv'); box(x, 0, 0.06, 0.12, 0.7, 0.06, 'galv')
        sph(x, 0.32, 0.1, 0.16, 'sandbag', sx=1.2, sy=1.6, sz=0.6, seg=8); sph(x, -0.32, 0.1, 0.16, 'sandbag', sx=1.2, sy=1.6, sz=0.6, seg=8)
    box(0, 0, 1.15, 1.2, 0.03, 1.2, 'galv')
    plane(0, -0.017, 1.15, 1.18, 1.18, 'chevron', 'front'); plane(0, 0.017, 1.15, 1.18, 1.18, 'chevron', 'back')
    finish('chevron_sign')


def barricade():
    construction()
    for x in (-0.9, 0.9):
        for e in (-1, 1): rod((x, e * 0.35, 0.0), (x, 0, 1.15), 0.035, 'white')
    for z in (0.55, 0.95):
        box(0, 0, z, 2.1, 0.04, 0.2, 'white')
        plane(0, -0.022, z, 2.08, 0.19, 'stripes', 'front'); plane(0, 0.022, z, 2.08, 0.19, 'stripes', 'back')
    box(-0.7, 0, 1.12, 0.1, 0.1, 0.18, 'black')
    cyl(-0.7, 0, 1.3, 0.11, 0.16, 'amber', verts=14, rx=math.pi / 2)
    finish('barricade')


def arrow_board():
    """Flashing-arrow trailer: chassis, two wheels, tongue, mast, LED board facing approaching cars (+Y)."""
    construction()
    box(0, 0, 0.62, 1.4, 2.2, 0.25, 'orange', bevel=0.04)
    box(0, 0, 0.9, 1.2, 1.6, 0.35, 'orange', bevel=0.06)
    for x in (-0.82, 0.82):
        cyl(x, 0.1, 0.38, 0.38, 0.22, 'rubber', verts=16, ry=math.pi / 2); cyl(x * 1.02, 0.1, 0.38, 0.2, 0.04, 'galv', verts=12, ry=math.pi / 2)
        box(x * 0.92, 0.1, 0.8, 0.3, 0.9, 0.06, 'orange')
    rod((-0.5, -1.1, 0.55), (0, -2.1, 0.5), 0.05, 'galv'); rod((0.5, -1.1, 0.55), (0, -2.1, 0.5), 0.05, 'galv')
    box(0, -2.15, 0.45, 0.14, 0.2, 0.25, 'galv'); box(0, -1.9, 0.25, 0.06, 0.06, 0.5, 'galv')
    box(0, 0.5, 2.0, 0.16, 0.16, 2.2, 'galv')
    box(0, 0.62, 2.9, 2.5, 0.16, 1.3, 'black', bevel=0.03)
    plane(0, 0.705, 2.9, 2.36, 1.18, 'arrowboard', 'back')
    plane(0, 0.535, 2.9, 2.36, 1.18, 'arrowboard', 'front')
    box(0, 0.35, 1.25, 0.8, 0.6, 0.2, 'black')                          # battery box + solar panel
    box(0, 0.6, 3.7, 1.2, 0.8, 0.04, 'dark', rx=0.5)
    finish('arrow_board')


def fence():
    construction()
    for x in (-1.6, 1.6):
        box(x, 0, 0.1, 0.25, 0.65, 0.2, 'concrete', bevel=0.03)
        cyl(x, 0, 1.1, 0.025, 1.9, 'galv', verts=8)
    for z in (0.18, 2.03): box(0, 0, z, 3.2, 0.05, 0.05, 'galv')
    box(0, 0, 1.1, 3.1, 0.015, 1.8, 'fence_mesh')
    box(0, -0.012, 1.45, 3.0, 0.01, 0.45, 'reflect')
    finish('fence')



def bollard():
    """Flexible white lane-separation post with reflective bands."""
    construction()
    cyl(0, 0, 0.03, 0.14, 0.06, 'rubber', verts=12)
    cyl(0, 0, 0.5, 0.055, 0.9, 'white', verts=12)
    for z in (0.78, 0.66): cyl(0, 0, z, 0.058, 0.06, 'reflect' if z > 0.7 else 'orange', verts=12)
    sph(0, 0, 0.95, 0.055, 'white', seg=10)
    finish('bollard')


def pothole():
    """Broken asphalt hole, ~2 m across: dark puddled bowl with cracked chunks around it."""
    construction(); random.seed(5)
    cyl(0, 0, 0.0, 0.95, 0.02, 'asphalt', verts=14)
    cyl(0, 0, 0.012, 0.55, 0.01, 'water', verts=12)
    for k in range(14):
        a = k / 14 * 2 * math.pi + random.random() * 0.2
        rr = 0.95 + random.random() * 0.18
        box(math.cos(a) * rr, math.sin(a) * rr, 0.03, 0.22 + random.random() * 0.2, 0.16 + random.random() * 0.12, 0.05, 'asphalt_lt', rz=a + random.random())
    finish('pothole')


# ---------------------------------------------------------------- street furniture
def street_light():
    """Toronto-style davit street light: tapered pole, curved arm reaching toward -Y (the road)."""
    reset(); common_mats(); prop_mats()
    mat('lamp_glow', (1, 0.95, 0.85), emit=(1, 0.9, 0.75), emit_s=5)
    cyl(0, 0, 0.3, 0.2, 0.6, 'concrete', verts=12)
    cyl(0, 0, 4.6, 0.13, 8.2, 'pole', verts=12, r2=0.07)
    pts = [(0, 0, 8.6)] + [(0, -math.sin(t) * 1.8, 8.6 + (1 - math.cos(t)) * -0.0 + math.sin(t * 2) * 0.25) for t in [0.4, 0.8, 1.2, 1.5707]]
    prev = (0, 0, 8.3)
    for p in pts: rod(prev, p, 0.055, 'pole'); prev = p
    box(0, -2.1, 8.58, 0.4, 0.85, 0.16, 'pole', bevel=0.06)
    box(0, -2.12, 8.48, 0.32, 0.7, 0.03, 'lamp_glow')
    box(0, 0.14, 3.0, 0.05, 0.02, 0.5, 'galv')                              # banner bracket
    finish('street_light')


def signal_mast():
    """Signal pole with a mast arm along +X, three signal heads with yellow backplates, street blade."""
    reset(); common_mats(); prop_mats()
    mat('blade', tex='street_blade.jpg', tile=-1, rough=0.4)
    cyl(0, 0, 3.4, 0.16, 6.8, 'pole', verts=12, r2=0.12)
    cyl(0, 0, 0.25, 0.28, 0.5, 'concrete', verts=12)
    rod((0, 0, 6.3), (7.0, 0, 6.5), 0.08, 'pole'); rod((0, 0, 5.2), (2.2, 0, 6.35), 0.05, 'pole')
    for i, x in enumerate((3.0, 5.0, 6.7)):
        box(x, 0, 5.75, 0.6, 0.04, 1.55, 'yellow')
        box(x, -0.12, 5.75, 0.38, 0.22, 1.2, 'black', bevel=0.04)
        for k, (z, m) in enumerate(((6.12, 'lens_off'), (5.75, 'lens_off'), (5.38, 'green_lit'))):
            cyl(x, -0.24, z, 0.13, 0.03, m, verts=14, rx=math.pi / 2)
            box(x, -0.32, z + 0.13, 0.3, 0.16, 0.03, 'black', rx=-0.3)
        box(x, 0, 6.42, 0.04, 0.04, 0.2, 'pole')
    box(1.6, 0, 6.85, 1.6, 0.03, 0.3, 'blade')
    plane(1.6, -0.016, 6.85, 1.58, 0.29, 'blade', 'front'); plane(1.6, 0.016, 6.85, 1.58, 0.29, 'blade', 'back')
    box(0.22, -0.05, 1.15, 0.1, 0.12, 0.18, 'yellow'); cyl(0.22, -0.12, 1.15, 0.035, 0.02, 'chrome', rx=math.pi / 2)
    finish('signal_mast')


def ped_signal():
    reset(); common_mats(); prop_mats()
    mat('ped', tex='ped_signal.jpg', tile=-1, emit='tex', emit_s=1.5)
    cyl(0, 0, 1.6, 0.07, 3.2, 'pole', verts=10)
    box(0, -0.12, 2.75, 0.55, 0.26, 0.42, 'black', bevel=0.03)
    plane(0, -0.255, 2.75, 0.5, 0.25, 'ped', 'front')
    box(0, -0.27, 2.9, 0.55, 0.12, 0.03, 'black', rx=-0.2)
    box(0, -0.08, 1.1, 0.13, 0.08, 0.2, 'yellow'); cyl(0, -0.13, 1.12, 0.035, 0.02, 'chrome', rx=math.pi / 2)
    finish('ped_signal')


def bench():
    reset(); common_mats(); prop_mats()
    for x in (-0.75, 0.75):
        box(x, 0, 0.22, 0.06, 0.55, 0.06, 'dark'); box(x, 0.2, 0.22, 0.06, 0.06, 0.44, 'dark'); box(x, -0.2, 0.22, 0.06, 0.06, 0.44, 'dark')
        box(x, 0.24, 0.65, 0.06, 0.06, 0.5, 'dark', rx=-0.2)
        box(x, -0.02, 0.62, 0.06, 0.5, 0.05, 'dark')
    for k in range(4): box(0, -0.22 + k * 0.13, 0.46, 1.8, 0.1, 0.04, 'wood', bevel=0.01)
    for k in range(3): box(0, 0.25 + k * 0.025, 0.62 + k * 0.13, 1.8, 0.04, 0.1, 'wood', rx=-0.2, bevel=0.01)
    finish('bench')


def recycle_bin():
    reset(); common_mats(); prop_mats()
    mat('binface', tex='bin_front.jpg', tile=-1, rough=0.4)
    mat('bin_grey', (0.29, 0.31, 0.34), rough=0.4, metal=0.4)
    box(0, 0, 0.55, 1.3, 0.55, 1.1, 'bin_grey', bevel=0.04)
    box(0, 0, 1.15, 1.36, 0.6, 0.12, 'bin_grey', bevel=0.05)
    plane(0, -0.282, 0.62, 1.24, 0.62, 'binface', 'front'); plane(0, 0.282, 0.62, 1.24, 0.62, 'binface', 'back')
    box(0, 0, 0.03, 1.2, 0.5, 0.06, 'dark')
    finish('recycle_bin')


def hydrant():
    reset(); common_mats(); prop_mats()
    cyl(0, 0, 0.05, 0.2, 0.1, 'hydrant_red', verts=14)
    cyl(0, 0, 0.42, 0.14, 0.64, 'hydrant_red', verts=14)
    cyl(0, 0, 0.76, 0.17, 0.06, 'hydrant_red', verts=14)
    sph(0, 0, 0.8, 0.14, 'chrome', sz=0.8, seg=12); cyl(0, 0, 0.95, 0.04, 0.08, 'chrome', verts=6)
    for a in (0, math.pi / 2, -math.pi / 2):
        x, y = math.sin(a) * 0.15, -math.cos(a) * 0.15
        cyl(x, y, 0.55, 0.07 if a == 0 else 0.055, 0.12, 'chrome', verts=12, rx=math.pi / 2, rz=a)
    finish('hydrant')


def bike_rack():
    """Toronto post-and-ring bike stand."""
    reset(); common_mats(); prop_mats()
    cyl(0, 0, 0.5, 0.045, 1.0, 'black', verts=10)
    torus(0, 0, 0.72, 0.26, 0.025, 'black', rx=math.pi / 2, rz=math.pi / 2)
    finish('bike_rack')


def parking_sign():
    reset(); common_mats(); prop_mats()
    mat('psign', tex='parking_sign.jpg', tile=-1, rough=0.4)
    box(0, 0, 1.25, 0.06, 0.06, 2.5, 'galv')
    box(0, 0.04, 2.1, 0.4, 0.02, 0.6, 'white')
    plane(0, 0.029, 2.1, 0.4, 0.6, 'psign', 'front'); plane(0, 0.051, 2.1, 0.4, 0.6, 'psign', 'back')
    finish('parking_sign')


# ---------------------------------------------------------------- wildlife
def goose():
    """Canada goose standing, ~1 m long, beak toward -Y."""
    reset(); common_mats(); prop_mats()
    mat('g_brown', (0.36, 0.28, 0.2), rough=0.8); mat('g_light', (0.75, 0.7, 0.62), rough=0.8)
    mat('g_black', (0.03, 0.03, 0.03), rough=0.6); mat('g_white', (0.95, 0.95, 0.93), rough=0.7)
    ico(0, 0.05, 0.5, 0.25, 'g_brown', sx=0.95, sy=1.7, sz=0.85)
    ico(0, -0.15, 0.45, 0.2, 'g_light', sx=0.9, sy=1.2, sz=0.8)
    ico(0, 0.42, 0.55, 0.12, 'g_black', sx=0.9, sy=1.3, sz=0.6)
    ico(0, 0.36, 0.43, 0.1, 'g_white', sx=1.2, sy=1.0, sz=0.5)
    for sx in (-1, 1): ico(sx * 0.2, 0.08, 0.56, 0.12, 'g_brown', sx=0.4, sy=2.0, sz=0.7)
    prev = (0, -0.3, 0.62)
    for k, p in enumerate([(0, -0.36, 0.78), (0, -0.38, 0.95), (0, -0.36, 1.1)]):
        rod(prev, p, 0.055 - k * 0.006, 'g_black'); prev = p
    ico(0, -0.4, 1.15, 0.085, 'g_black', sy=1.4)
    for sx in (-1, 1): ico(sx * 0.055, -0.38, 1.12, 0.05, 'g_white', sx=0.4, sy=1.2, sz=1.0)
    cyl(0, -0.55, 1.14, 0.03, 0.12, 'g_black', verts=8, rx=math.pi / 2, r2=0.012)
    for sx in (-0.08, 0.08):
        rod((sx, 0.05, 0.3), (sx, 0.02, 0.03), 0.02, 'g_black')
        box(sx, -0.03, 0.01, 0.09, 0.12, 0.015, 'g_black')
    finish('goose')


def _raccoon_body(sit=False):
    mat('r_grey', (0.42, 0.4, 0.38), rough=0.9); mat('r_light', (0.72, 0.7, 0.66), rough=0.9)
    mat('r_black', (0.05, 0.05, 0.05), rough=0.7); mat('r_eye', (0.02, 0.02, 0.02), rough=0.1)
    if sit:
        ico(0, 0.05, 0.38, 0.26, 'r_grey', sx=1.0, sy=0.9, sz=1.25)
        ico(0, -0.1, 0.35, 0.18, 'r_light', sx=0.9, sy=0.6, sz=1.1)
        hy, hz = -0.05, 0.78
    else:
        ico(0, 0.05, 0.36, 0.24, 'r_grey', sx=0.9, sy=1.6, sz=0.8)
        hy, hz = -0.36, 0.45
    ico(0, hy, hz, 0.16, 'r_grey', sx=1.15, sy=1.0, sz=0.9)
    ico(0, hy - 0.06, hz + 0.01, 0.13, 'r_light', sx=1.1, sy=0.6, sz=0.6)
    box(0, hy - 0.13, hz + 0.03, 0.3, 0.06, 0.07, 'r_black', bevel=0.02)       # bandit mask
    for sx in (-1, 1):
        ico(sx * 0.07, hy - 0.165, hz + 0.04, 0.025, 'r_eye')
        cyl(sx * 0.11, hy + 0.02, hz + 0.15, 0.06, 0.1, 'r_grey', verts=6, r2=0.01)
    cyl(0, hy - 0.2, hz - 0.03, 0.06, 0.14, 'r_light', verts=8, rx=math.pi / 2, r2=0.03)
    ico(0, hy - 0.28, hz - 0.03, 0.025, 'r_black')
    # ringed tail
    ty, tz = (0.32, 0.2) if sit else (0.42, 0.3)
    for k in range(6):
        cyl(0, ty + k * 0.075, tz + k * 0.02, 0.085 - k * 0.006, 0.075, 'r_black' if k % 2 else 'r_grey', verts=10, rx=math.pi / 2 - 0.25)
    return hy, hz


def raccoon():
    reset(); common_mats(); prop_mats()
    _raccoon_body(False)
    for sx in (-0.13, 0.13):
        for y in (-0.2, 0.25): rod((sx, y, 0.3), (sx, y, 0.02), 0.045, 'r_black')
    finish('raccoon')


def raccoon_pizza():
    """Raccoon sitting up, holding a slice of pizza."""
    reset(); common_mats(); prop_mats()
    mat('pizza', tex='pizza.jpg', tile=-1, rough=0.6); mat('crust', (0.72, 0.45, 0.17), rough=0.8)
    hy, hz = _raccoon_body(True)
    for sx in (-0.15, 0.15):
        rod((sx, 0.0, 0.1), (sx, -0.12, 0.02), 0.06, 'r_black')
        rod((sx * 1.2, -0.05, 0.55), (sx * 0.5, -0.28, 0.55), 0.04, 'r_grey')
    prism([(-0.16, -0.28), (0.16, -0.28), (0.0, -0.6)], 0.56, 0.58, 'pizza')
    box(0, -0.28, 0.58, 0.34, 0.05, 0.04, 'crust', bevel=0.015)
    finish('raccoon_pizza')


# ---------------------------------------------------------------- trees and planting
def leaf_mat(name, tex, tint=(1, 1, 1)):
    """Alpha-clipped, double-sided leaf-card material (exported as glTF MASK)."""
    m = mat(name, tint, tex=tex, tile=-1, rough=0.8)
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]
    nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    m.blend_method = 'CLIP'; m.alpha_threshold = 0.5; m.use_backface_culling = False
    return m


def card(x, y, z, size, m):
    """Three crossed leaf cards around a point (looks like a full leaf clump from every side)."""
    for k in range(3):
        bpy.ops.mesh.primitive_plane_add(size=size, location=(x, y, z),
                                         rotation=(math.pi / 2 + random.uniform(-0.4, 0.4), random.uniform(-0.3, 0.3), k * math.pi / 3 + random.random()))
        o = bpy.context.object; _add(o, m); o['decal'] = True
    bpy.ops.mesh.primitive_plane_add(size=size * 0.9, location=(x, y, z + 0.1), rotation=(random.uniform(-0.3, 0.3), 0, random.random() * 6))
    o = bpy.context.object; _add(o, m); o['decal'] = True


def _tree(name, leaves=None, inner=(0.1, 0.25, 0.08), bare=False, snow=False, trunk='bark', seed=1, h=4.2, spread=1.0, clumps=34):
    reset(); common_mats(); prop_mats(); random.seed(seed)
    mat('bark', (0.24, 0.18, 0.13), tex='synthetic_wood_diff_512.jpg', tile=0.6, rough=0.95)
    mat('bark_dark', (0.17, 0.11, 0.1), rough=0.9)
    mat('snow', (0.95, 0.97, 1.0), rough=0.6)
    mat('inner', inner, rough=0.95)
    if leaves: leaf_mat('leafcard', leaves)
    cyl(0, 0, h * 0.35, 0.2, h * 0.7, trunk, verts=10, r2=0.12)
    tips = []
    for k in range(6):
        a = k / 6 * 2 * math.pi + random.random() * 0.5
        z0 = h * (0.5 + random.random() * 0.2)
        p1 = (math.cos(a) * 1.6 * spread, math.sin(a) * 1.6 * spread, z0 + 1.1 + random.random() * 0.9)
        rod((0, 0, z0 - 0.4), p1, 0.08, trunk, verts=6); tips.append(p1)
        for j in range(3 if bare else 2):
            b = a + (j - 1) * 0.7
            p2 = (p1[0] + math.cos(b) * 0.9 * spread, p1[1] + math.sin(b) * 0.9 * spread, p1[2] + 0.5 + random.random() * 0.6)
            rod(p1, p2, 0.035, trunk, verts=5); tips.append(p2)
            if snow and bare: box((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2 + 0.04, 0.12, 0.12, 0.05, 'snow', rz=b)
    rod((0, 0, h * 0.6), (0, 0, h + 1.4), 0.09, trunk, verts=6); tips.append((0, 0, h + 1.4))
    if leaves:
        for k in range(clumps):
            t = random.choice(tips)
            card(t[0] * 0.85 + random.uniform(-0.9, 0.9), t[1] * 0.85 + random.uniform(-0.9, 0.9), t[2] + random.uniform(-0.7, 0.8),
                 1.7 + random.random() * 0.8, 'leafcard')
    finish(name)


def trees():
    _tree('tree_summer', 'leaves_summer.png', inner=(0.04, 0.12, 0.03), seed=3)
    _tree('tree_fall', 'leaves_fall.png', inner=(0.28, 0.07, 0.02), seed=4)
    _tree('tree_winter', bare=True, snow=True, seed=5)
    _tree('tree_cherry', 'leaves_cherry.png', inner=(0.75, 0.42, 0.52), trunk='bark_dark', seed=6, h=3.4, spread=1.2)


def bush():
    reset(); common_mats(); prop_mats(); random.seed(9)
    mat('b1', (0.15, 0.38, 0.12), rough=0.9); mat('b2', (0.2, 0.46, 0.15), rough=0.9)
    for k in range(9):
        ico(random.uniform(-0.6, 0.6), random.uniform(-0.4, 0.4), 0.35 + random.random() * 0.3, 0.42 + random.random() * 0.2, random.choice(['b1', 'b2']))
    finish('bush')



def flower_basket():
    """Hanging flower basket for lamp posts: pot, trailing greenery and red/pink geraniums. Hangs from z=0.6."""
    reset(); common_mats(); prop_mats(); random.seed(21)
    mat('pot', (0.08, 0.1, 0.08), rough=0.6); mat('fl_pink', (0.95, 0.35, 0.55), rough=0.8)
    for a in (0, 2.1, 4.2): rod((0, 0, 0.6), (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.0), 0.008, 'black', verts=4)
    sph(0, 0, -0.08, 0.32, 'pot', sz=0.6, seg=12)
    for k in range(14):
        a = random.random() * 6.28; rr = random.uniform(0.15, 0.38)
        ico(math.cos(a) * rr, math.sin(a) * rr, random.uniform(-0.25, 0.1), 0.16, 'leaf', sz=1.3)
    for k in range(22):
        a = random.random() * 6.28; rr = random.uniform(0.1, 0.42)
        ico(math.cos(a) * rr, math.sin(a) * rr, random.uniform(-0.35, 0.12), 0.07, random.choice(['flower_r', 'flower_r', 'fl_pink', 'flower_w']), sub=1)
    finish('flower_basket')



def _bicycle(name, frame_col, bixi=False):
    reset(); common_mats(); prop_mats()
    mat('frame', frame_col, rough=0.3, metal=0.4)
    for y in (-0.52, 0.52):
        torus(0, y, 0.34, 0.33, 0.022, 'rubber', ry=math.pi / 2)
        torus(0, y, 0.34, 0.3, 0.01, 'galv', ry=math.pi / 2)
        for k in range(8):
            a = k * math.pi / 8
            rod((0, y - math.cos(a) * 0.3, 0.34 - math.sin(a) * 0.3), (0, y + math.cos(a) * 0.3, 0.34 + math.sin(a) * 0.3), 0.004, 'galv', verts=4)
        cyl(0, y, 0.34, 0.035, 0.08, 'galv', verts=8, ry=math.pi / 2)
    bb = (0, 0.02, 0.36); seat = (0, 0.18, 0.88); head = (0, -0.38, 0.86)
    rod(bb, seat, 0.022, 'frame'); rod(bb, head, 0.026, 'frame'); rod(seat if not bixi else (0, 0.1, 0.62), head, 0.022, 'frame')
    rod(bb, (0, 0.52, 0.34), 0.014, 'frame'); rod(seat, (0, 0.52, 0.34), 0.012, 'frame')
    rod(head, (0, -0.52, 0.34), 0.018, 'frame'); rod(head, (0, -0.4, 1.02), 0.02, 'galv')
    rod((-0.28, -0.42, 1.02), (0.28, -0.42, 1.02), 0.016, 'black')
    box(0, 0.16, 0.92, 0.12, 0.26, 0.05, 'black', bevel=0.02)
    rod(seat, (0, 0.17, 0.92), 0.012, 'galv')
    cyl(0, 0.02, 0.36, 0.09, 0.02, 'galv', verts=12, ry=math.pi / 2)
    for sx in (-1, 1): rod((sx * 0.06, 0.02, 0.36), (sx * 0.06, -0.05 if sx < 0 else 0.09, 0.2 if sx < 0 else 0.52), 0.01, 'black', verts=4)
    if bixi:
        box(0, -0.62, 0.95, 0.4, 0.3, 0.22, 'frame', bevel=0.03)
        for y in (-0.52, 0.52): box(0, y, 0.6, 0.1, 0.5, 0.03, 'frame', rx=0.3 if y > 0 else -0.3)
    finish(name)


def bicycles():
    _bicycle('bicycle', (0.05, 0.45, 0.42))
    _bicycle('bixi', (0.75, 0.05, 0.08), bixi=True)


def _pine(name, snow=False):
    reset(); common_mats(); prop_mats(); random.seed(31 if snow else 30)
    mat('bark', (0.24, 0.17, 0.12), rough=0.95); mat('snow', (0.95, 0.97, 1.0), rough=0.6)
    mat('inner', (0.02, 0.07, 0.04), rough=0.95)
    leaf_mat('needles', 'leaves_pine.png')
    cyl(0, 0, 2.5, 0.2, 5.0, 'bark', verts=8, r2=0.06)
    cyl(0, 0, 3.3, 1.25, 5.4, 'inner', verts=10, r2=0.1)
    for tier in range(8):
        z = 1.1 + tier * 0.68; rad = 1.9 * (1 - tier / 8.5)
        n = max(3, int(7 * rad / 1.9) + 1)
        for k in range(n):
            a = k / n * 2 * math.pi + tier * 0.6
            x, y = math.cos(a) * rad * 0.8, math.sin(a) * rad * 0.8
            card(x, y, z, 0.9 + rad * 0.55, 'needles')
            if snow and k % 2 == 0: sph(x, y, z + 0.32, 0.38 * (0.5 + rad / 2), 'snow', sz=0.3, seg=8)
    if snow: cyl(0, 0, 6.6, 0.35, 0.8, 'snow', verts=8, r2=0.05)
    finish(name)


def pines():
    _pine('pine'); _pine('pine_snow', snow=True)



def _lantern(name, banner):
    """Heritage lantern street light: fluted black pole, ornate lantern head, banner arms facing traffic."""
    reset(); common_mats(); prop_mats()
    mat('iron', (0.03, 0.035, 0.04), rough=0.4, metal=0.6)
    mat('lantern_glass', (1, 0.9, 0.7), emit=(1, 0.82, 0.55), emit_s=4)
    mat('banner', tex=banner, tile=-1, rough=0.7)
    cyl(0, 0, 0.35, 0.22, 0.7, 'iron', verts=12, r2=0.15)
    cyl(0, 0, 0.75, 0.17, 0.1, 'iron', verts=12)
    cyl(0, 0, 2.7, 0.1, 4.0, 'iron', verts=10, r2=0.07)
    for z in (1.0, 4.6): torus(0, 0, z, 0.1, 0.025, 'iron')
    # lantern head
    cyl(0, 0, 4.85, 0.12, 0.3, 'iron', verts=10, r2=0.2)
    cyl(0, 0, 5.25, 0.2, 0.5, 'lantern_glass', verts=8, r2=0.27)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        rod((math.cos(a) * 0.2, math.sin(a) * 0.2, 5.0), (math.cos(a) * 0.27, math.sin(a) * 0.27, 5.5), 0.015, 'iron', verts=4)
    cyl(0, 0, 5.6, 0.34, 0.22, 'iron', verts=8, r2=0.06)
    sph(0, 0, 5.78, 0.06, 'iron', seg=8)
    # banner arms toward the road (-Y) and the banner, its faces along the street (+/-X)
    for z in (2.2, 3.7): rod((0, 0, z), (0, -0.75, z), 0.02, 'iron', verts=6); sph(0, -0.77, z, 0.035, 'iron', seg=6)
    plane(-0.006, -0.42, 2.95, 0.62, 1.42, 'banner', 'left'); plane(0.006, -0.42, 2.95, 0.62, 1.42, 'banner', 'right')
    finish(name)


def lanterns():
    _lantern('lantern_maple', 'banner_maple.jpg')
    _lantern('lantern_van', 'banner_van.jpg')



def twist_towers():
    """Two curvy 'Marilyn'-style condo towers: elliptical white balcony slabs twisting floor by floor."""
    reset(); common_mats(); prop_mats()
    mat('slab', (0.93, 0.93, 0.9), rough=0.5)
    mat('tower_glass', (0.25, 0.42, 0.55), rough=0.08, metal=0.6)
    for (ox, oy, floors, ph) in ((-22, 0, 50, 0.0), (22, 12, 56, 1.2)):
        H = floors * 3.0
        cyl(ox, oy, H / 2, 10.5, H, 'tower_glass', verts=24)
        for f in range(floors):
            z = 1.5 + f * 3.0
            tw = ph + 0.9 * math.sin(f / floors * math.pi * 1.6)
            o = cyl(ox, oy, z, 1.0, 0.35, 'slab', verts=24)
            o.scale = (14.5, 10.5, 1); o.rotation_euler = (0, 0, tw)
            if f % 2 == 0:
                o = cyl(ox, oy, z + 1.5, 1.0, 0.12, 'slab', verts=20); o.scale = (11.2, 11.2, 1)
    box(0, 6, 3, 70, 40, 6, 'concrete')
    finish('twist_towers')


def mall():
    """Big suburban mall frontage: stone block, curved glass rotunda entrance with lit atrium, canopy, sign."""
    reset(); common_mats(); prop_mats()
    mat('mall_stone', (0.82, 0.78, 0.72), tex='white_sandstone_blocks_02_diff_512.jpg', nor='white_sandstone_blocks_02_nor_512.jpg', tile=4.0, rough=0.8)
    mat('mall_sign', tex='mall_sign.jpg', tile=-1, emit='tex', emit_s=1.2)
    mat('atrium', tex='interior_shop.jpg', tile=-1, emit='tex', emit_s=1.4, rough=0.1)
    mat('alu', (0.75, 0.77, 0.8), rough=0.3, metal=0.9)
    box(-25, 10, 9, 70, 30, 18, 'mall_stone')
    box(-25, 10, 18.4, 71, 31, 0.8, 'alu')
    for k in range(10): plane(-56 + k * 7, -5.02, 3, 5.6, 4.6, 'lit_shop', 'front')     # shop windows
    plane(-45, -5.03, 13, 24, 4.5, 'mall_sign', 'front')
    # glass rotunda
    cyl(18, 0, 10, 14, 20, 'atrium', verts=32)
    cyl(18, 0, 10, 14.2, 20, 'rail_glass', verts=32)
    for k in range(16):
        a = k / 16 * 2 * math.pi; cyl(18 + math.cos(a) * 14.25, math.sin(a) * 14.25, 10, 0.12, 20, 'alu', verts=6)
    for z in (5, 10, 15): torus(18, 0, z, 14.25, 0.1, 'alu')
    cyl(18, 0, 20.6, 16.5, 1.2, 'alu', verts=32)
    cyl(18, 0, 21.8, 10, 1.2, 'alu', verts=32)
    finish('mall')


def planter_box():
    """Concrete street planter with grasses and flowers."""
    reset(); common_mats(); prop_mats(); random.seed(12)
    mat('grass', (0.35, 0.55, 0.2), rough=0.9)
    box(0, 0, 0.3, 1.8, 0.9, 0.6, 'concrete', bevel=0.05)
    box(0, 0, 0.58, 1.65, 0.75, 0.04, 'soil')
    for k in range(26):
        x, y = random.uniform(-0.75, 0.75), random.uniform(-0.3, 0.3)
        cyl(x, y, 0.8, 0.05, 0.45, 'grass', verts=4, r2=0.005, rx=random.uniform(-0.3, 0.3), ry=random.uniform(-0.3, 0.3))
        if random.random() < 0.45: sph(x, y, 1.0, 0.07, random.choice(['flower_r', 'flower_w', 'awning_yellow' if False else 'flower_r']), seg=6)
    finish('planter_box')



BUILDERS = {'bldg_victorian': victorian, 'bldg_condo': condo, 'bldg_modern': modern, 'bldg_greystone': greystone,
            'bus_city': bus_city, 'bus_go': bus_go, 'cn_tower': cn_tower, 'truck': truck, 'truck_wheel': truck_wheel,
            'streetcar': streetcar, 'ctrain': ctrain, 'cone': cone, 'water_barrier': water_barrier, 'jersey': jersey, 'chevron_sign': chevron_sign,
            'barricade': barricade, 'arrow_board': arrow_board, 'fence': fence, 'pothole': pothole, 'bollard': bollard,
            'street_light': street_light, 'signal_mast': signal_mast, 'ped_signal': ped_signal, 'bench': bench,
            'recycle_bin': recycle_bin, 'hydrant': hydrant, 'bike_rack': bike_rack, 'parking_sign': parking_sign,
            'goose': goose, 'raccoon': raccoon, 'raccoon_pizza': raccoon_pizza, 'trees': trees, 'bush': bush, 'planter_box': planter_box, 'flower_basket': flower_basket, 'bicycles': bicycles, 'pines': pines, 'lanterns': lanterns, 'twist_towers': twist_towers, 'mall': mall}
for nm, fn in BUILDERS.items():
    if ONLY and nm not in ONLY:
        continue
    fn()
