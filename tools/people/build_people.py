# Turns the "Low Detail Animated Crowd" into people.bin + people.webp: 18 walkers, each a walk of 12 poses that the graphics
# card plays by itself.   blender -b --factory-startup -P tools/people/build_people.py -- <low_detail_animated_crowd.glb> <repo> [picture for a check]
#
# people.webp  left half: the people as they are, right half: dressed for the cold (long sleeves, a warm coat, tights).
#              see-through amount = how much of that spot is cloth that takes the colour of the instance (stored as 1 - alpha)
# people.bin   u32 header length, JSON header, then per walker: positions u16 x 3 (poses x corners), uv u16 x 2, puff u8, index u16
import bpy, sys, json, struct, math, os
import numpy as np
SRC, REPO = sys.argv[sys.argv.index('--') + 1:][:2]
POSES, SIZE = 12, 1.0
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene; objs = sorted([o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Ico')], key=lambda o: o.name)
img = next(i for i in bpy.data.images if i.size[0] >= 512); W, H = img.size
tex = np.array(img.pixels[:], np.float32).reshape(H, W, 4)[..., :3]; warm = tex.copy(); mask = np.zeros((H, W), np.float32); mask_warm = mask.copy(); seen = np.zeros((H, W), bool)
# what each walker looks like: skin tone, hair colour (None = as it is)
SKIN = [(.88, .66, .52), None, (.80, .56, .42), (.93, .74, .62), None, (.70, .47, .33), (.90, .70, .57), (.62, .41, .28), None]
HAIR = [None, None, (.42, .27, .15), (.72, .53, .28), None, None, (.30, .17, .10), None, (.55, .28, .13)]
f0, f1 = objs[0].parent.animation_data.action.frame_range if objs[0].parent.animation_data else (0.8, 28.8)
lum = lambda c: c @ np.array([.3, .59, .11], np.float32)

def part(names): # which piece of the body a bone moves
    n = names.split('_')[0].lower() if ':' not in names else names.split(':')[1].split('_')[0].lower()
    return 'head' if 'neck' in n or 'head' in n else 'arm' if 'arm' in n and 'fore' not in n else 'fore' if 'fore' in n or 'hand' in n else 'foot' if 'foot' in n else 'leg' if 'leg' in n else 'torso'

def rasterise(tri): # every picture dot inside a triangle of the atlas, with one dot around it
    p = tri * [W, H] - .5; lo = np.maximum(np.floor(p.min(0)) - 1, 0).astype(int); hi = np.minimum(np.ceil(p.max(0)) + 1, [W - 1, H - 1]).astype(int)
    if (hi < lo).any(): return None
    X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); a, b, c = p; d = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
    if abs(d) < 1e-6: return None
    u = ((X-a[0])*(c[1]-a[1]) - (Y-a[1])*(c[0]-a[0])) / d; v = ((b[0]-a[0])*(Y-a[1]) - (b[1]-a[1])*(X-a[0])) / d; k = (u > -.12) & (v > -.12) & (u + v < 1.12)
    return Y[k], X[k]

people = []
for w, o in enumerate(objs):
    me = o.data; me.calc_loop_triangles(); names = {g.index: part(g.name) for g in o.vertex_groups}
    vp = [names[max(v.groups, key=lambda g: g.weight).group] if v.groups else 'torso' for v in me.vertices]
    uv = np.array([l.uv[:] for l in me.uv_layers[0].data]); tris = [(tuple(t.vertices), tuple(t.loops)) for t in me.loop_triangles]
    spots = {}
    for vs, ls in tris:
        ps = [vp[i] for i in vs]; kind = max(set(ps), key=ps.count); q = rasterise(uv[list(ls)] % 1.0)
        if q is not None: spots.setdefault(kind, []).append(q)
    spots = {k: (np.concatenate([q[0] for q in v]), np.concatenate([q[1] for q in v])) for k, v in spots.items()}
    # skin = the reddish brown found on the face
    fy, fx = spots['head']; face = tex[fy, fx]; warmth = lambda c: (c[:, 0] > c[:, 2] * 1.25) & (c[:, 0] > c[:, 1] * 1.08) & (c[:, 0] > .13)
    tone = np.median(face[warmth(face)], 0) if warmth(face).any() else np.array([.4, .28, .22]); want = SKIN[w % len(SKIN)]; hair = HAIR[(w * 5 + 2) % len(HAIR)]
    near = lambda c: warmth(c) & (np.abs(c / (lum(c)[:, None] + 1e-3) - tone / (lum(tone) + 1e-3)).sum(1) < .75)
    for kind, (y, x) in spots.items():
        c = tex[y, x]; skin = near(c) if kind != 'foot' else np.zeros(len(c), bool); out = c.copy(); cold = c.copy(); m = np.zeros(len(c), np.float32); mc = m.copy()
        if want is not None: k = np.clip(np.array(want) / tone, .5, 2.6); out[skin] = np.clip(c[skin] * k, 0, .97)
        if kind == 'head' and hair is not None: h = ~skin & (lum(c) < .24); out[h] = np.clip(np.array(hair) * (.55 + lum(c)[h][:, None] * 3), 0, 1)
        cold[:] = out
        if kind in ('torso', 'arm', 'fore'):
            cloth = ~skin; L = lum(c); mid = np.median(L[cloth]) if cloth.any() else .3; shade = np.clip(.72 + (L - mid) * .9, .35, 1)
            if w % 3 != 2: out[cloth] = shade[cloth][:, None]; m[cloth] = 1 # a third keep the clothes they came in
            hand = np.zeros(len(c), bool)
            cold[:] = np.clip(.70 + (L - np.median(L)) * .7, .4, .95)[:, None]; mc[:] = 1
        elif kind == 'leg': cold[skin] = np.array([.13, .14, .18]) * (.6 + lum(c)[skin][:, None])
        tex_out = out; people_px = (y, x)
        spots[kind] = (y, x, out, cold, m, mc)
    people.append((o, me, tris, uv, vp, spots))
tex0 = tex.copy()
for *_, spots in people:
    for y, x, out, cold, m, mc in spots.values(): tex[y, x] = out; warm[y, x] = cold; mask[y, x] = m; mask_warm[y, x] = mc
bright = lambda t: np.clip(t ** .82 * 1.06, 0, 1) # the picture was made for a dark scene
both = np.zeros((H, W * 2, 4), np.float32); both[:, :W, :3] = bright(tex); both[:, W:, :3] = bright(warm); both[:, :W, 3] = 1 - mask * .8; both[:, W:, 3] = 1 - mask_warm * .8
im = bpy.data.images.new('people', W * 2, H, alpha=True); im.pixels[:] = both.ravel(); im.filepath_raw = '/tmp/people.png'; im.file_format = 'PNG'; im.save()

head, blobs = [], []; off = 0
for o, me, tris, uv, vp, _ in people:
    # corners: one for each (point, place in the picture)
    key, idx = {}, []
    for vs, ls in tris:
        for v, l in zip(vs, ls): idx.append(key.setdefault((v, round(uv[l][0] % 1, 4), round(uv[l][1] % 1, 4)), len(key)))
    corner = np.array([k[0] for k in key]); P = []
    for k in range(POSES):
        f = f0 + (f1 - f0) * k / POSES; sc.frame_set(int(f), subframe=f - int(f)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh()
        co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', co); M = np.array(e.matrix_world); P.append((co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])[corner]); e.to_mesh_clear()
    P = np.array(P); mid = (P.reshape(-1, 3).min(0) + P.reshape(-1, 3).max(0)) / 2
    P[..., 0] -= np.median(P[..., 0], 1).mean(); drift = np.median(P[..., 1], 1); P[..., 1] -= np.linspace(drift[0], drift[0] + (drift[-1] - drift[0]), POSES)[:, None] if abs(drift[-1] - drift[0]) > .4 else drift.mean(); P[..., 2] -= P[..., 2].min()
    P *= 1.74 / P[..., 2].max() * (.95 + .1 * ((len(head) * 7) % 5) / 4)
    P = np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1) # Blender's up is z, the game's is y
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2')
    U = np.array([[k[1], 1 - k[2]] for k in key]); puff = np.array([{'torso': 255, 'arm': 235, 'fore': 90}.get(vp[c], 0) for c in corner], np.uint8)
    data = [q.tobytes(), np.round(U * 65535).astype('<u2').tobytes(), puff.tobytes() + b'\0' * (len(puff) % 2), np.array(idx, '<u2').tobytes()]
    feet = [abs(P[k][:, 2][P[k][:, 1] < .12].max() - P[k][:, 2][P[k][:, 1] < .12].min()) for k in range(POSES)]
    head.append({'n': len(key), 'i': len(idx), 'lo': [round(float(v), 4) for v in lo], 'hi': [round(float(v), 4) for v in hi], 'at': off, 'still': int(np.argmin(feet))}); b = b''.join(data); off += len(b); blobs.append(b)
    print('WALKER', o.name, head[-1], 'drift', round(float(drift[-1] - drift[0]), 2))
h = json.dumps({'poses': POSES, 'people': head}, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
open(os.path.join(REPO, 'assets/models/people.bin'), 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs))
