// Race together: up to four friends in one room behind a link (worker/index.js). Every browser runs its own race; eight times a
// second it says where its truck is, and the others draw a truck there. Trucks pass through each other, so a slow connection can
// never push anybody around.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { toWorld, slopeAt, ROAD_HALF } from './track.js';
import { model, whenLoaded, simplifyPart } from './assets.js';
import { trimAntlers } from './truck.js';
import { nameTag } from './ghost.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789', SITE = 'double-double.shrujalbhandari.in', LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const COLORS = ['#d5122e', '#1f62c4', '#f0a500', '#2b8a4b'];
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((v) => LETTERS[v % LETTERS.length]).join('');
export const linkCode = () => /[?&]r=([BCDFGHJKLMNPQRSTVWXZ2-9]{6})(&|$)/.exec(location.search)?.[1] || null;
export const roomLink = (code) => (LOCAL ? `${location.origin}${location.pathname}?r=${code}` : `https://${SITE}/?r=${code}`);

const EVERY = 8, LOST = 3000; // simulation steps between two messages; milliseconds of silence after which a truck is hidden
const PARTS = { chassis: '#202124', wheel: '#1d1d1f', glass: '#20282e', head: '#fff3d6', plate: '#f2f2ee', tail: '#a80a0c' }, LEFT_OUT = /^(interior|decal|rope|canvas|leather|cooler_lid)$/;

// the whole pickup as one mesh, so that a friend costs one draw; the paint is the part that takes the friend's colour
let shape = null;
function truckShape() {
  if (shape) return shape; const list = [], paint = [], t = model('truck'); if (!t) return null; let at = 0;
  const put = (o) => { o.updateMatrixWorld(true); o.traverse((m) => {
    if (!m.isMesh || LEFT_OUT.test(m.material.name)) return; const src = m.geometry, n = src.attributes.position.count, g = new THREE.BufferGeometry(), col = new Float32Array(n * 3), k = m.material.name, own = src.attributes.color, base = new THREE.Color(PARTS[k] || (k === 'paint' ? '#ffffff' : m.material.color));
    for (const a of ['position', 'normal']) { const from = src.attributes[a], v = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v[i * 3] = from.getX(i); v[i * 3 + 1] = from.getY(i); v[i * 3 + 2] = from.getZ(i); } g.setAttribute(a, new THREE.BufferAttribute(v, 3)); }
    for (let i = 0; i < n; i++) { col[i * 3] = base.r * (own ? own.getX(i) : 1); col[i * 3 + 1] = base.g * (own ? own.getY(i) : 1); col[i * 3 + 2] = base.b * (own ? own.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(src.index ? [...src.index.array] : [...Array(n).keys()]); g.applyMatrix4(m.matrixWorld);
    const thin = simplifyPart({ geo: g }, k === 'wheel' ? 0.3 : 0.42, 0.04).geo, left = thin.attributes.position.count; if (k === 'paint') paint.push([at, left]); at += left; list.push(thin); // a third of the triangles: friends are rarely as close as your own truck
  }); };
  put(trimAntlers(t));
  for (const x of [-0.747, 0.747]) for (const z of [1.706, -1.286]) { const w = model('truck_wheel'), g = new THREE.Group(); if (x < 0) w.rotation.y = Math.PI; g.position.set(x, 0.358, z); g.add(w); put(g); }
  const geo = mergeGeometries(list, false); list.forEach((g) => g.dispose()); geo.computeBoundingSphere(); return (shape = { geo, paint });
}
const _w = {}, _c = new THREE.Color();
class FriendTruck {
  constructor(scene, id) {
    const { geo, paint } = truckShape(), own = new THREE.BufferGeometry(), col = geo.attributes.color.array.slice(); _c.set(COLORS[id]);
    for (const [from, n] of paint) for (let i = from * 3; i < (from + n) * 3; i += 3) { col[i] *= _c.r; col[i + 1] *= _c.g; col[i + 2] *= _c.b; }
    own.setIndex(geo.index); own.setAttribute('position', geo.attributes.position); own.setAttribute('normal', geo.attributes.normal); own.setAttribute('color', new THREE.BufferAttribute(col, 3)); own.boundingSphere = geo.boundingSphere;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, transparent: true }); this.mesh = new THREE.Mesh(own, this.mat); this.mesh.castShadow = true; this.mesh.renderOrder = 7;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.visible = false; this.tag = nameTag(); this.root.add(this.mesh, this.tag.sprite); scene.add(this.root); this.scene = scene;
  }
  name(n, id) { this.tag.write(n, COLORS[id]); }
  // f: where the friend is now; R: where you are
  draw(f, R, cam) {
    const o = this.root, far = f.s - R.s; o.visible = far > -30 && far < 420; if (!o.visible) return; this.mesh.castShadow = far < 70;
    toWorld(f.s, f.d, _w); o.position.set(_w.x, _w.y + f.y, _w.z); o.rotation.y = _w.h - Math.atan2(f.vd, Math.max(6, f.v)); o.rotation.x = -Math.atan(slopeAt(f.s)); this.mesh.rotation.z = Math.max(-0.12, Math.min(0.12, f.vd * 0.0075));
    // see-through where it would hide your own truck or the road in front of it
    const near = Math.min(1, Math.abs(far) / 9), beside = Math.min(1, Math.abs(f.d - R.d) / 3), k = far < 2 ? Math.max(0.12, Math.min(1, near + beside)) : Math.max(0.25, Math.min(1, near + beside * 0.6)); this.mat.opacity = k;
    this.tag.place(cam.position.distanceTo(o.position), far > 3 ? 0.95 : 0.4 * k, 0.62);
  }
  free() { this.scene.remove(this.root); this.mesh.geometry.dispose(); this.mat.dispose(); this.tag.free(); }
}

