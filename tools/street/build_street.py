"""Builds the Toronto street buildings from Quaternius' Downtown City MegaKit (CC0) plus our own shops.

  python3 -I build_street.py <kit glTF folder> <sign_atlas.json> <out.gltf> <toronto|canada>

Each building is one named node made of a handful of materials shared by the whole street:
  brick, trim, metal   the kit's tiling pictures, tinted through vertex colours
  window               upper-floor glass; the game draws a shaded room behind it
  shopglass            clear shop glass
  signs                one picture with every (made-up) shop name
  plain, inside, lamp  untextured surfaces: painted wood, lit shop interiors, light bulbs
Fronts face +Z at z = 0, x runs along the pavement, metres everywhere.
"""
import json, math, os, random, struct, sys
import numpy as np

KIT, ATLAS, OUT, SET = sys.argv[1:5]
SIGNS = json.load(open(ATLAS))
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
MATS = {'MI_RedBrick': 'brick', 'MI_RedBrick_Pale': 'brick', 'MI_Trim': 'trim', 'MI_Trim_Green': 'trim', 'MI_Trim_Dark': 'trimdark', 'MI_Trim_MetalConcrete': 'metal', 'MI_Glass': 'window'}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c])


_cache = {}


def piece(name):
    if name in _cache:
        return _cache[name]
    j = json.load(open(os.path.join(KIT, name + '.gltf')))
    raw = open(os.path.join(KIT, j['buffers'][0]['uri']), 'rb').read()

    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        t, n = np.dtype(CT[a['componentType']]), NC[a['type']]
        off, st = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or t.itemsize * n
        return np.array([np.frombuffer(raw, t, n, off + st * k) for k in range(a['count'])]).reshape(a['count'], n)
    out = []
    for p in j['meshes'][0]['primitives']:
        m = MATS.get(j['materials'][p['material']]['name'])
        if m:
            at = p['attributes']
            out.append((m, acc(at['POSITION']).astype(float), acc(at['NORMAL']).astype(float), acc(at['TEXCOORD_0']).astype(float), acc(p['indices']).ravel().astype(int)))
    _cache[name] = out
    return out


class Mesh:
    def __init__(s, seed):
        s.p = {}; s.rnd = random.Random(seed)

    def add(s, mat, P, N, U, C, I):
        d = s.p.setdefault(mat, dict(P=[], N=[], U=[], C=[], I=[], n=0))
        P = np.asarray(P, float); n = len(P); C = np.asarray(C, float)
        d['P'].append(P); d['N'].append(np.asarray(N, float)); d['U'].append(np.zeros((n, 2)) if U is None else np.asarray(U, float))
        d['C'].append(np.tile(C, (n, 1)) if C.ndim == 1 else C); d['I'].append(np.asarray(I, int) + d['n']); d['n'] += n

    def kit(s, name, x=0, y=0, z=0, ry=0, sx=1, sy=1, sz=1, tint=None):
        c, sn = math.cos(ry), math.sin(ry); tint = tint or {}
        for m, P, N, U, I in piece(name):
            col = lin(tint.get(m, '#ffffff'))
            ao = np.clip(1.0 + (P[:, 2] + 0.02) * 1.6, 0.55, 1.0) if m != 'window' else np.ones(len(P))  # recesses are darker
            Q = P * [sx, sy, sz]; M = N / [sx, sy, sz]; M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9
            R = np.stack([Q[:, 0] * c + Q[:, 2] * sn + x, Q[:, 1] + y, -Q[:, 0] * sn + Q[:, 2] * c + z], 1)
            K = np.stack([M[:, 0] * c + M[:, 2] * sn, M[:, 1], -M[:, 0] * sn + M[:, 2] * c], 1)
            s.add('trim' if m == 'trimdark' else m, R, K, U, ao[:, None] * col, I if sx * sy * sz > 0 else I.reshape(-1, 3)[:, ::-1].ravel())

    def quad(s, mat, a, b, c, d, col, uv=None):  # counter-clockwise
        a, b, c, d = (np.asarray(v, float) for v in (a, b, c, d))
        n = np.cross(b - a, d - a); n /= np.linalg.norm(n) + 1e-9
        s.add(mat, [a, b, c, d], [n] * 4, uv or [(0, 0), (1, 0), (1, 1), (0, 1)], col if not isinstance(col, str) else lin(col), [0, 1, 2, 0, 2, 3])

    def box(s, mat, x0, x1, y0, y1, z0, z1, col, skip=''):
        c = lin(col) if isinstance(col, str) else np.asarray(col)
        F = {'f': ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), 'b': ((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)),
             'l': ((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)), 'r': ((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)),
             't': ((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)), 'd': ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1))}
        for k, q in F.items():
            if k not in skip:
                s.quad(mat, *q, c)

    def lathe(s, mat, prof, x, y, z, col, seg=8, sx=1, sz=1, rx=0):  # prof: [(radius, height)]
        c = lin(col) if isinstance(col, str) else np.asarray(col)
        P, N, I = [], [], []
        for i, (r, h) in enumerate(prof):
            a, b = prof[max(0, i - 1)], prof[min(len(prof) - 1, i + 1)]; dr, dh = b[0] - a[0], b[1] - a[1]
            for k in range(seg + 1):
                t = k / seg * math.tau; P.append((math.cos(t) * r * sx, h, math.sin(t) * r * sz)); n = np.array((math.cos(t) * dh, -dr, math.sin(t) * dh)); N.append(n / (np.linalg.norm(n) + 1e-9))
        for i in range(len(prof) - 1):
            for k in range(seg):
                q = i * (seg + 1) + k; I += [q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2]
        P, N = np.array(P), np.array(N)
        if rx:
            c0, s0 = math.cos(rx), math.sin(rx)
            for A in (P, N):
                A[:, 1], A[:, 2] = A[:, 1] * c0 - A[:, 2] * s0, A[:, 1] * s0 + A[:, 2] * c0
        s.add(mat, P + [x, y, z], N, None, c, I)

    def ball(s, mat, x, y, z, r, col, seg=6, sy=1):
        s.lathe(mat, [(0.02 * r, -r * sy), (0.75 * r, -0.66 * r * sy), (r, 0), (0.75 * r, 0.66 * r * sy), (0.02 * r, r * sy)], x, y, z, col, seg)

    def sign(s, i, x0, x1, y0, y1, z):  # the name, centred, never stretched
        e = SIGNS[i % len(SIGNS)]; w, h = x1 - x0, y1 - y0
        cw = min(w, h * 8); cx = (x0 + x1) / 2; u0, v0, u1, v1 = e['uv']; f = min(1, w / (h * 8)); um = (u0 + u1) / 2; hw = (u1 - u0) / 2 * f
        if w > cw:
            s.quad('plain', (x0, y0, z - 0.004), (x1, y0, z - 0.004), (x1, y1, z - 0.004), (x0, y1, z - 0.004), e['bg'])
        s.quad('signs', (cx - cw / 2, y0, z), (cx + cw / 2, y0, z), (cx + cw / 2, y1, z), (cx - cw / 2, y1, z), '#ffffff', [(um - hw, v1), (um + hw, v1), (um + hw, v0), (um - hw, v0)])


SKINS = ['#e8b996', '#c98d62', '#8a5a3a', '#f0cbb0', '#5e3b28']
CLOTH = ['#2f5d8a', '#b23a34', '#e9e4d8', '#3f6b4a', '#444a55', '#d9a441', '#7a4e7e', '#20242b']


def person(m, x, y, z, mat='inside', sit=False, apron=None):
    r = m.rnd; skin, top, leg, hair = r.choice(SKINS), r.choice(CLOTH), r.choice(['#2b3340', '#6b6257', '#1f2126', '#46566b']), r.choice(['#2a1c14', '#5b3a22', '#c79a5a', '#1a1a1c', '#8a8580'])
    if sit:
        y -= 0.42
    else:
        for d in (-0.09, 0.09):
            m.lathe(mat, [(0.06, 0), (0.075, 0.45), (0.095, 0.88)], x + d, y, z, leg, 6)
    m.lathe(mat, [(0.15, 0.84), (0.165, 1.0), (0.2, 1.3), (0.17, 1.43), (0.06, 1.48), (0.055, 1.56)], x, y, z, apron or top, 8, 1.05, 0.62)
    for d in (-1, 1):
        m.lathe(mat, [(0.045, -0.52), (0.05, -0.25), (0.06, 0)], x + d * 0.235, y + 1.38, z + 0.03, top if sit else skin, 5, rx=-0.5 if sit else -0.15)
    m.ball(mat, x, y + 1.66, z + 0.01, 0.115, skin, 8, 1.15); m.ball(mat, x, y + 1.71, z - 0.025, 0.122, hair, 8, 0.95)


