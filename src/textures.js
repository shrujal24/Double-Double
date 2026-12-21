// All "artwork" is painted on canvases at runtime, so the game needs no image files.
import * as THREE from 'three';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

// Tileable soft noise: a small random grid drawn 3x3 and scaled up with smoothing, centre tile kept.
function noiseCanvas(w, h, cells, seed = Math.random) {
  const [sm, sg] = canvas(cells, cells);
  const img = sg.createImageData(cells, cells);
  for (let i = 0; i < cells * cells; i++) { const v = (seed() * 255) | 0; img.data.set([v, v, v, 255], i * 4); }
  sg.putImageData(img, 0, 0);
  const [big, bg] = canvas(w * 3, h * 3);
  bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) bg.drawImage(sm, x * w, y * h, w, h);
  const [c, g] = canvas(w, h);
  g.drawImage(big, w, h, w, h, 0, 0, w, h);
  return c;
}
function overlayNoise(g, w, h, cells, alpha, mode = 'multiply') {
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode;
  g.drawImage(noiseCanvas(w, h, cells), 0, 0); g.restore();
}
function speckle(g, w, h, n, colors, size = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = colors[(Math.random() * colors.length) | 0]; const s = Math.random() * size + 0.5; g.fillRect(Math.random() * w, Math.random() * h, s, s); }
}
function petal(g, x, y, r, color, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color;
  g.beginPath(); g.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2); g.fill(); g.restore();
}
function leafShape(g, x, y, r, color, rot) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color;
  g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.9, -r * 0.2, 0, r); g.quadraticCurveTo(-r * 0.9, -r * 0.2, 0, -r); g.fill();
  g.strokeStyle = 'rgba(80,30,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); g.restore();
}

