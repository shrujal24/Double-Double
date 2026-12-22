// Asset loading: a prioritised queue (four downloads at a time, retries, no duplicate requests), real
// progress for the loading screen, and conversion of each model into an instanced "proto" with levels
// of detail, done in small slices by the job queue so nothing lands in one frame.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { HDRLoader } from '../vendor/HDRLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.module.js';
import { bake, defineProto, getProto, LITE } from './instancer.js';
import { trafficMaterial, trafficReady } from './traffic.js';
import { MODEL_DEFS, CORE } from './model-list.js';
import { dress } from './street.js';
import { SURFACE } from './surface.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export { CORE };
const loaded = new Map(), sizes = new Map(), failed = new Set(), waiters = [];
export const progress = { total: 0, done: 0, failed: 0 };

// ---------- levels of detail ----------
// Simplify a baked part to a fraction of its triangles, keeping colour and shading borders.
export function simplifyPart(part, ratio, error = 0.05) {
  const g = part.geo, n = g.attributes.position.count, tris = g.index.count;
  if (tris < 150) return part;
  const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color, U = g.attributes.uv;
  const A = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    A[i * 6] = N[i * 3]; A[i * 6 + 1] = N[i * 3 + 1]; A[i * 6 + 2] = N[i * 3 + 2];
    if (C) { A[i * 6 + 3] = C.getX(i); A[i * 6 + 4] = C.getY(i); A[i * 6 + 5] = C.getZ(i); } else if (U) { A[i * 6 + 3] = U.getX(i); A[i * 6 + 4] = U.getY(i); }
  }
  const target = Math.max(36, Math.floor((tris * ratio) / 3) * 3);
  const ix = new Uint32Array(g.index.array);
  let [out] = MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, 6, C ? [0.2, 0.2, 0.2, 0.6, 0.6, 0.6] : [0.2, 0.2, 0.2, 1, 1, 0], null, target, error, ['Prune', 'Permissive']);
  if (out.length >= tris * 0.95) return part;
  // drop the vertices nobody uses any more
  const map = new Int32Array(n).fill(-1); let m = 0;
  const idx = new (n > 65535 ? Uint32Array : Uint16Array)(out.length);
  for (let i = 0; i < out.length; i++) { let v = map[out[i]]; if (v < 0) v = map[out[i]] = m++; idx[i] = v; }
  const geo = new THREE.BufferGeometry(); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k], s = a.itemSize, d = new Float32Array(m * s);
    for (let i = 0; i < n; i++) if (map[i] >= 0) for (let j = 0; j < s; j++) d[map[i] * s + j] = a.array[i * s + j];
    geo.setAttribute(k, new THREE.BufferAttribute(d, s));
  }
  return { ...part, geo };
}
// lods: [[ratio, dist], ...]; the first entry normally has ratio 1.
// The average colour of a picture, in linear light, for places so far off that the picture is a few dots wide.
const averages = new Map(), _avg = new THREE.Color();
function averageOf(t) {
  if (!averages.has(t.uuid)) {
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 1, 1);
    const [r, b, l] = g.getImageData(0, 0, 1, 1).data; averages.set(t.uuid, new THREE.Color().setRGB(r / 255, b / 255, l / 255, THREE.SRGBColorSpace));
  }
  return averages.get(t.uuid);
}
// Every plain and textured part of a building as one surface: one draw call instead of eight.
function flatten(parts) {
  const signs = parts.filter((p) => p.mat.name === 'signs'), solid = parts.filter((p) => p.mat.name !== 'signs' && !p.mat.transparent);
  const list = solid.map((p) => {
    if (p.mat === SURFACE) return p.geo;
    const g = new THREE.BufferGeometry(), n = p.geo.attributes.position.count, c = p.geo.attributes.color, col = new Float32Array(n * 3), surf = new Float32Array(n * 4);
    _avg.copy(p.mat.color); if (p.mat.map?.image) _avg.multiply(averageOf(p.mat.map));
    for (let i = 0; i < n; i++) { col[i * 3] = _avg.r * (c ? c.getX(i) : 1); col[i * 3 + 1] = _avg.g * (c ? c.getY(i) : 1); col[i * 3 + 2] = _avg.b * (c ? c.getZ(i) : 1); surf[i * 4] = p.mat.roughness ?? 0.85; surf[i * 4 + 1] = p.mat.metalness ?? 0; }
    g.setAttribute('position', p.geo.attributes.position); g.setAttribute('normal', p.geo.attributes.normal); g.setIndex(p.geo.index); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4)); return g;
  });
  return list.length < 2 ? parts : [{ geo: mergeGeometries(list, false), mat: SURFACE }, ...signs];
}
export function protoWithLods(name, obj, lods, opts = {}) {
  const parts = Array.isArray(obj) ? obj : bake(obj);
  if (opts.flatFrom) return defineProto(name, lods.map(([ratio, dist], i) => { const l = ratio >= 1 ? parts : parts.map((p) => simplifyPart(p, ratio)).filter((p) => p.geo.index.count); return { dist, parts: i >= opts.flatFrom ? flatten(l) : l }; }), opts);
  return defineProto(name, lods.map(([ratio, dist]) => ({ dist, parts: ratio >= 1 ? parts : parts.map((p) => simplifyPart(p, ratio)).filter((p) => p.geo.index.count) })), opts);
}

