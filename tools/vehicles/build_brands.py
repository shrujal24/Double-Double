# The parody cars and the two motorbikes -> assets/models/{owdy,bmeh,mersay,moosetang,cruiser,sportbike}.glb
#   blender -b --factory-startup -P build_brands.py -- <folder with the downloaded models> <game folder> [name ...]
# Every real badge, word mark and logo is taken off, textures become a few plain materials, and the cars get a maple leaf.
# Sources and licences (all CC BY 4.0) are in ASSETS.md. Output faces -Y, stands on z = 0, in metres.
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1:]; src, game, only = a[0], a[1], a[2:]
TOOL = os.environ.get('GLTF_TRANSFORM', 'gltf-transform')
# name: colour, roughness, metalness, glow. "paint" takes the colour of each car in the street
MATS = {'paint': ((1, 1, 1), .24, .15, 0), 'glass': ((.012, .015, .019), .05, 0, 0), 'black': ((.012, .012, .014), .5, 0, 0), 'gloss': ((.012, .012, .014), .15, 0, 0), 'tyre': ((.02, .02, .021), .85, 0, 0),
        'rim': ((.42, .43, .45), .3, .9, 0), 'dark': ((.09, .092, .1), .4, .7, 0), 'chrome': ((.8, .81, .83), .12, 1, 0), 'lamp': ((1, .96, .86), .2, 0, 1.6), 'lens': ((.55, .58, .6), .12, .3, 0), 'tail': ((1, .025, .02), .3, 0, 1.5), 'amber': ((1, .33, .02), .3, 0, .5),
        'red': ((.62, .015, .03), .35, 0, 0), 'cream': ((.9, .84, .72), .5, 0, 0), 'seat': ((.16, .035, .012), .6, 0, 0), 'gold': ((.55, .38, .14), .35, .8, 0), 'inside': ((.03, .03, .032), .8, 0, 0),
        'skin': ((.62, .36, .24), .6, 0, 0), 'shirt': ((.35, .03, .04), .85, 0, 0), 'vest': ((.02, .018, .017), .5, 0, 0), 'jeans': ((.045, .075, .14), .9, 0, 0), 'boot': ((.03, .02, .015), .5, 0, 0), 'glove': ((.02, .02, .02), .6, 0, 0), 'beard': ((.12, .06, .03), .95, 0, 0), 'helmet': ((.03, .03, .03), .15, .1, 0), 'suit': ((.03, .03, .033), .42, 0, 0)}
