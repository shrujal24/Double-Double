// Niagara Falls, laid out along the Parkway in road coordinates (s = metres along, d = metres sideways):
//   left:  the river gorge with the American Falls and Rainbow Bridge opposite, then the Horseshoe Falls curling
//          round in front of you, then a green bank with the flower clock
//   right: Clifton Hill, a run of tourist attractions
import * as THREE from 'three';
import { night } from './night.js';
import { ZONES, ROAD_HALF, toWorld, rng } from './track.js';
import { dotTexture, riverTexture } from './textures.js';
import { LITE } from './instancer.js';
import * as M from './models.js';

const Z0 = ZONES.find((z) => z.id === 'niagara').start;
export const RIVER_Y = -16;           // the river, below the road
const TOP = 21, FAR = -185;           // height of the far bank and of the brink, and how far across it is
const NEAR = -ROAD_HALF - 8;          // edge of the promenade
const US = [300, 500], VEIL = [520, 545], BRINK = 700; // American Falls, Bridal Veil, start of the Horseshoe
const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const _p = {};
const at = (s, d) => { toWorld(Z0 + s, d, _p); return _p; };

const picture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------- pictures ----------
const rockPicture = () => picture(512, 512, (g, w, h) => { // layers of shale and limestone with moss on the ledges
  const r = rng(12); let y = 0;
  while (y < h) {
    const t = 14 + r() * 46, k = 92 + r() * 52; g.fillStyle = `rgb(${k + 20},${k + 9},${k - 8})`; g.fillRect(0, y, w, t);
    for (let x = -20; x < w;) { const b = 24 + r() * 70; g.fillStyle = `rgba(${r() < 0.5 ? '255,244,220' : '30,24,18'},${r() * 0.2})`; g.fillRect(x, y, b, t); g.fillStyle = 'rgba(28,22,18,.4)'; g.fillRect(x + b, y + r() * 5, 2, t); x += b; }
    g.fillStyle = 'rgba(255,248,226,.3)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(22,18,14,.5)'; g.fillRect(0, y + t - 4, w, 4);
    if (r() < 0.6) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${70 + r() * 40},${112 + r() * 45},50,.6)`; g.beginPath(); g.ellipse(r() * w, y + 2, 6 + r() * 18, 3 + r() * 5, 0, 0, 7); g.fill(); }
    y += t;
  }
});
const waterPicture = () => picture(512, 512, (g, w, h) => { // long soft streaks, tiling both ways
  const r = rng(31); g.fillStyle = '#dcf0f4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 620; i++) {
    const x = r() * w, y = r() * h, l = 110 + r() * 260, t = 1.5 + r() * 7, a = 0.1 + r() * 0.28;
    g.strokeStyle = r() < 0.62 ? `rgba(255,255,255,${a * 1.7})` : `rgba(66,150,160,${a})`; g.lineWidth = t; g.lineCap = 'round';
    for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x, y + oy); g.quadraticCurveTo(x + (r() - 0.5) * 9, y + oy + l / 2, x + (r() - 0.5) * 5, y + oy + l); g.stroke(); }
  }
});

// ---------- shapes built along the road ----------
// a sheet of points: rows along, cols across; fn(i, j) gives [s, d, y, u, v, r, g, b]
function sheet(rows, cols, fn, mat) {
  const pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const [s, d, y, u, v, r = 1, g = 1, b = 1] = fn(i, j), p = at(s, d); pos.push(p.x, y, p.z); uv.push(u, v); col.push(r, g, b);
    if (i && j) { const a = (i - 1) * (cols + 1) + j - 1, c = a + cols + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
}
// a cliff or curtain that follows a list of [s, d] points from y0 to y1
function drape(points, y0, y1, mat, { bulge = 0, rows = 6, scale = 26, tint } = {}) {
  let len = 0; const run = points.map((p, i) => { if (i) len += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]); return len; });
  const r = rng(points.length + 3), jag = points.map(() => Array.from({ length: rows + 1 }, () => (r() - 0.5) * bulge));
  return sheet(points.length - 1, rows, (i, j) => { const v = j / rows, c = tint ? tint(v) : [1, 1, 1]; return [points[i][0] + jag[i][j], points[i][1] + jag[i][j] * 0.8, y0 + (y1 - y0) * v, run[i] / scale, ((y1 - y0) * v) / scale, ...c]; }, mat);
}
const line = (a, b, d, step = 9) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => [a + ((b - a) * i) / n, d]); };
// the horseshoe: from the near bank, round the bowl, to the far bank
const SHOE = Array.from({ length: 37 }, (_, i) => { const a = (i / 36) * Math.PI; return [BRINK + 118 * Math.sin(a) ** 0.8, -126 + 59 * Math.cos(a)]; });

// ---------- mist: one draw call of soft puffs that rise and fade ----------
function mist(spots) {
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const a = [], b = [], r = rng(8); for (const [s, d, size, rise] of spots) { const p = at(s, d); a.push(p.x, RIVER_Y, p.z, r()); b.push(size, rise, 0.05 + r() * 0.07); }
  geo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); geo.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(b), 3)); geo.instanceCount = spots.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: dotTexture() }, t: { value: 0 } },
    vertexShader: `attribute vec4 aSpot; attribute vec3 aPuff; uniform float t; varying vec2 vUv; varying float vA;
      void main(){ float k = fract(t * aPuff.z + aSpot.w); vUv = uv; vA = smoothstep(0., .18, k) * (1. - k);
        vec4 mv = viewMatrix * vec4(aSpot.x + sin(k * 5. + aSpot.w * 40.) * 5., aSpot.y + 2. + k * aPuff.y, aSpot.z, 1.);
        mv.xy += position.xy * aPuff.x * (.55 + k * .9); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA;
      void main(){ gl_FragColor = vec4(1., 1., 1., texture2D(map, vUv).a * vA * .42);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 3; return m;
}

function tourBoat(name, hull, poncho) {
  const g = new THREE.Group(), r = rng(name.length);
  M.box(g, 7, 2.4, 22, hull, 0, 1.2, 0); M.box(g, 5, 2, 4, hull, 0, 1.3, 12); M.box(g, 7.2, 0.4, 22.4, '#ffffff', 0, 2.5, 0);
  M.box(g, 6, 2.6, 14, '#f4f4f0', 0, 4, -1); M.box(g, 6.1, 1.1, 12, '#25323c', 0, 4.3, -1); M.box(g, 6.8, 0.4, 16, hull, 0, 5.5, -1); M.box(g, 3.4, 2, 3, '#f4f4f0', 0, 6.6, 5); M.box(g, 3.5, 0.9, 3.1, '#25323c', 0, 6.9, 5);
  for (let i = 0; i < 44; i++) { const x = (r() - 0.5) * 5.8, z = -8 + r() * 12; M.cone(g, 0.42, 1.5, poncho, x, 6.4, z); M.sph(g, 0.24, '#d9a066', x, 7.2, z); }
  for (const s of [-1, 1]) M.sign(g, [name], hull, '#ffffff', 11, s * 3.56, 1.3, 0, (s * Math.PI) / 2);
  return g;
}

function flowerClock() { // the big floral clock, tipped towards the road
  const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshLambertMaterial({ map: picture(1024, 1024, (q, w) => {
    const r = rng(4), o = w / 2, dots = (r0, r1, n, cols, z = 9) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = r0 + r() * (r1 - r0); q.fillStyle = cols[(r() * cols.length) | 0]; q.beginPath(); q.arc(o + Math.cos(a) * d, o + Math.sin(a) * d, z * (0.6 + r() * 0.8), 0, 7); q.fill(); } };
    q.fillStyle = '#3f7a31'; q.fillRect(0, 0, w, w); dots(430, 505, 1500, ['#e8203a', '#ff5a6e', '#c8102e']); dots(330, 425, 1300, ['#ffd23f', '#ffe98a', '#f7b500']); dots(0, 325, 2600, ['#f7f3ea', '#ffffff', '#e8ddf0'], 8); dots(0, 60, 300, ['#c8102e', '#e8203a']);
    q.fillStyle = '#23421c'; q.font = '700 88px Georgia, serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { const a = (i / 12) * 6.283 - 1.571; q.fillText(t, o + Math.cos(a) * 262, o + Math.sin(a) * 262); });
  }) })); c.position.z = 0.3; g.add(c);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.45, 8, 48), M.mat('#d8d2c4')); g.add(ring);
  for (const [l, w, a] of [[4.2, 0.7, -0.96], [6.2, 0.45, 0.9]]) { const h = new THREE.Group(); M.box(h, w, l, 0.2, '#1c1c1c', 0, l / 2 - 0.6, 0.6); h.rotation.z = a; g.add(h); }
  return g;
}

