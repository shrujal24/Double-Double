# Traffic vehicles -> assets/models/traffic.glb plus one shared picture atlas for all of them.
# Sources (both CC BY 4.0, by Comrade1280): "Generic passenger car pack", "Generic civil service vehicles pack".
#   blender -b -P build_vehicles.py -- <folder with cars.glb and civil.glb> <game folder>
# Atlas: 2048 x 2048. Rows 0-2: twelve 512 body pictures. Row 3: sixteen 256 pictures (wheels, lamps, lettering, glass).
# traffic_orm: red = where the paint colour goes, green = roughness, blue = metalness.
import bpy, sys, os, io, json, struct, math
import numpy as np
from PIL import Image, ImageFilter
from mathutils import Matrix, Vector
src, game = sys.argv[-2:]
A = 2048

# name: pack, body object prefix, body tile, wheels prefix, paint, facing (+1 looks away from the middle of the display), size (w, l, h) or None
V = {
  'car_compact': ('cars', 'Compact Body', 0, 'hue', -1, None), 'car_hatch': ('cars', 'Hatchback Body', 1, 'hue', -1, None),
  'car_sedan': ('cars', 'Sedan Body', 2, 'hue', -1, None), 'car_suv': ('cars', 'SUV Body', 3, 'dark', -1, None),
  'car_minivan': ('cars', 'minivan body', 4, 'hue', -1, None), 'car_wagon': ('cars', 'Wagon Body', 5, 'hue', -1, None),
  'car_pickup': ('cars', 'Pickup Body', 6, 'hue', -1, None), 'taxi': ('civil', 'taxi', 7, None, 1, None),
  'police_car': ('civil', 'police_sedan', 8, None, 1, None), 'postvan': ('civil', 'postvan', 9, None, 1, None),
  'citybus': ('civil', 'citybus', 10, 'blue', 1, (2.62, 11.9, 3.0)), 'schoolbus': ('civil', 'school_bus', 11, None, 1, (2.6, 11.2, 3.1)),
}
MAXLEN = 4.75

