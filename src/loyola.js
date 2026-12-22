// Concordia's Loyola campus in autumn, after photographs of the real one: the Administration Building with its stone tower,
// gabled brick wings and green copper roofs, the chapel with its spire, and the arcade between them. The road aims straight
// at the tower, swings right across the lawns and goes through the arch of the arcade into the quadrangle behind.
// Everything is placed around the point where the road passes the front: x to the right, y up, z back towards the driver.
import { landMaterial } from './land.js';
import * as THREE from 'three';
import { LOYOLA, ROAD_HALF, frame, toWorld, rng } from './track.js';
import { LITE } from './instancer.js';
import { rand, lamp, curtain, wallMat, wall } from './campus.js';
import * as M from './models.js';

const STONE = '#cdbf9f', STONE2 = '#b9aa8a', BRICK = '#6b4630', COPPER = '#4f9a7c', GRANITE = '#a9a7a2', TOWER = -46.1;
const F = frame(LOYOLA.front, {});
// where a point beside the road is on the campus plan
export function plan(s, d) { const p = toWorld(s, d, {}), x = p.x - F.x, z = p.z - F.z; return [x * F.rx + z * F.rz, -(x * F.fx + z * F.fz)]; }

const canvas = (w, h, draw) => { const k = LITE ? 0.5 : 1, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); draw(g, w, h); return c; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function bricks(g, w, h, r, x0 = 0, y0 = 0) { g.fillStyle = '#5f3f2b'; g.fillRect(x0, y0, w, h); for (let y = 0, j = 0; y < h; y += 7, j++) for (let x = j % 2 ? -9 : 0; x < w; x += 18) { const a = Math.max(0, x), b = Math.min(w, x + 17); if (b <= a) continue; g.fillStyle = `hsl(${17 + r() * 11} ${28 + r() * 14}% ${21 + r() * 13}%)`; g.fillRect(x0 + a, y0 + y, b - a, 6); } }
function ashlar(g, w, h, r, x0 = 0, y0 = 0, l = 70) { g.fillStyle = `hsl(40 20% ${l - 16}%)`; g.fillRect(x0, y0, w, h); for (let y = 0, j = 0; y < h; y += 22, j++) for (let x = j % 2 ? -26 : 0; x < w; x += 52) { const a = Math.max(0, x), b = Math.min(w, x + 51); if (b <= a) continue; g.fillStyle = `hsl(${38 + r() * 6} ${22 + r() * 9}% ${l - 5 + r() * 10}%)`; g.fillRect(x0 + a, y0 + y, b - a, 21); } }
// a group of tall leaded windows in a stone frame: n lights wide, rows [height of the glass], spandrels between
function windows(g, glow, x, y, w, rows, n, r, arched) {
  const H = rows.reduce((a, q) => a + q[0] + q[1], 0); g.fillStyle = '#d9ccae'; g.fillRect(x - 9, y - 9, w + 18, H + 16); g.fillStyle = 'rgba(60,44,28,.35)'; g.fillRect(x - 9, y + H + 5, w + 18, 4);
  for (const [h, gap] of rows) {
    const cw = (w - (n - 1) * 8) / n; for (let i = 0; i < n; i++) {
      const cx = x + i * (cw + 8), lit = r() < 0.34, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#93b5cc'); q.addColorStop(0.45, '#4c6d84'); q.addColorStop(1, '#263a48'); g.fillStyle = q; g.fillRect(cx, y, cw, h);
      if (lit) { g.fillStyle = 'rgba(255,214,140,.8)'; g.fillRect(cx, y, cw, h); glow.push([cx, y, cw, h]); }
      g.fillStyle = '#f1ede2'; g.fillRect(cx, y, 3, h); g.fillRect(cx + cw - 3, y, 3, h); g.fillRect(cx + cw / 2 - 1, y, 2.4, h); for (let k = 0; k <= 5; k++) g.fillRect(cx, y + (k * h) / 5 - 1, cw, 2.4); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(cx, y, cw, 5);
    }
    if (arched) { g.fillStyle = '#d9ccae'; g.beginPath(); g.moveTo(x - 9, y + 26); g.quadraticCurveTo(x + w / 2, y - 26, x + w + 9, y + 26); g.lineTo(x + w + 9, y - 14); g.lineTo(x - 9, y - 14); g.fill(); arched = false; }
    for (let i = 0; i < n && gap; i++) { g.strokeStyle = 'rgba(110,92,64,.6)'; g.lineWidth = 2; g.strokeRect(x + i * (w / n) + 5, y + h + 6, w / n - 10, gap - 12); }
    y += h + gap;
  }
}
function picture(w, h, draw, rough = 0.85) {
  const lit = [], c = canvas(w, h, (g) => draw(g, lit)), e = canvas(w / 2, h / 2, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.scale(0.5, 0.5); g.fillStyle = '#c98f45'; for (const q of lit) g.fillRect(...q); });
  return new THREE.MeshStandardMaterial({ map: texture(c), emissiveMap: texture(e), emissive: '#ffffff', emissiveIntensity: 0.8, roughness: rough, envMapIntensity: 0.8 });
}
let mats = null;
function* materials() {
  if (mats) return mats; const r = rand(71), m = {};
  // one bay of the front: brick piers, granite foot, three storeys of windows (6.2 m x 18 m)
  m.bay = picture(384, 1120, (g, l) => { bricks(g, 384, 1000, r); ashlar(g, 384, 120, r, 0, 1000, 66); g.fillStyle = '#cbbd9c'; g.fillRect(0, 990, 384, 14); g.fillRect(0, 60, 384, 18); g.fillRect(0, 0, 384, 10); g.fillStyle = 'rgba(40,28,18,.35)'; g.fillRect(0, 78, 384, 6); windows(g, l, 66, 150, 252, [[210, 74], [180, 74], [230, 0]], 4, r, true); windows(g, l, 150, 1030, 84, [[56, 0]], 2, r); }); yield;
  m.brick = new THREE.MeshStandardMaterial({ map: texture(canvas(512, 512, (g) => bricks(g, 512, 512, r))), roughness: 0.9, envMapIntensity: 0.6 });
  m.stone = new THREE.MeshStandardMaterial({ map: texture(canvas(512, 512, (g) => ashlar(g, 520, 528, r))), roughness: 0.85, envMapIntensity: 0.7 });
  m.copper = new THREE.MeshStandardMaterial({ map: texture(canvas(256, 256, (g) => { g.fillStyle = '#4e9c7d'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { g.fillStyle = `hsla(${148 + r() * 18} ${30 + r() * 20}% ${34 + r() * 26}% / .22)`; g.fillRect(r() * 256, r() * 256, 2 + r() * 8, 10 + r() * 60); } for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(20,60,46,.5)'; g.fillRect(x + 3, 0, 3, 256); g.fillStyle = 'rgba(190,240,215,.6)'; g.fillRect(x, 0, 3, 256); } })), roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }); yield;
  // the tower's column of windows (5 m x 26 m), its crown, and the great door (9 m x 8 m)
  m.oriel = picture(300, 1560, (g, l) => { ashlar(g, 300, 1560, r, 0, 0, 74); windows(g, l, 44, 90, 212, [[150, 70], [170, 80], [170, 80], [170, 80], [190, 90], [150, 0]], 3, r, true); });
  m.crown = picture(420, 460, (g, l) => { ashlar(g, 420, 460, r, 0, 0, 74); g.fillStyle = '#c2b28f'; g.fillRect(0, 330, 420, 24); g.fillRect(0, 60, 420, 16); windows(g, l, 130, 130, 160, [[130, 0]], 3, r, true); for (let x = 14; x < 410; x += 34) { g.fillStyle = '#a89876'; g.beginPath(); g.arc(x + 12, 396, 11, 0, 7); g.fill(); g.fillStyle = '#d9ccae'; g.beginPath(); g.arc(x + 12, 396, 7, 0, 7); g.fill(); } }); yield;
  m.door = picture(640, 560, (g, l) => {
    ashlar(g, 640, 560, r, 0, 0, 74); const arch = (e, y) => { g.beginPath(); g.moveTo(70 - e, 560); g.lineTo(70 - e, 260 - y); g.quadraticCurveTo(320, 60 - y, 570 + e, 260 - y); g.lineTo(570 + e, 560); g.closePath(); };
    g.fillStyle = '#a89876'; arch(26, 26); g.fill(); g.fillStyle = '#e2d7bd'; arch(16, 16); g.fill(); g.fillStyle = '#6f6350'; arch(0, 0); g.fill(); g.save(); arch(0, 0); g.clip(); g.fillStyle = '#cdbf9f'; g.fillRect(70, 150, 500, 410);
    for (let i = 0; i < 9; i++) { const x = 92 + i * 52; g.fillStyle = '#26343e'; g.fillRect(x, 190, 38, 130); g.fillStyle = 'rgba(255,205,130,.55)'; g.fillRect(x + 3, 196, 32, 118); l.push([x + 3, 196, 32, 118]); } for (const x of [100, 470]) { g.fillStyle = '#26343e'; g.fillRect(x, 345, 74, 190); g.fillStyle = 'rgba(255,205,130,.5)'; g.fillRect(x + 4, 350, 66, 180); g.fillStyle = '#cdbf9f'; g.fillRect(x + 33, 345, 8, 190); g.fillRect(x, 430, 74, 8); }
    for (const x of [222, 322]) { g.fillStyle = '#a4561f'; g.fillRect(x, 345, 96, 215); g.fillStyle = '#c87030'; for (let k = 0; k < 4; k++) g.fillRect(x + 6 + k * 22, 352, 18, 202); g.fillStyle = '#2b3b46'; g.fillRect(x + 22, 366, 52, 60); } g.restore();
  }); yield;
  // the gable of a wing: an oriel window in stone (5 m x 17 m), and the chapel's great window (6 m x 9 m)
  m.wing = picture(300, 1020, (g, l) => { ashlar(g, 300, 1020, r, 0, 0, 73); windows(g, l, 40, 70, 220, [[190, 90], [200, 90], [220, 90], [90, 0]], 3, r, true); });
  m.great = picture(360, 540, (g, l) => { ashlar(g, 360, 540, r, 0, 0, 74); g.fillStyle = '#e4dac2'; g.beginPath(); g.moveTo(40, 520); g.lineTo(40, 150); g.quadraticCurveTo(180, 0, 320, 150); g.lineTo(320, 520); g.fill(); g.save(); g.beginPath(); g.moveTo(56, 506); g.lineTo(56, 156); g.quadraticCurveTo(180, 26, 304, 156); g.lineTo(304, 506); g.clip(); g.fillStyle = '#2c4658'; g.fillRect(0, 0, 360, 540);
    for (let y = 30; y < 510; y += 26) for (let x = 56; x < 304; x += 20) { g.fillStyle = `hsl(${[205, 215, 40, 350, 200][(r() * 5) | 0]} ${35 + r() * 30}% ${38 + r() * 26}%)`; g.fillRect(x + 1, y + 1, 18, 24); } l.push([60, 170, 240, 330]); g.fillStyle = '#efe7d4'; for (const x of [56, 114, 176, 238, 298]) g.fillRect(x, 0, 9, 540); g.fillRect(40, 260, 280, 8); g.fillRect(40, 380, 280, 8); g.restore(); }, 0.5);
  return (mats = m);
}
// flat pieces whose brick or stone keeps its size: `u` metres per picture
function face(g, w, h, mat, x, y, z, ry = 0, uw = 0, uh = 0) { const m = wall(g, w, h, mat, x, y, z, ry), uv = m.geometry.attributes.uv; if (uw) for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / uw, uv.getY(i) * h / uh); return m; }
function scaleUV(geo, u) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / u, uv.getY(i) / u); return geo; }
// a roof with its ridge along x (or z), overhanging a little
function ridge(g, w, d, h, mat, x, y, z, alongZ = false) {
  const L = Math.hypot(d / 2, h); for (const s of [-1, 1]) { const geo = new THREE.PlaneGeometry(w, L), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * L / 6); const m = new THREE.Mesh(geo, mat), o = new THREE.Group(), a = Math.atan2(d / 2, h); m.position.set(0, h / 2, (s * d) / 4); m.rotation.order = 'YXZ'; if (s < 0) m.rotation.y = Math.PI; m.rotation.x = -a; o.add(m); o.position.set(x, y, z); if (alongZ) o.rotation.y = Math.PI / 2; g.add(o); }
}
// the curved, stepped gable of the wings and the chapel, with a pale stone coping
function gable(g, w, h, th, x, y, z, ry, mat) {
  const half = [[w / 2, 0], [w / 2, h * 0.14], [w * 0.43, h * 0.18], [w * 0.4, h * 0.34], [w * 0.33, h * 0.42], [w * 0.29, h * 0.6], [w * 0.2, h * 0.68], [w * 0.17, h * 0.86], [w * 0.09, h * 0.97], [0, h]], sh = (e) => { const s = new THREE.Shape(); half.forEach(([a, b], i) => (i ? s.lineTo(a + e, b + e) : s.moveTo(a + e, b))); for (let i = half.length - 1; i >= 0; i--) s.lineTo(-half[i][0] - e, half[i][1] + (i ? e : 0)); return s; };
  const o = new THREE.Group(), b = new THREE.Mesh(scaleUV(new THREE.ExtrudeGeometry(sh(0), { depth: th, bevelEnabled: false }), 8), mat), c = new THREE.Mesh(new THREE.ExtrudeGeometry(sh(0.34), { depth: th - 0.3, bevelEnabled: false }), M.mat(STONE)); b.position.z = 0.05; o.add(b, c); M.box(o, 0.9, 0.9, 0.9, STONE, 0, h + 0.5, th / 2); M.cone(o, 0.4, 1.6, STONE, 0, h + 1.7, th / 2);
  for (const s of [-1, 1]) { M.box(o, 0.8, 1.6, 0.9, STONE, s * w * 0.49, h * 0.16, th / 2); M.cone(o, 0.5, 1.3, STONE, s * w * 0.49, h * 0.16 + 1.4, th / 2); }
  o.position.set(x, y, z); o.rotation.y = ry; g.add(o);
}
const octagon = (g, r, h, mat, x, y, z) => { const geo = new THREE.CylinderGeometry(r, r, h, 8, 1); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 0.8, uv.getY(i) * h / 8); const m = new THREE.Mesh(geo, mat); m.position.set(x, y + h / 2, z); m.rotation.y = Math.PI / 8; g.add(m); return m; };
function dome(g, r, x, y, z) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), M.mat('#46a083')); m.scale.y = 1.25; m.position.set(x, y, z); g.add(m); M.cyl(g, 0.12, r * 1.2, '#46a083', x, y + r * 1.7, z); M.sph(g, 0.2, '#6cc2a2', x, y + r * 2.3, z); }
function pinnacle(g, x, y, z, h = 1.6) { M.box(g, 0.7, h, 0.8, STONE, x, y + h / 2, z); M.cone(g, 0.45, 1.1, STONE, x, y + h + 0.5, z, { four: true }); }
function dormer(g, m, x, y, z, ry = 0) { // a little brick gable with a stone window, standing on the eaves
  const o = new THREE.Group(); M.box(o, 3.1, 2.4, 2.4, BRICK, 0, 1.2, -1.2); M.box(o, 2.3, 1.5, 0.12, '#d9ccae', 0, 1.35, 0.05); for (const q of [-0.62, 0, 0.62]) M.box(o, 0.5, 1.1, 0.1, '#40586a', q, 1.35, 0.1);
  const s = new THREE.Shape([new THREE.Vector2(-1.75, 0), new THREE.Vector2(1.75, 0), new THREE.Vector2(0.9, 1.3), new THREE.Vector2(0, 2.1), new THREE.Vector2(-0.9, 1.3)]); const f = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false }), M.mat(STONE)); f.position.set(0, 2.4, -0.3); o.add(f); const i = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }), M.mat(BRICK)); i.scale.set(0.72, 0.72, 1); i.position.set(0, 2.5, 0); o.add(i); ridge(o, 3.4, 3.4, 2, m.copper, 0, 2.3, -2, true); M.cone(o, 0.16, 0.9, STONE, 0, 4.9, 0);
  o.position.set(x, y, z); o.rotation.y = ry; g.add(o);
}
// a brick hall `n` bays long facing +z, with dormers and a copper roof
function hall(g, m, n, d, x, y, z, ry, { bw = 6.2, H = 18, ends = true } = {}) {
  const o = new THREE.Group(), W = n * bw; face(o, W, H, m.bay, 0, 0, d / 2, 0, bw, H); face(o, W, H, m.bay, 0, 0, -d / 2, Math.PI, bw, H); for (const s of [-1, 1]) face(o, d, H, m.brick, (s * W) / 2, 0, 0, (s * Math.PI) / 2, 8, 8);
  M.box(o, W + 0.6, 0.5, d + 0.9, STONE, 0, H, 0); ridge(o, W, d + 0.4, 8, m.copper, 0, H + 0.2, 0);
  for (let i = 0; i <= n; i++) { const q = -W / 2 + i * bw; M.box(o, 0.9, H - 2, 0.9, BRICK, q, (H - 2) / 2, d / 2 + 0.25); M.box(o, 1.05, 0.8, 1.1, STONE, q, H * 0.32, d / 2 + 0.3); pinnacle(o, q, H - 2.4, d / 2 + 0.35, 2); } for (let i = 0; i < n; i++) dormer(o, m, -W / 2 + (i + 0.5) * bw, H + 0.2, d / 2 - 0.4);
  if (ends) for (const s of [-1, 1]) gable(o, d + 0.6, 10, 0.7, (s * W) / 2 - 0.35 * s, H, 0, (s * Math.PI) / 2, m.brick);
  o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o;
}