export class Friends {
  // on: { change(), go(at), note(text, good) }; warm(object) prepares a truck's shaders before the race
  constructor(scene, on, warm) { this.scene = scene; this.on = on; this.warm = warm; this.trucks = new Map(); this.pos = new Map(); this.reset(); }
  reset() { this.code = null; this.me = -1; this.room = null; this.state = 'off'; this.skew = 0; this.rtt = 1e9; this.tries = 0; this.finished = false;  this.n = 0; this.last = 0; this.pos.clear(); }
  get inRoom() { return this.state !== 'off'; }
  get seats() { return this.room?.seats || []; }
  get mine() { return this.seats.find((s) => s.id === this.me); }
  get host() { return !!this.room && this.room.host === this.me; }
  now() { return performance.now() + this.skew; }                                    // the room's clock
  // you are on the road in this room's race
  get racing() { const m = this.mine; return !!m && this.room.race > 0 && m.race === this.room.race && !m.done && !m.out && this.playing; }

  join(code, who) {
    this.leave(); this.code = code; this.who = who; this.state = 'connecting'; let key = null; const at = `ddd_room_${code}`; try { key = sessionStorage.getItem(at); } catch { /* private mode */ }
    if (!key) { key = crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].join('-').slice(0, 40); try { sessionStorage.setItem(at, key); } catch { /* private mode */ } }
    this.key = key; this.connect(); this.on.change();
  }
  connect() {
    const ws = this.ws = new WebSocket(`${LOCAL ? `ws://${location.host}` : `wss://${SITE}`}/room/${this.code}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (ws !== this.ws) return; this.say({ t: 'hi', key: this.key, name: this.who.name, school: this.who.school, ready: true }); this.rtt = 1e9; let k = 0; const ask = () => { if (ws !== this.ws || ws.readyState !== 1) return; this.asked = performance.now(); ws.send('t'); if (++k < 6) setTimeout(ask, 300); }; ask(); };
    ws.onmessage = (e) => { if (ws === this.ws) { this.heard = performance.now(); this.hear(e.data); } };
    ws.onclose = (e) => { if (ws === this.ws) this.lost(e.code); };
    clearInterval(this.beat); this.heard = performance.now(); this.beat = setInterval(() => this.check(), 2500);
  }
  // a line can go dead without a word: during a race the room is asked for the time now and then, and no answer means a new line
  check(now = this.playing && !this.finished) {
    const ws = this.ws; if (!ws || !now) return; const quiet = performance.now() - this.heard; if (quiet > 7000 && !document.hidden) { this.lost(0); ws.close(); return; }
    if (ws.readyState === 1 && quiet > 2000) { this.asked = performance.now(); ws.send('t'); }
  }
  lost(code) {
    this.ws = null; clearInterval(this.beat); const why = { 4001: 'full', 4002: 'elsewhere', 4003: 'idle' }[code];
    if (why || this.state === 'full' || ++this.tries > 8) { this.state = why || (this.state === 'full' ? 'full' : 'lost'); this.on.change(); return; }
    if (this.state !== 'connecting') { this.state = 'again'; this.on.change(); } this.retry = setTimeout(() => this.connect(), Math.min(5000, 600 * this.tries));
  }
  say(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  leave() {
    clearTimeout(this.retry); clearInterval(this.beat); const ws = this.ws; this.ws = null; if (ws) ws.close(1000); for (const t of this.trucks.values()) t.free(); this.trucks.clear(); this.playing = false; this.reset();
  }
  start() { this.say({ t: 'go' }); }
  done() { this.say({ t: 'done' }); this.finished = true; }

  hear(m) {
    if (typeof m !== 'string') {
      const v = new DataView(m), id = v.getUint8(0); if (id === this.me) return; const at = v.getUint16(2), now = this.now(), age = Math.max(0, (((now - at) % 65536) + 65536) % 65536), old = this.pos.get(id), s = v.getUint32(4) / 20, d = v.getInt8(8) / 10, t = now - (age > 5000 ? 0 : age);
      if (old && t < old.t) return; const gap = old ? (t - old.t) / 1000 : 0;
      this.pos.set(id, { ...(old || { rs: s, rd: d, ry: 0, k: 0 }), t, s, d, y: v.getUint8(9) / 8, v: v.getUint16(10) / 100, vd: gap > 0.03 && gap < 1 ? Math.max(-14, Math.min(14, (d - old.d) / gap)) : 0, fresh: !old || Math.abs(s - old.rs) > 40 }); return;
    }
    if (m[0] === 't') { const rtt = performance.now() - this.asked; if (rtt < this.rtt) { this.rtt = rtt; this.skew = +m.slice(1) + rtt / 2 - performance.now(); } return; }
    let o; try { o = JSON.parse(m); } catch { return; }
    if (o.t === 'full') this.state = 'full'; else if (o.t === 'you') { this.me = o.id; this.state = 'in'; this.tries = 0; if (this.finished) this.say({ t: 'done' }); }
    else if (o.t === 'room') {
      const was = this.room, live = this.playing; this.room = o; this.dress();
      if (live && was?.race === o.race) for (const s of o.seats) { const b = was.seats.find((x) => x.id === s.id); if (!b || s.id === this.me) continue; if (s.done && !b.done) this.on.note(`${this.nameOf(s)} is in Vancouver!`, true); else if (!s.on && b.on && !s.done) this.on.note(`${this.nameOf(s)} lost the connection`); }
      if (o.race > (was ? was.race : o.race - (o.at > this.now() ? 1 : 0)) && this.mine?.race === o.race) { this.playing = true; this.finished = false; this.pos.clear(); this.n = 0; this.on.go(o.at); }
    }
    this.on.change();
  }
  nameOf(s) { return this.clean ? this.clean(s.name, s.id) : s.name; }
  // the trucks of the friends are built in the waiting room, never in the middle of a race
  dress() {
    whenLoaded(['truck', 'truck_wheel'], () => {
      if (!this.room || !truckShape()) return;
      for (const [id, t] of this.trucks) if (!this.seats.some((s) => s.id === id)) { t.free(); this.trucks.delete(id); }
      for (const s of this.seats) { if (s.id === this.me || this.me < 0) continue; let t = this.trucks.get(s.id); if (!t) { t = new FriendTruck(this.scene, s.id); this.trucks.set(s.id, t); this.warm(t.root); } const n = this.nameOf(s); if (t.said !== n) { t.name(n, s.id); t.said = n; } }
    });
  }

  // once per simulation step of the race
  step(P) {
    if (!this.playing || this.n++ % EVERY || this.ws?.readyState !== 1 || this.state !== 'in') return; const v = this.out ||= new DataView(new ArrayBuffer(11));
    v.setUint8(0, 1); v.setUint16(1, Math.round(this.now()) & 65535); v.setUint32(3, Math.max(0, Math.round(P.s * 20))); v.setInt8(7, Math.max(-127, Math.min(127, Math.round(P.d * 10)))); v.setUint8(8, Math.max(0, Math.min(255, Math.round(P.y * 8)))); v.setUint16(9, Math.max(0, Math.min(65535, Math.round(P.v * 100)))); this.ws.send(v.buffer);
  }
  // a message is on its way for a moment, so each truck is drawn where it should be by now, and small mistakes are smoothed away
  draw(dt, R, cam) {
    const now = this.now();
    for (const [id, t] of this.trucks) {
      const f = this.pos.get(id); if (!this.playing || !f || now - f.t > LOST) { t.root.visible = false; continue; }
      const age = Math.min(0.6, (now - f.t) / 1000), s = f.s + f.v * age, d = Math.max(-ROAD_HALF, Math.min(ROAD_HALF, f.d + f.vd * Math.min(0.2, age)));
      if (f.fresh || Math.abs(s - f.rs) > 40) { f.rs = s; f.rd = d; f.ry = f.y; f.fresh = false; } else { const k = 1 - Math.exp(-dt * 7); f.rs += f.v * dt; f.rs += (s - f.rs) * k; f.rd += (d - f.rd) * (1 - Math.exp(-dt * 9)); f.ry += (f.y - f.ry) * (1 - Math.exp(-dt * 14)); }
      const g = this.g ||= {}; g.s = f.rs; g.d = f.rd; g.y = f.ry; g.v = f.v; g.vd = f.vd; t.draw(g, R, cam);
    }
  }
  hide() { for (const t of this.trucks.values()) t.root.visible = false; }
  // everybody in this race, the first one first
  ranks(s) {
    if (!this.room) return []; const race = this.room.race;
    return this.seats.filter((x) => x.race === race && race > 0).map((x) => ({ id: x.id, name: this.nameOf(x), me: x.id === this.me, done: x.done, out: x.out || !x.on, s: x.id === this.me ? s : this.pos.get(x.id)?.rs || 0 })).sort((a, b) => (a.done || 1e12) - (b.done || 1e12) || b.s - a.s);
  }
}
