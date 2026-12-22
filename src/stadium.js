// The ballpark at the end of Toronto, inside the big turn: a round concrete bowl with a white sliding roof, a band of
// moving lights, giant screens and a tree-lined plaza. The road runs all the way round it.
import * as THREE from 'three';
import { LOOP, ROAD_HALF, toWorld, roadClear, rng } from './track.js';
import { getProto, LITE } from './instancer.js';
import { sidewalkTexture } from './textures.js';
import * as M from './models.js';

const C = toWorld(LOOP.mid, LOOP.r, {});       // centre of the turn
const N = 72, R = 80, WALL = 33;               // bays, radius of the bowl, height of the wall
const BED = LOOP.r - ROAD_HALF - 24;            // the ring of planted beds
const SIZE = innerHeight > innerWidth ? 1.1 : 0.84; // of the bowl on its plaza; bigger on an upright phone, which sees less to the side
const PI2 = Math.PI * 2;
export const facing = (s) => { const p = toWorld(s, 0, {}); return Math.atan2(p.x - C.x, p.z - C.z); }; // direction from the centre to the road at s
const canvas = (w, h, draw) => { const k = LITE ? 0.5 : 1, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); draw(g, w, h); return c; };
const texture = (c, color = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- pictures ----------
// four bays of wall: lit glass concourse at the foot, concrete with tall windows above
function wallPictures() {
  const W = 1024, H = 1024, r = rng(5), rooms = [];
  const base = canvas(W, H, (g) => {
    g.fillStyle = '#b3aa9c'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '70,62,52'},${r() * 0.07})`; g.fillRect(r() * W, r() * H, 2 + r() * 40, 1 + r() * 5); }
    for (let x = 0; x < W; x += 9) { g.fillStyle = 'rgba(60,54,46,.10)'; g.fillRect(x, 0, 2, 720); } // ribbed precast
    for (let i = 0; i < 60; i++) { const x = r() * W, l = 60 + r() * 240, q = g.createLinearGradient(0, 60, 0, 60 + l); q.addColorStop(0, 'rgba(60,52,44,.16)'); q.addColorStop(1, 'rgba(60,52,44,0)'); g.fillStyle = q; g.fillRect(x, 60, 5 + r() * 16, l); }
    for (const y of [0, 236, 470, 716]) { g.fillStyle = '#e4ded2'; g.fillRect(0, y, W, 20); g.fillStyle = 'rgba(30,26,22,.42)'; g.fillRect(0, y + 20, W, 9); }
    const pane = (x, y, w, h, lit) => {
      const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, '#8fb2c6'); q.addColorStop(0.5, '#3f6278'); q.addColorStop(1, '#22394a'); g.fillStyle = q; g.fillRect(x, y, w, h);
      if (lit) { g.fillStyle = 'rgba(255,205,128,.75)'; g.fillRect(x, y, w, h); rooms.push([x, y, w, h]); }
      g.strokeStyle = '#2b3036'; g.lineWidth = 5; g.strokeRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.55, y); g.lineTo(x + w * 0.9, y); g.lineTo(x + w * 0.35, y + h); g.fill();
    };
    for (let b = 0; b < 4; b++) {
      const x = b * 256 + 34; for (const y of [282, 516]) for (let i = 0; i < 3; i++) pane(x + i * 64, y, 56, 166, r() < 0.36);
      g.fillStyle = '#8f1d24'; g.fillRect(x - 20, 748, 228, 26); for (let i = 0; i < 4; i++) pane(x - 14 + i * 55, 782, 49, 224, true);
    }
    g.fillStyle = '#5b564e'; g.fillRect(0, 1008, W, 16);
  });
  const glow = canvas(W, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); for (const [x, y, w, h] of rooms) { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#ffd894'); q.addColorStop(1, '#a8672a'); g.fillStyle = q; g.fillRect(x + 3, y + 3, w - 6, h - 6); } });
  return [texture(base), texture(glow)];
}
// white roof membrane: steel seams with a soft shadow, a little weather
const roofPicture = () => texture(canvas(512, 512, (g, W) => {
  const r = rng(9); g.fillStyle = '#d6dbde'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,132,140'},${r() * 0.08})`; g.fillRect(r() * W, r() * W, 4 + r() * 60, 2 + r() * 9); }
  for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(92,106,116,.55)'; g.fillRect(i * 64, 0, 3, W); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(i * 64 + 3, 0, 3, W); }
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(92,106,116,.35)'; g.fillRect(0, i * 128, W, 3); }
}));
const ribbonPicture = () => texture(canvas(4096, 128, (g, W, H) => {
  g.fillStyle = '#0a2350'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; let x = 40; g.font = '800 92px "Arial Black", Arial, sans-serif';
  for (const [t, c] of [["LET'S GO, JAYBIRDS!", '#ffffff'], ['★', '#ffd23f'], ['TONIGHT 7:07-ISH', '#7fd0ff'], ['★', '#ff4152'], ['HOME OF THE 6IX', '#ffffff'], ['★', '#ffd23f'], ['SORRY, NO REFUNDS, EH', '#7fd0ff'], ['★', '#ff4152']]) { g.fillStyle = c; g.fillText(t, x, H / 2 + 6); x += g.measureText(t).width + 62; }
  g.globalCompositeOperation = 'multiply'; for (let i = 0; i < W; i += 6) { g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(i, 0, 2, H); } for (let i = 0; i < H; i += 6) { g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(0, i, W, 2); }
}));
const namePicture = () => texture(canvas(2048, 256, (g, W, H) => {
  g.fillStyle = '#0d2c63'; g.fillRect(0, 0, W, H); g.fillStyle = '#c8102e'; g.fillRect(0, H - 22, W, 22);
  g.font = '800 178px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('RODGERS CENTRE', W / 2, 122, W - 120);
}));