function* administration(g, m) { // tower in the middle, three bays each side, gabled wings: 63 m wide
  const o = new THREE.Group(), D = 17, bay = 5.2, TW = 10.4, W = 11.2; o.position.set(TOWER, 0, -D / 2);
  for (const s of [-1, 1]) {
    hall(o, m, 3, D - 3, s * (TW / 2 + 1.5 * bay), 0, -0.6, 0, { bw: bay, ends: false }); yield;
    const x = s * (TW / 2 + 3 * bay + W / 2), z = D / 2 + 3.4; // wing, stepping forward
    M.box(o, W - 0.2, 18, D + 7, BRICK, x, 9, 0); face(o, W, 18, m.brick, x, 0, z + 0.1, 0, 8, 8); for (const q of [-1, 1]) { face(o, D + 7, 18, m.brick, x + (q * W) / 2, 0, 0, (q * Math.PI) / 2, 8, 8); M.box(o, 1.3, 17, 1.3, STONE2, x + q * (W / 2 - 0.2), 8.5, z + 0.2); pinnacle(o, x + q * (W / 2 - 0.2), 17, z + 0.2, 2.2); }
    M.box(o, W + 0.4, 2.4, 0.6, GRANITE, x, 1.2, z + 0.2); M.box(o, W + 0.3, 0.6, D + 7.4, STONE, x, 18, 0); gable(o, W, 11, 0.8, x, 18, z - 0.5, 0, m.brick); ridge(o, D + 7, W, 8.6, m.copper, x, 18.2, 0, true);
    M.box(o, 5.4, 14.6, 1.5, STONE, x, 9.7, z + 0.5); face(o, 5, 14, m.wing, x, 3, z + 1.28); M.box(o, 5.8, 0.6, 1.9, STONE2, x, 17.2, z + 0.5); M.box(o, 2.4, 2, 0.3, STONE, x, 21.5, z + 0.2); for (const q of [-0.6, 0.6]) M.box(o, 0.8, 1.4, 0.2, '#40586a', x + q, 21.5, z + 0.32);
    for (const q of [-5, 1, 7]) { M.box(o, 0.3, 4.6, 2.6, '#d9ccae', x + (s * W) / 2, 11, q); M.box(o, 0.34, 4, 2, '#4c6d84', x + (s * W) / 2, 11, q); }
    yield;
  }
  // tower
  const zt = D / 2 + 1.4, H = 36; M.box(o, TW - 0.2, H, TW + 1, STONE2, 0, H / 2, zt - TW / 2 - 0.6); for (const s of [-1, 1]) face(o, TW + 1, H, m.stone, (s * TW) / 2, 0, zt - TW / 2 - 0.6, (s * Math.PI) / 2, 6, 6); face(o, TW, H, m.stone, 0, 0, zt, 0, 6, 6); face(o, TW, H, m.stone, 0, 0, zt - TW - 1.2, Math.PI, 6, 6);
  M.box(o, 5.4, 22, 1.2, STONE, 0, 19, zt + 0.3); face(o, 5, 21.6, m.oriel, 0, 8, zt + 0.95); M.box(o, 6.6, 1.2, 2, STONE, 0, 30.4, zt + 0.4); for (let i = -2; i <= 2; i++) M.box(o, 0.7, 1, 0.5, STONE, i * 1.35, 31.5, zt + 1.1);
  face(o, 6.6, 6.4, m.crown, 0, H - 6, zt + 0.12); M.box(o, TW + 1.2, 0.8, TW + 2.2, STONE, 0, 29.4, zt - TW / 2 - 0.6); M.box(o, TW + 0.8, 0.7, TW + 1.8, STONE, 0, H, zt - TW / 2 - 0.6);
  for (let i = 0; i < 6; i++) for (const s of [0, 1]) { M.box(o, 1, 1.2, 0.6, STONE, -3.4 + i * 1.36, H + 0.9, s ? zt : zt - TW - 1); M.box(o, 0.6, 1.2, 1, STONE, s ? TW / 2 : -TW / 2, H + 0.9, zt - 2 - i * 1.4); } M.box(o, 0.5, 2, 0.4, STONE, 0, H + 2.2, zt); M.box(o, 1.4, 0.45, 0.4, STONE, 0, H + 2.5, zt);
  yield;
  for (const x of [-1, 1]) for (const z of [0, 1]) { const tx = (x * TW) / 2, tz = zt - 0.3 - z * (TW + 0.6); octagon(o, 1.75, H + 3.6, m.stone, tx, 0, tz); for (const y of [12, 20, 29.4, H, H + 3.4]) octagon(o, 2, 0.7, M.mat(STONE), tx, y, tz); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; M.box(o, 0.35, 1.7, 0.1, '#5a4e3a', tx + Math.sin(a) * 1.65, H + 1.9, tz + Math.cos(a) * 1.65, { ry: a }); } dome(o, 1.7, tx, H + 4.2, tz); }
  // porch, steps, lamps, flags
  M.box(o, 10.4, 8.6, 3.4, STONE2, 0, 4.3, zt + 1.6); face(o, 9.8, 8.4, m.door, 0, 0.9, zt + 3.35); M.box(o, 10.8, 0.6, 3.8, STONE, 0, 9.4, zt + 1.6); M.box(o, 4, 2, 0.6, STONE, 0, 10.4, zt + 3.3); M.cone(o, 1.2, 1.4, STONE, 0, 12, zt + 3.3, { four: true }); for (let i = -3; i <= 3; i++) if (i) M.box(o, 0.9, 1.1, 0.5, STONE, i * 1.6, 10.1, zt + 3.3); for (const x of [-1, 1]) { M.box(o, 1.6, 12.4, 1.8, STONE, x * 5.6, 6.2, zt + 2.6); pinnacle(o, x * 5.6, 12.2, zt + 2.6, 1.8); }
  for (let i = 0; i < 9; i++) M.box(o, 11.4, 0.17 * (9 - i), 0.5, i % 2 ? '#b4b2ad' : '#c4c2bc', 0, 0.085 * (9 - i), zt + 3.8 + i * 0.5); for (const x of [-6.1, 6.1]) { M.box(o, 1.1, 1.9, 5, '#c9c7c0', x, 0.95, zt + 6); M.cyl(o, 0.09, 3, '#17191b', x, 3.4, zt + 7.8); M.sph(o, 0.34, '#fff0c8', x, 5.1, zt + 7.8); M.cone(o, 0.4, 0.4, '#17191b', x, 5.5, zt + 7.8); } for (const x of [-2, 0, 2]) M.box(o, 0.07, 0.07, 4.8, '#8b96a0', x, 1.9, zt + 6, { rx: 0.33 });
  for (const [x, c] of [[-4, '#c8102e'], [4, '#1f4fa8']]) { M.cyl(o, 0.07, 7, '#dfe3e5', x, 12.6, zt + 4); M.box(o, 1.6, 1, 0.05, c, x + 0.85, 15.4, zt + 4); M.box(o, c === '#c8102e' ? 0.8 : 0.24, 1.01, 0.06, '#fff', x + 0.85, 15.4, zt + 4); }
  g.add(o);
}
function* chapel(g, m) {
  const o = new THREE.Group(), W = 20, L = 38, H = 12.5; o.position.set(36.5, 0, -8); // the front faces the driver
  for (const s of [-1, 1]) { face(o, L, H, m.brick, (s * W) / 2, 0, -L / 2, (s * Math.PI) / 2, 8, 8); for (let i = 0; i <= 5; i++) { M.box(o, 1.3, H - 1, 1.1, STONE, s * (W / 2 + 0.3), (H - 1) / 2, -1 - i * 7.2); if (i < 5) { M.box(o, 0.3, 7, 2.6, '#d9ccae', (s * W) / 2, 6.6, -4.6 - i * 7.2); M.box(o, 0.36, 6.2, 2, '#4d6a86', (s * W) / 2, 6.6, -4.6 - i * 7.2); } } M.box(o, 0.8, 0.6, L, STONE, (s * W) / 2, H, -L / 2); }
  ridge(o, L, W + 1, 13, m.copper, 0, H, -L / 2, true); face(o, W, H, m.brick, 0, 0, -L, Math.PI, 8, 8); gable(o, W, 13.5, 0.8, 0, H, -L, 0, m.brick); face(o, W, H, m.brick, 0, 0, 0.05, 0, 8, 8); gable(o, W, 14.6, 0.9, 0, H, -0.8, 0, m.brick); M.box(o, 0.35, 2.6, 0.35, STONE, 0, H + 17.6, -0.4); M.box(o, 1.5, 0.35, 0.35, STONE, 0, H + 17.8, -0.4);
  yield;
  M.box(o, 7.2, 10.8, 0.9, STONE, 0, 11.6, 0.2); face(o, 6.4, 9.8, m.great, 0, 6.5, 0.72); for (const s of [-1, 1]) { octagon(o, 1.35, 19, m.stone, s * (W / 2 - 1.6), 0, 0.7); for (const y of [6, 12.5, 18.6]) octagon(o, 1.55, 0.6, M.mat(STONE), s * (W / 2 - 1.6), y, 0.7); const c = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 8), M.mat(STONE)); c.position.set(s * (W / 2 - 1.6), 20.8, 0.7); o.add(c); }
  M.box(o, 13.6, 5.6, 1.6, STONE, 0, 3.4, 0.5); M.box(o, 14.2, 0.5, 2, STONE2, 0, 6.3, 0.5); for (const [x, w, h] of [[0, 2.8, 4], [-4.4, 1.8, 3.4], [4.4, 1.8, 3.4]]) { M.box(o, w + 0.8, h + 0.6, 0.2, '#e3d8bf', x, 1.2 + h / 2 + 0.2, 1.3); M.box(o, w, h, 0.24, '#6b3b1f', x, 1.2 + h / 2, 1.35); M.box(o, 0.08, h, 0.28, '#d9b45b', x, 1.2 + h / 2, 1.36); }
  for (let i = 0; i < 7; i++) M.box(o, 17, 0.17 * (7 - i), 0.6, i % 2 ? '#b4b2ad' : '#c6c4be', 0, 0.085 * (7 - i), 1.7 + i * 0.6); for (const x of [-8.9, -3, 3, 8.9]) { M.box(o, 0.9, 1.5, 0.9, '#c9c7c0', x, 0.75, 5.4); M.sph(o, 0.55, '#b3202c', x, 1.8, 5.4); }
  // copper spire on the ridge, little domed side chapel
  octagon(o, 1.7, 3.4, M.mat(COPPER), 0, H + 11, -20); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; M.box(o, 0.6, 1.8, 0.1, '#24493c', Math.sin(a) * 1.62, H + 12.9, -20 + Math.cos(a) * 1.62, { ry: a }); } const sp = new THREE.Mesh(new THREE.ConeGeometry(2, 16, 8), M.mat('#57a888')); sp.position.set(0, H + 22.4, -20); o.add(sp); M.box(o, 0.2, 2.4, 0.2, '#d9b45b', 0, H + 31, -20); M.box(o, 1.2, 0.2, 0.2, '#d9b45b', 0, H + 31.4, -20);
  octagon(o, 3.4, 10, m.brick, W / 2 + 2.6, 0, -5); octagon(o, 3.7, 0.7, M.mat(STONE), W / 2 + 2.6, 10, -5); dome(o, 3.4, W / 2 + 2.6, 10.6, -5);
  g.add(o);
}
function* arcade(g, m) { // the gallery between the two, with one great arch for the road and small ones beside it
  const x0 = -14.2, x1 = 27, H = 15.4, D = 7, R = ROAD_HALF + 1.7, z = -13; const sh = new THREE.Shape(); sh.moveTo(x0, 0);
  for (const [cx, w, spring, rise] of [[0, R, 5.6, 5.4], [17.4, 2.2, 3.4, 2], [23.2, 2.2, 3.4, 2]]) { sh.lineTo(cx - w, 0); sh.lineTo(cx - w, spring); sh.absellipse(cx, spring, w, rise, Math.PI, 0, true); sh.lineTo(cx + w, 0); }
  sh.lineTo(x1, 0); sh.lineTo(x1, H); sh.lineTo(x0, H); sh.closePath();
  const w = new THREE.Mesh(scaleUV(new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false, curveSegments: 28 }), 8), m.brick); w.position.z = z - D; g.add(w);
  const ringOf = (cx, w2, spring, rise, t) => { for (const zz of [z + 0.02, z - D - 0.32]) { const r = new THREE.Shape(); r.absellipse(cx, spring, w2 + t, rise + t, Math.PI, 0, true); r.lineTo(cx + w2, spring); r.absellipse(cx, spring, w2, rise, 0, Math.PI, false); r.closePath(); const q = new THREE.Mesh(new THREE.ExtrudeGeometry(r, { depth: 0.32, bevelEnabled: false, curveSegments: 28 }), M.mat(STONE)); q.position.z = zz; g.add(q); for (const s of [-1, 1]) M.box(g, t, spring, 0.32, STONE, cx + s * (w2 + t / 2), spring / 2, zz + 0.16); } };
  ringOf(0, R, 5.6, 5.4, 1.1); for (const x of [17.4, 23.2]) ringOf(x, 2.2, 3.4, 2, 0.4); yield;
  for (const zz of [z + 0.2, z - D - 0.2]) { M.box(g, 1.6, 2.2, 0.8, STONE, 0, 11.7, zz); M.box(g, x1 - x0, 0.5, 0.5, STONE, (x0 + x1) / 2, 12.6, zz); M.box(g, x1 - x0, 0.7, 0.7, STONE, (x0 + x1) / 2, H, zz); for (let i = 0; i < 13; i++) { const x = x0 + 1.6 + i * 3.2; if (x > x1 - 1) break; M.box(g, 1.7, 1.7, 0.3, '#d9ccae', x, 14, zz); M.box(g, 1.2, 1.2, 0.36, i % 3 ? '#4c6d84' : '#ffd58a', x, 14, zz); } }
  ridge(g, x1 - x0, D + 1, 3, m.copper, (x0 + x1) / 2, H + 0.3, z - D / 2); for (const s of [-1, 1]) for (const zz of [z, z - D]) { octagon(g, 1.25, 17.6, m.stone, s * (R + 1.5), 0, zz); octagon(g, 1.45, 0.6, M.mat(STONE), s * (R + 1.5), 11, zz); octagon(g, 1.45, 0.6, M.mat(STONE), s * (R + 1.5), 17.2, zz); dome(g, 1.25, s * (R + 1.5), 17.8, zz); }
  M.sign(g, ['LOYOLA'], '#912338', '#ffffff', 9, 0, 12.55, z + 0.62, 0, { w: 1024, h: 200 }); M.sign(g, ['CONCORDIA'], '#912338', '#ffffff', 9, 0, 12.55, z - D - 0.62, Math.PI, { w: 1024, h: 200 });
}
function science(g) { // the modern block: grey metal louvres over brick
  const lou = wallMat(16, 8, (c, l, x, y, cw, ch) => { c.fillStyle = '#8b959c'; c.fillRect(0, 0, cw, ch); for (let i = 0; i < ch; i += 6) { c.fillStyle = '#d5dce0'; c.fillRect(0, i, cw, 3); c.fillStyle = '#626c73'; c.fillRect(0, i + 3, cw, 1.4); } if (y === 7) { c.fillStyle = '#2c4453'; c.fillRect(1, 4, cw - 2, ch - 6); l.fillStyle = '#c98f45'; if (x % 3) l.fillRect(1, 4, cw - 2, ch - 6); } }, { rough: 0.45, metal: 0.4 }), o = new THREE.Group();
  M.box(o, 52, 18, 24, '#6e4a36', 0, 9, 0); wall(o, 52, 14, lou, 0, 3.4, 12.1); wall(o, 24, 14, lou, 26.1, 3.4, 0, Math.PI / 2); M.box(o, 44, 4, 18, '#454d53', 0, 20, -1); for (const x of [-14, -11, 12, 15]) M.cyl(o, 0.7, 6, '#cfd5d8', x, 24, 0); M.box(o, 53, 0.6, 25, '#3c4348', 0, 18.2, 0); return o;
}

