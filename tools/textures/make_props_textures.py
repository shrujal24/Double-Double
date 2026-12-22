# Generates the small decal textures used by the street-furniture, construction and
# streetcar models (all original, drawn with Pillow). Run: python3 tools/textures/make_props_textures.py
import os, sys
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets/textures'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(s): return ImageFont.truetype(FONT, s)

def save(im, name): im.convert('RGB').save(os.path.join(OUT, name), quality=88); print(name)

# streetcar destination sign (amber LED on black)
im = Image.new('RGB', (512, 96), '#0b0b0b'); d = ImageDraw.Draw(im)
d.text((256, 48), '504 KING', font=font(56), fill='#ffb21a', anchor='mm'); save(im, 'dest_504.jpg')
# chevron sign: black chevrons on orange
im = Image.new('RGB', (256, 256), '#f26a10'); d = ImageDraw.Draw(im)
for x in (40, 130):
    d.polygon([(x, 30), (x + 60, 128), (x, 226), (x + 45, 226), (x + 105, 128), (x + 45, 30)], fill='#111')
d.rectangle([0, 0, 255, 255], outline='#111', width=8); save(im, 'chevron.jpg')
# arrow board: amber lamps on black, arrow to the right
im = Image.new('RGB', (512, 256), '#080808'); d = ImageDraw.Draw(im)
def lamp(x, y): d.ellipse([x - 13, y - 13, x + 13, y + 13], fill='#ffb000'); d.ellipse([x - 6, y - 6, x + 2, y + 2], fill='#fff2b0')
for x in range(60, 400, 34): lamp(x, 128)
for k in range(5): lamp(400 - k * 30, 128 - k * 22); lamp(400 - k * 30, 128 + k * 22)
for x in (30, 482):
    for y in (30, 226): lamp(x, y)
save(im, 'arrowboard.jpg')
# barricade stripes: orange/white diagonal reflective
im = Image.new('RGB', (256, 64), '#ffffff'); d = ImageDraw.Draw(im)
for x in range(-64, 320, 64): d.polygon([(x, 64), (x + 32, 64), (x + 64, 0), (x + 32, 0)], fill='#f26a10')
save(im, 'stripes.jpg')
# green parking sign
im = Image.new('RGB', (256, 384), '#ffffff'); d = ImageDraw.Draw(im)
d.rectangle([8, 8, 247, 375], outline='#137a3a', width=10)
d.ellipse([58, 30, 198, 170], outline='#137a3a', width=14); d.text((128, 102), 'P', font=font(110), fill='#137a3a', anchor='mm')
d.text((128, 230), '1 HR', font=font(58), fill='#137a3a', anchor='mm')
d.text((128, 300), '8AM-6PM', font=font(40), fill='#137a3a', anchor='mm'); save(im, 'parking_sign.jpg')
# street-name blade
im = Image.new('RGB', (512, 96), '#123f7a'); d = ImageDraw.Draw(im)
d.rectangle([4, 4, 507, 91], outline='#fff', width=4); d.text((256, 48), 'QUEEN ST W', font=font(48), fill='#fff', anchor='mm'); save(im, 'street_blade.jpg')
# pedestrian signal faces (walk white figure / orange hand) side by side
im = Image.new('RGB', (256, 128), '#050505'); d = ImageDraw.Draw(im)
d.ellipse([48, 22, 70, 44], fill='#f4f4f4'); d.line([(59, 46), (59, 80)], fill='#f4f4f4', width=10)
d.line([(59, 80), (44, 108)], fill='#f4f4f4', width=9); d.line([(59, 80), (76, 108)], fill='#f4f4f4', width=9)
d.line([(59, 52), (40, 74)], fill='#f4f4f4', width=8); d.line([(59, 52), (80, 70)], fill='#f4f4f4', width=8)
d.rounded_rectangle([160, 40, 220, 100], 14, fill='#ff7a00')
for k in range(4): d.rounded_rectangle([164 + k * 14, 14, 175 + k * 14, 50], 5, fill='#ff7a00')
save(im, 'ped_signal.jpg')
# recycling bin front (Toronto-style 4 stream labels)
im = Image.new('RGB', (512, 256), '#4a5058'); d = ImageDraw.Draw(im)
for i, (c, t) in enumerate([('#1f5fbf', 'RECYCLING'), ('#2f8f3a', 'ORGANICS'), ('#202020', 'GARBAGE')]):
    x = 10 + i * 168; d.rectangle([x, 40, x + 150, 230], fill=c); d.rectangle([x + 20, 60, x + 130, 82], fill='#111')
    d.text((x + 75, 160), t, font=font(22), fill='#fff', anchor='mm')
