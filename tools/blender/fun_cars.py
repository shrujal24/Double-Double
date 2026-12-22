# Two cars from "Generic passenger car pack" by Comrade1280 (CC BY 4.0), for the roadside jokes:
#   pony.glb      the coupe with racing stripes      open_car.glb   the same car as an open-top cruiser
# blender -b -P fun_cars.py -- <cars.glb> <game folder>
import bpy, bmesh, math, sys, os
from mathutils import Matrix, Vector
src, game = sys.argv[-2:]
def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); bpy.context.view_layer.update()
    keep = [o for o in bpy.data.objects if o.type == 'MESH' and (o.name.startswith('Coupe Body') or o.name.startswith('Wheel_F'))]
    w = sorted([sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8 for o in keep if o.name.startswith('Wheel')], key=lambda v: v.length)
    mid = sum(w, Vector()) / 4; ax = ((w[0] + w[1]) - (w[2] + w[3])); fwd = Vector((ax.x, ax.y, 0)).normalized()  # the cars look at the middle of the display
    T = Matrix.Rotation(-math.pi / 2 - math.atan2(fwd.y, fwd.x), 4, 'Z') @ Matrix.Translation((-mid.x, -mid.y, 0))
    for o in list(bpy.data.objects):
        if o not in keep and o.type == 'MESH': bpy.data.objects.remove(o)
    for o in keep: m = T @ o.matrix_world; o.parent = None; o.data.transform(m); o.matrix_world = Matrix()
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o)
    def mat(name, col, rough, metal=0):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
    glass = mat('carglass', (0.012, 0.016, 0.02), 0.06)
    body = next(o for o in keep if '_Body_' in o.name); gl = next(o for o in keep if '_Glass_' in o.name); gl.data.materials.clear(); gl.data.materials.append(glass)
    bm = bmesh.new(); bm.from_mesh(body.data)
    if kind == 'pony':
        for x in (-0.36, -0.1, 0.1, 0.36): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(1, 0, 0))
        f = [f for f in bm.faces if f.normal.z > 0.55 and 0.1 < abs(f.calc_center_median().x) < 0.36 and f.calc_center_median().z > 0.6]
        d = bmesh.ops.duplicate(bm, geom=f)['geom']; body.data.materials.append(mat('stripe', (0.85, 0.86, 0.88), 0.28))
        for g in d:
            if isinstance(g, bmesh.types.BMFace): g.material_index = 1
            if isinstance(g, bmesh.types.BMVert): g.co.z += 0.006
    else:
        # take the roof off behind the windscreen
        belt = 0.86
        for z in (belt,): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > belt + 0.005 and f.calc_center_median().y > -0.42], context='FACES')
        b2 = bmesh.new(); b2.from_mesh(gl.data); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.calc_center_median().y > -0.3], context='FACES'); b2.to_mesh(gl.data)
        seat = mat('seat', (0.62, 0.05, 0.05), 0.5); dark = mat('tub', (0.03, 0.03, 0.035), 0.8)
        def box(x, y, z, sx, sy, sz, m, r=0):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(r, 0, 0)); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            mod = o.modifiers.new('b', 'BEVEL'); mod.width = 0.05; mod.segments = 2; bpy.ops.object.modifier_apply(modifier='b'); o.data.materials.append(m)
        box(0, 0.45, 0.45, 1.5, 2.2, 0.06, dark); box(0, -0.62, 0.72, 1.45, 0.3, 0.3, dark)
        for x in (-0.37, 0.37): box(x, 0.2, 0.55, 0.56, 0.55, 0.2, seat); box(x, 0.5, 0.82, 0.54, 0.16, 0.62, seat, -0.15)
        box(0, 1.0, 0.8, 1.42, 0.5, 0.16, seat)
    if kind != 'pony':
        for m in bpy.data.materials: pass
    bm.to_mesh(body.data)
    for o in bpy.data.objects:
        if o.type == 'MESH': o.data.validate()
    for im in bpy.data.images:
        if im.size[0] > 512: im.scale(512, 512)
    lo = min(v.co.z for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices)
    for o in bpy.data.objects: o.data.transform(Matrix.Translation((0, 0, -lo)) if o.type == 'MESH' else Matrix())
    bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = body; bpy.ops.object.join(); body.name = kind
    out = f'/tmp/{kind}_raw.glb'; bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)
    print('DIM', kind, [round(v, 2) for v in body.dimensions], len(body.data.polygons))
    os.system(f'{os.environ.get("GLTF_TRANSFORM", "gltf-transform")} webp {out} /tmp/{kind}_w.glb --quality 80 >/dev/null && {os.environ.get("GLTF_TRANSFORM", "gltf-transform")} meshopt /tmp/{kind}_w.glb {game}/assets/models/{kind}.glb --level medium >/dev/null')
for k in ('pony', 'open_car'): build(k)