export function* loyola() {
  const still = new THREE.Group(), move = new THREE.Group(), g = new THREE.Group(); still.add(g); g.position.set(F.x, 0, F.z); g.rotation.y = F.h + Math.PI; const m = yield* materials();
  yield* administration(g, m); yield; yield* chapel(g, m); yield; yield* arcade(g, m); yield;
  // the quadrangle behind: refectory on the right with a copper lantern, another hall and the science block on the left
  hall(g, m, 9, 15, 35, 0, -92, -Math.PI / 2, { H: 15 }); octagon(g, 1.6, 4, M.mat(COPPER), 35, 22.4, -92); const c = new THREE.Mesh(new THREE.ConeGeometry(2, 9, 8), M.mat('#57a888')); c.position.set(35, 30.8, -92); g.add(c); yield;
  hall(g, m, 6, 15, -40, 0, -66, Math.PI / 2, { H: 15 }); yield; const s = science(g); s.position.set(-44, 0, -134); s.rotation.y = Math.PI / 2; g.add(s); yield;
  // stone path from the road to the steps, with benches, yellow daisies and a tall flag
  const path = new THREE.MeshLambertMaterial({ map: texture(canvas(512, 512, (q) => { const r = rand(17); q.fillStyle = '#8f8a80'; q.fillRect(0, 0, 512, 512); for (let y = 0; y < 16; y++) for (let x = -(y % 2) * 48; x < 512; x += 96) { q.fillStyle = `hsl(36 8% ${66 + r() * 12}%)`; q.fillRect(x + 1, y * 32 + 1, 94, 30); } })) });
  { const w = 8, a = 9, b = 118, geo = new THREE.PlaneGeometry(w, b - a), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / 6, uv.getY(i) * (b - a) / 6); const p = new THREE.Mesh(geo, path); p.rotation.x = -Math.PI / 2; p.position.set(TOWER, 0.16, (a + b) / 2); g.add(p); const q = p.clone(); q.geometry = new THREE.PlaneGeometry(w + 1.2, b - a); q.material = M.mat('#7d7a74'); q.position.y = 0.14; g.add(q); }
  M.box(g, 70, 0.12, 9, '#7d7a74', TOWER - 4, 0.08, 10); M.box(g, 22, 0.12, 14, '#a9a59b', 36.5, 0.08, 4);
  const pole = (x, z, h) => { M.cyl(g, 0.16, h, '#eceff0', x, h / 2, z); M.box(g, 5, 2.8, 0.06, '#ffffff', x + 2.6, h - 1.7, z); for (const q of [0.75, 4.45]) M.box(g, 1.3, 2.82, 0.08, '#c8102e', x + q, h - 1.7, z); M.box(g, 1.1, 1.2, 0.1, '#c8102e', x + 2.6, h - 1.7, z, { rz: Math.PI / 4 }); }; pole(-24, 26, 22);
  { const o = new THREE.Group(); M.box(o, 10, 3, 0.8, '#912338', 0, 1.8, 0); M.box(o, 10.6, 0.5, 1.3, '#c9c7c0', 0, 0.25, 0); M.sign(o, ['CONCORDIA', 'LOYOLA CAMPUS'], '#912338', '#ffffff', 9.4, 0, 1.9, 0.42, 0, { w: 768, h: 230 }); o.position.set(-27, 0, 232); g.add(o); }
  return { still, move, update() {} };
}

