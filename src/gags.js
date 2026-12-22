// Roadside jokes: the celebrity couple cruising in an open car, the Mustang-style coupe parked by the
// Brampton sign that takes off without signalling, and signs that talk back as you pass them.
import * as THREE from 'three';
import { ZONES, LANES, ROAD_HALF, toWorld } from './track.js';
import { getProto, makeHandle } from './instancer.js';
import { setYaw } from './matrix.js';
import * as M from './models.js';
import { model } from './assets.js';

const at = (id, off) => ZONES.find((z) => z.id === id).start + off;
export const GAG_KINDS = {
  vip: { len: 4.4, wid: 1.95, ghost: true }, // cannot be hit: it always gets out of your way
  pony: { len: 4.3, wid: 1.9, light: true, pts: 500, label: 'FORGOT TO SIGNAL!' },
  heist: { len: 7.4, wid: 2.4, light: true, big: true, pts: 1000, label: 'SYRUP HEIST BUSTED!' },
  barrel: { len: 1, wid: 1, light: true, pts: 200, label: 'LIQUID GOLD!' },
  syrup: { len: 5, wid: 3.6, ground: true },
  diploma: { len: 1.8, wid: 1.8, pickup: true },
  spot: { len: 1, wid: 1, ghost: true },     // an invisible place on the road that says something
};
// [zone, metres into it, side, picture in jokes.jpg]
export const JOKE_BOARDS = [['qew', 308, 1, 1], ['hwy401', 130, 1, 1], ['montreal', 90, -1, 0], ['montreal', 2225, 1, 0]].map(([z, o, side, pic]) => ({ s: at(z, o), side, pic, joke: true }));
export function addGags(add) {
  for (const [z, o] of [['toronto', 480], ['montreal', 500]]) add('vip', at(z, o), LANES[2], { vs: 46, text: z === 'toronto' ? 'JUSTIN SAYS HI! +500' : 'KATY SAYS BONJOUR! +500', pts: 500 });
  // the great maple syrup heist: a getaway truck that sheds barrels
  for (const [z, o] of [['toronto', 860], ['hwy401', 30], ['montreal', 1600], ['calgary', 620]]) add('heist', at(z, o), LANES[1], { t: -1 });
  // long lines of cones in Montréal, for the Mayor of Construction
  for (const [o, l] of [[300, 1], [545, 2], [2230, 1], [2540, 2]]) for (let i = 0; i < 14; i++) add('cone', at('montreal', o + i * 4.5), LANES[l] + Math.sin(i * 0.45) * 0.9);
  add('spot', at('montreal', 676), 0, { text: 'CONCORDIA! CLASS IS IN SESSION', pts: 0 });
  add('spot', at('montreal', 902), 0, { text: 'SHHH! THROUGH THE LIBRARY +300', pts: 300 });
  add('spot', at('toronto', 1384), 0, { text: 'SHORTCUT THROUGH THE MALL! +300', pts: 300 });
  add('spot', at('toronto', 1738), 0, { text: 'THANK YOU FOR SHOPPING, EH!', pts: 0 });
  add('spot', at('montreal', 306), 0, { text: 'McGILL! RODDICK GATES', pts: 0 });
  add('spot', at('montreal', 2972), 0, { text: 'LOYOLA! THROUGH THE ARCH +300', pts: 300 });
  for (const [o, l] of [[430, 2], [600, 1], [2790, 1], [3090, 2]]) add('diploma', at('montreal', o), LANES[l]);
  add('diploma', at('montreal', 840), LANES[1]); add('diploma', at('montreal', 940), LANES[2]);
  for (const b of JOKE_BOARDS) {
    if (b.pic === 1) add('pony', b.s + 16, ROAD_HALF + 2.3, { t: -1 });
    else add('spot', b.s, 0, { text: 'BONJOUR-HI! +100', pts: 100 });
  }
}
// one simulation step; returns true when the thing cannot be hit
export function stepGag(e, dt, p, events, drop) {
  const gap = e.s - p.s;
  if (e.kind === 'barrel' || e.kind === 'syrup' || e.kind === 'diploma') return false;
  if (e.kind === 'heist') {
    if (e.t < 0) { if (gap < 0) { e.hit = e.gone = true; return true; } if (gap < 130) { e.t = 0; e.vs = Math.max(50, p.v * 0.8); events.push({ type: 'gag', text: 'SYRUP HEIST! GRAB THE BARRELS!', snd: 'skid' }); } return false; }
    e.t += dt;
    const fleeing = e.t < 11, want = fleeing ? p.v + (46 - gap) * 0.7 : 44; // stays just ahead of you, then runs out of gas
    e.vs += Math.max(-30 * dt, Math.min(34 * dt, Math.max(12, want) - e.vs));
    const lane = LANES[[1, 2, 3, 2, 1, 0][((e.t / 1.9) | 0) % 6]], was = e.d; e.d += Math.max(-6 * dt, Math.min(6 * dt, lane - e.d)); e.yaw = -Math.atan2(e.d - was, Math.max(e.vs, 12) * dt);
    if (fleeing && (e.next = (e.next ?? 0.5) - dt) < 0) { e.next = 0.85; drop('barrel', e.s - 5, e.d); drop('syrup', e.s - 9, e.d + Math.sin(e.t * 5)); }
    return false;
  }
  if (e.kind === 'spot') { if (!e.met && gap < 0) { e.met = true; events.push({ type: 'gag', text: e.text, pts: e.pts }); } return true; }
  if (e.kind === 'pony') {
    if (e.t < 0) { if (gap > 0 && gap < 95) { e.t = 0; events.push({ type: 'gag', text: 'BRAMPTON DRIVER! NO SIGNAL!', snd: 'skid', bad: true }); } return false; }
    e.t += dt; e.vs += Math.max(-20 * dt, Math.min(48 * dt, (e.t < 8 ? 84 : 48) - e.vs));
    const want = e.t < 1 ? LANES[3] : Math.sin(e.t * 1.25) * 6.2, was = e.d;
    e.d += Math.max(-8 * dt, Math.min(8 * dt, want - e.d)); e.yaw = -Math.atan2(e.d - was, Math.max(e.vs, 12) * dt);
    return false;
  }
  if (!e.met && Math.abs(gap) < 16) { e.met = true; e.t = 0; events.push({ type: 'gag', text: e.text, pts: e.pts, snd: 'horn' }); }
  if (e.met) e.t += dt;
  const cruise = e.met && e.t < 3 ? Math.max(46, p.v - 5) : 46; // drives beside you for a moment
  e.vs += Math.max(-22 * dt, Math.min(30 * dt, cruise - e.vs));
  if (gap > -6 && gap < 75 && Math.abs(e.d - p.d) < 3) e.to = LANES.filter((l) => Math.abs(l - p.d) >= 3).reduce((a, b) => (Math.abs(b - e.d) < Math.abs(a - e.d) ? b : a));
  if (e.to !== undefined) e.d += Math.max(-10 * dt, Math.min(10 * dt, e.to - e.d));
  return true;
}