// ---------- shapes ----------
// a piece of a round wall between two rings (r0, y0) and (r1, y1), from angle a0 to a1; the picture runs u0..u1 around it
function ring(r0, y0, r1, y1, mat, { a0 = 0, a1 = PI2, n = N * 2, u0 = 0, u1 = N / 4, v0 = 0, v1 = 1 } = {}) {
  const pos = [], uv = [], nor = [], idx = [], L = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / L, ny = (r0 - r1) / L;
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = a0 + (a1 - a0) * k, x = Math.sin(a), z = Math.cos(a), u = u0 + (u1 - u0) * k;
    pos.push(x * r0, y0, z * r0, x * r1, y1, z * r1); nor.push(x * nr, ny, z * nr, x * nr, ny, z * nr); uv.push(u, v0, u, v1);
    if (i) { const q = (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  return mesh(pos, nor, uv, idx, mat);
}
function mesh(pos, nor, uv, idx, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// a barrel of roof from x0 to x1: half width w, height h above y
function barrel(x0, x1, w, h, y, mat, n = 40) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI, z = -Math.cos(a) * w, yy = y + Math.sin(a) * h, l = Math.hypot(Math.cos(a) / w, Math.sin(a) / h), nz = (-Math.cos(a) / w) / l, ny = (Math.sin(a) / h) / l;
    pos.push(x0, yy, z, x1, yy, z); nor.push(0, ny, nz, 0, ny, nz); uv.push(x0 / 36, (i / n) * 5, x1 / 36, (i / n) * 5);
    if (i) { const q = (i - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  return mesh(pos, nor, uv, idx, mat);
}
// the end of the roof: a quarter ball, `out` metres long, closing the barrel at x; dir -1 or 1
function cap(x, dir, out, w, h, y, mat, n = 32, m = 14) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI, b = (j / m) * Math.PI / 2, c = Math.cos(b); // b: 0 at the edge of the bowl, up to the crown
    pos.push(x + dir * Math.sin(a) * c * out, y + Math.sin(b) * h, -Math.cos(a) * c * w); uv.push((i / n) * 4, j / m * 2);
    if (i && j) { const q = (j - 1) * (n + 1) + i - 1, k = q + n + 1; if (dir > 0) idx.push(q, k, q + 1, q + 1, k, k + 1); else idx.push(q, q + 1, k, q + 1, k + 1, k); }
  }
  return mesh(pos, null, uv, idx, mat);
}
// the face where one roof panel slides over the next, and the steel arch along its edge
function lip(x, w0, h0, w1, h1, y, mat, n = 40) {
  const pos = [], idx = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; for (const [w, h] of [[w0, h0], [w1, h1]]) pos.push(x, y + Math.sin(a) * h, -Math.cos(a) * w); if (i) { const q = (i - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  return mesh(pos, null, new Array((n + 1) * 4).fill(0), idx, mat);
}
const arch = (x, w, h, y, r, mat) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return new THREE.Vector3(x, y + Math.sin(a) * h, -Math.cos(a) * w); })), 48, r, 6), mat);