// Worn city asphalt: patches, cracks, tar seams, faded paint, seasonal debris. 22 m wide x 44 m long per tile.
export function roadTexture(theme) {
  const key = 'road' + theme;
  if (cache.has(key)) return cache.get(key);
  const W = 1024, H = 2048;
  const [c, g] = canvas(W, H);
  const base = { snow: '#8b9096', rain: '#5f656c', fall: '#7c7f84', summer: '#7f838a', tracks: '#7f838a' }[theme] || '#7f838a';
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  // big soft blotches (light and dark), then medium, then grain
  overlayNoise(g, W, H, 8, 0.32, 'multiply');
  overlayNoise(g, W, H, 6, 0.25, 'screen');
  overlayNoise(g, W, H, 24, 0.22, 'multiply');
  overlayNoise(g, W, H, 64, 0.18, 'overlay');
  speckle(g, W, H, 26000, ['rgba(255,255,255,0.12)', 'rgba(0,0,0,0.16)', 'rgba(40,40,45,0.2)', 'rgba(200,190,170,0.12)'], 2.2);
  const px = W / 22, x = (d) => W / 2 + d * px;
  // patched rectangles of newer, darker asphalt
  for (let i = 0; i < 5; i++) {
    const pw = 60 + Math.random() * 220, ph = 80 + Math.random() * 360, x0 = Math.random() * (W - pw), y0 = Math.random() * H;
    g.fillStyle = `rgba(40,42,48,${0.1 + Math.random() * 0.12})`; g.fillRect(x0, y0, pw, ph);
    g.strokeStyle = 'rgba(20,20,22,0.35)'; g.lineWidth = 3; g.strokeRect(x0, y0, pw, ph);
  }
  // tar crack seals: wiggly dark lines
  g.strokeStyle = 'rgba(25,25,28,0.55)';
  for (let i = 0; i < 26; i++) {
    g.lineWidth = 1.5 + Math.random() * 3;
    let cx = Math.random() * W, cy = Math.random() * H;
    g.beginPath(); g.moveTo(cx, cy);
    for (let k = 0; k < 8; k++) { cx += (Math.random() - 0.5) * 70; cy += (Math.random() - 0.3) * 60; g.lineTo(cx, cy); }
    g.stroke();
  }
  // oil drips down the middle of each lane
  for (const d of [-6.6, -2.2, 2.2, 6.6]) {
    g.fillStyle = 'rgba(25,25,30,0.12)';
    g.fillRect(x(d) - 22, 0, 44, H);
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(15,15,20,${Math.random() * 0.18})`; g.beginPath(); g.ellipse(x(d) + (Math.random() - 0.5) * 50, Math.random() * H, 6 + Math.random() * 16, 10 + Math.random() * 30, 0, 0, 7); g.fill(); }
  }
  // gutters darker near the curbs
  const gl = g.createLinearGradient(0, 0, 60, 0); gl.addColorStop(0, 'rgba(0,0,0,0.35)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gl; g.fillRect(0, 0, 60, H);
  const gr = g.createLinearGradient(W, 0, W - 60, 0); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(W - 60, 0, 60, H);
  // streetcar rails (Toronto)
  if (theme === 'tracks') for (const d of [-2.2, 2.2]) for (const o of [-0.72, 0.72]) {
    g.fillStyle = 'rgba(35,35,38,0.9)'; g.fillRect(x(d + o) - 6, 0, 12, H);
    g.fillStyle = 'rgba(200,200,205,0.7)'; g.fillRect(x(d + o) - 2, 0, 4, H);
  }
  // bike lanes, painted
  g.fillStyle = theme === 'snow' ? 'rgba(46,150,110,0.25)' : 'rgba(46,150,110,0.42)';
  g.fillRect(x(-11), 0, px * 2.6, H); g.fillRect(x(8.4), 0, px * 2.6, H);
  overlayNoise(g, W, H, 30, 0.2, 'multiply');
  // paint: worn dashes, double yellow, edge lines
  const paint = (col, xx, y, w, h) => { g.fillStyle = col; g.fillRect(xx, y, w, h); };
  for (const d of [-4.4, 4.4]) for (let y = 0; y < H; y += 512) paint('rgba(240,236,224,0.88)', x(d) - 5, y, 10, 150);
  paint('rgba(242,194,48,0.92)', x(0) - 12, 0, 8, H); paint('rgba(242,194,48,0.92)', x(0) + 4, 0, 8, H);
  paint('rgba(240,236,224,0.9)', x(-8.4) - 4, 0, 8, H); paint('rgba(240,236,224,0.9)', x(8.4) - 4, 0, 8, H);
  // bike symbols
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 5;
  for (const d of [-9.7, 9.7]) for (const cy of [H * 0.25, H * 0.75]) {
    const cx = x(d);
    g.beginPath(); g.arc(cx, cy - 26, 12, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy + 26, 12, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx, cy + 26); g.stroke();
  }
  // wear the paint with grime specks
  g.save();
  speckle(g, W, H, 9000, ['rgba(90,92,98,0.6)', 'rgba(70,72,78,0.5)'], 3);
  g.restore();
  // seasonal debris on top
  if (theme === 'summer' || theme === 'tracks') for (let i = 0; i < 900; i++) petal(g, Math.random() * W, Math.random() * H, 2 + Math.random() * 4, ['#ffd1dc', '#ffffff', '#f7a8c4', '#ffe9a8', '#c9f0d0'][(Math.random() * 5) | 0], Math.random() * 6);
  if (theme === 'fall') for (let i = 0; i < 1300; i++) { const edge = Math.random() < 0.6; const xx = edge ? (Math.random() < 0.5 ? Math.random() * 160 : W - Math.random() * 160) : Math.random() * W; leafShape(g, xx, Math.random() * H, 4 + Math.random() * 7, ['#d9480f', '#f08c00', '#c92a2a', '#e8b000', '#8c3b0c'][(Math.random() * 5) | 0], Math.random() * 6); }
  if (theme === 'snow') {
    for (const side of [0, 1]) { const gg = g.createLinearGradient(side ? W : 0, 0, side ? W - 140 : 140, 0); gg.addColorStop(0, 'rgba(250,252,255,0.95)'); gg.addColorStop(1, 'rgba(250,252,255,0)'); g.fillStyle = gg; g.fillRect(side ? W - 140 : 0, 0, 140, H); }
    g.strokeStyle = 'rgba(245,248,252,0.5)'; for (let i = 0; i < 300; i++) { g.lineWidth = 2 + Math.random() * 6; const xx = Math.random() * W, yy = Math.random() * H; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + (Math.random() - 0.5) * 10, yy + 30 + Math.random() * 90); g.stroke(); }
    speckle(g, W, H, 6000, ['rgba(255,255,255,0.7)'], 3);
  }
  if (theme === 'rain') {
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(150,175,195,${0.15 + Math.random() * 0.2})`; g.beginPath(); g.ellipse(Math.random() * W, Math.random() * H, 20 + Math.random() * 70, 40 + Math.random() * 140, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 500; i++) petal(g, Math.random() * W, Math.random() * H, 2 + Math.random() * 3, ['#ffc8dd', '#ffafcc', '#ffffff'][(Math.random() * 3) | 0], Math.random() * 6);
  }
  const t = tex(c, true);
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

// Sidewalks: brick pavers (Montreal / Toronto), concrete slabs (Calgary / Vancouver / Niagara)
export function sidewalkTexture(color = '#c9b8a6', style = 'slab') {
  const key = 'walk' + color + style;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(512, 512);
  g.fillStyle = color; g.fillRect(0, 0, 512, 512);
  if (style === 'brick') {
    const bh = 32, bw = 64;
    for (let row = 0; row < 512 / bh; row++) for (let col = -1; col < 512 / bw + 1; col++) {
      const xx = col * bw + (row % 2 ? bw / 2 : 0), yy = row * bh;
      const v = (Math.random() - 0.5) * 30;
      const cc = new (class { constructor(h) { this.h = h; } })(color);
      g.fillStyle = shadeHex(cc.h, v); g.fillRect(xx + 2, yy + 2, bw - 4, bh - 4);
    }
  } else {
    for (let i = 0; i <= 512; i += 128) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, i - 2, 512, 4); g.fillRect(i - 2, 0, 4, 512); }
    for (let y = 0; y < 4; y++) for (let x2 = 0; x2 < 4; x2++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.08})`; g.fillRect(x2 * 128 + 2, y * 128 + 2, 124, 124); }
    g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { let cx = Math.random() * 512, cy = Math.random() * 512; g.beginPath(); g.moveTo(cx, cy); for (let k = 0; k < 5; k++) { cx += (Math.random() - 0.5) * 50; cy += (Math.random() - 0.5) * 50; g.lineTo(cx, cy); } g.stroke(); }
  }
  overlayNoise(g, 512, 512, 12, 0.22, 'multiply');
  speckle(g, 512, 512, 5000, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.12)'], 2);
  for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(40,40,40,0.18)'; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 5, 0, 7); g.fill(); } // gum spots
  const t = tex(c, true);
  cache.set(key, t);
  return t;
}
function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt)), gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r | 0},${gg | 0},${b | 0})`;
}