// ---------- the models ----------
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
function blob(g, geo, c, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); g.add(m); return m; }
function rider({ skin, hair, top, long, wave, tie }) {
  const g = new THREE.Group(), S = new THREE.SphereGeometry(1, 16, 12), arm = (l) => new THREE.CapsuleGeometry(0.055, l, 4, 10);
  blob(g, new THREE.CylinderGeometry(1, 0.8, 1, 14), top, 0, 0.28, 0, 0.21, 0.52, 0.14); blob(g, S, top, 0, 0.53, 0, 0.215, 0.09, 0.135);
  if (tie) { blob(g, S, '#ffffff', 0, 0.42, 0.11, 0.07, 0.15, 0.035); blob(g, S, tie, 0, 0.38, 0.135, 0.022, 0.13, 0.02); }
  blob(g, new THREE.CylinderGeometry(0.05, 0.055, 0.14, 10), skin, 0, 0.62, 0);
  blob(g, S, skin, 0, 0.77, 0, 0.112, 0.138, 0.122); blob(g, S, skin, 0, 0.76, 0.12, 0.02, 0.028, 0.028);
  for (const x of [-0.042, 0.042]) blob(g, S, '#1b1b1b', x, 0.79, 0.108, 0.015); blob(g, S, '#b5423c', 0, 0.71, 0.108, 0.038, 0.012, 0.012);
  blob(g, new THREE.SphereGeometry(1, 16, 10, 0, 6.283, 0, 1.75), hair, 0, 0.79, -0.012, 0.126, 0.14, 0.136, -0.38);
  if (long) { blob(g, S, hair, 0, 0.62, -0.09, 0.13, 0.24, 0.07); blob(g, S, hair, -0.1, 0.66, -0.02, 0.04, 0.17, 0.06); blob(g, S, hair, 0.1, 0.66, -0.02, 0.04, 0.17, 0.06); } else blob(g, S, hair, 0.03, 0.905, 0.06, 0.09, 0.045, 0.075, 0, -0.2);
  for (const s of [-1, 1]) {
    const up = s === wave;
    blob(g, arm(0.2), top, s * (up ? 0.29 : 0.25), up ? 0.62 : 0.4, up ? 0 : 0.06, 1, 1, 1, up ? 0 : -0.5, up ? s * -0.75 : s * 0.1);
    blob(g, arm(0.2), long ? skin : top, s * (up ? 0.37 : 0.25), up ? 0.86 : 0.27, up ? 0 : 0.24, 0.85, 1, 0.85, up ? 0 : -1.3, up ? s * 0.12 : 0);
    blob(g, S, skin, s * (up ? 0.36 : 0.25), up ? 1.05 : 0.26, up ? 0 : 0.4, 0.05, 0.075, 0.03);
  }
  return g;
}
export function openCar() {
  const g = new THREE.Group(); g.add(model('open_car'));
  const a = rider({ skin: '#e6b48f', hair: '#3a2417', top: '#20355e', tie: '#c8102e', wave: 1 }), b = rider({ skin: '#f0c6a6', hair: '#120e14', top: '#ff4fa0', long: true, wave: -1 });
  a.position.set(0.37, 0.62, -0.22); b.position.set(-0.37, 0.62, -0.22); a.rotation.y = -0.15; b.rotation.y = 0.15; g.add(a, b);
  for (const x of [-0.78, 0.78]) blob(g, new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8), '#e9e2cf', x, 1.5, -1.2);
  M.box(g, 3.1, 0.78, 0.07, '#fff4dc', 0, 2.35, -1.2);
  for (const [z, ry] of [[-1.24, Math.PI], [-1.16, 0]]) for (const [name, y] of [['Justin Trudeau', 2.53], ['& Katy Perry', 2.17]]) M.sign(g, [name], '#c8102e', '#ffffff', 3, 0, y, z, ry, { w: 768, h: 92 });
  return g;
}
export const ponyCar = () => { const g = new THREE.Group(); g.add(model('pony')); return g; };