def glb_images(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n + 8
    def im(i):
        v = j['bufferViews'][j['images'][i]['bufferView']]; s = o + v.get('byteOffset', 0); return Image.open(io.BytesIO(b[s:s + v['byteLength']]))
    def pic(ti): return im(j['textures'][ti]['source'])
    mats = {}
    for m in j['materials']:
        p = m.get('pbrMetallicRoughness', {}); mats[m['name']] = (p.get('baseColorTexture', {}).get('index'), p.get('metallicRoughnessTexture', {}).get('index'))
    return pic, mats
packs = {p: glb_images(f'{src}/{p}.glb') for p in ('cars', 'civil')}
rgb = Image.new('RGBA', (A, A), (8, 9, 11, 255)); orm = Image.new('RGB', (A, A), (0, 200, 0))
small = {}
def slot_px(i): return ((i % 4) * 512, (i // 4) * 512, 512) if i < 12 else (((i - 12) % 8) * 256, 1536 + ((i - 12) // 8) * 256, 256)
def paste(i, col, mr):
    x, y, s = slot_px(i); rgb.paste(col.convert('RGBA').resize((s, s), Image.LANCZOS), (x, y)); orm.paste(mr.convert('RGB').resize((s, s), Image.LANCZOS), (x, y))
GLASS = 12; nxt = [13]
paste(GLASS, Image.new('RGBA', (8, 8), (9, 12, 15, 255)), Image.new('RGB', (8, 8), (0, 14, 60)))

def body(pack, mat, tile, paint):
    pic, mats = packs[pack]; c, m = mats[mat]; col = np.asarray(pic(c).convert('RGB')).astype(float); mr = np.asarray(pic(m).convert('RGB').resize((col.shape[1], col.shape[0]))).astype(float)
    mask = np.zeros(col.shape[:2]); hi = col.max(2); lo = col.min(2); sat = (hi - lo) / np.maximum(hi, 1)
    if paint:
        gloss = (mr[..., 1] < 90) & (mr[..., 2] < 90)
        if paint == 'dark': ok = gloss & (hi > 14); 
        elif paint == 'blue': ok = (sat > 0.45) & (col[..., 2] >= hi - 1) & (hi > 25)
        else:
            q = gloss & (sat > 0.5) & (hi > 40); main = np.median(col[q] / hi[q][:, None], axis=0); ok = (sat > 0.22) & (np.abs(col / np.maximum(hi, 1)[..., None] - main).max(2) < 0.5) & (hi > 12)
        top = np.percentile(hi[ok], 85); mask = np.asarray(Image.fromarray((ok * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
        grey = np.clip(hi / top, 0, 1.0) * 235; col = col * (1 - mask[..., None]) + grey[..., None] * mask[..., None]
    out = np.dstack([mask * 255, np.clip(mr[..., 1], 26, 255), mr[..., 2]])
    paste(tile, Image.fromarray(col.astype('uint8')), Image.fromarray(out.astype('uint8')))
def extra(pack, mat):   # wheels, lamps, lettering: small tiles, shared when the picture is the same
    pic, mats = packs[pack]; c, m = mats[mat]; key = (pack, c)
    if key in small: return small[key]
    im = pic(c).convert('RGBA'); a = np.asarray(im).astype(float)
    if a[..., 3].min() < 250:   # spread the letter colour under the transparent part, so edges stay clean
        al = a[..., 3:] / 255; pre = [Image.fromarray((a[..., k] * al[..., 0]).astype('uint8')).filter(ImageFilter.GaussianBlur(6)) for k in range(3)]; w = np.asarray(Image.fromarray((al[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(6))).astype(float) / 255
        sp = np.dstack([np.asarray(p) / np.maximum(w, 1e-3) for p in pre]).clip(0, 255); a[..., :3] = np.where(al > 0.5, a[..., :3], sp); im = Image.fromarray(a.astype('uint8'), 'RGBA')
    if m is not None: q = np.asarray(pic(m).convert('RGB')).copy(); q[..., 0] = 0; mr = Image.fromarray(q)
    else: mr = Image.new('RGB', (8, 8), (0, 60, 0))
    i = nxt[0]; nxt[0] += 1; assert i < 28, 'atlas is full'
    paste(i, im, mr); small[key] = i; return i

parts = {}
for pack in ('cars', 'civil'):
    bpy.ops.object.select_all(action='DESELECT') if bpy.context.object else None
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{src}/{pack}.glb'); bpy.context.view_layer.update()
    parts[pack] = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
mat = bpy.data.materials.new('traffic'); out = []
def mid(o): return sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8
for name, (pack, pre, tile, paint, face, size) in V.items():
    obs = [o for o in parts[pack] if o.name.startswith(pre + '_') or o.name.startswith(pre + ' ')]
    main = max(obs, key=lambda o: len(o.data.polygons)); c0 = mid(main)
    if pack == 'cars': obs += [o for o in sorted((o for o in parts[pack] if o.name.startswith('Wheel')), key=lambda o: (mid(o) - c0).length) if (mid(o) - c0).to_2d().length < 2.3]
    P = np.array([(main.matrix_world @ v.co)[:] for v in main.data.vertices])[:, :2]; w, e = np.linalg.eigh(np.cov(P.T)); ax = Vector(e[:, 1]); ax = ax * (1 if ax.dot(c0.to_2d()) * face > 0 else -1)
    T = Matrix.Rotation(-math.pi / 2 - math.atan2(ax.y, ax.x), 4, 'Z'); me_all = []
    body(pack, main.data.materials[0].name, tile, paint)
    for o in obs:
        me = o.data.copy(); me.transform(T @ o.matrix_world); mn = o.data.materials[0].name.split('.')[0]; low = mn.lower(); uv = me.uv_layers[0].data if me.uv_layers else me.uv_layers.new().data
        while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
        uv = me.uv_layers[0].data
        bar = 'glass' in low and name == 'police_car' and max(v.co.z for v in me.vertices) - min(v.co.z for v in me.vertices) < 0.2
        if 'glass' in low and not bar: t = GLASS
        elif mn == main.data.materials[0].name or bar: t = tile
        else: t = extra(pack, mn)
        x, y, s = slot_px(t)
        for p in me.polygons:
            cu = np.mean([uv[l].uv[:] for l in p.loop_indices], axis=0); fu, fv = math.floor(cu[0]), math.floor(cu[1])
            for l in p.loop_indices:
                u, v = uv[l].uv; u = min(max(u - fu, 0.004), 0.996); v = min(max(v - fv, 0.004), 0.996)
                if t == GLASS: u = v = 0.5
                uv[l].uv = ((x + u * s) / A, 1 - (y + (1 - v) * s) / A)
        uv_name = me.uv_layers[0].name; me.uv_layers[0].name = 'UVMap'; me.materials.clear(); me.materials.append(mat)
        ob = bpy.data.objects.new(name + '_p', me); bpy.context.scene.collection.objects.link(ob); me_all.append(ob)
    bpy.ops.object.select_all(action='DESELECT')
    for o in me_all: o.select_set(True)
    bpy.context.view_layer.objects.active = me_all[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name
    C = np.array([v.co[:] for v in o.data.vertices]); lo, hi = C.min(0), C.max(0); d = hi - lo
    k = [size[0] / d[0], size[1] / d[1], size[2] / d[2]] if size else [min(1, MAXLEN / d[1])] * 3
    o.data.transform(Matrix.Diagonal((*k, 1)) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    if name == 'police_car': b = [v.co for p in o.data.polygons for v in (o.data.vertices[i] for i in p.vertices) if v.co.z > 1.36 and abs(v.co.x) < 0.7 and p.center.z > 1.4]; print('BAR', [(round(min(c[i] for c in b), 2), round(max(c[i] for c in b), 2)) for i in range(3)])
    print('VEH', name, 'was', d.round(2), 'now', (d * k).round(2), len(o.data.polygons), 'parts', len(obs)); out.append(o)
for o in list(bpy.data.objects):
    if o not in out: bpy.data.objects.remove(o)
print('tiles used', nxt[0])
for n, im, s in (('traffic', rgb, 2048), ('traffic_half', rgb, 1024), ('traffic_orm', orm, 1024), ('traffic_orm_half', orm, 512)):
    im.resize((s, s), Image.LANCZOS).save(f'{game}/assets/textures/{n}.webp', quality=88, method=4, exact=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath='/tmp/traffic_raw.glb', export_format='GLB', export_materials='EXPORT')
os.system(f'{os.environ.get("GLTF_TRANSFORM", "gltf-transform")} meshopt /tmp/traffic_raw.glb {game}/assets/models/traffic.glb --level medium --quantize-texcoord 14 > /dev/null')
