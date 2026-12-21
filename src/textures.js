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

export function roadTexture(theme) {
  const key = 'road' + theme;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(512, 512);
  g.fillStyle = theme === 'snow' ? '#8e949c' : '#7b8089';
  g.fillRect(0, 0, 512, 512);
  // grain
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const W = 512 / 22; // px per metre across (22 m road)
  const x = (d) => 256 + d * W;
  // lane dashes
  g.fillStyle = '#f4f1e6';
  for (const d of [-4.4, 4.4]) for (let y = 0; y < 512; y += 128) g.fillRect(x(d) - 3, y, 6, 64);
  // centre double yellow
  g.fillStyle = '#f2c230';
  g.fillRect(x(0) - 7, 0, 5, 512); g.fillRect(x(0) + 2, 0, 5, 512);
  // bike lanes (green paint, white line)
  g.fillStyle = 'rgba(46,150,110,0.4)';
  g.fillRect(x(-11), 0, W * 2.6, 512); g.fillRect(x(8.4), 0, W * 2.6, 512);
  g.fillStyle = '#f4f1e6';
  g.fillRect(x(-8.4) - 2, 0, 4, 512); g.fillRect(x(8.4) - 2, 0, 4, 512);
  // bike symbol
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
  for (const d of [-9.7, 9.7]) {
    const cx = x(d), cy = 256;
    g.beginPath(); g.arc(cx, cy - 14, 6, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx, cy + 14, 6, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx, cy + 14); g.stroke();
  }
  const t = tex(c, true);
  cache.set(key, t);
  return t;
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

export function sidewalkTexture(color = '#c9b8a6') {
  const key = 'walk' + color;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(128, 128);
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); }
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