function rbox(w, h, d, r) { // a box with rounded edges
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r; s.absarc(x, y, r * 0.5, 0, Math.PI / 2); s.absarc(-x, y, r * 0.5, Math.PI / 2, Math.PI); s.absarc(-x, -y, r * 0.5, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r * 0.5, Math.PI * 1.5, Math.PI * 2);
  return new THREE.ExtrudeGeometry(s, { depth: d - r, bevelThickness: r / 2, bevelSize: r / 2, bevelSegments: 3, curveSegments: 5 }).translate(0, 0, -(d - r) / 2);
}
// the getaway truck: a flatbed stacked with barrels and a sign nobody believes
export function heistTruck() {
  const g = new THREE.Group(), C = new THREE.CylinderGeometry(1, 1, 1, 18);
  M.box(g, 2.3, 0.3, 7.2, '#2c2f33', 0, 0.8, 0); M.box(g, 2.35, 0.16, 4.7, '#8a5a32', 0, 1.02, -1.15);
  const cab = new THREE.Mesh(rbox(2.3, 1.75, 1.9, 0.28), mat('#d8a03a')); cab.position.set(0, 1.85, 2.35); g.add(cab); const nose = new THREE.Mesh(rbox(2.2, 0.95, 1.1, 0.22), mat('#d8a03a')); nose.position.set(0, 1.25, 3.4); g.add(nose);
  M.box(g, 2.0, 0.7, 0.08, '#1b252c', 0, 2.2, 3.29); M.box(g, 1.7, 0.6, 0.08, '#1b252c', 0, 2.2, 1.38); for (const s of [-1, 1]) { M.box(g, 0.06, 0.62, 1.0, '#1b252c', s * 1.15, 2.2, 2.45); M.box(g, 0.3, 0.2, 0.08, '#fff6c8', s * 0.75, 1.3, 3.96); M.box(g, 0.26, 0.18, 0.08, '#ff2b2b', s * 0.95, 0.88, -3.62); }
  for (const x of [-1.02, 1.02]) for (const z of [2.7, -1.5, -2.55]) { blob(g, C, '#17191b', x, 0.5, z, 0.5, 0.36, 0.5, 0, Math.PI / 2); blob(g, C, '#c9ced2', x, 0.5, z, 0.25, 0.38, 0.25, 0, Math.PI / 2); }
  for (const [x, y, z] of [[-0.55, 1.62, 0.5], [0.55, 1.62, 0.5], [-0.55, 1.62, -0.65], [0.55, 1.62, -0.65], [-0.55, 1.62, -1.8], [0.55, 1.62, -1.8], [0, 2.7, 0], [0, 2.7, -1.2]]) { const b = barrel(); b.position.set(x, y - 0.52, z); g.add(b); }
  for (const s of [-1, 1]) { for (let z = -3.3; z < 1.2; z += 1.1) M.box(g, 0.08, 0.95, 0.1, '#6b4426', s * 1.14, 1.5, z); M.box(g, 0.06, 0.16, 4.6, '#8a5a32', s * 1.16, 1.75, -1.15); }
  M.box(g, 2.3, 0.86, 0.08, '#6b4426', 0, 1.5, -3.5); M.sign(g, ['DEFINITELY', 'NOT SYRUP'], '#fff4dc', '#c8102e', 2.2, 0, 1.5, -3.56, Math.PI, { w: 512, h: 190 });
  return g;
}
export function barrel() {
  const g = new THREE.Group(), curve = [];
  for (let i = 0; i <= 8; i++) { const y = i / 8; curve.push(new THREE.Vector2(0.4 + 0.1 * Math.sin(y * Math.PI), y * 1.05)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...curve, new THREE.Vector2(0, 1.05)], 18), mat('#a8672f')); g.add(m);
  for (const [y, r] of [[0.16, 0.455], [0.36, 0.5], [0.7, 0.5], [0.9, 0.455]]) blob(g, new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), '#5b6066', 0, y, 0, r, 0.07, r);
  blob(g, new THREE.CylinderGeometry(1, 1, 1, 14), '#e8a321', 0, 1.06, 0, 0.3, 0.02, 0.3);
  return g;
}
export function diploma() { // a big mortarboard cap on a rolled diploma
  const g = new THREE.Group(); blob(g, new THREE.CylinderGeometry(1, 1, 1, 16), '#fff4dc', 0, 0.55, 0, 0.17, 1.5, 0.17, 0, Math.PI / 2); blob(g, new THREE.CylinderGeometry(1, 1, 1, 16), '#c8102e', 0, 0.55, 0, 0.185, 0.2, 0.185, 0, Math.PI / 2);
  blob(g, new THREE.CylinderGeometry(1, 1.1, 1, 18), '#1b1b22', 0, 1.15, 0, 0.42, 0.34, 0.42); M.box(g, 1.35, 0.07, 1.35, '#1b1b22', 0, 1.36, 0, { ry: 0.78 }); blob(g, new THREE.SphereGeometry(1, 10, 8), '#ffc93c', 0, 1.42, 0, 0.07); M.box(g, 0.05, 0.5, 0.05, '#ffc93c', 0.78, 1.15, 0); M.box(g, 0.13, 0.22, 0.13, '#ffc93c', 0.78, 0.85, 0); M.box(g, 0.8, 0.04, 0.04, '#ffc93c', 0.4, 1.42, 0);
  return g;
}

