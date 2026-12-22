// Concordia University's downtown campus, on both sides of the road in Montréal:
//   right: Hall Building, the glass engineering tower with its leaf mural, the business school
//   left:  library, Norman Bethune square with the métro entrance, and the old Grey Nuns convent on its lawn
// Buildings face +z and are placed as landmarks, so the towers can be seen from far away.
import * as THREE from 'three';
import { ZONES, ROAD_HALF } from './track.js';
import { LITE } from './instancer.js';
import * as M from './models.js';

const MAROON = '#912338', T0 = ZONES.find((z) => z.id === 'montreal').start;
export const CAMPUS = [T0 + 720, T0 + 960]; // four whole blocks, on a straight
export const onCampus = (s) => s >= CAMPUS[0] && s < CAMPUS[1];
export const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---------- walls: one picture per wall, drawn window by window, plus a glow map for the lit rooms ----------
export function wallMat(cols, rows, cell, { cw = 40, ch = 48, rough = 0.75, metal = 0, env = 1 } = {}) {
  const k = LITE ? 0.5 : 1, W = Math.round(cols * cw * k), H = Math.round(rows * ch * k);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.scale(k, k); return [c, g]; };
  const [c, g] = mk(), [e, l] = mk(); l.fillStyle = '#000'; l.fillRect(0, 0, W / k, H / k);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.save(); l.save(); g.translate(x * cw, y * ch); l.translate(x * cw, y * ch); cell(g, l, x, y, cw, ch); g.restore(); l.restore(); }
  const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(e), emissive: '#ffffff', emissiveIntensity: 0.75, roughness: rough, metalness: metal, envMapIntensity: env });
}
export function wall(g, w, h, mat, x, y, z, ry = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y + h / 2, z); m.rotation.y = ry; g.add(m); return m; }
// the same wall picture on the front and both ends of a block, with a plain back and roof
export function block(g, w, h, d, mat, x, y, z, body, sideMat = mat) {
  M.box(g, w - 0.1, h, d - 0.1, body, x, y + h / 2, z);
  wall(g, w, h, mat, x, y, z + d / 2);
  for (const s of [-1, 1]) wall(g, d, h, sideMat, x + (s * w) / 2, y, z, (s * Math.PI) / 2);
}
export const lamp = (r) => ['#ffd58a', '#ffe6b0', '#ffc76b'][(r() * 3) | 0];
const label = (g, text, w, y, z, x = 0, bg = MAROON, fg = '#ffffff', ry = 0) => M.sign(g, [text], bg, fg, w, x, y, z, ry, { w: 1024, h: 128 });
function shopfront(g, w, h, z, x = 0) { // tall lit glass at street level between columns
  const r = rand(77 + w), m = wallMat(Math.round(w / 3), 1, (c, l, i, j, cw, ch) => {
    c.fillStyle = '#2a2f33'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#d9b27a'; c.fillRect(2, 5, cw - 4, ch - 7); l.fillStyle = '#c98f45'; l.fillRect(2, 5, cw - 4, ch - 7);
    for (let k = 0; k < 4; k++) { if (r() < 0.45) continue; const px = 5 + r() * (cw - 20), ph = 27 + r() * 6; for (const q of [c, l]) { q.fillStyle = ['#4a3525', '#6b2433', '#2f4858', '#7a5c3a'][(r() * 4) | 0]; q.beginPath(); q.roundRect(px, ch - ph, 10, ph, 4); q.fill(); q.fillStyle = '#7a5138'; q.beginPath(); q.arc(px + 5, ch - ph - 4, 4, 0, 7); q.fill(); } }
    c.fillStyle = 'rgba(210,230,240,.22)'; c.beginPath(); c.moveTo(4, ch); c.lineTo(cw * 0.55, 5); c.lineTo(cw * 0.8, 5); c.lineTo(cw * 0.3, ch); c.fill();
  }, { cw: 80, ch: 100, rough: 0.12 });
  wall(g, w, h, m, x, 0.1, z);
  for (let i = 0; i <= Math.round(w / 6); i++) M.box(g, 0.7, h + 0.3, 0.7, '#b9b3a8', x - w / 2 + (i * w) / Math.round(w / 6), h / 2, z + 0.25);
  M.box(g, w + 0.8, 0.5, 2.6, '#cfcac0', x, h + 0.25, z + 0.9); // canopy
}

