// Beat my ghost: the path of a finished race is saved behind a short link, and a friend races a see-through copy of the truck.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { toWorld, slopeAt, TOTAL } from './track.js';
import { model, whenLoaded } from './assets.js';
import { trimAntlers } from './truck.js';

// ---------- recording: five times a second, four bytes each: distance, place on the road, height above it ----------
const EVERY = 12, DT = EVERY / 60, MOST = 1800; // up to six minutes; also a limit in firestore.rules
export class Recorder {
  constructor() { this.reset(); }
  reset() { this.n = 0; this.pts = []; this.off = false; }
  step(P) { if (this.off || this.n++ % EVERY) return; if (this.pts.length >= MOST) { this.off = true; return; } this.pts.push([P.s, P.d, P.y]); }
  get usable() { return !this.off && this.pts.length > 100; }
  encode() {
    let b = '', at = 0; const c = String.fromCharCode, clamp = (v, a, z) => Math.max(a, Math.min(z, Math.round(v)));
    for (const [s, d, y] of this.pts) { const q = clamp(s * 20 - at, 0, 65535); at += q; b += c(q >> 8, q & 255, clamp(d * 10, -127, 127) + 128, clamp(y * 8, 0, 255)); }
    return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
}
export class GhostRun {
  constructor(o) {
    const { at: savedAt, ...rest } = o; Object.assign(this, rest); // the note's own `at` (its date) must not hide at() below
    const b = atob(o.path.replace(/-/g, '+').replace(/_/g, '/')), n = Math.floor(b.length / 4); this.s = new Float32Array(n); this.d = new Float32Array(n); this.y = new Float32Array(n); this.n = n; let at = 0;
    for (let i = 0; i < n; i++) { const k = i * 4; at += (b.charCodeAt(k) << 8) | b.charCodeAt(k + 1); this.s[i] = at / 20; this.d[i] = (b.charCodeAt(k + 2) - 128) / 10; this.y[i] = b.charCodeAt(k + 3) / 8; }
    this.k = 0;
  }
  // where the ghost was t seconds into its race, on a smooth curve through the recorded points
  at(t, out) {
    const x = Math.max(0, Math.min(this.n - 1.001, t / DT)), i = x | 0, f = x - i, a = Math.max(0, i - 1), z = Math.min(this.n - 1, i + 2);
    const jump = this.s[i + 1] - this.s[i] > 40, cr = (v) => (jump ? v[i] : 0.5 * (2 * v[i] + (v[i + 1] - v[a]) * f + (2 * v[a] - 5 * v[i] + 4 * v[i + 1] - v[z]) * f * f + (3 * v[i] - v[a] - 3 * v[i + 1] + v[z]) * f * f * f));
    out.s = cr(this.s); out.d = cr(this.d); out.y = Math.max(0, cr(this.y)); out.vd = (this.d[i + 1] - this.d[i]) / DT; out.v = (this.s[i + 1] - this.s[i]) / DT; return out;
  }
  // how long into its race the ghost passed the place where you are now
  timeAt(s) { let k = this.k; if (this.s[k] > s) k = 0; while (k < this.n - 2 && this.s[k + 1] <= s) k++; this.k = k; const a = this.s[k], b = this.s[k + 1]; return (k + Math.max(0, Math.min(1, b > a ? (s - a) / (b - a) : 0))) * DT; }
}

// ---------- a name above a truck; it grows with the distance, so it can always be read ----------
export function nameTag() {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })); sprite.position.y = 3.5; sprite.scale.set(4.6, 1.15, 1); sprite.renderOrder = 9;
  return { sprite,
    write(name, color = 'rgba(200,16,46,0.92)') {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const q = c.getContext('2d'); q.fillStyle = color; q.strokeStyle = '#fff4dc'; q.lineWidth = 8; q.beginPath(); q.roundRect(8, 14, 496, 100, 34); q.fill(); q.stroke();
      q.fillStyle = '#fff4dc'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '60px "Lilita One", "Arial Black", sans-serif'; q.fillText(name, 256, 67, 450);
      sprite.material.map?.dispose(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; sprite.material.map = t; sprite.material.needsUpdate = true;
    },
    place(dist, opacity, size = 1) { const z = Math.max(1, dist / 26) * size; sprite.scale.set(4.6 * z, 1.15 * z, 1); sprite.position.y = 2.7 + 0.8 * z; sprite.material.opacity = opacity; },
    free() { sprite.material.map?.dispose(); sprite.material.dispose(); } };
}

