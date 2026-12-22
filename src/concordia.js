// Concordia University's downtown campus in autumn, after photographs of the real one. The road swings in between the old
// bank on the corner and the glass Engineering and Visual Arts tower with its orange fin, passes the square with the métro
// and the sandwich shop, goes right through the library and leaves between the Hall Building and the Learning Square.
import * as THREE from 'three';
import { CAMPUS, ROAD_HALF, toWorld } from './track.js';
import { LITE, defineProto, bake, getProto } from './instancer.js';
import { rand, lamp, curtain, wallMat, wall, block, hallBuilding, nunsConvent, bethuneSquare } from './campus.js';
import { SITTERS } from './people.js';
import * as M from './models.js';

const MAROON = '#912338', GOLD = '#d9b45b', RUST = '#c9561d', RUST2 = '#a8430f', PALE = '#e6eaec', STEEL = '#8b969d', K = ROAD_HALF;
const letters = (g, text, bg, color, w, x, y, z, ry = 0) => M.sign(g, [text], bg, color, w, x, y, z, ry, { w: 1024, h: 180 });
// a word that climbs the wall; the wall looks along ry
function climbing(g, text, len, x, y, z, ry) { const o = new THREE.Group(), m = letters(o, text, 'rgba(255,255,255,0)', '#ffffff', len, 0, 0, 0); m.material.transparent = true; m.rotation.z = Math.PI / 2; o.position.set(x, y, z); o.rotation.y = ry; g.add(o); }
const canvas = (w, h, draw) => { const k = LITE ? 0.5 : 1, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); draw(g, w, h); return c; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const lit = (color, glow, k) => M.mat(color, { emissive: glow, emissiveIntensity: k });