near = lambda c, x, y, z, r: abs(c[0] - x) < r and abs(c[1] - y) < r * 1.6 and abs(c[2] - z) < r
CARS = {
    'owdy': dict(file='audi_rs7_free__low_poly', turn=90, long=5.01, tris=13000, front=(-2.41, .63), back=(2.44, .87), plate=(2.47, .66),
        mats={'material': 'paint', '3.001': 'gloss', 'material_2': 'black', 'material_3': 'black', 'material_4': 'black', 'material_5': 'chrome', 'material_6': 'gloss', 'material_7': 'lens', 'material_8': 'chrome', 'material_9': 'black', 'Glass.001': 'glass', 'material_11': 'tail',
              'Material.001': 'lamp', 'glaaa': None, 'Material.002': None, 'material_15': None, '3.002': 'black', 'material_17': 'black', 'material_18': 'rim', 'material_19': 'tyre', 'DiffuseGrey': 'dark', '2232': 'rim', 'material_22': 'black'},
        drop=lambda m, c, d, n: (m == 'material_8' and n == 80) or (m == 'material_17' and abs(c[0]) < .1)),
    'bmeh': dict(file='bmw_m4_low_poly', turn=0, long=4.79, tris=14000, front=(-2.34, .685), back=(2.27, .925), plate=(2.3, .66),
        mats={'car_paint': 'paint', 'windiws': 'glass', 'black_parts': 'black', 'black_faces': 'gloss', 'grill_2': 'black', 'taillights_glass': 'tail', 'chappements': 'dark', 'rims': 'rim', 'blue': None, 'white': None, 'Matriau.002': 'black', 'tire': 'tyre', 'led_tails_litghtd': 'tail',
              'Matriau.001': 'lamp', 'Matriau.003': 'lamp', 'Matriau.006': 'lens'},
        drop=lambda m, c, d, n: abs(c[0]) < .05 and max(d) < .12 and ((m == 'rims' and n == 256) or (m == 'black_parts' and n == 64))),
    'mersay': dict(file='mercedes_benz_g-class_w263', turn=0, long=4.66, tris=13000, front=(-2.27, .86), back=(2.33, 1.03), plate=(2.07, .56), leaf=.1,
        mats={'Material.001': 'black', 'Material.002': 'chrome', 'Material.004': 'glass', 'Material.003': 'black', 'Material.005': None, 'Material.009': 'black', 'Material.012': 'red', 'Material.013': 'tail', 'Material.014': 'lamp', 'Material.015': None, 'Material.006': 'paint',
              'Material.007': 'tyre', 'Material.008': 'dark'},
        drop=lambda m, c, d, n: (near(c, 0, -2.24, .86, .05) and max(d) < .24) or (near(c, .13, 2.31, 1.03, .03) and max(d) < .12)),
    'moosetang': dict(file='1965_ford_mustang', turn=0, long=4.64, tris=15000, front=(-2.27, .665), back=(2.30, .68), plate=(2.3, .45), leaf=.06,
        mats={'Gray_2': 'dark', 'material': 'dark', 'bfgoodri': 'tyre', '2011_06': 'tyre', 'Color_00': 'dark', 'Color_01': 'chrome', 'Color_02': 'black', '0045_Gol': 'gold', 'Color_03': 'black', 'Foregrou': 'black', 'Color_04': 'paint', 'plastic2': 'black', 'chrome1': 'chrome', 'Color_05': 'dark',
              'material_14': 'dark', 'Material': None, 'material_16': 'dark', 'detail_g': None, 'tail_lig': 'tail', 'FrontCol': 'chrome', 'emblem1': None, 'Color_06': 'black', 'misc2': 'black', 'rubber_t': 'tyre', 'textured': 'black', 'grille1': 'black', 'glass1': 'glass', 'textur01': 'black', 'detail01': None,
              'frame1': 'black', 'interior': None, '68bd97be': None, 'bbea21f7': 'black', 'head_lig': 'lamp', 'detail02': None, 'headligh': None, 'Transluc': 'glass', 'black1': 'black', 'body2': 'black', 'frame2': 'black', 'Color_07': 'black', 'emblem2': None, 'badge2': None, 'grille1_43': 'black'},
        drop=lambda m, c, d, n: (max(d) < .06 and (m in ('Color_00', '0045_Gol') or (abs(c[0]) > .6 and m in ('Color_01', 'chrome1')))) or max(d) < .012 or (m == 'FrontCol' and c[1] > 2.2) or (abs(c[0]) < .3 and -2.32 < c[1] < -2.1 and .56 < c[2] < .76 and max(d) < .32)),
}

def load(file):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/{file}.glb'); bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('floor')]
    for o in obs: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
    for o in list(bpy.data.objects):
        if o not in obs: bpy.data.objects.remove(o)
    return obs
def stand(obs, turn, long): # turn it, put it on the ground and give it its real length
    R = Matrix.Rotation(math.radians(turn), 4, 'Z')
    for o in obs: o.data.transform(R)
    P = np.array([v.co[:] for o in obs for v in o.data.vertices]); lo, hi = P.min(0), P.max(0); k = long / (hi[1] - lo[1])
    T = Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    for o in obs: o.data.transform(T)
def islands(bm):
    seen = set()
    for f in bm.faces:
        if f in seen: continue
        st, I = [f], []; seen.add(f)
        while st:
            q = st.pop(); I.append(q)
            for e in q.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); st.append(g)
        V = np.array([v.co[:] for q in I for v in q.verts]); yield I, (V.min(0) + V.max(0)) / 2, V.max(0) - V.min(0)
