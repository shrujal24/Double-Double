// Prototype library + instanced renderer.
// Every repeated object (tree, bench, taxi, walker...) is registered once as a "proto": its geometry is
// baked into as few pieces as possible, in one or more levels of detail. The street and the traffic then
// only store transforms. Each frame the visible transforms are copied into InstancedMeshes: one draw
// call per proto piece however many copies are on screen.
import * as THREE from 'three';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { SURFACE, animatedSurface, surfOf } from './surface.js';

const protos = new Map();
// phones restart a page that uses too much memory, so they get coarser walk cycles
export const LITE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
// once data is on the graphics card the copy in main memory is dropped (after a lost 3D context the page starts again)
const dropCopy = function () { this.array = null; };
function freeAfterUpload(parts) {
  for (const p of parts) { p.geo.computeBoundingSphere(); p.geo.index.onUpload(dropCopy); for (const k in p.geo.attributes) p.geo.attributes[k].onUpload(dropCopy); }
}
let uploader = null;
export function setUploader(f) { uploader = f; }
export const getProto = (name) => protos.get(name);
export const hasProto = (name) => protos.has(name);
export const allProtos = () => protos.values();

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _s = new THREE.Sphere();

function indexed(g) {
  if (!g.index) { const n = g.attributes.position.count, ix = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  return g;
}
// plain float copy of an attribute (compressed GLBs use normalised integers, which cannot be merged as they are)
function floatAttr(a, size) {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) { out[i * size] = a.getX(i); if (size > 1) out[i * size + 1] = a.getY(i); if (size > 2) out[i * size + 2] = a.getZ(i); }
  return new THREE.BufferAttribute(out, size);
}
function clean(src, keepUV) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', floatAttr(src.attributes.position, 3));
  if (src.index) g.setIndex(src.index.clone());
  indexed(g);
  if (src.attributes.normal) g.setAttribute('normal', floatAttr(src.attributes.normal, 3)); else g.computeVertexNormals();
  if (keepUV) g.setAttribute('uv', src.attributes.uv ? floatAttr(src.attributes.uv, 2) : new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
function flip(g) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }

// Bake an Object3D into parts: one part for all untextured surfaces, plus one per textured material.
export function bake(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const plain = [], textured = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const m = o.material, tex = m.map || m.normalMap || m.isShaderMaterial || m.transparent || m.userData.keep;
    const g = clean(o.geometry, !!tex);
    _m.multiplyMatrices(_inv, o.matrixWorld);
    g.applyMatrix4(_m); if (_m.determinant() < 0) flip(g);
    if (tex) {
      if (o.geometry.attributes.color) g.setAttribute('color', floatAttr(o.geometry.attributes.color, 3));
      if (!textured.has(m)) textured.set(m, []); textured.get(m).push(g); return;
    }
    const n = g.attributes.position.count, col = new Float32Array(n * 3), surf = new Float32Array(n * 4), s = surfOf(m), vc = o.geometry.attributes.color;
    for (let i = 0; i < n; i++) {
      col[i * 3] = s.r * (vc ? vc.getX(i) : 1); col[i * 3 + 1] = s.g * (vc ? vc.getY(i) : 1); col[i * 3 + 2] = s.b * (vc ? vc.getZ(i) : 1);
      surf[i * 4] = s.rough; surf[i * 4 + 1] = s.metal; surf[i * 4 + 2] = s.glow; surf[i * 4 + 3] = s.paint;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
    plain.push(g);
  });
  const parts = [];
  if (plain.length) { parts.push({ geo: plain.length > 1 ? mergeGeometries(plain, false) : plain[0], mat: SURFACE }); if (plain.length > 1) plain.forEach((g) => g.dispose()); }
  for (const [mat, list] of textured) {
    const anyCol = list.some((g) => g.attributes.color);
    if (anyCol) for (const g of list) if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    parts.push({ geo: list.length > 1 ? mergeGeometries(list, false) : list[0], mat, noShadow: !!mat.transparent });
  }
  return parts;
}