// ---------- shared pictures ----------
// a tall glass front with the pale green blinds of the real towers
const blinds = (seed, light = 0.2) => { const r = rand(seed); return (c, l, x, y, cw, ch) => {
  c.fillStyle = ['#a9cfc9', '#b9dad4', '#9cc4c1', '#c6e0da'][(r() * 4) | 0]; c.fillRect(0, 0, cw, ch); const open = r();
  c.fillStyle = open < 0.45 ? '#33505c' : open < 0.6 ? '#4f7480' : '#d3e6e1'; c.fillRect(0, ch * 0.3, cw, ch * 0.42);
  if (r() < light) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(0, ch * 0.3, cw, ch * 0.42); }
  const q = c.createLinearGradient(0, 0, cw, ch); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, cw, ch);
  c.fillStyle = '#eef3f2'; c.fillRect(0, 0, 2, ch); c.fillRect(0, 0, cw, 2.4); c.fillStyle = '#6f858b'; c.fillRect(0, ch * 0.3, cw, 1.4); c.fillRect(0, ch * 0.72, cw, 1.4);
}; };
const louvres = (seed) => { const r = rand(seed); return (c, l, x, y, cw, ch) => { c.fillStyle = '#4a565d'; c.fillRect(0, 0, cw, ch); if (r() < 0.2) for (const k of [c, l]) { k.fillStyle = '#d8a860'; k.fillRect(0, 0, cw, ch); } for (let i = 0; i < ch; i += 7) { c.fillStyle = '#cfd6d9'; c.fillRect(0, i, cw, 3.2); c.fillStyle = '#7e8a90'; c.fillRect(0, i + 3.2, cw, 1.3); l.fillStyle = '#000'; l.fillRect(0, i, cw, 4.5); } }; };
const stairs = (seed) => { const r = rand(seed); return (c, l, x, y, cw, ch) => { // flights of stairs behind lit glass
  for (const k of [c, l]) { k.fillStyle = k === c ? '#f3dc8f' : '#b18c3c'; k.fillRect(0, 0, cw, ch); k.fillStyle = k === c ? '#3a3f42' : '#1c1a12'; const a = (x % 4) / 4, b = a + 0.25, up = y % 2, f = (t) => ch * (up ? t : 1 - t); k.beginPath(); k.moveTo(0, f(a) - 5); k.lineTo(cw, f(b) - 5); k.lineTo(cw, f(b) + 5); k.lineTo(0, f(a) + 5); k.fill(); k.fillRect(0, 0, cw, 4); }
  c.fillStyle = '#5c6a70'; c.fillRect(0, 0, 1.8, ch); if (r() < 0.14) { c.fillStyle = 'rgba(40,45,60,.75)'; c.fillRect(cw * 0.4, ch * 0.45, 6, 16); }
}; };
function lobby(g, w, h, x, z, ry, seed) { // the glazed corner at street level: tall mullions, warm light, people inside
  const r = rand(seed); wall(g, w, h, wallMat(Math.max(3, Math.round(w / 2)), 3, (c, l, i, j, cw, ch) => {
    for (const k of [c, l]) { k.fillStyle = k === c ? ['#8fb4ba', '#a9c6c8', '#e7cf98'][(r() * 3) | 0] : (r() < 0.6 ? '#8d6c38' : '#33302a'); k.fillRect(0, 0, cw, ch); }
    if (j === 2 && r() < 0.6) { c.fillStyle = ['#6b2433', '#2f4858', '#4a3525', '#d79a26'][(r() * 4) | 0]; c.fillRect(12, ch - 30, 12, 26); c.fillStyle = '#7a5138'; c.beginPath(); c.arc(18, ch - 34, 5, 0, 7); c.fill(); }
    c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, 3, ch); c.fillRect(0, 0, cw, 3);
  }, { cw: 40, ch: 48, rough: 0.1 }), x, 0.15, z, ry);
}
// a slab of tiled orange metal
let fins = null;
const finMat = () => (fins ||= new THREE.MeshStandardMaterial({ map: texture(canvas(256, 512, (g, W, H) => { const r = rand(9); for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `hsl(${17 + r() * 3} ${74 + r() * 6}% ${43 + r() * 5}%)`; g.fillRect(x * 64, y * 32, 63, 31); } g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#7d300b'; g.fillRect(0, 0, W, H); })), roughness: 0.45, metalness: 0.15 }));
function fin(g, w, h, d, x, y, z) { // the picture repeats every 8 by 16 metres
  M.box(g, w - 0.04, h, d - 0.04, RUST2, x, y + h / 2, z);
  const face = (a, px, pz, ry) => { const m = wall(g, a, h, finMat(), px, y, pz, ry), uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * a / 8, uv.getY(i) * h / 16); };
  for (const s of [-1, 1]) { face(d, x + (s * w) / 2, z, (s * Math.PI) / 2); face(w, x, z + (s * d) / 2, s > 0 ? 0 : Math.PI); }
}
// a flat roof with a sloping underside that shoots out over the edge; hi: how much higher the +x end is
function wing(g, w, d, x, y, z, hi) { const a = Math.atan2(hi, w); M.box(g, w, 0.9, d, PALE, x, y + hi / 2, z, { rz: a }); M.box(g, w - 3, 0.5, d - 3, '#aab4b9', x, y + hi / 2 - 0.65, z, { rz: a }); }

// ---------- the buildings: front towards +z, drivers come from the +x side on the right of the road and from -x on the left ----------
function artsTower() { // Engineering, Computer Science and Visual Arts: the glass tower, the great roof and the orange fin
  const g = new THREE.Group(), W = 36, D = 25, F = 14, H = F * 3.9, y0 = 10.4;
  block(g, W, H, D, wallMat(20, F, blinds(21), { rough: 0.12, metal: 0.2, env: 1.25 }), -8, y0, -2, '#8fb0b0', wallMat(13, F, blinds(22), { rough: 0.12, metal: 0.2, env: 1.25 }));
  block(g, 10, H * 0.62, D - 3, wallMat(6, 9, curtain(23, ['#4f7480', '#5d8590', '#456773'], 0.3), { rough: 0.1, metal: 0.3 }), -30.6, y0, -2, '#56707a');
  const pent = wallMat(26, 2, louvres(24), { rough: 0.5, metal: 0.3 }); block(g, W - 3, 7, D - 5, pent, -8, y0 + H, -3, '#5e6a70', pent); wing(g, W + 17, D + 9, -4, y0 + H + 6.6, -1, 5.5);
  // the dark recess, the fin with the name, and the glazed stair behind it
  M.box(g, 4, H + 3, D - 6, '#2f3b42', 12, y0 + H / 2 + 1.5, -3); fin(g, 2.6, H + 11, 15, 15.4, y0 - 3, 1.5); fin(g, 9, 1.8, 17, 18.6, y0 + H + 7.2, 1.5);
  climbing(g, 'Concordia', 25, 16.78, y0 + H * 0.55, 2.6, Math.PI / 2); climbing(g, 'Concordia', 13, 15.4, y0 + H * 0.7, 9.05, 0);
  block(g, 6, H + 5, 7, wallMat(4, F, stairs(25), { rough: 0.15 }), 17.4, y0 - 2, -8, '#7d9aa2', wallMat(4, F, stairs(26), { rough: 0.15 }));
  // the base: silver louvres, then the glass corner under a sharp white roof
  const low = wallMat(24, 2, louvres(27), { cw: 40, ch: 70, rough: 0.45, metal: 0.35 }); block(g, 35, 8.6, D + 6, low, -14.5, 0.6, 0, '#7c878d', low); M.box(g, 35.4, 0.6, D + 6.4, '#4c565c', -14.5, 0.4, 0);
  M.box(g, 25, 8.8, D + 5, '#3d4a50', 15.6, 4.5, 0); lobby(g, 25.4, 8.8, 15.7, D / 2 + 3.1, 0, 28); lobby(g, D + 6, 8.8, 28.42, 0, Math.PI / 2, 29); M.box(g, 32, 1, D + 11, PALE, 15.4, 9.8, 1.4); M.box(g, 30, 0.4, D + 9, '#b9c2c6', 15.4, 9.15, 1.4);
  letters(g, 'CONCORDIA', '#40555c', '#ffffff', 17, 16, 7.4, D / 2 + 3.6); letters(g, 'CONCORDIA', '#40555c', '#ffffff', 17, 28.9, 7.4, 0.5, Math.PI / 2);
  M.box(g, 6, 0.3, 3.6, '#dfe6e8', 16, 3.7, D / 2 + 4.6); M.box(g, 3.6, 3, 0.2, '#e58f1c', 9, 1.7, D / 2 + 3.4); M.sign(g, ['FALL TERM', 'STARTS NOW'], '#e58f1c', '#ffffff', 3.4, 9, 1.9, D / 2 + 3.52, 0, { w: 256, h: 160 });
  for (const x of [-33, -30.5, -28]) M.cyl(g, 0.8, 8, '#c4ccd0', x, y0 + H * 0.62 + 4, -4);
  return g;
}
function schoolTower() { // the business school: dark core, orange blade, lit stair and a floating roof
  const g = new THREE.Group(), W = 34, D = 22, F = 13, H = F * 3.8, y0 = 7.4;
  block(g, 22, H, D, wallMat(12, F, curtain(31, ['#6d93a6', '#5b8196', '#82a5b4', '#4c7186'], 0.4), { rough: 0.1, metal: 0.3, env: 1.2 }), 6, y0, 0, '#56707e', wallMat(12, F, curtain(32, ['#6d93a6', '#5b8196', '#82a5b4'], 0.36), { rough: 0.1, metal: 0.3, env: 1.2 }));
  const st = wallMat(8, F, stairs(33), { rough: 0.15 }); block(g, 11, H, D - 2, st, -11, y0, 0, '#39434a', st); M.box(g, 13, H + 12, 8, '#262d36', -9, (H + 12) / 2 + 4, -8); fin(g, 1.6, H + 15, D + 2, -17.4, 3, 0);
  climbing(g, 'John Molson', 20, -18.24, y0 + H * 0.6, 1, -Math.PI / 2);
  M.box(g, 18, 4.4, D - 5, '#7d8b92', 8, y0 + H + 2.2, 0); wing(g, 28, D + 8, 9, y0 + H + 4.4, 0, 2.4); const base = wallMat(16, 1, curtain(34, ['#8a9ea6', '#a4b4ba'], 0.7), { cw: 50, ch: 84, rough: 0.1 }); block(g, W, y0, D + 2, base, 0, 0, 0, '#4b565c', base); M.box(g, W + 1, 0.6, D + 4, PALE, 0, y0, 0.4);
  letters(g, 'JOHN MOLSON SCHOOL OF BUSINESS', MAROON, '#ffffff', 21, 2, 6.2, D / 2 + 1.25); return g;
}
function learningSquare() { // black panels with windows sown at random, framed in orange
  const g = new THREE.Group(), r = rand(41), W = 40, D = 24, F = 9, H = F * 3.7, y0 = 6; const cell = (c, l, x, y, cw, ch) => { c.fillStyle = '#23282b'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#2f363a'; c.fillRect(1, 1, cw - 2, ch - 2); if (r() < 0.62) { c.fillStyle = r() < 0.5 ? '#5c7f86' : '#86a8a8'; c.fillRect(4, 5, cw - 8, ch - 9); if (r() < 0.4) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(4, 5, cw - 8, ch - 9); } } };
  block(g, W, H, D, wallMat(30, F, cell, { cw: 26, ch: 48, rough: 0.35 }), 0, y0, 0, '#1f2427', wallMat(18, F, cell, { cw: 26, ch: 48, rough: 0.35 }));
  for (const x of [-W / 2 - 0.4, W / 2 + 0.4]) fin(g, 2, H + 2, 3.4, x, y0 - 1, D / 2 + 0.3); M.box(g, W + 2.8, 1.6, 3.4, RUST, 0, y0 - 0.4, D / 2 + 0.3); M.box(g, W + 2.8, 1.6, D + 4, RUST, 0, y0 + H + 0.6, 0.4);
  const cap = wallMat(20, 1, (c, l, x, y, cw, ch) => { c.fillStyle = '#e4e5e2'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#b8bbb8'; for (let i = 0; i < cw; i += 6) c.fillRect(i, 0, 1.6, ch); }, { rough: 0.6 }); block(g, W - 8, 4.6, D - 7, cap, 0, y0 + H + 1.4, -1, '#d5d7d4', cap);
  M.box(g, W - 1, y0, D - 2, '#33393c', 0, y0 / 2, 0); lobby(g, W - 2, 5.2, 0, D / 2 - 0.9, 0, 42); letters(g, 'LEARNING SQUARE', RUST, '#ffffff', 13, 0, y0 - 0.35, D / 2 + 2.06); M.box(g, 9, 0.3, 5, PALE, 9, 4.2, D / 2 + 2.6); for (const x of [5.4, 12.6]) M.cyl(g, 0.12, 4.1, '#c9cfd2', x, 2.05, D / 2 + 4.6); return g;
}
function leafMat() { // the photograph of giant leaves printed on the glass
  const W = 768, H = 768, t = texture(canvas(W, H, (g) => {
    const r = rand(5); g.fillStyle = '#9fb9c6'; g.fillRect(0, 0, W, H); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = `hsl(${198 + r() * 10} ${14 + r() * 16}% ${58 + r() * 24}%)`; g.fillRect(x * 48, y * 48, 48, 48); if (r() < 0.12) { g.fillStyle = lamp(r); g.globalAlpha = 0.8; g.fillRect(x * 48, y * 48, 48, 48); g.globalAlpha = 1; } }
    for (let i = 0; i < 46; i++) { const s = 46 + r() * 78, k = i / 46; g.save(); g.translate(40 + r() * (W - 80), 40 + r() * (H - 80)); g.rotate(r() * 6.3); const q = g.createLinearGradient(-s, 0, s, 0); q.addColorStop(0, `hsl(${140 + r() * 24} 34% ${16 + k * 16}%)`); q.addColorStop(1, `hsl(${108 + r() * 26} 34% ${30 + k * 26}%)`); g.fillStyle = q; g.beginPath(); g.moveTo(-s, 0); g.bezierCurveTo(-s * 0.4, -s * 0.72, s * 0.4, -s * 0.6, s, 0); g.bezierCurveTo(s * 0.4, s * 0.6, -s * 0.4, s * 0.72, -s, 0); g.fill(); g.strokeStyle = 'rgba(214,236,206,.55)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); for (let v = -0.6; v < 0.7; v += 0.3) for (const e of [-1, 1]) { g.moveTo(v * s, 0); g.lineTo((v + 0.24) * s, e * s * 0.34); } g.stroke(); g.restore(); }
    g.fillStyle = 'rgba(236,243,245,.75)'; for (let i = 0; i <= 16; i++) { g.fillRect(i * 48, 0, 2.4, H); g.fillRect(0, i * 48, W, 2.4); }
  }));
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.14, metalness: 0.1, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.14 });
}
function muralHall() { // Visual Arts on the corner: the glass wall of leaves in its orange frame
  const g = new THREE.Group(), W = 34, D = 26, H = 27, y0 = 7.4, m = leafMat(), gl = wallMat(17, 7, curtain(51, ['#7fa3b5', '#6d92a8', '#93b2c0'], 0.4), { rough: 0.1, metal: 0.25 });
  block(g, W, H, D, gl, 0, y0, 0, '#607d8a', gl); wall(g, W - 4, H - 1, m, 0, y0 + 0.5, D / 2 + 0.1); wall(g, D - 4, H - 1, m, W / 2 + 0.1, y0 + 0.5, 0, Math.PI / 2);
  M.box(g, W + 7, 1.5, D + 7, RUST, 0.6, y0 + H + 1.2, 0.6); fin(g, 1.6, H + 1, 2.4, -W / 2 + 0.4, y0, D / 2 + 0.6); M.box(g, W - 8, 4, D - 8, '#46525a', -1, y0 + H + 4, -1); const low = wallMat(18, 1, louvres(52), { cw: 40, ch: 84, rough: 0.45, metal: 0.3 }); block(g, W + 1, y0, D + 1, low, 0, 0, 0, '#7c878d', low); lobby(g, W - 10, 4.6, 0, D / 2 + 0.6, 0, 53); M.box(g, W - 8, 0.4, 3, PALE, 0, 4.9, D / 2 + 1.6);
  letters(g, 'VISUAL ARTS', MAROON, '#ffffff', 11, 0, 6.2, D / 2 + 0.75); letters(g, 'VISUAL ARTS', MAROON, '#ffffff', 11, W / 2 + 0.75, 6.2, 0, Math.PI / 2); return g;
}
function oldBank() { // the temple on the corner: tall fluted columns, a heavy cornice and a green sign
  const g = new THREE.Group(), r = rand(61), W = 20, D = 27, S = '#c9b28a', S2 = '#dcc9a3', S3 = '#a99068', side = wallMat(7, 2, (c, l, x, y, cw, ch) => { c.fillStyle = '#c4ad86'; c.fillRect(0, 0, cw, ch); for (let j = 0; j < ch; j += 10) { c.fillStyle = `rgba(90,66,34,${0.1 + r() * 0.08})`; c.fillRect(0, j, cw, 1.4); } c.fillStyle = '#7c6747'; c.fillRect(11, 8, cw - 22, ch - 16); c.fillStyle = '#26333a'; c.fillRect(14, 11, cw - 28, ch - 22); if (r() < 0.6) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(14, 11, cw - 28, ch - 22); } c.fillStyle = '#7c6747'; c.fillRect(cw / 2 - 1, 11, 2, ch - 22); c.fillRect(14, ch * 0.62, cw - 28, 2); }, { cw: 56, ch: 110 });
  M.box(g, W, 2.2, D, S3, 0, 1.1, 0); block(g, W - 3, 15, D - 3, side, 0, 2.2, 0, S, side);
  const col = (x, z) => { M.box(g, 2.2, 0.9, 2.2, S2, x, 2.6, z); M.cyl(g, 0.86, 11.6, S2, x, 8.8, z); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; M.box(g, 0.2, 11.4, 0.2, S, x + Math.sin(a) * 0.86, 8.8, z + Math.cos(a) * 0.86, { ry: a }); } M.cyl(g, 1.05, 0.5, S, x, 14.6, z); M.box(g, 2.2, 1.2, 2.2, S2, x, 15.4, z); M.box(g, 2.6, 0.3, 2.6, S, x, 16.1, z); };
  for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) col(x, D / 2 - 0.7); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) col(s * (W / 2 - 0.7), D / 2 - 6 - i * 4.8);
  M.box(g, W + 1.4, 2.6, D + 1.4, S2, 0, 17.5, 0); M.box(g, W + 3.4, 0.8, D + 3.4, S, 0, 19.1, 0); for (let i = 0; i < 17; i++) M.box(g, 0.6, 0.5, 0.6, S3, -W / 2 + (i * W) / 16, 18.6, D / 2 + 1.1); M.box(g, W, 3.6, D, S2, 0, 21.2, 0); M.box(g, W + 1.2, 0.6, D + 1.2, S, 0, 23.2, 0); for (let i = 0; i < 5; i++) { M.box(g, 1.8, 2.2, 0.2, '#26333a', -8 + i * 4, 21.1, D / 2 + 0.05); for (const s of [-1, 1]) M.box(g, 0.2, 2.2, 1.8, '#26333a', s * (W / 2 + 0.05), 21.1, -10 + i * 5); }
  const name = 'BANK OF DOUBLE DOUBLE'; M.sign(g, [name], S2, '#6b5433', 16, 0, 17.5, D / 2 + 0.74, 0, { w: 1024, h: 110 }); M.sign(g, [name], S2, '#6b5433', 16, -W / 2 - 0.74, 17.5, 0, -Math.PI / 2, { w: 1024, h: 110 });
  for (const [x, z, ry] of [[-6.3, D / 2 + 0.6, 0], [-W / 2 - 0.6, 6, -Math.PI / 2]]) { const o = new THREE.Group(); M.box(o, 2.6, 2, 0.4, '#1a8a3a', 0, 0, 0); M.sign(o, ['TB'], '#1a8a3a', '#ffffff', 2.4, 0, 0, 0.22, 0, { w: 160, h: 120 }); o.position.set(x, 9, z); o.rotation.y = ry; g.add(o); }
  M.box(g, 3.4, 5, 0.3, '#4c3520', 0, 4.7, D / 2 - 1.4); for (let i = 0; i < 4; i++) M.box(g, 7, 0.5, 0.7, S, 0, 1.9 - i * 0.5, D / 2 + 0.3 + i * 0.6); return g;
}
// The sandwich shop: a glass pavilion in green and yellow with a six metre sandwich on the roof. A fictional chain.
function subShop() {
  const g = new THREE.Group(), G = '#0b7a3b', Y = '#ffc91f', W = 15, D = 10, H = 4.6, glass = lit('#cfe6df', '#ffe2a6', 0.35);
  M.box(g, W + 1, 0.3, D + 1, '#cfcabd', 0, 0.15, 0); M.box(g, W, H, 0.4, '#f3ecd8', 0, H / 2, -D / 2); M.box(g, 0.4, H, D, '#f3ecd8', -W / 2, H / 2, 0); M.box(g, W - 0.5, 0.05, D - 0.5, '#b78a5a', 0, 0.33, 0);
  for (let i = 0; i <= 5; i++) M.box(g, 0.16, H, 0.16, G, -W / 2 + (i * W) / 5, H / 2, D / 2); for (let i = 0; i < 4; i++) M.box(g, 0.16, H, 0.16, G, W / 2, H / 2, -D / 2 + (i * D) / 3); M.box(g, W, 0.9, 0.12, G, 0, 0.6, D / 2); M.box(g, 0.12, 0.9, D, G, W / 2, 0.6, 0);
  // inside: the counter with bread and vegetables under glass, the menu, lamps and stools
  M.box(g, 10, 1.1, 1.2, G, -1, 0.85, -1.4); M.box(g, 10.2, 0.1, 1.4, '#f2efe6', -1, 1.45, -1.4); M.box(g, 10, 0.5, 0.06, '#dff1ee', -1, 1.75, -0.8, { material: glass }); { const r = rand(71); for (let i = 0; i < 18; i++) M.box(g, 0.42, 0.14, 0.7, ['#5fae3a', '#d6362b', '#f2c14e', '#e9e2c8', '#7a3b6b', '#8a5a2c'][(r() * 6) | 0], -5.6 + i * 0.54, 1.56, -1.45); for (let i = 0; i < 8; i++) M.cyl(g, 0.16, 1, '#d49a4e', -5 + i * 1.1, 2.1, -4.3, { rx: Math.PI / 2 }); }
  M.sign(g, ['THE BIG SORRY  7.99', 'MAPLE MEATBALL · POUTINE SUB'], '#1f2a22', '#ffe28a', 9, -1, 3.5, -D / 2 + 0.24, 0, { w: 1024, h: 200 }); for (let i = 0; i < 4; i++) { M.sph(g, 0.24, '#fff', -5 + i * 3, 3.3, 0.6, { material: lit('#fff3d0', '#ffdf9a', 1.3) }); M.cyl(g, 0.02, 1.2, '#222', -5 + i * 3, 4, 0.6); }
  for (let i = 0; i < 5; i++) { M.cyl(g, 0.26, 0.1, Y, -5 + i * 2.4, 1.05, 3.6); M.cyl(g, 0.05, 0.8, '#777', -5 + i * 2.4, 0.65, 3.6); } M.box(g, 12, 0.08, 0.6, '#8a5a35', -0.6, 1.4, 4.4);
  // roof and signs
  M.box(g, W + 2.4, 0.5, D + 2.6, Y, 0, H + 0.25, 0.2); M.box(g, W + 1.6, 1.7, D + 1.8, G, 0, H + 1.3, 0.2); M.sign(g, ['SUB-EH!'], G, '#ffffff', 8.6, -2.6, H + 1.32, D / 2 + 1.13, 0, { w: 768, h: 140 }); M.sign(g, ['FRESH, SORRY!'], G, Y, 5, 4.9, H + 1.32, D / 2 + 1.13, 0, { w: 512, h: 100 }); for (const s of [-1, 1]) M.sign(g, ['SUB-EH!'], G, '#ffffff', 8.6, s * (W / 2 + 0.83), H + 1.32, 0.2, (s * Math.PI) / 2, { w: 768, h: 140 });
  // the sandwich, lying across so that drivers see its long side
  const y = H + 3.5, s = new THREE.Group(), roll = (r, len, col, yy, sy) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 16), M.mat(col, { flatShading: false })); m.rotation.x = Math.PI / 2; m.scale.set(1, 1, sy); m.position.set(0, yy, 0); s.add(m); }; roll(1.15, 6.4, '#c98a3e', 0.7, 0.72); roll(1.1, 6.4, '#d9a158', -0.75, 0.5); M.box(s, 2.7, 0.16, 7.6, '#59a83a', 0, -0.2, 0); for (let i = 0; i < 7; i++) { M.cyl(s, 1.24, 0.16, i % 2 ? '#d8342a' : '#e8574b', 0, 0, -3.2 + i * 1.07); M.box(s, 2.9, 0.08, 0.9, i % 2 ? '#ffcf3d' : '#f3b8a6', 0, 0.16, -3 + i * 1, { ry: 0.5 }); } { const r = rand(73); for (let i = 0; i < 26; i++) M.sph(s, 0.07, '#fbeecb', (r() - 0.5) * 1.3, 1.44 - Math.abs(r() - 0.5) * 0.1, (r() - 0.5) * 6.6); }
  s.position.set(0, y, 0.2); g.add(s); for (const z of [-2.4, 2.8]) M.box(g, 1.6, 1, 0.3, '#e9e2c8', 0, H + 2.3, z);
  return g;
}

