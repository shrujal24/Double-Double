// McGill's downtown campus in autumn: through the white Roddick Gates with their clock tower, then lawns on both sides,
// with the Arts Building and its cupola at the end of an avenue of trees, the Redpath Museum behind its columns, greystone
// halls, the concrete library and the round medical tower on the slope. Each building faces +z.
import { landMaterial } from './land.js';
import * as THREE from 'three';
import { MCGILL, ROAD_HALF, toWorld } from './track.js';
import { rand, lamp, curtain, wallMat, wall, block } from './campus.js';
import * as M from './models.js';

const LIME = '#d6cfbe', LIME2 = '#bdb49f', GREY = '#a7a59d', RED = '#d5202c', SLATE = '#4d565c', COPPER = '#5f9f86';
const stoneCell = (seed, tone, lit = 0.34) => { const r = rand(seed); return (c, l, x, y, cw, ch) => { // squared stone round a tall sash window
  c.fillStyle = `hsl(42 7% ${tone - 14}%)`; c.fillRect(0, 0, cw, ch); for (let j = 0; j < ch; j += 8) for (let i = -((j / 8) % 2) * 9; i < cw; i += 18) { c.fillStyle = `hsl(${38 + r() * 12} ${5 + r() * 7}% ${tone - 6 + r() * 11}%)`; c.fillRect(Math.max(0, i) + 0.6, j + 0.6, 16.8, 6.8); }
  const w = cw * 0.42, x0 = (cw - w) / 2; c.fillStyle = '#ebe5d6'; c.fillRect(x0 - 5, ch * 0.16, w + 10, ch * 0.72); c.fillStyle = 'rgba(30,24,16,.35)'; c.fillRect(x0 - 5, ch * 0.88, w + 10, 2); const q = c.createLinearGradient(0, 0, 0, ch); q.addColorStop(0, '#8db0c4'); q.addColorStop(1, '#273a47'); c.fillStyle = q; c.fillRect(x0, ch * 0.21, w, ch * 0.62);
  if (r() < lit) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(x0, ch * 0.21, w, ch * 0.62); } c.fillStyle = '#f3efe4'; c.fillRect(cw / 2 - 1, ch * 0.21, 2, ch * 0.62); for (const k of [0.41, 0.62]) c.fillRect(x0, ch * k, w, 1.8);
}; };
const column = (g, r, h, x, z, y = 0) => { M.cyl(g, r, h, LIME, x, y + h / 2, z); M.cyl(g, r * 1.3, 0.3, LIME, x, y + h - 0.1, z); M.cyl(g, r * 1.3, 0.3, LIME, x, y + 0.15, z); };
function pediment(g, w, h, d, x, y, z, color = LIME) { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), M.mat(color)); m.position.set(x, y, z - d); g.add(m); const i = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), M.mat(LIME2)); i.scale.set(0.8, 0.72, 1); i.position.set(x, y + h * 0.1, z + 0.02); g.add(i); }
function hip(g, w, d, h, x, y, z, color) { // hipped roof
  const a = w / 2, b = d / 2, r = Math.max(0, a - b), p = [-a, 0, b, a, 0, b, r, h, 0, -r, h, 0, a, 0, -b, -a, 0, -b], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 4, 5, 3, 4, 3, 2, 5, 0, 3]); const q = geo.toNonIndexed(); q.computeVertexNormals(); const m = new THREE.Mesh(q, M.mat(color)); m.position.set(x, y, z); g.add(m); }
const steps = (g, w, n, x, z, d = 0.6) => { for (let i = 0; i < n; i++) M.box(g, w + (n - i) * 0.2, 0.18 * (n - i), d, i % 2 ? '#bdb9b0' : '#cfcbc2', x, 0.09 * (n - i), z + i * d); };
const flag = (g, x, y, z, h, c = RED) => { M.cyl(g, 0.09, h, '#e8ebec', x, y + h / 2, z); M.box(g, 3.2, 1.9, 0.05, c, x + 1.65, y + h - 1.1, z); M.sign(g, ['McGill'], c, '#ffffff', 2.8, x + 1.65, y + h - 1.1, z + 0.05, 0, { w: 256, h: 128, double: true }); };

