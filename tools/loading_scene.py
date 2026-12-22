#!/usr/bin/env python3
"""Draws the loading screen (flat vector art, no image files) and writes it into index.html.

    python3 tools/loading_scene.py

Everything is original artwork. Motion is CSS transforms only, so it keeps running smoothly
while the game itself is busy preparing the first streets."""
import math, pathlib, random, re

R = random.Random(7)
FAR, MID, NEAR, DARK = '#5aa0a0', '#2f8089', '#1c6675', '#0f4d5e'
CREAM, SAND, GOLD, RED, RED2, INK, WHITE = '#fbeccb', '#f3cf93', '#f2a93b', '#c8202f', '#94121f', '#0b2f3d', '#fffaf0'
W, H = 4900, 560           # landmark strip, ground at y = H
LEAF = 'm-90 2030 45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z'

def n(v): return f'{v:.1f}'.rstrip('0').rstrip('.')
def path(d, fill, extra=''): return f'<path d="{d}" fill="{fill}"{extra}/>'
def rect(x, y, w, h, fill, r=0): return f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" fill="{fill}"' + (f' rx="{r}"' if r else '') + '/>'
def line(d, col, w): return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def circ(x, y, r, fill): return f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{fill}"/>'

def windows(x, y, w, h, cols, rows, fill=SAND, keep=0.8):
    cw, rh, d = w / cols, h / rows, ''
    for r in range(rows):
        for c in range(cols):
            if R.random() < keep: d += f'M{n(x + c * cw + cw * .25)} {n(y + r * rh + rh * .2)}h{n(cw * .5)}v{n(rh * .55)}h-{n(cw * .5)}z'
    return path(d, fill)

def block(x, w, h, tone=MID, cols=4, lit=0.7, top='flat'):
    y, s = H - h, ''
    if top == 'step': s += rect(x + w * .2, y - 26, w * .6, 30, tone)
    if top == 'mast': s += rect(x + w * .46, y - 60, 6, 62, tone) + rect(x + w * .3, y - 14, w * .4, 16, tone)
    if top == 'slope': s += path(f'M{x} {y + 1}L{x + w} {y - 40}V{y + 1}z', tone)
    return s + rect(x, y, w, h, tone) + windows(x + 6, y + 12, w - 12, h - 30, cols, max(2, int(h / 34)), SAND if tone != FAR else '#8fc0b6', lit)

def skyline(x0, x1, lo, hi, tone, lit):
    s, x = '', x0
    while x < x1:
        w = R.randint(52, 96); s += block(x, w, R.randint(lo, hi), tone, R.randint(3, 5), lit, R.choice(['flat', 'flat', 'step', 'mast', 'slope'])); x += w + R.randint(0, 26)
    return s

def cn_tower(x):
    s = path(f'M{x-30} {H}Q{x-10} {H-150} {x-8} {H-372}h16Q{x+10} {H-150} {x+30} {H}z', NEAR) + path(f'M{x-5} {H}L{x-2} {H-372}h4L{x+5} {H}z', FAR)
    y = H - 372
    s += path(f'M{x-14} {y+16}L{x-42} {y-4}h84L{x+14} {y+16}z', DARK) + rect(x - 46, y - 14, 92, 12, RED, 6) + rect(x - 42, y - 27, 84, 13, CREAM, 4) + path(f'M{x-36} {y-27}Q{x-28} {y-44} {x-12} {y-46}h24Q{x+28} {y-44} {x+36} {y-27}z', NEAR)
    s += windows(x - 38, y - 27, 76, 14, 10, 1, DARK, 1)
    return s + rect(x - 6, y - 92, 12, 48, NEAR) + rect(x - 11, y - 100, 22, 12, CREAM, 4) + path(f'M{x-4} {y-100}L{x-1} {y-176}h2L{x+4} {y-100}z', RED)

def dome(x, w, h):
    s = path(f'M{x} {H}V{H-34}Q{x+w*.08} {H-h} {x+w/2} {H-h}T{x+w} {H-34}V{H}z', CREAM)
    for k in (.28, .5, .72): s += line(f'M{n(x+w*k)} {H-34}Q{n(x+w*(.5+(k-.5)*.9))} {n(H-h*.75)} {n(x+w*(.5+(k-.5)*.45))} {n(H-h+4)}', FAR, 4)
    return s + rect(x - 6, H - 36, w + 12, 36, NEAR) + windows(x, H - 32, w, 26, 14, 1)