// height of the green bank on the left past the Horseshoe, s metres into the zone
const hill = (s, d) => TOP * smooth((s - (BRINK - 26)) / 60) * (1 - smooth((s - 990) / 95)) * smooth((NEAR - 1 - d) / 42);
export const bankHeight = (s, d) => hill(s - Z0, d);
export const BANK = [Z0 + BRINK - 8, Z0 + 1070], CLOCK_S = Z0 + 850;

// ---------- the gorge and both falls (built straight in world coordinates) ----------
export function* niagaraGorge() { // built in steps, so it never holds up a frame
  const g = new THREE.Group(), r = rng(77);
  const rockTex = rockPicture(); yield; const wt = waterPicture(), wt2 = wt.clone(); wt2.needsUpdate = true; yield;
  const rock = new THREE.MeshLambertMaterial({ map: rockTex, vertexColors: true, side: THREE.DoubleSide }), grass = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
  const water = new THREE.MeshBasicMaterial({ map: wt, vertexColors: true, side: THREE.DoubleSide }), spray = new THREE.MeshBasicMaterial({ map: wt2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  night.dim('falls', water, '#4f74b4'); night.dim('spray', spray, '#4f74b4'); // floodlit after dark
  for (const m of [rock, grass, water, spray]) m.fog = false; // still crisp from the far end of the Parkway
  const damp = (v) => { const k = 0.62 + v * 0.5; return [k, k, k]; }, green = (v) => { const k = clamp((v - 0.45) / 0.5); return [0.74 - k * 0.56, 0.86 - k * 0.3, 0.92 - k * 0.34]; }, white = (v) => { const k = clamp((v - 0.7) / 0.3); return [0.72 - k * 0.3, 0.84 - k * 0.16, 0.92 - k * 0.1]; };
  const end = (s) => smooth(s / 50) * (1 - smooth((s - 990) / 100)); // both ends of the bank run down to the highway

  // far bank: cliff, plateau and rolling trees
  for (const [a, b] of [[0, US[0]], [US[1], VEIL[0]], [VEIL[1], BRINK + 6]]) g.add(drape(line(a, b, FAR), RIVER_Y - 1, TOP, rock, { bulge: 5, tint: damp }));
  g.add(sheet(56, 7, (i, j) => { const s = -20 + i * 20, d = FAR + 3 - j * 48, k = (0.8 + r() * 0.25), h = end(s) * (TOP + (j > 1 ? Math.sin(s * 0.02 + j) * 3 + j * 2.4 : 0)); return [s, d, h - 0.3, 0, 0, 0.045 * k, 0.125 * k, 0.02 * k]; }, grass));
  yield;
  // American Falls and Bridal Veil, tumbling onto a pile of boulders
  for (const [a, b] of [US, VEIL]) {
    const pts = line(a, b, FAR + 2, 7).map(([s, d], i) => [s, d + Math.sin(i * 1.3) * 2.2]);
    g.add(drape(pts, RIVER_Y, TOP + 0.3, water, { tint: white, scale: 30 }), drape(pts.map(([s, d]) => [s, d + 1.6]), RIVER_Y, TOP - 3, spray, { bulge: 1.5, scale: 21 }));
    for (let s = a; s < b; s += 4.5) { const p = at(s, FAR + 6 + r() * 9), m = new THREE.Mesh(M.GEO.ICO, M.mat(['#7d7468', '#8f8578', '#6b6358'][(r() * 3) | 0])); const q = 3 + r() * 5; m.scale.set(q * 1.3, q, q); m.position.set(p.x, RIVER_Y + r() * 3, p.z); m.rotation.set(r() * 3, r() * 3, 0); g.add(m); }
  }
  yield;
  // Horseshoe Falls: deep green at the brink, white by the time it lands
  g.add(drape(SHOE, RIVER_Y, TOP + 0.4, water, { tint: green, rows: 12, scale: 30 }));
  const inner = SHOE.map(([s, d]) => [s - 3, -126 + (d + 126) * 0.965]); g.add(drape(inner, RIVER_Y, TOP - 5, spray, { rows: 6, bulge: 2, scale: 21 }));
  const upT = riverTexture('#2f9aa0', 'rgba(255,255,255,0.6)'); upT.repeat.set(1, 1);
  const up = new THREE.MeshBasicMaterial({ map: upT, vertexColors: true, side: THREE.DoubleSide, fog: false });
  night.dim('upper', up, '#131b30');
  g.add(sheet(36, 3, (i, j) => { const [s, d] = SHOE[i], k = 1 + j * 0.5; return [BRINK + (s - BRINK) * k + j * 12, -126 + (d + 126) * Math.min(1, k), TOP + 0.4 + (j ? 0.25 : 0), i / 3, j, 1, 1, 1]; }, up));

  yield;
  // near bank: a rocky point, then a green slope with trees that hides the drop
  g.add(sheet(44, 12, (i, j) => { const s = BRINK - 26 + i * 9.5, d = NEAR - j * 4, k = 0.85 + r() * 0.3; return [s, d, hill(s, d) - 0.05, 0, 0, 0.05 * k, 0.135 * k, 0.022 * k]; }, grass));
  g.add(sheet(24, 8, (i, j) => { const s = BRINK + 125 + i * 11.2, d = NEAR - 48 - j * 15; return [s, d, end(s) * TOP - 0.1, 0, 0, 0.05, 0.13, 0.02]; }, grass));
  g.add(sheet(6, 10, (i, j) => { const v = i / 6, d = NEAR - j * 4.8; return [BRINK - 26 + (r() - 0.5) * 3, d, RIVER_Y - 1 + (hill(BRINK - 26, d) - RIVER_Y + 1) * v, d / 26, v, 0.6 + v * 0.45, 0.6 + v * 0.45, 0.6 + v * 0.45]; }, rock));
  g.add(sheet(8, 6, (i, j) => { const s = BRINK - 26 + i * 4.2, v = j / 6; return [s, -67, RIVER_Y + (hill(s, -67) - RIVER_Y) * v, s / 26, v * 1.4, 0.6 + v * 0.45, 0.6 + v * 0.45, 0.6 + v * 0.45]; }, rock));

  const put = (o, s, d, y, rot = 0, k = 1) => { const p = at(s, d); o.position.set(p.x, y, p.z); o.rotation.y = p.h + rot; o.scale.multiplyScalar(k); g.add(o); return o; };
  yield; { const c = flowerClock(); c.rotation.order = 'YXZ'; put(c, 850, NEAR - 9, 9.3, -Math.PI / 2 - 0.62); c.rotation.x = -0.3; }
  yield;
  // Rainbow Bridge: a steel arch from a stone tower on this side to the far bank
  { const S = 110, D0 = NEAR - 10, n = 26, steel = '#3f7f6a', bar = (d0, y0, d1, y1, ds, w) => { const a = { ...at(S + ds, d0) }, b = at(S + ds, d1), L = Math.hypot(a.x - b.x, a.z - b.z, y0 - y1), m = M.box(g, w, w, L, steel, (a.x + b.x) / 2, (y0 + y1) / 2, (a.z + b.z) / 2); m.lookAt(b.x, y1, b.z); };
    const arch = (k) => RIVER_Y + 3 + (TOP - 5 - RIVER_Y) * 4 * k * (1 - k);
    for (const ds of [-4, 4]) for (let i = 0; i < n; i++) { const k0 = i / n, k1 = (i + 1) / n, d0 = D0 + (FAR - D0) * k0, d1 = D0 + (FAR - D0) * k1; bar(d0, arch(k0), d1, arch(k1), ds, 1.3); if (i) bar(d0, arch(k0), d0 - 0.01, TOP - 0.6, ds, 0.45); bar(d0, TOP + 1.1, d1, TOP + 1.1, ds * 1.25, 0.25); }
    const deck = new THREE.Group(); M.box(deck, 11, 1.2, D0 - FAR + 4, '#d8d2c4', 0, 0, 0); put(deck, S, (D0 + FAR) / 2, TOP, Math.PI / 2);
    const tower = new THREE.Group(); M.box(tower, 15, TOP - RIVER_Y + 9, 9, '#cfc4ae', 0, (TOP + RIVER_Y + 9) / 2, 0); M.box(tower, 16, 1.6, 10, '#e6dcc8', 0, TOP + 9, 0); M.box(tower, 16, 1, 10, '#e6dcc8', 0, 0.8, 0); for (const x of [-4.6, 0, 4.6]) for (let y = 3; y < TOP + 6; y += 5) M.box(tower, 2.2, 3.2, 0.2, '#33434f', x, y + 1, 4.55); M.sign(tower, ['RAINBOW BRIDGE'], '#1b6e3a', '#ffffff', 13, 0, TOP + 4.2, 4.7); put(tower, S, D0 + 2, 0, -Math.PI / 2); }
  yield;
  // hotels and a lookout tower on the American side
  { const win = (wall, glass) => { const t = picture(128, 128, (q) => { q.fillStyle = wall; q.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { q.fillStyle = r() < 0.25 ? '#ffe2a0' : glass; q.fillRect(x * 32 + 6, y * 32 + 7, 20, 18); } }); return t; }, looks = [['#e9dfcd', '#4f6c80'], ['#c9d6dd', '#35546a'], ['#d8b08a', '#3b4d5a']];
    const mats = looks.map(([a, b]) => new THREE.MeshLambertMaterial({ map: win(a, b) }));
    for (const [s, d, w, h, k] of [[30, -250, 34, 58, 0], [85, -300, 40, 92, 1], [165, -240, 30, 46, 2], [215, -290, 36, 76, 0], [275, -260, 28, 60, 1], [560, -300, 34, 54, 2], [620, -260, 30, 72, 0], [670, -330, 44, 98, 1]]) {
      const geo = new THREE.BoxGeometry(w, h, 22), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 14, uv.getY(i) * h / 14);
      const o = new THREE.Group(), m = new THREE.Mesh(geo, mats[k]); m.position.y = h / 2; o.add(m); M.box(o, w + 1.5, 1.6, 23.5, '#e8e2d6', 0, h, 0); M.box(o, w * 0.4, 5, 10, '#9aa4aa', 0, h + 3, 0); put(o, s, d, TOP - 1, Math.PI / 2); }
    const t = new THREE.Group(); M.box(t, 6, TOP - RIVER_Y + 26, 6, '#8fb3bd', 0, (TOP + RIVER_Y + 26) / 2, 0); M.box(t, 9, 5, 26, '#cfdde2', 0, TOP + 14, 6); M.box(t, 9.2, 2.4, 26.2, '#35546a', 0, TOP + 14.4, 6); put(t, 262, FAR + 10, 0, Math.PI / 2); }
  yield;
  // trees on the far rim
  const wood = [new THREE.MeshLambertMaterial({ color: '#2f6b2b' }), new THREE.MeshLambertMaterial({ color: '#3f8434' }), new THREE.MeshLambertMaterial({ color: '#245a31' })];
  const bush = (s, d, y, k) => { const p = at(s, d), m = wood[(r() * 3) | 0]; for (let q = 0; q < 3; q++) { const o = new THREE.Mesh(M.GEO.ICO, m); o.scale.set(k * (0.8 + r() * 0.5), k * (0.9 + r() * 0.4), k * (0.8 + r() * 0.5)); o.position.set(p.x + (r() - 0.5) * k * 1.5, y + k * 0.6 + r() * k * 0.5, p.z + (r() - 0.5) * k * 1.5); o.rotation.y = r() * 6; g.add(o); } };
  for (let s = 20; s < 985; s += 8 + r() * 7) { if ((s > US[0] - 4 && s < US[1] + 4) || (s > VEIL[0] - 3 && s < VEIL[1] + 3)) continue; if (s > 98 && s < 122) continue; bush(s, FAR - 7 - r() * 8, TOP * end(s), 4 + r() * 3); }
  for (let s = US[0]; s < US[1]; s += 13) bush(s, FAR - 40 - r() * 16, TOP + 3, 6 + r() * 3);

  yield;
  const still = new THREE.Group(); still.add(...g.children);
  // things that move
  const move = new THREE.Group(), boats = [['MIST MAIDEN', '#1f5fa8', '#3b82f6', 250, -118], ['EH-BLOWER', '#c8102e', '#ef4444', 560, -112]].map(([n, h, p, s, d]) => { const b = tourBoat(n, h, p); move.add(b); return { b, s, d }; });
  const spots = [], k = LITE ? 0.5 : 1;
  for (let i = 0; i < 46 * k; i++) { const a = r() * Math.PI, q = 0.5 + r() * 0.45; spots.push([BRINK + 118 * q * Math.sin(a), -126 + 56 * q * Math.cos(a), 26 + r() * 26, 34 + r() * 34]); }
  for (let i = 0; i < 26 * k; i++) spots.push([US[0] + r() * (US[1] - US[0]), FAR + 10 + r() * 10, 16 + r() * 14, 14 + r() * 14]);
  const fog = mist(spots); move.add(fog);
  const bow = new THREE.Mesh(new THREE.RingGeometry(46, 56, 64, 6, 0, Math.PI), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false, fog: false, side: THREE.DoubleSide, map: picture(256, 256, (q) => { const o = 128; ['#8a5cf6', '#4dabf7', '#53d18a', '#ffe066', '#ff9f1c', '#ff4d4d'].forEach((c, i) => { q.strokeStyle = c; q.lineWidth = 4.4; q.beginPath(); q.arc(o, o, 106 + i * 3.7, 0, 7); q.stroke(); }); }) }));
  night.dim('bow', bow.material, '#000000', 0);
  { const p = at(BRINK + 20, -122); bow.position.set(p.x, RIVER_Y + 4, p.z); bow.rotation.y = p.h; bow.renderOrder = 4; move.add(bow); }
  return { still, move, update(t) {
    wt.offset.y = (t * 0.42) % 1; wt2.offset.y = (t * 0.7) % 1; upT.offset.y = (-t * 0.2) % 1; fog.material.uniforms.t.value = t;
    for (const { b, s, d } of boats) { const p = at(s + Math.sin(t * 0.09 + s) * 46, d + Math.sin(t * 0.13 + s) * 8); b.position.set(p.x, RIVER_Y + 0.6 + Math.sin(t * 1.4 + s) * 0.3, p.z); b.rotation.set(Math.sin(t * 1.1) * 0.03, p.h + (Math.cos(t * 0.09 + s) > 0 ? 0 : Math.PI), Math.sin(t * 1.7 + s) * 0.03); }
  } };
}