def materials():
    out = {}
    for n, (c, r, m, g) in MATS.items():
        x = bpy.data.materials.new('new_' + n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
        if g: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = g
        out[n] = x
    return out
def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.object; o.name = o.data.name = name; return o
def thin(o, tris):
    o.data.validate(); n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    print('TRIS', o.name, n, '->', sum(len(p.vertices) - 2 for p in o.data.polygons))
def leaf(r, y, z, face, M): # a red maple leaf on a cream disc
    pts = [(0, 1), (.13, .72), (.36, .84), (.28, .38), (.5, .6), (.6, .46), (.92, .52), (.8, .22), (.95, .1), (.42, -.3), (.5, -.52), (.06, -.44), (.05, -.95)]
    pts = pts + [(-x, q) for x, q in reversed(pts) if x]; out = []
    for n, rr, P, off in (('cream', r, [(math.sin(t * math.pi / 14), math.cos(t * math.pi / 14)) for t in range(28)], 0), ('red', r * .82, pts, .006)):
        me = bpy.data.meshes.new(n); V = [(x * rr * -face, y + face * off, z + q * rr) for x, q in P]; me.from_pydata(V, [], [tuple(range(len(V)))]); me.materials.append(M[n]); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
        for f in bm.faces:
            if f.normal.y * face < 0: f.normal_flip()
        bm.to_mesh(me); bm.free(); out.append(o)
    return out
def save(o, name):
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
    for m in o.data.materials: m.name = m.name.split('.')[0].removeprefix('new_')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); f = f'/tmp/{name}_raw.glb'
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True); os.system(f'{TOOL} meshopt {f} {game}/assets/models/{name}.glb --level medium > /dev/null')
    print('OUT', name, [round(x, 2) for x in o.dimensions], os.path.getsize(f'{game}/assets/models/{name}.glb'))

def car(name, C):
    obs = load(C['file']); stand(obs, C['turn'], C['long']); M = materials(); parts = []
    for o in obs:
        bm = bmesh.new(); bm.from_mesh(o.data); names = [m.name.split('.0')[0] if m.name not in C['mats'] else m.name for m in o.data.materials]; keep = {}
        b2 = bm.copy(); bmesh.ops.remove_doubles(b2, verts=b2.verts, dist=1e-4); bad = []
        for I, c, d in islands(b2):
            m = names[I[0].material_index]
            if C['mats'].get(m, 'black') is None or C['drop'](m, c, d, len(I)): bad += I
        bmesh.ops.delete(b2, geom=bad, context='FACES'); bm.free(); b2.to_mesh(o.data); b2.free()
        if not o.data.polygons: continue
        for i, n in enumerate(names):
            if n not in C['mats']: print('NOMAT', n)
            o.data.materials[i] = M[C['mats'].get(n) or 'black']
        o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(38)
        for p in o.data.polygons: p.use_smooth = True
        parts.append(o)
    o = join(parts, name); thin(o, C['tris']); r = C.get('leaf', .055)
    extra = (leaf(r, *C['front'], -1, M) if C['front'] else []) + (leaf(r, *C['back'], 1, M) if C['back'] else [])
    o = join([o] + extra, name); o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(38); save(o, name)

for n, C in CARS.items():
    if (not only or n in only) and C['mats']: car(n, C)