def curvy(x, w, h, lean):
    f, a, b = 9, '', ''
    pts = [(x + math.sin(i / 14 * math.pi * 1.1 + lean) * w * .22, H - h * i / 14, w * (.86 + .14 * math.sin(i / 14 * math.pi * 1.4 + lean + 1))) for i in range(15)]
    d = 'M' + 'L'.join(f'{n(p[0])} {n(p[1])}' for p in pts) + 'L' + 'L'.join(f'{n(p[0]+p[2])} {n(p[1])}' for p in reversed(pts)) + 'z'
    rows = ''.join(f'M{n(p[0]+5)} {n(p[1]+10)}h{n(p[2]-10)}' for p in pts[1:])
    return path(d, MID) + line(rows, SAND, 5)

def skylon(x):
    return path(f'M{x-16} {H}L{x-7} {H-226}h14L{x+16} {H}z', CREAM) + path(f'M{x-14} {H-216}L{x-46} {H-246}h92L{x+14} {H-216}z', NEAR) + rect(x - 50, H - 262, 100, 17, GOLD, 8) + path(f'M{x-38} {H-262}Q{x} {H-296} {x+38} {H-262}z', NEAR) + rect(x - 2, H - 330, 4, 56, RED)

def falls(x, w):
    top = H - 214
    s = path(f'M{x-70} {H}L{x-60} {top-14}Q{x+20} {top-40} {x+80} {top-8}H{x+w-60}Q{x+w+10} {top-42} {x+w+70} {top-10}L{x+w+110} {H}z', DARK)
    s += path(f'M{x+30} {H}V{top+6}Q{x+w*.25:.0f} {top-20} {x+w*.5:.0f} {top+8}T{x+w-10} {top+2}V{H}z', '#bfe3dc')
    d = d2 = ''
    for i in range(24):
        xx = x + 42 + i * (w - 62) / 23; y = top + 8 + R.randint(0, 26); d += f'M{n(xx)} {y}V{n(y + R.randint(60, 170))}'
        if i % 2: d2 += f'M{n(xx+6)} {y+30}V{n(y+130)}'
    s += line(d, WHITE, 6) + line(d2, FAR, 3)
    for i in range(9): s += circ(x + 10 + i * (w + 10) / 8, H - 10 - (i % 3) * 10, 34 + (i * 7) % 18, WHITE)
    for i, c in enumerate(('#e0604f', GOLD, '#f6dc84', '#6fb59a')): s += line(f'M{x+w*.3+i*9:.0f} {H-20}A{150-i*9} {150-i*9} 0 0 1 {x+w*.3+300-i*9:.0f} {H-20}', c, 8)
    return s

def parliament(x):
    s = rect(x, H - 96, 420, 96, SAND) + path(f'M{x-6} {H-94}l24-44h370l24 44z', NEAR)
    for k in (0, 340): s += rect(x + k, H - 128, 80, 128, SAND) + path(f'M{x+k-5} {H-127}l22-58h46l22 58z', NEAR) + line(f'M{x+k+20} {H-186}h40', DARK, 4)
    s += windows(x + 6, H - 84, 408, 72, 22, 2, DARK, 1)
    cx = x + 210
    s += rect(cx - 27, H - 290, 54, 290, CREAM) + rect(cx - 32, H - 296, 64, 10, SAND) + circ(cx, H - 262, 17, WHITE) + circ(cx, H - 262, 3, INK) + line(f'M{cx} {H-262}v-11M{cx} {H-262}h8', INK, 3)
    s += windows(cx - 20, H - 236, 40, 170, 3, 4, NEAR, 1) + path(f'M{cx-32} {H-295}L{cx-9} {H-372}h18L{cx+32} {H-295}z', NEAR) + line(f'M{cx} {H-372}v-52', DARK, 4)
    return s + rect(cx, H - 424, 40, 22, RED) + rect(cx + 10, H - 424, 20, 22, WHITE) + f'<path d="{LEAF}" fill="{RED}" transform="translate({cx+20} {H-413}) scale(.0042)"/>'

