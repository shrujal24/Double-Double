# Seats the walkers of people.bin on a scooter, on a bicycle and on a bench. The skeleton of the "Low Detail Animated Crowd" is posed by
# hand: hips on the saddle, hands on the bars, feet on the floor or on the turning pedals. Same picture (people.webp), same file layout.
#   blender -b --factory-startup -P tools/people/build_riders.py -- <low_detail_animated_crowd.glb> <repo>
import bpy, sys, json, struct, os
import numpy as np
SRC, REPO = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC)
objs = sorted([o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Ico')], key=lambda o: o.name)
unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
def turn(a, b): # the smallest turn that takes direction a to direction b
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c + 1e-9)
def about_x(t): c, s = np.cos(t), np.sin(t); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def knee(a, c, l1, l2, pole): # where the middle joint goes when both ends are fixed
    d = c - a; L = min(np.linalg.norm(d), (l1 + l2) * .999); u = unit(d); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = np.sqrt(max(l1 * l1 - x * x, 0)); p = pole - (pole @ u) * u; return a + u * x + unit(p) * h, a + u * L
SEAT = {'scooter': dict(hip=(0, .93, -.36), lean=.10, hand=(.29, 1.07, .40), n=1), 'bicycle': dict(hip=(0, 1.02, -.17), lean=.50, hand=(.24, 1.04, .39), n=8),
    # students on a bench: with a book, with a phone, telling a story with one hand in the air. hand: left, right: a hand of its own
    'read': dict(hip=(0, .62, -.08), lean=.10, hand=(.13, .86, .30), n=1, on='bench'), 'phone': dict(hip=(0, .62, -.04), lean=.24, hand=(.07, .92, .30), n=1, on='bench'), 'chat': dict(hip=(0, .62, -.09), lean=-.04, hand=(.20, .72, .24), right=(-.34, 1.12, .30), n=1, on='bench')}
FEET = {'read': ((.11, .40), (.12, .46)), 'phone': ((.13, .36), (.10, .30)), 'chat': ((.15, .50), (.12, .34))} # right, left: how far out and how far forward
def feet(kind, side, k): # the ball of the foot; side -1 right, 1 left
    if kind in FEET: x, z = FEET[kind][side > 0]; return np.array([side * x, -.09, z]), 0
    if kind == 'scooter': return np.array([side * .13, .40, .17]), .1
    a = k * 2 * np.pi + (np.pi if side > 0 else 0); return np.array([side * .12, .36 - .165 * np.sin(a) + .02, -.02 + .165 * np.cos(a)]), .25 # pedals go round the way the wheels do

def who(o):
    arm = next(m.object for m in o.modifiers if m.type == 'ARMATURE'); me = o.data; me.calc_loop_triangles(); M = np.array(o.matrix_world); A = np.array(arm.matrix_world)
    game = lambda v: np.array([v[0], -v[1], -v[2]]) # lying on the back in the file: head towards -y, face towards -z
    V = np.array([game(M[:3, :3] @ np.array(v.co) + M[:3, 3]) for v in me.vertices]); B = {}
    for b in arm.data.bones:
        n = b.name.split(':')[-1].split('_')[0] or b.name; B[n] = game(A[:3, :3] @ np.array(b.head_local) + A[:3, 3]); 
        if n.endswith('Foot') or n.endswith('ForeArm'): B[n + 'End'] = game(A[:3, :3] @ np.array(b.tail_local) + A[:3, 3])
    lo, hi = V[:, 1].min(), V[:, 1].max(); s = 1.72 / (hi - lo); cx = B['Hips'][0]; cz = B['Hips'][2]; f = lambda p: (p - [cx, lo, cz]) * s
    V = np.array([f(v) for v in V]); B = {k: f(v) for k, v in B.items()}; names = [g.name.split(':')[-1].split('_')[0] for g in o.vertex_groups]
    W = [[(names[g.group], g.weight) for g in v.groups if g.weight > .001] or [('Hips', 1)] for v in me.vertices]
    uv = me.uv_layers[0].data; key, idx = {}, []
    for t in me.loop_triangles:
        for v, l in zip(t.vertices, t.loops): idx.append(key.setdefault((v, round(uv[l].uv[0] % 1, 4), round(uv[l].uv[1] % 1, 4)), len(key)))
    return V, B, W, list(key), idx

def pose(V, B, W, kind, k):
    c = SEAT[kind]; hip = np.array(c['hip']); R, P = {}, {}
    R['Hips'] = about_x(c['lean'] * .7); P['Hips'] = hip; at = lambda child, parent: P[parent] + R[parent] @ (B[child] - B[parent])
    R['Spine2'] = about_x(c['lean'] * 1.15); P['Spine2'] = at('Spine2', 'Hips'); R['Neck'] = about_x(c['lean'] * .25); P['Neck'] = at('Neck', 'Spine2')
    for side, sx in (('Right', -1), ('Left', 1)):
        S, U, F = side + 'Shoulder', side + 'Arm', side + 'ForeArm'; R[S] = R['Spine2']; P[S] = at(S, 'Spine2'); P[U] = at(U, S); hand = np.array(c['right']) if sx < 0 and 'right' in c else np.array(c['hand']) * [sx, 1, 1]
        l1, l2 = np.linalg.norm(B[F] - B[U]), np.linalg.norm(B[F + 'End'] - B[F]) * .93; el, end = knee(P[U], hand, l1, l2, np.array([sx * .75, -1, -.2]))
        # palms down: roll the T-shaped arm forward first, then swing it to its place
        R[U] = turn(B[F] - B[U], el - P[U]); P[F] = el; R[F] = turn(R[U] @ (B[F + 'End'] - B[F]), end - el) @ R[U]
        T, L, O = side + 'UpLeg', side + 'Leg', side + 'Foot'; P[T] = at(T, 'Hips'); ball, tip = feet(kind, sx, k); foot = B[O + 'End'] - B[O]; RF = about_x(tip); ankle = ball - RF @ (foot * .72)
        kn, end = knee(P[T], ankle, np.linalg.norm(B[L] - B[T]), np.linalg.norm(B[O] - B[L]), np.array([sx * .12, .35, 1])); R[T] = turn(B[L] - B[T], kn - P[T]); P[L] = kn; R[L] = turn(B[O] - B[L], end - kn); P[O] = end; R[O] = RF
    out = np.zeros_like(V)
    for i, w in enumerate(W):
        t = sum(x for n, x in w if n in R) or 1
        for n, x in w:
            if n in R: out[i] += x / t * (R[n] @ (V[i] - B[n]) + P[n])
    return out, P['Neck'] + R['Neck'] @ (np.array([0, V[:, 1].max() - .11, B['Neck'][2]]) - B['Neck'] + [0, 0, .02]), R

PUFF = {'Spine2': 255, 'Hips': 200, 'RightArm': 235, 'LeftArm': 235, 'RightShoulder': 255, 'LeftShoulder': 255, 'RightForeArm': 90, 'LeftForeArm': 90}
PICK = {'scooter': [1, 5, 9, 13], 'bicycle': [0, 3, 7, 11, 14], 'read': [2, 8], 'phone': [4, 12], 'chat': [6, 10]}
head, blobs, off = [], [], 0; shots = []
for kind, ids in PICK.items():
    for i in ids:
        V, B, W, key, idx = who(objs[i % len(objs)]); n = SEAT[kind]['n']; corner = [k[0] for k in key]; Ps, tops = [], []
        for f in range(n): q, top, _ = pose(V, B, W, kind, f / n); Ps.append(q[corner]); tops.append([round(float(v), 3) for v in top])
        P = np.array(Ps); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2')
        U = np.array([[k[1], 1 - k[2]] for k in key]); puff = np.array([PUFF.get(max(W[c], key=lambda x: x[1])[0], 0) for c in corner], np.uint8)
        b = b''.join([q.tobytes(), np.round(U * 65535).astype('<u2').tobytes(), puff.tobytes() + b'\0' * (len(puff) % 2), np.array(idx, '<u2').tobytes()])
        head.append({'n': len(key), 'i': len(idx), 'lo': [round(float(v), 4) for v in lo], 'hi': [round(float(v), 4) for v in hi], 'at': off, 'on': SEAT[kind].get('on', kind), **({'does': kind} if 'on' in SEAT[kind] else {}), 'head': tops[0], 'poses': n}); off += len(b); blobs.append(b); print('RIDER', kind, i, len(idx) // 3, head[-1]['lo'], head[-1]['hi'], tops[0])
h = json.dumps({'people': head}, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
open(os.path.join(REPO, 'assets/models/riders.bin'), 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs))