// ---------- loading ----------
const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= tries - 1) throw e; await sleep(400 * 2 ** i); } }
}

// The same brick, stone and concrete pictures are stored inside many models. Keep one copy of each:
// pictures are compared by a 16x16 thumbnail plus their size and settings.
const pictures = new Map();
let thumb = null;
function sharedTexture(t) {
  if (!t || !t.image || !t.image.width) return t;
  if (!thumb) { const c = document.createElement('canvas'); c.width = c.height = 16; thumb = c.getContext('2d', { willReadFrequently: true }); }
  thumb.clearRect(0, 0, 16, 16); thumb.drawImage(t.image, 0, 0, 16, 16);
  let h = 0; for (const v of thumb.getImageData(0, 0, 16, 16).data) h = (Math.imul(h, 31) + v) | 0;
  const key = [h, t.image.width, t.image.height, t.colorSpace, t.wrapS, t.wrapT, t.channel, t.repeat.x, t.repeat.y, t.offset.x, t.offset.y, t.rotation].join();
  const have = pictures.get(key); if (have) return have;
  t.anisotropy = 4; pictures.set(key, t); return t;
}
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];

const inflight = new Map();
function loadModel(name, jobs, renderer) {
  if (inflight.has(name)) return inflight.get(name);
  const def = MODEL_DEFS[name] || {};
  const p = withRetry(() => Promise.all([gltf.loadAsync(`assets/models/${name}.glb`), name === 'traffic' && trafficReady()]).then(([g]) => g)).then((g) => new Promise((done) => {
    const root = g.scene, images = new Set(), kept = new Set();
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.name === 'traffic') o.material = trafficMaterial();
      const m = o.material = dress(o.material);
      if (!m.userData.shared) { m.userData.shared = true; for (const k of SLOTS) if (m[k]) { images.add(m[k].image); m[k] = sharedTexture(m[k]); kept.add(m[k].image); } }
      if ((m.alphaTest > 0 && !m.userData.tint) || m.name === 'needles' || m.name === 'leafcard') { m.transparent = false; m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
      if (m.transparent) m.depthWrite = false;
    });
    for (const i of images) if (!kept.has(i)) i?.close?.(); // duplicates of pictures another model already brought
    jobs.add('proto:' + name, 5, function* () {
      if (def.pack) { // one file with many models
        for (const part of [...root.children]) { const b = new THREE.Box3().setFromObject(part); protoWithLods(part.name, new THREE.Group().add(part), def.lods, { ...def, meta: { w: 2 * Math.round(b.max.x) } }); yield; }
        if (name === 'traffic') for (const k of ['map', 'metalnessMap']) { renderer.initTexture(trafficMaterial()[k]); yield; }
      } else if (!def.raw) protoWithLods(name, root, def.lods || [[1, 40], [0.35, Infinity]], def);
      if (name === 'tree_fall') farCrown = thinCrown(getProto(name));
      yield;
      // upload textures now, one per slice, instead of on the frame the model first appears
      const seen = new Set();
      root.traverse((o) => { if (o.isMesh) for (const k of SLOTS) if (o.material[k]) seen.add(o.material[k]); });
      for (const t of seen) { renderer.initTexture(t); yield; }
    }, () => {
      sizes.set(name, new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()));
      loaded.set(name, def.raw ? root : null); progress.done++; done();
      for (const w of waiters.slice()) if (w.names.every((n) => loaded.has(n) || failed.has(n))) { waiters.splice(waiters.indexOf(w), 1); w.cb(); }
    });
  })).catch((e) => { console.warn('model failed', name, e); failed.add(name); progress.failed++; inflight.delete(name); for (const w of waiters.slice()) if (w.names.every((n) => loaded.has(n) || failed.has(n))) { waiters.splice(waiters.indexOf(w), 1); w.cb(); } });
  inflight.set(name, p);
  return p;
}

