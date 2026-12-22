#!/usr/bin/env python3
"""A moose, modelled as soft shapes that melt into each other and turned into a mesh.  Our own work, no outside parts.
  python3 -I build_moose.py <out.gltf>     then pack.sh next to this file"""
import base64, json, sys
import numpy as np

H = 0.03; LO = np.array([-1.32, -0.02, -1.45]); HI = np.array([1.32, 3.35, 2.65])
AX = [np.arange(a, b, H) for a, b in zip(LO, HI)]
X, Y, Z = np.meshgrid(*AX, indexing='ij'); P = np.stack([X, Y, Z], -1).astype(np.float32); M = P.copy(); M[..., 0] = np.abs(M[..., 0])  # left and right alike


def cap(a, b, ra, rb, p=M):
    a, b = np.array(a, 'f'), np.array(b, 'f'); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def egg(c, r, p=M, turn=None):
    q = p - np.array(c, 'f'); q = q @ np.array(turn, 'f') if turn is not None else q; r = np.array(r, 'f'); k = np.linalg.norm(q / r, axis=-1); g = np.linalg.norm(q / (r * r), axis=-1) + 1e-6; return k * (k - 1) / g


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


body = egg((0, 1.66, 0.55), (0.40, 0.56, 0.66)); body = melt(body, egg((0, 1.62, -0.55), (0.40, 0.46, 0.72)), 0.25); body = melt(body, egg((0, 2.08, 0.62), (0.17, 0.26, 0.42)), 0.2)
body = melt(body, cap((0, 1.86, 0.95), (0, 2.16, 1.55), 0.34, 0.22), 0.16)
body = melt(body, cap((0, 2.2, 1.55), (0, 1.94, 2.12), 0.185, 0.125), 0.1); body = melt(body, egg((0, 1.86, 2.27), (0.135, 0.17, 0.22)), 0.1); body = melt(body, cap((0.07, 1.78, 2.36), (0.07, 1.74, 2.38), 0.07, 0.06), 0.06)
body = melt(body, cap((0, 1.9, 1.7), (0, 1.6, 1.62), 0.075, 0.03), 0.12)
for a, b, ra, rb, k in (((0.23, 1.5, 0.72), (0.235, 0.82, 0.74), 0.18, 0.085, 0.12), ((0.235, 0.82, 0.74), (0.235, 0.12, 0.72), 0.08, 0.055, 0.04), ((0.235, 0.12, 0.72), (0.235, 0.05, 0.8), 0.07, 0.075, 0.03),
                       ((0.23, 1.5, -0.86), (0.24, 0.98, -0.72), 0.27, 0.12, 0.12), ((0.24, 0.98, -0.72), (0.24, 0.74, -1.0), 0.11, 0.07, 0.05), ((0.24, 0.74, -1.0), (0.24, 0.12, -0.9), 0.068, 0.052, 0.04), ((0.24, 0.12, -0.9), (0.24, 0.05, -0.82), 0.066, 0.075, 0.03),
                       ((0, 1.75, -1.2), (0, 1.58, -1.32), 0.07, 0.04, 0.06)):
    body = melt(body, cap(a, b, ra, rb), k)
body = melt(body, cap((0.15, 2.32, 1.45), (0.36, 2.42, 1.33), 0.055, 0.03), 0.05)  # ears
u = np.array([0.80, 0.52, -0.30]); u /= np.linalg.norm(u); n = np.array([-0.42, 0.80, 0.30]); n -= u * (n @ u); n /= np.linalg.norm(n); v = np.cross(n, u); T = np.stack([u, n, v], -1)
C = np.array([0.80, 2.66, 1.36]); horn = cap((0.1, 2.33, 1.56), (0.5, 2.44, 1.5), 0.055, 0.05); horn = melt(horn, egg(C, (0.44, 0.05, 0.30), turn=T), 0.06)
for a, l in ((-1.25, 0.32), (-0.75, 0.34), (-0.3, 0.33), (0.12, 0.31), (0.55, 0.3), (1.0, 0.3), (1.5, 0.3)):  # points around the palm
    e = C + u * 0.36 * np.cos(a) + v * 0.24 * np.sin(a); t = e + (u * np.cos(a) + v * np.sin(a) * 0.9 + n * 0.45) * l; horn = melt(horn, cap(e, t, 0.05, 0.022), 0.05)
for a in ((0.62, 2.45, 1.9), (0.42, 2.5, 1.98)):  # brow tines
    horn = melt(horn, cap((0.5, 2.44, 1.52), a, 0.042, 0.02), 0.04)