// what the blocks of road through the campus add: lawns, autumn trees, conifers, fences, lamps, students
export function loyolaBlock(w, c, s0, s1, r) {
  const K = ROAD_HALF, g = c.g, lawn = w.getMat('loyLawn', () => landMaterial({ color: '#55663a', mown: true, leaves: true })), stone = w.getMat('loyWalk', () => new THREE.MeshLambertMaterial({ color: '#b3aa9a' }));
  g.add(w.ribbon(s0, s1, -K - 110, -K - 0.8, 0.06, lawn), w.ribbon(s0, s1, K + 0.8, K + 110, 0.06, lawn), w.ribbon(s0, s1, -K - 4.4, -K - 0.7, 0.13, stone), w.ribbon(s0, s1, K + 0.7, K + 4.4, 0.13, stone));
  // keep the lawn in front of the tower open, and stay out of the buildings
  const free = (x, z, m) => { if (z > 8 && Math.abs(x - TOWER) < 13 + m) return false; if (z < 12 + m && z > -34 - m && x > -84 - m && x < 54 + m) return false; if (z > -172 - m && z < -34 && Math.abs(x) > 24 - m && Math.abs(x) < 62 + m) return false; return z < 6 || Math.abs(x) > 18 + m || z > 70; };
  const put = (kind, s, d, sc, m = 5) => { const [x, z] = plan(s, d); if (free(x, z, m)) w.inst(c, kind, s, d, r() * 6, sc); };
  for (let s = s0 + 5; s < s1; s += 10) for (const side of [-1, 1]) put('tree_fall', s + r() * 3, side * (K + 7.5 + r() * 3), 1.25 + r() * 0.5, 4);
  for (let i = 0; i < 15; i++) { const side = r() < 0.5 ? -1 : 1; put(r() < 0.72 ? 'tree_fall' : 'pine', s0 + r() * 60, side * (K + 18 + r() * 46), 1.3 + r() * 0.8, 6); }
  for (let s = s0 + 3; s < s1; s += 7) for (const side of [-1, 1]) w.inst(c, r() < 0.8 ? 'tree_fall' : 'pine', s, side * (K + 74 + r() * 26), r() * 6, 1.8 + r() * 0.7);
  for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) { const [x, z] = plan(s, side * (K + 1)); if (z < -8 && z > -24) continue; w.inst(c, 'lantern_maple', s, side * (K + 1), side > 0 ? Math.PI / 2 : -Math.PI / 2); w.inst(c, 'st_basket', s, side * (K + 1.25), 0, 1.1, 4.2); void x; }
  for (let s = s0 + 4; s < s1; s += 9 + r() * 6) for (const side of [-1, 1]) { const [x, z] = plan(s, side * (K + 5.6)); if (z < 2 && z > -30) continue; const k = r(); w.inst(c, k < 0.55 ? 'flowerbed' : 'bench', s, side * (K + 5.6), side > 0 ? -Math.PI / 2 : Math.PI / 2, k < 0.55 ? 0.8 : 1, 0.1); void x; }
  w.crowd(c, s0, r, 'fall', 14, K + 1.8, 2);
  for (let i = 0; i < 12; i++) { const s = s0 + r() * 60, d = (r() < 0.5 ? -1 : 1) * (K + 8 + r() * 30), [x, z] = plan(s, d); if (z < 14 && z > -36) continue; if (Math.abs(x) > 16) w.inst(c, 'stand:' + ((r() * 4) | 0), s, d, r() * 6, 1, 0.08); }
  if (s0 === LOYOLA.s0) { // benches and daisies along the stone path
    const at = (x, z) => { const p = new THREE.Object3D(); p.position.set(F.x + F.rx * x - F.fx * z, 0, F.z + F.rz * x - F.fz * z); return p.position; }, add = (n, x, z, ry, sc = 1) => w.instAt(c, n, at(x, z), F.h + Math.PI + ry, sc, 0.12);
    for (let z = 22; z < 112; z += 9) for (const q of [-1, 1]) { add('bench', TOWER + q * 5.4, z, q > 0 ? Math.PI : 0); add('flowerbed', TOWER + q * 6.6, z + 4.5, Math.PI / 2, 0.75); }
    for (let i = 0; i < 16; i++) add('stand:' + (i % 4), TOWER - 3.5 + r() * 7, 18 + r() * 90, r() * 6);
  }
}