def chateau(x):
    G = '#4d9a86'
    def tower(tx, w, h, roof): return rect(tx, H - h, w, h, '#d98f5c') + windows(tx + 4, H - h + 8, w - 8, h - 20, max(2, w // 18), max(2, h // 32), CREAM, 1) + path(f'M{tx-6} {H-h+1}L{tx+w*.36:.0f} {H-h-roof}h{w*.28:.0f}L{tx+w+6} {H-h+1}z', G) + line(f'M{tx+w*.36:.0f} {H-h-roof}h{w*.28:.0f}', NEAR, 4)
    s = rect(x, H - 120, 400, 120, '#e3a06b') + path(f'M{x-6} {H-119}l26-52h360l26 52z', G) + windows(x + 6, H - 112, 388, 100, 20, 3, CREAM, 1)
    for k in range(7): s += path(f'M{x+34+k*50} {H-120}v-22l12-16 12 16v22z', '#d98f5c')
    s += tower(x - 26, 70, 150, 78) + tower(x + 360, 72, 160, 82) + tower(x + 92, 52, 190, 60) + tower(x + 256, 52, 190, 60) + tower(x + 146, 108, 246, 104)
    return s

def biosphere(x, r):
    cy = H - r * .84; s = f'<circle cx="{x}" cy="{n(cy)}" r="{r}" fill="#a9d6cb"/>'; d = ''
    for k in (-.75, -.4, 0, .4, .75):
        ww = r * math.sqrt(1 - k * k); d += f'M{n(x-ww)} {n(cy+k*r)}h{n(2*ww)}'
    for k in (.3, .65): d += f'M{x} {n(cy-r)}A{n(r*k)} {r} 0 0 0 {x} {n(cy+r)}A{n(r*k)} {r} 0 0 0 {x} {n(cy-r)}'
    for k in (-.8, -.4, 0, .4, .8): d += f'M{n(x+k*r*1.02-r*.42*(1-abs(k)))} {n(cy-r*.62)}L{n(x+k*r*.9+r*.3)} {n(cy+r*.4)}'
    return s + line(d + f'M{x-r} {n(cy)}a{r} {r} 0 0 0 {2*r} 0a{r} {r} 0 0 0 -{2*r} 0', NEAR, 3)

def olympic(x):
    s = path(f'M{x} {H}Q{x+40} {H-86} {x+190} {H-92}T{x+380} {H}z', CREAM)
    for k in range(1, 7): s += line(f'M{x+k*54} {H}Q{x+130+k*18} {H-60} {x+190} {H-90}', FAR, 3)
    s += path(f'M{x+250} {H}Q{x+300} {H-150} {x+168} {H-300}L{x+196} {H-306}Q{x+370} {H-170} {x+372} {H}z', NEAR) + path(f'M{x+168} {H-300}L{x+196} {H-306}Q{x+240} {H-270} {x+262} {H-238}L{x+222} {H-246}z', RED)
    d = ''.join(f'M{x+186} {H-286}L{x+40+k*34} {H-62-(k%5)*6}' for k in range(6)); return s + line(d, DARK, 2)

def calgary_tower(x):
    return path(f'M{x-13} {H}L{x-9} {H-272}h18L{x+13} {H}z', CREAM) + path(f'M{x-12} {H-262}L{x-40} {H-288}h80L{x+12} {H-262}z', RED2) + rect(x - 44, H - 308, 88, 21, RED, 6) + windows(x - 40, H - 305, 80, 16, 9, 1, SAND, 1) + path(f'M{x-32} {H-308}L{x-12} {H-332}h24L{x+32} {H-308}z', RED2) + rect(x - 2, H - 384, 4, 54, NEAR)

def saddledome(x, w):
    return path(f'M{x} {H}L{x-8} {H-92}Q{x+w/2:.0f} {H-20} {x+w+8} {H-92}L{x+w} {H}z', CREAM) + path(f'M{x-8} {H-92}Q{x+w/2:.0f} {H-20} {x+w+8} {H-92}l2 14Q{x+w/2:.0f} {H-2} {x-9} {H-78}z', RED) + windows(x + 8, H - 34, w - 16, 26, 12, 1, NEAR, 1)

def elevator(x):
    return rect(x, H - 150, 70, 150, RED) + path(f'M{x-6} {H-149}l22-34h38l22 34z', RED2) + rect(x + 20, H - 224, 32, 50, RED) + path(f'M{x+15} {H-223}l21-20 21 20z', RED2) + rect(x + 70, H - 70, 54, 70, RED2) + rect(x + 12, H - 122, 46, 16, CREAM)

def rockies(x0, x1, lo, hi, tone):
    x, s = x0, ''
    while x < x1:
        w, h = R.randint(230, 360), R.randint(lo, hi); p = x + w * R.uniform(.42, .58); y = H - h
        s += path(f'M{x-50} {H}L{n(p)} {y}L{x+w+50} {H}z', tone) + path(f'M{n(p)} {y}L{n(p-(p-x+50)*.36)} {n(y+h*.36)}l{n(w*.1)} -{n(h*.07)} {n(w*.07)} {n(h*.12)} {n(w*.1)} -{n(h*.13)} {n(w*.08)} {n(h*.1)}L{n(p+(x+w+50-p)*.34)} {n(y+h*.34)}z', WHITE); x += int(w * .62)
    return s

def canada_place(x):
    s = rect(x - 20, H - 40, 470, 40, CREAM) + windows(x - 16, H - 34, 462, 22, 26, 1, NEAR, 1)
    for i in range(5): s += path(f'M{x+i*84} {H-40}Q{x+30+i*84} {H-70} {x+42+i*84} {H-150}Q{x+54+i*84} {H-70} {x+88+i*84} {H-40}z', WHITE) + path(f'M{x+42+i*84} {H-150}Q{x+54+i*84} {H-70} {x+88+i*84} {H-40}h-34Q{x+44+i*84} {H-80} {x+42+i*84} {H-150}z', '#cfe3da')
    return s

def lions_gate(x, w):
    a, b = x + w * .24, x + w * .76; deck = H - 74; C = '#3f8f78'
    s = line(f'M{x} {deck+4}Q{n((x+a)/2)} {deck-40} {n(a)} {H-262}Q{n((a+b)/2)} {deck+30} {n(b)} {H-262}Q{n((b+x+w)/2)} {deck-40} {x+w} {deck+4}', C, 6)
    d = ''
    for i in range(1, 16):
        t = i / 16; y = (1-t)**2 * (H-262) + 2*t*(1-t) * (deck+30) + t*t * (H-262); d += f'M{n(a+(b-a)*t)} {n(y)}V{deck}'
    s += line(d, C, 2.5) + rect(x, deck, w, 11, NEAR)
    for t in (a, b): s += line(f'M{n(t-11)} {H}L{n(t-7)} {H-268}h14L{n(t+11)} {H}M{n(t-9)} {H-200}h18M{n(t-10)} {H-130}h20', C, 8)
    return s

def science_world(x): return biosphere(x, 70) + rect(x - 90, H - 26, 180, 26, CREAM)

def strip():
    back = skyline(-60, 1080, 120, 270, FAR, .5) + skyline(2240, 2760, 90, 180, FAR, .5) + rockies(2880, 4950, 210, 330, FAR) + skyline(2920, 3240, 100, 200, FAR, .4) + skyline(3560, 3900, 130, 240, FAR, .5)
    s = back + skyline(20, 330, 110, 210, MID, .7) + dome(330, 220, 104) + cn_tower(610) + skyline(690, 860, 140, 230, MID, .7) + curvy(890, 78, 262, 0) + curvy(990, 74, 226, 1.4)
    s += skylon(1130) + falls(1250, 380) + parliament(1790) + chateau(2320 - 40) + biosphere(2790, 92) + olympic(2905)
    s += elevator(3300) + calgary_tower(3455) + saddledome(3500, 200) + canada_place(3745) + science_world(4300) + lions_gate(4390, 520)
    return s


def hills(w, h, seed, col, step):
    r, d, x = random.Random(seed), f'M0 {h}V{h*.55:.0f}', 0
    pts = []
    while x < w: s = min(step + r.randint(-20, 30), w - x) if w - x > step * 1.5 else w - x; pts.append((x, s)); x += s
    for x, s in pts: d += f'Q{x+s/2:.0f} {h*(r.random()*.25-.35):.0f} {x+s} {h*.55:.0f}'
    return path(d + f'V{h}z', col)

def pine(x, y, s, c): return path(f'M{x} {y-90*s:.0f}l{16*s:.0f} {32*s:.0f}h-{7*s:.0f}l{15*s:.0f} {28*s:.0f}h-{8*s:.0f}l{17*s:.0f} {30*s:.0f}h-{66*s:.0f}l{17*s:.0f} -{30*s:.0f}h-{8*s:.0f}l{15*s:.0f} -{28*s:.0f}h-{7*s:.0f}z', c)

def verge():   # repeats every 1400
    s = hills(1400, 120, 3, '#17606b', 150)
    for x, k in ((90, 1), (150, .7), (420, 1.1), (690, .8), (745, 1.05), (1010, .75), (1210, 1.15), (1275, .8)): s += pine(x, 122, k, '#0f4d5e')
    for x, c, r in ((270, '#d8452f', 34), (560, GOLD, 30), (880, '#e06a2c', 36), (1120, '#d8452f', 28)): s += rect(x - 4, 70, 8, 52, INK) + circ(x, 58, r, c) + circ(x - 22, 74, r * .7, c) + circ(x + 22, 72, r * .74, c)
    return s

def truck():
    o = f' stroke="{INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"'
    s = ''
    # chequered flag streaming behind
    s += line('M52 176L30 22', INK, 11) + line('M52 176L30 22', '#d9a24a', 5) + circ(29, 18, 8, GOLD)
    flag = 'M31 26C-10 4 -46 52 -104 24L-94 92C-44 116 -4 70 41 92z'
    s += f'<g class="ld-flag"><clipPath id="ldf"><path d="{flag}"/></clipPath>' + path(flag, WHITE) + '<g clip-path="url(#ldf)">'
    for r in range(5):
        for c in range(8):
            if (r + c) % 2: s += f'<rect x="{-112+c*19}" y="{4+r*22}" width="19" height="22" fill="{INK}" transform="skewY({[-6,8][c%2]*.3:.1f})"/>'
    s += '</g>' + path(flag, 'none', o) + '</g>'
    # antlers on the roof
    a = 'M268 84C262 74 246 74 232 66C196 62 170 40 166 6C164 -8 178 -10 182 4C184 -14 200 -22 204 -4C208 -24 226 -26 226 -6C232 -20 248 -18 246 0C246 16 240 26 248 40C254 52 272 58 278 66L284 66C290 58 308 52 314 40C322 26 316 16 316 0C314 -18 330 -20 336 -6C336 -26 354 -24 358 -4C362 -22 378 -14 380 4C384 -10 398 -8 396 6C392 40 366 62 330 66C316 74 300 74 294 84z'
    s += path(a, GOLD, o) + line('M190 14C196 34 208 46 224 52M214 4C214 22 222 36 234 44M372 14C366 34 354 46 338 52M348 4C348 22 340 36 328 44', '#c97f22', 4)
    # cargo: cooler, tent roll, raccoon
    s += rect(66, 124, 74, 52, RED2, 5).replace('/>', o + '/>') + rect(62, 112, 82, 18, WHITE, 5).replace('/>', o + '/>')
    s += '<g transform="translate(-14 -22)">' + path('M176 176Q168 150 176 134L170 114l17 8q9-4 18 0l17-8-6 20Q224 150 216 176z', '#8f979c', o) + path('M175 138q21-13 42 0l-7 14q-14-9-28 0z', INK) + circ(187, 141, 3.6, WHITE) + circ(205, 141, 3.6, WHITE) + path('M188 150q8 10 16 0-8-7-16 0z', WHITE) + circ(196, 150, 3, INK) + '</g>'
    s += rect(136, 146, 78, 32, '#5f8a3c', 16).replace('/>', o + '/>') + circ(152, 162, 9, '#88ae58') + line('M178 148v28M198 148v28', '#3c5c27', 5)
    # cab, bed and nose
    s += path('M38 176H206L220 106Q223 84 246 84H296Q318 84 326 102L348 164Q408 160 440 176Q462 188 462 216V240H38z', RED, o)
    s += path('M42 220H458V238H42z', RED2) + line('M46 186H200', '#e65a55', 5) + line('M352 176Q404 172 432 184', '#ee746a', 6) + line('M236 98Q240 93 250 93H292', '#ee746a', 5)
    s += path('M234 164L244 112Q246 104 254 104H292Q304 104 309 114L328 164z', '#0f5a6d', o)
    # driver: toque, beard, plaid sleeve, coffee out of the window
    s += path('M248 164Q246 140 270 138H290Q308 140 312 164z', RED2) + line('M260 164V142M276 164V140M294 164V142M250 152H310', INK, 3)
    s += circ(283, 126, 17, '#f0b98d') + path('M270 124Q268 146 286 146Q300 145 300 129Q292 137 284 133Q276 130 276 122z', '#5b3420') + path('M264 122Q262 100 284 100Q302 101 303 118z', RED) + rect(262, 115, 42, 9, CREAM, 4) + circ(281, 98, 7, CREAM) + circ(293, 127, 2.6, INK) + line('M290 137q6 1 8-3', WHITE, 3)
    s += line('M244 164H322', INK, 7)
    s += line('M262 170Q300 184 330 158', INK, 24) + line('M262 170Q300 184 330 158', '#d23b3b', 15) + circ(334, 154, 9, '#f0b98d')
    s += path('M326 126h24l-4 32h-16z', WHITE, f' stroke="{INK}" stroke-width="5" stroke-linejoin="round"') + rect(323, 118, 30, 10, RED, 3) + rect(329, 137, 18, 9, '#b4743c')
    s += line('M210 176V232M338 170V232', RED2, 4) + rect(220, 184, 24, 7, CREAM, 3)
    s += f'<path d="{LEAF}" fill="{CREAM}" transform="translate(275 204) scale(.0122)"/>'
    # Canada goose standing on the hood
    s += line('M392 164v12M404 164v12', INK, 4) + path('M372 150Q374 132 398 132Q412 132 414 122Q408 104 414 90Q418 78 430 80Q442 82 440 94L454 98 440 102Q432 106 432 122Q434 164 398 166Q376 166 366 146z', '#8a6240', f' stroke="{INK}" stroke-width="5" stroke-linejoin="round"') + path('M412 126Q408 104 414 90Q418 78 430 80Q442 82 440 94L454 98 440 102Q432 106 432 124Q422 132 412 126z', INK) + path('M422 90q7 0 8 10-8 3-9-3z', WHITE) + path('M398 164Q430 160 430 130Q420 138 412 134 414 154 398 164z', CREAM) + circ(431, 89, 2, WHITE)
    s += line('M464 86l16-8M466 97h18M464 108l15 8', CREAM, 5)
    # fenders, bumpers, lights
    s += path('M62 240Q64 190 114 190T168 240z', RED, o) + path('M318 240Q322 184 376 184T436 240z', RED, o) + line('M80 212Q92 200 112 199M340 206Q354 194 376 193', '#ee746a', 6)
    s += circ(114, 246, 41, INK) + circ(376, 246, 41, INK)
    s += rect(168, 236, 152, 12, CREAM, 5).replace('/>', o + '/>') + rect(20, 222, 38, 22, CREAM, 8).replace('/>', o + '/>') + rect(436, 222, 40, 22, CREAM, 8).replace('/>', o + '/>')
    s += rect(34, 192, 14, 24, '#ff7a4d', 5).replace('/>', o + '/>') + circ(452, 200, 15, INK) + circ(454, 200, 10, '#ffe9a8')
    return s

def wheel():
    s = circ(50, 50, 48, INK) + circ(50, 50, 36, CREAM) + circ(50, 50, 28, INK) + circ(50, 50, 24, RED) + circ(50, 50, 10, CREAM)
    return s + ''.join(f'<rect x="47" y="27" width="6" height="12" rx="3" fill="{CREAM}" transform="rotate({a} 50 50)"/>' for a in range(0, 360, 72))

def maple(flip):
    c1, c2, c3 = '#a8232c', '#d8452f', '#f08a4b'
    def cloud(cx, cy, r, c, k): return ''.join(circ(cx + math.cos(a) * r * 1.15, cy + math.sin(a) * r * .55, r * (.62 + .14 * math.sin(a * 3 + k)), c) for a in [i * math.pi / 4 for i in range(8)]) + f'<ellipse cx="{cx}" cy="{cy}" rx="{r*1.3:.0f}" ry="{r*.8:.0f}" fill="{c}"/>'
    s = path('M178 640Q206 470 178 330L120 250l22-10 52 62 12-90h26l-6 100 60-70 20 14-74 98Q232 480 268 640z', INK)
    return s + cloud(190, 210, 128, c1, 0) + cloud(150, 150, 112, c2, 1) + cloud(262, 176, 84, c2, 2) + cloud(170, 104, 76, c3, 3) + cloud(262, 134, 44, c3, 1)

def leaves():
    out = ''
    for i in range(9): out += f'<i style="left:{R.randint(2,96)}%;--s:{R.randint(14,26)}px;--c:{R.choice([RED, GOLD, "#e06a2c"])};--d:{R.uniform(7,13):.1f}s;--o:-{R.uniform(0,12):.1f}s;--x:{R.randint(-30,-12)}vw"><svg viewBox="-2100 -2100 4200 4200"><path d="{LEAF}"/></svg></i>'
    return out

def html():
    sv = lambda c, vb, body, extra='': f'<svg class="{c}" viewBox="{vb}" aria-hidden="true"{extra}>{body}</svg>'
    v = verge()
    return f'''<div id="loading" role="status" aria-label="Loading Double Double">
    <div class="ld-sun"></div>
    <div class="ld-cloud a"></div><div class="ld-cloud b"></div>
    <div class="ld-trip" id="loadTrip"><div class="ld-drift">{sv('ld-strip', f'0 0 {W} {H}', strip())}</div></div>
    <div class="ld-verge">{sv('', '0 0 1400 120', v)}{sv('', '0 0 1400 120', v)}{sv('', '0 0 1400 120', v)}</div>
    <div class="ld-road"><i class="ld-kerb"></i><i class="ld-dash"></i></div>
    <div class="ld-tree l">{sv('', '0 0 440 640', maple(0))}</div><div class="ld-tree r">{sv('', '0 0 440 640', maple(1))}</div>
    <div class="ld-leaves">{leaves()}</div>
    <img class="ld-logo" src="assets/title-logo-mobile.webp" alt="Double Double">
    <div class="ld-truck"><i class="ld-shadow"></i><i class="ld-wind"></i>{sv('ld-body', '-110 -30 600 320', truck())}{sv('ld-wheel w1', '0 0 100 100', wheel())}{sv('ld-wheel w2', '0 0 100 100', wheel())}</div>
    <div class="ld-panel">
      <div class="ld-track"><i id="loadBar"></i></div>
      <div class="ld-text"><span id="loadLabel">Loading</span><b id="loadPct">0%</b></div>
      <div class="ld-tip" id="loadTip" aria-hidden="true"></div>
      <div class="ld-err"><p>Some of the game didn't download. Check your connection and try again.</p><button class="btn primary sm" id="retryBtn">Try again</button> <button class="btn ghost sm" id="skipBtn">Play anyway</button></div>
    </div>
  </div>'''

if __name__ == '__main__':
    f = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; t = f.read_text(); block_html = '<!-- loading:start (drawn by tools/loading_scene.py) -->\n  ' + html() + '\n  <!-- loading:end -->'
    if 'loading:start' in t: t = re.sub(r'<!-- loading:start.*?loading:end -->', lambda _: block_html, t, flags=re.S)
    else: t = re.sub(r'<div id="loading">.*?\n  </div>', lambda _: block_html, t, flags=re.S)
    f.write_text(t); print(len(block_html) // 1024, 'KB')