const boundsOf = (parts) => { const b = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); } return b; };

// lods: [{ obj | parts, dist }] nearest first; dist = metres up to which that level is used (scaled by quality).
// The street is sorted into this many groups of objects; each frame one group is copied to the graphics card, so the cost is
// the same every frame.
export const TURNS = 4;
export function defineProto(name, lods, opts = {}) {
  const levels = lods.map((l) => ({ parts: l.parts || bake(l.obj), dist: l.dist ?? Infinity }));
  for (const l of levels) freeAfterUpload(l.parts);
  const box = boundsOf(levels[0].parts), size = box.getSize(new THREE.Vector3());
  const p = { name, turn: protos.size % TURNS, levels, box, size, radius: box.getBoundingSphere(_s).radius + _s.center.length(), shadow: opts.shadow !== false, view: opts.view ?? Infinity, meta: opts.meta || {}, anim: null };
  protos.set(name, p);
  return p;
}

const half = THREE.DataUtils.toHalfFloat;
// An animated proto: pose(k) is called for k = 0..1 through one loop and must pose `obj`.
// A generator: one pose per slice.
export function* defineAnimated(name, obj, pose, frames = 12, opts = {}) {
  if (LITE) frames = Math.min(frames, 8);
  let base = null, tex = null, data = null, W = 0, rows = 0;
  for (let f = 0; f < frames; f++) {
    pose(f / frames);
    const parts = bake(obj);
    const g = parts[0].geo, n = g.attributes.position.count;
    if (!f) {
      base = g; W = Math.min(1024, n); rows = Math.ceil(n / W);
      data = new Uint16Array(W * rows * frames * 2 * 4);
    }
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      const a = (f * 2 * rows * W + i) * 4, b = ((f * 2 + 1) * rows * W + i) * 4;
      data[a] = half(P[i * 3]); data[a + 1] = half(P[i * 3 + 1]); data[a + 2] = half(P[i * 3 + 2]);
      data[b] = half(N[i * 3]); data[b + 1] = half(N[i * 3 + 1]); data[b + 2] = half(N[i * 3 + 2]);
    }
    if (f) g.dispose();
    yield;
  }
  tex = new THREE.DataTexture(data, W, rows * frames * 2, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true;
  tex.onUpdate = () => { tex.source.data = { data: null, width: tex.source.data.width, height: tex.source.data.height }; };
  if (uploader) uploader(tex);
  const { material, depth } = animatedSurface({ tex, frames });
  // farther off the same body is drawn with fewer triangles; the corners stay where they are, because the walk is stored per corner
  const thin = (ratio) => {
    const n = base.attributes.position.count, A = new Float32Array(n * 6), N = base.attributes.normal.array, C = base.attributes.color.array;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { A[i * 6 + k] = N[i * 3 + k]; A[i * 6 + 3 + k] = C[i * 3 + k]; }
    const all = new Uint32Array(base.index.array), [ix] = MeshoptSimplifier.simplifyWithAttributes(all, base.attributes.position.array, 3, A, 6, [0.1, 0.1, 0.1, 0.6, 0.6, 0.6], null, Math.floor((all.length * ratio) / 3) * 3, 0.12, ['Prune', 'Permissive']);
    const g = new THREE.BufferGeometry(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(n > 65535 ? 0 : ix), 1)); return g;
  };
  const near = base.index && base.attributes.position.count < 65536 ? [[1, 16], [0.3, 40], [0.08, Infinity]] : [[1, Infinity]], lods = [];
  for (const [ratio, dist] of near) { lods.push({ parts: [{ geo: ratio === 1 ? base : thin(ratio), mat: material, depth }], dist }); yield; }
  const p = defineProto(name, lods, opts);
  p.anim = { tex, frames };
  return p;
}

