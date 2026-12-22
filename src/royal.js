// Mount Royal: the road climbs through autumn woods, runs along the top past a stone lookout, and comes down again.
// The mountain is on the left; on the right the ground falls away and all of Montréal lies below, down to the river.
// Everything here is laid out from the road, so the ground always meets the asphalt.
import * as THREE from 'three';
import { HILL, ROAD_HALF, elev, frame, toWorld, roadClear, rng } from './track.js';
import { farCrown } from './assets.js';
import { getProto, LITE } from './instancer.js';
import * as M from './models.js';

const TOP = HILL.s0 + HILL.up + HILL.top / 2, K = ROAD_HALF, LOOK = 46; // middle of the lookout and half its length
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const bump = (s) => smooth((LOOK + 26 - Math.abs(s - TOP)) / 26);         // 1 along the lookout, 0 away from it
const edge = (s) => K + 3.2 + bump(s) * 13;                                // where the ground starts to fall on the right
const body = (s) => smooth((s - HILL.s0 + 10) / 330) * smooth((HILL.s1 + 10 - s) / 330); // the mountain along the road
// height of the ground at (s, d)
function ground(s, d) {
  const h = elev(s);
  if (d > 0) { const e = edge(s); return d < e ? h : h * (1 - smooth((d - e) / (95 + h * 0.6))); }
  const x = -d - K - 5; if (x < 0) return h;
  const b = body(s), rise = 46 * b * smooth(x / 170) + Math.sin(s * 0.021 + x * 0.03) * 5 * b * smooth(x / 60), end = smooth((x - 230) / 170);
  return (h + rise) * (1 - end);
}
const TINTS = ['#ffffff', '#ffe0a8', '#ffd0a0', '#ff9c80', '#fff0b0', '#e8e09a', '#ffc4a0'];

