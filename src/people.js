// People on the pavements: eighteen different walkers with real clothes, faces and a real walk. The twelve poses of the walk
// lie in a small picture that the graphics card reads, so a full street costs no JavaScript. Shirts, coats, umbrellas and
// toques take the colour of the instance. Made by tools/people/build_people.py.
import * as THREE from 'three';
import { defineProto, LITE } from './instancer.js';
import { animTime } from './surface.js';

const half = THREE.DataUtils.toHalfFloat;
const SEASON = { summer: { warm: 0, puff: 0 }, fall: { warm: 1, puff: 0.012 }, winter: { warm: 1, puff: 0.035 }, rain: { warm: 1, puff: 0.018 } };
export const CLOTH = [0xc8102e, 0x1f4e8c, 0xe9e4da, 0x2f6f4f, 0xe0a526, 0x2b2f36, 0x7a3b6b, 0xd9643a, 0x5b7f95, 0xa9b0b6, 0x8c5a3c, 0x3aa6a0];
let file = null, riders = null, map = null, up = null;
const unpack = (b) => { const n = new DataView(b).getUint32(0, true); return { b, from: 4 + n, ...JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }; };
export function loadPeople(upload) {
  up = upload;
  const pic = new THREE.TextureLoader().loadAsync('assets/textures/people.webp').then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = 4; map = t; up(t); });
  const get = (name) => new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(`assets/models/${name}.bin`).then(unpack);
  const bin = get('people').then((f) => { file = f; }), sat = get('riders').then((f) => { riders = f; });
  return Promise.all([pic, bin, sat]);
}
export const peopleReady = () => !!file && !!map;

function read(i, from = file) {
  const h = from.people[i % from.people.length], F = h.poses || from.poses; let o = from.from + h.at;
  const q = new Uint16Array(from.b.slice(o, o += h.n * F * 6)), uv = new Uint16Array(from.b.slice(o, o += h.n * 4)), puff = new Uint8Array(from.b.slice(o, o += h.n + (h.n % 2))), ix = new Uint16Array(from.b.slice(o, o + h.i * 2));
  const P = new Float32Array(q.length); for (let k = 0; k < q.length; k++) P[k] = h.lo[k % 3] + (q[k] / 65535) * (h.hi[k % 3] - h.lo[k % 3]);
  return { n: h.n, F, P, uv: Array.from(uv, (v) => v / 65535), puff: Array.from(puff.subarray(0, h.n), (v) => v / 255), ix: Array.from(ix) };
}
// Adds something the person wears or carries; it follows the head from pose to pose. paint: 1 = instance colour, 2 = near black, 3 = white
function wear(d, geos) {
  const { n, F, P } = d, head = []; let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, P[i * 3 + 1]);
  for (let f = 0; f < F; f++) { let x = 0, z = 0, y = 0, k = 0, hi = 0; for (let i = 0; i < n; i++) hi = Math.max(hi, P[(f * n + i) * 3 + 1]); for (let i = 0; i < n; i++) { const o = (f * n + i) * 3; if (P[o + 1] > hi - 0.2) { x += P[o]; y = hi; z += P[o + 2]; k++; } } head.push([x / k, y, z / k]); }
  const add = []; let count = 0;
  for (const [g, paint] of geos) { const p = g.attributes.position, base = n + count; for (let i = 0; i < p.count; i++) { add.push([p.getX(i), p.getY(i), p.getZ(i)]); d.uv.push(0, 0); d.puff.push(-paint); } for (const k of g.index.array) d.ix.push(base + k); count += p.count; g.dispose(); }
  const m = n + count, Q = new Float32Array(m * F * 3);
  for (let f = 0; f < F; f++) { Q.set(P.subarray(f * n * 3, (f + 1) * n * 3), f * m * 3); add.forEach(([x, y, z], i) => { const o = (f * m + n + i) * 3; Q[o] = x + head[f][0]; Q[o + 1] = y + head[f][1]; Q[o + 2] = z + head[f][2]; }); }
  d.n = m; d.P = Q;
}
const toque = () => [[new THREE.SphereGeometry(0.108, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.96, 1.15, 1.08).translate(0, -0.1, -0.005), 1], [new THREE.IcosahedronGeometry(0.045, 1), 3]].map(([g, p]) => [g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]), p === 3 ? 3 : 1]).map(([g, p]) => [p === 3 ? g.translate(0, 0.04, 0) : g, p]);
const umbrella = () => [[new THREE.ConeGeometry(0.62, 0.24, 10, 1, true).translate(0.08, 0.36, 0.04), 1], [new THREE.CylinderGeometry(0.011, 0.011, 0.95, 4, 1, true).translate(0.08, -0.05, 0.12), 2]];