// ---------- the giant goose ----------
// Hit too many geese and their boss shows up. It runs beside you, lines up, then lunges across your lane.
// Dodge three lunges and it gives up; boost straight into it and it goes flying.
const GEESE_NEEDED = 6, SIZE = 4.6;
export class Goose {
  constructor() { this.reset(); }
  reset() { this.count = 0; this.on = false; this.h = null; this.wait = 0; }
  knock() { if (!this.on && this.wait <= 0) this.count++; return !this.on && this.count >= GEESE_NEEDED; }
  start() { this.on = true; this.count = 0; this.phase = 'come'; this.t = 0; this.rel = -34; this.side = 1; this.off = 5; this.dodged = 0; }
  update(dt, p, events) {
    if (this.wait > 0) this.wait -= dt;
    if (!this.on) return;
    this.t += dt; if (p.air) { this.s = p.s + this.rel; return; } // nobody pecks in mid-air
    const edge = ROAD_HALF - 2.5, clampD = (d) => Math.max(-edge, Math.min(edge, d));
    if (this.phase === 'come') { // run up from behind on the side with more room
      if (this.t <= dt * 1.5) this.side = p.d > 0 ? -1 : 1;
      this.rel += (15 - this.rel) * Math.min(1, dt * 1.9); this.d = this.d === undefined ? clampD(p.d + this.side * 6) : this.d + (clampD(p.d + this.side * 5.4) - this.d) * Math.min(1, dt * 3.5);
      if (this.t > 2.3) { this.phase = 'aim'; this.t = 0; events.push({ type: 'goose', what: 'aim' }); }
    } else if (this.phase === 'aim') {
      this.rel += (15 - this.rel) * Math.min(1, dt * 3); this.d += (clampD(p.d + this.side * 5.4) - this.d) * Math.min(1, dt * 2);
      if (this.t > 0.95) { this.phase = 'lunge'; this.t = 0; this.from = this.d; this.target = clampD(p.d); }
    } else if (this.phase === 'lunge') {
      const k = Math.min(1, this.t / 0.55); this.d = this.from + (this.target - this.from) * k * k * (3 - 2 * k); this.rel = 15 - 12.5 * k;
      if (k >= 1) {
        const got = Math.abs(this.d - p.d) < 1.9 && Math.abs(p.y || 0) < 2; if (!got) this.dodged++;
        events.push({ type: 'goose', what: got ? 'peck' : 'dodge', n: this.dodged }); this.phase = 'back'; this.t = 0;
      }
    } else if (this.phase === 'back') {
      this.rel += (-16 - this.rel) * Math.min(1, dt * 2.2);
      if (this.t > 1.1) { if (this.dodged >= 3) { this.on = false; this.wait = 25; this.d = undefined; events.push({ type: 'goose', what: 'quit' }); return; } this.phase = 'come'; this.t = 0; }
    }
    this.s = p.s + this.rel;
    if (p.boosting && this.phase !== 'back' && this.rel > 1 && this.rel < 17 && Math.abs(this.d - p.d) < 2.3) { this.on = false; this.wait = 25; const h = this.h; events.push({ type: 'goose', what: 'yeet', h, s: this.s, d: this.d }); this.h = null; this.d = undefined; }
  }
  draw(back, p, time, fly, cx, cz, q, dyn) {
    if (!this.on || this.s === undefined || this.d === undefined) return;
    const proto = getProto('goose'); if (!proto) return; if (!this.h) this.h = makeHandle(proto);
    toWorld(this.s - p.v * back, this.d, _w); const run = this.phase === 'lunge' ? 26 : 15, hop = Math.abs(Math.sin(time * run)) * (this.phase === 'lunge' ? 1.1 : 0.55);
    const face = this.phase === 'aim' ? this.side * 0.95 : this.phase === 'lunge' ? this.side * 1.1 : 0; // turns its beak towards you
    setYaw(this.h.m, _w.x, _w.y + (fly ? Math.max(0, fly.arcY(this.s)) : 0) + hop, _w.z, _w.h + face + Math.sin(time * run) * 0.08, SIZE * (this.phase === 'aim' ? 1 + Math.sin(this.t * 22) * 0.05 : 1));
    dyn.addOne(this.h, (_w.x - cx) ** 2 + (_w.z - cz) ** 2, q);
  }
}
const _w = {};