export function crosswalkTexture() {
  if (cache.has('xwalk')) return cache.get('xwalk');
  const [c, g] = canvas(512, 128);
  for (let i = 0; i < 11; i++) { g.fillStyle = 'rgba(244,240,228,0.92)'; g.fillRect(i * 48 + 6, 0, 30, 128); }
  g.save(); g.globalCompositeOperation = 'destination-out'; speckle(g, 512, 128, 2500, ['rgba(0,0,0,0.7)'], 3); g.restore();
  const t = tex(c);
  cache.set('xwalk', t);
  return t;
}
export function manholeTexture() {
  if (cache.has('manhole')) return cache.get('manhole');
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#3b3b3e'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  g.strokeStyle = '#555'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke();
  g.strokeStyle = '#2a2a2c'; g.lineWidth = 4;
  for (let i = -40; i <= 40; i += 12) { g.beginPath(); g.moveTo(24, 64 + i); g.lineTo(104, 64 + i); g.stroke(); }
  g.fillStyle = '#777'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('SEWER', 64, 68);
  const t = tex(c);
  cache.set('manhole', t);
  return t;
}
export function adTexture(lines, bg, fg) {
  const st = signTexture(lines, bg, fg, { w: 256, h: 384 });
  return st.tex;
}

export function curbTexture(a = '#d62828', b = '#f4f1e6') {
  const key = 'curb' + a + b;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(64, 128);
  g.fillStyle = a; g.fillRect(0, 0, 64, 64);
  g.fillStyle = b; g.fillRect(0, 64, 64, 64);
  const t = tex(c, true);
  cache.set(key, t);
  return t;
}

