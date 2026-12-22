// SQUARE TWO: the road goes in through the front doors of a shopping mall and out the back. Two storeys of shops under a
// glass roof, galleries with people leaning on the rail, escalators, kiosks, hanging signs and a giant maple leaf mobile.
import * as THREE from 'three';
import { MALL, ROAD_HALF, toWorld } from './track.js';
import { LITE, defineProto, bake, getProto } from './instancer.js';
import * as M from './models.js';

const BAY = 10, SHOP = 19, BACK = 24, EDGE = 14.6, UP = 6.6, TOP = 13; // metres from the centre line, and heights
const RED = '#c8102e', CREAM = '#efe9dc', BRASS = '#c9a35a', DARK = '#2b2f33';
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const canvas = (w, h, draw) => { const k = LITE ? 0.5 : 1, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); draw(g, w, h); return c; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- the shops: a sign and the back wall with its goods, sixteen of them in one picture ----------
const SHOPS = [
  ['LULU LOON', '#1d1d1f', '#ffffff', 'clothes', '#efe7dd'], ['SPORT CHEQUE-MATE', '#d3202c', '#ffffff', 'shoes', '#e9edf0'], ['THE BEAVER & CO.', '#1f4d3a', '#f1d9a0', 'clothes', '#ecdfc6'], ['DOUBLE DOUBLE CAFÉ', '#6b1420', '#fff3dc', 'food', '#8a5a38'],
  ['INDI-GO READ', '#24407a', '#ffffff', 'books', '#e8dcc6'], ['TOQUE O\'CLOCK', '#0f766e', '#fff7e0', 'hats', '#e6efe9'], ['LOONIE TOYS', '#f2b705', '#7a1020', 'toys', '#fdf3d3'], ['SORRY SHOES', '#7a1f3d', '#ffe9ef', 'shoes', '#f4e4e4'],
  ['POUTINE PALACE', '#b5441c', '#fff0cf', 'food', '#6b3a22'], ['MOOSE JEANS', '#27456b', '#ffd9a0', 'clothes', '#dfe5ec'], ['MAPLE PHONES', '#f4f4f4', '#c8102e', 'screens', '#f3f5f7'], ['EH! BEAUTY', '#2a1b2e', '#f6b9cf', 'beauty', '#f7e6ee'],
  ['CANADIAN TIRED', '#c8102e', '#ffffff', 'tools', '#dfe2e4'], ['HOSER HOCKEY', '#12305e', '#ffffff', 'hockey', '#e4ebf3'], ['IGLOO GELATO', '#2f8fb5', '#ffffff', 'food', '#dff1f7'], ['TIMBER HOME', '#4b3524', '#f3dfbf', 'home', '#efe2cf'],
];
function goods(g, kind, r, W, H) { // the back wall, W x H pixels
  const shelf = (y) => { g.fillStyle = 'rgba(60,40,24,.75)'; g.fillRect(16, y, W - 32, 6); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(16, y + 6, W - 32, 9); }, hue = () => `hsl(${(r() * 360) | 0} ${45 + r() * 35}% ${38 + r() * 30}%)`;
  if (kind === 'clothes' || kind === 'hockey') for (const y of [40, 210]) {
    g.fillStyle = '#7d8388'; g.fillRect(20, y, W - 40, 5);
    for (let x = 28; x < W - 50; x += kind === 'hockey' ? 74 : 21 + r() * 8) {
      const c = kind === 'hockey' ? ['#c8102e', '#1b3f8b', '#f4f4f0', '#0f6b3d', '#f2b705'][(r() * 5) | 0] : `hsl(${[210, 20, 345, 90, 40][(r() * 5) | 0]} ${15 + r() * 45}% ${25 + r() * 50}%)`, w = kind === 'hockey' ? 60 : 19, h = 96 + r() * 26;
      g.fillStyle = c; g.beginPath(); g.moveTo(x + w * 0.3, y + 8); g.lineTo(x + w * 0.7, y + 8); g.lineTo(x + w, y + 26); g.lineTo(x + w * 0.9, y + h); g.lineTo(x + w * 0.1, y + h); g.lineTo(x, y + 26); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + w * 0.72, y + 26, w * 0.2, h - 26);
      if (kind === 'hockey') { g.fillStyle = '#fff'; g.fillRect(x + 5, y + h - 24, w - 10, 8); g.font = '800 30px Arial'; g.textAlign = 'center'; g.fillStyle = c === '#f4f4f0' ? '#c8102e' : '#fff'; g.fillText(String(((r() * 98) | 0) + 1), x + w / 2, y + 62); }
    }
  } else if (kind === 'food') {
    g.fillStyle = '#1d1a18'; g.fillRect(24, 26, W - 48, 120); g.font = '700 21px Georgia'; g.textAlign = 'left';
    ['CLASSIC  7.99', 'MAPLE  8.49', 'DOUBLE-DOUBLE  2.29', 'THE BIG SORRY  12', 'NANAIMO BAR  3.5', 'BEAVER BITE  6'].forEach((t, i) => { g.fillStyle = i % 2 ? '#ffd27a' : '#fff4dd'; g.fillText(t, 42 + (i % 2) * 230, 62 + ((i / 2) | 0) * 34); });
    g.fillStyle = '#c9b79a'; g.fillRect(16, 176, W - 32, 26); g.fillStyle = '#5a3a28'; g.fillRect(16, 270, W - 32, 114); g.fillStyle = '#efe6d6'; g.fillRect(10, 258, W - 20, 14);
    for (let x = 40; x < W - 60; x += 38) { g.fillStyle = hue(); g.beginPath(); g.arc(x + 12, 246, 13, Math.PI, 0); g.fill(); g.fillStyle = ['#f6f1e6', '#c8102e'][(r() * 2) | 0]; g.fillRect(x + 4, 150, 14, 26); }
  } else if (kind === 'screens') {
    for (let i = 0; i < 4; i++) { const x = 30 + i * 118, q = g.createLinearGradient(x, 40, x + 90, 200); q.addColorStop(0, hue()); q.addColorStop(1, hue()); g.fillStyle = '#16181a'; g.beginPath(); g.roundRect(x, 36, 92, 172, 12); g.fill(); g.fillStyle = q; g.beginPath(); g.roundRect(x + 5, 42, 82, 160, 8); g.fill(); }
    g.fillStyle = '#d9b98a'; g.fillRect(20, 286, W - 40, 16); for (let x = 40; x < W - 40; x += 34) { g.fillStyle = '#1d2124'; g.fillRect(x, 262, 18, 24); g.fillStyle = '#8fd0ff'; g.fillRect(x + 2, 264, 14, 18); }
  } else if (kind === 'home') {
    g.fillStyle = '#7b8f86'; g.beginPath(); g.roundRect(60, 236, 250, 90, 18); g.fill(); g.fillStyle = '#93a79e'; g.fillRect(84, 220, 96, 60); g.fillRect(190, 220, 96, 60); g.fillStyle = '#ffdf9e'; g.beginPath(); g.moveTo(370, 120); g.lineTo(440, 120); g.lineTo(462, 190); g.lineTo(348, 190); g.fill(); g.fillStyle = '#5a4634'; g.fillRect(402, 190, 6, 150);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#5a4634'; g.fillRect(40 + i * 78, 50, 62, 90); g.fillStyle = hue(); g.fillRect(46 + i * 78, 56, 50, 78); }
  } else for (let y = 92, n = 0; y < H - 10; y += 84, n++) { // shelves: shoes, books, hats, toys, beauty, tools
    shelf(y);
    for (let x = 24; x < W - 50;) {
      g.fillStyle = hue();
      if (kind === 'books') { const w = 7 + r() * 9, h = 44 + r() * 24; g.fillRect(x, y - h, w, h); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 1, y - h + 9, w - 2, 3); x += w + 1; }
      else if (kind === 'shoes') { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 26); g.lineTo(x + 16, y - 26); g.quadraticCurveTo(x + 22, y - 12, x + 42, y - 10); g.lineTo(x + 44, y); g.fill(); g.fillStyle = '#fff'; g.fillRect(x, y - 5, 44, 5); x += 54; }
      else if (kind === 'hats') { g.beginPath(); g.arc(x + 20, y - 14, 20, Math.PI, 0); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 1, y - 15, 42, 13); g.beginPath(); g.arc(x + 20, y - 38, 8, 0, 7); g.fill(); x += 56; }
      else if (kind === 'toys') { if (r() < 0.5) { g.beginPath(); g.arc(x + 20, y - 20, 18, 0, 7); g.arc(x + 20, y - 46, 13, 0, 7); g.arc(x + 9, y - 58, 5, 0, 7); g.arc(x + 31, y - 58, 5, 0, 7); g.fill(); } else { g.fillRect(x, y - 44, 40, 44); g.fillStyle = hue(); g.fillRect(x + 6, y - 36, 28, 18); } x += 52; }
      else if (kind === 'beauty') { const h = 24 + r() * 30; g.fillRect(x, y - h, 13, h); g.fillStyle = '#d9b45b'; g.fillRect(x + 3, y - h - 9, 7, 9); x += 19; }
      else { if (n % 2) { g.fillRect(x, y - 40, 46, 40); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + 6, y - 28, 34, 10); } else { g.fillStyle = '#23272a'; g.beginPath(); g.arc(x + 24, y - 27, 27, 0, 7); g.fill(); g.fillStyle = '#b9c0c5'; g.beginPath(); g.arc(x + 24, y - 27, 15, 0, 7); g.fill(); } x += 58; }
    }
  }
}
const shopPictures = () => texture(canvas(2048, 2048, (g) => SHOPS.forEach(([name, bg, fg, kind, wall], i) => {
  const r = rand(31 + i * 7), x = (i % 4) * 512, y = ((i / 4) | 0) * 512; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, 512, 512); g.clip();
  g.fillStyle = bg; g.fillRect(0, 0, 512, 116); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, 512, 8); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 108, 512, 8);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${name.length > 14 ? 40 : 54}px ${i % 3 === 1 ? '"Arial Black", Arial' : i % 3 === 2 ? 'Georgia, serif' : '"Trebuchet MS", Arial'}`; g.fillText(name, 256, 60, 470); g.textBaseline = 'alphabetic';
  g.translate(0, 120); const q = g.createLinearGradient(0, 0, 0, 392); q.addColorStop(0, '#fff8e6'); q.addColorStop(0.25, wall); q.addColorStop(1, wall); g.fillStyle = q; g.fillRect(0, 0, 512, 392);
  goods(g, kind, r, 512, 392); const s = g.createLinearGradient(0, 0, 0, 392); s.addColorStop(0, 'rgba(255,244,214,.35)'); s.addColorStop(0.4, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(50,30,14,.3)'); g.fillStyle = s; g.fillRect(0, 0, 512, 392); g.restore();
})));

// polished stone lanes: pale slabs, brass lane lines and a red leaf in the middle every 22 metres
const lanePicture = () => texture(canvas(1024, 1024, (g, W) => {
  const r = rand(8), n = 16, q = W / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const edge = x < 2 || x > 13, l = edge ? 46 + r() * 5 : 74 + r() * 7; g.fillStyle = edge ? `hsl(8 22% ${l}%)` : `hsl(${34 + r() * 8} 20% ${l}%)`; g.fillRect(x * q, y * q, q, q); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '90,70,56'},${0.05 + r() * 0.12})`; g.fillRect(r() * W, r() * W, 2 + r() * 5, 2 + r() * 5); }
  g.fillStyle = 'rgba(70,56,44,.35)'; for (let i = 0; i < n; i++) { g.fillRect(i * q, 0, 2, W); g.fillRect(0, i * q, W, 2); }
  g.fillStyle = '#a87d35'; for (const x of [2 * q, 14 * q]) g.fillRect(x - 5, 0, 10, W); for (const d of [-4.4, 4.4]) for (let i = 0; i < 4; i++) g.fillRect((d / 22 + 0.5) * W - 5, i * 256, 10, 130);
  for (const x of [-9, 9]) { g.fillStyle = '#8f1d24'; g.fillRect(W / 2 + x - 4, 0, 8, W); }
  g.save(); g.translate(W / 2, W / 2); g.fillStyle = '#efe6d6'; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.fill(); g.strokeStyle = '#a87d35'; g.lineWidth = 10; g.stroke(); g.fillStyle = RED; g.scale(1.15, 1.15); leaf(g); g.restore();
}));
function leaf(g) { // a maple leaf about 200 wide, centred
  const p = [[0, -100], [18, -62], [44, -76], [36, -20], [62, -46], [68, -30], [98, -36], [86, -4], [100, 8], [50, 48], [54, 64], [6, 56], [6, 100]]; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = p.length - 1; i >= 0; i--) g.lineTo(-p[i][0], p[i][1]); g.closePath(); g.fill();
}
const tilePicture = () => texture(canvas(512, 512, (g, W) => { const r = rand(4); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `hsl(36 ${16 + r() * 8}% ${(x + y) % 8 === 0 ? 62 : 82 + r() * 6}%)`; g.fillRect(x * 64, y * 64, 63, 63); } g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#b5a992'; g.fillRect(0, 0, W, W); }));

// ---------- things that stand about ----------
export function mallProtos() {
  if (getProto('mannequin:0')) return;
  const small = [[1, Infinity]], put = (n, g, opts = { view: 120 }) => defineProto(n, small.map(([, dist]) => ({ parts: bake(g), dist })), opts);
  ['#c8102e', '#1f4d7a', '#e0a526', '#2f6b4f'].forEach((c, i) => {
    const g = new THREE.Group(), s = '#e9ddcf'; M.cyl(g, 0.3, 0.06, '#9aa0a4', 0, 0.03, 0); M.cyl(g, 0.1, 0.9, i % 2 ? '#2c3440' : s, -0.12, 0.5, 0); M.cyl(g, 0.1, 0.9, i % 2 ? '#2c3440' : s, 0.12, 0.5, 0); M.cyl(g, 0.24, 0.72, c, 0, 1.26, 0); if (i % 2 === 0) M.cone(g, 0.42, 0.8, c, 0, 0.95, 0); M.cyl(g, 0.07, 0.7, c, -0.31, 1.2, 0, { rz: -0.2 }); M.cyl(g, 0.07, 0.7, c, 0.31, 1.2, 0, { rz: 0.2 }); M.sph(g, 0.14, s, 0, 1.82, 0, { ry: 0.18 }); put('mannequin:' + i, g);
  });
  for (let k = 0; k < 2; k++) { const g = new THREE.Group(), r = rand(60 + k); M.cyl(g, 0.04, 1.4, '#8d949a', 0, 0.7, 0); M.box(g, 1.3, 0.05, 0.05, '#8d949a', 0, 1.4, 0); for (let i = 0; i < 9; i++) M.box(g, 0.1, 0.85, 0.5, `hsl(${(r() * 360) | 0}, 45%, ${35 + ((r() * 35) | 0)}%)`, -0.56 + i * 0.14, 0.95, 0); put('rack:' + k, g); }
  ['#c8102e', '#1f7a8c', '#e0a526'].forEach((c, i) => { const g = new THREE.Group(); M.box(g, 0.34, 0.42, 0.16, c, 0, 0.21, 0); M.box(g, 0.2, 0.12, 0.17, '#ffffff', 0, 0.24, 0); M.box(g, 0.18, 0.02, 0.02, '#fff', 0, 0.54, 0); put('bag:' + i, g, { view: 70, shadow: false }); });
  [['PRETZEL-EH', '#8a4b1f'], ['MAPLE FUDGE', RED], ['PHONE CASES 2 FOR $5', '#1f5f8c'], ['FREE SAMPLES (1)', '#2f6b4f']].forEach(([t, c], i) => {
    const g = new THREE.Group(), r = rand(90 + i); M.box(g, 3.4, 1.05, 2, '#f1e7d5', 0, 0.55, 0); M.box(g, 3.6, 0.1, 2.2, '#6b4a30', 0, 1.12, 0); M.box(g, 3.5, 0.2, 2.1, c, 0, 0.12, 0); for (const x of [-1.6, 1.6]) for (const z of [-0.9, 0.9]) M.cyl(g, 0.05, 1.9, BRASS, x, 2, z);
    M.box(g, 3.9, 0.16, 2.5, c, 0, 3, 0); for (const z of [-1.26, 1.26]) M.sign(g, [t], c, '#fff6e2', 3.7, 0, 3.35, z, z < 0 ? Math.PI : 0, { w: 512, h: 90 }); for (const x of [-1.96, 1.96]) M.sign(g, [t], c, '#fff6e2', 2.4, x, 3.35, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2, { w: 512, h: 128 });
    for (let k = 0; k < 14; k++) M.box(g, 0.24, 0.16 + r() * 0.3, 0.24, `hsl(${(r() * 360) | 0}, 60%, 55%)`, -1.4 + r() * 2.8, 1.3, -0.8 + r() * 1.6); put('kiosk:' + i, g, { view: 170 });
  });
  { const g = new THREE.Group(), N = 16, L = 13; // an escalator: up 6.5 m towards +z
    const a = Math.atan2(6.5, L), H = Math.hypot(6.5, L); for (const x of [-0.75, 0.75]) { M.box(g, 0.08, 0.95, H, '#a9c4cc', x, 3.9, 0, { rx: -a }); M.box(g, 0.16, 0.1, H + 0.6, '#1d2023', x, 4.42, 0, { rx: -a }); M.box(g, 0.2, 0.5, H, '#c9ced2', x, 3.2, 0, { rx: -a }); }
    for (let i = 0; i < N; i++) M.box(g, 1.3, 0.38, L / N + 0.02, i % 2 ? '#4a5054' : '#5b6266', 0, 0.2 + (i / N) * 6.5, -L / 2 + (i + 0.5) * (L / N)); M.box(g, 1.7, 0.4, H, '#8c9296', 0, 2.8, 0, { rx: -a }); put('escalator', g, { view: 260 }); }
  { const g = new THREE.Group(); for (let i = 0; i < 3; i++) M.cyl(g, 0.42 - i * 0.1, 0.1, BRASS, 0, 0.7 - i * 0.3, 0); M.sph(g, 0.34, '#fff2cf', 0, 0, 0, {}); g.children[3].material = M.mat('#fff2cf', { emissive: '#ffdf9a', emissiveIntensity: 1.4 }); M.cyl(g, 0.02, 3, DARK, 0, 2.2, 0); put('pendant', g, { view: 240, shadow: false }); }
}

// ---------- shapes ----------
function quad(g, mat, s, d, y0, y1, w, rot, u0, v0, u1, v1) { // an upright picture facing the road
  const geo = new THREE.PlaneGeometry(w, y1 - y0), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); const m = new THREE.Mesh(geo, mat); return [g, m, s, d, (y0 + y1) / 2, rot];
}
export function* mallBlock(w, c, s0, s1, r) {
  mallProtos(); yield;
  const g = c.g, K = ROAD_HALF, ci = Math.round((s0 - MALL.s0) / 60), first = ci === 0, last = s1 >= MALL.s1 - 1;
  const lanes = w.getMat('mallLanes', () => new THREE.MeshStandardMaterial({ map: lanePicture(), color: '#b3aca4', roughness: 0.22, metalness: 0.02, envMapIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const tile = w.getMat('mallTile', () => new THREE.MeshStandardMaterial({ map: tilePicture(), color: '#cdc5ba', roughness: 0.3, envMapIntensity: 0.5 }));
  const shop = w.getMat('mallShops', () => { const t = shopPictures(); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.62, roughness: 0.6, envMapIntensity: 0.3 }); });
  const glass = w.getMat('mallGlass', () => new THREE.MeshStandardMaterial({ color: '#cfe4ea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }));
  const lamp = M.mat('#fff4dc', { emissive: '#ffe6b0', emissiveIntensity: 1.1 }), wallM = M.mat('#ead9bd', { emissive: '#ffd9a0', emissiveIntensity: 0.34 }), soffit = M.mat('#f3eee4', { emissive: '#ffe4bd', emissiveIntensity: 0.36 });
  const box = (a, h, b, col, s, d, y, mat) => { const m = M.box(g, a, h, b, col, 0, y, 0, mat ? { material: mat } : {}); w.place(m, s, d); return m; }; // a across, b along the road
  yield;
  g.add(w.ribbon(s0, s1, -K, K, 0.045, lanes, 1, false, 22));
  for (const side of [-1, 1]) {
    const sd = (a, b) => (side > 0 ? [a, b] : [-b, -a]), rot = side > 0 ? Math.PI / 2 : -Math.PI / 2, mid = (s0 + s1) / 2;
    g.add(w.ribbon(s0, s1, ...sd(K + 0.6, BACK), 0.18, tile, 6, false, 6), w.ribbon(s0, s1, ...sd(EDGE, SHOP + 0.2), UP, tile, 6, false, 6));
    // long pieces: gallery slab, its bright edge, hand rail, ceilings, outside wall, light strips
    box(SHOP - EDGE + 5, 0.45, 60, '', mid, side * (EDGE + SHOP + 5) / 2, UP - 0.26, soffit); box(0.25, 0.75, 60, RED, mid, side * EDGE, UP - 0.25); box(0.3, 0.1, 60, '', mid, side * (EDGE - 0.02), UP - 0.66, lamp);
    box(0.09, 0.09, 60, BRASS, mid, side * EDGE, UP + 1.12); g.add(w.wallStrip(s0, s1, side * EDGE, UP + 0.1, UP + 1.08, glass));
    box(BACK - EDGE + 2, 0.5, 60, '', mid, side * (EDGE + BACK + 1.6) / 2, TOP + 0.3, soffit); box(0.5, 1.5, 60, CREAM, mid, side * EDGE, TOP + 0.9); box(0.2, 0.12, 60, '', mid, side * (EDGE + 1.6), TOP + 0.03, lamp); box(0.2, 0.12, 60, '', mid, side * (EDGE + 2.4), UP - 0.52, lamp);
    box(0.6, TOP + 3, 60, '#cfc8ba', mid, side * (BACK + 0.9), (TOP + 3) / 2);
    yield;
    for (let b = 0; b < 60 / BAY; b++) for (const floor of [0, 1]) {
      const s = s0 + (b + 0.5) * BAY, y = floor ? UP : 0.18, h = floor ? TOP - UP : UP - 0.5, k = (ci * 6 + b * 2 + (side > 0 ? 7 : 0) + floor * 5) % 16, u = (k % 4) / 4, v = 1 - ((k / 4) | 0) / 4, col = SHOPS[k][1], deep = floor ? SHOP + 3 : Math.min(BACK, SHOP + 4.4);
      const put = ([, m, ss, d, yy, ro]) => { m.position.set(0, yy, 0); g.add(m); w.place(m, ss, d, ro); };
      const e = 0.004; put(quad(g, shop, s, side * deep, y, y + h - 0.2, BAY - 0.5, rot, u + e, v - 0.25 + e, u + 0.25 - e, v - 0.0605 + 0.002)); // goods
      { const q = deep - SHOP - 0.4; put(quad(g, shop, s + BAY / 2 - 0.3, side * (deep + SHOP + 0.4) / 2, y, y + h - 0.2, q, Math.PI, u + e, v - 0.25 + e, u + e + Math.min(0.24, 0.242 * q / (BAY - 0.5)), v - 0.0585)); } // more shelves on the wall that faces the driver
      put(quad(g, shop, s, side * (SHOP - 0.3), y + h - 1.75, y + h - 0.25, BAY - 1.2, rot, u + e, v - 0.056, u + 0.25 - e, v - e)); // sign
      box(0.4, 1.7, BAY - 0.9, col, s, side * (SHOP - 0.05), y + h - 1); box(deep - SHOP + 0.5, h, 0.5, '', s0 + b * BAY, side * (deep + SHOP) / 2, y + h / 2, wallM); box(0.5, h, 0.8, b % 2 ? CREAM : '#d9cfbd', s0 + b * BAY, side * (SHOP - 0.15), y + h / 2);
      box(deep - SHOP - 0.4, 0.08, 1.4, '', s, side * (deep + SHOP) / 2, y + h - 0.35, lamp);
      for (const o of [-3, 3]) { const p = M.box(g, 0.06, h - 2, 3.4, '', 0, y + (h - 2) / 2, 0, { material: glass }); w.place(p, s + o, side * SHOP); box(0.12, h - 1.9, 0.08, DARK, s + Math.sign(o) * 1.3, side * SHOP, y + (h - 2) / 2); }
      if (!floor) {
        for (const o of [-3.6, 2.6]) w.inst(c, 'mannequin:' + ((k + (o > 0 ? 1 : 0)) % 4), s + o, side * (SHOP + 1), -rot + r() - 0.5, 1, 0.18);
        if (SHOPS[k][3] === 'clothes' || SHOPS[k][3] === 'hockey') { w.inst(c, 'rack:0', s - 1.5, side * (SHOP + 2.6), r(), 1, 0.18); w.inst(c, 'rack:1', s + 1.8, side * (SHOP + 3), r(), 1, 0.18); }
        if (r() < 0.7) w.inst(c, 'stand:' + ((r() * 4) | 0), s + r() * 3 - 1.5, side * (SHOP + 2.4), r() * 6, 1, 0.18);
      }
      if (b % 2 && floor) yield;
    }
    yield;
    // galleries: columns, shoppers at the rail
    for (let s = s0 + 5; s < s1; s += 20) { const p = M.cyl(g, 0.34, TOP, '#f4efe4', 0, TOP / 2, 0); p.material = soffit; w.place(p, s, side * (EDGE + 0.55)); for (const y of [0.4, UP - 0.9, TOP - 0.4]) { const q = M.cyl(g, 0.46, 0.35, BRASS, 0, y, 0); w.place(q, s, side * (EDGE + 0.55)); } }
    for (let s = s0 + r() * 5; s < s1; s += 3.5 + r() * 6) w.inst(c, 'stand:' + ((r() * 4) | 0), s, side * (EDGE + 0.7 + r() * 0.3), -rot + r() - 0.5, 1, UP + 0.02);
    // ground floor: kiosks, trees, benches, people with bags
    for (let s = s0 + 8, i = 0; s < s1 - 4; s += 13, i++) {
      const k = (i + ci + (side > 0 ? 2 : 0)) % 4, d = side * (K + 2.9);
      if (k === 0) w.inst(c, 'kiosk:' + ((ci + i + (side > 0 ? 1 : 0)) % 4), s, d, rot, 1, 0.18);
      else if (k === 2) { const p = M.cyl(g, 1.05, 0.8, '#d8cdb8', 0, 0.55, 0); w.place(p, s, d); w.inst(c, 'tree_summer', s, d, r() * 6, 0.62, 0.8); w.inst(c, 'bench', s + 2.6, d, -rot, 1, 0.18); w.inst(c, 'bench', s - 2.6, d, -rot, 1, 0.18); }
      else { w.inst(c, 'st_basket', s, side * (EDGE - 0.4), 0, 1.3, UP - 1.9); if (k === 1) w.inst(c, 'recycle_bin', s + 3, side * (K + 1.7), -rot, 1, 0.18); }
      for (let q = 0; q < 3; q++) { const ss = s + 3 + r() * 9, dd = side * (K + 2 + r() * 5), ry = r() * 6; w.inst(c, 'stand:' + ((r() * 4) | 0), ss, dd, ry, 1, 0.18); if (r() < 0.8) w.inst(c, 'bag:' + ((r() * 3) | 0), ss + 0.35, dd, ry, 1, 0.42); }
    }
    if (ci % 2 === (side > 0 ? 0 : 1)) { w.inst(c, 'escalator', s0 + 34, side * (EDGE - 1.1), 0, 1, 0.18); for (const [o, y] of [[-3.5, 2], [0.4, 3.9], [3.2, 5.2]]) w.inst(c, 'stand:' + ((r() * 4) | 0), s0 + 34 + o, side * (EDGE - 1.1), 0, 1, y - 0.3); }
  }
  w.crowd(c, s0, r, 'summer', 22, K + 2, 5.4);
  yield;
  // glass roof on white ribs, lanterns, hanging signs
  const A = EDGE, R = 6.2, N = 10, arc = (i) => { const a = (i / N) * Math.PI; return [-Math.cos(a) * A, TOP + 1.4 + Math.sin(a) * R]; };
  for (let i = 0; i < N; i++) { const [x0, y0] = arc(i), [x1, y1] = arc(i + 1), L = Math.hypot(x1 - x0, y1 - y0), q = Math.atan2(y1 - y0, x1 - x0);
    const p = M.box(g, L, 0.05, 60, '', 0, (y0 + y1) / 2, 0, { material: glass }); p.rotation.order = 'YXZ'; w.place(p, (s0 + s1) / 2, (x0 + x1) / 2); p.rotation.z = -q; // +x of the piece points to the left of the road
    for (let s = s0; s < s1; s += 10) { const b = M.box(g, L + 0.15, s % 20 < 10 ? 0.55 : 0.3, 0.3, '#f7f5ef', 0, (y0 + y1) / 2, 0); b.rotation.order = 'YXZ'; w.place(b, s, (x0 + x1) / 2); b.rotation.z = -q; }
    if (i) box(0.16, 0.24, 60, '#f7f5ef', (s0 + s1) / 2, x0, y0); }
  yield;
  for (let s = s0 + 10; s < s1; s += 20) for (const d of [-7.4, 7.4]) w.inst(c, 'pendant', s, d, 0, 1.25, 11.4);
  const hang = (s, lines, bg, fg, W2 = 9) => { const o = new THREE.Group(); M.sign(o, lines, bg, fg, W2, 0, 10.9, 0.12, 0, { w: 768, h: 192, border: fg }); M.sign(o, lines, bg, fg, W2, 0, 10.9, -0.12, Math.PI, { w: 768, h: 192, border: fg }); for (const x of [-W2 / 2 + 0.4, W2 / 2 - 0.4]) M.cyl(o, 0.03, 5.6, DARK, x, 14.8, 0); w.place(o, s, 0, Math.PI); g.add(o); };
  hang(s0 + 30, ...[[['SORRY SALE', 'EVERYTHING 50% OFF, EH'], RED, '#ffffff'], [['FOOD COURT ↑', 'POUTINE · GELATO · REGRET'], '#1f4d3a', '#ffe9bd'], [['PLEASE DRIVE SLOWLY', 'WET FLOOR'], '#f2b705', '#1d1d1f'], [['BOXING WEEK', 'ALL YEAR LONG'], '#24407a', '#ffffff'], [['LOST? SO ARE WE', 'ASK A MOOSE'], '#6b1420', '#fff3dc'], [['EXIT → STADIUM', 'COME BACK SOON, EH!'], '#1b6e3a', '#ffffff']][ci % 6]);
  if (ci === 2 || ci === 3) { // a mobile of maple leaves over the centre court
    const shape = new THREE.Shape(); { const p = [[0, 100], [18, 62], [44, 76], [36, 20], [62, 46], [68, 30], [98, 36], [86, 4], [100, -8], [50, -48], [54, -64], [6, -56], [6, -100]]; p.forEach(([x, y], i) => (i ? shape.lineTo(x / 100, y / 100) : shape.moveTo(x / 100, y / 100))); for (let i = p.length - 1; i >= 0; i--) shape.lineTo(-p[i][0] / 100, p[i][1] / 100); }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }); geo.translate(0, 0, -0.06);
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(geo, M.mat(['#c8102e', '#e2562b', '#e89a2c', '#a30d24'][i % 4])), k = 0.55 + r() * 0.8, a = i * 2.4; m.scale.setScalar(k); m.position.y = 11.8 + (i % 5) * 0.95; g.add(m); w.place(m, s0 + (ci === 2 ? 54 : 6) + Math.sin(a) * 4.6, Math.cos(a) * 7, r() * 6); const t = M.cyl(g, 0.015, 20 - m.position.y - 1, DARK, 0, (20 + m.position.y) / 2 - 0.5, 0); t.position.x = m.position.x; t.position.z = m.position.z; }
  }
  yield;
  // the two fronts
  if (first || last) {
    const s = first ? s0 : s1 - 0.2, f = new THREE.Group(), z = 0; // built facing +z, towards the approaching road (or the road beyond)
    const H = 21, W2 = 42, hole = K + 3.4, sh = new THREE.Shape(); sh.moveTo(-W2, 0); sh.lineTo(-hole, 0); sh.lineTo(-hole, 9.5); sh.absellipse(0, 9.5, hole, 3.4, Math.PI, 0, true); sh.lineTo(hole, 0); sh.lineTo(W2, 0); sh.lineTo(W2, 15); sh.lineTo(20, 15); sh.lineTo(20, H); sh.lineTo(-20, H); sh.lineTo(-20, 15); sh.lineTo(-W2, 15); sh.closePath();
    const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 24 }), M.mat('#ece7dc')); wall.position.z = z - 1.2; f.add(wall);
    const rim = new THREE.Shape(); rim.absellipse(0, 9.5, hole + 0.9, 4.3, Math.PI, 0, true); rim.lineTo(hole, 9.5); rim.absellipse(0, 9.5, hole, 3.4, 0, Math.PI, false); rim.closePath(); const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: 0.9, bevelEnabled: false, curveSegments: 24 }), M.mat(RED)); f.add(arch);
    for (const x of [-1, 1]) { M.box(f, 0.9, 9.5, 0.9, RED, x * (hole + 0.45), 4.75, 0.45); for (let i = 0; i < 6; i++) { M.box(f, 3.4, 9, 0.2, '#9cc3cf', x * (hole + 4.4 + i * 4), 6.2, 0.05, { material: M.mat('#7fa9b8', { emissive: '#ffd99a', emissiveIntensity: 0.28 }) }); M.box(f, 0.25, 10, 0.6, '#f8f6f0', x * (hole + 2.5 + i * 4), 6, 0.3); } M.box(f, 27, 0.5, 3.2, RED, x * (hole + 14.2), 11.2, 1.4); M.box(f, W2 - 20, 0.6, 1.6, '#c9c1b1', x * 31, 15.2, -0.4); }
    M.box(f, 41, 0.7, 2, '#c9c1b1', 0, H + 0.2, -0.4);
    M.sign(f, ['SQUARE TWO'], '#ece7dc', RED, 30, 0, 17.6, 0.12, 0, { w: 1536, h: 220, leaf: RED }); M.sign(f, [first ? 'SHOPPING CENTRE · YES, DRIVE IN' : 'THANK YOU · COME AGAIN, EH'], RED, '#ffffff', 22, 0, 14.6, 0.14, 0, { w: 1536, h: 110 });
    w.place(f, s, 0, first ? Math.PI : 0); g.add(f);
  }
}