save(im, 'bin_front.jpg')
# pizza slice top
im = Image.new('RGB', (128, 128), '#e8b34a'); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 127, 18], fill='#b9772a')
for (x, y) in [(30, 50), (80, 40), (60, 85), (95, 90), (40, 110)]: d.ellipse([x - 11, y - 11, x + 11, y + 11], fill='#b3261e')
save(im, 'pizza.jpg')

# leaf-cluster cards (RGBA) for the tree crowns: many small maple / round leaves
import math, random
def leaf_card(name, cols, shape='maple', n=170, seed=1):
    random.seed(seed)
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n):
        a = random.random() * 2 * math.pi; rr = 230 * math.sqrt(random.random())
        cx, cy = 256 + math.cos(a) * rr, 256 + math.sin(a) * rr * 0.9
        s = random.uniform(16, 30); rot = random.random() * 2 * math.pi
        c = random.choice(cols); k = random.uniform(0.75, 1.1)
        col = tuple(max(0, min(255, int(v * k))) for v in c) + (255,)
        if shape == 'maple':
            pts = []
            for j in range(10):
                t = rot + j * math.pi / 5; R = s if j % 2 == 0 else s * 0.5
                pts.append((cx + math.cos(t) * R, cy + math.sin(t) * R))
        else:
            pts = [(cx + math.cos(rot + j * math.pi / 4) * s * (0.6 if j % 2 else 0.8), cy + math.sin(rot + j * math.pi / 4) * s * (0.6 if j % 2 else 0.8)) for j in range(8)]
        d.polygon(pts, fill=col)
        if shape != 'maple' and random.random() < 0.3:
            d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(255, 240, 245, 255))
    im.save(os.path.join(OUT, name)); print(name)

leaf_card('leaves_summer.png', [(58, 120, 40), (78, 145, 52), (44, 98, 34), (96, 160, 60)], seed=1)
leaf_card('leaves_fall.png', [(222, 92, 20), (240, 150, 25), (190, 40, 25), (235, 190, 50), (205, 70, 30)], seed=2)
leaf_card('leaves_cherry.png', [(250, 182, 205), (245, 205, 220), (232, 140, 175), (255, 225, 235)], shape='round', n=230, seed=3)
leaf_card('leaves_pine.png', [(30, 80, 50), (40, 96, 58), (24, 66, 42)], shape='round', n=260, seed=4)

# street banners for lantern posts
def maple(d, cx, cy, s, fill):
    pts = [(0, -1), (0.12, -0.62), (0.38, -0.78), (0.3, -0.36), (0.72, -0.5), (0.62, -0.2), (0.9, -0.08), (0.42, 0.22), (0.5, 0.42),
           (0.06, 0.36), (0.06, 0.8), (-0.06, 0.8), (-0.06, 0.36), (-0.5, 0.42), (-0.42, 0.22), (-0.9, -0.08), (-0.62, -0.2), (-0.72, -0.5), (-0.3, -0.36), (-0.38, -0.78), (-0.12, -0.62)]
    d.polygon([(cx + x * s, cy + y * s) for x, y in pts], fill=fill)
im = Image.new('RGB', (256, 512), '#b5121b'); d = ImageDraw.Draw(im)
d.rectangle([0, 0, 255, 30], fill='#8e0d14'); d.rectangle([0, 482, 255, 511], fill='#8e0d14')
maple(d, 128, 240, 92, '#ffffff'); save(im, 'banner_maple.jpg')
im = Image.new('RGB', (256, 512), '#1d4f8f'); d = ImageDraw.Draw(im)
d.polygon([(10, 330), (90, 190), (130, 250), (170, 160), (246, 330)], fill='#e8f0f6')
d.polygon([(10, 330), (90, 190), (110, 230), (60, 330)], fill='#9fb8cc')
d.rectangle([0, 330, 255, 420], fill='#2a9d8f'); d.rectangle([0, 420, 255, 511], fill='#163d6e'); save(im, 'banner_van.jpg')

im = Image.new('RGB', (512, 96), '#0b0b0b'); d = ImageDraw.Draw(im)
d.text((256, 48), '202 CITY CTR', font=font(50), fill='#ffb21a', anchor='mm'); save(im, 'dest_ctrain.jpg')

im = Image.new('RGB', (1024, 192), '#d8d2c8'); d = ImageDraw.Draw(im)
d.rectangle([40, 36, 160, 156], outline='#c8102e', width=16); d.rectangle([76, 72, 124, 120], fill='#c8102e')
d.text((200, 96), 'SQUARE TWO', font=font(110), fill='#222222', anchor='lm'); save(im, 'mall_sign.jpg')