// Building facade with windows. wallColor / trim colour from a city palette.
export function facadeTexture(wall, win, floors, cols, style = 0) {
  const key = `fac${wall}${win}${floors}${cols}${style}`;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 256);
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  const fh = 256 / floors, cw = 256 / cols;
  for (let f = 0; f < floors; f++) {
    for (let k = 0; k < cols; k++) {
      const lit = Math.random() < 0.25;
      g.fillStyle = lit ? '#ffe7a3' : win;
      if (style === 1) g.fillRect(k * cw + cw * 0.12, f * fh + fh * 0.15, cw * 0.76, fh * 0.6); // wide glass
      else g.fillRect(k * cw + cw * 0.25, f * fh + fh * 0.2, cw * 0.5, fh * 0.55);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(k * cw + cw * 0.25, f * fh + fh * 0.2, cw * 0.12, fh * 0.55);
    }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, f * fh + fh - 3, 256, 3);
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}

// Shop sign / billboard. lines: array of strings. Returns texture and aspect ratio.
export function signTexture(lines, bg, fg, opts = {}) {
  const key = 'sign' + lines.join('|') + bg + fg + JSON.stringify(opts);
  if (cache.has(key)) return cache.get(key);
  const w = opts.w || 512, h = opts.h || 128;
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  const r = 18;
  g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, r) : g.rect(0, 0, w, h); g.fill();
  if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); }
  if (opts.leaf) drawLeaf(g, h * 0.55, h / 2, h * 0.38, opts.leaf);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = lines.length;
  const cx = opts.leaf ? w / 2 + h * 0.3 : w / 2;
  lines.forEach((ln, i) => {
    let size = (h / n) * (i === 0 ? 0.72 : 0.5);
    g.font = `${opts.italic ? 'italic ' : ''}900 ${size}px "Lilita One", "Arial Black", Impact, sans-serif`;
    const maxW = w * (opts.leaf ? 0.72 : 0.9);
    const m = g.measureText(ln).width;
    if (m > maxW) { size *= maxW / m; g.font = `${opts.italic ? 'italic ' : ''}900 ${size}px "Lilita One", "Arial Black", Impact, sans-serif`; }
    g.fillText(ln, cx, (h / n) * (i + 0.55));
  });
  const t = tex(c);
  const out = { tex: t, aspect: w / h };
  cache.set(key, out);
  return out;
}

export function drawLeaf(g, cx, cy, r, color) {
  // Simple 11-point maple leaf silhouette
  const pts = [[0, -1], [0.14, -0.62], [0.34, -0.72], [0.28, -0.3], [0.62, -0.46], [0.54, -0.22], [0.92, -0.1], [0.5, 0.18], [0.58, 0.4], [0.1, 0.32], [0.06, 0.8], [-0.06, 0.8], [-0.1, 0.32], [-0.58, 0.4], [-0.5, 0.18], [-0.92, -0.1], [-0.54, -0.22], [-0.62, -0.46], [-0.28, -0.3], [-0.34, -0.72], [-0.14, -0.62]];
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * r, cy + y * r) : g.moveTo(cx + x * r, cy + y * r)));
  g.closePath(); g.fill();
}