// the gates: two curved rows of paired columns, one on each side of the road, and the clock tower
function gates() {
  const g = new THREE.Group(); // the road runs along z through the middle, the front faces +z
  for (const side of [-1, 1]) {
    const cx = side * (ROAD_HALF + 2.6), R = 17, pt = (a, r = R) => [cx + side * Math.sin(a) * r, 17 - Math.cos(a) * r]; // a quarter circle opening towards the driver
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.45, big = i % 4 === 0; for (const q of [-0.75, 0.75]) { const [x, z] = pt(a, R + q); if (big) M.box(g, 1.1, 7.2, 1.1, LIME, x, 3.6, z, { ry: -side * a }); else column(g, 0.36, 7, x, z); } }
    for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * 1.45, [x, z] = pt(a); M.box(g, 1.85, 0.8, 2.7, LIME, x, 7.5, z, { ry: -side * a }); M.box(g, 1.95, 0.35, 3.1, LIME2, x, 8.05, z, { ry: -side * a }); M.box(g, 1.85, 0.5, 2.4, LIME, x, 8.45, z, { ry: -side * a }); M.box(g, 1.85, 0.4, 3, LIME2, x, 0.2, z, { ry: -side * a }); if (i % 2) for (const k of [-0.5, 0, 0.5]) { const [bx, bz] = pt(a + k * 0.06); M.box(g, 0.08, 3.4, 0.08, '#17191b', bx, 1.9, bz); } }
    M.box(g, 3.6, 9.4, 3.6, LIME, cx, 4.7, 0); M.box(g, 4.4, 0.6, 4.4, LIME2, cx, 9.6, 0); M.box(g, 3.8, 0.9, 3.8, LIME2, cx, 0.45, 0); M.sign(g, [side < 0 ? 'McGILL' : 'UNIVERSITY'], '#e9e4d6', '#8c1620', 3.3, cx, 7.6, 1.83, 0, { w: 512, h: 128 });
    M.box(g, 1.7, 2.1, 0.12, RED, cx, 4.6, 1.84); M.box(g, 1.3, 0.5, 0.14, '#fff', cx, 5.1, 1.86); for (const q of [-0.42, 0, 0.42]) M.sph(g, 0.14, RED, cx + q, 5.1, 1.94); M.cone(g, 0.5, 0.7, '#fff', cx, 4.3, 1.86, { four: true });
    if (side < 0) for (const q of [0]) { M.sph(g, 1, LIME, cx, 10.7, q); M.cyl(g, 0.6, 0.5, LIME2, cx, 10, q); }
  }
  const x = ROAD_HALF + 2.6; M.box(g, 3.4, 8, 3.4, LIME, x, 13.6, 0); M.box(g, 4.1, 0.6, 4.1, LIME2, x, 17.8, 0); for (const s of [-1, 1]) { for (const q of [-1, 1]) column(g, 0.24, 2.6, x + s * 1.3, q * 1.3, 18); }
  M.box(g, 3.8, 0.6, 3.8, LIME2, x, 20.8, 0); const d = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 8, 0, 7, 0, Math.PI / 2), M.mat(COPPER)); d.position.set(x, 21, 0); g.add(d); M.cyl(g, 0.1, 2, '#d9b45b', x, 23.4, 0); M.sph(g, 0.6, '#d9b45b', x, 19.2, 0);
  const clock = M.mat('#fff8e4', { emissive: '#ffedc0', emissiveIntensity: 0.6 });
  for (const [dx, dz, ry] of [[0, 1.72, 0], [0, -1.72, Math.PI], [1.72, 0, Math.PI / 2], [-1.72, 0, -Math.PI / 2]]) { const o = new THREE.Group(); const f = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), clock); o.add(f); const rim = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.1, 6, 28), M.mat('#2b2f33')); o.add(rim); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; M.box(o, 0.07, 0.22, 0.04, '#1b1d1f', Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0.03, { rz: -a }); } M.box(o, 0.09, 0.72, 0.05, '#1b1d1f', 0.24, 0.26, 0.05, { rz: -0.75 }); M.box(o, 0.06, 1, 0.05, '#1b1d1f', -0.2, 0.42, 0.06, { rz: 0.42 }); o.position.set(x + dx, 15.4, dz); o.rotation.y = ry; g.add(o); }
  return g;
}
function artsBuilding() { // greystone centre block with a columned porch and a copper-topped cupola, and a pavilion at each end
  const g = new THREE.Group(), W = 26, H = 13.5, D = 17; const mid = wallMat(8, 3, stoneCell(3, 70), { cw: 48, ch: 66, rough: 0.9 }), end = wallMat(6, 3, stoneCell(4, 68), { cw: 48, ch: 66, rough: 0.9 }), link = wallMat(6, 2, stoneCell(5, 69), { cw: 48, ch: 66, rough: 0.9 });
  block(g, W, H, D, mid, 0, 1.6, 0, GREY, end); M.box(g, W + 1, 0.9, D + 1, LIME2, 0, H + 1.8, 0); hip(g, W + 1.4, D + 1.4, 4.4, 0, H + 2.2, 0, SLATE); M.box(g, W + 1.4, 1.6, D + 1.4, '#8f8d86', 0, 0.8, 0);
  for (const s of [-1, 1]) { block(g, 19, 9, 12, link, s * (W / 2 + 9.5), 1.6, -1.5, GREY); M.box(g, 19.4, 0.7, 13, LIME2, s * (W / 2 + 9.5), 10.8, -1.5); hip(g, 19.6, 13.4, 3, s * (W / 2 + 9.5), 11.1, -1.5, SLATE); M.box(g, 19.4, 1.6, 12.6, '#8f8d86', s * (W / 2 + 9.5), 0.8, -1.5);
    block(g, 18, H, D, end, s * (W / 2 + 28), 1.6, 1, GREY, end); M.box(g, 19, 0.9, D + 1, LIME2, s * (W / 2 + 28), H + 1.8, 1); hip(g, 19.4, D + 1.4, 4.6, s * (W / 2 + 28), H + 2.2, 1, SLATE); M.box(g, 18.8, 1.6, D + 0.8, '#8f8d86', s * (W / 2 + 28), 0.8, 1); pediment(g, 9, 2.6, 0.7, s * (W / 2 + 28), H + 2, D / 2 + 1.6); M.box(g, 3, 4.6, 0.5, '#5b3420', s * (W / 2 + 28), 3.6, D / 2 + 1.1); M.box(g, 3.9, 0.6, 1.4, LIME, s * (W / 2 + 28), 6.3, D / 2 + 1.3); }
  // porch
  const z = D / 2; M.box(g, 13, 1.6, 5.4, '#bdb7a8', 0, 0.8, z + 2.6); for (const x of [-5.4, -3.2, -1.1, 1.1, 3.2, 5.4]) column(g, 0.5, 8, x, z + 4.4, 1.6); M.box(g, 13, 1.3, 5.6, LIME, 0, 10.2, z + 2.6); M.sign(g, ['ARTS BUILDING'], '#e9e4d6', '#5a5142', 9, 0, 10.25, z + 5.43, 0, { w: 1024, h: 128 }); pediment(g, 13.6, 3, 5.6, 0, 10.8, z + 5.5); steps(g, 13, 9, 0, z + 5.6);
  M.box(g, 2.8, 5, 0.4, '#5b3420', 0, 4.1, z + 0.2); for (const x of [-4.2, 4.2]) M.box(g, 1.8, 3.6, 0.3, '#ffd89a', x, 4, z + 0.15);
  // cupola
  M.box(g, 5.4, 2.4, 5.4, LIME, 0, H + 6.4, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; column(g, 0.26, 4, Math.sin(a) * 2.1, Math.cos(a) * 2.1, H + 7.6); } const o = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.8, 8), M.mat('#dcd6c6')); o.position.set(0, H + 9.5, 0); g.add(o); M.cyl(g, 2.7, 0.5, LIME2, 0, H + 11.8, 0); const d = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 8, 0, 7, 0, Math.PI / 2), M.mat(COPPER)); d.scale.y = 1.15; d.position.set(0, H + 12, 0); g.add(d); flag(g, 0, H + 14.6, 0, 7);
  return g;
}
function museum() { // the Redpath Museum: a Greek temple of pale stone on a tall base
  const g = new THREE.Group(), W = 24, D = 34, H = 13; block(g, W, H, D, wallMat(6, 2, stoneCell(8, 76, 0.3), { cw: 60, ch: 96, rough: 0.85 }), 0, 2.2, -4, LIME2, wallMat(9, 2, stoneCell(9, 76, 0.3), { cw: 60, ch: 96, rough: 0.85 }));
  M.box(g, W + 1.4, 2.2, D + 1.4, '#c2baa8', 0, 1.1, -4); const z = D / 2 - 4; M.box(g, W + 0.6, 2.2, 5.6, '#c2baa8', 0, 1.1, z + 2.4); for (const x of [-10.4, -6.3, -2.2, 2.2, 6.3, 10.4]) { column(g, 0.78, 11.2, x, z + 4, 2.2); M.box(g, 1.9, 0.9, 1.9, LIME, x, 13.3, z + 4); }
  M.box(g, W + 1, 2, D + 6.4, LIME, 0, H + 1.6, -1); M.sign(g, ['REDPATH MUSEUM'], '#e9e4d6', '#5a5142', 13, 0, 14.7, z + 5.95, 0, { w: 1024, h: 110 }); pediment(g, W + 1.6, 5, D + 6.6, 0, H + 2.6, z + 6); steps(g, 15, 12, 0, z + 5.4, 0.55); M.box(g, 3.4, 6.4, 0.3, '#5b3420', 0, 5.4, z + 0.16);
  M.sign(g, ['DINOSAURS INSIDE', 'PLEASE PARK OUTSIDE'], RED, '#ffffff', 6, -8.2, 4.6, z + 6.2, 0, { w: 512, h: 170 }); return g;
}
function stoneHall(name, n = 9, seed = 12, tone = 64) { // a greystone hall with a corner tower and steep slate roof
  const g = new THREE.Group(), W = n * 4.4, H = 14, D = 16, m = wallMat(n, 4, stoneCell(seed, tone), { cw: 48, ch: 56, rough: 0.95 }), s = wallMat(4, 4, stoneCell(seed + 1, tone), { cw: 48, ch: 56, rough: 0.95 }); block(g, W, H, D, m, 0, 0.8, 0, GREY, s); M.box(g, W + 0.8, 1.2, D + 0.8, '#87857e', 0, 0.6, 0); hip(g, W + 1, D + 1, 7, 0, H + 0.8, 0, SLATE);
  for (let i = -2; i <= 2; i++) { M.box(g, 2, 2.4, 3, GREY, i * W / 6, H + 2.4, D / 2 - 1.8); M.box(g, 1.2, 1.5, 0.1, '#ffd89a', i * W / 6, H + 2.5, D / 2 - 0.25); pediment(g, 2.5, 1.4, 3, i * W / 6, H + 3.6, D / 2 - 0.2, SLATE); }
  const x = -W / 2 + 1, z = D / 2 - 1, t = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 20, 12), M.mat('#b3b0a6')), c = new THREE.Mesh(new THREE.ConeGeometry(4, 9, 12), M.mat(COPPER)); t.position.set(x, 10, z); c.position.set(x, 24.5, z); g.add(t, c); for (const y of [4, 9, 14]) for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; M.box(g, 0.9, 2.2, 0.2, '#33495a', x + Math.sin(a) * 3.36, y, z + Math.cos(a) * 3.36, { ry: a }); }
  M.box(g, 4.6, 5.4, 1.6, LIME2, 3, 2.7, D / 2 + 0.6); M.box(g, 2.6, 4, 0.2, '#5b3420', 3, 2.2, D / 2 + 1.46); M.sign(g, [name], RED, '#ffffff', 9, 3, 6.3, D / 2 + 1.2, 0, { w: 1024, h: 120 }); return g;
}
function library() { // McLennan Library: six floors of raw concrete fins above a glass foyer
  const g = new THREE.Group(), W = 40, D = 30, H = 24, r = rand(31), fin = wallMat(20, 6, (c, l, x, y, cw, ch) => { c.fillStyle = '#b9b2a4'; c.fillRect(0, 0, cw, ch); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${r() < 0.5 ? 60 : 240},${r() < 0.5 ? 55 : 235},50,.05)`; c.fillRect(r() * cw, r() * ch, 6, 9); } c.fillStyle = '#26333c'; c.fillRect(13, 6, 14, ch - 12); if (r() < 0.55) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(13, 6, 14, ch - 12); } c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(27, 0, 3, ch); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, 3, ch); });
  block(g, W, H, D, fin, 0, 5.4, 0, '#a9a294', wallMat(15, 6, curtain(33, ['#8f9ba1', '#a7b1b5'], 0.4), { rough: 0.4 })); for (let i = 0; i <= 20; i++) M.box(g, 0.45, H, 1.1, '#cbc4b5', -W / 2 + i * 2, 5.4 + H / 2, D / 2 + 0.45); M.box(g, W + 2.4, 1.8, D + 2.4, '#c5beb0', 0, 5.4 + H + 0.8, 0); M.box(g, W + 2.4, 1.3, D + 2.4, '#c5beb0', 0, 5.2, 0);
  M.box(g, W - 6, 4.8, D - 6, '#3a464d', 0, 2.4, 0); wall(g, W - 6, 4.4, wallMat(12, 1, curtain(35, ['#6d6a60', '#8a8374'], 0.8), { cw: 60, ch: 90, rough: 0.12 }), 0, 0.2, D / 2 - 2.95); for (let i = 0; i <= 5; i++) M.box(g, 1, 5, 1, '#bdb6a8', -W / 2 + 1 + (i * (W - 2)) / 5, 2.5, D / 2 - 0.6); M.sign(g, ['McLENNAN LIBRARY'], RED, '#ffffff', 13, 0, 6.6, D / 2 + 1.5, 0, { w: 1024, h: 120 }); return g;
}
function medicalTower() { // the round concrete tower on the slope
  const g = new THREE.Group(), r = rand(41), R = 14, H = 56, m = wallMat(40, 15, (c, l, x, y, cw, ch) => { c.fillStyle = '#cbc5b8'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#efeadd'; c.fillRect(0, 0, 8, ch); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(8, 0, 3, ch); c.fillStyle = '#2e3e49'; c.fillRect(14, 8, cw - 18, ch - 18); if (r() < 0.4) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(14, 8, cw - 18, ch - 18); } }, { cw: 24, ch: 40 });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 40, 1, true), m); b.position.y = 6 + H / 2; g.add(b); M.cyl(g, R + 0.6, 1.4, '#d8d2c4', 0, 6, 0); M.cyl(g, R + 0.6, 1.8, '#d8d2c4', 0, 6 + H, 0); M.cyl(g, R - 3, 4, '#a9a294', 0, 6 + H + 2.6, 0); M.cyl(g, R - 2, 6, '#59636a', 0, 3, 0); return g;
}
function founder() { // James McGill in bronze, holding on to his hat
  const g = new THREE.Group(), b = '#5b5138'; M.cyl(g, 1.9, 0.5, '#bdb7a8', 0, 0.25, 0); M.box(g, 1.7, 1.5, 1.7, '#cfc8b8', 0, 1.2, 0); M.cyl(g, 0.3, 1.3, b, 0, 3, 0); M.cyl(g, 0.46, 0.9, b, 0, 2.7, -0.05); for (const x of [-0.17, 0.17]) M.cyl(g, 0.12, 0.8, b, x, 2.3, 0.05); M.sph(g, 0.24, b, 0, 3.95, 0); M.cyl(g, 0.4, 0.07, b, 0, 4.13, 0); M.cyl(g, 0.24, 0.24, b, 0, 4.25, 0); M.cyl(g, 0.1, 0.8, b, 0.45, 3.75, 0, { rz: 0.9 }); M.cyl(g, 0.1, 0.8, b, -0.4, 3.1, 0.1, { rz: -0.4 }); M.cyl(g, 0.04, 1.7, b, -0.62, 2.8, 0.2); return g;
}
const redHall = () => { // the engineering building: red brick bands over grey stone
  const g = new THREE.Group(), r = rand(51), W = 44, H = 19, D = 17, m = wallMat(10, 4, (c, l, x, y, cw, ch) => { for (let j = 0; j < ch; j += 4) for (let i = -((j / 4) % 2) * 5; i < cw; i += 10) { c.fillStyle = `hsl(${8 + r() * 8} ${36 + r() * 14}% ${30 + r() * 12}%)`; c.fillRect(i, j, 9, 3.4); } c.fillStyle = '#dcd4c2'; c.fillRect(0, ch - 5, cw, 5); c.fillRect(9, 9, cw - 18, ch - 20); c.fillStyle = '#2b3c48'; c.fillRect(12, 12, cw - 24, ch - 26); if (r() < 0.4) for (const k of [c, l]) { k.fillStyle = lamp(r); k.fillRect(12, 12, cw - 24, ch - 26); } c.fillStyle = '#efe9db'; for (const k of [0.38, 0.62]) c.fillRect(cw * k, 12, 1.8, ch - 26); });
  block(g, W, H, D, m, 0, 3, 0, '#8a4634', wallMat(4, 4, stoneCell(52, 60), { cw: 48, ch: 56 })); M.box(g, W + 1, 3, D + 1, '#b0aba0', 0, 1.5, 0); M.box(g, W + 1.6, 1, D + 1.6, LIME2, 0, H + 3.3, 0); pediment(g, 12, 4, 1, 0, H + 3.8, D / 2 + 0.8, LIME2); for (const x of [-4, 4]) M.box(g, 1.6, H, 1, LIME2, x, 3 + H / 2, D / 2 + 0.4); M.box(g, 4, 5.4, 1.2, LIME, 0, 2.7, D / 2 + 0.8); M.box(g, 2.6, 4, 0.2, '#5b3420', 0, 2.2, D / 2 + 1.45); M.sign(g, ['ENGINEERING'], RED, '#ffffff', 8, 0, 6.2, D / 2 + 1.2, 0, { w: 1024, h: 130 }); return g;
};

// [metres into the campus, side offset, builder, turned towards the road unless a yaw is given]
// the Arts Building stands across the lower field, turned so that drivers coming through the gates see its whole front
const ARTS = { o: 228, d: 66, turn: 0.62 };
const PLACES = [[ARTS.o, ARTS.d, artsBuilding, ARTS.turn], [328, 36, museum], [70, 19, founder, 0.7], [92, -40, library], [186, -34, redHall], [268, -33, () => stoneHall('REDPATH HALL', 9, 22, 68)], [330, -78, medicalTower]];
export function* mcgill() {
  const still = new THREE.Group(), move = new THREE.Group();
  { const p = toWorld(MCGILL.s0 + 6, 0, {}), g = gates(); g.position.set(p.x, 0, p.z); g.rotation.y = p.h + Math.PI; still.add(g); } yield;
  for (const [o, d, build, turn = 0] of PLACES) { const s = MCGILL.s0 + o, p = toWorld(s, d, {}), g = build(); yield; g.position.set(p.x, 0, p.z); g.rotation.y = p.h + (d > 0 ? Math.PI / 2 : -Math.PI / 2) + turn; still.add(g); yield; }
  return { still, move, update() {} };
}
export function mcgillBlock(w, c, s0, s1, r) {
  const K = ROAD_HALF, g = c.g, lawn = w.getMat('mcLawn', () => landMaterial({ color: '#55663a', mown: true, leaves: true })), walk = w.getMat('mcWalk', () => new THREE.MeshLambertMaterial({ color: '#c3bbab' }));
  g.add(w.ribbon(s0, s1, -K - 100, -K - 0.8, 0.06, lawn), w.ribbon(s0, s1, K + 0.8, K + 150, 0.06, lawn), w.ribbon(s0, s1, -K - 4.6, -K - 0.7, 0.13, walk), w.ribbon(s0, s1, K + 0.7, K + 4.6, 0.13, walk));
  const o0 = MCGILL.s0, FOOT = [[228, 66, 58, 44], [328, 36, 22, 27], [70, 19, 3, 3], [92, -40, 27, 22], [186, -34, 28, 14], [268, -33, 27, 14], [330, -78, 18, 18]], free = (s, d, m) => FOOT.every(([o, q, a, b]) => Math.abs(s - o0 - o) > a + m || Math.abs(d - q) > b + m);
  const inField = (s, d) => d > 0 && s - o0 > 26 && s - o0 < 290 && d < 100; // the lower field stays open in front of the Arts Building
  if (s0 <= o0 + ARTS.o && s1 > o0 + ARTS.o) { // the avenue from the road to its steps, with a row of trees on each side
    const p = toWorld(o0 + ARTS.o, ARTS.d, {}), ry = p.h + Math.PI / 2 + ARTS.turn, sn = Math.sin(ry), cs = Math.cos(ry), at = (x, z) => ({ x: p.x + x * cs + z * sn, z: p.z - x * sn + z * cs }), end = (ARTS.d - K - 5) / Math.cos(ARTS.turn);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, end - 18), walk), q = at(0, (end + 18) / 2); m.rotation.set(-Math.PI / 2, 0, ry, 'YXZ'); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, ry, 0); m.position.set(q.x, 0.14, q.z); m.receiveShadow = true; g.add(m);
    for (let z = 22; z < end - 5; z += 8) for (const e of [-1, 1]) { w.instAt(c, 'tree_fall', at(e * 8.5, z), r() * 6, 0.95); w.instAt(c, 'lantern_maple', at(e * 4.6, z + 4), ry, 0.75); w.instAt(c, 'bench', at(e * 5.2, z), ry - e * Math.PI / 2, 1, 0.12); }
  }
  for (let s = s0 + 5; s < s1; s += 11) for (const side of [-1, 1]) if (s > o0 + 24 && r() < (side > 0 && s < o0 + 200 ? 0.3 : 0.8)) w.inst(c, 'tree_fall', s + r() * 3, side * (K + 6.4), r() * 6, 1.1 + r() * 0.5);
  for (let i = 0; i < 12; i++) { const side = r() < 0.5 ? -1 : 1, s = s0 + r() * 60, d = side * (K + 14 + r() * 60); if (s > o0 + 26 && free(s, d, 6) && !inField(s, d)) w.inst(c, r() < 0.8 ? 'tree_fall' : 'pine', s, d, r() * 6, 1.3 + r() * 0.7); }
  for (let s = s0 + 3; s < s1; s += 8) { w.inst(c, 'tree_fall', s, -(K + 88 + r() * 14), r() * 6, 1.8 + r() * 0.6); w.inst(c, 'tree_fall', s, K + 134 + r() * 14, r() * 6, 1.9 + r() * 0.7); }
  for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) { if (s < o0 + 14) continue; w.inst(c, 'lantern_maple', s, side * (K + 1), side > 0 ? Math.PI / 2 : -Math.PI / 2); w.inst(c, 'st_basket', s, side * (K + 1.25), 0, 1.1, 4.2); }
  for (let s = s0 + 4; s < s1; s += 10 + r() * 6) for (const side of [-1, 1]) { if (s < o0 + 22) continue; const k = r(); w.inst(c, k < 0.5 ? 'flowerbed' : 'bench', s, side * (K + 5.4), side > 0 ? -Math.PI / 2 : Math.PI / 2, k < 0.5 ? 0.75 : 1, 0.1); }
  w.crowd(c, s0, r, 'fall', 16, K + 1.8, 2.2);
  for (let i = 0; i < 16; i++) { const s = s0 + r() * 60, d = (r() < 0.4 ? -1 : 1) * (K + 7 + r() * 42); if (free(s, d, 1)) w.inst(c, 'stand:' + ((r() * 4) | 0), s, d, r() * 6, 1, 0.08); }
}