// ---------- the library: the road goes in under the great portal and out at the other side ----------
const HOLE = K + 3.6, EDGE = 14.8, BACK = 25, UP = 6.6, TOP = 13.4, TALL = 27; // metres from the centre line, and heights
export const LIBRARY = [CAMPUS.s0 + 240, CAMPUS.s0 + 300];
const books = () => texture(canvas(1024, 512, (g, W, H) => { // two bookcases of five shelves
  const r = rand(81); g.fillStyle = '#5a3a24'; g.fillRect(0, 0, W, H); for (let q = 0; q < 2; q++) for (let j = 0; j < 5; j++) { const x0 = q * 512 + 14, y0 = 8 + j * 100; g.fillStyle = '#2c1c12'; g.fillRect(x0, y0, 484, 90); const f = g.createLinearGradient(0, y0, 0, y0 + 90); f.addColorStop(0, 'rgba(255,214,140,.38)'); f.addColorStop(1, 'rgba(255,214,140,0)');
    for (let x = x0 + 3; x < x0 + 470;) { if (r() < 0.05) { x += 14 + r() * 18; continue; } const w = 7 + r() * 13, h = 54 + r() * 28; g.fillStyle = `hsl(${[350, 212, 32, 150, 40, 18, 265][(r() * 7) | 0] + r() * 14} ${26 + r() * 38}% ${26 + r() * 34}%)`; g.fillRect(x, y0 + 90 - h, w, h); g.fillStyle = r() < 0.5 ? 'rgba(240,210,130,.8)' : 'rgba(255,255,255,.6)'; g.fillRect(x + 1.5, y0 + 90 - h + 9, w - 3, 3); g.fillRect(x + 1.5, y0 + 76, w - 3, 2.4); x += w + 0.8; } g.fillStyle = f; g.fillRect(x0, y0, 484, 90); g.fillStyle = '#8a5a35'; g.fillRect(x0 - 6, y0 + 90, 496, 9); }
}));
const floorPicture = () => texture(canvas(1024, 1024, (g, W) => { // herringbone oak with a maroon runner on each side and gold lane marks
  const r = rand(82); g.fillStyle = '#8c6238'; g.fillRect(0, 0, W, W); for (let y = 0; y < 32; y++) for (let x = -1; x < 9; x++) { g.fillStyle = `hsl(${27 + r() * 6} ${38 + r() * 12}% ${46 + r() * 12}%)`; g.fillRect(x * 128 + (y % 2) * 64 + 1, y * 32 + 1, 126, 30); }
  const X = (d) => (d / 22 + 0.5) * W; for (const s of [-1, 1]) { g.fillStyle = MAROON; g.fillRect(X(s * 9.6) - 42, 0, 84, W); g.fillStyle = GOLD; for (const o of [-36, 32]) g.fillRect(X(s * 9.6) + o, 0, 5, W); g.fillStyle = '#f3dfae'; for (let i = 0; i < 4; i++) g.fillRect(X(s * 4.4) - 5, i * 256, 10, 130); } g.fillStyle = '#f1c64a'; for (const o of [-9, 4]) g.fillRect(W / 2 + o, 0, 6, W);
}));
const stoneCell = (seed) => { const r = rand(seed); return (c, l, x, y, cw, ch) => { // pinkish concrete frame, terracotta tiles, green window
  c.fillStyle = '#c3aa9b'; c.fillRect(0, 0, cw, ch); for (let i = 0; i < 26; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,240,228,.13)' : 'rgba(90,60,46,.1)'; c.fillRect(r() * cw, r() * ch, 5, 4); } c.fillStyle = 'rgba(70,46,36,.35)'; c.fillRect(0, ch - 2, cw, 2); c.fillRect(cw - 2, 0, 2, ch);
  c.fillStyle = '#7e3a28'; c.fillRect(11, 14, cw - 22, ch - 24); for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) { const w = (cw - 24) / 9, h = (ch - 26) / 7; c.fillStyle = `hsl(${14 + r() * 5} ${46 + r() * 10}% ${54 + r() * 8}%)`; c.fillRect(12 + i * w, 15 + j * h, w - 0.8, h - 0.8); }
  c.fillStyle = '#4a4038'; c.fillRect(11, 8, cw - 22, 6); const wx = cw / 2 - 13; c.fillStyle = '#2f6b4c'; c.fillRect(wx, 26, 26, 36); c.fillStyle = '#3b525b'; c.fillRect(wx + 4, 30, 18, 28); if (r() < 0.6) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(wx + 4, 30, 18, 28); }
}; };
const glassBrick = (seed) => { const r = rand(seed); return (c, l, x, y, cw, ch) => { c.fillStyle = '#9a4433'; c.fillRect(0, 0, cw, ch); for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const w = (cw - 8) / 14, h = (ch - 8) / 14, X = Math.abs(i - 6.5), Y = Math.abs(j - 6.5), k = Math.abs(X - Y) < 1 ? 54 : 34; c.fillStyle = `hsl(24 ${22 + r() * 10}% ${k + r() * 9}%)`; c.fillRect(4 + i * w, 4 + j * h, w - 1, h - 1); if (Math.abs(X - Y) < 1) { l.fillStyle = '#6d4a22'; l.fillRect(4 + i * w, 4 + j * h, w - 1, h - 1); } } }; };
function portal(w, front) { // one of the two street fronts, facing +z
  const g = new THREE.Group(), P = '#cdb5a6', P2 = '#b59c8d', wide = 50 - HOLE - 9;
  for (const s of [-1, 1]) {
    const x = s * (HOLE + 9 + wide / 2); wall(g, wide, TALL - 6, w.getMat('libStone', () => wallMat(4, 4, stoneCell(83), { cw: 78, ch: 74, rough: 0.9 })), x, 6, 0); wall(g, 9, TALL - 6, w.getMat('libBrick', () => wallMat(1, 3, glassBrick(84), { cw: 150, ch: 118, rough: 0.25 })), s * (HOLE + 4.5), 6, 0.1);
    for (const q of [HOLE + 0.7, HOLE + 9, HOLE + 9 + wide / 3, HOLE + 9 + (2 * wide) / 3, HOLE + 9 + wide]) M.box(g, 1.5, 6.2, 1.8, P, s * q, 3.1, 0.6); // the arcade
    M.box(g, wide + 9, 0.9, 2, P, s * (HOLE + (wide + 9) / 2), 6.1, 0.6); M.box(g, wide + 9, 6, 0.4, '', s * (HOLE + (wide + 9) / 2), 3, -1.6, { material: lit('#8a6238', '#ffcf86', 0.45) }); for (let i = 0; i < 6; i++) M.box(g, 1.7, 4, 0.2, i % 2 ? '#a84f3a' : '#33484f', s * (HOLE + 3 + i * 4.6), 2.2, -1.3);
    for (const q of [HOLE + 0.5, HOLE + 9.1]) M.box(g, 1.1, TALL - 6, 0.9, P, s * q, 6 + (TALL - 6) / 2, 0.2);
  }
  wall(g, 2 * HOLE, TALL - 13.4, w.getMat('libTop', () => wallMat(6, 3, stoneCell(85), { cw: 78, ch: 74, rough: 0.9 })), 0, 13.4, 0); M.box(g, 101, 1.6, 2.4, P, 0, TALL + 0.6, -0.4); M.box(g, 101, 0.5, 1.4, P2, 0, 13, 0.4); M.box(g, 2 * HOLE + 1.4, 1.4, 2.2, MAROON, 0, 12.8, 0.6);
  M.box(g, 24, 3.6, 0.5, MAROON, 0, 17.2, 0.4); M.sign(g, ['CONCORDIA LIBRARY'], MAROON, '#ffffff', 23, 0, 17.2, 0.7, 0, { w: 1536, h: 215 }); M.sign(g, [front ? 'QUIET PLEASE · ENGINES TOO' : 'RETURN YOUR BOOKS, EH'], MAROON, '#ffe3a0', 20, 0, 12.8, 1.74, 0, { w: 1536, h: 96 });
  return g;
}
export function campusProtos() {
  if (getProto('bookcase')) return;
  const map = books(), m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.8 }), put = (n, g, opts = {}) => defineProto(n, [{ parts: bake(g), dist: Infinity }], { view: 150, ...opts });
  { const g = new THREE.Group(); M.box(g, 0.66, 3.1, 5, '#6b452a', 0, 1.55, 0); M.box(g, 0.8, 0.14, 5.1, '#8a5a35', 0, 3.14, 0); for (const s of [-1, 1]) wall(g, 4.9, 3, m, s * 0.35, 0.06, 0, (s * Math.PI) / 2); M.sign(g, ['QUIET STUDY'], MAROON, '#ffffff', 0.6, 0, 2.3, 2.52, 0, { w: 128, h: 64 }); put('bookcase', g); } // its end looks along +z
  { const g = new THREE.Group(); M.box(g, 4.4, 0.1, 1.5, '#8a5a35', 0, 0.8, 0); for (const x of [-2, 2]) M.box(g, 0.12, 0.8, 1.3, '#4a2f1c', x, 0.4, 0); for (const x of [-1.2, 1.2]) { M.cyl(g, 0.12, 0.04, GOLD, x, 0.87, 0); M.cyl(g, 0.025, 0.4, GOLD, x, 1.06, 0); M.box(g, 0.62, 0.16, 0.26, '', x, 1.28, 0, { material: lit('#1f8a4d', '#2fbf6c', 0.55) }); } const r = rand(86); for (let i = 0; i < 9; i++) M.box(g, 0.26, 0.05 + r() * 0.1, 0.34, ['#912338', '#24406e', '#d79a26', '#f4efe2', '#2f6a4b'][i % 5], -1.9 + r() * 3.8, 0.9, (r() - 0.5) * 0.9, { ry: r() }); put('studytable', g); }
  { const g = new THREE.Group(); M.sph(g, 0.5, '', 0, 0, 0, { material: lit('#fff3d6', '#ffe0a0', 1.2) }); M.cyl(g, 0.02, 3, '#2b2f33', 0, 1.9, 0); M.cyl(g, 0.56, 0.06, GOLD, 0, 0, 0); put('globe', g, { shadow: false, view: 200 }); }
  { const g = new THREE.Group(); M.cyl(g, 0.65, 0.08, '#0b7a3b', 0, 0.95, 0); M.cyl(g, 0.06, 0.95, '#555', 0, 0.47, 0); for (let i = 0; i < 3; i++) { const a = i * 2.1; M.cyl(g, 0.26, 0.08, '#ffc91f', Math.sin(a) * 1.05, 0.55, Math.cos(a) * 1.05); M.cyl(g, 0.04, 0.5, '#555', Math.sin(a) * 1.05, 0.27, Math.cos(a) * 1.05); } M.cyl(g, 0.03, 2.4, '#ddd', 0, 1.6, 0); M.cone(g, 1.5, 0.6, '#0b7a3b', 0, 2.8, 0); M.cone(g, 0.8, 0.34, '#ffc91f', 0, 3.02, 0); M.box(g, 0.36, 0.1, 0.13, '#d49a4e', 0.2, 1.04, 0.1); M.cyl(g, 0.06, 0.2, '#c8102e', -0.2, 1.08, 0.1); put('subtable', g); }
  { const g = new THREE.Group(); M.box(g, 5.2, 0.55, 1.5, '#b9b2a6', 0, 0.28, 0); M.box(g, 4.9, 0.06, 1.2, '#4b3a28', 0, 0.56, 0); const r = rand(87); for (let i = 0; i < 9; i++) M.sph(g, 0.36, '#4d7a34', -2.1 + i * 0.525, 0.68, (r() - 0.5) * 0.3, { ry: 0.26 }); for (let i = 0; i < 110; i++) { const x = r(), z = (r() - 0.5) * 1.05; M.sph(g, 0.07 + r() * 0.04, ['#e0a526', '#c8501f', '#a3283f', '#f0d27a'][Math.min(3, (x * 4 + (r() - 0.5)) | 0)] || '#e0a526', -2.35 + x * 4.7, 0.97 - z * z * 0.8 + r() * 0.05, z, { ico: true }); } put('mumbed', g); }
}
export const STUDENTS = LITE ? 4 : 6;
function* library(w, c, s0, s1, r) {
  const g = c.g, mid = (s0 + s1) / 2, L = s1 - s0, stone = M.mat('#efe3d2', { emissive: '#ffdca6', emissiveIntensity: 0.3 }), glow = lit('#fff4dc', '#ffe6b0', 1.1), glass = w.getMat('libGlass', () => new THREE.MeshStandardMaterial({ color: '#cfe4ea', roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 })), oak = '#8a5a35';
  const floor = w.getMat('libFloor', () => new THREE.MeshStandardMaterial({ map: floorPicture(), color: '#c9b8a4', roughness: 0.3, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); yield;
  const shelf = w.getMat('libBooks', () => { const t = books(); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.8 }); }); yield;
  const box = (a, h, b, col, s, d, y, mat) => { const m = M.box(g, a, h, b, col, 0, y, 0, mat ? { material: mat } : {}); w.place(m, s, d); return m; }; // a across the road, b along it
  const face = (mat, a, h, s, d, y, rot, rep) => { const o = new THREE.Group(), m = wall(o, a, h, mat, 0, y, 0), uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * rep, uv.getY(i)); w.place(o, s, d, rot); g.add(o); };
  g.add(w.ribbon(s0, s1, -K, K, 0.045, floor, 1, false, 22));
  for (const side of [-1, 1]) {
    const rot = side > 0 ? Math.PI / 2 : -Math.PI / 2, sd = (a, b) => (side > 0 ? [a, b] : [-b, -a]);
    g.add(w.ribbon(s0, s1, ...sd(K + 0.6, BACK), 0.18, M.mat('#a98a68')), w.ribbon(s0, s1, ...sd(EDGE, BACK), UP, M.mat('#a98a68')));
    box(BACK - EDGE, 0.45, L, '', mid, side * (EDGE + BACK) / 2, UP - 0.26, stone); box(0.3, 0.8, L, MAROON, mid, side * EDGE, UP - 0.25); box(0.3, 0.1, L, '', mid, side * (EDGE - 0.02), UP - 0.7, glow); box(0.12, 0.12, L, oak, mid, side * EDGE, UP + 1.12); g.add(w.wallStrip(s0, s1, side * EDGE, UP + 0.1, UP + 1.08, glass));
    box(BACK - EDGE + 2, 0.6, L, '', mid, side * (EDGE + BACK + 1) / 2, TOP + 0.3, stone); box(0.6, 1.6, L, oak, mid, side * EDGE, TOP + 0.9); for (const o of [2, 6]) box(0.24, 0.12, L, '', mid, side * (EDGE + o), TOP + 0.03, glow); box(0.24, 0.12, L, '', mid, side * (EDGE + 3), UP - 0.52, glow);
    face(shelf, L, UP - 0.7, mid, side * BACK, 0.18, rot, 6); face(shelf, L, TOP - UP, mid, side * (EDGE + 5), UP, rot, 6); // walls of books on both floors
    box(50 - BACK, TALL, L - 1, '#a9907f', mid, side * (BACK + 0.2 + (50 - BACK) / 2), TALL / 2); yield;
    // bookcases with their ends to the road, reading tables between them
    for (let s = s0 + 4.5, i = 0; s < s1 - 3; s += 3.4, i++) { if (i % 4 === 3) continue; w.inst(c, 'bookcase', s, side * 21.4, rot, 1, 0.18); }
    for (let s = s0 + 7, i = 0; s < s1 - 4; s += 7.6, i++) { w.inst(c, 'studytable', s, side * 16, 0, 1, 0.18); for (const [o, a] of [[-1.05, 0], [1.05, Math.PI]]) for (const q of [-1, 0.9]) if (r() < 0.8) { w.inst(c, 'stand:sit:' + ((r() * SITTERS) | 0), s + o, side * 16 + q, a, 1, 0.12); box(0.5, 0.06, 0.45, '#4a2f1c', s + o - Math.sign(-o) * 0.05, side * 16 + q, 0.62); } }
    for (let s = s0 + 3; s < s1; s += 4 + r() * 5) w.inst(c, 'stand:pack:' + ((r() * 4) | 0), s, side * (EDGE + 0.8 + r() * 1.6), r() * 6, 1, r() < 0.6 ? UP + 0.02 : 0.18);
    for (let s = s0 + 10; s < s1; s += 20) { const p = M.box(g, 0.9, TOP, 0.9, '', 0, TOP / 2, 0, { material: stone }); w.place(p, s, side * (EDGE + 0.6)); for (const y of [0.4, UP - 0.9, TOP - 0.5]) box(1.1, 0.5, 1.1, MAROON, s, side * (EDGE + 0.6), y); } yield;
  }
  // timber ribs and glass overhead, globes of light, signs that nobody obeys
  const N = 8, arc = (i) => { const a = (i / N) * Math.PI; return [-Math.cos(a) * EDGE, TOP + 1.4 + Math.sin(a) * 6]; };
  for (let i = 0; i < N; i++) { const [x0, y0] = arc(i), [x1, y1] = arc(i + 1), len = Math.hypot(x1 - x0, y1 - y0), q = Math.atan2(y1 - y0, x1 - x0), tilt = (m, s) => { m.rotation.order = 'YXZ'; w.place(m, s, (x0 + x1) / 2); m.rotation.z = -q; }; tilt(M.box(g, len, 0.05, L, '', 0, (y0 + y1) / 2, 0, { material: glass }), mid); for (let s = s0 + 5; s < s1; s += 10) tilt(M.box(g, len + 0.2, 0.7, 0.45, '#a26c3d', 0, (y0 + y1) / 2, 0), s); }
  for (let s = s0 + 5; s < s1; s += 10) for (const d of [-6.6, 6.6]) w.inst(c, 'globe', s, d, 0, 1.3, 11.6 + (s % 20 < 10 ? 0.7 : 0)); yield;
  const hang = (s, lines, bg, fg) => { const o = new THREE.Group(); for (const e of [0, 1]) M.sign(o, lines, bg, fg, 8.6, 0, 10.6, e ? -0.12 : 0.12, e * Math.PI, { w: 768, h: 192, border: fg }); for (const x of [-3.8, 3.8]) M.cyl(o, 0.03, 5.4, '#2b2f33', x, 14.3, 0); w.place(o, s, 0, Math.PI); g.add(o); };
  hang(s0 + 16, ['SHHH! EXAM WEEK', 'PLEASE DRIFT SILENTLY'], MAROON, '#ffffff'); hang(s0 + 42, ['OVERDUE FINES →', 'BRING SNACKS'], '#23406e', '#ffe3a0');
  for (const front of [true, false]) { const o = portal(w, front); w.place(o, front ? s0 : s1, 0, front ? Math.PI : 0); g.add(o); yield; }
}