export function chevronTexture(dir) {
  const key = 'chev' + dir;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#ffc93c'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#13293d';
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 70;
    g.beginPath();
    if (dir < 0) { g.moveTo(x + 40, 14); g.lineTo(x, 64); g.lineTo(x + 40, 114); g.lineTo(x + 66, 114); g.lineTo(x + 26, 64); g.lineTo(x + 66, 14); }
    else { g.moveTo(x, 14); g.lineTo(x + 40, 64); g.lineTo(x, 114); g.lineTo(x + 26, 114); g.lineTo(x + 66, 64); g.lineTo(x + 26, 14); }
    g.fill();
  }
  g.strokeStyle = '#13293d'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 118);
  const t = tex(c);
  cache.set(key, t);
  return t;
}

export function leafSpriteTexture(color) {
  const key = 'leafsprite' + color;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(64, 64);
  drawLeaf(g, 32, 32, 28, color);
  const t = tex(c);
  cache.set(key, t);
  return t;
}

export function dotTexture() {
  if (cache.has('dot')) return cache.get('dot');
  const [c, g] = canvas(32, 32);
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const t = tex(c);
  cache.set('dot', t);
  return t;
}

export function checkerTexture() {
  if (cache.has('checker')) return cache.get('checker');
  const [c, g] = canvas(256, 32);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#1b1b1b' : '#f4f1e6';
    g.fillRect(i * 16, j * 16, 16, 16);
  }
  const t = tex(c);
  cache.set('checker', t);
  return t;
}

// Big text texture for name tags / flying score text in 3D (unused faces are transparent)
export function labelTexture(text, color = '#fff', bg = 'rgba(0,0,0,0.55)') {
  const key = 'label' + text + color + bg;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 64);
  g.fillStyle = bg;
  g.beginPath(); g.roundRect ? g.roundRect(4, 8, 248, 48, 24) : g.rect(4, 8, 248, 48); g.fill();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 30px "Lilita One", "Arial Black", sans-serif';
  g.fillText(text, 128, 33, 236);
  const t = tex(c);
  cache.set(key, t);
  return t;
}

// Falling water: bright vertical streaks, scrolls downward
export function waterfallTexture() {
  if (cache.has('falls')) return cache.get('falls');
  const [c, g] = canvas(256, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#e6fbf2'); gr.addColorStop(0.5, '#b9e8dc'); gr.addColorStop(1, '#d6f4ff');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 256, w = 1 + Math.random() * 4, y = Math.random() * 256, h = 30 + Math.random() * 120;
    g.fillStyle = Math.random() < 0.6 ? `rgba(255,255,255,${0.45 + Math.random() * 0.5})` : `rgba(40,140,130,${0.3 + Math.random() * 0.35})`;
    g.fillRect(x, y, w, h); g.fillRect(x, y - 256, w, h);
  }
  const t = tex(c, true);
  cache.set('falls', t);
  return t;
}
// River surface: deep teal-blue with drifting foam ripples
export function riverTexture(base = '#2a7ea3', foam = 'rgba(255,255,255,0.35)') {
  const key = 'river' + base;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = Math.random() < 0.7 ? foam : 'rgba(10,60,90,0.25)';
    g.lineWidth = 1 + Math.random() * 2.5;
    const x = Math.random() * 256, y = Math.random() * 256, l = 10 + Math.random() * 40;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 4, x + l, y); g.stroke();
  }
  const t = tex(c, true);
  cache.set(key, t);
  return t;
}

export function flagTexture(kind = 'canada') {
  const key = 'flag' + kind;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 128);
  if (kind === 'quebec') {
    g.fillStyle = '#0b4fa8'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#fff'; g.fillRect(112, 0, 32, 128); g.fillRect(0, 48, 256, 32);
    for (const [x, y] of [[56, 24], [200, 24], [56, 104], [200, 104]]) { g.beginPath(); g.ellipse(x, y, 10, 14, 0, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#d52b1e'; g.fillRect(0, 0, 64, 128); g.fillRect(192, 0, 64, 128);
    drawLeaf(g, 128, 66, 44, '#d52b1e');
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}