GOODS = {
    'cafe': ['#8a5a36', '#d9c9ae', '#5b3a24', '#c8102e', '#efe6d2'], 'bakery': ['#d49a4e', '#c07f36', '#e6bd7a', '#a9672c', '#f0dcb0'],
    'books': ['#a3322b', '#2d5d86', '#d8a23a', '#3f6b4a', '#6d4a7a', '#efe6d2', '#26303c'], 'grocer': ['#d9402b', '#e8a62c', '#6fa044', '#f0c93d', '#8fb84f', '#c65a8a'],
    'clothes': ['#3a5a78', '#b6493d', '#e8dfce', '#50634f', '#caa06a', '#2b2e35'], 'records': ['#e06c2c', '#2a9d8f', '#e9c46a', '#264653', '#c8102e'],
}


def interior(m, x0, x1, H, kind, depth=4.2):
    """A real, shallow shop: floor, walls with light falling off, shelves full of goods, counter, lamps, people."""
    r = m.rnd; z0, z1 = -depth, -0.3; wall = {'cafe': '#c99a67', 'bakery': '#e2c79c', 'books': '#8d5f3c', 'grocer': '#d9d2b8', 'clothes': '#e3dccf', 'records': '#a3664a'}[kind]
    warm = np.array([1.0, 0.86, 0.66])
    lamps = [(x0 + (i + 0.5) * (x1 - x0) / max(2, round((x1 - x0) / 1.9)), H - 0.95, -1.5) for i in range(max(2, round((x1 - x0) / 1.9)))]

    def lit(p):
        return 0.22 + sum(0.95 / (1.0 + 0.9 * ((p[0] - l[0]) ** 2 + (p[1] - l[1]) ** 2 + (p[2] - l[2]) ** 2)) for l in lamps)

    def grid(o, du, dv, nu, nv, col, n):  # wall whose brightness follows the lamps
        o, du, dv = np.array(o, float), np.array(du, float), np.array(dv, float); c = lin(col); P, C, I = [], [], []
        for b in range(nv + 1):
            for a in range(nu + 1):
                p = o + du * a / nu + dv * b / nv; P.append(p); C.append(np.minimum(c * warm * lit(p), 1.6))
        for b in range(nv):
            for a in range(nu):
                q = b * (nu + 1) + a; I += [q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1]
        m.add('inside', P, [n] * len(P), None, np.array(C), I)

    def ibox(xa, xb, ya, yb, za, zb, col, skip='bd'):
        m.box('inside', xa, xb, ya, yb, za, zb, lin(col) * warm * min(1.5, lit(((xa + xb) / 2, (ya + yb) / 2, zb))), skip)
    W = x1 - x0
    grid((x0, 0.12, z1), (W, 0, 0), (0, 0, z0 - z1), 6, 3, '#7a5233' if kind != 'grocer' else '#b9b2a2', (0, 1, 0))
    grid((x0, 0.12, z0), (W, 0, 0), (0, H - 0.12, 0), 8, 4, wall, (0, 0, 1))
    grid((x0, 0.12, z1), (0, 0, z0 - z1), (0, H - 0.12, 0), 3, 3, wall, (1, 0, 0))
    grid((x1, 0.12, z0), (0, 0, z1 - z0), (0, H - 0.12, 0), 3, 3, wall, (-1, 0, 0))
    grid((x0, H, z0), (W, 0, 0), (0, 0, z1 - z0), 4, 2, '#4a3a2e', (0, -1, 0))
    # shelves along the back wall
    goods = GOODS[kind]; n = max(2, int(W / 1.25)); sw = (W - 0.3) / n
    for k in range(n):
        a = x0 + 0.15 + k * sw + 0.05; b = a + sw - 0.1
        if kind == 'clothes' and k % 2:
            m.box('inside', a + 0.1, b - 0.1, 1.72, 1.75, z0 + 0.35, z0 + 0.38, '#c9b18a')
            for q in range(9):
                cx = a + 0.15 + (b - a - 0.3) * q / 8; ibox(cx - 0.035, cx + 0.035, 0.85 + r.random() * 0.2, 1.7, z0 + 0.14, z0 + 0.58, r.choice(goods), 'bd')
            continue
        ibox(a, b, 0.12, 2.35, z0 + 0.02, z0 + 0.08, '#5a3b25', 'bdlr')
        for y in (0.2, 0.72, 1.22, 1.7, 2.12):
            ibox(a, b, y, y + 0.04, z0 + 0.04, z0 + 0.4, '#8a5f3c', 'b')
            x = a + 0.03
            while x < b - 0.08:
                w = {'books': 0.045, 'records': 0.11, 'grocer': 0.13}.get(kind, 0.1) * (0.8 + r.random() * 0.8); h = (0.3 if kind == 'books' else 0.2) * (0.75 + r.random() * 0.4)
                if r.random() < 0.9:
                    ibox(x, min(b, x + w * 0.9), y + 0.04, y + 0.04 + h, z0 + 0.1, z0 + 0.34, r.choice(goods), 'bd')
                x += w
    # window display and counter
    if kind in ('cafe', 'bakery'):
        cx0, cx1 = x0 + 0.5, x0 + 0.5 + min(3.0, W * 0.5)
        ibox(cx0, cx1, 0.12, 1.0, -2.75, -2.15, '#6b4428', 'b'); ibox(cx0 - 0.05, cx1 + 0.05, 1.0, 1.06, -2.8, -2.1, '#e9e0cf', 'b')
        for q in range(int((cx1 - cx0) / 0.2)):
            m.ball('inside', cx0 + 0.12 + q * 0.2, 1.13, -2.3, 0.075, lin(r.choice(GOODS['bakery'])) * warm * 1.1, 6, 0.75)
        person(m, (cx0 + cx1) / 2 + 0.3, 0.12, -3.1, apron='#7a1520')
        for t in range(int((W - 1.2) / 2.2) + 1):
            tx = x0 + 1.0 + t * 2.2 + r.random() * 0.3
            if tx > x1 - 0.6:
                break
            m.lathe('inside', [(0.2, 0.12), (0.04, 0.16), (0.04, 0.84), (0.36, 0.86), (0.36, 0.89), (0.0, 0.9)], tx, 0, -1.05, lin('#5b3a24') * warm, 10)
            m.lathe('inside', [(0.03, 0.9), (0.04, 0.99), (0.0, 0.99)], tx + 0.1, 0, -1.0, '#ffffff', 6)
            for d in (-0.62, 0.62):
                if r.random() < 0.62:
                    person(m, tx + d, 0.12, -1.15, sit=True)
                m.lathe('inside', [(0.19, 0.12), (0.19, 0.55), (0.0, 0.56)], tx + d, 0, -1.15, lin('#2b2320'), 6)
    else:
        for t in range(int(W / 1.7)):
            tx = x0 + 0.9 + t * 1.7
            if tx > x1 - 0.7:
                break
            ibox(tx - 0.55, tx + 0.55, 0.12, 0.7, -1.25, -0.6, '#7a5233', 'b')
            for q in range(12):
                gx, gz = tx - 0.45 + (q % 6) * 0.18, -1.05 + (q // 6) * 0.26; col = r.choice(goods)
                if kind == 'grocer':
                    m.ball('inside', gx, 0.76, gz, 0.085, lin(col) * warm * 1.15, 6)
                else:
                    ibox(gx - 0.075, gx + 0.075, 0.7, 0.75 + r.random() * 0.22, gz - 0.08, gz + 0.08, col, 'bd')
        person(m, x0 + W * (0.25 + r.random() * 0.5), 0.12, -2.1)
        if r.random() < 0.6:
            person(m, x0 + W * r.uniform(0.15, 0.85), 0.12, -2.7)
    for l in lamps:
        m.box('inside', l[0] - 0.008, l[0] + 0.008, l[1] + 0.12, H, l[2] - 0.008, l[2] + 0.008, '#111111', 'td')
        m.lathe('inside', [(0.17, 0.0), (0.12, 0.1), (0.03, 0.17), (0.0, 0.18)], l[0], l[1], l[2], '#30302e', 8); m.ball('lamp', l[0], l[1] - 0.02, l[2], 0.1, '#ffdca0', 8)


def shop(m, x0, x1, kind, sign, frame='#1d2a2c', awning=None, H=4.0, stripes=None, lanterns=True):
    """Shopfront between two piers: panelled base, big panes, recessed door, name board or awning."""
    W = x1 - x0; top, base = 3.02, 0.52; f = frame; r = m.rnd
    door = x0 + (0.62 if r.random() < 0.5 else W - 1.62) if W > 4.2 else x0 + W / 2 - 0.5
    interior(m, x0, x1, top + 0.25, kind)
    # frame
    for a, b in ((x0, door), (door + 1.0, x1)):
        if b - a < 0.1:
            continue
        m.box('plain', a, b, 0, base, -0.32, -0.08, f, 'bd'); m.box('plain', a, b, base, base + 0.07, -0.34, -0.02, f, 'bd')
        k = max(1, round((b - a) / 1.45))
        for q in range(k):
            pa, pb = a + (b - a) * q / k + 0.09, a + (b - a) * (q + 1) / k - 0.09
            if pb - pa > 0.2:
                m.box('plain', pa, pb, 0.12, base - 0.09, -0.09, -0.055, [min(1, c * 1.5 + 0.004) for c in lin(f)], 'b')
        for q in range(k + 1):
            c = a + (b - a) * q / k; m.box('plain', c - 0.04, c + 0.04, base, top, -0.24, -0.08, f, 'btd')
        m.box('plain', a, b, 2.42, 2.48, -0.22, -0.09, f, 'b')
        m.quad('shopglass', (a, base, -0.16), (b, base, -0.16), (b, top, -0.16), (a, top, -0.16), '#ffffff')
    # recessed door
    d0, d1, dz = door, door + 1.0, -0.62
    for c in (d0, d1):
        m.box('plain', c - 0.05, c + 0.05, 0, top, dz - 0.05, -0.08, f, 'td')
    m.box('plain', d0, d1, 2.2, 2.3, dz - 0.06, dz + 0.04, f); m.box('plain', d0 + 0.05, d1 - 0.05, 0.03, 0.42, dz - 0.03, dz + 0.03, f)
    for c in (d0 + 0.05, d1 - 0.15):
        m.box('plain', c, c + 0.1, 0.03, 2.2, dz - 0.03, dz + 0.03, f)
    m.box('plain', d1 - 0.2, d1 - 0.16, 0.85, 1.35, dz + 0.05, dz + 0.09, '#c9a35a')
    m.quad('shopglass', (d0 + 0.1, 0.42, dz), (d1 - 0.1, 0.42, dz), (d1 - 0.1, top, dz), (d0 + 0.1, top, dz), '#ffffff')
    m.box('plain', d0, d1, 0.0, 0.03, dz, 0.02, '#8d8a84')
    # head beam and name board
    m.box('plain', x0, x1, top, H - 0.12, -0.3, 0.0, f, 'b'); m.box('plain', x0 - 0.02, x1 + 0.02, H - 0.16, H - 0.02, -0.1, 0.18, f, 'b'); m.box('plain', x0, x1, top, top + 0.07, -0.1, 0.07, f, 'b')
    e = SIGNS[sign % len(SIGNS)]
    if awning:
        y1, y0, z1 = 3.62, 2.86, 1.35; n = max(6, round(W / 0.34)); a0, a1 = lin(awning), lin(stripes or awning)
        for q in range(n):
            xa, xb = x0 + 0.06 + (W - 0.12) * q / n, x0 + 0.06 + (W - 0.12) * (q + 1) / n; c = a0 if q % 2 == 0 else a1
            m.quad('plain', (xa, y0, z1), (xb, y0, z1), (xb, y1, 0.02), (xa, y1, 0.02), c); m.quad('plain', (xb, y0, z1 - 0.01), (xa, y0, z1 - 0.01), (xa, y1, 0.0), (xb, y1, 0.0), c * 0.45)
        for x, s in ((x0 + 0.06, 1), (x1 - 0.06, -1)):
            P = [(x, y0, z1), (x, y1, 0.02), (x, y0, 0.02)]; m.add('plain', P, [(-s, 0, 0)] * 3, None, a0 * 0.8, [0, 1, 2, 0, 2, 1])
        m.sign(sign, x0 + 0.06, x1 - 0.06, y0 - 0.36, y0, z1 + 0.012); m.box('plain', x0 + 0.06, x1 - 0.06, y0 - 0.36, y0, z1 - 0.02, z1, e['bg'], 'f')
    else:
        m.box('plain', x0 + 0.15, x1 - 0.15, 3.16, 3.78, 0.0, 0.07, e['bg'], 'b'); m.sign(sign, x0 + 0.2, x1 - 0.2, 3.2, 3.74, 0.076)
        if lanterns:
            for q in range(max(2, round(W / 2.2))):
                lx = x0 + (q + 0.5) * W / max(2, round(W / 2.2)); m.box('plain', lx - 0.012, lx + 0.012, 3.96, 3.985, 0.0, 0.5, '#15181a'); m.lathe('plain', [(0.14, 0), (0.05, 0.12), (0.02, 0.2)], lx, 3.8, 0.5, '#15181a', 8); m.ball('lamp', lx, 3.81, 0.5, 0.055, '#ffdca0', 6)


def pier(m, x, w, tint, H=4.0, mat='stone'):
    if mat == 'stone':
        m.box('plain', x - w / 2 - 0.04, x + w / 2 + 0.04, 0, 0.5, -0.4, 0.1, tint, 'b'); m.kit('Trim_Column_Center', x, 0.5, -0.25, sx=w / 0.67, sy=(H - 0.9) / 3, tint={'trim': tint}); m.box('plain', x - w / 2 - 0.05, x + w / 2 + 0.05, H - 0.42, H, -0.4, 0.13, tint, 'b')
    else:
        m.box('plain', x - w / 2, x + w / 2, 0, H, -0.4, 0.05, tint, 'b')


def flowers(m, x, y, w=1.5, reds=('#c8102e', '#e23b4a', '#d4243c')):
    r = m.rnd; m.box('plain', x - w / 2, x + w / 2, y, y + 0.2, 0.04, 0.32, '#2a2522')
    for q in range(int(w * 11)):
        a = x + (r.random() - 0.5) * w; m.ball('plain', a, y + 0.24 + r.random() * 0.12, 0.18 + (r.random() - 0.5) * 0.22, 0.1 + r.random() * 0.05, r.choice(['#3f7a2e', '#528f38', '#356627']), 5)
    for q in range(int(w * 14)):
        a = x + (r.random() - 0.5) * (w + 0.1); m.ball('plain', a, y + 0.3 + r.random() * 0.17, 0.2 + (r.random() - 0.45) * 0.3, 0.055 + r.random() * 0.025, r.choice(reds), 5)
    for q in range(int(w * 10)):
        a = x + (r.random() - 0.5) * w; m.ball('plain', a, y + 0.1 - r.random() * 0.3, 0.34, 0.05 + r.random() * 0.03, r.choice(['#4a8232', '#5d963c', '#3f7a2e']), 5)


def shell(m, W, top, side='brick', D=12, tint=None, roof='#6f6d69', from_y=0):
    """Side walls, back and roof."""
    y = from_y
    while y < top - 0.01:
        h = min(3, top - y)
        for k in range(int(D / 2)):
            for x, ry in ((W / 2, math.pi / 2), (-W / 2, -math.pi / 2)):
                m.kit('Brick_Plain_3' if side == 'brick' else 'Trim_Plain_3', x, y, -1 - k * 2, ry, sy=h / 3, tint=tint)
        y += h
    m.quad('plain', (W / 2, from_y, -D), (-W / 2, from_y, -D), (-W / 2, top, -D), (W / 2, top, -D), '#8a7a6c')
    m.quad('plain', (-W / 2, top - 0.05, 0), (W / 2, top - 0.05, 0), (W / 2, top - 0.05, -D), (-W / 2, top - 0.05, -D), roof)
    r = m.rnd
    for q in range(2):
        x, z = (r.random() - 0.5) * (W - 4), -4 - r.random() * 5; m.box('plain', x - 0.9, x + 0.9, top, top + 1.1, z - 0.7, z + 0.7, '#b9bcbd', 'd'); m.box('plain', x - 0.75, x + 0.75, top + 1.1, top + 1.2, z - 0.55, z + 0.55, '#55595c', 'd')


def row(m, name, W, w, y, tint, sy=1, skip=()):
    n = round(W / w)
    for k in range(n):
        if k not in skip:
            m.kit(name, -W / 2 + w * (k + 0.5), y, 0, sy=sy, tint=tint)


def cornice(m, name, W, y, tint, sy=1, D=12):
    row(m, name, W, 2, y, tint, sy)
    for k in range(3):  # returns round the corners
        for x, ry in ((W / 2, math.pi / 2), (-W / 2, -math.pi / 2)):
            m.kit(name, x, y, -1 - k * 2, ry, sy=sy, tint=tint)


def finish(m):
    return m


# ---------- the street ----------
def victorian(seed=1):
    m = Mesh(seed); W = 12; T = {'brick': '#ffffff', 'trim': '#efe3cc', 'trimdark': '#4c5a55', 'metal': '#46423c'}; g = 4.0
    shop(m, -5.7, 0.0 - 0.3, 'cafe', 0, '#26201d', awning='#7d1220'); shop(m, 0.3, 5.7, 'books', 1, '#1f3a35')
    for x in (-5.85, 0, 5.85):
        pier(m, x, 0.5, '#d8cbb2')
    row(m, 'Cornice_Metal_Center', W, 2, g - 0.05, T, 0.45)
    for f in range(3):
        row(m, 'Brick_Inset_Window_Curved' if f < 2 else 'Brick_Window_CurvedDouble', W, 4, g + 0.4 + f * 3.25, T, 3.25 / 3)
    for k in range(3):
        flowers(m, -4 + k * 4, g + 0.4 + 0.42, 1.9)
    top = g + 0.4 + 9.75; cornice(m, 'Cornice_Trim_Center', W, top, T); shell(m, W, top + 0.6, tint=T, from_y=0)
    return m


def narrow(seed=2):
    m = Mesh(seed); W = 8; T = {'brick': '#c98f78', 'trim': '#f1e7d6', 'trimdark': '#33423d', 'metal': '#3a3632'}; g = 4.0
    shop(m, -3.6, 3.6, 'bakery', 2, '#5b1a1c', awning='#c8102e', stripes='#f4ead8')
    for x in (-3.8, 3.8):
        pier(m, x, 0.42, '#e6dcc8')
    row(m, 'Cornice_Metal_Center', W, 2, g - 0.05, T, 0.4)
    for f in range(4):
        row(m, 'Brick_Window_Trim', W, 2, g + 0.35 + f * 3.1, T, 3.1 / 3)
    for x in (-3, -1, 1, 3):
        flowers(m, x, g + 0.44, 1.15, ('#e8e2f2', '#c48bd0', '#8f5bb0'))
    top = g + 0.35 + 12.4; cornice(m, 'Cornice_Trim_Center', W, top, T); shell(m, W, top + 0.6, tint=T)
    return m


def warehouse(seed=3):
    m = Mesh(seed); W = 16; T = {'brick': '#e2a188', 'trim': '#e9dcc4', 'trimdark': '#3d3a36', 'metal': '#2f3436'}; g = 4.0
    shop(m, -7.7, -0.3, 'grocer', 3, '#23362c', awning='#1f4a35', stripes='#efe6d2'); shop(m, 0.3, 7.7, 'cafe', 4, '#2b2320')
    for x in (-7.85, 0, 7.85):
        pier(m, x, 0.55, '#cdbd9f')
    row(m, 'Brick_Ornament_Horizontal', W, 2, g, T) if 'Brick_Ornament_Horizontal' in USED else row(m, 'Brick_Plain_1', W, 2, g - 0.02, T, 0.5)
    for f in range(4):
        row(m, 'Brick_Window_CurvedDouble', W, 4, g + 0.48 + f * 3.4, T, 3.4 / 3)
    for x in (-8, -4, 0, 4, 8):
        m.kit('Brick_Column_Small', x, g + 0.48, 0.0, sy=13.6 / 3, tint=T) if abs(x) < 8 else None
    top = g + 0.48 + 13.6; cornice(m, 'Cornice_Brick_Center', W, top, T); row(m, 'Cornice_Metal_Center', W, 2, top + 1.0, T, 0.35); shell(m, W, top + 1.0, tint=T)
    return m


def loft(seed=4):
    m = Mesh(seed); W = 16; T = {'brick': '#a9705e', 'trim': '#3f4446', 'trimdark': '#2c3032', 'metal': '#33393b'}; g = 4.0
    shop(m, -7.7, -2.6, 'clothes', 5, '#15181a'); shop(m, -2.2, 2.2, 'records', 6, '#15181a'); shop(m, 2.6, 7.7, 'cafe', 7, '#15181a', awning='#20252a')
    for x in (-7.85, -2.4, 2.4, 7.85):
        pier(m, x, 0.42, '#3a3f42', mat='metal')
    row(m, 'Cornice_Metal_Center', W, 2, g - 0.05, T, 0.5)
    for f in range(5):
        row(m, 'Metal_Window', W, 4, g + 0.45 + f * 3.3, T, 1.1)
    top = g + 0.45 + 16.5; cornice(m, 'Cornice_Metal_Center', W, top, T); shell(m, W, top + 0.7, tint=T)
    return m


def stone(seed=5):
    m = Mesh(seed); W = 14; T = {'brick': '#d9b79a', 'trim': '#f3ead9', 'trimdark': '#7f8c86', 'metal': '#41464a'}; g = 4.0
    shop(m, -6.7, -0.35, 'clothes', 8, '#24303f'); shop(m, 0.35, 6.7, 'bakery', 9, '#24303f', awning='#22324a')
    for x in (-6.85, 0, 6.85):
        pier(m, x, 0.6, '#e9dfcb')
    row(m, 'Cornice_Trim_Center', W, 2, g - 0.05, T, 0.6)
    for f in range(4):
        row(m, 'Trim_Window' if f != 1 else 'Brick_Window_Trim', W, 2, g + 0.55 + f * 3.2, T, 3.2 / 3)
    top = g + 0.55 + 12.8; cornice(m, 'Cornice_Trim_Center', W, top, T, 1.15); shell(m, W, top + 0.8, 'brick', tint=T)
    return m


def quoins(seed=6):
    m = Mesh(seed); W = 12; T = {'brick': '#f3b7a0', 'trim': '#f0e6d4', 'trimdark': '#52605c', 'metal': '#3a4245'}; g = 4.0
    shop(m, -5.7, 5.7, 'books', 10, '#5a2630')
    for x in (-5.85, 5.85):
        pier(m, x, 0.5, '#e4d8c0')
    row(m, 'Cornice_Trim_Center', W, 2, g - 0.05, T, 0.5)
    for f in range(3):
        row(m, 'Brick_RedWhite_DoubleWindow', W, 4, g + 0.45 + f * 3.3, T, 1.1)
    for k in range(3):
        flowers(m, -4 + k * 4, g + 0.5, 2.0)
    top = g + 0.45 + 9.9; cornice(m, 'Cornice_Metal_Center', W, top, T); shell(m, W, top + 0.7, tint=T)
    return m


def condo(seed=7, floors=9):
    m = Mesh(seed); W = 18; T = {'brick': '#8d8f92', 'trim': '#dcdcd8', 'trimdark': '#4a4f52', 'metal': '#5a6164'}; g = 4.0; R = '#e7e6e1'
    shop(m, -8.7, -3.2, 'cafe', 11, '#1b1e20', lanterns=False); shop(m, -2.8, 2.8, 'grocer', 12, '#1b1e20', lanterns=False); shop(m, 3.2, 8.7, 'clothes', 13, '#1b1e20', lanterns=False)
    for x in (-8.85, -3, 3, 8.85):
        pier(m, x, 0.4, '#c9c8c2', mat='metal')
    m.box('plain', -W / 2, W / 2, g - 0.02, g + 0.5, -1, 0.35, R)
    for f in range(floors):
        y = g + 0.5 + f * 3.2
        row(m, 'Metal_FullWindow', W, 2, y, T, 3.2 / 3)
        m.box('plain', -W / 2, W / 2, y - 0.12, y + 0.1, -0.3, 0.1, R, 'b')
        for bx in (-6, 0, 6):  # balconies, some skipped so the front is not a grid
            if m.rnd.random() < 0.82:
                m.box('plain', bx - 1.95, bx + 1.95, y - 0.14, y + 0.1, 0.0, 1.45, R)
                m.box('rail', bx - 1.92, bx + 1.92, y + 0.16, y + 1.12, 1.38, 1.41, '#a9c2c8'); m.box('plain', bx - 1.95, bx + 1.95, y + 1.12, y + 1.17, 1.36, 1.43, '#5a6063')
                for sx in (-1.93, 1.93):
                    m.box('rail', bx + sx - 0.015, bx + sx + 0.015, y + 0.16, y + 1.12, 0.05, 1.4, '#a9c2c8')
                if m.rnd.random() < 0.4:
                    m.ball('plain', bx + 1.2, y + 0.55, 0.9, 0.34, '#4c8a3a', 6, 1.2); m.box('plain', bx + 1.0, bx + 1.4, y + 0.1, y + 0.4, 0.7, 1.1, '#6b4a35')
    top = g + 0.5 + floors * 3.2; m.box('plain', -W / 2, W / 2, top, top + 1.0, -0.4, 0.15, R)
    for x in (-W / 2 + 0.01, W / 2 - 0.01):
        s = 1 if x > 0 else -1; q = [(x, 0, 0), (x, 0, -14), (x, top + 1, -14), (x, top + 1, 0)]
        m.quad('plain', *(q if s > 0 else q[::-1]), '#b9b8b3')
        for f in range(floors):
            y = g + 1.3 + f * 3.2
            for z in (-3, -7, -11):
                w = [(x + s * 0.02, y, z + 1), (x + s * 0.02, y, z - 1), (x + s * 0.02, y + 1.7, z - 1), (x + s * 0.02, y + 1.7, z + 1)]; m.quad('window', *(w if s > 0 else w[::-1]), '#ffffff')
    m.quad('plain', (-W / 2, top + 0.9, 0), (W / 2, top + 0.9, 0), (W / 2, top + 0.9, -14), (-W / 2, top + 0.9, -14), '#77787a')
    return m


def corner(seed=8):
    m = Mesh(seed); W = 14; T = {'brick': '#d98f74', 'trim': '#e6d9c0', 'trimdark': '#39443f', 'metal': '#2f3b38'}; g = 4.0
    shop(m, -6.7, -1.2, 'records', 14, '#1d2f3a', awning='#1d3f52', stripes='#e9e2d2'); shop(m, -0.8, 6.7, 'cafe', 15, '#1f2b26')
    for x in (-6.85, -1.0, 6.85):
        pier(m, x, 0.45, '#cfc1a6')
    row(m, 'Cornice_Metal_Center', W, 2, g - 0.05, T, 0.45)
    for k in range(7):
        m.kit('Brick_Window_Trim_Single' if k % 2 else 'Brick_Window_Trim', -6 + k * 2, g + 0.4, 0, sy=1.1, tint=T); m.kit('Brick_Window_Trim', -6 + k * 2, g + 3.7, 0, sy=1.1, tint=T)
    flowers(m, -4, g + 0.55, 1.2); flowers(m, 0, g + 0.55, 1.2); flowers(m, 4, g + 0.55, 1.2)
    top = g + 0.4 + 6.6; cornice(m, 'Cornice_Brick_Center', W, top, T, 0.8); row(m, 'Cornice_Trim_Center', W, 2, top + 0.8, T, 0.7); shell(m, W, top + 0.9, tint=T)
    return m


def basket(seed=9):
    """Hanging flower basket for the lantern posts, centred on its hook."""
    m = Mesh(seed); r = m.rnd; m.lathe('plain', [(0.05, -0.42), (0.2, -0.32), (0.27, -0.1)], 0, 0, 0, '#3a2a1e', 8)
    for q in range(34):
        a, k = r.random() * math.tau, r.random() ** 0.5 * 0.34; m.ball('plain', math.cos(a) * k, 0.06 - k * 0.55 + r.random() * 0.12, math.sin(a) * k, 0.06 + r.random() * 0.05, r.choice(['#3f7a2e', '#4f8c36', '#35672a']), 5)
    for q in range(46):
        a, k = r.random() * math.tau, 0.1 + r.random() ** 0.5 * 0.3; m.ball('plain', math.cos(a) * k, 0.14 - k * 0.6 + r.random() * 0.12, math.sin(a) * k, 0.032 + r.random() * 0.022, r.choice(['#d4243c', '#c8102e', '#f2f0ec', '#e2577a']), 5)
    return m


# ---------- Montréal, Calgary and Vancouver ----------
def win(m, x0, x1, y0, y1, z, frame, bars=1, sill=None):
    """A window or glass door in a flat wall: frame, glass, glazing bars."""
    m.quad('window', (x0, y0, z + 0.02), (x1, y0, z + 0.02), (x1, y1, z + 0.02), (x0, y1, z + 0.02), '#ffffff'); t = 0.07
    for a, b, c, d in ((x0 - t, x1 + t, y0 - t, y0), (x0 - t, x1 + t, y1, y1 + t), (x0 - t, x0, y0, y1), (x1, x1 + t, y0, y1)):
        m.box('plain', a, b, c, d, z, z + 0.1, frame, 'b')
    for k in range(1, bars + 1):
        c = x0 + (x1 - x0) * k / (bars + 1); m.box('plain', c - 0.025, c + 0.025, y0, y1, z, z + 0.06, frame, 'btd')
    m.box('plain', x0, x1, y0 + (y1 - y0) * 0.62 - 0.02, y0 + (y1 - y0) * 0.62 + 0.02, z, z + 0.06, frame, 'blr')
    if sill:
        m.box('plain', x0 - 0.16, x1 + 0.16, y0 - 0.2, y0 - t, z - 0.02, z + 0.2, sill, 'b'); m.box('plain', x0 - 0.16, x1 + 0.16, y1 + t, y1 + 0.32, z - 0.02, z + 0.08, sill, 'b')


def door(m, x, y, z, col, frame='#e9e4d8'):
    m.box('plain', x - 0.6, x + 0.6, y, y + 2.75, z, z + 0.08, frame, 'bd'); m.box('plain', x - 0.47, x + 0.47, y, y + 2.12, z, z + 0.12, col, 'bd')
    m.quad('window', (x - 0.3, y + 1.0, z + 0.13), (x + 0.3, y + 1.0, z + 0.13), (x + 0.3, y + 1.9, z + 0.13), (x - 0.3, y + 1.9, z + 0.13), '#ffffff')
    m.quad('window', (x - 0.47, y + 2.22, z + 0.09), (x + 0.47, y + 2.22, z + 0.09), (x + 0.47, y + 2.6, z + 0.09), (x - 0.47, y + 2.6, z + 0.09), '#ffffff')


def rail(m, x0, x1, y, z, col, h=1.0):
    """Wrought iron: a top rail, a foot rail and bars, seen from the front."""
    m.box('plain', x0, x1, y + h - 0.045, y + h, z - 0.03, z + 0.03, col); m.box('plain', x0, x1, y + 0.1, y + 0.13, z - 0.015, z + 0.015, col, 'b')
    n = max(2, round((x1 - x0) / 0.2))
    for q in range(n + 1):
        x = x0 + (x1 - x0) * q / n; m.box('plain', x - 0.011, x + 0.011, y, y + h, z - 0.011, z + 0.011, col, 'btd')


def balcony(m, x0, x1, y, col, deep=1.25, floor='#8b7b68'):
    m.box('plain', x0, x1, y - 0.14, y, 0, deep, floor); rail(m, x0, x1, y, deep - 0.05, col)
    for x in (x0, x1):
        m.box('plain', x - 0.02, x + 0.02, y + 0.96, y + 1.0, 0, deep, col); m.box('plain', x - 0.02, x + 0.02, y + 0.5, y + 0.53, 0, deep, col)
        m.quad('plain', (x - 0.02, y - 0.14, 0.05), (x + 0.02, y - 0.14, 0.05), (x + 0.02, y - 0.14, deep), (x - 0.02, y - 0.14, deep), col)
        P = [(x, y - 0.14, 0.02), (x, y - 0.75, 0.02), (x, y - 0.14, deep * 0.7)]; m.add('plain', P + P, [(1, 0, 0)] * 3 + [(-1, 0, 0)] * 3, None, lin(col), [0, 1, 2, 3, 5, 4])


def stairs(m, x0, x1, y0, y1, z0, z1, col, tread='#7d6d5c'):
    """The outside staircase of a Montréal triplex: from the pavement at x0 up to the balcony at x1."""
    n = 15
    for q in range(n):
        t0, t1 = q / n, (q + 1) / n; a, b = sorted((x0 + (x1 - x0) * t0, x0 + (x1 - x0) * t1)); y = y0 + (y1 - y0) * t1; m.box('plain', a - 0.03, b + 0.03, y - 0.05, y, z0, z1, tread)
    for z in (z0, z1):
        P = [(x0, y0 - 0.12, z), (x1, y1 - 0.28, z), (x1, y1 + 0.02, z), (x0, y0 + 0.2, z)]
        for s in (1, -1):
            m.add('plain', [(p[0], p[1], p[2] + s * 0.012) for p in P], [(0, 0, s)] * 4, None, lin(col), [0, 1, 2, 0, 2, 3] if (s > 0) == (x1 > x0) else [0, 2, 1, 0, 3, 2])
        P = [(x0, y0 + 0.95, z), (x1, y1 + 0.95, z), (x1, y1 + 1.0, z), (x0, y0 + 1.0, z)]
        for s in (1, -1):
            m.add('plain', [(p[0], p[1], p[2] + s * 0.02) for p in P], [(0, 0, s)] * 4, None, lin(col), [0, 1, 2, 0, 2, 3] if (s > 0) == (x1 > x0) else [0, 2, 1, 0, 3, 2])
        for q in range(n + 1):
            t = q / n; x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t; m.box('plain', x - 0.011, x + 0.011, y, y + 0.96, z - 0.011, z + 0.011, col, 'td')


def gable(m, x, w, y, h, z, col, edge=None):
    P = [(x - w / 2, y, z), (x + w / 2, y, z), (x, y + h, z)]; m.add('plain', P, [(0, 0, 1)] * 3, None, lin(col), [0, 1, 2])
    if edge:
        for s in (-1, 1):
            a, b = (x + s * w / 2, y), (x, y + h); q = [(a[0], a[1], z + 0.14), (b[0], b[1], z + 0.14), (b[0], b[1] + 0.13, z + 0.14), (a[0] + s * 0.12, a[1], z + 0.14)]; m.quad('plain', *(q if s < 0 else [q[0], q[3], q[2], q[1]]), edge)


def snow(m, x0, x1, y, z0, z1, h=0.16):
    m.box('plain', x0, x1, y, y + h * 0.6, z0, z1, '#eef4fa', 'bd'); m.box('plain', x0 + 0.05, x1 - 0.05, y + h * 0.6, y + h, z0, z1 - 0.06, '#f8fbff', 'bd')


def stonewall(m, W, y0, y1, tint, course=0.42):
    """Cut stone in courses, each block a slightly different tone."""
    r = m.rnd; base = lin(tint); y = y0; k = 0
    while y < y1 - 0.02:
        h = min(course, y1 - y); x = -W / 2 - (0.45 if k % 2 else 0)
        while x < W / 2 - 0.01:
            b = min(W / 2, x + 0.8 + r.random() * 0.35); a = max(-W / 2, x); m.quad('plain', (a, y, 0), (b, y, 0), (b, y + h - 0.018, 0), (a, y + h - 0.018, 0), base * (0.84 + r.random() * 0.26)); x = b
        m.quad('plain', (-W / 2, y + h - 0.018, 0), (W / 2, y + h - 0.018, 0), (W / 2, y + h, 0), (-W / 2, y + h, 0), base * 0.5); y += h; k += 1


def triplex(seed, stone, trim, iron, doors, crown, flip=1):
    m = Mesh(seed); W = 8; F = 3.35; y = 0.75; T = {'brick': '#c08a76', 'trim': trim, 'metal': crown}
    if stone:
        stonewall(m, W, 0, y + 3 * F, stone)
    else:
        for f in range(4):
            row(m, 'Brick_Plain_3', W, 2, f * 2.75, T, 2.75 / 3)
    for f in range(3):
        b = y + f * F
        for x in (-2.9, 0.1) if f else (-2.9, -0.9):
            win(m, flip * x - 0.62, flip * x + 0.62, b + 0.62, b + 2.65, 0.0, '#f3efe6', 1, trim)
        door(m, flip * 2.1, b, 0.0, doors[f % len(doors)]); door(m, flip * 3.3, b, 0.0, doors[(f + 1) % len(doors)]) if f < 2 else win(m, flip * 3.2 - 0.4, flip * 3.2 + 0.4, b + 0.62, b + 2.65, 0, '#f3efe6', 0, trim)
    for k in range(4):
        m.box('plain', *sorted((flip * 1.3, flip * 3.9)), 0, y - k * 0.18, 0, 0.35 + k * 0.28, '#9b958b', 'b')
    a, b = sorted((flip * -0.9, flip * 3.95)); balcony(m, a, b, y + F, iron); a, b = sorted((flip * -0.4, flip * 3.95)); balcony(m, a, b, y + 2 * F, iron)
    stairs(m, flip * -3.85, flip * -0.9, 0.1, y + F, 0.35, 1.2, iron)
    top = y + 3 * F; row(m, 'Cornice_Metal_Center', W, 2, top, T, 0.8); m.box('plain', -1.5, 1.5, top + 0.7, top + 1.25, -0.2, 0.22, crown, 'b'); gable(m, 0, 3.0, top + 1.25, 0.7, 0.2, crown, trim)
    shell(m, W, top + 0.6, tint={'brick': '#b58270'}); return m


def mansard(seed, a, b, slate, copper, stone):
    m = Mesh(seed); W = 12; g = 4.0
    shop(m, -5.7, -0.3, *a[:3], awning=a[3], stripes=a[4]); shop(m, 0.3, 5.7, *b[:3], awning=b[3], stripes=b[4])
    for x in (-5.85, 0, 5.85):
        pier(m, x, 0.5, stone, mat='metal')
    stonewall(m, W, g - 0.05, g + 3.7, stone)
    for x in (-4.5, -1.5, 1.5, 4.5):
        win(m, x - 0.65, x + 0.65, g + 0.75, g + 2.9, 0, '#26322f', 1, '#efe7d6'); flowers(m, x, g + 0.62, 1.2)
    row(m, 'Cornice_Trim_Center', W, 2, g + 3.6, {'trim': stone}, 0.6); y0, y1 = g + 4.2, g + 8.0
    for c, (ya, yb) in enumerate(((y0, y0 + 3.3), (y0 + 3.3, y1))):  # steep slate, then the flat top
        za, zb = (0.05, -0.95) if c == 0 else (-0.95, -3.2); n = 11 if c == 0 else 2
        for q in range(n):
            t0, t1 = q / n, (q + 1) / n; m.quad('plain', (-W / 2, ya + (yb - ya) * t0, za + (zb - za) * t0), (W / 2, ya + (yb - ya) * t0, za + (zb - za) * t0), (W / 2, ya + (yb - ya) * t1, za + (zb - za) * t1 + 0.03), (-W / 2, ya + (yb - ya) * t1, za + (zb - za) * t1 + 0.03), lin(slate) * (0.8 + 0.4 * m.rnd.random()))
    m.box('plain', -W / 2, W / 2, y0 + 3.22, y0 + 3.4, -1.0, -0.8, copper, 'b')
    for x in (-3.9, 0, 3.9):  # dormers
        m.box('plain', x - 0.95, x + 0.95, y0 + 0.1, y0 + 2.4, -1.2, 0.12, '#efe7d6', 'bd'); win(m, x - 0.6, x + 0.6, y0 + 0.45, y0 + 2.1, 0.12, '#26322f', 1); gable(m, x, 2.3, y0 + 2.4, 0.85, 0.16, '#efe7d6', copper)
        for s in (-1, 1):
            q = [(x + s * 1.2, y0 + 2.38, 0.3), (x + s * 1.2, y0 + 2.38, -1.6), (x, y0 + 3.3, -1.6), (x, y0 + 3.3, 0.3)]; m.quad('plain', *(q if s > 0 else q[::-1]), copper)
    shell(m, W, y1 - 0.6, tint={'brick': '#a8887a'}); return m


def greystone(seed=23):
    m = Mesh(seed); W = 14; T = {'brick': '#b9aca4', 'trim': '#c9c6bf', 'trimdark': '#3f4a4d', 'metal': '#3c4346'}; g = 4.0
    shop(m, -6.7, -0.35, 'clothes', 4, '#1b2430'); shop(m, 0.35, 6.7, 'cafe', 5, '#3b1420', awning='#8a1626', stripes='#f2e8d8')
    for x in (-6.85, 0, 6.85):
        pier(m, x, 0.6, '#c4c0b7')
    row(m, 'Cornice_Trim_Center', W, 2, g - 0.05, T, 0.6)
    for f in range(5):
        row(m, 'Trim_Window', W, 2, g + 0.55 + f * 3.2, T, 3.2 / 3)
    top = g + 0.55 + 16; cornice(m, 'Cornice_Trim_Center', W, top, T, 1.3); m.box('plain', -2.6, 2.6, top + 1.0, top + 2.0, -0.6, 0.1, '#bdb9b0', 'b'); gable(m, 0, 5.4, top + 2.0, 1.3, 0.12, '#c9c6bf', '#5d9c86'); shell(m, W, top + 0.9, tint=T); return m


def sandstone(seed=31):
    m = Mesh(seed); W = 14; g = 4.0; S = '#d3a970'
    shop(m, -6.7, -0.35, 'clothes', 7, '#4a2a18'); shop(m, 0.35, 6.7, 'cafe', 8, '#3a2417', awning='#8e2f1c')
    for x in (-6.85, 0, 6.85):
        pier(m, x, 0.62, S, mat='metal')
    stonewall(m, W, g - 0.05, g + 10.2, S, 0.5)
    for f in range(3):
        for k in range(6):
            x = -5.75 + k * 2.3; y = g + 0.8 + f * 3.3; win(m, x - 0.6, x + 0.6, y, y + 2.0, 0, '#3b2a20', 1, '#e8c995')
            if f == 2:
                P = [(x + math.cos(t) * r0, y + 2.05 + math.sin(t) * r0 * 0.8, 0.09) for t in np.linspace(0, math.pi, 9) for r0 in (0.68, 0.98)]; I = []
                for q in range(8):
                    a = q * 2; I += [a, a + 1, a + 3, a, a + 3, a + 2]
                m.add('plain', P, [(0, 0, 1)] * len(P), None, lin('#e8c995'), I)
    for x in (-6.9, -2.3, 2.3, 6.9):
        m.box('plain', max(-W / 2, x - 0.28), min(W / 2, x + 0.28), g + 0.4, g + 10.1, 0, 0.16, '#c89c62', 'b')
    top = g + 10.2; T = {'trim': '#e0b87f', 'brick': '#c8a48a'}; cornice(m, 'Cornice_Trim_Center', W, top, T, 1.1); snow(m, -W / 2, W / 2, top + 0.95, -0.9, 0.42, 0.28); snow(m, -6.7, 6.7, g - 0.0, 0.0, 0.2, 0.14); shell(m, W, top + 0.8, tint=T, roof='#eef3f8'); return m


def western(seed=32):
    """A false-front store from the ranching days, boardwalk and all."""
    m = Mesh(seed); W = 12; g = 4.0; r = m.rnd
    shop(m, -5.6, 5.6, 'clothes', 6, '#5a2c17', lanterns=False)
    for x in (-5.8, 5.8):
        pier(m, x, 0.4, '#6b3a20', mat='metal')
    y = g - 0.05
    while y < 10.6:  # clapboard
        c = lin('#a65a34') * (0.8 + r.random() * 0.3); m.quad('plain', (-W / 2, y, 0.05), (W / 2, y, 0.05), (W / 2, y + 0.24, 0.0), (-W / 2, y + 0.24, 0.0), c); m.quad('plain', (-W / 2, y + 0.24, 0), (W / 2, y + 0.24, 0), (W / 2, y + 0.25, 0.05), (-W / 2, y + 0.25, 0.05), c * 0.4); y += 0.25
    for x in (-4.2, -1.4, 1.4, 4.2):
        win(m, x - 0.6, x + 0.6, g + 1.4, g + 3.5, 0.05, '#f1e6cf', 1, '#f1e6cf')
    m.box('plain', -4.6, 4.6, 8.35, 9.75, 0.06, 0.14, '#3a1f12', 'b'); m.sign(6, -4.5, 4.5, 8.5, 9.6, 0.15)
    for x0, x1, t in ((-6, -3.4, 10.7), (-3.4, 3.4, 11.7), (3.4, 6, 10.7)):
        m.box('plain', x0, x1, 10.5, t, -0.25, 0.06, '#a65a34', 'b'); m.box('plain', x0 - 0.08, x1 + 0.08, t, t + 0.2, -0.3, 0.3, '#f1e6cf', 'b'); snow(m, x0 - 0.08, x1 + 0.08, t + 0.2, -0.3, 0.3, 0.2)
    m.quad('plain', (-6, g + 0.1, 2.3), (6, g + 0.1, 2.3), (6, g + 0.75, 0.06), (-6, g + 0.75, 0.06), '#f3f8fd'); m.box('plain', -6, 6, g - 0.1, g + 0.1, 2.15, 2.3, '#f1e6cf'); m.quad('plain', (6, g, 2.2), (-6, g, 2.2), (-6, g + 0.6, 0.06), (6, g + 0.6, 0.06), '#4a2a18')
    for x in (-5.8, -2.9, 0, 2.9, 5.8):
        m.box('plain', x - 0.09, x + 0.09, 0, g - 0.1, 2.1, 2.27, '#7a4425', 'td')
        for s in (-1, 1):
            if abs(x + s * 0.7) < 6:
                q = [(x, g - 0.85, 2.2), (x + s * 0.12, g - 0.85, 2.2), (x + s * 0.75, g - 0.1, 2.2), (x + s * 0.6, g - 0.1, 2.2)]; m.quad('plain', *(q if s > 0 else q[::-1]), '#7a4425')
    rail(m, -5.8, -1.2, 0.1, 2.19, '#7a4425', 0.95); rail(m, 1.2, 5.8, 0.1, 2.19, '#7a4425', 0.95); shell(m, W, 10.5, tint={'brick': '#9a6a55'}, roof='#eef3f8'); return m


def slab(seed, floors, glass, panel, band, plants, white, signs, W=18):
    """A newer block of flats: floor bands, tall glass, coloured panels, balconies that stand apart."""
    m = Mesh(seed); g = 4.4; r = m.rnd; T = {'metal': glass, 'trim': band}; n = 3
    for k in range(n):
        shop(m, -W / 2 + 0.25 + k * W / n, -W / 2 - 0.25 + (k + 1) * W / n, signs[k][0], signs[k][1], '#181c1f', lanterns=False)
    for k in range(n + 1):
        pier(m, max(-W / 2 + 0.2, min(W / 2 - 0.2, -W / 2 + k * W / n)), 0.42, band, mat='metal')
    m.box('plain', -W / 2, W / 2, g - 0.5, g + 0.1, -0.4, 0.3, band); m.box('rail', -W / 2 + 0.3, W / 2 - 0.3, g - 0.62, g - 0.56, 0.3, 2.1, '#a9c2c8'); m.box('plain', -W / 2 + 0.3, W / 2 - 0.3, g - 0.66, g - 0.54, 2.05, 2.15, '#33393c')
    if white:
        snow(m, -W / 2 + 0.3, W / 2 - 0.3, g - 0.56, 0.3, 2.1)
    for f in range(floors):
        y = g + 0.1 + f * 3.15
        for k in range(int(W / 2)):
            x = -W / 2 + 1 + k * 2
            if (k * 5 + f * 2 + seed) % 7 < 2:
                m.quad('plain', (x - 1, y, 0.02), (x + 1, y, 0.02), (x + 1, y + 3.15, 0.02), (x - 1, y + 3.15, 0.02), lin(panel) * (0.85 + r.random() * 0.3)); win(m, x - 0.45, x + 0.45, y + 0.8, y + 2.5, 0.03, '#23282b', 0)
            else:
                m.kit('Metal_FullWindow', x, y, 0, sy=1.05, tint=T)
        m.box('plain', -W / 2, W / 2, y - 0.14, y + 0.1, -0.3, 0.12, band, 'b')
        for k, bx in enumerate((-W / 3, 0, W / 3)):
            if (f + k * 2 + seed) % 4 == 0 and floors > 5:
                continue
            m.box('plain', bx - 1.9, bx + 1.9, y - 0.16, y + 0.08, 0, 1.5, band); m.box('rail', bx - 1.88, bx + 1.88, y + 0.14, y + 1.08, 1.43, 1.46, '#a9c2c8'); m.box('plain', bx - 1.9, bx + 1.9, y + 1.08, y + 1.13, 1.41, 1.48, '#33393c')
            for sx in (-1.89, 1.89):
                m.box('rail', bx + sx - 0.012, bx + sx + 0.012, y + 0.14, y + 1.08, 0.1, 1.44, '#a9c2c8')
            if white:
                snow(m, bx - 1.9, bx + 1.9, y + 1.13, 1.38, 1.5, 0.08)
            elif r.random() < plants:
                for q in range(3):
                    m.ball('plain', bx - 1.3 + q * 1.2 + r.random() * 0.3, y + 0.5 + r.random() * 0.3, 1.05, 0.28 + r.random() * 0.14, r.choice(['#4c8a3a', '#3f7a2e', '#6a9a48']), 6, 1.25)
    top = g + 0.1 + floors * 3.15; m.box('plain', -W / 2, W / 2, top, top + 1.0, -0.4, 0.16, band)
    if white:
        snow(m, -W / 2, W / 2, top + 1.0, -0.5, 0.18, 0.24)
    elif plants:
        for q in range(9):
            m.ball('plain', -W / 2 + 1 + q * 2 + r.random(), top + 1.25, -0.5, 0.55 + r.random() * 0.3, r.choice(['#4c8a3a', '#3f7a2e']), 6, 0.9)
    for x in (-W / 2 + 0.01, W / 2 - 0.01):
        s = 1 if x > 0 else -1; q = [(x, 0, 0), (x, 0, -13), (x, top + 1, -13), (x, top + 1, 0)]; m.quad('plain', *(q if s > 0 else q[::-1]), lin(band) * 0.8)
        for f in range(floors):
            y = g + 0.95 + f * 3.15
            for z in (-2.6, -6.5, -10.4):
                w = [(x + s * 0.02, y, z + 1.1), (x + s * 0.02, y, z - 1.1), (x + s * 0.02, y + 1.8, z - 1.1), (x + s * 0.02, y + 1.8, z + 1.1)]; m.quad('window', *(w if s > 0 else w[::-1]), '#ffffff')
    m.quad('plain', (-W / 2, top + 0.9, 0), (W / 2, top + 0.9, 0), (W / 2, top + 0.9, -13), (-W / 2, top + 0.9, -13), '#eef3f8' if white else '#6d7a5c' if plants else '#77787a'); return m


def gastown(seed=41):
    m = Mesh(seed); W = 16; T = {'brick': '#d58a70', 'trim': '#d8c7a4', 'trimdark': '#23463c', 'metal': '#1f4438'}; g = 4.0
    shop(m, -7.7, -0.3, 'cafe', 12, '#1f4438', awning='#1f4438', stripes='#ede3cc'); shop(m, 0.3, 7.7, 'grocer', 13, '#1f4438')
    for x in (-7.85, 0, 7.85):
        pier(m, x, 0.55, '#c9b68f')
    row(m, 'Cornice_Metal_Center', W, 2, g - 0.05, T, 0.5)
    for f in range(3):
        row(m, 'Brick_Window_CurvedDouble' if f != 1 else 'Brick_Inset_Window_Curved', W, 4, g + 0.45 + f * 3.4, T, 3.4 / 3)
    for x in (-6, -2, 2, 6):
        flowers(m, x, g + 0.6, 1.9)
    top = g + 0.45 + 10.2; cornice(m, 'Cornice_Metal_Center', W, top, T, 1.3); shell(m, W, top + 0.8, tint=T); return m


def cedar(seed=42):
    """West Coast wood: cedar slats, big panes, a glass roof over the pavement for the rain."""
    m = Mesh(seed); W = 12; g = 4.2; r = m.rnd; T = {'metal': '#2a3033'}
    shop(m, -5.7, -0.3, 'cafe', 14, '#1c2224', lanterns=False); shop(m, 0.3, 5.7, 'books', 15, '#1c2224', lanterns=False)
    for x in (-5.85, 0, 5.85):
        pier(m, x, 0.4, '#8b8f8e', mat='metal')
    m.box('rail', -5.9, 5.9, g - 0.2, g - 0.14, 0.1, 2.3, '#a9c2c8')
    for x in (-5.8, -1.9, 1.9, 5.8):
        m.box('plain', x - 0.05, x + 0.05, g - 0.36, g - 0.2, 0, 2.35, '#8a5630')
    for f in range(4):
        y = g + 0.1 + f * 3.3; m.box('plain', -W / 2, W / 2, y - 0.12, y + 0.12, -0.3, 0.1, '#4a4f50', 'b')
        for k in range(6):
            x = -5 + k * 2
            if (k + f) % 3 == 0:
                for q in range(9):
                    a = x - 1 + q * 2 / 9; m.box('plain', a + 0.02, a + 0.2, y + 0.12, y + 3.18, 0.0, 0.09, lin('#b5713d') * (0.75 + r.random() * 0.4), 'btd')
                m.quad('plain', (x - 1, y, 0), (x + 1, y, 0), (x + 1, y + 3.3, 0), (x - 1, y + 3.3, 0), '#2c1a0e')
            else:
                m.kit('Metal_FullWindow', x, y, 0, sy=1.1, tint=T)
    top = g + 13.3; m.box('plain', -W / 2 - 0.25, W / 2 + 0.25, top, top + 0.3, -1.5, 0.9, '#8a5630')
    for q in range(6):
        m.ball('plain', -5 + q * 2 + r.random() * 0.5, top + 0.55, -0.6, 0.5 + r.random() * 0.2, r.choice(['#4c8a3a', '#3f7a2e', '#6a9a48']), 6, 0.8)
    shell(m, W, top, tint={'brick': '#8e8a86'}, roof='#6d7a5c'); return m


USED = {f[:-5] for f in os.listdir(KIT) if f.endswith('.gltf')}
if SET == 'toronto':
    LIST = [('st_victorian', victorian()), ('st_narrow', narrow()), ('st_warehouse', warehouse()), ('st_loft', loft()), ('st_stone', stone()), ('st_quoins', quoins()), ('st_condo', condo()), ('st_corner', corner()), ('st_basket', basket())]
else:
    LIST = [
        ('st_plex', triplex(21, '#b4b0a8', '#e3ddd0', '#1c1f22', ['#8c1f2a', '#1f4a5a'], '#2f5a4c')), ('st_plex_red', triplex(22, None, '#e9dcc4', '#23483d', ['#d9a441', '#2d4a3a'], '#6b2430', -1)),
        ('st_mansard', mansard(24, ('grocer', 0, '#1d3a5f', '#1d3a5f', '#f2efe6'), ('bakery', 1, '#5b1a1c', '#c8102e', '#f4ead8'), '#4a515b', '#5d9c86', '#bdb6aa')),
        ('st_mansard_red', mansard(25, ('cafe', 2, '#1f3a35', '#1f5a48', None), ('books', 3, '#3a2417', '#e0b23c', '#5a3a1c'), '#5a4a48', '#3f7a68', '#c9b79c')), ('st_greystone', greystone()),
        ('st_sandstone', sandstone()), ('st_western', western()), ('st_foothills', slab(33, 5, '#3a3f42', '#b8693a', '#d9d6cf', 0, True, (('cafe', 9), ('grocer', 10), ('clothes', 11)))),
        ('st_gastown', gastown()), ('st_cedar', cedar()), ('st_seaside', slab(43, 10, '#5f8f92', '#3f7f86', '#eceeec', 0.75, False, (('cafe', 16), ('grocer', 17), ('clothes', 18)))),
    ]

# ---------- write one GLB; pictures are added by pack.sh ----------
MAT = {
    'brick': dict(baseColorFactor=[1, 1, 1, 1], roughnessFactor=0.9, metallicFactor=0), 'trim': dict(roughnessFactor=0.8, metallicFactor=0), 'metal': dict(roughnessFactor=0.5, metallicFactor=0.2),
    'window': dict(baseColorFactor=[0.05, 0.06, 0.07, 1], roughnessFactor=0.06, metallicFactor=0), 'shopglass': dict(baseColorFactor=[0.6, 0.7, 0.7, 0.2], roughnessFactor=0.04, metallicFactor=0),
    'signs': dict(roughnessFactor=0.6, metallicFactor=0), 'plain': dict(roughnessFactor=0.7, metallicFactor=0), 'rail': dict(roughnessFactor=0.12, metallicFactor=0.35), 'inside': dict(roughnessFactor=0.9, metallicFactor=0), 'lamp': dict(roughnessFactor=1, metallicFactor=0),
}
names = list(MAT); buf = bytearray(); views, accs, meshes, nodes = [], [], [], []


def push(a, target, typ, ct, mm=False):
    while len(buf) % 4:
        buf.append(0)
    views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); buf.extend(a.tobytes())
    d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a) if typ != 'SCALAR' else a.size, type=typ)
    if mm:
        d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    accs.append(d); return len(accs) - 1