let ctx = null;
export function loadAssets(renderer, scene, jobs) {
  ctx = { renderer, scene, jobs };
  const order = [...CORE, ...Object.keys(MODEL_DEFS).filter((n) => !CORE.includes(n))];
  progress.total = CORE.length;
  return MeshoptSimplifier.ready.then(() => {
    const queue = order.slice();
    const next = () => { const n = queue.shift(); if (n) loadModel(n, jobs, renderer).then(next); };
    for (let i = 0; i < 4; i++) next();
  });
}
export function retryFailed() { for (const n of [...failed]) { failed.delete(n); progress.failed--; loadModel(n, ctx.jobs, ctx.renderer); } }
export const failedCore = () => CORE.filter((n) => failed.has(n));

export async function loadEnvironment(renderer, scene, url) {
  const t = await withRetry(() => new HDRLoader().loadAsync(url));
  t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture;
  t.dispose(); pm.dispose();
}

export function hasModel(name) { return loaded.has(name); }
export function modelSize(name) { return sizes.get(name); }
export function model(name) { const m = loaded.get(name); return m ? m.clone(true) : null; } // shares geometry and materials
export function whenLoaded(names, cb) { if (names.every((n) => loaded.has(n) || failed.has(n))) cb(); else waiters.push({ names, cb }); }

// A tree seen from far off: every third leaf card of the real one, made larger. Used by the thousand for the woods on
// Mount Royal, in one draw call. Taken here, before the full model's copy in memory is let go.
export let farCrown = null;
function thinCrown(proto) {
  const part = proto?.levels.at(-1).parts.find((p) => p.mat.name === 'leafcard'); if (!part) return null;
  const src = part.geo.index ? part.geo.toNonIndexed() : part.geo, pos = src.attributes.position, n = Math.floor(pos.count / 6), geo = new THREE.BufferGeometry(), pick = LITE ? 4 : 3, grow = LITE ? 1.9 : 1.7, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (const [name, a] of Object.entries(src.attributes)) {
    const out = new Float32Array(Math.ceil(n / pick) * 6 * a.itemSize);
    for (let q = 0, o = 0; q < n; q += pick) {
      if (name === 'position') { c.set(0, 0, 0); for (let i = 0; i < 6; i++) c.add(v.fromBufferAttribute(a, q * 6 + i)); c.divideScalar(6); }
      for (let i = 0; i < 6; i++, o++) { if (name === 'position') { v.fromBufferAttribute(a, q * 6 + i).sub(c).multiplyScalar(grow).add(c); v.toArray(out, o * 3); } else for (let k = 0; k < a.itemSize; k++) out[o * a.itemSize + k] = a.getComponent(q * 6 + i, k); }
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  geo.computeBoundingSphere(); return { geo, mat: part.mat };
}