// ---------- Clifton Hill: attractions face +z ----------
const bulbs = (g, w, y, z, n, col = '#ffe9a8') => { for (let i = 0; i <= n; i++) M.sph(g, 0.17, col, -w / 2 + (i * w) / n, y, z); };
function shell(w, h, d, wall, trim, glass = '#34495a') { // walls, cornice, a lit shop window and a door
  const g = new THREE.Group(); M.box(g, w, h, d, wall, 0, h / 2, 0); M.box(g, w + 0.8, 0.7, d + 0.8, trim, 0, h, 0); M.box(g, w + 0.3, 0.6, d + 0.3, trim, 0, 0.3, 0);
  M.box(g, w - 2.4, 3.2, 0.15, '#ffdf9e', 0, 2.3, d / 2 + 0.05); for (let x = -w / 2 + 1.2; x <= w / 2 - 1; x += 2.6) M.box(g, 0.22, 3.4, 0.3, trim, x, 2.3, d / 2 + 0.1); M.box(g, 2, 3, 0.35, glass, 0, 1.9, d / 2 + 0.12);
  return g;
}
const awning = (g, w, y, z, a, b) => { const n = Math.round(w / 1.2); for (let i = 0; i < n; i++) M.box(g, w / n, 0.14, 2.2, i % 2 ? a : b, -w / 2 + (i + 0.5) * (w / n), y, z, { rx: 0.35 }); };
export const CLIFTON = [
  // [metres along, metres from the kerb, builder]
  [52, 24, () => { const g = shell(22, 11, 14, '#7b2cbf', '#ffd23f'); M.sign(g, ['WAX MUSEUM', 'of Almost Famous People'], '#ffd23f', '#5a189a', 19, 0, 7.8, 7.2); awning(g, 20, 4.7, 8, '#ffd23f', '#ffffff'); bulbs(g, 20, 10.3, 7.3, 16); // a giant sitting on the roof
    M.box(g, 5, 6, 3.4, '#1f3a5f', 0, 14.4, 1); M.sph(g, 2.1, '#e0ac69', 0, 19.4, 1); M.cyl(g, 2.9, 0.4, '#3b2a1a', 0, 20.7, 1); M.cyl(g, 1.8, 1.7, '#3b2a1a', 0, 21.6, 1); for (const s of [-1, 1]) { M.box(g, 1.6, 1.6, 6, '#26364a', s * 1.5, 11.9, 4); M.box(g, 1.6, 5, 1.6, '#26364a', s * 1.5, 9.8, 7.6); M.box(g, 1.3, 5, 1.3, '#1f3a5f', s * 3.2, 14.8, 1.4, { rx: -0.5 }); M.sph(g, 0.27, '#1c1c1c', s * 0.75, 19.7, 2.9); } M.box(g, 1.9, 0.35, 0.3, '#7a3b2a', 0, 18.5, 2.9); return g; }],
  [98, 25, () => { const g = shell(18, 13, 14, '#3d3348', '#6c5b7b', '#120d18'); M.cone(g, 6, 9, '#241b2e', -5, 17.5, 1); M.box(g, 6, 5, 6, '#4a3d58', 5, 15, 1); M.cone(g, 5, 7, '#241b2e', 5, 21, 1); M.sign(g, ['HOUSE OF', 'FROZEN YELLS'], '#120d18', '#7dff6a', 15, 0, 7.6, 7.2); for (const x of [-6, 6]) M.box(g, 2, 2.6, 0.2, '#9dff70', x, 11, 7.1);
    M.sph(g, 2.2, '#f2f2f2', 0, 15.2, 6); M.cone(g, 2.2, 4, '#f2f2f2', 0, 13.2, 6); for (const s of [-1, 1]) M.sph(g, 0.45, '#111', s * 0.8, 15.6, 7.9); return g; }],
  [146, 30, () => { const g = new THREE.Group(); // mini golf round a volcano
    M.box(g, 34, 0.5, 26, '#4f9a45', 0, 0.2, 0); for (const [x, z, w, d] of [[-9, 7, 11, 4], [8, 8, 13, 3.4], [-11, -5, 6, 9], [12, -4, 5, 9]]) { M.box(g, w + 0.8, 0.5, d + 0.8, '#a8713d', x, 0.45, z); M.box(g, w, 0.55, d, '#2fb35b', x, 0.5, z); M.cyl(g, 0.05, 2.6, '#ffffff', x, 1.9, z); M.box(g, 1, 0.6, 0.05, '#c8102e', x + 0.5, 2.9, z); }
    { const v = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 9, 13, 12), M.mat('#5c4334')); v.position.set(0, 6.5, -3); g.add(v); } M.cyl(g, 3.1, 0.7, '#ff7a1a', 0, 13.1, -3); for (const [a, l] of [[0.3, 7], [1.6, 5], [-1, 6], [2.9, 5]]) { const m = M.box(g, 1, l, 0.5, '#ff5a1a', Math.sin(a) * (3.3 + l * 0.22), 13 - l / 2, -3 + Math.cos(a) * (3.3 + l * 0.22)); m.rotation.set(-0.42, a, 0, 'YXZ'); }
    M.sph(g, 2.6, '#c9c4c0', 0, 16, -3); M.sph(g, 3.4, '#dcd8d4', 1.6, 19.5, -3); M.sign(g, ['VOLCANO', 'MINI PUTT, EH'], '#c8102e', '#ffe066', 12, 0, 4.4, 12.6); for (const s of [-1, 1]) M.box(g, 0.4, 4, 0.4, '#5c4334', s * 5, 2, 12.4); return g; }],
  [202, 26, () => { const g = shell(24, 9, 14, '#0b7a75', '#f4d35e'); M.sign(g, ['FUDGE-IT', 'Maple · Moose Tracks · Sorry Swirl'], '#fff1d6', '#7a3b12', 20, 0, 6.8, 7.2); awning(g, 22, 4.6, 8, '#ff6b9d', '#ffffff'); // an ice cream cone as tall as a house
    const c = M.cone(g, 2.6, 8, '#d99a4e', 0, 13.5, 1); c.rotation.x = Math.PI; for (const [y, k, col] of [[18, 3.2, '#ff9ec4'], [21.4, 2.7, '#fff3da'], [24.3, 2.1, '#8a4b2a']]) M.sph(g, k, col, 0, y, 1); M.sph(g, 0.7, '#e01e37', 0, 26.7, 1); return g; }],
  [252, 25, () => { const g = shell(20, 12, 13, '#1d3557', '#ff4d6d'); M.sign(g, ['ARCADE'], '#ff4d6d', '#ffffff', 17, 0, 9, 6.7, 0, { w: 1024, h: 300 }); for (let i = 0; i < 5; i++) M.box(g, 18 - i * 0.2, 0.22, 0.2, ['#ff4d6d', '#ffd23f', '#3ddc97', '#4dabf7', '#b197fc'][i], 0, 5 + i * 0.5, 6.6); bulbs(g, 19, 11.3, 6.8, 18, '#9be8ff'); M.box(g, 4, 9, 3, '#ffd23f', -5, 16.5, 2); M.box(g, 3.2, 4, 0.2, '#13293d', -5, 18, 3.55); M.box(g, 3.2, 1.4, 1, '#e63946', -5, 14.8, 3.7); return g; }],
  [366, 26, () => { const g = new THREE.Group(); // the upside-down house stands on its roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 6, 4), M.mat('#8d3b2f')); roof.position.y = 3; roof.rotation.set(Math.PI, Math.PI / 4, 0); g.add(roof); M.box(g, 14, 9, 11, '#f2c14e', 0, 10.5, 0); M.box(g, 14.8, 0.7, 11.8, '#ffffff', 0, 6, 0); M.box(g, 15.4, 1, 12.4, '#6a8f5a', 0, 15.4, 0); for (const x of [-4.4, 4.4]) for (const y of [8.6, 12.4]) { M.box(g, 2.6, 2.4, 0.2, '#ffffff', x, y, 5.5); M.box(g, 2, 1.8, 0.3, '#5b8aa6', x, y, 5.55); } M.box(g, 2.2, 3.8, 0.3, '#7a3b2a', 0, 13, 5.55); M.box(g, 1.4, 4, 1.4, '#8f5c4a', 4, 2, -2);
    M.box(g, 4, 0.7, 2, '#e63946', -9, 16.1, 1); M.sign(g, ['UPSIDE-DOWN HOUSE'], '#13293d', '#ffffff', 12, 0, 17.2, 5.8, 0, { w: 1024, h: 190 }).rotation.z = Math.PI; return g; }],
  [420, 30, () => { const g = new THREE.Group(), T = '#5f9e4a', B = '#cfe0a0'; // dinosaur park
    M.box(g, 32, 0.4, 24, '#7a9a54', 0, 0.1, 0); M.sph(g, 1, T, 0, 8, -2).scale.set(3, 3.6, 5.4); M.sph(g, 1, B, 0, 7.4, -0.6).scale.set(2.4, 2.9, 4.6); M.sph(g, 1, T, 0, 13.4, 3.4).scale.set(2, 2, 3.4); M.box(g, 2.4, 0.5, 4.2, '#fff8e6', 0, 12.4, 4.6); M.box(g, 2.8, 0.9, 4.4, T, 0, 11.9, 4.4); M.sph(g, 1, T, 0, 10.8, 1.6).scale.set(1.8, 3, 2.2);
    for (const s of [-1, 1]) { M.box(g, 1.9, 6, 2.2, T, s * 2.1, 3.2, -1.6); M.box(g, 2.2, 0.9, 3.6, T, s * 2.1, 0.6, -0.6); M.box(g, 0.5, 0.5, 2.2, T, s * 2, 9.4, 3.4); M.sph(g, 0.4, '#ffe066', s * 1.4, 14.4, 4.6); } for (let i = 0; i < 7; i++) M.sph(g, 2 - i * 0.26, T, 0, 7.2 - i * 0.3, -6.4 - i * 1.7);
    for (const [x, k] of [[-11, 1], [11, 0.8]]) { M.sph(g, 1, '#8a6fb0', x, 4.4 * k, -2).scale.set(2.4 * k, 2.4 * k, 4.4 * k); for (let i = 0; i < 7; i++) M.sph(g, (1.2 - i * 0.08) * k, '#8a6fb0', x, (5.6 + i * 1.3) * k, (2.4 + i * 0.5) * k); M.sph(g, 1.1 * k, '#8a6fb0', x, 15 * k, 6.6 * k); for (const a of [-1, 1]) for (const b of [-1, 1]) M.cyl(g, 0.7 * k, 3.4 * k, '#8a6fb0', x + a * 1.3 * k, 1.7 * k, -2 + b * 2.6 * k); }
    M.sign(g, ['JURASSIC PARKA'], '#13293d', '#ffd23f', 15, 0, 2.6, 11.6); return g; }],
  [474, 27, () => { const g = shell(26, 26, 15, '#f6ede0', '#d81159'); for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { M.box(g, 1.9, 1.9, 0.15, (x + y) % 3 ? '#5b8aa6' : '#ffdf9e', -10.8 + x * 3.1, 8.6 + y * 3, 7.55); } for (const s of [-1, 1]) M.sph(g, 2.5, '#d81159', s * 1.75, 32.2, 2); const h = M.cone(g, 4, 5.4, '#d81159', 0, 28.8, 2); h.rotation.x = Math.PI; M.sign(g, ['HONEYMOON INN', 'Heart-shaped tubs'], '#d81159', '#ffffff', 18, 0, 6.2, 7.8); return g; }],
  [600, 26, () => { const g = shell(24, 12, 14, '#f77f00', '#003049'); awning(g, 22, 4.8, 8, '#003049', '#fcbf49'); M.sign(g, ['FUN HOUSE'], '#003049', '#fcbf49', 18, 0, 8.6, 7.2, 0, { w: 1024, h: 260 }); M.sph(g, 4, '#ffe0bd', 0, 17, 2); M.sph(g, 1, '#e63946', 0, 16.8, 6); for (const s of [-1, 1]) { M.sph(g, 2, '#e63946', s * 4.2, 18.2, 1.4); M.sph(g, 0.6, '#13293d', s * 1.5, 18.2, 5.4); } M.box(g, 3.4, 0.5, 0.6, '#c1121f', 0, 15.1, 5.4); M.cone(g, 1.8, 4, '#3a86ff', 0, 22.4, 2); return g; }],
  [652, 25, () => { const g = shell(20, 9, 13, '#ffffff', '#c8102e'); M.sign(g, ['POUTINE PALACE'], '#c8102e', '#ffffff', 17, 0, 6.6, 6.7); awning(g, 18, 4.6, 7.4, '#c8102e', '#ffffff'); M.cyl(g, 5, 3, '#c8102e', 0, 11, 1); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = Math.sqrt(i / 26) * 4; M.box(g, 0.75, 4, 0.75, '#ffd166', Math.sin(a) * q, 13.4 + (i % 3) * 0.4, 1 + Math.cos(a) * q, { rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 }); } for (let i = 0; i < 9; i++) M.sph(g, 0.8, i % 3 ? '#fffbe8' : '#7a4a22', Math.sin(i * 2) * 2.8, 15.2, 1 + Math.cos(i * 2) * 2.8); return g; }],
  [760, 28, () => { const g = shell(26, 34, 16, '#b8d4e3', '#ffffff'); for (let y = 0; y < 8; y++) M.box(g, 24.6, 2.1, 0.2, y % 3 === 1 ? '#ffe2a0' : '#2f5d7c', 0, 8.6 + y * 3.1, 8.05); for (let x = -11; x <= 11; x += 5.5) M.box(g, 0.5, 25, 0.5, '#ffffff', x, 19.6, 8.2); M.sign(g, ['FALLSVIEW-ISH', 'HOTEL & CASINEH'], '#13293d', '#ffd23f', 19, 0, 6.4, 8.4); M.box(g, 18, 5, 10, '#dfe9ee', 0, 36.8, 0); return g; }],
  [822, 25, () => { const g = shell(20, 10, 13, '#2a9d8f', '#e9c46a'); M.sign(g, ['GUINNESS-ISH', 'World of Weird Records'], '#e9c46a', '#13293d', 17, 0, 7.4, 6.7); M.sph(g, 4, '#3a86ff', 0, 15, 1); for (const [x, y, z, k] of [[1.5, 16.5, 3.8, 1.6], [-2, 14, 4.2, 1.4], [2.6, 13.6, 3.6, 1.1], [-3, 17, 2.6, 1.2]]) M.sph(g, k, '#52b788', x, y, z); awning(g, 18, 4.6, 7.4, '#e76f51', '#ffffff'); return g; }],
  [935, 27, () => { const g = shell(24, 10, 14, '#c8102e', '#ffffff'); M.sign(g, ['SOUVENIRS', 'T-Shirts · Magnets · Moose'], '#ffffff', '#c8102e', 20, 0, 7.4, 7.2); awning(g, 22, 4.7, 8, '#c8102e', '#ffffff'); // Mountie on the roof
    M.box(g, 3.4, 5, 2.4, '#d90429', 0, 13.4, 2); M.box(g, 1.5, 3.4, 1.8, '#13293d', -0.9, 11, 2.2); M.sph(g, 1.5, '#e0ac69', 0, 17.2, 2); M.cyl(g, 2.7, 0.3, '#9c6b3f', 0, 18.2, 2); M.cone(g, 1.5, 1.9, '#9c6b3f', 0, 19.2, 2); M.box(g, 1.1, 4, 1.1, '#d90429', 2.6, 15.8, 2, { rz: -0.7 }); M.box(g, 1.1, 4, 1.1, '#d90429', -2.2, 13.6, 2); return g; }],
];