// ---------- storage for the instances of one world chunk ----------
export class InstanceSet {
  constructor() { this.byProto = new Map(); this.count = 0; }
  add(proto, x, y, z, ry, sx = 1, sy = sx, sz = sx, tint = 0xffffff, phase = 0, speed = 0) {
    let e = this.byProto.get(proto);
    if (!e) this.byProto.set(proto, e = { m: [], extra: [], n: 0 });
    const c = Math.cos(ry), s = Math.sin(ry);
    e.m.push(c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1);
    e.extra.push(((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255, phase, speed);
    e.n++; this.count++;
  }
  seal() { for (const e of this.byProto.values()) { e.m = new Float32Array(e.m); e.extra = new Float32Array(e.extra); } return this; }
}

// does this material take a colour per instance?
export const tinted = (m) => !!m.userData.tint || (m.vertexColors && m.customProgramCacheKey().startsWith('surface'));
const DUMMY = new THREE.Group(), ANYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e6);
// All copies of one thing at one level of detail. The ones near enough to throw a shadow come first in the list, so one mesh
// serves both: the shadow map draws the first `cast` copies, the picture draws all of them.
function shadowCount() { this.count = this.userData.batch.cast; }
function fullCount() { this.count = this.userData.batch.n; }
// Shadows: one material for the copies with a colour of their own and one for the rest. Shared by both, three.js would look
// for the right shader again at every change.
const DEPTH = [new THREE.MeshDepthMaterial(), new THREE.MeshDepthMaterial()];
class Batch {
  constructor(parent, proto, li) {
    this.parent = parent; this.proto = proto; this.li = li; this.cast = 0; this.n = 0; this.cap = 0; this.meshes = [];
    this.grow(16);
  }
  grow(cap) {
    const old = this.meshes, om = this.mat, oc = this.col, oa = this.anim;
    this.cap = cap;
    this.mat = new Float32Array(cap * 16); this.col = new Float32Array(cap * 3); this.anim = new Float32Array(cap * 2);
    if (om) { this.mat.set(om); this.col.set(oc); this.anim.set(oa); }
    this.meshes = this.proto.levels[this.li].parts.map((p) => {
      let geo = p.geo;
      if (this.proto.anim) { geo = new THREE.BufferGeometry(); geo.index = p.geo.index; for (const k in p.geo.attributes) geo.setAttribute(k, p.geo.attributes[k]); const a = new THREE.InstancedBufferAttribute(this.anim, 2); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', a); this.animAttr = a; }
      const m = new THREE.InstancedMesh(geo, p.mat, 0);
      m.instanceMatrix = new THREE.InstancedBufferAttribute(this.mat, 16); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (tinted(p.mat)) { m.instanceColor = new THREE.InstancedBufferAttribute(this.col, 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      m.customDepthMaterial = p.depth || (m.instanceColor ? DEPTH[1] : DEPTH[0]);
      m.castShadow = false; m.userData.shadow = !!this.proto.shadow && !p.noShadow; m.userData.batch = this; m.onBeforeShadow = shadowCount; m.onAfterShadow = fullCount; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
      m.boundingSphere = ANYWHERE; // visibility is decided per instance before it gets here
      m.userData.proto = this.proto.name;
      this.parent.add(m);
      return m;
    });
    for (const m of old) { this.parent.remove(m); if (m.instanceMatrix) m.dispose(); }
  }
  push(src, i, extra, cast) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const d = this.mat; let at = this.n;
    if (cast) { // takes the first place after the other shadow casters; whoever stood there moves to the end
      at = this.cast++;
      if (at < this.n) { d.copyWithin(this.n * 16, at * 16, at * 16 + 16); this.col.copyWithin(this.n * 3, at * 3, at * 3 + 3); this.anim.copyWithin(this.n * 2, at * 2, at * 2 + 2); }
    }
    const o = at * 16, k = i * 16;
    for (let j = 0; j < 16; j++) d[o + j] = src[k + j];
    const e = i * 5, c = at * 3, a = at * 2;
    this.col[c] = extra[e]; this.col[c + 1] = extra[e + 1]; this.col[c + 2] = extra[e + 2];
    this.anim[a] = extra[e + 3]; this.anim[a + 1] = extra[e + 4];
    this.n++;
  }
  commit() {
    for (const m of this.meshes) {
      m.count = this.n; m.visible = this.n > 0; m.castShadow = m.userData.shadow && this.cast > 0;
      if (!this.n) continue;
      const im = m.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, this.n * 16); im.needsUpdate = true;
      if (m.instanceColor) { const ic = m.instanceColor; ic.clearUpdateRanges(); ic.addUpdateRange(0, this.n * 3); ic.needsUpdate = true; }
      if (this.proto.anim) { const a = m.geometry.attributes.aAnim; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 2); a.needsUpdate = true; }
    }
  }
}

export class Instancer {
  constructor(scene) { this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group); this.batches = new Map(); this.shown = 0; }
  batch(proto, li) {
    let b = this.batches.get(proto);
    if (!b) this.batches.set(proto, b = []);
    return b[li] || (b[li] = new Batch(this.group, proto, li));
  }
  begin(turn = -1) { this.shown = 0; for (const [p, l] of this.batches) if (turn < 0 || p.turn === turn) for (const b of l) if (b) b.n = b.cast = 0; }
  // copy every visible instance of a set; q: { lod, shadowDist }; v: the view from above, { x, z: forward, sin, cos: of half its
  // width }, or null. What is outside them is kept only when its shadow may fall into the picture.
  addSet(set, cx, cz, q, v, turn = -1) {
    const sd2 = q.shadowDist * q.shadowDist;
    for (const [proto, e] of set.byProto) {
      if (turn >= 0 && proto.turn !== turn) continue;
      const m = e.m, view2 = Math.min(1e9, (proto.view * q.lod) ** 2), lv = proto.levels, room = proto.radius * 1.4 + 8;
      for (let i = 0; i < e.n; i++) {
        const dx = m[i * 16 + 12] - cx, dz = m[i * 16 + 14] - cz, d2 = dx * dx + dz * dz;
        if (d2 > view2) continue;
        let li = 0; while (li < lv.length - 1 && d2 > (lv[li].dist * q.lod) ** 2) li++;
        const cast = proto.shadow && d2 < sd2;
        if (v && !cast) { const f = dx * v.x + dz * v.z, side = Math.abs(dx * v.z - dz * v.x); if (f * v.sin - side * v.cos < -room) continue; }
        this.batch(proto, li).push(m, i, e.extra, cast);
        this.shown++;
      }
    }
  }
  // one dynamic object: handle = { proto, m: Float32Array(16), extra: Float32Array(5) }
  addOne(h, d2, q) {
    const lv = h.proto.levels; let li = 0;
    while (li < lv.length - 1 && d2 > (lv[li].dist * q.lod) ** 2) li++;
    this.batch(h.proto, li).push(h.m, 0, h.extra, h.proto.shadow && d2 < q.shadowDist * q.shadowDist);
    this.shown++;
    if (h.also) { // a part that rides along, such as a roof sign: y up and z forward from the origin of the main one
      const a = h.also, m = a.h.m; m.set(h.m);
      for (let i = 0; i < 3; i++) m[12 + i] += h.m[4 + i] * a.y + h.m[8 + i] * a.z;
      this.addOne(a.h, d2, q);
    }
  }
  commit(turn = -1) { for (const [p, l] of this.batches) if (turn < 0 || p.turn === turn) for (const b of l) if (b) b.commit(); }
}

export function makeHandle(proto, tint = 0xffffff, phase = 0, speed = 0) {
  return { proto, m: new Float32Array(16), extra: new Float32Array([((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255, phase, speed]) };
}
export { DUMMY };