# ---------- the riders: "Nathan Animated 003" by renderpeople, sat on the bike by bending his skeleton ----------
def rider(M, hip, lean, hands, feet, kind, tris):
    have = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{src}/nathan_animated_003_-_walking_3d_man.glb'); new = [o for o in bpy.data.objects if o not in have]
    arm = next(o for o in new if o.type == 'ARMATURE'); body = next(o for o in new if o.type == 'MESH' and o.vertex_groups); arm.animation_data_clear()
    B = {b.name.replace('rp_nathan_animated_003_walking_', '').rsplit('_', 1)[0]: b for b in arm.pose.bones}; k = 100
    for b in arm.pose.bones: b.matrix_basis = Matrix()
    up = lambda: bpy.context.view_layer.update()
    def turn(b, q): h = b.head.copy(); b.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ b.matrix; up()
    def aim(b, child, to): turn(b, (child.head - b.head).rotation_difference(Vector(to) - b.head))
    def reach(a, b, c, to, pole): # bend the elbow or the knee so that the hand or the foot gets there
        A, T, p = a.head.copy(), Vector(to) * k, Vector(pole); l1, l2 = (b.head - a.head).length, (c.head - b.head).length; d = T - A; D = min(d.length, (l1 + l2) * .995); d.normalize(); x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = math.sqrt(max(0, l1 * l1 - x * x)); p = (p - d * p.dot(d)).normalized()
        aim(a, b, A + d * x + p * h); aim(b, c, A + d * D)
    up(); B['hip'].matrix = Matrix.Translation(Vector(hip) * k - B['hip'].head) @ B['hip'].matrix; up()
    from mathutils import Quaternion
    for n in ('spine_01', 'spine_02', 'spine_03'): turn(B[n], Quaternion((1, 0, 0), math.radians(lean / 3)))
    turn(B['neck'], Quaternion((1, 0, 0), math.radians(-lean * .4))); turn(B['head'], Quaternion((1, 0, 0), math.radians(-lean * .42)))
    for s, n in ((1, 'l'), (-1, 'r')):
        reach(B[f'upperarm_{n}'], B[f'lowerarm_{n}'], B[f'hand_{n}'], (hands[0] * s, hands[1] + .07, hands[2] + .03), (s * .8, .3, -.7)); aim(B[f'hand_{n}'], B[f'middle_01_{n}'], Vector((hands[0] * s, hands[1] - .03, hands[2] + .03)) * k)
        for f in ('index', 'middle', 'ring', 'pinky'): turn(B[f'{f}_01_{n}'], Quaternion((1, 0, 0), math.radians(70))); turn(B[f'{f}_02_{n}'], Quaternion((1, 0, 0), math.radians(60)))
        reach(B[f'upperleg_{n}'], B[f'lowerleg_{n}'], B[f'foot_{n}'], (feet[0] * s, feet[1], feet[2]), (s * .35, -1, .5)); aim(B[f'foot_{n}'], B[f'ball_{n}'], Vector((feet[0] * s * 1.05, feet[1] - .13, feet[2] - .05)) * k)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(body.evaluated_get(dg)); me.transform(Matrix.Scale(1 / k, 4) @ body.matrix_world); head = B['head'].head / k; top = B['head'].matrix.to_3x3()
    HEAD = {g.index for g in body.vertex_groups if any(q in g.name for q in ('_head_', '_jaw_', '_eye'))}; hz = [v.co.copy() for v, w in zip(me.vertices, body.data.vertices) if max(w.groups, key=lambda g: g.weight).group in HEAD]
    names = {g.index: g.name for g in body.vertex_groups}; rest = {v.index: (names[max(v.groups, key=lambda g: g.weight).group].replace('rp_nathan_animated_003_walking_', ''), body.matrix_world @ v.co) for v in body.data.vertices if v.groups}
    order = ['skin', 'shirt', 'vest', 'jeans', 'boot', 'glove', 'beard', 'suit', 'helmet', 'paint']; me.materials.clear(); [me.materials.append(M[n]) for n in order]
    for p in me.polygons:
        n, c = rest[p.vertices[0]]; race = kind == 'race'
        if any(q in n for q in ('head', 'jaw', 'eye', 'mouth', 'neck')): m = 'beard' if (c.z < 166.5 and c.z > 157 and c.y < 1) or c.z > 177 or (c.y > 4 and c.z > 164) else 'skin'
        elif any(q in n for q in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')): m = 'glove'
        elif 'arm' in n: m = ('paint' if 'lower' in n else 'suit') if race else ('skin' if 'lower' in n and abs(c.x) > 50 else 'shirt')
        elif 'foot' in n or 'ball' in n: m = 'boot'
        elif 'leg' in n: m = ('paint' if 'lower' in n and c.y < 0 else 'suit') if race else 'boot' if c.z < 26 else 'jeans'
        elif n.startswith('hip') and c.z < 98: m = 'suit' if race else 'jeans'
        else: m = 'paint' if race else 'shirt' if abs(c.x) < 6 and c.y < 0 or abs(c.x) > 17.5 else 'vest'
        p.material_index = order.index(m); p.use_smooth = True
    for o in new: bpy.data.objects.remove(o)
    o = bpy.data.objects.new('rider', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; thin(o, tris)
    P = np.array([v[:] for v in hz]); mid = Vector((P.min(0) + P.max(0)) / 2); out = [o]
    def shell(r, mat, keep, off=(0, 0, 0), name='h'):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=1); s = bpy.context.object; bm = bmesh.new(); bm.from_mesh(s.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES'); bm.to_mesh(s.data); bm.free()
        s.data.transform(Matrix.Translation(mid + Vector(off)) @ Matrix.Diagonal((*r, 1))); s.data.materials.append(M[mat]); bpy.ops.object.shade_smooth(); out.append(s)
    if kind == 'race':
        shell((.137, .165, .168), 'paint', lambda c: True, (0, .01, .0)); shell((.143, .168, .17), 'glass', lambda c: c.y < -.35 and -.12 < c.z < .5, (0, .004, .0)); shell((.141, .169, .172), 'cream', lambda c: abs(c.x) < .16 and c.z > .45, (0, .01, .0))
    else:
        shell((.118, .145, .135), 'helmet', lambda c: c.z > .12, (0, .012, .02)); shell((.1, .125, .1), 'gloss', lambda c: c.y < -.55 and -.02 < c.z < .26 and abs(c.x) > .1, (0, -.004, .012))
    return out, me
def back_patch(o, M, r): # the club's maple leaf on the back of the vest
    V = [v.co for p in o.data.polygons if o.data.materials[p.material_index] == M['vest'] for v in (o.data.vertices[i] for i in p.vertices) if abs(v.co.x) < .05]; z = max(v.z for v in V) - .2; y = max(v.y for v in V if abs(v.z - z) < .06); return leaf(r, y + .012, z, 1, M)

# ---------- the bikes ----------
def cruiser(): # paint on the tank and the mudguards, everything else as it is
    obs = load('harley_davidson_iron_883_2018'); stand(obs, 180, 2.18); M = materials(); names = {'Root': 'red', 'aluminio': 'chrome', 'metal_rojo': 'paint', 'caucho': 'tyre', 'metal_mate_negro': 'black', 'luces_rojas': 'amber', 'cuero_cafe': 'seat'}; parts = []
    for o in obs:
        if o.name.startswith('PLACA'): continue
        for i, m in enumerate(o.data.materials): o.data.materials[i] = M[names[m.name]]
        o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(40)
        for p in o.data.polygons: p.use_smooth = True
        parts.append(o)
    o = join(parts, 'cruiser'); thin(o, 8000); r, _ = rider(M, (0, .24, .78), -3, (.36, -.28, 1.0), (.27, -.12, .33), 'club', 3400); save(join([o] + r + back_patch(r[0], M, .1), 'cruiser'), 'cruiser')

def sportbike(): # its picture becomes a few plain materials, with every letter on it painted over first
    obs = load('honda_nr750_1994'); stand(obs, 0, 2.06); M = materials()
    for o in obs: # one mesh per material
        mat = o.data.materials[0].name.split('.')[0]; img = next((n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name == 'sRGB'), None); W, H = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, -1)[::-1, :, :3].copy()
        if mat == 'Bike':
            for x0, x1, y0, y1, c in ((485, 585, 195, 340, (1, 0, 0)), (295, 358, 10, 90, (.05, .05, .05)), (346, 380, 745, 930, (.06, .06, .06)), (436, 474, 745, 930, (.06, .06, .06)), (240, 280, 822, 858, (1, 0, 0)), (105, 140, 322, 356, (.04, .04, .04))): px[y0:y1, x0:x1] = c
        o.data.materials.clear(); slot = {}
        uv = o.data.uv_layers.active.data; pick = {'Tyre': 'tyre', 'Grips': 'black', 'Chain': 'dark', 'Glass': 'glass', 'Mirrors': 'paint', 'brake': 'dark', 'material': 'dark', 'Exhaust': 'dark'}
        for p in o.data.polygons:
            U = np.array([uv[l].uv[:] for l in p.loop_indices]); c = U.mean(0); P = np.concatenate([U * .6 + c * .4, U * .25 + c * .75, [c]]); C = np.median(np.array([px[int((1 - v) * H) % H, int(u * W) % W] for u, v in P]), 0); r, g, b = C
            if mat != 'Bike': n = pick.get(mat, 'black')
            elif r > .35 and g < .25 and b < .25: n = 'paint'
            elif r > .8 and g > .5 and b < .3: n = 'amber'
            elif max(C) < .22: n = 'black'
            elif r - b > .16: n = 'gold'
            elif min(C) > .8: n = 'chrome'
            else: n = 'dark'
            if n not in slot: slot[n] = len(slot); o.data.materials.append(M[n])
            p.material_index = slot[n]
        o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(40)
        for p in o.data.polygons: p.use_smooth = True
        if mat == 'Bike': bpy.context.view_layer.objects.active = o; thin(o, 9500)
        else: thin(o, {'Tyre': 1100, 'material': 1400, 'Mirrors': 500, 'Glass': 500, 'Exhaust': 500}.get(mat, 250))
    o = join(obs, 'sportbike'); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if min(v.co.z for v in f.verts) < .15 and abs(f.calc_center_median().y) < .34], context='FACES'); b.to_mesh(o.data); b.free() # the kickstand is up
    r, _ = rider(M, (0, .36, .84), 66, (.27, -.36, .86), (.22, .3, .4), 'race', 3400); save(join([o] + r, 'sportbike'), 'sportbike')
for n, f in (('cruiser', cruiser), ('sportbike', sportbike)):
    if not only or n in only: f()