// ---------- the see-through truck: the whole pickup as one mesh, with its owner's name above it ----------
export class GhostTruck {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.visible = false; scene.add(this.root);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { a: { value: 0.5 }, tint: { value: new THREE.Color('#9fe4ff') } },
      vertexShader: 'varying vec3 n, v; void main(){ n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); v = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float a; uniform vec3 tint; varying vec3 n, v; void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(tint * (0.35 + 1.1 * f), a * (0.42 + 0.58 * f)); }' }); // brighter at the edges
    whenLoaded(['truck', 'truck_wheel'], () => {
      const list = [], put = (o) => { o.updateMatrixWorld(true); o.traverse((m) => { if (!m.isMesh) return; let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); const c = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const src = g.attributes[k], a = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { a[i * 3] = src.getX(i); a[i * 3 + 1] = src.getY(i); a[i * 3 + 2] = src.getZ(i); } c.setAttribute(k, new THREE.BufferAttribute(a, 3)); } c.applyMatrix4(m.matrixWorld); list.push(c); }); };
      const t = model('truck'); if (!t) return; put(trimAntlers(t));
      for (const x of [-0.747, 0.747]) for (const z of [1.706, -1.286]) { const w = model('truck_wheel'), g = new THREE.Group(); if (x < 0) w.rotation.y = Math.PI; g.position.set(x, 0.358, z); g.add(w); put(g); }
      this.mesh = new THREE.Mesh(mergeGeometries(list, false), this.mat); this.mesh.renderOrder = 8; list.forEach((g) => g.dispose()); this.root.add(this.mesh);
    });
    this.tag = nameTag(); this.root.add(this.tag.sprite);
    this.g = {}; this.run = null;
  }
  set(run) {
    this.run = run; this.root.visible = false; if (!run) return; run.k = 0;
    this.tag.write(run.name);
  }
  draw(time, R, cam) {
    const run = this.run; if (!run) return; const o = this.root, g = run.at(time, this.g), w = toWorld(g.s, g.d, this.w ||= {}), far = g.s - R.s;
    o.visible = time < run.time && far > -30 && far < 420; if (!o.visible) return;
    o.position.set(w.x, w.y + g.y, w.z); o.rotation.y = w.h - Math.atan2(g.vd, Math.max(6, g.v)); o.rotation.x = -Math.atan(slopeAt(g.s));
    // it fades where it would hide your own truck
    const near = Math.min(1, Math.abs(far) / 9), beside = Math.min(1, Math.abs(g.d - R.d) / 3), k = far < 2 ? Math.max(0.12, Math.min(1, near + beside) * 0.5) : Math.max(0.3, near);
    this.mat.uniforms.a.value = 0.62 * k; this.tag.place(cam.position.distanceTo(o.position), far > 3 ? 0.95 : 0.35 * k);
  }
}

// ---------- online: eight links per player; the ninth replaces the oldest ----------
export const ghostId = () => { const m = /[?&]g=([A-Za-z0-9]{6,128}_[0-7])(&|$)/.exec(location.search); return m ? m[1] : null; };
export const ghostLink = (id) => `${location.origin}${location.pathname}?g=${id}`;
export class GhostBoard {
  constructor(lb) { this.lb = lb; }
  async save(run, rec, school) {
    const { collection, query, where, getDocs, doc, setDoc, serverTimestamp } = this.lb.F, u = this.lb.user;
    if (this.for !== u.uid) { const old = await getDocs(query(collection(this.lb.db, 'ghosts'), where('uid', '==', u.uid))); this.slots = Array(8).fill(0); old.forEach((d) => { this.slots[+d.id.slice(-1)] = d.data().at?.toMillis() || 1; }); this.for = u.uid; }
    const slot = this.slots.indexOf(Math.min(...this.slots)), id = `${u.uid}_${slot}`;
    await setDoc(doc(this.lb.db, 'ghosts', id), { uid: u.uid, name: u.name.slice(0, 40), school, time: Math.round(run.time * 100) / 100, score: Math.round(run.score), day: run.day, road: TOTAL, fly: run.fly.map(Math.round).slice(0, 20), path: rec, at: serverTimestamp() });
    this.slots[slot] = Date.now(); return id;
  }
  async load(id) {
    await this.lb.ready; if (!this.lb.online) return null; const d = await this.lb.F.getDoc(this.lb.F.doc(this.lb.db, 'ghosts', id)); if (!d.exists()) return null; const o = d.data();
    if (o.road !== TOTAL) return { old: true, name: o.name }; // the road has changed since then
    return new GhostRun({ ...o, id });
  }
}