export function* stadium() {
  const still = new THREE.Group(), ground = new THREE.Group(), g = new THREE.Group(), move = new THREE.Group(), lit = new THREE.Group();
  g.position.set(C.x, 0, C.z); lit.position.copy(g.position); ground.position.copy(g.position); g.scale.setScalar(SIZE); lit.scale.setScalar(SIZE); still.add(g, ground); move.add(lit);
  const [wm, wg] = wallPictures(); yield;
  const wall = new THREE.MeshStandardMaterial({ map: wm, emissiveMap: wg, emissive: '#ffffff', emissiveIntensity: 0.8, roughness: 0.78 });
  const roof = new THREE.MeshStandardMaterial({ map: roofPicture(), roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }); yield;
  const white = M.mat('#dfe3e4'), steel = M.mat('#aab3b9'), concrete = '#c9c2b6', dark = '#3a4046';
  const round = (o, a, r, y, dy = 0) => { o.position.set(Math.sin(a) * r, y, Math.cos(a) * r); o.rotation.y = a + dy; g.add(o); return o; };

  // bowl: wall, leaning crown, walkway round the top
  g.add(ring(R, 0, R, WALL, wall), ring(R, WALL - 7, R + 5, WALL - 4, M.mat(concrete)), ring(R + 5, WALL - 4, R + 5, WALL - 3.4, white), ring(R + 5, WALL + 0.6, R + 5, WALL + 1.6, white), ring(R + 5, WALL + 1.6, R - 12, WALL + 2, M.mat('#b9b6ae')));
  const fin = new THREE.Shape(); fin.moveTo(-1, 0); fin.lineTo(3.4, 0); fin.lineTo(2.2, 9); fin.lineTo(2.6, 20); fin.lineTo(5.2, WALL - 4); fin.lineTo(-1, WALL - 4); fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 1.1, bevelEnabled: false, steps: 1 }); finGeo.translate(0, 0, -0.55); finGeo.rotateY(-Math.PI / 2);
  for (let i = 0; i < N; i += 1) round(new THREE.Mesh(finGeo, M.mat(i % 6 ? '#b9b1a4' : '#a59d90')), (i / N) * PI2, R, 0);
  yield;
  // roof: two sliding barrels and two ends, each a step lower than the one that covers it
  const Y = WALL + 1.8;
  g.add(barrel(-34, 3, 73, 44, Y, roof), barrel(1, 36, 69.5, 40.5, Y, roof), cap(36, 1, 40, 66, 37.5, Y, roof), cap(-34, -1, 42, 69.5, 40.5, Y, roof));
  yield;
  for (const [x, w0, h0, w1, h1] of [[3, 73, 44, 69.5, 40.5], [36, 69.5, 40.5, 66, 37.5]]) g.add(lip(x, w1, h1, w0, h0, Y, new THREE.MeshLambertMaterial({ color: '#c5ccd1', side: THREE.DoubleSide })));
  g.add(lip(-34, 73, 44, 69.5, 40.5, Y, new THREE.MeshLambertMaterial({ color: '#c5ccd1', side: THREE.DoubleSide })));
  for (const [x, w, h] of [[-34, 73, 44], [3, 73, 44], [36, 69.5, 40.5], [-15.5, 73.2, 44.2], [19, 69.7, 40.7]]) g.add(arch(x, w, h, Y, 0.55, white));
  for (const z of [-73.5, 73.5]) M.box(g, 74, 1.6, 2.4, '#9aa3a9', 0, Y + 0.4, z);
  yield;
  // lights on the rim, flags, the name in five places so it is always in view
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI2, o = new THREE.Group(); M.box(o, 0.25, 6, 0.25, '#dfe3e6', 0, 3, 0); M.box(o, 3.4, 1.5, 0.4, dark, 0, 6.4, 0); for (const x of [-1.1, 0, 1.1]) M.box(o, 0.8, 1, 0.1, '#fff6d8', x, 6.4, 0.25, { material: M.mat('#fff6d8', { emissive: '#fff0c0', emissiveIntensity: 1 }) }); round(o, a, R + 3.8, WALL + 1.6); }
  const nameMat = new THREE.MeshStandardMaterial({ map: namePicture(), roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.55 }); nameMat.emissiveMap = nameMat.map;
  const views = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => facing(LOOP.in0 + (LOOP.in1 - LOOP.in0) * k));
  for (const a of views) { const w = 0.26; g.add(ring(R + 5.4, WALL + 2.4, R + 6.2, WALL + 9.4, nameMat, { a0: a - w, a1: a + w, n: 24, u0: 0, u1: 1 }), ring(R + 5.3, WALL + 2.2, R + 6, WALL + 9.6, new THREE.MeshLambertMaterial({ color: dark, side: THREE.BackSide }), { a0: a - w - 0.006, a1: a + w + 0.006, n: 24 })); }
  yield;
  // giant screens between the names
  const pics = new THREE.TextureLoader().load('assets/textures/billboards.jpg'); pics.colorSpace = THREE.SRGBColorSpace; pics.anisotropy = 8;
  const screen = new THREE.MeshBasicMaterial({ map: pics });
  for (const [i, k] of [0.02, 0.2, 0.4, 0.6, 0.8, 0.98].entries()) {
    const a = facing(LOOP.in0 + (LOOP.in1 - LOOP.in0) * k), o = new THREE.Group(), geo = new THREE.PlaneGeometry(26, 13), uv = geo.attributes.uv; for (let q = 0; q < 4; q++) uv.setXY(q, (uv.getX(q) + (i % 2)) / 2, (uv.getY(q) + 1) / 2);
    M.box(o, 27, 14, 1, '#14181c', 0, 0, 0.1); M.box(o, 27.8, 14.8, 1, '#8d969c', 0, 0, -0.5); const f = new THREE.Mesh(geo, screen); f.position.z = 0.75; o.add(f); for (const x of [-10, 10]) M.box(o, 1, 1.2, 6, '#8d969c', x, -4, -3); round(o, a, R + 7.4, 19);
  }
  // gates: glass porches with a red canopy, steps and queues of rails
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI2 + 0.13, o = new THREE.Group();
    M.box(o, 15, 0.7, 9, '#c8102e', 0, 6.4, 3); M.box(o, 15.4, 0.3, 9.4, '#f4f1ea', 0, 6.85, 3); for (const x of [-6.6, 6.6]) M.cyl(o, 0.28, 6.2, '#eceae4', x, 3.1, 6.6);
    M.sign(o, ['GATE ' + (i + 1)], '#c8102e', '#ffffff', 7, 0, 8, 7.3, 0, { w: 256, h: 64 }); for (let s = 0; s < 3; s++) M.box(o, 17 - s, 0.22, 11 - s * 1.2, '#d3cdc1', 0, 0.12 + s * 0.2, 3.4);
    for (let x = -5; x <= 5; x += 2.5) { M.box(o, 0.07, 1, 5, '#59636b', x, 1.1, 11); }
    round(o, a, R + 3, 0);
  }
  yield;
  // plaza: paving with rings of planted beds, open where the paths lead to the gates
  const pave = new THREE.MeshLambertMaterial({ map: sidewalkTexture('#a99d8c', 'slab') }), RIM = LOOP.r - ROAD_HALF - 6.8;
  { const pos = [], uv = [], nor = [], idx = [], n = 120; for (let i = 0; i <= n; i++) { const a = (i / n) * PI2, x = Math.sin(a), z = Math.cos(a); for (const q of [R * SIZE - 2, RIM]) { pos.push(x * q, 0.12, z * q); nor.push(0, 1, 0); uv.push((x * q) / 6, (z * q) / 6); } if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } ground.add(mesh(pos, nor, uv, idx, pave)); }
  const stone = M.mat('#8f8474'), lawn = M.mat('#3f7a30');
  for (const [r0, r1, n] of [[BED - 3, BED + 3, 30], [104, 109, 24]]) for (let i = 0; i < n; i++) { const a = (i / n) * PI2 + 0.05, s = 2.1 / n, q = { a0: a - s, a1: a + s, n: 8 }; ground.add(ring(r0, 0.7, r0, 0.12, stone, q), ring(r1, 0.7, r0, 0.7, lawn, q), ring(r1, 0.12, r1, 0.7, stone, q)); }
  // giant baseballs on plinths
  for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const a = facing(LOOP.in0 + (LOOP.in1 - LOOP.in0) * k) + 0.09, o = new THREE.Group(); M.cyl(o, 2.6, 1.6, '#8c8579', 0, 0.8, 0); M.cyl(o, 2.9, 0.3, '#a9a296', 0, 1.7, 0); M.sph(o, 2.4, '#efece4', 0, 4.1, 0);
    for (const s of [-1, 1]) { const seam = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.09, 6, 40), M.mat('#c8102e')); seam.position.set(s * 1.72, 4.1, 0); seam.rotation.y = Math.PI / 2; o.add(seam); }
    o.position.set(Math.sin(a) * 120, 0.1, Math.cos(a) * 120); o.rotation.y = a + 0.5; ground.add(o);
  }
  yield;
  // the moving band of light
  const band = ribbonPicture(); band.repeat.set(1, 1); const bm = new THREE.MeshBasicMaterial({ map: band }); bm.color.setScalar(1.25);
  lit.add(ring(R + 5.5, WALL - 3.4, R + 5.5, WALL + 0.6, bm, { n: 160, u0: 0, u1: 4 }));
  for (const o of lit.children) o.matrixAutoUpdate = true;
  return { still, move, update(t) { band.offset.x = (t * 0.02) % 1; screen.color.setScalar(1 + Math.sin(t * 2.2) * 0.05); } };
}

