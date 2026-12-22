"""Grows the street trees: a tapering, forking trunk and a crown of leafy twigs.  python3 -I build_trees.py <folder with cluster_*.png>
Shading is prepared here: leaves deep in the crown are darker, and every twig is lit as part of a round crown."""
import json, math, os, random, sys
import numpy as np
OUT = sys.argv[1]


def tube(P0, P1, r0, r1, seg, acc, col):
    P, N, C, I = acc; a = P1 - P0; a = a / np.linalg.norm(a); u = np.cross(a, [0.3, 0.1, 1.0]); u /= np.linalg.norm(u); v = np.cross(a, u); b = len(P)
    for c, r, k in ((P0, r0, 0.75), (P1, r1, 1.0)):
        for i in range(seg):
            t = i / seg * math.tau; n = u * math.cos(t) + v * math.sin(t); P.append(c + n * r); N.append(n); C.append(np.array(col) * k * (0.85 + 0.15 * math.cos(3 * t)))
    for i in range(seg):
        j = (i + 1) % seg; I += [b + i, b + j, b + seg + i, b + j, b + seg + j, b + seg + i]


def tree(seed, H=6.4, R=2.5, cards=230, size=1.25):
    rnd = random.Random(seed); W = ([], [], [], []); L = ([], [], [], [], []); bark = (0.16, 0.115, 0.085); tips = []
    centre = np.array([0, H * 0.66, 0])

    def grow(p, d, l, r, depth):
        q = p + d * l; tube(p, q, r, r * 0.68, 7 if depth > 2 else 5 if depth > 1 else 4, W, bark)
        if depth == 0:
            tips.append(q); return
        for i in range(3 if depth > 1 else 2):
            a = rnd.random() * math.tau; s = 0.45 + rnd.random() * 0.35; n = d + np.array([math.cos(a) * s, 0.12, math.sin(a) * s]); grow(q - d * l * 0.12 * i, n / np.linalg.norm(n), l * (0.62 + rnd.random() * 0.14), r * 0.6, depth - 1)
    trunk = np.array([0.0, 0, 0]); d = np.array([0.03, 1, 0.02]); tube(trunk, trunk + [0, 0.35, 0], 0.26, 0.17, 8, W, bark); grow(np.array([0, 0.3, 0.0]), d / np.linalg.norm(d), 2.15, 0.16, 3)
    lumps = [(centre + [math.cos(i * 2.4) * R * 0.52, (rnd.random() - 0.42) * H * 0.34, math.sin(i * 2.4) * R * 0.52], R * (0.5 + rnd.random() * 0.18)) for i in range(8)] + [(centre + [0, H * 0.14, 0], R * 0.62)]
    for k in range(cards):
        c, r = lumps[k % len(lumps)]; v = np.array([rnd.gauss(0, 1) for _ in range(3)]); v /= np.linalg.norm(v); f = 0.72 + 0.28 * rnd.random(); p = c + v * r * f; p[1] = max(p[1], H * 0.4 + rnd.random() * 0.3)
        out = p - centre; depth = min(1, np.linalg.norm(out / [R, H * 0.36, R])); n = out / (np.linalg.norm(out) + 1e-6); n = n * 0.75 + v * 0.45 + [0, 0.25, 0]; n /= np.linalg.norm(n)
        face = v * 0.7 + np.array([rnd.gauss(0, 0.6), rnd.gauss(0, 0.5), rnd.gauss(0, 0.6)]); face /= np.linalg.norm(face); a = np.cross(face, [rnd.random(), rnd.random() + 0.2, rnd.random()]); a /= np.linalg.norm(a); b = np.cross(face, a); s = size * (0.75 + rnd.random() * 0.5) / 2
        shade = (0.42 + 0.58 * depth ** 1.5) * (0.78 + 0.3 * (p[1] - H * 0.4) / (H * 0.6)); col = np.array([1.0, 1.0, 0.92]) * min(1, shade); i0 = len(L[0])
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = p + (a * x + b * y) * s; m = n * 0.8 + (q - p) / s * 0.25; L[0].append(q); L[1].append(m / np.linalg.norm(m)); L[2].append(col); L[4].append(((x + 1) / 2, (y + 1) / 2))
        L[3].extend([i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3])
    return W, L


def write(name, season, W, L):
    buf = bytearray(); V, A = [], []

    def push(a, t, ty, ct, mm=False):
        a = np.asarray(a); V.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=t)); buf.extend(a.tobytes()); d = dict(bufferView=len(V) - 1, componentType=ct, count=len(a), type=ty)
        if mm:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        A.append(d); return len(A) - 1
    f = lambda x: np.asarray(x, np.float32); at = lambda M: dict(POSITION=push(f(M[0]), 34962, 'VEC3', 5126, True), NORMAL=push(f(M[1]), 34962, 'VEC3', 5126), COLOR_0=push(f(M[2]), 34962, 'VEC3', 5126)); ix = lambda M: push(np.asarray(M[3], np.uint32), 34963, 'SCALAR', 5125)
    p1 = dict(material=0, attributes=at(W), indices=ix(W)); a2 = at(L); a2['TEXCOORD_0'] = push(f(L[4]), 34962, 'VEC2', 5126); p2 = dict(material=1, attributes=a2, indices=ix(L))
    doc = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name=name)], meshes=[dict(primitives=[p1, p2])], materials=[dict(name='bark', pbrMetallicRoughness=dict(roughnessFactor=0.95, metallicFactor=0)), dict(name='leafcard', doubleSided=True, alphaMode='MASK', alphaCutoff=0.45, pbrMetallicRoughness=dict(roughnessFactor=0.8, metallicFactor=0, baseColorTexture=dict(index=0)))],
               textures=[dict(source=0, sampler=0)], images=[dict(uri=f'cluster_{season}.png')], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], accessors=A, bufferViews=V, buffers=[dict(byteLength=len(buf), uri=name + '.bin')])
    open(os.path.join(OUT, name + '.bin'), 'wb').write(buf); open(os.path.join(OUT, name + '.gltf'), 'w').write(json.dumps(doc)); print(name, (len(W[3]) + len(L[3])) // 3)


for season, seed in (('summer', 5), ('fall', 11), ('cherry', 23)):
    write('tree_' + season, season, *tree(seed, *((5.4, 2.6) if season == 'cherry' else ())))