// ---------- the buildings ----------
export function hallBuilding() { // 12 floors of pale precast concrete panels with tall rounded windows
  const g = new THREE.Group(), r = rand(11), W = 58, D = 24, F = 11, H = F * 3.8;
  const cell = (c, l, x, y, cw, ch) => {
    c.fillStyle = '#d3cdc0'; c.fillRect(0, 0, cw, ch); c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(0, ch - 2, cw, 2); c.fillRect(cw - 1.5, 0, 1.5, ch); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, 1.5, ch);
    c.fillStyle = '#8f897c'; c.beginPath(); c.roundRect(6, 6, cw - 12, ch - 14, 8); c.fill(); c.fillStyle = '#27343d'; c.beginPath(); c.roundRect(9, 9, cw - 18, ch - 19, 6); c.fill();
    if (r() < 0.4) { const q = lamp(r); for (const k of [c, l]) { k.fillStyle = q; k.globalAlpha = 0.9; k.beginPath(); k.roundRect(9, 9, cw - 18, ch - 19, 6); k.fill(); } } else { c.fillStyle = 'rgba(170,205,225,.5)'; c.beginPath(); c.moveTo(10, ch - 14); c.lineTo(cw - 12, 11); c.lineTo(cw - 12, 24); c.lineTo(16, ch - 11); c.fill(); }
  };
  block(g, W, H, D, wallMat(29, F, cell), 0, 5.4, 0, '#c9c3b6', wallMat(12, F, cell));
  for (let i = 0; i <= 29; i++) M.box(g, 0.34, H, 0.5, '#dcd6ca', -W / 2 + i * 2, 5.4 + H / 2, D / 2 + 0.2);
  for (let i = 0; i <= 12; i++) for (const s of [-1, 1]) M.box(g, 0.5, H, 0.34, '#dcd6ca', s * (W / 2 + 0.2), 5.4 + H / 2, -D / 2 + i * 2);
  M.box(g, W + 1.4, 1.1, D + 1.4, '#e0dace', 0, 5.4, 0); M.box(g, W + 1.4, 1.6, D + 1.4, '#e0dace', 0, 5.4 + H + 0.6, 0);
  M.box(g, 30, 4.5, 12, '#bdb7aa', 0, 5.4 + H + 3, -3); M.box(g, W - 3, 5, D - 4, '#4a4540', 0, 2.5, 0); shopfront(g, W - 3, 4.6, D / 2 - 1.6); wall(g, D - 5, 4.6, wallMat(7, 1, curtain(19, ['#6d6a60', '#7d796d', '#5c594f'], 0.6), { cw: 60, ch: 90, rough: 0.12 }), (W - 3) / 2 + 0.05, 0.2, 0, Math.PI / 2);
  label(g, 'HENRY F. HALL BUILDING', 20, 6.9, D / 2 + 1); label(g, 'CONCORDIA', 22, 5.4 + H - 3.4, D / 2 + 0.75); label(g, 'CONCORDIA', 19, 5.4 + H - 3.4, 0, W / 2 + 0.75, MAROON, '#fff', Math.PI / 2);
  for (const x of [-20, -14, 14, 20]) { M.cyl(g, 0.08, 9, '#d8d8d8', x, 4.5, D / 2 + 4.5); M.box(g, 1.5, 3.4, 0.06, x % 20 ? '#d9b45b' : MAROON, x + 0.85, 7, D / 2 + 4.5); }
  return g;
}
export const curtain = (seed, tints, lit = 0.24) => { const r = rand(seed); return (c, l, x, y, cw, ch) => {
  const t = tints[(r() * tints.length) | 0]; c.fillStyle = t; c.fillRect(0, 0, cw, ch); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, 0, cw, ch * 0.24);
  if (r() < lit) { const q = lamp(r); for (const k of [c, l]) { k.globalAlpha = 0.8; k.fillStyle = q; k.fillRect(1, ch * 0.28, cw - 2, ch * 0.66); k.globalAlpha = 1; k.fillStyle = 'rgba(60,40,20,.55)'; k.fillRect(3 + r() * (cw - 14), ch * 0.68, 9, ch * 0.26); } }
  c.fillStyle = '#d5dade'; c.fillRect(0, 0, 1.6, ch); c.fillRect(0, 0, cw, 2.2); c.fillStyle = '#7d868c'; c.fillRect(0, ch * 0.24, cw, 1.4);
}; };
function leafMural() { // a giant picture of green leaves on the end wall, like the photograph on the real tower
  const c = document.createElement('canvas'); c.width = 512; c.height = LITE ? 512 : 1024; const g = c.getContext('2d'), r = rand(5); g.scale(1, c.height / 1024);
  const bg = g.createLinearGradient(0, 0, 512, 1024); bg.addColorStop(0, '#2f6b1f'); bg.addColorStop(1, '#0f3410'); g.fillStyle = bg; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 150; i++) {
    const s = 30 + r() * 62, k = i / 150; g.save(); g.translate(r() * 512, r() * 1024); g.rotate(r() * 6.3);
    const q = g.createLinearGradient(-s, 0, s, 0); q.addColorStop(0, `hsl(${88 + r() * 28} 62% ${16 + k * 26}%)`); q.addColorStop(1, `hsl(${72 + r() * 22} 68% ${28 + k * 32}%)`); g.fillStyle = q;
    g.beginPath(); g.moveTo(-s, 0); g.bezierCurveTo(-s * 0.4, -s * 0.62, s * 0.4, -s * 0.5, s, 0); g.bezierCurveTo(s * 0.4, s * 0.5, -s * 0.4, s * 0.62, -s, 0); g.fill();
    g.strokeStyle = 'rgba(225,245,170,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); for (let v = -0.6; v < 0.7; v += 0.3) { g.moveTo(v * s, 0); g.lineTo((v + 0.22) * s, -s * 0.28); g.moveTo(v * s, 0); g.lineTo((v + 0.22) * s, s * 0.28); } g.stroke(); g.restore();
  }
  g.fillStyle = 'rgba(20,35,20,.5)'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 2, 1024); for (let y = 0; y < 1024; y += 60) g.fillRect(0, y, 512, 2); // panel joints
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 });
}
export function engineeringTower() { // 17 floors of glass over a glazed base, leaf mural on the end wall
  const g = new THREE.Group(), W = 40, D = 24, H = 15 * 3.9, blue = ['#5f8299', '#6d92a8', '#52758c', '#7fa3b5', '#668aa0', '#8fb0be'];
  const front = wallMat(20, 15, curtain(21, blue), { rough: 0.1, metal: 0.35, env: 1.3 }), end = wallMat(12, 15, curtain(22, blue), { rough: 0.1, metal: 0.35, env: 1.3 });
  block(g, W, H, D, front, 5, 7.4, 0, '#5d7484', end); block(g, 17, H * 0.68, D - 4, wallMat(8, 10, curtain(23, ['#b9c6cc', '#a9bac2', '#c6d0d4']), { rough: 0.14, metal: 0.25 }), -22.5, 7.4, 1, '#9aa9b0');
  const leaves = leafMural(); wall(g, D - 3, H * 0.8, leaves, 5 + W / 2 + 0.12, 7.4 + H * 0.17, 0, Math.PI / 2); wall(g, 13, H * 0.8, leaves, 5 + W / 2 - 6.6, 7.4 + H * 0.17, D / 2 + 0.3);
  for (let i = 0; i < 4; i++) M.box(g, W + 0.5, 0.35, D + 0.5, '#dfe5e8', 5, 7.4 + (i + 1) * 3.9 * 3.75, 0);
  M.box(g, W + 7, 0.7, D + 6, '#e6eaec', 5, 7.4 + H + 5, 0); for (const x of [-12, 5, 22]) for (const z of [-9, 9]) M.box(g, 0.5, 5, 0.5, '#aab4ba', x, 7.4 + H + 2.5, z); M.box(g, W - 10, 4.4, D - 8, '#7f8d95', 5, 7.4 + H + 2.2, -1); // roof canopy
  M.box(g, 56, 7.2, D - 1, '#59656c', -3, 3.6, 0); shopfront(g, 55, 6.6, D / 2 - 0.4, -3); wall(g, D - 2, 6.6, wallMat(8, 1, curtain(29, blue, 0.6), { cw: 60, ch: 90, rough: 0.12 }), 25.05, 0.3, 0, Math.PI / 2);
  label(g, 'ENGINEERING & VISUAL ARTS', 22, 8.4, D / 2 + 0.6, -2); label(g, 'CONCORDIA', 18, 7.4 + H - 3, D / 2 + 0.4, -1);
  return g;
}
export function businessSchool() { // 15 floors: grey stone frame, clear glass, dark solar panels across the top
  const g = new THREE.Group(), W = 40, D = 24, F = 13, H = F * 3.9;
  const cl = ['#9db8c4', '#88a7b5', '#b3c8d0', '#7d9cab'];
  block(g, W, H, D, wallMat(20, F, curtain(31, cl, 0.32), { rough: 0.12, metal: 0.25, env: 1.2 }), 0, 7, 0, '#8d9aa0', wallMat(12, F, curtain(32, cl, 0.32), { rough: 0.12, metal: 0.25, env: 1.2 }));
  for (const x of [-W / 2, -W / 6, W / 2]) M.box(g, 2.2, H + 1, 1.2, '#c4c0b7', x, 7 + H / 2, D / 2 + 0.2); for (const s of [-1, 1]) M.box(g, 1.2, H + 1, 2.2, '#c4c0b7', s * (W / 2 + 0.2), 7 + H / 2, D / 2 - 1);
  const solar = wallMat(26, 2, (c, l, x, y, cw, ch) => { c.fillStyle = '#16243f'; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#5a7bb0'; c.lineWidth = 1; c.strokeRect(2, 2, cw - 4, ch - 4); for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo((i * cw) / 4, 2); c.lineTo((i * cw) / 4, ch - 2); c.moveTo(2, (i * ch) / 4); c.lineTo(cw - 2, (i * ch) / 4); c.stroke(); } }, { rough: 0.18, metal: 0.4 });
  wall(g, W + 0.6, 7, solar, 0, 7 + H, D / 2 + 0.3); for (const s of [-1, 1]) wall(g, D, 7, solar, s * (W / 2 + 0.3), 7 + H, 0, (s * Math.PI) / 2); M.box(g, W, 7, D, '#26303c', 0, 7 + H + 3.5, 0); M.box(g, W + 5, 0.6, D + 5, '#dfe3e5', 0, 7 + H + 8, 0);
  M.box(g, W + 2, 6.9, D, '#b8b3a9', 0, 3.4, 0); shopfront(g, W, 6.2, D / 2 + 0.2); label(g, 'JOHN MOLSON SCHOOL OF BUSINESS', 24, 8, D / 2 + 1.3); label(g, 'CONCORDIA', 16, 7 + H - 3, D / 2 + 0.9, 6);
  return g;
}
export function libraryBuilding() { // long brick block with a tall glass atrium in the middle
  const g = new THREE.Group(), r = rand(41), W = 66, D = 24, F = 7, H = F * 3.7;
  const brick = (c, l, x, y, cw, ch) => {
    c.fillStyle = '#b98f70'; c.fillRect(0, 0, cw, ch); for (let j = 0; j < ch; j += 4) for (let i = -(j % 8 ? 4 : 0); i < cw; i += 8) { c.fillStyle = `hsl(${20 + r() * 6} ${32 + r() * 10}% ${50 + r() * 12}%)`; c.fillRect(i + 0.5, j + 0.5, 7, 3); }
    c.fillStyle = '#e6dccb'; c.fillRect(4, 9, cw - 8, ch - 18); c.fillStyle = '#2d3b44'; c.fillRect(6, 11, cw - 12, ch - 22); if (r() < 0.55) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(6, 11, cw - 12, ch - 22); k.fillStyle = '#6b4a2e'; for (let i = 8; i < cw - 8; i += 3) k.fillRect(i, ch - 21, 2, 9); } c.fillStyle = '#e6dccb'; c.fillRect(cw / 2 - 0.8, 11, 1.6, ch - 22);
  };
  for (const x of [-23, 23]) block(g, 20, H, D, wallMat(7, F, brick, { cw: 48, ch: 48 }), x, 5, 0, '#ad8466');
  block(g, 26, H + 3, D - 3, wallMat(10, F, curtain(43, ['#8fb0bd', '#a5c2cc', '#7c9fae'], 0.5), { rough: 0.1, metal: 0.2 }), 0, 5, 0.6, '#8b9ba3');
  for (const x of [-23, 23]) M.box(g, 21, 1.2, D + 1, '#e6dccb', x, 5 + H + 0.5, 0); M.box(g, W, 5, D - 1, '#6b5a4c', 0, 2.5, 0); shopfront(g, W - 1, 4.4, D / 2 - 0.3); label(g, 'CONCORDIA LIBRARY', 22, 6.2, D / 2 + 1.1);
  return g;
}
export function nunsConvent() { // grey fieldstone, green copper roofs, chapel with one tall spire, behind a lawn and an iron fence
  const g = new THREE.Group(), r = rand(51), F = 4, H = F * 4, stone = (cols, seed) => wallMat(cols, F, (c, l, x, y, cw, ch) => {
    c.fillStyle = '#8d8b85'; c.fillRect(0, 0, cw, ch); for (let j = 0; j < ch; j += 6) for (let i = -r() * 8; i < cw;) { const w = 7 + r() * 9; c.fillStyle = `hsl(${40 + r() * 15} ${4 + r() * 5}% ${52 + r() * 18}%)`; c.fillRect(i + 0.6, j + 0.6, w - 1.2, 4.8); i += w; }
    c.fillStyle = '#d8d4ca'; c.fillRect(cw / 2 - 9, 9, 18, ch - 18); c.fillStyle = '#2b353b'; c.fillRect(cw / 2 - 7, 11, 14, ch - 22); if (r() < 0.45) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(cw / 2 - 7, 11, 14, ch - 22); } c.fillStyle = '#eee9dd'; c.fillRect(cw / 2 - 0.7, 11, 1.4, ch - 22); c.fillRect(cw / 2 - 7, ch / 2 - 2, 14, 1.4); void seed;
  }, { cw: 44, ch: 52, rough: 0.95 });
  const roof = (w, d, h, x, y, z, ry = 0) => { const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]), e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); e.translate(0, 0, -w / 2); const m = new THREE.Mesh(e, new THREE.MeshLambertMaterial({ color: '#5f8f80' })); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 + ry; g.add(m); };
  for (const x of [-26, 26]) { block(g, 32, H, 13, stone(10), x, 0, 0, '#86847e'); roof(33, 14.5, 5, x, H, 0); for (let i = -2; i <= 2; i++) { M.box(g, 1.7, 2.2, 2, '#d8d4ca', x + i * 5.6, H + 1.6, 4.6); M.box(g, 1.1, 1.5, 0.1, '#2b353b', x + i * 5.6, H + 1.6, 5.65); roof(2.4, 2.4, 1.2, x + i * 5.6, H + 2.7, 4.6, Math.PI / 2); } }
  // chapel
  block(g, 16, 19, 26, stone(5), 0, 0, 2, '#86847e'); roof(27, 17.5, 9, 0, 19, 2, Math.PI / 2);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshStandardMaterial({ color: '#3558a8', emissive: '#6b8fe0', emissiveIntensity: 0.5, roughness: 0.2 })); rose.position.set(0, 14, 15.2); g.add(rose); for (let i = 0; i < 6; i++) M.box(g, 5.2, 0.14, 0.12, '#e8e4da', 0, 14, 15.3, { rz: (i * Math.PI) / 6 });
  for (const x of [-4.6, 0, 4.6]) { M.box(g, 3, 6, 0.3, '#d8d4ca', x, 3, 15.1); M.cyl(g, 1.5, 0.3, '#d8d4ca', x, 6, 15.1, { rx: Math.PI / 2 }); M.box(g, 2.2, 5.6, 0.36, '#5a3a24', x, 2.8, 15.15); }
  M.box(g, 7, 12, 7, '#9a978f', 0, 25, 9.5); for (const [x, z, ry] of [[0, 13.05, 0], [3.55, 9.5, 1], [-3.55, 9.5, 1]]) for (const o of [-1.4, 1.4]) M.box(g, ry ? 0.1 : 1.3, 5, ry ? 1.3 : 0.1, '#26302f', x + (ry ? 0 : o), 27, z + (ry ? o : 0)); M.box(g, 7.8, 0.7, 7.8, '#d8d4ca', 0, 31.2, 9.5);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(4.6, 22, 8), new THREE.MeshLambertMaterial({ color: '#5f8f80' })); sp.position.set(0, 42.5, 9.5); g.add(sp); M.box(g, 0.25, 3.4, 0.25, '#d9b45b', 0, 55, 9.5); M.box(g, 1.7, 0.25, 0.25, '#d9b45b', 0, 55.4, 9.5);
  // lawn, path, iron fence with stone pillars
  M.box(g, 92, 0.12, 21, '#6f9e45', 0, 0.06, 25.5); M.box(g, 6, 0.16, 21, '#cfc7b6', 0, 0.09, 25.5);
  for (let x = -45; x <= 45; x += 9) { if (Math.abs(x) < 1) continue; M.box(g, 1.1, 2.4, 1.1, '#aaa79f', x, 1.2, 35.4); M.box(g, 1.4, 0.3, 1.4, '#d8d4ca', x, 2.5, 35.4); }
  for (const s of [-1, 1]) { for (const y of [0.4, 1.7]) M.box(g, 41, 0.08, 0.08, '#1b1e20', s * 24.7, y, 35.4); for (let x = 4.6; x < 45; x += 0.9) M.box(g, 0.05, 1.8, 0.05, '#1b1e20', s * x, 1, 35.4); }
  label(g, 'GREY NUNS RESIDENCE', 9, 3.2, 35.9, -14);
  return g;
}
export function bethuneSquare() { // white statue on a plinth, benches of stone, métro entrance and the campus sign
  const g = new THREE.Group(); M.box(g, 26, 0.14, 20, '#c9c2b4', 0, 0.07, 0); for (let i = 1; i < 4; i++) M.cyl(g, 7.5 - i * 1.6, 0.18, i % 2 ? '#d9d3c6' : '#b5aea0', 0, 0.1 + i * 0.12, -2);
  M.box(g, 2.4, 2.6, 2.4, '#8f8a80', 0, 1.8, -2); M.box(g, 2.8, 0.3, 2.8, '#b5b0a5', 0, 3.2, -2);
  const w = '#f4f2ec'; M.cyl(g, 0.55, 2.4, w, 0, 4.6, -2); M.cyl(g, 0.72, 1.3, w, 0, 4, -2); M.sph(g, 0.42, w, 0, 6.25, -2, { ry: 0.5 }); for (const x of [-0.25, 0.25]) M.cyl(g, 0.2, 1, w, x, 3.6, -1.9); M.cyl(g, 0.16, 1.5, w, -0.66, 5, -1.9, { rx: 0.2 }); M.cyl(g, 0.16, 1.4, w, 0.66, 5.1, -1.7, { rx: -0.7 }); M.box(g, 0.6, 0.42, 0.25, w, 0.66, 4.5, -1.3);
  M.box(g, 4.6, 3, 5, '#33424b', -8.6, 1.5, 3.5); M.box(g, 5.4, 0.4, 5.8, '#e6eaec', -8.6, 3.2, 3.5); M.sign(g, ['↓ MÉTRO', 'GUY-CONCORDIA'], '#0b5cab', '#ffffff', 5, -8.6, 4.3, 6.2, 0, { w: 512, h: 200 }); M.box(g, 3, 2.3, 0.1, '#ffdf9e', -8.6, 1.3, 6.05);
  M.box(g, 9.4, 3.4, 0.9, MAROON, 7.5, 1.9, 6); M.sign(g, ['CONCORDIA', 'UNIVERSITY'], MAROON, '#ffffff', 9, 7.5, 1.95, 6.48, 0, { w: 768, h: 270 });
  return g;
}
const at = (off, side, set, build) => ['montreal', off, side * (ROAD_HALF + set), build, 1, { faceS: off, view: 900, behind: 120 }];
export const CAMPUS_LANDMARKS = [
  at(754, 1, 20.5, hallBuilding), at(824, 1, 20.5, engineeringTower), at(892, 1, 20.5, businessSchool),
  at(760, -1, 20.5, libraryBuilding), at(811, -1, 18, bethuneSquare), at(876, -1, 44, nunsConvent),
];
// maroon and gold banners on the lamp posts, and the sign over the road
export function campusBlock(world, c, s0, s1) {
  for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) { const b = new THREE.Group(); M.box(b, 1.1, 2.5, 0.06, (s / 20 | 0) % 2 ? MAROON : '#d9b45b', 0.75, 4.6, 0); M.sign(b, ['C'], (s / 20 | 0) % 2 ? MAROON : '#d9b45b', '#fff', 1, 0.75, 4.7, -0.05, Math.PI, { w: 128, h: 160 }); world.place(b, s, side * (ROAD_HALF + 1.0), 0); c.g.add(b); }
  const pave = world.getMat('campusPave', () => new THREE.MeshLambertMaterial({ color: '#b3aca0' }));
  for (const side of [-1, 1]) c.g.add(world.ribbon(s0, s1, side > 0 ? ROAD_HALF + 7.3 : -ROAD_HALF - 60, side > 0 ? ROAD_HALF + 40 : -ROAD_HALF - 7.3, 0.04, pave, 6, false, 6));
  if (s0 === CAMPUS[0]) c.g.add(world.gate(s0 + 3, ['CONCORDIA UNIVERSITY · CAMPUS'], MAROON, '#fff', false));
}