// a sheet of ground in road coordinates; ds is a list of side offsets, tint(s, d, height) gives its colour
function terrain(s0, s1, step, ds, tint, mat, y = 0) {
  const pos = [], col = [], uv = [], idx = [], n = Math.ceil((s1 - s0) / step), m = ds.length, c = new THREE.Color(), p = {};
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) {
    const s = s0 + ((s1 - s0) * i) / n, d = ds[j], h = ground(s, d); toWorld(s, d, p); pos.push(p.x, h + y, p.z); tint(c, s, d, h); col.push(c.r, c.g, c.b); uv.push(p.x / 14, p.z / 14);
    if (i && j) { const a = (i - 1) * m + j - 1, b = a + m; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// The plain is laid out on a street grid turned to face the lookout: x runs to the right along the view, z straight out.
const F = frame(TOP, {}), GRID = F.h + 0.35, ex = { x: Math.cos(GRID), z: -Math.sin(GRID) }, ez = { x: Math.sin(GRID), z: Math.cos(GRID) };
const at = (x, z) => ({ x: F.x + ex.x * x + ez.x * z, z: F.z + ex.z * x + ez.z * z }); // metres along the grid from the lookout
// which way is out? the right-hand side of the road at the lookout
const R0 = toWorld(TOP, 100, {}), OUT = { a: (R0.x - F.x) / 100, b: (R0.z - F.z) / 100 };
const plan = (across, out) => at(across * (ex.x * F.fx + ex.z * F.fz) + out * (ex.x * OUT.a + ex.z * OUT.b), across * (ez.x * F.fx + ez.z * F.fz) + out * (ez.x * OUT.a + ez.z * OUT.b)); // metres ahead along the road, metres out
// nearest part of the climb, so the city never stands on the slope
const _near = []; for (let s = HILL.s0; s < HILL.s1; s += 14) { const f = frame(s, {}); _near.push([f.x, f.z, 24 + (elev(s) > 1 ? 95 + elev(s) * 0.6 : 0)]); }
const onSlope = (x, z, m) => _near.some(([a, b, q]) => (a - x) ** 2 + (b - z) ** 2 < (q + m) ** 2);

export function* mountRoyal() {
  const still = new THREE.Group(), move = new THREE.Group(), r = rng(1642), c1 = new THREE.Color(), c2 = new THREE.Color();
  const litter = canvas(512, 512, (g, W) => { // grass with fallen leaves; mid grey-white overall, the ground's own colour comes from its corners
    g.fillStyle = '#c4c0a8'; g.fillRect(0, 0, W, W); const q = rng(3);
    for (let i = 0; i < 5200; i++) { g.fillStyle = ['#9aa06a', '#b7b388', '#8a8c5c', '#d8cfa6', '#a89a70'][(q() * 5) | 0]; g.fillRect(q() * W, q() * W, 1.5 + q() * 2, 4 + q() * 9); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = ['#ff9a3c', '#ffc860', '#e0602c', '#fff0a0', '#c9582a'][(q() * 5) | 0]; g.beginPath(); g.ellipse(q() * W, q() * W, 2 + q() * 4, 1.5 + q() * 2, q() * 3, 0, 7); g.fill(); } });
  const earth = new THREE.MeshLambertMaterial({ color: '#ffffff', map: litter, vertexColors: true, side: THREE.DoubleSide });
  const wood = (c, s, d, h) => { c.set('#6d5a2a').lerp(c2.set(r() < 0.5 ? '#93702a' : '#5b6a2c'), r() * 0.8); if (d > 0 && d < edge(s) + 1) c.set('#8a9450'); };
  const left = [-K - 0.6, -K - 5, -K - 9, -K - 16, -K - 26, -K - 40, -K - 58, -K - 80, -K - 108, -K - 140, -K - 175, -K - 215, -K - 260, -K - 310, -K - 360, -K - 410];
  still.add(terrain(HILL.s0 - 10, HILL.s1 + 10, 12, left, wood, earth, -0.1)); yield;
  const right = [K + 0.6, K + 3, K + 8, K + 17, K + 26, K + 38, K + 52, K + 68, K + 86, K + 106, K + 130, K + 156, K + 172]; // (the last ring lies just under the plain)
  still.add(terrain(HILL.s0 - 10, HILL.s1 + 10, 12, right, wood, earth, -0.12)); yield;

  // ---------- the lookout: paving, balustrade, a stone chalet across the road ----------
  const stone = '#b7ac98', pale = '#d6ccb8';
  const put = (o, s, d, y = 0, rot = 0) => { const p = toWorld(s, d, {}); o.position.set(p.x, ground(s, d) + y, p.z); o.rotation.y = p.h + rot; still.add(o); return o; };
  { const g = new THREE.Group(); // chalet: faces +z
    M.box(g, 40, 9, 14, stone, 0, 4.5, 0); M.box(g, 41.5, 0.8, 15.5, pale, 0, 9.2, 0); M.box(g, 41, 1, 15, '#8f8674', 0, 0.5, 0);
    for (let i = 0; i < 7; i++) { const x = -16.2 + i * 5.4; M.box(g, 3, 6, 0.3, '#ffd996', x, 4.2, 7, { material: M.mat('#ffd996', { emissive: '#ffbf66', emissiveIntensity: 0.6 }) }); M.cyl(g, 1.5, 0.32, '#ffd996', x, 7.2, 7, { rx: Math.PI / 2, material: M.mat('#ffd996', { emissive: '#ffbf66', emissiveIntensity: 0.6 }) }); for (const q of [-1.7, 1.7]) M.box(g, 0.5, 7, 0.6, pale, x + q, 4.2, 7.1); for (const y of [2.6, 4.2, 5.8]) M.box(g, 3, 0.14, 0.2, '#4a4136', x, y, 7.15); M.box(g, 0.14, 6, 0.2, '#4a4136', x, 4.2, 7.15); }
    const roof = new THREE.Shape(); roof.moveTo(-8.6, 0); roof.lineTo(8.6, 0); roof.lineTo(0, 7); roof.closePath(); const rg = new THREE.ExtrudeGeometry(roof, { depth: 43, bevelEnabled: false }); rg.translate(0, 0, -21.5); rg.rotateY(Math.PI / 2); const rm = new THREE.Mesh(rg, M.mat('#4f7a68')); rm.position.y = 9.6; g.add(rm);
    M.box(g, 3, 8, 3, stone, -15, 14, -2); M.box(g, 3, 8, 3, stone, 15, 14, -2); for (let i = 0; i < 4; i++) M.box(g, 44 - i * 0.8, 0.25, 5 - i * 1.1, pale, 0, 0.12 + i * 0.25, 9.6 - i * 0.5);
    put(g, TOP + 4, -K - 27, -1.2, Math.PI / 2); }
  yield;
  { const m = M.mat(pale), w = M.mat(stone); // balustrade that swings out round the terrace
    for (let s = TOP - LOOK - 24; s < TOP + LOOK + 24; s += 2.4) {
      const a = toWorld(s, edge(s) - 1.4, {}), b = toWorld(s + 2.4, edge(s + 2.4) - 1.4, {}), L = Math.hypot(a.x - b.x, a.z - b.z), y = elev(s + 1.2), g = new THREE.Group();
      M.box(g, 0.5, 0.26, L + 0.05, '', 0, 1.14, 0, { material: m }); M.box(g, 0.46, 0.24, L + 0.05, '', 0, 0.12, 0, { material: w }); for (const q of [-0.8, 0, 0.8]) M.cyl(g, 0.12, 0.86, '', 0, 0.66, q * (L / 2.4), { material: m }); if (Math.round((s - TOP) / 2.4) % 4 === 0) { M.box(g, 0.8, 1.5, 0.8, '', 0, 0.75, L / 2, { material: w }); M.box(g, 0.95, 0.16, 0.95, '', 0, 1.56, L / 2, { material: m }); }
      g.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2); g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); still.add(g);
    } }
  for (let s = TOP - LOOK; s <= TOP + LOOK; s += 15) { const g = new THREE.Group(); M.cyl(g, 0.09, 1.3, '#4a5157', 0, 0.65, 0); M.box(g, 0.5, 0.34, 0.62, '#39704f', 0, 1.45, 0); for (const x of [-0.14, 0.14]) M.cyl(g, 0.1, 0.3, '#22282c', x, 1.47, 0.42, { rx: Math.PI / 2 }); put(g, s + 3, edge(s + 3) - 2.6, 0.1, Math.PI / 2); }
  yield;

  // ---------- the cross on the summit ----------
  { const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: '#fff3cf' }), sd = -K - 150, s = TOP - 70; glow.userData.keep = true; glow.fog = false; const T = '#8f989e';
    for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) M.box(g, 0.4, 34, 0.4, T, x, 17, z); for (let y = 2; y < 34; y += 3) for (const z of [-1.2, 1.2]) for (const q of [-1, 1]) M.box(g, 4.3, 0.2, 0.2, T, 0, y, z, { rz: q * 0.75 });
    M.box(g, 13, 3, 2.6, T, 0, 24, 0); for (let y = 2; y <= 34; y += 1.6) for (const x of [-1.7, 1.7]) M.sph(g, 0.42, '', x, y, 1.6, { material: glow, ico: true }); for (let x = -6; x <= 6; x += 1.5) for (const y of [22.6, 25.4]) M.sph(g, 0.42, '', x, y, 1.6, { material: glow, ico: true });
    put(g, s, sd, 0, Math.PI / 2); }
  yield;

  // ---------- woods: one draw call of leafy crowns for everything beyond the first rows ----------
  if (farCrown) {
    const spots = [], n = LITE ? 700 : 1700; let guard = 0;
    while (spots.length < n && guard++ < n * 4) {
      const s = HILL.s0 + 20 + r() * (HILL.s1 - HILL.s0 - 40), isLeft = r() < 0.62, d = isLeft ? -K - 34 - r() ** 1.3 * 290 : edge(s) + 18 + r() ** 1.2 * 125, h = ground(s, d);
      if (isLeft ? h < 4 : elev(s) - h < 12 || h < 1) continue; if (isLeft && Math.abs(s - TOP - 4) < 30 && d > -K - 48) continue; if (isLeft && Math.hypot(s - TOP + 70, d + K + 150) < 16) continue;
      const q = toWorld(s, d, {}); spots.push([q.x, h - 1, q.z, 1.25 + r() * 0.8]); }
    yield;
    for (let i = 0; i < (LITE ? 260 : 700); i++) { const q = plan(-700 + r() * 2200, -700 + r() * 1650); if (!onSlope(q.x, q.z, 5) && roadClear(q.x, q.z, -1e9, 60)) spots.push([q.x, -1.2, q.z, 1 + r() * 0.5]); } // street trees and parks down in the city
    const im = new THREE.InstancedMesh(farCrown.geo, farCrown.mat, spots.length), m = new THREE.Matrix4(), e = new THREE.Euler(), qn = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    spots.forEach(([x, y, z, k], i) => { e.set(0, r() * 6.28, 0); im.setMatrixAt(i, m.compose(pv.set(x, y, z), qn.setFromEuler(e), sv.set(k, k * (0.85 + r() * 0.35), k))); im.setColorAt(i, c1.set(TINTS[(r() * TINTS.length) | 0]).multiplyScalar(0.75 + r() * 0.35)); });
    im.computeBoundingSphere(); move.add(im); }
  yield;

  // ---------- the city below ----------
  const streets = canvas(512, 512, (g, W) => { // two blocks by two: lawns and yards, grey streets with lane marks
    g.fillStyle = '#8d8778'; g.fillRect(0, 0, W, W); for (let i = 0; i < 500; i++) { g.fillStyle = ['#7f7a6c', '#9a9484', '#7b7a50', '#a35f2c', '#8a8a5a'][(r() * 5) | 0]; g.fillRect(r() * W, r() * W, 6 + r() * 30, 6 + r() * 26); }
    for (const p of [0, 256]) { g.fillStyle = '#b8b2a6'; g.fillRect(p, 0, 52, W); g.fillRect(0, p, W, 52); } for (const p of [6, 262]) { g.fillStyle = '#5c5f63'; g.fillRect(p, 0, 40, W); g.fillRect(0, p, W, 40); } g.fillStyle = '#d9c25a'; for (const p of [25, 281]) for (let i = 0; i < W; i += 24) { g.fillRect(p, i, 2, 13); g.fillRect(i, p, 13, 2); }
  });
  const flat = new THREE.MeshLambertMaterial({ map: streets, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 }), CELL = 76; // one block and its street
  const slab = (a0, a1, o0, o1, mat, y, tile) => { const pts = [[a0, o0], [a1, o0], [a1, o1], [a0, o1]].map(([a, o]) => plan(a, o)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, y, p.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([a0 / tile, o0 / tile, a1 / tile, o0 / tile, a1 / tile, o1 / tile, a0 / tile, o1 / tile], 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); { const [p, q, w] = pts, up = (q.z - p.z) * (w.x - p.x) - (q.x - p.x) * (w.z - p.z) > 0; g.setIndex(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); } const m = new THREE.Mesh(g, mat); return m; };
  still.add(slab(-1650, 1650, -900, 1020, flat, -0.25, CELL * 2)); yield;
  // the St. Lawrence, with an island and the green steel bridge
  const RIV = 1010; const water = new THREE.MeshStandardMaterial({ map: canvas(256, 256, (g) => { g.fillStyle = '#3f6f8a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '190,220,232' : '30,62,84'},${r() * 0.22})`; g.fillRect(r() * 256, r() * 256, 20 + r() * 70, 1 + r() * 2.4); } }), roughness: 0.22, metalness: 0.1 });
  still.add(slab(-1500, 1500, RIV, RIV + 330, water, 0.3, 120), slab(-1500, 1500, RIV + 330, RIV + 700, new THREE.MeshLambertMaterial({ color: '#8a7a44' }), 0.4, 100));
  const box = (a, o, y, w, h, d, color, ry = 0) => { const p = plan(a, o), m = M.box(still, w, h, d, color, p.x, y, p.z); m.rotation.y = F.h + ry; return m; }; // w across the view, d along the road's heading
  { const A = 330, steel = '#5f8f7c', bar = (o0, y0, o1, y1, da, w) => { const p = plan(A + da, o0), q = plan(A + da, o1), L = Math.hypot(p.x - q.x, p.z - q.z, y0 - y1), m = M.box(still, w, w, L, steel, (p.x + q.x) / 2, (y0 + y1) / 2, (p.z + q.z) / 2); m.lookAt(q.x, y1, q.z); };
    const top = (k) => 34 + 40 * (Math.exp(-(((k - 0.32) / 0.09) ** 2)) + Math.exp(-(((k - 0.68) / 0.09) ** 2))), O0 = RIV - 60, O1 = RIV + 400, n = 34;
    for (const da of [-8, 8]) for (let i = 0; i < n; i++) { const k0 = i / n, k1 = (i + 1) / n, o0 = O0 + (O1 - O0) * k0, o1 = O0 + (O1 - O0) * k1; bar(o0, 26, o1, 26, da, 2); bar(o0, top(k0), o1, top(k1), da, 1.6); bar(o0, i % 2 ? 26 : top(k0), o1, i % 2 ? top(k1) : 26, da, 0.9); }
    for (const k of [0, 0.32, 0.5, 0.68, 1]) box(A, O0 + (O1 - O0) * k, 12, 7, 26, 20, '#a39c8e'); }
  yield;
  // Olympic stadium with its leaning tower, and a white dome out on the island
  { const g = M.olympicTower(), p = plan(620, 640); g.position.set(p.x, 0, p.z); g.rotation.y = F.h + 1.2; still.add(g); const q = plan(120, RIV + 150), b = new THREE.Mesh(new THREE.IcosahedronGeometry(34, 2), new THREE.MeshLambertMaterial({ color: '#cfd8dc', flatShading: true })); b.position.set(q.x, 16, q.z); still.add(b); const w = plan(-150, RIV - 46), wheel = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(24, 0.7, 6, 40), M.mat('#f2f4f5')); wheel.add(ring); for (let i = 0; i < 8; i++) M.box(wheel, 0.4, 48, 0.4, '#dfe4e7', 0, 0, 0, { rz: (i / 8) * Math.PI }); for (let i = 0; i < 16; i++) M.box(wheel, 2, 2.2, 2, '#c8102e', Math.cos(i * 0.3927) * 24, Math.sin(i * 0.3927) * 24, 0); wheel.position.set(w.x, 27, w.z); wheel.rotation.y = F.h + Math.PI / 2; still.add(wheel); }
  // far shore: low hills in the haze
  for (let i = 0; i < 12; i++) { const p = plan(-1300 + i * 240 + r() * 90, RIV + 560 + r() * 180), m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), M.mat(['#7d7f5e', '#8a7d58', '#74806a'][i % 3])); m.scale.set(170 + r() * 90, 42 + r() * 62, 120 + r() * 60); m.position.set(p.x, 0, p.z); still.add(m); }
  yield;
  // buildings: the skyscrapers of downtown right below the lookout, brick rows and small towers all round
  const boxes = [], hues = ['#a8624a', '#b9826a', '#c9b79a', '#8f8478', '#d5cdbd', '#7d8a92', '#a9b8bf', '#c4a27c'], N = LITE ? 1300 : 2800; let seen = 0;
  for (let i = -15; i <= 20; i++) for (let j = i < 3 ? 1 : -11; j <= 12; j++) {
    const a = i * CELL + CELL * 0.58, o = j * CELL + CELL * 0.58, centre = Math.exp(-((a - 20) ** 2 / 210 ** 2 + (o - 420) ** 2 / 170 ** 2)); if (++seen % 40 === 0) yield;
    if (o > RIV - 70) continue; const parts = centre > 0.35 ? 2 : LITE ? 3 : 4;
    for (let k = 0; k < parts && boxes.length < N; k++) {
      const x = a + (parts === 2 ? (k - 0.5) * 29 : ((k % 2) - 0.5) * 29), z = o + (parts === 2 ? 0 : ((k >> 1) - 0.5) * 29), p = plan(x, z); if (r() < 0.1 || onSlope(p.x, p.z, 14)) continue;
      const tall = r() < 0.25 + centre, h = centre > 0.12 && tall ? 26 + centre * (52 + r() * 92) : 7 + r() * 12 + (r() < 0.07 ? 28 : 0), wd = parts === 2 ? 22 + r() * 5 : 19 + r() * 8, dp = parts === 2 ? 28 + r() * 22 : 18 + r() * 8;
      if (!roadClear(p.x, p.z, -1e9, K + 32 + h * 0.18)) continue; boxes.push([p, wd, h, dp, hues[(centre > 0.12 && tall ? 4 + r() * 4 : r() * 5) | 0]]);
      if (h > 70 && r() < 0.7) boxes.push([p, wd * 0.6, h + 9 + r() * 14, dp * 0.6, hues[(4 + r() * 4) | 0]]);
    }
  }
  yield;
  { const src = getProto('tower').levels[0].parts[0], im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), src.mat, boxes.length), m = new THREE.Matrix4(), qn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, F.h, 0)), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    boxes.forEach(([p, w, h, d, c], i) => { im.setMatrixAt(i, m.compose(pv.set(p.x, h / 2, p.z), qn, sv.set(w, h, d))); im.setColorAt(i, c1.set(c)); }); im.computeBoundingSphere(); move.add(im); }
  return { still, move, update() {} };
}

