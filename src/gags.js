// Roadside jokes: the celebrity couple cruising in an open car, the Mustang-style coupe parked by the
// Brampton sign that takes off without signalling, and signs that talk back as you pass them.
import * as THREE from 'three';
import { ZONES, LANES, ROAD_HALF } from './track.js';
import * as M from './models.js';
import { model } from './assets.js';

const at = (id, off) => ZONES.find((z) => z.id === id).start + off;
export const GAG_KINDS = {
  vip: { len: 4.4, wid: 1.95, ghost: true }, // cannot be hit: it always gets out of your way
  pony: { len: 4.3, wid: 1.9, light: true, pts: 500, label: 'FORGOT TO SIGNAL!' },
  spot: { len: 1, wid: 1, ghost: true },     // an invisible place on the road that says something
};
// [zone, metres into it, side, picture in jokes.jpg]
export const JOKE_BOARDS = [['qew', 60, 1, 1], ['hwy401', 130, 1, 1], ['montreal', 90, -1, 0], ['montreal', 1130, 1, 0]].map(([z, o, side, pic]) => ({ s: at(z, o), side, pic, joke: true }));
export function addGags(add) {
  for (const [z, o] of [['toronto', 480], ['montreal', 500]]) add('vip', at(z, o), LANES[2], { vs: 46, text: z === 'toronto' ? 'JUSTIN SAYS HI! +500' : 'KATY SAYS BONJOUR! +500', pts: 500 });
  for (const b of JOKE_BOARDS) {
    if (b.pic === 1) add('pony', b.s + 16, ROAD_HALF + 2.3, { t: -1 });
    else add('spot', b.s, 0, { text: 'BONJOUR-HI! +100', pts: 100 });
  }
}
// one simulation step; returns true when the thing cannot be hit
export function stepGag(e, dt, p, events) {
  const gap = e.s - p.s;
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