// a block of the road round the stadium: shops and towers on the outside, trees, flags and fans on the plaza side
export function loopBlock(w, c, s0, s1, r) {
  if (getProto('st_victorian')) w.streetFront(c, s0, s1, r, [-1]);
  const zone = 'toronto', K = ROAD_HALF;
  const plaza = (s) => s > LOOP.in0 + 12 && s < LOOP.in1 - 12;
  for (let s = s0 + 8; s < s1; s += 20) for (const side of [-1, 1]) { w.inst(c, 'lantern_maple', s, side * (K + 1), side > 0 ? Math.PI / 2 : -Math.PI / 2); w.inst(c, 'st_basket', s, side * (K + 1.25), 0, 1.1, 4.2); }
  for (let s = s0 + 5; s < s1; s += 11 + r() * 5) { w.inst(c, 'tree_summer', s, -(K + 3), r() * 6, 1.2 + r() * 0.4); w.inst(c, 'grate', s, -(K + 3), 0, 1, 0.14); }
  for (let s = s0 + 3 + r() * 6; s < s1; s += 9 + r() * 8) { const k = r(), n = k < 0.3 ? 'bench' : k < 0.5 ? 'hydrant' : k < 0.7 ? 'news:1' : 'recycle_bin'; w.inst(c, n, s, -(K + (k < 0.3 ? 5.4 : 1.3)), -Math.PI / 2, 1, 0.14); }
  if (s0 % 180 < 60) w.inst(c, 'shelter:' + zone, s0 + 26, -(K + 2.6), -Math.PI / 2, 1, 0.14);
  const inner = LOOP.r;
  for (let s = s0 + 4; s < s1; s += 8) {
    if (plaza(s)) { // low trees so the bowl stays in view, flags at the kerb
      const i = Math.round((s - s0) / 8);
      if (i % 3 === 1) w.inst(c, 'flag:canada', s, K + 3.4, r() * 0.4, 1.35, 0.14);
      if (i % 2 === 0) w.inst(c, 'st_basket', s, K + 6.5, 0, 1.6, 0.2);
      w.inst(c, 'flowerbed', s + r() * 3, inner - BED, r() * 6, 0.62, 0.6);
      if (i % 2) w.inst(c, 'tree_summer', s + r() * 3, inner - BED, r() * 6, 0.95 + r() * 0.25, 0.6);
      if (i % 2) w.inst(c, 'tree_summer', s + r() * 4, inner - 106.5, r() * 6, 1.1 + r() * 0.3, 0.6);
      for (let q = 0; q < 2; q++) w.inst(c, 'stand:' + ((r() * 4) | 0), s + r() * 6, K + 9 + r() * 10, r() * 6, 1, 0.14);
    } else { const d = K + 12 + r() * 26, p = toWorld(s, d); if (roadClear(p.x, p.z, s, 26)) w.inst(c, 'tree_summer', s, d, r() * 6, 1.3 + r() * 0.6); if (r() < 0.6) w.inst(c, 'flowerbed', s, K + 9, 0, 1); }
  }
  w.crowd(c, s0, r, 'summer', 14);
}