// a block of the mountain road: kerbside paths, walls, lamps, the nearest rows of trees, and people at the lookout
export function hillBlock(w, c, s0, s1, r) {
  const g = c.g, stone = w.getMat('hillwall', () => { const t = new THREE.TextureLoader().load('assets/textures/stone_brick_wall_001_diff_512.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); });
  const path = w.getMat('hillpath', () => { const t = new THREE.TextureLoader().load('assets/textures/square_concrete_pavers_diff_512.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t }); });
  g.add(w.ribbon(s0, s1, -K - 4.6, -K - 0.6, 0.12, path, 6, false, 4), w.ribbon(s0, s1, K + 0.6, K + 3.4, 0.12, path, 6, false, 4));
  const terrace = Math.max(s0, TOP - LOOK - 26), tEnd = Math.min(s1, TOP + LOOK + 26);
  if (tEnd > terrace) for (let s = terrace; s < tEnd; s += 4) { const e = Math.min(edge(s), edge(s + 4)) - 0.8; if (e > K + 3.6) g.add(w.ribbon(s, Math.min(tEnd, s + 4), K + 3.3, e, 0.12, path, 6, false, 4)); }
  // a low stone wall on the drop side, except where the terrace opens
  for (let s = s0; s < s1; s += 4) { const e = Math.min(s1, s + 4); if (s + 4 > TOP - LOOK - 24 && s < TOP + LOOK + 24) continue; g.add(w.wallStrip(s, e, K + 3.4, 0, 0.95, stone), w.wallStrip(s, e, K + 3.9, -1, 0.95, stone), w.ribbon(s, e, K + 3.35, K + 3.95, 0.96, path, 1)); }
  for (let s = s0 + 10; s < s1; s += 20) { w.inst(c, 'lantern_maple', s, -K - 1, -Math.PI / 2); w.inst(c, 'st_basket', s, -K - 1.25, 0, 1.1, 4.2); if (Math.abs(s - TOP) < LOOK + 12) w.inst(c, 'flag:' + (Math.round(s / 20) % 2 ? 'quebec' : 'canada'), s, edge(s) - 2, 0, 1.2, 0.1); }
  for (let s = s0 + r() * 3; s < s1; s += 3.4 + r() * 2.4) { // near trees: always on the left, on the right only where they stay below the view
    for (const [a, b] of [[7, 6], [16, 12]]) { const d = -K - a - r() * b; if (Math.abs(s - TOP - 4) < 29) continue; w.inst(c, 'tree_fall', s, d, r() * 6, 1.25 + r() * 0.75, ground(s, d) - elev(s) - 0.3); }
    const d = edge(s) + 14 + r() * 40, drop = elev(s) - ground(s, d); if (drop > 11) w.inst(c, 'tree_fall', s, d, r() * 6, 1.2 + r() * 0.6, -drop - 0.4);
  }
  for (let s = s0; s < s1; s += 1.6) if (Math.abs(s - TOP) < LOOK + 6 && r() < 0.62) w.inst(c, 'stand:' + ((r() * 4) | 0), s, edge(s) - 2.6 - r() * (r() < 0.3 ? 8 : 1), Math.PI / 2 + (r() - 0.5) * 0.9, 1, 0.12);
  for (let s = s0 + 7; s < s1; s += 14) if (Math.abs(s - TOP) < LOOK) w.inst(c, 'bench', s, edge(s) - 7, -Math.PI / 2, 1, 0.12);
  w.crowd(c, s0, r, 'fall', Math.abs((s0 + s1) / 2 - TOP) < 90 ? 10 : 4, K + 2, 0.8);
}