// smooth normals of one pose; corners that share a place share a normal, whatever part of the picture they use
function normals(P, from, n, ix, same) {
  const N = new Float32Array(n * 3), S = new Float32Array(n * 3);
  for (let t = 0; t < ix.length; t += 3) {
    const a = from + ix[t] * 3, b = from + ix[t + 1] * 3, c = from + ix[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) { const s = same[ix[t + k]] * 3; S[s] += x; S[s + 1] += y; S[s + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const s = same[i] * 3, l = Math.hypot(S[s], S[s + 1], S[s + 2]) || 1; N[i * 3] = S[s] / l; N[i * 3 + 1] = S[s + 1] / l; N[i * 3 + 2] = S[s + 2] / l; }
  return N;
}
function sameSpots(P, n) { const seen = new Map(), out = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2000)},${Math.round(P[i * 3 + 1] * 2000)},${Math.round(P[i * 3 + 2] * 2000)}`; if (!seen.has(k)) seen.set(k, i); out[i] = seen.get(k); } return out; }

const POSE = 'float vf = fract(uTime * aAnim.y + aAnim.x) * uFrames; int f0 = int(vf); int f1 = f0 + 1; if (f1 >= int(uFrames)) f1 = 0; float fk = vf - float(f0);';
function clothes({ warm, puff }, vat, frames) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, envMapIntensity: 0.8, side: THREE.DoubleSide, name: 'people' }); m.userData.tint = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWarm = { value: new THREE.Vector2(warm * 0.5, puff) }; if (vat) { s.uniforms.uTime = animTime; s.uniforms.tVat = { value: vat }; s.uniforms.uFrames = { value: frames }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aPuff; varying float vWorn; uniform vec2 uWarm;${vat ? ' uniform highp sampler2D tVat; uniform float uFrames, uTime; attribute vec2 aAnim;' : ''}`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWorn = -aPuff; vMapUv = vec2(uv.x * 0.5 + uWarm.x, uv.y);')
      .replace('#include <begin_vertex>', `vec3 transformed = ${vat ? 'vPos' : 'position'} + objectNormal * max(0.0, aPuff) * uWarm.y;`);
    if (vat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${POSE}
      vec3 vPos = mix(texelFetch(tVat, ivec2(gl_VertexID, f0 * 2), 0).xyz, texelFetch(tVat, ivec2(gl_VertexID, f1 * 2), 0).xyz, fk);
      vec3 objectNormal = mix(texelFetch(tVat, ivec2(gl_VertexID, f0 * 2 + 1), 0).xyz, texelFetch(tVat, ivec2(gl_VertexID, f1 * 2 + 1), 0).xyz, fk);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWorn;').replace('#include <color_fragment>', `
      float cloth = clamp((1.0 - diffuseColor.a) * 1.3, 0.0, 1.0); if (vWorn > 0.5) { cloth = vWorn < 1.5 ? 1.0 : 0.0; diffuseColor.rgb = vec3(vWorn < 1.5 ? 0.9 : vWorn < 2.5 ? 0.02 : 0.85); }
      #ifdef USE_COLOR
        diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, cloth);
      #endif
      diffuseColor.a = 1.0;`);
  };
  m.customProgramCacheKey = () => `people${vat ? 1 : 0}`;
  return m;
}
function geometry(d, P, N) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(d.uv), 2)); g.setAttribute('aPuff', new THREE.BufferAttribute(new Float32Array(d.puff), 1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(d.ix), 1)); return g;
}
function depthOf(vat, frames) {
  const d = new THREE.MeshDepthMaterial();
  d.onBeforeCompile = (s) => { s.uniforms.uTime = animTime; s.uniforms.tVat = { value: vat }; s.uniforms.uFrames = { value: frames }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D tVat; uniform float uFrames, uTime; attribute vec2 aAnim;').replace('#include <begin_vertex>', 'vec3 transformed = texelFetch(tVat, ivec2(gl_VertexID, int(fract(uTime * aAnim.y + aAnim.x) * uFrames) * 2), 0).xyz;'); };
  d.customProgramCacheKey = () => 'people-depth'; return d;
}

// all poses in one small picture, one row of places and one row of directions each
function* film(d) {
  const { n, F, P } = d, same = sameSpots(P, n), data = new Uint16Array(n * F * 2 * 4); let N0 = null;
  for (let f = 0; f < F; f++) {
    const N = normals(P, f * n * 3, n, d.ix, same); N0 ||= N;
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) { data[(f * 2 * n + k) * 4 + c] = half(P[(f * n + k) * 3 + c]); data[((f * 2 + 1) * n + k) * 4 + c] = half(N[k * 3 + c]); }
    if (f % 4 === 3) yield;
  }
  const vat = new THREE.DataTexture(data, n, F * 2, THREE.RGBAFormat, THREE.HalfFloatType); vat.needsUpdate = true; vat.onUpdate = () => { vat.source.data = { data: null, width: n, height: F * 2 }; }; up(vat);
  return { vat, N0 };
}

export function* walker(name, i, season) {
  if (!peopleReady()) return;
  const d = read(i); if (season === 'winter' && i % 3 !== 1) wear(d, toque()); if (season === 'rain' && i % 2 === 0) wear(d, umbrella()); yield;
  const { vat, N0 } = yield* film(d), { n, F, P } = d;
  const p = defineProto(name, [{ dist: Infinity, parts: [{ geo: geometry(d, P.slice(0, n * 3), N0), mat: clothes(SEASON[season], vat, F), depth: depthOf(vat, F) }] }], { view: LITE ? 110 : 150 }); p.anim = { tex: vat, frames: F };
}
// Someone standing about: the middle of all the poses of a walk is a person at rest
const still = new Map();
export function stander(name, i, season) {
  if (!peopleReady()) return null;
  const d = read(i), { n, F, P } = d, A = new Float32Array(n * 3); let low = 9;
  for (let k = 0; k < n * 3; k++) { let s = 0; for (let f = 0; f < F; f++) s += P[f * n * 3 + k]; A[k] = s / F; if (k % 3 === 1) low = Math.min(low, A[k]); }
  for (let k = 1; k < n * 3; k += 3) A[k] = (A[k] - low) * 1.02;
  if (!still.has(season)) still.set(season, clothes(SEASON[season], null, 0));
  return defineProto(name, [{ dist: Infinity, parts: [{ geo: geometry(d, A, normals(A, 0, n, d.ix, sameSpots(P, n))), mat: still.get(season) }] }], { view: LITE ? 130 : 180 });
}

// ---------- riders ----------
// The same people, sitting: four on scooters (one pose) and five on bicycles (eight poses of pedalling). Made by tools/people/build_riders.py.
const dome = (r, sy, sz, to) => new THREE.SphereGeometry(r, 12, 7, 0, Math.PI * 2, 0, Math.PI * to).scale(1, sy, sz);
const scooterHelmet = () => [[dome(0.142, 1.04, 1.1, 0.72).translate(0, -0.105, 0.005), 1], [new THREE.SphereGeometry(0.146, 10, 4, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.24).scale(1, 1.04, 1.12).translate(0, -0.105, 0.005), 2]];
const bikeHelmet = (paint) => [[dome(0.122, 1, 1.24, 0.5).translate(0, -0.075, 0), paint], [new THREE.BoxGeometry(0.035, 0.03, 0.2).translate(0, 0.045, -0.01), 2]];
const seated = new Map();
function dress(geo, color) { const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }
const sitting = (kind, i) => { const at = riders.people.map((p, k) => (p.on === kind ? k : -1)).filter((k) => k >= 0); return read(at[i % at.length], riders); };
export const ridersReady = () => peopleReady() && !!riders;
// someone on a scooter, in the colour of the company: one part, ready to be simplified; `paint` puts the colour on it afterwards
export function scooterRider(i, color) {
  const d = sitting('scooter', i); wear(d, scooterHelmet());
  if (!seated.has('scooter')) { const m = clothes(SEASON.fall, null, 0); m.vertexColors = true; seated.set('scooter', m); }
  return { part: { geo: geometry(d, d.P, normals(d.P, 0, d.n, d.ix, sameSpots(d.P, d.n))), mat: seated.get('scooter') }, color, paint: (p) => ({ ...p, geo: dress(p.geo, color) }) };
}
// someone pedalling; hangs on the bicycle's proto together with the poses
export function* pedaller(i, season, color) {
  const d = sitting('bicycle', i); wear(d, season === 'winter' ? toque() : bikeHelmet(1 + (i % 3))); yield;
  const { vat, N0 } = yield* film(d), mat = clothes(SEASON[season], vat, d.F); mat.vertexColors = true;
  return { part: { geo: dress(geometry(d, d.P.slice(0, d.n * 3), N0), color), mat, depth: depthOf(vat, d.F) }, anim: { tex: vat, frames: d.F } };
}
// The same person in plain colours, to be baked into the vehicle: far away nobody sees the face, and it saves a draw call for each kind
export function plainRider(geo, color) {
  const g = geo.clone(), P = g.attributes.position, W = g.attributes.aPuff, top = new THREE.Color(color), dark = new THREE.Color('#23262b'), n = P.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (W.getX(i) < -1.5 ? dark : W.getX(i) < -0.5 || P.getY(i) > 1.02 ? top : dark).toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return new THREE.Mesh(g, PLAIN);
}
const PLAIN = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.8, name: 'far rider' });