eye = np.linalg.norm(M - np.array([0.155, 2.17, 1.72], 'f'), axis=-1) - 0.034
F = np.minimum(np.minimum(body, horn), eye)

# surface nets: one point in every cell that the surface crosses, one square for every edge it crosses
S = F < 0; c = np.zeros(tuple(k - 1 for k in F.shape), int); corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; cut = lambda o: tuple(slice(o[a], F.shape[a] - 1 + o[a]) for a in range(3))
for o in corner: c += S[cut(o)]
cells = np.argwhere((c > 0) & (c < 8)); idx = -np.ones(c.shape, int); idx[tuple(cells.T)] = np.arange(len(cells)); acc = np.zeros((len(cells), 3)); cnt = np.zeros(len(cells))
for a in corner:
    for ax in range(3):
        if a[ax]: continue
        b = list(a); b[ax] = 1; fa = F[tuple((cells + a).T)]; fb = F[tuple((cells + b).T)]; on = (fa < 0) != (fb < 0); t = np.where(on, fa / np.where(on, fa - fb, 1), 0); p = cells + np.array(a, float); p[:, ax] += t; acc[on] += p[on]; cnt[on] += 1
V = LO + acc / cnt[:, None] * H; quads = []
for ax in range(3):
    lo = [slice(None)] * 3; hi = [slice(None)] * 3; lo[ax] = slice(0, -1); hi[ax] = slice(1, None); a, b = S[tuple(lo)], S[tuple(hi)]; o1, o2 = [k for k in range(3) if k != ax]
    e = np.argwhere(a != b); e = e[(e[:, o1] > 0) & (e[:, o2] > 0) & (e[:, o1] < F.shape[o1] - 1) & (e[:, o2] < F.shape[o2] - 1)]
    d1 = np.eye(3, dtype=int)[o1]; d2 = np.eye(3, dtype=int)[o2]; g = lambda q: idx[tuple(q.T)]; q = np.stack([g(e - d1 - d2), g(e - d2), g(e), g(e - d1)], 1); inside = a[tuple(e.T)]; flip = inside if ax != 1 else ~inside; q[~flip] = q[~flip][:, ::-1]; quads.append(q)
Q = np.concatenate(quads); I = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); fn = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]); N = np.zeros_like(V)
for k in range(3): np.add.at(N, I[:, k], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
pick = lambda A: A[tuple(cells.T)]; isH = pick(horn) < pick(body) - 0.004; isE = pick(eye) < pick(body); hexa = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[:, None]; rnd = np.random.default_rng(4).random(len(V)); y, z = V[:, 1], V[:, 2]
col = mix(hexa('#4e3220')[None], hexa('#2a1a0f'), (1.75 - y) / 0.5); col = mix(col, hexa('#a08a72'), (0.95 - y) / 0.25 * (np.abs(V[:, 0]) > 0.1)); col = mix(col, hexa('#5f4632'), (z - 1.95) / 0.25); col = mix(col, hexa('#1a1512'), (0.13 - y) / 0.03); col = mix(col, hexa('#2a1a12'), (z - 2.42) / 0.05)
col[isH] = mix(hexa('#c7a878')[None], hexa('#eadcbd'), (np.abs(V[:, 0]) - 0.6)[isH] / 0.6); col *= (0.86 + 0.28 * rnd)[:, None]; col[isE] = 0.004
C0 = np.concatenate([np.clip(col, 0, 1), np.ones((len(V), 1))], 1); raw = b''; views = []; acc = []
for arr, comp, typ, tgt in ((V.astype('<f4'), 5126, 'VEC3', 34962), (N.astype('<f4'), 5126, 'VEC3', 34962), (C0.astype('<f4'), 5126, 'VEC4', 34962), (I.astype('<u4').reshape(-1), 5125, 'SCALAR', 34963)):
    views.append(dict(buffer=0, byteOffset=len(raw), byteLength=arr.nbytes, target=tgt)); a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr), type=typ)
    if len(acc) == 0: a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
    acc.append(a); raw += arr.tobytes()
json.dump(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name='moose')], meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, COLOR_0=2), indices=3, material=0)])], materials=[dict(name='moose', pbrMetallicRoughness=dict(roughnessFactor=0.9, metallicFactor=0))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(raw), uri='data:application/octet-stream;base64,' + base64.b64encode(raw).decode())]), open(sys.argv[1], 'w')); print(len(V), 'points', len(I), 'triangles')