// [metres into the campus, metres from the middle of the road, builder]
const PLACES = [[44, -55, nunsConvent], [58, 32, muralHall], [116, -34, oldBank], [178, 37, artsTower], [166, -36, schoolTower], [212, -28, bethuneSquare], [224, 23, subShop], [333, 33, hallBuilding], [330, -34, learningSquare]];
const FOOT = [[178, 37, 34, 20], [58, 32, 19, 17], [116, -34, 13, 17], [166, -36, 20, 16], [212, -28, 14, 11], [224, 23, 10, 8], [333, 33, 32, 15], [330, -34, 23, 15], [44, -55, 48, 38]];
const free = (o, d, m) => FOOT.every(([q, e, a, b]) => Math.abs(o - q) > a + m || Math.abs(d - e) > b + m);
export function* concordia() {
  const still = new THREE.Group(), move = new THREE.Group();
  for (const [o, d, build] of PLACES) { const p = toWorld(CAMPUS.s0 + o, d, {}), g = build(); yield; g.position.set(p.x, 0, p.z); g.rotation.y = p.h + (d > 0 ? Math.PI / 2 : -Math.PI / 2); still.add(g); yield; }
  return { still, move, update() {} };
}
const paving = () => texture(canvas(512, 512, (g, W) => { const r = rand(91); g.fillStyle = '#8d8981'; g.fillRect(0, 0, W, W); for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const dark = y % 8 === 0 || (y % 8 === 1 && x % 3 === 0); g.fillStyle = `hsl(36 ${5 + r() * 5}% ${dark ? 46 + r() * 5 : 66 + r() * 9}%)`; g.fillRect(x * 64 + (y % 2) * 32 + 1, y * 32 + 1, 62, 30); } }));
export function* concordiaBlock(w, c, s0, s1, r) {
  campusProtos(); yield;
  const g = c.g, o0 = CAMPUS.s0, inside = s0 >= LIBRARY[0] && s0 < LIBRARY[1], pave = w.getMat('concPave', () => new THREE.MeshLambertMaterial({ map: paving() })), lawn = M.mat('#6f8a42');
  for (const side of [-1, 1]) for (let s = s0 + 4 + r() * 10; s < s1; s += 24 + r() * 14) w.tower(c, s, side * (K + 72 + r() * 34), 17 + r() * 12, 30 + r() * 46, 16 + r() * 8, [0xc9d3d8, 0xb7c7cf, 0xd8d2c4, 0xb9b2a6, 0xa86b52][(r() * 5) | 0]); // the city behind
  if (inside) { yield* library(w, c, s0, s1, r); w.crowd(c, s0, r, 'student', 14, K + 1.6, 2); return; }
  for (const side of [-1, 1]) g.add(w.ribbon(s0, s1, ...(side > 0 ? [K + 0.7, K + 62] : [-K - 62, -K - 0.7]), 0.14, pave, 6, false, 9));
  if (s0 === o0) g.add(w.gate(s0 + 3, ['CONCORDIA UNIVERSITY · DOWNTOWN'], MAROON, '#fff', false));
  for (const side of [-1, 1]) {
    const rot = side > 0 ? Math.PI / 2 : -Math.PI / 2, at = (n, s, d, a = rot, sc = 1, y = 0.14) => w.inst(c, n, s, side * d, a, sc, y);
    for (let s = s0 + 4, i = 0; s < s1 - 1; s += 10, i++) { // lanterns with maroon and gold banners, trees in between
      const o = s - o0; at('lantern_maple', s, K + 1.1); if (i % 2) at('st_basket', s, K + 1.3, 0, 1.1, 4.2);
      if (i % 2 === 0) { const b = new THREE.Group(), col = (i / 2) % 2 ? GOLD : MAROON; M.box(b, 1.1, 2.5, 0.06, col, 0.75, 4.6, 0); M.sign(b, ['C'], col, '#fff', 1, 0.75, 4.7, -0.05, Math.PI, { w: 128, h: 160 }); w.place(b, s, side * (K + 1.1), 0); g.add(b); }
      const open = (side > 0 && o > 120 && o < 240) || (side < 0 && o > 96 && o < 130); // the tower, the shop and the bank stay in view
      if (!open && Math.abs(o - 240) > 8) { at('grate', s + 5, K + 3.4, 0); at(i % 3 === 1 ? 'tree_summer' : 'tree_fall', s + 5, K + 3.4, r() * 6, 1 + r() * 0.35, 0.1); }
    }
    for (let s = s0 + 9, i = 0; s < s1 - 3; s += 10, i++) { // benches looking at the road, most of them taken
      const k = (i + (side > 0 ? 1 : 0) + ((s0 / 60) | 0)) % 3, d = K + 5.6;
      if (k === 2) { at('mumbed', s, d); continue; } at('bench', s, d);
      const n = r() < 0.75 ? 1 + ((r() * 1.7) | 0) : 0; for (let q = 0; q < n; q++) at('stand:sit:' + ((r() * SITTERS) | 0), s + (n > 1 ? (q ? 0.46 : -0.42) : 0), d + 0.02);
      if (k === 0) at('mumbed', s + 4.4, d, rot, 0.8);
    }
    for (let s = s0 + 3 + r() * 5; s < s1 - 2; s += 11 + r() * 8) { const k = r(); if (k < 0.45) for (let i = 0; i < 4; i++) { at('bike_rack', s + i * 1.1, K + 2.1, 0); if (i % 2 === 0 && r() < 0.8) at('bixi', s + i * 1.1 + 0.4, K + 2.1, 0); } else at(k < 0.7 ? 'recycle_bin' : 'news:' + ((r() * 3) | 0), s, K + 1.9); }
    for (let i = 0; i < 9; i++) { // friends talking in small rings, with their backpacks on
      const s = s0 + 3 + r() * 54, d = K + 7 + r() * 8; if (!free(s - o0, side * d, 1.5)) continue; const n = 2 + ((r() * 2.6) | 0), a0 = r() * 6; for (let q = 0; q < n; q++) { const a = a0 + (q / n) * 6.283; w.inst(c, r() < 0.7 ? 'stand:pack:' + ((r() * 4) | 0) : 'stand:' + ((r() * 4) | 0), s + Math.cos(a) * 0.75, side * d - Math.sin(a) * 0.75, a + Math.PI, 1, 0.14); }
    }
    for (let i = 0; i < 7; i++) { const s = s0 + r() * 60, d = K + 12 + r() * 40; if (free(s - o0, side * d, 4)) at('tree_fall', s, d, r() * 6, 1.3 + r() * 0.6, 0.1); }
  }
  const near = (o) => o0 + o >= s0 && o0 + o < s1;
  if (near(224)) { for (const [o, d] of [[216, 14.8], [221, 14.6], [226, 14.8], [231, 14.6], [213, 18.5]]) { w.inst(c, 'subtable', o0 + o, d, r() * 6, 1, 0.14); w.inst(c, 'stand:sit:' + ((r() * SITTERS) | 0), o0 + o + 1.05, d, Math.PI, 1, 0.14); } for (let i = 0; i < 7; i++) w.inst(c, 'stand:pack:' + (i % 4), o0 + 234.5 - i * 0.95, 17 + Math.sin(i) * 0.25, Math.PI, 1, 0.14); } // the line for lunch
  if (near(212)) g.add(w.ribbon(o0 + 196, o0 + 204, -K - 28, -K - 9, 0.2, lawn), w.ribbon(o0 + 224, o0 + 236, -K - 28, -K - 9, 0.2, lawn));
  w.crowd(c, s0, r, 'student', 26, K + 2.4, 2.6);
}
