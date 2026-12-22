// Asset loading: a prioritised queue (four downloads at a time, retries, no duplicate requests), real
// progress for the loading screen, and conversion of each model into an instanced "proto" with levels
// of detail, done in small slices by the job queue so nothing lands in one frame.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { HDRLoader } from '../vendor/HDRLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.module.js';
import { bake, defineProto, getProto, LITE } from './instancer.js';
import { lampPool } from './night.js';
import { trafficMaterial, trafficReady } from './traffic.js';
import { MODEL_DEFS, CORE, FAR } from './model-list.js';
import { dress } from './street.js';
import { facade } from './facade.js';
import { QUICK, portal } from './edition.js';
import { via } from './unpack.js';
import { knownLod, loadLods, lodKey } from './lods.js';

export { CORE };
const loaded = new Map(), sizes = new Map(), failed = new Set(), waiters = [];
export const progress = { total: 0, done: 0, failed: 0 };

// ---------- levels of detail ----------
// Simplify a baked part to a fraction of its triangles, keeping colour and shading borders.
export function simplifyPart(part, ratio, error = 0.05) {
  const g = part.geo, n = g.attributes.position.count, tris = g.index.count;
  if (tris < 150) return part;
  const target = Math.max(36, Math.floor((tris * ratio) / 3) * 3);
  const ix = new Uint32Array(g.index.array), key = lodKey(ix, n, ratio, error);
  let out = knownLod(key);
  if (!out) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color, U = g.attributes.uv;
    const A = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      A[i * 6] = N[i * 3]; A[i * 6 + 1] = N[i * 3 + 1]; A[i * 6 + 2] = N[i * 3 + 2];
      if (C) { A[i * 6 + 3] = C.getX(i); A[i * 6 + 4] = C.getY(i); A[i * 6 + 5] = C.getZ(i); } else if (U) { A[i * 6 + 3] = U.getX(i); A[i * 6 + 4] = U.getY(i); }
    }
    [out] = MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, 6, C ? [0.2, 0.2, 0.2, 0.6, 0.6, 0.6] : [0.2, 0.2, 0.2, 1, 1, 0], null, target, error, ['Prune', 'Permissive']);
    globalThis.__lods?.push([key, out]);
  }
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
export function protoWithLods(name, obj, lods, opts = {}) {
  const parts = Array.isArray(obj) ? obj : bake(obj);
  return defineProto(name, lods.map(([ratio, dist, error]) => ({ dist, parts: Array.isArray(ratio) ? ratio : ratio >= 1 ? parts : parts.map((p) => simplifyPart(p, ratio, error)).filter((p) => p.geo.index.count) })), opts);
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
const LAMPS = { lantern_maple: 0.5, lantern_van: 0.5, street_light: 2.2 }; // where their light falls, in metres in front of the post
const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];

const inflight = new Map();
function loadModel(name, jobs, renderer) {
  if (inflight.has(name)) return inflight.get(name);
  const def = MODEL_DEFS[name] || {};
  const p = withRetry(() => Promise.all([via(`assets/models/${name}.glb`, (u) => gltf.loadAsync(u)), name === 'traffic' && trafficReady()]).then(([g]) => g)).then((g) => new Promise((done) => {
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
        for (const part of [...root.children]) { const b = new THREE.Box3().setFromObject(part); const parts = bake(new THREE.Group().add(part)), far = def.facade && facade(renderer, parts, b); protoWithLods(part.name, parts, far ? [...def.lods.slice(0, -1), [far, Infinity]] : def.lods, { ...def, meta: { w: 2 * Math.round(b.max.x) } }); yield; }
        if (name === 'traffic') for (const k of ['map', 'metalnessMap']) { renderer.initTexture(trafficMaterial()[k]); yield; }
      } else if (!def.raw) protoWithLods(name, root, def.lods || [[1, 40], [0.35, Infinity]], def);
      if (LAMPS[name]) for (const l of getProto(name).levels) l.parts.push(lampPool(LAMPS[name]));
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
let held = null;
// ready: with QUICK, what the first streets do not need waits for this, so that the road is ready sooner
export function loadAssets(renderer, scene, jobs, holdFar = false, ready = null) {
  ctx = { renderer, scene, jobs };
  const order = [...CORE, ...Object.keys(MODEL_DEFS).filter((n) => !CORE.includes(n) && !(holdFar && FAR.includes(n)))];
  held = holdFar ? FAR.slice() : null;
  progress.total = CORE.length;
  return Promise.all([MeshoptSimplifier.ready, loadLods()]).then(() => {
    const queue = order.slice();
    const next = async () => { await portal.awake(); if (ready && queue.length <= order.length - CORE.length) await ready; const n = queue.shift(); if (n) loadModel(n, jobs, renderer).then(next); };
    for (let i = 0; i < (QUICK ? 8 : 4); i++) next();
  });
}
// Fetches what was held back, two at a time so that the race keeps its share of the connection; then calls ready.
export function loadFar(ready) {
  if (!held) return;
  const queue = held; held = null; whenLoaded(FAR, ready);
  const next = async () => { await portal.awake(); const n = queue.shift(); if (n) loadModel(n, ctx.jobs, ctx.renderer).then(next); };
  next(); next();
}
export function retryFailed() { for (const n of [...failed]) { failed.delete(n); progress.failed--; loadModel(n, ctx.jobs, ctx.renderer); } }
export const failedCore = () => CORE.filter((n) => failed.has(n));

export async function loadEnvironment(renderer, scene, url) {
  const t = await withRetry(() => via(url, (u) => new HDRLoader().loadAsync(u)));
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