for name, m in LIST:
    prims, tot = [], 0
    for mat, d in m.p.items():
        P, N, U, C, I = (np.concatenate(d[k]) for k in 'PNUCI')
        key = np.round(np.hstack([P, N * 0.5, U, C]) * 2000).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); I = inv[I]
        T3 = I.reshape(-1, 3); T3 = T3[(T3[:, 0] != T3[:, 1]) & (T3[:, 1] != T3[:, 2]) & (T3[:, 0] != T3[:, 2])]; P, N, U, C = P[first], N[first], U[first], C[first]; tot += len(T3)
        prims.append(dict(material=names.index(mat), indices=push(T3.ravel().astype(np.uint32), 34963, 'SCALAR', 5125), attributes=dict(POSITION=push(P.astype(np.float32), 34962, 'VEC3', 5126, True), NORMAL=push(N.astype(np.float32), 34962, 'VEC3', 5126), TEXCOORD_0=push(U.astype(np.float32), 34962, 'VEC2', 5126), COLOR_0=push(np.clip(C, 0, 1).astype(np.float32), 34962, 'VEC3', 5126))))
    meshes.append(dict(name=name, primitives=prims)); nodes.append(dict(name=name, mesh=len(meshes) - 1)); print(name, tot, 'triangles', {k: sum(len(i) for i in v['I']) // 3 for k, v in m.p.items()})
tex = {'brick': 'T_RedBrick', 'trim': 'T_Trim', 'metal': 'T_MetalConcrete'}; images, textures, mats = [], [], []
for n in names:
    e = dict(name=n, pbrMetallicRoughness=dict(MAT[n]), doubleSided=n in ('shopglass',))
    if n in tex:
        for slot in ('BaseColor', 'Normal'):
            images.append(dict(uri=f'{tex[n]}_{slot}.png')); textures.append(dict(source=len(images) - 1, sampler=0))
        e['pbrMetallicRoughness']['baseColorTexture'] = dict(index=len(textures) - 2); e['normalTexture'] = dict(index=len(textures) - 1)
    if n == 'signs':
        images.append(dict(uri='signs.png')); textures.append(dict(source=len(images) - 1, sampler=0)); e['pbrMetallicRoughness']['baseColorTexture'] = dict(index=len(textures) - 1)
    if n == 'shopglass':
        e['alphaMode'] = 'BLEND'
    if n in ('inside', 'lamp'):
        e['emissiveFactor'] = [1, 1, 1]; e['extensions'] = {'KHR_materials_emissive_strength': dict(emissiveStrength=0.75 if n == 'inside' else 2.5)}
    mats.append(e)
doc = dict(asset=dict(version='2.0', generator='build_street.py'), extensionsUsed=['KHR_materials_emissive_strength'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=mats, textures=textures, images=images, samplers=[dict(wrapS=10497, wrapT=10497, magFilter=9729, minFilter=9987)], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(buf), uri=os.path.basename(OUT).replace('.gltf', '.bin'))])
open(OUT, 'w').write(json.dumps(doc)); open(OUT.replace('.gltf', '.bin'), 'wb').write(buf)
